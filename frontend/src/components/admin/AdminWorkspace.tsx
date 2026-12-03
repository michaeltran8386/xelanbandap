import type {
  AdminOverviewSummary,
  CompanyProfile,
  InvitationItem,
  NotificationItem,
  OjtPeriod,
  PlacementItem,
  PositionItem,
  StudentPeriodStatus,
  StudentProfile,
  StudentStatusSummary,
} from '@shared/contracts/ojt-contract';
import { FileText, Mail, Phone, Send, XCircle } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { isUploadedCvUrl, ojtApiClient } from '../../api/ojt-client';
import { AnimatedTabPanel } from '../shared/AnimatedTabPanel';
import { CvOpenButton } from '../shared/CvOpenButton';
import type { AnyApplicationRecord, AnyInterviewRecord } from '../cards/ApplicationStatusCards';
import { OjtDialog, PositionDetailModal } from '../modal/PositionDetailModal';
import { AdminAllocationTab } from './AdminAllocationTab';
import { AdminAutoAllocationPanel } from './AdminAutoAllocationPanel';
import { AdminPeriodsTab } from './AdminPeriodsTab';
import { AdminAccountsTab } from './AdminAccountsTab';
import { AdminApplicationsTab } from './AdminApplicationsTab';
import { AdminCompaniesTab } from './AdminCompaniesTab';
import {
  buildCompanySummaries,
  buildStudentsCsv,
  formatGpa,
  STUDENT_PERIOD_META,
  triggerCsvDownload,
  type AdminTabId,
} from './admin-helpers';
import { AdminOverviewTab } from './AdminOverviewTab';
import { AdminStudentsTab } from './AdminStudentsTab';

const ADMIN_TAB_ORDER: readonly AdminTabId[] = [
  'admin-overview',
  'admin-students',
  'admin-applications',
  'admin-companies',
  'admin-allocation',
  'admin-periods',
  'admin-accounts',
];

export interface AdminWorkspaceProps {
  activeTab: AdminTabId;
  onChangeTab: (tab: AdminTabId) => void;
  activePeriod: OjtPeriod | null;
  periods: readonly OjtPeriod[];
  companies: readonly CompanyProfile[];
  serverTime: string;
  positions: readonly PositionItem[];
  applications: readonly AnyApplicationRecord[];
  interviews: readonly AnyInterviewRecord[];
  invitations: readonly InvitationItem[];
  placements: readonly PlacementItem[];
  notifications: readonly NotificationItem[];
  adminOverview: AdminOverviewSummary | null;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export function AdminWorkspace({
  activeTab,
  onChangeTab,
  activePeriod,
  periods,
  companies,
  serverTime,
  positions,
  applications,
  interviews,
  invitations,
  placements,
  notifications,
  adminOverview,
  onMarkNotificationRead,
  onRefresh,
}: AdminWorkspaceProps) {
  const [busyPositionId, setBusyPositionId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const [detailPosition, setDetailPosition] = useState<PositionItem | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PositionItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [cvPreview, setCvPreview] = useState<{
    student: StudentProfile;
    status: StudentPeriodStatus;
  } | null>(null);

  const [sendToCompanyRows, setSendToCompanyRows] = useState<
    readonly StudentStatusSummary[] | null
  >(null);
  const [targetCompanyId, setTargetCompanyId] = useState<string>('COMP_FPT');

  const [appPresetCompanyId, setAppPresetCompanyId] = useState<string>('ALL');
  const [appPresetPositionId, setAppPresetPositionId] = useState<string>('ALL');
  const [appPresetStudentId, setAppPresetStudentId] = useState<string>('');
  const [companyPresetId, setCompanyPresetId] = useState<string>('ALL');
  const [allocationPresetStudentId, setAllocationPresetStudentId] = useState<string>('');

  const students = adminOverview?.students ?? [];
  const availablePositions = adminOverview?.availablePositions ?? [];
  const companySummaries = useMemo(() => buildCompanySummaries(positions, companies), [positions, companies]);
  const positionById = useMemo(
    () => new Map(positions.map((p) => [p.id, p])),
    [positions],
  );

  const handleApprovePosition = async (position: PositionItem) => {
    setBusyPositionId(position.id);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await ojtApiClient.createOrUpdatePosition({ action: 'APPROVE' }, position.id);
      setBannerSuccess(`Đã duyệt tin "${position.title}" của ${position.companyName}.`);
      await onRefresh();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Không thể duyệt tin tuyển dụng này.',
      );
    } finally {
      setBusyPositionId(null);
    }
  };

  const handleConfirmReject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rejectTarget) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 10) return;

    setBusyPositionId(rejectTarget.id);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await ojtApiClient.createOrUpdatePosition(
        { action: 'REJECT', reason: trimmed },
        rejectTarget.id,
      );
      setBannerSuccess(
        `Đã từ chối tin "${rejectTarget.title}" và gửi lý do cho ${rejectTarget.companyName}.`,
      );
      setRejectTarget(null);
      setRejectReason('');
      await onRefresh();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Không thể từ chối tin tuyển dụng này.',
      );
    } finally {
      setBusyPositionId(null);
    }
  };

  const handleAllocateStudent = async (payload: {
    periodId: string;
    studentId: string;
    positionId: string;
  }) => {
    await ojtApiClient.allocateStudent(payload);
    await onRefresh();
  };

  const openApplicationsForPosition = (positionId: string) => {
    setAppPresetCompanyId('ALL');
    setAppPresetPositionId(positionId);
    setAppPresetStudentId('');
    onChangeTab('admin-applications');
  };

  const openApplicationsForCompany = (companyId: string) => {
    setAppPresetCompanyId(companyId);
    setAppPresetPositionId('ALL');
    setAppPresetStudentId('');
    onChangeTab('admin-applications');
  };

  const openApplicationsForStudent = (studentId: string) => {
    setAppPresetCompanyId('ALL');
    setAppPresetPositionId('ALL');
    setAppPresetStudentId(studentId);
    onChangeTab('admin-applications');
  };

  const openCompanyDetail = (companyId: string) => {
    setCompanyPresetId(companyId);
    onChangeTab('admin-companies');
  };

  const openAllocationForStudent = (studentId: string) => {
    setAllocationPresetStudentId(studentId);
    onChangeTab('admin-allocation');
  };

  const handleConfirmSendListToCompany = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sendToCompanyRows) return;
    const company = companySummaries.find((c) => c.profile.id === targetCompanyId)?.profile;
    const csv = buildStudentsCsv(sendToCompanyRows, positionById);
    triggerCsvDownload(`ho-so-sv-${targetCompanyId.toLowerCase()}.csv`, csv);
    setBannerSuccess(
      `Đã xuất & chuẩn bị gói danh sách ${sendToCompanyRows.length} sinh viên gửi ${company?.name ?? targetCompanyId}.`,
    );
    setSendToCompanyRows(null);
  };

  return (
    <div className="space-y-5">
      {bannerError && (
        <div
          role="alert"
          className="ojt-banner-enter flex items-center justify-between gap-3 rounded-xl border border-[#FD6E6E] bg-[#FFF4F3] px-4 py-3 text-xs font-semibold text-[#9F2C2C]"
        >
          <span>{bannerError}</span>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            className="rounded px-2 py-0.5 hover:bg-white"
          >
            Đóng
          </button>
        </div>
      )}

      {bannerSuccess && (
        <div
          role="status"
          className="ojt-banner-enter flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900"
        >
          <span>{bannerSuccess}</span>
          <button
            type="button"
            onClick={() => setBannerSuccess(null)}
            className="rounded px-2 py-0.5 hover:bg-white"
          >
            Đóng
          </button>
        </div>
      )}

      <AnimatedTabPanel activeKey={activeTab} order={ADMIN_TAB_ORDER} className="space-y-6">
        {activeTab === 'admin-overview' && (
          <AdminOverviewTab
            positions={positions}
            companySummaries={companySummaries}
            notifications={notifications}
            serverTime={serverTime}
            busyPositionId={busyPositionId}
            onApprovePosition={(pos) => void handleApprovePosition(pos)}
            onRequestRejectPosition={(pos) => {
              setRejectTarget(pos);
              setRejectReason('');
            }}
            onInspectPosition={setDetailPosition}
            onInspectCompany={openCompanyDetail}
            onInspectApplicationsForPosition={openApplicationsForPosition}
            onMarkNotificationRead={(id) => void onMarkNotificationRead(id)}
            onGoToCompaniesTab={() => {
              setCompanyPresetId('ALL');
              onChangeTab('admin-companies');
            }}
          />
        )}

        {activeTab === 'admin-students' && (
          <AdminStudentsTab
            students={students}
            positions={positions}
            activePeriod={activePeriod}
            onInspectStudentCv={(student, status) => setCvPreview({ student, status })}
            onAllocateStudent={openAllocationForStudent}
            onInspectStudentApplications={openApplicationsForStudent}
            onRefresh={onRefresh}
            onOpenSendToCompany={(rows) => {
              setTargetCompanyId(companySummaries[0]?.profile.id ?? 'COMP_FPT');
              setSendToCompanyRows(rows);
            }}
          />
        )}

        {activeTab === 'admin-applications' && (
          <AdminApplicationsTab
            key={`${appPresetCompanyId}-${appPresetPositionId}-${appPresetStudentId}`}
            applications={applications}
            interviews={interviews}
            invitations={invitations}
            placements={placements}
            positions={positions}
            students={students}
            companySummaries={companySummaries}
            initialCompanyId={appPresetCompanyId}
            initialPositionId={appPresetPositionId}
            initialStudentId={appPresetStudentId}
            onInspectStudentCv={(student, status) => setCvPreview({ student, status })}
            onAllocateStudent={openAllocationForStudent}
          />
        )}

        {activeTab === 'admin-companies' && (
          <AdminCompaniesTab
            key={companyPresetId}
            companySummaries={companySummaries}
            positions={positions}
            serverTime={serverTime}
            initialCompanyId={companyPresetId}
            busyPositionId={busyPositionId}
            onInspectPosition={setDetailPosition}
            onApprovePosition={(pos) => void handleApprovePosition(pos)}
            onRequestRejectPosition={(pos) => {
              setRejectTarget(pos);
              setRejectReason('');
            }}
            onInspectApplicationsForCompany={openApplicationsForCompany}
            onInspectApplicationsForPosition={openApplicationsForPosition}
          />
        )}

        {activeTab === 'admin-accounts' && (
          <AdminAccountsTab companySummaries={companySummaries} students={students} />
        )}

        {activeTab === 'admin-periods' && (
          <AdminPeriodsTab periods={periods} serverTime={serverTime} onRefresh={onRefresh} />
        )}

        {activeTab === 'admin-allocation' && (
          <>
            <AdminAutoAllocationPanel
              activePeriod={activePeriod}
              availablePositions={availablePositions}
              onRefresh={onRefresh}
            />
            <AdminAllocationTab
              activePeriod={activePeriod}
              serverTime={serverTime}
              students={students}
              availablePositions={availablePositions}
              allPositions={positions}
              applications={applications}
              placements={placements}
              initialStudentId={allocationPresetStudentId}
              onAllocate={handleAllocateStudent}
              onInspectStudentCv={(student, status) => setCvPreview({ student, status })}
            />
          </>
        )}
      </AnimatedTabPanel>

      {/* Position Detail Modal */}
      {detailPosition && (
        <PositionDetailModal
          position={detailPosition}
          serverNow={serverTime}
          onClose={() => setDetailPosition(null)}
        />
      )}

      {/* Reject Position Modal (requires >= 10 chars reason per BR-POS-004) */}
      {rejectTarget && (
        <OjtDialog
          title={`Từ chối tin: ${rejectTarget.title}`}
          busy={busyPositionId === rejectTarget.id}
          onClose={() => setRejectTarget(null)}
        >
          <form onSubmit={handleConfirmReject} className="space-y-4 text-sm">
            <p className="text-[#334E5C]">
              Đơn vị đăng tin: <strong>{rejectTarget.companyName}</strong>. Tin sẽ chuyển sang trạng thái <em>Bị từ chối</em> để doanh nghiệp chỉnh sửa và gửi duyệt lại (BR-POS-004).
            </p>
            <label className="block space-y-1">
              <span className="font-bold text-[#002941]">
                Lý do từ chối (tối thiểu 10 ký tự)
              </span>
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Ví dụ: Cần bổ sung mô tả công việc chi tiết và chuẩn đầu ra theo ngành..."
                className="w-full rounded-lg border border-[#DCE7EC] p-3 text-sm text-[#002941]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-lg border border-[#DCE7EC] px-4 py-2 text-xs font-semibold text-[#334E5C]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={
                  rejectReason.trim().length < 10 || busyPositionId === rejectTarget.id
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FD6E6E] bg-[#FFF4F3] px-4 py-2 text-xs font-bold text-[#9F2C2C] disabled:opacity-50"
              >
                <XCircle size={14} aria-hidden="true" />
                {busyPositionId === rejectTarget.id ? 'Đang xử lý…' : 'Xác nhận từ chối'}
              </button>
            </div>
          </form>
        </OjtDialog>
      )}

      {/* Student Profile & CV Preview Modal */}
      {cvPreview && (
        <OjtDialog
          title={`Hồ sơ & CV: ${cvPreview.student.fullName}`}
          onClose={() => setCvPreview(null)}
        >
          <div className="space-y-4 text-sm text-[#334E5C]">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EEF5F7] p-3.5">
              <div>
                <p className="font-bold text-[#002941]">
                  {cvPreview.student.fullName} · {cvPreview.student.studentCode}
                </p>
                <p className="text-xs text-[#5B8797]">
                  Ngành {cvPreview.student.major} · GPA {formatGpa(cvPreview.student.gpa)}
                </p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STUDENT_PERIOD_META[cvPreview.status].badgeClass}`}
              >
                {STUDENT_PERIOD_META[cvPreview.status].label}
              </span>
            </div>

            <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[#DCE7EC] p-3.5 text-xs sm:grid-cols-2">
              <div>
                <dt className="font-bold text-[#5B8797]">Email</dt>
                <dd className="mt-0.5 flex items-center gap-1 text-[#002941]">
                  <Mail size={13} aria-hidden="true" />
                  {cvPreview.student.email}
                </dd>
              </div>
              <div>
                <dt className="font-bold text-[#5B8797]">Điện thoại</dt>
                <dd className="mt-0.5 flex items-center gap-1 text-[#002941]">
                  <Phone size={13} aria-hidden="true" />
                  {cvPreview.student.phone}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="font-bold text-[#5B8797]">Kỹ năng</dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">
                  {cvPreview.student.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-md bg-[#EEF5F7] px-2 py-0.5 font-semibold text-[#002941]"
                    >
                      {skill}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>

            <div className="rounded-xl border border-[#DCE7EC] bg-[#F4F8FA] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <FileText size={20} aria-hidden="true" className="text-[#9F2C2C]" />
                  <div>
                    <p className="text-xs font-bold text-[#002941]">
                      {cvPreview.student.cvFileName}
                    </p>
                    <p className="text-[11px] text-[#5B8797]">
                      {isUploadedCvUrl(cvPreview.student.cvFileUrl)
                        ? `PDF · ${(cvPreview.student.cvSizeBytes / 1024 / 1024).toFixed(2)} MB · sinh viên đã tải lên`
                        : 'Chưa tải CV lên (đang dùng thông tin CV mặc định / CV học vụ)'}
                    </p>
                  </div>
                </div>
                {isUploadedCvUrl(cvPreview.student.cvFileUrl) && (
                  <CvOpenButton cvFileUrl={cvPreview.student.cvFileUrl} />
                )}
              </div>

            </div>
          </div>
        </OjtDialog>
      )}

      {/* Send Student List to Company Dialog */}
      {sendToCompanyRows && (
        <OjtDialog
          title="Gửi danh sách Sinh viên cho Doanh nghiệp"
          onClose={() => setSendToCompanyRows(null)}
        >
          <form onSubmit={handleConfirmSendListToCompany} className="space-y-4 text-sm">
            <p className="text-[#334E5C]">
              Đã chọn <strong>{sendToCompanyRows.length} sinh viên</strong> (bao gồm MSSV, ngành, GPA, email, SĐT và tên file CV). Hệ thống sẽ tải xuống file CSV chuẩn UTF-8 để gửi trực tiếp cho đơn vị tiếp nhận.
            </p>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#002941]">Chọn Doanh nghiệp nhận</span>
              <select
                value={targetCompanyId}
                onChange={(e) => setTargetCompanyId(e.target.value)}
                className="w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2 text-xs font-semibold text-[#002941]"
              >
                {companySummaries.map(({ profile }) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name} ({profile.contactEmail})
                  </option>
                ))}
              </select>
            </label>
            <div className="max-h-40 overflow-y-auto rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] p-3 text-xs">
              <ul className="space-y-1">
                {sendToCompanyRows.map(({ student }) => (
                  <li key={student.id} className="flex justify-between gap-2 text-[#002941]">
                    <span>
                      <strong>{student.fullName}</strong> ({student.studentCode})
                    </span>
                    <span className="text-[#5B8797]">
                      {student.major} · {student.cvFileName}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSendToCompanyRows(null)}
                className="rounded-lg border border-[#DCE7EC] px-4 py-2 text-xs font-semibold text-[#334E5C]"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#002941] px-4 py-2 text-xs font-bold text-white"
              >
                <Send size={14} aria-hidden="true" />
                Xuất &amp; Gửi danh sách
              </button>
            </div>
          </form>
        </OjtDialog>
      )}
    </div>
  );
}
