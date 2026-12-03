import { Router, type Request } from 'express';
import {
  BroadcastNotificationPayloadSchema,
  BulkAllocatePayloadSchema,
  CreatePeriodPayloadSchema,
  ImportStudentsPayloadSchema,
  UpdatePeriodPayloadSchema,
} from '../../../shared/contracts/ojt-contract.ts';
import { requireRole } from '../middleware/auth-role.ts';
import { AppError, sendSuccess, toIsoPlus7 } from '../middleware/error-handler.ts';
import { runTimeLifecycleSweep } from '../services/time-lifecycle.service.ts';
import { OjtDatabase, ojtStore } from '../store/ojt-database.ts';

function readIdParam(req: Request): string {
  const id = String(req.params.id ?? '').trim();
  if (!id) throw new AppError(400, 'BAD_REQUEST', 'Path parameter :id is required');
  return id;
}

function readPeriodQuery(req: Request): string {
  const raw = req.query.periodId;
  const periodId = typeof raw === 'string' ? raw.trim() : '';
  if (!periodId) throw new AppError(400, 'BAD_REQUEST', "Query parameter 'periodId' is required");
  return periodId;
}

/**
 * School-side operations that close the gaps in the flowcharts:
 * - POST  /periods                          ADMIN; create an OJT period (windows never overlap, UX-D30).
 * - PATCH /periods/:id                      ADMIN; edit dates/name, activate or deactivate.
 * - GET   /admin/allocation-preview         ADMIN; suggestions same major → cross major → FAcademy.
 * - POST  /admin/placements/bulk            ADMIN; confirm many SCHOOL_ALLOCATION placements at once.
 * - POST  /admin/notifications/broadcast    ADMIN; in-app notice to a student group or all companies.
 * - POST  /admin/students/import            ADMIN; import eligible students with an academic CV.
 */
export function createAdminOpsRouter(store: OjtDatabase = ojtStore): Router {
  const router = Router();
  const serverTime = () => toIsoPlus7(store.getNow());

  router.post('/periods', requireRole(['ADMIN']), async (req, res) => {
    const payload = CreatePeriodPayloadSchema.parse(req.body);
    sendSuccess(res, await store.createPeriod(payload), 201, serverTime());
  });

  router.patch('/periods/:id', requireRole(['ADMIN']), async (req, res) => {
    const payload = UpdatePeriodPayloadSchema.parse(req.body);
    sendSuccess(res, await store.updatePeriod(readIdParam(req), payload), 200, serverTime());
  });

  router.get('/admin/allocation-preview', requireRole(['ADMIN']), async (req, res) => {
    const periodId = readPeriodQuery(req);
    // GETs skip the lazy sweep; run it here so suggestions include offers/NV2 that just expired.
    await runTimeLifecycleSweep(store.getNow(), store);
    sendSuccess(res, store.getAllocationPreview(periodId), 200, serverTime());
  });

  router.post('/admin/placements/bulk', requireRole(['ADMIN']), async (req, res) => {
    const payload = BulkAllocatePayloadSchema.parse(req.body);
    sendSuccess(res, await store.bulkAllocate(payload), 200, serverTime());
  });

  router.post('/admin/notifications/broadcast', requireRole(['ADMIN']), async (req, res) => {
    const payload = BroadcastNotificationPayloadSchema.parse(req.body);
    sendSuccess(res, await store.broadcastNotification(payload), 201, serverTime());
  });

  router.post('/admin/students/import', requireRole(['ADMIN']), async (req, res) => {
    const payload = ImportStudentsPayloadSchema.parse(req.body);
    sendSuccess(res, await store.importStudents(payload), payload.dryRun ? 200 : 201, serverTime());
  });

  return router;
}

export const router = createAdminOpsRouter();
export default router;
