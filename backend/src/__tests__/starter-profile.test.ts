import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { OjtDatasetSchema } from '../../../shared/contracts/ojt-contract.ts';
import { createStarterDataset, STARTER_ACCOUNTS, STARTER_PASSWORD } from '../../../shared/seed/ojt-starter-data.ts';
import { createApp } from '../core/app.ts';
import { createAdminOpsRouter } from '../routes/admin-ops.routes.ts';
import { createPositionsRouter } from '../routes/positions.routes.ts';
import { AccountStore } from '../store/account-store.ts';
import { OjtDatabase } from '../store/ojt-database.ts';

describe('starter profile (empty system, 11 accounts)', () => {
  it('has 1 admin, 5 companies incl. the FAcademy fallback, 5 students and no activity', () => {
    const data = createStarterDataset();
    expect(OjtDatasetSchema.safeParse(data).success).toBe(true);
    expect(data.companies).toHaveLength(5);
    expect(data.companies.filter((c) => c.isSchoolFallback)).toHaveLength(1);
    expect(data.students).toHaveLength(5);
    for (const key of ['periods', 'positions', 'applications', 'interviews', 'invitations', 'placements', 'notifications'] as const) {
      expect(data[key]).toEqual([]);
    }
    const roles = STARTER_ACCOUNTS.map((a) => a.role);
    expect(roles.filter((r) => r === 'ADMIN')).toHaveLength(1);
    expect(roles.filter((r) => r === 'COMPANY')).toHaveLength(5);
    expect(roles.filter((r) => r === 'STUDENT')).toHaveLength(5);
  });

  it('every account logs in with the shared password and the admin can open the first period', async () => {
    const store = new OjtDatabase(createStarterDataset());
    const app = createApp({
      store,
      accounts: AccountStore.fromSeed(STARTER_ACCOUNTS),
      routers: [createPositionsRouter(store), createAdminOpsRouter(store)],
    });

    for (const account of STARTER_ACCOUNTS) {
      const res = await request(app).post('/api/auth/login').send({ email: account.email, password: STARTER_PASSWORD });
      expect(res.status, account.email).toBe(200);
      expect(res.body.data.user.mustChangePassword).toBeUndefined();
    }

    const admin = (await request(app).post('/api/auth/login').send({ email: 'admin@fpt.edu.vn', password: STARTER_PASSWORD })).body.data.token;
    expect((await request(app).get('/api/periods').set('Authorization', `Bearer ${admin}`)).body.data).toEqual([]);
    const created = await request(app)
      .post('/api/periods')
      .set('Authorization', `Bearer ${admin}`)
      .send({ name: 'Đợt OJT đầu tiên', startAt: '2026-12-01T00:00:00+07:00', endAt: '2027-02-28T23:59:59+07:00', activate: true });
    expect(created.status).toBe(201);
    expect(created.body.data.isActive).toBe(true);
  });
});
