import type {
  CompanyProfile,
  MajorCode,
  OjtSeedDataset,
  StudentProfile,
} from '../contracts/ojt-contract.ts';
import { OjtDatasetSchema } from '../contracts/ojt-contract.ts';
import type { SeedAuthAccount } from './ojt-auth-accounts.ts';

/**
 * "starter" profile: a clean system with 1 school admin, 5 companies and 5 students and nothing
 * else (no period, position, application or notification). Chosen with SEED_PROFILE=starter and
 * only applied to an empty database.
 *
 * Every account uses STARTER_PASSWORD. It is weak on purpose for a closed demo: change it
 * (or reset it from the Accounts tab) before real users get access.
 */
export const STARTER_PASSWORD = '123456';

const COMPANIES: CompanyProfile[] = [
  { id: 'COMP_DN01', name: 'Doanh nghiệp 01', shortName: 'DN01', industry: 'Chưa cập nhật', address: 'Chưa cập nhật', contactEmail: 'dn01@ojt.vn' },
  { id: 'COMP_DN02', name: 'Doanh nghiệp 02', shortName: 'DN02', industry: 'Chưa cập nhật', address: 'Chưa cập nhật', contactEmail: 'dn02@ojt.vn' },
  { id: 'COMP_DN03', name: 'Doanh nghiệp 03', shortName: 'DN03', industry: 'Chưa cập nhật', address: 'Chưa cập nhật', contactEmail: 'dn03@ojt.vn' },
  { id: 'COMP_DN04', name: 'Doanh nghiệp 04', shortName: 'DN04', industry: 'Chưa cập nhật', address: 'Chưa cập nhật', contactEmail: 'dn04@ojt.vn' },
  {
    id: 'COMP_FA',
    name: 'FPT Academy (FAcademy)',
    shortName: 'FAcademy',
    industry: 'Đào tạo & Thực tập nội bộ FPT',
    address: 'Chưa cập nhật',
    contactEmail: 'facademy@ojt.vn',
    isSchoolFallback: true,
  },
];

const STUDENT_ROWS: Array<{ code: string; name: string; major: MajorCode }> = [
  { code: 'SE180001', name: 'Sinh viên 01', major: 'KTPM' },
  { code: 'SE180002', name: 'Sinh viên 02', major: 'KTPM' },
  { code: 'IA180003', name: 'Sinh viên 03', major: 'ATTT' },
  { code: 'IA180004', name: 'Sinh viên 04', major: 'ATTT' },
  { code: 'AI180005', name: 'Sinh viên 05', major: 'AI' },
];

// Profiles must be complete to apply (phone, GPA, PDF CV); these are placeholders to edit later.
const STUDENTS: StudentProfile[] = STUDENT_ROWS.map((row, i) => ({
  id: `SV_${row.code}`,
  studentCode: row.code,
  fullName: row.name,
  major: row.major,
  email: `sv${String(i + 1).padStart(2, '0')}@fpt.edu.vn`,
  phone: '0900000000',
  gpa: 3.0,
  cvFileName: `CV_${row.code}.pdf`,
  cvFileUrl: `/assets/cv/CV_${row.code}.pdf`,
  cvSizeBytes: 200_000,
  skills: [],
}));

export function createStarterDataset(): OjtSeedDataset {
  return OjtDatasetSchema.parse({
    periods: [],
    students: structuredClone(STUDENTS),
    companies: structuredClone(COMPANIES),
    positions: [],
    applications: [],
    interviews: [],
    invitations: [],
    placements: [],
    notifications: [],
  }) as OjtSeedDataset;
}

export const STARTER_ACCOUNTS: ReadonlyArray<SeedAuthAccount> = [
  {
    userId: 'ADMIN_01',
    role: 'ADMIN',
    displayName: 'Admin Nhà trường',
    email: 'admin@fpt.edu.vn',
    password: STARTER_PASSWORD,
    subtitle: 'Phòng Quan hệ Doanh nghiệp & OJT',
  },
  ...COMPANIES.map((c): SeedAuthAccount => ({
    userId: c.id,
    role: 'COMPANY',
    displayName: c.name,
    email: c.contactEmail,
    password: STARTER_PASSWORD,
    subtitle: `${c.shortName} · Doanh nghiệp tiếp nhận`,
  })),
  ...STUDENTS.map((s): SeedAuthAccount => ({
    userId: s.id,
    role: 'STUDENT',
    displayName: s.fullName,
    email: s.email,
    password: STARTER_PASSWORD,
    subtitle: `${s.studentCode} · Ngành ${s.major}`,
    major: s.major,
    studentCode: s.studentCode,
  })),
];
