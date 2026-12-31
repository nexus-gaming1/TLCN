const {
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum,
  PaymentMethodEnum,
  UserStatus
} = require('../../constants/enums');
const { ValidationError, NotFoundError, BusinessLogicError } = require('../../utils/errors');

const MAX_TRANSACTION_AMOUNT = 100_000_000;
const MIN_TOPUP_AMOUNT = 10_000;
const MIN_ADJUST_AMOUNT = 1_000;
const MAX_TEXT_LENGTH = 500;
const UNSAFE_CONTENT_REGEX = /<script|javascript:|data:\s*text\/html|\0/i;

const PAYMENT_METHOD_ALIAS = Object.freeze({
  CASH: PaymentMethodEnum.CASH,
  VIETQR: PaymentMethodEnum.VIETQR,
  WALLET: PaymentMethodEnum.WALLET,
  POS: PaymentMethodEnum.VIETQR
});

const CATEGORY_ALIAS = Object.freeze({
  MEMBER_TOPUP: TransactionCategory.MEMBER_TOPUP,
  SERVICE_SALE: TransactionCategory.SERVICE_SALE,
  COMBO_PURCHASE: TransactionCategory.COMBO_PURCHASE,
  MEMBER_WITHDRAW: TransactionCategory.MEMBER_WITHDRAW,
  REFUND: TransactionCategory.REFUND,
  BONUS_TOPUP: TransactionCategory.BONUS_TOPUP,
  BONUS_WITHDRAW: TransactionCategory.BONUS_WITHDRAW,
  REFUND_REVERSAL: TransactionCategory.REFUND_REVERSAL,
  OTHER: TransactionCategory.OTHER,
  'NẠP GIỜ CHƠI': TransactionCategory.MEMBER_TOPUP,
  'DỊCH VỤ F&B': TransactionCategory.SERVICE_SALE,
  'COMBO ĐÊM': TransactionCategory.COMBO_PURCHASE,
  'KHÁC': TransactionCategory.OTHER
});

/**
 * Cấu hình nghiệp vụ phân bổ doanh thu & điểm thưởng (Tuân thủ OCP)
 */
const DEFAULT_TRANSACTION_CONFIG = Object.freeze({
  REVENUE_CATEGORIES: [
    TransactionCategory.MEMBER_TOPUP,
    TransactionCategory.SERVICE_SALE,
    TransactionCategory.COMBO_PURCHASE
  ],
  BONUS_POINT_RATE: 1000 // 1,000 VNĐ nạp = 1 Điểm thưởng
});

const MAX_CUSTOMER_PAGE_LIMIT = 50;
const ALLOWED_TXN_TYPES = new Set(Object.values(TransactionType));
const ALLOWED_TXN_CATEGORIES = new Set(Object.values(TransactionCategory));
const ALLOWED_PAYMENT_METHODS = new Set(Object.values(PaymentMethodEnum));
const ALLOWED_TXN_STATUSES = new Set(Object.values(TransactionStatusEnum));
const CUSTOMER_DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function validateSafeText(val, fieldLabel) {
  if (val === undefined || val === null || val === '') return '';
  if (typeof val !== 'string') {
    throw new ValidationError(`${fieldLabel} phải là chuỗi ký tự hợp lệ`);
  }
  const trimmed = val.trim();
  if (trimmed.length > MAX_TEXT_LENGTH) {
    throw new ValidationError(`${fieldLabel} không được vượt quá ${MAX_TEXT_LENGTH} ký tự`);
  }
  if (UNSAFE_CONTENT_REGEX.test(trimmed)) {
    throw new ValidationError(`${fieldLabel} chứa nội dung không an toàn`);
  }
  return trimmed;
}

function normalizePaymentMethod(raw) {
  if (!raw) return PaymentMethodEnum.CASH;
  const key = String(raw).trim().toUpperCase();
  if (!PAYMENT_METHOD_ALIAS[key]) {
    throw new ValidationError(`Phương thức thanh toán '${raw}' không hợp lệ`);
  }
  return PAYMENT_METHOD_ALIAS[key];
}

// Khóa chặt giao dịch rút/trừ tiền sửa sai chỉ chấp nhận CASH hoặc VIETQR (khớp UI CreateTopUpModal)
function resolveCounterPaymentMethod(raw, isTopUp) {
  const resolved = normalizePaymentMethod(raw);
  if (!isTopUp && ![PaymentMethodEnum.CASH, PaymentMethodEnum.VIETQR].includes(resolved)) {
    throw new ValidationError(
      'Phương thức giao dịch rút/trừ tiền sửa sai không hợp lệ (Chỉ chấp nhận CASH hoặc VIETQR)'
    );
  }
  return resolved;
}

function normalizeCategory(raw, defaultCategory) {
  if (!raw) return defaultCategory;
  const key = String(raw).trim().toUpperCase();
  return CATEGORY_ALIAS[key] || defaultCategory;
}

/**
 * Kiểm tra số tiền giao dịch tại quầy: phải là số hữu hạn > 0, đạt mức tối thiểu và không vượt trần 100 triệu
 */
function validateTransactionAmount(rawAmount, { minAmount, zeroMsg, minLabel, maxLabel }) {
  const parsedAmount = Number(rawAmount);
  if (
    rawAmount === undefined ||
    rawAmount === null ||
    rawAmount === '' ||
    !Number.isFinite(parsedAmount) ||
    parsedAmount <= 0
  ) {
    throw new ValidationError(zeroMsg);
  }
  if (parsedAmount < minAmount) {
    throw new ValidationError(
      `Số tiền ${minLabel} tối thiểu là ${minAmount.toLocaleString('vi-VN')}đ`
    );
  }
  if (parsedAmount > MAX_TRANSACTION_AMOUNT) {
    throw new ValidationError(
      `Số tiền ${maxLabel} vượt quá hạn mức tối đa (${MAX_TRANSACTION_AMOUNT.toLocaleString('vi-VN')}đ)`
    );
  }
  return parsedAmount;
}

/**
 * Xác nhận hội viên tồn tại, chưa bị xóa mềm và đang ở trạng thái ACTIVE trước khi cho phép giao dịch ví
 */
function assertMemberAccountActive(member) {
  if (!member) {
    throw new NotFoundError('Không tìm thấy tài khoản hội viên');
  }
  const userInfo = member.userInfo;
  if (!userInfo || userInfo.is_deleted) {
    throw new BusinessLogicError('Tài khoản hội viên không tồn tại hoặc đã bị xóa, không thể thực hiện giao dịch');
  }
  if (userInfo.status !== UserStatus.ACTIVE) {
    throw new BusinessLogicError(
      `Tài khoản hội viên đang ở trạng thái ${userInfo.status}, không thể thực hiện giao dịch`
    );
  }
}

/**
 * Chuẩn hóa thông tin định danh hội viên (customer_identifier)
 */
function extractMemberIdentifier(memberId, customerIdentifier, missingMsg) {
  const identifier = memberId || (
    customerIdentifier ? validateSafeText(String(customerIdentifier), 'Mã khách hàng') : ''
  );
  if (!identifier) {
    throw new ValidationError(missingMsg);
  }
  return identifier;
}

function validateOptionalEnumFilter(rawValue, allowedSet, fieldLabel) {
  if (rawValue === undefined || rawValue === null) return undefined;
  const trimmed = String(rawValue).trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') return undefined;
  const upper = trimmed.toUpperCase();
  if (!allowedSet.has(upper)) {
    throw new ValidationError(`Bộ lọc ${fieldLabel} không hợp lệ: '${rawValue}'`);
  }
  return upper;
}

function parseStrictPositiveInt(rawValue) {
  if (rawValue === undefined || rawValue === null) return null;
  const text = String(rawValue).trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function validateOptionalDateFilter(rawValue, isEndOfDay, fieldLabel) {
  if (rawValue === undefined || rawValue === null) return undefined;
  const text = String(rawValue).trim();
  if (!text) return undefined;

  const timeSuffix = isEndOfDay ? 'T23:59:59.999+07:00' : 'T00:00:00.000+07:00';
  const isoString = CUSTOMER_DATE_ONLY_PATTERN.test(text) ? `${text}${timeSuffix}` : text;
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError(`${fieldLabel} không đúng định dạng hợp lệ`);
  }
  return parsed;
}

function normalizeCustomerTransactionQuery(query = {}) {
  const safePage = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const safeLimit = Math.min(MAX_CUSTOMER_PAGE_LIMIT, Math.max(1, Number.parseInt(query.limit, 10) || 10));

  const startDate = validateOptionalDateFilter(query.startDate, false, 'Ngày bắt đầu');
  const endDate = validateOptionalDateFilter(query.endDate, true, 'Ngày kết thúc');
  if (startDate && endDate && startDate > endDate) {
    throw new ValidationError('Ngày bắt đầu không được lớn hơn ngày kết thúc');
  }

  const filters = {
    category: validateOptionalEnumFilter(query.category, ALLOWED_TXN_CATEGORIES, 'danh mục giao dịch'),
    type: validateOptionalEnumFilter(query.type, ALLOWED_TXN_TYPES, 'loại giao dịch'),
    paymentMethod: validateOptionalEnumFilter(query.paymentMethod, ALLOWED_PAYMENT_METHODS, 'phương thức thanh toán'),
    status: validateOptionalEnumFilter(query.status, ALLOWED_TXN_STATUSES, 'trạng thái giao dịch'),
    startDate,
    endDate
  };

  return { filters, page: safePage, limit: safeLimit };
}

function validateCounterInput(data, isTopUp) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ValidationError('Dữ liệu giao dịch không hợp lệ');
  }
  const {
    member_id,
    customer_identifier,
    amount,
    description,
    notes,
    category,
    payment_method,
    processed_by
  } = data;

  const actionNoun = isTopUp ? 'nạp' : 'rút';
  const parsedAmount = validateTransactionAmount(amount, {
    minAmount: isTopUp ? MIN_TOPUP_AMOUNT : MIN_ADJUST_AMOUNT,
    zeroMsg: `Số tiền ${actionNoun} không hợp lệ (phải lớn hơn 0)`,
    minLabel: actionNoun,
    maxLabel: actionNoun
  });

  const identifier = extractMemberIdentifier(
    member_id,
    customer_identifier,
    isTopUp ? 'Thiếu thông tin mã hội viên cần nạp' : 'Thiếu thông tin mã hội viên cần rút tiền'
  );

  if (!processed_by) {
    throw new ValidationError(
      isTopUp
        ? 'Thiếu thông tin nhân viên thu ngân thực hiện nạp tiền (processed_by)'
        : 'Thiếu thông tin nhân viên thu ngân thực hiện rút tiền (processed_by)'
    );
  }

  const safeDescription = validateSafeText(description, 'Mô tả giao dịch');
  const safeNotes = validateSafeText(notes, 'Ghi chú giao dịch');
  if (!isTopUp && !safeNotes) {
    throw new ValidationError('Vui lòng nhập lý do rõ ràng khi rút tiền tài khoản');
  }

  const resolvedPaymentMethod = resolveCounterPaymentMethod(payment_method, isTopUp);
  const defaultCat = isTopUp ? TransactionCategory.MEMBER_TOPUP : TransactionCategory.MEMBER_WITHDRAW;
  const resolvedCategory = normalizeCategory(category, defaultCat);

  return {
    member_id,
    identifier,
    parsedAmount,
    processed_by,
    safeDescription,
    safeNotes,
    resolvedPaymentMethod,
    resolvedCategory
  };
}

function validateBonusInput(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ValidationError('Dữ liệu giao dịch tiền khuyến mãi không hợp lệ');
  }

  const { member_id, customer_identifier, amount, description, notes, processed_by } = data;
  const bonusAmount = validateTransactionAmount(amount, {
    minAmount: MIN_ADJUST_AMOUNT,
    zeroMsg: 'Số tiền miễn phí không hợp lệ (phải lớn hơn 0)',
    minLabel: 'khuyến mãi',
    maxLabel: 'miễn phí'
  });

  const identifier = extractMemberIdentifier(
    member_id,
    customer_identifier,
    'Thiếu thông tin mã hội viên cần cập nhật tiền miễn phí'
  );

  if (!processed_by) {
    throw new ValidationError('Thiếu thông tin nhân viên thực hiện giao dịch tiền miễn phí (processed_by)');
  }

  const safeDescription = validateSafeText(description, 'Mô tả giao dịch');
  const safeNotes = validateSafeText(notes, 'Lý do giao dịch');
  if (!safeNotes) {
    throw new ValidationError('Vui lòng nhập lý do rõ ràng khi điều chỉnh tiền khuyến mãi');
  }

  return { member_id, identifier, bonusAmount, processed_by, safeDescription, safeNotes };
}

function validateAutoTopUpPayload(payload = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Dữ liệu nạp tự động không hợp lệ');
  }

  const {
    memberId,
    amount,
    paymentMethod = PaymentMethodEnum.VIETQR,
    referenceCode,
    description,
    notes
  } = payload;

  const parsedMemberId = Number.parseInt(memberId, 10);
  if (!memberId || Number.isNaN(parsedMemberId) || parsedMemberId <= 0) {
    throw new ValidationError('Mã hội viên nạp tiền không hợp lệ');
  }

  const parsedAmount = Number(amount);
  if (amount === undefined || amount === null || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    throw new ValidationError('Số tiền nạp tự động không hợp lệ (phải lớn hơn 0)');
  }
  if (parsedAmount > MAX_TRANSACTION_AMOUNT) {
    throw new ValidationError('Số tiền nạp tự động vượt quá hạn mức tối đa cho phép');
  }

  if (!referenceCode || !String(referenceCode).trim()) {
    throw new ValidationError('Thiếu mã tham chiếu giao dịch (referenceCode/Idempotency Key)');
  }

  return {
    parsedMemberId,
    parsedAmount,
    trimmedRef: validateSafeText(String(referenceCode), 'Mã tham chiếu giao dịch'),
    safeDesc: validateSafeText(description, 'Mô tả giao dịch'),
    safeNotes: validateSafeText(notes, 'Ghi chú giao dịch'),
    resolvedMethod: normalizePaymentMethod(paymentMethod)
  };
}

function validateRefundInput(transactionId, reason) {
  if (
    transactionId === undefined ||
    transactionId === null ||
    String(transactionId).trim() === '' ||
    Number.isNaN(Number(transactionId)) ||
    Number(transactionId) <= 0
  ) {
    throw new ValidationError('Mã giao dịch hoàn tiền không hợp lệ');
  }
  if (!reason || typeof reason !== 'string' || !reason.trim()) {
    throw new ValidationError('Lý do hoàn tiền không được để trống');
  }
  return validateSafeText(reason, 'Lý do hoàn tiền');
}

module.exports = {
  MAX_TRANSACTION_AMOUNT,
  MIN_TOPUP_AMOUNT,
  MIN_ADJUST_AMOUNT,
  DEFAULT_TRANSACTION_CONFIG,
  validateSafeText,
  normalizePaymentMethod,
  resolveCounterPaymentMethod,
  normalizeCategory,
  validateTransactionAmount,
  assertMemberAccountActive,
  extractMemberIdentifier,
  parseStrictPositiveInt,
  normalizeCustomerTransactionQuery,
  validateCounterInput,
  validateBonusInput,
  validateAutoTopUpPayload,
  validateRefundInput
};