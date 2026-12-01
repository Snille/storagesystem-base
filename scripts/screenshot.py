"""Take the README screenshot from the isolated browser fixture.

    python scripts/screenshot.py

Starts scripts/browser-fixture.js with its synthetic seed data on port 3299, signs in
with the fixture's disposable management key, and writes docs/screenshot.png
(1280x1000, dark theme). It never touches a real installation. Needs Node and the
Python package playwright with its Chromium (python -m playwright install chromium).
"""

import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PORT = 3299
URL = f"http://127.0.0.1:{PORT}/"
OUT = ROOT / "docs" / "screenshot.png"


def wait_for_server(fixture: subprocess.Popen) -> None:
    for _ in range(100):
        if fixture.poll() is not None:
            sys.exit("The browser fixture stopped before it was ready.")
        try:
            urllib.request.urlopen(URL + "healthz", timeout=1)
            return
        except OSError:
            time.sleep(0.1)
    sys.exit("The browser fixture did not start.")


def main() -> None:
    env = {**os.environ, "FIXTURE_SEED": "1", "FIXTURE_PORT": str(PORT), "FIXTURE_HOST": "127.0.0.1"}
    fixture = subprocess.Popen(["node", "scripts/browser-fixture.js"], cwd=ROOT, env=env)
    try:
        wait_for_server(fixture)
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1280, "height": 1000}, device_scale_factor=1)
            page.add_init_script("localStorage.setItem('snille-theme', 'dark')")
            page.goto(URL)
            page.fill("#key", "ui-fixture-admin")
            page.click("#connect-form button")
            page.wait_for_selector("#workspace:not([hidden]) .box-card")
            page.wait_for_function("[...document.images].every(image => image.complete)")
            OUT.parent.mkdir(exist_ok=True)
            page.screenshot(path=str(OUT))
            browser.close()
        print(f"Wrote {OUT.relative_to(ROOT)}")
    finally:
        fixture.terminate()
        fixture.wait()


if __name__ == "__main__":
    main()
