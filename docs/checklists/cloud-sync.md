# Cloud sync: round-trip checklist

Run this by hand. There is no test database yet, so this checklist writes to the real Architecture project. Use the owner account and one test detail that you can delete later. Never write a password, sign-in link or key into this file. Tick a box only when you saw what the step says to expect.

**Before you start**

- A browser with internet (Chrome or Safari). The sandbox cannot reach the Supabase library, so this cannot be run from there.
- The owner's email address and password, or the sign-in link sent to that address.
- A second device or a second browser profile for Step 9, and a fresh (private) browser window for Step 7.
- A detail with at least one recording and at least one scene, so there are recordings and pictures to check.

## Step 1: Sign in

Do: Open the app page in the browser. Go to Library, then Cloud. Enter the owner email and password, then press Sign in.

Expect:

- The Cloud button dot turns green (title: "Connected to the cloud").
- The sign-in box goes away and the Cloud list appears, showing "Nothing uploaded yet" or the details already uploaded.

- [ ] The sign-in box goes away and the Cloud list appears.
- [ ] The Cloud dot is green.

## Step 2: Note what the test detail looks like before upload

Do: Open the test detail. Write down its name, its scale, its tags and its star rating (the stars on its library card). Count its scenes and recordings from the log or the recordings list.

Expect: You have written down the name, the tags, the rating, the number of recordings and the number of scenes. These are the values Steps 4, 7 and 9 compare against.

- [ ] Name, scale, tags and rating are written down in the table at the end of this file.
- [ ] Recordings and scenes are counted.

## Step 3: Upload

Do: Project info, then Upload to cloud.

Expect, in order, as small messages at the bottom of the screen:

- "Preparing the upload…"
- "Detail saved."
- "Uploading 1 of N." and so on, one for each file, up to N.
- "Uploaded "<name>": N recording(s)." with the same count as Step 2.

Then the test detail's card in the library shows a green dot ("In the cloud, uploaded <date>").

- [ ] All the messages appear in that order, and the last one gives the right recording count.
- [ ] The library card shows the green upload dot.

## Step 4: Check the cloud list

Do: Library, then Cloud.

Expect: The test detail is in the list with the same name as Step 2. Its tags and its star rating match Step 2. Its picture (preview) shows the drawing.

- [ ] The name matches.
- [ ] The tags match.
- [ ] The star rating matches.

## Step 5: Reload

Do: Reload the page (a hard reload, or close the tab and open it again). Sign in again if asked.

Expect: The Cloud dot is green again. The Cloud list still shows the test detail, with the same name, tags and rating. Nothing reverts to the values from before Step 3.

- [ ] After reload the cloud list still shows the test detail.
- [ ] Nothing has changed since Step 4.

## Step 6: Open the cloud copy

Do: Library, then Cloud, then tap the test detail's card and press Open.

Expect: The detail opens on the sheet with the same drawing as before the upload. The scene pictures and recordings are still there.

- [ ] The detail opens and its drawing looks like it did in Step 2.

## Step 7: Download on a clean browser, then compare

Do: In a fresh private window (no local copy of the test detail), open the app page, sign in, go to Library, then Cloud, then open the test detail. The browser asks nothing, because there is no older local copy.

Expect: The detail opens and is saved on this browser. Compare it with Step 2:

- [ ] The name is the same as Step 2.
- [ ] The tags are the same as Step 2.
- [ ] The star rating is the same as Step 2.
- [ ] The drawing has the same lines, notes, dimensions and hatches, in the same places.
- [ ] The scale is the same as Step 2.

## Step 8: Check recordings and the bucket

Do part A in the app, and part B in the Supabase dashboard for the Architecture project, signed in as the owner.

Part A, in the app: Library, then Cloud. Tap the test detail's card, then press Recordings in the panel that opens. The back button reads "← All uploads".

Expect: Each recording is listed with its date and length. Its audio plays from the start, and its scene pictures show with their words and times. Play to the middle of a long recording and check the sound is near the picture.

Part B, in Supabase (table editor and storage):

- `sketch_details`: one row whose `local_id` is the test detail's id.
- `sketch_recordings`: one row per recording from Step 2, each with that row's `detail_id`.
- `sketch_snapshots`: one row per scene from Step 2.
- Storage bucket `sketch-media`: one folder named after the detail id, holding `metadata.json` and `parallel.json`. Under it, one folder per recording holding `audio.<ext>` (where a recording had audio) and one `scene-NN.jpg` per scene.

Expect: The counts in part B match Step 2 exactly. The bucket is private, so the files open only while signed in.

- [ ] The recording list shows the right recordings, and the audio plays.
- [ ] The scene pictures show with the right words.
- [ ] One `sketch_details` row, the right number of `sketch_recordings` and `sketch_snapshots` rows.
- [ ] The `sketch-media` folder for the detail has `metadata.json`, `parallel.json`, and the audio and scene files for each recording.

## Step 9: Second device

Do: On a second device (the iPad, or another browser), open the app page, sign in with the owner email, go to Library, then Cloud.

Expect: The same test detail is listed, with the same name, tags and rating as Step 2. Open it. The drawing, recordings and scene pictures match what the first device shows.

- [ ] The second device lists the test detail with the same name, tags and rating.
- [ ] The drawing on the second device matches the first device.
- [ ] The recordings play on the second device.

## Step 10: Failed upload is reported and the local copy stays

Do:

1. On the first device, open the test detail, add one visible note to it (so the local copy changes after Step 3).
2. Turn the network off (airplane mode, or DevTools → Network → Offline). Stay signed in.
3. Press Project info, then Upload to cloud.

Expect:

- A message starting "Upload failed:" with the browser's reason.
- The note you added is still on the sheet. The local copy did not change.
- The test detail's card dot is orange, not green. Its tooltip reads "Changed since it was uploaded on <date>", so the failed upload did not mark it as uploaded.
- The Cloud dot turns orange while the browser is offline.

Then turn the network back on and press Upload to cloud again.

Expect: "Uploaded "<name>": N recording(s)." The card dot goes green. The new note shows up in the cloud copy when it is opened on the second device (repeat Step 9).

- [ ] The "Upload failed:" message appears when offline.
- [ ] The note is still on the sheet after the failure.
- [ ] The card dot is orange after the failure, not green.
- [ ] The Cloud dot is orange while offline.
- [ ] After the network is back, upload succeeds and the note reaches the second device.

## Step 10b: Two devices changed the same detail (DEC-006, the newer copy wins)

Case 1, the cloud copy is newer (device B's copy is the older one):

1. Device B: open the test detail from the Cloud list. Add one note (note B1). Do not upload.
2. Device A: open the test detail, add a different note (note A1) after step 1, then press Upload to cloud and wait for "Uploaded".
3. Device B: press Upload to cloud.

Expect at step 3: the message "A newer copy from another device was loaded. Your copy is saved as a version." Device B's sheet now shows note A1 and not note B1. In Supabase, table `sketch_versions` has a new row for the test detail, with the next version number and `label` "v" followed by that number. Its ZIP in `sketch-media` (folder `<detail id>/versions`) shows note B1.

Case 2, this device's copy is the newer one (the cloud copy changed after device B last saw it):

4. Device B: open the test detail from the Cloud list, and do not change it. Note the time.
5. Device A: add note A2, then press Upload to cloud and wait for "Uploaded".
6. Device B: add note B2 after step 5, then press Upload to cloud.

Expect at step 6: no load message, and the upload goes ahead. The cloud copy shows B2. A new `sketch_versions` row holds the copy with A2 (the copy that lost).

- [ ] Case 1: device B loads A's copy, the message is shown, and B's note B1 is kept as a version.
- [ ] Case 2: the newer copy (B2) is uploaded, and A's copy (A2) is kept as a version.

## Step 11: Clean up and record the result

Do: In Library, then Cloud, press the × on the test detail's card ("Move to the cloud recycle bin"). Then, only if the owner agrees, open Library, then Recycle bin, and press Delete for good. Note the date and the results below.

Expect: The test detail is gone from the cloud list, and the copy on this browser is still there.

- [ ] The test detail is out of the cloud list. If it was deleted for good, its `sketch-media` folder and table rows are gone too.

## Record

Run by: ________________

Recorded date: ____ / ____ / ________ (write the date of this run here)

Device and browser (first device): ________________

Device and browser (second device): ________________

Test detail values (from Step 2):

| Item | Before upload (Step 2) | Cloud list (Step 4) | Clean browser (Step 7) | Second device (Step 9) |
| --- | --- | --- | --- | --- |
| Name | | | | |
| Tags | | | | |
| Star rating | | | | |
| Scale | | | | |
| Recordings | | | | |
| Scenes | | | | |

Notes:

- [ ] Every step above was run and every box ticked, or the step was noted as failing with what was seen.
- [ ] The date above is written in.
