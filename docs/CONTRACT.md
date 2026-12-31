# BerryTwin v2.1 — shared contract for all apps

Live site + API: https://berrytwin.netlify.app (API under /api). Backend source: netlify/functions-src/api.mjs.
Brand: berry #c8102e, dark #8f0b21, leaf #2f8f46, ink #24161a, bg #fffafa, font Inter/Segoe UI. Logo: site/assets/logo.svg, logo-1024.png.

## Timing (everyone)
- Berries sync over the driver's hotspot every **8 minutes** (upload_interval_s default 480).
- Driver phone sends GPS every **60 s** (buffered offline, sent when signal returns).
- Owner apps / web refresh live views every **8 minutes** (plus a manual Refresh button). Show "Updated hh:mm · next in N min".

## Accounts
- **Owner** (farmer/company): email + 6-digit code. `POST /api/auth/request {email}` → `POST /api/auth/verify {email, code, client, profile?}` → `{session, account}`. Then `Authorization: Bearer <session>`.
- **Driver**: no email. The owner creates a **trip** and gets a 6-character **driver code** (e.g. `K7P2QX`). Driver app: `POST /api/driver/join {code, name?, phone?}` → `{driver_token, trip}`. Then `Authorization: Bearer <driver_token>` (token starts with `drv_`). Valid until the trip ends.

## Driver API (driver_token)
- `GET  /api/driver/trip` → `{trip:{id,name,from,to,crop,vehicle,start,end,status}, devices:[{id,name,label,online,last_seen,battery,fw,link:"ok"|"lost"|"unknown",last_upload,lost_since}], server_time}`
- `POST /api/driver/gps {points:[[unix_s, lat, lon, speed_kmh|null, accuracy_m], ...]}` → `{ok, points}`
- `POST /api/driver/upload/<deviceId> {rows, fw, bat}` → logs pulled over Bluetooth when there was no hotspot. Same row format as below.
- `POST /api/driver/ble {device_id, connected:true|false, rssi?, bat?}` → optional heartbeat so the owner sees "driver's phone is next to the berry".
- `POST /api/driver/leave` → driver ends their session (owner still ends the trip).

## Owner API additions (session)
- `POST /api/trips/<id>/driver` → `{code, expires}` (creates/replaces the driver code; shown big + as text to WhatsApp/SMS).
- `GET  /api/trips/<id>/live` → `{trip, position:[t,lat,lon,speed,acc]|null, driver:{name,phone,last_gps,joined}|null, devices:[...same as driver devices...], link_events:[...], updated, next_update_s}`
- `GET  /api/trips/<id>` report now also has `link_events:[{t, device, name, kind:"lost"|"back", lat, lon, minutes?}]` and per-berry `summary[].offline_minutes`, `summary[].lost_count`.

## Readings
Row = `[unix_s, peak_g, temp_c|null, squeeze_pct|null, battery_pct|null, flags]`.
flags: 1 = knock event, 2 = first after power-on, **4 = hotspot lost** (the berry tried the hotspot and could not reach it), **8 = hotspot back** (first successful sync after being lost; the row's time is when it reconnected).
The server also marks a berry `link:"lost"` when nothing arrived for more than 2 × upload interval (16 min) during a live trip.

## Bluetooth (berry firmware)
Service 6e7b0001-b7f1-4c1e-9a8d-be221e57a1f0; INFO …0002 (read/notify JSON), CMD …0003 (write JSON), RESP …0004 (notify JSON), OTA_CTRL …0005, OTA_DATA …0006 (all `6e7b000X-b7f1-4c1e-9a8d-be221e57a1f0`).
INFO **characteristic read** (long read) = full JSON: `{id, fw, hw, bat, rows, unsent, seq, time_ok, t, wifi (count saved), paired, pair_mode, cfg_ver, mpu, temp, sq, fw_latest, link:"ok"|"lost"|"never", last_sync (unix s), config:{...}}`
**Packet size:** RESP/INFO notifications must fit one BLE packet (≤ 244 bytes). So: the `info` command replies on RESP with a SHORT JSON `{cmd:"info", id, fw, bat, rows, unsent, time_ok, t, wifi, paired, pair_mode, link, last_sync, temp, sq, mpu}`; INFO notifications carry the same short JSON; read the INFO characteristic for the full JSON including `config`. `dump` sends 5 rows per `{"cmd":"rows"}` message.
Commands (write to CMD as JSON, reply on RESP with same "cmd"): info, time{t}, pairinfo{new?} (only in pair mode: BOOT held 2 s), wifi{ssid,pass,slot}, wifitest, config{config,cfg_ver}, calsq{what:"zero"|"full"}, dump{from?} (streams `{"cmd":"rows","rows":[...]}` then `{"cmd":"dump","done":true,"count","upto"}`), ack{upto}, upload, identify, clear{confirm:"ERASE"}, forget, reboot.
OTA: OTA_CTRL `{"cmd":"begin","size","sha256"}` → notify `{"ok":true,"state":"ready","mtu"}`; stream bytes to OTA_DATA (write-without-response), berry notifies `{"ok":true,"got":N}` every 4 KB; stay ≤ 8 KB ahead; `{"cmd":"end"}` → `{"ok":true,"state":"done","reboot":true}`; berry checks SHA-256 itself. Reference implementation: site/app/ble.js.
Serial (USB, 115200): boot line `BerryTwin <fw> id <id> boot <n> mpu <0|1> paired <0|1>`, then `upload: <result>` lines.

## Media
- Setup video: `site/media/berry-setup.mp4` (+ `site/media/berry-setup.jpg` poster). Live URL https://berrytwin.netlify.app/media/berry-setup.mp4. Every app embeds/links it.
- Walkthrough: every app shows a 4–6 step first-run walkthrough (skippable, can be reopened from Help/Settings).

## Owner ↔ driver messages (v2.2)
Languages: `en`, `hi`, `gu`, `mr`. Each message is translated once per language on the server (free MyMemory service); if translation is unavailable, `translated` is false and `shown` is the original.
Message object: `{ id, t (ms), from: "owner"|"driver", text (original), lang, shown (text in the reader's language), translated, quick, read_owner, read_driver }`.

Driver (Authorization: Bearer drv_…):
- `GET /api/driver/trip?lang=hi` → also returns `unread` (owner messages not yet read), `owner: {name, org}`, `phone`. Passing `lang` saves the driver's language on the trip.
- `GET /api/driver/messages?lang=hi&since=<ms>` → `{messages, lang, ended}`; marks owner messages read. Without `since`, the last 100.
- `POST /api/driver/messages {text, lang, quick?}` → `{message}`. `quick` is an id for a canned reply (ok, reached, traffic, delay, stopped, problem, call_me).
- `POST /api/driver/profile {name?, phone?, lang?}` → updates what the owner sees.
- `POST /api/driver/join {code, name, phone, lang}` — phone is now required by the apps.

Owner (session):
- `GET /api/trips/:id/messages?lang=en&since=<ms>` → `{messages, lang, driver: {name, phone, lang, active, joined}}`; marks driver messages read.
- `POST /api/trips/:id/messages {text}` → `{message, driver_lang}`.
- `GET /api/trips/:id/live` → also `unread_messages`, `driver.phone`, `driver.lang`.

## Languages (v2.3) — every app
Code · name shown in the picker · speech (TTS) locale · script
- en · English · en-IN · Latin
- hi · हिन्दी · hi-IN · Devanagari
- bn · বাংলা · bn-IN · Bengali
- mr · मराठी · mr-IN · Devanagari
- te · తెలుగు · te-IN · Telugu
- ta · தமிழ் · ta-IN · Tamil
- gu · ગુજરાતી · gu-IN · Gujarati
- ur · اردو · ur-IN · Arabic (right-to-left: set `dir="rtl"` on text, layout may stay left-to-right)
- kn · ಕನ್ನಡ · kn-IN · Kannada
- or · ଓଡ଼ିଆ · or-IN · Odia
- ml · മലയാളം · ml-IN · Malayalam
- pa · ਪੰਜਾਬੀ · pa-IN · Gurmukhi
- as · অসমীয়া · as-IN · Bengali-Assamese
Order in pickers: as above. Default: the phone's/browser's language if it is one of these, else English.
The server accepts all 13 codes for messages (`lang`), translates between any two, and detects the language of a message from its script when no `lang` is given.
Translations in the apps are written by hand (machine help is fine), kept short and in everyday words a farmer or truck driver uses; keep the words "BerryTwin", "Wi-Fi", "Bluetooth", "GPS", "APK" as they are.
