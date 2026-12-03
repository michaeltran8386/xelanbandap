import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { InterviewItem, OjtSeedDataset } from '../../../shared/contracts/ojt-contract.ts';
import { createFreshSeedClone, OJT_SEED_NOW } from '../../../shared/seed/ojt-seed-data.ts';
import { createApp } from '../core/app.ts';
import { createAdminPlacementsRouter } from '../routes/admin-placements.routes.ts';
import { createApplicationsRouter } from '../routes/applications.routes.ts';
import { createInterviewsInvitationsRouter } from '../routes/interviews-invitations.routes.ts';
import { createPositionsRouter } from '../routes/positions.routes.ts';
import { OjtDatabase } from '../store/ojt-database.ts';

// Seed baseline (OJT_SEED_NOW = 2026-12-01T09:00:00+07:00), period PER_2026_W49:
// - SV_SE170001 (KTPM): NV1 POS_FPT_FE INTERVIEWING (INT_SE170001_01 PROPOSED 12-04 14:00), NV2 POS_VNG_AI WAITING
// - SV_SE170002 (KTPM): PLACED at POS_FPT_BE via invitation (PLC_SE170002_01), POS_FPT_BE FILLED 1/1
// - SV_IA170003 (ATTT): OFFERED at POS_VCS_SOC (INV_IA170003_01 PENDING)
// - SV_AI170004 (AI):   AWAITING_SCHOOL
// - SV_SE170005 (KTPM), SV_AI170006 (AI): NOT_APPLIED
const PERIOD = 'PER_2026_W49';

type Role = 'STUDENT' | 'COMPANY' | 'ADMIN';

let store: OjtDatabase;
let app: Express;

function setup(seed?: OjtSeedDataset): void {
  store = new OjtDatabase(seed);
  store.setNow(new Date(OJT_SEED_NOW));
  app = createApp({
    store,
    routers: [
      createPositionsRouter(store),
      createApplicationsRouter(store),
      createInterviewsInvitationsRouter(store),
      createAdminPlacementsRouter(store),
    ],
  });
}

function as(role: Role, userId: string) {
  const withHeaders = (req: request.Test) => req.set('x-user-role', role).set('x-user-id', userId);
  return {
    get: (url: string) => withHeaders(request(app).get(url)),
    post: (url: string, body?: object) => withHeaders(request(app).post(url)).send(body ?? {}),
    patch: (url: string, body?: object) => withHeaders(request(app).patch(url)).send(body ?? {}),
  };
}

const student = (id: string) => as('STUDENT', id);
const company = (id: string) => as('COMPANY', id);
const admin = () => as('ADMIN', 'ADMIN_01');

function setNow(iso: string): void {
  store.setNow(new Date(iso));
}

beforeEach(() => setup());

// ---------------------------------------------------------------------------
// Cross-cutting: envelope & role isolation
// ---------------------------------------------------------------------------
describe('role isolation & envelope', () => {
  it('rejects missing x-user-role with 403 UNAUTHORIZED_ROLE', async () => {
    const res = await request(app).get('/api/positions');
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED_ROLE' } });
    expect(res.body.serverTime).toMatch(/\+07:00$/);
  });

  it('rejects a role that is not allowed for the endpoint', async () => {
    const res = await admin().post('/api/positions', { action: 'SAVE_DRAFT', periodId: PERIOD, title: 'X' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('UNAUTHORIZED_ROLE');
  });

  it('wraps success in the envelope with UTC+7 server time', async () => {
    const res = await student('SV_SE170005').get('/api/positions');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.serverTime).toBe('2026-12-01T09:00:00.000+07:00');
  });
});

// ---------------------------------------------------------------------------
// #7 Positions
// ---------------------------------------------------------------------------
describe('#7 positions', () => {
  it('AC-POS-11: student sees only OPEN positions sorted by deadline asc', async () => {
    const res = await student('SV_SE170005').get('/api/positions');
    expect(res.status).toBe(200);
    const items = res.body.data as Array<{ id: string; status: string }>;
    expect(items.every((p) => p.status === 'OPEN')).toBe(true);
    expect(items.map((p) => p.id)).toEqual(['POS_FPT_FE', 'POS_VCS_SOC', 'POS_VNG_AI']);
  });

  it('AC-POS-11: filters by major and keyword', async () => {
    const byMajor = await student('SV_AI170006').get('/api/positions?major=AI');
    expect(byMajor.body.data.map((p: { id: string }) => p.id)).toEqual(['POS_VNG_AI']);

    const byKeyword = await student('SV_SE170005').get('/api/positions?keyword=vng');
    expect(byKeyword.body.data.map((p: { id: string }) => p.id)).toEqual(['POS_VNG_AI']);
  });

  it('rejects invalid minDaysLeft and unknown query keys with 400', async () => {
    for (const qs of ['minDaysLeft=-1', 'minDaysLeft=abc', 'minDaysLeft=1.5', 'minDaysLeft=', 'foo=bar']) {
      const res = await student('SV_SE170005').get(`/api/positions?${qs}`);
      expect(res.status, qs).toBe(400);
    }
    // POS_VCS_SOC has ~21.6 days left, POS_VNG_AI ~24.6 days
    const ok = await student('SV_SE170005').get('/api/positions?minDaysLeft=22');
    expect(ok.status).toBe(200);
    expect(ok.body.data.map((p: { id: string }) => p.id)).toEqual(['POS_VNG_AI']);
  });

  it('student gets 404 for non-OPEN position by id; company cannot read another company', async () => {
    const nonOpenRes = await student('SV_IA170003').get('/api/positions/POS_VCS_PENTEST');
    expect(nonOpenRes.status).toBe(404);
    expect(nonOpenRes.body.error).toMatchObject({
      code: 'NOT_FOUND',
      message: 'Position POS_VCS_PENTEST not found',
    });
    expect((await company('COMP_FPT').get('/api/positions/POS_VCS_PENTEST')).status).toBe(403);
    expect((await company('COMP_VCS').get('/api/positions/POS_VCS_PENTEST')).status).toBe(200);
    expect((await student('SV_IA170003').get('/api/positions/NOPE')).status).toBe(404);
  });

  it('company creates a draft (201) and submits it for approval', async () => {
    const draft = await company('COMP_FPT').post('/api/positions', {
      action: 'SAVE_DRAFT', periodId: PERIOD, title: 'QA Intern',
    });
    expect(draft.status).toBe(201);
    expect(draft.body.data).toMatchObject({ status: 'DRAFT', companyId: 'COMP_FPT' });

    const submitted = await company('COMP_FPT').patch(`/api/positions/${draft.body.data.id}`, {
      action: 'SUBMIT_APPROVAL', periodId: PERIOD, title: 'QA Intern', description: 'Test web apps',
      requirements: 'Basic testing', benefits: 'Allowance', majors: ['KTPM'], workMode: 'ONSITE',
      location: 'HCM', quota: 2, deadlineAt: '2026-12-20T23:59:59+07:00',
    });
    expect(submitted.status).toBe(200);
    expect(submitted.body.data.status).toBe('PENDING_APPROVAL');
  });

  it('AC-POS-03: admin approves only when deadline > now', async () => {
    const ok = await admin().patch('/api/positions/POS_VCS_PENTEST', { action: 'APPROVE' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.status).toBe('OPEN');

    setup();
    setNow('2026-12-29T00:00:00+07:00');
    const late = await admin().patch('/api/positions/POS_VCS_PENTEST', { action: 'APPROVE' });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('DEADLINE_PASSED');
  });

  it('AC-POS-04: reject requires a reason of at least 10 characters', async () => {
    const short = await admin().patch('/api/positions/POS_VCS_PENTEST', { action: 'REJECT', reason: 'too short' });
    expect(short.status).toBe(400);
    expect(short.body.error.code).toBe('VALIDATION_ERROR');

    const ok = await admin().patch('/api/positions/POS_VCS_PENTEST', {
      action: 'REJECT', reason: 'Mô tả công việc chưa rõ ràng',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ status: 'REJECTED', rejectionReason: 'Mô tả công việc chưa rõ ràng' });
  });

  it('admin cannot perform company actions and company cannot approve', async () => {
    const adminEdit = await admin().patch('/api/positions/POS_FPT_FE', { action: 'CLOSE_EARLY' });
    expect(adminEdit.status).toBe(403);
    const companyApprove = await company('COMP_VCS').patch('/api/positions/POS_VCS_PENTEST', { action: 'APPROVE' });
    expect(companyApprove.status).toBe(403);
  });

  it('AC-POS-05/06: EDIT cannot remove majors, shorten deadline, or drop quota below placements once applied', async () => {
    const vng = company('COMP_VNG');
    const removeMajor = await vng.patch('/api/positions/POS_VNG_AI', { action: 'EDIT', majors: ['AI'] });
    expect(removeMajor.status).toBe(409);

    const shorten = await vng.patch('/api/positions/POS_VNG_AI', {
      action: 'EDIT', deadlineAt: '2026-12-10T23:59:59+07:00',
    });
    expect(shorten.status).toBe(409);

    const belowPlacements = await company('COMP_FPT').patch('/api/positions/POS_FPT_BE', { action: 'EDIT', quota: 0 });
    expect(belowPlacements.status).toBe(400); // contract: quota >= 1

    const addMajor = await vng.patch('/api/positions/POS_VNG_AI', {
      action: 'EDIT', majors: ['AI', 'KTPM', 'ATTT'], description: 'Updated scope',
    });
    expect(addMajor.status).toBe(200);
    expect(addMajor.body.data.majors).toEqual(['AI', 'KTPM', 'ATTT']);
  });

  it('only the owning company may modify a position', async () => {
    const res = await company('COMP_VNG').patch('/api/positions/POS_FPT_FE', { action: 'CLOSE_EARLY' });
    expect(res.status).toBe(403);
  });

  it('AC-POS-10: CANCEL is blocked with 409 ACTIVE_PLACEMENT_EXISTS', async () => {
    const res = await company('COMP_FPT').patch('/api/positions/POS_FPT_BE', {
      action: 'CANCEL', reason: 'Dừng tuyển',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ACTIVE_PLACEMENT_EXISTS');
  });

  it('CANCEL without placements cascades: NV1 unsuccessful, NV2 promoted', async () => {
    const res = await company('COMP_FPT').patch('/api/positions/POS_FPT_FE', {
      action: 'CANCEL', reason: 'Dừng tuyển',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED');

    const apps = store.getSnapshot().applications;
    expect(apps.find((a) => a.id === 'APP_SE170001_NV1')).toMatchObject({
      status: 'UNSUCCESSFUL', endReason: 'POSITION_CANCELLED',
    });
    expect(apps.find((a) => a.id === 'APP_SE170001_NV2')?.status).toBe('SUBMITTED');
  });
});

// ---------------------------------------------------------------------------
// #8 Applications
// ---------------------------------------------------------------------------
describe('#8 applications', () => {
  const submit = (studentId: string, body: Record<string, unknown>) =>
    student(studentId).post('/api/applications', { periodId: PERIOD, studentId, ...body });

  it('AC-APP-02..06: atomically creates NV1 SUBMITTED + NV2 WAITING with frozen snapshot', async () => {
    const res = await submit('SV_SE170005', { nv1PositionId: 'POS_FPT_FE', nv2PositionId: 'POS_VNG_AI' });
    expect(res.status).toBe(201);
    const [nv1, nv2] = res.body.data;
    expect(nv1).toMatchObject({ priority: 'NV1', status: 'SUBMITTED', positionId: 'POS_FPT_FE' });
    expect(nv2).toMatchObject({ priority: 'NV2', status: 'WAITING', positionId: 'POS_VNG_AI', activatedAt: null });
    expect(nv1.snapshot).toMatchObject({ studentId: 'SV_SE170005', major: 'KTPM' });
    expect(nv1).not.toHaveProperty('internalNote');

    // AC-APP-07: later profile edits never change the snapshot
    store.updateStudentProfileForTest('SV_SE170005', { phone: '0999999999' });
    const after = store.getSnapshot().applications.find((a) => a.id === nv1.id);
    expect(after?.snapshot.phone).toBe(nv1.snapshot.phone);
  });

  it('BR-APP-004: a second submission in the same period is rejected', async () => {
    expect((await submit('SV_SE170005', { nv1PositionId: 'POS_FPT_FE' })).status).toBe(201);
    const again = await submit('SV_SE170005', { nv1PositionId: 'POS_VNG_AI' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('CONFLICT_DUPLICATE_SUBMISSION');
  });

  it('rejects major mismatch, NV1 === NV2, non-OPEN positions and submitting for another student', async () => {
    const mismatch = await submit('SV_AI170006', { nv1PositionId: 'POS_VNG_AI', nv2PositionId: 'POS_FPT_FE' });
    expect(mismatch.status).toBe(400);
    // Atomic: NV1 was valid but nothing was created
    expect(store.getSnapshot().applications.some((a) => a.studentId === 'SV_AI170006')).toBe(false);

    const same = await submit('SV_SE170005', { nv1PositionId: 'POS_FPT_FE', nv2PositionId: 'POS_FPT_FE' });
    expect(same.status).toBe(400);

    const notOpen = await submit('SV_SE170005', { nv1PositionId: 'POS_FPT_BE' });
    expect(notOpen.status).toBe(409);

    const onBehalf = await student('SV_SE170005').post('/api/applications', {
      periodId: PERIOD, studentId: 'SV_AI170006', nv1PositionId: 'POS_VNG_AI',
    });
    expect(onBehalf.status).toBe(403);
  });

  it('AC-POS-07: rejects submission when now >= deadline', async () => {
    setNow('2026-12-20T23:59:59+07:00');
    const res = await submit('SV_SE170005', { nv1PositionId: 'POS_FPT_FE' });
    expect(res.status).toBe(409);
  });

  it('BR-APP-008: idempotency key replays the same result and refuses a different body', async () => {
    const body = { nv1PositionId: 'POS_FPT_FE', idempotencyKey: 'k-1' };
    const first = await submit('SV_SE170005', body);
    const replay = await submit('SV_SE170005', body);
    expect(replay.status).toBe(201);
    expect(replay.body.data).toEqual(first.body.data);

    const changed = await submit('SV_SE170005', { nv1PositionId: 'POS_VNG_AI', idempotencyKey: 'k-1' });
    expect(changed.status).toBe(409);
  });

  it('AC-APP-11: company never sees WAITING NV2 nor the priority field', async () => {
    const res = await company('COMP_VNG').get('/api/applications');
    expect(res.status).toBe(200);
    const ids = res.body.data.applications.map((a: { id: string }) => a.id);
    expect(ids).not.toContain('APP_SE170001_NV2');
    expect(ids).toContain('APP_AI170004_NV1');
    for (const a of res.body.data.applications) expect(a).not.toHaveProperty('priority');

    // Query cannot widen scope
    const other = await company('COMP_VNG').get('/api/applications?companyId=COMP_FPT');
    expect(other.status).toBe(403);
  });

  it('student only sees own data, without internal notes or evaluator comments', async () => {
    await company('COMP_FPT').patch('/api/applications/APP_SE170001_NV1/decision', {
      action: 'ADD_NOTE', internalNotes: 'Strong React skills',
    });
    const res = await student('SV_SE170001').get('/api/applications');
    expect(res.status).toBe(200);
    const { applications, interviews } = res.body.data;
    expect(applications.every((a: { studentId: string }) => a.studentId === 'SV_SE170001')).toBe(true);
    for (const a of applications) expect(a).not.toHaveProperty('internalNote');
    for (const i of interviews) expect(i).not.toHaveProperty('evaluatorComment');

    expect((await student('SV_SE170001').get('/api/applications?studentId=SV_SE170005')).status).toBe(403);
  });

  it('rejects invalid application filters', async () => {
    expect((await admin().get('/api/applications?status=NOPE')).status).toBe(400);
    expect((await admin().get('/api/applications?foo=1')).status).toBe(400);
  });

  it('AC-APP-12: REJECT ends NV1, cancels interviews and promotes the WAITING NV2', async () => {
    const res = await company('COMP_FPT').patch('/api/applications/APP_SE170001_NV1/decision', {
      action: 'REJECT', reason: 'Chưa phù hợp',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('REJECTED');
    expect(res.body.data).not.toHaveProperty('priority');

    const snap = store.getSnapshot();
    expect(snap.interviews.find((i) => i.id === 'INT_SE170001_01')?.status).toBe('CANCELLED');
    const nv2 = snap.applications.find((a) => a.id === 'APP_SE170001_NV2');
    expect(nv2?.status).toBe('SUBMITTED');
    expect(nv2?.activatedAt).not.toBeNull();

    const vngView = await company('COMP_VNG').get('/api/applications');
    expect(vngView.body.data.applications.map((a: { id: string }) => a.id)).toContain('APP_SE170001_NV2');
  });

  it('ADD_NOTE does not change status; another company cannot decide', async () => {
    const note = await company('COMP_FPT').patch('/api/applications/APP_SE170001_NV1/decision', {
      action: 'ADD_NOTE', internalNotes: 'Follow up',
    });
    expect(note.body.data).toMatchObject({ status: 'INTERVIEWING', internalNote: 'Follow up' });

    const foreign = await company('COMP_VNG').patch('/api/applications/APP_SE170001_NV1/decision', {
      action: 'REJECT',
    });
    expect(foreign.status).toBe(403);
  });

  it('BR-APP-009: there is no edit/withdraw endpoint for students', async () => {
    const decide = await student('SV_SE170001').patch('/api/applications/APP_SE170001_NV1/decision', {
      action: 'REJECT',
    });
    expect(decide.status).toBe(403);
    const patch = await student('SV_SE170001').patch('/api/applications/APP_SE170001_NV1', { status: 'WITHDRAWN' });
    expect(patch.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// #9 Interviews & invitations
// ---------------------------------------------------------------------------
describe('#9 interviews', () => {
  async function submittedAppFor(studentId: string, positionId: string): Promise<string> {
    const res = await student(studentId).post('/api/applications', {
      periodId: PERIOD, studentId, nv1PositionId: positionId,
    });
    expect(res.status).toBe(201);
    return res.body.data[0].id;
  }

  it('AC-INT-01/02: start must be >= now + 48h', async () => {
    const appId = await submittedAppFor('SV_SE170005', 'POS_FPT_FE');
    const tooSoon = await company('COMP_FPT').post('/api/interviews', {
      applicationIds: [appId], startAt: '2026-12-03T08:59:00+07:00', endAt: '2026-12-03T09:30:00+07:00',
      locationOrLink: 'Online',
    });
    expect(tooSoon.status).toBe(400);

    const ok = await company('COMP_FPT').post('/api/interviews', {
      applicationIds: [appId], startAt: '2026-12-03T09:00:00+07:00', endAt: '2026-12-03T09:30:00+07:00',
      locationOrLink: 'Online',
    });
    expect(ok.status).toBe(201);
    expect(ok.body.data[0]).toMatchObject({ status: 'PROPOSED', rescheduleCount: 0 });
    const app = store.getSnapshot().applications.find((a) => a.id === appId);
    expect(app?.status).toBe('INTERVIEWING');
  });

  it('AC-INT-03/04: overlapping slot is rejected, edge-touching slot succeeds; batching allowed', async () => {
    const seed = createFreshSeedClone();
    const busy: InterviewItem = {
      ...seed.interviews.find((i) => i.id === 'INT_SE170001_01')!,
      id: 'INT_BUSY', applicationId: 'APP_EXTERNAL', studentId: 'SV_SE170005', status: 'CONFIRMED',
      startAt: '2026-12-05T10:00:00+07:00', endAt: '2026-12-05T11:00:00+07:00',
    };
    seed.interviews.push(busy);
    setup(seed);

    const a5 = await submittedAppFor('SV_SE170005', 'POS_VNG_AI');
    const a6 = await submittedAppFor('SV_AI170006', 'POS_VNG_AI');

    const overlap = await company('COMP_VNG').post('/api/interviews', {
      applicationIds: [a6, a5], startAt: '2026-12-05T10:30:00+07:00', endAt: '2026-12-05T11:30:00+07:00',
      locationOrLink: 'VNG Campus',
    });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('CONFLICT_INTERVIEW_OVERLAP');
    // All-or-nothing: a6 was valid but not scheduled
    expect(store.getSnapshot().interviews.some((i) => i.applicationId === a6)).toBe(false);

    const touching = await company('COMP_VNG').post('/api/interviews', {
      applicationIds: [a5, a6], startAt: '2026-12-05T11:00:00+07:00', endAt: '2026-12-05T12:00:00+07:00',
      locationOrLink: 'VNG Campus',
    });
    expect(touching.status).toBe(201);
    expect(touching.body.data).toHaveLength(2);
  });

  it('AC-INT-06/07: reschedule once per application and only before T-24h', async () => {
    const req1 = await student('SV_SE170001').patch('/api/interviews/INT_SE170001_01', {
      action: 'REQUEST_RESCHEDULE', reason: 'Trùng lịch thi cuối kỳ',
    });
    expect(req1.status).toBe(200);
    expect(req1.body.data.interview).toMatchObject({ status: 'RESCHEDULE_REQUESTED', rescheduleCount: 1 });

    const replaced = await company('COMP_FPT').patch('/api/interviews/INT_SE170001_01', {
      action: 'COMPANY_RESCHEDULE', resolution: 'REPLACE', newStartAt: '2026-12-07T14:00:00+07:00',
      newEndAt: '2026-12-07T14:45:00+07:00', newLocationOrLink: 'FPT Tower', reason: 'Theo đề nghị SV',
    });
    expect(replaced.status).toBe(200);
    expect(replaced.body.data.interview.status).toBe('CANCELLED');
    const newId = replaced.body.data.replacementInterview.id;
    expect(replaced.body.data.replacementInterview).toMatchObject({ status: 'PROPOSED', rescheduleCount: 1 });

    const req2 = await student('SV_SE170001').patch(`/api/interviews/${newId}`, {
      action: 'REQUEST_RESCHEDULE', reason: 'Lại bị trùng lịch học',
    });
    expect(req2.status).toBe(409);
  });

  it('AC-INT-06: reschedule request inside T-24h is blocked', async () => {
    setNow('2026-12-03T15:00:00+07:00'); // < 24h before 12-04 14:00
    const res = await student('SV_SE170001').patch('/api/interviews/INT_SE170001_01', {
      action: 'REQUEST_RESCHEDULE', reason: 'Trùng lịch thi cuối kỳ',
    });
    expect(res.status).toBe(409);
  });

  it('role/action mismatch is rejected', async () => {
    const studentRecords = await student('SV_SE170001').patch('/api/interviews/INT_SE170001_01', {
      action: 'RECORD_RESULT', result: 'PASS',
    });
    expect(studentRecords.status).toBe(403);
    const companyConfirms = await company('COMP_FPT').patch('/api/interviews/INT_SE170001_01', { action: 'CONFIRM' });
    expect(companyConfirms.status).toBe(403);
    const otherStudent = await student('SV_SE170005').patch('/api/interviews/INT_SE170001_01', { action: 'CONFIRM' });
    expect(otherStudent.status).toBe(403);
  });

  it('AC-INT-11/12: RECORD_RESULT is immutable, hides comment from student, FAIL cascades NV2', async () => {
    expect((await student('SV_SE170001').patch('/api/interviews/INT_SE170001_01', { action: 'CONFIRM' })).status).toBe(200);

    const early = await company('COMP_FPT').patch('/api/interviews/INT_SE170001_01', {
      action: 'RECORD_RESULT', result: 'FAIL',
    });
    expect(early.status).toBe(409);

    setNow('2026-12-04T14:10:00+07:00');
    const recorded = await company('COMP_FPT').patch('/api/interviews/INT_SE170001_01', {
      action: 'RECORD_RESULT', result: 'FAIL', evaluatorComment: 'Thiếu kiến thức nền tảng',
    });
    expect(recorded.status).toBe(200);
    expect(recorded.body.data.interview).toMatchObject({
      status: 'COMPLETED', result: 'FAIL', evaluatorComment: 'Thiếu kiến thức nền tảng',
    });

    const again = await company('COMP_FPT').patch('/api/interviews/INT_SE170001_01', {
      action: 'RECORD_RESULT', result: 'PASS',
    });
    expect(again.status).toBe(409);

    const view = await student('SV_SE170001').get('/api/applications');
    const interview = view.body.data.interviews.find((i: { id: string }) => i.id === 'INT_SE170001_01');
    expect(interview.result).toBe('FAIL');
    expect(interview).not.toHaveProperty('evaluatorComment');

    const apps = view.body.data.applications;
    expect(apps.find((a: { id: string }) => a.id === 'APP_SE170001_NV1').status).toBe('REJECTED');
    expect(apps.find((a: { id: string }) => a.id === 'APP_SE170001_NV2').status).toBe('SUBMITTED');
  });
});

describe('#9 invitations', () => {
  async function twoApplicantsForLastSlot(): Promise<[string, string]> {
    const ids: string[] = [];
    for (const sv of ['SV_SE170005', 'SV_AI170006']) {
      const res = await student(sv).post('/api/applications', {
        periodId: PERIOD, studentId: sv, nv1PositionId: 'POS_VNG_AI',
      });
      ids.push(res.body.data[0].id);
    }
    const shrink = await company('COMP_VNG').patch('/api/positions/POS_VNG_AI', { action: 'EDIT', quota: 1 });
    expect(shrink.status).toBe(200);
    return [ids[0], ids[1]];
  }

  it('AC-INV-01: expiresAt must be within [now + 24h, min(now + 7d, period end)]', async () => {
    const [a5] = await twoApplicantsForLastSlot();
    const vng = company('COMP_VNG');
    const tooSoon = await vng.post('/api/invitations', { applicationIds: [a5], expiresAt: '2026-12-02T08:59:00+07:00' });
    expect(tooSoon.status).toBe(400);
    const tooLate = await vng.post('/api/invitations', { applicationIds: [a5], expiresAt: '2026-12-08T09:01:00+07:00' });
    expect(tooLate.status).toBe(400);
    const ok = await vng.post('/api/invitations', { applicationIds: [a5], expiresAt: '2026-12-08T09:00:00+07:00' });
    expect(ok.status).toBe(201);
  });

  it('AC-INV-02/07: over-capacity warning, then concurrent accepts let exactly one student win', async () => {
    const [a5, a6] = await twoApplicantsForLastSlot();
    const sent = await company('COMP_VNG').post('/api/invitations', {
      applicationIds: [a5, a6], expiresAt: '2026-12-05T09:00:00+07:00', message: 'Chào mừng',
    });
    expect(sent.status).toBe(201);
    expect(sent.body.data.invitations).toHaveLength(2);
    expect(sent.body.data.overCapacityWarning).toEqual([
      { positionId: 'POS_VNG_AI', pendingInvitations: 2, remainingSlots: 1 },
    ]);

    const [inv5, inv6] = sent.body.data.invitations as Array<{ id: string; studentId: string }>;
    const [r5, r6] = await Promise.all([
      student(inv5.studentId).patch(`/api/invitations/${inv5.id}`, { action: 'ACCEPT' }),
      student(inv6.studentId).patch(`/api/invitations/${inv6.id}`, { action: 'ACCEPT' }),
    ]);
    const statuses = [r5.status, r6.status].sort();
    expect(statuses).toEqual([200, 409]);
    const winner = r5.status === 200 ? r5 : r6;
    const loser = r5.status === 200 ? r6 : r5;
    expect(winner.body.data.placement).toMatchObject({ status: 'ACTIVE', source: 'INVITATION' });
    expect(loser.body.error.code).toBe('CONFLICT_SLOT_FULL');

    const snap = store.getSnapshot();
    const pos = snap.positions.find((p) => p.id === 'POS_VNG_AI');
    expect(pos).toMatchObject({ status: 'FILLED', activePlacementsCount: 1 });
    expect(snap.placements.filter((p) => p.positionId === 'POS_VNG_AI' && p.status === 'ACTIVE')).toHaveLength(1);
  });

  it('AC-INV-03: accepting NV1 voids the WAITING NV2', async () => {
    const sub = await student('SV_SE170005').post('/api/applications', {
      periodId: PERIOD, studentId: 'SV_SE170005', nv1PositionId: 'POS_FPT_FE', nv2PositionId: 'POS_VNG_AI',
    });
    const [nv1, nv2] = sub.body.data;
    const sent = await company('COMP_FPT').post('/api/invitations', {
      applicationIds: [nv1.id], expiresAt: '2026-12-05T09:00:00+07:00',
    });
    const accepted = await student('SV_SE170005').patch(`/api/invitations/${sent.body.data.invitations[0].id}`, {
      action: 'ACCEPT',
    });
    expect(accepted.status).toBe(200);
    const nv2After = store.getSnapshot().applications.find((a) => a.id === nv2.id);
    expect(nv2After).toMatchObject({ status: 'VOIDED', endReason: 'NV1_ACCEPTED' });
  });

  it('AC-INV-08/10: decline and revoke end the application; extend moves the deadline', async () => {
    const declined = await student('SV_IA170003').patch('/api/invitations/INV_IA170003_01', {
      action: 'DECLINE', reason: 'Đã có dự định khác',
    });
    expect(declined.status).toBe(200);
    expect(declined.body.data).toMatchObject({ invitation: { status: 'DECLINED' }, placement: null });
    expect(store.getSnapshot().applications.find((a) => a.id === 'APP_IA170003_NV1')).toMatchObject({
      status: 'UNSUCCESSFUL', endReason: 'OFFER_DECLINED',
    });

    setup();
    const extended = await company('COMP_VCS').patch('/api/invitations/INV_IA170003_01', {
      action: 'EXTEND', newExpiresAt: '2026-12-07T16:00:00+07:00',
    });
    expect(extended.status).toBe(200);
    expect(extended.body.data.invitation.expiresAt).toBe('2026-12-07T16:00:00+07:00');

    const revoked = await company('COMP_VCS').patch('/api/invitations/INV_IA170003_01', {
      action: 'REVOKE', reason: 'Thay đổi kế hoạch',
    });
    expect(revoked.status).toBe(200);
    expect(revoked.body.data.invitation.status).toBe('REVOKED');
    expect(store.getSnapshot().applications.find((a) => a.id === 'APP_IA170003_NV1')?.endReason).toBe('OFFER_REVOKED');
  });

  it('role/action mismatch on invitations is rejected', async () => {
    const companyAccepts = await company('COMP_VCS').patch('/api/invitations/INV_IA170003_01', { action: 'ACCEPT' });
    expect(companyAccepts.status).toBe(403);
    const studentRevokes = await student('SV_IA170003').patch('/api/invitations/INV_IA170003_01', {
      action: 'REVOKE', reason: 'x',
    });
    expect(studentRevokes.status).toBe(403);
    const otherStudent = await student('SV_SE170005').patch('/api/invitations/INV_IA170003_01', { action: 'ACCEPT' });
    expect(otherStudent.status).toBe(403);
  });

  it('accepting at exactly the deadline counts as expired', async () => {
    setNow('2026-12-05T16:00:00+07:00');
    const res = await student('SV_IA170003').patch('/api/invitations/INV_IA170003_01', { action: 'ACCEPT' });
    expect(res.status).toBe(409);
  });

  it('declining an expired invitation directly in store persists EXPIRED and OFFER_EXPIRED before throwing', async () => {
    const sub = await student('SV_SE170005').post('/api/applications', {
      periodId: PERIOD, studentId: 'SV_SE170005', nv1PositionId: 'POS_FPT_FE', nv2PositionId: 'POS_VNG_AI',
    });
    const [nv1, nv2] = sub.body.data;
    const sent = await company('COMP_FPT').post('/api/invitations', {
      applicationIds: [nv1.id], expiresAt: '2026-12-05T09:00:00+07:00',
    });
    const invId = sent.body.data.invitations[0].id as string;

    setNow('2026-12-05T09:00:00+07:00');
    await expect(
      store.respondInvitation(invId, { action: 'DECLINE', reason: 'Quá hạn' }, { role: 'STUDENT', userId: 'SV_SE170005' }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'DEADLINE_PASSED' });

    const snap = store.getSnapshot();
    expect(snap.invitations.find((i) => i.id === invId)).toMatchObject({
      status: 'EXPIRED',
      respondedAt: null,
    });
    expect(snap.applications.find((a) => a.id === nv1.id)).toMatchObject({
      status: 'UNSUCCESSFUL',
      endReason: 'OFFER_EXPIRED',
    });
    expect(snap.applications.find((a) => a.id === nv2.id)?.status).toBe('SUBMITTED');
  });
});

// ---------------------------------------------------------------------------
// #10 Admin overview, school allocation, placement cancellation
// ---------------------------------------------------------------------------
describe('#10 admin & placements', () => {
  it('AC-ADM-03: overview partitions students by period status', async () => {
    const res = await admin().get(`/api/admin/overview?periodId=${PERIOD}`);
    expect(res.status).toBe(200);
    expect(res.body.data.totalStudents).toBe(6);
    expect(res.body.data.counts).toEqual({ NOT_APPLIED: 2, IN_PROGRESS: 2, PLACED: 1, AWAITING_SCHOOL: 1 });
    const available = res.body.data.availablePositions.map((p: { id: string }) => p.id).sort();
    expect(available).toEqual(['POS_FA_OJT', 'POS_FPT_FE', 'POS_VCS_SOC', 'POS_VNG_AI', 'POS_VNG_ML_EXP']);
  });

  it('overview requires periodId and ADMIN', async () => {
    expect((await admin().get('/api/admin/overview')).status).toBe(400);
    expect((await admin().get('/api/admin/overview?periodId=NOPE')).status).toBe(404);
    expect((await company('COMP_FPT').get(`/api/admin/overview?periodId=${PERIOD}`)).status).toBe(403);
  });

  it('AC-PLC-04..06: allocates an AWAITING_SCHOOL student to an EXPIRED position with matching major', async () => {
    const res = await admin().post('/api/admin/placements', {
      periodId: PERIOD, studentId: 'SV_AI170004', positionId: 'POS_VNG_ML_EXP',
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ source: 'SCHOOL_ALLOCATION', status: 'ACTIVE', applicationId: null });

    const overview = await admin().get(`/api/admin/overview?periodId=${PERIOD}`);
    expect(overview.body.data.counts).toMatchObject({ PLACED: 2, AWAITING_SCHOOL: 0 });
    expect(store.getSnapshot().positions.find((p) => p.id === 'POS_VNG_ML_EXP')?.status).toBe('FILLED');
  });

  it('allocation rejects wrong major, full positions and students not awaiting school', async () => {
    const wrongMajor = await admin().post('/api/admin/placements', {
      periodId: PERIOD, studentId: 'SV_AI170004', positionId: 'POS_FPT_FE',
    });
    expect(wrongMajor.status).toBe(400);

    const notAwaiting = await admin().post('/api/admin/placements', {
      periodId: PERIOD, studentId: 'SV_SE170005', positionId: 'POS_FPT_FE',
    });
    expect(notAwaiting.status).toBe(409);

    const placed = await admin().post('/api/admin/placements', {
      periodId: PERIOD, studentId: 'SV_SE170002', positionId: 'POS_FPT_FE',
    });
    expect(placed.status).toBe(409);
    expect(placed.body.error.code).toBe('ACTIVE_PLACEMENT_EXISTS');
  });

  it('AC-PLC-03: company cannot cancel a SCHOOL_ALLOCATION placement (403)', async () => {
    const alloc = await admin().post('/api/admin/placements', {
      periodId: PERIOD, studentId: 'SV_AI170004', positionId: 'POS_VNG_AI',
    });
    const res = await company('COMP_VNG').patch(`/api/placements/${alloc.body.data.id}/cancel`, {
      reason: 'Không phù hợp',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('AC-PLC-02: cancelling an INVITATION placement frees the slot and moves the student to AWAITING_SCHOOL', async () => {
    const res = await company('COMP_FPT').patch('/api/placements/PLC_SE170002_01/cancel', {
      reason: 'Dự án tạm dừng',
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'CANCELLED', cancelReason: 'Dự án tạm dừng' });

    const snap = store.getSnapshot();
    expect(snap.positions.find((p) => p.id === 'POS_FPT_BE')).toMatchObject({
      status: 'OPEN', activePlacementsCount: 0,
    });
    expect(snap.applications.find((a) => a.id === 'APP_SE170002_NV1')).toMatchObject({
      status: 'UNSUCCESSFUL', endReason: 'PLACEMENT_CANCELLED',
    });
    // NV2 is not reopened
    expect(snap.applications.find((a) => a.id === 'APP_SE170002_NV2')?.status).toBe('VOIDED');

    const overview = await admin().get(`/api/admin/overview?periodId=${PERIOD}`);
    const row = overview.body.data.students.find((s: { student: { id: string } }) => s.student.id === 'SV_SE170002');
    expect(row.periodStatus).toBe('AWAITING_SCHOOL');
  });

  it('cancel requires a non-blank reason and the owning company', async () => {
    expect((await company('COMP_FPT').patch('/api/placements/PLC_SE170002_01/cancel', { reason: '  ' })).status).toBe(400);
    expect((await company('COMP_VNG').patch('/api/placements/PLC_SE170002_01/cancel', { reason: 'x' })).status).toBe(403);
    expect((await admin().patch('/api/placements/PLC_SE170002_01/cancel', { reason: 'x' })).status).toBe(403);
  });
});
