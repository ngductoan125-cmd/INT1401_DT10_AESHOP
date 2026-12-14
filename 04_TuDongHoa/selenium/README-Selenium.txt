SELENIUM WEBDRIVER - INT1401 DT10 AESHOP (NHOM WEB_SELENIUM)
=============================================================

18 ca giao dien SEL-01..SEL-18 chay tren Chrome that (headless mac dinh).
Script tu seed DB tam, tu khoi dong server o cong 3210, doc OTP dev tu log,
chup anh tung ca va ghi ket-qua/results-selenium.json.

CACH CHAY (can Node.js 20+ va Google Chrome):
  cd 05_HeThong_AESHOP/shoestore-cnpm && npm ci
  cd ../../04_TuDongHoa/selenium && npm install && npm test
  Ky vong: 18/18 Pass, anh chup trong ket-qua/anh-chup.

Tuy chon: HEADLESS=0 de xem trinh duyet, CHROME_BIN=<duong dan chrome>,
BASE_URL=<url> de chay tren server dang mo san.
Bang chung lan chay chot: 03_BangChung/selenium/ (18 anh + JSON + log).
