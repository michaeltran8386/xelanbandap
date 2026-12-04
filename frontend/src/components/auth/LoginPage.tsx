import type {
  GooglePendingProfile,
  LoginResponseData,
  MajorCode,
  UserRole,
} from '@shared/contracts/ojt-contract';
import {
  DEFAULT_DEMO_PASSWORD,
  DEMO_LOGIN_PRESETS,
  inferMajorFromStudentCode,
  normalizeStudentCode,
  type DemoLoginPreset,
} from '@shared/seed/ojt-auth-accounts';
import { INITIAL_OJT_SEED } from '@shared/seed/ojt-seed-data';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  CalendarDays,
  Clock3,
  Eye,
  EyeOff,
  GraduationCap,
  IdCard,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { OjtClientError, ojtApiClient, type OjtApiClient } from '../../api/ojt-client';
import { ROLE_HOME_PATH, ROLE_LABELS } from '../../shell/auth-routing';
import { MAJOR_LABELS } from '../shared/ojt-ui-helpers';
import { requestGoogleAccessToken } from './google-gsi';

// Demo accounts (shared published password) are only offered in mock mode or a demo build.
const SHOW_DEMO_LOGINS =
  ojtApiClient.isMockMode() || import.meta.env.VITE_SHOW_DEMO_LOGINS === 'true';

function GoogleLogoIcon({ className = 'h-4 w-4 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.51 5.51 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.57-5.15 3.57-8.66Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  );
}

export interface LoginPageProps {
  client?: Pick<OjtApiClient, 'login' | 'loginWithGoogle' | 'completeGoogleOnboarding'>;
  googleClientId?: string;
  requestGoogleToken?: (clientId: string) => Promise<string>;
  onLoginSuccess: (session: LoginResponseData) => void;
}

const ROLE_GUIDE: ReadonlyArray<{
  role: UserRole;
  title: string;
  route: string;
  description: string;
}> = [
  {
    role: 'STUDENT',
    title: 'Sinh viên',
    route: ROLE_HOME_PATH.STUDENT,
    description: 'Tìm vị trí, nộp NV1/NV2, xác nhận lịch phỏng vấn và lời mời OJT.',
  },
  {
    role: 'COMPANY',
    title: 'Doanh nghiệp (ĐV)',
    route: ROLE_HOME_PATH.COMPANY,
    description: 'Đăng tin tuyển dụng, sàng lọc hồ sơ CV, hẹn phỏng vấn và gửi lời mời.',
  },
  {
    role: 'ADMIN',
    title: 'Nhà trường (Admin)',
    route: ROLE_HOME_PATH.ADMIN,
    description: 'Duyệt tin tuyển dụng, theo dõi tiến độ toàn khóa và phân bổ vị trí.',
  },
];

function getRoleIcon(role: UserRole) {
  switch (role) {
    case 'STUDENT':
      return <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'COMPANY':
      return <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'ADMIN':
      return <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export function LoginPage({
  client = ojtApiClient,
  googleClientId,
  requestGoogleToken = requestGoogleAccessToken,
  onLoginSuccess,
}: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [presetHint, setPresetHint] = useState<string | null>(null);

  const [pendingOnboarding, setPendingOnboarding] = useState<{
    pendingToken: string;
    googleProfile: GooglePendingProfile;
  } | null>(null);
  const [studentCodeInput, setStudentCodeInput] = useState('');
  const [selectedMajor, setSelectedMajor] = useState<MajorCode>('KTPM');
  const [majorManuallyChosen, setMajorManuallyChosen] = useState(false);

  // The real period list needs a login; only the demo build shows the sample period here.
  const activePeriod = SHOW_DEMO_LOGINS
    ? INITIAL_OJT_SEED.periods.find((p) => p.isActive) ?? INITIAL_OJT_SEED.periods[0]
    : null;

  const extractErrorMessage = (err: unknown, fallback: string) => {
    if (err instanceof OjtClientError) return err.message;
    if (err instanceof Error) return err.message;
    return fallback;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setPresetHint(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await client.login({
        email: trimmedEmail,
        password,
      });
      onLoginSuccess(response.data);
    } catch (err) {
      setErrorMessage(
        extractErrorMessage(err, 'Không thể đăng nhập lúc này. Vui lòng thử lại.'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setPresetHint(null);

    const resolvedClientId = (
      googleClientId ??
      import.meta.env.VITE_GOOGLE_CLIENT_ID ??
      ''
    ).trim();

    if (!resolvedClientId) {
      setErrorMessage(
        'Chưa cấu hình VITE_GOOGLE_CLIENT_ID trong frontend/.env.local để đăng nhập Google thật.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const accessToken = await requestGoogleToken(resolvedClientId);
      const response = await client.loginWithGoogle({ accessToken });
      if (response.data.status === 'AUTHENTICATED') {
        onLoginSuccess({
          token: response.data.token,
          user: response.data.user,
        });
        return;
      }

      setPendingOnboarding({
        pendingToken: response.data.pendingToken,
        googleProfile: response.data.googleProfile,
      });
      setStudentCodeInput('');
      setSelectedMajor('KTPM');
      setMajorManuallyChosen(false);
    } catch (err) {
      setErrorMessage(
        extractErrorMessage(err, 'Không thể đăng nhập bằng Google lúc này.'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStudentCodeChange = (raw: string) => {
    setStudentCodeInput(raw);
    if (!majorManuallyChosen) {
      setSelectedMajor(inferMajorFromStudentCode(raw));
    }
  };

  const handleOnboardingSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!pendingOnboarding) return;
    setErrorMessage(null);

    const normalized = normalizeStudentCode(studentCodeInput);
    if (!normalized) {
      setErrorMessage('Vui lòng nhập mã số sinh viên của bạn.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await client.completeGoogleOnboarding({
        pendingToken: pendingOnboarding.pendingToken,
        studentCode: normalized,
        major: selectedMajor,
      });
      onLoginSuccess(response.data);
    } catch (err) {
      setErrorMessage(
        extractErrorMessage(err, 'Không thể hoàn tất bổ sung mã số sinh viên.'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApplyPreset = (preset: DemoLoginPreset) => {
    setPendingOnboarding(null);
    setEmail(preset.email);
    setPassword(preset.password);
    setErrorMessage(null);
    setPresetHint(
      `Đã điền tài khoản ${ROLE_LABELS[preset.role]} (${preset.displayName}) — nhấn Đăng nhập để vào ${ROLE_HOME_PATH[preset.role]}.`,
    );
  };

  return (
    <div className="min-h-screen bg-[#F4F8FA] text-[#002941] flex flex-col">
      {/* Institutional Header matching AppShell */}
      <header className="border-b border-[#DCE7EC] bg-white">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="brand">
            <span className="brand-mark">
              <Briefcase size={22} aria-hidden="true" />
            </span>
            <div>
              <p className="brand-name">
                OJT <span>Placement Portal</span>
              </p>
              <p className="brand-description">
                Cổng quản lý ứng tuyển &amp; xác nhận vị trí thực tập
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-2 rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2 text-xs font-semibold text-[#506B79] md:inline-flex">
              <Clock3 size={14} aria-hidden="true" />
              Múi giờ hệ thống · UTC+7
            </span>
            {/* Static landing page served from frontend/public/landing */}
            <a
              href="/landing/index.html"
              className="inline-flex items-center gap-2 rounded-lg border border-[#002941] bg-white px-3 py-2 text-xs font-semibold text-[#002941] transition-colors hover:bg-[#002941] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002941]"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Giới thiệu sản phẩm
            </a>
          </div>
        </div>
      </header>

      {/* Main Split Container */}
      <main className="mx-auto flex w-full max-w-[1120px] flex-1 items-center px-4 py-8 sm:px-6 lg:py-12">
        <div className="ojt-panel-reveal grid w-full grid-cols-1 overflow-hidden rounded-2xl border border-[#DCE7EC] bg-white shadow-[0_16px_40px_rgba(0,41,65,0.08)] lg:grid-cols-12">
          {/* Left Panel: Dark Navy Institutional Overview */}
          <section
            aria-label="Giới thiệu hệ thống và 3 vai trò"
            className="flex flex-col justify-between bg-[#002941] text-white lg:col-span-5"
          >
            <div className="p-7 sm:p-9">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#B6DFED]/15 px-3 py-1 text-xs font-semibold text-[#B6DFED]">
                Cổng thông tin tập trung · 3 vai trò
              </span>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-[26px]">
                Đăng nhập vào không gian làm việc OJT
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#D3E6EE]">
                Hệ thống tự động nhận diện vai trò tài khoản và chuyển hướng đến trang
                quản lý tương ứng sau khi xác thực.
              </p>

              <ul className="mt-7 space-y-3" aria-label="Danh sách vai trò trong hệ thống">
                {ROLE_GUIDE.map((item) => (
                  <li
                    key={item.role}
                    className="rounded-xl border border-white/15 bg-white/5 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-white">
                        <span className="text-[#B6DFED]">{getRoleIcon(item.role)}</span>
                        {item.title}
                      </span>
                      <code className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-[#B6DFED]">
                        {item.route}
                      </code>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#D3E6EE]">
                      {item.description}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            {activePeriod && (
              <div className="flex items-center justify-between gap-3 border-t border-white/15 bg-white/[0.04] px-7 py-4 text-xs text-[#D3E6EE] sm:px-9">
                <span className="inline-flex items-center gap-2 font-medium">
                  <CalendarDays size={15} className="text-[#B6DFED]" aria-hidden="true" />
                  {activePeriod.name}
                </span>
                <span className="rounded-full bg-[#B6DFED] px-2.5 py-0.5 text-[11px] font-bold text-[#002941]">
                  Đang mở
                </span>
              </div>
            )}
          </section>

          {/* Right Panel: Login Form OR First-Time Google Student Onboarding */}
          <section aria-label="Biểu mẫu đăng nhập" className="p-7 sm:p-9 lg:col-span-7">
            {pendingOnboarding ? (
              <div key="onboarding" className="ojt-panel-reveal max-w-md" data-testid="google-onboarding-section">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B6DFED]/55 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[#002941]">
                  Lần đầu đăng nhập Google · Bước 2/2
                </span>
                <h2 className="mt-3 text-xl font-bold tracking-tight text-[#002941]">
                  Bổ sung Mã số sinh viên
                </h2>
                <p className="mt-1.5 text-sm text-[#506B79]">
                  Tài khoản Google của bạn chưa gắn Mã số sinh viên. Vui lòng điền một lần
                  duy nhất để kích hoạt cổng Sinh viên; các lần đăng nhập sau sẽ vào thẳng
                  hệ thống.
                </p>

                <div className="mt-5 flex items-center gap-3 rounded-xl border border-[#B6DFED] bg-[#EEF5F7] p-3.5">
                  <GoogleLogoIcon className="h-5 w-5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#002941]">
                      {pendingOnboarding.googleProfile.fullName}
                    </p>
                    <p className="truncate text-xs text-[#5B8797]">
                      {pendingOnboarding.googleProfile.email}
                    </p>
                  </div>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="ojt-banner-enter mt-5 flex items-start gap-2.5 rounded-xl border border-[#FD6E6E]/45 bg-[#FFF4F3] px-4 py-3 text-sm text-[#9F2C2C]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <form
                  onSubmit={(e) => void handleOnboardingSubmit(e)}
                  noValidate
                  className="mt-5 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="onboarding-student-code"
                      className="block text-xs font-bold text-[#334E5C]"
                    >
                      Mã số sinh viên (MSSV)
                    </label>
                    <div className="relative mt-1.5">
                      <IdCard
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B8797]"
                        aria-hidden="true"
                      />
                      <input
                        id="onboarding-student-code"
                        name="studentCode"
                        type="text"
                        required
                        value={studentCodeInput}
                        onChange={(e) => handleStudentCodeChange(e.target.value)}
                        placeholder="vd: SE180099"
                        data-testid="onboarding-student-code-input"
                        className="w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] py-2.5 pl-10 pr-3 text-sm font-semibold uppercase text-[#002941] transition-colors focus:border-[#002941] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="onboarding-major"
                      className="block text-xs font-bold text-[#334E5C]"
                    >
                      Chuyên ngành
                    </label>
                    <select
                      id="onboarding-major"
                      value={selectedMajor}
                      onChange={(e) => {
                        setMajorManuallyChosen(true);
                        setSelectedMajor(e.target.value as MajorCode);
                      }}
                      data-testid="onboarding-major-select"
                      className="mt-1.5 w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2.5 text-sm text-[#002941] focus:border-[#002941] focus:bg-white"
                    >
                      {(Object.keys(MAJOR_LABELS) as MajorCode[]).map((code) => (
                        <option key={code} value={code}>
                          {MAJOR_LABELS[code]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        setPendingOnboarding(null);
                        setErrorMessage(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE7EC] bg-white px-4 py-2.5 text-sm font-bold text-[#334E5C] hover:bg-[#EEF5F7]"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      Đổi tài khoản
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      data-testid="onboarding-submit-button"
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#002941] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#003a5c]"
                    >
                      {isSubmitting ? 'Đang lưu hồ sơ...' : 'Hoàn tất & vào cổng Sinh viên'}
                      {!isSubmitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div key="login" className="ojt-panel-reveal max-w-md">
                <h2 className="text-xl font-bold tracking-tight text-[#002941]">
                  Đăng nhập tài khoản
                </h2>
                <p className="mt-1.5 text-sm text-[#506B79]">
                  Sử dụng email được Nhà trường hoặc Đơn vị cấp để truy cập hệ thống.
                </p>

                {errorMessage && (
                  <div
                    role="alert"
                    className="ojt-banner-enter mt-5 flex items-start gap-2.5 rounded-xl border border-[#FD6E6E]/45 bg-[#FFF4F3] px-4 py-3 text-sm text-[#9F2C2C]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {presetHint && !errorMessage && (
                  <div
                    role="status"
                    className="ojt-banner-enter mt-5 rounded-xl border border-[#B6DFED] bg-[#EEF5F7] px-4 py-2.5 text-xs font-medium text-[#002941]"
                  >
                    {presetHint}
                  </div>
                )}

                <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-bold text-[#334E5C]"
                    >
                      Email đăng nhập
                    </label>
                    <div className="relative mt-1.5">
                      <Mail
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B8797]"
                        aria-hidden="true"
                      />
                      <input
                        id="login-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="vd: khoinmse170001@fpt.edu.vn"
                        className="w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] py-2.5 pl-10 pr-3 text-sm text-[#002941] transition-colors focus:border-[#002941] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-bold text-[#334E5C]"
                    >
                      Mật khẩu
                    </label>
                    <div className="relative mt-1.5">
                      <Lock
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B8797]"
                        aria-hidden="true"
                      />
                      <input
                        id="login-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Nhập mật khẩu"
                        className="w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] py-2.5 pl-10 pr-11 text-sm text-[#002941] transition-colors focus:border-[#002941] focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[#506B79] hover:bg-[#E4EFF3] hover:text-[#002941]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    data-testid="login-submit-button"
                    className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#002941] px-4 py-3 text-sm font-bold text-white hover:bg-[#003a5c]"
                  >
                    {isSubmitting ? 'Đang xác thực...' : 'Đăng nhập'}
                    {!isSubmitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </form>

                {/* Real Google OAuth Sign-In for Students */}
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-[#DCE7EC]" />
                  <span className="text-xs font-medium text-[#5B8797]">
                    Hoặc dành cho Sinh viên
                  </span>
                  <div className="h-px flex-1 bg-[#DCE7EC]" />
                </div>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleGoogleSignIn()}
                  data-testid="google-login-button"
                  className="inline-flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#DCE7EC] bg-white px-4 py-2.5 text-sm font-bold text-[#002941] shadow-xs hover:border-[#B8CFD8] hover:bg-[#EEF5F7]"
                >
                  <GoogleLogoIcon className="h-4 w-4" />
                  Đăng nhập bằng Google
                </button>

                {/* Demo Account Presets (Email + Password) */}
                {SHOW_DEMO_LOGINS && (
                <div className="mt-7 border-t border-[#DCE7EC] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#5B8797]">
                      Tài khoản dùng thử theo vai trò
                    </h3>
                    <span className="text-xs text-[#506B79]">
                      Mật khẩu: <code className="rounded bg-[#EEF5F7] px-1.5 py-0.5 font-semibold text-[#002941]">{DEFAULT_DEMO_PASSWORD}</code>
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {DEMO_LOGIN_PRESETS.map((preset) => (
                      <button
                        key={preset.userId}
                        type="button"
                        onClick={() => handleApplyPreset(preset)}
                        data-testid={`demo-preset-${preset.userId}`}
                        className="ojt-card-lift flex flex-col items-start rounded-xl border border-[#DCE7EC] bg-[#F4F8FA] p-3 text-left hover:border-[#002941]/40 hover:bg-[#EEF5F7]"
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#002941]">
                          {getRoleIcon(preset.role)}
                          {ROLE_LABELS[preset.role]}
                        </span>
                        <span className="mt-1 text-xs font-semibold text-[#334E5C]">
                          {preset.displayName}
                        </span>
                        <span className="mt-0.5 truncate text-[11px] text-[#5B8797] w-full">
                          {preset.email}
                        </span>
                        <span className="mt-1 text-[11px] text-[#506B79]">
                          {preset.subtitle}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
