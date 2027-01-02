"""Runs what ../run.mjs asks for on a real board, and writes down what the board said of it."""
import json
import os


def test_logger(dut):
    dut.expect_exact("READY", timeout=60)
    dut.write(f"connect {os.environ['LOG_CONNECT']} {os.environ['LOG_DEVICE']}\n")
    assert dut.expect(r"CONNECTED (\d+) (\d+)", timeout=60).group(1) == b"200"
    with open(os.environ["LOG_OUT"], "w") as out:
        for what in json.loads(os.environ["LOG_RUNS"]):
            dut.write(f"run {what}\n")
            seconds = int(what.split()[3])
            said = dut.expect(r"RESULT (\{[^\n]*\})|Rebooting", timeout=seconds + 90).group(1)
            assert said, "the board started anew"
            result = json.loads(said)
            out.write(json.dumps({"what": what, **result}) + "\n")
            out.flush()
