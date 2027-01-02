# Add more devices

The one in the living room has grown up, so you put another in the bedroom. Whether two or twenty, you do the same thing.

## 1. Upload the same program

Upload **the sketch of [Move it from the screen](control.md), without changing anything**, to a second board. One more entry appears in "Devices" of the console. Name it "Bedroom thermometer".

Nothing has to change because every board has its own MAC address. HubShip uses it as the identifier and knows that it is another device.

## 2. See them side by side

Both send to the same `climate`. Open it in "Data" and there are two lines. Narrow it down by device, and there is one. To compare them in numbers, put the devices across in a [table](look.md).

## 3. Add tags

With more devices, names alone make them hard to pick. Put tags on devices.

| Device | Tag |
|---|---|
| Living room thermometer | `ground floor` |
| Bedroom thermometer | `upstairs` |
| Children's room thermometer | `upstairs` |

Choose `upstairs` in "Data", and only those two appear. A device can have any number of tags, or none.

**When you change a tag, the past looks different too.** Move the bedroom thermometer to the living room and change its tag, and the records from its time in the bedroom appear under `ground floor` as well. If you want them apart, do an "ID reset" when you move it. The same board then starts as a new device, and the earlier records stay with the earlier device.

## 4. Set them together

"All thermometers upstairs, every 10 minutes": just choose the tag `upstairs` as the target. What you use often can be put on the dashboard, [as a switch for the tag](control.md).

It is written to **each device that has `upstairs` at that moment**. A device that gets the tag later does not receive it. To give new boards the same settings too, make an Automation with the trigger "a device was registered".

## 5. When one breaks

Upload the same program to a new board, and it appears as another device. There are two ways on.

| What you want | What to do |
|---|---|
| It is enough that the records of the place go on | Give the new one the same tag |
| It should go on as one device | Replace the identifier of the old device with that of the new board. The name, records and settings all go on |

## 6. Replace the program from afar

Taking a board off the ceiling to plug it into USB is hard work. Put the built program in the console, give it a version, and choose who gets it.

1. First, **only one** device.
2. Make sure it works.
3. Then a tag, or all of them.

If it does not start properly, the board goes back to the program before by itself. A board that is cut off gets it the next time it connects.

## 7. Keep unknown boards out

At first, any board that knows the connection URL is registered. At home that is convenient.

When you hand boards out, or place them in a shop, you can make it stricter.

| How far to protect | What to do |
|---|---|
| No unknown boards | Switch off "Accept new devices". Only identifiers you registered beforehand can come in |
| No pretending either | Use a random text, different for each, as the identifier instead of the MAC address |
| If one leaks, limit the damage | Make a connection URL for each shop. You replace only the one that leaked |

A MAC address is not a secret. People nearby can read it from the radio.

---

Previous: [Let it run by itself](automation.md)

That is the whole road. From here, open what fits what you want to make.

- Build it into your own sketch: [The library](library.md)
- Run for long on a battery: [Run on a battery](battery.md)
- See other uses: [What each use takes](uses.md)
