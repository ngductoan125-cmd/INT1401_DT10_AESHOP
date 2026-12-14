/*
 * INT1401 DT10 - Black-box execution harness for AESHOP (72 cases).
 * Usage: SUT_DIR=/path/to/shoestore-cnpm node run_blackbox.js <runLabel> <outJson>
 * Runs against an in-memory SQLite DB with fake data only.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SUT = process.env.SUT_DIR || path.join(__dirname, '..', '05_HeThong_AESHOP', 'shoestore-cnpm');
process.env.DB_PATH = ':memory:';
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'int1401-test-secret';
delete process.env.SMTP_HOST; delete process.env.SMTP_USER; delete process.env.SMTP_PASS;

const request = require(path.join(SUT, 'node_modules', 'supertest'));
const bcrypt = require(path.join(SUT, 'node_modules', 'bcrypt'));
const app = require(path.join(SUT, 'src', 'app'));
app.set('trust proxy', 1); // allow X-Forwarded-For so per-IP limiters can be isolated per case
const { getDb, closeDb } = require(path.join(SUT, 'src', 'config', 'db'));
const { getLastDevOtp } = require(path.join(SUT, 'src', 'services', 'MailService'));

const runLabel = process.argv[2] || 'run1';
const outJson = process.argv[3] || path.join(__dirname, `results-${runLabel}.json`);
let db; let seq = 0; let ipSeq = 0;
const PASS_HASH = bcrypt.hashSync('Password123', 10);

function csrfAgent() {
  const agent = request.agent(app);
  const token = crypto.randomBytes(32).toString('hex');
  const ip = `10.0.${Math.floor(ipSeq / 250)}.${(ipSeq++ % 250) + 1}`;
  for (const method of ['get', 'head', 'post', 'put', 'patch', 'delete']) {
    const original = agent[method].bind(agent);
    agent[method] = (url) => {
      const t = original(url).set('Cookie', `csrfToken=${token}`).set('X-Forwarded-For', ip);
      return ['post', 'put', 'patch', 'delete'].includes(method) ? t.set('x-csrf-token', token) : t;
    };
  }
  return agent;
}
function uniq(p) { seq += 1; return `${p}${seq}`; }
async function makeUser(role = 'customer', verified = 1) {
  const n = uniq('u');
  const email = `${n}@test.local`; const phone = `09${String(10000000 + seq).slice(-8)}`;
  const res = await db.run(
    `INSERT INTO users (email, username, password_hash, fullname, phone, address, email_verified, role)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [email, n, PASS_HASH, `Người dùng ${n}`, phone, '1 Đường Kiểm Thử', verified, role]);
  return { id: res.lastInsertRowid, email, username: n, phone, password: 'Password123', role };
}
async function login(user) {
  const agent = csrfAgent();
  const s1 = await agent.post('/api/auth/login').send({ identifier: user.email, password: user.password });
  if (s1.status !== 200) throw new Error(`login step1 ${s1.status} ${JSON.stringify(s1.body)}`);
  const code = getLastDevOtp(user.email, 'login');
  const s2 = await agent.post('/api/auth/otp/verify').send({ email: user.email, purpose: 'login', code });
  if (s2.status !== 200) throw new Error(`login otp ${s2.status} ${JSON.stringify(s2.body)}`);
  return agent;
}
async function makeProduct(price = 500000, stock = 10, active = 1) {
  const id = uniq('p');
  await db.run(`INSERT INTO products (id, name, brand, price, discount, final_price, image, description, rating, reviews, is_active)
    VALUES (?, ?, 'TEST', ?, 0, ?, '/assets/img/mau1.jpg', 'Sản phẩm kiểm thử', 0, 0, ?)`,
    [id, `Giày kiểm thử ${id}`, price, price, active]);
  const v = await db.run(`INSERT INTO product_variants (product_id, size, color, stock) VALUES (?, 42, 'Black', ?)`, [id, stock]);
  return { id, variantId: v.lastInsertRowid, price, stock };
}
async function makeCoupon(code, opts = {}) {
  const o = Object.assign({ type: 'percent', value: 10, min: 500000, max: 200000, limit: 0, perUser: 1,
    starts: null, expires: null, active: 1, used: 0 }, opts);
  // Test-data isolation: reusing a well-known code (WELCOME10...) across cases
  // resets it to the case's precondition instead of colliding on UNIQUE(code).
  const existing = await db.get('SELECT id FROM coupons WHERE code = ?', [code]);
  if (existing) {
    await db.run('DELETE FROM coupon_redemptions WHERE coupon_id = ?', [existing.id]);
    await db.run(`UPDATE coupons SET discount_type=?, discount_value=?, min_subtotal=?, max_discount=?,
      usage_limit=?, used_count=?, per_user_limit=?, starts_at=?, expires_at=?, is_active=? WHERE id=?`,
      [o.type, o.value, o.min, o.max, o.limit, o.used, o.perUser, o.starts, o.expires, o.active, existing.id]);
    return { id: existing.id, code };
  }
  const res = await db.run(`INSERT INTO coupons (code, description, discount_type, discount_value, min_subtotal,
    max_discount, usage_limit, used_count, per_user_limit, starts_at, expires_at, is_active)
    VALUES (?, 'Mã kiểm thử', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [code, o.type, o.value, o.min, o.max, o.limit, o.used, o.perUser, o.starts, o.expires, o.active]);
  return { id: res.lastInsertRowid, code };
}
async function stockOf(variantId) {
  const r = await db.get('SELECT stock FROM product_variants WHERE id = ?', [variantId]); return r.stock;
}
async function addCart(agent, variantId, quantity = 1) {
  return agent.post('/api/cart/items').send({ variantId, quantity });
}
function orderBody(extra = {}) {
  return Object.assign({ shippingName: 'Nguyễn Kiểm Thử', shippingPhone: '0901234567',
    shippingAddress: '1 Đường Kiểm Thử, Hà Nội', shippingMethod: 'standard', paymentMethod: 'cod', notes: '' }, extra);
}
async function deliveredOrder(user, product) {
  const o = await db.run(`INSERT INTO orders (user_id, status, shipping_name, shipping_phone, shipping_address,
    payment_method, payment_status, subtotal_amount, total_amount) VALUES (?, 'delivered', 'A', '0901234567', 'HN', 'cod', 'paid', ?, ?)`,
    [user.id, product.price, product.price]);
  await db.run(`INSERT INTO order_items (order_id, product_id, variant_id, product_name, size, color, unit_price, quantity)
    VALUES (?, ?, ?, 'Giày kiểm thử', 42, 'Black', ?, 1)`, [o.lastInsertRowid, product.id, product.variantId, product.price]);
  return o.lastInsertRowid;
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
function expectStatus(res, status, what = '') {
  assert(res.status === status, `${what} kỳ vọng HTTP ${status}, thực tế ${res.status}: ${JSON.stringify(res.body).slice(0, 220)}`);
  return `${what ? what + ': ' : ''}HTTP ${status}${res.body && res.body.message ? ' - ' + res.body.message : ''}`;
}
function regBody(extra = {}) {
  const n = uniq('r');
  return Object.assign({ email: `${n}@test.local`, username: `${n}_user`, fullname: 'Người Đăng Ký',
    phone: `09${String(20000000 + seq).slice(-8)}`, password: 'Password123', dob: '2000-01-01', gender: 'female' }, extra);
}

// [id, yc, kb, pt, cluster, title, type, precondition, data, steps, expected, priority, owner]
const C = [
['TC-01','YC-01','KB-01','PT-01','A. Tài khoản & OTP','Đăng ký hợp lệ và xác thực OTP','Happy','Chưa có tài khoản','Email/username/phone mới, mật khẩu 11 ký tự','1. POST /api/auth/register|2. Nhập OTP đúng|3. GET /api/auth/me','201 khi đăng ký, 200 khi xác thực, /me trả đúng người dùng, email đã xác thực','Cao','TV1'],
['TC-02','YC-02','KB-02','PT-01','A. Tài khoản & OTP','Đăng ký thiếu trường bắt buộc','Negative','Chưa đăng nhập','Thiếu số điện thoại','1. POST register thiếu phone','HTTP 400, không tạo tài khoản','Cao','TV1'],
['TC-03','YC-02','KB-02','PT-01','A. Tài khoản & OTP','Đăng ký email sai định dạng','Negative','Chưa đăng nhập','email = khong-phai-email','1. POST register','HTTP 400 báo email không đúng định dạng','Trung bình','TV1'],
['TC-04','YC-02','KB-02','PT-01','A. Tài khoản & OTP','Tên đăng nhập quá ngắn/có ký tự cấm','Biên','Chưa đăng nhập','username = ab; username = a b!','1. POST register với từng username','Cả hai HTTP 400','Trung bình','TV1'],
['TC-05','YC-02','KB-02','PT-02','A. Tài khoản & OTP','Số điện thoại 9 và 11 chữ số','Biên','Chưa đăng nhập','phone 090123456 và 09012345678','1. POST register với từng số','Cả hai HTTP 400, yêu cầu đúng 10 số bắt đầu bằng 0','Cao','TV1'],
['TC-06','YC-02','KB-02','PT-01','A. Tài khoản & OTP','Mật khẩu 5 và 73 ký tự','Biên','Chưa đăng nhập','password dài 5; dài 73','1. POST register với từng mật khẩu','Cả hai HTTP 400, mật khẩu phải 6-72 ký tự','Cao','TV1'],
['TC-07','YC-02','KB-02','PT-01','A. Tài khoản & OTP','Ngày sinh không tồn tại và giới tính ngoài danh mục','Negative','Chưa đăng nhập','dob = 2026-02-31; gender = xyz','1. POST register với dob sai|2. POST register với gender sai','Cả hai HTTP 400','Trung bình','TV1'],
['TC-08','YC-03','KB-02','PT-01','A. Tài khoản & OTP','Đăng ký trùng email đã xác thực','Negative','Đã có tài khoản xác thực','Cùng email, username/phone mới','1. POST register','HTTP 409 email đã được đăng ký','Cao','TV1'],
['TC-09','YC-03','KB-02','PT-02','A. Tài khoản & OTP','Đăng ký trùng username và trùng số điện thoại','Negative','Đã có tài khoản','Trùng username; trùng phone','1. POST register từng trường hợp','Cả hai HTTP 409','Cao','TV1'],
['TC-10','YC-06','KB-03','PT-12','A. Tài khoản & OTP','Đăng nhập sai mật khẩu/không tồn tại','Negative','Có tài khoản khách','Sai mật khẩu; email không tồn tại','1. POST login từng trường hợp','HTTP 401, thông báo chung không lộ email có tồn tại hay không','Cao','TV1'],
['TC-11','YC-04','KB-03','PT-03','A. Tài khoản & OTP','Đăng nhập đúng mật khẩu vẫn phải qua OTP','Happy','Có tài khoản khách','Email + mật khẩu đúng, OTP đúng','1. POST login|2. GET /me trước OTP|3. POST otp/verify|4. GET /me','Bước 1 HTTP 200 nhưng /me 401; sau OTP đúng /me 200','Cao','TV1'],
['TC-12','YC-05','KB-04','PT-03','A. Tài khoản & OTP','OTP sai định dạng, sai mã và hết lượt thử','Negative','Đang ở bước OTP đăng nhập','OTP 5 số; OTP sai 5 lần; sau đó nhập mã đúng','1. Verify OTP 5 số|2. Verify sai 5 lần|3. Verify mã đúng','400 cho sai định dạng/sai mã kèm số lần còn lại; hết 5 lần thì mã đúng cũng bị từ chối 429','Cao','TV1'],
['TC-13','YC-05','KB-04','PT-03','A. Tài khoản & OTP','OTP hết hạn và dùng lại mã đã dùng','Negative','Có OTP đăng nhập','OTP bị đẩy hết hạn trong DB; OTP đã verify thành công','1. Verify OTP hết hạn|2. Đăng nhập lại, verify đúng|3. Verify lại cùng mã','OTP hết hạn bị 400; mã đã dùng không dùng lại được','Cao','TV1'],
['TC-14','YC-05','KB-04','PT-03','A. Tài khoản & OTP','Gửi lại OTP trong thời gian chờ 60 giây','Negative','Vừa nhận OTP đăng nhập','Bấm gửi lại ngay','1. POST login|2. POST otp/resend ngay','HTTP 429 kèm thời gian chờ','Trung bình','TV1'],
['TC-15','YC-07','KB-05','PT-03','A. Tài khoản & OTP','Quên mật khẩu: email lạ trả chung, đặt lại thành công','Happy','Có tài khoản khách','Email không tồn tại; email thật + OTP reset + mật khẩu mới','1. POST forgot-password email lạ|2. POST forgot-password email thật|3. POST reset-password|4. Đăng nhập mật khẩu cũ và mới','Email lạ vẫn nhận thông báo chung; mật khẩu cũ bị từ chối, mật khẩu mới đăng nhập được','Cao','TV1'],
['TC-16','YC-08','KB-05','PT-02','A. Tài khoản & OTP','Cập nhật hồ sơ hợp lệ và trùng số điện thoại','Happy/Negative','Đã đăng nhập khách','Họ tên mới; phone của tài khoản khác; gender sai','1. PUT profile hợp lệ|2. PUT profile trùng phone|3. PUT profile gender sai','Cập nhật hợp lệ 200; trùng phone 409; gender sai 400','Trung bình','TV1'],
['TC-17','YC-09','KB-06','PT-04','B. Giỏ & đơn hàng','Thêm sản phẩm vào giỏ','Happy','Đã đăng nhập, giỏ trống','Biến thể giá 500.000, tồn 10, số lượng 2','1. POST /api/cart/items|2. GET /api/cart','HTTP 201, giỏ có 1 dòng, tạm tính 1.000.000','Cao','TV2'],
['TC-18','YC-09','KB-06','PT-04','B. Giỏ & đơn hàng','Thêm trùng biến thể thì cộng dồn số lượng','Happy','Giỏ đã có biến thể X x1','Thêm X x2','1. POST cart/items hai lần|2. GET cart','Một dòng duy nhất số lượng 3, tạm tính đúng','Cao','TV2'],
['TC-19','YC-10','KB-06','PT-04','B. Giỏ & đơn hàng','Số lượng 0, âm, thập phân và vượt tồn kho','Biên','Đã đăng nhập','quantity 0, -1, 1.5, tồn+1','1. POST cart/items từng giá trị','Tất cả HTTP 400, giỏ không đổi','Cao','TV2'],
['TC-20','YC-10','KB-06','PT-04','B. Giỏ & đơn hàng','Thêm biến thể không tồn tại/ngừng bán','Negative','Đã đăng nhập','variantId không tồn tại; sản phẩm is_active=0','1. POST cart/items từng trường hợp','HTTP 404','Trung bình','TV2'],
['TC-21','YC-11','KB-06','PT-04','B. Giỏ & đơn hàng','Cập nhật số lượng trong giỏ','Happy','Giỏ có X x1, tồn 10','quantity = 4','1. PUT cart/items/:id|2. GET cart','HTTP 200, số lượng 4, tạm tính cập nhật','Cao','TV2'],
['TC-22','YC-11','KB-06','PT-04','B. Giỏ & đơn hàng','Cập nhật số lượng 0 và vượt tồn kho','Biên','Giỏ có X x1, tồn 3','quantity 0; quantity 4','1. PUT từng giá trị','HTTP 400, số lượng giữ nguyên','Cao','TV2'],
['TC-23','YC-11','KB-06','PT-04','B. Giỏ & đơn hàng','Sửa/xóa dòng giỏ của người khác','Bảo mật','Hai tài khoản khách, A có giỏ','B dùng itemId của A','1. B PUT item của A|2. B DELETE item của A','HTTP 404, giỏ của A không đổi','Cao','TV2'],
['TC-24','YC-11','KB-06','PT-04','B. Giỏ & đơn hàng','Xóa một dòng và xóa toàn bộ giỏ','Happy','Giỏ có 2 dòng','itemId của một dòng','1. DELETE một dòng|2. DELETE /api/cart|3. GET cart','Xóa đúng dòng; sau xóa toàn bộ giỏ trống, tạm tính 0','Trung bình','TV2'],
['TC-25','YC-12','KB-07','PT-05','B. Giỏ & đơn hàng','Đặt hàng COD giao tiêu chuẩn','Happy','Giỏ có hàng 500.000 x2, tồn 10','Thông tin giao hợp lệ, standard, cod','1. POST /api/orders|2. Kiểm tra tồn kho và giỏ','Đơn pending, phí ship 0, tổng 1.000.000, tồn giảm 2, giỏ trống','Cao','TV2'],
['TC-26','YC-12','KB-07','PT-05','B. Giỏ & đơn hàng','Đặt hàng giao nhanh cộng phí 30.000','Happy','Giỏ có hàng 500.000 x1','shippingMethod = express','1. POST /api/orders','Phí ship 30.000, tổng 530.000','Trung bình','TV2'],
['TC-27','YC-13','KB-08','PT-05','B. Giỏ & đơn hàng','Đặt hàng khi giỏ trống','Negative','Giỏ trống','Thông tin giao hợp lệ','1. POST /api/orders','HTTP 400 giỏ hàng trống, không tạo đơn','Cao','TV2'],
['TC-28','YC-13','KB-08','PT-05','B. Giỏ & đơn hàng','Thông tin giao hàng thiếu/sai số điện thoại','Negative','Giỏ có hàng','Thiếu địa chỉ; phone 9 số','1. POST orders từng trường hợp','HTTP 400, không tạo đơn, giỏ giữ nguyên','Cao','TV2'],
['TC-29','YC-13','KB-08','PT-05','B. Giỏ & đơn hàng','Ghi chú quá 500 ký tự, phương thức giao/thanh toán sai','Biên','Giỏ có hàng','notes 501 ký tự; shippingMethod lạ; paymentMethod lạ','1. POST orders từng trường hợp','HTTP 400 từng trường hợp','Trung bình','TV2'],
['TC-30','YC-14','KB-08','PT-04','B. Giỏ & đơn hàng','Tồn kho giảm sau khi vào giỏ thì đặt hàng bị chặn','Negative','Giỏ có X x3, tồn ban đầu 5','Tồn bị giảm còn 2 trước khi đặt','1. Giảm tồn trong DB|2. POST orders','HTTP 400 không đủ hàng, không tạo đơn dở dang, giỏ giữ nguyên','Cao','TV2'],
['TC-31','YC-14','KB-08','PT-04','B. Giỏ & đơn hàng','Sản phẩm ngừng bán sau khi vào giỏ','Negative','Giỏ có sản phẩm đang bán','Sản phẩm bị tắt is_active=0','1. Tắt sản phẩm|2. POST orders','HTTP 400 yêu cầu xóa khỏi giỏ, không tạo đơn','Cao','TV2'],
['TC-32','YC-15','KB-09','PT-11','B. Giỏ & đơn hàng','Xem đơn của mình và chặn xem đơn người khác','Bảo mật','A và B đều có đơn','B mở chi tiết đơn của A','1. A GET orders/my và chi tiết|2. B GET chi tiết đơn A','A xem được; B nhận 403','Cao','TV2'],
['TC-33','YC-16','KB-10','PT-11','B. Giỏ & đơn hàng','Hủy đơn pending hoàn tồn kho','Happy','Đơn pending đã trừ tồn','Chủ đơn hủy','1. POST orders/:id/cancel|2. Kiểm tra tồn và trạng thái','Đơn cancelled, tồn kho hoàn đủ','Cao','TV2'],
['TC-34','YC-16','KB-10','PT-11','B. Giỏ & đơn hàng','Không hủy được đơn shipping/đã giao/của người khác','Negative','Đơn shipping; đơn delivered; đơn của A','Chủ đơn và người lạ thử hủy','1. POST cancel từng trường hợp','400 với trạng thái không cho hủy, 403 với đơn người khác','Cao','TV2'],
['TC-35','YC-17','KB-09','PT-11','B. Giỏ & đơn hàng','Admin chuyển trạng thái đơn và cổng thanh toán','Happy/Negative','Admin, đơn COD pending, đơn chuyển khoản chưa trả','pending→delivered; pending→shipping→delivered; đơn chưa trả→shipping','1. PATCH status từng bước','Nhảy cóc bị 400; COD delivered thành paid; đơn chưa thanh toán không được giao','Cao','TV2'],
['TC-36','YC-18','KB-10','PT-11','B. Giỏ & đơn hàng','Đơn chưa thanh toán quá 30 phút tự hủy, đơn chờ xác nhận chuyển khoản không bị hủy','Negative','Đơn bank_transfer unpaid cũ 31 phút; đơn bank_transfer pending cũ 31 phút','Kích hoạt kiểm tra hết hạn qua GET orders/my','1. Đẩy created_at về quá khứ|2. GET orders/my|3. Kiểm tra trạng thái/tồn kho','Đơn unpaid bị cancelled và hoàn tồn; đơn pending giữ nguyên','Cao','TV2'],
];
C.push(
['TC-37','YC-19','KB-11','PT-08','C. Mã giảm giá','Danh sách mã công khai chỉ gồm mã đang áp dụng được','Happy','Có mã active, tắt, hết hạn, chưa bắt đầu, hết lượt','GET /api/coupons không đăng nhập','1. GET coupons','Chỉ mã active trong hạn còn lượt xuất hiện','Trung bình','TV3'],
['TC-38','YC-20','KB-11','PT-06','C. Mã giảm giá','Áp mã WELCOME10 đúng ngưỡng 500.000','Biên','Giỏ tạm tính đúng 500.000','code WELCOME10','1. POST coupons/validate','Giảm 50.000, còn 450.000','Cao','TV3'],
['TC-39','YC-21','KB-11','PT-06','C. Mã giảm giá','Áp mã khi tạm tính 499.999','Biên','Giỏ tạm tính 499.999','code WELCOME10','1. POST coupons/validate','HTTP 400 nêu đơn tối thiểu 500.000','Cao','TV3'],
['TC-40','YC-22','KB-11','PT-07','C. Mã giảm giá','Giảm phần trăm chạm trần tối đa','Biên','Giỏ tạm tính 2.500.000','SALE15: 15% tối đa 300.000','1. POST coupons/validate','Giảm đúng 300.000 thay vì 375.000','Cao','TV3'],
['TC-41','YC-20','KB-11','PT-06','C. Mã giảm giá','Áp mã cố định GIAM50K đúng ngưỡng 1.000.000','Biên','Giỏ tạm tính 1.000.000','code GIAM50K','1. POST coupons/validate','Giảm 50.000, còn 950.000','Cao','TV3'],
['TC-42','YC-20','KB-11','PT-06','C. Mã giảm giá','Mã viết thường và thừa khoảng trắng vẫn nhận','Happy','Giỏ đủ ngưỡng','code = " welcome10 "','1. POST coupons/validate','Chuẩn hoá mã và áp dụng thành công','Trung bình','TV3'],
['TC-43','YC-23','KB-12','PT-08','C. Mã giảm giá','Mã không tồn tại và mã sai định dạng','Negative','Giỏ đủ ngưỡng','code KHONGCO; code "!!"','1. POST validate từng mã','404 với mã không tồn tại, 400 với mã sai định dạng','Trung bình','TV3'],
['TC-44','YC-23','KB-12','PT-08','C. Mã giảm giá','Mã đã bị tắt','Negative','Giỏ đủ ngưỡng, mã is_active=0','code mã tắt','1. POST coupons/validate','HTTP 400 mã đã bị tắt','Cao','TV3'],
['TC-45','YC-23','KB-12','PT-08','C. Mã giảm giá','Mã chưa đến ngày áp dụng','Negative','Giỏ đủ ngưỡng','starts_at ngày mai','1. POST coupons/validate','HTTP 400 chưa đến thời gian áp dụng','Trung bình','TV3'],
['TC-46','YC-23','KB-12','PT-08','C. Mã giảm giá','Mã đã hết hạn','Negative','Giỏ đủ ngưỡng','expires_at hôm qua','1. POST coupons/validate','HTTP 400 mã đã hết hạn','Cao','TV3'],
['TC-47','YC-24','KB-12','PT-08','C. Mã giảm giá','Mã hết lượt toàn hệ thống','Negative','Giỏ đủ ngưỡng','usage_limit=1, used_count=1','1. POST coupons/validate','HTTP 400 đã hết lượt sử dụng','Cao','TV3'],
['TC-48','YC-24','KB-12','PT-08','C. Mã giảm giá','Khách đã dùng đủ lượt cá nhân','Negative','Khách đã đặt đơn dùng mã, per_user_limit=1','Áp lại cùng mã cho giỏ mới','1. Đặt đơn dùng mã|2. Thêm hàng|3. POST validate','HTTP 400 đã dùng mã này rồi','Cao','TV3'],
['TC-49','YC-20','KB-12','PT-06','C. Mã giảm giá','Xem trước mã khi giỏ trống và khi giỏ chỉ có sản phẩm ngừng bán','Negative','Giỏ trống; sau đó giỏ có sản phẩm ngừng bán đủ ngưỡng','code WELCOME10','1. POST validate giỏ trống|2. Thêm hàng rồi tắt sản phẩm|3. POST validate','Cả hai bị từ chối, không báo áp mã thành công cho hàng ngừng bán','Cao','TV3'],
['TC-50','YC-25','KB-13','PT-07','C. Mã giảm giá','Đặt hàng kèm mã: tổng đúng và lượt dùng tăng','Happy','Giỏ 500.000, mã WELCOME10 chưa dùng','couponCode WELCOME10, COD','1. POST orders|2. Kiểm tra used_count và redemption','Tổng 450.000, used_count tăng 1, redemption trạng thái used','Cao','TV3'],
['TC-51','YC-25','KB-13','PT-08','C. Mã giảm giá','Hủy đơn hoàn lượt mã và dùng lại được','Happy','Đơn pending đã dùng mã per_user_limit=1','Hủy đơn rồi đặt lại cùng mã','1. Cancel đơn|2. Kiểm tra used_count|3. Thêm hàng, validate lại','used_count giảm về cũ, redemption released, áp lại thành công','Cao','TV3'],
['TC-52','YC-26','KB-14','PT-08','C. Mã giảm giá','Admin tạo mã giảm giá hợp lệ','Happy','Đã đăng nhập admin','Mã percent 20%, min 300.000, trần 100.000','1. POST admin/coupons|2. GET admin/coupons','HTTP 201, mã xuất hiện trong danh sách admin','Trung bình','TV3'],
['TC-53','YC-26','KB-14','PT-08','C. Mã giảm giá','Admin tạo mã trùng, phần trăm 91 và mã sai định dạng','Negative','Admin, đã có mã WELCOME10','Trùng mã; percent 91; code "a!"','1. POST admin/coupons từng trường hợp','409 trùng mã, 400 phần trăm vượt 90, 400 mã sai định dạng','Cao','TV3'],
['TC-54','YC-26','KB-14','PT-08','C. Mã giảm giá','Admin sửa mã và sửa thành giá trị không hợp lệ','Happy/Negative','Admin, có mã kiểm thử','Đổi minSubtotal; đổi percent thành 95','1. PUT admin/coupons/:id hợp lệ|2. PUT percent 95','Sửa hợp lệ 200 và có hiệu lực; percent 95 bị 400','Trung bình','TV3'],
['TC-55','YC-27','KB-14','PT-08','C. Mã giảm giá','Admin tắt/bật mã ảnh hưởng áp dụng ngay','Happy','Admin và khách có giỏ đủ ngưỡng','Toggle mã hai lần','1. Admin tắt mã|2. Khách validate|3. Admin bật lại|4. Khách validate','Tắt thì validate 400, bật lại validate 200','Cao','TV3'],
['TC-56','YC-27','KB-14','PT-08','C. Mã giảm giá','Khách thường không dùng được API admin mã giảm giá','Bảo mật','Đăng nhập khách và chưa đăng nhập','GET/POST admin/coupons','1. Khách gọi API admin|2. Khách chưa đăng nhập gọi API admin','Khách thường 403, chưa đăng nhập 401','Cao','TV3'],
['TC-57','YC-28','KB-15','PT-09','D. Đánh giá','Xem đánh giá, điểm trung bình và quyền đánh giá','Happy','Sản phẩm có 2 đánh giá 5 và 3 sao, khách đã mua','GET reviews với khách đã giao và khách chưa mua','1. GET /api/products/:id/reviews','Trung bình 4.0, count 2, phân bố đúng, canReview đúng theo khách','Trung bình','TV4'],
['TC-58','YC-29','KB-15','PT-09','D. Đánh giá','Khách đã nhận hàng viết đánh giá','Happy','Đơn chứa sản phẩm đã delivered','rating 5, comment hợp lệ','1. POST reviews|2. GET reviews','HTTP 201, đánh giá xuất hiện, nhãn đã mua hàng','Cao','TV4'],
['TC-59','YC-29','KB-15','PT-09','D. Đánh giá','Chưa mua hoặc đơn chưa giao không đánh giá được','Negative','Khách chưa mua; khách có đơn pending','rating 5','1. POST reviews từng khách','HTTP 403 cả hai','Cao','TV4'],
['TC-60','YC-30','KB-16','PT-09','D. Đánh giá','Số sao 0, 6 và 3.5 bị từ chối','Biên','Khách đã nhận hàng','rating 0, 6, 3.5','1. POST reviews từng rating','HTTP 400, sao phải nguyên 1-5','Cao','TV4'],
['TC-61','YC-30','KB-16','PT-10','D. Đánh giá','Bình luận đúng 1000 và 1001 ký tự','Biên','Khách đã nhận hàng','comment 1000 ký tự; 1001 ký tự','1. POST comment 1000|2. POST comment 1001','1000 được chấp nhận, 1001 bị 400','Trung bình','TV4'],
['TC-62','YC-31','KB-15','PT-09','D. Đánh giá','Đánh giá lại thì cập nhật, không tạo bản ghi thứ hai','Happy','Khách đã có đánh giá 5 sao','rating 2, comment mới','1. POST reviews lần hai|2. GET reviews','HTTP 200, vẫn 1 đánh giá của khách với nội dung mới','Cao','TV4'],
['TC-63','YC-32','KB-16','PT-09','D. Đánh giá','Khách xóa đánh giá của mình','Happy','Khách đã có đánh giá','DELETE reviews/me','1. DELETE|2. GET reviews','HTTP 200, đánh giá biến mất khỏi danh sách','Trung bình','TV4'],
['TC-64','YC-32','KB-16','PT-09','D. Đánh giá','Xóa đánh giá không tồn tại và không xóa được của người khác','Negative','A có đánh giá, B chưa có','B DELETE reviews/me','1. B xóa|2. GET reviews','HTTP 404, đánh giá của A còn nguyên','Cao','TV4'],
['TC-65','YC-32','KB-16','PT-09','D. Đánh giá','Admin xóa đánh giá, khách thường bị chặn','Bảo mật','Có đánh giá, tài khoản admin và khách','DELETE admin/reviews/:id','1. Khách gọi API admin|2. Admin xóa|3. GET reviews','Khách 403, admin 200, đánh giá biến mất','Trung bình','TV4'],
['TC-66','YC-33','KB-16','PT-09','D. Đánh giá','Sản phẩm ngừng bán: không tạo mới nhưng xóa đánh giá cũ được','Negative','Khách đã đánh giá, sau đó sản phẩm bị tắt','POST review mới; DELETE reviews/me','1. Tắt sản phẩm|2. POST review|3. DELETE review của mình','Tạo mới 404; xóa đánh giá cũ thành công HTTP 200','Trung bình','TV4'],
['TC-67','YC-34','KB-17','PT-12','E. Phi chức năng','Danh sách sản phẩm phản hồi dưới 1 giây ở dữ liệu kiểm thử','Hiệu năng','Máy chủ local, dữ liệu seed kiểm thử','GET /api/products 5 lần','1. Đo thời gian 5 lần|2. Tính trung bình và max','Mọi lần dưới 1000ms','Trung bình','TV4'],
['TC-68','YC-34','KB-17','PT-12','E. Phi chức năng','Trang chủ và health check phản hồi đúng','Hiệu năng','Máy chủ local','GET / và GET /health','1. GET /|2. GET /health','HTTP 200, health trả status ok, trang chủ chứa AESHOP','Trung bình','TV4'],
['TC-69','YC-35','KB-18','PT-12','E. Phi chức năng','Thiếu CSRF token thì yêu cầu thay đổi dữ liệu bị chặn','Bảo mật','Đã đăng nhập khách','POST cart/items không header x-csrf-token','1. POST không CSRF|2. POST có CSRF','Không token 403, có token xử lý bình thường','Cao','TV4'],
['TC-70','YC-35','KB-18','PT-12','E. Phi chức năng','Không lộ mật khẩu băm, cookie phiên HttpOnly','Bảo mật','Tài khoản khách','Đăng nhập OTP rồi GET /me','1. Login + OTP, xem Set-Cookie|2. GET /me','Cookie phiên HttpOnly; phản hồi không chứa password/passwordHash','Cao','TV4'],
['TC-71','YC-36','KB-18','PT-12','E. Phi chức năng','JSON hỏng và API không tồn tại trả lỗi sạch','Negative','Máy chủ local','Body JSON hỏng; GET /api/khong-co','1. POST body hỏng|2. GET API lạ','400/404 dạng JSON, không lộ stack trace','Trung bình','TV4'],
['TC-72','YC-35','KB-18','PT-12','E. Phi chức năng','Chặn API admin và chống chèn SQL qua đăng nhập','Bảo mật','Khách thường; chuỗi chèn SQL ở identifier','GET admin/orders bằng khách; login identifier chứa OR 1=1','1. Khách gọi API admin|2. Login chuỗi chèn','403 với API admin; đăng nhập chèn SQL bị 401, không vào được','Cao','TV4'],
);

const R = {};
R['TC-01'] = async () => { const a = csrfAgent(); const b = regBody();
  const r1 = await a.post('/api/auth/register').send(b); const s1 = expectStatus(r1, 201, 'Đăng ký');
  const code = getLastDevOtp(b.email, 'register');
  const r2 = await a.post('/api/auth/otp/verify').send({ email: b.email, purpose: 'register', code });
  const s2 = expectStatus(r2, 200, 'Xác thực OTP');
  const me = await a.get('/api/auth/me'); expectStatus(me, 200, '/me');
  assert(me.body.user.email === b.email, 'Email /me không khớp');
  const row = await db.get('SELECT email_verified FROM users WHERE email = ?', [b.email]);
  assert(row.email_verified === 1, 'email_verified chưa = 1');
  return `${s1}; ${s2}; /me đúng email, email_verified=1`; };
R['TC-02'] = async () => { const a = csrfAgent(); const b = regBody(); delete b.phone;
  const r = await a.post('/api/auth/register').send(b); const s = expectStatus(r, 400);
  const row = await db.get('SELECT id FROM users WHERE email = ?', [b.email]); assert(!row, 'Vẫn tạo tài khoản');
  return `${s}; không tạo tài khoản`; };
R['TC-03'] = async () => { const a = csrfAgent();
  const r = await a.post('/api/auth/register').send(regBody({ email: 'khong-phai-email' }));
  return expectStatus(r, 400); };
R['TC-04'] = async () => { const out = [];
  for (const username of ['ab', 'a b!']) { const a = csrfAgent();
    const r = await a.post('/api/auth/register').send(regBody({ username })); out.push(expectStatus(r, 400, username)); }
  return out.join('; '); };
R['TC-05'] = async () => { const out = [];
  for (const phone of ['090123456', '09012345678']) { const a = csrfAgent();
    const r = await a.post('/api/auth/register').send(regBody({ phone })); out.push(expectStatus(r, 400, phone)); }
  return out.join('; '); };
R['TC-06'] = async () => { const out = [];
  for (const password of ['12345', 'x'.repeat(73)]) { const a = csrfAgent();
    const r = await a.post('/api/auth/register').send(regBody({ password }));
    out.push(expectStatus(r, 400, `mật khẩu ${password.length} ký tự`)); }
  return out.join('; '); };
R['TC-07'] = async () => { const out = [];
  const a1 = csrfAgent(); const r1 = await a1.post('/api/auth/register').send(regBody({ dob: '2026-02-31' }));
  out.push(expectStatus(r1, 400, 'dob 2026-02-31'));
  const a2 = csrfAgent(); const b2 = regBody({ gender: 'xyz' });
  const r2 = await a2.post('/api/auth/register').send(b2);
  out.push(expectStatus(r2, 400, 'gender xyz'));
  return out.join('; '); };
R['TC-08'] = async () => { const u = await makeUser(); const a = csrfAgent();
  const r = await a.post('/api/auth/register').send(regBody({ email: u.email }));
  return expectStatus(r, 409); };
R['TC-09'] = async () => { const u = await makeUser(); const out = [];
  const a1 = csrfAgent(); out.push(expectStatus(await a1.post('/api/auth/register').send(regBody({ username: u.username })), 409, 'trùng username'));
  const a2 = csrfAgent(); out.push(expectStatus(await a2.post('/api/auth/register').send(regBody({ phone: u.phone })), 409, 'trùng phone'));
  return out.join('; '); };
R['TC-10'] = async () => { const u = await makeUser(); const out = [];
  const a1 = csrfAgent(); const r1 = await a1.post('/api/auth/login').send({ identifier: u.email, password: 'SaiMatKhau1' });
  out.push(expectStatus(r1, 401, 'sai mật khẩu'));
  const a2 = csrfAgent(); const r2 = await a2.post('/api/auth/login').send({ identifier: 'khongco@test.local', password: 'Password123' });
  out.push(expectStatus(r2, 401, 'email không tồn tại'));
  assert(r1.body.message === r2.body.message, 'Thông báo hai trường hợp khác nhau, lộ thông tin tài khoản');
  return out.join('; ') + '; thông báo giống nhau'; };
R['TC-11'] = async () => { const u = await makeUser(); const a = csrfAgent();
  const s1 = await a.post('/api/auth/login').send({ identifier: u.email, password: u.password });
  expectStatus(s1, 200, 'login bước 1');
  const me1 = await a.get('/api/auth/me'); expectStatus(me1, 401, '/me trước OTP');
  const code = getLastDevOtp(u.email, 'login');
  const s2 = await a.post('/api/auth/otp/verify').send({ email: u.email, purpose: 'login', code });
  expectStatus(s2, 200, 'verify OTP');
  const me2 = await a.get('/api/auth/me'); expectStatus(me2, 200, '/me sau OTP');
  return 'Login bước 1 HTTP 200 nhưng /me 401; sau OTP đúng /me 200'; };
R['TC-12'] = async () => { const u = await makeUser(); const a = csrfAgent();
  await a.post('/api/auth/login').send({ identifier: u.email, password: u.password });
  const real = getLastDevOtp(u.email, 'login');
  const wrong = real === '000000' ? '111111' : '000000';
  const r0 = await a.post('/api/auth/otp/verify').send({ email: u.email, purpose: 'login', code: '12345' });
  expectStatus(r0, 400, 'OTP 5 số');
  let last;
  for (let i = 0; i < 5; i++) last = await a.post('/api/auth/otp/verify').send({ email: u.email, purpose: 'login', code: wrong });
  expectStatus(last, 400, 'sai lần 5');
  const rReal = await a.post('/api/auth/otp/verify').send({ email: u.email, purpose: 'login', code: real });
  expectStatus(rReal, 429, 'mã đúng sau 5 lần sai');
  return 'OTP 5 số bị 400; sai 5 lần bị khóa, mã đúng sau đó nhận 429'; };
R['TC-13'] = async () => { const u = await makeUser(); const a = csrfAgent();
  await a.post('/api/auth/login').send({ identifier: u.email, password: u.password });
  const code1 = getLastDevOtp(u.email, 'login');
  await db.run("UPDATE otp_codes SET expires_at = datetime('now','-1 minute') WHERE email = ? AND purpose = 'login'", [u.email]);
  const r1 = await a.post('/api/auth/otp/verify').send({ email: u.email, purpose: 'login', code: code1 });
  expectStatus(r1, 400, 'OTP hết hạn');
  const agent = await login(u);
  const code2 = getLastDevOtp(u.email, 'login');
  const r2 = await agent.post('/api/auth/otp/verify').send({ email: u.email, purpose: 'login', code: code2 });
  assert(r2.status === 400, `Dùng lại OTP kỳ vọng 400, thực tế ${r2.status}`);
  return 'OTP hết hạn bị 400; OTP đã dùng không dùng lại được (400)'; };
R['TC-14'] = async () => { const u = await makeUser(); const a = csrfAgent();
  await a.post('/api/auth/login').send({ identifier: u.email, password: u.password });
  const r = await a.post('/api/auth/otp/resend').send({ email: u.email, purpose: 'login' });
  const s = expectStatus(r, 429, 'gửi lại ngay');
  assert(r.body.retryAfterSeconds > 0, 'Thiếu retryAfterSeconds');
  return `${s}, retryAfterSeconds=${r.body.retryAfterSeconds}`; };
R['TC-15'] = async () => { const u = await makeUser(); const out = [];
  const a0 = csrfAgent(); const r0 = await a0.post('/api/auth/forgot-password').send({ email: 'khongco@test.local' });
  out.push(expectStatus(r0, 200, 'email lạ'));
  const a = csrfAgent(); const r1 = await a.post('/api/auth/forgot-password').send({ email: u.email });
  expectStatus(r1, 200, 'email thật');
  assert(r0.body.message === r1.body.message, 'Thông báo email lạ/thật khác nhau');
  const code = getLastDevOtp(u.email, 'reset');
  const r2 = await a.post('/api/auth/reset-password').send({ email: u.email, code, newPassword: 'NewPassword456' });
  out.push(expectStatus(r2, 200, 'đặt lại mật khẩu'));
  const aOld = csrfAgent(); const rOld = await aOld.post('/api/auth/login').send({ identifier: u.email, password: u.password });
  expectStatus(rOld, 401, 'mật khẩu cũ');
  await login({ ...u, password: 'NewPassword456' });
  return out.join('; ') + '; mật khẩu cũ 401, mật khẩu mới đăng nhập được'; };
R['TC-16'] = async () => { const u = await makeUser(); const other = await makeUser(); const a = await login(u);
  const base = { fullname: 'Tên Mới', phone: u.phone, address: '2 Đường Mới', province: 'Hà Nội', district: 'Hoàng Mai', ward: 'Đại Kim', dob: '1999-01-01', gender: 'male' };
  const r1 = await a.put('/api/auth/profile').send(base); expectStatus(r1, 200, 'cập nhật hợp lệ');
  assert(r1.body.user.fullname === 'Tên Mới', 'Họ tên chưa cập nhật');
  const r2 = await a.put('/api/auth/profile').send({ ...base, phone: other.phone });
  expectStatus(r2, 409, 'trùng phone');
  const r3 = await a.put('/api/auth/profile').send({ ...base, gender: 'xyz' });
  expectStatus(r3, 400, 'gender sai');
  return 'Cập nhật hợp lệ 200; trùng phone 409; gender sai 400'; };

R['TC-17'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  const r = await addCart(a, p.variantId, 2); expectStatus(r, 201, 'thêm giỏ');
  const cart = await a.get('/api/cart'); expectStatus(cart, 200, 'xem giỏ');
  assert(cart.body.items.length === 1 && cart.body.subtotal === 1000000, `Giỏ sai: ${JSON.stringify(cart.body).slice(0, 200)}`);
  return 'Thêm giỏ 201, 1 dòng, tạm tính 1.000.000'; };
R['TC-18'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await addCart(a, p.variantId, 1); const r = await addCart(a, p.variantId, 2); expectStatus(r, 201);
  const cart = await a.get('/api/cart');
  assert(cart.body.items.length === 1 && cart.body.items[0].quantity === 3 && cart.body.subtotal === 1500000, 'Không cộng dồn đúng');
  return 'Một dòng số lượng 3, tạm tính 1.500.000'; };
R['TC-19'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 3); const out = [];
  for (const q of [0, -1, 1.5, 4]) { const r = await addCart(a, p.variantId, q); out.push(expectStatus(r, 400, `quantity=${q}`)); }
  const cart = await a.get('/api/cart'); assert(cart.body.items.length === 0, 'Giỏ bị thay đổi');
  return out.join('; ') + '; giỏ vẫn trống'; };
R['TC-20'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 5, 0);
  const r1 = await addCart(a, 99999999, 1); expectStatus(r1, 404, 'biến thể không tồn tại');
  const r2 = await addCart(a, p.variantId, 1); expectStatus(r2, 404, 'sản phẩm ngừng bán');
  return 'Biến thể không tồn tại 404; sản phẩm ngừng bán 404'; };
R['TC-21'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await addCart(a, p.variantId, 1); const cart1 = await a.get('/api/cart');
  const itemId = cart1.body.items[0].id;
  const r = await a.put(`/api/cart/items/${itemId}`).send({ quantity: 4 }); expectStatus(r, 200);
  const cart = await a.get('/api/cart');
  assert(cart.body.items[0].quantity === 4 && cart.body.subtotal === 2000000, 'Cập nhật sai');
  return 'Số lượng thành 4, tạm tính 2.000.000'; };
R['TC-22'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 3);
  await addCart(a, p.variantId, 1); const itemId = (await a.get('/api/cart')).body.items[0].id; const out = [];
  for (const q of [0, 4]) out.push(expectStatus(await a.put(`/api/cart/items/${itemId}`).send({ quantity: q }), 400, `quantity=${q}`));
  const cart = await a.get('/api/cart'); assert(cart.body.items[0].quantity === 1, 'Số lượng bị đổi');
  return out.join('; ') + '; số lượng giữ nguyên 1'; };
R['TC-23'] = async () => { const uA = await makeUser(); const uB = await makeUser();
  const a = await login(uA); const b = await login(uB); const p = await makeProduct(500000, 10);
  await addCart(a, p.variantId, 1); const itemId = (await a.get('/api/cart')).body.items[0].id;
  expectStatus(await b.put(`/api/cart/items/${itemId}`).send({ quantity: 2 }), 404, 'B sửa giỏ A');
  expectStatus(await b.delete(`/api/cart/items/${itemId}`), 404, 'B xóa giỏ A');
  const cart = await a.get('/api/cart'); assert(cart.body.items[0].quantity === 1, 'Giỏ A bị đổi');
  return 'B sửa/xóa dòng giỏ của A đều 404, giỏ A nguyên vẹn'; };
R['TC-24'] = async () => { const u = await makeUser(); const a = await login(u);
  const p1 = await makeProduct(500000, 10); const p2 = await makeProduct(600000, 10);
  await addCart(a, p1.variantId, 1); await addCart(a, p2.variantId, 1);
  const items = (await a.get('/api/cart')).body.items;
  expectStatus(await a.delete(`/api/cart/items/${items[0].id}`), 200, 'xóa một dòng');
  let cart = await a.get('/api/cart'); assert(cart.body.items.length === 1, 'Chưa xóa đúng một dòng');
  expectStatus(await a.delete('/api/cart'), 200, 'xóa toàn bộ');
  cart = await a.get('/api/cart'); assert(cart.body.items.length === 0 && cart.body.subtotal === 0, 'Giỏ chưa trống');
  return 'Xóa một dòng còn 1; xóa toàn bộ giỏ trống, tạm tính 0'; };
R['TC-25'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await addCart(a, p.variantId, 2);
  const r = await a.post('/api/orders').send(orderBody()); expectStatus(r, 201, 'đặt COD');
  const o = r.body.order || r.body;
  assert(o.status === 'pending' && o.totalAmount === 1000000 && o.shippingFee === 0, `Đơn sai: ${JSON.stringify(o).slice(0, 240)}`);
  assert(await stockOf(p.variantId) === 8, 'Tồn kho chưa giảm 2');
  const cart = await a.get('/api/cart'); assert(cart.body.items.length === 0, 'Giỏ chưa trống');
  return `Đơn #${o.id} pending, tổng 1.000.000, ship 0, tồn còn 8, giỏ trống`; };
R['TC-26'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await addCart(a, p.variantId, 1);
  const r = await a.post('/api/orders').send(orderBody({ shippingMethod: 'express' })); expectStatus(r, 201);
  const o = r.body.order || r.body;
  assert(o.shippingFee === 30000 && o.totalAmount === 530000, `Phí/tổng sai ${o.shippingFee}/${o.totalAmount}`);
  return 'Giao nhanh phí 30.000, tổng 530.000'; };
R['TC-27'] = async () => { const u = await makeUser(); const a = await login(u);
  const before = (await db.get('SELECT COUNT(*) c FROM orders WHERE user_id = ?', [u.id])).c;
  const r = await a.post('/api/orders').send(orderBody()); expectStatus(r, 400, 'giỏ trống');
  const after = (await db.get('SELECT COUNT(*) c FROM orders WHERE user_id = ?', [u.id])).c;
  assert(before === after, 'Vẫn tạo đơn');
  return 'Giỏ trống bị 400, không tạo đơn'; };
R['TC-28'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await addCart(a, p.variantId, 1); const out = [];
  out.push(expectStatus(await a.post('/api/orders').send(orderBody({ shippingAddress: '' })), 400, 'thiếu địa chỉ'));
  out.push(expectStatus(await a.post('/api/orders').send(orderBody({ shippingPhone: '090123456' })), 400, 'phone 9 số'));
  const cart = await a.get('/api/cart'); assert(cart.body.items.length === 1, 'Giỏ bị xóa');
  return out.join('; ') + '; giỏ giữ nguyên'; };
R['TC-29'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await addCart(a, p.variantId, 1); const out = [];
  out.push(expectStatus(await a.post('/api/orders').send(orderBody({ notes: 'x'.repeat(501) })), 400, 'notes 501'));
  out.push(expectStatus(await a.post('/api/orders').send(orderBody({ shippingMethod: 'teleport' })), 400, 'shipping lạ'));
  out.push(expectStatus(await a.post('/api/orders').send(orderBody({ paymentMethod: 'bitcoin' })), 400, 'payment lạ'));
  return out.join('; '); };
R['TC-30'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 5);
  await addCart(a, p.variantId, 3);
  await db.run('UPDATE product_variants SET stock = 2 WHERE id = ?', [p.variantId]);
  const r = await a.post('/api/orders').send(orderBody()); expectStatus(r, 400, 'tồn giảm còn 2');
  const cnt = (await db.get('SELECT COUNT(*) c FROM orders WHERE user_id = ?', [u.id])).c;
  assert(cnt === 0, 'Có đơn dở dang');
  const cart = await a.get('/api/cart'); assert(cart.body.items.length === 1, 'Giỏ bị xóa');
  return 'Đặt hàng bị 400 không đủ hàng, không có đơn dở dang, giỏ giữ nguyên'; };
R['TC-31'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 5);
  await addCart(a, p.variantId, 1);
  await db.run('UPDATE products SET is_active = 0 WHERE id = ?', [p.id]);
  const r = await a.post('/api/orders').send(orderBody()); expectStatus(r, 400, 'hàng ngừng bán');
  const cnt = (await db.get('SELECT COUNT(*) c FROM orders WHERE user_id = ?', [u.id])).c;
  assert(cnt === 0, 'Vẫn tạo đơn');
  return 'Hàng ngừng bán trong giỏ bị chặn 400, không tạo đơn'; };
R['TC-32'] = async () => { const uA = await makeUser(); const uB = await makeUser();
  const a = await login(uA); const b = await login(uB); const p = await makeProduct(500000, 10);
  await addCart(a, p.variantId, 1);
  const r = await a.post('/api/orders').send(orderBody()); const o = r.body.order || r.body;
  const mine = await a.get('/api/orders/my'); expectStatus(mine, 200, 'đơn của tôi');
  const detail = await a.get(`/api/orders/${o.id}`); expectStatus(detail, 200, 'chi tiết của A');
  const other = await b.get(`/api/orders/${o.id}`); expectStatus(other, 403, 'B xem đơn A');
  return 'A xem được đơn của mình; B xem đơn A bị 403'; };
R['TC-33'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await addCart(a, p.variantId, 2);
  const r = await a.post('/api/orders').send(orderBody()); const o = r.body.order || r.body;
  assert(await stockOf(p.variantId) === 8, 'Tồn chưa trừ');
  const c = await a.post(`/api/orders/${o.id}/cancel`).send({}); expectStatus(c, 200, 'hủy đơn');
  const co = c.body.order || c.body; assert(co.status === 'cancelled', 'Chưa cancelled');
  assert(await stockOf(p.variantId) === 10, 'Tồn chưa hoàn');
  return 'Đơn cancelled, tồn kho hoàn từ 8 về 10'; };
R['TC-34'] = async () => { const u = await makeUser(); const other = await makeUser();
  const a = await login(u); const b = await login(other); const p = await makeProduct(500000, 20);
  async function mkOrder() { await addCart(a, p.variantId, 1);
    const r = await a.post('/api/orders').send(orderBody()); return (r.body.order || r.body).id; }
  const idShip = await mkOrder(); await db.run("UPDATE orders SET status='shipping' WHERE id=?", [idShip]);
  expectStatus(await a.post(`/api/orders/${idShip}/cancel`).send({}), 400, 'hủy đơn shipping');
  const idDel = await mkOrder(); await db.run("UPDATE orders SET status='delivered' WHERE id=?", [idDel]);
  expectStatus(await a.post(`/api/orders/${idDel}/cancel`).send({}), 400, 'hủy đơn delivered');
  const idMine = await mkOrder();
  expectStatus(await b.post(`/api/orders/${idMine}/cancel`).send({}), 403, 'hủy đơn người khác');
  return 'Hủy shipping/delivered bị 400; hủy đơn người khác bị 403'; };
R['TC-35'] = async () => { const u = await makeUser(); const admin = await makeUser('admin');
  const a = await login(u); const adm = await login(admin); const p = await makeProduct(500000, 20);
  await addCart(a, p.variantId, 1);
  const r = await a.post('/api/orders').send(orderBody()); const o = r.body.order || r.body;
  expectStatus(await adm.patch(`/api/admin/orders/${o.id}/status`).send({ status: 'delivered' }), 400, 'pending→delivered');
  expectStatus(await adm.patch(`/api/admin/orders/${o.id}/status`).send({ status: 'shipping' }), 200, 'pending→shipping');
  const d = await adm.patch(`/api/admin/orders/${o.id}/status`).send({ status: 'delivered' });
  expectStatus(d, 200, 'shipping→delivered');
  const row = await db.get('SELECT status, payment_status FROM orders WHERE id = ?', [o.id]);
  assert(row.status === 'delivered' && row.payment_status === 'paid', 'COD delivered chưa paid');
  await addCart(a, p.variantId, 1);
  const r2 = await a.post('/api/orders').send(orderBody({ paymentMethod: 'bank_transfer' }));
  const o2 = r2.body.order || r2.body;
  expectStatus(await adm.patch(`/api/admin/orders/${o2.id}/status`).send({ status: 'shipping' }), 400, 'chưa trả tiền mà giao');
  return 'Nhảy cóc 400; COD giao xong thành paid; đơn chuyển khoản chưa trả không được giao (400)'; };
R['TC-36'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await addCart(a, p.variantId, 2);
  const r1 = await a.post('/api/orders').send(orderBody({ paymentMethod: 'bank_transfer' }));
  const o1 = r1.body.order || r1.body;
  await addCart(a, p.variantId, 1);
  const r2 = await a.post('/api/orders').send(orderBody({ paymentMethod: 'bank_transfer' }));
  const o2 = r2.body.order || r2.body;
  await db.run("UPDATE orders SET payment_status='pending' WHERE id=?", [o2.id]);
  await db.run("UPDATE orders SET created_at = datetime('now','-31 minutes') WHERE id IN (?,?)", [o1.id, o2.id]);
  const stockBefore = await stockOf(p.variantId);
  await a.get('/api/orders/my');
  const rows = await db.all('SELECT id, status, payment_status FROM orders WHERE id IN (?,?) ORDER BY id', [o1.id, o2.id]);
  assert(rows[0].status === 'cancelled', `Đơn unpaid chưa tự hủy: ${rows[0].status}`);
  assert(rows[1].status === 'pending' && rows[1].payment_status === 'pending', 'Đơn chờ xác nhận bị hủy oan');
  assert(await stockOf(p.variantId) === stockBefore + 2, 'Tồn kho đơn hết hạn chưa hoàn');
  return 'Đơn unpaid quá 30 phút tự cancelled + hoàn 2 tồn; đơn pending chờ xác nhận giữ nguyên'; };

async function cartWith(agent, price, qty = 1, stock = 20) {
  const p = await makeProduct(price, stock); await addCart(agent, p.variantId, qty); return p;
}
R['TC-37'] = async () => { const tag = uniq('L').toUpperCase();
  await makeCoupon(`${tag}OK`);
  await makeCoupon(`${tag}OFF`, { active: 0 });
  await makeCoupon(`${tag}EXP`, { expires: '2000-01-01 00:00:00' });
  await makeCoupon(`${tag}FUT`, { starts: '2999-01-01 00:00:00' });
  await makeCoupon(`${tag}FULL`, { limit: 1, used: 1 });
  const r = await csrfAgent().get('/api/coupons'); expectStatus(r, 200, 'danh sách công khai');
  const codes = r.body.coupons.map((c) => c.code);
  assert(codes.includes(`${tag}OK`), 'Thiếu mã hợp lệ');
  for (const suf of ['OFF', 'EXP', 'FUT', 'FULL']) assert(!codes.includes(`${tag}${suf}`), `Mã ${suf} vẫn xuất hiện`);
  return 'Chỉ mã active trong hạn còn lượt xuất hiện'; };
R['TC-38'] = async () => { const u = await makeUser(); const a = await login(u);
  await makeCoupon('WELCOME10'); await cartWith(a, 500000);
  const r = await a.post('/api/coupons/validate').send({ code: 'WELCOME10' }); expectStatus(r, 200);
  assert(r.body.discountAmount === 50000 && r.body.totalAfterDiscount === 450000, `Giảm sai ${r.body.discountAmount}`);
  return 'Đúng ngưỡng 500.000: giảm 50.000, còn 450.000'; };
R['TC-39'] = async () => { const u = await makeUser(); const a = await login(u);
  await makeCoupon('WELCOME10'); await cartWith(a, 499999);
  const r = await a.post('/api/coupons/validate').send({ code: 'WELCOME10' });
  return expectStatus(r, 400, 'tạm tính 499.999'); };
R['TC-40'] = async () => { const u = await makeUser(); const a = await login(u);
  await makeCoupon('SALE15', { value: 15, min: 1500000, max: 300000 }); await cartWith(a, 2500000);
  const r = await a.post('/api/coupons/validate').send({ code: 'SALE15' }); expectStatus(r, 200);
  assert(r.body.discountAmount === 300000, `Chưa chạm trần: ${r.body.discountAmount}`);
  return '15% của 2.500.000 bị trần còn 300.000'; };
R['TC-41'] = async () => { const u = await makeUser(); const a = await login(u);
  await makeCoupon('GIAM50K', { type: 'fixed', value: 50000, min: 1000000, max: 0 }); await cartWith(a, 1000000);
  const r = await a.post('/api/coupons/validate').send({ code: 'GIAM50K' }); expectStatus(r, 200);
  assert(r.body.discountAmount === 50000 && r.body.totalAfterDiscount === 950000, 'Giảm cố định sai');
  return 'Đúng ngưỡng 1.000.000: giảm 50.000, còn 950.000'; };
R['TC-42'] = async () => { const u = await makeUser(); const a = await login(u);
  await makeCoupon('WELCOME10'); await cartWith(a, 500000);
  const r = await a.post('/api/coupons/validate').send({ code: ' welcome10 ' }); expectStatus(r, 200);
  assert(r.body.discountAmount === 50000, 'Giảm sai');
  return 'Mã " welcome10 " được chuẩn hoá và áp dụng'; };
R['TC-43'] = async () => { const u = await makeUser(); const a = await login(u); await cartWith(a, 500000);
  expectStatus(await a.post('/api/coupons/validate').send({ code: 'KHONGCO' }), 404, 'mã không tồn tại');
  expectStatus(await a.post('/api/coupons/validate').send({ code: '!!' }), 400, 'mã sai định dạng');
  return 'Mã không tồn tại 404; mã sai định dạng 400'; };
R['TC-44'] = async () => { const u = await makeUser(); const a = await login(u);
  await makeCoupon('TATMA10', { active: 0 }); await cartWith(a, 500000);
  return expectStatus(await a.post('/api/coupons/validate').send({ code: 'TATMA10' }), 400, 'mã đã tắt'); };
R['TC-45'] = async () => { const u = await makeUser(); const a = await login(u);
  await makeCoupon('SAPTOI10', { starts: '2999-01-01 00:00:00' }); await cartWith(a, 500000);
  return expectStatus(await a.post('/api/coupons/validate').send({ code: 'SAPTOI10' }), 400, 'mã chưa bắt đầu'); };
R['TC-46'] = async () => { const u = await makeUser(); const a = await login(u);
  await makeCoupon('HETHAN10', { expires: '2000-01-01 00:00:00' }); await cartWith(a, 500000);
  return expectStatus(await a.post('/api/coupons/validate').send({ code: 'HETHAN10' }), 400, 'mã hết hạn'); };
R['TC-47'] = async () => { const u = await makeUser(); const a = await login(u);
  await makeCoupon('HETLUOT', { limit: 1, used: 1 }); await cartWith(a, 500000);
  return expectStatus(await a.post('/api/coupons/validate').send({ code: 'HETLUOT' }), 400, 'hết lượt toàn hệ thống'); };
R['TC-48'] = async () => { const u = await makeUser(); const a = await login(u);
  await makeCoupon('WELCOME10'); await cartWith(a, 500000);
  const o = await a.post('/api/orders').send(orderBody({ couponCode: 'WELCOME10' })); expectStatus(o, 201, 'đơn dùng mã');
  await cartWith(a, 500000);
  const r = await a.post('/api/coupons/validate').send({ code: 'WELCOME10' });
  return expectStatus(r, 400, 'dùng lại cùng mã'); };
R['TC-49'] = async () => { const u = await makeUser(); const a = await login(u);
  await makeCoupon('WELCOME10');
  const r1 = await a.post('/api/coupons/validate').send({ code: 'WELCOME10' });
  expectStatus(r1, 400, 'giỏ trống');
  const p = await cartWith(a, 500000);
  await db.run('UPDATE products SET is_active = 0 WHERE id = ?', [p.id]);
  const r2 = await a.post('/api/coupons/validate').send({ code: 'WELCOME10' });
  expectStatus(r2, 400, 'giỏ chỉ có hàng ngừng bán');
  return 'Giỏ trống bị 400; giỏ chỉ có hàng ngừng bán cũng bị từ chối'; };
R['TC-50'] = async () => { const u = await makeUser(); const a = await login(u);
  const c = await makeCoupon('WELCOME10'); await cartWith(a, 500000);
  const r = await a.post('/api/orders').send(orderBody({ couponCode: 'WELCOME10' })); expectStatus(r, 201, 'đặt kèm mã');
  const o = r.body.order || r.body;
  assert(o.discountAmount === 50000 && o.totalAmount === 450000, `Tổng sai ${o.discountAmount}/${o.totalAmount}`);
  const row = await db.get('SELECT used_count FROM coupons WHERE id = ?', [c.id]);
  assert(row.used_count === 1, 'used_count chưa tăng');
  const red = await db.get('SELECT status FROM coupon_redemptions WHERE order_id = ?', [o.id]);
  assert(red && red.status === 'used', 'Redemption chưa used');
  return 'Tổng 450.000, used_count=1, redemption used'; };
R['TC-51'] = async () => { const u = await makeUser(); const a = await login(u);
  const c = await makeCoupon('WELCOME10'); await cartWith(a, 500000);
  const r = await a.post('/api/orders').send(orderBody({ couponCode: 'WELCOME10' }));
  const o = r.body.order || r.body;
  expectStatus(await a.post(`/api/orders/${o.id}/cancel`).send({}), 200, 'hủy đơn dùng mã');
  const row = await db.get('SELECT used_count FROM coupons WHERE id = ?', [c.id]);
  assert(row.used_count === 0, 'used_count chưa hoàn');
  const red = await db.get('SELECT status FROM coupon_redemptions WHERE order_id = ?', [o.id]);
  assert(red.status === 'released', 'Redemption chưa released');
  await cartWith(a, 500000);
  const v = await a.post('/api/coupons/validate').send({ code: 'WELCOME10' }); expectStatus(v, 200, 'áp lại sau hủy');
  return 'Hủy đơn hoàn lượt (used_count=0, released), áp lại thành công'; };
R['TC-52'] = async () => { const admin = await makeUser('admin'); const adm = await login(admin);
  const code = uniq('NEW').toUpperCase();
  const r = await adm.post('/api/admin/coupons').send({ code, description: 'Mã mới', discountType: 'percent',
    discountValue: 20, minSubtotal: 300000, maxDiscount: 100000, usageLimit: 0, perUserLimit: 1 });
  expectStatus(r, 201, 'admin tạo mã');
  const list = await adm.get('/api/admin/coupons'); expectStatus(list, 200, 'danh sách admin');
  assert(list.body.coupons.some((c) => c.code === code), 'Mã mới không xuất hiện');
  return `Admin tạo mã ${code} 201 và thấy trong danh sách`; };
R['TC-53'] = async () => { const admin = await makeUser('admin'); const adm = await login(admin);
  await makeCoupon('WELCOME10'); const out = [];
  out.push(expectStatus(await adm.post('/api/admin/coupons').send({ code: 'WELCOME10', discountType: 'percent', discountValue: 10 }), 409, 'trùng mã'));
  out.push(expectStatus(await adm.post('/api/admin/coupons').send({ code: 'QUA90', discountType: 'percent', discountValue: 91 }), 400, 'percent 91'));
  out.push(expectStatus(await adm.post('/api/admin/coupons').send({ code: 'a!', discountType: 'percent', discountValue: 10 }), 400, 'mã sai định dạng'));
  return out.join('; '); };
R['TC-54'] = async () => { const admin = await makeUser('admin'); const adm = await login(admin);
  const c = await makeCoupon(uniq('EDIT').toUpperCase());
  const r1 = await adm.put(`/api/admin/coupons/${c.id}`).send({ minSubtotal: 700000 });
  expectStatus(r1, 200, 'sửa minSubtotal');
  assert(r1.body.coupon.minSubtotal === 700000, 'Chưa sửa minSubtotal');
  const r2 = await adm.put(`/api/admin/coupons/${c.id}`).send({ discountValue: 95 });
  expectStatus(r2, 400, 'sửa percent 95');
  return 'Sửa minSubtotal thành 700.000; sửa percent 95 bị 400'; };
R['TC-55'] = async () => { const admin = await makeUser('admin'); const adm = await login(admin);
  const u = await makeUser(); const a = await login(u);
  const c = await makeCoupon('BATTA10'); await cartWith(a, 500000);
  expectStatus(await adm.patch(`/api/admin/coupons/${c.id}/toggle`).send({}), 200, 'admin tắt mã');
  expectStatus(await a.post('/api/coupons/validate').send({ code: 'BATTA10' }), 400, 'validate khi tắt');
  expectStatus(await adm.patch(`/api/admin/coupons/${c.id}/toggle`).send({}), 200, 'admin bật mã');
  expectStatus(await a.post('/api/coupons/validate').send({ code: 'BATTA10' }), 200, 'validate khi bật');
  return 'Tắt mã validate 400; bật lại validate 200'; };
R['TC-56'] = async () => { const u = await makeUser(); const a = await login(u);
  expectStatus(await a.get('/api/admin/coupons'), 403, 'khách GET admin coupons');
  expectStatus(await a.post('/api/admin/coupons').send({ code: 'HACK10', discountType: 'percent', discountValue: 10 }), 403, 'khách POST admin coupons');
  const guest = csrfAgent();
  expectStatus(await guest.get('/api/admin/coupons'), 401, 'chưa đăng nhập GET admin coupons');
  return 'Khách thường 403, chưa đăng nhập 401 với API admin mã giảm giá'; };

R['TC-57'] = async () => { const buyer = await makeUser(); const other = await makeUser();
  const p = await makeProduct(500000, 10);
  const o1 = await deliveredOrder(buyer, p);
  const u2 = await makeUser(); const o2 = await deliveredOrder(u2, p);
  await db.run('INSERT INTO product_reviews (user_id, product_id, order_id, rating, comment) VALUES (?,?,?,?,?)', [buyer.id, p.id, o1, 5, 'Tốt']);
  await db.run('INSERT INTO product_reviews (user_id, product_id, order_id, rating, comment) VALUES (?,?,?,?,?)', [u2.id, p.id, o2, 3, 'Ổn']);
  const aBuyer = await login(buyer); const aOther = await login(other);
  const r1 = await aBuyer.get(`/api/products/${p.id}/reviews`); expectStatus(r1, 200);
  assert(r1.body.summary.average === 4 && r1.body.summary.count === 2, `Summary sai ${JSON.stringify(r1.body.summary)}`);
  assert(r1.body.summary.distribution[5] === 1 && r1.body.summary.distribution[3] === 1, 'Phân bố sao sai');
  assert(r1.body.canReview === true, 'Người đã mua canReview phải true');
  const r2 = await aOther.get(`/api/products/${p.id}/reviews`);
  assert(r2.body.canReview === false, 'Người chưa mua canReview phải false');
  return 'Trung bình 4.0, count 2, phân bố đúng, canReview đúng theo khách'; };
R['TC-58'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await deliveredOrder(u, p);
  const r = await a.post(`/api/products/${p.id}/reviews`).send({ rating: 5, comment: 'Giày đẹp, đúng size' });
  expectStatus(r, 201, 'viết đánh giá');
  const list = await a.get(`/api/products/${p.id}/reviews`);
  assert(list.body.reviews.length === 1 && list.body.reviews[0].verifiedPurchase === true, 'Đánh giá chưa xuất hiện/verified');
  return 'Đánh giá 201, xuất hiện với nhãn đã mua hàng'; };
R['TC-59'] = async () => { const p = await makeProduct(500000, 10);
  const u1 = await makeUser(); const a1 = await login(u1);
  expectStatus(await a1.post(`/api/products/${p.id}/reviews`).send({ rating: 5, comment: 'Chưa mua' }), 403, 'chưa mua');
  const u2 = await makeUser(); const a2 = await login(u2);
  const o = await db.run(`INSERT INTO orders (user_id, status, shipping_name, shipping_phone, shipping_address, total_amount)
    VALUES (?, 'pending', 'A', '0901234567', 'HN', ?)`, [u2.id, p.price]);
  await db.run(`INSERT INTO order_items (order_id, product_id, variant_id, product_name, size, color, unit_price, quantity)
    VALUES (?, ?, ?, 'Giày', 42, 'Black', ?, 1)`, [o.lastInsertRowid, p.id, p.variantId, p.price]);
  expectStatus(await a2.post(`/api/products/${p.id}/reviews`).send({ rating: 5, comment: 'Chưa giao' }), 403, 'đơn pending');
  return 'Chưa mua và đơn pending đều bị 403'; };
R['TC-60'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await deliveredOrder(u, p); const out = [];
  for (const rating of [0, 6, 3.5]) out.push(expectStatus(await a.post(`/api/products/${p.id}/reviews`).send({ rating, comment: 'x' }), 400, `rating=${rating}`));
  return out.join('; '); };
R['TC-61'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await deliveredOrder(u, p);
  const r1 = await a.post(`/api/products/${p.id}/reviews`).send({ rating: 4, comment: 'x'.repeat(1000) });
  expectStatus(r1, 201, 'comment 1000');
  const r2 = await a.post(`/api/products/${p.id}/reviews`).send({ rating: 4, comment: 'x'.repeat(1001) });
  expectStatus(r2, 400, 'comment 1001');
  return 'Comment 1000 ký tự được nhận, 1001 bị 400'; };
R['TC-62'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await deliveredOrder(u, p);
  expectStatus(await a.post(`/api/products/${p.id}/reviews`).send({ rating: 5, comment: 'Lần đầu' }), 201, 'đánh giá đầu');
  const r2 = await a.post(`/api/products/${p.id}/reviews`).send({ rating: 2, comment: 'Đổi ý' });
  expectStatus(r2, 200, 'đánh giá lại');
  const list = await a.get(`/api/products/${p.id}/reviews`);
  const mine = list.body.reviews.filter((x) => x.userId === u.id);
  assert(mine.length === 1 && mine[0].rating === 2 && mine[0].comment === 'Đổi ý', 'Bị tạo bản ghi thứ hai/chưa cập nhật');
  return 'Đánh giá lại cập nhật bản ghi cũ, vẫn đúng 1 đánh giá'; };
R['TC-63'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await deliveredOrder(u, p);
  await a.post(`/api/products/${p.id}/reviews`).send({ rating: 5, comment: 'Sẽ xóa' });
  expectStatus(await a.delete(`/api/products/${p.id}/reviews/me`), 200, 'xóa đánh giá của mình');
  const list = await a.get(`/api/products/${p.id}/reviews`);
  assert(list.body.reviews.length === 0, 'Đánh giá chưa biến mất');
  return 'Xóa thành công, danh sách trống'; };
R['TC-64'] = async () => { const uA = await makeUser(); const uB = await makeUser();
  const a = await login(uA); const b = await login(uB); const p = await makeProduct(500000, 10);
  await deliveredOrder(uA, p);
  await a.post(`/api/products/${p.id}/reviews`).send({ rating: 5, comment: 'Của A' });
  expectStatus(await b.delete(`/api/products/${p.id}/reviews/me`), 404, 'B xóa khi chưa có đánh giá');
  const list = await a.get(`/api/products/${p.id}/reviews`);
  assert(list.body.reviews.length === 1, 'Đánh giá của A bị xóa oan');
  return 'B nhận 404, đánh giá của A còn nguyên'; };
R['TC-65'] = async () => { const u = await makeUser(); const admin = await makeUser('admin');
  const a = await login(u); const adm = await login(admin); const p = await makeProduct(500000, 10);
  await deliveredOrder(u, p);
  await a.post(`/api/products/${p.id}/reviews`).send({ rating: 1, comment: 'Spam' });
  const row = await db.get('SELECT id FROM product_reviews WHERE product_id = ?', [p.id]);
  expectStatus(await a.delete(`/api/admin/reviews/${row.id}`), 403, 'khách xóa bằng API admin');
  expectStatus(await adm.delete(`/api/admin/reviews/${row.id}`), 200, 'admin xóa');
  const list = await adm.get(`/api/products/${p.id}/reviews`);
  assert(list.body.reviews.length === 0, 'Đánh giá chưa biến mất');
  return 'Khách 403, admin xóa 200, đánh giá biến mất'; };
R['TC-66'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  await deliveredOrder(u, p);
  await a.post(`/api/products/${p.id}/reviews`).send({ rating: 5, comment: 'Trước khi tắt' });
  await db.run('UPDATE products SET is_active = 0 WHERE id = ?', [p.id]);
  expectStatus(await a.post(`/api/products/${p.id}/reviews`).send({ rating: 4, comment: 'Sau khi tắt' }), 404, 'tạo mới khi ngừng bán');
  const del = await a.delete(`/api/products/${p.id}/reviews/me`);
  expectStatus(del, 200, 'xóa đánh giá cũ khi ngừng bán');
  const row = await db.get('SELECT id FROM product_reviews WHERE product_id = ?', [p.id]);
  assert(!row, 'Đánh giá cũ chưa bị xóa');
  return 'Tạo mới 404; xóa đánh giá cũ thành công 200'; };

R['TC-67'] = async () => { for (let i = 0; i < 5; i++) await makeProduct(500000 + i * 1000, 5);
  const a = csrfAgent(); const times = [];
  for (let i = 0; i < 5; i++) { const t0 = Date.now(); const r = await a.get('/api/products');
    expectStatus(r, 200, `lần ${i + 1}`); times.push(Date.now() - t0); }
  const max = Math.max(...times); const avg = Math.round(times.reduce((s, x) => s + x, 0) / times.length);
  assert(max < 1000, `Max ${max}ms vượt 1000ms`);
  return `5 lần GET /api/products: trung bình ${avg}ms, max ${max}ms (<1000ms)`; };
R['TC-68'] = async () => { const a = csrfAgent();
  const home = await a.get('/'); expectStatus(home, 200, 'trang chủ');
  assert(String(home.text).includes('AESHOP'), 'Trang chủ thiếu AESHOP');
  const health = await a.get('/health'); expectStatus(health, 200, 'health');
  assert(health.body.status === 'ok', 'Health status không ok');
  return 'Trang chủ 200 chứa AESHOP; /health 200 status ok'; };
R['TC-69'] = async () => { const u = await makeUser(); const a = await login(u); const p = await makeProduct(500000, 10);
  const raw = request.agent(app);
  // Reuse login on raw agent without CSRF header
  const s1 = await raw.post('/api/auth/login').send({ identifier: u.email, password: u.password });
  // login itself is state-changing and needs CSRF; use cookie+header only for login, then omit header
  assert(s1.status === 403, `Kỳ vọng login không CSRF bị 403, thực tế ${s1.status}`);
  const ok = await addCart(a, p.variantId, 1); expectStatus(ok, 201, 'có CSRF token');
  return 'Yêu cầu thay đổi dữ liệu không CSRF token bị 403; có token xử lý bình thường'; };
R['TC-70'] = async () => { const u = await makeUser(); const a = csrfAgent();
  await a.post('/api/auth/login').send({ identifier: u.email, password: u.password });
  const code = getLastDevOtp(u.email, 'login');
  const verify = await a.post('/api/auth/otp/verify').send({ email: u.email, purpose: 'login', code });
  expectStatus(verify, 200, 'verify');
  const cookies = [].concat(verify.headers['set-cookie'] || []).join(';');
  assert(/connect\.sid=[^;]+;[^]*HttpOnly/i.test(cookies), `Cookie phiên thiếu HttpOnly: ${cookies.slice(0, 160)}`);
  const me = await a.get('/api/auth/me'); expectStatus(me, 200, '/me');
  const body = JSON.stringify(me.body);
  assert(!/password/i.test(body), 'Phản hồi /me lộ trường mật khẩu');
  return 'Cookie phiên có HttpOnly; /me không chứa password/passwordHash'; };
R['TC-71'] = async () => { const a = csrfAgent();
  const bad = await a.post('/api/auth/login').set('Content-Type', 'application/json').send('{"identifier":');
  assert(bad.status === 400, `JSON hỏng kỳ vọng 400, thực tế ${bad.status}`);
  assert(!/at Object|node_modules|Error:/.test(JSON.stringify(bad.body)), 'Lộ stack trace');
  const nf = await a.get('/api/khong-co'); expectStatus(nf, 404, 'API không tồn tại');
  assert(!/at Object|node_modules/.test(JSON.stringify(nf.body)), '404 lộ stack trace');
  return 'JSON hỏng 400, API lạ 404, đều dạng JSON không lộ stack trace'; };
R['TC-72'] = async () => { const u = await makeUser(); const a = await login(u);
  expectStatus(await a.get('/api/admin/orders'), 403, 'khách gọi admin orders');
  const guest = csrfAgent();
  const inj = await guest.post('/api/auth/login').send({ identifier: "' OR '1'='1", password: 'x' });
  expectStatus(inj, 401, 'chèn SQL đăng nhập');
  const me = await guest.get('/api/auth/me'); expectStatus(me, 401, 'sau chèn SQL');
  return 'Khách gọi API admin 403; chèn SQL đăng nhập 401, không có phiên'; };

(async () => {
  db = await getDb(':memory:');
  const startedAt = new Date().toISOString();
  const results = [];
  for (const meta of C) {
    const [id, yc, kb, pt, cluster, title, type, pre, data, steps, expected, priority, owner] = meta;
    const t0 = Date.now();
    try {
      const actual = await R[id]();
      results.push({ id, yc, kb, pt, cluster, title, type, pre, data, steps, expected, priority, owner,
        result: 'Pass', actual, durationMs: Date.now() - t0 });
      console.log(`${id} Pass - ${actual}`);
    } catch (err) {
      results.push({ id, yc, kb, pt, cluster, title, type, pre, data, steps, expected, priority, owner,
        result: 'Fail', actual: String(err.message || err), durationMs: Date.now() - t0 });
      console.log(`${id} Fail - ${err.message || err}`);
    }
  }
  const summary = { runLabel, startedAt, finishedAt: new Date().toISOString(), total: results.length,
    pass: results.filter((r) => r.result === 'Pass').length,
    fail: results.filter((r) => r.result === 'Fail').length };
  fs.writeFileSync(outJson, JSON.stringify({ summary, results }, null, 2));
  console.log(JSON.stringify(summary));
  await closeDb();
})().catch(async (err) => { console.error(err); try { await closeDb(); } catch (e) {} process.exit(1); });
