import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

export const DEFAULT_PAGE_SIZE = 10;

/**
 * Client-side paging. `resetKey` should change whenever filters/search change, so the list
 * jumps back to page 1 instead of showing an empty page.
 */
export function usePagination<T>(items: readonly T[], resetKey: unknown = null, pageSize = DEFAULT_PAGE_SIZE) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  // Items can shrink (e.g. after an action); stay on the last existing page.
  const current = Math.min(page, pageCount);
  const pageItems = useMemo(
    () => items.slice((current - 1) * pageSize, current * pageSize),
    [items, current, pageSize],
  );

  return {
    page: current,
    pageCount,
    pageItems,
    setPage,
    total: items.length,
    from: items.length === 0 ? 0 : (current - 1) * pageSize + 1,
    to: Math.min(current * pageSize, items.length),
  };
}

/** Page numbers to show: first, last, current ±1, with gaps marked as null. */
function pageWindow(page: number, count: number): Array<number | null> {
  const wanted = new Set([1, count, page - 1, page, page + 1].filter((n) => n >= 1 && n <= count));
  const sorted = [...wanted].sort((a, b) => a - b);
  const out: Array<number | null> = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

export function Pagination({
  page,
  pageCount,
  total,
  from,
  to,
  onChange,
  label = 'mục',
}: {
  page: number;
  pageCount: number;
  total: number;
  from: number;
  to: number;
  onChange: (page: number) => void;
  label?: string;
}) {
  if (total === 0) return null;
  const btn =
    'grid min-h-10 min-w-10 place-items-center rounded-lg border px-2 text-xs font-bold tabular-nums disabled:opacity-40';
  return (
    <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-between gap-2 pt-2">
      <p className="text-xs text-[#5B8797] tabular-nums">
        {from}–{to} / {total} {label}
      </p>
      {pageCount > 1 && (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onChange(page - 1)}
            disabled={page <= 1}
            aria-label="Trang trước"
            className={`${btn} border-[#DCE7EC] bg-white text-[#002941] hover:border-[#002941]`}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          {pageWindow(page, pageCount).map((n, i) =>
            n === null ? (
              <span key={`gap-${i}`} className="px-1 text-xs text-[#5B8797]" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => onChange(n)}
                aria-label={`Trang ${n}`}
                aria-current={n === page ? 'page' : undefined}
                className={`${btn} ${
                  n === page
                    ? 'border-[#002941] bg-[#002941] text-white'
                    : 'border-[#DCE7EC] bg-white text-[#002941] hover:border-[#002941]'
                }`}
              >
                {n}
              </button>
            ),
          )}
          <button
            type="button"
            onClick={() => onChange(page + 1)}
            disabled={page >= pageCount}
            aria-label="Trang sau"
            className={`${btn} border-[#DCE7EC] bg-white text-[#002941] hover:border-[#002941]`}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </nav>
  );
}
