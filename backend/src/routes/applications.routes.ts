import { Router, type Request } from 'express';
import {
  ApplicationFilterStateSchema,
  DecideApplicationPayloadSchema,
  SubmitApplicationsPayloadSchema,
} from '../../../shared/contracts/ojt-contract.ts';
import { requireRole } from '../middleware/auth-role.ts';
import { AppError, sendSuccess, toIsoPlus7 } from '../middleware/error-handler.ts';
import { OjtDatabase, ojtStore } from '../store/ojt-database.ts';

function readIdParam(req: Request): string {
  const id = String(req.params.id ?? '').trim();
  if (!id) throw new AppError(400, 'BAD_REQUEST', 'Path parameter :id is required');
  return id;
}

function parseApplicationFilters(query: Request['query']) {
  const filters: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (typeof value !== 'string') {
      throw new AppError(400, 'BAD_REQUEST', `Query parameter '${key}' must be a single value`);
    }
    const trimmed = value.trim();
    if (!trimmed) {
      throw new AppError(400, 'BAD_REQUEST', `Query parameter '${key}' must not be empty`);
    }
    filters[key] = trimmed;
  }
  // Strict schema rejects unknown keys and invalid status values.
  return ApplicationFilterStateSchema.parse(filters);
}

/**
 * Applications endpoints (#8).
 * - GET   /applications               All roles; scoped by identity before filtering.
 *                                      COMPANY never sees WAITING NV2 or `priority`; STUDENT never sees internal notes.
 * - POST  /applications               STUDENT; atomic NV1 (+ optional NV2) with frozen profile snapshot.
 * - PATCH /applications/:id/decision  COMPANY; REJECT (cascades NV2) or ADD_NOTE.
 *
 * There is intentionally no endpoint for a student to edit or withdraw an application (BR-APP-009).
 */
export function createApplicationsRouter(store: OjtDatabase = ojtStore): Router {
  const router = Router();
  const serverTime = () => toIsoPlus7(store.getNow());

  router.get('/applications', requireRole(['STUDENT', 'COMPANY', 'ADMIN']), (req, res) => {
    const filters = parseApplicationFilters(req.query);
    sendSuccess(res, store.listApplications(filters, req.auth!), 200, serverTime());
  });

  router.post('/applications', requireRole(['STUDENT']), async (req, res) => {
    const payload = SubmitApplicationsPayloadSchema.parse(req.body);
    const created = await store.submitApplicationsAtomic(payload, req.auth!.userId);
    sendSuccess(res, created, 201, serverTime());
  });

  router.patch('/applications/:id/decision', requireRole(['COMPANY']), async (req, res) => {
    const id = readIdParam(req);
    const payload = DecideApplicationPayloadSchema.parse(req.body);
    const updated = await store.decideApplication(id, payload, req.auth!.userId);
    sendSuccess(res, updated, 200, serverTime());
  });

  return router;
}

export const router = createApplicationsRouter();
export default router;
