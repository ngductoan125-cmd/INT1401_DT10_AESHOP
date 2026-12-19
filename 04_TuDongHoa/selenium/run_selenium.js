/*
 * INT1401 DT10 - Selenium WebDriver UI tests for AESHOP (nhom web_selenium).
 * Tu khoi dong server AESHOP voi DB tam + seed, chay 18 ca tren Chrome headless,
 * chup anh tung ca va ghi ket qua JSON.
 *
 * Cai dat:  npm install        (trong thu muc nay; can Chrome tren may)
 * Chay:     npm test
 * Tuy chon: CHROME_BIN=/duong/dan/chrome  HEADLESS=0  BASE_URL=http://localhost:3000
 *           (dat BASE_URL de chay tren server da mo san, khong tu khoi dong)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { Builder, By, until, Key } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const SUT = process.env.SUT_DIR ||
  path.join(__dirname, '..', '..', '05_HeThong_AESHOP', 'shoestore-cnpm');
const PORT = Number(process.env.SELENIUM_PORT || 3210);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${PORT}`;
const OUT_DIR = process.env.SELENIUM_OUT || path.join(__dirname, 'ket-qua');
const SHOT_DIR = path.join(OUT_DIR, 'anh-chup');
fs.mkdirSync(SHOT_DIR, { recursive: true });

let server = null;
let serverLog = '';
const otpByEmail = new Map();

function startServer() {
  if (process.env.BASE_URL) return Promise.resolve();
  const dbPath = path.join(os.tmpdir(), `aeshop-selenium-${Date.now()}.sqlite`);
  const env = { ...process.env, PORT: String(PORT), DB_PATH: dbPath,
    SESSION_SECRET: 'int1401-selenium-secret' };
  delete env.SMTP_HOST; delete env.SMTP_USER; delete env.SMTP_PASS;
  const seed = spawnSync(process.execPath, ['src/config/seed.js'], { cwd: SUT, env, encoding: 'utf8' });
  if (seed.status !== 0) throw new Error('Seed loi: ' + seed.stderr);
  server = spawn(process.execPath, ['src/server.js'], { cwd: SUT, env });
  server.stdout.on('data', (d) => {
    const text = d.toString(); serverLog += text;
    for (const m of text.matchAll(/\[DEV OTP\][^:]*cho (\S+): (\d{6})/g)) otpByEmail.set(m[1], m[2]);
  });
  server.stderr.on('data', (d) => { serverLog += d.toString(); });
  return waitHealth();
}
async function waitHealth() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${BASE}/health`); if (r.ok) return; } catch (e) { /* chua len */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Server khong len duoc. Log:\n' + serverLog.slice(-2000));
}
async function waitOtp(email) {
  for (let i = 0; i < 40; i++) {
    if (otpByEmail.has(email)) return otpByEmail.get(email);
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Khong thay OTP dev cho ${email} trong log server`);
}

let driver;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitReady(timeout = 15000) {
  await driver.wait(async () => {
    try {
      return await driver.executeScript('return document.readyState') === 'complete';
    } catch (e) {
      return false;
    }
  }, timeout, 'Trang chua tai xong');
}
async function el(id, timeout = 10000) {
  const e = await driver.wait(until.elementLocated(By.id(id)), timeout);
  await driver.wait(until.elementIsVisible(e), timeout).catch(() => {});
  return e;
}
async function type(id, value) {
  await waitReady();
  const e = await el(id); await e.clear(); await e.sendKeys(value); return e;
}
async function click(id) {
  await waitReady();
  const e = await el(id);
  await driver.executeScript('arguments[0].scrollIntoView({block:"center"})', e);
  try { await e.click(); } catch (err) { await driver.executeScript('arguments[0].click()', e); }
}
async function textOf(id) {
  // Khong cho hien thi: alert an (display:none) se lam moi lan doc treo 10 giay.
  try { return await driver.findElement(By.id(id)).getText(); } catch (e) { return ''; }
}
async function waitText(id, needle, timeout = 10000) {
  await driver.wait(async () => (await textOf(id)).includes(needle), timeout,
    `#${id} khong chua "${needle}"`);
  return textOf(id);
}
async function waitUrl(needle, timeout = 10000) {
  await driver.wait(async () => (await driver.getCurrentUrl()).includes(needle), timeout,
    `URL khong chua "${needle}"`);
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

async function clearCookies() {
  // Mot so ban Chrome headless treo o deleteAllCookies; qua 5 giay thi xoa bang CDP.
  const done = await Promise.race([
    driver.manage().deleteAllCookies().then(() => true).catch(() => false),
    sleep(5000).then(() => false),
  ]);
  if (!done) {
    try { await driver.sendDevToolsCommand('Network.clearBrowserCookies'); } catch (e) { /* bo qua */ }
  }
}
const stamp = Date.now().toString().slice(-8);
const newUser = {
  fullname: 'Nguyen Selenium', username: `sel${stamp}`, email: `sel${stamp}@test.local`,
  phone: `09${stamp}`, password: 'Password123',
};

async function loginWithOtp(email, password) {
  await driver.get(`${BASE}/login`);
  await waitReady();
  await type('email', email); await type('password', password);
  otpByEmail.delete(email); // bo OTP cu (vd dang ky) de cho ma moi cua lan dang nhap nay
  await click('loginSubmitBtn'); await waitUrl('/otp', 15000);
  await waitReady();
  await type('otpCode', await waitOtp(email));
  await click('otpSubmitBtn');
  await driver.wait(async () => {
    const url = await driver.getCurrentUrl();
    if (!url.includes('/otp')) return true;
    const alert = await textOf('otpAlert').catch(() => '');
    if (/không đúng|hết hạn|quá nhiều|thất bại/i.test(alert)) {
      throw new Error(`OTP bi tu choi: ${alert.trim()}`);
    }
    return false;
  }, 15000, 'Dang nhap OTP chua chuyen trang');
  await waitReady();
}

// [id, TC lien quan, ten ca, ham chay]
const CASES = [
['SEL-01', 'TC-68', 'Trang chu hien thi AESHOP va san pham', async () => {
  await driver.get(`${BASE}/`);
  const title = await driver.getTitle();
  assert(title.includes('AESHOP'), `Title sai: ${title}`);
  const body = await driver.findElement(By.tagName('body')).getText();
  assert(body.includes('AESHOP'), 'Trang chu thieu AESHOP');
  return `Title: ${title}`;
}],
['SEL-02', 'TC-67', 'Danh sach san pham loc theo thuong hieu NIKE', async () => {
  await driver.get(`${BASE}/products?brand=NIKE`);
  await driver.wait(async () => (await textOf('catalogGrid')).length > 20, 10000);
  const grid = await textOf('catalogGrid');
  assert(/nike/i.test(grid), 'Luoi san pham khong co Nike');
  return 'Luoi san pham NIKE hien thi';
}],
['SEL-03', 'TC-67', 'Tim kiem san pham tren header', async () => {
  await driver.get(`${BASE}/`);
  await click('searchToggle');
  await type('searchInput', 'Dunk');
  await driver.wait(async () => (await textOf('searchResults')).length > 0, 10000);
  const res = await textOf('searchResults');
  assert(/dunk/i.test(res), `Ket qua tim kiem sai: ${res.slice(0, 120)}`);
  return `Tim thay: ${res.split('\n')[0]}`;
}],
['SEL-04', 'TC-05', 'Dang ky voi so dien thoai sai bi chan', async () => {
  await driver.get(`${BASE}/register`);
  await type('fullname', newUser.fullname); await type('username', newUser.username);
  await type('email', newUser.email); await type('phone', '123');
  await type('password', newUser.password); await type('confirmPassword', newUser.password);
  await click('registerSubmitBtn'); await sleep(600);
  const url = await driver.getCurrentUrl();
  assert(url.includes('/register'), `Van chuyen trang du SDT sai: ${url}`);
  const msg = await driver.executeScript(
    "return document.getElementById('phone').validationMessage");
  assert(msg.length > 0, 'Khong co thong bao loi SDT');
  return `Bi chan tai form: ${msg}`;
}],
['SEL-05', 'TC-01', 'Dang ky hop le chuyen sang trang OTP', async () => {
  await driver.get(`${BASE}/register`);
  await type('fullname', newUser.fullname); await type('username', newUser.username);
  await type('email', newUser.email); await type('phone', newUser.phone);
  await type('password', newUser.password); await type('confirmPassword', newUser.password);
  await click('registerSubmitBtn'); await waitUrl('/otp');
  return 'Dang ky xong, da sang trang nhap OTP';
}],
['SEL-06', 'TC-12', 'Nhap OTP sai bi tu choi', async () => {
  const real = await waitOtp(newUser.email);
  await type('otpCode', real === '000000' ? '111111' : '000000');
  await click('otpSubmitBtn');
  const alert = await waitText('otpAlert', 'không đúng');
  return alert.trim();
}],
['SEL-07', 'TC-01', 'Nhap OTP dung thi dang nhap duoc', async () => {
  await type('otpCode', await waitOtp(newUser.email));
  await click('otpSubmitBtn');
  await driver.wait(async () => !(await driver.getCurrentUrl()).includes('/otp'),
    15000, 'OTP dung nhung chua chuyen trang');
  await driver.get(`${BASE}/profile`);
  const name = await waitText('userName', newUser.fullname);
  return `Ho so hien thi: ${name.trim()}`;
}],
['SEL-08', 'TC-10', 'Dang nhap sai mat khau bi tu choi', async () => {
  await clearCookies();
  await driver.get(`${BASE}/login`);
  await type('email', 'customer@shoestore.vn'); await type('password', 'SaiMatKhau1');
  await click('loginSubmitBtn');
  const alert = await waitText('loginAlert', 'không đúng');
  return alert.trim();
}],
['SEL-09', 'TC-11', 'Dang nhap khach demo bang OTP', async () => {
  await loginWithOtp('customer@shoestore.vn', 'Customer@123');
  await driver.get(`${BASE}/profile`);
  const email = await waitText('userEmail', 'customer@shoestore.vn');
  return `Da dang nhap: ${email.trim()}`;
}],
['SEL-10', 'TC-17', 'Them 2 san pham vao gio tu trang chi tiet', async () => {
  await driver.get(`${BASE}/products/prod1`);
  await driver.wait(async () => (await textOf('p-name')).length > 0, 10000);
  await click('plus'); // so luong 1 -> 2
  await click('addcart');
  await driver.wait(async () => {
    const badge = await driver.findElement(By.id('cartBadge')).getText().catch(() => '');
    const msg = await textOf('detailMessage').catch(() => '');
    return badge.trim() === '2' || /giỏ/i.test(msg);
  }, 10000, 'Gio hang chua cap nhat');
  return 'Gio hang co 2 san pham';
}],
['SEL-11', 'TC-58', 'Bat/tat yeu thich san pham', async () => {
  const btn = await el('wishlistBtn');
  const before = await btn.getAttribute('aria-pressed');
  await click('wishlistBtn');
  await driver.wait(async () =>
    (await (await el('wishlistBtn')).getAttribute('aria-pressed')) !== before,
    10000, 'Trang thai yeu thich khong doi').catch(() => {});
  const after = await (await el('wishlistBtn')).getAttribute('aria-pressed');
  assert(before !== after, `Trang thai yeu thich khong doi (${before} -> ${after})`);
  return `aria-pressed: ${before} -> ${after}`;
}],
['SEL-12', 'TC-43', 'Ap ma giam gia khong ton tai bao loi', async () => {
  await driver.get(`${BASE}/checkout`);
  await driver.wait(async () => (await textOf('orderItemsContainer')).length > 10, 10000);
  await type('couponCode', 'KHONGCO');
  await click('applyCouponBtn');
  const msg = await waitText('couponMsg', 'không tồn tại');
  return msg.trim();
}],
['SEL-13', 'TC-38', 'Ap ma WELCOME10 thanh cong, tong tien giam', async () => {
  const before = await textOf('totalAmount');
  await type('couponCode', 'WELCOME10');
  await click('applyCouponBtn');
  const msg = await waitText('couponMsg', 'thành công');
  const discount = await textOf('discountAmount');
  const after = await textOf('totalAmount');
  assert(before !== after, `Tong tien khong giam (${before} -> ${after})`);
  return `${msg.trim()} | Giam ${discount.trim()} | Tong ${before.trim()} -> ${after.trim()}`;
}],
['SEL-14', 'TC-28', 'Thanh toan voi so dien thoai sai bi chan', async () => {
  await type('shippingName', 'Nguyen Van An');
  await driver.executeScript("document.getElementById('shippingPhone').value='123'");
  await type('shippingAddress', '1 Duong Kiem Thu, Ha Noi');
  await click('placeOrderBtn'); await sleep(600);
  const url = await driver.getCurrentUrl();
  assert(url.includes('/checkout'), 'Van dat duoc don du SDT sai');
  return 'Bi chan tai trang thanh toan';
}],
['SEL-15', 'TC-25', 'Dat hang COD thanh cong', async () => {
  await type('shippingPhone', '0901234567');
  await click('placeOrderBtn');
  await driver.wait(async () => {
    const t = await driver.findElement(By.tagName('body')).getText();
    return /đặt hàng thành công|Đơn hàng #/i.test(t);
  }, 12000, 'Khong thay xac nhan dat hang');
  const body = await driver.findElement(By.tagName('body')).getText();
  const m = body.match(/Đơn hàng #\d+|đặt hàng thành công/i);
  return m ? m[0] : 'Dat hang thanh cong';
}],
['SEL-16', 'TC-32', 'Xem don hang vua dat trong ho so', async () => {
  await driver.get(`${BASE}/profile`);
  await driver.wait(async () => (await textOf('ordersContainer')).length > 10, 10000);
  const orders = await textOf('ordersContainer');
  assert(/đơn|pending|chờ/i.test(orders), 'Khong thay don hang trong ho so');
  return orders.split('\n').slice(0, 2).join(' | ');
}],
['SEL-17', 'TC-59', 'Chua nhan hang thi khong co form danh gia', async () => {
  // Tai khoan moi dang ky o SEL-05 chua co don da giao nao.
  await clearCookies();
  await loginWithOtp(newUser.email, newUser.password);
  await driver.get(`${BASE}/products/prod1`);
  const hint = await waitText('reviewFormContainer', 'sau khi đơn hàng');
  return hint.trim();
}],
['SEL-18', 'TC-56', 'Admin dang nhap va mo tab ma giam gia', async () => {
  await clearCookies();
  await loginWithOtp('admin@shoestore.vn', 'Admin@123');
  await waitUrl('/admin');
  const tab = await driver.findElement(By.css('a[data-tab="couponsTab"]'));
  await driver.executeScript('arguments[0].click()', tab);
  await driver.wait(async () => (await textOf('adminCouponsBody')).includes('WELCOME10'), 10000);
  return 'Tab ma giam gia hien thi WELCOME10';
}],
];

(async () => {
  const startedAt = new Date().toISOString();
  const results = [];
  try {
    await startServer();
    const options = new chrome.Options();
    if (process.env.HEADLESS !== '0') options.addArguments('--headless=new');
    options.addArguments('--no-sandbox', '--disable-dev-shm-usage', '--window-size=1400,1000');
    if (process.env.CHROME_BIN) options.setChromeBinaryPath(process.env.CHROME_BIN);
    driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();
    await driver.manage().setTimeouts({ implicit: 3000, pageLoad: 30000, script: 10000 });
    for (const [id, tc, title, fn] of CASES) {
      const t0 = Date.now();
      console.log(`${id} dang chay - ${title}`);
      try {
        const actual = await fn();
        results.push({ id, tc, title, result: 'Pass', actual, durationMs: Date.now() - t0 });
        console.log(`${id} Pass - ${title}: ${actual}`);
      } catch (err) {
        results.push({ id, tc, title, result: 'Fail', actual: String(err.message || err),
          durationMs: Date.now() - t0 });
        console.log(`${id} Fail - ${title}: ${err.message || err}`);
      }
      try {
        const shot = await driver.takeScreenshot();
        fs.writeFileSync(path.join(SHOT_DIR, `${id}.png`), shot, 'base64');
      } catch (e) { /* bo qua anh neu trang loi */ }
    }
  } finally {
    if (driver) await driver.quit().catch(() => {});
    if (server) server.kill();
  }
  const summary = { startedAt, finishedAt: new Date().toISOString(), baseUrl: BASE,
    total: results.length, pass: results.filter((r) => r.result === 'Pass').length,
    fail: results.filter((r) => r.result === 'Fail').length };
  fs.writeFileSync(path.join(OUT_DIR, 'results-selenium.json'),
    JSON.stringify({ summary, results }, null, 2));
  console.log(JSON.stringify(summary));
  process.exit(summary.fail ? 1 : 0);
})().catch((err) => { console.error(err); if (server) server.kill(); process.exit(1); });
