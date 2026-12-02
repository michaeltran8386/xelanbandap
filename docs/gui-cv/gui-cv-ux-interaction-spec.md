# Đặc tả UX Interaction Flow — Gửi CV (Sinh viên)

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.0 — **Đã duyệt luồng tương tác** (02/12/2026); wireframe low-fi đã vẽ, chưa làm visual hi-fi |
| Ngày | 02/12/2026 |
| Phạm vi | **Gửi CV** — SV tìm vị trí, chọn NV1 (+ NV2), hoàn thiện hồ sơ / CV (SV-05) và nộp kèm snapshot hồ sơ |
| Tài liệu cùng luồng | [gui-cv-activity-flowchart.drawio](gui-cv-activity-flowchart.drawio) — Activity UML + Flowchart nghiệp vụ · [gui-cv-interaction-flow.drawio](gui-cv-interaction-flow.drawio) — Deliverable B (trang B1, B4) · [gui-cv-wireframes.drawio](gui-cv-wireframes.drawio) — wireframe low-fi W01–W06 |
| Luồng còn lại | [../tao-tin-tuyen/tao-tin-tuyen-ux-interaction-spec.md](../tao-tin-tuyen/tao-tin-tuyen-ux-interaction-spec.md) |
| Nguồn có thẩm quyền | [SRS v1.1](../../OJT_Requirements_Specification.md) · [PRD](../product/ojt-application-placement-prd.md) · [Contract](../../shared/contracts/ojt-contract.ts) · Backend `ojt-database.ts`, `positions.routes.ts`, `applications.routes.ts` · Frontend `frontend/src/**` · [DESIGN/](../../DESIGN/) |

> Tài liệu này được tách từ bản đặc tả gộp hai luồng. Mã bước, mã màn hình, `UX-Dxx`, `OQ-xx` giữ nguyên số của bản gộp; những mục dùng chung cho cả hai luồng (khung ứng dụng SH-00, trạng thái đợt, ánh xạ lỗi chung…) có mặt ở cả hai tài liệu. Tham chiếu tới mục của luồng kia (vd. DV-02, SV-05) xem tài liệu ở dòng "Luồng còn lại".

> **Quyết định đã chốt liên quan (02/12/2026):**
> OQ-01 — **thêm màn SV-05 "Hồ sơ của tôi"** gồm sửa thông tin và tải CV. Màn này cần API và contract mới (xem UX-D25, OQ-15, OQ-16).
>
> OQ-04 — **Trạng thái đợt chỉ tính theo thời gian máy chủ** (SRS §2.2-A1), không dùng cờ `isActive`:
> - *Sắp diễn ra:* now < `startAt`.
> - *Đang diễn ra:* `startAt` ≤ now < `endAt`.
> - *Đã kết thúc:* now ≥ `endAt`.
>
> SV chỉ nộp được khi đợt Đang diễn ra. ĐV đăng tin được khi đợt Sắp hoặc Đang diễn ra. Backend cần đổi theo (xem UX-D29).
>
> OQ-17 — **Các đợt không được chồng khung thời gian.** Hai khung chỉ được chạm mép (`endAt` của đợt trước = `startAt` của đợt sau), vì khung tính theo nửa khoảng [`startAt`, `endAt`). Vì vậy tại mỗi thời điểm có **tối đa một** đợt Đang diễn ra. Đây là **quy tắc nghiệp vụ mới**, cần bổ sung vào SRS (xem UX-D30).
>
> OQ-15 — **Thêm `Giới thiệu` và `Liên kết (GitHub / portfolio)` vào hồ sơ và snapshot đơn**. ĐV thấy hai trường này khi xem đơn. Cả hai **không** thuộc điều kiện "hồ sơ đủ để nộp" (BR-APP-002 giữ nguyên). Xem UX-D31.
>
> OQ-16 — **Các trường CV trong hồ sơ được để trống**, để biểu diễn SV chưa tải CV. Snapshot đơn vẫn **bắt buộc** có CV, vì BR-APP-002 không cho nộp khi thiếu.
>
> **CV là file PDF của SV; Nhà trường không can thiệp nội dung CV.** **GPA không phải một trường của hệ thống:** SV tự ghi GPA trong CV nếu muốn (tùy chọn). Hồ sơ, snapshot và mọi màn hình **không** hiển thị và không lưu GPA. Xem UX-D32.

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
| H-01 | SV chọn NV1/NV2 trên thẻ hoặc trong modal chi tiết; có **thanh nguyện vọng** và **modal "Kiểm tra và nộp nguyện vọng"** gồm snapshot, cảnh báo hạn NV2 sớm hơn, ô đồng ý, idempotency key | `OjtWorkspace.tsx`, `WorkflowActionModal.tsx` | Nền tảng tốt, giữ lại và tinh chỉnh |
| H-02 | **Không có màn hồ sơ / tải CV**; không có API cập nhật hồ sơ hoặc tải CV. Nếu CV không hợp lệ, modal chỉ khóa nút nộp, không có đường sửa | FR-APP-001, UC-05 bước 4a so với PRD §6 ("upload/download CV" ngoài phạm vi) | **Đã chốt (OQ-01): thêm SV-05**, cần API mới (UX-D25) |
| H-03 | Lựa chọn NV1/NV2 chỉ nằm trong state React → **mất khi tải lại trang** hoặc đổi persona | `OjtWorkspace.tsx` `useState` | Không tiếp tục được khi bị gián đoạn |
| H-04 | Nút "Bỏ chọn" xóa **cả** NV1 và NV2; chọn NV1 mới **âm thầm thay** NV1 cũ | `OjtWorkspace.tsx` | Mất lựa chọn ngoài ý muốn, không có phản hồi |
| H-05 | Đổi bộ lọc làm **toàn trang hiện skeleton** (filters là dependency của `loadWorkspaceData`) | `AppShell.tsx` | Mất ngữ cảnh, giật bố cục |
| H-06 | Nộp thành công: modal đóng, dữ liệu làm mới, **không có thông báo thành công** | `WorkflowActionModal.onComplete` | Điểm cao trào của hành trình bị bỏ trống |
| H-07 | Lỗi máy chủ hiển thị nguyên văn message kỹ thuật tiếng Anh (vd. `Position POS_X is not OPEN`) | `WorkflowActionModal` hiển thị `caught.message` | Người dùng không hiểu, không biết cách khôi phục |
| H-08 | `PositionCardGrid` có prop `applicationsClosed` nhưng **không được truyền**. Khi SV chọn một đợt không hoạt động, nút chọn NV vẫn bật và chỉ bị chặn ở máy chủ | `OjtWorkspace.tsx` | Lỗi phát hiện quá muộn |
| H-12 | Lỗi Zod trả `details.issues[].path`, ánh xạ được vào từng trường. Lỗi nghiệp vụ (`AppError`) **không có trường hay vị trí liên quan** | `error-handler.ts` | Ánh xạ lỗi ở client (Phụ lục), đề xuất bổ sung `details` (OQ-06) |

### 1.2 Luồng "Gửi CV" — Sinh viên

| Câu hỏi | Trả lời |
|---|---|
| **Mục tiêu** | Gửi đúng 1 lần trong đợt: NV1 (bắt buộc) + NV2 (tùy chọn), kèm hồ sơ và CV PDF hợp lệ, trước hạn nộp của cả hai tin |
| **Điểm vào** | (a) Mở cổng OJT → tab "Tìm vị trí" (mặc định khi chưa nộp); (b) thông báo hoặc liên kết tới chi tiết một tin; (c) quay lại sau khi hoàn thiện hồ sơ (SV-05) |
| **Ngữ cảnh** | Đợt đang diễn ra; chỉ thấy tin "Đang mở", đã lọc sẵn theo ngành; ràng buộc 1 lần nộp, không sửa, không rút (D-15, D-34); hạn nộp có giờ cụ thể; dễ bị gián đoạn (đọc nhiều tin, so sánh, chuẩn bị CV) |
| **Đường ngắn nhất** | Tìm vị trí → Chọn NV1 trên thẻ → (Chọn NV2) → "Kiểm tra & nộp" → đánh dấu đồng ý → "Nộp nguyện vọng" → thấy kết quả. **5 thao tác**, không bắt buộc mở trang chi tiết |
| **Điểm quyết định** | Chọn tin nào làm NV1 / NV2; có chọn NV2 không; có nộp ngay không (sau khi đọc cảnh báo không sửa/rút) |
| **Đường thay thế** | Bỏ qua NV2 (A-02); NV1 và NV2 cùng ĐV nhưng khác tin (D-32); đổi NV1/NV2 cho nhau; xem chi tiết trước khi chọn |
| **Thất bại & khôi phục** | Hồ sơ thiếu → SV-05, giữ lựa chọn; tin hết hạn / đóng / đủ chỗ trong lúc xem lại → báo đích danh tin, không tạo đơn, chọn lại; đã nộp ở tab khác → chuyển tới "Đơn của tôi"; lỗi mạng → "Thử lại" an toàn (cùng idempotency key); đợt không nhận đơn → chỉ xem |
| **Thoát & tiếp tục** | Đóng modal hoặc rời trang trước khi nộp: lựa chọn được lưu tạm theo SV + đợt (UX-D02) và kiểm tra lại khi quay lại. Sau khi nộp: không còn gì để tiếp tục; theo dõi ở SV-06 |
| **Theo vai trò** | Chỉ SV thực hiện. ĐV của NV1 nhận thông báo đơn mới. ĐV của NV2 **không** thấy đơn NV2 đang chờ (BR-APP-010). Admin không tham gia |

## 2. A. User Journey Map

### A.1 Sinh viên — Gửi CV

| Giai đoạn | 1. Vào & định hướng | 2. Khám phá | 3. Chọn NV1/NV2 | 4. Chuẩn bị hồ sơ | 5. Kiểm tra & nộp | 6. Sau khi nộp |
|---|---|---|---|---|---|---|
| **Hành động** | Mở cổng, xem đợt, trạng thái của mình | Lọc theo ngành / hạn / hình thức, đọc chi tiết | Chọn NV1, tùy chọn NV2, đổi qua lại | Bổ sung SĐT, tải CV PDF | Đọc lại, đánh dấu đồng ý, nộp | Xem trạng thái NV1/NV2, chờ ĐV |
| **Điểm chạm** | SH-00, banner tổng quan | SV-01, SV-02 | Thẻ vị trí, SV-02, khay SV-03 | SV-05 | SV-04 | SV-06, thông báo |
| **Suy nghĩ / cảm xúc** | "Mình đang ở đâu, còn bao lâu?" | "Vị trí nào hợp ngành mình, còn hạn không?" | "Nếu NV1 trượt thì NV2 có kịp không?" | "Thiếu gì? File nào hợp lệ?" | Lo lắng: không sửa, không rút được | "Đã gửi thật chưa? Tiếp theo là gì?" |
| **Điểm đau hiện tại** | Đợt không hoạt động mà nút chọn vẫn bật (H-08) | Lọc làm cả trang nhấp nháy (H-05) | Thay NV1 âm thầm; "Bỏ chọn" xóa cả hai; mất lựa chọn khi tải lại (H-03, H-04) | Không có nơi sửa hồ sơ (H-02) | Lỗi kỹ thuật tiếng Anh (H-07) | Không có xác nhận thành công (H-06) |
| **Cơ hội** | UX-D01, UX-D16-SV | UX-D07 | UX-D02, D03, D04, D05 | UX-D01, UX-D25, D26 | UX-D06, D08, D11 | UX-D09, D10 (**điểm cao trào + kết thúc**) |

## 3. B. Detailed Interaction Flow

Sơ đồ đầy đủ (happy path, nhánh rẽ, lỗi, khôi phục): **[gui-cv-interaction-flow.drawio](gui-cv-interaction-flow.drawio)** — trang B1 là Gửi CV, trang B4 là Hồ sơ của tôi (SV-05). Sơ đồ dùng ký hiệu ISO 5807: Terminator, Display (màn hình / nội dung hiển thị), Input (thao tác người dùng), Process (xử lý hệ thống), Decision, Connector. Mỗi nút mang Step ID tương ứng với bảng dưới.

### B.1 Gửi CV — Sinh viên

#### CV-01 · Mở cổng và định hướng
- **Mục tiêu:** biết đợt hiện tại và mình có được nộp hay không.
- **Màn hình:** SH-00 + SV-01 (tab "Tìm vị trí").
- **Phần tử / thao tác:** truy cập cổng, hoặc chọn đợt trong `Chọn đợt OJT` (header).
- **Hệ thống:** gọi `GET /api/periods`, rồi song song `GET /api/positions?periodId&major=<ngành SV>`, `GET /api/applications?periodId`, `GET /api/notifications`. Xác định `hasSubmitted`, trạng thái đợt theo thời gian máy chủ (`serverTime` so với `startAt` / `endAt`, UX-D29), độ đầy đủ của hồ sơ.
- **Đợt mặc định:** đợt Đang diễn ra. Không có → đợt Sắp diễn ra gần nhất. Không có nữa → đợt kết thúc gần nhất. Vì các đợt không chồng khung (UX-D30), luôn có tối đa một đợt Đang diễn ra nên không phải chọn giữa nhiều đợt.
- **Hiển thị:** banner tổng quan (đợt, khung thời gian, trạng thái SV theo đợt), đồng hồ máy chủ, lưới tin.
- **Tiếp theo / nhánh:**
  - Chưa nộp + đợt nhận đơn → SV-01 ở chế độ chọn (CV-02).
  - Đã nộp → mặc định tab "Đơn & Lịch của tôi" (SV-06). Tab "Tìm vị trí" vẫn mở được nhưng mọi nút chọn NV bị khóa kèm lý do "Bạn đã nộp nguyện vọng cho đợt OJT này (chỉ nộp 1 lần/đợt)." và CTA `Xem đơn của tôi`.
  - Đợt **Sắp diễn ra** → banner `role=status` "Đợt [tên] mở nhận đơn lúc [hh:mm dd/mm] (còn [x ngày y giờ]). Bạn có thể xem trước các vị trí." Nút chọn NV khóa với lý do "Đợt chưa mở nhận đơn" (truyền `applicationsClosed`, sửa H-08). Khi đồng hồ máy chủ chạm `startAt`, trang tải lại dữ liệu và mở khóa nút, không cần SV tự tải lại.
  - Đợt **Đã kết thúc** → banner "Đợt [tên] đã kết thúc nhận đơn lúc [hh:mm dd/mm]. Bạn chỉ có thể xem các vị trí." Nút chọn NV khóa.
  - Nếu đợt kết thúc **trong lúc** SV đang chọn: khay và modal xử lý như CV-09 nhánh "Đợt OJT không trong thời gian nhận đơn".
  - Hồ sơ thiếu → banner nhắc trên SV-01 (UX-D01): "Hồ sơ chưa đủ để nộp: thiếu [CV PDF / SĐT…]." kèm nút `Hoàn thiện hồ sơ` dẫn tới SV-05.
- **Validation:** không có.
- **Loading:** skeleton toàn trang **chỉ ở lần tải đầu** (banner + 2 khối thẻ), `aria-busy=true`.
- **Empty:** đợt không có tin "Đang mở" nào → empty state "Chưa có vị trí đang mở trong đợt này. Hãy quay lại sau." Không có nút đặt lại bộ lọc vì bộ lọc đang ở mặc định.
- **Error:** banner `role=alert` "Không thể tải dữ liệu đợt OJT. Kiểm tra kết nối rồi thử lại." kèm nút `Thử lại`. Giữ nguyên phần đã tải được.
- **Success:** nội dung hiện đầy đủ; focus giữ nguyên ở đầu trang (skip link `Đến nội dung chính`).
- **Khôi phục:** `Thử lại` gọi lại đúng các request lỗi.

#### CV-02 · Lọc và tìm kiếm vị trí
- **Mục tiêu:** thu hẹp danh sách tới các tin phù hợp.
- **Màn hình:** SV-01 › thanh lọc.
- **Phần tử / thao tác:**
  - Ô `Từ khóa` (gõ, debounce 300 ms).
  - Select `Ngành học` (mặc định ngành SV), `Hình thức làm việc`, `Thời gian còn lại`.
  - Nút `Đặt lại`.
- **Hệ thống:** gọi lại `GET /api/positions` với bộ lọc mới. Request cũ bị bỏ qua khi có request mới hơn.
- **Hiển thị:** **chỉ lưới tin** chuyển sang skeleton 4 thẻ (UX-D07); thanh lọc vẫn dùng được. Bộ đếm `N vị trí` cập nhật qua `role=status`. Nhãn cố định "Sắp xếp theo hạn nộp sớm nhất".
- **Nhánh:** chọn ngành khác ngành của SV → thẻ vẫn hiển thị nhưng nút chọn khóa, lý do "Vị trí không áp dụng cho ngành [X] của bạn (chỉ nhận: …)" (FR-POS-008).
- **Validation:** không có (mọi giá trị đều chọn từ danh sách).
- **Loading:** skeleton lưới; nếu quá 1 giây thì thêm dòng "Đang tải vị trí…" (`aria-live=polite`).
- **Empty:** "Không có vị trí phù hợp. Thử từ khóa khác hoặc đặt lại bộ lọc." kèm nút `Đặt lại bộ lọc`.
- **Error:** banner nhỏ trong vùng lưới "Không tải được danh sách vị trí." + `Thử lại`. Bộ lọc giữ nguyên.
- **Success:** lưới mới. Các thẻ đã chọn NV vẫn mang huy hiệu dù đang bị lọc ra; khay SV-03 vẫn hiển thị lựa chọn.
- **Khôi phục:** `Đặt lại` đưa về ngành SV, giữ đợt.

#### CV-03 · Xem chi tiết tin
- **Mục tiêu:** đọc yêu cầu, quyền lợi, hạn, số chỗ trước khi chọn.
- **Màn hình:** SV-01 → SV-02 (modal; bottom sheet trên mobile).
- **Phần tử / thao tác:** tiêu đề thẻ (nút) → click / Enter.
- **Hệ thống:** mở `<dialog>` với dữ liệu đã có (không gọi thêm API). Ghi nhớ phần tử kích hoạt để trả focus khi đóng.
- **Hiển thị:** tên ĐV, mô tả, yêu cầu, quyền lợi, ngành, hình thức · địa điểm, "Còn X/Y chỗ", hạn nộp + đếm ngược (màu coral **kèm chữ** "Gấp" khi < 72 giờ). Hai nút `Chọn NV1` (chính) và `Chọn NV2` (phụ) với trạng thái tương ứng (đã chọn / khóa + lý do).
- **Tiếp theo:** chọn NV → CV-04 / CV-05; modal đóng, focus trở lại thẻ. `Esc` / `✕` → đóng.
- **Validation / Empty:** trường trống hiển thị "Chưa xác định".
- **Error:** không phát sinh (dữ liệu có sẵn).
- **Khôi phục:** đóng bằng `Esc`, nút `✕` hoặc click nền.

#### CV-04 · Chọn NV1
- **Mục tiêu:** chỉ định nguyện vọng chính.
- **Màn hình:** SV-01 (thẻ) hoặc SV-02.
- **Phần tử / thao tác:** nút `Chọn NV1` (`aria-pressed`).
- **Hệ thống (client):**
  - Đặt NV1 = tin này.
  - Nếu tin này đang là NV2 → bỏ khỏi NV2 (một tin không thể vừa là NV1 vừa là NV2, BR-APP-007).
  - Nếu đã có NV1 khác → thay ngay và hiện toast `Đã thay NV1: [tin cũ] → [tin mới]` kèm nút `Hoàn tác` trong 6 giây (UX-D03).
  - Lưu lựa chọn vào `sessionStorage` theo khóa `ojt:selection:<studentId>:<periodId>` (UX-D02).
- **Hiển thị:** thẻ có viền đậm và huy hiệu `Đã chọn NV1`; nút đổi nhãn `Đã chọn NV1`. Khay SV-03 xuất hiện ở đáy màn hình. Vùng `aria-live=polite` đọc "Đã chọn [tin] làm Nguyện vọng 1".
- **Tiếp theo:** CV-05 (tùy chọn) hoặc CV-06.
- **Validation:** chỉ bật khi tin `OPEN`, đúng ngành, còn hạn, còn chỗ, SV chưa nộp, đợt nhận đơn. Khi khóa, lý do luôn hiển thị dưới dạng chữ (không chỉ ở tooltip).
- **Error:** không gọi API nên không có lỗi máy chủ.
- **Khôi phục:** `Hoàn tác` khôi phục NV1 cũ; hoặc bỏ chọn từng ô trong khay.

#### CV-05 · Chọn NV2 (tùy chọn)
- **Như CV-04**, với `Chọn NV2`, huy hiệu `Đã chọn NV2` và nhãn "Nguyện vọng 2 (dự phòng)".
- **Thêm:** nếu `hạn NV2 < hạn NV1` → khay hiện cảnh báo không chặn: "Hạn NV2 ([ngày giờ]) sớm hơn hạn NV1. NV2 chỉ được xét khi NV1 không thành công **trước** hạn này." (R-01, UX-D05).
- **Bỏ qua:** không chọn NV2 vẫn nộp được (A-02). Ô NV2 trong khay ghi "Không chọn (tùy chọn)".

#### CV-06 · Kiểm tra khay và bấm "Kiểm tra & nộp"
- **Mục tiêu:** chuyển sang bước xem lại.
- **Màn hình:** SV-03 (khay nguyện vọng, dính đáy màn hình).
- **Phần tử / thao tác:**
  - Nút `Bỏ` riêng cho từng ô NV (UX-D04).
  - Nút `Đổi NV1 ↔ NV2` (chỉ hiện khi có cả hai).
  - Nút chính `Kiểm tra & nộp`.
- **Hệ thống:** trước khi mở modal, kiểm tra hồ sơ ở client (họ tên, MSSV, ngành, email, SĐT, CV `.pdf` ≤ 5 MB, BR-APP-002).
- **Nhánh:**
  - Hồ sơ đủ → CV-07.
  - Hồ sơ thiếu → không mở modal; chuyển tới SV-05 với tham số quay lại (CV-P01). Toast ngắn "Hồ sơ còn thiếu [mục]. Hãy hoàn thiện để nộp." để người dùng hiểu vì sao bị chuyển trang.
- **Validation:** `Kiểm tra & nộp` khóa khi chưa có NV1, kèm chú thích "Chọn NV1 để tiếp tục" (`aria-describedby`).
- **Loading:** không có.
- **Khôi phục:** mọi thay đổi trong khay đảo ngược được, không cần hộp xác nhận.

#### CV-P01..P07 · Hồ sơ của tôi (SV-05)

> Đã chốt ở OQ-01: SV-05 nằm trong phạm vi. Sơ đồ ở trang **B4** của file flow. Phần lưu và tải CV cần API mới (UX-D25). Tài liệu này chỉ mô tả hành vi phía người dùng, không thiết kế backend.

**CV-P01 · Mở màn hồ sơ**
- **Mục tiêu:** xem hồ sơ mình đã đủ để nộp chưa, và sửa những gì còn thiếu.
- **Điểm vào:**
  - Tab `Hồ sơ của tôi`.
  - Nút `Hoàn thiện hồ sơ` trên banner SV-01 (UX-D01).
  - Nút `Hoàn thiện hồ sơ` khi CV-06 phát hiện hồ sơ thiếu.
  - Liên kết `Sửa hồ sơ` trong SV-04.
- **Hệ thống:** tải hồ sơ của SV đang đăng nhập; tính "đủ để nộp" theo BR-APP-002 (họ tên, MSSV, ngành, email, SĐT, CV PDF ≤ 5 MB).
- **Hiển thị:**
  - Đầu trang là **thanh tình trạng hồ sơ**: "Hồ sơ đã đủ để nộp nguyện vọng" hoặc "Còn thiếu: SĐT, CV PDF". Mỗi mục thiếu là liên kết tới đúng trường.
  - Khi đến từ luồng nộp (có tham số quay lại): banner ngữ cảnh "Hoàn thiện hồ sơ để nộp nguyện vọng. Lựa chọn NV1/NV2 của bạn được giữ nguyên." và focus vào trường thiếu đầu tiên.
  - Khi SV **đã nộp** trong đợt hiện tại: dòng chú thích cố định "Thay đổi hồ sơ không ảnh hưởng tới đơn đã nộp — đơn dùng bản chụp hồ sơ tại thời điểm nộp." (BR-APP-003, AC-APP-07).
- **Loading:** skeleton giữ đúng 4 nhóm trường.
- **Error:** banner "Không tải được hồ sơ." + `Thử lại`.
- **Empty:** không áp dụng (hồ sơ luôn tồn tại vì do Admin tạo tài khoản, BR-APP-001). Riêng CV chưa có → ô CV hiện "Chưa có CV" kèm nút `Tải CV lên`.

**CV-P02 · Chọn file CV**
- **Phần tử / thao tác:** nút `Tải CV lên` / `Thay file` → hộp chọn file `accept="application/pdf"`. Trên desktop cũng nhận kéo-thả vào ô CV; nút bấm vẫn là đường chính (không phụ thuộc thao tác kéo).
- **Validation client (trước khi tải lên):**
  - Đuôi `.pdf` và MIME `application/pdf`.
  - Dung lượng > 0 và ≤ 5 MB.
  - Sai → lỗi inline dưới ô CV "CV phải là file PDF, tối đa 5 MB. File bạn chọn: [tên] ([định dạng], [dung lượng])." (FR-APP-001, AC-APP-01). File CV cũ giữ nguyên, không gọi API.
- **Tiếp theo:** hợp lệ → CV-P03.

**CV-P03 · Tải CV lên**
- **Hệ thống:** tải file lên ngay sau khi chọn (không đợi `Lưu hồ sơ`), vì người dùng coi việc chọn file là đã "nộp CV".
- **Loading:**
  - Ô CV hiện tên file, thanh tiến trình (`role=progressbar`, `aria-valuenow`) và phần trăm.
  - Nút `Hủy tải` để dừng.
  - `aria-live=polite` đọc "Đang tải CV" lúc bắt đầu và "Đã tải CV" khi xong.
  - Trong lúc tải, `Lưu hồ sơ` vẫn dùng được cho các trường khác.
- **Success:**
  - Ô CV hiện tên file, dung lượng, "Tải lúc hh:mm dd/mm".
  - Toast "Đã cập nhật CV".
  - Thanh tình trạng hồ sơ cập nhật lại.
- **Error:**
  - Máy chủ từ chối (định dạng / dung lượng) → lỗi inline như CV-P02.
  - Lỗi mạng / 5xx → lỗi inline "Tải CV chưa thành công." + `Thử lại` (tải lại đúng file đó, không phải chọn lại).
  - Mọi trường hợp lỗi: **CV cũ vẫn là CV hiện hành**.
- **Khôi phục:** `Hủy tải` hoặc lỗi → trở về CV cũ. Hệ thống không bao giờ để hồ sơ ở trạng thái "không có CV" vì một lần tải hỏng.

**CV-P04 · Sửa thông tin**
- **Trường được sửa (FR-APP-001):**
  - `Họ tên hiển thị`.
  - `Số điện thoại`: `inputmode=tel`; ít nhất 8 ký tự theo contract.
  - `Giới thiệu`: textarea có bộ đếm "x / 1000", tối đa **1000 ký tự** (UX-D31). Không cắt chữ hay chặn gõ (để nội dung dán vào không bị mất âm thầm). Khi vượt giới hạn, bộ đếm chuyển thành lỗi inline "Thừa N ký tự" (`aria-live=polite`, kèm biểu tượng, không chỉ đổi màu) và `Lưu hồ sơ` báo lỗi cho tới khi SV rút gọn.
  - `Kỹ năng`: ô nhập dạng thẻ; Enter hoặc dấu phẩy để thêm, mỗi thẻ có nút `✕` có `aria-label`.
  - `Liên kết (GitHub / portfolio)`: tối đa 3, mỗi dòng một URL `http(s)://`; nút `Thêm liên kết` ẩn khi đã đủ 3.
  - `Giới thiệu` và `Liên kết` là **tùy chọn** (nhãn ghi "(tùy chọn)"), không ảnh hưởng thanh tình trạng "đủ để nộp". Cả hai có chú thích "Đơn vị tiếp nhận sẽ thấy nội dung này trong đơn của bạn" để SV biết ai đọc (UX-D31).
- **Trường chỉ đọc:** MSSV, email, ngành. Không có GPA (UX-D32). Ngay dưới ô CV có gợi ý "Muốn chia sẻ GPA? Hãy ghi trong CV." Hiển thị dạng văn bản (không phải ô nhập bị khóa), kèm chú thích "Do Nhà trường quản lý. Liên hệ Phòng Đào tạo nếu thông tin sai."
- **Validation inline khi rời ô:** định dạng SĐT, định dạng URL. Họ tên hiển thị không được để trống.
- Mọi thay đổi chuyển thanh hành động sang "Có thay đổi chưa lưu".

**CV-P05 · Lưu hồ sơ**
- **Phần tử / thao tác:** nút `Lưu hồ sơ` trên thanh hành động dính đáy (hoặc `Ctrl+S`).
- **Validation:**
  - 1 lỗi → lỗi inline, focus vào trường lỗi.
  - Từ 2 lỗi trở lên → thêm hộp tóm tắt lỗi đầu form như DV-02.
- **Loading:** "Đang lưu…"; nút khóa tới khi có phản hồi (chặn gửi trùng).
- **Success:** toast "Đã lưu hồ sơ"; trạng thái "Đã lưu lúc hh:mm"; thanh tình trạng hồ sơ cập nhật.
- **Error:**
  - Lỗi trường từ máy chủ → gắn vào trường.
  - Mạng → banner "Chưa lưu được. Thông tin bạn nhập vẫn còn." + `Thử lại`.

**CV-P06 · Quay lại luồng nộp**
- **Điều kiện:** đến từ luồng nộp **và** hồ sơ đã đủ (sau CV-P03 hoặc CV-P05).
- **Hiển thị:** banner ngữ cảnh chuyển sang "Hồ sơ đã đủ điều kiện nộp." kèm nút chính `Quay lại kiểm tra & nộp`.
- **Hệ thống:** về SV-01, khôi phục khay từ bản lưu tạm (UX-D02) và **mở thẳng SV-04** (bỏ bớt một lần bấm). Nếu một tin trong khay không còn hợp lệ, SV-04 xử lý như CV-07 nhánh lỗi.
- **Không đến từ luồng nộp:** không hiện nút này. SV ở lại SV-05.

**CV-P07 · Rời trang khi chưa lưu**
- **Trigger:** đổi tab, bấm `Quay lại kiểm tra & nộp`, đóng / tải lại trình duyệt khi có thay đổi chưa lưu.
- **Hiển thị:** hộp thoại "Bạn có thay đổi chưa lưu" với 3 nút: `Lưu hồ sơ` (chính), `Bỏ thay đổi`, `Ở lại`. `beforeunload` dùng hộp thoại mặc định của trình duyệt.
- **Ghi chú:** CV đã tải lên ở CV-P03 **không** tính là "chưa lưu" vì đã được lưu ngay khi tải.

#### CV-07 · Xem lại trong modal "Kiểm tra và nộp nguyện vọng"
- **Mục tiêu:** xác nhận đúng tin, đúng hồ sơ trước một hành động không hoàn tác được.
- **Màn hình:** SV-04 (modal; khi đang xử lý thì `Esc` và nền bị khóa).
- **Hiển thị:**
  - Danh sách NV1 / NV2: tiêu đề · ĐV · hạn nộp.
  - Khối "Hồ sơ lưu khi nộp" — ghi chú dưới tiêu đề "Đơn vị tiếp nhận sẽ thấy đúng những thông tin này":
    - họ tên · MSSV, ngành, email, SĐT (không có GPA, UX-D32);
    - kỹ năng;
    - **giới thiệu** (rút gọn 3 dòng, có `Xem thêm`);
    - **liên kết** (hiển thị tên miền + đường dẫn);
    - CV (tên file · dung lượng).
    - Trường tùy chọn để trống thì ghi "Không có" (không ẩn), để SV biết ĐV sẽ không thấy gì ở mục đó.
  - Cảnh báo hạn NV2 sớm hơn (nếu có).
  - Ô đồng ý "Tôi hiểu sau khi nộp không thể sửa hoặc rút đơn".
  - Nút `Nộp nguyện vọng` (chính) và `Quay lại chỉnh nguyện vọng` (phụ). Liên kết `Sửa hồ sơ` dẫn tới SV-05 và giữ lựa chọn.
- **Hệ thống:** kiểm tra lại từng tin theo `serverTime` mới nhất (đang mở, còn hạn, còn chỗ, đúng ngành, cùng đợt).
- **Nhánh:** có tin không còn hợp lệ → alert trong modal nêu tên tin: "Vị trí [X] đã ngừng nhận đơn. Hãy chọn vị trí khác." Nút chính đổi thành `Chọn lại` (đóng modal, cuộn tới ô NV tương ứng trong khay và đánh dấu ô đó).
- **Validation:** `Nộp nguyện vọng` khóa cho tới khi ô đồng ý được đánh dấu. Chú thích dưới nút: "Đánh dấu ô xác nhận để nộp".
- **Focus:** khi mở, focus vào tiêu đề modal. Thứ tự Tab: danh sách NV → `Sửa hồ sơ` → ô đồng ý → `Quay lại chỉnh nguyện vọng` → `Nộp nguyện vọng`.
- **Khôi phục:** `Quay lại chỉnh nguyện vọng` / `Esc` / `✕` → đóng modal, khay giữ nguyên.

#### CV-08 · Đồng ý và bấm "Nộp nguyện vọng"
- **Mục tiêu:** gửi nguyện vọng.
- **Phần tử / thao tác:** ô đồng ý (Space) → nút `Nộp nguyện vọng` (Enter).
- **Hệ thống:**
  - Tạo `idempotencyKey` (UUID) **một lần** cho mỗi lần mở modal và dùng lại cho mọi lần thử lại.
  - `POST /api/applications {periodId, studentId, nv1PositionId, nv2PositionId?, idempotencyKey}`.
  - Khóa mọi điều khiển trong modal, chặn `Esc`, chặn gửi lần hai (`submitting` ref).
- **Loading:** nút hiện spinner và "Đang nộp…" (`aria-busy`); vùng `aria-live` đọc "Đang nộp nguyện vọng". Sau 10 giây chưa có phản hồi, dòng phụ "Kết nối chậm, vui lòng chờ…".
- **Tiếp theo:** CV-09.

#### CV-09 · Nhận kết quả
| Kết quả (mã) | Hiển thị | Tiếp theo / khôi phục |
|---|---|---|
| **201** | Modal đóng → chuyển tab **"Đơn & Lịch của tôi"** (SV-06). Banner thành công `role=status`: "Đã nộp nguyện vọng lúc [hh:mm dd/mm]. NV1: [tin] — Đã nộp. NV2: [tin] — Chờ kích hoạt." Focus vào banner | Xóa khay và bản lưu tạm; tải lại dữ liệu. Ở SV-01, mọi nút chọn khóa kèm lý do "đã nộp" (CV-10) |
| **409 `CONFLICT_DUPLICATE_SUBMISSION`** (đã nộp ở tab / thiết bị khác) | Modal đóng → SV-06 với banner thông tin "Bạn đã nộp nguyện vọng cho đợt này trước đó. Dưới đây là các đơn hiện có." | Xóa khay. Không coi là lỗi của SV |
| **409 `DEADLINE_PASSED` / `CONFLICT_INVALID_TRANSITION` (tin không OPEN) / `CONFLICT_SLOT_FULL`**, **400 `BAD_REQUEST`** (khác ngành, khác đợt) | Alert trong modal: "Không nộp được: vị trí [X] [đã quá hạn / đã ngừng nhận đơn / đã đủ chỗ / không áp dụng cho ngành của bạn]. **Không có đơn nào được tạo.**" Hệ thống tải lại danh sách tin rồi chạy lại kiểm tra ở client để xác định tin nào gây lỗi (UX-D08, OQ-06) | Nút chính đổi thành `Chọn vị trí khác` → đóng modal, đánh dấu ô NV lỗi trong khay; ô NV còn lại giữ nguyên |
| **409 `CONFLICT_INVALID_TRANSITION` — đợt ngoài thời gian nhận đơn** (sau UX-D29 backend kiểm tra `startAt ≤ now < endAt`) | "Đợt OJT không trong thời gian nhận đơn (đã kết thúc lúc [endAt]). Không có đơn nào được tạo." | Đóng modal; SV-01 chuyển sang chế độ chỉ xem |
| **400 `VALIDATION_ERROR`** (hồ sơ) | "Hồ sơ chưa đủ để nộp (thiếu CV PDF ≤ 5 MB hoặc thông tin bắt buộc)." | Nút `Hoàn thiện hồ sơ` → SV-05 (CV-P01) |
| **403** | "Phiên làm việc không hợp lệ. Hãy tải lại trang." | Nút `Tải lại trang` |
| **Mạng / timeout / 5xx** | Alert trong modal: "Chưa nộp được do lỗi kết nối. Bạn có thể thử lại an toàn — hệ thống không tạo trùng đơn." | Nút chính đổi thành `Thử lại` (cùng idempotency key). Nếu máy chủ đã ghi nhận lần trước, lần thử lại trả về kết quả của lần đầu → xử lý như 201 |

#### CV-10 · Theo dõi sau khi nộp
- **Màn hình:** SV-06.
- **Hiển thị:**
  - Thẻ NV1 "Đã nộp" kèm dòng thời gian (Nộp lúc …).
  - Thẻ NV2 "Chờ kích hoạt" kèm giải thích: "Chỉ được xét nếu NV1 không thành công và trước hạn [hạn tin NV2]" (FR-APP-003).
  - Trạng thái theo đợt: "Đang ứng tuyển".
  - **Không** có nút sửa / rút (BR-APP-009).
- **Empty / Error:** dùng chung mẫu của CV-01.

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

### SV-01 · Tìm vị trí
- **Actor:** SV. **Vào:** tab `Tìm vị trí`; mặc định khi chưa nộp. **Ra:** SV-02, SV-04, SV-05, SV-06. **Mục tiêu:** tìm và chọn NV1/NV2.
- **Bố cục (trên → dưới):**
  1. Banner tổng quan (đợt, thời gian còn lại của đợt, trạng thái SV).
  2. Banner điều kiện (chỉ khi cần), nhiều nhất 1 banner, ưu tiên: đợt Sắp diễn ra / Đã kết thúc > đã nộp > hồ sơ thiếu.
  3. Tiêu đề "Tìm vị trí phù hợp" + mô tả "Chọn NV1 bắt buộc và NV2 tùy chọn. Bạn chỉ nộp được một lần trong đợt."
  4. Thanh lọc.
  5. Lưới thẻ: 1 cột trên mobile, 2 cột từ `md`.
  6. Khay nguyện vọng SV-03, dính đáy màn hình khi có ít nhất một lựa chọn.
- **Thẻ vị trí:**
  - Tên ĐV, trạng thái, huy hiệu đã chọn.
  - Tiêu đề (nút mở SV-02).
  - Mô tả 2 dòng.
  - Ngành (ngành của SV được tô đậm), hình thức, địa điểm.
  - Thanh số chỗ.
  - Hạn nộp + đếm ngược.
  - Lý do khóa (nếu có).
  - `Chọn NV1` / `Chọn NV2`.
- **Mẫu phản hồi:**
  - *Skeleton cục bộ* khi lọc (giữ ngữ cảnh).
  - *Inline lý do khóa* trên thẻ (nhìn là hiểu, không phải nhớ).
  - *Toast + Hoàn tác* khi thay NV1/NV2 (thao tác đảo ngược được, không cần hộp xác nhận).
  - *aria-live polite* khi chọn.

### SV-02 · Chi tiết vị trí
- **Dạng:** modal `<dialog>` (desktop), bottom sheet (mobile).
- **Lý do chọn modal:** xem nhanh mà không mất vị trí cuộn và bộ lọc.
- **Bố cục:**
  - Header: tên ĐV, tiêu đề, `✕`.
  - Thân: Mô tả → Yêu cầu → Quyền lợi (ẩn cả mục khi ĐV không nhập, UX-D27) → bảng thông tin (ngành, hình thức · địa điểm, chỗ còn lại, hạn nộp + đếm ngược).
  - Chân (dính): lý do khóa (nếu có), `Chọn NV2` (phụ), `Chọn NV1` (chính).
- **Ra:** chọn NV → đóng và quay lại SV-01 (focus về thẻ); `Esc` / `✕` / click nền → đóng.

### SV-03 · Khay nguyện vọng
- **Dạng:** vùng `role="region" aria-label="Nguyện vọng đã chọn"` dính đáy viewport, nền sky.
- **Bố cục:**
  - Hai ô "NV1 (bắt buộc)" / "NV2 (tùy chọn)", mỗi ô gồm: tiêu đề · ĐV · hạn nộp, nút `Bỏ`.
  - Nút `Đổi NV1 ↔ NV2`.
  - Cảnh báo hạn NV2 (nếu có).
  - Nút chính `Kiểm tra & nộp`.
  - Mobile: thu gọn thành một dòng "NV1 ✓ · NV2 –  [Kiểm tra & nộp]", chạm để mở rộng.
- **Ô lỗi:** tin không còn hợp lệ khi tải lại hoặc sau lỗi nộp → ô viền coral + chữ "Không còn nhận đơn — chọn vị trí khác" (không chỉ dùng màu).

### SV-04 · Kiểm tra và nộp nguyện vọng
- **Dạng:** modal.
- **Lý do chọn modal:** thao tác không hoàn tác được và cần đồng ý rõ ràng (D-15, D-34).
- **Bố cục:** đã mô tả ở CV-07. Nút chính đặt bên phải, nhãn mô tả hành động `Nộp nguyện vọng` (không dùng "Xác nhận" chung chung).
- **Khóa khi đang nộp:** `✕`, `Esc`, click nền, mọi điều khiển.
- **Mẫu phản hồi:** *Inline alert* trong modal cho lỗi; *chuyển trang + banner* cho thành công (điểm cao trào, cần tồn tại lâu hơn toast).

### SV-05 · Hồ sơ của tôi
- **Thông tin màn hình:**
  - **Actor / quyền:** SV, chỉ xem và sửa hồ sơ của chính mình (FR-SYS-001).
  - **Điều kiện vào:** đã đăng nhập vai trò SV.
  - **Điều kiện ra:** chuyển tab; `Quay lại kiểm tra & nộp` (chỉ khi đến từ luồng nộp và hồ sơ đã đủ).
  - **Mục tiêu:** có hồ sơ đủ để nộp (BR-APP-002) và giữ hồ sơ cập nhật.
- **Header / điều hướng:** SH-00, tab `Hồ sơ của tôi` có `aria-current="page"`.
- **Nội dung chính (1 cột, rộng tối đa 720 px; trên → dưới):**
  1. Banner ngữ cảnh (chỉ khi đến từ luồng nộp).
  2. **Thanh tình trạng hồ sơ:** biểu tượng + chữ "Đủ để nộp" / "Còn thiếu N mục"; danh sách mục thiếu là liên kết tới đúng trường. Trạng thái không truyền đạt chỉ bằng màu.
  3. Chú thích snapshot (chỉ khi đã nộp trong đợt).
  4. **Nhóm "Thông tin do Nhà trường quản lý"** (văn bản chỉ đọc): MSSV, email, ngành.
  5. **Nhóm "Liên hệ":** `Họ tên hiển thị`, `Số điện thoại`.
  6. **Nhóm "Giới thiệu & kỹ năng":** `Giới thiệu`, `Kỹ năng` (thẻ), `Liên kết` (tối đa 3).
  7. **Nhóm "CV":** thẻ file hiện hành (biểu tượng PDF, tên, dung lượng, thời điểm tải), nút `Thay file`. Khi chưa có CV: vùng thả file có nét đứt, nút `Tải CV lên`, gợi ý "PDF, tối đa 5 MB".
- **Thanh hành động dính đáy:** bên trái là trạng thái lưu ("Đã lưu lúc hh:mm" / "Có thay đổi chưa lưu"); bên phải là `Lưu hồ sơ` (chính) và `Quay lại kiểm tra & nộp` (chỉ khi đủ điều kiện, ở vị trí phụ cạnh nút chính).
- **Hành vi phần tử:** xem D. Interaction State Matrix — các dòng "Ô CV", "Trường hồ sơ", "Ô kỹ năng", "`Lưu hồ sơ`".
- **Mẫu phản hồi và lý do chọn:**
  - *Inline* cho lỗi file và lỗi trường: lỗi nằm ngay nơi cần sửa.
  - *Thanh tiến trình* khi tải CV: thao tác có thể kéo dài hơn 1 giây.
  - *Toast* khi lưu / tải xong: xác nhận nhẹ, không chặn công việc.
  - *Thanh tình trạng* luôn hiển thị: modeless, trả lời câu hỏi "đã đủ để nộp chưa?" mà không bắt người dùng tự đối chiếu.
  - *Confirmation dialog* chỉ khi rời trang có thay đổi chưa lưu (nguy cơ mất dữ liệu).
- **Trạng thái màn hình:** loading (skeleton 4 nhóm) · lỗi tải (banner + `Thử lại`) · chưa có CV (vùng thả file) · đủ hồ sơ · thiếu hồ sơ.
- **Khả năng truy cập:**
  - Mọi trường có `<label>` luôn hiển thị (không chỉ dùng placeholder).
  - Lỗi gắn bằng `aria-describedby` và `aria-invalid`.
  - Vùng thả file có nút bấm tương đương.
  - Tiến trình tải được thông báo qua `aria-live`.

### SV-06 · Đơn & Lịch của tôi (phần liên quan)
- **Bố cục:**
  - Banner kết quả nộp (chỉ ngay sau khi nộp; có nút đóng).
  - "Việc cần bạn xử lý" (lịch, lời mời).
  - Danh sách thẻ đơn NV1 / NV2: trạng thái bằng chữ + màu, dòng thời gian, lý do kết thúc.
- **Sau khi nộp:** không có hành động sửa / rút.

## 5. D. Interaction State Matrix

| Thành phần | Default | Hover | Focus | Disabled | Loading | Error | Success | Click / điều hướng |
|---|---|---|---|---|---|---|---|---|
| `Chọn NV1` / `Chọn NV2` (thẻ, SV-02) | NV1: nền ink, chữ trắng · NV2: viền ink | Nền đậm hơn / nền sky nhạt | Vòng focus coral 2 px, offset 3 px | Mờ 50 %, `cursor:not-allowed`, lý do bằng chữ ngay trên nút + `aria-describedby` | — (không gọi API) | — | `aria-pressed=true`, nhãn "Đã chọn NV1/NV2", huy hiệu trên thẻ | Cập nhật khay; toast `Hoàn tác` nếu thay lựa chọn cũ |
| Thẻ vị trí | Viền xám nhạt | Bóng nhẹ, mũi tên dịch 2 px | Vòng focus trên tiêu đề (nút) | — | Skeleton thẻ | — | Viền đậm khi đã chọn | Tiêu đề → SV-02 |
| Thanh lọc | Giá trị mặc định ngành SV | — | Vòng focus | Không bao giờ khóa | Lưới → skeleton, thanh lọc vẫn hoạt động | Banner lỗi trong vùng lưới | Bộ đếm "N vị trí" (`role=status`) | Gọi lại API, giữ khay |
| Khay SV-03 | Ẩn khi trống; hiện khi có ≥ 1 lựa chọn | — | Thứ tự Tab: NV1 `Bỏ` → NV2 `Bỏ` → `Đổi` → `Kiểm tra & nộp` | `Kiểm tra & nộp` khóa khi chưa có NV1 + chú thích | — | Ô NV lỗi viền coral + chữ | — | `Kiểm tra & nộp` → kiểm tra hồ sơ → SV-04 hoặc SV-05 |
| Ô đồng ý (SV-04) | Chưa chọn, nền amber nhạt | — | Vòng focus | Khóa khi đang nộp | — | — | Đã chọn → mở khóa `Nộp nguyện vọng` | Toggle |
| `Nộp nguyện vọng` | Nền ink | Đậm hơn | Vòng focus | Chưa đồng ý / tin không hợp lệ / hồ sơ không hợp lệ (kèm chú thích) | Spinner + "Đang nộp…", khóa toàn modal | Nhãn đổi thành `Thử lại` / `Chọn vị trí khác` / `Hoàn thiện hồ sơ` theo lỗi | Modal đóng → SV-06 + banner | Gửi 1 lần (ref + idempotency key) |
| Ô CV (SV-05) | Chưa có CV: vùng thả nét đứt + `Tải CV lên`. Có CV: thẻ file + `Thay file` | Viền đậm (vùng thả nổi bật khi kéo file vào) | Vòng focus trên nút chọn file | Khi đang tải | Thanh tiến trình % + `Hủy tải`; `aria-live` "Đang tải CV" | "CV phải là file PDF, tối đa 5 MB…" inline; CV cũ giữ nguyên; `Thử lại` khi lỗi mạng | Thẻ file mới · toast "Đã cập nhật CV" | Mở hộp chọn file; tải lên ngay sau khi chọn |
| Trường hồ sơ (SV-05) | Nhãn luôn hiện; trường chỉ đọc hiện dạng văn bản | — | Vòng focus | Không khóa (trường chỉ đọc không phải ô nhập) | — | Viền coral + biểu tượng + chữ lỗi, `aria-invalid` | Lỗi tự biến mất khi đã hợp lệ | — |
| Ô kỹ năng (SV-05) | Danh sách thẻ + ô nhập | Thẻ hiện `✕` rõ hơn | Vòng focus trên ô nhập và từng nút `✕` | — | — | Thẻ trùng → "Kỹ năng đã có" inline | Thẻ mới được thêm, `aria-live` đọc tên kỹ năng | Enter / dấu phẩy thêm thẻ; Backspace ở ô trống xóa thẻ cuối |
| `Lưu hồ sơ` | Nền ink | Đậm hơn | Vòng focus | Khi đang lưu | "Đang lưu…" | Lỗi inline / hộp tóm tắt (≥ 2 lỗi) / banner + `Thử lại` | Toast "Đã lưu hồ sơ"; thanh tình trạng cập nhật | PATCH hồ sơ |
| `Quay lại kiểm tra & nộp` | Chỉ hiện khi đến từ luồng nộp và hồ sơ đủ | Đậm hơn | Vòng focus | Ẩn (không phải khóa) khi chưa đủ | — | — | Về SV-01, mở SV-04 | Nếu có thay đổi chưa lưu → hộp thoại CV-P07 |
| Error summary | Ẩn | — | Nhận focus khi xuất hiện | — | — | Danh sách liên kết tới trường | Tự ẩn khi hết lỗi | Click liên kết → focus trường |
| Toast | Góc dưới phải (desktop) / trên khay (mobile) | Dừng đếm giờ khi hover / focus | Nút `Đóng` / `Hoàn tác` tới được bằng Tab | — | — | Không dùng toast cho lỗi | Tự ẩn sau 6 giây | `Hoàn tác` khôi phục |
| Chuông thông báo | Số chưa đọc | Nền nhạt | Vòng focus | — | Skeleton danh sách | "Không tải được thông báo" + `Thử lại` | — | Popover; mục → điều hướng tới đối tượng |

---

## 6. E. UX Decision Log

| ID | Yêu cầu hiện có | Vấn đề / cơ hội | Giải pháp đề xuất | Lý do | Ảnh hưởng BR | Cần duyệt? |
|---|---|---|---|---|---|---|
| UX-D01 | BR-APP-002, UC-05 bước 4a | SV chỉ biết hồ sơ thiếu ở bước cuối | Banner nhắc hồ sơ thiếu ngay trên SV-01; kiểm tra lại trước khi mở SV-04 | Phòng lỗi sớm thay vì báo lỗi muộn | Không | Không |
| UX-D02 | — | Mất lựa chọn khi tải lại trang (H-03) | Lưu lựa chọn vào `sessionStorage` theo SV + đợt; kiểm tra lại khi khôi phục | Tiếp tục được khi bị gián đoạn, không bắt làm lại | Không (chỉ client) | Không |
| UX-D03 | — | Thay NV1 âm thầm (H-04) | Thay ngay + toast `Hoàn tác` 6 giây | Thao tác đảo ngược được nên dùng Hoàn tác thay cho hộp xác nhận | Không | Không |
| UX-D04 | — | "Bỏ chọn" xóa cả hai NV | `Bỏ` riêng từng ô + `Đổi NV1 ↔ NV2` | Kiểm soát chính xác, giảm thao tác | Không | Không |
| UX-D05 | R-01 (cảnh báo hạn NV2) | Cảnh báo chỉ xuất hiện ở modal cuối | Hiện cảnh báo ngay trong khay khi chọn NV2 | Người dùng quyết định khi còn đang chọn | Không (giữ nguyên mức "không chặn") | Không |
| UX-D06 | D-15, D-34 | Hành động không hoàn tác được | Giữ modal xem lại + ô đồng ý; nút đặt tên theo hành động | Đây là chỗ cần xác nhận vì không đảo ngược được | Không | Không |
| UX-D07 | — | Lọc làm cả trang nhấp nháy (H-05) | Skeleton chỉ ở lưới; thanh lọc và khay vẫn hoạt động | Giữ ngữ cảnh; phản hồi dưới 1 giây | Không | Không |
| UX-D08 | BR-APP-005, 008 | Lỗi không nêu tin nào gây ra | Sau lỗi, tải lại danh sách tin và chạy lại kiểm tra ở client để xác định tin lỗi; đánh dấu ô NV đó | Khôi phục có định hướng | Không | Không (đề xuất bổ sung API ở OQ-06) |
| UX-D09 | UC-05 bước 5b | Nộp trùng từ tab khác báo như lỗi | Xử lý 409 trùng như thông tin, đưa SV tới SV-06 | Không đổ lỗi cho người dùng | Không | Không |
| UX-D10 | FR-APP-002 bước 5 ("Nộp thành công", chuyển trang theo dõi) | Hiện không có xác nhận thành công (H-06) | Chuyển tới SV-06 + banner thành công bền (không chỉ toast), focus vào banner | Đây là điểm cao trào và kết thúc của hành trình | Không (đúng spec) | Không |
| UX-D11 | — | Thông điệp lỗi kỹ thuật tiếng Anh (H-07) | Ánh xạ mã lỗi → thông điệp tiếng Việt kèm hành động khôi phục (Phụ lục) | Ngôn ngữ người dùng, chỉ rõ cách khôi phục | Không | Không |
| UX-D16 | FR-POS-001 (tiền điều kiện đợt), BR-PER-002 | API không lọc đợt; hạn nộp ngoài khung bị máy chủ chặn | Chỉ liệt kê đợt có `now < endAt`; `min`/`max` của hạn nộp theo khung; SV-01 khóa chọn NV khi đợt không nhận đơn (sửa H-08) | Phòng lỗi bằng ràng buộc đầu vào | Không; cách xác định đợt hợp lệ theo UX-D29 | **Đã duyệt** (02/12/2026, qua OQ-04) |
| UX-D29 | SRS §2.2-A1 (trạng thái đợt tính theo thời gian); **OQ-04 đã chốt** | Code dùng cờ `isActive` (`submitApplicationsAtomic`, `getActivePeriod`), có thể lệch với thời gian thật | (1) Mọi nơi hiển thị trạng thái đợt — select đợt ở SH-00, banner SV-01, select đợt ở DV-02 — đều tính từ `serverTime`, `startAt`, `endAt`. (2) SV-01 có trạng thái riêng cho Sắp diễn ra (xem trước + đếm ngược tới giờ mở) và Đã kết thúc. (3) Tự mở khóa khi tới `startAt`. **Cần đổi backend:** kiểm tra `startAt ≤ now < endAt` khi nộp đơn thay cho `isActive`; chọn đợt mặc định theo thời gian; `isActive` không còn quyết định hành vi (bỏ hoặc chỉ để tham khảo) | Đúng SRS; một nguồn sự thật duy nhất là đồng hồ máy chủ (BR-GEN-001/002) | Không đổi BR (làm đúng SRS); **đổi hành vi API và có thể đổi contract** (`isActive`) | **Đã duyệt** (02/12/2026); backend cần sửa |
| UX-D24 | — | Thời gian dễ bị hiểu nhầm theo múi giờ trình duyệt | Luôn ghi "giờ Việt Nam (UTC+7)"; hiển thị giờ máy chủ; mọi so sánh dùng `serverTime` | BR-GEN-001 | Không | Không |
| UX-D25 | FR-APP-001 (Must), UC-05 bước 4a; **OQ-01 đã chốt** | SV không có cách sửa hồ sơ hay tải CV trong hệ thống | Thêm SV-05 "Hồ sơ của tôi" (tab riêng + điểm vào từ luồng nộp); quay lại luồng nộp bằng `Quay lại kiểm tra & nộp`. **Cần bổ sung:** API đọc / sửa hồ sơ của SV đang đăng nhập, API tải CV (PDF ≤ 5 MB, kiểm tra lại ở máy chủ), và mở rộng phạm vi so với PRD §6 | Đúng yêu cầu Must; khôi phục được khi hồ sơ thiếu | Không đổi BR. **Đổi phạm vi PRD** (thêm upload CV) | **Đã duyệt** (02/12/2026); backend / contract cần lập kế hoạch |
| UX-D32 | BR-APP-002 (hồ sơ đầy đủ **không** gồm GPA; có thể thiếu CV); **OQ-16 đã chốt** | Contract bắt buộc CV nên không có trạng thái "Chưa có CV"; contract và UI hiện có trường `gpa` dù SRS không yêu cầu | (1) SV-05 có trạng thái "Chưa có CV" (vùng thả file + `Tải CV lên`); thanh tình trạng ghi "Còn thiếu: CV PDF". (2) CV là file PDF của SV, Nhà trường không xem duyệt hay sửa nội dung CV. (3) **Bỏ GPA khỏi hệ thống:** không hiển thị ở SV-05, SV-04 (snapshot), màn ĐV xem đơn; SV tự ghi GPA trong CV nếu muốn. Gợi ý "Muốn chia sẻ GPA? Hãy ghi trong CV." đặt cạnh ô CV. **Cần sửa contract / code:** `cvFileName`, `cvFileUrl`, `cvSizeBytes` thành `optional()` trong `StudentProfileSchema` (giữ bắt buộc trong `StudentProfileSnapshotSchema`); **xóa `gpa`** khỏi `StudentProfileSchema` và `StudentProfileSnapshotSchema`, seed, và dòng "Ngành và GPA" trong `WorkflowActionModal`. Backend `hasCompleteProfile` tiếp tục coi thiếu CV là chưa đủ | Đúng BR-APP-002 (GPA không phải điều kiện); một nguồn duy nhất cho thông tin học tập là CV do SV tự quản lý; không có trường thừa | Không đổi BR; **đổi contract và một chỗ trong UI hiện có** | **Đã duyệt** (02/12/2026) |
| UX-D31 | FR-APP-001 (hồ sơ gồm giới thiệu, liên kết), BR-APP-003 (snapshot); **OQ-15 đã chốt** | Contract thiếu hai trường; SV không biết ĐV sẽ đọc gì | (1) Thêm `Giới thiệu` (textarea, bộ đếm) và `Liên kết` (tối đa 3 URL `http(s)`) vào SV-05, đều tùy chọn. (2) Chú thích "ĐV sẽ thấy nội dung này" ở SV-05 và ghi chú tương tự ở khối snapshot SV-04. (3) SV-04 hiện đầy đủ snapshot, kể cả trường trống ("Không có"). (4) Ở màn ĐV xem đơn (ngoài phạm vi tài liệu): liên kết mở tab mới với `rel="noopener noreferrer"` và hiện tên miền trước khi mở, vì đây là nội dung do SV tự nhập. **Cần sửa contract:** thêm `bio` (tối đa 1000 ký tự) và `links` (mảng URL, tối đa 3) vào `StudentProfileSchema` và `StudentProfileSnapshotSchema`; seed cập nhật theo | Đúng FR-APP-001; ĐV có thêm thông tin để đánh giá; SV kiểm soát được những gì mình chia sẻ | Không đổi BR (BR-APP-002 không thêm điều kiện); **đổi contract và snapshot** | **Đã duyệt** (02/12/2026), gồm giới hạn `bio` 1000 ký tự |
| UX-D30 | SRS D-01 (nhiều đợt), BR-PER-001; **OQ-17 đã chốt** | Khi trạng thái đợt tính theo thời gian (UX-D29), hai đợt chồng khung sẽ cùng "Đang diễn ra". SV sẽ không rõ đang nộp cho đợt nào, và có thể nộp ở cả hai đợt | **Quy tắc mới:** khung [`startAt`, `endAt`) của các đợt không được giao nhau; chạm mép được phép. Hệ quả UX trong phạm vi tài liệu: tại mỗi thời điểm có tối đa 1 đợt Đang diễn ra, nên đợt mặc định ở SH-00 / SV-01 / DV-02 luôn xác định được. **Ngoài phạm vi tài liệu nhưng bắt buộc:** màn quản lý đợt của Admin (FR-ADM-001) phải chặn khi tạo / sửa đợt chồng khung, với thông điệp inline ở ô thời gian: "Khung thời gian trùng với đợt [tên] ([dd/mm/yyyy hh:mm] – [dd/mm/yyyy hh:mm])" | Một đợt hiện hành duy nhất, giảm nhầm lẫn cho cả 3 vai trò | **Thêm BR** (đề xuất mã BR-PER-005) — cần cập nhật SRS §3.1 và Decision Log; backend cần kiểm tra khi tạo / sửa đợt; seed hiện tại (W49: 15/11–31/12/2026, Fall 2026: 01/08–15/10/2026) không chồng khung | **Đã duyệt** (02/12/2026); SRS cần cập nhật |
| UX-D26 | FR-APP-001 | Chọn file rồi phải bấm thêm "Lưu" mới thật sự cập nhật CV | Tải CV lên ngay sau khi chọn file hợp lệ; CV cũ chỉ bị thay khi tải thành công | Khớp mô hình tư duy "chọn file là đã nộp CV"; không bao giờ để hồ sơ mất CV vì một lần tải hỏng | Không | Không |

---

## 7. F. Open Questions

| ID | Câu hỏi / xung đột | Nguồn mâu thuẫn | Ảnh hưởng UX | Đề xuất mặc định (chờ xác nhận) |
|---|---|---|---|---|
| ~~OQ-01~~ | Màn **Hồ sơ của tôi + tải CV** có nằm trong phạm vi không? | SRS FR-APP-001 (Must), UC-05 bước 4a so với PRD §6 | — | **ĐÃ CHỐT 02/12/2026: thêm SV-05** (UX-D25) |
| ~~OQ-04~~ | Trạng thái đợt tính theo thời gian (SRS A1) hay theo cờ `isActive` (code)? | SRS §2.2-A1 so với `OjtPeriod.isActive` | — | **ĐÃ CHỐT 02/12/2026: chỉ theo thời gian máy chủ, theo SRS** (UX-D29) |
| **OQ-06** | Lỗi nghiệp vụ không có `details` cấu trúc (tin nào, trường nào); message tiếng Anh kèm ID | `error-handler.ts`, `submitApplicationsAtomic` | Client phải đoán nguyên nhân (UX-D08) | Bổ sung `details: {positionId, reason}` (thay đổi API, cần duyệt) |
| **OQ-10** | Máy chủ chặn nộp khi tin hết chỗ (`activePlacementsCount ≥ quota`) dù BR-APP-005 không nêu | Code so với SRS | Không đáng kể (tin đủ chỗ đã là `FILLED`) | Giữ; ghi nhận để nhất quán thông điệp |
| **OQ-11** | SV có được xem vị trí của đợt khác (đã kết thúc) không? | Header cho chọn mọi đợt | Chế độ chỉ xem ở SV-01 | Cho xem, khóa chọn NV |
| **OQ-12** | Đăng nhập thật (FR-SYS-001) chưa có; UI dùng persona switcher | PRD / code | Xử lý 403, phiên hết hạn | Thiết kế thông điệp 403 chung; luồng đăng nhập ngoài phạm vi tài liệu này |
| **OQ-13** | SV / ĐV có được mở file CV từ snapshot không ("Xem CV")? | `cvFileUrl` có trong contract; PRD loại "download CV" | Liên kết "Xem CV" ở SV-04, SV-05 | Ẩn cho tới khi chốt |
| **OQ-14** | Danh sách ngành đang hard-code (KTPM / ATTT / AI) trong UI | Contract enum | Mở rộng ngành sau này | Lấy từ enum contract; không phải quyết định của tài liệu này |
| ~~OQ-15~~ | Có thêm `Giới thiệu` và `Liên kết` vào contract, và ĐV có thấy trong snapshot không? | FR-APP-001 so với `ojt-contract.ts` | — | **ĐÃ CHỐT 02/12/2026: thêm vào hồ sơ + snapshot; ĐV thấy** (UX-D31) |
| ~~OQ-16~~ | Contract bắt buộc CV và `gpa` → không biểu diễn được SV chưa có CV; GPA do ai quản lý? | `StudentProfileSchema` so với BR-APP-002 | — | **ĐÃ CHỐT 02/12/2026: CV `optional` trong hồ sơ; Nhà trường không can thiệp CV; bỏ trường GPA — SV tự ghi GPA trong CV nếu muốn** (UX-D32) |
| ~~OQ-17~~ | Hai đợt có được chồng khung thời gian (cùng "Đang diễn ra") không? | SRS D-01, BR-PER-001 không đề cập; UX-D29 | — | **ĐÃ CHỐT 02/12/2026: cấm chồng khung; được chạm mép** (UX-D30) |

---

## 8. Phụ lục — Ánh xạ mã lỗi API → thông điệp người dùng

| Ngữ cảnh | Mã | Dấu hiệu nhận biết | Thông điệp (vi) | Hành động khôi phục |
|---|---|---|---|---|
| Nộp | `CONFLICT_DUPLICATE_SUBMISSION` 409 | message "Bạn đã nộp…" | "Bạn đã nộp nguyện vọng cho đợt này trước đó." | Chuyển SV-06 |
| Nộp | `CONFLICT_DUPLICATE_SUBMISSION` 409 | "Idempotency key reused with a different payload" | "Lựa chọn đã thay đổi so với lần nộp trước. Hãy mở lại bước kiểm tra." | Đóng modal, tạo key mới khi mở lại |
| Nộp | `DEADLINE_PASSED` 409 | — | "Vị trí [X] đã quá hạn nộp. Không có đơn nào được tạo." | `Chọn vị trí khác` |
| Nộp | `CONFLICT_INVALID_TRANSITION` 409 | "is not OPEN" | "Vị trí [X] đã ngừng nhận đơn. Không có đơn nào được tạo." | `Chọn vị trí khác` |
| Nộp | `CONFLICT_INVALID_TRANSITION` 409 | đợt ngoài thời gian nhận đơn (hiện là "period is not active") | "Đợt OJT không trong thời gian nhận đơn." | Chế độ chỉ xem |
| Nộp | `CONFLICT_SLOT_FULL` 409 | — | "Vị trí [X] đã đủ chỗ. Không có đơn nào được tạo." | `Chọn vị trí khác` |
| Nộp | `BAD_REQUEST` 400 | "không áp dụng cho ngành" / "does not belong to period" | "Vị trí [X] không áp dụng cho ngành của bạn / không thuộc đợt này." | `Chọn vị trí khác` |
| Nộp | `VALIDATION_ERROR` 400 | "profile and PDF CV" | "Hồ sơ chưa đủ để nộp (thiếu CV PDF ≤ 5 MB hoặc thông tin bắt buộc)." | `Hoàn thiện hồ sơ` |
| Chung | `FORBIDDEN` / `UNAUTHORIZED_ROLE` 403 | — | "Bạn không có quyền thực hiện thao tác này hoặc phiên đã thay đổi." | `Tải lại trang` |
| Chung | Mạng / 5xx | — | "Chưa thực hiện được do lỗi kết nối. Dữ liệu bạn nhập vẫn còn." | `Thử lại` |
