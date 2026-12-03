import type {
  ApplicationPriority,
  CompanyProfile,
  InvitationItem,
  MajorCode,
  NotificationItem,
  OjtPeriod,
  PlacementItem,
  PositionFilterState,
  PositionItem,
  StudentPeriodStatus,
  StudentProfile,
} from '@shared/contracts/ojt-contract';
import { useState } from 'react';
import type {
  AnyApplicationRecord,
  AnyInterviewRecord,
  StatusCardWorkflowTrigger,
} from '../cards/ApplicationStatusCards';
import { AnimatedTabPanel } from '../shared/AnimatedTabPanel';
import { StudentSnapshotCvDialog } from '../shared/StudentSnapshotCvDialog';
import { StudentDashboardTab } from './StudentDashboardTab';
import { StudentDiscoveryTab } from './StudentDiscoveryTab';
import { StudentProfileFormTab } from './StudentProfileFormTab';

export type StudentTabId = 'sv-home' | 'sv-find' | 'sv-profile';
const STUDENT_TAB_ORDER: readonly StudentTabId[] = ['sv-home', 'sv-find', 'sv-profile'];

export interface StudentWorkspaceProps {
  activeTab: StudentTabId;
  onChangeTab: (tab: StudentTabId) => void;
  student: StudentProfile | null;
  defaultStudentMajor?: MajorCode;
  activePeriod: OjtPeriod | null;
  serverTime: string;
  hasSubmitted: boolean;
  periodStatus: StudentPeriodStatus;
  companies: ReadonlyArray<CompanyProfile>;
  positions: ReadonlyArray<PositionItem>;
  filters: PositionFilterState;
  onFilterChange: (nextFilters: PositionFilterState) => void;
  applications: ReadonlyArray<AnyApplicationRecord>;
  interviews: ReadonlyArray<AnyInterviewRecord>;
  invitations: ReadonlyArray<InvitationItem>;
  placements: ReadonlyArray<PlacementItem>;
  notifications: ReadonlyArray<NotificationItem>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  selectedNv1: PositionItem | null;
  selectedNv2: PositionItem | null;
  onSelectPosition: (position: PositionItem) => void;
  onSelectPreference: (position: PositionItem, priority: ApplicationPriority) => void;
  onClearPreferences: () => void;
  onOpenSubmitModal: () => void;
  onTriggerAction: (trigger: StatusCardWorkflowTrigger) => void;
}

export function StudentWorkspace({
  activeTab,
  onChangeTab,
  student,
  defaultStudentMajor,
  activePeriod,
  serverTime,
  hasSubmitted,
  periodStatus,
  companies,
  positions,
  filters,
  onFilterChange,
  applications,
  interviews,
  invitations,
  placements,
  notifications,
  onMarkNotificationRead,
  selectedNv1,
  selectedNv2,
  onSelectPosition,
  onSelectPreference,
  onClearPreferences,
  onOpenSubmitModal,
  onTriggerAction,
}: StudentWorkspaceProps) {
  const [inspectingCv, setInspectingCv] = useState(false);

  const activeProfile = applications[0]?.snapshot ?? student;

  return (
    <div data-testid="student-workspace" className="space-y-6">
      <AnimatedTabPanel activeKey={activeTab} order={STUDENT_TAB_ORDER}>
        {activeTab === 'sv-home' && (
          <StudentDashboardTab
            student={student}
            serverTime={serverTime}
            hasSubmitted={hasSubmitted}
            periodStatus={periodStatus}
            activePeriod={activePeriod}
            positions={positions}
            applications={applications}
            interviews={interviews}
            invitations={invitations}
            placements={placements}
            notifications={notifications}
            onMarkNotificationRead={onMarkNotificationRead}
            onTriggerAction={onTriggerAction}
            onOpenDiscovery={() => onChangeTab('sv-find')}
            onOpenProfileForm={() => onChangeTab('sv-profile')}
            onInspectSnapshot={() => setInspectingCv(true)}
          />
        )}

        {activeTab === 'sv-find' && (
          <StudentDiscoveryTab
            companies={companies}
            positions={positions}
            filters={filters}
            onFilterChange={onFilterChange}
            defaultStudentMajor={defaultStudentMajor}
            serverTime={serverTime}
            hasSubmitted={hasSubmitted}
            selectedNv1={selectedNv1}
            selectedNv2={selectedNv2}
            onSelectPosition={onSelectPosition}
            onSelectPreference={onSelectPreference}
            onClearPreferences={onClearPreferences}
            onOpenSubmitModal={onOpenSubmitModal}
            onOpenProfileForm={() => onChangeTab('sv-profile')}
          />
        )}

        {activeTab === 'sv-profile' && (
          <StudentProfileFormTab
            student={student}
            activePeriod={activePeriod}
            serverTime={serverTime}
            hasSubmitted={hasSubmitted}
            applications={applications}
            selectedNv1={selectedNv1}
            selectedNv2={selectedNv2}
            onInspectCv={() => setInspectingCv(true)}
            onOpenDiscovery={() => onChangeTab('sv-find')}
            onOpenDashboard={() => onChangeTab('sv-home')}
            onOpenSubmitModal={onOpenSubmitModal}
          />
        )}
      </AnimatedTabPanel>

      {inspectingCv && activeProfile && (
        <StudentSnapshotCvDialog
          profile={activeProfile}
          capturedAt={applications[0]?.submittedAt}
          onClose={() => setInspectingCv(false)}
        />
      )}
    </div>
  );
}
