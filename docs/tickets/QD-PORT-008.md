# QD-PORT-008: Where the export menu lives (interface audit for Phase 4)

**Base commit:** 95eb420.
**Status:** done on a local detached commit, not pushed.

## Goal

Find every export and import a user can reach today, and decide where the five new entries go in the File panel: Export PDF, Export SVG, Export DXF, Export JSON (portable), and Import JSON. This ticket changes no UI code.

## What changed

- `docs/planning/phase-4-ui-plan.md`: the audit and the placement plan, with exact function names and element ids.
- `tests/phase4-ui-plan.js`: checks that the plan file exists and names each of the five entries.
- This ticket doc.

## Findings in short

- All File panel exports are built in `renderProject()` (`sketch/app/panels.js`, Export section around line 282) and written in `sketch/app/export.js`.
- The only JSON import is the paste box in the File panel. It calls `drawFromSpec()`. No code reads a picked JSON file.
- The "Data" export has no matching import today, so a detail cannot round-trip through JSON.
- New File panel entries go in the same Export row, with new functions in `export.js`. Import JSON goes in the JSON fold, with a new hidden input `jsonFile` next to `imageFile` in `index.html`.

## How tested

- `node tests/phase4-ui-plan.js`: file exists, and each of the five entry names appears in the plan. Result: see the final report.
- No browser test. Nothing in the app changed.

## Open questions

- Is a vector PDF needed, or is a picture PDF enough?
- How should SVG and DXF be drawn, given that the drawing code only paints to a canvas today?
- What shape should the portable JSON take, and should Import JSON read both the drawing spec and that shape?
- Should the new labels be the full names, or the short labels the existing buttons use?
