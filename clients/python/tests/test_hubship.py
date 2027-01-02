"""The Python library against the stand-in: everything docs/guide/library.md and docs/guide/test.md promise.

uv run pytest -n 6
"""
import os
import re
import stat
import subprocess
import sys
import time
from datetime import datetime

import pytest
from conftest import Stand, until

from hubship import _when


def waits(d):
    return [int(w.split()[2]) for w in d.words if w.startswith("again in")]


def test_send_settings_commands_change_report(s):
    d, settings, ran = s.make("all", model="pc", version="1.0"), [], []
    d.on_settings(settings.append)

    @d.on_command("beep")
    def beep(args):
        time.sleep(0.02)
        ran.append(args)

    d.on_command("no", lambda args: False)
    d.on_command("bad", lambda args: 1 / 0)
    d.start()
    d.send("all", {"temp": 1, "where": "居間"})
    d.send("all", {"temp": 2})
    assert until(lambda: len(s.rows("all")) == 2) and settings == [{}]
    assert s.rows("all")[0]["data"] == {"temp": 1, "where": "居間"}
    s.app.set("all", {"light": "on", "interval": 60})
    s.app.set("all", {"light": "off"})
    assert until(lambda: settings[-1] == {"light": "off", "interval": 60})
    assert [s.app.command("all", name, {"n": 1}) for name in ("beep", "no", "bad", "unknown")] == [True, False, False, False]
    assert ran == [{"n": 1}]
    d.change({"light": "on"})
    d.report({"light": "on", "interval": 60})
    assert d.sync()
    v = s.device("all")
    assert (v["settings"], v["state"], v["model"], v["version"], v["urls"]) == ({"light": "on", "interval": 60}, {"light": "on", "interval": 60}, "pc", "1.0", 1)
    assert sum(a.startswith("HubShip-python/") for a in s.seen()["agents"]) >= 2


def test_refused(s):
    d = s.make("refused", hurry=40).start()
    d.send("refused", {"temp": 1})
    assert d.sync()
    s.tell(revoke="refused")
    d.send("refused", {"temp": 2})
    assert until(lambda: s.temps("refused") == [1, 2]) and s.device("refused")["urls"] == 2
    s.tell(refuse=2)
    s.tell(revoke="refused")
    d.send("refused", {"temp": 3})
    assert until(lambda: s.temps("refused") == [1, 2, 3], 40), d.words
    minutes = [w for w in waits(d) if w >= 60]
    assert 60 <= minutes[0] <= 76 and 120 <= minutes[1] <= 151, d.words


def test_away(s):
    d, at = s.make("away", hold=5).start(), []
    assert d.sync()
    s.tell(down=True)
    for i in range(1, 8):
        d.send("away", {"temp": i})
        at.append(time.time())
        time.sleep(0.15)
    assert until(lambda: len(waits(d)) >= 5)
    assert (d.held, d.dropped, d.connected) == (5, 2, False)
    s.tell(down=False)
    assert d.sync() and s.temps("away") == [3, 4, 5, 6, 7]
    for r, t in zip(s.rows("away"), at[2:]):
        assert abs(_when(r["time"]) - t) < 0.1


def test_answer_lost(s):
    d = s.make("lost").start()
    assert d.sync()
    s.tell(forget=1)
    d.send("lost", {"temp": 1})
    d.send("lost", {"temp": 2})
    assert until(lambda: d.held == 0) and sorted(s.temps("lost")) == [1, 2]
    assert [r for r in s.rows("lost") if r.get("replaced")]  # it did arrive twice


def test_many(s):
    d = s.make("many").start()
    for i in range(1000):
        d.send("many", {"temp": i, "text": "x" * (i % 300)})
    assert d.sync() and s.temps("many") == list(range(1000))


def test_command_once(s, tmp_path):
    ran, keep = [], tmp_path / "twice.json"
    d = s.make("twice", keep=keep)
    d.on_command("beep", ran.append)
    assert d.start().sync() and s.app.command("twice", "beep")
    s.tell(again="twice")
    assert until(lambda: len(s.device("twice")["done"]) == 2)
    d.stop()
    e = s.make("twice", keep=keep)
    e.on_command("beep", ran.append)
    assert e.start().sync()
    s.tell(again="twice")
    assert until(lambda: len(s.device("twice")["done"]) == 3)
    assert ran == [{}] and all(x["ok"] for x in s.device("twice")["done"])
    e.stop()
    s.app._call("commands", {"to": "twice", "name": "beep", "timeout": 0.05})  # it is away, and comes too late
    time.sleep(0.1)
    assert e.start().sync()
    s.tell(again="twice")
    time.sleep(0.2)
    assert ran == [{}]


def test_kept(s, tmp_path):
    keep = tmp_path / "deep" / "kept.json"
    assert s.make("kept", keep=keep, version="1").sync()
    assert stat.S_IMODE(os.stat(keep).st_mode) == 0o600 or os.name == "nt"
    b = s.make("kept", keep=keep, version="1")
    b.send("kept", {"temp": 1})
    assert b.sync() and s.device("kept")["urls"] == 1
    assert s.make("kept", keep=keep, version="2").sync()
    assert (s.device("kept")["urls"], s.device("kept")["version"]) == (2, "2")


def test_silent(s):
    d = s.make("silent", hurry=30).start()
    assert d.sync()
    time.sleep(4)
    assert d.connected and not [w for w in d.words if "dropped" in w or "no answer" in w], d.words
    s.tell(mute=True)
    d.send("silent", {"temp": 1})
    assert until(lambda: "no answer on the line" in d.words)
    s.tell(mute=False)
    assert until(lambda: len(s.rows("silent")) == 1)


def test_changed_on_both_sides(s):
    d, got = s.make("both"), []
    d.on_settings(lambda x: got.append(x.get("light")))
    assert d.start().sync()
    s.app.set("both", {"light": "on"})
    assert until(lambda: got[-1] == "on")
    d.change({"light": "off"})
    assert d.sync()
    time.sleep(0.1)
    assert "off" not in got  # it did that itself
    s.app.set("both", {"light": "on"})
    assert until(lambda: got.count("on") == 2)


def test_sync(s):
    d = s.make("sync")
    d.send("sync", {"temp": 1})
    s.tell(down=True)
    began = time.monotonic()
    assert d.sync() is False and time.monotonic() - began < 3
    s.tell(down=False)
    assert d.held == 1 and d.sync() is True and s.temps("sync") == [1] and not d.connected


def run(s, code, **env):
    return subprocess.run([sys.executable, "-c", code], env={**os.environ, **env, "U": s.urls["connect"], "PYTHONPATH": "."}, timeout=20, capture_output=True, text=True)


def test_programs_end(s):
    """One that syncs once ends by itself; one that starts goes on, so what was sent last is not lost."""
    r = run(s, "import os; from hubship import Device; d = Device(os.environ['U'], 'once', keep=False); d.send('once', {'temp': 1}); raise SystemExit(0 if d.sync() else 1)")
    assert r.returncode == 0, r.stderr
    r = run(s, "import os, threading; from hubship import Device; d = Device(os.environ['U'], 'on', keep=False); d.on_command('end', lambda a: threading.Timer(.3, d.stop).start()); d.start(); d.send('once', {'temp': 2}); threading.Timer(.5, lambda: (d.sync(), d.stop())).start()")
    assert r.returncode == 0 and s.temps("once") == [1, 2], r.stderr


def test_cloudflare_answers(s):
    d = s.make("full", hurry=1)
    s.tell(answer={"status": 429, "body": "error code: 1027"})
    d.start()
    assert until(lambda: waits(d)) and 3600 <= waits(d)[0] <= 7201
    began = time.monotonic()
    d.stop()
    assert time.monotonic() - began < 2


def test_certificate(tmp_path):
    """Somebody else answers, with a certificate nobody has vouched for: no word about the device is said. With one that is vouched for, it works."""
    s = Stand("--tls")
    try:
        d = s.make("liar")
        assert s.urls["connect"].startswith("https://") and d.sync() is False
        assert re.search("cannot reach HubShip .*SSL", " ".join(d.words)), d.words
        (tmp_path / "cert").write_text(s.urls["cert"])
        r = run(s, "import os; from hubship import Device; d = Device(os.environ['U'], 'tls', keep=False, log=print); [d.send('tls', {'temp': i, 'x': 'y' * 200}) for i in range(500)]; raise SystemExit(0 if d.sync() else 1)", SSL_CERT_FILE=str(tmp_path / "cert"))
        assert r.returncode == 0, r.stdout + r.stderr
    finally:
        s.node.stdin.close()
        s.node.wait(timeout=20)


def test_the_guide(s):
    """The pretend device and the test of docs/guide/test.md, as they stand there."""
    d = s.make("test-light")
    d.on_settings(lambda x: d.report({"light": x.get("light", "off")}))
    d.start()
    assert d.sync()
    for light in ("off", "on"):
        s.app.set("test-light", {"light": light})
        s.app.wait_state("test-light", {"light": light}, timeout=10)
    with pytest.raises(TimeoutError, match="'light': 'on'"):
        s.app.wait_state("test-light", {"light": "blue"}, timeout=1)
    for i in range(250):
        d.send("list", {"temp": i})
    assert d.sync() and [r["data"]["temp"] for r in s.app.records("list")] == list(range(250))
    with pytest.raises(RuntimeError, match="404"):
        s.app.set("nobody", {"light": "on"})


def test_time():
    assert _when("2027-01-01T09:00:00.000+09:00") == _when("2027-01-01T00:00:00Z") == datetime.fromisoformat("2027-01-01T00:00:00+00:00").timestamp()
    assert _when(None) is None and _when("yesterday") is None


def test_what_can_be_moved(s, tmp_path):
    keep, light = tmp_path / "moved.json", {"light": {"type": "switch"}}

    def lamp():
        d = s.make("moved", keep=keep)
        for name in ("beep", "turn", "test"):
            d.on_command(name, lambda args: None)
        d.controls(settings=light, commands={"turn": {"args": {"to": {"min": 0, "max": 180}}}, "test": None})
        return d

    assert lamp().sync() and lamp().sync()  # told once
    d = s.device("moved")
    assert (d["controls"], d["said"]) == ({"settings": light, "commands": {"beep": {}, "turn": {"args": {"to": {"min": 0, "max": 180}}}, "test": None}}, 1)
    s.tell(revoke="moved")
    again = lamp()
    assert until(again.sync) and s.device("moved")["said"] == 2  # and anew on a new URL

    other = s.make("moved", keep=keep)
    other.on_command("beep", lambda args: None)
    assert other.sync() and s.device("moved")["controls"] == {"settings": {}, "commands": {"beep": {}}}
    assert s.make("moved", keep=keep).sync() and s.device("moved")["controls"] == {}
    assert s.make("plain").sync() and "said" not in s.device("plain")  # a device that only measures says nothing of it
