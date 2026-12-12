/* ReCut app engine - project.js
 * Global `Project`: song files. Contract: app/CONTRACT.md, "Project (A1)".
 *
 *   var json = Project.serialize(doc);  var doc = Project.parse(json);
 *   Project.save(doc, {shell, name}).then(function (r) { r.name, r.path });   // Electron dialog or a web download
 *   Project.open({shell}).then(function (doc) { if (doc) host.loadDocument(doc); });
 *   Project.autosave(doc);  var doc = Project.restore();                       // null when there is nothing saved
 *
 * File format (version 1): {app: 'recut', format: 1, savedAt: ISO time, song: <SongDoc v1>} (app: 'havantechno', the
 * app's earlier name, is read too).
 * parse() also accepts a bare SongDoc (v: 1). `shell` defaults to window.RecutShell (Electron only);
 * the shell hooks are called only when present: saveFile, openFile, appDataPath, writeAppData, readAppData.
 * Audio files (sampler) are referenced in doc.audio, never embedded: Project.open({shell, host}) loads the song into the
 * Host and waits while it reloads them (RecutShell.readFile for paths, fetch for URLs); unreadable ones are missing.
 * Sampler programs (doc.programs) reload with their region samples; Project.missing(host) lists what is still missing.
 * Project.importTrack({file, stems, shell, host, onProgress}) makes a project from an audio file (Dubplate Crew).
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var APP = 'recut', FORMAT = 1, EXT = '.recut.json', AUTOSAVE_KEY = 'recut.autosave', AUTOSAVE_FILE = 'autosave' + EXT;
  // The app was called Havantechno until 27 November 2026: files it wrote ({app: 'havantechno'}, *.havantechno.json, a
  // bundle's project.havantechno.json, the autosave under 'havantechno.autosave') are still read; everything is written
  // under the new name.
  var OLD_APP = 'havantechno', OLD_EXT = '.havantechno.json', OLD_AUTOSAVE_KEY = 'havantechno.autosave';

  function SD() { if (!root.SongDoc) throw new Error('Project: SongDoc is not loaded'); return root.SongDoc; }
  function shellOf(o) { return (o && o.shell) || root.RecutShell || null; }
  function fn(obj, name) { return obj && typeof obj[name] === 'function'; }
  function warn(msg) { try { if (typeof console !== 'undefined' && console.warn) console.warn('[Project] ' + msg); } catch (e) {} }
  function storage() { try { return root.localStorage || null; } catch (e) { return null; } }
  function asPromise(v) { return (v && typeof v.then === 'function') ? v : Promise.resolve(v); }

  // 'Guidance edit / v2' -> 'Guidance edit - v2' (safe on every file system)
  function fileName(name) {
    var base = String(name || 'song').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' - ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'song';
    base = base.replace(/\.havantechno\.json$/i, '') || 'song';
    return /\.recut\.json$/i.test(base) ? base : base + EXT;
  }

  function serialize(doc) {
    var song = JSON.parse(SD().save(doc));
    return JSON.stringify({ app: APP, format: FORMAT, savedAt: new Date().toISOString(), song: song });
  }
  function parse(json) {
    var o = typeof json === 'string' ? JSON.parse(json) : json;
    if (!o || typeof o !== 'object') throw new Error('Project: not a ReCut project');
    if (o.app === APP || o.app === OLD_APP) {
      if (o.format !== FORMAT) throw new Error('Project: unsupported file format ' + o.format);
      if (!o.song) throw new Error('Project: the file has no song');
      return SD().load(o.song);
    }
    if (o.v === 1 && o.tracks) return SD().load(o);
    throw new Error('Project: not a ReCut project');
  }
  // when the file was saved, or null
  function savedAt(json) {
    try { var o = typeof json === 'string' ? JSON.parse(json) : json; return (o && o.app === APP && o.savedAt) || null; } catch (e) { return null; }
  }

  // ------------------------------------------------------------ save
  function webDownload(name, text) {
    var d = root.document;
    if (!d || !d.createElement || typeof root.Blob !== 'function' || !root.URL || !root.URL.createObjectURL) throw new Error('Project: no way to save here');
    var url = root.URL.createObjectURL(new root.Blob([text], { type: 'application/json' }));
    var a = d.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    (d.body || d.documentElement).appendChild(a);
    a.click();
    setTimeout(function () { try { a.parentNode.removeChild(a); root.URL.revokeObjectURL(url); } catch (e) {} }, 1000);
  }
  function save(doc, o) {
    o = o || {};
    return new Promise(function (resolve, reject) {
      try {
        var text = serialize(doc), name = fileName(o.name || (doc && doc.name)), sh = shellOf(o);
        if (fn(sh, 'saveFile')) {
          asPromise(sh.saveFile({ name: name, text: text, filters: [{ name: 'ReCut project', extensions: ['json'] }] })).then(function (r) {
            if (r == null || r === false || (r && r.canceled)) { resolve(null); return; }      // the user cancelled the dialog
            var path = typeof r === 'string' ? r : (r.path || r.filePath || null);
            resolve({ name: path ? String(path).split(/[\\/]/).pop() : name, path: path });
          }, reject);
          return;
        }
        webDownload(name, text);
        resolve({ name: name });
      } catch (e) { reject(e); }
    });
  }

  // ------------------------------------------------------------ open
  function readFile(file) {
    if (file && typeof file.text === 'function') return file.text();
    return new Promise(function (resolve, reject) {
      var r = new root.FileReader();
      r.onload = function () { resolve(String(r.result)); };
      r.onerror = function () { reject(r.error || new Error('Project: could not read the file')); };
      r.readAsText(file);
    });
  }
  // a hidden <input type=file>: resolves the file's text (asText) or the File itself, null on cancel
  function webPick(accept, asFile) {
    return new Promise(function (resolve, reject) {
      var d = root.document;
      if (!d || !d.createElement) { reject(new Error('Project: no way to open a file here')); return; }
      var input = d.createElement('input'), done = false;
      input.type = 'file'; input.accept = accept || '.json,application/json'; input.style.display = 'none';
      function finish(v, err) {
        if (done) return; done = true;
        try { if (input.parentNode) input.parentNode.removeChild(input); } catch (e) {}
        if (err) reject(err); else resolve(v);
      }
      input.addEventListener('change', function () {
        var f = input.files && input.files[0];
        if (!f) { finish(null); return; }
        if (asFile) { finish(f); return; }
        readFile(f).then(function (text) { finish(text); }, function (e) { finish(null, e); });
      });
      input.addEventListener('cancel', function () { finish(null); });
      (d.body || d.documentElement).appendChild(input);
      input.click();
    });
  }
  function dirName(p) { p = String(p || ''); var i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\')); return i > 0 ? p.slice(0, i) : null; }
  // o.host: also load the song into that Host and wait for its audio files (sampler): sources the shell can read
  // (Electron, paths relative to the project's folder too) or URLs are reloaded, the rest are listed as missing
  // (host.audio() entries with missing: true; their tracks play silent). Resolves the document either way.
  function open(o) {
    o = o || {};
    var sh = shellOf(o), p, filePath = null;
    if (fn(sh, 'openFile')) {
      p = asPromise(sh.openFile({ filters: [{ name: 'ReCut project', extensions: ['json'] }] })).then(function (r) {
        if (r == null || r === false || (r && r.canceled)) return null;
        if (typeof r === 'string') return r;
        if (typeof r.text === 'string') { filePath = r.path || null; return r.text; }
        throw new Error('Project: the shell returned no file contents');
      });
    } else {
      try { p = webPick(); } catch (e) { return Promise.reject(e); }
    }
    return p.then(function (text) {
      if (text == null) return null;
      var doc = parse(text);
      var host = o.host;
      if (!host || typeof host.loadDocument !== 'function') return doc;
      if (filePath) lastBase = dirName(filePath);
      host.loadDocument(doc, { shell: sh, base: dirName(filePath) });
      var ready = typeof host.audioReady === 'function' ? host.audioReady() : Promise.resolve(null);
      return ready.then(function () { return host.document(); }, function () { return host.document(); });
    });
  }

  // pick one audio file (a sampler's sample, or re-adding a missing one): the web gives a File, Electron the shell's
  // {name, path, bytes} (a path that reloads with the project). host.loadAudio and host.addSampler take either.
  var AUDIO_EXT = ['wav', 'wave', 'mp3', 'ogg', 'oga', 'opus', 'flac', 'm4a', 'aac', 'aif', 'aiff', 'webm'];
  function pickAudio(o) {
    o = o || {};
    var sh = shellOf(o);
    if (fn(sh, 'openFile')) {
      return asPromise(sh.openFile({ binary: true, title: o.title, filters: [{ name: 'Audio', extensions: AUDIO_EXT }] })).then(function (r) {
        return (r == null || r === false || (r && r.canceled)) ? null : r;
      });
    }
    try { return webPick('audio/*,' + AUDIO_EXT.map(function (e) { return '.' + e; }).join(','), true); } catch (e) { return Promise.reject(e); }
  }

  // pick several files or a whole folder (A4: "Sampler track from folder...", "Import SFZ..."). o: {shell, directory,
  // multiple, accept}. The web resolves [File] (folder picks carry webkitRelativePath); Electron resolves the shell's
  // [{name, path, bytes, relativePath}] through RecutShell.openFiles({directory, multiple, filters, binary}) when
  // A6 provides it, else openFile({multiple, directory, ...}) if that returns an array, else one file. null on cancel.
  function pickFiles(o) {
    o = o || {};
    var sh = shellOf(o), acc = o.accept || null;
    var exts = acc ? acc.split(',').map(function (x) { return x.trim().replace(/^\./, ''); }).filter(function (x) { return x && x.indexOf('/') < 0; }) : null;
    var filters = exts && exts.length ? [{ name: 'Files', extensions: exts }] : undefined;
    function norm(r) {
      if (r == null || r === false || (r && r.canceled)) return null;
      if (Object.prototype.toString.call(r) === '[object Array]') return r.length ? r : null;
      if (r.files && r.files.length) return r.files;
      return [r];
    }
    if (fn(sh, 'openFiles')) return asPromise(sh.openFiles({ directory: !!o.directory, multiple: o.multiple !== false, filters: filters, binary: true })).then(norm);
    if (fn(sh, 'openFile')) return asPromise(sh.openFile({ directory: !!o.directory, multiple: o.multiple !== false, filters: filters, binary: true })).then(norm);
    return new Promise(function (resolve, reject) {
      var d = root.document;
      if (!d || !d.createElement) { reject(new Error('Project: no way to pick files here')); return; }
      var input = d.createElement('input'), done = false;
      input.type = 'file'; input.style.display = 'none';
      if (o.multiple !== false) input.multiple = true;
      if (o.directory) { input.webkitdirectory = true; try { input.setAttribute && input.setAttribute('webkitdirectory', ''); } catch (e) {} }
      if (acc) input.accept = acc;
      function finish(v) { if (done) return; done = true; try { if (input.parentNode) input.parentNode.removeChild(input); } catch (e) {} resolve(v); }
      input.addEventListener('change', function () {
        var fl = input.files, out = [];
        for (var i = 0; fl && i < fl.length; i++) out.push(fl[i]);
        finish(out.length ? out : null);
      });
      input.addEventListener('cancel', function () { finish(null); });
      (d.body || d.documentElement).appendChild(input);
      input.click();
    });
  }
  // pick an .sfz (or a folder holding one) and import it into the host with its samples and #include files
  function importProgram(o) {
    o = o || {};
    var host = o.host;
    if (!host || typeof host.importProgram !== 'function') return Promise.reject(new Error('Project.importProgram: a host is required'));
    var sh = shellOf(o);
    var pick = o.files ? Promise.resolve(o.files) : (fn(sh, 'openFile') && !o.directory
      ? asPromise(sh.openFile({ filters: [{ name: 'SFZ', extensions: ['sfz'] }] })).then(function (r) { return (r == null || r === false || r.canceled) ? null : [r]; })
      : pickFiles({ shell: sh, directory: o.directory !== false, multiple: true }));
    return pick.then(function (list) {
      if (!list || !list.length) return null;
      // the root .sfz: the least deep one (included files usually sit in subfolders), then by name
      var sfz = null, best = null;
      for (var i = 0; i < list.length; i++) {
        var rp = String(list[i].webkitRelativePath || list[i].relativePath || list[i].path || list[i].name);
        if (!/\.sfz$/i.test(rp)) continue;
        var depth = rp.split(/[\\/]/).length;
        if (!sfz || depth < best.d || (depth === best.d && rp < best.p)) { sfz = list[i]; best = { d: depth, p: rp }; }
      }
      if (!sfz) throw new Error('Project.importProgram: no .sfz file in the selection');
      var io = { shell: sh, id: o.id, base: o.base };
      if (list.length > 1) io.files = list;
      return host.importProgram(sfz, io);
    });
  }

  // what a loaded project could not find (batch 1): audio entries without a buffer, with who uses them, and the programs
  // with silent regions. Programs reload with the project through their region samples, which are doc.audio entries.
  function missing(host) {
    var out = { audio: [], programs: [] };
    if (!host) return out;
    try {
      (host.audio ? host.audio() : []).forEach(function (a) { if (a.missing) out.audio.push({ id: a.id, name: a.name, src: a.src, hash: a.hash || null, usedBy: a.usedBy }); });
      (host.programs ? host.programs() : []).forEach(function (p) { if (p.missing) out.programs.push({ id: p.id, name: p.name, missing: p.missing, regions: p.regions }); });
    } catch (e) {}
    return out;
  }

  // ------------------------------------------------------------ import a track (Dubplate Crew, D1)
  // o: {file, stems, shell, host, onProgress, signal, name, model, matchLevel, maxSeconds (the classifier's excerpt,
  // default 30)}. signal (an AbortSignal) is checked between stages and right before the save; when aborted the call
  // rejects with an error named 'AbortError', saves nothing, calls RecutShell.cancelSeparate() during a
  // separation, and the host gets back the document it had (as on any other failure). file: as host.loadAudio takes (a File, the
  // shell's {name, path, bytes}, bytes, a URL). stems: [{name, source}] or [File] (names read from the file names:
  // drums, bass, other, vocals). Without stems, Electron's RecutShell.separate(path) splits the file when the
  // shell has it; else the analysis reads the mix in bands. Then: a new document, the file as its reference (offset =
  // the first downbeat), host.analyze, a level match over at most 32 bars (o.matchLevel !== false and the context can
  // render), and Project.save at once. Resolves {doc, saved: {name, path?} | null (cancelled), analysis, level}.
  var STEM_RE = /(drums|bass|other|vocals)/i;
  function stemName(src, i) {
    var n = String((src && (src.name || src.path)) || '').split(/[\\/]/).pop().toLowerCase(), m = n.match(STEM_RE);
    return m ? m[1].toLowerCase() : (n.replace(/\.[a-z0-9]{1,5}$/, '').replace(/[^a-z0-9_-]+/g, '_') || 'stem' + (i + 1));
  }
  // ---- separation from a browser: the server that served the page (tools/serve.js on this computer) runs the same
  // separator the desktop shell runs. localSeparator() resolves true when it answers; the answer is asked once per page.
  var sepProbe = null, sepWhy = '';
  function localSeparator() {
    if (sepProbe) return sepProbe;
    if (typeof root.fetch !== 'function' || !root.location || !/^https?:$/.test(root.location.protocol || '')) return (sepProbe = Promise.resolve(false));
    var p;
    try { p = root.fetch('/api/separate', { cache: 'no-store' }); } catch (e) { p = Promise.reject(e); }
    sepProbe = Promise.resolve(p).then(function (r) { return r && r.ok ? r.json() : null; }).then(function (j) {
      sepWhy = j && typeof j.why === 'string' ? j.why : '';
      if (!(j && j.available === true)) sepProbe = null;          // not set up yet: ask again next time
      return !!(j && j.available === true);
    }, function () { sepProbe = null; return false; });
    return sepProbe;
  }
  // why the local separator is or is not usable, as its server said at the last probe ('' when there is no such server)
  function localSeparatorNote() { return sepWhy; }
  // ---- keeping a picked file where a reload can find it: a browser cannot read a picked file again after a reload, so
  // when the page's own server offers it (tools/serve.js: GET /api/separate says store: true), the file is sent to
  // POST /api/store and the document keeps the copy's URL. Resolves the URL, or null (no such server, or it failed).
  var storeProbe = null;
  function localStore() {
    if (storeProbe) return storeProbe;
    if (typeof root.fetch !== 'function' || !root.location || !/^https?:$/.test(root.location.protocol || '')) return (storeProbe = Promise.resolve(false));
    var p;
    try { p = root.fetch('/api/separate', { cache: 'no-store' }); } catch (e) { p = Promise.reject(e); }
    storeProbe = Promise.resolve(p).then(function (r) { return r && r.ok ? r.json() : null; }).then(function (j) { return !!(j && j.store === true); }, function () { return false; });
    return storeProbe;
  }
  function keepCopy(src, fname, sh) {
    // only a browser's picked file (a Blob with no path) when there is no shell to read it again
    if (!src || typeof src !== 'object' || typeof src.arrayBuffer !== 'function' || src.path || fn(sh, 'readFile')) return Promise.resolve(null);
    var name = String(src.name || fname || 'audio.wav').split(/[\\/]/).pop();
    return localStore().then(function (yes) {
      if (!yes) return null;
      return root.fetch('/api/store?name=' + encodeURIComponent(name), { method: 'POST', body: src, headers: { 'Content-Type': 'application/octet-stream' } }).then(function (r) {
        return r.json().then(function (j) { return r.ok && j && typeof j.url === 'string' ? j.url : null; });
      });
    }).then(null, function (e) { warn('importTrack: could not keep a copy of ' + name + ' on the local server (' + ((e && e.message) || e) + '); it will be missing after a reload'); return null; });
  }
  function bytesOf(file) {
    if (file && typeof file.arrayBuffer === 'function') return asPromise(file.arrayBuffer());
    if (file && file.bytes && typeof file.bytes !== 'function') return Promise.resolve(file.bytes);
    if (file && (file instanceof ArrayBuffer || ArrayBuffer.isView(file))) return Promise.resolve(file);
    return Promise.reject(new Error('the file\'s bytes cannot be read here'));
  }
  // upload -> {id, input}; then follow(id, ...) polls until the stems are there: [{name, source: <url>}] plus .model, .log, .residual
  function sepUpload(bytes, fname, model) {
    return Promise.resolve(bytes).then(function (ab) {
      return root.fetch('/api/separate?name=' + encodeURIComponent(fname) + (model ? '&model=' + encodeURIComponent(model) : ''), { method: 'POST', body: ab, headers: { 'Content-Type': 'application/octet-stream' } });
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok || !j || !j.id) throw new Error((j && j.error) || ('the separation service answered ' + r.status)); return j; }); });
  }
  function sepFollow(id, onTick, sig) {
    return new Promise(function (resolve, reject) {
      var stopped = false;
      function cancel() { if (stopped) return; stopped = true; try { root.fetch('/api/separate/' + id, { method: 'DELETE' }); } catch (e) {} var e2 = new Error('Project.importTrack: cancelled'); e2.name = 'AbortError'; reject(e2); }
      if (sig && typeof sig.addEventListener === 'function') sig.addEventListener('abort', cancel);
      (function tick() {
        if (stopped) return;
        if (sig && sig.aborted) return cancel();
        root.fetch('/api/separate/' + id, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
          if (stopped) return;
          if (j.state === 'running') { try { onTick(j.progress || {}); } catch (e) {} return void setTimeout(tick, 700); }
          stopped = true;
          if (j.state !== 'done') return reject(new Error(j.error || ('separation ' + j.state)));
          resolve(j);
        }, function (e) { if (!stopped) { stopped = true; reject(e); } });
      })();
    });
  }
  function importTrack(o) {
    o = o || {};
    var host = o.host, sh = shellOf(o), file = o.file;
    if (!host || typeof host.analyze !== 'function' || typeof host.loadAudio !== 'function') return Promise.reject(new Error('Project.importTrack: a host is required'));
    if (!file) return Promise.reject(new Error('Project.importTrack: no file'));
    var progWarned = false, sig = o.signal || null;
    function prog(stage, done, total, note) {
      if (typeof o.onProgress !== 'function') return;
      try { o.onProgress({ stage: stage, done: done, total: total, note: note }); }
      catch (e) { if (!progWarned) { progWarned = true; warn('importTrack: onProgress threw (' + (e && e.message) + '); further throws are not logged'); } }
    }
    function aborted() { return !!(sig && sig.aborted); }
    function abortError() { var e = new Error('Project.importTrack: cancelled'); e.name = 'AbortError'; return e; }
    function gate(v) { if (aborted()) throw abortError(); return v; }
    if (aborted()) return Promise.reject(abortError());
    var fname = String(file.name || (typeof file === 'string' ? file : '') || file.path || 'import').split(/[\\/]/).pop();
    var name = o.name || fname.replace(/\.[A-Za-z0-9]{1,5}$/, '') || 'import';
    var doc = { v: 1, name: name, bpm: 120, swing: 0, key: null, progression: [], sends: {}, tracks: [], sections: [{ name: 'import', bars: 1, play: {} }] };
    // stems on the timeline should sum to the file as it is: the master chain starts bypassed (each unit can be switched
    // back on in its window); an import that builds instrument tracks only keeps the default master, as before
    if (o.place !== 'recreations') doc.master = { eq: { bypass: true }, hp: { bypass: true }, lp: { bypass: true }, glue: { bypass: true }, sat: { bypass: true }, limiter: { bypass: true } };
    var refId = null, separator = null, unverified = [], analysis = null, level = null, residualSrc = null;
    // the document the host had: put back when the import is cancelled or fails, so nothing of a half import remains
    var before = null;
    try { before = SD().save(host.document()); } catch (e) { before = null; }
    function restoreHost() { if (before == null) return; try { host.loadDocument(before); } catch (e) { warn('importTrack: could not restore the previous document: ' + (e && e.message)); } }
    try { host.loadDocument(doc); } catch (e) { return Promise.reject(e); }
    prog('decode', 0, 1, fname);
    // In a browser with no stems given and no shell: when the page's own server offers separation (tools/serve.js), the
    // decoded file is sent there as a float WAV (so the separator needs no decoder of its own for mp3, m4a and the
    // like), and the reference then points at that stored copy: the server can serve it and the stems again when the
    // project is reopened. o.separate === false skips it.
    var webJob = null;
    var useWeb = !(o.stems && o.stems.length) && !fn(sh, 'separate') && o.separate !== false;
    return host.loadAudio(file, { analyze: false }).then(function (id) {
      gate();
      refId = id;
      prog('decode', 1, 1, fname);
      if (!useWeb) return null;
      return localSeparator().then(function (yes) {
        if (!yes) return null;
        var b = host.buffer(refId), wav = null;
        try { wav = typeof host.wav === 'function' && b ? host.wav(b, { bitDepth: 32 }) : null; } catch (e) { wav = null; }
        prog('separate', 0, 1, 'sending ' + fname + ' to the separator');
        return (wav ? Promise.resolve(wav) : bytesOf(file)).then(function (bytes) {
          return sepUpload(bytes, wav ? fname.replace(/\.[A-Za-z0-9]{1,5}$/, '') + '.wav' : fname, o.model);
        }).then(function (j) {
          webJob = j;
          var d = host.document();                     // the reference now has a place it can be loaded from again
          if (j.input && d && d.audio && d.audio[refId]) d.audio[refId].src = j.input;
        }, function (e) { unverified.push('separation could not start (' + ((e && e.message) || e) + '): the analysis read the mix'); });
      });
    }).then(function () {
      gate();
      if (webJob) return null;
      // no separation through the server: keep a copy of the picked file there, so the reference loads after a reload
      return keepCopy(file, fname, sh).then(function (url) {
        var d = host.document();
        if (url && d && d.audio && d.audio[refId]) d.audio[refId].src = url;
      });
    }).then(function () {
      gate();
      if (webJob) {
        prog('separate', 0, 1, 'separating ' + fname);
        return sepFollow(webJob.id, function (p) { prog('separate', p.done == null ? 0 : p.done, p.total == null ? 1 : p.total, p.note || p.message || ''); }, sig).then(function (j) {
          gate();
          var list = j.stems || [];
          separator = { model: j.model || o.model || null, stems: list.map(function (s) { return s.name; }), log: String(j.log || '').slice(-4000), residual: j.residual || null, service: 'local server' };
          if (j.residual && j.residual.url) residualSrc = j.residual.url;
          prog('separate', 1, 1, list.length + ' stems');
          return list.map(function (s) { return { name: String(s.name).toLowerCase(), source: s.url }; });
        }, function (e) {
          if (e && e.name === 'AbortError') throw e;
          gate();
          separator = { error: String((e && e.message) || e) };
          unverified.push('separation failed (' + separator.error + '): the analysis read the mix');
          return null;
        });
      }
      if (o.stems && o.stems.length) {
        // stems picked in a browser are kept on the local server too (when it offers that), and load from there
        return Promise.all(o.stems.map(function (s, i) {
          var st = (s && s.source != null) ? { name: String(s.name || stemName(s.source, i)).toLowerCase(), source: s.source } : { name: stemName(s, i), source: s };
          return keepCopy(st.source, null, sh).then(function (url) { if (url) st.source = url; return st; });
        }));
      }
      var path = file && typeof file === 'object' ? (file.path || (sh && typeof sh.pathForFile === 'function' ? (function () { try { return sh.pathForFile(file); } catch (e) { return null; } })() : null)) : null;
      if (!fn(sh, 'separate') || !path) {
        if (fn(sh, 'separate') && !path) unverified.push('separation needs the file\'s path: the analysis read the mix');
        return null;
      }
      prog('separate', 0, 1, 'separating ' + fname);
      var off = null, onAbort = null;
      if (sig && typeof sig.addEventListener === 'function' && fn(sh, 'cancelSeparate')) { onAbort = function () { try { sh.cancelSeparate(); } catch (e) {} }; sig.addEventListener('abort', onAbort); }
      var unhook = function () { if (onAbort) { try { sig.removeEventListener('abort', onAbort); } catch (e) {} onAbort = null; } };
      if (fn(sh, 'onSeparateProgress')) { try { off = sh.onSeparateProgress(function (p) { p = p || {}; prog('separate', p.done == null ? 0 : p.done, p.total == null ? 1 : p.total, p.note || p.message || ''); }); } catch (e) { off = null; } }
      return asPromise(sh.separate(path, { model: o.model })).then(function (r) {
        if (typeof off === 'function') { try { off(); } catch (e) {} }
        unhook(); gate();
        var list = (r && r.stems) || [];
        separator = { model: (r && r.model) || o.model || null, stems: list.map(function (s) { return s.name; }), log: String((r && r.log) || '').slice(-4000) };
        var rs = r && r.residual;
        if (rs && rs.path) separator.residual = { rmsDbfs: rs.rmsDbfs == null ? null : rs.rmsDbfs, relativeDb: rs.relativeDb == null ? null : rs.relativeDb, peak: rs.peak == null ? null : rs.peak };
        prog('separate', 1, 1, list.length + ' stems');
        var readRes = (rs && rs.path && fn(sh, 'readFile')) ? asPromise(sh.readFile(rs.path, {})).then(function (bytes) { if (bytes) residualSrc = { name: String(rs.path).split(/[\\/]/).pop(), path: rs.path, bytes: bytes }; }, function () {}) : Promise.resolve();
        return readRes.then(function () { return Promise.all(list.map(function (s, i) {
          if (!fn(sh, 'readFile')) return null;
          return asPromise(sh.readFile(s.path, {})).then(function (bytes) {
            return bytes ? { name: String(s.name || stemName(s, i)).toLowerCase(), source: { name: String(s.path).split(/[\\/]/).pop(), path: s.path, bytes: bytes } } : null;
          }, function () { return null; });
        })); }).then(function (st) { return st.filter(Boolean); });
      }, function (e) {
        if (typeof off === 'function') { try { off(); } catch (x) {} }
        unhook(); gate();
        separator = { error: String((e && e.message) || e) };
        unverified.push('separation failed (' + separator.error + '): the analysis read the mix');
        return null;
      });
    }).then(function (stems) {
      gate();
      var list = stems && stems.length ? stems : [{ name: 'mix', id: refId }];
      var b = host.buffer(refId);
      // o.place: 'stems' (default: each stem, or the lone mix, as audio on the timeline; no instrument tracks), 'both'
      // (the stems and the instrument tracks the analysis suggests) or 'recreations' (instrument tracks only, as before)
      var place = o.place === 'both' || o.place === 'recreations' ? o.place : 'stems';
      return host.analyze(list, { onProgress: o.onProgress, separator: separator, unverified: unverified, maxSeconds: o.maxSeconds,
                                 stemTracks: place !== 'recreations', recreations: place !== 'stems',
                                 // the level match of the built tracks to their stems: only when asked (o.matchTracks true)
                                 matchTracks: o.matchTracks === true && place !== 'stems',
                                 // what the separator left out of the stems, as its own lane, so the lanes add up to the file
                                 extraAudio: residualSrc && stems && stems.length ? [{ name: 'residual', source: residualSrc }] : undefined,
                                 // the file itself, for the section reader (the mix with the stems; Studio Crew D1, 10 December)
                                 mix: stems && stems.length ? refId : undefined,
                                 source: { name: fname, duration: b ? b.duration : null, sampleRate: b ? b.sampleRate : null }, signal: sig });
    }).then(function (an) {
      gate();
      analysis = an;
      return host.setReference(refId, { gain: 1, offset: an.bpm.offset });
    }).then(function () {
      gate();
      if (o.matchLevel === false || typeof host.matchLevel !== 'function') return null;
      prog('build', 0, 1, 'level match');
      return host.matchLevel({ maxBars: 32 }).then(function (r) { level = r; prog('build', 1, 1, r ? 'level match ' + r.gainDb + ' dB' : 'level match not available'); }, function (e) { warn('importTrack: level match failed: ' + (e && e.message)); });
    }).then(function () {
      gate();                                             // the last check: nothing is written after a cancel
      prog('save', 0, 1, name);
      return save(host.document(), { shell: sh, name: name });
    }).then(function (saved) {
      prog('save', 1, 1, saved ? saved.name : 'not saved');
      return { doc: host.document(), saved: saved, analysis: analysis, level: level };
    }, function (e) {
      restoreHost();
      throw e;
    });
  }

  // ------------------------------------------------------------ audio export and project bundles (Pressing Crew, V1)
  var BUNDLE_FILE = 'project' + EXT, lastBase = null;
  function join(sh, dir, name) {
    if (fn(sh, 'joinPath')) { try { return sh.joinPath(dir, name); } catch (e) {} }
    var sep = String(dir).indexOf('\\') >= 0 && String(dir).indexOf('/') < 0 ? '\\' : '/';
    return String(dir).replace(/[\\/]+$/, '') + sep + name;
  }
  function isAbsPath(p) { return /^(\/|[A-Za-z]:[\\/]|\\\\)/.test(String(p || '')); }
  function download(name, bytes, type) {
    var d = root.document;
    if (!d || !d.createElement || typeof root.Blob !== 'function' || !root.URL || !root.URL.createObjectURL) throw new Error('Project: no way to save here');
    var url = root.URL.createObjectURL(new root.Blob([bytes], { type: type || 'audio/wav' }));
    var a = d.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    (d.body || d.documentElement).appendChild(a);
    a.click();
    setTimeout(function () { try { a.parentNode.removeChild(a); root.URL.revokeObjectURL(url); } catch (e) {} }, 4000);
  }
  function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  // o: {host, shell, ...host.exportAudio options}. Electron (pickDirectory + writeFile): the folder is chosen first,
  // then each file is written as soon as it is encoded and its bytes dropped. Web: one download per file, 400 ms apart.
  // Chromium asks once, at the second file, whether the page may download several files; if the user blocks it the
  // other files are not saved (each still resolves in the list, path-less). Resolves [{name, path?}], null on cancel.
  function exportAudio(o) {
    o = o || {};
    var host = o.host, sh = shellOf(o);
    if (!host || typeof host.exportAudio !== 'function') return Promise.reject(new Error('Project.exportAudio: a host with exportAudio is required'));
    var electron = fn(sh, 'pickDirectory') && fn(sh, 'writeFile');
    var dirP = electron ? asPromise(sh.pickDirectory({ title: 'Export audio to a folder' })) : Promise.resolve(null);
    return dirP.then(function (dir) {
      if (electron && !dir) return null;
      var written = [], opts = {}, k, user = o.onFile, n = 0;
      for (k in o) if (Object.prototype.hasOwnProperty.call(o, k) && k !== 'host' && k !== 'shell') opts[k] = o[k];
      opts.onFile = function (f) {
        var p;
        if (electron) {
          var path = join(sh, dir, f.name);
          p = asPromise(sh.writeFile(path, f.bytes)).then(function () { written.push({ name: f.name, path: path }); });
        } else {
          p = (n++ ? pause(400) : Promise.resolve()).then(function () { download(f.name, f.bytes); written.push({ name: f.name }); });
        }
        return p.then(function () { return typeof user === 'function' ? user(f) : null; }).then(function () { f.bytes = null; });
      };
      return host.exportAudio(opts).then(function () { return written; });
    });
  }
  // a content hash of a file's bytes, so a moved or renamed file can be found again: 'sha256:<hex>' through
  // crypto.subtle (secure contexts and Electron), else 'fnv1a32:<hex>' (not cryptographic). null without bytes.
  function hashBytes(bytes) {
    if (bytes == null) return Promise.resolve(null);
    var u = Object.prototype.toString.call(bytes) === '[object ArrayBuffer]' ? new Uint8Array(bytes) : (ArrayBuffer.isView(bytes) ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : null);
    if (!u) return Promise.resolve(null);
    var hex = function (b) { var o = '', a = new Uint8Array(b); for (var i = 0; i < a.length; i++) o += (a[i] < 16 ? '0' : '') + a[i].toString(16); return o; };
    var cr = root.crypto && root.crypto.subtle;
    if (cr && typeof cr.digest === 'function') return Promise.resolve(cr.digest('SHA-256', u)).then(function (d) { return 'sha256:' + hex(d); }, function () { return fnv(); });
    return Promise.resolve(fnv());
    function fnv() { var h = 2166136261 >>> 0; for (var i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619) >>> 0; } return 'fnv1a32:' + ('0000000' + h.toString(16)).slice(-8); }
  }
  function uniqueName(name, used) {
    var m = /^(.*?)(\.[A-Za-z0-9]{1,5})?$/.exec(String(name || 'audio').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_') || 'audio'), b = m[1] || 'audio', x = m[2] || '', n = b + x, i = 2;
    while (used[n.toLowerCase()]) n = b + '_' + (i++) + x;
    used[n.toLowerCase()] = true;
    return n;
  }
  // Electron: a project folder (chosen with pickDirectory) holding project.recut.json and audio/ with every file
  // of doc.audio copied in (copyFile from its path, absolute or relative to o.base / the folder the project was opened
  // from; a file with no readable path is written as a 32-bit float WAV of its decoded audio), the bundle's document
  // pointing at audio/<file> (paths relative to the project file) with a content hash per file (doc.audio[id].hash,
  // listed by Project.missing for a locate-missing flow), so the folder opens on another machine. audio/ needs RecutShell.makeDirectory; without
  // it the files go beside the document. The live document is not changed. Web: the document alone through save(); the
  // audio is relinked by file name when the files are added again (the existing flow). Resolves {path, dir, files,
  // missing, flat} (web: {path: null, name, missing}), null on cancel.
  function saveBundle(o) {
    o = o || {};
    var host = o.host, sh = shellOf(o);
    if (!host || typeof host.document !== 'function') return Promise.reject(new Error('Project.saveBundle: a host is required'));
    var doc = JSON.parse(JSON.stringify(host.document())), audio = doc.audio || {}, ids = Object.keys(audio);
    if (!(fn(sh, 'pickDirectory') && fn(sh, 'writeFile'))) {
      return save(doc, { shell: sh, name: o.name }).then(function (r) { return r ? { path: (r && r.path) || null, name: r.name, missing: ids, web: true } : null; });
    }
    var base = o.base || lastBase;
    return asPromise(sh.pickDirectory({ title: 'Choose the project folder' })).then(function (dir) {
      if (!dir) return null;
      var sub = join(sh, dir, 'audio'), flat = !fn(sh, 'makeDirectory');
      var mk = flat ? Promise.resolve(false) : asPromise(sh.makeDirectory(sub)).then(function () { return true; }, function () { return false; });
      return mk.then(function (made) {
        flat = !made;
        var used = {}, files = [], missing = [], chain = Promise.resolve();
        used[BUNDLE_FILE.toLowerCase()] = true;
        ids.forEach(function (id) {
          chain = chain.then(function () {
            var e = audio[id], src = String(e.src || ''), from = isAbsPath(src) ? src : (base && src && !/^[a-z][a-z0-9+.-]*:/i.test(src) ? join(sh, base, src) : null);
            var fname = uniqueName(e.name || String(src).split(/[\\/]/).pop() || id, used), dst = join(sh, flat ? dir : sub, fname), rel = flat ? fname : 'audio/' + fname;
            var buf = typeof host.buffer === 'function' ? host.buffer(id) : null;
            function asWav() {
              if (!buf || typeof host.wav !== 'function') { missing.push(id); return null; }
              var wname = /\.wav$/i.test(fname) ? fname : fname.replace(/\.[A-Za-z0-9]{1,5}$/, '') + '.wav';
              if (wname !== fname) { delete used[fname.toLowerCase()]; wname = uniqueName(wname, used); }
              var wdst = join(sh, flat ? dir : sub, wname), wb = host.wav(buf, { bitDepth: 32 });
              return asPromise(sh.writeFile(wdst, wb)).then(function () {
                e.src = flat ? wname : 'audio/' + wname; files.push({ id: id, path: wdst, how: 'decoded' });
                return hashBytes(wb).then(function (h) { if (h) e.hash = h; });
              }, function () { missing.push(id); });
            }
            if (from && fn(sh, 'copyFile')) {
              return asPromise(sh.copyFile(from, dst)).then(function () {
                e.src = rel; files.push({ id: id, path: dst, how: 'copied' });
                if (!fn(sh, 'readFile')) return null;
                return asPromise(sh.readFile(dst, {})).then(hashBytes, function () { return null; }).then(function (h) { if (h) e.hash = h; });
              }, asWav);
            }
            return asWav();
          });
        });
        return chain.then(function () {
          var path = join(sh, dir, BUNDLE_FILE);
          return asPromise(sh.writeFile(path, serialize(doc))).then(function () {
            lastBase = dir;
            return { path: path, dir: dir, files: files, missing: missing, flat: flat };
          });
        });
      });
    });
  }
  // Electron: a folder chosen with pickDirectory, its project.recut.json read with readText and loaded into
  // o.host with the folder as the base for audio/ paths; when the folder has no such file (or the shell cannot read
  // it) the open dialog is shown instead (open()). Web: open() (the document; missing audio relinks by name).
  // Resolves the document (after the host's audio reload when o.host is given), null on cancel.
  function openBundle(o) {
    o = o || {};
    var sh = shellOf(o);
    if (!(fn(sh, 'pickDirectory') && fn(sh, 'readText'))) return open(o);
    return asPromise(sh.pickDirectory({ title: 'Open a project folder' })).then(function (dir) {
      if (!dir) return null;
      return asPromise(sh.readText(join(sh, dir, BUNDLE_FILE), {})).then(null, function () { return null; }).then(function (text) {
        if (text != null) return text;
        return asPromise(sh.readText(join(sh, dir, 'project' + OLD_EXT), {})).then(null, function () { return null; });   // a folder saved under the old name
      }).then(function (text) {
        if (text == null) return open(o);
        var doc = parse(text), host = o.host;
        lastBase = dir;
        if (!host || typeof host.loadDocument !== 'function') return doc;
        host.loadDocument(doc, { shell: sh, base: dir });
        var ready = typeof host.audioReady === 'function' ? host.audioReady() : Promise.resolve(null);
        return ready.then(function () { return host.document(); }, function () { return host.document(); });
      });
    });
  }

  // ------------------------------------------------------------ autosave
  // Synchronous to localStorage (web and Electron alike, so restore() can be synchronous); in Electron also mirrored
  // to the app-data folder when the shell offers writeAppData(fileName, text).
  function autosave(doc, o) {
    var text;
    try { text = serialize(doc); } catch (e) { warn('autosave: ' + (e && e.message)); return false; }
    var ok = false, ls = storage();
    if (ls) { try { ls.setItem(AUTOSAVE_KEY, text); ok = true; } catch (e) { warn('autosave: localStorage refused (' + (e && e.name) + ')'); } }
    var sh = shellOf(o);
    if (fn(sh, 'writeAppData')) { try { var r = sh.writeAppData(AUTOSAVE_FILE, text); if (r && r.catch) r.catch(function () {}); ok = true; } catch (e) {} }
    return ok;
  }
  function restore() {
    var ls = storage(), text = null;
    if (ls) { try { text = ls.getItem(AUTOSAVE_KEY) || ls.getItem(OLD_AUTOSAVE_KEY); } catch (e) { text = null; } }
    if (!text) return null;
    try { return parse(text); } catch (e) { warn('restore: ' + (e && e.message)); return null; }
  }
  // Electron: read the app-data copy (resolves null when there is none or no shell); falls back to restore()
  function restoreAsync(o) {
    var sh = shellOf(o);
    if (!fn(sh, 'readAppData')) return Promise.resolve(restore());
    return asPromise(sh.readAppData(AUTOSAVE_FILE)).then(function (text) {
      if (!text) return restore();
      try { return parse(text); } catch (e) { return restore(); }
    }, function () { return restore(); });
  }
  function clearAutosave(o) {
    var ls = storage(); if (ls) { try { ls.removeItem(AUTOSAVE_KEY); ls.removeItem(OLD_AUTOSAVE_KEY); } catch (e) {} }
    var sh = shellOf(o); if (fn(sh, 'writeAppData')) { try { var r = sh.writeAppData(AUTOSAVE_FILE, ''); if (r && r.catch) r.catch(function () {}); } catch (e) {} }
  }
  // the folder the shell keeps app data in (Electron), or null
  function appDataPath(o) {
    var sh = shellOf(o);
    if (!fn(sh, 'appDataPath')) return Promise.resolve(null);
    try { return asPromise(sh.appDataPath()).then(function (p) { return p || null; }, function () { return null; }); } catch (e) { return Promise.resolve(null); }
  }

  root.Project = { localSeparator: localSeparator, localSeparatorNote: localSeparatorNote, localStore: localStore, exportAudio: exportAudio, hashBytes: hashBytes, saveBundle: saveBundle, openBundle: openBundle, BUNDLE_FILE: BUNDLE_FILE, serialize: serialize, parse: parse, savedAt: savedAt, save: save, open: open, pickAudio: pickAudio, pickFiles: pickFiles, importProgram: importProgram, importTrack: importTrack, missing: missing, autosave: autosave, restore: restore,
                   restoreAsync: restoreAsync, clearAutosave: clearAutosave, appDataPath: appDataPath, fileName: fileName,
                   EXT: EXT, AUTOSAVE_KEY: AUTOSAVE_KEY, FORMAT: FORMAT };
})();
