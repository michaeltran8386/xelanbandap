import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as contract from '../contracts/ojt-contract.ts';
import { INITIAL_OJT_SEED, OJT_SEED_NOW, createFreshSeedClone } from '../seed/ojt-seed-data.ts';

test('position actions validate their own fields, including minimal drafts and admin decisions', () => {
  const schema = contract.CreateOrUpdatePositionPayloadSchema;
  for (const payload of [
    { action: 'SAVE_DRAFT', periodId: 'period', title: 'Draft' },
    { action: 'APPROVE' },
    { action: 'CLOSE_EARLY' },
    { action: 'REJECT', reason: 'Missing position details' },
    { action: 'CANCEL', reason: 'Hiring stopped' },
    { action: 'EXTEND', deadlineAt: '2026-12-20T00:00:00+07:00' },
    { action: 'EDIT', title: 'Updated title' },
  ]) assert.equal(schema.safeParse(payload).success, true, JSON.stringify(payload));
  for (const payload of [
    { action: 'REJECT' }, { action: 'REJECT', reason: '   ' },
    { action: 'REJECT', reason: 'Too short' }, { action: 'CANCEL', reason: '   ' },
    { action: 'SAVE_DRAFT', periodId: 'period' },
    { action: 'SUBMIT_APPROVAL', periodId: 'period', title: 'Incomplete' },
    { action: 'APPROVE', companyId: 'another-company' },
    { action: 'EDIT' },
  ]) assert.equal(schema.safeParse(payload).success, false, JSON.stringify(payload));
  assert.equal(contract.CreatePositionPayloadSchema.safeParse({ action: 'APPROVE' }).success, false);
  const fullPosition = INITIAL_OJT_SEED.positions[0];
  const draft = { ...fullPosition, status: 'DRAFT' };
  delete draft.deadlineAt;
  delete draft.description;
  assert.equal(contract.PositionItemSchema.safeParse(draft).success, true);
  assert.equal(contract.PositionItemSchema.safeParse({ ...draft, status: 'OPEN' }).success, false);
});

test('NV1 and NV2 must differ; malformed timestamps and reversed interviews are rejected', () => {
  assert.equal(contract.SubmitApplicationsPayloadSchema.safeParse({
    periodId: 'period', studentId: 'student', nv1PositionId: 'same', nv2PositionId: 'same',
  }).success, false);
  const slot = { applicationIds: ['app'], startAt: '2026-12-04T14:00:00+07:00',
    endAt: '2026-12-04T14:45:00+07:00', locationOrLink: 'Meeting room' };
  assert.equal(contract.ProposeInterviewsPayloadSchema.safeParse(slot).success, true);
  assert.equal(contract.ProposeInterviewsPayloadSchema.safeParse({ ...slot, endAt: slot.startAt }).success, false);
  assert.equal(contract.ProposeInterviewsPayloadSchema.safeParse({ ...slot, startAt: 'yesterday' }).success, false);
  assert.equal(contract.ProposeInterviewsPayloadSchema.safeParse({ ...slot, applicationIds: ['app', 'app'] }).success, false);
});

test('company reschedule supports keep/replace outcomes with one canonical action', () => {
  const schema = contract.UpdateInterviewPayloadSchema;
  assert.equal(schema.safeParse({ action: 'COMPANY_RESCHEDULE', resolution: 'KEEP', companyResponseNote: 'Keep the slot' }).success, true);
  assert.equal(schema.safeParse({ action: 'COMPANY_RESCHEDULE', resolution: 'REPLACE',
    newStartAt: '2026-12-05T09:00:00+07:00', newEndAt: '2026-12-05T10:00:00+07:00',
    newLocationOrLink: 'Meeting room', reason: 'Interviewer unavailable' }).success, true);
  assert.equal(schema.safeParse({ action: 'COMPANY_RESCHEDULE', resolution: 'REPLACE' }).success, false);
  assert.equal(schema.safeParse({ action: 'COMPANY_RESCHEDULE', resolution: 'REPLACE',
    newStartAt: '2026-12-05T10:00:00+07:00', newEndAt: '2026-12-05T09:00:00+07:00',
    newLocationOrLink: 'Meeting room', reason: 'Interviewer unavailable' }).success, false);
  assert.equal(schema.safeParse({ action: 'KEEP_SCHEDULE' }).success, false);
});

test('student response schemas reject company-only notes', () => {
  const app = { ...INITIAL_OJT_SEED.applications[0], internalNote: 'Private assessment' };
  assert.equal(contract.StudentApplicationItemSchema.safeParse(app).success, false);
  const { internalNote, ...publicApp } = app;
  assert.equal(contract.StudentApplicationItemSchema.safeParse(publicApp).success, true);
  const interview = INITIAL_OJT_SEED.interviews.find(item => item.evaluatorComment);
  assert.equal(contract.StudentInterviewItemSchema.safeParse(interview).success, false);
  const { evaluatorComment, ...publicInterview } = interview;
  assert.equal(contract.StudentInterviewItemSchema.safeParse(publicInterview).success, true);
});

test('company views hide preference priority; note updates do not reject an application', () => {
  const app = INITIAL_OJT_SEED.applications[0];
  assert.equal(contract.CompanyApplicationItemSchema.safeParse(app).success, false);
  const { priority, ...companyApp } = app;
  assert.equal(contract.CompanyApplicationItemSchema.safeParse(companyApp).success, true);
  assert.equal(contract.DecideApplicationPayloadSchema.safeParse({ action: 'ADD_NOTE', internalNotes: 'Review later' }).success, true);
  assert.equal(contract.DecideApplicationPayloadSchema.safeParse({ action: 'ADD_NOTE', internalNotes: '  ' }).success, false);
});

test('REST envelopes validate success data, server time, and downstream error codes', () => {
  const success = contract.createApiSuccessSchema(contract.HealthDataSchema);
  const response = { success: true, data: { status: 'ok', activePeriodId: null }, serverTime: '2026-12-01T09:00:00+07:00' };
  assert.equal(success.safeParse(response).success, true);
  assert.equal(success.safeParse({ ...response, serverTime: 'local time' }).success, false);
  for (const code of ['UNAUTHORIZED_ROLE', 'ACTIVE_PLACEMENT_EXISTS']) {
    assert.equal(contract.ApiErrorResponseSchema.safeParse({ success: false, error: { code, message: 'Denied' }, serverTime: response.serverTime }).success, true);
  }
});

test('seed records pass runtime validation and cover the required baseline', () => {
  assert.doesNotThrow(() => contract.OjtSeedDatasetSchema.parse(INITIAL_OJT_SEED));
  const seed = INITIAL_OJT_SEED;
  assert.ok(seed.periods.length >= 2 && seed.students.length >= 6 && seed.companies.length >= 3 && seed.positions.length >= 6);
  assert.deepEqual(new Set(seed.students.map(s => s.major)), new Set(['KTPM', 'ATTT', 'AI']));
  for (const status of ['OPEN', 'PENDING_APPROVAL', 'EXPIRED', 'FILLED']) assert.ok(seed.positions.some(p => p.status === status));
  for (const priority of ['NV1', 'NV2']) assert.ok(seed.applications.some(a => a.priority === priority));
});

test('all five entity validators reject invalid lifecycle states and unexpected fields', () => {
  for (const [schema, record] of [
    [contract.PositionItemSchema, INITIAL_OJT_SEED.positions[0]],
    [contract.ApplicationItemSchema, INITIAL_OJT_SEED.applications[0]],
    [contract.InterviewItemSchema, INITIAL_OJT_SEED.interviews[0]],
    [contract.InvitationItemSchema, INITIAL_OJT_SEED.invitations[0]],
    [contract.PlacementItemSchema, INITIAL_OJT_SEED.placements[0]],
  ]) {
    assert.equal(schema.safeParse({ ...record, status: 'INVALID_STATE' }).success, false);
    assert.equal(schema.safeParse({ ...record, unexpected: true }).success, false);
  }
});

test('fixture time is fixed and agrees with deadlines and lifecycle records', () => {
  const seed = INITIAL_OJT_SEED;
  const now = Date.parse(OJT_SEED_NOW);
  const active = seed.periods.find(p => p.isActive);
  assert.ok(Date.parse(active.startAt) <= now && now < Date.parse(active.endAt));
  for (const position of seed.positions) {
    if (position.status === 'OPEN') assert.ok(now < Date.parse(position.deadlineAt));
    if (position.status === 'EXPIRED') assert.ok(now >= Date.parse(position.deadlineAt));
  }
  for (const interview of seed.interviews) {
    assert.ok(Date.parse(interview.startAt) - Date.parse(interview.createdAt) >= 48 * 60 * 60 * 1000);
    assert.ok(Date.parse(interview.endAt) > Date.parse(interview.startAt));
    if (interview.status === 'PROPOSED') assert.ok(now < Date.parse(interview.startAt) - 24 * 60 * 60 * 1000);
  }
  for (const invitation of seed.invitations) {
    const duration = Date.parse(invitation.expiresAt) - Date.parse(invitation.sentAt);
    assert.ok(duration >= 24 * 60 * 60 * 1000 && duration <= 7 * 24 * 60 * 60 * 1000);
    assert.ok(Date.parse(invitation.expiresAt) <= Date.parse(seed.periods.find(p => p.id === invitation.periodId).endAt));
    if (invitation.status === 'PENDING') assert.ok(now < Date.parse(invitation.expiresAt));
  }
  const expiredNv2 = seed.applications.find(a => a.endReason === 'NV2_DEADLINE_PASSED');
  assert.equal(expiredNv2.endedAt, seed.positions.find(p => p.id === expiredNv2.positionId).deadlineAt);
});

test('seed relationships, snapshots, and placement capacity remain consistent', () => {
  const seed = INITIAL_OJT_SEED;
  for (const records of Object.values(seed)) assert.equal(new Set(records.map(r => r.id)).size, records.length);
  for (const position of seed.positions) {
    assert.ok(seed.periods.some(p => p.id === position.periodId));
    assert.ok(seed.companies.some(c => c.id === position.companyId));
    const count = seed.placements.filter(p => p.positionId === position.id && p.status === 'ACTIVE').length;
    assert.equal(position.activePlacementsCount, count);
    assert.ok(count <= position.quota);
  }
  for (const app of seed.applications) {
    const student = seed.students.find(s => s.id === app.studentId);
    const position = seed.positions.find(p => p.id === app.positionId);
    assert.ok(student && position);
    assert.equal(app.periodId, position.periodId);
    assert.equal(app.companyId, position.companyId);
    assert.equal(app.snapshot.studentId, app.studentId);
    assert.ok(position.majors.includes(app.snapshot.major));
    assert.ok(Date.parse(app.submittedAt) < Date.parse(position.deadlineAt));
    assert.notEqual(app.snapshot.skills, student.skills);
  }
  for (const record of [...seed.interviews, ...seed.invitations]) {
    const app = seed.applications.find(a => a.id === record.applicationId);
    assert.ok(app);
    for (const field of ['studentId', 'positionId', 'companyId', 'periodId']) assert.equal(record[field], app[field]);
  }
  for (const placement of seed.placements) {
    const invitation = seed.invitations.find(i => i.id === placement.invitationId);
    assert.equal(invitation.status, 'ACCEPTED');
    assert.equal(invitation.applicationId, placement.applicationId);
    for (const field of ['studentId', 'positionId', 'companyId', 'periodId']) assert.equal(placement[field], invitation[field]);
    assert.equal(seed.placements.filter(p => p.studentId === placement.studentId && p.periodId === placement.periodId && p.status === 'ACTIVE').length, 1);
  }
});

test('active-period student groups partition all students (AC-ADM-03)', () => {
  const seed = INITIAL_OJT_SEED;
  assert.equal(seed.periods.filter(p => p.isActive).length, 1);
  const period = seed.periods.find(p => p.isActive);
  const counts = { NOT_APPLIED: 0, IN_PROGRESS: 0, PLACED: 0, AWAITING_SCHOOL: 0 };
  const students = seed.students.map(student => {
    const apps = seed.applications.filter(a => a.periodId === period.id && a.studentId === student.id);
    const activePlacement = seed.placements.find(p => p.periodId === period.id && p.studentId === student.id && p.status === 'ACTIVE') ?? null;
    const periodStatus = activePlacement ? 'PLACED' : !apps.length ? 'NOT_APPLIED'
      : apps.some(a => ['WAITING', 'SUBMITTED', 'INTERVIEWING', 'PASSED', 'OFFERED'].includes(a.status)) ? 'IN_PROGRESS' : 'AWAITING_SCHOOL';
    counts[periodStatus]++;
    return { student, periodStatus, activePlacement };
  });
  assert.deepEqual(counts, { NOT_APPLIED: 2, IN_PROGRESS: 2, PLACED: 1, AWAITING_SCHOOL: 1 });
  const summary = { period, totalStudents: seed.students.length, counts, students, availablePositions: [] };
  assert.equal(contract.AdminOverviewSummarySchema.safeParse(summary).success, true);
  assert.equal(contract.AdminOverviewSummarySchema.safeParse({ ...summary, counts: { ...counts, PLACED: 2 } }).success, false);
});

test('fresh clones isolate nested arrays and snapshots from other test runs', () => {
  const original = structuredClone(INITIAL_OJT_SEED);
  const first = createFreshSeedClone();
  const second = createFreshSeedClone();
  first.students[0].skills.push('changed');
  first.applications[0].snapshot.skills.push('snapshot changed');
  first.positions[0].quota++;
  assert.deepEqual(second, original);
  assert.deepEqual(INITIAL_OJT_SEED, original);
});
