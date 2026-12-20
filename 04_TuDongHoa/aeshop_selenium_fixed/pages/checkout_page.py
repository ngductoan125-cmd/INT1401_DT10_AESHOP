from selenium.webdriver.common.by import By
from pages.base_page import BasePage


class CheckoutPage(BasePage):
    """Form checkout theo ID/value thật trong checkout.ejs:
    shippingName, shippingPhone, shippingAddress, notes,
    radio shipping standard/express, payment cod/bank_transfer/card/momo/zalopay/vnpay,
    nút #placeOrderBtn, kết quả #paymentResult, lỗi #checkoutAlert."""

    def open(self, base_url):
        url = f"{base_url.rstrip('/')}/checkout"
        print(f"  [Checkout] Mở {url}")
        self.driver.get(url)
        self.wait.until(lambda d: "/checkout" in d.current_url)
        self.find_visible(By.ID, "shippingName")
        self.pause(0.8)  # chờ loadCheckoutData() điền sẵn thông tin + giỏ

    def fill(self, name, phone, address, notes=""):
        print("  [Checkout] Điền form giao hàng...")
        self.type_text(By.ID, "shippingName", name)
        self.type_text(By.ID, "shippingPhone", phone)
        self.type_text(By.ID, "shippingAddress", address)
        if notes:
            self.type_text(By.ID, "notes", notes)
        print("  [Checkout] Đã điền form.")

    def _pick_radio(self, name, value, label):
        radios = self.driver.find_elements(
            By.CSS_SELECTOR, f"input[name='{name}'][value='{value}']")
        assert radios, f"Không tìm thấy radio {name}={value} ({label})"
        # Radio bị ẩn sau label -> click bằng JS, vẫn kích hoạt sự kiện change
        self.driver.execute_script("arguments[0].click();", radios[0])
        self.wait.until(lambda d: radios[0].is_selected())
        print(f"  [Checkout] Đã chọn {label}")
        self.pause()

    def select_standard_shipping(self):
        self._pick_radio("shipping", "standard", "Giao tiêu chuẩn")

    def select_express_shipping(self):
        self._pick_radio("shipping", "express", "Giao nhanh")

    def select_cod(self):
        self._pick_radio("payment", "cod", "COD")

    def select_bank(self):
        self._pick_radio("payment", "bank_transfer", "Chuyển khoản / QR")
        self.wait.until(lambda d: d.find_element(By.ID, "bankPanel").is_displayed())
        print("  [Checkout] Panel chuyển khoản đã hiện")

    def place_order(self):
        print("  [Checkout] Bấm Đặt hàng (#placeOrderBtn)...")
        btn = self.find_clickable(By.ID, "placeOrderBtn")
        assert btn.is_enabled(), "Nút Đặt hàng đang bị khóa (giỏ trống?)"
        self.click_element(btn)

        def done(d):
            result = d.find_elements(By.ID, "paymentResult")
            if result and result[0].is_displayed() and "đã được tạo" in result[0].text:
                return True
            alert = d.find_elements(By.ID, "checkoutAlert")
            if alert and alert[0].is_displayed() and alert[0].text.strip():
                raise AssertionError(f"Đặt hàng lỗi: {alert[0].text}")
            return False

        self.wait.until(done)
        text = self.find_visible(By.ID, "paymentResult").text
        print(f"  [Checkout] Kết quả: {text.splitlines()[0]}")
        return text

    def confirm_paid(self):
        print("  [Checkout] Bấm 'Tôi đã chuyển khoản' (#confirmPaidBtn)...")
        self.click(By.ID, "confirmPaidBtn")
        self.wait.until(lambda d: d.find_element(
            By.ID, "checkoutAlert").text.strip())
        msg = self.driver.find_element(By.ID, "checkoutAlert").text
        print(f"  [Checkout] {msg}")
        return msg

    # ----- mở rộng: thẻ / ví / lỗi (TC-B22..B31, TT01..TT05) -----
    def select_card(self):
        self._pick_radio("payment", "card", "Thẻ ngân hàng")
        self.wait.until(lambda d: d.find_element(By.ID, "cardPanel").is_displayed())

    def select_wallet(self, value, label):
        self._pick_radio("payment", value, label)
        self.wait.until(lambda d: d.find_element(By.ID, "walletPanel").is_displayed())

    def fill_card(self, number, holder="NGUYEN VAN A", expiry="12/28", cvv="123"):
        self.type_text(By.ID, "cardNumber", number)
        self.type_text(By.ID, "cardHolder", holder)
        self.type_text(By.ID, "cardExpiry", expiry)
        self.type_text(By.ID, "cardCvv", cvv)

    def total_amount(self):
        import re
        text = self.driver.find_element(By.ID, "totalAmount").text
        digits = re.sub(r"[^\d]", "", text)
        return int(digits) if digits else 0

    def shipping_fee(self):
        import re
        text = self.driver.find_element(By.ID, "shippingFee").text
        digits = re.sub(r"[^\d]", "", text)
        return int(digits) if digits else 0

    def place_order_expect_error(self):
        """Bấm Đặt hàng và chờ báo lỗi (checkoutAlert hoặc validation của trình duyệt)."""
        btn = self.find_clickable(By.ID, "placeOrderBtn")
        self.click_element(btn)
        self.pause(1.5)
        alert = self.driver.find_elements(By.ID, "checkoutAlert")
        if alert and alert[0].is_displayed() and alert[0].text.strip():
            return alert[0].text
        # Validation HTML5: trường invalid đầu tiên
        invalid = self.driver.execute_script(
            "const el=document.querySelector('#checkoutForm :invalid');"
            "return el ? (el.id + ': ' + el.validationMessage) : ''")
        return invalid or ""

    def order_created(self):
        els = self.driver.find_elements(By.ID, "paymentResult")
        return bool(els and els[0].is_displayed()
                    and "đã được tạo" in els[0].text)
