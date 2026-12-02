import type {
  OjtPeriod,
  PositionItem,
  StudentProfile,
} from '@shared/contracts/ojt-contract';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Eye,
  FileText,
  Info,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import type { AnyApplicationRecord } from '../cards/ApplicationStatusCards';
import { computeDeadlineUrgency } from '../cards/PositionCardGrid';
import { formatDateTimeVi, MAJOR_LABELS } from '../shared/ojt-ui-helpers';

export interface StudentProfileFormTabProps {
  student: StudentProfile | null;
  activePeriod: OjtPeriod | null;
  serverTime: string;
  hasSubmitted: boolean;
  applications: ReadonlyArray<AnyApplicationRecord>;
  selectedNv1: PositionItem | null;
  selectedNv2: PositionItem | null;
  onInspectCv: () => void;
  onOpenDiscovery: () => void;
  onOpenDashboard: () => void;
  onOpenSubmitModal: () => void;
}

export function StudentProfileFormTab({
  student,
  activePeriod,
  serverTime,
  hasSubmitted,
  applications,
  selectedNv1,
  selectedNv2,
  onInspectCv,
  onOpenDiscovery,
  onOpenDashboard,
  onOpenSubmitModal,
}: StudentProfileFormTabProps) {
  const [coverNote, setCoverNote] = useState('');
  const [acknowledgedSnapshot, setAcknowledgedSnapshot] = useState(false);

  const activeProfile = applications[0]?.snapshot ?? student;
  const submittedAt = applications[0]?.submittedAt;

  if (!activeProfile) {
    return (
      <div className="rounded-xl border border-[#DCE7EC] bg-white p-6 text-center text-sm text-[#5B8797]">
        Không tìm thấy thông tin hồ sơ sinh viên cho tài khoản hiện tại.
      </div>
    );
  }

  const isCvValid =
    /\.pdf$/i.test(activeProfile.cvFileName) &&
    activeProfile.cvSizeBytes > 0 &&
    activeProfile.cvSizeBytes <= 5 * 1024 * 1024;
  const hasEarlyNv2 =
    Boolean(selectedNv1?.deadlineAt) &&
    Boolean(selectedNv2?.deadlineAt) &&
    Date.parse(selectedNv2!.deadlineAt!) < Date.parse(selectedNv1!.deadlineAt!);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 7 cols: Student Profile & CV Form */}
      <section
        aria-label="Form thông tin sinh viên và File CV đính kèm"
        className="rounded-xl border border-[#DCE7EC] bg-white p-6 shadow-xs lg:col-span-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCE7EC] pb-4">
          <div>
            <span className="inline-block rounded-md bg-[#B6DFED]/45 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#002941]">
              {hasSubmitted ? 'Bản chụp hồ sơ đã khóa' : 'Bước hoàn tất hồ sơ ứng tuyển'}
            </span>
            <h2 className="mt-1.5 text-lg font-bold text-[#002941]">
              Thông tin cá nhân &amp; Tệp CV PDF
            </h2>
            <p className="mt-0.5 text-xs text-[#5B8797]">
              Thông tin và tệp CV được đồng bộ từ hồ sơ đào tạo để chụp cố định khi nộp đơn.
            </p>
          </div>
          {hasSubmitted && submittedAt && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
              <ShieldCheck size={14} aria-hidden="true" />
              Đã nộp lúc {formatDateTimeVi(submittedAt)}
            </span>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-[#334E5C]">Họ và tên</label>
            <input
              type="text"
              readOnly
              value={activeProfile.fullName}
              className="mt-1 w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2 text-sm font-semibold text-[#002941]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334E5C]">Mã số sinh viên</label>
            <input
              type="text"
              readOnly
              value={activeProfile.studentCode}
              className="mt-1 w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2 text-sm font-semibold text-[#002941]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334E5C]">Chuyên ngành</label>
            <input
              type="text"
              readOnly
              value={MAJOR_LABELS[activeProfile.major]}
              className="mt-1 w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2 text-sm text-[#002941]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334E5C]">GPA tích lũy</label>
            <input
              type="text"
              readOnly
              value={
                activeProfile.gpa !== undefined
                  ? `${activeProfile.gpa.toFixed(2)} / 4.00`
                  : 'Chưa có'
              }
              className="mt-1 w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2 text-sm font-semibold text-[#002941] tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334E5C]">Email sinh viên</label>
            <input
              type="email"
              readOnly
              value={activeProfile.email}
              className="mt-1 w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2 text-sm text-[#002941]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334E5C]">Số điện thoại</label>
            <input
              type="tel"
              readOnly
              value={activeProfile.phone}
              className="mt-1 w-full rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] px-3 py-2 text-sm text-[#002941] tabular-nums"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-[#334E5C]">Kỹ năng chuyên môn</label>
            <div className="mt-1.5 flex flex-wrap gap-1.5 rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] p-2.5">
              {activeProfile.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-md border border-[#DCE7EC] bg-white px-2.5 py-1 text-xs font-semibold text-[#002941]"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2">
            <p className="text-xs font-bold text-[#334E5C]">
              File CV PDF đính kèm (tối đa 5 MB)
            </p>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#5B8797] bg-[#F4F8FA] p-4">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-lg bg-white text-[#9F2C2C] shadow-xs">
                  <FileText size={20} aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#002941]">
                    {activeProfile.cvFileName}
                  </p>
                  <p className="text-xs text-[#5B8797] tabular-nums">
                    PDF · {(activeProfile.cvSizeBytes / 1024 / 1024).toFixed(2)} MB ·{' '}
                    <span className={isCvValid ? 'font-semibold text-emerald-700' : 'font-semibold text-[#9F2C2C]'}>
                      {isCvValid ? 'Đạt chuẩn hợp lệ' : 'Không hợp lệ (yêu cầu PDF ≤ 5 MB)'}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onInspectCv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE7EC] bg-white px-3 py-2 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7]"
              >
                <Eye size={14} aria-hidden="true" />
                Xem trước CV PDF
              </button>
            </div>
          </div>

          {!hasSubmitted && (
            <div className="sm:col-span-2">
              <label
                htmlFor="student-cover-note"
                className="block text-xs font-bold text-[#334E5C]"
              >
                Ghi chú chuẩn bị cá nhân (tùy chọn — lưu tạm trên phiên làm việc)
              </label>
              <textarea
                id="student-cover-note"
                rows={2}
                value={coverNote}
                onChange={(e) => setCoverNote(e.target.value)}
                placeholder="Ghi nhớ mục tiêu thực tập hoặc nội dung chuẩn bị trước khi xác nhận nộp..."
                className="mt-1 w-full rounded-lg border border-[#DCE7EC] bg-white px-3 py-2 text-sm text-[#002941]"
              />
            </div>
          )}
        </div>
      </section>

      {/* Right 5 cols: NV1 + NV2 Summary & Submission Control */}
      <aside className="space-y-4 lg:col-span-5">
        <section
          aria-label="Tóm tắt nguyện vọng nộp đơn"
          className="rounded-xl border border-[#DCE7EC] bg-white p-6 shadow-xs"
        >
          <h2 className="text-base font-bold text-[#002941]">
            Nguyện vọng cho {activePeriod?.name ?? 'đợt OJT hiện tại'}
          </h2>

          {hasSubmitted ? (
            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                <p className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  Bạn đã hoàn tất nộp hồ sơ trong đợt này ({applications.length} nguyện vọng).
                </p>
                <p className="mt-1">
                  Theo quy chế BR-APP-009, hồ sơ đã nộp được khóa cố định và không thể sửa hoặc rút đơn.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenDashboard}
                className="w-full rounded-lg bg-[#002941] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#003b5c]"
              >
                Theo dõi tiến độ ở Đơn &amp; Lịch của tôi
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="space-y-2.5 rounded-xl border border-[#DCE7EC] bg-[#EEF5F7] p-4 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block rounded bg-[#002941] px-2 py-0.5 text-[11px] font-bold text-white">
                      NV1 · Bắt buộc
                    </span>
                    <p className="mt-1 font-bold text-[#002941]">
                      {selectedNv1
                        ? `${selectedNv1.title} · ${selectedNv1.companyName}`
                        : 'Chưa chọn vị trí NV1'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenDiscovery}
                    className="shrink-0 font-bold text-[#002941] underline"
                  >
                    {selectedNv1 ? 'Đổi' : 'Chọn ngay'}
                  </button>
                </div>

                <div className="border-t border-[#DCE7EC] pt-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded bg-[#B6DFED] px-2 py-0.5 text-[11px] font-bold text-[#002941]">
                        NV2 · Dự phòng (tùy chọn)
                      </span>
                      <p className="mt-1 font-semibold text-[#334E5C]">
                        {selectedNv2
                          ? `${selectedNv2.title} · ${selectedNv2.companyName}`
                          : 'Chưa chọn (chỉ kích hoạt nếu NV1 rớt trước hạn)'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenDiscovery}
                      className="shrink-0 font-bold text-[#002941] underline"
                    >
                      {selectedNv2 ? 'Đổi' : 'Chọn'}
                    </button>
                  </div>
                </div>
              </div>

              {hasEarlyNv2 && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
                >
                  <AlertTriangle size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
                  <span>
                    Hạn nộp của NV2 ({computeDeadlineUrgency(selectedNv2?.deadlineAt, serverTime).formattedDeadline}) sớm hơn NV1. NV2 có thể hết hạn trước khi được kích hoạt.
                  </span>
                </div>
              )}

              <div className="rounded-lg border border-[#FD6E6E]/40 bg-[#FFF4F3] p-3 text-xs text-[#9F2C2C]">
                <p className="flex items-start gap-2 font-semibold">
                  <Info size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
                  Sau khi nộp, dữ liệu hồ sơ và nguyện vọng được khóa cố định (snapshot BR-APP-009), không thể chỉnh sửa hoặc hủy.
                </p>
              </div>

              <label className="flex cursor-pointer items-start gap-2 text-xs font-medium text-[#002941]">
                <input
                  type="checkbox"
                  checked={acknowledgedSnapshot}
                  onChange={(e) => setAcknowledgedSnapshot(e.target.checked)}
                  className="mt-0.5"
                />
                <span>Tôi đã kiểm tra thông tin cá nhân, tệp CV PDF và danh sách nguyện vọng.</span>
              </label>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={!selectedNv1 || !isCvValid || !acknowledgedSnapshot}
                  onClick={onOpenSubmitModal}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#002941] px-4 py-3 text-sm font-bold text-white hover:bg-[#003b5c] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send size={15} aria-hidden="true" />
                  Kiểm tra &amp; Nộp nguyện vọng
                </button>
                {!selectedNv1 && (
                  <button
                    type="button"
                    onClick={onOpenDiscovery}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#002941] bg-white px-4 py-2.5 text-xs font-bold text-[#002941] hover:bg-[#EEF5F7]"
                  >
                    <Compass size={14} aria-hidden="true" />
                    Quay lại chọn vị trí ở Doanh nghiệp &amp; Vị trí
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
