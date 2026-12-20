# -*- coding: utf-8 -*-
"""Gio hang: so luong tren header (badge). Trang thanh toan nam o checkout_page."""
from locators import HeaderLocators
from pages.base_page import BasePage


class CartPage(BasePage):
    def badge_text(self):
        return self.text_of(HeaderLocators.CART_BADGE).strip()
