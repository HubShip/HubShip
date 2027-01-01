# When things go wrong

This page lists where many people stumble: **what you see, why, and how to prevent it.** In trouble, look it up by what you see. Read it through before you deploy, and half of it will not happen.

- **For people who use it.** Open it when you need it.
- How to use the places to look at is in [Reading runs and Events](trace.md).

On this page

- [0. Three places to look first](#0-three-places-to-look-first)
- [1. It does not connect, it stops](#1-it-does-not-connect-it-stops)
- [2. The values are odd](#2-the-values-are-odd)
- [3. It does not move as you thought](#3-it-does-not-move-as-you-thought)
- [4. Mistakes when handing things out](#4-mistakes-when-handing-things-out)
- [5. Trouble looking after it](#5-trouble-looking-after-it)
- [6. Secrets and money](#6-secrets-and-money)

## 0. Three places to look first

| Order | Where | What it tells you |
|---|---|---|
| 1 | "Last seen" in the list of devices | **Whether it arrives.** If it is old, the problem is the device or the road. If it is recent, it is a setting inside HubShip |
| 2 | The Events of that device | Offline, back, why it was cut off, values that did not go in, "it wants to come back" |
| 3 | The runs of the Automation | Did it start? At which action did it stop, and why? |

On the side of the device, print the last trouble (`problem()`) of the library and the code with which the line was closed.

## 1. It does not connect, it stops

### It never connects

- **Why:** The beginning of the URL (`wss://`, `https://`) is wrong. A slip in copying the Device URL. A 5 GHz Wi-Fi. You regenerated the Device URL, and the device still has the old one.
- **How to tell:** With a wrong Device URL, the answer is "not there" (404), the same as for any unknown path. It does not say "nearly".
- **How to prevent it:** Paste the Device URL instead of typing it. If in doubt, regenerate the Device URL and put it in again.

### It connects and is cut, every few seconds

- **Why:** The same Device URL is in two devices. When the second connects, the first is cut; when the first connects again, the second is cut.
- **How to tell:** The line was closed with 4000.
- **How to prevent it:** One Device URL for one device. To put the same program into many, use a Provisioning URL ([More devices](fleet.md)).

### It runs for some days, then stops

- **Why:** The memory of the device goes down little by little (it joins texts again and again). The power supply is weak.
- **How to tell:** If you send the free memory (`heap`) as a value, the line goes down to the right. Also the number of `boot` Events.
- **How to prevent it:** Let it run on your desk overnight. Use a watchdog ([Making it hard to break](reliable.md)).

### At some moment, all devices are refused

- **Why:** The free allowance is used up. It comes back at 00:00 UTC.
- **How to tell:** The answer to the devices is 503 or an error page of Cloudflare. There is an e-mail from Cloudflare.
- **How to prevent it:** Look at the estimate in "Settings" in the Console before you add devices. Correct devices that send too much ([Money and the free allowance](costs.md)).

### The "offline" notification comes again and again

- **Why:** The offline timeout is shorter than the reporting interval of the device. The signal is weak, and one in several does not arrive.
- **How to prevent it:** Make the offline timeout longer than 5 times the reporting interval. Send the signal strength (`rssi`) as a value and look at it.

### With a new Wi-Fi access point, it does not connect

- **Why:** The name and password of the Wi-Fi are written into the program.
- **How to prevent it:** Give the new access point the same name and password. Or hand out a program with the new name before you replace it.

## 2. The values are odd

### A vertical line in the graph (values pile up at one spot)

- **Why:** You sent several together without "how many seconds ago". All of them went to the time of arrival.
- **How to prevent it:** Use `measured()` of the library. If you write it yourself, send with `rows` and `ago` (chapter 5 of [Designing values](data.md)).

### The values of the time without a connection are missing

- **Why:** You send with `now`. The store of the device is smaller than that time. The power went and the store was lost.
- **How to prevent it:** Choose the size of the store by how long it may be cut off (chapter 2 of [Making it hard to break](reliable.md)).

### The graph splits into two lines

- **Why:** Devices use different field names (`temp` and `temperature`).
- **How to prevent it:** Make a table of field names and let all devices follow it.

### Values do not go in

- **Why:** The number arrives as text (`"23.5"`). The field name is against the rules (capitals, signs).
- **How to tell:** Among the Events there is "values dropped", with the reason.
- **How to prevent it:** When you send for the first time, look at the answer and the Events.

### The highest of the day is cut at a strange hour

- **Why:** The time zone of your HubShip does not match where you are.
- **How to prevent it:** Set the time zone first, right after you put HubShip in place.

### The last digits of a long number change

- **Why:** Values are kept exactly up to 12 digits (with the Arduino library normally 7). A number that counts up went beyond that.
- **How to prevent it:** Send how much it grew (chapter 2 of [Designing values](data.md)). With Arduino, hold the values in `HubShipKeepLong`.

### Two devices always differ by a degree

- **Why:** Sensors differ from one another. So do their positions (in the sun, near a machine).
- **How to prevent it:** This is not a problem of HubShip. Put them side by side and compare; add the difference on the device, or adjust the threshold. Values already stored can be corrected for a span of time with "Put a sensor right that was off" under "Values" in the Console.

### A value written by hand does not count in "how much it rose" of a meter

- **Why:** The rise is worked out for each device: the last value minus the first. A value written by a person is a line of its own.
- **How to prevent it:** Write it in place of the device (`POST datasets/<ID>/write` with `device`).

## 3. It does not move as you thought

### Notifications come dozens of times in one night

- **Why:** The value goes back and forth around the threshold.
- **How to prevent it:** Set `for` (duration), `back` (hysteresis) and `calm` (cooldown). Backtest it and look at how often (chapters 3 and 10 of [Building Automations](workflow.md)).

### No notification came when it mattered

- **Why (1):** The device had stopped. No values arrive, so the Automation for "hot" stays quiet.
- **Why (2):** It was already beyond the threshold. It starts once, when the threshold is crossed. If you miss that, nothing more comes until it is over.
- **Why (3):** The browser has no permission for notifications. On an iPhone, the page was not added to the Home Screen.
- **How to prevent it:** Always pair it with an Automation that notifies you when the device goes offline. For what matters, add an action that notifies you again if it is not over after a while. When you make it, see that the notification arrives.

### You stopped it in the Console, and it moves again / the Automation does not move it

- **Why:** For 15 minutes after a person moved something, Automations do not change it (manual override). After 15 minutes they count again.
- **How to prevent it:** To stop it for good, switch the Automation off. See whether the run says that it was left alone.

### The light flickers

- **Why:** You switch it with Commands. Those from the time it slept arrived together.
- **How to prevent it:** Make it a desired state ([Four ways to move things](control.md)).

### It moved, and the Console does not show "in sync"

- **Why:** The device does not send its reported state. The name or the way of writing the value differs.
- **How to prevent it:** After moving it, send the reported state with the same name, written the same way.

### The desired state and Commands are minutes late

- **Why:** The device reports periodically. They do not arrive before it reports next.
- **How to prevent it:** Let a device that must move at once stay connected. Leave to a battery device only what may be late.

### Yesterday's values do not run the fan today

- Values and Events older than 15 minutes are only kept and start no Automation. With a device that stores up values, this can look as if the Automation did not run. Send urgent values at once.

## 4. Mistakes when handing things out

### A new program goes back to the old one

- **Why:** The new program could not connect to HubShip within 5 minutes. The device goes back by itself and leaves `program-failed`.
- **How to prevent it:** This is the protection at work. Try it first on the one device on your desk.

### After handing it out, you can never replace it again

- **Why:** The new program no longer has the part that receives programs. It runs and connects, so it is accepted.
- **How to prevent it:** Before you hand it out, check that you can replace it once more from that program (chapter 7 of [Updating the programs of devices](updating-devices.md)).

### The fan became a thermometer

- **Why:** You handed it to another kind of device under the same name.
- **How to prevent it:** Use a different name for each kind.

### All devices stopped at once

- **Why:** You handed it to "all" at once.
- **How to prevent it:** Use a staged rollout (one first, then a tenth, then all).

### You handed out a setting, and a device added later does not have it

- **Why:** You used a Command. A Command is only for the devices that were there.
- **How to prevent it:** Hand out settings as desired state.

## 5. Trouble looking after it

### You no longer know which device is where

- **How to prevent it:** Give it a name and a tag for its location when you set it up. Write the name on the device, too. Have a Command that lights the LED, so that you can find it.

### You replaced a broken device, and it has a graph of its own

- **Why:** You added it as a new device.
- **How to prevent it:** Use "Regenerate its Device URL" and put the new device into the same entry.

### You cannot get in

- **Why:** You lost the Console URL. Authentication is on and you lost the phone or computer with the passkey. The name of the Worker was changed (a passkey is tied to the URL of the Worker).
- **How to prevent it:** Bookmark the Console URL. If you turn authentication on, have two or more admins. If nobody can get in any more, the Cloudflare account owner takes it back to the first state ([Deploying](install.md)).

### A person you added says they cannot get in

- **Why:** The invite link was already used once, or its time is up. The Console URL was regenerated.
- **How to prevent it:** Make a new invite link. Give them the Console URL of today.

### You restored a backup, and the devices do not connect

- **Why:** There are no Device URLs in a backup.
- **How to prevent it:** Chapter 5 of [Taking it out, stopping, moving](leaving.md).

## 6. Secrets and money

### You published a program with a Device URL in it

- **What to do:** Regenerate the Device URL of that device at once. Even if you delete it where you published it, it stays in the history. **Regenerate it instead of deleting it.**

### There is an unknown device in the list

- **Why:** A Provisioning URL leaked, and its number of devices was larger than needed.
- **What to do:** Remove the Provisioning URL. Remove the unknown device. Next time, set the exact number and make each device wait until you approve it.

### The allowance was used up in one night

- **Why:** A device that tries again at once when it fails. Two devices with the same Device URL cutting each other off. A URL leaked and you were flooded.
- **How to tell:** The devices that use the most, in "Settings" in the Console. If much of it belongs to no device, it is a flood.
- **What to do:** Stop that device. Regenerate the Device URL.

### You pay now, and the bill grew

- **Why:** "Sending too much" only stopped things on the free plan. On the paid plan it is billed.
- **How to prevent it:** Correct devices that send too much before you pay. Set up billing e-mails on Cloudflare's pages.

If what you see is not here, narrow it down in the order given in [Reading runs and Events](trace.md).
