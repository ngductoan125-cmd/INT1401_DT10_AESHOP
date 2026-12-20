from selenium.webdriver.common.by import By
from pages.base_page import BasePage


class ProfilePage(BasePage):
    def open(self, base_url):
        self.driver.get(base_url.rstrip("/") + "/profile")
        self.wait.until(lambda d: "/profile" in d.current_url)
        self.pause(1)  # chờ loadOrders()
        return self

    def orders_text(self):
        return self.driver.find_element(By.ID, "ordersContainer").text

    def order_count(self):
        return self.driver.execute_script(
            "return document.querySelectorAll('#ordersContainer .order-card, "
            "#ordersContainer [class*=order]').length")

    def cancel_first_order(self):
        buttons = self.visible_elements(By.CSS_SELECTOR, ".btn-cancel-order")
        assert buttons, "Không có đơn pending nào để hủy"
        self.click_element(buttons[0])
        alert = self.accept_alert(timeout=5)
        print(f"  [Profile] Confirm hủy: {alert}")
        self.pause(1)
        return alert
