# Owner answers, round 1 (received 17 Dec)

Source: docs/planning/owner-questions.md. Default = used when no answer was given.

| # | Answer | Note from owner | What we do |
|---|---|---|---|
| Q1 | A: save note and dimension size | Ignore old details | Save the size in new drawing files. Do not migrate old files for this. |
| Q2 | A: no width = 2 in on paper (a tap) | | Build |
| Q3 | A: wrap long words | | Build |
| Q4 | A: count thick strokes in box-select | | Build |
| Q5 | B: undo stays unlimited | | No change |
| Q6 | C: the newer copy wins | | Build (losing copy is kept as a saved version) |
| Q7 | A: save when the page is hidden | | Build |
| Q8 | default: keep "No pictures were kept" | | No change |
| Q9 | A: warn when a change is not saved yet | | Build |
| Q10 | B: no backend upgrade yet | | No change |
| Q11 | B: cloud checklist monthly | | Note in docs/checklists/cloud-sync.md |
| Q12 | default | | No change |
| Q13 | B: refuse versions with no pictures | | Build |
| Q14 | B: old detail records read-only until migrated | | Build |
| Q15 | A: "not rated" kept | Fire ratings (1 to 4 hours) are a different thing and do not belong in the rating. | OPEN: see follow-up question F1 |
| Q16 | A: JSON copy carries created, modified, rating | | Build |
| Q17 | A: check item ids are unique on open | | Build |
| Q18 | B: tools report and carry on | | No change |
| Q19 | default: no wording change | | No change (noted in Phase 0 list) |
| Q20 | A: width counter, review 16 Jan 2027 | | No change |
| Q21 | A: Phase 4 order JSON import, SVG, DXF | | Next |
| Q22 | A: build JSON import | | Next |
| Q23 | B with note: project feature is not as designed | Recordings are background on other projects. More important: written descriptions of specific project requirements that can be referenced on new and future projects. | OPEN: see follow-up question F2 |
| Q24 | default: design notes only | | No change |

## Follow-up questions (for the owner)

- **F1 (rating):** Your note says fire ratings (1 to 4 hour) do not belong with "not rated". Should the detail have a separate fire-rating field, and should the star rating stay as it is?
- **F2 (projects):** Do you want the project part to be a set of written project requirements that a new detail can point to, with recordings kept as background? If yes, what is one requirement's shape: a title, the text, the project it came from, and a list of details that use it?

## Follow-up answers (received 17 Dec)

- **F1 (fire rating): decided.** A separate fire-rating field with these values: Unrated, 1 hour, 2 hour, 3 hour, 4 hour. The star rating stays as it is. The fire rating is an optional field: old records have none and show "Unrated". Built as DEC-007.
- **F2 (projects): parked.** The owner wants project requirements kept in the cloud library of projects, on a separate page, with more information than a detail has. Too complicated for now. No build. Recorded for later: a separate projects page, with written project requirements that details can reference.
