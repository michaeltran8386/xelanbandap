import type {
  MajorCode,
  OjtPeriod,
  PositionItem,
  StudentPeriodStatus,
  StudentProfile,
  StudentStatusSummary,
} from '@shared/contracts/ojt-contract';
import {
  BellRing,
  Download,
  Eye,
  FileText,
  Search,
  Send,
  UserPlus,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import type { BroadcastAudience } from '@shared/contracts/ojt-contract';
import { ojtApiClient } from '../../api/ojt-client';
import { AdminStudentImportDialog } from './AdminStudentImportDialog';
import {
  buildStudentsCsv,
  formatGpa,
  STUDENT_PERIOD_META,
  triggerCsvDownload,
} from './admin-helpers';
import { Pagination, usePagination } from '../shared/Pagination';

export interface DispatchedAnnouncement {
  id: string;
  targetLabel: string;
  recipientCount: number;
  title: string;
  message: string;
  sentAt: string;
}

export interface AdminStudentsTabProps {
  students: readonly StudentStatusSummary[];
  positions: readonly PositionItem[];
  activePeriod: OjtPeriod | null;
  onInspectStudentCv: (student: StudentProfile, status: StudentPeriodStatus) => void;
  onAllocateStudent: (studentId: string) => void;
  onInspectStudentApplications: (studentId: string) => void;
  onOpenSendToCompany: (selectedStudents: readonly StudentStatusSummary[]) => void;
  onRefresh: () => Promise<void>;
}

type AudienceKey = 'NOT_APPLIED' | 'AWAITING_SCHOOL' | 'IN_PROGRESS' | 'SELECTED' | 'ALL' | 'ALL_COMPANIES';

const AUDIENCE_TO_API: Record<AudienceKey, BroadcastAudience> = {
  NOT_APPLIED: 'NOT_APPLIED',
  AWAITING_SCHOOL: 'AWAITING_SCHOOL',
  IN_PROGRESS: 'IN_PROGRESS',
  SELECTED: 'SELECTED_STUDENTS',
  ALL: 'ALL_STUDENTS',
  ALL_COMPANIES: 'ALL_COMPANIES',
};

const TEMPLATES: ReadonlyArray<{
  id: string;
  chipLabel: string;
  audience: AudienceKey;
  title: string;
  message: string;
}> = [
  {
    id: 'remind-form',
    chipLabel: 'Nhắc điền form đăng ký',
    audience: 'NOT_APPLIED',
    title: 'Nhắc nhở hoàn tất đăng ký nguyện vọng OJT',
    message:
      'Hiện hệ thống ghi nhận bạn chưa nộp đơn nguyện vọng NV1/NV2 trong đợt OJT. Vui lòng hoàn thiện CV PDF và đăng ký trước hạn để tránh phải chờ Nhà trường xếp chỗ.',
  },
  {
    id: 'nv1-to-nv2',
    chipLabel: 'Báo rớt & chuyển NV2',
    audience: 'IN_PROGRESS',
    title: 'Thông báo chuyển xử lý Nguyện vọng 2 (NV2)',
    message:
      'Đơn NV1 của bạn đã kết thúc không thành công và hệ thống đã tự động chuyển sang NV2 (nếu còn hiệu lực). Vui lòng theo dõi lịch phỏng vấn từ đơn vị mới.',
  },
  {
    id: 'school-allocation',
    chipLabel: 'Lịch phân bổ OJT từ Trường',
    audience: 'AWAITING_SCHOOL',
    title: 'Thông báo hỗ trợ phân bổ vị trí thực tập từ Nhà trường',
    message:
      'Phòng QHDN đã ghi nhận hồ sơ vào danh sách Chờ trường xử lý và đang ghép vào doanh nghiệp phù hợp chuyên ngành còn chỉ tiêu.',
  },
];

export function AdminStudentsTab({
  students,
  positions,
  activePeriod,
  onInspectStudentCv,
  onAllocateStudent,
  onInspectStudentApplications,
  onOpenSendToCompany,
  onRefresh,
}: AdminStudentsTabProps) {
  const [importOpen, setImportOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StudentPeriodStatus | 'ALL'>('ALL');
  const [majorFilter, setMajorFilter] = useState<MajorCode | 'ALL'>('ALL');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const [audience, setAudience] = useState<AudienceKey>('NOT_APPLIED');
  const [activeTemplateId, setActiveTemplateId] = useState<string>('remind-form');
  const [title, setTitle] = useState(TEMPLATES[0].title);
  const [message, setMessage] = useState(TEMPLATES[0].message);
  const [dispatchHistory, setDispatchHistory] = useState<DispatchedAnnouncement[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const positionById = useMemo(
    () => new Map(positions.map((p) => [p.id, p])),
    [positions],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<StudentPeriodStatus, number> = {
      NOT_APPLIED: 0,
      IN_PROGRESS: 0,
      PLACED: 0,
      AWAITING_SCHOOL: 0,
    };
    for (const row of students) {
      counts[row.periodStatus] += 1;
    }
    return counts;
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter(({ student, periodStatus }) => {
      if (statusFilter !== 'ALL' && periodStatus !== statusFilter) return false;
      if (majorFilter !== 'ALL' && student.major !== majorFilter) return false;
      if (q) {
        const hay = `${student.studentCode} ${student.fullName} ${student.email} ${student.skills.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, search, statusFilter, majorFilter]);
  const paged = usePagination(filteredStudents, `${search}|${statusFilter}|${majorFilter}`);

  const allFilteredSelected =
    filteredStudents.length > 0 &&
    filteredStudents.every(({ student }) => selectedIds.has(student.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(filteredStudents.map(({ student }) => student.id)));
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedRows = useMemo(() => {
    const picked = students.filter(({ student }) => selectedIds.has(student.id));
    return picked.length > 0 ? picked : filteredStudents;
  }, [students, filteredStudents, selectedIds]);

  const audienceTargets = useMemo(() => {
    if (audience === 'ALL' || audience === 'ALL_COMPANIES') return students;
    if (audience === 'SELECTED') {
      return students.filter(({ student }) => selectedIds.has(student.id));
    }
    return students.filter(({ periodStatus }) => periodStatus === audience);
  }, [audience, students, selectedIds]);

  const applyTemplate = (tplId: string) => {
    const tpl = TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setActiveTemplateId(tpl.id);
    setAudience(tpl.audience);
    setTitle(tpl.title);
    setMessage(tpl.message);
  };

  const handleRemindStudent = (studentName: string, periodStatus: StudentPeriodStatus) => {
    if (periodStatus === 'NOT_APPLIED') {
      applyTemplate('remind-form');
      setTitle(`[Nhắc nhở] ${studentName} hoàn tất đăng ký nguyện vọng OJT`);
    } else if (periodStatus === 'AWAITING_SCHOOL') {
      applyTemplate('school-allocation');
    } else {
      applyTemplate('nv1-to-nv2');
    }
  };

  const handleExportCsv = () => {
    const csv = buildStudentsCsv(selectedRows, positionById);
    const periodSlug = activePeriod?.id ?? 'OJT';
    triggerCsvDownload(`danh-sach-sinh-vien-${periodSlug}.csv`, csv);
    setFeedback(`Đã xuất CSV gồm ${selectedRows.length} sinh viên.`);
  };

  const handleSendAnnouncement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSendError(null);
    if (!activePeriod) return;
    if (title.trim().length < 5 || message.trim().length < 10) {
      setSendError('Tiêu đề cần ít nhất 5 ký tự và nội dung ít nhất 10 ký tự.');
      return;
    }
    if (audience !== 'ALL_COMPANIES' && audienceTargets.length === 0) return;

    let recipientCount = 0;
    setSending(true);
    try {
      const res = await ojtApiClient.broadcastNotification({
        periodId: activePeriod.id,
        audience: AUDIENCE_TO_API[audience],
        ...(audience === 'SELECTED' ? { studentIds: [...selectedIds] } : {}),
        title: title.trim(),
        message: message.trim(),
      });
      recipientCount = res.data.recipientCount;
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Không gửi được thông báo.');
      return;
    } finally {
      setSending(false);
    }

    const labels: Record<AudienceKey, string> = {
      NOT_APPLIED: 'SV chưa điền form',
      AWAITING_SCHOOL: 'SV chờ trường xử lý',
      IN_PROGRESS: 'SV đang ứng tuyển (NV1/NV2)',
      SELECTED: 'SV đã chọn trong bảng',
      ALL: 'Tất cả sinh viên trong đợt',
      ALL_COMPANIES: 'Tất cả doanh nghiệp',
    };

    const entry: DispatchedAnnouncement = {
      id: `ANN_${Date.now()}`,
      targetLabel: labels[audience],
      recipientCount,
      title: title.trim(),
      message: message.trim(),
      sentAt: new Intl.DateTimeFormat('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Ho_Chi_Minh',
      }).format(new Date()),
    };

    setDispatchHistory((prev) => [entry, ...prev.slice(0, 4)]);
    setFeedback(`Đã gửi "${entry.title}" tới ${entry.recipientCount} người nhận (${entry.targetLabel}).`);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <section
        aria-label="Công cụ lọc và xuất danh sách sinh viên"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE7EC] bg-white p-4 shadow-xs"
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          <label className="relative min-w-[230px] flex-1">
            <span className="sr-only">Tìm sinh viên theo MSSV, họ tên, kỹ năng</span>
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#5B8797]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo MSSV, họ tên, kỹ năng..."
              className="w-full rounded-lg border border-[#DCE7EC] bg-[#EEF5F7] py-2 pr-3 pl-9 text-sm text-[#002941]"
            />
          </label>
          <select
            aria-label="Lọc theo trạng thái đợt của sinh viên"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StudentPeriodStatus | 'ALL')}
            className="rounded-lg border border-[#DCE7EC] bg-white px-3 py-2 text-sm font-medium text-[#002941]"
          >
            <option value="ALL">Tất cả trạng thái ({students.length})</option>
            <option value="AWAITING_SCHOOL">
              Chờ trường xử lý ({statusCounts.AWAITING_SCHOOL})
            </option>
            <option value="NOT_APPLIED">
              Chưa ứng tuyển ({statusCounts.NOT_APPLIED})
            </option>
            <option value="IN_PROGRESS">
              Đang ứng tuyển ({statusCounts.IN_PROGRESS})
            </option>
            <option value="PLACED">Đã có vị trí ({statusCounts.PLACED})</option>
          </select>
          <select
            aria-label="Lọc sinh viên theo ngành"
            value={majorFilter}
            onChange={(e) => setMajorFilter(e.target.value as MajorCode | 'ALL')}
            className="rounded-lg border border-[#DCE7EC] bg-white px-3 py-2 text-sm font-medium text-[#002941]"
          >
            <option value="ALL">Tất cả chuyên ngành</option>
            <option value="KTPM">KTPM</option>
            <option value="ATTT">ATTT</option>
            <option value="AI">AI</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#002941] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#003b5c]"
          >
            <UserPlus size={14} aria-hidden="true" />
            Nhập danh sách SV
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE7EC] bg-[#EEF5F7] px-3.5 py-2 text-xs font-semibold text-[#334E5C] hover:bg-[#DCE7EC]/70"
          >
            <Download size={14} aria-hidden="true" />
            Xuất CSV ({selectedRows.length})
          </button>
          <button
            type="button"
            onClick={() => onOpenSendToCompany(selectedRows)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#002941] bg-white px-3.5 py-2 text-xs font-semibold text-[#002941] hover:bg-[#EEF5F7]"
          >
            <Send size={14} aria-hidden="true" />
            Gửi danh sách SV cho DN
          </button>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#B6DFED] bg-[#EEF5F7] px-4 py-3 text-xs font-semibold text-[#002941]"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded px-2 py-0.5 text-[#5B8797] hover:bg-white"
          >
            Đóng
          </button>
        </div>
      )}

      {/* 2-Column Workspace: 68% Table / 32% Announcement Composer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 cols: Student Roster & CV Files */}
        <section
          aria-label="Danh sách sinh viên và file CV đính kèm"
          className="overflow-hidden rounded-xl border border-[#DCE7EC] bg-white shadow-xs lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE7EC] px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#002941]">
                Danh sách Sinh viên &amp; File hồ sơ ({filteredStudents.length})
              </h2>
              {activePeriod && (
                <span className="rounded-full bg-[#EEF5F7] px-2.5 py-0.5 text-xs font-semibold text-[#5B8797]">
                  {activePeriod.name}
                </span>
              )}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#334E5C]">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onChange={toggleSelectAll}
              />
              <span>
                Chọn tất cả ({selectedIds.size}/{students.length} đã chọn)
              </span>
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DCE7EC] bg-[#F4F8FA] text-[11px] font-bold uppercase tracking-wide text-[#5B8797]">
                  <th className="w-8 pl-4 pr-1.5 py-3">
                    <span className="sr-only">Chọn</span>
                  </th>
                  <th className="px-2.5 py-3">Sinh viên</th>
                  <th className="px-2.5 py-3 whitespace-nowrap">Ngành &amp; GPA</th>
                  <th className="px-2.5 py-3">File CV đính kèm</th>
                  <th className="px-2.5 py-3 whitespace-nowrap">Trạng thái đợt</th>
                  <th className="pl-2 pr-4 py-3 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE7EC]">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#5B8797]">
                      Không có sinh viên nào khớp điều kiện lọc.
                    </td>
                  </tr>
                ) : (
                  paged.pageItems.map(({ student, periodStatus, activePlacement }) => {
                    const statusMeta = STUDENT_PERIOD_META[periodStatus];
                    const placementPos = activePlacement
                      ? positionById.get(activePlacement.positionId)
                      : undefined;
                    const needsPlacement =
                      periodStatus === 'AWAITING_SCHOOL' || periodStatus === 'NOT_APPLIED';

                    return (
                      <tr key={student.id} className="hover:bg-[#F4F8FA]/70">
                        <td className="pl-4 pr-1.5 py-3.5 align-top">
                          <input
                            type="checkbox"
                            aria-label={`Chọn ${student.fullName}`}
                            checked={selectedIds.has(student.id)}
                            onChange={() => toggleOne(student.id)}
                          />
                        </td>
                        <td className="px-2.5 py-3.5 align-top">
                          <p className="font-bold text-[#002941]">{student.fullName}</p>
                          <p className="mt-0.5 text-xs text-[#5B8797]">
                            {student.studentCode} · {student.email}
                          </p>
                        </td>
                        <td className="px-2.5 py-3.5 align-top whitespace-nowrap">
                          <span className="inline-block rounded-md border border-[#DCE7EC] bg-[#EEF5F7] px-2 py-0.5 text-xs font-bold text-[#002941]">
                            {student.major}
                          </span>
                          <p className="mt-1 text-xs font-semibold text-[#334E5C] tabular-nums">
                            GPA: {formatGpa(student.gpa)}
                          </p>
                        </td>
                        <td className="px-2.5 py-3.5 align-top">
                          <button
                            type="button"
                            onClick={() => onInspectStudentCv(student, periodStatus)}
                            className="inline-flex max-w-[165px] items-center gap-1.5 rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-2.5 py-1.5 text-left text-xs hover:border-[#002941]/40 hover:bg-white"
                          >
                            <FileText
                              size={15}
                              aria-hidden="true"
                              className="shrink-0 text-[#9F2C2C]"
                            />
                            <span className="min-w-0 flex-1 truncate font-medium text-[#002941]">
                              {student.cvFileName}
                            </span>
                            <Eye size={13} aria-hidden="true" className="shrink-0 text-[#5B8797]" />
                          </button>
                          <p className="mt-1 text-[11px] text-[#5B8797] tabular-nums">
                            PDF · {(student.cvSizeBytes / 1024 / 1024).toFixed(2)} MB
                          </p>
                        </td>
                        <td className="px-2.5 py-3.5 align-top">
                          <span
                            className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          {placementPos && (
                            <p className="mt-1 text-[11px] font-medium text-[#334E5C]">
                              {placementPos.companyName}
                            </p>
                          )}
                        </td>
                        <td className="pl-2 pr-4 py-3.5 text-right align-top">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {needsPlacement && (
                              <button
                                type="button"
                                onClick={() => onAllocateStudent(student.id)}
                                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                                  periodStatus === 'AWAITING_SCHOOL'
                                    ? 'bg-[#002941] text-white hover:bg-[#003b5c]'
                                    : 'border border-[#002941] bg-white text-[#002941] hover:bg-[#EEF5F7]'
                                }`}
                              >
                                <UserPlus size={12} aria-hidden="true" />
                                {periodStatus === 'AWAITING_SCHOOL'
                                  ? 'Phân bổ vị trí'
                                  : 'Xếp chỗ'}
                              </button>
                            )}
                            {periodStatus === 'NOT_APPLIED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemindStudent(student.fullName, periodStatus)
                                }
                                className="whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold text-[#002941] hover:bg-[#EEF5F7]"
                              >
                                Nhắc form
                              </button>
                            )}
                            {periodStatus !== 'NOT_APPLIED' && (
                              <button
                                type="button"
                                onClick={() => onInspectStudentApplications(student.id)}
                                className="whitespace-nowrap rounded-lg border border-[#DCE7EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334E5C] hover:bg-[#EEF5F7]"
                              >
                                Xem đơn
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="px-5">
          <Pagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onChange={paged.setPage}
            label="sinh viên"
          />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE7EC] bg-[#F4F8FA]/60 px-5 py-3 text-xs text-[#5B8797]">
            <span>
              Hiển thị {filteredStudents.length} / {students.length} sinh viên
            </span>
            <span>
              Cần điều phối: <strong className="text-[#9F2C2C]">{statusCounts.AWAITING_SCHOOL}</strong> · Chưa nộp form: <strong className="text-[#002941]">{statusCounts.NOT_APPLIED}</strong>
            </span>
          </div>
        </section>

        {/* Right 4 cols: Announcement Composer to Students */}
        <aside
          aria-label="Gửi thông báo cho Sinh viên"
          className="space-y-4 rounded-xl border border-[#DCE7EC] bg-white p-5 shadow-xs lg:col-span-4"
        >
          <div className="flex items-start gap-2.5">
            <span className="rounded-lg bg-[#EEF5F7] p-2 text-[#002941]">
              <BellRing size={18} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#002941]">
                Gửi thông báo cho Sinh viên
              </h2>
              <p className="mt-0.5 text-xs text-[#5B8797]">
                Nhắc điền form, báo rớt dời NV2 hoặc thông báo xếp chỗ từ Trường.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSendAnnouncement(e)} className="space-y-3.5 text-sm">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#002941]">Nhóm người nhận mục tiêu</span>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as AudienceKey)}
                className="w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2 text-xs font-semibold text-[#002941]"
              >
                <option value="NOT_APPLIED">
                  SV chưa điền form ({statusCounts.NOT_APPLIED})
                </option>
                <option value="AWAITING_SCHOOL">
                  SV chờ trường xử lý ({statusCounts.AWAITING_SCHOOL})
                </option>
                <option value="IN_PROGRESS">
                  SV đang ứng tuyển / dời NV2 ({statusCounts.IN_PROGRESS})
                </option>
                <option value="SELECTED">
                  SV đã tick chọn trong bảng ({selectedIds.size})
                </option>
                <option value="ALL">Tất cả sinh viên ({students.length})</option>
                <option value="ALL_COMPANIES">Tất cả doanh nghiệp đối tác</option>
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-[#002941]">Mẫu thông báo gợi ý</span>
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl.id)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      activeTemplateId === tpl.id
                        ? 'border-[#5B8797] bg-[#B6DFED]/35 text-[#002941]'
                        : 'border-[#DCE7EC] bg-[#F4F8FA] text-[#334E5C] hover:bg-[#EEF5F7]'
                    }`}
                  >
                    {tpl.chipLabel}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#002941]">Tiêu đề thông báo</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-[#DCE7EC] bg-white px-3 py-2 text-xs text-[#002941]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#002941]">Nội dung chi tiết</span>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-lg border border-[#DCE7EC] bg-white px-3 py-2 text-xs leading-relaxed text-[#334E5C]"
              />
            </label>

            {sendError && (
              <p role="alert" className="text-xs font-semibold text-[#9F2C2C]">{sendError}</p>
            )}

            <button
              type="submit"
              disabled={sending || !activePeriod || (audience !== 'ALL_COMPANIES' && audienceTargets.length === 0)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#002941] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#003b5c] disabled:opacity-50"
            >
              <Send size={14} aria-hidden="true" />
              {sending
                ? 'Đang gửi…'
                : audience === 'ALL_COMPANIES'
                  ? 'Gửi tới tất cả doanh nghiệp'
                  : `Gửi thông báo tới ${audienceTargets.length} sinh viên`}
            </button>
            <p className="text-[11px] leading-relaxed text-[#5B8797]">
              Thông báo hiện trong chuông của người nhận ngay khi gửi. Hệ thống chưa gửi email.
            </p>
          </form>

          {dispatchHistory.length > 0 && (
            <div className="space-y-2 border-t border-[#DCE7EC] pt-3">
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#5B8797]">
                Đã gửi gần đây
              </h3>
              {dispatchHistory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] p-2.5 text-xs"
                >
                  <p className="font-bold text-[#002941]">{item.title}</p>
                  <p className="mt-0.5 text-[11px] text-[#5B8797]">
                    {item.sentAt} · {item.targetLabel} ({item.recipientCount} SV)
                  </p>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      {importOpen && (
        <AdminStudentImportDialog
          onClose={() => setImportOpen(false)}
          onImported={async (count) => {
            setFeedback(`Đã nhập ${count} sinh viên kèm CV học vụ mặc định.`);
            await onRefresh();
          }}
        />
      )}
    </div>
  );
}
