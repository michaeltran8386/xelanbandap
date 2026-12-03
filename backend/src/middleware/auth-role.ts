import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { UserRoleSchema, type AuthUser, type UserRole } from '../../../shared/contracts/ojt-contract.ts';
import type { SessionPersistence } from '../store/persistence.ts';
import { AppError } from './error-handler.ts';

export interface AuthContext {
  role: UserRole;
  userId: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      authUser?: AuthUser;
      authToken?: string;
    }
  }
}

const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface ActiveSession {
  user: AuthUser;
  expiresAtMs: number;
}

const activeSessions = new Map<string, ActiveSession>();
let sessionPersistence: SessionPersistence | null = null;
let sessionTtlMs = DEFAULT_SESSION_TTL_MS;
let allowLegacyHeaders = true;

export interface AuthConfig {
  /**
   * Accept unauthenticated `x-user-role` / `x-user-id` headers. Convenient for tests and local
   * persona switching, but lets anyone act as any user: turn it off on a deployed server.
   */
  allowLegacyHeaders?: boolean;
  sessionTtlMs?: number;
}

export function configureAuth(config: AuthConfig): void {
  if (config.allowLegacyHeaders !== undefined) allowLegacyHeaders = config.allowLegacyHeaders;
  if (config.sessionTtlMs !== undefined) sessionTtlMs = config.sessionTtlMs;
}

function logPersistError(action: string, err: unknown): void {
  console.error(`[ojt-backend] Failed to ${action} auth session:`, err instanceof Error ? err.message : err);
}

/** Restores sessions saved before a restart and keeps future logins/logouts in the database. */
export async function attachSessionPersistence(persistence: SessionPersistence, now = new Date()): Promise<number> {
  const stored = await persistence.loadActiveSessions(now);
  for (const session of stored) {
    activeSessions.set(session.token, { user: session.user, expiresAtMs: session.expiresAt.getTime() });
  }
  sessionPersistence = persistence;
  return stored.length;
}

export function issueAuthSession(user: AuthUser): string {
  const token = randomUUID();
  const expiresAtMs = Date.now() + sessionTtlMs;
  activeSessions.set(token, { user: structuredClone(user), expiresAtMs });
  sessionPersistence
    ?.saveSession({ token, user, expiresAt: new Date(expiresAtMs) })
    .catch((err) => logPersistError('save', err));
  return token;
}

export function getAuthSession(token: string): AuthUser | null {
  const found = activeSessions.get(token);
  if (!found) return null;
  if (Date.now() >= found.expiresAtMs) {
    revokeAuthSession(token);
    return null;
  }
  return structuredClone(found.user);
}

export function revokeAuthSession(token: string): boolean {
  const existed = activeSessions.delete(token);
  sessionPersistence?.deleteSession(token).catch((err) => logPersistError('delete', err));
  return existed;
}

/** Ends every session of one login account (by email), e.g. after a lock or a password reset. */
export function revokeSessionsForEmail(email: string, exceptToken?: string): number {
  const key = email.trim().toLowerCase();
  let count = 0;
  for (const [token, session] of activeSessions) {
    if (token !== exceptToken && session.user.email.toLowerCase() === key) {
      revokeAuthSession(token);
      count += 1;
    }
  }
  return count;
}

export function clearAllAuthSessions(): void {
  activeSessions.clear();
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.header('authorization');
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match?.[1]?.trim() || null;
}

/**
 * Enforces role-based access control using either a Bearer session token
 * (`Authorization: Bearer <token>`) or legacy `x-user-role` / `x-user-id` headers.
 * Missing or disallowed roles fail with HTTP 403 UNAUTHORIZED_ROLE.
 */
export function requireRole(allowedRoles: readonly UserRole[]) {
  return function roleAuthMiddleware(req: Request, _res: Response, next: NextFunction): void {
    const rawAuthHeader = req.header('authorization');
    if (rawAuthHeader !== undefined) {
      const token = extractBearerToken(req);
      const sessionUser = token ? getAuthSession(token) : null;
      if (!sessionUser) {
        throw new AppError(
          401,
          'UNAUTHORIZED',
          'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
        );
      }

      // A temporary password must be replaced before anything else (auth routes stay reachable).
      if (sessionUser.mustChangePassword && !req.originalUrl.startsWith('/api/auth/')) {
        throw new AppError(403, 'FORBIDDEN', 'Vui lòng đổi mật khẩu tạm trước khi tiếp tục');
      }

      if (!allowedRoles.includes(sessionUser.role)) {
        throw new AppError(
          403,
          'UNAUTHORIZED_ROLE',
          `Role '${sessionUser.role}' is not authorized for this resource`,
        );
      }

      req.auth = {
        role: sessionUser.role,
        userId: sessionUser.userId,
      };
      req.authUser = sessionUser;
      req.authToken = token ?? undefined;
      next();
      return;
    }

    if (!allowLegacyHeaders) {
      throw new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục');
    }

    const rawRole = req.header('x-user-role');
    const parsedRole = UserRoleSchema.safeParse(rawRole?.trim());

    if (!parsedRole.success || !allowedRoles.includes(parsedRole.data)) {
      throw new AppError(
        403,
        'UNAUTHORIZED_ROLE',
        `Role '${rawRole ?? ''}' is not authorized for this resource`,
      );
    }

    const rawUserId = req.header('x-user-id')?.trim();
    if (!rawUserId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing x-user-id header');
    }

    req.auth = {
      role: parsedRole.data,
      userId: rawUserId,
    };
    next();
  };
}
