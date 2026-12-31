import json,re,time,urllib.request
from playwright.sync_api import sync_playwright
B="http://localhost:8888/api"; mail=lambda: json.load(open("/tmp/bt-mail.json"))
code=lambda: re.search(r"\d{6}",mail()[-1]["subject"]).group(0)
def call(p, body=None, tok=None):
    req=urllib.request.Request(B+p, data=json.dumps(body).encode() if body is not None else None, headers={"content-type":"application/json","x-bt-client":"desktop/test", **({"authorization":"Bearer "+tok} if tok else {})}, method="POST" if body is not None else "GET")
    return json.loads(urllib.request.urlopen(req).read())
call("/auth/request",{"email":"own@test.in"}); s=call("/auth/verify",{"email":"own@test.in","code":code()})["session"]
t=call("/trips",{"name":"Pune run","from":"Farm","to":"Pune"},s)["trip"]; dc=call(f"/trips/{t['id']}/driver",{},s)["code"]
IPH="Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    pc=b.new_page(viewport={"width":1200,"height":700}); pc.goto("http://localhost:8888/iphone/"); time.sleep(1); print("desktop /iphone/:", "for iPhone" in pc.inner_text("body"))
    pc.goto("http://localhost:8888/iphone/driver/"); time.sleep(.5); print("desktop driver:", "for iPhone" in pc.inner_text("body"))
    ctx=b.new_context(user_agent=IPH, viewport={"width":390,"height":844}, device_scale_factor=2, is_mobile=True, has_touch=True, geolocation={"latitude":18.5,"longitude":73.8}, permissions=["geolocation"])
    pg=ctx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8888/iphone/"); time.sleep(1); pg.screenshot(path="test/i-install.png"); print("install screen:", "Home Screen" in pg.inner_text("body"))
    pg.click("#cont"); time.sleep(.8); pg.fill("#em","iph@test.in"); pg.click("#f1 button"); pg.wait_for_selector("#step2:not(.hide)", timeout=8000)
    pg.fill("#code", code()); pg.click("#f2 button"); pg.wait_for_selector(".shell", timeout=8000); time.sleep(1.5); pg.screenshot(path="test/i-home.png"); print("iphone signed in OK")
    d=ctx.new_page(); d.goto("http://localhost:8888/iphone/driver/?code="+dc); time.sleep(.8); d.click("#skip"); time.sleep(.5)
    d.fill("#nm","Sunil"); d.click("#go"); time.sleep(2.5); d.screenshot(path="test/i-driver.png", full_page=True); print("driver status:", "Recording route" in d.inner_text("body") or "Waiting for GPS" in d.inner_text("body"))
    print("errors", errs); b.close()
