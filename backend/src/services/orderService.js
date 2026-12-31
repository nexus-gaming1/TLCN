const { Op } = require('sequelize');
const orderRepository = require('../repositories/orderRepository');
const { UserRole, PaymentMethodEnum, ComputerStatus, RemotePairingStatus } = require('../constants/enums');
const { NotFoundError, BusinessLogicError } = require('../utils/errors');
const orderSocketService = require('./orderSocketService');
const computerSocketService = require('./computerSocketService');
const {
  calculateTotal,
  buildStaffOrderFilter,
  parseStaffOrderPagination,
  formatStaffOrderDTO,
  formatOrderDetailDTO,
  formatOrderHistoryItemDTO
} = require('./orders/orderCalculationHelper');
const { executeCreateOrder } = require('./orders/orderCreationHelper');
const {
  executeUpdateOrderStatus,
  executeConfirmPayment,
  executeCustomerCancel,
  executeStaffCancel
} = require('./orders/orderLifecycleHelper');
const {
  validateRefundPayload,
  executeRefundInTransaction,
  executeReverseRefund
} = require('./orders/orderRefundHelper');

class OrderService {
  constructor(orderRepo = orderRepository) {
    this.orderRepo = orderRepo;
  }

  // Tính tổng tiền đơn hàng từ danh sách items (CC = 0)
  calculateTotal(orderItems = []) {
    return calculateTotal(orderItems);
  }

  // Đồng bộ số dư ví & giờ chơi còn lại qua Socket.IO sau khi DB transaction đã commit (CC = 2)
  async _syncMemberWalletSocketSafe(memberId) {
    if (!memberId) return;
    try {
      await computerSocketService.syncMemberSessionTime(memberId);
    } catch (err) {
      console.warn('[OrderService] Đồng bộ socket số dư ví sau đơn dịch vụ thất bại:', err.message);
    }
  }

  // Tạo đơn hàng mới (Hỗ trợ Khách tại máy trạm và Nhân viên tạo tại quầy, CC = 1)
  async createOrder(memberId, payload = {}, requestingUser = null) {
    const orderResult = await executeCreateOrder(this.orderRepo, memberId, payload, requestingUser);
    orderSocketService.notifyOrderCreated(orderResult);
    if (orderResult.payment_method === PaymentMethodEnum.WALLET) {
      await this._syncMemberWalletSocketSafe(Number.parseInt(memberId, 10));
    }
    return orderResult;
  }

  // Cập nhật trạng thái phục vụ đơn hàng (Dành cho nhân viên, CC = 0)
  async updateOrderStatus(orderId, newStatus, staffId = null) {
    const updatedResult = await executeUpdateOrderStatus(this.orderRepo, orderId, newStatus, staffId);
    orderSocketService.notifyOrderUpdated(updatedResult, updatedResult.used_by);
    return updatedResult;
  }

  // Xác nhận thu tiền cho đơn UNPAID tại quầy (hỗ trợ CASH & VIETQR, mặc định CASH, CC = 0)
  async confirmCashPayment(orderId, staffId, options = {}) {
    const paymentResult = await executeConfirmPayment(this.orderRepo, orderId, staffId, options);
    orderSocketService.notifyOrderUpdated(paymentResult, paymentResult.used_by);
    return paymentResult;
  }

  // Alias ngữ nghĩa chuẩn cho xác nhận thu tiền tại quầy (CASH / VIETQR)
  confirmOrderPayment(orderId, staffId, options = {}) {
    return this.confirmCashPayment(orderId, staffId, options);
  }

  // Khách hàng tự hủy đơn khi đang PENDING (CC = 1)
  async customerCancelOrder(orderId, memberId) {
    const { cancelResult, walletRefunded } = await executeCustomerCancel(this.orderRepo, orderId, memberId);
    orderSocketService.notifyOrderUpdated(cancelResult, cancelResult.used_by);
    if (walletRefunded) {
      await this._syncMemberWalletSocketSafe(cancelResult.used_by);
    }
    return cancelResult;
  }

  // Nhân viên hủy đơn trước khi giao (PENDING hoặc PREPARING, CC = 1)
  async staffCancelOrder(orderId, staffId, reason, refundMethod = null) {
    const { cancelResult, walletRefunded } = await executeStaffCancel(
      this.orderRepo,
      orderId,
      staffId,
      reason,
      refundMethod
    );
    orderSocketService.notifyOrderUpdated(cancelResult, cancelResult.used_by);
    if (walletRefunded) {
      await this._syncMemberWalletSocketSafe(cancelResult.used_by);
    }
    return cancelResult;
  }

  // Hoàn tiền sự cố cho đơn đã hoàn thành (hỗ trợ dùng chung transaction ngoài từ supportService, CC = 2)
  async refundCompletedOrder(orderId, staffId, payload = {}, externalTransaction = null) {
    const validatedPayload = validateRefundPayload(orderId, payload);

    if (externalTransaction) {
      return executeRefundInTransaction(this.orderRepo, validatedPayload, staffId, externalTransaction);
    }

    const refundResult = await this.orderRepo.runInTransaction((t) =>
      executeRefundInTransaction(this.orderRepo, validatedPayload, staffId, t)
    );
    orderSocketService.notifyOrderUpdated(refundResult, refundResult.used_by);
    if (refundResult.payment_method === PaymentMethodEnum.WALLET) {
      await this._syncMemberWalletSocketSafe(refundResult.used_by);
    }
    return refundResult;
  }

  // Hủy giao dịch hoàn tiền nhập nhầm (ADMIN & EMPLOYEE, CC = 1)
  async reverseOrderRefund(orderId, transactionId, staffId, reason, options = {}) {
    const reversalResult = await executeReverseRefund(
      this.orderRepo,
      orderId,
      transactionId,
      staffId,
      reason,
      options
    );
    orderSocketService.notifyOrderUpdated(reversalResult, reversalResult.used_by);
    if (reversalResult.payment_method === PaymentMethodEnum.WALLET) {
      await this._syncMemberWalletSocketSafe(reversalResult.used_by);
    }
    return reversalResult;
  }

  // Dựng điều kiện lọc đơn hàng theo tab quầy nhân viên (CC = 0)
  buildStaffOrderFilter(query = {}) {
    return buildStaffOrderFilter(query);
  }

  // Chuẩn hóa DTO 1 đơn hàng cho màn hình nhân viên (CC = 0)
  formatStaffOrderDTO(order, memberComputerMap) {
    return formatStaffOrderDTO(order, memberComputerMap);
  }

  // Lấy danh sách đơn hàng cho nhân viên (hỗ trợ lọc status/ngày/tìm kiếm + phân trang + đếm badge tab, CC = 4)
  async getStaffPendingOrders(query = {}) {
    const filter = this.buildStaffOrderFilter(query);
    const pagination = parseStaffOrderPagination(query);

    const [{ count, rows }, counts] = await Promise.all([
      this.orderRepo.findOrders(filter, pagination),
      typeof this.orderRepo.getStaffOrderCounts === 'function'
        ? this.orderRepo.getStaffOrderCounts()
        : Promise.resolve({ pending: 0, preparing: 0, unpaid: 0 })
    ]);

    const memberIds = Array.from(new Set(rows.map((o) => o.used_by).filter(Boolean)));
    const activeSessions = await this.orderRepo.models.RentalSession.findAll({
      where: {
        member_id: memberIds,
        status: this.orderRepo.models.RentalSession.Status.ACTIVE
      },
      include: [{ model: this.orderRepo.models.Computer, as: 'computer', attributes: ['computer_name'] }]
    });

    const memberComputerMap = new Map();
    for (const session of activeSessions) {
      if (session.computer?.computer_name) {
        memberComputerMap.set(session.member_id, session.computer.computer_name);
      }
    }

    const data = rows.map((order) => this.formatStaffOrderDTO(order, memberComputerMap));
    return { total: count, data, counts };
  }

  // Chi tiết đơn hàng (CC = 4)
  async getOrderById(orderId, requestingUser = null) {
    const order = await this.orderRepo.findOrderById(orderId);
    if (!order) {
      throw new NotFoundError(`Không tìm thấy đơn hàng #${orderId}`);
    }

    if (
      requestingUser &&
      requestingUser.role === UserRole.MEMBER &&
      order.used_by !== requestingUser.user_id
    ) {
      throw new BusinessLogicError('Bạn không có quyền truy cập vào thông tin đơn hàng này');
    }

    return formatOrderDetailDTO(order);
  }

  // Lịch sử đơn hàng (Admin và Khách hàng, CC = 2)
  async getOrderHistory(filters = {}, pagination = {}) {
    const { count, rows } = await this.orderRepo.findOrders(filters, pagination);
    const data = rows.map((order) => formatOrderHistoryItemDTO(order));

    return {
      total: count,
      page: Math.floor((pagination.offset || 0) / (pagination.limit || 20)) + 1,
      limit: pagination.limit || 20,
      data
    };
  }

  // Lấy thực đơn sẵn sàng phục vụ (CC = 1)
  async getAvailableMenu() {
    const { Op } = this.orderRepo.models.Sequelize;
    const items = await this.orderRepo.models.ServiceItem.findAll({
      where: {
        is_available: true,
        [Op.or]: [
          { track_inventory: false },
          { stock_quantity: { [Op.gt]: 0 } }
        ]
      },
      include: [
        {
          model: this.orderRepo.models.ServiceCategory,
          attributes: ['category_id', 'name']
        }
      ],
      order: [
        [{ model: this.orderRepo.models.ServiceCategory }, 'name', 'ASC'],
        ['name', 'ASC']
      ]
    });

    return items.map((it) => ({
      service_item_id: it.service_item_id,
      name: it.name,
      price: Number.parseFloat(it.price || 0),
      stock_quantity: it.stock_quantity,
      track_inventory: Boolean(it.track_inventory),
      category_id: it.category_id,
      category_name: it.ServiceCategory ? it.ServiceCategory.name : '',
      image_url: it.image_url || null
    }));
  }

  // Khách hàng xem lịch sử đơn của mình (CC = 0)
  getMyOrders(memberId, query = {}) {
    const { limit = 20, page = 1 } = query;
    const parsedLimit = Number.parseInt(limit, 10);
    const offset = (Math.max(1, Number.parseInt(page, 10)) - 1) * parsedLimit;
    return this.getOrderHistory({ memberId }, { limit, offset });
  }

  // Kiểm tra phiên chơi phòng máy của khách hàng (CC = 5)
  async checkCustomerSession(memberId) {
    const parsedMemberId = Number.parseInt(memberId, 10);
    if (!parsedMemberId || Number.isNaN(parsedMemberId)) {
      return {
        can_order: false,
        reason: 'INVALID_MEMBER',
        message: 'Mã hội viên không hợp lệ.',
        computer_name: null,
        is_remote: false
      };
    }

    const sessionIncludes = [{ model: this.orderRepo.models.Computer, as: 'computer' }];
    if (this.orderRepo.models.RemotePairing) {
      sessionIncludes.push({
        model: this.orderRepo.models.RemotePairing,
        as: 'remotePairings',
        where: {
          status: { [Op.in]: [RemotePairingStatus.PENDING, RemotePairingStatus.CONFIRMING, RemotePairingStatus.PAIRED] }
        },
        required: false
      });
    }

    const activeSession = await this.orderRepo.models.RentalSession.findOne({
      where: {
        member_id: parsedMemberId,
        status: this.orderRepo.models.RentalSession.Status.ACTIVE
      },
      include: sessionIncludes
    });

    if (!activeSession) {
      return {
        can_order: false,
        reason: 'NO_ACTIVE_SESSION',
        message: 'Bạn cần có phiên chơi đang hoạt động tại phòng máy để đặt dịch vụ F&B.',
        computer_name: null,
        is_remote: false
      };
    }

    const activePairings = activeSession.remotePairings || [];
    const isRemote = activePairings.length > 0 || activeSession.computer?.status === ComputerStatus.REMOTE;
    if (isRemote) {
      return {
        can_order: false,
        reason: 'REMOTE_SESSION',
        message: 'Dịch vụ F&B chỉ phục vụ khách chơi trực tiếp tại phòng máy. Tài khoản của bạn đang trong phiên chơi từ xa (Remote).',
        computer_name: activeSession.computer?.computer_name || null,
        is_remote: true
      };
    }

    return {
      can_order: true,
      reason: null,
      message: 'Phiên chơi hợp lệ tại phòng máy.',
      computer_name: activeSession.computer?.computer_name || null,
      is_remote: false
    };
  }
}

module.exports = new OrderService();
module.exports.OrderService = OrderService;