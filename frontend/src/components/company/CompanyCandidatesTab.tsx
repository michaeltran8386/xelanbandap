import type {
  ApplicationStatus,
  InvitationItem,
  PlacementItem,
  PositionItem,
} from '@shared/contracts/ojt-contract';
import {
  Award,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Eye,
  FileText,
  MailCheck,
  Search,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { isUploadedCvUrl, ojtApiClient } from '../../api/ojt-client';
import type {
  AnyApplicationRecord,
  AnyInterviewRecord,
  StatusCardWorkflowTrigger,
} from '../cards/ApplicationStatusCards';
import {
  APPLICATION_STATUS_META,
  formatDateTimeVi,
  INTERVIEW_RESULT_LABELS,
  INTERVIEW_STATUS_LABELS,
  INVITATION_STATUS_LABELS,
} from '../shared/ojt-ui-helpers';
import { CvOpenButton } from '../shared/CvOpenButton';
import { Pagination, usePagination } from '../shared/Pagination';

/** Skills compare case-insensitively (React = react = REACT), extra spaces ignored. */
function normalizeSkill(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
}

export interface CompanyCandidatesTabProps {
  serverTime: string;
  positions: ReadonlyArray<PositionItem>;
  applications: ReadonlyArray<AnyApplicationRecord>;
  interviews: ReadonlyArray<AnyInterviewRecord>;
  invitations: ReadonlyArray<InvitationItem>;
  placements: ReadonlyArray<PlacementItem>;
  selectedPositionId: string;
  onSelectPositionId: (id: string) => void;
  onInspectCandidateCv: (app: AnyApplicationRecord) => void;
  onTriggerAction: (trigger: StatusCardWorkflowTrigger) => void;
  onRefresh: () => Promise<void>;
}

type CandidateStatusFilter = 'ALL' | ApplicationStatus;

export function CompanyCandidatesTab({
  serverTime,
  positions,
  applications,
  interviews,
  invitations,
  placements,
  selectedPositionId,
  onSelectPositionId,
  onInspectCandidateCv,
  onTriggerAction,
  onRefresh,
}: CompanyCandidatesTabProps) {
  const [statusFilter, setStatusFilter] = useState<CandidateStatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [skillFilter, setSkillFilter] = useState<string[]>([]);
  const [skillDraft, setSkillDraft] = useState('');
  const [sortOrder, setSortOrder] = useState<'NEWEST' | 'OLDEST'>('NEWEST');
  const [selectedAppId, setSelectedAppId] = useState<string>('');
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteFeedback, setNoteFeedback] = useState<string | null>(null);

  const nowMs = Date.parse(serverTime);
  const positionById = useMemo(
    () => new Map(positions.map((p) => [p.id, p])),
    [positions],
  );

  const interviewByAppId = useMemo(() => {
    const map = new Map<string, AnyInterviewRecord>();
    for (const iv of interviews) {
      if (!map.has(iv.applicationId) || iv.status !== 'CANCELLED') {
        map.set(iv.applicationId, iv);
      }
    }
    return map;
  }, [interviews]);

  const invitationByAppId = useMemo(() => {
    const map = new Map<string, InvitationItem>();
    for (const inv of invitations) {
      map.set(inv.applicationId, inv);
    }
    return map;
  }, [invitations]);

  // BR-APP-010 & A-15: Company NEVER sees WAITING NV2 or priority (NV1/NV2)
  const positionScopedApps = useMemo(
    () =>
      applications
        .filter(
          (app) =>
            app.status !== 'WAITING' &&
            (!selectedPositionId || app.positionId === selectedPositionId),
        )
        ,
    [applications, selectedPositionId],
  );

  // Every skill seen among these candidates, case-insensitively de-duplicated, most common first.
  const skillOptions = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const app of positionScopedApps) {
      for (const raw of app.snapshot.skills) {
        const key = normalizeSkill(raw);
        if (!key) continue;
        const entry = counts.get(key);
        if (entry) entry.count += 1;
        else counts.set(key, { label: raw.trim(), count: 1 });
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'vi'));
  }, [positionScopedApps]);

  const addSkillFilter = (raw: string) => {
    const value = raw.trim();
    if (!value) return;
    if (!skillFilter.some((s) => normalizeSkill(s) === normalizeSkill(value))) {
      setSkillFilter([...skillFilter, value]);
    }
    setSkillDraft('');
  };

  // Time the company received the application (an NV2 counts from its activation).
  const receivedAt = (app: AnyApplicationRecord) => Date.parse(app.activatedAt ?? app.submittedAt);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('vi');
    const wantedSkills = skillFilter.map(normalizeSkill);
    return positionScopedApps
      .filter((app) => {
        if (statusFilter !== 'ALL' && app.status !== statusFilter) return false;
        if (q) {
          const hay = `${app.snapshot.fullName} ${app.snapshot.studentCode}`.toLocaleLowerCase('vi');
          if (!hay.includes(q)) return false;
        }
        // Every chosen skill must match one of the candidate's skills, ignoring upper/lower case.
        const own = app.snapshot.skills.map(normalizeSkill);
        return wantedSkills.every((w) => own.some((k) => k.includes(w)));
      })
      .sort((a, b) => (sortOrder === 'NEWEST' ? receivedAt(b) - receivedAt(a) : receivedAt(a) - receivedAt(b)));
  }, [positionScopedApps, statusFilter, search, skillFilter, sortOrder]);

  const paged = usePagination(
    filteredApps,
    `${selectedPositionId}|${statusFilter}|${search}|${skillFilter.join(',')}|${sortOrder}`,
  );

  useEffect(() => {
    if (
      filteredApps.length > 0 &&
      !filteredApps.some((a) => a.id === selectedAppId)
    ) {
      setSelectedAppId(filteredApps[0]!.id);
    } else if (filteredApps.length === 0) {
      setSelectedAppId('');
    }
  }, [filteredApps, selectedAppId]);

  // Changing page shows the first candidate of that page in the inspector.
  useEffect(() => {
    const first = paged.pageItems[0];
    if (first && !paged.pageItems.some((a) => a.id === selectedAppId)) setSelectedAppId(first.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paged.page]);

  const activeApp = useMemo(
    () => filteredApps.find((a) => a.id === selectedAppId) ?? null,
    [filteredApps, selectedAppId],
  );

  useEffect(() => {
    if (activeApp) {
      setNoteDraft('internalNote' in activeApp ? activeApp.internalNote ?? '' : '');
      setNoteFeedback(null);
    }
  }, [activeApp]);

  const scopedPositions = selectedPositionId
    ? positions.filter((p) => p.id === selectedPositionId)
    : positions;
  const scopedPositionIds = new Set(scopedPositions.map((p) => p.id));
  const totalQuota = scopedPositions.reduce((sum, p) => sum + (p.quota ?? 0), 0);
  const totalConfirmed = scopedPositions.reduce(
    (sum, p) => sum + p.activePlacementsCount,
    0,
  );
  const totalPendingOffers = invitations.filter(
    (inv) =>
      inv.status === 'PENDING' &&
      nowMs < Date.parse(inv.expiresAt) &&
      scopedPositionIds.has(inv.positionId),
  ).length;
  const totalRemaining = Math.max(0, totalQuota - totalConfirmed);

  const visiblePlacements = placements.filter(
    (plc) =>
      plc.status === 'ACTIVE' &&
      (!selectedPositionId || plc.positionId === selectedPositionId),
  );

  const handleSaveNote = async () => {
    if (!activeApp || !noteDraft.trim()) return;
    setSavingNote(true);
    setNoteFeedback(null);
    try {
      await ojtApiClient.decideApplication(activeApp.id, {
        action: 'ADD_NOTE',
        internalNotes: noteDraft.trim(),
      });
      setNoteFeedback('Đã lưu ghi chú nội bộ.');
      await onRefresh();
    } catch (caught) {
      setNoteFeedback(
        caught instanceof Error ? caught.message : 'Không thể lưu ghi chú.',
      );
    } finally {
      setSavingNote(false);
    }
  };

  const renderCandidateActions = (app: AnyApplicationRecord) => {
    const pos = positionById.get(app.positionId);
    const iv = interviewByAppId.get(app.id);
    const inv = invitationByAppId.get(app.id);
    const canSendInvitation =
      !inv &&
      (app.status === 'SUBMITTED' || app.status === 'PASSED') &&
      (!pos ||
        (pos.status !== 'CANCELLED' &&
          pos.status !== 'FILLED' &&
          pos.activePlacementsCount < (pos.quota ?? 0)));

    return (
      <div className="flex flex-wrap gap-1.5">
        {app.status === 'SUBMITTED' && pos?.status !== 'CANCELLED' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTriggerAction({
                type: 'PROPOSE_INTERVIEW',
                application: app,
                position: pos,
              });
            }}
            className="whitespace-nowrap rounded-lg border border-[#002941] bg-white px-2.5 py-1.5 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7]"
          >
            Đề xuất PV
          </button>
        )}
        {iv?.status === 'RESCHEDULE_REQUESTED' && nowMs < Date.parse(iv.startAt) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTriggerAction({
                type: 'COMPANY_RESCHEDULE',
                interview: iv,
                application: app,
              });
            }}
            className="whitespace-nowrap rounded-lg border border-[#002941] bg-white px-2.5 py-1.5 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7]"
          >
            Xử lý đổi ca
          </button>
        )}
        {iv?.status === 'CONFIRMED' && nowMs >= Date.parse(iv.startAt) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTriggerAction({
                type: 'RECORD_INTERVIEW_RESULT',
                interview: iv,
                application: app,
              });
            }}
            className="whitespace-nowrap rounded-lg border border-[#002941] bg-white px-2.5 py-1.5 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7]"
          >
            Ghi KQ PV
          </button>
        )}
        {canSendInvitation && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTriggerAction({
                type: 'SEND_INVITATION',
                application: app,
                position: pos,
              });
            }}
            className="whitespace-nowrap rounded-lg bg-[#002941] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#003b5c]"
          >
            Gửi lời mời
          </button>
        )}
        {(app.status === 'SUBMITTED' ||
          app.status === 'INTERVIEWING' ||
          app.status === 'PASSED') && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTriggerAction({
                type: 'REJECT_APPLICATION',
                application: app,
              });
            }}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#FD6E6E]/70 bg-white px-2.5 py-1.5 text-xs font-bold text-[#9F2C2C] hover:bg-[#FFF4F3]"
          >
            <XCircle size={12} aria-hidden="true" />
            Từ chối
          </button>
        )}
        {inv?.status === 'PENDING' && nowMs < Date.parse(inv.expiresAt) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTriggerAction({
                type: 'REVOKE_INVITATION',
                invitation: inv,
                application: app,
              });
            }}
            className="whitespace-nowrap rounded-lg border border-[#FD6E6E]/70 bg-white px-2.5 py-1.5 text-xs font-bold text-[#9F2C2C] hover:bg-[#FFF4F3]"
          >
            Thu hồi lời mời
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5" data-testid="company-application-status-cards">
      {/* 2-Row Filter & Position Selector Card */}
      <section
        aria-label="Chọn vị trí và lọc hồ sơ ứng viên"
        className="space-y-3 rounded-xl border border-[#DCE7EC] bg-white p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="company-position-filter"
              className="text-xs font-bold uppercase tracking-wide text-[#5B8797]"
            >
              Lọc theo vị trí tuyển dụng
            </label>
            <select
              id="company-position-filter"
              value={selectedPositionId}
              onChange={(e) => onSelectPositionId(e.target.value)}
              className="rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-1.5 text-xs font-semibold text-[#002941]"
            >
              <option value="">Tất cả vị trí của doanh nghiệp ({positions.length})</option>
              {positions.map((pos) => (
                <option key={pos.id} value={pos.id}>
                  {pos.title} ({applications.filter((a) => a.positionId === pos.id && a.status !== 'WAITING').length} hồ sơ)
                </option>
              ))}
            </select>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE7EC] bg-[#EEF5F7] px-3 py-1 text-[11px] font-semibold text-[#334E5C]">
            <ShieldCheck size={13} aria-hidden="true" className="text-[#002941]" />
            Hiển thị hồ sơ đã kích hoạt (ẩn thứ tự nguyện vọng &amp; đơn chờ dự phòng)
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DCE7EC]/70 pt-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['ALL', `Tất cả (${positionScopedApps.length})`],
                ['SUBMITTED', 'Đã nộp'],
                ['INTERVIEWING', 'Đang PV'],
                ['PASSED', 'Đạt PV'],
                ['OFFERED', 'Đã gửi lời mời'],
                ['ACCEPTED', 'Đã nhận vị trí'],
                ['REJECTED', 'Không đạt'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  statusFilter === key
                    ? 'border-[#002941] bg-[#002941] text-white'
                    : 'border-[#DCE7EC] bg-[#F4F8FA] text-[#334E5C] hover:bg-[#EEF5F7]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px]">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5B8797]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên SV hoặc MSSV..."
              aria-label="Tìm ứng viên theo tên hoặc MSSV"
              className="w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] py-1.5 pl-8 pr-3 text-xs text-[#002941]"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3 border-t border-[#DCE7EC]/70 pt-3">
          <div className="min-w-[260px] flex-1 space-y-2">
            <label htmlFor="company-skill-filter" className="block text-xs font-bold uppercase tracking-wide text-[#5B8797]">
              Lọc theo kỹ năng <span className="font-normal normal-case">(không phân biệt hoa thường, cần có đủ các kỹ năng đã chọn)</span>
            </label>
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] p-1.5">
              {skillFilter.map((skill) => (
                <span key={skill} className="inline-flex items-center gap-1 rounded-md bg-[#002941] py-0.5 pl-2.5 pr-1 text-xs font-semibold text-white">
                  {skill}
                  <button
                    type="button"
                    aria-label={`Bỏ lọc kỹ năng ${skill}`}
                    onClick={() => setSkillFilter(skillFilter.filter((s) => s !== skill))}
                    className="grid h-6 w-6 place-items-center rounded hover:bg-white/20"
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              ))}
              <input
                id="company-skill-filter"
                list="company-skill-options"
                value={skillDraft}
                onChange={(e) => setSkillDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addSkillFilter(skillDraft);
                  } else if (e.key === 'Backspace' && !skillDraft && skillFilter.length) {
                    setSkillFilter(skillFilter.slice(0, -1));
                  }
                }}
                onBlur={() => addSkillFilter(skillDraft)}
                placeholder={skillFilter.length ? 'Thêm kỹ năng…' : 'VD: react, sql (Enter để thêm)'}
                className="min-h-9 min-w-[140px] flex-1 bg-transparent px-2 text-sm text-[#002941] focus:outline-none"
              />
              <datalist id="company-skill-options">
                {skillOptions.map((o) => (
                  <option key={o.label} value={o.label} />
                ))}
              </datalist>
              {skillFilter.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSkillFilter([])}
                  className="min-h-9 rounded-md px-2 text-xs font-semibold text-[#5B8797] hover:text-[#002941]"
                >
                  Xóa lọc
                </button>
              )}
            </div>
            {skillOptions.length > 0 && (
              <div className="flex flex-wrap gap-1.5" aria-label="Kỹ năng phổ biến">
                {skillOptions
                  .filter((o) => !skillFilter.some((s) => normalizeSkill(s) === normalizeSkill(o.label)))
                  .slice(0, 8)
                  .map((o) => (
                    <button
                      key={o.label}
                      type="button"
                      onClick={() => addSkillFilter(o.label)}
                      className="rounded-full border border-[#DCE7EC] bg-white px-2.5 py-1 text-xs font-medium text-[#334E5C] hover:border-[#002941]"
                    >
                      + {o.label} <span className="text-[#5B8797]">({o.count})</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
          <label className="space-y-2 text-xs font-bold uppercase tracking-wide text-[#5B8797]" htmlFor="company-sort-order">
            Thời gian nộp
            <select
              id="company-sort-order"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'NEWEST' | 'OLDEST')}
              className="block min-h-10 rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 text-sm font-semibold normal-case tracking-normal text-[#002941]"
            >
              <option value="NEWEST">Nộp trễ nhất (mới nhất) trước</option>
              <option value="OLDEST">Nộp sớm nhất trước</option>
            </select>
          </label>
        </div>
      </section>

      {/* 4-Card Position Capacity Bar */}
      <div
        data-testid="company-capacity-summary"
        className="grid grid-cols-2 gap-3 rounded-xl border border-[#DCE7EC] bg-white p-4 sm:grid-cols-4"
      >
        <div className="rounded-lg bg-[#F4F8FA] p-3">
          <p className="text-xs font-semibold text-[#506B79]">Số chỗ</p>
          <p className="mt-1 text-xl font-extrabold text-[#002941] tabular-nums">
            {totalQuota}
          </p>
        </div>
        <div className="rounded-lg border border-emerald-200/60 bg-emerald-50/70 p-3">
          <p className="text-xs font-semibold text-emerald-800">Đã xác nhận</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-900 tabular-nums">
            {totalConfirmed}
          </p>
        </div>
        <div className="rounded-lg border border-[#B6DFED]/70 bg-[#EEF5F7] p-3">
          <p className="text-xs font-semibold text-[#002941]">Lời mời đang chờ</p>
          <p className="mt-1 text-xl font-extrabold text-[#002941] tabular-nums">
            {totalPendingOffers}
          </p>
        </div>
        <div className="rounded-lg bg-[#F4F8FA] p-3">
          <p className="text-xs font-semibold text-[#506B79]">Còn lại</p>
          <p className="mt-1 text-xl font-extrabold text-[#002941] tabular-nums">
            {totalRemaining}
          </p>
        </div>
      </div>

      {/* Main 2-Column Split: 7 cols List / 5 cols Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 cols */}
        <section
          aria-label="Danh sách hồ sơ ứng viên"
          className="space-y-3 lg:col-span-7"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#002941]">
              Danh sách Hồ sơ Ứng viên ({filteredApps.length})
            </h2>
          </div>

          {filteredApps.length === 0 ? (
            <div
              role="status"
              className="rounded-xl border border-[#DCE7EC] bg-white p-8 text-center text-sm text-[#5B8797]"
            >
              Chưa có hồ sơ ứng tuyển khớp điều kiện lọc.
            </div>
          ) : (
            <div className="space-y-3">
              {paged.pageItems.map((app) => {
                const pos = positionById.get(app.positionId);
                const iv = interviewByAppId.get(app.id);
                const inv = invitationByAppId.get(app.id);
                const statusMeta = APPLICATION_STATUS_META[app.status];
                const isSelected = activeApp?.id === app.id;

                return (
                  <article
                    key={app.id}
                    data-testid={`company-app-card-${app.id}`}
                    onClick={() => setSelectedAppId(app.id)}
                    className={`ojt-card-lift cursor-pointer rounded-xl border bg-white p-4 shadow-xs ${
                      isSelected
                        ? 'border-[#002941] ring-2 ring-[#002941]/15'
                        : 'border-[#DCE7EC] hover:border-[#5B8797]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#002941]">
                          {app.snapshot.fullName} ({app.snapshot.studentCode})
                        </h3>
                        <p className="mt-0.5 text-xs text-[#5B8797]">
                          Ngành {app.snapshot.major}
                          {app.snapshot.gpa !== undefined
                            ? ` · GPA ${app.snapshot.gpa.toFixed(2)}`
                            : ''}{' '}
                          · {pos?.title ?? app.positionId}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {iv?.status === 'RESCHEDULE_REQUESTED' && (
                          <span className="inline-flex items-center whitespace-nowrap rounded-full border border-[#FD6E6E]/60 bg-[#FFF4F3] px-2.5 py-0.5 text-[11px] font-bold text-[#9F2C2C]">
                            SV đề nghị đổi ca PV
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[#334E5C]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectCandidateCv(app);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#DCE7EC] bg-[#F4F8FA] px-2.5 py-1 font-semibold text-[#002941] hover:bg-[#EEF5F7]"
                      >
                        <FileText size={13} aria-hidden="true" className="text-[#9F2C2C]" />
                        {app.snapshot.cvFileName}
                        <Eye size={12} aria-hidden="true" className="text-[#5B8797]" />
                      </button>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#F4F8FA] px-2 py-1 text-[11px] text-[#5B8797]">
                        <Clock3 size={12} aria-hidden="true" />
                        Tiếp nhận: {formatDateTimeVi(app.activatedAt ?? app.submittedAt)}
                      </span>
                    </div>

                    {iv && (
                      <p className="mt-2 text-xs text-[#334E5C]">
                        <strong>Phỏng vấn:</strong> {INTERVIEW_STATUS_LABELS[iv.status]} (
                        {formatDateTimeVi(iv.startAt)})
                        {iv.result
                          ? ` · Kết quả: ${INTERVIEW_RESULT_LABELS[iv.result]}`
                          : ''}
                      </p>
                    )}

                    {inv && (
                      <p className="mt-1.5 text-xs text-[#334E5C]">
                        <strong>Lời mời:</strong> {INVITATION_STATUS_LABELS[inv.status]} · Hạn:{' '}
                        {formatDateTimeVi(inv.expiresAt)}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE7EC]/60 pt-2.5">
                      <span className="text-[11px] font-medium text-[#5B8797]">
                        Bấm thẻ để xem chi tiết CV &amp; ghi chú
                      </span>
                      {renderCandidateActions(app)}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <Pagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onChange={paged.setPage}
            label="hồ sơ"
          />
        </section>

        {/* Right 5 cols: Candidate Profile, CV File & Decision Panel + Confirmed Placements */}
        <aside className="space-y-5 lg:col-span-5">
          {activeApp ? (
            <section
              key={activeApp.id}
              aria-label="Chi tiết hồ sơ ứng viên và xử lý kết quả"
              className="ojt-panel-reveal rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs"
            >
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#5B8797]">
                Hồ sơ đang chọn
              </span>
              <h2 className="mt-1 text-base font-bold text-[#002941]">
                {activeApp.snapshot.fullName} ({activeApp.snapshot.studentCode})
              </h2>
              <p className="mt-0.5 text-xs text-[#5B8797]">
                Ứng tuyển: {positionById.get(activeApp.positionId)?.title ?? activeApp.positionId}
              </p>

              <dl className="mt-3 grid grid-cols-2 gap-2.5 rounded-lg bg-[#F4F8FA] p-3 text-xs">
                <div>
                  <dt className="text-[#5B8797]">Ngành &amp; GPA</dt>
                  <dd className="font-bold text-[#002941]">
                    {activeApp.snapshot.major} ·{' '}
                    {activeApp.snapshot.gpa !== undefined
                      ? activeApp.snapshot.gpa.toFixed(2)
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#5B8797]">Điện thoại</dt>
                  <dd className="font-semibold text-[#002941] tabular-nums">
                    {activeApp.snapshot.phone}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[#5B8797]">Email liên hệ</dt>
                  <dd className="break-all font-medium text-[#002941]">
                    {activeApp.snapshot.email}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {activeApp.snapshot.skills.map((sk) => (
                  <span
                    key={sk}
                    className="rounded-md border border-[#DCE7EC] bg-[#EEF5F7] px-2 py-0.5 text-[11px] font-semibold text-[#002941]"
                  >
                    {sk}
                  </span>
                ))}
              </div>

              {/* Document CV Preview Box */}
              <div className="mt-4 rounded-xl border border-[#DCE7EC] bg-[#F4F8FA] p-3.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <FileText size={18} aria-hidden="true" className="shrink-0 text-[#9F2C2C]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-[#002941]">
                      {activeApp.snapshot.cvFileName}
                    </p>
                    <p className="text-[11px] text-[#5B8797] tabular-nums">
                      PDF · {(activeApp.snapshot.cvSizeBytes / 1024 / 1024).toFixed(2)} MB
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectCandidateCv(activeApp)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE7EC] bg-white px-3 py-1.5 font-bold text-[#002941] hover:bg-[#EEF5F7]"
                  >
                    <Eye size={13} aria-hidden="true" />
                    Xem chi tiết hồ sơ
                  </button>
                  {isUploadedCvUrl(activeApp.snapshot.cvFileUrl) ? (
                    <CvOpenButton
                      cvFileUrl={activeApp.snapshot.cvFileUrl}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#DCE7EC] bg-white px-3 py-1.5 font-bold text-[#002941] hover:bg-[#EEF5F7] disabled:opacity-60"
                    />
                  ) : (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900">
                      Sinh viên chưa tải CV
                    </span>
                  )}
                </div>
              </div>

              {/* Internal Note */}
              <div className="mt-4">
                <label
                  htmlFor="company-internal-note"
                  className="block text-xs font-bold text-[#334E5C]"
                >
                  Ghi chú nội bộ doanh nghiệp (chỉ DN xem)
                </label>
                <textarea
                  id="company-internal-note"
                  rows={2}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Ghi nhận đánh giá của mentor hoặc vòng phỏng vấn..."
                  className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-xs text-[#002941]"
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#5B8797]">
                    {noteFeedback ?? ''}
                  </span>
                  <button
                    type="button"
                    disabled={savingNote || !noteDraft.trim()}
                    onClick={() => void handleSaveNote()}
                    className="rounded-lg border border-[#002941] bg-white px-3 py-1 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7] disabled:opacity-50"
                  >
                    {savingNote ? 'Đang lưu…' : 'Lưu ghi chú'}
                  </button>
                </div>
              </div>

              {/* Quick Decision Triggers */}
              <div className="mt-4 border-t border-[#DCE7EC] pt-3">
                <p className="mb-2 text-xs font-bold text-[#002941]">
                  Xử lý Phỏng vấn &amp; Kết quả Đậu / Rớt
                </p>
                {renderCandidateActions(activeApp)}
              </div>
            </section>
          ) : (
            <div className="rounded-xl border border-[#DCE7EC] bg-white p-6 text-center text-xs text-[#5B8797]">
              Chọn một hồ sơ ở cột trái để xem chi tiết CV và xử lý kết quả.
            </div>
          )}

          {/* Confirmed Placements Summary (BR-PLC-005 Guard) */}
          <section
            aria-label="Sinh viên đã chốt vị trí"
            className="rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-[#002941]">
                <CheckCircle2 size={15} aria-hidden="true" className="text-emerald-700" />
                Sinh viên đã chốt vị trí ({visiblePlacements.length})
              </h2>
            </div>

            {visiblePlacements.length === 0 ? (
              <p className="mt-3 text-xs text-[#5B8797]">
                Chưa có sinh viên nào xác nhận vị trí trong phạm vi lọc.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {visiblePlacements.map((plc) => {
                  const pos = positionById.get(plc.positionId);
                  const isSchoolAllocation = plc.source === 'SCHOOL_ALLOCATION';
                  const matchingApp = applications.find(
                    (a) => a.id === plc.applicationId,
                  );
                  return (
                    <div
                      key={plc.id}
                      data-testid={`placement-card-${plc.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 text-xs"
                    >
                      <div>
                        <p className="inline-flex items-center gap-1.5 font-bold text-[#002941]">
                          {isSchoolAllocation ? (
                            <Award size={14} aria-hidden="true" />
                          ) : (
                            <UserCheck size={14} aria-hidden="true" />
                          )}
                          {matchingApp
                            ? `${matchingApp.snapshot.fullName} (${matchingApp.snapshot.studentCode})`
                            : `Mã SV: ${plc.studentId}`}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#334E5C]">
                          {pos?.title ?? plc.positionId} ·{' '}
                          <strong>
                            {isSchoolAllocation
                              ? 'Trường phân bổ'
                              : 'Lời mời doanh nghiệp'}
                          </strong>
                        </p>
                      </div>

                      {!isSchoolAllocation ? (
                        <button
                          type="button"
                          data-testid={`btn-cancel-placement-${plc.id}`}
                          onClick={() =>
                            onTriggerAction({
                              type: 'CANCEL_PLACEMENT',
                              placement: plc,
                              position: pos,
                            })
                          }
                          className="rounded-lg border border-[#9F2C2C] bg-white px-2.5 py-1 text-[11px] font-bold text-[#9F2C2C] hover:bg-[#FFF4F3]"
                        >
                          Hủy xác nhận
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#002941]">
                          <CalendarClock size={12} aria-hidden="true" />
                          Quyết định cuối của Trường
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

export function getCandidateWorkflowIcon() {
  return MailCheck;
}
