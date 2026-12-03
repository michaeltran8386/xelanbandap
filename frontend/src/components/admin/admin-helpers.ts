import type {
  PositionItem,
  StudentStatusSummary,
} from '@shared/contracts/ojt-contract';
import { STUDENT_PERIOD_META } from '../shared/ojt-ui-helpers';

export * from '../shared/ojt-ui-helpers';

export type AdminTabId =
  | 'admin-overview'
  | 'admin-students'
  | 'admin-applications'
  | 'admin-companies'
  | 'admin-allocation'
  | 'admin-periods'
  | 'admin-accounts';

function escapeCsvCell(value: string | number | undefined | null): string {
  const raw = String(value ?? '');
  const escaped = raw.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildStudentsCsv(
  rows: readonly StudentStatusSummary[],
  positionById: ReadonlyMap<string, PositionItem>,
): string {
  const header = [
    'MSSV',
    'Họ và tên',
    'Ngành',
    'GPA',
    'Email',
    'SĐT',
    'File CV',
    'Trạng thái đợt',
    'Vị trí đã xác nhận',
    'Doanh nghiệp',
  ];

  const lines = rows.map(({ student, periodStatus, activePlacement }) => {
    const pos = activePlacement ? positionById.get(activePlacement.positionId) : undefined;
    return [
      student.studentCode,
      student.fullName,
      student.major,
      student.gpa === undefined ? '' : student.gpa.toFixed(2),
      student.email,
      student.phone,
      student.cvFileName,
      STUDENT_PERIOD_META[periodStatus].label,
      pos?.title ?? '',
      pos?.companyName ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return `\uFEFF${[header.map(escapeCsvCell).join(','), ...lines].join('\r\n')}`;
}

export function triggerCsvDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
