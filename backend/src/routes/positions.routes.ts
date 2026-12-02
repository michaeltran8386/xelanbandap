import { Router, type Request } from 'express';
import {
  CreatePositionPayloadSchema,
  PositionFilterStateSchema,
  UpdatePositionPayloadSchema,
} from '../../../shared/contracts/ojt-contract.ts';
import { requireRole } from '../middleware/auth-role.ts';
import { AppError, sendSuccess, toIsoPlus7 } from '../middleware/error-handler.ts';
import { OjtDatabase, ojtStore } from '../store/ojt-database.ts';

const ALL_ROLES = ['STUDENT', 'COMPANY', 'ADMIN'] as const;

function readIdParam(req: Request): string {
  const id = String(req.params.id ?? '').trim();
  if (!id) throw new AppError(400, 'BAD_REQUEST', 'Path parameter :id is required');
  return id;
}

function readOptionalString(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new AppError(400, 'BAD_REQUEST', `Query parameter '${name}' must be a single value`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new AppError(400, 'BAD_REQUEST', `Query parameter '${name}' must not be empty`);
  }
  return trimmed;
}

/**
 * HTTP query values are strings; convert them before strict contract validation.
 * `minDaysLeft` must be a non-negative integer — empty, NaN, fractional, or negative values are rejected.
 */
function parsePositionFilters(query: Request['query']) {
  const allowed = new Set(['periodId', 'major', 'workMode', 'minDaysLeft', 'keyword', 'status']);
  for (const key of Object.keys(query)) {
    if (!allowed.has(key)) {
      throw new AppError(400, 'BAD_REQUEST', `Unknown query parameter '${key}'`);
    }
  }

  const rawMinDaysLeft = readOptionalString(query.minDaysLeft, 'minDaysLeft');
  let minDaysLeft: number | undefined;
  if (rawMinDaysLeft !== undefined) {
    if (!/^\d+$/.test(rawMinDaysLeft)) {
      throw new AppError(400, 'BAD_REQUEST', "Query parameter 'minDaysLeft' must be a non-negative integer");
    }
    minDaysLeft = Number(rawMinDaysLeft);
  }

  const candidate = {
    periodId: readOptionalString(query.periodId, 'periodId'),
    major: readOptionalString(query.major, 'major'),
    workMode: readOptionalString(query.workMode, 'workMode'),
    keyword: readOptionalString(query.keyword, 'keyword'),
    status: readOptionalString(query.status, 'status'),
    minDaysLeft,
  };
  const defined = Object.fromEntries(
    Object.entries(candidate).filter(([, value]) => value !== undefined),
  );
  return PositionFilterStateSchema.parse(defined);
}

/**
 * Positions lifecycle & student filter endpoints (#7).
 * - GET    /positions        All roles (STUDENT sees OPEN only, sorted by deadline asc)
 * - GET    /positions/:id    All roles (same visibility rules as the list)
 * - POST   /positions        COMPANY (SAVE_DRAFT | SUBMIT_APPROVAL)
 * - PATCH  /positions/:id    COMPANY (EDIT, CLOSE_EARLY, REOPEN, EXTEND, CANCEL, resubmit) / ADMIN (APPROVE, REJECT)
 */
export function createPositionsRouter(store: OjtDatabase = ojtStore): Router {
  const router = Router();
  const serverTime = () => toIsoPlus7(store.getNow());

  router.get('/positions', requireRole(ALL_ROLES), (req, res) => {
    const filters = parsePositionFilters(req.query);
    sendSuccess(res, store.listPositions(filters, req.auth!), 200, serverTime());
  });

  router.get('/positions/:id', requireRole(ALL_ROLES), (req, res) => {
    const position = store.getPositionById(readIdParam(req), req.auth!);
    sendSuccess(res, position, 200, serverTime());
  });

  router.post('/positions', requireRole(['COMPANY']), async (req, res) => {
    const payload = CreatePositionPayloadSchema.parse(req.body);
    const created = await store.createPosition(payload, req.auth!.userId);
    sendSuccess(res, created, 201, serverTime());
  });

  router.patch('/positions/:id', requireRole(['COMPANY', 'ADMIN']), async (req, res) => {
    const id = readIdParam(req);
    const payload = UpdatePositionPayloadSchema.parse(req.body);
    const isAdminAction = payload.action === 'APPROVE' || payload.action === 'REJECT';
    if (isAdminAction !== (req.auth!.role === 'ADMIN')) {
      throw new AppError(
        403,
        'UNAUTHORIZED_ROLE',
        isAdminAction
          ? 'Only ADMIN can approve or reject positions'
          : `ADMIN cannot perform position action ${payload.action}`,
      );
    }
    const updated = await store.updatePosition(id, payload, req.auth!);
    sendSuccess(res, updated, 200, serverTime());
  });

  return router;
}

export const router = createPositionsRouter();
export default router;
