import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { ojtApiClient } from '../../api/ojt-client';

export interface CvOpenButtonProps {
  cvFileUrl: string;
  label?: string;
  className?: string;
}

/**
 * Opens a CV PDF in a new tab. Stored CVs need the login token, so the file is fetched first and
 * shown from a local object URL; a plain link would hit the API without credentials.
 */
export function CvOpenButton({ cvFileUrl, label = 'Mở tệp CV', className }: CvOpenButtonProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when the browser blocked the new tab: the user clicks this link instead (a real click is allowed).
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  const open = async () => {
    setError(null);
    setFallbackUrl(null);
    // Open the tab during the click so popup blockers allow it, then point it at the file.
    const win = window.open('', '_blank');
    setBusy(true);
    try {
      const url = await ojtApiClient.getCvObjectUrl(cvFileUrl);
      if (win && !win.closed) {
        win.opener = null;
        win.location.href = url;
        // Give the new tab time to load before the URL is released.
        if (url !== cvFileUrl) window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        setFallbackUrl(url);
      }
    } catch (err) {
      win?.close();
      setError(err instanceof Error ? err.message : 'Không mở được tệp CV.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void open()}
        disabled={busy}
        className={
          className ??
          'inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#002941] px-3 py-2 text-xs font-bold text-white hover:bg-[#003b5c] disabled:opacity-60'
        }
      >
        <ExternalLink size={13} aria-hidden="true" />
        {busy ? 'Đang mở…' : label}
      </button>
      {fallbackUrl && (
        <a
          href={fallbackUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-[#002941] underline"
        >
          Trình duyệt chặn tab mới, bấm vào đây để mở CV
        </a>
      )}
      {error && (
        <span role="alert" className="max-w-xs text-right text-xs font-semibold text-[#9F2C2C]">
          {error}
        </span>
      )}
    </span>
  );
}
