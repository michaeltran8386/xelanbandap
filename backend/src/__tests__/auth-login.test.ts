import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_DEMO_PASSWORD } from '../../../shared/seed/ojt-auth-accounts.ts';
import { createFreshSeedClone, OJT_SEED_NOW } from '../../../shared/seed/ojt-seed-data.ts';
import { createApp } from '../core/app.ts';
import { clearAllAuthSessions } from '../middleware/auth-role.ts';
import { createAdminPlacementsRouter } from '../routes/admin-placements.routes.ts';
import { createApplicationsRouter } from '../routes/applications.routes.ts';
import { createPositionsRouter } from '../routes/positions.routes.ts';
import { OjtDatabase } from '../store/ojt-database.ts';

const TEST_GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

let store: OjtDatabase;
let app: Express;
let originalGoogleClientId: string | undefined;

function mockGoogleFetch(profile: {
  email: string;
  name: string;
  aud?: string;
  emailVerified?: boolean;
}) {
  const aud = profile.aud ?? TEST_GOOGLE_CLIENT_ID;
  const emailVerified = profile.emailVerified ?? true;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.startsWith('https://oauth2.googleapis.com/tokeninfo')) {
      return new Response(
        JSON.stringify({
          aud,
          expires_in: 3600,
          exp: Math.floor(Date.now() / 1000) + 3600,
          email: profile.email,
          email_verified: emailVerified,
          name: profile.name,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
      return new Response(
        JSON.stringify({
          email: profile.email,
          email_verified: emailVerified,
          name: profile.name,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify({ error: 'unexpected fetch' }), { status: 404 });
  });
}

beforeEach(() => {
  originalGoogleClientId = process.env.GOOGLE_CLIENT_ID;
  process.env.GOOGLE_CLIENT_ID = TEST_GOOGLE_CLIENT_ID;
  clearAllAuthSessions();
  store = new OjtDatabase(createFreshSeedClone());
  store.setNow(new Date(OJT_SEED_NOW));
  app = createApp({
    store,
    routers: [
      createPositionsRouter(store),
      createApplicationsRouter(store),
      createAdminPlacementsRouter(store),
    ],
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  clearAllAuthSessions();
  if (originalGoogleClientId === undefined) {
    delete process.env.GOOGLE_CLIENT_ID;
  } else {
    process.env.GOOGLE_CLIENT_ID = originalGoogleClientId;
  }
});

describe('FR-SYS-001 & AC-SYS-01: Authentication & role routing', () => {
  it('logs in STUDENT, COMPANY, and ADMIN accounts with email and password', async () => {
    const cases = [
      {
        email: 'khoinmse170001@fpt.edu.vn',
        expectedRole: 'STUDENT',
        expectedUserId: 'SV_SE170001',
      },
      {
        email: 'ojt-hr@fpt.com',
        expectedRole: 'COMPANY',
        expectedUserId: 'COMP_FPT',
      },
      {
        email: 'admin@fpt.edu.vn',
        expectedRole: 'ADMIN',
        expectedUserId: 'ADMIN_01',
      },
    ] as const;

    for (const c of cases) {
      const res = await request(app).post('/api/auth/login').send({
        email: c.email,
        password: DEFAULT_DEMO_PASSWORD,
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(typeof res.body.data.token).toBe('string');
      expect(res.body.data.user).toMatchObject({
        role: c.expectedRole,
        userId: c.expectedUserId,
        email: c.email,
      });

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${res.body.data.token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.role).toBe(c.expectedRole);
      expect(meRes.body.data.user.userId).toBe(c.expectedUserId);
    }
  });

  it('rejects wrong email or password with 401 and exact SRS message', async () => {
    const wrongPass = await request(app).post('/api/auth/login').send({
      email: 'khoinmse170001@fpt.edu.vn',
      password: 'wrong-password',
    });
    expect(wrongPass.status).toBe(401);
    expect(wrongPass.body.error).toMatchObject({
      code: 'UNAUTHORIZED',
      message: 'Email hoặc mật khẩu không đúng',
    });

    const unknownEmail = await request(app).post('/api/auth/login').send({
      email: 'nobody@fpt.edu.vn',
      password: DEFAULT_DEMO_PASSWORD,
    });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error.message).toBe('Email hoặc mật khẩu không đúng');
  });

  it('rejects locked accounts with 403 and exact SRS message', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'locked@fpt.edu.vn',
      password: DEFAULT_DEMO_PASSWORD,
    });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatchObject({
      code: 'FORBIDDEN',
      message: 'Tài khoản đã bị khóa, liên hệ Nhà trường',
    });
  });

  it('enforces Bearer token RBAC across roles and invalidates token on logout', async () => {
    const companyLogin = await request(app).post('/api/auth/login').send({
      email: 'ojt-hr@fpt.com',
      password: DEFAULT_DEMO_PASSWORD,
    });
    const companyToken = companyLogin.body.data.token as string;

    const posRes = await request(app)
      .get('/api/positions')
      .set('Authorization', `Bearer ${companyToken}`);
    expect(posRes.status).toBe(200);
    expect(posRes.body.data.every((p: { companyId: string }) => p.companyId === 'COMP_FPT')).toBe(
      true,
    );

    const adminRes = await request(app)
      .get('/api/admin/overview?periodId=PER_2026_W49')
      .set('Authorization', `Bearer ${companyToken}`);
    expect(adminRes.status).toBe(403);
    expect(adminRes.body.error.code).toBe('UNAUTHORIZED_ROLE');

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${companyToken}`);
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data).toEqual({ loggedOut: true });

    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${companyToken}`);
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('Real Google OAuth Verification & First-Time MSSV Onboarding', () => {
  it('rejects missing GOOGLE_CLIENT_ID, spoofed email payloads, and mismatched Google audience', async () => {
    // 1. Client cannot spoof email/fullName directly without a real token
    const spoofRes = await request(app).post('/api/auth/google').send({
      email: 'tanlmse180099@gmail.com',
      fullName: 'Fake User',
    });
    expect(spoofRes.status).toBe(400);

    // 2. Missing GOOGLE_CLIENT_ID fails loudly with 500
    delete process.env.GOOGLE_CLIENT_ID;
    const missingEnvRes = await request(app).post('/api/auth/google').send({
      accessToken: 'real-access-token',
    });
    expect(missingEnvRes.status).toBe(500);
    expect(missingEnvRes.body.error.message).toContain('GOOGLE_CLIENT_ID');

    // 3. Token issued for a different Google Client ID is rejected with 401
    process.env.GOOGLE_CLIENT_ID = TEST_GOOGLE_CLIENT_ID;
    mockGoogleFetch({
      email: 'tanlmse180099@gmail.com',
      name: 'Lê Minh Tân',
      aud: 'other-client-id.apps.googleusercontent.com',
    });
    const wrongAudRes = await request(app).post('/api/auth/google').send({
      accessToken: 'foreign-token',
    });
    expect(wrongAudRes.status).toBe(401);
    expect(wrongAudRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('requires MSSV on first verified Google login, prevents duplicates, and signs in directly afterwards', async () => {
    mockGoogleFetch({
      email: 'tanlmse180099@gmail.com',
      name: 'Lê Minh Tân',
    });

    // 1. First-time Google sign-in returns NEEDS_STUDENT_CODE
    const firstRes = await request(app).post('/api/auth/google').send({
      accessToken: 'google-access-token-1',
    });
    expect(firstRes.status).toBe(200);
    expect(firstRes.body.data.status).toBe('NEEDS_STUDENT_CODE');
    const pendingToken = firstRes.body.data.pendingToken as string;
    expect(firstRes.body.data.googleProfile).toEqual({
      email: 'tanlmse180099@gmail.com',
      fullName: 'Lê Minh Tân',
    });

    // 2. Rejects duplicate studentCode already owned by a seed student
    const dupRes = await request(app).post('/api/auth/google/complete').send({
      pendingToken,
      studentCode: 'SE170001',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.message).toBe('Mã số sinh viên đã tồn tại trong hệ thống');

    // 3. Completing onboarding with a new MSSV creates StudentProfile & logs in
    const completeRes = await request(app).post('/api/auth/google/complete').send({
      pendingToken,
      studentCode: 'se180099',
      major: 'KTPM',
    });
    expect(completeRes.status).toBe(200);
    const token1 = completeRes.body.data.token as string;
    expect(completeRes.body.data.user).toMatchObject({
      userId: 'SV_SE180099',
      role: 'STUDENT',
      displayName: 'Lê Minh Tân',
      email: 'tanlmse180099@gmail.com',
      major: 'KTPM',
      studentProfile: {
        id: 'SV_SE180099',
        studentCode: 'SE180099',
        major: 'KTPM',
      },
    });

    const posRes = await request(app)
      .get('/api/positions')
      .set('Authorization', `Bearer ${token1}`);
    expect(posRes.status).toBe(200);

    // 4. Logout and sign in a second time with the same Google account -> skips MSSV form
    await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token1}`);

    const secondRes = await request(app).post('/api/auth/google').send({
      accessToken: 'google-access-token-2',
    });
    expect(secondRes.status).toBe(200);
    expect(secondRes.body.data.status).toBe('AUTHENTICATED');
    expect(secondRes.body.data.user.userId).toBe('SV_SE180099');
    expect(secondRes.body.data.user.studentProfile.studentCode).toBe('SE180099');
  });

  it('rejects non-student accounts from Google Sign-In and supports verified idToken', async () => {
    mockGoogleFetch({
      email: 'ojt-hr@fpt.com',
      name: 'FPT HR',
    });
    const companyRes = await request(app).post('/api/auth/google').send({
      accessToken: 'company-access-token',
    });
    expect(companyRes.status).toBe(403);
    expect(companyRes.body.error.message).toBe(
      'Đăng nhập bằng Google chỉ hỗ trợ tài khoản Sinh viên',
    );

    vi.restoreAllMocks();
    mockGoogleFetch({
      email: 'khoinmse170001@fpt.edu.vn',
      name: 'Nguyễn Minh Khôi',
    });
    const idTokenRes = await request(app).post('/api/auth/google').send({
      idToken: 'verified-google-id-token',
    });
    expect(idTokenRes.status).toBe(200);
    expect(idTokenRes.body.data.status).toBe('AUTHENTICATED');
    expect(idTokenRes.body.data.user.userId).toBe('SV_SE170001');
  });
});
