import type { OjtPeriod } from '@shared/contracts/ojt-contract';
import { AlertTriangle, CalendarClock, CalendarPlus, CheckCircle2, Pencil, Power } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ojtApiClient, OjtClientError } from '../../api/ojt-client';
import {
  formatDateTimeVi,
  formatPeriodLifecycle,
  fromVnDateTimeInput,
  toVnDateTimeInput,
} from './admin-helpers';

export interface AdminPeriodsTabProps {
  periods: readonly OjtPeriod[];
  serverTime: string;
  onRefresh: () => Promise<void>;
}

interface PeriodDraft {
  id: string | null;
  name: string;
  startAt: string;
  endAt: string;
  activate: boolean;
}

const EMPTY_DRAFT: PeriodDraft = { id: null, name: '', startAt: '', endAt: '', activate: false };

const LIFECYCLE_CLASS: Record<string, string> = {
  'Sắp diễn ra': 'border-[#B6DFED] bg-[#EEF5F7] text-[#002941]',
  'Đang diễn ra': 'border-emerald-200 bg-emerald-50 text-emerald-800',
  'Đã kết thúc tuyển': 'border-[#DCE7EC] bg-white text-[#506B79]',
};

/** Suggests the next free window: starts right after the latest period, lasts 10 weeks. */
function suggestNextWindow(periods: readonly OjtPeriod[], serverTime: string): Pick<PeriodDraft, 'startAt' | 'endAt'> {
  const latestEnd = Math.max(Date.parse(serverTime), ...periods.map((p) => Date.parse(p.endAt)));
  const start = new Date(latestEnd + 60 * 1000);
  const end = new Date(start.getTime() + 70 * 24 * 60 * 60 * 1000);
  return { startAt: toVnDateTimeInput(start.toISOString()), endAt: toVnDateTimeInput(end.toISOString()) };
}

export function AdminPeriodsTab({ periods, serverTime, onRefresh }: AdminPeriodsTabProps) {
  const [draft, setDraft] = useState<PeriodDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<{ field: 'name' | 'startAt' | 'endAt' | 'form'; message: string } | null>(null);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const sorted = useMemo(
    () => [...periods].sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt)),
    [periods],
  );

  const openCreate = () => {
    setFormError(null);
    setDraft({ ...EMPTY_DRAFT, ...suggestNextWindow(periods, serverTime) });
  };

  const openEdit = (period: OjtPeriod) => {
    setFormError(null);
    setDraft({
      id: period.id,
      name: period.name,
      startAt: toVnDateTimeInput(period.startAt),
      endAt: toVnDateTimeInput(period.endAt),
      activate: period.isActive,
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    setFormError(null);
    if (draft.name.trim().length < 3) {
      setFormError({ field: 'name', message: 'Tên đợt cần ít nhất 3 ký tự.' });
      return;
    }
    let startAt: string;
    let endAt: string;
    try {
      startAt = fromVnDateTimeInput(draft.startAt);
      endAt = fromVnDateTimeInput(draft.endAt);
    } catch (err) {
      setFormError({ field: 'startAt', message: err instanceof Error ? err.message : 'Thời gian không hợp lệ.' });
      return;
    }
    if (Date.parse(endAt) <= Date.parse(startAt)) {
      setFormError({ field: 'endAt', message: 'Thời điểm kết thúc phải sau thời điểm bắt đầu.' });
      return;
    }

    setBusy(true);
    try {
      if (draft.id) {
        await ojtApiClient.updatePeriod(draft.id, {
          name: draft.name.trim(),
          startAt,
          endAt,
          ...(draft.activate ? { isActive: true } : {}),
        });
        setBanner({ kind: 'ok', text: `Đã cập nhật ${draft.name.trim()}.` });
      } else {
        await ojtApiClient.createPeriod({ name: draft.name.trim(), startAt, endAt, activate: draft.activate });
        setBanner({
          kind: 'ok',
          text: draft.activate
            ? `Đã tạo và mở ${draft.name.trim()}. Sinh viên và doanh nghiệp đã nhận thông báo.`
            : `Đã tạo ${draft.name.trim()} ở trạng thái chưa mở.`,
        });
      }
      setDraft(null);
      await onRefresh();
    } catch (err) {
      if (err instanceof OjtClientError && err.code === 'CONFLICT_PERIOD_OVERLAP') {
        const d = err.details as { name?: string; startAt?: string; endAt?: string } | undefined;
        setFormError({
          field: 'startAt',
          message: `Khung thời gian trùng với ${d?.name ?? 'đợt khác'} (${d?.startAt ? formatDateTimeVi(d.startAt) : ''} – ${d?.endAt ? formatDateTimeVi(d.endAt) : ''}).`,
        });
      } else {
        setFormError({ field: 'form', message: err instanceof Error ? err.message : 'Không lưu được đợt.' });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleActivate = async (period: OjtPeriod) => {
    setBusy(true);
    setBanner(null);
    try {
      await ojtApiClient.updatePeriod(period.id, { isActive: true });
      setBanner({ kind: 'ok', text: `${period.name} là đợt hiện hành. Đã gửi thông báo mở đợt.` });
      await onRefresh();
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Không mở được đợt.' });
    } finally {
      setBusy(false);
    }
  };

  const fieldClass = (field: string) =>
    `mt-1 w-full rounded-lg border px-3 py-2 text-base text-[#002941] focus:outline-none focus:ring-2 focus:ring-[#002941] ${
      formError?.field === field ? 'border-[#FD6E6E]' : 'border-[#DCE7EC]'
    }`;

  return (
    <div className="space-y-5">
      <section
        aria-labelledby="periods-title"
        className="space-y-4 rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-[#002941] p-2.5 text-[#B6DFED]">
              <CalendarClock size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 id="periods-title" className="text-lg font-bold text-[#002941]">Đợt OJT</h2>
              <p className="mt-1 text-sm text-[#5B8797]">
                Nhà trường quy định thời gian từng đợt. Các đợt không được trùng khung giờ; tại một thời điểm chỉ có một đợt hiện hành.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#002941] px-4 py-2 text-sm font-bold text-white hover:bg-[#003b5c]"
          >
            <CalendarPlus size={16} aria-hidden="true" /> Tạo đợt mới
          </button>
        </div>

        {banner && (
          <div
            role={banner.kind === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ${
              banner.kind === 'error'
                ? 'border-[#FD6E6E] bg-[#FFF4F3] text-[#9F2C2C]'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            {banner.kind === 'error' ? <AlertTriangle size={16} aria-hidden="true" className="mt-0.5" /> : <CheckCircle2 size={16} aria-hidden="true" className="mt-0.5" />}
            <span>{banner.text}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="text-xs text-[#5B8797]">
              <tr className="border-b border-[#DCE7EC]">
                <th className="py-2 pr-3 font-semibold">Đợt</th>
                <th className="py-2 pr-3 font-semibold">Bắt đầu</th>
                <th className="py-2 pr-3 font-semibold">Kết thúc nhận NV</th>
                <th className="py-2 pr-3 font-semibold">Tình trạng</th>
                <th className="py-2 text-right font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((period) => {
                const lifecycle = formatPeriodLifecycle(period, serverTime);
                return (
                  <tr key={period.id} className="border-b border-[#EEF5F7] align-middle">
                    <td className="py-3 pr-3">
                      <p className="font-bold text-[#002941]">{period.name}</p>
                      {period.isActive && (
                        <span className="mt-1 inline-block rounded-full bg-[#002941] px-2 py-0.5 text-xs font-semibold text-white">
                          Đợt hiện hành
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-3 tabular-nums">{formatDateTimeVi(period.startAt)}</td>
                    <td className="whitespace-nowrap py-3 pr-3 tabular-nums">{formatDateTimeVi(period.endAt)}</td>
                    <td className="py-3 pr-3">
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${LIFECYCLE_CLASS[lifecycle] ?? ''}`}>
                        {lifecycle}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(period)}
                          className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[#DCE7EC] px-3 text-xs font-bold text-[#002941] hover:border-[#002941]"
                        >
                          <Pencil size={14} aria-hidden="true" /> Sửa
                        </button>
                        {!period.isActive && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleActivate(period)}
                            className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[#002941] px-3 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7] disabled:opacity-50"
                          >
                            <Power size={14} aria-hidden="true" /> Đặt làm hiện hành
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {draft && (
        <section
          aria-labelledby="period-form-title"
          className="rounded-xl border border-[#002941] bg-white p-5 shadow-xs sm:p-6"
        >
          <h3 id="period-form-title" className="text-base font-bold text-[#002941]">
            {draft.id ? `Sửa ${draft.name}` : 'Tạo đợt OJT mới'}
          </h3>
          <p className="mt-1 text-sm text-[#5B8797]">
            Giờ nhập theo giờ Việt Nam. Sau "Kết thúc nhận NV", sinh viên không nộp thêm được và Nhà trường bắt đầu phân bổ.
          </p>
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
            <label className="text-sm font-semibold text-[#002941] sm:col-span-2" htmlFor="period-name">
              Tên đợt
              <input
                id="period-name"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Đợt OJT Summer 2027"
                className={fieldClass('name')}
                aria-invalid={formError?.field === 'name'}
              />
            </label>
            <label className="text-sm font-semibold text-[#002941]" htmlFor="period-start">
              Bắt đầu
              <input
                id="period-start"
                type="datetime-local"
                value={draft.startAt}
                onChange={(e) => setDraft({ ...draft, startAt: e.target.value })}
                className={fieldClass('startAt')}
                aria-invalid={formError?.field === 'startAt'}
              />
            </label>
            <label className="text-sm font-semibold text-[#002941]" htmlFor="period-end">
              Kết thúc nhận nguyện vọng
              <input
                id="period-end"
                type="datetime-local"
                value={draft.endAt}
                onChange={(e) => setDraft({ ...draft, endAt: e.target.value })}
                className={fieldClass('endAt')}
                aria-invalid={formError?.field === 'endAt'}
              />
            </label>
            {formError && (
              <p role="alert" className="text-sm font-semibold text-[#9F2C2C] sm:col-span-2">
                {formError.message}
              </p>
            )}
            <label className="flex items-center gap-2 text-sm text-[#002941] sm:col-span-2" htmlFor="period-activate">
              <input
                id="period-activate"
                type="checkbox"
                checked={draft.activate}
                onChange={(e) => setDraft({ ...draft, activate: e.target.checked })}
                className="h-5 w-5 accent-[#002941]"
              />
              Đặt làm đợt hiện hành và thông báo cho sinh viên, doanh nghiệp
            </label>
            <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDraft(null)}
                className="min-h-11 rounded-lg border border-[#DCE7EC] px-4 text-sm font-bold text-[#002941]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-11 rounded-lg bg-[#002941] px-4 text-sm font-bold text-white disabled:opacity-50"
              >
                {busy ? 'Đang lưu…' : draft.id ? 'Lưu thay đổi' : 'Tạo đợt'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
