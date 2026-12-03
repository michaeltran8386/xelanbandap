import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFreshSeedClone, OJT_SEED_NOW } from '../../../shared/seed/ojt-seed-data.ts';
import { DEFAULT_DEMO_PASSWORD, SEED_AUTH_ACCOUNTS } from '../../../shared/seed/ojt-auth-accounts.ts';
import { createApp } from '../core/app.ts';
import { clearAllAuthSessions } from '../middleware/auth-role.ts';
import { createPositionsRouter } from '../routes/positions.routes.ts';
import { AccountStore, type AccountPersistence, type AccountRecord } from '../store/account-store.ts';
import { OjtDatabase } from '../store/ojt-database.ts';
import { verifyPassword } from '../store/passwords.ts';

let app: Express;
let accounts: AccountStore;
let store: OjtDatabase;

function build(accountStore: AccountStore): void {
  accounts = accountStore;
  store = new OjtDatabase(createFreshSeedClone());
  store.setNow(new Date(OJT_SEED_NOW));
  app = createApp({ store, accounts, routers: [createPositionsRouter(store)] });
}

beforeEach(() => {
  clearAllAuthSessions();
  build(AccountStore.fromSeed(SEED_AUTH_ACCOUNTS));
});
afterEach(() => clearAllAuthSessions());

const login = (email: string, password: string) =>
  request(app).post('/api/auth/login').send({ email, password });
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function adminToken(): Promise<string> {
  const res = await login('admin@fpt.edu.vn', DEFAULT_DEMO_PASSWORD);
  expect(res.status).toBe(200);
  return res.body.data.token;
}

describe('password storage', () => {
  it('stores scrypt hashes, never the password, and never exposes them', async () => {
    const record = accounts.findByEmail('admin@fpt.edu.vn')!;
    expect(record.passwordHash).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(record.passwordHash).not.toContain(DEFAULT_DEMO_PASSWORD);
    expect(await verifyPassword(DEFAULT_DEMO_PASSWORD, record.passwordHash!)).toBe(true);

    const list = await request(app).get('/api/admin/accounts').set(bearer(await adminToken()));
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).not.toMatch(/scrypt|passwordHash/);
    expect(list.body.data[0]).toHaveProperty('hasPassword');
  });

  it('blocks an email after 5 wrong passwords with 429', async () => {
    for (let i = 0; i < 5; i += 1) {
      expect((await login('admin@fpt.edu.vn', 'wrong-pass-1')).status).toBe(401);
    }
    const blocked = await login('admin@fpt.edu.vn', DEFAULT_DEMO_PASSWORD);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});

describe('admin-issued accounts and temporary passwords', () => {
  it('creates a company login whose temporary password must be changed before using the app', async () => {
    const admin = await adminToken();
    const created = await request(app)
      .post('/api/admin/accounts')
      .set(bearer(admin))
      .send({ role: 'COMPANY', email: 'hr2@fpt.com', displayName: 'HR FPT 2', linkedId: 'COMP_FPT' });
    expect(created.status).toBe(201);
    const temp = created.body.data.temporaryPassword as string;
    expect(created.body.data.account).toMatchObject({ userId: 'COMP_FPT', mustChangePassword: true, hasPassword: true });

    const first = await login('hr2@fpt.com', temp);
    expect(first.body.data.user.mustChangePassword).toBe(true);
    const tempToken = first.body.data.token as string;
    expect((await request(app).get('/api/positions').set(bearer(tempToken))).status).toBe(403);

    const weak = await request(app)
      .post('/api/auth/change-password')
      .set(bearer(tempToken))
      .send({ currentPassword: temp, newPassword: 'short' });
    expect(weak.status).toBe(400);

    const changed = await request(app)
      .post('/api/auth/change-password')
      .set(bearer(tempToken))
      .send({ currentPassword: temp, newPassword: 'HrFpt2027secure' });
    expect(changed.status).toBe(200);
    expect(changed.body.data.user.mustChangePassword).toBeUndefined();
    const fresh = changed.body.data.token as string;

    expect((await request(app).get('/api/positions').set(bearer(tempToken))).status).toBe(401);
    expect((await request(app).get('/api/positions').set(bearer(fresh))).status).toBe(200);
    expect((await login('hr2@fpt.com', temp)).status).toBe(401);
    expect((await login('hr2@fpt.com', 'HrFpt2027secure')).status).toBe(200);
  });

  it('rejects duplicate emails and unknown companies', async () => {
    const admin = await adminToken();
    const dup = await request(app)
      .post('/api/admin/accounts')
      .set(bearer(admin))
      .send({ role: 'ADMIN', email: 'admin@fpt.edu.vn', displayName: 'Trùng' });
    expect(dup.status).toBe(409);
    const missing = await request(app)
      .post('/api/admin/accounts')
      .set(bearer(admin))
      .send({ role: 'COMPANY', email: 'x@y.vn', displayName: 'Không có', linkedId: 'COMP_NOPE' });
    expect(missing.status).toBe(404);
  });

  it('reset-password and lock sign the account out everywhere', async () => {
    const admin = await adminToken();
    const hr = (await login('ojt-hr@fpt.com', DEFAULT_DEMO_PASSWORD)).body.data.token as string;
    const id = accounts.findByEmail('ojt-hr@fpt.com')!.id;

    const reset = await request(app).post(`/api/admin/accounts/${id}/reset-password`).set(bearer(admin));
    expect(reset.status).toBe(200);
    expect((await request(app).get('/api/positions').set(bearer(hr))).status).toBe(401);
    expect((await login('ojt-hr@fpt.com', DEFAULT_DEMO_PASSWORD)).status).toBe(401);

    const hr2 = (await login('ojt-hr@fpt.com', reset.body.data.temporaryPassword)).body.data.token as string;
    const lock = await request(app).patch(`/api/admin/accounts/${id}`).set(bearer(admin)).send({ isLocked: true });
    expect(lock.status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(bearer(hr2))).status).toBe(401);
    expect((await login('ojt-hr@fpt.com', reset.body.data.temporaryPassword)).status).toBe(403);
  });

  it('refuses to lock yourself or the last active admin', async () => {
    const admin = await adminToken();
    const self = accounts.findByEmail('admin@fpt.edu.vn')!.id;
    const res = await request(app).patch(`/api/admin/accounts/${self}`).set(bearer(admin)).send({ isLocked: true });
    expect(res.status).toBe(400);
  });

  it('is admin-only', async () => {
    const student = (await login('khoinmse170001@fpt.edu.vn', DEFAULT_DEMO_PASSWORD)).body.data.token;
    expect((await request(app).get('/api/admin/accounts').set(bearer(student))).status).toBe(403);
  });
});

describe('first start on an empty database', () => {
  class MemoryAccounts implements AccountPersistence {
    rows = new Map<string, AccountRecord>();
    async loadAccounts() {
      return [...this.rows.values()].map((r) => structuredClone(r));
    }
    async saveAccount(a: AccountRecord) {
      this.rows.set(a.id, structuredClone(a));
    }
  }

  it('creates an admin with a one-time password and password-less company accounts', async () => {
    const db = new MemoryAccounts();
    const fresh = new AccountStore();
    await fresh.attachPersistence(db);
    const result = await fresh.bootstrap({
      adminEmail: 'phongojt@fpt.edu.vn',
      companies: createFreshSeedClone().companies,
    });
    expect(result.generatedAdminPassword).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(result.createdCompanies).toBe(createFreshSeedClone().companies.length);
    build(fresh);

    const adminLogin = await login('phongojt@fpt.edu.vn', result.generatedAdminPassword!);
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.data.user.mustChangePassword).toBe(true);
    // Demo password does not work on real accounts; companies cannot log in until issued one.
    expect((await login('admin@fpt.edu.vn', DEFAULT_DEMO_PASSWORD)).status).toBe(401);
    expect((await login('ojt-hr@fpt.com', DEFAULT_DEMO_PASSWORD)).status).toBe(401);

    // A second start keeps what was stored and does not invent another admin.
    const again = new AccountStore();
    await again.attachPersistence(db);
    const second = await again.bootstrap({ adminEmail: 'phongojt@fpt.edu.vn', companies: createFreshSeedClone().companies });
    expect(second).toEqual({ generatedAdminPassword: null, createdCompanies: 0 });
  });

  it('uses ADMIN_PASSWORD when provided, without forcing a change', async () => {
    const fresh = new AccountStore();
    await fresh.attachPersistence(new MemoryAccounts());
    const result = await fresh.bootstrap({ adminEmail: 'admin@fpt.edu.vn', adminPassword: 'SchoolAdmin2027', companies: [] });
    expect(result.generatedAdminPassword).toBeNull();
    build(fresh);
    const res = await login('admin@fpt.edu.vn', 'SchoolAdmin2027');
    expect(res.status).toBe(200);
    expect(res.body.data.user.mustChangePassword).toBeUndefined();
  });
});
