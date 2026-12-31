"""A device's side of the conversation, for anything that runs Python. One file, nothing but the standard library.

    device = Device("wss://<address>/<key>")          # or https://… to visit now and then
    device.on_measure(lambda: {"temp": 21.5})         # asked for once every "every" seconds
    device.on_desired(lambda want: ...)               # what this device should be like
    device.on_command("open", lambda args: "ok")      # one instruction; carried out once
    device.on_show(lambda boards: ...)                # what to show: {name: [[label, value], …]}
    device.on_file("image", lambda data: ...)         # a file it should have; told as its State "image" when this is through
    device.state({"door": "closed"})                  # what the device is like now (only what changed is needed)
    device.measured({"temp": 21.5})                   # values, whenever you like
    device.event("press", {"long": True})             # something that happened
    device.run()                                      # forever; or call device.loop() often from your own loop

    c1 = device.behind("c1")                          # a relay: c1 has the same calls, and speaks through this one

A device that sleeps, or a script that is started now and then, uses an https:// address: it calls device.visit() once,
and is away for device.wait seconds. What must outlive the pause is in device.saved(), and goes back in with
device.restore(…): what was not safe yet, and which Commands were carried out.

Nothing is let go of before the hub has said that it is safe: a value until it is written down ("kept"), an Event
until the message with it was answered. So a line that drops, or a hub that is replaced, loses nothing.

The hub sets the pace ("every"), and this follows it. When the line drops it comes back by itself, a little later each
time. When the hub says that the day's allowance is used up, it stays away as long as it is told.
"""
import base64
import hashlib
import json
import os
import random
import re
import socket
import ssl
import struct
import time

__all__ = ["Device", "Listener", "join"]
MOST, AT_ONCE, PATIENCE = 1000, 200, 20  # values held; values in one message; seconds to wait for an answer
_GUID = b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
# What a device says it is. On an address of Cloudflare's own (workers.dev) a client that says nothing, or the name of
# the tool it was made with, may be turned away before the hub is asked (Cloudflare's error 1010).
NAME = "HubShip-python/0.0.0"
# Cloudflare itself may answer before the hub is asked. 429 with no time to wait in it: the free requests of the day are
# used up (its error 1027; they come back at 00:00 UTC). 403: it did not let the client in (1010). Neither gets better
# in a minute: come back in an hour.
_BEFORE = {429: "the free requests of the day are used up (Cloudflare 1027)", 403: "Cloudflare did not let this client in (1010)"}
_FILE = re.compile(r"x[0-9a-f]{32}")


def _plain(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"))


class _Side:
    """What one device gathers and what it is told, whether it has a line of its own or stands behind a relay.
    Times are counted from when the program started, so a clock that is set meanwhile changes nothing."""

    def __init__(self, log):
        self._log = log
        self.boot, self.every, self.desired, self.boards = random.randrange(1, 10 ** 9), 60, {}, {}
        self._rows, self._n, self._heard = [], 0, 0      # [number, when, values]; the last number; the last one the hub has heard
        self._events, self._e, self._done, self._seen = [], 0, [], []
        self._state, self._told, self._sent, self._hub = {}, {}, None, None
        self._measure, self._handlers, self._on_desired, self._on_show = None, {}, None, None
        self._on_file, self._failed = {}, {}
        self._can, self._can_told = None, None

    # ---- what the program says ----
    def on_measure(self, fn):
        self._measure = fn
        return fn

    def on_desired(self, fn):
        self._on_desired = fn
        return fn

    def on_show(self, fn):
        self._on_show = fn
        return fn

    def on_command(self, name, fn=None):
        if fn is None:  # as a decorator: @device.on_command("open")
            return lambda f: self.on_command(name, f)
        self._handlers[name] = fn
        return fn

    def on_file(self, key, fn=None):
        if fn is None:
            return lambda f: self.on_file(key, f)
        self._on_file[key] = fn
        return fn

    def state(self, parts):
        self._state.update(parts)

    def can(self, controls):
        """A trial: what can be operated on this device, now. Say it again whenever it has changed."""
        self._can = controls

    def measured(self, values):
        self._n += 1
        self._rows.append([self._n, time.monotonic(), dict(values)])
        del self._rows[:-MOST]

    def event(self, type, data=None):
        self._e += 1
        self._events.append([time.monotonic(), {"type": type, "id": self._e, **({} if data is None else {"data": data})}])
        del self._events[:-100]

    # ---- the conversation ----
    def _own(self, what, fn, *args):
        """Calls the program's own part. Whatever goes wrong in it must not take the line down."""
        try:
            return fn(*args) if fn else None
        except Exception as e:
            self._log(what, repr(e))
            return None

    def _look(self):
        values = self._own("measure", self._measure)
        if values:
            self.measured(values)

    def _again(self):
        """A new line, or a hub that may have forgotten: say all of the State once more."""
        self._told, self._can_told = {}, None

    def _message(self, msg):
        t, m = time.monotonic(), {"msg": msg}
        rows = [r for r in self._rows if r[0] > self._heard][:AT_ONCE]
        if rows:
            names = dict.fromkeys(k for r in rows for k in r[2])
            m.update(boot=self.boot, n=rows[0][0], have=self._rows[0][0], rows={"ago": [round(t - r[1], 1) for r in rows], **{k: [r[2].get(k) for r in rows] for k in names}})
            if len(self._rows) > MOST * 0.8:
                m["full"] = True
        state = {k: v for k, v in self._state.items() if self._told.get(k) != _plain(v)}
        if state:
            m["state"] = state
        if self._events:
            m["boot"], m["events"] = self.boot, [{**e, "ago": round(t - at, 1)} for at, e in self._events[:20]]
        if self._done:
            m["done"] = self._done[:20]
        said = None
        if self._can is not None and json.dumps(self._can, sort_keys=True) != self._can_told:
            m["can"], said = self._can, json.dumps(self._can, sort_keys=True)
        self._sent = (msg, {k: _plain(v) for k, v in state.items()}, len(m.get("events", ())), len(m.get("done", ())), said)
        return m

    def _take(self, m):
        """What came back. True if something should be sent at once."""
        if not isinstance(m, dict):
            return False
        more = False
        if self._sent and m.get("msg") == self._sent[0]:
            _, state, events, done, said = self._sent
            self._told.update(state)
            if said is not None:
                self._can_told = said
            del self._events[:events], self._done[:done]
            self._sent, more = None, bool(self._events or self._done)
        if isinstance(m.get("ack"), int):  # the hub's word counts, also when it goes back: then it has forgotten what it only heard
            back, self._heard = m["ack"] < self._heard, m["ack"]
            self._rows = [r for r in self._rows if r[0] > m.get("kept", 0)]
            more = more or back or any(r[0] > self._heard for r in self._rows)
        if isinstance(m.get("time"), (int, float)):
            self._hub = m["time"] - time.monotonic()
        if isinstance(m.get("every"), (int, float)) and m["every"] > 0:
            self.every = m["every"]
        if isinstance(m.get("desired"), dict):
            # A device that has just made itself what was asked for says so at once: whoever asked is waiting to see
            # it. Only when something else is asked for than before: the same thing heard again hurries nothing.
            fresh, was = m["desired"] != self.desired, json.dumps(self._state, sort_keys=True, default=str)
            self.desired = m["desired"]
            self._own("desired", self._on_desired, self.desired)
            if fresh and json.dumps(self._state, sort_keys=True, default=str) != was:
                more = True
        if isinstance(m.get("show"), dict):
            self.boards = {k: v for k, v in {**self.boards, **m["show"]}.items() if v is not None}
            self._own("show", self._on_show, self.boards)
        for c in m.get("commands") or []:
            # The same Command may arrive twice (the line dropped before the answer got through): act once.
            if c["id"] in self._seen:
                if not any(d["id"] == c["id"] for d in self._done):
                    self._done.append({"id": c["id"]})
                more = True
                continue
            self._seen.append(c["id"])
            del self._seen[:-200]
            if self._hub is not None and c.get("expires", 0) < time.monotonic() + self._hub:
                continue  # too late to mean anything
            try:
                handler = self._handlers.get(c.get("name"))
                result = handler(c.get("args")) if handler else "no such command"
            except Exception as e:
                result = f"failed: {e}"
            self._done.append({"id": c["id"], **({} if result is None else {"result": result})})
            more = True
        return more

    def _files(self, get):
        """Fetches what it should have and does not have yet. What went wrong is tried again, later each time. True if
        something came: then this is asked once more, as it may be told something else by now."""
        got = False
        for key, fn in self._on_file.items():
            id, (which, wait, again) = self.desired.get(key), self._failed.get(key, (None, 0, 0))
            if not (isinstance(id, str) and _FILE.fullmatch(id)) or id == self._state.get(key) or (which == id and time.monotonic() < again):
                continue
            try:
                fn(get(id))
                self.state({key: id})
                self._failed.pop(key, None)
                got = True
            except Exception as e:
                wait = min(3600, wait * 2) if which == id else 60
                self._failed[key] = (id, wait, time.monotonic() + wait)
                self._log("file", key, repr(e))
        return got

    # ---- over a pause ----
    def saved(self):
        """What has to outlive a pause of the program, as something json.dumps can write."""
        t = time.monotonic()
        return {"at": time.time(), "boot": self.boot, "n": self._n, "heard": self._heard, "e": self._e, "every": self.every, "seen": self._seen, "done": self._done, "desired": self.desired,
                "rows": [[n, t - at, v] for n, at, v in self._rows], "events": [[t - at, e] for at, e in self._events]}

    def restore(self, kept):
        t = time.monotonic() - max(0, time.time() - kept["at"])
        self.boot, self._n, self._heard, self._e, self.every = (kept[k] for k in ("boot", "n", "heard", "e", "every"))
        self._seen, self._done = list(kept["seen"]), list(kept["done"])
        self.desired = kept.get("desired", {})  # so that the same thing heard again after the pause hurries nothing
        self._rows = [[n, t - ago, v] for n, ago, v in kept["rows"]] + self._rows
        self._events = [[t - ago, e] for ago, e in kept["events"]] + self._events


class Device(_Side):
    def __init__(self, address, log=None, context=None):
        super().__init__(log or (lambda *a: None))
        self._secure, self._stays, self._host, self._port, self._path = _parts(address)
        self._context = context or (ssl.create_default_context() if self._secure else None)
        self._behind, self._msg = {}, 0
        self._sock, self._buf, self._piece = None, b"", None
        self._back, self._next_try, self._sent_at, self._beat_at, self._awaiting, self._soon = 1, 0.0, 0.0, 0.0, False, False
        self._taken, self._since = 0, 0.0  # how long to stay away after another line came with this key; since when this line holds
        self.wait = 60         # after visit(): how long to stay away, in seconds
        self.problem = ""      # the last trouble, in words
        self.closed = 0        # why the line dropped last (a WebSocket close code)

    def behind(self, name):
        """A device that has no line of its own and speaks through this one. The hub knows it by this name."""
        if name not in self._behind:
            self._behind[name] = _Side(self._log)
        return self._behind[name]

    def flush(self):
        """Send at the next loop(), without waiting for the pace. For something that should not wait (a button, an alarm)."""
        self._soon = True

    @property
    def connected(self):
        return self._sock is not None

    def saved(self):
        return {**super().saved(), "behind": {k: s.saved() for k, s in self._behind.items()}}

    def restore(self, kept):
        super().restore(kept)
        for name, inner in kept.get("behind", {}).items():
            self.behind(name).restore(inner)

    def _sides(self):
        return [self, *self._behind.values()]

    def _compose(self):
        self._msg += 1
        m = self._message(self._msg)
        if self._behind:
            m["from"] = {name: side._message(self._msg) for name, side in self._behind.items()}
        return json.dumps(m, separators=(",", ":")).encode()

    def _hear(self, m):
        if not isinstance(m, dict):
            return False
        if "msg" in m:
            self._awaiting = False
        more = self._take(m)
        for name, inner in (m.get("from") or {}).items():
            if name in self._behind and self._behind[name]._take(inner):
                more = True
        for side in self._sides():
            while side._files(self.file):
                more = True
        return more

    def file(self, id):
        """A file of the hub, as bytes. Its name says what is in it, so what came is checked."""
        status, data = _ask(self._host, self._port, f"{self._path}/{id}", self._context)
        if status != 200 or hashlib.new("md5", data, usedforsecurity=False).hexdigest() != id[1:]:
            raise OSError(f"no such file ({status})" if status != 200 else "the file is not whole")
        return data

    # ---- connected: a WebSocket, as little of it as a device needs ----
    def _connect(self):
        key = base64.b64encode(os.urandom(16)).decode()
        try:
            sock = _open(self._host, self._port, self._context)
            sock.sendall((f"GET {self._path} HTTP/1.1\r\nHost: {self._host}:{self._port}\r\nUser-Agent: {NAME}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                          f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
            status, headers, rest = _head(sock)
        except (OSError, ValueError) as e:
            self.problem = f"no connection ({e})"
            return self._drop(0)
        if status != 101 or headers.get("sec-websocket-accept") != base64.b64encode(hashlib.sha1(key.encode() + _GUID).digest()).decode():
            sock.close()
            self.problem = {404: "refused: is the key right?", 503: "today's allowance is used up"}.get(status, "refused")
            self._drop(status)
            if headers.get("retry-after", "").isdigit():  # the server said how long to stay away
                self._next_try = time.monotonic() + int(headers["retry-after"])
            elif status in _BEFORE:  # it was Cloudflare that answered, not the hub: an hour, not a minute
                self.problem, self._next_try = _BEFORE[status], time.monotonic() + 3600
            return
        sock.settimeout(0)
        self._sock, self._buf, self._piece, self._back, self.problem = sock, rest, None, 1, ""
        self._since = time.monotonic()
        self._log("connected")
        for side in self._sides():
            side._again()
        self._beat()

    def _frame(self, opcode, payload):
        mask = os.urandom(4)  # a client must mask what it sends
        n = len(payload)
        head = bytes([0x80 | opcode]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n) if n < 65536 else bytes([0x80 | 127]) + struct.pack(">Q", n))
        data = head + mask + bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
        try:
            self._sock.settimeout(10)
            self._sock.sendall(data)
            self._sock.settimeout(0)
        except OSError:
            self._drop(1006)

    def _beat(self):
        self._beat_at = time.monotonic()
        for side in self._sides():
            side._look()
        self._say()

    def _say(self):
        self._sent_at, self._awaiting, self._soon = time.monotonic(), True, False
        self._frame(0x1, self._compose())

    def _drop(self, code):
        """The line is gone. Come back later each time, and never all devices at the same moment."""
        if self._sock:
            try:
                self._sock.close()
            except OSError:
                pass
        self._sock, self._awaiting, self.closed = None, False, code
        # 4000: the hub keeps one line for a key, the newest, and another came. If that is a second device with the same
        # key, to come back at once would cut that one off in turn, and so on for ever: stay away a minute, and twice
        # as long each time. A line that held for an hour before it was taken begins anew.
        if code == 4000:
            self._taken = 60 if time.monotonic() - self._since > 3600 else min(self._taken * 2 or 60, 3600)
            self._back, self.problem = self._taken, "another device has the same key"
        wait = self._back * (0.5 + random.random())
        self._back = min(self._back * 2, 300)
        self._next_try = time.monotonic() + wait
        self._log("line dropped", code, "back in", round(wait), "s")

    def _read(self):
        try:
            more = self._sock.recv(65536)
        except (ssl.SSLWantReadError, BlockingIOError):
            return
        except OSError:
            return self._drop(1006)
        if not more:
            return self._drop(1006)
        self._buf += more
        while self._sock and len(self._buf) >= 2:
            b0, b1 = self._buf[0], self._buf[1]
            n, at = b1 & 0x7F, 2
            if n == 126:
                if len(self._buf) < 4:
                    return
                n, at = struct.unpack(">H", self._buf[2:4])[0], 4
            elif n == 127:
                if len(self._buf) < 10:
                    return
                n, at = struct.unpack(">Q", self._buf[2:10])[0], 10
            if n > 1 << 20:
                return self._drop(1009)
            masked = b1 & 0x80
            if len(self._buf) < at + (4 if masked else 0) + n:
                return
            if masked:
                mask, at = self._buf[at:at + 4], at + 4
                payload = bytes(b ^ mask[i & 3] for i, b in enumerate(self._buf[at:at + n]))
            else:
                payload = self._buf[at:at + n]
            self._buf = self._buf[at + n:]
            op = b0 & 0x0F
            if op == 0x9:
                self._frame(0xA, payload)
            elif op == 0x8:
                self._drop(struct.unpack(">H", payload[:2])[0] if len(payload) >= 2 else 1005)
            elif op in (0x0, 0x1, 0x2):
                self._piece = payload if op else (self._piece or b"") + payload
                if b0 & 0x80:  # the last piece
                    try:
                        m = json.loads(self._piece)
                    except ValueError:
                        m = None
                    self._piece = None
                    if self._hear(m):
                        self._soon = True

    def loop(self):
        """Connected: reads what came, sends when it is time, comes back after a drop. Call it often; it does not wait."""
        if not self._stays:
            raise RuntimeError("loop() is for a wss:// address; with https://, call visit()")
        now = time.monotonic()
        if not self._sock:
            if now >= self._next_try:
                self._connect()
            return
        self._read()
        if not self._sock:
            return
        # Every message is answered. If the answer does not come, the line is dead even if nobody said so.
        if self._awaiting and now - self._sent_at > PATIENCE:
            self.problem = "no answer"
            return self._drop(1006)
        if now - self._beat_at >= self.every:
            self._beat()
        elif self._soon:
            self._say()

    def close(self):
        if self._sock:
            try:
                self._sock.settimeout(2)
                self._sock.sendall(bytes([0x88, 0x82, 0, 0, 0, 0, 0x03, 0xE8]))  # close, 1000
                self._sock.close()
            except OSError:
                pass
            self._sock = None

    # ---- now and then: one HTTP request, and the line is closed again ----
    def visit(self):
        """Measures, sends, and takes the answer. True if the hub answered."""
        if self._stays:
            raise RuntimeError("visit() is for an https:// address; with wss://, call loop()")
        self.problem = ""
        for side in self._sides():
            side._look()
        for again in range(20):  # more than once only to report a Command as done, or when there is more than one message holds
            status, m = _post(self._host, self._port, self._path, self._context, self._compose())
            self.wait = self.every
            if status == 200:
                more = self._hear(m)
                self.wait = self.every
                if not more:
                    return True
                continue
            for side in self._sides():
                side._again()
            if status == 503:  # the day's allowance is used up: the hub says how long to stay away
                self.wait, self.problem = max(self.every, int((m or {}).get("retry") or 3600)), "today's allowance is used up"
            elif status in _BEFORE and not (m or {}).get("retry"):  # it was Cloudflare that answered, not the hub
                self.wait, self.problem = max(self.every, 3600), _BEFORE[status]
            elif status:
                self.wait, self.problem = max(self.every, int((m or {}).get("retry") or 0)), "refused: is the key right?" if status == 404 else "refused"
            else:
                self.problem = "no answer"
            return again > 0
        return True

    def run(self):
        """Forever, by whichever road the address says."""
        while True:
            if self._stays:
                self.loop()
                time.sleep(0.05)
            else:
                self.visit()
                time.sleep(self.wait)


class Listener(Device):
    """A trial: a program of one's own that hears what changes in a place, instead of asking again and again. The key is
    one for a program (not a device's), and may be one that only looks.

        listener = Listener("wss://<address>/<key>")
        listener.on_all(lambda devices: ...)     # everything, as it is now: at the start, and again after every gap
        listener.on_change(lambda m: ...)        # {device, dataset, name, t, v}, {device, state} or {device, online}
        listener.run()                           # until the key is changed; or call loop() often from your own loop

    What happens while the line is down does not reach it: so each time the line is open, everything is read once, and
    what came in between is told after it. Each opening uses two requests of the day; listening uses none."""

    def __init__(self, address, log=None, context=None, ping=50):
        super().__init__(address.rstrip("/"), log, context)
        if not self._stays:
            raise ValueError("a listener stays connected: wss://<address>/<key>")
        self._from, self._path = self._path + "/devices", self._path + "/live"
        self._all, self._change, self._read_on = (lambda devices: None), (lambda m: None), None
        self.every = ping  # "ping" is answered by Cloudflare itself: it wakes nothing, and is not billed
        self.ended = False  # the key was changed or taken away: it does not come back

    def on_all(self, fn):
        self._all = fn
        return fn

    def on_change(self, fn):
        self._change = fn
        return fn

    def _beat(self):
        self._beat_at = time.monotonic()
        self._say()
        if self._sock and self._read_on is not self._sock:  # a new line: what comes on it waits there until this is told
            self._back = self._later
            status, answer = self._read_all()
            if status != 200:
                self.problem = "could not read"
                self._drop(4001 if status == 404 else 0)
                self._next_try = max(self._next_try, time.monotonic() + int(answer.get("retry") or 0))
                return
            self._read_on, self._back = self._sock, 1
            self._own("on_all", self._all, answer["devices"])
            self._sent_at = time.monotonic()  # reading took a while; the answer to "ping" lies there already

    def _connect(self):
        self._later = self._back  # opening the line alone does not count as well: everything must have been read
        super()._connect()
        # Refused: the key may have been changed while no line was open (or too many listen already): ask in plain HTTP.
        if not self._sock and not self.ended and self.closed == 404 and self._read_all()[0] == 404:
            self._drop(4001)

    def _read_all(self):
        status, data = _ask(self._host, self._port, self._from, self._context)
        try:
            answer = json.loads(data)
        except ValueError:
            answer = None
        return (status, answer) if isinstance(answer, dict) else (0 if status == 200 else status, {})

    def _say(self):
        if not self._awaiting:  # counted from the first one that was not answered
            self._sent_at = time.monotonic()
        self._awaiting, self._soon = True, False
        self._frame(0x1, b"ping")

    def _drop(self, code):
        super()._drop(code)
        if code == 4001:
            self.ended, self.problem = True, "the key is not good any more"

    def _hear(self, m):
        self._awaiting = False
        if isinstance(m, dict):
            self._own("on_change", self._change, m)
        return False

    def loop(self):
        if not self.ended:
            super().loop()

    def run(self):
        while not self.ended:
            self.loop()
            time.sleep(0.05)


def join(address, chip, name=None, context=None):
    """A device that has no key of its own yet, with a key that lets many join. chip: something that stays the same for
    this very device (a serial number). Returns {"key": …}: keep the key; with "wait", a person still has to say yes.
    Or None: not let in."""
    secure, _, host, port, path = _parts(address)
    status, answer = _post(host, port, path, context or (ssl.create_default_context() if secure else None), json.dumps({"chip": chip, "name": name}).encode())
    return answer if status == 200 else None


# ---- a little HTTP ----
def _parts(address):
    scheme, _, rest = address.partition("://")
    if scheme not in ("wss", "ws", "https", "http") or "/" not in rest:
        raise ValueError("the address is wss://<address>/<key> or https://<address>/<key>")
    host, _, path = rest.partition("/")
    host, _, port = host.partition(":")
    secure = scheme in ("wss", "https")
    return secure, scheme in ("wss", "ws"), host, int(port or (443 if secure else 80)), "/" + path


def _open(host, port, context):
    s = socket.create_connection((host, port), timeout=10)
    return context.wrap_socket(s, server_hostname=host) if context else s


def _head(sock):
    """The status and the headers of an answer, and whatever was read past them."""
    data = b""
    while b"\r\n\r\n" not in data:
        more = sock.recv(4096)
        if not more:
            raise OSError("no answer")
        data += more
        if len(data) > 16384:
            raise OSError("the answer's headers are too long")
    head, _, rest = data.partition(b"\r\n\r\n")
    lines = head.decode("latin-1").split("\r\n")
    status = int(lines[0].split(" ")[1]) if lines[0].startswith("HTTP/1.") else 0
    return status, {k.strip().lower(): v.strip() for k, _, v in (l.partition(":") for l in lines[1:])}, rest


def _ask(host, port, path, context, body=None):
    """One request: a GET, or a POST if there is a body. (0, b"") when nobody answered."""
    about = "" if body is None else f"Content-Type: application/json\r\nContent-Length: {len(body)}\r\n"
    try:
        sock = _open(host, port, context)
        try:
            sock.settimeout(PATIENCE)
            sock.sendall(f"{'GET' if body is None else 'POST'} {path} HTTP/1.1\r\nHost: {host}:{port}\r\nUser-Agent: {NAME}\r\n{about}Connection: close\r\n\r\n".encode() + (body or b""))
            status, headers, data = _head(sock)
            chunked = headers.get("transfer-encoding", "").lower() == "chunked"
            while not (chunked and data.endswith(b"0\r\n\r\n")) and not ("content-length" in headers and len(data) >= int(headers["content-length"])):
                more = sock.recv(65536)
                if not more:
                    break
                data += more
        finally:
            sock.close()
        if chunked:
            out = b""
            while data:
                size, _, data = data.partition(b"\r\n")
                n = int(size.split(b";")[0] or b"0", 16)
                if not n:
                    break
                out, data = out + data[:n], data[n + 2:]
            data = out
    except (OSError, ValueError):
        return 0, b""
    return status, data


def _post(host, port, path, context, body):
    """(0, None) when nobody answered."""
    status, data = _ask(host, port, path, context, body)
    try:
        answer = json.loads(data)
        return status, answer if isinstance(answer, dict) else None
    except ValueError:
        return status, None
