# Tell by mail, and act on mail

Send notifications by mail, and let a mail that arrives start an Automation. That also connects equipment that **can only report by mail**, such as a power supply or a printer.

If you do not use mail, you do not need this page.

## What it takes

**A domain of your own** (such as `example.com`), placed at Cloudflare. The free plan is enough.

| What you want | Which domain |
|---|---|
| To send | A domain you already use for mail is fine. With a subdomain such as `iot.example.com` it does not get in the way of your mail |
| To receive | **A domain that is not used for mail.** Even if you receive on a subdomain only, receiving for the whole domain switches to Cloudflare |

Moving a domain in use to Cloudflare means copying all its settings, for the website and for mail. Whatever is missed stops working. **We advise a domain you do not use, or a new one.**

Without a domain, [something close is possible](#without-a-domain).

## 1. Make it able to send

Two things on the pages of Cloudflare:

1. Under "Email Service" > "Email Sending", onboard the domain to send from (for example `iot.example.com`).
2. Under "Email Routing" > "Destination addresses", add **the address of each person who is to be told**. They get a mail to confirm it, and open the link in it.

On the free plan, mail reaches only the addresses that finished step 2.

Then, in HubShip:

1. In "Settings", under "Mail", enter the address of this HubShip (for example `hubship@iot.example.com`).
2. Under "Notifications", make a destination, choose "Mail" as the way to deliver, and enter the addresses.
3. Press "Send a test".

If it does not work, the reason is shown right there. After that, choose this destination in the "Notify" action of an Automation.

## 2. Make it able to receive

Done once, under "Email Routing" at Cloudflare:

1. Onboard the domain. To receive on a subdomain, add it under "Settings" > "Subdomains".
2. Under "Settings", switch on "Subaddressing".
3. Under "Routing rules", make a rule that gives mail to the address of this HubShip (`hubship@iot.example.com`) to the Worker of HubShip.

It takes about a minute until the rule works.

## 3. Act on a mail

As the trigger of an Automation, choose "A mail arrived". When you save, you see **an address for this Automation only**, such as `hubship+k7m2…@iot.example.com`. Enter it in the equipment as the address to send to.

An example: keep and pass on the news of a power cut.

| Field | What to enter |
|---|---|
| Trigger | "A mail arrived". Only from `ups@example.com` |
| Check | `subject` contains "power" |
| Action | Notify `{subject}`. Write `{"what": "{subject}"}` into the channel `power` |

These four can be used:

| Name | What it is |
|---|---|
| `from` | The address of the sender |
| `name` | The name of the sender |
| `subject` | The subject |
| `text` | What the mail says, as plain text. Attached files are not read |

**We advise you to fill in "Only from".** Left empty, anybody who knows the address can start the Automation. Filled in, a mail with a forged sender is refused, too. Whether a sender is real is decided by what Cloudflare found.

A mail that was refused is listed in the history of the Automation.

## Without a domain

### Tell only yourself by mail

Use a service that sends mail, such as [Resend](https://resend.com), with "call outside". Without a domain, Resend sends **only to your own address, the one you signed up with**. It is meant for trying things out, so add another way to be told of what matters.

1. Sign up at Resend and make an API key.
2. In "Settings" of HubShip, put the key into a secret named `RESEND`, and allow the host `api.resend.com`.
3. As the action of an Automation, choose "call outside" and enter:

| Field | What to enter |
|---|---|
| URL | `https://api.resend.com/emails` |
| Headers | `{"Authorization": "Bearer {secret.RESEND}"}` |

The body:

```json
{
  "from": "onboarding@resend.dev",
  "to": "you@example.com",
  "subject": "Hot",
  "text": "{device} is at {temp} degrees"
}
```

### Act on a mail that came to Gmail

Let [Apps Script](https://developers.google.com/apps-script) of Google look every five minutes.

1. In HubShip, make an Automation with the trigger "A Webhook was received", and copy the URL.
2. In Apps Script, make a new project, paste this, and change the URL and what to look for.

```js
const HUBSHIP = 'https://…';                       // the URL of the Webhook
const SEARCH = 'from:ups@example.com is:unread';   // written as in the search of Gmail

function check() {
  for (const thread of GmailApp.search(SEARCH, 0, 10)) {
    for (const mail of thread.getMessages().filter((m) => m.isUnread())) {
      const body = { from: mail.getFrom(), subject: mail.getSubject(), text: mail.getPlainBody() };
      UrlFetchApp.fetch(HUBSHIP, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body) });
      mail.markRead();                             // so that the same one is not sent twice
    }
  }
}
```

3. Under "Triggers", let `check` run "Time-driven", every 5 minutes.

In the check, `subject` and `text` are used in the same way as with the mail trigger.

## When it does not work

| What you see | Where to look |
|---|---|
| "this address is not verified at Cloudflare" | Was it added under "Destination addresses"? Was the link in the mail opened? |
| "not set up for sending at Cloudflare" | Is the part after `@` of the address of HubShip the domain that you onboarded under "Email Sending"? |
| It was sent, but did not arrive | The spam folder |
| The mail comes back with "Address does not exist" | Has a minute passed since you made the rule? Is "Subaddressing" on? Is the address copied correctly, and the Automation on? |
| The history says "A mail was refused" | Does the sender fit "Only from"? Does the equipment send through the proper server of that domain? |

---

Related: [Let it run by itself](automation.md) / [Automation examples](recipes.md)
