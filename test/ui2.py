import json, re, time, urllib.request
from playwright.sync_api import sync_playwright
B="http://localhost:8888/api"
mail=lambda: json.load(open("/tmp/bt-mail.json"))
def call(p, body=None, tok=None, h={}):
    req=urllib.request.Request(B+p, data=json.dumps(body).encode() if body is not None else None, headers={"content-type":"application/json", **({"authorization":"Bearer "+tok} if tok else {}), **h}, method="POST" if body is not None else "GET")
    return json.loads(urllib.request.urlopen(req).read())
call("/admin/auth/request",{"email":"owner@test.in"}); adm=call("/admin/auth/verify",{"email":"owner@test.in","code":re.search(r"\d{6}",mail()[-1]["subject"]).group(0)})["session"]
kc=call("/admin/kits",{"count":1,"slots":2},adm)["codes"][0]
call("/auth/request",{"email":"demo@test.in"}); s=call("/auth/verify",{"email":"demo@test.in","code":re.search(r"\d{6}",mail()[-1]["subject"]).group(0),"profile":{"name":"Demo Farmer"}})["session"]
call("/kit/activate",{"code":kc},s)
call("/devices/pair",{"device_id":"a1b2c3d4e5f6","token":"x"*40,"name":"Top crate","fw":"1.9.0"},s)
call("/devices/pair",{"device_id":"0a0b0c0d0e0f","token":"y"*40,"name":"Foam liner","fw":"2.0.0"},s)
import math
now=int(time.time()); start=now-5400
t=call("/trips",{"name":"Mahabaleshwar → Ahmedabad","from":"Mahabaleshwar","to":"APMC Ahmedabad","crop":"Strawberry","vehicle":"MH11 AB 2231 pickup","driver":"Sunil","devices":["a1b2c3d4e5f6","0a0b0c0d0e0f"],"labels":{"a1b2c3d4e5f6":"top crate","0a0b0c0d0e0f":"foam liner"},"start":start*1000,"notes":"A/B: plain crate vs foam liner"},s)["trip"]
pts=[[start+i*30, 17.92+i*0.0185, 73.66-i*0.0026+0.02*math.sin(i/9), 35+12*math.sin(i/7), 6] for i in range(180)]
call(f"/trips/{t['id']}/gps",{"points":pts},s)
import random; random.seed(3)
rowsA=[[start+i*30, round(abs(random.gauss(0.4,0.3))+(6.9 if i in(40,120) else 3.4 if i in(70,95,150) else 0),2), round(5.5+i*0.02+random.random()*0.3,2), 72 if i==100 else 12+int(random.random()*6), 95-i//20, 0] for i in range(180)]
rowsB=[[r[0], round(r[1]*0.45,2), round(r[2]-0.8,2), 8+int(random.random()*5), 93-r[0]%7, 0] for r in rowsA]
call("/ingest",{"fw":"1.9.0","bat":86,"rows":rowsA},"x"*40,{"x-device-id":"a1b2c3d4e5f6"})
call("/ingest",{"fw":"2.0.0","bat":91,"rows":rowsB},"y"*40,{"x-device-id":"0a0b0c0d0e0f"})
call(f"/trips/{t['id']}/end",{},s)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    pg=b.new_page(viewport={"width":1366,"height":1000})
    pg.route("**/tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, body=b""))
    pg.goto("http://localhost:8888/app/"); pg.evaluate(f"localStorage.setItem('bt.session', JSON.stringify('{s}'))")
    pg.goto(f"http://localhost:8888/app/#/trip/{t['id']}"); pg.reload(); time.sleep(2.5); pg.screenshot(path="test/s-trip.png", full_page=True)
    pg.goto("http://localhost:8888/app/#/berry/a1b2c3d4e5f6"); time.sleep(2); pg.screenshot(path="test/s-berry.png")
    pg.click("text=Bluetooth tools"); time.sleep(.5); pg.screenshot(path="test/s-berry-bt.png")
    pg.goto("http://localhost:8888/app/#/"); time.sleep(2); pg.screenshot(path="test/s-dash2.png")
    b.close()
print("ok")
