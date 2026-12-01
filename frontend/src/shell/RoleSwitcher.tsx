import type { MajorCode, UserRole } from '@shared/contracts/ojt-contract';
import { Building2, GraduationCap, ShieldCheck } from 'lucide-react';
import type { AuthContext } from '../api/ojt-client';

export interface PersonaOption {
  id: string;
  role: UserRole;
  userId: string;
  label: string;
  shortLabel: string;
  major?: MajorCode;
}

export const DEFAULT_PERSONAS: PersonaOption[] = [
  {
    id: 'persona-sv',
    role: 'STUDENT',
    userId: 'SV_SE170001',
    label: 'SV SE170001 - KTPM',
    shortLabel: 'SV (KTPM)',
    major: 'KTPM',
  },
  {
    id: 'persona-dv',
    role: 'COMPANY',
    userId: 'COMP_FPT',
    label: 'ĐV FPT Software',
    shortLabel: 'ĐV',
  },
  {
    id: 'persona-admin',
    role: 'ADMIN',
    userId: 'ADMIN_01',
    label: 'Admin Nhà trường',
    shortLabel: 'Admin',
  },
];

export interface RoleSwitcherProps {
  value: AuthContext;
  onChange: (persona: PersonaOption) => void;
  personas?: PersonaOption[];
}

function getPersonaIcon(role: UserRole) {
  switch (role) {
    case 'STUDENT':
      return <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'COMPANY':
      return <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'ADMIN':
      return <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export function RoleSwitcher({
  value,
  onChange,
  personas = DEFAULT_PERSONAS,
}: RoleSwitcherProps) {
  return (
    <div
      role="group"
      aria-label="Chuyển đổi vai trò người dùng"
      className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 ring-1 ring-slate-200"
    >
      {personas.map((persona) => {
        const isActive =
          value.role === persona.role && value.userId === persona.userId;
        return (
          <button
            key={persona.id}
            type="button"
            onClick={() => onChange(persona)}
            aria-pressed={isActive}
            data-testid={`role-switch-${persona.role.toLowerCase()}`}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm ${
              isActive
                ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-indigo-200'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
            }`}
          >
            {getPersonaIcon(persona.role)}
            <span className="hidden md:inline">{persona.label}</span>
            <span className="md:hidden">{persona.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
