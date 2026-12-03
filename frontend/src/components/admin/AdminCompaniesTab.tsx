import type { PositionItem, PositionStatus } from '@shared/contracts/ojt-contract';
import { Building2, Check, Eye, Mail, MapPin, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  formatDateVi,
  POSITION_STATUS_META,
  WORK_MODE_LABELS,
  type CompanySummary,
} from './admin-helpers';

export interface AdminCompaniesTabProps {
  companySummaries: readonly CompanySummary[];
  positions: readonly PositionItem[];
  serverTime: string;
  initialCompanyId?: string;
  busyPositionId: string | null;
  onInspectPosition: (position: PositionItem) => void;
  onApprovePosition: (position: PositionItem) => void;
  onRequestRejectPosition: (position: PositionItem) => void;
  onInspectApplicationsForCompany: (companyId: string) => void;
  onInspectApplicationsForPosition: (positionId: string) => void;
}

export function AdminCompaniesTab({
  companySummaries,
  positions,
  serverTime,
  initialCompanyId = 'ALL',
  busyPositionId,
  onInspectPosition,
  onApprovePosition,
  onRequestRejectPosition,
  onInspectApplicationsForCompany,
  onInspectApplicationsForPosition,
}: AdminCompaniesTabProps) {
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(initialCompanyId);
  const [statusFilter, setStatusFilter] = useState<PositionStatus | 'ALL'>('ALL');
  const nowMs = Date.parse(serverTime);

  const visiblePositions = useMemo(
    () =>
      positions.filter((pos) => {
        if (selectedCompanyId !== 'ALL' && pos.companyId !== selectedCompanyId) return false;
        if (statusFilter !== 'ALL' && pos.status !== statusFilter) return false;
        return true;
      }),
    [positions, selectedCompanyId, statusFilter],
  );

  return (
    <div className="space-y-6">
      {/* Partner Companies Cards */}
      <section aria-label="Danh sách Doanh nghiệp tiếp nhận OJT" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#002941]">
              Danh sách Doanh nghiệp tiếp nhận ({companySummaries.length})
            </h2>
            <p className="mt-0.5 text-sm text-[#5B8797]">
              Theo dõi hồ sơ đối tác, tổng chỉ tiêu tiếp nhận và tin tuyển dụng theo từng doanh nghiệp.
            </p>
          </div>
          {selectedCompanyId !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedCompanyId('ALL')}
              className="rounded-lg border border-[#DCE7EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#002941] hover:bg-[#EEF5F7]"
            >
              Hiển thị tất cả doanh nghiệp
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {companySummaries.map((company) => {
            const isSelected = selectedCompanyId === company.profile.id;
            const pct =
              company.totalQuota > 0
                ? Math.min(100, Math.round((company.totalConfirmed / company.totalQuota) * 100))
                : 0;
            return (
              <article
                key={company.profile.id}
                className={`ojt-card-lift flex flex-col justify-between rounded-xl border bg-white p-5 shadow-xs ${
                  isSelected ? 'border-[#002941] ring-1 ring-[#002941]' : 'border-[#DCE7EC]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#002941] text-xs font-bold text-[#B6DFED]">
                        {company.profile.shortName}
                      </span>
                      <div>
                        <h3 className="font-bold text-[#002941]">{company.profile.name}</h3>
                        <p className="text-xs text-[#5B8797]">{company.profile.industry}</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-[#334E5C]">
                    <p className="flex items-start gap-1.5">
                      <MapPin size={13} aria-hidden="true" className="mt-0.5 shrink-0 text-[#5B8797]" />
                      <span>{company.profile.address}</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Mail size={13} aria-hidden="true" className="shrink-0 text-[#5B8797]" />
                      <span>{company.profile.contactEmail}</span>
                    </p>
                  </div>

                  <div className="mt-4 rounded-lg bg-[#F4F8FA] p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-[#002941] tabular-nums">
                      <span>Tiếp nhận: {company.totalConfirmed}/{company.totalQuota} chỗ</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#DCE7EC]">
                      <div className="h-full rounded-full bg-[#002941]" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="mt-2 text-[11px] text-[#5B8797]">
                      {company.openCount} tin đang mở · {company.pendingApprovalCount} chờ duyệt · Còn {company.remainingSlots} chỗ
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#DCE7EC] pt-3 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCompanyId(isSelected ? 'ALL' : company.profile.id)
                    }
                    className={`flex-1 rounded-lg px-3 py-1.5 font-semibold ${
                      isSelected
                        ? 'bg-[#002941] text-white'
                        : 'border border-[#DCE7EC] bg-[#EEF5F7] text-[#002941] hover:bg-[#B6DFED]/45'
                    }`}
                  >
                    {isSelected ? 'Đang lọc vị trí' : 'Lọc vị trí DN'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onInspectApplicationsForCompany(company.profile.id)}
                    className="rounded-lg border border-[#002941]/25 bg-white px-3 py-1.5 font-semibold text-[#002941] hover:bg-[#EEF5F7]"
                  >
                    Xem nguyện vọng
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Positions List scoped by selected company & status */}
      <section
        aria-label="Danh sách vị trí tuyển dụng theo doanh nghiệp"
        className="space-y-4 rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Building2 size={18} aria-hidden="true" className="text-[#002941]" />
            <h2 className="text-base font-bold text-[#002941]">
              Danh sách Vị trí tuyển dụng ({visiblePositions.length})
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Chọn doanh nghiệp"
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              className="rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-1.5 text-xs font-semibold text-[#002941]"
            >
              <option value="ALL">Tất cả doanh nghiệp</option>
              {companySummaries.map(({ profile }) => (
                <option key={profile.id} value={profile.id}>
                  {profile.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc trạng thái vị trí"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as PositionStatus | 'ALL')}
              className="rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-1.5 text-xs font-semibold text-[#002941]"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="PENDING_APPROVAL">Chờ duyệt</option>
              <option value="OPEN">Đang mở</option>
              <option value="FILLED">Đã đủ chỗ</option>
              <option value="EXPIRED">Hết hạn nộp</option>
              <option value="CLOSED">Đã đóng sớm</option>
              <option value="REJECTED">Bị từ chối</option>
              <option value="CANCELLED">Đã hủy</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visiblePositions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCE7EC] bg-[#F4F8FA] p-6 text-center text-sm text-[#5B8797] md:col-span-2">
              Không có vị trí nào phù hợp điều kiện lọc.
            </div>
          ) : (
            visiblePositions.map((pos) => {
              const statusMeta = POSITION_STATUS_META[pos.status];
              const isPending = pos.status === 'PENDING_APPROVAL';
              const isExpiredDeadline =
                pos.deadlineAt !== undefined && Date.parse(pos.deadlineAt) <= nowMs;
              const isBusy = busyPositionId === pos.id;

              return (
                <article
                  key={pos.id}
                  className="flex flex-col justify-between rounded-xl border border-[#DCE7EC] bg-[#F4F8FA]/55 p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#5B8797]">{pos.companyName}</p>
                        <h3 className="mt-0.5 text-sm font-bold text-[#002941]">{pos.title}</h3>
                      </div>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-[#334E5C]">
                      Ngành: {(pos.majors ?? []).join(', ') || '—'} ·{' '}
                      {pos.workMode ? WORK_MODE_LABELS[pos.workMode] : '—'} ·{' '}
                      {pos.location ?? '—'}
                    </p>
                    <p className="mt-1 text-xs text-[#5B8797] tabular-nums">
                      Đã nhận: {pos.activePlacementsCount}/{pos.quota ?? '—'} chỗ
                      {pos.deadlineAt ? ` · Hạn nộp: ${formatDateVi(pos.deadlineAt)}` : ''}
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-[#DCE7EC] pt-3">
                    <button
                      type="button"
                      onClick={() => onInspectPosition(pos)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE7EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334E5C] hover:bg-[#EEF5F7]"
                    >
                      <Eye size={13} aria-hidden="true" />
                      Chi tiết JD
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectApplicationsForPosition(pos.id)}
                      className="rounded-lg border border-[#002941]/25 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#002941] hover:bg-[#EEF5F7]"
                    >
                      Xem đơn
                    </button>
                    {isPending && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onRequestRejectPosition(pos)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#FD6E6E] bg-[#FFF4F3] px-2.5 py-1.5 text-xs font-semibold text-[#9F2C2C]"
                        >
                          <XCircle size={13} aria-hidden="true" />
                          Từ chối
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || isExpiredDeadline}
                          onClick={() => onApprovePosition(pos)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#002941] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          <Check size={13} aria-hidden="true" />
                          Duyệt
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
