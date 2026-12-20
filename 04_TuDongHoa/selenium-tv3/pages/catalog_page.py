# -*- coding: utf-8 -*-
"""Trang danh sach san pham (loc theo thuong hieu)."""
from locators import CatalogLocators
from pages.base_page import BasePage


class CatalogPage(BasePage):
    def open_brand(self, brand):
        return self.open(f"/products?brand={brand}")

    def grid_text(self):
        return self.wait_text_length(CatalogLocators.GRID, 20)
