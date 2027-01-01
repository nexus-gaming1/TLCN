import { useState, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import supportService from '../../../shared/api/support.service';
import TicketCard from '../../../features/support/ui/TicketCard';
import {
  RejectTicketModal,
  RefundTicketModal,
  ResolveTicketModal,
} from '../../../features/support/ui/TicketActionModals';
import TicketHistoryModal from '../../../features/support/ui/TicketHistoryModal';

const HISTORY_PAGE_SIZE = 10;

function getOrderRefundInfo(ticket) {
  const orderTotal = Number.parseFloat(ticket?.order?.total_amount || 0);
  const txList = ticket?.order?.transactions || [];
  const totalRefunded = txList
    .filter((tx) => tx.category !== 'REFUND_REVERSAL')
    .reduce((sum, tx) => sum + Number.parseFloat(tx.amount || 0), 0);
  const totalReversed = txList
    .filter((tx) => tx.category === 'REFUND_REVERSAL')
    .reduce((sum, tx) => sum + Number.parseFloat(tx.amount || 0), 0);
  const alreadyRefunded = Math.max(0, totalRefunded - totalReversed);
  const remainingRefundable = Math.max(0, orderTotal - alreadyRefunded);
  return { orderTotal, alreadyRefunded, remainingRefundable };
}

function ActiveTicketsGrid({
  loading,
  tickets,
  onProcessTicket,
  onOpenResolve,
  onOpenRefund,
  onOpenReject,
}) {
  if (loading) {
    return (
      <div className="py-20 text-center text-slate-400 text-xs font-medium">
        <RefreshCw className="w-7 h-7 animate-spin mx-auto text-cyan-600 mb-3" />
        Đang đồng bộ danh sách yêu cầu hỗ trợ và khiếu nại...
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="py-16 text-center text-slate-400 text-xs font-medium bg-slate-50/80 rounded-2xl border border-dashed border-slate-200">
        Không có yêu cầu hỗ trợ hoặc khiếu nại nào đang chờ xử lý.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {tickets.map((t) => (
        <TicketCard
          key={t.request_id}
          ticket={t}
          onProcessTicket={onProcessTicket}
          onOpenResolve={onOpenResolve}
          onOpenRefund={onOpenRefund}
          onOpenReject={onOpenReject}
        />
      ))}
    </div>
  );
}

export default function StaffSupportTicketSection({
  tickets = [],
  loading = false,
  onProcessTicket,
  isHistoryOpen = false,
  onCloseHistory,
}) {
  const [rejectModalTicket, setRejectModalTicket] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const [refundModalTicket, setRefundModalTicket] = useState(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundNote, setRefundNote] = useState('');
  const [refundError, setRefundError] = useState('');

  const [resolveModalTicket, setResolveModalTicket] = useState(null);
  const [resolveNote, setResolveNote] = useState('');

  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyCount, setHistoryCount] = useState(0);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const fetchHistoryTickets = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const statusParam = historyFilter === 'ALL' ? 'RESOLVED,REJECTED' : historyFilter;
      const res = await supportService.getStaffRequests({
        type: 'MACHINE_SUPPORT,ORDER_DISPUTE',
        status: statusParam,
        limit: HISTORY_PAGE_SIZE,
        offset: (historyPage - 1) * HISTORY_PAGE_SIZE,
      });
      setHistoryRows(res.rows || []);
      setHistoryCount(res.count || 0);
    } catch (err) {
      console.error('Lỗi khi tải lịch sử phiếu đã xử lý:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [historyFilter, historyPage]);

  useEffect(() => {
    if (isHistoryOpen) {
      void fetchHistoryTickets();
    }
  }, [isHistoryOpen, fetchHistoryTickets]);

  const handleOpenRefundModal = (ticket) => {
    const { remainingRefundable } = getOrderRefundInfo(ticket);
    setRefundModalTicket(ticket);
    setRefundAmount(remainingRefundable > 0 ? String(remainingRefundable) : '');
    setRefundNote('Duyệt hoàn tiền sự cố đơn dịch vụ');
    setRefundError('');
  };

  const handleConfirmReject = (e) => {
    e.preventDefault();
    if (!rejectModalTicket || !rejectReason.trim()) return;
    onProcessTicket(
      rejectModalTicket.request_id,
      'REJECT',
      null,
      rejectReason.trim(),
      rejectModalTicket.type
    );
    setRejectModalTicket(null);
    setRejectReason('');
  };

  const handleConfirmRefund = (e) => {
    e.preventDefault();
    if (!refundModalTicket) return;

    const { remainingRefundable } = getOrderRefundInfo(refundModalTicket);
    if (remainingRefundable <= 0) {
      setRefundError('Đơn hàng này đã được hoàn đủ 100% trước đó.');
      return;
    }

    const parsedAmount = Number.parseFloat(refundAmount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setRefundError('Số tiền hoàn trả phải là số lớn hơn 0đ.');
      return;
    }
    if (parsedAmount > remainingRefundable) {
      setRefundError(
        `Số tiền hoàn (${parsedAmount.toLocaleString('vi-VN')}đ) vượt quá mức còn lại có thể hoàn (${remainingRefundable.toLocaleString('vi-VN')}đ).`
      );
      return;
    }
    if (!refundNote.trim()) {
      setRefundError('Vui lòng nhập lý do hoàn tiền sự cố.');
      return;
    }

    onProcessTicket(
      refundModalTicket.request_id,
      'REFUND',
      parsedAmount,
      refundNote.trim(),
      refundModalTicket.type
    );
    setRefundModalTicket(null);
    setRefundAmount('');
    setRefundNote('');
    setRefundError('');
  };

  const handleConfirmResolve = (e) => {
    e.preventDefault();
    if (!resolveModalTicket) return;
    onProcessTicket(
      resolveModalTicket.request_id,
      'RESOLVE',
      null,
      resolveNote.trim(),
      resolveModalTicket.type
    );
    setResolveModalTicket(null);
    setResolveNote('');
  };

  const totalHistoryPages = Math.max(1, Math.ceil(historyCount / HISTORY_PAGE_SIZE));
  const refundInfo = refundModalTicket ? getOrderRefundInfo(refundModalTicket) : null;

  return (
    <>
      <ActiveTicketsGrid
        loading={loading}
        tickets={tickets}
        onProcessTicket={onProcessTicket}
        onOpenResolve={(ticket) => {
          setResolveModalTicket(ticket);
          setResolveNote('');
        }}
        onOpenRefund={handleOpenRefundModal}
        onOpenReject={(ticket) => {
          setRejectModalTicket(ticket);
          setRejectReason('');
        }}
      />

      <RejectTicketModal
        ticket={rejectModalTicket}
        reason={rejectReason}
        onReasonChange={setRejectReason}
        onSubmit={handleConfirmReject}
        onClose={() => setRejectModalTicket(null)}
      />

      <RefundTicketModal
        ticket={refundModalTicket}
        refundInfo={refundInfo}
        refundAmount={refundAmount}
        refundNote={refundNote}
        refundError={refundError}
        onAmountChange={(val) => {
          setRefundAmount(val);
          setRefundError('');
        }}
        onNoteChange={(val) => {
          setRefundNote(val);
          setRefundError('');
        }}
        onSubmit={handleConfirmRefund}
        onClose={() => setRefundModalTicket(null)}
      />

      <ResolveTicketModal
        ticket={resolveModalTicket}
        note={resolveNote}
        onNoteChange={setResolveNote}
        onSubmit={handleConfirmResolve}
        onClose={() => {
          setResolveModalTicket(null);
          setResolveNote('');
        }}
      />

      <TicketHistoryModal
        isOpen={isHistoryOpen}
        onClose={onCloseHistory}
        filter={historyFilter}
        onSelectFilter={(id) => {
          setHistoryFilter(id);
          setHistoryPage(1);
        }}
        page={historyPage}
        totalPages={totalHistoryPages}
        totalCount={historyCount}
        rows={historyRows}
        loading={loadingHistory}
        onRefresh={() => {
          void fetchHistoryTickets();
        }}
        onPrevPage={() => setHistoryPage((p) => Math.max(1, p - 1))}
        onNextPage={() => setHistoryPage((p) => Math.min(totalHistoryPages, p + 1))}
      />
    </>
  );
}
