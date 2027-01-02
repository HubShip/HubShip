# 43: how many rows a view reads

What [check 43](../../docs/research/check-43-where-to-process.ja.md) counted. Nothing of Cloudflare's is used; `core/` is copied, and only the copy is made to tell its counts.

```sh
python3 experiments/43-rows-read/prepare.py /tmp/rows   # a folder that does not exist yet
cd /tmp/rows
node rows.mjs         # 5 devices, a record a minute, 30 days: rows read by each view, and by each way of asking
node open-page.mjs    # the dashboard in Chrome: opened, opened again, left open for a minute
```
