# QD-TEST-035: Usability checklist for a person to run by hand (Phase 3, Level G)

**Version:** no app change
**Phase:** 3, Level G (usability)
**Status:** done, pending review. The checks print no FAIL and one WAIT line. A person still has to run the checklist on a computer and on a tablet. No app file changed.

## 1. Problem being addressed

The app has no written checklist that a non-programmer can follow to check that it is easy to use. Without one, each review starts from memory and the steps differ from run to run. This ticket adds one repeatable checklist, written in plain English, that a person runs by hand, and a small Node check that keeps the checklist in step with the app's real button names.

## 2. Expected outcome

1. `docs/checklists/usability.md` (new, plain English). Eight sections, (a) to (h): start a new detail (mouse, then finger on a tablet); draw a basic wall assembly; add annotations; create an alternative (a copy with "Save as…", then a branch from a scene); save, close, reopen and check the drawing; export (PNG and Data) and open the files; undo and redo; write down anything slow or confusing. Each step has a numbered line, what to expect, a tick box and a notes box. The file ends with the notes line.
2. `tests/usability-checklist.js` (new, Node, no packages). Checks the file exists, that sections (a) to (h) are present, that every numbered step has a tick box and a notes box, that every bold quoted button name in the checklist appears in `index.html` or `sketch/app/*.js`, and that the file ends with the notes line. Prints `ok` or `FAIL` lines, exits 1 on any FAIL, and prints one WAIT line.
3. `docs/tickets/QD-TEST-035.md` (this ticket).

## 3. Files or components likely affected

- `docs/checklists/usability.md` (new).
- `tests/usability-checklist.js` (new).
- `docs/tickets/QD-TEST-035.md` (new).
- No file under `sketch/`, no `index.html`, no `package.json`. `tools/test-all.js`, `docs/test-report/`, `docs/code-map/` and `docs/conversation-v6.1.md` are not edited. `tools/test-all.js` is not run.

## 4. Dependencies

- None. Plain Node, using only `fs` and `path`.

## 5. Findings from the source

The app's labels were read from `index.html` and `sketch/app/*.js`. Notes on the ones the checklist relies on:

- The ⓘ button has the title "Info", but the panel it opens is titled "File". The File panel holds **"Save"**, **"Save as…"** and **"New"**, then the "Export" section with **"PNG"** and **"Data"**.
- There is no button named "Snapshot". The checklist uses **"Save as…"** for the copy, and says so in section (d).
- A branch is made from a scene card in the Log (**"Branch"**). The scene button is **"New scene"**.
- The toolbars start hidden (`setCollapsed(settings.startMinimized !== false)`). The checklist tells the person to press **"Hide the toolbars"** to show them.
- With a pen in use, a finger pans and only the pen draws (`sketch/app/input.js`, Settings > Keys and touch). The tablet step says so.
- The Text tool is labelled "Text with arrow" in its title. It always makes a note with an arrow. The checklist uses it for the text label.
- Undo is **"Undo"**, and holding it opens **"Redo"**.

## 6. Tests required

`node tests/usability-checklist.js` prints:

- `ok` for: the file exists; each of sections (a) to (h); each of the 42 numbered steps has a tick box and a notes box; each button name written in the checklist is in the app source; the file ends with the notes line.
- Exactly one WAIT line: `WAIT a person must run docs/checklists/usability.md on a computer and on a tablet and record the date and the result in the checklist; the owner decides the review cadence.`
- Exit code 0, with no `FAIL` lines.

## 7. Acceptance criteria

- The test prints ok lines for every check, one WAIT line, and exits 0. Met.
- The checklist uses the app's real button names, and the test catches a renamed one. Met for the names written as bold quoted text.
- Each numbered step has a tick box and a notes box. Met.
- No app file changed, no new dependency, no `package.json`. Met.

## 8. Risks and possible regressions

- **Substring matching.** The name check is an exact text search, as the ticket asks. Short names such as "New", "Save", "Log", "Data", "Text" and "Local" appear in the source for unrelated reasons, so a rename of one of those can pass the check. The person running the checklist is the real check for those.
- **Behaviour is not checked.** The test cannot tell whether the app does what each step expects. That is the job of the manual run.
- **Checklist drift.** A later change to a label will fail the test until the checklist is updated. This is the intent.

## 9. Completion report

- Ran `node tests/usability-checklist.js`: 0 FAIL, 42 numbered steps checked, 23 button names found in the source, exit 0. Output (abridged): `ok` for file exists, sections (a) to (h), 42 steps, each button name, and the notes line; then the WAIT line.
- Every button name written in the checklist was found in `index.html` or `sketch/app/*.js`. None missing.
- WAIT (owner decision, and a person must run the list): a person must run docs/checklists/usability.md on a computer and on a tablet and record the date and the result in the checklist; the owner decides the review cadence.
