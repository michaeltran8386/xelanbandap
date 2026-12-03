import type {
  ApplicationPriority,
  CompanyProfile,
  MajorCode,
  PositionFilterState,
  PositionItem,
} from '@shared/contracts/ojt-contract';
import { Building2, FileText, MapPin } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PositionCardGrid } from '../cards/PositionCardGrid';
import { PositionFilterBar } from '../filter/PositionFilterBar';
import { buildCompanySummaries } from '../shared/ojt-ui-helpers';

export interface StudentDiscoveryTabProps {
  positions: ReadonlyArray<PositionItem>;
  companies?: ReadonlyArray<CompanyProfile>;
  filters: PositionFilterState;
  onFilterChange: (nextFilters: PositionFilterState) => void;
  defaultStudentMajor?: MajorCode;
  serverTime: string;
  hasSubmitted: boolean;
  selectedNv1: PositionItem | null;
  selectedNv2: PositionItem | null;
  onSelectPosition: (position: PositionItem) => void;
  onSelectPreference: (position: PositionItem, priority: ApplicationPriority) => void;
  onClearPreferences: () => void;
  onOpenSubmitModal: () => void;
  onOpenProfileForm: () => void;
}

export function StudentDiscoveryTab({
  companies,
  positions,
  filters,
  onFilterChange,
  defaultStudentMajor,
  serverTime,
  hasSubmitted,
  selectedNv1,
  selectedNv2,
  onSelectPosition,
  onSelectPreference,
  onClearPreferences,
  onOpenSubmitModal,
  onOpenProfileForm,
}: StudentDiscoveryTabProps) {
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('ALL');

  const companySummaries = useMemo(
    () => buildCompanySummaries(positions, companies),
    [positions, companies],
  );

  const visiblePositions = useMemo(
    () =>
      selectedCompanyId === 'ALL'
        ? positions
        : positions.filter((pos) => pos.companyId === selectedCompanyId),
    [positions, selectedCompanyId],
  );

  const totalRemaining = companySummaries.reduce(
    (sum, item) => sum + item.remainingSlots,
    0,
  );

  return (
    <div className="space-y-5">
      {/* Partner Companies Directory Strip */}
      <section aria-label="Danh sách doanh nghiệp tham gia đợt OJT" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[#002941]">
              Doanh nghiệp tiếp nhận đợt OJT ({companySummaries.length})
            </h2>
            <p className="text-xs text-[#5B8797]">
              Chọn doanh nghiệp để xem nhanh các vị trí đang tuyển hoặc xem toàn bộ vị trí bên dưới.
            </p>
          </div>
          {!hasSubmitted && (
            <button
              type="button"
              onClick={onOpenProfileForm}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#002941] bg-white px-3 py-2 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7]"
            >
              <FileText size={14} aria-hidden="true" />
              Form thông tin &amp; File CV
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setSelectedCompanyId('ALL')}
            aria-pressed={selectedCompanyId === 'ALL'}
            className={`ojt-card-lift flex flex-col justify-between rounded-xl border p-4 text-left ${
              selectedCompanyId === 'ALL'
                ? 'border-[#002941] bg-white ring-2 ring-[#002941]/15'
                : 'border-[#DCE7EC] bg-white hover:border-[#5B8797]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#002941] text-xs font-extrabold text-white">
                ALL
              </span>
              <span className="rounded-full bg-[#EEF5F7] px-2.5 py-0.5 text-xs font-bold text-[#002941] tabular-nums">
                {positions.length} vị trí
              </span>
            </div>
            <div className="mt-3">
              <p className="text-sm font-bold text-[#002941]">Tất cả Doanh nghiệp</p>
              <p className="mt-0.5 text-xs text-[#5B8797] tabular-nums">
                Còn {totalRemaining} chỗ phù hợp bộ lọc
              </p>
            </div>
          </button>

          {companySummaries.map((item) => {
            const isSelected = selectedCompanyId === item.profile.id;
            return (
              <button
                key={item.profile.id}
                type="button"
                onClick={() => setSelectedCompanyId(item.profile.id)}
                aria-pressed={isSelected}
                className={`ojt-card-lift flex flex-col justify-between rounded-xl border p-4 text-left ${
                  isSelected
                    ? 'border-[#002941] bg-white ring-2 ring-[#002941]/15'
                    : 'border-[#DCE7EC] bg-white hover:border-[#5B8797]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B8797]">
                    <Building2 size={14} aria-hidden="true" />
                    {item.profile.shortName}
                  </span>
                  <span className="rounded-full bg-[#EEF5F7] px-2.5 py-0.5 text-xs font-bold text-[#002941] tabular-nums">
                    {item.positions.length} vị trí
                  </span>
                </div>
                <div className="mt-2.5">
                  <p className="font-bold text-[#002941]">{item.profile.name}</p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-[#5B8797]">
                    {item.profile.industry}
                  </p>
                  <p className="mt-1.5 flex items-center justify-between text-[11px] text-[#334E5C]">
                    <span className="inline-flex min-w-0 items-center gap-1 truncate">
                      <MapPin size={11} aria-hidden="true" className="shrink-0 text-[#5B8797]" />
                      <span className="truncate">{item.profile.address}</span>
                    </span>
                    <span className="ml-2 shrink-0 font-bold text-[#002941] tabular-nums">
                      Còn {item.remainingSlots} chỗ
                    </span>
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected NV1 / NV2 Action Bar */}
      {!hasSubmitted && (selectedNv1 || selectedNv2) && (
        <div
          role="region"
          aria-label="Nguyện vọng đã chọn"
          className="ojt-banner-enter flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B6DFED] bg-[#EEF5F7] px-4 py-3 text-sm text-[#002941]"
        >
          <div className="space-y-1">
            <p>
              <strong>NV1:</strong>{' '}
              {selectedNv1
                ? `${selectedNv1.title} · ${selectedNv1.companyName}`
                : 'Chưa chọn (bắt buộc)'}
            </p>
            <p>
              <strong>NV2:</strong>{' '}
              {selectedNv2
                ? `${selectedNv2.title} · ${selectedNv2.companyName}`
                : 'Không chọn (tùy chọn)'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onClearPreferences}
              className="rounded-lg border border-[#002941] bg-white px-3 py-2 text-xs font-bold text-[#002941] hover:bg-[#F4F8FA]"
            >
              Bỏ chọn
            </button>
            <button
              type="button"
              onClick={onOpenProfileForm}
              className="rounded-lg border border-[#002941] bg-white px-3 py-2 text-xs font-bold text-[#002941] hover:bg-[#F4F8FA]"
            >
              Xem Form &amp; CV
            </button>
            <button
              type="button"
              disabled={!selectedNv1}
              onClick={onOpenSubmitModal}
              className="rounded-lg bg-[#002941] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#003b5c] disabled:opacity-50"
            >
              Kiểm tra &amp; nộp
            </button>
          </div>
        </div>
      )}

      {/* Position Filter Bar + Grid */}
      <PositionFilterBar
        filters={filters}
        onFilterChange={(next) => {
          setSelectedCompanyId('ALL');
          onFilterChange(next);
        }}
        defaultStudentMajor={defaultStudentMajor}
        totalResults={visiblePositions.length}
      />

      <PositionCardGrid
        positions={visiblePositions}
        viewerRole="STUDENT"
        studentMajor={defaultStudentMajor}
        serverNow={serverTime}
        selectedNv1Id={selectedNv1?.id ?? null}
        selectedNv2Id={selectedNv2?.id ?? null}
        hasSubmittedInPeriod={hasSubmitted}
        onSelectPosition={onSelectPosition}
        onSelectPreference={onSelectPreference}
      />
    </div>
  );
}
