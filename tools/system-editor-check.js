#!/usr/bin/env node
/* Smoke test for app/ui/system-editor.js in Node with a tiny fake DOM.
 *   node tools/system-editor-check.js
 * Uses the real Host (app/engine/host.js) when it exists and loads, else a minimal fake host with the CONTRACT's shape.
 * Uses the real Widgets / Faces / Windows when their files exist and load, else small fakes.
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var APP = path.join(__dirname, '..', 'app');

// ------------------------------------------------------------------ fake DOM
function FakeNode(tag) {
  this.tagName = String(tag).toUpperCase(); this.children = []; this.parentNode = null; this.style = {}; this.attrs = {};
  this.className = ''; this._text = ''; this.listeners = {}; this.hidden = false; this.id = '';
  var self = this;
  this.classList = {
    toggle: function (c, on) {
      var p = self.className.split(/\s+/).filter(Boolean), i = p.indexOf(c);
      if (on === undefined) on = i < 0;
      if (on && i < 0) p.push(c); else if (!on && i >= 0) p.splice(i, 1);
      self.className = p.join(' '); return on;
    },
    contains: function (c) { return self.className.split(/\s+/).indexOf(c) >= 0; }
  };
}
FakeNode.prototype.appendChild = function (c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; };
FakeNode.prototype.removeChild = function (c) { var i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; };
Object.defineProperty(FakeNode.prototype, 'firstChild', { get: function () { return this.children[0] || null; } });
Object.defineProperty(FakeNode.prototype, 'textContent', {
  get: function () { return this._text + this.children.map(function (c) { return c.textContent; }).join(''); },
  set: function (v) { this.children = []; this._text = String(v); }
});
FakeNode.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
FakeNode.prototype.removeAttribute = function (k) { delete this.attrs[k]; };
FakeNode.prototype.addEventListener = function (t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); };
FakeNode.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, width: 800, height: 20 }; };
FakeNode.prototype.fire = function (t, ev) { (this.listeners[t] || []).slice().forEach(function (f) { f(ev || { stopPropagation: function () {}, preventDefault: function () {} }); }); };
FakeNode.prototype.fireBubble = function (t, ev) { ev = ev || {}; ev.target = this; ev.stopPropagation = ev.stopPropagation || function () {}; ev.preventDefault = ev.preventDefault || function () {}; for (var n = this; n; n = n.parentNode) (n.listeners[t] || []).slice().forEach(function (f) { f(ev); }); };
FakeNode.prototype.walk = function (fn) { fn(this); this.children.forEach(function (c) { c.walk(fn); }); };
FakeNode.prototype.find = function (pred) { var out = []; this.walk(function (n) { if (pred(n)) out.push(n); }); return out; };
function hasClass(n, c) { return n.className.split(/\s+/).indexOf(c) >= 0; }

var head = new FakeNode('head'), byId = {};
var fakeDoc = {
  head: head, body: new FakeNode('body'),
  createElement: function (t) { return new FakeNode(t); },
  createElementNS: function (ns, t) { return new FakeNode(t); },
  createTextNode: function (s) { var n = new FakeNode('#text'); n._text = String(s); return n; },
  getElementById: function (id) { return byId[id] || null; }
};
var winLayer = new FakeNode('div'); winLayer.id = 'windows'; byId.windows = winLayer; fakeDoc.body.appendChild(winLayer);   // app.js provides #windows in the real page
var origAppend = head.appendChild;
head.appendChild = function (c) { if (c.id) byId[c.id] = c; return origAppend.call(head, c); };

// ------------------------------------------------------------------ sandbox
var sb = { console: console, Math: Math, JSON: JSON, Date: Date, setTimeout: setTimeout, clearTimeout: clearTimeout, Float32Array: Float32Array, Uint8Array: Uint8Array };
sb.window = sb; sb.document = fakeDoc; sb.globalThis = sb;
vm.createContext(sb);
function load(rel) { vm.runInContext(fs.readFileSync(path.join(APP, rel), 'utf8'), sb, { filename: rel }); }
function exists(rel) { return fs.existsSync(path.join(APP, rel)); }

// Node has no OfflineAudioContext: the Host decodes added audio through this stand-in (one frame per 4 bytes, 48 kHz stereo)
sb.OfflineAudioContext = function () {
  this.decodeAudioData = function (ab) {
    var n = Math.max(1, ab.byteLength >> 2);
    return Promise.resolve({ duration: n / 48000, sampleRate: 48000, numberOfChannels: 2, length: n, getChannelData: function () { return new Float32Array(n); } });
  };
};

var used = {};

['engine/core.js', 'engine/drums.js', 'engine/worklets.js', 'engine/classics.js', 'engine/programs.js', 'engine/synths.js', 'engine/processors.js', 'engine/songdoc.js', 'engine/sequencer.js', 'engine/song.js'].forEach(load);

// UI parts: real if present and loadable, fake otherwise
function tryLoad(rel, global_) {
  if (!exists(rel)) return false;
  try { load(rel); return !global_ || !!sb[global_]; } catch (e) { console.log('  (could not load ' + rel + ': ' + e.message + ')'); return false; }
}
used.widgets = tryLoad('ui/widgets.js', 'Widgets');
if (used.widgets) {
  // the real widgets need a fuller DOM (createElementNS, canvas); use them only if they survive the fake document
  try { sb.Widgets.steps({ count: 16 }); sb.Widgets.meter({ size: 'chip' }); } catch (e) { console.log('  (real Widgets need a real DOM: ' + e.message + '; using fake Widgets)'); used.widgets = false; }
}
used.faces = tryLoad('ui/faces.js', 'Faces') && tryLoad('ui/facedefs.js');
used.windows = tryLoad('ui/windows.js', 'Windows');
var fakeCalls = { faceRender: 0, faceDispose: 0, faceUpdate: 0, winOpen: [], onSelect: [], stepsToggles: 0 };
if (!used.widgets) {
  sb.Widgets = {
    steps: function (o) {
      var el = new FakeNode('div'); el.opts = o; el.cells = o.cells || [];
      return { el: el, set: function (c) { el.cells = c; fakeCalls.stepsSet = (fakeCalls.stepsSet || 0) + 1; } };
    },
    meter: function () { var el = new FakeNode('div'); return { el: el, set: function (v) { el.level = v; } }; }
  };
}
if (!used.faces) {
  sb.Faces = {
    render: function (d, density) {
      fakeCalls.faceRender++;
      var el = new FakeNode('div'); el.className = 'hv-face ' + density;
      var hd = new FakeNode('div'); hd.className = 'hv-head'; hd.textContent = d.id; el.appendChild(hd); el.headNode = hd;
      return { el: el, update: function () { fakeCalls.faceUpdate++; }, dispose: function () { fakeCalls.faceDispose++; } };
    }
  };
}
if (!used.windows) {
  sb.Windows = { open: function (id) { fakeCalls.winOpen.push(id); }, onSelect: function (id) { fakeCalls.onSelect.push(id); } };
}

// spy on Windows.open / onSelect whether real or fake (real call goes through, errors are recorded)
(function () {
  var realOpen = sb.Windows.open, realSel = sb.Windows.onSelect;
  sb.Windows.open = function (id, h) { fakeCalls.winOpen.push([id, h]); var r; try { r = realOpen.apply(this, arguments); } catch (e) { fakeCalls.winErr = e.message; } return r; };
  sb.Windows.onSelect = function (id) { fakeCalls.onSelect.push(id); try { return realSel && realSel.apply(this, arguments); } catch (e) { fakeCalls.winErr = e.message; } };
})();

// ------------------------------------------------------------------ host: real if host.js exists, else fake
var host, hostKind = 'fake';
function fakeHost() {
  var h = { _l: {}, _doc: sb.Song.document(), _step: 0, playing: false, params: {}, calls: { commit: 0, jump: [], loop: [], mute: [] } };
  h._ed = sb.SongDoc.createEditor(h._doc);
  h.document = function () { return h._ed.doc; };
  h.editor = function () { return h._ed; };
  h.commit = function () { h.calls.commit++; h.emit('document', { reason: 'commit', rebuilt: !!h.forceRebuild }); };
  h.on = function (t, f) { (h._l[t] = h._l[t] || []).push(f); };
  h.off = function (t, f) { h._l[t] = (h._l[t] || []).filter(function (x) { return x !== f; }); };
  h.emit = function (t, e) { (h._l[t] || []).slice().forEach(function (f) { f(e); }); };
  var secs = h._doc.sections;
  h.transport = {
    playing: false,
    pos: function () {
      var bar = Math.floor(h._step / 16), s = 0, i, start = 0;
      for (i = 0; i < secs.length; i++) { if (bar < start + secs[i].bars) { s = i; break; } start += secs[i].bars; }
      return { step: h._step % 16, bar: bar, section: s, sectionName: secs[s].name, barInSection: bar - start };
    },
    jump: function (r) { h.calls.jump.push(r); }, loop: function (r) { h.calls.loop.push(r); },
    play: function () {}, pause: function () {}, stop: function () {}, toggle: function () {}, rewind: function () {}
  };
  h.mute = function (n, b) { h.calls.mute.push([n, b]); };
  h.solo = function () {};
  h.setParam = function (p, v) { h.params[p] = v; return true; };
  h.getParam = function (p) { return h.params[p]; };
  h.meter = function () { return { level: Math.random(), reduction: null, correlation: null }; };
  var fam = { kick: 'drums', clap: 'drums', hat_closed: 'drums', hat_open: 'drums', shaker: 'drums', perc: 'drums', sub: 'bass', bass: 'bass', stab: 'keys', lead: 'keys', pad: 'keys', riser: 'fx', impact: 'fx' };
  var devs = [];
  h._doc.tracks.forEach(function (t) {
    devs.push({ id: 'track:' + t.name, type: t.inst, kind: 'instrument', track: t.name, name: t.name, family: fam[t.name], pathPrefix: t.name, spec: {} });
    (t.chain || []).forEach(function (c) { devs.push({ id: 'track:' + t.name + ':' + c.name, type: c.type, kind: 'insert', track: t.name, name: c.name, family: 'tone', pathPrefix: t.name + '.' + c.name, spec: {} }); });
    devs.push({ id: 'track:' + t.name + ':sc', type: 'sidechain', kind: 'sidechain', track: t.name, name: 'duck', family: 'dynamics', pathPrefix: t.name + '.sc', spec: {} });
    devs.push({ id: 'track:' + t.name + ':channel', type: 'channel', kind: 'channel', track: t.name, name: 'channel', family: 'utility', pathPrefix: t.name, spec: {} });
  });
  ['delay', 'reverb'].forEach(function (s) { devs.push({ id: 'send:' + s, type: s, kind: 'send', track: null, name: s, family: 'time', pathPrefix: 'send.' + s, spec: {} }); });
  ['eq', 'hp', 'lp', 'glue', 'sat', 'limiter'].forEach(function (m) { devs.push({ id: 'master:' + m, type: m, kind: 'master', track: null, name: m, family: 'dynamics', pathPrefix: 'master.' + m, spec: {} }); });
  h.devices = function () { return devs; };
  h.device = function (id) { return devs.filter(function (d) { return d.id === id; })[0] || null; };
  return h;
}
if (exists('engine/host.js')) {
  try {
    load('engine/host.js');
    host = sb.Host.create();
    if (!host.transport || !host.document) throw new Error('Host.create() lacks the contract shape');
    hostKind = 'real Host.create()';
  } catch (e) { console.log('  (real host.js not usable: ' + e.message + '; using the fake host)'); host = null; }
}
if (!host) host = fakeHost();
used.host = hostKind;

// ------------------------------------------------------------------ checks
var passed = 0;
function ok(cond, msg) { if (!cond) { console.log('FAIL: ' + msg); process.exitCode = 1; throw new Error(msg); } passed++; }
load('ui/system-editor.js');
ok(sb.SystemEditor && typeof sb.SystemEditor.mount === 'function', 'SystemEditor.mount exists');

var mountEl = new FakeNode('div');
var view = sb.SystemEditor.mount(mountEl, host);
ok(view && typeof view.update === 'function' && typeof view.dispose === 'function' && typeof view.select === 'function', 'mount returns {update, dispose, select}');
ok(byId['se-style'], 'style injected once');

var rows = mountEl.find(function (n) { return n.attrs['data-track']; });
ok(rows.length === 13, 'thirteen track rows (got ' + rows.length + ')');
var heads = mountEl.find(function (n) { return hasClass(n, 'se-gtoggle'); });
ok(heads.length === 4, 'four stem group headers (got ' + heads.length + ')');
ok(/DRUMS/.test(heads[0].textContent) && /BASS/.test(heads[1].textContent) && /OTHER/.test(heads[2].textContent) && /FX/.test(heads[3].textContent), 'group order DRUMS BASS OTHER FX');
// Operator Crew D1: the group heads no longer say 'stem lane: empty' (seen on 9 December over an import's stem tracks)
ok(mountEl.find(function (n) { return hasClass(n, 'se-gstem') && /empty/.test(n.textContent); }).length === 0, 'no group head claims an empty stem lane');
var secs = host.document().sections;
var blocks = mountEl.find(function (n) { return hasClass(n, 'se-blk'); });
ok(blocks.length === secs.length, 'one ruler block per section (' + blocks.length + ')');
var ruler = mountEl.find(function (n) { return hasClass(n, 'se-ruler'); })[0].children[1];
ok(/16fr.*8fr.*16fr.*32fr.*32fr.*24fr.*8fr.*48fr.*16fr/.test(ruler.style.gridTemplateColumns), 'ruler columns weighted by bars: ' + ruler.style.gridTemplateColumns);
ok(rows[0].find(function (n) { return hasClass(n, 'se-cell'); }).length === secs.length, 'nine section cells per row');
var kickCells = rows[0].find(function (n) { return hasClass(n, 'se-cell'); });
ok(kickCells[0].textContent === 'A', 'kick intro cell shows variant A');

ok(mountEl.find(function (n) { return hasClass(n, 'se-devrow'); }).length === 1, 'device row present');
ok(mountEl.find(function (n) { return hasClass(n, 'se-pchip'); }).length >= 5, 'RETURNS and MASTER chips present');
ok(/PATTERN/.test(mountEl.find(function (n) { return hasClass(n, 'se-devrow'); })[0].textContent), 'PATTERN face is the first device');

// select two tracks
function patternTitle() { return mountEl.find(function (n) { return hasClass(n, 'se-dtitle') && /^PATTERN/.test(n.textContent); })[0].textContent; }
ok(/kick/.test(patternTitle()), 'default selection is the first track');
view.select('bass'); ok(/bass/.test(patternTitle()), 'select(bass) rebuilds the device row');
var devTitles = mountEl.find(function (n) { return hasClass(n, 'se-dev') && n.attrs['data-fam']; }).length;
ok(devTitles >= 3, 'bass device row shows pattern + instrument + insert + channel (' + devTitles + ' boxes)');
view.select('lead'); ok(/lead/.test(patternTitle()), 'select(lead) works');
ok(mountEl.find(function (n) { return hasClass(n, 'se-roll'); }).length === 1, 'lead (melody) gets the compact roll');
view.select('pad'); ok(mountEl.find(function (n) { return hasClass(n, 'se-prog'); }).length === 1, 'pad (chord) gets the progression strip');
view.select('nope'); ok(/pad/.test(patternTitle()), 'select(unknown) is ignored');
view.select('kick');

// double-click on a device face's head opens its window (the face draws the head; we listen on the box)
var devBoxes = mountEl.find(function (n) { return hasClass(n, 'se-dev') && n.listeners.dblclick; });
ok(devBoxes.length >= 3, 'device boxes listen for dblclick on the face head (' + devBoxes.length + ')');
var headNode = devBoxes[0].find(function (n) { return hasClass(n, 'hv-head'); })[0];
ok(headNode, 'device face draws a head element');
if (headNode) {
  devBoxes[0].fire('dblclick', { target: headNode });
  ok(fakeCalls.winOpen.length === 1 && typeof fakeCalls.winOpen[0][0] === 'string' && fakeCalls.winOpen[0][1] === host, 'Windows.open(deviceId, host) called on head double-click');
  ok(!fakeCalls.winErr, 'Windows.open did not throw: ' + fakeCalls.winErr);
  if (used.windows) ok(winLayer.children.length >= 1, 'real Windows.open put a window into #windows');
  devBoxes[0].fire('dblclick', { target: devBoxes[0] });
  ok(fakeCalls.winOpen.length === 1, 'double-click outside the head does not open a window');
}

// ruler: click = jump, loop button = loop
blocks[3].fire('click'); ok(host.calls ? host.calls.jump[0] === secs[3].name : true, 'ruler block click jumps');
var loopBtn = mountEl.find(function (n) { return hasClass(n, 'se-btn') && n.textContent === 'Loop'; })[0];
loopBtn.fire('click'); if (host.calls) ok(host.calls.loop[0] === secs[0].name, 'Loop button loops the current section');
loopBtn.fire('click'); if (host.calls) ok(host.calls.loop[1] === null, 'Loop button toggles off');

// mute
var mBtn = rows[0].find(function (n) { return hasClass(n, 'mute'); })[0];
mBtn.fire('click'); if (host.calls) ok(host.calls.mute.length === 1 && host.calls.mute[0][0] === 'kick', 'M calls host.mute');
ok(mBtn.attrs['aria-pressed'] === 'true', 'M shows pressed');

// group collapse
heads[0].fire('click'); ok(rows[0].hidden === true, 'collapsing DRUMS hides its rows');
heads[0].fire('click'); ok(rows[0].hidden === false, 'expanding shows them again');

// step edit goes through the editor and commit; document event rebuilds
var stepsEl = rows[0].find(function (n) { return n.opts && n.opts.onToggle; })[0];
var commits = host.calls ? host.calls.commit : 0;
var editSec = host.transport.pos().section;   // the section the transport is in now (the ruler click above moved it)
var kickBefore = host.document().sections[editSec].play.kick;
if (used.widgets) {
  var realStep = rows[0].find(function (n) { return n.attrs['data-i'] === '1'; })[0];
  ok(realStep, 'real Widgets.steps renders step buttons'); realStep.fire('click');
} else if (stepsEl) { stepsEl.opts.onToggle(1); } else { rows[0].find(function (n) { return n.tagName === 'BUTTON' && n.attrs['aria-label'] === 'step 2'; })[0].fire('click'); }
if (host.calls) ok(host.calls.commit === commits + 1, 'toggling a step calls host.commit()');
var d1 = host.document(), forked = d1.sections[editSec].play.kick;
ok(forked !== kickBefore && d1.tracks[0].variants[forked].cells[1], 'step edit forked kick ' + kickBefore + ' for section ' + d1.sections[editSec].name + ' and set step 2 (variant ' + forked + ')');
var rowsAfter = mountEl.find(function (n) { return n.attrs['data-track']; });
ok(rowsAfter.length === 13, 'still thirteen rows after the document event');
{
  ok(rowsAfter[0] === rows[0], 'incremental commit refreshes in place (same row nodes, focus survives)');
  ok(rows[0].find(function (n) { return hasClass(n, 'se-cell'); })[editSec].textContent === forked, 'section cell shows the forked variant letter');
  if (host.calls) { host.forceRebuild = true; host.commit(); host.forceRebuild = false; }
  else host.loadDocument(host.document());      // real Host: a rebuild emits 'document' with rebuilt: true
  var rowsRebuilt = mountEl.find(function (n) { return n.attrs['data-track']; });
  ok(rowsRebuilt.length === 13 && rowsRebuilt[0] !== rows[0], 'rebuilt:true commit rebuilds the view');
  rows = rowsRebuilt;
}

// a step velocity drag: previewed locally, committed once on release as one undo entry and one 'document' event
if (used.widgets) {
  var dragEd = host.editor(), docEvents = 0, countDoc = function () { docEvents++; };
  host.on('document', countDoc);
  var stepBtn = rows[0].find(function (n) { return n.attrs['data-i'] === '0'; })[0];
  ok(stepBtn && stepBtn.attrs['data-lv'] !== '0', 'kick step 1 is on in the current section (data-lv ' + (stepBtn && stepBtn.attrs['data-lv']) + ')');
  var dSec = host.transport.pos().section, dVariant = host.document().sections[dSec].play.kick;
  var velBefore = host.document().tracks[0].variants[dVariant].cells[0].vel;
  var u0 = host.editor()._undo.length;
  stepBtn.fireBubble('pointerdown', { clientY: 200, pointerId: 1, button: 0 });
  [190, 180, 170, 160, 150, 140].forEach(function (y) { stepBtn.fireBubble('pointermove', { clientY: y, pointerId: 1 }); });
  ok(host.editor()._undo.length === u0 && docEvents === 0, 'drag moves do not touch the document (undo +' + (host.editor()._undo.length - u0) + ', document events ' + docEvents + ')');
  ok(host.document().tracks[0].variants[dVariant].cells[0].vel === velBefore, 'drag moves leave the cell velocity unchanged in the document');
  stepBtn.fireBubble('pointerup', { clientY: 140, pointerId: 1 });
  ok(host.editor()._undo.length === u0 + 1, 'a drag of several moves is exactly one undo entry (+' + (host.editor()._undo.length - u0) + ')');
  ok(docEvents === 1, 'a drag of several moves emits exactly one document event (' + docEvents + ')');
  var secAfter = host.document().sections[dSec].play.kick, velAfter = host.document().tracks[0].variants[secAfter].cells[0].vel;
  ok(velAfter !== velBefore && velAfter >= 0.95, 'the committed velocity is the final drag value (' + velBefore + ' -> ' + velAfter + ')');
  // keyboard edit (no pointer down): one commit at once
  rows = mountEl.find(function (n) { return n.attrs['data-track']; });
  var kb = rows[0].find(function (n) { return n.attrs['data-i'] === '0'; })[0], u1 = host.editor()._undo.length, e1 = docEvents;
  kb.fireBubble('keydown', { key: 'ArrowDown' });
  ok(host.editor()._undo.length === u1 + 1 && docEvents === e1 + 1, 'a keyboard velocity edit is one undo entry and one document event');
  host.off('document', countDoc);
}

// the same through a widget that passes a gesture phase ('start' | 'move' | 'end'), as A2's next version will
if (used.widgets) {
  var realSteps = sb.Widgets.steps, captured = [], phEvents = 0, phCount = function () { phEvents++; };
  sb.Widgets.steps = function (o) { captured.push(o); return realSteps.apply(this, arguments); };
  host.loadDocument(host.document());                       // rebuild so the editor creates its step widgets again
  sb.Widgets.steps = realSteps;
  rows = mountEl.find(function (n) { return n.attrs['data-track']; });
  ok(captured.length >= 13, 'captured the step widgets options (' + captured.length + ')');
  host.on('document', phCount);
  var pu0 = host.editor()._undo.length;
  captured[0].onDrag(0, 0.5, 'start'); captured[0].onDrag(0, 0.6, 'move'); captured[0].onDrag(0, 0.7, 'move');
  ok(host.editor()._undo.length === pu0 && phEvents === 0, 'phase start/move do not commit');
  captured[0].onDrag(0, 0.7, 'end');
  ok(host.editor()._undo.length === pu0 + 1 && phEvents === 1, 'phase end commits once (undo +' + (host.editor()._undo.length - pu0) + ', events ' + phEvents + ')');
  host.off('document', phCount);
}

function finish() {
// update() x100 with the playhead moving, no DOM rebuild
var nodesBefore = mountEl.find(function () { return true; }).length;
var t0 = Date.now();
for (var i = 0; i < 100; i++) {
  if (host.calls) { host._step += 13; host.playing = true; }
  view.update();
}
var nodesAfter = mountEl.find(function () { return true; }).length;
ok(nodesBefore === nodesAfter, 'update() x100 did not rebuild the DOM (' + nodesBefore + ' nodes)');
var phs = mountEl.find(function (n) { return hasClass(n, 'se-ph'); });
ok(phs.length === 3 && phs[0].style.left, 'playhead moves in overview, ruler and rows (' + phs[0].style.left + ')');
console.log('  update() x100: ' + (Date.now() - t0) + ' ms, ' + nodesAfter + ' DOM nodes');

// dispose
var faceDisposeBefore = fakeCalls.faceDispose;
view.dispose();
ok(mountEl.children.length === 0, 'dispose removes the view');
if (!used.faces) ok(fakeCalls.faceDispose > faceDisposeBefore, 'dispose disposes the faces');
if (host._l) ok((host._l.document || []).length === 0, 'dispose unsubscribes from host events');
view.update(); view.dispose(); passed += 1;

console.log('using: host=' + hostKind + ', widgets=' + (used.widgets ? 'real' : 'fake') + ', faces=' + (used.faces ? 'real' : 'fake') + ', windows=' + (used.windows ? 'real' : 'fake'));
console.log('OK: ' + passed + ' checks passed');
}

// ------------------------------------------------------------------ sampler tracks: drop, "+ track" menu, remove
function waitFor(cond, what) {
  return new Promise(function (resolve, reject) {
    var t0 = Date.now();
    (function poll() {
      if (cond()) return resolve();
      if (Date.now() - t0 > 3000) return reject(new Error('timed out waiting for ' + what));
      setTimeout(poll, 5);
    })();
  });
}
var picked = 0;
function samplerTests() {
  if (hostKind !== 'real Host.create()' || typeof host.addSampler !== 'function') { console.log('  (sampler cases skipped: need the real Host with addSampler)'); return Promise.resolve(); }
  var ed0 = function () { return host.editor(); }, events = 0;
  host.on('document', function () { events++; });
  var fileA = { name: 'Kick Loop.wav', type: 'audio/wav', arrayBuffer: function () { return Promise.resolve(new ArrayBuffer(960)); } };
  var fileB = { name: 'Snare Hit.wav', type: 'audio/wav', arrayBuffer: function () { return Promise.resolve(new ArrayBuffer(480)); } };
  var txt = { name: 'notes.txt', type: 'text/plain', arrayBuffer: function () { return Promise.resolve(new ArrayBuffer(8)); } };
  function trackNames() { return host.document().tracks.map(function (t) { return t.name; }); }
  function rowEl(n) { return mountEl.find(function (x) { return x.attrs['data-track'] === n; })[0]; }
  function bodyEl() { return mountEl.find(function (x) { return hasClass(x, 'se-body'); })[0]; }
  function menuEl() { return mountEl.find(function (x) { return hasClass(x, 'se-menu'); })[0]; }
  function menuItem(label) { return menuEl().find(function (x) { return hasClass(x, 'se-menuitem') && label.test(x.textContent); })[0]; }
  function plusBtn() { return mountEl.find(function (x) { return hasClass(x, 'se-btn') && x.textContent === '+ track'; })[0]; }
  var n0 = trackNames().length, undo0, ev0;

  // (1) drop target: dragover highlights, a text drag does not, dragleave clears
  ok(bodyEl().listeners.drop && bodyEl().listeners.dragover, 'the track list is a drop target');
  bodyEl().fire('dragover', { dataTransfer: { types: ['text/plain'] }, preventDefault: function () {} });
  ok(!hasClass(bodyEl(), 'se-drop'), 'a text drag does not highlight the track list');
  bodyEl().fire('dragenter', { dataTransfer: { types: ['Files'] }, preventDefault: function () {} });
  bodyEl().fire('dragover', { dataTransfer: { types: ['Files'] }, preventDefault: function () {} });
  ok(hasClass(bodyEl(), 'se-drop'), 'dragover with files highlights the track list');
  bodyEl().fire('dragleave', { dataTransfer: { types: ['Files'] } });
  ok(!hasClass(bodyEl(), 'se-drop'), 'dragleave clears the highlight');

  // (2) a simulated drop (one audio file, one text file) adds one sampler track and a document event
  ev0 = events; undo0 = ed0()._undo.length;
  bodyEl().fire('drop', { dataTransfer: { types: ['Files'], files: [fileA, txt] }, preventDefault: function () {} });
  return waitFor(function () { return trackNames().indexOf('Kick_Loop') >= 0; }, 'the dropped sampler track').then(function () {
    var t = host.document().tracks.filter(function (x) { return x.name === 'Kick_Loop'; })[0];
    ok(trackNames().length === n0 + 1, 'a drop of one audio file and one text file adds exactly one track (' + n0 + ' -> ' + trackNames().length + ')');
    ok(t.type === 'sampler' && (t.family || 'drums') === 'drums' && host.document().audio[t.params.buffer], 'the track is a sampler on the file just decoded, family drums');
    ok(events > ev0, "the drop caused a 'document' event (" + (events - ev0) + ')');
    ok(t.variants.A && t.variants.A.cells.every(function (c) { return c === null; }), 'the new track starts with an empty pattern');
    var names = mountEl.find(function (x) { return x.attrs['data-track']; }).map(function (x) { return x.attrs['data-track']; });
    ok(names.indexOf('Kick_Loop') === 6 && rowEl('Kick_Loop').attrs['data-fam'] === 'drums', 'the row appears under DRUMS like any track (position ' + names.indexOf('Kick_Loop') + ')');
    ok(/Kick_Loop/.test(mountEl.find(function (x) { return hasClass(x, 'se-dtitle') && /^PATTERN/.test(x.textContent); })[0].textContent), 'the new track is selected and its PATTERN face shows');
    // (3) "+ track" -> "Sampler track from file..." uses Project.pickAudio then host.addSampler
    sb.Project = { pickAudio: function () { picked++; return Promise.resolve(fileB); } };
    plusBtn().fire('click');
    ok(menuEl() && menuItem(/Sampler track from file/), 'the + track control opens a menu with "Sampler track from file..."');
    menuItem(/Sampler track from file/).fire('click');
    return waitFor(function () { return trackNames().indexOf('Snare_Hit') >= 0; }, 'the picked sampler track');
  }).then(function () {
    ok(picked === 1, 'Project.pickAudio was called once');
    ok(!menuEl(), 'the menu closed after the choice');
    // (4) the fresh row is editable: the first step toggle makes the current section play variant A (one undo entry)
    var u = ed0()._undo.length, secIdx = host.transport.pos().section, secName = host.document().sections[secIdx].name;
    ok(!host.document().sections[secIdx].play.Snare_Hit, 'a fresh sampler is not played by the current section yet');
    rowEl('Snare_Hit').find(function (x) { return x.attrs['data-i'] === '2'; })[0].fire('click');
    var sec = host.document().sections[secIdx], tr = host.document().tracks.filter(function (x) { return x.name === 'Snare_Hit'; })[0];
    ok(sec.play.Snare_Hit && tr.variants[sec.play.Snare_Hit].cells[2], 'the first step toggle makes ' + secName + ' play the sampler and sets the step');
    ok(ed0()._undo.length === u + 1, 'that first edit is one undo entry (+' + (ed0()._undo.length - u) + ')');
    // (5) remove from the row's context menu: one undo entry; undo brings the track and its play back
    var u2 = ed0()._undo.length, ev1 = events;
    rowEl('Snare_Hit').fire('contextmenu', { clientX: 10, clientY: 10, preventDefault: function () {} });
    ok(menuEl() && menuItem(/Remove track/), 'a sampler row has a context menu with "Remove track"');
    menuItem(/Remove track/).fire('click');
    ok(trackNames().indexOf('Snare_Hit') < 0 && !rowEl('Snare_Hit'), 'Remove track removes the sampler track and its row');
    ok(ed0()._undo.length === u2 + 1, 'removing a track is one undo entry (+' + (ed0()._undo.length - u2) + ')');
    ok(events === ev1 + 1, "removing a track emits one 'document' event");
    ed0().undo(); host.commit();
    ok(trackNames().indexOf('Snare_Hit') >= 0 && !!rowEl('Snare_Hit'), 'undo brings the removed track back, with its row');
    ok(host.document().sections[secIdx].play.Snare_Hit, 'undo also restores the section play entry');
    // (6) header menu: Remove track acts on the selected sampler and is disabled for a built-in track
    view.select('kick');
    plusBtn().fire('click');
    ok(menuItem(/Remove track/).attrs.disabled !== undefined, 'the header menu disables Remove track on a built-in track');
    menuItem(/Remove track/).fire('click');
    ok(trackNames().indexOf('kick') >= 0, 'a disabled Remove track does nothing');
    plusBtn().fire('click');                       // toggles the menu closed
    view.select('Kick_Loop');
    plusBtn().fire('click');
    menuItem(/Remove track/).fire('click');
    ok(trackNames().indexOf('Kick_Loop') < 0 && trackNames().length === n0 + 1, 'the header menu removes the selected sampler track');
    ok(!/Kick_Loop/.test(mountEl.find(function (x) { return hasClass(x, 'se-dtitle') && /^PATTERN/.test(x.textContent); })[0].textContent), 'the selection moved off the removed track');
  });
}


// ------------------------------------------------------------------ programs: folder / several files -> one track, .sfz -> import (stub host)
function programTests() {
  var calls = { add: [], imp: [] }, stub = Object.create(host);
  stub.addSampler = function (src, o) { calls.add.push([src, o]); return Promise.resolve('Stub_' + calls.add.length); };
  stub.importProgram = function (src, o) { calls.imp.push([src, o]); return Promise.resolve({ id: 'prog' + calls.imp.length, warnings: ['w'], missing: [] }); };
  var el2 = new FakeNode('div'), view2 = sb.SystemEditor.mount(el2, stub);
  var body2 = el2.find(function (x) { return hasClass(x, 'se-body'); })[0];
  function mk(name, type) { return { name: name, type: type || 'audio/wav', arrayBuffer: function () { return Promise.resolve(new ArrayBuffer(8)); } }; }
  function fileEntry(dir, f) { return { isFile: true, isDirectory: false, name: f.name, fullPath: '/' + dir + '/' + f.name, file: function (cb) { cb(f); } }; }
  function dirEntry(name, kids) {
    return { isFile: false, isDirectory: true, name: name, fullPath: '/' + name, createReader: function () { var done = false; return { readEntries: function (cb) { if (done) cb([]); else { done = true; cb(kids.map(function (k) { return fileEntry(name, k); })); } } }; } };
  }
  function drop(dt) { body2.fire('drop', { dataTransfer: dt, preventDefault: function () {} }); }
  function statusText() { return el2.find(function (x) { return hasClass(x, 'se-status'); })[0].textContent; }
  var empty = '................', kick = mk('kick.wav'), snare = mk('snare.wav'), note = mk('readme.txt', 'text/plain');
  var sfz = mk('Kit.sfz', ''), sfz2 = mk('kit2.sfz', '');
  return Promise.resolve().then(function () {
    // (a) a dropped folder: walked through webkitGetAsEntry, non-audio skipped, one call with a folder map named after the folder
    drop({ types: ['Files'], files: [], items: [{ webkitGetAsEntry: function () { return dirEntry('Kit', [kick, snare, note]); } }] });
    return waitFor(function () { return calls.add.length === 1; }, 'the folder drop');
  }).then(function () {
    var c = calls.add[0];
    ok(c[0] && !Array.isArray(c[0]) && Object.keys(c[0]).sort().join() === 'Kit/kick.wav,Kit/snare.wav' && c[0]['Kit/kick.wav'] === kick, 'a dropped folder calls host.addSampler once with a {relativePath: File} map of its audio files');
    ok(c[1].name === 'Kit' && c[1].family === 'drums' && c[1].pattern === empty, 'the folder track is named after the folder, family drums, empty pattern');
    // (b) several audio files dropped together: one track from a file list
    drop({ types: ['Files'], files: [kick, snare, mk('hat.wav')] });
    return waitFor(function () { return calls.add.length === 2; }, 'the multi-file drop');
  }).then(function () {
    var c = calls.add[1];
    ok(Array.isArray(c[0]) && c[0].length === 3 && c[0][0] === kick && c[1].name === undefined && c[1].family === 'drums', 'several audio files make one addSampler call with the file list (one track)');
    // (c) one audio file: as before, a plain sampler
    drop({ types: ['Files'], files: [kick] });
    return waitFor(function () { return calls.add.length === 3; }, 'the single-file drop');
  }).then(function () {
    var c = calls.add[2];
    ok(c[0] === kick && c[1].name === 'kick', 'a single audio file still makes a plain sampler (the file itself, name from the file)');
    // (d) an .sfz with its samples: importProgram, then a track that plays the program
    drop({ types: ['Files'], files: [sfz, kick, snare] });
    return waitFor(function () { return calls.imp.length === 1 && calls.add.length === 4; }, 'the sfz drop');
  }).then(function () {
    var ci = calls.imp[0], ca = calls.add[3];
    ok(ci[0] === sfz && ci[1].path === 'Kit.sfz' && Object.keys(ci[1].files).sort().join() === 'kick.wav,snare.wav', 'a dropped .sfz calls host.importProgram(file, {files, path}) with its samples as the folder map');
    ok(ca[0] === null && ca[1].program === 'prog1' && ca[1].name === 'Kit' && ca[1].pattern === empty, 'the imported program gets a new sampler track (addSampler {program})');
    return waitFor(function () { return /1 warning/.test(statusText()); }, 'the import status');
  }).then(function () {
    ok(/1 warning/.test(statusText()), 'import warnings show in the status line (' + statusText() + ')');
    // (e) the menu: Sampler track from folder... and Import SFZ...
    var picks = [];
    sb.Project = { pickFiles: function (o) { picks.push(o); return Promise.resolve(o.directory
      ? [Object.assign(mk('a.wav'), { webkitRelativePath: 'Drums/a.wav' }), Object.assign(mk('b.wav'), { webkitRelativePath: 'Drums/b.wav' })]
      : [sfz2, kick]); }, pickAudio: sb.Project && sb.Project.pickAudio };
    function plus() { return el2.find(function (x) { return hasClass(x, 'se-btn') && x.textContent === '+ track'; })[0]; }
    function item(re) { return el2.find(function (x) { return hasClass(x, 'se-menuitem') && re.test(x.textContent); })[0]; }
    plus().fire('click');
    ok(item(/Sampler track from folder/) && item(/Import SFZ/), 'the + track menu lists "Sampler track from folder..." and "Import SFZ..."');
    item(/Sampler track from folder/).fire('click');
    return waitFor(function () { return calls.add.length === 5; }, 'the folder pick').then(function () {
      var c = calls.add[4];
      ok(picks[0].directory === true && picks[0].multiple === true, 'Sampler track from folder asks the picker for a directory');
      ok(Object.keys(c[0]).sort().join() === 'Drums/a.wav,Drums/b.wav' && c[1].name === 'Drums', 'the picked folder becomes one mapped sampler track named after it');
      plus().fire('click'); item(/Import SFZ/).fire('click');
      return waitFor(function () { return calls.imp.length === 2 && calls.add.length === 6; }, 'the sfz pick');
    }).then(function () {
      ok(/\.sfz/.test(picks[1].accept) && calls.imp[1][0] === sfz2 && calls.imp[1][1].path === 'kit2.sfz' && calls.add[5][1].program === 'prog2', 'Import SFZ picks an .sfz (and samples), imports it and adds the program track');
    });
  }).then(function () { view2.dispose(); }, function (e) { view2.dispose(); throw e; });
}


// ------------------------------------------------------------------ drum machines: kits and single voices from the + track menu
function drumTests() {
  if (hostKind !== 'real Host.create()' || !sb.Drums) { console.log('  (drum cases skipped: need the real Host and Drums)'); return Promise.resolve(); }
  function plus() { return mountEl.find(function (x) { return hasClass(x, 'se-btn') && x.textContent === '+ track'; })[0]; }
  function item(re) { return mountEl.find(function (x) { return hasClass(x, 'se-menuitem') && re.test(x.textContent); })[0]; }
  function types() { return host.document().tracks.map(function (t) { return t.type || t.inst; }); }
  function undoN() { return host.editor()._undo.length; }
  var n0 = host.document().tracks.length, u0 = undoN(), expect808 = ['bd808', 'sd808', 'cp808', 'ch808', 'oh808', 'cb808', 'lt808', 'mt808', 'ht808'];
  plus().fire('click');
  ok(item(/RC-808 kit/) && item(/RC-909 kit/) && item(/Drum voice/), 'the + track menu lists RC-808 kit, RC-909 kit and Drum voice...');
  item(/RC-808 kit/).fire('click');
  var d = host.document(), added = d.tracks.slice(n0);
  ok(added.length === 9 && added.map(function (t) { return t.type; }).join() === expect808.join(), 'RC-808 kit adds nine tracks with the core voice types (' + added.map(function (t) { return t.type; }).join(',') + ')');
  ok(undoN() === u0 + 1, 'the 808 kit is one undo entry (+' + (undoN() - u0) + ')');
  ok(added.every(function (t) { return t.family === 'drums' && t.variants.A.cells.every(function (c) { return c === null; }); }), 'kit tracks are family drums with an empty pattern');
  var names = mountEl.find(function (x) { return x.attrs['data-track']; }).map(function (x) { return x.attrs['data-track']; });
  ok(names.indexOf('bd808') >= 0 && names.indexOf('bd808') <= 6 + 9 + 1 && mountEl.find(function (x) { return x.attrs['data-track'] === 'bd808'; })[0].attrs['data-fam'] === 'drums', 'kit rows render under DRUMS');
  host.editor().undo(); host.commit();
  ok(host.document().tracks.length === n0, 'one undo removes the whole kit');
  var u1 = undoN(); plus().fire('click'); item(/RC-909 kit/).fire('click');
  var a9 = host.document().tracks.slice(n0).map(function (t) { return t.type; });
  ok(a9.join() === 'bd909,sd909,cp909,ch909,oh909,lt909,mt909,ht909,rs909,cr909,rd909' && undoN() === u1 + 1, 'RC-909 kit adds eleven tracks in one undo entry (' + a9.length + ')');
  host.editor().undo(); host.commit();
  // single voice through the submenu
  var n1 = host.document().tracks.length, u2 = undoN();
  plus().fire('click'); item(/Drum voice/).fire('click');
  var voices = mountEl.find(function (x) { return hasClass(x, 'se-menuitem'); });
  ok(voices.length === sb.Drums.types().length && /Cowbell|cb808/.test(voices.map(function (v) { return v.textContent; }).join()), 'Drum voice... lists every Drums type (' + voices.length + ')');
  item(/^cy808/).fire('click');
  ok(host.document().tracks.length === n1 + 1 && types()[n1] === 'cy808' && undoN() === u2 + 1, 'a single voice adds one track of that type in one undo entry');
  plus().fire('click'); item(/Drum voice/).fire('click'); item(/^cy808/).fire('click');
  ok(host.document().tracks.slice(-1)[0].name === 'cy808_2', 'a second copy of a voice gets a unique track name');
  return Promise.resolve();
}

// ------------------------------------------------------------------ the sampled RC-909 kit (Pressing Crew G2; engine/sampled909.js, K1)
function sampledTests() {
  if (hostKind !== 'real Host.create()' || !sb.Drums) { console.log('  (sampled 909 cases skipped: need the real Host and Drums)'); return Promise.resolve(); }
  function plus() { return mountEl.find(function (x) { return hasClass(x, 'se-btn') && x.textContent === '+ track'; })[0]; }
  function items() { return mountEl.find(function (x) { return hasClass(x, 'se-menuitem'); }); }
  function item(re) { return items().filter(function (x) { return re.test(x.textContent); })[0]; }
  function undoN() { return host.editor()._undo.length; }
  function close() { var m = mountEl.find(function (x) { return hasClass(x, 'se-menu'); })[0]; if (m) plus().fire('click'); }
  plus().fire('click');
  var off = item(/RC-909 kit \(sampled\)/);
  ok(off && off.disabled && /not on this page/.test(off.textContent), 'without sampled909.js the sampled kit is listed, disabled, with its reason (' + (off && off.textContent) + ')');
  close();
  load('engine/sampled909.js');
  ok(!!sb.Sampled909, 'sampled909.js loads');
  var n0 = host.document().tracks.length, u0 = undoN();
  plus().fire('click');
  var on = item(/RC-909 kit \(sampled\)/);
  ok(on && !on.disabled && item(/^RC-909 kit$/), '"RC-909 kit (sampled)" sits beside "RC-909 kit" and is enabled');
  on.fire('click');
  var a = host.document().tracks.slice(n0);
  ok(a.map(function (t) { return t.type; }).join() === 'bd909s,sd909s,cp909s,ch909s,oh909s,lt909s,mt909s,ht909s,rs909s,cr909s,rd909s' && a.every(function (t) { return t.inst === t.type && t.family === 'drums'; }) && undoN() === u0 + 1,
    'the sampled kit adds eleven sampled voices in one undo entry (' + a.map(function (t) { return t.type; }).join(',') + ')');
  plus().fire('click'); item(/Drum voice/).fire('click');
  ok(items().length === sb.Drums.types().length + 11 && item(/^bd909s .*\(sampled\)/), 'Drum voice... also lists the eleven sampled voices, labelled (sampled)');
  close();
  view.select('sd909s');
  plus().fire('click');
  var rm = item(/Remove track/);
  ok(rm && !rm.disabled && /sd909s/.test(rm.textContent), 'Remove track is offered for a sampled voice (' + (rm && rm.textContent) + ')');
  var u1 = undoN(); rm.fire('click');
  ok(!host.document().tracks.some(function (t) { return t.name === 'sd909s'; }) && undoN() === u1 + 1, 'Remove track removes the sampled voice, one undo entry');
  host.editor().undo(); host.commit(); host.editor().undo(); host.commit();
  ok(host.document().tracks.length === n0, 'undo brings the document back');
  return Promise.resolve();
}

// Operator Crew D1, C1 finding 1: a click on a step of a track the current section does not play used to do nothing;
// it now gives the section an empty pattern and sets the step, in one undo step, and says so in the status line
function inertTests() {
  if (hostKind !== 'real Host.create()') { console.log('  (inert-cell cases skipped: need the real Host)'); return Promise.resolve(); }
  function rowOf(n) { return mountEl.find(function (x) { return x.attrs['data-track'] === n; })[0]; }
  var ed = host.editor(), si = host.transport.pos().section, sec = host.document().sections[si], name = 'kick';
  ed.setPlay(sec.name, name, null); host.commit();
  var before = Object.keys(host.document().tracks.filter(function (t) { return t.name === name; })[0].variants), u = ed._undo.length;
  ok(!host.document().sections[si].play[name], 'set-up: ' + sec.name + ' does not play ' + name);
  view.update();
  rowOf(name).find(function (x) { return x.attrs['data-i'] === '3'; })[0].fire('click');
  var d = host.document(), L = d.sections[si].play[name], tr = d.tracks.filter(function (t) { return t.name === name; })[0];
  var v = L && tr.variants[L], others = v ? v.cells.filter(function (c, k) { return c && k !== 3; }).length : -1;
  ok(typeof L === 'string' && before.indexOf(L) < 0 && v && v.bars === 1 && v.cells[3] && others === 0, 'a click on an empty track gives ' + sec.name + ' a new empty pattern (' + L + ') with only that step set');
  ok(host.editor()._undo.length === u + 1, 'that click is one undo step (+' + (host.editor()._undo.length - u) + ')');
  var st = mountEl.find(function (x) { return hasClass(x, 'se-status'); })[0];
  ok(st && st.textContent === 'New pattern ' + L + ' for ' + name + ' in ' + sec.name + '.', 'the status line says so (' + (st && st.textContent) + ')');
  host.editor().undo(); host.commit();
  d = host.document();
  ok(!d.sections[si].play[name] && !Object.prototype.hasOwnProperty.call(d.tracks.filter(function (t) { return t.name === name; })[0].variants, L), 'undo removes the pattern and the play entry together');
  host.editor().undo(); host.commit();
  ok(host.document().sections[si].play[name], 'set-up undone');
  return Promise.resolve();
}

// Operator Crew D1, C1 findings 8 and 2: a classic synth from the + track menu is named by its model and its device
// gets an Open panel button; the track list and the device row are two regions with a bar between them
function classicTests() {
  if (hostKind !== 'real Host.create()' || !sb.Classics) { console.log('  (classic synth cases skipped: need the real Host and Classics)'); return Promise.resolve(); }
  function plus() { return mountEl.find(function (x) { return hasClass(x, 'se-btn') && x.textContent === '+ track'; })[0]; }
  function item(re) { return mountEl.find(function (x) { return hasClass(x, 'se-menuitem') && re.test(x.textContent); })[0]; }
  var keepP = sb.Panels, keepOpen = sb.Windows.open, keepSel = sb.Windows.onSelect, opened = [];
  sb.Windows.onSelect = function () {};           // the real windows.js would draw a panel through the stub below
  sb.Panels = { for: function (dev) { return dev && dev.type === 'tb303' ? 'rc303' : null; } };
  sb.Windows.open = function (id, h, o) { opened.push([id, h === host, o && o.view]); };
  plus().fire('click');
  var it = item(/RC-303/);
  ok(!!it, 'the + track menu offers the RC-303');
  it.fire('click');
  var names = host.document().tracks.map(function (t) { return t.name; });
  ok(names.indexOf('RC-303') >= 0 && names.indexOf('tb303') < 0, 'a new 303 track is named by the model: RC-303');
  var st = mountEl.find(function (x) { return hasClass(x, 'se-status'); })[0];
  ok(/^Added track RC-303 \(bass line synth\)/.test(st.textContent), 'the status names the track and what it is (' + st.textContent + ')');
  var btn = mountEl.find(function (x) { return hasClass(x, 'se-openpanel'); });
  ok(btn.length === 1 && btn[0].textContent === 'Open panel', 'its device shows one Open panel button');
  btn[0].fire('click');
  ok(opened.length === 1 && opened[0][0] === 'track:RC-303' && opened[0][1] && opened[0][2] === 'panel', 'Open panel opens the window on the panel view (' + JSON.stringify(opened) + ')');
  plus().fire('click'); item(/RC-303/).fire('click');
  ok(host.document().tracks.some(function (t) { return t.name === 'RC-303_2'; }), 'a second one is RC-303_2');
  view.select('kick');
  ok(mountEl.find(function (x) { return hasClass(x, 'se-openpanel'); }).length === 0, 'a device with no panel has no Open panel button');
  sb.Panels = keepP; sb.Windows.open = keepOpen; sb.Windows.onSelect = keepSel;
  host.editor().undo(); host.commit(); host.editor().undo(); host.commit();
  // finding 2: regions
  var se = mountEl.find(function (x) { return hasClass(x, 'se'); })[0], kids = se.children.map(function (x) { return x.className; });
  ok(kids.join('|') === 'se-tracks|se-split|se-devrow', 'the editor is the track list, a bar, then the device row (' + kids.join('|') + ')');
  var bar = se.children[1];
  ok(bar.attrs.role === 'separator' && bar.attrs.tabindex === '0' && bar.attrs['aria-valuenow'] === '40', 'the bar is a focusable separator at 40 %');
  bar.fire('keydown', { key: 'ArrowUp', preventDefault: function () {} });
  ok(bar.attrs['aria-valuenow'] === '45', 'ArrowUp gives the device row 5 % more');
  bar.fire('dblclick');
  ok(bar.attrs['aria-valuenow'] === '40', 'double-click puts it back at 40 %');
  return Promise.resolve();
}

// E1 (ruling 12): the inserts bar (left, right, remove), the comp's Key menu and "+ Insert", on the real Host
function insertTests() {
  if (hostKind !== 'real Host.create()' || !sb.Processors) { console.log('  (insert cases skipped: need the real Host)'); return Promise.resolve(); }
  function devrow() { return mountEl.find(function (x) { return hasClass(x, 'se-devrow'); })[0]; }
  function btn(re) { return devrow().find(function (x) { return hasClass(x, 'se-btn') && (re.test(x.attrs['aria-label'] || '') || re.test(x.textContent)); }); }
  function item(re) { return mountEl.find(function (x) { return hasClass(x, 'se-menuitem') && re.test(x.textContent); })[0]; }
  function chainOf(t) { return (host.editor().track(t).chain || []).map(function (e) { return typeof e === 'string' ? e : (Array.isArray(e) ? e[0] : (e.name || e.type)); }); }
  view.select('bass');
  var before = chainOf('bass'), u0 = host.editor()._undo.length;
  var add = btn(/^\+ Insert$/)[0];
  ok(!!add && add.attrs['aria-haspopup'] === 'menu' && /Add an effect unit to bass/.test(add.attrs['aria-label']), '"+ Insert" is a labelled menu button on the bass device row');
  add.fire('click');
  var types = mountEl.find(function (x) { return hasClass(x, 'se-menuitem'); }).map(function (x) { return x.textContent; });
  ok(types.indexOf('comp') >= 0 && types.indexOf('truepeak') >= 0 && types.indexOf('plate') >= 0 && types.indexOf('room') >= 0 && types.indexOf('sidechain') < 0 && add.attrs['aria-expanded'] === 'true', 'the menu lists the insert types (' + types.length + ': ' + types.join(' ') + '), not the sidechain');
  item(/^comp$/).fire('click');
  var after = chainOf('bass');
  ok(after.length === before.length + 1 && after[after.length - 1] === 'comp' && host.editor()._undo.length === u0 + 1, 'choosing comp appends it to the bass chain, one undo step (' + after.join(',') + ')');
  ok(host.devices().some(function (d) { return d.id === 'track:bass:comp'; }), 'the new comp is a device: track:bass:comp');
  var key = btn(/^Key input of comp/)[0];
  ok(!!key && key.textContent === 'Key: Self' && key.attrs['aria-haspopup'] === 'menu', 'the comp shows "Key: Self", a labelled menu button');
  key.fire('click');
  var kitems = mountEl.find(function (x) { return hasClass(x, 'se-menuitem'); }).map(function (x) { return x.textContent; });
  ok(/Self/.test(kitems[0]) && kitems.indexOf('kick') >= 0 && kitems.indexOf('bass') < 0 && kitems.length === host.document().tracks.length, 'the Key menu lists Self and the other tracks, not bass (' + kitems.length + ')');
  item(/^kick$/).fire('click');
  var idx = after.length - 1, ent = host.editor().track('bass').chain[idx];
  ok(ent.key === 'kick', 'picking kick stores key: "kick" on the entry');
  key = btn(/^Key input of comp/)[0];
  ok(key && key.textContent === 'Key: kick', 'the button now reads "Key: kick"');
  // the round trip through a project file
  var back = sb.SongDoc.load(sb.SongDoc.save(host.document()));
  ok(back.tracks.filter(function (t) { return t.name === 'bass'; })[0].chain[idx].key === 'kick', 'SongDoc save and load keep the key (Project.serialize and parse: fx-check section 7)');
  // move left, right, disabled ends
  var left = btn(/^Move comp earlier/)[0], right = btn(/^Move comp later/)[0];
  ok(left && right && right.disabled === true && (idx === 0 ? left.disabled : !left.disabled), 'the last insert: right disabled, left enabled');
  if (idx > 0) {
    left.fire('click');
    var moved = chainOf('bass');
    ok(moved[idx - 1] === 'comp' && moved.length === after.length && host.editor().track('bass').chain[idx - 1].key === 'kick', 'left moves comp one place earlier; its key goes with it (' + moved.join(',') + ')');
    btn(/^Move comp later/)[0].fire('click');
    ok(chainOf('bass')[idx] === 'comp', 'right moves it back');
  }
  // a second comp gets its own name; undo
  btn(/^\+ Insert$/)[0].fire('click'); item(/^comp$/).fire('click');
  ok(chainOf('bass').indexOf('comp2') >= 0 && host.devices().some(function (d) { return d.id === 'track:bass:comp2'; }), 'a second comp is named comp2 with its own device');
  host.editor().undo(); host.commit();
  ok(chainOf('bass').indexOf('comp2') < 0, 'undo takes it away');
  // remove
  btn(/^Remove comp from bass/)[0].fire('click');
  ok(chainOf('bass').join() === before.join(), 'remove takes the comp out: the chain is as it was (' + chainOf('bass').join(',') + ')');
  ok(!btn(/^Key input of comp/).length, 'and its Key button is gone');
  // every insert bar button is a real button with an accessible name
  var all = devrow().find(function (x) { return hasClass(x, 'se-insbtn'); });
  ok(all.length > 0 && all.every(function (x) { return x.tagName === 'BUTTON' && x.attrs.type === 'button' && !!x.attrs['aria-label']; }), 'every insert control is a <button> with an aria-label (' + all.length + ')');
  var bars = devrow().find(function (x) { return hasClass(x, 'se-dbar') && x.attrs.role === 'toolbar'; });
  ok(bars.length >= 1 && bars.every(function (b) { return /insert on bass/.test(b.attrs['aria-label']); }), 'each insert bar is a toolbar labelled "<unit> insert on bass" (' + bars.length + ')');
  // ruling 15: the master's true-peak stage has an Off/On button beside its chip
  var tpb = btn(/^True-peak stage after the master limiter/)[0];
  ok(!!tpb && tpb.textContent === 'Off' && tpb.attrs['aria-pressed'] === 'false' && tpb.tagName === 'BUTTON', 'the master tp chip has an Off button (aria-pressed false)');
  tpb.fire('click');
  tpb = btn(/^True-peak stage after the master limiter/)[0];
  ok(host.getParam('master.tp.on') === true && host.document().master.tp.on === true && tpb.textContent === 'On' && tpb.attrs['aria-pressed'] === 'true', 'clicking it turns the stage on, stored in the document (master.tp.on)');
  tpb.fire('click');
  ok(host.getParam('master.tp.on') === false && btn(/^True-peak stage after the master limiter/)[0].textContent === 'Off', 'clicking again turns it off');
  delete host.document().master.tp; host.commit();
  // back to the document the other checks expect
  while (host.editor()._undo.length > u0) host.editor().undo();
  host.commit();
  ok(chainOf('bass').join() === before.join(), 'undo back to the start');
  view.select('kick');
  return Promise.resolve();
}

samplerTests().then(programTests).then(drumTests).then(sampledTests).then(inertTests).then(classicTests).then(insertTests).then(finish, function (e) { console.log('FAIL: ' + e.message); process.exitCode = 1; });
