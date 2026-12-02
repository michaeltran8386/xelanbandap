import type {
  InvitationItem,
  PlacementItem,
  PositionItem,
} from '@shared/contracts/ojt-contract';
import {
  Award,
  CalendarClock,
  CheckCircle2,
  MailCheck,
  MapPin,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ojtApiClient } from '../../api/ojt-client';
import type {
  AnyApplicationRecord,
  AnyInterviewRecord,
  StatusCardWorkflowTrigger,
} from '../cards/ApplicationStatusCards';
import { OjtDialog } from '../modal/PositionDetailModal';
import {
  formatDateTimeVi,
  fromVnDateTimeInput,
  INTERVIEW_RESULT_LABELS,
  INTERVIEW_STATUS_LABELS,
  INVITATION_STATUS_LABELS,
  toVnDateTimeInput,
} from '../shared/ojt-ui-helpers';

export interface CompanyInterviewsPlacementsTabProps {
  serverTime: string;
  positions: ReadonlyArray<PositionItem>;
  applications: ReadonlyArray<AnyApplicationRecord>;
  interviews: ReadonlyArray<AnyInterviewRecord>;
  invitations: ReadonlyArray<InvitationItem>;
  placements: ReadonlyArray<PlacementItem>;
  onTriggerAction: (trigger: StatusCardWorkflowTrigger) => void;
  onRefresh: () => Promise<void>;
}

export function CompanyInterviewsPlacementsTab({
  serverTime,
  positions,
  applications,
  interviews,
  invitations,
  placements,
  onTriggerAction,
  onRefresh,
}: CompanyInterviewsPlacementsTabProps) {
  const [extendingInv, setExtendingInv] = useState<InvitationItem | null>(null);
  const [newExpiresInput, setNewExpiresInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nowMs = Date.parse(serverTime);
  const positionById = useMemo(
    () => new Map(positions.map((p) => [p.id, p])),
    [positions],
  );
  const appById = useMemo(
    () => new Map(applications.map((a) => [a.id, a])),
    [applications],
  );

  const sortedInterviews = useMemo(
    () =>
      [...interviews].sort(
        (a, b) => Date.parse(a.startAt) - Date.parse(b.startAt),
      ),
    [interviews],
  );

  const sortedInvitations = useMemo(
    () =>
      [...invitations].sort(
        (a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt),
      ),
    [invitations],
  );

  const activePlacements = useMemo(
    () => placements.filter((p) => p.status === 'ACTIVE'),
    [placements],
  );

  const handleExtendInvitation = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!extendingInv) return;
    setBusy(true);
    setError(null);
    try {
      const iso = fromVnDateTimeInput(newExpiresInput);
      await ojtApiClient.respondInvitation(extendingInv.id, {
        action: 'EXTEND',
        newExpiresAt: iso,
      });
      setExtendingInv(null);
      await onRefresh();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Không thể gia hạn lời mời.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Interview Schedule Management */}
      <section
        aria-label="Quản lý lịch phỏng vấn"
        className="rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE7EC] pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#002941]">
              <CalendarClock size={17} aria-hidden="true" className="text-[#5B8797]" />
              Lịch Phỏng vấn &amp; Chấm kết quả ({sortedInterviews.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#5B8797]">
              Xử lý yêu cầu đổi ca của sinh viên trước khi tới giờ và ghi nhận kết quả Đạt / Không đạt / Vắng mặt sau phỏng vấn.
            </p>
          </div>
        </div>

        {sortedInterviews.length === 0 ? (
          <p className="mt-4 rounded-lg bg-[#F4F8FA] p-6 text-center text-xs text-[#5B8797]">
            Chưa có lịch phỏng vấn nào được đề xuất. Hãy vào tab Hồ sơ &amp; CV ứng viên để đề xuất ca phỏng vấn cho ứng viên đã nộp.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {sortedInterviews.map((iv) => {
              const pos = positionById.get(iv.positionId);
              const app = appById.get(iv.applicationId);
              const needsReschedule =
                iv.status === 'RESCHEDULE_REQUESTED' && nowMs < Date.parse(iv.startAt);
              const readyForResult =
                iv.status === 'CONFIRMED' && nowMs >= Date.parse(iv.startAt);

              return (
                <article
                  key={iv.id}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-xs ${
                    needsReschedule
                      ? 'border-[#FD6E6E] bg-[#FFF4F3]/40'
                      : 'border-[#DCE7EC] bg-white'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#002941]">
                          {app
                            ? `${app.snapshot.fullName} (${app.snapshot.studentCode})`
                            : iv.studentId}
                        </p>
                        <p className="text-[#5B8797]">
                          {pos?.title ?? iv.positionId}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                          needsReschedule
                            ? 'border-[#FD6E6E]/60 bg-[#FFF4F3] text-[#9F2C2C]'
                            : iv.status === 'COMPLETED'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-[#B6DFED] bg-[#EEF5F7] text-[#002941]'
                        }`}
                      >
                        {INTERVIEW_STATUS_LABELS[iv.status]}
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-1 text-[#334E5C]">
                      <p className="font-semibold tabular-nums">
                        {formatDateTimeVi(iv.startAt)} → {formatDateTimeVi(iv.endAt)}
                      </p>
                      <p className="inline-flex items-center gap-1 text-[#5B8797]">
                        <MapPin size={12} aria-hidden="true" />
                        {iv.locationOrLink}
                      </p>
                      {iv.rescheduleReason && (
                        <p className="mt-1 rounded bg-white p-2 text-[#9F2C2C]">
                          <strong>Lý do xin đổi ca:</strong> {iv.rescheduleReason}
                        </p>
                      )}
                      {iv.result && (
                        <p className="mt-1 font-bold text-[#002941]">
                          Kết quả PV: {INTERVIEW_RESULT_LABELS[iv.result]}
                        </p>
                      )}
                    </div>
                  </div>

                  {app && (needsReschedule || readyForResult) && (
                    <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-[#DCE7EC]/70 pt-2.5">
                      {needsReschedule && (
                        <button
                          type="button"
                          onClick={() =>
                            onTriggerAction({
                              type: 'COMPANY_RESCHEDULE',
                              interview: iv,
                              application: app,
                            })
                          }
                          className="rounded-lg border border-[#002941] bg-white px-3 py-1.5 font-bold text-[#002941] hover:bg-[#EEF5F7]"
                        >
                          Xử lý đổi ca
                        </button>
                      )}
                      {readyForResult && (
                        <button
                          type="button"
                          onClick={() =>
                            onTriggerAction({
                              type: 'RECORD_INTERVIEW_RESULT',
                              interview: iv,
                              application: app,
                            })
                          }
                          className="rounded-lg bg-[#002941] px-3 py-1.5 font-bold text-white hover:bg-[#003b5c]"
                        >
                          Ghi kết quả Đạt / Rớt
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Invitations & Confirmed Placements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-label="Lời mời thực tập đã gửi"
          className="rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs lg:col-span-6"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-[#002941]">
            <MailCheck size={17} aria-hidden="true" className="text-[#5B8797]" />
            Lời mời trúng tuyển đã gửi ({sortedInvitations.length})
          </h2>

          {sortedInvitations.length === 0 ? (
            <p className="mt-4 rounded-lg bg-[#F4F8FA] p-5 text-center text-xs text-[#5B8797]">
              Chưa có lời mời thực tập nào được phát hành.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {sortedInvitations.map((inv) => {
                const pos = positionById.get(inv.positionId);
                const app = appById.get(inv.applicationId);
                const isPending =
                  inv.status === 'PENDING' && nowMs < Date.parse(inv.expiresAt);
                return (
                  <article
                    key={inv.id}
                    className="rounded-xl border border-[#DCE7EC] bg-[#F4F8FA]/50 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#002941]">
                          {app
                            ? `${app.snapshot.fullName} (${app.snapshot.studentCode})`
                            : inv.studentId}
                        </p>
                        <p className="text-[#5B8797]">{pos?.title ?? inv.positionId}</p>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                          inv.status === 'ACCEPTED'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : inv.status === 'DECLINED' || inv.status === 'REVOKED'
                              ? 'border-[#FD6E6E]/50 bg-[#FFF4F3] text-[#9F2C2C]'
                              : 'border-[#B6DFED] bg-[#EEF5F7] text-[#002941]'
                        }`}
                      >
                        {INVITATION_STATUS_LABELS[inv.status]}
                      </span>
                    </div>

                    <p className="mt-2 text-[#334E5C]">
                      Hạn phản hồi: <strong>{formatDateTimeVi(inv.expiresAt)}</strong>
                    </p>
                    {inv.declineReason && (
                      <p className="mt-1 text-[#9F2C2C]">
                        Lý do SV từ chối: {inv.declineReason}
                      </p>
                    )}

                    {isPending && app && (
                      <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-[#DCE7EC] pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setExtendingInv(inv);
                            setNewExpiresInput(toVnDateTimeInput(inv.expiresAt));
                            setError(null);
                          }}
                          className="rounded-lg border border-[#002941] bg-white px-2.5 py-1 font-bold text-[#002941] hover:bg-[#EEF5F7]"
                        >
                          Gia hạn phản hồi
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onTriggerAction({
                              type: 'REVOKE_INVITATION',
                              invitation: inv,
                              application: app,
                            })
                          }
                          className="rounded-lg border border-[#9F2C2C]/60 bg-white px-2.5 py-1 font-bold text-[#9F2C2C] hover:bg-[#FFF4F3]"
                        >
                          Thu hồi lời mời
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section
          aria-label="Danh sách sinh viên đã chốt vị trí"
          className="rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs lg:col-span-6"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-[#002941]">
            <CheckCircle2 size={17} aria-hidden="true" className="text-emerald-700" />
            Sinh viên đã xác nhận vị trí ({activePlacements.length})
          </h2>

          {activePlacements.length === 0 ? (
            <p className="mt-4 rounded-lg bg-[#F4F8FA] p-5 text-center text-xs text-[#5B8797]">
              Chưa có sinh viên nào xác nhận vị trí chính thức.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {activePlacements.map((plc) => {
                const pos = positionById.get(plc.positionId);
                const app = appById.get(plc.applicationId ?? '');
                const isSchoolAllocation = plc.source === 'SCHOOL_ALLOCATION';
                return (
                  <article
                    key={plc.id}
                    data-testid={`placement-card-${plc.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 text-xs"
                  >
                    <div>
                      <p className="inline-flex items-center gap-1.5 font-bold text-[#002941]">
                        {isSchoolAllocation ? (
                          <Award size={14} aria-hidden="true" />
                        ) : (
                          <UserCheck size={14} aria-hidden="true" />
                        )}
                        {app
                          ? `${app.snapshot.fullName} (${app.snapshot.studentCode})`
                          : `Mã SV: ${plc.studentId}`}
                      </p>
                      <p className="mt-1 text-[#334E5C]">
                        {pos?.title ?? plc.positionId} ·{' '}
                        <strong>
                          {isSchoolAllocation
                            ? 'Trường phân bổ'
                            : 'Lời mời doanh nghiệp'}
                        </strong>
                        {' · '}
                        {formatDateTimeVi(plc.confirmedAt)}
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
                        className="rounded-lg border border-[#9F2C2C] bg-white px-3 py-1.5 font-bold text-[#9F2C2C] hover:bg-[#FFF4F3]"
                      >
                        Hủy xác nhận
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-semibold text-[#002941]">
                        <Award size={12} aria-hidden="true" />
                        Quyết định cuối của Trường
                      </span>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {extendingInv && (
        <OjtDialog
          title="Gia hạn hạn phản hồi lời mời"
          onClose={() => setExtendingInv(null)}
          busy={busy}
        >
          <form onSubmit={(e) => void handleExtendInvitation(e)} className="space-y-4 text-sm">
            <label className="block text-xs font-bold text-[#334E5C]">
              Hạn phản hồi mới (giờ Việt Nam)
              <input
                type="datetime-local"
                required
                value={newExpiresInput}
                onChange={(e) => setNewExpiresInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-sm text-[#002941]"
              />
            </label>
            {error && (
              <p role="alert" className="text-xs font-semibold text-[#9F2C2C]">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExtendingInv(null)}
                className="rounded-lg border border-[#DCE7EC] px-3.5 py-2 text-xs font-bold text-[#334E5C]"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#002941] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {busy ? 'Đang lưu…' : 'Cập nhật hạn'}
              </button>
            </div>
          </form>
        </OjtDialog>
      )}
    </div>
  );
}
