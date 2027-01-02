"""The library of HubShip for Python 3.9 or later. One file, nothing but the standard library.

    from hubship import Device

    device = Device("https://<address>/<connection>", id="desk-pc")

    @device.on_settings
    def settings(s): ...              # always all of them: replace what you had

    @device.on_command("beep")
    def beep(args): return True       # once, even if it arrives twice. False, or an error: it failed

    device.controls(settings={"light": {"type": "switch"}, "level": {"min": 0, "max": 100}})  # what can be moved, for the console
    device.start()                                  # first say what receives, then start
    device.send("climate", {"temp": 23.5})          # a record. Held, with its time, until HubShip has it
    device.change({"light": "off"})                 # it was changed here: only what changed
    device.report({"light": "off", "interval": 60}) # this is how it is now: all of it
    device.sync()                                   # True once all has been sent and received; False if it did not work
    device.stop()

start() works in the background, and keeps the program running until stop(). What receives is called from one
background thread, one thing after the other. A program that runs now and then does not start(): it calls send() and
sync(), and ends.

Options besides url and id: model, version (shown on the page of the device), keep (where the device's own URL is kept:
the path of a file, or False for nowhere), hold (the most records held while there is no connection), log (called with
words when something happens; the URLs are never in them).

    from hubship import App

    app = App("https://<address>/<API key>")        # the other side: a program that looks and moves, for example a test
    app.set("desk-pc", {"light": "on"})
    app.wait_state("desk-pc", {"light": "on"}, timeout=30)

How a device speaks: it asks the connection URL for a URL of its own, and opens a WebSocket there. One message at a time
goes out, and nothing is let go of before its answer is in. See docs/guide/protocol.md of HubShip.
"""
import base64
import hashlib
import json
import os
import random
import select
import socket
import ssl
import struct
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

__all__ = ["App", "Device"]
NAME = "HubShip-python/0.0.0"  # without a name of its own, Cloudflare may turn a program away (its error 1010)
PATIENCE, QUIET, AT_ONCE, REMEMBERED = 20, 45, 200, 200  # seconds for an answer; seconds of silence before asking; records in a message; Commands remembered


class _Trouble(Exception):
    def __init__(self, words, wait=None, refused=False):
        super().__init__(words)
        self.wait, self.refused = wait, refused


def _copy(value):
    return json.loads(json.dumps(value))


def _when(text):
    """Seconds since 1970, or None. Python before 3.11 does not know "Z", nor fractions that are not 3 or 6 digits long."""
    try:
        text = text.replace("Z", "+00:00")
        at = datetime.fromisoformat(text)
        return (at if at.tzinfo else at.replace(tzinfo=timezone.utc)).timestamp()
    except (AttributeError, TypeError, ValueError):
        return None


def _http(url, body=None, timeout=PATIENCE):
    """The status and the text of the answer. OSError if there was none."""
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(url, data, {"User-Agent": NAME, **({} if data is None else {"Content-Type": "application/json"})})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as r:  # the certificate is checked: that is how Python is set
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        with e:
            return e.code, e.read().decode("utf-8", "replace")


class Device:
    def __init__(self, url, id=None, model=None, version=None, keep=None, hold=100_000, log=None, hurry=1):
        parts = urllib.parse.urlsplit(url or "")
        if parts.scheme not in ("http", "https") or not parts.hostname or len(parts.path) < 2:
            raise ValueError("url: the connection URL, https://<address>/<connection>")
        self._url, self._id, self._model, self._version = url, None if id is None else str(id), model, version
        self._log, self._hold, self._hurry = log or (lambda words: None), hold, hurry  # hurry: for tests, everything that waits waits so many times shorter
        self._lock = threading.Condition(threading.RLock())
        self._own, self._own_since, self._refused, self._failures, self._ahead = None, 0, 0, 0, None  # _ahead: the clock of HubShip, less time.monotonic()
        self._records, self._stamped, self._done, self._change, self._report, self._reported = [], {}, [], {}, None, None
        self._n, self._flying, self._flying_at, self._flying_can = 0, None, 0, None
        self._on_settings, self._handlers, self._settings, self._given, self._inbox, self._seen = None, {}, None, None, [], {}
        self._can, self._told, self._controls = None, None, None  # what can be moved, as text; what HubShip was told of it ("": something, but not on this URL)
        self._run, self._ready, self._working, self._short, self._hurried, self._failed = None, False, False, False, False, 0
        self._threads, self._wake = [], None
        #: Records given up because there was no more room, or because HubShip said that they are not records.
        self.dropped = 0
        self._file = None
        if id is not None and keep is not False:
            self._file = Path(keep) if keep else Path.home() / ".hubship" / (hashlib.sha256(f"{url} {id}".encode()).hexdigest()[:16] + ".json")
            try:
                kept = json.loads(self._file.read_text())
                # Another model or version than last time: connect anew, so that HubShip hears of it.
                if kept.get("model") == model and kept.get("version") == version:
                    self._own = kept.get("url")
                self._told = kept.get("told")
                self._seen = {n: ok is True for n, ok in kept.get("seen", [])}  # one that never came to its end failed
            except (OSError, ValueError, AttributeError, TypeError):
                pass

    # ---- what the program says ----
    def on_settings(self, fn):
        self._on_settings = fn
        return fn

    def on_command(self, name, fn=None):
        if fn is None:  # as a decorator: @device.on_command("beep")
            return lambda f: self.on_command(name, f)
        self._handlers[name] = fn
        self._describe()
        return fn

    def controls(self, settings=None, commands=None):
        """What can be moved, and how: the console shows it as switches, sliders and buttons. Every Command that is received
        here (on_command) is a button by itself; named here as well, it gets values to fill in, or none at all with None."""
        self._controls = _copy({"settings": settings or {}, "commands": commands or {}})
        self._describe()

    def _describe(self):
        said = self._controls or {"settings": {}, "commands": {}}
        with self._lock:
            self._can = json.dumps({**said, "commands": {**{n: {} for n in self._handlers}, **said["commands"]}}) if self._controls or self._handlers else None
        self._poke()

    @property
    def connected(self):
        """True while the line is open and HubShip has answered on it."""
        return self._ready

    @property
    def held(self):
        """Records HubShip does not have yet."""
        return len(self._records)

    def send(self, channel, data):
        if not channel or not isinstance(channel, str):
            raise ValueError("send(channel, record)")
        full = False
        with self._lock:
            self._records.append({"channel": channel, "data": _copy(data), "at": time.monotonic()})
            if len(self._records) > self._hold:
                going = [id(r) for r in (self._flying or {}).get("records", [])]  # what is on its way may have arrived
                del self._records[next(i for i, r in enumerate(self._records) if id(r) not in going)]
                self.dropped += 1
                full = True
        if full:
            self._log(f"no more room: {self.dropped} records dropped so far")
        self._poke()

    def change(self, items):
        with self._lock:
            self._change.update(_copy(items))
            if self._given is not None:
                self._given = self._over(self._given)  # what comes from HubShip from now on is compared with this
        self._poke()

    def report(self, state):
        with self._lock:
            self._report = _copy(state)
        self._poke()

    def start(self):
        with self._lock:
            if self._run:
                return self
            run = self._run = object()
            pair = self._wake = socket.socketpair()
            for end in pair:
                end.setblocking(False)
            self._threads = [threading.Thread(target=self._cycle, args=(run, pair[0]), name="hubship"), threading.Thread(target=self._work, args=(run,), name="hubship-calls")]
            for t in self._threads:
                t.start()
        return self

    def stop(self):
        with self._lock:
            threads, self._threads, self._run = self._threads, [], None
            self._lock.notify_all()
            self._poke()
        for t in threads:
            if t is not threading.current_thread():
                t.join(PATIENCE + 5)

    def sync(self, timeout=30):
        """Sends what there is, takes in what there is for this device, and waits for both. Also without start()."""
        with self._lock:
            alone, before = not self._run, self._failed
            if alone:
                self.start()
            elif self._short:  # only the network: try now
                self._hurried = True
                self._lock.notify_all()
            self._lock.wait_for(lambda: self._idle() or self._failed != before or not self._run, timeout)
            ok = self._idle()
        if alone:
            self.stop()
        return ok

    def _idle(self):
        return self._ready and not self._flying and not self._working and not self._inbox and self._settings is None and self._next() is None

    def _poke(self):
        """The thread with the line looks again."""
        with self._lock:
            if self._wake:
                try:
                    self._wake[1].send(b"!")
                except OSError:  # it has been told so often that it cannot have missed it, or it is over
                    pass

    # ---- connecting ----
    def _cycle(self, run, ear):
        try:
            while self._run is run:
                wait, self._short, served, began = None, True, False, time.monotonic()  # short: only the network, so it may be tried earlier when somebody asks
                try:
                    if not self._own:
                        self._connect()
                    if self._run is not run:
                        return
                    served = self._line(run, ear)
                    if self._run is not run:
                        return
                    if not served:
                        self._take(self._ask(self._own))  # a line that does not open does not say why: this does
                    self._failures = 0 if served and time.monotonic() - began > 30 else self._failures + 1
                except _Trouble as e:
                    self._failures += 1
                    self._log(str(e))
                    wait = e.wait
                    if e.refused:  # at once the first time, then after 1, 2, 4 … minutes. A URL that worked for ten minutes begins anew
                        if time.monotonic() - self._own_since > 600:
                            self._refused = 0
                        self._own = None
                        self._save()
                        self._refused += 1
                        if self._refused == 1:
                            continue
                        wait = min(60 * 2 ** (self._refused - 2), 3600) * (1 + random.random() / 4)
                    self._short = wait is None
                if wait is None:
                    wait = min(2 ** min(self._failures - 1, 9), 300) * (0.5 + random.random() / 2)  # never all devices at the same moment
                self._log(f"again in {int(wait) + 1} s")
                with self._lock:
                    if not served:
                        self._failed += 1
                        self._lock.notify_all()
                    self._hurried = False
                    self._lock.wait_for(lambda: self._run is not run or (self._hurried and self._short), wait / self._hurry)
                    self._short = False
        finally:
            with self._lock:
                for end in (ear, *(self._wake if self._wake and self._wake[0] is ear else ())):
                    end.close()
                if self._wake and self._wake[0] is ear:
                    self._wake = None

    def _ask(self, url, body=None):
        try:
            status, text = _http(url, body, PATIENCE / self._hurry)
        except (OSError, ValueError) as e:
            raise _Trouble(f"cannot reach HubShip ({type(getattr(e, 'reason', e)).__name__})") from None
        try:
            m = json.loads(text)
        except ValueError:
            m = None
        if status == 200 and isinstance(m, dict):
            return m
        # Cloudflare may answer before HubShip is asked, and then not in JSON. Neither of these gets better in a minute.
        if m is None and status in (403, 429):
            raise _Trouble("what is free for today is used up (Cloudflare 1027)" if status == 429 else "Cloudflare did not let this program in (1010)", 3600 * (1 + random.random()))
        if status in (404, 405):  # 405: not even the beginning of the URL is known
            raise _Trouble(f"the {'connection' if body else 'own'} URL was refused ({status})", refused=True)
        raise _Trouble("what answered is not HubShip" if status == 200 else f"HubShip answered {status}")

    def _connect(self):
        m = self._ask(self._url, {k: v for k, v in (("id", self._id), ("model", self._model), ("version", self._version)) if v is not None})
        if not isinstance(m.get("url"), str):
            raise _Trouble("what answered is not HubShip")
        self._own, self._own_since = m["url"], time.monotonic()
        if self._told is not None:
            self._told = ""
        self._save()
        self._log("connected, and received a URL of its own")
        self._take(m)

    def _line(self, run, ear):
        """Opens the line, and comes back when it is gone. True if HubShip spoke on it."""
        served, patience, quiet = False, PATIENCE / self._hurry, QUIET / self._hurry
        try:
            line = _Line(self._own, patience)
        except (OSError, ValueError):
            return False
        try:
            began = heard = time.monotonic()
            asked = None
            while self._run is run:
                # A line can be dead without a word. After a while of silence, ask. Whatever is not answered in time: it is dead.
                now = time.monotonic()
                since = min([t for t in (None if served else began, self._flying_at if self._flying else None, asked) if t is not None], default=None)
                if since is not None and now - since > patience:
                    self._log("no answer on the line")
                    return served
                if served and asked is None and now - heard > quiet:
                    asked = now
                    line.send("ping")
                if not line.waiting():
                    until = since + patience if since is not None else heard + quiet
                    ready, _, _ = select.select([line.sock, ear], [], [], max(0, until - time.monotonic()) + 0.01)
                    if ear in ready:
                        try:
                            ear.recv(4096)
                        except BlockingIOError:
                            pass
                    if line.sock in ready:
                        line.read()
                for text in line.texts():
                    heard, asked = time.monotonic(), None
                    try:
                        m = json.loads(text)
                    except ValueError:
                        continue  # "pong"
                    if not isinstance(m, dict):
                        continue
                    with self._lock:
                        if not served:
                            served = self._ready = True
                            self._reported = None
                            self._log("the line is open")
                        self._take(m)
                        if self._flying and m.get("n") == self._n and not self._answered(m):
                            return served
                        self._lock.notify_all()
                if served:
                    self._say(line)
            return served
        except (OSError, ValueError) as e:
            if served:
                self._log(f"the line dropped ({e})")
            return served
        finally:
            with self._lock:
                self._ready, self._flying = False, None
            line.close()

    # ---- what goes out ----
    def _next(self):
        """The next message, or None if all has been said."""
        m = {}
        if self._done:
            m["done"] = list(self._done)
        if self._change:
            m["change"] = dict(self._change)
        if self._report is not None and self._report != self._reported:
            m["state"] = self._report
        if self._can != self._told:
            m["controls"] = json.loads(self._can or "{}")
        if m:
            return m
        if not self._records:
            return None
        channel = self._records[0]["channel"]
        return {"channel": channel, "records": [r for r in self._records if r["channel"] == channel][:AT_ONCE]}

    def _say(self, line):
        with self._lock:
            m = None if self._flying else self._next()
            if m is None:
                return
            self._n += 1
            out = {"n": self._n, **m}
            if "records" in m:
                # A record gets its time once, and keeps it: sent a second time, it is still the same record.
                for r in m["records"]:
                    if "time" not in r:
                        t = self._stamped[r["channel"]] = max(round((r["at"] + self._ahead) * 1000), self._stamped.get(r["channel"], 0) + 1)
                        r["time"] = datetime.fromtimestamp(t // 1000, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S") + f".{t % 1000:03d}Z"
                out["records"] = [{"time": r["time"], "data": r["data"]} for r in m["records"]]
            self._flying, self._flying_at, self._flying_can = m, time.monotonic(), self._can
        line.send(json.dumps(out, ensure_ascii=False, separators=(",", ":")))

    def _answered(self, m):
        """False: it is held, and goes out on the next line."""
        f, self._flying, status = self._flying, None, m.get("status", 200)
        if status >= 500 or status == 429:
            self._log(f"HubShip answered {status}")
            return False
        if status != 200:
            self._log(f"HubShip did not take it: {m.get('error', status)}")
            self.dropped += len(f.get("records", ()))
        sent = {id(r) for r in f.get("records", ())}
        if sent:
            self._records = [r for r in self._records if id(r) not in sent]
        del self._done[:len(f.get("done", ()))]
        for k, v in f.get("change", {}).items():
            if k in self._change and self._change[k] == v:
                del self._change[k]
        if "state" in f:
            self._reported = f["state"]
        if "controls" in f:
            self._told = self._flying_can
            self._save()
        return True

    # ---- what comes in ----
    def _over(self, settings):
        """What was changed here and is still on its way will be the later one: it counts."""
        return {k: v for k, v in {**settings, **self._change}.items() if v is not None}

    def _take(self, m):
        with self._lock:
            at = _when(m.get("time"))
            if at is not None:
                self._ahead = at - time.monotonic()
            elif self._ahead is None:
                self._ahead = time.time() - time.monotonic()
            if isinstance(m.get("settings"), dict):
                all = self._over(m["settings"])
                self._settings = None if all == self._given else all
            for c in m.get("commands") or ():
                if any(x["id"] == c["id"] for x in self._inbox) or self._seen.get(c["id"], 0) is None:  # None: it is being carried out
                    continue
                if c["id"] in self._seen:  # done before: only say so
                    if not any(d["id"] == c["id"] for d in self._done):
                        self._done.append({"id": c["id"], "ok": self._seen[c["id"]]})
                    continue
                self._inbox.append(c)
            self._lock.notify_all()

    def _work(self, run):
        """Hands over what came, one thing after the other: the settings first."""
        while True:
            with self._lock:
                self._working = False
                self._lock.notify_all()
                self._lock.wait_for(lambda: self._run is not run or self._settings is not None or self._inbox)
                if self._run is not run:
                    return
                self._working = True
                settings = command = None
                if self._settings is not None:
                    settings = self._given = self._over(self._settings)
                    self._settings = None
                else:
                    command = self._inbox.pop(0)
                    expires = _when(command.get("expires"))
                    if expires is not None and expires < time.monotonic() + self._ahead:
                        continue  # too late to mean anything
                    self._seen[command["id"]] = None
                    while len(self._seen) > REMEMBERED:
                        del self._seen[next(iter(self._seen))]
                    self._save()  # written down first: a Command that ends this program is not carried out again
            if settings is not None:
                if self._on_settings:
                    try:
                        self._on_settings(_copy(settings))
                    except Exception as e:
                        self._log(f"on_settings: {e!r}")
                continue
            ok, fn = False, self._handlers.get(command.get("name"))
            if fn is None:
                self._log(f"no such Command here: {command.get('name')}")
            else:
                try:
                    ok = fn(command.get("args") or {}) is not False
                except Exception as e:
                    self._log(f"{command['name']}: {e!r}")
            with self._lock:
                self._seen[command["id"]] = ok
                self._save()
                self._done.append({"id": command["id"], "ok": ok})
                self._poke()

    def _save(self):
        """Where the device's own URL survives a restart. Whoever can read it can speak as this device."""
        if not self._file:
            return
        with self._lock:
            try:
                self._file.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
                new = self._file.with_name(self._file.name + ".new")
                with open(os.open(new, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f:
                    json.dump({"url": self._own, "model": self._model, "version": self._version, "told": self._told, "seen": list(self._seen.items())}, f)
                os.replace(new, self._file)
            except OSError:
                pass  # then it connects anew next time


class _Line:
    """A WebSocket, as much of it as is needed here."""

    def __init__(self, url, patience):
        u = urllib.parse.urlsplit(url)
        secure, host = u.scheme == "https", u.hostname
        self.sock = socket.create_connection((host, u.port or (443 if secure else 80)), patience)
        try:
            self.sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            if secure:
                self.sock = ssl.create_default_context().wrap_socket(self.sock, server_hostname=host)  # the certificate is checked
            key = base64.b64encode(os.urandom(16)).decode()
            self.sock.sendall((f"GET {u.path} HTTP/1.1\r\nHost: {u.netloc}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nUser-Agent: {NAME}\r\n"
                               f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
            self._in, self._parts = b"", b""
            while b"\r\n\r\n" not in self._in:
                self.read()
            head, self._in = self._in.split(b"\r\n\r\n", 1)
            accept = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest())
            if b" 101 " not in head.split(b"\r\n")[0] + b" " or accept not in head:
                raise ValueError("no WebSocket here")
        except BaseException:
            self.sock.close()
            raise

    def waiting(self):
        return isinstance(self.sock, ssl.SSLSocket) and self.sock.pending() > 0 and (self.read() or True)

    def read(self):
        data = self.sock.recv(65536)
        if not data:
            raise ConnectionError("closed")
        self._in += data

    def texts(self):
        """Every whole text that has come."""
        while len(self._in) >= 2:
            first, size, at = self._in[0], self._in[1] & 127, 2
            if size == 126:
                size, at = struct.unpack(">H", self._in[2:4])[0] if len(self._in) >= 4 else 1 << 62, 4
            elif size == 127:
                size, at = struct.unpack(">Q", self._in[2:10])[0] if len(self._in) >= 10 else 1 << 62, 10
            if len(self._in) < at + size:
                return
            data, self._in = self._in[at:at + size], self._in[at + size:]
            kind = first & 15
            if kind == 8:
                raise ConnectionError(f"closed, {struct.unpack('>H', data[:2])[0]}" if size >= 2 else "closed")
            if kind == 9:
                self._frame(10, data)
            elif kind < 3:
                self._parts += data
                if first & 128:
                    data, self._parts = self._parts, b""
                    yield data.decode("utf-8", "replace")

    def send(self, text):
        self._frame(1, text.encode())

    def _frame(self, kind, data):
        n, mask = len(data), os.urandom(4)
        head = bytes([128 | kind]) + (bytes([128 | n]) if n < 126 else b"\xfe" + struct.pack(">H", n) if n < 65536 else b"\xff" + struct.pack(">Q", n))
        pad = (mask * (n // 4 + 1))[:n]
        self.sock.sendall(head + mask + (int.from_bytes(data, "big") ^ int.from_bytes(pad, "big")).to_bytes(n, "big"))

    def close(self):
        try:
            self.sock.settimeout(1)
            self._frame(8, struct.pack(">H", 1000))
        except (OSError, ValueError):
            pass
        self.sock.close()


class App:
    """A program of your own that looks and moves, with an API key. A device is named by its ID or its identifier."""

    def __init__(self, url):
        self._url = url.rstrip("/")

    def _call(self, path, body=None):
        status, text = _http(path if path.startswith("http") else f"{self._url}/{path}", body)
        try:
            m = json.loads(text)
        except ValueError:
            m = None
        if status != 200 or m is None:
            why = {404: "no such thing, or the API key is not right", 405: "the URL of the API key is not right", 403: "this API key may not do that", 429: "more than the limit of a day"}.get(status)
            raise RuntimeError(f"HubShip answered {status}" + (f" ({m['error']})" if isinstance(m, dict) and m.get("error") else f" ({why})" if why else ""))
        return m

    def devices(self):
        return self._call("devices")["devices"]

    def device(self, device):
        return self._call("devices/" + urllib.parse.quote(device, safe=""))

    def records(self, channel, hours=1):
        """The records of the last hours, oldest first."""
        found, at = [], f"channels/{urllib.parse.quote(channel, safe='')}?hours={hours}"
        while at:
            m = self._call(at)
            found += m["records"]
            at = m.get("next")
        return found

    def set(self, device, settings):
        """Only the items to change."""
        self._call("settings", {"to": device, "set": settings})

    def command(self, device, name, args=None, timeout=60):
        """Sends a Command, and waits for what became of it: True (it worked), False (it failed), None (timed out)."""
        number, end = self._call("commands", {"to": device, "name": name, "args": args or {}, "timeout": timeout})["id"], time.monotonic() + timeout + 5
        while time.monotonic() < end:
            result = self._call(f"commands/{number}")["result"]
            if result:
                return {"succeeded": True, "failed": False}.get(result)
            time.sleep(0.5)
        return None

    def wait_state(self, device, state, timeout=30):
        """Waits until the device reports that it is so. Items that are not named do not matter. TimeoutError if it does not come."""
        end = time.monotonic() + timeout
        while True:
            now = self.device(device).get("state") or {}
            if all(k in now and now[k] == v for k, v in state.items()):
                return now
            if time.monotonic() >= end:
                raise TimeoutError(f"{device} did not become {state} in {timeout} s. The last it reported: {now}")
            time.sleep(0.5)
