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

## 3. Bảo mật API & Database

- **Row Level Security (RLS):** Bật RLS trên tất cả các bảng của Supabase.
  - User thường chỉ được đọc kết quả tổng hợp theo nhóm và trạng thái vote của chính mình (không đọc được danh sách Email/MSSV/IP của người khác).
  - Chỉ Admin mới có quyền đọc toàn bộ danh sách phiếu chi tiết, xóa phiếu gian lận và cập nhật cấu hình hệ thống.
- **Validate Input Server-side:** Kiểm tra đầy đủ Họ tên, Email, MSSV, và ID nhóm hợp lệ ở API Route trước khi ghi vào Database.
- **Không lộ Secret Key:** `SUPABASE_SERVICE_ROLE_KEY` chỉ sử dụng ở server (Next.js API Route / Environment Variables trên Vercel), tuyệt đối không đẩy lên client hay commit vào Git.
- **Rate Limiting:** Giới hạn tần suất gọi API gửi phiếu / đăng ký để chống spam request.

---

## 4. Kiểm soát trên Trang Động (Admin `/admin`)

- Bật/tắt trạng thái cổng bình chọn (Mở / Đóng vote).
- Cấu hình chính sách IP (bật/tắt chặn IP, đặt giới hạn số vote tối đa trên mỗi IP).
- Theo dõi danh sách phiếu kèm `Email`, `MSSV`, `IP`, `Device Fingerprint`, `Thời gian` để rà soát và **xóa/hủy phiếu gian lận** thủ công nếu phát hiện bất thường.

---

## 5. Ghi chú phạm vi hiện tại

- **Camera / Chụp ảnh:** Đã bỏ yêu cầu mở cam chụp hình ở phiên bản hiện tại.
- **MCP:** Không sử dụng MCP; toàn bộ luồng dữ liệu và bảo mật thao tác trực tiếp qua Next.js API Route và Supabase SDK.

---

**Phụ trách:** `@Trần Bùi Đạt Thành` · `@Lọ`
