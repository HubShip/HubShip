"""The hub the sketch talks to: the one-Object hub of check 20, started by stage.mjs."""
import json
import subprocess
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent


class Stage:
    def __init__(self, mode):
        self.node = subprocess.Popen(["node", str(HERE / "stage.mjs"), mode], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        first = json.loads(self.node.stdout.readline() or "{}")
        assert first.get("ready"), "the hub did not start"
        self.http = first["http"]

    def __call__(self, call, **args):
        self.node.stdin.write(json.dumps({"call": call, **args}) + "\n")
        self.node.stdin.flush()
        return json.loads(self.node.stdout.readline())

    def close(self):
        self.node.stdin.close()
        self.node.wait(timeout=30)


@pytest.fixture(scope="session")
def stage(request):
    s = Stage("lan" if "esp32" in str(request.config.getoption("--profile") or "") else "local")
    yield s
    s.close()
