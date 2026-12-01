import type {
  AdminOverviewSummary,
  ApplicationItem,
  NotificationItem,
  OjtPeriod,
  PositionFilterState,
  PositionItem,
  StudentPeriodStatus,
  UserRole,
} from '@shared/contracts/ojt-contract';
import { INITIAL_OJT_SEED } from '@shared/seed/ojt-seed-data';
import { Bell, Briefcase, Check, Clock3, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ojtApiClient, type AuthContext } from '../api/ojt-client';
import { PositionFilterBar } from '../components/filter/PositionFilterBar';
import { HeroOverviewBanner } from '../components/overview/HeroOverviewBanner';
import {
  DEFAULT_PERSONAS,
  RoleSwitcher,
  type PersonaOption,
} from './RoleSwitcher';

export interface AppShellSlotContext {
  auth: AuthContext;
  activePeriod: OjtPeriod | null;
  positions: PositionItem[];
  applications: ApplicationItem[];
  adminOverview: AdminOverviewSummary | null;
  refreshData: () => Promise<void>;
}

export interface AppShellProps {
  renderPositionGrid?: (ctx: AppShellSlotContext) => ReactNode;
  renderApplicationCards?: (ctx: AppShellSlotContext) => ReactNode;
  renderDetailModal?: (ctx: AppShellSlotContext) => ReactNode;
}

interface RoleTabMeta {
  id: string;
  label: string;
}

const ROLE_TABS: Record<UserRole, RoleTabMeta[]> = {
  STUDENT: [{ id: 'sv-main', label: 'Tìm vị trí & Đơn của tôi' }],
  COMPANY: [{ id: 'dv-main', label: 'Quản lý tin & Ứng viên' }],
  ADMIN: [{ id: 'admin-main', label: 'Duyệt tin & Phân bổ SV' }],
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

export function AppShell({
  renderPositionGrid,
  renderApplicationCards,
  renderDetailModal,
}: AppShellProps) {
  const [auth, setAuth] = useState<AuthContext>(() => ojtApiClient.getAuthContext());
  const [periods, setPeriods] = useState<OjtPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [serverTime, setServerTime] = useState<string>(() =>
    new Date().toISOString(),
  );
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [adminOverview, setAdminOverview] = useState<AdminOverviewSummary | null>(
    null,
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isNotificationOpen, setIsNotificationOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<string>(ROLE_TABS.STUDENT[0].id);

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
        ? INITIAL_OJT_SEED.students.find((s) => s.id === auth.userId) ?? null
        : null,
    [auth],
  );

  const [filters, setFilters] = useState<PositionFilterState>(() => ({
    major: activePersona.major,
  }));

  const loadWorkspaceData = useCallback(
    async (periodIdOverride?: string) => {
      const periodsRes = await ojtApiClient.listPeriods();
      setPeriods(periodsRes.data);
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

      setPositions(posRes.data);
      setApplications(appRes.data);
      setNotifications(notifRes.data);
      setServerTime(posRes.serverTime);

      if (auth.role === 'ADMIN' && resolvedPeriodId) {
        const overviewRes = await ojtApiClient.getAdminOverview(resolvedPeriodId);
        setAdminOverview(overviewRes.data);
      } else {
        setAdminOverview(null);
      }
    },
    [auth.role, filters, selectedPeriodId],
  );

  useEffect(() => {
    void loadWorkspaceData();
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
    if (applications.some((a) => a.status === 'ACCEPTED')) return 'PLACED';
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
  }, [applications, auth.role]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const visibleTabs = ROLE_TABS[auth.role];

  const slotContext: AppShellSlotContext = {
    auth,
    activePeriod,
    positions,
    applications,
    adminOverview,
    refreshData: () => loadWorkspaceData(selectedPeriodId),
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                <Briefcase className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold leading-tight text-slate-900">
                  OJT Placement Portal
                </p>
                <p className="text-xs text-slate-500">
                  Quản lý ứng tuyển &amp; xác nhận vị trí
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 lg:hidden">
              <span
                title="Giờ máy chủ (UTC+7)"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600"
              >
                <Clock3 className="h-3 w-3 text-indigo-600" aria-hidden="true" />
                UTC+7
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 lg:justify-end">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <span className="sr-only">Chọn đợt OJT</span>
              <select
                aria-label="Chọn đợt OJT"
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none sm:text-sm"
              >
                {periods.map((period) => (
                  <option key={period.id} value={period.id}>
                    {period.name}
                  </option>
                ))}
              </select>
            </label>

            <RoleSwitcher value={auth} onChange={handlePersonaChange} />

            <span
              data-testid="server-clock-badge"
              className="hidden items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 lg:inline-flex"
            >
              <Clock3 className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
              <span>{formatServerClock(serverTime)} (UTC+7)</span>
            </span>

            <div className="relative">
              <button
                type="button"
                onClick={() => setIsNotificationOpen((prev) => !prev)}
                aria-label="Mở trung tâm thông báo"
                aria-expanded={isNotificationOpen}
                data-testid="notification-bell-button"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    data-testid="notification-unread-badge"
                    className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white"
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {isNotificationOpen && (
                <div
                  role="dialog"
                  aria-label="Thông báo sự kiện"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl sm:w-96"
                >
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-sm font-semibold text-slate-900">
                      Thông báo ({unreadCount} chưa đọc)
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsNotificationOpen(false)}
                      aria-label="Đóng thông báo"
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Chưa có thông báo nào cho tài khoản này.
                    </p>
                  ) : (
                    <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
                      {notifications.map((notif) => (
                        <li
                          key={notif.id}
                          className={`rounded-xl border p-2.5 text-xs transition ${
                            notif.isRead
                              ? 'border-slate-100 bg-slate-50 text-slate-600'
                              : 'border-indigo-100 bg-indigo-50/70 text-slate-900'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold">{notif.title}</p>
                            {!notif.isRead && (
                              <button
                                type="button"
                                onClick={() => void handleMarkNotificationRead(notif.id)}
                                title="Đánh dấu đã đọc"
                                className="shrink-0 rounded-md bg-white px-1.5 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50"
                              >
                                <Check className="inline h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                          <p className="mt-1 leading-relaxed">{notif.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <nav
          aria-label="Điều hướng chính"
          className="mx-auto flex max-w-7xl items-center gap-2 border-t border-slate-100 px-4 py-2 sm:px-6"
        >
          {visibleTabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                data-testid={`nav-tab-${tab.id}`}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                  isSelected
                    ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        <HeroOverviewBanner
          role={auth.role}
          period={activePeriod}
          studentStatus={studentPeriodStatus}
          studentName={currentStudent?.fullName}
          studentCode={currentStudent?.studentCode}
          adminOverview={adminOverview}
          positions={positions}
        />

        <PositionFilterBar
          filters={filters}
          onFilterChange={setFilters}
          defaultStudentMajor={activePersona.major}
          totalResults={positions.length}
        />

        {renderPositionGrid ? (
          renderPositionGrid(slotContext)
        ) : (
          <section
            aria-label="Danh sách vị trí OJT"
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            {positions.map((pos) => (
              <article
                key={pos.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-indigo-600">
                      {pos.companyName}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {pos.status}
                    </span>
                  </div>
                  <h2 className="mt-1 text-base font-bold text-slate-900">
                    {pos.title}
                  </h2>
                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">
                    {pos.description}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span>
                    {(pos.majors ?? []).join(', ')} · {pos.workMode ?? 'ONSITE'}
                  </span>
                  <span>
                    Chỉ tiêu: {pos.activePlacementsCount}/{pos.quota ?? 0}
                  </span>
                </div>
              </article>
            ))}
          </section>
        )}

        {renderApplicationCards && renderApplicationCards(slotContext)}
        {renderDetailModal && renderDetailModal(slotContext)}
      </main>
    </div>
  );
}
