# Tôi yêu FPT <3

## Quy tắc commit

Dòng đầu của mỗi commit theo cú pháp:

```
[dd/MM/yyyy][tên người commit] Miêu tả ngắn thay đổi
```

- `dd/MM/yyyy`: ngày commit, 2 chữ số cho ngày và tháng, ví dụ `03/12/2026`.
- `tên người commit`: tên git của bạn (`git config user.name`), giữ nguyên giữa các lần commit.
- Miêu tả: tiếng Việt, ngắn gọn, nói thay đổi gì (không ghi chung chung kiểu "update", "fix bug").
- Commit lớn thì thêm phần mô tả chi tiết ở các dòng sau, cách dòng đầu một dòng trống.

Ví dụ:

```
[03/12/2026][trungvitlon] Thêm upload CV PDF cho sinh viên

- API PUT /api/students/me/cv, lưu file trong PostgreSQL
- Doanh nghiệp chỉ xem CV của sinh viên đã nộp đơn vào mình
```

Lệnh nhanh (Git Bash):

```bash
git commit -m "[$(date +%d/%m/%Y)][$(git config user.name)] Miêu tả thay đổi"
```

Làm trên nhánh riêng rồi mở Pull Request vào `main`; không commit file `.env`.

## Trang giới thiệu sản phẩm

Landing page thuyết trình nằm ở `frontend/public/landing/` (HTML/CSS/JS tĩnh, không qua React), chạy tại `/landing/index.html`. Màn hình đăng nhập có nút **Giới thiệu sản phẩm** để mở trang này; nút **Live Demo** trên landing quay về app (`/`). Phím tắt khi thuyết trình: `←`/`→` chuyển phần, `1`–`5` nhảy tới phần, `D` mở demo.

## Chạy bằng Docker (PostgreSQL)

```bash
cp .env.example .env        # đổi POSTGRES_PASSWORD trước khi deploy
docker compose up -d --build
```

- Web: http://localhost:8080 · API: http://localhost:8080/api · PostgreSQL: `127.0.0.1:5433` (chỉ máy này truy cập được).
- Lần chạy đầu, backend tự tạo bảng (migration) và nạp dữ liệu mẫu. Các lần sau dữ liệu được đọc lại từ database, nằm trong volume `ojt-pgdata`.
- Xóa sạch dữ liệu để nạp lại dữ liệu mẫu: `docker compose down -v` (mất toàn bộ dữ liệu).
- Sao lưu: `docker compose exec db pg_dump -U ojt ojt > backup.sql`.

### Cách lưu dữ liệu

Mỗi loại dữ liệu (đợt, sinh viên, doanh nghiệp, vị trí, đơn, phỏng vấn, lời mời, xếp chỗ, thông báo) là một bảng `ojt_*` gồm `id` và `data` (JSONB, kiểm tra bằng contract dùng chung khi nạp). Backend giữ bản sao trong bộ nhớ để xử lý nghiệp vụ và ghi các dòng thay đổi xuống PostgreSQL trong cùng giao dịch trước khi trả kết quả; ghi lỗi thì hoàn tác và trả 503. Phiên đăng nhập lưu ở `ojt_auth_sessions`, hết hạn sau 7 ngày. View `ojt_students_v`, `ojt_placements_v` để truy vấn SQL nhanh.

Vì có bộ nhớ đệm, **chỉ chạy một bản backend** cho mỗi database (không scale ngang).

### Tài khoản đăng nhập

- Tài khoản lưu ở bảng `ojt_accounts`; mật khẩu băm bằng scrypt, không lưu dạng chữ thường.
- **Lần chạy đầu với database trống**, backend tạo Admin theo `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Nếu để trống `ADMIN_PASSWORD`, mật khẩu dùng một lần được in ra `docker compose logs backend` và phải đổi ở lần đăng nhập đầu. Mỗi doanh nghiệp có sẵn một tài khoản *chưa có mật khẩu*.
- Admin vào tab **Tài khoản** để tạo tài khoản, cấp hoặc cấp lại mật khẩu tạm (người nhận phải đổi khi đăng nhập), khóa và mở khóa. Cấp lại mật khẩu hoặc khóa sẽ đăng xuất tài khoản đó ở mọi thiết bị.
- Sinh viên đăng nhập bằng Google; tài khoản tự tạo theo email khi sinh viên có trong danh sách của trường.
- Sai mật khẩu 5 lần trong 15 phút với cùng email thì bị chặn 15 phút.
- `SEED_DEMO_ACCOUNTS=true` thêm các tài khoản demo dùng chung mật khẩu `Ojt@2026` và hiện nút chọn nhanh ở trang đăng nhập. **Chỉ dùng khi demo trên máy cá nhân.**

### Bộ dữ liệu khởi đầu `starter`

Đặt `SEED_PROFILE=starter` (và `SEED_DEMO_ACCOUNTS=false`) rồi chạy với database trống (`docker compose down -v` sẽ xóa dữ liệu cũ). Hệ thống chỉ có 11 tài khoản, chưa có đợt, tin tuyển hay đơn nào; Admin tạo đợt đầu tiên ở tab **Đợt OJT**. Mọi tài khoản dùng chung mật khẩu `123456`, không bắt đổi.

| Vai trò | Email |
|---|---|
| Admin trường | `admin@fpt.edu.vn` |
| Doanh nghiệp | `dn01@ojt.vn` … `dn04@ojt.vn`, `facademy@ojt.vn` (FAcademy, nơi nhận cuối khi phân bổ) |
| Sinh viên | `sv01@fpt.edu.vn` … `sv05@fpt.edu.vn` (SE180001, SE180002 · KTPM; IA180003, IA180004 · ATTT; AI180005 · AI) |

**Đổi mật khẩu `123456` trước khi cho người thật dùng**: mỗi người đổi bằng nút chìa khóa, hoặc Admin cấp lại mật khẩu ở tab Tài khoản.

### CV

Sinh viên tải CV PDF (tối đa 5 MB, kiểm tra đúng là PDF) ở tab **Hồ sơ & Form nộp CV**; file lưu trong bảng `ojt_cv_files`. Mỗi lần tải là một file mới, nên đơn đã nộp giữ đúng bản CV lúc nộp. Ai được mở CV: Nhà trường (mọi sinh viên), chính sinh viên đó, và doanh nghiệp mà sinh viên đã nộp đơn (trừ NV2 còn chờ), được mời hoặc được xếp chỗ.

### Biến môi trường của backend

| Biến | Ý nghĩa |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL. Để trống = chạy trong bộ nhớ, mất dữ liệu khi restart. |
| `DATABASE_SSL` | `disable` / `require` (TLS, dùng cho đa số dịch vụ PostgreSQL có sẵn) / `verify`. |
| `AUTH_ALLOW_LEGACY_HEADERS` | `true` cho phép gọi API bằng header `x-user-role` mà không đăng nhập. **Phải là `false` khi deploy.** |
| `ENABLE_TIME_TRAVEL` | `true` bật API chỉnh giờ hệ thống để demo. **Để `false` khi deploy.** |
| `GOOGLE_CLIENT_ID` | Bật đăng nhập Google. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin đầu tiên khi database chưa có Admin nào. |
| `SEED_DEMO_ACCOUNTS` | `true` thêm tài khoản demo (mật khẩu công khai). **`false` khi deploy.** |
| `REQUIRE_UPLOADED_CV` | `true` (mặc định trong docker): sinh viên phải tải CV PDF lên mới nộp được nguyện vọng. |
| `SEED_PROFILE` | Dữ liệu nạp vào database trống: `demo` hoặc `starter`. |
| `TRUST_PROXY` | Số lớp proxy phía trước (1 khi chạy sau nginx) để chặn dò mật khẩu theo đúng IP. |
