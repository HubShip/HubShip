# Keep URLs and keys safe

Every entrance of HubShip is **a URL with a long random part**. That way even a small chip connects by writing one URL. In return, treat a URL like the key of your house.

## 1. Strangers see nothing

There is no fixed entrance such as `/login`. Every wrong URL gets the same "not found" (404). From outside, nobody can tell what is there.

What is sent to a wrong URL is refused at the entrance without reading it. It does not reach the place where values and settings are.

What was refused does count towards what you can use for free, though ([What fits for free](costs.md)).

## 2. What each URL can do

| URL | Who has it | If someone learns it |
|---|---|---|
| **Console URL** | People who use the console | Everything, unless you added sign-in |
| **Connection URL** | The program of devices | They can add devices. If they also know an identifier, they can pretend to be that device |
| **A device's own URL** | One device | They can pretend to be that one. It runs out after a week |
| **Shared sending URL** | Devices that only send | They can send nonsense values. They cannot read |
| **API key** | Your own programs | They can read values. If it can "move", they can move devices |
| **Webhook URL** | Other services | They can start that Automation |

**If one leaks, it does not spread to the others.** So make one for each purpose. You can also have several connection URLs, one for each place.

## 3. Where they slip out

- **A sketch on GitHub.** Put the Wi-Fi password and the URL in a separate file (such as `secrets.h`) and list it in `.gitignore`.
- **Pictures and videos of a screen.** The address bar, and the serial monitor.
- **Logs pasted into a question.**
- **A computer that others use too.** What you looked at in the console stays in that browser, so that it is not read again. Sign out when you are done, and it is deleted. If you do not use sign-in, delete it in "Settings", under "Space and usage".

Deleting it leaves it in the history. **Do not delete it: make a new one.**

## 4. When one leaked

| What leaked | What to do |
|---|---|
| Connection URL | Add a new one, move the devices, then delete the old one. If there are devices you do not know, delete them |
| Shared sending URL | The same |
| A device's own URL | Revoke it on the page of the device. The device connects again by itself |
| API key, Webhook URL | Make a new one. Change the programs and services that use it |
| Console URL | Make a new one in "Settings". Give the new URL to the people who use it |
| Wi-Fi password | Change it on the router |

Whichever you renew, values and settings go on as before.

## 5. When a device is within reach of others

A board placed where anyone can touch it, in a shop or an exhibition, can be taken away and read. Inside are the Wi-Fi password and the connection URL.

- Use a connection URL for that place only.
- Use a random text as the identifier, not the MAC address. Anyone nearby can read a MAC address from the radio.
- Switch off "Accept new devices" and let in only those you registered beforehand.
- Use a separate Wi-Fi, such as the one for guests, away from the other devices of the house or shop.

If one is gone, delete that connection URL and the device.

## 6. Let people in separately

At first, everyone who knows the console URL can do everything. To treat them separately, make your own passkey in "Sign-in" of "Settings". You then come in with the fingerprint or face of your phone or computer.

From then on, everyone needs a passkey. To add a person, choose what they can do, make an **invitation link that works once**, and send it to them directly.

| Role | What they can do |
|---|---|
| Administrator | Everything |
| Viewer | Look at the dashboard. Receive notifications on their own phone or computer |

**Have two or more administrators, or make passkeys on two or more devices.** With only one, you cannot get in after losing it. If nobody can get in, [get a new console URL](install.md#8-1-get-a-new-console-url). Passkeys are made anew then, too.

## 7. Things that must not move by themselves

Mark the lock of the front door, the heating, and water valves **"By hand only"**. Neither Automations, nor API keys, nor an AI can move them. When a person does, they are asked once more.

Even so, this does not prevent a fault of the board itself. What is dangerous unless it stops should be [stopped on the board](automation.md).

## 8. Checklist

- [ ] The sign-in to the Cloudflare account is protected (two-factor authentication, or that of the GitHub or Google account you sign in with)
- [ ] You bookmarked the console URL
- [ ] There are no URLs or passwords in anything you published
- [ ] The API key of a page for others can only look
- [ ] What must not move by itself is marked "By hand only"
- [ ] If you added sign-in, there are two or more passkeys

---

See also: [Add more devices](fleet.md) / [Keep using it, or stop](operate.md)
