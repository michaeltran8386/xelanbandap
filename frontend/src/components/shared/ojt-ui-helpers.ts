import type {
  ApplicationEndReason,
  ApplicationStatus,
  CompanyProfile,
  InterviewResult,
  InterviewStatus,
  InvitationStatus,
  MajorCode,
  NotificationItem,
  OjtPeriod,
  PositionItem,
  PositionStatus,
  StudentPeriodStatus,
  WorkMode,
} from '@shared/contracts/ojt-contract';
import { INITIAL_OJT_SEED } from '@shared/seed/ojt-seed-data';

export const MAJOR_LABELS: Record<MajorCode, string> = {
  KTPM: 'Kỹ thuật phần mềm (KTPM)',
  ATTT: 'An toàn thông tin (ATTT)',
  AI: 'Trí tuệ nhân tạo (AI)',
};

export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  ONSITE: 'Onsite',
  HYBRID: 'Hybrid',
  REMOTE: 'Remote',
};

export const POSITION_STATUS_META: Record<
  PositionStatus,
  { label: string; badgeClass: string }
> = {
  DRAFT: {
    label: 'Bản nháp',
    badgeClass: 'border-[#DCE7EC] bg-[#EEF5F7] text-[#5B8797]',
  },
  PENDING_APPROVAL: {
    label: 'Chờ duyệt',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  REJECTED: {
    label: 'Bị từ chối',
    badgeClass: 'border-[#FD6E6E]/40 bg-[#FFF4F3] text-[#9F2C2C]',
  },
  OPEN: {
    label: 'Đang mở',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  EXPIRED: {
    label: 'Hết hạn nộp',
    badgeClass: 'border-[#DCE7EC] bg-[#EEF5F7] text-[#5B8797]',
  },
  CLOSED: {
    label: 'Đã đóng sớm',
    badgeClass: 'border-[#DCE7EC] bg-[#EEF5F7] text-[#5B8797]',
  },
  FILLED: {
    label: 'Đã đủ chỗ',
    badgeClass: 'border-[#B6DFED] bg-[#EEF5F7] text-[#002941]',
  },
  CANCELLED: {
    label: 'Đã hủy',
    badgeClass: 'border-[#FD6E6E]/40 bg-[#FFF4F3] text-[#9F2C2C]',
  },
};

export const STUDENT_PERIOD_META: Record<
  StudentPeriodStatus,
  { label: string; badgeClass: string; description: string }
> = {
  NOT_APPLIED: {
    label: 'Chưa ứng tuyển',
    badgeClass: 'border-[#DCE7EC] bg-[#EEF5F7] text-[#506B79]',
    description: 'Chưa nộp nguyện vọng',
  },
  IN_PROGRESS: {
    label: 'Đang ứng tuyển',
    badgeClass: 'border-[#B6DFED] bg-[#B6DFED]/35 text-[#002941]',
    description: 'Có đơn NV1/NV2 đang xử lý',
  },
  PLACED: {
    label: 'Đã có vị trí',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    description: 'Đã xác nhận vị trí thực tập',
  },
  AWAITING_SCHOOL: {
    label: 'Chờ trường xử lý',
    badgeClass: 'border-[#FD6E6E]/45 bg-[#FFF4F3] text-[#9F2C2C]',
    description: 'Cần Nhà trường phân bổ chỗ',
  },
};

export const APPLICATION_STATUS_META: Record<
  ApplicationStatus,
  { label: string; badgeClass: string }
> = {
  WAITING: {
    label: 'Chờ kích hoạt',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  SUBMITTED: {
    label: 'Đã nộp',
    badgeClass: 'border-[#B6DFED] bg-[#EEF5F7] text-[#002941]',
  },
  INTERVIEWING: {
    label: 'Đang phỏng vấn',
    badgeClass: 'border-[#B6DFED] bg-[#B6DFED]/35 text-[#002941]',
  },
  PASSED: {
    label: 'Đạt phỏng vấn',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  OFFERED: {
    label: 'Đã gửi lời mời',
    badgeClass: 'border-[#002941]/25 bg-[#EEF5F7] text-[#002941]',
  },
  ACCEPTED: {
    label: 'Đã nhận vị trí',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  REJECTED: {
    label: 'Bị từ chối',
    badgeClass: 'border-[#FD6E6E]/45 bg-[#FFF4F3] text-[#9F2C2C]',
  },
  UNSUCCESSFUL: {
    label: 'Không thành công',
    badgeClass: 'border-[#FD6E6E]/45 bg-[#FFF4F3] text-[#9F2C2C]',
  },
  VOIDED: {
    label: 'Đã hủy hiệu lực',
    badgeClass: 'border-[#DCE7EC] bg-[#EEF5F7] text-[#5B8797]',
  },
};

export const END_REASON_LABELS: Record<ApplicationEndReason, string> = {
  POSITION_FILLED: 'Vị trí đã đủ chỗ',
  POSITION_CANCELLED: 'Tin tuyển đã bị hủy',
  OFFER_DECLINED: 'SV từ chối lời mời',
  OFFER_EXPIRED: 'Lời mời hết hạn',
  OFFER_REVOKED: 'ĐV thu hồi lời mời',
  PLACEMENT_CANCELLED: 'ĐV hủy xác nhận vị trí',
  NV1_ACCEPTED: 'NV1 đã được nhận',
  NV2_DEADLINE_PASSED: 'Quá hạn nộp tin NV2',
  NV2_POSITION_CLOSED: 'Tin NV2 đã đóng',
  NV2_POSITION_FILLED: 'Tin NV2 đã đủ chỗ',
  NV2_POSITION_CANCELLED: 'Tin NV2 đã bị hủy',
};

export const INTERVIEW_STATUS_LABELS: Record<InterviewStatus, string> = {
  PROPOSED: 'Đề xuất lịch',
  RESCHEDULE_REQUESTED: 'SV xin đổi ca',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

export const INTERVIEW_RESULT_LABELS: Record<InterviewResult, string> = {
  PASS: 'Đạt',
  FAIL: 'Không đạt',
  ABSENT: 'Vắng mặt',
};

export const INVITATION_STATUS_LABELS: Record<InvitationStatus, string> = {
  PENDING: 'Chờ phản hồi',
  ACCEPTED: 'Đã nhận',
  DECLINED: 'Đã từ chối',
  EXPIRED: 'Hết hạn',
  REVOKED: 'Đã thu hồi',
  INVALIDATED: 'Hết hiệu lực',
};

/** GPA is optional for students. */
export function formatGpa(gpa: number | undefined): string {
  return gpa === undefined ? 'Chưa có' : gpa.toFixed(2);
}

export function formatDateVi(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
}

export function formatDateTimeVi(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
}

export function formatPeriodLifecycle(
  period: OjtPeriod | null,
  serverTime: string,
): string {
  if (!period) return 'Chưa có đợt OJT';
  const nowMs = Date.parse(serverTime);
  if (nowMs < Date.parse(period.startAt)) return 'Sắp diễn ra';
  if (nowMs >= Date.parse(period.endAt)) return 'Đã kết thúc tuyển';
  return 'Đang diễn ra';
}

/** Converts an ISO timestamp into `YYYY-MM-DDTHH:mm` in Asia/Ho_Chi_Minh (UTC+7). */
export function toVnDateTimeInput(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const vnMs = ms + 7 * 60 * 60 * 1000;
  return new Date(vnMs).toISOString().slice(0, 16);
}

/** Parses a `datetime-local` value entered by the user as Asia/Ho_Chi_Minh (+07:00) ISO string. */
export function fromVnDateTimeInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error('Vui lòng chọn ngày giờ hợp lệ.');
  const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
  const isoCandidate = `${withSeconds}+07:00`;
  const parsed = Date.parse(isoCandidate);
  if (!Number.isFinite(parsed)) throw new Error('Thời gian không hợp lệ.');
  const vnDate = new Date(parsed + 7 * 60 * 60 * 1000);
  return `${vnDate.toISOString().slice(0, 19)}+07:00`;
}

export function classifyNotificationSource(notif: NotificationItem): {
  tag: string;
  badgeClass: string;
} {
  if (notif.entityType === 'INTERVIEW' || notif.entityType === 'INVITATION') {
    return {
      tag: 'Doanh nghiệp',
      badgeClass: 'border-[#B6DFED] bg-[#EEF5F7] text-[#002941]',
    };
  }
  if (notif.entityType === 'PLACEMENT') {
    const isSchool = /trường|phân bổ/i.test(`${notif.title} ${notif.message}`);
    return isSchool
      ? {
          tag: 'Nhà trường',
          badgeClass: 'border-[#002941]/25 bg-[#002941] text-white',
        }
      : {
          tag: 'Doanh nghiệp',
          badgeClass: 'border-[#B6DFED] bg-[#EEF5F7] text-[#002941]',
        };
  }
  if (notif.entityType === 'POSITION') {
    const isApproved = /duyệt|từ chối/i.test(`${notif.title} ${notif.message}`);
    return isApproved
      ? {
          tag: 'Nhà trường',
          badgeClass: 'border-[#002941]/25 bg-[#002941] text-white',
        }
      : {
          tag: 'Tin tuyển',
          badgeClass: 'border-[#DCE7EC] bg-[#EEF5F7] text-[#5B8797]',
        };
  }
  return {
    tag: 'Nhà trường & Hệ thống',
    badgeClass: 'border-[#FD6E6E]/40 bg-[#FFF4F3] text-[#9F2C2C]',
  };
}

export interface CompanySummary {
  profile: CompanyProfile;
  positions: PositionItem[];
  totalQuota: number;
  totalConfirmed: number;
  pendingApprovalCount: number;
  openCount: number;
  remainingSlots: number;
}

export function buildCompanySummaries(
  positions: readonly PositionItem[],
  companies?: readonly CompanyProfile[],
): CompanySummary[] {
  // Prefer the companies loaded from the API; the demo seed is only a fallback (mock mode / loading).
  const knownById = new Map<string, CompanyProfile>(
    (companies && companies.length > 0 ? companies : INITIAL_OJT_SEED.companies).map((c) => [c.id, c]),
  );

  const grouped = new Map<string, PositionItem[]>();
  for (const pos of positions) {
    const list = grouped.get(pos.companyId) ?? [];
    list.push(pos);
    grouped.set(pos.companyId, list);
    if (!knownById.has(pos.companyId)) {
      knownById.set(pos.companyId, {
        id: pos.companyId,
        name: pos.companyName,
        shortName: pos.companyName.slice(0, 4).toUpperCase(),
        industry: 'Doanh nghiệp tiếp nhận OJT',
        address: pos.location ?? 'Việt Nam',
        contactEmail: 'hr@company.vn',
      });
    }
  }

  return [...knownById.values()].map((profile) => {
    const companyPositions = grouped.get(profile.id) ?? [];
    const totalQuota = companyPositions.reduce((sum, p) => sum + (p.quota ?? 0), 0);
    const totalConfirmed = companyPositions.reduce(
      (sum, p) => sum + p.activePlacementsCount,
      0,
    );
    return {
      profile,
      positions: companyPositions,
      totalQuota,
      totalConfirmed,
      pendingApprovalCount: companyPositions.filter((p) => p.status === 'PENDING_APPROVAL')
        .length,
      openCount: companyPositions.filter((p) => p.status === 'OPEN').length,
      remainingSlots: Math.max(0, totalQuota - totalConfirmed),
    };
  });
}
