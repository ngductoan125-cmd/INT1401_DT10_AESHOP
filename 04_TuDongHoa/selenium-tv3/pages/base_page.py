# -*- coding: utf-8 -*-
"""BasePage: thao tac dung chung cho moi Page Object (cho doi bang WebDriverWait + EC)."""
import time

from selenium.common.exceptions import NoSuchElementException, TimeoutException
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait


class BasePage:
    def __init__(self, driver, base_url):
        self.driver = driver
        self.base_url = base_url.rstrip("/")

    # ---------- dieu huong ----------
    def open(self, path="/"):
        self.driver.get(self.base_url + path)
        self.wait_ready()
        return self

    def wait_ready(self, timeout=15):
        WebDriverWait(self.driver, timeout).until(
            lambda d: d.execute_script("return document.readyState") == "complete"
        )

    def wait_url_contains(self, needle, timeout=10):
        WebDriverWait(self.driver, timeout).until(EC.url_contains(needle))

    @property
    def current_url(self):
        return self.driver.current_url

    # ---------- tim phan tu ----------
    def find(self, locator, timeout=10):
        """Cho phan tu xuat hien roi tra ve (khong bat buoc hien thi)."""
        return WebDriverWait(self.driver, timeout).until(
            EC.presence_of_element_located(locator)
        )

    def find_visible(self, locator, timeout=10):
        return WebDriverWait(self.driver, timeout).until(
            EC.visibility_of_element_located(locator)
        )

    def text_of(self, locator):
        """Doc text ngay, khong cho hien thi (alert an display:none se lam treo neu cho)."""
        try:
            return self.driver.find_element(*locator).text
        except NoSuchElementException:
            return ""

    def wait_text(self, locator, needle, timeout=10):
        WebDriverWait(self.driver, timeout).until(
            lambda d: needle in self.text_of(locator),
            message=f"{locator} khong chua '{needle}'",
        )
        return self.text_of(locator)

    def wait_text_length(self, locator, min_length, timeout=10):
        WebDriverWait(self.driver, timeout).until(
            lambda d: len(self.text_of(locator)) > min_length,
            message=f"{locator} chua co noi dung",
        )
        return self.text_of(locator)

    # ---------- thao tac ----------
    def type_text(self, locator, value):
        self.wait_ready()
        element = self.find_visible(locator)
        element.clear()
        element.send_keys(value)
        return element

    def click(self, locator):
        self.wait_ready()
        element = self.find(locator)
        self.driver.execute_script(
            'arguments[0].scrollIntoView({block: "center"})', element
        )
        try:
            WebDriverWait(self.driver, 5).until(EC.element_to_be_clickable(locator))
            element.click()
        except Exception:
            self.driver.execute_script("arguments[0].click()", element)

    def clear_cookies(self):
        """Dang xuat sach phien: xoa cookie bang CDP truoc (delete_all_cookies
        treo tren mot so ban Chrome headless), roi xoa storage."""
        try:
            self.driver.execute_cdp_cmd("Network.clearBrowserCookies", {})
        except Exception:
            self.driver.delete_all_cookies()
        try:
            self.driver.execute_script(
                "sessionStorage.clear(); localStorage.clear();"
            )
        except Exception:
            pass

    @staticmethod
    def sleep(seconds):
        time.sleep(seconds)

    def body_text(self):
        from selenium.webdriver.common.by import By

        return self.driver.find_element(By.TAG_NAME, "body").text

    def wait_body_contains_any(self, needles, timeout=12):
        def _check(_driver):
            text = self.body_text().lower()
            return any(n.lower() in text for n in needles)

        try:
            WebDriverWait(self.driver, timeout).until(_check)
            return True
        except TimeoutException:
            return False
