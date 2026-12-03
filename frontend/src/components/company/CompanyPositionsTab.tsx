import type {
  MajorCode,
  NotificationItem,
  OjtPeriod,
  PositionItem,
  PositionStatus,
  WorkMode,
} from '@shared/contracts/ojt-contract';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Clock3,
  Edit3,
  Eye,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Send,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ojtApiClient } from '../../api/ojt-client';
import type { AnyApplicationRecord } from '../cards/ApplicationStatusCards';
import { computeDeadlineUrgency } from '../cards/PositionCardGrid';
import { OjtDialog } from '../modal/PositionDetailModal';
import { NotificationFeedCard } from '../shared/NotificationFeedCard';
import {
  formatDateTimeVi,
  fromVnDateTimeInput,
  POSITION_STATUS_META,
  toVnDateTimeInput,
  WORK_MODE_LABELS,
} from '../shared/ojt-ui-helpers';

export interface CompanyPositionsTabProps {
  activePeriod: OjtPeriod | null;
  serverTime: string;
  positions: ReadonlyArray<PositionItem>;
  applications: ReadonlyArray<AnyApplicationRecord>;
  notifications: ReadonlyArray<NotificationItem>;
  focusFormNonce: number;
  onSelectPositionDetail: (position: PositionItem) => void;
  onViewCandidatesForPosition: (positionId: string) => void;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

type PositionFilterKey =
  | 'ALL'
  | 'OPEN'
  | 'PENDING_APPROVAL'
  | 'DRAFT'
  | 'REJECTED'
  | 'INACTIVE';

function defaultDeadlineValue(activePeriod: OjtPeriod | null, serverTime: string): string {
  const nowMs = Date.parse(serverTime);
  const candidateMs = nowMs + 10 * 24 * 60 * 60 * 1000;
  const maxMs = activePeriod
    ? Math.max(nowMs + 2 * 60 * 60 * 1000, Date.parse(activePeriod.endAt) - 60 * 60 * 1000)
    : candidateMs;
  const clamped = new Date(Math.min(candidateMs, maxMs)).toISOString();
  return toVnDateTimeInput(clamped);
}

export function CompanyPositionsTab({
  activePeriod,
  serverTime,
  positions,
  applications,
  notifications,
  focusFormNonce,
  onSelectPositionDetail,
  onViewCandidatesForPosition,
  onMarkNotificationRead,
  onRefresh,
}: CompanyPositionsTabProps) {
  const [statusFilter, setStatusFilter] = useState<PositionFilterKey>('ALL');
  const [editingPos, setEditingPos] = useState<PositionItem | null>(null);
  const [title, setTitle] = useState('');
  const [majors, setMajors] = useState<MajorCode[]>(['KTPM']);
  const [workMode, setWorkMode] = useState<WorkMode>('HYBRID');
  const [location, setLocation] = useState('Hà Nội');
  const [quota, setQuota] = useState('3');
  const [deadlineInput, setDeadlineInput] = useState(() =>
    defaultDeadlineValue(activePeriod, serverTime),
  );
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [benefits, setBenefits] = useState('');
  const [formBusy, setFormBusy] = useState(false);
  const [formFeedback, setFormFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [extendingPos, setExtendingPos] = useState<PositionItem | null>(null);
  const [extendDeadline, setExtendDeadline] = useState('');
  const [extendQuota, setExtendQuota] = useState('');
  const [cancellingPos, setCancellingPos] = useState<PositionItem | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setEditingPos(null);
    setTitle('');
    setMajors(['KTPM']);
    setWorkMode('HYBRID');
    setLocation('Hà Nội');
    setQuota('3');
    setDeadlineInput(defaultDeadlineValue(activePeriod, serverTime));
    setDescription('');
    setRequirements('');
    setBenefits('');
    setFormError(null);
  };

  useEffect(() => {
    if (focusFormNonce > 0) {
      resetForm();
      titleInputRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusFormNonce]);

  const loadPositionIntoForm = (pos: PositionItem) => {
    setEditingPos(pos);
    setTitle(pos.title);
    setMajors(pos.majors?.length ? [...pos.majors] : ['KTPM']);
    setWorkMode(pos.workMode ?? 'HYBRID');
    setLocation(pos.location ?? 'Hà Nội');
    setQuota(String(pos.quota ?? 3));
    setDeadlineInput(
      pos.deadlineAt
        ? toVnDateTimeInput(pos.deadlineAt)
        : defaultDeadlineValue(activePeriod, serverTime),
    );
    setDescription(pos.description ?? '');
    setRequirements(pos.requirements ?? '');
    setBenefits(pos.benefits ?? '');
    setFormError(null);
    setFormFeedback(null);
    titleInputRef.current?.focus();
  };

  const toggleMajor = (code: MajorCode) => {
    setMajors((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((m) => m !== code)
          : prev
        : [...prev, code],
    );
  };

  const activeAppsByPosId = useMemo(() => {
    const map = new Map<string, number>();
    for (const app of applications) {
      if (app.status === 'WAITING') continue;
      map.set(app.positionId, (map.get(app.positionId) ?? 0) + 1);
    }
    return map;
  }, [applications]);

  const filterCounts = useMemo(
    () => ({
      ALL: positions.length,
      OPEN: positions.filter((p) => p.status === 'OPEN').length,
      PENDING_APPROVAL: positions.filter((p) => p.status === 'PENDING_APPROVAL').length,
      DRAFT: positions.filter((p) => p.status === 'DRAFT').length,
      REJECTED: positions.filter((p) => p.status === 'REJECTED').length,
      INACTIVE: positions.filter((p) =>
        (['FILLED', 'CLOSED', 'EXPIRED', 'CANCELLED'] as PositionStatus[]).includes(
          p.status,
        ),
      ).length,
    }),
    [positions],
  );

  const filteredPositions = useMemo(() => {
    if (statusFilter === 'ALL') return positions;
    if (statusFilter === 'INACTIVE') {
      return positions.filter((p) =>
        ['FILLED', 'CLOSED', 'EXPIRED', 'CANCELLED'].includes(p.status),
      );
    }
    return positions.filter((p) => p.status === statusFilter);
  }, [positions, statusFilter]);

  const submitFormAction = async (
    mode: 'SAVE_DRAFT' | 'SUBMIT_APPROVAL' | 'EDIT',
  ) => {
    if (!activePeriod && mode !== 'EDIT') {
      setFormError('Chưa xác định đợt OJT đang mở.');
      return;
    }
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Vui lòng nhập tên vị trí tuyển dụng.');
      return;
    }

    setFormBusy(true);
    setFormError(null);
    setFormFeedback(null);

    try {
      const parsedQuota = Number(quota);
      const safeQuota =
        Number.isInteger(parsedQuota) && parsedQuota >= 1 ? parsedQuota : undefined;
      const parsedDeadline = deadlineInput.trim()
        ? fromVnDateTimeInput(deadlineInput)
        : undefined;

      if (mode === 'SAVE_DRAFT') {
        await ojtApiClient.createOrUpdatePosition(
          {
            action: 'SAVE_DRAFT',
            periodId: editingPos?.periodId ?? activePeriod!.id,
            title: trimmedTitle,
            ...(description.trim() ? { description: description.trim() } : {}),
            ...(requirements.trim() ? { requirements: requirements.trim() } : {}),
            ...(benefits.trim() ? { benefits: benefits.trim() } : {}),
            ...(majors.length ? { majors } : {}),
            ...(workMode ? { workMode } : {}),
            ...(location.trim() ? { location: location.trim() } : {}),
            ...(safeQuota ? { quota: safeQuota } : {}),
            ...(parsedDeadline ? { deadlineAt: parsedDeadline } : {}),
          },
          editingPos?.id,
        );
        setFormFeedback(`Đã lưu nháp tin "${trimmedTitle}".`);
      } else if (mode === 'SUBMIT_APPROVAL') {
        if (
          !description.trim() ||
          !requirements.trim() ||
          !benefits.trim() ||
          !location.trim() ||
          !safeQuota ||
          !parsedDeadline ||
          majors.length === 0
        ) {
          throw new Error(
            'Vui lòng điền đầy đủ mô tả, yêu cầu, quyền lợi, ngành, địa điểm, chỉ tiêu và hạn nộp trước khi gửi duyệt.',
          );
        }
        await ojtApiClient.createOrUpdatePosition(
          {
            action: 'SUBMIT_APPROVAL',
            periodId: editingPos?.periodId ?? activePeriod!.id,
            title: trimmedTitle,
            description: description.trim(),
            requirements: requirements.trim(),
            benefits: benefits.trim(),
            majors,
            workMode,
            location: location.trim(),
            quota: safeQuota,
            deadlineAt: parsedDeadline,
          },
          editingPos?.id,
        );
        setFormFeedback(
          `Đã gửi tin "${trimmedTitle}" lên Nhà trường phê duyệt.`,
        );
      } else if (editingPos) {
        await ojtApiClient.createOrUpdatePosition(
          {
            action: 'EDIT',
            title: trimmedTitle,
            ...(description.trim() ? { description: description.trim() } : {}),
            ...(requirements.trim() ? { requirements: requirements.trim() } : {}),
            ...(benefits.trim() ? { benefits: benefits.trim() } : {}),
            majors,
            workMode,
            ...(location.trim() ? { location: location.trim() } : {}),
            ...(safeQuota ? { quota: safeQuota } : {}),
            ...(parsedDeadline ? { deadlineAt: parsedDeadline } : {}),
          },
          editingPos.id,
        );
        setFormFeedback(`Đã cập nhật tin "${trimmedTitle}".`);
      }

      resetForm();
      await onRefresh();
    } catch (caught) {
      setFormError(
        caught instanceof Error ? caught.message : 'Không thể lưu tin tuyển dụng.',
      );
    } finally {
      setFormBusy(false);
    }
  };

  const handleCloseEarly = async (pos: PositionItem) => {
    setFormError(null);
    setFormFeedback(null);
    try {
      await ojtApiClient.createOrUpdatePosition({ action: 'CLOSE_EARLY' }, pos.id);
      setFormFeedback(`Đã đóng nhận đơn sớm cho tin "${pos.title}".`);
      await onRefresh();
    } catch (caught) {
      setFormError(
        caught instanceof Error ? caught.message : 'Không thể đóng sớm tin tuyển.',
      );
    }
  };

  const handleExtendSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!extendingPos) return;
    setModalBusy(true);
    setModalError(null);
    try {
      const deadlineIso = fromVnDateTimeInput(extendDeadline);
      const qNum = extendQuota.trim() ? Number(extendQuota) : undefined;
      if (qNum !== undefined && (!Number.isInteger(qNum) || qNum <= 0)) {
        throw new Error('Chỉ tiêu phải là số nguyên dương.');
      }
      const actionType =
        extendingPos.status === 'OPEN' || extendingPos.status === 'FILLED'
          ? 'EXTEND'
          : 'REOPEN';
      await ojtApiClient.createOrUpdatePosition(
        {
          action: actionType,
          deadlineAt: deadlineIso,
          ...(qNum !== undefined ? { quota: qNum } : {}),
        },
        extendingPos.id,
      );
      setFormFeedback(
        `${actionType === 'REOPEN' ? 'Đã mở lại' : 'Đã gia hạn'} tin "${extendingPos.title}".`,
      );
      setExtendingPos(null);
      await onRefresh();
    } catch (caught) {
      setModalError(
        caught instanceof Error ? caught.message : 'Không thể cập nhật hạn tin.',
      );
    } finally {
      setModalBusy(false);
    }
  };

  const handleCancelSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!cancellingPos || !cancelReason.trim()) return;
    setModalBusy(true);
    setModalError(null);
    try {
      await ojtApiClient.createOrUpdatePosition(
        { action: 'CANCEL', reason: cancelReason.trim() },
        cancellingPos.id,
      );
      setFormFeedback(`Đã hủy tin "${cancellingPos.title}".`);
      setCancellingPos(null);
      setCancelReason('');
      await onRefresh();
    } catch (caught) {
      setModalError(
        caught instanceof Error ? caught.message : 'Không thể hủy tin tuyển.',
      );
    } finally {
      setModalBusy(false);
    }
  };

  const canResubmit =
    !editingPos ||
    editingPos.status === 'DRAFT' ||
    editingPos.status === 'REJECTED';

  return (
    <div className="space-y-5">
      {formFeedback && (
        <div
          role="status"
          className="ojt-banner-enter flex items-center justify-between gap-3 rounded-xl border border-[#B6DFED] bg-[#EEF5F7] px-4 py-3 text-xs font-semibold text-[#002941]"
        >
          <span>{formFeedback}</span>
          <button
            type="button"
            onClick={() => setFormFeedback(null)}
            className="rounded px-2 py-0.5 text-[#5B8797] hover:bg-white"
          >
            Đóng
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 cols: Company Positions List */}
        <section
          aria-label="Danh sách tin tuyển dụng của doanh nghiệp"
          className="space-y-4 lg:col-span-7"
        >
          <div className="rounded-xl border border-[#DCE7EC] bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#002941]">
                <Building2 size={17} aria-hidden="true" className="text-[#5B8797]" />
                Danh sách Tin tuyển dụng ({positions.length})
              </h2>
              <span className="text-xs text-[#5B8797]">
                {activePeriod?.name ?? 'Đợt OJT hiện tại'}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {(
                [
                  ['ALL', `Tất cả (${filterCounts.ALL})`],
                  ['OPEN', `Đang mở (${filterCounts.OPEN})`],
                  ['PENDING_APPROVAL', `Chờ duyệt (${filterCounts.PENDING_APPROVAL})`],
                  ['DRAFT', `Bản nháp (${filterCounts.DRAFT})`],
                  ['REJECTED', `Bị từ chối (${filterCounts.REJECTED})`],
                  ['INACTIVE', `Khác / Đóng (${filterCounts.INACTIVE})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    statusFilter === key
                      ? 'border-[#002941] bg-[#002941] text-white'
                      : 'border-[#DCE7EC] bg-[#F4F8FA] text-[#334E5C] hover:bg-[#EEF5F7]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredPositions.length === 0 ? (
            <div className="rounded-xl border border-[#DCE7EC] bg-white p-8 text-center text-sm text-[#5B8797]">
              Không có tin tuyển dụng nào trong nhóm trạng thái này.
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredPositions.map((pos) => {
                const statusMeta = POSITION_STATUS_META[pos.status];
                const urgency = computeDeadlineUrgency(pos.deadlineAt, serverTime);
                const appCount = activeAppsByPosId.get(pos.id) ?? 0;
                const quotaNum = pos.quota ?? 0;
                const pct =
                  quotaNum > 0
                    ? Math.min(100, Math.round((pos.activePlacementsCount / quotaNum) * 100))
                    : 0;
                const canExtend =
                  pos.status === 'OPEN' ||
                  pos.status === 'EXPIRED' ||
                  pos.status === 'CLOSED' ||
                  pos.status === 'FILLED';

                return (
                  <article
                    key={pos.id}
                    data-testid={`company-position-card-${pos.id}`}
                    className={`ojt-card-lift rounded-xl border bg-white p-5 shadow-xs ${
                      editingPos?.id === pos.id
                        ? 'border-[#002941] ring-2 ring-[#002941]/15'
                        : pos.status === 'REJECTED'
                          ? 'border-[#FD6E6E]/60'
                          : 'border-[#DCE7EC]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[#002941]">
                            {pos.title}
                          </h3>
                          <span
                            className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#5B8797]">
                          {(pos.majors ?? []).map((m) => (
                            <span
                              key={m}
                              className="rounded bg-[#EEF5F7] px-2 py-0.5 font-bold text-[#002941]"
                            >
                              {m}
                            </span>
                          ))}
                          {pos.workMode && <span>{WORK_MODE_LABELS[pos.workMode]}</span>}
                          {pos.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin size={12} aria-hidden="true" />
                              {pos.location}
                            </span>
                          )}
                        </div>
                      </div>

                      <span className="rounded-md bg-[#F4F8FA] px-2.5 py-1 text-xs font-bold text-[#002941] tabular-nums">
                        {appCount} hồ sơ đã nhận
                      </span>
                    </div>

                    {/* Quota & Deadline */}
                    <div className="mt-4 rounded-lg bg-[#F4F8FA] p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#002941]">
                          <Users size={14} aria-hidden="true" />
                          {quotaNum > 0
                            ? `Đã xác nhận ${pos.activePlacementsCount}/${quotaNum} chỗ (${pct}%)`
                            : 'Bản nháp chưa đặt chỉ tiêu'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            urgency.isUrgentUnder72h
                              ? 'text-[#9F2C2C]'
                              : 'text-[#334E5C]'
                          }`}
                        >
                          <Clock3 size={13} aria-hidden="true" />
                          {pos.deadlineAt
                            ? `Hạn: ${formatDateTimeVi(pos.deadlineAt)} (${urgency.countdownLabel})`
                            : 'Chưa đặt hạn nộp'}
                        </span>
                      </div>
                      {quotaNum > 0 && (
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#DCE7EC]">
                          <div
                            className="h-full rounded-full bg-[#002941]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>

                    {pos.status === 'PENDING_APPROVAL' && (
                      <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        Tin đã gửi lên Nhà trường và đang chờ Phòng OJT phê duyệt để hiển thị cho sinh viên.
                      </p>
                    )}

                    {pos.status === 'REJECTED' && pos.rejectionReason && (
                      <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#FD6E6E]/45 bg-[#FFF4F3] px-3 py-2.5 text-xs text-[#9F2C2C]">
                        <AlertTriangle size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
                        <div>
                          <p className="font-bold">Phản hồi từ Nhà trường:</p>
                          <p className="mt-0.5">{pos.rejectionReason}</p>
                        </div>
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE7EC]/70 pt-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectPositionDetail(pos)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE7EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334E5C] hover:bg-[#F4F8FA]"
                        >
                          <Eye size={13} aria-hidden="true" />
                          Xem JD
                        </button>
                        {pos.status !== 'CANCELLED' && (
                          <button
                            type="button"
                            onClick={() => loadPositionIntoForm(pos)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE7EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#002941] hover:bg-[#EEF5F7]"
                          >
                            <Edit3 size={13} aria-hidden="true" />
                            {pos.status === 'DRAFT' || pos.status === 'REJECTED'
                              ? 'Sửa & Gửi duyệt'
                              : 'Chỉnh sửa'}
                          </button>
                        )}
                        {canExtend && (
                          <button
                            type="button"
                            onClick={() => {
                              setExtendingPos(pos);
                              setExtendDeadline(
                                pos.deadlineAt
                                  ? toVnDateTimeInput(pos.deadlineAt)
                                  : defaultDeadlineValue(activePeriod, serverTime),
                              );
                              setExtendQuota(String(pos.quota ?? 1));
                              setModalError(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE7EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#002941] hover:bg-[#EEF5F7]"
                          >
                            <CalendarClock size={13} aria-hidden="true" />
                            {pos.status === 'CLOSED' || pos.status === 'EXPIRED'
                              ? 'Mở lại'
                              : 'Gia hạn'}
                          </button>
                        )}
                        {pos.status === 'OPEN' && (
                          <button
                            type="button"
                            onClick={() => void handleCloseEarly(pos)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE7EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334E5C] hover:bg-[#EEF5F7]"
                          >
                            <Lock size={13} aria-hidden="true" />
                            Đóng sớm
                          </button>
                        )}
                        {pos.status !== 'CANCELLED' && pos.activePlacementsCount === 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancellingPos(pos);
                              setCancelReason('');
                              setModalError(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#FD6E6E]/60 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#9F2C2C] hover:bg-[#FFF4F3]"
                          >
                            <XCircle size={13} aria-hidden="true" />
                            Hủy tin
                          </button>
                        )}
                      </div>

                      {appCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onViewCandidatesForPosition(pos.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#002941] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#003b5c]"
                        >
                          Xem ứng viên ({appCount})
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right 5 cols: Create / Edit Position Form + Notifications */}
        <aside className="space-y-5 lg:col-span-5">
          <section
            key={editingPos?.id ?? 'new'}
            aria-label="Form tạo mới hoặc chỉnh sửa tin tuyển dụng"
            className="ojt-panel-reveal rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#DCE7EC] pb-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#002941]">
                  <Plus size={16} aria-hidden="true" />
                  {editingPos
                    ? `Chỉnh sửa: ${editingPos.title}`
                    : 'Tạo mới Tin tuyển dụng OJT'}
                </h2>
                <p className="mt-0.5 text-xs text-[#5B8797]">
                  Lưu bản nháp hoặc gửi thẳng Nhà trường duyệt mở tuyển.
                </p>
              </div>
              {editingPos && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCE7EC] px-2.5 py-1 text-xs font-semibold text-[#334E5C] hover:bg-[#F4F8FA]"
                >
                  <RefreshCw size={12} aria-hidden="true" />
                  Tạo mới
                </button>
              )}
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label
                  htmlFor="comp-pos-title"
                  className="block font-bold text-[#334E5C]"
                >
                  Tên vị trí tuyển dụng *
                </label>
                <input
                  id="comp-pos-title"
                  ref={titleInputRef}
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: QA Automation Intern (Playwright)"
                  className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-sm text-[#002941]"
                />
              </div>

              <div>
                <span className="block font-bold text-[#334E5C]">
                  Chuyên ngành tiếp nhận *
                </span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {(['KTPM', 'ATTT', 'AI'] as const).map((code) => {
                    const active = majors.includes(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleMajor(code)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                          active
                            ? 'border-[#002941] bg-[#002941] text-white'
                            : 'border-[#DCE7EC] bg-[#F4F8FA] text-[#334E5C] hover:bg-[#EEF5F7]'
                        }`}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="comp-pos-workmode"
                    className="block font-bold text-[#334E5C]"
                  >
                    Hình thức *
                  </label>
                  <select
                    id="comp-pos-workmode"
                    value={workMode}
                    onChange={(e) => setWorkMode(e.target.value as WorkMode)}
                    className="mt-1 w-full rounded-lg border border-[#DCE7EC] bg-white px-3 py-2 text-sm text-[#002941]"
                  >
                    <option value="HYBRID">Hybrid (Linh hoạt)</option>
                    <option value="ONSITE">Onsite (Tại văn phòng)</option>
                    <option value="REMOTE">Remote (Từ xa)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="comp-pos-location"
                    className="block font-bold text-[#334E5C]"
                  >
                    Địa điểm làm việc *
                  </label>
                  <input
                    id="comp-pos-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Hà Nội / TP.HCM"
                    className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-sm text-[#002941]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="comp-pos-quota"
                    className="block font-bold text-[#334E5C]"
                  >
                    Chỉ tiêu (số chỗ) *
                  </label>
                  <input
                    id="comp-pos-quota"
                    type="number"
                    min={1}
                    value={quota}
                    onChange={(e) => setQuota(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-sm text-[#002941] tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="comp-pos-deadline"
                    className="block font-bold text-[#334E5C]"
                  >
                    Hạn nhận hồ sơ (UTC+7) *
                  </label>
                  <input
                    id="comp-pos-deadline"
                    type="datetime-local"
                    value={deadlineInput}
                    onChange={(e) => setDeadlineInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-sm text-[#002941]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="comp-pos-desc"
                  className="block font-bold text-[#334E5C]"
                >
                  Mô tả công việc *
                </label>
                <textarea
                  id="comp-pos-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Nội dung công việc thực tập, công nghệ sử dụng..."
                  className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-sm text-[#002941]"
                />
              </div>

              <div>
                <label
                  htmlFor="comp-pos-req"
                  className="block font-bold text-[#334E5C]"
                >
                  Yêu cầu ứng viên *
                </label>
                <textarea
                  id="comp-pos-req"
                  rows={2}
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder="Kiến thức nền tảng, kỹ năng lập trình, ngoại ngữ..."
                  className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-sm text-[#002941]"
                />
              </div>

              <div>
                <label
                  htmlFor="comp-pos-benefits"
                  className="block font-bold text-[#334E5C]"
                >
                  Quyền lợi &amp; Hỗ trợ *
                </label>
                <textarea
                  id="comp-pos-benefits"
                  rows={2}
                  value={benefits}
                  onChange={(e) => setBenefits(e.target.value)}
                  placeholder="Trợ cấp thực tập, mentor 1-1, cơ hội chính thức..."
                  className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-sm text-[#002941]"
                />
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-lg border border-[#FD6E6E]/45 bg-[#FFF4F3] px-3 py-2 font-semibold text-[#9F2C2C]"
                >
                  {formError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#DCE7EC] pt-3">
                {canResubmit ? (
                  <>
                    <button
                      type="button"
                      disabled={formBusy}
                      onClick={() => void submitFormAction('SAVE_DRAFT')}
                      className="rounded-lg border border-[#002941] bg-white px-3.5 py-2 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7] disabled:opacity-50"
                    >
                      Lưu nháp
                    </button>
                    <button
                      type="button"
                      disabled={formBusy}
                      onClick={() => void submitFormAction('SUBMIT_APPROVAL')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#002941] px-4 py-2 text-xs font-bold text-white hover:bg-[#003b5c] disabled:opacity-50"
                    >
                      <Send size={13} aria-hidden="true" />
                      Gửi Nhà trường duyệt
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={formBusy}
                    onClick={() => void submitFormAction('EDIT')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#002941] px-4 py-2 text-xs font-bold text-white hover:bg-[#003b5c] disabled:opacity-50"
                  >
                    Cập nhật tin tuyển dụng
                  </button>
                )}
              </div>
            </div>
          </section>

          <NotificationFeedCard
            title="Thông báo với Nhà trường & Hệ thống"
            subtitle="Trạng thái duyệt tin và thông báo ứng viên mới."
            notifications={notifications}
            onMarkRead={onMarkNotificationRead}
          />
        </aside>
      </div>

      {/* Extend / Reopen Dialog */}
      {extendingPos && (
        <OjtDialog
          title={`${extendingPos.status === 'OPEN' || extendingPos.status === 'FILLED' ? 'Gia hạn' : 'Mở lại'} tin tuyển dụng`}
          onClose={() => setExtendingPos(null)}
          busy={modalBusy}
        >
          <form onSubmit={(e) => void handleExtendSubmit(e)} className="space-y-4 text-sm">
            <p className="font-semibold text-[#002941]">{extendingPos.title}</p>
            <label className="block text-xs font-bold text-[#334E5C]">
              Hạn nhận đơn mới (giờ Việt Nam)
              <input
                type="datetime-local"
                required
                value={extendDeadline}
                onChange={(e) => setExtendDeadline(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-sm text-[#002941]"
              />
            </label>
            <label className="block text-xs font-bold text-[#334E5C]">
              Chỉ tiêu mới (tùy chọn — bắt buộc tăng nếu tin đã Đủ chỗ)
              <input
                type="number"
                min={Math.max(1, extendingPos.activePlacementsCount)}
                value={extendQuota}
                onChange={(e) => setExtendQuota(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-sm text-[#002941]"
              />
            </label>
            {modalError && (
              <p role="alert" className="text-xs font-semibold text-[#9F2C2C]">
                {modalError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExtendingPos(null)}
                className="rounded-lg border border-[#DCE7EC] px-3.5 py-2 text-xs font-bold text-[#334E5C]"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={modalBusy}
                className="rounded-lg bg-[#002941] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {modalBusy ? 'Đang cập nhật…' : 'Xác nhận gia hạn'}
              </button>
            </div>
          </form>
        </OjtDialog>
      )}

      {/* Cancel Position Dialog */}
      {cancellingPos && (
        <OjtDialog
          title="Hủy tin tuyển dụng"
          onClose={() => setCancellingPos(null)}
          busy={modalBusy}
        >
          <form onSubmit={(e) => void handleCancelSubmit(e)} className="space-y-4 text-sm">
            <p className="rounded-lg border border-[#FD6E6E]/45 bg-[#FFF4F3] p-3 text-xs text-[#9F2C2C]">
              Khi hủy tin <strong>{cancellingPos.title}</strong>, các đơn đang xử lý sẽ được đóng và sinh viên sẽ nhận thông báo.
            </p>
            <label className="block text-xs font-bold text-[#334E5C]">
              Lý do hủy tin
              <textarea
                rows={3}
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Nhập lý do hủy tin tuyển dụng..."
                className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 text-sm text-[#002941]"
              />
            </label>
            {modalError && (
              <p role="alert" className="text-xs font-semibold text-[#9F2C2C]">
                {modalError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancellingPos(null)}
                className="rounded-lg border border-[#DCE7EC] px-3.5 py-2 text-xs font-bold text-[#334E5C]"
              >
                Giữ lại
              </button>
              <button
                type="submit"
                disabled={modalBusy || !cancelReason.trim()}
                className="rounded-lg bg-[#9F2C2C] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {modalBusy ? 'Đang hủy…' : 'Xác nhận hủy tin'}
              </button>
            </div>
          </form>
        </OjtDialog>
      )}
    </div>
  );
}
