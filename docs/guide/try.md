# Try all of it on your own computer (draft)

Run HubShip inside your own computer and do each thing once: look at values, set something, be told, connect one thing to another, notice that something stopped, take everything out. **You need no Cloudflare account and no device.** A small program that comes with it plays the device.

- **A tutorial for people who are about to start.** What it is and what it is for: [What you can do with HubShip](before.md).
- Nothing leaves your computer. When you are done, you can throw all of it away.
- Buttons and fields of the screen are written **"like this"**.

On this page

- [0. What you need](#0-what-you-need)
- [1. Start it and sign in](#1-start-it-and-sign-in)
- [2. Add a device](#2-add-a-device)
- [3. Look at its values](#3-look-at-its-values)
- [4. Set something from the screen](#4-set-something-from-the-screen)
- [5. Be told when it gets hot](#5-be-told-when-it-gets-hot)
- [6. Turn on a light with a button](#6-turn-on-a-light-with-a-button)
- [7. Notice that something stopped](#7-notice-that-something-stopped)
- [8. Take everything out and clear up](#8-take-everything-out-and-clear-up)
- [9. When it does not work](#9-when-it-does-not-work)
- [10. What you touched, and what to read next](#10-what-you-touched-and-what-to-read-next)

## 0. What you need

| What | Keep in mind |
|---|---|
| A computer | Checked on Linux. Windows and macOS have not been tried yet |
| [Node.js](https://nodejs.org/) | Version 22 or later |
| A browser such as Chrome | One that can use passkeys |
| The source of HubShip | Download the ZIP from [its repository](https://github.com/hubship/hubship) and unpack it |

You will use **three** terminal windows. The first is HubShip; the second and third play devices. Run all of them in the folder of the source.

## 1. Start it and sign in

In the first terminal:

```sh
npm install
npm run demo
```

After a while, a link appears.

1. Open the link in a browser **on this computer**.
2. Press **"Make the first passkey"** and do as the browser says.
3. When you see **"Start here"**, you are in.

   ![The screen "Start here", with fields for a name and groups, and a button to add a device](img/try-start.png)
4. A button to set the clock (**"Set it to "** and the name of your time zone) may appear. If you see it on **"Overview"** after adding the first device, press it.

**What happened:** something that normally runs at Cloudflare is running inside your computer. The screen and what it can do are the same.

## 2. Add a device

1. Open the **"Devices"** tab.
2. Under **"Add a device"**, enter `thermometer` as **"Name"** and `room` as **"Tags (separated by commas)"**, then press **"Add a device"**.
3. Three addresses appear. Copy the top one, which begins with `ws://`. **They are shown only now.**
4. In the second terminal, start the program that plays the device.

```sh
node tools/device.mjs <the address you copied>
```

A green dot appears to the left of `thermometer`. It means the device is connected.

![The list of devices, with a green dot next to the thermometer](img/try-devices.png)

**What happened:** the long string at the end of the address is the key of this device. Only something that knows the key can speak as `thermometer`.

## 3. Look at its values

1. Press `thermometer` to open the page of the device.
2. Change **"Reporting interval (seconds)"** to `10` and press **"Set"** next to it. The program of the device stays as it is.
3. Open the **"Values"** tab and press `thermometer`. A new `temp` appears every 10 seconds.
4. Open the screen that only shows values, too. Take the address you have open, remove `#` and everything after it, and add `view/`. You can choose **"Today"**, **"Yesterday"** or **"7 days"**.

**What happened:** HubShip sets the pace, not the device. You can change it for a device on a hill without going there.

**If you only want to keep values and look at them, this is all.** From chapters 4 to 7, try what you want.

## 4. Set something from the screen

1. On the **"Act"** tab, set **"Target"** to **"device"** and choose `thermometer`.
2. Under **"Desired state"**, enter `led` as **"What"** and `on` as **"Value"**, then press **"Set"**.
3. The second terminal says `should be {"led":"on"}`, and on the screen **"In sync"** becomes 1 of 1.

   ![As they should be: 1 of 1](img/try-set.png)

Next, **what if you change it while the device is stopped?**

4. Press Ctrl+C in the second terminal to stop the device.
5. On the screen, set `led` to `off`. It cannot reach a device that is not there.
6. Start the device again with the same `node tools/device.mjs …`. At once it says `should be {"led":"off"}`.

**What happened:** what something should be like is delivered when the device comes back. This is how you can move devices that sleep on a battery.

## 5. Be told when it gets hot

1. On the **"Automations"** tab, under **"Make one from a common shape"**, set **"Shape"** to **"Notify me when a value crosses a threshold"**.
2. Enter `temp` as **"Field"** and `30` as **"Threshold"**. Leave the rest as it is.

   ![The shape "Tell me when a value goes beyond a line", with temp and 30 filled in](img/try-hot.png)
3. Press **"Make it"**.

The program only sends about 21°C, so send a hot value in its place.

4. Open `thermometer` from the **"Devices"** tab, open **"Simulate the device"**, change the contents to this and press **"Send"**.

```json
{"now": {"temp": 35}}
```

5. On the **"Overview"** tab, **"Notifications"** says `thermometer: 35`.

   ![Notices, with the line thermometer: 35](img/try-told.png)
6. On the **"Automations"** tab, open the one you made. **"Runs"** keeps when it started and what it did, line by line.

   ![A run: when it started, and that it told you](img/try-trace.png)

Wait about five minutes and you are also told that it is fine again, because the program keeps sending about 21°C.

**What happened:** the rule runs inside HubShip. It runs even when this page is closed. To have notices on your phone, install HubShip and press **"Notify this browser"** there.

## 6. Turn on a light with a button

Connect one thing to another.

1. On the **"Devices"** tab, add another device. Name it `light` and give it the group `light`.
2. In the third terminal, start another program to play the device, with the address of `light`.
3. On the **"Automations"** tab, set **"Shape"** to **"When something happens, set others"** and fill it in like this.

| Field | Enter |
|---|---|
| **"Event"** | `press` |
| **"Target to set"** | Choose **"tag"** and press `light` |
| **"What to set"** | `led` |
| **"To what"** | `on` |

![The shape "When something happens, set others": on press, set led of the group light to on](img/try-press.png)

4. Press **"Make it"**.
5. In the second terminal (`thermometer`), type `p` and Enter. That counts as pressing the button.
6. The third terminal says `should be {"led":"on"}`.

**What happened:** the two do not know each other. The button only said that it was pressed. What moves is changed by changing the rule. A device you add to the group `light` later will light up, too.

## 7. Notice that something stopped

1. On the page of `thermometer`, open **"Settings"**, enter `30` as **"Offline timeout (seconds; empty: from the reporting interval)"** and press **"Save"**.
2. On the **"Automations"** tab, set **"Shape"** to **"Notify me when a device goes offline"** and press **"Make it"**.
3. Press Ctrl+C in the second terminal to stop the device.
4. Wait about a minute. **"Overview"** shows `thermometer` under **"Offline"**, and you are told.

   ![Not answering: thermometer](img/try-silent.png)
5. Start it again, and you are told that it is back.

**What happened:** watching values does not tell you that none are coming. In real use, this is the first rule to make.

## 8. Take everything out and clear up

1. On the **"Settings"** tab, press **"Export everything"**. Devices, values and rules go into one file.
2. Stop all three terminals with Ctrl+C.
3. The data of the demo is in `.demo/`, inside the folder of the source. Delete the whole folder and nothing is left. Remove the passkey in the settings of your browser or password manager.

To go on where you were, run `npm run demo` again. To start afresh, run `npm run demo -- --new`.

## 9. When it does not work

| What you see | Where to look |
|---|---|
| `npm run demo` stops at once | Is another program using port 8787? You can change it, for example `DEMO_PORT=8790 npm run demo` (the addresses of devices change as well) |
| No passkey can be made | Did you open it in a browser on another computer? Keep `localhost` in the address |
| The program says `usage:` and ends | Did you copy the address from `ws://` to the very end? |
| The dot does not turn green | Is the key at the end the one of that device? If you lost it, use **"Regenerate its Device URL"** under **"Settings"** on its page |
| You set `led` but it does not become so | The name is `led`, in small letters. It is the only one this program knows |
| You are not told a second time | While it lasts, you are told once. When it has been fine again (about five minutes) and goes over once more, you are told again |

## 10. What you touched, and what to read next

| What you touched | Its name | More about it |
|---|---|---|
| You changed how often it talks | Pace | [Your first HubShip](start.md), chapter 6 |
| You set `led` | Desired state | [Four ways to move things](control.md) |
| You pressed | Event | The same page |
| You were told, you connected things | Workflow | [Building Workflows](workflow.md) |

Next: to build it with a real device, [Collect the temperature of a room](make-room.md).
