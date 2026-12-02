// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ApiErrorResponse, PositionItem, StudentProfileSnapshot } from '@shared/contracts/ojt-contract';
import { INITIAL_OJT_SEED } from '@shared/seed/ojt-seed-data';
import { ApplicationStatusCards } from '../components/cards/ApplicationStatusCards';
import { PositionCardGrid } from '../components/cards/PositionCardGrid';
import { ErrorRetryBanner } from '../components/feedback/ErrorRetryBanner';
import { LoadingSkeleton } from '../components/feedback/LoadingSkeleton';
import { PositionDetailModal } from '../components/modal/PositionDetailModal';
import { WorkflowActionModal, type WorkflowClient } from '../components/modal/WorkflowActionModal';

const now = '2026-12-02T14:00:00+07:00';
const seed = INITIAL_OJT_SEED;
const positions = seed.positions;
const nv1 = positions[0]!;
const nv2 = positions.find((position) => position.id === 'POS_VNG_AI');
if (!nv2 || nv2.status === 'DRAFT') throw new Error('Expected a complete NV2 fixture');
const mismatch = positions.find(({ id }) => id === 'POS_VCS_SOC')!;
const studentApps = seed.applications.filter(({ studentId }) => studentId === 'SV_SE170001');
const snapshot = studentApps[0]!.snapshot;
const urgentNv2: PositionItem = { ...nv2, deadlineAt: '2026-12-04T14:00:00+07:00' };

function workflowClient(overrides: Partial<WorkflowClient> = {}): WorkflowClient {
  return {
    submitApplications: vi.fn(), updateInterview: vi.fn(), proposeInterviews: vi.fn(),
    sendInvitations: vi.fn(), respondInvitation: vi.fn(), decideApplication: vi.fn(),
    allocateStudent: vi.fn(), cancelPlacement: vi.fn(), ...overrides,
  };
}

beforeAll(() => {
  // JSDOM does not implement the native dialog methods.
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PositionCardGrid', () => {
  it('shows capacity and highlights deadlines under 72 hours', () => {
    render(<PositionCardGrid positions={[urgentNv2]} serverNow={now} studentMajor="KTPM" />);
    expect(screen.getByText(urgentNv2.companyName)).toBeTruthy();
    expect(screen.getByText('Ngành KTPM')).toBeTruthy();
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.getByTestId(`deadline-badge-${urgentNv2.id}`).dataset.urgent).toBe('true');
  });

  it('keeps a deadline exactly 72 hours away outside the urgent window', () => {
    const deadlineAt = '2026-12-05T14:00:00+07:00';
    render(<PositionCardGrid positions={[{ ...nv2, deadlineAt }]} serverNow={now} studentMajor="KTPM" />);
    expect(screen.getByTestId(`deadline-badge-${nv2.id}`).dataset.urgent).toBe('false');
  });

  it('disables both preferences for a different major and selects only compatible positions', async () => {
    const user = userEvent.setup();
    const select = vi.fn();
    render(<PositionCardGrid positions={[mismatch, nv1]} serverNow={now} studentMajor="KTPM" onSelectPreference={select} />);
    const blocked = within(screen.getByTestId(`position-card-${mismatch.id}`)).getAllByRole<HTMLButtonElement>('button', { name: /Chọn NV/ });
    expect(blocked).toHaveLength(2);
    for (const button of blocked) {
      expect(button.disabled).toBe(true);
      expect(button.title).toContain('không áp dụng cho ngành KTPM');
      await user.click(button);
    }
    expect(select).not.toHaveBeenCalled();
    await user.click(screen.getByTestId(`select-nv1-${nv1.id}`));
    expect(select).toHaveBeenCalledWith(nv1, 'NV1');
  });
});

describe('ApplicationStatusCards', () => {
  it('shows two timelines and describes waiting NV2 without edit or withdrawal actions', () => {
    render(<ApplicationStatusCards viewerRole="STUDENT" applications={studentApps} positions={positions} />);
    expect(screen.getByLabelText('Tiến độ NV1')).toBeTruthy();
    expect(screen.getByLabelText('Tiến độ NV2')).toBeTruthy();
    expect(screen.getByText(/Đang chờ kích hoạt – chỉ được xem xét/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /sửa|rút đơn/i })).toBeNull();
  });

  it('hides waiting NV2 and priority labels for companies and scopes capacity to one position', () => {
    const waiting = studentApps.find(({ status }) => status === 'WAITING')!;
    render(<ApplicationStatusCards viewerRole="COMPANY" applications={[studentApps[0]!, { ...waiting, positionId: nv1.id }]}
      positions={positions} selectedPositionId={nv1.id} />);
    const summary = within(screen.getByTestId('company-capacity-summary'));
    expect(summary.getByText('Số chỗ')).toBeTruthy();
    expect(summary.getByText('Lời mời đang chờ')).toBeTruthy();
    expect(summary.getByText('Số chỗ').nextElementSibling?.textContent).toBe(String(nv1.quota));
    expect(screen.queryByTestId(`company-app-card-${waiting.id}`)).toBeNull();
    expect(screen.queryByText(/^NV[12]$/)).toBeNull();
  });

  it('keeps confirmation available at T–24h but hides rescheduling and expired offer actions', () => {
    const interview = seed.interviews.find(({ status }) => status === 'PROPOSED')!;
    const invitation = { ...seed.invitations.find(({ status }) => status === 'PENDING')!, expiresAt: now };
    const offerApp = seed.applications.find(({ id }) => id === invitation.applicationId)!;
    const onTriggerAction = vi.fn();
    const { rerender } = render(<ApplicationStatusCards viewerRole="STUDENT" applications={studentApps} positions={positions}
      interviews={[{ ...interview, startAt: '2026-12-03T14:00:00+07:00' }]} serverNow={now} onTriggerAction={onTriggerAction} />);
    expect(screen.getByRole('button', { name: 'Xác nhận lịch' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Đề nghị đổi ca' })).toBeNull();

    rerender(<ApplicationStatusCards viewerRole="STUDENT" applications={[offerApp]} positions={positions}
      invitations={[invitation]} serverNow={now} onTriggerAction={onTriggerAction} />);
    expect(screen.queryByRole('button', { name: 'Nhận lời mời' })).toBeNull();
  });

  it('only exposes placement cancellation for company invitation placements', () => {
    const placement = seed.placements[0]!;
    render(<ApplicationStatusCards viewerRole="COMPANY" applications={[]} positions={positions}
      placements={[placement, { ...placement, id: 'PLC_SCHOOL', source: 'SCHOOL_ALLOCATION' }]} onTriggerAction={vi.fn()} />);
    expect(within(screen.getByTestId('placement-card-PLC_SCHOOL')).queryByRole('button')).toBeNull();
    expect(screen.getByRole('button', { name: 'Hủy xác nhận' })).toBeTruthy();
  });
});

describe('PositionDetailModal and workflow confirmations', () => {
  it('shows position detail and forwards preference selection', async () => {
    const user = userEvent.setup();
    const choose = vi.fn();
    const close = vi.fn();
    render(<PositionDetailModal position={nv1} studentMajor="KTPM" serverNow={now} onSelectPreference={choose} onClose={close} />);
    expect(screen.getByRole('dialog', { name: nv1.title })).toBeTruthy();
    expect(screen.getByText(nv1.requirements!)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Chọn NV2' }));
    expect(choose).toHaveBeenCalledWith('NV2');
    await user.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(close).toHaveBeenCalledOnce();
  });

  it('shows frozen snapshot and R-01 and submits NV1 and NV2 in one request after confirmation', async () => {
    const user = userEvent.setup();
    const send = vi.fn().mockResolvedValue(undefined);
    const complete = vi.fn();
    render(<WorkflowActionModal action={{ type: 'SUBMIT_APPLICATIONS', snapshot, nv1, nv2: urgentNv2 }} client={workflowClient({ submitApplications: send })} serverNow={now}
      onClose={vi.fn()} onComplete={complete} />);
    expect(screen.getByText(new RegExp(snapshot.cvFileName))).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('sớm hơn hạn NV1');
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Nộp nguyện vọng' });
    expect(button.disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: 'Sau khi nộp bạn không thể sửa hoặc rút đơn' }));
    await user.click(button);
    expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ nv1PositionId: nv1.id, nv2PositionId: nv2.id, studentId: snapshot.studentId }));
    expect(complete).toHaveBeenCalledOnce();
  });

  it('requires fresh confirmation when the proposed preference changes', async () => {
    const user = userEvent.setup();
    const props = { client: workflowClient(), serverNow: now, onClose: vi.fn(), onComplete: vi.fn() };
    const { rerender } = render(<WorkflowActionModal {...props} action={{ type: 'SUBMIT_APPLICATIONS', snapshot, nv1 }} />);
    await user.click(screen.getByRole('checkbox'));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Nộp nguyện vọng' }).disabled).toBe(false);

    rerender(<WorkflowActionModal {...props} action={{ type: 'SUBMIT_APPLICATIONS', snapshot, nv1, nv2: urgentNv2 }} />);
    expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(false);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Nộp nguyện vọng' }).disabled).toBe(true);
  });

  it('retries a failed application submission with its original idempotency key', async () => {
    const user = userEvent.setup();
    const send = vi.fn().mockRejectedValueOnce(new Error('Mất kết nối')).mockResolvedValueOnce(undefined);
    const complete = vi.fn();
    render(<WorkflowActionModal action={{ type: 'SUBMIT_APPLICATIONS', snapshot, nv1 }}
      client={workflowClient({ submitApplications: send })} serverNow={now} onClose={vi.fn()} onComplete={complete} />);
    await user.click(screen.getByRole('checkbox', { name: 'Sau khi nộp bạn không thể sửa hoặc rút đơn' }));
    await user.click(screen.getByRole('button', { name: 'Nộp nguyện vọng' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Mất kết nối');
    expect(complete).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Nộp nguyện vọng' }));
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenNthCalledWith(2, send.mock.calls[0]?.[0]);
    expect(send.mock.calls[0]?.[0]).toEqual(expect.objectContaining({ idempotencyKey: expect.any(String) }));
    expect(complete).toHaveBeenCalledOnce();
  });

  it.each<Partial<StudentProfileSnapshot>>([{ cvFileName: 'cv.docx' }, { cvSizeBytes: 5 * 1024 * 1024 + 1 }])(
    'rejects an invalid CV (%j)',
    async (invalid) => {
      const user = userEvent.setup();
      render(<WorkflowActionModal action={{ type: 'SUBMIT_APPLICATIONS', snapshot: { ...snapshot, ...invalid }, nv1 }} client={workflowClient()} serverNow={now}
        onClose={vi.fn()} onComplete={vi.fn()} />);
      await user.click(screen.getByRole('checkbox'));
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Nộp nguyện vọng' }).disabled).toBe(true);
      expect(screen.getByRole('alert').textContent).toContain('PDF, tối đa 5 MB');
    },
  );

  it('requires explicit acceptance and ten non-space characters for a decline reason', async () => {
    const user = userEvent.setup();
    const invitation = seed.invitations.find(({ status }) => status === 'PENDING')!;
    const application = seed.applications.find(({ id }) => id === invitation.applicationId)!;
    const respond = vi.fn().mockResolvedValue(undefined);
    const client = workflowClient({ respondInvitation: respond });
    const accept = render(<WorkflowActionModal action={{ type: 'ACCEPT_INVITATION', invitation, application }} client={client} serverNow={now}
      onClose={vi.fn()} onComplete={vi.fn()} />);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Xác nhận' }).disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: /Nhận lời mời là quyết định cuối cùng/ }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(respond).toHaveBeenCalledWith(invitation.id, { action: 'ACCEPT' });
    accept.unmount();

    render(<WorkflowActionModal action={{ type: 'DECLINE_INVITATION', invitation, application }} client={client} serverNow={now}
      onClose={vi.fn()} onComplete={vi.fn()} />);
    const reason = screen.getByRole('textbox', { name: /Lý do/ });
    await user.type(reason, '   ngắn  ');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Xác nhận' }).disabled).toBe(true);
    await user.clear(reason);
    await user.type(reason, '  Tôi bận lịch học  ');
    await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(respond).toHaveBeenCalledWith(invitation.id, { action: 'DECLINE', reason: 'Tôi bận lịch học' });
  });

  it('requires a valid reschedule reason and submits it to the interview action', async () => {
    const user = userEvent.setup();
    const interview = seed.interviews.find(({ status }) => status === 'PROPOSED')!;
    const application = seed.applications.find(({ id }) => id === interview.applicationId)!;
    const updateInterview = vi.fn().mockResolvedValue(undefined);
    render(<WorkflowActionModal action={{ type: 'REQUEST_RESCHEDULE', interview, application }}
      client={workflowClient({ updateInterview })} serverNow={now} onClose={vi.fn()} onComplete={vi.fn()} />);
    const submit = screen.getByRole<HTMLButtonElement>('button', { name: 'Xác nhận' });
    expect(submit.disabled).toBe(true);
    await user.type(screen.getByRole('textbox', { name: /Lý do/ }), 'Trùng lịch thi cuối kỳ');
    await user.click(submit);
    expect(updateInterview).toHaveBeenCalledExactlyOnceWith(interview.id, { action: 'REQUEST_RESCHEDULE', reason: 'Trùng lịch thi cuối kỳ' });
  });

  it('offers Admin only positions with capacity in the student’s major', async () => {
    const user = userEvent.setup();
    const allocateStudent = vi.fn().mockResolvedValue(undefined);
    const student = seed.students.find(({ id }) => id === snapshot.studentId)!;
    const filled: PositionItem = { ...nv2, status: 'FILLED', activePlacementsCount: nv2.quota };
    render(<WorkflowActionModal action={{ type: 'ALLOCATE_STUDENT', periodId: nv1.periodId,
      students: [{ student, periodStatus: 'AWAITING_SCHOOL', activePlacement: null }], positions: [nv1, mismatch, filled] }}
      client={workflowClient({ allocateStudent })} serverNow={now} onClose={vi.fn()} onComplete={vi.fn()} />);
    await user.selectOptions(screen.getByRole('combobox', { name: /Sinh viên/ }), student.id);
    const select = screen.getByRole('combobox', { name: 'Vị trí' });
    expect(within(select).getAllByRole('option')).toHaveLength(2);
    await user.selectOptions(select, nv1.id);
    await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(allocateStudent).toHaveBeenCalledExactlyOnceWith({ periodId: nv1.periodId, studentId: student.id, positionId: nv1.id });
  });

  it('warns before sending above capacity and guards school allocations in the modal', () => {
    const position: PositionItem = { ...nv1, quota: 1, activePlacementsCount: 0 };
    const offers = render(<WorkflowActionModal action={{ type: 'SEND_INVITATION', application: studentApps[0]!, position }} client={workflowClient()}
      invitations={[{ positionId: position.id, status: 'PENDING' }]} serverNow={now} onClose={vi.fn()} onComplete={vi.fn()} />);
    expect(screen.getByRole('alert').textContent).toContain('vượt số chỗ còn lại');
    offers.unmount();
    render(<WorkflowActionModal action={{ type: 'CANCEL_PLACEMENT', placement: { ...seed.placements[0]!, source: 'SCHOOL_ALLOCATION' } }} client={workflowClient()}
      serverNow={now} onClose={vi.fn()} onComplete={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Hủy xác nhận|^Xác nhận$/ })).toBeNull();
  });
});

describe('frontend loading and retry feedback', () => {
  it.each(['positions', 'status'] as const)('exposes the %s skeleton as busy', (variant) => {
    render(<LoadingSkeleton variant={variant} />);
    expect(screen.getByRole('status', { name: 'Đang tải dữ liệu OJT' }).getAttribute('aria-busy')).toBe('true');
  });

  it('announces the API error and accepts a keyboard retry', async () => {
    const user = userEvent.setup();
    const retry = vi.fn();
    const response: ApiErrorResponse = { success: false, error: { code: 'INTERNAL_ERROR', message: 'Không tải được dữ liệu' }, serverTime: now };
    render(<ErrorRetryBanner response={response} onRetry={retry} />);
    expect(screen.getByRole('alert').textContent).toContain(response.error.code);
    expect(screen.getByRole('alert').textContent).toContain(response.error.message);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Thử lại' }));
    await user.keyboard('{Enter}');
    expect(retry).toHaveBeenCalledOnce();
  });
});
