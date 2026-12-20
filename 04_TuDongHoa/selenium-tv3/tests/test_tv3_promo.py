# -*- coding: utf-8 -*-
"""
INT1401 DT10 - Selenium Python rieng phan TV3 Nguyen Duc Toan (A51543):
cum Ma giam gia (TC-37..56, phan lam duoc tren giao dien that) +
catalog/wishlist bo sung TC-79..81.

Moi ca DOC LAP: trinh duyet moi, tu dang ky tai khoan test + nhap OTP,
tu dung gio hang bang san pham seed that. Chay le tung ca duoc, ca nay
fail khong keo ca sau.

Du lieu seed that cua AESHOP:
  prod1 NIKE AIR FORCE 1 '07 ESSENTIAL 450.000d, ton 5/bien the
  prod3 Nike Dunk Low Retro            550.000d, ton 6/bien the
  WELCOME10 giam 10% don tu 500.000d, tran 200.000d
  SALE15    giam 15% don tu 1.500.000d, tran 300.000d
  GIAM50K   giam 50.000d don tu 1.000.000d

Cac ca TC-44/45/46/47/48/50/51/52-55 (ma tat/chua bat dau/het han/
gioi han luot/tao-sua ma) can du lieu rieng khong co trong seed nen
khong lam o day - xem README.txt, chung da co o AIO/API.
"""
import itertools
import re
import time
import uuid

from locators import CheckoutLocators
from pages.admin_page import AdminPage
from pages.checkout_page import CheckoutPage
from pages.login_page import LoginPage, OtpPage, RegisterPage
from pages.product_page import ProductPage
from pages.profile_page import ProfilePage

ADMIN_EMAIL = "admin@shoestore.vn"
ADMIN_PASSWORD = "Admin@123"
CUSTOMER_PASSWORD = "Password123"

_counter = itertools.count(1)


def money(text):
    """'810.000₫' -> 810000; '-90.000₫' -> -90000."""
    sign = -1 if "-" in text else 1
    digits = re.sub(r"\D", "", text)
    return sign * int(digits) if digits else 0


def register_and_login(driver, base_url, server):
    """Dang ky tai khoan test moi + nhap OTP: gio hang sach cho tung ca."""
    stamp = f"{int(time.time()) % 100000:05d}{next(_counter):02d}"
    suffix = uuid.uuid4().hex[:6]
    email = f"tv3{stamp}{suffix}@test.local"
    register = RegisterPage(driver, base_url).open_register()
    register.fill_form(
        fullname="Nguyen Duc Toan TV3",
        username=f"tv3{stamp}{suffix}"[:30],
        email=email,
        phone=f"09{stamp}1"[:10],
        password=CUSTOMER_PASSWORD,
    )
    register.submit()
    register.wait_url_contains("/otp", timeout=15)
    OtpPage(driver, base_url).submit_code(server.wait_otp(email))
    OtpPage(driver, base_url).wait_left_otp_page()
    return email


def login_admin(driver, base_url, server):
    login = LoginPage(driver, base_url)
    server.forget_otp(ADMIN_EMAIL)
    login.login(ADMIN_EMAIL, ADMIN_PASSWORD)
    login.wait_url_contains("/otp", timeout=15)
    OtpPage(driver, base_url).submit_code(server.wait_otp(ADMIN_EMAIL))
    OtpPage(driver, base_url).wait_left_otp_page()
    login.wait_url_contains("/admin", timeout=15)


def build_cart(driver, base_url, product_id, quantity):
    """Them san pham vao gio tren giao dien, roi mo thanh toan."""
    product = ProductPage(driver, base_url).open_product(product_id)
    product.stock_text("Còn")
    for _ in range(quantity - 1):
        product.increase_quantity()
    assert product.quantity_value() == str(quantity), \
        f"So luong tren giao dien sai: {product.quantity_value()} != {quantity}"
    product.add_to_cart()
    product.wait_cart_badge(quantity)
    return CheckoutPage(driver, base_url).open_checkout()


def assert_coupon_success(checkout, code, subtotal, discount):
    assert money(checkout.subtotal_amount()) == subtotal, \
        f"Tam tinh sai: {checkout.subtotal_amount()} != {subtotal}"
    message = checkout.apply_coupon(code, "thành công")
    assert "thành công" in message, f"Thong bao sai: {message}"
    assert money(checkout.discount_amount()) == -discount, \
        f"Tien giam sai: {checkout.discount_amount()} != -{discount}"
    assert money(checkout.total_amount()) == subtotal - discount, \
        f"Tong tien sai: {checkout.total_amount()} != {subtotal - discount}"


# ---------------------------------------------------------- ma giam gia
def test_tv3_01_tc37_xem_ma_giam_gia_kha_dung(driver, base_url, server):
    """TV3-01 (TC-37): Trang thanh toan hien 3 ma kha dung dang chip."""
    register_and_login(driver, base_url, server)
    checkout = build_cart(driver, base_url, "prod3", 1)  # 550.000d
    chips = checkout.coupon_chips_text()
    for code in ("WELCOME10", "SALE15", "GIAM50K"):
        assert code in chips, f"Thieu chip ma {code}: {chips[:200]}"


def test_tv3_02_tc38_welcome10_thanh_cong(driver, base_url, server):
    """TV3-02 (TC-38 tren UI): Gio 900.000d ap WELCOME10 giam 90.000d."""
    register_and_login(driver, base_url, server)
    checkout = build_cart(driver, base_url, "prod1", 2)  # 2 x 450.000d
    assert_coupon_success(checkout, "WELCOME10", 900000, 90000)


def test_tv3_03_tc39_duoi_nguong_bi_tu_choi(driver, base_url, server):
    """TV3-03 (TC-39): Gio 450.000d duoi nguong 500.000d, ma bi tu choi."""
    register_and_login(driver, base_url, server)
    checkout = build_cart(driver, base_url, "prod1", 1)  # 450.000d
    message = checkout.apply_coupon("WELCOME10", "áp dụng cho đơn từ")
    assert "500.000" in message, f"Thong bao thieu nguong: {message}"
    assert money(checkout.total_amount()) == 450000, \
        f"Tong tien phai giu nguyen: {checkout.total_amount()}"


def test_tv3_04_tc43_ma_khong_ton_tai(driver, base_url, server):
    """TV3-04 (TC-43): Ma khong ton tai bao loi, tong tien khong doi."""
    register_and_login(driver, base_url, server)
    checkout = build_cart(driver, base_url, "prod1", 2)  # 900.000d
    message = checkout.apply_coupon("KHONGCO123", "không tồn tại")
    assert "không tồn tại" in message
    assert money(checkout.total_amount()) == 900000


def test_tv3_05_tc41_ma_chu_thuong(driver, base_url, server):
    """TV3-05 (TC-41): Nhap ma chu thuong welcome10 van ap duoc."""
    register_and_login(driver, base_url, server)
    checkout = build_cart(driver, base_url, "prod1", 2)
    assert_coupon_success(checkout, "welcome10", 900000, 90000)


def test_tv3_06_tc42_ma_co_khoang_trang(driver, base_url, server):
    """TV3-06 (TC-42): Ma co khoang trang hai dau van ap duoc."""
    register_and_login(driver, base_url, server)
    checkout = build_cart(driver, base_url, "prod1", 2)
    assert_coupon_success(checkout, "  WELCOME10  ", 900000, 90000)


def test_tv3_07_giam50k_ma_co_dinh(driver, base_url, server):
    """TV3-07 (TC-38/40): Gio 1.350.000d ap GIAM50K giam dung 50.000d."""
    register_and_login(driver, base_url, server)
    checkout = build_cart(driver, base_url, "prod1", 3)  # 3 x 450.000d
    assert_coupon_success(checkout, "GIAM50K", 1350000, 50000)


def test_tv3_08_sale15_phan_tram(driver, base_url, server):
    """TV3-08 (TC-40): Gio 1.800.000d ap SALE15 giam 270.000d (15%)."""
    register_and_login(driver, base_url, server)
    checkout = build_cart(driver, base_url, "prod1", 4)  # 4 x 450.000d
    assert_coupon_success(checkout, "SALE15", 1800000, 270000)


def test_tv3_09_tc40_sale15_cham_tran_giam(driver, base_url, server):
    """TV3-09 (TC-40): Gio 2.250.000d, 15% la 337.500d nhung tran 300.000d."""
    register_and_login(driver, base_url, server)
    checkout = build_cart(driver, base_url, "prod1", 5)  # 5 x 450.000d, ton = 5
    assert_coupon_success(checkout, "SALE15", 2250000, 300000)


def test_tv3_10_tc49_gio_rong_khong_ap_ma(driver, base_url, server):
    """TV3-10 (TC-49): Gio rong ap ma bao loi, nut dat hang bi khoa."""
    register_and_login(driver, base_url, server)
    checkout = CheckoutPage(driver, base_url).open_checkout()
    message = checkout.apply_coupon("WELCOME10", "Giỏ hàng trống")
    assert "Giỏ hàng trống" in message
    assert not checkout.place_order_enabled(), "Gio rong ma nut dat hang van bam duoc"


def test_tv3_11_bam_chip_ap_ma_va_bo_ma(driver, base_url, server):
    """TV3-11 (bo sung UI): Bam chip WELCOME10 ap ma, bo ma tong tien ve cu."""
    register_and_login(driver, base_url, server)
    checkout = build_cart(driver, base_url, "prod1", 2)  # 900.000d
    checkout.coupon_chips_text()
    message = checkout.click_coupon_chip("WELCOME10", "thành công")
    assert "thành công" in message
    assert money(checkout.total_amount()) == 810000
    checkout.remove_coupon()
    checkout.wait_text(
        CheckoutLocators.TOTAL_AMOUNT, "900.000")
    assert money(checkout.total_amount()) == 900000


def test_tv3_12_tc56_admin_xem_tab_ma_giam_gia(driver, base_url, server):
    """TV3-12 (TC-52..56 phan xem): Admin mo tab ma giam gia thay 3 ma seed."""
    login_admin(driver, base_url, server)
    coupons = AdminPage(driver, base_url).open_coupons_tab()
    for code in ("WELCOME10", "SALE15", "GIAM50K"):
        assert code in coupons, f"Tab admin thieu ma {code}"


# ------------------------------------------------- catalog / wishlist
def test_tv3_13_tc79_chi_tiet_san_pham_dang_ban(driver, base_url, server):
    """TV3-13 (TC-79): Chi tiet prod1 hien ten, gia 450.000d, ton kho."""
    register_and_login(driver, base_url, server)
    product = ProductPage(driver, base_url).open_product("prod1")
    name = product.name_text("AIR FORCE")
    assert "AIR FORCE" in name
    assert money(product.price_text()) == 450000, \
        f"Gia sai: {product.price_text()}"
    assert "Còn" in product.stock_text("Còn")


def test_tv3_14_tc80_san_pham_khong_ton_tai(driver, base_url, server):
    """TV3-14 (TC-80): Mo san pham khong ton tai bao 'Sản phẩm không tồn tại'."""
    register_and_login(driver, base_url, server)
    product = ProductPage(driver, base_url).open_product("khong-co-that")
    assert "không tồn tại" in product.name_text("không tồn tại")


def test_tv3_15_tc81_them_yeu_thich_va_xem_o_ho_so(driver, base_url, server):
    """TV3-15 (TC-81): Them prod1 vao yeu thich, thay trong ho so."""
    register_and_login(driver, base_url, server)
    product = ProductPage(driver, base_url).open_product("prod1")
    product.name_text("AIR FORCE")
    before, after = product.toggle_wishlist()
    assert before != after, f"Trang thai yeu thich khong doi ({before} -> {after})"
    assert after == "true", f"Chua bat yeu thich: aria-pressed={after}"
    profile = ProfilePage(driver, base_url).open_profile()
    wishlist = profile.wishlist_text("AIR FORCE")
    assert "AIR FORCE" in wishlist
