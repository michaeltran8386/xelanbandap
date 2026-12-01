import type {
  MajorCode,
  PositionFilterState,
  WorkMode,
} from '@shared/contracts/ojt-contract';
import { Filter, RotateCcw, Search } from 'lucide-react';

export interface PositionFilterBarProps {
  filters: PositionFilterState;
  onFilterChange: (nextFilters: PositionFilterState) => void;
  defaultStudentMajor?: MajorCode;
  totalResults?: number;
}

const MAJOR_OPTIONS: Array<{ value: '' | MajorCode; label: string }> = [
  { value: '', label: 'Tất cả ngành' },
  { value: 'KTPM', label: 'KTPM — Kỹ thuật phần mềm' },
  { value: 'ATTT', label: 'ATTT — An toàn thông tin' },
  { value: 'AI', label: 'AI — Trí tuệ nhân tạo' },
];

const WORK_MODE_OPTIONS: Array<{ value: '' | WorkMode; label: string }> = [
  { value: '', label: 'Mọi hình thức' },
  { value: 'ONSITE', label: 'ONSITE (Tại văn phòng)' },
  { value: 'HYBRID', label: 'HYBRID (Linh hoạt)' },
  { value: 'REMOTE', label: 'REMOTE (Từ xa)' },
];

const DAYS_LEFT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Mọi hạn nộp' },
  { value: '3', label: 'Còn ít nhất 3 ngày' },
  { value: '7', label: 'Còn ít nhất 7 ngày' },
  { value: '14', label: 'Còn ít nhất 14 ngày' },
];

export function PositionFilterBar({
  filters,
  onFilterChange,
  defaultStudentMajor,
  totalResults,
}: PositionFilterBarProps) {
  const updateField = <K extends keyof PositionFilterState>(
    key: K,
    value: PositionFilterState[K],
  ) => {
    onFilterChange({
      ...filters,
      [key]: value,
    });
  };

  const handleReset = () => {
    onFilterChange({
      periodId: filters.periodId,
      major: defaultStudentMajor,
      workMode: undefined,
      minDaysLeft: undefined,
      keyword: undefined,
      status: filters.status,
    });
  };

  return (
    <section
      aria-label="Bộ lọc vị trí tuyển dụng"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Filter className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <span>Lọc vị trí OJT</span>
          {totalResults !== undefined && (
            <span
              data-testid="position-filter-count"
              className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700"
            >
              {totalResults} vị trí
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Sắp xếp: Hạn nộp sớm nhất</span>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Đặt lại
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Từ khóa</span>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={filters.keyword ?? ''}
              onChange={(e) =>
                updateField('keyword', e.target.value.length > 0 ? e.target.value : undefined)
              }
              placeholder="Tên vị trí, công ty, địa điểm..."
              aria-label="Tìm kiếm vị trí theo từ khóa"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Ngành học</span>
          <select
            value={filters.major ?? ''}
            onChange={(e) =>
              updateField(
                'major',
                e.target.value ? (e.target.value as MajorCode) : undefined,
              )
            }
            aria-label="Lọc theo ngành học"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            {MAJOR_OPTIONS.map((opt) => (
              <option key={opt.value || 'ALL'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">
            Hình thức làm việc
          </span>
          <select
            value={filters.workMode ?? ''}
            onChange={(e) =>
              updateField(
                'workMode',
                e.target.value ? (e.target.value as WorkMode) : undefined,
              )
            }
            aria-label="Lọc theo hình thức làm việc"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            {WORK_MODE_OPTIONS.map((opt) => (
              <option key={opt.value || 'ALL'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">
            Số ngày còn lại tối thiểu
          </span>
          <select
            value={filters.minDaysLeft !== undefined ? String(filters.minDaysLeft) : ''}
            onChange={(e) =>
              updateField(
                'minDaysLeft',
                e.target.value ? Number(e.target.value) : undefined,
              )
            }
            aria-label="Lọc theo số ngày còn lại tối thiểu"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            {DAYS_LEFT_OPTIONS.map((opt) => (
              <option key={opt.value || 'ALL'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  );
}
