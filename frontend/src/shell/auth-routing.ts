import type { UserRole } from '@shared/contracts/ojt-contract';

export const LOGIN_PATH = '/login';

export const ROLE_HOME_PATH: Record<UserRole, string> = {
  STUDENT: '/student',
  COMPANY: '/company',
  ADMIN: '/admin',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  STUDENT: 'Sinh viên',
  COMPANY: 'Doanh nghiệp',
  ADMIN: 'Nhà trường (Admin)',
};

export function normalizePathname(pathname: string): string {
  const trimmed = pathname.trim();
  if (!trimmed || trimmed === '/') return '/';
  return trimmed.replace(/\/+$/, '') || '/';
}

export function resolveAuthorizedPath(currentPath: string, role: UserRole | null): string {
  const normalized = normalizePathname(currentPath);
  if (!role) return LOGIN_PATH;
  const home = ROLE_HOME_PATH[role];
  return normalized === home ? home : home;
}

export function getBrowserPathname(): string {
  if (typeof window === 'undefined') return LOGIN_PATH;
  return normalizePathname(window.location.pathname);
}

export function navigateToPath(path: string, replace = false): void {
  if (typeof window === 'undefined') return;
  const target = normalizePathname(path);
  const current = normalizePathname(window.location.pathname);
  if (current === target) return;
  if (replace) {
    window.history.replaceState(null, '', target);
  } else {
    window.history.pushState(null, '', target);
  }
}

