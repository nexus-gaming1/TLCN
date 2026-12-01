const orderRepository = require('../repositories/orderRepository');
const {
  UserRole,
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

class OrderService {
  constructor(orderRepo = orderRepository) {
    this.orderRepo = orderRepo;
    // Bộ nhớ đệm lưu lý do hủy cho đơn tiền mặt chưa thu (UNPAID) không phát sinh FinancialTransaction
    this.cancelReasonCache = new Map();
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
    const reversedOriginIds = new Set(
      txList
        .filter((tx) => tx.type === TransactionType.INCOME && tx.category === TransactionCategory.REFUND_REVERSAL)
        .map((tx) => {
          const match = String(tx.txn_code || '').match(/^REV-(\d+)$/);
          return match ? Number(match[1]) : null;
        })
        .filter(Boolean)
    );

    const totalRefundedRaw = txList
      .filter((tx) => tx.type === TransactionType.EXPENSE && tx.category === TransactionCategory.REFUND)
      .reduce((sum, tx) => sum + parseFloat(tx.amount || 0), 0);

    const totalReversed = txList
      .filter((tx) => tx.type === TransactionType.INCOME && tx.category === TransactionCategory.REFUND_REVERSAL)
      .reduce((sum, tx) => sum + parseFloat(tx.amount || 0), 0);

    const alreadyRefunded = Math.max(0, totalRefundedRaw - totalReversed);
    const remainingRefundable = Math.max(0, orderTotal - alreadyRefunded);

    const refundTransactions = txList
      .filter((tx) => tx.type === TransactionType.EXPENSE && tx.category === TransactionCategory.REFUND)
      .map((tx) => ({
        transaction_id: tx.transaction_id,
        amount: parseFloat(tx.amount || 0),
        payment_method: tx.payment_method,
        notes: tx.notes || tx.description || '',
        created_at: tx.created_at,
        is_reversed: reversedOriginIds.has(Number(tx.transaction_id))
      }));

    return { alreadyRefunded, remainingRefundable, refundTransactions };
  }

  // Helper 3a: Kiểm tra hợp lệ dữ liệu 1 món hoàn trả (CC = 6)
  _validateSingleItemRefund(reqItem, itemMap) {
    const itemId = Number(reqItem.service_item_id);
    const refundQty = parseInt(reqItem.refund_quantity, 10);
    const restockQty = parseInt(reqItem.restock_quantity || 0, 10);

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

    const alreadyRefundedQty = parseInt(orderItem.refunded_quantity || 0, 10);
    const maxRefundableQty = orderItem.quantity - alreadyRefundedQty;
    if (refundQty > maxRefundableQty) {
      throw new BusinessLogicError(
        `Món "${orderItem.item_name}" chỉ còn tối đa ${maxRefundableQty} phần có thể hoàn tiền`
      );
    }

    return { itemId, refundQty, restockQty, orderItem, alreadyRefundedQty };
  }

  // Helper 3b: Đồng bộ tồn kho & tách rõ Nhập kho / Hủy bỏ cho hàng track_inventory = true (CC = 9)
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

    const alreadyRestockedQty = parseInt(orderItem.restocked_quantity || 0, 10);
    if (alreadyRestockedQty + restockQty > orderItem.quantity) {
      throw new BusinessLogicError(
        `Số lượng nhập lại kho của "${orderItem.item_name}" vượt quá số lượng đã mua`
      );
    }

    dbItem.stock_quantity = (dbItem.stock_quantity || 0) + restockQty;
    if (dbItem.stock_quantity > 0) dbItem.is_available = true;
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
      calculatedAmount += parseFloat(orderItem.price || 0) * refundQty;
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


  //Tạo đơn hàng mới (Hỗ trợ Khách tại máy trạm và nhân viên tạo tại quầy )
  // memberId - ID hội viên đặt món
  // payload - { paymentMethod: 'WALLET'|'CASH', items: [{ service_item_id, quantity }] }
  async createOrder(memberId, payload = {}, requestingUser = null) {
    const { paymentMethod = PaymentMethodEnum.WALLET, items = [] } = payload;

    // 1. Validation sơ bộ đầu vào
    const parsedMemberId = parseInt(memberId, 10);
    if (!parsedMemberId || isNaN(parsedMemberId)) {
      throw new ValidationError('Mã hội viên đặt món không hợp lệ');
    }

    if (![PaymentMethodEnum.WALLET, PaymentMethodEnum.CASH].includes(paymentMethod)) {
      throw new ValidationError(`Phương thức thanh toán không hợp lệ (Chỉ chấp nhận WALLET hoặc CASH)`);
    }

    if (!Array.isArray(items) || items.length === 0) {
      throw new ValidationError('Giỏ hàng không được để trống');
    }

    // Gộp các item trùng lặp (nếu client gửi cùng 1 món 2 lần)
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

    const uniqueItemIds = Array.from(itemQuantityMap.keys());

    //---------------------------------------------------------------------
    // 2. kiểm tra phiên chơi in-shop và chặn khách remote
    const isStaffOrAdmin = requestingUser && (requestingUser.role === UserRole.EMPLOYEE || requestingUser.role === UserRole.ADMIN);
    let detectedComputerName = null;
    // Nếu là khách hàng tự đặt, phải kiểm tra phiên chơi tại phòng máy
    if (!isStaffOrAdmin) {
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
        throw new BusinessLogicError('Bạn cần có phiên chơi đang hoạt động tại phòng máy để đặt dịch vụ F&B.');
      }
      if (activeSession.computer?.status === ComputerStatus.REMOTE) {
        throw new BusinessLogicError('Dịch vụ F&B chỉ phục vụ khách chơi trực tiếp tại phòng máy. Tài khoản của bạn đang trong phiên chơi từ xa (Remote).');
      }
      detectedComputerName = activeSession.computer?.computer_name || null;
    } else {
      // Nếu Staff tạo hộ, thử tìm phiên chơi của khách để map tên máy tự động
      const activeSession = await this.orderRepo.models.RentalSession.findOne({
        where: {
          member_id: parsedMemberId,
          status: this.orderRepo.models.RentalSession.Status.ACTIVE
        },
        include: [{ model: this.orderRepo.models.Computer, as: 'computer' }]
      });
      detectedComputerName = activeSession?.computer?.computer_name || 'Đặt tại quầy';
    }

    //----------------------------------------------------------------
    // 3. TRANSACTION có khoá bi quan (PESSIMISTIC LOCKING)
    const orderResult = await this.orderRepo.runInTransaction(async (t) => {
      // BƯỚC 3.1: Khoá bản ghi hội viên (SELECT ... FOR UPDATE)
      const member = await this.orderRepo.findMemberByIdWithLock(parsedMemberId, t);
      if (!member) {
        throw new NotFoundError(`Không tìm thấy thông tin hội viên #${parsedMemberId}`);
      }

      // BƯỚC 3.2: Khoá các món ăn được chọn trong kho(SELECT ... FOR UPDATE)
      const dbItems = await this.orderRepo.findItemsByIdsWithLock(uniqueItemIds, t);
      if (dbItems.length !== uniqueItemIds.length) {
        throw new NotFoundError('Một hoặc nhiều món dịch vụ không tồn tại trong hệ thống');
      }

      // Kiểm tra tính sẵn sàng và số lượng tồn kho từng món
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

        const unitPrice = parseFloat(dbItem.price || 0);
        totalAmount += unitPrice * requestedQty;

        orderItemsSnapshot.push({
          service_item_id: dbItem.service_item_id,
          item_name: dbItem.name, // Snapshot tên món bất biến
          price: unitPrice,        // Snapshot đơn giá bất biến
          quantity: requestedQty,
          dbItemInstance: dbItem
        });
      }

  
      // BƯỚC 3.3: Xử lý thanh toán: WALLET -> trừ ví, CASH -> chờ thu tiền tại bàn
      let initialStatus = OrderStatus.PENDING;
      let initialPaymentStatus = PaymentStatus.UNPAID;

      if (paymentMethod === PaymentMethodEnum.WALLET) {
        const currentBalance = parseFloat(member.real_balance || 0);
        if (currentBalance < totalAmount) {
          throw new BusinessLogicError(
            `Số dư ví không đủ (Số dư: ${currentBalance.toLocaleString('vi-VN')}đ, Cần thanh toán: ${totalAmount.toLocaleString('vi-VN')}đ)`
          );
        }

        // Trừ tiền ví hội viên
        member.real_balance = currentBalance - totalAmount;
        await this.orderRepo.save(member, t);
      
        // Quy tắc: Khởi tạo PENDING (đã PAID) để khách có cửa sổ tự hủy nếu bấm nhầm
        initialStatus = OrderStatus.PENDING;
        initialPaymentStatus = PaymentStatus.PAID;
      } else {
        initialStatus = OrderStatus.PENDING;
        initialPaymentStatus = PaymentStatus.UNPAID;
      }

      
      // BƯỚC 3.4: Trừ số lượng tồn kho (chỉ áp dụng cho món có quản lý tồn kho)
      for (const snap of orderItemsSnapshot) {
        const itemInstance = snap.dbItemInstance;
        if (itemInstance.track_inventory) {
          itemInstance.stock_quantity -= snap.quantity;
          // Nếu kho chạm 0 thì tự động gỡ trạng thái sẵn sàng
          if (itemInstance.stock_quantity === 0) {
            itemInstance.is_available = false;
          }
          await this.orderRepo.save(itemInstance, t);
        }
      }

    
      // BƯỚC 3.5: Tạo các bản ghi đơn hàng(ServiceOrder)
      const newOrder = await this.orderRepo.createOrder({
        used_by: parsedMemberId,
        status: initialStatus,
        payment_status: initialPaymentStatus,
        total_amount: totalAmount,
        processed_by: isStaffOrAdmin ? requestingUser.user_id : null //ban đầu chưa có nhân viên xử lý
      }, { transaction: t });

      // BƯỚC 3.6: Tạo các dòng chi tiết (ServiceOrderItem)
      const itemsToInsert = orderItemsSnapshot.map(snap => ({
        order_id: newOrder.order_id,
        service_item_id: snap.service_item_id,
        item_name: snap.item_name,
        price: snap.price,
        quantity: snap.quantity
      }));
      await this.orderRepo.bulkCreateOrderItems(itemsToInsert, { transaction: t });

      // BƯỚC 3.7: Ghi nhận giao dịch đã thu tiền nếu thanh toán qua ví(FinancialTransaction)
      let createdTxn = null;
      if (paymentMethod === PaymentMethodEnum.WALLET) {
        createdTxn = await this.orderRepo.createFinancialTransaction({
          type: TransactionType.INCOME,
          category: TransactionCategory.SERVICE_SALE,
          amount: totalAmount,
          payment_method: PaymentMethodEnum.WALLET,
          status: TransactionStatusEnum.COMPLETED,
          order_id: newOrder.order_id,
          used_by: parsedMemberId,
           processed_by: isStaffOrAdmin ? requestingUser.user_id : null,
          description: `[Đơn hàng F&B #${newOrder.order_id}] Khách thanh toán ví hội viên (${items.length} món)`
        }, { transaction: t });
      }

      // Trả về DTO kết quả hoàn tất
      return {
        order_id: newOrder.order_id,
        status: newOrder.status,
        payment_status: newOrder.payment_status,
        payment_method: paymentMethod,
        total_amount: totalAmount,
        new_balance: parseFloat(member.real_balance || 0),
        items: itemsToInsert,
        computer_name: detectedComputerName,
        customer_name: member.userInfo?.full_name || member.userInfo?.username || `Hội viên #${parsedMemberId}`,
        transaction_id: createdTxn ? createdTxn.transaction_id : null,
        created_at: newOrder.created_at
      };
    });

    // Phát sự kiện Real-time thông báo đơn mới tới màn hình nhân viên
    orderSocketService.notifyOrderCreated(orderResult);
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

  
  // Xác nhận thu tiền mặt (độc lập với trạng thái đơn: cho phép ở cả PENDING & PREPARING)
  async confirmCashPayment(orderId, staffId, options = {}) {
    const { startPreparing = false, completeOrder = false } = options || {};
    const cashResult = await this.orderRepo.runInTransaction(async (t) => {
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
      if (completeOrder) {
        order.status = OrderStatus.COMPLETED;
      } else if (startPreparing && order.status === OrderStatus.PENDING) {
        order.status = OrderStatus.PREPARING;
      }
      order.processed_by = staffId;
      await this.orderRepo.save(order, t);

      const txn = await this.orderRepo.createFinancialTransaction({
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        amount: totalAmount,
        payment_method: PaymentMethodEnum.CASH,
        status: TransactionStatusEnum.COMPLETED,
        order_id: order.order_id,
        used_by: order.used_by,
        processed_by: staffId,
        description: `[Đơn hàng #${order.order_id}] Thu tiền mặt tại quầy bởi nhân viên #${staffId}`
      }, { transaction: t });

      return {
        order_id: order.order_id,
        status: order.status,
        payment_status: order.payment_status,
        total_amount: totalAmount,
        transaction_id: txn.transaction_id,
        processed_by: staffId,
        used_by: order.used_by
      };
    });

    //Bắn socket cập nhật
    orderSocketService.notifyOrderUpdated(cashResult, cashResult.used_by);
    return cashResult;
  }

  // Khách hàng tự hủy đơn (Chỉ được hủy khi đơn đang PENDING)
  async customerCancelOrder(orderId, memberId) {
    const parsedOrderId = parseInt(orderId, 10);
    const parsedMemberId = parseInt(memberId, 10);
    const cancelResult = await this.orderRepo.runInTransaction(async (t) => {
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
      // 1. Hoàn kho
      const orderItems = order.orderItems || order.ServiceOrderItems || [];
      for (const oi of orderItems) {
        const item = await this.orderRepo.models.ServiceItem.findByPk(oi.service_item_id, {
          lock: t.LOCK ? t.LOCK.UPDATE : true,
          transaction: t
        });
        if (item && item.track_inventory) {
          item.stock_quantity = (item.stock_quantity || 0) + oi.quantity;
          if (item.stock_quantity > 0) item.is_available = true;
          await this.orderRepo.save(item, t);
        }
      }
      // 2. Hoàn tiền theo đúng phương thức thanh toán gốc nếu đã thanh toán
      if (order.payment_status === PaymentStatus.PAID) {
        const refundAmount = this.calculateTotal(orderItems);
        const txList = order.transactions || order.financialTransactions || [];
        const originalMethod = this._resolveOriginalPaymentMethod(txList);

        if (originalMethod === PaymentMethodEnum.WALLET) {
          const member = await this.orderRepo.findMemberByIdWithLock(parsedMemberId, t);
          if (member) {
            member.real_balance = parseFloat(member.real_balance || 0) + refundAmount;
            await this.orderRepo.save(member, t);
          }
        }
        const methodText = originalMethod === PaymentMethodEnum.WALLET ? 'Hoàn tiền ví tự động' : 'Hoàn tiền mặt tại quầy';
        await this.orderRepo.createFinancialTransaction({
          type: TransactionType.EXPENSE,
          category: TransactionCategory.REFUND,
          amount: refundAmount,
          payment_method: originalMethod,
          status: TransactionStatusEnum.COMPLETED,
          order_id: order.order_id,
          used_by: parsedMemberId,
          processed_by: null,
          description: `[Khách tự hủy #${order.order_id}] ${methodText} do khách hủy khi đơn đang chờ xử lý`,
          notes: 'Khách hàng chủ động hủy đơn khi đang chờ xử lý'
        }, { transaction: t });
      }
      order.status = OrderStatus.CANCELLED;
      await this.orderRepo.save(order, t);
      const selfCancelReason = 'Khách hàng chủ động hủy đơn khi đang chờ xử lý';
      this.cancelReasonCache.set(order.order_id, selfCancelReason);
      return {
        order_id: order.order_id,
        status: order.status,
        reason: selfCancelReason,
        used_by: parsedMemberId,
        message: 'Đã tự hủy đơn hàng và hoàn tiền ví (nếu có) thành công'
      };
    });
    orderSocketService.notifyOrderUpdated(cancelResult, cancelResult.used_by);
    return cancelResult;
  }

  // Nhân viên hủy đơn trước khi giao (PENDING hoặc PREPARING)
  async staffCancelOrder(orderId, staffId, reason) {
    const parsedOrderId = parseInt(orderId, 10);
    if (!reason || !String(reason).trim()) {
      throw new ValidationError('Vui lòng nhập lý do từ chối/hủy đơn hàng');
    }
    const cancelResult = await this.orderRepo.runInTransaction(async (t) => {
      const order = await this.orderRepo.findOrderByIdWithLock(parsedOrderId, t);
      if (!order) throw new NotFoundError(`Không tìm thấy đơn hàng #${parsedOrderId}`);
      // Chặn hủy đơn nếu đã hoàn thành (COMPLETED)
      if (order.status === OrderStatus.COMPLETED) {
        throw new BusinessLogicError('Đơn hàng đã hoàn thành phục vụ, không thể hủy. Nếu có sự cố cần đền bù, vui lòng sử dụng chức năng Hoàn tiền');
      }
      if (order.status === OrderStatus.CANCELLED) {
        throw new BusinessLogicError('Đơn hàng đã bị hủy trước đó');
      }
      // 1. Hoàn kho
      const orderItems = order.orderItems || order.ServiceOrderItems || [];
      for (const oi of orderItems) {
        const item = await this.orderRepo.models.ServiceItem.findByPk(oi.service_item_id, {
          lock: t.LOCK ? t.LOCK.UPDATE : true,
          transaction: t
        });
        if (item && item.track_inventory) {
          item.stock_quantity = (item.stock_quantity || 0) + oi.quantity;
          if (item.stock_quantity > 0) item.is_available = true;
          await this.orderRepo.save(item, t);
        }
      }
      // 2. Hoàn tiền theo phương thức thanh toán ban đầu nếu đã thanh toán
      if (order.payment_status === PaymentStatus.PAID) {
        const refundAmount = this.calculateTotal(orderItems);
        const txList = order.transactions || order.financialTransactions || [];
        const saleTxn = txList.find(tx => tx.category === TransactionCategory.SERVICE_SALE);
        const originalMethod = saleTxn ? saleTxn.payment_method : PaymentMethodEnum.WALLET;
        if (originalMethod === PaymentMethodEnum.WALLET) {
          const member = await this.orderRepo.findMemberByIdWithLock(order.used_by, t);
          if (member) {
            member.real_balance = parseFloat(member.real_balance || 0) + refundAmount;
            await this.orderRepo.save(member, t);
          }
        }
        const methodDesc = originalMethod === PaymentMethodEnum.WALLET ? 'Hoàn tiền ví' : 'Hoàn tiền mặt tại quầy';
        await this.orderRepo.createFinancialTransaction({
          type: TransactionType.EXPENSE,
          category: TransactionCategory.REFUND,
          amount: refundAmount,
          payment_method: originalMethod,
          status: TransactionStatusEnum.COMPLETED,
          order_id: order.order_id,
          used_by: order.used_by,
          processed_by: staffId,
          description: `[Bếp/Nhân viên hủy #${order.order_id}] (${methodDesc}) Lý do: ${reason.trim()} (Xử lý bởi NV #${staffId})`,
          notes: reason.trim()
        }, { transaction: t });
      }
      order.status = OrderStatus.CANCELLED;
      order.processed_by = staffId;
      await this.orderRepo.save(order, t);

      // Lưu cache lý do hủy để hiển thị chính xác ngay cả với đơn UNPAID không có FinancialTransaction
      this.cancelReasonCache.set(order.order_id, reason.trim());

      return {
        order_id: order.order_id,
        status: order.status,
        reason: reason.trim(),
        processed_by: staffId,
        used_by: order.used_by,
        message: 'Đã hủy đơn hàng và hoàn tiền (nếu có) thành công'
      };
    });
    orderSocketService.notifyOrderUpdated(cancelResult, cancelResult.used_by);
    return cancelResult;
  }

 
  // Hoàn tiền sự cố cho đơn đã hoàn thành (hỗ trợ theo món + hoàn kho tùy chọn + chọn phương thức hoàn)
  async refundCompletedOrder(orderId, staffId, payload = {}) {
    const { amount, reason, refund_method, items } = payload;
    const parsedOrderId = parseInt(orderId, 10);
    const hasItemRefund = Array.isArray(items) && items.length > 0;

    if (!parsedOrderId || isNaN(parsedOrderId)) {
      throw new ValidationError('Mã đơn hàng không hợp lệ');
    }
    if (!reason || !String(reason).trim()) {
      throw new ValidationError('Vui lòng nhập lý do hoàn tiền sự cố');
    }
    if (!hasItemRefund) {
      const manualAmount = parseFloat(amount);
      if (isNaN(manualAmount) || manualAmount <= 0) {
        throw new ValidationError('Số tiền hoàn trả phải là số dương hợp lệ');
      }
    }

    const refundResult = await this.orderRepo.runInTransaction(async (t) => {
      const order = await this.orderRepo.findOrderByIdWithLock(parsedOrderId, t);
      if (!order) throw new NotFoundError(`Không tìm thấy đơn hàng #${parsedOrderId}`);
      if (order.status !== OrderStatus.COMPLETED) {
        throw new BusinessLogicError('Chỉ có thể hoàn tiền sự cố cho đơn hàng đã hoàn tất (COMPLETED)');
      }
      if (order.payment_status !== PaymentStatus.PAID) {
        throw new BusinessLogicError('Đơn hàng chưa thanh toán không thể thực hiện hoàn tiền');
      }

      const orderItems = order.orderItems || order.ServiceOrderItems || [];
      const orderTotal = this.calculateTotal(orderItems) || parseFloat(order.total_amount || 0);
      const txList = order.transactions || order.financialTransactions || [];
      const { remainingRefundable } = this._computeOrderRefundMetrics(txList, orderTotal);

      let refundAmount = parseFloat(amount || 0);
      let detailSuffix = '';
      if (hasItemRefund) {
        const itemRes = await this._applyItemLevelRefunds(orderItems, items, t);
        refundAmount = itemRes.calculatedAmount;
        const segments = [`Món: ${itemRes.summaryText}`];
        if (itemRes.restockText) segments.push(`Nhập kho: ${itemRes.restockText}`);
        if (itemRes.discardText) segments.push(`Hủy bỏ: ${itemRes.discardText}`);
        detailSuffix = ` [${segments.join(' | ')}]`;
      }

      if (refundAmount <= 0) {
        throw new ValidationError('Số tiền hoàn trả phải lớn hơn 0đ');
      }
      if (refundAmount > remainingRefundable) {
        throw new BusinessLogicError(
          `Số tiền yêu cầu hoàn (${refundAmount.toLocaleString('vi-VN')}đ) vượt quá số tiền có thể hoàn còn lại (${remainingRefundable.toLocaleString('vi-VN')}đ)`
        );
      }

      // Quy tắc phương thức hoàn: đơn WALLET chỉ hoàn WALLET; đơn CASH được chọn CASH hoặc WALLET
      const originalMethod = this._resolveOriginalPaymentMethod(txList);
      let targetMethod = originalMethod;
      if (refund_method) {
        const requestedMethod = String(refund_method).toUpperCase().trim();
        if (![PaymentMethodEnum.CASH, PaymentMethodEnum.WALLET].includes(requestedMethod)) {
          throw new ValidationError('Phương thức hoàn tiền không hợp lệ (Chỉ chấp nhận CASH hoặc WALLET)');
        }
        if (originalMethod === PaymentMethodEnum.WALLET && requestedMethod === PaymentMethodEnum.CASH) {
          throw new BusinessLogicError('Đơn hàng thanh toán bằng Ví hội viên chỉ được hoàn tiền về Ví, không được chi tiền mặt');
        }
        targetMethod = requestedMethod;
      }

      if (targetMethod === PaymentMethodEnum.WALLET) {
        const member = await this.orderRepo.findMemberByIdWithLock(order.used_by, t);
        if (member) {
          member.real_balance = parseFloat(member.real_balance || 0) + refundAmount;
          await this.orderRepo.save(member, t);
        }
      }

      const finalReason = `${reason.trim()}${detailSuffix}`;
      const refundTxn = await this.orderRepo.createFinancialTransaction({
        type: TransactionType.EXPENSE,
        category: TransactionCategory.REFUND,
        amount: refundAmount,
        payment_method: targetMethod,
        status: TransactionStatusEnum.COMPLETED,
        order_id: order.order_id,
        used_by: order.used_by,
        processed_by: staffId,
        description: `[Hoàn tiền đơn #${order.order_id}] ${targetMethod === PaymentMethodEnum.WALLET ? 'Hoàn vào ví hội viên' : 'Xuất quỹ tiền mặt trả khách'} bởi NV #${staffId}`,
        notes: finalReason
      }, { transaction: t });

      return {
        order_id: order.order_id,
        status: order.status,
        refund_amount: refundAmount,
        remaining_refundable: Math.max(0, remainingRefundable - refundAmount),
        payment_method: targetMethod,
        transaction_id: refundTxn.transaction_id,
        reason: finalReason,
        used_by: order.used_by,
        message: `Đã hoàn tiền ${refundAmount.toLocaleString('vi-VN')}đ (${targetMethod === PaymentMethodEnum.WALLET ? 'Ví hội viên' : 'Tiền mặt'}) thành công`
      };
    });

    orderSocketService.notifyOrderUpdated(refundResult, refundResult.used_by);
    return refundResult;
  }


  // Helper 4a: Kiểm tra tham số đầu vào Hủy hoàn tiền (CC = 4)
  _validateReversalParams(orderId, transactionId, reason) {
    const parsedOrderId = parseInt(orderId, 10);
    const parsedTxnId = parseInt(transactionId, 10);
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
    const currentBal = parseFloat(member.real_balance || 0);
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
    const deductQty = parseInt(entry.quantity, 10);
    if (!Number.isSafeInteger(itemId) || !Number.isSafeInteger(deductQty) || deductQty <= 0) {
      throw new ValidationError('Dữ liệu món cần trừ lại kho không hợp lệ (số lượng phải > 0)');
    }

    const orderItem = itemMap.get(itemId);
    if (!orderItem) {
      throw new NotFoundError(`Món #${itemId} không thuộc đơn hàng này`);
    }

    const currentRestocked = parseInt(orderItem.restocked_quantity || 0, 10);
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

    const beforeStock = parseInt(dbItem.stock_quantity || 0, 10);
    const actualDeducted = Math.min(beforeStock, deductQty);
    dbItem.stock_quantity = beforeStock - actualDeducted;
    if (dbItem.stock_quantity === 0) dbItem.is_available = false;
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
      if (parseInt(oi.refunded_quantity || 0, 10) > 0) {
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

      const reversalAmount = parseFloat(originalRefund.amount || 0);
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

      const orderTotal = this.calculateTotal(orderItems) || parseFloat(order.total_amount || 0);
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
    return reversalResult;
  }
  // Lấy danh sách đơn hàng cho nhân viên (hỗ trợ lọc status hoặc paymentStatus + đếm badge tab)
   async getStaffPendingOrders(query = {}) {
    const { status, paymentStatus } = query;
    const filter = {};

    if (paymentStatus && paymentStatus !== 'ALL') {
      filter.paymentStatus = paymentStatus;
      if (status && status !== 'ALL') {
        filter.status = status;
      } else {
        filter.excludeStatus = OrderStatus.CANCELLED;
      }
    } else if (status && status !== 'ALL') {
      filter.status = status;
    } else {
      filter.status = [OrderStatus.PENDING, OrderStatus.PREPARING];
    }

    const [{ count, rows }, counts] = await Promise.all([
      this.orderRepo.findOrders(filter, { limit: 50, offset: 0 }),
      typeof this.orderRepo.getStaffOrderCounts === 'function'
        ? this.orderRepo.getStaffOrderCounts()
        : Promise.resolve({ pending: 0, preparing: 0, unpaid: 0 })
    ]);

    //Query lấy tên máy trạm của khách từ RentalSession active
    const memberIds = Array.from(new Set(rows.map(o => o.used_by).filter(Boolean)));
    const activeSessions = await this.orderRepo.models.RentalSession.findAll({
      where: {
        member_id: memberIds,
        status: this.orderRepo.models.RentalSession.Status.ACTIVE
      },
      include: [{ model: this.orderRepo.models.Computer, as: 'computer', attributes: ['computer_name'] }]
    });
    const memberComputerMap = new Map();
    activeSessions.forEach(s => {
      if (s.computer?.computer_name) {
        memberComputerMap.set(s.member_id, s.computer.computer_name);
      }
    });

    const data = rows.map(order => {
      const orderItemsList = order.orderItems || order.ServiceOrderItems || [];
      const memberObj = order.member || order.Member;
      const txList = order.transactions || order.financialTransactions || [];
      const orderTotal = this.calculateTotal(orderItemsList);
      const { alreadyRefunded, remainingRefundable, refundTransactions } =
        this._computeOrderRefundMetrics(txList, orderTotal);
      const paymentMethod = this._resolveOriginalPaymentMethod(txList);
      return {
        order_id: order.order_id,
        status: order.status,
        payment_status: order.payment_status,
        payment_method: order.payment_status === PaymentStatus.UNPAID ? PaymentMethodEnum.CASH : paymentMethod,
        total_amount: orderTotal,
        already_refunded: alreadyRefunded,
        remaining_refundable: remainingRefundable,
        refund_transactions: refundTransactions,
        created_at: order.created_at,
        computer_name: memberComputerMap.get(order.used_by) || 'Đã đăng xuất máy',
        customer_name: memberObj?.userInfo?.full_name || memberObj?.userInfo?.username || `Khách #${order.used_by}`,
        items: orderItemsList.map(oi => ({
          service_item_id: oi.service_item_id,
          item_name: oi.item_name,
          quantity: oi.quantity,
          refunded_quantity: parseInt(oi.refunded_quantity || 0, 10),
          restocked_quantity: parseInt(oi.restocked_quantity || 0, 10),
          track_inventory: oi.serviceItem ? Boolean(oi.serviceItem.track_inventory) : true,
          price: parseFloat(oi.price || 0)
        }))
      };
    });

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

    // Lịch sử đơn hàng (Admin)
  async getOrderHistory(filters = {}, pagination = {}) {
    const { count, rows } = await this.orderRepo.findOrders(filters, pagination);

    const data = rows.map(order => {
      const orderItemsList = order.orderItems || order.ServiceOrderItems || [];
      const totalAmount = this.calculateTotal(orderItemsList);
      const txList = order.transactions || order.financialTransactions || [];
      const saleTxn = txList.find(tx => tx.category === TransactionCategory.SERVICE_SALE);
      const paymentMethod = saleTxn ? saleTxn.payment_method : (txList.length > 0 ? txList[0].payment_method : 'CASH');
      const cancelRefundTxn = txList.find(
        tx => tx.type === TransactionType.EXPENSE && tx.category === TransactionCategory.REFUND
      );
      let extractedCancelReason = cancelRefundTxn?.notes?.trim() || null;
      if (!extractedCancelReason && cancelRefundTxn?.description) {
        const match = String(cancelRefundTxn.description).match(/Lý do:\s*(.+?)(?:\s*\(Xử lý bởi|$)/i);
        if (match && match[1]) {
          extractedCancelReason = match[1].trim();
        }
      }
      if (!extractedCancelReason) {
        extractedCancelReason = this.cancelReasonCache.get(order.order_id) || null;
      }
      if (!extractedCancelReason && order.status === OrderStatus.CANCELLED && !order.processed_by) {
        extractedCancelReason = 'Khách hàng chủ động hủy đơn';
      }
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
        cancel_reason: order.status === OrderStatus.CANCELLED ? extractedCancelReason : null,
        items: orderItemsList.map(oi => ({
          service_item_id: oi.service_item_id,
          item_name: oi.item_name,
          quantity: oi.quantity,
          price: parseFloat(oi.price || 0)
        })),
        items_summary: orderItemsList.map(i => `${i.quantity}x ${i.item_name}`).join(', '),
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