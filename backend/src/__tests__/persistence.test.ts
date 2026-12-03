import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { OjtSeedDataset } from '../../../shared/contracts/ojt-contract.ts';
import { OJT_SEED_NOW } from '../../../shared/seed/ojt-seed-data.ts';
import { OjtDatabase } from '../store/ojt-database.ts';
import {
  DATASET_COLLECTIONS,
  type DatasetChanges,
  type StoreMeta,
  type StorePersistence,
} from '../store/persistence.ts';
import { AccountStore } from '../store/account-store.ts';
import { PgPersistence } from '../store/pg-persistence.ts';

const PERIOD = 'PER_2026_W49';

/** In-memory stand-in for PostgreSQL that records every save. */
class FakePersistence implements StorePersistence {
  public tables = new Map<string, Map<string, unknown>>();
  public meta: StoreMeta | null = null;
  public saves: DatasetChanges[] = [];
  public failNext = false;

  async load() {
    const total = [...this.tables.values()].reduce((n, t) => n + t.size, 0);
    if (total === 0) return null;
    const dataset = Object.fromEntries(
      DATASET_COLLECTIONS.map((c) => [c, [...(this.tables.get(c)?.values() ?? [])]]),
    ) as unknown as OjtSeedDataset;
    return { dataset: structuredClone(dataset), meta: this.meta };
  }

  async save(changes: DatasetChanges, meta: StoreMeta | null) {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('connection lost');
    }
    this.saves.push(structuredClone(changes));
    for (const [c, change] of Object.entries(changes)) {
      const table = this.tables.get(c) ?? new Map();
      for (const item of change!.upserts) table.set(item.id, structuredClone(item));
      for (const id of change!.deletedIds) table.delete(id);
      this.tables.set(c, table);
    }
    if (meta) this.meta = structuredClone(meta);
  }
}

const broadcast = {
  periodId: PERIOD,
  audience: 'NOT_APPLIED' as const,
  title: 'Nhắc nộp nguyện vọng',
  message: 'Bạn chưa nộp NV1, hãy nộp trước hạn đợt.',
};

describe('write-through persistence', () => {
  it('seeds an empty database, then saves only the rows a transaction changed', async () => {
    const fake = new FakePersistence();
    const store = new OjtDatabase();
    store.setNow(new Date(OJT_SEED_NOW));

    expect(await store.attachPersistence(fake)).toBe('seeded');
    expect(fake.tables.get('students')?.size).toBe(store.getSnapshot().students.length);

    await store.broadcastNotification(broadcast);
    const last = fake.saves.at(-1)!;
    expect(Object.keys(last)).toEqual(['notifications']);
    expect(last.notifications!.upserts).toHaveLength(2);
    expect(fake.meta?.idSeq).toBeGreaterThan(1);
  });

  it('restores the same data, id sequence and order after a restart', async () => {
    const fake = new FakePersistence();
    const first = new OjtDatabase();
    first.setNow(new Date(OJT_SEED_NOW));
    await first.attachPersistence(fake);
    await first.broadcastNotification(broadcast);

    const restarted = new OjtDatabase();
    expect(await restarted.attachPersistence(fake)).toBe('loaded');
    expect(restarted.getSnapshot()).toEqual(first.getSnapshot());

    // A new id after restart must not collide with stored ones.
    restarted.setNow(new Date(OJT_SEED_NOW));
    await restarted.broadcastNotification(broadcast);
    const ids = restarted.getSnapshot().notifications.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('rolls memory back and reports 503 when the database write fails', async () => {
    const fake = new FakePersistence();
    const store = new OjtDatabase();
    store.setNow(new Date(OJT_SEED_NOW));
    await store.attachPersistence(fake);
    const before = store.getSnapshot();

    fake.failNext = true;
    await expect(store.broadcastNotification(broadcast)).rejects.toMatchObject({ statusCode: 503 });
    expect(store.getSnapshot()).toEqual(before);

    // The next successful write still carries everything, nothing was half-saved.
    await store.broadcastNotification(broadcast);
    expect(fake.tables.get('notifications')?.size).toBe(store.getSnapshot().notifications.length);
  });

  it('writes nothing for read-only transactions', async () => {
    const fake = new FakePersistence();
    const store = new OjtDatabase();
    store.setNow(new Date(OJT_SEED_NOW));
    await store.attachPersistence(fake);
    const saves = fake.saves.length;
    await store.runInTransaction(() => store.listPeriods());
    expect(fake.saves.length).toBe(saves);
  });
});

// Real PostgreSQL round trip; runs only when TEST_DATABASE_URL points at a throwaway database.
const TEST_DB = process.env.TEST_DATABASE_URL;
describe.skipIf(!TEST_DB)('PostgreSQL persistence', () => {
  let db: PgPersistence;

  beforeAll(async () => {
    db = new PgPersistence({ connectionString: TEST_DB! });
    await db.migrate();
    // Start from empty tables so the seed path is exercised.
    const pool = (db as unknown as { pool: { query: (sql: string) => Promise<unknown> } }).pool;
    await pool.query(
      'TRUNCATE ojt_periods, ojt_students, ojt_companies, ojt_positions, ojt_applications, ojt_interviews, ojt_invitations, ojt_placements, ojt_notifications, ojt_meta, ojt_auth_sessions, ojt_accounts, ojt_cv_files',
    );
  });

  afterAll(async () => {
    await db?.close();
  });

  it('migrates idempotently, seeds, saves and reloads identical data', async () => {
    expect(await db.migrate()).toEqual([]);
    const first = new OjtDatabase();
    first.setNow(new Date(OJT_SEED_NOW));
    expect(await first.attachPersistence(db)).toBe('seeded');
    await first.broadcastNotification(broadcast);
    await first.createPeriod({
      name: 'Đợt OJT Summer 2027',
      startAt: '2027-01-01T00:00:00+07:00',
      endAt: '2027-03-31T23:59:59+07:00',
    });

    const reloaded = new OjtDatabase();
    expect(await reloaded.attachPersistence(db)).toBe('loaded');
    expect(reloaded.getSnapshot()).toEqual(first.getSnapshot());
  });

  it('stores accounts with hashed passwords and reloads them', async () => {
    const first = new AccountStore();
    await first.attachPersistence(db);
    const { generatedAdminPassword } = await first.bootstrap({ adminEmail: 'admin@fpt.edu.vn', companies: [] });
    const reloaded = new AccountStore();
    expect(await reloaded.attachPersistence(db)).toBe(1);
    const check = await reloaded.checkLogin('admin@fpt.edu.vn', generatedAdminPassword!);
    expect(check.ok).toBe(true);
  });

  it('stores CV bytes as uploaded', async () => {
    const content = Buffer.from('%PDF-1.4 test');
    const record = { id: 'CV_t1', studentId: 'SV_X', fileName: 'CV.pdf', sizeBytes: content.length, sha256: 'x', createdAt: new Date().toISOString() };
    await db.saveCv(record, content);
    const back = await db.getCv('CV_t1');
    expect(back?.record.fileName).toBe('CV.pdf');
    expect(Buffer.compare(back!.content, content)).toBe(0);
    expect(await db.getCv('CV_none')).toBeNull();
  });

  it('persists and expires login sessions', async () => {
    const user = { userId: 'ADMIN_01', role: 'ADMIN' as const, displayName: 'Admin', email: 'admin@fpt.edu.vn' };
    await db.saveSession({ token: 'live', user, expiresAt: new Date(Date.now() + 60_000) });
    await db.saveSession({ token: 'old', user, expiresAt: new Date(Date.now() - 60_000) });
    const sessions = await db.loadActiveSessions(new Date());
    expect(sessions.map((s) => s.token)).toEqual(['live']);
    await db.deleteSession('live');
    expect(await db.loadActiveSessions(new Date())).toEqual([]);
  });
});
