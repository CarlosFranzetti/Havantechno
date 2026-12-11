/* App: the frame (global App). Builds the control bar, mounts the System Editor or the Step View, runs the one
 * requestAnimationFrame loop, keyboard, autosave, the start gate, and (Electron) the device-window bridge.
 *
 * Main window: App.boot() -> control bar in #frame, view in #view, floating windows via Windows (ui/windows.js).
 * Device window (Electron child, index.html?device=<id>): renders only that device's window, bound to
 * window.opener.RecutBridge, which this file defines on the main window.
 *
 * Design sources: CONTRACT.md "App (A6)" and "Shell (A6)"; round5-FO1 (one frame, two modes; Tab, V, Esc);
 * round5-FH2 (window rules); round5-FO2 (same-origin child windows share the process). */
(function (root) {
  'use strict';
  var doc = root.document;
  var shell = root.RecutShell || null;

  var LS_VIEW = 'hv.view';
  // Pressing Crew V2: Mixer (ui/mixer-view.js) and Clips (ui/clip-view.js) join the switch; Tab switches System Editor
  // and Step View, or Mixer and Clips; Ctrl/Cmd or Alt + 1..4 picks one (log-V2.md)
  var VIEWS = [
    { id: 'system', label: 'System Editor', global: 'SystemEditor', key: '1' },
    { id: 'step', label: 'Step View', global: 'StepView', key: '2' },
    { id: 'mixer', label: 'Mixer', global: 'MixerView', key: '3' },
    { id: 'clips', label: 'Sections', global: 'ClipView', key: '4' }
  ];

  // ------------------------------------------------------------------ helpers
  function el(tag, cls, text, attrs) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (attrs) for (var k in attrs) if (attrs.hasOwnProperty(k)) e.setAttribute(k, attrs[k]);
    return e;
  }
  function button(cls, text, label) {
    var b = el('button', 'ap-btn' + (cls ? ' ' + cls : ''), text);
    b.type = 'button';
    if (label) { b.title = label; b.setAttribute('aria-label', label); }
    return b;
  }
  function lsGet(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* blocked */ } }
  function pad(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s; }
  function isTextField(t) {
    if (!t || !t.tagName) return false;
    var n = t.tagName;
    return n === 'TEXTAREA' || n === 'SELECT' || t.isContentEditable || (n === 'INPUT' && !/^(button|checkbox|radio|range|submit|reset|color)$/i.test(t.type || 'text'));
  }
  var reported = {};
  function report(where, e) {
    var msg = where + ': ' + (e && e.message ? e.message : e);
    if (reported[msg]) return;
    reported[msg] = true;
    try { if (root.console && root.console.error) root.console.error('[App] ' + msg, e && e.stack ? e.stack : ''); } catch (x) { /* ignore */ }
  }
  function download(name, bytes, type) {
    var blob = new root.Blob([bytes], { type: type || 'application/octet-stream' });
    var url = root.URL.createObjectURL(blob);
    var a = el('a');
    a.href = url; a.download = name; a.style.display = 'none';
    doc.body.appendChild(a); a.click();
    setTimeout(function () { try { doc.body.removeChild(a); root.URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 1500);
  }

  // ------------------------------------------------------------------ styles
  var CSS = [
    '#frame{background:var(--panel,#15151e);border-bottom:1px solid var(--line,#2a2a3a);color:var(--fg,#d8d8e6)}',
    '.ap-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 10px;min-height:40px;box-sizing:border-box;font-size:12px}',
    '.ap-grp{display:inline-flex;align-items:center;gap:4px}',
    '.ap-sep{width:1px;align-self:stretch;background:var(--line,#2a2a3a);margin:2px 2px}',
    '.ap-mark{display:inline-flex;align-items:center;color:var(--brand,#ff5fa2);margin-right:4px;user-select:none;line-height:0}',
    '.ap-mark svg{height:18px;width:auto;display:block}',
    '.ap-btn{font:inherit;color:var(--fg,#d8d8e6);background:var(--panel-raised,#1b1b26);border:1px solid var(--line,#2a2a3a);border-radius:4px;min-height:28px;min-width:28px;padding:3px 8px;cursor:pointer;white-space:nowrap}',
    '.ap-btn:hover:not(:disabled){border-color:var(--dim,#8a8aa0)}',
    '.ap-btn:focus-visible,.ap-in:focus-visible,.ap-mi:focus-visible{outline:2px solid var(--fg,#d8d8e6);outline-offset:1px}',
    '.ap-btn:disabled{opacity:.4;cursor:default}',
    '.ap-btn[aria-pressed=true],.ap-btn[aria-checked=true]{background:var(--panel,#15151e);border-color:var(--fg,#d8d8e6)}',
    '.ap-seg{display:inline-flex}',
    '.ap-seg .ap-btn{border-radius:0}',
    '.ap-seg .ap-btn:first-child{border-radius:4px 0 0 4px}',
    '.ap-seg .ap-btn:last-child{border-radius:0 4px 4px 0}',
    '.ap-seg .ap-btn+.ap-btn{border-left-width:0}',
    '.ap-play[aria-pressed=true]{background:var(--brand,#ff5fa2);border-color:var(--brand,#ff5fa2);color:#16060d;font-weight:700}',
    '.ap-lbl{color:var(--dim,#8a8aa0);font-size:11px;text-transform:uppercase;letter-spacing:.06em}',
    '.ap-in{font:inherit;color:var(--fg,#d8d8e6);background:var(--bg,#0b0b10);border:1px solid var(--line,#2a2a3a);border-radius:4px;min-height:28px;box-sizing:border-box;padding:2px 4px;width:54px;font-variant-numeric:tabular-nums}',
    '.ap-pos{font-variant-numeric:tabular-nums;min-width:8em;color:var(--fg,#d8d8e6)}',
    '.ap-pos b{font-weight:600}',
    '.ap-pos i{font-style:normal;color:var(--dim,#8a8aa0);margin:0 .35em}',
    '.ap-meter{display:inline-flex;align-items:center;min-width:80px}',
    '.ap-meter-fb{width:120px;height:8px;background:var(--line,#2a2a3a);position:relative}',
    '.ap-meter-fb>i{position:absolute;left:0;top:0;bottom:0;background:var(--on,#75f97f);width:0}',
    '.ap-spacer{flex:1 1 0}',
    '.ap-right{margin-left:auto;flex-wrap:nowrap;gap:6px}',
    '.ap-view{height:100%;position:relative;overflow:auto}',
    '.ap-note{padding:24px;color:var(--dim,#8a8aa0)}',
    '.ap-menu{position:fixed;z-index:900;min-width:200px;background:var(--panel-raised,#1b1b26);border:1px solid var(--line,#2a2a3a);border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.6);padding:4px;color:var(--fg,#d8d8e6)}',
    '.ap-mi{display:block;width:100%;text-align:left;font:inherit;color:inherit;background:none;border:0;border-radius:4px;padding:6px 10px;min-height:28px;cursor:pointer}',
    '.ap-mi:hover,.ap-mi:focus{background:var(--panel,#15151e)}',
    '.ap-mi[aria-checked=true]::before{content:"\\25CF  "}',
    '.ap-mi[aria-checked=false]::before{content:"\\25CB  ";color:var(--dim,#8a8aa0)}',
    '.ap-mh{padding:4px 10px;color:var(--dim,#8a8aa0);font-size:11px;text-transform:uppercase;letter-spacing:.06em}',
    '.ap-toast{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:950;background:var(--panel-raised,#1b1b26);border:1px solid var(--line,#2a2a3a);border-radius:6px;padding:8px 14px;color:var(--fg,#d8d8e6);max-width:80vw;box-shadow:0 8px 24px rgba(0,0,0,.6)}',
    '.ap-toast[hidden]{display:none}',
    '.hv-start-card{background:var(--panel,#15151e);border:1px solid var(--line,#2a2a3a);border-radius:10px;padding:32px 40px;text-align:center;max-width:90vw}',
    '.hv-start-mark{color:var(--brand,#ff5fa2);line-height:0}',
    '.hv-start-mark svg{height:44px;width:auto;display:block;margin:0 auto}',
    '.hv-start-note{color:var(--dim,#8a8aa0);margin:12px 0 20px}',
    '.hv-start-btn{font:inherit;font-size:16px;font-weight:700;color:#16060d;background:var(--brand,#ff5fa2);border:0;border-radius:6px;padding:12px 28px;min-height:44px;cursor:pointer}',
    '.hv-start-btn:disabled{opacity:.6;cursor:default}',
    '.hv-start-btn:focus-visible{outline:2px solid var(--fg,#d8d8e6);outline-offset:3px}',
    '.hv-start-status{min-height:1.3em;margin:14px 0 0;color:var(--dim,#8a8aa0)}',
    'body.device-window{background:var(--panel,#15151e)}',
    // Operator Crew U3: the question before a song with unsaved edits is replaced (New, Open, Import)
    '.ap-modal{position:fixed;inset:0;z-index:1100;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,10,12,.72)}',
    '.ap-dlg{background:var(--panel,#15151e);color:var(--fg,#d8d8e6);border:1px solid var(--line,#2a2a3a);border-radius:8px;padding:18px 20px;width:100%;max-width:440px;box-sizing:border-box;box-shadow:0 12px 36px rgba(0,0,0,.7)}',
    '.ap-dlg h2{margin:0 0 8px;font-size:15px;font-weight:700}',
    '.ap-dlg p{margin:0 0 16px;color:var(--dim,#8a8aa0)}',
    '.ap-dlg-b{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}',
    '.ap-primary{background:var(--brand,#ff5fa2);border-color:var(--brand,#ff5fa2);color:#16060d;font-weight:700}',
    '.ap-btn.ap-primary:hover:not(:disabled){border-color:var(--fg,#d8d8e6)}',
    // the toolbar on a phone (C1 finding 5): below 760 px one row keeps the mark, the transport, the position and a More
    // button; More shows the rest, wrapped, so the page is never wider than the screen
    '.ap-more{display:none}',
    '@media (max-width:760px){',
    ' .ap-pos{min-width:0}.ap-meter{min-width:60px}',
    ' .ap-bar{gap:4px 6px;padding:4px 8px}',
    ' .ap-more{display:inline-flex;margin-left:auto;order:5}',
    ' .ap-mark{order:1}.ap-tr{order:2}.ap-pos{order:3}',
    ' .ap-views,.ap-num,.ap-ref,.ap-meter,.ap-right{order:10;display:none}',
    ' .ap-bar.ap-open .ap-views,.ap-bar.ap-open .ap-num,.ap-bar.ap-open .ap-ref,.ap-bar.ap-open .ap-meter{display:inline-flex}',
    ' .ap-bar.ap-open .ap-right{display:flex;flex-wrap:wrap;margin-left:0;width:100%}',
    ' .ap-bar .ap-ref{flex-wrap:wrap;max-width:100%}',
    ' .ap-toast{max-width:calc(100vw - 24px);box-sizing:border-box}',
    '}'
  ].join('\n');

  function injectStyles() {
    if (doc.getElementById('ap-style')) return;
    var s = doc.createElement('style');
    s.id = 'ap-style';
    s.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(s);
  }

  // ------------------------------------------------------------------ main window
  var S = { host: null, bar: {}, view: null, viewId: null, viewHost: null, rafId: 0, lastTs: 0, frame: 0,
            dirtyTimer: 0, canAutosave: false, started: false, busy: false, toastTimer: 0 };

  var App = {
    host: function () { return S.host; },
    viewId: function () { return S.viewId; },
    showView: showView,
    toggleView: toggleView,
    handleKey: handleKey,
    save: doSave,
    open: doOpen,
    exportWav: doExport,
    exportAudio: function () { return doExportDialog(); },
    importAudio: function () { return doImportAudio(); },
    openSettings: function (tab) { return openSettings(tab); },
    undo: function () { return doUndo(false); },
    redo: function () { return doUndo(true); },
    toast: toast,
    relinkMissing: relinkMissing,
    importTrack: doImport,
    showReport: function () { return openReport(); },
    closeReport: function () { return closeReport(); },
    toggleAB: function () { return toggleAB(); },
    // Operator Crew U3 (C1 findings 4 and 8)
    newSong: function () { return doNew(); },
    isDirty: function () { return isDirty(); },
    confirmReplace: function (what) { return confirmReplace(what); },
    newSongDocument: function () { return newSongDocument(); },
    // Studio Crew D1: the demo song (the Guidance track, Song.document) stays in the app as the demo and the test song
    openDemo: function () { return doDemo(); },
    boot: boot
  };

  var LOGO_SVG = '<svg viewBox="0 0 402 100" role="img" aria-label="ReCut" focusable="false"><title>ReCut</title><path style="fill:currentColor" d="M2 16.8 20 16.8 20 53.8 2 59.2ZM2 69.6 20 64.2 20 83.2 2 83.2ZM28 0.8 46 0.8 46 46 28 51.4ZM28 61.8 46 56.4 46 99.2 28 99.2ZM54 6.8 72 6.8 72 38.2 54 43.6ZM54 54 72 48.6 72 93.2 54 93.2ZM80 20.8 98 20.8 98 30.4 80 35.8ZM80 46.2 98 40.8 98 79.2 80 79.2Z"/><g transform="translate(118 25)" fill="none" stroke-width="9" stroke-linecap="butt" stroke-linejoin="miter" style="stroke:var(--fg,#d8d8e6)"><path d="M5 -14V50M5 -9.5H26C37 -9.5 44 -3 44 6.5C44 16 37 22.5 26 22.5H5M26 22.5L42.4 47.5"/><path transform="translate(60 0)" d="M5 27H45C45 12 36 4.5 25 4.5C13 4.5 5 13 5 25C5 38 13 45.5 25 45.5C33 45.5 39 42 42 37"/><path transform="translate(121 0)" d="M51 3C46 -5 38 -9.5 29 -9.5C15 -9.5 5 2 5 18C5 34 15 45.5 29 45.5C38 45.5 46 41 51 33"/><path transform="translate(188 0)" d="M5 0V30C5 40 13 45.5 25 45.5C37 45.5 45 40 45 30M45 0V50"/><path transform="translate(249 0)" d="M17 -14V37C17 45 22 45.5 31 45.5M3 4.5H31"/></g></svg>';
  var RELEASE_TIP = 'Held knobs: a control you moved by hand keeps your value, and the arrangement\u2019s changes to it are ignored. ' +
                    'Click to hand them all back to the arrangement.';
  function RELEASE_LABEL(n) { return 'Release held knobs (' + n + ')'; }

  // ---- unsaved edits (C1 finding 4). The song counts as saved when its canonical form (SongDoc.save) hashes to the value
  // recorded at the last Save, Open, New or import (kept in localStorage so a restored session knows it), or to the song
  // the app started with (the demo, which can always be had again).
  var LS_CLEAN = 'hv.cleanHash';
  function fnv(str) {
    var x = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = (x + ((x << 1) + (x << 4) + (x << 7) + (x << 8) + (x << 24))) >>> 0; }
    return x.toString(16) + ':' + str.length;
  }
  function docHash() {
    var h = S.host; if (!h) return '';
    try {
      var d = h.document(), SD = root.SongDoc;
      return fnv(SD && typeof SD.save === 'function' ? SD.save(d) : JSON.stringify(d));
    } catch (e) { report('docHash', e); return ''; }
  }
  function markClean() { S.clean = docHash(); lsSet(LS_CLEAN, S.clean); }
  function isDirty() {
    if (!S.host) return false;
    var now = docHash();
    return !!now && now !== S.clean && now !== S.base;
  }
  function songName() { try { var d = S.host.document(); return (d && d.name) || 'this song'; } catch (e) { return 'this song'; } }

  // confirmReplace(what): resolves true to go on (nothing unsaved, "Replace", or "Save first" and the save went through),
  // false on Cancel, Escape or a save that did not happen. what: a phrase that starts the sentence ("A new song").
  function confirmReplace(what) {
    if (S.modal) return Promise.resolve(false);
    if (!isDirty()) return Promise.resolve(true);
    return new Promise(function (resolve) {
      var back = el('div', 'ap-modal');
      var dlg = el('div', 'ap-dlg', null, { role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'ap-dlg-t', 'aria-describedby': 'ap-dlg-d' });
      dlg.appendChild(el('h2', '', 'Replace this song?', { id: 'ap-dlg-t' }));
      dlg.appendChild(el('p', '', '\u201C' + songName() + '\u201D has changes that are not saved in a file. ' + (what || 'This') +
        ' replaces it, and those changes are lost unless you save first.', { id: 'ap-dlg-d' }));
      var row = el('div', 'ap-dlg-b');
      var bSave = button('ap-primary', 'Save first', 'Save this song to a file, then go on');
      var bRep = button('', 'Replace', 'Go on without saving: the changes are lost');
      var bCan = button('', 'Cancel', 'Keep this song as it is (Esc)');
      bSave.setAttribute('data-choice', 'save'); bRep.setAttribute('data-choice', 'replace'); bCan.setAttribute('data-choice', 'cancel');
      row.appendChild(bCan); row.appendChild(bRep); row.appendChild(bSave);
      dlg.appendChild(row); back.appendChild(dlg);
      var before = doc.activeElement, done = false;
      S.modal = back;
      function close(v) {
        if (done) return; done = true;
        S.modal = null;
        if (back.parentNode) back.parentNode.removeChild(back);
        if (!v && before && before.focus) { try { before.focus(); } catch (e) { /* gone */ } }
        resolve(v);
      }
      bCan.addEventListener('click', function () { close(false); });
      bRep.addEventListener('click', function () { close(true); });
      bSave.addEventListener('click', function () {
        bSave.disabled = bRep.disabled = true;
        doSave().then(function (r) {
          if (r) close(true);
          else { bSave.disabled = bRep.disabled = false; toast('The song was not saved, so nothing was replaced.', 5000); close(false); }
        });
      });
      // keys stay inside the question: Escape cancels, Tab cycles the three buttons, Space and Enter press the focused one
      // (stopped here so the transport and the view keys do not see them)
      function keys(ev) {
        ev.stopPropagation();
        if (ev.type !== 'keydown') return;
        if (ev.key === 'Escape') { ev.preventDefault(); close(false); return; }
        if (ev.key === 'Tab') {
          var list = [bCan, bRep, bSave], i = list.indexOf(doc.activeElement);
          ev.preventDefault();
          list[(i + (ev.shiftKey ? list.length - 1 : 1) + list.length) % list.length].focus();
        }
      }
      back.addEventListener('keydown', keys); back.addEventListener('keyup', keys);
      doc.body.appendChild(back);
      bSave.focus();
    });
  }

  // ---- New and the start (Studio Crew D1, the owner's message of 10 December: "start with a blank project and let me
  // import audio ... or just add machines"): the blank project of SongDoc.blank(), no tracks, one empty 8-bar section,
  // 120 BPM. The empty System Editor offers Import audio, Add a machine and Open the demo song. (Was, from U3: a kick and a
  // bass at 126 BPM.)
  function newSongDocument() {
    var SD = root.SongDoc;
    if (SD && typeof SD.blank === 'function') return SD.blank();
    return { v: 1, name: 'Untitled', bpm: 120, swing: 0, key: null, progression: [], tracks: [], sections: [{ name: 'section 1', bars: 8, play: {} }] };
  }
  // ?demo=1 (or ?song=v2) in the address starts on the demo song instead of the blank project: for checks and render tools
  // that drive the app page and need the demo's tracks
  function wantsDemo() {
    try { var q = new root.URLSearchParams(root.location.search); return q.get('demo') === '1' || q.get('song') === 'v2'; } catch (e) { return false; }
  }
  function doDemo() {
    var h = S.host; if (!h || S.busy || !root.Song || typeof root.Song.document !== 'function') return Promise.resolve(false);
    return confirmReplace('The demo song').then(function (go) {
      if (!go) return false;
      try {
        try { h.transport.stop(); } catch (e0) { /* not started */ }
        closeReport();
        h.loadDocument(root.Song.document());
        markClean();
        toast('The demo song: a recreation of an electro track, used to test the app. New (in the toolbar) starts an empty project again.', 7000);
        return true;
      } catch (e) { report('demo', e); toast('Could not open the demo song: ' + (e && e.message ? e.message : e)); return false; }
    });
  }
  function doNew() {
    var h = S.host; if (!h || S.busy) return Promise.resolve(false);
    return confirmReplace('A new song').then(function (go) {
      if (!go) return false;
      try {
        try { h.transport.stop(); } catch (e0) { /* not started */ }
        closeReport();
        S.viewId = 'system';
        h.loadDocument(newSongDocument());
        markClean();
        toast('New empty project at 120 BPM. Import audio, or add a machine with + track.', 7000);
        return true;
      } catch (e) { report('new', e); toast('Could not start a new song: ' + (e && e.message ? e.message : e)); return false; }
    });
  }

  // toast(msg, ms, {label, run}): an optional action button inside the message
  function toast(msg, ms, action) {
    var t = S.toastEl;
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    if (action && action.label) {
      var b = button('', action.label);
      b.style.marginLeft = '12px';
      b.addEventListener('click', function () { t.hidden = true; try { action.run(); } catch (e) { report('toast action', e); } });
      t.appendChild(b);
    }
    if (S.toastTimer) clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(function () { t.hidden = true; }, ms || 4000);
  }

  // Re-add missing sampler files one by one: pick a file, relink it to the missing entry with the same file name
  // (else the first missing one), then offer the next.
  function missingAudio() {
    var h = S.host, out = [];
    try { if (h && typeof h.audio === 'function') h.audio().forEach(function (a) { if (a && a.missing) out.push(a); }); } catch (e) { out = []; }
    return out;
  }
  function relinkMissing() {
    var h = S.host, P = root.Project, miss = missingAudio();
    if (!h || !P || typeof P.pickAudio !== 'function' || !miss.length) return Promise.resolve(0);
    return P.pickAudio({ shell: shell }).then(function (src) {
      if (!src) return null;
      var nm = src.name || '', target = miss[0];
      for (var i = 0; i < miss.length; i++) if (miss[i].name === nm) { target = miss[i]; break; }
      return h.loadAudio(src, { id: target.id });
    }).then(function (r) {
      if (r == null) return 0;
      var left = missingAudio().length;
      if (left) toast(left + ' sample' + (left === 1 ? '' : 's') + ' still missing', 8000, { label: 'Re-add\u2026', run: relinkMissing });
      else toast('Sample restored', 3000);
      return 1;
    }, function (e) { report('relink', e); toast('Could not load that file: ' + (e && e.message ? e.message : e)); return 0; });
  }

  // ---- bridge for Electron device windows (defined on the main window)
  function makeBridge(host) {
    var b = {
      version: 1,
      setParam: function (p, v) { return host.setParam(p, v); },
      getParam: function (p) { return host.getParam(p); },
      hold: function (p) { return host.hold(p); },
      release: function (p) { return host.release(p); },
      releaseAll: function () { return host.releaseAll(); },
      heldCount: function () { return host.heldCount(); },
      isHeld: function (p) { return typeof host.isHeld === 'function' ? host.isHeld(p) : false; },
      device: function (id) { return host.device(id); },
      devices: function () { return host.devices(); },
      meter: function (id) { return host.meter(id); },
      sections: function () { return host.sections(); },
      tracks: function () { return host.tracks(); },
      sends: function () { return host.sends(); },
      bpm: function () { return host.bpm(); },
      swing: function () { return host.swing(); },
      totalBars: function () { return typeof host.totalBars === 'function' ? host.totalBars() : 0; },
      mute: function (t, v) { return host.mute(t, v); },
      bypass: function (id, v) { return host.bypass(id, v); },
      isBypassed: function (id) { return host.isBypassed(id); },
      audio: function () { return host.audio(); },
      loadAudio: function (src, o) { return host.loadAudio(src, o); },
      transportPos: function () { return host.transport.pos(); },
      // Patch Crew P4: panels in child windows edit steps, add tracks and start/stop through these
      document: function () { return host.document(); },
      editor: function () { return host.editor(); },
      commit: function () { return host.commit(); },
      transportToggle: function () { return host.transport.toggle(); },
      transportStop: function () { return host.transport.stop(); },
      audition: function (t, o) { return typeof host.audition === 'function' ? host.audition(t, o) : false; },
      playing: function () { return !!host.transport.playing; },
      on: function (type, fn) { return host.on(type, fn); },
      off: function (type, fn) { return host.off(type, fn); },
      key: function (k) { return handleKey(k); },
      select: function (id) { if (root.Windows) root.Windows.onSelect(id); }
    };
    return b;
  }

  // ---- transport and project actions
  function doUndo(redo) {
    var h = S.host; if (!h) return false;
    try {
      var ed = h.editor();
      var ok = redo ? ed.redo() : ed.undo();
      if (ok) { h.commit(); toast(redo ? 'Redo' : 'Undo', 1200); }
      return !!ok;
    } catch (e) { report('undo', e); return false; }
  }

  function doSave() {
    var h = S.host; if (!h || !root.Project) { toast('Saving is not available.'); return Promise.resolve(null); }
    return root.Project.save(h.document(), { shell: shell }).then(function (r) {
      // C1 finding 9: say where the file went. Desktop: the path the save dialog chose; browser: the downloads folder
      if (r) {
        markClean();
        if (r.path) toast('Saved to ' + r.path, 6000);
        else if (shell) toast('Saved ' + (r.name || 'the song'), 5000);
        else toast('Saved ' + (r.name || 'the song') + ' to your browser\u2019s downloads folder', 6000);
      } else if (shell) toast('Not saved (the save dialog was cancelled)', 3000);
      return r;
    }, function (e) { report('save', e); toast('Could not save: ' + (e && e.message ? e.message : e)); return null; });
  }

  function doOpen() {
    var h = S.host; if (!h || !root.Project) { toast('Opening is not available.'); return Promise.resolve(null); }
    // Project.open loads the song into the host, reloads its audio files (project folder as base for relative
    // paths) and resolves after that; missing samples play silent and are listed by host.audio().
    return confirmReplace('Opening a song').then(function (go) {
      return go ? root.Project.open({ shell: shell, host: h }) : null;
    }).then(function (d) {
      if (!d) return null;
      markClean();
      var miss = missingAudio().length;
      toast(miss ? 'Opened song; ' + miss + ' sample' + (miss === 1 ? '' : 's') + ' missing' : 'Opened song', miss ? 12000 : 4000,
            miss ? { label: 'Re-add\u2026', run: relinkMissing } : null);
      return d;
    }, function (e) { report('open', e); toast('Could not open: ' + (e && e.message ? e.message : e)); return null; });
  }

  function doExport() {
    var h = S.host; if (!h || S.busy) return Promise.resolve(null);
    S.busy = true;
    var b = S.bar.export;
    if (b) { b.disabled = true; b.textContent = 'Rendering…'; }
    toast('Rendering the whole song…', 60000);
    var name = ((h.document() && h.document().name) || 'recut').replace(/[\\\/:*?"<>|]+/g, ' ').trim() || 'recut';
    return Promise.resolve(h.render({})).then(function (buf) {
      var ab = h.wav(buf);
      if (shell && typeof shell.saveFile === 'function') {
        return shell.saveFile({ name: name + '.wav', data: ab, filters: [{ name: 'WAV audio', extensions: ['wav'] }] }).then(function (r) {
          toast(r ? 'Exported ' + (r.name || 'WAV') : 'Export cancelled');
          return r;
        });
      }
      download(name + '.wav', ab, 'audio/wav');
      toast('Exported ' + name + '.wav');
      return { name: name + '.wav' };
    }).then(function (r) { finish(); return r; }, function (e) { report('export', e); toast('Export failed: ' + (e && e.message ? e.message : e)); finish(); return null; });
    function finish() { S.busy = false; if (b) { b.disabled = false; b.textContent = 'Export\u2026'; } }
  }

  // ---- Export… (ui/export-dialog.js on V1's calls); the plain 16-bit whole-song path stays the fallback
  function XD() { return root.ExportDialog || null; }
  function doExportDialog() {
    var h = S.host, xd = XD();
    if (!h) return Promise.resolve(null);
    var av = xd && typeof xd.available === 'function' ? xd.available(h) : { ok: false };
    if (!av.ok) return doExport();
    try { return xd.open(h, { shell: shell, toast: toast }); } catch (e) { report('export dialog', e); return doExport(); }
  }
  function doImportAudio() {
    var h = S.host, xd = XD();
    if (!h) return Promise.resolve([]);
    if (!xd || typeof xd.importAudio !== 'function') { toast('Adding audio files could not load. Reload the page; if it stays like this, the app is incomplete.', 6000); return Promise.resolve([]); }
    return xd.importAudio(h, { shell: shell, toast: toast });
  }
  function importAudioWhy() {
    var h = S.host;
    if (!XD()) return 'Adding audio files could not load. Reload the page; if it stays like this, the app is incomplete.';
    if (!h || typeof h.addAudioTrack !== 'function') return 'This version of the engine has no audio tracks yet.';
    return '';
  }
  function openSettings(tab) {
    var St = root.Settings;
    if (!St || typeof St.open !== 'function') { toast('Settings could not load. Reload the page; if it stays like this, the app is incomplete.', 6000); return false; }
    return St.open(tab);
  }
  // saved audio options (Settings 'audio.*'): passed to Host.create as opts.audio (bootMain); only the output device is
  // applied again once audio runs (setSinkId needs a running context; the rate and latency are already in it)
  function applyAudioSettings(host) {
    var St = root.Settings;
    if (!St || typeof host.setAudioOptions !== 'function') return;
    if (!St.get('audio.sinkId')) return;
    var o = { sinkId: St.get('audio.sinkId') };
    try { Promise.resolve(host.setAudioOptions(o)).then(null, function (e) { report('setAudioOptions', e); }); } catch (e) { report('setAudioOptions', e); }
  }

  // ---- import, report, A/B (Dubplate Crew D2; ui/import-view.js)
  function IV() { return root.ImportView || null; }
  function doImport() {
    var h = S.host, iv = IV();
    if (!h) return Promise.resolve(null);
    if (!iv || typeof iv.importTrack !== 'function') { toast('Import could not load. Reload the page; if it stays like this, the app is incomplete.', 6000); return Promise.resolve(null); }
    // C1 finding 4: ask before an edited song is replaced; after the import the song is shown (System Editor) and the
    // report is one click away (the toast's Report button, the toolbar's Report), not put in front of the song
    var last = '';
    function tst(t, ms, a) { last = String(t || ''); toast(t, ms, a); }
    return confirmReplace('Importing a track').then(function (go) {
      if (!go) return null;
      S.importing = true;
      return Promise.resolve(iv.importTrack(h, { shell: shell, toast: tst, onDone: function () {
        S.importing = false;
        closeReport();
        if (S.viewId !== 'system') showView('system');
        markClean();
        S.known = trackNames();
        toast((/^Imported /.test(last) ? last : 'Imported.') + ' The analysis is under Report.', 12000, { label: 'Report', run: function () { openReport(); } });
      } })).then(function (r) { S.importing = false; S.known = trackNames(); return r; },
                 function (e) { S.importing = false; report('import', e); return null; });
    });
  }
  function openReport() {
    var h = S.host, iv = IV();
    if (!h || !iv || typeof iv.mount !== 'function') return false;
    if (S.report) { S.report.refresh(true); S.report.focus(); return true; }
    var host_ = doc.getElementById('view');
    try {
      S.report = iv.mount(host_, h, { onClose: closeReport });
      if (S.bar.report) S.bar.report.setAttribute('aria-pressed', 'true');
      S.report.focus();
    } catch (e) { report('report', e); S.report = null; return false; }
    return true;
  }
  function closeReport() {
    if (!S.report) return false;
    try { S.report.dispose(); } catch (e) { report('report dispose', e); }
    S.report = null;
    if (S.bar.report) { S.bar.report.setAttribute('aria-pressed', 'false'); try { S.bar.report.focus(); } catch (e2) { /* ignore */ } }
    return true;
  }
  function reportWhy() {
    var h = S.host;
    if (!IV()) return 'The report could not load. Reload the page; if it stays like this, the app is incomplete.';
    if (!h || typeof h.analysis !== 'function') return 'This version of the engine keeps no analysis.';
    var a = null; try { a = h.analysis(); } catch (e) { a = null; }
    return a ? '' : 'No analysis in this song: import a track first.';
  }
  function toggleAB() {
    if (S.bar.abCtl) return S.bar.abCtl.toggle();
    toast('A/B against a reference could not load. Reload the page; if it stays like this, the app is incomplete.', 6000);
    return null;
  }

  // ---- a new instrument track with a hardware-style panel opens its device window once, on the panel (C1 finding 8)
  var PANEL_MODEL = { rc303: 'RC-303', rcd: 'RC-D', rc106: 'RC-106', rc808: 'RC-808', rc909: 'RC-909' };
  function trackNames() {
    try { var d = S.host.document(); return (d && d.tracks ? d.tracks : []).map(function (t) { return t.name; }); } catch (e) { return []; }
  }
  function instrumentOf(name) {
    var list = [];
    try { list = S.host.devices(); } catch (e) { list = []; }
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].kind === 'instrument' && (list[i].track === name || list[i].name === name)) return list[i];
    return null;
  }
  function panelOf(dev) {
    var Pn = root.Panels;
    if (!dev || !Pn || typeof Pn.for !== 'function') return null;
    try { return Pn.for(dev, S.host) || null; } catch (e) { return null; }
  }
  // On each 'document' event: a load (New, Open, restore, import) resets the list; a commit that added tracks while no
  // import runs opens one window, for the first added track whose instrument has a panel (a kit of 11 opens one).
  function watchNewTracks(e) {
    var now = trackNames(), prev = S.known || [];
    S.known = now;
    if (!e || e.reason === 'load') { S.opened = {}; return; }
    if (e.reason !== 'commit' || S.importing || !S.started || !root.Windows || typeof root.Windows.open !== 'function') return;
    var added = now.filter(function (n) { return prev.indexOf(n) < 0 && !S.opened[n]; });
    for (var i = 0; i < added.length; i++) {
      S.opened[added[i]] = true;
      var dev = instrumentOf(added[i]), key = panelOf(dev);
      if (!key) continue;
      for (var j = i + 1; j < added.length; j++) S.opened[added[j]] = true;
      var w = null;
      try { w = root.Windows.open(dev.id, S.host, { view: 'panel' }); } catch (x) { report('open panel', x); }
      if (w) toast((PANEL_MODEL[key] || 'Its') + ' panel opened for track ' + added[i] + '. To open it again, double-click the track\u2019s device title; V hides all windows.', 8000);
      return;
    }
  }

  // ---- views
  function viewAvailable(id) {
    for (var i = 0; i < VIEWS.length; i++) if (VIEWS[i].id === id) return !!(VIEWS[i].global && root[VIEWS[i].global] && typeof root[VIEWS[i].global].mount === 'function');
    return false;
  }
  function showView(id) {
    var h = S.host; if (!h) return false;
    var spec = null, i;
    for (i = 0; i < VIEWS.length; i++) if (VIEWS[i].id === id) spec = VIEWS[i];
    if (!spec) return false;
    var sel = (root.Windows && root.Windows.selectedTrack) ? root.Windows.selectedTrack() : null;
    if (S.view && typeof S.view.dispose === 'function') { try { S.view.dispose(); } catch (e) { report('dispose ' + S.viewId, e); } }
    S.view = null;
    var vh = S.viewHost;
    vh.textContent = '';
    S.viewId = id;
    vh.setAttribute('data-view', id);
    lsSet(LS_VIEW, id);
    refreshSwitch();
    if (!viewAvailable(id)) {
      vh.appendChild(el('div', 'ap-note', spec.label + ' could not load. Reload the page; if it stays like this, the app is incomplete.'));
      return false;
    }
    try {
      S.view = root[spec.global].mount(vh, h);
      if (sel && S.view && typeof S.view.select === 'function') { try { S.view.select(sel); } catch (e2) { report('select ' + id, e2); } }
      // carry the section under the playhead into the new view (Step View edits one section at a time)
      if (S.view && typeof S.view.selectSection === 'function') {
        try { var pp = h.transport.pos(); if (pp && pp.sectionName) S.view.selectSection(pp.sectionName); } catch (e3) { report('selectSection ' + id, e3); }
      }
    } catch (e) {
      report('mount ' + id, e);
      vh.textContent = '';
      vh.appendChild(el('div', 'ap-note', spec.label + ' could not start: ' + (e && e.message ? e.message : e)));
    }
    return true;
  }
  // Tab switches within a pair, as it always switched System Editor and Step View: the two editing views, and the Mixer
  // with the Clips (V2's choice, log-V2.md); Ctrl/Cmd or Alt + 1..4 picks any view
  var PAIR = { system: 'step', step: 'system', mixer: 'clips', clips: 'mixer' };
  function toggleView() {
    var next = PAIR[S.viewId] || 'system';
    if (!viewAvailable(next)) return false;
    return showView(next);
  }
  function viewByKey(d) { for (var i = 0; i < VIEWS.length; i++) if (VIEWS[i].key === d) return VIEWS[i].id; return null; }
  function refreshSwitch() {
    var btns = S.bar.viewBtns || {};
    for (var id in btns) if (btns.hasOwnProperty(id)) btns[id].setAttribute('aria-pressed', id === S.viewId ? 'true' : 'false');
  }

  // ---- keyboard. k: {key, code, ctrl, meta, shift, alt, inField, repeat}. Returns true when handled.
  function handleKey(k) {
    var h = S.host;
    if (!h || !S.started || S.modal) return false;
    var mod = k.ctrl || k.meta;
    var key = (k.key || '').toLowerCase();
    if (mod && !k.alt) {
      if (key === 's') { doSave(); return true; }
      if (key === 'o') { doOpen(); return true; }
      if (key === 'z' && !k.inField) { doUndo(!!k.shift); return true; }
      if (key === 'y' && !k.inField) { doUndo(true); return true; }
      if (viewByKey(key)) { showView(viewByKey(key)); return true; }
      if (key === ',' && !k.shift) { openSettings(); return true; }
      if (key === 'e' && k.shift) { doExportDialog(); return true; }
      return false;
    }
    if (k.alt && !mod && !k.shift) {
      var dg = /^Digit([1-4])$/.exec(k.code || '');
      if (dg && viewByKey(dg[1])) { showView(viewByKey(dg[1])); return true; }
      return false;
    }
    if (mod || k.alt || k.inField) return false;
    if (k.key === ' ' || k.code === 'Space') { if (!k.repeat) { try { h.transport.toggle(); } catch (e) { report('toggle', e); } } return true; }
    if (k.key === 'Tab' && !k.shift) { if (!k.repeat) toggleView(); return true; }
    if (key === 'v' && !k.shift) { if (!k.repeat && root.Windows) root.Windows.toggleAll(); return true; }
    if (key === 'a' && !k.shift) { if (!k.repeat) toggleAB(); return true; }        // D2: A/B (song or reference)
    return false;
  }
  function installKeys() {
    doc.addEventListener('keydown', function (ev) {
      if (ev.defaultPrevented) return;
      var ok = handleKey({ key: ev.key, code: ev.code, ctrl: ev.ctrlKey, meta: ev.metaKey, shift: ev.shiftKey, alt: ev.altKey, repeat: ev.repeat, inField: isTextField(ev.target) });
      if (ok) ev.preventDefault();
    });
    // Space on a focused button would click it on keyup; the transport already took the key.
    doc.addEventListener('keyup', function (ev) {
      if ((ev.key === ' ' || ev.code === 'Space') && S.started && !isTextField(ev.target) && !ev.ctrlKey && !ev.metaKey && !ev.altKey) ev.preventDefault();
    });
  }

  // ---- control bar
  function buildBar(host) {
    var frame = doc.getElementById('frame');
    frame.textContent = '';
    var bar = el('div', 'ap-bar');
    var B = S.bar = {};

    // the logo (app/assets/brand/recut-logo.svg) drawn inline: the mark in the theme's brand colour (currentColor), the
    // lowercase wordmark in the theme's text colour, so the themes recolour both and no file is fetched
    var mark = el('span', 'ap-mark'); mark.innerHTML = LOGO_SVG;
    bar.appendChild(mark);

    var seg = el('div', 'ap-seg ap-views');
    seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'View');
    B.viewBtns = {};
    VIEWS.forEach(function (v) {
      var b = button('', v.label, v.label + ' (Ctrl/Cmd+' + v.key + ' or Alt+' + v.key + '; Tab switches it with ' + (v.id === 'system' ? 'Step View' : v.id === 'step' ? 'the System Editor' : v.id === 'mixer' ? 'Sections' : 'the Mixer') + ')');
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('data-view-switch', v.id);
      if (!viewAvailable(v.id)) { b.disabled = true; b.title = v.label + ' could not load. Reload the page; if it stays like this, the app is incomplete.'; }
      b.addEventListener('click', function () { showView(v.id); });
      B.viewBtns[v.id] = b;
      seg.appendChild(b);
    });
    bar.appendChild(seg);

    var tr = el('div', 'ap-grp ap-tr');
    tr.setAttribute('role', 'group'); tr.setAttribute('aria-label', 'Transport');
    B.rew = button('', '⏮', 'Rewind to the start');
    B.play = button('ap-play', 'Play', 'Play');
    B.play.title = 'Play (Space)';
    B.play.setAttribute('aria-pressed', 'false');
    B.stop = button('', '■', 'Stop');
    B.rew.addEventListener('click', function () { try { host.transport.rewind(); } catch (e) { report('rewind', e); } });
    B.play.addEventListener('click', function () { try { host.transport.toggle(); } catch (e) { report('play', e); } });
    B.stop.addEventListener('click', function () { try { host.transport.stop(); } catch (e) { report('stop', e); } });
    tr.appendChild(B.rew); tr.appendChild(B.play); tr.appendChild(B.stop);
    bar.appendChild(tr);

    function numField(label, id, min, max, step, param, digits) {
      var g = el('label', 'ap-grp ap-num');
      g.appendChild(el('span', 'ap-lbl', label));
      var inp = el('input', 'ap-in', null, { type: 'number', min: String(min), max: String(max), step: String(step), id: id });
      inp.setAttribute('aria-label', label);
      // Apply on change or Enter only (typing 126 must not set 1, then 12). hold() once per edit so the engine
      // keeps the typed value over arrangement writes and the undo snapshot covers it.
      function push() {
        var v = parseFloat(inp.value);
        if (!isFinite(v)) return;
        v = Math.min(max, Math.max(min, v));
        if (inp._last === v) return;           // Enter and the change event both arrive: apply once
        inp._last = v;
        try { host.hold(param); host.setParam(param, v); } catch (e) { report(param, e); }
      }
      inp.addEventListener('focus', function () { inp._last = undefined; });
      inp.addEventListener('change', push);
      inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { push(); inp.blur(); } else if (ev.key === 'Escape') { inp.blur(); } });
      g.appendChild(inp);
      inp._digits = digits;
      return { wrap: g, input: inp };
    }
    var bpm = numField('BPM', 'ap-bpm', 40, 240, 1, 'bpm', 0);
    var sw = numField('Swing', 'ap-swing', 0, 0.6, 0.01, 'swing', 2);
    B.bpm = bpm.input; B.swing = sw.input;
    bar.appendChild(bpm.wrap); bar.appendChild(sw.wrap);

    B.pos = el('span', 'ap-pos', '');
    B.pos.setAttribute('role', 'timer'); B.pos.setAttribute('aria-label', 'Position: bar, step, section');
    B.pos.title = 'bar · step · section';
    bar.appendChild(B.pos);

    // A/B, level match and reference gain (D2, ui/import-view.js); the placeholder stays if that file is missing
    if (IV() && typeof IV().abControl === 'function') {
      try { B.abCtl = IV().abControl(host, { toast: toast }); if (B.abCtl.el.classList) B.abCtl.el.classList.add('ap-ref'); bar.appendChild(B.abCtl.el); } catch (e) { report('abControl', e); B.abCtl = null; }
    }
    if (!B.abCtl) {
      B.ab = button('ap-ref', 'A/B', 'A/B against a reference could not load. Reload the page to try again.');
      B.ab.disabled = true;
      bar.appendChild(B.ab);
    }

    // C1 finding 5: on a phone the rest of the bar folds behind this button (CSS below 760 px; hidden on wider screens)
    B.more = button('ap-more', 'More \u25BE', 'Show the rest of the toolbar: views, tempo, A/B and the song actions');
    B.more.setAttribute('aria-expanded', 'false');
    B.more.addEventListener('click', function () {
      var open = !/\bap-open\b/.test(bar.className);
      bar.className = 'ap-bar' + (open ? ' ap-open' : '');
      B.more.setAttribute('aria-expanded', open ? 'true' : 'false');
      B.more.textContent = open ? 'Less \u25B4' : 'More \u25BE';
      B.more.title = open ? 'Fold the toolbar back to one row' : 'Show the rest of the toolbar: views, tempo, A/B and the song actions';
      B.more.setAttribute('aria-label', B.more.title);
    });
    bar.appendChild(B.more);

    var mw = el('span', 'ap-meter');
    mw.title = 'Master level';
    if (root.Widgets && typeof root.Widgets.meter === 'function') {
      try { B.meter = root.Widgets.meter({ orientation: 'h', size: 'strip', label: 'Master level' }); mw.appendChild(B.meter.el); } catch (e) { report('meter', e); B.meter = null; }
    }
    if (!B.meter) {
      var fb = el('span', 'ap-meter-fb'); var fi = el('i'); fb.appendChild(fi); mw.appendChild(fb);
      B.meter = { el: fb, set: function (l) { fi.style.width = Math.round(Math.min(1, Math.max(0, l)) * 100) + '%'; } };
    }
    bar.appendChild(mw);

    // D2: the project actions are one right-aligned cluster; when the bar is too narrow for everything (1440 px with the
    // A/B group) the cluster wraps to a second row as a unit instead of splitting mid-group
    var right = el('div', 'ap-grp ap-right');
    bar.appendChild(right);

    // C1 finding 9: "held" explained. A control moved by hand keeps the hand's value over the arrangement's changes
    B.rel = button('', RELEASE_LABEL(0), RELEASE_TIP);
    B.rel.disabled = true;
    B.rel.addEventListener('click', function () { try { host.releaseAll(); } catch (e) { report('releaseAll', e); } });
    right.appendChild(B.rel);

    var ur = el('div', 'ap-seg');
    B.undo = button('', '\u21B6', 'Undo (Ctrl/Cmd+Z)');
    B.redo = button('', '\u21B7', 'Redo (Ctrl/Cmd+Shift+Z)');
    B.undo.disabled = true; B.redo.disabled = true;
    B.undo.addEventListener('click', function () { doUndo(false); });
    B.redo.addEventListener('click', function () { doUndo(true); });
    ur.appendChild(B.undo); ur.appendChild(B.redo);
    right.appendChild(ur);

    var sv = el('div', 'ap-seg');
    // C1 finding 4: New makes a small empty song; it asks first when the current song has edits that are not in a file
    B.newSong = button('', 'New', 'New empty project: no tracks, one section, 120 BPM (asks first if this song has unsaved changes)');
    B.newSong.setAttribute('data-action', 'new');
    B.newSong.addEventListener('click', function () { doNew(); });
    sv.appendChild(B.newSong);
    B.save = button('', 'Save', 'Save the song (Ctrl/Cmd+S)');
    B.open = button('', 'Open', 'Open a song (Ctrl/Cmd+O)');
    B.save.addEventListener('click', doSave);
    B.open.addEventListener('click', doOpen);
    B.imp = button('', 'Import\u2026', 'Import a track: analyse it, build a recreation beside it, save it as a project');
    B.imp.addEventListener('click', doImport);
    sv.appendChild(B.save); sv.appendChild(B.open); sv.appendChild(B.imp);
    right.appendChild(sv);

    B.report = button('', 'Report', 'Show the analysis report');
    B.report.setAttribute('aria-pressed', 'false');
    B.report.addEventListener('click', function () {
      var why = reportWhy();
      if (why) { toast(why); return; }
      if (S.report) closeReport(); else openReport();
    });
    right.appendChild(B.report);

    // V2: Export… opens the export dialog (mix, stems, span, format) when the engine has host.exportAudio, else it
    // renders the whole song to one 16-bit WAV as before; Audio… adds audio files as audio tracks at the playhead
    var xs = el('div', 'ap-seg');
    B.export = button('', 'Export\u2026', 'Export audio: the mix or stems, the song or a span (Ctrl/Cmd+Shift+E)');
    B.export.addEventListener('click', function () { doExportDialog(); });
    B.impAudio = button('', 'Audio\u2026', 'Import audio files as audio tracks at the playhead');
    B.impAudio.addEventListener('click', function () {
      var why = importAudioWhy();
      if (why) { toast(why, 5000); return; }
      doImportAudio();
    });
    xs.appendChild(B.export); xs.appendChild(B.impAudio);
    right.appendChild(xs);

    B.win = button('', 'Windows', 'Device windows: hide all, tile, cascade, link');
    B.win.setAttribute('aria-haspopup', 'menu'); B.win.setAttribute('aria-expanded', 'false');
    B.win.addEventListener('click', function () { toggleWinMenu(); });
    right.appendChild(B.win);

    B.settings = button('', 'Settings', 'Settings: audio, appearance, view, about (Ctrl/Cmd+,)');
    B.settings.setAttribute('aria-haspopup', 'dialog');
    B.settings.addEventListener('click', function () { openSettings(); });
    right.appendChild(B.settings);

    frame.appendChild(bar);
  }

  // ---- Windows menu
  function closeWinMenu() {
    if (S.menu) { if (S.menu.parentNode) S.menu.parentNode.removeChild(S.menu); S.menu = null; S.bar.win.setAttribute('aria-expanded', 'false'); }
  }
  function toggleWinMenu() {
    if (S.menu) { closeWinMenu(); return; }
    var W = root.Windows; if (!W) return;
    var m = el('div', 'ap-menu');
    m.setAttribute('role', 'menu');
    function item(text, fn, checked) {
      var b = el('button', 'ap-mi', text);
      b.type = 'button';
      b.setAttribute('role', checked == null ? 'menuitem' : 'menuitemradio');
      if (checked != null) b.setAttribute('aria-checked', checked ? 'true' : 'false');
      b.addEventListener('click', function () { closeWinMenu(); fn(); });
      m.appendChild(b);
      return b;
    }
    var first = item(W.isHidden() ? 'Show all windows (V)' : 'Hide all windows (V)', function () { W.toggleAll(); });
    item('Tile', function () { W.tile(); });
    item('Cascade', function () { W.cascade(); });
    item('Close all', function () { W.closeAll(); });
    m.appendChild(el('div', 'ap-mh', 'Link'));
    ['off', 'single', 'multi'].forEach(function (mode) {
      item(mode.charAt(0).toUpperCase() + mode.slice(1), function () { W.link = mode; }, W.link === mode);
    });
    doc.body.appendChild(m);
    var r = S.bar.win.getBoundingClientRect();
    m.style.top = Math.round(r.bottom + 4) + 'px';
    m.style.left = Math.max(4, Math.round(Math.min(r.right - 200, (root.innerWidth || 800) - 210))) + 'px';
    S.menu = m;
    S.bar.win.setAttribute('aria-expanded', 'true');
    first.focus();
    m.addEventListener('keydown', function (ev) {
      var items = Array.prototype.slice.call(m.querySelectorAll('.ap-mi')), i = items.indexOf(doc.activeElement);
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeWinMenu(); S.bar.win.focus(); }
      else if (ev.key === 'ArrowDown') { ev.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); items[(i + items.length - 1) % items.length].focus(); }
      else if (ev.key === 'Tab') { closeWinMenu(); }
    });
  }

  // ---- per-frame bar refresh
  function updateBar() {
    var h = S.host, B = S.bar;
    var playing = false, p = null;
    try { playing = !!h.transport.playing; p = h.transport.pos(); } catch (e) { /* engine mid-rebuild */ }
    if (B._playing !== playing) {
      B._playing = playing;
      B.play.setAttribute('aria-pressed', playing ? 'true' : 'false');
      B.play.textContent = playing ? 'Pause' : 'Play';
      B.play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      B.play.title = (playing ? 'Pause' : 'Play') + ' (Space)';
    }
    if (p) {
      var name = p.sectionName || '';
      if (!name && p.section >= 0) { try { var ss = h.sections(); if (ss[p.section]) name = ss[p.section].name; } catch (e2) { name = ''; } }
      var key = p.bar + ':' + p.step + ':' + name;
      if (B._pos !== key) {
        B._pos = key;
        B.pos.innerHTML = '';
        var a = el('b', '', pad(p.bar + 1, 3)), s1 = el('i', '', '·'), c = el('b', '', pad(p.step + 1, 2)), s2 = el('i', '', '·'), d = el('span', '', name || '—');
        B.pos.appendChild(a); B.pos.appendChild(s1); B.pos.appendChild(c); B.pos.appendChild(s2); B.pos.appendChild(d);
      }
    }
    if (doc.activeElement !== B.bpm) { var bv = h.bpm(); var bs = String(Math.round(bv * 100) / 100); if (B.bpm.value !== bs) B.bpm.value = bs; }
    if (doc.activeElement !== B.swing) { var sv = h.swing(); var ssv = (Math.round(sv * 100) / 100).toFixed(2); if (B.swing.value !== ssv) B.swing.value = ssv; }
    try { var m = h.meter('master'); B.meter.set(m && m.level ? m.level : 0); } catch (e3) { /* no meter yet */ }
    if (B.abCtl && S.frame % 4 === 0) { try { B.abCtl.update(); } catch (e6) { report('abControl', e6); } }
    if (S.frame % 4 === 0) {
      var n = 0; try { n = h.heldCount(); } catch (e4) { n = 0; }
      if (B._held !== n) { B._held = n; B.rel.textContent = RELEASE_LABEL(n); B.rel.disabled = n === 0; }
    }
    if (S.frame % 8 === 0) {
      var cu = false, cr = false;
      try { var ed = h.editor(); cu = !!ed.canUndo(); cr = !!ed.canRedo(); } catch (e5) { /* ignore */ }
      if (B.undo.disabled === cu) B.undo.disabled = !cu;
      if (B.redo.disabled === cr) B.redo.disabled = !cr;
      var iw = importAudioWhy();
      if (B._iw !== iw) {
        B._iw = iw;
        if (iw) { B.impAudio.setAttribute('aria-disabled', 'true'); B.impAudio.title = iw; }
        else { B.impAudio.removeAttribute('aria-disabled'); B.impAudio.title = 'Import audio files as audio tracks at the playhead'; }
      }
      var xa = XD() && typeof XD().available === 'function' ? XD().available(h) : { ok: false, why: '' };
      var xt = xa.ok ? 'Export audio: the mix or stems, the song or a span (Ctrl/Cmd+Shift+E)' : 'Export the whole song as one 16-bit WAV (' + (xa.why || 'the export dialog did not load') + ')';
      if (B.export.title !== xt) B.export.title = xt;
      var rw = reportWhy();
      if (B._rw !== rw) {
        B._rw = rw;
        if (rw) { B.report.setAttribute('aria-disabled', 'true'); B.report.title = rw; }
        else { B.report.removeAttribute('aria-disabled'); B.report.title = 'Show the analysis report'; }
      }
      var wc = root.Windows ? root.Windows.count() : 0;
      var wt = 'Windows' + (wc ? ' (' + wc + ')' : '') + (wc && root.Windows.isHidden() ? ' hidden' : '');
      if (B.win.textContent !== wt) B.win.textContent = wt;
    }
  }

  // ---- animation loop
  function tick() {
    S.frame++;
    try { updateBar(); } catch (e) { report('bar', e); }
    if (S.view && typeof S.view.update === 'function') { try { S.view.update(); } catch (e2) { report('view.update ' + S.viewId, e2); } }
    if (root.Windows) { try { root.Windows.update(); } catch (e3) { report('Windows.update', e3); } }
  }
  function loop(ts) {
    S.rafId = root.requestAnimationFrame(loop);
    if (ts - S.lastTs < 15) return;
    S.lastTs = ts;
    tick();
  }

  // ---- autosave
  function scheduleAutosave() {
    if (!S.canAutosave) return;
    if (S.dirtyTimer) clearTimeout(S.dirtyTimer);
    S.dirtyTimer = setTimeout(flushAutosave, 1500);
  }
  function flushAutosave() {
    if (S.dirtyTimer) { clearTimeout(S.dirtyTimer); S.dirtyTimer = 0; }
    if (!S.canAutosave || !S.host || !root.Project) return;
    try { root.Project.autosave(S.host.document(), { shell: shell }); } catch (e) { report('autosave', e); }
  }

  // ---- start gate
  function setupGate(host) {
    var overlay = doc.getElementById('start-overlay');
    var btn = doc.getElementById('start-audio');
    var status = doc.getElementById('start-status');
    if (!overlay || !btn) { S.started = true; afterStart(host, true); return; }
    var starting = false, failed = false;
    btn.focus();
    btn.addEventListener('click', function () {
      if (starting) return;
      if (failed) { overlay.hidden = true; S.started = true; status.textContent = ''; afterStart(host, false); return; }
      starting = true; btn.disabled = true;
      status.textContent = 'Starting audio…';
      var done = false;
      function finish(ok) {
        if (done) return; done = true;
        if (ok === false) {
          failed = true; starting = false; btn.disabled = false;
          btn.textContent = 'Continue without audio';
          status.textContent = 'Audio could not start here. You can still edit the song.';
          btn.focus();
          return;
        }
        overlay.hidden = true; S.started = true;
        status.textContent = '';                 // C1 finding 9: "Starting audio…" must not linger in the status region
        applyAudioSettings(host);
        afterStart(host, true);
      }
      var p;
      try { p = host.start(); } catch (e) { report('start', e); finish(false); return; }
      Promise.resolve(p).then(finish, function (e) { report('start', e); finish(false); });
    });
  }
  function afterStart(host, audio) {
    function go(d) {
      if (d) {
        try {
          host.loadDocument(d);
          // a restored session is saved if it is what was last saved or opened (or still the demo); otherwise it holds
          // edits that are in no file, and New, Open and Import ask first
          S.clean = lsGet(LS_CLEAN) || S.base;
          S.known = trackNames();
          var after = function () {
            var m = missingAudio().length;
            if (m) toast('Restored your last session; ' + m + ' sample' + (m === 1 ? '' : 's') + ' missing', 12000, { label: 'Re-add\u2026', run: relinkMissing });
            else toast('Restored your last session', 3000);
          };
          if (typeof host.audioReady === 'function') host.audioReady().then(after, after); else after();
        } catch (e) { report('restore', e); }
      }
      S.canAutosave = true;
    }
    var P = root.Project;
    if (!P) { S.canAutosave = true; return; }
    try {
      if (typeof P.restoreAsync === 'function') P.restoreAsync({ shell: shell }).then(go, function () { go(null); });
      else go(P.restore());
    } catch (e) { report('restore', e); S.canAutosave = true; }
  }

  // ---- boot (main window)
  function bootMain() {
    var viewEl = doc.getElementById('view');
    if (!root.Host || typeof root.Host.create !== 'function') {
      viewEl.appendChild(el('div', 'ap-note', 'The sound engine could not load, so the app cannot start. Reload the page; if it stays like this, the app is incomplete.'));
      var ov = doc.getElementById('start-overlay'); if (ov) ov.hidden = true;
      return;
    }
    var host;
    var opts = {};
    try {
      if (new root.URLSearchParams(root.location.search).get('song') === 'v2' && root.Song && typeof root.Song.documentV2 === 'function') opts.doc = root.Song.documentV2();
      else if (new root.URLSearchParams(root.location.search).get('demo') === 'v4' && root.Song && typeof root.Song.documentV4 === 'function') opts.doc = root.Song.documentV4();   // Studio Crew R1: ?demo=v4 opens V4
      else if (!wantsDemo()) opts.doc = newSongDocument();       // Studio Crew D1: the app starts on a blank project
    } catch (e0) { report('song param', e0); }
    // V2: the saved audio options (Settings 'audio.*') go to the engine before its context exists (V1's opts.audio)
    try {
      var St0 = root.Settings;
      if (St0 && typeof St0.get === 'function') opts.audio = { latencyHint: St0.get('audio.latencyHint'), sampleRate: St0.get('audio.sampleRate') || 0, sinkId: St0.get('audio.sinkId') || '' };
    } catch (e00) { report('audio settings', e00); }
    try { host = root.Host.create(opts); } catch (e) {
      report('Host.create', e);
      viewEl.appendChild(el('div', 'ap-note', 'The engine could not start: ' + (e && e.message ? e.message : e)));
      var ov2 = doc.getElementById('start-overlay'); if (ov2) ov2.hidden = true;
      return;
    }
    S.host = host;
    S.base = S.clean = docHash();
    S.known = trackNames();
    S.opened = {};
    root.RecutBridge = makeBridge(host);
    root.RecutApp = { host: host, app: App };

    S.toastEl = el('div', 'ap-toast');
    S.toastEl.setAttribute('role', 'status'); S.toastEl.setAttribute('aria-live', 'polite'); S.toastEl.hidden = true;
    doc.body.appendChild(S.toastEl);

    if (root.Windows) root.Windows.init({ host: host, layer: doc.getElementById('windows') });
    if (root.Settings && typeof root.Settings.attach === 'function') { try { root.Settings.attach(host, { shell: shell, toast: toast }); } catch (e1) { report('Settings.attach', e1); } }
    buildBar(host);
    S.viewHost = el('div', 'ap-view');
    viewEl.appendChild(S.viewHost);

    var pref = root.Settings && typeof root.Settings.get === 'function' ? root.Settings.get('view.default') : 'last';
    var first = pref && pref !== 'last' ? pref : lsGet(LS_VIEW);
    if (!first || !viewAvailable(first)) first = 'system';
    showView(first);

    try {
      host.on('document', function (e) {
        try { watchNewTracks(e); } catch (e5) { report('new track window', e5); }
        if (e && e.reason === 'load') { showView(S.viewId); }
        if (e && e.reason === 'start') return;
        scheduleAutosave();
      });
      host.on('section', function (e) {
        if (!S.view || typeof S.view.selectSection !== 'function' || !e) return;
        try { S.view.selectSection(e.name != null ? e.name : e.section); } catch (e4) { report('selectSection', e4); }
      });
      host.on('param', function (e) { if (e && e.source === 'ui') scheduleAutosave(); });
    } catch (e2) { report('subscribe', e2); }

    installKeys();
    doc.addEventListener('pointerdown', function (ev) { if (S.menu && !S.menu.contains(ev.target) && ev.target !== S.bar.win) closeWinMenu(); }, true);
    root.addEventListener('pagehide', flushAutosave);
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) flushAutosave(); });
    root.addEventListener('beforeunload', function () { try { if (root.Windows) root.Windows.closeAll(); } catch (e3) { /* ignore */ } });

    setupGate(host);
    S.rafId = root.requestAnimationFrame(loop);
  }

  // ------------------------------------------------------------------ device window (Electron child)
  function bootDevice(id) {
    doc.body.classList.add('device-window');
    var ov = doc.getElementById('start-overlay'); if (ov) ov.hidden = true;
    var wl = doc.getElementById('windows');
    var holder = el('div');
    holder.style.cssText = 'position:fixed;inset:0';
    doc.body.appendChild(holder);
    function message(t) { holder.textContent = ''; holder.appendChild(el('div', 'ap-note', t)); }

    var op = null, bridge = null;
    try { op = root.opener; bridge = op && op.RecutBridge; } catch (e) { bridge = null; }
    if (!bridge) { message('This window shows one device of a running ReCut. Open it from the main window.'); return; }

    var subs = [];
    var h = {};
    ['setParam', 'getParam', 'hold', 'release', 'releaseAll', 'heldCount', 'isHeld', 'device', 'devices', 'meter', 'sections', 'tracks', 'sends', 'bpm', 'swing', 'totalBars', 'mute', 'solo', 'bypass', 'isBypassed', 'audio', 'loadAudio', 'document', 'editor', 'commit', 'audition'].forEach(function (n) {
      if (typeof bridge[n] === 'function') h[n] = function () { return bridge[n].apply(bridge, arguments); };
    });
    h.on = function (type, fn) { subs.push([type, fn]); bridge.on(type, fn); return h; };
    h.off = function (type, fn) { bridge.off(type, fn); return h; };
    h.transport = { pos: function () { return bridge.transportPos(); } };
    if (typeof bridge.transportToggle === 'function') h.transport.toggle = function () { return bridge.transportToggle(); };
    if (typeof bridge.transportStop === 'function') h.transport.stop = function () { return bridge.transportStop(); };
    Object.defineProperty(h.transport, 'playing', { enumerable: true, get: function () { return bridge.playing(); } });

    var emb;
    try { emb = root.Windows.embed(holder, id, h, op.Windows); } catch (e2) { report('embed', e2); message('Could not open this device window: ' + (e2 && e2.message ? e2.message : e2)); return; }

    var last = 0, raf = 0;
    function frame(ts) {
      raf = root.requestAnimationFrame(frame);
      if (ts - last < 15) return;
      last = ts;
      try { if (!op || op.closed) { root.close(); return; } emb.update(); } catch (e) { report('device.update', e); }
    }
    raf = root.requestAnimationFrame(frame);

    doc.addEventListener('keydown', function (ev) {
      if (ev.defaultPrevented) return;
      var k = { key: ev.key, code: ev.code, ctrl: ev.ctrlKey, meta: ev.metaKey, shift: ev.shiftKey, alt: ev.altKey, repeat: ev.repeat, inField: isTextField(ev.target) };
      var ok = false;
      try { ok = !!bridge.key(k); } catch (e) { ok = false; }
      if (ok) ev.preventDefault();
    });
    root.addEventListener('pagehide', function () {
      root.cancelAnimationFrame(raf);
      subs.forEach(function (s) { try { bridge.off(s[0], s[1]); } catch (e) { /* opener gone */ } });
      try { emb.dispose(); } catch (e) { /* ignore */ }
    });
    if (wl) wl.hidden = true;
  }

  // ------------------------------------------------------------------ boot
  function boot() {
    injectStyles();
    var id = null;
    try { id = new root.URLSearchParams(root.location.search).get('device'); } catch (e) { id = null; }
    if (id) bootDevice(id); else bootMain();
  }

  root.App = App;
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
