import type { MajorCode, PositionFilterState, WorkMode } from '@shared/contracts/ojt-contract';
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';

export interface PositionFilterBarProps {
  filters: PositionFilterState;
  onFilterChange: (nextFilters: PositionFilterState) => void;
  defaultStudentMajor?: MajorCode;
  totalResults?: number;
}

export function PositionFilterBar({ filters, onFilterChange, defaultStudentMajor, totalResults }: PositionFilterBarProps) {
  const updateField = <K extends keyof PositionFilterState>(key: K, value: PositionFilterState[K]) => {
    onFilterChange({ ...filters, [key]: value });
  };

  return (
    <section aria-label="Bộ lọc vị trí tuyển dụng" className="position-filters">
      <div className="filter-heading">
        <h2><SlidersHorizontal size={17} aria-hidden="true" /> Lọc vị trí OJT</h2>
        {totalResults !== undefined && <span data-testid="position-filter-count" className="result-count" role="status">{totalResults} vị trí</span>}
        <button type="button" className="filter-reset" onClick={() => onFilterChange({
          periodId: filters.periodId, major: defaultStudentMajor, status: filters.status,
        })}><RotateCcw size={14} aria-hidden="true" /> Đặt lại</button>
      </div>
      <div className="filter-fields">
        <label className="filter-search">
          <span>Từ khóa</span>
          <div className="search-control">
            <Search size={17} aria-hidden="true" />
            <input type="search" value={filters.keyword ?? ''} onChange={(e) => updateField('keyword', e.target.value || undefined)}
              placeholder="Tên vị trí, công ty, địa điểm…" aria-label="Tìm kiếm vị trí theo từ khóa" />
          </div>
        </label>
        <label><span>Ngành học</span>
          <select aria-label="Lọc theo ngành học" value={filters.major ?? ''} onChange={(e) => updateField('major', (e.target.value || undefined) as MajorCode | undefined)}>
            <option value="">Tất cả ngành</option>
            <option value="KTPM">KTPM — Kỹ thuật phần mềm</option>
            <option value="ATTT">ATTT — An toàn thông tin</option>
            <option value="AI">AI — Trí tuệ nhân tạo</option>
          </select>
        </label>
        <label><span>Hình thức làm việc</span>
          <select aria-label="Lọc theo hình thức làm việc" value={filters.workMode ?? ''} onChange={(e) => updateField('workMode', (e.target.value || undefined) as WorkMode | undefined)}>
            <option value="">Mọi hình thức</option>
            <option value="ONSITE">Tại văn phòng</option>
            <option value="HYBRID">Linh hoạt (Hybrid)</option>
            <option value="REMOTE">Từ xa (Remote)</option>
          </select>
        </label>
        <label><span>Thời gian còn lại</span>
          <select aria-label="Lọc theo số ngày còn lại tối thiểu" value={filters.minDaysLeft ?? ''} onChange={(e) => updateField('minDaysLeft', e.target.value ? Number(e.target.value) : undefined)}>
            <option value="">Mọi hạn nộp</option>
            <option value="3">Ít nhất 3 ngày</option>
            <option value="7">Ít nhất 7 ngày</option>
            <option value="14">Ít nhất 14 ngày</option>
          </select>
        </label>
      </div>
      <p className="filter-sort">Sắp xếp theo hạn nộp sớm nhất</p>
    </section>
  );
}
