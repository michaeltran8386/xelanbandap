# Thiết kế lại không gian sinh viên OJT

[Mở bản mẫu tương tác](./student-ui-prototype.html) · [Xem ảnh tổng quan](./student-ui-preview.png)

Bản mẫu mô phỏng hành trình của một sinh viên chưa nộp đơn. Mở HTML bằng trình duyệt, chọn **Tìm vị trí**, gán NV1/NV2, mở màn xem lại và nộp thử để thấy cách **Đơn của tôi** cập nhật. Chọn *Frontend Developer Intern* làm NV1 và *QA Engineer Intern* làm NV2 để thấy cảnh báo hạn NV2 đến sớm hơn. Dữ liệu minh họa được đặt lại khi tải lại trang.

## Luồng Student

Sinh viên mở trang và nhìn thấy ngay trạng thái hiện tại, việc cần làm tiếp theo và hạn liên quan đến việc đó. Điều hướng gồm **Tổng quan**, **Tìm vị trí** và **Đơn của tôi**. Vị trí của thông báo và tài khoản nằm ở đầu trang. Mỗi trạng thái có một hành động chính.

| Trạng thái | Nội dung ưu tiên | Hành động chính |
|---|---|---|
| Chưa nộp | Đợt đang mở, hạn cuối và ngành của sinh viên | Tìm vị trí phù hợp |
| Đang chọn | NV1 bắt buộc, NV2 tùy chọn và hạn nộp từng vị trí | Xem lại trước khi nộp |
| Đã nộp | Tiến độ riêng của NV1/NV2 | Theo dõi đơn |
| Có lịch hoặc lời mời | Việc cần phản hồi sớm nhất, hạn theo giờ Việt Nam | Xem lịch phỏng vấn hoặc xem lời mời |
| Đã có vị trí | Tên vị trí, đơn vị và nguồn xác nhận | Xem thông tin thực tập |
| Chờ trường hoặc đợt đã đóng | Trạng thái và thông tin hiện có từ trường | Xem thông tin đợt |

### Chi tiết các màn

- **Tổng quan.** Khối lớn trả lời “Mình cần làm gì bây giờ?”. Khối bên phải cho biết trạng thái và hạn. Sau khi nộp, ưu tiên lịch hoặc lời mời cần phản hồi trước danh sách gợi ý.
- **Tìm vị trí.** Đặt tìm kiếm ở đầu, mặc định theo ngành của sinh viên và cho phép xem tất cả ngành. Mỗi thẻ có vị trí, đơn vị, hình thức, địa điểm, số chỗ, hạn nộp và điều kiện ngành. Hiển thị lý do ngay cạnh lựa chọn bị khóa. Trên desktop, nguyện vọng đã chọn nằm bên cạnh danh sách. Trên điện thoại, đưa tóm tắt lên trên danh sách sau lần chọn đầu tiên và giữ một nút dẫn đến bước xem lại.
- **Xem lại.** Hiển thị thứ tự NV, hạn từng vị trí và bản chụp hồ sơ gửi kèm. Cảnh báo khi NV2 hết hạn sớm hơn NV1. Sinh viên xác nhận đã hiểu đơn không thể sửa hoặc rút. Nếu gửi lỗi, giữ lựa chọn và bản xem lại để thử lại.
- **Đơn của tôi.** Tách NV1/NV2 thành hai thẻ có tiến độ riêng. NV2 chờ kích hoạt cần có lời giải thích. Lịch và lời mời hiển thị hạn phản hồi, thời gian và việc cần làm. Nếu đã xác nhận vị trí, đưa kết quả lên đầu trang.

## Hướng giao diện

| Thành phần | Đề xuất |
|---|---|
| Màu | Nền xám xanh rất nhạt `#F5F6F1`, bề mặt trắng, chữ `#162B24`, nút chính xanh rừng `#164B39`. Xanh chanh `#E0F798` làm nổi bật ngữ cảnh hiện tại. Hổ phách cho hạn gấp và các quyết định cần chú ý. |
| Chữ | Dùng sans-serif hỗ trợ tiếng Việt, cỡ nội dung chính 16 px. Tiêu đề mô tả việc sinh viên cần làm, trạng thái đi kèm chữ rõ ràng. |
| Bố cục | Một cột trên điện thoại, hai cột cho khu vực tổng quan và chọn nguyện vọng khi đủ rộng. Giữ thứ tự đọc và thứ tự focus như nhau. |
| Thành phần | Dùng cấu trúc Card, Button, Alert, Skeleton và Dialog theo các mẫu từ ui-styling. Nhất quán về nhãn, khoảng cách, vòng focus và vùng bấm tối thiểu 44 px cho thao tác chính. |

Hướng này lấy gợi ý từ **ui-ux-pro-max** về tìm kiếm, hạn và độ tương phản, kết hợp mẫu responsive và focus từ **ui-styling**. Bản mẫu dùng bảng màu xanh rừng và kiểu chữ sans-serif để nội dung tiếng Việt dễ quét trên màn hình.

## Kế hoạch tách theo role

| Giai đoạn | Việc cần làm khi được duyệt | Điều kiện kiểm tra |
|---|---|---|
| 1. Tách điểm vào | Tạo layout và điểm vào đề xuất `/student`, `/company` và `/admin`. Student có điều hướng riêng. Đặt bộ đổi role của dữ liệu demo bên ngoài giao diện chính. | Mở đúng không gian theo role. Đường dẫn ngoài quyền được backend và lớp điều hướng xử lý theo cơ chế xác thực dự án. |
| 2. Dựng Student | Nối tổng quan, tìm vị trí, xem lại và theo dõi đơn vào dữ liệu hiện có. Tận dụng các component #14–#16. Giữ lựa chọn theo sinh viên và đợt đang xem. | Thử NV1 riêng, NV1 + NV2, sai ngành, hết hạn, hết chỗ và cảnh báo R-01. |
| 3. Nối các trạng thái | Hiển thị đúng việc cần làm theo lịch, lời mời và trạng thái xác nhận. Điền trạng thái tải, lỗi mạng, dữ liệu rỗng và thử lại. | Nộp NV1/NV2 bằng một yêu cầu. Lời mời và lịch quá hạn hết thao tác. Khi lỗi, sinh viên biết dữ liệu nào đã gửi và có thể thử lại ở đâu. |
| 4. Duyệt UX | Thử 375 px, 768 px và 1440 px. Kiểm tra thao tác bằng bàn phím, focus khi đóng modal và trạng thái viết bằng chữ. | Sinh viên mới tìm được bước tiếp theo, hạn nộp và nơi theo dõi tiến độ ngay trong lần đầu mở trang. |

Các route trên là đề xuất cho lúc triển khai. Mockup tập trung vào trạng thái trước và ngay sau khi nộp. Màn có lịch phỏng vấn, lời mời và xác nhận vị trí được mô tả trong kế hoạch.

### Tham chiếu

- [SRS OJT](../../OJT_Requirements_Specification.md) · BR-APP-006, FR-APP-002, FR-APP-003, FR-INV-002 và R-01.
- [AppShell](../../frontend/src/shell/AppShell.tsx) và [OjtWorkspace](../../frontend/src/shell/OjtWorkspace.tsx) là hai điểm đối chiếu khi tách điều hướng và màn hình theo role.
