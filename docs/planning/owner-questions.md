# Questions for the owner

Plain English. For each question, pick an option (or write your own) and paste the answers back. The default is what happens if you do not answer.

The easy way: open `docs/planning/owner-questions.html`, tick your answers, and press **Copy answers**.

---

## Drawing and notes

**Q1. Note and dimension size in the saved drawing file.**
A note or dimension you resize comes back at normal size after saving to the drawing file, because the size is not saved. Fixing it changes the file format (old files still open).
- A. Save the size (recommended)
- B. Leave it as it is
*Default: B.*

**Q2. A note with no width.**
The app has no automatic width. A note made from a drawing file with no width has nothing to size it by.
- A. Use the same width a single tap gives (2 inches on paper)
- B. Fit the longest word
- C. Something else (write it)
*Default: A.*

**Q3. Long words in a note.**
A single word wider than its box runs past the edge.
- A. Wrap it onto the next line
- B. Cut it
- C. Let it run past the edge (current)
*Default: C.*

**Q4. Thick strokes and box-select.**
A thick stroke's edge is not counted when you box-select it, so a box can miss the part that sticks out.
- A. Count the stroke's thickness
- B. Leave it
*Default: B.*

**Q5. Undo for drawing has no step limit.**
Undo for lanes stops at 100 steps; undo for drawing does not stop.
- A. Add a limit of 100
- B. Leave it
*Default: B.*

---

## Saving, devices and the cloud

**Q6. Two devices change the same detail.**
Today the last save wins, and the whole drawing is replaced.
- A. Keep both copies
- B. Ask the person which to keep
- C. The newer copy wins
- D. Leave it as it is
*Default: D.*

**Q7. A refresh straight after an edit.**
Saves wait about 0.4 seconds after each change. A refresh inside that time can lose the last change. (This may be updated by the refresh test.)
- A. Save as soon as the page is hidden (small change, recommended)
- B. Leave it
*Default: B.*

**Q8. A refresh delay (timing result).**
Leave blank until the refresh test reports, or answer now if you already know.

**Q9. An unsaved change after a failed save.**
The sheet still shows the change until a save succeeds. There is no warning.
- A. Open a ticket to show "not saved yet"
- B. Leave it
*Default: B.*

**Q10. Upgrading old cloud files.**
Old files are upgraded later by an LLM on the backend (your decision). When?
- A. After the cloud sync is tested by hand
- B. Not yet: leave old files as they are
- C. Other (write it)
*Default: B.*

**Q11. Cloud sync checklist.**
How often do you run the cloud checklist by hand?
- A. Before each merge
- B. Monthly
- C. Other (write it)
*Default: A.*

**Q12. Conflict rule** (same as Q6 for the record). Leave blank if Q6 is answered.

---

## Old formats and old files

**Q13. Version files with no pictures.**
A saved version in an old format with no pictures shows "No pictures were kept for this version."
- A. Keep that message
- B. Refuse it instead
*Default: A.*

**Q14. Old detail records.**
A detail with no format marker is still open for editing.
- A. Keep it editable (current)
- B. Make it read-only until it is migrated
*Default: A.*

---

## Data details

**Q15. Rating with no value.**
A detail with no rating: does it mean "not rated" (the library shows 1), or should it always store a number?
- A. "Not rated" (keep)
- B. Always store a number
*Default: A.*

**Q16. JSON copy of a drawing.**
The JSON copy holds the drawing but not the created date, last-change date or rating.
- A. Add them, so the JSON is a full copy
- B. Leave it
*Default: B.*

**Q17. Item IDs.**
Should the app check that every item ID is unique when a drawing opens?
- A. Yes
- B. No, trust the ID maker
*Default: B.*

**Q18. Scripts in tools/ (for example the drawing generators).**
They now receive a list of skipped parts instead of an error. Should they stop when any part is skipped?
- A. Yes, stop
- B. No, report and carry on
*Default: B.*

---

## Wording and layout

**Q19. The Select button's words.**
The tooltip and help say "drag empty space to pan". With a mouse or pen, dragging draws a selection box instead.
- A. Correct it to "Space + drag to pan" (changes the words in index.html)
- B. Leave it
*Default: B.*

**Q20. Width detector.**
The note-width counter runs for a month and is reviewed on **16 January 2027**.
- A. Keep that date
- B. Other date (write it)
*Default: A.*

---

## Phases 4 to 6

**Q21. Order for Phase 4 (portable).**
- A. JSON import, then SVG (vectors), then DXF (recommended)
- B. Other order (write it)
*Default: A.*

**Q22. Import of a whole detail from a JSON file.**
- A. Build it in Phase 4
- B. Leave it out
*Default: A.*

**Q23. Phase 5 (project context).**
A feature build: an optional project for each detail.
- A. Build it after Phase 4
- B. Leave it out
*Default: A.*

**Q24. Phase 6 (AI preparation).**
Design notes only, nothing built.
- A. Agree
- B. Other (write it)
*Default: A.*

---

## Anything else

Write anything you want us to know, or any question you want added.
