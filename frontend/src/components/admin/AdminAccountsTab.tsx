import type {
  AccountCredentialResult,
  AccountSummary,
  StudentStatusSummary,
  UserRole,
} from '@shared/contracts/ojt-contract';
import { Copy, KeyRound, Lock, Search, Unlock, UserPlus, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ojtApiClient } from '../../api/ojt-client';
import { OjtDialog } from '../modal/PositionDetailModal';
import { formatDateTimeVi, type CompanySummary } from './admin-helpers';
import { Pagination, usePagination } from '../shared/Pagination';

export interface AdminAccountsTabProps {
  companySummaries: readonly CompanySummary[];
  students: readonly StudentStatusSummary[];
}

const ROLE_LABEL: Record<UserRole, string> = { ADMIN: 'Nhà trường', COMPANY: 'Doanh nghiệp', STUDENT: 'Sinh viên' };

function statusOf(a: AccountSummary): { label: string; className: string } {
  if (a.isLocked) return { label: 'Đã khóa', className: 'border-[#FD6E6E]/45 bg-[#FFF4F3] text-[#9F2C2C]' };
  if (!a.hasPassword) return { label: 'Chưa có mật khẩu', className: 'border-amber-200 bg-amber-50 text-amber-800' };
  if (a.mustChangePassword) return { label: 'Chờ đổi mật khẩu tạm', className: 'border-[#B6DFED] bg-[#EEF5F7] text-[#002941]' };
  return { label: 'Hoạt động', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' };
}

export function AdminAccountsTab({ companySummaries, students }: AdminAccountsTabProps) {
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<UserRole | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [credential, setCredential] = useState<{ result: AccountCredentialResult; created: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<{ role: UserRole; email: string; displayName: string; linkedId: string }>({
    role: 'COMPANY',
    email: '',
    displayName: '',
    linkedId: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setAccounts((await ojtApiClient.listAccounts()).data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được danh sách tài khoản.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter(
      (a) =>
        (roleFilter === 'ALL' || a.role === roleFilter) &&
        (!q || `${a.email} ${a.displayName} ${a.subtitle ?? ''}`.toLowerCase().includes(q)),
    );
  }, [accounts, roleFilter, search]);

  const paged = usePagination(filtered, `${roleFilter}|${search}`);

  const counts = useMemo(() => {
    const c = { ALL: accounts.length, ADMIN: 0, COMPANY: 0, STUDENT: 0 };
    for (const a of accounts) c[a.role] += 1;
    return c;
  }, [accounts]);

  const replaceAccount = (next: AccountSummary) =>
    setAccounts((prev) => (prev.some((a) => a.id === next.id) ? prev.map((a) => (a.id === next.id ? next : a)) : [...prev, next]));

  const resetPassword = async (account: AccountSummary) => {
    setBusyId(account.id);
    setError(null);
    try {
      const res = await ojtApiClient.resetAccountPassword(account.id);
      replaceAccount(res.data.account);
      setCopied(false);
      setCredential({ result: res.data, created: false });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cấp được mật khẩu.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleLock = async (account: AccountSummary) => {
    setBusyId(account.id);
    setError(null);
    try {
      replaceAccount((await ojtApiClient.updateAccount(account.id, { isLocked: !account.isLocked })).data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được tài khoản.');
    } finally {
      setBusyId(null);
    }
  };

  const submitCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setFormError('Email không đúng định dạng.');
    if (form.displayName.trim().length < 2) return setFormError('Nhập tên hiển thị.');
    if (form.role !== 'ADMIN' && !form.linkedId) {
      return setFormError(form.role === 'COMPANY' ? 'Chọn doanh nghiệp.' : 'Chọn sinh viên.');
    }
    setBusyId('new');
    try {
      const res = await ojtApiClient.createAccount({
        role: form.role,
        email: form.email.trim(),
        displayName: form.displayName.trim(),
        ...(form.role !== 'ADMIN' ? { linkedId: form.linkedId } : {}),
      });
      replaceAccount(res.data.account);
      setCreating(false);
      setForm({ role: 'COMPANY', email: '', displayName: '', linkedId: '' });
      setCopied(false);
      setCredential({ result: res.data, created: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không tạo được tài khoản.');
    } finally {
      setBusyId(null);
    }
  };

  const copyPassword = async () => {
    if (!credential) return;
    try {
      await navigator.clipboard.writeText(credential.result.temporaryPassword);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const linkOptions =
    form.role === 'COMPANY'
      ? companySummaries.map(({ profile }) => ({ id: profile.id, label: profile.name }))
      : students.map(({ student }) => ({ id: student.id, label: `${student.studentCode} · ${student.fullName}` }));

  return (
    <div className="space-y-5">
      <section
        aria-labelledby="accounts-title"
        className="space-y-4 rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-[#002941] p-2.5 text-[#B6DFED]">
              <Users size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 id="accounts-title" className="text-lg font-bold text-[#002941]">Tài khoản đăng nhập</h2>
              <p className="mt-1 max-w-2xl text-sm text-[#5B8797]">
                Cấp mật khẩu tạm cho doanh nghiệp và cán bộ trường; người nhận phải đổi ở lần đăng nhập đầu. Sinh viên đăng nhập bằng Google @fpt.edu.vn, chỉ cấp mật khẩu khi cần.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setCreating(true);
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#002941] px-4 text-sm font-bold text-white hover:bg-[#003b5c]"
          >
            <UserPlus size={16} aria-hidden="true" /> Tạo tài khoản
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-[220px] flex-1">
            <span className="sr-only">Tìm theo email hoặc tên</span>
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#5B8797]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo email hoặc tên…"
              className="min-h-11 w-full rounded-lg border border-[#DCE7EC] bg-[#EEF5F7] py-2 pr-3 pl-9 text-base text-[#002941]"
            />
          </label>
          <div role="group" aria-label="Lọc theo vai trò" className="flex flex-wrap gap-1.5">
            {(['ALL', 'ADMIN', 'COMPANY', 'STUDENT'] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={roleFilter === r}
                onClick={() => setRoleFilter(r)}
                className={`min-h-10 rounded-lg border px-3 text-xs font-semibold ${
                  roleFilter === r ? 'border-[#002941] bg-[#002941] text-white' : 'border-[#DCE7EC] bg-white text-[#334E5C]'
                }`}
              >
                {r === 'ALL' ? 'Tất cả' : ROLE_LABEL[r]} ({counts[r]})
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-[#FD6E6E] bg-[#FFF4F3] px-4 py-3 text-sm font-semibold text-[#9F2C2C]">
            {error}
          </p>
        )}

        {loading ? (
          <p className="py-6 text-center text-sm text-[#5B8797]">Đang tải tài khoản…</p>
        ) : filtered.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#DCE7EC] bg-[#F4F8FA] p-6 text-center text-sm text-[#5B8797]">
            Không có tài khoản phù hợp.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs text-[#5B8797]">
                <tr className="border-b border-[#DCE7EC]">
                  <th className="py-2 pr-3 font-semibold">Tài khoản</th>
                  <th className="py-2 pr-3 font-semibold">Vai trò</th>
                  <th className="py-2 pr-3 font-semibold">Tình trạng</th>
                  <th className="py-2 pr-3 font-semibold">Đăng nhập gần nhất</th>
                  <th className="py-2 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {paged.pageItems.map((a) => {
                  const st = statusOf(a);
                  return (
                    <tr key={a.id} className="border-b border-[#EEF5F7] align-middle">
                      <td className="py-3 pr-3">
                        <p className="font-bold text-[#002941]">{a.displayName}</p>
                        <p className="text-xs text-[#5B8797]">{a.email}{a.subtitle ? ` · ${a.subtitle}` : ''}</p>
                      </td>
                      <td className="py-3 pr-3">{ROLE_LABEL[a.role]}</td>
                      <td className="py-3 pr-3">
                        <span className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.className}`}>{st.label}</span>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-3 text-xs tabular-nums text-[#334E5C]">
                        {a.lastLoginAt ? formatDateTimeVi(a.lastLoginAt) : 'Chưa đăng nhập'}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => void resetPassword(a)}
                            className="inline-flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-[#002941] px-3 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7] disabled:opacity-50"
                          >
                            <KeyRound size={14} aria-hidden="true" /> {a.hasPassword ? 'Cấp lại mật khẩu' : 'Cấp mật khẩu'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => void toggleLock(a)}
                            className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[#DCE7EC] px-3 text-xs font-bold text-[#334E5C] hover:border-[#002941] disabled:opacity-50"
                          >
                            {a.isLocked ? <Unlock size={14} aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />}
                            {a.isLocked ? 'Mở khóa' : 'Khóa'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onChange={paged.setPage}
            label="tài khoản"
          />
      </section>

      {creating && (
        <OjtDialog title="Tạo tài khoản đăng nhập" busy={busyId === 'new'} onClose={() => setCreating(false)}>
          <form onSubmit={(e) => void submitCreate(e)} noValidate className="space-y-4 text-sm">
            <fieldset>
              <legend className="font-semibold text-[#002941]">Vai trò</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {(['COMPANY', 'ADMIN', 'STUDENT'] as const).map((r) => (
                  <label key={r} className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 ${form.role === r ? 'border-[#002941] bg-[#EEF5F7]' : 'border-[#DCE7EC]'}`}>
                    <input
                      type="radio"
                      name="acc-role"
                      checked={form.role === r}
                      onChange={() => setForm({ ...form, role: r, linkedId: '' })}
                      className="accent-[#002941]"
                    />
                    {ROLE_LABEL[r]}
                  </label>
                ))}
              </div>
            </fieldset>
            {form.role !== 'ADMIN' && (
              <label htmlFor="acc-link" className="block font-semibold text-[#002941]">
                {form.role === 'COMPANY' ? 'Doanh nghiệp' : 'Sinh viên'}
                <select
                  id="acc-link"
                  value={form.linkedId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const company = companySummaries.find((c) => c.profile.id === id)?.profile;
                    const student = students.find((s) => s.student.id === id)?.student;
                    setForm({
                      ...form,
                      linkedId: id,
                      displayName: form.displayName || company?.name || student?.fullName || '',
                      email: form.email || student?.email || '',
                    });
                  }}
                  className="mt-1 min-h-11 w-full rounded-lg border border-[#DCE7EC] px-3 text-base"
                >
                  <option value="">Chọn…</option>
                  {linkOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </label>
            )}
            <label htmlFor="acc-email" className="block font-semibold text-[#002941]">
              Email đăng nhập
              <input
                id="acc-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-[#DCE7EC] px-3 text-base"
              />
            </label>
            <label htmlFor="acc-name" className="block font-semibold text-[#002941]">
              Tên hiển thị
              <input
                id="acc-name"
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-[#DCE7EC] px-3 text-base"
              />
            </label>
            {formError && <p role="alert" className="font-semibold text-[#9F2C2C]">{formError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreating(false)} className="min-h-11 rounded-lg border border-[#DCE7EC] px-4 font-bold text-[#002941]">Hủy</button>
              <button type="submit" disabled={busyId === 'new'} className="min-h-11 rounded-lg bg-[#002941] px-4 font-bold text-white disabled:opacity-50">
                {busyId === 'new' ? 'Đang tạo…' : 'Tạo và cấp mật khẩu tạm'}
              </button>
            </div>
          </form>
        </OjtDialog>
      )}

      {credential && (
        <OjtDialog title={credential.created ? 'Đã tạo tài khoản' : 'Đã cấp mật khẩu tạm'} onClose={() => setCredential(null)}>
          <div className="space-y-4 text-sm">
            <p className="text-[#334E5C]">
              Gửi thông tin này cho <strong>{credential.result.account.displayName}</strong> qua kênh riêng. Mật khẩu chỉ hiện một lần;
              người dùng phải đổi khi đăng nhập lần đầu.{!credential.created && ' Các phiên đăng nhập cũ của tài khoản đã bị đăng xuất.'}
            </p>
            <dl className="space-y-2 rounded-xl border border-[#DCE7EC] bg-[#F4F8FA] p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-[#5B8797]">Email</dt>
                <dd className="font-semibold text-[#002941]">{credential.result.account.email}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <dt className="text-[#5B8797]">Mật khẩu tạm</dt>
                <dd className="font-mono text-lg font-bold tracking-wide text-[#002941]">{credential.result.temporaryPassword}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => void copyPassword()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#002941] px-4 font-bold text-[#002941]">
                <Copy size={16} aria-hidden="true" /> {copied ? 'Đã sao chép' : 'Sao chép mật khẩu'}
              </button>
              <button type="button" onClick={() => setCredential(null)} className="min-h-11 rounded-lg bg-[#002941] px-5 font-bold text-white">Xong</button>
            </div>
          </div>
        </OjtDialog>
      )}
    </div>
  );
}
