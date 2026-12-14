# Chương 2: Đặc tả yêu cầu phần mềm — SRS (Câu 3)

> **Hệ thống:** Website bán giày trực tuyến (**AESHOP**)  
> **Đối tượng sử dụng:** Khách hàng (`customer`) và Quản trị viên (`admin`)

---

## 1. Yêu cầu chức năng (Functional Requirements)

### FR-01: Đăng ký, đăng nhập & xác thực OTP (US01, US13)
- **Đăng ký (`POST /api/auth/register`):** Cho phép khách tạo tài khoản mới với `email`, `username`, `password`, `fullname`, `phone`, `address`. Hệ thống kiểm tra trùng `email`/`username`, băm mật khẩu bằng `bcrypt` trước khi lưu vào bảng `users` với `role = 'customer'`.
- **Đăng nhập (`POST /api/auth/login`):** Xác thực `username` (hoặc `email`) và mật khẩu; tạo phiên làm việc (`express-session`) lưu thông tin người dùng (không lưu `password_hash` trong session).
- **Đăng xuất & Thông tin phiên (`POST /api/auth/logout`, `GET /api/auth/me`):** Hủy session khi đăng xuất; trả về thông tin người dùng hiện tại khi đã đăng nhập.
- **OTP qua email:** Đăng ký, đăng nhập (kể cả admin) và quên mật khẩu đều qua mã OTP 6 số gửi về email: hết hạn 5 phút, sai tối đa 5 lần, gửi lại sau 60 giây, mã lưu dạng hash và chỉ dùng một lần. Chưa cấu hình SMTP khi chạy local, mã in ở console server (`[DEV OTP]`); production bắt buộc SMTP thật.
- **Số điện thoại:** Bắt buộc khi đăng ký, đúng 10 chữ số bắt đầu bằng `0`, kiểm tra cả giao diện lẫn server, không trùng giữa các tài khoản (unique index).
- **Hồ sơ chi tiết (`GET /api/auth/me`, `PUT /api/auth/profile`):** Họ tên, email, username, SĐT, địa chỉ/phường/quận/tỉnh, ngày sinh, giới tính, ngày tạo, vai trò, trạng thái xác thực email; sửa hồ sơ, thống kê đơn/chi tiêu. Admin xem danh sách khách hàng (`GET /api/auth/admin/customers`).

### FR-02: Xem, tìm kiếm và lọc danh sách giày (US02)
- **Danh sách sản phẩm (`GET /api/products`):** Chỉ hiển thị các sản phẩm đang kích hoạt (`is_active = 1`).
- **Tìm kiếm & Lọc:** Hỗ trợ lọc theo từ khóa tên sản phẩm (`search`), hãng (`brand`), khoảng giá (`minPrice`, `maxPrice` áp dụng trên `final_price`), và kích cỡ còn hàng (`size` tồn tại trong `product_variants` có `stock > 0`).
- **Sắp xếp:** Hỗ trợ sắp xếp theo giá tăng/giảm hoặc sản phẩm mới nhất.

### FR-03: Xem chi tiết giày & tồn kho theo biến thể (US03)
- **Chi tiết sản phẩm (`GET /api/products/:id`):** Trả về thông tin giày (`name`, `brand`, `price`, `discount`, `final_price`, `image`, `description`, `rating`, `reviews`) cùng danh sách biến thể `variants` (`id`, `size`, `color`, `stock`).
- Khi khách chọn cặp `(size, color)` trên giao diện, hệ thống hiển thị chính xác số lượng tồn kho (`stock`) còn lại và khóa nút thêm vào giỏ nếu `stock === 0`.
- `rating`/`reviews` tính từ bảng `product_reviews` (đánh giá thật của khách đã mua, xem FR-11), không dùng số liệu mẫu; sản phẩm chưa có đánh giá hiển thị "Chưa có đánh giá".

### FR-04: Quản lý giỏ hàng (US04)
- Yêu cầu người dùng đã đăng nhập (`req.session.user`).
- **Xem giỏ (`GET /api/cart`):** Lấy toàn bộ `cart_items` thuộc `carts` của người dùng kèm thông tin sản phẩm, size, màu, đơn giá, tồn kho hiện tại và tạm tính.
- **Thêm vào giỏ (`POST /api/cart/items`):** Nhận `variantId`, `quantity` (> 0). Kiểm tra biến thể tồn tại và tổng số lượng không vượt `stock`. Nếu biến thể đã có trong giỏ thì cộng dồn số lượng.
- **Cập nhật / Xóa (`PUT /api/cart/items/:itemId`, `DELETE /api/cart/items/:itemId`, `DELETE /api/cart`):** Cho phép đổi số lượng, xóa từng dòng hoặc làm trống giỏ hàng.

### FR-05: Đặt hàng & thanh toán đa phương thức (US05, US12, US13)
- **Tạo đơn hàng (`POST /api/orders`):** Nhận thông tin giao hàng (`shippingName`, `shippingPhone`, `shippingAddress`, `shippingMethod`, `notes`).
- Thực thi trong SQLite Transaction (`db.withTransaction`):
  1. Kiểm tra giỏ hàng: nếu rỗng → từ chối với lỗi `"Giỏ hàng trống"` (HTTP 400).
  2. Kiểm tra tồn kho từng biến thể qua `OrderService.checkStock()`: nếu bất kỳ biến thể nào thiếu hàng → rollback và trả lỗi `"Không đủ hàng"` (HTTP 400).
  3. Nếu có `couponCode`, kiểm tra mã theo tạm tính phía server và tính số tiền giảm (FR-12); mã không hợp lệ → từ chối, không tạo đơn.
  4. Tính tổng tiền qua `OrderService.calculateTotal()` (`tổng = tạm tính − giảm giá + phí vận chuyển`; giao nhanh +30.000₫, tiêu chuẩn miễn phí).
  5. Tạo bản ghi trong `orders` (`status = 'pending'`, kèm `subtotal_amount`, `coupon_code`, `discount_amount`) và các dòng `order_items`; ghi `coupon_redemptions` và tăng lượt dùng của mã trong cùng transaction.
  6. Trừ `stock` tương ứng trong `product_variants`.
  7. Xóa sạch `cart_items` trong giỏ hàng của người dùng.
- **Phương thức thanh toán (`paymentMethod`):** `cod` (tiền mặt khi nhận, giao thành công tự đánh dấu đã thanh toán); `bank_transfer` (mã VietQR chứa số tiền + nội dung `AESHOP<mã đơn>`, khách bấm "Tôi đã chuyển khoản" → admin xác nhận đã nhận tiền); `card` (Visa/Mastercard/Napas, validate Luhn/hạn/CVV, **không lưu số thẻ/CVV**, chỉ lưu hãng thẻ + 4 số cuối); ví `momo`/`zalopay`/`vnpay` (QR + xác nhận). Thẻ/ví ở **chế độ thử nghiệm** (ghi rõ trên giao diện, không trừ tiền thật); thu tiền thật cần tích hợp API + webhook của cổng thanh toán (US14 — Won't).
- **Trạng thái thanh toán (`payment_status`):** `unpaid`/`pending`/`paid`/`failed`/`refunded`, chuyển trạng thái theo quy tắc hợp lệ; đơn chưa thanh toán (trừ COD) không được chuyển sang giao hàng; hủy đơn đã thanh toán → `refunded`.
- **Thẻ bị từ chối (chế độ thử nghiệm):** đặt hàng bị từ chối HTTP 402, **không tạo đơn**, không trừ tồn kho, không tiêu mã giảm giá, giỏ hàng giữ nguyên.
- **Hết hạn thanh toán:** đơn không phải COD còn `unpaid`/`failed` quá 30 phút (cấu hình `UNPAID_ORDER_TTL_MINUTES`) tự chuyển `cancelled`, hoàn tồn kho và lượt mã giảm giá; cơ chế chạy khi có request liên quan đến đơn và theo interval 5 phút ở `server.js`. Đơn chuyển khoản khách đã bấm "Tôi đã chuyển khoản" (`pending`) không tự hết hạn, chờ admin đối soát.

### FR-06: Quản lý sản phẩm & tồn kho theo size (US06 — Admin)
- Chỉ tài khoản có `role === 'admin'` mới được truy cập các route `/api/admin/products*`.
- **Thêm sản phẩm (`POST /api/admin/products`):** Tạo mới sản phẩm trong `products` và danh sách biến thể (`size`, `color`, `stock`) trong `product_variants`.
- **Sửa sản phẩm & tồn kho (`PUT /api/admin/products/:id`, `PUT /api/admin/variants/:variantId/stock`):** Cập nhật giá, khuyến mãi, mô tả, ảnh và số lượng `stock` từng biến thể (`stock >= 0`).
- **Ẩn/Hiện sản phẩm (`PATCH /api/admin/products/:id/toggle` hoặc `DELETE`):** Cập nhật `is_active` (`0` hoặc `1`) để ẩn sản phẩm ngừng kinh doanh mà vẫn giữ toàn vẹn lịch sử `order_items`.

### FR-07: Xem và cập nhật trạng thái đơn hàng (US07 — Admin)
- **Danh sách đơn (`GET /api/admin/orders`):** Hiển thị tất cả đơn hàng kèm thông tin khách hàng, địa chỉ, sản phẩm và trạng thái hiện tại.
- **Cập nhật trạng thái (`PATCH /api/admin/orders/:id/status`):** Kiểm tra quy tắc chuyển trạng thái qua `OrderService.canTransitionStatus(currentStatus, nextStatus)`:
  - Hợp lệ: `pending` (*Chờ xác nhận*) → `shipping` (*Đang giao*), `shipping` → `delivered` (*Hoàn thành*), `pending` → `cancelled` (*Đã hủy*, kèm hoàn kho).
  - Không hợp lệ (ví dụ `delivered` → `pending` hoặc `shipping` → `pending`): từ chối với HTTP 400 và thông báo `"Chuyển trạng thái không hợp lệ"`.

### FR-08: Xem lịch sử đơn & hủy đơn chưa giao (US08)
- **Lịch sử đơn (`GET /api/orders/my`):** Trả về danh sách đơn hàng của chính khách hàng đang đăng nhập (sắp xếp mới nhất trước) kèm chi tiết `order_items`.
- **Hủy đơn (`POST /api/orders/:id/cancel`):** Kiểm tra đơn thuộc về user hiện tại và `OrderService.canCancelOrder(order.status)` (`status === 'pending'`). Nếu hợp lệ, trong transaction cập nhật `status = 'cancelled'`, cộng hoàn lại `stock` vào `product_variants`, ghi nhận hoàn tiền nếu đã thanh toán và **hoàn lượt dùng mã giảm giá** (nếu có). Nếu đơn đang giao hoặc đã hoàn thành thì từ chối.

### FR-09: Thống kê doanh thu (US09 — Admin)
- **Báo cáo thống kê (`GET /api/admin/stats`):** Trả về:
  - Tổng doanh thu từ các đơn không bị hủy (`status != 'cancelled'`).
  - Số lượng đơn hàng theo từng trạng thái (`pending`, `shipping`, `delivered`, `cancelled`).
  - Top sản phẩm bán chạy theo số lượng và doanh thu.

### FR-10: Danh sách yêu thích — Wishlist (US10)
- Yêu cầu đăng nhập. `GET /api/wishlist` liệt kê sản phẩm đã lưu kèm giá, điểm đánh giá thật và tình trạng còn hàng; `POST /api/wishlist/:productId` thêm, `DELETE /api/wishlist/:productId` bỏ, `POST /api/wishlist/:productId/toggle` bật/tắt (nút trái tim trên thẻ sản phẩm và trang chi tiết).
- Ràng buộc `PRIMARY KEY (user_id, product_id)` trong `wishlist_items`: mỗi khách lưu một sản phẩm tối đa một lần, danh sách tách riêng theo tài khoản. Sản phẩm không tồn tại/đã ẩn → 404.

### FR-11: Đánh giá sản phẩm từ khách đã mua (US11)
- `GET /api/products/:id/reviews` (công khai): danh sách đánh giá, điểm trung bình, tổng số, phân bố 1–5 sao, `canReview` và `myReview` của người đang đăng nhập.
- `POST /api/products/:id/reviews` (đăng nhập): chỉ khách có đơn `delivered` chứa sản phẩm mới được đánh giá (sao 1–5, nhận xét tối đa 1000 ký tự); mỗi khách một đánh giá/sản phẩm (`UNIQUE(user_id, product_id)`), gửi lại là cập nhật. `DELETE /api/products/:id/reviews/me` xóa đánh giá của mình; admin xóa đánh giá vi phạm qua `DELETE /api/admin/reviews/:id`.
- Đánh giá hiển thị nhãn "Đã mua hàng"; điểm sao trên thẻ sản phẩm/chi tiết tính trực tiếp từ `product_reviews`.

### FR-12: Mã giảm giá (US12)
- Khách: `GET /api/coupons` xem mã đang chạy; `POST /api/coupons/validate` kiểm tra mã theo **tạm tính giỏ hàng phía server** (client không tự khai số tiền giảm) và trả số tiền được giảm để hiển thị tại checkout. Đặt hàng kèm `couponCode` thì mã được kiểm tra lại và trừ lượt trong cùng transaction tạo đơn.
- Quy tắc mã (`coupons`): giảm theo `%` (tối đa 90%) hoặc số tiền cố định; đơn tối thiểu (`min_subtotal`); giảm tối đa (`max_discount`); thời gian hiệu lực (`starts_at`/`expires_at`); giới hạn tổng lượt (`usage_limit`, 0 = không giới hạn) và lượt/khách (`per_user_limit`); bật/tắt (`is_active`). Số tiền giảm trừ vào tạm tính trước phí vận chuyển và không vượt tạm tính.
- Mỗi lần dùng ghi một dòng `coupon_redemptions` (`used`); hủy đơn chuyển thành `released` và hoàn lượt. Mã mẫu khi seed: `WELCOME10` (10%, đơn từ 500.000₫, tối đa 200.000₫), `SALE15` (15%, đơn từ 1.500.000₫, tối đa 300.000₫), `GIAM50K` (50.000₫, đơn từ 1.000.000₫).
- Admin: `GET/POST /api/admin/coupons`, `PUT /api/admin/coupons/:id`, `PATCH /api/admin/coupons/:id/toggle` (tab "Mã giảm giá" trong trang quản trị); khách thường gọi các API này bị trả 403.

> **Ánh xạ US13:** thanh toán đa phương thức thuộc FR-05, OTP thuộc FR-01 — không tách FR-13 riêng để tránh trùng đặc tả. US14 (thu tiền thật qua cổng) là **Won't**: thẻ/ví hiện ở chế độ thử nghiệm, không có API/webhook của cổng thanh toán.

---

## 2. Yêu cầu phi chức năng (Non-Functional Requirements — có số đo)

| Nhóm | Mã | Yêu cầu chi tiết & Ngưỡng đo lường |
|---|---|---|
| **Hiệu năng** | NFR-01 | **Mục tiêu chưa đo tải thật:** trang danh sách sản phẩm (`/products` và `GET /api/products`) phản hồi và tải xong trong **< 2 giây** với **100 người dùng đồng thời**. Nhóm chưa chạy kiểm thử tải 100 người dùng nên không khẳng định đã đạt. |
| **Bảo mật** | NFR-02 | Mật khẩu người dùng bắt buộc băm bằng **bcrypt** (salt rounds ≥ 10), tuyệt đối không lưu plaintext. |
| **Bảo mật** | NFR-03 | Phiên đăng nhập (`session`) tự động hết hạn sau **30 phút** không hoạt động (`maxAge: 30 * 60 * 1000`). |
| **Bảo mật** | NFR-04 | Toàn bộ truy vấn SQLite sử dụng **truy vấn tham số hóa** (`?` placeholders) để chống SQL Injection. |
| **Bảo mật** | NFR-05 | Các endpoint `/api/admin/*` và trang `/admin` chỉ cho phép người dùng có `role === 'admin'` truy cập (trả 401/403 với khách hoặc chưa đăng nhập). |
| **Khả dụng** | NFR-06 | **Mục tiêu chưa đo:** uptime **≥ 99%** trong khung giờ **07:00 – 23:00**. Gói Render free ngủ khi không có truy cập và chưa có URL deploy công khai trong gói nộp, nên hiện tại không khẳng định đạt NFR này. |
| **Chất lượng mã** | NFR-07 | Độ phủ **Unit Test tầng nghiệp vụ (`src/services/`) đạt ≥ 70%** (đo bằng `jest --coverage`). |
| **Tương thích** | NFR-08 | Giao diện hiển thị đúng trên các trình duyệt **Chrome, Microsoft Edge, Firefox** phiên bản mới nhất; thiết kế **responsive từ độ rộng ≥ 360px** (mobile) đến desktop. |
| **Bảo trì** | NFR-09 | Kiến trúc tách lớp MVC + Service/Repository cho phép **thêm một phương thức thanh toán mới mà sửa không quá 2 file** (ví dụ `OrderService.js` và `OrderController.js`/view). |
| **Bảo mật** | NFR-10 | OTP lưu dạng hash, hết hạn 5 phút, tối đa 5 lần nhập sai; số thẻ/CVV không được lưu ở bất kỳ đâu (chỉ hãng thẻ + 4 số cuối). |
| **Toàn vẹn** | NFR-11 | Đặt/hủy đơn, trừ/hoàn kho và trừ/hoàn lượt mã giảm giá thực thi trong **một transaction**; request song song không gây âm kho, hoàn kho hai lần hay dùng mã vượt giới hạn. Đơn chưa thanh toán quá hạn tự hủy và hoàn kho/mã (xem FR-05). |
| **Bảo mật** | NFR-12 | Mọi request thay đổi trạng thái tới `/api/*` (POST/PUT/PATCH/DELETE) phải kèm **CSRF token** theo cơ chế double-submit cookie: header `x-csrf-token` khớp cookie `csrfToken` do server đặt; thiếu hoặc sai token bị trả **HTTP 403**. |
| **Bảo mật** | NFR-13 | Đăng ký và quên mật khẩu bị **giới hạn tần suất theo địa chỉ IP**: tối đa **10 lần/15 phút/IP** cho mỗi endpoint; vượt ngưỡng bị trả **HTTP 429** kèm `Retry-After`. |

---

## 3. Tiêu chí chấp nhận (Given – When – Then) cho US01–US13

### US01: Đăng ký / Đăng nhập
1. **Cho trước** khách hàng chưa có tài khoản với email `an@example.com`, **khi** gửi thông tin đăng ký hợp lệ (`email`, `username`, `password`, `fullname`), **thì** hệ thống tạo bản ghi trong `users` với mật khẩu đã băm `bcrypt` và `role = 'customer'`, trả về HTTP 201.
2. **Cho trước** email hoặc username đã tồn tại trong `users`, **khi** khách đăng ký trùng, **thì** hệ thống từ chối với HTTP 400/409 và không tạo tài khoản mới.
3. **Cho trước** tài khoản hợp lệ đã đăng ký, **khi** nhập đúng username và mật khẩu để đăng nhập, **thì** hệ thống tạo session có thời hạn 30 phút và chuyển hướng về trang chủ.

### US02: Xem / Tìm / Lọc giày
1. **Cho trước** cơ sở dữ liệu có 5 đôi Nike và 3 đôi Adidas đang `is_active = 1`, **khi** khách chọn bộ lọc hãng `Nike`, **thì** hệ thống chỉ trả về 5 đôi Nike trong thời gian < 2 giây.
2. **Cho trước** sản phẩm có biến thể size `42` với `stock = 0` và sản phẩm khác có size `42` với `stock = 3`, **khi** khách lọc theo `size = 42`, **thì** hệ thống chỉ hiển thị sản phẩm còn `stock > 0` ở size 42.

### US03: Xem chi tiết giày
1. **Cho trước** sản phẩm `Nike Air` có biến thể size `42`, màu `Trắng` với `stock = 3`, **khi** khách mở trang chi tiết và chọn size `42` – màu `Trắng`, **thì** giao diện hiển thị `"Còn 3 sản phẩm"` và cho phép thêm vào giỏ.
2. **Cho trước** biến thể size `40` – màu `Đen` có `stock = 0`, **khi** khách chọn biến thể này, **thì** hệ thống hiển thị `"Hết hàng"` và vô hiệu hóa nút thêm vào giỏ.

### US04: Thêm giày vào giỏ hàng
1. **Cho trước** khách đã đăng nhập và biến thể size `42` còn `stock = 5`, **khi** khách thêm `2` đôi vào giỏ hàng, **thì** hệ thống lưu vào `cart_items` với `quantity = 2` và trả về giỏ hàng cập nhật.
2. **Cho trước** giỏ đã có `2` đôi biến thể size `42` (tồn kho `5`), **khi** khách thêm tiếp `4` đôi cùng biến thể, **thì** tổng `6 > 5`, hệ thống từ chối và giữ nguyên số lượng `2` trong giỏ.

### US05: Đặt hàng với địa chỉ giao
1. **Cho trước** giỏ có `Nike Air` size `42 × 1` và tồn kho size `42` còn `3`, **khi** khách nhập đủ địa chỉ giao và bấm đặt hàng, **thì** hệ thống tạo đơn `"Chờ xác nhận"` (`status = 'pending'`), trừ tồn kho còn `2` và làm trống giỏ hàng.
2. **Cho trước** tồn kho size `42` còn `1`, **khi** khách đặt `2` đôi, **thì** hệ thống từ chối đặt hàng và báo `"Không đủ hàng"`.
3. **Cho trước** giỏ hàng trống, **khi** khách bấm đặt hàng, **thì** hệ thống từ chối và báo `"Giỏ hàng trống"`.

### US06: Quản lý sản phẩm và tồn kho (Admin)
1. **Cho trước** người dùng đăng nhập với `role = 'admin'`, **khi** thêm sản phẩm mới kèm biến thể size `41` (`stock = 10`), **thì** sản phẩm xuất hiện trên danh sách cửa hàng với `is_active = 1`.
2. **Cho trước** người dùng đăng nhập với `role = 'customer'`, **khi** gọi API thêm/sửa/ẩn sản phẩm, **thì** hệ thống từ chối với HTTP 403.
3. **Cho trước** admin cập nhật `stock` của biến thể size `41` thành `-1`, **khi** lưu thay đổi, **thì** hệ thống từ chối do vi phạm ràng buộc `stock >= 0`.

### US07: Xem và đổi trạng thái đơn hàng (Admin)
1. **Cho trước** đơn hàng có trạng thái `"Chờ xác nhận"` (`pending`), **khi** quản trị xác nhận giao hàng, **thì** trạng thái đơn chuyển thành `"Đang giao"` (`shipping`).
2. **Cho trước** đơn hàng có trạng thái `"Đang giao"` (`shipping`), **khi** quản trị xác nhận hoàn tất, **thì** trạng thái đơn chuyển thành `"Hoàn thành"` (`delivered`).
3. **Cho trước** đơn hàng có trạng thái `"Hoàn thành"` (`delivered`), **khi** quản trị chuyển về `"Chờ xác nhận"` (`pending`), **thì** hệ thống từ chối và báo `"Chuyển trạng thái không hợp lệ"`.

### US08: Xem lịch sử đơn và hủy đơn chưa giao
1. **Cho trước** khách có đơn ở trạng thái `"Chờ xác nhận"` (`pending`) gồm `2` đôi size `42` (tồn kho hiện tại `3`), **khi** khách bấm hủy đơn, **thì** đơn chuyển thành `"Đã hủy"` (`cancelled`) và tồn kho size `42` được hoàn lại thành `5`.
2. **Cho trước** khách có đơn ở trạng thái `"Đang giao"` (`shipping`), **khi** khách bấm hủy đơn, **thì** hệ thống từ chối hủy và giữ nguyên trạng thái `"Đang giao"`.

### US09: Xem thống kê doanh thu (Admin)
1. **Cho trước** hệ thống có 2 đơn `"Hoàn thành"` (tổng 3.000.000đ), 1 đơn `"Chờ xác nhận"` (1.000.000đ) và 1 đơn `"Đã hủy"` (500.000đ), **khi** quản trị mở trang thống kê, **thì** tổng doanh thu hiển thị là `4.000.000đ` (không tính đơn đã hủy) kèm số lượng đơn theo từng trạng thái.

### US10: Danh sách yêu thích
1. **Cho trước** khách đã đăng nhập, **khi** bấm trái tim trên thẻ sản phẩm, **thì** sản phẩm vào wishlist của khách và badge trái tim trên header tăng; bấm lại thì bỏ khỏi danh sách.
2. **Cho trước** khách chưa đăng nhập, **khi** gọi `GET /api/wishlist`, **thì** hệ thống trả 401.

### US11: Đánh giá sản phẩm đã mua
1. **Cho trước** khách có đơn `delivered` chứa sản phẩm, **khi** gửi đánh giá 5 sao kèm nhận xét, **thì** đánh giá hiển thị với nhãn "Đã mua hàng" và điểm trung bình của sản phẩm cập nhật theo.
2. **Cho trước** khách chưa từng nhận sản phẩm, **khi** gửi đánh giá, **thì** hệ thống từ chối 403 và không lưu đánh giá.

### US12: Mã giảm giá
1. **Cho trước** giỏ hàng tạm tính 900.000₫, **khi** khách áp dụng `WELCOME10` và đặt hàng giao nhanh, **thì** đơn ghi `discount_amount = 90.000₫`, tổng thanh toán `900.000 − 90.000 + 30.000 = 840.000₫`.
2. **Cho trước** khách đã dùng `WELCOME10` cho một đơn đang chờ, **khi** đặt đơn thứ hai với cùng mã, **thì** hệ thống từ chối; sau khi hủy đơn đầu, mã dùng lại được.
3. **Cho trước** mã đã hết hạn hoặc hết lượt, **khi** khách áp dụng tại checkout, **thì** hệ thống báo lỗi rõ ràng và không tạo đơn.

### US13: Thanh toán đa phương thức & OTP
1. **Cho trước** khách chọn chuyển khoản, **khi** đặt hàng thành công, **thì** hệ thống hiện mã VietQR đúng số tiền và nội dung `AESHOP<mã đơn>`; khách xác nhận đã chuyển khoản, admin xác nhận đã nhận tiền thì đơn mới được giao.
2. **Cho trước** khách đăng nhập đúng mật khẩu, **khi** chưa nhập OTP email, **thì** chưa vào được hệ thống; nhập sai OTP quá 5 lần thì mã bị khóa.
3. **Cho trước** khách thanh toán bằng thẻ thử bị từ chối, **khi** bấm đặt hàng, **thì** hệ thống trả HTTP 402, không tạo đơn, tồn kho/mã giảm giá/giỏ hàng giữ nguyên.
4. **Cho trước** đơn ví/chuyển khoản chưa thanh toán quá 30 phút, **khi** hệ thống rà soát hết hạn, **thì** đơn tự hủy, tồn kho và lượt mã giảm giá được hoàn lại.
