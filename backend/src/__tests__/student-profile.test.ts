import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createFreshSeedClone, OJT_SEED_NOW } from '../../../shared/seed/ojt-seed-data.ts';
import { createApp } from '../core/app.ts';
import { createAdminOpsRouter } from '../routes/admin-ops.routes.ts';
import { createAdminPlacementsRouter } from '../routes/admin-placements.routes.ts';
import { createApplicationsRouter } from '../routes/applications.routes.ts';
import { OjtDatabase } from '../store/ojt-database.ts';

const PERIOD = 'PER_2026_W49';
let store: OjtDatabase;
let app: Express;

beforeEach(() => {
  store = new OjtDatabase(createFreshSeedClone());
  store.setNow(new Date(OJT_SEED_NOW));
  app = createApp({
    store,
    routers: [createApplicationsRouter(store), createAdminPlacementsRouter(store), createAdminOpsRouter(store)],
  });
});

const patch = (id: string, body: object, role = 'STUDENT') =>
  request(app).patch('/api/students/me').set('x-user-role', role).set('x-user-id', id).send(body);

describe('student edits phone, skills and optional GPA', () => {
  it('saves a normalised phone, de-duplicated skills and a rounded GPA', async () => {
    const res = await patch('SV_SE170005', {
      phone: '0912 345.678',
      skills: [' React ', 'react', 'Node.js', '  SQL  Server '],
      gpa: 3.456,
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ phone: '0912345678', skills: ['React', 'Node.js', 'SQL Server'], gpa: 3.46 });
    expect(store.findStudentById('SV_SE170005')?.phone).toBe('0912345678');
  });

  it('lets the student clear the GPA, and leaves other fields untouched when omitted', async () => {
    const res = await patch('SV_SE170005', { gpa: null });
    expect(res.status).toBe(200);
    expect(res.body.data.gpa).toBeUndefined();
    expect(res.body.data.phone).toBe(store.findStudentById('SV_SE170005')!.phone);

    // The rest of the system copes with a missing GPA.
    const overview = await request(app).get(`/api/admin/overview?periodId=${PERIOD}`).set('x-user-role', 'ADMIN').set('x-user-id', 'ADMIN_01');
    expect(overview.status).toBe(200);
    store.setNow(new Date('2027-01-02T09:00:00+07:00'));
    const preview = await request(app).get(`/api/admin/allocation-preview?periodId=${PERIOD}`).set('x-user-role', 'ADMIN').set('x-user-id', 'ADMIN_01');
    expect(preview.status).toBe(200);
    const row = preview.body.data.suggestions.find((s: { studentId: string }) => s.studentId === 'SV_SE170005');
    expect(row).toBeDefined();
    expect(row.gpa).toBeUndefined();
  });

  it('applies without a GPA and the snapshot simply has none', async () => {
    await patch('SV_SE170005', { gpa: null });
    const res = await request(app)
      .post('/api/applications')
      .set('x-user-role', 'STUDENT')
      .set('x-user-id', 'SV_SE170005')
      .send({ periodId: PERIOD, studentId: 'SV_SE170005', nv1PositionId: 'POS_FPT_FE' });
    expect(res.status).toBe(201);
    expect(res.body.data[0].snapshot.gpa).toBeUndefined();
  });

  it('rejects bad input and other roles', async () => {
    expect((await patch('SV_SE170005', { phone: '12ab' })).status).toBe(400);
    expect((await patch('SV_SE170005', { gpa: 4.5 })).status).toBe(400);
    expect((await patch('SV_SE170005', { skills: [''] })).status).toBe(400);
    expect((await patch('SV_SE170005', { skills: Array.from({ length: 21 }, (_, i) => `k${i}`) })).status).toBe(400);
    expect((await patch('SV_SE170005', { fullName: 'Đổi tên' })).status).toBe(400);
    expect((await patch('COMP_FPT', { phone: '0912345678' }, 'COMPANY')).status).toBe(403);
  });

  it('imports students with a blank GPA', async () => {
    const res = await request(app)
      .post('/api/admin/students/import')
      .set('x-user-role', 'ADMIN')
      .set('x-user-id', 'ADMIN_01')
      .send({
        dryRun: false,
        rows: [{ studentCode: 'SE180777', fullName: 'Không Có GPA', major: 'KTPM', email: 'nogpa@fpt.edu.vn', phone: '0912345670', gpa: '' }],
      });
    expect(res.status).toBe(201);
    expect(res.body.data.createdCount).toBe(1);
    expect(store.findStudentById('SV_SE180777')?.gpa).toBeUndefined();
  });
});
