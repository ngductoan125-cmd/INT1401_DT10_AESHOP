# Chương 3: Thiết kế hệ thống & Mô hình hóa UML (Câu 4)

> **Hệ thống:** Website bán giày trực tuyến (**AESHOP**)  
> **Kiến trúc:** Phân tầng MVC (`views/` → `controllers/` → `services/` → `repositories/` → `models/` & SQLite)  
> **Tính nhất quán:** Tên lớp, thuộc tính và phương thức trong chương này được rà soát đối chiếu với `src/config/db.js` và mã nguồn thực tế của bản v8 đã sửa. Sơ đồ là bản rút gọn phục vụ trình bày (không liệt kê mọi phương thức phụ); khi có khác biệt, mã nguồn là chuẩn.

---

## 1. Kiến trúc phân tầng MVC

Hệ thống tổ chức mã nguồn theo mô hình phân tầng rõ ràng:

```text
src/
├── config/
│   └── db.js              # Kết nối SQLite, DatabaseWrapper, withTransaction(), initSchema()
├── models/                # Thực thể dữ liệu: User, Product, ProductVariant, Cart, CartItem, Order, OrderItem
├── repositories/          # Truy vấn SQLite tham số hóa (CartRepository, OrderRepository, ProductRepository, UserRepository)
├── services/              # Logic nghiệp vụ (AuthService/OtpService, ProductService, OrderService, PaymentService, ShopFeaturesService: wishlist/đánh giá/mã giảm giá)
├── controllers/           # Nhận HTTP Request, kiểm tra session/input, gọi Service/Repository, trả JSON/View (OrderController, CartController, ...)
├── routes/                # Định tuyến Express (/api/auth, /api/products, /api/cart, /api/orders, /api/wishlist, /api/coupons, /api/admin, viewRoutes)
└── views/                 # Giao diện EJS (index, products, product-detail, login, register, otp, forgot-password, checkout, profile, admin, info)
```

- **Tầng View (`views/` + `public/assets/js/`):** Hiển thị giao diện EJS responsive (≥ 360px) và gọi API qua `fetch`.
- **Tầng Controller (`controllers/`):** Điều phối request/response, xác thực `req.session.user` và phân quyền `role`.
- **Tầng Service (`services/`):** Chứa toàn bộ quy tắc nghiệp vụ cốt lõi, độc lập với Express để dễ viết Unit Test và TDD.
- **Tầng Repository (`repositories/`):** Đóng gói các câu lệnh SQLite (`get`, `all`, `run`, `withTransaction`).
- **Tầng Model (`models/`):** Ánh xạ cấu trúc bảng từ `src/config/db.js`.

---

## 2. Danh sách Use Case & Đặc tả chi tiết

### 2.1. Danh sách Use Case

| Mã UC | Tên Use Case | Tác nhân chính | Mô tả ngắn |
|---|---|---|---|
| UC01 | Đăng nhập / Đăng ký | Customer, Admin | Xác thực tài khoản, tạo session 30 phút. |
| UC02 | Xem / Tìm / Lọc sản phẩm | Customer | Duyệt danh sách giày, lọc theo hãng, giá, size, xem chi tiết tồn kho. |
| UC03 | Quản lý giỏ hàng | Customer | Thêm, sửa số lượng, xóa sản phẩm theo biến thể `(size, color)`. |
| **UC04** | **Đặt hàng** | Customer | Kiểm tra tồn kho, tính tổng tiền, tạo đơn đa phương thức thanh toán (COD/chuyển khoản/thẻ/ví thử nghiệm) và trừ tồn kho trong transaction. |
| UC05 | Quản lý sản phẩm & tồn kho | Admin | Thêm, sửa, ẩn (`is_active`) sản phẩm và cập nhật `stock` theo size/màu. |
| **UC06** | **Xử lý đơn hàng** | Admin | Xem danh sách đơn và chuyển trạng thái đơn hợp lệ. |
| UC07 | Xem lịch sử & Hủy đơn | Customer | Xem đơn đã đặt; hủy đơn đang ở trạng thái `pending` và hoàn kho. |
| UC08 | Thống kê doanh thu | Admin | Xem tổng doanh thu (trừ đơn hủy), số đơn theo trạng thái, top bán chạy. |
| UC09 | Xác thực OTP & hồ sơ | Customer, Admin | OTP email khi đăng ký/đăng nhập/quên mật khẩu; sửa hồ sơ. |
| UC10 | Quản lý wishlist | Customer | Lưu/bỏ sản phẩm yêu thích, xem danh sách trong hồ sơ. |
| UC11 | Đánh giá sản phẩm đã mua | Customer | Chấm sao + nhận xét sau khi đơn giao thành công; xem điểm trung bình. |
| UC12 | Dùng & quản lý mã giảm giá | Customer, Admin | Khách áp mã tại checkout; admin tạo/sửa/bật/tắt mã và theo dõi lượt dùng. |

---

### 2.2. Đặc tả Use Case 1: Đặt hàng (UC04)

- **Tên Use Case:** Đặt hàng (Place Order — COD/chuyển khoản QR/thẻ/ví, có thể kèm mã giảm giá)
- **Tác nhân:** Khách hàng (`Customer`)
- **Tiền điều kiện:** Khách hàng đã đăng nhập (`req.session.user` hợp lệ) và đang ở trang `/checkout`.
- **Hậu điều kiện:**
  - *Thành công:* Đơn hàng mới được tạo trong `orders` với `status = 'pending'`, `payment_method` theo lựa chọn của khách (`cod`/`bank_transfer`/`card`/`momo`/`zalopay`/`vnpay`) và `payment_status` tương ứng (`unpaid` với COD/chuyển khoản/ví, `paid` với thẻ thử nghiệm được duyệt); chi tiết lưu trong `order_items`; `product_variants.stock` bị trừ tương ứng; `cart_items` của khách được xóa sạch.
  - *Thất bại:* Transaction rollback toàn bộ, tồn kho và giỏ hàng giữ nguyên.
- **Luồng sự kiện chính (Main Flow):**
  1. Khách hàng xem lại giỏ hàng trên `/checkout`, nhập `shippingName`, `shippingPhone`, `shippingAddress`, `shippingMethod`, `notes` và bấm **Đặt hàng**.
  2. `OrderController` nhận `POST /api/orders`, gọi `OrderService.placeOrder(userId, orderInput)`.
  3. `OrderService` mở transaction (`db.withTransaction`), lấy danh sách `CartItem` từ `OrderRepository` / `CartRepository`.
  4. `OrderService.validateOrder()` kiểm tra giỏ hàng không rỗng và đủ thông tin giao hàng.
  5. `OrderService.checkStock()` kiểm tra `quantity <= variant.stock` cho từng sản phẩm trong giỏ.
  6. Nếu có mã giảm giá, `ShopFeaturesService.checkCoupon()` kiểm tra mã theo tạm tính phía server (hạn, đơn tối thiểu, lượt dùng) ngay trong transaction.
  7. `OrderService.calculateTotal()` tính `subtotal`, `discountAmount`, `shippingFee`, `total`.
  8. `OrderRepository.createOrder()` tạo bản ghi `orders` (kèm `subtotal_amount`, `coupon_code`, `discount_amount`, `payment_method`, `payment_status`), `createOrderItem()` chèn `order_items`, `decrementVariantStock()` trừ `product_variants.stock`, ghi `coupon_redemptions` + tăng lượt dùng mã và `CartRepository.clearCart()` xóa `cart_items`.
  9. Hệ thống commit transaction và trả về HTTP 201 cùng thông tin đơn hàng.
- **Luồng ngoại lệ (Exception Flows):**
  - *E1 (Giỏ hàng trống):* Bước 4 phát hiện `items.length === 0` → trả HTTP 400 `"Giỏ hàng trống"`.
  - *E2 (Không đủ hàng):* Bước 5 phát hiện có biến thể `quantity > stock` → rollback, trả HTTP 400 `"Không đủ hàng"`.
  - *E3 (Mã giảm giá không hợp lệ):* Mã hết hạn/hết lượt/chưa đạt đơn tối thiểu → rollback, trả HTTP 400 kèm lý do, giỏ hàng giữ nguyên.
  - *E4 (Thẻ thử nghiệm bị từ chối):* Hệ thống trả HTTP 402, **không tạo đơn**, không trừ tồn kho, không tiêu mã giảm giá, giỏ hàng giữ nguyên để khách sửa thông tin thẻ hoặc chọn phương thức khác.
  - *E5 (Đơn chưa thanh toán quá hạn):* Đơn không phải COD còn `unpaid`/`failed` quá 30 phút tự chuyển `cancelled`, hoàn tồn kho và lượt mã giảm giá (`OrderService.expireUnpaidOrders()`).

---

### 2.3. Đặc tả Use Case 2: Xử lý đơn hàng (UC06)

- **Tên Use Case:** Xử lý đơn hàng (Update Order Status)
- **Tác nhân:** Quản trị viên (`Admin`)
- **Tiền điều kiện:** Quản trị viên đã đăng nhập với `role === 'admin'`.
- **Hậu điều kiện:** Trạng thái đơn hàng trong `orders` được cập nhật hợp lệ và lưu `updated_at`.
- **Luồng sự kiện chính:**
  1. Quản trị viên mở trang `/admin`, xem danh sách đơn hàng từ `GET /api/admin/orders`.
  2. Quản trị viên chọn đơn hàng cần xử lý và chọn trạng thái mới (`shipping` hoặc `delivered` hoặc `cancelled`).
  3. `OrderController` nhận `PATCH /api/admin/orders/:id/status`, gọi `OrderService.updateOrderStatus(orderId, nextStatus)`.
  4. `OrderService` lấy đơn hiện tại từ `OrderRepository` và gọi `canTransitionStatus(currentStatus, nextStatus)`.
  5. Chuyển trạng thái hợp lệ (`pending -> shipping`, `shipping -> delivered`, `pending -> cancelled` kèm hoàn kho) → `OrderRepository` cập nhật `orders.status`.
  6. Hệ thống trả về HTTP 200 cùng thông tin đơn đã cập nhật.
- **Luồng ngoại lệ:**
  - *E1 (Chuyển trạng thái không hợp lệ):* Ví dụ đơn đang `delivered` (*Hoàn thành*) nhưng chọn chuyển về `pending` (*Chờ xác nhận*) → `canTransitionStatus()` trả về `false` → hệ thống từ chối HTTP 400 `"Chuyển trạng thái không hợp lệ"`.

---

## 3. Các sơ đồ UML (PlantUML)

### 3.1. Use Case Diagram

```plantuml
@startuml
left to right direction
actor "Khách hàng\n(Customer)" as Customer
actor "Quản trị viên\n(Admin)" as Admin

rectangle "Hệ thống Web Bán Giày (AESHOP)" {
  usecase "UC01: Đăng nhập / Đăng ký" as UC01
  usecase "UC02: Xem / Tìm / Lọc sản phẩm" as UC02
  usecase "UC03: Quản lý giỏ hàng" as UC03
  usecase "UC04: Đặt hàng" as UC04
  usecase "UC05: Quản lý sản phẩm & tồn kho" as UC05
  usecase "UC06: Xử lý đơn hàng" as UC06
  usecase "UC07: Xem lịch sử & Hủy đơn" as UC07
  usecase "UC08: Thống kê doanh thu" as UC08
  usecase "UC09: Xác thực OTP & hồ sơ" as UC09
  usecase "UC10: Wishlist" as UC10
  usecase "UC11: Đánh giá đã mua" as UC11
  usecase "UC12: Mã giảm giá" as UC12
}

Customer --> UC01
Customer --> UC02
Customer --> UC03
Customer --> UC04
Customer --> UC07
Customer --> UC09
Customer --> UC10
Customer --> UC11
Customer --> UC12

Admin --> UC01
Admin --> UC05
Admin --> UC06
Admin --> UC08
Admin --> UC12

UC04 .> UC03 : <<include>>
UC04 .> UC12 : <<extend>>
@enduml
```

---

### 3.2. Activity Diagram: "Đặt hàng"

```plantuml
@startuml
start
:Khách hàng xem giỏ hàng (/checkout);
:Nhập thông tin giao hàng\n(shipping_name, shipping_phone, shipping_address);
:Bấm "Đặt hàng" (POST /api/orders);

if (Giỏ hàng trống?) then (Có)
  :Trả lỗi "Giỏ hàng trống" (400);
  stop
else (Không)
  :Bắt đầu SQLite Transaction;
  :Kiểm tra tồn kho từng ProductVariant\n(checkStock);
  if (Đủ tồn kho?) then (Không)
    :Rollback Transaction;
    :Trả lỗi "Không đủ hàng" (400);
    stop
  else (Có)
    :Kiểm tra mã giảm giá nếu có\n(checkCoupon theo tạm tính server);
    :Tính tổng tiền (calculateTotal);
    :Tạo Order (status = 'pending', payment_method/payment_status, coupon_code, discount_amount);
    :Tạo các OrderItem;
    :Trừ stock trong product_variants;
    :Ghi coupon_redemptions + tăng lượt dùng mã;
    :Xóa sạch cart_items của khách;
    :Commit Transaction;
    :Thông báo đặt hàng thành công (201);
    stop
  endif
endif
@enduml
```

---

### 3.3. Class Diagram

```plantuml
@startuml
skinparam classAttributeIconSize 0

class User {
  +id: int
  +email: string
  +username: string
  +password_hash: string
  +fullname: string
  +phone: string
  +address: string
  +province: string
  +district: string
  +ward: string
  +dob: string
  +gender: string
  +email_verified: int
  +role: string
  +created_at: string
  +updated_at: string
  +fullAddress()
  +toSessionUser()
}

class Product {
  +id: string
  +name: string
  +brand: string
  +price: int
  +discount: int
  +final_price: int
  +image: string
  +description: string
  +rating: float
  +reviews: int
  +is_active: int
}

class ProductVariant {
  +id: int
  +product_id: string
  +size: int
  +color: string
  +stock: int
}

class Cart {
  +id: int
  +user_id: int
  +created_at: string
  +updated_at: string
}

class CartItem {
  +id: int
  +cart_id: int
  +variant_id: int
  +quantity: int
}

class Order {
  +id: int
  +user_id: int
  +status: string
  +shipping_name: string
  +shipping_phone: string
  +shipping_address: string
  +shipping_method: string
  +payment_method: string
  +payment_status: string
  +payment_detail: string
  +payment_note: string
  +paid_at: string
  +shipping_fee: int
  +subtotal_amount: int
  +coupon_code: string
  +discount_amount: int
  +total_amount: int
  +notes: string
  +created_at: string
  +updated_at: string
}

class OrderItem {
  +id: int
  +order_id: int
  +product_id: string
  +variant_id: int
  +product_name: string
  +size: int
  +color: string
  +unit_price: int
  +quantity: int
}

class WishlistItem {
  +user_id: int
  +product_id: string
  +created_at: string
}

class ProductReview {
  +id: int
  +user_id: int
  +product_id: string
  +order_id: int
  +rating: int
  +comment: string
  +created_at: string
  +updated_at: string
}

class Coupon {
  +id: int
  +code: string
  +description: string
  +discount_type: string
  +discount_value: int
  +min_subtotal: int
  +max_discount: int
  +usage_limit: int
  +used_count: int
  +per_user_limit: int
  +starts_at: string
  +expires_at: string
  +is_active: int
}

class CouponRedemption {
  +id: int
  +coupon_id: int
  +user_id: int
  +order_id: int
  +discount_amount: int
  +status: string
}

class ShopFeaturesService {
  +listWishlist(userId)
  +toggleWishlist(userId, productId)
  +listReviews(productId, currentUser)
  +upsertReview(user, productId, input)
  +checkCoupon(db, input)
  +redeemCoupon(tx, input)
  +releaseCouponForOrder(tx, orderId)
}

class OrderController {
  +placeOrder(req, res)
  +getMyOrders(req, res)
  +cancelOrder(req, res)
  +getAllOrders(req, res)
  +updateOrderStatus(req, res)
  +getOrderDetail(req, res)
  +confirmPayment(req, res)
  +payByCard(req, res)
  +updatePaymentStatus(req, res)
  +getPaymentConfig(req, res)
  +getAdminStats(req, res)
}

class OrderService {
  +checkStock(items, variantStockMap)
  +calculateTotal(items, options)
  +validateOrder(orderInput)
  +canTransitionStatus(currentStatus, nextStatus)
  +canCancelOrder(status)
  +expireUnpaidOrders(ttlMinutes)
  +placeOrder(userId, orderInput)
  +getMyOrders(userId)
  +cancelOrder(orderId, userId)
  +confirmPaymentByCustomer(orderId, userId)
  +payOrderByCard(orderId, userId, card)
  +updatePaymentStatus(orderId, nextStatus)
  +getAllOrders(filters)
  +updateOrderStatus(orderId, nextStatus)
  +getAdminStats()
}

class OrderRepository {
  +createOrder(orderData, tx)
  +createOrderItem(itemData, tx)
  +decrementVariantStock(variantId, quantity, tx)
  +restoreVariantStock(variantId, quantity, tx)
  +findOrderById(orderId, tx)
  +findOrdersByUserId(userId, tx)
  +findExpiredUnpaidOrderIds(ttlMinutes, tx)
  +findAllOrders(filters, tx)
  +updateOrderStatus(orderId, status, tx)
  +updatePayment(orderId, payment, tx)
  +getStats(tx)
}

User "1" -- "0..1" Cart
Cart "1" *-- "0..*" CartItem
Product "1" *-- "1..*" ProductVariant
ProductVariant "1" -- "0..*" CartItem
User "1" -- "0..*" Order
Order "1" *-- "1..*" OrderItem
ProductVariant "1" -- "0..*" OrderItem
User "1" -- "0..*" WishlistItem
Product "1" -- "0..*" WishlistItem
User "1" -- "0..*" ProductReview
Product "1" -- "0..*" ProductReview
Order "1" -- "0..*" ProductReview
Coupon "1" -- "0..*" CouponRedemption
Order "1" -- "0..1" CouponRedemption
User "1" -- "0..*" CouponRedemption

OrderController --> OrderService
OrderService --> OrderRepository
OrderService --> ShopFeaturesService
OrderRepository ..> Order
OrderRepository ..> OrderItem
OrderRepository ..> ProductVariant
@enduml
```

---

### 3.4. Sequence Diagram 1: "Đặt hàng"

```plantuml
@startuml
actor Customer
participant "View (/checkout)" as View
participant "OrderController" as Controller
participant "OrderService" as Service
participant "OrderRepository" as Repo
database "SQLite DB" as DB

Customer -> View : Nhập địa chỉ & bấm "Đặt hàng"
View -> Controller : POST /api/orders
Controller -> Service : placeOrder(userId, orderInput)
Service -> DB : BEGIN TRANSACTION
Service -> Repo : CartRepository.getCartWithItems(userId, tx)
Repo -> DB : SELECT cart_items JOIN product_variants
DB --> Repo : items[]
Repo --> Service : items[]

Service -> Service : validateOrder(items, shippingInfo)
alt Giỏ hàng trống
  Service --> Controller : Error("Giỏ hàng trống")
  Controller --> View : 400 Bad Request
else Giỏ hàng có sản phẩm
  Service -> Service : checkStock(items, variantStockMap)
  alt Không đủ hàng
    Service -> DB : ROLLBACK
    Service --> Controller : Error("Không đủ hàng")
    Controller --> View : 400 Bad Request
  else Đủ hàng
    Service -> Service : checkCoupon(code, subtotal) nếu có mã
    Service -> Service : calculateTotal(items, options)
    Service -> Repo : createOrder(orderData, tx) + createOrderItem(...)
    Repo -> DB : INSERT INTO orders (status='pending')
    Repo -> DB : INSERT INTO order_items
    Repo -> DB : UPDATE product_variants SET stock = stock - qty
    Repo -> DB : INSERT coupon_redemptions + UPDATE coupons used_count
    Service -> Repo : CartRepository.clearCart(cartId, tx)
    Service -> DB : COMMIT
    Service --> Controller : order
    Controller --> View : 201 Created (order)
  end
end
@enduml
```

---

### 3.5. Sequence Diagram 2: "Cập nhật trạng thái đơn"

```plantuml
@startuml
actor Admin
participant "View (/admin)" as View
participant "OrderController" as Controller
participant "OrderService" as Service
participant "OrderRepository" as Repo
database "SQLite DB" as DB

Admin -> View : Chọn trạng thái mới cho đơn #id
View -> Controller : PATCH /api/admin/orders/:id/status
Controller -> Service : updateOrderStatus(orderId, nextStatus)
Service -> Repo : findOrderById(orderId, tx)
Repo -> DB : SELECT * FROM orders WHERE id = ?
DB --> Repo : order
Repo --> Service : order

Service -> Service : canTransitionStatus(order.status, nextStatus)
alt Chuyển trạng thái không hợp lệ
  Service --> Controller : Error("Chuyển trạng thái không hợp lệ")
  Controller --> View : 400 Bad Request
else Hợp lệ
  Service -> Repo : updateOrderStatus(orderId, nextStatus, tx)
  Repo -> DB : UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?
  DB --> Repo : updatedOrder
  Repo --> Service : updatedOrder
  Service --> Controller : updatedOrder
  Controller --> View : 200 OK (updatedOrder)
end
@enduml
```

---

### 3.6. Sequence Diagram 3: "Đăng nhập với OTP email" (UC09)

```mermaid
sequenceDiagram
    actor Customer
    participant View as View (/login, /otp)
    participant Controller as AuthController
    participant Auth as AuthService
    participant Otp as OtpService
    participant Mail as MailService (SMTP)
    database DB as SQLite DB

    Customer->>View: Nhập email/username + mật khẩu
    View->>Controller: POST /api/auth/login
    Controller->>Auth: login(input)
    Auth->>DB: Tìm user, kiểm tra bcrypt + throttle đăng nhập sai
    alt Sai mật khẩu / bị khóa tạm
        Auth-->>View: 401/429, không tạo session
    else Đúng mật khẩu
        Auth->>Otp: issue(email, 'login')
        Otp->>DB: Lưu HMAC của mã 6 số (hết hạn 5 phút, tối đa 5 lần thử)
        Otp->>Mail: Gửi mã OTP qua email (local chưa có SMTP: in [DEV OTP] ở console)
        Auth-->>View: Yêu cầu nhập OTP (chưa đăng nhập)
        Customer->>View: Nhập mã OTP
        View->>Controller: POST /api/auth/otp/verify
        Controller->>Auth: verifyOtp({email, purpose, code})
        Auth->>Otp: verify(email, 'login', code)
        alt Mã đúng, còn hạn, chưa dùng
            Otp->>DB: Đánh dấu mã đã dùng (một lần)
            Auth-->>View: Tạo session 30 phút (regenerate chống fixation)
        else Mã sai/hết hạn/quá 5 lần
            Auth-->>View: 400, mã bị khóa nếu quá số lần thử
        end
    end
```

### 3.7. Sequence Diagram 4: "Thanh toán & hết hạn đơn chưa thanh toán" (UC04/UC06)

> Thẻ và ví MoMo/ZaloPay/VNPay ở **chế độ thử nghiệm**: không gọi API cổng thanh toán, không webhook, không chữ ký callback (thu tiền thật là US14 — Won't). Chuyển khoản dùng mã VietQR thật khi đã cấu hình tài khoản ngân hàng qua biến môi trường; đối soát do admin xác nhận thủ công.

```mermaid
sequenceDiagram
    actor Customer
    actor Admin
    participant View as View (/checkout, /profile)
    participant Service as OrderService
    participant Pay as PaymentService
    database DB as SQLite DB

    Customer->>View: Chọn phương thức thanh toán, bấm Đặt hàng
    View->>Service: placeOrder(userId, orderInput)
    alt Thẻ thử nghiệm bị từ chối
        Service->>Pay: validateCard(card) (chỉ trong bộ nhớ, không lưu số thẻ/CVV)
        Pay-->>Service: approved = false
        Service-->>View: 402, không tạo đơn, không trừ kho/mã, giỏ giữ nguyên
    else COD / chuyển khoản / ví thử nghiệm / thẻ được duyệt
        Service->>DB: Transaction: tạo đơn pending, trừ kho, ghi mã giảm giá, xóa giỏ
        Service-->>View: 201 + paymentInfo (VietQR nếu đã cấu hình ngân hàng)
        alt Chuyển khoản ngân hàng
            Customer->>View: Chuyển khoản ngoài hệ thống, bấm "Tôi đã chuyển khoản"
            View->>Service: confirmPaymentByCustomer(orderId)
            Service->>DB: payment_status = 'pending' (chờ đối soát, không tự hết hạn)
            Admin->>Service: updatePaymentStatus(orderId, 'paid')
            Service->>DB: payment_status = 'paid', ghi paid_at
        else Ví thử nghiệm
            Customer->>View: Bấm "Xác nhận thanh toán thử nghiệm"
            View->>Service: confirmPaymentByCustomer(orderId)
            Service->>DB: payment_status = 'paid' (mô phỏng callback, không có giao dịch thật)
        end
    end
    Note over Service,DB: expireUnpaidOrders(): đơn không phải COD còn unpaid/failed quá 30 phút<br/>tự hủy, hoàn tồn kho + lượt mã giảm giá (request liên quan + interval 5 phút)
```
