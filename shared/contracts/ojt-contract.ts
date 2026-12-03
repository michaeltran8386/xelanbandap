import { z } from 'zod';

// ============================================================================
// 1. Core Enums & State Machines (Single Source of Truth)
// ============================================================================

export const UserRoleSchema = z.enum(['STUDENT', 'COMPANY', 'ADMIN']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const MajorCodeSchema = z.enum(['KTPM', 'ATTT', 'AI']);
export type MajorCode = z.infer<typeof MajorCodeSchema>;

export const WorkModeSchema = z.enum(['ONSITE', 'HYBRID', 'REMOTE']);
export type WorkMode = z.infer<typeof WorkModeSchema>;

export const PositionStatusSchema = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'REJECTED',
  'OPEN',
  'EXPIRED',
  'CLOSED',
  'FILLED',
  'CANCELLED',
]);
export type PositionStatus = z.infer<typeof PositionStatusSchema>;

export const ApplicationPrioritySchema = z.enum(['NV1', 'NV2']);
export type ApplicationPriority = z.infer<typeof ApplicationPrioritySchema>;

export const ApplicationStatusSchema = z.enum([
  'WAITING',
  'SUBMITTED',
  'INTERVIEWING',
  'PASSED',
  'OFFERED',
  'ACCEPTED',
  'REJECTED',
  'UNSUCCESSFUL',
  'VOIDED',
]);
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;

export const ApplicationEndReasonSchema = z.enum([
  'POSITION_FILLED',
  'POSITION_CANCELLED',
  'OFFER_DECLINED',
  'OFFER_EXPIRED',
  'OFFER_REVOKED',
  'PLACEMENT_CANCELLED',
  'NV1_ACCEPTED',
  'NV2_DEADLINE_PASSED',
  'NV2_POSITION_CLOSED',
  'NV2_POSITION_FILLED',
  'NV2_POSITION_CANCELLED',
]);
export type ApplicationEndReason = z.infer<typeof ApplicationEndReasonSchema>;

export const InterviewStatusSchema = z.enum([
  'PROPOSED',
  'RESCHEDULE_REQUESTED',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
]);
export type InterviewStatus = z.infer<typeof InterviewStatusSchema>;

export const InterviewResultSchema = z.enum(['PASS', 'FAIL', 'ABSENT']);
export type InterviewResult = z.infer<typeof InterviewResultSchema>;

export const InvitationStatusSchema = z.enum([
  'PENDING',
  'ACCEPTED',
  'DECLINED',
  'EXPIRED',
  'REVOKED',
  'INVALIDATED',
]);
export type InvitationStatus = z.infer<typeof InvitationStatusSchema>;

export const PlacementSourceSchema = z.enum(['INVITATION', 'SCHOOL_ALLOCATION']);
export type PlacementSource = z.infer<typeof PlacementSourceSchema>;

export const PlacementStatusSchema = z.enum(['ACTIVE', 'CANCELLED']);
export type PlacementStatus = z.infer<typeof PlacementStatusSchema>;

export const StudentPeriodStatusSchema = z.enum([
  'NOT_APPLIED',
  'IN_PROGRESS',
  'PLACED',
  'AWAITING_SCHOOL',
]);
export type StudentPeriodStatus = z.infer<typeof StudentPeriodStatusSchema>;

export const NotificationEntityTypeSchema = z.enum([
  'POSITION',
  'APPLICATION',
  'INTERVIEW',
  'INVITATION',
  'PLACEMENT',
  'SYSTEM',
]);
export type NotificationEntityType = z.infer<typeof NotificationEntityTypeSchema>;

// ============================================================================
// 2. Domain Entities & DTOs
// ============================================================================

export const IsoDateTimeSchema = z.string().datetime({ offset: true });
export type IsoDateTime = string;

export const OjtPeriodSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  startAt: IsoDateTimeSchema,
  endAt: IsoDateTimeSchema,
  isActive: z.boolean(),
});
export type OjtPeriod = z.infer<typeof OjtPeriodSchema>;

export const StudentProfileSnapshotSchema = z.strictObject({
  studentId: z.string().min(1),
  studentCode: z.string().min(1),
  fullName: z.string().min(1),
  major: MajorCodeSchema,
  email: z.string().email(),
  phone: z.string().min(8),
  gpa: z.number().min(0).max(4).optional(),
  cvFileName: z.string().min(1),
  cvFileUrl: z.string().min(1),
  cvSizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
  skills: z.array(z.string()),
  capturedAt: IsoDateTimeSchema,
});
export type StudentProfileSnapshot = z.infer<typeof StudentProfileSnapshotSchema>;

export const StudentProfileSchema = z.strictObject({
  id: z.string().min(1),
  studentCode: z.string().min(1),
  fullName: z.string().min(1),
  major: MajorCodeSchema,
  email: z.string().email(),
  phone: z.string().min(8),
  gpa: z.number().min(0).max(4).optional(),
  cvFileName: z.string().min(1),
  cvFileUrl: z.string().min(1),
  cvSizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
  skills: z.array(z.string()),
});
export type StudentProfile = z.infer<typeof StudentProfileSchema>;

export const CompanyProfileSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  shortName: z.string().min(1),
  industry: z.string().min(1),
  address: z.string().min(1),
  contactEmail: z.string().email(),
  // School-run fallback unit (e.g. FPT Academy) that receives students the school allocates last.
  isSchoolFallback: z.boolean().optional(),
});
export type CompanyProfile = z.infer<typeof CompanyProfileSchema>;

const CompletePositionItemSchema = z.strictObject({
  id: z.string().min(1),
  periodId: z.string().min(1),
  companyId: z.string().min(1),
  companyName: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  requirements: z.string().min(1),
  benefits: z.string().min(1),
  majors: z.array(MajorCodeSchema).min(1),
  workMode: WorkModeSchema,
  location: z.string().min(1),
  quota: z.number().int().min(1),
  activePlacementsCount: z.number().int().min(0),
  deadlineAt: IsoDateTimeSchema,
  status: PositionStatusSchema,
  manualClosed: z.boolean(),
  rejectionReason: z.string().optional(),
  cancelReason: z.string().optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export const PositionItemSchema = z.discriminatedUnion('status', [
  CompletePositionItemSchema.partial({
    description: true, requirements: true, benefits: true, majors: true,
    workMode: true, location: true, quota: true, deadlineAt: true,
  }).extend({ status: z.literal('DRAFT') }),
  CompletePositionItemSchema.extend({
    status: PositionStatusSchema.exclude(['DRAFT']),
  }),
]);
export type PositionItem = z.infer<typeof PositionItemSchema>;

export const ApplicationItemSchema = z.strictObject({
  id: z.string().min(1),
  periodId: z.string().min(1),
  studentId: z.string().min(1),
  positionId: z.string().min(1),
  companyId: z.string().min(1),
  priority: ApplicationPrioritySchema,
  status: ApplicationStatusSchema,
  snapshot: StudentProfileSnapshotSchema,
  submittedAt: IsoDateTimeSchema,
  activatedAt: IsoDateTimeSchema.nullable(),
  endedAt: IsoDateTimeSchema.nullable(),
  endReason: ApplicationEndReasonSchema.nullable(),
  companyDecisionReason: z.string().optional(),
  internalNote: z.string().optional(),
});
export type ApplicationItem = z.infer<typeof ApplicationItemSchema>;

export const StudentApplicationItemSchema = ApplicationItemSchema.omit({ internalNote: true });
export type StudentApplicationItem = z.infer<typeof StudentApplicationItemSchema>;

export const CompanyApplicationItemSchema = ApplicationItemSchema.omit({ priority: true });
export type CompanyApplicationItem = z.infer<typeof CompanyApplicationItemSchema>;

export const InterviewItemSchema = z.strictObject({
  id: z.string().min(1),
  applicationId: z.string().min(1),
  periodId: z.string().min(1),
  studentId: z.string().min(1),
  positionId: z.string().min(1),
  companyId: z.string().min(1),
  startAt: IsoDateTimeSchema,
  endAt: IsoDateTimeSchema,
  locationOrLink: z.string().min(1),
  status: InterviewStatusSchema,
  rescheduleReason: z.string().optional(),
  rescheduleCount: z.number().int().min(0).max(1),
  companyResponseNote: z.string().optional(),
  cancelReason: z.string().optional(),
  result: InterviewResultSchema.nullable(),
  evaluatorComment: z.string().optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type InterviewItem = z.infer<typeof InterviewItemSchema>;

export const StudentInterviewItemSchema = InterviewItemSchema.omit({ evaluatorComment: true });
export type StudentInterviewItem = z.infer<typeof StudentInterviewItemSchema>;

export const InvitationItemSchema = z.strictObject({
  id: z.string().min(1),
  applicationId: z.string().min(1),
  periodId: z.string().min(1),
  studentId: z.string().min(1),
  positionId: z.string().min(1),
  companyId: z.string().min(1),
  status: InvitationStatusSchema,
  message: z.string().optional(),
  sentAt: IsoDateTimeSchema,
  expiresAt: IsoDateTimeSchema,
  respondedAt: IsoDateTimeSchema.nullable(),
  declineReason: z.string().optional(),
  revokeReason: z.string().optional(),
});
export type InvitationItem = z.infer<typeof InvitationItemSchema>;

export const PlacementItemSchema = z.strictObject({
  id: z.string().min(1),
  periodId: z.string().min(1),
  studentId: z.string().min(1),
  positionId: z.string().min(1),
  companyId: z.string().min(1),
  applicationId: z.string().nullable(),
  invitationId: z.string().nullable(),
  source: PlacementSourceSchema,
  status: PlacementStatusSchema,
  confirmedAt: IsoDateTimeSchema,
  cancelledAt: IsoDateTimeSchema.nullable(),
  cancelReason: z.string().optional(),
});
export type PlacementItem = z.infer<typeof PlacementItemSchema>;

export const NotificationItemSchema = z.strictObject({
  id: z.string().min(1),
  recipientRole: UserRoleSchema,
  recipientId: z.string().min(1),
  entityType: NotificationEntityTypeSchema,
  entityId: z.string().min(1),
  title: z.string().min(1),
  message: z.string().min(1),
  isRead: z.boolean(),
  createdAt: IsoDateTimeSchema,
});
export type NotificationItem = z.infer<typeof NotificationItemSchema>;

// ============================================================================
// 3. Request Payloads, Filters & Overview DTOs
// ============================================================================

export const PositionFilterStateSchema = z.strictObject({
  periodId: z.string().optional(),
  major: MajorCodeSchema.optional(),
  workMode: WorkModeSchema.optional(),
  minDaysLeft: z.number().int().min(0).optional(),
  keyword: z.string().optional(),
  status: PositionStatusSchema.optional(),
});
export type PositionFilterState = z.infer<typeof PositionFilterStateSchema>;

export const ApplicationFilterStateSchema = z.strictObject({
  periodId: z.string().min(1).optional(),
  positionId: z.string().min(1).optional(),
  studentId: z.string().min(1).optional(),
  companyId: z.string().min(1).optional(),
  status: ApplicationStatusSchema.optional(),
});
export type ApplicationFilterState = z.infer<typeof ApplicationFilterStateSchema>;

const PositionFieldsSchema = z.strictObject({
  periodId: z.string().min(1),
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  requirements: z.string().trim().min(1),
  benefits: z.string().trim().min(1),
  majors: z.array(MajorCodeSchema).min(1),
  workMode: WorkModeSchema,
  location: z.string().trim().min(1),
  quota: z.number().int().min(1),
  deadlineAt: IsoDateTimeSchema,
});

export const CreatePositionPayloadSchema = z.discriminatedUnion('action', [
  PositionFieldsSchema.partial().required({ periodId: true, title: true }).extend({
    action: z.literal('SAVE_DRAFT'),
  }),
  PositionFieldsSchema.extend({ action: z.literal('SUBMIT_APPROVAL') }),
]);
export type CreatePositionPayload = z.infer<typeof CreatePositionPayloadSchema>;

export const UpdatePositionPayloadSchema = z.discriminatedUnion('action', [
  ...CreatePositionPayloadSchema.options,
  PositionFieldsSchema.omit({ periodId: true }).partial().extend({ action: z.literal('EDIT') })
    .refine(payload => Object.keys(payload).length > 1, 'At least one field must be edited'),
  z.strictObject({ action: z.literal('APPROVE') }),
  z.strictObject({ action: z.literal('REJECT'), reason: z.string().trim().min(10) }),
  z.strictObject({ action: z.literal('CLOSE_EARLY') }),
  z.strictObject({ action: z.literal('REOPEN'), deadlineAt: IsoDateTimeSchema, quota: z.number().int().positive().optional() }),
  z.strictObject({ action: z.literal('EXTEND'), deadlineAt: IsoDateTimeSchema, quota: z.number().int().positive().optional() }),
  z.strictObject({ action: z.literal('CANCEL'), reason: z.string().trim().min(1) }),
]);
export type UpdatePositionPayload = z.infer<typeof UpdatePositionPayloadSchema>;

export const CreateOrUpdatePositionPayloadSchema = UpdatePositionPayloadSchema;
export type CreateOrUpdatePositionPayload = z.infer<
  typeof CreateOrUpdatePositionPayloadSchema
>;

export const SubmitApplicationsPayloadSchema = z.strictObject({
  periodId: z.string().min(1),
  studentId: z.string().min(1),
  nv1PositionId: z.string().min(1),
  nv2PositionId: z.string().min(1).optional(),
  idempotencyKey: z.string().min(1).optional(),
}).refine(payload => payload.nv1PositionId !== payload.nv2PositionId, {
  path: ['nv2PositionId'], message: 'NV1 and NV2 must be different positions',
});
export type SubmitApplicationsPayload = z.infer<typeof SubmitApplicationsPayloadSchema>;

export const DecideApplicationPayloadSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('REJECT'), reason: z.string().optional(), internalNotes: z.string().optional(),
  }),
  z.strictObject({ action: z.literal('ADD_NOTE'), internalNotes: z.string().trim().min(1) }),
]);
export type DecideApplicationPayload = z.infer<typeof DecideApplicationPayloadSchema>;

const ApplicationIdsSchema = z.array(z.string().min(1)).min(1)
  .refine(ids => new Set(ids).size === ids.length, 'Application IDs must be unique');

export const ProposeInterviewsPayloadSchema = z.strictObject({
  applicationIds: ApplicationIdsSchema,
  startAt: IsoDateTimeSchema,
  endAt: IsoDateTimeSchema,
  locationOrLink: z.string().min(3),
}).refine(slot => Date.parse(slot.endAt) > Date.parse(slot.startAt), {
  path: ['endAt'], message: 'Interview end must follow its start',
});
export type ProposeInterviewsPayload = z.infer<typeof ProposeInterviewsPayloadSchema>;

export const UpdateInterviewPayloadSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('CONFIRM'),
  }),
  z.strictObject({
    action: z.literal('REQUEST_RESCHEDULE'),
    reason: z.string().trim().min(10),
  }),
  z.discriminatedUnion('resolution', [
    z.strictObject({
      action: z.literal('COMPANY_RESCHEDULE'), resolution: z.literal('KEEP'),
      companyResponseNote: z.string().optional(),
    }),
    z.strictObject({
      action: z.literal('COMPANY_RESCHEDULE'), resolution: z.literal('REPLACE'),
      newStartAt: IsoDateTimeSchema, newEndAt: IsoDateTimeSchema,
      newLocationOrLink: z.string().min(3), reason: z.string().trim().min(1),
    }).refine(slot => Date.parse(slot.newEndAt) > Date.parse(slot.newStartAt), {
      path: ['newEndAt'], message: 'Interview end must follow its start',
    }),
  ]),
  z.strictObject({
    action: z.literal('RECORD_RESULT'),
    result: InterviewResultSchema,
    evaluatorComment: z.string().optional(),
  }),
]);
export type UpdateInterviewPayload = z.infer<typeof UpdateInterviewPayloadSchema>;

export const SendInvitationsPayloadSchema = z.strictObject({
  applicationIds: ApplicationIdsSchema,
  expiresAt: IsoDateTimeSchema,
  message: z.string().optional(),
});
export type SendInvitationsPayload = z.infer<typeof SendInvitationsPayloadSchema>;

export const RespondInvitationPayloadSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('ACCEPT'),
  }),
  z.strictObject({
    action: z.literal('DECLINE'),
    reason: z.string().optional(),
  }),
  z.strictObject({
    action: z.literal('REVOKE'),
    reason: z.string().trim().min(1),
  }),
  z.strictObject({
    action: z.literal('EXTEND'),
    newExpiresAt: IsoDateTimeSchema,
  }),
]);
export type RespondInvitationPayload = z.infer<typeof RespondInvitationPayloadSchema>;

export const AllocateStudentPayloadSchema = z.strictObject({
  periodId: z.string().min(1),
  studentId: z.string().min(1),
  positionId: z.string().min(1),
  // Flowchart fallback: when no same-major slot is left, the school may place a student cross-major.
  allowCrossMajor: z.boolean().optional(),
});
export type AllocateStudentPayload = z.infer<typeof AllocateStudentPayloadSchema>;

// ---- Period management (school sets the OJT window) ----------------------
export const CreatePeriodPayloadSchema = z.strictObject({
  name: z.string().trim().min(3).max(120),
  startAt: IsoDateTimeSchema,
  endAt: IsoDateTimeSchema,
  activate: z.boolean().optional(),
}).refine(p => Date.parse(p.endAt) > Date.parse(p.startAt), {
  path: ['endAt'], message: 'Thời điểm kết thúc phải sau thời điểm bắt đầu',
});
export type CreatePeriodPayload = z.infer<typeof CreatePeriodPayloadSchema>;

export const UpdatePeriodPayloadSchema = z.strictObject({
  name: z.string().trim().min(3).max(120).optional(),
  startAt: IsoDateTimeSchema.optional(),
  endAt: IsoDateTimeSchema.optional(),
  isActive: z.boolean().optional(),
});
export type UpdatePeriodPayload = z.infer<typeof UpdatePeriodPayloadSchema>;

// ---- Automatic allocation (Chốt & tự động phân bổ) ------------------------
export const AllocationMatchTierSchema = z.enum([
  'SAME_MAJOR',
  'CROSS_MAJOR',
  'SCHOOL_FALLBACK',
  'NONE',
]);
export type AllocationMatchTier = z.infer<typeof AllocationMatchTierSchema>;

export const AllocationSuggestionSchema = z.strictObject({
  studentId: z.string().min(1),
  studentCode: z.string().min(1),
  fullName: z.string().min(1),
  major: MajorCodeSchema,
  gpa: z.number().min(0).max(4).optional(),
  periodStatus: StudentPeriodStatusSchema,
  tier: AllocationMatchTierSchema,
  positionId: z.string().min(1).nullable(),
  positionTitle: z.string().min(1).nullable(),
  companyId: z.string().min(1).nullable(),
  companyName: z.string().min(1).nullable(),
});
export type AllocationSuggestion = z.infer<typeof AllocationSuggestionSchema>;

export const AllocationPreviewSchema = z.strictObject({
  periodId: z.string().min(1),
  periodEnded: z.boolean(),
  // NOT_APPLIED students only become allocatable once the period window has ended (BR-PLC-008).
  notAppliedWaitingCount: z.number().int().min(0),
  fallbackCompanyId: z.string().min(1).nullable(),
  suggestions: z.array(AllocationSuggestionSchema),
});
export type AllocationPreview = z.infer<typeof AllocationPreviewSchema>;

export const BulkAllocatePayloadSchema = z.strictObject({
  periodId: z.string().min(1),
  items: z.array(z.strictObject({
    studentId: z.string().min(1),
    positionId: z.string().min(1),
  })).min(1).max(1000),
});
export type BulkAllocatePayload = z.infer<typeof BulkAllocatePayloadSchema>;

export const BulkAllocateResultSchema = z.strictObject({
  placements: z.array(PlacementItemSchema),
  failures: z.array(z.strictObject({
    studentId: z.string().min(1),
    message: z.string().min(1),
  })),
});
export type BulkAllocateResult = z.infer<typeof BulkAllocateResultSchema>;

// ---- Admin broadcast notifications ----------------------------------------
// ---- Student self-service profile ----------------------------------------
export const PhoneSchema = z
  .string()
  .trim()
  .transform(v => v.replace(/[\s.-]/g, ''))
  .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Số điện thoại cần 8–15 chữ số'));

export const UpdateStudentProfilePayloadSchema = z.strictObject({
  phone: PhoneSchema.optional(),
  skills: z
    .array(z.string().trim().min(1, 'Kỹ năng không được để trống').max(40, 'Mỗi kỹ năng tối đa 40 ký tự'))
    .max(20, 'Tối đa 20 kỹ năng')
    .optional(),
  // null clears the GPA: it is optional for students.
  gpa: z.number().min(0, 'GPA từ 0 đến 4').max(4, 'GPA từ 0 đến 4').nullable().optional(),
});
export type UpdateStudentProfilePayload = z.infer<typeof UpdateStudentProfilePayloadSchema>;

export const BroadcastAudienceSchema = z.enum([
  'ALL_STUDENTS',
  'NOT_APPLIED',
  'IN_PROGRESS',
  'AWAITING_SCHOOL',
  'PLACED',
  'SELECTED_STUDENTS',
  'ALL_COMPANIES',
]);
export type BroadcastAudience = z.infer<typeof BroadcastAudienceSchema>;

export const BroadcastNotificationPayloadSchema = z.strictObject({
  periodId: z.string().min(1),
  audience: BroadcastAudienceSchema,
  studentIds: z.array(z.string().min(1)).optional(),
  title: z.string().trim().min(5).max(120),
  message: z.string().trim().min(10).max(1000),
}).refine(p => p.audience !== 'SELECTED_STUDENTS' || (p.studentIds?.length ?? 0) > 0, {
  path: ['studentIds'], message: 'Chọn ít nhất một sinh viên',
});
export type BroadcastNotificationPayload = z.infer<typeof BroadcastNotificationPayloadSchema>;

export const BroadcastNotificationResultSchema = z.strictObject({
  recipientCount: z.number().int().min(0),
  sentAt: IsoDateTimeSchema,
});
export type BroadcastNotificationResult = z.infer<typeof BroadcastNotificationResultSchema>;

// ---- Import eligible students (with default academic CV) ------------------
export const ImportStudentRawRowSchema = z.strictObject({
  studentCode: z.string(),
  fullName: z.string(),
  major: z.string(),
  email: z.string(),
  phone: z.string(),
  gpa: z.string(),
});
export type ImportStudentRawRow = z.infer<typeof ImportStudentRawRowSchema>;

export const ImportStudentsPayloadSchema = z.strictObject({
  rows: z.array(ImportStudentRawRowSchema).min(1).max(2000),
  dryRun: z.boolean(),
});
export type ImportStudentsPayload = z.infer<typeof ImportStudentsPayloadSchema>;

export const ImportRowStatusSchema = z.enum(['VALID', 'EXISTING', 'ERROR']);
export type ImportRowStatus = z.infer<typeof ImportRowStatusSchema>;

export const ImportStudentsResultSchema = z.strictObject({
  dryRun: z.boolean(),
  validCount: z.number().int().min(0),
  existingCount: z.number().int().min(0),
  errorCount: z.number().int().min(0),
  createdCount: z.number().int().min(0),
  rows: z.array(z.strictObject({
    rowNumber: z.number().int().min(1),
    studentCode: z.string(),
    fullName: z.string(),
    status: ImportRowStatusSchema,
    message: z.string().optional(),
  })),
});
export type ImportStudentsResult = z.infer<typeof ImportStudentsResultSchema>;

export const CancelPlacementPayloadSchema = z.strictObject({
  reason: z.string().trim().min(1),
});
export type CancelPlacementPayload = z.infer<typeof CancelPlacementPayloadSchema>;

export const StudentStatusSummarySchema = z.strictObject({
  student: StudentProfileSchema,
  periodStatus: StudentPeriodStatusSchema,
  activePlacement: PlacementItemSchema.nullable(),
});
export type StudentStatusSummary = z.infer<typeof StudentStatusSummarySchema>;

export const AdminOverviewSummarySchema = z.strictObject({
  period: OjtPeriodSchema,
  totalStudents: z.number().int().min(0),
  counts: z.strictObject({
    NOT_APPLIED: z.number().int().min(0),
    IN_PROGRESS: z.number().int().min(0),
    PLACED: z.number().int().min(0),
    AWAITING_SCHOOL: z.number().int().min(0),
  }),
  students: z.array(StudentStatusSummarySchema),
  availablePositions: z.array(PositionItemSchema),
}).refine(summary =>
  summary.students.length === summary.totalStudents &&
  new Set(summary.students.map(row => row.student.id)).size === summary.totalStudents &&
  Object.entries(summary.counts).every(([status, count]) =>
    count === summary.students.filter(row => row.periodStatus === status).length),
  'Student status counts must partition totalStudents',
);
export type AdminOverviewSummary = z.infer<typeof AdminOverviewSummarySchema>;

// Student and company views are separate to keep private notes out of student responses.
export const StudentApplicationListDataSchema = z.strictObject({
  applications: z.array(StudentApplicationItemSchema),
  interviews: z.array(StudentInterviewItemSchema),
  invitations: z.array(InvitationItemSchema),
  placements: z.array(PlacementItemSchema),
});
export type StudentApplicationListData = z.infer<typeof StudentApplicationListDataSchema>;

export const CompanyApplicationListDataSchema = z.strictObject({
  applications: z.array(CompanyApplicationItemSchema),
  interviews: z.array(InterviewItemSchema),
  invitations: z.array(InvitationItemSchema),
  placements: z.array(PlacementItemSchema),
});
export type CompanyApplicationListData = z.infer<typeof CompanyApplicationListDataSchema>;

export const AdminApplicationListDataSchema = CompanyApplicationListDataSchema.extend({
  applications: z.array(ApplicationItemSchema),
});
export type AdminApplicationListData = z.infer<typeof AdminApplicationListDataSchema>;

export const HealthDataSchema = z.strictObject({
  status: z.literal('ok'),
  activePeriodId: z.string().min(1).nullable(),
});
export type HealthData = z.infer<typeof HealthDataSchema>;

export const UpdateInterviewDataSchema = z.strictObject({
  interview: z.union([InterviewItemSchema, StudentInterviewItemSchema]),
  replacementInterview: z.union([InterviewItemSchema, StudentInterviewItemSchema]).nullable(),
});
export type UpdateInterviewData = z.infer<typeof UpdateInterviewDataSchema>;

export const SendInvitationsDataSchema = z.strictObject({
  invitations: z.array(InvitationItemSchema),
  overCapacityWarning: z.array(z.strictObject({
    positionId: z.string().min(1),
    pendingInvitations: z.number().int().nonnegative(),
    remainingSlots: z.number().int().nonnegative(),
  })),
});
export type SendInvitationsData = z.infer<typeof SendInvitationsDataSchema>;

export const RespondInvitationDataSchema = z.strictObject({
  invitation: InvitationItemSchema,
  placement: PlacementItemSchema.nullable(),
});
export type RespondInvitationData = z.infer<typeof RespondInvitationDataSchema>;

// ============================================================================
// 4. REST API Envelopes & Error Codes
// ============================================================================

export const ApiErrorCodeSchema = z.enum([
  'BAD_REQUEST',
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'UNAUTHORIZED_ROLE',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT_DUPLICATE_SUBMISSION',
  'CONFLICT_INTERVIEW_OVERLAP',
  'CONFLICT_SLOT_FULL',
  'ACTIVE_PLACEMENT_EXISTS',
  'CONFLICT_INVALID_TRANSITION',
  'DEADLINE_PASSED',
  'CONFLICT_PERIOD_OVERLAP',
  'TOO_MANY_REQUESTS',
  'INTERNAL_ERROR',
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  serverTime: IsoDateTime;
}

export function createApiSuccessSchema<T extends z.ZodType>(
  dataSchema: T,
): z.ZodObject<{
  success: z.ZodLiteral<true>;
  data: T;
  serverTime: typeof IsoDateTimeSchema;
}> {
  return z.strictObject({
    success: z.literal(true),
    data: dataSchema,
    serverTime: IsoDateTimeSchema,
  });
}

export const ApiErrorDetailSchema = z.strictObject({
  code: ApiErrorCodeSchema,
  message: z.string().min(1),
  details: z.record(z.string(), z.unknown()).optional(),
});
export type ApiErrorDetail = z.infer<typeof ApiErrorDetailSchema>;

export const ApiErrorResponseSchema = z.strictObject({
  success: z.literal(false),
  error: ApiErrorDetailSchema,
  serverTime: IsoDateTimeSchema,
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

// ============================================================================
// 5. Seed Dataset Contract
// ============================================================================

export const OjtSeedDatasetSchema = z.strictObject({
  periods: z.array(OjtPeriodSchema).min(2),
  students: z.array(StudentProfileSchema).min(6),
  companies: z.array(CompanyProfileSchema).min(3),
  positions: z.array(PositionItemSchema).min(6),
  applications: z.array(ApplicationItemSchema),
  interviews: z.array(InterviewItemSchema),
  invitations: z.array(InvitationItemSchema),
  placements: z.array(PlacementItemSchema),
  notifications: z.array(NotificationItemSchema),
});
export type OjtSeedDataset = z.infer<typeof OjtSeedDatasetSchema>;

/**
 * A stored dataset: same shape as the demo seed but without its minimum sizes, so a school can
 * start from an empty system (no period, position or application yet).
 */
export const OjtDatasetSchema = z.strictObject({
  periods: z.array(OjtPeriodSchema),
  students: z.array(StudentProfileSchema),
  companies: z.array(CompanyProfileSchema),
  positions: z.array(PositionItemSchema),
  applications: z.array(ApplicationItemSchema),
  interviews: z.array(InterviewItemSchema),
  invitations: z.array(InvitationItemSchema),
  placements: z.array(PlacementItemSchema),
  notifications: z.array(NotificationItemSchema),
});

// ============================================================================
// 6. Authentication Contracts
// ============================================================================

export const LoginPayloadSchema = z.strictObject({
  email: z.string().trim().min(1, 'Vui lòng nhập email').email('Email không đúng định dạng'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});
export type LoginPayload = z.infer<typeof LoginPayloadSchema>;

export const AuthUserSchema = z.strictObject({
  userId: z.string().min(1),
  role: UserRoleSchema,
  displayName: z.string().min(1),
  email: z.string().email(),
  subtitle: z.string().optional(),
  major: MajorCodeSchema.optional(),
  studentProfile: StudentProfileSchema.optional(),
  // Set for accounts using a temporary password: every other API call is refused until changed.
  mustChangePassword: z.boolean().optional(),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

// ---- Accounts & passwords -------------------------------------------------
export const PasswordSchema = z
  .string()
  .min(8, 'Mật khẩu cần ít nhất 8 ký tự')
  .max(128, 'Mật khẩu tối đa 128 ký tự')
  .refine(v => /[A-Za-z]/.test(v) && /\d/.test(v), 'Mật khẩu cần có cả chữ và số');

export const ChangePasswordPayloadSchema = z.strictObject({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
  newPassword: PasswordSchema,
}).refine(p => p.currentPassword !== p.newPassword, {
  path: ['newPassword'], message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
});
export type ChangePasswordPayload = z.infer<typeof ChangePasswordPayloadSchema>;

export const AccountSummarySchema = z.strictObject({
  id: z.string().min(1),
  userId: z.string().min(1),
  role: UserRoleSchema,
  email: z.string().email(),
  displayName: z.string().min(1),
  subtitle: z.string().optional(),
  hasPassword: z.boolean(),
  isLocked: z.boolean(),
  mustChangePassword: z.boolean(),
  createdAt: IsoDateTimeSchema,
  lastLoginAt: IsoDateTimeSchema.nullable(),
});
export type AccountSummary = z.infer<typeof AccountSummarySchema>;

export const CreateAccountPayloadSchema = z.strictObject({
  role: UserRoleSchema,
  email: z.string().trim().email('Email không đúng định dạng'),
  displayName: z.string().trim().min(2).max(120),
  // COMPANY: the company id; STUDENT: the student id. Ignored for ADMIN.
  linkedId: z.string().trim().min(1).optional(),
}).refine(p => p.role === 'ADMIN' || Boolean(p.linkedId), {
  path: ['linkedId'], message: 'Chọn doanh nghiệp hoặc sinh viên gắn với tài khoản',
});
export type CreateAccountPayload = z.infer<typeof CreateAccountPayloadSchema>;

export const UpdateAccountPayloadSchema = z.strictObject({
  isLocked: z.boolean().optional(),
  displayName: z.string().trim().min(2).max(120).optional(),
});
export type UpdateAccountPayload = z.infer<typeof UpdateAccountPayloadSchema>;

/** Returned once when an account is created or its password reset; never stored in plain text. */
export const AccountCredentialResultSchema = z.strictObject({
  account: AccountSummarySchema,
  temporaryPassword: z.string().min(8),
});
export type AccountCredentialResult = z.infer<typeof AccountCredentialResultSchema>;

export const LoginResponseDataSchema = z.strictObject({
  token: z.string().min(1),
  user: AuthUserSchema,
});
export type LoginResponseData = z.infer<typeof LoginResponseDataSchema>;

export const GoogleLoginPayloadSchema = z
  .strictObject({
    idToken: z.string().min(1).optional(),
    accessToken: z.string().min(1).optional(),
  })
  .refine(
    (data) => Boolean(data.idToken || data.accessToken),
    'Thiếu mã xác thực Google (idToken hoặc accessToken)',
  );
export type GoogleLoginPayload = z.infer<typeof GoogleLoginPayloadSchema>;

export const GoogleCompleteOnboardingPayloadSchema = z.strictObject({
  pendingToken: z.string().min(1),
  studentCode: z
    .string()
    .trim()
    .min(4, 'Mã số sinh viên cần tối thiểu 4 ký tự')
    .max(20, 'Mã số sinh viên tối đa 20 ký tự')
    .regex(/^[A-Za-z0-9_-]+$/, 'Mã số sinh viên chỉ gồm chữ cái và chữ số'),
  major: MajorCodeSchema.optional(),
});
export type GoogleCompleteOnboardingPayload = z.infer<
  typeof GoogleCompleteOnboardingPayloadSchema
>;

export const GooglePendingProfileSchema = z.strictObject({
  email: z.string().email(),
  fullName: z.string().min(1),
});
export type GooglePendingProfile = z.infer<typeof GooglePendingProfileSchema>;

export const GoogleLoginResponseDataSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('AUTHENTICATED'),
    token: z.string().min(1),
    user: AuthUserSchema,
  }),
  z.strictObject({
    status: z.literal('NEEDS_STUDENT_CODE'),
    pendingToken: z.string().min(1),
    googleProfile: GooglePendingProfileSchema,
  }),
]);
export type GoogleLoginResponseData = z.infer<typeof GoogleLoginResponseDataSchema>;

export const AuthSessionDataSchema = z.strictObject({
  user: AuthUserSchema,
});
export type AuthSessionData = z.infer<typeof AuthSessionDataSchema>;

export const LogoutResponseDataSchema = z.strictObject({
  loggedOut: z.literal(true),
});
export type LogoutResponseData = z.infer<typeof LogoutResponseDataSchema>;
