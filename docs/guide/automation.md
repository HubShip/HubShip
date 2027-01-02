# Let it run by itself

On the page before, a person changed `light` on the screen. Next, **when it gets hot, it goes on by itself and you are told.**

## 1. There is only one shape

![The trigger: a record arrived in button. The check: it is night. The action: turn light on](img/fig-tca.svg)

Everything that runs by itself has this shape. The check can be left out.

It runs inside HubShip, not on the board. So you can change the limit without uploading anything to the board again, and the temperature of one room can move something in another.

In return, **it does not run while the connection is down.** Anything that is dangerous unless it stops at once, like fire or water, should be decided and stopped on the board itself.

## 2. Make it

In "Automations", make one.

| Field | What to enter |
|---|---|
| Name | Hot |
| Trigger | "A state began". The channel is `climate` |
| Alert condition | `temp > 30` |
| Recovery condition | `temp < 28` |
| When the alert begins | Set `light` to `on`. Notify "The living room is getting hot" (how it reaches you: chapter 7) |
| When it recovers | Set `light` to `off` |

To try it, use numbers just above and just below the present temperature instead of `30` and `28`. Warm the sensor with your finger: the light goes on and a notification comes. Let go, it cools, and the light goes off.

It acts **once when the alert begins, and once when it recovers.** However many values arrive while it stays hot, no more notifications come. As long as it goes on, it is shown at the top of the dashboard and in the list of Automations. When somebody goes to look, have them press "I am on it" on the dashboard, so that the others know.

Whether it ran is kept in the history of the Automation. When it did not run, the reason is kept too.

## 3. Why 30 and 28 are apart

Even in one room the temperature moves back and forth between 29.9 and 30.1. Without a recovery condition, it recovers as soon as it is not above 30, so it would go on and off every time, with a notification each time.

![On above 30 degrees, off below 28. In the two degrees between, nothing changes](img/fig-band.svg)

With a gap, nothing changes between 28 and 30. Air conditioners and refrigerators work the same way.

It matters most when you connect a motor or a relay. Switching many times in a short while wears them out.

A condition that is yes or no, like "the door is open", needs no recovery condition. When the door is closed, it has recovered.

## 4. A state, or an event?

Two triggers begin with values that arrive. If in doubt, ask whether it goes on for a while.

| Trigger | When it acts | Good for |
|---|---|---|
| **A state began** | Once when it begins, once when it recovers | What goes on for a while. It is hot, the door is open, the battery is low |
| **A record arrived** | Every time the check fits | What happens once at a time. A button, a visitor, the report of an error |

If you mix them up, notifications keep coming as long as it is hot, or the second press of a button does nothing.

With "A state began" you can also say **how long it has to stay so.** With 10 minutes, opening the fridge does not set it off.

## 5. Change the trigger

With the same shape, you can change only the trigger.

| Trigger | For example |
|---|---|
| A state began | It got hot. The door stays open |
| A record arrived | A button was pressed |
| It is a certain time | Every midnight, write yesterday's average. At 7, turn on the light. On the 1st of every month, keep the table of last month as a file |
| A Webhook was received | When a build fails, make the lamp red |
| 💰 A mail arrived | Pass on the mail that a power supply sends when the power is cut ([Act on mail](mail.md)) |
| A device was registered | Give a new board its first settings |
| A device stopped coming | Notice that the thermometer stopped |

The "summary" you made in [Look at what you collected](look.md) is really one of these. Its trigger is "every midnight", and its action "sum up and write to `climate_daily`".

**We advise you always to make one for "stopped coming".** It, too, acts once when the device stops and once when it comes again. When the thermometer stops, no values arrive, so "Hot" does not run. When nothing tells you anything, you would not know whether it is cool or the thermometer is dead.

## 6. Move another board with a button

Boards connect to each other through HubShip, too. To light the board in the living room with the button of a board at the front door:

1. When pressed, the board at the door sends `{"press": "short"}` to `button`.
2. The trigger is "a record arrived in `button`", and the action "set `light` of the Living room thermometer to `on`".

The board at the door knows nothing about the one in the living room. To move something else instead, change it on the screen.

## 7. Who is told, and when

A notification stays on the "Notifications" page. To have it reach a phone as well, make a **destination** there. One destination can hold any number of ways to deliver.

| Way to deliver | What to do beforehand |
|---|---|
| Browser notification | Those who are to be told allow it once, on their own phone or computer |
| 💰 Mail | Have a domain of your own ready. The domain costs money ([Tell by mail](mail.md)) |
| Another service (Slack, Discord and others) | Make a URL that receives messages in that service |

Each destination can have its hours, too.

| Destination | Ways | Hours |
|---|---|---|
| By day | Browser notification | 7:00 to 22:00 |
| Urgent | Browser notification, mail | At any time |

In an Automation, each action that notifies names a destination. **When the people or the hours change, you change only the destination,** and not one Automation after another.

- **Once it is made, press "Send a test" and see it arrive.** If it does not, the reason is shown.
- Outside its hours, a notification is not sent. It stays on the "Notifications" page, so you can see it in the morning.
- To choose people for browser notifications, first give each of them a passkey ([Keep URLs and keys safe](security.md)).

A message that keeps coming is soon ignored. Send what is not urgent to "By day".

## 8. Look at other devices, too

The check can look not only at the record that arrived, but also at values of other devices. Under "Values to read first", give a name to what is read. The name can be used in the check and in the text of a notification, just like a field.

| What you want | Value to read first | Check |
|---|---|---|
| In a room with two thermometers, run the fan if either is hot | `hottest` = the highest `temp` of the tag "house-1" | `hottest > 32` |
| Be told of motion only while you are away | `away` = the setting `away` of the device "Home" | `away` is yes |
| Show the total of 12 machines on a display | `total` = the sum of `made` of all devices | — |

- They are read only when the trigger fires. A change of such a value does not start anything.
- **When a thermometer stops, its last value stays.** So that old values do not keep things running, set "Not older than (minutes)".
- If there is no value at all, the check does not fit.

## 9. When it does not run

| What you see | Where to look |
|---|---|
| Nothing in the history | Do records arrive? The names of the channel and the field |
| "The check did not fit" | The value at that moment is in the history |
| It ran, but the board did not change | Did the setting change on the page of the device? If so, the board is not connected |

---

Previous: [Move it from the screen](control.md) / Next: [Add more devices](fleet.md)
