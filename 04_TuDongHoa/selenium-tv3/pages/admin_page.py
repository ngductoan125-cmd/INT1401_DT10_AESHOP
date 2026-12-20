# -*- coding: utf-8 -*-
"""Trang quan tri: mo tab ma giam gia."""
from locators import AdminLocators
from pages.base_page import BasePage


class AdminPage(BasePage):
    def open_coupons_tab(self):
        tab = self.find(AdminLocators.COUPONS_TAB_LINK)
        self.driver.execute_script("arguments[0].click()", tab)
        return self.wait_text(AdminLocators.COUPONS_BODY, "WELCOME10")
