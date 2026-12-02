import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import {
  GoogleCompleteOnboardingPayloadSchema,
  GoogleLoginPayloadSchema,
  LoginPayloadSchema,
  type AuthSessionData,
  type GoogleLoginPayload,
  type GoogleLoginResponseData,
  type GooglePendingProfile,
  type LoginResponseData,
  type LogoutResponseData,
} from '../../../shared/contracts/ojt-contract.ts';
import {
  authenticateSeedAccount,
  buildDefaultGoogleStudentProfile,
  findAuthUserByIdentity,
  normalizeStudentCode,
  SEED_AUTH_ACCOUNTS,
  toAuthUser,
  type SeedAuthAccount,
} from '../../../shared/seed/ojt-auth-accounts.ts';
import {
  extractBearerToken,
  issueAuthSession,
  requireRole,
  revokeAuthSession,
} from '../middleware/auth-role.ts';
import { AppError, sendSuccess, toIsoPlus7 } from '../middleware/error-handler.ts';
import { OjtDatabase, ojtStore } from '../store/ojt-database.ts';

export type GoogleCredentialVerifier = (
  payload: GoogleLoginPayload,
) => Promise<GooglePendingProfile>;

export interface CreateAuthRouterOptions {
  store?: OjtDatabase;
  accounts?: ReadonlyArray<SeedAuthAccount>;
  googleClientId?: string;
  verifyGoogleCredential?: GoogleCredentialVerifier;
}

function isVerifiedFlag(value: unknown): boolean {
  return value === true || value === 'true';
}

function normalizeDisplayName(rawName: unknown, email: string): string {
  if (typeof rawName === 'string' && rawName.trim()) {
    return rawName.trim();
  }
  return email.split('@')[0] || 'Sinh viên OJT';
}

export async function verifyGoogleCredentialWithGoogleApi(
  payload: GoogleLoginPayload,
  configuredClientId?: string,
): Promise<GooglePendingProfile> {
  const googleClientId = configuredClientId?.trim() || process.env.GOOGLE_CLIENT_ID?.trim();
  if (!googleClientId) {
    throw new AppError(
      500,
      'INTERNAL_ERROR',
      'Máy chủ chưa cấu hình GOOGLE_CLIENT_ID để xác thực Google',
    );
  }

  if (payload.accessToken) {
    let tokenInfoRes: Response;
    let userInfoRes: Response;
    try {
      tokenInfoRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(payload.accessToken)}`,
      );
      if (!tokenInfoRes.ok) {
        throw new Error(`tokeninfo HTTP ${tokenInfoRes.status}`);
      }
      const tokenInfo = (await tokenInfoRes.json()) as {
        aud?: unknown;
        azp?: unknown;
        expires_in?: unknown;
      };
      const audienceMatches =
        tokenInfo.aud === googleClientId || tokenInfo.azp === googleClientId;
      const expiresIn = Number(tokenInfo.expires_in ?? 0);
      if (!audienceMatches || !Number.isFinite(expiresIn) || expiresIn <= 0) {
        throw new Error('Invalid tokeninfo audience or expiry');
      }

      userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: {
          Authorization: `Bearer ${payload.accessToken}`,
        },
      });
      if (!userInfoRes.ok) {
        throw new Error(`userinfo HTTP ${userInfoRes.status}`);
      }
      const userInfo = (await userInfoRes.json()) as {
        email?: unknown;
        email_verified?: unknown;
        name?: unknown;
      };
      if (
        typeof userInfo.email !== 'string' ||
        !userInfo.email.includes('@') ||
        !isVerifiedFlag(userInfo.email_verified)
      ) {
        throw new Error('Unverified Google email');
      }

      const email = userInfo.email.trim().toLowerCase();
      return {
        email,
        fullName: normalizeDisplayName(userInfo.name, email),
      };
    } catch {
      throw new AppError(
        401,
        'UNAUTHORIZED',
        'Xác thực Google thất bại hoặc phiên Google không hợp lệ',
      );
    }
  }

  try {
    const tokenInfoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(payload.idToken!)}`,
    );
    if (!tokenInfoRes.ok) {
      throw new Error(`tokeninfo HTTP ${tokenInfoRes.status}`);
    }
    const tokenInfo = (await tokenInfoRes.json()) as {
      aud?: unknown;
      exp?: unknown;
      email?: unknown;
      email_verified?: unknown;
      name?: unknown;
    };
    const expMs = Number(tokenInfo.exp ?? 0) * 1000;
    if (
      tokenInfo.aud !== googleClientId ||
      !Number.isFinite(expMs) ||
      expMs <= Date.now() ||
      typeof tokenInfo.email !== 'string' ||
      !tokenInfo.email.includes('@') ||
      !isVerifiedFlag(tokenInfo.email_verified)
    ) {
      throw new Error('Invalid idToken claims');
    }

    const email = tokenInfo.email.trim().toLowerCase();
    return {
      email,
      fullName: normalizeDisplayName(tokenInfo.name, email),
    };
  } catch {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Xác thực Google thất bại hoặc phiên Google không hợp lệ',
    );
  }
}

/**
 * Authentication routes (`FR-SYS-001` / `AC-SYS-01` + Real Google Student OAuth):
 * - POST /auth/login            Email + password login
 * - POST /auth/google           Verifies Google token with Google API (AUTHENTICATED or NEEDS_STUDENT_CODE)
 * - POST /auth/google/complete  First-time student code onboarding completion
 * - POST /auth/logout           Revokes the current Bearer token if present
 * - GET  /auth/me               Returns the active AuthUser profile
 */
export function createAuthRouter(options: CreateAuthRouterOptions = {}): Router {
  const store = options.store ?? ojtStore;
  const runtimeAccounts: SeedAuthAccount[] = structuredClone([
    ...(options.accounts ?? SEED_AUTH_ACCOUNTS),
  ]);
  const verifyGoogle: GoogleCredentialVerifier =
    options.verifyGoogleCredential ??
    ((payload) => verifyGoogleCredentialWithGoogleApi(payload, options.googleClientId));
  const pendingGoogleLogins = new Map<string, GooglePendingProfile>();
  const router = Router();
  const serverTime = () => toIsoPlus7(store.getNow());

  router.post('/auth/login', (req, res) => {
    const payload = LoginPayloadSchema.parse(req.body);
    const result = authenticateSeedAccount(payload.email, payload.password, runtimeAccounts);

    if (!result.ok) {
      if (result.reason === 'ACCOUNT_LOCKED') {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Tài khoản đã bị khóa, liên hệ Nhà trường',
        );
      }
      throw new AppError(
        401,
        'UNAUTHORIZED',
        'Email hoặc mật khẩu không đúng',
      );
    }

    const studentProfile =
      result.user.role === 'STUDENT'
        ? store.findStudentById(result.user.userId)
        : undefined;
    const user = studentProfile
      ? { ...result.user, studentProfile }
      : result.user;

    const token = issueAuthSession(user);
    const data: LoginResponseData = { token, user };
    sendSuccess(res, data, 200, serverTime());
  });

  router.post('/auth/google', async (req, res) => {
    const payload = GoogleLoginPayloadSchema.parse(req.body);
    const googleProfile = await verifyGoogle(payload);
    const existing = runtimeAccounts.find(
      (item) => item.email.toLowerCase() === googleProfile.email,
    );

    if (existing) {
      if (existing.isLocked) {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Tài khoản đã bị khóa, liên hệ Nhà trường',
        );
      }
      if (existing.role !== 'STUDENT') {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Đăng nhập bằng Google chỉ hỗ trợ tài khoản Sinh viên',
        );
      }

      const studentProfile = store.findStudentById(existing.userId);
      const user = toAuthUser(existing, studentProfile);
      const token = issueAuthSession(user);
      const data: GoogleLoginResponseData = {
        status: 'AUTHENTICATED',
        token,
        user,
      };
      sendSuccess(res, data, 200, serverTime());
      return;
    }

    const pendingToken = randomUUID();
    pendingGoogleLogins.set(pendingToken, googleProfile);
    const data: GoogleLoginResponseData = {
      status: 'NEEDS_STUDENT_CODE',
      pendingToken,
      googleProfile,
    };
    sendSuccess(res, data, 200, serverTime());
  });

  router.post('/auth/google/complete', async (req, res) => {
    const payload = GoogleCompleteOnboardingPayloadSchema.parse(req.body);
    const pending = pendingGoogleLogins.get(payload.pendingToken);
    if (!pending) {
      throw new AppError(
        401,
        'UNAUTHORIZED',
        'Phiên xác thực Google đã hết hạn, vui lòng đăng nhập lại',
      );
    }

    const studentCode = normalizeStudentCode(payload.studentCode);
    const duplicateAccount = runtimeAccounts.some(
      (item) =>
        item.studentCode?.toUpperCase() === studentCode ||
        item.userId === `SV_${studentCode}`,
    );
    const existingStudent = store.findStudentByCodeOrEmail(studentCode, pending.email);

    if (duplicateAccount || (existingStudent && existingStudent.studentCode.toUpperCase() === studentCode)) {
      throw new AppError(
        409,
        'CONFLICT_DUPLICATE_SUBMISSION',
        'Mã số sinh viên đã tồn tại trong hệ thống',
      );
    }

    const studentProfile = buildDefaultGoogleStudentProfile(
      pending,
      studentCode,
      payload.major,
    );
    const savedProfile = await store.registerGoogleStudent(studentProfile);

    const newAccount: SeedAuthAccount = {
      userId: savedProfile.id,
      role: 'STUDENT',
      displayName: savedProfile.fullName,
      email: savedProfile.email,
      password: randomUUID(),
      subtitle: `${savedProfile.studentCode} · Ngành ${savedProfile.major}`,
      major: savedProfile.major,
      studentCode: savedProfile.studentCode,
    };
    runtimeAccounts.push(newAccount);
    pendingGoogleLogins.delete(payload.pendingToken);

    const user = toAuthUser(newAccount, savedProfile);
    const token = issueAuthSession(user);
    const data: LoginResponseData = { token, user };
    sendSuccess(res, data, 200, serverTime());
  });

  router.post('/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      revokeAuthSession(token);
    }
    const data: LogoutResponseData = { loggedOut: true };
    sendSuccess(res, data, 200, serverTime());
  });

  router.get('/auth/me', requireRole(['STUDENT', 'COMPANY', 'ADMIN']), (req, res) => {
    const baseUser =
      req.authUser ??
      findAuthUserByIdentity(req.auth!.role, req.auth!.userId, runtimeAccounts);

    if (!baseUser) {
      throw new AppError(401, 'UNAUTHORIZED', 'Không tìm thấy thông tin tài khoản');
    }

    const studentProfile =
      baseUser.role === 'STUDENT'
        ? baseUser.studentProfile ?? store.findStudentById(baseUser.userId)
        : undefined;
    const user = studentProfile ? { ...baseUser, studentProfile } : baseUser;

    const data: AuthSessionData = { user };
    sendSuccess(res, data, 200, serverTime());
  });

  return router;
}

export const router = createAuthRouter();
export default router;
