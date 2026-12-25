"""Values with "how long ago" and running numbers, from a board that sleeps, to the one-Object hub.

uv run pytest board                                    on this machine (host-arduino-core)
uv run --env-file .env pytest board --profile esp32    a real board, with real deep sleep (see .env.example)
"""
import re
import time

NAP = 60  # seconds of deep sleep: long enough to see how far off the board's sleeping clock is


def test_board(dut, stage, request):
    board = "esp32" in str(request.config.getoption("--profile") or "")
    dut.expect_exact("ADDRESS?", timeout=90)
    key = stage("add", name="gauge")["key"]
    dut.write(f"begin {stage.http}/{key}\n")
    dut.expect_exact("BEGIN")
    took, started = [], time.time()

    def take(v):
        dut.write(f"take {v}\n")
        dut.expect(re.compile(rb"TOOK (\d+)"), timeout=5)
        took.append((v, time.time()))

    def send(word="send"):
        dut.write(f"{word}\n")
        return dut.expect(re.compile(rb"(SENT ok=1 visits=(\d+) held=0|DEAF 1 held=(\d+))"), timeout=60)

    def there():
        return stage("read", store="gauge.v", **{"from": started - 100, "to": time.time() + 100})

    def right(within):
        got = there()
        assert [p[1] for p in got] == [v for v, _ in took], "each one once, in order"
        off = [p[0] - t for p, (_, t) in zip(got, took)]
        assert max(map(abs, off)) < within, off
        return off

    # Gathered over a few seconds, sent at once: each at its own time, by a clock nobody has set.
    for v in range(1, 6):
        take(v)
        time.sleep(1.5)
    assert there() == []
    send()
    right(1.6)  # whole seconds are kept, and the hub rounds down

    # The answer is lost: the same ones go again, with one more. Nothing comes in twice.
    take(6), take(7)
    send("deaf")
    take(8)
    send()
    right(1.6)

    # Deep sleep between measuring and sending: the values are still there, and still at their times.
    nap = NAP if board else 3
    take(9)
    dut.write(f"sleep {nap}\n")
    dut.expect_exact("SLEEP")
    asleep = time.time()
    dut.expect_exact("AWAKE", timeout=nap + 30)
    slept = time.time() - asleep
    take(10)
    send()
    off = right(3)
    print(f"\nNAP asked {nap} s, seen from here {slept:.2f} s; before the nap {off[-2]:+.2f} s, after it {off[-1]:+.2f} s")

    # More than it can hold: the oldest are given up, and the hub takes the rest in spite of the hole.
    dut.write("fill 70\n")
    dut.expect_exact("FILLED held=64 lost=6")
    send()
    assert [p[1] for p in there()][len(took):] == [1000 + i for i in range(6, 70)]

    # The battery is taken out: the numbers start again, and are not mistaken for old ones.
    n = len(there())
    dut.write("forget\n")
    dut.expect_exact("FORGOT")
    take(11)
    send()
    assert len(there()) == n + 1 and there()[-1][1] == 11
