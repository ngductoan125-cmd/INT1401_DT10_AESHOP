from tests.conftest import BASE_URL

NAME = "Nguyen Van An"
PHONE = "0901234567"
ADDRESS = "123 Duong Le Trong Tan, Dai Kim, Hoang Mai, Ha Noi"


def add_product(product, size=None, color="Black", qty=1, clear=True, exclude_sizes=()):
    if clear:
        product.clear_cart(BASE_URL)
    product.open(BASE_URL, "/products/prod1")
    product.select_color(color)
    if size is None:
        # Tự chọn size còn đủ tồn cho số lượng cần thêm
        try:
            # Ưu tiên size còn >=2 để ca gộp/tăng số lượng không thiếu hàng
            size = product.select_size_with_stock(min_qty=max(qty, 2), exclude=exclude_sizes)
        except AssertionError:
            size = product.select_size_with_stock(min_qty=qty, exclude=exclude_sizes)
    else:
        product.select_size(size)
    if qty != 1:
        product.set_quantity(qty)
    product.add_to_cart()
    product.last_size = size
    return product


def goto_checkout(product, checkout):
    product.go_checkout_from_cart()
    checkout.pause(0.8)
    return checkout


def fill_valid(checkout, notes=""):
    checkout.fill(NAME, PHONE, ADDRESS, notes)
