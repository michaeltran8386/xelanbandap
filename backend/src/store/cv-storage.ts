/** One uploaded CV. Files are immutable: a new upload gets a new id, so submitted snapshots keep theirs. */
export interface CvFileRecord {
  id: string;
  studentId: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

export interface CvFileStorage {
  saveCv(record: CvFileRecord, content: Buffer): Promise<void>;
  getCv(id: string): Promise<{ record: CvFileRecord; content: Buffer } | null>;
}

/** Process-local storage for tests and the in-memory mode (lost on restart). */
export class MemoryCvStorage implements CvFileStorage {
  private files = new Map<string, { record: CvFileRecord; content: Buffer }>();

  async saveCv(record: CvFileRecord, content: Buffer): Promise<void> {
    this.files.set(record.id, { record: { ...record }, content: Buffer.from(content) });
  }

  async getCv(id: string): Promise<{ record: CvFileRecord; content: Buffer } | null> {
    const found = this.files.get(id);
    return found ? { record: { ...found.record }, content: Buffer.from(found.content) } : null;
  }
}

export const MAX_CV_BYTES = 5 * 1024 * 1024;
export const CV_URL_PREFIX = '/api/cv-files/';

/** True when the bytes really are a PDF (magic header), whatever the file name says. */
export function looksLikePdf(content: Buffer): boolean {
  // "%PDF-" may follow a few junk bytes in some generators; the spec allows it within the first 1 KB.
  return content.subarray(0, 1024).includes(Buffer.from('%PDF-'));
}

/** Keeps a readable name but strips paths, control and header-breaking characters. */
export function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const cleaned = base
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f"<>|:*?]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  const named = cleaned || 'CV';
  return /\.pdf$/i.test(named) ? named : `${named}.pdf`;
}
