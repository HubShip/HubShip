"""The Python library against the product on this machine, by both roads.  uv run pytest"""
import json
import os
import time

import pytest
from hubship import Device, Listener, join

NS = "namespaces/main/"


@pytest.fixture
def add(stage):
    def _(name, **more):
        made = stage.call(NS + "devices", {"name": name, **more})
        return made["id"], made.get("key")
    return _


def spin(device, seconds, until=lambda: False):
    end = time.monotonic() + seconds
    while time.monotonic() < end and not until():
        device.loop()
        time.sleep(0.02)


def values(stage, id):
    set_ = stage.call(NS + "devices/" + id)["dataset"]
    return [p[1] for p in stage.call(f"{NS}datasets/{set_}/points?name=temp")["points"]]


def dressed(address):
    ran, wanted, log = [], [], []
    device = Device(address, log=lambda *a: log.append(" ".join(map(str, a))))
    device.on_desired(wanted.append)

    @device.on_command("open")
    def _(args):
        ran.append(args)
        return "opened"

    device.state({"fw": "2"})
    device.measured({"temp": 20})
    device.event("boot", {"why": "power"})
    return device, ran, wanted, log


def ordered(stage, id):
    stage.call(NS + "desired", {"to": id, "set": {"led": "on", "every": 1}})
    return stage.call(NS + "commands", {"to": id, "name": "open", "args": {"sec": 2}})["id"]


def seen(stage, id, first, second, ran):
    view = stage.call(NS + "devices/" + id)
    assert ran == [{"sec": 2}], "once"
    assert view["state"] == {"fw": "2"}
    results = {c["id"]: c.get("result") for c in view["commands"]}
    assert (results[first], results[second]) == ('"opened"', '"no such command"')
    boots = [e for e in view["events"] if e["type"] == "boot"]
    assert [e["data"] for e in boots] == [{"why": "power"}]
    assert values(stage, id) == [20, 21]


def test_connected(stage, add):
    id, key = add("connected")
    first = ordered(stage, id)
    device, ran, wanted, log = dressed(f"{stage.ws}/{key}")
    spin(device, 5, lambda: ran and not device._events)
    assert device.connected and device.every == 1 and wanted[0] == {"led": "on"}
    device.measured({"temp": 21})
    second = stage.call(NS + "commands", {"to": id, "name": "nothing-like-it"})["id"]
    stage.call(NS + "desired", {"to": id, "set": {"led": "off"}})
    started = time.monotonic()
    spin(device, 5, lambda: wanted[-1] == {"led": "off"})
    assert time.monotonic() - started < 0.9, "told at once, not at the next beat"
    spin(device, 2)
    seen(stage, id, first, second, ran)

    # The owner gives it a new key: the line is cut, and the old key is refused from then on.
    stage.call(f"{NS}devices/{id}/key", {})
    spin(device, 5, lambda: device.problem == "refused: is the key right?")
    assert device.problem == "refused: is the key right?" and any(l.startswith("line dropped 4001") for l in log), log
    device.close()


def test_another_line_comes_with_the_same_key(stage, add):
    """The one that was cut stays away, and does not cut the other off in turn."""
    id, key = add("twin")
    one, two = Device(f"{stage.ws}/{key}"), Device(f"{stage.ws}/{key}")
    spin(one, 10, lambda: one.connected)
    spin(two, 10, lambda: two.connected)
    spin(one, 10, lambda: one.closed == 4000)
    assert (one.closed, one.problem) == (4000, "another device has the same key")
    assert 25 < one._next_try - time.monotonic() < 95
    end = time.monotonic() + 3
    while time.monotonic() < end:
        one.loop()
        two.loop()
        time.sleep(0.02)
    assert two.connected and not one.connected
    two.close()


def test_what_was_asked_for_is_told_at_once(stage, add):
    """A device that makes itself what was asked for says so without waiting for its pace (a minute, here)."""
    id, key = add("follows")
    led = lambda: stage.call(NS + "devices/" + id).get("state", {}).get("led")
    device = Device(f"{stage.ws}/{key}")
    device.on_desired(lambda want: device.state({"led": want.get("led", "off")}))
    device.state({"led": "off"})
    spin(device, 10, lambda: device.connected)
    spin(device, 2)
    assert led() == "off"
    stage.call(NS + "desired", {"to": id, "set": {"led": "on"}})
    spin(device, 5)
    assert led() == "on"
    device.close()


def test_now_and_then_and_over_a_pause_of_the_program(stage, add):
    id, key = add("now and then")
    first = ordered(stage, id)
    device, ran, wanted, _ = dressed(f"{stage.http}/{key}")
    assert device.visit() and (device.every, device.wait) == (1, 1) and wanted[0] == {"led": "on"}
    second = stage.call(NS + "commands", {"to": id, "name": "nothing-like-it"})["id"]
    device.measured({"temp": 21})
    assert device.visit()
    seen(stage, id, first, second, ran)

    # It could not get through, and the program ended. The next one goes on where it was.
    device._port = 9
    device.measured({"temp": 22})
    device.event("late")
    assert not device.visit() and device.problem == "no answer"
    kept = json.loads(json.dumps(device.saved()))
    time.sleep(1)
    after = Device(f"{stage.http}/{key}")
    after.restore(kept)
    after.measured({"temp": 23})
    assert after.visit()
    assert values(stage, id) == [20, 21, 22, 23]
    late = next(e for e in stage.call(NS + "devices/" + id)["events"] if e["type"] == "late")
    assert time.time() - late["at"] >= 1, "it is told when it happened, not when it got through"

    stage.call(f"{NS}devices/{id}/key", {})
    assert not after.visit() and after.problem == "refused: is the key right?"


def test_a_relay_speaks_for_those_behind_it(stage, add):
    relay, key = add("relay")
    device = Device(f"{stage.http}/{key}")
    c1, opened = device.behind("c1"), []
    c1.on_command("open", opened.append)
    c1.on_measure(lambda: {"temp": 5})
    c1.state({"door": "closed"})
    assert device.visit()
    child = next(d for d in stage.call(NS + "devices")["devices"] if d["via"] == relay)
    assert child["waiting"], "listed, and waiting for a yes"
    stage.call(f"{NS}devices/{child['id']}/approve", {})
    assert device.visit()
    stage.call(NS + "commands", {"to": child["id"], "name": "open", "args": 7})
    assert device.visit()
    view = stage.call(NS + "devices/" + child["id"])
    assert opened == [7] and view["commands"][0]["done"] and view["state"] == {"door": "closed"}
    assert set(values(stage, child["id"])) == {5}


def test_joining(stage):
    made = stage.call(NS + "joining", {"many": 1, "hours": 1, "tags": ["new"]})
    got = join(f"{stage.http}/{made['key']}", "serial-1", "the new one")
    assert Device(f"{stage.http}/{got['key']}").visit()
    assert join(f"{stage.http}/{made['key']}", "serial-2") is None, "one was let in, not two"
    assert [d["name"] for d in stage.call(NS + "devices")["devices"] if d["tags"] == ["new"]] == ["the new one"]


def test_a_mistake_in_the_program_does_not_take_the_line_down(stage, add):
    id, key = add("clumsy")
    ordered(stage, id)
    device, log = Device(f"{stage.http}/{key}", log=lambda *a: log.append(a[0])), []
    device.on_desired(lambda want: 1 / 0)
    device.on_measure(lambda: [][1])
    device.on_command("open", lambda args: 1 / 0)
    assert device.visit()
    assert stage.call(NS + "devices/" + id)["commands"][0]["result"] == '"failed: division by zero"' and set(log) == {"measure", "desired"}


@pytest.mark.parametrize("road", ["ws", "http"])
def test_a_file_it_should_have(stage, add, road):
    id, key = add("wall " + road)
    data = os.urandom(200_000)
    name = stage.file(NS, "winter.png", data)
    stage.call(NS + "desired", {"to": id, "set": {"image": name, "sound": name, "other": "x"}})
    got, log = [], []
    device = Device(f"{getattr(stage, road)}/{key}", log=lambda *a: log.append(a))
    device.on_file("image", got.append)
    device.on_file("sound", lambda data: 1 / 0)
    device.on_file("other", got.append)
    if road == "ws":
        spin(device, 15, lambda: got and not device._awaiting and not device._soon)
        device.close()
    else:
        assert device.visit() and device.visit()
    assert got == [data], "once, and whole"
    assert stage.call(NS + "devices/" + id)["state"] == {"image": name}, "what went wrong is not said to be there"
    assert [a[:2] for a in log if a[0] == "file"] == [("file", "sound")], "and is not tried again at once"
    with pytest.raises(OSError):
        device.file("x" + "0" * 32)


def test_cloudflare_answers_before_the_hub():
    """The free requests of the day are used up (1027), or the client is not let in (1010): Cloudflare answers, not the
    hub, and not in the hub's words. The device stays away for an hour, and says what it is. Never seen for real: the
    answers here are what Cloudflare's pages describe."""
    import http.server
    import threading

    said, answer = [], [429, b"error code: 1027"]

    class Front(http.server.BaseHTTPRequestHandler):
        def _any(self):
            said.append(self.headers.get("User-Agent"))
            self.rfile.read(int(self.headers.get("Content-Length") or 0))
            self.send_response(answer[0])
            self.send_header("Content-Length", str(len(answer[1])))
            self.end_headers()
            self.wfile.write(answer[1])
        do_GET = do_POST = _any

        def log_message(self, *a):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Front)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        at = f"127.0.0.1:{server.server_address[1]}/some-key"
        visits = Device(f"http://{at}")
        visits.visit()
        assert (visits.wait, visits.problem) == (3600, "the free requests of the day are used up (Cloudflare 1027)")
        assert said[0] == "HubShip-python/0.0.0", "it says what it is"
        line = Device(f"ws://{at}")
        spin(line, 5, lambda: line.problem)
        assert line.problem == "the free requests of the day are used up (Cloudflare 1027)"
        assert 3500 < line._next_try - time.monotonic() <= 3600, "the line is left alone for an hour"
        answer[:] = [403, b"error code: 1010"]
        shut = Device(f"http://{at}")
        shut.visit()
        assert (shut.wait, shut.problem) == (3600, "Cloudflare did not let this client in (1010)")
        answer[:] = [429, json.dumps({"error": "slow down", "retry": 90}).encode()]  # the hub's own: as long as it says
        told = Device(f"http://{at}")
        told.visit()
        assert (told.wait, told.problem) == (90, "refused")
    finally:
        server.shutdown()


def test_a_program_that_listens(stage, add):
    id, key = add("heard")
    app = stage.call(NS + "apps", {"name": "wall"})
    got, log = [], []
    listener = Listener(f"{stage.ws}/{app['key']}", log=lambda *a: log.append(" ".join(map(str, a))), ping=0.5)
    listener.on_all(lambda devices: got.append([d["id"] for d in devices]))

    @listener.on_change
    def _(m):
        got.append(m)
        if m.get("v") == 2:
            raise ValueError("mine")

    def temps():
        return [m["v"] for m in got if isinstance(m, dict) and m.get("name") == "temp" and m["device"] == id]

    spin(listener, 10, lambda: got)
    assert id in got[0], "everything first"
    visitor = Device(f"{stage.http}/{key}")
    for v in (1, 2, 3):
        visitor.measured({"temp": v})
        visitor.state({"v": v})
        assert visitor.visit()
        spin(listener, 5, lambda: temps()[-1:] == [v])
    assert temps() == [1, 2, 3]
    assert any(m.get("state") == {"v": 3} for m in got[1:])
    assert any("mine" in line for line in log), "a mistake in the program is told, and the line stays"
    spin(listener, 2)
    assert log.count("connected") == 1, "quiet, and still the same line"

    # The line breaks: it comes back by itself, and everything is read again before what is new.
    listener._sock.close()
    spin(listener, 15, lambda: len([g for g in got if isinstance(g, list)]) == 2)
    assert len([g for g in got if isinstance(g, list)]) == 2

    stage.call(f"{NS}apps/{app['id']}/key", {})  # the key is changed: it ends, and does not come back
    spin(listener, 10, lambda: listener.ended)
    assert listener.ended and listener.closed == 4001
    listener.run()

    late = Listener(f"{stage.ws}/{app['key']}")  # the key was changed while no line was open
    spin(late, 10, lambda: late.ended)
    assert late.ended


@pytest.mark.parametrize("road", ["ws", "http"])
def test_it_says_what_can_be_operated_and_says_it_again_when_that_changes(stage, add, road):
    """A trial (core/src/place/controls.js)."""
    id, key = add("says what it can do " + road)
    stage.call(NS + "desired", {"to": id, "set": {"every": 1}})
    device = Device(f"{stage.ws if road == 'ws' else stage.http}/{key}")
    both = [{"name": "pull", "kind": "command"}, {"name": "commit", "kind": "command", "args": [{"name": "message", "type": "text"}]}]
    device.can(both)
    listed = lambda: sorted(c["name"] + " " + c["from"] for c in stage.call(NS + "devices/" + id)["controls"])
    tell = (lambda n: spin(device, 10, lambda: len(listed()) == n)) if road == "ws" else (lambda n: device.visit())
    tell(2)
    assert listed() == ["commit device", "pull device"]
    device.can(both[:1])
    tell(1)
    assert listed() == ["pull device"]
    if road == "ws":
        device.close()
