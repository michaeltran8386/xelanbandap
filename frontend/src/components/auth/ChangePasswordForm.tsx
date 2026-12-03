import { PasswordSchema } from '@shared/contracts/ojt-contract';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ojtApiClient } from '../../api/ojt-client';

export interface ChangePasswordFormProps {
  /** Wording for a temporary password issued by the school. */
  temporary?: boolean;
  onDone: () => void;
  onCancel?: () => void;
}

const RULES: Array<{ label: string; test: (v: string) => boolean }> = [
  { label: 'Ít nhất 8 ký tự', test: (v) => v.length >= 8 },
  { label: 'Có chữ cái', test: (v) => /[A-Za-z]/.test(v) },
  { label: 'Có chữ số', test: (v) => /\d/.test(v) },
];

export function ChangePasswordForm({ temporary = false, onDone, onCancel }: ChangePasswordFormProps) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field: 'current' | 'next' | 'confirm' | 'form'; message: string } | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!current) return setError({ field: 'current', message: 'Vui lòng nhập mật khẩu hiện tại.' });
    const strength = PasswordSchema.safeParse(next);
    if (!strength.success) return setError({ field: 'next', message: strength.error.issues[0]?.message ?? 'Mật khẩu chưa đủ mạnh.' });
    if (next === current) return setError({ field: 'next', message: 'Mật khẩu mới phải khác mật khẩu hiện tại.' });
    if (next !== confirm) return setError({ field: 'confirm', message: 'Nhập lại chưa khớp với mật khẩu mới.' });

    setBusy(true);
    try {
      await ojtApiClient.changePassword({ currentPassword: current, newPassword: next });
      onDone();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không đổi được mật khẩu.';
      setError({ field: /hiện tại/i.test(message) ? 'current' : 'form', message });
    } finally {
      setBusy(false);
    }
  };

  const input = (field: 'current' | 'next' | 'confirm') =>
    `mt-1 w-full rounded-lg border px-3 py-2.5 text-base text-[#002941] focus:outline-none focus:ring-2 focus:ring-[#002941] ${
      error?.field === field ? 'border-[#FD6E6E]' : 'border-[#DCE7EC]'
    }`;

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4 text-sm">
      <label htmlFor="pw-current" className="block font-semibold text-[#002941]">
        {temporary ? 'Mật khẩu tạm Nhà trường cấp' : 'Mật khẩu hiện tại'}
        <input
          id="pw-current"
          type={show ? 'text' : 'password'}
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          className={input('current')}
          aria-invalid={error?.field === 'current'}
        />
      </label>
      <label htmlFor="pw-next" className="block font-semibold text-[#002941]">
        Mật khẩu mới
        <input
          id="pw-next"
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          className={input('next')}
          aria-invalid={error?.field === 'next'}
          aria-describedby="pw-rules"
        />
      </label>
      <ul id="pw-rules" className="flex flex-wrap gap-2 text-xs">
        {RULES.map((rule) => {
          const ok = rule.test(next);
          return (
            <li
              key={rule.label}
              className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-[#DCE7EC] bg-[#F4F8FA] text-[#506B79]'
              }`}
            >
              {ok ? '✓ ' : ''}
              {rule.label}
            </li>
          );
        })}
      </ul>
      <label htmlFor="pw-confirm" className="block font-semibold text-[#002941]">
        Nhập lại mật khẩu mới
        <input
          id="pw-confirm"
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className={input('confirm')}
          aria-invalid={error?.field === 'confirm'}
        />
      </label>
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-[#5B8797] hover:text-[#002941]"
      >
        {show ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
        {show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
      </button>

      {error && (
        <p role="alert" className="font-semibold text-[#9F2C2C]">
          {error.message}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-11 rounded-lg border border-[#DCE7EC] px-4 font-bold text-[#002941]"
          >
            Hủy
          </button>
        )}
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#002941] px-5 font-bold text-white hover:bg-[#003b5c] disabled:opacity-50"
        >
          <KeyRound size={16} aria-hidden="true" />
          {busy ? 'Đang lưu…' : 'Đổi mật khẩu'}
        </button>
      </div>
      <p className="text-xs text-[#5B8797]">Sau khi đổi, các thiết bị khác đang đăng nhập tài khoản này sẽ bị đăng xuất.</p>
    </form>
  );
}

/** Full-page step shown right after logging in with a temporary password. */
export function ForcedChangePasswordPage({
  displayName,
  email,
  onDone,
  onLogout,
}: {
  displayName: string;
  email: string;
  onDone: () => void;
  onLogout: () => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#EEF5F7] px-4 py-10">
      <section aria-labelledby="forced-pw-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-lg sm:p-8">
        <span className="inline-flex rounded-xl bg-[#002941] p-2.5 text-[#B6DFED]">
          <KeyRound size={22} aria-hidden="true" />
        </span>
        <h1 id="forced-pw-title" className="mt-4 text-2xl font-bold text-[#002941]">
          Đặt mật khẩu của bạn
        </h1>
        <p className="mt-2 text-sm text-[#334E5C]">
          Chào {displayName} ({email}). Bạn đang dùng mật khẩu tạm do Nhà trường cấp. Hãy đặt mật khẩu riêng trước khi vào hệ thống.
        </p>
        <div className="mt-6">
          <ChangePasswordForm temporary onDone={onDone} />
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="mt-4 min-h-10 text-sm font-semibold text-[#5B8797] underline hover:text-[#002941]"
        >
          Đăng xuất
        </button>
      </section>
    </main>
  );
}
