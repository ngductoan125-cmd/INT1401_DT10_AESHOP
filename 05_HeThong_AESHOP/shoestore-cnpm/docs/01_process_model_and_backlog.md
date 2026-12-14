# Chương 1: Mô hình tiến trình, Quản lý rủi ro & Product Backlog (Câu 1 & Câu 2)

> **Dự án:** Website bán giày trực tuyến (**AESHOP**)  
> **Quy mô nhóm:** 4 thành viên (TV1 – TV4)  
> **Phạm vi:** Khách hàng xem/tìm/lọc giày, chọn size/màu, lưu sản phẩm yêu thích (wishlist), đọc/viết đánh giá từ khách đã mua, giỏ hàng, áp dụng mã giảm giá, đặt hàng với COD/chuyển khoản QR/thẻ/ví điện tử, xác thực OTP qua email; Quản trị quản lý sản phẩm, tồn kho theo size/màu, đơn hàng, khách hàng, mã giảm giá và thống kê doanh thu.

---

## 1. Bối cảnh & Mục tiêu sản phẩm

### 1.1. Hiện trạng
Cửa hàng giày hiện bán hàng thủ công qua Facebook/Zalo:
- Chốt đơn bằng tin nhắn thủ công, dễ **nhầm size hoặc nhầm màu**.
- Không đồng bộ tồn kho theo biến thể (size/màu), dẫn đến **hết hàng vẫn nhận đơn**.
- Khó tổng hợp doanh thu, theo dõi trạng thái đơn hàng và lịch sử mua của khách.

### 1.2. Mục tiêu
Xây dựng hệ thống web **AESHOP** chạy được và triển khai trực tuyến với kiến trúc phân tầng MVC (Node.js + Express, EJS, SQLite):
- **Khách hàng (Customer):** Đăng ký/đăng nhập có OTP email, xem/tìm/lọc giày theo hãng/giá/size, xem chi tiết tồn kho theo size & màu, lưu wishlist, đánh giá sản phẩm đã mua, thêm vào giỏ hàng, dùng mã giảm giá, đặt hàng COD/chuyển khoản QR/thẻ/ví, xem lịch sử đơn và hủy đơn chưa giao.
- **Quản trị (Admin):** Thêm/sửa/ẩn sản phẩm và tồn kho theo biến thể (`ProductVariant`), xem và cập nhật trạng thái đơn/thanh toán, quản lý khách hàng và mã giảm giá, xem thống kê doanh thu.

---

## 2. So sánh các mô hình tiến trình phần mềm (Câu 1)

Bảng so sánh 4 mô hình tiến trình phổ biến (**Waterfall**, **Incremental**, **Spiral**, **Scrum**) theo 5 tiêu chí trọng tâm của dự án:

| Tiêu chí | Waterfall (Thác nước) | Incremental (Gia tăng) | Spiral (Xoắn ốc) | Scrum (Agile) |
|---|---|---|---|---|
| **1. Đáp ứng yêu cầu thay đổi** | Kém. Yêu cầu chốt cứng từ đầu; thay đổi giữa chừng gây tốn kém và phải quay lại pha trước. | Trung bình. Có thể điều chỉnh ở các phần tăng trưởng sau, nhưng kiến trúc tổng thể ít linh hoạt. | Tốt. Mỗi vòng xoắn cho phép đánh giá lại yêu cầu và điều chỉnh hướng đi. | **Rất tốt.** Backlog linh hoạt, cập nhật ưu tiên sau mỗi Sprint Review (2 tuần/lần). |
| **2. Thời gian có bản chạy được** | Rất chậm. Chỉ có sản phẩm chạy được ở giai đoạn cuối cùng (sau khi hoàn tất toàn bộ code & test). | Khá nhanh. Có sản phẩm chạy từng phần sau mỗi lần tăng trưởng. | Trung bình – chậm. Tốn thời gian phân tích rủi ro trước khi ra bản chạy được. | **Nhanh & đều đặn.** Kết thúc mỗi Sprint (2 tuần) đều có 1 bản web chạy được, deploy được (`v0.1`, `v0.2`, `v1.0`). |
| **3. Quản lý rủi ro** | Kém. Rủi ro tích tụ đến cuối dự án mới phát hiện (lỗi tích hợp, lệch yêu cầu). | Trung bình. Giảm rủi ro tích hợp từng phần, nhưng thiếu cơ chế rà soát định kỳ chặt chẽ. | **Rất mạnh.** Tập trung phân tích rủi ro ở mọi vòng lặp, phù hợp dự án lớn/nghiên cứu. | **Tốt.** Phát hiện rủi ro sớm qua Daily Scrum (15 phút), Sprint Review và Retrospective. |
| **4. Chi phí tài liệu** | Rất cao. Đòi hỏi tài liệu đặc tả, thiết kế đầy đủ, phê duyệt chặt chẽ trước khi lập trình. | Trung bình. Tài liệu vừa đủ cho từng phần tăng trưởng. | Cao. Tốn nhiều công sức lập báo cáo phân tích rủi ro qua từng vòng xoắn. | **Thấp – vừa đủ.** Tập trung vào phần mềm chạy được, tài liệu súc tích (User Story, SRS, UML, biên bản Sprint). |
| **5. Phù hợp nhóm 4 người** | Không phù hợp cho đồ án ngắn hạn có góp ý định kỳ từ giảng viên. | Phù hợp mức khá, nhưng thiếu nhịp phối hợp và kiểm soát tiến độ chéo giữa 4 người. | Không phù hợp. Quá nặng về quy trình quản trị rủi ro so với quy mô nhóm nhỏ 4 sinh viên. | **Rất phù hợp.** Nhóm 4 người (TV1–TV4) tự quản lý tốt, phân vai rõ ràng, review chéo PR nhanh gọn. |

---

## 3. Đánh giá rủi ro dự án (Xác suất × Ảnh hưởng)

Thang đánh giá:
- **Xác suất (XS):** Thấp (1), Trung bình (2), Cao (3)
- **Ảnh hưởng (AH):** Thấp (1), Trung bình (2), Cao (3)
- **Mức độ rủi ro = XS × AH:** 1–2 (Thấp), 3–4 (Trung bình), 6–9 (Cao / Nghiêm trọng)

| STT | Rủi ro | Xác suất (XS) | Ảnh hưởng (AH) | Mức độ (XS × AH) | Biện pháp giảm thiểu & Kế hoạch ứng phó |
|---|---|---|---|---|---|
| R1 | **Yêu cầu thay đổi sau góp ý của giảng viên** | Cao (3) | Trung bình (2) | **6 (Cao)** | Áp dụng Scrum theo từng Sprint 2 tuần; giữ Product Backlog linh hoạt (MoSCoW); chỉ chốt Must cho Sprint 1–2 và đưa điều chỉnh mới vào Sprint 3. |
| R2 | **Thành viên chậm tiến độ hoặc nghỉ đột xuất** | Trung bình (2) | Cao (3) | **6 (Cao)** | Họp Daily 15 phút để phát hiện trễ hạn sớm; chia task nhỏ trên Sprint Board; tài liệu hóa API/schema rõ ràng để thành viên khác có thể hỗ trợ chéo. |
| R3 | **Lỗi deploy vào phút cuối (trước buổi bảo vệ)** | Trung bình (2) | Cao (3) | **6 (Cao)** | Thiết lập CI/CD từ Sprint 1; chuẩn bị sẵn `render.yaml` + CI từ sớm; lưu ý gói nộp có kèm `.git` khởi tạo từ bản v8 đã sửa nhưng chưa có lịch sử Git trước v8, chưa push GitHub và chưa có URL deploy công khai; nhóm cần đẩy repo lên GitHub, chờ CI chạy thật và deploy thật trước buổi bảo vệ thay vì đợi ngày cuối. |
| R4 | **Xung đột code (merge conflict) khi nhiều người cùng sửa** | Cao (3) | Trung bình (2) | **6 (Cao)** | Phân ranh giới module rõ theo từng thành viên (`controllers`, `services`, `views`, `docs`); quy ước nhánh `feature/*` và Pull Request có review chéo (TV2 ↔ TV3, TV1 ↔ TV4) trước khi merge vào `develop` (áp dụng từ khi repo được đẩy lên GitHub; `.git` đi kèm được khởi tạo từ bản v8 đã sửa nên chưa có lịch sử PR của giai đoạn trước v8). |
| R5 | **Lỗi tồn kho (âm kho / bán vượt số lượng) khi nhiều người mua cùng lúc** | Trung bình (2) | Cao (3) | **6 (Cao)** | Ràng buộc `CHECK(stock >= 0)` ở SQLite; xử lý đặt hàng trong SQLite Transaction (`db.withTransaction`), kiểm tra lại tồn kho ngay trong transaction trước khi trừ kho; viết unit test & TDD cho `checkStock()`. |
| R6 | **Thiếu kinh nghiệm công nghệ (Express, SQLite, Jest, CI)** | Trung bình (2) | Trung bình (2) | **4 (Trung bình)** | Chốt stack đơn giản (Node.js + Express + EJS + SQLite + Jest); làm prototype sớm ở Sprint 1; chia sẻ code mẫu và review chéo PR để học hỏi lẫn nhau. |

---

## 4. Lý do chọn mô hình Scrum cho nhóm 4 người

Nhóm lựa chọn **Scrum** làm mô hình tiến trình chính vì 4 lý do cốt lõi:
1. **Có bản web chạy được sau mỗi Sprint:** Mỗi Sprint kéo dài 2 tuần đều kết thúc bằng một phiên bản hoạt động thực tế theo mốc dự kiến `v0.1`, `v0.2`, `v1.0`. Lưu ý trung thực: gói nộp có kèm thư mục `.git`, nhưng repo được khởi tạo từ bản v8 đã sửa với hai nhánh `main`/`develop` và lịch sử trung thực từ thời điểm đóng gói bản sửa; repo chưa có tag/lịch sử commit của giai đoạn trước v8 và chưa được đẩy lên GitHub, nhóm sẽ tạo tag thật tại thời điểm phát hành sau khi push.
2. **Thích nghi tốt khi yêu cầu thay đổi:** Khi giảng viên góp ý về giao diện, luồng đặt hàng hay báo cáo thống kê, nhóm dễ dàng điều chỉnh thứ tự ưu tiên trong Product Backlog mà không phá vỡ cấu trúc đã làm.
3. **Lộ rủi ro sớm qua cơ chế phản hồi liên tục:** Daily Standup (15 phút), Sprint Review và Sprint Retrospective giúp phát hiện ngay các vấn đề như trễ task, xung đột Git hay lỗi deploy trước khi quá muộn.
4. **Phù hợp quy mô nhóm nhỏ 4 người:** Quy trình gọn nhẹ, phân công rõ vai trò (TV1 Scrum Master/DevOps, TV2 Backend 1, TV3 Backend 2 + TDD, TV4 Frontend + Tài liệu), tối ưu tốc độ giao tiếp và review chéo.

---

## 5. Product Backlog (MoSCoW)

| ID | User Story | Ưu tiên (MoSCoW) | Sprint dự kiến | Ghi chú nghiệm thu |
|---|---|---|---|---|
| **US01** | Là khách, tôi muốn đăng ký/đăng nhập để mua hàng | **Must** | Sprint 1 | Mật khẩu băm `bcrypt`, phân quyền `customer` / `admin`, session 30 phút. |
| **US02** | Là khách, tôi muốn xem/tìm/lọc giày theo hãng, giá, size | **Must** | Sprint 1 | Tìm kiếm theo tên, lọc theo `brand`, khoảng `final_price`, `size` còn hàng. |
| **US03** | Là khách, tôi muốn xem chi tiết giày (ảnh, size còn hàng) | **Must** | Sprint 1 | Hiển thị thông tin giày, biến thể size/màu và số lượng `stock` tương ứng. |
| **US04** | Là khách, tôi muốn thêm giày (size, màu) vào giỏ hàng | **Must** | Sprint 2 | Lưu vào `carts` & `cart_items`, cộng dồn số lượng nếu trùng biến thể. |
| **US05** | Là khách, tôi muốn đặt hàng với địa chỉ giao | **Must** | Sprint 2 | Đặt hàng (COD ở Sprint 2, mở rộng đa phương thức ở US13), kiểm tra tồn kho trong transaction, tạo đơn `pending`, trừ kho. |
| **US06** | Là quản trị, tôi muốn thêm/sửa/ẩn sản phẩm và tồn kho theo size | **Must** | Sprint 2 | CRUD sản phẩm (`products`) và biến thể (`product_variants`), ẩn mềm (`is_active = 0`). |
| **US07** | Là quản trị, tôi muốn xem và đổi trạng thái đơn hàng | **Must** | Sprint 2 | Chuyển trạng thái hợp lệ: `Chờ xác nhận` → `Đang giao` → `Hoàn thành` (hoặc hủy khi đang chờ). |
| **US08** | Là khách, tôi muốn xem lịch sử đơn và hủy đơn chưa giao | **Should** | Sprint 3 | Xem danh sách đơn của mình; chỉ hủy được đơn `pending` và tự động hoàn tồn kho. |
| **US09** | Là quản trị, tôi muốn xem thống kê doanh thu | **Should** | Sprint 3 | Tổng doanh thu (không tính đơn đã hủy), số đơn theo trạng thái, sản phẩm bán chạy. |
| **US10** | Là khách, tôi muốn lưu sản phẩm yêu thích (wishlist) | **Should** | Sprint 3 | Bấm trái tim trên thẻ/chi tiết sản phẩm, xem danh sách trong hồ sơ; mỗi khách một danh sách riêng (`wishlist_items`). |
| **US11** | Là khách, tôi muốn đánh giá sản phẩm đã mua | **Should** | Sprint 3 | Chỉ đánh giá khi đơn chứa sản phẩm đã `delivered`; 1 đánh giá/khách/sản phẩm, sửa/xóa được; điểm sao trên web tính từ đánh giá thật (`product_reviews`). |
| **US12** | Là khách, tôi muốn dùng mã giảm giá; admin quản lý mã | **Should** | Sprint 3 | Mã %/cố định, đơn tối thiểu, giảm tối đa, hạn dùng, giới hạn lượt tổng & theo khách; kiểm tra và trừ lượt trong cùng transaction đặt hàng; hủy đơn hoàn lượt. |
| **US13** | Thanh toán đa phương thức + OTP email + hồ sơ chi tiết | **Should** | Sprint 3 | COD, chuyển khoản VietQR, thẻ, ví MoMo/ZaloPay/VNPay (thẻ/ví ở chế độ thử nghiệm, không lưu số thẻ/CVV); OTP 6 số khi đăng ký/đăng nhập/quên mật khẩu; SĐT đúng 10 số; thẻ bị từ chối không tạo đơn; đơn chưa thanh toán quá 30 phút tự hủy, hoàn kho/mã. |
| **US14** | Thu tiền thật qua cổng thanh toán (VNPay/MoMo...) | **Won't** | - | Cần tài khoản doanh nghiệp, khóa API và webhook của cổng; bản đồ án mô phỏng luồng/trạng thái thanh toán và ghi rõ chế độ thử nghiệm trên giao diện. Chuyển khoản QR dùng được thật khi cấu hình tài khoản ngân hàng trong `.env`. |

---

## 6. Kế hoạch thực hiện 3 Sprint (2 tuần / Sprint)

### Sprint 1 (Tuần 1–2) — Nền tảng & Duyệt sản phẩm (`v0.1`)
- **Mục tiêu:** Dựng khung ứng dụng MVC, SQLite schema (`src/config/db.js`), CI GitHub Actions, chức năng xác thực và xem/tìm/lọc sản phẩm.
- **User Stories:** **US01, US02, US03**.
- **Sản phẩm bàn giao (`v0.1`):** Web chạy được luồng đăng ký, đăng nhập, xem danh sách giày (tìm/lọc theo hãng, giá, size) và xem chi tiết tồn kho theo size/màu.

### Sprint 2 (Tuần 3–4) — Luồng mua hàng & Quản trị cốt lõi (`v0.2`)
- **Mục tiêu:** Hoàn thiện toàn bộ nhóm chức năng **Must**, áp dụng TDD cho `OrderService` (`checkStock()`, `calculateTotal()`), triển khai lên Render/Railway.
- **User Stories:** **US04, US05, US06, US07**.
- **Sản phẩm bàn giao (`v0.2`):** Khách hàng thêm giày vào giỏ và đặt hàng COD thành công (trừ kho nguyên tử); Quản trị thêm/sửa/ẩn sản phẩm, chỉnh tồn kho và cập nhật trạng thái đơn hàng.

### Sprint 3 (Tuần 5–6) — Lịch sử, Thống kê & Hoàn thiện phát hành (`v1.0`)
- **Mục tiêu:** Bổ sung nhóm **Should**, rà soát lỗi giao diện responsive (>= 360px), kiểm tra độ phủ unit test (>= 70%), hoàn thiện báo cáo và kịch bản bảo vệ.
- **User Stories:** **US08, US09, US10, US11, US12, US13**, sửa lỗi tồn đọng, tối ưu UX.
- **Sản phẩm bàn giao (`v1.0`):** Hệ thống hoàn chỉnh, sẵn sàng triển khai bằng `render.yaml` (chưa có URL công khai trong gói nộp; URL thật chỉ có sau khi deploy trên Render), kèm tài khoản mẫu cho chấm bài, dữ liệu giày, mã giảm giá mẫu (`WELCOME10`, `SALE15`, `GIAM50K`) và đánh giá mẫu từ đơn đã giao.

### Rủi ro bổ sung khi mở rộng phạm vi (US10–US13)

| STT | Rủi ro | XS | AH | Mức | Biện pháp giảm thiểu |
|---|---|---|---|---|---|
| R7 | **Lạm dụng mã giảm giá** (dùng lại, vượt lượt, tự gửi % giảm từ client) | Trung bình (2) | Cao (3) | **6 (Cao)** | Server tự tính tạm tính từ giỏ và số tiền giảm; kiểm tra hạn/đơn tối thiểu/lượt dùng trong cùng transaction tạo đơn; ghi `coupon_redemptions`, hủy đơn mới hoàn lượt. |
| R8 | **Đánh giá giả / spam** làm sai lệch điểm sao | Trung bình (2) | Trung bình (2) | **4 (Trung bình)** | Chỉ khách có đơn `delivered` chứa sản phẩm mới đánh giá được; ràng buộc `UNIQUE(user_id, product_id)`; admin xóa được đánh giá vi phạm. |
| R9 | **OTP/email không gửi được khi bảo vệ** | Trung bình (2) | Trung bình (2) | **4 (Trung bình)** | Chạy local chưa có SMTP thì OTP in ở console server (`[DEV OTP]`); production bắt buộc SMTP thật và `SESSION_SECRET`. |
