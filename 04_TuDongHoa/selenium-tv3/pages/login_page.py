# -*- coding: utf-8 -*-
"""Trang dang nhap + dang ky + nhap OTP (cum Tai khoan/OTP)."""
from locators import LoginLocators, OtpLocators, RegisterLocators
from pages.base_page import BasePage


class RegisterPage(BasePage):
    def open_register(self):
        return self.open("/register")

    def fill_form(self, fullname, username, email, phone, password):
        self.type_text(RegisterLocators.FULLNAME, fullname)
        self.type_text(RegisterLocators.USERNAME, username)
        self.type_text(RegisterLocators.EMAIL, email)
        self.type_text(RegisterLocators.PHONE, phone)
        self.type_text(RegisterLocators.PASSWORD, password)
        self.type_text(RegisterLocators.CONFIRM_PASSWORD, password)

    def submit(self):
        self.click(RegisterLocators.SUBMIT_BTN)

    def phone_validation_message(self):
        return self.driver.execute_script(
            "return document.getElementById('phone').validationMessage"
        )


class LoginPage(BasePage):
    def open_login(self):
        return self.open("/login")

    def login(self, email, password):
        """Dien email/mat khau va bam dang nhap (chua xu ly OTP)."""
        self.open_login()
        self.type_text(LoginLocators.EMAIL, email)
        self.type_text(LoginLocators.PASSWORD, password)
        self.click(LoginLocators.SUBMIT_BTN)

    def alert_text(self, needle):
        return self.wait_text(LoginLocators.ALERT, needle)


class OtpPage(BasePage):
    def submit_code(self, code):
        self.type_text(OtpLocators.CODE, code)
        self.click(OtpLocators.SUBMIT_BTN)

    def alert_text(self, needle):
        return self.wait_text(OtpLocators.ALERT, needle)

    def wait_left_otp_page(self, timeout=15):
        """Cho chuyen khoi /otp; neu OTP bi tu choi thi bao loi ngay."""
        import re

        from selenium.webdriver.support.ui import WebDriverWait

        def _check(_driver):
            if "/otp" not in self.current_url:
                return True
            alert = self.text_of(OtpLocators.ALERT)
            if re.search(r"không đúng|hết hạn|quá nhiều|thất bại", alert, re.I):
                raise AssertionError(f"OTP bi tu choi: {alert.strip()}")
            return False

        WebDriverWait(self.driver, timeout).until(
            _check, message="Dang nhap OTP chua chuyen trang"
        )
        self.wait_ready()
