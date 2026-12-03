import type { StudentProfile } from '@shared/contracts/ojt-contract';
import { CheckCircle2, FileText, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { isUploadedCvUrl, ojtApiClient } from '../../api/ojt-client';
import { CvOpenButton } from '../shared/CvOpenButton';

const MAX_BYTES = 5 * 1024 * 1024;

/** Student CV block: shows the current file, lets the student replace it with a PDF ≤ 5 MB. */
export function StudentCvUploader({
  profile,
  locked,
}: {
  profile: Pick<StudentProfile, 'cvFileName' | 'cvFileUrl' | 'cvSizeBytes'>;
  locked: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const uploaded = isUploadedCvUrl(profile.cvFileUrl);

  const upload = async (file: File | undefined) => {
    setError(null);
    setDone(null);
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return setError('Chỉ nhận tệp PDF.');
    if (file.size > MAX_BYTES) return setError(`Tệp ${(file.size / 1024 / 1024).toFixed(1)} MB, vượt quá 5 MB.`);
    setBusy(true);
    try {
      const next = await ojtApiClient.uploadCv(file);
      setDone(`Đã tải lên ${next.cvFileName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được CV lên.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (!locked && !busy) void upload(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="sm:col-span-2">
      <p className="text-xs font-bold text-[#334E5C]">File CV PDF (tối đa 5 MB)</p>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!locked) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`mt-1.5 space-y-3 rounded-xl border border-dashed p-4 ${
          dragging ? 'border-[#002941] bg-[#EEF5F7]' : uploaded ? 'border-[#5B8797] bg-[#F4F8FA]' : 'border-amber-400 bg-amber-50'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-white text-[#9F2C2C] shadow-xs">
              <FileText size={20} aria-hidden="true" />
            </div>
            <div>
              {uploaded ? (
                <>
                  <p className="text-sm font-bold text-[#002941]">{profile.cvFileName}</p>
                  <p className="text-xs text-[#5B8797] tabular-nums">
                    PDF · {(profile.cvSizeBytes / 1024 / 1024).toFixed(2)} MB ·{' '}
                    <span className="font-semibold text-emerald-700">Đã tải lên</span>
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-amber-900">Bạn chưa tải CV lên</p>
                  <p className="text-xs text-amber-900">Doanh nghiệp sẽ mở CV này khi xét hồ sơ của bạn.</p>
                </>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            {uploaded && <CvOpenButton cvFileUrl={profile.cvFileUrl} label="Xem CV" />}
            {!locked && (
              <button
                type="button"
                disabled={busy}
                onClick={() => input.current?.click()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#002941] bg-white px-3 py-2 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7] disabled:opacity-60"
              >
                <Upload size={14} aria-hidden="true" />
                {busy ? 'Đang tải lên…' : uploaded ? 'Thay CV' : 'Tải CV lên'}
              </button>
            )}
          </div>
        </div>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          aria-label="Chọn tệp CV PDF"
          onChange={(e: ChangeEvent<HTMLInputElement>) => void upload(e.target.files?.[0])}
        />
        {!locked && !uploaded && !busy && (
          <p className="text-xs text-[#5B8797]">Kéo thả tệp PDF vào đây hoặc bấm "Tải CV lên".</p>
        )}
        {locked && (
          <p className="text-xs text-[#5B8797]">
            Đơn đã nộp giữ bản CV lúc nộp. Bạn có thể thay CV khi được nộp nguyện vọng bổ sung.
          </p>
        )}
        {error && <p role="alert" className="text-xs font-semibold text-[#9F2C2C]">{error}</p>}
        {done && (
          <p role="status" className="flex items-center gap-1 text-xs font-semibold text-emerald-800">
            <CheckCircle2 size={14} aria-hidden="true" /> {done}
          </p>
        )}
      </div>
    </div>
  );
}
