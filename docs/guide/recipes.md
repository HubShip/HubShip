# Automation examples

Find one close to yours, and change the names and numbers. How to make one is in [Let it run by itself](automation.md). They all have the same shape: **trigger → check → action**.

## Tell me

| What you want | Trigger | Check | Action |
|---|---|---|---|
| The fridge stays warm | A record arrived in `fridge` | `temp > 8`, for 10 minutes | Notify "The fridge is at {temp} degrees" |
| A door left open | A record arrived in `door` | `open` has been "yes" for 5 minutes | Notify "The back door is open" |
| The thermometer stopped | A device stopped coming | — | Notify "Nothing comes from {device} any more" |
| A battery is low | A record arrived in `_device` | `battery < 20` | Notify "Please change the battery of {device}" |
| The washing is done | A record arrived in `washer` | `watt < 5`, for 3 minutes | Notify "The washing is done" |
| Every morning, last night's lowest | It is 7:00, every day | — | Notify the lowest `temp` of the night |

**"For 10 minutes" is the trick.** A fridge gets a little warmer each time it is opened. Without it, you are told every time, and soon stop looking.

## Move something

| What you want | Trigger | Check | Action |
|---|---|---|---|
| Run the fan only when it is hot | A record arrived in `climate` | `temp > 30` | Set `fan` to `on` |
| Stop it when it is cool | A record arrived in `climate` | `temp < 28` | Set `fan` to `off` |
| Light when someone comes, at night only | A record arrived in `motion` | Between 18:00 and 6:00 | Set `light` to `on` |
| Off when nobody is there | A record arrived in `motion` | None came for 10 minutes | Set `light` to `off` |
| On in the morning | It is 7:00, every day | A weekday | Set `light` to `on` |
| On and off with a button | A record arrived in `button` | — | Set `light` to the opposite of now |

- Make "on" and "off" separately. With only one of them, it stays on.
- **For things that must not be left running, like watering**, use a Command "open for 5 minutes". If it waits for a signal to close, it stays open when the connection drops.

## Sum up, tidy up

| What you want | Trigger | Action |
|---|---|---|
| Keep an average for each day | It is 0:00, every day | Sum up yesterday's `climate` and write to `climate_daily` |
| Delete what is older than a year | It is 3:00, every day | Delete records of `climate` older than a year |
| Give new boards their first settings | A device was registered | Set `interval` to `60` and `light` to `off` |

## Connect to the outside

### Tell Slack and others

Choose "call outside" as the action, and enter the URL of a Slack Incoming Webhook.

```json
{"text": "The living room is at {temp} degrees"}
```

The URL is a secret, so put it into "Secrets" and use it from there. LINE, Discord, ntfy and others work the same way.

### With an iPhone, light when I come home

No app is needed.

1. Make an Automation with the trigger "a Webhook was received" and the action "set `light` to `on`".
2. Copy the Webhook URL that appears.
3. In "Shortcuts" on the iPhone, choose "Automation" → "Arrive", pick the place, and let it run immediately.
4. Add the action "Get Contents of URL", paste the Webhook URL, and set the method to `POST`.

The place itself (latitude and longitude) does not reach HubShip. Only "arrived" does.

**Do not use it for the lock of the front door.** Anyone who knows the Webhook URL can call it.

### When a build fails, make the lamp red

1. Make the trigger "a Webhook was received".
2. Make the check: `status` in what arrived is `failure`.
3. Make the action: set `color` to `red`.

Make the one that turns it green again after a success, too.

## After making it, check

- [ ] You put the limit right next to the present value and saw it run
- [ ] You made the one that puts it back
- [ ] The history shows the reason when it did not run
- [ ] Notifications do not come many times a week
- [ ] It does not stop in a dangerous state when the connection drops

---

See also: [Let it run by itself](automation.md) / [Use it from your own program](app.md)
