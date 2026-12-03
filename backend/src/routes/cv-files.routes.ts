import { createHash, randomUUID } from 'node:crypto';
import express, { Router } from 'express';
import {
  UpdateStudentProfilePayloadSchema,
  type StudentProfile,
} from '../../../shared/contracts/ojt-contract.ts';
import { requireRole } from '../middleware/auth-role.ts';
import { AppError, sendSuccess, toIsoPlus7 } from '../middleware/error-handler.ts';
import {
  CV_URL_PREFIX,
  looksLikePdf,
  MAX_CV_BYTES,
  sanitizeFileName,
  type CvFileStorage,
} from '../store/cv-storage.ts';
import type { OjtDatabase } from '../store/ojt-database.ts';

/**
 * CV files:
 * - PUT /students/me/cv   STUDENT; body = raw PDF bytes (≤ 5 MB), header X-File-Name (URI-encoded).
 *                         Stores a new immutable file and points the profile at it.
 * - GET /cv-files/:id     School, the owner, and companies the student applied to / was invited by /
 *                         was placed at. Served inline as application/pdf, never cached by proxies.
 */
export function createCvFilesRouter(store: OjtDatabase, storage: CvFileStorage): Router {
  const router = Router();
  const serverTime = () => toIsoPlus7(store.getNow());

  router.put(
    '/students/me/cv',
    requireRole(['STUDENT']),
    // Accept any content type; the bytes themselves are checked below. 1 MB slack for a clear 400.
    express.raw({ type: () => true, limit: MAX_CV_BYTES + 1024 * 1024 }),
    async (req, res) => {
      const content = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (content.length === 0) throw new AppError(400, 'VALIDATION_ERROR', 'Chưa chọn tệp CV');
      if (content.length > MAX_CV_BYTES) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Tệp CV vượt quá 5 MB');
      }
      if (!looksLikePdf(content)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Tệp không phải PDF hợp lệ');
      }

      let rawName = 'CV.pdf';
      try {
        rawName = decodeURIComponent(req.header('x-file-name') ?? 'CV.pdf');
      } catch {
        // keep default
      }
      const studentId = req.auth!.userId;
      const record = {
        id: `CV_${randomUUID()}`,
        studentId,
        fileName: sanitizeFileName(rawName),
        sizeBytes: content.length,
        sha256: createHash('sha256').update(content).digest('hex'),
        createdAt: toIsoPlus7(new Date()),
      };
      try {
        await storage.saveCv(record, content);
      } catch (err) {
        console.error('[ojt-backend] Failed to store CV:', err);
        throw new AppError(503, 'INTERNAL_ERROR', 'Không lưu được tệp CV, vui lòng thử lại');
      }
      const profile: StudentProfile = await store.setStudentCv(studentId, {
        fileName: record.fileName,
        url: `${CV_URL_PREFIX}${record.id}`,
        sizeBytes: record.sizeBytes,
      });
      sendSuccess(res, profile, 200, serverTime());
    },
  );

  router.patch('/students/me', requireRole(['STUDENT']), async (req, res) => {
    const payload = UpdateStudentProfilePayloadSchema.parse(req.body);
    const profile = await store.updateStudentProfile(req.auth!.userId, payload);
    sendSuccess(res, profile, 200, serverTime());
  });

  router.get('/cv-files/:id', requireRole(['STUDENT', 'COMPANY', 'ADMIN']), async (req, res) => {
    const id = String(req.params.id ?? '').trim();
    const file = id ? await storage.getCv(id) : null;
    // Same answer for "missing" and "not yours" so ids cannot be probed.
    if (!file || !store.canViewStudentCv(req.auth!, file.record.studentId)) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy tệp CV');
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(file.content.length));
    res.setHeader(
      'Content-Disposition',
      `inline; filename="cv.pdf"; filename*=UTF-8''${encodeURIComponent(file.record.fileName)}`,
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).end(file.content);
  });

  return router;
}
