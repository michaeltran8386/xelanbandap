import type {
  AdminOverviewSummary, OjtPeriod, PositionItem, StudentPeriodStatus, UserRole,
} from '@shared/contracts/ojt-contract';
import { BellRing, CalendarDays, CheckCircle2, Clock3, CircleHelp, Plus, Send, ShieldCheck } from 'lucide-react';

export interface HeroOverviewBannerProps {
  role: UserRole;
  period: OjtPeriod | null;
  studentStatus?: StudentPeriodStatus;
  studentName?: string;
  studentCode?: string;
  adminOverview?: AdminOverviewSummary | null;
  positions?: PositionItem[];
  onAdminAllocate?: () => void;
  onAdminAnnounce?: () => void;
  onCompanyCreatePosition?: () => void;
}

const STUDENT_STATUS_META = {
  NOT_APPLIED: {
    label: 'Chưa ứng tuyển', icon: Send,
    description: 'Chọn tối đa 2 nguyện vọng để bắt đầu hành trình thực tập của bạn.',
    detail: 'NV1 bắt buộc · NV2 tùy chọn',
  },
  IN_PROGRESS: {
    label: 'Đang ứng tuyển', icon: Clock3,
    description: 'Theo dõi hồ sơ, lịch phỏng vấn và lời mời thực tập của bạn tại đây.',
    detail: 'Kiểm tra lịch và phản hồi đúng hạn.',
  },
  PLACED: {
    label: 'Đã có vị trí', icon: CheckCircle2,
    description: 'Bạn đã xác nhận vị trí thực tập chính thức cho đợt OJT này.',
    detail: 'Vị trí thực tập đã được xác nhận.',
  },
  AWAITING_SCHOOL: {
    label: 'Chờ trường xử lý', icon: CircleHelp,
    description: 'Các nguyện vọng đã kết thúc. Nhà trường sẽ hỗ trợ phân bổ vị trí phù hợp.',
    detail: 'Theo dõi thông báo từ Nhà trường.',
  },
} satisfies Record<StudentPeriodStatus, { label: string; icon: typeof Clock3; description: string; detail: string }>;

function formatDateVi(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
}

export function HeroOverviewBanner({
  role, period, studentStatus = 'NOT_APPLIED', studentName, studentCode,
  adminOverview, positions = [], onAdminAllocate, onAdminAnnounce, onCompanyCreatePosition,
}: HeroOverviewBannerProps) {
  const status = STUDENT_STATUS_META[studentStatus];
  const StatusIcon = status.icon;
  const metrics = role === 'ADMIN' && adminOverview
    ? [
        ['Chưa ứng tuyển', adminOverview.counts.NOT_APPLIED],
        ['Đang ứng tuyển', adminOverview.counts.IN_PROGRESS],
        ['Đã có vị trí', adminOverview.counts.PLACED],
        ['Chờ trường xử lý', adminOverview.counts.AWAITING_SCHOOL],
      ] as const
    : role === 'COMPANY'
      ? [
          ['Tin đang mở', positions.filter((p) => p.status === 'OPEN').length],
          ['Chờ duyệt', positions.filter((p) => p.status === 'PENDING_APPROVAL').length],
          ['Đã đủ chỗ', positions.filter((p) => p.status === 'FILLED').length],
          ['Tổng chỉ tiêu', positions.reduce((sum, p) => sum + (p.quota ?? 0), 0)],
        ] as const
      : [];

  return (
    <section aria-label="Tổng quan đợt OJT" className="overview">
      <div className="overview-main">
        <div className="overview-copy">
          <h1>
            {role === 'STUDENT' && `Xin chào${studentName ? `, ${studentName}` : ''}.`}
            {role === 'COMPANY' && 'Không gian doanh nghiệp'}
            {role === 'ADMIN' && 'Điều phối thực tập OJT — Nhà trường'}
          </h1>
          {role === 'STUDENT' && studentCode && <p className="overview-identity">{studentCode} · Không gian sinh viên</p>}
          <p className="overview-description">
            {role === 'STUDENT' && status.description}
            {role === 'COMPANY' && 'Quản lý tin tuyển dụng, lịch phỏng vấn và lời mời thực tập.'}
            {role === 'ADMIN' && 'Theo dõi trạng thái sinh viên, duyệt tin và phân bổ vị trí thực tập.'}
          </p>
        </div>
        {role === 'ADMIN' && (onAdminAllocate || onAdminAnnounce) && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onAdminAllocate && (
              <button
                type="button"
                onClick={onAdminAllocate}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-[#002941] hover:bg-[#EEF5F7]"
              >
                <ShieldCheck size={16} aria-hidden="true" />
                Phân bổ sinh viên
              </button>
            )}
            {onAdminAnnounce && (
              <button
                type="button"
                onClick={onAdminAnnounce}
                className="inline-flex items-center gap-2 rounded-lg bg-[#B6DFED] px-4 py-2.5 text-sm font-bold text-[#002941] hover:bg-[#a1d4e6]"
              >
                <BellRing size={16} aria-hidden="true" />
                Gửi thông báo SV
              </button>
            )}
          </div>
        )}
        {role === 'COMPANY' && onCompanyCreatePosition && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onCompanyCreatePosition}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-[#002941] hover:bg-[#EEF5F7]"
            >
              <Plus size={16} aria-hidden="true" />
              Tạo tin tuyển dụng mới
            </button>
          </div>
        )}
        {role === 'STUDENT' && (
          <div className="overview-status">
            <StatusIcon size={22} aria-hidden="true" />
            <div>
              <span className="overview-status-label">Trạng thái đợt hiện tại</span>
              <strong data-testid="student-period-status-badge">{status.label}</strong>
              <p>{status.detail}</p>
            </div>
          </div>
        )}
      </div>
      <div className="overview-period">
        <span><CalendarDays size={16} aria-hidden="true" />{period?.name ?? 'Chưa có đợt OJT · Admin tạo đợt ở tab Đợt OJT'}</span>
        {period && <span className="overview-dates">{formatDateVi(period.startAt)} <span aria-hidden="true">—</span> {formatDateVi(period.endAt)}</span>}
      </div>
      {metrics.length > 0 && (
        <dl className="overview-metrics" data-testid={role === 'ADMIN' ? 'admin-kpi-grid' : undefined}>
          {metrics.map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}
        </dl>
      )}
    </section>
  );
}
