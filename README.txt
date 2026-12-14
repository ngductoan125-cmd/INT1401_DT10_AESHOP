BAI TAP LON INT1401 - DT10 - KIEM THU AESHOP (NHOM WEB_SELENIUM)
============================================

THANH VIEN: TV1 Nguyen Tat Cuong A51636, TV2 Le Anh Duc A46991,
TV3 Nguyen Duc Toan A51543, TV4 Nguyen Huu Huy A51522.
Jira: https://ngductoan125.atlassian.net/jira/software/projects/SCRUM/boards/1
GitHub: https://github.com/ngductoan125-cmd/INT1401_DT10_AESHOP

CAU TRUC GOI NOP
  01_Workbook/INT1401_DT10_AESHOP_KiemThu.xlsx  - workbook 17 tab mau cua co
    + 5 trang testcase tach theo cum (07A..07E) + trang 17_FullChucNangWeb
    liet ke full chuc nang web va pham vi kiem thu DT10
  02_TaiLieu/KeHoachKiemThu.docx                - ke hoach 15 muc
  02_TaiLieu/BaoCaoTongKet.docx                 - bao cao tong ket 13 muc
  03_BangChung/                                 - log/JSON 2 luot chay, coverage, anh loi
  04_TuDongHoa/selenium/                        - Selenium WebDriver 18 ca giao dien
  04_TuDongHoa/run_blackbox.js                  - script 72 ca API (bang chung hop den)
  05_HeThong_AESHOP/shoestore-cnpm/             - ma nguon ban da sua 3 loi

KET QUA CHINH
  36 yeu cau, 18 kich ban, 12 phan tich bien, 72 ca hop den, hop trang 4 ham.
  Luot 1: 69/72 Pass, tim 3 loi (BUG-01..03). Luot 2 sau sua: 72/72 Pass.
  Jest: 111 test Pass. Coverage statements 83,06%, branches 68,43%.
  Selenium WebDriver: 18/18 ca giao dien Pass, anh chup tung ca trong bang chung.

CHAY LAI DE KIEM CHUNG
  cd 05_HeThong_AESHOP/shoestore-cnpm && npm ci && npm test
  node ../../04_TuDongHoa/run_blackbox.js run2 results-run2.json
  Selenium (can Chrome): cd 04_TuDongHoa/selenium && npm install && npm test

CHAY WEB DE DEMO
  cd 05_HeThong_AESHOP/shoestore-cnpm
  npm run seed && npm start   (mo http://localhost:3000)
  Tai khoan demo: admin@shoestore.vn / Admin@123
                  customer@shoestore.vn / Customer@123
  OTP hien trong cua so lenh khi chua cau hinh SMTP.
