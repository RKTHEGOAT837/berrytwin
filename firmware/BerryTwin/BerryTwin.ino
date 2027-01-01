/*  BerryTwin logger firmware — ESP32-C3 SuperMini
    ------------------------------------------------
    What it does
      * Reads the high-G accelerometer (ADXL375, ±200 g) at 800 Hz in its own task and keeps
        the peak knock (g) of each log interval. Falls back to an MPU6050 (±16 g) if fitted.
      * Reads the DS18B20 (temperature) and the FSR-402 in the lid (squeeze %).
      * Appends one 16-byte record per interval to LittleFS (/log.bin), plus an extra
        record the moment a knock passes the warning limit.
      * Every upload interval it joins the driver's phone hotspot, sets the clock (NTP),
        sends the unsent records to https://<API_HOST>/api/ingest and takes back its
        settings ("parameters") and whether newer firmware exists. Wi-Fi is off otherwise.
      * Bluetooth LE (NimBLE) is how the app pairs it, gives it hotspot details, changes
        settings, sets the clock, downloads the log when there is no hotspot, and
        installs new firmware (BLE OTA, SHA-256 checked before the switch).

    Pins (SuperMini)
      Accel    SDA GPIO6, SCL GPIO7 — ADXL375 (I2C 0x53, ±200 g) or GY-291 ADXL345 (0x53, ±16 g, auto-detected); MPU6050 (0x68) still supported
      DS18B20  data GPIO4 (4.7 kΩ pull-up to 3V3)
      Pressure GPIO3 (ADC1, 11/12 dB) — 10 kΩ to 3V3, 10 kΩ to GND, force sensor + 100 nF
               from GPIO3 to GND (final lid design): a press LOWERS the voltage.
      Battery  GPIO1 (ADC1) — 100 kΩ / 100 kΩ divider from the switched battery (+) with 100 nF
               to GND. Reported as battery %.
      Power    v3: TP4056 USB-C charger (with protection) -> slide switch -> SuperMini 5V pin
               (its on-board 3.3 V regulator feeds everything). Below ~3.35 V the berry saves
               its log and sleeps until it is switched off and on again.
      LED      GPIO8 (on-board, active low)
      BOOT     GPIO9 — hold 2 s: pairing mode for 120 s (and Wi-Fi upload now)

    Build: Arduino-ESP32 3.1.x, board "ESP32C3 Dev Module", USB CDC On Boot: Enabled,
           Partition scheme "Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)".
           Libraries: NimBLE-Arduino 2.x, OneWire, DallasTemperature.
*/

#include <Arduino.h>
#include <Wire.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <NetworkClientSecure.h>
#include <Preferences.h>
#include <LittleFS.h>
#include <Update.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <NimBLEDevice.h>
#include <ArduinoJson.h>
#include "mbedtls/sha256.h"
#include "esp_mac.h"
#include "esp_sleep.h"
#include "roots.h"

#define FW_VERSION  "2.3.1"
#define HW_MODEL    "bt-c3"
#define API_HOST    "berrytwin.netlify.app"

#define PIN_SDA   6
#define PIN_SCL   7
#define PIN_TEMP  4
#define PIN_FSR   3
#define PIN_BAT   1
#define BAT_SENSE 1   // v3 hardware: 100k/100k divider on GPIO1
#define PIN_LED   8
#define PIN_BOOT  9

// BLE service and characteristics (also in the apps: web/app/ble.js, mobile/src/ble.ts)
#define SVC_UUID   "6e7b0001-b7f1-4c1e-9a8d-be221e57a1f0"
#define INFO_UUID  "6e7b0002-b7f1-4c1e-9a8d-be221e57a1f0"   // read/notify: JSON status
#define CMD_UUID   "6e7b0003-b7f1-4c1e-9a8d-be221e57a1f0"   // write: JSON command
#define RESP_UUID  "6e7b0004-b7f1-4c1e-9a8d-be221e57a1f0"   // notify: JSON replies, log lines
#define OTAC_UUID  "6e7b0005-b7f1-4c1e-9a8d-be221e57a1f0"   // write/notify: OTA control
#define OTAD_UUID  "6e7b0006-b7f1-4c1e-9a8d-be221e57a1f0"   // write-no-response: OTA data

/* ---------- settings (kept in NVS, updated from the cloud or over BLE) ---------- */
struct Config {
  uint32_t log_interval_s = 60, upload_interval_s = 480;   // sync every 8 minutes
  float shock_warn_g = 3, shock_bad_g = 6, temp_lo_c = 0, temp_hi_c = 10;
  uint8_t squeeze_warn = 40, squeeze_bad = 70;
  bool led = true;
  uint32_t cfg_ver = 0;
  uint16_t sq_zero = 2150, sq_full = 400;  // pressure calibration (raw ADC): unloaded / firm press
} cfg;

Preferences prefs;
OneWire oneWire(PIN_TEMP);
DallasTemperature ds(&oneWire);

/* 16-byte log record */
struct __attribute__((packed)) Rec {
  uint32_t t;        // unix seconds; if (flags & F_UNSYNC) it is seconds since boot
  uint16_t g100;     // peak knock ×100
  int16_t  temp100;  // °C ×100, INT16_MIN = no sensor
  uint8_t  sq;       // squeeze %
  uint8_t  bat;      // battery %
  uint8_t  flags;
  uint8_t  boot;     // low byte of boot counter (to fix unsynced times)
  uint32_t seq;      // record number
};
#define F_EVENT  0x01   // written at the moment of a knock
#define F_BOOT   0x02   // first record after power-on
#define F_NOLINK 0x04   // tried the hotspot and could not reach the server
#define F_LINKUP 0x08   // first successful sync after the link was lost
#define F_UNSYNC 0x80
#define LOG_PATH "/log.bin"
#define LOG_MAX  (150 * 1024)

char devId[13];
String sendClaim(); String wifiOta();
String devToken;
uint32_t bootCount = 0, seqNext = 0, sentSeq = 0;
bool mpuOk = false, timeOk = false;
int64_t epochOffset = 0;              // epoch = millis()/1000 + epochOffset once synced
float peakG = 0;
uint32_t lastLog = 0, lastUpload = 0, lastSample = 0, pairUntil = 0;
bool firstRec = true, uploadNow = false;
String fwLatest = "";
bool linkLost = false, everSynced = false; uint32_t lastSyncEpoch = 0;
/* Wi-Fi setup mode (no Bluetooth needed, e.g. iPhone): BOOT 2 s opens the berry's own
   network "BerryTwin-XXXX" (password berrytwin) for 10 minutes with a setup page at
   192.168.4.1. The page shows a 6-digit pairing code and takes the hotspot details;
   the berry then registers the code with the cloud and the owner types it in the app. */
WebServer web(80);
DNSServer dns;
bool setupOn = false; uint32_t setupUntil = 0;
char claimCode[7] = "";
bool claimPending = false; String claimResult = "";
struct { bool on = false; String version, url, sha; uint32_t size = 0; } ota;   // firmware update over Wi-Fi

/* ---------- BLE state ---------- */
NimBLECharacteristic *chInfo, *chResp, *chOtaC;
volatile bool bleConnected = false;
String pendingCmd;                    // handled in loop(), not in the BLE task
volatile bool otaActive = false;
uint32_t otaSize = 0, otaGot = 0, otaLastAck = 0;
String otaSha;
mbedtls_sha256_context otaCtx;
bool otaFailed = false; String otaErr;

/* ================= helpers ================= */
void led(bool on) { if (cfg.led || otaActive) digitalWrite(PIN_LED, on ? LOW : HIGH); else digitalWrite(PIN_LED, HIGH); }
void blink(int n, int ms = 80) { for (int i = 0; i < n; i++) { led(true); delay(ms); led(false); delay(ms); } }

uint32_t nowEpoch() { return timeOk ? (uint32_t)(millis() / 1000 + epochOffset) : 0; }

void setClock(uint32_t epoch) {
  if (epoch < 1700000000UL) return;
  epochOffset = (int64_t)epoch - (int64_t)(millis() / 1000);
  timeOk = true;
}

uint8_t batteryPct() {
  if (!BAT_SENSE) return 255;                      // unknown: shown as "–" in the apps
  uint32_t mv = 0; for (int i = 0; i < 8; i++) mv += analogReadMilliVolts(PIN_BAT); mv /= 8;
  float v = mv * 2 / 1000.0f;                      // 1:1 divider
  if (v < 0.5f) return 255;                        // not wired
  // Resting LiPo voltage -> charge (typical single-cell curve, light load)
  static const float V[] = {3.30f, 3.50f, 3.61f, 3.69f, 3.73f, 3.77f, 3.80f, 3.84f, 3.89f, 3.95f, 4.03f, 4.15f};
  static const float P[] = {0,     5,     10,    20,    30,    40,    50,    60,    70,    80,    90,    100};
  if (v <= V[0]) return 0;
  for (int i = 1; i < 12; i++) if (v < V[i]) return (uint8_t)lroundf(P[i-1] + (P[i] - P[i-1]) * (v - V[i-1]) / (V[i] - V[i-1]));
  return 100;
}
uint32_t fsrRaw() { uint32_t raw = 0; for (int i = 0; i < 8; i++) raw += analogRead(PIN_FSR); return raw / 8; }
uint8_t squeezePct() {
  // Works for either wiring direction: the calibration says which way a press moves the reading.
  int raw = fsrRaw(), z = cfg.sq_zero, f = cfg.sq_full;
  if (z == f) return 0;
  long p = (long)(raw - z) * 100L / (f - z);
  return (uint8_t)constrain((int)p, 0, 100);
}
int16_t tempC100() {
  ds.requestTemperatures();
  float c = ds.getTempCByIndex(0);
  if (c == DEVICE_DISCONNECTED_C || c < -40 || c > 85) return INT16_MIN;
  return (int16_t)lroundf(c * 100);
}

/* ---------- accelerometer: ADXL375 (±200 g, 800 Hz, FIFO) or MPU6050 fallback ---------- */
enum { ACC_NONE, ACC_ADXL375, ACC_ADXL345, ACC_MPU6050 } accType = ACC_NONE;
float accScale = 0.049f;   // g per LSB: ADXL375 49 mg, ADXL345 full-resolution 3.9 mg
void i2cWrite(uint8_t a, uint8_t r, uint8_t v) { Wire.beginTransmission(a); Wire.write(r); Wire.write(v); Wire.endTransmission(); }
int i2cRead(uint8_t a, uint8_t r) { Wire.beginTransmission(a); Wire.write(r); if (Wire.endTransmission(false) != 0) return -1; if (Wire.requestFrom(a, (uint8_t)1) != 1) return -1; return Wire.read(); }
bool mpuInit() {   // name kept: returns true when any supported accelerometer answers
  Wire.begin(PIN_SDA, PIN_SCL, 400000);
  if (i2cRead(0x53, 0x00) == 0xE5) {            // ADXL375 DEVID
    i2cWrite(0x53, 0x2D, 0x00);                 // standby while configuring
    i2cWrite(0x53, 0x31, 0x0B);                 // DATA_FORMAT (required bits for ADXL375)
    i2cWrite(0x53, 0x2C, 0x0D);                 // BW_RATE 800 Hz output (400 Hz bandwidth)
    i2cWrite(0x53, 0x38, 0x9F);                 // FIFO stream mode, 31-sample watermark
    i2cWrite(0x53, 0x2D, 0x08);                 // measure
    // ADXL375 and ADXL345 (GY-291) share the ID 0xE5. Tell them apart by gravity at rest:
    // about 20 counts per g on the ADXL375, about 256 on the ADXL345 in full-resolution mode.
    delay(60); long sum = 0; int got = 0;
    for (int i = 0; i < 8; i++) {
      Wire.beginTransmission(0x53); Wire.write(0x32); if (Wire.endTransmission(false) != 0) break;
      if (Wire.requestFrom((uint8_t)0x53, (uint8_t)6) != 6) break;
      int16_t x = Wire.read() | (Wire.read() << 8), y = Wire.read() | (Wire.read() << 8), z = Wire.read() | (Wire.read() << 8);
      sum += (long)sqrtf((float)x * x + (float)y * y + (float)z * z); got++; delay(3);
    }
    if (got && sum / got > 100) { accType = ACC_ADXL345; accScale = 0.0039f; }
    else { accType = ACC_ADXL375; accScale = 0.049f; }
    return true;
  }
  Wire.beginTransmission(0x68); if (Wire.endTransmission() != 0) return false;
  i2cWrite(0x68, 0x6B, 0x00);  // wake
  i2cWrite(0x68, 0x1C, 0x18);  // ±16 g
  i2cWrite(0x68, 0x1A, 0x00);  // DLPF off (260 Hz) so short knocks are not smoothed away
  i2cWrite(0x68, 0x19, 0x00);  // 1 kHz sample rate
  accType = ACC_MPU6050; return true;
}
const char* accName() { return accType == ACC_ADXL375 ? "ADXL375" : accType == ACC_ADXL345 ? "ADXL345" : accType == ACC_MPU6050 ? "MPU6050" : "none"; }
bool accIsAdxl() { return accType == ACC_ADXL375 || accType == ACC_ADXL345; }
/* Peak knock since the last take, filled by the sampling task. */
portMUX_TYPE accMux = portMUX_INITIALIZER_UNLOCKED;
volatile float accPeak = 0, accEventG = 0; volatile bool accEvent = false;
static inline float knockOf(float x, float y, float z) { return fabsf(sqrtf(x * x + y * y + z * z) - 1.0f); }
void accNote(float g) {
  portENTER_CRITICAL(&accMux);
  if (g > accPeak) accPeak = g;
  if (g >= cfg.shock_warn_g && g > accEventG) { accEventG = g; accEvent = true; }
  portEXIT_CRITICAL(&accMux);
}
void accTask(void*) {
  for (;;) {
    if (!otaActive) {
      if (accIsAdxl()) {
        int n = i2cRead(0x53, 0x39); if (n > 0) n &= 0x3F; else n = 0;
        float best = 0;
        for (int i = 0; i < n; i++) {
          Wire.beginTransmission(0x53); Wire.write(0x32); if (Wire.endTransmission(false) != 0) break;
          if (Wire.requestFrom((uint8_t)0x53, (uint8_t)6) != 6) break;
          int16_t x = Wire.read() | (Wire.read() << 8), y = Wire.read() | (Wire.read() << 8), z = Wire.read() | (Wire.read() << 8);
          float g = knockOf(x * accScale, y * accScale, z * accScale);
          if (g > best) best = g;
        }
        accNote(best);
      } else if (accType == ACC_MPU6050) {
        float best = 0;
        for (int i = 0; i < 20; i++) {   // ~1 kHz polling for 20 ms
          Wire.beginTransmission(0x68); Wire.write(0x3B); if (Wire.endTransmission(false) != 0) break;
          if (Wire.requestFrom((uint8_t)0x68, (uint8_t)6) != 6) break;
          int16_t ax = (Wire.read() << 8) | Wire.read(), ay = (Wire.read() << 8) | Wire.read(), az = (Wire.read() << 8) | Wire.read();
          float g = knockOf(ax / 2048.0f, ay / 2048.0f, az / 2048.0f); if (g > best) best = g;
          delayMicroseconds(800);
        }
        accNote(best);
      }
    }
    vTaskDelay(pdMS_TO_TICKS(accIsAdxl() ? 20 : 2));   // FIFO holds 32 samples = 40 ms
  }
}
float takePeak() { portENTER_CRITICAL(&accMux); float p = accPeak; accPeak = 0; portEXIT_CRITICAL(&accMux); return p; }
bool takeEvent(float& g) { portENTER_CRITICAL(&accMux); bool e = accEvent; g = accEventG; accEvent = false; accEventG = 0; portEXIT_CRITICAL(&accMux); return e; }

/* ---------- settings ---------- */
void loadConfig() {
  prefs.begin("bt", true);
  cfg.log_interval_s = prefs.getUInt("li", 60); cfg.upload_interval_s = prefs.getUInt("ui", 480);
  cfg.shock_warn_g = prefs.getFloat("sw", 3); cfg.shock_bad_g = prefs.getFloat("sb", 6);
  cfg.temp_lo_c = prefs.getFloat("tl", 0); cfg.temp_hi_c = prefs.getFloat("th", 10);
  cfg.squeeze_warn = prefs.getUChar("qw", 40); cfg.squeeze_bad = prefs.getUChar("qb", 70);
  cfg.led = prefs.getBool("led", true); cfg.cfg_ver = prefs.getUInt("cv", 0);
  cfg.sq_zero = prefs.getUShort("qz", 2150); cfg.sq_full = prefs.getUShort("qf", 400);
  if (cfg.sq_zero == 80 && cfg.sq_full == 3200) { cfg.sq_zero = 2150; cfg.sq_full = 400; }   // old-wiring defaults → final lid wiring
  sentSeq = prefs.getUInt("sent", 0);
  devToken = prefs.getString("tok", "");
  prefs.end();
}
void saveConfig() {
  prefs.begin("bt", false);
  prefs.putUInt("li", cfg.log_interval_s); prefs.putUInt("ui", cfg.upload_interval_s);
  prefs.putFloat("sw", cfg.shock_warn_g); prefs.putFloat("sb", cfg.shock_bad_g);
  prefs.putFloat("tl", cfg.temp_lo_c); prefs.putFloat("th", cfg.temp_hi_c);
  prefs.putUChar("qw", cfg.squeeze_warn); prefs.putUChar("qb", cfg.squeeze_bad);
  prefs.putBool("led", cfg.led); prefs.putUInt("cv", cfg.cfg_ver);
  prefs.putUShort("qz", cfg.sq_zero); prefs.putUShort("qf", cfg.sq_full);
  prefs.end();
}
void applyConfigJson(JsonVariantConst c) {
  if (c["log_interval_s"].is<float>()) cfg.log_interval_s = constrain((int)c["log_interval_s"], 5, 3600);
  if (c["upload_interval_s"].is<float>()) cfg.upload_interval_s = constrain((int)c["upload_interval_s"], 60, 86400);
  if (c["shock_warn_g"].is<float>()) cfg.shock_warn_g = c["shock_warn_g"];
  if (c["shock_bad_g"].is<float>()) cfg.shock_bad_g = c["shock_bad_g"];
  if (c["temp_lo_c"].is<float>()) cfg.temp_lo_c = c["temp_lo_c"];
  if (c["temp_hi_c"].is<float>()) cfg.temp_hi_c = c["temp_hi_c"];
  if (c["squeeze_warn"].is<float>()) cfg.squeeze_warn = constrain((int)c["squeeze_warn"], 1, 100);
  if (c["squeeze_bad"].is<float>()) cfg.squeeze_bad = constrain((int)c["squeeze_bad"], 1, 100);
  if (c["led"].is<bool>()) cfg.led = c["led"];
  saveConfig();
}
void saveSent(uint32_t s) { sentSeq = s; prefs.begin("bt", false); prefs.putUInt("sent", s); prefs.end(); }

/* Up to 3 hotspots; slot 0 is tried first. */
int wifiCount() { prefs.begin("wifi", true); int n = 0; for (int i = 0; i < 3; i++) if (prefs.getString(("s" + String(i)).c_str(), "").length()) n++; prefs.end(); return n; }

/* ---------- the log ---------- */
uint32_t logRecords() { File f = LittleFS.open(LOG_PATH, "r"); if (!f) return 0; uint32_t n = f.size() / sizeof(Rec); f.close(); return n; }

void compactLog() {
  // Keep only records not yet uploaded (or the newest half if nothing was uploaded).
  File f = LittleFS.open(LOG_PATH, "r"); if (!f) return;
  uint32_t n = f.size() / sizeof(Rec);
  File g = LittleFS.open("/log.tmp", "w");
  Rec r; uint32_t kept = 0;
  for (uint32_t i = 0; i < n; i++) {
    f.read((uint8_t*)&r, sizeof r);
    bool keep = (r.seq > sentSeq) || (i >= n / 2 && sentSeq == 0);
    if (r.seq > sentSeq && i < n / 4 && kept > n / 2) keep = false;
    if (keep) { g.write((uint8_t*)&r, sizeof r); kept++; }
  }
  f.close(); g.close();
  LittleFS.remove(LOG_PATH); LittleFS.rename("/log.tmp", LOG_PATH);
}

void writeRec(uint8_t extraFlags, float g) {
  Rec r;
  r.seq = seqNext++;
  r.flags = extraFlags | (firstRec ? F_BOOT : 0) | (timeOk ? 0 : F_UNSYNC);
  r.t = timeOk ? nowEpoch() : millis() / 1000;
  r.g100 = (uint16_t)constrain((int)lroundf(g * 100), 0, 65535);
  r.temp100 = tempC100(); r.sq = squeezePct(); r.bat = batteryPct(); r.boot = bootCount & 0xFF;
  firstRec = false;
  File f = LittleFS.open(LOG_PATH, "a");
  if (f) { if (f.size() > LOG_MAX) { f.close(); compactLog(); f = LittleFS.open(LOG_PATH, "a"); } f.write((uint8_t*)&r, sizeof r); f.close(); }
  prefs.begin("bt", false); prefs.putUInt("seq", seqNext); prefs.end();
}

/* A record's real time: either stored, or (same boot, clock set since) worked out now. */
bool recEpoch(const Rec& r, uint32_t& out) {
  if (!(r.flags & F_UNSYNC)) { out = r.t; return true; }
  if (timeOk && r.boot == (bootCount & 0xFF)) { out = (uint32_t)(r.t + epochOffset); return true; }
  return false;   // from an earlier power-on with no clock: the server cannot place it
}

/* Walk unsent records, calling fn for each with its JSON row. */
template <typename F> uint32_t forUnsent(uint32_t fromSeq, uint32_t maxRows, F fn) {
  File f = LittleFS.open(LOG_PATH, "r"); if (!f) return fromSeq;
  Rec r; uint32_t n = 0, last = fromSeq;
  while (f.read((uint8_t*)&r, sizeof r) == sizeof r) {
    if (r.seq < fromSeq) continue;
    last = r.seq + 1;
    uint32_t t;
    if (recEpoch(r, t)) { fn(r, t); if (++n >= maxRows) break; }
  }
  f.close();
  return last;
}

/* ---------- Wi-Fi upload over the phone's hotspot ---------- */
bool wifiConnect(uint32_t timeoutMs) {
  WiFi.mode(setupOn ? WIFI_AP_STA : WIFI_STA);
  prefs.begin("wifi", true);
  for (int i = 0; i < 3; i++) {
    String s = prefs.getString(("s" + String(i)).c_str(), ""), p = prefs.getString(("p" + String(i)).c_str(), "");
    if (!s.length()) continue;
    WiFi.begin(s.c_str(), p.c_str());
    uint32_t t0 = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - t0 < timeoutMs) delay(100);
    if (WiFi.status() == WL_CONNECTED) { prefs.end(); return true; }
    WiFi.disconnect(false);
  }
  prefs.end();
  if (!setupOn) WiFi.mode(WIFI_OFF);
  return false;
}

void syncNtp() {
  configTime(0, 0, "pool.ntp.org", "time.google.com");
  struct tm tmv; if (getLocalTime(&tmv, 5000)) setClock((uint32_t)time(nullptr));
}

String uploadOnce(bool& more) {
  more = false;
  if (!devToken.length() && !claimPending) return "not paired";
  if (!wifiCount()) return "no hotspot saved";
  if (!wifiConnect(12000)) { if (!linkLost) { linkLost = true; writeRec(F_NOLINK, 0); } return "hotspot not found"; }
  if (!timeOk) syncNtp();
  if (claimPending) sendClaim();                  // register the pairing code first
  if (!devToken.length()) { if (!setupOn) { WiFi.disconnect(true); WiFi.mode(WIFI_OFF); } return "claim: " + claimResult; }
  String result = "ok";
  for (int round = 0; round < 6; round++) {        // at most 6 batches per visit
    JsonDocument doc;
    doc["fw"] = FW_VERSION; doc["hw"] = HW_MODEL; { uint8_t b = batteryPct(); if (b == 255) doc["bat"] = nullptr; else doc["bat"] = b; } doc["rssi"] = WiFi.RSSI();
    JsonArray rows = doc["rows"].to<JsonArray>();
    uint32_t upto = forUnsent(sentSeq, 300, [&](const Rec& r, uint32_t t) {
      JsonArray a = rows.add<JsonArray>();
      a.add(t); a.add(r.g100 / 100.0); if (r.temp100 == INT16_MIN) a.add(nullptr); else a.add(r.temp100 / 100.0);
      a.add(r.sq); if (r.bat == 255) a.add(nullptr); else a.add(r.bat); a.add(r.flags & 0x7F);
    });
    String body; serializeJson(doc, body);
    NetworkClientSecure tls; tls.setCACert(ROOT_CAS);
    HTTPClient http; http.setTimeout(15000);
    http.begin(tls, String("https://") + API_HOST + "/api/ingest");
    http.addHeader("content-type", "application/json");
    http.addHeader("x-device-id", devId);
    http.addHeader("authorization", "Bearer " + devToken);
    int code = http.POST(body);
    String resp = http.getString(); http.end();
    if (code != 200) {
      result = "server " + String(code); if (code == 403) result += " (pair again)";
      if (code < 0 && !linkLost) { linkLost = true; writeRec(F_NOLINK, 0); }   // hotspot up but no internet
      break;
    }
    JsonDocument rd;
    if (!deserializeJson(rd, resp)) {
      if (rd["time"].is<uint32_t>() && !timeOk) setClock(rd["time"]);
      if ((uint32_t)rd["cfg_ver"] != cfg.cfg_ver) { applyConfigJson(rd["config"]); cfg.cfg_ver = rd["cfg_ver"]; saveConfig(); }
      fwLatest = rd["fw_latest"] | "";
      if (rd["ota"].is<JsonObject>() && String((const char*)(rd["ota"]["version"] | "")) != FW_VERSION) {
        ota.on = true; ota.version = (const char*)rd["ota"]["version"]; ota.url = (const char*)rd["ota"]["url"];
        ota.sha = (const char*)rd["ota"]["sha256"]; ota.size = rd["ota"]["size"] | 0; ota.sha.toLowerCase();
      }
    }
    saveSent(upto);
    everSynced = true; lastSyncEpoch = nowEpoch();
    if (linkLost) { linkLost = false; writeRec(F_LINKUP, 0); continue; }   // send the "back" row too
    if (rows.size() < 300) break;
    more = true;
  }
  if (result == "ok" && ota.on) result += " · ota: " + wifiOta();
  if (!setupOn) { WiFi.disconnect(true); WiFi.mode(WIFI_OFF); }
  return result;
}


/* ---------- Wi-Fi setup mode + pairing code ---------- */
void ensureToken() {
  if (devToken.length()) return;
  uint8_t b[20]; esp_fill_random(b, sizeof b);
  char hex[41]; for (int i = 0; i < 20; i++) sprintf(hex + i * 2, "%02x", b[i]); hex[40] = 0;
  devToken = hex; prefs.begin("bt", false); prefs.putString("tok", devToken); prefs.end();
}
String sendClaim() {
  // Tell the cloud "whoever types this code may own me". The code only lives 20 minutes.
  ensureToken();
  JsonDocument d; d["id"] = devId; d["token"] = devToken; d["code"] = claimCode; d["fw"] = FW_VERSION; d["hw"] = HW_MODEL;
  String body; serializeJson(d, body);
  NetworkClientSecure tls; tls.setCACert(ROOT_CAS);
  HTTPClient http; http.setTimeout(15000);
  http.begin(tls, String("https://") + API_HOST + "/api/devices/claim");
  http.addHeader("content-type", "application/json");
  int code = http.POST(body); http.end();
  claimResult = code == 200 ? "ready" : "server " + String(code);
  if (code == 200) claimPending = false;
  return claimResult;
}
const char SETUP_PAGE[] PROGMEM = R"HTML(<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>BerryTwin setup</title>
<style>body{font:16px -apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:20px}.c{max-width:420px;margin:auto;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:20px}
h1{font-size:20px;margin:0 0 4px}p{color:#64748b;font-size:14px}.code{font-size:38px;font-weight:700;letter-spacing:8px;text-align:center;color:#be123c;margin:10px 0}
label{display:block;font-size:14px;font-weight:600;margin:12px 0 6px}input{width:100%;box-sizing:border-box;height:48px;border:1px solid #e2e8f0;border-radius:8px;padding:0 12px;font-size:16px}
button{width:100%;height:50px;margin-top:16px;border:0;border-radius:8px;background:#be123c;color:#fff;font-size:16px;font-weight:600}#s{font-size:14px;margin-top:12px}</style></head>
<body><div class="c"><h1>BerryTwin setup</h1><p>Berry %ID% · firmware %FW%</p>
<p>Your pairing code — type it in the BerryTwin app (Berries → Pair a berry → Pair with a code):</p><div class="code">%CODE%</div>
<form method="post" action="/save"><label>Driver's phone hotspot name</label><input name="ssid" required autocapitalize="off" autocorrect="off" value="%SSID%">
<label>Hotspot password</label><input name="pass" type="password"><button>Save and connect</button></form>
<div id="s">%STATUS%</div><p>The hotspot must be 2.4 GHz (iPhone: turn on "Maximise Compatibility"). This page closes after 10 minutes.</p></div></body></html>)HTML";
String setupPage() {
  String p = FPSTR(SETUP_PAGE);
  prefs.begin("wifi", true); String ss = prefs.getString("s0", ""); prefs.end();
  ss.replace("\"", "&quot;"); ss.replace("<", "&lt;");
  String st = claimResult == "ready" ? "Connected — now type the code in the app." : claimResult.length() ? "Status: " + claimResult : "";
  p.replace("%ID%", devId); p.replace("%FW%", FW_VERSION); p.replace("%CODE%", claimCode); p.replace("%SSID%", ss); p.replace("%STATUS%", st);
  return p;
}
void startSetup() {
  uint32_t r = esp_random() % 900000 + 100000; snprintf(claimCode, sizeof claimCode, "%06u", (unsigned)r);
  claimPending = true; claimResult = ""; setupOn = true; setupUntil = millis() + 600000;
  String name = String("BerryTwin-") + String(devId).substring(8); name.toUpperCase();
  WiFi.mode(WIFI_AP_STA); WiFi.softAP(name.c_str(), "berrytwin");
  dns.start(53, "*", WiFi.softAPIP());
  web.on("/", []() { web.send(200, "text/html", setupPage()); });
  web.on("/save", HTTP_POST, []() {
    prefs.begin("wifi", false); prefs.putString("s0", web.arg("ssid")); prefs.putString("p0", web.arg("pass")); prefs.end();
    claimResult = "saved, connecting…"; web.sendHeader("Location", "/"); web.send(303); uploadNow = true; });
  web.on("/status", []() { web.send(200, "application/json", String("{\"id\":\"") + devId + "\",\"code\":\"" + claimCode + "\",\"status\":\"" + claimResult + "\"}"); });
  web.onNotFound([]() { web.sendHeader("Location", "http://192.168.4.1/"); web.send(302); });   // captive portal
  web.begin();
}
void stopSetup() { web.stop(); dns.stop(); WiFi.softAPdisconnect(true); setupOn = false; WiFi.mode(WIFI_OFF); }

/* ---------- firmware update over Wi-Fi (requested by the owner in the app) ---------- */
String wifiOta() {
  NetworkClientSecure tls; tls.setCACert(ROOT_CAS);
  HTTPClient http; http.setTimeout(20000); http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);
  String url = ota.url.startsWith("http") ? ota.url : String("https://") + API_HOST + ota.url;
  http.begin(tls, url);
  int code = http.GET();
  if (code != 200) { http.end(); return "download " + String(code); }
  int len = http.getSize();
  if (len <= 0 || (ota.size && (uint32_t)len != ota.size)) { http.end(); return "bad size"; }
  if (!Update.begin(len, U_FLASH)) { http.end(); return Update.errorString(); }
  mbedtls_sha256_context c; mbedtls_sha256_init(&c); mbedtls_sha256_starts(&c, 0);
  WiFiClient* st = http.getStreamPtr(); uint8_t buf[1024]; int got = 0; uint32_t t0 = millis();
  while (got < len && millis() - t0 < 180000) {
    int n = st->readBytes(buf, min((int)sizeof buf, len - got));
    if (n <= 0) continue;
    if (Update.write(buf, n) != (size_t)n) { Update.abort(); http.end(); return "write failed"; }
    mbedtls_sha256_update(&c, buf, n); got += n;
  }
  http.end();
  uint8_t h[32]; mbedtls_sha256_finish(&c, h); mbedtls_sha256_free(&c);
  char hex[65]; for (int i = 0; i < 32; i++) sprintf(hex + i * 2, "%02x", h[i]); hex[64] = 0;
  if (got != len || ota.sha != hex) { Update.abort(); ota.on = false; return "sha256 mismatch - not installed"; }
  if (!Update.end(true)) return Update.errorString();
  Serial.println("Wi-Fi OTA done, rebooting into " + ota.version);
  delay(300); ESP.restart();
  return "ok";
}

/* ---------- BLE ---------- */
String infoJson() {
  JsonDocument d;
  d["id"] = devId; d["fw"] = FW_VERSION; d["hw"] = HW_MODEL; { uint8_t b = batteryPct(); if (b == 255) d["bat"] = nullptr; else d["bat"] = b; }
  d["rows"] = logRecords(); d["unsent"] = seqNext > sentSeq ? seqNext - sentSeq : 0; d["seq"] = seqNext;
  d["time_ok"] = timeOk; d["t"] = nowEpoch(); d["wifi"] = wifiCount(); d["paired"] = devToken.length() > 0;
  d["pair_mode"] = millis() < pairUntil; d["cfg_ver"] = cfg.cfg_ver; d["mpu"] = mpuOk; d["accel"] = accName(); d["accel_range_g"] = accType == ACC_ADXL375 ? 200 : 16;   // ADXL345 / MPU6050: knocks above 16 g read as about 16 g
  d["temp"] = tempC100() / 100.0; d["sq"] = squeezePct(); d["fw_latest"] = fwLatest;
  d["fsr_mv"] = analogReadMilliVolts(PIN_FSR); d["sq_zero"] = cfg.sq_zero; d["sq_full"] = cfg.sq_full; d["bat_sense"] = (bool)BAT_SENSE;
  d["link"] = linkLost ? "lost" : (everSynced ? "ok" : "never"); d["last_sync"] = lastSyncEpoch;
  JsonObject c = d["config"].to<JsonObject>();
  c["log_interval_s"] = cfg.log_interval_s; c["upload_interval_s"] = cfg.upload_interval_s;
  c["shock_warn_g"] = cfg.shock_warn_g; c["shock_bad_g"] = cfg.shock_bad_g; c["temp_lo_c"] = cfg.temp_lo_c;
  c["temp_hi_c"] = cfg.temp_hi_c; c["squeeze_warn"] = cfg.squeeze_warn; c["squeeze_bad"] = cfg.squeeze_bad; c["led"] = cfg.led;
  String s; serializeJson(d, s); return s;
}
/* Short status for notifications and the "info" reply: must fit one BLE packet
   (MTU 247 → 244 bytes). The full status with settings is read from INFO (long read). */
String infoShort() {
  JsonDocument d;
  d["cmd"] = "info"; d["id"] = devId; d["fw"] = FW_VERSION; { uint8_t b = batteryPct(); if (b == 255) d["bat"] = nullptr; else d["bat"] = b; }
  d["rows"] = logRecords(); d["unsent"] = seqNext > sentSeq ? seqNext - sentSeq : 0;
  d["time_ok"] = timeOk; d["t"] = nowEpoch(); d["wifi"] = wifiCount(); d["paired"] = devToken.length() > 0;
  d["pair_mode"] = millis() < pairUntil; d["link"] = linkLost ? "lost" : (everSynced ? "ok" : "never");
  d["last_sync"] = lastSyncEpoch; d["temp"] = roundf(tempC100() / 10.0f) / 10.0f; d["sq"] = squeezePct(); d["mpu"] = mpuOk;
  String s; serializeJson(d, s); return s;
}
void reply(const String& s) { if (!bleConnected) return; chResp->setValue(s); chResp->notify(); delay(8); }
void replyOk(const char* cmd, const char* extra = nullptr) {
  String s = String("{\"ok\":true,\"cmd\":\"") + cmd + "\"" + (extra ? String(",") + extra : String("")) + "}"; reply(s);
}
void replyErr(const char* cmd, const String& e) { reply(String("{\"ok\":false,\"cmd\":\"") + cmd + "\",\"error\":\"" + e + "\"}"); }

class ServerCB : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer* s, NimBLEConnInfo& ci) override { bleConnected = true; s->updateConnParams(ci.getConnHandle(), 6, 12, 0, 400); }
  void onDisconnect(NimBLEServer* s, NimBLEConnInfo& ci, int reason) override {
    bleConnected = false;
    if (otaActive) { Update.abort(); otaActive = false; }
    NimBLEDevice::startAdvertising();
  }
  void onMTUChange(uint16_t mtu, NimBLEConnInfo& ci) override {}
};
class CmdCB : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* c, NimBLEConnInfo& ci) override { pendingCmd = c->getValue().c_str(); }
};
class OtaCtrlCB : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* c, NimBLEConnInfo& ci) override {
    JsonDocument d; if (deserializeJson(d, c->getValue().c_str())) return;
    String cmd = d["cmd"] | "";
    if (cmd == "begin") {
      otaSize = d["size"] | 0; otaSha = String((const char*)(d["sha256"] | "")); otaSha.toLowerCase();
      otaGot = 0; otaLastAck = 0; otaFailed = false; otaErr = "";
      if (otaSize < 50000 || otaSha.length() != 64) { chOtaC->setValue("{\"ok\":false,\"error\":\"bad size or sha256\"}"); chOtaC->notify(); return; }
      if (!Update.begin(otaSize, U_FLASH)) { chOtaC->setValue(String("{\"ok\":false,\"error\":\"") + Update.errorString() + "\"}"); chOtaC->notify(); return; }
      mbedtls_sha256_init(&otaCtx); mbedtls_sha256_starts(&otaCtx, 0);
      otaActive = true;
      chOtaC->setValue(String("{\"ok\":true,\"state\":\"ready\",\"mtu\":") + NimBLEDevice::getServer()->getPeerMTU(ci.getConnHandle()) + "}"); chOtaC->notify();
    } else if (cmd == "abort") {
      if (otaActive) Update.abort(); otaActive = false;
      chOtaC->setValue("{\"ok\":true,\"state\":\"aborted\"}"); chOtaC->notify();
    } else if (cmd == "end") {
      if (!otaActive) return;
      otaActive = false;
      uint8_t h[32]; mbedtls_sha256_finish(&otaCtx, h); mbedtls_sha256_free(&otaCtx);
      char hex[65]; for (int i = 0; i < 32; i++) sprintf(hex + i * 2, "%02x", h[i]); hex[64] = 0;
      if (otaGot != otaSize) { Update.abort(); chOtaC->setValue(String("{\"ok\":false,\"error\":\"got ") + otaGot + " of " + otaSize + " bytes\"}"); chOtaC->notify(); return; }
      if (otaSha != hex) { Update.abort(); chOtaC->setValue("{\"ok\":false,\"error\":\"sha256 mismatch - firmware not installed\"}"); chOtaC->notify(); return; }
      if (!Update.end(true)) { chOtaC->setValue(String("{\"ok\":false,\"error\":\"") + Update.errorString() + "\"}"); chOtaC->notify(); return; }
      chOtaC->setValue("{\"ok\":true,\"state\":\"done\",\"reboot\":true}"); chOtaC->notify();
      pendingCmd = "{\"cmd\":\"reboot\"}";
    }
  }
};
class OtaDataCB : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* c, NimBLEConnInfo& ci) override {
    if (!otaActive || otaFailed) return;
    NimBLEAttValue v = c->getValue();
    size_t n = v.length();
    if (otaGot + n > otaSize) { otaFailed = true; Update.abort(); otaActive = false; chOtaC->setValue("{\"ok\":false,\"error\":\"too much data\"}"); chOtaC->notify(); return; }
    if (Update.write((uint8_t*)v.data(), n) != n) { otaFailed = true; Update.abort(); otaActive = false; chOtaC->setValue(String("{\"ok\":false,\"error\":\"write: ") + Update.errorString() + "\"}"); chOtaC->notify(); return; }
    mbedtls_sha256_update(&otaCtx, (const uint8_t*)v.data(), n);
    otaGot += n;
    if (otaGot - otaLastAck >= 4096 || otaGot == otaSize) {   // flow control: app waits for this
      otaLastAck = otaGot;
      chOtaC->setValue(String("{\"ok\":true,\"got\":") + otaGot + "}"); chOtaC->notify();
    }
  }
};

void bleStart() {
  String name = String("BerryTwin-") + String(devId).substring(8);
  name.toUpperCase();
  NimBLEDevice::init(name.c_str());
  NimBLEDevice::setMTU(517);
  NimBLEDevice::setPower(3);
  NimBLEServer* srv = NimBLEDevice::createServer();
  srv->setCallbacks(new ServerCB());
  NimBLEService* svc = srv->createService(SVC_UUID);
  chInfo = svc->createCharacteristic(INFO_UUID, NIMBLE_PROPERTY::READ | NIMBLE_PROPERTY::NOTIFY);
  NimBLECharacteristic* cmd = svc->createCharacteristic(CMD_UUID, NIMBLE_PROPERTY::WRITE);
  cmd->setCallbacks(new CmdCB());
  chResp = svc->createCharacteristic(RESP_UUID, NIMBLE_PROPERTY::NOTIFY);
  chOtaC = svc->createCharacteristic(OTAC_UUID, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::NOTIFY);
  chOtaC->setCallbacks(new OtaCtrlCB());
  NimBLECharacteristic* od = svc->createCharacteristic(OTAD_UUID, NIMBLE_PROPERTY::WRITE_NR | NIMBLE_PROPERTY::WRITE);
  od->setCallbacks(new OtaDataCB());
  svc->start();
  chInfo->setValue(infoJson());
  NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
  adv->addServiceUUID(SVC_UUID);
  adv->setName(name.c_str());
  adv->enableScanResponse(true);
  adv->setMinInterval(800); adv->setMaxInterval(1600);  // 0.5–1 s: low power
  adv->start();
}

void handleCmd(const String& s) {
  JsonDocument d;
  if (deserializeJson(d, s)) { replyErr("?", "bad json"); return; }
  String cmd = d["cmd"] | "";
  if (cmd == "info") { chInfo->setValue(infoJson()); reply(infoShort()); }
  else if (cmd == "time") { setClock(d["t"] | 0); replyOk("time"); }
  else if (cmd == "pairinfo") {
    // The device token leaves the berry only in pairing mode (BOOT held 2 s) — someone
    // nearby cannot take over a berry that is riding in a crate.
    if (millis() > pairUntil) { replyErr("pairinfo", "Hold the BOOT button for 2 seconds, then try again"); return; }
    if (!devToken.length() || d["new"] == true) {
      uint8_t b[20]; esp_fill_random(b, sizeof b);
      char hex[41]; for (int i = 0; i < 20; i++) sprintf(hex + i * 2, "%02x", b[i]); hex[40] = 0;
      devToken = hex; prefs.begin("bt", false); prefs.putString("tok", devToken); prefs.end();
    }
    reply(String("{\"ok\":true,\"cmd\":\"pairinfo\",\"id\":\"") + devId + "\",\"token\":\"" + devToken + "\",\"fw\":\"" FW_VERSION "\",\"hw\":\"" HW_MODEL "\"}");
    pairUntil = 0;
  }
  else if (cmd == "wifi") {
    int slot = constrain((int)(d["slot"] | 0), 0, 2);
    prefs.begin("wifi", false);
    prefs.putString(("s" + String(slot)).c_str(), (const char*)(d["ssid"] | ""));
    prefs.putString(("p" + String(slot)).c_str(), (const char*)(d["pass"] | ""));
    prefs.end();
    replyOk("wifi");
  }
  else if (cmd == "wifitest") {
    bool ok = wifiConnect(12000);
    String ip = ok ? WiFi.localIP().toString() : "";
    if (ok) { syncNtp(); WiFi.disconnect(true); WiFi.mode(WIFI_OFF); }
    reply(String("{\"ok\":") + (ok ? "true" : "false") + ",\"cmd\":\"wifitest\",\"ip\":\"" + ip + "\",\"time_ok\":" + (timeOk ? "true" : "false") + "}");
  }
  else if (cmd == "config") { applyConfigJson(d["config"]); if (d["cfg_ver"].is<uint32_t>()) { cfg.cfg_ver = d["cfg_ver"]; saveConfig(); } replyOk("config"); }
  else if (cmd == "calsq") {
    uint32_t raw = 0; for (int i = 0; i < 16; i++) raw += analogRead(PIN_FSR); raw /= 16;   // "zero" = lid unloaded, "full" = firm reference press
    if (String((const char*)(d["what"] | "")) == "full") cfg.sq_full = raw; else cfg.sq_zero = raw;
    saveConfig(); reply(String("{\"ok\":true,\"cmd\":\"calsq\",\"raw\":") + raw + "}");
  }
  else if (cmd == "dump") {
    // Stream unsent (or all, from=0) records as compact JSON arrays, 20 per notification.
    uint32_t from = d["from"].is<uint32_t>() ? (uint32_t)d["from"] : sentSeq;
    String buf = "{\"cmd\":\"rows\",\"rows\":["; int n = 0; uint32_t total = 0;
    uint32_t upto = forUnsent(from, 20000, [&](const Rec& r, uint32_t t) {
      if (n) buf += ",";
      buf += "[" + String(t) + "," + String(r.g100 / 100.0, 2) + "," + (r.temp100 == INT16_MIN ? String("null") : String(r.temp100 / 100.0, 2)) +
             "," + String(r.sq) + "," + (r.bat == 255 ? String("null") : String(r.bat)) + "," + String(r.flags & 0x7F) + "]";
      n++; total++;
      if (n == 5) { buf += "]}"; reply(buf); buf = "{\"cmd\":\"rows\",\"rows\":["; n = 0; }   // 5 rows ≈ 215 bytes: fits one packet
    });
    if (n) { buf += "]}"; reply(buf); }
    reply(String("{\"ok\":true,\"cmd\":\"dump\",\"done\":true,\"count\":") + total + ",\"upto\":" + upto + "}");
  }
  else if (cmd == "ack") { uint32_t u = d["upto"] | 0; if (u > sentSeq && u <= seqNext) saveSent(u); replyOk("ack"); }
  else if (cmd == "upload") { uploadNow = true; replyOk("upload", "\"note\":\"trying the hotspot now\""); }
  else if (cmd == "identify") { replyOk("identify"); for (int i = 0; i < 6; i++) { digitalWrite(PIN_LED, LOW); delay(150); digitalWrite(PIN_LED, HIGH); delay(150); } }
  else if (cmd == "clear") {
    if (String((const char*)(d["confirm"] | "")) != "ERASE") { replyErr("clear", "send confirm:ERASE"); return; }
    LittleFS.remove(LOG_PATH); saveSent(seqNext); replyOk("clear");
  }
  else if (cmd == "forget") {   // unpair: new token next time
    devToken = ""; prefs.begin("bt", false); prefs.remove("tok"); prefs.end(); replyOk("forget");
  }
  else if (cmd == "reboot") { replyOk("reboot"); delay(300); ESP.restart(); }
  else replyErr(cmd.c_str(), "unknown command");
}

/* ================= setup / loop ================= */
void setup() {
  setCpuFrequencyMhz(80);      // plenty for logging; saves power (Wi-Fi and BLE still work)
  Serial.begin(115200);
  pinMode(PIN_LED, OUTPUT); digitalWrite(PIN_LED, HIGH);
  pinMode(PIN_BOOT, INPUT_PULLUP);
  analogReadResolution(12);
  analogSetPinAttenuation(PIN_FSR, ADC_11db); analogSetPinAttenuation(PIN_BAT, ADC_11db);

  uint8_t mac[6]; esp_read_mac(mac, ESP_MAC_WIFI_STA);
  snprintf(devId, sizeof devId, "%02x%02x%02x%02x%02x%02x", mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);

  prefs.begin("bt", false); bootCount = prefs.getUInt("boots", 0) + 1; prefs.putUInt("boots", bootCount); seqNext = prefs.getUInt("seq", 0); prefs.end();
  loadConfig();
  if (!LittleFS.begin(true)) Serial.println("LittleFS failed");
  mpuOk = mpuInit();
  if (mpuOk) xTaskCreate(accTask, "acc", 3072, nullptr, 3, nullptr);
  ds.begin(); ds.setResolution(11); ds.setWaitForConversion(true);
  WiFi.mode(WIFI_OFF);
  bleStart();
  Serial.printf("BerryTwin %s id %s boot %u accel %s paired %d\n", FW_VERSION, devId, bootCount, accName(), devToken.length() > 0);
  blink(mpuOk ? 2 : 5);
  lastLog = millis(); lastUpload = millis() - (cfg.upload_interval_s * 1000UL) + 30000; // first try after 30 s
}

void loop() {
  uint32_t ms = millis();

  if (pendingCmd.length()) { String c = pendingCmd; pendingCmd = ""; handleCmd(c); }

  // BOOT held 2 s: pairing mode for 120 s and an immediate upload attempt.
  static uint32_t bootDown = 0;
  if (digitalRead(PIN_BOOT) == LOW) { if (!bootDown) bootDown = ms; else if (ms - bootDown > 2000 && bootDown != 1) {
      pairUntil = ms + 120000; uploadNow = true; bootDown = 1; blink(3, 150); if (!setupOn) startSetup(); } }
  else bootDown = 0;

  if (setupOn) { dns.processNextRequest(); web.handleClient(); if (millis() > setupUntil) stopSetup(); }
  if (otaActive) { delay(2); return; }    // nothing else while new firmware is arriving

  { static uint32_t lastEvent = 0; float g;      // knocks are measured in accTask
    if (takeEvent(g) && ms - lastEvent > 2000) { lastEvent = ms; if (g > peakG) peakG = g; writeRec(F_EVENT, g); if (g >= cfg.shock_bad_g) blink(1, 40); } }

  if (ms - lastLog >= cfg.log_interval_s * 1000UL) {
    lastLog = ms;
    if (BAT_SENSE) {            // protect the cell and avoid brown-out resets on a flat battery
      static uint8_t lowCount = 0;
      uint32_t mv = 0; for (int i = 0; i < 8; i++) mv += analogReadMilliVolts(PIN_BAT); mv = mv / 8 * 2;
      if (mv > 2500 && mv < 3350) { if (++lowCount >= 3) { writeRec(0, takePeak()); Serial.println("battery low: sleeping"); delay(50); esp_deep_sleep_start(); } }
      else lowCount = 0;
    }
    { float p = takePeak(); if (peakG > p) p = peakG; writeRec(0, p); peakG = 0; }
    led(true); delay(5); led(false);
    if (bleConnected) { String sh = infoShort(); chInfo->notify(std::string(sh.c_str())); chInfo->setValue(infoJson()); }
  }

  if (uploadNow || ms - lastUpload >= cfg.upload_interval_s * 1000UL) {
    uploadNow = false; lastUpload = ms;
    if (!bleConnected || setupOn) {   // try every interval, even with nothing new, so hotspot loss is noticed
      bool more; String r = uploadOnce(more);
      Serial.printf("upload: %s\n", r.c_str());
      if (more) lastUpload = ms - cfg.upload_interval_s * 1000UL + 20000;
    }
  }
  delay(2);
}
