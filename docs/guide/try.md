# Try all of it on your own computer (draft)

Run HubShip inside your own computer and do each thing once: look at values, set something, be notified, connect one thing to another, notice that something stopped, take everything out. **You need no Cloudflare account and no device.** A small program that comes with it plays the device.

- **A tutorial for people who are about to start.** What it is and what it is for: [What you can do with HubShip](before.md).
- Nothing leaves your computer. When you are done, you can throw all of it away.
- Buttons and fields of the Console are written **"like this"**.

On this page

- [0. What you need](#0-what-you-need)
- [1. Start it and sign in](#1-start-it-and-sign-in)
- [2. Add a device](#2-add-a-device)
- [3. Look at its values](#3-look-at-its-values)
- [4. Set something from the Console](#4-set-something-from-the-console)
- [5. Be notified when it gets hot](#5-be-notified-when-it-gets-hot)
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
| The source of HubShip | Download the ZIP from [its repository](https://github.com/HubShip/HubShip) and unpack it |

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

   ![The screen "Start here", with fields for a name and tags, and a button to add a device](img/try-start.png)
4. A button to set the clock (**"Set it to "** and the name of your time zone) may appear. If you see it on **"Overview"** after adding the first device, press it.

**What happened:** something that normally runs at Cloudflare is running inside your computer. The Console and what it can do are the same.

## 2. Add a device

1. Open the **"Devices"** tab.
2. Under **"Add a device"**, enter `thermometer` as **"Name"** and `room` as **"Tags (separated by commas)"**, then press **"Add a device"**.
3. Three Device URLs appear. Copy the top one, which begins with `ws://`. **They are shown only now.**
4. In the second terminal, start the program that plays the device.

```sh
node tools/device.mjs <the URL you copied>
```

A green dot appears to the left of `thermometer` in the Console. It means the device is online.

![The list of devices, with a green dot next to the thermometer](img/try-devices.png)

**What happened:** what you copied is the Device URL. The long string at its end says which device it is. Only something that knows this URL can report as `thermometer`.

## 3. Look at its values

1. Press `thermometer` to open the page of the device.
2. Change **"Reporting interval (seconds)"** to `10` and press **"Set"** next to it. The program of the device stays as it is.
3. Open the **"Values"** tab and press `thermometer`. A new `temp` appears every 10 seconds.
4. Open the Dashboard (the page that only shows values), too. Take the URL you have open, remove `#` and everything after it, and add `view/`. You can choose **"Today"**, **"Yesterday"** or **"7 days"**.

**What happened:** HubShip sets the reporting interval, not the device. You can change it for a device on a hill without going there.

**If you only want to keep values and look at them, this is all.** From chapters 4 to 7, try what you want.

## 4. Set something from the Console

1. On the **"Act"** tab, set **"Target"** to **"device"** and choose `thermometer`.
2. Under **"Desired state"**, enter `led` as **"What"** and `on` as **"Value"**, then press **"Set"**.
3. The second terminal says `should be {"led":"on"}`, and in the Console **"In sync"** becomes 1 of 1.

   ![In sync: 1 of 1](img/try-set.png)

Next, **what if you change it while the device is stopped?**

4. Press Ctrl+C in the second terminal to stop the device.
5. In the Console, set `led` to `off`. It cannot reach a device that is not there.
6. Start the device again with the same `node tools/device.mjs …`. At once it says `should be {"led":"off"}`.

**What happened:** the desired state is delivered when the device comes back. This is how you can move devices that sleep on a battery.

## 5. Be notified when it gets hot

1. On the **"Automations"** tab, under **"Make one from a common shape"**, set **"Shape"** to **"Notify me when a value crosses a threshold"**.
2. Enter `temp` as **"Field"** and `30` as **"Threshold"**. Leave the rest as it is.

   ![The shape "Notify me when a value crosses a threshold", with the field temp and the threshold 30 filled in](img/try-hot.png)
3. Press **"Make it"**.

The program only sends about 21°C, so send a hot value in its place.

4. Open `thermometer` from the **"Devices"** tab, open **"Simulate the device"**, change the contents to this and press **"Send"**.

```json
{"now": {"temp": 35}}
```

5. On the **"Overview"** tab, **"Notifications"** says `thermometer: 35`.

   ![Notifications, with the line thermometer: 35](img/try-told.png)
6. On the **"Automations"** tab, open the one you made. **"Runs"** keeps when it started and what it did, line by line.

   ![A run: when it started, and that it notified you](img/try-trace.png)

Wait about five minutes and you are also told that it is fine again, because the program keeps sending about 21°C.

**What happened:** the Automation runs inside HubShip. It runs even when this page is closed. To have notifications on your phone, deploy HubShip and press **"Notify this browser"** there.

## 6. Turn on a light with a button

Connect one thing to another.

1. On the **"Devices"** tab, add another device. Name it `light` and give it the tag `light`.
2. In the third terminal, start another program to play the device, with the Device URL of `light`.
3. On the **"Automations"** tab, set **"Shape"** to **"When something happens, set others"** and fill it in like this.

| Field | Enter |
|---|---|
| **"Event"** | `press` |
| **"Target to set"** | Choose **"tag"** and press `light` |
| **"What to set"** | `led` |
| **"To what"** | `on` |

![The shape "When something happens, set others": on press, set led of the tag light to on](img/try-press.png)

4. Press **"Make it"**.
5. In the second terminal (`thermometer`), type `p` and Enter. That counts as pressing the button.
6. The third terminal says `should be {"led":"on"}`.

**What happened:** the two do not know each other. The button only reported that it was pressed. What moves is changed by changing the Automation. A device you give the tag `light` later will light up, too.

## 7. Notice that something stopped

1. On the page of `thermometer`, open **"Settings"**, enter `30` as **"Offline timeout (seconds; empty: from the reporting interval)"** and press **"Save"**.
2. On the **"Automations"** tab, set **"Shape"** to **"Notify me when a device goes offline"** and press **"Make it"**.
3. Press Ctrl+C in the second terminal to stop the device.
4. Wait about a minute. **"Overview"** shows `thermometer` under **"Offline"**, and you are notified.

   ![Offline: thermometer](img/try-silent.png)
5. Start it again, and you are told that it is back.

**What happened:** watching values does not tell you that none are coming. In real use, this is the first Automation to make.

## 8. Take everything out and clear up

1. On the **"Settings"** tab, press **"Export everything"**. Devices, values and Automations go into one file.
2. Stop all three terminals with Ctrl+C.
3. The data of the demo is in `.demo/`, inside the folder of the source. Delete the whole folder and nothing is left. Remove the passkey in the settings of your browser or password manager.

To go on where you were, run `npm run demo` again. To start afresh, run `npm run demo -- --new`.

## 9. When it does not work

| What you see | Where to look |
|---|---|
| `npm run demo` stops at once | Is another program using port 8787? You can change it, for example `DEMO_PORT=8790 npm run demo` (the Device URLs change as well) |
| No passkey can be made | Did you open it in a browser on another computer? Keep `localhost` in the URL |
| The program says `usage:` and ends | Did you copy the Device URL from `ws://` to the very end? |
| The dot does not turn green | Is the Device URL the one of that device? If you lost it, use **"Regenerate its Device URL"** under **"Settings"** on its page |
| You set `led` but it does not get in sync | The name is `led`, in small letters. It is the only one this program knows |
| You are not notified a second time | While it lasts, you are notified once. When it has been fine again (about five minutes) and goes over once more, you are notified again |

## 10. What you touched, and what to read next

| What you touched | Its name | More about it |
|---|---|---|
| You changed how often it reports | Reporting interval | [Your first HubShip](start.md), chapter 6 |
| You set `led` | Desired state | [Four ways to move things](control.md) |
| You pressed | Event | The same page |
| You were notified, you connected things | Automation | [Building Automations](workflow.md) |

Next: to build it with a real device, [Collect the temperature of a room](make-room.md).
