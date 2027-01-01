# Let it run by itself

On the page before, a person changed `light` on the screen. Next, **when it gets hot, it goes on by itself and you are told.**

## There is only one shape

![The trigger: a record arrived in climate. The check: temp is above 30. The action: turn light on, and notify](img/fig-tca.svg)

Everything that runs by itself has this shape. The check can be left out.

It runs inside HubShip, not on the board. So you can change the limit without uploading anything to the board again, and the temperature of one room can move something in another.

In return, **it does not run while the connection is down.** Anything that is dangerous unless it stops at once, like fire or water, should be decided and stopped on the board itself.

## 1. Make it

In "Automations", make two.

| Name | Trigger | Check | Action |
|---|---|---|---|
| Hot | A record arrived in `climate` | `temp > 30` | Set `light` to `on`. Notify "The living room is getting hot" |
| Back to normal | A record arrived in `climate` | `temp < 28` | Set `light` to `off` |

To try it, use numbers just above and just below the present temperature instead of `30` and `28`. Warm the sensor with your finger: the light goes on and a notification comes. Let go, it cools, and the light goes off.

Whether it ran is kept in the history of the Automation. When it did not run, the reason is kept too.

## 2. Why 30 and 28 are apart

Even in one room the temperature moves back and forth between 29.9 and 30.1. With both at 30, it would go on and off every time.

![On above 30 degrees, off below 28. In the two degrees between, nothing changes](img/fig-band.svg)

With a gap, nothing changes between 28 and 30. Air conditioners and refrigerators work the same way.

It matters most when you connect a motor or a relay. Switching many times in a short while wears them out.

## 3. Tell people seldom

A message that keeps coming is soon ignored. Set "do not repeat within" for a notification. For the temperature of a room, once an hour is enough.

## 4. Change the trigger

With the same shape, you can change only the trigger.

| Trigger | For example |
|---|---|
| A record arrived | It got hot. The door opened |
| It is a certain time | Every midnight, write yesterday's average. At 7, turn on the light |
| A Webhook was received | When a build fails, make the lamp red |
| A device was registered | Give a new board its first settings |
| A device stopped coming | Notice that the thermometer stopped |

The "summary by day" you made in [Look at what you collected](look.md) is really one of these. Its trigger is "every midnight", and its action "sum up and write to `climate_daily`".

**We advise you always to make one for "stopped coming".** When the thermometer stops, no values arrive, so "Hot" does not run. When nothing tells you anything, you would not know whether it is cool or the thermometer is dead.

## 5. Move another board with a button

Boards connect to each other through HubShip, too. To light the board in the living room with the button of a board at the front door:

1. When pressed, the board at the door sends `{"press": "short"}` to `button`.
2. The trigger is "a record arrived in `button`", and the action "set `light` of the Living room thermometer to `on`".

The board at the door knows nothing about the one in the living room. To move something else instead, change it on the screen.

## 6. Tell when it is over, too

Once you were told that the refrigerator is getting warm, you also want to know when it is cold again. Put an action into "When it is over".

| Check | Action | When it is over |
|---|---|---|
| `temp > 8`, for 10 minutes | Notify "The refrigerator is at {temp} degrees" | Notify "Cold again: {temp} degrees" |

With "When it is over", the actions run once when it begins and once when it ends. You are never told that something is over when you were not told that it began.

If you do nothing else, it is over when the check does not fit any more. To leave a gap as in chapter 2, enter something like `temp < 6` under "Count it as over only when".

## 7. Look at other devices, too

The check can look not only at the record that arrived, but also at values of other devices. Under "Values to read first", give a name to what is read. The name can be used in the check and in the text of a notification, just like a field.

| What you want | Value to read first | Check |
|---|---|---|
| In a room with two thermometers, run the fan if either is hot | `hottest` = the highest `temp` of the tag "house-1" | `hottest > 32` |
| Be told of motion only while you are away | `away` = the setting `away` of the device "Home" | `away` is yes |
| Show the total of 12 machines on a display | `total` = the sum of `made` of all devices | — |

- They are read only when the trigger fires. A change of such a value does not start anything.
- **When a thermometer stops, its last value stays.** So that old values do not keep things running, set "Not older than (minutes)".
- If there is no value at all, the check does not fit.

## When it does not run

| What you see | Where to look |
|---|---|
| Nothing in the history | Do records arrive? The names of the channel and the field |
| "The check did not fit" | The value at that moment is in the history |
| It ran, but the board did not change | Did the setting change on the page of the device? If so, the board is not connected |

---

Previous: [Move it from the screen](control.md) / Next: [Add more devices](fleet.md)
