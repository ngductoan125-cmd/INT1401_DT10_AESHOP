import pytest
from tests.helpers import add_product, goto_checkout, fill_valid


def ready(product, checkout):
    add_product(product)
    goto_checkout(product, checkout)
    fill_valid(checkout)
    checkout.select_standard_shipping()


class TestPayment:
    def test_tc_tt01_card_declined(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.select_card()
        checkout.fill_card("4000000000000002")
        err = checkout.place_order_expect_error()
        assert err and not checkout.order_created(), \
            f"Thẻ bị từ chối phải báo lỗi và không tạo đơn (err={err})"

    def test_tc_tt02_card_success(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.select_card()
        checkout.fill_card("4242424242424242")
        result = checkout.place_order()
        assert "đã được tạo" in result and "thẻ" in result.lower()

    def test_tc_tt03_momo(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.select_wallet("momo", "Ví MoMo")
        result = checkout.place_order()
        assert "đã được tạo" in result and "QR" in result

    def test_tc_tt04_zalopay(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.select_wallet("zalopay", "Ví ZaloPay")
        result = checkout.place_order()
        assert "đã được tạo" in result and "QR" in result

    def test_tc_tt05_vnpay(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.select_wallet("vnpay", "VNPay")
        result = checkout.place_order()
        assert "đã được tạo" in result and "QR" in result

    def test_tc_tt07_confirm_transfer(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.select_bank()
        result = checkout.place_order()
        assert "QR" in result
        msg = checkout.confirm_paid()
        assert msg.strip()

    @pytest.mark.skip(reason="Cần đăng nhập admin xác nhận đã nhận tiền (phiên riêng)")
    def test_tc_tt08_admin_confirm_paid(self, logged_in):
        pass

    def test_tc_tt09_bank_order_created(self, logged_in, product, checkout):
        ready(product, checkout)
        checkout.select_bank()
        result = checkout.place_order()
        assert "đã được tạo" in result and "QR" in result

    @pytest.mark.skip(reason="Cần đơn đã paid do admin xác nhận trước")
    def test_tc_tt10_cannot_reconfirm_paid(self, logged_in):
        pass
