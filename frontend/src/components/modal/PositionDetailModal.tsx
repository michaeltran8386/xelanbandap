import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { ApplicationPriority, MajorCode, PositionItem } from '@shared/contracts/ojt-contract';
import { computeDeadlineUrgency, getStudentApplyDisableReason } from '../cards/PositionCardGrid';

export function OjtDialog({
  title, children, onClose, busy = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === ref.current && !busy) onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="ojt-dialog m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-white p-5 text-[#002941] shadow-2xl sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-xl sm:rounded-2xl sm:p-6"
    >
      <div className="mb-4 flex items-start justify-between gap-4 border-b border-[#DCE7EC]/60 pb-3">
        <h2 id={titleId} className="text-xl font-bold">{title}</h2>
        <button type="button" aria-label="Đóng" disabled={busy} onClick={onClose} className="rounded-lg px-3 py-1 text-[#506B79] hover:bg-[#EEF5F7] hover:text-[#002941]">✕</button>
      </div>
      {children}
    </dialog>
  );
}

interface PositionDetailModalProps {
  position: PositionItem;
  serverNow: string;
  studentMajor?: MajorCode;
  hasSubmitted?: boolean;
  applicationsClosed?: boolean;
  onSelectPreference?: (priority: ApplicationPriority) => void;
  onClose: () => void;
}

export function PositionDetailModal({
  position, serverNow, studentMajor, hasSubmitted = false, applicationsClosed = false, onSelectPreference, onClose,
}: PositionDetailModalProps) {
  const reasonId = useId();
  const deadline = computeDeadlineUrgency(position.deadlineAt, serverNow);
  const disabledReason = getStudentApplyDisableReason(position, studentMajor, deadline.isExpired, hasSubmitted, applicationsClosed);

  return (
    <OjtDialog title={position.title} onClose={onClose}>
      <div className="space-y-4 break-words text-sm">
        <p className="font-semibold">{position.companyName}</p>
        {position.description && <p className="whitespace-pre-wrap">{position.description}</p>}
        {position.requirements && <div><h3 className="font-bold">Yêu cầu</h3><p className="whitespace-pre-wrap">{position.requirements}</p></div>}
        {position.benefits && <div><h3 className="font-bold">Quyền lợi</h3><p className="whitespace-pre-wrap">{position.benefits}</p></div>}
        <dl className="grid gap-3 rounded-lg bg-[#eef5f7] p-3 sm:grid-cols-2">
          <div><dt className="font-bold">Chuyên ngành</dt><dd>{position.majors?.join(', ') || 'Chưa xác định'}</dd></div>
          <div><dt className="font-bold">Hình thức và địa điểm</dt><dd>{[position.workMode, position.location].filter(Boolean).join(' · ') || 'Chưa xác định'}</dd></div>
          <div><dt className="font-bold">Chỗ còn lại</dt><dd>{position.quota == null ? 'Chưa xác định' : `${Math.max(0, position.quota - position.activePlacementsCount)}/${position.quota}`}</dd></div>
          <div><dt className="font-bold">Hạn nộp</dt><dd>{deadline.formattedDeadline}</dd><dd className={deadline.isUrgentUnder72h ? 'font-semibold text-[#9f2c2c]' : ''}>{deadline.countdownLabel}</dd></div>
        </dl>
        {onSelectPreference && (
          <>
            {disabledReason && <p id={reasonId} className="text-[#9f2c2c]">{disabledReason}</p>}
            <div className="flex flex-wrap gap-2">
              {(['NV1', 'NV2'] as const).map((priority) => (
                <button key={priority} type="button" disabled={Boolean(disabledReason)} aria-describedby={disabledReason ? reasonId : undefined}
                  onClick={() => onSelectPreference(priority)} className="rounded-lg border border-[#002941] px-4 py-2 font-bold disabled:opacity-50">
                  Chọn {priority}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </OjtDialog>
  );
}
