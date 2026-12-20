# -*- coding: utf-8 -*-
"""Trang chi tiet san pham: them vao gio, yeu thich, khu vuc danh gia."""
import re

from selenium.webdriver.support.ui import WebDriverWait

from locators import HeaderLocators, ProductLocators
from pages.base_page import BasePage


class ProductPage(BasePage):
    def open_product(self, product_id="prod1"):
        self.open(f"/products/{product_id}")
        self.wait_text_length(ProductLocators.NAME, 0)
        return self

    def increase_quantity(self):
        self.click(ProductLocators.PLUS_BTN)

    def add_to_cart(self):
        self.click(ProductLocators.ADD_CART_BTN)

    def wait_cart_badge(self, expected, timeout=10):
        def _check(_driver):
            badge = self.text_of(HeaderLocators.CART_BADGE).strip()
            msg = self.text_of(ProductLocators.DETAIL_MESSAGE)
            return badge == str(expected) or bool(re.search(r"giỏ", msg, re.I))

        WebDriverWait(self.driver, timeout).until(
            _check, message="Gio hang chua cap nhat"
        )

    def wishlist_pressed(self):
        return self.find(ProductLocators.WISHLIST_BTN).get_attribute("aria-pressed")

    def toggle_wishlist(self):
        before = self.wishlist_pressed()
        self.click(ProductLocators.WISHLIST_BTN)
        try:
            WebDriverWait(self.driver, 10).until(
                lambda d: self.wishlist_pressed() != before
            )
        except Exception:
            pass  # de assert o test bao ro trang thai truoc/sau
        return before, self.wishlist_pressed()

    def review_hint(self, needle):
        return self.wait_text(ProductLocators.REVIEW_FORM_CONTAINER, needle)


    def price_text(self):
        return self.wait_text_length(ProductLocators.PRICE_NEW, 3)

    def stock_text(self, needle="Còn"):
        return self.wait_text(ProductLocators.STOCK_STATUS, needle)

    def quantity_value(self):
        return self.find(ProductLocators.QTY).get_attribute("value")

    def name_text(self, needle):
        return self.wait_text(ProductLocators.NAME, needle)
