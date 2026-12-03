import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import type {
  ApiErrorCode,
  ApiErrorResponse,
  ApiSuccessResponse,
} from '../../../shared/contracts/ojt-contract.ts';

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Formats a Date into an ISO-8601 timestamp with fixed +07:00 (Asia/Ho_Chi_Minh) offset.
 */
export function toIsoPlus7(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + VIETNAM_OFFSET_MS);
  return shifted.toISOString().replace('Z', '+07:00');
}

/**
 * Domain/HTTP error carrying a standardized ApiErrorCode and HTTP status code.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ApiErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: ApiErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function buildSuccessResponse<T>(
  data: T,
  serverTime: string = toIsoPlus7(),
): ApiSuccessResponse<T> {
  return {
    success: true,
    data,
    serverTime,
  };
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  serverTime?: string,
): void {
  res.status(statusCode).json(buildSuccessResponse(data, serverTime));
}

export function buildErrorResponse(
  code: ApiErrorCode,
  message: string,
  details?: Record<string, unknown>,
  serverTime: string = toIsoPlus7(),
): ApiErrorResponse {
  return {
    success: false,
    error: details !== undefined ? { code, message, details } : { code, message },
    serverTime,
  };
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Creates a global Express error middleware using the provided server clock.
 */
export function createErrorHandler(getNow: () => Date = () => new Date()) {
  return function errorHandlerMiddleware(
    err: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction,
  ): void {
    const serverTime = toIsoPlus7(getNow());

    if (err instanceof AppError) {
      res
        .status(err.statusCode)
        .json(buildErrorResponse(err.code, err.message, err.details, serverTime));
      return;
    }

    if (err instanceof ZodError) {
      const firstIssue = err.issues[0];
      const summary = firstIssue
        ? `${firstIssue.path.join('.') || 'payload'}: ${firstIssue.message}`
        : 'Validation failed';
      res
        .status(400)
        .json(
          buildErrorResponse(
            'VALIDATION_ERROR',
            summary,
            { issues: err.issues },
            serverTime,
          ),
        );
      return;
    }

    const bodyErr = err as { type?: string; status?: number };
    if (bodyErr?.type === 'entity.too.large') {
      res
        .status(413)
        .json(buildErrorResponse('BAD_REQUEST', 'Tệp vượt quá dung lượng cho phép (5 MB)', undefined, serverTime));
      return;
    }

    if (err instanceof SyntaxError && 'body' in err) {
      res
        .status(400)
        .json(buildErrorResponse('BAD_REQUEST', 'Invalid JSON request body', undefined, serverTime));
      return;
    }

    console.error('[ojt-backend] Unhandled error:', err);
    res
      .status(500)
      .json(buildErrorResponse('INTERNAL_ERROR', 'Internal server error', undefined, serverTime));
  };
}

export const globalErrorHandler = createErrorHandler();

