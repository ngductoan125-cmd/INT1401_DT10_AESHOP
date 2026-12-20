import pytest
from tests.conftest import BASE_URL
from tests.helpers import add_product


class TestCart:
    def test_tc_b02_same_variant_merges(self, logged_in, product):
        add_product(product)
        add_product(product, clear=False)
        product.open_cart_panel()
        assert product.cart_line_count() == 1
        assert product.first_line_qty() == 2
        assert product.badge_count() == 2

    def test_tc_b03_different_variants(self, logged_in, product):
        add_product(product)
        add_product(product, clear=False, exclude_sizes=[product.last_size])
        product.open_cart_panel()
        assert product.cart_line_count() == 2

    def test_tc_b04_subtotal(self, logged_in, product):
        add_product(product, qty=2)
        product.open(BASE_URL, "/products/prod1")
        price = product.price()
        product.open_cart_panel()
        assert product.cart_total() == price * 2

    def test_tc_b05_quantity_one(self, logged_in, product):
        add_product(product, qty=1)
        assert product.badge_count() == 1

    def test_tc_b06_quantity_equals_stock(self, logged_in, product):
        product.clear_cart(BASE_URL)
        product.open(BASE_URL, "/products/prod1")
        product.select_color("Black"); product.select_size_with_stock(min_qty=1)
        stock = product.stock()
        product.set_quantity(stock)
        product.add_to_cart()
        assert product.badge_count() == stock

    @pytest.mark.xfail(reason="Web tự đổi số lượng <=0 thành 1 thay vì từ chối", strict=False)
    def test_tc_b07_quantity_zero(self, logged_in, product):
        product.clear_cart(BASE_URL)
        product.open(BASE_URL, "/products/prod1")
        product.select_color("Black"); product.select_size_with_stock(min_qty=1)
        product.set_quantity(0)
        product.add_to_cart_expect_error()
        assert product.badge_count() == 0

    @pytest.mark.xfail(reason="Web tự đổi số lượng âm thành 1 thay vì từ chối", strict=False)
    def test_tc_b08_negative_quantity(self, logged_in, product):
        product.clear_cart(BASE_URL)
        product.open(BASE_URL, "/products/prod1")
        product.select_color("Black"); product.select_size_with_stock(min_qty=1)
        product.set_quantity(-1)
        product.add_to_cart_expect_error()
        assert product.badge_count() == 0

    @pytest.mark.xfail(reason="Web làm tròn 1.5 thành 1 thay vì từ chối", strict=False)
    def test_tc_b09_decimal_quantity(self, logged_in, product):
        product.clear_cart(BASE_URL)
        product.open(BASE_URL, "/products/prod1")
        product.select_color("Black"); product.select_size_with_stock(min_qty=1)
        product.set_quantity("1.5")
        product.add_to_cart_expect_error()
        assert product.badge_count() == 0

    def test_tc_b10_quantity_over_stock(self, logged_in, product):
        product.clear_cart(BASE_URL)
        product.open(BASE_URL, "/products/prod1")
        product.select_color("Black"); product.select_size_with_stock(min_qty=1)
        stock = product.stock()
        product.set_quantity(stock + 1)
        product.add_to_cart_expect_error()
        assert product.badge_count() <= stock

    @pytest.mark.skip(reason="Cần admin tắt sản phẩm trước (chưa có dữ liệu ngừng bán)")
    def test_tc_b11_inactive_product(self, logged_in, product):
        pass

    def test_tc_b12_requires_login(self, logged_in, product):
        # Dùng trình duyệt khách riêng để không phá phiên đăng nhập chung
        from selenium import webdriver
        from selenium.webdriver.chrome.options import Options
        from pages.product_page import ProductPage
        options = Options(); options.add_argument("--headless=new")
        guest = webdriver.Chrome(options=options)
        try:
            page = ProductPage(guest)
            page.open(BASE_URL, "/products/prod1")
            page.select_color("Black"); page.select_size_with_stock(min_qty=1)
            page.add_to_cart_expect_error()
            page.wait.until(lambda d: "/login" in d.current_url)
        finally:
            guest.quit()

    def test_tc_b13_update_quantity(self, logged_in, product):
        add_product(product)
        product.increase_first_line()
        assert product.first_line_qty() == 2
        assert product.badge_count() == 2

    def test_tc_b14_decrease_to_zero(self, logged_in, product):
        add_product(product)
        product.decrease_first_line()
        assert product.cart_line_count() == 0 or product.first_line_qty() >= 1

    def test_tc_b15_increase_over_stock(self, logged_in, product):
        add_product(product)
        product.open(BASE_URL, "/products/prod1")
        stock = product.stock()
        product.open_cart_panel()
        for _ in range(stock + 1):
            product.increase_first_line()
        assert product.first_line_qty() <= stock

    def test_tc_b16_remove_one_line(self, logged_in, product):
        add_product(product)
        add_product(product, clear=False, exclude_sizes=[product.last_size])
        product.remove_first_line()
        assert product.cart_line_count() == 1

    def test_tc_b17_clear_cart(self, logged_in, product):
        add_product(product)
        product.clear_cart(BASE_URL)
        product.open_cart_panel()
        assert product.cart_line_count() == 0
        assert product.badge_count() == 0

    def test_tc_b18_remove_last_line(self, logged_in, product):
        add_product(product)
        product.remove_first_line()
        assert product.cart_line_count() == 0
        assert product.badge_count() == 0
