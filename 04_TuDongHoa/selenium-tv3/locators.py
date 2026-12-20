# -*- coding: utf-8 -*-
"""
INT1401 DT10 - AESHOP: tap trung toan bo locator (By, gia tri) tai mot cho.
Id lay tu source AESHOP (src/views/*.ejs). Khi giao dien doi id chi sua file nay.
"""
from selenium.webdriver.common.by import By


class HeaderLocators:
    SEARCH_TOGGLE = (By.ID, "searchToggle")
    SEARCH_INPUT = (By.ID, "searchInput")
    SEARCH_RESULTS = (By.ID, "searchResults")
    CART_BADGE = (By.ID, "cartBadge")


class RegisterLocators:
    FULLNAME = (By.ID, "fullname")
    USERNAME = (By.ID, "username")
    EMAIL = (By.ID, "email")
    PHONE = (By.ID, "phone")
    PASSWORD = (By.ID, "password")
    CONFIRM_PASSWORD = (By.ID, "confirmPassword")
    SUBMIT_BTN = (By.ID, "registerSubmitBtn")


class LoginLocators:
    EMAIL = (By.ID, "email")
    PASSWORD = (By.ID, "password")
    SUBMIT_BTN = (By.ID, "loginSubmitBtn")
    ALERT = (By.ID, "loginAlert")


class OtpLocators:
    CODE = (By.ID, "otpCode")
    SUBMIT_BTN = (By.ID, "otpSubmitBtn")
    ALERT = (By.ID, "otpAlert")


class CatalogLocators:
    GRID = (By.ID, "catalogGrid")


class ProductLocators:
    NAME = (By.ID, "p-name")
    PRICE_NEW = (By.ID, "p-price-new")
    STOCK_STATUS = (By.ID, "stockStatus")
    QTY = (By.ID, "qty")
    PLUS_BTN = (By.ID, "plus")
    ADD_CART_BTN = (By.ID, "addcart")
    WISHLIST_BTN = (By.ID, "wishlistBtn")
    DETAIL_MESSAGE = (By.ID, "detailMessage")
    REVIEW_FORM_CONTAINER = (By.ID, "reviewFormContainer")


class CheckoutLocators:
    ORDER_ITEMS = (By.ID, "orderItemsContainer")
    COUPON_CODE = (By.ID, "couponCode")
    APPLY_COUPON_BTN = (By.ID, "applyCouponBtn")
    COUPON_MSG = (By.ID, "couponMsg")
    COUPON_CHIPS = (By.ID, "couponChips")
    REMOVE_COUPON_BTN = (By.ID, "removeCouponBtn")
    SUBTOTAL = (By.ID, "subtotal")
    DISCOUNT_AMOUNT = (By.ID, "discountAmount")
    TOTAL_AMOUNT = (By.ID, "totalAmount")
    SHIPPING_NAME = (By.ID, "shippingName")
    SHIPPING_PHONE = (By.ID, "shippingPhone")
    SHIPPING_ADDRESS = (By.ID, "shippingAddress")
    PLACE_ORDER_BTN = (By.ID, "placeOrderBtn")


class ProfileLocators:
    USER_NAME = (By.ID, "userName")
    USER_EMAIL = (By.ID, "userEmail")
    ORDERS_CONTAINER = (By.ID, "ordersContainer")
    WISHLIST_CONTAINER = (By.ID, "wishlistContainer")


class AdminLocators:
    COUPONS_TAB_LINK = (By.CSS_SELECTOR, 'a[data-tab="couponsTab"]')
    COUPONS_BODY = (By.ID, "adminCouponsBody")
