import type {
  AllocationMatchTier,
  AllocationPreview,
  OjtPeriod,
  PositionItem,
} from '@shared/contracts/ojt-contract';
import { AlertTriangle, CheckCircle2, RefreshCw, Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ojtApiClient } from '../../api/ojt-client';
import { formatDateTimeVi, formatGpa, STUDENT_PERIOD_META } from './admin-helpers';
import { Pagination, usePagination } from '../shared/Pagination';

export interface AdminAutoAllocationPanelProps {
  activePeriod: OjtPeriod | null;
  availablePositions: readonly PositionItem[];
  onRefresh: () => Promise<void>;
}

const TIER_META: Record<AllocationMatchTier, { label: string; className: string }> = {
  SAME_MAJOR: { label: 'Cùng ngành', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  CROSS_MAJOR: { label: 'Khác ngành', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  SCHOOL_FALLBACK: { label: 'FAcademy', className: 'border-[#B6DFED] bg-[#EEF5F7] text-[#002941]' },
  NONE: { label: 'Hết chỗ', className: 'border-[#FD6E6E]/45 bg-[#FFF4F3] text-[#9F2C2C]' },
};

/**
 * "Chốt & tự động phân bổ": the system proposes one position per eligible student
 * (same major → cross major → FAcademy, most free slots first); the admin edits rows, then confirms once.
 */
export function AdminAutoAllocationPanel({ activePeriod, availablePositions, onRefresh }: AdminAutoAllocationPanelProps) {
  const [preview, setPreview] = useState<AllocationPreview | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string; failures?: string[] } | null>(null);

  const loadPreview = async () => {
    if (!activePeriod) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await ojtApiClient.getAllocationPreview(activePeriod.id);
      setPreview(res.data);
      setChoices(Object.fromEntries(res.data.suggestions.map((s) => [s.studentId, s.positionId ?? ''])));
      setExcluded(new Set());
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Không tạo được gợi ý.' });
    } finally {
      setBusy(false);
    }
  };

  const positionsById = useMemo(() => new Map(availablePositions.map((p) => [p.id, p])), [availablePositions]);

  const items = useMemo(
    () =>
      (preview?.suggestions ?? [])
        .filter((s) => !excluded.has(s.studentId) && choices[s.studentId])
        .map((s) => ({ studentId: s.studentId, positionId: choices[s.studentId] })),
    [preview, choices, excluded],
  );

  // Seats a row would use if every chosen row were confirmed; flags overbooked positions before submitting.
  const overbooked = useMemo(() => {
    const used = new Map<string, number>();
    for (const item of items) used.set(item.positionId, (used.get(item.positionId) ?? 0) + 1);
    const over = new Set<string>();
    for (const [id, count] of used) {
      const pos = positionsById.get(id);
      if (pos && count > (pos.quota ?? 0) - pos.activePlacementsCount) over.add(id);
    }
    return over;
  }, [items, positionsById]);

  const paged = usePagination(preview?.suggestions ?? [], preview);

  const tierCounts = useMemo(() => {
    const counts: Record<AllocationMatchTier, number> = { SAME_MAJOR: 0, CROSS_MAJOR: 0, SCHOOL_FALLBACK: 0, NONE: 0 };
    for (const s of preview?.suggestions ?? []) counts[s.tier] += 1;
    return counts;
  }, [preview]);

  const confirm = async () => {
    if (!activePeriod || items.length === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await ojtApiClient.bulkAllocate({ periodId: activePeriod.id, items });
      const names = new Map((preview?.suggestions ?? []).map((s) => [s.studentId, s.fullName]));
      setMessage({
        kind: res.data.failures.length ? 'error' : 'ok',
        text: `Đã phân bổ ${res.data.placements.length} sinh viên. Sinh viên và doanh nghiệp đã nhận thông báo.`,
        failures: res.data.failures.map((f) => `${names.get(f.studentId) ?? f.studentId}: ${f.message}`),
      });
      setPreview(null);
      await onRefresh();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Không phân bổ được.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="auto-alloc-title"
      className="space-y-4 rounded-xl border border-[#002941] bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-[#002941] p-2.5 text-[#B6DFED]">
            <Wand2 size={20} aria-hidden="true" />
          </span>
          <div>
            <h2 id="auto-alloc-title" className="text-lg font-bold text-[#002941]">Chốt &amp; tự động phân bổ</h2>
            <p className="mt-1 max-w-2xl text-sm text-[#5B8797]">
              Hệ thống ghép mỗi sinh viên chưa có chỗ vào doanh nghiệp còn nhiều chỗ nhất: cùng ngành trước, rồi khác ngành, cuối cùng là FAcademy. Bạn sửa từng dòng rồi xác nhận một lần.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={busy || !activePeriod}
          onClick={() => void loadPreview()}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#002941] px-4 text-sm font-bold text-[#002941] hover:bg-[#EEF5F7] disabled:opacity-50"
        >
          <RefreshCw size={16} aria-hidden="true" className={busy ? 'animate-spin' : ''} />
          {preview ? 'Tạo lại gợi ý' : 'Tạo gợi ý phân bổ'}
        </button>
      </div>

      {message && (
        <div
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
            message.kind === 'error' ? 'border-[#FD6E6E] bg-[#FFF4F3] text-[#9F2C2C]' : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <p className="flex items-start gap-2">
            {message.kind === 'error' ? <AlertTriangle size={16} aria-hidden="true" className="mt-0.5" /> : <CheckCircle2 size={16} aria-hidden="true" className="mt-0.5" />}
            {message.text}
          </p>
          {message.failures && message.failures.length > 0 && (
            <ul className="mt-2 list-disc pl-6 font-normal">
              {message.failures.map((f) => <li key={f}>{f}</li>)}
            </ul>
          )}
        </div>
      )}

      {preview && (
        <>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            {(Object.keys(TIER_META) as AllocationMatchTier[]).map((tier) => (
              <span key={tier} className={`rounded-full border px-3 py-1 tabular-nums ${TIER_META[tier].className}`}>
                {TIER_META[tier].label}: {tierCounts[tier]}
              </span>
            ))}
          </div>

          {!preview.periodEnded && preview.notAppliedWaitingCount > 0 && activePeriod && (
            <p className="rounded-xl border border-[#B6DFED] bg-[#EEF5F7] px-4 py-3 text-sm text-[#002941]">
              Còn <strong>{preview.notAppliedWaitingCount} sinh viên chưa điền form</strong>. Theo quy định, nhóm này chỉ được xếp chỗ sau khi đợt kết thúc nhận NV lúc{' '}
              <strong className="whitespace-nowrap">{formatDateTimeVi(activePeriod.endAt)}</strong>.
            </p>
          )}

          {preview.suggestions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#DCE7EC] bg-[#F4F8FA] p-6 text-center text-sm text-[#5B8797]">
              Không có sinh viên nào đang chờ Nhà trường xếp chỗ.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-xs text-[#5B8797]">
                  <tr className="border-b border-[#DCE7EC]">
                    <th className="w-10 py-2 pr-2 font-semibold"><span className="sr-only">Chọn</span></th>
                    <th className="py-2 pr-3 font-semibold">Sinh viên</th>
                    <th className="py-2 pr-3 font-semibold">Tình trạng</th>
                    <th className="py-2 pr-3 font-semibold">Gợi ý</th>
                    <th className="py-2 font-semibold">Vị trí phân bổ</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.pageItems.map((s) => {
                    const chosen = choices[s.studentId] ?? '';
                    const isOver = chosen !== '' && overbooked.has(chosen);
                    const isExcluded = excluded.has(s.studentId);
                    return (
                      <tr key={s.studentId} className={`border-b border-[#EEF5F7] ${isExcluded ? 'opacity-50' : ''}`}>
                        <td className="py-2.5 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Phân bổ ${s.fullName}`}
                            checked={!isExcluded}
                            onChange={(e) => {
                              const next = new Set(excluded);
                              if (e.target.checked) next.delete(s.studentId);
                              else next.add(s.studentId);
                              setExcluded(next);
                            }}
                            className="h-5 w-5 accent-[#002941]"
                          />
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="font-bold text-[#002941]">{s.fullName}</p>
                          <p className="text-xs text-[#5B8797]">{s.studentCode} · {s.major} · GPA {formatGpa(s.gpa)}</p>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${STUDENT_PERIOD_META[s.periodStatus].badgeClass}`}>
                            {s.periodStatus === 'NOT_APPLIED' ? 'Chưa điền form' : 'Rớt NV1, NV2'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${TIER_META[s.tier].className}`}>
                            {TIER_META[s.tier].label}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <select
                            aria-label={`Vị trí cho ${s.fullName}`}
                            value={chosen}
                            disabled={isExcluded}
                            onChange={(e) => setChoices({ ...choices, [s.studentId]: e.target.value })}
                            className={`min-h-10 w-full rounded-lg border px-2 text-sm ${isOver ? 'border-[#FD6E6E]' : 'border-[#DCE7EC]'}`}
                          >
                            <option value="">Chưa chọn</option>
                            {availablePositions.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.companyName} · {p.title} ({(p.quota ?? 0) - p.activePlacementsCount} chỗ{p.majors?.includes(s.major) ? '' : ', khác ngành'})
                              </option>
                            ))}
                          </select>
                          {isOver && <p className="mt-1 text-xs font-semibold text-[#9F2C2C]">Vượt số chỗ còn lại của vị trí này</p>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onChange={paged.setPage}
            label="sinh viên"
          />

          {preview.suggestions.length > 0 && (
            <div className="flex flex-wrap items-center justify-end gap-3">
              <p className="text-sm text-[#5B8797]">Phân bổ là chốt chính thức và gửi thông báo ngay.</p>
              <button
                type="button"
                disabled={busy || items.length === 0 || overbooked.size > 0}
                onClick={() => void confirm()}
                className="min-h-11 rounded-lg bg-[#002941] px-5 text-sm font-bold text-white disabled:opacity-50"
              >
                {busy ? 'Đang phân bổ…' : `Xác nhận ${items.length} phân bổ`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
