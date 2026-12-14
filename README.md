# INT1401 — Kiểm thử AESHOP (DT10, nhóm web_selenium)

Bài tập lớn môn Kiểm thử phần mềm INT1401. Hệ thống dưới kiểm thử là **AESHOP** (web bán giày Node.js + Express + EJS + SQLite, sản phẩm BTL môn Công nghệ phần mềm), kiểm thử theo đề DT10 với 4 cụm chức năng: Tài khoản/OTP, Giỏ hàng/Đơn hàng/Tồn kho, Mã giảm giá, Đánh giá sản phẩm.

## Kết quả chính

- Thiết kế: 36 yêu cầu SRS (33 chức năng + 3 phi chức năng), 18 kịch bản, 12 phân tích lớp tương đương/giá trị biên, 72 ca kiểm thử hộp đen.
- Lượt 1: 69/72 Pass, phát hiện 3 lỗi thật (BUG-01, BUG-02, BUG-03). Đã sửa và thêm test hồi quy.
- Lượt 2: 72/72 Pass.
- Tự động hoá mức 1 (Selenium WebDriver, giao diện web): 18/18 Pass, kèm 18 ảnh chụp.
- Tự động hoá mức 3 (Jest, hộp trắng 4 hàm): 111/111 Pass, coverage statements 83,06%, branches 68,43%.

## Cấu trúc thư mục

| Thư mục | Nội dung |
|---|---|
| `01_Workbook/` | Workbook kiểm thử 23 tab (mẫu giảng viên + trang tách theo cụm + danh mục chức năng web) |
| `02_TaiLieu/` | Kế hoạch kiểm thử và báo cáo tổng kết (Word) |
| `03_BangChung/` | Log/JSON kết quả 2 lượt chạy, ảnh lỗi, ảnh Selenium |
| `04_TuDongHoa/` | Script Selenium (mức 1) và script hộp đen API 72 ca |
| `05_HeThong_AESHOP/` | Mã nguồn AESHOP đã sửa 3 lỗi |
| `06_Slide_BaoCao/` | Slide báo cáo (PowerPoint + PDF) |
| `07_Jira/` | File CSV import 75 thẻ Jira (72 testcase + 3 bug) |

## Cách chạy

Chạy web (cần Node.js LTS):

```bat
cd 05_HeThong_AESHOP\shoestore-cnpm
npm ci
npm run seed
npm start
```

Mở `http://localhost:3000`. Tài khoản demo: `customer@shoestore.vn / Customer@123`, `admin@shoestore.vn / Admin@123`. Mã OTP hiện trong cửa sổ lệnh khi chưa cấu hình SMTP.

Chạy Selenium (cần Chrome):

```bat
cd 04_TuDongHoa\selenium
npm install
npm test
```

Chạy Jest + hộp đen API:

```bat
cd 05_HeThong_AESHOP\shoestore-cnpm
npm test
node ..\..\04_TuDongHoa\run_blackbox.js run2 results-run2.json
```

## Liên kết nộp bài

- Jira: https://ngductoan125.atlassian.net/jira/software/projects/SCRUM/boards/1
- GitHub: https://github.com/ngductoan125-cmd/INT1401_DT10_AESHOP

## Thành viên

| Thành viên | Họ tên | MSSV | Cụm phụ trách |
|---|---|---|---|
| TV1 | Nguyễn Tất Cường | A51636 | Tài khoản & OTP |
| TV2 | Lê Anh Đức | A46991 | Giỏ hàng / Đơn hàng / Tồn kho |
| TV3 | Nguyễn Đức Toàn | A51543 | Mã giảm giá |
| TV4 | Nguyễn Hữu Huy | A51522 | Đánh giá + phi chức năng |
