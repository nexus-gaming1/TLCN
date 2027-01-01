import { useState, useEffect, useRef } from 'react';
import { Search, X, Loader2, UserCheck, Monitor, Cloud, Lock, User } from 'lucide-react';
import memberService from '../api/member.service';

/**
 * Xác định trạng thái chọn được / bị khóa và màu nhãn (badge) cho từng hội viên trong danh sách gợi ý
 */
function getMemberOptionMeta(member, blockRemoteSession) {
  if (member.status !== 'ACTIVE') {
    return {
      disabled: true,
      badgeText: 'Tài khoản bị khóa',
      badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
      badgeIcon: Lock,
      blockedReason: 'Tài khoản đang bị khóa hoặc ngừng hoạt động',
    };
  }

  const session = member.active_session;
  if (session?.computer_status === 'REMOTE') {
    return {
      disabled: Boolean(blockRemoteSession),
      badgeText: `Đang thuê từ xa (${session.computer_name})`,
      badgeCls: 'bg-purple-50 text-purple-700 border-purple-200',
      badgeIcon: Cloud,
      blockedReason: blockRemoteSession
        ? 'Hội viên đang thuê máy từ xa — không tạo đơn dịch vụ'
        : '',
    };
  }

  if (session?.computer_name) {
    return {
      disabled: false,
      badgeText: `Đang ngồi ${session.computer_name}`,
      badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      badgeIcon: Monitor,
      blockedReason: '',
    };
  }

  return {
    disabled: false,
    badgeText: 'Không có phiên',
    badgeCls: 'bg-slate-100 text-slate-600 border-slate-200',
    badgeIcon: User,
    blockedReason: '',
  };
}

/**
 * Một dòng hội viên trong danh sách gợi ý (dùng thẻ <button> chuẩn S6848)
 */
function MemberOptionButton({ member, blockRemoteSession, onPick }) {
  const meta = getMemberOptionMeta(member, blockRemoteSession);
  const BadgeIcon = meta.badgeIcon;
  const realBal = Number.parseFloat(member.real_balance || 0);
  const bonusBal = Number.parseFloat(member.bonus_balance || 0);

  return (
    <button
      type="button"
      disabled={meta.disabled}
      onClick={() => onPick(member)}
      className={`w-full text-left px-3 py-2.5 border-b border-slate-100 last:border-b-0 transition flex flex-col gap-1 ${
        meta.disabled
          ? 'bg-slate-50/80 opacity-65 cursor-not-allowed'
          : 'bg-white hover:bg-cyan-50/70 cursor-pointer'
      }`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-extrabold text-slate-900 truncate">
            {member.full_name || member.username}
          </span>
          <span className="text-[11px] tabular-nums text-slate-500">@{member.username}</span>
          {member.phone && (
            <span className="text-[11px] tabular-nums text-slate-400">• {member.phone}</span>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${meta.badgeCls}`}
        >
          <BadgeIcon className="w-3 h-3 shrink-0" />
          <span>{meta.badgeText}</span>
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums text-slate-600">
        <span>
          Ví chính: <strong className="text-slate-900">{realBal.toLocaleString('vi-VN')}đ</strong>
        </span>
        <span>
          Ví khuyến mãi:{' '}
          <strong className="text-cyan-700">{bonusBal.toLocaleString('vi-VN')}đ</strong>
        </span>
      </div>

      {meta.blockedReason && (
        <p className="text-[10px] font-semibold text-rose-600">{meta.blockedReason}</p>
      )}
    </button>
  );
}

/**
 * Khung danh sách xổ xuống (tách riêng với early return để tránh ternary lồng nhau S3358)
 */
function DropdownResultsList({ loading, results, query, blockRemoteSession, onPick }) {
  if (loading) {
    return (
      <div className="py-5 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-cyan-600" />
        <span>Đang tìm hội viên...</span>
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <div className="py-5 px-3 text-center text-xs text-slate-400">
        {query.trim()
          ? `Không tìm thấy hội viên nào khớp với "${query.trim()}".`
          : 'Nhập tên đăng nhập, họ tên, SĐT hoặc mã ID để tìm hội viên.'}
      </div>
    );
  }

  return results.map((member) => (
    <MemberOptionButton
      key={member.member_id}
      member={member}
      blockRemoteSession={blockRemoteSession}
      onPick={onPick}
    />
  ));
}

/**
 * Thẻ tóm tắt hội viên sau khi đã chọn xong kèm nút "Đổi"
 */
function SelectedMemberSummaryCard({ member, blockRemoteSession, onClear }) {
  const meta = getMemberOptionMeta(member, blockRemoteSession);
  const BadgeIcon = meta.badgeIcon;
  const realBal = Number.parseFloat(member.real_balance || 0);
  const bonusBal = Number.parseFloat(member.bonus_balance || 0);

  return (
    <div className="p-3 rounded-xl bg-cyan-50/60 border border-cyan-200 flex items-start justify-between gap-2">
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <UserCheck className="w-4 h-4 text-cyan-700 shrink-0" />
          <span className="text-xs font-extrabold text-slate-900 truncate">
            {member.full_name || member.username}
          </span>
          <span className="text-[11px] tabular-nums text-slate-500">@{member.username}</span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${meta.badgeCls}`}
          >
            <BadgeIcon className="w-3 h-3 shrink-0" />
            <span>{meta.badgeText}</span>
          </span>
        </div>

        <div className="flex items-center gap-3 text-[11px] tabular-nums text-slate-600 flex-wrap">
          <span>
            Ví chính: <strong className="text-slate-900">{realBal.toLocaleString('vi-VN')}đ</strong>
          </span>
          <span>
            Ví khuyến mãi:{' '}
            <strong className="text-cyan-700">{bonusBal.toLocaleString('vi-VN')}đ</strong>
          </span>
          {member.phone && <span className="text-slate-400">SĐT: {member.phone}</span>}
        </div>
      </div>

      <button
        type="button"
        onClick={onClear}
        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-[11px] shrink-0 cursor-pointer transition"
      >
        Đổi
      </button>
    </div>
  );
}

export default function MemberSearchCombobox({
  selectedMember = null,
  onSelect,
  onClear,
  blockRemoteSession = false,
  label = 'Hội viên',
  placeholder = 'Tìm theo tên đăng nhập, họ tên, SĐT hoặc ID...',
  inputId = 'member-search-combobox',
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const containerRef = useRef(null);

  // Tự đóng danh sách gợi ý khi người dùng bấm chuột ra bên ngoài khung tìm kiếm
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Debounce 250ms: đợi ngừng gõ mới gọi API + cờ isCancelled chống kết quả cũ ghi đè kết quả mới
  useEffect(() => {
    if (!isDropdownOpen || selectedMember) return undefined;

    let isCancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      void memberService
        .searchMembers(query.trim(), 10)
        .then((list) => {
          if (!isCancelled) {
            setResults(Array.isArray(list) ? list : []);
          }
        })
        .finally(() => {
          if (!isCancelled) {
            setLoading(false);
          }
        });
    }, 250);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [query, isDropdownOpen, selectedMember]);

  const handlePickMember = (member) => {
    setIsDropdownOpen(false);
    setQuery('');
    if (onSelect) onSelect(member);
  };

  const handleClearSelection = () => {
    setQuery('');
    setResults([]);
    setIsDropdownOpen(true);
    if (onClear) onClear();
  };

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-xs font-bold text-slate-700">
        {label} <span className="text-rose-500">*</span>
      </label>

      {selectedMember ? (
        <SelectedMemberSummaryCard
          member={selectedMember}
          blockRemoteSession={blockRemoteSession}
          onClear={handleClearSelection}
        />
      ) : (
        <>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id={inputId}
              type="text"
              value={query}
              onFocus={() => setIsDropdownOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setIsDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && isDropdownOpen) {
                  e.preventDefault();
                  e.stopPropagation();
                  e.nativeEvent.stopPropagation();
                  setIsDropdownOpen(false);
                }
              }}
              placeholder={placeholder}
              autoComplete="off"
              className="w-full pl-8 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
            />
            {query && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm hội viên"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {isDropdownOpen && (
            <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white rounded-xl border border-slate-200 shadow-xl max-h-60 overflow-y-auto">
              <DropdownResultsList
                loading={loading}
                results={results}
                query={query}
                blockRemoteSession={blockRemoteSession}
                onPick={handlePickMember}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
