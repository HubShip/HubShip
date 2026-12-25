// A device that measures, sleeps, and sends now and then. The test says what to do, one line at a time:
//   begin <http address>   where to send
//   take <value>           one value, now
//   fill <n>               n values at once
//   send                   one visit, until the hub has all of it
//   deaf                   one visit whose answer is lost on the way
//   sleep <seconds>        deep sleep (on this machine: only waiting)
//   forget                 as if the battery had been taken out
#include <WiFi.h>
#include "hubrows.h"
#if defined(ARDUINO_ARCH_ESP32)
#include <sys/time.h>
#include <esp_sleep.h>
#else
#define RTC_DATA_ATTR
#endif

RTC_DATA_ATTR static HubRows<64, 1> rows; // 64 values: 8 bytes each
RTC_DATA_ATTR static char address[200];
static const char *const NAMES[] = {"v"};
static char line[260], buffer[1500];
static size_t have;

/** Tenths of a second, never set to the right time. On the ESP32 this one runs on in deep sleep. */
static uint32_t clockNow() {
#if defined(ARDUINO_ARCH_ESP32)
  timeval t;
  gettimeofday(&t, nullptr);
  return (uint32_t)((uint64_t)t.tv_sec * 10 + t.tv_usec / 100000) + 1;
#else
  return millis() / 100 + 1;
#endif
}

static bool online() {
#if defined(ARDUINO_ARCH_ESP32)
  for (int tries = 0; tries < 5 && WiFi.status() != WL_CONNECTED; tries++) {
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    for (int i = 0; i < 200 && WiFi.status() != WL_CONNECTED; i++) delay(50);
  }
  return WiFi.status() == WL_CONNECTED;
#else
  return true;
#endif
}

/** One POST with what waits; the answer comes back in buffer. Plain HTTP: this check is about the values. */
static bool post() {
  char host[80];
  const char *p = address + 7, *path = strchr(p, '/'), *colon = strchr(p, ':');
  if (!path || !colon || !online()) return false;
  snprintf(host, sizeof host, "%.*s", (int)(colon - p), p);
  WiFiClient net;
  if (!net.connect(host, (uint16_t)atoi(colon + 1))) return false;
  size_t n = rows.message(clockNow(), NAMES, buffer, sizeof buffer);
  char head[400];
  int h = snprintf(head, sizeof head, "POST %s HTTP/1.1\r\nHost: %s\r\nContent-Type: application/json\r\nContent-Length: %u\r\nConnection: close\r\n\r\n", path, host, (unsigned)n);
  net.write((const uint8_t *)head, h);
  net.write((const uint8_t *)buffer, n);
  size_t got = 0;
  for (uint32_t from = millis(); millis() - from < 8000 && (net.connected() || net.available()); ) {
    if (net.available() > 0) { int r = net.read((uint8_t *)buffer + got, sizeof buffer - 1 - got); if (r > 0) got += r; if (got >= sizeof buffer - 1) break; }
    else delay(1);
  }
  buffer[got] = 0;
  net.stop();
  return !strncmp(buffer, "HTTP/1.1 200", 12);
}

static void obey(char *text) {
  char *rest = strchr(text, ' ');
  if (rest) *rest++ = 0;
  if (!strcmp(text, "begin") && rest) { snprintf(address, sizeof address, "%s", rest); rows.begin(random(1, 1000000000)); Serial.println("BEGIN"); }
  else if (!strcmp(text, "take") && rest) { float v = atof(rest); Serial.printf("TOOK %lu\n", (unsigned long)rows.add(clockNow(), &v)); }
  else if (!strcmp(text, "fill") && rest) { int n = atoi(rest); for (int i = 0; i < n; i++) { float v = 1000 + i; rows.add(clockNow(), &v); } Serial.printf("FILLED held=%u lost=%lu\n", rows.count, (unsigned long)rows.lost); }
  else if (!strcmp(text, "send")) {
    int visits = 0;
    bool ok = true;
    while (ok && rows.count && visits < 10) { visits++; ok = post() && rows.answer(clockNow(), buffer); }
    Serial.printf("SENT ok=%d visits=%d held=%u acked=%lu\n", (int)ok, visits, rows.count, (unsigned long)rows.acked);
  }
  else if (!strcmp(text, "deaf")) Serial.printf("DEAF %d held=%u\n", (int)post(), rows.count);
  else if (!strcmp(text, "forget")) { memset((void *)&rows, 0, sizeof rows); rows.begin(random(1, 1000000000)); Serial.println("FORGOT"); }
  else if (!strcmp(text, "sleep") && rest) {
    uint32_t s = strtoul(rest, nullptr, 10);
    Serial.printf("SLEEP %lu\n", (unsigned long)s);
    Serial.flush();
#if defined(ARDUINO_ARCH_ESP32)
    esp_sleep_enable_timer_wakeup((uint64_t)s * 1000000ULL);
    esp_deep_sleep_start(); // from here it starts again at setup(), with only the RTC memory
#else
    delay(s * 1000);
    Serial.println("AWAKE");
#endif
  }
}

void setup() {
  Serial.begin(115200);
#if defined(ARDUINO_ARCH_ESP32)
  if (esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_TIMER) Serial.println("AWAKE");
  else { memset((void *)&rows, 0, sizeof rows); address[0] = 0; }
#endif
}

void loop() {
  static uint32_t asked;
  if (!address[0] && millis() - asked >= 1000) { asked = millis(); Serial.println("ADDRESS?"); }
  while (Serial.available()) {
    char c = (char)Serial.read();
    if (c == '\r') continue;
    if (c != '\n') { if (have + 1 < sizeof line) line[have++] = c; continue; }
    line[have] = 0;
    have = 0;
    if (line[0]) obey(line);
  }
  delay(1);
}
