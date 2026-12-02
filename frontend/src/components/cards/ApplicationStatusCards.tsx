import {
  Award,
  Briefcase,
  CalendarClock,
  Clock3,
  FileText,
  Info,
  MailCheck,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type {
  ApplicationEndReason,
  ApplicationItem,
  ApplicationStatus,
  CompanyApplicationItem,
  InterviewItem,
  InterviewResult,
  InterviewStatus,
  InvitationItem,
  InvitationStatus,
  PlacementItem,
  PositionItem,
  StudentApplicationItem,
  StudentInterviewItem,
  UserRole,
} from '../../../../shared/contracts/ojt-contract';

export type AnyApplicationRecord =
  | ApplicationItem
  | StudentApplicationItem
  | CompanyApplicationItem;

export type AnyInterviewRecord = InterviewItem | StudentInterviewItem;

export type StatusCardWorkflowTrigger =
  | { type: 'CONFIRM_INTERVIEW'; interview: AnyInterviewRecord; application: AnyApplicationRecord }
  | { type: 'REQUEST_RESCHEDULE'; interview: AnyInterviewRecord; application: AnyApplicationRecord }
  | { type: 'ACCEPT_INVITATION'; invitation: InvitationItem; application: AnyApplicationRecord; position?: PositionItem }
  | { type: 'DECLINE_INVITATION'; invitation: InvitationItem; application: AnyApplicationRecord }
  | { type: 'PROPOSE_INTERVIEW'; application: AnyApplicationRecord; position?: PositionItem }
  | { type: 'COMPANY_RESCHEDULE'; interview: AnyInterviewRecord; application: AnyApplicationRecord }
  | { type: 'RECORD_INTERVIEW_RESULT'; interview: AnyInterviewRecord; application: AnyApplicationRecord }
  | { type: 'SEND_INVITATION'; application: AnyApplicationRecord; position?: PositionItem }
  | { type: 'REJECT_APPLICATION'; application: AnyApplicationRecord }
  | { type: 'REVOKE_INVITATION'; invitation: InvitationItem; application: AnyApplicationRecord }
  | { type: 'CANCEL_PLACEMENT'; placement: PlacementItem; position?: PositionItem };

export interface ApplicationStatusCardsProps {
  viewerRole: UserRole;
  applications: ReadonlyArray<AnyApplicationRecord>;
  positions: ReadonlyArray<PositionItem>;
  interviews?: ReadonlyArray<AnyInterviewRecord>;
  invitations?: ReadonlyArray<InvitationItem>;
  placements?: ReadonlyArray<PlacementItem>;
  selectedPositionId?: string;
  serverNow?: string;
  onTriggerAction?: (trigger: StatusCardWorkflowTrigger) => void;
}

const APPLICATION_STATUS_META: Record<
  ApplicationStatus,
  { label: string; pillClass: string }
> = {
  WAITING: {
    label: 'Chờ kích hoạt',
    pillClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  SUBMITTED: {
    label: 'Đã nộp',
    pillClass: 'bg-[#e8f5f9] text-[#002941] border-[#b6dfed]',
  },
  INTERVIEWING: {
    label: 'Đang phỏng vấn',
    pillClass: 'bg-[#e8f5f9] text-[#002941] border-[#b6dfed]',
  },
  PASSED: {
    label: 'Đạt phỏng vấn',
    pillClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  OFFERED: {
    label: 'Đã gửi lời mời',
    pillClass: 'bg-[#b6dfed]/50 text-[#002941] border-[#5b8797]/40',
  },
  ACCEPTED: {
    label: 'Đã nhận vị trí',
    pillClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  REJECTED: {
    label: 'Không được chọn',
    pillClass: 'bg-[#fff0ef] text-[#9f2c2c] border-[#fd6e6e]/40',
  },
  UNSUCCESSFUL: {
    label: 'Không thành công',
    pillClass: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  VOIDED: {
    label: 'Đã hủy hiệu lực',
    pillClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const END_REASON_LABELS: Record<ApplicationEndReason, string> = {
  POSITION_FILLED: 'Vị trí đã đủ chỉ tiêu',
  POSITION_CANCELLED: 'Đơn vị đã hủy vị trí tuyển dụng',
  OFFER_DECLINED: 'Đã từ chối lời mời thực tập',
  OFFER_EXPIRED: 'Quá thời hạn phản hồi lời mời',
  OFFER_REVOKED: 'Đơn vị đã thu hồi lời mời',
  PLACEMENT_CANCELLED: 'Đơn vị hủy vị trí đã xác nhận (chuyển Nhà trường xử lý)',
  NV1_ACCEPTED: 'Nguyện vọng 1 đã được xác nhận thành công',
  NV2_DEADLINE_PASSED: 'Quá hạn nộp của vị trí Nguyện vọng 2 trước khi kích hoạt',
  NV2_POSITION_CLOSED: 'Vị trí Nguyện vọng 2 đã đóng nhận đơn sớm',
  NV2_POSITION_FILLED: 'Vị trí Nguyện vọng 2 đã đủ chỉ tiêu',
  NV2_POSITION_CANCELLED: 'Vị trí Nguyện vọng 2 đã bị hủy',
};

const INTERVIEW_RESCHEDULE_LEAD_MS = 24 * 60 * 60 * 1000;

const INTERVIEW_STATUS_LABELS: Record<InterviewStatus, string> = {
  PROPOSED: 'Đề xuất mới (chờ xác nhận)',
  RESCHEDULE_REQUESTED: 'Đang chờ xét đề nghị đổi lịch',
  CONFIRMED: 'Đã xác nhận lịch',
  COMPLETED: 'Đã hoàn thành phỏng vấn',
  CANCELLED: 'Đã hủy ca phỏng vấn',
};

const INTERVIEW_RESULT_LABELS: Record<InterviewResult, string> = {
  PASS: 'Đạt',
  FAIL: 'Không đạt',
  ABSENT: 'Vắng mặt',
};

const INVITATION_STATUS_LABELS: Record<InvitationStatus, string> = {
  PENDING: 'Đang chờ phản hồi',
  ACCEPTED: 'Đã chấp nhận',
  DECLINED: 'Đã từ chối',
  EXPIRED: 'Đã hết hạn',
  REVOKED: 'Đã thu hồi',
  INVALIDATED: 'Không còn hiệu lực (hết chỗ / hủy tin)',
};

function formatDateTimeVi(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
}

function hasPriorityField(
  app: AnyApplicationRecord,
): app is ApplicationItem | StudentApplicationItem {
  return 'priority' in app && (app.priority === 'NV1' || app.priority === 'NV2');
}

interface TimelineStep {
  key: string;
  label: string;
  detail: string;
  state: 'done' | 'active' | 'pending' | 'ended';
}

function buildStudentTimelineSteps(
  app: ApplicationItem | StudentApplicationItem,
  interview: AnyInterviewRecord | undefined,
  invitation: InvitationItem | undefined,
): TimelineStep[] {
  const isTerminalNegative =
    app.status === 'REJECTED' ||
    app.status === 'UNSUCCESSFUL' ||
    app.status === 'VOIDED';

  const step1: TimelineStep = {
    key: 'submitted',
    label: 'Ghi nhận hồ sơ snapshot',
    detail: formatDateTimeVi(app.submittedAt),
    state: 'done',
  };

  const step2: TimelineStep =
    app.status === 'WAITING'
      ? {
          key: 'activated',
          label: 'Chờ kích hoạt NV2',
          detail: 'Đang xếp hàng dự phòng sau NV1',
          state: 'active',
        }
      : app.activatedAt
        ? {
            key: 'activated',
            label: 'Đơn vị tiếp nhận xét duyệt',
            detail: formatDateTimeVi(app.activatedAt),
            state: app.status === 'SUBMITTED' ? 'active' : 'done',
          }
        : {
            key: 'activated',
            label: 'Chuyển đơn vị tiếp nhận',
            detail: isTerminalNegative ? 'Không kích hoạt' : 'Chờ xử lý',
            state: isTerminalNegative ? 'ended' : 'pending',
          };

  const step3: TimelineStep = interview
    ? {
        key: 'interview',
        label: `Phỏng vấn (${INTERVIEW_STATUS_LABELS[interview.status]})`,
        detail: interview.result
          ? `Kết quả: ${INTERVIEW_RESULT_LABELS[interview.result]}`
          : `${formatDateTimeVi(interview.startAt)} · ${interview.locationOrLink}`,
        state:
          app.status === 'INTERVIEWING'
            ? 'active'
            : interview.status === 'COMPLETED'
              ? interview.result === 'PASS'
                ? 'done'
                : 'ended'
              : 'pending',
      }
    : {
        key: 'interview',
        label: 'Phỏng vấn (tùy chọn)',
        detail:
          app.status === 'PASSED' || app.status === 'OFFERED' || app.status === 'ACCEPTED'
            ? 'Xét tuyển thẳng hồ sơ'
            : 'Chưa có lịch đề xuất',
        state:
          app.status === 'PASSED' || app.status === 'OFFERED' || app.status === 'ACCEPTED'
            ? 'done'
            : 'pending',
      };

  const step4: TimelineStep = invitation
    ? {
        key: 'invitation',
        label: `Lời mời thực tập (${INVITATION_STATUS_LABELS[invitation.status]})`,
        detail: `Hạn phản hồi: ${formatDateTimeVi(invitation.expiresAt)}`,
        state:
          invitation.status === 'PENDING'
            ? 'active'
            : invitation.status === 'ACCEPTED'
              ? 'done'
              : 'ended',
      }
    : {
        key: 'invitation',
        label: 'Lời mời thực tập',
        detail: 'Chưa phát hành lời mời',
        state: 'pending',
      };

  const step5: TimelineStep =
    app.status === 'ACCEPTED'
      ? {
          key: 'outcome',
          label: 'Xác nhận vị trí thành công',
          detail: formatDateTimeVi(app.endedAt),
          state: 'done',
        }
      : isTerminalNegative
        ? {
            key: 'outcome',
            label: APPLICATION_STATUS_META[app.status].label,
            detail: app.endReason
              ? END_REASON_LABELS[app.endReason]
              : app.companyDecisionReason ?? 'Đơn đã kết thúc xử lý',
            state: 'ended',
          }
        : {
            key: 'outcome',
            label: 'Xác nhận vị trí cuối cùng',
            detail: 'Đang trong tiến trình xét tuyển',
            state: 'pending',
          };

  return [step1, step2, step3, step4, step5];
}

export function ApplicationStatusCards({
  viewerRole,
  applications,
  positions,
  interviews = [],
  invitations = [],
  placements = [],
  selectedPositionId,
  serverNow,
  onTriggerAction,
}: ApplicationStatusCardsProps) {
  const nowMs = serverNow === undefined ? undefined : Date.parse(serverNow);
  const positionById = new Map(positions.map((p) => [p.id, p]));
  const interviewByAppId = new Map<string, AnyInterviewRecord>();
  for (const iv of interviews) {
    if (!interviewByAppId.has(iv.applicationId) || iv.status !== 'CANCELLED') {
      interviewByAppId.set(iv.applicationId, iv);
    }
  }
  const invitationByAppId = new Map<string, InvitationItem>();
  for (const inv of invitations) {
    invitationByAppId.set(inv.applicationId, inv);
  }

  // ============================================================================
  // 1. STUDENT VIEW: Separate NV1 & NV2 Progress Timelines, Zero Edit/Withdraw
  // ============================================================================
  if (viewerRole === 'STUDENT') {
    const studentApps = applications
      .filter(hasPriorityField)
      .sort((a, b) => a.priority.localeCompare(b.priority));

    const activePlacement = placements.find((placement) => placement.status === 'ACTIVE');
    const placementSummary = activePlacement && (
      <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
        <strong>Đã xác nhận vị trí:</strong> {positionById.get(activePlacement.positionId)?.title ?? activePlacement.positionId}
        {' · '}{activePlacement.source === 'SCHOOL_ALLOCATION' ? 'Trường phân bổ' : 'Lời mời doanh nghiệp'}
      </p>
    );

    if (studentApps.length === 0) {
      if (placementSummary) return placementSummary;
      return (
        <section
          aria-label="Đơn & Lịch của tôi"
          data-testid="student-applications-empty"
          className="rounded-2xl border border-[#dce7ec] bg-white p-6 text-center"
        >
          <FileText size={24} aria-hidden="true" className="mx-auto text-[#5b8797]" />
          <h3 className="mt-2 text-base font-bold text-[#002941]">
            Bạn chưa nộp nguyện vọng trong đợt này
          </h3>
          <p className="mt-1 text-sm text-[#506b79]">
            Chọn tối đa 1 Nguyện vọng chính (NV1) và 1 Nguyện vọng dự phòng (NV2) ở tab Tìm vị trí.
          </p>
        </section>
      );
    }

    return (
      <section
        aria-labelledby="student-status-cards-heading"
        data-testid="student-application-status-cards"
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="student-status-cards-heading"
              className="text-lg font-bold text-[#002941]"
            >
              Đơn &amp; Lịch của tôi
            </h2>
            <p className="text-xs text-[#506b79]">
              Hồ sơ bản chụp lúc nộp được lưu cố định — đơn đã gửi không thể chỉnh sửa hoặc hủy bỏ (BR-APP-009).
            </p>
          </div>
          <span className="rounded-full bg-[#eef5f7] px-3 py-1 text-xs font-bold text-[#002941]">
            {studentApps.length} nguyện vọng trong đợt
          </span>
        </div>

        {placementSummary}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {studentApps.map((app) => {
            const pos = positionById.get(app.positionId);
            const interview = interviewByAppId.get(app.id);
            const invitation = invitationByAppId.get(app.id);
            const statusMeta = APPLICATION_STATUS_META[app.status];
            const timelineSteps = buildStudentTimelineSteps(app, interview, invitation);
            const proposedInterview = interview?.status === 'PROPOSED' &&
              (nowMs === undefined || nowMs < Date.parse(interview.startAt))
              ? interview
              : undefined;
            const canRequestReschedule = proposedInterview && proposedInterview.rescheduleCount < 1 &&
              (nowMs === undefined || nowMs < Date.parse(proposedInterview.startAt) - INTERVIEW_RESCHEDULE_LEAD_MS);
            const pendingInvitation = invitation?.status === 'PENDING' &&
              (nowMs === undefined || nowMs < Date.parse(invitation.expiresAt))
              ? invitation
              : undefined;

            return (
              <article
                key={app.id}
                data-testid={`student-app-card-${app.priority}`}
                className="flex flex-col justify-between rounded-xl border border-[#dce7ec] bg-white p-5 shadow-xs"
              >
                <div>
                  {/* Card Top Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-extrabold ${
                        app.priority === 'NV1'
                          ? 'bg-[#002941] text-white'
                          : 'bg-[#b6dfed] text-[#002941]'
                      }`}
                    >
                      {app.priority === 'NV1'
                        ? 'NV1 · Nguyện vọng chính'
                        : 'NV2 · Nguyện vọng dự phòng'}
                    </span>
                    <span
                      data-testid={`student-app-status-${app.priority}`}
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.pillClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <h3 className="mt-3 text-base font-bold text-[#002941]">
                    {pos?.title ?? app.positionId}
                  </h3>
                  <p className="mt-0.5 text-xs font-semibold text-[#5b8797]">
                    {pos?.companyName ?? app.companyId} · Snapshot CV:{' '}
                    {app.snapshot.cvFileName}
                  </p>

                  {/* AC-APP-10: Explicit WAITING NV2 Notice */}
                  {app.status === 'WAITING' && (
                    <div
                      role="status"
                      data-testid="nv2-waiting-notice"
                      className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900"
                    >
                      <Info size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
                      <div>
                        <p className="font-bold">
                          Đang chờ kích hoạt – chỉ được xem xét nếu NV1 không thành công trước hạn
                        </p>
                        {pos?.deadlineAt && (
                          <p className="mt-0.5 text-amber-800">
                            Hạn nhận đơn của tin NV2: {formatDateTimeVi(pos.deadlineAt)}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* End Reason / Company Public Decision Reason */}
                  {(app.endReason || app.companyDecisionReason) && (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                      {app.endReason && (
                        <p className="font-semibold">
                          Lý do kết thúc: {END_REASON_LABELS[app.endReason]}
                        </p>
                      )}
                      {app.companyDecisionReason && (
                        <p className="mt-0.5">
                          Phản hồi từ đơn vị: {app.companyDecisionReason}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Ordered Progress Timeline */}
                  <ol
                    aria-label={`Tiến độ ${app.priority}`}
                    className="mt-4 space-y-2.5 border-l-2 border-[#dce7ec] pl-4"
                  >
                    {timelineSteps.map((step) => (
                      <li
                        key={step.key}
                        aria-current={step.state === 'active' ? 'step' : undefined}
                        className="relative text-xs"
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white ${
                            step.state === 'done'
                              ? 'bg-emerald-600'
                              : step.state === 'active'
                                ? 'bg-[#002941]'
                                : step.state === 'ended'
                                  ? 'bg-[#fd6e6e]'
                                  : 'bg-slate-300'
                          }`}
                        />
                        <p className="font-bold text-[#002941]">{step.label}</p>
                        <p className="text-[#506b79]">{step.detail}</p>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Contextual Student Actions for Proposed Interview or Pending Invitation (NO edit/withdraw!) */}
                {onTriggerAction && (proposedInterview || pendingInvitation) && (
                  <div className="mt-4 space-y-2 border-t border-[#edf2f4] pt-3">
                    {proposedInterview && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#fff4f3] p-2.5 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#7c2828]">
                          <CalendarClock size={14} aria-hidden="true" />
                          Xác nhận lịch trước {formatDateTimeVi(proposedInterview.startAt)}
                        </span>
                        <div className="flex gap-2">
                          {canRequestReschedule && (
                            <button
                              type="button"
                              data-testid={`btn-reschedule-${app.id}`}
                              onClick={() =>
                                onTriggerAction({
                                  type: 'REQUEST_RESCHEDULE',
                                  interview: proposedInterview,
                                  application: app,
                                })
                              }
                              className="rounded-lg border border-[#002941] bg-white px-2.5 py-1.5 font-bold text-[#002941] hover:bg-[#eef5f7]"
                            >
                              Đề nghị đổi ca
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid={`btn-confirm-interview-${app.id}`}
                            onClick={() =>
                              onTriggerAction({
                                type: 'CONFIRM_INTERVIEW',
                                interview: proposedInterview,
                                application: app,
                              })
                            }
                            className="rounded-lg bg-[#002941] px-2.5 py-1.5 font-bold text-white hover:bg-[#003b5c]"
                          >
                            Xác nhận lịch
                          </button>
                        </div>
                      </div>
                    )}

                    {pendingInvitation && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#e8f5f9] p-2.5 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#002941]">
                          <MailCheck size={14} aria-hidden="true" />
                          Lời mời chờ phản hồi trước {formatDateTimeVi(pendingInvitation.expiresAt)}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            data-testid={`btn-decline-invitation-${app.id}`}
                            onClick={() =>
                              onTriggerAction({
                                type: 'DECLINE_INVITATION',
                                invitation: pendingInvitation,
                                application: app,
                              })
                            }
                            className="rounded-lg border border-[#9f2c2c] bg-white px-2.5 py-1.5 font-bold text-[#9f2c2c] hover:bg-[#fff0ef]"
                          >
                            Từ chối lời mời
                          </button>
                          <button
                            type="button"
                            data-testid={`btn-accept-invitation-${app.id}`}
                            onClick={() =>
                              onTriggerAction({
                                type: 'ACCEPT_INVITATION',
                                invitation: pendingInvitation,
                                application: app,
                                position: pos,
                              })
                            }
                            className="rounded-lg bg-[#002941] px-2.5 py-1.5 font-bold text-white hover:bg-[#003b5c]"
                          >
                            Nhận lời mời
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    );
  }

  // ============================================================================
  // 2. COMPANY & ADMIN VIEW: Capacity Summary + Strict NV2 WAITING / Priority Hiding
  // ============================================================================
  const scopedPositions = selectedPositionId
    ? positions.filter((p) => p.id === selectedPositionId)
    : positions;

  // AC-APP-11 & BR-APP-010: Company NEVER sees WAITING NV2 applications or their count
  const visibleApplications = applications
    .filter((app) => (!selectedPositionId || app.positionId === selectedPositionId) &&
      (viewerRole !== 'COMPANY' || app.status !== 'WAITING'))
    .sort((a, b) => Date.parse(b.activatedAt ?? b.submittedAt) - Date.parse(a.activatedAt ?? a.submittedAt));

  const scopedPositionIds = new Set(scopedPositions.map((p) => p.id));
  const totalQuota = scopedPositions.reduce((sum, p) => sum + (p.quota ?? 0), 0);
  const totalConfirmed = scopedPositions.reduce(
    (sum, p) => sum + p.activePlacementsCount,
    0,
  );
  const totalPendingOffers = invitations.filter(
    (inv) =>
      inv.status === 'PENDING' &&
      (nowMs === undefined || nowMs < Date.parse(inv.expiresAt)) &&
      scopedPositionIds.has(inv.positionId),
  ).length;
  const totalRemaining = Math.max(0, totalQuota - totalConfirmed);

  const visiblePlacements = placements.filter(
    (plc) =>
      plc.status === 'ACTIVE' &&
      (!selectedPositionId || plc.positionId === selectedPositionId),
  );

  return (
    <section
      aria-label="Quản lý hồ sơ ứng tuyển và xác nhận vị trí"
      data-testid="company-application-status-cards"
      className="space-y-5"
    >
      {/* Position Capacity Summary Bar (AC-APP-11 / FR-APP-004) */}
      <div
        data-testid="company-capacity-summary"
        className="grid grid-cols-2 gap-3 rounded-xl border border-[#dce7ec] bg-white p-4 sm:grid-cols-4"
      >
        <div className="rounded-lg bg-[#f4f8fa] p-3">
          <p className="text-xs font-semibold text-[#506b79]">Số chỗ</p>
          <p className="mt-1 text-xl font-extrabold text-[#002941]">{totalQuota}</p>
        </div>
        <div className="rounded-lg bg-emerald-50/70 p-3">
          <p className="text-xs font-semibold text-emerald-800">Đã xác nhận</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-900">
            {totalConfirmed}
          </p>
        </div>
        <div className="rounded-lg bg-[#e8f5f9] p-3">
          <p className="text-xs font-semibold text-[#002941]">Lời mời đang chờ</p>
          <p className="mt-1 text-xl font-extrabold text-[#002941]">
            {totalPendingOffers}
          </p>
        </div>
        <div className="rounded-lg bg-[#f4f8fa] p-3">
          <p className="text-xs font-semibold text-[#506b79]">Còn lại</p>
          <p className="mt-1 text-xl font-extrabold text-[#002941]">
            {totalRemaining}
          </p>
        </div>
      </div>

      {/* Candidate Application Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#002941]">
            Danh sách hồ sơ ứng viên ({visibleApplications.length})
          </h3>
        </div>

        {visibleApplications.length === 0 ? (
          <div
            role="status"
            className="rounded-xl border border-[#dce7ec] bg-white p-6 text-center text-sm text-[#506b79]"
          >
            Chưa có hồ sơ ứng tuyển.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {visibleApplications.map((app) => {
              const pos = positionById.get(app.positionId);
              const interview = interviewByAppId.get(app.id);
              const invitation = invitationByAppId.get(app.id);
              const statusMeta = APPLICATION_STATUS_META[app.status];
              const internalNote = 'internalNote' in app ? app.internalNote : undefined;
              const canSendInvitation = !invitation && (app.status === 'SUBMITTED' || app.status === 'PASSED') &&
                (!pos || (pos.status !== 'CANCELLED' && pos.status !== 'FILLED' && pos.activePlacementsCount < (pos.quota ?? 0)));

              return (
                <article
                  key={app.id}
                  data-testid={`company-app-card-${app.id}`}
                  className="flex flex-col justify-between rounded-xl border border-[#dce7ec] bg-white p-4 shadow-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-[#002941]">
                          {app.snapshot.fullName} ({app.snapshot.studentCode})
                        </h4>
                        <p className="text-xs text-[#5b8797]">
                          Ngành {app.snapshot.major}
                          {app.snapshot.gpa !== undefined
                            ? ` · GPA ${app.snapshot.gpa.toFixed(2)}`
                            : ''}{' '}
                          · {pos?.title ?? app.positionId}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {/* A-15: Priority badge is ONLY shown to ADMIN, NEVER to COMPANY */}
                        {viewerRole === 'ADMIN' && hasPriorityField(app) && (
                          <span className="rounded-md bg-[#eef5f7] px-2 py-0.5 text-xs font-bold text-[#002941]">
                            {app.priority}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.pillClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-[#334e5c]">
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#f4f8fa] px-2 py-0.5">
                        <Briefcase size={12} aria-hidden="true" />
                        CV: {app.snapshot.cvFileName}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#f4f8fa] px-2 py-0.5">
                        <Clock3 size={12} aria-hidden="true" />
                        Tiếp nhận: {formatDateTimeVi(app.activatedAt ?? app.submittedAt)}
                      </span>
                    </div>

                    {interview && (
                      <p className="mt-2.5 text-xs text-[#334e5c]">
                        <strong>Phỏng vấn:</strong>{' '}
                        {INTERVIEW_STATUS_LABELS[interview.status]} (
                        {formatDateTimeVi(interview.startAt)})
                        {interview.result
                          ? ` · Kết quả: ${INTERVIEW_RESULT_LABELS[interview.result]}`
                          : ''}
                      </p>
                    )}

                    {invitation && (
                      <p className="mt-2.5 text-xs text-[#334e5c]">
                        <strong>Lời mời:</strong> {INVITATION_STATUS_LABELS[invitation.status]}
                        {' · Hạn phản hồi: '}{formatDateTimeVi(invitation.expiresAt)}
                      </p>
                    )}

                    {internalNote && (
                      <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                        <strong>Ghi chú nội bộ:</strong> {internalNote}
                      </p>
                    )}
                  </div>

                  {viewerRole === 'COMPANY' && onTriggerAction && (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-[#edf2f4] pt-3 text-xs">
                      {app.status === 'SUBMITTED' && pos?.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() =>
                            onTriggerAction({
                              type: 'PROPOSE_INTERVIEW',
                              application: app,
                              position: pos,
                            })
                          }
                          className="rounded-lg border border-[#002941] px-2.5 py-1.5 font-bold text-[#002941] hover:bg-[#eef5f7]"
                        >
                          Đề xuất PV
                        </button>
                      )}
                      {interview?.status === 'RESCHEDULE_REQUESTED' && (nowMs === undefined || nowMs < Date.parse(interview.startAt)) && (
                        <button
                          type="button"
                          onClick={() => onTriggerAction({ type: 'COMPANY_RESCHEDULE', interview, application: app })}
                          className="rounded-lg border border-[#002941] px-2.5 py-1.5 font-bold text-[#002941] hover:bg-[#eef5f7]"
                        >
                          Xử lý đề nghị đổi ca
                        </button>
                      )}
                      {interview?.status === 'CONFIRMED' && (nowMs === undefined || nowMs >= Date.parse(interview.startAt)) && (
                        <button
                          type="button"
                          onClick={() =>
                            onTriggerAction({
                              type: 'RECORD_INTERVIEW_RESULT',
                              interview,
                              application: app,
                            })
                          }
                          className="rounded-lg border border-[#002941] px-2.5 py-1.5 font-bold text-[#002941] hover:bg-[#eef5f7]"
                        >
                          Ghi kết quả PV
                        </button>
                      )}
                      {canSendInvitation && (
                        <button
                          type="button"
                          onClick={() =>
                            onTriggerAction({
                              type: 'SEND_INVITATION',
                              application: app,
                              position: pos,
                            })
                          }
                          className="rounded-lg bg-[#002941] px-2.5 py-1.5 font-bold text-white hover:bg-[#003b5c]"
                        >
                          Gửi lời mời
                        </button>
                      )}
                      {(app.status === 'SUBMITTED' ||
                        app.status === 'INTERVIEWING' ||
                        app.status === 'PASSED') && (
                        <button
                          type="button"
                          onClick={() =>
                            onTriggerAction({
                              type: 'REJECT_APPLICATION',
                              application: app,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#9f2c2c]/50 px-2.5 py-1.5 font-bold text-[#9f2c2c] hover:bg-[#fff0ef]"
                        >
                          <XCircle size={13} aria-hidden="true" />
                          Từ chối đơn
                        </button>
                      )}
                      {invitation?.status === 'PENDING' && (nowMs === undefined || nowMs < Date.parse(invitation.expiresAt)) && (
                        <button
                          type="button"
                          onClick={() =>
                            onTriggerAction({
                              type: 'REVOKE_INVITATION',
                              invitation,
                              application: app,
                            })
                          }
                          className="rounded-lg border border-[#9f2c2c]/50 px-2.5 py-1.5 font-bold text-[#9f2c2c] hover:bg-[#fff0ef]"
                        >
                          Thu hồi lời mời
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmed Placements Summary (AC-PLC-01..03) */}
      {visiblePlacements.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-base font-bold text-[#002941]">
            Sinh viên đã xác nhận vị trí ({visiblePlacements.length})
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {visiblePlacements.map((plc) => {
              const pos = positionById.get(plc.positionId);
              const isSchoolAllocation = plc.source === 'SCHOOL_ALLOCATION';
              return (
                <div
                  key={plc.id}
                  data-testid={`placement-card-${plc.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs"
                >
                  <div>
                    <p className="inline-flex items-center gap-1.5 font-bold text-[#002941]">
                      {isSchoolAllocation ? (
                        <ShieldCheck size={15} aria-hidden="true" />
                      ) : (
                        <UserCheck size={15} aria-hidden="true" />
                      )}
                      Mã SV: {plc.studentId} · {pos?.title ?? plc.positionId}
                    </p>
                    <p className="mt-1 text-[#334e5c]">
                      Nguồn xác nhận:{' '}
                      <strong>
                        {isSchoolAllocation ? 'Trường phân bổ' : 'Lời mời doanh nghiệp'}
                      </strong>{' '}
                      · Lúc {formatDateTimeVi(plc.confirmedAt)}
                    </p>
                  </div>

                  {/* BR-PLC-005 / AC-PLC-03: Company CANNOT cancel SCHOOL_ALLOCATION */}
                  {viewerRole === 'COMPANY' &&
                    !isSchoolAllocation &&
                    onTriggerAction && (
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
                        className="rounded-lg border border-[#9f2c2c] bg-white px-3 py-1.5 font-bold text-[#9f2c2c] hover:bg-[#fff0ef]"
                      >
                        Hủy xác nhận
                      </button>
                    )}

                  {isSchoolAllocation && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-semibold text-[#002941]">
                      <Award size={13} aria-hidden="true" />
                      Quyết định cuối của Trường
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
