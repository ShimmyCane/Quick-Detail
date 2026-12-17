# Detail record format

This page describes the detail record as the code writes it today. The code is the source of truth. Where this page and the code differ, section 7 says so. `tests/format-doc.js` checks this page against `sketch/`.

Every name in backticks here is a field, a kind, or a value the code uses.

## 1. What a detail is

A detail is one sheet: a drawing in real inches, with notes, dimensions, hatches, pictures and references to other details. Each detail is stored as one record in the browser's IndexedDB, store `details`, keyed by its `id`. Its JSON parallel is stored beside it in store `parallels` (section 6).

## 2. Detail record: top-level fields

| Field | Type | Meaning | Written by |
| --- | --- | --- | --- |
| `id` | string | Unique id of the detail. Starts with `d`. See section 5. | `newDetail` in `sketch/app/details.js` |
| `name` | string | The title. An unnamed sketch is `Untitled 0001`, `Untitled 0002`, and so on. | `newDetail`; renamed in `sketch/app/panels.js` and `sketch/app/library-info.js` |
| `scale` | string | A key from `SK.SCALES` in `sketch/units.js`, for example `3"=1'-0"`. Its `factor` is real inches per paper inch. The default is `3"=1'-0"`, factor 4. | `newDetail`, `sketch/app/changes.js`, `sketch/app/editor.js` |
| `tags` | array of strings | Labels such as `wall`, `door`. Fixed names are in `FIXED_TAGS` in `sketch/app/base.js`. An unnamed sketch starts with `TEMP`. | `newDetail`, `sketch/app/tags.js` |
| `items` | array of items | The sheet contents, in drawing order. Section 3 lists the item kinds. | `sketch/app/draft.js`, `sketch/app/tools.js`, `sketch/app/panels.js`, `sketch/app/branches.js`, `sketch/author.js` and others |
| `parentId` | string or null | The `id` of the detail this one branched from. `null` for a main line. | `newDetail` (null), `branchFrom` and `saveAs` in `sketch/app/branches.js` |
| `fork` | object or null | `{ step }`: the number of the scene in the parent that this branch came from. `null` or absent for a main line. | `branchFrom` and `saveAs` in `sketch/app/branches.js`; `sketch/app/log.js` and `sketch/viewer.js` when a scene is deleted |
| `created` | number | Milliseconds since 1970. Set once, when the detail is made. | `newDetail` |
| `modified` | number | Milliseconds since 1970. Set when the detail changes. | many paths, for example `sketch/app/changes.js`, `sketch/app/tags.js`, `sketch/app/panels.js` |
| `rating` | integer 0 to 5, or null | Star rating. A new detail starts at 1. 0 means cleared. See section 7 for null. | `newDetail` (1); `setRating` in `sketch/app/library.js` |
| `fireRating` | string, optional | Fire rating, separate from `rating` (DEC-007). The codes are `1hr`, `2hr`, `3hr` and `4hr`, shown as "1 hour" to "4 hour". Absent means Unrated, which is the value the app shows for it. The field is written only when the detail is not Unrated, so the stored record stays small: Unrated removes it. Any value that is not one of these codes reads as Unrated. Old records have no field and are not changed. The codes and labels are `SK.FIRE_RATINGS` in `sketch/core.js`. The cloud row carries the same code in its `metadata` as `fire_rating` (null when Unrated), so the table needs no column. | `setFireRating` in `sketch/core.js`, called from the Info panel in `sketch/app/panels.js`; `openCloudDetail` and `loadCloudCopy` in `sketch/app/cloud-ui.js` |
| `schema` | string | `quick-detail/detail-1`. Added by the storage layer to every record it writes. Records saved before this field existed have none. | `SK.DB` in `sketch/store.js` |
| `deletedAt` | number or null | Set when the detail is moved to the recycle bin. `null` after a restore. Absent on a detail never moved to the bin. | `moveToBin` and `restoreDetail` in `sketch/app/bin.js` |
| `cloudSeen` | number, optional | The cloud `updated_at` (milliseconds since 1970) this device last saw for the detail. Set after an upload, and when a cloud copy is opened or loaded here. It is what the two-device rule compares with the cloud copy (`SK.decideSync` in `sketch/cloud.js`, DEC-006). Absent on a detail never uploaded or opened from the cloud; then the upload record `uploads` in `sketch/app/cloud-ui.js` is used instead. The schema stamp does not change for it. | `uploadToCloud`, `loadCloudCopy` and `openCloudDetail` in `sketch/app/cloud-ui.js` |

A detail's `items` is the only part of the record that holds drawing. The other fields are metadata.

Fields that exist only in memory and are not part of the stored record: `cloud`, `preview` and `itemsLoaded` are set on the cloud rows that `fromCloudRow` in `sketch/app/cloud-ui.js` turns into details for the library. The paths that save a detail copy only the stored fields above, so these are not saved.

## 3. Sheet items

Every item has `id` (section 5) and `kind`. The kinds the code makes are `stroke`, `note`, `dim`, `hatch`, `image` and `block`.

Fields shared by every kind:

- `id`: unique within the detail.
- `kind`: one of the six kinds below.
- `c`: the pen colour. `ink` (the default), a name from `SK.PENS` in `sketch/units.js` (yellow, red, blue, green, magenta, grey, orange, purple), or a `#rrggbb` colour. Not on `block` items.
- `grp`: the id of a group (`g` prefix). Set when items are grouped, removed when the group is taken apart.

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
- `leaders`: a list of `{ id, tip, bends, arrow }`. `id` is an `l` id. `tip` is `[x, y]` in real inches, where the arrow points. `bends` is a list of `[x, y]` corners, normally empty. `arrow` is `filled` by default.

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
- `noPrint`: `true` when the picture is left out of printing and export. Set to `true` when an image is added to a sheet.
- `rot`: the turn in radians. Optional, set by the rotate handle.

### `block`

A reference to another detail, drawn inside this one. Made in `sketch/app/branches.js`. Its source's lines are not copied into this record.

- `sourceId`: the `id` of the detail it shows.
- `at`: `[x, y]` offset in real inches, in the host's coordinates.
- `k`: the size multiplier, from 0.05 to 20. `1` when inserted.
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
- Prefixes: `d` detail, `s` stroke, `n` note, `l` leader, `m` dimension, `h` hatch, `i` image, `b` block, `g` group, `r` recording, `j` for an item made from a spec in `sketch/author.js` (`j` plus the position in the spec).
- An id must be unique within a detail. Leaders are unique within their note. The code checks item ids when a detail opens (`uniqueItemIds` in `sketch/app/details.js`, DEC-005): each later item whose id is already used gets a new `i` id in the open copy, and the stored record changes only at the next save, after an edit. Section 7 says more.
- Items copied in from a block ("Copy in") get new ids with the `i` prefix, whatever their kind (`SK.copyInBlock` in `sketch/blocks.js`, called from `copyInBlock` in `sketch/app/branches.js`).

## 6. The parallel file (kept separate)

The parallel is a separate record, not part of the detail record. It is built by `SK.parallelOf` in `sketch/parallel.js`, stored in the `parallels` store keyed by the detail's `id`, and written as a live JSON file while drawing.

- Its schema is `quick-detail/parallel-1`.
- It holds a drawing spec (`spec.items`), the exact `items` list, the `detail` block, and `takes` (each recording's commands, speech and scenes).
- The `detail` block holds `name`, `scale`, `tags`, `parentId`, `fork`, `created`, `modified`, `rating` and `fireRating`, so the JSON is a full copy of the record (DEC-005, DEC-007). A field the record does not have is written as `null` (`rating` is `null` when it is not rated; `fireRating` is the code, or `null` when Unrated). It also holds any other field the detail has that the parallel does not know, so unknown fields are kept. `schema` and `items` are not in the block: `items` is in the parallel's own `items` list.
- In `spec.items`, a `note` or `dim` entry may carry `text_scale`: a number, the text size as a multiple of the paper text size (`SK.PAPER.text`). It is written only when the item's `size` is not the default, so `text_scale 2` is a note at twice the paper size. A note or dim with no `text_scale` opens at the paper size, as it always did. `sketch/author.js` reads it back. This is an optional field: a file without it is read as before, and the parallel schema value stays `quick-detail/parallel-1` (see `docs/format/versioning.md`, rule 8).
- The added fields do not change the parallel schema, which stays `quick-detail/parallel-1`. A reader that does not know `created`, `modified` or `rating` ignores them, so this is backward compatible.
- Changing the parallel never changes the detail record, and the other way round.

## 7. Where the code and this reading differ

- The comment on `details` in `sketch/app/base.js` lists `id, name, scale, tags, items, parentId, created, modified` only. The code also writes `rating`, `fork`, `schema` and `deletedAt`.
- The comment in `sketch/core.js` says an item is a `stroke`, `note` or `dim`. The code also makes `hatch`, `image` and `block` items.
- `sketch/parallel.js` lists `schema` as a known field and its `detail` block does not copy it, so `schema` does not appear in the parallel. `created`, `modified` and `rating` are copied into the `detail` block (DEC-005). `deletedAt` is not in the known list, so when it is set it is copied into the parallel's `detail` block as an extra field.
- `newDetail` does not set `fork`. Code reads a missing `fork` as `null`.
- `rating` can be `null` on a detail from the cloud (`fromCloudRow`). The library reads `null` as 1. The cloud save writes `1` for `null`.
- `t0` on a stroke is `0` when no recording is running, not a time.
- Item ids are checked for uniqueness when a detail opens (DEC-005, `uniqueItemIds` in `sketch/app/details.js`). A later item whose id is already used gets a new `i` id in the open copy, and the app shows "Two parts had the same id; one was given a new id." The stored record is not changed until the person edits the sketch. Two items with one id would otherwise be treated as one by `byId` and `indexOf` in `sketch/app/base.js`, which return the first match. Leaders are not checked this way.
- The `schema` field is added by the storage layer on every write to the `details` store, so code that builds a detail never sets it itself. Its only writer is `SK.DB` in `sketch/store.js`.

## 8. Owner decisions

- WAIT: Should `rating: null` mean "not rated" (the library shows 1) or should the cloud row always store a number?
- WAIT: `tests/format-doc.js` is not listed in any sector in `tools/test-all.js`, so the full run fails with "in no sector" until it is added there.
