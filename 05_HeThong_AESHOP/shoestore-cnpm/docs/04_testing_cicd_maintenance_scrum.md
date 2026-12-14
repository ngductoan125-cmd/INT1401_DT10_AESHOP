# Chương 4: Kiểm thử, TDD, CI/CD, Bảo trì & Quản lý nhóm Scrum (Câu 5, 6, 7)

---

## 1. Chiến lược Unit Test & Quy trình TDD (Câu 5)

### 1.1. Chiến lược kiểm thử (unit + integration)
Mục tiêu đạt độ phủ **≥ 70%** trên tầng nghiệp vụ (`src/services/`) bằng **Jest** + **Supertest** (DB SQLite in-memory, seed dữ liệu mẫu, đăng nhập qua luồng OTP thật). Bộ test hiện tại: **80 test / 11 suite** (thêm `tests/unpaidOrderExpiry.test.js` cho hết hạn đơn chưa thanh toán và thẻ bị từ chối, `tests/security.test.js` cho CSRF token và giới hạn tần suất theo IP). Số pass và độ phủ thật ghi theo lần chạy `npm test` gần nhất trong README; `package.json` đặt ngưỡng coverage tối thiểu (statements/lines/functions 70%, branches 60%) nên độ phủ tụt dưới ngưỡng sẽ làm test/CI fail.

Các nhóm test chính:
- `tests/orderService.test.js` — unit test logic thuần của `OrderService` (chi tiết bên dưới).
- `tests/auth.test.js`, `tests/paymentOtp.test.js` — đăng ký/đăng nhập OTP, SĐT 10 số, hồ sơ, thanh toán COD/QR/thẻ/ví, không lưu số thẻ.
- `tests/product.test.js`, `tests/orderRoutes.test.js`, `tests/regression.test.js`, `tests/auditV6.test.js` — sản phẩm/tồn kho, đặt/hủy đơn, chống đặt/hủy song song, phân quyền, XSS, chuyển trạng thái thanh toán.
- `tests/shopFeatures.test.js` — wishlist theo từng khách; đánh giá chỉ dành cho khách đã nhận hàng và điểm sao tính từ đánh giá thật; mã giảm giá tính phía server, giới hạn lượt/khách, hủy đơn hoàn lượt, admin CRUD mã, mã hết hạn/hết lượt bị từ chối.
- `tests/unpaidOrderExpiry.test.js` — đơn ví chưa thanh toán quá hạn tự hủy, hoàn tồn kho + lượt mã; đơn COD cũ và đơn chuyển khoản đã báo chuyển không bị hết hạn; thẻ thử bị từ chối trả 402, không tạo đơn/giữ kho/tiêu mã.

Chi tiết unit test `OrderService`:
- `checkStock(items, variantStockMap)`: Kiểm tra đủ hàng (`valid: true`), thiếu hàng (`valid: false`, `message: "Không đủ hàng"`), biên `quantity === stock`.
- `calculateTotal(items, { discountPercent, discountAmount, shippingFee })`: Tính `subtotal`, `discountAmount` (phần trăm và/hoặc số tiền cố định từ mã giảm giá, không vượt tạm tính), `shippingFee`, `total` chính xác.
- `validateOrder({ items, shippingName, shippingPhone, shippingAddress })`: Từ chối giỏ trống (`"Giỏ hàng trống"`), thiếu thông tin giao hàng.
- `canTransitionStatus(currentStatus, nextStatus)`: Chỉ cho phép `pending -> shipping`, `shipping -> delivered`, `pending -> cancelled`; từ chối các bước nhảy cóc hoặc đi lùi (`delivered -> pending`).
- `canCancelOrder(status)`: Chỉ trả về `true` khi `status === 'pending'`.

### 1.2. Quy trình TDD (Red – Green – Refactor)
Nhóm áp dụng TDD cho `checkStock()` và `calculateTotal()` theo đúng 3 bước và quy ước commit:
1. **Red (`test:`):** Viết unit test trong `tests/orderService.test.js` trước khi có code cài đặt. Chạy `npx jest` và quan sát test **FAIL**.
2. **Green (`feat:`):** Viết code tối thiểu trong `src/services/OrderService.js` để toàn bộ test **PASS**.
3. **Refactor (`refactor:`):** Làm sạch mã nguồn, loại bỏ trùng lặp, giữ nguyên hành vi và chạy lại `npx jest --coverage` để xác nhận **PASS**.

### 1.3. Bảng thiết kế ca kiểm thử (Test Design)
Các ca tiêu biểu trích từ bộ test thật trong `tests/` (80 ca); mỗi ca gồm dữ liệu vào và kết quả mong đợi, kiểm chứng tự động bằng Jest + Supertest:

| Mã | Chức năng | Dữ liệu vào / Thao tác | Kết quả mong đợi |
|---|---|---|---|
| TC01 | Đăng ký | Email, SĐT 10 số bắt đầu bằng 0, mật khẩu hợp lệ | Tạo tài khoản, mật khẩu lưu dạng băm bcrypt, không trả `password_hash` |
| TC02 | Đăng ký trùng | Email/username đã tồn tại | Bị từ chối 409 |
| TC03 | Đăng nhập + OTP | Đúng mật khẩu, nhập OTP 6 số còn hạn | Đăng nhập thành công, có session |
| TC04 | OTP sai/hết hạn | OTP sai quá 5 lần hoặc quá 5 phút | Bị chặn, phải xin mã mới |
| TC05 | Phân quyền | Khách thường gọi API admin | Bị từ chối 403 |
| TC06 | Kiểm tra tồn kho | Số lượng đặt > tồn kho của size/màu | Báo "Không đủ hàng", không tạo đơn |
| TC07 | Tính tiền | Giỏ hàng + mã giảm giá + phí giao nhanh 30.000₫ | Server tự tính tạm tính, giảm giá, phí ship, tổng đúng |
| TC08 | Giả mạo giá | Client tự gửi `discountPercent: 100` | Server bỏ qua, tính lại theo dữ liệu thật |
| TC09 | Chuyển trạng thái đơn | `pending -> delivered` (nhảy cóc) | Bị từ chối; chỉ `pending -> shipping -> delivered` hoặc `pending -> cancelled` |
| TC10 | Hủy đơn | Hủy đơn `pending` có dùng mã giảm giá | Hoàn tồn kho và hoàn lượt mã, chỉ hoàn một lần |
| TC11 | Đơn chưa thanh toán | Đơn ví chưa thanh toán quá 30 phút | Tự hủy, hoàn kho + lượt mã; đơn COD không bị tự hủy |
| TC12 | Thẻ bị từ chối | Thẻ thử `4000 0000 0000 0002` | Trả 402, không tạo đơn, không giữ kho, giỏ nguyên |
| TC13 | Mã giảm giá | Đơn dưới mức tối thiểu / mã hết hạn / hết lượt | Bị từ chối kèm lý do rõ ràng |
| TC14 | Đánh giá sản phẩm | Khách chưa nhận hàng gửi đánh giá | Bị từ chối; chỉ khách có đơn `delivered` mới đánh giá được |
| TC15 | Wishlist | Thêm/xóa sản phẩm yêu thích | Chỉ hiện trong tài khoản của chính khách đó |
| TC16 | CSRF | Gửi POST không kèm token CSRF | Bị chặn |
| TC17 | XSS | Họ tên chứa mã script | Hiển thị dạng text, không chạy script |
| TC18 | Đặt hàng song song | Hai request đặt cùng lúc cho sản phẩm sắp hết | Chỉ một đơn thành công, tồn kho không âm |

### 1.4. Bảng báo cáo kiểm thử (Test Report)
Kết quả chạy thật `npm test` ngày 12/12/2026 trên bản nộp:

| File test | Nội dung | Số ca | Pass | Fail |
|---|---|---|---|---|
| `orderService.test.js` | Logic tính tiền, tồn kho, trạng thái đơn | 13 | 13 | 0 |
| `orderRoutes.test.js` | API đặt/hủy đơn, phân quyền | 12 | 12 | 0 |
| `paymentOtp.test.js` | Thanh toán COD/QR/thẻ/ví, OTP, tài khoản ngân hàng demo | 12 | 12 | 0 |
| `auditV6.test.js` | Bảo mật phiên/OTP, đặt/hủy song song | 10 | 10 | 0 |
| `auth.test.js` | Đăng ký/đăng nhập/session | 6 | 6 | 0 |
| `product.test.js` | Sản phẩm, tồn kho theo size/màu | 6 | 6 | 0 |
| `security.test.js` | CSRF, giới hạn tần suất theo IP | 6 | 6 | 0 |
| `regression.test.js` | Lỗi cũ không tái phát | 5 | 5 | 0 |
| `shopFeatures.test.js` | Wishlist, đánh giá, mã giảm giá | 5 | 5 | 0 |
| `unpaidOrderExpiry.test.js` | Tự hủy đơn chưa thanh toán | 3 | 3 | 0 |
| `smoke.test.js` | Kiểm tra khởi động cơ bản | 2 | 2 | 0 |
| **Tổng** | | **80** | **80** | **0** |

Độ phủ mã (coverage) tầng `services` + `models`: statements **82,73%**, lines **85,92%**, functions **90,97%**, branches **67,22%** — đạt ngưỡng tối thiểu đã đặt trong `package.json` (70/70/70/60), tụt dưới ngưỡng CI sẽ fail.

---

## 2. Quy trình Git, CI/CD & Kế hoạch bảo trì (Câu 6)

### 2.1. Quy trình nhánh Git & Pull Request
> **Lưu ý trung thực về bằng chứng:** gói nộp có kèm thư mục `.git`. Repo được khởi tạo thật từ bản v8 đã sửa, có hai nhánh `main` và `develop`, lịch sử trung thực từ thời điểm đóng gói bản sửa và không lùi ngày. Repo chưa có lịch sử commit/tag/PR của giai đoạn trước v8, chưa được đẩy lên GitHub và chưa có bằng chứng CI trên GitHub. Quy ước dưới đây áp dụng từ khi nhóm đẩy repo lên GitHub; tag phát hành chỉ tạo thật tại thời điểm phát hành.
- **Nhánh chính:**
  - `main`: Mã nguồn ổn định, sẵn sàng triển khai.
  - `develop`: Nhánh tích hợp chính của nhóm.
  - `feature/*`: Nhánh tính năng riêng cho từng thành viên (ví dụ `feature/auth-products`, `feature/cart-order-tdd`, `feature/frontend-ui`).
- **Review chéo PR:** Mọi Pull Request vào `develop`/`main` cần **≥ 1 người review** theo cặp: `TV2 ↔ TV3`, `TV1 ↔ TV4`.

### 2.2. Tích hợp liên tục (CI) với GitHub Actions
File `.github/workflows/ci.yml` tự động chạy mỗi khi `push` hoặc mở `pull_request` vào `main`/`develop`:
1. Checkout mã nguồn & cài đặt Node.js 20.
2. Chạy `npm ci` theo đúng `package-lock.json`.
3. Kiểm tra cú pháp toàn bộ file JS trong `src/`, `public/assets/js/`, `tests/` và chạy seed thử.
4. Chạy `npm test` (Jest unit + integration, kèm ngưỡng coverage tối thiểu).

CI trên GitHub chỉ chạy sau khi repo được đẩy lên GitHub; hiện chưa có bằng chứng CI trên GitHub, nhóm cần chụp/lưu kết quả chạy thật sau khi push và chỉ khẳng định CI đạt khi workflow thực tế đạt. Workflow hiện **không có job deploy** — deploy do Render thực hiện riêng (mục 2.3).

### 2.3. Triển khai (Deploy)
- Cấu hình sẵn cho **Render** trong `render.yaml` (build `npm ci`, start seed idempotent rồi `npm start`, `healthCheckPath: /health`). **Gói nộp chưa có URL deploy công khai** — URL thật chỉ tồn tại sau khi nhóm deploy trên Render và phải ghi lại vào README/báo cáo sau khi kiểm tra sống.
- Biến môi trường cấu hình trên nền tảng: `SESSION_SECRET`, `OTP_SECRET` (bắt buộc ở production), `PORT` (Render tự cấp), `DB_PATH`, `SEED_DEMO` (chỉ đặt `true` cho bản demo chấm bài), `SMTP_*` (gửi OTP thật), `BANK_BIN`/`BANK_NAME`/`BANK_ACCOUNT`/`BANK_ACCOUNT_NAME` (VietQR chuyển khoản thật).
- **Giới hạn dữ liệu:** Render gói free không có ổ đĩa bền, file SQLite là dữ liệu tạm và có thể mất khi restart/redeploy; seed lúc khởi động chỉ tạo lại dữ liệu mẫu (không ghi đè tài khoản/mật khẩu đã có). Muốn dùng thật cần ổ đĩa bền (gói trả phí) trỏ `DB_PATH` vào đó hoặc chuyển sang CSDL quản lý. Vì vậy nhóm **không khẳng định uptime 99% hay sao lưu tự động** ở cấu hình hiện tại.

### 2.4. Kế hoạch bảo trì (4 loại)
| Loại bảo trì | Mô tả hoạt động | Tần suất / Kênh tiếp nhận |
|---|---|---|
| **Sửa lỗi (Corrective)** | Khắc phục lỗi phát sinh sau khi vận hành (lỗi giao diện, lỗi API, edge case). | Tiếp nhận qua **GitHub Issues**, xử lý theo mức độ ưu tiên. |
| **Thích nghi (Adaptive)** | Cập nhật cấu hình khi môi trường Render/Railway hoặc phiên bản Node.js thay đổi. | Kiểm tra định kỳ mỗi **tháng** hoặc khi có thông báo nền tảng. |
| **Hoàn thiện (Perfective)** | Bổ sung tính năng mới (ví dụ thu tiền thật qua cổng thanh toán US14, email xác nhận đơn, hóa đơn PDF), tối ưu truy vấn và UX. | Lên kế hoạch theo Sprint tiếp theo. |
| **Phòng ngừa (Preventive)** | Cập nhật gói thư viện bảo mật (`npm audit`); sao lưu CSDL chỉ thực hiện được khi chạy trên ổ đĩa bền/máy chủ riêng (bản Render free hiện tại không có sao lưu tự động). | **Cập nhật thư viện hằng tháng**; sao lưu thủ công file SQLite trước mỗi lần deploy lớn nếu tự host. |

### 2.5. Ước tính chi phí dự án
Ước tính theo công sức (effort) quy đổi, giả định ghi rõ để đối chiếu được: nhóm 4 người, 3 sprint × 2 tuần, trung bình 10 giờ/tuần/người; đơn giá quy đổi 50.000₫/giờ (mức sinh viên/freelancer mới vào nghề, chỉ để quy đổi công sức — thực tế nhóm không chi tiền công).

| Hạng mục | Cách tính | Chi phí ước tính |
|---|---|---|
| Phân tích yêu cầu + thiết kế (SRS, UML) | 4 người × 20 giờ × 50.000₫ | 4.000.000₫ |
| Lập trình (backend, giao diện, admin) | 4 người × 30 giờ × 50.000₫ | 6.000.000₫ |
| Kiểm thử + sửa lỗi | 4 người × 10 giờ × 50.000₫ | 2.000.000₫ |
| **Tổng công sức** | **240 giờ người** | **12.000.000₫** |
| Hosting (Railway/Render gói free) | 0₫/tháng ở quy mô đồ án | 0₫ |
| Tên miền riêng (nếu mua) | ~300.000₫/năm | 300.000₫ |
| Email gửi OTP (Gmail SMTP) | Miễn phí | 0₫ |
| **Tổng chi phí ước tính** | | **~12.300.000₫** |

Chi tiền thật của nhóm gần như bằng 0 (dùng gói free); con số 12,3 triệu là giá trị quy đổi công sức nếu thuê ngoài. Khi vận hành thật cho cửa hàng, chi phí phát sinh thêm gồm hosting trả phí có ổ đĩa bền, cổng thanh toán (phí theo giao dịch) và bảo trì hằng tháng.

---

## 3. Quản lý nhóm theo Scrum, Đạo đức & Khai báo AI (Câu 7)

### 3.1. Phân công nhóm 4 người (phân công dự kiến; `.git` đi kèm chỉ có lịch sử từ bản v8 đã sửa nên chưa đối chiếu được với lịch sử commit của giai đoạn trước)

| Thành viên | Vai trò | Phần Code đảm nhiệm | Phần Báo cáo đảm nhiệm |
|---|---|---|---|
| **TV1** | Scrum Master + DevOps | Git, nhánh, CI (`.github/workflows/ci.yml`), deploy, tag (`v0.1`, `v0.2`, `v1.0`) | Chương 1, CI/CD, bảo trì, quản lý nhóm |
| **TV2** | Backend 1 | Auth/OTP, sản phẩm & tồn kho, wishlist/đánh giá (US01, US02, US03, US06, US10, US11) | SRS, Use Case, Class Diagram |
| **TV3** | Backend 2 + TDD | Giỏ hàng, đặt hàng/thanh toán, mã giảm giá, `OrderService`, unit test & TDD (US04, US05, US07, US08, US09, US12, US13) | Activity, Sequence, chương Kiểm thử & TDD |
| **TV4** | Frontend + Tài liệu | Giao diện EJS, lọc/tìm, responsive (≥ 360px), dữ liệu mẫu | User Story, tiêu chí chấp nhận, đạo đức, khai báo AI, tổng hợp |

### 3.2. Mẫu biên bản họp Scrum

> **Đây là mẫu trống chưa điền, không phải biên bản của buổi họp đã diễn ra.** Nhóm chỉ điền nội dung sau khi họp thật; không ghi sẵn kết quả, trạng thái CI hay quyết định chưa xảy ra.

#### Mẫu 1: Daily Scrum (15 phút/ngày)
- **Ngày:** ____________________ | **Thành viên tham gia:** ____________________
- **TV1:** Hôm qua: ____________________ | Hôm nay: ____________________ | Vướng mắc: ____________________
- **TV2:** Hôm qua: ____________________ | Hôm nay: ____________________ | Vướng mắc: ____________________
- **TV3:** Hôm qua: ____________________ | Hôm nay: ____________________ | Vướng mắc: ____________________
- **TV4:** Hôm qua: ____________________ | Hôm nay: ____________________ | Vướng mắc: ____________________

#### Mẫu 2: Sprint Review & Retrospective (cuối mỗi Sprint)
- **Sprint:** ____________________ | **Ngày:** ____________________
- **Kết quả đạt được (Review):** ____________________________________________________________
- **Điều làm tốt (Keep):** ____________________________________________________________
- **Điều cần cải thiện (Improve):** ____________________________________________________________
- **Hành động Sprint tới (Action):** ____________________________________________________________

---

### 3.3. Tình huống đạo đức nghề nghiệp
- **Tình huống:** Chủ cửa hàng đề nghị lấy **dữ liệu khách hàng thật** (họ tên, số điện thoại, địa chỉ) từ sổ bán hàng để nạp vào hệ thống demo.
- **Cách xử lý của nhóm:**
  1. **Từ chối sử dụng dữ liệu thật** vì vi phạm quyền riêng tư và bảo mật thông tin cá nhân khách hàng.
  2. **Sử dụng dữ liệu giả lập (mock/seed data)** cho toàn bộ tài khoản mẫu và đơn hàng demo.
  3. **Không lưu mật khẩu dạng plaintext**; toàn bộ mật khẩu đều được băm bằng `bcrypt`.
  4. **Ghi rõ vào báo cáo** (liên hệ Phần 1.5 — Đạo đức nghề nghiệp kỹ sư phần mềm).

---

### 3.4. Bảng khai báo sử dụng AI (đặt cuối báo cáo)

Nhóm đã dùng công cụ AI/LLM như một trợ lý hỗ trợ trong quá trình làm đồ án. AI không thay thế trách nhiệm của nhóm: mọi nội dung báo cáo, mã nguồn, kiểm thử và hình ảnh minh chứng đều phải được thành viên phụ trách đọc lại, đối chiếu với yêu cầu/mã nguồn và kiểm chứng bằng cách chạy thử khi áp dụng. Nhóm chịu trách nhiệm cuối cùng về tính đúng đắn, tính trung thực của các khẳng định và việc không đưa dữ liệu cá nhân hay bí mật thật vào nội dung do AI hỗ trợ tạo. Bảng dưới đây chỉ ghi phạm vi sử dụng có thể đối chiếu từ sản phẩm bàn giao; không ghi phiên bản công cụ hay ngày sử dụng cụ thể khi không có hồ sơ kiểm chứng tương ứng.

| Phần | Công cụ AI | Dùng để làm gì | Người kiểm tra lại |
|---|---|---|---|
| Tổng hợp báo cáo Word chính | Trợ lý AI / LLM | Hỗ trợ tổng hợp cấu trúc và nội dung báo cáo từ tài liệu `docs/` và mã nguồn; đối chiếu user story, yêu cầu chức năng, sơ đồ, kiểm thử, bảng/hình và mục lục | TV4 & TV1 |
| Thiết kế & Tài liệu (`docs/`) | Antigravity / LLM, trợ lý AI | Gợi ý cấu trúc SRS và sơ đồ UML; rà soát tính nhất quán giữa tài liệu với mã nguồn; hỗ trợ mẫu biên bản Scrum | TV4 & TV1 |
| Backend & TDD (`OrderService`) | Antigravity / LLM, trợ lý AI | Hỗ trợ viết/rà soát test case và edge-case; rà soát mã nguồn; hỗ trợ sửa lỗi nghiệp vụ, thanh toán, OTP và hết hạn đơn chưa thanh toán | TV3 & TV2 |
| Frontend (`views/`, `public/`) | Antigravity / LLM, trợ lý AI | Hỗ trợ CSS responsive, fetch API; rà soát và sửa lỗi giao diện/hiển thị | TV4 & TV1 |
| Kiểm chứng & minh chứng | Trợ lý AI | Hỗ trợ chạy kiểm thử cục bộ, đọc kết quả test/coverage, chụp ảnh giao diện khi web chạy thật và đối chiếu ảnh với chú thích trong báo cáo | TV1, TV2, TV3 & TV4 |
