import type { ApiErrorResponse } from '@shared/contracts/ojt-contract';

export function ErrorRetryBanner({
  response,
  onRetry,
}: {
  response: ApiErrorResponse;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fd6e6e]/40 bg-[#fff4f3] p-4 text-sm text-[#7c2828]">
      <div role="alert" className="min-w-0">
        <p className="font-semibold [overflow-wrap:anywhere]">{response.error.message}</p>
        <p className="text-xs">Mã lỗi {response.error.code}</p>
      </div>
      <button type="button" onClick={onRetry} className="shrink-0 rounded-lg bg-[#002941] px-3 py-2 font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002941]">
        Thử lại
      </button>
    </div>
  );
}
