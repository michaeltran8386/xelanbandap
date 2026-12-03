import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { OjtSeedDataset } from '../../../shared/contracts/ojt-contract.ts';
import { createFreshSeedClone, OJT_SEED_NOW } from '../../../shared/seed/ojt-seed-data.ts';
import { createApp } from '../core/app.ts';
import { createAdminOpsRouter } from '../routes/admin-ops.routes.ts';
import { createAdminPlacementsRouter } from '../routes/admin-placements.routes.ts';
import { createApplicationsRouter } from '../routes/applications.routes.ts';
import { OjtDatabase } from '../store/ojt-database.ts';

// Seed: period PER_2026_W49 (15/11 – 31/12/2026), now 01/12/2026.
// SV_AI170004 (AI) is AWAITING_SCHOOL after NV1 POS_VNG_AI rejected and NV2 POS_VNG_ML_EXP voided.
// SV_SE170005 (KTPM) and SV_AI170006 (AI) are NOT_APPLIED. COMP_FA / POS_FA_OJT is the school fallback.
const PERIOD = 'PER_2026_W49';
const AFTER_PERIOD = '2027-01-02T09:00:00+07:00';

let store: OjtDatabase;
let app: Express;

function setup(seed?: OjtSeedDataset): void {
  store = new OjtDatabase(seed);
  store.setNow(new Date(OJT_SEED_NOW));
  app = createApp({
    store,
    routers: [
      createApplicationsRouter(store),
      createAdminPlacementsRouter(store),
      createAdminOpsRouter(store),
    ],
  });
}

function as(role: 'STUDENT' | 'COMPANY' | 'ADMIN', userId: string) {
  const h = (req: request.Test) => req.set('x-user-role', role).set('x-user-id', userId);
  return {
    get: (url: string) => h(request(app).get(url)),
    post: (url: string, body?: object) => h(request(app).post(url)).send(body ?? {}),
    patch: (url: string, body?: object) => h(request(app).patch(url)).send(body ?? {}),
  };
}
const admin = () => as('ADMIN', 'ADMIN_01');
const student = (id: string) => as('STUDENT', id);

beforeEach(() => setup());

describe('period management', () => {
  it('rejects a period whose window overlaps another one', async () => {
    const res = await admin().post('/api/periods', {
      name: 'Đợt chồng khung',
      startAt: '2026-12-20T00:00:00+07:00',
      endAt: '2027-02-28T23:59:59+07:00',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT_PERIOD_OVERLAP');
    expect(res.body.error.details).toMatchObject({ periodId: PERIOD });
  });

  it('allows touching edges, activates exactly one period and notifies students', async () => {
    const res = await admin().post('/api/periods', {
      name: 'Đợt OJT Summer 2027',
      startAt: '2026-12-31T23:59:59+07:00',
      endAt: '2027-03-31T23:59:59+07:00',
      activate: true,
    });
    expect(res.status).toBe(201);
    const periods = (await admin().get('/api/periods')).body.data as Array<{ id: string; isActive: boolean }>;
    expect(periods.filter((p) => p.isActive).map((p) => p.id)).toEqual([res.body.data.id]);
    const notes = (await student('SV_SE170005').get('/api/notifications')).body.data;
    expect(notes.some((n: { entityId: string }) => n.entityId === res.body.data.id)).toBe(true);
  });

  it('validates dates on update and is admin-only', async () => {
    const bad = await admin().patch(`/api/periods/${PERIOD}`, { endAt: '2026-11-01T00:00:00+07:00' });
    expect(bad.status).toBe(400);
    const ok = await admin().patch(`/api/periods/${PERIOD}`, { endAt: '2027-01-10T23:59:59+07:00' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.endAt).toBe('2027-01-10T23:59:59+07:00');
    expect((await student('SV_SE170005').post('/api/periods', {})).status).toBe(403);
  });
});

describe('automatic allocation', () => {
  it('suggests same major first and keeps NOT_APPLIED students until the period ends', async () => {
    const res = await admin().get(`/api/admin/allocation-preview?periodId=${PERIOD}`);
    expect(res.status).toBe(200);
    expect(res.body.data.periodEnded).toBe(false);
    expect(res.body.data.notAppliedWaitingCount).toBe(2);
    expect(res.body.data.fallbackCompanyId).toBe('COMP_FA');
    expect(res.body.data.suggestions).toEqual([
      expect.objectContaining({ studentId: 'SV_AI170004', tier: 'SAME_MAJOR', positionId: 'POS_VNG_AI' }),
    ]);

    store.setNow(new Date(AFTER_PERIOD));
    const after = (await admin().get(`/api/admin/allocation-preview?periodId=${PERIOD}`)).body.data;
    expect(after.periodEnded).toBe(true);
    const ids = after.suggestions.map((s: { studentId: string }) => s.studentId);
    // The preview sweeps expired offers first: SV_IA170003's pending invitation lapsed with the period.
    // AWAITING_SCHOOL students come first, NOT_APPLIED follow; each group ordered by GPA.
    expect([...ids.slice(0, 2)].sort()).toEqual(['SV_AI170004', 'SV_IA170003']);
    expect([...ids.slice(2)].sort()).toEqual(['SV_AI170006', 'SV_SE170005']);
  });

  it('falls back cross-major, then to FAcademy when no regular slot is left', async () => {
    const seed = createFreshSeedClone();
    for (const p of seed.positions) {
      if (p.id === 'POS_VCS_SOC') continue;
      if (p.companyId !== 'COMP_FA' && p.quota !== undefined) p.activePlacementsCount = p.quota;
    }
    seed.positions.find((p) => p.id === 'POS_VCS_SOC')!.quota = 2;
    setup(seed);
    store.setNow(new Date(AFTER_PERIOD));

    const preview = (await admin().get(`/api/admin/allocation-preview?periodId=${PERIOD}`)).body.data;
    const tiers = Object.fromEntries(
      preview.suggestions.map((s: { studentId: string; tier: string }) => [s.studentId, s.tier]),
    );
    expect(tiers).toEqual({
      SV_IA170003: 'SAME_MAJOR',
      SV_AI170004: 'CROSS_MAJOR',
      SV_SE170005: 'SCHOOL_FALLBACK',
      SV_AI170006: 'SCHOOL_FALLBACK',
    });

    const items = preview.suggestions.map((s: { studentId: string; positionId: string }) => ({
      studentId: s.studentId,
      positionId: s.positionId,
    }));
    const bulk = await admin().post('/api/admin/placements/bulk', { periodId: PERIOD, items });
    expect(bulk.status).toBe(200);
    expect(bulk.body.data.failures).toEqual([]);
    expect(bulk.body.data.placements).toHaveLength(4);

    const overview = (await admin().get(`/api/admin/overview?periodId=${PERIOD}`)).body.data;
    expect(overview.counts.AWAITING_SCHOOL).toBe(0);
    expect(overview.counts.NOT_APPLIED).toBe(0);
  });

  it('reports per-student failures without blocking the rest', async () => {
    const res = await admin().post('/api/admin/placements/bulk', {
      periodId: PERIOD,
      items: [
        { studentId: 'SV_SE170002', positionId: 'POS_FA_OJT' },
        { studentId: 'SV_AI170004', positionId: 'POS_FA_OJT' },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body.data.placements.map((p: { studentId: string }) => p.studentId)).toEqual(['SV_AI170004']);
    expect(res.body.data.failures).toEqual([
      expect.objectContaining({ studentId: 'SV_SE170002' }),
    ]);
  });
});

describe('broadcast notifications', () => {
  it('sends to a status group and only those students receive it', async () => {
    const res = await admin().post('/api/admin/notifications/broadcast', {
      periodId: PERIOD,
      audience: 'NOT_APPLIED',
      title: 'Nhắc nộp nguyện vọng',
      message: 'Bạn chưa nộp NV1. Hãy nộp trước hạn của đợt.',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.recipientCount).toBe(2);
    const titles = async (id: string) =>
      ((await student(id).get('/api/notifications')).body.data as Array<{ title: string }>).map((n) => n.title);
    expect(await titles('SV_SE170005')).toContain('Nhắc nộp nguyện vọng');
    expect(await titles('SV_SE170001')).not.toContain('Nhắc nộp nguyện vọng');
  });

  it('requires students for a manual selection and rejects non-admins', async () => {
    const body = { periodId: PERIOD, audience: 'SELECTED_STUDENTS', title: 'Thông báo', message: 'Nội dung đủ dài để gửi.' };
    expect((await admin().post('/api/admin/notifications/broadcast', body)).status).toBe(400);
    expect((await student('SV_SE170005').post('/api/admin/notifications/broadcast', body)).status).toBe(403);
  });
});

describe('student import', () => {
  const rows = [
    { studentCode: 'se180111', fullName: 'Phạm Thu Trang', major: 'KTPM', email: 'trangpt@fpt.edu.vn', phone: '0912 345 678', gpa: '3,2' },
    { studentCode: 'SE170001', fullName: 'Nguyễn Minh Khôi', major: 'KTPM', email: 'khoinmse170001@fpt.edu.vn', phone: '0901234001', gpa: '3.45' },
    { studentCode: 'XX1', fullName: '', major: 'IT', email: 'bad', phone: '12', gpa: '5' },
  ];

  it('previews without writing, then imports valid rows with an academic CV', async () => {
    const dry = await admin().post('/api/admin/students/import', { rows, dryRun: true });
    expect(dry.status).toBe(200);
    expect(dry.body.data).toMatchObject({ validCount: 1, existingCount: 1, errorCount: 1, createdCount: 0 });
    expect(dry.body.data.rows[2].message).toContain('MSSV');

    const before = (await admin().get(`/api/admin/overview?periodId=${PERIOD}`)).body.data.totalStudents;
    const real = await admin().post('/api/admin/students/import', { rows, dryRun: false });
    expect(real.status).toBe(201);
    expect(real.body.data.createdCount).toBe(1);
    const overview = (await admin().get(`/api/admin/overview?periodId=${PERIOD}`)).body.data;
    expect(overview.totalStudents).toBe(before + 1);
    const imported = overview.students.find((s: { student: { id: string } }) => s.student.id === 'SV_SE180111');
    expect(imported.student).toMatchObject({ gpa: 3.2, phone: '0912345678', cvFileName: 'CV_HocVu_SE180111.pdf' });
    expect(imported.periodStatus).toBe('NOT_APPLIED');
  });
});

describe('resubmission after both NV fail', () => {
  it('blocks reusing a position but accepts new choices while the period is open', async () => {
    const seed = createFreshSeedClone();
    seed.positions.find((p) => p.id === 'POS_FPT_FE')!.majors = ['KTPM', 'AI'];
    setup(seed);

    const reuse = await student('SV_AI170004').post('/api/applications', {
      periodId: PERIOD, studentId: 'SV_AI170004', nv1PositionId: 'POS_VNG_AI',
    });
    expect(reuse.status).toBe(400);

    const ok = await student('SV_AI170004').post('/api/applications', {
      periodId: PERIOD, studentId: 'SV_AI170004', nv1PositionId: 'POS_FPT_FE',
    });
    expect(ok.status).toBe(201);
    const overview = (await admin().get(`/api/admin/overview?periodId=${PERIOD}`)).body.data;
    expect(overview.students.find((s: { student: { id: string } }) => s.student.id === 'SV_AI170004').periodStatus)
      .toBe('IN_PROGRESS');
  });

  it('still blocks a student whose applications are active', async () => {
    const res = await student('SV_SE170001').post('/api/applications', {
      periodId: PERIOD, studentId: 'SV_SE170001', nv1PositionId: 'POS_VCS_SOC',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT_DUPLICATE_SUBMISSION');
  });
});
