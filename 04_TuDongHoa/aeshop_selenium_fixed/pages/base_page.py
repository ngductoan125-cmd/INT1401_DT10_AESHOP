import time
from selenium.common.exceptions import NoAlertPresentException, StaleElementReferenceException
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC


class BasePage:
    def __init__(self, driver, timeout=20):
        self.driver = driver
        self.wait = WebDriverWait(driver, timeout)
        self.step_delay = 0.3

    def pause(self, sec=None):
        time.sleep(sec if sec is not None else self.step_delay)

    def find(self, by, value):
        return self.wait.until(EC.presence_of_element_located((by, value)))

    def find_clickable(self, by, value):
        return self.wait.until(EC.element_to_be_clickable((by, value)))

    def find_visible(self, by, value):
        return self.wait.until(EC.visibility_of_element_located((by, value)))

    def click(self, by, value):
        el = self.find_clickable(by, value)
        self.click_element(el)
        return el

    def click_element(self, el):
        self.driver.execute_script(
            "arguments[0].scrollIntoView({block: 'center'});", el)
        self.pause(0.2)
        try:
            el.click()
        except Exception:
            self.driver.execute_script("arguments[0].click();", el)
        self.pause()

    def type_text(self, by, value, text):
        el = self.find_visible(by, value)
        self.driver.execute_script(
            "arguments[0].scrollIntoView({block: 'center'});", el)
        try:
            el.click()
        except Exception:
            self.driver.execute_script("arguments[0].focus();", el)
        el.clear()
        el.send_keys(text)
        actual = el.get_attribute("value")
        # Ô số thẻ tự chèn khoảng trắng (4242 4242...), so sánh bỏ khoảng trắng
        assert actual.replace(" ", "") == text.replace(" ", ""), \
            f"Nhập '{text}' vào {value} không thành công, đang là '{actual}'"
        self.pause()
        return el

    def is_visible(self, by, value, timeout=5):
        try:
            WebDriverWait(self.driver, timeout).until(
                EC.visibility_of_element_located((by, value)))
            return True
        except Exception:
            return False

    def visible_elements(self, by, value):
        result = []
        for el in self.driver.find_elements(by, value):
            try:
                if el.is_displayed():
                    result.append(el)
            except StaleElementReferenceException:
                continue
        return result

    def accept_alert(self, timeout=5):
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                alert = self.driver.switch_to.alert
                text = alert.text
                alert.accept()
                return text
            except NoAlertPresentException:
                time.sleep(0.2)
        return None
