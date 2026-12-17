const orderRepository = require('../repositories/orderRepository');
const {
  UserRole,
  UserStatus,
  OrderStatus,
  PaymentStatus,
  PaymentMethodEnum,
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum,
  ComputerStatus
} = require('../constants/enums');
const { ValidationError, NotFoundError, BusinessLogicError } = require('../utils/errors');
const orderSocketService = require('./orderSocketService');
const computerSocketService = require('./computerSocketService');

class OrderService {
  constructor(orderRepo = orderRepository) {
    this.orderRepo = orderRepo;
  }

  //Helper: Tính tổng tiền của đơn hàng từ danh sách items
  calculateTotal(orderItems = []) {
    return orderItems.reduce((sum, item) => {
      const price = parseFloat(item.price || 0);
      const qty = parseInt(item.quantity || 0, 10);
      return sum + (price * qty);
    }, 0);
  }


    // Helper 1: Tìm phương thức thanh toán gốc của đơn hàng (CASH hoặc WALLET)
  _resolveOriginalPaymentMethod(txList = []) {
    const saleTxn = txList.find(
      (tx) => tx.type === TransactionType.INCOME && tx.category === TransactionCategory.SERVICE_SALE
    );
    return saleTxn ? saleTxn.payment_method : PaymentMethodEnum.WALLET;
  }

  // Helper 2: Tính toán số liệu hoàn tiền chuẩn (SUM(REFUND) - SUM(REFUND_REVERSAL)) và lịch sử hoàn
  _computeOrderRefundMetrics(txList = [], orderTotal = 0) {
    const revPattern = /^REV-(\d+)$/;
    const reversedOriginIds = new Set(
      txList
        .filter((tx) => tx.type === TransactionType.INCOME && tx.category === TransactionCategory.REFUND_REVERSAL)
        .map((tx) => {
          const match = revPattern.exec(String(tx.txn_code || ''));
          return match ? Number(match[1]) : null;
        })
        .filter(Boolean)
    );

    const totalRefundedRaw = txList
      .filter((tx) => tx.type === TransactionType.EXPENSE && tx.category === TransactionCategory.REFUND)
      .reduce((sum, tx) => sum + Number.parseFloat(tx.amount || 0), 0);

    const totalReversed = txList
      .filter((tx) => tx.type === TransactionType.INCOME && tx.category === TransactionCategory.REFUND_REVERSAL)
      .reduce((sum, tx) => sum + Number.parseFloat(tx.amount || 0), 0);

    const alreadyRefunded = Math.max(0, totalRefundedRaw - totalReversed);
    const remainingRefundable = Math.max(0, orderTotal - alreadyRefunded);

    const refundTransactions = txList
      .filter((tx) => tx.type === TransactionType.EXPENSE && tx.category === TransactionCategory.REFUND)
      .map((tx) => ({
        transaction_id: tx.transaction_id,
        amount: Number.parseFloat(tx.amount || 0),
        payment_method: tx.payment_method,
        notes: tx.notes || tx.description || '',
        created_at: tx.created_at,
        is_reversed: reversedOriginIds.has(Number(tx.transaction_id))
      }));

    return { alreadyRefunded, remainingRefundable, refundTransactions };
  }

  // Helper 3a: Kiểm tra hợp lệ dữ liệu 1 món hoàn trả (chặn Combo/0đ, CC = 8)
  _validateSingleItemRefund(reqItem, itemMap) {
    const itemId = Number(reqItem.service_item_id);
    const refundQty = Number.parseInt(reqItem.refund_quantity, 10);
    const restockQty = Number.parseInt(reqItem.restock_quantity || 0, 10);

    if (!Number.isSafeInteger(itemId) || !Number.isSafeInteger(refundQty) || refundQty <= 0) {
      throw new ValidationError('Dữ liệu món hoàn trả không hợp lệ (số lượng hoàn phải > 0)');
    }
    if (!Number.isSafeInteger(restockQty) || restockQty < 0 || restockQty > refundQty) {
      throw new ValidationError('Số lượng nhập lại kho không hợp lệ (không được âm hoặc vượt quá số lượng hoàn)');
    }

    const orderItem = itemMap.get(itemId);
    if (!orderItem) {
      throw new NotFoundError(`Món #${itemId} không thuộc đơn hàng này`);
    }

    const isComboItem = Boolean(Number(orderItem.is_combo_item || 0));
    const unitPrice = Number.parseFloat(orderItem.price || 0);
    if (isComboItem || Number.isNaN(unitPrice) || unitPrice <= 0) {
      throw new BusinessLogicError(
        `Món "${orderItem.item_name}" thuộc gói Combo hoặc có đơn giá 0đ nên không hỗ trợ hoàn tiền theo món`
      );
    }

    const alreadyRefundedQty = Number.parseInt(orderItem.refunded_quantity || 0, 10);
    const maxRefundableQty = orderItem.quantity - alreadyRefundedQty;
    if (refundQty > maxRefundableQty) {
      throw new BusinessLogicError(
        `Món "${orderItem.item_name}" chỉ còn tối đa ${maxRefundableQty} phần có thể hoàn tiền`
      );
    }

    return { itemId, refundQty, restockQty, orderItem, alreadyRefundedQty };
  }

  // Helper 3b: Đồng bộ tồn kho & tách rõ Nhập kho / Hủy bỏ (KHÔNG tự sửa is_available, CC = 8)
  async _syncItemInventoryOnRefund(orderItem, itemId, refundQty, restockQty, transaction) {
    const findOptions = { transaction };
    if (restockQty > 0 && transaction?.LOCK) {
      findOptions.lock = transaction.LOCK.UPDATE;
    }

    const dbItem = await this.orderRepo.models.ServiceItem.findByPk(itemId, findOptions);
    const isTracked = Boolean(dbItem?.track_inventory);

    if (restockQty === 0) {
      return {
        restockLabel: '',
        discardLabel: isTracked ? `${refundQty}x ${orderItem.item_name}` : ''
      };
    }
    if (!isTracked) {
      throw new BusinessLogicError(
        `Món "${orderItem.item_name}" là món chế biến không quản lý tồn kho, không thể nhập lại kho`
      );
    }

    const alreadyRestockedQty = Number.parseInt(orderItem.restocked_quantity || 0, 10);
    if (alreadyRestockedQty + restockQty > orderItem.quantity) {
      throw new BusinessLogicError(
        `Số lượng nhập lại kho của "${orderItem.item_name}" vượt quá số lượng đã mua`
      );
    }

    dbItem.stock_quantity = (dbItem.stock_quantity || 0) + restockQty;
    await this.orderRepo.save(dbItem, transaction);
    orderItem.restocked_quantity = alreadyRestockedQty + restockQty;

    const discardedQty = refundQty - restockQty;
    return {
      restockLabel: `${restockQty}x ${orderItem.item_name}`,
      discardLabel: discardedQty > 0 ? `${discardedQty}x ${orderItem.item_name}` : ''
    };
  }

  // Helper 3c: Điều phối hoàn theo từng món (CC = 5)
  async _applyItemLevelRefunds(orderItems, requestedItems, transaction) {
    const itemMap = new Map(orderItems.map((oi) => [Number(oi.service_item_id), oi]));
    let calculatedAmount = 0;
    const summaryParts = [];
    const restockedParts = [];
    const discardedParts = [];

    for (const reqItem of requestedItems) {
      const { itemId, refundQty, restockQty, orderItem, alreadyRefundedQty } =
        this._validateSingleItemRefund(reqItem, itemMap);

      orderItem.refunded_quantity = alreadyRefundedQty + refundQty;
      calculatedAmount += Number.parseFloat(orderItem.price || 0) * refundQty;
      summaryParts.push(`${refundQty}x ${orderItem.item_name}`);

      const { restockLabel, discardLabel } = await this._syncItemInventoryOnRefund(
        orderItem,
        itemId,
        refundQty,
        restockQty,
        transaction
      );
      if (restockLabel) restockedParts.push(restockLabel);
      if (discardLabel) discardedParts.push(discardLabel);

      await this.orderRepo.save(orderItem, transaction);
    }

    return {
      calculatedAmount: Math.round(calculatedAmount * 100) / 100,
      summaryText: summaryParts.join(', '),
      restockText: restockedParts.join(', '),
      discardText: discardedParts.join(', ')
    };
  }

  //Tạo đơn hàng mới (Hỗ trợ Khách tại máy trạm và nhân viên tạo tại quầy )}
  // Các helper hỗ trợ ------------------------------------
  // Helper: Chuẩn hóa và gộp các món trùng trong giỏ hàng (CC = 5)
  _buildOrderItemQuantityMap(items) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new ValidationError('Giỏ hàng không được để trống');
    }
    const itemQuantityMap = new Map();
    for (const it of items) {
      const itemId = Number(it.service_item_id);
      const qty = Number(it.quantity);
      if (!Number.isSafeInteger(itemId) || itemId <= 0) {
        throw new ValidationError('Mã món dịch vụ không hợp lệ (phải là số nguyên dương)');
      }
      if (!Number.isSafeInteger(qty) || qty <= 0) {
        throw new ValidationError('Số lượng từng món phải là số nguyên dương');
      }
      itemQuantityMap.set(itemId, (itemQuantityMap.get(itemId) || 0) + qty);
    }
    return itemQuantityMap;
  }

  // Helper: Xác nhận tài khoản hội viên còn hoạt động (ACTIVE và chưa xóa mềm) trước khi tạo đơn (CC = 4)
  _assertMemberAccountActive(member, parsedMemberId) {
    if (!member) {
      throw new NotFoundError(`Không tìm thấy thông tin hội viên #${parsedMemberId}`);
    }
    const userInfo = member.userInfo;
    if (!userInfo || userInfo.is_deleted) {
      throw new BusinessLogicError('Tài khoản hội viên đã bị xóa hoặc không còn hoạt động');
    }
    if (userInfo.status !== UserStatus.ACTIVE) {
      throw new BusinessLogicError(
        `Tài khoản hội viên đang ở trạng thái ${userInfo.status}, không thể tạo đơn dịch vụ`
      );
    }
  }

  // Helper: Đồng bộ số dư ví & giờ chơi còn lại qua Socket.IO sau khi DB transaction đã commit (CC = 2)
  async _syncMemberWalletSocketSafe(memberId) {
    if (!memberId) return;
    try {
      await computerSocketService.syncMemberSessionTime(memberId);
    } catch (err) {
      console.warn('[OrderService] Đồng bộ socket số dư ví sau đơn dịch vụ thất bại:', err.message);
    }
  }

  // Helper: Xác định vị trí phục vụ — CHẶN CỨNG phiên REMOTE cho cả khách lẫn nhân viên tại quầy (CC = 5)
  async _resolveOrderComputerName(parsedMemberId, isStaffOrAdmin) {
    const activeSession = await this.orderRepo.models.RentalSession.findOne({
      where: {
        member_id: parsedMemberId,
        status: this.orderRepo.models.RentalSession.Status.ACTIVE
      },
      include: [{ model: this.orderRepo.models.Computer, as: 'computer' }]
    });

    const isRemoteSession = activeSession?.computer?.status === ComputerStatus.REMOTE;
    // Chặn tuyệt đối tạo đơn dịch vụ cho phiên chơi từ xa (áp dụng cho cả khách tự đặt và nhân viên tạo tại quầy)
    if (isRemoteSession) {
      throw new BusinessLogicError(
        'Dịch vụ chỉ phục vụ trực tiếp tại quán. Tài khoản đang trong phiên thuê máy từ xa (REMOTE) nên không thể tạo đơn dịch vụ.'
      );
    }

    if (!isStaffOrAdmin) {
      if (!activeSession) {
        throw new BusinessLogicError('Bạn cần có phiên chơi đang hoạt động tại phòng máy để đặt dịch vụ.');
      }
      return activeSession.computer?.computer_name || null;
    }

    // Nhân viên tạo đơn tại quầy: nếu khách đang ngồi máy trong quán thì gắn tên máy, ngược lại gắn 'Tại quầy'
    if (activeSession?.computer) {
      return activeSession.computer.computer_name;
    }
    return 'Tại quầy';
  }

  // Helper: Kiểm tra sẵn sàng, tồn kho và snapshot đơn giá cho từng món (CC = 7)
  _validateAndSnapshotOrderItems(dbItems, itemQuantityMap) {
    let totalAmount = 0;
    const orderItemsSnapshot = [];

    for (const dbItem of dbItems) {
      const requestedQty = itemQuantityMap.get(dbItem.service_item_id);
      if (!dbItem.is_available) {
        throw new BusinessLogicError(`Món "${dbItem.name}" hiện tạm ngưng phục vụ`);
      }
      if (dbItem.track_inventory) {
        if (dbItem.stock_quantity <= 0) {
          throw new BusinessLogicError(`Món "${dbItem.name}" hiện đã hết hàng`);
        }
        if (dbItem.stock_quantity < requestedQty) {
          throw new BusinessLogicError(
            `Món "${dbItem.name}" không đủ số lượng tồn kho (Còn lại: ${dbItem.stock_quantity}, Yêu cầu: ${requestedQty})`
          );
        }
      }

      const unitPrice = Number.parseFloat(dbItem.price || 0);
      totalAmount += unitPrice * requestedQty;
      orderItemsSnapshot.push({
        service_item_id: dbItem.service_item_id,
        item_name: dbItem.name,
        price: unitPrice,
        quantity: requestedQty,
        dbItemInstance: dbItem
      });
    }
    return { totalAmount, orderItemsSnapshot };
  }
  
  // Helper: Kiểm tra phương thức thanh toán theo vai trò (Quầy cho WALLET/CASH/VIETQR; Khách chỉ WALLET/CASH, CC = 4)
  _validateCreateOrderPaymentMethod(paymentMethod, isStaffOrAdmin) {
    const allowedMethods = isStaffOrAdmin
      ? [PaymentMethodEnum.WALLET, PaymentMethodEnum.CASH, PaymentMethodEnum.VIETQR]
      : [PaymentMethodEnum.WALLET, PaymentMethodEnum.CASH];
    if (!allowedMethods.includes(paymentMethod)) {
      const msg = isStaffOrAdmin
        ? 'Phương thức thanh toán không hợp lệ (Chỉ chấp nhận WALLET, CASH hoặc VIETQR)'
        : 'Khách hàng tự đặt đơn chỉ chấp nhận thanh toán bằng Ví hội viên (WALLET) hoặc Tiền mặt (CASH)';
      throw new ValidationError(msg);
    }
  }

  _buildCreateOrderTxnDescription(orderId, paymentMethod, staffId, itemCount) {
    if (paymentMethod === PaymentMethodEnum.VIETQR) {
      return `[Đơn dịch vụ #${orderId}] Thu chuyển khoản VietQR tại quầy bởi nhân viên #${staffId} (${itemCount} món)`;
    }
    if (paymentMethod === PaymentMethodEnum.CASH) {
      return `[Đơn dịch vụ #${orderId}] Thu tiền mặt tại quầy bởi nhân viên #${staffId} (${itemCount} món)`;
    }
    return `[Đơn dịch vụ #${orderId}] Hội viên thanh toán ví (${itemCount} món)`;
  }

  // Helper: Xác định đơn có được ghi nhận PAID & tạo giao dịch ngay lúc tạo hay không (CC = 4)
  _resolveCreateOrderPaidImmediately(paymentMethod, isStaffOrAdmin, collectNow) {
    if (paymentMethod === PaymentMethodEnum.WALLET) return true;
    if (!isStaffOrAdmin) return false;
    if (paymentMethod === PaymentMethodEnum.VIETQR) return true;
    return paymentMethod === PaymentMethodEnum.CASH && Boolean(collectNow);
  }

  // Tạo đơn hàng mới (Hỗ trợ Khách tại máy trạm và Nhân viên tạo tại quầy, CC = 7)
  async createOrder(memberId, payload = {}, requestingUser = null) {
    const {
      paymentMethod = PaymentMethodEnum.WALLET,
      items = [],
      collectNow = false
    } = payload;
    const parsedMemberId = Number.parseInt(memberId, 10);
    if (!Number.isSafeInteger(parsedMemberId) || parsedMemberId <= 0) {
      throw new ValidationError('Mã hội viên đặt món không hợp lệ');
    }
    const isStaffOrAdmin = Boolean(
      requestingUser && (requestingUser.role === UserRole.EMPLOYEE || requestingUser.role === UserRole.ADMIN)
    );
    this._validateCreateOrderPaymentMethod(paymentMethod, isStaffOrAdmin);

    const itemQuantityMap = this._buildOrderItemQuantityMap(items);
    const uniqueItemIds = Array.from(itemQuantityMap.keys());
    const detectedComputerName = await this._resolveOrderComputerName(parsedMemberId, isStaffOrAdmin);

    const orderResult = await this.orderRepo.runInTransaction(async (t) => {
      const member = await this.orderRepo.findMemberByIdWithLock(parsedMemberId, t);
      this._assertMemberAccountActive(member, parsedMemberId);

      const dbItems = await this.orderRepo.findItemsByIdsWithLock(uniqueItemIds, t);
      if (dbItems.length !== uniqueItemIds.length) {
        throw new NotFoundError('Một hoặc nhiều món dịch vụ không tồn tại trong hệ thống');
      }

      const { totalAmount, orderItemsSnapshot } = this._validateAndSnapshotOrderItems(dbItems, itemQuantityMap);
      const isWalletPayment = paymentMethod === PaymentMethodEnum.WALLET;
      const isPaidImmediately = this._resolveCreateOrderPaidImmediately(
        paymentMethod,
        isStaffOrAdmin,
        collectNow
      );

      if (isWalletPayment) {
        const currentBalance = Number.parseFloat(member.real_balance || 0);
        if (currentBalance < totalAmount) {
          throw new BusinessLogicError(
            `Số dư ví không đủ (Số dư: ${currentBalance.toLocaleString('vi-VN')}đ, Cần thanh toán: ${totalAmount.toLocaleString('vi-VN')}đ)`
          );
        }
        member.real_balance = currentBalance - totalAmount;
        await this.orderRepo.save(member, t);
      }

      // Trừ tồn kho (KHÔNG tự động thay đổi is_available — tách biệt hoàn toàn quyền bật/tắt thủ công)
      for (const snap of orderItemsSnapshot) {
        const itemInstance = snap.dbItemInstance;
        if (itemInstance.track_inventory) {
          itemInstance.stock_quantity -= snap.quantity;
          await this.orderRepo.save(itemInstance, t);
        }
      }

      const staffId = isStaffOrAdmin ? requestingUser.user_id : null;
      const newOrder = await this.orderRepo.createOrder({
        used_by: parsedMemberId,
        status: OrderStatus.PENDING,
        payment_status: isPaidImmediately ? PaymentStatus.PAID : PaymentStatus.UNPAID,
        total_amount: totalAmount,
        processed_by: staffId
      }, { transaction: t });

      const itemsToInsert = orderItemsSnapshot.map((snap) => ({
        order_id: newOrder.order_id,
        service_item_id: snap.service_item_id,
        item_name: snap.item_name,
        price: snap.price,
        quantity: snap.quantity
      }));
      await this.orderRepo.bulkCreateOrderItems(itemsToInsert, { transaction: t });

      let createdTxn = null;
      if (isPaidImmediately) {
        createdTxn = await this.orderRepo.createFinancialTransaction({
          type: TransactionType.INCOME,
          category: TransactionCategory.SERVICE_SALE,
          amount: totalAmount,
          payment_method: paymentMethod,
          status: TransactionStatusEnum.COMPLETED,
          order_id: newOrder.order_id,
          used_by: parsedMemberId,
          processed_by: staffId,
          description: this._buildCreateOrderTxnDescription(newOrder.order_id, paymentMethod, staffId, items.length)
        }, { transaction: t });
      }
      return {
        order_id: newOrder.order_id,
        status: newOrder.status,
        payment_status: newOrder.payment_status,
        payment_method: isPaidImmediately ? paymentMethod : null,
        total_amount: totalAmount,
        new_balance: Number.parseFloat(member.real_balance || 0),
        items: itemsToInsert,
        computer_name: detectedComputerName,
        customer_name: member.userInfo?.full_name || member.userInfo?.username || `Hội viên #${parsedMemberId}`,
        transaction_id: createdTxn ? createdTxn.transaction_id : null,
        created_at: newOrder.created_at
      };
    });

    orderSocketService.notifyOrderCreated(orderResult);
    // Nếu đơn trừ tiền từ Ví, đồng bộ lại số dư & thời gian chơi còn lại lên Sơ đồ phòng máy và PC Agent
    if (orderResult.payment_method === PaymentMethodEnum.WALLET) {
      await this._syncMemberWalletSocketSafe(parsedMemberId);
    }
    return orderResult;
  }

  // Cập nhật trạng thái đơn hàng (Dành cho nhân viên )
  async updateOrderStatus(orderId, newStatus, staffId = null) {
    const validStatuses = Object.values(OrderStatus);
    if (!validStatuses.includes(newStatus)) {
      throw new ValidationError(`Trạng thái không hợp lệ: ${newStatus}`);
    }

    const updatedResult = await this.orderRepo.runInTransaction(async (t) => {
      // Khóa đơn hàng để tránh 2 nhân viên cùng bấm thao tác cùng lúc
      const order = await this.orderRepo.findOrderByIdWithLock(orderId, t);
      if (!order) {
        throw new NotFoundError(`Không tìm thấy đơn hàng #${orderId}`);
      }

      // Chặn cập nhật nếu đơn đã ở trạng thái kết thúc
      if (order.status === OrderStatus.COMPLETED) {
        throw new BusinessLogicError('Đơn hàng đã hoàn thành, không thể thay đổi trạng thái');
      }
      if (order.status === OrderStatus.CANCELLED) {
        throw new BusinessLogicError('Đơn hàng đã bị hủy trước đó, không thể chỉnh sửa');
      }

      // Hủy đơn bắt buộc phải gọi API staffCancelOrder có lý do (reason) và xử lý hoàn tiền 
      if (newStatus === OrderStatus.CANCELLED) {
        throw new BusinessLogicError(
          'Để hủy đơn hàng, vui lòng sử dụng chức năng Hủy đơn và cung cấp lý do hủy'
        );
      }

      //State Machine: Hỗ trợ chuyển PREPARING -> COMPLETED
      const ALLOWED_TRANSITIONS = {
          [OrderStatus.PENDING]: [OrderStatus.PREPARING],
          [OrderStatus.PREPARING]: [OrderStatus.COMPLETED], 
          [OrderStatus.COMPLETED]: [],
          [OrderStatus.CANCELLED]: []
      };

      if (!ALLOWED_TRANSITIONS[order.status]?.includes(newStatus)) {
        throw new BusinessLogicError(`Không thể chuyển trạng thái đơn hàng từ "${order.status}" sang "${newStatus}"`);
      }

      // Tách biệt hoàn toàn trạng thái phục vụ (status) và thanh toán (payment_status):
      // Cho phép PENDING -> PREPARING -> COMPLETED bình thường kể cả khi khách trả tiền mặt sau (UNPAID)

      // Cập nhật trạng thái và nhân viên phụ trách
      order.status = newStatus;
      if (staffId) order.processed_by = staffId;
      await this.orderRepo.save(order, t);

      return {
        order_id: order.order_id,
        status: order.status,
        payment_status: order.payment_status,
        processed_by: order.processed_by,
        used_by: order.used_by
      };
    });

     // Phát Socket đồng bộ trạng thái đơn
    orderSocketService.notifyOrderUpdated(updatedResult, updatedResult.used_by);
    return updatedResult;
  }

  
  // Helper: Chuẩn hóa và kiểm tra phương thức thu tiền tại quầy (chỉ chấp nhận CASH hoặc VIETQR, CC = 4)
  _resolveCollectionPaymentMethod(options = {}) {
    const rawMethod = options?.paymentMethod || options?.payment_method || PaymentMethodEnum.CASH;
    const normalized = String(rawMethod).toUpperCase().trim();
    if (normalized !== PaymentMethodEnum.CASH && normalized !== PaymentMethodEnum.VIETQR) {
      throw new ValidationError(
        'Phương thức thu tiền tại quầy chỉ chấp nhận Tiền mặt (CASH) hoặc Chuyển khoản (VIETQR)'
      );
    }
    return normalized;
  }

  // Helper: Cập nhật trạng thái phục vụ tùy chọn khi xác nhận thu tiền (CC = 4)
  _applyPaymentCollectionStatus(order, { completeOrder = false, startPreparing = false }) {
    const canTransitionToComplete =
      order.status === OrderStatus.PENDING || order.status === OrderStatus.PREPARING;
    if (completeOrder && canTransitionToComplete) {
      order.status = OrderStatus.COMPLETED;
      return;
    }
    if (startPreparing && order.status === OrderStatus.PENDING) {
      order.status = OrderStatus.PREPARING;
    }
  }

  // Xác nhận thu tiền cho đơn UNPAID tại quầy (hỗ trợ CASH & VIETQR, giữ tương thích ngược mặc định CASH, CC = 5)
  async confirmCashPayment(orderId, staffId, options = {}) {
    const { startPreparing = false, completeOrder = false } = options || {};
    const collectionMethod = this._resolveCollectionPaymentMethod(options);
    const methodText =
      collectionMethod === PaymentMethodEnum.VIETQR ? 'chuyển khoản VietQR' : 'tiền mặt';

    const paymentResult = await this.orderRepo.runInTransaction(async (t) => {
      const order = await this.orderRepo.findOrderByIdWithLock(orderId, t);
      if (!order) {
        throw new NotFoundError(`Không tìm thấy đơn hàng #${orderId}`);
      }
      if (order.payment_status === PaymentStatus.PAID) {
        throw new BusinessLogicError('Đơn hàng này đã được thanh toán rồi');
      }
      if (order.status === OrderStatus.CANCELLED) {
        throw new BusinessLogicError('Không thể thu tiền cho đơn hàng đã bị hủy');
      }

      const orderItems = order.orderItems || order.ServiceOrderItems || [];
      const totalAmount = this.calculateTotal(orderItems);

      order.payment_status = PaymentStatus.PAID;
      this._applyPaymentCollectionStatus(order, { completeOrder, startPreparing });
      order.processed_by = staffId;
      await this.orderRepo.save(order, t);

      const txn = await this.orderRepo.createFinancialTransaction({
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        amount: totalAmount,
        payment_method: collectionMethod,
        status: TransactionStatusEnum.COMPLETED,
        order_id: order.order_id,
        used_by: order.used_by,
        processed_by: staffId,
        description: `[Đơn hàng #${order.order_id}] Thu ${methodText} tại quầy bởi nhân viên #${staffId}`
      }, { transaction: t });

      return {
        order_id: order.order_id,
        status: order.status,
        payment_status: order.payment_status,
        payment_method: collectionMethod,
        total_amount: totalAmount,
        transaction_id: txn.transaction_id,
        processed_by: staffId,
        used_by: order.used_by
      };
    });

    orderSocketService.notifyOrderUpdated(paymentResult, paymentResult.used_by);
    return paymentResult;
  }

  // Alias ngữ nghĩa chuẩn cho xác nhận thu tiền tại quầy (CASH / VIETQR)
  confirmOrderPayment(orderId, staffId, options = {}) {
    return this.confirmCashPayment(orderId, staffId, options);
  }

  // Helper dùng chung: Hoàn lại tồn kho cho các món có track_inventory = true (KHÔNG tự sửa is_available, CC = 5)
  async _restockCancelledOrderItems(orderItems, transaction) {
    const findOptions = { transaction };
    if (transaction?.LOCK) {
      findOptions.lock = transaction.LOCK.UPDATE;
    }
    for (const oi of orderItems) {
      const item = await this.orderRepo.models.ServiceItem.findByPk(oi.service_item_id, findOptions);
      if (item?.track_inventory) {
        item.stock_quantity = (item.stock_quantity || 0) + oi.quantity;
        await this.orderRepo.save(item, transaction);
      }
    }
  }

  // Helper dùng chung: Cộng hoàn tiền vào ví hội viên trong transaction có khóa bi quan (CC = 1)
  async _creditWalletBalance(memberId, amount, transaction) {
    const member = await this.orderRepo.findMemberByIdWithLock(memberId, transaction);
    if (!member) return;
    member.real_balance = Number.parseFloat(member.real_balance || 0) + amount;
    await this.orderRepo.save(member, transaction);
  }

  // Helper dùng chung: Hoàn tiền theo phương thức thực tế (WALLET hoặc CASH) nếu đơn bị hủy đã thanh toán.
  // Trả về true nếu có hoàn tiền về Ví (để caller đồng bộ socket sau khi commit). (CC = 3)
  async _refundCancelledOrderIfPaid(
    order,
    orderItems,
    { processedBy, buildDescription, notes, refundMethod = null },
    transaction
  ) {
    if (order.payment_status !== PaymentStatus.PAID) return false;
    const refundAmount = this.calculateTotal(orderItems);
    const txList = order.transactions || order.financialTransactions || [];
    const targetMethod = this._resolveTargetRefundMethod(txList, refundMethod);
    const isWalletRefund = targetMethod === PaymentMethodEnum.WALLET;

    if (isWalletRefund) {
      await this._creditWalletBalance(order.used_by, refundAmount, transaction);
    }
    await this.orderRepo.createFinancialTransaction({
      type: TransactionType.EXPENSE,
      category: TransactionCategory.REFUND,
      amount: refundAmount,
      payment_method: targetMethod,
      status: TransactionStatusEnum.COMPLETED,
      order_id: order.order_id,
      used_by: order.used_by,
      processed_by: processedBy,
      description: buildDescription(targetMethod),
      notes
    }, { transaction });

    return isWalletRefund;
  }

  // Khách hàng tự hủy đơn (Chỉ khi PENDING; CHẶN đơn CASH đã PAID, lưu bền vững order.cancel_reason, CC = 8)
  async customerCancelOrder(orderId, memberId) {
    const parsedOrderId = Number.parseInt(orderId, 10);
    const parsedMemberId = Number.parseInt(memberId, 10);
    const selfCancelReason = 'Khách hàng chủ động hủy đơn khi đang chờ xử lý';

    const { cancelResult, walletRefunded } = await this.orderRepo.runInTransaction(async (t) => {
      const order = await this.orderRepo.findOrderByIdWithLock(parsedOrderId, t);
      if (!order) throw new NotFoundError(`Không tìm thấy đơn hàng #${parsedOrderId}`);
      if (order.used_by !== parsedMemberId) {
        throw new BusinessLogicError('Bạn không có quyền hủy đơn hàng của người khác');
      }
      if (order.status !== OrderStatus.PENDING) {
        throw new BusinessLogicError(
          'Bếp đã tiếp nhận hoặc xử lý đơn hàng này, bạn không thể tự hủy. Vui lòng liên hệ nhân viên.'
        );
      }

      const txList = order.transactions || order.financialTransactions || [];
      const originalMethod = this._resolveOriginalPaymentMethod(txList);
      if (
        order.payment_status === PaymentStatus.PAID &&
        (originalMethod === PaymentMethodEnum.CASH || originalMethod === PaymentMethodEnum.VIETQR)
      ) {
        throw new BusinessLogicError(
          'Đơn hàng đã thu tiền mặt hoặc chuyển khoản VietQR, vui lòng liên hệ nhân viên quầy để hủy và nhận lại tiền'
        );
      }

      const orderItems = order.orderItems || order.ServiceOrderItems || [];
      await this._restockCancelledOrderItems(orderItems, t);
      const isWalletRefunded = await this._refundCancelledOrderIfPaid(
        order,
        orderItems,
        {
          processedBy: null,
          notes: selfCancelReason,
          buildDescription: () =>
            `[Khách tự hủy #${order.order_id}] Hoàn tiền ví tự động do khách hủy khi đơn đang chờ xử lý`
        },
        t
      );

      order.status = OrderStatus.CANCELLED;
      order.cancel_reason = selfCancelReason;
      await this.orderRepo.save(order, t);

      return {
        walletRefunded: isWalletRefunded,
        cancelResult: {
          order_id: order.order_id,
          status: order.status,
          reason: selfCancelReason,
          used_by: parsedMemberId,
          message: 'Đã tự hủy đơn hàng và hoàn tiền ví (nếu có) thành công'
        }
      };
    });

    orderSocketService.notifyOrderUpdated(cancelResult, cancelResult.used_by);
    if (walletRefunded) {
      await this._syncMemberWalletSocketSafe(cancelResult.used_by);
    }
    return cancelResult;
  }

  // Nhân viên hủy đơn trước khi giao (PENDING hoặc PREPARING, lưu order.cancel_reason, CC = 8)
  async staffCancelOrder(orderId, staffId, reason, refundMethod = null) {
    const parsedOrderId = Number.parseInt(orderId, 10);
    if (!reason || !String(reason).trim()) {
      throw new ValidationError('Vui lòng nhập lý do từ chối/hủy đơn hàng');
    }
    const cleanReason = reason.trim();
    const methodLabelMap = {
      [PaymentMethodEnum.WALLET]: 'Hoàn tiền ví',
      [PaymentMethodEnum.CASH]: 'Hoàn tiền mặt tại quầy'
    };

    const { cancelResult, walletRefunded } = await this.orderRepo.runInTransaction(async (t) => {
      const order = await this.orderRepo.findOrderByIdWithLock(parsedOrderId, t);
      if (!order) throw new NotFoundError(`Không tìm thấy đơn hàng #${parsedOrderId}`);
      if (order.status === OrderStatus.COMPLETED) {
        throw new BusinessLogicError(
          'Đơn hàng đã hoàn thành phục vụ, không thể hủy. Nếu có sự cố cần đền bù, vui lòng sử dụng chức năng Hoàn tiền'
        );
      }
      if (order.status === OrderStatus.CANCELLED) {
        throw new BusinessLogicError('Đơn hàng đã bị hủy trước đó');
      }

      const orderItems = order.orderItems || order.ServiceOrderItems || [];
      await this._restockCancelledOrderItems(orderItems, t);
      const isWalletRefunded = await this._refundCancelledOrderIfPaid(
        order,
        orderItems,
        {
          processedBy: staffId,
          notes: cleanReason,
          refundMethod,
          buildDescription: (method) => {
            const methodDesc = methodLabelMap[method] || 'Hoàn tiền mặt tại quầy';
            return `[Nhân viên hủy #${order.order_id}] (${methodDesc}) Lý do: ${cleanReason} (Xử lý bởi NV #${staffId})`;
          }
        },
        t
      );

      order.status = OrderStatus.CANCELLED;
      order.processed_by = staffId;
      order.cancel_reason = cleanReason;
      await this.orderRepo.save(order, t);

      return {
        walletRefunded: isWalletRefunded,
        cancelResult: {
          order_id: order.order_id,
          status: order.status,
          reason: cleanReason,
          processed_by: staffId,
          used_by: order.used_by,
          message: 'Đã hủy đơn hàng và hoàn tiền (nếu có) thành công'
        }
      };
    });

    orderSocketService.notifyOrderUpdated(cancelResult, cancelResult.used_by);
    if (walletRefunded) {
      await this._syncMemberWalletSocketSafe(cancelResult.used_by);
    }
    return cancelResult;
  }

  // Helper 3d: Kiểm tra đầu vào payload hoàn tiền sự cố (CC = 7)
  _validateRefundPayload(orderId, payload = {}) {
    const { amount, reason, refund_method, items } = payload;
    const parsedOrderId = Number.parseInt(orderId, 10);
    const hasItemRefund = Array.isArray(items) && items.length > 0;

    if (!parsedOrderId || Number.isNaN(parsedOrderId)) {
      throw new ValidationError('Mã đơn hàng không hợp lệ');
    }
    if (!reason || !String(reason).trim()) {
      throw new ValidationError('Vui lòng nhập lý do hoàn tiền sự cố');
    }
    if (hasItemRefund) {
      return { parsedOrderId, hasItemRefund, amount, cleanReason: reason.trim(), refundMethod: refund_method, items };
    }

    const manualAmount = Number.parseFloat(amount);
    if (Number.isNaN(manualAmount) || manualAmount <= 0) {
      throw new ValidationError('Số tiền hoàn trả phải là số dương hợp lệ');
    }
    return { parsedOrderId, hasItemRefund, amount: manualAmount, cleanReason: reason.trim(), refundMethod: refund_method, items };
  }

  // Helper 3e: Xác nhận đơn hàng đủ điều kiện hoàn tiền (COMPLETED & PAID, CC = 3)
  _assertOrderRefundable(order, parsedOrderId) {
    if (!order) throw new NotFoundError(`Không tìm thấy đơn hàng #${parsedOrderId}`);
    if (order.status !== OrderStatus.COMPLETED) {
      throw new BusinessLogicError('Chỉ có thể hoàn tiền sự cố cho đơn hàng đã hoàn tất (COMPLETED)');
    }
    if (order.payment_status !== PaymentStatus.PAID) {
      throw new BusinessLogicError('Đơn hàng chưa thanh toán không thể thực hiện hoàn tiền');
    }
  }

  // Helper 3f: Tính số tiền hoàn và hậu tố chi tiết món / nhập kho / hủy bỏ (CC = 4)
  async _calculateRefundAmountAndSuffix(orderItems, { hasItemRefund, items, amount }, transaction) {
    if (!hasItemRefund) {
      return { refundAmount: Number.parseFloat(amount || 0), detailSuffix: '' };
    }
    const itemRes = await this._applyItemLevelRefunds(orderItems, items, transaction);
    const segments = [`Món: ${itemRes.summaryText}`];
    if (itemRes.restockText) segments.push(`Nhập kho: ${itemRes.restockText}`);
    if (itemRes.discardText) segments.push(`Hủy bỏ: ${itemRes.discardText}`);
    return {
      refundAmount: itemRes.calculatedAmount,
      detailSuffix: ` [${segments.join(' | ')}]`
    };
  }

  // Helper 3g: Xác định phương thức hoàn tiền thực tế tại quầy (chỉ WALLET hoặc CASH; đơn VIETQR mặc định WALLET hoặc chọn CASH, CC = 6)
  _resolveTargetRefundMethod(txList, requestedRefundMethod) {
    const originalMethod = this._resolveOriginalPaymentMethod(txList);
    if (!requestedRefundMethod) {
      return originalMethod === PaymentMethodEnum.CASH
        ? PaymentMethodEnum.CASH
        : PaymentMethodEnum.WALLET;
    }

    const requestedMethod = String(requestedRefundMethod).toUpperCase().trim();
    if (![PaymentMethodEnum.CASH, PaymentMethodEnum.WALLET].includes(requestedMethod)) {
      throw new ValidationError('Phương thức hoàn tiền không hợp lệ (Chỉ chấp nhận CASH hoặc WALLET)');
    }
    if (originalMethod === PaymentMethodEnum.WALLET && requestedMethod === PaymentMethodEnum.CASH) {
      throw new BusinessLogicError('Đơn hàng thanh toán bằng Ví hội viên chỉ được hoàn tiền về Ví, không được chi tiền mặt');
    }
    return requestedMethod;
  }

  // Helper 3h: Thực thi toàn bộ nghiệp vụ hoàn tiền bên trong 1 transaction có sẵn (CC = 7)
  async _executeRefundInTransaction(validatedPayload, staffId, transaction) {
    const { parsedOrderId, hasItemRefund, amount, cleanReason, refundMethod, items } = validatedPayload;
    const methodTextMap = {
      [PaymentMethodEnum.WALLET]: { action: 'Hoàn vào ví hội viên', label: 'Ví hội viên' },
      [PaymentMethodEnum.CASH]: { action: 'Xuất quỹ tiền mặt trả khách', label: 'Tiền mặt' }
    };

    const order = await this.orderRepo.findOrderByIdWithLock(parsedOrderId, transaction);
    this._assertOrderRefundable(order, parsedOrderId);

    const orderItems = order.orderItems || order.ServiceOrderItems || [];
    const orderTotal = this.calculateTotal(orderItems) || Number.parseFloat(order.total_amount || 0);
    const txList = order.transactions || order.financialTransactions || [];
    const { remainingRefundable } = this._computeOrderRefundMetrics(txList, orderTotal);

    const { refundAmount, detailSuffix } = await this._calculateRefundAmountAndSuffix(
      orderItems,
      { hasItemRefund, items, amount },
      transaction
    );

    if (refundAmount <= 0) {
      throw new ValidationError('Số tiền hoàn trả phải lớn hơn 0đ');
    }
    if (refundAmount > remainingRefundable) {
      throw new BusinessLogicError(
        `Số tiền yêu cầu hoàn (${refundAmount.toLocaleString('vi-VN')}đ) vượt quá số tiền có thể hoàn còn lại (${remainingRefundable.toLocaleString('vi-VN')}đ)`
      );
    }

    const targetMethod = this._resolveTargetRefundMethod(txList, refundMethod);
    if (targetMethod === PaymentMethodEnum.WALLET) {
      await this._creditWalletBalance(order.used_by, refundAmount, transaction);
    }

    const methodMeta = methodTextMap[targetMethod] || methodTextMap[PaymentMethodEnum.CASH];
    const finalReason = `${cleanReason}${detailSuffix}`;
    const refundTxn = await this.orderRepo.createFinancialTransaction({
      type: TransactionType.EXPENSE,
      category: TransactionCategory.REFUND,
      amount: refundAmount,
      payment_method: targetMethod,
      status: TransactionStatusEnum.COMPLETED,
      order_id: order.order_id,
      used_by: order.used_by,
      processed_by: staffId,
      description: `[Hoàn tiền đơn #${order.order_id}] ${methodMeta.action} bởi NV #${staffId}`,
      notes: finalReason
    }, { transaction });

    return {
      order_id: order.order_id,
      status: order.status,
      refund_amount: refundAmount,
      remaining_refundable: Math.max(0, remainingRefundable - refundAmount),
      payment_method: targetMethod,
      transaction_id: refundTxn.transaction_id,
      reason: finalReason,
      used_by: order.used_by,
      message: `Đã hoàn tiền ${refundAmount.toLocaleString('vi-VN')}đ (${methodMeta.label}) thành công`
    };
  }

  // Hoàn tiền sự cố cho đơn đã hoàn thành (hỗ trợ dùng chung transaction ngoài từ supportService, CC = 3)
  async refundCompletedOrder(orderId, staffId, payload = {}, externalTransaction = null) {
    const validatedPayload = this._validateRefundPayload(orderId, payload);

    if (externalTransaction) {
      return this._executeRefundInTransaction(validatedPayload, staffId, externalTransaction);
    }

    const refundResult = await this.orderRepo.runInTransaction((t) =>
      this._executeRefundInTransaction(validatedPayload, staffId, t)
    );
    orderSocketService.notifyOrderUpdated(refundResult, refundResult.used_by);
    if (refundResult.payment_method === PaymentMethodEnum.WALLET) {
      await this._syncMemberWalletSocketSafe(refundResult.used_by);
    }
    return refundResult;
  }

  // Helper 4a: Kiểm tra tham số đầu vào Hủy hoàn tiền (CC = 4)
  _validateReversalParams(orderId, transactionId, reason) {
    const parsedOrderId = Number.parseInt(orderId, 10);
    const parsedTxnId = Number.parseInt(transactionId, 10);
    if (!Number.isSafeInteger(parsedOrderId) || parsedOrderId <= 0 || !Number.isSafeInteger(parsedTxnId) || parsedTxnId <= 0) {
      throw new ValidationError('Mã đơn hàng hoặc mã giao dịch hoàn tiền không hợp lệ');
    }
    if (!reason || !String(reason).trim()) {
      throw new ValidationError('Vui lòng nhập lý do hủy hoàn tiền');
    }
    return { parsedOrderId, parsedTxnId, cleanReason: String(reason).trim() };
  }

  // Helper 4b: Tìm giao dịch REFUND gốc & chống hủy trùng 2 lần (CC = 4)
  _findReversibleRefundTxn(txList, parsedTxnId, parsedOrderId) {
    const originalRefund = txList.find(
      (tx) =>
        Number(tx.transaction_id) === parsedTxnId &&
        tx.type === TransactionType.EXPENSE &&
        tx.category === TransactionCategory.REFUND
    );
    if (!originalRefund) {
      throw new NotFoundError(`Không tìm thấy giao dịch hoàn tiền #${parsedTxnId} thuộc đơn hàng #${parsedOrderId}`);
    }

    const reversalCode = `REV-${parsedTxnId}`;
    const alreadyReversed = txList.some(
      (tx) => tx.category === TransactionCategory.REFUND_REVERSAL && tx.txn_code === reversalCode
    );
    if (alreadyReversed) {
      throw new BusinessLogicError(`Giao dịch hoàn tiền #${parsedTxnId} đã được hủy hoàn trước đó`);
    }
    return { originalRefund, reversalCode };
  }

  // Helper 4c: Thu hồi tiền ví khi giao dịch hoàn nhầm trước đó cộng vào WALLET (CC = 2)
  async _reclaimWalletRefund(memberId, reversalAmount, transaction) {
    const member = await this.orderRepo.findMemberByIdWithLock(memberId, transaction);
    if (!member) {
      throw new NotFoundError('Không tìm thấy tài khoản hội viên để thu hồi tiền hoàn nhầm');
    }
    const currentBal = Number.parseFloat(member.real_balance || 0);
    if (currentBal < reversalAmount) {
      throw new BusinessLogicError(
        `Số dư ví hội viên (${currentBal.toLocaleString('vi-VN')}đ) không đủ để thu hồi khoản hoàn nhầm (${reversalAmount.toLocaleString('vi-VN')}đ)`
      );
    }
    member.real_balance = currentBal - reversalAmount;
    await this.orderRepo.save(member, transaction);
  }

  // Helper 4d: Trừ lại kho nhập nhầm cho ĐÚNG 1 món chỉ định, ghi nhận số thực trừ trung thực (CC = 8)
  async _deductSingleItemRestock(entry, itemMap, transaction) {
    const itemId = Number(entry.service_item_id);
    const deductQty = Number.parseInt(entry.quantity, 10);
    if (!Number.isSafeInteger(itemId) || !Number.isSafeInteger(deductQty) || deductQty <= 0) {
      throw new ValidationError('Dữ liệu món cần trừ lại kho không hợp lệ (số lượng phải > 0)');
    }

    const orderItem = itemMap.get(itemId);
    if (!orderItem) {
      throw new NotFoundError(`Món #${itemId} không thuộc đơn hàng này`);
    }

    const currentRestocked = Number.parseInt(orderItem.restocked_quantity || 0, 10);
    if (deductQty > currentRestocked) {
      throw new BusinessLogicError(
        `Món "${orderItem.item_name}" chỉ có ${currentRestocked} phần đã nhập lại kho, không thể trừ ${deductQty}`
      );
    }

    const findOptions = { transaction };
    if (transaction?.LOCK) {
      findOptions.lock = transaction.LOCK.UPDATE;
    }
    const dbItem = await this.orderRepo.models.ServiceItem.findByPk(itemId, findOptions);
    if (!dbItem?.track_inventory) {
      throw new BusinessLogicError(`Món "${orderItem.item_name}" không quản lý tồn kho`);
    }

    const beforeStock = Number.parseInt(dbItem.stock_quantity || 0, 10);
    const actualDeducted = Math.min(beforeStock, deductQty);
    dbItem.stock_quantity = beforeStock - actualDeducted;
    await this.orderRepo.save(dbItem, transaction);

    orderItem.restocked_quantity = currentRestocked - deductQty;
    await this.orderRepo.save(orderItem, transaction);

    return actualDeducted < deductQty
      ? `${actualDeducted}/${deductQty}x ${orderItem.item_name} (kho không đủ)`
      : `${actualDeducted}x ${orderItem.item_name}`;
  }

  // Helper 4e: Điều phối trừ kho theo danh sách món đích danh (CC = 3)
  async _revertRestockedItems(orderItems, restockDeductions, transaction) {
    if (!Array.isArray(restockDeductions) || restockDeductions.length === 0) {
      return '';
    }
    const itemMap = new Map(orderItems.map((oi) => [Number(oi.service_item_id), oi]));
    const labels = [];
    for (const entry of restockDeductions) {
      const label = await this._deductSingleItemRestock(entry, itemMap, transaction);
      labels.push(label);
    }
    return labels.join(', ');
  }

  // Helper 4f: Đặt lại refunded_quantity khi tổng hoàn ròng trở về 0 (CC = 3)
  async _resetOrderItemsRefundedQty(orderItems, transaction) {
    for (const oi of orderItems) {
      if (Number.parseInt(oi.refunded_quantity || 0, 10) > 0) {
        oi.refunded_quantity = 0;
        await this.orderRepo.save(oi, transaction);
      }
    }
  }

  // Hủy giao dịch hoàn tiền nhập nhầm (ADMIN & EMPLOYEE - hỗ trợ trừ lại kho đích danh theo món, CC = 8)
  async reverseOrderRefund(orderId, transactionId, staffId, reason, options = {}) {
    const { parsedOrderId, parsedTxnId, cleanReason } = this._validateReversalParams(orderId, transactionId, reason);
    const restockDeductions = options?.restock_deductions || [];

    const reversalResult = await this.orderRepo.runInTransaction(async (t) => {
      const order = await this.orderRepo.findOrderByIdWithLock(parsedOrderId, t);
      if (!order) throw new NotFoundError(`Không tìm thấy đơn hàng #${parsedOrderId}`);

      const txList = order.transactions || order.financialTransactions || [];
      const { originalRefund, reversalCode } = this._findReversibleRefundTxn(txList, parsedTxnId, parsedOrderId);

      const reversalAmount = Number.parseFloat(originalRefund.amount || 0);
      if (originalRefund.payment_method === PaymentMethodEnum.WALLET) {
        await this._reclaimWalletRefund(order.used_by, reversalAmount, t);
      }

      const orderItems = order.orderItems || order.ServiceOrderItems || [];
      const deductedRestockText = await this._revertRestockedItems(orderItems, restockDeductions, t);
      const finalNotes = deductedRestockText
        ? `${cleanReason} [Trừ lại kho nhập nhầm: ${deductedRestockText}]`
        : cleanReason;

      const reversalTxn = await this.orderRepo.createFinancialTransaction({
        txn_code: reversalCode,
        type: TransactionType.INCOME,
        category: TransactionCategory.REFUND_REVERSAL,
        amount: reversalAmount,
        payment_method: originalRefund.payment_method,
        status: TransactionStatusEnum.COMPLETED,
        order_id: order.order_id,
        used_by: order.used_by,
        processed_by: staffId,
        description: `[Hủy hoàn tiền #${parsedTxnId} - Đơn #${order.order_id}] Thu hồi hoàn tiền nhập nhầm bởi NV #${staffId}`,
        notes: finalNotes
      }, { transaction: t });

      const orderTotal = this.calculateTotal(orderItems) || Number.parseFloat(order.total_amount || 0);
      const { alreadyRefunded: netAfter } = this._computeOrderRefundMetrics([...txList, reversalTxn], orderTotal);
      if (netAfter === 0) {
        await this._resetOrderItemsRefundedQty(orderItems, t);
      }

      return {
        order_id: order.order_id,
        reversed_transaction_id: parsedTxnId,
        reversal_transaction_id: reversalTxn.transaction_id,
        amount: reversalAmount,
        payment_method: originalRefund.payment_method,
        deducted_restock: deductedRestockText || null,
        remaining_refundable: Math.max(0, orderTotal - netAfter),
        used_by: order.used_by,
        message: `Đã hủy giao dịch hoàn tiền #${parsedTxnId} (${reversalAmount.toLocaleString('vi-VN')}đ) thành công`
      };
    });

    orderSocketService.notifyOrderUpdated(reversalResult, reversalResult.used_by);
    if (reversalResult.payment_method === PaymentMethodEnum.WALLET) {
      await this._syncMemberWalletSocketSafe(reversalResult.used_by);
    }
    return reversalResult;
  }

  // Helper 5a: Dựng điều kiện lọc đơn hàng theo tab quầy nhân viên (CC = 6)
  buildStaffOrderFilter(query = {}) {
    const { status, paymentStatus } = query;
    const hasPayment = Boolean(paymentStatus && paymentStatus !== 'ALL');
    const hasStatus = Boolean(status && status !== 'ALL');

    if (hasPayment) {
      return hasStatus
        ? { paymentStatus, status }
        : { paymentStatus, excludeStatus: OrderStatus.CANCELLED };
    }
    return { status: hasStatus ? status : [OrderStatus.PENDING, OrderStatus.PREPARING] };
  }

  // Helper: Trả về phương thức thanh toán thực tế theo giao dịch; trả null khi đơn UNPAID (CC = 3)
  _resolveOrderDisplayPaymentMethod(order, txList = []) {
    if (order.payment_status === PaymentStatus.UNPAID) return null;
    const saleTxn = txList.find(
      (tx) => tx.type === TransactionType.INCOME && tx.category === TransactionCategory.SERVICE_SALE
    );
    if (saleTxn?.payment_method) return saleTxn.payment_method;
    return txList[0]?.payment_method || null;
  }

  // Helper 5b: Chuẩn hóa DTO 1 đơn hàng cho màn hình nhân viên (CC = 4)
  formatStaffOrderDTO(order, memberComputerMap) {
    const orderItemsList = order.orderItems || order.ServiceOrderItems || [];
    const memberObj = order.member || order.Member;
    const txList = order.transactions || order.financialTransactions || [];
    const orderTotal = this.calculateTotal(orderItemsList);
    const { alreadyRefunded, remainingRefundable, refundTransactions } =
      this._computeOrderRefundMetrics(txList, orderTotal);
    const paymentMethod = this._resolveOrderDisplayPaymentMethod(order, txList);

    return {
      order_id: order.order_id,
      status: order.status,
      payment_status: order.payment_status,
      payment_method: paymentMethod,
      total_amount: orderTotal,
      already_refunded: alreadyRefunded,
      remaining_refundable: remainingRefundable,
      refund_transactions: refundTransactions,
      created_at: order.created_at,
      computer_name: memberComputerMap.get(order.used_by) || 'Đã đăng xuất máy',
      customer_name: memberObj?.userInfo?.full_name || memberObj?.userInfo?.username || `Khách #${order.used_by}`,
      items: orderItemsList.map((oi) => ({
        service_item_id: oi.service_item_id,
        item_name: oi.item_name,
        quantity: oi.quantity,
        is_combo_item: Boolean(Number(oi.is_combo_item || 0)),
        refunded_quantity: Number.parseInt(oi.refunded_quantity || 0, 10),
        restocked_quantity: Number.parseInt(oi.restocked_quantity || 0, 10),
        track_inventory: oi.serviceItem ? Boolean(oi.serviceItem.track_inventory) : true,
        price: Number.parseFloat(oi.price || 0)
      }))
    };
  }

  // Lấy danh sách đơn hàng cho nhân viên (hỗ trợ lọc status hoặc paymentStatus + đếm badge tab, CC = 4)
  async getStaffPendingOrders(query = {}) {
    const filter = this.buildStaffOrderFilter(query);

    const [{ count, rows }, counts] = await Promise.all([
      this.orderRepo.findOrders(filter, { limit: 50, offset: 0 }),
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
  

    //Chi tiết đơn hàng
  async getOrderById(orderId, requestingUser = null) {
    const order = await this.orderRepo.findOrderById(orderId);
    if (!order) {
      throw new NotFoundError(`Không tìm thấy đơn hàng #${orderId}`);
    }

    // Bảo mật: Nếu người yêu cầu là MEMBER thì chỉ được xem đơn hàng của chính mình
    if (
      requestingUser &&
      requestingUser.role === UserRole.MEMBER &&
      order.used_by !== requestingUser.user_id
    ) {
      throw new BusinessLogicError('Bạn không có quyền truy cập vào thông tin đơn hàng này');
    }

    // Phòng thủ lấy theo alias hoặc theo tên model
    const orderItemsList = order.orderItems || order.ServiceOrderItems || [];
    const totalAmount = this.calculateTotal(orderItemsList);
    const memberObj = order.member || order.Member;
    const staffObj = order.processedBy || order.User;
    const txList = order.transactions || order.financialTransactions || [];
    
    return {
      order_id: order.order_id,
      status: order.status,
      payment_status: order.payment_status,
      created_at: order.created_at,
      total_amount: totalAmount,
      member: memberObj ? {
        member_id: memberObj.member_id,
        username: memberObj.userInfo?.username || '',
        full_name: memberObj.userInfo?.full_name || '',
        phone: memberObj.phone || ''
      } : null,
      processedBy: staffObj ? {
        user_id: staffObj.user_id,
        username: staffObj.username,
        full_name: staffObj.full_name
      } : null,
      items: orderItemsList.map(oi => ({
        service_item_id: oi.service_item_id,
        item_name: oi.item_name,
        price: parseFloat(oi.price || 0),
        quantity: oi.quantity,
        subtotal: parseFloat(oi.price || 0) * oi.quantity
      })),
      transactions: txList.map(tx => ({
        transaction_id: tx.transaction_id,
        type: tx.type,
        category: tx.category,
        amount: parseFloat(tx.amount || 0),
        payment_method: tx.payment_method,
        status: tx.status,
        notes: tx.notes || null,
        description: tx.description,
        created_at: tx.created_at
      }))
    };
  }

  // Helper: Đọc lý do hủy bền vững từ DB (CC = 6)
  _extractCancelReason(order, txList) {
    if (order.status !== OrderStatus.CANCELLED) return null;
    if (order.cancel_reason && String(order.cancel_reason).trim()) {
      return String(order.cancel_reason).trim();
    }

    const cancelRefundTxn = txList.find(
      (tx) => tx.type === TransactionType.EXPENSE && tx.category === TransactionCategory.REFUND
    );
    if (cancelRefundTxn?.notes?.trim()) {
      return cancelRefundTxn.notes.trim();
    }
    if (cancelRefundTxn?.description) {
      const desc = String(cancelRefundTxn.description);
      const marker = 'lý do:';
      const startIdx = desc.toLowerCase().indexOf(marker);
      if (startIdx !== -1) {
        const afterMarker = desc.slice(startIdx + marker.length);
        const staffIdx = afterMarker.toLowerCase().indexOf('(xử lý bởi');
        const extracted = (staffIdx === -1 ? afterMarker : afterMarker.slice(0, staffIdx)).trim();
        if (extracted) return extracted;
      }
    }

    return order.processed_by ? null : 'Khách hàng chủ động hủy đơn';
  }

  // Lịch sử đơn hàng (Admin và Khách hàng, CC = 4)
  async getOrderHistory(filters = {}, pagination = {}) {
    const { count, rows } = await this.orderRepo.findOrders(filters, pagination);

    const data = rows.map((order) => {
      const orderItemsList = order.orderItems || order.ServiceOrderItems || [];
      const totalAmount = this.calculateTotal(orderItemsList);
      const txList = order.transactions || order.financialTransactions || [];
      const paymentMethod = this._resolveOrderDisplayPaymentMethod(order, txList);
      const memberObj = order.member || order.Member;
      const staffObj = order.processedBy || order.User;

      return {
        order_id: order.order_id,
        status: order.status,
        payment_status: order.payment_status,
        payment_method: paymentMethod,
        total_amount: totalAmount,
        created_at: order.created_at,
        customer_name: memberObj?.userInfo?.full_name || memberObj?.userInfo?.username || `Hội viên #${order.used_by}`,
        staff_name: staffObj?.full_name || null,
        cancel_reason: this._extractCancelReason(order, txList),
        items: orderItemsList.map((oi) => ({
          service_item_id: oi.service_item_id,
          item_name: oi.item_name,
          quantity: oi.quantity,
          is_combo_item: Boolean(Number(oi.is_combo_item || 0)),
          price: Number.parseFloat(oi.price || 0)
        })),
        items_summary: orderItemsList.map((i) => `${i.quantity}x ${i.item_name}`).join(', '),
        item_count: orderItemsList.reduce((acc, curr) => acc + curr.quantity, 0)
      };
    });

    return {
      total: count,
      page: Math.floor((pagination.offset || 0) / (pagination.limit || 20)) + 1,
      limit: pagination.limit || 20,
      data
    };
  }

  // Lấy thực đơn sẵn sàng phục vụ
  // Lấy thực đơn sẵn sàng phục vụ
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
    return items.map(it => ({
      service_item_id: it.service_item_id,
      name: it.name,
      price: parseFloat(it.price || 0),
      stock_quantity: it.stock_quantity,
      track_inventory: Boolean(it.track_inventory),
      category_id: it.category_id,
      category_name: it.ServiceCategory ? it.ServiceCategory.name : ''
    }));
  }

  // Khách hàng xem lịch sử đơn của mình
  async getMyOrders(memberId, query = {}) {
    const { limit = 20, page = 1 } = query;
    const offset = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
    return await this.getOrderHistory({ memberId }, { limit, offset });
  }

  // Kiểm tra phiên chơi phòng máy của khách hàng
  async checkCustomerSession(memberId) {
    const parsedMemberId = parseInt(memberId, 10);
    if (!parsedMemberId || isNaN(parsedMemberId)) {
      return {
        can_order: false,
        reason: 'INVALID_MEMBER',
        message: 'Mã hội viên không hợp lệ.',
        computer_name: null,
        is_remote: false
      };
    }

    const activeSession = await this.orderRepo.models.RentalSession.findOne({
      where: {
        member_id: parsedMemberId,
        status: this.orderRepo.models.RentalSession.Status.ACTIVE
      },
      include: [{
        model: this.orderRepo.models.Computer,
        as: 'computer'
      }]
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

    const isRemote = activeSession.computer?.status === ComputerStatus.REMOTE;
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