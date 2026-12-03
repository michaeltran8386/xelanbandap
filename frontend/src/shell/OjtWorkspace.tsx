import type {
  ApplicationPriority,
  LoginResponseData,
  PositionItem,
  StudentProfile,
  StudentProfileSnapshot,
} from '@shared/contracts/ojt-contract';
import { useEffect, useState } from 'react';
import { ojtApiClient } from '../api/ojt-client';
import { AdminWorkspace } from '../components/admin/AdminWorkspace';
import type { AdminTabId } from '../components/admin/admin-helpers';
import { ForcedChangePasswordPage } from '../components/auth/ChangePasswordForm';
import { LoginPage } from '../components/auth/LoginPage';
import { ApplicationStatusCards } from '../components/cards/ApplicationStatusCards';
import { PositionCardGrid } from '../components/cards/PositionCardGrid';
import { CompanyWorkspace, type CompanyTabId } from '../components/company/CompanyWorkspace';
import { PositionDetailModal } from '../components/modal/PositionDetailModal';
import { WorkflowActionModal, type WorkflowAction } from '../components/modal/WorkflowActionModal';
import { StudentWorkspace, type StudentTabId } from '../components/student/StudentWorkspace';
import { AppShell, type AppShellSlotContext } from './AppShell';
import {
  getBrowserPathname,
  LOGIN_PATH,
  navigateToPath,
  resolveAuthorizedPath,
  ROLE_HOME_PATH,
} from './auth-routing';

const ADMIN_TAB_SET = new Set<AdminTabId>([
  'admin-overview',
  'admin-students',
  'admin-applications',
  'admin-companies',
  'admin-allocation',
  'admin-periods',
  'admin-accounts',
]);

const STUDENT_TAB_SET = new Set<StudentTabId>(['sv-home', 'sv-find', 'sv-profile']);
const COMPANY_TAB_SET = new Set<CompanyTabId>(['dv-positions', 'dv-candidates', 'dv-interviews']);

function toAdminTabId(tab: string): AdminTabId {
  return ADMIN_TAB_SET.has(tab as AdminTabId) ? (tab as AdminTabId) : 'admin-overview';
}

function toStudentTabId(tab: string): StudentTabId {
  return STUDENT_TAB_SET.has(tab as StudentTabId) ? (tab as StudentTabId) : 'sv-home';
}

function toCompanyTabId(tab: string): CompanyTabId {
  return COMPANY_TAB_SET.has(tab as CompanyTabId) ? (tab as CompanyTabId) : 'dv-positions';
}

interface PreferenceSelection {
  studentId: string;
  nv1: PositionItem | null;
  nv2: PositionItem | null;
}

function toSnapshot(student: StudentProfile, capturedAt: string): StudentProfileSnapshot {
  return {
    studentId: student.id,
    studentCode: student.studentCode,
    fullName: student.fullName,
    major: student.major,
    email: student.email,
    phone: student.phone,
    gpa: student.gpa,
    cvFileName: student.cvFileName,
    cvFileUrl: student.cvFileUrl,
    cvSizeBytes: student.cvSizeBytes,
    skills: [...student.skills],
    capturedAt,
  };
}

/**
 * Composes the shell (#12/#13) with the position grid, status cards and workflow modals (#14/#15),
 * so every role can drive the real API end to end.
 */
export function OjtWorkspace() {
  const [session, setSession] = useState<LoginResponseData | null>(() =>
    ojtApiClient.getSession(),
  );
  const [currentPath, setCurrentPath] = useState<string>(() => getBrowserPathname());
  const [action, setAction] = useState<WorkflowAction | null>(null);
  const [detail, setDetail] = useState<PositionItem | null>(null);
  const [selection, setSelection] = useState<PreferenceSelection | null>(null);
  const [companyFormNonce, setCompanyFormNonce] = useState(0);

  useEffect(() => {
    return ojtApiClient.subscribeSession((nextSession) => {
      setSession(nextSession);
    });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(getBrowserPathname());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const targetPath = resolveAuthorizedPath(currentPath, session?.user.role ?? null);
    if (currentPath !== targetPath) {
      navigateToPath(targetPath, true);
      setCurrentPath(targetPath);
    }
  }, [currentPath, session]);

  const handleLoginSuccess = (loginData: LoginResponseData) => {
    const targetPath = ROLE_HOME_PATH[loginData.user.role];
    setSession(loginData);
    setSelection(null);
    setAction(null);
    setDetail(null);
    navigateToPath(targetPath);
    setCurrentPath(targetPath);
  };

  const handleLogout = async () => {
    await ojtApiClient.logout();
    setSelection(null);
    setAction(null);
    setDetail(null);
    setSession(null);
    navigateToPath(LOGIN_PATH);
    setCurrentPath(LOGIN_PATH);
  };

  if (!session) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  if (session.user.mustChangePassword) {
    return (
      <ForcedChangePasswordPage
        displayName={session.user.displayName}
        email={session.user.email}
        onDone={() => setSession(ojtApiClient.getSession())}
        onLogout={() => void handleLogout()}
      />
    );
  }

  const selectionFor = (ctx: AppShellSlotContext) =>
    selection && selection.studentId === ctx.auth.userId ? selection : null;

  const openSubmitModal = (ctx: AppShellSlotContext) => {
    const current = selectionFor(ctx);
    const student = ctx.currentStudent;
    if (!current?.nv1 || !student) return;
    setAction({
      type: 'SUBMIT_APPLICATIONS',
      nv1: current.nv1,
      nv2: current.nv2 ?? undefined,
      snapshot: toSnapshot(student, ctx.serverTime),
    });
  };

  const choosePreference = (ctx: AppShellSlotContext, position: PositionItem, priority: ApplicationPriority) => {
    const current = selectionFor(ctx) ?? { studentId: ctx.auth.userId, nv1: null, nv2: null };
    const next = { ...current };
    if (priority === 'NV1') {
      next.nv1 = position;
      if (next.nv2?.id === position.id) next.nv2 = null;
    } else {
      next.nv2 = position;
      if (next.nv1?.id === position.id) next.nv1 = null;
    }
    setSelection(next);
  };

  const renderSubmitBar = (ctx: AppShellSlotContext) => {
    const current = selectionFor(ctx);
    if (ctx.auth.role !== 'STUDENT' || ctx.hasSubmitted || !current || (!current.nv1 && !current.nv2)) return null;
    const student = ctx.currentStudent;
    return (
      <div role="region" aria-label="Nguyện vọng đã chọn" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b6dfed] bg-[#eef5f7] px-4 py-3 text-sm text-[#002941]">
        <div className="space-y-1">
          <p><strong>NV1:</strong> {current.nv1 ? `${current.nv1.title} · ${current.nv1.companyName}` : 'Chưa chọn (bắt buộc)'}</p>
          <p><strong>NV2:</strong> {current.nv2 ? `${current.nv2.title} · ${current.nv2.companyName}` : 'Không chọn (tùy chọn)'}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setSelection(null)} className="rounded-lg border border-[#002941] px-3 py-2 font-bold">Bỏ chọn</button>
          <button
            type="button"
            disabled={!current.nv1 || !student}
            onClick={() => openSubmitModal(ctx)}
            className="rounded-lg bg-[#002941] px-3 py-2 font-bold text-white disabled:opacity-50"
          >
            Kiểm tra &amp; nộp
          </button>
        </div>
      </div>
    );
  };

  const renderAdminTools = (ctx: AppShellSlotContext) => {
    if (ctx.auth.role !== 'ADMIN' || !ctx.adminOverview || !ctx.activePeriod) return null;
    const overview = ctx.adminOverview;
    const periodId = ctx.activePeriod.id;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
        <p className="text-[#002941]">
          <strong>{overview.counts.AWAITING_SCHOOL}</strong> SV chờ trường xử lý ·{' '}
          <strong>{overview.counts.NOT_APPLIED}</strong> SV chưa ứng tuyển ·{' '}
          <strong>{overview.availablePositions.length}</strong> vị trí còn chỗ
        </p>
        <button
          type="button"
          onClick={() => setAction({ type: 'ALLOCATE_STUDENT', periodId, students: overview.students, positions: overview.availablePositions })}
          className="rounded-lg bg-[#002941] px-3 py-2 font-bold text-white"
        >
          Phân bổ sinh viên
        </button>
      </div>
    );
  };

  return (
    <AppShell
      sessionUser={session.user}
      onLogout={handleLogout}
      onTriggerAction={setAction}
      onCompanyCreatePosition={() => setCompanyFormNonce((prev) => prev + 1)}
      renderAdminWorkspace={(ctx) => (
        <AdminWorkspace
          activeTab={toAdminTabId(ctx.activeTab)}
          onChangeTab={(nextTab) => ctx.setActiveTab(nextTab)}
          activePeriod={ctx.activePeriod}
          periods={ctx.periods}
          companies={ctx.companies}
          serverTime={ctx.serverTime}
          positions={ctx.positions}
          applications={ctx.applications}
          interviews={ctx.interviews}
          invitations={ctx.invitations}
          placements={ctx.placements}
          notifications={ctx.notifications}
          adminOverview={ctx.adminOverview}
          onMarkNotificationRead={ctx.markNotificationRead}
          onRefresh={ctx.refreshData}
        />
      )}
      renderStudentWorkspace={(ctx) => {
        const current = selectionFor(ctx);
        return (
          <StudentWorkspace
            activeTab={toStudentTabId(ctx.activeTab)}
            onChangeTab={(nextTab) => ctx.setActiveTab(nextTab)}
            student={ctx.currentStudent}
            defaultStudentMajor={ctx.defaultStudentMajor}
            activePeriod={ctx.activePeriod}
            serverTime={ctx.serverTime}
            hasSubmitted={ctx.hasSubmitted}
            periodStatus={ctx.studentPeriodStatus}
            companies={ctx.companies}
            positions={ctx.positions}
            filters={ctx.filters}
            onFilterChange={ctx.setFilters}
            applications={ctx.applications}
            interviews={ctx.interviews}
            invitations={ctx.invitations}
            placements={ctx.placements}
            notifications={ctx.notifications}
            onMarkNotificationRead={ctx.markNotificationRead}
            selectedNv1={current?.nv1 ?? null}
            selectedNv2={current?.nv2 ?? null}
            onSelectPosition={setDetail}
            onSelectPreference={(position, priority) => choosePreference(ctx, position, priority)}
            onClearPreferences={() => setSelection(null)}
            onOpenSubmitModal={() => openSubmitModal(ctx)}
            onTriggerAction={setAction}
          />
        );
      }}
      renderCompanyWorkspace={(ctx) => (
        <CompanyWorkspace
          activeTab={toCompanyTabId(ctx.activeTab)}
          onChangeTab={(nextTab) => ctx.setActiveTab(nextTab)}
          activePeriod={ctx.activePeriod}
          serverTime={ctx.serverTime}
          positions={ctx.positions}
          applications={ctx.applications}
          interviews={ctx.interviews}
          invitations={ctx.invitations}
          placements={ctx.placements}
          notifications={ctx.notifications}
          focusFormNonce={companyFormNonce}
          onSelectPositionDetail={setDetail}
          onMarkNotificationRead={ctx.markNotificationRead}
          onTriggerAction={setAction}
          onRefresh={ctx.refreshData}
        />
      )}
      renderPositionGrid={(ctx) => {
        const current = selectionFor(ctx);
        return (
          <div className="space-y-4">
            {renderAdminTools(ctx)}
            {renderSubmitBar(ctx)}
            <PositionCardGrid
              positions={ctx.positions}
              viewerRole={ctx.auth.role}
              studentMajor={ctx.currentStudent?.major}
              serverNow={ctx.serverTime}
              selectedNv1Id={current?.nv1?.id ?? null}
              selectedNv2Id={current?.nv2?.id ?? null}
              hasSubmittedInPeriod={ctx.hasSubmitted}
              onSelectPosition={setDetail}
              onSelectPreference={ctx.auth.role === 'STUDENT' ? (position, priority) => choosePreference(ctx, position, priority) : undefined}
            />
          </div>
        );
      }}
      renderApplicationCards={(ctx) => (
        <ApplicationStatusCards
          viewerRole={ctx.auth.role}
          applications={ctx.applications}
          positions={ctx.positions}
          interviews={ctx.interviews}
          invitations={ctx.invitations}
          placements={ctx.placements}
          serverNow={ctx.serverTime}
          onTriggerAction={setAction}
        />
      )}
      renderDetailModal={(ctx) => (
        <>
          {detail && (
            <PositionDetailModal
              position={detail}
              serverNow={ctx.serverTime}
              studentMajor={ctx.currentStudent?.major}
              hasSubmitted={ctx.hasSubmitted}
              onSelectPreference={ctx.auth.role === 'STUDENT'
                ? (priority) => { choosePreference(ctx, detail, priority); setDetail(null); }
                : undefined}
              onClose={() => setDetail(null)}
            />
          )}
          {action && (
            <WorkflowActionModal
              action={action}
              client={ojtApiClient}
              serverNow={ctx.serverTime}
              invitations={ctx.invitations}
              onClose={() => setAction(null)}
              onComplete={() => {
                if (action.type === 'SUBMIT_APPLICATIONS') setSelection(null);
                setAction(null);
                void ctx.refreshData();
              }}
            />
          )}
        </>
      )}
    />
  );
}
