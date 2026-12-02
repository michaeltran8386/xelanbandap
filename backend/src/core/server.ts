import fs from 'node:fs';
import path from 'node:path';
import type { Router } from 'express';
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

async function startServer(): Promise<void> {
  const port = Number(process.env.PORT ?? DEFAULT_PORT);
  const routers = await loadOptionalFeatureRouters();
  const app = createApp({ routers });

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
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void startServer();

