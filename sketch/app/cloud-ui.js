// Quick Detail app — Cloud library views.
// Sign-in form, the cloud list, the cloud recycle bin, opening a cloud detail here, its recordings,
// and building and sending an upload. The Supabase calls themselves are in sketch/cloud.js.
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

// ---------------- Cloud: sign in, review what was uploaded, see the table index ----------------

// ---- Connection and upload marks. The Cloud button shows a dot: green when signed in and reachable, orange when
// something is wrong (offline, the library did not load, or the last request failed), grey when signed out.
var cloudLink = { signedIn: null, failed: false };   // signedIn: true, false, or null until checked
function cloudDotState() {
  if (!SK.Cloud.ready() || !navigator.onLine || cloudLink.failed) return 'warn';
  if (cloudLink.signedIn === true) return 'ok';
  return 'off';
}
var CLOUD_DOT_TEXT = { ok: 'Connected to the cloud', warn: 'Cloud connection problem', off: 'Not signed in to the cloud' };
function renderCloudDot() {
  var btn = document.querySelector('#libViews [data-view="cloud"]');
  if (!btn) return;
  var state = cloudDotState();
  var dot = btn.querySelector('.cloud-dot');
  if (!dot) { dot = el('span', { class: 'cloud-dot' }); btn.appendChild(dot); }
  dot.className = 'cloud-dot ' + state;
  dot.title = CLOUD_DOT_TEXT[state];
  btn.setAttribute('aria-label', 'Cloud. ' + CLOUD_DOT_TEXT[state]);
}
// Checks the sign-in once at start, so the dot is right before the library is opened.
function checkCloudLink() {
  if (!SK.Cloud.ready()) { renderCloudDot(); return; }
  SK.Cloud.session().then(function (s) { cloudLink = { signedIn: !!s, failed: false }; renderCloudDot(); })
    .catch(function () { cloudLink.failed = true; renderCloudDot(); });
}
window.addEventListener('online', renderCloudDot);
window.addEventListener('offline', renderCloudDot);

// The upload record: when each detail last went to the cloud, and the edit time it went up with. Kept on this device.
var uploads = {};
SK.DB.get('kv', 'uploads').then(function (v) { uploads = v || {}; }).catch(function () {});
checkCloudLink();
// modified: the edit time of the copy that went up (not the detail's current one, which may have changed since).
function markUploaded(d, modified) {
  uploads[d.id] = { at: Date.now(), modified: modified === undefined ? d.modified : modified };
  SK.DB.put('kv', uploads, 'uploads').catch(function () {});
}
// Set before an upload writes anything, and cleared only by markUploaded when every part has landed (owner decision S4).
// A stopped upload leaves it set: the detail shows as not finished, and the next upload finishes it.
function markUnfinished(d) {
  uploads[d.id] = Object.assign({}, uploads[d.id] || {}, { unfinished: true });
  SK.DB.put('kv', uploads, 'uploads').catch(function () {});
}
var NOT_FINISHED_TITLE = 'Not finished: an upload stopped part way. Upload it again to finish it.';
// A small dot on a local card: green when the cloud copy is current, orange when it has changed since the upload.
function uploadDot(d) {
  var up = uploads[d.id];
  if (!up) return null;
  if (up.unfinished) return el('span', { class: 'up-dot changed', title: NOT_FINISHED_TITLE });
  var changed = d.modified > up.modified;
  return el('span', { class: 'up-dot ' + (changed ? 'changed' : 'ok'),
    title: changed ? 'Changed since it was uploaded on ' + dateOf(up.at) : 'In the cloud, uploaded ' + dateOf(up.at) });
}

// Email and password sign-in, password reset and the emailed sign-in link.
function signInForm() {
  var email = el('input', { type: 'email', placeholder: 'you@example.com', 'aria-label': 'Email', class: 'field', autocomplete: 'username' });
  var password = el('input', { type: 'password', placeholder: 'Password', 'aria-label': 'Password', class: 'field', autocomplete: 'current-password' });
  var inPassword = function () { return email.value.trim(); };
  var signIn = el('button', { class: 'btn primary', text: 'Sign in', on: { click: function () {
    var v = inPassword();
    if (!v || !password.value) { toast('Enter your email and password.'); return; }
    SK.Cloud.signInWithPassword(v, password.value).then(function (r) {
      if (r.error) throw r.error;
      password.value = '';
      cloudLink = { signedIn: true, failed: false };
      renderCloudDot();
      toast('Signed in.');
      renderCloud();
    }).catch(function (e) { fail(e, 'Could not sign in: '); });
  } } });
  var forgot = el('button', { class: 'btn small', text: 'Forgot password', on: { click: function () {
    var v = inPassword();
    if (!v) { toast('Enter your email first.'); return; }
    SK.Cloud.resetPassword(v).then(function (r) {
      if (r.error) throw r.error;
      toast('If that address has an account, a reset link is on its way.');
    }).catch(function (e) { fail(e, 'Could not send the reset link: '); });
  } } });
  var link = el('button', { class: 'btn small', text: 'Email me a sign-in link', on: { click: function () {
    var v = inPassword();
    if (!v) { toast('Enter your email first.'); return; }
    SK.Cloud.signIn(v).then(function (r) {
      if (r.error) throw r.error;
      toast('Check your email. Open the link on this device to sign in.');
    }).catch(function (e) { fail(e, 'Could not send the link: '); });
  } } });
  return section('Sign in', [
    el('p', { class: 'muted', text: 'Uploads need a sign-in. Only the owner account can read or write the cloud tables.' }),
    el('div', { class: 'row' }, [email, password, signIn]),
    el('div', { class: 'row' }, [forgot, link])
  ]);
}

// Cloud collections: each tag is a collection, the same as the library on this device.
function renderCloud() {
  var body = $('libBody');
  body.innerHTML = '';
  $('libFilters').innerHTML = '';
  if (!SK.Cloud.ready()) {
    body.appendChild(el('p', { class: 'muted', text: 'The cloud library did not load. Check the connection. Drawings still save on this device.' }));
    return;
  }
  SK.Cloud.session().then(function (s) {
    cloudLink = { signedIn: !!s, failed: false };
    renderCloudDot();
    if (!s) { body.appendChild(signInForm()); return; }
    var rows = lib.cloudRows ? Promise.resolve(lib.cloudRows) : SK.Cloud.details().then(function (l) { lib.cloudRows = l; return l; });
    return rows.then(function (list) {
      backfillPreviews(list).then(function (changed) {
        if (!changed) return;
        lib.cloudRows = null;
        if (lib.view === 'cloud') renderCloud();   // read again, now with every preview
      }).catch(function (e) { fail(e, 'Could not add the previews: '); });
      lib.sessions = {};
      var lead = el('div', { class: 'row' }, [
        el('span', { class: 'muted', text: 'Signed in. Tap a detail to open it on this device.' }),
        el('button', { class: 'btn small', text: 'Sign out', on: { click: function () { lib.cloudRows = null; SK.Cloud.signOut().then(function () { cloudLink = { signedIn: false, failed: false }; renderCloudDot(); renderCloud(); }); } } })
      ]);
      showDetails(list.map(fromCloudRow), cloudCard, lead, 'Nothing uploaded yet. Open a detail, then Project info → Upload to cloud.');
    });
  }).catch(function (e) {
    cloudLink.failed = true;
    renderCloudDot();
    fail(e, 'Could not reach the cloud: ');
    body.appendChild(el('p', { class: 'muted', text: 'Try again in a moment. Your drawings still save on this device.' }));
  });
}

// A cloud card's dot: orange when the cloud copy is not finished (an upload stopped part way, S4), else nothing.
function cloudMarkOf(d) {
  return d.notFinished ? el('span', { class: 'up-dot changed', title: NOT_FINISHED_TITLE }) : null;
}

// A cloud row as a detail, keyed by the id it has on the device it came from. The branch link is kept: parentCloudId is the
// parent's row id, turned into a local id when the copy is opened (cloudParentLocalId); fork is the step it branched at.
function fromCloudRow(r) {
  return {
    id: r.local_id, name: r.name, scale: r.scale, tags: r.tags || [], items: r.items || [],
    parentId: null, parentCloudId: r.parent_id || null, fork: r.fork_step != null ? { step: r.fork_step } : null,
    created: Date.parse(r.created_at || r.updated_at), modified: Date.parse(r.updated_at), cloud: r,
    rating: r.metadata && r.metadata.rating != null ? r.metadata.rating : null,
    fireRating: SK.fireRatingCode(r.metadata && r.metadata.fire_rating),
    preview: r.metadata && r.metadata.preview || null, itemsLoaded: r.items !== undefined,
    notFinished: !!(r.metadata && r.metadata.incomplete)
  };
}

// The small picture a detail is listed with: the same picture the library draws, saved as a JPEG data URL.
function previewUrlOf(d) {
  return SK.whenImages(visible(d.items || [])).then(function () {
    var a = acFor(d);
    return cardPicture(d.items || [], cardBounds(d.items || [], a), a, libColors()).toDataURL('image/jpeg', 0.8);
  });
}

// Older uploads have no preview yet. Once, when the list is read, each one gets its preview from its drawing.
function backfillPreviews(rows) {
  var missing = rows.filter(function (r) { return !(r.metadata && r.metadata.preview); });
  if (!missing.length) return Promise.resolve(false);
  return missing.reduce(function (p, r) {
    return p.then(function () {
      return SK.Cloud.itemsOf(r.id).then(function (items) {
        return previewUrlOf({ items: items, scale: r.scale }).then(function (url) { return SK.Cloud.setPreview(r.id, url); });
      });
    });
  }, Promise.resolve()).then(function () { return true; });
}

// Opens a cloud card: its drawing is read first, since the info and the actions need it.
function openCard(d, fromCloud) {
  if (!fromCloud || d.itemsLoaded) { showDetailInfo(d, fromCloud); return; }
  SK.Cloud.itemsOf(d.cloud.id).then(function (items) {
    d.items = items; d.itemsLoaded = true;
    showDetailInfo(d, fromCloud);
  }).catch(function (e) { fail(e, 'Could not open: '); });
}

// Moves a detail from the cloud library to the cloud recycle bin. Its files stay until it is deleted for good from the bin.
// The copy on this device stays. "Don't ask for 5 minutes" is shared with the local bin.
function deleteFromCloud(d) {
  function go() {
    SK.Cloud.softDelete(d.cloud.id).then(function () {
      toast('Moved "' + d.name + '" to the cloud recycle bin.');
      lib.cloudRows = null;
      renderLibrary();
    }).catch(function (e) { fail(e, 'Could not move to the bin: '); });
  }
  confirmBin('cloud recycle bin', 'Its recordings go with it. You can restore it from Library → Recycle bin until you empty the cloud bin. The copy in this browser stays.', d, go);
}

// Deletes a detail from the cloud for good. Used by the cloud recycle bin only.
function purgeCloud(r) {
  return SK.Cloud.purge(r).then(function () { lib.cloudRows = null; toast('Deleted "' + r.name + '" from the cloud.'); });
}

// Deletes every detail in the cloud bin for good, after a confirm.
function emptyCloudBin(rows) {
  if (!window.confirm('Empty the cloud recycle bin? ' + rows.length + (rows.length === 1 ? ' detail and its recordings' : ' details and their recordings') + ' will be deleted from the cloud for good.')) return;
  rows.reduce(function (p, r) { return p.then(function () { return SK.Cloud.purge(r); }); }, Promise.resolve())
    .then(function () { lib.cloudRows = null; toast('The cloud recycle bin is empty.'); renderBin(); })
    .catch(function (e) { fail(e, 'Could not empty the cloud bin: '); });
}

// The cloud recycle bin, listed under the local bin when this browser is signed in to the cloud.
function renderCloudBin(body) {
  if (!SK.Cloud.ready()) return;
  SK.Cloud.session().then(function (s) {
    if (!s) return;
    return SK.Cloud.trashed().then(function (rows) {
      body.appendChild(el('h3', { text: 'Cloud recycle bin · ' + rows.length }));
      if (!rows.length) { body.appendChild(el('p', { class: 'muted', text: 'The cloud bin is empty.' })); return; }
      body.appendChild(el('div', { class: 'row bin-head' }, [
        el('p', { class: 'muted', text: rows.length + (rows.length === 1 ? ' detail' : ' details') + ' in the cloud bin. Restore them, or delete them for good from the cloud.' }),
        el('button', { class: 'btn danger', text: 'Empty cloud bin', on: { click: function () { emptyCloudBin(rows); } } })
      ]));
      rows.forEach(function (r) {
        body.appendChild(el('article', { class: 'bin-row' }, [
          el('b', { text: r.name }),
          el('span', { class: 'muted', text: 'Deleted ' + dateOf(Date.parse(r.deleted_at)) + ' · ' + (r.items || []).length + ' elements' }),
          el('div', { class: 'row' }, [
            el('button', { class: 'btn', text: 'Restore', on: { click: function () {
              SK.Cloud.restore(r.id).then(function () {
                toast('Restored "' + r.name + '" from the cloud bin.');
                lib.cloudRows = null;
                renderBin();
              }).catch(function (e) { fail(e, 'Could not restore: '); });
            } } }),
            el('button', { class: 'btn danger', text: 'Delete for good', on: { click: function () {
              if (window.confirm('Delete "' + r.name + '" from the cloud for good? Its recordings and scene pictures go too. This cannot be undone.')) purgeCloud(r).then(renderBin).catch(function (e) { fail(e, 'Could not delete: '); });
            } } })
          ])
        ]));
      });
    });
  }).catch(function (e) { fail(e, 'Could not read the cloud bin: '); });
}

// The local id of the detail a cloud copy was branched from, or null when it has none or it is not in the cloud.
function cloudParentLocalId(d) {
  if (!d.parentCloudId) return Promise.resolve(null);
  return SK.Cloud.localIdOf(d.parentCloudId).catch(function () { return null; });
}

// This browser's copy of a detail, kept as a saved version in the cloud before a cloud copy replaces it (as a load does).
function keepLocalCopy(localId, mine) {
  toast('Saving this browser\'s copy as a version first…');
  return SK.Cloud.cloudRowOf(localId).then(function (row) {
    if (!row) throw new Error('the cloud copy is not there any more');
    return saveCopyVersion(row, mine);
  });
}

// Open a cloud detail on this device. A copy already here is kept unless the cloud one is newer and you agree.
// Replacing it saves this browser's copy as a version first, and the open copy's unsaved edits are written before
// that copy is read. The copy keeps the branch link it has in the cloud (its parent and fork step, S3).
function openCloudDetail(d) {
  return cloudParentLocalId(d).then(function (parentId) {
    d.parentId = parentId;
    return detail && detail.id === d.id ? saveNow() : null;   // unsaved edits of the open copy go to the store first
  }).then(function () {
    return SK.DB.get('details', d.id);
  }).then(function (mine) {
    if (mine && d.modified > mine.modified && cloudReplaceRefused(d.id, mine)) return null;
    var newer = !!mine && d.modified > mine.modified;
    // Both copies changed since they last agreed (a conflict): this browser's copy is kept as a new detail, not replaced.
    var lost = newer && SK.isConflict(mine.modified, d.cloud, lastSeenOf(mine)) ? mine : null;
    var replace = newer && (!!lost || window.confirm('This browser has an older copy of "' + d.name + '". Replace it with the cloud version?'));
    var keep = !replace ? Promise.resolve()
      : lost ? keepAsConflict(lost, deviceLabel()).then(function (rec) { toast('Both copies changed. This browser\'s copy is in the library as "' + rec.name + '".'); })
      : keepLocalCopy(d.id, mine);
    return keep.then(function () {
      var use = mine;
      if (!mine) use = d;
      else if (replace) use = Object.assign({}, mine, d);
      var copy = { id: use.id, name: use.name, scale: use.scale, tags: use.tags, items: use.items, parentId: use.parentId || null, fork: use.fork || null, created: use.created, modified: use.modified,
        rating: use.rating == null && mine ? mine.rating : use.rating,   // the cloud's rating, else this browser's
        cloudSeen: d.modified };   // the cloud edit time this copy came from (DEC-006)
      SK.setFireRating(copy, SK.fireRatingCode(use.fireRating));   // the fire rating comes with the copy (DEC-007)
      var save = use === mine ? Promise.resolve() : saveDetail(copy, [], null);
      return save.then(function () {
        closeLibrary();
        return openDetail(use === mine ? mine : copy);
      });
    });
  }).catch(function (e) { fail(e, 'Could not open: '); });
}

// Opens a cloud copy named by an id, as a link does: index.html#import=<id>. A copy made in the Detail Library
// keeps its picture as a background underlay (no-print), so the sheet opens with the picture under the drawing.
function importCloudLink(localId) {
  if (!SK.Cloud.ready()) { toast('The cloud library did not load. Check the connection and try again.'); return Promise.resolve(null); }
  return SK.Cloud.session().then(function (s) {
    if (!s) { toast('Sign in to the cloud library (Library, then Cloud) to open this copy from the Detail Library.'); return null; }
    return SK.Cloud.init().from('sketch_details')
      .select('id, local_id, name, scale, tags, items, metadata, created_at, updated_at, parent_id, fork_step')
      .eq('local_id', localId).maybeSingle()
      .then(function (r) {
        if (r.error) throw r.error;
        if (!r.data) { toast('No cloud copy with that id. It may be in the recycle bin.'); return null; }
        var d = fromCloudRow(r.data);
        if (r.data.metadata && r.data.metadata.source === 'detail-library') {
          d.items = d.items.map(function (it) { return it.kind === 'image' ? Object.assign({}, it, { noPrint: true }) : it; });
        }
        return openCloudDetail(d);
      });
  }).catch(function (e) { fail(e, 'Could not open the cloud copy: '); });
}

// Reads index.html#import=<id> once at startup, then clears it from the address bar.
function importFromHash() {
  var m = /^#import=(.+)$/.exec(location.hash || '');
  if (!m) return null;
  var id = decodeURIComponent(m[1]);
  history.replaceState(null, '', location.pathname + location.search);
  return importCloudLink(id);
}

// The recordings uploaded for a cloud detail: audio and scene pictures.
function renderCloudDetail(d) {
  var body = $('libBody');
  body.innerHTML = '';
  body.appendChild(el('div', { class: 'row' }, [
    el('button', { class: 'btn small', text: '← All uploads', on: { click: renderCloud } }),
    el('b', { text: d.name })
  ]));
  Promise.all([SK.Cloud.recordingsOf(d.id), SK.Cloud.snapshotsOf(d.id)]).then(function (r) {
    var recs = r[0], snaps = r[1];
    if (!recs.length) body.appendChild(el('p', { class: 'muted', text: 'No recordings uploaded for this detail yet.' }));
    return Promise.all(recs.map(function (rec) {
      var mine = snaps.filter(function (s) { return s.recording_id === rec.id; });
      var audio = rec.audio_path ? SK.Cloud.signedUrl(rec.audio_path).then(function (u) {
        return el('audio', { controls: true, preload: 'none', src: u });
      }) : Promise.resolve(el('span', { class: 'muted', text: 'No sound in this recording.' }));
      return audio.then(function (player) {
        return el('article', { class: 'rec-review' }, [
          el('b', { text: new Date(rec.recorded_at).toLocaleString() + ' · ' + SK.formatTime(rec.duration_ms) + ' · ' + mine.length + (mine.length === 1 ? ' scene' : ' scenes') }),
          player,
          el('div', { class: 'snaps' }, mine.map(snapCard))
        ]);
      });
    })).then(function (boxes) { boxes.forEach(function (b) { body.appendChild(b); }); });
  }).catch(function (e) { fail(e, 'Could not open: '); });
}

// One uploaded scene picture with its time and words.
function snapCard(s) {
  var img = el('img', { alt: 'Scene ' + s.scene_index });
  SK.Cloud.signedUrl(s.image_path).then(function (u) { img.src = u; }).catch(function () {});
  var words = s.said ? ' · ' + SK.firstWords(s.said, 10) : '';
  return el('figure', { class: 'snap' }, [img, el('figcaption', { text: 'Scene ' + s.scene_index + ' · ' + SK.formatTime(s.start_ms) + words })]);
}

// The copy an upload works from: the record and its drawing as they are when the upload starts. Changes made while the
// upload runs go to the next one, and the detail record itself is never replaced by this copy (owner decision S1).
function copyForUpload(d) {
  return Object.assign({}, d, { items: clone(d.items || []), tags: (d.tags || []).slice() });
}

// Everything one upload needs: the plan, and the media behind each path (audio, scene pictures, metadata).
// d and list are the detail and its sessions as the upload started; nothing here reads the open detail.
function buildUpload(d, list) {
  var an = SK.analyze(d, list, acFor(d));
  var plan = SK.cloudPlan(d, list, an);
  var media = {};
  var previewP = previewUrlOf(d);
  var jobs = [];
  plan.files.forEach(function (f) {
    if (f.kind === 'metadata') {
      media[f.path] = new Blob([JSON.stringify(SK.detailMetadata(d, an), null, 1)], { type: 'application/json' });
      return;
    }
    if (f.kind === 'parallel') {
      media[f.path] = new Blob([JSON.stringify(parallelOf(d, list, null), null, 1)], { type: 'application/json' });
      return;
    }
    var s = list.filter(function (x) { return x.id === f.sessionId; })[0];
    if (f.kind === 'audio') { media[f.path] = s.audio; return; }
    var sc = an.scenes.filter(function (x) { return x.sessionId === f.sessionId && x.index === f.sceneIndex; })[0];
    var items = SK.stateAt(s, sc.end);
    var b = SK.itemsBounds(visible(SK.printable(items)), acFor(d)) || SK.itemsBounds(visible(SK.printable(d.items)), acFor(d));
    if (!b) return;
    jobs.push(new Promise(function (resolve) {
      sheetCanvas(items, b, d).toBlob(function (blob) { media[f.path] = blob; resolve(); }, 'image/jpeg', 0.9);
    }));
  });
  return Promise.all(jobs).then(function () { return previewP; }).then(function (url) {
    plan.detail.metadata.preview = url;   // the list shows this picture, so it is read from the row, not the drawing
    plan.detail.metadata.device = deviceLabel();   // the device that wrote this row: a conflict copy is named after it
    plan.detail.metadata.syncedModified = Date.parse(plan.detail.updated_at);   // the edit time both sides agree on after this upload
    return { plan: plan, media: media };
  });
}

// Two devices, one detail (DEC-006, owner answer Q6): the newer copy wins, and the copy that loses is kept as a
// saved version first, so nothing is lost. When both copies changed since they last agreed (a conflict), the copy
// that loses is kept as a new detail instead, named after its device (owner decision), so the two can be split up.
var CONFLICT_LOADED = 'A newer copy from another device was loaded. Your copy is saved as a version.';

// This browser's storage and device label (sketch/cloud.js). The label is written into cloud rows and names a conflict copy.
function deviceStorage() { try { return window.localStorage; } catch (e) { return null; } }
function deviceLabel() { return SK.deviceLabel(deviceStorage()); }

// The cloud edit time this device last saw for a detail: kept on its record (cloudSeen), or else the time of its last upload.
// cloudSeen is the edit time both sides last agreed on (the "syncedModified" of this record).
function lastSeenOf(d) {
  if (d.cloudSeen != null) return d.cloudSeen;
  return uploads[d.id] ? uploads[d.id].modified : null;
}

// Keeps a copy that lost a conflict as a new detail of this browser: named "<name>_<device label>" (SK.conflictName),
// tagged conflict, with an id of its own, so the library lists it like any other detail. c: { name, scale, tags, items,
// rating, fireRating, modified }. Resolves to the new record.
function keepAsConflict(c, label) {
  return SK.DB.all('details').then(function (all) {
    var taken = (all || []).map(function (x) { return x.name; });
    var rec = newDetail(SK.conflictName(c.name, label, taken));
    rec.scale = c.scale;
    rec.tags = (c.tags || []).filter(function (t) { return t !== 'conflict'; }).concat('conflict');
    rec.items = clone(c.items || []);
    rec.modified = c.modified || Date.now();
    rec.rating = c.rating == null ? 1 : c.rating;
    SK.setFireRating(rec, SK.fireRatingCode(c.fireRating));
    return saveDetail(rec, [], null).then(function () { return rec; });
  });
}

// Both copies changed since they last agreed. The newer copy keeps the name and goes on as usual; the other copy is kept
// as a new detail of this browser (keepAsConflict). No version is written for it. act: the decideSync result, 'upload'
// when this copy is the newer one, 'load-cloud' when the cloud copy is.
function resolveConflict(row, d, copy, act, list) {
  if (act === 'load-cloud') return loadCloudCopy(row, d, copy);
  // This copy is the newer one: the cloud copy is kept aside first, then this copy goes up over it.
  return SK.Cloud.itemsOf(row.id).then(function (items) {
    return keepAsConflict({ name: row.name, scale: row.scale, tags: row.tags, items: items, rating: row.metadata.rating,
      fireRating: row.metadata.fire_rating, modified: Date.parse(row.updated_at) }, row.metadata.device);
  }).then(function (rec) {
    toast('Both copies changed. The cloud copy is kept in the library as "' + rec.name + '". Uploading this copy.');
    return uploadNow(d, copy, list);
  });
}

// Saves a detail record changed here. The open detail goes with its parallel, as on every save; another one only its record.
// A read-only record is never written here: the write would stamp it with the schema, and then it is no longer read-only.
function saveChanged(d) {
  if (isReadOnly(d.id)) return Promise.resolve();
  if (detail === d) return saveDetail(d, sessions, take);
  cacheDetail(d);
  return SK.DB.put('details', d);
}

// A record saved before the format marker existed is read-only here (details.js). A cloud copy never replaces it (owner
// decision S5): the person is told to rename it and save it as new. stored: the record as it is in the store, when read.
// Returns true when the replace is refused, after the message is shown.
var CLOUD_READ_ONLY_MESSAGE = "This detail was saved by an older version and can't be replaced from the cloud here. Rename it, save it as new, then try again.";
function cloudReplaceRefused(id, stored) {
  var legacy = isReadOnly(id) || (!!stored && stored.schema == null);
  if (legacy) toast(CLOUD_READ_ONLY_MESSAGE);
  return legacy;
}

// One copy of a detail as a saved version ZIP, built the way the viewer builds one: its drawing and one picture.
// copy: { id, name, scale, tags, items }. Resolves to a Blob.
function copyVersionZip(version, copy) {
  var items = copy.items || [];
  var b = SK.itemsBounds(visible(SK.printable(items)), acFor({ scale: copy.scale })) || { minx: 0, miny: 0, maxx: 1, maxy: 1 };
  var file = SK.pointName('0', 1);
  var picture = sheetCanvas(items, b, { name: copy.name, scale: copy.scale, tags: copy.tags || [] });
  return new Promise(function (resolve, reject) {
    picture.toBlob(function (blob) { if (blob) resolve(blob); else reject(new Error('a picture could not be made')); }, 'image/png');
  }).then(function (blob) { return blob.arrayBuffer(); }).then(function (ab) {
    var made = SK.versionFiles({
      version: version, rootId: copy.id,
      lanes: [{ id: 'a', label: '0', parentId: null, fork: null, name: copy.name, offset: 0, stepNotes: [],
        points: [{ step: 1, kind: 'end', items: items, scale: copy.scale, file: file }] }],
      embeds: SK.embedsOf(items, sourceOf)
    });
    var zip = SK.makeZip([
      { name: 'state.json', data: made['state.json'] },
      { name: 'manifest.json', data: made['manifest.json'] },
      { name: file, data: new Uint8Array(ab) }
    ]);
    return new Blob([zip], { type: 'application/zip' });
  });
}

// Saves one copy as the next saved version of the detail in the cloud. row: the cloud row (its id and version number).
function saveCopyVersion(row, copy) {
  var next = (row.version || 1) + 1;
  return copyVersionZip(next, copy).then(function (zip) { return SK.Cloud.saveVersion(row.id, copy.id, next, zip); });
}

// The cloud copy is newer: this device's copy is saved as a version, then the cloud copy replaces the drawing, name,
// scale, tags and rating here. Nothing is uploaded. lost: set when both copies changed (a conflict). This device's copy
// is then kept as a new detail (keepAsConflict) instead of a version.
function loadCloudCopy(row, d, lost) {
  if (cloudReplaceRefused(d.id)) return Promise.resolve();
  var at = Date.parse(row.updated_at);
  var kept = null;
  toast(lost ? 'Both copies changed. Keeping this browser\'s copy as a new detail…' : 'A newer copy from another device is in the cloud. Saving your copy first…');
  var first = lost
    ? keepAsConflict(lost, deviceLabel()).then(function (rec) { kept = rec; })
    : saveCopyVersion(row, d);
  return first
    .then(function () { return SK.Cloud.itemsOf(row.id); })
    .then(function (items) {
      d.name = row.name;
      d.scale = row.scale;
      d.tags = row.tags || [];
      d.items = items;
      if (row.metadata && row.metadata.rating != null) d.rating = row.metadata.rating;
      SK.setFireRating(d, SK.fireRatingCode(row.metadata && row.metadata.fire_rating));   // the cloud's fire rating, Unrated if none
      d.modified = at;
      d.cloudSeen = at;
      return saveChanged(d);
    }).then(function () {
      markUploaded(d);
      if (detail === d) openDetail(d).catch(function (e) { fail(e, 'Could not show the loaded copy: '); });
      toast(kept ? 'The cloud copy is loaded here. This browser\'s copy is in the library as "' + kept.name + '".' : CONFLICT_LOADED);
    });
}

// The upload itself: the plan and its media go to the cloud, then this device records the edit time the cloud now holds.
// d: the open detail record (it gets the cloud edit time). copy and list: what was captured when the upload started.
function uploadNow(d, copy, list) {
  toast('Preparing the upload…');
  return buildUpload(copy, list).then(function (u) {
    var written = Date.parse(u.plan.detail.updated_at);   // the edit time of the copy that goes up
    markUnfinished(d);   // until every part has landed (S4)
    return SK.Cloud.upload(u.plan, u.media, toast).then(function (res) {
      markUploaded(d, written);   // the green dot on the card says it is in the cloud
      d.cloudSeen = written;
      saveChanged(d).catch(function (e) { fail(e, 'Could not record the upload on this device: '); });
      cloudLink.failed = false;
      renderCloudDot();
      toast('Uploaded "' + d.name + '": ' + res.recordings + (res.recordings === 1 ? ' recording.' : ' recordings.'));
    });
  });
}

// Uploads the open detail with its recordings, scene pictures and metadata. Asks to sign in first.
// Before it writes, it reads the cloud copy and applies the two-device rule (DEC-006, SK.decideSync in sketch/cloud.js).
function uploadToCloud() {
  // A take still recording is saved first, so the upload has its scenes. Then the detail and its sessions are captured:
  // the upload finishes for this detail, whichever detail is open by the time it ends (owner decision S1).
  stopRecording().then(function () {
    var d = detail, list = sessions.slice(), copy = copyForUpload(detail);
    return SK.Cloud.session().then(function (s) {
      if (!s) {
        toast('Sign in first. Open Library → Cloud to get the link.');
        lib.view = 'cloud';
        openLibrary();
        return null;
      }
      toast('Checking the cloud copy…');
      return SK.Cloud.cloudRowOf(d.id).then(function (row) {
        var at = row && row.updated_at ? Date.parse(row.updated_at) : null;
        var seen = lastSeenOf(d);
        var act = SK.decideSync(copy.modified || Date.now(), at, seen);
        // A cloud copy that was not finished (an upload stopped part way, S4) is never loaded: this copy finishes it.
        var unfinished = !!(row && row.metadata && row.metadata.incomplete);
        if (unfinished && act === 'load-cloud') act = 'upload';
        // Both copies changed since they last agreed: a conflict. An unfinished cloud copy is not one (S4).
        if (!unfinished && SK.isConflict(copy.modified || Date.now(), row, seen)) return resolveConflict(row, d, copy, act, list);
        if (act === 'load-cloud') return loadCloudCopy(row, d);
        // The cloud copy changed since this device last saw it, and this device's copy is the newer one. The cloud copy
        // loses, so it is saved as a version before the upload replaces it. An unfinished one is kept the same way, unless
        // this device wrote it itself (its edit time is the one this device last saw).
        var keep = row && (unfinished ? at !== seen : act === 'upload' && (seen == null || at > seen));
        var first = keep
          ? SK.Cloud.itemsOf(row.id)
            .then(function (items) { return saveCopyVersion(row, { id: d.id, name: row.name, scale: row.scale, tags: row.tags, items: items }); })
            .then(function () { toast(unfinished
              ? 'An unfinished copy from the cloud is saved as a version. Uploading this copy.'
              : 'The cloud copy from another device is saved as a version. Uploading your newer copy.'); })
          : Promise.resolve();
        return first.then(function () { return uploadNow(d, copy, list); });
      });
    });
  }).catch(function (e) { fail(e, 'Upload failed: '); });
}
