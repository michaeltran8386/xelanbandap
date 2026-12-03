import type {
  MajorCode,
  StudentProfile,
  StudentProfileSnapshot,
} from '@shared/contracts/ojt-contract';
import { FileText, GraduationCap, Mail, Phone, ShieldCheck } from 'lucide-react';
import { OjtDialog } from '../modal/PositionDetailModal';
import { formatDateTimeVi, MAJOR_LABELS } from './ojt-ui-helpers';
import { isUploadedCvUrl } from '../../api/ojt-client';
import { CvOpenButton } from './CvOpenButton';

export interface StudentSnapshotCvDialogProps {
  profile: StudentProfile | StudentProfileSnapshot;
  capturedAt?: string;
  positionTitle?: string;
  companyName?: string;
  companyDecisionReason?: string;
  internalNote?: string;
  onClose: () => void;
}

export function StudentSnapshotCvDialog({
  profile,
  capturedAt,
  positionTitle,
  companyName,
  companyDecisionReason,
  internalNote,
  onClose,
}: StudentSnapshotCvDialogProps) {
  const isPdfValid =
    /\.pdf$/i.test(profile.cvFileName) &&
    profile.cvSizeBytes > 0 &&
    profile.cvSizeBytes <= 5 * 1024 * 1024;
  const gpaLabel =
    profile.gpa !== undefined ? `${profile.gpa.toFixed(2)} / 4.00` : 'Chưa cập nhật';
  const majorLabel =
    profile.major in MAJOR_LABELS
      ? MAJOR_LABELS[profile.major as MajorCode]
      : profile.major;

  return (
    <OjtDialog title={`Hồ sơ & CV — ${profile.fullName}`} onClose={onClose}>
      <div className="space-y-4 text-sm text-[#334E5C]">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE7EC] bg-[#F4F8FA] p-3.5">
          <div>
            <p className="text-base font-bold text-[#002941]">
              {profile.fullName} ({profile.studentCode})
            </p>
            <p className="mt-0.5 text-xs text-[#5B8797]">
              {majorLabel} · GPA {gpaLabel}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#B6DFED] bg-white px-2.5 py-1 text-xs font-bold text-[#002941]">
            <GraduationCap size={13} aria-hidden="true" />
            {profile.major}
          </span>
        </div>

        <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[#DCE7EC] bg-white p-3.5 sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <Mail size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-[#5B8797]" />
            <div className="min-w-0">
              <dt className="text-[11px] font-bold uppercase text-[#5B8797]">Email</dt>
              <dd className="break-all font-medium text-[#002941]">{profile.email}</dd>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Phone size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-[#5B8797]" />
            <div>
              <dt className="text-[11px] font-bold uppercase text-[#5B8797]">Điện thoại</dt>
              <dd className="font-medium text-[#002941] tabular-nums">{profile.phone}</dd>
            </div>
          </div>
        </dl>

        <div>
          <p className="text-xs font-bold uppercase text-[#5B8797]">Kỹ năng chuyên môn</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {profile.skills.length === 0 ? (
              <span className="text-xs text-[#5B8797]">Chưa liệt kê kỹ năng.</span>
            ) : (
              profile.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-md border border-[#DCE7EC] bg-[#EEF5F7] px-2.5 py-1 text-xs font-semibold text-[#002941]"
                >
                  {skill}
                </span>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#B6DFED] bg-[#EEF5F7]/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-white text-[#9F2C2C] shadow-xs">
                <FileText size={20} aria-hidden="true" />
              </div>
              <div>
                <p className="font-bold text-[#002941]">{profile.cvFileName}</p>
                <p className="text-xs text-[#5B8797] tabular-nums">
                  PDF · {(profile.cvSizeBytes / 1024 / 1024).toFixed(2)} MB ·{' '}
                  {isPdfValid ? 'Hợp lệ (≤ 5 MB)' : 'Cần kiểm tra lại định dạng'}
                </p>
              </div>
            </div>
            {isUploadedCvUrl(profile.cvFileUrl) ? (
              <CvOpenButton cvFileUrl={profile.cvFileUrl} />
            ) : (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
                Chưa tải CV lên
              </span>
            )}
          </div>
          {capturedAt && (
            <p className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#334E5C]">
              <ShieldCheck size={13} aria-hidden="true" className="text-emerald-700" />
              Bản chụp hồ sơ lúc nộp: {formatDateTimeVi(capturedAt)}
              {positionTitle ? ` · ${positionTitle}` : ''}
              {companyName ? ` (${companyName})` : ''}
            </p>
          )}
        </div>

        {companyDecisionReason && (
          <div className="rounded-lg border border-[#FD6E6E]/40 bg-[#FFF4F3] p-3 text-xs text-[#9F2C2C]">
            <p className="font-bold">Phản hồi từ doanh nghiệp</p>
            <p className="mt-0.5">{companyDecisionReason}</p>
          </div>
        )}

        {internalNote && (
          <div className="rounded-lg border border-[#DCE7EC] bg-[#F4F8FA] p-3 text-xs text-[#334E5C]">
            <p className="font-bold text-[#002941]">Ghi chú nội bộ doanh nghiệp</p>
            <p className="mt-0.5">{internalNote}</p>
          </div>
        )}
      </div>
    </OjtDialog>
  );
}
