# Keep using it, or stop

No company runs HubShip for you. Backing up and updating are up to you. But there is no server to look after, so there is nothing to do every day.

## 1. What to do at the beginning

- **Send a test notification.** Press "Send a test" in a destination under "Notifications" and see it arrive. Without a destination, messages only stay on that page. Let one of them also take what HubShip says about itself.
- **Make "tell me when it stops coming".** It is in chapter 5 of [Let it run by itself](automation.md). Let it cover all devices.
- **See whether mail from Cloudflare reaches you.** When the free share is used up, HubShip stops as well, so HubShip cannot tell you that.

## 2. What to look at now and then

| When | What |
|---|---|
| Once a week | How much was used, on the Cloudflare dashboard (open it from "Settings"). Devices that stopped |
| Once a month | Make a backup. What is left in the batteries |
| Once a year | Delete API keys and URLs you do not use. Go through the list of people |

> **Silence does not prove that it is running.** If everything stopped, no notification comes either. Make one Automation that says "I am running" every morning at 7, and you will notice the morning it does not.

## 3. Update

It keeps running if you do not. HubShip never rewrites itself. How to do it is in [Set up HubShip](install.md#6-updating). Before a big change, make a backup.

## 4. Make a backup

"Export everything" in "Settings" gives you one file. Each line is one item of JSON, so people can read it too. Keep it **outside Cloudflare**, for the day you cannot get into the account.

| Included | Not included |
|---|---|
| Channels and records, devices (name, tags, identifier, settings), Automations, files | URLs and API keys, passkeys, secrets |

URLs and keys are left out so that losing the file does not open your HubShip. All the values can still be read, so take care where you keep it.

If you only want what is on a graph, take it as CSV from "Data".

## 5. When you deleted something by mistake

Up to 30 days back, "Back to an earlier moment" in "Settings" can undo it. No backup is needed.

1. **First export how it is now.** Going back loses the values that came in since.
2. Choose the moment to go back to. The time just before the mistake will do: it may go back to about two minutes earlier than that, never to later.

The URLs keep working.

## 6. Restore from a backup, move house

A backup goes into **an empty HubShip that was just placed**. Moving to another Cloudflare account takes the same steps.

1. Place a new HubShip and restore the backup.
2. Make a connection URL and put it into the devices. Their identifiers are the same, so **they come back to their own names and records.**
3. Enter the secrets again, add the people again, allow notifications again. Choose the people of your destinations again, too (until then they reach everyone), and enter the URLs of other services again.
4. When all devices send to the new one, delete the old HubShip.

You cannot walk to a board far away to change its URL. If you plan to move, [send out](fleet.md#6-replace-the-program-from-afar) a program with the new URL from the old HubShip. **Try it on one first.** If it is wrong, you can no longer reach that board.

We advise you to practise restoring once, with a HubShip for trying out.

## 7. Hand it over

- Add a person to the Cloudflare account, or hand over the whole account.
- Give them the console URL, and have them make a new one.
- Write down which board is where. If the place is in the name of the device, the list already says so.

## 8. Stop

1. Export what you need.
2. **Switch off the boards.** Otherwise they keep sending to something that is gone.
3. On the Cloudflare dashboard, delete the Worker of HubShip. Everything it kept goes as well, and cannot be brought back.
4. Delete the Webhook URLs you registered with other services. Renew the secrets you had entrusted to it, on the side of those services.

Even if the people who make HubShip stop, what you placed keeps running. The program is public, so you can mend it yourself.

## 9. When the console does not open

| Look at these in order | What it tells you |
|---|---|
| Did you open it from the bookmarked URL? | `https://address/` alone shows only a page that explains. If you lost the URL, [get a new one](install.md#8-1-get-a-new-console-url) |
| Is there mail from Cloudflare? | The share of the day is used up. It comes back at midnight universal time |
| [The status page of Cloudflare](https://www.cloudflarestatus.com/) | Something is broken on the side of Cloudflare |
| Did you just update? | Go back to the one before, from "Deployments" |

---

See also: [Keep URLs and keys safe](security.md) / [What fits for free](costs.md)
