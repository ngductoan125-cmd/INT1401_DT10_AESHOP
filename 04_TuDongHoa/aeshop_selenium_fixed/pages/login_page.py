from selenium.webdriver.common.by import By
from pages.base_page import BasePage


class LoginPage(BasePage):
    EMAIL = (By.ID, "email")
    PASSWORD = (By.ID, "password")
    SUBMIT = (By.ID, "loginSubmitBtn")
    OTP_INPUT = (By.ID, "otpCode")
    OTP_SUBMIT = (By.ID, "otpSubmitBtn")

    def open(self, base_url):
        print("  [Login] Mở trang đăng nhập...")
        self.driver.get(f"{base_url.rstrip('/')}/login")
        self.find_visible(*self.EMAIL)

    def login(self, email, password):
        print(f"  [Login] Nhập email: {email}")
        self.type_text(*self.EMAIL, email)
        print("  [Login] Nhập mật khẩu...")
        self.type_text(*self.PASSWORD, password)
        print("  [Login] Bấm Đăng nhập & nhận OTP...")
        self.click(*self.SUBMIT)
        self.find_visible(*self.OTP_INPUT)

    def enter_otp(self, otp):
        print("  [Login] Nhập OTP...")
        self.type_text(*self.OTP_INPUT, otp)
        self.click(*self.OTP_SUBMIT)
        self.wait.until(lambda d: "/login" not in d.current_url
                        and "/otp" not in d.current_url)
        print("  [Login] Đăng nhập xong.")
