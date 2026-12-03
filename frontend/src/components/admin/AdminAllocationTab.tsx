import type {
  OjtPeriod,
  PlacementItem,
  PositionItem,
  StudentPeriodStatus,
  StudentProfile,
  StudentStatusSummary,
} from '@shared/contracts/ojt-contract';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Eye,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { AnyApplicationRecord } from '../cards/ApplicationStatusCards';
import {
  END_REASON_LABELS,
  formatDateTimeVi,
  formatDateVi,
  formatGpa,
  POSITION_STATUS_META,
  STUDENT_PERIOD_META,
  WORK_MODE_LABELS,
} from './admin-helpers';
import { Pagination, usePagination } from '../shared/Pagination';

export interface AdminAllocationTabProps {
  activePeriod: OjtPeriod | null;
  serverTime: string;
  students: readonly StudentStatusSummary[];
  availablePositions: readonly PositionItem[];
  allPositions: readonly PositionItem[];
  applications: readonly AnyApplicationRecord[];
  placements: readonly PlacementItem[];
  initialStudentId?: string;
  onAllocate: (payload: {
    periodId: string;
    studentId: string;
    positionId: string;
  }) => Promise<void>;
  onInspectStudentCv: (student: StudentProfile, status: StudentPeriodStatus) => void;
}

export function AdminAllocationTab({
  activePeriod,
  serverTime,
  students,
  availablePositions,
  allPositions,
  applications,
  placements,
  initialStudentId = '',
  onAllocate,
  onInspectStudentCv,
}: AdminAllocationTabProps) {
  const candidates = useMemo(() => {
    const list = students.filter(
      ({ periodStatus, activePlacement }) =>
        !activePlacement &&
        (periodStatus === 'AWAITING_SCHOOL' || periodStatus === 'NOT_APPLIED'),
    );
    return list.sort((a, b) => {
      if (a.periodStatus === b.periodStatus) return 0;
      return a.periodStatus === 'AWAITING_SCHOOL' ? -1 : 1;
    });
  }, [students]);
  const pagedCandidates = usePagination(candidates);

  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialStudentId || candidates[0]?.student.id || '',
  );
  const [selectedPositionId, setSelectedPositionId] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialStudentId && candidates.some((c) => c.student.id === initialStudentId)) {
      setSelectedStudentId(initialStudentId);
    } else if (
      candidates.length > 0 &&
      !candidates.some((c) => c.student.id === selectedStudentId)
    ) {
      setSelectedStudentId(candidates[0].student.id);
    }
  }, [initialStudentId, candidates, selectedStudentId]);

  const selectedCandidate = useMemo(
    () => candidates.find((c) => c.student.id === selectedStudentId) ?? null,
    [candidates, selectedStudentId],
  );

  const matchingPositions = useMemo(() => {
    if (!selectedCandidate || !activePeriod) return [];
    return availablePositions.filter(
      (pos) =>
        pos.periodId === activePeriod.id &&
        pos.majors?.includes(selectedCandidate.student.major) &&
        ['OPEN', 'EXPIRED', 'CLOSED'].includes(pos.status) &&
        pos.activePlacementsCount < (pos.quota ?? 0),
    );
  }, [selectedCandidate, activePeriod, availablePositions]);

  useEffect(() => {
    if (
      matchingPositions.length > 0 &&
      !matchingPositions.some((p) => p.id === selectedPositionId)
    ) {
      setSelectedPositionId(matchingPositions[0].id);
    } else if (matchingPositions.length === 0) {
      setSelectedPositionId('');
    }
  }, [matchingPositions, selectedPositionId]);

  const positionById = useMemo(
    () => new Map(allPositions.map((p) => [p.id, p])),
    [allPositions],
  );
  const studentById = useMemo(
    () => new Map(students.map((s) => [s.student.id, s.student])),
    [students],
  );

  const awaitingCount = candidates.filter((c) => c.periodStatus === 'AWAITING_SCHOOL').length;
  const notAppliedCount = candidates.filter((c) => c.periodStatus === 'NOT_APPLIED').length;
  const totalOpenSlots = availablePositions.reduce(
    (sum, p) => sum + Math.max(0, (p.quota ?? 0) - p.activePlacementsCount),
    0,
  );
  const periodEnded =
    activePeriod !== null && Date.parse(serverTime) >= Date.parse(activePeriod.endAt);

  const describeCandidateHistory = (studentId: string, status: StudentPeriodStatus): string => {
    if (status === 'NOT_APPLIED') {
      return periodEnded
        ? 'Chưa điền form đăng ký · Đủ điều kiện xếp chỗ (đợt đã kết thúc tuyển)'
        : 'Chưa điền form đăng ký · Lưu ý BR-PLC-008 chỉ xếp sau khi đợt kết thúc tuyển';
    }
    const svApps = applications.filter((a) => a.studentId === studentId);
    if (svApps.length === 0) return 'Chờ Nhà trường điều phối';
    return svApps
      .map((app) => {
        const pos = positionById.get(app.positionId);
        const pri = 'priority' in app ? `${app.priority}: ` : '';
        const reason = app.endReason
          ? END_REASON_LABELS[app.endReason]
          : app.companyDecisionReason || app.status;
        return `${pri}${pos?.companyName ?? app.companyId} (${reason})`;
      })
      .join(' · ');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activePeriod || !selectedCandidate || !selectedPositionId || busy) return;
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await onAllocate({
        periodId: activePeriod.id,
        studentId: selectedCandidate.student.id,
        positionId: selectedPositionId,
      });
      const pos = positionById.get(selectedPositionId);
      setSuccessMsg(
        `Đã phân bổ thành công ${selectedCandidate.student.fullName} (${selectedCandidate.student.studentCode}) vào ${pos?.title ?? selectedPositionId}.`,
      );
      setNote('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể phân bổ sinh viên vào vị trí này.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Workbench Card */}
      <section
        aria-label="Bàn làm việc phân bổ vị trí từ Nhà trường"
        className="space-y-5 rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-[#002941] p-2.5 text-[#B6DFED]">
              <ArrowLeftRight size={20} aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-[#002941]">
                  Bàn làm việc Phân bổ Vị trí (Trường xếp chỗ)
                </h2>
                <span className="rounded-full border border-[#B6DFED] bg-[#EEF5F7] px-2.5 py-0.5 text-xs font-semibold text-[#002941]">
                  SCHOOL_ALLOCATION
                </span>
              </div>
              <p className="mt-1 text-sm text-[#5B8797]">
                Ghép trực tiếp SV rớt cả 2 nguyện vọng (hoặc chưa điền form sau hạn đợt) vào vị trí còn chỗ đúng ngành (BR-PLC-006..008).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full border border-[#FD6E6E]/40 bg-[#FFF4F3] px-3 py-1 text-[#9F2C2C] tabular-nums">
              Chờ trường xử lý: {awaitingCount} SV
            </span>
            <span className="rounded-full border border-[#DCE7EC] bg-[#EEF5F7] px-3 py-1 text-[#334E5C] tabular-nums">
              Chưa điền form: {notAppliedCount} SV
            </span>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-800 tabular-nums">
              Còn trống: {totalOpenSlots} chỗ
            </span>
          </div>
        </div>

        {/* Context strip */}
        <div className="rounded-xl border border-[#B6DFED] bg-[#EEF5F7] px-4 py-3 text-xs text-[#002941]">
          <strong>Tình hình đợt hiện tại:</strong> Có{' '}
          <strong className="text-[#9F2C2C]">{awaitingCount} sinh viên Chờ trường xử lý</strong>{' '}
          và <strong>{notAppliedCount} sinh viên Chưa điền form</strong> trong đợt. Quyết định phân bổ của Nhà trường tạo xác nhận hiệu lực ngay và thông báo cho SV lẫn Doanh nghiệp (D-09).
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#FD6E6E] bg-[#FFF4F3] px-4 py-3 text-xs font-semibold text-[#9F2C2C]"
          >
            <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900"
          >
            <CheckCircle2 size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* 2-Column Pairing Panel */}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 5 cols: Select student */}
          <div className="space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#002941]">
                1. Chọn sinh viên cần phân bổ ({candidates.length})
              </h3>
            </div>

            {candidates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#DCE7EC] bg-[#F4F8FA] p-6 text-center text-sm text-[#5B8797]">
                Tất cả sinh viên trong đợt đều đã có vị trí hoặc đang ứng tuyển.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pagedCandidates.pageItems.map(({ student, periodStatus }) => {
                  const selected = selectedCandidate?.student.id === student.id;
                  const badge = STUDENT_PERIOD_META[periodStatus];
                  return (
                    <div
                      key={student.id}
                      className={`rounded-xl border p-3.5 transition ${
                        selected
                          ? 'border-[#002941] bg-[#F4F8FA] ring-1 ring-[#002941]'
                          : 'border-[#DCE7EC] bg-white hover:border-[#5B8797]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStudentId(student.id);
                            setError(null);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="text-sm font-bold text-[#002941]">
                            {student.fullName} · {student.studentCode}
                          </p>
                          <p className="mt-0.5 text-xs text-[#5B8797]">
                            Ngành {student.major} · GPA {formatGpa(student.gpa)}
                          </p>
                        </button>
                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.badgeClass}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#334E5C]">
                        {describeCandidateHistory(student.id, periodStatus)}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#DCE7EC]/70 pt-2 text-xs">
                        <button
                          type="button"
                          onClick={() => onInspectStudentCv(student, periodStatus)}
                          className="inline-flex items-center gap-1 font-semibold text-[#002941] hover:underline"
                        >
                          <Eye size={13} aria-hidden="true" />
                          Xem CV ({student.cvFileName})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStudentId(student.id);
                            setError(null);
                          }}
                          className={`font-bold ${
                            selected ? 'text-[#002941]' : 'text-[#5B8797] hover:text-[#002941]'
                          }`}
                        >
                          {selected ? 'Đang chọn ✓' : 'Chọn SV này'}
                        </button>
                      </div>
                    </div>
                  );
                })}
                <Pagination
                page={pagedCandidates.page}
                pageCount={pagedCandidates.pageCount}
                total={pagedCandidates.total}
                from={pagedCandidates.from}
                to={pagedCandidates.to}
                onChange={pagedCandidates.setPage}
                label="sinh viên"
            />
              </div>

            )}
          </div>

          {/* Right 7 cols: Matching open positions + confirm */}
          <div className="space-y-4 rounded-xl border border-[#DCE7EC] bg-[#F4F8FA]/70 p-4 lg:col-span-7 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#002941]">
                2. Chọn vị trí còn chỗ tiếp nhận{' '}
                {selectedCandidate ? `(Khớp ngành ${selectedCandidate.student.major})` : ''}
              </h3>
              {selectedCandidate && (
                <span className="rounded-full bg-[#B6DFED]/45 px-2.5 py-0.5 text-[11px] font-bold text-[#002941]">
                  {matchingPositions.length} vị trí phù hợp
                </span>
              )}
            </div>

            {!selectedCandidate ? (
              <p className="rounded-lg bg-white p-4 text-center text-xs text-[#5B8797]">
                Chọn một sinh viên ở cột bên trái để xem các vị trí còn chỗ đúng chuyên ngành.
              </p>
            ) : matchingPositions.length === 0 ? (
              <div
                role="status"
                className="rounded-xl border border-[#FD6E6E]/45 bg-[#FFF4F3] p-4 text-xs text-[#9F2C2C]"
              >
                Không còn vị trí phù hợp ngành <strong>{selectedCandidate.student.major}</strong> còn chỗ trống trong đợt (Q-03: ghi nhận xử lý ngoài hệ thống hoặc yêu cầu DN mở thêm chỉ tiêu).
              </div>
            ) : (
              <div className="space-y-2.5">
                {matchingPositions.map((pos) => {
                  const checked = selectedPositionId === pos.id;
                  const remaining = Math.max(0, (pos.quota ?? 0) - pos.activePlacementsCount);
                  const posStatus = POSITION_STATUS_META[pos.status];
                  return (
                    <label
                      key={pos.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3.5 transition ${
                        checked
                          ? 'border-[#002941] ring-1 ring-[#002941]'
                          : 'border-[#DCE7EC] hover:border-[#5B8797]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="allocation-position"
                        value={pos.id}
                        checked={checked}
                        onChange={() => setSelectedPositionId(pos.id)}
                        className="mt-1"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold text-[#002941]">{pos.title}</p>
                          <span className="rounded-full bg-[#EEF5F7] px-2.5 py-0.5 text-xs font-bold text-[#002941] tabular-nums">
                            Còn {remaining}/{pos.quota ?? 0} chỗ
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#5B8797]">
                          {pos.companyName} ·{' '}
                          {pos.workMode ? WORK_MODE_LABELS[pos.workMode] : '—'} ·{' '}
                          {pos.location ?? '—'} · Ngành {(pos.majors ?? []).join(', ')}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className={`rounded-full border px-2 py-0.5 font-semibold ${posStatus.badgeClass}`}
                          >
                            {posStatus.label}
                          </span>
                          {pos.deadlineAt && (
                            <span className="text-[#5B8797]">
                              Hạn tin: {formatDateVi(pos.deadlineAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            {selectedCandidate?.periodStatus === 'NOT_APPLIED' && !periodEnded && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <strong>Lưu ý quy tắc BR-PLC-008:</strong> Đợt OJT chưa hết hạn tuyển ({activePeriod ? formatDateVi(activePeriod.endAt) : '—'}), nên Backend chỉ cho phân bổ SV <em>Chờ trường xử lý</em>; SV <em>Chưa điền form</em> sẽ được xếp sau khi hết hạn tuyển.
              </p>
            )}

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-[#002941]">Ghi chú điều phối (tùy chọn)</span>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ghi chú nội bộ Nhà trường gửi kèm hồ sơ phân bổ..."
                className="w-full rounded-lg border border-[#DCE7EC] bg-white px-3 py-2 text-xs text-[#002941]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE7EC] bg-white p-3.5">
              <p className="text-xs text-[#334E5C]">
                {selectedCandidate && selectedPositionId ? (
                  <>
                    Ghép <strong>{selectedCandidate.student.fullName}</strong> →{' '}
                    <strong>{positionById.get(selectedPositionId)?.companyName}</strong>
                  </>
                ) : (
                  'Chọn đủ sinh viên và vị trí còn chỗ để xác nhận phân bổ.'
                )}
              </p>
              <button
                type="submit"
                disabled={!selectedCandidate || !selectedPositionId || busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#002941] px-4 py-2 text-xs font-bold text-white hover:bg-[#003b5c] disabled:opacity-50"
              >
                <ShieldCheck size={15} aria-hidden="true" />
                {busy ? 'Đang phân bổ…' : 'Xác nhận phân bổ (SCHOOL_ALLOCATION)'}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Confirmed Placements Audit Table */}
      <section
        aria-label="Danh sách xác nhận vị trí OJT đã chốt"
        className="space-y-4 rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#002941]">
              Danh sách Xác nhận Vị trí (Placements — {placements.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#5B8797]">
              Phân biệt rõ vị trí SV tự nhận từ lời mời (`INVITATION`) và vị trí do Nhà trường phân bổ (`SCHOOL_ALLOCATION`).
            </p>
          </div>
        </div>

        {placements.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#DCE7EC] bg-[#F4F8FA] p-6 text-center text-sm text-[#5B8797]">
            Chưa có xác nhận vị trí nào trong đợt này.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {placements.map((plc) => {
              const sv = studentById.get(plc.studentId);
              const pos = positionById.get(plc.positionId);
              const isSchool = plc.source === 'SCHOOL_ALLOCATION';
              const isActive = plc.status === 'ACTIVE';

              return (
                <article
                  key={plc.id}
                  className={`rounded-xl border p-4 text-xs ${
                    isActive
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-[#FD6E6E]/40 bg-[#FFF4F3]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-[#002941]">
                      {isSchool ? (
                        <ShieldCheck size={16} aria-hidden="true" />
                      ) : (
                        <UserCheck size={16} aria-hidden="true" />
                      )}
                      <span>
                        {sv ? `${sv.fullName} (${sv.studentCode})` : plc.studentId}
                      </span>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                        isActive
                          ? 'border-emerald-200 bg-white text-emerald-800'
                          : 'border-[#FD6E6E]/45 bg-white text-[#9F2C2C]'
                      }`}
                    >
                      {isActive ? 'Đang hiệu lực' : 'Đã hủy'}
                    </span>
                  </div>
                  <p className="mt-1.5 font-semibold text-[#002941]">
                    {pos?.title ?? plc.positionId} · {pos?.companyName ?? plc.companyId}
                  </p>
                  <p className="mt-1 text-[#5B8797]">
                    Nguồn: <strong>{isSchool ? 'Trường phân bổ' : 'Lời mời doanh nghiệp'}</strong> ·
                    Chốt lúc {formatDateTimeVi(plc.confirmedAt)}
                  </p>
                  {plc.cancelReason && (
                    <p className="mt-1 text-[#9F2C2C]">
                      Lý do hủy: {plc.cancelReason}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
