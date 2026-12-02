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
    // Seed student who has not applied yet — lets testers walk the NV1/NV2 submission flow.
    id: 'persona-sv-new',
    role: 'STUDENT',
    userId: 'SV_SE170005',
    label: 'SV SE170005 - KTPM',
    shortLabel: 'SV mới',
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
      className="role-switcher"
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
            className="role-option"
            title={persona.label}
          >
            {getPersonaIcon(persona.role)}
            <span className="role-label-full">{persona.label}</span>
            <span className="role-label-short">{persona.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
