import type {
  MajorCode,
  NotificationItem,
  PositionItem,
  PositionStatus,
} from '@shared/contracts/ojt-contract';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock3,
  Eye,
  FilePlus2,
  Search,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  formatDateTimeVi,
  formatDateVi,
  POSITION_STATUS_META,
  WORK_MODE_LABELS,
  type CompanySummary,
} from './admin-helpers';

type OverviewStatusFilter = 'ALL' | 'PENDING_APPROVAL' | 'OPEN' | 'FILLED' | 'EXPIRED' | 'REJECTED';

export interface AdminOverviewTabProps {
  positions: readonly PositionItem[];
  companySummaries: readonly CompanySummary[];
  notifications: readonly NotificationItem[];
  serverTime: string;
  busyPositionId: string | null;
  onApprovePosition: (position: PositionItem) => void;
  onRequestRejectPosition: (position: PositionItem) => void;
  onInspectPosition: (position: PositionItem) => void;
  onInspectCompany: (companyId: string) => void;
  onInspectApplicationsForPosition: (positionId: string) => void;
  onMarkNotificationRead: (id: string) => void;
  onGoToCompaniesTab: () => void;
}

export function AdminOverviewTab({
  positions,
  companySummaries,
  notifications,
  serverTime,
  busyPositionId,
  onApprovePosition,
  onRequestRejectPosition,
  onInspectPosition,
  onInspectCompany,
  onInspectApplicationsForPosition,
  onMarkNotificationRead,
  onGoToCompaniesTab,
}: AdminOverviewTabProps) {
  const [statusFilter, setStatusFilter] = useState<OverviewStatusFilter>('PENDING_APPROVAL');
  const [majorFilter, setMajorFilter] = useState<MajorCode | 'ALL'>('ALL');
  const [keyword, setKeyword] = useState('');

  const counts = useMemo(() => {
    const byStatus: Record<PositionStatus, number> = {
      DRAFT: 0,
      PENDING_APPROVAL: 0,
      REJECTED: 0,
      OPEN: 0,
      EXPIRED: 0,
      CLOSED: 0,
      FILLED: 0,
      CANCELLED: 0,
    };
    for (const pos of positions) {
      byStatus[pos.status] += 1;
    }
    return byStatus;
  }, [positions]);

  const filteredPositions = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return positions.filter((pos) => {
      if (statusFilter !== 'ALL' && pos.status !== statusFilter) return false;
      if (majorFilter !== 'ALL' && !pos.majors?.includes(majorFilter)) return false;
      if (q) {
        const hay = `${pos.title} ${pos.companyName} ${pos.location ?? ''} ${(pos.majors ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [positions, statusFilter, majorFilter, keyword]);

  const pendingPositions = useMemo(
    () => positions.filter((p) => p.status === 'PENDING_APPROVAL'),
    [positions],
  );
  const activeApprovedPositions = useMemo(
    () => positions.filter((p) => p.status === 'OPEN' || p.status === 'FILLED'),
    [positions],
  );

  const nowMs = Date.parse(serverTime);
  const recentNotifications = notifications.slice(0, 5);

  const filterChips: ReadonlyArray<{ id: OverviewStatusFilter; label: string; count: number }> = [
    { id: 'PENDING_APPROVAL', label: 'Chờ duyệt', count: counts.PENDING_APPROVAL },
    { id: 'OPEN', label: 'Đang mở', count: counts.OPEN },
    { id: 'FILLED', label: 'Đã đủ chỗ', count: counts.FILLED },
    { id: 'EXPIRED', label: 'Hết hạn', count: counts.EXPIRED },
    { id: 'REJECTED', label: 'Bị từ chối', count: counts.REJECTED },
    { id: 'ALL', label: 'Tất cả', count: positions.length },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 65% (8 cols on lg): Hàng chờ duyệt tin & Vị trí trong đợt */}
      <section
        aria-label="Hàng chờ duyệt tin tuyển và vị trí trong đợt"
        className="space-y-5 rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs lg:col-span-8 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#002941]">
              Hàng chờ duyệt tin tuyển &amp; Vị trí trong đợt
            </h2>
            <p className="mt-1 text-sm text-[#5B8797]">
              Duyệt bài đăng doanh nghiệp gửi lên (BR-POS-001/003/004) và theo dõi chỉ tiêu tiếp nhận.
            </p>
          </div>
          <span className="rounded-full border border-[#DCE7EC] bg-[#EEF5F7] px-3 py-1 text-xs font-semibold text-[#002941]">
            Tổng cộng {positions.length} vị trí
          </span>
        </div>

        {/* Status Chips */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc trạng thái tin tuyển">
          {filterChips.map((chip) => {
            const active = statusFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStatusFilter(chip.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#002941] text-white'
                    : 'border border-[#DCE7EC] bg-[#EEF5F7] text-[#334E5C] hover:bg-[#DCE7EC]/70'
                }`}
              >
                <span>{chip.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                    chip.id === 'PENDING_APPROVAL' && chip.count > 0
                      ? 'bg-[#FD6E6E] text-white'
                      : active
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-[#002941]'
                  }`}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Major filter */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="relative block sm:col-span-2">
            <span className="sr-only">Tìm vị trí hoặc doanh nghiệp</span>
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#5B8797]"
            />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm kiếm tên vị trí, doanh nghiệp, địa điểm..."
              className="w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] py-2 pr-3 pl-9 text-sm text-[#002941]"
            />
          </label>
          <select
            aria-label="Lọc theo chuyên ngành"
            value={majorFilter}
            onChange={(e) => setMajorFilter(e.target.value as MajorCode | 'ALL')}
            className="rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2 text-sm font-medium text-[#002941]"
          >
            <option value="ALL">Tất cả chuyên ngành</option>
            <option value="KTPM">KTPM — Kỹ thuật phần mềm</option>
            <option value="ATTT">ATTT — An toàn thông tin</option>
            <option value="AI">AI — Trí tuệ nhân tạo</option>
          </select>
        </div>

        {/* Filtered Position Cards (especially highlighted PENDING_APPROVAL cards) */}
        <div className="space-y-3">
          {filteredPositions.length === 0 ? (
            <div
              role="status"
              className="rounded-xl border border-dashed border-[#DCE7EC] bg-[#F4F8FA] p-6 text-center text-sm text-[#5B8797]"
            >
              {statusFilter === 'PENDING_APPROVAL' && pendingPositions.length === 0
                ? 'Hiện không có tin tuyển dụng nào đang chờ Nhà trường duyệt.'
                : 'Không tìm thấy vị trí phù hợp với bộ lọc hiện tại.'}
            </div>
          ) : (
            filteredPositions.map((pos) => {
              const statusMeta = POSITION_STATUS_META[pos.status];
              const isPending = pos.status === 'PENDING_APPROVAL';
              const isExpiredDeadline =
                pos.deadlineAt !== undefined && Date.parse(pos.deadlineAt) <= nowMs;
              const isBusy = busyPositionId === pos.id;

              return (
                <article
                  key={pos.id}
                  data-testid={`admin-position-card-${pos.id}`}
                  className={`rounded-xl border p-4 transition ${
                    isPending
                      ? 'border-amber-200 border-l-4 border-l-amber-500 bg-amber-50/35'
                      : 'border-[#DCE7EC] bg-white hover:border-[#5B8797]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="text-xs font-medium text-[#5B8797]">{pos.id}</span>
                        {isPending && isExpiredDeadline && (
                          <span className="rounded-full border border-[#FD6E6E]/40 bg-[#FFF4F3] px-2 py-0.5 text-xs font-semibold text-[#9F2C2C]">
                            Hạn nộp đã qua — chỉ có thể từ chối
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[#002941]">{pos.title}</h3>
                      <p className="text-xs font-semibold text-[#5B8797]">
                        {pos.companyName} · Ngành {(pos.majors ?? []).join(', ') || 'Chưa rõ'} ·{' '}
                        {pos.workMode ? WORK_MODE_LABELS[pos.workMode] : '—'} ·{' '}
                        {pos.location ?? 'Chưa rõ'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2 text-right">
                      <p className="text-[11px] font-semibold text-[#5B8797]">Chỉ tiêu</p>
                      <p className="text-sm font-bold text-[#002941] tabular-nums">
                        {pos.activePlacementsCount}/{pos.quota ?? '—'} chỗ
                      </p>
                      {pos.deadlineAt && (
                        <p className="mt-0.5 text-[11px] text-[#5B8797] tabular-nums">
                          Hạn: {formatDateVi(pos.deadlineAt)}
                        </p>
                      )}
                    </div>
                  </div>

                  {pos.description && (
                    <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-[#334E5C]">
                      {pos.description}
                    </p>
                  )}

                  {pos.rejectionReason && pos.status === 'REJECTED' && (
                    <p className="mt-2 rounded-lg border border-[#FD6E6E]/40 bg-[#FFF4F3] px-3 py-2 text-xs text-[#9F2C2C]">
                      <strong>Lý do từ chối:</strong> {pos.rejectionReason}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[#DCE7EC]/70 pt-3">
                    <button
                      type="button"
                      onClick={() => onInspectPosition(pos)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE7EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#334E5C] hover:bg-[#EEF5F7]"
                    >
                      <Eye size={14} aria-hidden="true" />
                      Xem chi tiết JD
                    </button>
                    {!isPending && (
                      <button
                        type="button"
                        onClick={() => onInspectApplicationsForPosition(pos.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#002941]/25 bg-[#EEF5F7] px-3 py-1.5 text-xs font-semibold text-[#002941] hover:bg-[#B6DFED]/45"
                      >
                        Xem danh sách nộp
                        <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    )}
                    {isPending && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onRequestRejectPosition(pos)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#FD6E6E] bg-[#FFF4F3] px-3.5 py-1.5 text-xs font-semibold text-[#9F2C2C] hover:bg-[#FEE2E2]"
                        >
                          <XCircle size={14} aria-hidden="true" />
                          Từ chối kèm lý do
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || isExpiredDeadline}
                          onClick={() => onApprovePosition(pos)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#002941] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#003b5c] disabled:opacity-50"
                        >
                          <Check size={14} aria-hidden="true" />
                          {isBusy ? 'Đang duyệt…' : 'Duyệt tin'}
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Summary table of approved active positions when currently viewing PENDING_APPROVAL */}
        {statusFilter === 'PENDING_APPROVAL' && activeApprovedPositions.length > 0 && (
          <div className="space-y-2.5 border-t border-[#DCE7EC] pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#5B8797]">
                Vị trí đã phê duyệt đang hoạt động ({activeApprovedPositions.length})
              </h3>
              <button
                type="button"
                onClick={() => setStatusFilter('OPEN')}
                className="text-xs font-semibold text-[#002941] hover:underline"
              >
                Xem tất cả →
              </button>
            </div>
            <div className="divide-y divide-[#DCE7EC] rounded-xl border border-[#DCE7EC] bg-[#F4F8FA]/60">
              {activeApprovedPositions.map((pos) => {
                const badge = POSITION_STATUS_META[pos.status];
                return (
                  <div
                    key={pos.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-[#002941]">{pos.title}</p>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.badgeClass}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#5B8797]">
                        {pos.companyName} · Ngành {(pos.majors ?? []).join(', ')} ·{' '}
                        {pos.location ?? '—'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-[#002941] tabular-nums">
                        {pos.activePlacementsCount}/{pos.quota ?? 0} chỗ
                      </span>
                      <button
                        type="button"
                        onClick={() => onInspectApplicationsForPosition(pos.id)}
                        className="rounded-lg border border-[#DCE7EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#002941] hover:bg-[#EEF5F7]"
                      >
                        Xem đơn
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Right 35% (4 cols on lg): Thông báo từ Doanh nghiệp + Doanh nghiệp đối tác */}
      <aside className="space-y-5 lg:col-span-4">
        {/* Notifications from Companies / System */}
        <section
          aria-label="Thông báo từ doanh nghiệp và hệ thống"
          className="rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#002941]">Thông báo tiếp nhận (Admin)</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF5F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#002941]">
              <Clock3 size={12} aria-hidden="true" />
              {notifications.filter((n) => !n.isRead).length} chưa đọc
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {recentNotifications.length === 0 ? (
              <p className="rounded-lg bg-[#F4F8FA] p-4 text-center text-xs text-[#5B8797]">
                Chưa có thông báo mới dành cho Nhà trường.
              </p>
            ) : (
              recentNotifications.map((item) => {
                const isAlert =
                  item.entityType === 'PLACEMENT' && item.title.toLowerCase().includes('hủy');
                return (
                  <div
                    key={item.id}
                    className={`rounded-lg border p-3 text-xs ${
                      isAlert
                        ? 'border-[#FD6E6E]/45 bg-[#FFF4F3]'
                        : item.isRead
                          ? 'border-[#DCE7EC] bg-[#F4F8FA]'
                          : 'border-[#B6DFED] bg-[#EEF5F7]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        {isAlert ? (
                          <AlertCircle
                            size={15}
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 text-[#9F2C2C]"
                          />
                        ) : item.entityType === 'POSITION' ? (
                          <FilePlus2
                            size={15}
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 text-[#002941]"
                          />
                        ) : (
                          <CheckCircle2
                            size={15}
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 text-emerald-700"
                          />
                        )}
                        <div>
                          <p className="font-bold text-[#002941]">{item.title}</p>
                          <p className="mt-0.5 leading-relaxed text-[#334E5C]">{item.message}</p>
                          <p className="mt-1 text-[11px] text-[#5B8797] tabular-nums">
                            {formatDateTimeVi(item.createdAt)}
                          </p>
                        </div>
                      </div>
                      {!item.isRead && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationRead(item.id)}
                          aria-label={`Đánh dấu đã đọc ${item.title}`}
                          className="shrink-0 rounded-md border border-[#DCE7EC] bg-white p-1 text-[#002941] hover:bg-[#B6DFED]/40"
                        >
                          <Check size={13} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Partner Companies Capacity */}
        <section
          aria-label="Doanh nghiệp đối tác và chỉ tiêu"
          className="rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#002941]">
              Doanh nghiệp đối tác ({companySummaries.length})
            </h2>
            <button
              type="button"
              onClick={onGoToCompaniesTab}
              className="text-xs font-semibold text-[#002941] hover:underline"
            >
              Quản lý →
            </button>
          </div>
          <p className="mt-1 text-xs text-[#5B8797]">
            Tỷ lệ tiếp nhận sinh viên theo đơn vị trong đợt hiện tại.
          </p>

          <div className="mt-4 space-y-3">
            {companySummaries.map((company) => {
              const pct =
                company.totalQuota > 0
                  ? Math.min(100, Math.round((company.totalConfirmed / company.totalQuota) * 100))
                  : 0;
              return (
                <button
                  key={company.profile.id}
                  type="button"
                  onClick={() => onInspectCompany(company.profile.id)}
                  className="w-full rounded-xl border border-[#DCE7EC] bg-[#F4F8FA] p-3.5 text-left transition hover:border-[#002941]/40 hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#002941] text-[11px] font-bold text-[#B6DFED]">
                        {company.profile.shortName}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-[#002941]">{company.profile.name}</p>
                        <p className="text-[11px] text-[#5B8797]">
                          <Building2 size={11} className="mr-1 inline" aria-hidden="true" />
                          {company.positions.length} vị trí · {company.pendingApprovalCount} chờ duyệt
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#002941] tabular-nums">{pct}%</span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#DCE7EC]">
                    <div
                      className="h-full rounded-full bg-[#002941]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#5B8797] tabular-nums">
                    <span>Đã nhận: {company.totalConfirmed} SV</span>
                    <span>Tổng quota: {company.totalQuota} chỗ</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </aside>
    </div>
  );
}
