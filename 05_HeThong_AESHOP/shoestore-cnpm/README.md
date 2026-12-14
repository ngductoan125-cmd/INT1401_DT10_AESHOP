# AESHOP — Web bán giày (CNPM Final Project)

Ứng dụng web bán giày dựng bằng **Node.js + Express + EJS + SQLite**, kiểm thử bằng **Jest**, phát triển theo mô hình **Scrum** (3 sprint theo mốc dự kiến `v0.1` / `v0.2` / `v1.0`). **Cách gọi phiên bản thống nhất:** đây là **bản nộp v8**, tương ứng bản phát hành **`v1.0`** (`package.json` version `1.0.0`). Gói nộp có kèm thư mục `.git`: repo được khởi tạo từ bản v8 đã sửa, có hai nhánh `main` và `develop`, lịch sử trung thực từ thời điểm đóng gói bản sửa; repo chưa có lịch sử trước v8, chưa có tag/PR của giai đoạn trước và chưa được đẩy lên GitHub (xem mục Git, CI & deploy). Bản v5 bổ sung thanh toán đa phương thức, OTP qua email, hồ sơ chi tiết và giao diện mới. Bản v6 là vòng kiểm tra/sửa lỗi độc lập (bảo mật phiên/OTP, chống đặt/huỷ đơn song song, ràng buộc trạng thái thanh toán, validate dữ liệu). Bản v7 áp dụng giao diện "trắng tối giản" (nền trắng/xám nhạt, chữ đen đậm, điểm nhấn đỏ `#e63946`) cho toàn site. Bản v8 thống nhất thương hiệu **AESHOP**, bổ sung wishlist, đánh giá thật từ khách đã mua và mã giảm giá, đồng thời cập nhật báo cáo `docs/` khớp với code.

## Tính năng (theo MoSCoW trong `docs/01_process_model_and_backlog.md`)

| Mã | Chức năng | Trạng thái |
| --- | --- | --- |
| US01 | Đăng ký / đăng nhập / đăng xuất (bcrypt, session 30 phút) | ✅ |
| US02 | Xem, tìm, lọc giày theo hãng, giá, size | ✅ |
| US03 | Chi tiết giày, size còn hàng | ✅ |
| US04 | Giỏ hàng (thêm, sửa số lượng, xoá) | ✅ |
| US05 | Đặt hàng COD/chuyển khoản QR/thẻ/ví, trừ tồn kho trong transaction | ✅ |
| US06 | Quản trị sản phẩm và tồn kho theo size | ✅ |
| US07 | Quản trị xem đơn và chuyển trạng thái | ✅ |
| US08 | Lịch sử đơn, huỷ đơn chưa giao | ✅ |
| US09 | Thống kê doanh thu cho admin | ✅ |
| US10 | Wishlist — lưu sản phẩm yêu thích | ✅ |
| US11 | Đánh giá sản phẩm (chỉ khách đã nhận hàng) | ✅ |
| US12 | Mã giảm giá (khách áp mã, admin quản lý mã) | ✅ |
| US13 | OTP email, thanh toán đa phương thức, hồ sơ chi tiết | ✅ |

## Chạy nhanh

Yêu cầu **Node.js 20** trở lên. Mở terminal **tại đúng thư mục chứa `package.json`** (thư mục `shoestore-cnpm/` sau khi giải nén — đứng ở thư mục cha sẽ lỗi `ENOENT ... package.json`):

```bash
cp .env.example .env   # Windows PowerShell: Copy-Item .env.example .env
npm ci                 # cài đúng theo package-lock.json (hoặc npm install)
npm run seed           # tạo dữ liệu mẫu (giày, size, tài khoản mẫu, mã giảm giá, đánh giá)
npm start              # http://localhost:3000
npm test               # Jest + coverage (có ngưỡng coverage tối thiểu)
```

**Windows — PowerShell chặn `npm`:** nếu gặp lỗi `npm.ps1 cannot be loaded because running scripts is disabled`, chọn một trong ba cách: (1) mở **Command Prompt (cmd)** thay cho PowerShell rồi chạy lại; (2) chạy `npm.cmd install` / `npm.cmd test`; hoặc (3) trong PowerShell chạy `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` rồi gõ `Y` xác nhận (chỉ áp dụng cho tài khoản hiện tại, không cần quyền admin).

Kết quả kiểm chứng gần nhất của bản v8 đã sửa (chạy thật ngày 12/12/2026): **80/80 test pass (11 suite)**, coverage tầng services + models: statements **82,73%**, lines **85,92%**, functions **90,97%**, branches **67,22%**.

Tài khoản mẫu (chỉ để chấm bài/trình diễn, mật khẩu công khai): `admin@shoestore.vn` / `Admin@123` (admin) và `customer@shoestore.vn` / `Customer@123` (khách). Đăng nhập cần thêm OTP email (chạy local chưa có SMTP thì mã in ở CMD với nhãn `[DEV OTP]`). Tài khoản mẫu chỉ được seed khi chạy local, hoặc khi đặt `SEED_DEMO=true`; ở production mặc định **không** tạo, và seed **không bao giờ ghi đè** tài khoản/mật khẩu đã tồn tại.

## Tính năng bổ sung (v5–v8)

- **Thanh toán:** COD; chuyển khoản ngân hàng kèm mã **VietQR** (số tiền + nội dung `AESHOP<mã đơn>`, nút sao chép, khách bấm "Tôi đã chuyển khoản" → admin xác nhận đã nhận tiền); **thẻ ngân hàng** và **ví MoMo/ZaloPay/VNPay** ở chế độ thử nghiệm (không trừ tiền thật, không lưu số thẻ/CVV; thẻ thử thành công `4242 4242 4242 4242`, thẻ thử bị từ chối `4000 0000 0000 0002` — chỉ dùng khi trình diễn, giao diện không hiển thị các số này). Đơn có `payment_method`/`payment_status` (unpaid/pending/paid/failed/refunded), hủy đơn đã thanh toán → ghi nhận hoàn tiền, COD giao thành công → tự đánh dấu đã thanh toán. Thẻ thử bị từ chối thì **không tạo đơn** (không giữ kho, không tiêu mã giảm giá, giỏ giữ nguyên); đơn không phải COD chưa thanh toán quá **30 phút** tự hủy, hoàn tồn kho và lượt mã giảm giá (đơn chuyển khoản đã báo chuyển chờ admin đối soát thì không tự hết hạn).
- **OTP qua email:** đăng ký và đăng nhập đều phải nhập mã OTP 6 số gửi về email (hết hạn 5 phút, sai tối đa 5 lần, gửi lại sau 60 giây, mã lưu dạng hash). Có quên mật khẩu bằng OTP.
- **Số điện thoại:** bắt buộc khi đăng ký, đúng 10 chữ số bắt đầu bằng 0 (kiểm tra cả giao diện lẫn server), không trùng giữa các tài khoản.
- **Hồ sơ chi tiết:** họ tên, email, SĐT, địa chỉ + phường/xã, quận/huyện, tỉnh/thành, ngày sinh, giới tính, ngày tạo, vai trò, trạng thái xác thực email; sửa hồ sơ, thống kê đơn/chi tiêu, theo dõi trạng thái đơn, thanh toán lại. Admin có tổng quan doanh thu/đơn chờ/sản phẩm/khách hàng và danh sách khách hàng.
- **Giao diện (v7):** phong cách trắng tối giản toàn site — hero ảnh giày lớn + MUA NGAY đỏ, thẻ sản phẩm sạch có badge BÁN CHẠY/MỚI/SALE, banner bộ sưu tập, tìm theo phong cách, sidebar admin trắng; responsive mobile, nút bấm lớn, thông báo rõ ràng.
- **Wishlist (v8):** bấm trái tim trên thẻ/chi tiết sản phẩm để lưu, xem danh sách trong hồ sơ (kèm tình trạng còn hàng), badge số lượng trên header.
- **Đánh giá thật (v8):** chỉ khách có đơn đã giao chứa sản phẩm mới chấm sao/viết nhận xét được (1 đánh giá/khách/sản phẩm, sửa/xóa được, nhãn "Đã mua hàng"); điểm sao trên web tính từ đánh giá thật, sản phẩm chưa có đánh giá hiển thị "Chưa có đánh giá".
- **Mã giảm giá (v8):** mã mẫu `WELCOME10` (giảm 10%, đơn từ 500.000₫, tối đa 200.000₫), `SALE15` (15%, đơn từ 1.500.000₫, tối đa 300.000₫), `GIAM50K` (50.000₫, đơn từ 1.000.000₫); mỗi khách dùng mỗi mã 1 lần, hủy đơn được hoàn lượt. Server tự tính số tiền giảm từ giỏ hàng; admin tạo/sửa/bật/tắt mã trong tab "Mã giảm giá".

## Cấu hình SMTP & ngân hàng (.env)

Sao chép `.env.example` thành `.env` rồi điền:

- **SMTP gửi OTP thật:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`. Với Gmail: bật xác minh 2 bước → tạo **App Password** → dùng làm `SMTP_PASS` (không dùng mật khẩu Gmail thường).
- **Chưa cấu hình SMTP:** khi chạy local, mã OTP được in ở cửa sổ CMD chạy server với nhãn `[DEV OTP]`; trên production (`NODE_ENV=production`) bắt buộc có SMTP.
- **Chuyển khoản thật:** điền `BANK_BIN` (mã BIN VietQR của ngân hàng), `BANK_NAME`, `BANK_ACCOUNT`, `BANK_ACCOUNT_NAME`. Chưa điền thì giao diện báo chưa cấu hình tài khoản nhận chuyển khoản, không hiện số tài khoản bịa.
- Thẻ/ví muốn thu tiền thật cần đăng ký cổng thanh toán (VNPay/MoMo/ZaloPay...) và tích hợp API + webhook của cổng; bản này ở chế độ thử nghiệm cho luồng và trạng thái thanh toán.
- **Production:** bắt buộc đặt `SESSION_SECRET`/`OTP_SECRET` (Render tự sinh trong `render.yaml`) và SMTP thật. Tài khoản mẫu có mật khẩu công khai trong README chỉ để trình diễn/chấm bài: production mặc định không seed tài khoản mẫu (chỉ seed khi `SEED_DEMO=true`), seed không ghi đè mật khẩu đã đổi; vẫn phải đổi/xóa tài khoản mẫu trước khi dùng thật. Đơn chưa thanh toán (trừ COD) không thể chuyển sang giao hàng; admin chỉ xác nhận/hoàn tiền theo đúng chuyển trạng thái thanh toán.

## Cấu trúc

```
src/
  controllers/   nhận request, trả response
  services/      nghiệp vụ (AuthService, OtpService, ProductService, OrderService, PaymentService, ShopFeaturesService)
  repositories/  truy vấn SQLite
  models/        User, Product, ProductVariant, Cart, CartItem, Order, OrderItem
  routes/        REST API + view routes
  views/         EJS templates
tests/           unit + integration tests (Jest, supertest)
docs/            báo cáo 4 chương (SRS, UML, kiểm thử, CI/CD)
```

## Mốc phát triển

| Mốc dự kiến | Sprint | Nội dung |
| --- | --- | --- |
| `v0.1` | Sprint 1 | US01, US02, US03 — đăng nhập, danh mục, chi tiết sản phẩm |
| `v0.2` | Sprint 2 | US04, US05, US06, US07 — giỏ hàng, đặt hàng, quản trị |
| `v1.0` | Sprint 3 | US08–US13 — lịch sử đơn, thống kê, wishlist, đánh giá, mã giảm giá, OTP/thanh toán; CI/CD và báo cáo |

## Git, CI & deploy

- **Bằng chứng Git:** gói nộp có kèm thư mục `.git`. Repo được khởi tạo thật từ bản v8 đã sửa, có hai nhánh `main` và `develop`, lịch sử trung thực từ thời điểm đóng gói bản sửa. Repo chưa có lịch sử commit/tag/PR của giai đoạn trước v8, chưa được đẩy lên GitHub và nhóm không tạo lịch sử giả lùi ngày.
- **Đẩy repo lên GitHub (nhóm tự làm bằng tài khoản của nhóm):** tạo repository trống trên GitHub, rồi trong thư mục dự án chạy `git remote add origin <URL-repo-của-nhóm>`, `git push -u origin main`, `git push -u origin develop`. Sau khi push, GitHub Actions (`.github/workflows/ci.yml`) tự chạy `npm ci` + kiểm tra cú pháp + `npm test` kèm coverage; chỉ khi workflow chạy thật và đạt mới lưu kết quả làm bằng chứng CI. Tag phát hành chỉ tạo thật tại thời điểm phát hành, ví dụ `git tag v1.0 && git push origin v1.0`.
- **Quy ước nhánh từ nay:** `main` (phát hành) ← `develop` (tích hợp) ← `feature/*`; mỗi tính năng vào `develop` qua pull request có review chéo.
- **Deploy Render:** dùng `render.yaml` có sẵn (build `npm ci`, seed idempotent lúc khởi động, `healthCheckPath: /health`). **Chưa có URL deploy công khai trong gói nộp** — URL thật chỉ có sau khi deploy thành công trên Render, khi đó ghi lại vào đây và kiểm tra sống trước buổi bảo vệ. Render gói free không có ổ đĩa bền: file SQLite là dữ liệu tạm, có thể mất khi restart/redeploy (seed chỉ tạo lại dữ liệu mẫu, không ghi đè tài khoản/mật khẩu đã có); muốn dùng thật cần ổ đĩa bền (gói trả phí) hoặc CSDL quản lý. Đặt `SEED_DEMO=true` trên Render chỉ khi cần tài khoản mẫu cho chấm bài.

## Nhóm

| TV | Vai trò | Phần phụ trách |
| --- | --- | --- |
| TV1 | Scrum Master + DevOps | Git, CI, deploy, tag, Chương 1 |
| TV2 | Backend 1 | Auth, sản phẩm, tồn kho (US01, 02, 03, 06), SRS, class diagram |
| TV3 | Backend 2 + TDD | Giỏ hàng, đặt hàng, `OrderService`, test (US04, 05, 07), activity/sequence |
| TV4 | Frontend + Tài liệu | Giao diện, responsive, dữ liệu mẫu, đạo đức, khai báo AI, tổng hợp báo cáo |
