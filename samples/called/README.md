# Example: a program that an Automation calls

[日本語](README.ja.md)

An example for writing the other side of the action "Call outside" yourself. It is one file ([src/index.js](src/index.js)) and does the three things that matter.

1. **Only the Automation gets in.** A long random text both sides know (`TOKEN`) is checked.
2. **Even if the same call arrives twice, it acts once.** If the answer is lost on the way, the same `Idempotency-Key` arrives again.
3. **How it answers decides what comes next.** Anything in the 200s means "done". The 500s, 429 and 408 are tried again later. Anything else ends it there.

## How to use it

1. Make a long random text for `TOKEN`, and give it to this program with `npx wrangler secret put TOKEN`.
2. Change `name` in `wrangler.jsonc` to a name nobody can guess, and place it with `npx wrangler deploy`.
3. In the settings of HubShip, add the host of this program (`….workers.dev`) to "Hosts that may be called", and put the same random text into "Secrets" under the name `called_token`.
4. Fill in the action "Call outside" of the Automation:

| Field | What goes in |
|---|---|
| URL | `https://<host>/` |
| Headers | `{"Authorization": "Bearer {secret.called_token}"}` |
| Body | `{"text": "{temp}"}` |

If it should also read how the devices are, make an API key that can only look, and give the program `https://<address>/<API key>` with `npx wrangler secret put HUBSHIP`.
