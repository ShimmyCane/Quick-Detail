// Quick Detail app — Version list and change log.
// Shown in Settings → Version and Settings → Changes. Add a line to CHANGES with each change a user would notice.
// Each merge adds one entry at the top of VERSIONS (the next small number, for example v6.2 after v6.1), marks the
// previous current entry as archived, and keeps its text. A major milestone (v6, v7…) has major: true.
// The Version panel shows every major entry and only the most recent small bumps: see visibleVersions below.
// Archived versions link to their copy under history/.
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

var VERSIONS = [
  { label: 'v6.5 · current', href: null, text: 'Each device has a name (Settings: This device). When two devices change the same detail, the losing copy is kept as a new detail named name_device, so nothing is lost. Settings → Storage can purge other branches or all history, each with a confirm step; cloud copies are not changed. Fingers draw only until a pen is seen in the session. Pen lines keep their paper thickness, and the live pen preview has the same width as the finished stroke. DXF text follows AutoCAD\'s pre-2007 rules: Windows-1252 bytes, \\U+ escapes for other characters, ANSI_1252 code page' },
  { label: 'v6.4 · archived', href: null, text: 'Each device has a name (Settings: This device). When two devices change the same detail, the losing copy is kept as a new detail named name_device, so nothing is lost. Settings → Storage can purge other branches or all history, each with a confirm step; cloud copies are not changed. Fingers draw only until a pen is seen in the session. Pen lines keep their paper thickness, and the live pen preview has the same width as the finished stroke. DXF text follows AutoCAD\'s pre-2007 rules: Windows-1252 bytes, \\U+ escapes for other characters, ANSI_1252 code page' },
  { label: 'v6.3 · archived', href: null, text: 'File panel exports PDF, SVG, DXF and Portable (JSON) files, and imports Portable files. Portable files hold the drawing only: no pictures or recordings. Importing creates a new, unlinked detail. Pen wins over palm and finger during a pen stroke, pen lines keep their paper thickness when the scale changes, cloud uploads finish or show as not finished, and a legacy read-only detail is refused in the cloud with a message. Text size and DXF hatches are corrected' },
  { label: 'v6.2 · archived', href: null, text:'Fire rating on each detail (Unrated, 1 to 4 hour) in the Info panel, separate from the stars. Saves when the page is hidden, with an unsaved mark until the save lands. Cloud keeps the newer copy and saves the other as a version. Versions with no pictures are refused, and old records open read-only. Duplicate copies get their own item ids. Text size is kept in the drawing file' },
  { label: 'v6.1 · archived', major: true, href: null, text: 'Version log: the major milestones and the five latest small bumps. Line shape choice (Curves, Poly arcs, Polyline, Sketchy), a Points kept slider from 10% to 100% that applies to the last line or to every line, pen stroke icon from the Icons sketch, smaller colour circles, playback with its own button and palette, one-column tablet palette, toolbars start minimized, zoom-aware grid, sketch icons, calibration Calculate and Done, wider Settings panel' },
  { label: 'v5.5 · archived', href: null, text: 'Line shape choice (Curves, Poly arcs, Polyline, Sketchy), a Points kept slider from 10% to 100% that applies to the last line or to every line, pen stroke icon from the Icons sketch, smaller colour circles, playback with its own button and palette, one-column tablet palette, toolbars start minimized, zoom-aware grid, sketch icons, calibration Calculate and Done, wider Settings panel' },
  { label: 'v5.4 · archived', href: null, text: 'Line shape choice (Curves, Poly arcs, Polyline), a Points kept slider from 50% to 100%, pen stroke icon from the Icons sketch, smaller colour circles, playback with its own button and palette, one-column tablet palette, toolbars start minimized, zoom-aware grid, sketch icons, calibration Calculate and Done' },
  { label: 'v5.3 · archived', href: null, text: 'Pen stroke icon drawn from the Icons sketch in the line-weight picker, the same size as the other icons, smaller colour circles, playback with its own button and palette, one-column tablet palette, toolbars start minimized, arc smoothing, zoom-aware grid, sketch icons, calibration Calculate and Done' },
  { label: 'v5.2 · archived', href: null, text: 'Playback with its own button and a palette while it plays, one-column tablet palette, toolbars start minimized, arc smoothing, zoom-aware grid, sketch icons, calibration Calculate and Done, smaller colour circles' },
  { label: 'v5.1 · archived', href: null, text: 'Playback with its own button and a palette while it plays, one-column tablet palette, toolbars start minimized, arc smoothing, zoom-aware grid, sketch icons, calibration Calculate and Done' },
  { label: 'v5 · archived', major: true, href: 'history/v5/index.html', text: 'Playback in the right panel, compact Info, clean screen hides the title, box select, tablet layout' },
  { label: 'v4 · archived', major: true, href: 'history/v4/index.html', text: 'The app before v5, kept as it was' },
  { label: 'v3', major: true, href: 'history/v3/index.html', text: 'Endless sheet, scenes, notes, dimensions, library' },
  { label: 'v2 · Wall sketch', major: true, href: 'history/v2/index.html', text: 'Blank sheet with recording and replay' },
  { label: 'v1 · Quick Detail', major: true, href: 'history/v1/index.html', text: 'Detail editor with tools, meaning and exports' }
];

// The entries the Version panel shows: every major milestone, and the most recent small bumps (the minor entries, newest
// first, up to `recent` of them). The list itself keeps every entry; only the panel is short.
function visibleVersions(list, recent) {
  var limit = recent === undefined ? 5 : recent;
  var minors = 0;
  return list.filter(function (v) {
    if (v.major) return true;
    minors++;
    return minors <= limit;
  });
}

// Changes, newest first: [date, what changed].
var CHANGES = [
  ['21 Dec', 'Settings → Storage: purge other branches or purge all history, each with a confirm step. Cloud copies are not changed'],
  ['21 Dec', 'Two devices changing the same detail: the losing copy is kept as a new detail named name_device, and each device can be named in Settings'],
  ['21 Dec', 'DXF text follows AutoCAD\'s pre-2007 rules: single-byte text declared ANSI_1252, and other characters written as \\U+ escapes (this replaces the UTF-8 text in the 21 Dec entry above)'],
  ['21 Dec', 'Fingers draw only until a pen has been seen in this session, including a pen that only closes a note or hovers'],
  ['21 Dec', 'The live pen preview has the same width as the finished stroke'],
  ['21 Dec', 'File panel: export PDF, SVG, DXF and Portable (JSON) files, and import a Portable file. Portable files hold the drawing only, with no pictures or recordings'],
  ['21 Dec', 'Importing a Portable file creates a new, unlinked detail with its own dates, and real parallel files import too'],
  ['21 Dec', 'A palm or finger touch during a pen stroke is ignored, so the pen stroke finishes normally'],
  ['21 Dec', 'Pen lines keep their paper thickness when the scale changes, the same as notes and dimensions'],
  ['21 Dec', 'Apply to last line changes only that line'],
  ['21 Dec', 'The width counter review date is fixed at 16 January 2027'],
  ['21 Dec', 'Cloud: an upload finishes for the detail it started with, and a failed upload shows as not finished until it is retried. A legacy read-only detail is refused with a message, and the branch link is kept'],
  ['21 Dec', 'Copied leaders keep their bends, + Arrow works in select mode, and hiding underlays hides every picture'],
  ['21 Dec', 'DXF export: text is the right size, hatches draw a boundary only when an outline is set, and text is written as UTF-8'],
  ['18 Dec', 'Info panel: each detail has a fire rating, Unrated, 1 hour, 2 hour, 3 hour or 4 hour. It is separate from the stars, and old details show Unrated'],
  ['18 Dec', 'A detail is saved when the page is hidden or refreshed, and a mark shows while changes are not yet saved'],
  ['18 Dec', 'Cloud: when a detail was changed on two devices, the newer copy wins and the other is kept as a version'],
  ['18 Dec', 'A version with no pictures is refused, and an old detail that cannot be edited opens read-only, with a message'],
  ['18 Dec', 'Duplicating a detail gives its items new ids, so editing one copy does not change the other'],
  ['18 Dec', 'Notes wrap long words, a tap-placed note has a sensible width, and a box select picks up thick lines'],
  ['17 Dec', 'Settings → Version shows the major milestones and the five latest small bumps, so the history stays short and still shows how the app has grown'],
  ['10 Dec', 'Settings: the side panel is wider and no longer keeps a gap on its right. In dark mode, the pen buttons and drop-down menus are dark too, so their text is readable'],
  ['10 Dec', 'Settings → Drawing: the line shape is Curves, Poly arcs or Polyline. A Points kept slider from 100% down to 50% thins each stroke, so polylines get choppier and curves stay smooth. The old "Smooth out the lines" checkbox is replaced by this choice'],
  ['10 Dec', 'The line-weight picker shows the pen stroke drawn in the Icons sketch, at each weight'],
  ['10 Dec', 'The line-weight symbol in the left bar is the same size as the other icons'],
  ['10 Dec', 'The colour circles in the left bar are 25% smaller'],
  ['10 Dec', 'Playback has its own button in the lower right. It plays the latest recording from where it was last left, and a "Playback in progress" palette in the upper left has play, pause and Done'],
  ['10 Dec', 'Settings → Drawing: the Points kept slider goes down to 10%. Apply to last line sets it on the last line drawn, and Apply to all lines sets it on every line; each is one undo step'],
  ['10 Dec', 'Settings → Drawing has a Sketchy shape: each line is drawn with a small, even hand-drawn wobble that stays the same at every zoom'],
  ['10 Dec', 'While a replay plays, you can pan and zoom without ending it. Zoom extents frames the recording, and a tap on the sheet no longer closes the replay'],
  ['10 Dec', 'The toolbar icons for undo, redo, erase, zoom extents, select and image are drawn from the Icons sketch, as small vector shapes'],
  ['10 Dec', 'The tablet palette is one column. The toolbars start minimized; the ⤢ button shows them'],
  ['10 Dec', 'Settings → Drawing: Curves draws round strokes as arcs and the rest as smooth curves; Straight joins the first and last points with one line'],
  ['10 Dec', 'The grid steps with the zoom: 1/8 in, 1 in, 6 in, 1 ft, 2 ft, 4 ft and 8 ft, each as the finest step that stays readable'],
  ['10 Dec', 'Pen calibration: Calculate works out the correction, then Retry or Done. Done saves it, and the button reads Recalibrate afterwards'],
  ['9 Dec', 'The right panel takes at most a quarter of the screen (a phone keeps the full width). The Library button is the last one in the right rail. Files moved into Settings, under Keys and touch, and opens in a new tab from there'],
  ['9 Dec', 'The ⓘ panel is called File. Its first section holds Save, Save as… and New. Every export (JPEG with its metadata file, PNG, scenes, data, parallel) opens in a new tab; if the browser blocks the tab, the file downloads instead'],
  ['9 Dec', 'Library: a press on a card opens it, even a slower one; only a hold that really flips the card keeps it closed. The Cloud button has a dot: green when connected, orange for a problem, grey when signed out. A local card shows a green mark once it is in the cloud, and an orange one when it has changed since'],
  ['9 Dec', 'Settings → Drawing: smooth out the lines or not, and the shape: poly curves, lines (one straight line), or poly lines (straight segments). The show-every-colour option is removed; a tablet always shows every colour and weight'],
  ['9 Dec', 'Selection: a box dragged left to right picks what is wholly inside; dragged right to left (as in CAD) it picks everything it touches. Group and Ungroup tie items together, so picking one picks them all until they are ungrouped. Redo is a button beside undo. The microphone shows a green dot when on and a slash when muted. The eye on the selection row explains each button, on hover or tap'],
  ['9 Dec', 'The left bar, title and panels keep one size on every screen (a tablet no longer scales them up), so more of the iPad sheet is for drawing. Text, hatch, image and underlay in the + column now switch tools and highlight like the rest'],
  ['8 Nov', 'Box select: in select mode, drag a box over empty space with the pen or mouse. Every item wholly inside it is picked; two or more form a group that moves together (drag inside its dashed box), duplicates or deletes as one undo step. Esc or a tap on empty space clears it. A finger on empty space still pans'],
  ['8 Nov', 'On a tablet the bars, title and panels grow with the screen, and the right rail is a box like the left bar'],
  ['8 Nov', 'Every colour and line weight shows in the left bar on a tablet by default. Settings → Toolbars turns it on or off on any screen'],
  ['7 Nov', 'Calibrate a picture: click two points on it, type their real length, and it is scaled to that length about the first point. It then prints at the sheet scale (at 3 in = 1 ft, a 2 ft object prints as 6 in)'],
  ['7 Nov', 'Pictures (underlays) can be scaled by a percentage, turned by any number of degrees, and set straight again; the corner handle scales and the top handle turns'],
  ['7 Nov', 'Open from the Detail Library: a link with #import=<id> opens that cloud copy here, its picture as the background (never printed)'],
  ['5 Nov', 'Files button in the right rail opens files.html: links to the local files that are not in the cloud library'],
  ['1 Nov', 'Pen colour: black, red, blue and +. The + opens yellow, green, magenta, 50% grey, orange, purple, your custom colour and a mixer (HSL or CMYK grid, or type a hex)'],
  ['31 Oct', 'A cloud detail opened, duplicated or inserted here keeps its star rating (it used to reset to 1)'],
  ['31 Oct', 'Recycle bin question: Cancel has the focus for the local bin too, as it already had for the cloud bin'],
  ['31 Oct', 'Code tidy: the app and its styles are split into smaller files; nothing changes on screen'],
  ['31 Oct', 'v5: clean screen also hides the title card'],
  ['31 Oct', 'Replay opens in the right panel from the Log; the ▶ rail button is archived'],
  ['31 Oct', 'Info: New at the top, the name is edited in place, JSON under its own fold'],
  ['31 Oct', 'Settings: shorter text; the version list links the archived v4'],
  ['31 Oct', 'Dimension: a left-bar picker with icons for orthographic, aligned and angular; the mode chips left the hint bar'],
  ['31 Oct', 'Scale change keeps note boxes and dimension offsets the same size on paper; one undo step'],
  ['31 Oct', 'Graphic scale: whole increments only (1", 2", 3", 6", then feet); the bar is its true length at this zoom, so its right edge moves as you zoom'],
  ['31 Oct', 'Left bar is one panel with dividers; the microphone sits on its own row above the scene button'],
  ['31 Oct', 'Small screens: tools that do not fit on the left bar move to a second column behind a + button'],
  ['31 Oct', 'Left bar tools are centred on the bar\'s centre line'],
  ['31 Oct', 'Undo: hold it to open Redo on the right, drag onto it and let go; Ctrl+Shift+Z and Ctrl+Y also redo'],
  ['31 Oct', 'Element pop-up: Duplicate, and layer order (front, forward, back, send to back) for every drawable element'],
  ['31 Oct', 'Colour and line weight: one dot each; tap or drag along the row to choose; the choice is remembered'],
  ['31 Oct', 'Reference grid on the sheet, on by default, screen only and never in exports: one true inch a square, shades of the background; every fifth line is major'],
  ['31 Oct', 'Left bar starts from the lower left corner, above the title block, and grows upwards'],
  ['31 Oct', 'Phone: a narrower left bar, with tools still easy to tap'],
  ['31 Oct', 'Graphic scale bar keeps a fixed length; its label changes from inches to feet as you zoom'],
  ['31 Oct', 'Reference grid follows the scale: a square is one printed inch and the major lines print at 5 in. x 5 in. at any scale'],
  ['31 Oct', 'Library: All and the sort are visible by default; one list sorted by last edited (or created); edited and created dates on every card'],
  ['31 Oct', 'Library cards: a compact catalogue (picture, title, one line that follows the sort). Tap a card for its info: click the picture to play the GIF, click the title to rename, × closes, and Open, Insert as block, Duplicate, PNG and GIF'],
  ['31 Oct', 'Library header: Library and Back on the first row; Local, Cloud, Recycle bin, search, sort and + on the second. Edit tags is at the top of +, above a scrollable tag list'],
  ['31 Oct', 'Edit tags page: tags as panels with thumbnails; delete and replace a tag with a confirm; element tags as their own list; undo lasts for the page'],
  ['31 Oct', 'Ratings: 0 to 5 stars on each detail, new details start at 1, and the library sorts by rating'],
  ['31 Oct', 'Library header: sort (⇅) and + menus, recycle bin and Edit tags buttons; tags are back under + and element tags are no longer tags'],
  ['31 Oct', 'Cloud recycle bin: × on each cloud card moves it to the bin, where it can be restored or deleted for good. The local copy stays'],
  ['29 Oct', 'GIF button in a detail\'s info panel, for local and cloud details: an animated GIF of its recordings'],
  ['29 Oct', 'Library: hold a card to preview it; Rename in the info panel; clearer buttons'],
  ['29 Oct', 'Starts with a visible message if the sheet fails to load (for example a stale cached script)'],
  ['29 Oct', 'Library header: Back at the top, tags under More, New detail removed'],
  ['29 Oct', 'Cloud library options, zoom to extents, 6 in. start view'],
  ['29 Oct', 'Recording, select tool, recycle bin, names, ten starter details'],
  ['29 Oct', 'Blocks: insert one detail into another as a block; branch a block as a new version'],
  ['29 Oct', 'Cloud library works like the local one; cloud details open on this device'],
  ['29 Oct', 'Images as underlays, hidden by hand; library background switch'],
  ['29 Oct', 'Roof and floor details as drawing specs'],
  ['29 Oct', 'A JSON file of each detail, with its takes, kept on disk and uploaded with cloud saves'],
  ['29 Oct', 'Library: filter by several tags at once'],
  ['29 Oct', 'Undo on the left rail; scale bar holds two grid ticks; details can be drawn from JSON'],
  ['28 Oct', 'Library: hold-to-flip on the loaded detail only'],
  ['28 Oct', 'Hatch patterns follow section conventions; tighter left rail'],
  ['28 Oct', 'Eraser, hatch patterns, yellow pen, zoom limits; no page zoom on iPad'],
  ['27 Oct', 'Cloud collections, drawing-view background and grid, pen colours and weights'],
  ['27 Oct', 'Password sign-in and password reset in the cloud sign-in form'],
  ['27 Oct', 'Cloud sync to the Architecture project; library review'],
  ['27 Oct', 'Elements tagged from speech and geometry; library page; metadata in exports']
];
