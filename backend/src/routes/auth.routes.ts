import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import {
  ChangePasswordPayloadSchema,
  CreateAccountPayloadSchema,
  GoogleCompleteOnboardingPayloadSchema,
  GoogleLoginPayloadSchema,
  LoginPayloadSchema,
  UpdateAccountPayloadSchema,
  type AccountCredentialResult,
  type AccountSummary,
  type AuthSessionData,
  type GoogleLoginPayload,
  type GoogleLoginResponseData,
  type GooglePendingProfile,
  type LoginResponseData,
  type LogoutResponseData,
  type StudentProfile,
} from '../../../shared/contracts/ojt-contract.ts';
import {
  buildDefaultGoogleStudentProfile,
  normalizeStudentCode,
  SEED_AUTH_ACCOUNTS,
  type SeedAuthAccount,
} from '../../../shared/seed/ojt-auth-accounts.ts';
import {
  extractBearerToken,
  issueAuthSession,
  requireRole,
  revokeAuthSession,
  revokeSessionsForEmail,
} from '../middleware/auth-role.ts';
import { LoginThrottle } from '../middleware/login-throttle.ts';
import {
  AccountStore,
  toAccountSummary,
  toSessionUser,
  type AccountRecord,
} from '../store/account-store.ts';
import { AppError, sendSuccess, toIsoPlus7 } from '../middleware/error-handler.ts';
import { OjtDatabase, ojtStore } from '../store/ojt-database.ts';

export type GoogleCredentialVerifier = (
  payload: GoogleLoginPayload,
) => Promise<GooglePendingProfile>;

export interface CreateAuthRouterOptions {
  store?: OjtDatabase;
  /** Login accounts. A plain array builds an in-memory demo store (tests, in-memory mode). */
  accounts?: AccountStore | ReadonlyArray<SeedAuthAccount>;
  throttle?: LoginThrottle;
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
 * Authentication & account routes (`FR-SYS-001` / `AC-SYS-01` + Google Student OAuth):
 * - POST  /auth/login                         Email + password (scrypt hashes, throttled)
 * - POST  /auth/google                        Verifies Google token (AUTHENTICATED or NEEDS_STUDENT_CODE)
 * - POST  /auth/google/complete               First-time student code onboarding completion
 * - POST  /auth/change-password               Any signed-in user; ends other sessions, returns a new token
 * - POST  /auth/logout                        Revokes the current Bearer token if present
 * - GET   /auth/me                            Returns the active AuthUser profile
 * - GET   /admin/accounts                     ADMIN; list accounts (never hashes)
 * - POST  /admin/accounts                     ADMIN; create ADMIN / COMPANY / STUDENT login, temp password
 * - POST  /admin/accounts/:id/reset-password  ADMIN; new temp password, signs the account out
 * - PATCH /admin/accounts/:id                 ADMIN; lock / unlock / rename
 */
export function createAuthRouter(options: CreateAuthRouterOptions = {}): Router {
  const store = options.store ?? ojtStore;
  const accounts =
    options.accounts instanceof AccountStore
      ? options.accounts
      : AccountStore.fromSeed(options.accounts ?? SEED_AUTH_ACCOUNTS);
  const throttle = options.throttle ?? new LoginThrottle();
  const verifyGoogle: GoogleCredentialVerifier =
    options.verifyGoogleCredential ??
    ((payload) => verifyGoogleCredentialWithGoogleApi(payload, options.googleClientId));
  const pendingGoogleLogins = new Map<string, GooglePendingProfile>();
  const router = Router();
  const serverTime = () => toIsoPlus7(store.getNow());

  const sessionUserFor = (account: AccountRecord) =>
    toSessionUser(account, account.role === 'STUDENT' ? store.findStudentById(account.userId) : undefined);

  const studentAccountFields = (student: StudentProfile) => ({
    role: 'STUDENT' as const,
    userId: student.id,
    email: student.email,
    displayName: student.fullName,
    subtitle: `${student.studentCode} · Ngành ${student.major}`,
    major: student.major,
    studentCode: student.studentCode,
  });

  router.post('/auth/login', async (req, res) => {
    const payload = LoginPayloadSchema.parse(req.body);
    const ip = req.ip ?? 'unknown';
    throttle.assertAllowed(payload.email, ip);
    const result = await accounts.checkLogin(payload.email, payload.password);

    if (!result.ok) {
      if (result.reason === 'ACCOUNT_LOCKED') {
        throw new AppError(403, 'FORBIDDEN', 'Tài khoản đã bị khóa, liên hệ Nhà trường');
      }
      throttle.recordFailure(payload.email, ip);
      throw new AppError(401, 'UNAUTHORIZED', 'Email hoặc mật khẩu không đúng');
    }

    throttle.recordSuccess(payload.email);
    await accounts.recordLogin(result.account.id);
    const user = sessionUserFor(result.account);
    const token = issueAuthSession(user);
    const data: LoginResponseData = { token, user };
    sendSuccess(res, data, 200, serverTime());
  });

  router.post('/auth/google', async (req, res) => {
    const payload = GoogleLoginPayloadSchema.parse(req.body);
    const googleProfile = await verifyGoogle(payload);
    let existing = accounts.findByEmail(googleProfile.email);
    if (!existing) {
      // Students the school imported (or onboarded before) have a profile but maybe no account yet.
      const stored = store.findStudentByCodeOrEmail('', googleProfile.email);
      if (stored) existing = await accounts.create(studentAccountFields(stored));
    }

    if (existing) {
      if (existing.isLocked) {
        throw new AppError(403, 'FORBIDDEN', 'Tài khoản đã bị khóa, liên hệ Nhà trường');
      }
      if (existing.role !== 'STUDENT') {
        throw new AppError(403, 'FORBIDDEN', 'Đăng nhập bằng Google chỉ hỗ trợ tài khoản Sinh viên');
      }
      await accounts.recordLogin(existing.id);
      const user = sessionUserFor(existing);
      const token = issueAuthSession(user);
      const data: GoogleLoginResponseData = { status: 'AUTHENTICATED', token, user };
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
      throw new AppError(401, 'UNAUTHORIZED', 'Phiên xác thực Google đã hết hạn, vui lòng đăng nhập lại');
    }

    const studentCode = normalizeStudentCode(payload.studentCode);
    const duplicateAccount = accounts
      .list()
      .some((a) => a.studentCode?.toUpperCase() === studentCode || a.userId === `SV_${studentCode}`);
    const existingStudent = store.findStudentByCodeOrEmail(studentCode, pending.email);
    if (duplicateAccount || (existingStudent && existingStudent.studentCode.toUpperCase() === studentCode)) {
      throw new AppError(409, 'CONFLICT_DUPLICATE_SUBMISSION', 'Mã số sinh viên đã tồn tại trong hệ thống');
    }

    const studentProfile = buildDefaultGoogleStudentProfile(pending, studentCode, payload.major);
    const savedProfile = await store.registerGoogleStudent(studentProfile);
    const account = await accounts.create(studentAccountFields(savedProfile));
    pendingGoogleLogins.delete(payload.pendingToken);

    const user = toSessionUser(account, savedProfile);
    const token = issueAuthSession(user);
    const data: LoginResponseData = { token, user };
    sendSuccess(res, data, 200, serverTime());
  });

  router.post('/auth/change-password', requireRole(['STUDENT', 'COMPANY', 'ADMIN']), async (req, res) => {
    const payload = ChangePasswordPayloadSchema.parse(req.body);
    const email = req.authUser?.email;
    const account = email ? accounts.findByEmail(email) : undefined;
    if (!account) {
      throw new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập bằng tài khoản có mật khẩu');
    }
    const updated = await accounts.changePassword(account.id, payload.currentPassword, payload.newPassword);
    // Every other device signs in again with the new password; this one gets a fresh token.
    revokeSessionsForEmail(updated.email);
    const user = sessionUserFor(updated);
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
    const account = req.authUser ? undefined : accounts.findByIdentity(req.auth!.role, req.auth!.userId);
    const baseUser = req.authUser ?? (account ? toSessionUser(account) : null);
    if (!baseUser) {
      throw new AppError(401, 'UNAUTHORIZED', 'Không tìm thấy thông tin tài khoản');
    }

    const studentProfile =
      baseUser.role === 'STUDENT'
        ? store.findStudentById(baseUser.userId) ?? baseUser.studentProfile
        : undefined;
    const user = studentProfile ? { ...baseUser, studentProfile } : baseUser;

    const data: AuthSessionData = { user };
    sendSuccess(res, data, 200, serverTime());
  });

  // ---- Admin account management ------------------------------------------

  router.get('/admin/accounts', requireRole(['ADMIN']), (_req, res) => {
    const data: AccountSummary[] = accounts
      .list()
      .sort((a, b) => a.role.localeCompare(b.role) || a.email.localeCompare(b.email))
      .map(toAccountSummary);
    sendSuccess(res, data, 200, serverTime());
  });

  router.post('/admin/accounts', requireRole(['ADMIN']), async (req, res) => {
    const payload = CreateAccountPayloadSchema.parse(req.body);
    const snapshot = store.getSnapshot();
    let identity: { userId: string; subtitle?: string; major?: StudentProfile['major']; studentCode?: string };
    if (payload.role === 'COMPANY') {
      const company = snapshot.companies.find((c) => c.id === payload.linkedId);
      if (!company) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy doanh nghiệp');
      identity = { userId: company.id, subtitle: `${company.shortName} · Doanh nghiệp tiếp nhận` };
    } else if (payload.role === 'STUDENT') {
      const student = snapshot.students.find((s) => s.id === payload.linkedId);
      if (!student) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy sinh viên');
      identity = {
        userId: student.id,
        subtitle: `${student.studentCode} · Ngành ${student.major}`,
        major: student.major,
        studentCode: student.studentCode,
      };
    } else {
      // Admins act as the school office: notifications for the school are addressed to ADMIN_01.
      identity = { userId: 'ADMIN_01', subtitle: 'Phòng Quan hệ Doanh nghiệp & OJT' };
    }

    const created = await accounts.create({
      role: payload.role,
      email: payload.email,
      displayName: payload.displayName,
      ...identity,
      password: null,
    });
    const { account, temporaryPassword } = await accounts.issueTemporaryPassword(created.id);
    const data: AccountCredentialResult = { account: toAccountSummary(account), temporaryPassword };
    sendSuccess(res, data, 201, serverTime());
  });

  router.post('/admin/accounts/:id/reset-password', requireRole(['ADMIN']), async (req, res) => {
    const id = String(req.params.id ?? '').trim();
    const { account, temporaryPassword } = await accounts.issueTemporaryPassword(id);
    revokeSessionsForEmail(account.email);
    const data: AccountCredentialResult = { account: toAccountSummary(account), temporaryPassword };
    sendSuccess(res, data, 200, serverTime());
  });

  router.patch('/admin/accounts/:id', requireRole(['ADMIN']), async (req, res) => {
    const id = String(req.params.id ?? '').trim();
    const payload = UpdateAccountPayloadSchema.parse(req.body);
    const target = accounts.get(id);
    if (!target) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy tài khoản');
    if (payload.isLocked) {
      if (target.email === req.authUser?.email?.toLowerCase()) {
        throw new AppError(400, 'BAD_REQUEST', 'Không thể tự khóa tài khoản đang đăng nhập');
      }
      if (target.role === 'ADMIN' && !target.isLocked && accounts.countActiveAdmins() <= 1) {
        throw new AppError(400, 'BAD_REQUEST', 'Cần giữ ít nhất một tài khoản Admin đang hoạt động');
      }
    }
    const updated = await accounts.update(id, payload);
    if (payload.isLocked) revokeSessionsForEmail(updated.email);
    sendSuccess(res, toAccountSummary(updated), 200, serverTime());
  });

  return router;
}

export const router = createAuthRouter();
export default router;
