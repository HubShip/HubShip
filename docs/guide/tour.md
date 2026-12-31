# From beginning to end (draft)

How to install HubShip, use it, and stop. It describes HubShip as it will be when finished. What is not decided is marked 【Undecided】.

![The road from beginning to end: install, connect, look, be told, move, add, stop](img/fig-road.svg)

- If you are not sure yet whether to use it, start with [What you can do with HubShip](before.md).
- The example is the temperature of greenhouses: two thermometers, one fan, and a small screen at the entrance.
- How to put it into your own account is in [Installing](install.md).

## 0. What you need

- A Cloudflare account. The free plan will do.
- A browser, on a computer or a phone.
- The devices you want to connect. Without any, you can start by trying things from the screen.

No other sign-up is needed, and it costs nothing (chapter 4 of [What it should be](../vision.md)). If your use grows, you can choose Cloudflare's paid plan.

## 1. Install it

Place one HubShip Worker on your own Cloudflare account. There are two ways ([Installing](install.md)).

- Fork it on GitHub and connect Cloudflare. No commands.
- Clone it and run `npx wrangler deploy`.

## 2. Sign in for the first time

1. As soon as it is installed, open the top of the address. You are sent to the console.
2. Bookmark the page that opens. This is the console URL. Nothing else leads to it.
3. At first there is no authentication: whoever knows the URL can do everything. When you want to tell people apart, turn on authentication with passkeys.

This is the **control screen**. Devices, settings and actions are handled here.

## 3. Make a place and connect a device

1. Make a place. Call it "Greenhouse 1".
2. Add a device and call it "Thermometer A". Its key is shown once.
3. Load a sample program onto the device. All you fill in is the address and the key. There are samples for microcontrollers (Arduino), JavaScript and Python.
4. When the device starts to talk, it appears in the list.

- Without a device, you can send values from the screen in its place.
- To add many of the same kind, make one joining key. The devices then join by themselves.

## 4. Look at the values

Open the **screen for looking at values**. It is separate from the control screen. 【Undecided: how it is opened and entered】

1. Choose the place "Greenhouse 1".
2. Today's graph appears. Leave it open, and new values are added as they arrive.

   ![The screen for looking at values: two greenhouses, yesterday](img/view.png)
3. Choose "Yesterday". You can pick a day and go further back. 7 days, 30 days and a year are shown summed up.
4. Lay thermometers A and B over each other to compare. Narrow it down to what you want to see.

- What is shown is decided on the control screen. 【Undecided: how】
- Opening this screen uses hardly any of the free allowance.
- Values go into a "Dataset", not into the device. When a thermometer breaks and is replaced, the graph of Greenhouse 1 goes on. 【Undecided: what a Dataset is called】

**If you only want to keep values and look at them, it is complete here.** From chapters 5 to 8, add only what you want. Looking after it and its records is from chapter 9.

## 5. Be told

1. On the control screen, allow notices in the browser, on a phone or a computer. On an iPhone, add the page to the Home Screen first.
2. Make a rule: "When Greenhouse 1 stays above 32°C for 15 minutes, tell me."
3. Make another: "When a device goes silent, tell me."

![A list of notices: hot, back to normal, still open](img/told.png)

- You are also told when it is back to normal. The same thing does not ring again and again.
- Email or Slack is an extra: it takes a domain of your own or an account with another service.

## 6. Let it run by itself

1. Add the device with the fan.
2. Make a rule: "Above 32°C for 15 minutes, run the fan. Below 31°C for 5 minutes, stop it."
3. The clock works as well: "Open at 6 every morning."

- It can wait and take back: "If it has not cooled after 5 minutes, tell me."
- Why it ran, or did not, can be followed afterwards.

## 7. Move things by hand

- On the control screen, choose the fan and press the button to run it.
- You can move many at once: everything with the tag "fan".
- Right after you moved something by hand, the rules give way to you.

## 8. Show it on a screen

1. Add the small screen at the entrance as a device, too.
2. Decide: "Show the temperatures of Greenhouse 1 and 2 on this screen, highest first."
3. However many screens there are, they change together.

![A device's screen: the numbers of three shops, largest first](img/shop.png)

## 9. Add more, and look after them

- The list shows where each device is and whether it is running.

  ![The list of connected things](img/devices.png)
- When a device breaks, replace it and give it a new key. Its name, its records and its rules go on.
- Settings can be changed for many at once. They also hold for devices added later.
- You can invite people. For each place, choose whether they may look, use, or change. Only the owner can invite.

## 10. What to do with the records

That is for you to decide.

- How long to keep every value. Let them expire, or keep them for good.
- Whether to stay within the free allowance or pay for more.

## 11. Take it out, and stop

- "Take everything out" on the control screen saves values and settings to a file. Graph values can also be saved as CSV.
- To stop, remove the Worker you installed. 【Undecided: how. It will be decided together with installing】

## 12. Move to a new version

- When there is a new version, the control screen says so.
- Whether to install it is for the owner to decide. 【Undecided: how. It will be decided together with installing】
- Connected devices stay connected.
