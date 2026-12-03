import { z } from 'zod';
import {
  AdminApplicationListDataSchema,
  AdminOverviewSummarySchema,
  AccountCredentialResultSchema,
  AccountSummarySchema,
  ChangePasswordPayloadSchema,
  CompanyProfileSchema,
  StudentProfileSchema,
  UpdateStudentProfilePayloadSchema,
  type UpdateStudentProfilePayload,
  type CompanyProfile,
  type AccountCredentialResult,
  type AccountSummary,
  type ChangePasswordPayload,
  type CreateAccountPayload,
  type UpdateAccountPayload,
  AllocationPreviewSchema,
  BroadcastNotificationResultSchema,
  BulkAllocateResultSchema,
  ImportStudentsResultSchema,
  type AllocationMatchTier,
  type AllocationPreview,
  type AllocationSuggestion,
  type BroadcastNotificationPayload,
  type BroadcastNotificationResult,
  type BulkAllocatePayload,
  type BulkAllocateResult,
  type CreatePeriodPayload,
  type ImportStudentsPayload,
  type ImportStudentsResult,
  type UpdatePeriodPayload,
  type StudentProfile,
  ApiErrorResponseSchema,
  ApplicationItemSchema,
  AuthSessionDataSchema,
  CompanyApplicationItemSchema,
  CompanyApplicationListDataSchema,
  createApiSuccessSchema,
  GoogleCompleteOnboardingPayloadSchema,
  GoogleLoginPayloadSchema,
  GoogleLoginResponseDataSchema,
  InterviewItemSchema,
  LoginPayloadSchema,
  LoginResponseDataSchema,
  LogoutResponseDataSchema,
  NotificationItemSchema,
  OjtPeriodSchema,
  PlacementItemSchema,
  PositionItemSchema,
  RespondInvitationDataSchema,
  SendInvitationsDataSchema,
  StudentApplicationListDataSchema,
  UpdateInterviewDataSchema,
  type AdminApplicationListData,
  type AdminOverviewSummary,
  type AuthSessionData,
  type AuthUser,
  type CompanyApplicationItem,
  type CompanyApplicationListData,
  type RespondInvitationData,
  type SendInvitationsData,
  type StudentApplicationListData,
  type UpdateInterviewData,
  type AllocateStudentPayload,
  type ApiErrorCode,
  type ApiErrorResponse,
  type ApiSuccessResponse,
  type ApplicationItem,
  type CancelPlacementPayload,
  type CreateOrUpdatePositionPayload,
  type DecideApplicationPayload,
  type GoogleCompleteOnboardingPayload,
  type GoogleLoginPayload,
  type GoogleLoginResponseData,
  type InterviewItem,
  type InvitationItem,
  type LoginPayload,
  type LoginResponseData,
  type NotificationItem,
  type OjtPeriod,
  type OjtSeedDataset,
  type PlacementItem,
  type PositionFilterState,
  type PositionItem,
  type ProposeInterviewsPayload,
  type RespondInvitationPayload,
  type SendInvitationsPayload,
  type StudentPeriodStatus,
  type StudentStatusSummary,
  type SubmitApplicationsPayload,
  type UpdateInterviewPayload,
  type UserRole,
} from '@shared/contracts/ojt-contract';
import { authenticateSeedAccount, SEED_AUTH_ACCOUNTS } from '@shared/seed/ojt-auth-accounts';
import { createFreshSeedClone } from '@shared/seed/ojt-seed-data';

export interface AuthContext {
  role: UserRole;
  userId: string;
}

export interface ListApplicationsQuery {
  periodId?: string;
  positionId?: string;
  studentId?: string;
}

/**
 * `GET /api/applications` returns the caller's whole progress in one role-scoped payload.
 * STUDENT: no internal notes / evaluator comments; COMPANY: no `priority`, no WAITING NV2; ADMIN: full view.
 */
export type ApplicationListData =
  | StudentApplicationListData
  | CompanyApplicationListData
  | AdminApplicationListData;

const ApplicationListDataSchema: z.ZodType<ApplicationListData> = z.union([
  StudentApplicationListDataSchema,
  CompanyApplicationListDataSchema,
  AdminApplicationListDataSchema,
]);

export class OjtClientError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;
  public readonly serverTime: string;
  public readonly details?: Record<string, unknown>;
  public readonly response: ApiErrorResponse;

  constructor(response: ApiErrorResponse, status = 400) {
    super(response.error.message);
    this.name = 'OjtClientError';
    this.status = status;
    this.code = response.error.code;
    this.serverTime = response.serverTime;
    this.details = response.error.details;
    this.response = response;
  }
}

export interface OjtApiClientOptions {
  baseUrl?: string;
  preferMock?: boolean;
  initialAuth?: AuthContext;
}

const DEFAULT_AUTH: AuthContext = {
  role: 'STUDENT',
  userId: 'SV_SE170001',
};

const AUTH_STORAGE_KEY = 'ojt_auth_session_v1';

function readStoredSession(): LoginResponseData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = LoginResponseDataSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function writeStoredSession(session: LoginResponseData | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

function nowIsoPlus7(): string {
  return new Date().toISOString().replace('Z', '+07:00');
}

function makeErrorResponse(
  code: ApiErrorCode,
  message: string,
  details?: Record<string, unknown>,
): ApiErrorResponse {
  return {
    success: false,
    error: { code, message, details },
    serverTime: nowIsoPlus7(),
  };
}

export class OjtApiClient {
  private readonly baseUrl: string;
  private readonly preferMock: boolean;
  private auth: AuthContext;
  private session: LoginResponseData | null;
  private sessionListeners = new Set<(session: LoginResponseData | null) => void>();
  private mockStore: OjtSeedDataset;

  constructor(options: OjtApiClientOptions = {}) {
    this.baseUrl = options.baseUrl ?? '/api';
    this.preferMock = options.preferMock ?? true;
    const stored = options.initialAuth ? null : readStoredSession();
    this.session = stored;
    this.auth = options.initialAuth
      ? { ...options.initialAuth }
      : stored
        ? { role: stored.user.role, userId: stored.user.userId }
        : { ...DEFAULT_AUTH };
    this.mockStore = createFreshSeedClone();
  }

  public getAuthContext(): AuthContext {
    return { ...this.auth };
  }

  public setAuthContext(next: AuthContext): void {
    this.auth = { ...next };
  }

  public getSession(): LoginResponseData | null {
    return this.session ? structuredClone(this.session) : null;
  }

  public getSessionUser(): AuthUser | null {
    return this.session ? structuredClone(this.session.user) : null;
  }

  public subscribeSession(listener: (session: LoginResponseData | null) => void): () => void {
    this.sessionListeners.add(listener);
    return () => {
      this.sessionListeners.delete(listener);
    };
  }

  private applySession(next: LoginResponseData | null): void {
    this.session = next ? structuredClone(next) : null;
    writeStoredSession(this.session);
    this.auth = next
      ? { role: next.user.role, userId: next.user.userId }
      : { ...DEFAULT_AUTH };
    for (const listener of this.sessionListeners) {
      listener(this.getSession());
    }
  }

  public async login(payload: LoginPayload): Promise<ApiSuccessResponse<LoginResponseData>> {
    const parsed = LoginPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? 'Thông tin đăng nhập không hợp lệ';
      throw new OjtClientError(makeErrorResponse('VALIDATION_ERROR', firstIssue), 400);
    }

    const res = await this.request(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(parsed.data) },
      LoginResponseDataSchema,
      () => {
        const authResult = authenticateSeedAccount(
          parsed.data.email,
          parsed.data.password,
        );
        if (!authResult.ok) {
          if (authResult.reason === 'ACCOUNT_LOCKED') {
            throw new OjtClientError(
              makeErrorResponse('FORBIDDEN', 'Tài khoản đã bị khóa, liên hệ Nhà trường'),
              403,
            );
          }
          throw new OjtClientError(
            makeErrorResponse('UNAUTHORIZED', 'Email hoặc mật khẩu không đúng'),
            401,
          );
        }
        const studentProfile =
          authResult.user.role === 'STUDENT'
            ? this.mockStore.students.find((s) => s.id === authResult.user.userId)
            : undefined;
        return {
          token: `mock-token-${authResult.user.userId}-${Date.now()}`,
          user: studentProfile ? { ...authResult.user, studentProfile } : authResult.user,
        };
      },
      { skipAuthHeaders: true },
    );

    this.applySession(res.data);
    return res;
  }

  public async loginWithGoogle(
    payload: GoogleLoginPayload,
  ): Promise<ApiSuccessResponse<GoogleLoginResponseData>> {
    const parsed = GoogleLoginPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? 'Thông tin Google không hợp lệ';
      throw new OjtClientError(makeErrorResponse('VALIDATION_ERROR', firstIssue), 400);
    }

    const res = await this.request(
      '/auth/google',
      { method: 'POST', body: JSON.stringify(parsed.data) },
      GoogleLoginResponseDataSchema,
      () => {
        throw new OjtClientError(
          makeErrorResponse(
            'BAD_REQUEST',
            'Đăng nhập Google thật yêu cầu kết nối Backend (đặt VITE_USE_MOCK_API=false)',
          ),
          400,
        );
      },
      { skipAuthHeaders: true },
    );

    if (res.data.status === 'AUTHENTICATED') {
      this.applySession({ token: res.data.token, user: res.data.user });
    }
    return res;
  }

  public async completeGoogleOnboarding(
    payload: GoogleCompleteOnboardingPayload,
  ): Promise<ApiSuccessResponse<LoginResponseData>> {
    const parsed = GoogleCompleteOnboardingPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? 'Mã số sinh viên không hợp lệ';
      throw new OjtClientError(makeErrorResponse('VALIDATION_ERROR', firstIssue), 400);
    }

    const res = await this.request(
      '/auth/google/complete',
      { method: 'POST', body: JSON.stringify(parsed.data) },
      LoginResponseDataSchema,
      () => {
        throw new OjtClientError(
          makeErrorResponse(
            'BAD_REQUEST',
            'Đăng nhập Google thật yêu cầu kết nối Backend (đặt VITE_USE_MOCK_API=false)',
          ),
          400,
        );
      },
      { skipAuthHeaders: true },
    );

    this.applySession(res.data);
    return res;
  }

  public async getCurrentSessionUser(): Promise<ApiSuccessResponse<AuthSessionData>> {
    return this.request(
      '/auth/me',
      { method: 'GET' },
      AuthSessionDataSchema,
      () => {
        if (!this.session) {
          throw new OjtClientError(
            makeErrorResponse('UNAUTHORIZED', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn'),
            401,
          );
        }
        return { user: structuredClone(this.session.user) };
      },
    );
  }

  public async logout(): Promise<void> {
    const hasRemoteToken = !this.preferMock && Boolean(this.session?.token);
    if (hasRemoteToken) {
      try {
        await this.request(
          '/auth/logout',
          { method: 'POST' },
          LogoutResponseDataSchema,
          () => ({ loggedOut: true as const }),
        );
      } catch {
        // Ignore server errors on logout so local session is always cleared.
      }
    }
    this.applySession(null);
  }

  public resetMockSeed(): void {
    this.mockStore = createFreshSeedClone();
  }

  public getMockDatasetSnapshot(): OjtSeedDataset {
    return structuredClone(this.mockStore);
  }

  private async request<T>(
    path: string,
    init: RequestInit,
    dataSchema: z.ZodType<T>,
    mockHandler: () => T,
    requestOptions: { skipAuthHeaders?: boolean } = {},
  ): Promise<ApiSuccessResponse<T>> {
    if (this.preferMock) {
      return {
        success: true,
        data: mockHandler(),
        serverTime: nowIsoPlus7(),
      };
    }

    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json');
    if (!requestOptions.skipAuthHeaders) {
      if (this.session?.token) {
        headers.set('Authorization', `Bearer ${this.session.token}`);
      } else {
        headers.set('x-user-role', this.auth.role);
        headers.set('x-user-id', this.auth.userId);
      }
    }

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers,
      });
    } catch {
      // Real-API mode must surface outages instead of silently serving mock data.
      throw new OjtClientError(
        makeErrorResponse('INTERNAL_ERROR', 'Không kết nối được máy chủ OJT'),
        0,
      );
    }

    const json: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 401 && !requestOptions.skipAuthHeaders && this.session) {
        this.applySession(null);
      }
      const parsedError = ApiErrorResponseSchema.safeParse(json);
      if (parsedError.success) {
        throw new OjtClientError(parsedError.data, res.status);
      }
      throw new OjtClientError(
        makeErrorResponse('INTERNAL_ERROR', `HTTP ${res.status}: ${res.statusText}`),
        res.status,
      );
    }

    const envelopeSchema = createApiSuccessSchema(dataSchema);
    const parsedSuccess = envelopeSchema.safeParse(json);
    if (!parsedSuccess.success) {
      throw new OjtClientError(
        makeErrorResponse('VALIDATION_ERROR', 'Phản hồi API không khớp contract schema'),
        500,
      );
    }

    return parsedSuccess.data;
  }

  public async listCompanies(): Promise<ApiSuccessResponse<CompanyProfile[]>> {
    return this.request('/companies', { method: 'GET' }, z.array(CompanyProfileSchema), () =>
      structuredClone(this.mockStore.companies),
    );
  }

  public async listPeriods(): Promise<ApiSuccessResponse<OjtPeriod[]>> {
    return this.request('/periods', { method: 'GET' }, z.array(OjtPeriodSchema), () => [
      ...this.mockStore.periods,
    ]);
  }

  public async listPositions(
    filters: PositionFilterState = {},
  ): Promise<ApiSuccessResponse<PositionItem[]>> {
    const params = new URLSearchParams();
    if (filters.periodId) params.set('periodId', filters.periodId);
    if (filters.major) params.set('major', filters.major);
    if (filters.workMode) params.set('workMode', filters.workMode);
    if (filters.minDaysLeft !== undefined) params.set('minDaysLeft', String(filters.minDaysLeft));
    if (filters.keyword) params.set('keyword', filters.keyword);
    if (filters.status) params.set('status', filters.status);

    const qs = params.toString();
    return this.request(
      `/positions${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
      z.array(PositionItemSchema),
      () => {
        const nowMs = Date.now();
        return this.mockStore.positions
          .filter((pos) => {
            if (this.auth.role === 'STUDENT' && pos.status !== 'OPEN') return false;
            if (this.auth.role === 'COMPANY' && pos.companyId !== this.auth.userId) return false;
            if (filters.periodId && pos.periodId !== filters.periodId) return false;
            if (filters.major && !pos.majors?.includes(filters.major)) return false;
            if (filters.workMode && pos.workMode !== filters.workMode) return false;
            if (filters.status && pos.status !== filters.status) return false;
            if (filters.minDaysLeft !== undefined) {
              if (!pos.deadlineAt) return false;
              const daysLeft =
                (new Date(pos.deadlineAt).getTime() - nowMs) / (1000 * 60 * 60 * 24);
              if (daysLeft < filters.minDaysLeft) return false;
            }
            if (filters.keyword && filters.keyword.trim().length > 0) {
              const kw = filters.keyword.trim().toLowerCase();
              const hay = `${pos.title} ${pos.companyName} ${pos.description ?? ''} ${pos.location ?? ''}`.toLowerCase();
              if (!hay.includes(kw)) return false;
            }
            return true;
          })
          .sort((a, b) => {
            const aTime = a.deadlineAt
              ? new Date(a.deadlineAt).getTime()
              : Number.MAX_SAFE_INTEGER;
            const bTime = b.deadlineAt
              ? new Date(b.deadlineAt).getTime()
              : Number.MAX_SAFE_INTEGER;
            return aTime - bTime;
          });
      },
    );
  }

  public async getPositionById(id: string): Promise<ApiSuccessResponse<PositionItem>> {
    return this.request(`/positions/${id}`, { method: 'GET' }, PositionItemSchema, () => {
      const found = this.mockStore.positions.find((p) => p.id === id);
      if (!found) {
        throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy vị trí'), 404);
      }
      return found;
    });
  }

  public async createOrUpdatePosition(
    payload: CreateOrUpdatePositionPayload,
    id?: string,
  ): Promise<ApiSuccessResponse<PositionItem>> {
    const path = id ? `/positions/${id}` : '/positions';
    const method = id ? 'PATCH' : 'POST';
    return this.request(path, { method, body: JSON.stringify(payload) }, PositionItemSchema, () => {
      const now = nowIsoPlus7();
      if (!id) {
        if (payload.action !== 'SAVE_DRAFT' && payload.action !== 'SUBMIT_APPROVAL') {
          throw new OjtClientError(
            makeErrorResponse('BAD_REQUEST', 'Tạo tin mới yêu cầu action SAVE_DRAFT hoặc SUBMIT_APPROVAL'),
            400,
          );
        }
        const company = this.mockStore.companies.find((c) => c.id === this.auth.userId);
        const baseFields = {
          id: `POS_${Date.now()}`,
          periodId: payload.periodId,
          companyId: this.auth.userId,
          companyName: company?.name ?? this.auth.userId,
          title: payload.title,
          description: payload.description,
          requirements: payload.requirements,
          benefits: payload.benefits,
          majors: payload.majors,
          workMode: payload.workMode,
          location: payload.location,
          quota: payload.quota,
          activePlacementsCount: 0,
          deadlineAt: payload.deadlineAt,
          manualClosed: false,
          createdAt: now,
          updatedAt: now,
        };
        const created: PositionItem =
          payload.action === 'SUBMIT_APPROVAL'
            ? {
                ...baseFields,
                status: 'PENDING_APPROVAL',
                description: payload.description,
                requirements: payload.requirements,
                benefits: payload.benefits,
                majors: payload.majors,
                workMode: payload.workMode,
                location: payload.location,
                quota: payload.quota,
                deadlineAt: payload.deadlineAt,
              }
            : {
                ...baseFields,
                status: 'DRAFT',
              };
        this.mockStore.positions.push(created);
        return created;
      }

      const existingIdx = this.mockStore.positions.findIndex((p) => p.id === id);
      if (existingIdx === -1) {
        throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy vị trí'), 404);
      }
      const existing = this.mockStore.positions[existingIdx];
      let updated: PositionItem = { ...existing, updatedAt: now };

      if (payload.action === 'EDIT') {
        updated = {
          ...updated,
          title: payload.title ?? updated.title,
          description: payload.description ?? updated.description,
          requirements: payload.requirements ?? updated.requirements,
          benefits: payload.benefits ?? updated.benefits,
          majors: payload.majors ?? updated.majors,
          workMode: payload.workMode ?? updated.workMode,
          location: payload.location ?? updated.location,
          quota: payload.quota ?? updated.quota,
          deadlineAt: payload.deadlineAt ?? updated.deadlineAt,
        } as PositionItem;
      } else if (payload.action === 'APPROVE') {
        if (
          updated.majors &&
          updated.description &&
          updated.requirements &&
          updated.benefits &&
          updated.workMode &&
          updated.location &&
          updated.quota !== undefined &&
          updated.deadlineAt
        ) {
          updated = {
            ...updated,
            status: 'OPEN',
            description: updated.description,
            requirements: updated.requirements,
            benefits: updated.benefits,
            majors: updated.majors,
            workMode: updated.workMode,
            location: updated.location,
            quota: updated.quota,
            deadlineAt: updated.deadlineAt,
          };
        }
      } else if (payload.action === 'REJECT') {
        if (updated.status !== 'DRAFT') {
          updated = { ...updated, status: 'REJECTED', rejectionReason: payload.reason };
        }
      } else if (payload.action === 'CLOSE_EARLY') {
        if (updated.status === 'OPEN' || updated.status === 'FILLED') {
          updated = { ...updated, status: 'CLOSED', manualClosed: true };
        }
      } else if (payload.action === 'REOPEN' || payload.action === 'EXTEND') {
        if (
          updated.majors &&
          updated.description &&
          updated.requirements &&
          updated.benefits &&
          updated.workMode &&
          updated.location &&
          (payload.quota ?? updated.quota) !== undefined
        ) {
          updated = {
            ...updated,
            status: 'OPEN',
            manualClosed: false,
            deadlineAt: payload.deadlineAt,
            quota: payload.quota ?? updated.quota ?? 1,
            description: updated.description,
            requirements: updated.requirements,
            benefits: updated.benefits,
            majors: updated.majors,
            workMode: updated.workMode,
            location: updated.location,
          };
        }
      } else if (payload.action === 'CANCEL') {
        if (updated.status !== 'DRAFT') {
          updated = { ...updated, status: 'CANCELLED', cancelReason: payload.reason };
        }
      }

      this.mockStore.positions[existingIdx] = updated;
      return updated;
    });
  }

  public async listApplications(
    query: ListApplicationsQuery = {},
  ): Promise<ApiSuccessResponse<ApplicationListData>> {
    const params = new URLSearchParams();
    if (query.periodId) params.set('periodId', query.periodId);
    if (query.positionId) params.set('positionId', query.positionId);
    if (query.studentId) params.set('studentId', query.studentId);
    const qs = params.toString();

    return this.request(
      `/applications${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
      ApplicationListDataSchema,
      () => {
        const { role, userId } = this.auth;
        const inScope = (item: { periodId: string; studentId: string; positionId: string; companyId: string }) => {
          if (role === 'STUDENT' && item.studentId !== userId) return false;
          if (role === 'COMPANY' && item.companyId !== userId) return false;
          if (query.periodId && item.periodId !== query.periodId) return false;
          if (query.positionId && item.positionId !== query.positionId) return false;
          if (query.studentId && item.studentId !== query.studentId) return false;
          return true;
        };
        const apps = this.mockStore.applications.filter(
          (app) => inScope(app) && !(role === 'COMPANY' && app.priority === 'NV2' && app.status === 'WAITING'),
        );
        const interviews = this.mockStore.interviews.filter(inScope);
        const invitations = structuredClone(this.mockStore.invitations.filter(inScope));
        const placements = structuredClone(this.mockStore.placements.filter(inScope));

        if (role === 'STUDENT') {
          return {
            applications: apps.map(({ internalNote: _note, ...rest }) => structuredClone(rest)),
            interviews: interviews.map(({ evaluatorComment: _comment, ...rest }) => structuredClone(rest)),
            invitations,
            placements,
          };
        }
        if (role === 'COMPANY') {
          return {
            applications: apps.map(({ priority: _priority, ...rest }) => structuredClone(rest)),
            interviews: structuredClone(interviews),
            invitations,
            placements,
          };
        }
        return {
          applications: structuredClone(apps),
          interviews: structuredClone(interviews),
          invitations,
          placements,
        };
      },
    );
  }

  public async submitApplications(
    payload: SubmitApplicationsPayload,
  ): Promise<ApiSuccessResponse<ApplicationItem[]>> {
    return this.request(
      '/applications',
      { method: 'POST', body: JSON.stringify(payload) },
      z.array(ApplicationItemSchema),
      () => {
        const student = this.mockStore.students.find((s) => s.id === this.auth.userId);
        if (!student) {
          throw new OjtClientError(
            makeErrorResponse('NOT_FOUND', 'Không tìm thấy hồ sơ sinh viên'),
            404,
          );
        }
        const alreadySubmitted = this.mockStore.applications.some(
          (a) => a.periodId === payload.periodId && a.studentId === student.id,
        );
        if (alreadySubmitted) {
          throw new OjtClientError(
            makeErrorResponse(
              'CONFLICT_DUPLICATE_SUBMISSION',
              'Bạn đã nộp nguyện vọng cho đợt này',
            ),
            409,
          );
        }
        const nv1Pos = this.mockStore.positions.find((p) => p.id === payload.nv1PositionId);
        if (!nv1Pos) {
          throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không thấy vị trí NV1'), 404);
        }
        const now = nowIsoPlus7();
        const snapshot = {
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
          capturedAt: now,
        };
        const created: ApplicationItem[] = [
          {
            id: `APP_${student.studentCode}_NV1_${Date.now()}`,
            periodId: payload.periodId,
            studentId: student.id,
            positionId: nv1Pos.id,
            companyId: nv1Pos.companyId,
            priority: 'NV1',
            status: 'SUBMITTED',
            snapshot,
            submittedAt: now,
            activatedAt: now,
            endedAt: null,
            endReason: null,
          },
        ];
        if (payload.nv2PositionId) {
          const nv2Pos = this.mockStore.positions.find((p) => p.id === payload.nv2PositionId);
          if (!nv2Pos) {
            throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không thấy vị trí NV2'), 404);
          }
          created.push({
            id: `APP_${student.studentCode}_NV2_${Date.now()}`,
            periodId: payload.periodId,
            studentId: student.id,
            positionId: nv2Pos.id,
            companyId: nv2Pos.companyId,
            priority: 'NV2',
            status: 'WAITING',
            snapshot,
            submittedAt: now,
            activatedAt: null,
            endedAt: null,
            endReason: null,
          });
        }
        this.mockStore.applications.push(...created);
        return created;
      },
    );
  }

  public async decideApplication(
    id: string,
    payload: DecideApplicationPayload,
  ): Promise<ApiSuccessResponse<CompanyApplicationItem>> {
    return this.request(
      `/applications/${encodeURIComponent(id)}/decision`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      CompanyApplicationItemSchema,
      () => {
        const app = this.mockStore.applications.find((a) => a.id === id);
        if (!app) {
          throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy đơn'), 404);
        }
        if (payload.action === 'REJECT') {
          app.status = 'REJECTED';
          app.endedAt = nowIsoPlus7();
          app.companyDecisionReason = payload.reason;
          if (payload.internalNotes !== undefined) {
            app.internalNote = payload.internalNotes;
          }
        } else {
          app.internalNote = payload.internalNotes;
        }
        const { priority: _priority, ...companyView } = app;
        return structuredClone(companyView);
      },
    );
  }

  public async proposeInterviews(
    payload: ProposeInterviewsPayload,
  ): Promise<ApiSuccessResponse<InterviewItem[]>> {
    return this.request(
      '/interviews',
      { method: 'POST', body: JSON.stringify(payload) },
      z.array(InterviewItemSchema),
      () => {
        const now = nowIsoPlus7();
        const created: InterviewItem[] = payload.applicationIds.map((appId, idx) => {
          const app = this.mockStore.applications.find((a) => a.id === appId);
          if (!app) {
            throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy đơn'), 404);
          }
          app.status = 'INTERVIEWING';
          return {
            id: `INT_${Date.now()}_${idx}`,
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
            createdAt: now,
            updatedAt: now,
          };
        });
        this.mockStore.interviews.push(...created);
        return created;
      },
    );
  }

  public async updateInterview(
    id: string,
    payload: UpdateInterviewPayload,
  ): Promise<ApiSuccessResponse<UpdateInterviewData>> {
    return this.request(
      `/interviews/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      UpdateInterviewDataSchema,
      () => {
        const interview = this.mockStore.interviews.find((i) => i.id === id);
        if (!interview) {
          throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không thấy ca PV'), 404);
        }
        const now = nowIsoPlus7();
        interview.updatedAt = now;
        let replacementInterview: InterviewItem | null = null;
        if (payload.action === 'CONFIRM') {
          interview.status = 'CONFIRMED';
        } else if (payload.action === 'REQUEST_RESCHEDULE') {
          interview.status = 'RESCHEDULE_REQUESTED';
          interview.rescheduleReason = payload.reason;
          interview.rescheduleCount = 1;
        } else if (payload.action === 'COMPANY_RESCHEDULE') {
          if (payload.resolution === 'KEEP') {
            interview.status = 'CONFIRMED';
            interview.companyResponseNote = payload.companyResponseNote;
          } else {
            interview.status = 'CANCELLED';
            interview.cancelReason = payload.reason;
            replacementInterview = {
              ...structuredClone(interview),
              id: `INT_${Date.now()}`,
              startAt: payload.newStartAt,
              endAt: payload.newEndAt,
              locationOrLink: payload.newLocationOrLink,
              status: 'PROPOSED',
              cancelReason: undefined,
              createdAt: now,
              updatedAt: now,
            };
            this.mockStore.interviews.push(replacementInterview);
          }
        } else if (payload.action === 'RECORD_RESULT') {
          interview.status = 'COMPLETED';
          interview.result = payload.result;
          interview.evaluatorComment = payload.evaluatorComment;
        }
        return {
          interview: structuredClone(interview),
          replacementInterview: replacementInterview ? structuredClone(replacementInterview) : null,
        };
      },
    );
  }

  public async sendInvitations(
    payload: SendInvitationsPayload,
  ): Promise<ApiSuccessResponse<SendInvitationsData>> {
    return this.request(
      '/invitations',
      { method: 'POST', body: JSON.stringify(payload) },
      SendInvitationsDataSchema,
      () => {
        const now = nowIsoPlus7();
        const created: InvitationItem[] = payload.applicationIds.map((appId, idx) => {
          const app = this.mockStore.applications.find((a) => a.id === appId);
          if (!app) {
            throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy đơn'), 404);
          }
          app.status = 'OFFERED';
          return {
            id: `INV_${Date.now()}_${idx}`,
            applicationId: app.id,
            periodId: app.periodId,
            studentId: app.studentId,
            positionId: app.positionId,
            companyId: app.companyId,
            status: 'PENDING',
            message: payload.message,
            sentAt: now,
            expiresAt: payload.expiresAt,
            respondedAt: null,
          };
        });
        this.mockStore.invitations.push(...created);
        return { invitations: structuredClone(created), overCapacityWarning: [] };
      },
    );
  }

  public async respondInvitation(
    id: string,
    payload: RespondInvitationPayload,
  ): Promise<ApiSuccessResponse<RespondInvitationData>> {
    return this.request(
      `/invitations/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      RespondInvitationDataSchema,
      () => {
        const inv = this.mockStore.invitations.find((i) => i.id === id);
        if (!inv) {
          throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không thấy lời mời'), 404);
        }
        const now = nowIsoPlus7();
        let placement: PlacementItem | null = null;
        if (payload.action === 'ACCEPT') {
          inv.status = 'ACCEPTED';
          inv.respondedAt = now;
          placement = {
            id: `PLC_${Date.now()}`,
            periodId: inv.periodId,
            studentId: inv.studentId,
            positionId: inv.positionId,
            companyId: inv.companyId,
            applicationId: inv.applicationId,
            invitationId: inv.id,
            source: 'INVITATION',
            status: 'ACTIVE',
            confirmedAt: now,
            cancelledAt: null,
          };
          this.mockStore.placements.push(placement);
        } else if (payload.action === 'DECLINE') {
          inv.status = 'DECLINED';
          inv.respondedAt = now;
          inv.declineReason = payload.reason;
        } else if (payload.action === 'REVOKE') {
          inv.status = 'REVOKED';
          inv.revokeReason = payload.reason;
        } else if (payload.action === 'EXTEND') {
          inv.expiresAt = payload.newExpiresAt;
        }
        return {
          invitation: structuredClone(inv),
          placement: placement ? structuredClone(placement) : null,
        };
      },
    );
  }

  public async getAdminOverview(
    periodId: string,
  ): Promise<ApiSuccessResponse<AdminOverviewSummary>> {
    return this.request(
      `/admin/overview?periodId=${encodeURIComponent(periodId)}`,
      { method: 'GET' },
      AdminOverviewSummarySchema,
      () => {
        const period =
          this.mockStore.periods.find((p) => p.id === periodId) ??
          this.mockStore.periods[0];
        const counts: AdminOverviewSummary['counts'] = {
          NOT_APPLIED: 0,
          IN_PROGRESS: 0,
          PLACED: 0,
          AWAITING_SCHOOL: 0,
        };
        const students: StudentStatusSummary[] = this.mockStore.students.map((student) => {
          const activePlacement =
            this.mockStore.placements.find(
              (p) =>
                p.periodId === period.id &&
                p.studentId === student.id &&
                p.status === 'ACTIVE',
            ) ?? null;
          const apps = this.mockStore.applications.filter(
            (a) => a.periodId === period.id && a.studentId === student.id,
          );
          const hasOpenApp = apps.some((a) =>
            ['WAITING', 'SUBMITTED', 'INTERVIEWING', 'PASSED', 'OFFERED'].includes(a.status),
          );

          let periodStatus: StudentPeriodStatus = 'NOT_APPLIED';
          if (activePlacement) periodStatus = 'PLACED';
          else if (hasOpenApp) periodStatus = 'IN_PROGRESS';
          else if (apps.length > 0) periodStatus = 'AWAITING_SCHOOL';

          counts[periodStatus] += 1;
          return { student, periodStatus, activePlacement };
        });

        const availablePositions = this.mockStore.positions.filter(
          (pos) =>
            pos.periodId === period.id &&
            (pos.status === 'OPEN' || pos.status === 'EXPIRED' || pos.status === 'CLOSED') &&
            pos.activePlacementsCount < (pos.quota ?? 0),
        );

        return {
          period,
          totalStudents: students.length,
          counts,
          students,
          availablePositions,
        };
      },
    );
  }

  public async allocateStudent(
    payload: AllocateStudentPayload,
  ): Promise<ApiSuccessResponse<PlacementItem>> {
    return this.request(
      '/admin/placements',
      { method: 'POST', body: JSON.stringify(payload) },
      PlacementItemSchema,
      () => {
        const pos = this.mockStore.positions.find((p) => p.id === payload.positionId);
        if (!pos) {
          throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy vị trí'), 404);
        }
        const placement: PlacementItem = {
          id: `PLC_ADMIN_${Date.now()}`,
          periodId: payload.periodId,
          studentId: payload.studentId,
          positionId: pos.id,
          companyId: pos.companyId,
          applicationId: null,
          invitationId: null,
          source: 'SCHOOL_ALLOCATION',
          status: 'ACTIVE',
          confirmedAt: nowIsoPlus7(),
          cancelledAt: null,
        };
        pos.activePlacementsCount += 1;
        if (pos.quota !== undefined && pos.activePlacementsCount >= pos.quota) {
          pos.status = 'FILLED';
        }
        this.mockStore.placements.push(placement);
        return placement;
      },
    );
  }

  public async cancelPlacement(
    id: string,
    payload: CancelPlacementPayload,
  ): Promise<ApiSuccessResponse<PlacementItem>> {
    return this.request(
      `/placements/${encodeURIComponent(id)}/cancel`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      PlacementItemSchema,
      () => {
        const placement = this.mockStore.placements.find((p) => p.id === id);
        if (!placement) {
          throw new OjtClientError(
            makeErrorResponse('NOT_FOUND', 'Không tìm thấy xác nhận vị trí'),
            404,
          );
        }
        placement.status = 'CANCELLED';
        placement.cancelledAt = nowIsoPlus7();
        placement.cancelReason = payload.reason;
        return placement;
      },
    );
  }

  public async listNotifications(): Promise<ApiSuccessResponse<NotificationItem[]>> {
    return this.request(
      '/notifications',
      { method: 'GET' },
      z.array(NotificationItemSchema),
      () =>
        this.mockStore.notifications.filter(
          (n) => n.recipientRole === this.auth.role && n.recipientId === this.auth.userId,
        ),
    );
  }

  public async markNotificationRead(id: string): Promise<ApiSuccessResponse<NotificationItem>> {
    return this.request(
      `/notifications/${id}/read`,
      { method: 'POST' },
      NotificationItemSchema,
      () => {
        const item = this.mockStore.notifications.find((n) => n.id === id);
        if (!item) {
          throw new OjtClientError(
            makeErrorResponse('NOT_FOUND', 'Không tìm thấy thông báo'),
            404,
          );
        }
        item.isRead = true;
        return item;
      },
    );
  }

  // ==========================================================================
  // School operations: periods, auto allocation, broadcast, student import
  // ==========================================================================

  private mockStudentStatus(studentId: string, periodId: string): StudentPeriodStatus {
    if (
      this.mockStore.placements.some(
        (p) => p.periodId === periodId && p.studentId === studentId && p.status === 'ACTIVE',
      )
    ) {
      return 'PLACED';
    }
    const apps = this.mockStore.applications.filter(
      (a) => a.periodId === periodId && a.studentId === studentId,
    );
    if (apps.length === 0) return 'NOT_APPLIED';
    return apps.some((a) => ['WAITING', 'SUBMITTED', 'INTERVIEWING', 'PASSED', 'OFFERED'].includes(a.status))
      ? 'IN_PROGRESS'
      : 'AWAITING_SCHOOL';
  }

  private mockAssertNoOverlap(startAt: string, endAt: string, ignoreId?: string): void {
    const start = Date.parse(startAt);
    const end = Date.parse(endAt);
    if (!(end > start)) {
      throw new OjtClientError(
        makeErrorResponse('VALIDATION_ERROR', 'Thời điểm kết thúc phải sau thời điểm bắt đầu'),
        400,
      );
    }
    const clash = this.mockStore.periods.find(
      (p) => p.id !== ignoreId && start < Date.parse(p.endAt) && Date.parse(p.startAt) < end,
    );
    if (clash) {
      throw new OjtClientError(
        makeErrorResponse('CONFLICT_PERIOD_OVERLAP', `Khung thời gian trùng với ${clash.name}`, {
          periodId: clash.id,
          name: clash.name,
          startAt: clash.startAt,
          endAt: clash.endAt,
        }),
        409,
      );
    }
  }

  public async createPeriod(payload: CreatePeriodPayload): Promise<ApiSuccessResponse<OjtPeriod>> {
    return this.request('/periods', { method: 'POST', body: JSON.stringify(payload) }, OjtPeriodSchema, () => {
      this.mockAssertNoOverlap(payload.startAt, payload.endAt);
      const period: OjtPeriod = {
        id: `PER_${Date.now()}`,
        name: payload.name.trim(),
        startAt: payload.startAt,
        endAt: payload.endAt,
        isActive: Boolean(payload.activate),
      };
      if (period.isActive) for (const p of this.mockStore.periods) p.isActive = false;
      this.mockStore.periods.push(period);
      return structuredClone(period);
    });
  }

  public async updatePeriod(
    id: string,
    payload: UpdatePeriodPayload,
  ): Promise<ApiSuccessResponse<OjtPeriod>> {
    return this.request(
      `/periods/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      OjtPeriodSchema,
      () => {
        const period = this.mockStore.periods.find((p) => p.id === id);
        if (!period) throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy đợt'), 404);
        const startAt = payload.startAt ?? period.startAt;
        const endAt = payload.endAt ?? period.endAt;
        this.mockAssertNoOverlap(startAt, endAt, id);
        Object.assign(period, { startAt, endAt });
        if (payload.name) period.name = payload.name.trim();
        if (payload.isActive === true) for (const p of this.mockStore.periods) p.isActive = p.id === id;
        if (payload.isActive === false) period.isActive = false;
        return structuredClone(period);
      },
    );
  }

  public async getAllocationPreview(periodId: string): Promise<ApiSuccessResponse<AllocationPreview>> {
    return this.request(
      `/admin/allocation-preview?periodId=${encodeURIComponent(periodId)}`,
      { method: 'GET' },
      AllocationPreviewSchema,
      () => {
        const period = this.mockStore.periods.find((p) => p.id === periodId);
        if (!period) throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy đợt'), 404);
        const periodEnded = Date.now() >= Date.parse(period.endAt);
        const fallbackIds = new Set(
          this.mockStore.companies.filter((c) => c.isSchoolFallback).map((c) => c.id),
        );
        const positions = this.mockStore.positions.filter(
          (p) =>
            p.periodId === periodId &&
            ['OPEN', 'EXPIRED', 'CLOSED'].includes(p.status) &&
            p.activePlacementsCount < (p.quota ?? 0),
        );
        const remaining = new Map(positions.map((p) => [p.id, (p.quota ?? 0) - p.activePlacementsCount]));
        let notAppliedWaitingCount = 0;
        const eligible = this.mockStore.students
          .map((student) => ({ student, status: this.mockStudentStatus(student.id, periodId) }))
          .filter(({ status }) => {
            if (status === 'AWAITING_SCHOOL') return true;
            if (status === 'NOT_APPLIED') {
              if (periodEnded) return true;
              notAppliedWaitingCount += 1;
            }
            return false;
          })
          .sort((a, b) =>
            a.status === b.status
              ? (b.student.gpa ?? 0) - (a.student.gpa ?? 0)
              : a.status === 'AWAITING_SCHOOL' ? -1 : 1,
          );
        const pick = (list: PositionItem[]) =>
          list
            .filter((p) => (remaining.get(p.id) ?? 0) > 0)
            .sort((a, b) => (remaining.get(b.id) ?? 0) - (remaining.get(a.id) ?? 0))[0];
        const suggestions: AllocationSuggestion[] = eligible.map(({ student, status }) => {
          const regular = positions.filter((p) => !fallbackIds.has(p.companyId));
          let tier: AllocationMatchTier = 'NONE';
          let chosen = pick(regular.filter((p) => p.majors?.includes(student.major)));
          if (chosen) tier = 'SAME_MAJOR';
          if (!chosen) {
            chosen = pick(regular);
            if (chosen) tier = 'CROSS_MAJOR';
          }
          if (!chosen) {
            chosen = pick(positions.filter((p) => fallbackIds.has(p.companyId)));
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
      },
    );
  }

  public async bulkAllocate(payload: BulkAllocatePayload): Promise<ApiSuccessResponse<BulkAllocateResult>> {
    return this.request(
      '/admin/placements/bulk',
      { method: 'POST', body: JSON.stringify(payload) },
      BulkAllocateResultSchema,
      () => {
        const result: BulkAllocateResult = { placements: [], failures: [] };
        for (const item of payload.items) {
          const pos = this.mockStore.positions.find((p) => p.id === item.positionId);
          const status = this.mockStudentStatus(item.studentId, payload.periodId);
          if (!pos || pos.activePlacementsCount >= (pos.quota ?? 0)) {
            result.failures.push({ studentId: item.studentId, message: 'Vị trí đã hết chỗ' });
            continue;
          }
          if (status === 'PLACED' || status === 'IN_PROGRESS') {
            result.failures.push({ studentId: item.studentId, message: `Sinh viên đang ở trạng thái ${status}` });
            continue;
          }
          const placement: PlacementItem = {
            id: `PLC_ADMIN_${Date.now()}_${result.placements.length}`,
            periodId: payload.periodId,
            studentId: item.studentId,
            positionId: pos.id,
            companyId: pos.companyId,
            applicationId: null,
            invitationId: null,
            source: 'SCHOOL_ALLOCATION',
            status: 'ACTIVE',
            confirmedAt: nowIsoPlus7(),
            cancelledAt: null,
          };
          pos.activePlacementsCount += 1;
          if (pos.activePlacementsCount >= (pos.quota ?? 0)) pos.status = 'FILLED';
          this.mockStore.placements.push(placement);
          result.placements.push(placement);
        }
        return result;
      },
    );
  }

  public async broadcastNotification(
    payload: BroadcastNotificationPayload,
  ): Promise<ApiSuccessResponse<BroadcastNotificationResult>> {
    return this.request(
      '/admin/notifications/broadcast',
      { method: 'POST', body: JSON.stringify(payload) },
      BroadcastNotificationResultSchema,
      () => {
        const sentAt = nowIsoPlus7();
        const recipients: Array<{ role: 'STUDENT' | 'COMPANY'; id: string }> =
          payload.audience === 'ALL_COMPANIES'
            ? this.mockStore.companies.map((c) => ({ role: 'COMPANY' as const, id: c.id }))
            : this.mockStore.students
                .filter((s) =>
                  payload.audience === 'ALL_STUDENTS'
                    ? true
                    : payload.audience === 'SELECTED_STUDENTS'
                      ? (payload.studentIds ?? []).includes(s.id)
                      : this.mockStudentStatus(s.id, payload.periodId) === payload.audience,
                )
                .map((s) => ({ role: 'STUDENT' as const, id: s.id }));
        recipients.forEach((r, i) =>
          this.mockStore.notifications.push({
            id: `NTF_BC_${Date.now()}_${i}`,
            recipientRole: r.role,
            recipientId: r.id,
            entityType: 'SYSTEM',
            entityId: payload.periodId,
            title: payload.title.trim(),
            message: payload.message.trim(),
            isRead: false,
            createdAt: sentAt,
          }),
        );
        return { recipientCount: recipients.length, sentAt };
      },
    );
  }

  public async importStudents(payload: ImportStudentsPayload): Promise<ApiSuccessResponse<ImportStudentsResult>> {
    return this.request(
      '/admin/students/import',
      { method: 'POST', body: JSON.stringify(payload) },
      ImportStudentsResultSchema,
      () => {
        const existing = new Set(this.mockStore.students.map((s) => s.studentCode.toUpperCase()));
        const seen = new Set<string>();
        const rows = payload.rows.map((raw, index) => {
          const code = raw.studentCode.trim().toUpperCase();
          const gpa = Number(raw.gpa.trim().replace(',', '.'));
          const major = raw.major.trim().toUpperCase();
          const phone = raw.phone.replace(/[\s.-]/g, '');
          const base = { rowNumber: index + 1, studentCode: code, fullName: raw.fullName.trim() };
          const ok =
            /^[A-Z]{2}\d{6}$/.test(code) &&
            base.fullName.length >= 3 &&
            ['KTPM', 'ATTT', 'AI'].includes(major) &&
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.email.trim()) &&
            /^\+?\d{8,15}$/.test(phone) &&
            Number.isFinite(gpa) && gpa >= 0 && gpa <= 4 && !seen.has(code);
          seen.add(code);
          if (!ok) return { ...base, status: 'ERROR' as const, message: 'Dữ liệu không hợp lệ' };
          if (existing.has(code)) {
            return { ...base, status: 'EXISTING' as const, message: 'Đã có trong hệ thống, bỏ qua' };
          }
          if (!payload.dryRun) {
            this.mockStore.students.push({
              id: `SV_${code}`,
              studentCode: code,
              fullName: base.fullName,
              major: major as StudentProfile['major'],
              email: raw.email.trim().toLowerCase(),
              phone,
              gpa,
              cvFileName: `CV_HocVu_${code}.pdf`,
              cvFileUrl: `/assets/cv/academic/CV_HocVu_${code}.pdf`,
              cvSizeBytes: 180_000,
              skills: [],
            });
          }
          return { ...base, status: 'VALID' as const };
        });
        const validCount = rows.filter((r) => r.status === 'VALID').length;
        return {
          dryRun: payload.dryRun,
          validCount,
          existingCount: rows.filter((r) => r.status === 'EXISTING').length,
          errorCount: rows.filter((r) => r.status === 'ERROR').length,
          createdCount: payload.dryRun ? 0 : validCount,
          rows,
        };
      },
    );
  }

  // ==========================================================================
  // Accounts & passwords
  // ==========================================================================

  public isMockMode(): boolean {
    return this.preferMock;
  }

  private mockAccounts: AccountSummary[] | null = null;

  private getMockAccounts(): AccountSummary[] {
    this.mockAccounts ??= SEED_AUTH_ACCOUNTS.map((a) => ({
      id: `ACC_${a.userId}`,
      userId: a.userId,
      role: a.role,
      email: a.email,
      displayName: a.displayName,
      ...(a.subtitle ? { subtitle: a.subtitle } : {}),
      hasPassword: true,
      isLocked: Boolean(a.isLocked),
      mustChangePassword: false,
      createdAt: nowIsoPlus7(),
      lastLoginAt: null,
    }));
    return this.mockAccounts;
  }

  /** Changes the signed-in user's password; the server ends other sessions and returns a new token. */
  public async changePassword(payload: ChangePasswordPayload): Promise<ApiSuccessResponse<LoginResponseData>> {
    const parsed = ChangePasswordPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      throw new OjtClientError(
        makeErrorResponse('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Mật khẩu không hợp lệ'),
        400,
      );
    }
    const res = await this.request(
      '/auth/change-password',
      { method: 'POST', body: JSON.stringify(parsed.data) },
      LoginResponseDataSchema,
      () => {
        if (!this.session) {
          throw new OjtClientError(makeErrorResponse('UNAUTHORIZED', 'Vui lòng đăng nhập'), 401);
        }
        const { mustChangePassword: _done, ...user } = this.session.user;
        return { token: `mock-token-${user.userId}-${Date.now()}`, user };
      },
    );
    this.applySession(res.data);
    return res;
  }

  public async listAccounts(): Promise<ApiSuccessResponse<AccountSummary[]>> {
    return this.request('/admin/accounts', { method: 'GET' }, z.array(AccountSummarySchema), () =>
      structuredClone(this.getMockAccounts()),
    );
  }

  public async createAccount(payload: CreateAccountPayload): Promise<ApiSuccessResponse<AccountCredentialResult>> {
    return this.request(
      '/admin/accounts',
      { method: 'POST', body: JSON.stringify(payload) },
      AccountCredentialResultSchema,
      () => {
        const list = this.getMockAccounts();
        if (list.some((a) => a.email === payload.email.trim().toLowerCase())) {
          throw new OjtClientError(makeErrorResponse('CONFLICT_DUPLICATE_SUBMISSION', 'Email này đã có tài khoản'), 409);
        }
        const account: AccountSummary = {
          id: `ACC_${Date.now()}`,
          userId: payload.role === 'ADMIN' ? 'ADMIN_01' : payload.linkedId ?? 'UNKNOWN',
          role: payload.role,
          email: payload.email.trim().toLowerCase(),
          displayName: payload.displayName.trim(),
          hasPassword: true,
          isLocked: false,
          mustChangePassword: true,
          createdAt: nowIsoPlus7(),
          lastLoginAt: null,
        };
        list.push(account);
        return { account, temporaryPassword: 'MockTemp2027' };
      },
    );
  }

  public async resetAccountPassword(id: string): Promise<ApiSuccessResponse<AccountCredentialResult>> {
    return this.request(
      `/admin/accounts/${encodeURIComponent(id)}/reset-password`,
      { method: 'POST' },
      AccountCredentialResultSchema,
      () => {
        const account = this.getMockAccounts().find((a) => a.id === id);
        if (!account) throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy tài khoản'), 404);
        Object.assign(account, { hasPassword: true, mustChangePassword: true });
        return { account: structuredClone(account), temporaryPassword: 'MockTemp2027' };
      },
    );
  }

  public async updateAccount(id: string, payload: UpdateAccountPayload): Promise<ApiSuccessResponse<AccountSummary>> {
    return this.request(
      `/admin/accounts/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      AccountSummarySchema,
      () => {
        const account = this.getMockAccounts().find((a) => a.id === id);
        if (!account) throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy tài khoản'), 404);
        Object.assign(account, payload);
        return structuredClone(account);
      },
    );
  }

  // ==========================================================================
  // CV files
  // ==========================================================================

  private authHeaders(): Headers {
    const headers = new Headers();
    if (this.session?.token) headers.set('Authorization', `Bearer ${this.session.token}`);
    else {
      headers.set('x-user-role', this.auth.role);
      headers.set('x-user-id', this.auth.userId);
    }
    return headers;
  }

  /** Keeps the signed-in student's cached profile in step after an upload. */
  private refreshSessionStudent(profile: StudentProfile): void {
    if (!this.session || this.session.user.userId !== profile.id) return;
    this.applySession({ ...this.session, user: { ...this.session.user, studentProfile: profile } });
  }

  /** Student edits phone, skills and the optional GPA (null clears it). */
  public async updateMyProfile(payload: UpdateStudentProfilePayload): Promise<StudentProfile> {
    const parsed = UpdateStudentProfilePayloadSchema.safeParse(payload);
    if (!parsed.success) {
      throw new OjtClientError(
        makeErrorResponse('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ'),
        400,
      );
    }
    const res = await this.request(
      '/students/me',
      { method: 'PATCH', body: JSON.stringify(parsed.data) },
      StudentProfileSchema,
      () => {
        const student = this.mockStore.students.find((s) => s.id === this.auth.userId);
        if (!student) throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy hồ sơ'), 404);
        if (parsed.data.phone !== undefined) student.phone = parsed.data.phone;
        if (parsed.data.skills !== undefined) student.skills = [...new Set(parsed.data.skills)];
        if (parsed.data.gpa === null) delete student.gpa;
        else if (parsed.data.gpa !== undefined) student.gpa = parsed.data.gpa;
        return structuredClone(student);
      },
    );
    this.refreshSessionStudent(res.data);
    return res.data;
  }

  /** Uploads a PDF CV (≤ 5 MB) for the signed-in student and returns the updated profile. */
  public async uploadCv(file: File): Promise<StudentProfile> {
    if (file.size === 0) {
      throw new OjtClientError(makeErrorResponse('VALIDATION_ERROR', 'Tệp CV trống'), 400);
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new OjtClientError(makeErrorResponse('VALIDATION_ERROR', 'Tệp CV vượt quá 5 MB'), 400);
    }
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      throw new OjtClientError(makeErrorResponse('VALIDATION_ERROR', 'Chỉ nhận tệp PDF'), 400);
    }

    if (this.preferMock) {
      const student = this.mockStore.students.find((s) => s.id === this.auth.userId);
      if (!student) throw new OjtClientError(makeErrorResponse('NOT_FOUND', 'Không tìm thấy hồ sơ'), 404);
      Object.assign(student, { cvFileName: file.name, cvFileUrl: URL.createObjectURL(file), cvSizeBytes: file.size });
      const profile = structuredClone(student);
      this.refreshSessionStudent(profile);
      return profile;
    }

    const headers = this.authHeaders();
    headers.set('Content-Type', 'application/pdf');
    headers.set('X-File-Name', encodeURIComponent(file.name));
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/students/me/cv`, { method: 'PUT', headers, body: file });
    } catch {
      throw new OjtClientError(makeErrorResponse('INTERNAL_ERROR', 'Không kết nối được máy chủ OJT'), 0);
    }
    const json: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const parsed = ApiErrorResponseSchema.safeParse(json);
      throw new OjtClientError(
        parsed.success ? parsed.data : makeErrorResponse('INTERNAL_ERROR', `HTTP ${res.status}`),
        res.status,
      );
    }
    const parsed = createApiSuccessSchema(StudentProfileSchema).safeParse(json);
    if (!parsed.success) {
      throw new OjtClientError(makeErrorResponse('VALIDATION_ERROR', 'Phản hồi API không khớp contract schema'), 500);
    }
    this.refreshSessionStudent(parsed.data.data);
    return parsed.data.data;
  }

  /**
   * Returns a local object URL for a CV so it can be opened in a new tab: stored CVs need the
   * login token, which a plain link cannot send. Revoke it with URL.revokeObjectURL when done.
   */
  public async getCvObjectUrl(cvFileUrl: string): Promise<string> {
    if (cvFileUrl.startsWith('blob:')) return cvFileUrl;
    if (!isUploadedCvUrl(cvFileUrl)) {
      throw new OjtClientError(
        makeErrorResponse('NOT_FOUND', 'Sinh viên chưa tải CV lên hệ thống (đang dùng thông tin CV mặc định)'),
        404,
      );
    }
    let res: Response;
    try {
      res = await fetch(cvFileUrl, { headers: this.authHeaders() });
    } catch {
      throw new OjtClientError(makeErrorResponse('INTERNAL_ERROR', 'Không kết nối được máy chủ OJT'), 0);
    }
    if (!res.ok) {
      const json: unknown = await res.json().catch(() => null);
      const parsed = ApiErrorResponseSchema.safeParse(json);
      throw new OjtClientError(
        parsed.success ? parsed.data : makeErrorResponse('NOT_FOUND', 'Không mở được tệp CV'),
        res.status,
      );
    }
    const blob = await res.blob();
    return URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
  }
}

/** True for CVs uploaded through the app (as opposed to seeded or academic placeholders). */
export function isUploadedCvUrl(url: string): boolean {
  return url.startsWith('/api/cv-files/') || url.startsWith('blob:');
}

export const ojtApiClient = new OjtApiClient({
  preferMock: import.meta.env.VITE_USE_MOCK_API !== 'false',
});
