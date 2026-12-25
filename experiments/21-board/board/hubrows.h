// Values a device has measured, kept on the device until the hub has them in a row. Plain data, so that it can lie in
// memory that outlives a deep sleep (on the ESP32: RTC_DATA_ATTR). No clock has to be set: every value goes out with
// "how many seconds ago", worked out when it is sent. What the numbers are for: docs/research/check-16-devices.ja.md.
#pragma once
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

template <uint16_t ROOM, uint8_t SERIES> struct HubRows {
  uint32_t boot;             // changes when the numbers start again (0: nothing here yet)
  uint32_t first;            // the number of the oldest value still held
  uint16_t count, head;      // how many are held, and where the oldest one is
  uint32_t acked, spoke;     // up to where the hub has heard; when it last answered
  uint32_t lost;             // given up because there was no room
  struct Row { uint32_t at; float v[SERIES]; } row[ROOM];

  void begin(uint32_t random) { if (!boot) { memset(this, 0, sizeof *this); boot = random | 1; first = 1; } }

  /** at: tenths of a second, from any clock that runs on evenly, also while the device sleeps. */
  uint32_t add(uint32_t at, const float *v) {
    if (count == ROOM) { head = (head + 1) % ROOM; first++; count--; lost++; } // the oldest one goes
    Row &r = row[(head + count++) % ROOM];
    r.at = at;
    memcpy(r.v, v, sizeof r.v);
    return first + count - 1;
  }
  uint16_t waiting() const { uint32_t from = acked + 1 > first ? acked + 1 : first; return (uint16_t)(first + count - from); }

  /** The next message: as many as fit, from the first one the hub has not heard. Returns its length. */
  size_t message(uint32_t now, const char *const *names, char *out, size_t size) const {
    uint32_t from = acked + 1 > first ? acked + 1 : first;
    uint16_t n = waiting(), most = (uint16_t)((size - 160) / (12 + 16 * SERIES));
    if (n > most) n = most;
    size_t at = snprintf(out, size, "{\"boot\":%lu,\"n\":%lu,\"have\":%lu", (unsigned long)boot, (unsigned long)from, (unsigned long)first);
    if (spoke) at += snprintf(out + at, size - at, ",\"spoke\":%.1f", (now - spoke) / 10.0);
    if (count >= ROOM - ROOM / 4) at += snprintf(out + at, size - at, ",\"full\":true");
    at += snprintf(out + at, size - at, ",\"rows\":{\"ago\":[");
    for (uint16_t i = 0; i < n; i++) at += snprintf(out + at, size - at, "%s%.1f", i ? "," : "", (now - held(from + i).at) / 10.0);
    for (uint8_t s = 0; s < SERIES; s++) {
      at += snprintf(out + at, size - at, "],\"%s\":[", names[s]);
      for (uint16_t i = 0; i < n; i++) at += snprintf(out + at, size - at, "%s%.7g", i ? "," : "", (double)held(from + i).v[s]);
    }
    return at + snprintf(out + at, size - at, "]}}");
  }
  /** What the hub said. "ack" is its word on where to go on, also when it goes back; what is "kept" can go. */
  bool answer(uint32_t now, const char *json) {
    const char *a = strstr(json, "\"ack\":"), *k = strstr(json, "\"kept\":");
    if (!a || !k) return false;
    acked = strtoul(a + 6, nullptr, 10);
    for (uint32_t kept = strtoul(k + 7, nullptr, 10); count && first <= kept; first++, count--) head = (head + 1) % ROOM;
    spoke = now;
    return true;
  }

private:
  const Row &held(uint32_t number) const { return row[(head + (number - first)) % ROOM]; }
};
