import pytest
from tests.helpers import add_product, goto_checkout, fill_valid


def place_cod_order(product, checkout):
    add_product(product)
    goto_checkout(product, checkout)
    fill_valid(checkout)
    checkout.select_standard_shipping(); checkout.select_cod()
    return checkout.place_order()


class TestOrders:
    def test_tc_b34_order_list(self, logged_in, product, checkout, profile):
        place_cod_order(product, checkout)
        profile.open(__import__("tests.conftest", fromlist=["BASE_URL"]).BASE_URL)
        text = profile.orders_text()
        assert "ORD" in text or "Chờ xác nhận" in text

    def test_tc_b35_order_detail(self, logged_in, product, checkout, profile):
        place_cod_order(product, checkout)
        from tests.conftest import BASE_URL
        profile.open(BASE_URL)
        text = profile.orders_text()
        # Chi tiết đơn hiển thị ngay trong thẻ đơn: sản phẩm, size, màu, số lượng
        assert "Size" in text and "Black" in text

    def test_tc_b36_cancel_pending(self, logged_in, product, checkout, profile):
        place_cod_order(product, checkout)
        from tests.conftest import BASE_URL
        profile.open(BASE_URL)
        profile.cancel_first_order()
        profile.open(BASE_URL)
        assert "Đã hủy" in profile.orders_text()

    @pytest.mark.skip(reason="Cần admin chuyển đơn sang shipping trước (2 phiên đăng nhập)")
    def test_tc_b37_cannot_cancel_shipping(self, logged_in, profile):
        pass

    @pytest.mark.skip(reason="Cần admin chuyển đơn sang delivered trước (2 phiên đăng nhập)")
    def test_tc_b38_cannot_cancel_delivered(self, logged_in, profile):
        pass

    @pytest.mark.skip(reason="Cần đăng nhập admin + OTP admin (phiên riêng)")
    def test_tc_b39_admin_transitions(self, logged_in):
        pass

    @pytest.mark.skip(reason="Cần đăng nhập admin + OTP admin (phiên riêng)")
    def test_tc_b40_admin_skip_status(self, logged_in):
        pass

    @pytest.mark.skip(reason="Cần đăng nhập admin + OTP admin (phiên riêng)")
    def test_tc_b41_ship_unpaid(self, logged_in):
        pass

    @pytest.mark.skip(reason="Cần chờ 30 phút hoặc chỉnh created_at trong DB")
    def test_tc_b42_unpaid_auto_cancel(self, logged_in):
        pass

    def test_tc_b43_pending_not_auto_cancelled(self, logged_in, product, checkout, profile):
        place_cod_order(product, checkout)
        from tests.conftest import BASE_URL
        profile.open(BASE_URL)
        text = profile.orders_text()
        assert "Chờ xác nhận" in text
