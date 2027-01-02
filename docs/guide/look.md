# Look at what you collected

`climate` now gets the temperature every minute. Leave it for a day and there are 1,440 records. From these you take out only the part you want to see.

## 1. Choose a period

Open `climate` in "Data" and choose the period at the top. Going through "Today", "Yesterday" and "7 days", you begin to see it cool in the morning and rise at noon.

There is always a period. Without one, you would be reading years at once.

The times on the graph and the start of a day follow **the time zone of HubShip**. Look in "Settings" whether it is the one you live in. Even when you open it on a trip, you see the time of the room.

## 2. Narrow it down by value

"When was it above 30 degrees?" Add this as a condition.

```text
temp  >  30
```

Only the records that fit remain. You can put a condition on any field. If you also send humidity, add `humidity < 30` to see only when it was hot and dry.

Over a long period there is more to read, and it can take a while.

## 3. Give names and units

The graph says `temp`, the name as it was sent. In the list of fields of `climate`, you decide how it is shown.

| Field | Shown as | Unit |
|---|---|---|
| `temp` | Temperature | °C |
| `humidity` | Humidity | % |

The program of the board does not change. The name it sends stays short, and only what you see changes.

If you once sent `tmep` instead of `temp`, take the mark off "Show" for `tmep` in the same list. **What arrived is not deleted.** It is only left out everywhere: the graphs, the lists, the dashboard, the CSV and the API. You can show it again at any time, with what arrived while it was hidden.

## 4. Correct a wrong value

Now and then a thermometer sends `-127`, as many do when a wire is loose. A single one spoils the average and the lowest value.

- **Just one.** In the list of records, switch on "Correct values" and press the value that is wrong. Write the right number, or choose "Make it empty". The humidity in the same record stays as it is.
- **Many together.** Narrow the records down by period and condition, then open "Correct many together". With `temp < -50` and "Make it empty", only the `-127` go away. If the thermometer has been 2 degrees too high since last week, choose the period since then and "Subtract" 2.

Each correction stays in the "History of corrections": when, who, and what became what. "Put back" undoes it.

After a correction, the graphs, the tables and the CSV have the right values. A notification that was sent, or a light that was switched on, stays as it was.

## 5. Compare in a table

"Which room was the coldest last month?" A table answers that faster than a graph. Open "Table (report)" of `climate` and choose how to lay it out.

| What to choose | For example |
|---|---|
| Down | By day |
| Across | Devices |
| Fields | `temp` |
| Inside | Average, lowest |

Down can be hours, days or months. Across can be devices, tags or fields. For the electricity you used, choose months down and the sum inside.

The table is worked out from the original values each time you look. **You prepare nothing beforehand, and when you correct a value, the table is right too.**

You can save a table as CSV, and also:

- **Put it on the dashboard**, if you look at it all the time.
- **Keep it at a set time.** Say "last month, on the 1st of every month", and each time there is a new CSV file. They are under "Kept tables" in "Data".

## 6. Keep only the values by day for years

Perhaps you want to delete the fine values after a year, but keep the average of each day for many years. In "Make a summary" of `climate`, choose:

| What to choose | For example |
|---|---|
| How often | One day |
| What | The average, highest and lowest `temp` |
| Where to write | `climate_daily` |

Every day after midnight, that day becomes one record in `climate_daily`. What you get is an ordinary channel: look at it on a graph and narrow it down in the same way. The original `climate` stays as it is. How to delete from it is in chapter 9.

## 7. Put what you look at every day on the first page

When you open the console, you see the **dashboard**. The "Values now" of each device are there by themselves. Add the graphs you want with "Add to the dashboard".

| Field of the form | For example |
|---|---|
| Show as | Graph |
| Title | Room temperature |
| Channel | `climate` |
| Fields | `temp` (empty: all of them) |
| Period | Yesterday |

With another choice in "Show as", you can put tables there, switches and buttons ([Move it from the screen](control.md)), and a list of alerts.

While an alert is going on, it is shown in a red frame at the very top. Press "I am on it", and the others see who is looking after it. When the alert is over, the mark goes too.

You can change the name, the icon and the banner at the top in "Settings", under "Name and look". The banner can be a photo of your own.

## 8. Take it out

What you narrowed down can be saved as CSV and opened in a spreadsheet. The times carry their offset (`+09:00`), so you know when it was, even on a computer in another country.

## 9. How long it stays

**If you do nothing, nothing is deleted.** Only if you want to, set something like "older than a year" in "Delete old ones" of `climate`.

One a minute makes about 520,000 records a year. How much can be kept, and how much can be written in a day, is set by Cloudflare.

## 10. If you are not sure how to divide

| You want | Divide like this |
|---|---|
| To see temperature and humidity together | Two fields of the same record |
| To compare the living room and the bedroom | **The same channel.** The device tells the rooms apart ([Add more devices](fleet.md)) |
| To keep a door opening and closing too | Another channel (`door`) |
| To keep a log of what it did | Another channel (`log`) |

Do not split by room into `living_climate` and `bedroom_climate`: to see them side by side you would have to open two. Remember **"the channel says what it is, the device says where it is"**, and you will not get lost.

---

Previous: [Connect a board](board.md) / Next: [Move it from the screen](control.md)
