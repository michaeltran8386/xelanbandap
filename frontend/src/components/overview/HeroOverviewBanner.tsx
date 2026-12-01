import type {
  AdminOverviewSummary,
  OjtPeriod,
  PositionItem,
  StudentPeriodStatus,
  UserRole,
} from '@shared/contracts/ojt-contract';
import { CalendarDays, CheckCircle2, Clock, Users } from 'lucide-react';

export interface HeroOverviewBannerProps {
  role: UserRole;
  period: OjtPeriod | null;
  studentStatus?: StudentPeriodStatus;
  studentName?: string;
  studentCode?: string;
  adminOverview?: AdminOverviewSummary | null;
  positions?: PositionItem[];
}

const STUDENT_STATUS_META: Record<
  StudentPeriodStatus,
  { label: string; description: string; badgeClass: string }
> = {
  NOT_APPLIED: {
    label: 'Chưa ứng tuyển',
    description: 'Bạn có thể chọn tối đa 2 nguyện vọng (NV1 bắt buộc, NV2 tùy chọn) trong đợt này.',
    badgeClass: 'bg-slate-100 text-slate-700 ring-slate-300',
  },
  IN_PROGRESS: {
    label: 'Đang ứng tuyển',
    description: 'Hồ sơ của bạn đang trong quá trình xét duyệt, phỏng vấn hoặc chờ phản hồi lời mời.',
    badgeClass: 'bg-amber-50 text-amber-800 ring-amber-300',
  },
  PLACED: {
    label: 'Đã có vị trí',
    description: 'Chúc mừng! Bạn đã xác nhận vị trí thực tập chính thức cho đợt OJT này.',
    badgeClass: 'bg-emerald-50 text-emerald-800 ring-emerald-300',
  },
  AWAITING_SCHOOL: {
    label: 'Chờ trường xử lý',
    description: 'Các nguyện vọng đã kết thúc; Nhà trường sẽ hỗ trợ phân bổ vị trí phù hợp.',
    badgeClass: 'bg-rose-50 text-rose-800 ring-rose-300',
  },
};

function formatDateVi(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
}

export function HeroOverviewBanner({
  role,
  period,
  studentStatus = 'NOT_APPLIED',
  studentName,
  studentCode,
  adminOverview,
  positions = [],
}: HeroOverviewBannerProps) {
  const statusMeta = STUDENT_STATUS_META[studentStatus];
  const openCount = positions.filter((p) => p.status === 'OPEN').length;
  const filledCount = positions.filter((p) => p.status === 'FILLED').length;
  const pendingCount = positions.filter((p) => p.status === 'PENDING_APPROVAL').length;
  const totalQuota = positions.reduce((acc, p) => acc + (p.quota ?? 0), 0);

  return (
    <section
      aria-label="Tổng quan đợt OJT"
      className="rounded-2xl border border-slate-800 bg-slate-900 p-5 text-white shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-indigo-50 backdrop-blur-sm">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {period
                ? `${period.name} · ${formatDateVi(period.startAt)} – ${formatDateVi(period.endAt)}`
                : 'Đang tải thông tin đợt OJT...'}
            </span>
          </div>

          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            {role === 'STUDENT' &&
              `Xin chào${studentName ? `, ${studentName}` : ''}${studentCode ? ` (${studentCode})` : ''}`}
            {role === 'COMPANY' && 'Cổng Doanh nghiệp Tiếp nhận OJT'}
            {role === 'ADMIN' && 'Bảng điều phối & Phân bổ Sinh viên OJT'}
          </h1>

          {role === 'STUDENT' && (
            <p className="max-w-2xl text-sm text-indigo-100">{statusMeta.description}</p>
          )}
          {role === 'COMPANY' && (
            <p className="max-w-2xl text-sm text-indigo-100">
              Đăng tin tuyển dụng, đề xuất ca phỏng vấn không trùng lịch và gửi lời mời thực tập có hạn phản hồi.
            </p>
          )}
          {role === 'ADMIN' && (
            <p className="max-w-2xl text-sm text-indigo-100">
              Theo dõi 4 nhóm trạng thái sinh viên theo thời gian thực (AC-ADM-03) và duyệt tin tuyển dụng.
            </p>
          )}
        </div>

        {role === 'STUDENT' && (
          <div className="flex shrink-0 flex-col items-start gap-1.5 rounded-xl bg-white/10 p-3.5 backdrop-blur-sm lg:items-end">
            <span className="text-xs font-medium uppercase tracking-wider text-indigo-100">
              Trạng thái đợt hiện tại
            </span>
            <span
              data-testid="student-period-status-badge"
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${statusMeta.badgeClass}`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {statusMeta.label}
            </span>
          </div>
        )}
      </div>

      {role === 'ADMIN' && adminOverview && (
        <div
          data-testid="admin-kpi-grid"
          className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <div className="rounded-xl bg-white/12 p-3 backdrop-blur-sm">
            <div className="flex items-center justify-between text-xs text-indigo-100">
              <span>Chưa ứng tuyển</span>
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {adminOverview.counts.NOT_APPLIED}
            </p>
          </div>
          <div className="rounded-xl bg-white/12 p-3 backdrop-blur-sm">
            <div className="flex items-center justify-between text-xs text-indigo-100">
              <span>Đang ứng tuyển</span>
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {adminOverview.counts.IN_PROGRESS}
            </p>
          </div>
          <div className="rounded-xl bg-white/12 p-3 backdrop-blur-sm">
            <div className="flex items-center justify-between text-xs text-indigo-100">
              <span>Đã có vị trí</span>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {adminOverview.counts.PLACED}
            </p>
          </div>
          <div className="rounded-xl bg-white/12 p-3 backdrop-blur-sm">
            <div className="flex items-center justify-between text-xs text-indigo-100">
              <span>Chờ trường xử lý</span>
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {adminOverview.counts.AWAITING_SCHOOL}
            </p>
          </div>
        </div>
      )}

      {role === 'COMPANY' && (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-white/12 p-3 backdrop-blur-sm">
            <span className="text-xs text-indigo-100">Tin đang mở</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">{openCount}</p>
          </div>
          <div className="rounded-xl bg-white/12 p-3 backdrop-blur-sm">
            <span className="text-xs text-indigo-100">Chờ Admin duyệt</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">{pendingCount}</p>
          </div>
          <div className="rounded-xl bg-white/12 p-3 backdrop-blur-sm">
            <span className="text-xs text-indigo-100">Đã đủ chỗ</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">{filledCount}</p>
          </div>
          <div className="rounded-xl bg-white/12 p-3 backdrop-blur-sm">
            <span className="text-xs text-indigo-100">Tổng chỉ tiêu</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">{totalQuota}</p>
          </div>
        </div>
      )}
    </section>
  );
}
