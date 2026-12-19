# INT1401 — Kiểm thử AESHOP (DT10, nhóm web_selenium)

Bài tập lớn môn Kiểm thử phần mềm INT1401. Hệ thống dưới kiểm thử là **AESHOP** (web bán giày Node.js + Express + EJS + SQLite, sản phẩm BTL môn Công nghệ phần mềm), kiểm thử theo đề DT10 với 5 cụm chức năng: Tài khoản/OTP, Giỏ hàng/Đơn hàng/Tồn kho, Mã giảm giá, Đánh giá sản phẩm và Danh mục/Tìm kiếm & Yêu thích (cụm F, bổ sung ngày 19/12/2026).

## Kết quả chính

- Thiết kế: 42 yêu cầu SRS (39 chức năng + 3 phi chức năng), 20 kịch bản, 14 phân tích lớp tương đương/giá trị biên, 84 ca kiểm thử hộp đen.
- Lượt 1 (72 ca của 4 cụm ban đầu): 69/72 Pass, phát hiện 3 lỗi thật (BUG-01, BUG-02, BUG-03). Đã sửa và thêm test hồi quy.
- Lượt 2: 72/72 Pass.
- Cycle bổ sung cụm F ngày 19/12/2026 (TC-73 → TC-84): 12/12 Pass.
- Tổng cuối: 84/84 Pass (72 ca lượt 2 + 12 ca cycle bổ sung).
- Tự động hoá mức 1 (Selenium WebDriver, giao diện web): 18/18 Pass, kèm 18 ảnh chụp.
- Tự động hoá mức 3 (Jest, hộp trắng 4 hàm): 111/111 Pass, coverage statements 83,06%, branches 68,43%.

## Cấu trúc thư mục

| Thư mục | Nội dung |
|---|---|
| `01_Workbook/` | Workbook kiểm thử (mẫu giảng viên + trang tách theo cụm gồm cụm F + danh mục chức năng web) |
| `02_TaiLieu/` | Kế hoạch kiểm thử và báo cáo tổng kết (Word), đã đồng bộ 42 YC/84 TC |
| `03_BangChung/` | Log/JSON kết quả 2 lượt chạy, `catalog-results.json` của cycle bổ sung cụm F, ảnh lỗi, ảnh Selenium |
| `04_TuDongHoa/` | Script Selenium (mức 1), script hộp đen API 72 ca gốc `run_blackbox.js` và 12 ca cụm F `run_catalog_wishlist.js` |
| `05_HeThong_AESHOP/` | Mã nguồn AESHOP đã sửa 3 lỗi |
| `06_Slide_BaoCao/` | Slide báo cáo (PowerPoint + PDF) |
| `07_Jira/` | Dữ liệu Jira/AIO Tests: 42 Story yêu cầu, 84 ca kiểm thử, 3 bug, 3 cycle chạy |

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

Chạy Jest + hộp đen API 72 ca gốc:

```bat
cd 05_HeThong_AESHOP\shoestore-cnpm
npm test
node ..\..\04_TuDongHoa\run_blackbox.js run2 results-run2.json
```

Chạy 12 ca cụm F Danh mục/Tìm kiếm & Yêu thích (TC-73 → TC-84), kết quả ghi vào `03_BangChung\catalog-results.json`:

```bat
node 04_TuDongHoa\run_catalog_wishlist.js 03_BangChung\catalog-results.json
```

## Liên kết nộp bài

- Jira: https://ngductoan125.atlassian.net/jira/software/projects/SCRUM/boards/1
- GitHub: https://github.com/ngductoan125-cmd/INT1401_DT10_AESHOP

## Thành viên

| Thành viên | Họ tên | MSSV | Cụm phụ trách |
|---|---|---|---|
| TV1 | Nguyễn Tất Cường | A51636 | Tài khoản & OTP + cụm F (TC-73 → TC-75) |
| TV2 | Lê Anh Đức | A46991 | Giỏ hàng / Đơn hàng / Tồn kho + cụm F (TC-76 → TC-78) |
| TV3 | Nguyễn Đức Toàn | A51543 | Mã giảm giá + cụm F (TC-79 → TC-81) |
| TV4 | Nguyễn Hữu Huy | A51522 | Đánh giá + phi chức năng + cụm F (TC-82 → TC-84) |
