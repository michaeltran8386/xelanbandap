import type { NextFunction, Request, Response } from 'express';
import { UserRoleSchema, type UserRole } from '../../../shared/contracts/ojt-contract.ts';
import { AppError } from './error-handler.ts';

export interface AuthContext {
  role: UserRole;
  userId: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Enforces role-based access control using x-user-role and x-user-id headers.
 * Missing or disallowed x-user-role fails with HTTP 403 UNAUTHORIZED_ROLE.
 */
export function requireRole(allowedRoles: readonly UserRole[]) {
  return function roleAuthMiddleware(req: Request, _res: Response, next: NextFunction): void {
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

