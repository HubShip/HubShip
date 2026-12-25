"""The place the client talks to: the product on this machine, started by test/stage.mjs of this repository."""
import base64
import json
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]


class Stage:
    def __init__(self):
        self.node = subprocess.Popen(["node", str(ROOT / "test" / "stage.mjs"), "local"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, cwd=ROOT, env=__import__("os").environ | {"STAGE_PORT": "8897"})
        first = json.loads(self.node.stdout.readline() or "{}")
        assert first.get("ready"), "the product did not start"
        self.http, self.ws = first["http"], first["ws"]

    def call(self, path, body=None, expect=200):
        self.node.stdin.write(json.dumps({"path": path} | ({} if body is None else {"body": body})) + "\n")
        self.node.stdin.flush()
        answer = json.loads(self.node.stdout.readline())
        assert answer["status"] == expect, (path, answer)
        return answer["data"]

    def file(self, ns, name, data):
        self.node.stdin.write(json.dumps({"path": f"{ns}files?name={name}", "bytes": base64.b64encode(data).decode()}) + "\n")
        self.node.stdin.flush()
        answer = json.loads(self.node.stdout.readline())
        assert answer["status"] == 200, answer
        return answer["data"]["id"]


@pytest.fixture(scope="session")
def stage():
    s = Stage()
    yield s
    s.node.stdin.close()
    s.node.wait(timeout=60)
