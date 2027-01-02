# Automation examples

Find one close to yours, and change the names and numbers. How to make one is in [Let it run by itself](automation.md). They all have the same shape: **trigger → check → action**.

## 1. Tell me

| What you want | Trigger | Check | Action |
|---|---|---|---|
| The fridge stays warm | A state began in `fridge` | `temp > 8`, for 10 minutes | Notify "The fridge is at {temp} degrees" |
| A door left open | A state began in `door` | `open` has been "yes" for 5 minutes | Notify "The back door is open" |
| The thermometer stopped | A device stopped coming | — | Notify "Nothing comes from {device} any more" |
| A battery is low | A state began in `_device` | `battery < 20`. Recovery: `battery > 50` | Notify "Please change the battery of {device}" |
| The washing is done | A state began in `washer` | `watt < 5`, for 3 minutes | Notify "The washing is done" |
| Be told of motion only while you are away | A record arrived in `motion` | The value read first `away` (a setting of the device "Home") is yes | Notify "Something moved at {device}" |
| Every morning, last night's lowest | It is 7:00, every day | — | Notify the lowest `temp` of the night |

If you also want to know that it is cold again, closed again or back again, add a notification under "When it recovers". "A state began" and "A device stopped coming" do not tell you again and again while it goes on (chapter 4 of [Let it run by itself](automation.md)).

**"For 10 minutes" is the trick.** A fridge gets a little warmer each time it is opened. Without it, you are told every time, and soon stop looking.

## 2. Move something

| What you want | Trigger | Check | Action |
|---|---|---|---|
| Run the fan only when it is hot | A state began in `climate` | `temp > 30`. Recovery: `temp < 28` | Set `fan` to `on`. When it recovers, to `off` |
| Light when someone comes, at night only | A record arrived in `motion` | Between 18:00 and 6:00 | Set `light` to `on` |
| Off when nobody is there | A state began in `motion` | None came for 10 minutes | Set `light` to `off` |
| On in the morning | It is 7:00, every day | A weekday | Set `light` to `on` |
| On and off with a button | A record arrived in `button` | — | Set `light` to the opposite of now |

- Make both "on" and "off". For what goes on for a while, put "off" under "When it recovers". With only one of them, it stays on.
- **For things that must not be left running, like watering**, use a Command "open for 5 minutes". If it waits for a signal to close, it stays open when the connection drops. With "Not again within" at one hour, it waters once an hour even if dry values keep arriving.

## 3. Sum up, tidy up

| What you want | Trigger | Action |
|---|---|---|
| Keep the table of last month, every month | It is 0:00 on the 1st of the month | Keep last month's averages of `climate`, by day and by room, as a CSV file |
| Keep an average for each day | It is 0:00, every day | Sum up yesterday's `climate` and write to `climate_daily` |
| Delete what is older than a year | It is 3:00, every day | Delete records of `climate` older than a year |
| Keep the visitors of each shop as one record a day | It is 0:00, every day | Sum up yesterday's `visits` with a field for each tag, and write to `visits_daily` |
| Give new boards their first settings | A device was registered | Set `interval` to `60` and `light` to `off`. Give the tag "new" |

## 4. Connect to the outside

### 4-1. Tell Slack and others

Under "Notifications", make a destination, choose "Another service" as the way to deliver, and enter the URL of a Slack Incoming Webhook. Discord, Google Chat, Mattermost and ntfy work the same way. Then choose this destination in the usual "Notify" action.

Whoever has the URL can write there. HubShip never shows it again once you have entered it.

For services that want a form of their own (such as LINE), use the action "call outside".

### 4-2. Do not water when rain is forecast

Make two.

1. At 5:00 every day, "call outside" to a weather service. With "Keep the answer", choose where the chance of rain is, and keep it as `rain` in the channel `forecast`.
2. At 6:00 every day, if the value read first, `rain` (the newest in `forecast`), is below 50, send the Command for watering.

So that a day without a forecast is not decided by the day before, leave out values of `rain` older than 120 minutes. Without a value, there is no watering.

### 4-3. With an iPhone, light when I come home

No app is needed.

1. Make an Automation with the trigger "a Webhook was received" and the action "set `light` to `on`".
2. Copy the Webhook URL that appears.
3. In "Shortcuts" on the iPhone, choose "Automation" → "Arrive", pick the place, and let it run immediately.
4. Add the action "Get Contents of URL", paste the Webhook URL, and set the method to `POST`.

The place itself (latitude and longitude) does not reach HubShip. Only "arrived" does.

**Do not use it for the lock of the front door.** Anyone who knows the Webhook URL can call it.

### 4-4. When a build fails, make the lamp red

1. Make the trigger "a Webhook was received".
2. Make the check: `status` in what arrived is `failure`.
3. Make the action: set `color` to `red`.

Make the one that turns it green again after a success, too.

## 5. After making it, check

- [ ] You put the limit right next to the present value and saw it run
- [ ] You made the one that puts it back
- [ ] The history shows the reason when it did not run
- [ ] Notifications do not come many times a week. Only what may wake you comes at night
- [ ] It does not stop in a dangerous state when the connection drops

---

See also: [Let it run by itself](automation.md) / [Use it from your own program](app.md)
