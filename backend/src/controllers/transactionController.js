const transactionService = require('../services/transactionService');
const computerSocketService = require('../services/computerSocketService');

/**
 * Gắn thêm processed_by (ID nhân viên/admin đang đăng nhập từ JWT) vào body yêu cầu
 */
function buildCounterPayload(req) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  return {
    ...body,
    processed_by: req.user ? req.user.user_id : body.processed_by
  };
}

/**
 * Đồng bộ thời gian chơi và số dư mới nhất sang Sơ đồ phòng máy và PC Agent qua Socket.IO.
 * Ưu tiên lấy used_by từ bản ghi giao dịch vừa tạo (vì Quầy nhân viên gửi customer_identifier thay vì member_id).
 * Bọc try/catch để lỗi phát socket không làm hỏng phản hồi của giao dịch đã lưu DB thành công.
 */
async function syncMemberSessionSafe(txn, payload) {
  const targetMemberId = txn?.used_by || payload?.member_id;
  if (!targetMemberId) return;
  try {
    await computerSocketService.syncMemberSessionTime(targetMemberId);
  } catch (err) {
    console.warn('[TransactionController] Không thể đồng bộ socket phiên chơi:', err.message);
  }
}

/**
 * Trích xuất cứng mã hội viên từ JWT để chống IDOR (không bao giờ tin tham số từ client)
 */
function resolveAuthenticatedMemberId(req) {
  const rawId = req.user?.member_id;
  const rawText = rawId === undefined || rawId === null ? '' : String(rawId).trim();
  const parsedId = rawText ? Number(rawText) : Number.NaN;
  if (!Number.isSafeInteger(parsedId) || parsedId <= 0) {
    const err = new Error('Không xác định được mã hội viên hợp lệ từ phiên đăng nhập.');
    err.statusCode = 401;
    throw err;
  }
  return parsedId;
}

/**
 * Chỉ whitelist các bộ lọc an toàn cho khách hàng (loại bỏ hoàn toàn memberId / used_by / search)
 */
function extractCustomerTransactionQuery(query = {}) {
  const source = query && typeof query === 'object' ? query : {};
  return {
    page: source.page,
    limit: source.limit,
    category: source.category,
    type: source.type,
    paymentMethod: source.paymentMethod,
    status: source.status,
    startDate: source.startDate,
    endDate: source.endDate
  };
}

/**
 * TransactionController
 * Quản lý HTTP RESTful endpoints cho Sổ cái giao dịch tại quầy & Lịch sử ví hội viên
 */
class TransactionController {
  async getMyTransactions(req, res, next) {
    try {
      const memberId = resolveAuthenticatedMemberId(req);
      const safeQuery = extractCustomerTransactionQuery(req.query);
      const data = await transactionService.getMemberTransactions(memberId, safeQuery);
      return res.json({
        status: 'success',
        data: data.items,
        pagination: data.pagination,
        summary: data.summary,
        message: 'Lấy lịch sử nạp tiền và biến động ví thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async getTransactions(req, res, next) {
    try {
      const data = await transactionService.getAllTransactions(req.query);
      return res.json({
        status: 'success',
        data: data.transactions,
        total: data.total,
        page: data.page,
        totalPages: data.totalPages,
        metrics: data.metrics,
        message: 'Lấy sổ cái giao dịch thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async createTopUp(req, res, next) {
    try {
      const payload = buildCounterPayload(req);
      const newTxn = await transactionService.createTopUpTransaction(payload);
      await syncMemberSessionSafe(newTxn, payload);
      return res.status(201).json({
        status: 'success',
        data: newTxn,
        message: 'Nạp tiền tại quầy thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async createWithdraw(req, res, next) {
    try {
      const payload = buildCounterPayload(req);
      const newTxn = await transactionService.createWithdrawTransaction(payload);
      await syncMemberSessionSafe(newTxn, payload);
      return res.status(201).json({
        status: 'success',
        data: newTxn,
        message: 'Rút tiền tại quầy thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async createBonusTopUp(req, res, next) {
    try {
      const payload = buildCounterPayload(req);
      const newTxn = await transactionService.createBonusTopUpTransaction(payload);
      await syncMemberSessionSafe(newTxn, payload);
      return res.status(201).json({
        status: 'success',
        data: newTxn,
        message: 'Tặng tiền miễn phí thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async createBonusWithdraw(req, res, next) {
    try {
      const payload = buildCounterPayload(req);
      const newTxn = await transactionService.createBonusWithdrawTransaction(payload);
      await syncMemberSessionSafe(newTxn, payload);
      return res.status(201).json({
        status: 'success',
        data: newTxn,
        message: 'Trừ tiền miễn phí thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async refundTransaction(req, res, next) {
    try {
      const { id } = req.params;
      const { reason } = req.body || {};
      const updated = await transactionService.refundTransaction(id, reason);
      if (!updated) {
        return res.status(404).json({
          status: 'error',
          message: 'Không tìm thấy giao dịch để hoàn tiền'
        });
      }
      await syncMemberSessionSafe(updated, null);
      return res.json({
        status: 'success',
        data: updated,
        message: 'Hoàn tiền giao dịch thành công'
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new TransactionController();