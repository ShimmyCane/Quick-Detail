# Two devices, one detail: what happens today

This page records how the app behaves now when the same detail is changed on two devices. It describes the code at commit 53718de. It does not change the behaviour. The rule is the owner's decision, and the options are listed at the end.

Short answer: **the last save wins.** The copy uploaded last replaces the cloud copy completely. Nothing compares the two copies, and no older version is kept.

## What happens today, step by step

1. **Both devices start from the same detail id.** A detail uploaded from device A keeps its id (`local_id`) when device B opens it from the cloud. `openCloudDetail` in `sketch/app/cloud-ui.js` copies that id, so both devices are editing rows with the same key.

2. **Device A edits the detail.** Each change calls `changed()` in `sketch/app/changes.js`. That sets `detail.modified` to the device's clock (`Date.now()`) and saves the detail on this device only (`saveDetail` in `sketch/app/details.js`, to the device's own database). Nothing goes to the cloud yet.

3. **Device B edits the same detail** in the same way, with its own clock and its own local copy.

4. **Device A uploads.** Project info, then Upload to cloud, runs `uploadToCloud` in `sketch/app/cloud-ui.js`. It builds the plan with `SK.cloudPlan` in `sketch/cloud.js`. The plan's detail row carries `updated_at` set from A's `modified` time, and the whole drawing (`items`), name, scale, tags and metadata (rating and preview).

5. **The write is an upsert keyed by `local_id`.** `SK.Cloud.upload` calls `upsert` with `onConflict: 'local_id'`. The database row is replaced with A's values. The upload makes no read of the cloud copy first, so it never looks at the cloud `updated_at`.

6. **Recordings, snapshots and media are also upserted** by their own ids, and the files in the bucket are written with `upsert: true`. Rows or files that are not in the new plan are not deleted. So a recording that exists only in the cloud stays there.

7. **Device B uploads later.** The same upsert runs with B's drawing and B's time. A's drawing is gone from the detail row. Any change A made that B did not have is lost. No history table exists, so it cannot be recovered from the cloud.

8. **Other cloud writes skip the upload and skip the check too.**
   - `setTagsItems` (Edit tags) writes tags and the whole drawing, and sets `updated_at` to now.
   - `rename` writes the name and sets `updated_at` to now.
   - `setRating` writes only the rating inside `metadata`, and does not change `updated_at`.
   Each is a direct write, and each is last write wins. A tag edit on one device can replace the drawing that the other device uploaded.

9. **Opening on the other device compares times, but only on open.** When device B opens the cloud copy and already has a local copy, `openCloudDetail` checks whether the cloud `updated_at` is later than the local `modified`:
   - If the cloud is later, the person is asked "Replace it with the cloud version?". OK replaces the local copy with the cloud drawing. Cancel keeps the local copy.
   - If the local copy is later or the same, the local copy is kept with no question.
   Opening does not write to the cloud. The next upload from that device overwrites the cloud copy again.

10. **The green and orange dot is local only.** `uploadDot` compares the local `modified` with the local record of the last upload (`markUploaded`). It says nothing about whether another device has changed the cloud copy since. A detail can show green while the cloud copy was replaced from another device.

11. **"Later" means the device's clock.** The time used in `updated_at` is the device clock at the moment of the edit. The database does not set it. If two clocks disagree, the "later" copy is the one whose clock is ahead.

## Options for the owner

Each option is a rule for step 4 and step 9. Each one needs a decision from the owner before any build.

### A. Keep both copies

When the upload finds that the cloud copy has changed since this device last saw it, it saves this device's copy as a new detail (a new id, with a note that it came from a conflict). Nothing is overwritten.

- **Cost:** the library gets duplicates. The owner has to merge them by hand. Recordings and scene pictures belong to one detail, so the device has to decide which copy keeps them, or copy them. Storage use grows with each conflict.
- **Format change:** yes. The device needs to know the cloud `updated_at` it last saw for each detail, and a conflict copy needs a marker. The marker can go in the metadata JSON (a new field in `wall-sketch/metadata-1`, or a new format version). No table column is strictly needed, because a new row with a new `local_id` is enough, and `parent_local_id` could link the copy to the original.

### B. Ask the person

When the upload finds that the cloud copy has changed, the app stops and asks: keep this device's copy, keep the cloud copy, or open both side by side. The choice is then carried out.

- **Cost:** the person must be there to answer. Background or offline uploads cannot ask, so they wait. The app needs to read the cloud copy before writing, which adds a read to every upload. The screen needs a new choice dialog.
- **Format change:** no database change. The device must store the cloud `updated_at` it last saw for each detail. That lives in the device's own store (like the `uploads` record today), not in the saved cloud format.

### C. Prefer the newer copy

When the cloud copy is newer, the upload is skipped (or the cloud copy is taken), and the older copy is dropped without asking. The newer copy is the one kept.

- **Cost:** the older edit is lost with no warning. Because the time comes from the device clock (step 11), a device with a wrong clock always wins. To make it fair, the time must come from the server, not the device.
- **Format change:** a database change is needed for a fair rule. Today `updated_at` is written by the device. A trigger or a conditional write (`update ... where updated_at < new value`, as a database function) would make the server set or check the time. That is a change to the table or to its functions. With device clocks only, no database change is needed, but the rule is only as good as the clocks.

## Not decided here

- Merging the drawings item by item would keep both sides' changes, because each item already has its own id. It would need a record of deleted items, so that a removal on one side is not undone by the other. That is a saved-format change (a new field for removed items) and is listed only as a possible later step.
- The owner chooses the rule. This page does not recommend one.

## Where the code is

- `sketch/cloud.js`: `SK.cloudPlan` (the plan, with `updated_at` from the device), `SK.Cloud.upload` (the upsert), `setTagsItems`, `rename`, `setRating`.
- `sketch/app/cloud-ui.js`: `uploadToCloud`, `buildUpload`, `openCloudDetail`, `markUploaded`, `uploadDot`.
- `sketch/app/changes.js`: `changed()` sets `detail.modified`.
- `docs/supabase-sketch.sql`: the tables. `updated_at` has a default of `now()` on insert, but the upsert always sends a value, so the default does not apply on update.
- `tests/cloud-conflict.js`: the checks that pin down steps 4 to 6 and 11, and print the WAIT line.
