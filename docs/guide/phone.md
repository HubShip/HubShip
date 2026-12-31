# A phone as the trigger (draft)

You install no app (iPhone), or use one well-known app (OwnTracks). **It has not yet been tried from end to end with a real phone.** The receiving side was checked by imitating what the phones send.

The position itself (latitude and longitude) is not kept. What stays is only "arrived" or "left", and the name you gave the place.

## iPhone (Shortcuts)

1. In the Console, go to **"Automations"** and **"Make one from a common shape"**, and choose **"When my phone arrives or leaves, set something"**. Fill in the name of the place (for example `home`), arrive or leave, the target to set and so on, and make it.
2. Open the new Automation and give it a Webhook URL. It is shown only once.
3. In "Shortcuts" on the iPhone, go to "Automation", make a new one, choose "Arrive" (or "Leave") and pick the place. Set it to run at once, without asking.
4. Add the action "Get Contents of URL":
   - URL: the Webhook URL from step 2
   - Method: `POST`, request body: `JSON`
   - `event` … `arrived` (`left` when leaving)
   - `place` … **exactly the same text** as the name of the place in step 1

If you also want "leave", make another Automation in HubShip and another automation in Shortcuts.

## OwnTracks (iPhone, Android)

1. Write the Automation as JSON: `"when": { "hook": "owntracks", "place": "home", "event": "arrived" }`.
2. Give the new Automation a Webhook URL.
3. Set the mode of the app to HTTP, and put the Webhook URL from step 2 into the URL. **Do not use the encryption of the content (Encryption key),** because HubShip could not read it.
4. Make a place (Region) in the app. Its name is the same text as `place` in step 1.

- What happened while the phone had no signal arrives together later. Anything older than 15 minutes is only recorded and moves nothing.

## Rules

- Anyone who knows the Webhook URL can trigger that Automation. **Do not use it for what cannot be undone, such as opening a door lock.** If you think it has leaked, regenerate the Webhook URL (the old one stops working).
- The same place and direction counts only once a minute (Shortcuts).
