import type {
  InvitationItem,
  NotificationItem,
  OjtPeriod,
  PlacementItem,
  PositionItem,
} from '@shared/contracts/ojt-contract';
import { useState } from 'react';
import type {
  AnyApplicationRecord,
  AnyInterviewRecord,
  StatusCardWorkflowTrigger,
} from '../cards/ApplicationStatusCards';
import { AnimatedTabPanel } from '../shared/AnimatedTabPanel';
import { StudentSnapshotCvDialog } from '../shared/StudentSnapshotCvDialog';
import { CompanyCandidatesTab } from './CompanyCandidatesTab';
import { CompanyInterviewsPlacementsTab } from './CompanyInterviewsPlacementsTab';
import { CompanyPositionsTab } from './CompanyPositionsTab';

export type CompanyTabId = 'dv-positions' | 'dv-candidates' | 'dv-interviews';
const COMPANY_TAB_ORDER: readonly CompanyTabId[] = ['dv-positions', 'dv-candidates', 'dv-interviews'];

export interface CompanyWorkspaceProps {
  activeTab: CompanyTabId;
  onChangeTab: (tab: CompanyTabId) => void;
  activePeriod: OjtPeriod | null;
  serverTime: string;
  positions: ReadonlyArray<PositionItem>;
  applications: ReadonlyArray<AnyApplicationRecord>;
  interviews: ReadonlyArray<AnyInterviewRecord>;
  invitations: ReadonlyArray<InvitationItem>;
  placements: ReadonlyArray<PlacementItem>;
  notifications: ReadonlyArray<NotificationItem>;
  focusFormNonce: number;
  onSelectPositionDetail: (position: PositionItem) => void;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onTriggerAction: (trigger: StatusCardWorkflowTrigger) => void;
  onRefresh: () => Promise<void>;
}

export function CompanyWorkspace({
  activeTab,
  onChangeTab,
  activePeriod,
  serverTime,
  positions,
  applications,
  interviews,
  invitations,
  placements,
  notifications,
  focusFormNonce,
  onSelectPositionDetail,
  onMarkNotificationRead,
  onTriggerAction,
  onRefresh,
}: CompanyWorkspaceProps) {
  const [selectedPositionId, setSelectedPositionId] = useState<string>('');
  const [inspectingApp, setInspectingApp] = useState<AnyApplicationRecord | null>(
    null,
  );

  const inspectingPosition = inspectingApp
    ? positions.find((p) => p.id === inspectingApp.positionId)
    : undefined;

  return (
    <div data-testid="company-workspace" className="space-y-6">
      <AnimatedTabPanel activeKey={activeTab} order={COMPANY_TAB_ORDER}>
        {activeTab === 'dv-positions' && (
          <CompanyPositionsTab
            activePeriod={activePeriod}
            serverTime={serverTime}
            positions={positions}
            applications={applications}
            notifications={notifications}
            focusFormNonce={focusFormNonce}
            onSelectPositionDetail={onSelectPositionDetail}
            onViewCandidatesForPosition={(posId) => {
              setSelectedPositionId(posId);
              onChangeTab('dv-candidates');
            }}
            onMarkNotificationRead={onMarkNotificationRead}
            onRefresh={onRefresh}
          />
        )}

        {activeTab === 'dv-candidates' && (
          <CompanyCandidatesTab
            serverTime={serverTime}
            positions={positions}
            applications={applications}
            interviews={interviews}
            invitations={invitations}
            placements={placements}
            selectedPositionId={selectedPositionId}
            onSelectPositionId={setSelectedPositionId}
            onInspectCandidateCv={setInspectingApp}
            onTriggerAction={onTriggerAction}
            onRefresh={onRefresh}
          />
        )}

        {activeTab === 'dv-interviews' && (
          <CompanyInterviewsPlacementsTab
            serverTime={serverTime}
            positions={positions}
            applications={applications}
            interviews={interviews}
            invitations={invitations}
            placements={placements}
            onTriggerAction={onTriggerAction}
            onRefresh={onRefresh}
          />
        )}
      </AnimatedTabPanel>

      {inspectingApp && (
        <StudentSnapshotCvDialog
          profile={inspectingApp.snapshot}
          capturedAt={inspectingApp.submittedAt}
          positionTitle={inspectingPosition?.title}
          companyName={inspectingPosition?.companyName}
          companyDecisionReason={inspectingApp.companyDecisionReason}
          internalNote={
            'internalNote' in inspectingApp ? inspectingApp.internalNote : undefined
          }
          onClose={() => setInspectingApp(null)}
        />
      )}
    </div>
  );
}
