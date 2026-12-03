import type {
  ApplicationPriority,
  ApplicationStatus,
  InvitationItem,
  PlacementItem,
  PositionItem,
  StudentPeriodStatus,
  StudentProfile,
  StudentStatusSummary,
} from '@shared/contracts/ojt-contract';
import { Eye, FileText, Search, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AnyApplicationRecord, AnyInterviewRecord } from '../cards/ApplicationStatusCards';
import {
  APPLICATION_STATUS_META,
  END_REASON_LABELS,
  formatDateTimeVi,
  INTERVIEW_RESULT_LABELS,
  INTERVIEW_STATUS_LABELS,
  INVITATION_STATUS_LABELS,
  type CompanySummary,
} from './admin-helpers';
import { Pagination, usePagination } from '../shared/Pagination';

export interface AdminApplicationsTabProps {
  applications: readonly AnyApplicationRecord[];
  interviews: readonly AnyInterviewRecord[];
  invitations: readonly InvitationItem[];
  placements: readonly PlacementItem[];
  positions: readonly PositionItem[];
  students: readonly StudentStatusSummary[];
  companySummaries: readonly CompanySummary[];
  initialCompanyId?: string;
  initialPositionId?: string;
  initialStudentId?: string;
  onInspectStudentCv: (student: StudentProfile, status: StudentPeriodStatus) => void;
  onAllocateStudent: (studentId: string) => void;
}

export function AdminApplicationsTab({
  applications,
  interviews,
  invitations,
  placements,
  positions,
  students,
  companySummaries,
  initialCompanyId = 'ALL',
  initialPositionId = 'ALL',
  initialStudentId = '',
  onInspectStudentCv,
  onAllocateStudent,
}: AdminApplicationsTabProps) {
  const [companyFilter, setCompanyFilter] = useState<string>(initialCompanyId);
  const [positionFilter, setPositionFilter] = useState<string>(initialPositionId);
  const [priorityFilter, setPriorityFilter] = useState<ApplicationPriority | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | 'ALL'>('ALL');
  const [search, setSearch] = useState<string>(initialStudentId);

  const positionById = useMemo(
    () => new Map(positions.map((p) => [p.id, p])),
    [positions],
  );
  const studentSummaryById = useMemo(
    () => new Map(students.map((s) => [s.student.id, s])),
    [students],
  );
  const interviewByAppId = useMemo(
    () => new Map(interviews.map((i) => [i.applicationId, i])),
    [interviews],
  );
  const invitationByAppId = useMemo(
    () => new Map(invitations.map((i) => [i.applicationId, i])),
    [invitations],
  );

  const positionOptions = useMemo(() => {
    if (companyFilter === 'ALL') return positions;
    return positions.filter((p) => p.companyId === companyFilter);
  }, [positions, companyFilter]);

  const filteredApplications = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...applications]
      .filter((app) => {
        if (companyFilter !== 'ALL' && app.companyId !== companyFilter) return false;
        if (positionFilter !== 'ALL' && app.positionId !== positionFilter) return false;
        if (
          priorityFilter !== 'ALL' &&
          (!('priority' in app) || app.priority !== priorityFilter)
        ) {
          return false;
        }
        if (statusFilter !== 'ALL' && app.status !== statusFilter) return false;
        if (q) {
          const pos = positionById.get(app.positionId);
          const hay = `${app.studentId} ${app.snapshot.studentCode} ${app.snapshot.fullName} ${pos?.title ?? ''} ${pos?.companyName ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          Date.parse(b.activatedAt ?? b.submittedAt) -
          Date.parse(a.activatedAt ?? a.submittedAt),
      );
  }, [
    applications,
    companyFilter,
    positionFilter,
    priorityFilter,
    statusFilter,
    search,
    positionById,
  ]);
  const paged = usePagination(
    filteredApplications,
    `${companyFilter}|${positionFilter}|${priorityFilter}|${statusFilter}|${search}`,
  );

  const activePlacements = useMemo(
    () => placements.filter((p) => p.status === 'ACTIVE'),
    [placements],
  );

  const handleResetFilters = () => {
    setCompanyFilter('ALL');
    setPositionFilter('ALL');
    setPriorityFilter('ALL');
    setStatusFilter('ALL');
    setSearch('');
  };

  return (
    <section
      aria-label="Danh sách nguyện vọng theo Doanh nghiệp và Vị trí"
      className="space-y-5 rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-[#002941]">
              Danh sách Nguyện vọng (NV1 &amp; NV2) theo Doanh nghiệp + Vị trí
            </h2>
            <span className="rounded-full border border-[#DCE7EC] bg-[#EEF5F7] px-2.5 py-0.5 text-xs font-semibold text-[#002941]">
              {applications.length} hồ sơ trong đợt
            </span>
          </div>
          <p className="mt-1 text-sm text-[#5B8797]">
            Admin xem toàn bộ tiến độ NV1/NV2 (kể cả NV2 đang chờ kích hoạt), lịch phỏng vấn và lời mời.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#002941] px-2.5 py-1 font-bold text-white">
            NV1 Ưu tiên 1
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B6DFED] bg-[#EEF5F7] px-2.5 py-1 font-bold text-[#002941]">
            NV2 Dự phòng
          </span>
        </div>
      </div>

      {/* Multi-criteria Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#DCE7EC] bg-[#F4F8FA] p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="space-y-1 text-xs">
          <span className="font-bold uppercase tracking-wide text-[#5B8797]">Doanh nghiệp</span>
          <select
            aria-label="Lọc nguyện vọng theo doanh nghiệp"
            value={companyFilter}
            onChange={(e) => {
              setCompanyFilter(e.target.value);
              setPositionFilter('ALL');
            }}
            className="w-full rounded-lg border border-[#DCE7EC] bg-white px-2.5 py-2 text-xs font-semibold text-[#002941]"
          >
            <option value="ALL">Tất cả doanh nghiệp ({companySummaries.length})</option>
            {companySummaries.map(({ profile }) => (
              <option key={profile.id} value={profile.id}>
                {profile.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-bold uppercase tracking-wide text-[#5B8797]">Vị trí thực tập</span>
          <select
            aria-label="Lọc nguyện vọng theo vị trí"
            value={positionFilter}
            onChange={(e) => setPositionFilter(e.target.value)}
            className="w-full rounded-lg border border-[#DCE7EC] bg-white px-2.5 py-2 text-xs font-semibold text-[#002941]"
          >
            <option value="ALL">Tất cả vị trí ({positionOptions.length})</option>
            {positionOptions.map((pos) => (
              <option key={pos.id} value={pos.id}>
                {pos.title}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-bold uppercase tracking-wide text-[#5B8797]">Nguyện vọng</span>
          <select
            aria-label="Lọc theo NV1 hoặc NV2"
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as ApplicationPriority | 'ALL')
            }
            className="w-full rounded-lg border border-[#DCE7EC] bg-white px-2.5 py-2 text-xs font-semibold text-[#002941]"
          >
            <option value="ALL">Tất cả (NV1 &amp; NV2)</option>
            <option value="NV1">Chỉ NV1</option>
            <option value="NV2">Chỉ NV2</option>
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-bold uppercase tracking-wide text-[#5B8797]">Trạng thái đơn</span>
          <select
            aria-label="Lọc theo trạng thái đơn"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as ApplicationStatus | 'ALL')
            }
            className="w-full rounded-lg border border-[#DCE7EC] bg-white px-2.5 py-2 text-xs font-semibold text-[#002941]"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="WAITING">Chờ kích hoạt (NV2)</option>
            <option value="SUBMITTED">Đã nộp</option>
            <option value="INTERVIEWING">Đang phỏng vấn</option>
            <option value="PASSED">Đạt phỏng vấn</option>
            <option value="OFFERED">Đã gửi lời mời</option>
            <option value="ACCEPTED">Đã nhận vị trí</option>
            <option value="REJECTED">Bị từ chối</option>
            <option value="UNSUCCESSFUL">Không thành công</option>
            <option value="VOIDED">Đã hủy (NV2)</option>
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-bold uppercase tracking-wide text-[#5B8797]">Tìm sinh viên</span>
          <div className="relative">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[#5B8797]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="MSSV, tên SV..."
              className="w-full rounded-lg border border-[#DCE7EC] bg-white py-2 pr-2.5 pl-8 text-xs text-[#002941]"
            />
          </div>
        </label>
      </div>

      {/* Confirmed placements strip */}
      {activePlacements.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 text-xs text-emerald-900">
          <p>
            <strong>Đã chốt vị trí ({activePlacements.length} SV):</strong>{' '}
            {activePlacements
              .map((plc) => {
                const sv = studentSummaryById.get(plc.studentId)?.student;
                const pos = positionById.get(plc.positionId);
                const src = plc.source === 'SCHOOL_ALLOCATION' ? 'Trường phân bổ' : 'Lời mời';
                return `${sv?.fullName ?? plc.studentId} (${sv?.studentCode ?? ''}) → ${pos?.companyName ?? plc.companyId} · ${pos?.title ?? plc.positionId} [${src}]`;
              })
              .join(' | ')}
          </p>
        </div>
      )}

      {/* Applications Table */}
      <div className="overflow-x-auto rounded-xl border border-[#DCE7EC]">
        <table className="w-full min-w-[820px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#DCE7EC] bg-[#F4F8FA] text-[11px] font-bold uppercase tracking-wide text-[#5B8797]">
              <th className="px-3 py-3">NV</th>
              <th className="px-3 py-3">Sinh viên / Ngành</th>
              <th className="px-3 py-3">Doanh nghiệp &amp; Vị trí</th>
              <th className="px-3 py-3">Trạng thái đơn</th>
              <th className="px-3 py-3">Phỏng vấn &amp; Lời mời</th>
              <th className="px-3 py-3">File CV</th>
              <th className="px-3 py-3 text-right">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCE7EC]">
            {filteredApplications.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-[#5B8797]">
                  <span>Không có nguyện vọng nào khớp bộ lọc. </span>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="font-bold text-[#002941] underline"
                  >
                    Đặt lại bộ lọc
                  </button>
                </td>
              </tr>
            ) : (
              paged.pageItems.map((app) => {
                const pos = positionById.get(app.positionId);
                const interview = interviewByAppId.get(app.id);
                const invitation = invitationByAppId.get(app.id);
                const statusMeta = APPLICATION_STATUS_META[app.status];
                const studentSummary = studentSummaryById.get(app.studentId);
                const priority = 'priority' in app ? app.priority : undefined;

                return (
                  <tr key={app.id} className="hover:bg-[#F4F8FA]/65">
                    <td className="px-3 py-3.5 align-top">
                      {priority ? (
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-xs font-bold ${
                            priority === 'NV1'
                              ? 'bg-[#002941] text-white'
                              : 'border border-[#B6DFED] bg-[#EEF5F7] text-[#002941]'
                          }`}
                        >
                          {priority}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3 py-3.5 align-top">
                      <p className="font-bold text-[#002941]">{app.snapshot.fullName}</p>
                      <p className="mt-0.5 text-xs text-[#5B8797]">
                        {app.snapshot.studentCode} · {app.snapshot.major}
                        {app.snapshot.gpa !== undefined
                          ? ` · GPA ${app.snapshot.gpa.toFixed(2)}`
                          : ''}
                      </p>
                    </td>
                    <td className="px-3 py-3.5 align-top">
                      <p className="font-semibold text-[#002941]">{pos?.title ?? app.positionId}</p>
                      <p className="mt-0.5 text-xs text-[#5B8797]">
                        {pos?.companyName ?? app.companyId}
                        {pos?.location ? ` · ${pos.location}` : ''}
                      </p>
                    </td>
                    <td className="px-3 py-3.5 align-top">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                      {app.companyDecisionReason && (
                        <p className="mt-1 max-w-[210px] text-[11px] text-[#9F2C2C]">
                          {app.companyDecisionReason}
                        </p>
                      )}
                      {app.endReason && (
                        <p className="mt-1 text-[11px] text-[#5B8797]">
                          {END_REASON_LABELS[app.endReason]}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3.5 align-top text-xs text-[#334E5C]">
                      {interview ? (
                        <div>
                          <p className="font-semibold text-[#002941]">
                            PV: {INTERVIEW_STATUS_LABELS[interview.status]}
                            {interview.result
                              ? ` · ${INTERVIEW_RESULT_LABELS[interview.result]}`
                              : ''}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#5B8797] tabular-nums">
                            {formatDateTimeVi(interview.startAt)}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[#5B8797]">Chưa lên lịch PV</span>
                      )}
                      {invitation && (
                        <p className="mt-1 text-[11px] text-[#002941]">
                          <strong>Lời mời:</strong> {INVITATION_STATUS_LABELS[invitation.status]} · Hạn{' '}
                          {formatDateTimeVi(invitation.expiresAt)}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3.5 align-top">
                      <button
                        type="button"
                        onClick={() => {
                          if (studentSummary) {
                            onInspectStudentCv(studentSummary.student, studentSummary.periodStatus);
                          }
                        }}
                        disabled={!studentSummary}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-2.5 py-1.5 text-xs font-medium text-[#002941] hover:bg-white"
                      >
                        <FileText size={13} aria-hidden="true" className="text-[#9F2C2C]" />
                        <span className="max-w-[120px] truncate">{app.snapshot.cvFileName}</span>
                        <Eye size={12} aria-hidden="true" className="text-[#5B8797]" />
                      </button>
                    </td>
                    <td className="px-3 py-3.5 text-right align-top">
                      {studentSummary?.periodStatus === 'AWAITING_SCHOOL' ? (
                        <button
                          type="button"
                          onClick={() => onAllocateStudent(app.studentId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#002941] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#003b5c]"
                        >
                          <UserPlus size={12} aria-hidden="true" />
                          Phân bổ ngay
                        </button>
                      ) : (
                        <span className="text-xs text-[#5B8797]">Theo dõi</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <div className="px-4 pb-3">
          <Pagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onChange={paged.setPage}
            label="đơn"
          />
      </div>
    </section>
  );
}
