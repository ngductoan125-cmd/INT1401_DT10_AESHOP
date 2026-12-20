# -*- coding: utf-8 -*-
"""Trang chu + tim kiem tren header."""
from locators import HeaderLocators
from pages.base_page import BasePage


class HomePage(BasePage):
    def open_home(self):
        return self.open("/")

    @property
    def title(self):
        return self.driver.title

    def search(self, keyword):
        """Mo o tim kiem tren header, go tu khoa, tra ve text ket qua."""
        self.click(HeaderLocators.SEARCH_TOGGLE)
        self.type_text(HeaderLocators.SEARCH_INPUT, keyword)
        return self.wait_text_length(HeaderLocators.SEARCH_RESULTS, 0)
