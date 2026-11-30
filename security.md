# 🔒 Security & Anti-Cheat Notes

Tài liệu ghi chú các quy tắc bảo mật và chống gian lận cho hệ thống **Web Bình Chọn Nhóm** (Next.js + Supabase + Vercel).

> [!IMPORTANT]
> **Nguyên tắc cốt lõi:** Không tin tưởng dữ liệu và trạng thái từ phía Client (`localStorage` không dùng để kiểm tra hợp lệ vì người dùng có thể xóa hoặc mở trình duyệt khác). Mọi bước xác thực và kiểm tra trùng lặp phải thực hiện ở **Server-side** (Next.js API Route + Supabase Database).

---

## 1. Xác thực người dùng (Authentication)

- **Nền tảng:** Supabase Auth.
- **Đăng nhập chính:** Google OAuth (`Google Sign-In`).
- **Đăng nhập dự phòng:** Nếu không dùng được Google, cho phép đăng ký bằng **Email + Mật khẩu** có **bắt buộc xác thực email (Email Verification)** trước khi được phép bỏ phiếu để hạn chế spam tài khoản ảo.
- **Phân quyền Admin:** Tài khoản Admin được phân tách bằng role riêng (kiểm tra ở cả Middleware/API Route và Supabase RLS), không dùng chung quyền với tài khoản User thông thường.

---

## 2. Cơ chế chống gian lận & Khóa vote trùng (Multi-layer)

Khi người dùng gửi phiếu bầu, Server kiểm tra đồng thời các lớp sau:

| Lớp kiểm tra | Cách thức hoạt động | Xử lý khi vi phạm |
| :--- | :--- | :--- |
| **Tài khoản (`user_id` / `email`)** | Ràng buộc `UNIQUE` trong Database — mỗi tài khoản chỉ vote đúng 1 nhóm. | Chặn gửi phiếu, trả về lỗi đã bình chọn. |
| **Mã số sinh viên (`MSSV`)** | Chuẩn hóa định dạng (trim, uppercase) và ràng buộc `UNIQUE` trong Database. | Chặn nếu MSSV đã được dùng ở tài khoản khác. |
| **Device Fingerprint** | Thu thập dấu vân tay thiết bị phía client và đối chiếu trên Server để phát hiện trường hợp mở trình duyệt khác / tab ẩn danh trên cùng máy. | Khóa không cho vote lại từ thiết bị đã ghi nhận. |
| **Check IP (Linh hoạt)** | Lấy IP thật ở Server qua header `x-forwarded-for` trên Vercel (không lấy từ client để tránh giả mạo). | Kiểm tra theo cấu hình của Admin: bật/tắt chặn IP hoặc giới hạn tối đa `N` lượt vote / IP (tránh khóa oan khi nhiều người dùng chung Wi-Fi). |

---

## 3. Rule Validation dữ liệu đầu vào (Client + Server-side)

Mọi dữ liệu form gửi lên phải được chuẩn hóa và kiểm tra lại ở **API Route** (gợi ý dùng `Zod`) trước khi ghi vào Database:

| Trường dữ liệu | Chuẩn hóa (Sanitize) | Quy tắc kiểm tra (Validation Rules) |
| :--- | :--- | :--- |
| **Họ và tên** | `trim()`, gộp nhiều khoảng trắng liên tiếp thành 1 | Bắt buộc; độ dài `2–100` ký tự; chỉ gồm chữ cái (hỗ trợ tiếng Việt có dấu) và khoảng trắng; chặn số, ký tự đặc biệt và thẻ HTML/script. |
| **Email** | `trim().toLowerCase()` | Bắt buộc; đúng định dạng email (tối đa `254` ký tự); **phải khớp với email tài khoản đang đăng nhập** (tránh mạo danh email người khác). Hỗ trợ tùy chọn cấu hình giới hạn domain (vd: `@fpt.edu.vn`). |
| **MSSV** | `trim().toUpperCase()` | Bắt buộc; đúng định dạng MSSV (vd chuẩn FPT: `^(SE\|SS\|SA\|HE\|HS\|HA\|QE\|QS\|QA\|DE\|DS\|DA\|CE\|CS\|CA)\d{6}$`); phải là duy nhất (`UNIQUE`) trong Database. |
| **Nhóm bình chọn** | `trim()` | Bắt buộc; `groupId` phải tồn tại và đang mở bình chọn trong Database. |

---

## 4. Bảo mật API & Database

- **Row Level Security (RLS):** Bật RLS trên tất cả các bảng của Supabase.
  - User thường chỉ được đọc kết quả tổng hợp theo nhóm và trạng thái vote của chính mình (không đọc được danh sách Email/MSSV/IP của người khác).
  - Chỉ Admin mới có quyền đọc toàn bộ danh sách phiếu chi tiết, xóa phiếu gian lận và cập nhật cấu hình hệ thống.
- **Validate Input Server-side:** Áp dụng toàn bộ rule ở Mục 3 tại Next.js API Route trước khi thực hiện ghi Database.
- **Không lộ Secret Key:** `SUPABASE_SERVICE_ROLE_KEY` chỉ sử dụng ở server (Next.js API Route / Environment Variables trên Vercel), tuyệt đối không đẩy lên client hay commit vào Git.
- **Rate Limiting:** Giới hạn tần suất gọi API gửi phiếu / đăng ký để chống spam request.

---

## 5. Kiểm soát trên Trang Động (Admin `/admin`)

- Bật/tắt trạng thái cổng bình chọn (Mở / Đóng vote).
- Cấu hình chính sách IP (bật/tắt chặn IP, đặt giới hạn số vote tối đa trên mỗi IP).
- Theo dõi danh sách phiếu kèm `Email`, `MSSV`, `IP`, `Device Fingerprint`, `Thời gian` để rà soát và **xóa/hủy phiếu gian lận** thủ công nếu phát hiện bất thường.

---

## 6. Ghi chú phạm vi hiện tại

- **Camera / Chụp ảnh:** Đã bỏ yêu cầu mở cam chụp hình ở phiên bản hiện tại.
- **MCP:** Không sử dụng MCP; toàn bộ luồng dữ liệu và bảo mật thao tác trực tiếp qua Next.js API Route và Supabase SDK.

---

## 7. Phân công chi tiết (Security Team)

Chia tách ranh giới file và phạm vi rõ ràng để làm việc song song không xung đột (conflict):

### 👤 1. Trần Bùi Đạt Thành — *Database RLS, Validation & API Vote*
- **Phạm vi thực hiện:** Bảo vệ dữ liệu ở tầng Database & API gửi phiếu; chuẩn hóa/validate input đầu vào; xử lý chống trùng lặp và lấy IP thật ở Server.
- **Giới hạn file phụ trách:**
  - `supabase/` *(schema SQL, constraints, RLS policies)*
  - `src/lib/supabase/server.ts` *(Supabase server client & `service_role`)*
  - `src/lib/validators/` *(Zod schema validate Họ tên, Email, MSSV, groupId)*
  - `src/app/api/vote/` *(API Route gửi phiếu, check đa lớp & rate limit)*
- **Những việc sẽ làm:**
  - [ ] Thiết kế bảng `votes` (`UNIQUE` cho `user_id`, `email`, `mssv`; lưu `ip_address`, `device_fingerprint`) và bảng `settings` (giới hạn IP, trạng thái cổng vote).
  - [ ] Bật và viết **Supabase RLS policies** (User chỉ đọc tổng hợp & trạng thái của mình; chỉ Admin/Server đọc chi tiết).
  - [ ] Viết **Zod schema** chuẩn hóa & kiểm tra `Họ tên`, `Email` (khớp email đang đăng nhập), `MSSV`, `groupId` theo Mục 3.
  - [ ] Xây dựng API `/api/vote`: lấy IP thật từ `x-forwarded-for`, kiểm tra đa lớp (cổng vote $\rightarrow$ tài khoản $\rightarrow$ MSSV $\rightarrow$ Fingerprint $\rightarrow$ ngưỡng IP) và gắn **Rate Limiting**.
  - [ ] Cấu hình biến môi trường `.env.local` và Vercel (`SUPABASE_SERVICE_ROLE_KEY`).

### 👤 2. Lọ — *Auth, Admin Guard, Device Fingerprint & Security Testing*
- **Phạm vi thực hiện:** Xác thực người dùng & phân quyền Admin; nhận diện thiết bị phía client; bảo vệ route/API Admin và kiểm thử các kịch bản gian lận.
- **Giới hạn file phụ trách:**
  - `src/lib/supabase/auth.ts` *(Google OAuth, Email/Password, check role Admin)*
  - `src/lib/fingerprint.ts` *(tích hợp Device Fingerprint phía client)*
  - `src/middleware.ts` *(guard bảo vệ `/admin` và `/api/admin/*`)*
  - `src/app/api/admin/` *(API xóa phiếu gian lận, cấu hình IP & cổng vote)*
  - `tests/security/` *(kịch bản/script test chống gian lận)*
- **Những việc sẽ làm:**
  - [ ] Cấu hình **Supabase Auth**: Google OAuth + Email/Password (bắt buộc bật **Confirm Email**) và phân quyền `role = 'admin'`.
  - [ ] Viết `middleware.ts` chặn truy cập `/admin` và `/api/admin/*` nếu chưa đăng nhập hoặc không phải Admin.
  - [ ] Tích hợp `@fingerprintjs/fingerprintjs` trong `src/lib/fingerprint.ts` để gửi mã thiết bị lên `/api/vote` (khóa khi mở trình duyệt khác/ẩn danh trên cùng máy).
  - [ ] Xây dựng các API `/api/admin/*`: xem danh sách phiếu chi tiết, xóa phiếu gian lận, cập nhật cấu hình giới hạn IP & đóng/mở cổng vote.
  - [ ] Kiểm thử toàn bộ kịch bản gian lận (vote 2 lần cùng Google, trùng MSSV, đổi trình duyệt/ẩn danh, gọi thẳng `/api/vote` bằng payload giả/XSS).
