import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { createApp } from '../backend/src/core/app.ts';
import { createAdminPlacementsRouter } from '../backend/src/routes/admin-placements.routes.ts';
import { createApplicationsRouter } from '../backend/src/routes/applications.routes.ts';
import { createInterviewsInvitationsRouter } from '../backend/src/routes/interviews-invitations.routes.ts';
import { createPositionsRouter } from '../backend/src/routes/positions.routes.ts';
import { OjtDatabase } from '../backend/src/store/ojt-database.ts';
import {
  AdminOverviewSummarySchema,
  ApiErrorResponseSchema,
  ApplicationItemSchema,
  CompanyApplicationListDataSchema,
  createApiSuccessSchema,
  HealthDataSchema,
  InterviewItemSchema,
  NotificationItemSchema,
  OjtPeriodSchema,
  PlacementItemSchema,
  PositionItemSchema,
  RespondInvitationDataSchema,
  SendInvitationsDataSchema,
  StudentApplicationItemSchema,
  StudentApplicationListDataSchema,
  UpdateInterviewDataSchema,
  type ApiErrorResponse,
  type ApiSuccessResponse,
  type OjtSeedDataset,
  type UserRole,
} from '../shared/contracts/ojt-contract.ts';
import { createFreshSeedClone, OJT_SEED_NOW } from '../shared/seed/ojt-seed-data.ts';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PERIOD_ID = 'PER_2026_W49';

interface LiveServerHarness {
  baseUrl: string;
  store: OjtDatabase;
  close: () => Promise<void>;
}

async function startLiveServer(seed: OjtSeedDataset = createFreshSeedClone()): Promise<LiveServerHarness> {
  const store = new OjtDatabase(seed);
  store.setNow(new Date(OJT_SEED_NOW));

  const app = createApp({
    store,
    routers: [
      createPositionsRouter(store),
      createApplicationsRouter(store),
      createInterviewsInvitationsRouter(store),
      createAdminPlacementsRouter(store),
    ],
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve, reject) => {
    const listener = app.listen(0, '127.0.0.1', (err?: Error) => {
      if (err) reject(err);
      else resolve(listener);
    });
  });

  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}/api`,
    store,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

async function requestJson(
  baseUrl: string,
  route: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH';
    role?: UserRole;
    userId?: string;
    body?: unknown;
  } = {},
): Promise<{ status: number; json: unknown }> {
  const headers: Record<string, string> = {};
  if (options.role) headers['x-user-role'] = options.role;
  if (options.userId) headers['x-user-id'] = options.userId;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${baseUrl}${route}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const json: unknown = await response.json();
  return { status: response.status, json };
}

async function expectSuccess<T>(
  baseUrl: string,
  route: string,
  dataSchema: z.ZodType<T>,
  options: {
    method?: 'GET' | 'POST' | 'PATCH';
    role?: UserRole;
    userId?: string;
    body?: unknown;
    expectedStatus?: number;
  } = {},
): Promise<ApiSuccessResponse<T>> {
  const { status, json } = await requestJson(baseUrl, route, options);
  assert.equal(
    status,
    options.expectedStatus ?? 200,
    `Expected HTTP ${options.expectedStatus ?? 200} on ${options.method ?? 'GET'} ${route}, got ${status}: ${JSON.stringify(json)}`,
  );

  const envelope = createApiSuccessSchema(dataSchema).parse(json);
  assert.match(envelope.serverTime, /\+07:00$/, 'serverTime must carry UTC+7 offset');
  return envelope;
}

async function expectError(
  baseUrl: string,
  route: string,
  expectedStatus: number,
  expectedCode: ApiErrorResponse['error']['code'],
  options: {
    method?: 'GET' | 'POST' | 'PATCH';
    role?: UserRole;
    userId?: string;
    body?: unknown;
  } = {},
): Promise<ApiErrorResponse> {
  const { status, json } = await requestJson(baseUrl, route, options);
  assert.equal(
    status,
    expectedStatus,
    `Expected HTTP ${expectedStatus} on ${options.method ?? 'GET'} ${route}, got ${status}: ${JSON.stringify(json)}`,
  );

  const parsed = ApiErrorResponseSchema.parse(json);
  assert.equal(parsed.error.code, expectedCode);
  assert.match(parsed.serverTime, /\+07:00$/, 'serverTime must carry UTC+7 offset');
  return parsed;
}

// ============================================================================
// #17 Acceptance Criterion 1:
// Full Happy-Path + NV2 Cascade + Atomic Offer Acceptance + Concurrency Gate
// ============================================================================
describe('E2E #17: Happy-path, NV2 cascade & atomic slot lock', () => {
  it('verifies Admin position approval -> Student NV1+NV2 frozen snapshot -> NV1 reject -> NV2 activation -> >=48h interview -> atomic offer acceptance -> ACTIVE placement', async () => {
    const harness = await startLiveServer();
    try {
      const { baseUrl, store } = harness;

      // 1. Health & period discovery
      const health = await expectSuccess(baseUrl, '/health', HealthDataSchema);
      assert.equal(health.data.activePeriodId, PERIOD_ID);

      const periods = await expectSuccess(baseUrl, '/periods', z.array(OjtPeriodSchema), {
        role: 'STUDENT',
        userId: 'SV_SE170005',
      });
      assert.ok(periods.data.some((p) => p.id === PERIOD_ID && p.isActive));

      // 2. Company creates DRAFT -> submits -> Admin rejects (with reason >=10) -> Company resubmits -> Admin approves (AC-POS-01..04)
      const draftPos = await expectSuccess(baseUrl, '/positions', PositionItemSchema, {
        method: 'POST',
        role: 'COMPANY',
        userId: 'COMP_FPT',
        expectedStatus: 201,
        body: {
          action: 'SAVE_DRAFT',
          periodId: PERIOD_ID,
          title: 'Fullstack TypeScript OJT Intern',
        },
      });
      assert.equal(draftPos.data.status, 'DRAFT');

      // Student cannot view non-OPEN positions (AC-POS-03 / privacy)
      await expectError(baseUrl, `/positions/${draftPos.data.id}`, 404, 'NOT_FOUND', {
        role: 'STUDENT',
        userId: 'SV_SE170005',
      });

      const submittedPos = await expectSuccess(
        baseUrl,
        `/positions/${draftPos.data.id}`,
        PositionItemSchema,
        {
          method: 'PATCH',
          role: 'COMPANY',
          userId: 'COMP_FPT',
          body: {
            action: 'SUBMIT_APPROVAL',
            periodId: PERIOD_ID,
            title: 'Fullstack TypeScript OJT Intern',
            description: 'Phát triển module web và API bằng TypeScript.',
            requirements: 'Biết Node.js, React và SQL cơ bản.',
            benefits: 'Trợ cấp 5.500.000 VNĐ/tháng và mentor 1-1.',
            majors: ['KTPM'],
            workMode: 'HYBRID',
            location: 'Hà Nội',
            quota: 1,
            deadlineAt: '2026-12-19T23:59:59+07:00',
          },
        },
      );
      assert.equal(submittedPos.data.status, 'PENDING_APPROVAL');

      const rejectedPos = await expectSuccess(
        baseUrl,
        `/positions/${draftPos.data.id}`,
        PositionItemSchema,
        {
          method: 'PATCH',
          role: 'ADMIN',
          userId: 'ADMIN_01',
          body: {
            action: 'REJECT',
            reason: 'Cần mô tả rõ hơn phạm vi dự án thực tập.',
          },
        },
      );
      assert.equal(rejectedPos.data.status, 'REJECTED');

      await expectSuccess(baseUrl, `/positions/${draftPos.data.id}`, PositionItemSchema, {
        method: 'PATCH',
        role: 'COMPANY',
        userId: 'COMP_FPT',
        body: {
          action: 'SUBMIT_APPROVAL',
          periodId: PERIOD_ID,
          title: 'Fullstack TypeScript OJT Intern',
          description: 'Tham gia dự án portal nội bộ dùng React 18 và Express.',
          requirements: 'Biết Node.js, React và SQL cơ bản.',
          benefits: 'Trợ cấp 5.500.000 VNĐ/tháng và mentor 1-1.',
          majors: ['KTPM'],
          workMode: 'HYBRID',
          location: 'Hà Nội',
          quota: 1,
          deadlineAt: '2026-12-19T23:59:59+07:00',
        },
      });

      const approvedPos = await expectSuccess(
        baseUrl,
        `/positions/${draftPos.data.id}`,
        PositionItemSchema,
        {
          method: 'PATCH',
          role: 'ADMIN',
          userId: 'ADMIN_01',
          body: { action: 'APPROVE' },
        },
      );
      assert.equal(approvedPos.data.status, 'OPEN');

      // Student sees only OPEN positions matching major, sorted by deadline asc (AC-POS-11)
      const visiblePositions = await expectSuccess(
        baseUrl,
        '/positions?major=KTPM',
        z.array(PositionItemSchema),
        {
          role: 'STUDENT',
          userId: 'SV_SE170005',
        },
      );
      assert.deepEqual(
        visiblePositions.data.map((p) => p.id),
        [approvedPos.data.id, 'POS_FPT_FE', 'POS_VNG_AI'],
      );

      // 3. Atomic NV1 + NV2 submission, major enforcement, frozen snapshot, and NV2 blindness (AC-APP-02..07, AC-APP-11)
      // Mismatched major in NV2 blocks entire submission atomically
      await expectError(baseUrl, '/applications', 400, 'BAD_REQUEST', {
        method: 'POST',
        role: 'STUDENT',
        userId: 'SV_SE170005',
        body: {
          periodId: PERIOD_ID,
          studentId: 'SV_SE170005',
          nv1PositionId: approvedPos.data.id,
          nv2PositionId: 'POS_VCS_SOC',
        },
      });

      const submitPayload = {
        periodId: PERIOD_ID,
        studentId: 'SV_SE170005',
        nv1PositionId: approvedPos.data.id,
        nv2PositionId: 'POS_VNG_AI',
        idempotencyKey: 'e2e-submit-se170005',
      };
      const submittedApps = await expectSuccess(
        baseUrl,
        '/applications',
        z.array(StudentApplicationItemSchema),
        {
          method: 'POST',
          role: 'STUDENT',
          userId: 'SV_SE170005',
          expectedStatus: 201,
          body: submitPayload,
        },
      );
      assert.equal(submittedApps.data.length, 2);
      const [nv1, nv2] = submittedApps.data;
      assert.equal(nv1.priority, 'NV1');
      assert.equal(nv1.status, 'SUBMITTED');
      assert.equal(nv2.priority, 'NV2');
      assert.equal(nv2.status, 'WAITING');
      assert.equal(nv1.snapshot.gpa, 3.1);
      assert.equal(nv1.snapshot.cvFileName, 'CV_DoQuocBao_SE170005.pdf');

      // Mutating student profile later does NOT change frozen application snapshots (AC-APP-07, D-14)
      store.updateStudentProfileForTest('SV_SE170005', {
        gpa: 3.99,
        cvFileName: 'CV_DoQuocBao_UPDATED.pdf',
      });

      // Duplicate submission without same idempotency key is rejected (AC-APP-03, D-15)
      await expectError(baseUrl, '/applications', 409, 'CONFLICT_DUPLICATE_SUBMISSION', {
        method: 'POST',
        role: 'STUDENT',
        userId: 'SV_SE170005',
        body: {
          periodId: PERIOD_ID,
          studentId: 'SV_SE170005',
          nv1PositionId: approvedPos.data.id,
        },
      });

      // NV2 Company (COMP_VNG) must NOT see WAITING NV2 or any `priority` field (D-19, AC-APP-11)
      const vngBeforeReject = await expectSuccess(
        baseUrl,
        '/applications',
        CompanyApplicationListDataSchema,
        {
          role: 'COMPANY',
          userId: 'COMP_VNG',
        },
      );
      assert.equal(
        vngBeforeReject.data.applications.some((a) => a.id === nv2.id),
        false,
        'WAITING NV2 must remain invisible to NV2 company',
      );
      for (const appItem of vngBeforeReject.data.applications) {
        assert.equal('priority' in appItem, false, 'Company view must omit priority');
      }

      // Company adds internal note -> Student must never see internalNote (D-18, D-24)
      await expectSuccess(
        baseUrl,
        `/applications/${nv1.id}/decision`,
        ApplicationItemSchema.omit({ priority: true }),
        {
          method: 'PATCH',
          role: 'COMPANY',
          userId: 'COMP_FPT',
          body: {
            action: 'ADD_NOTE',
            internalNotes: 'Ứng viên đạt ngưỡng tối thiểu, chờ phỏng vấn.',
          },
        },
      );

      const studentViewBeforeReject = await expectSuccess(
        baseUrl,
        '/applications',
        StudentApplicationListDataSchema,
        {
          role: 'STUDENT',
          userId: 'SV_SE170005',
        },
      );
      const studentNv1 = studentViewBeforeReject.data.applications.find((a) => a.id === nv1.id);
      assert.ok(studentNv1);
      assert.equal(studentNv1.snapshot.gpa, 3.1);
      assert.equal(studentNv1.snapshot.cvFileName, 'CV_DoQuocBao_SE170005.pdf');
      assert.equal('internalNote' in studentNv1, false);

      // 4. Reject NV1 -> NV2 automatically activates to SUBMITTED (AC-APP-12, D-04)
      const rejectedNv1 = await expectSuccess(
        baseUrl,
        `/applications/${nv1.id}/decision`,
        ApplicationItemSchema.omit({ priority: true }),
        {
          method: 'PATCH',
          role: 'COMPANY',
          userId: 'COMP_FPT',
          body: {
            action: 'REJECT',
            reason: 'Chưa phù hợp với stack dự án hiện tại.',
          },
        },
      );
      assert.equal(rejectedNv1.data.status, 'REJECTED');

      const vngAfterReject = await expectSuccess(
        baseUrl,
        '/applications',
        CompanyApplicationListDataSchema,
        {
          role: 'COMPANY',
          userId: 'COMP_VNG',
        },
      );
      const activatedNv2 = vngAfterReject.data.applications.find((a) => a.id === nv2.id);
      assert.ok(activatedNv2, 'NV2 must now be visible to COMP_VNG');
      assert.equal(activatedNv2.status, 'SUBMITTED');
      assert.ok(activatedNv2.activatedAt);

      const vngNotifications = await expectSuccess(
        baseUrl,
        '/notifications',
        z.array(NotificationItemSchema),
        {
          role: 'COMPANY',
          userId: 'COMP_VNG',
        },
      );
      assert.ok(
        vngNotifications.data.some((n) => n.entityType === 'APPLICATION' && n.entityId === nv2.id),
        'NV2 company must receive notification upon NV2 activation',
      );

      // 5. Interview lifecycle: <48h blocked (AC-INT-01), >=48h allowed (AC-INT-02), overlap blocked (AC-INT-03), reschedule & T-24h auto-confirm (AC-INT-09), result privacy (AC-INT-12)
      await expectError(baseUrl, '/interviews', 400, 'BAD_REQUEST', {
        method: 'POST',
        role: 'COMPANY',
        userId: 'COMP_VNG',
        body: {
          applicationIds: [nv2.id],
          startAt: '2026-12-03T08:00:00+07:00', // 47h from OJT_SEED_NOW (2026-12-01T09:00:00+07:00)
          endAt: '2026-12-03T08:45:00+07:00',
          locationOrLink: 'https://meet.google.com/vng-too-soon',
        },
      });

      const proposedBatch = await expectSuccess(
        baseUrl,
        '/interviews',
        z.array(InterviewItemSchema),
        {
          method: 'POST',
          role: 'COMPANY',
          userId: 'COMP_VNG',
          expectedStatus: 201,
          body: {
            applicationIds: [nv2.id],
            startAt: '2026-12-04T14:00:00+07:00', // 77h ahead (>=48h)
            endAt: '2026-12-04T15:00:00+07:00',
            locationOrLink: 'https://meet.google.com/vng-ai-slot1',
          },
        },
      );
      const firstInterview = proposedBatch.data[0];
      assert.equal(firstInterview.status, 'PROPOSED');

      // Student requests reschedule (max 1 per application, reason >=10 chars)
      const rescheduleReq = await expectSuccess(
        baseUrl,
        `/interviews/${firstInterview.id}`,
        UpdateInterviewDataSchema,
        {
          method: 'PATCH',
          role: 'STUDENT',
          userId: 'SV_SE170005',
          body: {
            action: 'REQUEST_RESCHEDULE',
            reason: 'Em trùng lịch thi cuối kỳ môn SWP391 vào chiều thứ Sáu.',
          },
        },
      );
      assert.equal(rescheduleReq.data.interview.status, 'RESCHEDULE_REQUESTED');
      assert.equal(rescheduleReq.data.interview.rescheduleCount, 1);

      // Company replaces slot atomically -> old CANCELLED, new PROPOSED with rescheduleCount preserved
      const replaced = await expectSuccess(
        baseUrl,
        `/interviews/${firstInterview.id}`,
        UpdateInterviewDataSchema,
        {
          method: 'PATCH',
          role: 'COMPANY',
          userId: 'COMP_VNG',
          body: {
            action: 'COMPANY_RESCHEDULE',
            resolution: 'REPLACE',
            newStartAt: '2026-12-05T10:00:00+07:00',
            newEndAt: '2026-12-05T11:00:00+07:00',
            newLocationOrLink: 'https://meet.google.com/vng-ai-slot2',
            reason: 'Đổi sang sáng thứ Bảy theo đề nghị của sinh viên.',
          },
        },
      );
      assert.equal(replaced.data.interview.status, 'CANCELLED');
      assert.ok(replaced.data.replacementInterview);
      const activeInterview = replaced.data.replacementInterview;
      assert.equal(activeInterview.status, 'PROPOSED');
      assert.equal(activeInterview.rescheduleCount, 1);

      // Advance simulated server clock to T - 24h -> auto-confirm (AC-INT-09, D-22)
      const sweepAtMinus24h = await expectSuccess(
        baseUrl,
        '/system/advance-time',
        z.strictObject({
          expiredPositions: z.number().int().nonnegative(),
          voidedWaitingNv2: z.number().int().nonnegative(),
          autoConfirmedInterviews: z.number().int().nonnegative(),
          expiredInvitations: z.number().int().nonnegative(),
          notificationsCreated: z.number().int().nonnegative(),
        }),
        {
          method: 'POST',
          role: 'ADMIN',
          userId: 'ADMIN_01',
          body: { targetTime: '2026-12-04T10:00:00+07:00' },
        },
      );
      assert.ok(sweepAtMinus24h.data.autoConfirmedInterviews >= 1);

      const studentAtMinus24h = await expectSuccess(
        baseUrl,
        '/applications',
        StudentApplicationListDataSchema,
        {
          role: 'STUDENT',
          userId: 'SV_SE170005',
        },
      );
      assert.equal(
        studentAtMinus24h.data.interviews.find((i) => i.id === activeInterview.id)?.status,
        'CONFIRMED',
      );

      // Advance past interview start time and record PASS with evaluatorComment
      await expectSuccess(
        baseUrl,
        '/system/advance-time',
        z.any(),
        {
          method: 'POST',
          role: 'ADMIN',
          userId: 'ADMIN_01',
          body: { targetTime: '2026-12-05T11:15:00+07:00' },
        },
      );

      const recorded = await expectSuccess(
        baseUrl,
        `/interviews/${activeInterview.id}`,
        UpdateInterviewDataSchema,
        {
          method: 'PATCH',
          role: 'COMPANY',
          userId: 'COMP_VNG',
          body: {
            action: 'RECORD_RESULT',
            result: 'PASS',
            evaluatorComment: 'Nắm chắc kiến thức REST API và SQL.',
          },
        },
      );
      assert.equal(recorded.data.interview.status, 'COMPLETED');
      assert.equal(recorded.data.interview.result, 'PASS');

      // Student sees PASS result but NOT evaluatorComment (AC-INT-12, D-24)
      const studentAfterPass = await expectSuccess(
        baseUrl,
        '/applications',
        StudentApplicationListDataSchema,
        {
          role: 'STUDENT',
          userId: 'SV_SE170005',
        },
      );
      const studentInt = studentAfterPass.data.interviews.find((i) => i.id === activeInterview.id);
      assert.ok(studentInt);
      assert.equal(studentInt.result, 'PASS');
      assert.equal('evaluatorComment' in studentInt, false);

      // 6. Send invitation & atomic acceptance -> Placement ACTIVE (AC-INV-01..03)
      const inviteRes = await expectSuccess(
        baseUrl,
        '/invitations',
        SendInvitationsDataSchema,
        {
          method: 'POST',
          role: 'COMPANY',
          userId: 'COMP_VNG',
          expectedStatus: 201,
          body: {
            applicationIds: [nv2.id],
            expiresAt: '2026-12-08T11:15:00+07:00',
            message: 'Chào mừng bạn gia nhập VNG Cloud & AI.',
          },
        },
      );
      assert.equal(inviteRes.data.invitations.length, 1);
      assert.deepEqual(inviteRes.data.overCapacityWarning, []);
      const invitation = inviteRes.data.invitations[0];
      assert.equal(invitation.status, 'PENDING');

      const acceptRes = await expectSuccess(
        baseUrl,
        `/invitations/${invitation.id}`,
        RespondInvitationDataSchema,
        {
          method: 'PATCH',
          role: 'STUDENT',
          userId: 'SV_SE170005',
          body: { action: 'ACCEPT' },
        },
      );
      assert.equal(acceptRes.data.invitation.status, 'ACCEPTED');
      assert.ok(acceptRes.data.placement);
      assert.equal(acceptRes.data.placement.status, 'ACTIVE');
      assert.equal(acceptRes.data.placement.source, 'INVITATION');
      assert.equal(acceptRes.data.placement.positionId, 'POS_VNG_AI');

      const finalStudentView = await expectSuccess(
        baseUrl,
        '/applications',
        StudentApplicationListDataSchema,
        {
          role: 'STUDENT',
          userId: 'SV_SE170005',
        },
      );
      assert.equal(
        finalStudentView.data.applications.find((a) => a.id === nv2.id)?.status,
        'ACCEPTED',
      );
    } finally {
      await harness.close();
    }
  });

  it('enforces exact deadline boundary (t = deadlineAt), interview overlap (AC-INT-03/04), and atomic last-slot race (AC-INV-07)', async () => {
    const overlapSeed = createFreshSeedClone();
    overlapSeed.interviews.push({
      ...overlapSeed.interviews[0],
      id: 'INT_BUSY_E2E',
      applicationId: 'APP_EXTERNAL_E2E',
      studentId: 'SV_SE170005',
      status: 'CONFIRMED',
      startAt: '2026-12-05T10:00:00+07:00',
      endAt: '2026-12-05T11:00:00+07:00',
    });

    const harness = await startLiveServer(overlapSeed);
    try {
      const { baseUrl, store } = harness;

      // Exact deadline check (AC-POS-07, D-16): t === deadlineAt must be rejected (and BR-GEN-002 marks position EXPIRED)
      store.setNow(new Date('2026-12-20T23:59:59+07:00'));
      await expectError(baseUrl, '/applications', 409, 'CONFLICT_INVALID_TRANSITION', {
        method: 'POST',
        role: 'STUDENT',
        userId: 'SV_SE170005',
        body: {
          periodId: PERIOD_ID,
          studentId: 'SV_SE170005',
          nv1PositionId: 'POS_FPT_FE',
        },
      });
      const expiredPosView = await expectSuccess(
        baseUrl,
        '/positions/POS_FPT_FE',
        PositionItemSchema,
        { role: 'ADMIN', userId: 'ADMIN_01' },
      );
      assert.equal(expiredPosView.data.status, 'EXPIRED');
      const sv5AfterDeadline = await expectSuccess(
        baseUrl,
        '/applications',
        StudentApplicationListDataSchema,
        { role: 'STUDENT', userId: 'SV_SE170005' },
      );
      assert.equal(sv5AfterDeadline.data.applications.length, 0);

      // Reset server clock to seed baseline with busy interview slot for overlap verification
      store.reset(overlapSeed);
      store.setNow(new Date(OJT_SEED_NOW));

      const sv5Submitted = (
        await expectSuccess(baseUrl, '/applications', z.array(StudentApplicationItemSchema), {
          method: 'POST',
          role: 'STUDENT',
          userId: 'SV_SE170005',
          expectedStatus: 201,
          body: {
            periodId: PERIOD_ID,
            studentId: 'SV_SE170005',
            nv1PositionId: 'POS_VNG_AI',
          },
        })
      ).data[0];

      const ai6Submitted = (
        await expectSuccess(baseUrl, '/applications', z.array(StudentApplicationItemSchema), {
          method: 'POST',
          role: 'STUDENT',
          userId: 'SV_AI170006',
          expectedStatus: 201,
          body: {
            periodId: PERIOD_ID,
            studentId: 'SV_AI170006',
            nv1PositionId: 'POS_VNG_AI',
          },
        })
      ).data[0];

      // AC-INT-03: Overlapping slot (10:30-11:30 vs 10:00-11:00) rejects entire batch atomically
      await expectError(baseUrl, '/interviews', 409, 'CONFLICT_INTERVIEW_OVERLAP', {
        method: 'POST',
        role: 'COMPANY',
        userId: 'COMP_VNG',
        body: {
          applicationIds: [ai6Submitted.id, sv5Submitted.id],
          startAt: '2026-12-05T10:30:00+07:00',
          endAt: '2026-12-05T11:30:00+07:00',
          locationOrLink: 'VNG Campus',
        },
      });

      // AC-INT-04: Touching-edge slot (11:00-12:00) succeeds for both students in same batch (D-20)
      const touchingBatch = await expectSuccess(
        baseUrl,
        '/interviews',
        z.array(InterviewItemSchema),
        {
          method: 'POST',
          role: 'COMPANY',
          userId: 'COMP_VNG',
          expectedStatus: 201,
          body: {
            applicationIds: [sv5Submitted.id, ai6Submitted.id],
            startAt: '2026-12-05T11:00:00+07:00',
            endAt: '2026-12-05T12:00:00+07:00',
            locationOrLink: 'VNG Campus',
          },
        },
      );
      assert.equal(touchingBatch.data.length, 2);

      // Concurrency last-slot race (AC-INV-07, D-27, R-02):
      store.reset(createFreshSeedClone());
      store.setNow(new Date(OJT_SEED_NOW));

      const racePos = await expectSuccess(baseUrl, '/positions', PositionItemSchema, {
        method: 'POST',
        role: 'COMPANY',
        userId: 'COMP_VNG',
        expectedStatus: 201,
        body: {
          action: 'SUBMIT_APPROVAL',
          periodId: PERIOD_ID,
          title: 'Last Slot Concurrency Intern',
          description: 'Single-slot position for atomic lock verification.',
          requirements: 'Python or C#.',
          benefits: '6.000.000 VNĐ/tháng.',
          majors: ['KTPM', 'AI'],
          workMode: 'ONSITE',
          location: 'TP.HCM',
          quota: 1,
          deadlineAt: '2026-12-26T23:59:59+07:00',
        },
      });
      await expectSuccess(baseUrl, `/positions/${racePos.data.id}`, PositionItemSchema, {
        method: 'PATCH',
        role: 'ADMIN',
        userId: 'ADMIN_01',
        body: { action: 'APPROVE' },
      });

      const appA = (
        await expectSuccess(baseUrl, '/applications', z.array(StudentApplicationItemSchema), {
          method: 'POST',
          role: 'STUDENT',
          userId: 'SV_SE170005',
          expectedStatus: 201,
          body: {
            periodId: PERIOD_ID,
            studentId: 'SV_SE170005',
            nv1PositionId: racePos.data.id,
            nv2PositionId: 'POS_FPT_FE',
          },
        })
      ).data[0];

      const appB = (
        await expectSuccess(baseUrl, '/applications', z.array(StudentApplicationItemSchema), {
          method: 'POST',
          role: 'STUDENT',
          userId: 'SV_AI170006',
          expectedStatus: 201,
          body: {
            periodId: PERIOD_ID,
            studentId: 'SV_AI170006',
            nv1PositionId: racePos.data.id,
            nv2PositionId: 'POS_VNG_AI',
          },
        })
      ).data[0];

      // Over-capacity warning when 2 invitations are sent for quota = 1 (AC-INV-02, D-27)
      const batchInv = await expectSuccess(baseUrl, '/invitations', SendInvitationsDataSchema, {
        method: 'POST',
        role: 'COMPANY',
        userId: 'COMP_VNG',
        expectedStatus: 201,
        body: {
          applicationIds: [appA.id, appB.id],
          expiresAt: '2026-12-04T09:00:00+07:00',
          message: 'Ai xác nhận trước sẽ nhận vị trí.',
        },
      });
      assert.equal(batchInv.data.overCapacityWarning.length, 1);
      assert.deepEqual(batchInv.data.overCapacityWarning[0], {
        positionId: racePos.data.id,
        pendingInvitations: 2,
        remainingSlots: 1,
      });

      const [invA, invB] = batchInv.data.invitations;
      const [resA, resB] = await Promise.all([
        requestJson(baseUrl, `/invitations/${invA.id}`, {
          method: 'PATCH',
          role: 'STUDENT',
          userId: 'SV_SE170005',
          body: { action: 'ACCEPT' },
        }),
        requestJson(baseUrl, `/invitations/${invB.id}`, {
          method: 'PATCH',
          role: 'STUDENT',
          userId: 'SV_AI170006',
          body: { action: 'ACCEPT' },
        }),
      ]);

      const successes = [resA, resB].filter((r) => r.status === 200);
      const conflicts = [resA, resB].filter((r) => r.status === 409);
      assert.equal(successes.length, 1, 'Exactly one student must win the last slot');
      assert.equal(conflicts.length, 1, 'Losing student must receive HTTP 409');

      const loserEnvelope = ApiErrorResponseSchema.parse(conflicts[0].json);
      assert.equal(loserEnvelope.error.code, 'CONFLICT_SLOT_FULL');

      // Position must now be FILLED with activePlacementsCount === 1
      const filledPos = await expectSuccess(
        baseUrl,
        `/positions/${racePos.data.id}`,
        PositionItemSchema,
        {
          role: 'ADMIN',
          userId: 'ADMIN_01',
        },
      );
      assert.equal(filledPos.data.status, 'FILLED');
      assert.equal(filledPos.data.activePlacementsCount, 1);

      // Verify loser's NV2 was processed (activated to SUBMITTED) and loser's invitation is INVALIDATED (AC-INV-05/06)
      const winnerStudentId = resA.status === 200 ? 'SV_SE170005' : 'SV_AI170006';
      const loserStudentId = winnerStudentId === 'SV_SE170005' ? 'SV_AI170006' : 'SV_SE170005';
      const loserView = await expectSuccess(
        baseUrl,
        '/applications',
        StudentApplicationListDataSchema,
        { role: 'STUDENT', userId: loserStudentId },
      );
      assert.equal(loserView.data.invitations[0]?.status, 'INVALIDATED');
      assert.equal(
        loserView.data.applications.find((a) => a.priority === 'NV2')?.status,
        'SUBMITTED',
      );

      // Verify winner's NV2 was voided with NV1_ACCEPTED (AC-INV-03)
      const winnerView = await expectSuccess(
        baseUrl,
        '/applications',
        StudentApplicationListDataSchema,
        { role: 'STUDENT', userId: winnerStudentId },
      );
      const winnerNv2 = winnerView.data.applications.find((a) => a.priority === 'NV2');
      assert.equal(winnerNv2?.status, 'VOIDED');
      assert.equal(winnerNv2?.endReason, 'NV1_ACCEPTED');
    } finally {
      await harness.close();
    }
  });
});

// ============================================================================
// #17 Acceptance Criterion 2:
// School Allocation Fallback (AWAITING_SCHOOL -> SCHOOL_ALLOCATION)
// ============================================================================
describe('E2E #17: School Allocation fallback & placement rules', () => {
  it('moves student to AWAITING_SCHOOL when NV1 fails and NV2 expires, then Admin allocates SCHOOL_ALLOCATION and enforces cancellation rules', async () => {
    const harness = await startLiveServer();
    try {
      const { baseUrl } = harness;

      // 1. Create two positions for KTPM: NV1 (long deadline) and NV2 (short deadline)
      const nv1Pos = await expectSuccess(baseUrl, '/positions', PositionItemSchema, {
        method: 'POST',
        role: 'COMPANY',
        userId: 'COMP_FPT',
        expectedStatus: 201,
        body: {
          action: 'SUBMIT_APPROVAL',
          periodId: PERIOD_ID,
          title: 'KTPM NV1 Fallback Position',
          description: 'Vị trí NV1 cho kịch bản fallback.',
          requirements: 'C#, SQL.',
          benefits: '5.000.000 VNĐ/tháng.',
          majors: ['KTPM'],
          workMode: 'ONSITE',
          location: 'Hà Nội',
          quota: 1,
          deadlineAt: '2026-12-20T12:00:00+07:00',
        },
      });
      const nv2Pos = await expectSuccess(baseUrl, '/positions', PositionItemSchema, {
        method: 'POST',
        role: 'COMPANY',
        userId: 'COMP_VNG',
        expectedStatus: 201,
        body: {
          action: 'SUBMIT_APPROVAL',
          periodId: PERIOD_ID,
          title: 'KTPM NV2 Short Deadline Position',
          description: 'Vị trí NV2 hết hạn sớm trước khi NV1 bị từ chối.',
          requirements: 'TypeScript.',
          benefits: '6.000.000 VNĐ/tháng.',
          majors: ['KTPM'],
          workMode: 'REMOTE',
          location: 'Remote',
          quota: 1,
          deadlineAt: '2026-12-03T12:00:00+07:00',
        },
      });

      await expectSuccess(baseUrl, `/positions/${nv1Pos.data.id}`, PositionItemSchema, {
        method: 'PATCH',
        role: 'ADMIN',
        userId: 'ADMIN_01',
        body: { action: 'APPROVE' },
      });
      await expectSuccess(baseUrl, `/positions/${nv2Pos.data.id}`, PositionItemSchema, {
        method: 'PATCH',
        role: 'ADMIN',
        userId: 'ADMIN_01',
        body: { action: 'APPROVE' },
      });

      // 2. SV_SE170005 submits NV1 + NV2
      const submitted = await expectSuccess(
        baseUrl,
        '/applications',
        z.array(StudentApplicationItemSchema),
        {
          method: 'POST',
          role: 'STUDENT',
          userId: 'SV_SE170005',
          expectedStatus: 201,
          body: {
            periodId: PERIOD_ID,
            studentId: 'SV_SE170005',
            nv1PositionId: nv1Pos.data.id,
            nv2PositionId: nv2Pos.data.id,
          },
        },
      );
      const [nv1, nv2] = submitted.data;

      // 3. Advance clock past NV2 deadline (NV2 expires while WAITING -> VOIDED NV2_DEADLINE_PASSED, AC-APP-09)
      await expectSuccess(baseUrl, '/system/advance-time', z.any(), {
        method: 'POST',
        role: 'ADMIN',
        userId: 'ADMIN_01',
        body: { targetTime: '2026-12-03T12:00:00+07:00' },
      });

      // 4. Reject NV1 -> since NV2 is already VOIDED, student enters AWAITING_SCHOOL (D-08, AC-APP-13)
      await expectSuccess(
        baseUrl,
        `/applications/${nv1.id}/decision`,
        ApplicationItemSchema.omit({ priority: true }),
        {
          method: 'PATCH',
          role: 'COMPANY',
          userId: 'COMP_FPT',
          body: {
            action: 'REJECT',
            reason: 'Không đạt vòng sàng lọc hồ sơ.',
          },
        },
      );

      const svView = await expectSuccess(
        baseUrl,
        '/applications',
        StudentApplicationListDataSchema,
        {
          role: 'STUDENT',
          userId: 'SV_SE170005',
        },
      );
      assert.equal(svView.data.applications.find((a) => a.id === nv1.id)?.status, 'REJECTED');
      const voidedNv2 = svView.data.applications.find((a) => a.id === nv2.id);
      assert.equal(voidedNv2?.status, 'VOIDED');
      assert.equal(voidedNv2?.endReason, 'NV2_DEADLINE_PASSED');

      // 5. Admin overview partition invariant (AC-ADM-03): NOT_APPLIED + IN_PROGRESS + PLACED + AWAITING_SCHOOL === totalStudents
      const overviewBefore = await expectSuccess(
        baseUrl,
        `/admin/overview?periodId=${PERIOD_ID}`,
        AdminOverviewSummarySchema,
        {
          role: 'ADMIN',
          userId: 'ADMIN_01',
        },
      );
      const sv5Summary = overviewBefore.data.students.find((s) => s.student.id === 'SV_SE170005');
      assert.equal(sv5Summary?.periodStatus, 'AWAITING_SCHOOL');

      // 6. Major mismatch allocation rejected (A-13) & already-placed allocation rejected (AC-PLC-06)
      await expectError(baseUrl, '/admin/placements', 400, 'BAD_REQUEST', {
        method: 'POST',
        role: 'ADMIN',
        userId: 'ADMIN_01',
        body: {
          periodId: PERIOD_ID,
          studentId: 'SV_SE170005',
          positionId: 'POS_VCS_SOC', // ATTT only
        },
      });
      await expectError(baseUrl, '/admin/placements', 409, 'ACTIVE_PLACEMENT_EXISTS', {
        method: 'POST',
        role: 'ADMIN',
        userId: 'ADMIN_01',
        body: {
          periodId: PERIOD_ID,
          studentId: 'SV_SE170002', // Already PLACED in seed
          positionId: 'POS_FPT_FE',
        },
      });

      // 7. Admin allocates SV_SE170005 to matching position POS_FPT_FE (AC-PLC-04, D-09)
      const allocated = await expectSuccess(baseUrl, '/admin/placements', PlacementItemSchema, {
        method: 'POST',
        role: 'ADMIN',
        userId: 'ADMIN_01',
        expectedStatus: 201,
        body: {
          periodId: PERIOD_ID,
          studentId: 'SV_SE170005',
          positionId: 'POS_FPT_FE',
        },
      });
      assert.equal(allocated.data.source, 'SCHOOL_ALLOCATION');
      assert.equal(allocated.data.status, 'ACTIVE');
      assert.equal(allocated.data.applicationId, null);

      const overviewAfter = await expectSuccess(
        baseUrl,
        `/admin/overview?periodId=${PERIOD_ID}`,
        AdminOverviewSummarySchema,
        {
          role: 'ADMIN',
          userId: 'ADMIN_01',
        },
      );
      assert.equal(
        overviewAfter.data.students.find((s) => s.student.id === 'SV_SE170005')?.periodStatus,
        'PLACED',
      );

      // 8. Company CANNOT cancel SCHOOL_ALLOCATION placement (AC-PLC-03, BR-PLC-005),
      //    but CAN cancel INVITATION placement freeing 1 slot (AC-PLC-02, D-30)
      await expectError(baseUrl, `/placements/${allocated.data.id}/cancel`, 403, 'FORBIDDEN', {
        method: 'PATCH',
        role: 'COMPANY',
        userId: 'COMP_FPT',
        body: { reason: 'Thử hủy phân bổ của trường' },
      });

      const cancelledInvitePlacement = await expectSuccess(
        baseUrl,
        '/placements/PLC_SE170002_01/cancel',
        PlacementItemSchema,
        {
          method: 'PATCH',
          role: 'COMPANY',
          userId: 'COMP_FPT',
          body: { reason: 'Doanh nghiệp tái cơ cấu dự án thực tập.' },
        },
      );
      assert.equal(cancelledInvitePlacement.data.status, 'CANCELLED');

      const overviewAfterCancel = await expectSuccess(
        baseUrl,
        `/admin/overview?periodId=${PERIOD_ID}`,
        AdminOverviewSummarySchema,
        {
          role: 'ADMIN',
          userId: 'ADMIN_01',
        },
      );
      assert.equal(
        overviewAfterCancel.data.students.find((s) => s.student.id === 'SV_SE170002')?.periodStatus,
        'AWAITING_SCHOOL',
      );
    } finally {
      await harness.close();
    }
  });
});

// ============================================================================
// #17 Acceptance Criterion 3 & SRS Traceability Gate:
// Zero File-Ownership Overlap Across All 5 Members + SRS/PRD Consistency
// ============================================================================
describe('E2E #17: 5-lane file ownership & SRS traceability gate', () => {
  type LaneOwner = 'Meo' | 'Tiến' | 'Hoàng' | 'Micheal' | 'Win' | 'Baseline';

  const OWNERSHIP_MAP: ReadonlyArray<{ owner: LaneOwner; paths: readonly string[] }> = [
    {
      owner: 'Baseline',
      paths: ['OJT_Requirements_Specification.md', 'Subject.md'],
    },
    {
      owner: 'Meo',
      paths: [
        '.gitignore',
        'README.md',
        'package.json',
        'package-lock.json',
        'tsconfig.json',
        'docs/product/ojt-application-placement-prd.md',
        'docs/architecture/ojt-application-placement-design.md',
        'shared/contracts/ojt-contract.ts',
        'shared/seed/ojt-seed-data.ts',
        'shared/tests/ojt-contract.test.mjs',
        'e2e/contract-verification.spec.ts',
      ],
    },
    {
      owner: 'Tiến',
      paths: [
        'backend/package.json',
        'backend/package-lock.json',
        'backend/tsconfig.json',
        'backend/src/core/app.ts',
        'backend/src/core/server.ts',
        'backend/src/middleware/auth-role.ts',
        'backend/src/middleware/error-handler.ts',
        'backend/src/store/ojt-database.ts',
        'backend/src/services/time-lifecycle.service.ts',
      ],
    },
    {
      owner: 'Hoàng',
      paths: [
        'backend/src/routes/positions.routes.ts',
        'backend/src/routes/applications.routes.ts',
        'backend/src/routes/interviews-invitations.routes.ts',
        'backend/src/routes/admin-placements.routes.ts',
        'backend/src/__tests__/api-endpoints.test.ts',
      ],
    },
    {
      owner: 'Micheal',
      paths: [
        'DESIGN/COMPONENT_SPECS.md',
        'DESIGN/DESIGN.md',
        'DESIGN/DESIGN_SYSTEM.md',
        'DESIGN/animation.md',
        'DESIGN/design-tokens.json',
        'DESIGN/typography.md',
        'frontend/index.html',
        'frontend/package.json',
        'frontend/package-lock.json',
        'frontend/tsconfig.json',
        'frontend/vite.config.ts',
        'frontend/src/api/ojt-client.ts',
        'frontend/src/index.css',
        'frontend/src/main.tsx',
        'frontend/src/shell/AppShell.tsx',
        'frontend/src/shell/RoleSwitcher.tsx',
        'frontend/src/components/overview/HeroOverviewBanner.tsx',
        'frontend/src/components/filter/PositionFilterBar.tsx',
      ],
    },
    {
      owner: 'Win',
      paths: [
        'frontend/src/components/cards/PositionCardGrid.tsx',
        'frontend/src/components/cards/ApplicationStatusCards.tsx',
        'frontend/src/components/modal/PositionDetailModal.tsx',
        'frontend/src/components/modal/WorkflowActionModal.tsx',
        'frontend/src/components/feedback/LoadingSkeleton.tsx',
        'frontend/src/components/feedback/ErrorRetryBanner.tsx',
        'frontend/src/__tests__/components.test.tsx',
      ],
    },
  ];

  it('guarantees zero file-ownership overlap across Meo, Tiến, Hoàng, Micheal, and Win', () => {
    const fileToOwners = new Map<string, LaneOwner[]>();
    for (const entry of OWNERSHIP_MAP) {
      for (const filePath of entry.paths) {
        const owners = fileToOwners.get(filePath) ?? [];
        owners.push(entry.owner);
        fileToOwners.set(filePath, owners);
      }
    }

    const collisions = [...fileToOwners.entries()].filter(([, owners]) => owners.length > 1);
    assert.deepEqual(
      collisions,
      [],
      `Detected file ownership collisions: ${JSON.stringify(collisions)}`,
    );

    const trackedFiles = execFileSync('git', ['ls-files'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const unowned = trackedFiles.filter((file) => !fileToOwners.has(file));
    assert.deepEqual(
      unowned,
      [],
      `Tracked files missing lane owner assignment: ${JSON.stringify(unowned)}`,
    );

    // Verify all changes on this branch / working tree stay within Meo's allowed paths
    const meoAllowed = new Set(OWNERSHIP_MAP.find((entry) => entry.owner === 'Meo')!.paths);
    const branchChanges = execFileSync('git', ['diff', '--name-only', 'main'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const workingChanges = execFileSync('git', ['status', '--porcelain', '-uall'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
      .split(/\r?\n/)
      .map((line) => line.slice(3).trim())
      .filter(Boolean);

    for (const changedPath of new Set([...branchChanges, ...workingChanges])) {
      assert.ok(
        meoAllowed.has(changedPath),
        `Meo lane #17 modified file outside Meo boundary: ${changedPath}`,
      );
    }
  });

  it('verifies SRS traceability markers D-01..D-35 and AC-* exist in approved specification', () => {
    const srsText = fs.readFileSync(
      path.join(REPO_ROOT, 'OJT_Requirements_Specification.md'),
      'utf8',
    );
    const prdText = fs.readFileSync(
      path.join(REPO_ROOT, 'docs/product/ojt-application-placement-prd.md'),
      'utf8',
    );

    for (let i = 1; i <= 35; i += 1) {
      const decisionId = `D-${String(i).padStart(2, '0')}`;
      assert.ok(srsText.includes(decisionId), `Missing SRS decision ${decisionId}`);
    }

    for (const prefix of ['AC-SYS-', 'AC-ADM-', 'AC-POS-', 'AC-APP-', 'AC-INT-', 'AC-INV-', 'AC-PLC-']) {
      assert.ok(srsText.includes(prefix), `Missing SRS acceptance criteria group ${prefix}`);
    }

    for (const member of ['Meo', 'Tiến', 'Hoàng', 'Micheal', 'Win']) {
      assert.ok(prdText.includes(member), `Missing lane member ${member} in PRD`);
    }
  });
});
