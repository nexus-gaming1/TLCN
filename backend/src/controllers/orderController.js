const orderService = require('../services/orderService');
const computerSocketService = require('../services/computerSocketService');
const { ValidationError, NotFoundError } = require('../utils/errors');

class OrderController {
  constructor(service = orderService) {
    this.orderService = service;
  }


  // ----------------------------------------------------
  // 1. Nhóm API gọi món, đơn cá nhân ( khách hàng)
 
  async getAvailableMenu(req, res, next) {
    try {
      const menu = await this.orderService.getAvailableMenu();
      return res.json({
        status: 'success',
        data: menu,
        message: 'Lấy thực đơn phục vụ thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async _resolveOrderMemberId(req) {
    const isStaffOrAdmin = req.user.role === 'EMPLOYEE' || req.user.role === 'ADMIN';
    if (!isStaffOrAdmin) {
      return req.user.user_id;
    }

    const rawTarget = req.body?.target_member_id;
    const targetText = rawTarget === undefined || rawTarget === null ? '' : String(rawTarget).trim();
    if (!targetText) {
      throw new ValidationError(
        'Nhân viên tạo đơn tại quầy bắt buộc phải chọn tài khoản hội viên (target_member_id)'
      );
    }

    if (/^\d+$/.test(targetText)) {
      const parsedId = Number.parseInt(targetText, 10);
      if (!Number.isSafeInteger(parsedId) || parsedId <= 0) {
        throw new ValidationError('Mã hội viên (target_member_id) phải là số nguyên dương hợp lệ');
      }
      return parsedId;
    }

    // Chỉ tìm tài khoản User chưa bị xóa mềm (is_deleted = false)
    const userObj = await this.orderService.orderRepo.models.User.findOne({
      where: { username: targetText, is_deleted: false },
      include: [{ model: this.orderService.orderRepo.models.Member, as: 'memberProfile' }]
    });
    if (!userObj?.memberProfile) {
      throw new NotFoundError(`Không tìm thấy tài khoản hội viên có tên '${targetText}'`);
    }
    return userObj.memberProfile.member_id;
  }
  

  async createOrder(req, res, next) {
    try {
      const memberId = await this._resolveOrderMemberId(req);
      const order = await this.orderService.createOrder(memberId, req.body, req.user);
      if (order.payment_method === 'WALLET') {
        await computerSocketService.syncMemberSessionTime(memberId);
      }
      return res.status(201).json({
        status: 'success',
        data: order,
        message: 'Đặt món thành công'
      });
    } catch (error) {
      return next(error);
    }
  }

  async getMyOrders(req, res, next) {
    try {
      const memberId = req.user.user_id;
      const result = await this.orderService.getMyOrders(memberId, req.query);

      return res.json({
        status: 'success',
        data: result,
        message: 'Lấy danh sách đơn hàng cá nhân thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async customerCancelOrder(req, res, next) {
    try {
      const orderId = req.params.id;
      const memberId = req.user.user_id;
      const result = await this.orderService.customerCancelOrder(orderId, memberId);
      await computerSocketService.syncMemberSessionTime(memberId);

      return res.json({
        status: 'success',
        data: result,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }

  async checkSessionStatus(req, res, next) {
    try {
      const memberId = req.user.user_id;
      const data = await this.orderService.checkCustomerSession(memberId);
      return res.json({
        status: 'success',
        data,
        message: 'Kiểm tra phiên chơi thành công'
      });
    } catch (error) {
      next(error);
    }
  }


  // ------------------------------------------------------------------------
  // 2. Nhóm API của nhân viên 

  async getStaffPendingOrders(req, res, next) {
    try {
      const result = await this.orderService.getStaffPendingOrders(req.query);
      return res.json({
        status: 'success',
        data: result.data,
        total: result.total,
        counts: result.counts,
        message: 'Lấy danh sách đơn hàng cho bếp thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async updateOrderStatus(req, res, next) {
    try {
      const orderId = req.params.id;
      const { status } = req.body;
      const staffId = req.user.user_id;

      const result = await this.orderService.updateOrderStatus(orderId, status, staffId);
      return res.json({
        status: 'success',
        data: result,
        message: `Đã cập nhật trạng thái đơn hàng sang ${status}`
      });
    } catch (error) {
      next(error);
    }
  }

  async confirmCashPayment(req, res, next) {
    try {
      const orderId = req.params.id;
      const staffId = req.user.user_id;
      const result = await this.orderService.confirmOrderPayment(orderId, staffId, req.body || {});
      const methodLabel =
        result.payment_method === 'VIETQR' ? 'chuyển khoản VietQR' : 'tiền mặt';
      return res.json({
        status: 'success',
        data: result,
        message: `Xác nhận thu ${methodLabel} thành công`
      });
    } catch (error) {
      next(error);
    }
  }

  async staffCancelOrder(req, res, next) {
    try {
      const orderId = req.params.id;
      const { reason, refund_method } = req.body || {};
      const staffId = req.user.user_id;

      const result = await this.orderService.staffCancelOrder(orderId, staffId, reason, refund_method);
      if (result.used_by) {
        await computerSocketService.syncMemberSessionTime(result.used_by);
      }
      return res.json({
        status: 'success',
        data: result,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }

  //Hoàn tiền sự cố sau khi giao
  async refundCompletedOrder(req, res, next) {
    try {
      const orderId = req.params.id;
      const staffId = req.user.user_id;
      const { amount, reason, refund_method, items } = req.body || {};
      const result = await this.orderService.refundCompletedOrder(orderId, staffId, {
        amount,
        reason,
        refund_method,
        items
      });
      if (result.used_by) {
        await computerSocketService.syncMemberSessionTime(result.used_by);
      }
      return res.json({
        status: 'success',
        data: result,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }

  // Hủy giao dịch hoàn tiền nhập nhầm (ADMIN và EMPLOYEE)
  async reverseOrderRefund(req, res, next) {
    try {
      const { orderId, transactionId } = req.params;
      const staffId = req.user.user_id;
      const { reason, restock_deductions } = req.body || {};
      const result = await this.orderService.reverseOrderRefund(
        orderId,
        transactionId,
        staffId,
        reason,
        { restock_deductions: Array.isArray(restock_deductions) ? restock_deductions : [] }
      );
      return res.json({
        status: 'success',
        data: result,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }
  
  
  // ------------------------------------------------------------------------
  // 3. NNhóm API quản trị và chi tiết ( admin)

  async getOrderHistory(req, res, next) {
    try {
      const { status, paymentStatus, startDate, endDate, search, page = 1, limit = 20 } = req.query;
      const pagination = {
        limit: parseInt(limit, 10),
        offset: (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10)
      };

      const result = await this.orderService.getOrderHistory(
        { status, paymentStatus, startDate, endDate, search },
        pagination
      );

      return res.json({
        status: 'success',
        data: result.data,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: Math.ceil(result.total / result.limit) || 1
        },
        message: 'Lấy lịch sử đơn hàng thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrderById(req, res, next) {
    try {
      const orderId = req.params.id;
      const order = await this.orderService.getOrderById(orderId, req.user);

      return res.json({
        status: 'success',
        data: order,
        message: 'Lấy chi tiết đơn hàng thành công'
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new OrderController();
module.exports.OrderController = OrderController;