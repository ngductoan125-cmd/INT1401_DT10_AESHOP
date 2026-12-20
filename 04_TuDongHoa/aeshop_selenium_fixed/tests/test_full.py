from tests.conftest import BASE_URL

NAME = "Nguyen Van An"
PHONE = "0901234567"
ADDRESS = "123 Duong Le Trong Tan, Dai Kim, Hoang Mai, Ha Noi"


def add_one_product(product):
    product.clear_cart(BASE_URL)
    product.open(BASE_URL, "/products/prod1")
    product.select_color("Black")
    product.select_size_with_stock(min_qty=1)
    product.add_to_cart()


class TestAfterLogin:
    def test_tc_b01_add_to_cart(self, logged_in, product):
        print("\n===== TC-B01: Thêm sản phẩm vào giỏ =====")
        add_one_product(product)
        assert product.badge_count() == 1, \
            f"Badge giỏ phải là 1, đang là {product.badge_count()}"
        product.open_cart_panel()
        assert product.cart_line_count() == 1
        print("===== TC-B01 DONE =====\n")

    def test_tc_b19_checkout_cod(self, logged_in, product, checkout):
        print("\n===== TC-B19: Đặt hàng COD =====")
        add_one_product(product)
        product.go_checkout_from_cart()
        checkout.fill(NAME, PHONE, ADDRESS)
        checkout.select_standard_shipping()
        checkout.select_cod()
        result = checkout.place_order()
        assert "đã được tạo" in result
        assert "tiền mặt" in result  # COD: chuẩn bị tiền mặt khi nhận hàng
        print(f"  URL sau đặt hàng: {logged_in.current_url}")
        print("===== TC-B19 DONE =====\n")

    def test_tc_tt06_bank_transfer(self, logged_in, product, checkout):
        print("\n===== TC-TT06: Chọn chuyển khoản / QR =====")
        add_one_product(product)
        product.go_checkout_from_cart()
        checkout.fill(NAME, PHONE, ADDRESS)
        checkout.select_standard_shipping()
        checkout.select_bank()
        result = checkout.place_order()
        assert "đã được tạo" in result
        assert "QR" in result, "Phải hiện mã QR chuyển khoản sau khi đặt hàng"
        msg = checkout.confirm_paid()
        assert msg.strip(), "Bấm 'Tôi đã chuyển khoản' phải có thông báo ghi nhận"
        print(f"  URL hiện tại: {logged_in.current_url}")
        print("===== TC-TT06 DONE =====\n")
