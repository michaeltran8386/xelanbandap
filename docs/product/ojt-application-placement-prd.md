# PRD: Quản lý Ứng tuyển & Xác nhận Vị trí OJT (OJT Application & Placement Management)

- **Sprint:** #18 (5-Lane Parallel Delivery)
- **Owner:** Meo (Product Manager & Contract Architect)
- **Nguồn đặc tả gốc:** [OJT_Requirements_Specification.md](../../OJT_Requirements_Specification.md) (v1.1)
- **Múi giờ chuẩn:** `Asia/Ho_Chi_Minh (UTC+7)` — mọi kiểm tra hạn sử dụng giờ máy chủ (`BR-GEN-001`, `BR-GEN-002`).

---

## 1. Mục tiêu sản phẩm & Actor

Hệ thống số hóa toàn bộ quy trình thực tập doanh nghiệp (OJT) theo từng đợt tuyển:
1. **Sinh viên (`STUDENT` / SV):**
   - Xem đợt OJT đang diễn ra, lọc vị trí theo ngành (`KTPM`, `ATTT`, `AI`), hạn nộp, số ngày còn lại, hình thức làm việc (`ONSITE`, `HYBRID`, `REMOTE`) và từ khóa.
   - Nộp tối đa **1 lần mỗi đợt** gồm **NV1 (bắt buộc)** và **NV2 (tùy chọn)** trong một giao dịch nguyên tử (`BR-APP-004`, `BR-APP-008`), đóng băng hồ sơ + CV PDF tại thời điểm nộp (`snapshot`, `BR-APP-003`).
   - Không được sửa hoặc rút đơn sau khi nộp (`BR-APP-009`).
   - Xác nhận hoặc đề nghị đổi ca phỏng vấn (tối đa 1 lần/đơn, trước giờ bắt đầu ≥ 24h, `BR-INT-007`).
   - Phản hồi lời mời (`ACCEPTED` / `DECLINED`) trước hạn trả lời (`BR-INV-004`, `BR-INV-006`).
2. **Đơn vị tiếp nhận (`COMPANY` / ĐV):**
   - Tạo, gửi duyệt, sửa, đóng sớm, gia hạn/mở lại hoặc hủy tin tuyển dụng (`Position`).
   - Xem danh sách đơn đã kích hoạt (ẩn hoàn toàn đơn NV2 ở trạng thái `WAITING`, `BR-APP-010`).
   - Đề xuất lịch phỏng vấn (cách hiện tại ≥ 48h, kiểm tra trùng lịch SV `BR-INT-004`), xử lý đề nghị đổi ca, ghi kết quả (`PASS` / `FAIL` / `ABSENT`).
   - Gửi/gia hạn/thu hồi lời mời (`Invitation`, hạn 24h–7 ngày) và hủy xác nhận vị trí nguồn lời mời nếu cần (`BR-PLC-004`).
3. **Admin Nhà trường (`ADMIN`):**
   - Quản lý đợt OJT (`OjtPeriod`), duyệt hoặc từ chối tin tuyển dụng (`PENDING_APPROVAL` → `OPEN` / `REJECTED`).
   - Theo dõi 4 nhóm trạng thái SV theo đợt (`NOT_APPLIED`, `IN_PROGRESS`, `PLACED`, `AWAITING_SCHOOL`) đảm bảo tổng bằng `totalStudents` (`AC-ADM-03`).
   - Phân bổ trực tiếp SV ở trạng thái `AWAITING_SCHOOL` (hoặc `NOT_APPLIED` sau khi đợt kết thúc tuyển) vào vị trí còn chỗ (`SCHOOL_ALLOCATION`, `BR-PLC-006`, `BR-PLC-008`).

---

## 2. Vòng đời thực thể & Bất biến hệ thống

### 2.1 Năm vòng đời độc lập (`BR-4.7`)
1. **Position (`PositionStatus`):** `DRAFT` → `PENDING_APPROVAL` → `OPEN` / `REJECTED` → `EXPIRED` / `CLOSED` / `FILLED` / `CANCELLED`.
2. **Application (`ApplicationStatus`):** `WAITING` (chỉ NV2) / `SUBMITTED` → `INTERVIEWING` → `PASSED` → `OFFERED` → `ACCEPTED` / `REJECTED` / `UNSUCCESSFUL` / `VOIDED`.
3. **Interview (`InterviewStatus`):** `PROPOSED` → `RESCHEDULE_REQUESTED` / `CONFIRMED` → `COMPLETED` / `CANCELLED`.
4. **Invitation (`InvitationStatus`):** `PENDING` → `ACCEPTED` / `DECLINED` / `EXPIRED` / `REVOKED` / `INVALIDATED`.
5. **Placement (`PlacementStatus`):** `ACTIVE` (`INVITATION` | `SCHOOL_ALLOCATION`) → `CANCELLED` (chỉ áp dụng với nguồn `INVITATION`).

### 2.2 Trạng thái suy diễn của Sinh viên theo đợt (`StudentPeriodStatus`)
- `NOT_APPLIED`: Chưa nộp đơn nào trong đợt và chưa có `Placement` `ACTIVE`.
- `IN_PROGRESS`: Có ít nhất 1 đơn chưa kết thúc (bao gồm NV2 `WAITING`).
- `PLACED`: Có đúng 1 `Placement` `ACTIVE` trong đợt.
- `AWAITING_SCHOOL`: Đã nộp đơn, mọi đơn đã kết thúc không thành công, và chưa có `Placement` `ACTIVE`.
- **Bất biến (`AC-ADM-03`):** `NOT_APPLIED + IN_PROGRESS + PLACED + AWAITING_SCHOOL === totalStudents`.

### 2.3 Bất biến nguyên tử & Dây chuyền
- **NV2 Cascade (`BR-APP-011`..`014`):** Khi NV1 kết thúc `REJECTED` hoặc `UNSUCCESSFUL` (trừ `PLACEMENT_CANCELLED`), nếu NV2 đang `WAITING` và tin NV2 còn `OPEN`, chưa quá hạn và còn chỗ → NV2 tự động chuyển `SUBMITTED`; ngược lại NV2 chuyển `VOIDED`.
- **Atomic Slot Lock (`BR-INV-004`, `BR-INV-009`):** Khi SV nhận lời mời, hệ thống khóa bản ghi vị trí, kiểm tra `activePlacements < quota`, tạo `Placement` `ACTIVE`, hủy NV2 `WAITING` (`NV1_ACCEPTED`), và nếu `activePlacements === quota` thì chuyển tin sang `FILLED` đồng thời vô hiệu hóa toàn bộ lời mời/đơn còn lại của tin đó.

---

## 3. Phân rã Giao hàng Song song 5 Luồng (5-Lane Parallel Delivery)

| Owner | Issues | Phạm vi trách nhiệm |
| --- | --- | --- |
| **Meo** | #2, #3, #17 | Single-source-of-truth TypeScript/Zod contracts, PRD/Architecture docs, Deterministic Seed Data, QA Traceability Gate |
| **Tiến** | #4, #5, #6 | Express core, Role Auth middleware, Error handler, Transactional OJT Store, Atomic Slot Lock, NV2 Cascade, Server Time Lifecycle |
| **Hoàng** | #7, #8, #9, #10 | REST API endpoints (Positions, Applications, Interviews, Invitations, Admin Allocation/Reporting) & Backend API tests |
| **Micheal** | #11, #12, #13 | Vite/Tailwind setup, Typed `ojtApiClient` with seed fallback, `AppShell`, `RoleSwitcher`, Notification Center, `HeroOverviewBanner`, `PositionFilterBar` |
| **Win** | #14, #15, #16 | `PositionCardGrid`, `ApplicationStatusCards`, `PositionDetailModal`, NV1+NV2 Review Drawer, Interview/Offer Action Modal, Loading/Error UI & Component tests |

## 4. Ma trận REST API đầy đủ

Contract dùng chung: [TypeScript/Zod](../../shared/contracts/ojt-contract.ts).
Mọi response dùng `ApiSuccessResponse<T>` hoặc `ApiErrorResponse`.
Chi tiết payload, phân quyền, HTTP status và hành động nằm trong
[Architecture](../architecture/ojt-application-placement-design.md#2-ma-trận-rest-api-endpoints).
Bảng dưới đồng bộ method/path với issues #4, #7–#10; `All` là ba role đã xác thực.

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

## 5. Ranh giới file của 5 thành viên

Chỉ owner được sửa file của lane mình; không thêm file vào lane khác.
Đường dẫn dưới đây đồng bộ với sprint #18; root tooling bổ sung chỉ phục vụ #2/#3.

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

## 6. Điều kiện bàn giao #2 và #3

- #2: export enum và Zod schema cho đủ 5 vòng đời, `StudentPeriodStatus`, DTO,
  payload theo action và REST envelope; không dùng `any` trong exported signatures.
- #2: Zod kiểm tra cấu trúc; backend kiểm tra trạng thái hiện tại, owner, thời gian
  server và transaction. SV không thấy ghi chú ĐV/nhận xét PV; ĐV không thấy NV2
  WAITING, priority hay dữ liệu công ty khác.
- #3: baseline được runtime-validate khi import; có tối thiểu 2 đợt, 6 SV, 3 công ty,
  6 tin (OPEN, PENDING_APPROVAL, EXPIRED, FILLED), NV1/NV2, PV, lời mời, placement.
- #3: ở đợt active, 2 NOT_APPLIED + 2 IN_PROGRESS + 1 PLACED + 1 AWAITING_SCHOOL = 6 SV.
  `createFreshSeedClone()` tách mọi mảng/object lồng nhau giữa các lần chạy test.
- Chạy `npm ci`, `npx tsc --noEmit --strict`, `npm test` từ root trên Node.js ≥24.
  Seed dùng `OJT_SEED_NOW` khi mock/test; server thật vẫn dùng đồng hồ server.
- Đọc ma trận transition đầy đủ ở [SRS mục 4](../../OJT_Requirements_Specification.md#4-vòng-đời-thực-thể-04-entity-lifecycles).
  Sơ đồ tóm tắt ở mục 2 không cho phép bỏ qua trạng thái hoặc điều kiện trong SRS.
- Ngoài phạm vi #2/#3: hiện thực API/UI, khóa slot, scheduler/cascade, email,
  upload/download CV và E2E #17. Không được báo những phần này đã hoàn thành chỉ vì shared test pass.
