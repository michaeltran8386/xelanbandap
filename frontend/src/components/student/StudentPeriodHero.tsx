import type {
  NotificationItem,
  OjtPeriod,
  PlacementItem,
  PositionItem,
  StudentPeriodStatus,
} from '@shared/contracts/ojt-contract';
import { CalendarClock, Compass, FileText, PartyPopper, RefreshCcw, School } from 'lucide-react';
import type { AnyApplicationRecord } from '../cards/ApplicationStatusCards';
import { formatDateTimeVi } from '../shared/ojt-ui-helpers';

export interface StudentPeriodHeroProps {
  periodStatus: StudentPeriodStatus;
  activePeriod: OjtPeriod | null;
  serverTime: string;
  applications: ReadonlyArray<AnyApplicationRecord>;
  placements: ReadonlyArray<PlacementItem>;
  positions: ReadonlyArray<PositionItem>;
  notifications: ReadonlyArray<NotificationItem>;
  onOpenDiscovery: () => void;
  onOpenProfileForm: () => void;
}

const ACTIVE = ['WAITING', 'SUBMITTED', 'INTERVIEWING', 'PASSED', 'OFFERED'];

function countdown(endAt: string, serverTime: string): string | null {
  const ms = Date.parse(endAt) - Date.parse(serverTime);
  if (ms <= 0) return null;
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  if (days > 0) return `còn ${days} ngày ${hours} giờ`;
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  return `còn ${hours} giờ ${minutes} phút`;
}

type StepState = 'done' | 'now' | 'fail' | 'todo';

/**
 * SV-00: answers "what do I do now?" for each period status, with the deadline and the
 * NV1 → NV2 → school allocation journey so students know what happens if they fail.
 */
export function StudentPeriodHero({
  periodStatus,
  activePeriod,
  serverTime,
  applications,
  placements,
  positions,
  notifications,
  onOpenDiscovery,
  onOpenProfileForm,
}: StudentPeriodHeroProps) {
  const left = activePeriod ? countdown(activePeriod.endAt, serverTime) : null;
  const periodOpen = left !== null;
  const canResubmit = periodStatus === 'AWAITING_SCHOOL' && periodOpen;
  const positionById = new Map(positions.map((p) => [p.id, p]));

  // Latest round of preferences (a resubmission creates a new NV1/NV2 pair).
  const latest = [...applications].sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
  const priorityOf = (a: AnyApplicationRecord) => ('priority' in a ? a.priority : undefined);
  const nv1 = latest.find((a) => priorityOf(a) === 'NV1');
  const nv2 = latest.find((a) => priorityOf(a) === 'NV2' && (!nv1 || a.submittedAt === nv1.submittedAt));
  const placement = placements.find((p) => p.status === 'ACTIVE');
  const placementNote = placement
    ? notifications.find((n) => n.entityId === placement.id && n.recipientRole === 'STUDENT')
    : undefined;

  const appState = (app: AnyApplicationRecord | undefined): StepState => {
    if (!app) return 'todo';
    if (app.status === 'ACCEPTED') return 'done';
    if (ACTIVE.includes(app.status)) return app.status === 'WAITING' ? 'todo' : 'now';
    return 'fail';
  };
  const appLabel = (app: AnyApplicationRecord | undefined, fallback: string): string => {
    if (!app) return fallback;
    const pos = positionById.get(app.positionId);
    return pos ? `${pos.companyName} · ${pos.title}` : 'Vị trí đã chọn';
  };

  const steps: Array<{ label: string; detail: string; state: StepState }> = [
    {
      label: 'Nộp nguyện vọng',
      detail: nv1 ? `Đã nộp ${formatDateTimeVi(nv1.submittedAt)}` : activePeriod ? `Hạn ${formatDateTimeVi(activePeriod.endAt)}` : '',
      state: nv1 ? 'done' : !activePeriod ? 'todo' : periodOpen ? 'now' : 'fail',
    },
    { label: 'NV1', detail: appLabel(nv1, 'Bắt buộc'), state: appState(nv1) },
    {
      label: 'NV2',
      detail: nv2 ? `${appLabel(nv2, '')}${nv2.status === 'WAITING' ? ' · chờ kết quả NV1' : ''}` : 'Không đăng ký',
      state: appState(nv2),
    },
    {
      label: 'Nhà trường xếp chỗ',
      detail: placement?.source === 'SCHOOL_ALLOCATION' ? 'Đã xếp chỗ' : 'Nếu rớt cả hai hoặc không nộp',
      state: placement?.source === 'SCHOOL_ALLOCATION' ? 'done' : periodStatus === 'AWAITING_SCHOOL' && !canResubmit ? 'now' : 'todo',
    },
  ];

  let tone = 'border-[#B6DFED] bg-[#EEF5F7]';
  let icon = <Compass size={22} aria-hidden="true" />;
  let heading: string;
  let body: string;
  let primary: { label: string; onClick: () => void } | null = null;
  let secondary: { label: string; onClick: () => void } | null = null;

  if (!activePeriod) {
    icon = <CalendarClock size={22} aria-hidden="true" />;
    heading = 'Nhà trường chưa mở đợt OJT';
    body = 'Khi Nhà trường mở đợt, bạn sẽ nhận thông báo và có thể chọn nguyện vọng tại đây.';
    secondary = { label: 'Kiểm tra hồ sơ & CV', onClick: onOpenProfileForm };
  } else if (periodStatus === 'PLACED') {
    tone = 'border-emerald-200 bg-emerald-50';
    icon = <PartyPopper size={22} aria-hidden="true" />;
    heading = 'Bạn đã có vị trí thực tập';
    body = placementNote?.message ??
      (placement?.source === 'SCHOOL_ALLOCATION'
        ? 'Nhà trường đã phân bổ vị trí cho bạn. Theo dõi thông báo để nhận lịch bắt đầu.'
        : 'Bạn đã nhận lời mời thực tập. Theo dõi thông báo để nhận lịch bắt đầu.');
  } else if (canResubmit) {
    tone = 'border-amber-200 bg-amber-50';
    icon = <RefreshCcw size={22} aria-hidden="true" />;
    heading = 'NV1 và NV2 chưa thành công, bạn vẫn có thể nộp bổ sung';
    body = `Đợt còn mở nên bạn được chọn nguyện vọng mới ở vị trí khác. Nếu không nộp, Nhà trường sẽ xếp chỗ sau khi đợt kết thúc nhận NV (${activePeriod ? formatDateTimeVi(activePeriod.endAt) : ''}).`;
    primary = { label: 'Chọn nguyện vọng bổ sung', onClick: onOpenDiscovery };
  } else if (periodStatus === 'AWAITING_SCHOOL') {
    tone = 'border-[#FD6E6E]/40 bg-[#FFF4F3]';
    icon = <School size={22} aria-hidden="true" />;
    heading = 'Nhà trường đang xếp chỗ thực tập cho bạn';
    body = 'Phòng QHDN ưu tiên doanh nghiệp cùng ngành còn chỗ, sau đó đến khác ngành hoặc FAcademy. Bạn sẽ nhận thông báo ngay khi có kết quả.';
  } else if (periodStatus === 'IN_PROGRESS') {
    icon = <CalendarClock size={22} aria-hidden="true" />;
    heading = 'Hồ sơ của bạn đang được doanh nghiệp xét';
    body = nv2?.status === 'WAITING'
      ? 'NV2 chỉ được gửi đi khi NV1 kết thúc không thành công. Xác nhận lịch phỏng vấn và lời mời trước hạn để không lỡ cơ hội.'
      : 'Xác nhận lịch phỏng vấn và lời mời trước hạn để không lỡ cơ hội.';
  } else if (periodOpen) {
    heading = 'Bạn chưa nộp nguyện vọng cho đợt này';
    body = 'Chọn NV1 (bắt buộc) và NV2 (tùy chọn), kiểm tra CV PDF rồi nộp. Không nộp, bạn sẽ được Nhà trường xếp chỗ sau hạn.';
    primary = { label: 'Xem doanh nghiệp & vị trí', onClick: onOpenDiscovery };
    secondary = { label: 'Kiểm tra hồ sơ & CV', onClick: onOpenProfileForm };
  } else {
    icon = <School size={22} aria-hidden="true" />;
    heading = 'Đợt đã hết hạn nộp nguyện vọng';
    body = 'Bạn chưa nộp form nên Nhà trường sẽ xếp chỗ dựa trên CV học vụ. Bạn sẽ nhận thông báo khi có kết quả.';
  }

  const dot: Record<StepState, string> = {
    done: 'bg-emerald-600',
    now: 'bg-[#002941] ring-4 ring-[#B6DFED]',
    fail: 'bg-[#D64545]',
    todo: 'bg-[#DCE7EC]',
  };

  return (
    <section aria-labelledby="sv-hero-title" className={`rounded-xl border p-5 sm:p-6 ${tone}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#334E5C]">
        <span>{activePeriod?.name ?? 'Đợt OJT'}</span>
        <span className="rounded-full bg-white px-3 py-1 text-[#002941] tabular-nums">
          {!activePeriod ? 'Chưa có đợt' : left ? `Hạn nộp NV ${left}` : 'Đã hết hạn nộp NV'}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-white p-2.5 text-[#002941]">{icon}</span>
            <div>
              <h2 id="sv-hero-title" className="text-lg font-bold text-[#002941] sm:text-xl">{heading}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#334E5C]">{body}</p>
            </div>
          </div>
          {(primary || secondary) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {primary && (
                <button
                  type="button"
                  onClick={primary.onClick}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#002941] px-4 text-sm font-bold text-white hover:bg-[#003b5c]"
                >
                  <Compass size={16} aria-hidden="true" /> {primary.label}
                </button>
              )}
              {secondary && (
                <button
                  type="button"
                  onClick={secondary.onClick}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#002941] bg-white px-4 text-sm font-bold text-[#002941]"
                >
                  <FileText size={16} aria-hidden="true" /> {secondary.label}
                </button>
              )}
            </div>
          )}
        </div>
        <ol aria-label="Hành trình trong đợt" className="space-y-3 border-l-2 border-[#DCE7EC] pl-5 lg:col-span-5">
          {steps.map((step) => (
            <li key={step.label} className="relative">
              <span className={`absolute top-1 -left-[27px] h-3 w-3 rounded-full ${dot[step.state]}`} aria-hidden="true" />
              <p className={`text-sm font-bold ${step.state === 'fail' ? 'text-[#9F2C2C]' : 'text-[#002941]'}`}>
                {step.label}
                {step.state === 'fail' && <span className="font-semibold"> · không thành công</span>}
              </p>
              {step.detail && <p className="text-xs text-[#5B8797]">{step.detail}</p>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
