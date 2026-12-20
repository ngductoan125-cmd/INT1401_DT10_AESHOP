import time
from selenium.webdriver.common.by import By
from pages.base_page import BasePage


class ProductPage(BasePage):
    ADD_CART = (By.ID, "addcart")
    BUY_NOW = (By.ID, "buy")
    QTY = (By.ID, "qty")
    CART_BTN = (By.ID, "cartBtn")
    CART_BADGE = (By.ID, "cartBadge")
    CHECKOUT_BTN = (By.ID, "checkoutBtn")
    CLEAR_CART = (By.ID, "clearCartBtn")
    DETAIL_MESSAGE = (By.ID, "detailMessage")

    def open(self, base_url, path="/products/prod1"):
        print(f"  [Product] Mở {path}...")
        self.driver.get(f"{base_url.rstrip('/')}{path}")
        # Chờ variants tải xong rồi mới chọn màu/size
        self.wait.until(lambda d: len(d.find_elements(
            By.CSS_SELECTOR, "button.color-option")) > 0
            and d.find_element(By.ID, "stockStatus").text.strip())
        self.pause(0.5)

    def _select_option(self, css, text, label):
        for btn in self.visible_elements(By.CSS_SELECTOR, css):
            if (btn.text or "").strip() == str(text):
                self.click_element(btn)
                self.wait.until(lambda d: "active" in (
                    btn.get_attribute("class") or ""))
                print(f"  [Product] Đã chọn {label} {text}")
                return
        raise AssertionError(f"Không tìm thấy {label} '{text}'")

    def select_color(self, color="Black"):
        self._select_option("button.color-option", color, "màu")

    def select_size(self, size="40"):
        self._select_option("button.size-option", size, "size")

    def add_to_cart(self):
        print("  [Product] Bấm #addcart 'Thêm Vào Giỏ'...")
        self.click(*self.ADD_CART)
        def message_ready(d):
            els = d.find_elements(*self.DETAIL_MESSAGE)
            return els and els[0].is_displayed() and els[0].text.strip()
        self.wait.until(message_ready)
        msg = self.find_visible(*self.DETAIL_MESSAGE).text
        assert "Đã thêm vào giỏ hàng" in msg, f"Thêm giỏ thất bại: {msg}"
        print(f"  [Product] {msg}")

    def badge_count(self):
        badges = self.driver.find_elements(*self.CART_BADGE)
        if not badges or not badges[0].is_displayed():
            return 0
        text = badges[0].text.strip()
        return int(text) if text.isdigit() else 0

    def cart_line_count(self):
        return self.driver.execute_script(
            "return document.querySelectorAll('.cart-drawer .cart-item').length")

    def open_cart_panel(self):
        drawers = self.driver.find_elements(By.CSS_SELECTOR, ".cart-drawer")
        if drawers and "open" in (drawers[0].get_attribute("class") or ""):
            return
        print("  [Product] Mở panel giỏ (#cartBtn)...")
        self.click(*self.CART_BTN)
        self.wait.until(lambda d: "open" in (
            d.find_element(By.CSS_SELECTOR, ".cart-drawer")
            .get_attribute("class") or ""))
        time.sleep(0.8)  # chờ loadCartItems() tải items từ API
        self.wait.until(lambda d: "Đang tải" not in
                        d.find_element(By.ID, "drawerBody").text)

    def clear_cart(self, base_url):
        """Dọn giỏ trước mỗi test: bấm Xóa giỏ + accept confirm của web."""
        self.driver.get(base_url.rstrip("/") + "/")
        self.open_cart_panel()
        if self.cart_line_count() == 0:
            print("  [Cart] Giỏ đã trống")
            return
        self.click(*self.CLEAR_CART)
        alert_text = self.accept_alert(timeout=5)
        print(f"  [Cart] Confirm: {alert_text}")
        self.wait.until(lambda d: self.cart_line_count() == 0)
        print("  [Cart] Đã xóa toàn bộ giỏ")

    def go_checkout_from_cart(self):
        self.open_cart_panel()
        assert self.cart_line_count() > 0, "Giỏ trống, không vào checkout được"
        print("  [Product] Bấm Thanh toán (#checkoutBtn)...")
        self.click(*self.CHECKOUT_BTN)
        self.wait.until(lambda d: "/checkout" in d.current_url)
        print(f"  [Product] Đã vào {self.driver.current_url}")

    # ----- thao tác giỏ / số lượng (TC-B02..B18) -----
    def stock(self):
        import re
        text = self.driver.find_element(By.ID, "stockStatus").text
        if "Hết hàng" in text:
            return 0
        m = re.search(r"Còn\s+(\d+)", text)
        assert m, f"Không đọc được tồn kho: {text}"
        return int(m.group(1))

    def price(self):
        import re
        text = self.driver.find_element(By.ID, "p-price-new").text
        return int(re.sub(r"[^\d]", "", text))

    def set_quantity(self, qty):
        el = self.find_visible(*self.QTY)
        el.click()
        el.clear()
        el.send_keys(str(qty))
        self.pause()
        return el.get_attribute("value")

    def add_to_cart_expect_error(self):
        self.click(*self.ADD_CART)
        self.pause(1)
        els = self.driver.find_elements(*self.DETAIL_MESSAGE)
        return els[0].text if els and els[0].is_displayed() else ""

    def cart_total(self):
        import re
        text = self.driver.find_element(By.ID, "cartTotal").text
        digits = re.sub(r"[^\d]", "", text)
        return int(digits) if digits else 0

    def first_line_qty(self):
        items = self.visible_elements(By.CSS_SELECTOR, ".cart-drawer .cart-item")
        return int(items[0].get_attribute("data-qty")) if items else 0

    def _line_button(self, css):
        self.open_cart_panel()
        buttons = self.visible_elements(By.CSS_SELECTOR, css)
        assert buttons, f"Không tìm thấy nút {css} trong giỏ"
        before_qty, before_lines = self.first_line_qty(), self.cart_line_count()
        self.click_element(buttons[0])
        alert = self.accept_alert(timeout=1)
        if alert:
            return alert
        try:
            self.wait.until(lambda d: self.first_line_qty() != before_qty
                            or self.cart_line_count() != before_lines)
        except Exception:
            pass
        self.pause(0.5)
        return None

    def increase_first_line(self):
        return self._line_button(".cart-drawer .qty-inc")

    def decrease_first_line(self):
        return self._line_button(".cart-drawer .qty-dec")

    def remove_first_line(self):
        self.open_cart_panel()
        before = self.cart_line_count()
        assert before > 0, "Giỏ trống, không có dòng để xóa"
        buttons = self.visible_elements(
            By.CSS_SELECTOR, ".cart-drawer .remove-item")
        self.click_element(buttons[0])
        self.wait.until(lambda d: self.cart_line_count() == before - 1)

    def select_size_with_stock(self, min_qty=1, exclude=()):
        """Chọn size đầu tiên còn đủ tồn kho (tránh variant đã bị trừ hết
        sau nhiều lượt đặt hàng), trả về size đã chọn."""
        sizes = [b.text.strip() for b in self.visible_elements(
            By.CSS_SELECTOR, "button.size-option")]
        for size in sizes:
            if size in [str(s) for s in exclude]:
                continue
            self.select_size(size)
            try:
                if self.stock() >= min_qty:
                    print(f"  [Product] Size {size} còn {self.stock()} sản phẩm")
                    return size
            except AssertionError:
                continue
        raise AssertionError(
            f"Không còn size nào đủ {min_qty} sản phẩm, hãy seed lại dữ liệu")
