import fs from 'node:fs';
import path from 'node:path';
import type { Router } from 'express';
import { attachSessionPersistence, configureAuth } from '../middleware/auth-role.ts';
import { SEED_AUTH_ACCOUNTS } from '../../../shared/seed/ojt-auth-accounts.ts';
import { createStarterDataset, STARTER_ACCOUNTS } from '../../../shared/seed/ojt-starter-data.ts';
import { AccountStore } from '../store/account-store.ts';
import { PgPersistence, type PgSslMode } from '../store/pg-persistence.ts';
import { ojtStore } from '../store/ojt-database.ts';
import { createApp, type MountedRouter } from './app.ts';

function loadLocalEnvFile(): void {
  const loadEnv = (
    process as NodeJS.Process & { loadEnvFile?: (filePath?: string) => void }
  ).loadEnvFile;
  if (typeof loadEnv !== 'function') return;

  for (const candidate of [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../.env'),
  ]) {
    if (fs.existsSync(candidate)) {
      loadEnv(candidate);
      break;
    }
  }
}

loadLocalEnvFile();

const DEFAULT_PORT = 3001;

const OPTIONAL_ROUTE_MODULES = [
  '../routes/positions.routes.ts',
  '../routes/applications.routes.ts',
  '../routes/interviews-invitations.routes.ts',
  '../routes/admin-placements.routes.ts',
  '../routes/admin-ops.routes.ts',
];

async function loadOptionalFeatureRouters(): Promise<Array<Router | MountedRouter>> {
  const loaded: Array<Router | MountedRouter> = [];
  for (const modulePath of OPTIONAL_ROUTE_MODULES) {
    try {
      const mod = (await import(modulePath)) as {
        default?: Router;
        router?: Router;
      };
      const router = mod.default ?? mod.router;
      if (router) {
        loaded.push({ path: '/api', router });
      }
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'ERR_MODULE_NOT_FOUND' && code !== 'MODULE_NOT_FOUND') {
        console.warn(`[ojt-backend] Failed to load optional router ${modulePath}:`, err);
      }
    }
  }
  return loaded;
}

/** demo: sample OJT data; starter: empty system with 11 accounts. Only used for an empty database. */
type SeedProfile = 'demo' | 'starter';
const SEED_PROFILE: SeedProfile = process.env.SEED_PROFILE?.trim().toLowerCase() === 'starter' ? 'starter' : 'demo';

function readBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (!raw) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw);
}

/**
 * Connects PostgreSQL when DATABASE_URL is set: runs migrations, loads (or seeds) the data and
 * restores login sessions. Without it the server keeps the old in-memory demo mode.
 */
async function connectDatabase(): Promise<PgPersistence | null> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.warn('[ojt-backend] DATABASE_URL is not set: running in-memory, data is lost on restart.');
    return null;
  }
  const sslRaw = process.env.DATABASE_SSL?.trim().toLowerCase();
  const ssl: PgSslMode = sslRaw === 'require' || sslRaw === 'verify' ? sslRaw : 'disable';
  const db = new PgPersistence({ connectionString: url, ssl });

  // The database container may still be starting: retry for about 30 seconds.
  for (let attempt = 1; ; attempt += 1) {
    try {
      await db.ping();
      break;
    } catch (err) {
      if (attempt >= 15) throw err;
      console.warn(`[ojt-backend] Waiting for PostgreSQL (attempt ${attempt})...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  if (SEED_PROFILE === 'starter') ojtStore.reset(createStarterDataset());
  const applied = await db.migrate();
  if (applied.length) console.log(`[ojt-backend] Applied migrations: ${applied.join(', ')}`);
  const outcome = await ojtStore.attachPersistence(db);
  console.log(
    outcome === 'seeded'
      ? `[ojt-backend] Empty database: seeded with the ${SEED_PROFILE} dataset.`
      : '[ojt-backend] Loaded OJT data from PostgreSQL.',
  );
  const sessions = await attachSessionPersistence(db);
  console.log(`[ojt-backend] Restored ${sessions} login session(s).`);
  return db;
}

/**
 * Real accounts live in PostgreSQL. Demo accounts (shared published password) are only added when
 * SEED_DEMO_ACCOUNTS=true. An admin always exists: ADMIN_EMAIL / ADMIN_PASSWORD, or a generated
 * one-time password printed to the log that must be changed at first login.
 */
async function prepareAccounts(db: PgPersistence | null): Promise<AccountStore> {
  if (!db) {
    console.warn('[ojt-backend] In-memory mode: demo accounts with the published demo password are active.');
    if (SEED_PROFILE === 'starter') ojtStore.reset(createStarterDataset());
    return AccountStore.fromSeed(SEED_PROFILE === 'starter' ? STARTER_ACCOUNTS : SEED_AUTH_ACCOUNTS);
  }
  const accounts = new AccountStore();
  const loaded = await accounts.attachPersistence(db);
  console.log(`[ojt-backend] ${loaded} account(s) loaded from PostgreSQL.`);
  if (loaded === 0 && SEED_PROFILE === 'starter') {
    const added = await accounts.seedDemoAccounts(STARTER_ACCOUNTS);
    console.warn(`[ojt-backend] Created ${added} starter account(s) sharing one weak password: change it before real use.`);
  }
  if (readBool('SEED_DEMO_ACCOUNTS', false)) {
    const added = await accounts.seedDemoAccounts(SEED_AUTH_ACCOUNTS);
    if (added) console.warn(`[ojt-backend] Added ${added} demo account(s) (SEED_DEMO_ACCOUNTS=true). Do not use in production.`);
  }
  const { generatedAdminPassword, createdCompanies } = await accounts.bootstrap({
    adminEmail: process.env.ADMIN_EMAIL?.trim() || 'admin@fpt.edu.vn',
    adminPassword: process.env.ADMIN_PASSWORD,
    companies: ojtStore.getSnapshot().companies,
  });
  if (generatedAdminPassword) {
    console.warn(
      `[ojt-backend] No admin existed: created ${process.env.ADMIN_EMAIL?.trim() || 'admin@fpt.edu.vn'} ` +
        `with one-time password ${generatedAdminPassword} (must be changed at first login).`,
    );
  }
  if (createdCompanies) {
    console.log(`[ojt-backend] Created ${createdCompanies} company account(s) without password; issue one from the Accounts tab.`);
  }
  return accounts;
}

async function startServer(): Promise<void> {
  const port = Number(process.env.PORT ?? DEFAULT_PORT);
  configureAuth({ allowLegacyHeaders: readBool('AUTH_ALLOW_LEGACY_HEADERS', true) });
  ojtStore.configure({ requireUploadedCv: readBool('REQUIRE_UPLOADED_CV', false) });

  let db: PgPersistence | null;
  try {
    db = await connectDatabase();
  } catch (err) {
    console.error('[ojt-backend] Cannot start without the database:', err);
    process.exit(1);
  }

  let accounts: AccountStore;
  try {
    accounts = await prepareAccounts(db);
  } catch (err) {
    console.error('[ojt-backend] Cannot prepare login accounts:', err);
    process.exit(1);
  }

  const routers = await loadOptionalFeatureRouters();
  const trustProxyRaw = process.env.TRUST_PROXY?.trim();
  const app = createApp({
    routers,
    accounts,
    cvStorage: db ?? undefined,
    trustProxy: trustProxyRaw ? (/^\d+$/.test(trustProxyRaw) ? Number(trustProxyRaw) : readBool('TRUST_PROXY', false)) : false,
    enableTimeTravel: readBool('ENABLE_TIME_TRAVEL', true),
    healthProbe: db ? () => db.ping() : undefined,
  });

  const server = app.listen(port, (err?: Error) => {
    if (err) {
      console.error(`[ojt-backend] Failed to listen on port ${port}:`, err.message);
      process.exit(1);
    }
    console.log(`[ojt-backend] Server listening on http://localhost:${port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[ojt-backend] Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      void (db?.close() ?? Promise.resolve()).finally(() => process.exit(0));
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void startServer();

