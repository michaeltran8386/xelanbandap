interface LoadingSkeletonProps {
  variant?: 'positions' | 'status';
}

export function LoadingSkeleton({ variant = 'positions' }: LoadingSkeletonProps) {
  return (
    <section role="status" aria-busy="true" aria-label="Đang tải dữ liệu OJT">
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          @keyframes ojt-skeleton-shimmer {
            from { transform: translateX(-100%); }
            to { transform: translateX(100%); }
          }
          .ojt-skeleton-card::after {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(105deg, transparent 38%, rgb(255 255 255 / 65%) 50%, transparent 62%);
            animation: ojt-skeleton-shimmer 1.6s ease-in-out 3 both;
            pointer-events: none;
          }
        }
      `}</style>
      <div aria-hidden="true" className="grid gap-4 md:grid-cols-2">
        {[1, 2].map((card) => (
          <div key={card} className="ojt-skeleton-card relative space-y-3 overflow-hidden rounded-xl border border-slate-200 bg-white p-4">
            <div className="h-4 w-2/3 rounded bg-[#dcebf0]" />
            <div className="h-3 w-1/2 rounded bg-[#dcebf0]" />
            <div className={`rounded-lg bg-[#eef5f7] ${variant === 'status' ? 'h-24' : 'h-12'}`} />
          </div>
        ))}
      </div>
    </section>
  );
}
