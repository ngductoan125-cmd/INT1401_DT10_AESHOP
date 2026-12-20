# AESHOP Selenium (Python + pytest, Page Object Model)

Phủ 53 testcase TV2: TC-B01..TC-B43, TC-TT01..TC-TT10.

## Chạy
1. Chạy web: `cd 05_HeThong_AESHOP\shoestore-cnpm`, `npm install`, `npm run seed`, `npm start`
2. Cửa sổ CMD khác:
```cmd
cd 04_TuDongHoa\aeshop_selenium_fixed
pytest tests/test_full.py -v -s
pytest tests/test_cart.py -v -s
pytest tests/test_checkout.py -v -s
pytest tests/test_orders.py -v -s
pytest tests/test_payment.py -v -s
```
Đăng nhập hỏi OTP một lần mỗi lần chạy (mã ở dòng [DEV OTP] cửa sổ server).
Nhiều ca tạo đơn thật và trừ tồn kho: seed lại dữ liệu trước mỗi lượt chạy đầy đủ.

## Ghi chú
- TC-B07/B08/B09/B27: xfail - web tự sửa số lượng/SĐT không hợp lệ thay vì từ chối (lỗi thật).
- TC-B11/B32/B33/B37/B38/B39/B40/B41/B42, TT08/TT10: skip - cần phiên admin riêng hoặc chỉnh DB/thời gian.
