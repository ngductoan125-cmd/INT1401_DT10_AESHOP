const express = require('express');

const router = express.Router();

// Home page
router.get('/', (req, res) => {
  res.render('index', { title: 'AESHOP - Trang chủ' });
});

// Product catalog with search & filters
router.get('/products', (req, res) => {
  res.render('products', {
    title: 'Sản phẩm - AESHOP',
    query: req.query || {},
  });
});

// Product detail page
router.get('/products/:id', (req, res) => {
  res.render('product-detail', {
    title: 'Chi tiết sản phẩm - AESHOP',
    productId: req.params.id,
  });
});

// Auth pages
router.get('/login', (req, res) => {
  if (req.session && req.session.user) {
    return res.redirect('/');
  }
  return res.render('login', { title: 'Đăng nhập - AESHOP' });
});

router.get('/register', (req, res) => {
  if (req.session && req.session.user) {
    return res.redirect('/');
  }
  return res.render('register', { title: 'Đăng ký - AESHOP' });
});

router.get('/otp', (req, res) => {
  if (!req.session || !req.session.pendingAuth) return res.redirect('/login');
  return res.render('otp', { title: 'Nhập mã OTP - AESHOP' });
});

router.get('/forgot-password', (req, res) => {
  return res.render('forgot-password', { title: 'Quên mật khẩu - AESHOP' });
});

// Checkout page
router.get('/checkout', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.redirect('/login');
  }
  return res.render('checkout', { title: 'Thanh toán - AESHOP' });
});

// Customer profile & order history
router.get('/profile', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.redirect('/login');
  }
  return res.render('profile', { title: 'Hồ sơ cá nhân - AESHOP' });
});

// Admin dashboard (Admin role required)
router.get('/admin', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.redirect('/login');
  }
  if (req.session.user.role !== 'admin') {
    return res.redirect('/');
  }
  return res.render('admin', { title: 'Admin Dashboard - AESHOP' });
});

const INFO_PAGES = {
  'gioi-thieu': ['Giới thiệu', 'AESHOP là cửa hàng giày thể thao chính hãng với các thương hiệu NIKE, ADIDAS và PUMA. Bạn có thể xem sản phẩm, chọn size/màu còn hàng, lưu sản phẩm yêu thích, đọc đánh giá từ khách đã mua, áp dụng mã giảm giá và đặt hàng ngay trên website.'],
  'tuyen-dung': ['Tuyển dụng', 'AESHOP luôn chào đón ứng viên yêu thích giày thể thao và thương mại điện tử. Vui lòng liên hệ service@aeshop.vn hoặc hotline ở chân trang để biết vị trí đang tuyển.'],
  'dich-vu-sua-giay': ['Dịch vụ sửa giày', 'Cửa hàng hỗ trợ vệ sinh, dán đế và sửa chữa giày cơ bản. Mang giày tới cửa hàng hoặc liên hệ hotline ở chân trang để được tư vấn trước khi sửa.'],
  'tin-tuc': ['Tin tức - Sự kiện', 'Các chương trình khuyến mãi và mẫu giày mới được cập nhật tại trang chủ và trang danh sách sản phẩm.'],
  'huong-dan-mua-hang': ['Hướng dẫn mua hàng', 'Chọn sản phẩm, chọn size và màu còn hàng, bấm Thêm vào giỏ hoặc Mua ngay, đăng nhập, kiểm tra giỏ hàng rồi đặt hàng tại trang thanh toán (COD, chuyển khoản QR, thẻ và ví điện tử). Bạn có thể lưu sản phẩm yêu thích bằng biểu tượng trái tim và áp dụng mã giảm giá như WELCOME10 tại trang thanh toán.'],
  'doi-tra-bao-hanh': ['Chính sách đổi trả và bảo hành', 'Sản phẩm chính hãng được bảo hành 12 tháng. Nếu giày lỗi do nhà sản xuất hoặc giao sai size/màu, hãy liên hệ cửa hàng kèm mã đơn trong lịch sử đơn hàng để được đổi trả.'],
  'thanh-toan': ['Chính sách thanh toán', 'Website hỗ trợ COD, chuyển khoản ngân hàng qua mã QR, thẻ ngân hàng và ví điện tử (MoMo/ZaloPay/VNPay; thẻ/ví đang ở chế độ thử nghiệm). Giao hàng tiêu chuẩn miễn phí, giao nhanh cộng 30.000₫ vào tổng đơn. Mã giảm giá được trừ vào tạm tính trước phí vận chuyển, mỗi tài khoản dùng mỗi mã theo giới hạn ghi trên mã.'],
  'bao-mat': ['Chính sách bảo vệ thông tin cá nhân', 'Thông tin tài khoản chỉ dùng để xử lý đơn hàng và giao hàng. Mật khẩu được băm bằng bcrypt, phiên đăng nhập hết hạn sau 30 phút.'],
  'van-chuyen': ['Vận chuyển và giao hàng', 'Giao hàng tiêu chuẩn miễn phí. Giao hàng nhanh có phí 30.000₫. Đơn hàng có thể hủy khi còn ở trạng thái chờ xác nhận trong trang hồ sơ; đơn đã thanh toán sẽ được ghi nhận hoàn tiền.'],
};

router.get('/info/:slug', (req, res) => {
  const page = INFO_PAGES[req.params.slug];
  if (!page) return res.status(404).render('info', { title: 'Không tìm thấy trang - AESHOP', heading: 'Không tìm thấy trang', body: 'Trang bạn tìm không tồn tại.' });
  return res.render('info', { title: `${page[0]} - AESHOP`, heading: page[0], body: page[1] });
});

module.exports = router;
