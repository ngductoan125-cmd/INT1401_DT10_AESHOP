import pytest
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

from pages.login_page import LoginPage
from pages.product_page import ProductPage
from pages.checkout_page import CheckoutPage
from pages.profile_page import ProfilePage

# ===== Cấu hình =====
BASE_URL = "http://localhost:3000"  # đổi nếu dùng ngrok
EMAIL = "customer@shoestore.vn"
PASSWORD = "Customer@123"


@pytest.fixture(scope="session")
def driver():
    """Một trình duyệt dùng chung cả phiên – đăng nhập 1 lần."""
    options = Options()
    # Không headless để bạn nhìn thấy thao tác
    options.add_argument("--start-maximized")
    options.add_argument("--disable-notifications")
    drv = webdriver.Chrome(options=options)
    yield drv
    drv.quit()


@pytest.fixture(scope="session")
def logged_in(driver):
    """Đăng nhập 1 lần cho cả session (chỉ hỏi OTP một lần)."""
    login = LoginPage(driver)
    login.open(BASE_URL)
    login.login(EMAIL, PASSWORD)
    print("\n>>> Kiểm tra cửa sổ CMD chạy server để lấy mã OTP")
    while True:
        otp = input("Nhập mã OTP (6 số): ").strip()
        if otp.isdigit() and len(otp) == 6:
            break
        print("  Mã OTP phải gồm đúng 6 chữ số, nhập lại nhé "
              "(đừng dán lệnh pytest vào đây).")
    login.enter_otp(otp)
    yield driver


@pytest.fixture
def product(driver):
    return ProductPage(driver)


@pytest.fixture
def checkout(driver):
    return CheckoutPage(driver)


@pytest.fixture
def profile(driver):
    return ProfilePage(driver)
