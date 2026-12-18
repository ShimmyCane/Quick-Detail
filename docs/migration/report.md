# Migration report: old detail files (QD-MIG-002)

This report covers one run of `tools/migrate-details.js` (ticket QD-MIG-001) on a set of old-format detail files, and the checks made on the result. It also says how a person runs the same steps on their own files.

## What was run

The files were made for this run from scratch. No user data was used.

Folder of old-format files, outside the repository:

`/tmp/claude-0/s/541339717189/scratchpad/old-details`

| File | What it is | Expected result |
| --- | --- | --- |
| `01-all-kinds.json` | One item of each kind: stroke, note with a leader, dimension, hatch, image (a 4 by 4 pixel JPEG as a data URL). No schema field. | Migrated |
| `02-no-items.json` | A detail with an empty items list. No schema field. | Migrated |
| `03-extra-field.json` | A detail with one stroke and an extra field, `legacyTag`, holding nested data. No schema field. | Migrated |
| `04-parallel.json` | A parallel file, schema `quick-detail/parallel-1`. | Skipped |
| `05-not-json.json` | Text that is not valid JSON. | Skipped |

A copy of the original files was kept separately, so the checks could compare against the bytes as they were before any run.

The tool was run from the repository folder with Node 22.

## Dry run

Command: `node tools/migrate-details.js <folder>`

Output:

```
would migrate   01-all-kinds.json  (no schema → quick-detail/detail-1)
would migrate   02-no-items.json  (no schema → quick-detail/detail-1)
would migrate   03-extra-field.json  (no schema → quick-detail/detail-1)
skipped         04-parallel.json  not a detail record
skipped         05-not-json.json  not valid JSON

3 would migrate (dry run: nothing written), 0 already current, 2 skipped.
```

Check: a checksum of every file was taken before and after the dry run. All checksums matched, so the dry run changed nothing. No backup folder was made.

## Apply run

Command: `node tools/migrate-details.js <folder> --apply`

Output:

```
Backup written to /tmp/claude-0/s/541339717189/scratchpad/old-details-backup-2026-12-17T03-37-22-110Z
migrated        01-all-kinds.json  (no schema → quick-detail/detail-1)
migrated        02-no-items.json  (no schema → quick-detail/detail-1)
migrated        03-extra-field.json  (no schema → quick-detail/detail-1)
skipped         04-parallel.json  not a detail record
skipped         05-not-json.json  not valid JSON

3 migrated, 0 already current, 2 skipped.
```

Backup folder: `old-details-backup-2026-12-17T03-37-22-110Z`, next to the original folder.

## Second apply run

Command: `node tools/migrate-details.js <folder> --apply` again, on the same folder.

Output:

```
Backup written to /tmp/claude-0/s/541339717189/scratchpad/old-details-backup-2026-12-17T03-37-28-980Z
already current 01-all-kinds.json  (quick-detail/detail-1 → quick-detail/detail-1)
already current 02-no-items.json  (quick-detail/detail-1 → quick-detail/detail-1)
already current 03-extra-field.json  (quick-detail/detail-1 → quick-detail/detail-1)
skipped         04-parallel.json  not a detail record
skipped         05-not-json.json  not valid JSON

0 migrated, 3 already current, 2 skipped.
```

Note: `--apply` makes a backup before it checks anything, so the second run also made a backup folder (`old-details-backup-2026-12-17T03-37-28-980Z`). The files themselves were not changed.

## Checks

Each check was run with a script kept outside the repository.

1. **Schema field.** All three migrated files now have `"schema": "quick-detail/detail-1"`. Pass.
2. **Every other field is unchanged.** For each migrated file, the parsed JSON after the run equals the parsed JSON before the run, once the `schema` field is removed from both. The only new key is `schema`. Pass for all three files.
3. **All item kinds kept.** In `01-all-kinds.json` the five items are still there, in order: stroke, note, dimension, hatch, image. The image data URL is still present. Pass.
4. **Backup holds the original bytes.** Every file in the backup folder is byte-identical to the original copy. Pass.
5. **Skipped files untouched.** `04-parallel.json` and `05-not-json.json` are byte-identical to the originals after the apply run. Pass.
6. **Second apply changes nothing.** Checksums of all files taken before the second apply match the checksums after it. The second run reports "already current" for all three migrated files. Pass.
7. **Dry run after apply.** Running the dry run again reports "0 would migrate". Pass.

## What was skipped, and why

- `04-parallel.json`: the tool treats any schema that starts with `quick-detail/parallel-` as a parallel file. Parallel files are rebuilt by the app on each save, so they are not migrated.
- `05-not-json.json`: the file does not parse as JSON, so the tool cannot read it. It is left as it is. Fix or re-export it by hand.

## Known limit: details inside the browser

The tool reads JSON files only. Details saved inside the browser (IndexedDB) are not files, so this tool cannot reach them. The app writes the schema field on every new save, so details saved after the app was updated already have it. To migrate older details stored in the browser, they must first be exported to JSON files by some other route. That export is not built here.

## Steps for a person to run the tool on their own exported files

1. Put all the detail files to migrate in one folder. Only the top level of the folder is read, and only files ending in `.json`.
2. Make a separate copy of that folder somewhere else, as a safety net. Keep it until the result is checked.
3. Run the dry run and read the output:
   `node tools/migrate-details.js <folder>`
   Check that the files it lists as "would migrate" are the ones expected. Nothing is written.
4. Run the apply:
   `node tools/migrate-details.js <folder> --apply`
   The tool makes its own backup first, in a folder named `<folder>-backup-<time>`, next to the folder. Note the backup name from the first line of output.
5. Check the result. Open a few migrated files and confirm they have the schema field and nothing else has changed. Confirm the backup folder holds the original files.
6. Run the apply once more. Every migrated file should say "already current" and nothing should change.
7. Only when satisfied, remove the copy from step 2 and the backup folders when no longer needed.

If a file is skipped, read the reason on its line. "Not valid JSON" needs fixing by hand or a fresh export.

## Finding: unknown schema values are reported as current

While reading the tool, a case was found that this run did not cover. A record whose schema is set to something other than `null` or the current value is not changed, and it is reported as "already current". Two examples were checked directly with the tool's `migrateRecord` function:

- `{ schema: 5, items: [] }` gives `changed: false`, `to: 5`.
- `{ schema: "quick-detail/other-9", items: [] }` gives `changed: false`.

Today this has no effect on the fixture files, and records with these values are not expected to exist. It becomes a real problem when a second format step is added to `STEPS`: a file in a format the tool does not know would be listed as "already current" instead of being skipped with a reason. The tool was not changed for this run. It should be fixed in a later ticket.

## Result

The dry run and apply worked as described in QD-MIG-001. All checks above passed. The one finding is recorded above and not fixed here.
