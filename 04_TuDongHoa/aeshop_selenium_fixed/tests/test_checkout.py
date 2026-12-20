import pytest
from tests.conftest import BASE_URL
from tests.helpers import add_product, goto_checkout, fill_valid, NAME, PHONE, ADDRESS


def ready(product, checkout):
    add_product(product)
    goto_checkout(product, checkout)


class TestCheckout:
    def test_tc_b20_express_shipping(self, logged_in, product, checkout):
        ready(product, checkout)
        fill_valid(checkout)
        checkout.select_express_shipping()
        checkout.select_cod()
        assert checkout.shipping_fee() == 30000
        result = checkout.place_order()
        assert "đã được tạo" in result

    def test_tc_b21_stock_decreases(self, logged_in, product, checkout):
        product.clear_cart(BASE_URL)
        product.open(BASE_URL, "/products/prod1")
        product.select_color("Black")
        size = product.select_size_with_stock(min_qty=2)
        stock_before = product.stock()
        product.add_to_cart()
        goto_checkout(product, checkout)
        fill_valid(checkout)
        checkout.select_standard_shipping(); checkout.select_cod()
        checkout.place_order()
        product.open(BASE_URL, "/products/prod1")
        product.select_color("Black"); product.select_size(size)
        assert product.stock() == stock_before - 1

    def test_tc_b22_empty_cart(self, logged_in, product, checkout):
        product.clear_cart(BASE_URL)
        checkout.open(BASE_URL)
        text = checkout.driver.find_element("id", "orderItemsContainer").text
        btn = checkout.driver.find_element("id", "placeOrderBtn")
        assert "Giỏ hàng trống" in text or not btn.is_enabled()

    def test_tc_b23_missing_name(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.fill("", PHONE, ADDRESS)
        err = checkout.place_order_expect_error()
        assert err and not checkout.order_created()

    def test_tc_b24_missing_phone(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.fill(NAME, "", ADDRESS)
        err = checkout.place_order_expect_error()
        assert err and not checkout.order_created()

    def test_tc_b25_missing_address(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.fill(NAME, PHONE, "")
        err = checkout.place_order_expect_error()
        assert err and not checkout.order_created()

    def test_tc_b26_phone_9_digits(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.fill(NAME, "090123456", ADDRESS)
        err = checkout.place_order_expect_error()
        assert err and not checkout.order_created()

    @pytest.mark.xfail(reason="Ô SĐT maxlength=10 tự cắt số thứ 11 nên web vẫn nhận", strict=False)
    def test_tc_b27_phone_11_digits(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.fill(NAME, "09012345678", ADDRESS)
        err = checkout.place_order_expect_error()
        assert err and not checkout.order_created()

    def test_tc_b28_note_500_chars(self, logged_in, product, checkout):
        ready(product, checkout)
        fill_valid(checkout, notes="a" * 500)
        checkout.select_standard_shipping(); checkout.select_cod()
        result = checkout.place_order()
        assert "đã được tạo" in result

    def test_tc_b29_note_501_chars(self, logged_in, product, checkout):
        ready(product, checkout)
        fill_valid(checkout, notes="a" * 501)
        checkout.select_standard_shipping(); checkout.select_cod()
        err = checkout.place_order_expect_error()
        assert err and not checkout.order_created()

    def test_tc_b30_invalid_shipping_method(self, logged_in, product, checkout):
        ready(product, checkout)
        status = checkout.driver.execute_async_script("""
            const done = arguments[arguments.length - 1];
            fetch('/api/orders', {method:'POST',
              headers:{'Content-Type':'application/json'},
              body: JSON.stringify({shippingName:'Nguyen Van An',
                shippingPhone:'0901234567', shippingAddress:'Ha Noi',
                shippingMethod:'teleport', paymentMethod:'cod', notes:''})})
              .then(r => done(r.status)).catch(e => done(0));
        """)
        assert status >= 400, f"Method giao lạ phải bị từ chối, server trả {status}"

    def test_tc_b31_invalid_payment_method(self, logged_in, product, checkout):
        ready(product, checkout)
        status = checkout.driver.execute_async_script("""
            const done = arguments[arguments.length - 1];
            fetch('/api/orders', {method:'POST',
              headers:{'Content-Type':'application/json'},
              body: JSON.stringify({shippingName:'Nguyen Van An',
                shippingPhone:'0901234567', shippingAddress:'Ha Noi',
                shippingMethod:'standard', paymentMethod:'bitcoin', notes:''})})
              .then(r => done(r.status)).catch(e => done(0));
        """)
        assert status >= 400, f"Method thanh toán lạ phải bị từ chối, server trả {status}"

    @pytest.mark.skip(reason="Cần admin giảm tồn kho sau khi khách vào giỏ (2 phiên đăng nhập)")
    def test_tc_b32_stock_drops_after_cart(self, logged_in, product, checkout):
        pass

    @pytest.mark.skip(reason="Cần admin tắt sản phẩm sau khi khách vào giỏ (2 phiên đăng nhập)")
    def test_tc_b33_product_disabled_after_cart(self, logged_in, product, checkout):
        pass
