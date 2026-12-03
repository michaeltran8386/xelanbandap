import pg from 'pg';
import {
  AuthUserSchema,
  OjtDatasetSchema,
  type OjtSeedDataset,
} from '../../../shared/contracts/ojt-contract.ts';
import type { AccountPersistence, AccountRecord } from './account-store.ts';
import type { CvFileRecord, CvFileStorage } from './cv-storage.ts';
import {
  DATASET_COLLECTIONS,
  type DatasetChanges,
  type DatasetCollection,
  type PersistedSession,
  type SessionPersistence,
  type StoreMeta,
  type StorePersistence,
} from './persistence.ts';

const TABLE: Record<DatasetCollection, string> = {
  periods: 'ojt_periods',
  students: 'ojt_students',
  companies: 'ojt_companies',
  positions: 'ojt_positions',
  applications: 'ojt_applications',
  interviews: 'ojt_interviews',
  invitations: 'ojt_invitations',
  placements: 'ojt_placements',
  notifications: 'ojt_notifications',
};

/**
 * Ordered, append-only schema migrations. Never edit a shipped entry: add a new one.
 * Each collection is a table of JSONB documents (validated by the shared zod contract on load);
 * `seq` keeps insertion order, which the UI relies on for lists.
 */
const MIGRATIONS: ReadonlyArray<{ version: number; sql: string }> = [
  {
    version: 1,
    sql: [
      ...DATASET_COLLECTIONS.map(
        (c) => `CREATE TABLE IF NOT EXISTS ${TABLE[c]} (
          id TEXT PRIMARY KEY,
          seq BIGSERIAL NOT NULL,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS ${TABLE[c]}_seq_idx ON ${TABLE[c]} (seq);`,
      ),
      `CREATE TABLE IF NOT EXISTS ojt_meta (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );`,
      `CREATE TABLE IF NOT EXISTS ojt_auth_sessions (
        token TEXT PRIMARY KEY,
        user_data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        expires_at TIMESTAMPTZ NOT NULL
      );
      CREATE INDEX IF NOT EXISTS ojt_auth_sessions_expires_idx ON ojt_auth_sessions (expires_at);`,
      // Handy read-only views for reporting / admin SQL without unpacking JSON by hand.
      `CREATE OR REPLACE VIEW ojt_students_v AS
        SELECT id, data->>'studentCode' AS student_code, data->>'fullName' AS full_name,
               data->>'major' AS major, data->>'email' AS email, (data->>'gpa')::numeric AS gpa
        FROM ojt_students;`,
      `CREATE OR REPLACE VIEW ojt_placements_v AS
        SELECT id, data->>'periodId' AS period_id, data->>'studentId' AS student_id,
               data->>'positionId' AS position_id, data->>'companyId' AS company_id,
               data->>'source' AS source, data->>'status' AS status,
               (data->>'confirmedAt')::timestamptz AS confirmed_at
        FROM ojt_placements;`,
    ].join('\n'),
  },
  {
    version: 2,
    sql: `CREATE TABLE IF NOT EXISTS ojt_accounts (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        user_id TEXT NOT NULL,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS ojt_accounts_identity_idx ON ojt_accounts (role, user_id);`,
  },
  {
    version: 3,
    sql: `CREATE TABLE IF NOT EXISTS ojt_cv_files (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        file_name TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        content BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS ojt_cv_files_student_idx ON ojt_cv_files (student_id, created_at DESC);`,
  },
];

export type PgSslMode = 'disable' | 'require' | 'verify';

export interface PgPersistenceOptions {
  connectionString: string;
  /** require: TLS without CA check (most managed hosts); verify: TLS with CA check. */
  ssl?: PgSslMode;
  maxConnections?: number;
}

export class PgPersistence
  implements StorePersistence, SessionPersistence, AccountPersistence, CvFileStorage
{
  private readonly pool: pg.Pool;

  constructor(options: PgPersistenceOptions) {
    const ssl =
      options.ssl === 'require'
        ? { rejectUnauthorized: false }
        : options.ssl === 'verify'
          ? { rejectUnauthorized: true }
          : undefined;
    this.pool = new pg.Pool({
      connectionString: options.connectionString,
      ssl,
      max: options.maxConnections ?? 5,
    });
    this.pool.on('error', (err) => {
      console.error('[ojt-backend] Idle PostgreSQL client error:', err.message);
    });
  }

  /** Applies pending migrations under an advisory lock so parallel starts cannot race. */
  public async migrate(): Promise<number[]> {
    const client = await this.pool.connect();
    try {
      await client.query('SELECT pg_advisory_lock(746921)');
      await client.query(
        'CREATE TABLE IF NOT EXISTS ojt_schema_migrations (version INT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())',
      );
      const done = new Set(
        (await client.query<{ version: number }>('SELECT version FROM ojt_schema_migrations')).rows.map(
          (r) => r.version,
        ),
      );
      const applied: number[] = [];
      for (const m of MIGRATIONS) {
        if (done.has(m.version)) continue;
        await client.query('BEGIN');
        try {
          await client.query(m.sql);
          await client.query('INSERT INTO ojt_schema_migrations (version) VALUES ($1)', [m.version]);
          await client.query('COMMIT');
          applied.push(m.version);
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        }
      }
      return applied;
    } finally {
      await client.query('SELECT pg_advisory_unlock(746921)').catch(() => undefined);
      client.release();
    }
  }

  public async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  public async load(): Promise<{ dataset: OjtSeedDataset; meta: StoreMeta | null } | null> {
    const raw: Record<string, unknown[]> = {};
    let total = 0;
    for (const c of DATASET_COLLECTIONS) {
      const res = await this.pool.query<{ data: unknown }>(`SELECT data FROM ${TABLE[c]} ORDER BY seq`);
      raw[c] = res.rows.map((r) => r.data);
      total += res.rowCount ?? 0;
    }
    if (total === 0) return null;

    const parsed = OjtDatasetSchema.safeParse(raw);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new Error(
        `Stored OJT data does not match the contract at ${first?.path.join('.')}: ${first?.message}. ` +
          'Add a migration that upgrades the stored documents.',
      );
    }

    const metaRes = await this.pool.query<{ value: StoreMeta }>("SELECT value FROM ojt_meta WHERE key = 'store'");
    return { dataset: parsed.data, meta: metaRes.rows[0]?.value ?? null };
  }

  public async save(changes: DatasetChanges, meta: StoreMeta | null): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const c of DATASET_COLLECTIONS) {
        const change = changes[c];
        if (!change) continue;
        if (change.upserts.length > 0) {
          // One statement per collection; WITH ORDINALITY keeps new rows in dataset order.
          await client.query(
            `INSERT INTO ${TABLE[c]} (id, data)
             SELECT x.value->>'id', x.value FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS x(value, ord)
             ORDER BY x.ord
             ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
            [JSON.stringify(change.upserts)],
          );
        }
        if (change.deletedIds.length > 0) {
          await client.query(`DELETE FROM ${TABLE[c]} WHERE id = ANY($1::text[])`, [change.deletedIds]);
        }
      }
      if (meta) {
        await client.query(
          `INSERT INTO ojt_meta (key, value) VALUES ('store', $1::jsonb)
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
          [JSON.stringify(meta)],
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  public async saveSession(session: PersistedSession): Promise<void> {
    await this.pool.query(
      `INSERT INTO ojt_auth_sessions (token, user_data, expires_at) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (token) DO UPDATE SET user_data = EXCLUDED.user_data, expires_at = EXCLUDED.expires_at`,
      [session.token, JSON.stringify(session.user), session.expiresAt],
    );
  }

  public async deleteSession(token: string): Promise<void> {
    await this.pool.query('DELETE FROM ojt_auth_sessions WHERE token = $1', [token]);
  }

  public async loadActiveSessions(now: Date): Promise<PersistedSession[]> {
    await this.pool.query('DELETE FROM ojt_auth_sessions WHERE expires_at <= $1', [now]);
    const res = await this.pool.query<{ token: string; user_data: unknown; expires_at: Date }>(
      'SELECT token, user_data, expires_at FROM ojt_auth_sessions',
    );
    const sessions: PersistedSession[] = [];
    for (const row of res.rows) {
      const user = AuthUserSchema.safeParse(row.user_data);
      if (user.success) sessions.push({ token: row.token, user: user.data, expiresAt: row.expires_at });
    }
    return sessions;
  }

  public async loadAccounts(): Promise<AccountRecord[]> {
    const res = await this.pool.query<{ data: AccountRecord }>('SELECT data FROM ojt_accounts ORDER BY email');
    return res.rows.map((r) => r.data);
  }

  public async saveAccount(account: AccountRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO ojt_accounts (id, email, role, user_id, data) VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, role = EXCLUDED.role,
         user_id = EXCLUDED.user_id, data = EXCLUDED.data, updated_at = now()`,
      [account.id, account.email, account.role, account.userId, JSON.stringify(account)],
    );
  }

  public async saveCv(record: CvFileRecord, content: Buffer): Promise<void> {
    await this.pool.query(
      `INSERT INTO ojt_cv_files (id, student_id, file_name, size_bytes, sha256, content, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [record.id, record.studentId, record.fileName, record.sizeBytes, record.sha256, content, record.createdAt],
    );
  }

  public async getCv(id: string): Promise<{ record: CvFileRecord; content: Buffer } | null> {
    const res = await this.pool.query<{
      id: string; student_id: string; file_name: string; size_bytes: number; sha256: string; content: Buffer; created_at: Date;
    }>('SELECT id, student_id, file_name, size_bytes, sha256, content, created_at FROM ojt_cv_files WHERE id = $1', [id]);
    const row = res.rows[0];
    if (!row) return null;
    return {
      record: {
        id: row.id,
        studentId: row.student_id,
        fileName: row.file_name,
        sizeBytes: row.size_bytes,
        sha256: row.sha256,
        createdAt: row.created_at.toISOString(),
      },
      content: row.content,
    };
  }

  public async close(): Promise<void> {
    await this.pool.end();
  }
}
