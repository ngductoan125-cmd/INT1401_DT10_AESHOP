/* INT1401 - Catalog/Search/Wishlist black-box cases TC-73..TC-84.
 * Usage: node run_catalog_wishlist.js [outJson]
 * In-memory SQLite, fake data only. Also writes catalog-*.csv/json beside this file. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const SUT = process.env.SUT_DIR || path.join(__dirname, '..', '05_HeThong_AESHOP', 'shoestore-cnpm');
process.env.DB_PATH = ':memory:';
process.env.SESSION_SECRET = 'int1401-catalog-test-secret';
delete process.env.SMTP_HOST; delete process.env.SMTP_USER; delete process.env.SMTP_PASS;
const request = require(path.join(SUT, 'node_modules', 'supertest'));
const bcrypt = require(path.join(SUT, 'node_modules', 'bcrypt'));
const app = require(path.join(SUT, 'src', 'app'));
app.set('trust proxy', 1);
const { getDb, closeDb } = require(path.join(SUT, 'src', 'config', 'db'));
const { getLastDevOtp } = require(path.join(SUT, 'src', 'services', 'MailService'));
const PASS_HASH = bcrypt.hashSync('Password123', 10);
let db, seq = 0, ipSeq = 0;
const uniq = (p) => `${p}${++seq}`;
function csrfAgent() {
  const agent = request.agent(app);
  const token = crypto.randomBytes(32).toString('hex');
  const ip = `10.1.${Math.floor(ipSeq / 250)}.${(ipSeq++ % 250) + 1}`;
  for (const m of ['get', 'head', 'post', 'put', 'patch', 'delete']) {
    const orig = agent[m].bind(agent);
    agent[m] = (url) => {
      const t = orig(url).set('Cookie', `csrfToken=${token}`).set('X-Forwarded-For', ip);
      return ['post', 'put', 'patch', 'delete'].includes(m) ? t.set('x-csrf-token', token) : t;
    };
  }
  return agent;
}
async function makeUser() {
  const n = uniq('u');
  const email = `${n}@test.local`;
  const phone = `09${String(30000000 + seq).slice(-8)}`;
  const r = await db.run(`INSERT INTO users (email, username, password_hash, fullname, phone, address, email_verified, role)
    VALUES (?, ?, ?, ?, ?, '1 Đường Kiểm Thử', 1, 'customer')`, [email, n, PASS_HASH, `Người dùng ${n}`, phone]);
  return { id: r.lastInsertRowid, email, password: 'Password123' };
}
async function login(user) {
  const agent = csrfAgent();
  const s1 = await agent.post('/api/auth/login').send({ identifier: user.email, password: user.password });
  assert(s1.status === 200, `login step1 ${s1.status}`);
  const code = getLastDevOtp(user.email, 'login');
  const s2 = await agent.post('/api/auth/otp/verify').send({ email: user.email, purpose: 'login', code });
  assert(s2.status === 200, `login otp ${s2.status}`);
  return agent;
}
async function makeProduct({ name, brand = 'TEST', price = 500000, active = 1, variants = [{ size: 42, color: 'Black', stock: 10 }] }) {
  const id = uniq('p');
  await db.run(`INSERT INTO products (id, name, brand, price, discount, final_price, image, description, rating, reviews, is_active)
    VALUES (?, ?, ?, ?, 0, ?, '/assets/img/mau1.jpg', 'Sản phẩm kiểm thử danh mục', 0, 0, ?)`,
    [id, name || `Giày kiểm thử ${id}`, brand, price, price, active]);
  for (const v of variants)
    await db.run('INSERT INTO product_variants (product_id, size, color, stock) VALUES (?, ?, ?, ?)', [id, v.size, v.color, v.stock]);
  return { id, name: name || `Giày kiểm thử ${id}`, brand, price };
}
function assert(c, m) { if (!c) throw new Error(m); }
function expectStatus(res, status, what = '') {
  assert(res.status === status, `${what} kỳ vọng HTTP ${status}, thực tế ${res.status}: ${JSON.stringify(res.body).slice(0, 220)}`);
  return `HTTP ${status}`;
}
const ids = (res) => (res.body.products || []).map((p) => p.id);

const FOLDER = '06. Danh mục, Tìm kiếm & Yêu thích';
const OWNERS = { TV1: 'Nguyễn Tất Cường', TV2: 'Lê Anh Đức', TV3: 'Nguyễn Đức Toàn', TV4: 'Nguyễn Hữu Huy' };
const REQS = [
  ['YC-37', 'Tìm kiếm sản phẩm theo từ khoá trong tên hoặc hãng, không phân biệt hoa thường; từ khoá không khớp trả danh sách rỗng', 'GET /api/products?q=... khớp một phần tên/hãng (LIKE, escape %_); không khớp trả 200 với products=[]', 'Mã nguồn ProductService.listProducts + ProductRepository.findAll', 'High', 'TV1'],
  ['YC-38', 'Lọc sản phẩm theo hãng, size còn hàng và khoảng giá', 'brand khớp không phân biệt hoa thường; size chỉ lấy sản phẩm có biến thể size đó stock>0; minPrice<=final_price<=maxPrice', 'Mã nguồn ProductRepository.findAll', 'High', 'TV2'],
  ['YC-39', 'Sắp xếp sản phẩm theo giá tăng/giảm hoặc mới nhất; tham số lọc/sắp xếp sai bị từ chối', 'sort thuộc price-asc/price-desc/newest; sort lạ, minPrice>maxPrice, giá âm, size không nguyên dương, từ khoá >100 ký tự trả HTTP 400', 'Mã nguồn ProductService.listProducts', 'Medium', 'TV3'],
  ['YC-40', 'Xem chi tiết sản phẩm đang bán kèm biến thể; sản phẩm ngừng bán hoặc không tồn tại trả 404 và không hiện ở danh sách công khai', 'GET /api/products/:id trả variants/sizes/colors/totalStock; is_active=0 hoặc id lạ trả 404 với khách; danh sách công khai chỉ is_active=1', 'Mã nguồn ProductService.getProductById + ProductRepository', 'High', 'TV4'],
  ['YC-41', 'Khách đã đăng nhập thêm, xem, bỏ và bật/tắt sản phẩm trong danh sách yêu thích; thêm trùng không tạo bản ghi đôi', 'POST /api/wishlist/:id lần đầu 201, thêm lại 200 created=false; GET trả items/count; DELETE bỏ; toggle đổi trạng thái qua lại', 'Mã nguồn ShopFeaturesService wishlist', 'High', 'TV3'],
  ['YC-42', 'Danh sách yêu thích yêu cầu đăng nhập, chỉ chứa sản phẩm đang bán của chính khách đó', 'Chưa đăng nhập gọi API wishlist trả 401; thêm sản phẩm ngừng bán/không tồn tại trả 404; khách khác không thấy mục của khách này', 'Mã nguồn shopRoutes requireAuth + ShopFeaturesService.addToWishlist', 'High', 'TV4'],
];
// [id, yc, title, type, priority, owner, pre, data, steps, expected]
const C = [
  ['TC-73', 'YC-37', 'Tìm kiếm theo một phần tên, không phân biệt hoa thường', 'Functional', 'High', 'TV1',
    'Danh mục có sản phẩm đang bán tên chứa từ khoá kiểm thử riêng của ca',
    "Sản phẩm 'Giày Chạy Bộ KiểmThử73' hãng TESTCAT73 giá 700.000đ size 42 Black tồn 10; từ khoá q='kiểmthử73' viết thường",
    '1. Tạo sản phẩm kiểm thử đang bán.\n2. Gửi GET /api/products?q=kiểmthử73 không cần đăng nhập.\n3. Kiểm tra danh sách trả về có đúng sản phẩm đó.',
    'HTTP 200; products chứa sản phẩm Giày Chạy Bộ KiểmThử73, chứng tỏ tìm một phần tên và không phân biệt hoa thường.'],
  ['TC-74', 'YC-37', 'Tìm kiếm không có kết quả trả danh sách rỗng', 'Functional', 'Medium', 'TV1',
    'Danh mục không có sản phẩm nào chứa từ khoá lạ của ca',
    "Từ khoá q='khongtontai74xyz'; không tạo sản phẩm nào chứa từ này",
    '1. Gửi GET /api/products?q=khongtontai74xyz.\n2. Kiểm tra mã trạng thái và độ dài danh sách.',
    'HTTP 200; products là mảng rỗng, không báo lỗi.'],
  ['TC-75', 'YC-38', 'Lọc theo hãng chỉ trả sản phẩm của hãng đó', 'Functional', 'High', 'TV1',
    'Có 2 sản phẩm đang bán thuộc 2 hãng kiểm thử khác nhau',
    "Sản phẩm A hãng BRAND75A giá 600.000đ; sản phẩm B hãng BRAND75B giá 650.000đ; lọc brand='brand75a' viết thường",
    '1. Tạo 2 sản phẩm 2 hãng.\n2. Gửi GET /api/products?brand=brand75a.\n3. Kiểm tra chỉ còn sản phẩm A.',
    'HTTP 200; danh sách chỉ chứa sản phẩm hãng BRAND75A, không chứa sản phẩm hãng BRAND75B.'],
  ['TC-76', 'YC-38', 'Lọc theo size còn hàng và khoảng giá tại biên', 'Functional', 'High', 'TV2',
    'Có sản phẩm đúng biên giá có size 43 còn hàng, sản phẩm size 43 hết hàng và sản phẩm ngoài khoảng giá',
    'P1 giá 500.000đ size 43 tồn 5; P2 giá 500.000đ size 43 tồn 0; P3 giá 900.000đ size 43 tồn 5; lọc size=43, minPrice=500000, maxPrice=500000, brand=TESTCAT76',
    '1. Tạo 3 sản phẩm cùng hãng kiểm thử.\n2. Gửi GET /api/products?brand=TESTCAT76&size=43&minPrice=500000&maxPrice=500000.\n3. Kiểm tra chỉ còn P1.',
    'HTTP 200; chỉ P1 xuất hiện: đúng biên giá 500.000đ và size 43 còn hàng; P2 hết hàng và P3 ngoài khoảng giá bị loại.'],
  ['TC-77', 'YC-39', 'Sắp xếp giá tăng dần và giảm dần', 'Functional', 'Medium', 'TV2',
    'Có 3 sản phẩm cùng hãng kiểm thử với 3 mức giá khác nhau',
    'Hãng TESTCAT77: giá 800.000đ, 400.000đ, 600.000đ; sort=price-asc rồi sort=price-desc',
    '1. Tạo 3 sản phẩm 3 mức giá.\n2. Gửi GET /api/products?brand=TESTCAT77&sort=price-asc, ghi thứ tự giá.\n3. Gửi lại với sort=price-desc, ghi thứ tự giá.',
    'HTTP 200 cả hai lần; price-asc cho 400.000đ, 600.000đ, 800.000đ; price-desc cho thứ tự ngược lại.'],
  ['TC-78', 'YC-39', 'Tham số sắp xếp/lọc sai bị từ chối HTTP 400', 'Functional', 'Medium', 'TV2',
    'Không cần dữ liệu sản phẩm; khách chưa đăng nhập',
    "sort='gia-re-nhat'; minPrice=900000&maxPrice=100000; size=0; q dài 101 ký tự 'a'",
    '1. Gửi GET /api/products?sort=gia-re-nhat.\n2. Gửi GET /api/products?minPrice=900000&maxPrice=100000.\n3. Gửi GET /api/products?size=0.\n4. Gửi GET với q dài 101 ký tự.',
    'Cả 4 yêu cầu đều HTTP 400 với thông báo tham số không hợp lệ, không trả danh sách.'],
  ['TC-79', 'YC-40', 'Xem chi tiết sản phẩm đang bán kèm biến thể', 'Functional', 'High', 'TV3',
    'Có sản phẩm đang bán với 2 biến thể size/màu',
    "Sản phẩm 'Giày Chi Tiết KiểmThử79' giá 750.000đ; biến thể size 41 White tồn 3 và size 42 Black tồn 7",
    '1. Tạo sản phẩm kèm 2 biến thể.\n2. Gửi GET /api/products/<id>.\n3. Kiểm tra tên, giá, variants, sizes, colors, totalStock.',
    'HTTP 200; chi tiết đúng tên/giá, variants có 2 dòng, sizes chứa 41 và 42, totalStock = 10.'],
  ['TC-80', 'YC-40', 'Sản phẩm ngừng bán và id không tồn tại trả 404, không hiện ở danh sách', 'Functional', 'High', 'TV3',
    'Có sản phẩm is_active=0 với tên/hãng kiểm thử riêng',
    "Sản phẩm ngừng bán hãng TESTCAT80 tên 'Giày Ngừng Bán KiểmThử80'; id lạ 'khong-co-80'",
    '1. Tạo sản phẩm ngừng bán.\n2. Gửi GET /api/products/<id ngừng bán>.\n3. Gửi GET /api/products/khong-co-80.\n4. Gửi GET /api/products?brand=TESTCAT80 kiểm tra danh sách công khai.',
    'Hai yêu cầu chi tiết đều HTTP 404; danh sách công khai theo hãng TESTCAT80 rỗng, sản phẩm ngừng bán không xuất hiện.'],
  ['TC-81', 'YC-41', 'Thêm sản phẩm vào yêu thích và xem danh sách', 'Functional', 'High', 'TV3',
    'Khách test đã đăng nhập qua OTP; danh sách yêu thích trống; có sản phẩm đang bán',
    "Tài khoản khách test @test.local mật khẩu Password123; sản phẩm 'Giày Yêu Thích KiểmThử81' giá 550.000đ size 42 Black tồn 10",
    '1. Đăng nhập khách test.\n2. Gửi POST /api/wishlist/<productId>.\n3. Gửi GET /api/wishlist kiểm tra items và count.',
    'Thêm trả HTTP 201 wishlisted=true count=1; danh sách có đúng sản phẩm đó, count=1.'],
  ['TC-82', 'YC-41', 'Thêm trùng không tạo đôi, toggle bỏ rồi thêm lại', 'Functional', 'Medium', 'TV4',
    'Khách test đã đăng nhập; sản phẩm đang bán chưa có trong yêu thích',
    "Sản phẩm 'Giày Toggle KiểmThử82' giá 560.000đ size 42 Black tồn 10",
    '1. POST /api/wishlist/<id> lần đầu.\n2. POST lại cùng id.\n3. POST /api/wishlist/<id>/toggle để bỏ.\n4. POST toggle lần nữa để thêm lại, kiểm tra count từng bước.',
    'Lần đầu 201 count=1; thêm trùng 200 created=false count vẫn 1; toggle bỏ wishlisted=false count=0; toggle lại wishlisted=true count=1.'],
  ['TC-83', 'YC-41', 'Bỏ khỏi yêu thích và bỏ lại lần nữa vẫn an toàn', 'Functional', 'Medium', 'TV4',
    'Khách test đã đăng nhập và đã có sản phẩm trong yêu thích',
    "Sản phẩm 'Giày Bỏ Thích KiểmThử83' giá 570.000đ size 42 Black tồn 10",
    '1. Thêm sản phẩm vào yêu thích.\n2. Gửi DELETE /api/wishlist/<id>.\n3. Gửi DELETE lại cùng id.\n4. GET /api/wishlist kiểm tra rỗng.',
    'Cả hai lần DELETE đều HTTP 200 wishlisted=false; danh sách cuối rỗng count=0, không lỗi khi bỏ mục không còn tồn tại.'],
  ['TC-84', 'YC-42', 'Chưa đăng nhập bị chặn, thêm hàng ngừng bán 404, khách khác không thấy', 'Security', 'High', 'TV4',
    'Có sản phẩm đang bán, sản phẩm ngừng bán và 2 tài khoản khách test',
    "Sản phẩm đang bán 'Giày Riêng Tư KiểmThử84' 580.000đ; sản phẩm ngừng bán cùng hãng TESTCAT84; khách A và khách B @test.local",
    '1. Chưa đăng nhập gửi GET /api/wishlist và POST /api/wishlist/<id đang bán>.\n2. Đăng nhập khách A, POST thêm sản phẩm ngừng bán.\n3. Khách A thêm sản phẩm đang bán.\n4. Đăng nhập khách B, GET /api/wishlist kiểm tra không thấy mục của A.',
    'Chưa đăng nhập bị HTTP 401; thêm sản phẩm ngừng bán HTTP 404; khách B có danh sách rỗng, không lộ yêu thích của khách A.'],
];

const R = {};
R['TC-73'] = async () => {
  const p = await makeProduct({ name: 'Giày Chạy Bộ KiểmThử73', brand: 'TESTCAT73', price: 700000 });
  const res = await csrfAgent().get('/api/products?q=' + encodeURIComponent('kiểmthử73'));
  expectStatus(res, 200, 'tìm theo tên');
  assert(ids(res).includes(p.id), `không thấy ${p.id} trong ${ids(res)}`);
  return `Tìm q='kiểmthử73' trả HTTP 200, chứa ${p.id} (${p.name})`;
};
R['TC-74'] = async () => {
  const res = await csrfAgent().get('/api/products?q=khongtontai74xyz');
  expectStatus(res, 200, 'tìm không kết quả');
  assert(Array.isArray(res.body.products) && res.body.products.length === 0, `products không rỗng: ${JSON.stringify(res.body).slice(0, 160)}`);
  return 'Tìm từ khoá lạ trả HTTP 200, products=[]';
};
R['TC-75'] = async () => {
  const a = await makeProduct({ name: 'Giày Hãng A KiểmThử75', brand: 'BRAND75A', price: 600000 });
  const b = await makeProduct({ name: 'Giày Hãng B KiểmThử75', brand: 'BRAND75B', price: 650000 });
  const res = await csrfAgent().get('/api/products?brand=brand75a');
  expectStatus(res, 200, 'lọc hãng');
  assert(ids(res).includes(a.id) && !ids(res).includes(b.id), `lọc hãng sai: ${ids(res)}`);
  return `Lọc brand=brand75a chỉ còn ${a.id} (BRAND75A), loại ${b.id} (BRAND75B)`;
};
R['TC-76'] = async () => {
  const p1 = await makeProduct({ name: 'Giày Biên Giá KiểmThử76', brand: 'TESTCAT76', price: 500000, variants: [{ size: 43, color: 'Black', stock: 5 }] });
  const p2 = await makeProduct({ name: 'Giày Hết Size KiểmThử76', brand: 'TESTCAT76', price: 500000, variants: [{ size: 43, color: 'Black', stock: 0 }] });
  const p3 = await makeProduct({ name: 'Giày Ngoài Giá KiểmThử76', brand: 'TESTCAT76', price: 900000, variants: [{ size: 43, color: 'Black', stock: 5 }] });
  const res = await csrfAgent().get('/api/products?brand=TESTCAT76&size=43&minPrice=500000&maxPrice=500000');
  expectStatus(res, 200, 'lọc size+giá');
  assert(JSON.stringify(ids(res)) === JSON.stringify([p1.id]), `kỳ vọng chỉ ${p1.id}, thực tế ${ids(res)} (p2=${p2.id} p3=${p3.id})`);
  return `Lọc size=43 giá đúng 500.000đ chỉ còn ${p1.id}; loại hết hàng ${p2.id} và ngoài giá ${p3.id}`;
};
R['TC-77'] = async () => {
  await makeProduct({ name: 'Giày Giá Cao KiểmThử77', brand: 'TESTCAT77', price: 800000 });
  await makeProduct({ name: 'Giày Giá Thấp KiểmThử77', brand: 'TESTCAT77', price: 400000 });
  await makeProduct({ name: 'Giày Giá Giữa KiểmThử77', brand: 'TESTCAT77', price: 600000 });
  const asc = await csrfAgent().get('/api/products?brand=TESTCAT77&sort=price-asc');
  const desc = await csrfAgent().get('/api/products?brand=TESTCAT77&sort=price-desc');
  expectStatus(asc, 200, 'sort asc'); expectStatus(desc, 200, 'sort desc');
  const pa = asc.body.products.map((p) => p.finalPrice ?? p.price);
  const pd = desc.body.products.map((p) => p.finalPrice ?? p.price);
  assert(JSON.stringify(pa) === '[400000,600000,800000]', `asc sai ${pa}`);
  assert(JSON.stringify(pd) === '[800000,600000,400000]', `desc sai ${pd}`);
  return `price-asc: ${pa.join(', ')}; price-desc: ${pd.join(', ')}`;
};
R['TC-78'] = async () => {
  const g = csrfAgent();
  const cases = ['/api/products?sort=gia-re-nhat', '/api/products?minPrice=900000&maxPrice=100000', '/api/products?size=0', `/api/products?q=${'a'.repeat(101)}`];
  const msgs = [];
  for (const u of cases) { const r = await g.get(u); expectStatus(r, 400, u.slice(0, 40)); msgs.push(r.body.message || r.body.error || JSON.stringify(r.body)); }
  return `4 tham số sai đều HTTP 400: ${msgs.join(' | ')}`;
};
R['TC-79'] = async () => {
  const p = await makeProduct({ name: 'Giày Chi Tiết KiểmThử79', brand: 'TESTCAT79', price: 750000,
    variants: [{ size: 41, color: 'White', stock: 3 }, { size: 42, color: 'Black', stock: 7 }] });
  const res = await csrfAgent().get(`/api/products/${p.id}`);
  expectStatus(res, 200, 'chi tiết');
  const d = res.body.product || res.body;
  assert(d.id === p.id && (d.variants || []).length === 2, `chi tiết sai ${JSON.stringify(d).slice(0, 200)}`);
  assert(d.totalStock === 10, `totalStock=${d.totalStock}`);
  return `Chi tiết ${p.id}: 2 variants, sizes=${JSON.stringify(d.sizes)}, totalStock=${d.totalStock}`;
};
R['TC-80'] = async () => {
  const p = await makeProduct({ name: 'Giày Ngừng Bán KiểmThử80', brand: 'TESTCAT80', price: 500000, active: 0 });
  const g = csrfAgent();
  expectStatus(await g.get(`/api/products/${p.id}`), 404, 'chi tiết ngừng bán');
  expectStatus(await g.get('/api/products/khong-co-80'), 404, 'id lạ');
  const list = await g.get('/api/products?brand=TESTCAT80');
  expectStatus(list, 200, 'danh sách hãng ngừng bán');
  assert(!ids(list).includes(p.id) && list.body.products.length === 0, `ngừng bán vẫn hiện: ${ids(list)}`);
  return `Chi tiết ngừng bán ${p.id} 404, id lạ 404, danh sách TESTCAT80 rỗng`;
};
R['TC-81'] = async () => {
  const agent = await login(await makeUser());
  const p = await makeProduct({ name: 'Giày Yêu Thích KiểmThử81', brand: 'TESTCAT81', price: 550000 });
  const add = await agent.post(`/api/wishlist/${p.id}`);
  expectStatus(add, 201, 'thêm yêu thích');
  assert(add.body.wishlisted === true && add.body.count === 1, JSON.stringify(add.body));
  const list = await agent.get('/api/wishlist');
  expectStatus(list, 200, 'xem yêu thích');
  assert(list.body.count === 1 && list.body.items[0].id === p.id, JSON.stringify(list.body).slice(0, 200));
  return `Thêm ${p.id} HTTP 201 count=1; danh sách count=${list.body.count} chứa đúng sản phẩm`;
};
R['TC-82'] = async () => {
  const agent = await login(await makeUser());
  const p = await makeProduct({ name: 'Giày Toggle KiểmThử82', brand: 'TESTCAT82', price: 560000 });
  expectStatus(await agent.post(`/api/wishlist/${p.id}`), 201, 'thêm lần đầu');
  const dup = await agent.post(`/api/wishlist/${p.id}`);
  expectStatus(dup, 200, 'thêm trùng');
  assert(dup.body.created === false && dup.body.count === 1, JSON.stringify(dup.body));
  const off = await agent.post(`/api/wishlist/${p.id}/toggle`);
  assert(off.body.wishlisted === false && off.body.count === 0, JSON.stringify(off.body));
  const on = await agent.post(`/api/wishlist/${p.id}/toggle`);
  assert(on.body.wishlisted === true && on.body.count === 1, JSON.stringify(on.body));
  return 'Thêm 201, trùng 200 created=false count=1, toggle bỏ count=0, toggle lại count=1';
};
R['TC-83'] = async () => {
  const agent = await login(await makeUser());
  const p = await makeProduct({ name: 'Giày Bỏ Thích KiểmThử83', brand: 'TESTCAT83', price: 570000 });
  expectStatus(await agent.post(`/api/wishlist/${p.id}`), 201, 'thêm trước khi bỏ');
  const d1 = await agent.delete(`/api/wishlist/${p.id}`);
  expectStatus(d1, 200, 'bỏ lần 1');
  const d2 = await agent.delete(`/api/wishlist/${p.id}`);
  expectStatus(d2, 200, 'bỏ lần 2');
  assert(d1.body.count === 0 && d2.body.count === 0, `${JSON.stringify(d1.body)} ${JSON.stringify(d2.body)}`);
  const list = await agent.get('/api/wishlist');
  assert(list.body.count === 0 && list.body.items.length === 0, JSON.stringify(list.body));
  return 'DELETE 2 lần đều HTTP 200 count=0; danh sách cuối rỗng';
};
R['TC-84'] = async () => {
  const p = await makeProduct({ name: 'Giày Riêng Tư KiểmThử84', brand: 'TESTCAT84', price: 580000 });
  const off = await makeProduct({ name: 'Giày Ngừng Bán KiểmThử84', brand: 'TESTCAT84', price: 580000, active: 0 });
  const guest = csrfAgent();
  expectStatus(await guest.get('/api/wishlist'), 401, 'khách xem wishlist');
  expectStatus(await guest.post(`/api/wishlist/${p.id}`), 401, 'khách thêm wishlist');
  const a = await login(await makeUser());
  expectStatus(await a.post(`/api/wishlist/${off.id}`), 404, 'thêm ngừng bán');
  expectStatus(await a.post(`/api/wishlist/${p.id}`), 201, 'A thêm đang bán');
  const b = await login(await makeUser());
  const listB = await b.get('/api/wishlist');
  expectStatus(listB, 200, 'B xem wishlist');
  assert(listB.body.count === 0, `B thấy mục của A: ${JSON.stringify(listB.body)}`);
  return 'Chưa đăng nhập 401, thêm ngừng bán 404, khách B count=0 không thấy mục của A';
};

function csvCell(v) { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
function writeCsv(file, header, rows) {
  fs.writeFileSync(file, '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n');
}
(async () => {
  db = await getDb(':memory:');
  const startedAt = new Date().toISOString();
  const results = [];
  for (const [id, yc, title, type, priority, owner, pre, data, steps, expected] of C) {
    const t0 = Date.now();
    try {
      const actual = await R[id]();
      results.push({ id, yc, title, type, priority, owner: `${owner} ${OWNERS[owner]}`, result: 'Pass', actual, durationMs: Date.now() - t0 });
      console.log(`${id} Pass - ${actual}`);
    } catch (err) {
      results.push({ id, yc, title, type, priority, owner: `${owner} ${OWNERS[owner]}`, result: 'Fail', actual: String(err.message || err), durationMs: Date.now() - t0 });
      console.log(`${id} Fail - ${err.message || err}`);
    }
  }
  const summary = { startedAt, finishedAt: new Date().toISOString(), total: results.length,
    pass: results.filter((r) => r.result === 'Pass').length, fail: results.filter((r) => r.result === 'Fail').length };
  const outJson = process.argv[2] || path.join(__dirname, 'catalog-results.json');
  fs.writeFileSync(outJson, JSON.stringify({ summary, results }, null, 2));
  const byId = Object.fromEntries(results.map((r) => [r.id, r]));
  writeCsv(path.join(__dirname, 'catalog-requirements.csv'),
    ['Summary', 'Issue Type', 'Description', 'Priority', 'Labels', 'Status', 'Assignee'],
    REQS.map(([code, desc, rule, basis, pri, owner]) => [
      `[${code}] ${desc}`, 'Story',
      `Cụm: F. Danh mục, Tìm kiếm & Yêu thích\nLoại: Chức năng\n\nMô tả yêu cầu:\n${desc}\n\nLuật nghiệp vụ / tiêu chí đo:\n${rule}\n\nCơ sở biết yêu cầu: ${basis}\nĐộ tin cậy: Cao\nPhụ trách: ${owner} ${OWNERS[owner]}`,
      pri, `INT1401 ${code} requirement`, 'Done', OWNERS[owner]]));
  writeCsv(path.join(__dirname, 'catalog-cases.csv'),
    ['Test Key', 'Title', 'Description', 'Preconditions', 'Priority', 'Test Steps', 'Data for Steps', 'Expected Results', 'Folder', 'Owner', 'Test Type', 'Test Case Status'],
    C.map(([id, yc, title, type, priority, owner, pre, data, steps, expected]) => [
      id, `[${id}] ${title}`,
      `Requirement nội bộ: ${yc}\nĐiều kiện tiên quyết: ${pre}\nKỹ thuật: Lớp tương đương/giá trị biên theo hành vi API thật; loại ca: ${type}. Chạy tự động qua API bằng run_catalog_wishlist.js trên DB SQLite trong bộ nhớ, dữ liệu giả tái lập mỗi lượt.\nKết quả chạy thật: ${byId[id].result} - ${byId[id].actual}`,
      pre, priority, steps, data, expected, FOLDER, OWNERS[owner], type, 'Published']));
  fs.writeFileSync(path.join(__dirname, 'catalog-mapping.json'), JSON.stringify({
    folder: FOLDER, summary,
    requirements: REQS.map(([code, , , , , owner]) => ({ code, assignee: `${owner} ${OWNERS[owner]}` })),
    cases: results.map((r) => ({ id: r.id, requirement: r.yc, owner: r.owner, result: r.result, actual: r.actual })),
  }, null, 2));
  console.log(JSON.stringify(summary));
  await closeDb();
})().catch(async (err) => { console.error(err); try { await closeDb(); } catch (e) {} process.exit(1); });
