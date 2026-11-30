# Đặc tả yêu cầu – Web bình chọn nhóm

> Phiên bản: 1.2 · Ngày: 30/11/2026 · Đã duyệt toàn bộ đề xuất; bổ sung chặn IP và khoá theo thiết bị sau khi đối chiếu `security.md`
> Tech stack: Vercel (frontend/hosting) + Supabase (PostgreSQL, Auth, Realtime, Storage)

**Trạng thái yêu cầu**

| Ký hiệu | Ý nghĩa |
|---|---|
| ✅ Confirmed | Đã được chủ sản phẩm xác nhận |
| 💡 Proposed | Analyst đề xuất, chưa được duyệt riêng |
| 🔶 Assumption | Giả định tạm thời |
| ❓ Open | Cần làm rõ thêm |
| ❌ Rejected | Đã bị loại |

---

## Mục lục

1. [Tổng quan sản phẩm](#1-tổng-quan-sản-phẩm)
2. [Đặc tả tính năng](#2-đặc-tả-tính-năng)
3. [Business rules](#3-business-rules)
4. [Functional requirements](#4-functional-requirements)
5. [Acceptance criteria](#5-acceptance-criteria)
6. [Edge cases](#6-edge-cases)
7. [Câu hỏi mở, giả định & rủi ro](#7-câu-hỏi-mở-giả-định--rủi-ro)
8. [Traceability](#8-traceability)
9. [Đối chiếu với security.md](#9-đối-chiếu-với-securitymd)

---

## 1. Tổng quan sản phẩm

### 1.1 Mục đích

Website cho sinh viên bình chọn nhóm trong các cuộc vote do Admin tạo. Kết quả được lưu trên cơ sở dữ liệu dùng chung (không mất khi tải lại trang) và cập nhật **real-time** cho mọi người. Hệ thống có cơ chế chống gian lận: bắt buộc đăng nhập, mỗi tài khoản, mỗi MSSV và mỗi thiết bị chỉ được 1 phiếu trong mỗi cuộc vote, ghi log, gắn cờ hoặc chặn theo IP.

### 1.2 Mục tiêu nghiệp vụ

| ID | Mục tiêu |
|---|---|
| G1 | Sinh viên bình chọn nhóm nhanh, dễ dùng |
| G2 | Kết quả chính xác, lưu bền vững, hiển thị real-time |
| G3 | Hạn chế gian lận (vote nhiều lần, nhiều tài khoản) |
| G4 | Admin tổ chức và giám sát cuộc vote đầy đủ |

### 1.3 Phạm vi

**Trong phạm vi**
- Đăng ký / đăng nhập (Google, Email + mật khẩu)
- Hồ sơ người dùng (họ tên, MSSV)
- Nhiều cuộc vote, mỗi cuộc có danh sách nhóm riêng
- Bình chọn, đổi phiếu, xem phiếu của mình
- Kết quả real-time theo nhóm
- Trang quản trị: quản lý cuộc vote, tổng quan, ai vote cho ai, huỷ phiếu, mở quyền vote lại, chính sách IP (gắn cờ / chặn), log hành vi, quản lý quyền người dùng

**Ngoài phạm vi**
- LocalStorage làm nơi lưu dữ liệu (❌ Rejected – đã thay bằng Supabase)
- Xoá hẳn phiếu gian lận (thay bằng huỷ phiếu có lý do – BR-12)
- Một cổng bật/tắt vote chung cho toàn hệ thống (thay bằng giờ mở/đóng riêng của từng cuộc vote – BR-10)
- Ứng dụng mobile native, gửi email thông báo, xuất báo cáo file

### 1.4 Actors

| Actor | Mô tả | Quyền chính |
|---|---|---|
| Khách | Chưa đăng nhập | Chỉ xem trang đăng nhập / đăng ký |
| User | Sinh viên đã đăng nhập | Quản lý hồ sơ, vote, đổi phiếu, xem phiếu của mình, xem kết quả |
| Admin | Người tổ chức | Mọi quyền quản trị; xem kết quả; **không được vote** |

---

## 2. Đặc tả tính năng

### F1 – Đăng ký / Đăng nhập

- **Mục đích:** Xác định danh tính người dùng để áp dụng luật 1 người 1 phiếu.
- **Actor:** Khách
- **Trigger:** Truy cập bất kỳ trang nào khi chưa đăng nhập.
- **Main flow (Google):**
  1. Khách bấm "Đăng nhập với Google".
  2. Hệ thống chuyển sang Google, khách chọn tài khoản.
  3. Đăng nhập thành công → nếu chưa có hồ sơ thì chuyển tới F2, ngược lại tới danh sách cuộc vote.
- **Main flow (Email):**
  1. Khách chọn "Đăng ký", nhập email + mật khẩu.
  2. Hệ thống gửi email xác thực.
  3. Khách bấm link xác thực, sau đó đăng nhập bằng email + mật khẩu.
- **Alternative:** Đã có tài khoản → đăng nhập trực tiếp.
- **Exception:** Sai mật khẩu, email chưa xác thực, email đã tồn tại, huỷ đăng nhập Google, lỗi mạng.
- **Rules:** BR-01, BR-18, BR-17

### F2 – Hồ sơ người dùng

- **Mục đích:** Thu thập họ tên + MSSV, gắn MSSV với tài khoản.
- **Actor:** User
- **Trigger:** Lần đăng nhập đầu tiên (bắt buộc), hoặc vào trang "Hồ sơ".
- **Preconditions:** Đã đăng nhập.
- **Main flow:**
  1. Hệ thống hiện form: Họ tên, MSSV; email hiển thị sẵn (chỉ đọc) từ tài khoản.
  2. User nhập và bấm "Lưu".
  3. Hệ thống chuẩn hoá MSSV (in hoa, bỏ khoảng trắng đầu/cuối), kiểm tra định dạng và trùng.
  4. Lưu thành công → chuyển tới danh sách cuộc vote.
- **Alternative:** Sửa hồ sơ sau này: được sửa họ tên; được sửa MSSV nếu không bị khoá (BR-05).
- **Exception:** Sai định dạng MSSV, MSSV thuộc tài khoản khác, MSSV đang bị khoá, bỏ trống họ tên.
- **Input:** Họ tên (bắt buộc), MSSV (bắt buộc).
- **Rules:** BR-02, BR-03, BR-04, BR-05

### F3 – Danh sách cuộc vote

- **Mục đích:** Cho người dùng thấy các cuộc vote và trạng thái.
- **Actor:** User, Admin
- **Main flow:** Hiển thị danh sách cuộc vote gồm tiêu đề, trạng thái (Sắp diễn ra / Đang mở / Đã đóng), giờ mở, giờ đóng; với User có thêm nhãn "Đã vote / Chưa vote / Phiếu bị huỷ".
- **Empty state:** "Chưa có cuộc vote nào."
- **Rules:** BR-10

### F4 – Bình chọn & đổi phiếu

- **Mục đích:** User gửi hoặc đổi phiếu cho 1 nhóm.
- **Actor:** User
- **Trigger:** Mở chi tiết một cuộc vote **Đang mở**.
- **Preconditions:** Đã đăng nhập, đã có hồ sơ, email đã xác thực (nếu đăng ký bằng email), không phải Admin.
- **Main flow (vote lần đầu):**
  1. User xem danh sách nhóm (tên, mô tả, ảnh, link).
  2. User chọn đúng 1 nhóm, bấm "Gửi phiếu".
  3. Hệ thống kiểm tra BR-06, BR-07, BR-13, BR-15.
  4. Lưu phiếu kèm MSSV tại thời điểm vote, IP, mã thiết bị (device fingerprint), thời gian; ghi log.
  5. Hiện "Đã gửi phiếu cho [Nhóm X]"; kết quả real-time cập nhật.
- **Alternative (đổi phiếu):** User đã vote → bấm "Đổi phiếu", chọn nhóm khác, xác nhận → phiếu chuyển sang nhóm mới; log ghi nhóm cũ → nhóm mới.
- **Exception:** Cuộc vote chưa mở / đã đóng, MSSV đã vote trong cuộc vote này, thiết bị đã được tài khoản khác dùng để vote trong cuộc vote này, IP vượt giới hạn (khi bật chế độ chặn), phiếu đã bị huỷ và chưa được mở quyền vote lại, chọn cùng nhóm đang vote, lỗi mạng.
- **Rules:** BR-06, BR-07, BR-08, BR-13, BR-14, BR-15, BR-17, BR-23

### F5 – Kết quả real-time

- **Mục đích:** Hiển thị số phiếu theo nhóm, cập nhật tức thời.
- **Actor:** User, Admin
- **Main flow:** Mỗi nhóm hiển thị số phiếu hợp lệ và tỉ lệ %; tổng số phiếu hợp lệ. Khi có vote / đổi phiếu / huỷ phiếu, màn hình tự cập nhật không cần tải lại.
- **Hiển thị:** User **không** thấy danh tính người vote.
- **Empty state:** "Chưa có phiếu nào." (mọi nhóm 0 phiếu, 0%).
- **Exception:** Mất kết nối real-time → hiện "Mất kết nối, đang thử lại…", tự kết nối lại và tải lại số liệu.
- **Rules:** BR-09

### F6 – Phiếu của tôi

- **Actor:** User
- **Main flow:** Trong mỗi cuộc vote, User thấy nhóm mình đang vote, thời gian vote. Nếu phiếu bị huỷ: "Phiếu của bạn đã bị huỷ: [lý do]".
- **Rules:** BR-12

### F7 – Quản lý cuộc vote

- **Actor:** Admin
- **Tạo cuộc vote – Main flow:**
  1. Admin nhập tiêu đề, mô tả, giờ mở, giờ đóng.
  2. Thêm các nhóm: tên (bắt buộc), mô tả, ảnh, link.
  3. Ảnh nhập bằng 1 trong 3 cách: dán link ảnh, upload file, dán ảnh từ clipboard (Ctrl+V). Ảnh upload / dán lưu trên Supabase Storage.
  4. Bấm "Tạo" → cuộc vote ở trạng thái Sắp diễn ra (hoặc Đang mở nếu giờ mở ≤ hiện tại).
- **Sửa / xoá / đóng sớm:** theo BR-11, BR-10.
- **Exception:** Thiếu tiêu đề, giờ đóng ≤ giờ mở, ít hơn 2 nhóm, ảnh sai định dạng / quá dung lượng, sửa trường không được phép theo trạng thái.
- **Rules:** BR-10, BR-11, BR-19, BR-21

### F8 – Tổng quan & ai vote cho ai

- **Actor:** Admin
- **Main flow:** Trang chi tiết cuộc vote cho Admin gồm:
  - Tổng quan: tổng phiếu hợp lệ, số phiếu bị huỷ, phiếu và % theo nhóm, số cờ IP, số lần vote bị chặn (IP / thiết bị).
  - Bảng phiếu: họ tên, email, MSSV (lưu trên phiếu), nhóm, thời gian vote / đổi gần nhất, IP, mã thiết bị, trạng thái, cờ IP.
  - Lọc theo nhóm, trạng thái, có cờ; tìm theo tên / email / MSSV.
- **Rules:** BR-20

### F9 – Huỷ phiếu & mở quyền vote lại

- **Actor:** Admin
- **Huỷ phiếu – Main flow:** Admin chọn phiếu → "Huỷ phiếu" → nhập lý do (bắt buộc) → xác nhận → phiếu chuyển trạng thái *Đã huỷ*, không còn được tính, kết quả real-time cập nhật, ghi log.
- **Mở quyền vote lại – Main flow:** Admin chọn phiếu *Đã huỷ* trong cuộc vote **Đang mở** → "Mở quyền vote lại" → User được gửi phiếu mới; ghi log.
- **Exception:** Không nhập lý do; mở quyền khi cuộc vote đã đóng.
- **Rules:** BR-12, BR-13

### F10 – Chính sách IP (gắn cờ / chặn)

- **Actor:** Admin
- **Cấu hình:** Admin vào "Cài đặt chống gian lận", chọn chế độ IP: **Chỉ gắn cờ** (mặc định) hoặc **Chặn**, và đặt giới hạn **N** phiếu / IP / cuộc vote. Cấu hình áp dụng cho mọi cuộc vote; thay đổi có hiệu lực từ lần vote tiếp theo, không ảnh hưởng phiếu đã ghi.
- **Chế độ Chỉ gắn cờ:** khi số phiếu cùng IP trong một cuộc vote đạt N, các phiếu đó được gắn cờ trong F8; phiếu vẫn được tính.
- **Chế độ Chặn:** phiếu mới thứ N+1 từ cùng IP trong một cuộc vote bị từ chối: "Mạng của bạn đã đạt giới hạn số phiếu cho cuộc vote này"; ghi log "vote bị từ chối – IP". Phiếu đã có vẫn được gắn cờ khi đạt N.
- **Lưu ý:** đổi phiếu của tài khoản đã vote không tính là phiếu mới.
- **Rules:** BR-14

### F11 – Log hành vi

- **Actor:** Admin
- **Main flow:** Trang log hiển thị theo thời gian mới nhất trước: thời gian, người thực hiện, IP, loại sự kiện, chi tiết. Lọc theo loại sự kiện, người dùng, cuộc vote, khoảng thời gian.
- **Rules:** BR-17

### F12 – Quản lý người dùng

- **Actor:** Admin
- **Main flow:** Danh sách người dùng (họ tên, email, MSSV, vai trò, ngày tạo) → Admin bấm "Cấp quyền Admin" hoặc "Hạ quyền" → xác nhận → ghi log.
- **Exception:** Tự hạ quyền mình; hạ Admin cuối cùng.
- **Rules:** BR-16, BR-17

---

## 3. Business rules

| ID | Tên | Mô tả / điều kiện | Hành vi hệ thống | Tính năng | Trạng thái |
|---|---|---|---|---|---|
| BR-01 | Bắt buộc đăng nhập | Mọi trang trừ đăng nhập / đăng ký | Chưa đăng nhập → chuyển về trang đăng nhập | F1, tất cả | ✅ |
| BR-02 | Bắt buộc có hồ sơ | User chưa có họ tên + MSSV | Chuyển tới form hồ sơ; chặn vote | F2, F4 | ✅ |
| BR-03 | Định dạng MSSV | Sau khi bỏ khoảng trắng đầu/cuối và đổi in hoa, phải khớp `^[A-Z]{2}\d{6}$` | Sai → báo "MSSV không hợp lệ. Định dạng đúng: 2 chữ cái in hoa + 6 chữ số (VD: SE201697)" | F2 | ✅ |
| BR-04 | MSSV duy nhất | Một MSSV chỉ thuộc 1 tài khoản tại một thời điểm | Trùng → "MSSV đã được dùng bởi tài khoản khác" | F2 | ✅ |
| BR-05 | Khoá sửa MSSV | User có phiếu (hợp lệ hoặc đã huỷ) trong ít nhất 1 cuộc vote **Đang mở** | Không cho sửa MSSV: "Không thể đổi MSSV khi bạn đang tham gia cuộc vote chưa kết thúc"; mở lại khi các cuộc vote đó đóng | F2 | ✅ |
| BR-06 | 1 phiếu mỗi cuộc vote | Trong một cuộc vote: mỗi tài khoản tối đa 1 phiếu; mỗi MSSV (lưu trên phiếu) tối đa 1 phiếu; mỗi phiếu chọn đúng 1 nhóm | Vi phạm → từ chối, ghi log "vote bị từ chối" | F4 | ✅ |
| BR-07 | Vote khi đang mở | Chỉ gửi / đổi phiếu khi cuộc vote **Đang mở** theo giờ server | Ngoài thời gian → "Cuộc vote chưa bắt đầu" / "Cuộc vote đã kết thúc" | F4 | ✅ |
| BR-08 | Không tự huỷ phiếu | User chỉ được đổi nhóm, không xoá phiếu | Không có nút huỷ phía User | F4 | ✅ |
| BR-09 | Cách tính kết quả | Chỉ đếm phiếu trạng thái *Hợp lệ*, theo nhóm hiện tại của phiếu | Cập nhật real-time cho mọi người, kể cả khi cuộc vote đang mở | F5 | ✅ |
| BR-10 | Vòng đời cuộc vote | Sắp diễn ra → Đang mở (đến giờ mở) → Đã đóng (đến giờ đóng hoặc Admin đóng sớm) | Tự chuyển theo giờ server; đã đóng không mở lại | F3, F7 | ✅ |
| BR-11 | Quyền sửa theo trạng thái | Sắp diễn ra: sửa mọi thứ, được xoá cuộc vote. Đang mở: chỉ sửa tiêu đề, mô tả, **gia hạn** giờ đóng, đóng sớm; không thêm / xoá nhóm. Đã đóng: chỉ xem | Thao tác không được phép → ẩn / vô hiệu nút và server từ chối | F7 | ✅ |
| BR-12 | Huỷ phiếu | Admin huỷ phiếu phải nhập lý do | Phiếu → *Đã huỷ*, không xoá, không tính; User thấy lý do; ghi log | F6, F9 | ✅ |
| BR-13 | Vote lại sau khi bị huỷ | Mặc định không được vote lại trong cuộc vote đó | Chỉ khi Admin "Mở quyền vote lại" (cuộc vote còn mở) thì User được gửi phiếu mới | F4, F9 | ✅ |
| BR-14 | Chính sách IP | Lưu IP (lấy ở server) mỗi lần vote / đổi phiếu. Admin chọn chế độ **Chỉ gắn cờ** hoặc **Chặn** và giới hạn N phiếu / IP / cuộc vote (cấu hình chung) | Gắn cờ: đạt N → gắn cờ, vẫn tính phiếu. Chặn: phiếu mới thứ N+1 từ IP đó bị từ chối. Đổi phiếu không tính là phiếu mới | F4, F8, F10 | ✅ (giá trị N mặc định ❓) |
| BR-15 | Admin không vote | Tài khoản vai trò Admin | Không hiển thị form vote; server từ chối | F4 | ✅ |
| BR-16 | An toàn phân quyền | Admin đầu tiên gán trực tiếp trong database; Admin không tự hạ quyền; hệ thống luôn còn ≥ 1 Admin | Vi phạm → từ chối kèm thông báo | F12 | ✅ |
| BR-17 | Log hành vi | Ghi 4 nhóm sự kiện: (1) vote, đổi phiếu, vote bị từ chối; (2) đăng ký, đăng nhập thành công / thất bại; (3) tạo / sửa hồ sơ, nhập MSSV bị từ chối; (4) thao tác Admin (tạo / sửa / xoá / đóng sớm vote, huỷ phiếu, mở quyền vote lại, cấp / hạ quyền) | Mỗi dòng: thời gian, người thực hiện, IP, loại sự kiện, chi tiết. Log chỉ đọc, không sửa / xoá từ giao diện | F11 | ✅ |
| BR-18 | Tài khoản email | Đăng ký bằng email phải xác thực email trước khi vote; mật khẩu ≥ 8 ký tự | Chưa xác thực → "Vui lòng xác thực email trước khi bình chọn" | F1 | ✅ |
| BR-19 | Ảnh nhóm | Nhập bằng link, upload hoặc dán clipboard. File: JPG / PNG / WebP, ≤ 2MB | Sai → báo lỗi; link hỏng → hiện ảnh mặc định | F7 | ✅ |
| BR-20 | Tổng quan cuộc vote | Gồm tổng phiếu hợp lệ, số phiếu huỷ, phiếu & % theo nhóm, số cờ IP | Chỉ Admin xem | F8 | ✅ |
| BR-21 | Dữ liệu cuộc vote hợp lệ | Tiêu đề bắt buộc (≤ 150 ký tự); giờ đóng > giờ mở; ≥ 2 nhóm; tên nhóm bắt buộc, không trùng trong cùng cuộc vote | Vi phạm → báo lỗi tại trường tương ứng | F7 | ✅ |
| BR-22 | Múi giờ | Hiển thị giờ theo Asia/Ho_Chi_Minh; mọi kiểm tra thời gian dùng giờ server | — | F3, F4, F7 | ✅ |
| BR-23 | Khoá theo thiết bị | Mỗi phiếu lưu mã thiết bị (device fingerprint). Trong một cuộc vote, một thiết bị chỉ được dùng để vote cho **1 tài khoản** | Tài khoản khác vote từ thiết bị đã dùng → từ chối: "Thiết bị này đã được dùng để bình chọn trong cuộc vote này"; ghi log. Cùng tài khoản đổi phiếu hoặc vote lại (khi được Admin mở quyền) thì không bị chặn | F4, F8 | ✅ |

---

## 4. Functional requirements

> Ưu tiên: **Must** (bắt buộc cho MVP) / **Should** (nên có) / **Could** (có thì tốt)

### Xác thực & hồ sơ

| ID | Tên | Actor | Mô tả & hành vi | Validation | Kết quả mong đợi | Ưu tiên | AC |
|---|---|---|---|---|---|---|---|
| FR-01 | Đăng nhập Google | Khách | Bấm "Đăng nhập với Google" → OAuth qua Supabase Auth | — | Đăng nhập thành công; chưa có hồ sơ → tới form hồ sơ | Must | AC-01 |
| FR-02 | Đăng ký email | Khách | Nhập email + mật khẩu → gửi email xác thực | Email đúng định dạng; mật khẩu ≥ 8 ký tự; email chưa tồn tại | Tài khoản được tạo ở trạng thái chưa xác thực | Must | AC-02 |
| FR-03 | Đăng nhập email | Khách | Nhập email + mật khẩu | Bắt buộc cả hai trường | Đúng → đăng nhập; sai → "Email hoặc mật khẩu không đúng" (không tiết lộ trường nào sai) | Must | AC-03 |
| FR-04 | Đăng xuất | User, Admin | Bấm "Đăng xuất" | — | Phiên kết thúc, về trang đăng nhập | Must | AC-04 |
| FR-05 | Chặn truy cập khi chưa đăng nhập | Khách | Truy cập trang bất kỳ | — | Chuyển về trang đăng nhập; sau khi đăng nhập quay lại trang ban đầu | Must | AC-05 |
| FR-06 | Hoàn thiện hồ sơ lần đầu | User | Form họ tên + MSSV, email chỉ đọc; chưa lưu thì không vào được trang vote | BR-03, BR-04; họ tên bắt buộc, 2–100 ký tự | Lưu hồ sơ, gắn MSSV với tài khoản | Must | AC-06 |
| FR-07 | Sửa hồ sơ | User | Sửa họ tên; sửa MSSV nếu không bị khoá | BR-03, BR-04, BR-05 | Cập nhật hồ sơ; ghi log | Should | AC-07 |

### Bình chọn & kết quả

| ID | Tên | Actor | Mô tả & hành vi | Validation | Kết quả mong đợi | Ưu tiên | AC |
|---|---|---|---|---|---|---|---|
| FR-08 | Danh sách cuộc vote | User, Admin | Liệt kê cuộc vote: tiêu đề, trạng thái, giờ mở / đóng, nhãn tình trạng vote của User | — | Sắp xếp: Đang mở → Sắp diễn ra → Đã đóng; empty state khi không có | Must | AC-08 |
| FR-09 | Chi tiết cuộc vote | User, Admin | Hiển thị mô tả, danh sách nhóm (tên, mô tả, ảnh, link), kết quả, phiếu của tôi | — | Sắp diễn ra: hiện "Cuộc vote bắt đầu lúc …"; Đã đóng: "Cuộc vote đã kết thúc" | Must | AC-09 |
| FR-10 | Gửi phiếu | User | Chọn 1 nhóm → "Gửi phiếu" → lưu phiếu kèm MSSV hiện tại, IP, mã thiết bị, thời gian | BR-02, BR-06, BR-07, BR-13, BR-14, BR-15, BR-18, BR-23 | Phiếu hợp lệ được lưu; thông báo thành công; kết quả cập nhật; ghi log | Must | AC-10 |
| FR-11 | Đổi phiếu | User | Đã vote → "Đổi phiếu" → chọn nhóm khác → xác nhận | BR-07; nhóm mới khác nhóm hiện tại; phiếu đang *Hợp lệ* | Phiếu chuyển nhóm; log ghi nhóm cũ → nhóm mới, IP, thời gian | Must | AC-11 |
| FR-12 | Kết quả real-time | User, Admin | Số phiếu hợp lệ + % mỗi nhóm, tổng phiếu; tự cập nhật qua Supabase Realtime | BR-09 | Thay đổi hiển thị trong ≤ 3 giây sau khi phiếu được ghi; tải lại trang vẫn đúng số liệu | Must | AC-12 |
| FR-13 | Phiếu của tôi | User | Hiện nhóm đã vote, thời gian; nếu đã huỷ hiện lý do | — | Đúng trạng thái phiếu hiện tại | Must | AC-13 |

### Quản trị

| ID | Tên | Actor | Mô tả & hành vi | Validation | Kết quả mong đợi | Ưu tiên | AC |
|---|---|---|---|---|---|---|---|
| FR-14 | Tạo cuộc vote | Admin | Nhập tiêu đề, mô tả, giờ mở, giờ đóng, các nhóm | BR-21, BR-19 | Cuộc vote được tạo, trạng thái tính theo giờ; ghi log | Must | AC-14 |
| FR-15 | Ảnh nhóm 3 cách | Admin | Dán link / upload file / dán ảnh clipboard | BR-19 | Ảnh hiển thị xem trước trước khi lưu; file lưu trên Supabase Storage | Must | AC-15 |
| FR-16 | Sửa cuộc vote | Admin | Sửa theo quyền của trạng thái | BR-11, BR-21; gia hạn: giờ đóng mới > giờ đóng cũ và > hiện tại | Lưu thay đổi; ghi log (giá trị cũ → mới) | Must | AC-16 |
| FR-17 | Xoá cuộc vote | Admin | Chỉ khi Sắp diễn ra; có hộp xác nhận | BR-11 | Cuộc vote và nhóm bị xoá; ghi log | Should | AC-17 |
| FR-18 | Đóng sớm | Admin | Cuộc vote Đang mở → "Đóng ngay" → xác nhận | BR-10 | Trạng thái → Đã đóng ngay lập tức; mọi vote / đổi phiếu sau đó bị từ chối; ghi log | Must | AC-18 |
| FR-19 | Tự chuyển trạng thái | Hệ thống | Trạng thái tính theo giờ server so với giờ mở / đóng | BR-10, BR-22 | Đúng giờ thì mở / đóng mà không cần thao tác | Must | AC-19 |
| FR-20 | Tổng quan cuộc vote | Admin | Hiển thị số liệu theo BR-20, cập nhật real-time | — | Số liệu khớp với bảng phiếu | Must | AC-20 |
| FR-21 | Ai vote cho ai | Admin | Bảng phiếu (F8) có lọc và tìm kiếm | — | Hiển thị đủ cột; chỉ Admin truy cập được (server kiểm tra quyền) | Must | AC-21 |
| FR-22 | Huỷ phiếu | Admin | Chọn phiếu → nhập lý do → xác nhận | BR-12; lý do bắt buộc, ≤ 500 ký tự | Phiếu *Đã huỷ*, kết quả giảm 1; User thấy lý do; ghi log | Must | AC-22 |
| FR-23 | Mở quyền vote lại | Admin | Phiếu *Đã huỷ* + cuộc vote Đang mở → "Mở quyền vote lại" | BR-13 | User gửi được phiếu mới; phiếu cũ vẫn lưu trạng thái *Đã huỷ* trong lịch sử; ghi log | Should | AC-23 |
| FR-24 | Chính sách IP | Admin, Hệ thống | Admin cấu hình chế độ (gắn cờ / chặn) và N; hệ thống đếm phiếu theo IP trong từng cuộc vote | BR-14; N là số nguyên ≥ 1 | Gắn cờ hoặc từ chối đúng theo chế độ; thay đổi cấu hình được ghi log | Must | AC-24 |
| FR-25 | Log hành vi | Admin | Xem, lọc log theo BR-17 | — | Log đầy đủ, chỉ đọc; chỉ Admin truy cập | Must | AC-25 |
| FR-26 | Cấp / hạ quyền | Admin | Trang quản lý người dùng | BR-16 | Vai trò thay đổi, có hiệu lực ở request tiếp theo; ghi log | Must | AC-26 |

### Yêu cầu chung

| ID | Tên | Mô tả | Ưu tiên |
|---|---|---|---|
| FR-27 | Kiểm tra phía server | Mọi luật (BR-04 → BR-16) phải được kiểm tra ở server / database (RLS, ràng buộc unique, function), không chỉ ở giao diện | Must |
| FR-28 | Phản hồi thao tác | Mọi nút gửi có trạng thái đang xử lý (disable + loading) để tránh gửi trùng; mọi lỗi hiện thông báo dễ hiểu bằng tiếng Việt | Must |
| FR-29 | Responsive | Dùng tốt trên điện thoại (≥ 360px) và máy tính | Should |
| FR-30 | Khoá theo thiết bị | Client gửi mã thiết bị kèm phiếu; server kiểm tra BR-23 trước khi ghi; ràng buộc unique (cuộc vote, mã thiết bị) ở database. Kiểm thử theo AC-27 | Must |

---

## 5. Acceptance criteria

> Định dạng: **Given** (bối cảnh) / **When** (hành động) / **Then** (kết quả). ✔ = tích cực, ✘ = tiêu cực, ⚠ = edge case.

### AC-01 – Đăng nhập Google (FR-01)
- ✔ Given khách chưa có tài khoản, When đăng nhập Google thành công, Then tài khoản được tạo và chuyển tới form hồ sơ.
- ✔ Given user đã có hồ sơ, When đăng nhập Google, Then chuyển tới danh sách cuộc vote.
- ✘ Given khách huỷ ở màn hình Google, Then quay lại trang đăng nhập với thông báo "Đăng nhập chưa hoàn tất".

### AC-02 – Đăng ký email (FR-02)
- ✔ Given email mới và mật khẩu 8 ký tự, When đăng ký, Then hiện "Vui lòng kiểm tra email để xác thực tài khoản".
- ✘ Given mật khẩu 7 ký tự, Then báo "Mật khẩu tối thiểu 8 ký tự".
- ✘ Given email đã tồn tại, Then báo lỗi và không tạo tài khoản mới.

### AC-03 – Đăng nhập email (FR-03)
- ✔ Given email đã xác thực và mật khẩu đúng, Then đăng nhập thành công.
- ✘ Given mật khẩu sai, Then báo "Email hoặc mật khẩu không đúng" và ghi log đăng nhập thất bại.

### AC-04 – Đăng xuất (FR-04)
- ✔ When bấm "Đăng xuất", Then về trang đăng nhập; bấm Back không vào lại được trang cần đăng nhập.

### AC-05 – Chặn truy cập (FR-05)
- ✘ Given chưa đăng nhập, When mở `/polls/abc`, Then chuyển về đăng nhập; sau khi đăng nhập quay lại `/polls/abc`.

### AC-06 – Hồ sơ lần đầu (FR-06)
- ✔ Given nhập "Nguyễn Văn A" và `se201697`, When lưu, Then MSSV lưu là `SE201697`.
- ✘ Given MSSV `SE20169`, Then báo "MSSV không hợp lệ…".
- ✘ Given MSSV `SE201697` đã thuộc tài khoản khác, Then báo "MSSV đã được dùng bởi tài khoản khác".
- ✘ Given chưa lưu hồ sơ, When mở trang vote bằng URL, Then bị chuyển về form hồ sơ.

### AC-07 – Sửa hồ sơ (FR-07)
- ✔ Given user không có phiếu trong cuộc vote nào đang mở, When đổi MSSV hợp lệ, Then lưu thành công và ghi log.
- ✘ Given user đã vote trong cuộc vote đang mở, When đổi MSSV, Then báo "Không thể đổi MSSV khi bạn đang tham gia cuộc vote chưa kết thúc".
- ✔ Given cùng tình huống trên, When đổi họ tên, Then lưu thành công.

### AC-08 – Danh sách cuộc vote (FR-08)
- ✔ Given có 1 cuộc vote mỗi trạng thái, Then thứ tự: Đang mở, Sắp diễn ra, Đã đóng, mỗi cuộc có nhãn trạng thái đúng.
- ⚠ Given chưa có cuộc vote, Then hiện "Chưa có cuộc vote nào."

### AC-09 – Chi tiết cuộc vote (FR-09)
- ✔ Given cuộc vote Sắp diễn ra mở lúc 08:00, Then hiện "Cuộc vote bắt đầu lúc 08:00" và không có nút gửi phiếu.
- ✔ Given cuộc vote Đã đóng, Then hiện kết quả cuối và "Cuộc vote đã kết thúc".

### AC-10 – Gửi phiếu (FR-10)
- ✔ Given cuộc vote Đang mở và user chưa vote, When chọn Nhóm 2 và gửi, Then hiện "Đã gửi phiếu cho Nhóm 2", Nhóm 2 tăng 1 phiếu trên mọi màn hình đang mở.
- ✘ Given user đã vote, When gửi thêm phiếu (gọi API trực tiếp), Then server từ chối.
- ✘ Given MSSV `SE201697` đã có phiếu trong cuộc vote này từ tài khoản khác, Then từ chối với "MSSV này đã bình chọn trong cuộc vote này".
- ✘ Given tài khoản Admin, Then không thấy form vote và server từ chối nếu gọi trực tiếp.
- ✘ Given tài khoản email chưa xác thực, Then từ chối với "Vui lòng xác thực email trước khi bình chọn".
- ⚠ Given bấm "Gửi phiếu" 2 lần liên tiếp, Then chỉ có 1 phiếu được lưu.

### AC-11 – Đổi phiếu (FR-11)
- ✔ Given user vote Nhóm 2, When đổi sang Nhóm 4, Then Nhóm 2 giảm 1, Nhóm 4 tăng 1, log ghi "Nhóm 2 → Nhóm 4".
- ✘ Given cuộc vote đã đóng, Then không có nút đổi phiếu và server từ chối.
- ✘ Given phiếu đang *Đã huỷ*, Then không đổi được.

### AC-12 – Kết quả real-time (FR-12)
- ✔ Given 2 trình duyệt cùng mở kết quả, When trình duyệt A vote, Then trình duyệt B cập nhật mà không cần tải lại.
- ✔ When tải lại trang, Then số liệu giống trước khi tải lại.
- ✔ Given 3 phiếu (2 Nhóm 1, 1 Nhóm 2), Then hiện Nhóm 1: 2 (66,7%), Nhóm 2: 1 (33,3%).
- ⚠ Given 0 phiếu, Then hiện "Chưa có phiếu nào", mọi nhóm 0%.
- ✘ User không thấy tên / email / MSSV của người vote.

### AC-13 – Phiếu của tôi (FR-13)
- ✔ Given phiếu bị huỷ với lý do "Nghi tài khoản ảo", Then user thấy "Phiếu của bạn đã bị huỷ: Nghi tài khoản ảo".

### AC-14 – Tạo cuộc vote (FR-14)
- ✔ Given tiêu đề, giờ hợp lệ, 3 nhóm, When tạo, Then cuộc vote xuất hiện trong danh sách với trạng thái đúng.
- ✘ Given chỉ 1 nhóm, Then báo "Cần ít nhất 2 nhóm".
- ✘ Given giờ đóng ≤ giờ mở, Then báo lỗi.
- ✘ Given 2 nhóm cùng tên, Then báo lỗi.

### AC-15 – Ảnh nhóm (FR-15)
- ✔ Dán link ảnh hợp lệ / upload PNG 1MB / Ctrl+V ảnh chụp màn hình → đều hiện xem trước và lưu được.
- ✘ Upload file 3MB hoặc file `.gif`, Then báo lỗi định dạng / dung lượng.
- ⚠ Link ảnh bị hỏng, Then hiện ảnh mặc định.

### AC-16 – Sửa cuộc vote (FR-16)
- ✔ Given Sắp diễn ra, Then sửa được mọi trường, thêm / xoá nhóm.
- ✔ Given Đang mở, When gia hạn giờ đóng từ 17:00 lên 18:00, Then lưu thành công.
- ✘ Given Đang mở, When thêm / xoá nhóm hoặc rút ngắn giờ đóng, Then bị từ chối.
- ✘ Given Đã đóng, Then không sửa được gì.

### AC-17 – Xoá cuộc vote (FR-17)
- ✔ Given Sắp diễn ra, When xoá và xác nhận, Then cuộc vote biến mất, log ghi nhận.
- ✘ Given Đang mở hoặc Đã đóng, Then không có nút xoá và server từ chối.

### AC-18 – Đóng sớm (FR-18)
- ✔ Given Đang mở, When "Đóng ngay", Then trạng thái Đã đóng; user đang ở trang vote khi gửi phiếu nhận "Cuộc vote đã kết thúc".

### AC-19 – Tự chuyển trạng thái (FR-19)
- ✔ Given giờ mở 08:00, When server đạt 08:00, Then user gửi được phiếu mà không cần Admin thao tác.
- ✔ Given giờ đóng 17:00, When phiếu đến server lúc 17:00:01, Then bị từ chối.

### AC-20, AC-21 – Tổng quan & ai vote cho ai (FR-20, FR-21)
- ✔ Tổng phiếu hợp lệ + số phiếu huỷ = tổng số dòng trong bảng phiếu.
- ✔ Lọc "có cờ" chỉ hiện phiếu bị gắn cờ IP.
- ✘ User thường truy cập URL trang admin, Then bị từ chối (403 / chuyển trang).

### AC-22 – Huỷ phiếu (FR-22)
- ✔ Given phiếu hợp lệ của Nhóm 5, When huỷ với lý do, Then Nhóm 5 giảm 1 trên mọi màn hình, log ghi lý do.
- ✘ Given bỏ trống lý do, Then không cho xác nhận.

### AC-23 – Mở quyền vote lại (FR-23)
- ✔ Given phiếu đã huỷ và cuộc vote Đang mở, When mở quyền, Then user gửi được 1 phiếu mới.
- ✘ Given phiếu đã huỷ và chưa được mở quyền, When user gửi phiếu, Then bị từ chối với "Phiếu của bạn đã bị huỷ, không thể bình chọn lại".
- ✘ Given cuộc vote Đã đóng, Then không có nút mở quyền.

### AC-24 – Chính sách IP (FR-24)
- ✔ Given chế độ Chỉ gắn cờ, N = 3, When phiếu thứ 3 từ cùng IP được ghi, Then cả 3 phiếu được gắn cờ và vẫn được tính.
- ✘ Given chế độ Chặn, N = 3, When tài khoản thứ 4 vote từ cùng IP, Then bị từ chối "Mạng của bạn đã đạt giới hạn số phiếu cho cuộc vote này" và ghi log.
- ✔ Given chế độ Chặn và IP đã đạt N, When một tài khoản đã vote từ IP đó đổi phiếu, Then đổi thành công.
- ✔ When Admin đổi chế độ hoặc N, Then áp dụng từ lần vote tiếp theo và ghi log.

### AC-27 – Khoá theo thiết bị (FR-30)
- ✘ Given tài khoản A đã vote từ thiết bị X trong cuộc vote V, When tài khoản B vote trong V từ thiết bị X (kể cả trình duyệt ẩn danh), Then bị từ chối "Thiết bị này đã được dùng để bình chọn trong cuộc vote này".
- ✔ Given cùng tình huống, When tài khoản B vote trong cuộc vote khác, Then thành công.
- ✔ When tài khoản A đổi phiếu từ thiết bị X, Then thành công.

### AC-25 – Log (FR-25)
- ✔ Mỗi hành động trong BR-17 tạo đúng 1 dòng log có đủ thời gian, người thực hiện, IP, loại, chi tiết.
- ✘ Không có chức năng sửa / xoá log trên giao diện.

### AC-26 – Cấp / hạ quyền (FR-26)
- ✔ Admin cấp quyền cho User B → B thấy menu quản trị ở lần tải trang tiếp theo.
- ✘ Admin tự hạ quyền mình → bị từ chối.
- ✘ Hạ quyền Admin cuối cùng → bị từ chối.

---

## 6. Edge cases

| # | Tình huống | Hành vi mong đợi | Trạng thái |
|---|---|---|---|
| E1 | Bấm "Gửi phiếu" nhiều lần / mạng chậm | Nút bị disable khi đang gửi; database ràng buộc unique (cuộc vote, tài khoản) → chỉ 1 phiếu | ✅ |
| E2 | Hai tài khoản cùng MSSV gửi phiếu cùng lúc | Ràng buộc unique (cuộc vote, MSSV trên phiếu) ở database → chỉ 1 phiếu thành công, phiếu kia bị từ chối | ✅ |
| E3 | Gửi phiếu sát giờ đóng | Giờ server quyết định; đến sau giờ đóng → từ chối "Cuộc vote đã kết thúc" | ✅ |
| E4 | Admin đóng sớm khi user đang chọn nhóm | Lần gửi tiếp theo bị từ chối; trang tự cập nhật trạng thái Đã đóng qua real-time | ✅ |
| E5 | Admin huỷ phiếu đúng lúc user đổi phiếu | Thao tác nào ghi xong trước được áp dụng; nếu phiếu đã *Đã huỷ* thì lần đổi bị từ chối; nếu đổi xong trước thì lần huỷ áp dụng lên nhóm mới | ✅ |
| E6 | Phiên đăng nhập hết hạn khi đang vote | Chuyển về đăng nhập, sau đó quay lại đúng cuộc vote; phiếu chưa gửi không được lưu | ✅ |
| E7 | Mất mạng khi gửi phiếu | Hiện "Không gửi được phiếu, vui lòng thử lại"; thử lại không tạo phiếu trùng (E1) | ✅ |
| E8 | Mất kết nối real-time | Hiện trạng thái mất kết nối, tự kết nối lại và tải lại số liệu đầy đủ | ✅ |
| E9 | Cuộc vote không tồn tại / đã bị xoá | Hiện "Không tìm thấy cuộc vote" và link về danh sách | ✅ |
| E10 | User bị hạ quyền khi đang ở trang admin | Thao tác tiếp theo bị server từ chối, chuyển về trang user | ✅ |
| E11 | User đã vote rồi mới được cấp quyền Admin | Phiếu cũ giữ nguyên; từ lúc là Admin không vote / đổi phiếu được nữa | ❓ |
| E12 | Đăng nhập Google và đăng ký email cùng một địa chỉ email | Coi là cùng một tài khoản (liên kết danh tính trên Supabase) | ❓ |
| E13 | Xoá nhóm / cuộc vote khi Sắp diễn ra | Không có phiếu nên xoá an toàn; ảnh đã upload cũng được xoá khỏi Storage | ✅ |
| E14 | Gia hạn giờ đóng khi cuộc vote đã đóng tự động | Không cho phép (Đã đóng chỉ xem) | ✅ |
| E15 | User bị huỷ phiếu, được mở quyền, rồi lại bị huỷ lần nữa | Áp dụng lại BR-13: không vote lại được trừ khi Admin mở quyền lần nữa | ✅ |
| E16 | Nhiều sinh viên dùng chung wifi trường | Chế độ Chỉ gắn cờ: bị gắn cờ, không chặn. Chế độ Chặn: người thứ N+1 bị chặn → Admin nên đặt N đủ lớn hoặc chuyển sang Chỉ gắn cờ | ✅ |
| E17 | MSSV có khoảng trắng: `" se201697 "` | Bỏ khoảng trắng đầu/cuối, đổi in hoa → `SE201697` | ✅ |
| E18 | Nhiều sinh viên dùng chung một máy (phòng lab) | Chỉ người đầu tiên vote được trong mỗi cuộc vote; người sau bị chặn bởi BR-23 | ❓ (Q5) |
| E19 | Không lấy được mã thiết bị (trình duyệt chặn script, extension chống tracking) | Cần quyết định: từ chối phiếu hay cho qua và gắn cờ | ❓ (Q6) |
| E20 | Cùng thiết bị nhưng mã thiết bị thay đổi (cập nhật hoặc đổi trình duyệt) | Fingerprint không tuyệt đối; hệ thống coi là thiết bị mới. Các lớp tài khoản / MSSV / IP vẫn áp dụng | ✅ |

---

## 7. Câu hỏi mở, giả định & rủi ro

### 7.1 Câu hỏi mở

| ID | Câu hỏi | Người quyết định |
|---|---|---|
| Q1 | Giá trị N mặc định và chế độ IP mặc định khi mới triển khai là gì? (Admin đổi được sau) | Team security |
| Q2 | User đã vote rồi được cấp quyền Admin thì phiếu cũ xử lý thế nào? (E11) | Chủ sản phẩm |
| Q3 | Google và email cùng địa chỉ có gộp thành 1 tài khoản không? (E12) | Chủ sản phẩm / Dev |
| Q5 | Dùng chung máy phòng lab bị BR-23 chặn: chấp nhận, hay Admin được "mở khoá thiết bị" cho từng trường hợp? (E18) | Chủ sản phẩm |
| Q6 | Không lấy được mã thiết bị thì từ chối phiếu hay cho qua và gắn cờ? (E19) | Chủ sản phẩm / Team security |

### 7.2 Đề xuất đã được duyệt (30/11/2026)

Toàn bộ đề xuất của analyst đã được chủ sản phẩm duyệt và chuyển sang ✅ Confirmed: BR-08, BR-16, BR-18, BR-19 (giới hạn file), BR-20, BR-21, BR-22, độ trễ real-time ≤ 3 giây (FR-12), log chỉ đọc (BR-17), khoá sửa MSSV cả khi phiếu đã huỷ (BR-05), và các hành vi E1–E10, E13, E15, E17 trong mục 6.

### 7.3 Giả định (🔶)

- A1: Số người dùng ở quy mô một lớp / khoá (vài trăm người), nằm trong giới hạn gói miễn phí của Supabase và Vercel.
- A2: IP được lấy ở server (header do Vercel cung cấp), không tin IP do trình duyệt tự gửi.
- A3: Giao diện chỉ dùng tiếng Việt.

### 7.4 Rủi ro

| Rủi ro | Ảnh hưởng | Giảm thiểu |
|---|---|---|
| Người dùng nhập MSSV của người khác | Người thật không vote được | Log + Admin huỷ phiếu; chủ MSSV báo Admin |
| Tạo nhiều tài khoản email ảo | Gian lận số phiếu | Bắt buộc xác thực email, MSSV duy nhất, khoá theo thiết bị, chính sách IP, log |
| Chỉ kiểm tra luật ở giao diện | Bị gọi API trực tiếp để vote nhiều lần | FR-27: RLS + ràng buộc unique + function phía server |
| Lộ dữ liệu cá nhân (email, MSSV) | Vi phạm quyền riêng tư | RLS: User chỉ đọc phiếu của mình; chỉ Admin đọc bảng phiếu và log |
| Wifi chung gây nhiều cờ giả / chặn nhầm | Admin mất thời gian; sinh viên thật không vote được | N đủ lớn (Q1); ưu tiên chế độ Chỉ gắn cờ khi vote tại trường |
| Máy dùng chung bị khoá theo thiết bị | Sinh viên thật không vote được | Quyết định Q5 |
| Device fingerprint bị giả mạo / thay đổi | Lớp chặn thiết bị bị vượt qua | Chỉ là lớp bổ sung; vẫn dựa vào tài khoản, MSSV, IP và log |

---

## 8. Traceability

| Mục tiêu | Tính năng | Business rules | Requirements | Acceptance criteria |
|---|---|---|---|---|
| G1 | F1 Đăng nhập | BR-01, BR-18 | FR-01 → FR-05 | AC-01 → AC-05 |
| G1, G3 | F2 Hồ sơ | BR-02 → BR-05 | FR-06, FR-07 | AC-06, AC-07 |
| G1 | F3 Danh sách cuộc vote | BR-10 | FR-08, FR-09 | AC-08, AC-09 |
| G1, G3 | F4 Bình chọn & đổi phiếu | BR-06 → BR-08, BR-13 → BR-15, BR-23 | FR-10, FR-11, FR-27, FR-28 | AC-10, AC-11 |
| G2 | F5 Kết quả real-time | BR-09 | FR-12 | AC-12 |
| G1 | F6 Phiếu của tôi | BR-12 | FR-13 | AC-13 |
| G4 | F7 Quản lý cuộc vote | BR-10, BR-11, BR-19, BR-21, BR-22 | FR-14 → FR-19 | AC-14 → AC-19 |
| G4 | F8 Tổng quan & ai vote ai | BR-20 | FR-20, FR-21 | AC-20, AC-21 |
| G3, G4 | F9 Huỷ phiếu & vote lại | BR-12, BR-13 | FR-22, FR-23 | AC-22, AC-23 |
| G3 | F10 Chính sách IP | BR-14 | FR-24 | AC-24 |
| G3 | F4 Khoá theo thiết bị | BR-23 | FR-30 | AC-27 |
| G3, G4 | F11 Log hành vi | BR-17 | FR-25 | AC-25 |
| G4 | F12 Quản lý người dùng | BR-16 | FR-26 | AC-26 |

---

## 9. Đối chiếu với `security.md`

Ngày 30/11/2026 chủ sản phẩm đã chốt các điểm lệch giữa `security.md` (team security) và tài liệu này. **`REQUIREMENTS.md` là nguồn chuẩn**; team security cần cập nhật `security.md` và schema theo cột "Quyết định".

| Điểm | `security.md` hiện tại | Quyết định | Việc cần làm cho team security |
|---|---|---|---|
| Số lần vote | `votes` có `UNIQUE(user_id)`, `UNIQUE(email)`, `UNIQUE(mssv)` trên toàn hệ thống | Theo requirement: 1 phiếu mỗi cuộc vote (BR-06) | Unique theo `(poll_id, user_id)`, `(poll_id, mssv_on_vote)`; bỏ unique email trên `votes`; MSSV unique toàn hệ thống đặt ở bảng hồ sơ (BR-04) |
| Chặn IP | Admin bật/tắt chặn, giới hạn N / IP | Theo `security.md`: có thể chặn (BR-14, đã cập nhật) | Giữ thiết kế; N tính theo **từng cuộc vote**; đổi phiếu không tính là phiếu mới |
| Device fingerprint | Khoá không cho vote lại từ thiết bị đã ghi nhận | Theo `security.md`: khoá (BR-23, đã thêm) | Unique `(poll_id, device_fingerprint)`; cùng tài khoản đổi phiếu không bị chặn; chờ Q5, Q6 |
| Phiếu gian lận | Admin **xoá** phiếu | Theo requirement: **huỷ** có lý do, không xoá; có mở quyền vote lại (BR-12, BR-13) | Thêm cột trạng thái, lý do huỷ; API huỷ / mở quyền thay cho xoá |
| Đổi phiếu | Không nhắc tới | Được đổi khi cuộc vote còn mở (BR-07) | API đổi phiếu; ghi log nhóm cũ → mới |
| MSSV | Chỉ chấp nhận danh sách tiền tố (SE, HE, QE…) | Theo requirement: `^[A-Z]{2}\d{6}$` (BR-03) | Sửa Zod schema |
| Cổng vote | Một nút bật/tắt chung trong bảng `settings` | Theo requirement: giờ mở/đóng riêng từng cuộc vote, Admin đóng sớm (BR-10) | Thêm bảng `polls`; `settings` chỉ còn cấu hình chống gian lận |
