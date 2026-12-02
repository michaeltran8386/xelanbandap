import { Router, type Request } from 'express';
import {
  ProposeInterviewsPayloadSchema,
  RespondInvitationPayloadSchema,
  SendInvitationsPayloadSchema,
  UpdateInterviewPayloadSchema,
} from '../../../shared/contracts/ojt-contract.ts';
import { requireRole } from '../middleware/auth-role.ts';
import { AppError, sendSuccess, toIsoPlus7 } from '../middleware/error-handler.ts';
import { OjtDatabase, ojtStore } from '../store/ojt-database.ts';

function readIdParam(req: Request): string {
  const id = String(req.params.id ?? '').trim();
  if (!id) throw new AppError(400, 'BAD_REQUEST', 'Path parameter :id is required');
  return id;
}

const STUDENT_INTERVIEW_ACTIONS = new Set(['CONFIRM', 'REQUEST_RESCHEDULE']);
const STUDENT_INVITATION_ACTIONS = new Set(['ACCEPT', 'DECLINE']);

function assertActionRole(
  action: string,
  role: string,
  studentActions: ReadonlySet<string>,
): void {
  const isStudentAction = studentActions.has(action);
  if (isStudentAction !== (role === 'STUDENT')) {
    throw new AppError(
      403,
      'UNAUTHORIZED_ROLE',
      `Role ${role} cannot perform action ${action}`,
    );
  }
}

/**
 * Interviews & invitations endpoints (#9).
 * - POST  /interviews       COMPANY; batch propose (>= now + 48h, same UTC+7 day, no student overlap), all-or-nothing.
 * - PATCH /interviews/:id   STUDENT: CONFIRM | REQUEST_RESCHEDULE
 *                           COMPANY: COMPANY_RESCHEDULE (KEEP | REPLACE) | RECORD_RESULT
 * - POST  /invitations      COMPANY; batch send with over-capacity warning, all-or-nothing.
 * - PATCH /invitations/:id  STUDENT: ACCEPT | DECLINE; COMPANY: REVOKE | EXTEND
 */
export function createInterviewsInvitationsRouter(store: OjtDatabase = ojtStore): Router {
  const router = Router();
  const serverTime = () => toIsoPlus7(store.getNow());

  router.post('/interviews', requireRole(['COMPANY']), async (req, res) => {
    const payload = ProposeInterviewsPayloadSchema.parse(req.body);
    const created = await store.proposeInterviewsAtomic(payload, req.auth!.userId);
    sendSuccess(res, created, 201, serverTime());
  });

  router.patch('/interviews/:id', requireRole(['STUDENT', 'COMPANY']), async (req, res) => {
    const id = readIdParam(req);
    const payload = UpdateInterviewPayloadSchema.parse(req.body);
    assertActionRole(payload.action, req.auth!.role, STUDENT_INTERVIEW_ACTIONS);
    const result = await store.updateInterview(id, payload, req.auth!);
    sendSuccess(res, result, 200, serverTime());
  });

  router.post('/invitations', requireRole(['COMPANY']), async (req, res) => {
    const payload = SendInvitationsPayloadSchema.parse(req.body);
    const result = await store.sendInvitationsAtomic(payload, req.auth!.userId);
    sendSuccess(res, result, 201, serverTime());
  });

  router.patch('/invitations/:id', requireRole(['STUDENT', 'COMPANY']), async (req, res) => {
    const id = readIdParam(req);
    const payload = RespondInvitationPayloadSchema.parse(req.body);
    assertActionRole(payload.action, req.auth!.role, STUDENT_INVITATION_ACTIONS);
    const result = await store.respondInvitation(id, payload, req.auth!);
    sendSuccess(res, result, 200, serverTime());
  });

  return router;
}

export const router = createInterviewsInvitationsRouter();
export default router;
