import cors from 'cors';
import express, { type Express, type RequestHandler, type Router } from 'express';
import type { HealthData } from '../../../shared/contracts/ojt-contract.ts';
import { requireRole } from '../middleware/auth-role.ts';
import {
  AppError,
  createErrorHandler,
  notFoundHandler,
  sendSuccess,
  toIsoPlus7,
} from '../middleware/error-handler.ts';
import {
  advanceServerTime,
  runTimeLifecycleSweep,
} from '../services/time-lifecycle.service.ts';
import { createAuthRouter } from '../routes/auth.routes.ts';
import type { AccountStore } from '../store/account-store.ts';
import { MemoryCvStorage, type CvFileStorage } from '../store/cv-storage.ts';
import { createCvFilesRouter } from '../routes/cv-files.routes.ts';
import { OjtDatabase, ojtStore } from '../store/ojt-database.ts';

export interface MountedRouter {
  path?: string;
  router: Router;
}

export interface CreateAppOptions {
  store?: OjtDatabase;
  routers?: Array<Router | MountedRouter>;
  /** Exposes POST /api/system/advance-time (demo clock). Keep off on a deployed server. */
  enableTimeTravel?: boolean;
  /** Extra readiness probe, e.g. a database ping, reported by GET /api/health. */
  healthProbe?: () => Promise<void>;
  /** Login accounts; defaults to the in-memory demo accounts. */
  accounts?: AccountStore;
  /** Express "trust proxy" (hops in front of the app, e.g. 1 behind nginx) so req.ip is the client. */
  trustProxy?: number | boolean;
  /** Where uploaded CV PDFs live; defaults to process memory (tests, in-memory mode). */
  cvStorage?: CvFileStorage;
}

const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

function isMountedRouter(entry: Router | MountedRouter): entry is MountedRouter {
  return typeof entry === 'object' && entry !== null && 'router' in entry;
}

/**
 * Creates the configured Express application with UTC+7 server time,
 * automatic lifecycle sweep on mutations (BR-GEN-002), role auth, and standardized error envelopes.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const store = options.store ?? ojtStore;
  const app = express();

  app.set('trust proxy', options.trustProxy ?? false);
  app.use(cors());
  app.use(express.json());

  const serverTime = () => toIsoPlus7(store.getNow());

  // BR-GEN-002: Run lazy time-lifecycle sweep before any business mutation
  const lifecycleSweepMiddleware: RequestHandler = async (req, _res, next) => {
    if (
      MUTATING_METHODS.has(req.method) &&
      req.path !== '/api/system/advance-time' &&
      !req.path.startsWith('/api/auth/')
    ) {
      await runTimeLifecycleSweep(store.getNow(), store);
    }
    next();
  };
  app.use(lifecycleSweepMiddleware);

  // Public authentication endpoints
  app.use('/api', createAuthRouter({ store, accounts: options.accounts }));

  // Public health check (503 when the database probe fails, so orchestrators restart/hold traffic)
  app.get('/api/health', async (_req, res) => {
    if (options.healthProbe) {
      try {
        await options.healthProbe();
      } catch {
        throw new AppError(503, 'INTERNAL_ERROR', 'Database unavailable');
      }
    }
    const activePeriod = store.getActivePeriod();
    const data: HealthData = {
      status: 'ok',
      activePeriodId: activePeriod?.id ?? null,
    };
    sendSuccess(res, data, 200, serverTime());
  });

  // Supporting endpoints assigned to core/app.ts per architecture spec
  app.get('/api/periods', requireRole(['STUDENT', 'COMPANY', 'ADMIN']), (_req, res) => {
    sendSuccess(res, store.listPeriods(), 200, serverTime());
  });

  app.use('/api', createCvFilesRouter(store, options.cvStorage ?? new MemoryCvStorage()));

  app.get('/api/companies', requireRole(['STUDENT', 'COMPANY', 'ADMIN']), (_req, res) => {
    sendSuccess(res, store.listCompanies(), 200, serverTime());
  });

  app.get('/api/notifications', requireRole(['STUDENT', 'COMPANY', 'ADMIN']), (req, res) => {
    sendSuccess(res, store.listNotifications(req.auth!), 200, serverTime());
  });

  app.post(
    '/api/notifications/:id/read',
    requireRole(['STUDENT', 'COMPANY', 'ADMIN']),
    async (req, res) => {
      const id = String(req.params.id ?? '').trim();
      if (!id) {
        throw new AppError(400, 'BAD_REQUEST', 'Notification id is required');
      }
      const updated = await store.markNotificationRead(id, req.auth!);
      sendSuccess(res, updated, 200, serverTime());
    },
  );

  // Simulated server clock advancement endpoint for lifecycle verification (#6)
  if (options.enableTimeTravel ?? true) {
    app.post('/api/system/advance-time', requireRole(['ADMIN']), async (req, res) => {
      const result = await advanceServerTime(req.body, store);
      sendSuccess(res, result, 200, serverTime());
    });
  }

  // Optional feature routers (Hoàng's #7–#10 routes when mounted)
  for (const entry of options.routers ?? []) {
    if (isMountedRouter(entry)) {
      app.use(entry.path ?? '/api', entry.router);
    } else {
      app.use('/api', entry);
    }
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler(() => store.getNow()));

  return app;
}

export const app = createApp();

