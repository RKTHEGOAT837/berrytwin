import json, re, time, sys
from playwright.sync_api import sync_playwright
mail = lambda: json.load(open("/tmp/bt-mail.json"))
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pg = b.new_page(viewport={"width": 1366, "height": 900})
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    # block OSM tiles (no internet allowlist) quietly
    pg.route("**/tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, body=b""))
    pg.goto("http://localhost:8888/"); pg.screenshot(path="test/s-home.png", full_page=False)
    pg.goto("http://localhost:8888/app/")
    pg.fill("#em", "ui@test.in"); pg.click("#f1 button"); pg.wait_for_selector("#step2:not(.hide)")
    code = re.search(r"\d{6}", mail()[-1]["subject"]).group(0)
    pg.fill("#code", code); pg.fill("#nm", "Asha Desai"); pg.fill("#org", "Desai Berries"); pg.click("#f2 button")
    pg.wait_for_selector(".shell"); time.sleep(1); pg.screenshot(path="test/s-welcome.png")
    pg.goto("http://localhost:8888/app/#/"); time.sleep(1.5); pg.screenshot(path="test/s-dash.png")
    for h in ["#/berries", "#/trips", "#/trips/new", "#/alerts", "#/account", "#/flash"]:
        pg.goto("http://localhost:8888/app/" + h); time.sleep(1.2); pg.screenshot(path="test/s-" + h.strip("#/").replace("/", "-") + ".png")
    pg.set_viewport_size({"width": 390, "height": 844}); pg.goto("http://localhost:8888/app/#/account"); time.sleep(1); pg.screenshot(path="test/s-mobile.png")
    pg.set_viewport_size({"width": 1366, "height": 900})
    pg.goto("http://localhost:8888/admin/"); pg.fill("#em", "owner@test.in"); pg.click("#f1 button"); pg.wait_for_selector("#f2:not(.hide)")
    pg.fill("#cd", re.search(r"\d{6}", mail()[-1]["subject"]).group(0)); pg.click("#f2 button"); pg.wait_for_selector(".shell"); time.sleep(1.2)
    pg.screenshot(path="test/a-overview.png")
    for h in ["users", "berries", "kits", "firmware", "releases", "email", "tickets", "audit", "admins"]:
        pg.goto("http://localhost:8888/admin/#/" + h); time.sleep(1); pg.screenshot(path=f"test/a-{h}.png")
    b.close()
print("errors:", errs[:10])
