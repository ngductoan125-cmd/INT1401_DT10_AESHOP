# -*- coding: utf-8 -*-
"""
INT1401 DT10 - Selenium Python rieng phan TV3 (Nguyen Duc Toan): ma giam gia
+ catalog/wishlist bo sung (TC-79..81).

Khac ban 18 ca noi tiep: moi ca o day DOC LAP - trinh duyet moi, tu dang ky
tai khoan test + nhap OTP, tu dung gio hang. Ca nay fail khong keo ca sau fail,
chay le tung ca duoc.

Fixture:
- server (function): tu seed + khoi dong lai AESHOP o cong rieng (mac dinh 3212)
  voi DB tam cho TUNG ca, doc OTP dev tu stdout server. Khoi dong lai tung ca
  de gio/gioi han dang ky 10 lan/15 phut theo IP khong lam hong cac ca sau.
- driver (function): Chrome headless moi cho tung ca.
- Moi ca tu chup man hinh vao screenshots/TV3-xx.png (ke ca khi fail).

Bien moi truong tuy chon:
  AESHOP_DIR     duong dan thu muc source AESHOP (chua src/server.js)
  SELENIUM_PORT  cong chay server tam (mac dinh 3212)
  HEADLESS=0     mo Chrome co giao dien de xem truc tiep
  CHROME_BIN     duong dan file chrome (neu Selenium khong tu tim thay)
  CHROMEDRIVER_PATH  duong dan chromedriver
"""
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request

import pytest
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)
SCREENSHOT_DIR = os.path.join(ROOT, "screenshots")
PORT = int(os.environ.get("SELENIUM_PORT", "3212"))
BASE_URL = f"http://127.0.0.1:{PORT}"

OTP_PATTERN = re.compile(r"\[DEV OTP\][^:]*cho (\S+): (\d{6})")


def find_aeshop_dir():
    """Tim source AESHOP: bien moi truong truoc, sau do cac vi tri quen thuoc."""
    candidates = []
    if os.environ.get("AESHOP_DIR"):
        candidates.append(os.environ["AESHOP_DIR"])
    candidates += [
        # Giai nen trong repo nop bai: 04_TuDongHoa/selenium-tv3
        os.path.join(ROOT, "..", "..", "05_HeThong_AESHOP", "shoestore-cnpm"),
        # Giai nen o goc repo: selenium-tv3 nam canh 05_HeThong_AESHOP
        os.path.join(ROOT, "..", "05_HeThong_AESHOP", "shoestore-cnpm"),
        os.path.join(ROOT, "..", "..", "..", "05_HeThong_AESHOP", "shoestore-cnpm"),
        # Workspace phat trien: proactivity/selenium-tv3/selenium-tv3
        os.path.join(ROOT, "..", "..", "..", "int1401-dt10-aeshop", "source", "shoestore-cnpm"),
        os.path.join(ROOT, "shoestore-cnpm"),
    ]
    for path in candidates:
        path = os.path.normpath(path)
        if os.path.isfile(os.path.join(path, "src", "server.js")):
            return path
    raise RuntimeError(
        "Khong tim thay source AESHOP (src/server.js). "
        "Hay dat bien moi truong AESHOP_DIR tro toi thu muc shoestore-cnpm "
        "(vi du PowerShell: $env:AESHOP_DIR = \"C:\\...\\05_HeThong_AESHOP\\shoestore-cnpm\")."
    )


class AeshopServer:
    """Server AESHOP tam + kho OTP doc tu stdout."""

    def __init__(self, base_url):
        self.base_url = base_url
        self.process = None
        self.log = ""
        self._otp_by_email = {}
        self._lock = threading.Lock()

    def start(self):
        sut = find_aeshop_dir()
        if not os.path.isdir(os.path.join(sut, "node_modules")):
            raise RuntimeError(
                f"Source AESHOP tai {sut} chua co node_modules. "
                "Chay 'npm ci' trong thu muc shoestore-cnpm truoc."
            )
        db_path = os.path.join(
            tempfile.gettempdir(), f"aeshop-selenium-tv3-{int(time.time())}.sqlite"
        )
        env = dict(os.environ)
        env.update(
            PORT=str(PORT),
            DB_PATH=db_path,
            SESSION_SECRET="selenium-tv3-test-secret",
            NODE_ENV="development",
        )
        for key in ("SMTP_HOST", "SMTP_USER", "SMTP_PASS"):
            env.pop(key, None)

        seed = subprocess.run(
            ["node", "src/config/seed.js"], cwd=sut, env=env,
            capture_output=True, text=True,
        )
        if seed.returncode != 0:
            raise RuntimeError(f"Seed loi:\n{seed.stderr[-2000:]}")

        self.process = subprocess.Popen(
            ["node", "src/server.js"], cwd=sut, env=env,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            text=True, encoding="utf-8", errors="replace",
        )
        threading.Thread(target=self._read_stdout, daemon=True).start()
        self._wait_health()
        return self

    def _read_stdout(self):
        for line in self.process.stdout:
            self.log += line
            for email, code in OTP_PATTERN.findall(line):
                with self._lock:
                    self._otp_by_email[email] = code

    def _wait_health(self, timeout=30):
        deadline = time.time() + timeout
        while time.time() < deadline:
            if self.process.poll() is not None:
                raise RuntimeError(f"Server chet som. Log cuoi:\n{self.log[-2000:]}")
            try:
                with urllib.request.urlopen(f"{self.base_url}/health", timeout=2) as r:
                    if r.status == 200:
                        return
            except Exception:
                time.sleep(0.5)
        raise RuntimeError(f"Server khong len duoc. Log cuoi:\n{self.log[-2000:]}")

    def wait_otp(self, email, timeout=15):
        deadline = time.time() + timeout
        while time.time() < deadline:
            with self._lock:
                if email in self._otp_by_email:
                    return self._otp_by_email[email]
            time.sleep(0.25)
        raise AssertionError(f"Khong thay OTP dev cho {email} trong log server")

    def forget_otp(self, email):
        with self._lock:
            self._otp_by_email.pop(email, None)

    def stop(self):
        if self.process:
            self.process.terminate()
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.process.kill()


@pytest.fixture()
def server():
    srv = AeshopServer(BASE_URL).start()
    yield srv
    srv.stop()


@pytest.fixture()
def base_url(server):
    return server.base_url


@pytest.fixture()
def driver(server):
    """Chrome moi cho tung ca: khong cookie/gio hang cua ca truoc."""
    options = Options()
    if os.environ.get("HEADLESS", "1") != "0":
        options.add_argument("--headless=new")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--window-size=1400,1000")
    if os.environ.get("CHROME_BIN"):
        options.binary_location = os.environ["CHROME_BIN"]
    service = None
    if os.environ.get("CHROMEDRIVER_PATH"):
        service = Service(executable_path=os.environ["CHROMEDRIVER_PATH"])
    drv = webdriver.Chrome(options=options, service=service)
    drv.set_page_load_timeout(30)
    drv.implicitly_wait(3)
    yield drv
    drv.quit()


@pytest.fixture(autouse=True)
def screenshot_each_test(request, driver):
    """Chup man hinh sau moi ca vao screenshots/TV3-xx.png."""
    yield
    os.makedirs(SCREENSHOT_DIR, exist_ok=True)
    match = re.search(r"tv3_(\d+)", request.node.name, re.I)
    name = f"TV3-{int(match.group(1)):02d}" if match else request.node.name
    try:
        driver.save_screenshot(os.path.join(SCREENSHOT_DIR, f"{name}.png"))
    except Exception:
        pass
