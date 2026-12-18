# QD-VER-001: A version saved in an older format is shown as pictures only

**Phase:** 2 (data format). **Status:** done, pending review.

**Decision (owner):** old formats are not opened in the new format. A version saved in an older format has no editing and no history. It is shown as its pictures only, with the sentence: "This version was saved in an older format. It is shown as pictures only, and its history is not kept."

**Changes**
- `sketch/versions.js`: `SK.openVersionFiles` returns `old: true` when the state or manifest schema is not `SK.VERSION_SCHEMA`. Damaged files are still refused with their named messages.
- `sketch/viewer.js`: `openVersion` shows `renderOldVersion` for old files: the sentence and one picture per `points/*.png`. It never draws from an old file's state.
- `tests/version-old-format.js` (new): current file is editable; old file is marked old; its pictures are kept; a half-old file is also old; the sentence and the rule are in the viewer source.

**Result:** 6 checks, all pass.

**Limit:** detail records saved inside the browser are not version files, so this rule covers only files saved as versions in the cloud.
