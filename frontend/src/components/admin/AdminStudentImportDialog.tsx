import type { ImportStudentRawRow, ImportStudentsResult } from '@shared/contracts/ojt-contract';
import { Upload } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { ojtApiClient } from '../../api/ojt-client';
import { OjtDialog } from '../modal/PositionDetailModal';

export interface AdminStudentImportDialogProps {
  onClose: () => void;
  onImported: (createdCount: number) => Promise<void>;
}

const SAMPLE = `MSSV,Họ tên,Ngành,Email,SĐT,GPA
SE180111,Phạm Thu Trang,KTPM,trangpt@fpt.edu.vn,0912345678,3.2
IA180222,Lê Hoàng Nam,ATTT,namlh@fpt.edu.vn,0987654321,2.9`;

/** Splits one CSV line, honouring double-quoted cells and "" escapes; accepts comma, semicolon or tab. */
function splitCsvLine(line: string, sep: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === sep) {
      cells.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells.map((c) => c.trim());
}

const HEADER_ALIASES: Record<keyof ImportStudentRawRow, string[]> = {
  studentCode: ['mssv', 'masv', 'studentcode', 'ma so sinh vien'],
  fullName: ['ho ten', 'hoten', 'ho va ten', 'fullname', 'name'],
  major: ['nganh', 'chuyen nganh', 'major'],
  email: ['email', 'mail'],
  phone: ['sdt', 'so dien thoai', 'dien thoai', 'phone'],
  gpa: ['gpa', 'diem'],
};

function normalizeHeader(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z ]/g, '')
    .trim();
}

export function parseStudentCsv(text: string): { rows: ImportStudentRawRow[]; error?: string } {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) return { rows: [], error: 'Cần một dòng tiêu đề và ít nhất một dòng sinh viên.' };
  const sep = [',', ';', '\t'].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const header = splitCsvLine(lines[0], sep).map(normalizeHeader);
  const index = {} as Record<keyof ImportStudentRawRow, number>;
  for (const key of Object.keys(HEADER_ALIASES) as Array<keyof ImportStudentRawRow>) {
    const at = header.findIndex((h) => HEADER_ALIASES[key].includes(h));
    if (at < 0) return { rows: [], error: `Thiếu cột "${HEADER_ALIASES[key][0].toUpperCase()}" ở dòng tiêu đề.` };
    index[key] = at;
  }
  const rows = lines.slice(1).map((line) => {
    const cells = splitCsvLine(line, sep);
    return {
      studentCode: cells[index.studentCode] ?? '',
      fullName: cells[index.fullName] ?? '',
      major: cells[index.major] ?? '',
      email: cells[index.email] ?? '',
      phone: cells[index.phone] ?? '',
      gpa: cells[index.gpa] ?? '',
    };
  });
  return { rows };
}

const STATUS_META = {
  VALID: { label: 'Hợp lệ', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  EXISTING: { label: 'Đã có', className: 'border-[#DCE7EC] bg-[#EEF5F7] text-[#506B79]' },
  ERROR: { label: 'Lỗi', className: 'border-[#FD6E6E]/45 bg-[#FFF4F3] text-[#9F2C2C]' },
} as const;

export function AdminStudentImportDialog({ onClose, onImported }: AdminStudentImportDialogProps) {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ImportStudentRawRow[]>([]);
  const [result, setResult] = useState<ImportStudentsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = async (source: string) => {
    setError(null);
    setResult(null);
    const parsed = parseStudentCsv(source);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setBusy(true);
    try {
      const res = await ojtApiClient.importStudents({ rows: parsed.rows, dryRun: true });
      setRows(parsed.rows);
      setResult(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không kiểm tra được file.');
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const content = await file.text();
    setText(content);
    await check(content);
  };

  const commit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await ojtApiClient.importStudents({ rows, dryRun: false });
      await onImported(res.data.createdCount);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không nhập được danh sách.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <OjtDialog title="Nhập danh sách sinh viên đủ điều kiện OJT" busy={busy} onClose={onClose}>
      <div className="space-y-4 text-sm">
        <p className="text-[#5B8797]">
          File CSV gồm các cột MSSV, Họ tên, Ngành (KTPM/ATTT/AI), Email, SĐT, GPA. Mỗi sinh viên mới được gắn CV học vụ mặc định để Nhà trường xếp chỗ nếu không tự nộp form.
        </p>

        {!result && (
          <>
            <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#5B8797] bg-[#F4F8FA] px-4 py-3 font-semibold text-[#002941] hover:bg-[#EEF5F7]">
              <Upload size={16} aria-hidden="true" /> Chọn file CSV
              <input type="file" accept=".csv,text/csv,.txt" className="sr-only" onChange={(e) => void handleFile(e)} />
            </label>
            <label className="block font-semibold text-[#002941]" htmlFor="import-csv-text">
              Hoặc dán nội dung
              <textarea
                id="import-csv-text"
                rows={6}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={SAMPLE}
                className="mt-1 w-full rounded-lg border border-[#DCE7EC] px-3 py-2 font-mono text-sm text-[#002941]"
              />
            </label>
            <div className="flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={() => setText(SAMPLE)}
                className="min-h-11 rounded-lg border border-[#DCE7EC] px-3 text-sm font-semibold text-[#334E5C]"
              >
                Điền mẫu
              </button>
              <button
                type="button"
                disabled={busy || !text.trim()}
                onClick={() => void check(text)}
                className="min-h-11 rounded-lg bg-[#002941] px-4 text-sm font-bold text-white disabled:opacity-50"
              >
                {busy ? 'Đang kiểm tra…' : 'Kiểm tra dữ liệu'}
              </button>
            </div>
          </>
        )}

        {result && (
          <>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className={`rounded-full border px-3 py-1 ${STATUS_META.VALID.className}`}>Hợp lệ: {result.validCount}</span>
              <span className={`rounded-full border px-3 py-1 ${STATUS_META.EXISTING.className}`}>Đã có, bỏ qua: {result.existingCount}</span>
              <span className={`rounded-full border px-3 py-1 ${STATUS_META.ERROR.className}`}>Lỗi: {result.errorCount}</span>
            </div>
            <div className="max-h-64 overflow-auto rounded-lg border border-[#DCE7EC]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#F4F8FA] text-[#5B8797]">
                  <tr>
                    <th className="px-2 py-1.5 font-semibold">Dòng</th>
                    <th className="px-2 py-1.5 font-semibold">MSSV</th>
                    <th className="px-2 py-1.5 font-semibold">Họ tên</th>
                    <th className="px-2 py-1.5 font-semibold">Kết quả</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr key={row.rowNumber} className="border-t border-[#EEF5F7] align-top">
                      <td className="px-2 py-1.5 tabular-nums">{row.rowNumber + 1}</td>
                      <td className="px-2 py-1.5">{row.studentCode || '—'}</td>
                      <td className="px-2 py-1.5">{row.fullName || '—'}</td>
                      <td className="px-2 py-1.5">
                        <span className={`rounded-full border px-2 py-0.5 font-semibold ${STATUS_META[row.status].className}`}>
                          {STATUS_META[row.status].label}
                        </span>
                        {row.message && <p className="mt-1 text-[#5B8797]">{row.message}</p>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-[#5B8797]">Dòng lỗi và dòng đã có sẽ được bỏ qua. Sửa file rồi kiểm tra lại nếu cần.</p>
          </>
        )}

        {error && <p role="alert" className="font-semibold text-[#9F2C2C]">{error}</p>}

        <div className="flex flex-wrap justify-end gap-2">
          {result && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setResult(null)}
              className="min-h-11 rounded-lg border border-[#DCE7EC] px-4 text-sm font-bold text-[#002941]"
            >
              Sửa dữ liệu
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-11 rounded-lg border border-[#DCE7EC] px-4 text-sm font-bold text-[#002941]"
          >
            Đóng
          </button>
          {result && (
            <button
              type="button"
              disabled={busy || result.validCount === 0}
              onClick={() => void commit()}
              className="min-h-11 rounded-lg bg-[#002941] px-4 text-sm font-bold text-white disabled:opacity-50"
            >
              {busy ? 'Đang nhập…' : `Nhập ${result.validCount} sinh viên`}
            </button>
          )}
        </div>
      </div>
    </OjtDialog>
  );
}
