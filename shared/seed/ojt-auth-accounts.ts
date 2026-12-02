import type {
  AuthUser,
  GooglePendingProfile,
  MajorCode,
  StudentProfile,
  UserRole,
} from '../contracts/ojt-contract.ts';
import { INITIAL_OJT_SEED } from './ojt-seed-data.ts';

export interface SeedAuthAccount {
  userId: string;
  role: UserRole;
  displayName: string;
  email: string;
  password: string;
  subtitle?: string;
  major?: MajorCode;
  studentCode?: string;
  isLocked?: boolean;
}

export interface DemoLoginPreset {
  userId: string;
  role: UserRole;
  displayName: string;
  email: string;
  password: string;
  subtitle: string;
}

export const DEFAULT_DEMO_PASSWORD = 'Ojt@2026';

const STUDENT_ACCOUNTS: SeedAuthAccount[] = INITIAL_OJT_SEED.students.map((student) => ({
  userId: student.id,
  role: 'STUDENT',
  displayName: student.fullName,
  email: student.email.toLowerCase(),
  password: DEFAULT_DEMO_PASSWORD,
  subtitle: `${student.studentCode} · Ngành ${student.major}`,
  major: student.major,
  studentCode: student.studentCode,
}));

const COMPANY_ACCOUNTS: SeedAuthAccount[] = INITIAL_OJT_SEED.companies.map((company) => ({
  userId: company.id,
  role: 'COMPANY',
  displayName: company.name,
  email: company.contactEmail.toLowerCase(),
  password: DEFAULT_DEMO_PASSWORD,
  subtitle: `${company.shortName} · Doanh nghiệp tiếp nhận`,
}));

const ADMIN_ACCOUNTS: SeedAuthAccount[] = [
  {
    userId: 'ADMIN_01',
    role: 'ADMIN',
    displayName: 'Admin Nhà trường',
    email: 'admin@fpt.edu.vn',
    password: DEFAULT_DEMO_PASSWORD,
    subtitle: 'Phòng Quan hệ Doanh nghiệp & OJT',
  },
];

const LOCKED_TEST_ACCOUNTS: SeedAuthAccount[] = [
  {
    userId: 'SV_LOCKED_01',
    role: 'STUDENT',
    displayName: 'Tài khoản đã khóa',
    email: 'locked@fpt.edu.vn',
    password: DEFAULT_DEMO_PASSWORD,
    subtitle: 'Tài khoản bị khóa kiểm thử',
    major: 'KTPM',
    isLocked: true,
  },
];

export const SEED_AUTH_ACCOUNTS: ReadonlyArray<SeedAuthAccount> = [
  ...STUDENT_ACCOUNTS,
  ...COMPANY_ACCOUNTS,
  ...ADMIN_ACCOUNTS,
  ...LOCKED_TEST_ACCOUNTS,
];

export const DEMO_LOGIN_PRESETS: ReadonlyArray<DemoLoginPreset> = [
  {
    userId: 'SV_SE170001',
    role: 'STUDENT',
    displayName: 'Nguyễn Minh Khôi',
    email: 'khoinmse170001@fpt.edu.vn',
    password: DEFAULT_DEMO_PASSWORD,
    subtitle: 'SV đã nộp NV1/NV2 · KTPM',
  },
  {
    userId: 'SV_SE170005',
    role: 'STUDENT',
    displayName: 'Đỗ Quốc Bảo',
    email: 'baodqse170005@fpt.edu.vn',
    password: DEFAULT_DEMO_PASSWORD,
    subtitle: 'SV chưa ứng tuyển · KTPM',
  },
  {
    userId: 'COMP_FPT',
    role: 'COMPANY',
    displayName: 'FPT Software',
    email: 'ojt-hr@fpt.com',
    password: DEFAULT_DEMO_PASSWORD,
    subtitle: 'Doanh nghiệp tiếp nhận',
  },
  {
    userId: 'ADMIN_01',
    role: 'ADMIN',
    displayName: 'Admin Nhà trường',
    email: 'admin@fpt.edu.vn',
    password: DEFAULT_DEMO_PASSWORD,
    subtitle: 'Điều phối & Quản trị OJT',
  },
];

export function normalizeStudentCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function inferMajorFromStudentCode(studentCode: string): MajorCode {
  const code = normalizeStudentCode(studentCode);
  if (code.startsWith('IA')) return 'ATTT';
  if (code.startsWith('AI')) return 'AI';
  return 'KTPM';
}

export function buildDefaultGoogleStudentProfile(
  profile: GooglePendingProfile,
  rawStudentCode: string,
  majorOverride?: MajorCode,
): StudentProfile {
  const studentCode = normalizeStudentCode(rawStudentCode);
  const major = majorOverride ?? inferMajorFromStudentCode(studentCode);
  return {
    id: `SV_${studentCode}`,
    studentCode,
    fullName: profile.fullName.trim(),
    major,
    email: profile.email.trim().toLowerCase(),
    phone: '0900000000',
    gpa: 3.0,
    cvFileName: `CV_${studentCode}.pdf`,
    cvFileUrl: `/assets/cv/CV_${studentCode}.pdf`,
    cvSizeBytes: 250_000,
    skills: [],
  };
}

export function toAuthUser(
  account: SeedAuthAccount,
  studentProfile?: StudentProfile,
): AuthUser {
  return {
    userId: account.userId,
    role: account.role,
    displayName: account.displayName,
    email: account.email,
    ...(account.subtitle ? { subtitle: account.subtitle } : {}),
    ...(account.major ? { major: account.major } : {}),
    ...(studentProfile ? { studentProfile } : {}),
  };
}

export type AuthenticateAccountResult =
  | { ok: true; user: AuthUser }
  | { ok: false; reason: 'INVALID_CREDENTIALS' | 'ACCOUNT_LOCKED' };

export function authenticateSeedAccount(
  email: string,
  password: string,
  accounts: ReadonlyArray<SeedAuthAccount> = SEED_AUTH_ACCOUNTS,
): AuthenticateAccountResult {
  const normalizedEmail = email.trim().toLowerCase();
  const account = accounts.find((item) => item.email.toLowerCase() === normalizedEmail);
  if (!account || account.password !== password) {
    return { ok: false, reason: 'INVALID_CREDENTIALS' };
  }
  if (account.isLocked) {
    return { ok: false, reason: 'ACCOUNT_LOCKED' };
  }
  return { ok: true, user: toAuthUser(account) };
}

export function findAuthUserByIdentity(
  role: UserRole,
  userId: string,
  accounts: ReadonlyArray<SeedAuthAccount> = SEED_AUTH_ACCOUNTS,
): AuthUser | null {
  const found = accounts.find((item) => item.role === role && item.userId === userId && !item.isLocked);
  return found ? toAuthUser(found) : null;
}

