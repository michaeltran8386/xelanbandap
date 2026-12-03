import { createHash } from 'node:crypto';
import type {
  AdminApplicationListData,
  AdminOverviewSummary,
  AllocateStudentPayload,
  AllocationMatchTier,
  AllocationPreview,
  AllocationSuggestion,
  BroadcastNotificationPayload,
  BroadcastNotificationResult,
  BulkAllocatePayload,
  BulkAllocateResult,
  CreatePeriodPayload,
  ImportStudentsPayload,
  ImportStudentsResult,
  UpdatePeriodPayload,
  ApplicationEndReason,
  ApplicationFilterState,
  ApplicationItem,
  CompanyApplicationItem,
  CompanyProfile,
  CompanyApplicationListData,
  CreatePositionPayload,
  DecideApplicationPayload,
  InterviewItem,
  InvitationItem,
  NotificationEntityType,
  NotificationItem,
  OjtPeriod,
  OjtSeedDataset,
  PlacementItem,
  PositionFilterState,
  PositionItem,
  ProposeInterviewsPayload,
  RespondInvitationData,
  RespondInvitationPayload,
  SendInvitationsData,
  SendInvitationsPayload,
  StudentApplicationItem,
  StudentApplicationListData,
  StudentInterviewItem,
  StudentPeriodStatus,
  StudentProfile,
  StudentProfileSnapshot,
  StudentStatusSummary,
  SubmitApplicationsPayload,
  UpdateInterviewData,
  UpdateInterviewPayload,
  UpdatePositionPayload,
  UserRole,
} from '../../../shared/contracts/ojt-contract.ts';
import { MajorCodeSchema } from '../../../shared/contracts/ojt-contract.ts';
import { createFreshSeedClone } from '../../../shared/seed/ojt-seed-data.ts';
import type { AuthContext } from '../middleware/auth-role.ts';
import {
  DATASET_COLLECTIONS,
  type DatasetChanges,
  type DatasetCollection,
  type StoreMeta,
  type StorePersistence,
} from './persistence.ts';
import { AppError, toIsoPlus7 } from '../middleware/error-handler.ts';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MIN_INTERVIEW_LEAD_MS = 48 * HOUR_MS;
const INTERVIEW_AUTO_CONFIRM_MS = 24 * HOUR_MS;
const MIN_INVITATION_MS = 24 * HOUR_MS;
const MAX_INVITATION_MS = 7 * DAY_MS;
const MAX_CV_BYTES = 5 * 1024 * 1024;
const ACTIVE_APP_STATUSES = new Set([
  'WAITING',
  'SUBMITTED',
  'INTERVIEWING',
  'PASSED',
  'OFFERED',
]);
const ACTIVE_INTERVIEW_STATUSES = new Set(['PROPOSED', 'RESCHEDULE_REQUESTED', 'CONFIRMED']);

interface IdempotencyRecord {
  requestHash: string;
  response: StudentApplicationItem[];
}

export interface TimeLifecycleSweepCounts {
  expiredPositions: number;
  voidedWaitingNv2: number;
  autoConfirmedInterviews: number;
  expiredInvitations: number;
  notificationsCreated: number;
}

function sameUtcPlus7Day(aIso: string, bIso: string): boolean {
  const offset = 7 * HOUR_MS;
  const aDay = new Date(Date.parse(aIso) + offset).toISOString().slice(0, 10);
  const bDay = new Date(Date.parse(bIso) + offset).toISOString().slice(0, 10);
  return aDay === bDay;
}

function buildStudentSnapshot(student: StudentProfile, capturedAt: string): StudentProfileSnapshot {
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

function stripInternalNote(app: ApplicationItem): StudentApplicationItem {
  const { internalNote: _omitted, ...rest } = app;
  return structuredClone(rest);
}

function stripPriority(app: ApplicationItem): CompanyApplicationItem {
  const { priority: _omitted, ...rest } = app;
  return structuredClone(rest);
}

function stripEvaluatorComment(interview: InterviewItem): StudentInterviewItem {
  const { evaluatorComment: _omitted, ...rest } = interview;
  return structuredClone(rest);
}

function hasCompleteProfile(student: StudentProfile, requireUploadedCv = false): boolean {
  if (requireUploadedCv && !student.cvFileUrl.startsWith('/api/cv-files/')) return false;
  return Boolean(
    student.fullName.trim() &&
      student.studentCode.trim() &&
      student.major &&
      student.email.trim() &&
      student.phone.trim().length >= 8 &&
      student.cvFileName.trim().toLowerCase().endsWith('.pdf') &&
      student.cvFileUrl.trim() &&
      student.cvSizeBytes > 0 &&
      student.cvSizeBytes <= MAX_CV_BYTES,
  );
}

function recomputePositionStatusOnSlotRelease(pos: PositionItem, nowMs: number): void {
  if (pos.status !== 'FILLED') return;
  if (pos.manualClosed) {
    pos.status = 'CLOSED';
  } else if (pos.deadlineAt && nowMs < Date.parse(pos.deadlineAt)) {
    pos.status = 'OPEN';
  } else {
    pos.status = 'EXPIRED';
  }
}

function resolveNv2VoidReason(pos: PositionItem, nowMs: number): ApplicationEndReason {
  if (pos.status === 'CANCELLED') return 'NV2_POSITION_CANCELLED';
  if (pos.status === 'FILLED' || (pos.quota !== undefined && pos.activePlacementsCount >= pos.quota)) {
    return 'NV2_POSITION_FILLED';
  }
  if (pos.status === 'CLOSED') return 'NV2_POSITION_CLOSED';
  if (pos.status === 'EXPIRED' || (pos.deadlineAt && nowMs >= Date.parse(pos.deadlineAt))) {
    return 'NV2_DEADLINE_PASSED';
  }
  return 'NV2_POSITION_CLOSED';
}

/**
 * Transactional in-memory OJT store enforcing atomic slot locks, immutable profile snapshots,
 * NV2 cascade rules, and role-scoped projections.
 */
export class OjtDatabase {
  private dataset: OjtSeedDataset;
  private simulatedNowMs: number | null = null;
  private idempotencyMap = new Map<string, IdempotencyRecord>();
  private reminderSentKeys = new Set<string>();
  private lockTail: Promise<void> = Promise.resolve();
  private idSeq = 1;
  private persistence: StorePersistence | null = null;
  /** When true, applying needs a CV the student uploaded (not the placeholder/academic one). */
  private requireUploadedCv = false;

  public configure(options: { requireUploadedCv?: boolean }): void {
    if (options.requireUploadedCv !== undefined) this.requireUploadedCv = options.requireUploadedCv;
  }
  /** JSON of each item as last written to the database, per collection, to send only changed rows. */
  private persistedIndex = new Map<DatasetCollection, Map<string, string>>();
  private persistedMetaJson = '';

  constructor(initialSeed?: OjtSeedDataset) {
    this.dataset = initialSeed ? structuredClone(initialSeed) : createFreshSeedClone();
  }

  public reset(seed?: OjtSeedDataset): void {
    this.dataset = seed ? structuredClone(seed) : createFreshSeedClone();
    this.simulatedNowMs = null;
    this.idempotencyMap.clear();
    this.reminderSentKeys.clear();
    this.idSeq = 1;
  }

  // ==========================================================================
  // Durable persistence (PostgreSQL in production; absent in unit tests)
  // ==========================================================================

  /**
   * Loads the stored dataset, or writes the current one into an empty database, then turns on
   * write-through: every later transaction is saved before it returns.
   */
  public async attachPersistence(persistence: StorePersistence): Promise<'loaded' | 'seeded'> {
    return this.runInTransaction(async () => {
      const stored = await persistence.load();
      let outcome: 'loaded' | 'seeded';
      if (stored) {
        this.dataset = stored.dataset;
        if (stored.meta) {
          this.idSeq = Math.max(this.idSeq, stored.meta.idSeq);
          this.reminderSentKeys = new Set(stored.meta.reminderSentKeys);
        }
        this.persistedIndex = this.indexDataset();
        this.persistedMetaJson = JSON.stringify(this.currentMeta());
        outcome = 'loaded';
      } else {
        this.persistedIndex = new Map();
        this.persistedMetaJson = '';
        const { changes, meta, nextIndex, nextMetaJson } = this.collectChanges();
        await persistence.save(changes, meta);
        this.persistedIndex = nextIndex;
        this.persistedMetaJson = nextMetaJson;
        outcome = 'seeded';
      }
      this.persistence = persistence;
      return outcome;
    });
  }

  private currentMeta(): StoreMeta {
    return { idSeq: this.idSeq, reminderSentKeys: [...this.reminderSentKeys].sort() };
  }

  private indexDataset(): Map<DatasetCollection, Map<string, string>> {
    const index = new Map<DatasetCollection, Map<string, string>>();
    for (const c of DATASET_COLLECTIONS) {
      index.set(c, new Map((this.dataset[c] as Array<{ id: string }>).map((item) => [item.id, JSON.stringify(item)])));
    }
    return index;
  }

  private collectChanges(): {
    changes: DatasetChanges;
    meta: StoreMeta | null;
    dirty: boolean;
    nextIndex: Map<DatasetCollection, Map<string, string>>;
    nextMetaJson: string;
  } {
    const changes: DatasetChanges = {};
    const nextIndex = new Map<DatasetCollection, Map<string, string>>();
    let dirty = false;
    for (const c of DATASET_COLLECTIONS) {
      const before = this.persistedIndex.get(c) ?? new Map<string, string>();
      const after = new Map<string, string>();
      const items = this.dataset[c] as Array<{ id: string } & Record<string, unknown>>;
      const upserts = items.filter((item) => {
        const json = JSON.stringify(item);
        after.set(item.id, json);
        return before.get(item.id) !== json;
      });
      const deletedIds = [...before.keys()].filter((id) => !after.has(id));
      nextIndex.set(c, after);
      if (upserts.length || deletedIds.length) {
        changes[c] = { upserts, deletedIds };
        dirty = true;
      }
    }
    const meta = this.currentMeta();
    const nextMetaJson = JSON.stringify(meta);
    const metaChanged = nextMetaJson !== this.persistedMetaJson;
    return { changes, meta: metaChanged ? meta : null, dirty: dirty || metaChanged, nextIndex, nextMetaJson };
  }

  public getNow(): Date {
    return this.simulatedNowMs !== null ? new Date(this.simulatedNowMs) : new Date();
  }

  public setNow(date: Date | null): void {
    this.simulatedNowMs = date ? date.getTime() : null;
  }

  public getActivePeriod(): OjtPeriod | null {
    return this.dataset.periods.find((p) => p.isActive) ?? null;
  }

  public getSnapshot(): OjtSeedDataset {
    return structuredClone(this.dataset);
  }

  public findStudentById(studentId: string): StudentProfile | undefined {
    const found = this.dataset.students.find((s) => s.id === studentId);
    return found ? structuredClone(found) : undefined;
  }

  public findStudentByCodeOrEmail(
    studentCode: string,
    email: string,
  ): StudentProfile | undefined {
    const normalizedCode = studentCode.trim().toUpperCase();
    const normalizedEmail = email.trim().toLowerCase();
    const found = this.dataset.students.find(
      (s) =>
        (normalizedCode && s.studentCode.toUpperCase() === normalizedCode) ||
        (normalizedEmail && s.email.toLowerCase() === normalizedEmail),
    );
    return found ? structuredClone(found) : undefined;
  }

  public async registerGoogleStudent(profile: StudentProfile): Promise<StudentProfile> {
    return this.runInTransaction(() => {
      const normalizedCode = profile.studentCode.trim().toUpperCase();
      const normalizedEmail = profile.email.trim().toLowerCase();
      const duplicateCode = this.dataset.students.some(
        (s) => s.studentCode.toUpperCase() === normalizedCode || s.id === profile.id,
      );
      if (duplicateCode) {
        throw new AppError(
          409,
          'CONFLICT_DUPLICATE_SUBMISSION',
          'Mã số sinh viên đã tồn tại trong hệ thống',
        );
      }
      const duplicateEmail = this.dataset.students.some(
        (s) => s.email.toLowerCase() === normalizedEmail,
      );
      if (duplicateEmail) {
        throw new AppError(
          409,
          'CONFLICT_DUPLICATE_SUBMISSION',
          'Email sinh viên đã được sử dụng',
        );
      }
      const stored: StudentProfile = {
        ...structuredClone(profile),
        studentCode: normalizedCode,
        email: normalizedEmail,
      };
      this.dataset.students.push(stored);
      return structuredClone(stored);
    });
  }

  public updateStudentProfileForTest(
    studentId: string,
    patch: Partial<Omit<StudentProfile, 'id'>>,
  ): StudentProfile {
    const student = this.dataset.students.find((s) => s.id === studentId);
    if (!student) throw new AppError(404, 'NOT_FOUND', `Student ${studentId} not found`);
    Object.assign(student, patch);
    return structuredClone(student);
  }

  private nextId(prefix: string): string {
    this.idSeq += 1;
    return `${prefix}_${this.idSeq}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  }

  /**
   * Serializes mutating operations and rolls back in-memory state if an error is thrown mid-transaction.
   */
  public async runInTransaction<T>(fn: () => T | Promise<T>): Promise<T> {
    const previous = this.lockTail;
    let release!: () => void;
    this.lockTail = new Promise<void>((resolve) => {
      release = resolve;
    });

    await previous;
    const backup = structuredClone(this.dataset);
    const idempotencyBackup = new Map(this.idempotencyMap);
    const reminderBackup = new Set(this.reminderSentKeys);

    try {
      const result = await fn();
      if (this.persistence) {
        const { changes, meta, dirty, nextIndex, nextMetaJson } = this.collectChanges();
        if (dirty) {
          try {
            await this.persistence.save(changes, meta);
          } catch (err) {
            console.error('[ojt-backend] Failed to persist transaction:', err);
            throw new AppError(503, 'INTERNAL_ERROR', 'Không lưu được dữ liệu, vui lòng thử lại');
          }
          this.persistedIndex = nextIndex;
          this.persistedMetaJson = nextMetaJson;
        }
      }
      return result;
    } catch (err) {
      this.dataset = backup;
      this.idempotencyMap = idempotencyBackup;
      this.reminderSentKeys = reminderBackup;
      throw err;
    } finally {
      release();
    }
  }

  private addNotification(
    recipientRole: UserRole,
    recipientId: string,
    entityType: NotificationEntityType,
    entityId: string,
    title: string,
    message: string,
    createdAt: string,
  ): NotificationItem {
    const item: NotificationItem = {
      id: this.nextId('NTF'),
      recipientRole,
      recipientId,
      entityType,
      entityId,
      title,
      message,
      isRead: false,
      createdAt,
    };
    this.dataset.notifications.push(item);
    return item;
  }

  private requirePeriod(periodId: string): OjtPeriod {
    const period = this.dataset.periods.find((p) => p.id === periodId);
    if (!period) throw new AppError(404, 'NOT_FOUND', `Period ${periodId} not found`);
    return period;
  }

  private requirePosition(positionId: string): PositionItem {
    const pos = this.dataset.positions.find((p) => p.id === positionId);
    if (!pos) throw new AppError(404, 'NOT_FOUND', `Position ${positionId} not found`);
    return pos;
  }

  private requireApplication(applicationId: string): ApplicationItem {
    const app = this.dataset.applications.find((a) => a.id === applicationId);
    if (!app) throw new AppError(404, 'NOT_FOUND', `Application ${applicationId} not found`);
    return app;
  }

  private requireInterview(interviewId: string): InterviewItem {
    const interview = this.dataset.interviews.find((i) => i.id === interviewId);
    if (!interview) throw new AppError(404, 'NOT_FOUND', `Interview ${interviewId} not found`);
    return interview;
  }

  private requireInvitation(invitationId: string): InvitationItem {
    const invitation = this.dataset.invitations.find((i) => i.id === invitationId);
    if (!invitation) throw new AppError(404, 'NOT_FOUND', `Invitation ${invitationId} not found`);
    return invitation;
  }

  public computeStudentPeriodStatus(studentId: string, periodId: string): StudentPeriodStatus {
    const activePlacement = this.dataset.placements.find(
      (p) => p.periodId === periodId && p.studentId === studentId && p.status === 'ACTIVE',
    );
    if (activePlacement) return 'PLACED';

    const apps = this.dataset.applications.filter(
      (a) => a.periodId === periodId && a.studentId === studentId,
    );
    if (apps.length === 0) return 'NOT_APPLIED';

    if (apps.some((a) => ACTIVE_APP_STATUSES.has(a.status))) {
      return 'IN_PROGRESS';
    }
    return 'AWAITING_SCHOOL';
  }

  /**
   * Evaluates NV2 promotion or voiding after NV1 ends (BR-APP-011..014).
   */
  public evaluateNv2Cascade(
    studentId: string,
    periodId: string,
    now: Date = this.getNow(),
  ): ApplicationItem | null {
    const nowMs = now.getTime();
    const nowIso = toIsoPlus7(now);

    const activePlacement = this.dataset.placements.find(
      (p) => p.periodId === periodId && p.studentId === studentId && p.status === 'ACTIVE',
    );
    if (activePlacement) return null;

    const nv1 = this.dataset.applications.find(
      (a) => a.periodId === periodId && a.studentId === studentId && a.priority === 'NV1',
    );
    if (
      !nv1 ||
      (nv1.status !== 'REJECTED' &&
        !(nv1.status === 'UNSUCCESSFUL' && nv1.endReason !== 'PLACEMENT_CANCELLED'))
    ) {
      return null;
    }

    const nv2 = this.dataset.applications.find(
      (a) => a.periodId === periodId && a.studentId === studentId && a.priority === 'NV2',
    );
    if (!nv2 || nv2.status !== 'WAITING') return null;

    const nv2Position = this.dataset.positions.find((p) => p.id === nv2.positionId);
    const canActivate =
      nv2Position &&
      nv2Position.status === 'OPEN' &&
      nv2Position.deadlineAt !== undefined &&
      nowMs < Date.parse(nv2Position.deadlineAt) &&
      nv2Position.quota !== undefined &&
      nv2Position.activePlacementsCount < nv2Position.quota;

    if (canActivate) {
      nv2.status = 'SUBMITTED';
      nv2.activatedAt = nowIso;
      this.addNotification(
        'STUDENT',
        studentId,
        'APPLICATION',
        nv2.id,
        'Nguyện vọng 2 đã được kích hoạt',
        `Đơn NV2 cho vị trí "${nv2Position.title}" đã chuyển sang trạng thái Đã nộp.`,
        nowIso,
      );
      this.addNotification(
        'COMPANY',
        nv2.companyId,
        'APPLICATION',
        nv2.id,
        'Nhận hồ sơ ứng tuyển mới',
        `Sinh viên ${nv2.snapshot.fullName} vừa ứng tuyển vị trí "${nv2Position.title}".`,
        nowIso,
      );
      return structuredClone(nv2);
    }

    const endReason = nv2Position
      ? resolveNv2VoidReason(nv2Position, nowMs)
      : 'NV2_POSITION_CANCELLED';
    nv2.status = 'VOIDED';
    nv2.endedAt = nowIso;
    nv2.endReason = endReason;

    this.addNotification(
      'STUDENT',
      studentId,
      'APPLICATION',
      nv2.id,
      'Nguyện vọng 2 đã hết hiệu lực',
      'Nguyện vọng 2 không thể kích hoạt do vị trí đã hết hạn, đóng, hủy hoặc đủ chỗ.',
      nowIso,
    );
    return structuredClone(nv2);
  }

  private cancelUnfinishedInterviewsForApplication(
    applicationId: string,
    reason: string,
    nowIso: string,
  ): void {
    for (const interview of this.dataset.interviews) {
      if (
        interview.applicationId === applicationId &&
        ACTIVE_INTERVIEW_STATUSES.has(interview.status)
      ) {
        interview.status = 'CANCELLED';
        interview.cancelReason = reason;
        interview.updatedAt = nowIso;
      }
    }
  }

  private handlePositionFilledCascade(position: PositionItem, now: Date): void {
    const nowIso = toIsoPlus7(now);
    const affectedStudentIds = new Set<string>();

    for (const inv of this.dataset.invitations) {
      if (inv.positionId === position.id && inv.status === 'PENDING') {
        inv.status = 'INVALIDATED';
        inv.respondedAt = nowIso;
        this.addNotification(
          'STUDENT',
          inv.studentId,
          'INVITATION',
          inv.id,
          'Lời mời không còn hiệu lực',
          `Vị trí "${position.title}" đã đủ chỗ nên lời mời đang chờ đã hết hiệu lực.`,
          nowIso,
        );
      }
    }

    for (const app of this.dataset.applications) {
      if (app.positionId !== position.id) continue;

      if (app.priority === 'NV2' && app.status === 'WAITING') {
        app.status = 'VOIDED';
        app.endedAt = nowIso;
        app.endReason = 'NV2_POSITION_FILLED';
        this.addNotification(
          'STUDENT',
          app.studentId,
          'APPLICATION',
          app.id,
          'Nguyện vọng 2 đã hết hiệu lực',
          `Vị trí "${position.title}" đã đủ chỗ.`,
          nowIso,
        );
        continue;
      }

      if (
        app.status === 'SUBMITTED' ||
        app.status === 'INTERVIEWING' ||
        app.status === 'PASSED' ||
        app.status === 'OFFERED'
      ) {
        app.status = 'UNSUCCESSFUL';
        app.endedAt = nowIso;
        app.endReason = 'POSITION_FILLED';
        this.cancelUnfinishedInterviewsForApplication(app.id, 'Vị trí đã đủ chỗ', nowIso);
        affectedStudentIds.add(app.studentId);
        this.addNotification(
          'STUDENT',
          app.studentId,
          'APPLICATION',
          app.id,
          'Đơn ứng tuyển không thành công',
          `Vị trí "${position.title}" đã đủ chỉ tiêu.`,
          nowIso,
        );
      }
    }

    for (const studentId of affectedStudentIds) {
      this.evaluateNv2Cascade(studentId, position.periodId, now);
    }
  }

  private handlePositionCancelledCascade(position: PositionItem, reason: string, now: Date): void {
    const nowIso = toIsoPlus7(now);
    const affectedStudentIds = new Set<string>();

    for (const inv of this.dataset.invitations) {
      if (inv.positionId === position.id && inv.status === 'PENDING') {
        inv.status = 'INVALIDATED';
        inv.respondedAt = nowIso;
      }
    }

    for (const app of this.dataset.applications) {
      if (app.positionId !== position.id) continue;

      if (app.priority === 'NV2' && app.status === 'WAITING') {
        app.status = 'VOIDED';
        app.endedAt = nowIso;
        app.endReason = 'NV2_POSITION_CANCELLED';
        this.addNotification(
          'STUDENT',
          app.studentId,
          'APPLICATION',
          app.id,
          'Nguyện vọng 2 đã hết hiệu lực',
          `Vị trí "${position.title}" đã bị hủy (${reason}).`,
          nowIso,
        );
        continue;
      }

      if (
        app.status === 'SUBMITTED' ||
        app.status === 'INTERVIEWING' ||
        app.status === 'PASSED' ||
        app.status === 'OFFERED'
      ) {
        app.status = 'UNSUCCESSFUL';
        app.endedAt = nowIso;
        app.endReason = 'POSITION_CANCELLED';
        this.cancelUnfinishedInterviewsForApplication(app.id, reason, nowIso);
        affectedStudentIds.add(app.studentId);
        this.addNotification(
          'STUDENT',
          app.studentId,
          'APPLICATION',
          app.id,
          'Đơn ứng tuyển bị đóng do hủy tin',
          `Vị trí "${position.title}" đã bị doanh nghiệp hủy.`,
          nowIso,
        );
      }
    }

    for (const studentId of affectedStudentIds) {
      this.evaluateNv2Cascade(studentId, position.periodId, now);
    }
  }

  /**
   * Atomically submits NV1 (+ optional NV2) with frozen student profile snapshot (BR-APP-002..008).
   */
  public async submitApplicationsAtomic(
    payload: SubmitApplicationsPayload,
    authUserId: string = payload.studentId,
    now: Date = this.getNow(),
  ): Promise<StudentApplicationItem[]> {
    return this.runInTransaction(() => {
      const nowMs = now.getTime();
      const nowIso = toIsoPlus7(now);

      if (payload.studentId !== authUserId) {
        throw new AppError(403, 'FORBIDDEN', 'Cannot submit applications on behalf of another student');
      }

      const requestHash = createHash('sha256')
        .update(
          JSON.stringify({
            periodId: payload.periodId,
            studentId: payload.studentId,
            nv1PositionId: payload.nv1PositionId,
            nv2PositionId: payload.nv2PositionId ?? null,
          }),
        )
        .digest('hex');

      const idemScopeKey = payload.idempotencyKey
        ? `${payload.periodId}:${payload.studentId}:${payload.idempotencyKey}`
        : null;

      if (idemScopeKey) {
        const existing = this.idempotencyMap.get(idemScopeKey);
        if (existing) {
          if (existing.requestHash !== requestHash) {
            throw new AppError(
              409,
              'CONFLICT_DUPLICATE_SUBMISSION',
              'Idempotency key reused with a different payload',
            );
          }
          return structuredClone(existing.response);
        }
      }

      const period = this.requirePeriod(payload.periodId);
      if (!period.isActive) {
        throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'OJT period is not active');
      }

      const student = this.dataset.students.find((s) => s.id === payload.studentId);
      if (!student) throw new AppError(404, 'NOT_FOUND', `Student ${payload.studentId} not found`);
      if (!hasCompleteProfile(student, this.requireUploadedCv)) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Student profile and PDF CV (<= 5MB) must be complete before applying',
        );
      }

      const priorApps = this.dataset.applications.filter(
        (a) => a.periodId === payload.periodId && a.studentId === payload.studentId,
      );
      if (priorApps.length > 0) {
        // Flowchart: a student whose NV1 and NV2 both ended may submit again while the period is open.
        const canResubmit =
          this.computeStudentPeriodStatus(payload.studentId, payload.periodId) === 'AWAITING_SCHOOL' &&
          nowMs < Date.parse(period.endAt);
        if (!canResubmit) {
          throw new AppError(
            409,
            'CONFLICT_DUPLICATE_SUBMISSION',
            'Bạn đã nộp nguyện vọng cho đợt này',
          );
        }
        const reused = priorApps.find(
          (a) => a.positionId === payload.nv1PositionId || a.positionId === payload.nv2PositionId,
        );
        if (reused) {
          throw new AppError(
            400,
            'BAD_REQUEST',
            'Bạn đã ứng tuyển vị trí này trong đợt, hãy chọn vị trí khác',
          );
        }
      }

      if (payload.nv1PositionId === payload.nv2PositionId) {
        throw new AppError(400, 'VALIDATION_ERROR', 'NV1 and NV2 must be different positions');
      }

      const positionsToCheck: PositionItem[] = [this.requirePosition(payload.nv1PositionId)];
      if (payload.nv2PositionId) {
        positionsToCheck.push(this.requirePosition(payload.nv2PositionId));
      }

      for (const pos of positionsToCheck) {
        if (pos.periodId !== payload.periodId) {
          throw new AppError(400, 'BAD_REQUEST', `Position ${pos.id} does not belong to period ${payload.periodId}`);
        }
        if (pos.status !== 'OPEN') {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', `Position ${pos.id} is not OPEN`);
        }
        if (!pos.deadlineAt || nowMs >= Date.parse(pos.deadlineAt)) {
          throw new AppError(409, 'DEADLINE_PASSED', `Application deadline has passed for ${pos.id}`);
        }
        if (pos.quota === undefined || pos.activePlacementsCount >= pos.quota) {
          throw new AppError(409, 'CONFLICT_SLOT_FULL', `Position ${pos.id} has no remaining slots`);
        }
        if (!pos.majors?.includes(student.major)) {
          throw new AppError(
            400,
            'BAD_REQUEST',
            `Vị trí ${pos.title} không áp dụng cho ngành của bạn`,
          );
        }
      }

      const snapshot = buildStudentSnapshot(student, nowIso);
      const nv1Pos = positionsToCheck[0];
      const nv1: ApplicationItem = {
        id: this.nextId('APP_NV1'),
        periodId: payload.periodId,
        studentId: student.id,
        positionId: nv1Pos.id,
        companyId: nv1Pos.companyId,
        priority: 'NV1',
        status: 'SUBMITTED',
        snapshot: structuredClone(snapshot),
        submittedAt: nowIso,
        activatedAt: nowIso,
        endedAt: null,
        endReason: null,
      };
      this.dataset.applications.push(nv1);

      this.addNotification(
        'COMPANY',
        nv1Pos.companyId,
        'APPLICATION',
        nv1.id,
        'Nhận hồ sơ ứng tuyển mới',
        `Sinh viên ${student.fullName} đã nộp đơn vào vị trí "${nv1Pos.title}".`,
        nowIso,
      );

      const created: ApplicationItem[] = [nv1];
      if (positionsToCheck[1]) {
        const nv2Pos = positionsToCheck[1];
        const nv2: ApplicationItem = {
          id: this.nextId('APP_NV2'),
          periodId: payload.periodId,
          studentId: student.id,
          positionId: nv2Pos.id,
          companyId: nv2Pos.companyId,
          priority: 'NV2',
          status: 'WAITING',
          snapshot: structuredClone(snapshot),
          submittedAt: nowIso,
          activatedAt: null,
          endedAt: null,
          endReason: null,
        };
        this.dataset.applications.push(nv2);
        created.push(nv2);
      }

      const publicResult = created.map(stripInternalNote);
      if (idemScopeKey) {
        this.idempotencyMap.set(idemScopeKey, {
          requestHash,
          response: structuredClone(publicResult),
        });
      }
      return publicResult;
    });
  }

  private markInvitationExpired(
    invitation: InvitationItem,
    application: ApplicationItem,
    now: Date,
    nowIso: string,
  ): void {
    invitation.status = 'EXPIRED';
    invitation.respondedAt = null;
    if (application.status === 'OFFERED') {
      application.status = 'UNSUCCESSFUL';
      application.endedAt = nowIso;
      application.endReason = 'OFFER_EXPIRED';
      this.evaluateNv2Cascade(invitation.studentId, invitation.periodId, now);
    }
  }

  /**
   * Atomically locks the target position, verifies slot availability and deadline,
   * creates an ACTIVE placement, voids NV2, and invalidates competing offers if filled (BR-INV-004/009).
   */
  public async acceptInvitationAtomic(
    invitationId: string,
    studentId: string,
    now: Date = this.getNow(),
  ): Promise<RespondInvitationData> {
    const outcome = await this.runInTransaction<
      { ok: true; data: RespondInvitationData } | { ok: false; error: AppError }
    >(() => {
      const nowMs = now.getTime();
      const nowIso = toIsoPlus7(now);

      const invitation = this.requireInvitation(invitationId);
      if (invitation.studentId !== studentId) {
        throw new AppError(403, 'FORBIDDEN', 'Invitation does not belong to the authenticated student');
      }

      const application = this.requireApplication(invitation.applicationId);
      const position = this.requirePosition(invitation.positionId);

      if (invitation.status !== 'PENDING') {
        if (invitation.status === 'INVALIDATED') {
          throw new AppError(409, 'CONFLICT_SLOT_FULL', 'Vị trí đã đủ người');
        }
        throw new AppError(
          409,
          'CONFLICT_INVALID_TRANSITION',
          `Invitation is already ${invitation.status}`,
        );
      }

      if (nowMs >= Date.parse(invitation.expiresAt)) {
        this.markInvitationExpired(invitation, application, now, nowIso);
        return { ok: false, error: new AppError(409, 'DEADLINE_PASSED', 'Invitation has expired') };
      }

      const existingPlacement = this.dataset.placements.find(
        (p) => p.periodId === invitation.periodId && p.studentId === studentId && p.status === 'ACTIVE',
      );
      if (existingPlacement) {
        throw new AppError(409, 'ACTIVE_PLACEMENT_EXISTS', 'Student already has an active placement in this period');
      }

      if (
        position.status === 'CANCELLED' ||
        position.status === 'FILLED' ||
        position.quota === undefined ||
        position.activePlacementsCount >= position.quota
      ) {
        invitation.status = 'INVALIDATED';
        invitation.respondedAt = nowIso;
        application.status = 'UNSUCCESSFUL';
        application.endedAt = nowIso;
        application.endReason =
          position.status === 'CANCELLED' ? 'POSITION_CANCELLED' : 'POSITION_FILLED';
        this.evaluateNv2Cascade(studentId, invitation.periodId, now);
        throw new AppError(409, 'CONFLICT_SLOT_FULL', 'Vị trí đã đủ người');
      }

      invitation.status = 'ACCEPTED';
      invitation.respondedAt = nowIso;
      application.status = 'ACCEPTED';
      application.endedAt = nowIso;

      const placement: PlacementItem = {
        id: this.nextId('PLC'),
        periodId: invitation.periodId,
        studentId,
        positionId: position.id,
        companyId: position.companyId,
        applicationId: application.id,
        invitationId: invitation.id,
        source: 'INVITATION',
        status: 'ACTIVE',
        confirmedAt: nowIso,
        cancelledAt: null,
      };
      this.dataset.placements.push(placement);

      position.activePlacementsCount += 1;
      position.updatedAt = nowIso;

      // Void student's waiting NV2 when NV1 is accepted (BR-APP-014)
      for (const app of this.dataset.applications) {
        if (
          app.periodId === invitation.periodId &&
          app.studentId === studentId &&
          app.id !== application.id &&
          app.status === 'WAITING'
        ) {
          app.status = 'VOIDED';
          app.endedAt = nowIso;
          app.endReason = 'NV1_ACCEPTED';
        }
      }

      this.addNotification(
        'COMPANY',
        position.companyId,
        'PLACEMENT',
        placement.id,
        'Sinh viên đã xác nhận vị trí',
        `Sinh viên ${application.snapshot.fullName} đã chấp nhận lời mời vị trí "${position.title}".`,
        nowIso,
      );

      if (position.activePlacementsCount >= position.quota) {
        position.status = 'FILLED';
        this.handlePositionFilledCascade(position, now);
      }

      return {
        ok: true,
        data: {
          invitation: structuredClone(invitation),
          placement: structuredClone(placement),
        },
      };
    });

    if (!outcome.ok) throw outcome.error;
    return outcome.data;
  }

  // ==========================================================================
  // Supporting Query & Mutation Operations (Periods, Notifications, Positions,
  // Applications, Interviews, Invitations, Admin Placements)
  // ==========================================================================

  /** Student self-service: phone, skills and the optional GPA (null clears it). */
  public async updateStudentProfile(
    studentId: string,
    patch: { phone?: string; skills?: string[]; gpa?: number | null },
  ): Promise<StudentProfile> {
    return this.runInTransaction(() => {
      const student = this.dataset.students.find((s) => s.id === studentId);
      if (!student) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ sinh viên');
      if (patch.phone !== undefined) student.phone = patch.phone;
      if (patch.skills !== undefined) {
        // Trim, drop duplicates (case-insensitive), keep the student's order.
        const seen = new Set<string>();
        student.skills = patch.skills
          .map((s) => s.trim().replace(/\s+/g, ' '))
          .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
      }
      if (patch.gpa === null) delete student.gpa;
      else if (patch.gpa !== undefined) student.gpa = Math.round(patch.gpa * 100) / 100;
      return structuredClone(student);
    });
  }

  /** Points the student's profile at a newly uploaded CV; earlier snapshots keep their own file. */
  public async setStudentCv(
    studentId: string,
    cv: { fileName: string; url: string; sizeBytes: number },
  ): Promise<StudentProfile> {
    return this.runInTransaction(() => {
      const student = this.dataset.students.find((s) => s.id === studentId);
      if (!student) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ sinh viên');
      student.cvFileName = cv.fileName;
      student.cvFileUrl = cv.url;
      student.cvSizeBytes = cv.sizeBytes;
      return structuredClone(student);
    });
  }

  /**
   * Who may open a student's CV: the school, the student, and companies the student applied to,
   * was invited by or was placed at.
   */
  public canViewStudentCv(auth: AuthContext, studentId: string): boolean {
    if (auth.role === 'ADMIN') return true;
    if (auth.role === 'STUDENT') return auth.userId === studentId;
    const companyId = auth.userId;
    return (
      // A WAITING NV2 is still hidden from its company, so its CV is too.
      this.dataset.applications.some(
        (a) => a.studentId === studentId && a.companyId === companyId && a.status !== 'WAITING',
      ) ||
      this.dataset.invitations.some((i) => i.studentId === studentId && i.companyId === companyId) ||
      this.dataset.placements.some((p) => p.studentId === studentId && p.companyId === companyId)
    );
  }

  public listCompanies(): CompanyProfile[] {
    return structuredClone(this.dataset.companies);
  }

  public listPeriods(): OjtPeriod[] {
    return structuredClone(this.dataset.periods);
  }

  public listNotifications(auth: AuthContext): NotificationItem[] {
    return structuredClone(
      this.dataset.notifications.filter(
        (n) => n.recipientRole === auth.role && n.recipientId === auth.userId,
      ),
    );
  }

  public async markNotificationRead(id: string, auth: AuthContext): Promise<NotificationItem> {
    return this.runInTransaction(() => {
      const item = this.dataset.notifications.find((n) => n.id === id);
      if (!item) throw new AppError(404, 'NOT_FOUND', `Notification ${id} not found`);
      if (item.recipientRole !== auth.role || item.recipientId !== auth.userId) {
        throw new AppError(403, 'FORBIDDEN', 'Cannot modify another user notification');
      }
      item.isRead = true;
      return structuredClone(item);
    });
  }

  public listPositions(filters: PositionFilterState, auth: AuthContext): PositionItem[] {
    const nowMs = this.getNow().getTime();
    const keyword = filters.keyword?.trim().toLowerCase();

    const filtered = this.dataset.positions.filter((pos) => {
      if (auth.role === 'STUDENT' && pos.status !== 'OPEN') return false;
      if (auth.role === 'COMPANY' && pos.companyId !== auth.userId) return false;
      if (filters.periodId && pos.periodId !== filters.periodId) return false;
      if (filters.major && !pos.majors?.includes(filters.major)) return false;
      if (filters.workMode && pos.workMode !== filters.workMode) return false;
      if (filters.status && pos.status !== filters.status) return false;
      if (filters.minDaysLeft !== undefined) {
        if (!pos.deadlineAt) return false;
        const daysLeft = (Date.parse(pos.deadlineAt) - nowMs) / DAY_MS;
        if (daysLeft < filters.minDaysLeft) return false;
      }
      if (keyword) {
        const hay =
          `${pos.title} ${pos.companyName} ${pos.description ?? ''} ${pos.requirements ?? ''} ${pos.location ?? ''}`.toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const aTime = a.deadlineAt ? Date.parse(a.deadlineAt) : Number.MAX_SAFE_INTEGER;
      const bTime = b.deadlineAt ? Date.parse(b.deadlineAt) : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });

    return structuredClone(filtered);
  }

  public getPositionById(id: string, auth: AuthContext): PositionItem {
    const pos = this.requirePosition(id);
    if (auth.role === 'STUDENT' && pos.status !== 'OPEN') {
      // Return 404 instead of 403 so non-OPEN position IDs are indistinguishable from missing ones.
      throw new AppError(404, 'NOT_FOUND', `Position ${id} not found`);
    }
    if (auth.role === 'COMPANY' && pos.companyId !== auth.userId) {
      throw new AppError(403, 'FORBIDDEN', 'Cannot view another company position');
    }
    return structuredClone(pos);
  }

  public async createPosition(
    payload: CreatePositionPayload,
    companyId: string,
  ): Promise<PositionItem> {
    return this.runInTransaction(() => {
      const now = this.getNow();
      const nowMs = now.getTime();
      const nowIso = toIsoPlus7(now);

      const period = this.requirePeriod(payload.periodId);
      const company = this.dataset.companies.find((c) => c.id === companyId);
      if (!company) throw new AppError(404, 'NOT_FOUND', `Company ${companyId} not found`);

      if (payload.deadlineAt !== undefined) {
        const deadlineMs = Date.parse(payload.deadlineAt);
        if (
          deadlineMs < Date.parse(period.startAt) ||
          deadlineMs > Date.parse(period.endAt)
        ) {
          throw new AppError(
            400,
            'BAD_REQUEST',
            'Position deadline must be within the OJT period window',
          );
        }
        if (payload.action === 'SUBMIT_APPROVAL' && deadlineMs <= nowMs) {
          throw new AppError(409, 'DEADLINE_PASSED', 'Submission deadline must be in the future');
        }
      }

      const base = {
        id: this.nextId('POS'),
        periodId: payload.periodId,
        companyId: company.id,
        companyName: company.name,
        title: payload.title,
        description: payload.description,
        requirements: payload.requirements,
        benefits: payload.benefits,
        majors: payload.majors ? [...payload.majors] : undefined,
        workMode: payload.workMode,
        location: payload.location,
        quota: payload.quota,
        activePlacementsCount: 0,
        deadlineAt: payload.deadlineAt,
        manualClosed: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const created: PositionItem =
        payload.action === 'SUBMIT_APPROVAL'
          ? {
              ...base,
              status: 'PENDING_APPROVAL',
              description: payload.description,
              requirements: payload.requirements,
              benefits: payload.benefits,
              majors: [...payload.majors],
              workMode: payload.workMode,
              location: payload.location,
              quota: payload.quota,
              deadlineAt: payload.deadlineAt,
            }
          : {
              ...base,
              status: 'DRAFT',
            };

      this.dataset.positions.push(created);

      if (created.status === 'PENDING_APPROVAL') {
        this.addNotification(
          'ADMIN',
          'ADMIN_01',
          'POSITION',
          created.id,
          'Tin tuyển dụng mới chờ duyệt',
          `${company.name} vừa gửi duyệt tin "${created.title}".`,
          nowIso,
        );
      }
      return structuredClone(created);
    });
  }

  public async updatePosition(
    id: string,
    payload: UpdatePositionPayload,
    auth: AuthContext,
  ): Promise<PositionItem> {
    return this.runInTransaction(() => {
      const now = this.getNow();
      const nowMs = now.getTime();
      const nowIso = toIsoPlus7(now);
      const pos = this.requirePosition(id);
      const period = this.requirePeriod(pos.periodId);

      if (payload.action === 'APPROVE' || payload.action === 'REJECT') {
        if (auth.role !== 'ADMIN') {
          throw new AppError(403, 'UNAUTHORIZED_ROLE', 'Only ADMIN can approve or reject positions');
        }
        if (pos.status !== 'PENDING_APPROVAL') {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Position is not PENDING_APPROVAL');
        }
        if (payload.action === 'APPROVE') {
          if (!pos.deadlineAt || Date.parse(pos.deadlineAt) <= nowMs) {
            throw new AppError(
              409,
              'DEADLINE_PASSED',
              'Hạn nộp đã qua, yêu cầu ĐV cập nhật',
            );
          }
          pos.status = 'OPEN';
          pos.rejectionReason = undefined;
          pos.updatedAt = nowIso;
          this.addNotification(
            'COMPANY',
            pos.companyId,
            'POSITION',
            pos.id,
            'Tin tuyển dụng đã được duyệt',
            `Tin "${pos.title}" đã được duyệt và đang mở ứng tuyển.`,
            nowIso,
          );
          return structuredClone(pos);
        }

        pos.status = 'REJECTED';
        pos.rejectionReason = payload.reason;
        pos.updatedAt = nowIso;
        this.addNotification(
          'COMPANY',
          pos.companyId,
          'POSITION',
          pos.id,
          'Tin tuyển dụng bị từ chối',
          `Tin "${pos.title}" bị từ chối: ${payload.reason}`,
          nowIso,
        );
        return structuredClone(pos);
      }

      if (auth.role !== 'COMPANY' || pos.companyId !== auth.userId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the owning company can modify this position');
      }
      if (pos.status === 'CANCELLED') {
        throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Cancelled positions cannot be modified');
      }

      if (payload.action === 'CLOSE_EARLY') {
        if (pos.status !== 'OPEN') {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Only OPEN positions can be closed early');
        }
        pos.status = 'CLOSED';
        pos.manualClosed = true;
        pos.updatedAt = nowIso;
        for (const app of this.dataset.applications) {
          if (app.positionId === pos.id && app.priority === 'NV2' && app.status === 'WAITING') {
            app.status = 'VOIDED';
            app.endedAt = nowIso;
            app.endReason = 'NV2_POSITION_CLOSED';
          }
        }
        return structuredClone(pos);
      }

      if (payload.action === 'REOPEN' || payload.action === 'EXTEND') {
        const allowed =
          pos.status === 'OPEN' ||
          pos.status === 'EXPIRED' ||
          pos.status === 'CLOSED' ||
          (pos.status === 'FILLED' &&
            payload.quota !== undefined &&
            payload.quota > pos.activePlacementsCount);
        if (!allowed) {
          throw new AppError(
            409,
            'CONFLICT_INVALID_TRANSITION',
            'Cannot reopen/extend position in its current state without increasing quota',
          );
        }
        const newDeadlineMs = Date.parse(payload.deadlineAt);
        if (newDeadlineMs <= nowMs || newDeadlineMs > Date.parse(period.endAt)) {
          throw new AppError(
            400,
            'BAD_REQUEST',
            'New deadline must be after current server time and within the period end',
          );
        }
        if (payload.quota !== undefined) {
          if (payload.quota < pos.activePlacementsCount) {
            throw new AppError(400, 'BAD_REQUEST', 'Quota cannot be less than active placements');
          }
          pos.quota = payload.quota;
        }
        pos.deadlineAt = payload.deadlineAt;
        pos.manualClosed = false;
        pos.status = 'OPEN';
        pos.updatedAt = nowIso;
        return structuredClone(pos);
      }

      if (payload.action === 'CANCEL') {
        const hasActivePlacement = this.dataset.placements.some(
          (p) => p.positionId === pos.id && p.status === 'ACTIVE',
        );
        if (hasActivePlacement) {
          throw new AppError(
            409,
            'ACTIVE_PLACEMENT_EXISTS',
            'Cannot cancel a position that has active placements',
          );
        }
        pos.status = 'CANCELLED';
        pos.cancelReason = payload.reason;
        pos.updatedAt = nowIso;
        this.handlePositionCancelledCascade(pos, payload.reason, now);
        return structuredClone(pos);
      }

      if (payload.action === 'EDIT') {
        const hasApps = this.dataset.applications.some((a) => a.positionId === pos.id);
        if (hasApps) {
          if (payload.majors && pos.majors) {
            const removedMajor = pos.majors.some((m) => !payload.majors?.includes(m));
            if (removedMajor) {
              throw new AppError(
                409,
                'CONFLICT_INVALID_TRANSITION',
                'Cannot remove majors once applications exist',
              );
            }
          }
          if (payload.deadlineAt && pos.deadlineAt && Date.parse(payload.deadlineAt) < Date.parse(pos.deadlineAt)) {
            throw new AppError(
              409,
              'CONFLICT_INVALID_TRANSITION',
              'Cannot shorten deadline once applications exist',
            );
          }
          if (payload.quota !== undefined && payload.quota < pos.activePlacementsCount) {
            throw new AppError(
              409,
              'CONFLICT_INVALID_TRANSITION',
              'Cannot reduce quota below active placements count',
            );
          }
        } else if (payload.deadlineAt) {
          const dl = Date.parse(payload.deadlineAt);
          if (dl <= nowMs || dl > Date.parse(period.endAt)) {
            throw new AppError(400, 'BAD_REQUEST', 'Deadline must be in the future and within the period');
          }
        }

        if (payload.title !== undefined) pos.title = payload.title;
        if (payload.description !== undefined) pos.description = payload.description;
        if (payload.requirements !== undefined) pos.requirements = payload.requirements;
        if (payload.benefits !== undefined) pos.benefits = payload.benefits;
        if (payload.majors !== undefined) pos.majors = [...payload.majors];
        if (payload.workMode !== undefined) pos.workMode = payload.workMode;
        if (payload.location !== undefined) pos.location = payload.location;
        if (payload.quota !== undefined) pos.quota = payload.quota;
        if (payload.deadlineAt !== undefined) {
          const dl = Date.parse(payload.deadlineAt);
          if (dl > Date.parse(period.endAt)) {
            throw new AppError(400, 'BAD_REQUEST', 'Deadline cannot exceed period end');
          }
          pos.deadlineAt = payload.deadlineAt;
        }
        if (pos.status === 'FILLED' && pos.quota !== undefined && pos.activePlacementsCount < pos.quota) {
          recomputePositionStatusOnSlotRelease(pos, nowMs);
        }
        pos.updatedAt = nowIso;
        return structuredClone(pos);
      }

      if (payload.action === 'SAVE_DRAFT' || payload.action === 'SUBMIT_APPROVAL') {
        if (pos.status !== 'DRAFT' && pos.status !== 'REJECTED') {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Only DRAFT or REJECTED positions can be resubmitted');
        }
        Object.assign(pos, {
          title: payload.title,
          description: payload.description ?? pos.description,
          requirements: payload.requirements ?? pos.requirements,
          benefits: payload.benefits ?? pos.benefits,
          majors: payload.majors ? [...payload.majors] : pos.majors,
          workMode: payload.workMode ?? pos.workMode,
          location: payload.location ?? pos.location,
          quota: payload.quota ?? pos.quota,
          deadlineAt: payload.deadlineAt ?? pos.deadlineAt,
        });
        if (payload.action === 'SUBMIT_APPROVAL') {
          const dl = Date.parse(payload.deadlineAt);
          if (dl <= nowMs || dl > Date.parse(period.endAt)) {
            throw new AppError(409, 'DEADLINE_PASSED', 'Submission deadline must be future and within period');
          }
          pos.status = 'PENDING_APPROVAL';
          pos.rejectionReason = undefined;
        }
        pos.updatedAt = nowIso;
        return structuredClone(pos);
      }

      throw new AppError(400, 'BAD_REQUEST', 'Unsupported position action');
    });
  }

  public listApplications(
    filters: ApplicationFilterState,
    auth: AuthContext,
  ): StudentApplicationListData | CompanyApplicationListData | AdminApplicationListData {
    if (auth.role === 'COMPANY') {
      if (filters.companyId && filters.companyId !== auth.userId) {
        throw new AppError(403, 'FORBIDDEN', 'Companies cannot view other companies applications');
      }
      if (filters.positionId) {
        const pos = this.dataset.positions.find((p) => p.id === filters.positionId);
        if (pos && pos.companyId !== auth.userId) {
          throw new AppError(403, 'FORBIDDEN', 'Companies cannot view applications for another company position');
        }
      }
    }

    if (auth.role === 'STUDENT' && filters.studentId && filters.studentId !== auth.userId) {
      throw new AppError(403, 'FORBIDDEN', 'Students cannot view another student applications');
    }

    const matchCommon = (item: {
      periodId: string;
      studentId: string;
      positionId: string;
      companyId: string;
    }) => {
      if (auth.role === 'STUDENT' && item.studentId !== auth.userId) return false;
      if (auth.role === 'COMPANY' && item.companyId !== auth.userId) return false;
      if (filters.periodId && item.periodId !== filters.periodId) return false;
      if (filters.studentId && item.studentId !== filters.studentId) return false;
      if (filters.positionId && item.positionId !== filters.positionId) return false;
      if (filters.companyId && item.companyId !== filters.companyId) return false;
      return true;
    };

    const rawApps = this.dataset.applications.filter((app) => {
      if (!matchCommon(app)) return false;
      if (auth.role === 'COMPANY' && app.priority === 'NV2' && app.status === 'WAITING') {
        return false;
      }
      if (filters.status && app.status !== filters.status) return false;
      return true;
    });

    const interviews = this.dataset.interviews.filter(matchCommon);
    const invitations = this.dataset.invitations.filter(matchCommon);
    const placements = this.dataset.placements.filter(matchCommon);

    if (auth.role === 'STUDENT') {
      return {
        applications: rawApps.map(stripInternalNote),
        interviews: interviews.map(stripEvaluatorComment),
        invitations: structuredClone(invitations),
        placements: structuredClone(placements),
      };
    }

    if (auth.role === 'COMPANY') {
      return {
        applications: rawApps.map(stripPriority),
        interviews: structuredClone(interviews),
        invitations: structuredClone(invitations),
        placements: structuredClone(placements),
      };
    }

    return {
      applications: structuredClone(rawApps),
      interviews: structuredClone(interviews),
      invitations: structuredClone(invitations),
      placements: structuredClone(placements),
    };
  }

  public async decideApplication(
    applicationId: string,
    payload: DecideApplicationPayload,
    companyId: string,
  ): Promise<CompanyApplicationItem> {
    return this.runInTransaction(() => {
      const now = this.getNow();
      const nowIso = toIsoPlus7(now);
      const app = this.requireApplication(applicationId);

      if (app.companyId !== companyId) {
        throw new AppError(403, 'FORBIDDEN', 'Cannot decide on another company application');
      }
      if (app.priority === 'NV2' && app.status === 'WAITING') {
        throw new AppError(404, 'NOT_FOUND', 'Application not available');
      }

      if (payload.action === 'ADD_NOTE') {
        app.internalNote = payload.internalNotes;
        return stripPriority(app);
      }

      if (app.status !== 'SUBMITTED' && app.status !== 'INTERVIEWING' && app.status !== 'PASSED') {
        throw new AppError(
          409,
          'CONFLICT_INVALID_TRANSITION',
          `Cannot reject application in status ${app.status}`,
        );
      }

      app.status = 'REJECTED';
      app.endedAt = nowIso;
      if (payload.reason !== undefined) app.companyDecisionReason = payload.reason;
      if (payload.internalNotes !== undefined) app.internalNote = payload.internalNotes;

      this.cancelUnfinishedInterviewsForApplication(
        app.id,
        payload.reason ?? 'Đơn đã bị từ chối',
        nowIso,
      );

      this.addNotification(
        'STUDENT',
        app.studentId,
        'APPLICATION',
        app.id,
        'Đơn ứng tuyển không được chọn',
        payload.reason
          ? `Đơn của bạn không được chọn: ${payload.reason}`
          : 'Đơn ứng tuyển của bạn không được doanh nghiệp chọn.',
        nowIso,
      );

      this.evaluateNv2Cascade(app.studentId, app.periodId, now);
      return stripPriority(app);
    });
  }

  public async proposeInterviewsAtomic(
    payload: ProposeInterviewsPayload,
    companyId: string,
  ): Promise<InterviewItem[]> {
    return this.runInTransaction(() => {
      const now = this.getNow();
      const nowMs = now.getTime();
      const nowIso = toIsoPlus7(now);
      const startMs = Date.parse(payload.startAt);
      const endMs = Date.parse(payload.endAt);

      if (startMs < nowMs + MIN_INTERVIEW_LEAD_MS) {
        throw new AppError(
          400,
          'BAD_REQUEST',
          'Interview startAt must be at least 48 hours from current server time',
        );
      }
      if (!sameUtcPlus7Day(payload.startAt, payload.endAt)) {
        throw new AppError(400, 'BAD_REQUEST', 'Interview startAt and endAt must be on the same UTC+7 day');
      }

      const apps: ApplicationItem[] = [];
      for (const appId of payload.applicationIds) {
        const app = this.requireApplication(appId);
        if (app.companyId !== companyId) {
          throw new AppError(403, 'FORBIDDEN', 'Cannot schedule interview for another company application');
        }
        if (app.status !== 'SUBMITTED') {
          throw new AppError(
            409,
            'CONFLICT_INVALID_TRANSITION',
            `Application ${app.id} must be SUBMITTED to propose interview`,
          );
        }
        const pos = this.requirePosition(app.positionId);
        if (pos.status === 'CANCELLED') {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Cannot schedule interview for cancelled position');
        }
        const hasOpenOrDoneInterview = this.dataset.interviews.some(
          (i) =>
            i.applicationId === app.id &&
            (ACTIVE_INTERVIEW_STATUSES.has(i.status) || i.status === 'COMPLETED'),
        );
        if (hasOpenOrDoneInterview) {
          throw new AppError(
            409,
            'CONFLICT_INVALID_TRANSITION',
            `Application ${app.id} already has an active or completed interview`,
          );
        }

        const hasOverlap = this.dataset.interviews.some(
          (i) =>
            i.studentId === app.studentId &&
            ACTIVE_INTERVIEW_STATUSES.has(i.status) &&
            Date.parse(i.startAt) < endMs &&
            startMs < Date.parse(i.endAt),
        );
        if (hasOverlap) {
          throw new AppError(
            409,
            'CONFLICT_INTERVIEW_OVERLAP',
            'Sinh viên đã có lịch phỏng vấn khác trong khung giờ này',
          );
        }
        apps.push(app);
      }

      const created: InterviewItem[] = [];
      for (const app of apps) {
        const interview: InterviewItem = {
          id: this.nextId('INT'),
          applicationId: app.id,
          periodId: app.periodId,
          studentId: app.studentId,
          positionId: app.positionId,
          companyId: app.companyId,
          startAt: payload.startAt,
          endAt: payload.endAt,
          locationOrLink: payload.locationOrLink,
          status: 'PROPOSED',
          rescheduleCount: 0,
          result: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        this.dataset.interviews.push(interview);
        app.status = 'INTERVIEWING';
        created.push(interview);

        this.addNotification(
          'STUDENT',
          app.studentId,
          'INTERVIEW',
          interview.id,
          'Đề xuất lịch phỏng vấn mới',
          `Bạn có lịch phỏng vấn mới vào ${payload.startAt} tại ${payload.locationOrLink}.`,
          nowIso,
        );
      }

      return structuredClone(created);
    });
  }

  public async updateInterview(
    interviewId: string,
    payload: UpdateInterviewPayload,
    auth: AuthContext,
  ): Promise<UpdateInterviewData> {
    return this.runInTransaction(() => {
      const now = this.getNow();
      const nowMs = now.getTime();
      const nowIso = toIsoPlus7(now);
      const interview = this.requireInterview(interviewId);
      const app = this.requireApplication(interview.applicationId);

      if (payload.action === 'CONFIRM' || payload.action === 'REQUEST_RESCHEDULE') {
        if (auth.role !== 'STUDENT' || interview.studentId !== auth.userId) {
          throw new AppError(403, 'FORBIDDEN', 'Only the invited student can respond to this interview');
        }
        if (interview.status !== 'PROPOSED') {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Interview is not PROPOSED');
        }
        const startMs = Date.parse(interview.startAt);

        if (payload.action === 'CONFIRM') {
          if (nowMs >= startMs) {
            throw new AppError(409, 'DEADLINE_PASSED', 'Cannot confirm interview after its start time');
          }
          interview.status = 'CONFIRMED';
          interview.updatedAt = nowIso;
          this.addNotification(
            'COMPANY',
            interview.companyId,
            'INTERVIEW',
            interview.id,
            'Sinh viên đã xác nhận phỏng vấn',
            `Sinh viên ${app.snapshot.fullName} đã xác nhận lịch phỏng vấn.`,
            nowIso,
          );
          return { interview: stripEvaluatorComment(interview), replacementInterview: null };
        }

        if (nowMs >= startMs - INTERVIEW_AUTO_CONFIRM_MS) {
          throw new AppError(
            409,
            'DEADLINE_PASSED',
            'Cannot request reschedule within 24 hours of interview start',
          );
        }
        const usedOnApplication = this.dataset.interviews.some(
          (i) => i.applicationId === interview.applicationId && i.rescheduleCount >= 1,
        );
        if (usedOnApplication || interview.rescheduleCount >= 1) {
          throw new AppError(
            409,
            'CONFLICT_INVALID_TRANSITION',
            'Maximum 1 reschedule request allowed per application',
          );
        }

        interview.status = 'RESCHEDULE_REQUESTED';
        interview.rescheduleReason = payload.reason;
        interview.rescheduleCount = 1;
        interview.updatedAt = nowIso;
        this.addNotification(
          'COMPANY',
          interview.companyId,
          'INTERVIEW',
          interview.id,
          'Sinh viên đề nghị đổi lịch phỏng vấn',
          `Sinh viên ${app.snapshot.fullName} đề nghị đổi lịch: ${payload.reason}`,
          nowIso,
        );
        return { interview: stripEvaluatorComment(interview), replacementInterview: null };
      }

      if (auth.role !== 'COMPANY' || interview.companyId !== auth.userId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the owning company can perform this action');
      }

      if (payload.action === 'COMPANY_RESCHEDULE') {
        const startMs = Date.parse(interview.startAt);
        if (nowMs >= startMs) {
          throw new AppError(409, 'DEADLINE_PASSED', 'Cannot reschedule an interview after its start time');
        }
        if (payload.resolution === 'KEEP') {
          if (interview.status !== 'RESCHEDULE_REQUESTED') {
            throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Interview has no pending reschedule request');
          }
          interview.status = 'CONFIRMED';
          if (payload.companyResponseNote !== undefined) {
            interview.companyResponseNote = payload.companyResponseNote;
          }
          interview.updatedAt = nowIso;
          this.addNotification(
            'STUDENT',
            interview.studentId,
            'INTERVIEW',
            interview.id,
            'Doanh nghiệp giữ nguyên lịch phỏng vấn',
            'Lịch phỏng vấn cũ được giữ nguyên và xác nhận.',
            nowIso,
          );
          return { interview: structuredClone(interview), replacementInterview: null };
        }

        if (!ACTIVE_INTERVIEW_STATUSES.has(interview.status)) {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Interview cannot be replaced in current state');
        }
        const newStartMs = Date.parse(payload.newStartAt);
        const newEndMs = Date.parse(payload.newEndAt);
        if (newStartMs < nowMs + MIN_INTERVIEW_LEAD_MS) {
          throw new AppError(400, 'BAD_REQUEST', 'Replacement startAt must be >= now + 48h');
        }
        if (!sameUtcPlus7Day(payload.newStartAt, payload.newEndAt)) {
          throw new AppError(400, 'BAD_REQUEST', 'Replacement slot must be on the same UTC+7 day');
        }
        const hasOverlap = this.dataset.interviews.some(
          (i) =>
            i.id !== interview.id &&
            i.studentId === interview.studentId &&
            ACTIVE_INTERVIEW_STATUSES.has(i.status) &&
            Date.parse(i.startAt) < newEndMs &&
            newStartMs < Date.parse(i.endAt),
        );
        if (hasOverlap) {
          throw new AppError(
            409,
            'CONFLICT_INTERVIEW_OVERLAP',
            'Sinh viên đã có lịch phỏng vấn khác trong khung giờ này',
          );
        }

        const appRescheduleCount = this.dataset.interviews.some(
          (i) => i.applicationId === interview.applicationId && i.rescheduleCount >= 1,
        )
          ? 1
          : 0;

        interview.status = 'CANCELLED';
        interview.cancelReason = payload.reason;
        interview.updatedAt = nowIso;

        const replacement: InterviewItem = {
          id: this.nextId('INT'),
          applicationId: interview.applicationId,
          periodId: interview.periodId,
          studentId: interview.studentId,
          positionId: interview.positionId,
          companyId: interview.companyId,
          startAt: payload.newStartAt,
          endAt: payload.newEndAt,
          locationOrLink: payload.newLocationOrLink,
          status: 'PROPOSED',
          rescheduleCount: appRescheduleCount,
          result: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        this.dataset.interviews.push(replacement);

        this.addNotification(
          'STUDENT',
          interview.studentId,
          'INTERVIEW',
          replacement.id,
          'Đề xuất lịch phỏng vấn thay thế',
          `Doanh nghiệp đã đổi lịch phỏng vấn sang ${payload.newStartAt}.`,
          nowIso,
        );

        return {
          interview: structuredClone(interview),
          replacementInterview: structuredClone(replacement),
        };
      }

      if (payload.action === 'RECORD_RESULT') {
        if (interview.status !== 'CONFIRMED') {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Interview must be CONFIRMED to record result');
        }
        if (nowMs < Date.parse(interview.startAt)) {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Cannot record result before interview starts');
        }
        if (interview.result !== null) {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Interview result is immutable once recorded');
        }

        interview.status = 'COMPLETED';
        interview.result = payload.result;
        if (payload.evaluatorComment !== undefined) {
          interview.evaluatorComment = payload.evaluatorComment;
        }
        interview.updatedAt = nowIso;

        if (payload.result === 'PASS') {
          app.status = 'PASSED';
        } else {
          app.status = 'REJECTED';
          app.endedAt = nowIso;
          this.evaluateNv2Cascade(app.studentId, app.periodId, now);
        }

        this.addNotification(
          'STUDENT',
          interview.studentId,
          'INTERVIEW',
          interview.id,
          'Đã có kết quả phỏng vấn',
          `Kết quả phỏng vấn của bạn: ${payload.result}.`,
          nowIso,
        );

        return { interview: structuredClone(interview), replacementInterview: null };
      }

      throw new AppError(400, 'BAD_REQUEST', 'Unsupported interview action');
    });
  }

  public async sendInvitationsAtomic(
    payload: SendInvitationsPayload,
    companyId: string,
  ): Promise<SendInvitationsData> {
    return this.runInTransaction(() => {
      const now = this.getNow();
      const nowMs = now.getTime();
      const nowIso = toIsoPlus7(now);
      const expiresMs = Date.parse(payload.expiresAt);

      if (expiresMs < nowMs + MIN_INVITATION_MS || expiresMs > nowMs + MAX_INVITATION_MS) {
        throw new AppError(
          400,
          'BAD_REQUEST',
          'Invitation expiresAt must be between 24 hours and 7 days from now',
        );
      }

      const apps: ApplicationItem[] = [];
      const affectedPositions = new Map<string, PositionItem>();

      for (const appId of payload.applicationIds) {
        const app = this.requireApplication(appId);
        if (app.companyId !== companyId) {
          throw new AppError(403, 'FORBIDDEN', 'Cannot send invitation for another company application');
        }
        if (app.status !== 'SUBMITTED' && app.status !== 'PASSED') {
          throw new AppError(
            409,
            'CONFLICT_INVALID_TRANSITION',
            `Application ${app.id} must be SUBMITTED or PASSED to receive an invitation`,
          );
        }
        const period = this.requirePeriod(app.periodId);
        if (expiresMs > Date.parse(period.endAt)) {
          throw new AppError(400, 'BAD_REQUEST', 'Invitation expiresAt cannot exceed period end');
        }
        const pos = this.requirePosition(app.positionId);
        if (
          pos.status === 'CANCELLED' ||
          pos.status === 'FILLED' ||
          pos.quota === undefined ||
          pos.activePlacementsCount >= pos.quota
        ) {
          throw new AppError(409, 'CONFLICT_SLOT_FULL', `Position ${pos.id} cannot issue invitations`);
        }
        const alreadyInvited = this.dataset.invitations.some((i) => i.applicationId === app.id);
        if (alreadyInvited) {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', `Application ${app.id} already has an invitation`);
        }
        apps.push(app);
        affectedPositions.set(pos.id, pos);
      }

      const created: InvitationItem[] = [];
      for (const app of apps) {
        const invitation: InvitationItem = {
          id: this.nextId('INV'),
          applicationId: app.id,
          periodId: app.periodId,
          studentId: app.studentId,
          positionId: app.positionId,
          companyId: app.companyId,
          status: 'PENDING',
          message: payload.message,
          sentAt: nowIso,
          expiresAt: payload.expiresAt,
          respondedAt: null,
        };
        this.dataset.invitations.push(invitation);
        app.status = 'OFFERED';
        created.push(invitation);

        this.addNotification(
          'STUDENT',
          app.studentId,
          'INVITATION',
          invitation.id,
          'Bạn nhận được lời mời OJT',
          `Doanh nghiệp đã gửi lời mời thực tập. Hạn phản hồi: ${payload.expiresAt}.`,
          nowIso,
        );
      }

      const overCapacityWarning: SendInvitationsData['overCapacityWarning'] = [];
      for (const [posId, pos] of affectedPositions.entries()) {
        const remainingSlots = Math.max(0, (pos.quota ?? 0) - pos.activePlacementsCount);
        const pendingInvitations = this.dataset.invitations.filter(
          (i) => i.positionId === posId && i.status === 'PENDING',
        ).length;
        if (pendingInvitations > remainingSlots) {
          overCapacityWarning.push({
            positionId: posId,
            pendingInvitations,
            remainingSlots,
          });
        }
      }

      return {
        invitations: structuredClone(created),
        overCapacityWarning,
      };
    });
  }

  public async respondInvitation(
    invitationId: string,
    payload: RespondInvitationPayload,
    auth: AuthContext,
  ): Promise<RespondInvitationData> {
    if (payload.action === 'ACCEPT') {
      if (auth.role !== 'STUDENT') {
        throw new AppError(403, 'UNAUTHORIZED_ROLE', 'Only STUDENT can accept invitations');
      }
      return this.acceptInvitationAtomic(invitationId, auth.userId);
    }

    const outcome = await this.runInTransaction<
      { ok: true; data: RespondInvitationData } | { ok: false; error: AppError }
    >(() => {
      const now = this.getNow();
      const nowMs = now.getTime();
      const nowIso = toIsoPlus7(now);
      const inv = this.requireInvitation(invitationId);
      const app = this.requireApplication(inv.applicationId);

      if (payload.action === 'DECLINE') {
        if (auth.role !== 'STUDENT' || inv.studentId !== auth.userId) {
          throw new AppError(403, 'FORBIDDEN', 'Only the invited student can decline this invitation');
        }
        if (inv.status !== 'PENDING') {
          throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', `Invitation is already ${inv.status}`);
        }
        if (nowMs >= Date.parse(inv.expiresAt)) {
          this.markInvitationExpired(inv, app, now, nowIso);
          return { ok: false, error: new AppError(409, 'DEADLINE_PASSED', 'Invitation has expired') };
        }

        inv.status = 'DECLINED';
        inv.respondedAt = nowIso;
        if (payload.reason !== undefined) inv.declineReason = payload.reason;
        app.status = 'UNSUCCESSFUL';
        app.endedAt = nowIso;
        app.endReason = 'OFFER_DECLINED';

        this.addNotification(
          'COMPANY',
          inv.companyId,
          'INVITATION',
          inv.id,
          'Sinh viên từ chối lời mời',
          `Sinh viên ${app.snapshot.fullName} đã từ chối lời mời.`,
          nowIso,
        );
        this.evaluateNv2Cascade(inv.studentId, inv.periodId, now);
        return { ok: true, data: { invitation: structuredClone(inv), placement: null } };
      }

      if (auth.role !== 'COMPANY' || inv.companyId !== auth.userId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the owning company can revoke or extend this invitation');
      }
      if (inv.status !== 'PENDING') {
        throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', `Invitation is already ${inv.status}`);
      }

      if (payload.action === 'REVOKE') {
        inv.status = 'REVOKED';
        inv.respondedAt = nowIso;
        inv.revokeReason = payload.reason;
        app.status = 'UNSUCCESSFUL';
        app.endedAt = nowIso;
        app.endReason = 'OFFER_REVOKED';

        this.addNotification(
          'STUDENT',
          inv.studentId,
          'INVITATION',
          inv.id,
          'Lời mời đã bị thu hồi',
          `Doanh nghiệp đã thu hồi lời mời: ${payload.reason}`,
          nowIso,
        );
        this.evaluateNv2Cascade(inv.studentId, inv.periodId, now);
        return { ok: true, data: { invitation: structuredClone(inv), placement: null } };
      }

      if (payload.action === 'EXTEND') {
        const period = this.requirePeriod(inv.periodId);
        const newExpiresMs = Date.parse(payload.newExpiresAt);
        if (
          newExpiresMs <= Date.parse(inv.expiresAt) ||
          newExpiresMs > nowMs + MAX_INVITATION_MS ||
          newExpiresMs > Date.parse(period.endAt)
        ) {
          throw new AppError(
            400,
            'BAD_REQUEST',
            'newExpiresAt must exceed current expiresAt and be <= min(now + 7d, period.endAt)',
          );
        }
        inv.expiresAt = payload.newExpiresAt;
        this.addNotification(
          'STUDENT',
          inv.studentId,
          'INVITATION',
          inv.id,
          'Gia hạn thời gian trả lời lời mời',
          `Hạn phản hồi lời mời được gia hạn tới ${payload.newExpiresAt}.`,
          nowIso,
        );
        return { ok: true, data: { invitation: structuredClone(inv), placement: null } };
      }

      throw new AppError(400, 'BAD_REQUEST', 'Unsupported invitation action');
    });

    if (!outcome.ok) throw outcome.error;
    return outcome.data;
  }

  // ==========================================================================
  // Period management (FR-ADM-001, UX-D30: windows never overlap)
  // ==========================================================================

  private assertNoPeriodOverlap(startAt: string, endAt: string, ignoreId?: string): void {
    const start = Date.parse(startAt);
    const end = Date.parse(endAt);
    if (!(end > start)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Thời điểm kết thúc phải sau thời điểm bắt đầu');
    }
    const clash = this.dataset.periods.find(
      (p) => p.id !== ignoreId && start < Date.parse(p.endAt) && Date.parse(p.startAt) < end,
    );
    if (clash) {
      throw new AppError(
        409,
        'CONFLICT_PERIOD_OVERLAP',
        `Khung thời gian trùng với ${clash.name}`,
        { periodId: clash.id, name: clash.name, startAt: clash.startAt, endAt: clash.endAt },
      );
    }
  }

  private activatePeriodInTransaction(period: OjtPeriod, nowIso: string): void {
    const wasActive = period.isActive;
    for (const p of this.dataset.periods) p.isActive = p.id === period.id;
    if (wasActive) return;
    for (const student of this.dataset.students) {
      this.addNotification(
        'STUDENT',
        student.id,
        'SYSTEM',
        period.id,
        `Mở ${period.name}`,
        `Nhà trường đã mở ${period.name}. Hoàn thiện hồ sơ, CV và nộp NV1/NV2 trước hạn.`,
        nowIso,
      );
    }
    for (const company of this.dataset.companies) {
      this.addNotification(
        'COMPANY',
        company.id,
        'SYSTEM',
        period.id,
        `Mở ${period.name}`,
        `Nhà trường đã mở ${period.name}. Doanh nghiệp có thể đăng tin tuyển dụng cho đợt này.`,
        nowIso,
      );
    }
  }

  public async createPeriod(payload: CreatePeriodPayload): Promise<OjtPeriod> {
    return this.runInTransaction(() => {
      const nowIso = toIsoPlus7(this.getNow());
      this.assertNoPeriodOverlap(payload.startAt, payload.endAt);
      const period: OjtPeriod = {
        id: this.nextId('PER'),
        name: payload.name.trim(),
        startAt: payload.startAt,
        endAt: payload.endAt,
        isActive: false,
      };
      this.dataset.periods.push(period);
      if (payload.activate) this.activatePeriodInTransaction(period, nowIso);
      return structuredClone(period);
    });
  }

  public async updatePeriod(id: string, payload: UpdatePeriodPayload): Promise<OjtPeriod> {
    return this.runInTransaction(() => {
      const nowIso = toIsoPlus7(this.getNow());
      const period = this.requirePeriod(id);
      const startAt = payload.startAt ?? period.startAt;
      const endAt = payload.endAt ?? period.endAt;
      if (payload.startAt !== undefined || payload.endAt !== undefined) {
        this.assertNoPeriodOverlap(startAt, endAt, period.id);
      }
      const datesChanged = startAt !== period.startAt || endAt !== period.endAt;
      period.startAt = startAt;
      period.endAt = endAt;
      if (payload.name !== undefined) period.name = payload.name.trim();

      if (payload.isActive === true) {
        this.activatePeriodInTransaction(period, nowIso);
      } else if (payload.isActive === false) {
        period.isActive = false;
      }

      if (datesChanged && period.isActive) {
        for (const student of this.dataset.students) {
          this.addNotification(
            'STUDENT',
            student.id,
            'SYSTEM',
            period.id,
            `Cập nhật thời gian ${period.name}`,
            `Nhà trường đã điều chỉnh thời gian đợt. Hạn mới kết thúc lúc ${endAt}.`,
            nowIso,
          );
        }
      }
      return structuredClone(period);
    });
  }

  // ==========================================================================
  // Automatic allocation: same major → cross major → school fallback (FAcademy)
  // ==========================================================================

  private isAllocatablePosition(p: PositionItem, periodId: string): boolean {
    return (
      p.periodId === periodId &&
      (p.status === 'OPEN' || p.status === 'EXPIRED' || p.status === 'CLOSED') &&
      p.quota !== undefined &&
      p.activePlacementsCount < p.quota
    );
  }

  public getAllocationPreview(periodId: string): AllocationPreview {
    const period = this.requirePeriod(periodId);
    const nowMs = this.getNow().getTime();
    const periodEnded = nowMs >= Date.parse(period.endAt);
    const fallbackIds = new Set(
      this.dataset.companies.filter((c) => c.isSchoolFallback).map((c) => c.id),
    );

    const remaining = new Map<string, number>();
    const positions = this.dataset.positions.filter((p) => this.isAllocatablePosition(p, periodId));
    for (const p of positions) remaining.set(p.id, (p.quota ?? 0) - p.activePlacementsCount);

    let notAppliedWaitingCount = 0;
    const eligible = this.dataset.students
      .map((student) => ({ student, status: this.computeStudentPeriodStatus(student.id, periodId) }))
      .filter(({ status }) => {
        if (status === 'AWAITING_SCHOOL') return true;
        if (status === 'NOT_APPLIED') {
          if (periodEnded) return true;
          notAppliedWaitingCount += 1;
        }
        return false;
      })
      // Students who tried NV1/NV2 first, then by GPA.
      .sort((a, b) =>
        a.status === b.status
          ? (b.student.gpa ?? 0) - (a.student.gpa ?? 0)
          : a.status === 'AWAITING_SCHOOL' ? -1 : 1,
      );

    const pickMostSlots = (candidates: PositionItem[]): PositionItem | undefined =>
      candidates
        .filter((p) => (remaining.get(p.id) ?? 0) > 0)
        .sort((a, b) => (remaining.get(b.id) ?? 0) - (remaining.get(a.id) ?? 0))[0];

    const suggestions: AllocationSuggestion[] = eligible.map(({ student, status }) => {
      const regular = positions.filter((p) => !fallbackIds.has(p.companyId));
      let tier: AllocationMatchTier = 'NONE';
      let chosen = pickMostSlots(regular.filter((p) => p.majors?.includes(student.major)));
      if (chosen) tier = 'SAME_MAJOR';
      if (!chosen) {
        chosen = pickMostSlots(regular);
        if (chosen) tier = 'CROSS_MAJOR';
      }
      if (!chosen) {
        chosen = pickMostSlots(positions.filter((p) => fallbackIds.has(p.companyId)));
        if (chosen) tier = 'SCHOOL_FALLBACK';
      }
      if (chosen) remaining.set(chosen.id, (remaining.get(chosen.id) ?? 0) - 1);
      return {
        studentId: student.id,
        studentCode: student.studentCode,
        fullName: student.fullName,
        major: student.major,
        ...(student.gpa !== undefined ? { gpa: student.gpa } : {}),
        periodStatus: status,
        tier,
        positionId: chosen?.id ?? null,
        positionTitle: chosen?.title ?? null,
        companyId: chosen?.companyId ?? null,
        companyName: chosen?.companyName ?? null,
      };
    });

    return {
      periodId,
      periodEnded,
      notAppliedWaitingCount,
      fallbackCompanyId: [...fallbackIds][0] ?? null,
      suggestions,
    };
  }

  public async bulkAllocate(payload: BulkAllocatePayload): Promise<BulkAllocateResult> {
    return this.runInTransaction(() => {
      const now = this.getNow();
      const placements: PlacementItem[] = [];
      const failures: BulkAllocateResult['failures'] = [];
      for (const item of payload.items) {
        try {
          placements.push(
            this.allocateOneInTransaction(
              { periodId: payload.periodId, studentId: item.studentId, positionId: item.positionId, allowCrossMajor: true },
              now,
            ),
          );
        } catch (err) {
          failures.push({
            studentId: item.studentId,
            message: err instanceof Error ? err.message : 'Không thể phân bổ',
          });
        }
      }
      return { placements, failures };
    });
  }

  // ==========================================================================
  // Admin broadcast notifications
  // ==========================================================================

  public async broadcastNotification(
    payload: BroadcastNotificationPayload,
  ): Promise<BroadcastNotificationResult> {
    return this.runInTransaction(() => {
      const nowIso = toIsoPlus7(this.getNow());
      const period = this.requirePeriod(payload.periodId);
      const title = payload.title.trim();
      const message = payload.message.trim();

      if (payload.audience === 'ALL_COMPANIES') {
        for (const company of this.dataset.companies) {
          this.addNotification('COMPANY', company.id, 'SYSTEM', period.id, title, message, nowIso);
        }
        return { recipientCount: this.dataset.companies.length, sentAt: nowIso };
      }

      let recipients: StudentProfile[];
      if (payload.audience === 'SELECTED_STUDENTS') {
        const wanted = new Set(payload.studentIds ?? []);
        recipients = this.dataset.students.filter((s) => wanted.has(s.id));
        if (recipients.length !== wanted.size) {
          throw new AppError(404, 'NOT_FOUND', 'Một số sinh viên được chọn không tồn tại');
        }
      } else if (payload.audience === 'ALL_STUDENTS') {
        recipients = this.dataset.students;
      } else {
        recipients = this.dataset.students.filter(
          (s) => this.computeStudentPeriodStatus(s.id, period.id) === payload.audience,
        );
      }
      for (const student of recipients) {
        this.addNotification('STUDENT', student.id, 'SYSTEM', period.id, title, message, nowIso);
      }
      return { recipientCount: recipients.length, sentAt: nowIso };
    });
  }

  // ==========================================================================
  // Import eligible students with a default academic CV (flow "chưa điền form")
  // ==========================================================================

  public async importStudents(payload: ImportStudentsPayload): Promise<ImportStudentsResult> {
    return this.runInTransaction(() => {
      const existingCodes = new Set(this.dataset.students.map((s) => s.studentCode.toUpperCase()));
      const existingEmails = new Set(this.dataset.students.map((s) => s.email.toLowerCase()));
      const seenCodes = new Set<string>();
      const seenEmails = new Set<string>();
      const toCreate: StudentProfile[] = [];

      const rows = payload.rows.map((raw, index) => {
        const code = raw.studentCode.trim().toUpperCase();
        const fullName = raw.fullName.trim().replace(/\s+/g, ' ');
        const major = raw.major.trim().toUpperCase();
        const email = raw.email.trim().toLowerCase();
        const phone = raw.phone.replace(/[\s.-]/g, '');
        const gpaText = raw.gpa.trim().replace(',', '.');
        const gpa = Number(gpaText);
        const base = { rowNumber: index + 1, studentCode: code, fullName };

        const problems: string[] = [];
        if (!/^[A-Z]{2}\d{6}$/.test(code)) problems.push('MSSV không đúng dạng (VD: SE170001)');
        if (fullName.length < 3) problems.push('Thiếu họ tên');
        if (!MajorCodeSchema.safeParse(major).success) problems.push('Ngành phải là KTPM, ATTT hoặc AI');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push('Email không hợp lệ');
        if (!/^\+?\d{8,15}$/.test(phone)) problems.push('SĐT phải có 8–15 chữ số');
        // GPA is optional; when given it must be on the 4-point scale.
        if (gpaText !== '' && (!Number.isFinite(gpa) || gpa < 0 || gpa > 4)) problems.push('GPA phải từ 0 đến 4');
        if (code && seenCodes.has(code)) problems.push('Trùng MSSV trong file');
        if (email && seenEmails.has(email)) problems.push('Trùng email trong file');
        seenCodes.add(code);
        seenEmails.add(email);

        if (problems.length > 0) {
          return { ...base, status: 'ERROR' as const, message: problems.join('; ') };
        }
        if (existingCodes.has(code) || existingEmails.has(email)) {
          return { ...base, status: 'EXISTING' as const, message: 'Đã có trong hệ thống, bỏ qua' };
        }
        toCreate.push({
          id: `SV_${code}`,
          studentCode: code,
          fullName,
          major: major as StudentProfile['major'],
          email,
          phone,
          ...(gpaText !== '' ? { gpa: Math.round(gpa * 100) / 100 } : {}),
          cvFileName: `CV_HocVu_${code}.pdf`,
          cvFileUrl: `/assets/cv/academic/CV_HocVu_${code}.pdf`,
          cvSizeBytes: 180_000,
          skills: [],
        });
        return { ...base, status: 'VALID' as const };
      });

      if (!payload.dryRun) this.dataset.students.push(...toCreate);

      return {
        dryRun: payload.dryRun,
        validCount: rows.filter((r) => r.status === 'VALID').length,
        existingCount: rows.filter((r) => r.status === 'EXISTING').length,
        errorCount: rows.filter((r) => r.status === 'ERROR').length,
        createdCount: payload.dryRun ? 0 : toCreate.length,
        rows,
      };
    });
  }

  public getAdminOverview(periodId: string): AdminOverviewSummary {
    const period = this.requirePeriod(periodId);
    const counts = {
      NOT_APPLIED: 0,
      IN_PROGRESS: 0,
      PLACED: 0,
      AWAITING_SCHOOL: 0,
    };

    const students: StudentStatusSummary[] = this.dataset.students.map((student) => {
      const periodStatus = this.computeStudentPeriodStatus(student.id, periodId);
      counts[periodStatus] += 1;
      const activePlacement =
        this.dataset.placements.find(
          (p) => p.periodId === periodId && p.studentId === student.id && p.status === 'ACTIVE',
        ) ?? null;

      return {
        student: structuredClone(student),
        periodStatus,
        activePlacement: activePlacement ? structuredClone(activePlacement) : null,
      };
    });

    const availablePositions = this.dataset.positions.filter(
      (p) =>
        p.periodId === periodId &&
        (p.status === 'OPEN' || p.status === 'EXPIRED' || p.status === 'CLOSED') &&
        p.quota !== undefined &&
        p.activePlacementsCount < p.quota,
    );

    return {
      period: structuredClone(period),
      totalStudents: students.length,
      counts,
      students,
      availablePositions: structuredClone(availablePositions),
    };
  }

  public async allocateStudentAtomic(payload: AllocateStudentPayload): Promise<PlacementItem> {
    return this.runInTransaction(() => this.allocateOneInTransaction(payload, this.getNow()));
  }

  /**
   * Validates then mutates; every check runs before the first write, so a thrown error leaves
   * the dataset untouched (bulk allocation relies on this to skip a failing row).
   */
  private allocateOneInTransaction(payload: AllocateStudentPayload, now: Date): PlacementItem {
    {
      const nowMs = now.getTime();
      const nowIso = toIsoPlus7(now);

      const period = this.requirePeriod(payload.periodId);
      const student = this.dataset.students.find((s) => s.id === payload.studentId);
      if (!student) throw new AppError(404, 'NOT_FOUND', `Student ${payload.studentId} not found`);

      const pos = this.requirePosition(payload.positionId);
      if (pos.periodId !== payload.periodId) {
        throw new AppError(400, 'BAD_REQUEST', 'Position does not belong to target period');
      }

      const periodStatus = this.computeStudentPeriodStatus(student.id, period.id);
      if (periodStatus === 'PLACED') {
        throw new AppError(409, 'ACTIVE_PLACEMENT_EXISTS', 'Student already has an active placement');
      }
      const canAllocateNotApplied =
        periodStatus === 'NOT_APPLIED' && nowMs >= Date.parse(period.endAt);
      if (periodStatus !== 'AWAITING_SCHOOL' && !canAllocateNotApplied) {
        throw new AppError(
          409,
          'CONFLICT_INVALID_TRANSITION',
          `Student in status ${periodStatus} cannot be school-allocated yet`,
        );
      }

      if (pos.status !== 'OPEN' && pos.status !== 'EXPIRED' && pos.status !== 'CLOSED') {
        throw new AppError(
          409,
          'CONFLICT_INVALID_TRANSITION',
          `Position ${pos.id} in status ${pos.status} is not eligible for allocation`,
        );
      }
      if (pos.quota === undefined || pos.activePlacementsCount >= pos.quota) {
        throw new AppError(409, 'CONFLICT_SLOT_FULL', `Position ${pos.id} has no remaining slots`);
      }
      if (!pos.majors?.includes(student.major) && !payload.allowCrossMajor) {
        throw new AppError(
          400,
          'BAD_REQUEST',
          `Student major ${student.major} does not match position majors`,
        );
      }

      const placement: PlacementItem = {
        id: this.nextId('PLC_ADMIN'),
        periodId: period.id,
        studentId: student.id,
        positionId: pos.id,
        companyId: pos.companyId,
        applicationId: null,
        invitationId: null,
        source: 'SCHOOL_ALLOCATION',
        status: 'ACTIVE',
        confirmedAt: nowIso,
        cancelledAt: null,
      };
      this.dataset.placements.push(placement);

      pos.activePlacementsCount += 1;
      pos.updatedAt = nowIso;

      this.addNotification(
        'STUDENT',
        student.id,
        'PLACEMENT',
        placement.id,
        'Nhà trường đã phân bổ vị trí OJT',
        `Bạn đã được phân bổ vào vị trí "${pos.title}" tại ${pos.companyName}.`,
        nowIso,
      );
      this.addNotification(
        'COMPANY',
        pos.companyId,
        'PLACEMENT',
        placement.id,
        'Nhà trường phân bổ sinh viên OJT',
        `Sinh viên ${student.fullName} đã được phân bổ vào vị trí "${pos.title}".`,
        nowIso,
      );

      if (pos.activePlacementsCount >= pos.quota) {
        pos.status = 'FILLED';
        this.handlePositionFilledCascade(pos, now);
      }

      return structuredClone(placement);
    }
  }

  public async cancelPlacementAtomic(
    placementId: string,
    reason: string,
    companyId: string,
  ): Promise<PlacementItem> {
    return this.runInTransaction(() => {
      const now = this.getNow();
      const nowMs = now.getTime();
      const nowIso = toIsoPlus7(now);

      const placement = this.dataset.placements.find((p) => p.id === placementId);
      if (!placement) throw new AppError(404, 'NOT_FOUND', `Placement ${placementId} not found`);

      if (placement.companyId !== companyId) {
        throw new AppError(403, 'FORBIDDEN', 'Cannot cancel another company placement');
      }
      if (placement.source === 'SCHOOL_ALLOCATION') {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Companies cannot cancel SCHOOL_ALLOCATION placements',
        );
      }
      if (placement.status !== 'ACTIVE') {
        throw new AppError(409, 'CONFLICT_INVALID_TRANSITION', 'Placement is already cancelled');
      }

      placement.status = 'CANCELLED';
      placement.cancelledAt = nowIso;
      placement.cancelReason = reason;

      if (placement.applicationId) {
        const app = this.dataset.applications.find((a) => a.id === placement.applicationId);
        if (app) {
          app.status = 'UNSUCCESSFUL';
          app.endedAt = nowIso;
          app.endReason = 'PLACEMENT_CANCELLED';
        }
      }

      const pos = this.requirePosition(placement.positionId);
      pos.activePlacementsCount = Math.max(0, pos.activePlacementsCount - 1);
      recomputePositionStatusOnSlotRelease(pos, nowMs);
      pos.updatedAt = nowIso;

      this.addNotification(
        'STUDENT',
        placement.studentId,
        'PLACEMENT',
        placement.id,
        'Xác nhận vị trí bị hủy',
        `Doanh nghiệp đã hủy xác nhận vị trí "${pos.title}": ${reason}. Trạng thái của bạn chuyển sang Chờ trường xử lý.`,
        nowIso,
      );

      // BR-PLC-004: Do NOT reopen NV2 on placement cancellation.
      return structuredClone(placement);
    });
  }

  /**
   * Executes time-driven transitions and idempotent reminders under the transaction lock.
   */
  public async runTimeLifecycleSweepInternal(now: Date): Promise<TimeLifecycleSweepCounts> {
    return this.runInTransaction(() => {
      const nowMs = now.getTime();
      const nowIso = toIsoPlus7(now);
      const counts: TimeLifecycleSweepCounts = {
        expiredPositions: 0,
        voidedWaitingNv2: 0,
        autoConfirmedInterviews: 0,
        expiredInvitations: 0,
        notificationsCreated: 0,
      };

      const countNotification = (
        recipientRole: UserRole,
        recipientId: string,
        entityType: NotificationEntityType,
        entityId: string,
        title: string,
        message: string,
      ) => {
        this.addNotification(recipientRole, recipientId, entityType, entityId, title, message, nowIso);
        counts.notificationsCreated += 1;
      };

      // 1. Auto-expire OPEN positions when now >= deadlineAt (BR-POS-008)
      for (const pos of this.dataset.positions) {
        if (pos.status === 'OPEN' && pos.deadlineAt && nowMs >= Date.parse(pos.deadlineAt)) {
          pos.status = 'EXPIRED';
          pos.updatedAt = nowIso;
          counts.expiredPositions += 1;
          countNotification(
            'COMPANY',
            pos.companyId,
            'POSITION',
            pos.id,
            'Tin tuyển dụng đã hết hạn',
            `Tin "${pos.title}" đã tự động chuyển sang trạng thái Hết hạn.`,
          );
        }
      }

      // 2. Auto-void WAITING NV2 when target position expired/closed/filled/cancelled (BR-APP-013)
      for (const app of this.dataset.applications) {
        if (app.priority !== 'NV2' || app.status !== 'WAITING') continue;
        const pos = this.dataset.positions.find((p) => p.id === app.positionId);
        if (!pos) continue;

        const isUnavailable =
          pos.status === 'EXPIRED' ||
          pos.status === 'CLOSED' ||
          pos.status === 'FILLED' ||
          pos.status === 'CANCELLED' ||
          (pos.deadlineAt !== undefined && nowMs >= Date.parse(pos.deadlineAt));

        if (!isUnavailable) continue;

        const reason = resolveNv2VoidReason(pos, nowMs);
        app.status = 'VOIDED';
        app.endReason = reason;
        app.endedAt =
          reason === 'NV2_DEADLINE_PASSED' && pos.deadlineAt ? pos.deadlineAt : nowIso;
        counts.voidedWaitingNv2 += 1;
        countNotification(
          'STUDENT',
          app.studentId,
          'APPLICATION',
          app.id,
          'Nguyện vọng 2 đã hết hiệu lực',
          `Đơn NV2 cho vị trí "${pos.title}" đã bị hủy do vị trí không còn nhận đơn.`,
        );
      }

      // 3. Auto-confirm interviews at T - 24h (BR-INT-009)
      for (const interview of this.dataset.interviews) {
        if (
          (interview.status === 'PROPOSED' || interview.status === 'RESCHEDULE_REQUESTED') &&
          nowMs >= Date.parse(interview.startAt) - INTERVIEW_AUTO_CONFIRM_MS
        ) {
          interview.status = 'CONFIRMED';
          interview.updatedAt = nowIso;
          counts.autoConfirmedInterviews += 1;
          countNotification(
            'STUDENT',
            interview.studentId,
            'INTERVIEW',
            interview.id,
            'Ca phỏng vấn đã tự động xác nhận',
            `Ca phỏng vấn lúc ${interview.startAt} đã được tự động xác nhận tại mốc T-24h.`,
          );
          countNotification(
            'COMPANY',
            interview.companyId,
            'INTERVIEW',
            interview.id,
            'Ca phỏng vấn đã tự động xác nhận',
            `Ca phỏng vấn của sinh viên lúc ${interview.startAt} đã tự động xác nhận.`,
          );
        }
      }

      // 4. Auto-expire PENDING invitations when now >= expiresAt and cascade NV2 (BR-INV-007)
      for (const inv of this.dataset.invitations) {
        if (inv.status === 'PENDING' && nowMs >= Date.parse(inv.expiresAt)) {
          inv.status = 'EXPIRED';
          inv.respondedAt = null;
          counts.expiredInvitations += 1;

          const app = this.dataset.applications.find((a) => a.id === inv.applicationId);
          if (app && app.status === 'OFFERED') {
            app.status = 'UNSUCCESSFUL';
            app.endedAt = nowIso;
            app.endReason = 'OFFER_EXPIRED';
          }

          countNotification(
            'STUDENT',
            inv.studentId,
            'INVITATION',
            inv.id,
            'Lời mời OJT đã hết hạn',
            'Lời mời OJT đã hết hạn phản hồi.',
          );
          countNotification(
            'COMPANY',
            inv.companyId,
            'INVITATION',
            inv.id,
            'Lời mời OJT đã hết hạn',
            'Sinh viên không phản hồi trước hạn nên lời mời đã hết hạn.',
          );

          const beforeNotifs = this.dataset.notifications.length;
          this.evaluateNv2Cascade(inv.studentId, inv.periodId, now);
          counts.notificationsCreated += this.dataset.notifications.length - beforeNotifs;
        }
      }

      // 5. Idempotent reminders for CONFIRMED interviews (-24h, -2h) & PENDING invitations (-24h)
      for (const interview of this.dataset.interviews) {
        if (interview.status !== 'CONFIRMED') continue;
        const startMs = Date.parse(interview.startAt);
        if (nowMs >= startMs) continue;

        const key24h = `INT:${interview.id}:24H`;
        if (nowMs >= startMs - 24 * HOUR_MS && !this.reminderSentKeys.has(key24h)) {
          this.reminderSentKeys.add(key24h);
          countNotification(
            'STUDENT',
            interview.studentId,
            'INTERVIEW',
            interview.id,
            'Nhắc lịch phỏng vấn (trước 24 giờ)',
            `Bạn có lịch phỏng vấn vào ${interview.startAt} tại ${interview.locationOrLink}.`,
          );
        }

        const key2h = `INT:${interview.id}:2H`;
        if (nowMs >= startMs - 2 * HOUR_MS && !this.reminderSentKeys.has(key2h)) {
          this.reminderSentKeys.add(key2h);
          countNotification(
            'STUDENT',
            interview.studentId,
            'INTERVIEW',
            interview.id,
            'Nhắc lịch phỏng vấn (trước 2 giờ)',
            `Ca phỏng vấn của bạn sắp diễn ra lúc ${interview.startAt} tại ${interview.locationOrLink}.`,
          );
        }
      }

      for (const inv of this.dataset.invitations) {
        if (inv.status !== 'PENDING') continue;
        const expiresMs = Date.parse(inv.expiresAt);
        const sentMs = Date.parse(inv.sentAt);
        const reminderAtMs = expiresMs - 24 * HOUR_MS;
        const keyInv24h = `INV:${inv.id}:24H`;

        if (
          reminderAtMs > sentMs &&
          nowMs >= reminderAtMs &&
          nowMs < expiresMs &&
          !this.reminderSentKeys.has(keyInv24h)
        ) {
          this.reminderSentKeys.add(keyInv24h);
          countNotification(
            'STUDENT',
            inv.studentId,
            'INVITATION',
            inv.id,
            'Nhắc hạn phản hồi lời mời OJT',
            `Lời mời OJT của bạn sẽ hết hạn sau 24 giờ (${inv.expiresAt}).`,
          );
        }
      }

      return counts;
    });
  }
}

export const ojtStore = new OjtDatabase();

