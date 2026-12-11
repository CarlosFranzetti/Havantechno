/* ReCut app - ui/system-editor.js
 * Global `SystemEditor`: the voted "Strip Bench" layout (REPORT.md section 3, amended).
 *
 *   var view = SystemEditor.mount(el, host);   // el = the area below the control bar (app.js owns the bar and view switch)
 *   view.update();                             // called every animation frame: playhead, meters, step rows, open faces
 *   view.select('bass');                       // selected track -> rebuilds the device row
 *   view.dispose();
 *
 * Bands, top to bottom: overview strip, proportional section ruler (loop brace, playhead), thirteen compact rows under
 * four collapsible stem-group headers, then one device row for the selected track (PATTERN, instrument, inserts,
 * sidechain, channel) with RETURNS and MASTER chips pinned at the right.
 *
 * Reads: host.document(), host.devices(), host.transport.pos(), host.meter(id).
 * Writes: host.editor().setStepInSection / setPlay + host.commit(); host.setParam for mute; host.transport.jump / loop.
 * The DOM is rebuilt only on the host's 'document' event; update() only touches text, classes and styles that changed.
 * Everything optional (Widgets, Faces, Windows, host.mute, host.solo) is used defensively.
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var doc = root.document;

  var GROUPS = [
    { id: 'drums', label: 'DRUMS', tracks: ['kick', 'clap', 'hat_closed', 'hat_open', 'shaker', 'perc'] },
    { id: 'bass', label: 'BASS', tracks: ['sub', 'bass'] },
    { id: 'other', label: 'OTHER', tracks: ['stab', 'lead', 'pad'] },
    { id: 'fx', label: 'FX', tracks: ['riser', 'impact'] }
  ];
  var FAMILY = { kick: 'drums', clap: 'drums', hat_closed: 'drums', hat_open: 'drums', shaker: 'drums', perc: 'drums',
                 sub: 'bass', bass: 'bass', stab: 'keys', lead: 'keys', pad: 'keys', riser: 'fx', impact: 'fx' };
  var STEPS = 16;
  var DEFAULT_VEL = 0.85;
  var EMPTY_PATTERN = '................';
  var AUDIO_EXT = /\.(wav|wave|mp3|ogg|oga|opus|flac|aif|aiff|m4a|aac|webm)$/i;
  var FAM_GROUP = { drums: 0, bass: 1, keys: 2, fx: 3 };

  // ------------------------------------------------------------------ small helpers
  function isFn(f) { return typeof f === 'function'; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function make(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = String(text);
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function attr(e, k, v) { try { e.setAttribute(k, String(v)); } catch (x) { /* ignore */ } }
  function on(e, type, fn) { if (e && e.addEventListener) e.addEventListener(type, fn); }
  function safe(fn, dflt) { try { return fn(); } catch (e) { return dflt; } }
  function pct(x) { return (Math.round(x * 10000) / 100) + '%'; }
  function toggleClass(e, cls, on_) {
    if (e.classList && isFn(e.classList.toggle)) { e.classList.toggle(cls, !!on_); return; }
    var parts = String(e.className || '').split(/\s+/).filter(Boolean), i = parts.indexOf(cls);
    if (on_ && i < 0) parts.push(cls); else if (!on_ && i >= 0) parts.splice(i, 1);
    e.className = parts.join(' ');
  }

  var CSS = [
    // C1 finding 2: the track list (.se-tracks) and the device row scroll on their own; the device row is docked at the
    // bottom (40 % of the height, --se-dev-h, set by dragging the bar between them), so a knob and its track row stay
    // on screen together at 1280x800 and 1440x900
    '.se{--se-left:520px;--se-dev-h:40%;position:relative;display:flex;flex-direction:column;box-sizing:border-box;width:100%;height:100%;overflow:hidden;background:var(--bg,#0e0f12);color:var(--fg,#e6e8ec);font:12px/1.3 system-ui,sans-serif}',
    '.se *{box-sizing:border-box}',
    '.se-tracks{flex:1 1 0;min-height:60px;overflow:auto}',
    '.se-inner{min-width:880px;display:flex;flex-direction:column;gap:2px}',
    '.se-split{flex:0 0 6px;cursor:row-resize;background:var(--line,#262a32);touch-action:none}',
    '.se-split:hover,.se-split:focus-visible,.se-split.drag{background:var(--fam-ink,var(--dim,#8a8f99))}',
    '.se>.se-devrow{flex:0 0 var(--se-dev-h);margin-top:0;overflow:auto;min-height:120px;max-height:85%}',
    '.se-band{display:grid;grid-template-columns:var(--se-left) minmax(0,1fr);align-items:stretch}',
    '.se-bandl{display:flex;align-items:center;gap:6px;padding:0 8px;color:var(--dim,#8a8f99);font-size:10px;letter-spacing:.08em;min-height:20px}',
    '.se-area{position:relative;display:grid;min-height:20px}',
    '.se-ov{background:var(--panel,#16181d);border-bottom:1px solid var(--line,#262a32)}',
    '.se-ov .se-area{cursor:pointer;height:18px;align-self:center;margin:2px 0}',
    '.se-seg{border-left:1px solid var(--line,#262a32);background:var(--panel-raised,#1d2027);min-width:0}',
    '.se-seg.now{background:var(--line,#262a32)}',
    '.se-win{position:absolute;top:0;bottom:0;border:1px solid var(--fg,#e6e8ec);pointer-events:none}',
    '.se-ph{position:absolute;top:0;bottom:0;width:0;border-left:1px solid var(--on,#e6e8ec);pointer-events:none;z-index:3}',
    '.se-ruler{background:var(--panel,#16181d);border-bottom:1px solid var(--line,#262a32)}',
    '.se-ruler .se-area{height:34px}',
    '.se-blk{position:relative;min-width:0;border-left:1px solid var(--line,#262a32);padding:14px 3px 0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;cursor:pointer;background:transparent;color:var(--fg,#e6e8ec);text-align:left;font:inherit;font-size:11px;border-top:0;border-right:0;border-bottom:0}',
    '.se-blk:hover{background:var(--panel-raised,#1d2027)}',
    '.se-blk.now{background:var(--panel-raised,#1d2027)}',
    '.se-blk small{color:var(--dim,#8a8f99);margin-left:4px}',
    '.se-brace{position:absolute;top:2px;height:8px;border:2px solid var(--on,#e6e8ec);border-bottom:0;pointer-events:none;z-index:2;display:none}',
    '.se-btn{min-width:24px;height:24px;padding:0 6px;border:1px solid var(--line,#262a32);border-radius:3px;background:var(--panel-raised,#1d2027);color:var(--fg,#e6e8ec);font:inherit;font-size:11px;cursor:pointer}',
    '.se-btn[aria-pressed="true"]{background:var(--on,#e6e8ec);color:var(--bg,#0e0f12)}',
    '.se-btn.solo[aria-pressed="true"]{background:var(--solo,#e6c84a);color:var(--bg,#0e0f12)}',
    '.se-btn.mute[aria-pressed="true"]{background:var(--dim,#8a8f99);color:var(--bg,#0e0f12)}',
    '.se-body{position:relative;display:flex;flex-direction:column;gap:1px}',
    '.se-phwrap{position:absolute;top:0;bottom:0;left:var(--se-left);right:0;pointer-events:none;z-index:3}',
    '.se-ghead{display:grid;grid-template-columns:var(--se-left) minmax(0,1fr);background:var(--panel,#16181d);border-top:1px solid var(--line,#262a32)}',
    '.se-gtoggle{display:flex;align-items:center;gap:6px;height:22px;padding:0 8px;border:0;background:transparent;color:var(--dim,#8a8f99);font:inherit;font-size:10px;letter-spacing:.1em;cursor:pointer;text-align:left}',
    '.se-gstem{display:flex;align-items:center;padding:0 8px;color:var(--dim,#8a8f99);font-size:10px;opacity:.6;border-left:1px dashed var(--line,#262a32)}',
    '.se-row{display:grid;grid-template-columns:var(--se-left) minmax(0,1fr);height:26px;background:var(--panel,#16181d);cursor:pointer}',
    '.se-row.audio{height:52px}',
    '.se-row.audio .se-l{align-items:center}',
    '.se-sc.audio{display:block;position:relative;border-left:1px solid var(--line,#262a32)}',
    '.se-clipcv{position:absolute;left:0;top:0;width:100%;height:100%;display:block}',
    '.se-row.sel{background:var(--panel-raised,#1d2027);outline:1px solid var(--fam-ink,var(--fg,#e6e8ec));outline-offset:-1px}',
    '.se-row.idle .se-l .se-steps{opacity:.35}',
    '.se-row[hidden]{display:none}',
    '.se-l{display:grid;grid-template-columns:4px 28px 84px 24px 24px 56px minmax(0,1fr);align-items:center;gap:4px;min-width:0}',
    '.se-rail{align-self:stretch;background:var(--fam-ink,#888)}',
    '.se-chip{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:22px;color:var(--fam-ink,var(--fg,#e6e8ec));font-size:11px;overflow:hidden}',
    '.se-name{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}',
    '.se-meter{position:relative;height:6px;background:var(--line,#262a32);overflow:hidden}',
    '.se-meter i{position:absolute;left:0;top:0;bottom:0;width:0;background:var(--fam-ink,var(--on,#e6e8ec))}',
    '.se-steps{min-width:0;display:flex;align-items:center}',
    '.se-steps>*{flex:1 1 auto;min-width:0}',
    '.se-sc{display:grid;min-width:0}',
    '.se-cell{position:relative;min-width:0;border-left:1px solid var(--line,#262a32);display:flex;align-items:center;justify-content:center;color:var(--fam-ink,var(--fg,#e6e8ec));font-size:11px;font-weight:600}',
    '.se-cell.none{color:var(--dim,#8a8f99);font-weight:400;opacity:.5}',
    '.se-cell.now{background:var(--line,#262a32)}',
    '.se-cell.ramp::after{content:"~";position:absolute;right:2px;top:0;color:var(--dim,#8a8f99);font-size:10px}',
    '.se-devrow{display:flex;align-items:stretch;gap:6px;margin-top:4px;padding:6px 8px;background:var(--panel,#16181d);border-top:1px solid var(--line,#262a32);overflow-x:auto;min-height:150px}',
    '.se-chain{display:flex;align-items:stretch;gap:6px;flex:1 1 auto;min-width:0;overflow-x:auto}',
    '.se-dev{display:flex;flex-direction:column;flex:0 0 auto;border:1px solid var(--line,#262a32);border-radius:4px;background:var(--panel-raised,#1d2027);min-width:0}',
    '.se-dev[data-fam]{border-top:3px solid var(--fam-ink,var(--line,#262a32))}',
    '.se-dtitle{display:flex;align-items:center;gap:6px;height:22px;padding:0 8px;font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--dim,#8a8f99);cursor:default;user-select:none}',
    '.se-dbody{padding:4px 6px 6px}',
    '.se-dbar{display:flex;justify-content:flex-end;padding:4px 6px 0}',
    '.se-dbar .se-insbtn{min-width:22px;padding:0 6px}',
    '.se-insadd{justify-content:center;padding:6px}',
    '.se-pin{display:flex;align-items:stretch;gap:6px;flex:0 0 auto;padding-left:8px;border-left:1px solid var(--line,#262a32)}',
    '.se-pgroup{display:flex;flex-direction:column;gap:4px;min-width:0}',
    '.se-pchips{display:flex;flex-wrap:wrap;gap:4px}',
    '.se-pchip{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border:1px solid var(--line,#262a32);border-radius:3px;background:var(--panel-raised,#1d2027);color:var(--fam-ink,var(--fg,#e6e8ec));font:inherit;font-size:11px;cursor:pointer}',
    '.se-pchip[aria-pressed="true"]{outline:1px solid var(--fam-ink,var(--fg,#e6e8ec))}',
    '.se-popen{display:flex;flex-direction:column;gap:4px}',
    '.se-vars{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}',
    '.se-prog{display:flex;gap:4px;margin-top:6px;flex-wrap:wrap}',
    '.se-prog span{padding:2px 6px;border:1px solid var(--line,#262a32);border-radius:3px;color:var(--dim,#8a8f99)}',
    '.se-prog span.now{color:var(--fg,#e6e8ec);border-color:var(--fam-ink,var(--fg,#e6e8ec))}',
    '.se-roll{display:grid;grid-template-columns:repeat(16,1fr);gap:1px;height:48px;min-width:240px;margin-top:6px}',
    '.se-roll>div{position:relative;background:var(--panel,#16181d)}',
    '.se-roll>div>i{position:absolute;left:0;right:0;height:4px;background:var(--fam-ink,var(--on,#e6e8ec))}',
    '.se-empty{color:var(--dim,#8a8f99);padding:6px}',
    '.se-start{display:flex;flex-direction:column;align-items:flex-start;gap:8px;margin:24px auto;padding:20px 24px;max-width:560px;border:1px dashed var(--line,#262a32);border-radius:6px;background:var(--panel,#16181d)}',
    '.se-start-t{font-size:14px;color:var(--fg,#e6e8ec)}',
    '.se-start-s{color:var(--dim,#8a8f99)}',
    '.se-start-b{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}',
    '.se-start-btn{height:30px;padding:0 12px;font-size:12px}',
    '.se-thead{display:grid;grid-template-columns:var(--se-left) minmax(0,1fr);align-items:center;background:var(--panel,#16181d);border-top:1px solid var(--line,#262a32);min-height:28px}',
    '.se-thl{display:flex;align-items:center;gap:8px;padding:0 8px;min-width:0}',
    '.se-thl .lbl{color:var(--dim,#8a8f99);font-size:10px;letter-spacing:.1em}',
    '.se-status{color:var(--dim,#8a8f99);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;min-width:0}',
    '.se-thr{padding:0 8px;color:var(--dim,#8a8f99);font-size:10px;opacity:.7}',
    '.se-body.se-drop{outline:2px dashed var(--fam-ink,var(--on,#e6e8ec));outline-offset:-2px;background:var(--panel-raised,#1d2027)}',
    '.se-menu{position:fixed;z-index:100000;min-width:200px;display:flex;flex-direction:column;padding:4px;background:var(--panel-raised,#1d2027);border:1px solid var(--line,#262a32);border-radius:4px;box-shadow:0 4px 16px rgba(0,0,0,.4)}',
    '.se-menu{max-height:70vh;overflow-y:auto}',
    '.se-menuitem{height:28px;padding:0 10px;border:0;background:transparent;color:var(--fg,#e6e8ec);font:inherit;text-align:left;cursor:pointer;border-radius:3px}',
    '.se-menuitem:hover,.se-menuitem:focus{background:var(--line,#262a32)}',
    '.se-menuitem[disabled]{opacity:.4;cursor:default}',
    '.se-fallback-steps{display:grid;grid-template-columns:repeat(16,minmax(10px,1fr));gap:2px;width:100%}',
    '.se-fallback-steps button{height:20px;min-width:10px;padding:0;border:1px solid var(--line,#262a32);background:var(--panel,#16181d);cursor:pointer}',
    '.se-fallback-steps button.on{background:var(--fam-ink,var(--on,#e6e8ec))}'
  ].join('\n');

  function injectStyle() {
    try {
      if (!doc || !doc.head || !doc.getElementById) return;
      if (doc.getElementById('se-style')) return;
      var s = doc.createElement('style');
      s.id = 'se-style';
      s.textContent = CSS;
      doc.head.appendChild(s);
    } catch (e) { /* styling is optional in non-browser checks */ }
  }

  // ------------------------------------------------------------------ document helpers
  function sectionStarts(secs) {
    var out = [], bar = 0, i;
    for (i = 0; i < secs.length; i++) { out.push(bar); bar += secs[i].bars | 0; }
    return { starts: out, total: bar };
  }
  function findTrack(d, name) {
    for (var i = 0; i < d.tracks.length; i++) if (d.tracks[i].name === name) return d.tracks[i];
    return null;
  }
  function variantName(sec, name) {
    var p = sec && sec.play && sec.play[name];
    if (p === true) return 'A';
    return p || null;
  }
  // the model names on the hardware-style panels, for the engine types that have one
  var MODEL_NAME = { tb303: 'RC-303', modeld: 'RC-D', juno: 'RC-106' };
  function isSamplerTrack(t) { return !!t && (t.type === 'sampler' || t.inst === 'sampler'); }
  function stripExt(n) { return String(n || '').replace(/\.[A-Za-z0-9]{1,5}$/, ''); }
  function famOf(name) { return FAMILY[name] || 'keys'; }
  function groupsFor(d) {
    // the four fixed groups, filtered to tracks the document has; any extra track lands in OTHER
    var known = {}, out = [], g, i, j, tn;
    for (i = 0; i < GROUPS.length; i++) {
      g = { id: GROUPS[i].id, label: GROUPS[i].label, tracks: [] };
      for (j = 0; j < GROUPS[i].tracks.length; j++) {
        tn = GROUPS[i].tracks[j];
        if (findTrack(d, tn)) { g.tracks.push(tn); known[tn] = true; }
      }
      out.push(g);
    }
    for (i = 0; i < d.tracks.length; i++) if (!known[d.tracks[i].name]) {
      // an added track (a sampler) goes under the group of its family; samplers default to drums
      var fam = d.tracks[i].family || (isSamplerTrack(d.tracks[i]) ? 'drums' : 'keys');
      out[has(FAM_GROUP, fam) ? FAM_GROUP[fam] : 2].tracks.push(d.tracks[i].name);
    }
    return out;
  }

  // ------------------------------------------------------------------ mount
  function mount(el, host) {
    injectStyle();
    var disposed = false;
    var S = {
      sel: null, collapsed: {}, openChips: {}, loopName: null,
      muted: {}, soloed: {},
      rows: {}, rowOrder: [], cells: [], secCount: 0,
      starts: [], total: 0, curSec: -1, lastPh: '', lastBodyPh: '',
      ovSegs: [], ovWin: null, ovPh: null, ruPh: null, bodyPh: null, blocks: [], brace: null, loopBtn: null,
      dev: null, devices: [], docRev: 0, drag: null, addChain: Promise.resolve(), statusText: '', statusEl: null, menu: null, menuOff: null, menuBtn: null, dragDepth: 0
    };

    var rootEl = make('div', 'se');
    var tracksEl = make('div', 'se-tracks');
    var inner = make('div', 'se-inner');
    tracksEl.appendChild(inner);
    rootEl.appendChild(tracksEl);
    var splitEl = splitter();
    rootEl.appendChild(splitEl);
    S.devRowEl = make('div', 'se-devrow'); attr(S.devRowEl, 'aria-label', 'Device row');
    rootEl.appendChild(S.devRowEl);
    el.appendChild(rootEl);

    // ---------------------------------------------------------------- the bar between the track list and the device row
    // drag it (or focus it and press the up and down arrows) to share the height; double-click puts it back at 40 %.
    // The share is kept per browser (hv.se.devh).
    function setDevShare(f, keep) {
      f = Math.max(0.15, Math.min(0.8, +f || 0.4));
      S.devShare = f;
      safe(function () { rootEl.style.setProperty('--se-dev-h', pct(f)); });
      attr(splitEl, 'aria-valuenow', Math.round(f * 100));
      if (keep) safe(function () { root.localStorage.setItem('hv.se.devh', String(Math.round(f * 1000) / 1000)); });
    }
    function splitter() {
      var b = make('div', 'se-split');
      attr(b, 'role', 'separator'); attr(b, 'aria-orientation', 'horizontal'); attr(b, 'tabindex', '0');
      attr(b, 'aria-label', 'Height of the device row'); attr(b, 'aria-valuemin', 15); attr(b, 'aria-valuemax', 80);
      attr(b, 'title', 'Drag to share the height between the tracks and the devices (double-click: back to 40 %)');
      var drag = null;
      function at(e) {
        var r = safe(function () { return rootEl.getBoundingClientRect(); }, null);
        if (!r || !(r.height > 0)) return;
        setDevShare((r.bottom - e.clientY) / r.height, false);
      }
      on(b, 'pointerdown', function (e) {
        drag = true; toggleClass(b, 'drag', true);
        safe(function () { b.setPointerCapture(e.pointerId); });
        if (e.preventDefault) e.preventDefault();
      });
      on(b, 'pointermove', function (e) { if (drag) at(e); });
      var end = function () { if (!drag) return; drag = null; toggleClass(b, 'drag', false); setDevShare(S.devShare, true); };
      on(b, 'pointerup', end); on(b, 'pointercancel', end); on(b, 'lostpointercapture', end);
      on(b, 'dblclick', function () { setDevShare(0.4, true); });
      on(b, 'keydown', function (e) {
        var k = e && e.key, d = k === 'ArrowUp' ? 0.05 : k === 'ArrowDown' ? -0.05 : 0;
        if (!d) return;
        if (e.preventDefault) e.preventDefault();
        setDevShare((S.devShare || 0.4) + d, true);
      });
      return b;
    }
    setDevShare(+safe(function () { return root.localStorage.getItem('hv.se.devh'); }, null) || 0.4, false);

    // ---------------------------------------------------------------- host access
    function document_() { return host.document(); }
    function pos_() { return safe(function () { return host.transport.pos(); }, null) || { step: 0, bar: 0, section: 0, barInSection: 0 }; }
    function isPlaying() {
      var p = host.transport && host.transport.playing;
      return isFn(p) ? !!safe(p, false) : !!p;
    }
    function curIndex(p, secs) {
      var i = p && p.section;
      if (typeof i === 'number' && i >= 0 && i < secs.length) return i;
      if (p && p.sectionName) for (var k = 0; k < secs.length; k++) if (secs[k].name === p.sectionName) return k;
      return 0;
    }
    function barInSec(p, si) {
      if (p && typeof p.barInSection === 'number') return p.barInSection;
      return Math.max(0, ((p && p.bar) || 0) - (S.starts[si] || 0));
    }
    // cheap signature of what viewOf would return, so update() builds cell arrays only when something changed
    function viewSig(d, name, si, p) {
      var vn = variantName(d.sections[si], name), tr = findTrack(d, name), v = tr && vn ? tr.variants[vn] : null;
      if (!v) return si + ':' + vn + ':none';
      return si + ':' + vn + ':' + (barInSec(p, si) % Math.max(1, v.bars)) + ':' + S.docRev;
    }
    // cells (16) of the track's variant for the bar of the current section; null variant when the section does not play it
    function viewOf(d, name, si, p) {
      var sec = d.sections[si], tr = findTrack(d, name), vn = variantName(sec, name), v = tr && vn ? tr.variants[vn] : null, cells = [], i;
      if (!v) { for (i = 0; i < STEPS; i++) cells.push(null); return { variant: vn, v: null, bar: 0, cells: cells, sig: si + ':' + vn + ':none' }; }
      var bar = barInSec(p, si) % Math.max(1, v.bars);
      for (i = 0; i < STEPS; i++) cells.push(v.cells[bar * STEPS + i] || null);
      return { variant: vn, v: v, bar: bar, cells: cells, sig: si + ':' + vn + ':' + bar + ':' + S.docRev };
    }

    // ---------------------------------------------------------------- edits
    function editStep(name, i, patchFn) {
      var d = document_(), p = pos_(), si = curIndex(p, d.sections), vw = viewOf(d, name, si, p), secName = d.sections[si].name;
      var ed = host.editor(), start = null;
      if (!ed) return;
      var fresh = false;
      if (!vw.v) {
        // the section does not play this track (C1 finding 1: the click used to do nothing for a track with no variant):
        // the click gives the section an empty pattern and sets the step, as one undo step, and says so. An empty
        // pattern no section plays (a fresh sampler's A) is reused; otherwise a new one takes a free letter.
        var tr = findTrack(d, name);
        if (!tr) return;
        start = emptyUnplayed(d, tr) || freeLetter(d, tr);
        if (!start) { setStatus('No free pattern letter left for ' + name + '.'); return; }
        fresh = !has(tr.variants, start);
        vw = { v: null, bar: 0, cells: [] };
      }
      var patch = patchFn(vw.cells[i]);
      var run = function (e) {
        if (start) {
          if (fresh) e.setStep(name, start, 0, null);          // creates the one-bar empty pattern
          e.setPlay(secName, name, start);
        }
        return e.setStepInSection(secName, name, vw.bar * STEPS + i, patch);
      };
      if (isFn(ed.group)) ed.group(run); else run(ed);
      host.commit();
      if (start) setStatus('New pattern ' + start + ' for ' + name + ' in ' + secName + '.');
    }
    // a variant of tr with no set cell that no section plays, or null
    function emptyUnplayed(d, tr) {
      var used = {}, ks = Object.keys(tr.variants || {}).sort(), i, j;
      d.sections.forEach(function (sec) { var pl = sec.play && sec.play[tr.name]; if (pl === true) pl = 'A'; if (typeof pl === 'string') used[pl] = true; });
      for (i = 0; i < ks.length; i++) {
        if (used[ks[i]]) continue;
        var cells = tr.variants[ks[i]].cells || [], empty = true;
        for (j = 0; j < cells.length; j++) if (cells[j]) { empty = false; break; }
        if (empty) return ks[i];
      }
      return null;
    }
    // a letter that is neither a variant of tr nor named by a section for it (a section naming a missing variant would
    // start playing the new pattern without being asked)
    function freeLetter(d, tr) {
      var L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', named = {}, i;
      d.sections.forEach(function (sec) { var pl = sec.play && sec.play[tr.name]; if (typeof pl === 'string') named[pl] = true; });
      for (i = 0; i < L.length; i++) if (!has(tr.variants || {}, L.charAt(i)) && !named[L.charAt(i)]) return L.charAt(i);
      return null;
    }
    function toggleStep(name, i) {
      editStep(name, i, function (cell) { return cell ? null : { vel: DEFAULT_VEL }; });
    }
    // A velocity drag is previewed locally (the step widget redraws, the document is untouched) and committed once at the
    // end, inside ed.group, so one gesture is one undo entry and one 'document' event. The gesture's section and bar are
    // fixed when it starts. The end signal is the widget's phase argument ('start' | 'move' | 'end') when it passes one,
    // else a pointerup / pointercancel on the widget element. A keyboard edit (no pointer down, no phase) commits at once.
    function dragStep(name, i, vel, phase, w) {
      var v = Math.max(0.05, Math.min(1, +vel || DEFAULT_VEL));
      var g = S.drag;
      if (g && (g.name !== name || g.i !== i)) endDrag(true);     // a stale gesture on another step: finish it first
      if (phase === 'end') {
        if (S.drag) { S.drag.vel = v; endDrag(true); } else commitVel(name, i, v, null);
        return;
      }
      var pointer = phase === 'start' || phase === 'move' || (w && w.down);
      if (!pointer) { commitVel(name, i, v, null); return; }
      if (!S.drag) {
        var d = document_(), p = pos_(), si = curIndex(p, d.sections), vw = viewOf(d, name, si, p);
        if (!vw.v) return;
        S.drag = { name: name, i: i, vel: v, sec: d.sections[si].name, bar: vw.bar, cells: vw.cells.slice(), widget: w || null };
      }
      S.drag.vel = v;
      var base = S.drag.cells[i], pv = S.drag.cells.slice(), k;
      pv[i] = {}; if (base) for (k in base) if (has(base, k)) pv[i][k] = base[k];
      pv[i].vel = v;
      if (S.drag.widget && isFn(S.drag.widget.set)) S.drag.widget.set(pv);
      var row = S.rows[name]; if (row && row.steps !== S.drag.widget && row.steps && isFn(row.steps.set)) row.steps.set(pv);
      if (S.dev && S.dev.pat && S.dev.pat.name === name && S.dev.pat.steps && S.dev.pat.steps !== S.drag.widget) S.dev.pat.steps.set(pv);
    }
    function endDrag(commit) {
      var g = S.drag; S.drag = null;
      if (!g) return;
      if (commit) commitVel(g.name, g.i, g.vel, g);
      else { var row = S.rows[g.name]; if (row) row.sig = ''; if (S.dev && S.dev.pat) S.dev.pat.sig = ''; }
    }
    function commitVel(name, i, v, g) {
      var d = document_(), p = pos_(), si = curIndex(p, d.sections), secName = g ? g.sec : d.sections[si].name, bar = g ? g.bar : null;
      if (bar == null) { var vw = viewOf(d, name, si, p); if (!vw.v) return; bar = vw.bar; }
      var ed = host.editor();
      if (!ed) return;
      var run = function (e) { return e.setStepInSection(secName, name, bar * STEPS + i, { vel: v }); };
      if (isFn(ed.group)) ed.group(run); else run(ed);
      host.commit();
    }
    function setPlay(name, letter) {
      var d = document_(), p = pos_(), si = curIndex(p, d.sections), ed = host.editor();
      if (!ed) return;
      ed.setPlay(d.sections[si].name, name, letter);
      host.commit();
    }

    // step widget with a plain-button fallback when Widgets.steps is missing
    function stepsWidget(name, ink) {
      var api = { el: null, set: null };
      if (root.Widgets && isFn(root.Widgets.steps)) {
        var tracker = { down: false }, wref = { w: null };
        var w = safe(function () {
          return root.Widgets.steps({ count: STEPS, cells: [], ink: ink,
            onToggle: function (i) { toggleStep(name, i); },
            onDrag: function (i, vel, phase) { dragStep(name, i, vel, phase, wref.w); } });
        }, null);
        if (w && w.el) {
          wref.w = tracker; tracker.set = w.set;
          // pointer state for widgets that give no phase: down on pointerdown, the gesture ends on pointerup / cancel
          on(w.el, 'pointerdown', function () { tracker.down = true; });
          var up = function () { tracker.down = false; if (S.drag && S.drag.widget === tracker) endDrag(true); };
          on(w.el, 'pointerup', up); on(w.el, 'pointercancel', up);
          return w;
        }
      }
      var wrap = make('div', 'se-fallback-steps'), btns = [], i;
      for (i = 0; i < STEPS; i++) (function (k) {
        var b = make('button'); attr(b, 'aria-label', 'step ' + (k + 1));
        on(b, 'click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); toggleStep(name, k); });
        btns.push(b); wrap.appendChild(b);
      })(i);
      api.el = wrap;
      api.set = function (cells) { for (var k = 0; k < STEPS; k++) toggleClass(btns[k], 'on', !!(cells && cells[k])); };
      return api;
    }

    // ---------------------------------------------------------------- mute / solo (defensive: host.mute / host.solo may be missing)
    function applyEmulatedMutes() {
      var any = false, n;
      for (n in S.soloed) if (has(S.soloed, n) && S.soloed[n]) any = true;
      for (var i = 0; i < S.rowOrder.length; i++) {
        n = S.rowOrder[i];
        safe(function () { host.setParam(n + '.mute', (S.muted[n] || (any && !S.soloed[n])) ? 1 : 0); });
      }
    }
    function doMute(name) {
      // toggle what the engine has: a track can start muted from the saved song (doc track muted: true, ruling 11)
      var cur = !!S.muted[name];
      if (isFn(host.mute) && isFn(host.getParam)) cur = !!safe(function () { return host.getParam(name + '.mute'); });
      S.muted[name] = !cur;
      if (isFn(host.mute)) safe(function () { host.mute(name, S.muted[name]); });
      else applyEmulatedMutes();
      syncMS();
    }
    function doSolo(name) {
      S.soloed[name] = !S.soloed[name];
      if (isFn(host.solo)) safe(function () { host.solo(name, S.soloed[name]); });
      else applyEmulatedMutes();
      syncMS();
    }
    // the Host moves a track's mute itself when the saved mute changes (undo or redo of M on a track that carried it,
    // ruling 11): it says so with a 'param' event, source 'document'; the M button follows (D1, 10 December)
    function onMuteParam(e) {
      if (disposed || !e || e.source !== 'document' || !/\.mute$/.test(String(e.path || ''))) return;
      var n = String(e.path).slice(0, -5);
      if (!has(S.rows, n)) return;
      S.muted[n] = !!e.value;
      syncMS();
    }
    if (isFn(host.on)) safe(function () { host.on('param', onMuteParam); });
    function syncMS() {
      for (var n in S.rows) if (has(S.rows, n)) {
        attr(S.rows[n].mBtn, 'aria-pressed', !!S.muted[n]);
        attr(S.rows[n].sBtn, 'aria-pressed', !!S.soloed[n]);
      }
    }

    // ---------------------------------------------------------------- build: overview, ruler, rows
    function glyphChip(name) {
      var holder = make('span', 'se-chip'), dev = safe(function () { return host.device('track:' + name); }, null), f = null;
      if (dev && root.Faces && isFn(root.Faces.render)) f = safe(function () { return root.Faces.render(dev, 'chip', host); }, null);
      if (f && f.el) { holder.appendChild(f.el); return { el: holder, face: f }; }
      holder.textContent = name.charAt(0).toUpperCase();
      return { el: holder, face: null };
    }
    function meterWidget() {
      if (root.Widgets && isFn(root.Widgets.meter)) {
        var w = safe(function () { return root.Widgets.meter({ orientation: 'h', size: 'chip' }); }, null);
        if (w && w.el && isFn(w.set)) return { el: w.el, set: function (v) { w.set(v); } };
      }
      var box = make('div', 'se-meter'), fill = make('i');
      box.appendChild(fill);
      return { el: box, set: function (v) { fill.style.width = pct(Math.max(0, Math.min(1, v || 0))); } };
    }
    function areaCols(secs) {
      var cols = [];
      for (var i = 0; i < secs.length; i++) cols.push('minmax(0,' + Math.max(1, secs[i].bars | 0) + 'fr)');
      return cols.join(' ');
    }
    function secRamps(sec, trackName) {
      var out = [], r = sec.ramp || [];
      for (var i = 0; i < r.length; i++) if (r[i].param && (trackName == null ? r[i].param.indexOf('.') < 0 || !findTrack(S.doc, r[i].param.split('.')[0]) : r[i].param.split('.')[0] === trackName)) out.push(r[i].param);
      return out;
    }

    function jumpTo(ref) { safe(function () { host.transport.jump(ref); }); }
    function loopTo(ref) { safe(function () { host.transport.loop(ref); }); }

    function buildOverview(d) {
      var band = make('div', 'se-band se-ov'), l = make('div', 'se-bandl', 'OVERVIEW'), area = make('div', 'se-area');
      area.style.gridTemplateColumns = areaCols(d.sections);
      S.ovSegs = [];
      d.sections.forEach(function (sec, i) {
        var seg = make('div', 'se-seg'); attr(seg, 'title', sec.name + ' ' + sec.bars + ' bars');
        area.appendChild(seg); S.ovSegs.push(seg);
      });
      S.ovWin = make('div', 'se-win'); area.appendChild(S.ovWin);
      S.ovPh = make('div', 'se-ph'); area.appendChild(S.ovPh);
      on(area, 'click', function (e) {
        var r = area.getBoundingClientRect ? area.getBoundingClientRect() : null;
        if (!r || !r.width || !e) return;
        var bar = ((e.clientX - r.left) / r.width) * S.total, i;
        for (i = S.starts.length - 1; i >= 0; i--) if (bar >= S.starts[i]) break;
        if (i >= 0) jumpTo(d.sections[i].name);
      });
      band.appendChild(l); band.appendChild(area);
      return band;
    }
    function buildRuler(d) {
      var band = make('div', 'se-band se-ruler'), l = make('div', 'se-bandl'), area = make('div', 'se-area');
      var lb = make('button', 'se-btn', 'Loop'); attr(lb, 'aria-pressed', !!S.loopName); attr(lb, 'aria-label', 'Loop the current section');
      on(lb, 'click', function () {
        var dd = document_(), si = curIndex(pos_(), dd.sections);
        S.loopName = S.loopName ? null : dd.sections[si].name;
        loopTo(S.loopName);
        syncLoop();
      });
      S.loopBtn = lb;
      l.appendChild(make('span', null, 'SECTIONS')); l.appendChild(lb);
      area.style.gridTemplateColumns = areaCols(d.sections);
      S.blocks = [];
      d.sections.forEach(function (sec, i) {
        var ramps = secRamps(sec, null);
        var b = make('button', 'se-blk'); attr(b, 'type', 'button');
        b.appendChild(doc.createTextNode(sec.name + (ramps.length ? ' ~' : '')));
        b.appendChild(make('small', null, String(sec.bars)));
        attr(b, 'title', sec.name + ', ' + sec.bars + ' bars, from bar ' + (S.starts[i] + 1) + (ramps.length ? ', ramps: ' + ramps.join(', ') : '') + '. Click to jump, double-click to loop.');
        on(b, 'click', function () { jumpTo(sec.name); });
        on(b, 'dblclick', function () { S.loopName = (S.loopName === sec.name) ? null : sec.name; loopTo(S.loopName); syncLoop(); });
        area.appendChild(b); S.blocks.push(b);
      });
      S.brace = make('div', 'se-brace'); area.appendChild(S.brace);
      S.ruPh = make('div', 'se-ph'); area.appendChild(S.ruPh);
      band.appendChild(l); band.appendChild(area);
      return band;
    }
    function syncLoop() {
      if (S.loopBtn) attr(S.loopBtn, 'aria-pressed', !!S.loopName);
      if (!S.brace) return;
      var i = -1, d = S.doc;
      if (S.loopName) for (var k = 0; k < d.sections.length; k++) if (d.sections[k].name === S.loopName) i = k;
      if (i < 0 || !S.total) { S.brace.style.display = 'none'; return; }
      S.brace.style.display = 'block';
      S.brace.style.left = pct(S.starts[i] / S.total);
      S.brace.style.width = pct((d.sections[i].bars | 0) / S.total);
    }

    // ---- audio tracks on the timeline: each clip's waveform at its bars (Selector round, the coordinator)
    function audioClips(name) {
      var dd = isFn(host.document) ? safe(function () { return host.document(); }, null) : null, ts = (dd && dd.tracks) || [];
      for (var i = 0; i < ts.length; i++) if (ts[i] && ts[i].name === name) return (ts[i].type === 'audio' || ts[i].inst === 'audio') ? (ts[i].clips || []) : null;
      return null;
    }
    var PEAK_BLOCK = 256, peakStore = [];              // [{buf, mins, maxs, nb, sr}] for the buffers drawn; a few stems
    function peaksFor(buf) {
      var i;
      for (i = 0; i < peakStore.length; i++) if (peakStore[i].buf === buf) return peakStore[i];
      var n = buf.length | 0, ch = Math.max(1, buf.numberOfChannels | 0), nb = Math.ceil(n / PEAK_BLOCK) || 1;
      var mins = new Float32Array(nb), maxs = new Float32Array(nb), c, b, data, lo, hi, end, x;
      for (c = 0; c < ch; c++) {
        data = safe(function () { return buf.getChannelData(c); }, null);
        if (!data) continue;
        for (b = 0; b < nb; b++) {
          lo = mins[b]; hi = maxs[b]; end = Math.min(n, (b + 1) * PEAK_BLOCK);
          for (i = b * PEAK_BLOCK; i < end; i++) { x = data[i]; if (x < lo) lo = x; if (x > hi) hi = x; }
          mins[b] = lo; maxs[b] = hi;
        }
      }
      var P = { buf: buf, mins: mins, maxs: maxs, nb: nb, sr: buf.sampleRate || 44100 };
      peakStore.push(P); if (peakStore.length > 24) peakStore.shift();
      return P;
    }
    function drawClips(r) {
      var cv = r.clipCv, area = r.clipArea;
      if (!cv || !area || !isFn(cv.getContext)) return;
      var w = area.clientWidth | 0, h = area.clientHeight | 0;
      if (w < 2 || h < 2) return;
      var clips = audioClips(r.name) || [], dpr = root.devicePixelRatio || 1, total = S.total || 1;
      var bpm = (isFn(host.bpm) ? safe(function () { return host.bpm(); }, 0) : 0) || (S.doc && S.doc.bpm) || 120;
      var bufs = clips.map(function (c) { return isFn(host.buffer) ? safe(function () { return host.buffer(c.audio); }, null) : null; });
      var key = [w, h, dpr, total, bpm, JSON.stringify(clips), bufs.map(function (b) { return b ? b.length : 0; }).join(',')].join('|');
      if (key === r.clipKey) return;
      r.clipKey = key;
      var ctx = safe(function () { return cv.getContext('2d'); }, null);
      if (!ctx) return;
      var W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
      if (cv.width !== W) cv.width = W;
      if (cv.height !== H) cv.height = H;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
      var cs = isFn(root.getComputedStyle) ? safe(function () { return root.getComputedStyle(r.el); }, null) : null;
      var ink = (cs && String(cs.getPropertyValue('--fam-ink') || '').trim()) || (cs && cs.color) || '#e6e8ec';
      var spb = 240 / Math.max(1, bpm), mid = H / 2, amp = (H / 2 - dpr) * 0.94;
      clips.forEach(function (c, ci) {
        var buf = bufs[ci], dur = buf ? (buf.duration || buf.length / (buf.sampleRate || 44100)) : 0;
        var len = c.length > 0 ? c.length : Math.max(0, dur - (c.offset || 0));
        var x0 = Math.max(0, Math.floor((c.bar / total) * W)), x1 = Math.min(W, Math.ceil(((c.bar + len / spb) / total) * W));
        if (!buf) x1 = Math.min(W, Math.max(x1, x0 + Math.round(8 * dpr)));
        if (x1 <= x0) return;
        ctx.globalAlpha = 0.14; ctx.fillStyle = ink; ctx.fillRect(x0, 1, x1 - x0, H - 2);          // the clip's extent
        ctx.globalAlpha = 1;
        if (!buf) return;                                                                           // file not loaded: the empty box
        var P = peaksFor(buf), g = typeof c.gain === 'number' ? c.gain : 1, x, t0, t1, i0, i1, lo, hi, k;
        for (x = x0; x < x1; x++) {
          t0 = (c.offset || 0) + ((x / W) * total - c.bar) * spb; t1 = (c.offset || 0) + (((x + 1) / W) * total - c.bar) * spb;
          if (t1 <= 0 || t0 >= dur) continue;
          i0 = Math.max(0, Math.floor(t0 * P.sr / PEAK_BLOCK)); i1 = Math.min(P.nb, Math.max(i0 + 1, Math.ceil(t1 * P.sr / PEAK_BLOCK)));
          lo = 0; hi = 0;
          for (k = i0; k < i1; k++) { if (P.mins[k] < lo) lo = P.mins[k]; if (P.maxs[k] > hi) hi = P.maxs[k]; }
          lo = Math.max(-1, lo * g); hi = Math.min(1, hi * g);
          ctx.fillRect(x, mid - hi * amp, 1, Math.max(1, (hi - lo) * amp));
        }
      });
    }
    function buildRow(d, name) {
      var fam = (S.devices.filter(function (x) { return x.id === 'track:' + name; })[0] || {}).family || famOf(name);
      var row = make('div', 'se-row'); attr(row, 'data-fam', fam); attr(row, 'data-track', name); attr(row, 'tabindex', 0);
      attr(row, 'role', 'button'); attr(row, 'aria-label', 'Select track ' + name);
      var l = make('div', 'se-l');
      l.appendChild(make('div', 'se-rail'));
      var chip = glyphChip(name); l.appendChild(chip.el);
      if (chip.face) chip.el.style.gridColumn = 'span 2';   // the face chip already shows glyph + name
      else l.appendChild(make('span', 'se-name', name));
      var mBtn = make('button', 'se-btn mute', 'M'), sBtn = make('button', 'se-btn solo', 'S');
      attr(mBtn, 'aria-label', 'Mute ' + name); attr(sBtn, 'aria-label', 'Solo ' + name);
      // a track can start muted from the saved song (ruling 11): show M pressed before its first press
      if (S.muted[name] === undefined && isFn(host.mute) && isFn(host.getParam)) S.muted[name] = !!safe(function () { return host.getParam(name + '.mute'); });
      attr(mBtn, 'aria-pressed', !!S.muted[name]); attr(sBtn, 'aria-pressed', !!S.soloed[name]);
      on(mBtn, 'click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); doMute(name); });
      on(sBtn, 'click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); doSolo(name); });
      l.appendChild(mBtn); l.appendChild(sBtn);
      var m = meterWidget(); l.appendChild(m.el);
      var sw = stepsWidget(name, 'var(--fam-ink)');
      var stepsHost = make('div', 'se-steps'); stepsHost.appendChild(sw.el); l.appendChild(stepsHost);
      row.appendChild(l);

      var sc = make('div', 'se-sc');
      var cells = [], clipCv = null;
      // an audio track: its clips drawn as waveforms across the whole timeline (a clip sits on absolute bars, not in a section)
      if (audioClips(name)) {
        toggleClass(row, 'audio', true); toggleClass(sc, 'audio', true);
        clipCv = make('canvas', 'se-clipcv'); attr(clipCv, 'role', 'img'); attr(clipCv, 'aria-label', 'Audio clips of ' + name);
        sc.appendChild(clipCv);
        on(sc, 'click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); select(name); });
      } else sc.style.gridTemplateColumns = areaCols(d.sections);
      if (!clipCv) d.sections.forEach(function (sec, i) {
        var vn = variantName(sec, name), c = make('div', 'se-cell' + (vn ? '' : ' none'), vn || '·');
        var rp = secRamps(sec, name);
        if (rp.length) { toggleClass(c, 'ramp', true); attr(c, 'title', 'ramps: ' + rp.join(', ')); }
        on(c, 'click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); select(name); jumpTo(sec.name); });
        sc.appendChild(c); cells.push(c);
      });
      row.appendChild(sc);

      on(row, 'click', function () { select(name); });
      on(row, 'contextmenu', function (e) {      // a sampler row: "Remove track"
        if (!isRemovable(name)) return;
        if (e && e.preventDefault) e.preventDefault();
        select(name);
        openMenu([{ label: 'Remove track \u201c' + name + '\u201d', run: function () { removeSampler(name); } }], (e && e.clientX) || 0, (e && e.clientY) || 0, null);
      });
      on(row, 'keydown', function (e) {
        if (!e) return;
        if (e.key === 'Enter' || e.key === ' ') { select(name); if (e.preventDefault) e.preventDefault(); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          var i = S.rowOrder.indexOf(name) + (e.key === 'ArrowDown' ? 1 : -1);
          if (i >= 0 && i < S.rowOrder.length) { select(S.rowOrder[i]); if (e.preventDefault) e.preventDefault(); }
        }
      });
      S.rows[name] = { el: row, name: name, steps: sw, meter: m, cells: cells, mBtn: mBtn, sBtn: sBtn, sig: '', lastLevel: -1, chip: chip.face, clipCv: clipCv, clipArea: clipCv ? sc : null, clipKey: '' };
      S.rowOrder.push(name);
      return row;
    }

    function buildBody(d) {
      var body = make('div', 'se-body'), groups = groupsFor(d);
      S.rows = {}; S.rowOrder = [];
      groups.forEach(function (g) {
        if (!g.tracks.length) return;
        var head = make('div', 'se-ghead'), tg = make('button', 'se-gtoggle');
        attr(tg, 'aria-expanded', !S.collapsed[g.id]); attr(tg, 'aria-label', g.label + ' group');
        tg.textContent = (S.collapsed[g.id] ? '▸ ' : '▾ ') + g.label + '  (' + g.tracks.length + ')';
        head.appendChild(tg); head.appendChild(make('div', 'se-gstem', ''));      // the group's lane area (it used to say 'stem lane: empty', which misread an import's stem tracks)
        body.appendChild(head);
        var rowEls = [];
        g.tracks.forEach(function (tn) {
          var r = buildRow(d, tn); body.appendChild(r); rowEls.push(r);
          if (S.collapsed[g.id]) { r.hidden = true; attr(r, 'hidden', ''); }
        });
        on(tg, 'click', function () {
          S.collapsed[g.id] = !S.collapsed[g.id];
          attr(tg, 'aria-expanded', !S.collapsed[g.id]);
          tg.textContent = (S.collapsed[g.id] ? '▸ ' : '▾ ') + g.label + '  (' + g.tracks.length + ')';
          rowEls.forEach(function (r) {
            if (S.collapsed[g.id]) { r.hidden = true; attr(r, 'hidden', ''); }
            else { r.hidden = false; if (r.removeAttribute) r.removeAttribute('hidden'); }
          });
        });
      });
      var phw = make('div', 'se-phwrap'); S.bodyPh = make('div', 'se-ph'); phw.appendChild(S.bodyPh); body.appendChild(phw);
      return body;
    }

    // ---------------------------------------------------------------- device row
    function disposeDev() {
      if (!S.dev) return;
      for (var i = 0; i < S.dev.faces.length; i++) safe(function () { if (S.dev.faces[i] && isFn(S.dev.faces[i].dispose)) S.dev.faces[i].dispose(); });
      S.dev = null;
    }
    function openWindow(id) { if (root.Windows && isFn(root.Windows.open)) safe(function () { root.Windows.open(id, host); }); }
    // The face draws its own head (glyph + name); a double-click on that head opens the device window. If the face
    // could not render, a small title bar of ours stands in so the device is still reachable.
    function inHead(e, stop) {
      var n = e && e.target, k = 0;
      while (n && n !== stop && k++ < 8) {
        if (/(^|\s)(hv-head|hv-title|face-head|face-title)(\s|$)/.test(String(n.className || ''))) return true;
        n = n.parentNode;
      }
      return false;
    }
    function deviceBox(d, fam, head) {
      var box = make('div', 'se-dev'); attr(box, 'data-fam', fam || d.family || 'utility');
      if (head) box.appendChild(head);
      var b = make('div', 'se-dbody');
      box.appendChild(b);
      on(box, 'dblclick', function (e) { if (inHead(e, box)) openWindow(d.id); });
      return { box: box, body: b };
    }
    function renderFace(d, density, into, faces) {
      var f = null;
      if (root.Faces && isFn(root.Faces.render)) f = safe(function () { return root.Faces.render(d, density, host); }, null);
      if (f && f.el) { into.appendChild(f.el); faces.push(f); return f; }
      var t = make('div', 'se-dtitle', d.name || d.id); attr(t, 'title', 'Double-click to open in a window');
      on(t, 'dblclick', function () { openWindow(d.id); });
      into.appendChild(t);
      return null;
    }
    function orderedDevices(name) {
      var mine = S.devices.filter(function (x) { return x.track === name; }), out = [];
      var rank = { instrument: 0, insert: 1, sidechain: 2, channel: 3 };
      mine.forEach(function (x, i) { x._i = i; });
      mine.sort(function (a, b) { var ra = has(rank, a.kind) ? rank[a.kind] : 1, rb = has(rank, b.kind) ? rank[b.kind] : 1; return ra - rb || a._i - b._i; });
      for (var i = 0; i < mine.length; i++) if (has(rank, mine[i].kind)) out.push(mine[i]);
      return out;
    }

    function buildPattern(d, name, faces) {
      var tr = findTrack(d, name), fam = (S.devices.filter(function (x) { return x.id === 'track:' + name; })[0] || {}).family || famOf(name);
      var box = make('div', 'se-dev'); attr(box, 'data-fam', fam);
      var t = make('div', 'se-dtitle', 'PATTERN · ' + name); box.appendChild(t);
      var b = make('div', 'se-dbody'); box.appendChild(b);
      var pat = { box: box, name: name, kind: tr ? tr.kind : 'drum', steps: null, vars: make('div', 'se-vars'), varBtns: {}, prog: null, progEls: [], roll: null, rollEls: [], sig: '' };
      if (pat.kind !== 'melody') { pat.steps = stepsWidget(name, 'var(--fam-ink)'); b.appendChild(pat.steps.el); }
      else {
        pat.roll = make('div', 'se-roll');
        for (var i = 0; i < STEPS; i++) { var c = make('div'); pat.rollEls.push(c); pat.roll.appendChild(c); }
        b.appendChild(pat.roll);
      }
      if (pat.kind === 'chord') {
        pat.prog = make('div', 'se-prog');
        b.appendChild(pat.prog);
      }
      b.appendChild(pat.vars);
      var letters = tr ? Object.keys(tr.variants).sort() : [];
      letters.forEach(function (L) {
        var vb = make('button', 'se-btn', L); attr(vb, 'aria-label', 'Variant ' + L); attr(vb, 'aria-pressed', false);
        attr(vb, 'title', 'Play variant ' + L + ' in this section');
        on(vb, 'click', function () { setPlay(name, L); });
        pat.vars.appendChild(vb); pat.varBtns[L] = vb;
      });
      faces.push({ el: box, update: function () {}, dispose: function () {} });
      return pat;
    }

    function buildDeviceRow(d) {
      disposeDev();
      clear(S.devRowEl);
      if (!S.sel) return;
      var faces = [], chain = make('div', 'se-chain'), lastBeforeAdd = null;
      S.insCtl = {};
      var hasInserts = orderedDevices(S.sel).some(function (x) { return x.kind === 'insert'; });
      var pat = buildPattern(d, S.sel, faces);
      chain.appendChild(pat.box);
      orderedDevices(S.sel).forEach(function (dev) {
        var bar = null;
        // C1 finding 8: an instrument with a hardware-style panel gets a visible way to it (it was a double-click on
        // the face head, with only a tooltip to say so)
        var pk = dev.kind === 'instrument' && root.Panels && isFn(root.Panels.for) ? safe(function () { return root.Panels.for(dev, host); }, null) : null;
        if (pk && root.Windows && isFn(root.Windows.open)) {
          var ob = make('button', 'se-btn se-openpanel', 'Open panel');
          bar = make('div', 'se-dbar');
          attr(ob, 'type', 'button'); attr(ob, 'title', 'Open the ' + (MODEL_NAME[dev.inst || dev.type] || 'hardware-style') + ' panel in a window (or double-click the device head)');
          on(ob, 'click', function () { safe(function () { root.Windows.open(dev.id, host, { view: 'panel' }); }); });
          bar.appendChild(ob);
        }
        if (dev.kind === 'insert') bar = insertBar(d, dev, bar);
        var db = deviceBox(dev, dev.family, bar);
        renderFace(dev, 'face', db.body, faces);
        chain.appendChild(db.box);
        if (dev.kind === 'insert' || (dev.kind === 'instrument' && !hasInserts)) lastBeforeAdd = db.box;
      });
      // "+ Insert" after the last insert (after the instrument when there is none)
      var addBox = make('div', 'se-dev se-insadd'); attr(addBox, 'data-fam', 'utility');
      var addBtn = insBtn('+ Insert', 'Add an effect unit to ' + S.sel + ' (after its last insert)', 'add');
      attr(addBtn, 'aria-haspopup', 'menu'); attr(addBtn, 'aria-expanded', false);
      on(addBtn, 'click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        if (S.menu && S.menuBtn === addBtn) { closeMenu(); return; }
        menuAt(insertMenuItems(S.sel), addBtn);
      });
      addBox.appendChild(addBtn);
      if (lastBeforeAdd && lastBeforeAdd.parentNode === chain) {
        var at = chain.children.indexOf ? chain.children.indexOf(lastBeforeAdd) : -1, nxt = at >= 0 ? chain.children[at + 1] : lastBeforeAdd.nextSibling;
        if (nxt && isFn(chain.insertBefore)) chain.insertBefore(addBox, nxt); else chain.appendChild(addBox);
      } else chain.appendChild(addBox);
      S.devRowEl.appendChild(chain);

      var pin = make('div', 'se-pin');
      [{ label: 'RETURNS', kind: 'send' }, { label: 'MASTER', kind: 'master' }].forEach(function (grp) {
        var g = make('div', 'se-pgroup'); g.appendChild(make('div', 'se-dtitle', grp.label));
        var chips = make('div', 'se-pchips'), opened = make('div', 'se-popen');
        S.devices.filter(function (x) { return x.kind === grp.kind; }).forEach(function (dev) {
          var c = make('button', 'se-pchip'); attr(c, 'data-fam', dev.family || 'utility'); attr(c, 'aria-pressed', !!S.openChips[dev.id]);
          attr(c, 'title', 'Click to expand, double-click to open in a window');
          var f = null;
          if (root.Faces && isFn(root.Faces.render)) f = safe(function () { return root.Faces.render(dev, 'chip', host); }, null);
          if (f && f.el) { c.appendChild(f.el); faces.push(f); }      // the face chip already shows glyph + name
          else c.appendChild(doc.createTextNode(dev.name || dev.id));
          on(c, 'click', function () { S.openChips[dev.id] = !S.openChips[dev.id]; buildDeviceRow(document_()); });
          on(c, 'dblclick', function () { openWindow(dev.id); });
          chips.appendChild(c);
          // a master unit that is off until switched on (the true-peak stage, master:tp, ruling 15): an On button beside its chip
          if (grp.kind === 'master' && dev.spec && dev.spec.on && typeof dev.spec.on.value === 'boolean' && isFn(host.setParam)) {
            var isOn = !!safe(function () { return host.getParam(dev.pathPrefix + '.on'); }, false);
            var tb = make('button', 'se-btn se-insbtn', isOn ? 'On' : 'Off'); attr(tb, 'type', 'button'); attr(tb, 'aria-pressed', isOn);
            attr(tb, 'aria-label', 'True-peak stage after the master limiter: ' + (isOn ? 'on' : 'off') + '. Switch ' + (isOn ? 'off' : 'on'));
            attr(tb, 'title', 'The master\u2019s true-peak stage (after the limiter), saved with the song');
            S.insCtl['tp:' + dev.id] = tb;
            on(tb, 'click', function (e) {
              if (e && e.stopPropagation) e.stopPropagation();
              var now = !!safe(function () { return host.getParam(dev.pathPrefix + '.on'); }, false);
              safe(function () { host.setParam(dev.pathPrefix + '.on', !now); });
              S.refocus = 'tp:' + dev.id; buildDeviceRow(document_());
            });
            chips.appendChild(tb);
          }
          if (S.openChips[dev.id]) {
            var ob = deviceBox(dev, dev.family);
            renderFace(dev, 'strip', ob.body, faces);
            opened.appendChild(ob.box);
          }
        });
        g.appendChild(chips); g.appendChild(opened); pin.appendChild(g);
      });
      S.devRowEl.appendChild(pin);
      S.dev = { faces: faces, pat: pat };
      // keyboard: after an insert control rebuilt the row, focus comes back to the same control (or "+ Insert")
      // without scrolling to the button itself: the bar is right-aligned, so that would cut off the unit's title on the
      // left; the whole device box is brought into view instead
      if (S.refocus) {
        var rf = S.insCtl[S.refocus] || S.insCtl.add; S.refocus = null;
        if (rf && isFn(rf.focus)) safe(function () {
          rf.focus({ preventScroll: true });
          var bx = rf; for (var k = 0; bx && k < 6 && !/(^|\s)se-dev(\s|$)/.test(String(bx.className || '')); k++) bx = bx.parentNode;
          if (bx && isFn(bx.scrollIntoView)) bx.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        });
      }
    }

    // ---------------------------------------------------------------- inserts: add, move, remove, key (E1, ruling 12)
    // the unit name a document chain entry gets (as host.js entryName and Processors.chain name it)
    function entryUnit(e) {
      if (typeof e === 'string') return e;
      if (Object.prototype.toString.call(e) === '[object Array]') return (e[1] && e[1].name) || e[0];
      if (e && e.type) return e.name || e.type;
      return null;
    }
    function insertIndex(d, track, unit) {
      var tr = findTrack(d, track), ch = (tr && tr.chain) || [];
      for (var j = 0; j < ch.length; j++) if (entryUnit(ch[j]) === unit) return j;
      return -1;
    }
    function insertEntry(d, track, unit) { var tr = findTrack(d, track), j = insertIndex(d, track, unit); return j >= 0 ? tr.chain[j] : null; }
    // open a menu under a button of the device row; the row sits at the bottom of the window, so a menu that would run
    // off the bottom opens above the button instead (and is kept inside the window)
    function menuAt(items, b) {
      var rc = isFn(b.getBoundingClientRect) ? b.getBoundingClientRect() : { left: 0, top: 0, bottom: 0 };
      openMenu(items, rc.left || 0, (rc.bottom || 0) + 2, b);
      var m = S.menu, H = root.innerHeight, W = root.innerWidth;
      if (!m || !isFn(m.getBoundingClientRect) || !(H > 0)) return;
      var mr = m.getBoundingClientRect();
      if (mr.bottom > H - 4) m.style.top = Math.max(4, Math.round((rc.top || 0) - mr.height - 2)) + 'px';
      if (W > 0 && mr.right > W - 4) m.style.left = Math.max(4, Math.round(W - mr.width - 4)) + 'px';
    }
    function insBtn(label, tip, ctl) {
      var b = make('button', 'se-btn se-insbtn', label); attr(b, 'type', 'button'); attr(b, 'title', tip); attr(b, 'aria-label', tip);
      if (ctl) S.insCtl[ctl] = b;
      return b;
    }
    function insertTypes() {
      var P = root.Processors, all = (P && isFn(P.types)) ? safe(function () { return P.types(); }, []) || [] : [];
      return all.filter(function (t) { return t !== 'sidechain'; });
    }
    function insertMenuItems(track) {
      return insertTypes().map(function (t) {
        return { label: t, run: function () { S.refocus = 'add'; if (isFn(host.addInsert)) safe(function () { host.addInsert(track, t); }); } };
      });
    }
    function keyMenuItems(d, track, idx, cur) {
      var items = [{ label: (cur ? '' : '\u2713 ') + 'Self (its own input)', run: function () { S.refocus = 'key:' + idx; safe(function () { host.setKey(track, idx, null); }); } }];
      (d.tracks || []).forEach(function (t) {
        if (!t || t.name === track) return;
        items.push({ label: (cur === t.name ? '\u2713 ' : '') + t.name, run: function () { S.refocus = 'key:' + idx; safe(function () { host.setKey(track, idx, t.name); }); } });
      });
      return items;
    }
    // the bar on top of an insert: move left, move right, remove, and for a unit with a key input (comp) the Key menu
    function insertBar(d, dev, bar) {
      var track = dev.track || S.sel, idx = insertIndex(d, track, dev.name);
      if (idx < 0 || !isFn(host.removeInsert)) return bar;
      var tr = findTrack(d, track), n = (tr && tr.chain || []).length, e = insertEntry(d, track, dev.name), nm = dev.name || dev.type;
      bar = bar || make('div', 'se-dbar');
      attr(bar, 'role', 'toolbar'); attr(bar, 'aria-label', nm + ' insert on ' + track);
      var spec = root.Processors && isFn(root.Processors.spec) ? root.Processors.spec(dev.type) : null;
      if (spec && spec.extKey && isFn(host.setKey)) {
        var cur = e && typeof e === 'object' && !Array.isArray(e) ? (e.key || null) : (Array.isArray(e) && e[1] ? e[1].key || null : null);
        var kb = insBtn('Key: ' + (cur || 'Self'), 'Key input of ' + nm + ': ' + (cur ? 'the ' + cur + ' track, after its fader' : 'Self, its own input') + '. Choose a track', 'key:' + idx);
        attr(kb, 'aria-haspopup', 'menu'); attr(kb, 'aria-expanded', false);
        on(kb, 'click', function (ev) {
          if (ev && ev.stopPropagation) ev.stopPropagation();
          if (S.menu && S.menuBtn === kb) { closeMenu(); return; }
          menuAt(keyMenuItems(d, track, idx, cur), kb);
        });
        bar.appendChild(kb);
      }
      var left = insBtn('\u25c0', 'Move ' + nm + ' earlier in the chain', 'left:' + idx);
      var right = insBtn('\u25b6', 'Move ' + nm + ' later in the chain', 'right:' + idx);
      var del = insBtn('\u00d7', 'Remove ' + nm + ' from ' + track, 'del:' + idx);
      if (idx <= 0) { attr(left, 'disabled', ''); left.disabled = true; }
      if (idx >= n - 1) { attr(right, 'disabled', ''); right.disabled = true; }
      on(left, 'click', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); if (left.disabled) return; S.refocus = 'left:' + (idx - 1); safe(function () { host.moveInsert(track, idx, idx - 1); }); });
      on(right, 'click', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); if (right.disabled) return; S.refocus = 'right:' + (idx + 1); safe(function () { host.moveInsert(track, idx, idx + 1); }); });
      on(del, 'click', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); S.refocus = 'add'; safe(function () { host.removeInsert(track, idx); }); });
      bar.appendChild(left); bar.appendChild(right); bar.appendChild(del);
      return bar;
    }

    // ---------------------------------------------------------------- sampler tracks: drop, "+ track" menu, remove
    function setStatus(t) {
      S.statusText = String(t || '');
      if (S.statusEl) S.statusEl.textContent = S.statusText;
    }
    function nameOfSource(src) {
      var n = src && (src.name || (src.path && String(src.path).split(/[\\/]/).pop()));
      return String(n || 'sample');
    }
    function isAudioFile(f) { return !!f && (/^audio\//.test(String(f.type || '')) || AUDIO_EXT.test(String(f.name || ''))); }
    // add one sampler track per source (a File, or the shell's {name, path, bytes}), one after the other so the tracks
    // keep the drop order; the Host loads the audio, adds the track, commits and (given a File in Electron) records the path
    function addOne(src) {
      var nm = nameOfSource(src);
      if (!isFn(host.addSampler)) { setStatus('This host cannot add sampler tracks.'); return Promise.resolve(null); }
      setStatus('Adding ' + nm + '...');
      return Promise.resolve().then(function () {
        return host.addSampler(src, { name: stripExt(nm), family: 'drums', pattern: EMPTY_PATTERN });
      }).then(function (track) {
        setStatus('Added sampler track ' + track + '.');
        if (!disposed && track) select(track);
        return track;
      }, function (err) {
        setStatus('Could not add ' + nm + ': ' + ((err && err.message) || err));
        return null;
      });
    }
    function addFiles(list) {
      var out = [];
      for (var i = 0; i < list.length; i++) (function (src) {
        S.addChain = S.addChain.then(function () { return addOne(src); });
        out.push(S.addChain);
      })(list[i]);
      return Promise.all(out);
    }
    // ---- programs: several audio files or a folder -> one sampler track with an auto-mapped program; an .sfz -> imported program
    function enqueue(fn) { S.addChain = S.addChain.then(fn); return S.addChain; }
    function afterAdd(label, p) {
      return Promise.resolve().then(p).then(function (track) {
        setStatus('Added sampler track ' + track + ' (' + label + ').');
        if (!disposed && track) select(track);
        return track;
      }, function (err) {
        setStatus('Could not add ' + label + ': ' + ((err && err.message) || err));
        return null;
      });
    }
    function trackOpts(extra) {
      var o = { family: 'drums', pattern: EMPTY_PATTERN }, k;
      if (extra) for (k in extra) if (has(extra, k)) o[k] = extra[k];
      return o;
    }
    // audio items [{file, rel}]: a folder map {relativePath: File} when any path has a folder, else a plain file list
    function addMappedKit(audio, rootName) {
      if (!isFn(host.addSampler)) { setStatus('This host cannot add sampler tracks.'); return Promise.resolve(null); }
      var nested = audio.some(function (a) { return String(a.rel).indexOf('/') >= 0; }), src, k;
      if (nested) { src = {}; audio.forEach(function (a) { src[a.rel] = a.file; }); } else src = audio.map(function (a) { return a.file; });
      var label = (rootName || audio.length + ' files');
      setStatus('Mapping ' + label + '...');
      return afterAdd(label, function () { return host.addSampler(src, trackOpts(rootName ? { name: rootName } : null)); });
    }
    function importSfz(sfz, items) {
      if (!isFn(host.importProgram) || !isFn(host.addSampler)) { setStatus('This host cannot import SFZ programs.'); return Promise.resolve(null); }
      var files = {}, nm = nameOfSource(sfz.file);
      items.forEach(function (it) { if (it !== sfz) files[it.rel] = it.file; });
      setStatus('Importing ' + nm + '...');
      var warn = '';
      return afterAdd(nm, function () {
        return host.importProgram(sfz.file, { files: files, path: sfz.rel }).then(function (r) {
          var w = (r && r.warnings && r.warnings.length) || 0, m = (r && r.missing && r.missing.length) || 0;
          warn = (m ? m + ' sample(s) missing' : '') + (m && w ? ', ' : '') + (w ? w + ' warning(s)' : '');
          return host.addSampler(null, trackOpts({ program: r.id, name: stripExt(nm) }));
        });
      }).then(function (track) { if (track && warn) setStatus('Added sampler track ' + track + ' from ' + nm + ' (' + warn + ').'); return track; });
    }
    // items: [{file, rel}] from a drop or a picker; rootName: the dropped or picked folder's name, or null
    function handleItems(items, rootName) {
      var sfz = items.filter(function (it) { return /\.sfz$/i.test(it.rel); })[0];
      if (sfz) { enqueue(function () { return importSfz(sfz, items); }); return; }
      var audio = items.filter(function (it) { return isAudioFile(it.file); });
      if (!audio.length) { setStatus('No audio files in that drop.'); return; }
      if (audio.length < items.length) setStatus('Skipped ' + (items.length - audio.length) + ' file(s) that are not audio.');
      if (audio.length === 1 && !rootName) { addFiles([audio[0].file]); return; }       // one file: a plain sampler, as before
      enqueue(function () { return addMappedKit(audio, rootName); });
    }
    function readAllEntries(reader) {
      return new Promise(function (resolve) {
        var all = [];
        (function more() { reader.readEntries(function (b) { if (!b || !b.length) resolve(all); else { all = all.concat(Array.prototype.slice.call(b)); more(); } }, function () { resolve(all); }); })();
      });
    }
    function walkEntry(entry, out) {
      var rel = String(entry.fullPath || entry.name || '').replace(/^\/+/, '');
      if (entry.isFile) return new Promise(function (resolve) { entry.file(function (f) { out.push({ file: f, rel: rel || f.name }); resolve(); }, function () { resolve(); }); });
      if (entry.isDirectory) return readAllEntries(entry.createReader()).then(function (list) { return Promise.all(list.map(function (c) { return walkEntry(c, out); })); });
      return Promise.resolve();
    }
    // a drop: folders are walked through webkitGetAsEntry (taken now: the items die after the event); else the plain file list
    function collectDropped(dt) {
      var entries = [], items = dt.items, i, e, hasDir = false, tops = [];
      if (items && items.length) for (i = 0; i < items.length; i++) {
        e = (items[i] && isFn(items[i].webkitGetAsEntry)) ? items[i].webkitGetAsEntry() : null;
        if (e) { entries.push(e); if (e.isDirectory) { hasDir = true; tops.push(e); } }
      }
      if (!hasDir) return Promise.resolve({ items: Array.prototype.slice.call(dt.files || []).map(function (f) { return { file: f, rel: f.name }; }), root: null });
      var out = [];
      return Promise.all(entries.map(function (en) { return walkEntry(en, out); })).then(function () {
        return { items: out, root: tops.length === 1 && entries.length === 1 ? tops[0].name : null };
      });
    }
    // a picker for several files or a folder: Project.pickFiles({directory, multiple, accept}) when A1 adds it, else an <input>
    function pickFiles(o) {
      var P = root.Project;
      if (P && isFn(P.pickFiles)) return Promise.resolve(P.pickFiles({ shell: root.RecutShell || null, directory: !!o.directory, multiple: true, accept: o.accept }));
      return new Promise(function (resolve, reject) {
        if (!doc || !doc.createElement) { reject(new Error('no way to open files here')); return; }
        var input = doc.createElement('input'), done = false;
        input.type = 'file'; input.multiple = true; if (o.accept) input.accept = o.accept; if (o.directory) { input.webkitdirectory = true; attr(input, 'webkitdirectory', ''); }
        input.style.display = 'none';
        var fin = function (v) { if (done) return; done = true; try { if (input.parentNode) input.parentNode.removeChild(input); } catch (e) { /* ignore */ } resolve(v); };
        input.addEventListener('change', function () { fin(input.files && input.files.length ? Array.prototype.slice.call(input.files) : null); });
        input.addEventListener('cancel', function () { fin(null); });
        (doc.body || doc.documentElement).appendChild(input);
        input.click();
      });
    }
    function pickProgramSource(o) {
      return pickFiles(o).then(function (list) {
        if (!list || !list.length) return;
        var rootName = null, items = list.map(function (f) { return { file: f, rel: String(f.webkitRelativePath || f.name) }; });
        if (o.directory) rootName = (items[0].rel.split('/')[0]) || null;
        handleItems(items, rootName);
      }, function (err) { setStatus('Could not pick files: ' + ((err && err.message) || err)); });
    }
    // ---- drum machines (Drums, engine/drums.js): a kit = one track per core voice, one undo step; or a single voice
    var KITS = {
      '808': ['bd', 'sd', 'cp', 'ch', 'oh', 'cb', 'lt', 'mt', 'ht'],
      '909': ['bd', 'sd', 'cp', 'ch', 'oh', 'lt', 'mt', 'ht', 'rs', 'cr', 'rd']
    };
    var VOICE_NAMES = { bd: 'Bass drum', sd: 'Snare', cp: 'Clap', ch: 'Closed hat', oh: 'Open hat', cy: 'Cymbal', cb: 'Cowbell', lt: 'Low tom', mt: 'Mid tom', ht: 'High tom',
                        lc: 'Low conga', mc: 'Mid conga', hc: 'High conga', rs: 'Rim shot', cl: 'Claves', ma: 'Maracas', cr: 'Crash', rd: 'Ride' };
    function voiceLabel(t) { var m = /^([a-z]{2})(808|909)(s?)$/.exec(t); return t + ' · ' + (m && VOICE_NAMES[m[1]] ? VOICE_NAMES[m[1]] + ' ' + m[2] + (m[3] ? ' (sampled)' : '') : t); }
    // the synthesized voices (Drums) and, when engine/sampled909.js is loaded, the sampled TR-909 voices (Sampled909, Pressing Crew K1)
    function sampledTypes() { var S9 = root.Sampled909; return S9 && isFn(S9.types) ? S9.types() : []; }
    function drumTypes() { var D = root.Drums; return (D && isFn(D.types) ? D.types() : []).concat(sampledTypes()); }
    // the sampled kit plays recordings from app/assets/tr909-robroy/; the asset manifest says whether that folder is there
    function sampledReason() {
      var S9 = root.Sampled909;
      if (!S9) return 'not on this page';
      if (isFn(S9.available) && S9.available()) return '';
      return S.robroy === false ? 'sample files not installed' : '';
    }
    if (root.Assets && isFn(root.Assets.manifest)) {
      safe(function () { root.Assets.manifest().then(function (m) { S.robroy = m ? m['tr909-robroy'] === true : null; }, function () {}); });
    }
    function addDrumTracks(types, label) {
      var ed = host.editor();
      if (!ed || !isFn(ed.addTrack)) { setStatus('This host cannot add tracks.'); return []; }
      var have = drumTypes(), added = [];
      types = types.filter(function (t) { return have.indexOf(t) >= 0; });
      if (!types.length) { setStatus('No drum voices available.'); return []; }
      var run = function (e) {
        types.forEach(function (t) {
          var name = t, n = 2;
          while (e.track(name) || name === 'send' || name === 'master') name = t + '_' + (n++);
          if (e.addTrack({ name: name, type: t, inst: t, family: 'drums', gain: 0.8, variants: { A: EMPTY_PATTERN } })) added.push(name);
        });
      };
      if (isFn(ed.group)) ed.group(run); else run(ed);
      if (!added.length) return added;
      host.commit();
      setStatus('Added ' + label + ' (' + added.length + ' track' + (added.length === 1 ? '' : 's') + ').');
      if (!disposed) select(added[0]);
      return added;
    }
    // ---- classic synths (Classics, engine/classics.js): one mono track with an empty pattern; the panel edits its steps
    var CLASSIC_LABELS = { tb303: 'Bass line synth (RC-303)', modeld: 'Mono synth (RC-D)', juno: 'Poly synth (RC-106)' };
    var CLASSIC_KIND = { tb303: 'bass line synth', modeld: 'mono synth', juno: 'poly synth' };
    function classicTypes() { var C = root.Classics; return C && isFn(C.types) ? C.types() : []; }
    function addClassicTrack(type) {
      var ed = host.editor();
      if (!ed || !isFn(ed.addTrack)) { setStatus('This host cannot add tracks.'); return null; }
      if (classicTypes().indexOf(type) < 0) { setStatus('That synth is not available.'); return null; }
      // C1 finding 8: the track is named by the model (RC-303, RC-303_2), not by the engine type (tb303)
      var base = MODEL_NAME[type] || type, name = base, n = 2, ok = false;
      var run = function (e) {
        while (e.track(name) || name === 'send' || name === 'master') name = base + '_' + (n++);
        ok = !!e.addTrack({ name: name, type: type, inst: type, family: type === 'juno' ? 'keys' : 'bass', gain: 0.8, variants: { A: EMPTY_PATTERN } });
      };
      if (isFn(ed.group)) ed.group(run); else run(ed);
      if (!ok) return null;
      host.commit();
      setStatus('Added track ' + name + (CLASSIC_KIND[type] ? ' (' + CLASSIC_KIND[type] + ')' : '') + '. Open panel, above its device, edits the steps.');
      if (!disposed) select(name);
      return name;
    }
    function classicMenuItems() {
      return classicTypes().map(function (t) { return { label: CLASSIC_LABELS[t] || t, run: function () { addClassicTrack(t); } }; });
    }
    function addKit(which) { return addDrumTracks(KITS[which].map(function (v) { return v + which; }), 'RC-' + which + ' kit'); }
    function voiceMenuItems() {
      return drumTypes().map(function (t) { return { label: voiceLabel(t), run: function () { addDrumTracks([t], t); } }; });
    }
    function pickSampler() {
      var P = root.Project;
      if (!P || !isFn(P.pickAudio)) { setStatus('No file picker available.'); return Promise.resolve(); }
      return Promise.resolve().then(function () { return P.pickAudio({ shell: root.RecutShell || null }); }).then(function (src) {
        if (src) return addFiles([src]);
      }, function (err) { setStatus('Could not pick a file: ' + ((err && err.message) || err)); });
    }
    function isSampler(name) { return !!S.doc && isSamplerTrack(findTrack(S.doc, name)); }
    // tracks the "+ track" menu can add (sampler, drum-machine voices, classic synths) can also be removed from it
    function isRemovable(name) {
      if (isSampler(name)) return true;
      var t = S.doc ? findTrack(S.doc, name) : null, ty = t && (t.type || t.inst);
      return !!ty && (drumTypes().indexOf(ty) >= 0 || classicTypes().indexOf(ty) >= 0);
    }
    function removeSampler(name) {
      if (!isRemovable(name)) return false;
      var ed = host.editor();
      if (!ed || !isFn(ed.removeTrack)) return false;
      var run = function (e) { return e.removeTrack(name); };
      var r = isFn(ed.group) ? ed.group(run) : run(ed);
      if (!r) return false;
      host.commit();
      setStatus('Removed track ' + name + ' (undo brings it back).');
      return true;
    }
    function closeMenu() {
      if (!S.menu) return;
      try { if (S.menu.parentNode) S.menu.parentNode.removeChild(S.menu); } catch (e) { /* ignore */ }
      if (S.menuOff) S.menuOff();
      if (S.menuBtn) attr(S.menuBtn, 'aria-expanded', false);
      S.menu = null; S.menuOff = null; S.menuBtn = null;
    }
    function openMenu(items, x, y, btn) {
      closeMenu();
      var m = make('div', 'se-menu'); attr(m, 'role', 'menu');
      m.style.left = Math.round(x) + 'px'; m.style.top = Math.round(y) + 'px';
      items.forEach(function (it) {
        var b = make('button', 'se-menuitem', it.label); attr(b, 'role', 'menuitem'); attr(b, 'type', 'button');
        if (it.disabled) { attr(b, 'disabled', ''); b.disabled = true; }
        on(b, 'click', function (e) {
          if (e && e.stopPropagation) e.stopPropagation();
          if (it.disabled) return;
          if (it.keepOpen) { var bt = S.menuBtn; openMenu(voiceMenuItems(), x, y, bt); return; }    // the "Drum voice..." submenu
          closeMenu(); it.run();
        });
        m.appendChild(b);
      });
      rootEl.appendChild(m);
      S.menu = m; S.menuBtn = btn || null;
      if (btn) attr(btn, 'aria-expanded', true);
      if (doc && isFn(doc.addEventListener)) {
        var inside = function (n) { for (var k = 0; n && k < 12; k++, n = n.parentNode) if (n === m) return true; return false; };
        var away = function (e) { if (!inside(e && e.target)) closeMenu(); };
        var esc = function (e) { if (e && e.key === 'Escape') closeMenu(); };
        doc.addEventListener('mousedown', away); doc.addEventListener('keydown', esc);
        S.menuOff = function () { if (isFn(doc.removeEventListener)) { doc.removeEventListener('mousedown', away); doc.removeEventListener('keydown', esc); } };
      }
      var first = m.children[0]; if (first && isFn(first.focus)) safe(function () { first.focus(); });
    }
    function trackMenuItems() {
      var sel = S.sel;
      return [
        // D2 (Dubplate Crew): import a whole track for analysis; App.importTrack wraps ImportView.importTrack with its toast
        { label: 'Import track\u2026', disabled: !(root.ImportView || (root.App && isFn(root.App.importTrack))), run: function () {
          if (root.App && isFn(root.App.importTrack)) root.App.importTrack();
          else if (root.ImportView && isFn(root.ImportView.importTrack)) root.ImportView.importTrack(host, { toast: setStatus });
        } },
        { label: 'Sampler track from file\u2026', run: pickSampler },
        { label: 'Sampler track from folder\u2026', run: function () { pickProgramSource({ directory: true }); } },
        { label: 'RC-808 kit', disabled: !drumTypes().length, run: function () { addKit('808'); } },
        { label: 'RC-909 kit', disabled: !drumTypes().length, run: function () { addKit('909'); } },
        { label: 'RC-909 kit (sampled)' + (sampledReason() ? ' \u2014 ' + sampledReason() : ''), disabled: !sampledTypes().length || !!sampledReason(),
          run: function () { addDrumTracks(KITS['909'].map(function (v) { return v + '909s'; }), 'RC-909 kit (sampled)'); } },
        { label: 'Drum voice\u2026', disabled: !drumTypes().length, keepOpen: true }
      ].concat(classicMenuItems()).concat([
        { label: 'Import SFZ\u2026', run: function () { pickProgramSource({ accept: '.sfz,audio/*,' + ['wav', 'mp3', 'ogg', 'flac', 'aif', 'aiff'].map(function (e) { return '.' + e; }).join(',') }); } },
        { label: sel && isRemovable(sel) ? 'Remove track \u201c' + sel + '\u201d' : 'Remove track (select a sampler, drum or synth row)', disabled: !(sel && isRemovable(sel)), run: function () { removeSampler(sel); } }
      ]);
    }
    // The blank project (Studio Crew D1): with no tracks the track list says plainly what can be done first
    function emptyState() {
      var box = make('div', 'se-start'); attr(box, 'role', 'group'); attr(box, 'aria-label', 'Start');
      box.appendChild(make('div', 'se-start-t', 'An empty project'));
      box.appendChild(make('div', 'se-start-s', 'Import a track to work from, add a machine and start fresh, or open the demo song.'));
      var row = make('div', 'se-start-b');
      function b(label, tip, act, run, off) {
        var x = make('button', 'se-btn se-start-btn', label); attr(x, 'type', 'button'); attr(x, 'title', tip); attr(x, 'data-start', act);
        if (off) { attr(x, 'disabled', ''); x.disabled = true; }
        on(x, 'click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); if (!x.disabled) run(x); });
        row.appendChild(x); return x;
      }
      var app = root.App;
      b('Import audio\u2026', 'Pick an audio file: it becomes the reference, and its stems or the mix go on the timeline', 'import', function () {
        if (app && isFn(app.importTrack)) app.importTrack();
        else if (root.ImportView && isFn(root.ImportView.importTrack)) root.ImportView.importTrack(host, { toast: setStatus });
      }, !((app && isFn(app.importTrack)) || (root.ImportView && isFn(root.ImportView.importTrack))));
      b('Add a machine', 'Add a drum machine, a synth or a sampler track (the same menu as + track)', 'machine', function (x) {
        if (S.menu) { closeMenu(); return; }
        var rc = isFn(x.getBoundingClientRect) ? x.getBoundingClientRect() : { left: 0, bottom: 0 };
        openMenu(trackMenuItems(), rc.left || 0, (rc.bottom || 0) + 2, x);
      });
      b('Open the demo song', 'The demo: a recreation of an electro track that the app is tested on', 'demo', function () {
        if (app && isFn(app.openDemo)) app.openDemo();
      }, !(app && isFn(app.openDemo)));
      box.appendChild(row);
      return box;
    }
    function buildTrackHeader() {
      var band = make('div', 'se-thead'), l = make('div', 'se-thl'), r = make('div', 'se-thr', 'Drop audio files, a folder or an .sfz on the track list to add sampler tracks');
      l.appendChild(make('span', 'lbl', 'TRACKS'));
      var add = make('button', 'se-btn', '+ track'); attr(add, 'type', 'button'); attr(add, 'aria-haspopup', 'menu'); attr(add, 'aria-expanded', false);
      attr(add, 'aria-label', 'Add or remove a track');
      on(add, 'click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        if (S.menu) { closeMenu(); return; }
        var rc = isFn(add.getBoundingClientRect) ? add.getBoundingClientRect() : { left: 0, bottom: 0 };
        openMenu(trackMenuItems(), rc.left || 0, (rc.bottom || 0) + 2, add);
      });
      l.appendChild(add);
      S.statusEl = make('span', 'se-status', S.statusText); attr(S.statusEl, 'role', 'status'); attr(S.statusEl, 'aria-live', 'polite');
      l.appendChild(S.statusEl);
      band.appendChild(l); band.appendChild(r);
      return band;
    }
    function hasFiles(e) {
      var dt = e && e.dataTransfer, t = dt && dt.types;
      if (!t) return false;
      for (var i = 0; i < t.length; i++) if (t[i] === 'Files') return true;
      return false;
    }
    function wireDrop(body) {
      on(body, 'dragenter', function (e) { if (!hasFiles(e)) return; if (e.preventDefault) e.preventDefault(); S.dragDepth++; toggleClass(body, 'se-drop', true); });
      on(body, 'dragover', function (e) {
        if (!hasFiles(e)) return;
        if (e.preventDefault) e.preventDefault();
        if (e.dataTransfer) safe(function () { e.dataTransfer.dropEffect = 'copy'; });
        toggleClass(body, 'se-drop', true);
      });
      on(body, 'dragleave', function (e) {
        if (!hasFiles(e)) return;
        S.dragDepth = Math.max(0, S.dragDepth - 1);
        if (!S.dragDepth) toggleClass(body, 'se-drop', false);
      });
      on(body, 'drop', function (e) {
        if (!hasFiles(e)) return;
        if (e.preventDefault) e.preventDefault();
        S.dragDepth = 0; toggleClass(body, 'se-drop', false);
        collectDropped(e.dataTransfer).then(function (r) { if (!disposed) handleItems(r.items, r.root); });
      });
    }

    // ---------------------------------------------------------------- full build (only on mount and 'document')
    function build() {
      var d = document_();
      S.drag = null; S.dragDepth = 0; closeMenu();
      S.doc = d; S.structure = structureKey(d);
      S.devices = safe(function () { return host.devices(); }, []) || [];
      var ss = sectionStarts(d.sections); S.starts = ss.starts; S.total = ss.total || 1;
      S.secCount = d.sections.length; S.curSec = -1; S.lastPh = ''; S.lastBodyPh = ''; S.docRev++;
      // dispose chip faces of old rows
      for (var n in S.rows) if (has(S.rows, n) && S.rows[n].chip && isFn(S.rows[n].chip.dispose)) safe(function () { S.rows[n].chip.dispose(); });
      disposeDev();
      clear(inner);
      inner.appendChild(buildOverview(d));
      inner.appendChild(buildRuler(d));
      inner.appendChild(buildTrackHeader());
      // D2 (Dubplate Crew): the reference lane (ImportView.lane) at the top of the track list; hidden while there is no reference
      if (S.refLane) safe(function () { S.refLane.dispose(); });
      S.refLane = (root.ImportView && isFn(root.ImportView.lane)) ? safe(function () { return root.ImportView.lane(host); }, null) : null;
      if (S.refLane && S.refLane.el) inner.appendChild(S.refLane.el);
      var bodyEl = buildBody(d); wireDrop(bodyEl); inner.appendChild(bodyEl);
      if (!d.tracks.length) bodyEl.appendChild(emptyState());
      if (!S.sel || !findTrack(d, S.sel)) S.sel = S.rowOrder[0] || (d.tracks[0] && d.tracks[0].name) || null;
      markSel();
      syncLoop();
      buildDeviceRow(d);
      update();
    }
    function markSel() {
      for (var n in S.rows) if (has(S.rows, n)) {
        toggleClass(S.rows[n].el, 'sel', n === S.sel);
        attr(S.rows[n].el, 'aria-pressed', n === S.sel);
      }
    }

    // ---------------------------------------------------------------- update (per frame; cheap)
    function setCells(widget, cells) { if (widget && isFn(widget.set)) widget.set(cells); }
    function updateRoll(pat, vw) {
      var lo = 1e9, hi = -1e9, i, c;
      for (i = 0; i < STEPS; i++) { c = vw.cells[i]; if (c && typeof c.note === 'number') { lo = Math.min(lo, c.note); hi = Math.max(hi, c.note); } }
      for (i = 0; i < STEPS; i++) {
        c = vw.cells[i]; var slot = pat.rollEls[i]; clear(slot);
        if (c && typeof c.note === 'number') {
          var mark = make('i'), u = hi > lo ? (c.note - lo) / (hi - lo) : 0.5;
          mark.style.bottom = pct(u * 0.9); slot.appendChild(mark);
        }
      }
    }
    function update() {
      if (disposed || !S.doc) return;
      var d = S.doc, p = pos_(), si = curIndex(p, d.sections), i, n;
      var absBar = (typeof p.bar === 'number' ? p.bar : 0) + (p.step || 0) / STEPS;
      var f = Math.max(0, Math.min(1, absBar / S.total)), fs = pct(f);

      if (S.refLane) S.refLane.update(fs);        // D2: reference lane playhead and waveform (redraws only on change)
      for (var an in S.rows) if (has(S.rows, an) && S.rows[an].clipCv) drawClips(S.rows[an]);   // audio rows: redrawn only when something changed
      if (fs !== S.lastPh) {
        S.lastPh = fs;
        if (S.ovPh) S.ovPh.style.left = fs;
        if (S.ruPh) S.ruPh.style.left = fs;
        if (S.bodyPh) S.bodyPh.style.left = fs;
      }
      if (si !== S.curSec) {
        S.curSec = si;
        for (i = 0; i < S.ovSegs.length; i++) toggleClass(S.ovSegs[i], 'now', i === si);
        for (i = 0; i < S.blocks.length; i++) toggleClass(S.blocks[i], 'now', i === si);
        if (S.ovWin) { S.ovWin.style.left = pct(S.starts[si] / S.total); S.ovWin.style.width = pct((d.sections[si].bars | 0) / S.total); }
        for (n in S.rows) if (has(S.rows, n)) for (i = 0; i < S.rows[n].cells.length; i++) toggleClass(S.rows[n].cells[i], 'now', i === si);
      }
      for (n in S.rows) if (has(S.rows, n)) {
        var r = S.rows[n], rsig = viewSig(d, n, si, p);
        if (rsig !== r.sig) { var vw = viewOf(d, n, si, p); r.sig = rsig; setCells(r.steps, vw.cells); toggleClass(r.el, 'idle', !vw.v); }
        var m = safe(function () { return host.meter('track:' + n + ':channel'); }, null), lv = m && typeof m.level === 'number' ? m.level : 0;
        if (Math.abs(lv - r.lastLevel) > 0.004) { r.lastLevel = lv; r.meter.set(lv); }
      }
      if (S.dev) {
        var pat = S.dev.pat, psig = viewSig(d, pat.name, si, p) + ':' + (pat.kind === 'chord' ? barInSec(p, si) : '');
        if (psig !== pat.sig) {
          var pv = viewOf(d, pat.name, si, p);
          pat.sig = psig;
          if (pat.steps) setCells(pat.steps, pv.cells);
          if (pat.roll) updateRoll(pat, pv);
          for (var L in pat.varBtns) if (has(pat.varBtns, L)) attr(pat.varBtns[L], 'aria-pressed', L === pv.variant);
          if (pat.prog) {
            var prog = (d.sections[si] && d.sections[si].progression) || d.progression || [], cur = barInSec(p, si) % Math.max(1, prog.length);
            if (pat.progEls.length !== prog.length) {
              clear(pat.prog); pat.progEls = [];
              for (var k = 0; k < prog.length; k++) { var ch = make('span', null, String(prog[k])); pat.prog.appendChild(ch); pat.progEls.push(ch); }
            }
            for (var q = 0; q < pat.progEls.length; q++) { toggleClass(pat.progEls[q], 'now', q === cur); pat.progEls[q].textContent = String(prog[q]); }
          }
        }
        for (i = 0; i < S.dev.faces.length; i++) { var fc = S.dev.faces[i]; if (fc && isFn(fc.update)) safe(function () { fc.update(); }); }
      }
    }

    // ---------------------------------------------------------------- select
    function select(name) {
      if (disposed || !S.doc || !findTrack(S.doc, name)) return;
      var changed = name !== S.sel;
      S.sel = name;
      markSel();
      if (changed) buildDeviceRow(S.doc);
      if (root.Windows && isFn(root.Windows.onSelect)) safe(function () { root.Windows.onSelect('track:' + name); });
      update();
    }

    // ---------------------------------------------------------------- wiring
    // Same tracks, sections and devices and no engine rebuild (a step edit, a fork, setPlay): refresh in place so
    // keyboard focus stays on the step the user just toggled. Anything else rebuilds.
    function structureKey(d) {
      return d.tracks.map(function (t) { return t.name; }).join(',') + '|' + d.sections.map(function (x) { return x.name + ':' + x.bars; }).join(',');
    }
    function softRefresh(d) {
      S.doc = d; S.docRev++;
      var n, i, vn, sec;
      for (n in S.rows) if (has(S.rows, n)) {
        S.rows[n].sig = '';
        for (i = 0; i < d.sections.length; i++) {
          sec = d.sections[i]; vn = variantName(sec, n);
          S.rows[n].cells[i].textContent = vn || '\u00b7';
          toggleClass(S.rows[n].cells[i], 'none', !vn);
        }
      }
      if (S.dev) {
        var pat = S.dev.pat, tr = findTrack(d, pat.name), letters = tr ? Object.keys(tr.variants).sort() : [];
        pat.sig = '';
        letters.forEach(function (L) {
          if (has(pat.varBtns, L)) return;
          var vb = make('button', 'se-btn', L); attr(vb, 'aria-label', 'Variant ' + L); attr(vb, 'aria-pressed', false);
          on(vb, 'click', function () { setPlay(pat.name, L); });
          pat.vars.appendChild(vb); pat.varBtns[L] = vb;
        });
      }
      S.curSec = -1;
      update();
    }
    var onDocument = function (e) {
      if (disposed) return;
      var d = document_();
      if (S.doc && e && e.rebuilt === false && structureKey(d) === S.structure) softRefresh(d);
      else build();
    };
    if (isFn(host.on)) host.on('document', onDocument);
    build();

    return {
      update: update,
      select: select,
      addFiles: addFiles,
      dispose: function () {
        if (disposed) return;
        disposed = true;
        closeMenu();
        if (S.refLane) safe(function () { S.refLane.dispose(); });     // D2
        if (isFn(host.off)) safe(function () { host.off('document', onDocument); });
        for (var n in S.rows) if (has(S.rows, n) && S.rows[n].chip && isFn(S.rows[n].chip.dispose)) safe(function () { S.rows[n].chip.dispose(); });
        disposeDev();
        try { if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl); } catch (e) { /* ignore */ }
        S.rows = {}; S.rowOrder = [];
      }
    };
  }

  root.SystemEditor = { mount: mount, GROUPS: GROUPS };
})();
