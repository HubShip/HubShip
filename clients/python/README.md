# hubship (Python)

Connects a program to your own [HubShip](https://github.com/HubShip/HubShip) as a device (`Device`), and lets a program look and move with an API key (`App`). For Python 3.9 or later. One file, standard library only.

```python
from hubship import Device

device = Device("https://<address>/<connection>", id="desk-pc")

@device.on_settings
def settings(s):
    print("light", s.get("light"))

device.start()
device.send("climate", {"temp": 23.5})
```

How to use it: [The library](https://github.com/HubShip/HubShip/blob/main/docs/guide/library.md), [Test a device automatically](https://github.com/HubShip/HubShip/blob/main/docs/guide/test.md). All calls and options are at the top of [hubship.py](hubship.py).

Tests: `uv run pytest -n 4` in this folder.
