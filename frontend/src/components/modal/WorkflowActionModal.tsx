import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  InterviewResultSchema,
  StudentProfileSnapshotSchema,
  type InvitationItem,
  type PositionItem,
  type StudentProfileSnapshot,
  type StudentStatusSummary,
} from '@shared/contracts/ojt-contract';
import type { OjtApiClient } from '../../api/ojt-client';
import type { StatusCardWorkflowTrigger } from '../cards/ApplicationStatusCards';
import { computeDeadlineUrgency } from '../cards/PositionCardGrid';
import { OjtDialog } from './PositionDetailModal';

export type WorkflowAction =
  | StatusCardWorkflowTrigger
  | { type: 'SUBMIT_APPLICATIONS'; nv1: PositionItem; nv2?: PositionItem; snapshot: StudentProfileSnapshot }
  | { type: 'ALLOCATE_STUDENT'; periodId: string; students: StudentStatusSummary[]; positions: PositionItem[] };

type WorkflowMethod = 'submitApplications' | 'updateInterview' | 'proposeInterviews' | 'sendInvitations' |
  'respondInvitation' | 'decideApplication' | 'allocateStudent' | 'cancelPlacement';

export type WorkflowClient = {
  [Method in WorkflowMethod]: (...args: Parameters<OjtApiClient[Method]>) => Promise<unknown>;
};

const titles: Record<WorkflowAction['type'], string> = {
  SUBMIT_APPLICATIONS: 'Kiểm tra và nộp nguyện vọng',
  CONFIRM_INTERVIEW: 'Xác nhận lịch phỏng vấn',
  REQUEST_RESCHEDULE: 'Đề nghị đổi ca phỏng vấn',
  PROPOSE_INTERVIEW: 'Đề xuất lịch phỏng vấn',
  COMPANY_RESCHEDULE: 'Xử lý đề nghị đổi ca',
  RECORD_INTERVIEW_RESULT: 'Ghi kết quả phỏng vấn',
  SEND_INVITATION: 'Gửi lời mời',
  ACCEPT_INVITATION: 'Nhận lời mời',
  DECLINE_INVITATION: 'Từ chối lời mời',
  REVOKE_INVITATION: 'Thu hồi lời mời',
  REJECT_APPLICATION: 'Từ chối đơn ứng tuyển',
  ALLOCATE_STUDENT: 'Phân bổ sinh viên',
  CANCEL_PLACEMENT: 'Hủy xác nhận',
};

const submitWarning = 'Sau khi nộp bạn không thể sửa hoặc rút đơn';
const acceptWarning = 'Nhận lời mời là quyết định cuối cùng; nguyện vọng còn lại sẽ bị hủy';
const hour = 60 * 60 * 1000;
const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

function localTime(value: string) {
  const date = new Date(`${value}+07:00`);
  if (!Number.isFinite(date.getTime())) throw new Error('Vui lòng nhập thời gian hợp lệ.');
  return date.toISOString();
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value));
}

interface WorkflowActionModalProps {
  action: WorkflowAction;
  client: WorkflowClient;
  serverNow: string;
  invitations?: ReadonlyArray<Pick<InvitationItem, 'positionId' | 'status'> & Partial<Pick<InvitationItem, 'expiresAt'>>>;
  onClose: () => void;
  onComplete: () => void;
}

function getActionKey(action: WorkflowAction) {
  if (action.type === 'SUBMIT_APPLICATIONS') {
    return JSON.stringify([action.type, action.snapshot.studentId, action.nv1.id, action.nv2?.id]);
  }
  if (action.type === 'ALLOCATE_STUDENT') return JSON.stringify([action.type, action.periodId]);
  if ('placement' in action) return JSON.stringify([action.type, action.placement.id]);
  if ('interview' in action) return JSON.stringify([action.type, action.interview.id]);
  if ('invitation' in action) return JSON.stringify([action.type, action.invitation.id]);
  return JSON.stringify([action.type, action.application.id]);
}

function getUnavailableReason(action: WorkflowAction, now: number) {
  if ('invitation' in action) {
    if (action.invitation.status !== 'PENDING') return 'Lời mời không còn chờ phản hồi.';
    if (now >= Date.parse(action.invitation.expiresAt)) return 'Lời mời đã hết hạn.';
  }
  if (!('interview' in action)) return null;

  const { interview } = action;
  const start = Date.parse(interview.startAt);
  if (action.type === 'CONFIRM_INTERVIEW' || action.type === 'REQUEST_RESCHEDULE') {
    if (interview.status !== 'PROPOSED') return 'Lịch phỏng vấn không còn chờ xác nhận.';
    if (action.type === 'REQUEST_RESCHEDULE') {
      if (now >= start - 24 * hour) return 'Đã quá thời hạn đề nghị đổi lịch (24 giờ trước phỏng vấn).';
      if (interview.rescheduleCount >= 1) return 'Bạn đã sử dụng lượt đề nghị đổi lịch cho đơn này.';
    } else if (now >= start) {
      return 'Ca phỏng vấn đã bắt đầu.';
    }
  }
  if (action.type === 'COMPANY_RESCHEDULE') {
    if (now >= start) return 'Không thể đổi ca đã bắt đầu.';
    if (!['PROPOSED', 'RESCHEDULE_REQUESTED', 'CONFIRMED'].includes(interview.status)) {
      return 'Ca phỏng vấn này không thể đổi lịch.';
    }
  }
  if (action.type === 'RECORD_INTERVIEW_RESULT') {
    if (interview.status !== 'CONFIRMED') return 'Chỉ ghi kết quả cho ca đã xác nhận.';
    if (now < start) return 'Chưa đến giờ phỏng vấn.';
  }
  return null;
}

export function WorkflowActionModal(props: WorkflowActionModalProps) {
  return <WorkflowActionForm key={getActionKey(props.action)} {...props} />;
}

function WorkflowActionForm({
  action, client, serverNow, invitations = [], onClose, onComplete,
}: WorkflowActionModalProps) {
  const [snapshot] = useState(() => action.type === 'SUBMIT_APPLICATIONS' ? structuredClone(action.snapshot) : null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const submitting = useRef(false);
  const idempotencyKey = useRef<string | null>(null);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [replaceSlot, setReplaceSlot] = useState(false);
  const [studentId, setStudentId] = useState('');
  const now = Date.parse(serverNow);
  const approval = action.type === 'SUBMIT_APPLICATIONS' ? submitWarning
    : action.type === 'ACCEPT_INVITATION' ? acceptWarning
    : action.type === 'RECORD_INTERVIEW_RESULT' ? 'Kết quả không thể sửa sau khi lưu'
    : null;
  const invalidCv = snapshot !== null &&
    (!StudentProfileSnapshotSchema.safeParse(snapshot).success || !/\.pdf$/i.test(snapshot.cvFileName));
  const protectedPlacement = action.type === 'CANCEL_PLACEMENT' && action.placement.source === 'SCHOOL_ALLOCATION';
  const replacingInterview = action.type === 'COMPANY_RESCHEDULE' &&
    (replaceSlot || action.interview.status !== 'RESCHEDULE_REQUESTED');
  const needsSlot = action.type === 'PROPOSE_INTERVIEW' || replacingInterview;
  const needsReason = action.type === 'REQUEST_RESCHEDULE' || action.type === 'DECLINE_INVITATION' ||
    action.type === 'REVOKE_INVITATION' || action.type === 'REJECT_APPLICATION' || action.type === 'CANCEL_PLACEMENT' ||
    replacingInterview;
  const reasonMinLength = action.type === 'REVOKE_INVITATION' || action.type === 'CANCEL_PLACEMENT' ? 1 : 10;
  const allocationCandidates = action.type === 'ALLOCATE_STUDENT'
    ? action.students.filter(({ periodStatus, activePlacement }) =>
        !activePlacement && (periodStatus === 'AWAITING_SCHOOL' || periodStatus === 'NOT_APPLIED'),
      ) : [];
  const allocationStudent = allocationCandidates.find(({ student }) => student.id === studentId)?.student;
  const allocationPositions = action.type === 'ALLOCATE_STUDENT'
    ? action.positions.filter((position) =>
        position.periodId === action.periodId && !!allocationStudent && position.majors?.includes(allocationStudent.major) &&
        ['OPEN', 'CLOSED', 'EXPIRED'].includes(position.status) && position.activePlacementsCount < (position.quota ?? 0),
      ) : [];
  const offerPosition = action.type === 'SEND_INVITATION' ? action.position : undefined;
  const pending = offerPosition ? invitations.filter((inv) =>
    inv.positionId === offerPosition.id && inv.status === 'PENDING' &&
    (!inv.expiresAt || Date.parse(inv.expiresAt) > now),
  ).length : 0;
  const remainingSlots = offerPosition?.quota === undefined ? undefined
    : Math.max(0, offerPosition.quota - offerPosition.activePlacementsCount);
  const overCapacity = remainingSlots !== undefined && remainingSlots > 0 && pending + 1 > remainingSlots;
  const earlyNv2 = action.type === 'SUBMIT_APPLICATIONS' && action.nv2?.deadlineAt && action.nv1.deadlineAt &&
    Date.parse(action.nv2.deadlineAt) < Date.parse(action.nv1.deadlineAt);
  const invalidPreference = action.type === 'SUBMIT_APPLICATIONS' && (
    action.nv1.id === action.nv2?.id || [action.nv1, action.nv2].some((position) => position && (
      position.periodId !== action.nv1.periodId || position.status !== 'OPEN' ||
      !position.majors?.includes(snapshot?.major ?? action.snapshot.major) || !position.deadlineAt ||
      Date.parse(position.deadlineAt) <= now || position.activePlacementsCount >= (position.quota ?? 0)
    ))
  );
  const unavailableReason = getUnavailableReason(action, now) ??
    (offerPosition?.status === 'CANCELLED' ? 'Vị trí đã bị hủy.'
      : offerPosition?.status === 'FILLED' || remainingSlots === 0 ? 'Vị trí đã hết chỗ.'
      : null);
  const disabled = busy || completed || unavailableReason !== null || invalidCv || invalidPreference ||
    (approval !== null && !confirmed) ||
    (needsReason && reason.trim().length < reasonMinLength) ||
    (action.type === 'ALLOCATE_STUDENT' && allocationPositions.length === 0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || protectedPlacement || submitting.current) return;
    const fields = new FormData(event.currentTarget);
    const read = (name: string) => String(fields.get(name) ?? '').trim();
    submitting.current = true;
    setBusy(true);
    setError('');

    try {
      const startAt = needsSlot ? localTime(read('start')) : '';
      const endAt = needsSlot ? localTime(read('end')) : '';
      const locationOrLink = read('location');
      if (needsSlot && (Date.parse(startAt) < now + 48 * hour || Date.parse(endAt) <= Date.parse(startAt) ||
        read('start').slice(0, 10) !== read('end').slice(0, 10) || locationOrLink.length < 3)) {
        throw new Error('Ca phỏng vấn phải bắt đầu sau ít nhất 48 giờ, kết thúc trong cùng ngày và có địa điểm hoặc liên kết.');
      }

      switch (action.type) {
        case 'SUBMIT_APPLICATIONS':
          if (!snapshot) throw new Error('Hồ sơ ứng tuyển chưa sẵn sàng.');
          idempotencyKey.current ??= crypto.randomUUID();
          await client.submitApplications({
            periodId: action.nv1.periodId,
            studentId: snapshot.studentId,
            nv1PositionId: action.nv1.id,
            nv2PositionId: action.nv2?.id,
            idempotencyKey: idempotencyKey.current,
          });
          break;
        case 'CONFIRM_INTERVIEW':
          await client.updateInterview(action.interview.id, { action: 'CONFIRM' });
          break;
        case 'REQUEST_RESCHEDULE':
          await client.updateInterview(action.interview.id, { action: 'REQUEST_RESCHEDULE', reason: reason.trim() });
          break;
        case 'PROPOSE_INTERVIEW':
          await client.proposeInterviews({ applicationIds: [action.application.id], startAt, endAt, locationOrLink });
          break;
        case 'COMPANY_RESCHEDULE':
          await client.updateInterview(action.interview.id, replacingInterview
            ? { action: 'COMPANY_RESCHEDULE', resolution: 'REPLACE', newStartAt: startAt, newEndAt: endAt, newLocationOrLink: locationOrLink, reason: reason.trim() }
            : { action: 'COMPANY_RESCHEDULE', resolution: 'KEEP', companyResponseNote: read('note') || undefined });
          break;
        case 'RECORD_INTERVIEW_RESULT':
          await client.updateInterview(action.interview.id, {
            action: 'RECORD_RESULT', result: InterviewResultSchema.parse(read('result')), evaluatorComment: read('note') || undefined,
          });
          break;
        case 'SEND_INVITATION': {
          const expiresAt = localTime(read('expires'));
          const duration = Date.parse(expiresAt) - now;
          if (duration < 24 * hour || duration > 7 * 24 * hour) {
            throw new Error('Hạn phản hồi phải cách thời điểm gửi từ 24 giờ đến 7 ngày.');
          }
          await client.sendInvitations({ applicationIds: [action.application.id], expiresAt, message: read('note') || undefined });
          break;
        }
        case 'ACCEPT_INVITATION':
          await client.respondInvitation(action.invitation.id, { action: 'ACCEPT' });
          break;
        case 'DECLINE_INVITATION':
        case 'REVOKE_INVITATION':
          await client.respondInvitation(action.invitation.id, {
            action: action.type === 'DECLINE_INVITATION' ? 'DECLINE' : 'REVOKE', reason: reason.trim(),
          });
          break;
        case 'REJECT_APPLICATION':
          await client.decideApplication(action.application.id, { action: 'REJECT', reason: reason.trim() });
          break;
        case 'ALLOCATE_STUDENT': {
          const positionId = read('position');
          if (!allocationPositions.some((position) => position.id === positionId)) {
            throw new Error('Vui lòng chọn vị trí phù hợp cho sinh viên.');
          }
          await client.allocateStudent({ periodId: action.periodId, studentId, positionId });
          break;
        }
        case 'CANCEL_PLACEMENT':
          await client.cancelPlacement(action.placement.id, { reason: reason.trim() });
          break;
      }
    } catch (caught) {
      submitting.current = false;
      if (active.current) {
        setError(caught instanceof Error ? caught.message : 'Thao tác thất bại. Hãy thử lại.');
        setBusy(false);
      }
      return;
    }

    if (active.current) {
      setCompleted(true);
      setBusy(false);
      onComplete();
    }
  }

  if (protectedPlacement) {
    return <OjtDialog title="Xác nhận do Trường phân bổ" onClose={onClose}><p>Trường đã xác nhận vị trí này.</p></OjtDialog>;
  }

  return (
    <OjtDialog title={titles[action.type]} onClose={onClose} busy={busy}>
      <form onSubmit={(event) => void submit(event)} aria-busy={busy} className="space-y-4 text-sm">
        {'interview' in action && (
          <div className="break-words">
            <p>{formatTime(action.interview.startAt)} – {formatTime(action.interview.endAt)} · {action.interview.locationOrLink}</p>
            {(action.type === 'CONFIRM_INTERVIEW' || action.type === 'REQUEST_RESCHEDULE') && (
              <p>Mốc tự động xác nhận {formatTime(new Date(Date.parse(action.interview.startAt) - 24 * hour).toISOString())}</p>
            )}
          </div>
        )}
        {'invitation' in action && (
          <div className="space-y-1 break-words">
            {action.type === 'ACCEPT_INVITATION' && action.position && <p>{action.position.title} · {action.position.companyName}</p>}
            <p>Hạn phản hồi {formatTime(action.invitation.expiresAt)}</p>
            {action.invitation.message && <p>{action.invitation.message}</p>}
            {action.type === 'ACCEPT_INVITATION' && <p>Vị trí có thể đủ người trước khi bạn phản hồi.</p>}
            {action.type === 'DECLINE_INVITATION' && <p>Quyết định từ chối không thể hoàn tác.</p>}
          </div>
        )}
        {action.type === 'SUBMIT_APPLICATIONS' && snapshot && (
          <>
            <ul className="space-y-1 rounded-lg bg-[#eef5f7] p-3">
              <li><strong>NV1</strong> · {action.nv1.title} · {action.nv1.companyName}</li>
              {action.nv2 && <li><strong>NV2</strong> · {action.nv2.title} · {action.nv2.companyName}</li>}
            </ul>
            {earlyNv2 && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">
              Hạn NV2 ({computeDeadlineUrgency(action.nv2?.deadlineAt, serverNow).formattedDeadline}) sớm hơn hạn NV1
              ({computeDeadlineUrgency(action.nv1.deadlineAt, serverNow).formattedDeadline}). NV2 có thể hết hạn trước khi được kích hoạt.
            </p>}
            <section className="rounded-lg border border-slate-200 p-3">
              <h3 className="font-bold">Hồ sơ lưu khi nộp</h3>
              <dl className="mt-2 grid gap-2 break-words sm:grid-cols-2">
                <div><dt className="font-semibold">Sinh viên</dt><dd>{snapshot.fullName} · {snapshot.studentCode}</dd></div>
                <div><dt className="font-semibold">Ngành và GPA</dt><dd>{snapshot.major} · {snapshot.gpa ?? 'Chưa có'}</dd></div>
                <div><dt className="font-semibold">Email</dt><dd>{snapshot.email}</dd></div>
                <div><dt className="font-semibold">Điện thoại</dt><dd>{snapshot.phone}</dd></div>
                <div><dt className="font-semibold">Kỹ năng</dt><dd>{snapshot.skills.join(', ') || 'Chưa có'}</dd></div>
                <div><dt className="font-semibold">CV</dt><dd>{snapshot.cvFileName} · {(snapshot.cvSizeBytes / 1024 / 1024).toFixed(2)} MB</dd></div>
              </dl>
            </section>
            {invalidCv && <p role="alert" className="text-[#9f2c2c]">Kiểm tra thông tin hồ sơ và CV. CV phải là PDF, tối đa 5 MB.</p>}
            {invalidPreference && <p role="alert" className="text-[#9f2c2c]">Có nguyện vọng không còn đủ điều kiện ứng tuyển. Hãy kiểm tra lại vị trí đã chọn.</p>}
          </>
        )}
        {action.type === 'COMPANY_RESCHEDULE' && (
          <>
            {action.interview.rescheduleReason && <p>Lý do sinh viên đề nghị đổi ca: {action.interview.rescheduleReason}</p>}
            {action.interview.status === 'RESCHEDULE_REQUESTED' && (
              <label className="block font-semibold">Phương án
                <select className={inputClass} value={replaceSlot ? 'REPLACE' : 'KEEP'} onChange={(event) => setReplaceSlot(event.target.value === 'REPLACE')}>
                  <option value="KEEP">Giữ ca hiện tại</option>
                  <option value="REPLACE">Đề xuất ca mới</option>
                </select>
              </label>
            )}
          </>
        )}
        {needsSlot && (
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 font-bold">Lịch phỏng vấn (giờ Việt Nam)</legend>
            <label>Bắt đầu<input className={inputClass} name="start" type="datetime-local" required /></label>
            <label>Kết thúc<input className={inputClass} name="end" type="datetime-local" required /></label>
            <label className="sm:col-span-2">Địa điểm hoặc liên kết<input className={inputClass} name="location" minLength={3} required /></label>
          </fieldset>
        )}
        {action.type === 'RECORD_INTERVIEW_RESULT' && (
          <label className="block">Kết quả
            <select className={inputClass} name="result" required defaultValue="">
              <option value="" disabled>Chọn kết quả</option>
              <option value="PASS">Đạt</option><option value="FAIL">Không đạt</option><option value="ABSENT">Vắng mặt</option>
            </select>
          </label>
        )}
        {action.type === 'SEND_INVITATION' && (
          <>
            {overCapacity && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">
              Đang có {pending} lời mời chờ cho {remainingSlots} chỗ còn lại. Sau khi gửi, số lời mời đang chờ sẽ vượt số chỗ còn lại.
            </p>}
            <label className="block">Hạn phản hồi (giờ Việt Nam)<input className={inputClass} name="expires" type="datetime-local" required /></label>
          </>
        )}
        {(action.type === 'SEND_INVITATION' || action.type === 'RECORD_INTERVIEW_RESULT' ||
          (action.type === 'COMPANY_RESCHEDULE' && !replacingInterview)) && (
          <label className="block">Ghi chú (tùy chọn)<textarea className={inputClass} name="note" rows={2} /></label>
        )}
        {needsReason && (
          <label className="block">Lý do{reasonMinLength > 1 && ' (ít nhất 10 ký tự)'}
            <textarea className={inputClass} name="reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} required />
          </label>
        )}
        {action.type === 'ALLOCATE_STUDENT' && (
          <>
            <label className="block">Sinh viên
              <select aria-label="Sinh viên" className={inputClass} value={studentId} onChange={(event) => setStudentId(event.target.value)} required>
                <option value="">Chọn sinh viên</option>
                {allocationCandidates.map(({ student }) => <option key={student.id} value={student.id}>{student.fullName} · {student.studentCode}</option>)}
              </select>
            </label>
            <label className="block">Vị trí
              <select aria-label="Vị trí" key={studentId} className={inputClass} name="position" required disabled={allocationPositions.length === 0}>
                <option value="">Chọn vị trí phù hợp chuyên ngành</option>
                {allocationPositions.map((position) => <option key={position.id} value={position.id}>{position.title} · {position.companyName}</option>)}
              </select>
            </label>
            {allocationStudent && allocationPositions.length === 0 && <p role="status">Không có vị trí phù hợp chuyên ngành của sinh viên này.</p>}
          </>
        )}
        {approval && (
          <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 font-semibold text-amber-900">
            <input className="mt-1" type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            {approval}
          </label>
        )}
        {unavailableReason && <p role="alert" className="text-[#9f2c2c]">{unavailableReason}</p>}
        {error && <p role="alert" className="text-[#9f2c2c]">{error}</p>}
        <div className="flex justify-end">
          <button type="submit" disabled={disabled} className="rounded-lg bg-[#002941] px-4 py-2 font-bold text-white disabled:opacity-50">
            {busy ? 'Đang xử lý…' : completed ? 'Đã xác nhận' : action.type === 'SUBMIT_APPLICATIONS' ? 'Nộp nguyện vọng' : 'Xác nhận'}
          </button>
        </div>
      </form>
    </OjtDialog>
  );
}
