const { Op } = require('sequelize');
const {
  UserRole,
  UserStatus,
  OrderStatus,
  PaymentStatus,
  PaymentMethodEnum,
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum,
  ComputerStatus,
  RemotePairingStatus
} = require('../../constants/enums');
const { ValidationError, NotFoundError, BusinessLogicError } = require('../../utils/errors');

// Chuẩn hóa và gộp các món trùng trong giỏ hàng (CC = 6)
function buildOrderItemQuantityMap(items) {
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

// Xác nhận tài khoản hội viên còn hoạt động (ACTIVE và chưa xóa mềm) trước khi tạo đơn (CC = 4)
function assertMemberAccountActive(member, parsedMemberId) {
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

// Xác định vị trí phục vụ — CHẶN CỨNG phiên REMOTE cho cả khách lẫn nhân viên tại quầy (CC = 5)
async function resolveOrderComputerName(orderRepo, parsedMemberId, isStaffOrAdmin) {
  const sessionIncludes = [{ model: orderRepo.models.Computer, as: 'computer' }];
  if (orderRepo.models.RemotePairing) {
    sessionIncludes.push({
      model: orderRepo.models.RemotePairing,
      as: 'remotePairings',
      where: {
        status: { [Op.in]: [RemotePairingStatus.PENDING, RemotePairingStatus.CONFIRMING, RemotePairingStatus.PAIRED] }
      },
      required: false
    });
  }

  const activeSession = await orderRepo.models.RentalSession.findOne({
    where: {
      member_id: parsedMemberId,
      status: orderRepo.models.RentalSession.Status.ACTIVE
    },
    include: sessionIncludes
  });

  const activePairings = activeSession?.remotePairings || [];
  const isRemoteSession =
    activePairings.length > 0 || activeSession?.computer?.status === ComputerStatus.REMOTE;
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

  if (activeSession?.computer) {
    return activeSession.computer.computer_name;
  }
  return 'Tại quầy';
}

// Kiểm tra sẵn sàng, tồn kho và snapshot đơn giá cho từng món (CC = 7)
function validateAndSnapshotOrderItems(dbItems, itemQuantityMap) {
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

// Kiểm tra phương thức thanh toán theo vai trò (Quầy cho WALLET/CASH/VIETQR; Khách chỉ WALLET/CASH, CC = 4)
function validateCreateOrderPaymentMethod(paymentMethod, isStaffOrAdmin) {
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

function buildCreateOrderTxnDescription(orderId, paymentMethod, staffId, itemCount) {
  if (paymentMethod === PaymentMethodEnum.VIETQR) {
    return `[Đơn dịch vụ #${orderId}] Thu chuyển khoản VietQR tại quầy bởi nhân viên #${staffId} (${itemCount} món)`;
  }
  if (paymentMethod === PaymentMethodEnum.CASH) {
    return `[Đơn dịch vụ #${orderId}] Thu tiền mặt tại quầy bởi nhân viên #${staffId} (${itemCount} món)`;
  }
  return `[Đơn dịch vụ #${orderId}] Hội viên thanh toán ví (${itemCount} món)`;
}

// Xác định đơn có được ghi nhận PAID & tạo giao dịch ngay lúc tạo hay không (CC = 4)
function resolveCreateOrderPaidImmediately(paymentMethod, isStaffOrAdmin, collectNow) {
  if (paymentMethod === PaymentMethodEnum.WALLET) return true;
  if (!isStaffOrAdmin) return false;
  if (paymentMethod === PaymentMethodEnum.VIETQR) return true;
  return paymentMethod === PaymentMethodEnum.CASH && Boolean(collectNow);
}

// Trừ số dư Ví hội viên nếu thanh toán bằng WALLET (CC = 3)
async function deductWalletIfNeeded(orderRepo, member, totalAmount, isWalletPayment, transaction) {
  if (!isWalletPayment) return;
  const currentBalance = Number.parseFloat(member.real_balance || 0);
  if (currentBalance < totalAmount) {
    throw new BusinessLogicError(
      `Số dư ví không đủ (Số dư: ${currentBalance.toLocaleString('vi-VN')}đ, Cần thanh toán: ${totalAmount.toLocaleString('vi-VN')}đ)`
    );
  }
  member.real_balance = currentBalance - totalAmount;
  await orderRepo.save(member, transaction);
}

// Trừ tồn kho các món quản lý kho (KHÔNG tự động thay đổi is_available, CC = 3)
async function deductOrderItemsInventory(orderRepo, orderItemsSnapshot, transaction) {
  for (const snap of orderItemsSnapshot) {
    const itemInstance = snap.dbItemInstance;
    if (itemInstance.track_inventory) {
      itemInstance.stock_quantity -= snap.quantity;
      await orderRepo.save(itemInstance, transaction);
    }
  }
}

// Tạo giao dịch thu tiền ngay nếu đơn thanh toán lập tức (CC = 1)
function createOrderTxnIfPaid(orderRepo, ctx, transaction) {
  if (!ctx.isPaidImmediately) return null;
  return orderRepo.createFinancialTransaction({
    type: TransactionType.INCOME,
    category: TransactionCategory.SERVICE_SALE,
    amount: ctx.totalAmount,
    payment_method: ctx.paymentMethod,
    status: TransactionStatusEnum.COMPLETED,
    order_id: ctx.orderId,
    used_by: ctx.parsedMemberId,
    processed_by: ctx.staffId,
    description: buildCreateOrderTxnDescription(ctx.orderId, ctx.paymentMethod, ctx.staffId, ctx.itemCount)
  }, { transaction });
}

// Dựng DTO kết quả tạo đơn hàng ở tầng ngoài để giảm độ sâu lồng (CC = 4)
function buildCreatedOrderResult({
  newOrder,
  isPaidImmediately,
  paymentMethod,
  totalAmount,
  member,
  itemsToInsert,
  detectedComputerName,
  parsedMemberId,
  createdTxn
}) {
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
}

// Thực thi tạo đơn bên trong 1 DB transaction (CC = 3)
async function executeCreateOrderInTransaction(orderRepo, ctx, transaction) {
  const {
    parsedMemberId,
    uniqueItemIds,
    itemQuantityMap,
    paymentMethod,
    isStaffOrAdmin,
    collectNow,
    staffId,
    itemCount,
    detectedComputerName
  } = ctx;

  const member = await orderRepo.findMemberByIdWithLock(parsedMemberId, transaction);
  assertMemberAccountActive(member, parsedMemberId);

  const dbItems = await orderRepo.findItemsByIdsWithLock(uniqueItemIds, transaction);
  if (dbItems.length !== uniqueItemIds.length) {
    throw new NotFoundError('Một hoặc nhiều món dịch vụ không tồn tại trong hệ thống');
  }

  const { totalAmount, orderItemsSnapshot } = validateAndSnapshotOrderItems(dbItems, itemQuantityMap);
  const isWalletPayment = paymentMethod === PaymentMethodEnum.WALLET;
  const isPaidImmediately = resolveCreateOrderPaidImmediately(paymentMethod, isStaffOrAdmin, collectNow);

  await deductWalletIfNeeded(orderRepo, member, totalAmount, isWalletPayment, transaction);
  await deductOrderItemsInventory(orderRepo, orderItemsSnapshot, transaction);

  const newOrder = await orderRepo.createOrder({
    used_by: parsedMemberId,
    status: OrderStatus.PENDING,
    payment_status: isPaidImmediately ? PaymentStatus.PAID : PaymentStatus.UNPAID,
    total_amount: totalAmount,
    processed_by: staffId
  }, { transaction });

  const itemsToInsert = orderItemsSnapshot.map((snap) => ({
    order_id: newOrder.order_id,
    service_item_id: snap.service_item_id,
    item_name: snap.item_name,
    price: snap.price,
    quantity: snap.quantity
  }));
  await orderRepo.bulkCreateOrderItems(itemsToInsert, { transaction });

  const createdTxn = await createOrderTxnIfPaid(
    orderRepo,
    {
      isPaidImmediately,
      orderId: newOrder.order_id,
      totalAmount,
      paymentMethod,
      parsedMemberId,
      staffId,
      itemCount
    },
    transaction
  );

  return buildCreatedOrderResult({
    newOrder,
    isPaidImmediately,
    paymentMethod,
    totalAmount,
    member,
    itemsToInsert,
    detectedComputerName,
    parsedMemberId,
    createdTxn
  });
}

// Điều phối tạo đơn hàng (CC = 4)
async function executeCreateOrder(orderRepo, memberId, payload = {}, requestingUser = null) {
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
  validateCreateOrderPaymentMethod(paymentMethod, isStaffOrAdmin);

  const itemQuantityMap = buildOrderItemQuantityMap(items);
  const uniqueItemIds = Array.from(itemQuantityMap.keys());
  const detectedComputerName = await resolveOrderComputerName(orderRepo, parsedMemberId, isStaffOrAdmin);
  const staffId = isStaffOrAdmin ? requestingUser.user_id : null;

  return orderRepo.runInTransaction((t) =>
    executeCreateOrderInTransaction(
      orderRepo,
      {
        parsedMemberId,
        uniqueItemIds,
        itemQuantityMap,
        paymentMethod,
        isStaffOrAdmin,
        collectNow,
        staffId,
        itemCount: items.length,
        detectedComputerName
      },
      t
    )
  );
}

module.exports = {
  buildOrderItemQuantityMap,
  assertMemberAccountActive,
  resolveOrderComputerName,
  validateAndSnapshotOrderItems,
  validateCreateOrderPaymentMethod,
  buildCreateOrderTxnDescription,
  resolveCreateOrderPaidImmediately,
  executeCreateOrder
};