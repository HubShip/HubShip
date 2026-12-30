# Designing values (draft)

Sending a value takes one line. The hard part is keeping it in a form that you still understand half a year later. Names, units, and how you split the Datasets take effort to change afterwards. This page explains what to decide before you start sending.

- **For people who use it.** The steps are in chapter 4 of [From beginning to end](tour.md).
- The page before: [Your first HubShip](start.md)

On this page

- [1. What is kept when you send](#1-what-is-kept-when-you-send)
- [2. Values are numbers only](#2-values-are-numbers-only)
- [3. Names and units](#3-names-and-units)
- [4. How to split Datasets](#4-how-to-split-datasets)
- [5. Time is sent as "how many seconds ago"](#5-time-is-sent-as-how-many-seconds-ago)
- [6. Sending together](#6-sending-together)
- [7. How long values stay, and how you see them](#7-how-long-values-stay-and-how-you-see-them)
- [8. Values that did not go in](#8-values-that-did-not-go-in)
- [9. When it does not work](#9-when-it-does-not-work)
- [10. What to decide](#10-what-to-decide)

## 1. What is kept when you send

Three words.

- **Dataset**: what values go into. One is made when you add a device.
- **Name**: the name of a value (`temp`, `hum` and so on). It goes in under the name you sent. You do not have to make it on the screen first.
- **Device**: who sent it. When several devices fill the same Dataset, it is still kept which one each value came from.

```text
Dataset "Temperature of greenhouse 1"

  measured at   device          temp    hum
  18:00         thermometer A   23.5    41
  18:01         thermometer A   23.6    41
  18:01         thermometer B   24.1    39
```

Inside, **one name of one device for one hour** is kept as one lump. It holds the values themselves, one by one, and a summary (how many, lowest, highest, sum).

- The single values are for looking closely.
- The summary is for looking at a long time. It stays when the single values are gone.

> **Why you need not define the fields first**
> While you are trying things out, what you send changes almost daily. Fixing the fields on the screen each time would be a chore. In return, a mistyped `temq` goes in as a new name, too. When you see a name you do not know in the graph, correct the device and remove what went in by mistake.

## 2. Values are numbers only

Only numbers go into a Dataset. Send other things another way.

| What you want to send | How | For example |
|---|---|---|
| A number that keeps changing | Value (`rows`, `now`) | Temperature, humidity, power, water level |
| How it is now (text, yes or no) | State | The window is `open`, the program is version `1.2` |
| Something that happened | Event (`events`) | A button was pressed, it restarted |

> **You meant a number, and it does not go in**
> `"23.5"` in quotation marks is text. It does not go in as a value. Let the program of the device send it as a number.

**Up to 7 digits are kept exactly.** Each value is packed into 6 bytes. `21.53` and `1013.25` stay as they are. In a number with many digits, such as `12345678.9`, the last digits are rounded. 【Trial: the present build keeps up to 12 digits. They stay as sent with the JavaScript and Python libraries and with a plain POST. **The Arduino library normally keeps 7; with `HubShipKeepLong` as the place where values are held, it is 12**】

- If you send a number that only counts up (the total of an electricity meter, of people who passed) for years, it will one day go beyond 7 digits. Send **how much it grew** (watt-hours in this minute, people in this minute). You can add it up when you look.

## 3. Names and units

- A name starts with a small letter and has small letters, digits and `_`, up to 24 characters. Up to 16 names in one message.
- **Use the same names on all devices.** If `temp` and `temperature` are mixed, the graph splits into two lines.
- **Settle the unit on the device, before you send.** If one device sends °C and another °F, 23 and 73 stand on the same line. HubShip does not convert units.
- The name shown ("Temperature") and the unit ("°C") are set on the screen. The stored values do not change, so you can correct this later.
- **You cannot change the name of a value later.** Devices in use go on sending the old one. If you want another name, start sending under the new one.

Do not put values into names. Names such as `temp_0901`, `temp_0902` grow without end. The time holds the date. The Dataset and the device hold the place.

## 4. How to split Datasets

If you do nothing, each device has one Dataset. Change it only when you want to bring things together.

| How to split | Suits | Mind |
|---|---|---|
| One for each device (as it is at first) | Few devices. You look at each | As many Datasets as devices |
| Several devices into one | **Watching a group**, such as "the temperature of greenhouse 1" | Rules (Workflows) look at the highest (or lowest) value in the group |
| Another Dataset for some names | One device sends temperature and power, and you want to keep them for different times | A little more to set |

Three questions decide.

1. **What should a rule watch?** For "somewhere in greenhouse 1 it is above 32°C", put the thermometers of greenhouse 1 into one Dataset. One rule is enough.
2. **Should they be kept for the same number of days?** The days are set for each Dataset.
3. **Should it go on when the device is replaced?** A Dataset goes on.

**A Dataset does not limit who can see it.** People are invited to a place. If different people should see different things, make separate places ([More devices](fleet.md)).

## 5. Time is sent as "how many seconds ago"

Many systems have you send the time of measuring with each value. For that, the clock of the device must be right. Most microcontrollers do not know the time just after power-on.

In HubShip you add **how many seconds ago it was measured** (`ago`). The device only has to count seconds. It does not have to set a clock.

```json
{ "rows": { "ago": [600, 300, 0], "temp": [21.5, 21.7, 21.6] } }
```

"10 minutes ago 21.5, 5 minutes ago 21.7, now 21.6." The Worker counts back from the time of arrival and stores the time of measuring.

Why does the time of measuring matter?

![Drawn by the time of arrival, the 30 minutes without a connection pile up at one spot and make a vertical line. Drawn by the time of measuring, the curve is as it was](img/fig-ago.svg)

A device that was cut off for 30 minutes sends all 30 minutes at once when it is back. With only the time of arrival, the graph shows a vertical line. With "how many seconds ago", the gap is filled as it should be.

- Values go to the time they were measured, even days ago.
- **Values older than 15 minutes are only kept.** They do not start a Workflow, so that yesterday's heat does not start the fan today.
- The clock of a sleeping device runs slow or fast. The device also sends how many seconds have passed since its last answer. The Worker compares this with its own clock and corrects a drift of up to about 20%.

## 6. Sending together

One message can carry many values. You just put them side by side, as above.

Why does it pay? In one message, the effort of connecting is larger than the values. A temperature is a few bytes, but waking the Wi-Fi and agreeing on encryption takes seconds and kilobytes. **A device that visits also uses the free allowance each time** (once at the entrance, once at the place).

![Sending one value every minute makes 10 messages in 10 minutes. Measuring every minute and sending 10 together makes one](img/fig-batch.svg)

The same ten values are kept, with a tenth of the messages. In return, the first value arrives almost 10 minutes late.

- One message holds up to 16,000 characters. Split it if there is more (the libraries do so by themselves).
- **Do not hold back what is urgent.** A leak or a strange temperature goes out at once. Decide by urgency.
- Give the values a running number (`n`), and **none is lost.** The device keeps them until the Worker answers "written up to here". The same value sent twice does not go in twice ([How connections work](connection.md)).

## 7. How long values stay, and how you see them

| What is kept | For how long (at first) | Why |
|---|---|---|
| Single values | 90 days. You can change it for each Dataset, also to "for good" | You can look closely until the season changes |
| Summary of each hour (how many, lowest, highest, sum) | For good | It is small. You can compare with the same time last year |

**You decide.** With "for good", storage keeps filling. Free storage is 5 GB in total. One value a minute from 30 devices is about 95 MB a year (an estimate). If it gets short, keep fewer days or take the paid plan ([Money and the free allowance](costs.md)).

When you look:

| Time span | What is drawn |
|---|---|
| Up to 3 days | Single values |
| Longer | The summary of each hour. It can also be summed up by day |

- Where a day begins depends on the time zone of the place. Set it to where you are. Otherwise "the highest of the day" is cut at midnight UTC, which may be the middle of your morning.
- Besides values, you can draw **the sum over a time** and **how much a counting number rose**. Use them for rain, electricity and visitors.
- You can compare several, lay the time before or last year faintly underneath, and download a CSV.

> **Do not look at the mean only**
> If a fridge goes up to 15°C for one hour, the mean of the day hardly moves. To find what was wrong, look at the highest and the lowest. That is why the summary keeps them.

## 8. Values that did not go in

If one value is wrong, the message is not thrown away. What can go in goes in, and the rest does not. One broken sensor should not cost you the other values.

| What does not go in | What to do |
|---|---|
| What is not a number (text, yes or no, something nested) | Send a number. Send text as State |
| `null` | It means "could not be measured". It is right that it does not go in |
| A name against the rules (capitals, signs, 25 characters or more) | Correct the name |
| The 17th name and later in one message | Split the message |

**What did not go in, and why, is in the answer and among the Events.** Both the sender and the screen show it. The same reason is not repeated again and again (once an hour for each device).

## 9. When it does not work

| What you see | Where to look | Common cause |
|---|---|---|
| Not in the graph | "Last heard" in the list of devices. The Events | The key is wrong (the answer is "not there"). The number arrives as text. The name is against the rules |
| Values pile up at one spot | The message you send | You sent several together without "how many seconds ago". You send with `now` |
| The graph splits into two lines | The list of names | Devices use different names |
| "The highest of the day" is cut at a strange hour | The time zone of the place | It does not match where you are |
| The last digits changed | The number of digits | More than 7. Send how much it grew |
| A rule did not run | The runs of the Workflow | The value was older than 15 minutes (it had been stored up). It is kept but starts nothing |

## 10. What to decide

- [ ] There is a table of names and units, and all devices follow it
- [ ] Numbers that count up are sent as how much they grew
- [ ] What is watched as a group goes into one Dataset
- [ ] You decided for how many days to keep single values
- [ ] The time zone of the place is that of where you are
- [ ] You separated what is urgent from what can be sent together
- [ ] Devices that store up values add "how many seconds ago" and a running number (the libraries do)

Next: [Building Workflows](workflow.md)
