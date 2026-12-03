import { randomUUID } from 'node:crypto';
import type {
  AccountSummary,
  AuthUser,
  CompanyProfile,
  MajorCode,
  StudentProfile,
  UserRole,
} from '../../../shared/contracts/ojt-contract.ts';
import type { SeedAuthAccount } from '../../../shared/seed/ojt-auth-accounts.ts';
import { AppError, toIsoPlus7 } from '../middleware/error-handler.ts';
import {
  burnPasswordCheck,
  generateTemporaryPassword,
  hashPassword,
  hashPasswordSync,
  verifyPassword,
} from './passwords.ts';

export interface AccountRecord {
  id: string;
  /** Identity used across the app: student id, company id, or admin id. Several accounts may share it. */
  userId: string;
  role: UserRole;
  email: string;
  displayName: string;
  subtitle?: string;
  major?: MajorCode;
  studentCode?: string;
  /** null = no password login (Google only, or waiting for the admin to issue one). */
  passwordHash: string | null;
  isLocked: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface AccountPersistence {
  loadAccounts(): Promise<AccountRecord[]>;
  saveAccount(account: AccountRecord): Promise<void>;
}

export type LoginCheck =
  | { ok: true; account: AccountRecord }
  | { ok: false; reason: 'INVALID_CREDENTIALS' | 'ACCOUNT_LOCKED' };

const now = () => toIsoPlus7(new Date());

export function toAccountSummary(a: AccountRecord): AccountSummary {
  return {
    id: a.id,
    userId: a.userId,
    role: a.role,
    email: a.email,
    displayName: a.displayName,
    ...(a.subtitle ? { subtitle: a.subtitle } : {}),
    hasPassword: a.passwordHash !== null,
    isLocked: a.isLocked,
    mustChangePassword: a.mustChangePassword,
    createdAt: a.createdAt,
    lastLoginAt: a.lastLoginAt,
  };
}

export function toSessionUser(a: AccountRecord, studentProfile?: StudentProfile): AuthUser {
  return {
    userId: a.userId,
    role: a.role,
    displayName: a.displayName,
    email: a.email,
    ...(a.subtitle ? { subtitle: a.subtitle } : {}),
    ...(a.major ? { major: a.major } : {}),
    ...(studentProfile ? { studentProfile } : {}),
    ...(a.mustChangePassword ? { mustChangePassword: true } : {}),
  };
}

// Demo accounts share one password: hash it once per process instead of once per account.
const demoHashes = new Map<string, string>();
function demoHash(password: string): string {
  let h = demoHashes.get(password);
  if (!h) {
    h = hashPasswordSync(password);
    demoHashes.set(password, h);
  }
  return h;
}

/**
 * Login accounts, separate from the OJT dataset. Writes go to the database (when attached)
 * before the in-memory copy changes, so a failed write never leaves a half-updated account.
 */
export class AccountStore {
  private accounts = new Map<string, AccountRecord>();
  private persistence: AccountPersistence | null = null;

  /** Demo/test accounts with the published demo password. Never use on a deployed server. */
  public static fromSeed(seed: ReadonlyArray<SeedAuthAccount>): AccountStore {
    const store = new AccountStore();
    for (const s of seed) store.putDemo(s);
    return store;
  }

  private putDemo(s: SeedAuthAccount): AccountRecord {
    const stamp = now();
    const record: AccountRecord = {
      id: `ACC_${s.userId}`,
      userId: s.userId,
      role: s.role,
      email: s.email.toLowerCase(),
      displayName: s.displayName,
      ...(s.subtitle ? { subtitle: s.subtitle } : {}),
      ...(s.major ? { major: s.major } : {}),
      ...(s.studentCode ? { studentCode: s.studentCode } : {}),
      passwordHash: demoHash(s.password),
      isLocked: Boolean(s.isLocked),
      mustChangePassword: false,
      createdAt: stamp,
      updatedAt: stamp,
      lastLoginAt: null,
    };
    this.accounts.set(record.id, record);
    return record;
  }

  public async attachPersistence(persistence: AccountPersistence): Promise<number> {
    const stored = await persistence.loadAccounts();
    this.accounts = new Map(stored.map((a) => [a.id, a]));
    this.persistence = persistence;
    return stored.length;
  }

  /** Writes demo accounts that are missing (by email) into an attached database. */
  public async seedDemoAccounts(seed: ReadonlyArray<SeedAuthAccount>): Promise<number> {
    let added = 0;
    for (const s of seed) {
      if (this.findByEmail(s.email)) continue;
      const record = this.putDemo(s);
      await this.persist(record);
      added += 1;
    }
    return added;
  }

  private async persist(record: AccountRecord): Promise<void> {
    if (!this.persistence) return;
    try {
      await this.persistence.saveAccount(record);
    } catch (err) {
      console.error('[ojt-backend] Failed to save account:', err);
      throw new AppError(503, 'INTERNAL_ERROR', 'Không lưu được tài khoản, vui lòng thử lại');
    }
  }

  private async commit(next: AccountRecord): Promise<AccountRecord> {
    await this.persist(next);
    this.accounts.set(next.id, next);
    return structuredClone(next);
  }

  public list(): AccountRecord[] {
    return [...this.accounts.values()].map((a) => structuredClone(a));
  }

  public get(id: string): AccountRecord | undefined {
    const a = this.accounts.get(id);
    return a ? structuredClone(a) : undefined;
  }

  public findByEmail(email: string): AccountRecord | undefined {
    const key = email.trim().toLowerCase();
    const a = [...this.accounts.values()].find((x) => x.email === key);
    return a ? structuredClone(a) : undefined;
  }

  public findByIdentity(role: UserRole, userId: string): AccountRecord | undefined {
    const a = [...this.accounts.values()].find((x) => x.role === role && x.userId === userId && !x.isLocked);
    return a ? structuredClone(a) : undefined;
  }

  public countActiveAdmins(): number {
    return [...this.accounts.values()].filter((a) => a.role === 'ADMIN' && !a.isLocked).length;
  }

  public async checkLogin(email: string, password: string): Promise<LoginCheck> {
    const account = this.findByEmail(email);
    if (!account || !account.passwordHash) {
      await burnPasswordCheck(password);
      return { ok: false, reason: 'INVALID_CREDENTIALS' };
    }
    if (!(await verifyPassword(password, account.passwordHash))) {
      return { ok: false, reason: 'INVALID_CREDENTIALS' };
    }
    if (account.isLocked) return { ok: false, reason: 'ACCOUNT_LOCKED' };
    return { ok: true, account };
  }

  public async recordLogin(id: string): Promise<void> {
    const a = this.accounts.get(id);
    if (!a) return;
    // Best effort: a failed timestamp write must not block the login.
    const next = { ...a, lastLoginAt: now() };
    try {
      await this.persistence?.saveAccount(next);
      this.accounts.set(id, next);
    } catch (err) {
      console.error('[ojt-backend] Failed to record login time:', err);
    }
  }

  public async create(input: {
    role: UserRole;
    userId: string;
    email: string;
    displayName: string;
    subtitle?: string;
    major?: MajorCode;
    studentCode?: string;
    password?: string | null;
    mustChangePassword?: boolean;
  }): Promise<AccountRecord> {
    const email = input.email.trim().toLowerCase();
    if (this.findByEmail(email)) {
      throw new AppError(409, 'CONFLICT_DUPLICATE_SUBMISSION', 'Email này đã có tài khoản');
    }
    const stamp = now();
    return this.commit({
      id: `ACC_${randomUUID()}`,
      userId: input.userId,
      role: input.role,
      email,
      displayName: input.displayName.trim(),
      ...(input.subtitle ? { subtitle: input.subtitle } : {}),
      ...(input.major ? { major: input.major } : {}),
      ...(input.studentCode ? { studentCode: input.studentCode } : {}),
      passwordHash: input.password ? await hashPassword(input.password) : null,
      isLocked: false,
      mustChangePassword: Boolean(input.mustChangePassword),
      createdAt: stamp,
      updatedAt: stamp,
      lastLoginAt: null,
    });
  }

  public async issueTemporaryPassword(id: string): Promise<{ account: AccountRecord; temporaryPassword: string }> {
    const a = this.requireAccount(id);
    const temporaryPassword = generateTemporaryPassword();
    const account = await this.commit({
      ...a,
      passwordHash: await hashPassword(temporaryPassword),
      mustChangePassword: true,
      updatedAt: now(),
    });
    return { account, temporaryPassword };
  }

  public async changePassword(id: string, currentPassword: string, newPassword: string): Promise<AccountRecord> {
    const a = this.requireAccount(id);
    if (!a.passwordHash || !(await verifyPassword(currentPassword, a.passwordHash))) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Mật khẩu hiện tại không đúng');
    }
    return this.commit({
      ...a,
      passwordHash: await hashPassword(newPassword),
      mustChangePassword: false,
      updatedAt: now(),
    });
  }

  public async update(id: string, patch: { isLocked?: boolean; displayName?: string }): Promise<AccountRecord> {
    const a = this.requireAccount(id);
    return this.commit({
      ...a,
      ...(patch.isLocked !== undefined ? { isLocked: patch.isLocked } : {}),
      ...(patch.displayName ? { displayName: patch.displayName.trim() } : {}),
      updatedAt: now(),
    });
  }

  private requireAccount(id: string): AccountRecord {
    const a = this.accounts.get(id);
    if (!a) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy tài khoản');
    return structuredClone(a);
  }

  /**
   * First start on a real database: makes sure there is an admin who can log in, and that every
   * partner company has an account the admin can hand a password to.
   * Returns the generated admin password when one had to be invented (print it once).
   */
  public async bootstrap(options: {
    adminEmail: string;
    adminPassword?: string;
    companies: ReadonlyArray<CompanyProfile>;
  }): Promise<{ generatedAdminPassword: string | null; createdCompanies: number }> {
    let generatedAdminPassword: string | null = null;
    if (this.countActiveAdmins() === 0) {
      const password = options.adminPassword?.trim() || generateTemporaryPassword(16);
      if (!options.adminPassword?.trim()) generatedAdminPassword = password;
      const existing = this.findByEmail(options.adminEmail);
      if (existing) {
        await this.commit({
          ...existing,
          role: 'ADMIN',
          isLocked: false,
          passwordHash: await hashPassword(password),
          mustChangePassword: generatedAdminPassword !== null,
          updatedAt: now(),
        });
      } else {
        await this.create({
          role: 'ADMIN',
          userId: 'ADMIN_01',
          email: options.adminEmail,
          displayName: 'Admin Nhà trường',
          subtitle: 'Phòng Quan hệ Doanh nghiệp & OJT',
          password,
          mustChangePassword: generatedAdminPassword !== null,
        });
      }
    }

    let createdCompanies = 0;
    for (const company of options.companies) {
      const hasAccount = [...this.accounts.values()].some((a) => a.role === 'COMPANY' && a.userId === company.id);
      if (hasAccount || this.findByEmail(company.contactEmail)) continue;
      await this.create({
        role: 'COMPANY',
        userId: company.id,
        email: company.contactEmail,
        displayName: company.name,
        subtitle: `${company.shortName} · Doanh nghiệp tiếp nhận`,
        password: null,
      });
      createdCompanies += 1;
    }
    return { generatedAdminPassword, createdCompanies };
  }
}
