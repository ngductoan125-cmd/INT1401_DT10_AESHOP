# -*- coding: utf-8 -*-
"""Trang ho so: thong tin tai khoan + don hang cua toi."""
from locators import ProfileLocators
from pages.base_page import BasePage


class ProfilePage(BasePage):
    def open_profile(self):
        return self.open("/profile")

    def user_name(self, expected):
        return self.wait_text(ProfileLocators.USER_NAME, expected)

    def user_email(self, expected):
        return self.wait_text(ProfileLocators.USER_EMAIL, expected)

    def orders_text(self):
        return self.wait_text_length(ProfileLocators.ORDERS_CONTAINER, 10)


    def wishlist_text(self, needle):
        return self.wait_text(ProfileLocators.WISHLIST_CONTAINER, needle)
