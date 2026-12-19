# Detail record format

This page describes the detail record as the code writes it today. The code is the source of truth. Where this page and the code differ, section 7 says so. `tests/format-doc.js` checks this page against `sketch/`.

Every name in backticks here is a field, a kind, or a value the code uses.

## 1. What a detail is

A detail is one sheet: a drawing in real inches, with notes, dimensions, hatches, pictures and references to other details. Each detail is stored as one record in the browser's IndexedDB, store `details`, keyed by its `id`. Its JSON parallel is stored beside it in store `parallels` (section 6).

## 2. Detail record: top-level fields

| Field | Type | Meaning | Written by |
| --- | --- | --- | --- |
| `id` | string | Unique id of the detail. Starts with `d`. See section 5. | `newDetail` in `sketch/app/details.js` |
| `name` | string | The title. An unnamed sketch is `Untitled 0001`, `Untitled 0002`, and so on. | `newDetail`; set to that default on open when it is missing (`withDefaults` in `sketch/app/details.js`, open copy only); renamed in `sketch/app/panels.js` and `sketch/app/library-info.js`; set from the cloud row by `loadCloudCopy` in `sketch/app/cloud-ui.js` |
| `scale` | string | A key from `SK.SCALES` in `sketch/units.js`, for example `3"=1'-0"`. Its `factor` is real inches per paper inch. The default is `3"=1'-0"`, factor 4. | `newDetail`; `withDefaults` in `sketch/app/details.js` (open copy, an unknown or missing scale becomes the default); `sketch/app/changes.js` (undo and redo); `sketch/app/editor.js` (scale picker); `sketch/app/panels.js` and `sketch/app/library-info.js` (copies); `loadCloudCopy` in `sketch/app/cloud-ui.js` |
| `tags` | array of strings | Labels such as `wall`, `door`. Fixed names are in `FIXED_TAGS` in `sketch/app/base.js`. An unnamed sketch starts with `TEMP`. | `newDetail`; `withDefaults` in `sketch/app/details.js`; `sketch/app/tags.js` (Edit tags); `sketch/app/panels.js` (Info panel, and copies); `loadCloudCopy` in `sketch/app/cloud-ui.js` |
| `items` | array of items | The sheet contents, in drawing order. Section 3 lists the item kinds. | `sketch/app/draft.js`, `sketch/app/tools.js`, `sketch/app/panels.js`, `sketch/app/branches.js`, `sketch/author.js` and others |
| `parentId` | string or null | The `id` of the detail this one branched from. `null` for a main line. | `newDetail` (null), `branchFrom` and `saveAs` in `sketch/app/branches.js`; `openCloudDetail` in `sketch/app/cloud-ui.js` (copy) |
| `fork` | object or null | `{ step }`: the number of the scene in the parent that this branch came from. `null` or absent for a main line. | `branchFrom` and `saveAs` in `sketch/app/branches.js`; `sketch/app/log.js` and `sketch/viewer.js` when a scene is deleted |
| `created` | number | Milliseconds since 1970. Set once, when the detail is made. | `newDetail`; `openCloudDetail` in `sketch/app/cloud-ui.js` (copy) |
| `modified` | number | Milliseconds since 1970. Set when the detail changes. | many paths, for example `sketch/app/changes.js`, `sketch/app/tags.js`, `sketch/app/panels.js` |
| `rating` | integer 0 to 5, or null | Star rating. A new detail starts at 1. 0 means cleared. See section 7 for null. | `newDetail` (1); `setRating` in `sketch/app/library.js`; `openCloudDetail` and `loadCloudCopy` in `sketch/app/cloud-ui.js` (from the cloud row's `metadata.rating`) |
| `fireRating` | string, optional | Fire rating, separate from `rating` (DEC-007). The codes are `1hr`, `2hr`, `3hr` and `4hr`, shown as "1 hour", "2 hour", "3 hour" and "4 hour". Absent means Unrated, which is the value the app shows for it. The field is written only when the detail is not Unrated, so the stored record stays small: Unrated removes it. Any value that is not one of these codes reads as Unrated. Old records have no field and are not changed. The codes and labels are `SK.FIRE_RATINGS` in `sketch/core.js`. The cloud row carries the same code in its `metadata` as `fire_rating` (null when Unrated), so the table needs no column. | `setFireRating` in `sketch/core.js`, called from the Info panel in `sketch/app/panels.js`; `openCloudDetail` and `loadCloudCopy` in `sketch/app/cloud-ui.js` |
| `schema` | string | `quick-detail/detail-1`. Added by `SK.DB` to every write to the `details` store (both `put` and `putMany`). Other stores, such as `parallels`, are not stamped. Records saved before this field existed have none. A record with no schema opens read-only (DEC-004, `readOnlyIds` in `sketch/app/base.js`): it can be looked at, but no change is saved to it. | `SK.DB` in `sketch/store.js` |
| `deletedAt` | number or null | Set when the detail is moved to the recycle bin. `null` after a restore. Absent on a detail never moved to the bin. | `moveToBin` and `restoreDetail` in `sketch/app/bin.js`; `deleteDetail` in `sketch/app/branches.js` (sets it directly, then saves) |
| `cloudSeen` | number, optional | The cloud `updated_at` (milliseconds since 1970) this device last saw for the detail. Set after an upload, and when a cloud copy is opened or loaded here. It is what the two-device rule compares with the cloud copy (`SK.decideSync` in `sketch/cloud.js`, DEC-006). Absent on a detail never uploaded or opened from the cloud; then the upload record in store `kv`, key `uploads` (written by `markUploaded` in `sketch/app/cloud-ui.js`, read by `lastSeenOf`) is used instead. | `uploadNow` in `sketch/app/cloud-ui.js` (called by `uploadToCloud`); `loadCloudCopy` and `openCloudDetail` in `sketch/app/cloud-ui.js` |

A detail's `items` is the only part of the record that holds drawing. The other fields are metadata.

Fields that exist only in memory and are not part of the stored record: `cloud`, `preview` and `itemsLoaded` are set on the cloud rows that `fromCloudRow` in `sketch/app/cloud-ui.js` turns into details for the library. The paths that save a detail copy only the stored fields above, so these are not saved.

The cloud copy is a row in `sketch_details` (`SK.cloudPlan` in `sketch/cloud.js`). Its `local_id` is the detail `id`, and it keeps `name`, `scale`, `tags` and `items`. `parent_local_id` is the record's `parentId`, `fork_step` is `fork.step`, and `updated_at` is `modified`. The row's `metadata` holds the keys of `SK.detailMetadata` in `sketch/analyze.js` (`format`, `detail`, `summary`, `tags`, `elements`, `scenes`, `recordings`, `generated`), plus `rating` (1 when unrated), `fire_rating` (the code, or null when Unrated) and `preview` (set by `setPreview`). The client also reads and writes `id`, `parent_id`, `created_at`, `deleted_at` (the cloud recycle bin, `softDelete` and `restore`) and `version` (`saveVersion`). Recordings and snapshots are separate tables and are not described here.

## 3. Sheet items

Every item has `id` (section 5) and `kind`. The kinds the code makes are `stroke`, `note`, `dim`, `hatch`, `image` and `block`.

Fields shared by every kind:

- `id`: unique within the detail.
- `kind`: one of the six kinds below.
- `c`: the pen colour. `ink` (the default), a name from `SK.PENS` in `sketch/units.js` (yellow, red, blue, green, magenta, grey, orange, purple), or a `#rrggbb` colour. Not on `block` items.
- `grp`: the id of a group (`g` prefix). Set when items are grouped, removed when the group is taken apart (`sketch/app/selection.js`).

### `stroke`

A pen line. Made in `startStroke` in `sketch/app/tools.js`. `sketch/author.js` makes them from a drawing spec.

- `t0`: milliseconds from the start of the recording in progress. It is `0` when no recording is running.
- `w`: the line width in real inches. It is the pen weight times the scale factor. The weights in paper inches are `w1` 0.01, `w2` 0.02, `w3` 0.035, `w4` 0.06 (`SK.WEIGHTS`).
- `pts`: a list of points `[x, y, pressure, dt]`. `x` and `y` are real inches. `pressure` is 0.5 when the device gives none. `dt` is milliseconds from `t0`. Points closer than 1.5 screen pixels to the last one are not added.

### `note`

Text with one or more leader arrows. Made in `sketch/app/draft.js` and by `sketch/author.js`.

- `text`: the words. Line breaks are made when the note is drawn, from `width`.
- `at`: `[x, y]` of the top-left corner of the text box, in real inches.
- `width`: the box width in real inches.
- `height`: the box height in real inches, or `null` for automatic.
- `size`: the text height in paper inches. Multiply by the scale factor for real inches. `SK.PAPER.text` (3/32 in) is the default. A note the person resized keeps its size here.
- `justify`: `auto` in every path the code makes.
- `leaders`: a list of `{ id, tip, bends, arrow }`. `tip` is `[x, y]` in real inches, where the arrow points. `bends` is a list of `[x, y]` corners, normally empty. `arrow` is `filled` by default. The `id` is unique within the note. The app makes `l` ids (`sketch/app/draft.js`). `sketch/author.js` makes the item's id, then `l`, then the leader's index (for example `j3l0`).

### `dim`

A dimension. Made in `buildDim` in `sketch/app/draft.js` and by `sketch/author.js`.

- `mode`: `ortho`, `aligned` or `angular`. Angular dimensions have no spec form in `sketch/parallel.js`; they stay in the exact items list only.
- `p1`, `p2`: the two measured points, `[x, y]` in real inches.
- `vertex`: the corner point. Angular only.
- `at`: `[x, y]`, the point the dimension line runs through, in real inches.
- `orient`: the orientation chosen for an `ortho` dimension. Set when `mode` is `ortho`.
- `text`: `null` for the measured length. A string replaces it.
- `size`: the text height in paper inches, as for `note`. The default is `SK.PAPER.text`. A dimension the person resized keeps its size here.
- `end`: `tick` in every path the code makes.
- `roundTo`: `null` in every path the code makes. The rounding used is the setting in `sketch/app/base.js`.

### `hatch`

A fill pattern inside a closed shape. Made in `hatchUp` in `sketch/app/draft.js` and by `sketch/author.js`.

- `pattern`: a pattern key from `sketch/hatch.js`, for example `wood1`.
- `pts`: a closed polygon, `[[x, y], ...]`, in real inches.
- `outline`: `true` to draw the outline too.

### `image`

A picture on the sheet. Made in `sketch/app/panels.js`, from a picked file or from a library image.

- `src`: a JPEG data URL, quality 0.85.
- `name`: the file name without its extension.
- `at`: `[x, y]` of the top-left corner, in real inches.
- `w`, `h`: the size in real inches.
- `noPrint`: `true` when the picture is left out of printing and export. `sketch/app/panels.js` sets it to `true` when a picture is added to a sheet, and to `false` when a picture is kept as its own library detail (`acceptImage`).
- `rot`: the turn in radians. Optional, set by the rotate handle.

### `block`

A reference to another detail, drawn inside this one. Made in `sketch/app/branches.js`. Its source's lines are not copied into this record.

- `sourceId`: the `id` of the detail it shows.
- `at`: `[x, y]` offset in real inches, in the host's coordinates.
- `k`: the size multiplier, from 0.05 to 20 (clamped in `sketch/app/tools.js`). `1` when inserted.
- `opacity`: `0.4` when inserted.
- `print`: `false` when inserted. `true` includes it in print and export.

## 4. Units and coordinates

- All geometry is in real inches, the size of the thing on the paper. Points are `[x, y]`.
- `y` grows downward, as on the canvas. A point with a larger `y` is lower on the sheet.
- The scale does not change geometry. Text heights, arrows, ticks and gaps are stored or drawn in paper inches and multiplied by the scale factor (`factor` from `SK.scaleOf`, in `sketch/units.js`). So the same detail at another scale keeps its notes the same size on paper.
- The screen is in CSS pixels. `SK.toScreen` and `SK.toWorld` in `sketch/paint.js` map between sheet and screen with the view `{ x, y, z }`: `x` and `y` are the sheet point at the top-left of the screen, in real inches, and `z` is screen pixels per real inch.
- The format fixes no origin. Any point is allowed, including negative ones.

## 5. IDs

- `uid(prefix)` in `sketch/app/base.js` makes an id from the prefix, the time in base 36, a counter, and three random characters.
- Prefixes: `d` detail, `s` stroke, `n` note, `l` leader, `m` dimension, `h` hatch, `i` image, `b` block, `g` group, `r` recording, `j` for an item made from a spec in `sketch/author.js` (`j` plus the position in the spec). The `l` leader ids of an item made by `sketch/author.js` are the item's id plus `l` and the leader's index (section 3).
- An id must be unique within a detail. Leaders are unique within their note. The code checks item ids when a detail opens (`uniqueItemIds` in `sketch/app/details.js`, DEC-005): each later item whose id is already used gets a new `i` id in the open copy, and the stored record changes only at the next save, after an edit. Section 7 says more.
- Items copied in from a block ("Copy in") get new ids with the `i` prefix, whatever their kind (`SK.copyInBlock` in `sketch/blocks.js`, called from `copyInBlock` in `sketch/app/branches.js`).

## 6. The parallel file (kept separate)

The parallel is a separate record, not part of the detail record. It is built by `SK.parallelOf` in `sketch/parallel.js`, stored in the `parallels` store keyed by the detail's `id`, and written as a live JSON file while drawing.

- Its schema is `quick-detail/parallel-1` (`SK.PARALLEL_SCHEMA`).
- Its top-level keys are `schema`, `saved` (the time of the write, as ISO text), `detailId` (the detail's `id`), `detail` (the block below), `spec` (the drawing spec), `items` (the exact sheet items) and `takes` (the recordings).
- `spec` holds `name`, `scale`, `tags` and `items`. Each entry in `spec.items` is one of five kinds:
  - `line` (a stroke): `pts` (each point once), `weight` (`w1` to `w4`), and `pen` (left out for ink).
  - `hatch`: `pattern`, `pts`, `outline` and `pen`.
  - `note`: `text`, `at`, `width`, `arrow`, `pen`, `tip` (one arrow) or `tips` (several), and `text_scale` when it is set.
  - `dim`: `mode` (`ortho` or `aligned`), `p1`, `p2`, `at`, `end`, `pen`, and `text_scale` when it is set. Angular dimensions are left out.
  - `block`: `sourceId` and `at`. It is a reference only (section 7 says what the author does with it).
- The `detail` block holds `name`, `scale`, `tags`, `parentId`, `fork`, `created`, `modified`, `rating` and `fireRating`, so the JSON is a full copy of the record (DEC-005, DEC-007). A field the record does not have is written as `null` (`rating` is `null` when it is not rated; `fireRating` is the code, or `null` when Unrated). It also holds any other field the detail has that the parallel does not know, so unknown fields are kept. `schema` and `items` are not in the block: `items` is in the parallel's own `items` list.
- Each entry in `takes` has `id`, `created` (ISO text, or `null`), `duration`, `recording` (`true` for a take still in progress; the live take has the id `live`), `scale`, `base`, `commands` (the events), `speech`, and `scenes`. Each scene has `start`, `end`, `text`, `items` (the item ids) and `marked`.
- `text_scale` is an optional number on a `note` or `dim` entry in `spec.items`: the text size as a multiple of the paper text size (`SK.PAPER.text`). The parallel writes it only when the item's `size` is not the default, so `text_scale 2` is a note at twice the paper size. A note or dim with no `text_scale` opens at the paper size, as it always did. `sketch/author.js` reads it back. It also reads two more forms, which the parallel does not write: a `text_scale` on the spec itself, which applies to every note and dim (a number, or an object of classes such as `{ "note": 4, "dim": 3.5 }`, where a note takes the class named by its `text_class`, default `note`, and a dim takes `dim`), and an item's own `text_scale`, which wins over the spec-level one.
- `sketch/author.js` reads a parallel file through its `spec` block, when `schema` is `quick-detail/parallel-1`.
- The added fields do not change the parallel schema, which stays `quick-detail/parallel-1`. A reader that does not know `created`, `modified` or `rating` ignores them, so this is backward compatible. This is an optional field too: a file without `text_scale` is read as before (see `docs/format/versioning.md`, rule 8).
- Changing the parallel never changes the detail record, and the other way round.

## 7. Where the code and this reading differ

- The comment on `detail` (the open detail) in `sketch/app/base.js` lists `id, name, scale, tags, items, parentId, created, modified` only. The code also writes `rating`, `fireRating`, `fork`, `cloudSeen`, `schema` and `deletedAt`.
- The comment in `sketch/core.js` says an item is a `stroke`, `note` or `dim`. The code also makes `hatch`, `image` and `block` items.
- `sketch/parallel.js` lists `schema` as a known field and its `detail` block does not copy it, so `schema` does not appear in the parallel. `created`, `modified`, `rating` and `fireRating` are copied into the `detail` block (DEC-005, DEC-007). `deletedAt` and `cloudSeen` are not in the known list, so when they are set they are copied into the parallel's `detail` block as extra fields, as is any other field a record gains later.
- `newDetail` does not set `fork`. Code reads a missing `fork` as `null`.
- `rating` can be `null` on a detail from the cloud (`fromCloudRow`). The library reads `null` as 1. The cloud save writes `1` for `null`.
- `fromCloudRow` in `sketch/app/cloud-ui.js` sets `fireRating` to the string `unrated` on its in-memory rows (through `SK.fireRatingCode`), where a stored record has no field. Those rows are not saved as they are: the copies are built by `openCloudDetail` and `loadCloudCopy` with `SK.setFireRating`, which removes the field for Unrated.
- `t0` on a stroke is `0` when no recording is running, not a time.
- Item ids are checked for uniqueness when a detail opens (DEC-005, `uniqueItemIds` in `sketch/app/details.js`). A later item whose id is already used gets a new `i` id in the open copy, and the app shows "Two parts had the same id; one was given a new id." The stored record is not changed until the person edits the sketch. Two items with one id would otherwise be treated as one by `byId` and `indexOf` in `sketch/app/base.js`, which return the first match. Leaders are not checked this way.
- The `schema` field is added by the storage layer on every write to the `details` store, so code that builds a detail never sets it itself. Its only writer is `SK.DB` in `sketch/store.js`. A record with no `schema` is read-only (section 2).
- `sketch/author.js` has no reader for `block` entries. The parallel writes one `block` entry in `spec.items` for each block, but `SK.authorDetail` skips it with the reason "unknown kind". A rebuild from a parallel's spec therefore leaves the blocks out. The parallel's own `items` list does keep them.

## 8. Owner decisions

- WAIT: Should `rating: null` mean "not rated" (the library shows 1) or should the cloud row always store a number?
- WAIT: `tests/format-doc.js` is not listed in any sector in `tools/test-all.js`, so the full run fails with "in no sector" until it is added there.
