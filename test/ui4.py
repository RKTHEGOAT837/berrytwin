import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); pg=b.new_page(viewport={"width":1366,"height":1000})
    errs=[]; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
    pg.route("**/tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, body=b""))
    pg.goto("http://localhost:8888/app/"); time.sleep(1.5); pg.screenshot(path="test/d-walk.png")
    pg.evaluate("localStorage.setItem('bt.walked','true')"); pg.reload(); time.sleep(1.5); pg.screenshot(path="test/d-home.png")
    pg.goto("http://localhost:8888/app/#/trip/simlive"); time.sleep(2.5); pg.screenshot(path="test/d-trip.png", full_page=True)
    pg.click("#dcode"); time.sleep(.6); pg.screenshot(path="test/d-simonly.png")
    for h in ["#/berries","#/berry/a1b2c3d4e5f6","#/trips","#/alerts","#/account","#/help","#/trip/simpast2"]:
        pg.goto("http://localhost:8888/app/"+h); time.sleep(1.3); pg.screenshot(path="test/d-"+h.strip("#/").replace("/","-")+".png")
    pg.goto("http://localhost:8888/application/"); time.sleep(1); pg.screenshot(path="test/d-gate.png")
    print("errors:", [e for e in errs if "tile" not in e][:8])
    b.close()
