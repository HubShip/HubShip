# 💰 Tell by mail, and act on mail

Send notifications by mail, and let a mail that arrives start an Automation. That also connects equipment that **can only report by mail**, such as a power supply or a printer.

> 💰 **An extra that costs money.** It takes a domain of your own, and a domain has a yearly fee. At Cloudflare, the free plan is enough. If you do not use mail, you do not need this page.

| | Where | What you do |
|---|---|---|
| 1 | The pages of Cloudflare | Have a domain ready |
| 2 | The pages of Cloudflare, and HubShip | Make it able to send |
| 3 | The pages of Cloudflare | Make it able to receive |
| 4 | HubShip | Let a mail start an Automation |

To send only: 1 and 2. To receive only: 1, 3 and 4. Steps 1 to 3 are done once.

## 1. Have a domain ready (at Cloudflare)

**We advise you to get a new domain just for HubShip.** Below it is called `example.com`.

1. Under "Domains" at Cloudflare, buy a domain. You can also connect one bought elsewhere.
2. Wait until it is in the list as "Active".

We advise against a domain you already use.

| With a domain in use | |
|---|---|
| Moving it from another company | All its settings have to be copied, for the website and for mail. Whatever is missed stops working |
| To receive | Even if you receive on a subdomain only, receiving mail for the whole domain switches to Cloudflare. **Your present mail stops arriving** |
| To send only | With a subdomain such as `iot.example.com` it does not get in the way of your mail |

Without a domain, [something close is possible](#6-without-a-domain).

## 2. Make it able to send

**At Cloudflare** (in "Email Service")

1. Under "Email Sending", onboard the domain.
2. Under "Email Routing" > "Destination addresses", add **the address of each person who is to be told**. They get a mail to confirm it, and open the link in it.

On the free plan, mail reaches only the addresses that finished step 2.

**In HubShip**

1. In "Settings", under "Mail", enter the address of this HubShip (for example `hubship@example.com`). Any word will do before the `@`.
2. Under "Notifications", make a destination, choose "Mail" as the way to deliver, and enter the addresses.
3. Press "Send a test".

If it does not work, the reason is shown right there. After that, choose this destination in the "Notify" action of an Automation.

## 3. Make it able to receive (at Cloudflare)

Done once, under "Email Service" > "Email Routing":

1. Onboard the domain.
2. Under "Routing rules", make this rule.

| Field | What to enter |
|---|---|
| Email pattern | `hubship`, and your domain |
| Action | "Send to a Worker" |
| Worker | The name you gave when you set up HubShip |

It can take a few minutes until the rule works.

## 4. Act on a mail (in HubShip)

As the trigger of an Automation, choose "A mail arrived". In the equipment, enter `hubship@example.com` as the address to send to.

An example: keep and pass on the news of a power cut.

| Field | What to enter |
|---|---|
| Trigger | "A mail arrived". Only from `ups@example.net` |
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

## 5. Tell mails apart by address

With several pieces of equipment, one address is enough as long as the sender or the subject tells them apart. Use several addresses when, for example, **all of them send with the same sender**.

Add them in "Settings" under "Mail", or with "Add an address" in the trigger of an Automation.

| Kind | For example | What to do at Cloudflare | Good when |
|---|---|---|---|
| **Subaddress** (advised) | `hubship+power@example.com` | Switch on "Subaddressing" once, under "Email Routing" > "Settings" | Usually. From the second on, HubShip alone is enough |
| **Another address** | `power@example.com` | Make one rule for each address. HubShip shows what to enter | Some equipment does not accept a `+` |

You can mix them. A domain can have up to 200 rules.

Choose an added address in the trigger, under "Address that received it". Left at "any", the Automation runs on every mail that comes to this HubShip. When a mail fits two Automations, both run.

## 6. Without a domain

### 6-1. Tell only yourself by mail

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

### 6-2. Act on a mail that came to Gmail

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

## 7. When it does not work

| What you see | Where to look |
|---|---|
| "this address is not verified at Cloudflare" | Was it added under "Destination addresses"? Was the link in the mail opened? |
| "not set up for sending at Cloudflare" | Is the part after `@` of the address of HubShip the domain that you onboarded under "Email Sending"? |
| It was sent, but did not arrive | The spam folder |
| The mail comes back with "Address does not exist" | Is there an Automation that waits for this address, and is it on? Does the sender fit "Only from"? |
| The mail comes back with other words | Have a few minutes passed since you made the rule? With a `+` in the address, is "Subaddressing" on? Is the address copied correctly? |
| The history says "A mail was refused" | Does the sender fit "Only from"? Does the equipment send through the proper server of that domain? |

---

Related: [What is done outside HubShip](outside.md) / [Let it run by itself](automation.md) / [Automation examples](recipes.md)
