import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { UserRoleSchema, type AuthUser, type UserRole } from '../../../shared/contracts/ojt-contract.ts';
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

const activeSessions = new Map<string, AuthUser>();

export function issueAuthSession(user: AuthUser): string {
  const token = randomUUID();
  activeSessions.set(token, structuredClone(user));
  return token;
}

export function getAuthSession(token: string): AuthUser | null {
  const found = activeSessions.get(token);
  return found ? structuredClone(found) : null;
}

export function revokeAuthSession(token: string): boolean {
  return activeSessions.delete(token);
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
