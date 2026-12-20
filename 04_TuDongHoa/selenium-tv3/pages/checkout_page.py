# -*- coding: utf-8 -*-
"""Trang thanh toan: ma giam gia + thong tin giao hang + dat hang COD."""
from locators import CheckoutLocators
from pages.base_page import BasePage


class CheckoutPage(BasePage):
    def open_checkout(self):
        self.open("/checkout")
        self.wait_text_length(CheckoutLocators.ORDER_ITEMS, 10)
        return self

    def apply_coupon(self, code, expected_msg):
        self.type_text(CheckoutLocators.COUPON_CODE, code)
        self.click(CheckoutLocators.APPLY_COUPON_BTN)
        return self.wait_text(CheckoutLocators.COUPON_MSG, expected_msg)

    def total_amount(self):
        return self.text_of(CheckoutLocators.TOTAL_AMOUNT).strip()

    def discount_amount(self):
        return self.text_of(CheckoutLocators.DISCOUNT_AMOUNT).strip()

    def fill_shipping(self, name=None, phone=None, address=None):
        if name is not None:
            self.type_text(CheckoutLocators.SHIPPING_NAME, name)
        if phone is not None:
            self.type_text(CheckoutLocators.SHIPPING_PHONE, phone)
        if address is not None:
            self.type_text(CheckoutLocators.SHIPPING_ADDRESS, address)

    def set_phone_raw(self, value):
        """Gan thang gia tri SDT (bo qua go phim) de kiem tra chan o buoc dat hang."""
        self.driver.execute_script(
            "document.getElementById('shippingPhone').value = arguments[0]", value
        )

    def place_order(self):
        self.click(CheckoutLocators.PLACE_ORDER_BTN)


    def subtotal_amount(self):
        return self.text_of(CheckoutLocators.SUBTOTAL).strip()

    def coupon_chips_text(self):
        return self.wait_text_length(CheckoutLocators.COUPON_CHIPS, 10)

    def click_coupon_chip(self, code, expected_msg):
        from selenium.webdriver.common.by import By
        chip = self.find_visible(
            (By.CSS_SELECTOR, f'button.coupon-chip[data-coupon="{code}"]'))
        self.driver.execute_script("arguments[0].click()", chip)
        return self.wait_text(CheckoutLocators.COUPON_MSG, expected_msg)

    def remove_coupon(self):
        self.click(CheckoutLocators.REMOVE_COUPON_BTN)

    def place_order_enabled(self):
        return self.find(CheckoutLocators.PLACE_ORDER_BTN).is_enabled()
