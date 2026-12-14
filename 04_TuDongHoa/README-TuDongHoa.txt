TU DONG HOA INT1401 DT10 AESHOP - NHOM WEB_SELENIUM
==================================================

Muc 1 (Selenium WebDriver, 18 ca giao dien SEL-01..SEL-18):
  cd 05_HeThong_AESHOP/shoestore-cnpm && npm ci
  cd ../../04_TuDongHoa/selenium && npm install && npm test
  Can Node.js 20+ va Google Chrome. Ky vong: 18/18 Pass, anh chup tung ca.
  Chi tiet: selenium/README-Selenium.txt

Muc 3 (unit + coverage):
  cd 05_HeThong_AESHOP/shoestore-cnpm && npm test
  Ky vong: 111 test Pass, coverage statements 83,06%, branches 68,43%.

Bang chung hop den API (72 ca TC-01..TC-72):
  node 04_TuDongHoa/run_blackbox.js run2 results-run2.json
  Ky vong: 72/72 Pass.

Du lieu kiem thu la du lieu gia, DB tam tu don sau khi chay.
