# When something is wrong

Look it up by what you see.

| What you see | Where to look | The usual cause |
|---|---|---|
| Values do not arrive | The number in the serial monitor | 404 or 405: the URL. Negative: the Wi-Fi |
| Some are missing now and then | The strength of the signal (`WiFi.RSSI()`) | Below -70 (such as -80) it drops easily |
| It restarts now and then | `Brownout detector` in the serial monitor | Too little power from USB. Use another cable or port |
| Values of the same moment appear at shifted times | How the offset is written | Universal time is sent without an offset. It shifts by hours |
| Values are fewer than they should be | The time attached | More than one a second, with times in whole seconds. The later one replaces the earlier |
| There is a new device every time it starts | The identifier | It uses something that changes at every start |
| It keeps connecting and dropping | The identifier | Two devices have the same one |
| It stops after a week | What it does after a 404 or 405 | It does not connect again (when you do not use the library) |
| There is a channel you do not know | The name on the sending side | A typing mistake. Capital and small letters make different names |
| A setting goes back without your doing | The history of the Automations | After a person changed it, an Automation changed it again |
| From some point in the day, everything stops | The usage on the Cloudflare dashboard | The share of the day is used up. Send less often |

See also "when it does not connect" on each page: [Connect a board](board.md#6-when-it-does-not-connect), [Move it from the screen](control.md#6-when-something-is-wrong), [Let it run by itself](automation.md#9-when-it-does-not-run), [The library](library.md#9-when-something-is-wrong).
