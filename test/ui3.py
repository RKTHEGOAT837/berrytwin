import json, re, time, urllib.request, math, random
from playwright.sync_api import sync_playwright
B="http://localhost:8888/api"; mail=lambda: json.load(open("/tmp/bt-mail.json"))
def call(p, body=None, tok=None, h={}):
    req=urllib.request.Request(B+p, data=json.dumps(body).encode() if body is not None else None, headers={"content-type":"application/json", **({"authorization":"Bearer "+tok} if tok else {}), **h}, method="POST" if body is not None else "GET")
    return json.loads(urllib.request.urlopen(req).read())
code=lambda: re.search(r"\d{6}",mail()[-1]["subject"]).group(0)
call("/admin/auth/request",{"email":"owner@test.in"}); adm=call("/admin/auth/verify",{"email":"owner@test.in","code":code()})["session"]
kc=call("/admin/kits",{"count":1,"slots":2},adm)["codes"][0]
call("/auth/request",{"email":"v3@test.in"}); s=call("/auth/verify",{"email":"v3@test.in","code":code(),"profile":{"name":"Asha Desai"}})["session"]
call("/kit/activate",{"code":kc},s)
call("/devices/pair",{"device_id":"c1c2c3c4c5c6","token":"q"*40,"name":"Top crate","fw":"2.1.0"},s)
now=int(time.time()); st=now-4800
t=call("/trips",{"name":"Mahabaleshwar → Ahmedabad","from":"Mahabaleshwar","to":"APMC Ahmedabad","devices":["c1c2c3c4c5c6"],"labels":{"c1c2c3c4c5c6":"top crate"},"start":st*1000},s)["trip"]
dc=call(f"/trips/{t['id']}/driver",{},s)["code"]; D=call("/driver/join",{"code":dc,"name":"Sunil","phone":"9800000001"})["driver_token"]
call("/driver/gps",{"points":[[st+i*30,17.92+i*0.012,73.66-i*0.002+0.02*math.sin(i/9),40+10*math.sin(i/6),6] for i in range(160)]},D)
random.seed(1)
rows=[[st+i*30+7, (6.5 if i in (30,110) else 3.3 if i in (60,140) else round(abs(random.gauss(.3,.2)),2)), round(6+i*.01,2), 12, 88-i//20, 4 if i==70 else 8 if i==100 else 0] for i in range(160)]
call("/driver/upload/c1c2c3c4c5c6",{"rows":rows,"fw":"2.1.0","bat":81},D); call("/driver/ble",{"device_id":"c1c2c3c4c5c6","connected":True,"bat":81},D)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); pg=b.new_page(viewport={"width":1366,"height":1000})
    errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, body=b""))
    pg.goto("http://localhost:8888/app/"); pg.evaluate(f"localStorage.setItem('bt.session', JSON.stringify('{s}'))"); pg.reload(); time.sleep(1.5)
    pg.screenshot(path="test/v-walk.png")
    pg.evaluate("localStorage.setItem('bt.walked','true')"); pg.goto(f"http://localhost:8888/app/#/trip/{t['id']}"); pg.reload(); time.sleep(2.5)
    pg.screenshot(path="test/v-trip.png", full_page=True)
    pg.click("#dcode"); time.sleep(1.2); pg.screenshot(path="test/v-code.png")
    pg.goto("http://localhost:8888/app/#/help"); time.sleep(1); pg.screenshot(path="test/v-help.png")
    pg.goto("http://localhost:8888/driver/?code="+dc); time.sleep(.6); pg.screenshot(path="test/v-driverpage.png")
    print("errors", errs)
    b.close()
