# Kiến trúc Hệ thống: OJT Application & Placement Management

- **Sprint:** #18
- **Owner:** Meo (Contract Architect)
- **Single Source of Truth Contract:** [shared/contracts/ojt-contract.ts](../../shared/contracts/ojt-contract.ts)
- **Deterministic Seed Data:** [shared/seed/ojt-seed-data.ts](../../shared/seed/ojt-seed-data.ts)

---

## 1. Tổng quan Kiến trúc & Nguyên tắc

Hệ thống chia làm 3 lớp rõ ràng, giao tiếp qua **REST JSON Envelope** chuẩn hóa và dùng chung kiểu dữ liệu TypeScript + Zod từ `shared/contracts/ojt-contract.ts`:

- **Shared Layer (`shared/`):** Định nghĩa toàn bộ enum, interface, Zod validator, REST request/response envelopes và deterministic seed fixtures.
- **Backend (`backend/`):** Node.js + Express + TypeScript, lưu trữ giao dịch in-memory (hoặc store nguyên tử có khóa theo `positionId` / `studentId`), xác thực qua header `x-user-role` (`STUDENT` | `COMPANY` | `ADMIN`) và `x-user-id`, dùng đồng hồ máy chủ UTC+7.
- **Frontend (`frontend/`):** React 18 + Vite + TypeScript + Tailwind CSS, giao tiếp qua `ojtApiClient` (`frontend/src/api/ojt-client.ts`) hỗ trợ fallback sang `INITIAL_OJT_SEED` khi chạy chế độ mock/offline.

### Quy ước Header & REST Envelope
- **Request Headers (bắt buộc cho mọi endpoint nghiệp vụ):**
  - `x-user-role`: `'STUDENT' | 'COMPANY' | 'ADMIN'`
  - `x-user-id`: string (ví dụ `'SV_SE170001'`, `'COMP_FPT'`, `'ADMIN_01'`)
- **Success Envelope (`ApiSuccessResponse<T>`):**
  ```json
  {
    "success": true,
    "data": { "status": "ok", "activePeriodId": "PER_2026_W49" },
    "serverTime": "2026-12-01T11:00:00+07:00"
  }
  ```
- **Error Envelope (`ApiErrorResponse`):**
  ```json
  {
    "success": false,
    "error": {
      "code": "CONFLICT_SLOT_FULL",
      "message": "Vị trí đã đủ người",
      "details": {}
    },
    "serverTime": "2026-12-01T11:00:00+07:00"
  }
  ```

---

## 2. Ma trận REST API Endpoints

`All` = `STUDENT | COMPANY | ADMIN`. Mọi kết quả bên dưới nằm trong `ApiSuccessResponse<T>`; lỗi dùng `ApiErrorResponse`. Tạo mới trả HTTP 201; đọc/cập nhật trả HTTP 200. Không dùng HTTP 204 vì client luôn đọc envelope.

| Method & Path | Role | Query / Body | T (success.data) |
| --- | --- | --- | --- |
| `GET /api/health` | Public | — | `HealthData` |
| `GET /api/periods` | All | — | `OjtPeriod[]` |
| `GET /api/positions` | All | `PositionFilterState` | `PositionItem[]` |
| `GET /api/positions/:id` | All | — | `PositionItem` |
| `POST /api/positions` | COMPANY | `CreatePositionPayload` | `PositionItem` |
| `PATCH /api/positions/:id` | COMPANY / ADMIN | `UpdatePositionPayload` | `PositionItem` |
| `GET /api/applications` | All | `ApplicationFilterState` | `StudentApplicationListData` / `CompanyApplicationListData` / `AdminApplicationListData` theo role |
| `POST /api/applications` | STUDENT | `SubmitApplicationsPayload` | `StudentApplicationItem[]` (NV1 rồi NV2 nếu có) |
| `PATCH /api/applications/:id/decision` | COMPANY | `DecideApplicationPayload` | `CompanyApplicationItem` |
| `POST /api/interviews` | COMPANY | `ProposeInterviewsPayload` | `InterviewItem[]` |
| `PATCH /api/interviews/:id` | STUDENT / COMPANY | `UpdateInterviewPayload` | `UpdateInterviewData` |
| `POST /api/invitations` | COMPANY | `SendInvitationsPayload` | `SendInvitationsData` |
| `PATCH /api/invitations/:id` | STUDENT / COMPANY | `RespondInvitationPayload` | `RespondInvitationData` |
| `GET /api/admin/overview` | ADMIN | `periodId` bắt buộc | `AdminOverviewSummary` |
| `POST /api/admin/placements` | ADMIN | `AllocateStudentPayload` | `PlacementItem` |
| `PATCH /api/placements/:id/cancel` | COMPANY | `CancelPlacementPayload` | `PlacementItem` |
| `GET /api/notifications` | All | — | `NotificationItem[]` |
| `POST /api/notifications/:id/read` | All | — | `NotificationItem` |

Method/path/action đồng bộ với issues #4, #7, #8, #9, #10. Tên client như `allocateStudent()` hoặc `respondInvitation()` ở #11 không đổi method/path trong bảng này. `EXTENDED` trong mô tả #7 là hành động gia hạn, không phải `PositionStatus`; gia hạn hợp lệ trở về `OPEN` theo SRS.

### Request, quyền và response chi tiết

- Query HTTP là chuỗi: route chuyển `minDaysLeft` thành số nguyên không âm trước khi parse `PositionFilterStateSchema`; không dùng ép kiểu boolean cho số. Chuỗi rỗng/NaN/số âm bị trả 400. Tham số `:id` và `periodId` phải khác rỗng.
- `PositionFilterState`: `periodId?`, `major?`, `workMode?`, `minDaysLeft?`, `keyword?`, `status?`. `ApplicationFilterState`: `periodId?`, `studentId?`, `positionId?`, `companyId?`, `status?`.
- POST tin: `SAVE_DRAFT` chỉ cần `periodId`, `title`; các trường khác tùy chọn. `SUBMIT_APPROVAL` cần đủ `periodId`, `title`, `description`, `requirements`, `benefits`, `majors`, `workMode`, `location`, `quota`, `deadlineAt`. DTO `PositionItem` cho `DRAFT` cho phép thiếu các trường nội dung; consumer kiểm tra `status` trước khi dùng.
- PATCH tin: ĐV dùng `SAVE_DRAFT`, `SUBMIT_APPROVAL`, `EDIT`, `CLOSE_EARLY`, `REOPEN`, `EXTEND`, `CANCEL`; Admin chỉ dùng `APPROVE`, `REJECT`. `EDIT` có ít nhất một trường thay đổi và không đổi đợt; các giới hạn ngành/chỗ/hạn cần đối chiếu store. `REOPEN`/`EXTEND` cần `deadlineAt`, tùy chọn `quota` để tăng chỗ tin `FILLED`. `REJECT` cần lý do đã trim ≥10 ký tự; `CANCEL` cần lý do không trắng. `CreateOrUpdatePositionPayload` giữ tên chung cho client #11; route chọn schema POST/PATCH riêng.
- Nộp đơn: `{ periodId, studentId, nv1PositionId, nv2PositionId?, idempotencyKey? }`; `studentId` bắt buộc trùng danh tính đã xác thực, không cho nộp hộ. Server lấy hồ sơ từ store và chụp snapshot; body không nhận snapshot/client timestamps. Idempotency key được scope theo SV + đợt; cùng key/cùng body trả lại kết quả, cùng key/khác body trả 409; không có key vẫn phải chặn trùng bằng ràng buộc SV + đợt.
- PATCH decision: `{ action: 'REJECT', reason?, internalNotes? }` hoặc `{ action: 'ADD_NOTE', internalNotes }`. `ADD_NOTE` chỉ lưu ghi chú, không đổi trạng thái đơn. Payload `internalNotes` được lưu vào DTO `internalNote`.
- Đề xuất PV: `{ applicationIds, startAt, endAt, locationOrLink }`. ID trong batch phải duy nhất. Các khung giờ phải kết thúc sau bắt đầu, cùng ngày UTC+7; điều kiện ≥48h và trùng lịch SV được kiểm tra bằng giờ server/store.
- PATCH PV: SV dùng `CONFIRM` hoặc `REQUEST_RESCHEDULE` + `reason` ≥10 ký tự. ĐV dùng `COMPANY_RESCHEDULE` + `resolution: 'KEEP'` + `companyResponseNote?`, hoặc `resolution: 'REPLACE'` + `newStartAt`, `newEndAt`, `newLocationOrLink`, `reason` không trắng; `RECORD_RESULT` + `result`, `evaluatorComment?`. Thay ca là một giao dịch: ca cũ `CANCELLED`, tạo ca mới `PROPOSED`; giữ số lần đề nghị đổi theo **đơn**, không reset theo ca mới.
- `UpdateInterviewData`: `{ interview, replacementInterview }`; giữ nguyên ca hoặc ghi kết quả thì replacement là `null`; thay ca trả ca cũ đã hủy và ca mới. Response cho SV dùng projection `StudentInterviewItem`, không trả `evaluatorComment`.
- Gửi lời mời: `{ applicationIds, expiresAt, message? }`. `SendInvitationsData` gồm `invitations` và `overCapacityWarning`: mảng `{ positionId, pendingInvitations, remainingSlots }` cho các tin có số lời mời chờ (kể cả batch mới) vượt chỗ còn lại; `[]` nếu không cảnh báo. Không giữ chỗ lúc gửi.
- PATCH lời mời: SV `ACCEPT` / `DECLINE` (`reason?`); ĐV `REVOKE` + lý do không trắng / `EXTEND` + `newExpiresAt`. `RespondInvitationData` trả `{ invitation, placement }`; chỉ `ACCEPT` thành công có placement, các action khác là `null`.
- `GET /api/applications` trả `{ applications, interviews, invitations, placements }` trong cùng phạm vi quyền, giúp FE đọc toàn bộ tiến độ mà không cần suy đoán các GET endpoint khác. SV chỉ thấy dữ liệu của mình, bỏ `internalNote` và `evaluatorComment`; ĐV chỉ thấy dữ liệu của công ty mình, loại hoàn toàn NV2 `WAITING` và bỏ `priority` khỏi mọi đơn. Admin dùng view đầy đủ. **Lọc quyền trước khi đếm**, query không thể mở rộng phạm vi danh tính.
- `AdminOverviewSummary` gồm `period`, `totalStudents`, `counts`, `students`, `availablePositions` (cùng đợt, `OPEN/EXPIRED/CLOSED`, còn chỗ). Tổng hợp bắt đầu từ tập SV của đợt; ưu tiên `PLACED` nếu có placement hiệu lực. Mỗi SV xuất hiện đúng một lần, bộ đếm phải khớp danh sách.
- Đọc tin chi tiết áp dụng cùng quyền hiển thị như danh sách; SV không được đọc tin nháp/chờ duyệt qua URL. Số chỗ trống = `quota - activePlacementsCount` với tin đầy đủ.
- Batch đề xuất PV/gửi lời mời kiểm tra toàn bộ rồi commit nguyên tử; có bản ghi lỗi thì không ghi một phần. Client tải lại danh sách/overview sau mutation để nhận đầy đủ cascade.
- Notifications chỉ trả/đánh dấu thông báo của danh tính hiện tại. Header role/id là cơ chế mô phỏng cho lab; triển khai thực tế phải lấy danh tính từ phiên đăng nhập đã xác minh.

### Phân chia validation

Zod dùng strict objects để chặn field ngoài contract, enum sai, thiếu trường, trùng NV1/NV2, ID batch trùng và khung giờ đảo ngược. Zod không thay thế kiểm tra role/owner, dữ liệu liên kết, thời gian server, state transition, snapshot CV và khóa giao dịch ở backend (#4–#10).

HTTP 400: `BAD_REQUEST`, `VALIDATION_ERROR`; 401: `UNAUTHORIZED`; 403: `UNAUTHORIZED_ROLE` (thiếu/sai role, theo #4), `FORBIDDEN` (sai chủ thể/quyền); 404: `NOT_FOUND`; 409: `CONFLICT_DUPLICATE_SUBMISSION`, `CONFLICT_INTERVIEW_OVERLAP`, `CONFLICT_SLOT_FULL`, `CONFLICT_INVALID_TRANSITION`, `ACTIVE_PLACEMENT_EXISTS` (hủy tin đang có placement), `DEADLINE_PASSED`; 500: `INTERNAL_ERROR`. Lỗi 500 không trả stack hoặc dữ liệu nội bộ. Phản hồi conflict không làm lộ dữ liệu công ty khác.

---

## 3. Ranh giới Sở hữu File Tuyệt đối (Strict 5-Member Ownership)

> **Quy tắc:** Mỗi thành viên chỉ tạo và chỉnh sửa đúng các đường dẫn được giao để đảm bảo không xung đột merge khi làm song song.

- **Meo (`#2`, `#3`, `#17`):**
  - `docs/product/ojt-application-placement-prd.md`
  - `docs/architecture/ojt-application-placement-design.md`
  - `shared/contracts/ojt-contract.ts`
  - `shared/seed/ojt-seed-data.ts`
  - `e2e/contract-verification.spec.ts` (#17)
  - Hỗ trợ nghiệm thu #2/#3: `shared/tests/ojt-contract.test.mjs`, root `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore`, `README.md` (không sửa package/config riêng của FE/BE)
- **Tiến (`#4`, `#5`, `#6`):**
  - `backend/package.json`, `backend/tsconfig.json`, `backend/src/core/app.ts`, `backend/src/core/server.ts`, `backend/src/middleware/auth-role.ts`, `backend/src/middleware/error-handler.ts`
  - `backend/src/store/ojt-database.ts`, `backend/src/services/time-lifecycle.service.ts`
- **Hoàng (`#7`, `#8`, `#9`, `#10`):**
  - `backend/src/routes/positions.routes.ts`, `backend/src/routes/applications.routes.ts`, `backend/src/routes/interviews-invitations.routes.ts`, `backend/src/routes/admin-placements.routes.ts`, `backend/src/__tests__/api-endpoints.test.ts`
- **Micheal (`#11`, `#12`, `#13`):**
  - `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/index.html`
  - `frontend/src/api/ojt-client.ts`
  - `frontend/src/main.tsx`, `frontend/src/shell/AppShell.tsx`, `frontend/src/shell/RoleSwitcher.tsx`
  - `frontend/src/components/overview/HeroOverviewBanner.tsx`, `frontend/src/components/filter/PositionFilterBar.tsx`
- **Win (`#14`, `#15`, `#16`):**
  - `frontend/src/components/cards/PositionCardGrid.tsx`, `frontend/src/components/cards/ApplicationStatusCards.tsx`
  - `frontend/src/components/modal/PositionDetailModal.tsx`, `frontend/src/components/modal/WorkflowActionModal.tsx`
  - `frontend/src/components/feedback/LoadingSkeleton.tsx`, `frontend/src/components/feedback/ErrorRetryBanner.tsx`, `frontend/src/__tests__/components.test.tsx`

Ma trận này giữ nguyên đường dẫn của sprint #18. Quyết định bổ sung của contract #2: Tiến đăng ký GET periods và notifications trong `backend/src/core/app.ts` (các endpoint hỗ trợ trước đây chưa được giao file); không tạo route file mới thuộc Hoàng. Đây là phân công trong tài liệu, chưa triển khai backend trong #2/#3.

## 4. Seed dùng chung và nghiệm thu

`INITIAL_OJT_SEED` được parse bởi `OjtSeedDatasetSchema` khi import. Luôn tạo mutable store qua `createFreshSeedClone()`, không sửa trực tiếp baseline. `OJT_SEED_NOW = 2026-12-01T09:00:00+07:00` là giờ cố định cho mock/test lifecycle; không đổi deadline dựa theo `Date.now()` và không ghi đè đồng hồ của server chạy thật.

Baseline có 2 đợt, 6 SV thuộc KTPM/ATTT/AI, 3 công ty, 6 tin, 7 đơn, 2 ca PV, 2 lời mời, 1 placement và 4 thông báo. Đợt active có NOT_APPLIED=2, IN_PROGRESS=2, PLACED=1, AWAITING_SCHOOL=1. Đợt cũ không có placement/hồ sơ ứng tuyển lịch sử; không suy luận rằng mọi SV đều thuộc đợt cũ. CV URL là placeholder của mock, không phải file PDF đã upload.

Node.js ≥24, chạy từ root: `npm ci`, `npx tsc --noEmit --strict`, `npm test` (hoặc `npm run check`). TypeScript kiểm tra `shared/**/*.ts`; test dùng `node:test` và native TypeScript stripping, không cần thêm test framework. FE dùng bundler phải bật `allowImportingTsExtensions` với `noEmit` khi import shared source `.ts`; backend biên dịch để emit cần cấu hình `rewriteRelativeImportExtensions` tương ứng.

Kiểm tra bao gồm payload theo action, quyền riêng tư DTO, REST envelope, runtime validation toàn seed, foreign keys/snapshot/ngành/chỗ, tổng trạng thái AC-ADM-03 và clone độc lập. Khóa slot, cascade và HTTP integration thuộc backend/#17; không coi test contract là bằng chứng đã triển khai các phần đó.
