import type {
  InvitationItem,
  NotificationItem,
  PlacementItem,
  PositionItem,
  StudentProfile,
} from '@shared/contracts/ojt-contract';
import {
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Compass,
  Eye,
  FileText,
  MailCheck,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  ApplicationStatusCards,
  type AnyApplicationRecord,
  type AnyInterviewRecord,
  type StatusCardWorkflowTrigger,
} from '../cards/ApplicationStatusCards';
import { NotificationFeedCard } from '../shared/NotificationFeedCard';
import { formatDateTimeVi } from '../shared/ojt-ui-helpers';

export interface StudentDashboardTabProps {
  student: StudentProfile | null;
  serverTime: string;
  hasSubmitted: boolean;
  positions: ReadonlyArray<PositionItem>;
  applications: ReadonlyArray<AnyApplicationRecord>;
  interviews: ReadonlyArray<AnyInterviewRecord>;
  invitations: ReadonlyArray<InvitationItem>;
  placements: ReadonlyArray<PlacementItem>;
  notifications: ReadonlyArray<NotificationItem>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onTriggerAction: (trigger: StatusCardWorkflowTrigger) => void;
  onOpenDiscovery: () => void;
  onOpenProfileForm: () => void;
  onInspectSnapshot: () => void;
}

export function StudentDashboardTab({
  student,
  serverTime,
  hasSubmitted,
  positions,
  applications,
  interviews,
  invitations,
  placements,
  notifications,
  onMarkNotificationRead,
  onTriggerAction,
  onOpenDiscovery,
  onOpenProfileForm,
  onInspectSnapshot,
}: StudentDashboardTabProps) {
  const nowMs = Date.parse(serverTime);
  const positionById = new Map(positions.map((p) => [p.id, p]));
  const applicationById = new Map(applications.map((a) => [a.id, a]));

  const pendingInterviews = interviews.filter(
    (iv) => iv.status === 'PROPOSED' && nowMs < Date.parse(iv.startAt),
  );
  const pendingInvitations = invitations.filter(
    (inv) => inv.status === 'PENDING' && nowMs < Date.parse(inv.expiresAt),
  );
  const urgentCount = pendingInterviews.length + pendingInvitations.length;

  const submittedSnapshot = applications[0]?.snapshot ?? student;

  return (
    <div className="space-y-6">
      {/* Urgent Action Strip */}
      {hasSubmitted ? (
        urgentCount > 0 && (
          <section aria-labelledby="student-actions-title" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="student-actions-title"
                  className="text-lg font-bold tracking-tight text-[#002941]"
                >
                  Việc cần bạn xử lý
                </h2>
                <p className="text-xs text-[#5B8797]">
                  Phản hồi lịch phỏng vấn hoặc lời mời trúng tuyển trước thời hạn để không bỏ lỡ cơ hội.
                </p>
              </div>
              <span className="rounded-full bg-[#B6DFED] px-3 py-1 text-xs font-bold text-[#002941] tabular-nums">
                {urgentCount} việc cần xem
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {pendingInterviews.map((iv) => {
                const app = applicationById.get(iv.applicationId);
                const pos = positionById.get(iv.positionId);
                const canReschedule =
                  iv.rescheduleCount < 1 &&
                  nowMs < Date.parse(iv.startAt) - 24 * 60 * 60 * 1000;
                return (
                  <article
                    key={iv.id}
                    className="flex flex-col justify-between rounded-xl border border-[#FD6E6E]/60 bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-start gap-3">
                      <div className="rounded-lg bg-[#FFF4F3] p-2.5 text-[#9F2C2C]">
                        <CalendarClock size={20} aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="inline-block rounded bg-[#FFF4F3] px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-[#9F2C2C]">
                          Cần xác nhận trước T-24h
                        </span>
                        <h3 className="mt-1.5 text-sm font-bold text-[#002941]">
                          Lịch phỏng vấn · {pos?.title ?? 'Vị trí OJT'}
                          {pos?.companyName ? ` (${pos.companyName})` : ''}
                        </h3>
                        <p className="mt-1 text-xs text-[#334E5C]">
                          {formatDateTimeVi(iv.startAt)} · {iv.locationOrLink}
                        </p>
                      </div>
                    </div>
                    {app && (
                      <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#DCE7EC]/60 pt-3">
                        {canReschedule && (
                          <button
                            type="button"
                            onClick={() =>
                              onTriggerAction({
                                type: 'REQUEST_RESCHEDULE',
                                interview: iv,
                                application: app,
                              })
                            }
                            className="rounded-lg border border-[#002941] bg-white px-3 py-1.5 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7]"
                          >
                            Đề nghị đổi ca
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onTriggerAction({
                              type: 'CONFIRM_INTERVIEW',
                              interview: iv,
                              application: app,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#002941] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#003b5c]"
                        >
                          <CheckCircle2 size={13} aria-hidden="true" />
                          Xác nhận lịch
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}

              {pendingInvitations.map((inv) => {
                const app = applicationById.get(inv.applicationId);
                const pos = positionById.get(inv.positionId);
                return (
                  <article
                    key={inv.id}
                    className="flex flex-col justify-between rounded-xl border border-[#B6DFED] bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-start gap-3">
                      <div className="rounded-lg bg-[#EEF5F7] p-2.5 text-[#002941]">
                        <MailCheck size={20} aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="inline-block rounded bg-[#B6DFED]/60 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-[#002941]">
                          Lời mời trúng tuyển · Chờ phản hồi
                        </span>
                        <h3 className="mt-1.5 text-sm font-bold text-[#002941]">
                          {pos?.title ?? 'Vị trí OJT'}
                          {pos?.companyName ? ` · ${pos.companyName}` : ''}
                        </h3>
                        <p className="mt-1 text-xs text-[#334E5C]">
                          Hạn phản hồi: <strong>{formatDateTimeVi(inv.expiresAt)}</strong>
                        </p>
                        {inv.message && (
                          <p className="mt-1 line-clamp-2 text-xs text-[#5B8797]">
                            {inv.message}
                          </p>
                        )}
                      </div>
                    </div>
                    {app && (
                      <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#DCE7EC]/60 pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            onTriggerAction({
                              type: 'DECLINE_INVITATION',
                              invitation: inv,
                              application: app,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#9F2C2C] bg-white px-3 py-1.5 text-xs font-bold text-[#9F2C2C] hover:bg-[#FFF4F3]"
                        >
                          <XCircle size={13} aria-hidden="true" />
                          Từ chối doanh nghiệp
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onTriggerAction({
                              type: 'ACCEPT_INVITATION',
                              invitation: inv,
                              application: app,
                              position: pos,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#002941] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#003b5c]"
                        >
                          <CheckCircle2 size={13} aria-hidden="true" />
                          Nhận lời mời
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )
      ) : (
        <section
          aria-label="Hướng dẫn bắt đầu ứng tuyển"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#B6DFED] bg-[#EEF5F7] px-5 py-4"
        >
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#002941]">
              Bạn chưa điền form &amp; gửi hồ sơ cho đợt OJT này
            </h2>
            <p className="text-xs text-[#334E5C]">
              Hãy xem danh sách doanh nghiệp đối tác, chọn tối đa 2 nguyện vọng (NV1 bắt buộc, NV2 tùy chọn) rồi kiểm tra CV trước khi nộp.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenProfileForm}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#002941] bg-white px-3.5 py-2 text-xs font-bold text-[#002941] hover:bg-[#F4F8FA]"
            >
              <FileText size={14} aria-hidden="true" />
              Kiểm tra Form &amp; CV
            </button>
            <button
              type="button"
              onClick={onOpenDiscovery}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#002941] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#003b5c]"
            >
              <Compass size={14} aria-hidden="true" />
              Xem Doanh nghiệp &amp; Vị trí
            </button>
          </div>
        </section>
      )}

      {/* Main 2-Column Workspace: 8 cols Progress / 4 cols Notifications & Snapshot */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ApplicationStatusCards
            viewerRole="STUDENT"
            applications={applications}
            positions={positions}
            interviews={interviews}
            invitations={invitations}
            placements={placements}
            serverNow={serverTime}
            onTriggerAction={onTriggerAction}
          />
        </div>

        <aside className="space-y-5 lg:col-span-4">
          <NotificationFeedCard
            title="Thông báo từ Nhà trường & DN"
            subtitle="Theo dõi lịch phỏng vấn, kết quả xét tuyển và nhắc hạn từ Trường."
            notifications={notifications}
            onMarkRead={onMarkNotificationRead}
          />

          {submittedSnapshot && (
            <section
              aria-label="Hồ sơ và File CV của sinh viên"
              className="rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#002941]">
                  <Briefcase size={16} aria-hidden="true" className="text-[#5B8797]" />
                  {hasSubmitted ? 'Hồ sơ bản chụp lúc nộp' : 'Hồ sơ & CV của bạn'}
                </h2>
                {hasSubmitted && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                    <ShieldCheck size={11} aria-hidden="true" />
                    Đã khóa
                  </span>
                )}
              </div>

              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#5B8797]">Họ và tên</dt>
                  <dd className="font-bold text-[#002941]">{submittedSnapshot.fullName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#5B8797]">MSSV · Ngành</dt>
                  <dd className="font-semibold text-[#002941]">
                    {submittedSnapshot.studentCode} · {submittedSnapshot.major}
                  </dd>
                </div>
                {submittedSnapshot.gpa !== undefined && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5B8797]">GPA tích lũy</dt>
                    <dd className="font-bold text-[#002941] tabular-nums">
                      {submittedSnapshot.gpa.toFixed(2)} / 4.00
                    </dd>
                  </div>
                )}
              </dl>

              <div className="mt-3 rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText
                      size={16}
                      aria-hidden="true"
                      className="shrink-0 text-[#9F2C2C]"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#002941]">
                        {submittedSnapshot.cvFileName}
                      </p>
                      <p className="text-[11px] text-[#5B8797] tabular-nums">
                        PDF · {(submittedSnapshot.cvSizeBytes / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onInspectSnapshot}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#DCE7EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#002941] hover:bg-[#EEF5F7]"
                  >
                    <Eye size={13} aria-hidden="true" />
                    Xem CV
                  </button>
                </div>
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
