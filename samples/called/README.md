# Example: a program that a Workflow calls

[日本語](README.ja.md)

An example for writing the other side of a Workflow's `call` yourself. It is one file ([src/index.js](src/index.js)) and does the three things that matter.

1. **Only the Workflow gets in.** A long random text both sides know (`TOKEN`) is checked.
2. **Even if the same Step arrives twice, it acts once.** If the answer is lost on the way, the same `Idempotency-Key` arrives again.
3. **How it answers decides what comes next.** Anything in the 200s means "done". The 500s, 429 and 408 are tried again later. Anything else ends it there.

## How to use it

1. Make a long random text for `TOKEN`. Give it to this program with `npx wrangler secret put TOKEN`.
2. Install it: `npx wrangler deploy`. Change `name` in `wrangler.jsonc` to a name nobody can guess first.
3. On the screen of the product, under "Everything", "Other services", allow the host of this program (`….workers.dev`) and store the same random text as the Secret `called_token`.
4. Write this into a Step of the Workflow:

```json
{ "call": { "url": "https://<host>/", "headers": { "Authorization": "Bearer {{secret.called_token}}" }, "body": { "text": "{{value}}" } } }
```

If it should also read how the devices are, make a key that can only look on the page "This place", and put its address (up to just before `/devices`) into `PLACE`.

It can be called from another Worker in the same Cloudflare account, too (checked on an account: chapter 8 of [check 13](../../docs/research/check-13-core-on-account.ja.md), Japanese).
