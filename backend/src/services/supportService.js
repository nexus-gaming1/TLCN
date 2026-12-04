const supportRepository = require('../repositories/supportRepository');
const supportSocketService = require('./supportSocketService');
const orderService = require('./orderService');
const orderSocketService = require('./orderSocketService');
const { SupportRequestType, SupportRequestStatus, OrderStatus } = require('../constants/enums');
const { ValidationError, NotFoundError, BusinessLogicError, ConflictError } = require('../utils/errors');

//SupportService - Xử lý toàn bộ logic nghiệp vụ hỗ trợ, khiếu nại hoàn tiền và đánh giá
class SupportService {
  constructor(
    repository = supportRepository,
    socketService = supportSocketService,
    orderSvc = orderService
  ) {
    this.repository = repository;
    this.socketService = socketService;
    this.orderService = orderSvc;
  }

  // 1. Khách hàng tạo phiếu yêu cầu (Hỗ trợ máy / Khiếu nại F&B / Đánh giá chất lượng)
  async createRequest(memberId, payload = {}) {
    const parsedMemberId = parseInt(memberId, 10);
    if (!parsedMemberId || isNaN(parsedMemberId)) {
      throw new ValidationError('Mã hội viên không hợp lệ');
    }

    const { type, title, description, rating, order_id } = payload;

    // Validation loại yêu cầu
    if (!type || !Object.values(SupportRequestType).includes(type)) {
      throw new ValidationError(`Loại yêu cầu không hợp lệ. Cho phép: ${Object.values(SupportRequestType).join(', ')}`);
    }

    let detectedComputerId = null;
    let detectedComputerName = null;

    // Tra cứu phiên chơi đang hoạt động của khách
    const activeSession = await this.repository.findActiveRentalSession(parsedMemberId);
    if (activeSession) {
      detectedComputerId = activeSession.computer_id;
      detectedComputerName = activeSession.computer?.computer_name || `PC-${activeSession.computer_id}`;
    }

    // -------------------------------------------------------------
    // Xử lý theo từng loại

    // Trường hợp 1: Yêu cầu hỗ trợ thiết bị / kỹ thuật tại máy
    if (type === SupportRequestType.MACHINE_SUPPORT) {
      if (!detectedComputerId) {
        throw new BusinessLogicError('Bạn cần có phiên chơi đang hoạt động tại phòng máy để yêu cầu hỗ trợ tại máy.');
      }

      // Chống spam: Chặn tạo mới nếu hội viên hoặc máy trạm này đang có phiếu hỗ trợ chưa đóng
      const existingMachineSupport = await this.repository.findActiveMachineSupport(parsedMemberId, detectedComputerId);
      if (existingMachineSupport) {
        throw new ConflictError(
          `Máy trạm này đang có một yêu cầu hỗ trợ kỹ thuật đang được xử lý (Mã ticket: #${existingMachineSupport.request_id}). Vui lòng chờ nhân viên kiểm tra!`
        );
      }
    }

    // Trường hợp 2: Khiếu nại sự cố đơn món ăn / nước uống F&B
    let parsedOrderId = null;
    if (type === SupportRequestType.ORDER_DISPUTE) {
      parsedOrderId = parseInt(order_id, 10);
      if (!parsedOrderId || isNaN(parsedOrderId)) {
        throw new ValidationError('Vui lòng cung cấp mã đơn hàng cần khiếu nại (order_id)');
      }

      const order = await this.repository.findOrderById(parsedOrderId);
      if (!order) {
        throw new NotFoundError(`Không tìm thấy đơn hàng #${parsedOrderId}`);
      }

      // Đảm bảo khách chỉ được khiếu nại đơn của chính mình
      if (order.used_by !== parsedMemberId) {
        throw new BusinessLogicError('Bạn không có quyền khiếu nại đơn hàng của người khác');
      }

      // Chỉ khiếu nại đơn đã hoàn thành (COMPLETED)
      if (order.status !== OrderStatus.COMPLETED) {
        throw new BusinessLogicError('Chỉ có thể báo cáo sự cố cho đơn hàng đã phục vụ hoàn tất (COMPLETED)');
      }

      // Chống spam khiếu nại trùng lặp trên cùng 1 đơn hàng
      const existingDispute = await this.repository.findActiveDisputeByOrderId(parsedOrderId);
      if (existingDispute) {
        throw new ConflictError(`Đơn hàng #${parsedOrderId} đang có một khiếu nại đang được xử lý (Mã ticket: #${existingDispute.request_id})`);
      }
    }

    // Trường hợp 3: Đánh giá chất lượng dịch vụ (FEEDBACK)
    let validatedRating = null;
    if (type === SupportRequestType.FEEDBACK) {
      if (rating !== undefined && rating !== null) {
        validatedRating = parseInt(rating, 10);
        if (isNaN(validatedRating) || validatedRating < 1 || validatedRating > 5) {
          throw new ValidationError('Đánh giá chất lượng phải từ 1 đến 5 sao');
        }
      }
    }

    // Xác định tiêu đề mặc định nếu khách không nhập
    const finalTitle = title && title.trim() 
      ? title.trim() 
      : type === SupportRequestType.MACHINE_SUPPORT 
        ? `[${detectedComputerName || 'MÁY TRẠM'}] Khách yêu cầu hỗ trợ thiết bị`
        : type === SupportRequestType.ORDER_DISPUTE 
          ? `[Sự cố F&B] Đơn hàng #${parsedOrderId}`
          : `[Đánh giá dịch vụ] Khách chấm ${validatedRating || 5}⭐`;

    const isFeedback = type === SupportRequestType.FEEDBACK;
    // Lưu vào CSDL
    const newRequest = await this.repository.create({
      member_id: parsedMemberId,
      computer_id: detectedComputerId,
      order_id: parsedOrderId,
      type,
      title: finalTitle,
      description: description ? description.trim() : null,
      rating: validatedRating,
      status: isFeedback ? SupportRequestStatus.RESOLVED : SupportRequestStatus.PENDING,
      resolution_note: isFeedback ? 'Hệ thống đã ghi nhận đánh giá của bạn' : null,
    });

    // Lấy lại dữ liệu đầy đủ kèm quan hệ để bắn socket
    const fullTicket = await this.repository.findById(newRequest.request_id);

    // Bắn socket tới nhân viên thu ngân (không bắn sự kiện KDS cho FEEDBACK)
    if (!isFeedback) {
      this.socketService.notifyNewRequest(fullTicket);
    }

    return fullTicket;
  }

  //2. Lấy danh sách ticket cho Staff/Admin
  async getStaffRequests(query = {}) {
    return await this.repository.findAll(query);
  }

  // 3. Khách hàng xem lịch sử yêu cầu của chính mình
  async getMyRequests(memberId) {
    const parsedMemberId = parseInt(memberId, 10);
    return await this.repository.findByMemberId(parsedMemberId);
  }


    _validateProcessAction(requestId, action) {
    const parsedId = Number.parseInt(requestId, 10);
    if (!Number.isSafeInteger(parsedId) || parsedId <= 0) {
      throw new ValidationError('Mã ticket không hợp lệ');
    }
    const allowedActions = ['IN_PROGRESS', 'RESOLVE', 'REFUND', 'REJECT'];
    if (!action || !allowedActions.includes(action)) {
      throw new ValidationError(`Hành động không hợp lệ. Cho phép: ${allowedActions.join(', ')}`);
    }
    return parsedId;
  }

  _assertTicketTransitionValid(ticket, parsedId, action) {
    if (!ticket) {
      throw new NotFoundError(`Không tìm thấy yêu cầu hỗ trợ #${parsedId}`);
    }
    if (ticket.status === SupportRequestStatus.RESOLVED || ticket.status === SupportRequestStatus.REJECTED) {
      throw new BusinessLogicError(`Yêu cầu #${parsedId} đã kết thúc (${ticket.status}), không thể xử lý lại`);
    }
    if (action === 'IN_PROGRESS') {
      if (ticket.status !== SupportRequestStatus.PENDING) {
        throw new BusinessLogicError(`Yêu cầu #${parsedId} đã được tiếp nhận (${ticket.status}), không thể tiếp nhận lại`);
      }
      return;
    }
    if (ticket.status !== SupportRequestStatus.IN_PROGRESS) {
      throw new BusinessLogicError(
        `Vui lòng bấm "Tiếp nhận" yêu cầu #${parsedId} trước khi thực hiện thao tác kết thúc (${action})`
      );
    }
  }

  async _executeRefundAction(ticket, staffId, refundAmountRaw, incomingNote, transaction) {
    if (ticket.type !== SupportRequestType.ORDER_DISPUTE || !ticket.order_id) {
      throw new BusinessLogicError('Chỉ có thể thực hiện hoàn tiền cho các khiếu nại sự cố đơn hàng F&B (ORDER_DISPUTE)');
    }
    const order = await this.repository.findOrderById(ticket.order_id, transaction);
    if (!order) {
      throw new NotFoundError('Không tìm thấy thông tin đơn hàng gắn với khiếu nại này');
    }

    const hasCustomAmount = refundAmountRaw !== undefined && refundAmountRaw !== null && refundAmountRaw !== '';
    const amountToRefund = hasCustomAmount
      ? Number.parseFloat(refundAmountRaw)
      : Number.parseFloat(order.total_amount || 0);
    const refundReason = incomingNote || `Xử lý sự cố khiếu nại ticket #${ticket.request_id}`;

    const refundResult = await this.orderService.refundCompletedOrder(
      ticket.order_id,
      staffId,
      { amount: amountToRefund, reason: refundReason },
      transaction
    );

    return {
      updatedStatus: SupportRequestStatus.RESOLVED,
      finalNote: `[ĐÃ HOÀN TIỀN ${amountToRefund.toLocaleString('vi-VN')}đ] ${refundReason}`,
      refundResult
    };
  }

  _resolveNonRefundOutcome(ticket, action, incomingNote) {
    if (action === 'IN_PROGRESS') {
      const defaultNote =
        ticket.type === SupportRequestType.ORDER_DISPUTE
          ? 'Thu ngân đã tiếp nhận và đang kiểm tra đơn hàng'
          : 'Nhân viên đang tới máy hỗ trợ';
      return { updatedStatus: SupportRequestStatus.IN_PROGRESS, finalNote: incomingNote || defaultNote };
    }
    if (action === 'RESOLVE') {
      const defaultNote =
        ticket.type === SupportRequestType.ORDER_DISPUTE
          ? 'Đã xử lý sự cố món ăn (không hoàn tiền)'
          : 'Nhân viên đã hỗ trợ xử lý hoàn tất tại máy';
      return { updatedStatus: SupportRequestStatus.RESOLVED, finalNote: incomingNote || defaultNote };
    }
    if (ticket.type === SupportRequestType.MACHINE_SUPPORT) {
      throw new BusinessLogicError(
        'Yêu cầu hỗ trợ kỹ thuật tại máy không hỗ trợ từ chối. Vui lòng kiểm tra trực tiếp và đánh dấu Hoàn thành.'
      );
    }
    if (!incomingNote) {
      throw new ValidationError('Vui lòng nhập lý do từ chối khiếu nại vào ghi chú xử lý');
    }
    return { updatedStatus: SupportRequestStatus.REJECTED, finalNote: incomingNote };
  }
  // 4. Staff/Admin xử lý yêu cầu nguyên tử trong 1 DB Transaction + Lock FOR UPDATE (CC = 5)
  async processRequest(requestId, staffId, payload = {}) {
    const { action, resolution_note, refund_amount } = payload;
    const parsedId = this._validateProcessAction(requestId, action);
    const incomingNote = resolution_note ? resolution_note.trim() : '';

    const { updatedTicket, refundResult } = await this.repository.runInTransaction(async (t) => {
      const ticket = await this.repository.findByIdWithLock(parsedId, t);
      this._assertTicketTransitionValid(ticket, parsedId, action);

      const outcome =
        action === 'REFUND'
          ? await this._executeRefundAction(ticket, staffId, refund_amount, incomingNote, t)
          : { ...this._resolveNonRefundOutcome(ticket, action, incomingNote), refundResult: null };

      const savedTicket = await this.repository.update(
        ticket,
        {
          status: outcome.updatedStatus,
          resolved_by: staffId,
          resolution_note: outcome.finalNote
        },
        t
      );
      return { updatedTicket: savedTicket, refundResult: outcome.refundResult };
    });

    const refreshedRecord = await this.repository.findById(updatedTicket.request_id);

    // Chỉ bắn Socket sau khi transaction đã commit thành công
    if (refundResult) {
      orderSocketService.notifyOrderUpdated(refundResult, refundResult.used_by);
    }
    this.socketService.notifyRequestUpdated(refreshedRecord, refreshedRecord.member_id);
    return refreshedRecord;
  }

  // 5. Lấy báo cáo thống kê đánh giá sao cho Admin
  async getStats() {
    return await this.repository.getSatisfactionStats();
  }
}

module.exports = new SupportService();
module.exports.SupportService = SupportService;