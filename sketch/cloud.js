// Quick Detail — cloud sync to the Supabase "Architecture" project. Tables: sketch_details, sketch_recordings,
// sketch_snapshots, table_index. Media goes to the private bucket sketch-media.
//
// Only the planner (SK.cloudPlan) is pure and runs in Node. The client needs supabase-js and a signed-in owner;
// Row Level Security in the database refuses everyone else.
(function (root) {
  'use strict';

  var SK = root.SK || {};

  // Public values. The publishable key is meant for browsers; the database policies do the protecting.
  SK.CLOUD = {
    url: 'https://xabgankckrcuhcgdolrg.supabase.co',
    key: 'sb_publishable_kncKodoYJZ6ByexwWM_TtQ_OpW68M5f',
    bucket: 'sketch-media',
    library: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js'
  };

  function extOf(type) {
    if (!type) return 'webm';
    if (type.indexOf('mp4') >= 0) return 'm4a';
    if (type.indexOf('ogg') >= 0) return 'ogg';
    return 'webm';
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // Everything one detail needs in the cloud, with the storage path of each file. No I/O.
  //   detail:     the row for sketch_details
  //   recordings: rows for sketch_recordings (audio_path points at a file in the bucket)
  //   snapshots:  rows for sketch_snapshots (image_path points at a JPEG in the bucket)
  //   files:      { path, kind, sessionId?, sceneIndex? } for every file the upload must write
  //               (metadata.json, parallel.json with the JSON parallel of the drawing and its takes, audio, scene JPEGs)
  SK.cloudPlan = function (detail, sessions, an) {
    var base = detail.id + '/';
    var metaPath = base + 'metadata.json';
    var files = [{ path: metaPath, kind: 'metadata' }, { path: base + 'parallel.json', kind: 'parallel' }];
    var recordings = [];
    var snapshots = [];

    var detailRow = {
      local_id: detail.id,
      name: detail.name,
      scale: detail.scale,
      tags: detail.tags || [],
      items: detail.items,
      // The fire rating rides in metadata, as the star rating does, so the table needs no new column (DEC-007).
      // It is the code, or null when Unrated.
      metadata: Object.assign({}, SK.detailMetadata(detail, an), {
        rating: detail.rating == null ? 1 : detail.rating,
        fire_rating: SK.fireRatingCode(detail.fireRating) === 'unrated' ? null : SK.fireRatingCode(detail.fireRating)
      }),
      parent_local_id: detail.parentId || null,
      fork_step: detail.fork && detail.fork.step != null ? detail.fork.step : null,
      updated_at: new Date(detail.modified || Date.now()).toISOString()
    };

    sessions.forEach(function (s) {
      var rp = base + s.id + '/';
      var audioPath = s.audio ? rp + 'audio.' + extOf(s.audio.type) : null;
      if (audioPath) files.push({ path: audioPath, kind: 'audio', sessionId: s.id });
      recordings.push({
        local_id: s.id,
        detail_local_id: detail.id,
        recorded_at: new Date(s.created).toISOString(),
        duration_ms: s.duration || 0,
        scale: s.scale || null,
        base: s.base,
        events: s.events,
        speech: s.speech || [],
        voice: s.voice || [],
        audio_offset_ms: s.audioOffset || 0,
        audio_path: audioPath,
        audio_type: s.audio ? s.audio.type : null
      });

      var scenes = an.scenes.filter(function (sc) { return sc.sessionId === s.id; });
      scenes.forEach(function (sc, i) {
        var imagePath = rp + 'scene-' + pad(i + 1) + '.jpg';
        files.push({ path: imagePath, kind: 'snapshot', sessionId: s.id, sceneIndex: sc.index });
        snapshots.push({
          local_id: s.id + '-' + sc.index,
          recording_local_id: s.id,
          detail_local_id: detail.id,
          scene_index: sc.index,
          start_ms: sc.start,
          end_ms: sc.end,
          said: sc.text || null,
          image_path: imagePath,
          metadata: SK.sceneMetadata(detail, an, sc, SK.stateAt(s, sc.end).map(function (it) { return it.id; }))
        });
      });
    });

    return { detail: detailRow, recordings: recordings, snapshots: snapshots, files: files, metadataPath: metaPath };
  };

  // The two-device rule (DEC-006). Pure: it gets times, not the cloud itself, so Node can test every case.
  //   local:    this device's edit time for the detail (ms since 1970)
  //   cloud:    the cloud row's updated_at (ms), or null when the detail is not in the cloud
  //   lastSeen: the cloud updated_at this device last saw for the detail (ms), or null when it has never seen one
  // Returns one of:
  //   'upload'     upload this device's copy as before. No cloud copy, or the cloud copy has not changed since this
  //                device last saw it, or this device's copy is newer than the cloud copy (the newer copy wins).
  //   'load-cloud' the cloud copy is newer. Keep this device's copy as a saved version, then load the cloud copy.
  //   'same'       both copies have the same edit time, so there is nothing to choose between.
  // The caller checks the cloud copy first: a cloud copy that changed since this device last saw it is saved as a
  // version before an 'upload' that replaces it (see uploadToCloud in sketch/app/cloud-ui.js).
  SK.decideSync = function (local, cloud, lastSeen) {
    if (cloud == null) return 'upload';
    if (local === cloud) return 'same';
    if (lastSeen != null && cloud <= lastSeen) return 'upload';
    return local > cloud ? 'upload' : 'load-cloud';
  };

  // ---------------------------------------------------------------
  // Devices and conflicts (owner decision: each device has its own id, so a conflict can be named after the device).
  // ---------------------------------------------------------------

  SK.DEVICE_ID_KEY = 'qd.deviceId';
  SK.DEVICE_LABEL_KEY = 'qd.deviceLabel';
  var DEVICE_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
  var memoryDeviceId = null;   // used only when the browser refuses to store the id (private mode, storage off)

  // A short random id, six letters and digits. rand returns a number in [0, 1).
  SK.newDeviceId = function (rand) {
    var s = '';
    for (var i = 0; i < 6; i++) s += DEVICE_CHARS.charAt(Math.floor((rand || Math.random)() * DEVICE_CHARS.length));
    return s;
  };

  // The id of this browser: made once, then kept. storage: an object with getItem and setItem (localStorage in the browser).
  SK.deviceId = function (storage, rand) {
    var id = null;
    try { id = storage.getItem(SK.DEVICE_ID_KEY); } catch (e) { id = null; }
    if (!id) id = memoryDeviceId || SK.newDeviceId(rand);
    try { if (storage.getItem(SK.DEVICE_ID_KEY) !== id) storage.setItem(SK.DEVICE_ID_KEY, id); } catch (e) { /* not kept: memory only */ }
    memoryDeviceId = id;
    return id;
  };

  // The label this device shows and writes into cloud rows: the name the person gave it, else device-<id>.
  SK.deviceLabel = function (storage, rand) {
    var custom = null;
    try { custom = storage.getItem(SK.DEVICE_LABEL_KEY); } catch (e) { custom = null; }
    if (custom && custom.trim()) return custom.trim();
    return 'device-' + SK.deviceId(storage, rand);
  };

  // Stores the person's name for this device (trimmed, one line, at most 40 characters). Empty removes it: the default comes back.
  SK.setDeviceLabel = function (storage, text) {
    var t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 40);
    try { if (t) storage.setItem(SK.DEVICE_LABEL_KEY, t); else storage.removeItem(SK.DEVICE_LABEL_KEY); } catch (e) { /* not kept */ }
    return SK.deviceLabel(storage);
  };

  // Is there a conflict? Both copies changed since they last agreed. Pure: times in ms.
  //   local: this copy's edit time
  //   row:   the cloud row, or null when the detail is not in the cloud (its updated_at is the cloud's edit time)
  //   seen:  the cloud edit time this device last agreed on (cloudSeen), or null when it never agreed
  // A row with no device or syncedModified in its metadata carries no conflict information (written before this rule),
  // so it is never a conflict: it keeps the old handling. An unfinished row (metadata.incomplete) is not a conflict either.
  SK.isConflict = function (local, row, seen) {
    var meta = row && row.metadata;
    if (!meta || meta.device == null || meta.syncedModified == null || meta.incomplete) return false;
    if (seen == null || local == null) return false;
    var cloud = Date.parse(row.updated_at);
    if (isNaN(cloud) || local === cloud) return false;
    return cloud > seen && local > seen;
  };

  // The name of a copy that lost a conflict: "<name>_<device label>", with _2, _3 and so on when that name is taken.
  //   taken: the names already in this browser's library
  SK.conflictName = function (name, label, taken) {
    var base = name + '_' + label, out = base, n = 2;
    while ((taken || []).indexOf(out) >= 0) out = base + '_' + n++;
    return out;
  };

  // ---------------------------------------------------------------
  // Client. Browser only: needs window.supabase (supabase-js) and a signed-in owner.
  // ---------------------------------------------------------------

  SK.Cloud = {
    client: null,

    ready: function () { return !!window.supabase; },

    init: function () {
      if (this.client) return this.client;
      if (!window.supabase) throw new Error('The cloud library did not load. Check the connection and try again.');
      this.client = window.supabase.createClient(SK.CLOUD.url, SK.CLOUD.key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      return this.client;
    },

    session: function () {
      return this.init().auth.getSession().then(function (r) { return r.data.session; });
    },

    // Sends a sign-in link to the email address. Only the owner's address can use the database.
    signIn: function (email) {
      return this.init().auth.signInWithOtp({
        email: email,
        options: { emailRedirectTo: location.href.split('#')[0], shouldCreateUser: true }
      });
    },

    // Password sign-in, for the owner account. The session is kept in this browser.
    signInWithPassword: function (email, password) {
      return this.init().auth.signInWithPassword({ email: email, password: password });
    },

    // Sends a password reset link. It returns to this page, so the Site URL and redirect URLs must allow it.
    resetPassword: function (email) {
      return this.init().auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] });
    },

    signOut: function () { return this.init().auth.signOut(); },

    // Writes one detail with its recordings, scene snapshots and media. Re-running updates the same rows.
    // media: { [path]: Blob } for every path in plan.files.
    // The copy is marked incomplete (metadata.incomplete) from its first write until the last part has landed, so a
    // stopped upload shows as not finished in the cloud, and the next upload finishes it (owner decision S4).
    upload: function (plan, media, progress) {
      var c = this.init();
      var note = function (msg) { if (progress) progress(msg); };
      var detailId, recMap = {}, doneMeta = null;

      // The row's metadata is merged with what the cloud holds: a key this upload does not carry (the source of a
      // detail-library copy, for one) is kept, and the keys it does carry are the new values (as setPreview does).
      return c.from('sketch_details').select('metadata').eq('local_id', plan.detail.local_id).maybeSingle()
        .then(function (cur) {
          if (cur.error) throw cur.error;
          var merged = Object.assign({}, cur.data && cur.data.metadata || {}, plan.detail.metadata);
          doneMeta = Object.assign({}, merged, { incomplete: false });
          var row = Object.assign({}, plan.detail, { metadata: Object.assign({}, merged, { incomplete: true }) });
          // A copy with no fork step leaves the cloud's fork step as it is (fork_step is not written as null). The parent
          // link is kept the same way: parent_id is set below only when this copy names a parent.
          delete row.parent_local_id;   // a local id, not a column: the parent row id is set below
          if (row.fork_step == null) delete row.fork_step;
          return c.from('sketch_details').upsert(row, { onConflict: 'local_id' }).select('id, local_id').single();
        })
        .then(function (r) {
          if (r.error) throw r.error;
          detailId = r.data.id;
          note('Detail saved.');
          if (!plan.detail.parent_local_id) return null;
          return c.from('sketch_details').select('id').eq('local_id', plan.detail.parent_local_id).maybeSingle();
        })
        .then(function (parent) {
          if (!parent || !parent.data) return null;
          return c.from('sketch_details').update({ parent_id: parent.data.id }).eq('id', detailId);
        })
        .then(function () {
          var files = plan.files.filter(function (f) { return media[f.path]; });
          var i = 0;
          return files.reduce(function (p, f) {
            return p.then(function () {
              i++;
              note('Uploading ' + i + ' of ' + files.length + '.');
              return c.storage.from(SK.CLOUD.bucket).upload(f.path, media[f.path], {
                upsert: true,
                contentType: f.kind === 'audio' ? (media[f.path].type || 'audio/webm') : f.kind === 'snapshot' ? 'image/jpeg' : 'application/json'
              }).then(function (u) { if (u.error) throw u.error; });
            });
          }, Promise.resolve());
        })
        .then(function () {
          var rows = plan.recordings.map(function (r) {
            var row = Object.assign({}, r, { detail_id: detailId });
            delete row.detail_local_id;
            return row;
          });
          if (!rows.length) return [];
          return c.from('sketch_recordings').upsert(rows, { onConflict: 'local_id' }).select('id, local_id')
            .then(function (r) { if (r.error) throw r.error; return r.data; });
        })
        .then(function (recs) {
          recs.forEach(function (r) { recMap[r.local_id] = r.id; });
          var rows = plan.snapshots.map(function (s) {
            var row = Object.assign({}, s, { recording_id: recMap[s.recording_local_id], detail_id: detailId });
            delete row.recording_local_id;
            delete row.detail_local_id;
            return row;
          }).filter(function (row) { return row.recording_id; });
          if (!rows.length) return;
          return c.from('sketch_snapshots').upsert(rows, { onConflict: 'local_id' }).then(function (r) { if (r.error) throw r.error; });
        })
        .then(function () {
          // Every part has landed: the copy is complete.
          return c.from('sketch_details').update({ metadata: doneMeta }).eq('id', detailId)
            .then(function (r) { if (r.error) throw r.error; });
        })
        .then(function () { note('Uploaded.'); return { detailId: detailId, recordings: Object.keys(recMap).length }; });
    },

    // The cloud row of one detail, read before an upload to compare its updated_at with this device's copy (DEC-006).
    // Resolves to null when the detail is not in the cloud. No items: the drawing is read by itemsOf, and only when a copy is loaded or kept.
    cloudRowOf: function (localId) {
      return this.init().from('sketch_details')
        .select('id, local_id, name, scale, tags, metadata, version, updated_at, parent_id, fork_step')
        .eq('local_id', localId).maybeSingle()
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },

    // Saves one saved version of a detail, the same way the viewer saves one: the ZIP in the bucket, a sketch_versions
    // row, and the detail's version number moved on. rowId: the sketch_details id. zip: a Blob. Resolves to the version.
    saveVersion: function (rowId, localId, version, zip) {
      var c = this.init();
      var path = localId + '/versions/v' + version + '.zip';
      return c.storage.from(SK.CLOUD.bucket).upload(path, zip, { contentType: 'application/zip', upsert: true })
        .then(function (u) {
          if (u.error) throw u.error;
          return c.from('sketch_versions').upsert({ detail_id: rowId, version: version, file_path: path, label: 'v' + version }, { onConflict: 'detail_id,version' });
        })
        .then(function (r) { if (r.error) throw r.error; return c.from('sketch_details').update({ version: version }).eq('id', rowId); })
        .then(function (r) { if (r.error) throw r.error; return version; });
    },

    // Read side, for review.
    // The library list: details that are not in the cloud recycle bin. Without `full`, rows carry no items (the drawing
    // is large); the list shows metadata.preview instead, and itemsOf() reads the drawing when a detail is opened.
    details: function (full) {
      var cols = 'id, local_id, name, scale, tags, metadata, created_at, updated_at, parent_id, fork_step' + (full ? ', items' : '');
      return this.init().from('sketch_details').select(cols)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false })
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },

    // The local id of a cloud row, by its row id (the branch a copy was made from, as this device names it). Null when none.
    localIdOf: function (rowId) {
      return this.init().from('sketch_details').select('local_id').eq('id', rowId).maybeSingle()
        .then(function (r) { if (r.error) throw r.error; return r.data ? r.data.local_id : null; });
    },

    // The items (the drawing) of one cloud detail, by its row id.
    itemsOf: function (rowId) {
      return this.init().from('sketch_details').select('items').eq('id', rowId).single()
        .then(function (r) { if (r.error) throw r.error; return r.data.items || []; });
    },

    // Stores the small picture of a detail in its metadata (metadata.preview), merged with what is already there.
    setPreview: function (rowId, url) {
      var c = this.init();
      return c.from('sketch_details').select('metadata').eq('id', rowId).single().then(function (r) {
        if (r.error) throw r.error;
        var meta = Object.assign({}, r.data.metadata || {}, { preview: url });
        return c.from('sketch_details').update({ metadata: meta }).eq('id', rowId).then(function (u) { if (u.error) throw u.error; });
      });
    },

    // The cloud recycle bin: details moved to the bin, most recently deleted first.
    trashed: function () {
      return this.init().from('sketch_details').select('id, local_id, name, scale, tags, items, created_at, updated_at, deleted_at, parent_id')
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false })
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },

    // Writes the tags and items of one detail (the Edit tags page). The row is the cloud copy, keyed by its row id.
    setTagsItems: function (rowId, tags, items) {
      return this.init().from('sketch_details').update({ tags: tags, items: items, updated_at: new Date().toISOString() }).eq('id', rowId)
        .then(function (r) { if (r.error) throw r.error; });
    },

    // Sets the 0 to 5 star rating, kept in the row's metadata so no column is needed. The row's edit time moves on with
    // the rating (at: ms, now when omitted), so the next upload from another device sees the rating as a change and does
    // not write its older rating back over it (DEC-006).
    setRating: function (rowId, rating, at) {
      var c = this.init(), when = new Date(at || Date.now()).toISOString();
      return c.from('sketch_details').select('metadata').eq('id', rowId).single().then(function (r) {
        if (r.error) throw r.error;
        var meta = Object.assign({}, r.data.metadata || {}, { rating: rating });
        return c.from('sketch_details').update({ metadata: meta, updated_at: when }).eq('id', rowId).then(function (u) { if (u.error) throw u.error; });
      });
    },

    // Moves a detail to the cloud recycle bin. Its files stay until it is deleted for good.
    softDelete: function (id) {
      return this.init().from('sketch_details').update({ deleted_at: new Date().toISOString() }).eq('id', id)
        .then(function (r) { if (r.error) throw r.error; });
    },

    // Takes a detail out of the cloud recycle bin.
    restore: function (id) {
      return this.init().from('sketch_details').update({ deleted_at: null }).eq('id', id)
        .then(function (r) { if (r.error) throw r.error; });
    },

    // Deletes one detail from the cloud for good: its media in the bucket, then its row, which takes its recordings and
    // snapshots with it (ON DELETE CASCADE). Media goes first, so a failure leaves the row in the bin and the delete can be retried.
    // row: a sketch_details row (needs id and local_id). The copy on this device is not touched.
    purge: function (row) {
      var c = this.init();
      var bucket = c.storage.from(SK.CLOUD.bucket);
      // Lists every file under a folder. Folders come back without an id; files come back with one.
      function filesUnder(path) {
        return bucket.list(path, { limit: 1000 }).then(function (r) {
          if (r.error) throw r.error;
          return Promise.all(r.data.map(function (e) {
            var p = path + '/' + e.name;
            return e.id ? [p] : filesUnder(p);
          }));
        }).then(function (parts) { return [].concat.apply([], parts); });
      }
      return filesUnder(row.local_id)
        .then(function (paths) {
          if (!paths.length) return null;
          return bucket.remove(paths).then(function (r) { if (r.error) throw r.error; });
        })
        .then(function () {
          return c.from('sketch_details').delete().eq('id', row.id)
            .then(function (r) { if (r.error) throw r.error; });
        });
    },

    recordingsOf: function (detailId) {
      return this.init().from('sketch_recordings')
        .select('id, local_id, recorded_at, duration_ms, audio_path, speech, voice')
        .eq('detail_id', detailId).order('recorded_at', { ascending: true })
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },

    snapshotsOf: function (detailId) {
      return this.init().from('sketch_snapshots')
        .select('id, recording_id, scene_index, start_ms, end_ms, said, image_path, metadata')
        .eq('detail_id', detailId).order('scene_index', { ascending: true })
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },

    // Rename a detail in the cloud. Only the owner's signed-in session can write.
    rename: function (id, name) {
      return this.init().from('sketch_details').update({ name: name, updated_at: new Date().toISOString() }).eq('id', id)
        .then(function (r) { if (r.error) throw r.error; });
    },

    signedUrl: function (path) {
      return this.init().storage.from(SK.CLOUD.bucket).createSignedUrl(path, 3600)
        .then(function (r) { if (r.error) throw r.error; return r.data.signedUrl; });
    }
  };

  root.SK = SK;
  if (typeof module !== 'undefined' && module.exports) module.exports = SK;
})(typeof window !== 'undefined' ? window : globalThis);
