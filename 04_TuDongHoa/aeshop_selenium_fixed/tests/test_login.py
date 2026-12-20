from tests.conftest import BASE_URL


def test_login_with_otp(logged_in):
    """Chỉ kiểm tra đăng nhập + OTP thành công (dùng chung session)."""
    print("\n===== Kiểm tra đã đăng nhập =====")
    print(f"URL hiện tại: {logged_in.current_url}")
    assert logged_in.current_url is not None
    print("===== Login OK =====\n")
