import {
  AlertTriangle,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Lock,
  MapPin,
  Users,
} from 'lucide-react';
import type {
  ApplicationPriority,
  MajorCode,
  PositionItem,
  PositionStatus,
  UserRole,
  WorkMode,
} from '../../../../shared/contracts/ojt-contract';

export interface PositionCardGridProps {
  positions: ReadonlyArray<PositionItem>;
  viewerRole?: UserRole;
  studentMajor?: MajorCode;
  serverNow?: string;
  selectedNv1Id?: string | null;
  selectedNv2Id?: string | null;
  hasSubmittedInPeriod?: boolean;
  applicationsClosed?: boolean;
  onSelectPosition?: (position: PositionItem) => void;
  onSelectPreference?: (position: PositionItem, priority: ApplicationPriority) => void;
}

const WORK_MODE_LABELS: Record<WorkMode, string> = {
  ONSITE: 'Onsite',
  HYBRID: 'Hybrid',
  REMOTE: 'Remote',
};

const POSITION_STATUS_META: Record<
  PositionStatus,
  { label: string; badgeClass: string }
> = {
  DRAFT: {
    label: 'Bản nháp',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  PENDING_APPROVAL: {
    label: 'Chờ duyệt',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  REJECTED: {
    label: 'Bị từ chối',
    badgeClass: 'bg-[#fff0ef] text-[#9f2c2c] border-[#fd6e6e]/40',
  },
  OPEN: {
    label: 'Đang mở',
    badgeClass: 'bg-[#e8f5f9] text-[#002941] border-[#b6dfed]',
  },
  EXPIRED: {
    label: 'Hết hạn nộp',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  CLOSED: {
    label: 'Đã đóng sớm',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  FILLED: {
    label: 'Đã đủ chỗ',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  CANCELLED: {
    label: 'Đã hủy',
    badgeClass: 'bg-[#fff0ef] text-[#9f2c2c] border-[#fd6e6e]/40',
  },
};

export interface DeadlineUrgencyInfo {
  formattedDeadline: string;
  countdownLabel: string;
  isUrgentUnder72h: boolean;
  isExpired: boolean;
}

export function computeDeadlineUrgency(
  deadlineAt: string | undefined,
  serverNowIso: string,
): DeadlineUrgencyInfo {
  if (!deadlineAt) {
    return {
      formattedDeadline: 'Chưa đặt hạn nộp',
      countdownLabel: 'Bản nháp chưa có hạn',
      isUrgentUnder72h: false,
      isExpired: false,
    };
  }

  const deadlineMs = Date.parse(deadlineAt);
  const nowMs = Date.parse(serverNowIso);
  const diffMs = deadlineMs - nowMs;

  const formattedDeadline = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(deadlineMs));

  if (diffMs <= 0) {
    return {
      formattedDeadline,
      countdownLabel: 'Đã hết hạn nhận đơn',
      isUrgentUnder72h: false,
      isExpired: true,
    };
  }

  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  const isUrgentUnder72h = diffMs < 72 * 60 * 60 * 1000;

  if (totalHours < 1) {
    const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
    return {
      formattedDeadline,
      countdownLabel: `Sắp hết hạn · còn ${mins} phút (< 72h)`,
      isUrgentUnder72h: true,
      isExpired: false,
    };
  }

  if (isUrgentUnder72h) {
    const label =
      days > 0
        ? `Gấp · còn ${days} ngày ${remHours} giờ (< 72h)`
        : `Gấp · còn ${totalHours} giờ (< 72h)`;
    return {
      formattedDeadline,
      countdownLabel: label,
      isUrgentUnder72h: true,
      isExpired: false,
    };
  }

  return {
    formattedDeadline,
    countdownLabel: `Còn ${days} ngày`,
    isUrgentUnder72h: false,
    isExpired: false,
  };
}

export function getStudentApplyDisableReason(
  position: PositionItem,
  studentMajor: MajorCode | undefined,
  isDeadlineExpired: boolean,
  hasSubmittedInPeriod: boolean,
  applicationsClosed = false,
): string | null {
  if (hasSubmittedInPeriod) {
    return 'Bạn đã nộp nguyện vọng cho đợt OJT này (chỉ nộp 1 lần/đợt).';
  }
  if (studentMajor && !(position.majors ?? []).includes(studentMajor)) {
    return `Vị trí không áp dụng cho ngành ${studentMajor} của bạn (chỉ nhận: ${(position.majors ?? []).join(', ')}).`;
  }
  if (applicationsClosed) return 'Đợt OJT này không mở nhận đơn.';
  if (position.status !== 'OPEN') {
    return `Vị trí hiện không mở nhận đơn (${POSITION_STATUS_META[position.status].label}).`;
  }
  if (isDeadlineExpired) {
    return 'Vị trí đã quá thời hạn nhận đơn ứng tuyển.';
  }
  const quota = position.quota ?? 0;
  if (quota > 0 && position.activePlacementsCount >= quota) {
    return 'Vị trí đã đủ chỉ tiêu sinh viên xác nhận.';
  }
  return null;
}

export function PositionCardGrid({
  positions,
  viewerRole = 'STUDENT',
  studentMajor,
  serverNow,
  selectedNv1Id = null,
  selectedNv2Id = null,
  hasSubmittedInPeriod = false,
  applicationsClosed = false,
  onSelectPosition,
  onSelectPreference,
}: PositionCardGridProps) {
  const effectiveNow = serverNow ?? new Date().toISOString();

  if (positions.length === 0) {
    return (
      <div
        role="status"
        data-testid="position-grid-empty"
        className="flex flex-col items-center justify-center rounded-2xl border border-[#dce7ec] bg-white px-6 py-12 text-center"
      >
        <div className="mb-3 grid h-12 w-12 place-items-center rounded-xl bg-[#eef5f7] text-[#002941]">
          <Briefcase size={24} aria-hidden="true" />
        </div>
        <h3 className="text-base font-bold text-[#002941]">
          Không có vị trí phù hợp
        </h3>
        <p className="mt-1 max-w-md text-sm text-[#506b79]">
          Thử thay đổi chuyên ngành, từ khóa hoặc bộ lọc thời hạn để xem các vị trí OJT khác trong đợt.
        </p>
      </div>
    );
  }

  return (
    <section
      aria-label="Danh sách vị trí thực tập OJT"
      data-testid="position-card-grid"
      className="grid grid-cols-1 gap-4 md:grid-cols-2"
    >
      {positions.map((pos) => {
        const quota = pos.quota ?? 0;
        const confirmed = pos.activePlacementsCount;
        const remainingSlots = Math.max(0, quota - confirmed);
        const urgency = computeDeadlineUrgency(pos.deadlineAt, effectiveNow);
        const statusMeta = POSITION_STATUS_META[pos.status];
        const disableReason =
          viewerRole === 'STUDENT'
            ? getStudentApplyDisableReason(
                pos,
                studentMajor,
                urgency.isExpired,
                hasSubmittedInPeriod,
                applicationsClosed,
              )
            : null;
        const isMajorMismatch =
          viewerRole === 'STUDENT' &&
          studentMajor !== undefined &&
          !pos.majors?.includes(studentMajor);

        const isNv1Selected = selectedNv1Id === pos.id;
        const isNv2Selected = selectedNv2Id === pos.id;
        const cardSelectionBorder = isNv1Selected
          ? 'border-[#002941] ring-2 ring-[#002941]/15'
          : isNv2Selected
            ? 'border-[#5b8797] ring-2 ring-[#b6dfed]'
            : urgency.isUrgentUnder72h
              ? 'border-[#fd6e6e]/60'
              : 'border-[#dce7ec]';

        const disableReasonId = `pos-disable-reason-${pos.id}`;
        const progressLabelId = `pos-slot-progress-${pos.id}`;

        return (
          <article
            key={pos.id}
            data-testid={`position-card-${pos.id}`}
            className={`flex flex-col justify-between rounded-xl border bg-white p-4 shadow-xs transition-shadow duration-150 hover:shadow-md ${cardSelectionBorder}`}
          >
            <div>
              {/* Header: Company, Status, Selection Pill */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5b8797]">
                  <Building2 size={14} aria-hidden="true" />
                  {pos.companyName}
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  {isNv1Selected && (
                    <span
                      data-testid={`badge-selected-nv1-${pos.id}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#002941] px-2.5 py-0.5 text-xs font-bold text-white"
                    >
                      <CheckCircle2 size={12} aria-hidden="true" />
                      Đã chọn NV1
                    </span>
                  )}
                  {isNv2Selected && (
                    <span
                      data-testid={`badge-selected-nv2-${pos.id}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#b6dfed] px-2.5 py-0.5 text-xs font-bold text-[#002941]"
                    >
                      <CheckCircle2 size={12} aria-hidden="true" />
                      Đã chọn NV2
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>
              </div>

              <h3 className="mt-2 text-base font-bold leading-snug text-[#002941]">
                {onSelectPosition ? (
                  <button
                    type="button"
                    onClick={() => onSelectPosition(pos)}
                    data-testid={`position-detail-trigger-${pos.id}`}
                    className="group flex w-full items-start justify-between gap-3 rounded-lg py-0.5 text-left hover:underline"
                  >
                    {pos.title}
                    <ChevronRight
                      size={18}
                      aria-hidden="true"
                      className="mt-0.5 shrink-0 text-[#5b8797] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#002941]"
                    />
                  </button>
                ) : pos.title}
              </h3>

              {pos.description && (
                <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#334e5c]">
                  {pos.description}
                </p>
              )}

              {/* Majors & Work Mode / Location Tags */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {(pos.majors ?? []).map((majorCode: MajorCode) => {
                  const matchesStudent = studentMajor === majorCode;
                  return (
                    <span
                      key={majorCode}
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold ${
                        matchesStudent
                          ? 'bg-[#002941] text-white'
                          : 'bg-[#eef5f7] text-[#002941]'
                      }`}
                    >
                      Ngành {majorCode}
                    </span>
                  );
                })}
                {pos.workMode && (
                  <span className="inline-flex items-center rounded-md bg-[#f4f8fa] px-2 py-0.5 text-xs font-medium text-[#506b79]">
                    {WORK_MODE_LABELS[pos.workMode]}
                  </span>
                )}
                {pos.location && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#f4f8fa] px-2 py-0.5 text-xs font-medium text-[#506b79]">
                    <MapPin size={12} aria-hidden="true" />
                    {pos.location}
                  </span>
                )}
              </div>

              {/* Slot Capacity Progress Bar */}
              <div className="mt-4 rounded-lg bg-[#f4f8fa] p-3">
                <div
                  id={progressLabelId}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#002941]">
                    <Users size={14} aria-hidden="true" />
                    {quota ? `Còn ${remainingSlots}/${quota} chỗ trống` : 'Chưa đặt chỉ tiêu'}
                  </span>
                  {quota > 0 && <span className="text-[#506b79]">Đã xác nhận: {confirmed}/{quota}</span>}
                </div>
                {quota > 0 && <progress
                  aria-labelledby={progressLabelId}
                  value={Math.min(confirmed, quota)}
                  max={quota}
                  className="mt-2 block h-2 w-full overflow-clip rounded-full accent-[#002941]"
                />}
              </div>

              {/* Deadline & <72h Urgency Highlight */}
              <div
                data-testid={`deadline-badge-${pos.id}`}
                data-urgent={urgency.isUrgentUnder72h ? 'true' : 'false'}
                className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                  urgency.isUrgentUnder72h
                    ? 'border-[#fd6e6e] bg-[#fff0ef] font-semibold text-[#9f2c2c]'
                    : urgency.isExpired
                      ? 'border-slate-200 bg-slate-50 text-slate-600'
                      : 'border-[#dce7ec] bg-white text-[#334e5c]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {urgency.isUrgentUnder72h ? (
                    <AlertTriangle size={14} aria-hidden="true" />
                  ) : (
                    <Clock3 size={14} aria-hidden="true" />
                  )}
                  Hạn nộp: {urgency.formattedDeadline}
                </span>
                <span className="font-bold">{urgency.countdownLabel}</span>
              </div>
            </div>

            {/* Student NV1 / NV2 Selection Controls with Major Mismatch Guard */}
            {viewerRole === 'STUDENT' && (
              <div className="mt-4 border-t border-[#edf2f4] pt-3">
                {disableReason && (
                  <p
                    id={disableReasonId}
                    data-testid={`disable-reason-${pos.id}`}
                    className={`mb-2.5 flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-xs ${
                      isMajorMismatch
                        ? 'border border-[#fd6e6e]/40 bg-[#fff4f3] font-medium text-[#7c2828]'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Lock size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
                    <span>{disableReason}</span>
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(disableReason)}
                    title={disableReason ?? 'Chọn vị trí này làm Nguyện vọng 1 (chính)'}
                    aria-describedby={disableReason ? disableReasonId : undefined}
                    aria-pressed={isNv1Selected}
                    data-testid={`select-nv1-${pos.id}`}
                    onClick={() => {
                      if (!disableReason) {
                        onSelectPreference?.(pos, 'NV1');
                      }
                    }}
                    className={`min-h-10 rounded-lg px-3 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                      isNv1Selected
                        ? 'bg-[#002941] text-white'
                        : 'border border-[#002941] bg-[#002941] text-white enabled:hover:bg-[#003b5c]'
                    }`}
                  >
                    {isNv1Selected ? 'Đã chọn NV1' : 'Chọn NV1'}
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(disableReason)}
                    title={disableReason ?? 'Chọn vị trí này làm Nguyện vọng 2 (dự phòng)'}
                    aria-describedby={disableReason ? disableReasonId : undefined}
                    aria-pressed={isNv2Selected}
                    data-testid={`select-nv2-${pos.id}`}
                    onClick={() => {
                      if (!disableReason) {
                        onSelectPreference?.(pos, 'NV2');
                      }
                    }}
                    className={`min-h-10 rounded-lg border px-3 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                      isNv2Selected
                        ? 'border-[#002941] bg-[#b6dfed] text-[#002941]'
                        : 'border-[#002941] bg-white text-[#002941] enabled:hover:bg-[#eef5f7]'
                    }`}
                  >
                    {isNv2Selected ? 'Đã chọn NV2' : 'Chọn NV2'}
                  </button>
                </div>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
