# Phase 4: where the export and import entries go

**Ticket:** QD-PORT-008. **Base commit:** 95eb420. This is a plan only. No UI code was changed.

## 1. How the File panel opens

- The Info button is `button[data-act="project"]` in `index.html` (around line 153, title "Info"). Its click goes through `openPanel('project')` in `sketch/app/panels.js` (line 39).
- `openPanel` puts the panel into `#panel`, with its title in `#panelTitle` and its contents in `#panelBody`. It then calls `renderProject(body)` (`panels.js` line 196). That one function builds the whole File panel, top to bottom: File, name, Scale, Fire rating, Tags, Blocks, Branch (only for branches), Metadata, Export, JSON, Delete.
- The File panel has no ids on its buttons. They are made in code with `el(...)`. The lead can find them by their text.
- The panel is rebuilt each time it opens, and after a few actions (for example after Tag elements). So any new entry added inside `renderProject` shows up every time.

## 2. Every export and import a user can reach today

### Exports

| # | Where the user taps | Built in | What it makes |
|---|---|---|---|
| 1 | File panel, Export, "JPEG" | `exportJpeg()` in `sketch/app/export.js` (line 120) | Sheet JPEG with metadata inside, plus a metadata JSON file. Two tabs. |
| 2 | File panel, Export, "PNG" | `exportPng()` (export.js line 110) | Transparent PNG of the sheet, with title. |
| 3 | File panel, Export, "Scenes" | `exportSeries()` (export.js line 130) | One JPEG per scene, each with its own metadata. |
| 4 | File panel, Export, "Data" | `exportData()` (export.js line 161) | One JSON file: the detail plus every recording. Shape: `app: 'wall-sketch'`, `version: 3`. |
| 5 | File panel, Export, "Parallel" | `exportParallel()` (export.js line 180) | The stored parallel JSON of the detail. |
| 6 | File panel, JSON section, "Choose JSON file…" | `liveBox()` in `panels.js` (line 165), uses `SK.LiveFile` in `sketch/livefile.js` | A JSON file on this computer that is rewritten as the user draws. Chrome or Edge only. |
| 7 | File panel, Metadata, "Upload to cloud" | `uploadToCloud()` in `sketch/app/cloud-ui.js` (line 435) | Not a file. It sends the detail, recordings, pictures and metadata to the cloud. |
| 8 | Library, card info popup, "PNG" | `downloadPng(d)` in `sketch/app/library-info.js` (line 138) | PNG of the drawing, 1200 by 800. Downloads straight away. |
| 9 | Library, card info popup, "GIF" | `downloadGif(d, fromCloud)` in `library-info.js` (around line 203) | GIF of the scenes. |
| 10 | Log, scene row, "GIF" chip | `downloadCardGif(s, m, num)` in `sketch/app/log.js` (chip at line 170) | GIF of one scene. |
| 11 | Viewer page (`viewer.html`, `sketch/viewer.js`) | `download()` at line 62; GIF calls at lines 96 and 108 | Read-only viewer: scene GIFs and line GIFs. |

Entries 1 to 5 are the File panel's Export section. Entries 8 to 11 sit outside the File panel. Entries 6 and 7 are in the File panel but do not download a file of the same kind.

### Imports

| # | Where the user taps | Built in | What it does |
|---|---|---|---|
| A | File panel, JSON section, paste box, "Create detail" | `drawBox()` (`panels.js` line 139), then `drawFromSpec(spec, report)` (`panels.js` line 116), then `SK.authorDetail` in `sketch/author.js` | Makes a new detail from a pasted JSON drawing spec. This is the only JSON import today. |
| B | Left bar, "Add image" button (`button[data-act="image"]`) | `onLeftBarTool` in `sketch/app/rail.js` (line 224) opens `#imageFile`. Its change handler (rail.js line 238) calls `addImage(file)` (`panels.js` line 66) | Adds a picture as a no-print underlay. It is not JSON. |
| C | Opening a link with `#import=<id>` | `importFromHash()` (`cloud-ui.js` line 271), `importCloudLink()` (line 251), called at startup from `sketch/app/start.js` (line 34) | Opens a cloud copy from the Detail Library. Not a file import. |
| D | Selected image, "Accept as detail…" | `acceptImage(it)` (`panels.js` line 95) | Saves a picture as its own library detail. Not a file import. |

Findings:
- No code reads a file the user picks as JSON. `#imageFile` only accepts images.
- Nothing reads back the "Data" export (entry 4). I found no code that accepts its shape. So today a user can export a detail as JSON but cannot import it again. This is the main gap the "Import JSON" entry has to close.
- `sketch/app/cloud-ui.js` around line 380 builds a cloud package with `state.json` and `manifest.json`. It goes to the cloud, so it is not counted as a file export.
- `sketch/versions.js` is pure logic that reads version zips from the cloud. It does not read a file the user picks, so it is not an entry point.

## 3. Where the five new entries go

All five go in the File panel, because that is where every export lives today. None of them go in the Library card or the Log.

### 3a. Export PDF, Export SVG, Export DXF, Export JSON (portable)

- **Element placement:** the Export section in `renderProject()`, `sketch/app/panels.js` lines 282 to 288. It is one `el('div', { class: 'row' }, [...])` holding five `el('button', { class: 'btn', text, on: { click } })` entries. Add the four new buttons to that row, after "Parallel".
- **Element ids:** none. The buttons have no ids, matching the rest of the section. The lead does not need to touch `index.html` for these four.
- **New functions, all in `sketch/app/export.js`:**
  - `exportPdf()`: add after `exportParallel()` (end of file, line 187).
  - `exportSvg()`: same place.
  - `exportDxf()`: same place.
  - `exportPortableJson()`: next to `exportData()` (line 161). It should write a JSON shape that `Import JSON` can read back.
- **Pattern to follow:** like `exportPng()` (line 110), each new function must call `exportTab()` first, synchronously, in the click handler, before any async work. Then it hands the blob to `showExport(tab, blob, name)`. This keeps the browser from blocking the new tab. Use `slug(detail.name)` for the file name, and handle "Nothing to export yet." the same way as the PNG export.
- **Shared drawing:** `sheetCanvas()` (export.js line 10) only paints to a canvas, so a PDF can reuse it as a picture. SVG and DXF need vector output. `SK.paint` draws to a canvas context, so these need a second, vector path. This is not checked yet and is the main design question. See section 5.
- **Labels:** the ticket names are used here. The existing buttons use short labels ("JPEG", "PNG"). The lead can choose either. This plan uses the full names.

### 3b. Import JSON

- **Element placement:** inside the JSON fold, `el('details', { open: jsonOpen }, [el('summary', { text: 'JSON' }), drawBox(), liveBox()])` at `sketch/app/panels.js` line 289. Add the button beside the paste box, in a new function returned from a new helper, or as a third child of the same `details`. The lead chooses.
- **New element id:** `jsonFile`, a hidden `<input type="file" accept="application/json,.json" hidden>`. Put it in `index.html` next to `#imageFile` (line 139), inside the same `.lgroup tools` block, or create it in code the way the page builds other parts. If `index.html` changes, the `?v=` cache values must be bumped too (merge checklist step 3).
- **Click and change handling:** same pattern as the image picker in `sketch/app/rail.js` lines 238 to 242. The button calls `$('jsonFile').click()`. The change handler reads `e.target.files[0]`, clears `e.target.value`, reads the file as text with `file.text()`, and passes the text to `drawFromSpec(text, report)`. Use the same `report` callback as `drawBox()` (`panels.js` line 152) so partial imports show the same message.
- **Function names to add:** `importJsonFile(file)` in `sketch/app/panels.js`, next to `drawFromSpec` (line 116). The change listener is added where `#imageFile`'s listener is, in `rail.js`, or next to `importJsonFile` in `panels.js`.
- **Error handling:** a bad file gets the same message path as the paste box: `say([e.message])`. Use the `IMPORT_NONE_MSG` text (`panels.js` line 109) when nothing can be read.
- **Open question:** should `Import JSON` also read the portable JSON from section 3a? It should, so a round trip works. The lead should decide the file format first.

## 4. Checklist for the lead

1. Add the four export buttons to the row at `panels.js` 282 to 288, and add their functions to `export.js`.
2. Add the `Import JSON` button and the `jsonFile` input (`index.html` line 139), and add `importJsonFile` to `panels.js`.
3. Bump every `?v=` value in `index.html`.
4. Update `docs/code-map` and `sketch/app/changelog.js` as the merge checklist says.
5. Run `tests/phase4-ui-plan.js` and the export tests.

## 5. Open questions for the owner

- **PDF:** a picture-based PDF is the simplest. Is a vector PDF needed? Vector needs a new drawing path.
- **SVG and DXF:** these need vector output. `SK.paint` draws only to a canvas today. Is it acceptable to build a second vector painter? Which DXF version and layers should be used?
- **Portable JSON:** should it be the same shape as "Data" (`app: 'wall-sketch'`, `version: 3`), or a new shape? Should it keep recordings? Should `Import JSON` accept both the drawing spec and this shape?
- **Labels:** full names as in the ticket, or the short style of the existing buttons?
- **Library and Log exports:** the PNG and GIF downloads outside the File panel stay where they are. Should they be listed in the File panel too?
