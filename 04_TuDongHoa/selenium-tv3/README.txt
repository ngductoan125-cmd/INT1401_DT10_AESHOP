INT1401 DT10 - Selenium Python rieng phan TV3 Nguyen Duc Toan (A51543)
======================================================================
Cum Ma giam gia (TC-37..56, phan lam duoc tren giao dien that) +
catalog/wishlist bo sung TC-79..81. Tong 15 ca TV3-01..TV3-15.

Khac ban 18 ca noi tiep: MOI CA DOC LAP - trinh duyet moi, tu dang ky
tai khoan test + nhap OTP, tu dung gio hang. Ca nay fail khong keo ca
sau fail, chay le tung ca duoc.

Danh sach ca
------------
TV3-01 (TC-37)  Trang thanh toan hien 3 ma kha dung dang chip
TV3-02 (TC-38)  Gio 900.000d ap WELCOME10 giam 90.000d, tong 810.000d
TV3-03 (TC-39)  Gio 450.000d duoi nguong 500.000d, ma bi tu choi
TV3-04 (TC-43)  Ma khong ton tai KHONGCO123 bao loi
TV3-05 (TC-41)  Ma chu thuong welcome10 van ap duoc
TV3-06 (TC-42)  Ma co khoang trang hai dau van ap duoc
TV3-07          Gio 1.350.000d ap GIAM50K giam dung 50.000d
TV3-08 (TC-40)  Gio 1.800.000d ap SALE15 giam 270.000d (15%)
TV3-09 (TC-40)  Gio 2.250.000d, 15% la 337.500d nhung tran giam 300.000d
TV3-10 (TC-49)  Gio rong ap ma bao loi, nut dat hang bi khoa
TV3-11          Bam chip WELCOME10 ap ma, bo ma tong tien ve cu
TV3-12 (TC-56)  Admin dang nhap, mo tab ma giam gia thay 3 ma seed
TV3-13 (TC-79)  Chi tiet san pham dang ban: ten, gia 450.000d, ton kho
TV3-14 (TC-80)  San pham khong ton tai bao "Sản phẩm không tồn tại"
TV3-15 (TC-81)  Them yeu thich, thay san pham trong ho so

Du lieu seed that: prod1 = 450.000d (ton 5/bien the), prod3 = 550.000d.
WELCOME10 giam 10% don tu 500.000d tran 200.000d; SALE15 giam 15% don
tu 1.500.000d tran 300.000d; GIAM50K giam 50.000d don tu 1.000.000d.

Ca KHONG lam tren giao dien nay (khong bia du lieu)
---------------------------------------------------
- TC-38 dung bien 500.000d / TC-39 499.999d: seed khong co san pham
  gia do, tren UI chi kiem duoc tren/duoi nguong bang gio 900.000d va
  450.000d. Bien dung da kiem o AIO/API voi du lieu rieng.
- TC-44 ma da tat, TC-45 ma chua bat dau, TC-46 ma het han,
  TC-47 het luot ca shop, TC-48 het luot mot khach, TC-50/51 dat hang
  ghi luot dung/huy don hoan luot: can ma du lieu rieng khong co trong
  seed, da kiem o AIO/API.
- TC-52..55 admin tao/sua/kiem tra ma: suite nay chi xem tab ma
  (TV3-12) de khong sua du lieu seed dung chung; tao/sua da co o AIO/API.

Cach chay tren Windows
----------------------
Dieu kien: Python 3.10+, Google Chrome, Node.js 20+.
Giai nen goi nay vao repo (vi du 04_TuDongHoa\selenium-tv3) de script
tu tim source o 05_HeThong_AESHOP\shoestore-cnpm. Source do phai da
chay npm ci mot lan. Neu giai nen cho khac, dat AESHOP_DIR (xem cuoi).

Mo CMD, chay TUNG LENH MOT (sua duong dan cho dung may ban):

  cd C:\Users\admin\Downloads\INT1401_DT10_AESHOP-repo\INT1401_DT10_AESHOP\04_TuDongHoa\selenium-tv3

  python -m venv .venv

  .venv\Scripts\activate

  pip install -r requirements.txt

  pytest --html=report.html --self-contained-html

Khong can tu mo web: script tu seed + chay lai AESHOP o cong 3212 voi
DB tam cho tung ca (tranh gioi han dang ky 10 lan/15 phut theo IP) va
tu doc OTP, khong can nhap tay. Ket qua dung: 15 passed.
Bao cao: report.html. Anh tung ca: screenshots\TV3-01.png .. TV3-15.png.

Chay le mot ca (vi du ca tran giam):

  pytest tests\test_tv3_promo.py::test_tv3_09_tc40_sale15_cham_tran_giam -v

Xem Chrome chay truc tiep (PowerShell):

  $env:HEADLESS = "0"
  pytest --html=report.html --self-contained-html

Neu khong tim thay source AESHOP (PowerShell, sua duong dan):

  $env:AESHOP_DIR = "C:\Users\admin\Downloads\INT1401_DT10_AESHOP-repo\INT1401_DT10_AESHOP\05_HeThong_AESHOP\shoestore-cnpm"
  pytest --html=report.html --self-contained-html

Tai khoan demo (du lieu seed AESHOP)
------------------------------------
Khach:  customer@shoestore.vn / Customer@123
Admin:  admin@shoestore.vn    / Admin@123
Dang nhap can OTP 6 so; khi chay test OTP duoc doc tu dong tu server
tam. Cac ca khach tu dang ky tai khoan test rieng moi ca de gio sach.
