import { Eye, Edit, Award, Phone, KeyRound } from 'lucide-react';

// Bảng màu trực quan cho từng cấp độ hạng thành viên (Level 1..4+) từ CSDL
const LEVEL_BADGE_STYLES = {
  1: { badgeClass: 'bg-amber-50 text-amber-900 border-amber-200', iconColor: 'text-amber-700' },
  2: { badgeClass: 'bg-slate-100 text-slate-800 border-slate-300', iconColor: 'text-slate-600' },
  3: { badgeClass: 'bg-amber-100 text-amber-950 border-amber-300', iconColor: 'text-amber-700' },
  4: { badgeClass: 'bg-cyan-100 text-cyan-950 border-cyan-300', iconColor: 'text-cyan-700' },
  default: {
    badgeClass: 'bg-purple-100 text-purple-950 border-purple-300',
    iconColor: 'text-purple-700',
  },
};

/**
 * Component hiển thị Huy hiệu Hạng thành viên tải động từ CSDL (membership_rank)
 */
function TierBadge({ rankName, rankLevel, rankId, ranks = [] }) {
  const rankInfo = ranks.find((r) => r.rank_id === rankId || r.name === rankName);
  const displayName = rankInfo?.name || rankName || 'Đồng';
  const level = rankInfo?.rank_level || rankLevel || (rankId ? Number(rankId) : 1);
  const style = LEVEL_BADGE_STYLES[level] || LEVEL_BADGE_STYLES.default;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border shadow-2xs text-xs font-extrabold tracking-wide ${style.badgeClass}`}
    >
      <Award className={`w-3.5 h-3.5 ${style.iconColor}`} />
      {displayName}
    </span>
  );
}

/**
 * MemberTable component optimized for high contrast, right-aligned numbers, and overflow prevention
 */
export default function MemberTable({
  members = [],
  ranks = [],
  onViewDetail,
  onEditInfo,
  onChangeStatus,
  onResetPassword,
}) {
  if (members.length === 0) {
    return (
      <div className="w-full bg-white rounded-lg shadow-flat border border-slate-200 p-12 flex flex-col items-center justify-center text-center min-h-[360px]">
        <div className="w-16 h-16 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center mb-4">
          <Award className="w-8 h-8 text-sky-600" />
        </div>
        <h3 className="text-base font-bold text-slate-800">Không tìm thấy hội viên phù hợp</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-sm">
          Vui lòng thử thay đổi từ khóa tìm kiếm (Tên, UID, SĐT, Email) hoặc làm mới bộ lọc phân
          hạng, trạng thái.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full bg-white rounded-lg shadow-flat border border-slate-200 flex flex-col">
      <div className="w-full overflow-x-auto rounded-lg">
        <table className="w-full text-left border-collapse" id="memberFleetTable">
          <thead>
            <tr className="bg-slate-100/90 text-slate-800 text-[11px] uppercase tracking-wider border-b border-slate-200 font-extrabold select-none">
              <th className="py-3.5 px-4 font-extrabold text-slate-800 min-w-[220px]">
                Hội Viên &amp; UID
              </th>
              <th className="py-3.5 px-4 font-extrabold text-slate-800 min-w-[140px] whitespace-nowrap">
                Số Điện Thoại
              </th>
              <th className="py-3.5 px-4 font-extrabold text-slate-800 min-w-[130px] whitespace-nowrap">
                Hạng
              </th>
              <th className="py-3.5 px-4 font-extrabold text-slate-800 text-right pr-6 min-w-[150px] whitespace-nowrap">
                SỐ DƯ
              </th>
              <th className="py-3.5 px-4 font-extrabold text-slate-800 text-right pr-6 min-w-[120px] whitespace-nowrap">
                ĐIỂM TÍCH LŨY
              </th>
              <th className="py-3.5 px-4 font-extrabold text-slate-800 min-w-[180px] whitespace-nowrap">
                Trạm &amp; Trạng Thái Hoạt Động
              </th>
              <th className="py-3.5 px-4 font-extrabold text-slate-800 min-w-[160px] whitespace-nowrap">
                Trạng Thái Tài Khoản
              </th>
              <th className="py-3.5 px-4 font-extrabold text-slate-800 min-w-[170px] whitespace-nowrap">
                Lần Đăng Nhập Cuối
              </th>
              <th className="py-3.5 px-4 font-extrabold text-slate-800 text-right pr-6 min-w-[150px] whitespace-nowrap">
                Thao Tác
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-800">
            {members.map((m) => {
              const isLocked = m.status === 'LOCKED' || m.status === 'locked';

              return (
                <tr
                  key={m.id}
                  className={`hover:bg-slate-50/80 transition-colors group ${
                    isLocked ? 'bg-rose-50/30 hover:bg-rose-50/50' : ''
                  }`}
                >
                  {/* Member Name, Username & Merged UID */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-sky-100 border border-sky-200 flex items-center justify-center font-extrabold text-xs text-sky-900 shrink-0 shadow-2xs">
                        {m.name
                          ? m.name
                              .split(' ')
                              .map((n) => n[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()
                          : 'MB'}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span
                          className={`text-xs font-extrabold truncate ${isLocked ? 'text-slate-500 line-through' : 'text-slate-900'}`}
                          title={m.name}
                        >
                          {m.name}
                        </span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="tabular-nums text-[11px] text-slate-600 font-medium truncate">
                            @{m.username}
                          </span>
                          <span className="text-slate-300">•</span>
                          <span className="font-mono text-[10px] font-bold text-sky-800 bg-sky-50 border border-sky-200/80 px-1.5 py-0.2 rounded shrink-0">
                            {m.uid || `#MB-${String(m.id).padStart(3, '0')}`}
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Phone Number */}
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 tabular-nums text-xs">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span
                        className={
                          m.phone && m.phone !== 'Chưa cập nhật'
                            ? 'font-bold text-slate-800'
                            : 'text-slate-400 italic'
                        }
                      >
                        {m.phone || 'Chưa cập nhật'}
                      </span>
                    </div>
                  </td>

                  {/* Rank */}
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <TierBadge
                      rankName={m.rankName}
                      rankLevel={m.rankLevel}
                      rankId={m.rankId}
                      ranks={ranks}
                    />
                  </td>

                  {/* Balance (Right Aligned) */}
                  <td className="py-3.5 px-4 text-right pr-6 whitespace-nowrap">
                    <div className="flex flex-col items-end">
                      <span className="text-sm font-black tabular-nums tracking-tight text-slate-900">
                        {(m.realBalance || m.balance || 0).toLocaleString('vi-VN')}{' '}
                        <span className="text-[11px] font-bold text-slate-600">đ</span>
                      </span>
                      {m.bonusBalance > 0 && (
                        <span className="text-[10px] tabular-nums text-emerald-700 font-bold">
                          +{m.bonusBalance.toLocaleString('vi-VN')} đ thưởng
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Points (Right Aligned) */}
                  <td className="py-3.5 px-4 text-right pr-6 whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1 tabular-nums">
                      <span className="font-black text-amber-900 text-xs">
                        {(m.pts || 0).toLocaleString('vi-VN')}
                      </span>
                      <span className="text-[10px] text-amber-800 font-extrabold bg-amber-50 px-1 py-0.2 rounded border border-amber-200/80">
                        pts
                      </span>
                    </div>
                  </td>

                  {/* Station & Active Status */}
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          m.stationCode ? 'bg-sky-500 animate-pulse' : 'bg-slate-400'
                        }`}
                      ></span>
                      <span className="text-xs font-bold text-slate-800">
                        {m.station || 'Chưa vào máy'}
                      </span>
                    </div>
                  </td>

                  {/* Account Status Toggle Switch */}
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeStatus && onChangeStatus(m.id, isLocked ? 'ACTIVE' : 'LOCKED')
                        }
                        role="switch"
                        aria-checked={!isLocked}
                        className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-sky-500/20 ${
                          !isLocked ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                        title={
                          !isLocked
                            ? 'Hoạt động - Click để tạm khóa'
                            : 'Tạm khóa - Click để kích hoạt'
                        }
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                            !isLocked ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span
                        className={`text-[11px] font-bold select-none ${
                          !isLocked ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {!isLocked ? 'Hoạt động' : 'Tạm khóa'}
                      </span>
                    </div>
                  </td>

                  {/* Last Login */}
                  <td className="py-3.5 px-4 tabular-nums text-xs text-slate-600 whitespace-nowrap">
                    {m.lastLoginTime || 'Chưa đăng nhập'}
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 px-4 text-right pr-6 whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      {/* Xem Chi Tiết */}
                      <button
                        type="button"
                        onClick={() => onViewDetail && onViewDetail(m)}
                        className="w-8 h-8 rounded-lg text-slate-600 hover:text-sky-600 hover:bg-sky-50 flex items-center justify-center transition-colors cursor-pointer"
                        title="Xem chi tiết hồ sơ hội viên"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      {/* Chỉnh Sửa Thông Tin (Chỉ Họ tên, SĐT, Email) */}
                      <button
                        type="button"
                        onClick={() => onEditInfo && onEditInfo(m)}
                        className="w-8 h-8 rounded-lg text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 flex items-center justify-center transition-colors cursor-pointer"
                        title="Sửa thông tin hồ sơ (Họ tên, SĐT, Email)"
                      >
                        <Edit className="w-4 h-4" />
                      </button>

                      {/* Cấp lại mật khẩu tạm (chỉ áp dụng cho Hội viên) */}
                      {(m.role || 'MEMBER') === 'MEMBER' && onResetPassword && (
                        <button
                          type="button"
                          onClick={() => onResetPassword(m)}
                          aria-label="Cấp lại mật khẩu tạm"
                          className="w-8 h-8 rounded-lg text-slate-600 hover:text-amber-600 hover:bg-amber-50 flex items-center justify-center transition-colors cursor-pointer"
                          title="Cấp lại mật khẩu tạm"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
