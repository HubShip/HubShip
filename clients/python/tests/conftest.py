"""The place the library talks to: the stand-in (test/stand-in.mjs of this repository). Every test starts its own."""
import json
import subprocess
import time
import urllib.request
from pathlib import Path

import pytest

from hubship import App, Device

ROOT = Path(__file__).resolve().parents[3]


class Stand:
    def __init__(self, *args):
        self.node = subprocess.Popen(["node", str(ROOT / "test" / "stand-in.mjs"), *args], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        self.urls = json.loads(self.node.stdout.readline())
        self.devices, self.app = [], App(self.urls["api"])

    def make(self, id, **more):
        log = []
        d = Device(self.urls["connect"], id, **{"keep": False, "hurry": 10, "log": log.append, **more})
        d.words = log
        self.devices.append(d)
        return d

    def tell(self, **command):
        urllib.request.urlopen(urllib.request.Request(self.urls["test"], json.dumps(command).encode()), timeout=10).close()

    def seen(self):
        with urllib.request.urlopen(self.urls["test"], timeout=10) as r:
            return json.load(r)

    def device(self, id):
        return next(d for d in self.seen()["devices"] if d["identifier"] == id)

    def rows(self, channel):
        return self.seen()["channels"].get(channel, [])

    def temps(self, channel):
        return [r["data"]["temp"] for r in self.rows(channel)]


def until(fn, seconds=10):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if fn():
            return True
        time.sleep(0.03)
    return False


@pytest.fixture
def s():
    stand = Stand()
    yield stand
    for d in stand.devices:
        d.stop()
    stand.node.stdin.close()
    stand.node.wait(timeout=20)
    for d in stand.devices:
        assert not [w for w in d.words if "http" in w or any(u.rsplit("/", 1)[1] in w for u in stand.urls.values() if isinstance(u, str))], "a URL in the log"
