# ĐẶC TẢ YÊU CẦU PHẦN MỀM
# Quản lý ứng tuyển và xác nhận vị trí OJT (STT 5)

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.1 – **Approved** |
| Ngày | 30/11/2026 |
| Phương pháp | Phỏng vấn nghiệp vụ theo skill `ojt-business-analyst` |
| Trạng thái | **Đã được người dùng phê duyệt** ngày 30/11/2026 (Definition of Done #11 ✔) |

**Quy ước trạng thái quy tắc**
- **Confirmed (C)**: đã được người dùng xác nhận trong buổi phỏng vấn (tham chiếu mã quyết định `D-xx`).
- **Proposed (P)**: BA đề xuất để lấp khoảng trống, chưa được hỏi trực tiếp → cần duyệt (liệt kê lại ở Mục 8).
- **Open (O)**: chưa quyết định, cần trả lời trước khi phát triển phần liên quan.

> **Từ v1.1**: toàn bộ mục đánh dấu *(P)* đã được người dùng duyệt (D-35) và có hiệu lực như **Confirmed**. Các câu hỏi mở Q-01..Q-06 áp dụng phương án mặc định đã đề xuất.

**Mục lục**
0. Nhật ký quyết định
1. Tổng quan dự án (01-project-overview)
2. Đặc tả tính năng (02-feature-specifications)
3. Quy tắc nghiệp vụ (03-business-rules)
4. Vòng đời thực thể (04-entity-lifecycles)
5. Yêu cầu chức năng (05-functional-requirements)
6. Use case & luồng nghiệp vụ (06-use-cases-and-workflows)
7. Tiêu chí chấp nhận (07-acceptance-criteria)
8. Câu hỏi mở, giả định & rủi ro (08-open-questions-and-assumptions)
9. Ma trận truy vết (09-requirement-traceability)

---

## 0. Nhật ký quyết định (Decision Log)

| Mã | Chủ đề | Quyết định của người dùng |
|---|---|---|
| D-01 | Đợt OJT | Hệ thống quản lý **nhiều đợt** OJT. |
| D-02 | Số vị trí được nhận | Mỗi SV nhận **tối đa 1 vị trí** (trong một đợt – D-07). |
| D-03 | Số đơn | SV nộp **1 nguyện vọng chính (NV1) + tối đa 1 nguyện vọng phụ (NV2)**, nộp **cùng lúc**; NV2 xếp hàng chờ. |
| D-04 | Điều kiện kích hoạt NV2 | NV1 **đủ chỗ**; đơn NV1 **bị từ chối**; tin NV1 **bị hủy**; (bổ sung D-26) SV **từ chối / để hết hạn** lời mời NV1; (D-28) lời mời NV1 **bị thu hồi**. |
| D-05 | Ngành | **Bắt buộc đúng ngành**: SV chỉ nộp được tin có ngành của mình. |
| D-06 | Actor mới | Thêm **Admin/Nhà trường**: quản lý đợt, quản lý tài khoản, duyệt tin tuyển, xem báo cáo. |
| D-07 | Phạm vi ràng buộc | Ràng buộc "1 vị trí" và "NV1 + NV2" áp dụng **theo từng đợt**. |
| D-08 | NV2 quá hạn | NV2 **chưa được kích hoạt trước hạn nộp của tin NV2 → đơn NV2 bị hủy**; hồ sơ SV được **đẩy về Trường xử lý**; Trường ra quyết định cuối cùng. |
| D-09 | Trường phân bổ | Áp dụng cho **mọi SV chưa có vị trí**; quyết định của Trường là **cuối cùng**, tạo xác nhận vị trí ngay, không cần SV/ĐV đồng ý. |
| D-10 | Sửa tin khi đã có đơn | Chỉ sửa: mô tả, gia hạn nộp, tăng số chỗ. Không thu hẹp ngành, không rút ngắn hạn, không giảm chỗ dưới số đã nhận. |
| D-11 | Vòng đời tin | Có: lưu nháp, đóng sớm, gia hạn / mở lại tin hết hạn, hủy tin. |
| D-12 | Duyệt lại | Tin đã duyệt, sửa các trường được phép → **không cần duyệt lại**. |
| D-13 | Admin từ chối tin | Trả về **kèm lý do**, ĐV sửa và gửi duyệt lại. |
| D-14 | Hồ sơ | Mỗi SV **chỉ 1 hồ sơ**; đơn lưu **bản chụp (snapshot)** hồ sơ tại thời điểm nộp. |
| D-15 | Sửa/rút đơn | SV **không được sửa, không được rút** đơn đã nộp. |
| D-16 | Mốc hạn nộp | Hạn nộp gồm **ngày + giờ cụ thể**; đơn hợp lệ nếu thời điểm ghi nhận **< mốc hạn**. |
| D-17 | Tài khoản ĐV | **1 tài khoản / đơn vị**; người phỏng vấn chỉ là trường văn bản. |
| D-18 | Duyệt đơn | Phỏng vấn **không bắt buộc** (tùy doanh nghiệp); ĐV có thể **từ chối không cần phỏng vấn**; có **ghi chú nội bộ**. Không có chức năng mở lại đơn đã từ chối. |
| D-19 | Hiển thị NV2 | Đơn NV2 đang chờ **ẩn hoàn toàn** với ĐV NV2. |
| D-20 | Lịch phỏng vấn | ĐV chọn **1 khung giờ**; nhiều SV có thể **chung một khung giờ**, đến và xếp hàng chờ lượt. SV phải tự sắp xếp thời gian. |
| D-21 | Đổi ca | SV đề nghị đổi **chỉ nêu lý do**; ĐV quyết định. |
| D-22 | Không phản hồi lịch | **Tự động xác nhận** tại thời điểm **24 giờ trước giờ bắt đầu**; ĐV phải đề xuất **trước ≥ 48 giờ**. SV không đến → coi như bỏ (Vắng mặt). |
| D-23 | Xung đột lịch | **SV không được có lịch ở 2 doanh nghiệp cùng lúc**; tại mỗi thời điểm SV chỉ làm việc với 1 doanh nghiệp. Doanh nghiệp **được phép** xếp nhiều SV trùng giờ. |
| D-24 | Kết quả PV | **Đạt / Không đạt / Vắng mặt** + nhận xét. SV thấy kết quả, **không** thấy nhận xét. Không đạt / Vắng mặt → đơn bị từ chối. Chỉ 1 vòng phỏng vấn. |
| D-25 | ĐV đổi/hủy ca đã xác nhận | **Được**, bằng cách hủy ca cũ (kèm lý do) và **đề xuất lại**; không được khi ca đã bắt đầu. |
| D-26 | Từ chối / hết hạn LM NV1 | **NV2 được kích hoạt**. |
| D-27 | Gửi LM vượt chỗ | **Được**; **ai nhận trước được trước**. |
| D-28 | Quyền ĐV với lời mời | **Thu hồi** khi SV chưa phản hồi; **gia hạn** thời hạn trả lời; **hủy sau khi SV đã nhận**. |
| D-29 | SV hủy sau khi nhận | **Không**, quyết định là cuối cùng. |
| D-30 | ĐV hủy vị trí SV đã nhận | SV **chuyển về Trường xử lý**; ghi lý do bắt buộc; chỗ được giải phóng; NV2 không mở lại. |
| D-31 | Hạn trả lời LM | ĐV tự đặt, **tối thiểu 24 giờ, tối đa 7 ngày**, không vượt quá ngày kết thúc đợt; nhận trước mốc hạn là hợp lệ. |
| D-32 | NV1 & NV2 cùng DN | **Được**, miễn là **khác vị trí**. |
| D-33 | Nhắc nhở (Nice to have) | **Thông báo trong hệ thống + email**; nhắc PV trước 24h và 2h; nhắc hạn LM trước 24h. |
| D-34 | Rút đơn (tái xác nhận) | **Đã nộp thì không được rút** – áp dụng cho cả NV1 và NV2 (kể cả NV2 đang *Chờ kích hoạt*), ở mọi trạng thái. Không có thao tác rút nào cho SV, kể cả qua Admin. |
| D-35 | Phê duyệt | Người dùng **duyệt toàn bộ** giả định A-01..A-17 và phương án mặc định của Q-01..Q-06. |

---

## 1. Tổng quan dự án (01-project-overview)

### 1.1 Mục tiêu nghiệp vụ
1. Số hóa toàn bộ quy trình từ **đăng tin → nộp đơn → phỏng vấn → mời → xác nhận vị trí OJT** cho từng đợt OJT.
2. Đảm bảo **mỗi sinh viên có tối đa 1 vị trí OJT mỗi đợt** và không vị trí nào bị nhận vượt số chỗ.
3. Tự động thực thi các mốc thời gian: hạn nộp đơn, hạn xác nhận lịch, hạn trả lời lời mời.
4. Ngăn sinh viên bị trùng lịch phỏng vấn giữa các doanh nghiệp.
5. Không bỏ sót sinh viên: SV không thành công ở cả hai nguyện vọng được **Nhà trường phân bổ** vào vị trí còn chỗ.

### 1.2 Actor

| Actor | Mô tả | Ghi chú |
|---|---|---|
| Sinh viên (SV) | Tìm tin, nộp đơn (NV1 + NV2), xác nhận/đổi lịch PV, nhận/từ chối lời mời. | Ngành do Admin gán. |
| Đơn vị tiếp nhận (ĐV) | Doanh nghiệp đăng tin, duyệt đơn, phỏng vấn, gửi lời mời, theo dõi xác nhận. | 1 tài khoản / đơn vị (D-17). |
| Admin / Nhà trường | Quản lý đợt, tài khoản, duyệt tin, phân bổ SV chưa có vị trí, xem báo cáo. | **Mở rộng phạm vi** so với mô tả gốc (D-06). |
| Hệ thống (tác nhân thời gian) | Job tự động: hết hạn tin, tự xác nhận lịch, hết hạn lời mời, gửi nhắc nhở. | Không phải người dùng. |

### 1.3 Phạm vi

**Trong phạm vi (MVP – Must have)**
- Quản lý đợt OJT, tài khoản (Admin).
- Quản lý tin tuyển: nháp, duyệt, đăng, sửa có giới hạn, hết hạn, đóng sớm, gia hạn/mở lại, hủy, đủ chỗ.
- Hồ sơ SV (1 hồ sơ) và đơn ứng tuyển NV1/NV2 với snapshot.
- Duyệt đơn, phỏng vấn (tùy chọn), kiểm tra xung đột lịch theo SV.
- Lời mời có hạn trả lời; xác nhận vị trí; kiểm soát số chỗ khi nhận đồng thời.
- Trường phân bổ SV chưa có vị trí; báo cáo tổng hợp.

**Nice to have (Could)**: nhắc lịch phỏng vấn và nhắc hạn trả lời lời mời (in-app + email).

**Ngoài phạm vi**: quản lý quá trình thực tập sau khi xác nhận (nhật ký, đánh giá thực tập), nhiều thành viên trong một ĐV, nhiều vòng phỏng vấn, SV tự đăng ký tài khoản, chat giữa SV và ĐV, tích hợp lịch ngoài (Google Calendar).

### 1.4 Tóm tắt tính năng

| Mã | Tính năng gốc / bổ sung | Actor |
|---|---|---|
| F-SV-1 | Lọc vị trí theo ngành và hạn, đọc yêu cầu, chọn hồ sơ để nộp; theo dõi tiến độ từng đơn | SV |
| F-SV-2 | Xem lịch PV đề xuất, xác nhận hoặc đề nghị đổi ca | SV |
| F-SV-3 | Xem lời mời và hạn phản hồi, nhận/từ chối; trạng thái đơn phản ánh quyết định | SV |
| F-DV-1 | Đăng vị trí, yêu cầu, hạn nộp; dừng nhận đơn khi tin hết hạn | ĐV |
| F-DV-2 | Xem hồ sơ theo vị trí, chọn ứng viên, đề xuất lịch PV; kiểm tra xung đột trước khi chốt ca | ĐV |
| F-DV-3 | Ghi kết quả PV, gửi lời mời có hạn, theo dõi vị trí đã được SV xác nhận | ĐV |
| F-AD-1 | Quản lý đợt OJT và tài khoản (bổ sung D-06) | Admin |
| F-AD-2 | Duyệt tin tuyển (bổ sung D-06) | Admin |
| F-AD-3 | Phân bổ SV chưa có vị trí (bổ sung D-08, D-09) | Admin |
| F-AD-4 | Báo cáo tổng hợp (bổ sung D-06) | Admin |
| F-NH-1 | Nhắc lịch PV và hạn trả lời lời mời (Nice to have) | Hệ thống |

---

## 2. Đặc tả tính năng (02-feature-specifications)

### 2.1 Phân rã tính năng

```
OJT System
├── A. Quản trị (Admin)
│   ├── A1 Quản lý đợt OJT
│   ├── A2 Quản lý tài khoản SV / ĐV
│   ├── A3 Duyệt / từ chối tin tuyển
│   ├── A4 Danh sách SV chờ trường xử lý & phân bổ
│   └── A5 Báo cáo tổng hợp
├── B. Tin tuyển (ĐV)
│   ├── B1 Tạo / lưu nháp / gửi duyệt
│   ├── B2 Sửa tin (giới hạn theo trạng thái)
│   ├── B3 Đóng sớm / gia hạn / mở lại / hủy
│   └── B4 Tự động hết hạn & đủ chỗ (Hệ thống)
├── C. Tìm kiếm & ứng tuyển (SV)
│   ├── C1 Hồ sơ cá nhân (1 hồ sơ)
│   ├── C2 Tìm kiếm, lọc theo ngành & hạn, xem chi tiết
│   ├── C3 Nộp đơn NV1 (+ NV2) kèm snapshot
│   └── C4 Theo dõi tiến độ từng đơn
├── D. Duyệt đơn (ĐV)
│   ├── D1 Danh sách đơn theo vị trí, xem snapshot
│   ├── D2 Ghi chú nội bộ
│   └── D3 Từ chối đơn
├── E. Phỏng vấn
│   ├── E1 ĐV đề xuất khung giờ (kiểm tra xung đột SV)
│   ├── E2 SV xác nhận / đề nghị đổi
│   ├── E3 ĐV xử lý đề nghị đổi; đổi/hủy ca đã xác nhận
│   ├── E4 Tự động xác nhận T−24h (Hệ thống)
│   └── E5 Ghi kết quả
├── F. Lời mời & xác nhận vị trí
│   ├── F1 ĐV gửi lời mời có hạn
│   ├── F2 SV nhận / từ chối
│   ├── F3 ĐV thu hồi / gia hạn
│   ├── F4 Hết hạn lời mời (Hệ thống)
│   ├── F5 ĐV theo dõi & hủy vị trí đã xác nhận
│   └── F6 Kích hoạt / hủy NV2 (Hệ thống)
└── G. Thông báo & nhắc nhở
    ├── G1 Thông báo sự kiện trong hệ thống
    └── G2 Nhắc PV / hạn LM qua in-app + email (Could)
```

### 2.2 Mô tả chi tiết tính năng

#### A1. Quản lý đợt OJT
Admin tạo đợt với: tên đợt, thời điểm bắt đầu tuyển, thời điểm kết thúc tuyển. Trạng thái đợt được tính theo thời gian: *Sắp diễn ra* (now < bắt đầu), *Đang diễn ra* (bắt đầu ≤ now < kết thúc), *Đã kết thúc* (now ≥ kết thúc). Mọi tin tuyển, đơn, lời mời, xác nhận vị trí đều thuộc đúng một đợt.

#### A2. Quản lý tài khoản
Admin tạo tài khoản SV (MSSV, họ tên, email, **ngành**) và ĐV (tên đơn vị, email đăng nhập, người liên hệ, SĐT, địa chỉ); khóa/mở khóa tài khoản. SV và ĐV không tự đăng ký.

#### A3. Duyệt tin
Tin do ĐV gửi duyệt vào hàng chờ của Admin. Admin *Duyệt* → tin hiển thị cho SV; *Từ chối* → bắt buộc nhập lý do, tin trở về ĐV để sửa và gửi lại.

#### A4. Phân bổ SV
Danh sách "Chờ trường xử lý" gồm các SV trong đợt mà mọi đơn đã kết thúc không thành công, hoặc vị trí đã xác nhận bị ĐV hủy. Admin chọn SV và một vị trí còn chỗ trong cùng đợt → hệ thống tạo **xác nhận vị trí** ngay (nguồn: Trường phân bổ).

#### A5. Báo cáo
Theo đợt: tổng SV; số SV *Đã có vị trí / Đang ứng tuyển / Chờ trường xử lý / Chưa ứng tuyển*; theo ĐV/vị trí: số chỗ, số đã xác nhận, số đơn. Hỗ trợ xuất CSV *(P)*.

#### B. Tin tuyển
Trường thông tin: đợt, tiêu đề, mô tả công việc, yêu cầu, danh sách ngành áp dụng (≥ 1), số chỗ (≥ 1), hạn nộp (ngày + giờ), địa điểm làm việc, hình thức (onsite/hybrid/remote), quyền lợi *(tùy chọn)*. Tin chỉ hiển thị cho SV khi ở trạng thái *Đang mở*. Tin *Hết hạn / Đã đóng / Đã đủ chỗ* dừng nhận đơn mới nhưng ĐV **vẫn xử lý** đơn đã có. Tin *Đã hủy* chấm dứt toàn bộ xử lý.

#### C. Ứng tuyển
SV duy trì 1 hồ sơ (thông tin cá nhân + CV PDF). Khi nộp, SV chọn **NV1 (bắt buộc)** và **NV2 (tùy chọn)** trong **một lần nộp duy nhất mỗi đợt**. Hệ thống lưu snapshot hồ sơ vào mỗi đơn. NV1 hiển thị ngay cho ĐV; NV2 ở trạng thái *Chờ kích hoạt*, ẩn với ĐV đến khi NV1 không thành công. SV không sửa/rút đơn.

#### D. Duyệt đơn
ĐV xem đơn theo từng vị trí, lọc theo trạng thái, xem snapshot hồ sơ, ghi chú nội bộ (SV không thấy). Từ một đơn, ĐV có thể: đề xuất phỏng vấn; gửi lời mời trực tiếp (không phỏng vấn); hoặc từ chối.

#### E. Phỏng vấn
ĐV đề xuất một khung giờ (bắt đầu, kết thúc), hình thức (trực tiếp/online), địa điểm hoặc link, người phỏng vấn (văn bản), ghi chú. Nhiều SV có thể chung một khung giờ. Hệ thống chặn nếu **SV** đã có lịch khác chồng giờ. SV xác nhận hoặc đề nghị đổi (nêu lý do). Không phản hồi → tự xác nhận lúc T−24h. ĐV ghi kết quả sau giờ bắt đầu.

#### F. Lời mời & xác nhận
ĐV gửi lời mời với hạn trả lời 24h–7 ngày. SV nhận/từ chối trước hạn. Nhận thành công → tạo **xác nhận vị trí**, NV2 (nếu còn) bị hủy. Khi vị trí đủ chỗ, mọi đơn/lời mời đang mở khác của vị trí đó kết thúc *Không thành công – hết chỗ*. ĐV có thể thu hồi lời mời chưa phản hồi, gia hạn, hoặc hủy vị trí đã được SV nhận (SV về Trường xử lý).

#### G. Thông báo
Mọi sự kiện thay đổi trạng thái ảnh hưởng đến người dùng sinh thông báo trong hệ thống *(Should)*. Nhắc nhở qua email *(Could)*.

### 2.3 Luồng tổng thể (happy path và nhánh chính)

```mermaid
flowchart TD
    A[Admin tạo đợt & tài khoản] --> B[ĐV tạo tin → gửi duyệt]
    B --> C{Admin duyệt?}
    C -- Từ chối + lý do --> B
    C -- Duyệt --> D[Tin Đang mở]
    D --> E[SV lọc theo ngành/hạn, nộp NV1 + NV2]
    E --> F[ĐV xem đơn NV1]
    F -- Từ chối --> X[NV1 kết thúc không thành công]
    F -- Phỏng vấn --> G[Đề xuất khung giờ → SV xác nhận/đổi/tự xác nhận]
    G --> H{Kết quả}
    H -- Không đạt / Vắng --> X
    H -- Đạt --> I[Gửi lời mời]
    F -- Mời thẳng --> I
    I --> J{SV phản hồi}
    J -- Nhận, còn chỗ --> K[Xác nhận vị trí ✔ – NV2 bị hủy]
    J -- Từ chối / hết hạn / bị thu hồi / hết chỗ --> X
    X --> Y{Có NV2 đang chờ & tin NV2 còn mở, còn chỗ?}
    Y -- Có --> Z[Kích hoạt NV2 → quay lại bước ĐV xem đơn]
    Y -- Không --> S[SV vào danh sách Chờ trường xử lý]
    S --> T[Admin phân bổ vào vị trí còn chỗ → Xác nhận vị trí ✔]
    K -- ĐV hủy vị trí --> S
```

---

## 3. Quy tắc nghiệp vụ (03-business-rules)

> Định dạng rút gọn: mỗi quy tắc gồm Mô tả · Trigger · Điều kiện · Kết quả mong đợi · Tính năng liên quan · Trạng thái.
> Quy ước thời gian chung **BR-GEN-001**: mọi so sánh thời gian dùng **giờ máy chủ**, múi giờ **Asia/Ho_Chi_Minh (UTC+7)** *(P)*.

### 3.1 Chung & Đợt OJT (BR-GEN, BR-PER)

| Rule ID | Tên | Mô tả / Điều kiện | Kết quả mong đợi | Liên quan | Trạng thái |
|---|---|---|---|---|---|
| BR-GEN-001 | Nguồn thời gian | Mọi kiểm tra hạn dùng thời điểm máy chủ ghi nhận yêu cầu (UTC+7). | Thời gian client không có giá trị pháp lý. | Toàn hệ thống | P |
| BR-GEN-002 | Job + kiểm tra tức thời | Mọi trạng thái hết hạn do job đặt, nhưng mọi thao tác đều **kiểm tra lại hạn tại thời điểm thực hiện**, kể cả khi job chưa chạy. | Không có thao tác nào thành công sau mốc hạn do job chạy trễ. | Toàn hệ thống | P |
| BR-PER-001 | Đợt thuộc tính | Đợt có tên (duy nhất), bắt đầu tuyển < kết thúc tuyển. | Lưu thất bại nếu vi phạm. | A1 | P |
| BR-PER-002 | Tin trong đợt | Hạn nộp của tin phải nằm trong [bắt đầu tuyển, kết thúc tuyển] của đợt. | Chặn lưu/gửi duyệt/gia hạn vượt đợt. | B1, B3 | P |
| BR-PER-003 | Sửa đợt | Không được đặt kết thúc tuyển sớm hơn hạn nộp lớn nhất của các tin trong đợt; chỉ xóa đợt khi chưa có tin. | Báo lỗi. | A1 | P |
| BR-PER-004 | Phạm vi ràng buộc | Các ràng buộc "1 lần nộp", "NV1+NV2", "1 vị trí" tính **riêng từng đợt**. | — | C3, F2 | C (D-07) |

### 3.2 Tin tuyển (BR-POS)

| Rule ID | Tên | Mô tả / Điều kiện | Kết quả mong đợi | Liên quan | Trạng thái |
|---|---|---|---|---|---|
| BR-POS-001 | Duyệt trước khi hiển thị | Tin chỉ hiển thị cho SV khi Admin đã duyệt (trạng thái *Đang mở*). | SV không thấy tin Nháp/Chờ duyệt/Bị từ chối. | B1, A3 | C (D-06) |
| BR-POS-002 | Điều kiện gửi duyệt | Đủ trường bắt buộc; ≥ 1 ngành; số chỗ ≥ 1; hạn nộp > now và trong đợt; đợt chưa kết thúc. | Chặn gửi duyệt, liệt kê trường lỗi. | B1 | P |
| BR-POS-003 | Duyệt khi hạn đã qua | Admin không duyệt được tin có hạn nộp ≤ now. | Báo "Hạn nộp đã qua, yêu cầu ĐV cập nhật"; Admin có thể từ chối kèm lý do. | A3 | P |
| BR-POS-004 | Từ chối tin | Admin từ chối bắt buộc nhập lý do (≥ 10 ký tự). | Tin → *Bị từ chối*; ĐV thấy lý do, sửa, gửi lại. | A3 | C (D-13) |
| BR-POS-005 | Sửa sau duyệt không duyệt lại | Thay đổi hợp lệ trên tin đã duyệt áp dụng ngay, lưu lịch sử thay đổi. | — | B2 | C (D-12) |
| BR-POS-006 | Giới hạn sửa khi đã có đơn | Khi tin có ≥ 1 đơn (kể cả NV2 chờ): **được** sửa mô tả/yêu cầu/quyền lợi, **gia hạn** hạn nộp, **thêm** ngành, **tăng** số chỗ, giảm số chỗ nhưng **không dưới số đã xác nhận**; **không được** bỏ ngành, rút ngắn hạn nộp, đổi đợt. | Chặn thay đổi trái quy tắc kèm thông báo cụ thể. | B2 | C (D-10) – phần "thêm ngành", "giảm không dưới số đã nhận" là diễn giải *(P)* |
| BR-POS-007 | Sửa khi chưa có đơn | Tin đã duyệt chưa có đơn: sửa mọi trường trừ đợt; hạn mới vẫn phải > now. | — | B2 | P |
| BR-POS-008 | Hết hạn tự động | Khi now ≥ hạn nộp, tin *Đang mở* → *Hết hạn*. | Dừng nhận đơn mới; đơn cũ tiếp tục xử lý. | B4 | C |
| BR-POS-009 | Đóng sớm | ĐV đóng tin *Đang mở* trước hạn. | Tin → *Đã đóng*; hiệu lực như hết hạn (dừng nhận đơn, xử lý tiếp đơn cũ). | B3 | C (D-11) |
| BR-POS-010 | Gia hạn / mở lại | ĐV đặt hạn mới > now và ≤ kết thúc đợt cho tin *Đang mở / Hết hạn / Đã đóng*. | *Hết hạn / Đã đóng* → *Đang mở*; không cần duyệt lại. Không áp dụng cho tin *Đã đủ chỗ* trừ khi đồng thời tăng số chỗ. | B3 | C (D-11, D-12) |
| BR-POS-011 | Hủy tin | ĐV hủy tin kèm lý do. **Chỉ cho hủy khi tin không có xác nhận vị trí hiệu lực**. | Tin → *Đã hủy*; xử lý dây chuyền theo BR-APP-012. | B3 | C (D-11); điều kiện chặn *(P)* |
| BR-POS-012 | Đủ chỗ | Khi số xác nhận vị trí hiệu lực = số chỗ, tin → *Đã đủ chỗ*. | Dừng nhận đơn mới; dây chuyền BR-INV-009. | B4 | C (D-04, D-27) |
| BR-POS-013 | Hết đủ chỗ | Khi số xác nhận < số chỗ (tăng chỗ hoặc vị trí bị hủy), trạng thái tính lại: đã đóng thủ công → *Đã đóng*; hạn > now → *Đang mở*; ngược lại → *Hết hạn*. | Đơn đã kết thúc trước đó **không** được mở lại. | B4 | P |
| BR-POS-014 | Xóa tin | Chỉ xóa vĩnh viễn tin *Nháp* hoặc *Bị từ chối*. | — | B1 | P |

### 3.3 Hồ sơ & đơn ứng tuyển (BR-APP)

| Rule ID | Tên | Mô tả / Điều kiện | Kết quả mong đợi | Liên quan | Trạng thái |
|---|---|---|---|---|---|
| BR-APP-001 | Một hồ sơ | Mỗi SV có đúng 1 hồ sơ; ngành do Admin gán, SV không sửa. | — | C1 | C (D-14) |
| BR-APP-002 | Hồ sơ đầy đủ | Nộp đơn yêu cầu hồ sơ có: họ tên, MSSV, ngành, email, SĐT, CV PDF ≤ 5 MB. | Chặn nộp, dẫn tới trang hồ sơ. | C1, C3 | P |
| BR-APP-003 | Snapshot | Khi nộp, hệ thống sao chép toàn bộ hồ sơ + file CV vào từng đơn. Sửa hồ sơ sau đó không ảnh hưởng đơn. | ĐV luôn thấy snapshot. | C3, D1 | C (D-14) |
| BR-APP-004 | Một lần nộp mỗi đợt | Mỗi SV chỉ có **1 lần nộp** trong một đợt, gồm NV1 (bắt buộc) và NV2 (tùy chọn). | Lần nộp thứ hai bị chặn: "Bạn đã nộp nguyện vọng cho đợt này". | C3 | C (D-03, D-15) – "NV2 tùy chọn" *(P)* |
| BR-APP-005 | Điều kiện tin khi nộp | Cả NV1 và NV2 phải: *Đang mở*, now < hạn nộp, cùng đợt đang diễn ra. | Chặn toàn bộ lần nộp nếu một tin không hợp lệ. | C3 | C (D-16) |
| BR-APP-006 | Đúng ngành | Ngành của SV ∈ danh sách ngành của tin (cho cả NV1 và NV2). | Chặn: "Vị trí không áp dụng cho ngành của bạn". | C2, C3 | C (D-05) |
| BR-APP-007 | NV1 ≠ NV2 | NV1 và NV2 phải là hai tin khác nhau; được cùng một ĐV. | Chặn nếu trùng tin. | C3 | C (D-32) |
| BR-APP-008 | Nộp nguyên tử | NV1 và NV2 được tạo trong cùng một giao dịch; lỗi giữa chừng → không đơn nào được tạo. Yêu cầu trùng (double-click) chỉ xử lý một lần. | SV thấy lỗi và có thể nộp lại. | C3 | P |
| BR-APP-009 | Không sửa, không rút | SV không sửa hay rút đơn đã nộp (NV1 và NV2, mọi trạng thái). API không cung cấp thao tác rút. | Không có nút sửa/rút; mọi yêu cầu rút bị từ chối. | C4 | C (D-15, D-34) |
| BR-APP-010 | NV2 ẩn | Đơn NV2 *Chờ kích hoạt* không hiển thị (kể cả số lượng) với ĐV. | — | D1 | C (D-19) |
| BR-APP-011 | Kích hoạt NV2 | Khi đơn NV1 kết thúc ở *Không được chọn* hoặc *Không thành công* (bất kỳ lý do nào trừ "ĐV hủy vị trí đã xác nhận"), nếu NV2 đang *Chờ kích hoạt* **và** tin NV2 *Đang mở*, now < hạn nộp, còn chỗ → NV2 → *Đã nộp* (hiển thị với ĐV, ghi thời điểm kích hoạt). | Thông báo SV & ĐV NV2. | F6 | C (D-04, D-26) |
| BR-APP-012 | Tin bị hủy | Khi tin bị hủy: mọi đơn chưa kết thúc của tin → *Không thành công* (lý do: tin bị hủy); đơn NV2 *Chờ kích hoạt* trỏ tới tin → *Đã hủy*; ca PV chưa hoàn thành → *Đã hủy*; lời mời *Đang chờ* → *Không còn hiệu lực*. Sau đó áp dụng BR-APP-011 cho các SV có NV1 bị ảnh hưởng. | — | B3 | C (D-04) |
| BR-APP-013 | Hủy NV2 khi quá hạn | Khi now ≥ hạn nộp (hoặc tin bị đóng sớm / đủ chỗ / bị hủy) của tin NV2 mà NV2 vẫn *Chờ kích hoạt* → NV2 *Đã hủy*. | Thông báo SV: "Nguyện vọng 2 đã hết hiệu lực". | F6 | C (D-08); áp dụng cho "đóng sớm" & "đủ chỗ" *(P)* |
| BR-APP-014 | Hủy NV2 khi NV1 thành công | SV nhận lời mời NV1 thành công → NV2 (nếu chưa kết thúc) *Đã hủy*. | — | F2 | C (D-02) |
| BR-APP-015 | Một đơn hoạt động | Tại mỗi thời điểm, SV có tối đa **1 đơn đang được xử lý** (không tính NV2 *Chờ kích hoạt*). | Hệ quả của D-03/D-23; dùng làm ràng buộc kiểm tra dữ liệu. | C3, F6 | C (D-23) |
| BR-APP-016 | Từ chối đơn | ĐV từ chối đơn ở *Đã nộp / Đang phỏng vấn / Đạt phỏng vấn*; lý do hiển thị cho SV là tùy chọn. Không thể mở lại đơn đã từ chối. | Đơn → *Không được chọn*; ca PV chưa hoàn thành → *Đã hủy*; áp dụng BR-APP-011. | D3 | C (D-18) |
| BR-APP-017 | Ghi chú nội bộ | Ghi chú của ĐV trên đơn chỉ ĐV thấy. | — | D2 | C (D-18) |
| BR-APP-018 | Trạng thái SV theo đợt | Hệ thống tính: *Chưa ứng tuyển* / *Đang ứng tuyển* (có đơn chưa kết thúc, kể cả NV2 chờ) / *Đã có vị trí* (có xác nhận hiệu lực) / *Chờ trường xử lý* (đã nộp, mọi đơn đã kết thúc, không có xác nhận hiệu lực). | Dùng cho Admin và SV. | A4, A5 | C (D-08, D-09) |

### 3.4 Phỏng vấn (BR-INT)

| Rule ID | Tên | Mô tả / Điều kiện | Kết quả mong đợi | Liên quan | Trạng thái |
|---|---|---|---|---|---|
| BR-INT-001 | Phỏng vấn tùy chọn | ĐV có thể gửi lời mời mà không phỏng vấn. | — | E, F1 | C (D-18) |
| BR-INT-002 | Điều kiện đề xuất | Đơn ở *Đã nộp*; không có ca nào khác chưa kết thúc trên đơn; tin không *Đã hủy*. | Chặn kèm thông báo. | E1 | P |
| BR-INT-003 | Thời gian khung giờ | Bắt đầu ≥ now + 48h; kết thúc > bắt đầu; cùng một ngày *(P)*. | Chặn nếu vi phạm. | E1 | C (D-22) – "cùng ngày" *(P)* |
| BR-INT-004 | Xung đột lịch SV | Không tạo/xác nhận ca cho SV nếu SV đã có ca khác ở trạng thái *Đề xuất / Yêu cầu đổi / Đã xác nhận* mà khoảng thời gian chồng nhau: `start_A < end_B` **và** `start_B < end_A` (chạm mép là hợp lệ). | Chặn: "Sinh viên đã có lịch phỏng vấn khác trong khung giờ này" (không tiết lộ ĐV kia). | E1, E2 | C (D-23) |
| BR-INT-005 | Không kiểm tra trùng phía ĐV | ĐV được đề xuất cùng một khung giờ cho nhiều SV (phỏng vấn xếp hàng). | Hệ thống hiển thị số SV đã có trong khung giờ đó (thông tin). | E1 | C (D-20) |
| BR-INT-006 | SV xác nhận | SV xác nhận ca *Đề xuất* trước giờ bắt đầu. | Ca → *Đã xác nhận*. | E2 | C |
| BR-INT-007 | Đề nghị đổi | SV đề nghị đổi ca *Đề xuất* khi now < bắt đầu − 24h, bắt buộc nhập lý do (≥ 10 ký tự). Tối đa **1 lần đề nghị đổi cho mỗi đơn**. | Ca → *Yêu cầu đổi*; thông báo ĐV. | E2 | C (D-21); giới hạn 1 lần *(P)* |
| BR-INT-008 | ĐV xử lý đề nghị đổi | ĐV chọn: (a) đề xuất khung giờ mới → ca cũ *Đã hủy*, tạo ca mới *Đề xuất* (BR-INT-003/004); hoặc (b) giữ nguyên → ca → *Đã xác nhận*, kèm phản hồi. | Thông báo SV. | E3 | C (D-21) |
| BR-INT-009 | Tự xác nhận | Tại bắt đầu − 24h, ca *Đề xuất* hoặc *Yêu cầu đổi* chưa được xử lý → *Đã xác nhận*. | Thông báo SV & ĐV. | E4 | C (D-22); áp dụng cho *Yêu cầu đổi* *(P)* |
| BR-INT-010 | ĐV đổi/hủy ca | Trước giờ bắt đầu, ĐV có thể hủy ca (*Đề xuất / Yêu cầu đổi / Đã xác nhận*) kèm lý do **và bắt buộc đề xuất ca mới** trong cùng thao tác. Không cho khi now ≥ bắt đầu. | Ca cũ *Đã hủy*; ca mới *Đề xuất*. | E3 | C (D-25) |
| BR-INT-011 | Ghi kết quả | Chỉ ghi khi ca *Đã xác nhận* và now ≥ bắt đầu. Giá trị: *Đạt / Không đạt / Vắng mặt*; nhận xét tùy chọn. Kết quả **không sửa** sau khi lưu. | Ca → *Hoàn thành*. Đạt → đơn *Đạt phỏng vấn*; Không đạt / Vắng mặt → đơn *Không được chọn* (BR-APP-011). | E5 | C (D-24); "không sửa" *(P)* |
| BR-INT-012 | Hiển thị kết quả | SV thấy kết quả, không thấy nhận xét. | — | C4 | C (D-24) |
| BR-INT-013 | Một vòng | Mỗi đơn có tối đa 1 ca *Hoàn thành*. | Không đề xuất PV cho đơn *Đạt phỏng vấn*. | E | C (D-24) |

### 3.5 Lời mời (BR-INV)

| Rule ID | Tên | Mô tả / Điều kiện | Kết quả mong đợi | Liên quan | Trạng thái |
|---|---|---|---|---|---|
| BR-INV-001 | Điều kiện gửi | Đơn ở *Đã nộp* hoặc *Đạt phỏng vấn* (không phải *Đang phỏng vấn*); tin không *Đã hủy / Đã đủ chỗ*; đơn chưa có lời mời. | Chặn kèm thông báo. | F1 | C (D-18); điều kiện chi tiết *(P)* |
| BR-INV-002 | Hạn trả lời | now + 24h ≤ hạn ≤ now + 7 ngày và ≤ kết thúc đợt. | Chặn nếu vi phạm. | F1 | C (D-31) |
| BR-INV-003 | Gửi vượt chỗ | Được gửi nhiều lời mời hơn số chỗ còn lại (miễn số chỗ còn lại > 0). | Màn hình gửi cảnh báo: "Đang có X lời mời chờ cho Y chỗ còn lại". | F1 | C (D-27) |
| BR-INV-004 | Nhận lời mời (nguyên tử) | Thành công khi **đồng thời**: lời mời *Đang chờ*; now < hạn; số xác nhận hiệu lực của vị trí < số chỗ; SV chưa có xác nhận hiệu lực trong đợt. Thực hiện trong một giao dịch có khóa trên bản ghi vị trí. | Lời mời → *Đã nhận*; đơn → *Đã nhận vị trí*; tạo xác nhận vị trí; BR-APP-014; nếu đủ chỗ → BR-POS-012 & BR-INV-009. | F2 | C (D-02, D-27) |
| BR-INV-005 | Nhận khi hết chỗ | Nếu tại thời điểm nhận vị trí đã đủ chỗ. | Lời mời → *Không còn hiệu lực*; đơn → *Không thành công* (hết chỗ); thông báo "Vị trí đã đủ người"; BR-APP-011. | F2 | C (D-27) |
| BR-INV-006 | Từ chối | SV từ chối lời mời *Đang chờ* trước hạn; lý do tùy chọn. Không thể đổi ý. | Lời mời → *Đã từ chối*; đơn → *Không thành công*; BR-APP-011 (nếu là NV1). | F2 | C (D-26) |
| BR-INV-007 | Hết hạn | now ≥ hạn trả lời và lời mời *Đang chờ*. | → *Hết hạn*; đơn → *Không thành công*; BR-APP-011. | F4 | C (D-26) |
| BR-INV-008 | Thu hồi | ĐV thu hồi lời mời *Đang chờ*, lý do bắt buộc. | → *Đã thu hồi*; đơn → *Không thành công*; BR-APP-011. | F3 | C (D-28) |
| BR-INV-009 | Vô hiệu khi đủ chỗ | Khi vị trí đủ chỗ: mọi lời mời *Đang chờ* → *Không còn hiệu lực*; mọi đơn chưa kết thúc của vị trí → *Không thành công* (hết chỗ); ca PV chưa hoàn thành → *Đã hủy*; NV2 *Chờ kích hoạt* trỏ tới vị trí → *Đã hủy*. Sau đó BR-APP-011 cho từng SV bị ảnh hưởng. | Thông báo tới từng SV. | B4 | C (D-04, D-27) |
| BR-INV-010 | Gia hạn | Chỉ với lời mời *Đang chờ*; hạn mới > hạn hiện tại, ≤ now + 7 ngày, ≤ kết thúc đợt. | Cập nhật hạn; thông báo SV. | F3 | C (D-28); giới hạn *(P)* |
| BR-INV-011 | SV không hủy sau khi nhận | Không có thao tác hủy cho SV. | — | F2 | C (D-29) |
| BR-INV-012 | Nhận đúng mốc | Yêu cầu nhận/từ chối được ghi nhận tại thời điểm `t`; hợp lệ khi `t < hạn`. | Tại `t = hạn` → coi là hết hạn. | F2 | C (D-31) |

### 3.6 Xác nhận vị trí & phân bổ (BR-PLC)

| Rule ID | Tên | Mô tả / Điều kiện | Kết quả mong đợi | Liên quan | Trạng thái |
|---|---|---|---|---|---|
| BR-PLC-001 | Duy nhất | Mỗi SV có tối đa 1 xác nhận vị trí *hiệu lực* mỗi đợt (ràng buộc duy nhất ở CSDL). | — | F2, A4 | C (D-02) |
| BR-PLC-002 | Không vượt chỗ | Số xác nhận hiệu lực của vị trí ≤ số chỗ, mọi lúc. | — | F2, A4 | C |
| BR-PLC-003 | Nguồn | Xác nhận có nguồn: *Lời mời* hoặc *Trường phân bổ*. | — | F5, A4 | C (D-09) |
| BR-PLC-004 | ĐV hủy vị trí | ĐV hủy xác nhận nguồn *Lời mời*, lý do bắt buộc. | Xác nhận → *Đã hủy*; giải phóng chỗ (BR-POS-013); đơn → *Không thành công* (ĐV hủy vị trí); SV → *Chờ trường xử lý*; NV2 **không** mở lại. | F5 | C (D-28, D-30) |
| BR-PLC-005 | Hủy xác nhận do Trường phân bổ | ĐV **không** được hủy xác nhận nguồn *Trường phân bổ*. | Nút hủy bị ẩn; ĐV liên hệ Trường. | F5 | P |
| BR-PLC-006 | Điều kiện phân bổ | SV ở *Chờ trường xử lý*; vị trí cùng đợt, trạng thái *Đang mở / Hết hạn / Đã đóng*, còn chỗ; ngành SV ∈ ngành của tin. | Tạo xác nhận *hiệu lực* (nguồn *Trường phân bổ*); nếu đủ chỗ → BR-POS-012. Thông báo SV & ĐV. | A4 | C (D-09); điều kiện ngành *(P)* |
| BR-PLC-007 | Quyết định cuối cùng | Phân bổ không cần SV hay ĐV đồng ý. | — | A4 | C (D-09) |
| BR-PLC-008 | SV chưa ứng tuyển | Sau khi đợt kết thúc tuyển, Admin cũng được phân bổ SV *Chưa ứng tuyển*. | — | A4 | P |

### 3.7 Thông báo & nhắc nhở (BR-NTF)

| Rule ID | Tên | Mô tả | Kết quả | Liên quan | Trạng thái |
|---|---|---|---|---|---|
| BR-NTF-001 | Thông báo sự kiện | Mỗi thay đổi trạng thái của đơn/ca/lời mời/xác nhận/tin tạo thông báo in-app cho bên bị ảnh hưởng. | — | G1 | P |
| BR-NTF-002 | Nhắc PV | Gửi in-app + email cho SV với ca *Đã xác nhận* tại bắt đầu − 24h và − 2h. | — | G2 | C (D-33) |
| BR-NTF-003 | Nhắc hạn LM | Gửi in-app + email cho SV với lời mời *Đang chờ* tại hạn − 24h (nếu hạn − 24h > thời điểm gửi). | — | G2 | C (D-33) |
| BR-NTF-004 | Không gửi trùng | Mỗi nhắc nhở gửi tối đa 1 lần; không gửi nếu đối tượng đã đổi trạng thái. | — | G2 | P |

---

## 4. Vòng đời thực thể (04-entity-lifecycles)

### 4.1 Tin tuyển (Position)

| Mã | Nhãn | Ý nghĩa |
|---|---|---|
| DRAFT | Nháp | ĐV đang soạn, chỉ ĐV thấy |
| PENDING_APPROVAL | Chờ duyệt | Chờ Admin |
| REJECTED | Bị từ chối | Admin trả về kèm lý do |
| OPEN | Đang mở | Hiển thị, nhận đơn |
| EXPIRED | Hết hạn | Quá hạn nộp; xử lý tiếp đơn cũ |
| CLOSED | Đã đóng | ĐV đóng sớm; xử lý tiếp đơn cũ |
| FILLED | Đã đủ chỗ | Số xác nhận = số chỗ |
| CANCELLED | Đã hủy | Chấm dứt mọi xử lý (cuối) |

```mermaid
stateDiagram-v2
    [*] --> DRAFT: ĐV tạo
    DRAFT --> PENDING_APPROVAL: ĐV gửi duyệt
    PENDING_APPROVAL --> OPEN: Admin duyệt (hạn > now)
    PENDING_APPROVAL --> REJECTED: Admin từ chối + lý do
    REJECTED --> PENDING_APPROVAL: ĐV sửa & gửi lại
    OPEN --> EXPIRED: Hệ thống, now ≥ hạn
    OPEN --> CLOSED: ĐV đóng sớm
    EXPIRED --> OPEN: ĐV gia hạn
    CLOSED --> OPEN: ĐV mở lại
    OPEN --> FILLED: Đủ chỗ
    EXPIRED --> FILLED: Đủ chỗ
    CLOSED --> FILLED: Đủ chỗ
    FILLED --> OPEN: Giải phóng chỗ & hạn > now
    FILLED --> EXPIRED: Giải phóng chỗ & hạn ≤ now
    FILLED --> CLOSED: Giải phóng chỗ & đã đóng thủ công
    OPEN --> CANCELLED: ĐV hủy (không có xác nhận hiệu lực)
    EXPIRED --> CANCELLED: ĐV hủy
    CLOSED --> CANCELLED: ĐV hủy
    PENDING_APPROVAL --> CANCELLED: ĐV hủy
    CANCELLED --> [*]
```

**Chuyển trạng thái không hợp lệ**: DRAFT → OPEN (bỏ qua duyệt); CANCELLED → bất kỳ; FILLED → CANCELLED (đang có xác nhận hiệu lực); REJECTED → OPEN; gia hạn tin FILLED mà không tăng chỗ.

**Ngoại lệ**: job hết hạn chạy trễ → BR-GEN-002 vẫn chặn nộp đơn; đợt kết thúc trong khi tin OPEN → hạn nộp đã ≤ kết thúc đợt nên tin đã EXPIRED.

### 4.2 Đơn ứng tuyển (Application)

Thuộc tính: `priority` ∈ {NV1, NV2}, `snapshot`, `submitted_at`, `activated_at`, `end_reason`.

| Mã | Nhãn | Ý nghĩa |
|---|---|---|
| WAITING | Chờ kích hoạt | Chỉ NV2; ẩn với ĐV |
| SUBMITTED | Đã nộp | ĐV thấy, chưa xử lý xong |
| INTERVIEWING | Đang phỏng vấn | Có ca chưa hoàn thành |
| PASSED | Đạt phỏng vấn | Chờ ĐV gửi lời mời |
| OFFERED | Đã gửi lời mời | Lời mời đang chờ SV |
| ACCEPTED | Đã nhận vị trí | Thành công (cuối) |
| REJECTED | Không được chọn | ĐV từ chối / PV Không đạt / Vắng mặt (cuối) |
| UNSUCCESSFUL | Không thành công | Cuối; `end_reason` ∈ {POSITION_FILLED, POSITION_CANCELLED, OFFER_DECLINED, OFFER_EXPIRED, OFFER_REVOKED, PLACEMENT_CANCELLED} |
| VOIDED | Đã hủy | Chỉ NV2 (cuối); `end_reason` ∈ {NV1_ACCEPTED, NV2_DEADLINE_PASSED, NV2_POSITION_CLOSED, NV2_POSITION_FILLED, NV2_POSITION_CANCELLED} |

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED: SV nộp (NV1)
    [*] --> WAITING: SV nộp (NV2)
    WAITING --> SUBMITTED: NV1 kết thúc không thành công & tin NV2 còn mở, còn chỗ
    WAITING --> VOIDED: NV1 được nhận / tin NV2 hết hạn, đóng, đủ chỗ, hủy
    SUBMITTED --> INTERVIEWING: ĐV đề xuất PV
    INTERVIEWING --> PASSED: Kết quả Đạt
    INTERVIEWING --> REJECTED: Không đạt / Vắng mặt / ĐV từ chối
    SUBMITTED --> OFFERED: ĐV mời thẳng
    PASSED --> OFFERED: ĐV gửi lời mời
    SUBMITTED --> REJECTED: ĐV từ chối
    PASSED --> REJECTED: ĐV từ chối
    OFFERED --> ACCEPTED: SV nhận (còn chỗ)
    OFFERED --> UNSUCCESSFUL: Từ chối / hết hạn / thu hồi / hết chỗ
    SUBMITTED --> UNSUCCESSFUL: Vị trí đủ chỗ / tin bị hủy
    INTERVIEWING --> UNSUCCESSFUL: Vị trí đủ chỗ / tin bị hủy
    PASSED --> UNSUCCESSFUL: Vị trí đủ chỗ / tin bị hủy
    ACCEPTED --> UNSUCCESSFUL: ĐV hủy vị trí (PLACEMENT_CANCELLED)
```

**Không hợp lệ**: mọi chuyển do SV khởi tạo (sửa/rút); REJECTED → bất kỳ; INTERVIEWING → OFFERED (phải có kết quả trước); WAITING → SUBMITTED khi NV1 đã ACCEPTED.

**Kích hoạt NV2 (bảng quyết định)**

| NV1 kết thúc bằng | NV2 đang WAITING & tin NV2 hợp lệ | Kết quả |
|---|---|---|
| REJECTED | Có | NV2 → SUBMITTED |
| UNSUCCESSFUL (FILLED / CANCELLED / DECLINED / EXPIRED / REVOKED) | Có | NV2 → SUBMITTED |
| Bất kỳ ở trên | Không (tin NV2 hết hạn/đóng/đủ chỗ/hủy) | NV2 → VOIDED; SV → Chờ trường xử lý |
| ACCEPTED | — | NV2 → VOIDED (NV1_ACCEPTED) |
| UNSUCCESSFUL (PLACEMENT_CANCELLED) | NV2 đã VOIDED từ trước | SV → Chờ trường xử lý |

### 4.3 Ca phỏng vấn (Interview)

| Mã | Nhãn |
|---|---|
| PROPOSED | Đề xuất |
| RESCHEDULE_REQUESTED | Yêu cầu đổi |
| CONFIRMED | Đã xác nhận |
| COMPLETED | Hoàn thành (có kết quả PASS / FAIL / ABSENT) |
| CANCELLED | Đã hủy |

```mermaid
stateDiagram-v2
    [*] --> PROPOSED: ĐV đề xuất (≥ 48h trước, không trùng lịch SV)
    PROPOSED --> CONFIRMED: SV xác nhận / tự động tại T−24h
    PROPOSED --> RESCHEDULE_REQUESTED: SV đề nghị đổi (trước T−24h, 1 lần/đơn)
    RESCHEDULE_REQUESTED --> CONFIRMED: ĐV giữ nguyên / tự động tại T−24h
    RESCHEDULE_REQUESTED --> CANCELLED: ĐV đề xuất ca mới
    PROPOSED --> CANCELLED: ĐV đổi ca / đơn kết thúc
    CONFIRMED --> CANCELLED: ĐV đổi ca (trước T) / đơn kết thúc
    CONFIRMED --> COMPLETED: ĐV ghi kết quả (sau T)
    COMPLETED --> [*]
    CANCELLED --> [*]
```

**Không hợp lệ**: ghi kết quả trước giờ bắt đầu hoặc cho ca chưa CONFIRMED; SV đề nghị đổi ca CONFIRMED; ĐV đổi ca sau giờ bắt đầu; sửa kết quả đã lưu.

### 4.4 Lời mời (Invitation)

| Mã | Nhãn |
|---|---|
| PENDING | Đang chờ |
| ACCEPTED | Đã nhận |
| DECLINED | Đã từ chối |
| EXPIRED | Hết hạn |
| REVOKED | Đã thu hồi |
| INVALIDATED | Không còn hiệu lực (vị trí đủ chỗ / tin bị hủy) |

```mermaid
stateDiagram-v2
    [*] --> PENDING: ĐV gửi (hạn 24h–7 ngày)
    PENDING --> PENDING: ĐV gia hạn
    PENDING --> ACCEPTED: SV nhận (t < hạn, còn chỗ)
    PENDING --> DECLINED: SV từ chối
    PENDING --> EXPIRED: Hệ thống, now ≥ hạn
    PENDING --> REVOKED: ĐV thu hồi + lý do
    PENDING --> INVALIDATED: Vị trí đủ chỗ / tin hủy / nhận khi hết chỗ
```

Tất cả trạng thái khác PENDING là trạng thái cuối. Việc ĐV hủy *sau khi SV nhận* được ghi trên **Xác nhận vị trí**, không đổi trạng thái lời mời.

### 4.5 Xác nhận vị trí (Placement)

| Mã | Nhãn | Ghi chú |
|---|---|---|
| ACTIVE | Hiệu lực | Nguồn INVITATION hoặc SCHOOL_ALLOCATION |
| CANCELLED | Đã hủy | Chỉ ĐV, chỉ nguồn INVITATION, lý do bắt buộc |

```mermaid
stateDiagram-v2
    [*] --> ACTIVE: SV nhận lời mời / Trường phân bổ
    ACTIVE --> CANCELLED: ĐV hủy (nguồn Lời mời) + lý do
    CANCELLED --> [*]
```

### 4.6 Trạng thái SV theo đợt (suy diễn)

```mermaid
stateDiagram-v2
    [*] --> NOT_APPLIED: Chưa ứng tuyển
    NOT_APPLIED --> IN_PROGRESS: Nộp NV1(+NV2)
    IN_PROGRESS --> PLACED: Nhận lời mời thành công
    IN_PROGRESS --> AWAITING_SCHOOL: Mọi đơn kết thúc không thành công
    PLACED --> AWAITING_SCHOOL: ĐV hủy vị trí
    AWAITING_SCHOOL --> PLACED: Trường phân bổ
    NOT_APPLIED --> PLACED: Trường phân bổ (sau khi đợt kết thúc tuyển) (P)
```

### 4.7 Tách bạch các trạng thái
Bốn nhóm trạng thái **độc lập** và không được gộp: *Trạng thái đơn*, *Trạng thái ca PV*, *Trạng thái lời mời*, *Trạng thái xác nhận vị trí*; cộng thêm *Trạng thái SV theo đợt* là giá trị suy diễn (không lưu trực tiếp, hoặc lưu dạng cache được tính lại theo sự kiện).

---

## 5. Yêu cầu chức năng (05-functional-requirements)

> Ưu tiên MoSCoW: **M**ust / **S**hould / **C**ould. Mỗi FR liệt kê: Actor · Tiền điều kiện · Trigger · Luồng chính · Luồng thay thế (ALT) · Ngoại lệ (EX) · BR · Validation · Phản hồi · Ưu tiên · AC.

### 5.1 Hệ thống & Admin

#### FR-SYS-001 Đăng nhập & phân quyền
- **Actor**: SV, ĐV, Admin · **Tiền điều kiện**: tài khoản tồn tại, không bị khóa.
- **Luồng chính**: nhập email + mật khẩu → hệ thống xác thực → chuyển đến trang chủ theo vai trò.
- **EX**: sai thông tin → "Email hoặc mật khẩu không đúng"; tài khoản bị khóa → "Tài khoản đã bị khóa, liên hệ Nhà trường".
- **Validation**: mỗi API kiểm tra vai trò; ĐV chỉ truy cập dữ liệu của chính mình; SV chỉ truy cập đơn của chính mình.
- **Ưu tiên**: M · **AC**: AC-SYS-01..02

#### FR-ADM-001 Quản lý đợt OJT
- **Actor**: Admin · **Trigger**: tạo/sửa/xóa đợt.
- **Luồng chính**: nhập tên, bắt đầu tuyển, kết thúc tuyển → lưu → hiển thị danh sách đợt kèm trạng thái tính theo thời gian.
- **ALT**: sửa đợt → kiểm tra BR-PER-003.
- **EX**: tên trùng; bắt đầu ≥ kết thúc; xóa đợt đã có tin → chặn.
- **BR**: BR-PER-001, 003 · **Ưu tiên**: M · **AC**: AC-ADM-01

#### FR-ADM-002 Quản lý tài khoản
- **Actor**: Admin · **Luồng chính**: tạo SV (MSSV duy nhất, họ tên, email duy nhất, ngành) hoặc ĐV (tên, email duy nhất, người liên hệ, SĐT, địa chỉ) → hệ thống gửi thông tin đăng nhập ban đầu qua email *(P)*.
- **ALT**: khóa / mở khóa; đổi ngành SV chỉ khi SV *Chưa ứng tuyển* trong mọi đợt đang diễn ra *(P)*.
- **EX**: email/MSSV trùng → báo lỗi trường cụ thể.
- **Ưu tiên**: M · **AC**: AC-ADM-02

#### FR-ADM-003 Duyệt / từ chối tin tuyển
- **Actor**: Admin · **Tiền điều kiện**: tin *Chờ duyệt*.
- **Luồng chính**: xem danh sách chờ duyệt (lọc theo đợt/ĐV) → xem chi tiết → *Duyệt* → tin *Đang mở*, thông báo ĐV.
- **ALT**: *Từ chối* + lý do ≥ 10 ký tự → tin *Bị từ chối*, thông báo ĐV kèm lý do.
- **EX**: hạn nộp ≤ now → chặn duyệt (BR-POS-003).
- **BR**: BR-POS-001, 003, 004 · **Ưu tiên**: M · **AC**: AC-POS-03, AC-POS-04

#### FR-ADM-004 Danh sách SV chờ trường xử lý
- **Actor**: Admin · **Luồng chính**: chọn đợt → hệ thống liệt kê SV *Chờ trường xử lý* với: MSSV, họ tên, ngành, NV1/NV2 và lý do kết thúc của từng đơn, thời điểm vào danh sách.
- **ALT**: lọc theo ngành; xem thêm tab SV *Chưa ứng tuyển* (sau khi đợt kết thúc tuyển).
- **BR**: BR-APP-018, BR-PLC-008 · **Ưu tiên**: M · **AC**: AC-PLC-05

#### FR-ADM-005 Báo cáo tổng hợp
- **Actor**: Admin · **Luồng chính**: chọn đợt → hiển thị số lượng SV theo trạng thái (BR-APP-018), danh sách vị trí với số chỗ / số đã xác nhận / số đơn; xuất CSV *(P)*.
- **Ưu tiên**: S · **AC**: AC-ADM-03

### 5.2 Tin tuyển (FR-POS)

#### FR-POS-001 Tạo & lưu nháp tin
- **Actor**: ĐV · **Tiền điều kiện**: có đợt *Sắp diễn ra* hoặc *Đang diễn ra*.
- **Luồng chính**: chọn đợt → nhập thông tin (Mục 2.2-B) → *Lưu nháp* → tin *Nháp*.
- **Validation khi lưu nháp**: chỉ yêu cầu đợt + tiêu đề; các trường khác kiểm tra khi gửi duyệt.
- **ALT**: xóa tin *Nháp / Bị từ chối* (BR-POS-014).
- **Ưu tiên**: M · **AC**: AC-POS-01

#### FR-POS-002 Gửi duyệt tin
- **Actor**: ĐV · **Tiền điều kiện**: tin *Nháp* hoặc *Bị từ chối*.
- **Luồng chính**: *Gửi duyệt* → kiểm tra BR-POS-002, BR-PER-002 → tin *Chờ duyệt* → thông báo Admin.
- **EX**: thiếu trường / hạn không hợp lệ → liệt kê lỗi, giữ trạng thái.
- **Ưu tiên**: M · **AC**: AC-POS-02

#### FR-POS-003 Sửa tin
- **Actor**: ĐV · **Tiền điều kiện**: tin không *Đã hủy*.
- **Luồng chính**: mở form sửa; hệ thống khóa các trường không được phép theo BR-POS-006/007 → lưu → ghi lịch sử (người, thời điểm, giá trị cũ/mới).
- **ALT**: tin *Nháp / Bị từ chối / Chờ duyệt*: sửa tự do (*Chờ duyệt* khi sửa → về *Nháp* *(P)*).
- **EX**: bỏ ngành / rút ngắn hạn / giảm chỗ dưới số đã xác nhận khi có đơn → "Không thể [thao tác] vì vị trí đã có đơn ứng tuyển"; giảm chỗ = số đã xác nhận → tin *Đã đủ chỗ* và dây chuyền BR-INV-009 (hiển thị cảnh báo xác nhận trước khi lưu).
- **BR**: BR-POS-005, 006, 007, 012, 013 · **Ưu tiên**: M · **AC**: AC-POS-05, AC-POS-06

#### FR-POS-004 Tự động hết hạn tin
- **Actor**: Hệ thống · **Trigger**: job chạy mỗi phút *(P)* + kiểm tra tức thời (BR-GEN-002).
- **Luồng chính**: tin *Đang mở* có hạn ≤ now → *Hết hạn*; đồng thời hủy các NV2 *Chờ kích hoạt* trỏ tới tin (BR-APP-013).
- **Phản hồi**: tin biến mất khỏi kết quả tìm kiếm của SV; ĐV vẫn xử lý đơn.
- **Ưu tiên**: M · **AC**: AC-POS-07, AC-APP-09

#### FR-POS-005 Đóng sớm tin
- **Actor**: ĐV · **Tiền điều kiện**: tin *Đang mở*.
- **Luồng chính**: *Đóng nhận đơn* → xác nhận → tin *Đã đóng*; NV2 *Chờ kích hoạt* trỏ tới tin → *Đã hủy*.
- **BR**: BR-POS-009, BR-APP-013 · **Ưu tiên**: M · **AC**: AC-POS-08

#### FR-POS-006 Gia hạn / mở lại tin
- **Actor**: ĐV · **Tiền điều kiện**: tin *Đang mở / Hết hạn / Đã đóng* (hoặc *Đã đủ chỗ* kèm tăng chỗ).
- **Luồng chính**: nhập hạn mới → kiểm tra hạn mới > now, > hạn cũ (nếu tin đang mở), ≤ kết thúc đợt → cập nhật → tin *Đang mở*.
- **EX**: vi phạm → thông báo cụ thể; đợt đã kết thúc → "Đợt OJT đã kết thúc tuyển".
- **Lưu ý**: đơn đã kết thúc trước đó không được khôi phục.
- **BR**: BR-POS-010, BR-PER-002 · **Ưu tiên**: M · **AC**: AC-POS-09

#### FR-POS-007 Hủy tin
- **Actor**: ĐV · **Tiền điều kiện**: tin *Chờ duyệt / Đang mở / Hết hạn / Đã đóng*; không có xác nhận vị trí hiệu lực.
- **Luồng chính**: nhập lý do → hệ thống hiển thị số đơn/ca/lời mời sẽ bị ảnh hưởng → xác nhận → tin *Đã hủy* → dây chuyền BR-APP-012 → thông báo các SV.
- **EX**: có xác nhận hiệu lực → "Vị trí đang có sinh viên đã xác nhận. Hãy hủy từng xác nhận trước".
- **BR**: BR-POS-011, BR-APP-012, BR-APP-011 · **Ưu tiên**: M · **AC**: AC-POS-10, AC-APP-08

#### FR-POS-008 Tìm kiếm & lọc tin (SV)
- **Actor**: SV · **Luồng chính**: mặc định hiển thị tin *Đang mở* của đợt đang diễn ra, lọc sẵn theo ngành của SV, sắp xếp hạn nộp tăng dần.
- **Bộ lọc**: ngành (mặc định ngành SV; chọn ngành khác thì vẫn xem được nhưng nút nộp bị khóa), khoảng hạn nộp (từ–đến), "còn ≥ N ngày", từ khóa (tiêu đề, tên ĐV), ĐV, hình thức làm việc.
- **Phản hồi**: mỗi dòng: tiêu đề, ĐV, ngành, số chỗ, hạn nộp (đếm ngược khi < 72h).
- **ALT**: không có kết quả → "Không có vị trí phù hợp".
- **BR**: BR-POS-001, BR-APP-006 · **Ưu tiên**: M · **AC**: AC-POS-11

#### FR-POS-009 Xem chi tiết tin
- **Actor**: SV, ĐV, Admin · **Luồng chính**: hiển thị đầy đủ thông tin tin, trạng thái, hạn nộp. Với SV: nút *Chọn làm NV1/NV2* chỉ bật khi tin *Đang mở*, đúng ngành, SV chưa nộp trong đợt.
- **Ưu tiên**: M

#### FR-POS-010 Xử lý đủ chỗ
- **Actor**: Hệ thống · **Trigger**: số xác nhận hiệu lực = số chỗ (sau nhận lời mời, phân bổ, giảm chỗ).
- **Luồng chính**: tin → *Đã đủ chỗ*; thực hiện BR-INV-009 trong cùng giao dịch; sau commit, kích hoạt NV2 cho SV bị ảnh hưởng (BR-APP-011).
- **Ưu tiên**: M · **AC**: AC-INV-06

### 5.3 Hồ sơ & đơn (FR-APP)

#### FR-APP-001 Quản lý hồ sơ SV
- **Actor**: SV · **Luồng chính**: xem/sửa họ tên hiển thị, SĐT, giới thiệu, kỹ năng, liên kết (GitHub/portfolio), tải lên CV (PDF ≤ 5 MB, thay thế bản cũ). MSSV, email, ngành chỉ đọc.
- **EX**: file sai định dạng / quá dung lượng → "CV phải là file PDF ≤ 5 MB".
- **BR**: BR-APP-001, 002 · **Ưu tiên**: M · **AC**: AC-APP-01

#### FR-APP-002 Nộp đơn NV1 (+ NV2)
- **Actor**: SV · **Tiền điều kiện**: đợt đang diễn ra; SV chưa nộp trong đợt; hồ sơ đầy đủ.
- **Trigger**: SV chọn NV1 (bắt buộc) và NV2 (tùy chọn) → *Xem lại* → *Xác nhận nộp*.
- **Luồng chính**:
  1. Hệ thống hiển thị màn hình xem lại: hai tin, hồ sơ sẽ được chụp, cảnh báo "Sau khi nộp bạn không thể sửa hoặc rút đơn".
  2. SV xác nhận.
  3. Hệ thống kiểm tra BR-APP-004..007 tại thời điểm máy chủ nhận yêu cầu.
  4. Trong một giao dịch: tạo đơn NV1 *Đã nộp* + snapshot; tạo đơn NV2 *Chờ kích hoạt* + snapshot (nếu có).
  5. Thông báo ĐV NV1 có đơn mới; hiển thị cho SV "Nộp thành công" và chuyển tới trang theo dõi.
- **ALT**: không chọn NV2 → chỉ tạo NV1.
- **EX**: tin hết hạn giữa lúc xem lại và xác nhận → "Vị trí [X] đã ngừng nhận đơn", không tạo đơn nào; lỗi hệ thống → rollback, "Nộp đơn chưa thành công, vui lòng thử lại"; yêu cầu lặp (cùng idempotency key) → trả về kết quả lần đầu.
- **BR**: BR-APP-002..008, BR-PER-004 · **Ưu tiên**: M · **AC**: AC-APP-02..07

#### FR-APP-003 Theo dõi tiến độ đơn (SV)
- **Actor**: SV · **Luồng chính**: trang "Đơn của tôi" theo đợt: mỗi đơn hiển thị nguyện vọng (NV1/NV2), tin, ĐV, trạng thái hiện tại kèm nhãn dễ hiểu, dòng thời gian sự kiện (nộp, kích hoạt, đề xuất PV, xác nhận, kết quả, lời mời, phản hồi), lý do kết thúc (nếu có), và trạng thái SV theo đợt.
- **Phản hồi đặc biệt**: NV2 *Chờ kích hoạt* hiển thị "Đang chờ – chỉ được xem xét nếu NV1 không thành công và trước hạn [hạn tin NV2]".
- **BR**: BR-APP-018, BR-INT-012 · **Ưu tiên**: M · **AC**: AC-APP-10

#### FR-APP-004 Danh sách đơn theo vị trí (ĐV)
- **Actor**: ĐV · **Luồng chính**: chọn tin → danh sách đơn (không gồm NV2 *Chờ kích hoạt*) với: họ tên, MSSV, ngành, thời điểm hiển thị (nộp hoặc kích hoạt), trạng thái, kết quả PV; lọc theo trạng thái; sắp xếp theo thời điểm.
- **Phản hồi**: thanh tóm tắt vị trí: số chỗ / đã xác nhận / lời mời đang chờ / còn lại.
- **BR**: BR-APP-010 · **Ưu tiên**: M · **AC**: AC-APP-11

#### FR-APP-005 Xem chi tiết đơn & ghi chú nội bộ
- **Actor**: ĐV · **Luồng chính**: xem snapshot hồ sơ, tải CV; xem lịch sử ca PV, lời mời; thêm ghi chú nội bộ (văn bản, có người & thời điểm).
- **Không hiển thị** cho ĐV: đơn là NV1 hay NV2 *(P – xem Q-05)*.
- **BR**: BR-APP-003, 017 · **Ưu tiên**: M

#### FR-APP-006 Từ chối đơn
- **Actor**: ĐV · **Tiền điều kiện**: đơn *Đã nộp / Đang phỏng vấn / Đạt phỏng vấn*.
- **Luồng chính**: *Từ chối* → lý do gửi SV (tùy chọn) → xác nhận → đơn *Không được chọn*; ca chưa hoàn thành *Đã hủy*; kích hoạt NV2 (BR-APP-011).
- **EX**: đơn *Đã gửi lời mời* → phải thu hồi lời mời (FR-INV-006).
- **BR**: BR-APP-016, 011 · **Ưu tiên**: M · **AC**: AC-APP-12

#### FR-APP-007 Kích hoạt NV2
- **Actor**: Hệ thống · **Trigger**: đơn NV1 vào *Không được chọn* hoặc *Không thành công* (trừ PLACEMENT_CANCELLED).
- **Luồng chính**: kiểm tra điều kiện BR-APP-011 → NV2 *Đã nộp* (ghi `activated_at`) → thông báo SV ("NV2 của bạn đã được chuyển đến [ĐV]") và ĐV NV2 ("Có đơn mới").
- **ALT**: điều kiện không thỏa → NV2 *Đã hủy* với lý do tương ứng → SV *Chờ trường xử lý* → thông báo SV và đưa vào danh sách Admin.
- **ALT 2**: không có NV2 → SV *Chờ trường xử lý*.
- **Ưu tiên**: M · **AC**: AC-APP-08, AC-APP-13, AC-APP-14

#### FR-APP-008 Hủy NV2 tự động
- **Actor**: Hệ thống · **Trigger**: tin NV2 hết hạn / đóng sớm / đủ chỗ / bị hủy; hoặc NV1 được nhận.
- **Luồng chính**: NV2 *Chờ kích hoạt* → *Đã hủy* (lý do) → thông báo SV. Nếu NV1 đã kết thúc không thành công → SV *Chờ trường xử lý*.
- **BR**: BR-APP-013, 014 · **Ưu tiên**: M · **AC**: AC-APP-09

### 5.4 Phỏng vấn (FR-INT)

#### FR-INT-001 Đề xuất khung giờ phỏng vấn
- **Actor**: ĐV · **Tiền điều kiện**: đơn *Đã nộp*; chưa có ca chưa kết thúc; chưa có ca *Hoàn thành*.
- **Trigger**: ĐV chọn một hoặc nhiều đơn của cùng vị trí → *Đề xuất phỏng vấn*.
- **Luồng chính**:
  1. ĐV nhập: bắt đầu, kết thúc, hình thức, địa điểm/link, người phỏng vấn, ghi chú.
  2. Hệ thống kiểm tra BR-INT-003 và, **cho từng SV**, BR-INT-004.
  3. Hệ thống hiển thị kết quả kiểm tra: danh sách SV hợp lệ / bị xung đột; số SV đã có trong khung giờ này.
  4. ĐV xác nhận → tạo ca *Đề xuất* cho các SV hợp lệ; đơn → *Đang phỏng vấn*; thông báo SV.
- **ALT**: một số SV bị xung đột → chỉ tạo cho SV hợp lệ; SV bị xung đột hiển thị "Đã có lịch khác trong khung giờ này" để ĐV chọn khung khác.
- **EX**: bắt đầu < now + 48h → "Khung giờ phải bắt đầu sau ít nhất 48 giờ".
- **BR**: BR-INT-002..005, 013 · **Ưu tiên**: M · **AC**: AC-INT-01..04

#### FR-INT-002 SV xem & xác nhận lịch
- **Actor**: SV · **Luồng chính**: xem ca (thời gian, hình thức, địa điểm/link, người PV, ghi chú, hạn tự xác nhận = bắt đầu − 24h) → *Xác nhận* → kiểm tra lại BR-INT-004 → ca *Đã xác nhận* → thông báo ĐV.
- **EX**: now ≥ bắt đầu → không cho thao tác.
- **BR**: BR-INT-004, 006 · **Ưu tiên**: M · **AC**: AC-INT-05

#### FR-INT-003 SV đề nghị đổi ca
- **Actor**: SV · **Tiền điều kiện**: ca *Đề xuất*; now < bắt đầu − 24h; đơn chưa dùng lượt đề nghị đổi.
- **Luồng chính**: nhập lý do → gửi → ca *Yêu cầu đổi* → thông báo ĐV.
- **EX**: quá mốc → "Đã quá thời hạn đề nghị đổi lịch (24 giờ trước phỏng vấn)"; đã dùng lượt → "Bạn đã sử dụng lượt đề nghị đổi lịch cho đơn này".
- **BR**: BR-INT-007 · **Ưu tiên**: M · **AC**: AC-INT-06, AC-INT-07

#### FR-INT-004 ĐV xử lý đề nghị đổi
- **Actor**: ĐV · **Tiền điều kiện**: ca *Yêu cầu đổi*.
- **Luồng chính**: xem lý do → (a) *Đề xuất khung giờ mới* (theo FR-INT-001 cho 1 SV) → ca cũ *Đã hủy*; hoặc (b) *Giữ nguyên* + phản hồi → ca *Đã xác nhận*.
- **ALT**: ĐV không xử lý trước T−24h → FR-INT-005.
- **BR**: BR-INT-008 · **Ưu tiên**: M · **AC**: AC-INT-08

#### FR-INT-005 Tự động xác nhận lịch
- **Actor**: Hệ thống · **Trigger**: now ≥ bắt đầu − 24h với ca *Đề xuất / Yêu cầu đổi*.
- **Luồng chính**: ca → *Đã xác nhận* (ghi `auto_confirmed = true`) → thông báo SV ("Lịch đã được tự động xác nhận, vui lòng có mặt đúng giờ") và ĐV.
- **BR**: BR-INT-009 · **Ưu tiên**: M · **AC**: AC-INT-09

#### FR-INT-006 ĐV đổi / hủy ca
- **Actor**: ĐV · **Tiền điều kiện**: ca *Đề xuất / Yêu cầu đổi / Đã xác nhận*; now < bắt đầu.
- **Luồng chính**: nhập lý do + khung giờ mới → kiểm tra BR-INT-003/004 → ca cũ *Đã hủy*, ca mới *Đề xuất* → thông báo SV.
- **EX**: now ≥ bắt đầu → "Không thể đổi ca đã bắt đầu"; ĐV muốn dừng hẳn → dùng *Từ chối đơn* (FR-APP-006).
- **BR**: BR-INT-010 · **Ưu tiên**: M · **AC**: AC-INT-10

#### FR-INT-007 Ghi kết quả phỏng vấn
- **Actor**: ĐV · **Tiền điều kiện**: ca *Đã xác nhận*; now ≥ bắt đầu.
- **Luồng chính**: chọn *Đạt / Không đạt / Vắng mặt*, nhận xét (tùy chọn) → xác nhận "Kết quả không thể sửa" → ca *Hoàn thành*; đơn → *Đạt phỏng vấn* hoặc *Không được chọn* (→ FR-APP-007) → thông báo SV (chỉ kết quả).
- **ALT**: ghi hàng loạt cho các SV cùng khung giờ.
- **EX**: now < bắt đầu → "Chưa đến giờ phỏng vấn".
- **BR**: BR-INT-011, 012 · **Ưu tiên**: M · **AC**: AC-INT-11, AC-INT-12

#### FR-INT-008 Xem lịch phỏng vấn
- **Actor**: SV, ĐV · **Luồng chính**: SV xem các ca của mình; ĐV xem lịch theo ngày/tuần, nhóm theo khung giờ, số SV mỗi khung, trạng thái từng SV.
- **Ưu tiên**: S

### 5.5 Lời mời (FR-INV)

#### FR-INV-001 Gửi lời mời
- **Actor**: ĐV · **Tiền điều kiện**: BR-INV-001.
- **Luồng chính**: chọn một hoặc nhiều đơn → nhập hạn trả lời, nội dung (thời gian bắt đầu thực tập, ghi chú) → hệ thống kiểm tra BR-INV-002 và hiển thị cảnh báo BR-INV-003 → xác nhận → tạo lời mời *Đang chờ*; đơn → *Đã gửi lời mời* → thông báo SV.
- **EX**: hạn ngoài [now+24h, now+7d] hoặc sau kết thúc đợt → báo lỗi; vị trí *Đã đủ chỗ / Đã hủy* → chặn.
- **Ưu tiên**: M · **AC**: AC-INV-01, AC-INV-02

#### FR-INV-002 SV xem lời mời
- **Actor**: SV · **Luồng chính**: xem ĐV, vị trí, nội dung, hạn trả lời (đếm ngược), cảnh báo "Nhận lời mời là quyết định cuối cùng; nguyện vọng còn lại sẽ bị hủy" và "Vị trí có thể đủ người trước khi bạn phản hồi".
- **Ưu tiên**: M

#### FR-INV-003 SV nhận lời mời
- **Actor**: SV · **Tiền điều kiện**: lời mời *Đang chờ*.
- **Luồng chính**: *Nhận* → hộp xác nhận → hệ thống thực hiện giao dịch BR-INV-004 → hiển thị "Bạn đã xác nhận vị trí [X] tại [ĐV]" → thông báo ĐV.
- **ALT**: lần nhận này làm vị trí đủ chỗ → FR-POS-010.
- **EX**: hết chỗ → BR-INV-005; t ≥ hạn → "Lời mời đã hết hạn"; trạng thái đã đổi (bị thu hồi) → "Lời mời không còn hiệu lực"; SV đã có xác nhận khác (lỗi dữ liệu) → chặn.
- **Concurrency**: hai SV nhận chỗ cuối cùng cùng lúc → đúng 1 thành công; yêu cầu còn lại nhận EX hết chỗ.
- **BR**: BR-INV-004, 005, 012, BR-PLC-001, 002 · **Ưu tiên**: M · **AC**: AC-INV-03..05, AC-INV-07

#### FR-INV-004 SV từ chối lời mời
- **Actor**: SV · **Luồng chính**: *Từ chối* → lý do (tùy chọn) → xác nhận "Không thể hoàn tác" → lời mời *Đã từ chối*; đơn *Không thành công*; FR-APP-007 (nếu NV1) hoặc SV *Chờ trường xử lý* (nếu NV2).
- **BR**: BR-INV-006 · **Ưu tiên**: M · **AC**: AC-INV-08

#### FR-INV-005 Hết hạn lời mời
- **Actor**: Hệ thống · **Luồng chính**: lời mời *Đang chờ* có hạn ≤ now → *Hết hạn*; đơn *Không thành công*; FR-APP-007 hoặc *Chờ trường xử lý* → thông báo SV & ĐV.
- **BR**: BR-INV-007 · **Ưu tiên**: M · **AC**: AC-INV-09

#### FR-INV-006 ĐV thu hồi lời mời
- **Actor**: ĐV · **Tiền điều kiện**: lời mời *Đang chờ*.
- **Luồng chính**: nhập lý do → xác nhận → *Đã thu hồi*; đơn *Không thành công* → FR-APP-007 → thông báo SV.
- **EX**: SV đã nhận trước khi thu hồi được xử lý → "Sinh viên đã nhận lời mời" (dùng FR-PLC-002 nếu muốn hủy).
- **BR**: BR-INV-008 · **Ưu tiên**: M · **AC**: AC-INV-10

#### FR-INV-007 ĐV gia hạn lời mời
- **Actor**: ĐV · **Tiền điều kiện**: lời mời *Đang chờ*.
- **Luồng chính**: nhập hạn mới → kiểm tra BR-INV-010 → cập nhật → thông báo SV.
- **Ưu tiên**: S · **AC**: AC-INV-11

### 5.6 Xác nhận vị trí (FR-PLC)

#### FR-PLC-001 Theo dõi vị trí đã xác nhận (ĐV)
- **Actor**: ĐV · **Luồng chính**: danh sách xác nhận theo tin/đợt: SV, MSSV, ngành, nguồn (Lời mời / Trường phân bổ), thời điểm, trạng thái; tổng hợp số chỗ / đã xác nhận / còn lại.
- **Ưu tiên**: M · **AC**: AC-PLC-01

#### FR-PLC-002 ĐV hủy vị trí đã xác nhận
- **Actor**: ĐV · **Tiền điều kiện**: xác nhận *Hiệu lực*, nguồn *Lời mời*.
- **Luồng chính**: nhập lý do (bắt buộc) → xác nhận → xác nhận vị trí *Đã hủy*; đơn *Không thành công (PLACEMENT_CANCELLED)*; tính lại trạng thái tin (BR-POS-013); SV *Chờ trường xử lý* → thông báo SV và Admin.
- **EX**: nguồn *Trường phân bổ* → không có thao tác hủy.
- **BR**: BR-PLC-004, 005 · **Ưu tiên**: M · **AC**: AC-PLC-02, AC-PLC-03

#### FR-PLC-003 Trường phân bổ SV
- **Actor**: Admin · **Tiền điều kiện**: SV *Chờ trường xử lý* (hoặc *Chưa ứng tuyển* sau khi đợt kết thúc tuyển).
- **Luồng chính**: chọn SV → hệ thống gợi ý các vị trí hợp lệ theo BR-PLC-006 (cùng đợt, đúng ngành, còn chỗ) → Admin chọn vị trí, nhập ghi chú → xác nhận → giao dịch tạo xác nhận *Hiệu lực* (nguồn *Trường phân bổ*), kiểm tra BR-PLC-001/002 có khóa → nếu đủ chỗ → FR-POS-010 → thông báo SV & ĐV.
- **EX**: vị trí vừa hết chỗ do SV khác nhận đồng thời → "Vị trí đã hết chỗ, vui lòng chọn vị trí khác".
- **BR**: BR-PLC-006, 007, 008 · **Ưu tiên**: M · **AC**: AC-PLC-04, AC-PLC-06

### 5.7 Thông báo (FR-NTF)

#### FR-NTF-001 Thông báo trong hệ thống
- **Actor**: Hệ thống · **Luồng chính**: tạo thông báo cho các sự kiện ở Bảng 5.7.1; biểu tượng chuông hiển thị số chưa đọc; bấm vào điều hướng tới đối tượng.
- **Ưu tiên**: S

**Bảng 5.7.1 – Sự kiện thông báo**

| Sự kiện | Người nhận |
|---|---|
| Tin được duyệt / bị từ chối | ĐV |
| Tin chờ duyệt mới | Admin |
| Đơn mới (NV1 nộp, NV2 kích hoạt) | ĐV |
| NV2 kích hoạt / bị hủy | SV |
| Ca PV được đề xuất / đổi / tự xác nhận | SV (và ĐV khi tự xác nhận) |
| SV xác nhận / đề nghị đổi | ĐV |
| Kết quả PV | SV |
| Đơn bị từ chối | SV |
| Lời mời mới / gia hạn / thu hồi / hết hạn / vô hiệu | SV |
| SV nhận / từ chối lời mời | ĐV |
| Vị trí bị ĐV hủy | SV, Admin |
| Trường phân bổ | SV, ĐV |
| SV vào danh sách chờ trường xử lý | Admin |

#### FR-NTF-002 Nhắc lịch phỏng vấn
- **Actor**: Hệ thống · **Luồng chính**: theo BR-NTF-002, BR-NTF-004 gửi in-app + email.
- **Ưu tiên**: C · **AC**: AC-NTF-01

#### FR-NTF-003 Nhắc hạn trả lời lời mời
- **Actor**: Hệ thống · **Luồng chính**: theo BR-NTF-003, BR-NTF-004.
- **Ưu tiên**: C · **AC**: AC-NTF-02

---

## 6. Use case & luồng nghiệp vụ (06-use-cases-and-workflows)

### 6.1 Danh sách use case

| UC | Tên | Actor chính | FR |
|---|---|---|---|
| UC-01 | Quản lý đợt OJT | Admin | FR-ADM-001 |
| UC-02 | Quản lý tài khoản | Admin | FR-ADM-002 |
| UC-03 | Đăng tin tuyển (tạo → duyệt) | ĐV, Admin | FR-POS-001, 002, FR-ADM-003 |
| UC-04 | Quản lý vòng đời tin | ĐV | FR-POS-003, 005, 006, 007 |
| UC-05 | Tìm & nộp đơn NV1/NV2 | SV | FR-POS-008, 009, FR-APP-001, 002 |
| UC-06 | Theo dõi đơn | SV | FR-APP-003 |
| UC-07 | Duyệt đơn & từ chối | ĐV | FR-APP-004, 005, 006 |
| UC-08 | Lên lịch phỏng vấn | ĐV, SV | FR-INT-001..006 |
| UC-09 | Ghi kết quả phỏng vấn | ĐV | FR-INT-007 |
| UC-10 | Gửi & phản hồi lời mời | ĐV, SV | FR-INV-001..007 |
| UC-11 | Theo dõi & hủy xác nhận vị trí | ĐV | FR-PLC-001, 002 |
| UC-12 | Phân bổ SV chưa có vị trí | Admin | FR-ADM-004, FR-PLC-003 |
| UC-13 | Báo cáo | Admin | FR-ADM-005 |
| UC-14 | Xử lý tự động theo thời gian | Hệ thống | FR-POS-004, FR-INT-005, FR-INV-005, FR-APP-007, 008, FR-NTF-002, 003 |

### 6.2 Đặc tả use case trọng yếu

#### UC-05 Tìm & nộp đơn NV1/NV2
- **Tiền điều kiện**: SV đăng nhập; đợt đang diễn ra; SV chưa nộp trong đợt.
- **Luồng chính**
  1. SV mở "Tìm vị trí"; hệ thống hiển thị tin *Đang mở* lọc theo ngành SV.
  2. SV lọc theo hạn nộp, xem chi tiết, chọn một tin làm **NV1**.
  3. SV (tùy chọn) chọn tin khác làm **NV2**.
  4. SV bấm *Nộp*; hệ thống kiểm tra hồ sơ đầy đủ, hiển thị màn hình xem lại và cảnh báo không sửa/rút.
  5. SV xác nhận; hệ thống tạo đơn NV1 (*Đã nộp*) và NV2 (*Chờ kích hoạt*) kèm snapshot.
  6. Hệ thống thông báo ĐV NV1; SV được chuyển tới "Đơn của tôi".
- **Luồng thay thế**: 3a – SV bỏ qua NV2 → chỉ nộp NV1. 4a – hồ sơ thiếu → chuyển tới trang hồ sơ, giữ lựa chọn NV1/NV2.
- **Luồng ngoại lệ**: 5a – một tin hết hạn/đóng/đủ chỗ trong lúc xem lại → không tạo đơn, báo tin cụ thể, cho chọn lại. 5b – SV đã nộp ở tab khác → "Bạn đã nộp nguyện vọng cho đợt này". 5c – lỗi máy chủ → rollback.

#### UC-08 Lên lịch phỏng vấn
- **Tiền điều kiện**: đơn *Đã nộp*.
- **Luồng chính**
  1. ĐV chọn các đơn, nhập khung giờ ≥ 48h tới.
  2. Hệ thống kiểm tra xung đột theo từng SV, hiển thị kết quả.
  3. ĐV xác nhận; ca *Đề xuất* được tạo; SV nhận thông báo.
  4. SV xác nhận → ca *Đã xác nhận*.
  5. Đến giờ, SV có mặt; ĐV ghi kết quả (UC-09).
- **Luồng thay thế**: 4a – SV đề nghị đổi (lý do) → ĐV đề xuất ca mới (quay lại 2) hoặc giữ nguyên → *Đã xác nhận*. 4b – SV im lặng → T−24h tự xác nhận. 4c – ĐV cần đổi ca → hủy + đề xuất lại (quay lại 2).
- **Luồng ngoại lệ**: 2a – SV bị xung đột → không tạo ca cho SV đó. 4d – SV đề nghị đổi sau T−24h → bị chặn. 5a – SV không đến → kết quả *Vắng mặt* → đơn *Không được chọn* → kích hoạt NV2.

#### UC-10 Gửi & phản hồi lời mời
- **Tiền điều kiện**: đơn *Đã nộp* hoặc *Đạt phỏng vấn*; vị trí còn chỗ.
- **Luồng chính**
  1. ĐV gửi lời mời với hạn 24h–7 ngày.
  2. SV xem lời mời và bấm *Nhận* trước hạn.
  3. Hệ thống khóa vị trí, kiểm tra còn chỗ, tạo xác nhận vị trí, đơn *Đã nhận vị trí*, hủy NV2.
  4. Nếu đủ chỗ: tin *Đã đủ chỗ*, vô hiệu lời mời/đơn khác, kích hoạt NV2 của các SV bị ảnh hưởng.
  5. Thông báo các bên.
- **Luồng thay thế**: 2a – SV từ chối → đơn *Không thành công* → NV2 kích hoạt / chờ trường. 2b – ĐV gia hạn trước khi SV phản hồi. 2c – ĐV thu hồi → như 2a.
- **Luồng ngoại lệ**: 2d – quá hạn → *Hết hạn* → như 2a. 3a – hết chỗ do SV khác nhận trước → *Không còn hiệu lực* → như 2a.

#### UC-12 Phân bổ SV chưa có vị trí
- **Tiền điều kiện**: SV *Chờ trường xử lý*.
- **Luồng chính**: Admin mở danh sách → chọn SV → hệ thống gợi ý vị trí hợp lệ → Admin chọn → hệ thống tạo xác nhận (nguồn *Trường phân bổ*) → thông báo SV & ĐV.
- **Luồng thay thế**: không có vị trí hợp lệ → hệ thống báo "Không còn vị trí phù hợp ngành [X] trong đợt"; Admin xử lý ngoài hệ thống (xem Q-03).
- **Luồng ngoại lệ**: vị trí hết chỗ đồng thời → báo lỗi, chọn lại.

### 6.3 Luồng tuần tự: nhận lời mời đồng thời

```mermaid
sequenceDiagram
    participant A as SV A
    participant B as SV B
    participant S as Hệ thống
    participant DB as CSDL (khóa vị trí)
    Note over DB: Vị trí P: số chỗ 3, đã xác nhận 2
    A->>S: Nhận lời mời P
    B->>S: Nhận lời mời P
    S->>DB: BEGIN; SELECT P FOR UPDATE (A)
    S->>DB: đếm xác nhận = 2 < 3 → tạo xác nhận A; P = FILLED; vô hiệu LM của B; COMMIT
    S-->>A: Thành công
    S->>DB: BEGIN; SELECT P FOR UPDATE (B)
    S->>DB: LM của B không còn PENDING → ROLLBACK
    S-->>B: "Vị trí đã đủ người" → kích hoạt NV2 của B
```

---

## 7. Tiêu chí chấp nhận (07-acceptance-criteria)

### 7.1 Bảng kịch bản

| AC | Loại | Kịch bản | Kết quả mong đợi |
|---|---|---|---|
| AC-SYS-01 | + | Đăng nhập đúng vai trò ĐV | Vào trang ĐV, không truy cập được API Admin |
| AC-SYS-02 | − | ĐV A gọi API xem đơn của tin ĐV B | 403 |
| AC-ADM-01 | − | Tạo đợt có bắt đầu ≥ kết thúc | Báo lỗi, không lưu |
| AC-ADM-02 | − | Tạo SV trùng MSSV | Báo lỗi trường MSSV |
| AC-ADM-03 | + | Báo cáo đợt | Tổng 4 nhóm trạng thái SV = tổng SV |
| AC-POS-01 | + | Lưu nháp chỉ có tiêu đề | Lưu thành công, trạng thái Nháp |
| AC-POS-02 | − | Gửi duyệt tin hạn nộp sau kết thúc đợt | Chặn |
| AC-POS-03 | + | Admin duyệt tin hợp lệ | Tin Đang mở, SV đúng ngành tìm thấy |
| AC-POS-04 | + | Admin từ chối kèm lý do | Tin Bị từ chối, ĐV thấy lý do, sửa và gửi lại được |
| AC-POS-05 | − | Tin có đơn, ĐV bỏ một ngành | Chặn |
| AC-POS-06 | + | Tin có đơn, ĐV tăng chỗ 3→5 | Lưu ngay, không cần duyệt lại |
| AC-POS-07 | Biên | Nộp đơn lúc t = hạn nộp | Bị từ chối (yêu cầu t < hạn) |
| AC-POS-08 | + | ĐV đóng sớm | SV không thấy tin; ĐV vẫn xử lý đơn cũ |
| AC-POS-09 | + | Gia hạn tin Hết hạn | Tin Đang mở; đơn đã kết thúc không thay đổi |
| AC-POS-10 | − | Hủy tin có xác nhận hiệu lực | Chặn |
| AC-POS-11 | + | SV ngành KTPM lọc mặc định | Chỉ thấy tin có ngành KTPM, sắp theo hạn tăng dần |
| AC-APP-01 | − | Tải CV .docx | Báo lỗi định dạng |
| AC-APP-02 | + | Nộp NV1 + NV2 hợp lệ | NV1 Đã nộp, NV2 Chờ kích hoạt, cả hai có snapshot |
| AC-APP-03 | − | Nộp lần hai trong cùng đợt | Chặn |
| AC-APP-04 | − | Chọn tin khác ngành làm NV2 | Chặn toàn bộ lần nộp |
| AC-APP-05 | − | NV1 = NV2 cùng một tin | Chặn |
| AC-APP-06 | + | NV1 và NV2 khác tin cùng ĐV | Thành công |
| AC-APP-07 | + | Sửa hồ sơ sau khi nộp | Đơn vẫn hiển thị snapshot cũ |
| AC-APP-08 | + | Tin NV1 bị hủy, tin NV2 còn mở | NV1 Không thành công, NV2 Đã nộp |
| AC-APP-09 | + | Tin NV2 hết hạn khi NV2 đang chờ | NV2 Đã hủy; SV vẫn Đang ứng tuyển (NV1 còn xử lý) |
| AC-APP-10 | + | SV xem đơn | Thấy dòng thời gian và trạng thái từng đơn riêng |
| AC-APP-11 | + | ĐV NV2 xem danh sách khi NV2 đang chờ | Không thấy đơn đó, không thấy số lượng |
| AC-APP-12 | + | ĐV từ chối NV1 khi tin NV2 còn mở | NV1 Không được chọn, NV2 kích hoạt |
| AC-APP-13 | + | NV1 thất bại, không có NV2 | SV Chờ trường xử lý |
| AC-APP-14 | + | NV1 thất bại, tin NV2 đã đủ chỗ | NV2 Đã hủy, SV Chờ trường xử lý |
| AC-INT-01 | − | Đề xuất ca bắt đầu sau 47h | Chặn |
| AC-INT-02 | Biên | Đề xuất ca bắt đầu sau đúng 48h | Thành công |
| AC-INT-03 | − | SV có ca 9:00–11:00, đề xuất 10:00–12:00 | Chặn cho SV đó |
| AC-INT-04 | Biên | SV có ca 9:00–10:00, đề xuất 10:00–11:00 | Thành công (chạm mép) |
| AC-INT-05 | + | SV xác nhận ca | Đã xác nhận |
| AC-INT-06 | − | SV đề nghị đổi lúc T−23h | Chặn |
| AC-INT-07 | − | SV đề nghị đổi lần 2 trong cùng đơn | Chặn |
| AC-INT-08 | + | ĐV đề xuất ca mới cho yêu cầu đổi | Ca cũ Đã hủy, ca mới Đề xuất |
| AC-INT-09 | + | SV im lặng đến T−24h | Ca tự Đã xác nhận |
| AC-INT-10 | − | ĐV đổi ca sau giờ bắt đầu | Chặn |
| AC-INT-11 | + | Kết quả Vắng mặt cho NV1 | Đơn Không được chọn, NV2 kích hoạt |
| AC-INT-12 | + | SV xem kết quả | Thấy kết quả, không thấy nhận xét |
| AC-INV-01 | − | Hạn LM = now + 23h | Chặn |
| AC-INV-02 | + | 2 chỗ còn lại, gửi 4 lời mời | Thành công kèm cảnh báo |
| AC-INV-03 | + | SV nhận khi còn chỗ | Xác nhận tạo, NV2 Đã hủy |
| AC-INV-04 | Biên | SV nhận lúc t = hạn | Bị từ chối, lời mời Hết hạn |
| AC-INV-05 | − | SV nhận khi vị trí đã đủ chỗ | Không còn hiệu lực, kích hoạt NV2 |
| AC-INV-06 | + | Chỗ cuối cùng được nhận | Tin Đã đủ chỗ; đơn/lời mời khác của tin kết thúc |
| AC-INV-07 | Đồng thời | 2 SV nhận chỗ cuối cùng cùng lúc | Đúng 1 thành công; số xác nhận = số chỗ |
| AC-INV-08 | + | SV từ chối NV1 | NV2 kích hoạt |
| AC-INV-09 | + | Lời mời NV2 hết hạn | SV Chờ trường xử lý |
| AC-INV-10 | + | ĐV thu hồi lời mời | Đơn Không thành công, NV2 kích hoạt |
| AC-INV-11 | − | Gia hạn LM vượt now + 7 ngày | Chặn |
| AC-PLC-01 | + | ĐV xem danh sách xác nhận | Thấy nguồn và tổng số chỗ còn lại |
| AC-PLC-02 | + | ĐV hủy xác nhận nguồn Lời mời | SV Chờ trường xử lý; tin giải phóng 1 chỗ |
| AC-PLC-03 | − | ĐV hủy xác nhận nguồn Trường phân bổ | Không có thao tác |
| AC-PLC-04 | + | Admin phân bổ SV vào vị trí còn chỗ | Xác nhận hiệu lực, thông báo SV & ĐV |
| AC-PLC-05 | + | SV có mọi đơn thất bại | Xuất hiện trong danh sách Admin |
| AC-PLC-06 | − | Admin phân bổ SV đã có vị trí | Chặn |
| AC-NTF-01 | + | Ca Đã xác nhận lúc 9:00 ngày D | Nhắc lúc 9:00 D−1 và 7:00 D (in-app + email) |
| AC-NTF-02 | + | LM hạn 17:00 ngày D | Nhắc 17:00 D−1 |

### 7.2 Kịch bản Gherkin trọng yếu

```gherkin
Feature: Nộp đơn theo nguyện vọng

  Scenario: Nộp NV1 và NV2 hợp lệ
    Given đợt "Fall 2026" đang diễn ra
    And sinh viên "SE001" ngành "KTPM" chưa nộp đơn trong đợt
    And tin "P1" và "P2" đang mở, áp dụng ngành "KTPM", hạn nộp sau thời điểm hiện tại
    When sinh viên nộp "P1" làm NV1 và "P2" làm NV2
    Then đơn NV1 cho "P1" có trạng thái "Đã nộp"
    And đơn NV2 cho "P2" có trạng thái "Chờ kích hoạt"
    And đơn vị của "P2" không thấy đơn NV2

  Scenario: Nộp đúng mốc hạn
    Given tin "P1" có hạn nộp "2026-12-10 17:00:00"
    When máy chủ ghi nhận yêu cầu nộp lúc "2026-12-10 17:00:00"
    Then hệ thống từ chối với thông báo "Vị trí đã ngừng nhận đơn"
    And không có đơn nào được tạo

  Scenario: Một tin không hợp lệ thì không tạo đơn nào
    Given tin "P2" không áp dụng ngành "KTPM"
    When sinh viên ngành "KTPM" nộp "P1" làm NV1 và "P2" làm NV2
    Then hệ thống từ chối lần nộp
    And sinh viên không có đơn nào trong đợt

Feature: Kích hoạt nguyện vọng 2

  Scenario: NV1 bị từ chối, NV2 còn hiệu lực
    Given sinh viên có NV1 "Đã nộp" cho "P1" và NV2 "Chờ kích hoạt" cho "P2"
    And "P2" đang mở và còn chỗ
    When đơn vị "P1" từ chối đơn NV1
    Then đơn NV1 có trạng thái "Không được chọn"
    And đơn NV2 có trạng thái "Đã nộp"
    And đơn vị "P2" nhận thông báo có đơn mới

  Scenario: NV2 hết hạn trước khi được kích hoạt
    Given NV2 của sinh viên "Chờ kích hoạt" cho "P2"
    When thời điểm hiện tại đạt hạn nộp của "P2"
    Then đơn NV2 có trạng thái "Đã hủy" với lý do "Quá hạn nộp"
    When sau đó NV1 kết thúc "Không thành công"
    Then sinh viên có trạng thái "Chờ trường xử lý"

Feature: Lịch phỏng vấn

  Scenario: Chặn xung đột lịch của sinh viên
    Given sinh viên có ca "Đã xác nhận" từ "09:00" đến "11:00" ngày "2026-12-15"
    When đơn vị đề xuất khung "10:00"–"12:00" ngày "2026-12-15" cho sinh viên đó
    Then hệ thống từ chối tạo ca cho sinh viên đó
    And hiển thị "Sinh viên đã có lịch phỏng vấn khác trong khung giờ này"

  Scenario: Nhiều sinh viên chung khung giờ
    Given 5 sinh viên không có lịch trong khung "14:00"–"17:00"
    When đơn vị đề xuất khung "14:00"–"17:00" cho cả 5 sinh viên
    Then 5 ca "Đề xuất" được tạo

  Scenario: Tự động xác nhận
    Given ca bắt đầu lúc "2026-12-15 09:00" ở trạng thái "Đề xuất"
    When thời điểm hiện tại là "2026-12-14 09:00"
    Then ca có trạng thái "Đã xác nhận"

Feature: Nhận lời mời

  Scenario: Hai sinh viên tranh chỗ cuối cùng
    Given vị trí "P1" có 3 chỗ và 2 xác nhận hiệu lực
    And sinh viên A và B mỗi người có lời mời "Đang chờ" cho "P1"
    When A và B cùng gửi yêu cầu nhận
    Then đúng một sinh viên có xác nhận vị trí
    And "P1" có trạng thái "Đã đủ chỗ"
    And lời mời của sinh viên còn lại có trạng thái "Không còn hiệu lực"
    And NV2 của sinh viên còn lại được xử lý theo quy tắc kích hoạt

  Scenario: Nhận lời mời hủy NV2
    Given sinh viên có lời mời NV1 "Đang chờ" và NV2 "Chờ kích hoạt"
    When sinh viên nhận lời mời trước hạn và vị trí còn chỗ
    Then đơn NV1 có trạng thái "Đã nhận vị trí"
    And đơn NV2 có trạng thái "Đã hủy" với lý do "NV1 đã được nhận"

  Scenario: Đơn vị hủy vị trí đã nhận
    Given sinh viên có xác nhận vị trí "Hiệu lực" nguồn "Lời mời" tại "P1"
    When đơn vị "P1" hủy xác nhận với lý do "Thay đổi nhu cầu"
    Then xác nhận có trạng thái "Đã hủy"
    And sinh viên có trạng thái "Chờ trường xử lý"
    And "P1" được giải phóng 1 chỗ

Feature: Trường phân bổ

  Scenario: Phân bổ thành công
    Given sinh viên "SE009" ở trạng thái "Chờ trường xử lý" ngành "KTPM"
    And vị trí "P7" cùng đợt, áp dụng ngành "KTPM", còn 1 chỗ
    When Admin phân bổ "SE009" vào "P7"
    Then có xác nhận vị trí "Hiệu lực" nguồn "Trường phân bổ"
    And "P7" có trạng thái "Đã đủ chỗ"
```

---

## 8. Câu hỏi mở, giả định & rủi ro (08-open-questions-and-assumptions)

### 8.1 Giả định – ĐÃ DUYỆT (D-35)

| Mã | Giả định | Liên quan |
|---|---|---|
| A-01 | Múi giờ UTC+7, thời gian máy chủ là chuẩn. | BR-GEN-001 |
| A-02 | NV2 là **tùy chọn**; SV có thể chỉ nộp NV1. | BR-APP-004 |
| A-03 | Tin NV2 bị **đóng sớm / đủ chỗ** khi NV2 đang chờ được xử lý như **quá hạn** → NV2 bị hủy. | BR-APP-013 |
| A-04 | Hồ sơ đầy đủ gồm họ tên, MSSV, ngành, email, SĐT, CV PDF ≤ 5 MB. | BR-APP-002 |
| A-05 | Khi có đơn: được **thêm** ngành, **giảm** chỗ nhưng không dưới số đã xác nhận. | BR-POS-006 |
| A-06 | Không cho hủy tin khi còn xác nhận vị trí hiệu lực. | BR-POS-011 |
| A-07 | Khung giờ PV nằm trong một ngày. | BR-INT-003 |
| A-08 | SV được đề nghị đổi lịch **tối đa 1 lần / đơn**. | BR-INT-007 |
| A-09 | Ca *Yêu cầu đổi* mà ĐV chưa xử lý đến T−24h → tự xác nhận **theo khung giờ cũ**. | BR-INT-009 |
| A-10 | Kết quả PV không sửa được sau khi lưu. | BR-INT-011 |
| A-11 | Gia hạn LM: hạn mới ≤ now + 7 ngày và ≤ kết thúc đợt. | BR-INV-010 |
| A-12 | ĐV **không** được hủy xác nhận do Trường phân bổ. | BR-PLC-005 |
| A-13 | Phân bổ yêu cầu đúng ngành. | BR-PLC-006 |
| A-14 | Admin được phân bổ SV *Chưa ứng tuyển* sau khi đợt kết thúc tuyển. | BR-PLC-008 |
| A-15 | ĐV không thấy đơn là NV1 hay NV2. | FR-APP-005 |
| A-16 | Thông báo in-app cho mọi sự kiện là *Should*; email chỉ dùng cho nhắc nhở (*Could*). | FR-NTF |
| A-17 | Tài khoản do Admin tạo, gửi thông tin đăng nhập qua email. | FR-ADM-002 |

### 8.2 Câu hỏi mở – ĐÃ CHỐT theo phương án mặc định (D-35)

| Mã | Câu hỏi | Ảnh hưởng | Quyết định áp dụng |
|---|---|---|---|
| Q-01 | Admin có được **hủy/đổi** một phân bổ đã thực hiện (ví dụ phân bổ nhầm) không? | FR-PLC-003 | Cho Admin hủy phân bổ do chính Trường tạo, bắt buộc lý do. |
| Q-02 | Khi Admin **khóa tài khoản ĐV**, tin/đơn/xác nhận đang xử lý của ĐV đó ra sao? | FR-ADM-002 | Khóa chỉ chặn đăng nhập; dữ liệu giữ nguyên, Admin xử lý thủ công. |
| Q-03 | Nếu không còn vị trí phù hợp ngành để phân bổ, Trường xử lý thế nào (cho phép khác ngành? ngoài hệ thống)? | UC-12 | Cho Admin ghi nhận "Xử lý ngoài hệ thống" kèm ghi chú. |
| Q-04 | ĐV có thể không bao giờ ghi kết quả PV hoặc không xử lý đơn. Có cần hạn xử lý đơn để SV không bị "treo" và lỡ NV2 không? | BR-APP-011 | Chưa tự động; Admin xem báo cáo đơn tồn đọng. |
| Q-05 | ĐV có nên biết đơn là NV1 hay NV2 không? | FR-APP-005 | Ẩn (A-15). |
| Q-06 | Có cần cho SV tự đăng ký tài khoản không? | FR-ADM-002 | Không (Admin tạo). |

### 8.3 Rủi ro

| Mã | Rủi ro | Tác động | Giảm thiểu |
|---|---|---|---|
| R-01 | **NV2 thường bị hủy trước khi dùng được**: NV2 chỉ có ích nếu NV1 thất bại *trước* hạn nộp tin NV2 (D-08). Với quy trình PV + lời mời kéo dài, nhiều NV2 sẽ hết hạn → tăng tải cho Trường. | Cao | Gợi ý SV chọn NV2 có hạn nộp muộn (hiển thị cảnh báo khi hạn NV2 sớm hơn hạn NV1); Admin theo dõi trong báo cáo. |
| R-02 | Nhận lời mời đồng thời gây vượt chỗ. | Cao | Khóa hàng (row lock) trên vị trí + ràng buộc duy nhất xác nhận/SV/đợt (BR-PLC-001/002). |
| R-03 | Job thời gian chạy trễ. | TB | BR-GEN-002: kiểm tra tức thời ở mọi thao tác. |
| R-04 | Tự xác nhận lịch khiến SV không biết mình có lịch → Vắng mặt. | TB | Thông báo khi tự xác nhận + nhắc 24h/2h (Could → khuyến nghị nâng lên Should). |
| R-05 | Dây chuyền "đủ chỗ" kết thúc hàng loạt đơn; nếu ĐV tăng chỗ sau đó thì các đơn này không quay lại. | TB | Hiển thị cảnh báo trước khi ĐV giảm chỗ / trước khi gửi lời mời vượt chỗ. |
| R-06 | Thêm actor Admin làm tăng phạm vi so với đề bài gốc. | Thấp | Đã được người dùng xác nhận (D-06). |

---

## 9. Ma trận truy vết (09-requirement-traceability)

| Tính năng gốc | Quyết định | Business Rule | Functional Requirement | Acceptance Criteria |
|---|---|---|---|---|
| F-SV-1 Lọc theo ngành & hạn, đọc yêu cầu | D-05, D-16 | BR-POS-001, BR-APP-006 | FR-POS-008, FR-POS-009 | AC-POS-11 |
| F-SV-1 Chọn hồ sơ để nộp | D-03, D-07, D-14, D-15, D-32 | BR-APP-001..009, BR-PER-004 | FR-APP-001, FR-APP-002 | AC-APP-01..07, AC-POS-07 |
| F-SV-1 Theo dõi tiến độ từng đơn | D-08, D-24 | BR-APP-018, BR-INT-012 | FR-APP-003 | AC-APP-10, AC-INT-12 |
| F-SV-2 Xem & xác nhận lịch | D-22 | BR-INT-006, BR-INT-009 | FR-INT-002, FR-INT-005 | AC-INT-05, AC-INT-09 |
| F-SV-2 Đề nghị đổi ca | D-21 | BR-INT-007, BR-INT-008 | FR-INT-003, FR-INT-004 | AC-INT-06..08 |
| F-SV-3 Xem lời mời & hạn | D-31 | BR-INV-002, BR-INV-012 | FR-INV-002 | AC-INV-04 |
| F-SV-3 Nhận / từ chối; trạng thái phản ánh | D-02, D-26, D-27, D-29 | BR-INV-004..007, BR-INV-011, BR-APP-011, BR-APP-014 | FR-INV-003, FR-INV-004, FR-INV-005, FR-APP-007 | AC-INV-03..09, AC-APP-12..14 |
| F-DV-1 Đăng vị trí, yêu cầu, hạn | D-06, D-10..D-13 | BR-POS-001..007, BR-POS-014, BR-PER-002 | FR-POS-001..003, FR-ADM-003 | AC-POS-01..06 |
| F-DV-1 Dừng nhận đơn khi hết hạn | D-11, D-16 | BR-POS-008..011, BR-GEN-002, BR-APP-005 | FR-POS-004..007 | AC-POS-07..10 |
| F-DV-2 Xem hồ sơ theo vị trí, chọn ứng viên | D-17..D-19 | BR-APP-003, BR-APP-010, BR-APP-016, BR-APP-017 | FR-APP-004..006 | AC-APP-11, AC-APP-12 |
| F-DV-2 Đề xuất lịch, kiểm tra xung đột | D-20, D-22, D-23, D-25 | BR-INT-002..005, BR-INT-010 | FR-INT-001, FR-INT-006, FR-INT-008 | AC-INT-01..04, AC-INT-10 |
| F-DV-3 Ghi kết quả PV | D-24 | BR-INT-011..013 | FR-INT-007 | AC-INT-11, AC-INT-12 |
| F-DV-3 Gửi lời mời có hạn | D-27, D-28, D-31 | BR-INV-001..003, BR-INV-008, BR-INV-010 | FR-INV-001, FR-INV-006, FR-INV-007 | AC-INV-01, AC-INV-02, AC-INV-10, AC-INV-11 |
| F-DV-3 Theo dõi vị trí đã xác nhận | D-28, D-30 | BR-PLC-001..005, BR-POS-012, BR-POS-013, BR-INV-009 | FR-PLC-001, FR-PLC-002, FR-POS-010 | AC-PLC-01..03, AC-INV-06, AC-INV-07 |
| Must: Ghi nhận trạng thái xác nhận vị trí | D-02 | BR-PLC-001, BR-PLC-002 | FR-INV-003, FR-PLC-001 | AC-INV-07 |
| F-AD-1 Đợt & tài khoản | D-01, D-06 | BR-PER-001..003 | FR-SYS-001, FR-ADM-001, FR-ADM-002 | AC-SYS-01..02, AC-ADM-01..02 |
| F-AD-2 Duyệt tin | D-06, D-12, D-13 | BR-POS-001, BR-POS-003, BR-POS-004 | FR-ADM-003 | AC-POS-03, AC-POS-04 |
| F-AD-3 Phân bổ | D-08, D-09 | BR-PLC-006..008, BR-APP-018 | FR-ADM-004, FR-PLC-003 | AC-PLC-04..06 |
| F-AD-4 Báo cáo | D-06 | BR-APP-018 | FR-ADM-005 | AC-ADM-03 |
| F-NH-1 Nhắc nhở (Nice to have) | D-33 | BR-NTF-001..004 | FR-NTF-001..003 | AC-NTF-01, AC-NTF-02 |

---

### Kiểm tra nhất quán (Requirement Validation)

| Hạng mục | Kết quả |
|---|---|
| Mọi tính năng gốc được phân tích | ✔ (Mục 9) |
| Tách trạng thái đơn / ca / lời mời / xác nhận | ✔ (Mục 4.7) |
| Hạn được định nghĩa thống nhất (`t < hạn`, giờ máy chủ) | ✔ BR-GEN-001, D-16, BR-INV-012 |
| Xung đột lịch được định nghĩa (theo SV, công thức chồng giờ) | ✔ BR-INT-004 |
| Thao tác đồng thời | ✔ BR-INV-004, BR-PLC-001/002, Mục 6.3 |
| Mâu thuẫn đã giải quyết | "Rút NV1 → kích hoạt NV2" bị loại vì D-15 (không rút đơn). "Từ chối LM NV1 không kích hoạt NV2" (câu trả lời đầu) được thay bằng D-26. |
| Còn mở | Không – Q-01..Q-06 đã chốt theo phương án mặc định (D-35) |
| Phê duyệt | ✔ v1.1 Approved – 30/11/2026 |
