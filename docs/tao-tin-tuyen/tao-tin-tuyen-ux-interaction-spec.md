# Đặc tả UX Interaction Flow — Tạo tin tuyển dụng (Đơn vị tiếp nhận & Admin)

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.0 — **Đã duyệt luồng tương tác** (02/12/2026); wireframe low-fi đã vẽ, chưa làm visual hi-fi |
| Ngày | 02/12/2026 |
| Phạm vi | **Tạo tin tuyển dụng** — ĐV tạo, lưu nháp, gửi duyệt, sửa tin; Admin duyệt (có hộp xác nhận) / từ chối kèm lý do |
| Tài liệu cùng luồng | [tao-tin-tuyen-activity-flowchart.drawio](tao-tin-tuyen-activity-flowchart.drawio) — Activity UML + Flowchart nghiệp vụ · [tao-tin-tuyen-interaction-flow.drawio](tao-tin-tuyen-interaction-flow.drawio) — Deliverable B (trang B2, B3) · [tao-tin-tuyen-wireframes.drawio](tao-tin-tuyen-wireframes.drawio) — wireframe low-fi W07–W11 |
| Luồng còn lại | [../gui-cv/gui-cv-ux-interaction-spec.md](../gui-cv/gui-cv-ux-interaction-spec.md) |
| Nguồn có thẩm quyền | [SRS v1.1](../../OJT_Requirements_Specification.md) · [PRD](../product/ojt-application-placement-prd.md) · [Contract](../../shared/contracts/ojt-contract.ts) · Backend `ojt-database.ts`, `positions.routes.ts`, `applications.routes.ts` · Frontend `frontend/src/**` · [DESIGN/](../../DESIGN/) |

> Tài liệu này được tách từ bản đặc tả gộp hai luồng. Mã bước, mã màn hình, `UX-Dxx`, `OQ-xx` giữ nguyên số của bản gộp; những mục dùng chung cho cả hai luồng (khung ứng dụng SH-00, trạng thái đợt, ánh xạ lỗi chung…) có mặt ở cả hai tài liệu. Tham chiếu tới mục của luồng kia (vd. DV-02, SV-05) xem tài liệu ở dòng "Luồng còn lại".

> **Quyết định đã chốt liên quan (02/12/2026):**
> OQ-02 — **"Quyền lợi" là trường tùy chọn** khi lưu nháp và khi gửi duyệt, theo SRS §2.2-B. Contract cần sửa cho khớp (xem UX-D27).
>
> OQ-03 — **ĐV được sửa tin đang Chờ duyệt.** Khi lưu thay đổi, tin rời hàng chờ của Admin và **về Nháp** (SRS FR-POS-003 ALT). Backend cần đổi theo (xem UX-D28).
>
> OQ-04 — **Trạng thái đợt chỉ tính theo thời gian máy chủ** (SRS §2.2-A1), không dùng cờ `isActive`:
> - *Sắp diễn ra:* now < `startAt`.
> - *Đang diễn ra:* `startAt` ≤ now < `endAt`.
> - *Đã kết thúc:* now ≥ `endAt`.
>
> SV chỉ nộp được khi đợt Đang diễn ra. ĐV đăng tin được khi đợt Sắp hoặc Đang diễn ra. Backend cần đổi theo (xem UX-D29).
>
> OQ-17 — **Các đợt không được chồng khung thời gian.** Hai khung chỉ được chạm mép (`endAt` của đợt trước = `startAt` của đợt sau), vì khung tính theo nửa khoảng [`startAt`, `endAt`). Vì vậy tại mỗi thời điểm có **tối đa một** đợt Đang diễn ra. Đây là **quy tắc nghiệp vụ mới**, cần bổ sung vào SRS (xem UX-D30).

**Mục lục**
0. Phương pháp & quy ước
1. Phân tích hành trình hiện tại
2. A. User Journey Map
3. B. Detailed Interaction Flow
4. C. Screen-by-Screen UX Specification
5. D. Interaction State Matrix
6. E. UX Decision Log
7. F. Open Questions
8. Phụ lục — Ánh xạ mã lỗi API → thông điệp người dùng

---

## 0. Phương pháp & quy ước

### 0.1 Kỹ năng đã dùng

| Kỹ năng | Tình trạng | Áp dụng trong tài liệu |
|---|---|---|
| Interaction Design | Đã cài trong máy, đã nạp | Mô hình Trigger → Rules → Feedback → Loops; ma trận trạng thái; kiểm tra excise; chỉ dùng hộp xác nhận cho thao tác không hoàn tác được |
| Journey (ghaida/intent) | **Chưa cài.** Chỉ đọc làm tài liệu tham khảo | Entry point, mô hình tư duy, nhánh rẽ và khôi phục, lưu/tiếp tục, các biến thể theo người dùng |
| UX Usability Foundations (hueyexe) | **Chưa cài.** Chỉ đọc làm tài liệu tham khảo | Sáu câu hỏi khả dụng; nhãn nút mô tả hành động; không khóa nút mà không giải thích; không bắt người dùng làm lại từ đầu |
| Accessibility Inclusive Design (hueyexe) | **Chưa cài.** Chỉ đọc làm tài liệu tham khảo | Ưu tiên phần tử native; nhãn luôn hiển thị; quản lý focus; thông báo loading/kết quả cho trình đọc màn hình; không truyền đạt chỉ bằng màu |

### 0.2 Quy ước mã

| Tiền tố | Ý nghĩa |
|---|---|
| `SH-00` | Khung ứng dụng (header, chọn đợt, đồng hồ máy chủ, chuông thông báo) dùng chung |
| `SV-01..06` | Màn hình / bề mặt của Sinh viên |
| `DV-01..04` | Màn hình / bề mặt của Đơn vị tiếp nhận |
| `AD-01..03` | Màn hình / bề mặt của Admin |
| `CV-xx` | Bước tương tác luồng **Gửi CV** · `CV-Pxx` là nhánh hồ sơ |
| `TT-xx` | Bước tương tác luồng **Tạo tin tuyển dụng** (ĐV) |
| `DT-xx` | Bước tương tác luồng **Duyệt tin** (Admin) |
| `UX-Dxx` | Quyết định UX (mục E) · `OQ-xx` Câu hỏi mở (mục F) |

**Thời gian:** mọi mốc hạn hiển thị theo **giờ Việt Nam (UTC+7)** và so sánh với **giờ máy chủ** (`serverTime` trong mọi response, BR-GEN-001/002). Giao diện không dùng đồng hồ của trình duyệt để quyết định một hành động có hợp lệ hay không. Đồng hồ trình duyệt chỉ dùng cho hiển thị đếm ngược.

**Ngôn ngữ của các mẫu phản hồi:**

| Mẫu | Dùng khi |
|---|---|
| **Inline validation** | Lỗi gắn với một trường hoặc một lựa chọn cụ thể |
| **Error summary** (hộp lỗi đầu form) | Có từ 2 lỗi trở lên khi gửi form dài |
| **Banner** (trong trang, `role=alert`/`status`) | Trạng thái cấp trang: lỗi tải, đợt không nhận đơn, kết quả nộp |
| **Toast** (`role=status`, 6 giây, có nút đóng) | Xác nhận một thao tác có thể đảo ngược hoặc không cần chú ý lâu |
| **Modal** (`<dialog>`) | Bước cần tập trung và có hệ quả không đảo ngược được (nộp nguyện vọng) |
| **Drawer** (bên phải) | Xem / xử lý từng mục trong một hàng chờ mà không mất ngữ cảnh danh sách |
| **Confirmation dialog** | Chỉ khi thao tác không hoàn tác được hoặc có nguy cơ mất dữ liệu |
| **Skeleton** | Tải nội dung, giữ nguyên bố cục |
| **Empty state** | Không có dữ liệu. Luôn kèm hướng dẫn và một hành động tiếp theo |

---

## 1. Phân tích hành trình hiện tại

### 1.1 Hiện trạng UI so với yêu cầu

| # | Phát hiện (đã đối chiếu code) | Nguồn | Ảnh hưởng |
|---|---|---|---|
| H-09 | **ĐV chưa có màn tạo / sửa / gửi duyệt tin.** API đã có (`POST`/`PATCH /api/positions`) | Tab "Quản lý tin & Ứng viên" chỉ có lưới và thẻ đơn | Phải thiết kế mới (DV-01..04) |
| H-10 | **Admin chưa có màn duyệt tin.** API `APPROVE`/`REJECT` đã có | Tab "Duyệt tin & Phân bổ SV" | Phải thiết kế mới (AD-01..03) |
| H-11 | `POST /api/positions` **không có idempotency**. Bấm "Lưu nháp" hai lần có thể tạo hai tin | `createPosition` | Phải chặn ở UI (UX-D14) |
| H-12 | Lỗi Zod trả `details.issues[].path`, ánh xạ được vào từng trường. Lỗi nghiệp vụ (`AppError`) **không có trường hay vị trí liên quan** | `error-handler.ts` | Ánh xạ lỗi ở client (Phụ lục), đề xuất bổ sung `details` (OQ-06) |

### 1.3 Luồng "Tạo tin tuyển dụng" — ĐV và Admin

| Câu hỏi | Đơn vị tiếp nhận | Admin |
|---|---|---|
| **Mục tiêu** | Đăng một tin hợp lệ trong đợt để SV đúng ngành thấy và nộp | Duyệt nhanh, đúng quy tắc, có lý do khi từ chối |
| **Điểm vào** | Tab "Tin tuyển dụng" → "Tạo tin tuyển dụng"; mở lại tin Nháp; thông báo "Tin bị từ chối" → "Sửa & gửi lại" | Thông báo "Tin tuyển dụng mới chờ duyệt"; tab "Duyệt tin" → hàng chờ |
| **Ngữ cảnh** | Form dài (10 trường), soạn qua nhiều lần; 1 tài khoản / đơn vị (D-17); hạn nộp phải nằm trong khung đợt | Xử lý theo lô; có thể có hơn một người duyệt cùng lúc (OQ-08) |
| **Đường ngắn nhất** | Tạo tin → nhập đủ trường → "Gửi duyệt" (không cần lưu nháp trước) → về danh sách thấy "Chờ duyệt" | Mở hàng chờ → chọn tin → đọc trong drawer → "Duyệt & đăng tin" → drawer tự chuyển sang tin kế tiếp |
| **Điểm quyết định** | Lưu nháp hay gửi duyệt; chọn đợt; số chỗ; hạn nộp | Duyệt hay từ chối; nội dung lý do |
| **Đường thay thế** | Lưu nháp nhiều lần rồi gửi; sửa tin bị từ chối và gửi lại | Từ chối kèm lý do; tin quá hạn chỉ có thể từ chối |
| **Thất bại & khôi phục** | Thiếu trường hoặc hạn ngoài khung → hộp tóm tắt lỗi và lỗi inline, dữ liệu giữ nguyên; lỗi mạng → "Thử lại"; rời form khi chưa lưu → hộp thoại "Lưu nháp / Bỏ thay đổi / Ở lại" | Tin đã được người khác xử lý → làm mới hàng chờ; hạn đã qua → chỉ còn từ chối; lỗi mạng → "Thử lại" |
| **Thoát & tiếp tục** | "Lưu nháp" là cơ chế tiếp tục chính thức (lưu ở máy chủ). Tiếp tục từ DV-01 bằng "Tiếp tục chỉnh sửa" | Hàng chờ chính là trạng thái tiếp tục; rời đi rồi quay lại vẫn thấy các tin còn lại |

---

## 2. A. User Journey Map

### A.2 Đơn vị tiếp nhận — Tạo tin tuyển dụng

| Giai đoạn | 1. Bắt đầu | 2. Soạn tin | 3. Lưu / gửi duyệt | 4. Chờ duyệt | 5. Kết quả |
|---|---|---|---|---|---|
| **Hành động** | Mở danh sách tin, bấm tạo | Chọn đợt, nhập 10 trường, có thể qua nhiều phiên | Lưu nháp hoặc gửi duyệt | Theo dõi trạng thái | Đã duyệt → tin mở; bị từ chối → sửa & gửi lại |
| **Điểm chạm** | DV-01 | DV-02 | DV-02, toast | DV-01 (huy hiệu "Chờ duyệt") | Thông báo, DV-01, DV-02 (lý do ghim đầu form) |
| **Suy nghĩ** | "Đợt nào đang mở để đăng?" | "Trường nào bắt buộc? Hạn được đặt tới đâu?" | "Đã lưu chưa? Gửi rồi có sửa được không?" | "Bao giờ có kết quả?" | "Vì sao bị từ chối, sửa chỗ nào?" |
| **Điểm đau (dự kiến, chưa có UI)** | Không có màn tạo tin (H-09) | Hai mức bắt buộc khác nhau (nháp / gửi duyệt) dễ gây nhầm | Lưu trùng (H-11); mất dữ liệu khi rời trang | Không thấy tiến độ | Lý do bị tách khỏi form |
| **Cơ hội** | UX-D12, D16 | UX-D13 | UX-D14, D15, D17 | UX-D23 | UX-D22, D23 |

### A.3 Admin — Duyệt tin

| Giai đoạn | 1. Nhận việc | 2. Xem xét | 3. Quyết định | 4. Tiếp tục hàng chờ |
|---|---|---|---|---|
| **Hành động** | Thấy thông báo / số tin chờ | Đọc nội dung, kiểm tra hạn, ngành, số chỗ | Duyệt hoặc từ chối kèm lý do | Chuyển sang tin kế tiếp |
| **Điểm chạm** | SH-00 (chuông), AD-01 | AD-02 (drawer) | AD-02 | AD-02 tự chuyển tin, AD-01 |
| **Điểm đau (dự kiến, chưa có UI)** | Không có hàng chờ riêng (H-10) | Không biết tin đã quá hạn cho tới khi bị chặn | Lý do ≥ 10 ký tự bị máy chủ chặn mà không giải thích | Phải tự tìm tin tiếp theo; xung đột khi hai người cùng duyệt |
| **Cơ hội** | UX-D18 | UX-D19 | UX-D19, D20 | UX-D18, D21 |

---

## 3. B. Detailed Interaction Flow

Sơ đồ đầy đủ (happy path, nhánh rẽ, lỗi, khôi phục): **[tao-tin-tuyen-interaction-flow.drawio](tao-tin-tuyen-interaction-flow.drawio)** — trang B2 là Tạo tin (ĐV), trang B3 là Duyệt tin (Admin). Sơ đồ dùng ký hiệu ISO 5807: Terminator, Display (màn hình / nội dung hiển thị), Input (thao tác người dùng), Process (xử lý hệ thống), Decision, Connector. Mỗi nút mang Step ID tương ứng với bảng dưới.

### B.2 Tạo tin tuyển dụng — Đơn vị tiếp nhận

#### TT-01 · Mở danh sách tin
- **Màn hình:** DV-01 (tab "Tin tuyển dụng").
- **Hệ thống:** `GET /api/periods` + `GET /api/positions?periodId=` (ĐV chỉ thấy tin của mình, mọi trạng thái).
- **Hiển thị:**
  - Bộ lọc trạng thái dạng tab: `Tất cả · Nháp · Chờ duyệt · Bị từ chối · Đang mở · Đã kết thúc` (Hết hạn / Đã đóng / Đủ chỗ / Đã hủy), mỗi tab có số đếm.
  - Mỗi dòng: tiêu đề, đợt, trạng thái (nhãn chữ + màu), hạn nộp, "x/y chỗ", cập nhật lần cuối. Tin "Bị từ chối" hiện lý do ngay trong dòng (rút gọn 2 dòng, có `Xem thêm`).
  - Nút chính `Tạo tin tuyển dụng`.
- **Nhánh:** không có đợt nào "Sắp / Đang diễn ra" (`now < endAt`) → nút khóa kèm chú thích "Chưa có đợt OJT nào để đăng tin" (FR-POS-001).
- **Loading:** skeleton 5 dòng.
- **Empty:** "Bạn chưa có tin tuyển dụng nào trong đợt này." kèm nút `Tạo tin tuyển dụng`.
- **Error:** banner + `Thử lại`.
- **Hành động theo dòng:**
  - Nháp → `Tiếp tục chỉnh sửa`.
  - Bị từ chối → `Sửa & gửi lại`.
  - Chờ duyệt → `Xem chi tiết` (DV-04) và `Sửa tin` (mở DV-02 ở chế độ "Sửa tin chờ duyệt", TT-02).
  - Nháp đã từng gửi duyệt (rút về để sửa) → `Tiếp tục chỉnh sửa`, kèm chú thích trong dòng "Đã rút khỏi hàng chờ — cần gửi duyệt lại" để ĐV không quên gửi lại.
  - Đang mở / khác → `Xem chi tiết` (DV-04).

#### TT-02 · Mở form tạo tin
- **Màn hình:** DV-02, mở dạng view trong tab với breadcrumb `Tin tuyển dụng / Tạo tin mới` (UX-D12).
- **Hiển thị:** 4 nhóm trường, thứ tự theo cách ĐV nghĩ về một tin tuyển:
  1. **Đợt & tiêu đề**
     - `Đợt OJT` *(bắt buộc)*: select chỉ gồm đợt có `now < endAt`; mỗi option hiện khung "dd/mm – dd/mm". Mặc định là đợt đang diễn ra.
     - `Tiêu đề vị trí` *(bắt buộc)*.
  2. **Nội dung** — `Mô tả công việc`, `Yêu cầu` (cần khi gửi duyệt), `Quyền lợi` *(tùy chọn — nhãn ghi rõ "(tùy chọn)", không bao giờ báo lỗi bắt buộc)*. Đều là textarea tự giãn, có bộ đếm ký tự.
  3. **Điều kiện tuyển**
     - `Ngành áp dụng`: nhóm checkbox KTPM / ATTT / AI, cần ≥ 1.
     - `Số chỗ`: số nguyên ≥ 1, có nút +/−.
     - `Hạn nộp`: chọn ngày + chọn giờ, nhãn "(giờ Việt Nam, UTC+7)". Gợi ý bên dưới: "Trong khoảng [startAt] – [endAt] của đợt"; `min`/`max` được đặt theo khung này.
  4. **Hình thức & địa điểm** — radio `Tại văn phòng / Hybrid / Từ xa`; `Địa điểm làm việc`.
- **Nhãn bắt buộc hai mức (UX-D13):**
  - `*` cho trường bắt buộc kể cả khi lưu nháp (đợt, tiêu đề).
  - Chú thích "Cần khi gửi duyệt" cho các trường còn lại.
  - Đầu form có dòng giải thích hai mức này.
- **Thanh hành động dính đáy:** `Gửi duyệt` (chính), `Lưu nháp` (phụ), `Hủy` (văn bản). Bên trái có trạng thái lưu: "Chưa lưu" / "Đã lưu nháp lúc hh:mm" / "Có thay đổi chưa lưu".
- **Focus:** khi mở, focus vào `Đợt OJT`.
- **Biến thể "Sửa tin chờ duyệt"** (mở từ `Sửa tin` của một tin Chờ duyệt):
  - Tiêu đề trang `Sửa tin (Chờ duyệt)`.
  - Banner thông tin cố định đầu form (`role=note`): "Tin đang chờ Nhà trường duyệt. Khi bạn lưu thay đổi, tin sẽ **rời hàng chờ và về Nháp**. Bấm `Gửi duyệt` để đưa tin vào hàng chờ lại."
  - **Mở form không làm thay đổi trạng thái.** Tin chỉ về Nháp khi lưu thành công (TT-04 / TT-05). Nếu ĐV xem rồi rời đi mà không lưu, tin vẫn ở hàng chờ.
  - Không dùng hộp xác nhận: thao tác đảo ngược được bằng `Gửi duyệt`, và banner đã nói rõ hệ quả trước khi ĐV lưu (UX-D28).

#### TT-03 · Nhập liệu
- **Validation inline (khi rời ô, chỉ báo lỗi định dạng):**
  - Số chỗ không phải số nguyên ≥ 1.
  - Hạn nộp ≤ giờ máy chủ, hoặc ngoài khung đợt → "Hạn nộp phải sau [giờ máy chủ] và trong khung [start]–[end] của đợt" (BR-PER-002, BR-POS-002).
- **Không** báo "bắt buộc" khi người dùng mới đi qua ô trống. Lỗi "bắt buộc" chỉ hiện sau lần bấm `Gửi duyệt` đầu tiên; từ đó lỗi được cập nhật trực tiếp khi sửa.
- Mọi thay đổi chuyển trạng thái lưu sang "Có thay đổi chưa lưu".

#### TT-04 · Lưu nháp
- **Phần tử / thao tác:** `Lưu nháp` (hoặc `Ctrl+S`).
- **Validation client:** đợt + tiêu đề; nếu đã nhập hạn nộp thì hạn phải nằm trong khung đợt.
- **Hệ thống:**
  - Lần đầu → `POST /api/positions {action:'SAVE_DRAFT', …}`; nhận `id`, cập nhật URL/state sang chế độ sửa.
  - Các lần sau → `PATCH /api/positions/:id {action:'SAVE_DRAFT', …}` (UX-D14).
- **Loading:** nút "Đang lưu…"; cả hai nút hành động khóa tới khi có phản hồi (chặn gửi trùng).
- **Success:** trạng thái "Đã lưu nháp lúc hh:mm" + toast "Đã lưu nháp". Tiêu đề trang đổi thành `Sửa tin (Nháp)`. Ở lại form.
  - **Nếu tin trước đó đang Chờ duyệt:** toast đổi thành "Đã lưu nháp. Tin đã rời hàng chờ duyệt — bấm `Gửi duyệt` khi sẵn sàng." Banner đầu form đổi thành "Tin đã về Nháp, chưa được gửi duyệt lại."
- **Error:**
  - 409 `CONFLICT_INVALID_TRANSITION` khi tin **vừa đổi trạng thái** trong lúc ĐV đang sửa (vd. Admin đã duyệt hoặc từ chối) → banner "Tin vừa được Nhà trường [duyệt / từ chối] trong lúc bạn sửa. Thay đổi của bạn chưa được lưu." kèm nút `Xem trạng thái mới`. Nội dung đã nhập giữ nguyên trên màn hình để ĐV sao chép nếu cần.
  - Lỗi trường từ máy chủ (`details.issues`) → gắn vào trường.
  - `BAD_REQUEST` "deadline must be within the OJT period window" → lỗi inline ở `Hạn nộp`.
  - Lỗi mạng → banner đầu form "Chưa lưu được. Dữ liệu bạn nhập vẫn còn trên màn hình." + `Thử lại`.
- **Khôi phục:** dữ liệu form không bao giờ bị xóa khi lỗi.

#### TT-05 · Gửi duyệt
- **Phần tử / thao tác:** `Gửi duyệt`.
- **Validation client:** đủ trường bắt buộc (đợt, tiêu đề, mô tả, yêu cầu, ngành, số chỗ, hạn nộp, hình thức, địa điểm — **không gồm `Quyền lợi`**); ≥ 1 ngành; số chỗ ≥ 1; `giờ máy chủ < hạn nộp ≤ endAt`; đợt chưa kết thúc (BR-POS-002).
  - Có lỗi → **hộp tóm tắt lỗi** đầu form (`role=alert`, tiêu đề "Cần sửa N mục trước khi gửi duyệt", mỗi mục là liên kết tới trường) + lỗi inline. Focus chuyển vào hộp tóm tắt.
- **Hệ thống:** tin mới → `POST {action:'SUBMIT_APPROVAL'}`; tin đã có `id` (Nháp / Bị từ chối / **Chờ duyệt đang được sửa**) → `PATCH {action:'SUBMIT_APPROVAL'}`. Với tin Chờ duyệt, thao tác này lưu thay đổi và đưa tin vào hàng chờ lại; thời điểm gửi duyệt được tính lại (OQ-09).
- **Xác nhận:** không dùng hộp xác nhận (UX-D17).
- **Loading:** "Đang gửi…"; khóa các nút.
- **Success:** về DV-01, tab `Chờ duyệt`, dòng tin vừa gửi được làm nổi 3 giây, huy hiệu "Chờ duyệt"; toast "Đã gửi duyệt [tiêu đề]. Bạn sẽ nhận thông báo khi Nhà trường xử lý."
- **Error:**
  - 409 `DEADLINE_PASSED` → lỗi inline ở `Hạn nộp`.
  - 409 `CONFLICT_INVALID_TRANSITION` (tin không còn ở Nháp / Bị từ chối / Chờ duyệt, vd. Admin vừa duyệt) → banner "Tin vừa được Nhà trường [duyệt / từ chối] trong lúc bạn sửa. Thay đổi của bạn chưa được lưu." + `Xem trạng thái mới`. Nội dung đã nhập giữ nguyên.
  - Mạng → banner + `Thử lại`.

#### TT-06 · Rời form
- **Trigger:** `Hủy`, breadcrumb, đổi tab, đóng / tải lại trình duyệt khi trạng thái là "Có thay đổi chưa lưu".
- **Hiển thị:** DV-03 — confirmation dialog "Bạn có thay đổi chưa lưu" với 3 lựa chọn: `Lưu nháp` (chính), `Bỏ thay đổi`, `Ở lại`. Riêng `beforeunload` dùng hộp thoại mặc định của trình duyệt (UX-D15).
- **Không có thay đổi** → rời thẳng, không hỏi.
- **Tin Chờ duyệt:** chọn `Bỏ thay đổi` thì tin **vẫn ở hàng chờ**, không đổi trạng thái. Chọn `Lưu nháp` thì tin về Nháp như TT-04.

#### TT-07 · Nhận kết quả duyệt
- **Trigger hệ thống:** thông báo "Tin tuyển dụng đã được duyệt" hoặc "Tin tuyển dụng bị từ chối: [lý do]".
- **Hiển thị:** chuông có số chưa đọc. Click thông báo → mở đúng tin (UX-D23).
  - Đã duyệt → DV-04 "Đang mở".
  - Bị từ chối → DV-02 ở chế độ sửa, lý do **ghim đầu form** (`role=note`, tiêu đề "Nhà trường đã từ chối tin này", lý do, thời điểm) (UX-D22).
- **Tiếp theo:** sửa → `Gửi duyệt` (TT-05). Lý do vẫn hiện cho tới khi gửi lại thành công.

### B.3 Duyệt tin — Admin

#### DT-01 · Mở hàng chờ
- **Màn hình:** AD-01 (tab "Duyệt tin").
- **Hệ thống:** `GET /api/positions?status=PENDING_APPROVAL&periodId=`. Sắp theo thời điểm gửi cũ nhất trước (tạm dùng `updatedAt`, OQ-09).
- **Hiển thị:**
  - Bảng: tiêu đề, ĐV, đợt, hạn nộp (+ cờ "Quá hạn — không thể duyệt" khi `hạn ≤ giờ máy chủ`), ngành, số chỗ, gửi lúc.
  - Bộ lọc `Đợt`, `Đơn vị`.
  - Số đếm tin chờ duyệt cũng hiện trên tab.
- **Loading:** skeleton 5 dòng.
- **Empty:** "Không còn tin chờ duyệt. Bạn sẽ nhận thông báo khi có tin mới."
- **Error:** banner + `Thử lại`.

#### DT-02 · Xem chi tiết trong drawer
- **Phần tử / thao tác:** click dòng (hoặc Enter khi dòng được focus).
- **Hiển thị:** AD-02 — drawer bên phải (rộng 480 px; toàn màn hình trên mobile). Danh sách phía sau vẫn thấy; dòng đang mở được tô.
  - Nội dung: toàn bộ thông tin tin, ĐV, đợt + khung thời gian, hạn nộp so với giờ máy chủ.
  - Điều hướng `‹ Tin trước` / `Tin sau ›` và "x / N".
  - Hành động: `Duyệt & đăng tin` (chính), `Từ chối` (phụ, viền).
- **Nhánh:** `hạn ≤ giờ máy chủ` → `Duyệt & đăng tin` khóa, chú thích "Hạn nộp đã qua — chỉ có thể từ chối để ĐV cập nhật hạn" (BR-POS-003). Bấm `Từ chối` lúc này sẽ điền sẵn lý do "Hạn nộp đã qua, vui lòng cập nhật hạn nộp mới." (sửa được) (UX-D19).
- **Focus:** khi mở, focus vào tiêu đề drawer. `Esc` đóng drawer và trả focus về dòng.

#### DT-03 · Duyệt
- **Thao tác:** `Duyệt & đăng tin` → mở **hộp xác nhận AD-03** (UX-D20). Chưa gọi API ở bước này.
- **AD-03 hiển thị** (`role=alertdialog`, nằm trên drawer):
  - Tiêu đề "Duyệt và đăng tin này?"
  - Tóm tắt những gì sẽ xảy ra, dùng dữ liệu của chính tin: "[Tiêu đề] · [ĐV] sẽ **hiển thị ngay** cho SV ngành [KTPM, AI…] và nhận đơn tới [hạn nộp, giờ VN]. **Không thể hủy duyệt** sau khi đăng."
  - Nút `Duyệt & đăng tin` (chính) và `Hủy` (phụ).
- **Focus và bàn phím:**
  - Mở hộp → focus vào `Hủy`, để Enter vô tình không đăng tin.
  - `Esc` = `Hủy`.
  - Đóng hộp → focus trở về nút `Duyệt & đăng tin` trong drawer.
- **Nhánh:** `Hủy` → đóng hộp, ở lại drawer, không có thay đổi gì.
- **Hệ thống:** `Duyệt & đăng tin` trong hộp → `PATCH /api/positions/:id {action:'APPROVE'}`.
- **Loading:** nút trong hộp hiện "Đang duyệt…"; `Hủy`, `Esc` và cả hai nút trong drawer bị khóa.
- **Kết thúc hộp:** khi có phản hồi (thành công hay lỗi), hộp đóng, kết quả hiện ở drawer như dưới.
- **Success:**
  - Toast "Đã duyệt và đăng [tiêu đề]".
  - Dòng rời hàng chờ; số đếm giảm.
  - Drawer **tự chuyển sang tin kế tiếp** (UX-D18) và đọc "Đang xem tin x / N" qua `aria-live`. Hết tin → drawer đóng, hiện empty state.
- **Error:**
  - 409 `CONFLICT_INVALID_TRANSITION` → "Tin này không còn chờ duyệt — đã được xử lý hoặc ĐV đã rút về để sửa." Làm mới hàng chờ, chuyển tin kế tiếp (UX-D21, UX-D28).
  - 409 `DEADLINE_PASSED` → "Hạn nộp vừa qua — không thể duyệt." Chuyển drawer sang trạng thái DT-02 nhánh quá hạn.
  - Mạng → alert trong drawer + `Thử lại`. `Thử lại` gọi lại API ngay, **không hỏi xác nhận lần nữa** vì Admin đã xác nhận cho đúng tin này.

#### DT-04 · Từ chối
- **Thao tác:** `Từ chối` → bên trong drawer mở rộng vùng `Lý do từ chối` (textarea, focus tự động).
  - Bộ đếm "x / tối thiểu 10 ký tự".
  - Gợi ý nhanh dạng chip (chèn vào ô, sửa được): "Thiếu mô tả công việc", "Yêu cầu chưa rõ", "Hạn nộp chưa hợp lý".
  - Nút `Gửi từ chối` và `Hủy`.
- **Validation:** `Gửi từ chối` khóa cho tới khi lý do sau trim ≥ 10 ký tự (BR-POS-004); chú thích "Cần thêm N ký tự".
- **Hệ thống:** `PATCH {action:'REJECT', reason}`.
- **Success:** toast "Đã từ chối [tiêu đề]; ĐV sẽ nhận lý do." Dòng rời hàng chờ; chuyển tin kế tiếp.
- **Error:** như DT-03; lý do đã nhập được giữ nguyên.
- **Khôi phục:** `Hủy` thu vùng lý do lại (không hỏi xác nhận) và giữ nội dung đã gõ cho tới khi đổi tin.

---

## 4. C. Screen-by-Screen UX Specification

> Trạng thái chi tiết của từng điều khiển nằm ở **D. Interaction State Matrix**; mục này mô tả bố cục, phần tử và mẫu phản hồi.

### SH-00 · Khung ứng dụng (dùng chung)
- **Actor:** SV, ĐV, Admin. **Điều kiện vào:** đã đăng nhập (hiện là persona switcher, OQ-12).
- **Header (dính đầu trang):**
  - Logo + "OJT Placement Portal".
  - Select `Chọn đợt OJT`, mỗi option có nhãn trạng thái: "Đang diễn ra" / "Sắp diễn ra" / "Đã kết thúc".
  - Đồng hồ máy chủ "hh:mm dd/mm/yyyy · Giờ máy chủ UTC+7".
  - Chuông thông báo với số chưa đọc trong `aria-label`.
- **Thanh điều hướng theo vai trò:**
  - SV: `Đơn & Lịch của tôi`, `Tìm vị trí`, `Hồ sơ của tôi` (mới). Tab hồ sơ có chấm báo kèm chữ ẩn "chưa đủ" (`aria-label`) khi hồ sơ còn thiếu.
  - ĐV: `Tin tuyển dụng` (mới), `Ứng viên`.
  - Admin: `Duyệt tin` (có số đếm), `Phân bổ SV`.
  - Tab hiện tại có `aria-current="page"`.
- **Thông báo (popover):** danh sách thông báo; mỗi mục là một liên kết tới đối tượng (`entityType`/`entityId`), có nút `Đánh dấu đã đọc`. Popover vì là nội dung phụ, xem nhanh rồi quay lại việc chính. `Esc` đóng popover.
- **Skip link:** `Đến nội dung chính`.

### DV-01 · Tin tuyển dụng của tôi
- **Actor:** ĐV (chỉ thấy tin của mình). **Vào:** tab `Tin tuyển dụng`, thông báo. **Ra:** DV-02, DV-04.
- **Bố cục:**
  - Tiêu đề + `Tạo tin tuyển dụng` (phải).
  - Tab trạng thái có số đếm.
  - Danh sách dạng bảng (desktop) / thẻ (mobile).
  - Cột: Tiêu đề · Đợt · Trạng thái · Hạn nộp · Chỗ · Cập nhật · Hành động.
- **Mẫu phản hồi:** toast sau khi gửi duyệt; dòng mới được làm nổi; empty state có CTA.

### DV-02 · Form tạo / sửa tin
- **Dạng:** view đầy đủ trong tab (không dùng modal hay drawer vì form 10 trường cần không gian và soạn qua nhiều phiên).
- **Bố cục:** breadcrumb; tiêu đề (`Tạo tin mới` / `Sửa tin (Nháp)` / `Sửa tin (Bị từ chối)`); ghi chú lý do từ chối (nếu có); giải thích hai mức bắt buộc; 4 nhóm trường; thanh hành động dính đáy.
- **Mẫu phản hồi:**
  - *Inline* cho định dạng.
  - *Error summary* khi gửi duyệt (nhiều lỗi trong form dài).
  - *Trạng thái lưu* modeless ở thanh hành động.
  - *Toast* khi lưu nháp.
  - *Confirmation dialog* chỉ khi rời form có thay đổi chưa lưu.

### DV-03 · Hộp thoại thay đổi chưa lưu
- **Dạng:** confirmation dialog nhỏ (`role=alertdialog`).
- **Nội dung:** tiêu đề "Bạn có thay đổi chưa lưu"; mô tả "Lưu nháp để tiếp tục sau, hoặc bỏ các thay đổi này."; nút `Lưu nháp` (chính), `Bỏ thay đổi` (nguy hiểm, viền), `Ở lại` (văn bản).
- **Focus mặc định:** `Lưu nháp`. `Esc` = `Ở lại`.

### DV-04 · Chi tiết tin (chỉ đọc)
- **Bố cục:** thông tin tin + trạng thái + lịch sử trạng thái (tạo, gửi duyệt, duyệt / từ chối kèm lý do).
- **Hành động:** đã có trong các luồng vòng đời tin khác (đóng sớm, gia hạn, hủy), **ngoài phạm vi tài liệu này**.
- **Tin Chờ duyệt:**
  - Khối trạng thái "Đang chờ Nhà trường duyệt — gửi lúc [hh:mm dd/mm]".
  - Nút `Sửa tin` (phụ) mở DV-02 biến thể "Sửa tin chờ duyệt".
  - Chú thích ngay dưới nút: "Lưu thay đổi sẽ đưa tin về Nháp; bạn cần gửi duyệt lại." Cảnh báo đặt ở đây để ĐV biết hệ quả **trước khi** bấm (UX-D28).

### AD-01 · Hàng chờ duyệt tin
- **Actor:** Admin. **Vào:** tab `Duyệt tin`, thông báo. **Ra:** AD-02.
- **Bố cục:** tiêu đề "Tin chờ duyệt (N)"; bộ lọc đợt / ĐV; bảng như DT-01. Dòng quá hạn có cờ chữ "Quá hạn" + biểu tượng.
- **Mẫu phản hồi:** skeleton; empty state; toast sau mỗi quyết định.

### AD-02 · Drawer duyệt tin
- **Dạng:** drawer phải.
- **Lý do chọn drawer:** xử lý tuần tự nhiều mục, giữ hàng chờ trong tầm nhìn, quay lại danh sách nhanh.
- **Bố cục:**
  - Header: tiêu đề tin, ĐV, `x / N`, `‹ ›`, `✕`.
  - Thân: nội dung tin; khối "Kiểm tra nhanh" gồm hạn nộp so với giờ máy chủ, đợt, ngành, số chỗ.
  - Chân (dính): `Từ chối`, `Duyệt & đăng tin`; vùng lý do mở rộng ngay trong chân.

### AD-03 · Hộp xác nhận duyệt tin
- **Dạng:** confirmation dialog nhỏ (`role=alertdialog`, `aria-modal=true`) nằm trên AD-02.
- **Lý do dùng hộp xác nhận:** duyệt là thao tác **không hoàn tác được** (không có "bỏ duyệt") và có tác động ra ngoài (SV thấy tin ngay). Đây đúng là trường hợp nên hỏi xác nhận (UX-D20).
- **Nội dung:** tiêu đề; câu tóm tắt cụ thể (tiêu đề tin, ĐV, ngành, hạn nộp, "không thể hủy duyệt"); `Hủy` (focus mặc định), `Duyệt & đăng tin`.
- **Không có** tùy chọn "Không hỏi lại", để giữ đúng mục đích của bước xác nhận.
- **Từ chối không dùng hộp này:** việc nhập lý do đã là một bước chủ ý, và ĐV có thể sửa rồi gửi lại.
- **Focus:** giữ trong drawer (`aria-modal=true`); đóng thì trả về dòng.

---

## 5. D. Interaction State Matrix

| Thành phần | Default | Hover | Focus | Disabled | Loading | Error | Success | Click / điều hướng |
|---|---|---|---|---|---|---|---|---|
| Trường form tin (DV-02) | Nhãn luôn hiện, chú thích mức bắt buộc | — | Vòng focus | Không khóa (riêng `Đợt OJT` khóa khi tin đã có đơn, BR-POS-006) | — | Viền coral + biểu tượng + chữ lỗi dưới trường, `aria-invalid`, `aria-describedby` | Lỗi tự biến mất khi đã hợp lệ | — |
| `Hạn nộp` (ngày + giờ) | Gợi ý khung đợt | — | Vòng focus | — | — | "Hạn nộp phải sau [giờ máy chủ] và trong khung [..]" | — | `min`/`max` theo khung |
| `Lưu nháp` | Viền ink | Nền sky nhạt | Vòng focus | Khi đang lưu / gửi | "Đang lưu…" | Banner đầu form + `Thử lại` | Trạng thái "Đã lưu nháp lúc hh:mm" + toast | POST lần đầu, PATCH các lần sau |
| `Gửi duyệt` | Nền ink | Đậm hơn | Vòng focus | Khi đang lưu / gửi (**không** khóa khi form thiếu, để bấm vào thì hiện tóm tắt lỗi) | "Đang gửi…" | Error summary + inline | Về DV-01 + toast + làm nổi dòng | POST / PATCH `SUBMIT_APPROVAL` |
| Error summary | Ẩn | — | Nhận focus khi xuất hiện | — | — | Danh sách liên kết tới trường | Tự ẩn khi hết lỗi | Click liên kết → focus trường |
| Nhãn trạng thái tin | Chữ + màu (Nháp, Chờ duyệt, Bị từ chối, Đang mở…) | — | — | — | — | — | — | Không tương tác |
| Dòng hàng chờ (AD-01) | Bình thường; dòng quá hạn có cờ chữ | Nền nhạt | Vòng focus cả dòng | — | Skeleton dòng | — | Dòng rời đi kèm hiệu ứng thu gọn 220 ms (tắt khi `prefers-reduced-motion`) | Mở AD-02 |
| `Duyệt & đăng tin` (drawer) | Nền ink | Đậm hơn | Vòng focus | Hạn đã qua (kèm chú thích) / đang xử lý | — | Alert trong drawer theo mã lỗi | Toast + tự chuyển tin kế tiếp | Mở AD-03 (chưa gọi API) |
| Hộp xác nhận AD-03 | Tiêu đề + tóm tắt hệ quả; `Hủy` / `Duyệt & đăng tin` | Nút đậm hơn | Focus mặc định `Hủy`; focus bị giữ trong hộp | Khi đang duyệt: `Hủy` và `Esc` khóa | Nút chính "Đang duyệt…" | Hộp đóng; lỗi hiện ở drawer | Hộp đóng; toast + tự chuyển tin | `Duyệt & đăng tin` → PATCH `APPROVE`; `Hủy` / `Esc` → đóng, focus về drawer |
| `Từ chối` → vùng lý do | Nút viền | Nền nhạt | Vòng focus; mở vùng → focus textarea | Khi đang xử lý | `Gửi từ chối` "Đang gửi…" | Alert trong drawer, lý do giữ nguyên | Toast + tự chuyển tin | `Gửi từ chối` khóa tới khi đủ 10 ký tự |
| Toast | Góc dưới phải (desktop) / trên khay (mobile) | Dừng đếm giờ khi hover / focus | Nút `Đóng` / `Hoàn tác` tới được bằng Tab | — | — | Không dùng toast cho lỗi | Tự ẩn sau 6 giây | `Hoàn tác` khôi phục |
| Chuông thông báo | Số chưa đọc | Nền nhạt | Vòng focus | — | Skeleton danh sách | "Không tải được thông báo" + `Thử lại` | — | Popover; mục → điều hướng tới đối tượng |

---

## 6. E. UX Decision Log

| ID | Yêu cầu hiện có | Vấn đề / cơ hội | Giải pháp đề xuất | Lý do | Ảnh hưởng BR | Cần duyệt? |
|---|---|---|---|---|---|---|
| UX-D11 | — | Thông điệp lỗi kỹ thuật tiếng Anh (H-07) | Ánh xạ mã lỗi → thông điệp tiếng Việt kèm hành động khôi phục (Phụ lục) | Ngôn ngữ người dùng, chỉ rõ cách khôi phục | Không | Không |
| UX-D12 | FR-POS-001 | Chưa có UI tạo tin | Form đầy đủ dạng view trong tab, 4 nhóm trường, thanh hành động dính | Form dài, soạn qua nhiều phiên | Không | Không |
| UX-D13 | FR-POS-001 (nháp chỉ cần đợt + tiêu đề), BR-POS-002 | Hai mức bắt buộc dễ gây nhầm | `*` cho bắt buộc tuyệt đối; nhãn "Cần khi gửi duyệt" cho các trường còn lại; lỗi "bắt buộc" chỉ hiện sau lần gửi duyệt đầu tiên | Không làm phiền người đang soạn dở | Không | Không |
| UX-D14 | — | `POST` không có idempotency (H-11) | Khóa nút khi đang gửi; sau lần lưu đầu chuyển sang `PATCH` | Chặn tạo trùng tin | Không | Không |
| UX-D15 | — | Có thể mất dữ liệu khi rời form | Hộp thoại "Lưu nháp / Bỏ thay đổi / Ở lại" + `beforeunload` | Đúng trường hợp nên hỏi xác nhận: có nguy cơ mất dữ liệu | Không | Không |
| UX-D16 | FR-POS-001 (tiền điều kiện đợt), BR-PER-002 | API không lọc đợt; hạn nộp ngoài khung bị máy chủ chặn | Chỉ liệt kê đợt có `now < endAt`; `min`/`max` của hạn nộp theo khung; SV-01 khóa chọn NV khi đợt không nhận đơn (sửa H-08) | Phòng lỗi bằng ràng buộc đầu vào | Không; cách xác định đợt hợp lệ theo UX-D29 | **Đã duyệt** (02/12/2026, qua OQ-04) |
| UX-D29 | SRS §2.2-A1 (trạng thái đợt tính theo thời gian); **OQ-04 đã chốt** | Code dùng cờ `isActive` (`submitApplicationsAtomic`, `getActivePeriod`), có thể lệch với thời gian thật | (1) Mọi nơi hiển thị trạng thái đợt — select đợt ở SH-00, banner SV-01, select đợt ở DV-02 — đều tính từ `serverTime`, `startAt`, `endAt`. (2) SV-01 có trạng thái riêng cho Sắp diễn ra (xem trước + đếm ngược tới giờ mở) và Đã kết thúc. (3) Tự mở khóa khi tới `startAt`. **Cần đổi backend:** kiểm tra `startAt ≤ now < endAt` khi nộp đơn thay cho `isActive`; chọn đợt mặc định theo thời gian; `isActive` không còn quyết định hành vi (bỏ hoặc chỉ để tham khảo) | Đúng SRS; một nguồn sự thật duy nhất là đồng hồ máy chủ (BR-GEN-001/002) | Không đổi BR (làm đúng SRS); **đổi hành vi API và có thể đổi contract** (`isActive`) | **Đã duyệt** (02/12/2026); backend cần sửa |
| UX-D17 | FR-POS-002 | Có cần xác nhận khi gửi duyệt không | Không dùng hộp xác nhận | Gửi duyệt không xóa dữ liệu; Admin còn duyệt; có thể hủy tin | Không | Không |
| UX-D18 | FR-ADM-003 | Chưa có UI duyệt | Hàng chờ + drawer tự chuyển tin kế tiếp | Xử lý theo lô hiệu quả | Không | Không |
| UX-D19 | BR-POS-003 | Admin chỉ biết tin quá hạn khi bị chặn | Gắn cờ quá hạn trong hàng chờ; khóa `Duyệt` kèm lý do; điền sẵn lý do từ chối | Phòng lỗi, rút ngắn đường xử lý đúng | Không | Không |
| UX-D20 | FR-ADM-003 | Duyệt làm tin hiển thị ngay cho SV, không có thao tác "bỏ duyệt" | **Dùng hộp xác nhận AD-03** với tóm tắt cụ thể (tin, ĐV, ngành, hạn nộp, "không thể hủy duyệt"); focus mặc định vào `Hủy`; `Thử lại` sau lỗi mạng không hỏi lại. Từ chối **không** dùng hộp xác nhận | Thao tác không hoàn tác được và có tác động ra ngoài → đúng trường hợp cần xác nhận. Nội dung tóm tắt cụ thể giúp Admin đọc thật thay vì bấm OK theo thói quen | Không | **Đã duyệt** (02/12/2026): thêm hộp xác nhận |
| UX-D21 | — | Hai Admin có thể xử lý cùng một tin | 409 → thông báo "đã được xử lý", làm mới hàng chờ | Không để người dùng kẹt ở trạng thái cũ | Không | Không |
| UX-D22 | BR-POS-004, D-13 | Lý do từ chối bị tách khỏi chỗ sửa | Ghim lý do ở đầu DV-02 khi sửa tin bị từ chối | Nhìn là thấy, không phải nhớ | Không | Không |
| UX-D23 | BR-NTF-001 | Thông báo không dẫn tới đối tượng | Mỗi thông báo là liên kết tới tin / hàng chờ (dùng `entityType`/`entityId`) | Giảm số lần điều hướng | Không | Không |
| UX-D24 | — | Thời gian dễ bị hiểu nhầm theo múi giờ trình duyệt | Luôn ghi "giờ Việt Nam (UTC+7)"; hiển thị giờ máy chủ; mọi so sánh dùng `serverTime` | BR-GEN-001 | Không | Không |
| UX-D27 | SRS §2.2-B ("quyền lợi (tùy chọn)"); **OQ-02 đã chốt** | Contract bắt buộc `benefits` khi gửi duyệt, mâu thuẫn với SRS | Form DV-02 ghi `Quyền lợi (tùy chọn)`, không kiểm tra bắt buộc ở client. Khi để trống, SV-02 và AD-02 **ẩn** mục "Quyền lợi" (không hiện tiêu đề rỗng). **Cần sửa contract:** `benefits` thành `optional()` trong `SUBMIT_APPROVAL` | Đúng SRS (nguồn có thẩm quyền); không ép ĐV viết nội dung đệm | Không đổi BR; **đổi contract** để khớp SRS | **Đã duyệt** (02/12/2026); contract cần sửa trước khi làm DV-02 |
| UX-D30 | SRS D-01 (nhiều đợt), BR-PER-001; **OQ-17 đã chốt** | Khi trạng thái đợt tính theo thời gian (UX-D29), hai đợt chồng khung sẽ cùng "Đang diễn ra". SV sẽ không rõ đang nộp cho đợt nào, và có thể nộp ở cả hai đợt | **Quy tắc mới:** khung [`startAt`, `endAt`) của các đợt không được giao nhau; chạm mép được phép. Hệ quả UX trong phạm vi tài liệu: tại mỗi thời điểm có tối đa 1 đợt Đang diễn ra, nên đợt mặc định ở SH-00 / SV-01 / DV-02 luôn xác định được. **Ngoài phạm vi tài liệu nhưng bắt buộc:** màn quản lý đợt của Admin (FR-ADM-001) phải chặn khi tạo / sửa đợt chồng khung, với thông điệp inline ở ô thời gian: "Khung thời gian trùng với đợt [tên] ([dd/mm/yyyy hh:mm] – [dd/mm/yyyy hh:mm])" | Một đợt hiện hành duy nhất, giảm nhầm lẫn cho cả 3 vai trò | **Thêm BR** (đề xuất mã BR-PER-005) — cần cập nhật SRS §3.1 và Decision Log; backend cần kiểm tra khi tạo / sửa đợt; seed hiện tại (W49: 15/11–31/12/2026, Fall 2026: 01/08–15/10/2026) không chồng khung | **Đã duyệt** (02/12/2026); SRS cần cập nhật |
| UX-D28 | SRS FR-POS-003 ALT ("Chờ duyệt khi sửa → về Nháp"); **OQ-03 đã chốt** | Code giữ `PENDING_APPROVAL` khi `EDIT` và chỉ cho `SAVE_DRAFT` / `SUBMIT_APPROVAL` từ Nháp / Bị từ chối; ĐV có thể quên gửi duyệt lại sau khi rút tin | (1) DV-04 có `Sửa tin` cho tin Chờ duyệt, cảnh báo hệ quả **trước** khi bấm. (2) Mở form không đổi trạng thái; chỉ lưu thành công mới đưa tin về Nháp. (3) Banner + toast + chú thích ở DV-01 nhắc "cần gửi duyệt lại". (4) Không dùng hộp xác nhận vì đảo ngược được bằng `Gửi duyệt`. (5) Admin gặp 409 → thông điệp nêu cả khả năng "ĐV đã rút về". **Cần đổi backend:** cho `PATCH SAVE_DRAFT` từ `PENDING_APPROVAL` → `DRAFT`, `PATCH SUBMIT_APPROVAL` từ `PENDING_APPROVAL` (lưu + giữ ở hàng chờ, tính lại thời điểm gửi); trả 409 nếu tin đã đổi trạng thái | Đúng SRS; giữ dữ liệu không mâu thuẫn với nội dung Admin đang duyệt; tránh tin bị bỏ quên ở Nháp | Không đổi BR (làm đúng SRS); **đổi hành vi API** | **Đã duyệt** (02/12/2026); backend cần sửa trước khi làm DV-02 |

---

## 7. F. Open Questions

| ID | Câu hỏi / xung đột | Nguồn mâu thuẫn | Ảnh hưởng UX | Đề xuất mặc định (chờ xác nhận) |
|---|---|---|---|---|
| ~~OQ-02~~ | `Quyền lợi` bắt buộc hay tùy chọn khi gửi duyệt? | SRS §2.2-B so với contract `benefits: min(1)` trong `SUBMIT_APPROVAL` | — | **ĐÃ CHỐT 02/12/2026: tùy chọn, theo SRS** (UX-D27) |
| ~~OQ-03~~ | Sửa tin **Chờ duyệt**: được không, và có quay về Nháp không? | SRS FR-POS-003 ALT so với code | — | **ĐÃ CHỐT 02/12/2026: được sửa; lưu thay đổi → tin về Nháp, theo SRS** (UX-D28) |
| ~~OQ-04~~ | Trạng thái đợt tính theo thời gian (SRS A1) hay theo cờ `isActive` (code)? | SRS §2.2-A1 so với `OjtPeriod.isActive` | — | **ĐÃ CHỐT 02/12/2026: chỉ theo thời gian máy chủ, theo SRS** (UX-D29) |
| **OQ-05** | Gửi lại tin bị từ chối (`PATCH SUBMIT_APPROVAL`) **không** tạo thông báo cho Admin | FR-POS-002 ("→ thông báo Admin") so với `updatePosition` | Admin không biết có tin gửi lại | Bổ sung thông báo ở backend (lỗi thiếu triển khai, không phải quyết định UX) |
| **OQ-06** | Lỗi nghiệp vụ không có `details` cấu trúc (tin nào, trường nào); message tiếng Anh kèm ID | `error-handler.ts`, `submitApplicationsAtomic` | Client phải đoán nguyên nhân (UX-D08) | Bổ sung `details: {positionId, reason}` (thay đổi API, cần duyệt) |
| **OQ-07** | Xóa tin Nháp / Bị từ chối (BR-POS-014) không có API | SRS so với routes | DV-01 có nút `Xóa nháp` hay không | Ẩn cho tới khi có API |
| **OQ-08** | Có nhiều tài khoản Admin cùng duyệt không? | Seed chỉ có `ADMIN_01` | Mức độ cần thiết của UX-D21 | Thiết kế sẵn cho trường hợp đồng thời |
| **OQ-09** | Hàng chờ sắp theo "thời điểm gửi duyệt" nhưng không có trường `submittedAt` | Contract `PositionItem` | Thứ tự hàng chờ có thể sai khi tin bị sửa | Tạm dùng `updatedAt`; đề xuất thêm `submittedAt` |
| **OQ-12** | Đăng nhập thật (FR-SYS-001) chưa có; UI dùng persona switcher | PRD / code | Xử lý 403, phiên hết hạn | Thiết kế thông điệp 403 chung; luồng đăng nhập ngoài phạm vi tài liệu này |
| **OQ-14** | Danh sách ngành đang hard-code (KTPM / ATTT / AI) trong UI | Contract enum | Mở rộng ngành sau này | Lấy từ enum contract; không phải quyết định của tài liệu này |
| ~~OQ-17~~ | Hai đợt có được chồng khung thời gian (cùng "Đang diễn ra") không? | SRS D-01, BR-PER-001 không đề cập; UX-D29 | — | **ĐÃ CHỐT 02/12/2026: cấm chồng khung; được chạm mép** (UX-D30) |

---

## 8. Phụ lục — Ánh xạ mã lỗi API → thông điệp người dùng

| Ngữ cảnh | Mã | Dấu hiệu nhận biết | Thông điệp (vi) | Hành động khôi phục |
|---|---|---|---|---|
| Tin | `VALIDATION_ERROR` 400 | `details.issues[].path` | Gắn vào trường tương ứng; câu chữ theo bảng thông điệp trường | Focus trường |
| Tin | `BAD_REQUEST` 400 | "within the OJT period window" | "Hạn nộp phải trong khung [start]–[end] của đợt." | Inline ở `Hạn nộp` |
| Tin | `DEADLINE_PASSED` 409 | — | "Hạn nộp phải sau thời điểm hiện tại ([giờ máy chủ])." | Inline ở `Hạn nộp` |
| Tin | `CONFLICT_INVALID_TRANSITION` 409 | "Only DRAFT or REJECTED…" (sau UX-D28: thêm cả PENDING_APPROVAL) | "Tin vừa được Nhà trường [duyệt / từ chối] trong lúc bạn sửa. Thay đổi của bạn chưa được lưu." | `Xem trạng thái mới`; nội dung nhập giữ nguyên |
| Duyệt | `CONFLICT_INVALID_TRANSITION` 409 | "not PENDING_APPROVAL" | "Tin này không còn chờ duyệt — đã được xử lý hoặc ĐV đã rút về để sửa." | Làm mới hàng chờ |
| Duyệt | `DEADLINE_PASSED` 409 | — | "Hạn nộp đã qua — không thể duyệt. Hãy từ chối để ĐV cập nhật hạn." | Mở vùng từ chối, điền sẵn lý do |
| Chung | `FORBIDDEN` / `UNAUTHORIZED_ROLE` 403 | — | "Bạn không có quyền thực hiện thao tác này hoặc phiên đã thay đổi." | `Tải lại trang` |
| Chung | Mạng / 5xx | — | "Chưa thực hiện được do lỗi kết nối. Dữ liệu bạn nhập vẫn còn." | `Thử lại` |
