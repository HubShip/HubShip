// How fast can an ESP32 write a log? Six values as an IMU would give them (made up here) are taken by a timer, kept in a
// ring, and sent in pieces while the next ones are taken. test_logger.py says what to do:
//   connect <connection URL> <identifier>
//   run <ws|http> <i16|text> <times a second> <seconds> <ms of a piece> <pieces that may be on their way>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <NetworkClientSecure.h>
#include <esp_random.h>
#include <esp_timer.h>
#include <mbedtls/base64.h>
#include <math.h>
#include <string>


struct __attribute__((packed)) Row { uint32_t t; int16_t v[6]; };
static Row *ring; static uint32_t ringSize; static volatile uint32_t made, taken, lost; static int64_t began; static volatile int64_t worst, lastAt;
static NetworkClientSecure tls; static std::string own, in; static String line;

static void IRAM_ATTR sample(void *) {
  const int64_t now = esp_timer_get_time(); if (lastAt && now - lastAt > worst) worst = now - lastAt; lastAt = now;
  if (made - taken >= ringSize) { lost = lost + 1; return; }
  Row &r = ring[made % ringSize]; r.t = (uint32_t)(now - began);
  r.v[0] = (int16_t)(made % 16000) - 8000; // counts: whether a row is missing shows afterwards. The work of a real sensor is not part of this
  const float s = r.t / 1e6f; for (int i = 1; i < 6; i++) r.v[i] = (int16_t)(5000 * sinf(s * i * 0.7f) + 2500 * sinf(s * (40 + 15 * i)) * (fmodf(s, 20) < 4));
  made = made + 1;
}

static bool openLine() {
  const size_t slash = own.find('/', 8); const std::string host = own.substr(8, slash - 8); unsigned char raw[16]; char key[32]; size_t n = 0;
  in.clear(); if (!tls.connect(host.c_str(), 443, 20000)) return false; tls.setNoDelay(true);
  esp_fill_random(raw, 16); mbedtls_base64_encode((unsigned char *)key, sizeof key, &n, raw, 16); key[n] = 0;
  const std::string head = "GET " + own.substr(slash) + " HTTP/1.1\r\nHost: " + host + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: " + key + "\r\nSec-WebSocket-Version: 13\r\n\r\n";
  tls.write((const uint8_t *)head.data(), head.size());
  for (const uint32_t t = millis(); millis() - t < 20000; delay(2)) { while (tls.available()) in += (char)tls.read(); const size_t e = in.find("\r\n\r\n"); if (e != std::string::npos) { const bool ok = !in.compare(0, 12, "HTTP/1.1 101"); in.erase(0, e + 4); return ok; } }
  return false;
}
static bool frame(uint8_t kind, const uint8_t *data, size_t n) { // masked in small parts: no second copy of a large piece
  uint8_t h[14], part[1400]; size_t k = 0; h[k++] = 0x80 | kind; if (n < 126) h[k++] = 0x80 | n; else if (n < 65536) { h[k++] = 0xFE; h[k++] = n >> 8; h[k++] = n; } else { h[k++] = 0xFF; for (int s = 56; s >= 0; s -= 8) h[k++] = s > 24 ? 0 : n >> s; }
  uint8_t *mask = h + k; esp_fill_random(mask, 4); k += 4; if (tls.write(h, k) != k) return false;
  for (size_t i = 0; i < n;) { size_t m = 0; for (; m < sizeof part && i < n; m++, i++) part[m] = data[i] ^ mask[i & 3]; if (tls.write(part, m) != m) return false; }
  return true;
}
/** One whole message, if there is one. */
static bool heard(JsonDocument &m) {
  uint8_t part[512]; while (tls.available() > 0) { const int n = tls.read(part, sizeof part); if (n <= 0) break; in.append((char *)part, n); }
  if (in.size() < 2) return false; const uint8_t *b = (const uint8_t *)in.data(); size_t size = b[1] & 127, at = 2; if (size == 126) { if (in.size() < 4) return false; at = 4; size = b[2] << 8 | b[3]; } if (in.size() < at + size) return false;
  const bool ok = !deserializeJson(m, in.data() + at, size); in.erase(0, at + size); return ok;
}
static bool wait(JsonDocument &m, uint32_t ms = 20000) { for (const uint32_t t = millis(); millis() - t < ms; delay(1)) { if (heard(m)) return true; if (!tls.connected()) return false; } return false; }

static void connectTo(const char *url, const char *id) {
  HTTPClient http; http.setReuse(false); http.begin(tls, url); http.addHeader("Content-Type", "application/json"); const int s = http.POST(String("{\"id\":\"") + id + "\",\"model\":\"ESP32\"}"); JsonDocument a; deserializeJson(a, http.getString()); http.end(); tls.stop();
  own = a["url"] | ""; Serial.printf("CONNECTED %d %d\n", s, (int)own.size());
}
static void run(bool ws, bool text, uint32_t hz, uint32_t seconds, uint32_t ms, uint32_t ahead) {
  const size_t rows = (size_t)hz * ms / 1000; HTTPClient http; JsonDocument m; std::string log, out; const char *fields = "\"fields\":[{\"name\":\"ax\",\"unit\":\"g\",\"scale\":0.000122},{\"name\":\"ay\",\"unit\":\"g\",\"scale\":0.000122},{\"name\":\"az\",\"unit\":\"g\",\"scale\":0.000122},{\"name\":\"gx\",\"unit\":\"dps\",\"scale\":0.061},{\"name\":\"gy\",\"unit\":\"dps\",\"scale\":0.061},{\"name\":\"gz\",\"unit\":\"dps\",\"scale\":0.061}]";
  const std::string head = std::string("\"category\":\"robot\",\"title\":\"ESP32 ") + (ws ? "ws " : "http ") + (text ? "text " : "i16 ") + std::to_string(hz) + " Hz\",\"unit\":\"us\",\"form\":\"" + (text ? "text" : "i16") + "\"," + fields;
  http.setReuse(true); if (ws) { if (!openLine() || !wait(m)) { Serial.println("RESULT {\"error\":\"no line\"}"); return; } const std::string s = "{\"n\":1,\"log\":{" + head + "}}"; frame(1, (const uint8_t *)s.data(), s.size()); m.clear(); wait(m); }
  else { http.begin(tls, (own + "/logs/robot").c_str()); http.addHeader("Content-Type", "application/json"); http.POST(("{" + head + "}").c_str()); deserializeJson(m, http.getString()); }
  log = m["log"] | ""; if (log.empty()) { Serial.println("RESULT {\"error\":\"no log\"}"); return; }
  const uint32_t heap = ESP.getFreeHeap(); if (text) { if (ESP.getMaxAllocHeap() < rows * 48 + 200) { Serial.printf("RESULT {\"error\":\"no memory for a piece: %lu at most\"}\n", (unsigned long)ESP.getMaxAllocHeap()); tls.stop(); return; } out.reserve(rows * 48 + 64); } // the largest first
  const uint32_t room = min<uint32_t>(max<int32_t>((int32_t)ESP.getFreeHeap() - 70000, 20000), ESP.getMaxAllocHeap() - 1000); // most of what is free is the ring
  ringSize = max<uint32_t>(room / sizeof(Row), rows * 2); ring = (Row *)malloc(ringSize * sizeof(Row)); if (!ring) { Serial.printf("RESULT {\"error\":\"no memory for %u rows\"}\n", (unsigned)ringSize); tls.stop(); return; }
  made = taken = lost = 0; worst = lastAt = 0; began = esp_timer_get_time();
  esp_timer_handle_t timer; esp_timer_create_args_t how = {}; how.callback = sample; how.name = "sample"; how.skip_unhandled_events = false; esp_timer_create(&how, &timer); esp_timer_start_periodic(timer, 1000000 / hz);
  const uint32_t total = hz * seconds; uint32_t pieces = 0, answered = 0, most = 0, building = 0, writing = 0, slowest = 0, least = UINT32_MAX, n = 0; double bytes = 0, saved = 0; uint32_t sentAt[16] = {}; const char *bad = nullptr; bool stopped = false;
  const auto answer = [&](JsonDocument &a) { if (!a["bytes"].is<double>()) { bad = "refused"; return; } saved = a["bytes"]; slowest = max<uint32_t>(slowest, millis() - sentAt[answered % 16]); answered++; };
  while (!bad && (taken < total || answered < pieces)) {
    if (!stopped && made + lost >= total) { esp_timer_stop(timer); stopped = true; }
    const uint32_t have = made - taken; most = max(most, have); least = min<uint32_t>(least, ESP.getFreeHeap());
    if (ws) { JsonDocument a; while (heard(a)) answer(a); if (!tls.connected()) bad = "the line was cut"; }
    if (!have && stopped) { if (answered == pieces) break; delay(1); continue; }
    if ((have < rows && !stopped) || pieces - answered >= ahead) { delay(1); continue; }
    size_t k = min<size_t>(have, rows); const uint32_t from = taken % ringSize; if (!text && from + k > ringSize) k = ringSize - from; // a piece does not go around the end of the ring
    const uint8_t *data; size_t size; uint32_t t = micros();
    if (text) { out.clear(); if (ws) out.append("{\"n\":2,\"log\":\"").append(log).append("\",\"data\":\""); // added to: what was reserved stays
      char s[80]; for (size_t i = 0; i < k; i++) { const Row &r = ring[(taken + i) % ringSize]; char *p = s; p += sprintf(p, "%lu", (unsigned long)r.t); for (int j = 0; j < 6; j++) { *p++ = ','; itoa(r.v[j], p, 10); p += strlen(p); } if (ws) { *p++ = '\\'; *p++ = 'n'; } else *p++ = '\n'; out.append(s, p - s); }
      if (ws) out += "\"}"; data = (const uint8_t *)out.data(); size = out.size(); } else { data = (const uint8_t *)(ring + from); size = k * sizeof(Row); }
    building += micros() - t; sentAt[pieces % 16] = millis(); t = micros(); pieces++;
    if (ws) { if (!frame(text ? 1 : 2, data, size)) bad = "writing failed"; }
    else { http.begin(tls, (own + "/logs/robot/" + log + "?n=" + std::to_string(++n)).c_str()); http.addHeader("Content-Type", text ? "text/csv" : "application/octet-stream"); const int s = http.POST((uint8_t *)data, size); JsonDocument a; deserializeJson(a, http.getString()); if (s != 200) bad = "refused"; else answer(a); }
    writing += micros() - t; bytes += size; taken = taken + k;
  }
  if (!stopped) esp_timer_stop(timer); esp_timer_delete(timer); const uint32_t took = (esp_timer_get_time() - began) / 1000;
  if (ws) { const std::string s = "{\"n\":3,\"log\":\"" + log + "\",\"end\":true,\"note\":\"" + (bad ? "failure" : "success") + "\"}"; frame(1, (const uint8_t *)s.data(), s.size()); JsonDocument a; wait(a, 5000); } else { http.begin(tls, (own + "/logs/robot/" + log).c_str()); http.addHeader("Content-Type", "application/json"); http.POST("{\"end\":true,\"note\":\"success\"}"); http.end(); } tls.stop();
  Serial.printf("RESULT {\"log\":\"%s\",\"bad\":\"%s\",\"made\":%lu,\"lost\":%lu,\"saved\":%.0f,\"sent\":%.0f,\"pieces\":%lu,\"ring\":%lu,\"most\":%lu,\"worst_us\":%lld,\"build_ms\":%.1f,\"write_ms\":%.1f,\"slowest_ms\":%lu,\"heap\":%lu,\"least\":%lu,\"took\":%lu,\"rssi\":%d}\n", log.c_str(), bad ? bad : "", (unsigned long)made, (unsigned long)lost, saved, bytes, (unsigned long)pieces, (unsigned long)ringSize, (unsigned long)most, (long long)worst, building / 1000.0 / max<uint32_t>(pieces, 1), writing / 1000.0 / max<uint32_t>(pieces, 1), (unsigned long)slowest, (unsigned long)heap, (unsigned long)least, (unsigned long)took, WiFi.RSSI());
  free(ring); ring = nullptr;
}
static void obey() {
  char w[6][260] = {}; const int n = sscanf(line.c_str(), "%*s %259s %259s %259s %259s %259s %259s", w[0], w[1], w[2], w[3], w[4], w[5]);
  if (line.startsWith("connect ")) connectTo(w[0], w[1]);
  if (line.startsWith("run ") && n == 6) run(!strcmp(w[0], "ws"), !strcmp(w[1], "text"), atoi(w[2]), atoi(w[3]), atoi(w[4]), atoi(w[5]));
}
void setup() {
  Serial.setRxBufferSize(1024); Serial.begin(115200); WiFi.setScanMethod(WIFI_ALL_CHANNEL_SCAN); WiFi.setSleep(false); WiFi.begin(WIFI_SSID, WIFI_PASSWORD); while (WiFi.status() != WL_CONNECTED) delay(100);
  tls.useBuiltinCACertBundle();
}
void loop() {
  static uint32_t asked; if (own.empty() && millis() - asked > 1000) { asked = millis(); Serial.println("READY"); }
  while (Serial.available()) { const char c = Serial.read(); if (c != '\n') line += c; else { obey(); line = ""; } } delay(1);
}
