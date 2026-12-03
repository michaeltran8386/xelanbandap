import type {
  CompanyProfile,
  AdminOverviewSummary,
  AuthUser,
  InvitationItem,
  NotificationItem,
  OjtPeriod,
  PlacementItem,
  PositionFilterState,
  PositionItem,
  StudentPeriodStatus,
  StudentProfile,
  UserRole,
} from '@shared/contracts/ojt-contract';
import { INITIAL_OJT_SEED } from '@shared/seed/ojt-seed-data';
import {
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  FileText,
  GraduationCap,
  KeyRound,
  LogOut,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ojtApiClient, type ApplicationListData, type AuthContext } from '../api/ojt-client';
import type {
  AnyApplicationRecord,
  AnyInterviewRecord,
  StatusCardWorkflowTrigger,
} from '../components/cards/ApplicationStatusCards';
import { PositionFilterBar } from '../components/filter/PositionFilterBar';
import { HeroOverviewBanner } from '../components/overview/HeroOverviewBanner';
import { ChangePasswordForm } from '../components/auth/ChangePasswordForm';
import { OjtDialog } from '../components/modal/PositionDetailModal';
import { ROLE_LABELS } from './auth-routing';
import {
  DEFAULT_PERSONAS,
  RoleSwitcher,
  type PersonaOption,
} from './RoleSwitcher';

export interface AppShellSlotContext {
  auth: AuthContext;
  activePeriod: OjtPeriod | null;
  serverTime: string;
  positions: PositionItem[];
  filters: PositionFilterState;
  setFilters: (next: PositionFilterState) => void;
  defaultStudentMajor?: StudentProfile['major'];
  applications: AnyApplicationRecord[];
  interviews: AnyInterviewRecord[];
  invitations: InvitationItem[];
  placements: PlacementItem[];
  notifications: NotificationItem[];
  activeTab: string;
  setActiveTab: (tab: string) => void;
  markNotificationRead: (id: string) => Promise<void>;
  currentStudent: StudentProfile | null;
  hasSubmitted: boolean;
  periods: OjtPeriod[];
  companies: CompanyProfile[];
  studentPeriodStatus: StudentPeriodStatus;
  adminOverview: AdminOverviewSummary | null;
  refreshData: () => Promise<void>;
}

export interface AppShellProps {
  sessionUser?: AuthUser | null;
  onLogout?: () => void | Promise<void>;
  renderPositionGrid?: (ctx: AppShellSlotContext) => ReactNode;
  renderApplicationCards?: (ctx: AppShellSlotContext) => ReactNode;
  renderDetailModal?: (ctx: AppShellSlotContext) => ReactNode;
  renderAdminWorkspace?: (ctx: AppShellSlotContext) => ReactNode;
  renderStudentWorkspace?: (ctx: AppShellSlotContext) => ReactNode;
  renderCompanyWorkspace?: (ctx: AppShellSlotContext) => ReactNode;
  onCompanyCreatePosition?: () => void;
  /** Opens a workflow action (confirm interview, accept invitation, …) from the shell's own summary cards. */
  onTriggerAction?: (trigger: StatusCardWorkflowTrigger) => void;
}

const EMPTY_PROGRESS: ApplicationListData = {
  applications: [],
  interviews: [],
  invitations: [],
  placements: [],
};

function formatSlot(startAt: string, endAt: string): string {
  const day = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
  const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
  return `${day.format(new Date(startAt))} · ${time.format(new Date(startAt))}–${time.format(new Date(endAt))}`;
}

interface RoleTabMeta {
  id: string;
  label: string;
}

const ROLE_TABS: Record<UserRole, RoleTabMeta[]> = {
  STUDENT: [
    { id: 'sv-home', label: 'Đơn & Lịch của tôi' },
    { id: 'sv-find', label: 'Doanh nghiệp & Vị trí' },
    { id: 'sv-profile', label: 'Hồ sơ & Form nộp CV' },
  ],
  COMPANY: [
    { id: 'dv-positions', label: 'Tin tuyển dụng' },
    { id: 'dv-candidates', label: 'Hồ sơ & CV ứng viên' },
    { id: 'dv-interviews', label: 'Phỏng vấn & Vị trí chốt' },
  ],
  ADMIN: [
    { id: 'admin-overview', label: 'Tổng quan' },
    { id: 'admin-students', label: 'Sinh viên & CV' },
    { id: 'admin-applications', label: 'Nguyện vọng' },
    { id: 'admin-companies', label: 'Doanh nghiệp' },
    { id: 'admin-allocation', label: 'Phân bổ vị trí' },
    { id: 'admin-periods', label: 'Đợt OJT' },
    { id: 'admin-accounts', label: 'Tài khoản' },
  ],
};

function formatServerClock(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
}

function useAnimatedPresence(isOpen: boolean, exitMs: number) {
  const [shouldRender, setShouldRender] = useState<boolean>(isOpen);
  const [state, setState] = useState<'open' | 'closed'>(isOpen ? 'open' : 'closed');

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      const raf = window.requestAnimationFrame(() => {
        setState('open');
      });
      return () => window.cancelAnimationFrame(raf);
    }

    setState('closed');
    const timer = window.setTimeout(() => {
      setShouldRender(false);
    }, exitMs);
    return () => window.clearTimeout(timer);
  }, [isOpen, exitMs]);

  return { shouldRender, state };
}

function StudentPositionGrid({ positions, onSelect }: { positions: PositionItem[]; onSelect: (position: PositionItem) => void }) {
  if (positions.length === 0) {
    return <div className="position-empty" role="status"><Briefcase size={24} aria-hidden="true" /><h3>Chưa có vị trí phù hợp</h3><p>Thử từ khóa khác hoặc đặt lại bộ lọc để xem thêm vị trí.</p></div>;
  }
  return <section aria-label="Danh sách vị trí OJT" className="grid grid-cols-1 gap-4 md:grid-cols-2">{positions.map((pos) => <button key={pos.id} type="button" onClick={() => onSelect(pos)} className="ojt-position-card group text-left rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold text-[#5b8797]">{pos.companyName}</p><h3 className="mt-1 font-bold text-[#002941]">{pos.title}</h3></div><ChevronRight className="h-5 w-5 text-slate-300 transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-[#002941]" /></div><p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">{pos.description}</p><div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500"><span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{pos.location}</span><span>· {pos.workMode}</span><span>· {pos.activePlacementsCount}/{pos.quota} chỗ</span></div></button>)}</section>;
}

function PositionDetailModal({ position, state, onClose }: { position: PositionItem; state: 'open' | 'closed'; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return <div role="presentation" data-state={state} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} className="ojt-modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-[#002941]/40 p-0 sm:items-center sm:p-4"><div role="dialog" aria-modal="true" aria-labelledby="position-modal-title" data-state={state} className="ojt-modal-sheet max-h-[90vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:max-w-xl sm:rounded-2xl"><div className="flex items-start justify-between gap-4"><div><p className="text-sm font-bold text-[#5b8797]">{position.companyName}</p><h2 id="position-modal-title" className="mt-1 text-xl font-bold text-[#002941]">{position.title}</h2></div><button type="button" onClick={onClose} aria-label="Đóng chi tiết vị trí" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button></div><div className="mt-5 space-y-4 text-sm text-slate-700"><p>{position.description}</p><div><h3 className="font-bold text-[#002941]">Yêu cầu</h3><p className="mt-1 leading-6">{position.requirements}</p></div><div><h3 className="font-bold text-[#002941]">Quyền lợi</h3><p className="mt-1 leading-6">{position.benefits}</p></div><div className="flex flex-wrap gap-2"><span className="rounded-full bg-[#eef5f7] px-3 py-1">{position.location}</span><span className="rounded-full bg-[#eef5f7] px-3 py-1">{position.activePlacementsCount}/{position.quota} chỉ tiêu</span></div></div><div className="mt-6 grid grid-cols-2 gap-3"><button type="button" className="rounded-xl border border-[#002941] px-4 py-3 text-sm font-bold text-[#002941]">Chọn NV2</button><button type="button" className="rounded-xl bg-[#002941] px-4 py-3 text-sm font-bold text-white">Chọn NV1</button></div></div></div>;
}

export function AppShell({
  sessionUser,
  onLogout,
  renderPositionGrid,
  renderApplicationCards,
  renderDetailModal,
  renderAdminWorkspace,
  renderStudentWorkspace,
  renderCompanyWorkspace,
  onCompanyCreatePosition,
  onTriggerAction,
}: AppShellProps) {
  const [auth, setAuth] = useState<AuthContext>(() =>
    sessionUser
      ? { role: sessionUser.role, userId: sessionUser.userId }
      : ojtApiClient.getAuthContext(),
  );
  const [periods, setPeriods] = useState<OjtPeriod[]>([]);
  const [companies, setCompanies] = useState<CompanyProfile[]>([]);
  const [passwordDialogOpen, setPasswordDialogOpenRaw] = useState(false);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const setPasswordDialogOpen = (open: boolean) => {
    setPasswordChanged(false);
    setPasswordDialogOpenRaw(open);
  };
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [serverTime, setServerTime] = useState<string>(() =>
    new Date().toISOString(),
  );
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [progress, setProgress] = useState<ApplicationListData>(EMPTY_PROGRESS);
  const loadSeq = useRef(0);
  const applications: AnyApplicationRecord[] = progress.applications;
  const interviews: AnyInterviewRecord[] = progress.interviews;
  const invitations: InvitationItem[] = progress.invitations;
  const placements: PlacementItem[] = progress.placements;
  const [adminOverview, setAdminOverview] = useState<AdminOverviewSummary | null>(
    null,
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isNotificationOpen, setIsNotificationOpen] = useState<boolean>(false);
  const [selectedPosition, setSelectedPosition] = useState<PositionItem | null>(null);
  const [cachedModalPosition, setCachedModalPosition] = useState<PositionItem | null>(null);

  useEffect(() => {
    if (selectedPosition) {
      setCachedModalPosition(selectedPosition);
    }
  }, [selectedPosition]);

  const notifPresence = useAnimatedPresence(isNotificationOpen, 180);
  const modalPresence = useAnimatedPresence(Boolean(selectedPosition), 200);
  const [activeTab, setActiveTab] = useState<string>(
    () => ROLE_TABS[sessionUser?.role ?? auth.role][0].id,
  );
  const navRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0, ready: false });

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const btn = tabRefs.current[activeTab];
      if (!btn || btn.offsetWidth === 0) return;
      setTabIndicator({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true });
    };

    updateIndicator();
    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateIndicator);
    observer.observe(navEl);
    return () => observer.disconnect();
  }, [activeTab, auth.role]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null); // mock network state for retry UX
  const isStudent = auth.role === 'STUDENT';

  // Reset tabs/filters only when a different person signs in, not when the same user's
  // session is refreshed (CV upload, password change).
  const sessionRole = sessionUser?.role;
  const sessionUserId = sessionUser?.userId;
  const sessionMajor = sessionUser?.major;
  useEffect(() => {
    if (!sessionUser) return;
    const nextAuth: AuthContext = {
      role: sessionUser.role,
      userId: sessionUser.userId,
    };
    ojtApiClient.setAuthContext(nextAuth);
    setAuth((prev) =>
      prev.role === nextAuth.role && prev.userId === nextAuth.userId ? prev : nextAuth,
    );
    setActiveTab(ROLE_TABS[sessionUser.role][0].id);
    setIsNotificationOpen(false);
    setFilters((prev) => ({
      ...prev,
      major: sessionUser.role === 'STUDENT' ? sessionUser.major : undefined,
      status: undefined,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionRole, sessionUserId, sessionMajor]);

  const positionById = useMemo(
    () => new Map(positions.map((position) => [position.id, position])),
    [positions],
  );
  const studentApplications = useMemo(
    () => applications.filter((application) => application.studentId === auth.userId),
    [applications, auth.userId],
  );
  const studentInterview = useMemo(
    () => interviews.find((interview) => interview.studentId === auth.userId && interview.status === 'PROPOSED'),
    [interviews, auth.userId],
  );
  const studentInvitation = useMemo(
    () => invitations.find((invitation) => invitation.studentId === auth.userId && invitation.status === 'PENDING'),
    [invitations, auth.userId],
  );
  const applicationById = useMemo(
    () => new Map(applications.map((application) => [application.id, application])),
    [applications],
  );

  const retryLoad = async () => {
    setLoadError(null);
    setIsLoading(true);
    try {
      await loadWorkspaceData(selectedPeriodId);
    } catch {
      setLoadError('Không thể tải dữ liệu đợt OJT. Kiểm tra kết nối rồi thử lại.');
    } finally {
      setIsLoading(false);
    }
  };

  const activePersona = useMemo(
    () =>
      DEFAULT_PERSONAS.find(
        (p) => p.role === auth.role && p.userId === auth.userId,
      ) ?? DEFAULT_PERSONAS[0],
    [auth],
  );

  const currentStudent = useMemo(
    () =>
      auth.role === 'STUDENT'
        ? (sessionUser?.role === 'STUDENT' && sessionUser.userId === auth.userId
            ? sessionUser.studentProfile
            : undefined) ??
          INITIAL_OJT_SEED.students.find((s) => s.id === auth.userId) ??
          null
        : null,
    [auth, sessionUser],
  );

  const [filters, setFilters] = useState<PositionFilterState>(() => ({
    major:
      sessionUser?.role === 'STUDENT'
        ? sessionUser.major
        : auth.role === 'STUDENT'
          ? activePersona.major
          : undefined,
  }));

  const loadWorkspaceData = useCallback(
    async (periodIdOverride?: string) => {
      // Ignore responses from loads superseded by a newer one (e.g. after switching persona).
      const seq = ++loadSeq.current;
      const isStale = () => seq !== loadSeq.current;

      const [periodsRes, companiesRes] = await Promise.all([
        ojtApiClient.listPeriods(),
        ojtApiClient.listCompanies(),
      ]);
      if (isStale()) return;
      setPeriods(periodsRes.data);
      setCompanies(companiesRes.data);
      setServerTime(periodsRes.serverTime);

      const resolvedPeriodId =
        periodIdOverride ||
        selectedPeriodId ||
        periodsRes.data.find((p) => p.isActive)?.id ||
        periodsRes.data[0]?.id ||
        '';

      if (resolvedPeriodId && resolvedPeriodId !== selectedPeriodId) {
        setSelectedPeriodId(resolvedPeriodId);
      }

      const [posRes, appRes, notifRes] = await Promise.all([
        ojtApiClient.listPositions({
          ...filters,
          periodId: resolvedPeriodId || undefined,
        }),
        ojtApiClient.listApplications({
          periodId: resolvedPeriodId || undefined,
        }),
        ojtApiClient.listNotifications(),
      ]);
      if (isStale()) return;

      setPositions(posRes.data);
      setProgress(appRes.data);
      setNotifications(notifRes.data);
      setServerTime(posRes.serverTime);

      if (auth.role === 'ADMIN' && resolvedPeriodId) {
        const overviewRes = await ojtApiClient.getAdminOverview(resolvedPeriodId);
        if (isStale()) return;
        setAdminOverview(overviewRes.data);
      } else {
        setAdminOverview(null);
      }
    },
    [auth.role, auth.userId, filters, selectedPeriodId],
  );

  useEffect(() => {
    void retryLoad();
  }, [loadWorkspaceData]);

  const handlePersonaChange = (persona: PersonaOption) => {
    const nextAuth: AuthContext = {
      role: persona.role,
      userId: persona.userId,
    };
    ojtApiClient.setAuthContext(nextAuth);
    setAuth(nextAuth);
    setActiveTab(ROLE_TABS[persona.role][0].id);
    setIsNotificationOpen(false);
    setFilters((prev) => ({
      ...prev,
      major: persona.role === 'STUDENT' ? persona.major : undefined,
      status: undefined,
    }));
  };

  // Pick up notifications created by other users (broadcasts, allocations) without a full reload.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      ojtApiClient
        .listNotifications()
        .then((res) => setNotifications(res.data))
        .catch(() => undefined);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [auth.role, auth.userId]);

  const handleMarkNotificationRead = async (id: string) => {
    await ojtApiClient.markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isRead: true } : item)),
    );
  };

  const activePeriod = useMemo(
    () => periods.find((p) => p.id === selectedPeriodId) ?? periods[0] ?? null,
    [periods, selectedPeriodId],
  );

  const studentPeriodStatus: StudentPeriodStatus = useMemo(() => {
    if (auth.role !== 'STUDENT') return 'NOT_APPLIED';
    // School allocations have no application, so an active placement is the source of truth.
    if (placements.some((p) => p.status === 'ACTIVE')) return 'PLACED';
    if (
      applications.some((a) =>
        ['WAITING', 'SUBMITTED', 'INTERVIEWING', 'PASSED', 'OFFERED'].includes(
          a.status,
        ),
      )
    ) {
      return 'IN_PROGRESS';
    }
    if (applications.length > 0) return 'AWAITING_SCHOOL';
    return 'NOT_APPLIED';
  }, [applications, placements, auth.role]);

  // A student whose NV1 and NV2 both ended may pick new preferences while the period is still open.
  const canResubmit =
    studentPeriodStatus === 'AWAITING_SCHOOL' &&
    activePeriod !== null &&
    Date.parse(serverTime) < Date.parse(activePeriod.endAt);
  const hasSubmitted = isStudent && studentPeriodStatus !== 'NOT_APPLIED' && !canResubmit;

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const visibleTabs = ROLE_TABS[auth.role];

  const slotContext: AppShellSlotContext = {
    auth,
    activePeriod,
    serverTime,
    positions,
    filters,
    setFilters,
    defaultStudentMajor:
      sessionUser?.role === 'STUDENT' ? sessionUser.major : activePersona.major,
    applications,
    interviews,
    invitations,
    placements,
    notifications,
    activeTab,
    setActiveTab,
    markNotificationRead: handleMarkNotificationRead,
    currentStudent,
    hasSubmitted,
    periods,
    companies,
    studentPeriodStatus,
    adminOverview,
    refreshData: () => loadWorkspaceData(selectedPeriodId),
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace">Đến nội dung chính</a>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-mark"><Briefcase size={23} aria-hidden="true" /></span>
            <div><p className="brand-name">OJT <span>Placement Portal</span></p><p className="brand-description">Quản lý ứng tuyển &amp; xác nhận vị trí</p></div>
          </div>
          <div className="header-tools">
            <label className="period-control">
              <CalendarDays size={16} aria-hidden="true" />
              <span className="sr-only">Chọn đợt OJT</span>
              <select aria-label="Chọn đợt OJT" value={selectedPeriodId} onChange={(e) => setSelectedPeriodId(e.target.value)}>
                {periods.map((period) => <option key={period.id} value={period.id}>{period.name}</option>)}
              </select>
            </label>
            <span data-testid="server-clock-badge" className="server-clock" title="Giờ máy chủ (UTC+7)">
              <Clock3 size={15} aria-hidden="true" />
              <span>{formatServerClock(serverTime)}<small>Giờ máy chủ · UTC+7</small></span>
            </span>
            <div className="notification-anchor">
              <button type="button" onClick={() => setIsNotificationOpen((prev) => !prev)}
                aria-label={`Mở trung tâm thông báo${unreadCount ? `, ${unreadCount} chưa đọc` : ''}`}
                aria-expanded={isNotificationOpen} aria-controls="notification-panel"
                data-testid="notification-bell-button" className="notification-button">
                <Bell size={19} aria-hidden="true" />
                {unreadCount > 0 && <span data-testid="notification-unread-badge" className="notification-count">{unreadCount}</span>}
              </button>
              {notifPresence.shouldRender && (
                <section id="notification-panel" role="dialog" aria-label="Thông báo sự kiện" data-state={notifPresence.state} className="notification-panel"
                  onKeyDown={(event) => { if (event.key === 'Escape') setIsNotificationOpen(false); }}>
                  <div className="notification-heading"><h2>Thông báo <span>({unreadCount} chưa đọc)</span></h2>
                    <button type="button" onClick={() => setIsNotificationOpen(false)} aria-label="Đóng thông báo" className="icon-button"><X size={18} aria-hidden="true" /></button>
                  </div>
                  {notifications.length === 0 ? <p className="notification-empty">Chưa có thông báo nào cho tài khoản này.</p> : (
                    <ul className="notification-list">{notifications.map((notif) => (
                      <li key={notif.id} className={notif.isRead ? 'notification-read' : 'notification-unread'}>
                        <div><p className="notification-title">{notif.title}</p>
                          {!notif.isRead && <button type="button" onClick={() => void handleMarkNotificationRead(notif.id)} aria-label="Đánh dấu đã đọc" className="icon-button"><Check size={16} aria-hidden="true" /></button>}
                        </div><p>{notif.message}</p>
                      </li>
                    ))}</ul>
                  )}
                </section>
              )}
            </div>
          </div>
        </div>
        <div className="workspace-bar">
          <nav
            ref={navRef}
            aria-label="Điều hướng chính"
            data-indicator-ready={tabIndicator.ready ? 'true' : undefined}
            className="workspace-nav"
          >
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                type="button"
                onClick={(event) => {
                  setActiveTab(tab.id);
                  event.currentTarget.scrollIntoView?.({
                    behavior: 'smooth',
                    inline: 'nearest',
                    block: 'nearest',
                  });
                }}
                aria-current={activeTab === tab.id ? 'page' : undefined}
                data-testid={`nav-tab-${tab.id}`}
              >
                {tab.id === 'sv-find' || tab.id === 'dv-positions'
                  ? <Briefcase size={16} aria-hidden="true" />
                  : tab.id === 'dv-interviews'
                    ? <CalendarDays size={16} aria-hidden="true" />
                    : <FileText size={16} aria-hidden="true" />}{tab.label}
              </button>
            ))}
            <span
              aria-hidden="true"
              className="workspace-tab-indicator"
              style={{
                width: `${tabIndicator.width}px`,
                transform: `translate3d(${tabIndicator.left}px, 0, 0)`,
                opacity: tabIndicator.ready ? 1 : 0,
              }}
            />
          </nav>
          {sessionUser && onLogout ? (
            <div className="session-user-bar" data-testid="session-user-bar">
              <div className="session-user-badge">
                <span className="session-role-icon">
                  {sessionUser.role === 'STUDENT' ? (
                    <GraduationCap size={16} aria-hidden="true" />
                  ) : sessionUser.role === 'COMPANY' ? (
                    <Building2 size={16} aria-hidden="true" />
                  ) : (
                    <ShieldCheck size={16} aria-hidden="true" />
                  )}
                </span>
                <div className="session-user-meta">
                  <span className="session-user-name">{sessionUser.displayName}</span>
                  <span className="session-user-role">
                    {ROLE_LABELS[sessionUser.role]}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPasswordDialogOpen(true)}
                className="logout-button"
                aria-label="Đổi mật khẩu"
                title="Đổi mật khẩu"
              >
                <KeyRound size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void onLogout()}
                data-testid="logout-button"
                className="logout-button"
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Đăng xuất</span>
              </button>
            </div>
          ) : (
            <RoleSwitcher value={auth} onChange={handlePersonaChange} />
          )}
        </div>
      </header>

      {passwordDialogOpen && (
        <OjtDialog title="Đổi mật khẩu" onClose={() => setPasswordDialogOpen(false)}>
          {passwordChanged ? (
            <div className="space-y-4 text-sm">
              <p role="status" className="font-semibold text-emerald-800">Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.</p>
              <div className="flex justify-end">
                <button type="button" onClick={() => setPasswordDialogOpen(false)} className="min-h-11 rounded-lg bg-[#002941] px-5 font-bold text-white">Xong</button>
              </div>
            </div>
          ) : (
            <ChangePasswordForm onDone={() => setPasswordChanged(true)} onCancel={() => setPasswordDialogOpen(false)} />
          )}
        </OjtDialog>
      )}

      <main id="workspace" tabIndex={-1} className="workspace">
        {loadError && (
          <div role="alert" className="flex items-center justify-between gap-4 rounded-xl border border-[#fd6e6e]/40 bg-[#fff4f3] px-4 py-3 text-sm text-[#7c2828]">
            <span>{loadError}</span>
            <button type="button" onClick={() => void retryLoad()} className="shrink-0 rounded-lg bg-[#002941] px-3 py-2 text-xs font-bold text-white">Thử lại</button>
          </div>
        )}

        <HeroOverviewBanner
          role={auth.role}
          period={activePeriod}
          studentStatus={studentPeriodStatus}
          studentName={currentStudent?.fullName}
          studentCode={currentStudent?.studentCode}
          adminOverview={adminOverview}
          positions={positions}
          onAdminAllocate={
            auth.role === 'ADMIN' && renderAdminWorkspace
              ? () => setActiveTab('admin-allocation')
              : undefined
          }
          onAdminAnnounce={
            auth.role === 'ADMIN' && renderAdminWorkspace
              ? () => setActiveTab('admin-students')
              : undefined
          }
          onCompanyCreatePosition={
            auth.role === 'COMPANY' && renderCompanyWorkspace
              ? () => {
                  setActiveTab('dv-positions');
                  onCompanyCreatePosition?.();
                }
              : undefined
          }
        />

        {isLoading ? (
          <div aria-busy="true" aria-label="Đang tải dữ liệu" className="space-y-4">
            <div className="h-28 animate-pulse rounded-2xl bg-[#dcebf0]" />
            <div className="grid gap-3 md:grid-cols-2"><div className="h-32 animate-pulse rounded-xl bg-[#dcebf0]" /><div className="h-32 animate-pulse rounded-xl bg-[#dcebf0]" /></div>
          </div>
        ) : auth.role === 'ADMIN' && renderAdminWorkspace ? (
          renderAdminWorkspace(slotContext)
        ) : isStudent && renderStudentWorkspace ? (
          renderStudentWorkspace(slotContext)
        ) : !isStudent && auth.role === 'COMPANY' && renderCompanyWorkspace ? (
          renderCompanyWorkspace(slotContext)
        ) : isStudent ? (
          <>
            {activeTab === 'sv-home' && hasSubmitted && (
              <section aria-labelledby="student-actions-title" className="student-workspace space-y-4">
                <div className="flex items-end justify-between gap-4"><div><h2 id="student-actions-title" className="text-xl font-bold tracking-tight text-[#002941]">Việc cần bạn xử lý</h2><p className="mt-1 text-sm text-slate-600">Kiểm tra trước khi hết hạn để không bỏ lỡ cơ hội.</p></div><span className="rounded-full bg-[#b6dfed] px-3 py-1 text-xs font-bold text-[#002941]">{(studentInterview ? 1 : 0) + (studentInvitation ? 1 : 0)} việc cần xem</span></div>
                <div className="grid gap-3 md:grid-cols-2">
                  {studentInterview && (() => {
                    const application = applicationById.get(studentInterview.applicationId);
                    return <article className="rounded-xl border border-[#fd6e6e]/40 bg-white p-4 shadow-sm"><div className="flex items-start gap-3"><div className="rounded-lg bg-[#fff0ef] p-2 text-[#c54c4c]"><CalendarDays className="h-5 w-5" /></div><div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-wide text-[#c54c4c]">Cần xác nhận trước T-24h</p><h3 className="mt-1 font-bold text-[#002941]">Lịch phỏng vấn {positionById.get(studentInterview.positionId)?.title ?? 'vị trí OJT'}</h3><p className="mt-1 text-sm text-slate-600">{formatSlot(studentInterview.startAt, studentInterview.endAt)} · {studentInterview.locationOrLink}</p>{onTriggerAction && application && <button type="button" onClick={() => onTriggerAction({ type: 'CONFIRM_INTERVIEW', interview: studentInterview, application })} className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-[#002941]">Xem và xác nhận <ChevronRight className="h-4 w-4" /></button>}</div></div></article>;
                  })()}
                  {studentInvitation && (() => {
                    const application = applicationById.get(studentInvitation.applicationId);
                    const position = positionById.get(studentInvitation.positionId);
                    return <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-start gap-3"><div className="rounded-lg bg-[#b6dfed] p-2 text-[#002941]"><Briefcase className="h-5 w-5" /></div><div><p className="text-xs font-bold uppercase tracking-wide text-[#002941]">Lời mời đang chờ phản hồi</p><h3 className="mt-1 font-bold text-[#002941]">{position?.title ?? 'Vị trí OJT'}</h3><p className="mt-1 text-sm text-slate-600">Hạn phản hồi: {formatServerClock(studentInvitation.expiresAt)}</p>{onTriggerAction && application && <button type="button" onClick={() => onTriggerAction({ type: 'ACCEPT_INVITATION', invitation: studentInvitation, application, position })} className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-[#002941]">Xem lời mời <ChevronRight className="h-4 w-4" /></button>}</div></div></article>;
                  })()}
                </div>
                {renderApplicationCards ? renderApplicationCards(slotContext) : (<div className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-center justify-between"><div><h3 className="font-bold text-[#002941]">Đơn & Lịch của tôi</h3><p className="mt-1 text-sm text-slate-600">{studentApplications.length} nguyện vọng đã gửi trong đợt này.</p></div><FileText className="h-5 w-5 text-[#5b8797]" /></div><div className="mt-4 divide-y divide-slate-100">{studentApplications.map((application) => <div key={application.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold text-[#002941]">{'priority' in application ? `${application.priority} · ` : ''}{positionById.get(application.positionId)?.title ?? 'Vị trí OJT'}</p><p className="mt-1 text-xs text-slate-500">{positionById.get(application.positionId)?.companyName} · {application.status === 'WAITING' ? 'Đang chờ kích hoạt' : 'Đã tiếp nhận'}</p></div><span className="rounded-full bg-[#eef5f7] px-2.5 py-1 text-xs font-semibold text-[#315b6b]">{application.status}</span></div>)}</div></div>)}
              </section>
            )}
            {(activeTab === 'sv-find' || !hasSubmitted) && <section aria-labelledby="find-title" className="discovery-workspace space-y-4"><div><h2 id="find-title" className="text-xl font-bold tracking-tight text-[#002941]">Tìm vị trí phù hợp</h2><p className="mt-1 text-sm text-slate-600">Chọn NV1 bắt buộc và NV2 tùy chọn. Bạn chỉ có thể nộp một lần trong đợt.</p></div><PositionFilterBar filters={filters} onFilterChange={setFilters} defaultStudentMajor={activePersona.major} totalResults={positions.length} />{renderPositionGrid ? renderPositionGrid(slotContext) : <StudentPositionGrid positions={positions} onSelect={setSelectedPosition} />}</section>}
          </>
        ) : (
          <><PositionFilterBar filters={filters} onFilterChange={setFilters} defaultStudentMajor={activePersona.major} totalResults={positions.length} />{renderPositionGrid ? renderPositionGrid(slotContext) : <StudentPositionGrid positions={positions} onSelect={setSelectedPosition} />}{renderApplicationCards && renderApplicationCards(slotContext)}</>
        )}

        {renderDetailModal && renderDetailModal(slotContext)}
        {modalPresence.shouldRender && cachedModalPosition && (
          <PositionDetailModal
            position={cachedModalPosition}
            state={modalPresence.state}
            onClose={() => setSelectedPosition(null)}
          />
        )}
      </main>
    </div>
  );
}
