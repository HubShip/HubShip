# Words

The words of the guide and the screens, in one line each.

## 1. Data

| Word | Meaning |
|---|---|
| **Channel** | The kind of data (`climate`, `door`). It appears by itself when you send |
| **Record** | One sending. One item is one row |
| **Field** | An item in a record (`temp`) |
| **Table (report)** | Averages or sums laid out by hour, day or month, and by device, tag or field. Worked out each time you look |
| **Summary** | Average, highest, lowest and so on, put together. Written to an ordinary channel. It stays after the original values are deleted |
| **Time zone** | Decides the times on the screen and where a day ends. One for each HubShip |

## 2. Devices

| Word | Meaning |
|---|---|
| **Device** | One thing that sends. A board, or a program on a computer |
| **Identifier** | A text by which the same device is recognised. The MAC address, if you choose nothing |
| **Connecting** | Giving the identifier and receiving a URL of its own |
| **Registered device** | One that gave an identifier. It is in the list and can have a name and tags |
| **Unregistered device** | One that sends without an identifier. Its values stay, but it is not in the list |
| **Tag** | A label on a device. For choosing several at once |
| **ID reset** | Starting the same board again as a new device |
| **Stopped coming** | Nothing has arrived for the time you set |

## 3. Operating

| Word | Meaning |
|---|---|
| **Setting** | How it should be. Only the latest one stays, and it waits until the device connects |
| **Present state** | What the device reported. Shown next to the setting |
| **Command** | An instruction for one time only. They arrive in order |
| **Timeout** | How long a Command waits. After that, it is not delivered |
| **By hand only** | A mark that lets only people move it |

## 4. Running by itself

| Word | Meaning |
|---|---|
| **Automation** | A trigger, a check and an action together |
| **Trigger** | What starts it. Something arrived, it is a certain time, something stopped coming |
| **Check** | The condition for going on. Can be left out |
| **Action** | What it does. Move, tell, write, call outside |
| **History** | What is kept when it ran and when it did not, with the reason |
| **Alert condition, recovery condition** | For "A state began": when it has begun, and when it is back to normal |
| **Notification** | A message to people. It stays in the console, and goes to a destination if you choose one |
| **Subaddress** | An address told apart by what follows a `+`, like `hubship+power@…`. It arrives at the same place as the one without |
| **Destination** | In which ways somebody is told, and at which hours: browser notifications, mail, another service. It has a name, and Automations choose it |
| **Webhook** | A way for another service to tell you something by calling a URL |

## 5. URLs and keys

| Word | Meaning |
|---|---|
| **Console URL** | The URL that opens the console |
| **Shared sending URL** | A URL only for sending. It does not tell devices apart |
| **Connection URL** | The URL a device calls first |
| **A device's own URL** | One for each device. It runs out after a week and is renewed |
| **API key** | A URL for your own programs |
| **Secret** | A key of another service, entrusted to HubShip. Never shown again |
| **Passkey** | Coming in with a fingerprint or face instead of a password |
| **Invitation link** | A link for adding a person. It works once |

## 6. What other services call them

| HubShip | Elsewhere |
|---|---|
| Setting and present state | Device shadow, device twin (desired / reported) |
| Command | Direct method, job, RPC |
| Record | Telemetry, message |
| Automation | Rule, rule engine |
| Connecting, identifier | Provisioning, fleet enrolment |
| Replacing the program from afar | OTA |
