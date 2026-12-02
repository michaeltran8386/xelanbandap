import { Router, type Request } from 'express';
import {
  AllocateStudentPayloadSchema,
  CancelPlacementPayloadSchema,
} from '../../../shared/contracts/ojt-contract.ts';
import { requireRole } from '../middleware/auth-role.ts';
import { AppError, sendSuccess, toIsoPlus7 } from '../middleware/error-handler.ts';
import { OjtDatabase, ojtStore } from '../store/ojt-database.ts';

function readIdParam(req: Request): string {
  const id = String(req.params.id ?? '').trim();
  if (!id) throw new AppError(400, 'BAD_REQUEST', 'Path parameter :id is required');
  return id;
}

/**
 * Admin school allocation & placement endpoints (#10).
 * - GET   /admin/overview?periodId=   ADMIN; per-student period status partition + allocatable positions.
 * - POST  /admin/placements           ADMIN; SCHOOL_ALLOCATION for AWAITING_SCHOOL students (BR-PLC-006).
 * - PATCH /placements/:id/cancel      COMPANY; INVITATION-sourced only (SCHOOL_ALLOCATION → 403, BR-PLC-005).
 */
export function createAdminPlacementsRouter(store: OjtDatabase = ojtStore): Router {
  const router = Router();
  const serverTime = () => toIsoPlus7(store.getNow());

  router.get('/admin/overview', requireRole(['ADMIN']), (req, res) => {
    const raw = req.query.periodId;
    const periodId = typeof raw === 'string' ? raw.trim() : '';
    if (!periodId) {
      throw new AppError(400, 'BAD_REQUEST', "Query parameter 'periodId' is required");
    }
    sendSuccess(res, store.getAdminOverview(periodId), 200, serverTime());
  });

  router.post('/admin/placements', requireRole(['ADMIN']), async (req, res) => {
    const payload = AllocateStudentPayloadSchema.parse(req.body);
    const placement = await store.allocateStudentAtomic(payload);
    sendSuccess(res, placement, 201, serverTime());
  });

  router.patch('/placements/:id/cancel', requireRole(['COMPANY']), async (req, res) => {
    const id = readIdParam(req);
    const payload = CancelPlacementPayloadSchema.parse(req.body);
    const placement = await store.cancelPlacementAtomic(id, payload.reason, req.auth!.userId);
    sendSuccess(res, placement, 200, serverTime());
  });

  return router;
}

export const router = createAdminPlacementsRouter();
export default router;
