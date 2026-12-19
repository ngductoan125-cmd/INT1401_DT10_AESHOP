BAI TAP LON INT1401 - DT10 - KIEM THU AESHOP (NHOM WEB_SELENIUM)
============================================

THANH VIEN: TV1 Nguyen Tat Cuong A51636, TV2 Le Anh Duc A46991,
TV3 Nguyen Duc Toan A51543, TV4 Nguyen Huu Huy A51522.
Jira: https://ngductoan125.atlassian.net/jira/software/projects/SCRUM/boards/1
GitHub: https://github.com/ngductoan125-cmd/INT1401_DT10_AESHOP

CAU TRUC GOI NOP
  01_Workbook/INT1401_DT10_AESHOP_KiemThu.xlsx  - workbook mau cua co
    + trang testcase tach theo cum (gom cum F Danh muc/Tim kiem & Yeu thich)
    + trang liet ke full chuc nang web va pham vi kiem thu DT10
  02_TaiLieu/KeHoachKiemThu.docx                - ke hoach kiem thu (42 YC/84 TC)
  02_TaiLieu/BaoCaoTongKet.docx                 - bao cao tong ket (42 YC/84 TC)
  03_BangChung/                                 - log/JSON 2 luot chay,
    catalog-results.json cua cycle bo sung cum F, coverage, anh loi
  04_TuDongHoa/selenium/                        - Selenium WebDriver 18 ca giao dien
  04_TuDongHoa/run_blackbox.js                  - script 72 ca API goc (hop den)
  04_TuDongHoa/run_catalog_wishlist.js          - script 12 ca cum F TC-73..TC-84
  05_HeThong_AESHOP/shoestore-cnpm/             - ma nguon ban da sua 3 loi

KET QUA CHINH
  42 yeu cau (39 chuc nang + 3 phi chuc nang), 20 kich ban, 14 phan tich bien,
  84 ca hop den, hop trang 4 ham.
  Luot 1 (72 ca cua 4 cum ban dau): 69/72 Pass, tim 3 loi (BUG-01..03).
  Luot 2 sau sua: 72/72 Pass.
  Cycle bo sung cum F ngay 19/12/2026 (TC-73..TC-84): 12/12 Pass.
  Tong cuoi: 84/84 Pass (72 ca luot 2 + 12 ca cycle bo sung).
  Jest: 111 test Pass. Coverage statements 83,06%, branches 68,43%.
  Selenium WebDriver: 18/18 ca giao dien Pass, anh chup tung ca trong bang chung.

CHAY LAI DE KIEM CHUNG
  cd 05_HeThong_AESHOP/shoestore-cnpm && npm ci && npm test
  node ../../04_TuDongHoa/run_blackbox.js run2 results-run2.json
  node 04_TuDongHoa/run_catalog_wishlist.js 03_BangChung/catalog-results.json
  Selenium (can Chrome): cd 04_TuDongHoa/selenium && npm install && npm test

CHAY WEB DE DEMO
  cd 05_HeThong_AESHOP/shoestore-cnpm
  npm run seed && npm start   (mo http://localhost:3000)
  Tai khoan demo: admin@shoestore.vn / Admin@123
                  customer@shoestore.vn / Customer@123
  OTP hien trong cua so lenh khi chua cau hinh SMTP.
