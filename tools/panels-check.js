#!/usr/bin/env node
/* Check for app/ui/panels.js (Patch Crew P4) in Node: a fake DOM, the real engine and Host (no audio), the real Windows.
 *   node tools/panels-check.js        prints "OK: N checks passed" and exits 0, else names the failing check and exits 1.
 * Covers: the registry; an HVT-808 with some voices present and some absent; a knob gesture = one host.hold and the right
 * setParam path; keys, wheel, double-click home; step keys toggling the document with one undo entry each (accent too); the
 * add affordance adding a track; the HVT-909; a bridge-like host (no document/editor); the windows.js Panel view; dispose
 * leaving no listeners. Synth panels: HVT-303 and HVT-D against Classics.spec (every spec row has a control, every control a
 * spec row; a renamed row is skipped, not left dead), the 303's step section (select, note keys, octave, accent, slide, rest,
 * one undo entry each), HVT-106 against a stub spec from P3's table (radios, lamp switches, a stepped fader). Step sequencers
 * (Showroom Crew W2): HVT-D (REC, note entry, ratchet, length, portrait with octave keys) and HVT-106 (chord notes, COPY).
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var APP = path.join(__dirname, '..', 'app');

// ------------------------------------------------------------------ fake DOM (with listener accounting)
var LIVE = { n: 0 };
function Node_(tag) {
  this.tagName = String(tag).toUpperCase(); this.children = []; this.parentNode = null; this.style = {}; this.attrs = {};
  this.className = ''; this._text = ''; this.listeners = {}; this.hidden = false; this.id = '';
  var self = this;
  this.classList = {
    toggle: function (c, on) { var p = self.className.split(/\s+/).filter(Boolean), i = p.indexOf(c); if (on === undefined) on = i < 0; if (on && i < 0) p.push(c); else if (!on && i >= 0) p.splice(i, 1); self.className = p.join(' '); return on; },
    contains: function (c) { return self.className.split(/\s+/).indexOf(c) >= 0; }, add: function (c) { this.toggle(c, true); }, remove: function (c) { this.toggle(c, false); }
  };
  this.style.setProperty = function (k, v) { self.style[k] = v; };
}
Node_.prototype.appendChild = function (c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; };
Node_.prototype.insertBefore = function (c, ref) { if (c.parentNode) c.parentNode.removeChild(c); var i = this.children.indexOf(ref); c.parentNode = this; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; };
Node_.prototype.removeChild = function (c) { var i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; };
Node_.prototype.replaceChild = function (n, o) { var i = this.children.indexOf(o); if (i >= 0) { this.children[i] = n; n.parentNode = this; o.parentNode = null; } return o; };
Object.defineProperty(Node_.prototype, 'firstChild', { get: function () { return this.children[0] || null; } });
Object.defineProperty(Node_.prototype, 'lastChild', { get: function () { return this.children[this.children.length - 1] || null; } });
Object.defineProperty(Node_.prototype, 'textContent', {
  get: function () { return this._text + this.children.map(function (c) { return c.textContent; }).join(''); },
  set: function (v) { this.children = []; this._text = String(v); }
});
Object.defineProperty(Node_.prototype, 'clientWidth', { get: function () { return 900; } });
Object.defineProperty(Node_.prototype, 'clientHeight', { get: function () { return 600; } });
Object.defineProperty(Node_.prototype, 'offsetWidth', { get: function () { return 900; } });
Object.defineProperty(Node_.prototype, 'offsetHeight', { get: function () { return 600; } });
Node_.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); if (k === 'class') this.className = String(v); };
Node_.prototype.getAttribute = function (k) { return k === 'class' ? this.className : (Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null); };
Node_.prototype.removeAttribute = function (k) { delete this.attrs[k]; };
Node_.prototype.addEventListener = function (t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); LIVE.n++; };
Node_.prototype.removeEventListener = function (t, fn) { var l = this.listeners[t] || [], i = l.indexOf(fn); if (i >= 0) { l.splice(i, 1); LIVE.n--; } };
Node_.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, right: 900, bottom: 20, width: 900, height: 20 }; };
Node_.prototype.focus = function () { if (fakeDoc.activeElement && fakeDoc.activeElement !== this) fakeDoc.activeElement.fire('blur'); fakeDoc.activeElement = this; this.fire('focus'); };
Node_.prototype.contains = function (n) { for (; n; n = n.parentNode) if (n === this) return true; return false; };
Node_.prototype.closest = function () { return null; };
Node_.prototype.fire = function (t, ev) {
  ev = ev || {}; ev.target = ev.target || this; ev.preventDefault = ev.preventDefault || function () { ev.defaultPrevented = true; }; ev.stopPropagation = ev.stopPropagation || function () {};
  (this.listeners[t] || []).slice().forEach(function (f) { f(ev); });
  return ev;
};
Node_.prototype.walk = function (fn) { fn(this); this.children.forEach(function (c) { c.walk(fn); }); };
Node_.prototype.find = function (pred) { var out = []; this.walk(function (n) { if (pred(n)) out.push(n); }); return out; };
function listenersUnder(n) { var c = 0; n.walk(function (x) { for (var k in x.listeners) c += x.listeners[k].length; }); return c; }

var head = new Node_('head'), byId = {};
var fakeDoc = {
  head: head, body: new Node_('body'), activeElement: null, documentElement: null,
  createElement: function (t) { return new Node_(t); },
  createElementNS: function (ns, t) { return new Node_(t); },
  createTextNode: function (s) { var n = new Node_('#text'); n._text = String(s); return n; },
  getElementById: function (id) { return byId[id] || null; },
  addEventListener: function () {}, removeEventListener: function () {}
};
var winLayer = new Node_('div'); winLayer.id = 'windows'; byId.windows = winLayer; fakeDoc.body.appendChild(winLayer);
var origAppend = head.appendChild;
head.appendChild = function (c) { if (c.id) byId[c.id] = c; return origAppend.call(head, c); };

var timers = [];
var sb = { console: console, Math: Math, JSON: JSON, Date: Date, Float32Array: Float32Array, Uint8Array: Uint8Array, Promise: Promise,
  setTimeout: function (fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }, clearTimeout: clearTimeout,
  requestAnimationFrame: function () { return 0; }, cancelAnimationFrame: function () {}, innerWidth: 1280, innerHeight: 860,
  location: { search: '' }, localStorage: { _d: {}, getItem: function (k) { return this._d[k] || null; }, setItem: function (k, v) { this._d[k] = String(v); }, removeItem: function (k) { delete this._d[k]; } } };
sb.window = sb; sb.document = fakeDoc; sb.globalThis = sb; sb.URLSearchParams = URLSearchParams;
vm.createContext(sb);
function load(rel) { vm.runInContext(fs.readFileSync(path.join(APP, rel), 'utf8'), sb, { filename: rel }); }
['engine/core.js', 'engine/programs.js', 'engine/synths.js', 'engine/drums.js', 'engine/sampled909.js', 'engine/classics.js', 'engine/processors.js', 'engine/songdoc.js', 'engine/sequencer.js', 'engine/song.js', 'engine/host.js',
 'ui/widgets.js', 'ui/faces.js', 'ui/facedefs.js', 'ui/panels.js', 'ui/windows.js'].forEach(load);

var passed = 0;
function ok(cond, msg) { if (!cond) { console.log('FAIL: ' + msg); process.exit(1); } passed++; }
var P = sb.Panels, host = sb.Host.create();
ok(P && typeof P.define === 'function' && typeof P.for === 'function' && typeof P.render === 'function', 'Panels.define, Panels.for, Panels.render exist');
ok(P.keys().indexOf('hvt808') >= 0 && P.keys().indexOf('hvt909') >= 0, 'hvt808 and hvt909 are registered (' + P.keys().join(',') + ')');

// spy on the host's hold / setParam
var calls = { hold: [], set: [] };
var realHold = host.hold, realSet = host.setParam;
host.hold = function (p) { calls.hold.push(p); return realHold.apply(host, arguments); };
host.setParam = function (p, v) { calls.set.push([p, v]); return realSet.apply(host, arguments); };
function undoN() { return host.editor()._undo.length; }

// a partial 808 kit: bd sd ch and lt; the rest absent
var ed = host.editor();
ed.group(function (e) { ['bd808', 'sd808', 'ch808', 'lt808'].forEach(function (t) { e.addTrack({ name: t, type: t, inst: t, family: 'drums', gain: 0.8, variants: { A: '................' } }); }); });
host.commit();
var bd = host.device('track:bd808'), kick = host.device('track:kick');
ok(bd && bd.type === 'bd808' && bd.spec && bd.spec.level, 'the Host lists the bd808 track as an instrument device with a spec');
ok(P.for(bd, host) === 'hvt808', 'Panels.for(bd808) = hvt808');
ok(P.for(host.device('track:ch808'), host) === 'hvt808', 'every 808 voice opens the HVT-808');
ok(P.for(kick, host) === null, 'a synth kick has no panel');
ok(P.for(host.device('track:bd808:channel'), host) === null, 'a channel device has no panel');

// a single-device panel is a define() and a knob
P.define('test-single', { label: 'test', size: { w: 200, h: 100 }, match: function (d) { return d.test === true; },
  build: function (K) { K.knob(K.svg, { x: 50, y: 50, r: 16, param: 'decay', label: 'decay' }); } });
var kd = Object.assign({}, kick, { test: true });
ok(P.for(kd, host) === 'test-single', 'a single-device panel matches its device');
var single = P.render(kd, host);
var sk = single.el.find(function (n) { return n.attrs.role === 'slider'; })[0];
ok(sk && sk.attrs['aria-label'] === 'decay' && sk.attrs['aria-disabled'] === 'false', 'single-device knob bound to its own device');
single.dispose();

// ---- render the HVT-808
var r = P.render(bd, host);
ok(r && r.el && typeof r.update === 'function' && typeof r.resize === 'function' && typeof r.dispose === 'function', 'render returns {el, update, resize, dispose}');
var svg = r.el.children[0];
ok(svg.tagName === 'SVG' && svg.attrs.viewBox === '0 0 1200 760' && svg.attrs.preserveAspectRatio === 'xMidYMid meet', 'one scalable SVG with a fixed aspect');
ok(/HVT-808/.test(r.el.textContent) && /HAVANTECHNO/.test(r.el.textContent), 'model name HVT-808 and the Havantechno wordmark are drawn');
ok(!/Roland|TR-808|Rhythm Composer/i.test(r.el.textContent), 'no maker logo, TR-808 badge or "Rhythm Composer"');
function sliders() { return r.el.find(function (n) { return n.attrs.role === 'slider'; }); }
function byLabel(re) { return sliders().filter(function (n) { return re.test(n.attrs['aria-label'] || ''); })[0]; }
var bdLevel = byLabel(/^BD level \(bd808\)/), cyLevel = byLabel(/^CY level \(cy808\)/), sdSnappy = byLabel(/^SD snappy/);
ok(bdLevel && bdLevel.attrs['aria-disabled'] === 'false' && bdLevel.attrs.tabindex === '0', 'BD level is live');
ok(sdSnappy && sdSnappy.attrs['aria-disabled'] === 'false', 'SD snappy is live');
ok(cyLevel && cyLevel.attrs['aria-disabled'] === 'true' && cyLevel.attrs.tabindex === '-1', 'CY (no track) is disabled');
ok(bdLevel.attrs['aria-valuemin'] === '0' && bdLevel.attrs['aria-valuemax'] === '1.5' && bdLevel.attrs['aria-valuetext'] != null, 'aria-valuemin/max/valuetext from the spec');
var cyGroup = r.el.find(function (n) { return n.attrs['data-voice'] === 'cy808'; })[0];
ok(cyGroup && cyGroup.attrs.opacity === '0.32', 'absent voice drawn dimmed');
var addCy = r.el.find(function (n) { return /Add a CYmbal track/.test(n.attrs['aria-label'] || ''); })[0];
ok(addCy && addCy.attrs.display === 'inline', 'absent voice shows its add affordance');
var addBd = r.el.find(function (n) { return /Add a Bass Drum track/.test(n.attrs['aria-label'] || ''); })[0];
ok(addBd && addBd.attrs.display === 'none', 'present voice hides its add affordance');
var tone = byLabel(/^BD tone/);
ok(tone && tone.find(function (n) { return n.attrs['data-basis'] === 'prior'; }).length === 1, 'bd808 tone (basis prior) carries the dotted ring');
ok(bdLevel.find(function (n) { return n.attrs['data-basis'] === 'prior'; }).length === 0, 'a manual/untagged param has no ring');

// ---- knob gesture: drag = one hold, setParam on bd808.level
calls.hold = []; calls.set = [];
var v0 = host.getParam('bd808.level');
bdLevel.fire('pointerdown', { button: 0, clientY: 300, pointerId: 1 });
bdLevel.fire('pointermove', { clientY: 290 }); bdLevel.fire('pointermove', { clientY: 280 }); bdLevel.fire('pointermove', { clientY: 270, shiftKey: true });
bdLevel.fire('pointerup', {});
ok(calls.hold.length === 1 && calls.hold[0] === 'bd808.level', 'one drag = one host.hold("bd808.level") (' + JSON.stringify(calls.hold) + ')');
ok(calls.set.length === 3 && calls.set.every(function (c) { return c[0] === 'bd808.level'; }), 'three moves = three setParam on bd808.level');
var v1 = host.getParam('bd808.level');
ok(Math.abs(v1 - (v0 + 1.5 * (20 / 200 + 10 / 200 * 0.1))) < 1e-6, 'drag: 200 px = whole range, Shift = x0.1 (' + v0 + ' -> ' + v1 + ')');
ok(Math.abs(parseFloat(bdLevel.attrs['aria-valuenow']) - v1) < 1e-3, 'aria-valuenow follows');
var tip = r.el.find(function (n) { return n.className === 'pn-tip'; })[0];
ok(tip && /level/.test(tip.textContent), 'a value readout shows while adjusting');
// keyboard: one press = one gesture
calls.hold = []; calls.set = [];
bdLevel.focus();
bdLevel.fire('keydown', { key: 'ArrowUp' }); bdLevel.fire('keyup', {});
bdLevel.fire('keydown', { key: 'Home' }); bdLevel.fire('keyup', {});
ok(calls.hold.length === 2 && host.getParam('bd808.level') === 0, 'arrow and Home each hold once; Home = min');
bdLevel.fire('keydown', { key: 'End' }); bdLevel.fire('keyup', {});
ok(host.getParam('bd808.level') === 1.5, 'End = max');
// wheel on the focused control: a burst holds once
calls.hold = [];
bdLevel.fire('wheel', { deltaY: -100 }); bdLevel.fire('wheel', { deltaY: 100 }); bdLevel.fire('wheel', { deltaY: 100 });
ok(calls.hold.length === 1, 'a wheel burst = one hold');
// double-click: back to the song's value
bdLevel.fire('dblclick', {});
ok(host.getParam('bd808.level') === 1, 'double-click returns to the song value (1)');
// a disabled knob ignores gestures
calls.set = [];
cyLevel.fire('pointerdown', { button: 0, clientY: 100 }); cyLevel.fire('pointermove', { clientY: 50 }); cyLevel.fire('pointerup', {});
ok(calls.set.length === 0, 'a voice with no track writes nothing');

// ---- step keys
function keys() { return r.el.find(function (n) { return /^Step \d+/.test(n.attrs['aria-label'] || ''); }); }
r.update();
ok(keys().length === 16, 'sixteen step keys');
ok(keys()[0].attrs['aria-disabled'] === 'false', 'step keys are live with a full host');
function cellsOf(name) {
  var d = host.document(), p = host.transport.pos(), sec = d.sections[sb.Panels.util.curIndex(p, d.sections)], tr = sb.Panels.util.findTrack(d, name);
  var vn = sb.Panels.util.variantName(sec, name); return vn ? tr.variants[vn].cells.slice(0, 16) : null;
}
ok(cellsOf('bd808') === null, 'the new bd808 track does not play in the current section yet');
var u0 = undoN();
keys()[2].fire('click', {});
ok(cellsOf('bd808') && cellsOf('bd808')[2] && cellsOf('bd808')[2].vel === 0.85, 'click on key 3 sets step 3 (and makes the section play the track)');
ok(undoN() === u0 + 1, 'one undo entry (+' + (undoN() - u0) + ')');
r.update();
ok(keys()[2].attrs['aria-pressed'] === 'true' && /on/.test(keys()[2].attrs['aria-label']), 'key 3 shows on');
keys()[2].fire('click', { shiftKey: true });
ok(cellsOf('bd808')[2].acc === true && undoN() === u0 + 2, 'Shift-click accents, one undo entry');
r.update();
ok(/accent/.test(keys()[2].attrs['aria-label']), 'key 3 shows the accent');
keys()[2].fire('click', {});
ok(cellsOf('bd808')[2] === null && undoN() === u0 + 3, 'click again clears the step, one undo entry');
ed.undo(); host.commit();
ok(cellsOf('bd808')[2] && cellsOf('bd808')[2].acc === true, 'undo brings the accented step back');

// instrument selection: clicking a tile moves the steps to that voice
var sdTile = r.el.find(function (n) { return n.className === 'pn-tile' && /SNARE/.test(n.textContent); })[0];
sdTile.fire('click', {}); r.update();
ok(/SD/.test(r.el.find(function (n) { return n.attrs['class'] === 'pn-info'; })[0].textContent), 'selecting SD shows its steps');
keys()[4].fire('click', {});
ok(cellsOf('sd808') && cellsOf('sd808')[4] && !cellsOf('bd808')[4], 'step key edits the selected voice');
// trims follow the selection: every SD spec param is reachable (column knobs + trims)
var sdLabels = sliders().map(function (n) { return n.attrs['aria-label']; }).filter(function (l) { return /^SD /.test(l); });
ok(Object.keys(host.device('track:sd808').spec).every(function (p) { var t = { noiseDecay: 'N.DECAY', level: 'level', tone: 'tone', snappy: 'snappy' }[p] || p; return sdLabels.some(function (l) { return l.toLowerCase().indexOf(String(t).toLowerCase()) >= 0; }); }), 'every sd808 param is on the panel (' + sdLabels.join(', ') + ')');

// paired column switch
var ltSw = r.el.find(function (n) { return n.attrs.role === 'switch' && /Low Tom/.test(n.attrs['aria-label']); })[0];
ok(ltSw && ltSw.attrs['aria-checked'] === 'false', 'LT/LC switch on LT');
ltSw.fire('click', {}); r.update();
ok(ltSw.attrs['aria-checked'] === 'true' && /LC/.test(r.el.find(function (n) { return n.attrs['class'] === 'pn-info'; })[0].textContent), 'the switch shows LC and selects it');

// ---- add affordance
var n0 = host.document().tracks.length, u1 = undoN();
addCy.fire('click', {});
ok(host.document().tracks.length === n0 + 1 && sb.Panels.util.findTrack(host.document(), 'cy808') && undoN() === u1 + 1, 'add affordance adds a cy808 track in one undo entry');
var cyT = sb.Panels.util.findTrack(host.document(), 'cy808');
ok(cyT.type === 'cy808' && cyT.inst === 'cy808' && cyT.family === 'drums', 'the added track looks like a kit-menu track');
r.update();
cyLevel = byLabel(/^CY level \(cy808\)/);
ok(cyLevel.attrs['aria-disabled'] === 'false' && addCy.attrs.display === 'none', 'after adding, the CY knobs are live and the add button hides');

// ---- update is cheap and stable; resize keeps the aspect
for (var f = 0; f < 200; f++) r.update();
r.resize(600, 600);
ok(svg.attrs.width === '600' && svg.attrs.height === String(Math.floor(760 * 600 / 1200)), 'resize fits the width and keeps the aspect (' + svg.attrs.width + 'x' + svg.attrs.height + ')');
r.resize(2000, 380);
ok(svg.attrs.height === '380' && svg.attrs.width === String(Math.floor(1200 * 380 / 760)), 'resize fits the height when that is tighter');

// ---- dispose leaves no listeners
var L0 = LIVE.n;
r.dispose();
ok(r.listenerCount() === 0 && listenersUnder(r.el) === 0, 'dispose removes every listener the panel added');
ok(LIVE.n < L0, 'the global listener count dropped');

// ---- HVT-909 with some voices absent
ed.group(function (e) { ['bd909', 'sd909', 'ch909'].forEach(function (t) { e.addTrack({ name: t, type: t, inst: t, family: 'drums', gain: 0.8, variants: { A: 'x...x...x...x...' } }); }); });
host.commit();
var r9 = P.render(host.device('track:ch909'), host);
ok(/HVT-909/.test(r9.el.textContent) && !/Roland|TR-909/.test(r9.el.textContent), 'HVT-909 drawn, no maker marks');
var s9 = r9.el.find(function (n) { return n.attrs.role === 'slider'; });
function l9(re) { return s9.filter(function (n) { return re.test(n.attrs['aria-label'] || ''); })[0]; }
ok(l9(/^CH decay \(ch909\)/).attrs['aria-disabled'] === 'false' && l9(/^OH decay \(oh909\)/).attrs['aria-disabled'] === 'true', 'CH live, OH (absent) disabled');
ok(/CH/.test(r9.el.find(function (n) { return n.attrs['class'] === 'pn-info'; })[0].textContent), 'the window\'s own voice (CH) is selected first');
calls.hold = []; calls.set = [];
var bdTune = l9(/^BD tune \(bd909\)/);
bdTune.fire('pointerdown', { button: 0, clientY: 100, pointerId: 2 }); bdTune.fire('pointermove', { clientY: 80 }); bdTune.fire('pointerup', {});
ok(calls.hold.length === 1 && calls.hold[0] === 'bd909.tune' && calls.set[0][0] === 'bd909.tune', '909 knob: one hold, path bd909.tune');
var tempo = l9(/^Tempo/);
ok(tempo && tempo.attrs['aria-valuemin'] === '37' && tempo.attrs['aria-valuemax'] === '290', 'tempo knob range 37..290 (service notes)');
calls.hold = [];
tempo.focus(); tempo.fire('keydown', { key: 'ArrowUp' }); tempo.fire('keyup', {});
ok(calls.hold[0] === 'bpm' && host.getParam('bpm') > 126, 'tempo knob holds and writes bpm');
var L9 = LIVE.n; r9.dispose();
ok(r9.listenerCount() === 0 && listenersUnder(r9.el) === 0 && LIVE.n < L9, '909 dispose removes its listeners');

// ---- a bridge-like host (Electron child window): no document/editor/commit, no transport.play
var bh = {};
['setParam', 'getParam', 'hold', 'release', 'heldCount', 'isHeld', 'device', 'devices', 'meter', 'sections', 'tracks', 'bpm'].forEach(function (n) { bh[n] = function () { return host[n].apply(host, arguments); }; });
bh.on = function () {}; bh.off = function () {};
bh.transport = { pos: function () { return host.transport.pos(); }, playing: false };
var rb = P.render(host.device('track:bd808'), bh);
var kb = rb.el.find(function (n) { return /^Step \d+/.test(n.attrs['aria-label'] || ''); });
ok(kb.length === 16 && kb[0].attrs['aria-disabled'] === 'true', 'bridge host: step keys drawn disabled');
var lvB = rb.el.find(function (n) { return /^BD level/.test(n.attrs['aria-label'] || ''); })[0];
calls.set = [];
lvB.fire('pointerdown', { button: 0, clientY: 100 }); lvB.fire('pointermove', { clientY: 90 }); lvB.fire('pointerup', {});
ok(calls.set.length === 1 && calls.set[0][0] === 'bd808.level', 'bridge host: knobs still write');
rb.dispose();

// ---- windows.js: the Panel view
sb.Windows.init({ host: host, layer: winLayer });
sb.Windows.open('track:bd808', host);
var win = winLayer.children[winLayer.children.length - 1];
var pbtn = win.find(function (n) { return n.tagName === 'BUTTON' && n.textContent === 'Panel'; })[0];
ok(pbtn && !pbtn.hidden && pbtn.attrs['aria-pressed'] === 'true', 'a drum window shows the Panel button, pressed');
ok(win.find(function (n) { return n.className === 'pn-root'; }).length === 1, 'the window body holds the panel');
var seg = pbtn.parentNode;
ok(seg.children[0] === pbtn, 'Panel comes first in the view segment');
var edBtn = seg.children[1];
var Lw = LIVE.n;
edBtn.fire('click', {});
ok(win.find(function (n) { return n.className === 'pn-root'; }).length === 0 && LIVE.n < Lw, 'Editor view disposes the panel (listeners removed)');
pbtn.fire('click', {});
ok(win.find(function (n) { return n.className === 'pn-root'; }).length === 1, 'back to the Panel view');
sb.Windows.close('track:bd808');
sb.Windows.open('track:kick', host);
win = winLayer.children[winLayer.children.length - 1];
pbtn = win.find(function (n) { return n.tagName === 'BUTTON' && n.textContent === 'Panel'; })[0];
ok(pbtn && pbtn.hidden && win.find(function (n) { return n.className === 'pn-root'; }).length === 0, 'a synth window has no Panel button (editor face as before)');
sb.Windows.close('track:kick');

// ==================================================================== synth panels
ok(['hvt303', 'hvtd', 'hvt106'].every(function (k) { return P.keys().indexOf(k) >= 0; }), 'hvt303, hvtd and hvt106 are registered');
var CL = sb.Classics;
ok(CL && CL.spec('tb303') && CL.spec('modeld'), 'Classics.spec(tb303) and (modeld) load');
function controlsOf(r) {
  var out = {};
  r.el.walk(function (n) { var p = n.attrs['data-param']; if (p) out[p] = (out[p] || 0) + 1; });
  return out;
}
function everyRow(r, spec, name) {
  var have = controlsOf(r), missing = Object.keys(spec).filter(function (p) { return !have[p]; }), extra = Object.keys(have).filter(function (p) { return !spec[p]; });
  ok(!missing.length, name + ': every spec row has a control (missing: ' + missing.join(', ') + ')');
  ok(!extra.length, name + ': every control names a spec row (extra: ' + extra.join(', ') + ')');
}
var cells303 = [36, null, 48, 36, null, 39, 36, null, 43, null, 36, 46, null, 36, 41, null].map(function (n) { return n == null ? null : { note: n, vel: 0.85, len: 1 }; });
ed.group(function (e) {
  e.addTrack({ name: 'tb303', type: 'tb303', inst: 'tb303', kind: 'melody', family: 'bass', gain: 0.8, variants: { A: { bars: 1, cells: cells303 } } });
  e.addTrack({ name: 'modeld', type: 'modeld', inst: 'modeld', kind: 'melody', family: 'bass', gain: 0.8, variants: { A: { bars: 1, cells: cells303 } } });
});
host.commit();
var d303 = host.device('track:tb303'), dD = host.device('track:modeld');
ok(d303 && dD && P.for(d303, host) === 'hvt303' && P.for(dD, host) === 'hvtd', 'tb303 opens HVT-303, modeld opens HVT-D');

// ---- HVT-303
var r3 = P.render(d303, host);
ok(/HVT-303/.test(r3.el.textContent) && !/Roland|TB-303/.test(r3.el.textContent), 'HVT-303 drawn, no maker marks');
everyRow(r3, d303.spec, 'HVT-303');
ok(!d303.spec.filterModel || (sb.Panels.b3 === true && q(r3, function (n) { return n.attrs['data-param'] === 'filterModel' && n.attrs.role === 'radiogroup'; }).length === 1),
  'HVT-303: B1\'s filterModel row, when the engine has it, is a DRAFT / CIRCUIT switch and Panels.b3 says so (' + (d303.spec.filterModel ? 'row present' : 'row absent') + ')');
if (d303.spec.filterModel) {
  var fCirc = q(r3, function (n) { return n.attrs['aria-label'] === 'Filter tier CIRCUIT'; })[0];
  fCirc.fire('click', {}); r3.update();
  ok(host.getParam('tb303.filterModel') === 'circuit' && fCirc.attrs['aria-checked'] === 'true', 'the CIRCUIT key writes filterModel circuit');
  q(r3, function (n) { return n.attrs['aria-label'] === 'Filter tier DRAFT'; })[0].fire('click', {});
  ok(host.getParam('tb303.filterModel') === 'draft', 'DRAFT writes it back');
}
function q(r, pred) { return r.el.find(pred); }
function ctl(r, p) { return q(r, function (n) { return n.attrs['data-param'] === p; })[0]; }
calls.hold = []; calls.set = [];
var cut = ctl(r3, 'cutoff');
cut.fire('pointerdown', { button: 0, clientY: 200, pointerId: 3 }); cut.fire('pointermove', { clientY: 180 }); cut.fire('pointermove', { clientY: 170 }); cut.fire('pointerup', {});
ok(calls.hold.length === 1 && calls.hold[0] === 'tb303.cutoff' && calls.set.length === 2 && calls.set[0][0] === 'tb303.cutoff', '303 cutoff drag: one hold, setParam tb303.cutoff');
calls.hold = [];
var wave = ctl(r3, 'wave'), w0 = host.getParam('tb303.wave');
wave.fire('click', {});
ok(host.getParam('tb303.wave') !== w0 && /^(saw|square)$/.test(host.getParam('tb303.wave')) && calls.hold[0] === 'tb303.wave', 'waveform switch writes the other string, one hold (' + w0 + ' -> ' + host.getParam('tb303.wave') + ')');
// step section
var sec0 = host.document().sections[host.transport.pos().section].name;
function c303() { var t = sb.Panels.util.findTrack(host.document(), 'tb303'), vn = sb.Panels.util.variantName(host.document().sections[host.transport.pos().section], 'tb303'); return vn ? t.variants[vn].cells.slice(0, 16) : null; }
function k3(re) { return q(r3, function (n) { return re.test(n.attrs['aria-label'] || ''); })[0]; }
r3.update();
var sk3 = q(r3, function (n) { return /^Step \d+/.test(n.attrs['aria-label'] || ''); });
ok(sk3.length === 16 && /Step 1: rest/.test(sk3[0].attrs['aria-label']) && c303() === null, 'sixteen step keys; the new track does not play here yet, so step 1 reads rest');
var u3 = undoN();
sk3[1].fire('click', {}); r3.update();
ok(/selected/.test(sk3[1].attrs['aria-label']) && undoN() === u3, 'clicking a step selects it (no edit)');
k3(/^Note E$/).fire('click', {});
ok(c303() && c303()[1] && c303()[1].note === 40 && undoN() === u3 + 1, 'note key E on a rest writes note 40 (E2) in one undo entry (and the section plays the track)');
r3.update();
ok(/Step 1: C2/.test(sk3[0].attrs['aria-label']), 'now the pattern shows: step 1 reads C2');
k3(/^Selected step an octave up/).fire('click', {});
ok(c303()[1].note === 52 && undoN() === u3 + 2, 'UP raises the step an octave, one undo entry');
k3(/^Accent on/).fire('click', {});
ok(c303()[1].acc === true && undoN() === u3 + 3, 'ACCENT sets acc, one undo entry');
k3(/^Slide from/).fire('click', {});
ok(c303()[1].slide === true && undoN() === u3 + 4, 'SLIDE sets slide, one undo entry');
r3.update();
ok(/E3, accent, slide/.test(sk3[1].attrs['aria-label']), 'the key shows note, accent and slide (' + sk3[1].attrs['aria-label'] + ')');
k3(/^Slide from/).fire('click', {});
ok(!c303()[1].slide, 'SLIDE again clears it');
sk3[2].fire('click', { shiftKey: true });
ok(c303()[2] && c303()[2].acc === true, 'Shift-click on a step accents it');
k3(/^Make the selected step a rest/).fire('click', {});
ok(c303()[2] === null, 'REST clears the selected step');
ed.undo(); host.commit();
ok(c303()[2] && c303()[2].acc === true, 'undo restores the step');
// second pass: tie, rest inside a tie, transpose the whole pattern, clear, back and next
function sel3(n) { sk3[n].fire('click', {}); r3.update(); }
var ua = undoN();
sel3(5); k3(/^Note G$/).fire('click', {});                       // step 6 = G2 (43)
r3.update();
ok(c303()[5] && c303()[5].note === 43, 'step 6 set to G2');
sel3(6); var had7 = !!c303()[6];
k3(/^Tie the selected step/).fire('click', {});
ok(c303()[5].len === 2 && c303()[6] === null && undoN() === ua + 2, 'TIE on step 7 lengthens step 6 to len 2 and empties step 7, one undo entry (step 7 had a note: ' + had7 + ')');
r3.update();
ok(/tie from step 6/.test(sk3[6].attrs['aria-label']) && /tied over 1/.test(sk3[5].attrs['aria-label']), 'the tie reads on both keys (' + sk3[6].attrs['aria-label'] + ')');
sel3(7); k3(/^Tie the selected step/).fire('click', {});
ok(c303()[5].len === 3, 'TIE on step 8 extends the same note to len 3');
sel3(6); k3(/^Make the selected step a rest/).fire('click', {});
ok(c303()[5].len == null && c303()[6] === null && c303()[7] === null, 'REST inside the tie ends it before that step (len back to 1)');
sel3(6); k3(/^Tie the selected step/).fire('click', {}); k3(/^Tie the selected step/).fire('click', {});
ok(c303()[5].len == null, 'TIE twice on the same step ties and unties');
var before = c303().map(function (c) { return c && c.note; }), ut = undoN();
k3(/semitone up/).fire('click', {});
var after = c303().map(function (c) { return c && c.note; });
ok(before.every(function (n, i) { return n == null ? after[i] == null : after[i] === n + 1; }) && undoN() === ut + 1, 'transpose +1 moves every note of the pattern a semitone, one undo entry');
k3(/whole pattern an octave down/).fire('click', {});
ok(c303().every(function (c, i) { return !c || c.note === before[i] - 11; }), 'transpose -OCT moves every note down 12');
sel3(15); k3(/^Select the next step/).fire('click', {}); r3.update();
ok(/selected/.test(sk3[0].attrs['aria-label']), 'NEXT wraps from step 16 to step 1');
k3(/^Select the previous step/).fire('click', {}); r3.update();
ok(/selected/.test(sk3[15].attrs['aria-label']), 'BACK wraps from step 1 to step 16');
var uc = undoN();
k3(/^Clear the whole pattern/).fire('click', {});
ok(c303().every(function (c) { return c === null; }) && undoN() === uc + 1, 'CLEAR empties the pattern in one undo entry');
ed.undo(); host.commit();
ok(c303().some(function (c) { return c !== null; }), 'undo restores the pattern');
ok(!r3.el.find(function (n) { return /\d+\s*ms\b/.test(n._text || ''); }).length, 'no drawn text claims a gate or slide time');
// ---- Operator Crew B2: writing the machine's way (A1-303-documents.md section 2), pattern keys, length, triplet, chain
function m3(re) { return q(r3, function (n) { return re.test(n.attrs['aria-label'] || ''); }); }
var modeKeys = m3(/^(Write|Pitch|Time) mode/);
ok(modeKeys.length === 3 && modeKeys[0].attrs['aria-checked'] === 'true' && modeKeys[1].attrs['aria-checked'] === 'false', 'three write-mode keys, STEP on at the start (B2)');
k3(/^Clear the whole pattern/).fire('click', {}); r3.update();
var uP = undoN();
k3(/^Pitch mode/).fire('click', {}); r3.update();
ok(modeKeys[1].attrs['aria-checked'] === 'true' && /^PITCH 1/.test(r3.el.find(function (n) { return n.className === 'pn-info'; })[0].textContent), 'PITCH mode: the info line reads PITCH 1');
['C', 'E', 'G', 'C'].forEach(function (nm) { k3(new RegExp('^Note ' + nm + '$')).fire('click', {}); r3.update(); });
var pk = m3(/^Pitch \d+:/);
ok(pk.length === 16 && /^Pitch 1: C\d, waiting/.test(pk[0].attrs['aria-label']) && /^Pitch 3: G\d/.test(pk[2].attrs['aria-label']) && /^Pitch 5: not written/.test(pk[4].attrs['aria-label']), 'four pitches written in a row, kept while no step is a note (' + pk[0].attrs['aria-label'] + ')');
ok(c303().every(function (c) { return c === null; }) && undoN() === uP, 'pitches without note steps change nothing in the document yet');
ok(/selected/.test(pk[4].attrs['aria-label']), 'each key press moves to the next pitch (A1 item 11)');
k3(/^Select the previous step/).fire('click', {}); r3.update();
k3(/^Selected step an octave down/).fire('click', {}); k3(/^Note D$/).fire('click', {}); r3.update();
var oct0 = +/^Pitch 1: C(\d)/.exec(pk[0].attrs['aria-label'])[1];
ok(new RegExp('^Pitch 4: D' + (oct0 - 1)).test(pk[3].attrs['aria-label']), 'BACK, then DOWN held for one key writes D an octave down (A1 items 12, 13): ' + pk[3].attrs['aria-label']);
k3(/^Time mode/).fire('click', {}); r3.update();
var NT = /^Time: make the selected step a note/, TI = /^Tie the selected step/, RS = /^Make the selected step a rest/;
[NT, TI, RS, NT, NT, RS, NT].forEach(function (re) { k3(re).fire('click', {}); r3.update(); });
var cc = c303();
var b0 = cc[0] && cc[0].note;
ok(cc[0] && b0 % 12 === 0 && cc[0].len === 2 && cc[1] === null && cc[2] === null && cc[3].note === b0 + 4 && cc[4].note === b0 + 7 && cc[5] === null && cc[6].note === b0 - 10,
  'TIME: note, tie, rest, note, note, rest, note puts pitches 1 to 4 on the note steps in order, the tie as len 2 (A1 items 18, 22)');
ok(undoN() === uP + 5, 'each time key that changes a step is one undo entry (5 of 7: a rest on an empty step changes nothing)');
for (var tz = 7; tz < 16; tz++) { k3(RS).fire('click', {}); r3.update(); }
ok(modeKeys[0].attrs['aria-checked'] === 'true', 'after the last step the panel returns to STEP by itself (A1 item 20)');
// re-flow: step 2 from rest to note moves the later pitches along (A1 item 22; A3: the lists are views of the step data)
k3(/^Time mode/).fire('click', {}); r3.update();
k3(NT).fire('click', {}); k3(NT).fire('click', {}); r3.update();
cc = c303();
ok(cc[0].note === b0 && cc[0].len == null && cc[1].note === b0 + 4 && cc[3].note === b0 + 7 && cc[4].note === b0 - 10 && cc[6] && cc[6].note === b0, 'NOTE on the tied step 2 re-flows the pitches: E2 moves to step 2, the fifth note step gets a new pitch');
k3(/^Write mode/).fire('click', {}); r3.update();
// accent and slide in pitch mode; rewriting a pitch clears them (A1 item 16)
k3(/^Pitch mode/).fire('click', {}); r3.update();
k3(/^Select the next step/).fire('click', {}); r3.update();
k3(/^Accent on/).fire('click', {}); k3(/^Slide from/).fire('click', {});
cc = c303();
ok(cc[1].acc === true && cc[1].slide === true && cc[1].note === b0 + 4, 'ACCENT and SLIDE on pitch 2 reach the step that plays it ' + JSON.stringify(cc.slice(0, 3)));
k3(/^Note F$/).fire('click', {});
cc = c303();
ok(cc[1].note % 12 === 5 && !cc[1].acc && !cc[1].slide, 'writing pitch 2 again clears its accent and slide (A1 item 16)');
k3(/^Write mode/).fire('click', {}); r3.update();
// time-mode quirks: a tie on step 1 is a note (A1 item 19); a slide into a rest loses its flag; a slide into the same pitch is a tie (A3)
k3(/^Clear the whole pattern/).fire('click', {}); r3.update();
k3(/^Pitch mode/).fire('click', {}); r3.update();
['A', 'A', 'C'].forEach(function (nm) { k3(new RegExp('^Note ' + nm + '$')).fire('click', {}); r3.update(); });
k3(/^Select the previous step/).fire('click', {}); k3(/^Select the previous step/).fire('click', {}); k3(/^Select the previous step/).fire('click', {}); r3.update();
k3(/^Slide from/).fire('click', {}); r3.update();
k3(/^Time mode/).fire('click', {}); r3.update();
[TI, NT, NT, RS].forEach(function (re) { k3(re).fire('click', {}); r3.update(); });
cc = c303();
ok(cc[0] && cc[0].note % 12 === 9 && cc[0].len === 2 && cc[0].slide === true && cc[1] === null && cc[2] && cc[2].note % 12 === 0 && cc[3] === null,
  'a tie on step 1 is written as a note, and a slide from A into the next A becomes a tie (len 2) that keeps the slide (' + JSON.stringify(cc.slice(0, 4)) + ')');
k3(/^Write mode/).fire('click', {}); r3.update();
sk3[2].fire('click', {}); r3.update(); k3(/^Slide from/).fire('click', {});
k3(/^Time mode/).fire('click', {}); r3.update(); k3(/^Select the next step/).fire('click', {}); k3(/^Select the next step/).fire('click', {}); k3(/^Select the next step/).fire('click', {}); r3.update();
k3(RS).fire('click', {});
cc = c303();
ok(cc[2].slide == null, 'a time edit drops the slide of a note that runs into a rest (A3)');
k3(/^Write mode/).fire('click', {}); r3.update();
// pattern keys 1..8 = variants A..H of the section being viewed
var pk1 = m3(/^Pattern 1 \(/)[0], pk2 = m3(/^Pattern 2 \(/)[0];
ok(m3(/^Pattern \d \(/).length === 8 && pk1.attrs['aria-checked'] === 'true', 'eight pattern keys, the playing one checked');
var uq = undoN(), curV = sb.Panels.util.variantName(host.document().sections[host.transport.pos().section], 'tb303');
pk2.fire('click', {}); r3.update();
ok(sb.Panels.util.variantName(host.document().sections[host.transport.pos().section], 'tb303') === 'B' && sb.Panels.util.findTrack(host.document(), 'tb303').variants.B && undoN() === uq + 1 && c303().every(function (c) { return c === null; }),
  'pattern key 2 plays variant B (made empty) in this section, one undo entry (was ' + curV + ')');
pk1.fire('click', {}); r3.update();
ok(sb.Panels.util.variantName(host.document().sections[host.transport.pos().section], 'tb303') === 'A', 'pattern key 1 goes back to A');
// while running, the change waits for the next measure (A1 item 37)
var runPos = { step: 5, bar: 0, section: host.transport.pos().section, barInSection: 0 };
var hRun = Object.create(host); hRun.transport = { playing: true, pos: function () { return runPos; }, toggle: function () {} };
var rR = P.render(d303, hRun); rR.update();
q(rR, function (n) { return /^Pattern 2 \(/.test(n.attrs['aria-label'] || ''); })[0].fire('click', {}); rR.update();
ok(sb.Panels.util.variantName(host.document().sections[runPos.section], 'tb303') === 'A' && /next\)/.test(q(rR, function (n) { return /^Pattern 2 \(/.test(n.attrs['aria-label'] || ''); })[0].attrs['aria-label']), 'running: pattern 2 is marked next and does not play yet');
runPos.step = 0; rR.update();
ok(sb.Panels.util.variantName(host.document().sections[runPos.section], 'tb303') === 'B', 'it plays from the first step of the next measure');
rR.dispose(); ed.undo(); host.commit();
// chain: Shift on a second key of the same block (A1 items 41, 42), played by the page through opts.chain
var chained = null, rC = P.render(d303, host, { chain: function (l) { chained = l; } }); rC.update();
function pc(n) { return q(rC, function (x) { return new RegExp('^Pattern ' + n + ' \\(').test(x.attrs['aria-label'] || ''); })[0]; }
pc(3).fire('click', { shiftKey: true });
ok(chained && chained.join('') === 'ABC', 'Shift on key 3 while 1 plays chains 1, 2, 3 (' + chained + ')');
chained = null; pc(6).fire('click', { shiftKey: true });
ok(chained === null, 'a key of the other block does not chain');
rC.dispose();
// ---- Operator Crew U1 (C1 finding 7 and its points e and f): the OCTAVE readout names where the next note key writes, in the step
// names' own convention (scientific pitch, C4 = middle C = MIDI 60); the pattern keys that hold nothing are drawn empty
var uO = undoN();
function oct3() { var t = q(r3, function (n) { return n.tagName === 'TEXT' && /^OCTAVE \d+$/.test(n.textContent); })[0]; return t ? +/(\d+)$/.exec(t.textContent)[1] : null; }
function info3() { return q(r3, function (n) { return n.className === 'pn-info'; })[0].textContent; }
function name3() { var m = /^(?:STEP|TIME) \d+(?:\/\d+)?\s+·\s+([A-G]#?)(\d)/.exec(info3()); return m ? { name: m[1], oct: +m[2] } : null; }
function pit3(n) { return m3(/^Pitch \d+:/)[n - 1].attrs['aria-label']; }
k3(/^Write mode/).fire('click', {}); r3.update();
sel3(0); k3(/^Note A$/).fire('click', {}); r3.update();
sel3(1); k3(/^Note A$/).fire('click', {}); k3(/^Selected step an octave down/).fire('click', {}); r3.update();
sel3(2); k3(/^Note A$/).fire('click', {}); k3(/^Selected step an octave up/).fire('click', {}); r3.update();
var seenOct = {};
for (var so = 0; so < 3; so++) { sel3(so); var nm3 = name3(); seenOct[nm3.oct] = 1; ok(nm3 && oct3() === nm3.oct, 'STEP mode: the readout OCTAVE ' + oct3() + ' agrees with the selected step\'s name ' + (nm3 && nm3.name + nm3.oct)); }
ok(Object.keys(seenOct).length === 3, 'the three steps sit in three different octaves, so the agreement above is not a coincidence');
var restI = c303().indexOf(null);
ok(restI >= 0, 'a rest step is left to try the readout on');
sel3(restI); var rdRest = oct3(); k3(/^Note C$/).fire('click', {}); r3.update();
ok(name3().name === 'C' && name3().oct === rdRest, 'STEP mode on a rest: the readout (' + rdRest + ') is the octave the next note key writes (' + name3().name + name3().oct + ')');
k3(/^Pitch mode/).fire('click', {}); r3.update();
var R0 = oct3();
ok(R0 != null && q(r3, function (n) { return n.tagName === 'TEXT' && n.textContent.indexOf('keys C' + R0 + ' to B' + R0 + ' · ') === 0; }).length === 1, 'the hint line names the key range: keys C' + R0 + ' to B' + R0);
k3(/^Selected step an octave down/).fire('click', {}); r3.update();
ok(oct3() === R0 - 1, 'PITCH mode: DOWN pending, the readout drops to ' + (R0 - 1));
k3(/^Note C$/).fire('click', {}); r3.update();
ok(+/^Pitch 1: C(\d)/.exec(pit3(1))[1] === R0 - 1 && oct3() === R0, 'the key then wrote C' + (R0 - 1) + ' (' + pit3(1) + ') and the readout is back at ' + R0);
k3(/^Select the previous step/).fire('click', {}); r3.update();
ok(oct3() === R0, 'with the cursor on a pitch in another octave (pitch 1 is C' + (R0 - 1) + ') the readout still names the keys: ' + oct3());
k3(/^Note C$/).fire('click', {}); r3.update();
ok(+/^Pitch 1: C(\d)/.exec(pit3(1))[1] === R0, 'and the next key writes C' + R0 + ' (' + pit3(1) + ')');
k3(/^Time mode/).fire('click', {}); r3.update();
ok(oct3() === R0, 'TIME mode: the readout keeps the key octave (' + oct3() + ')');
k3(/^Write mode/).fire('click', {}); r3.update();
while (undoN() > uO) ed.undo();
host.commit(); r3.update();
// empty pattern keys
function face(k) { return q({ el: k }, function (n) { return n.tagName === 'RECT'; })[0]; }
function pkeys() { return m3(/^Pattern \d \(/); }
var emptyK = pkeys().filter(function (k) { return /, empty\)/.test(k.attrs['aria-label']) && k.attrs['aria-checked'] !== 'true'; });
var fullK = pkeys().filter(function (k) { return !/empty/.test(k.attrs['aria-label']) && k.attrs['aria-checked'] !== 'true'; });
ok(emptyK.length >= 1, 'some pattern keys hold nothing (' + emptyK.length + ')');
ok(emptyK.every(function (k) { return face(k).attrs.fill === '#2a2a2c' && face(k).attrs['stroke-dasharray'] === '4 3'; }), 'a pattern key that holds nothing is drawn empty: a dark face and a dashed edge');
ok(fullK.every(function (k) { return face(k).attrs.fill === '#3a3a3d' && !face(k).attrs['stroke-dasharray']; }), 'a key that holds a pattern keeps the ordinary face and a solid edge (' + fullK.length + ' of them)');
var e0 = emptyK[0], eN = +/^Pattern (\d)/.exec(e0.attrs['aria-label'])[1];
e0.fire('click', {}); r3.update();
pkeys()[0].fire('click', {}); r3.update();
var e0b = pkeys()[eN - 1];
ok(!/empty/.test(e0b.attrs['aria-label']) && face(e0b).attrs.fill === '#3a3a3d' && !face(e0b).attrs['stroke-dasharray'], 'once pattern ' + eN + ' has been started its key is drawn like the others');
while (undoN() > uO) ed.undo();
host.commit(); r3.update();
ok(Panels_page_flags(), 'the panel definitions say what the solo page bar may leave out: the 303 has tempo and patterns, the 808 and 909 tempo, the HVT-D and HVT-106 neither');
function Panels_page_flags() {
  var pg = function (k) { return (sb.Panels.get(k) || {}).page || {}; };
  return pg('hvt303').tempo === true && pg('hvt303').patterns === true && pg('hvt808').tempo === true && !pg('hvt808').patterns && pg('hvt909').tempo === true && !pg('hvtd').tempo && !pg('hvtd').patterns && !pg('hvt106').tempo && !pg('hvt106').patterns;
}
// length and triplet: the engine's variant timing, feature-tested (SongDoc.TIMING and ed.setVariantTiming)
var lenK = m3(/^Pattern length one step shorter/)[0], triK = m3(/^Triplet/)[0], realTiming = !!(sb.SongDoc.TIMING && typeof host.editor().setVariantTiming === 'function');
if (!realTiming) {
  ok(lenK.attrs['aria-disabled'] === 'true' && /unavailable: this engine has no pattern length/.test(lenK.attrs['aria-description']) && triK.attrs['aria-disabled'] === 'true', 'without the engine change LENGTH and TRIPLET are drawn unavailable, with the reason');
  // the same panel path against a stand-in for D1's operation (fields on the variant, one undo entry)
  sb.SongDoc.TIMING = true;
  var edT = host.editor();
  edT.setVariantTiming = function (track, v, patch) {
    var t = edT.track(track), vv = t && t.variants[v]; if (!vv) return false;
    edT._undo.push(JSON.stringify(edT.doc)); edT._redo.length = 0;
    ['steps', 'div'].forEach(function (k) { if (patch[k] === null) delete vv[k]; else if (patch[k] != null) vv[k] = patch[k]; });
    return true;
  };
}
r3.update();
function vA() { var t = sb.Panels.util.findTrack(host.document(), 'tb303'); return t.variants[sb.Panels.util.variantName(host.document().sections[host.transport.pos().section], 'tb303')]; }
var ul = undoN();
lenK.fire('click', {}); r3.update(); lenK.fire('click', {}); r3.update();
ok(vA().steps === 14 && undoN() === ul + 2 && /beyond the pattern length/.test(sk3[15].attrs['aria-label']) && !/beyond/.test(sk3[13].attrs['aria-label']), 'LENGTH − twice: 14 steps, two undo entries, steps 15 and 16 read beyond the length');
triK.fire('click', {}); r3.update();
ok(vA().div === 12 && vA().steps === 12 && triK.attrs['aria-checked'] === 'true', 'TRIPLET: three steps a beat and 12 steps (A1 item 33)');
var upK = m3(/^Pattern length one step longer/)[0];
for (var tu = 0; tu < 6; tu++) { upK.fire('click', {}); r3.update(); }
ok(vA().steps === 15, 'triplet patterns stop at 15 steps (A1 item 34)');
var ut2 = undoN(); triK.fire('click', {}); r3.update();
ok(vA().div === 12 && undoN() === ut2, 'TRIPLET again does not return to sixteenths (A1 item 35: only CLEAR does)');
var uc2 = undoN(); k3(/^Clear the whole pattern/).fire('click', {}); r3.update();
ok(vA().div == null && vA().steps == null && undoN() === uc2 + 1 && c303().every(function (c) { return c === null; }), 'CLEAR empties the pattern and sets 16 sixteenth steps, one undo entry (A1 item 8)');
ed.undo(); host.commit(); r3.update();
ok(vA().div === 12 && vA().steps === 15, 'undo brings the triplet length back');
lenK.fire('click', {}); r3.update();
var hP = Object.create(host), posP = { step: 2, bar: 1, section: host.transport.pos().section, barInSection: 1 };
hP.transport = { playing: true, pos: function () { return posP; } };
var rP = P.render(d303, hP); rP.update();
// 14 triplet steps: bar 2, sixteenth 2 = sixteenth 18 since the section start = triplet step floor(18 * 12 / 16) = 13
var ledOn = rP.el.find(function (n) { return n.tagName === 'CIRCLE' && n.attrs.stroke === '#fff'; });
var curKeys = q(rP, function (n) { return /^Step \d+/.test(n.attrs['aria-label'] || ''); });
ok(ledOn.length === 1 && Math.abs(+ledOn[0].attrs.cx - (+curKeys[13].attrs.transform.match(/translate\(([\d.]+)/)[1] + 25)) < 1, 'the playhead lights step 14 at bar 2, sixteenth 3 of a 14-step triplet pattern (18 x 12 / 16 = 13.5)');
rP.dispose();
if (!realTiming) { delete sb.SongDoc.TIMING; delete host.editor().setVariantTiming; }
ed.undo(); host.commit(); ed.undo(); host.commit();
// the portrait arrangement has the same controls
var r3p = P.render(d303, host, { layout: 'portrait' });
everyRow(r3p, d303.spec, 'HVT-303 portrait');
ok(r3p.el.children[0].attrs.viewBox === '0 0 560 1338' && ['TIE', 'REST', 'CLEAR', 'NEXT', 'BACK'].every(function (t) { return r3p.el.find(function (n) { return n._text === t; }).length === 1; }), 'portrait: 560 x 1338 with TIE, REST, CLEAR, NEXT, BACK');
r3p.dispose();
var L3 = LIVE.n; r3.dispose();
ok(r3.listenerCount() === 0 && listenersUnder(r3.el) === 0 && LIVE.n < L3, 'HVT-303 dispose removes its listeners');
// bridge-like host: knobs work, step editing disabled
var rb3 = P.render(d303, bh); rb3.update();
ok(q(rb3, function (n) { return /^Note C$/.test(n.attrs['aria-label'] || ''); })[0].attrs['aria-disabled'] === 'true', 'bridge host without editor: note keys disabled');
rb3.dispose();

// ---- HVT-D
var rD = P.render(dD, host);
ok(/HVT-D/.test(rD.el.textContent) && !/Moog|Minimoog/i.test(rD.el.textContent), 'HVT-D drawn, no maker marks');
everyRow(rD, dD.spec, 'HVT-D');
calls.hold = []; calls.set = [];
var rng = ctl(rD, 'osc1Range'), r0 = host.getParam('modeld.osc1Range');
rng.focus(); rng.fire('keydown', { key: 'ArrowUp' }); rng.fire('keyup', {});
var r1 = host.getParam('modeld.osc1Range'), opts = dD.spec.osc1Range.options;
ok(typeof r1 === 'string' && opts.indexOf(r1) === opts.indexOf(String(r0)) + 1 && calls.hold[0] === 'modeld.osc1Range', 'range selector: arrow moves one stop, writes the string, one hold (' + r0 + ' -> ' + r1 + ')');
ok(/'|lo/i.test(rng.attrs['aria-valuetext']), 'range selector reads as a range (' + rng.attrs['aria-valuetext'] + ')');
calls.hold = [];
var gl = ctl(rD, 'glideOn'), g0 = host.getParam('modeld.glideOn');
gl.fire('click', {});
ok(host.getParam('modeld.glideOn') === (g0 >= 0.5 ? 0 : 1) && calls.hold[0] === 'modeld.glideOn' && gl.attrs['aria-checked'] === (g0 >= 0.5 ? 'false' : 'true'), 'glide rocker writes 0/1 with one hold');
var nt = ctl(rD, 'noiseType'), n0t = host.getParam('modeld.noiseType');
nt.fire('click', {});
ok(host.getParam('modeld.noiseType') !== n0t && dD.spec.noiseType.options.indexOf(host.getParam('modeld.noiseType')) >= 0, 'white/pink rocker writes the other string');
var cutD = ctl(rD, 'cutoff');
ok(cutD.attrs['aria-valuemin'] === String(dD.spec.cutoff.min) && cutD.attrs['aria-valuemax'] === String(dD.spec.cutoff.max), 'cutoff knob range from the spec (' + dD.spec.cutoff.min + '..' + dD.spec.cutoff.max + ')');
var LD = LIVE.n; rD.dispose();
ok(rD.listenerCount() === 0 && listenersUnder(rD.el) === 0 && LIVE.n < LD, 'HVT-D dispose removes its listeners');
// a renamed row is skipped, not drawn dead
var spec2 = JSON.parse(JSON.stringify(dD.spec)); spec2.freq = spec2.cutoff; delete spec2.cutoff;
var rD2 = P.render(Object.assign({}, dD, { spec: spec2, id: 'track:renamed' }), host);
var have2 = controlsOf(rD2);
ok(!have2.cutoff && !have2.freq, 'a spec without cutoff draws no cutoff knob, and the new row has no control (so everyRow would fail)');
rD2.dispose();
// ---- HVT-D printed scales, mixer, output and wheels against the reissue manual (P2, operator crew wave 3)
var rDx = P.render(dD, host); rDx.update();
function txt(g) { return g.find(function (n) { return n.tagName === 'TEXT'; }).map(function (n) { return n.textContent; }); }
var cutT = txt(ctl(rDx, 'cutoff')).filter(function (t) { return /^-?\d$/.test(t); });
ok(['-4', '-2', '0', '2', '4'].every(function (t) { return cutT.indexOf(t) >= 0; }) && cutT.indexOf('5') < 0 && cutT.indexOf('-5') < 0, 'HVT-D cutoff dial prints -4 to +4 as the manual does (' + cutT.join(' ') + ')');
var cutC = ctl(rDx, 'cutoff'); cutC.fire('keydown', { key: 'End' });
ok(cutC.attrs['aria-valuetext'] === '+' + Number(dD.spec.cutoff.max).toFixed(1) && cutC.attrs['aria-valuemax'] === String(dD.spec.cutoff.max), 'cutoff at the end of its travel reads the row\'s own value, +5.0 (' + cutC.attrs['aria-valuetext'] + ')');
function ticksOf(c) { var g = c.find(function (n) { return n.className === 'pn-ticks'; })[0]; return g ? g.children.length : -1; }
ok(ticksOf(ctl(rDx, 'cutoff')) === 11 && ticksOf(ctl(rDx, 'tune')) === 11 && ticksOf(ctl(rDx, 'osc2Detune')) === 17, 'ticks as the manual has them: cutoff 11, tune 11, frequency 17 (end ticks carry no number)');
ok(txt(ctl(rDx, 'tune')).filter(function (x) { return /\d/.test(x); }).join(',') === '-2,-1,0,1,2', 'TUNE prints -2 -1 0 1 2');
ok(txt(ctl(rDx, 'osc2Detune')).filter(function (x) { return /\d/.test(x); }).join(',') === '-7,-5,-3,-1,1,3,5,7', 'FREQUENCY prints -7 to 7 in steps of two, none on the end ticks');
['fAttack', 'fDecay', 'attack', 'decay'].forEach(function (pn) {
  var tt = txt(ctl(rDx, pn)).filter(function (t) { return /^\d+$/.test(t); });
  ok(['10', '200', '600', '1', '5'].every(function (t) { return tt.indexOf(t) >= 0; }) && tt.filter(function (t) { return t === '10'; }).length === 2, pn + ' dial prints 10 200 600 (m-sec) then 1 5 10 (sec)');
});
ok(txt(ctl(rDx, 'fSustain')).filter(function (t) { return /^\d+$/.test(t); }).join(',') === '0,2,4,6,8,10', 'sustain keeps 0 to 10');
ok(q(rDx, function (n) { return n.attrs['class'] === 'pn-glyph'; }).length === 18, 'each waveform selector draws six waveform pictures (18)');
var wv = ctl(rDx, 'osc3Wave');
ok(/sawtooth|triangle|rectangle|square/i.test(wv.attrs['aria-valuetext']), 'waveform reads as the manual names it (' + wv.attrs['aria-valuetext'] + ')');
ok(['oscillator 1', 'oscillator 2', 'oscillator 3', 'noise', 'external input'].every(function (nm) { return dD.spec[({ 'oscillator 1': 'mixOsc1On', 'oscillator 2': 'mixOsc2On', 'oscillator 3': 'mixOsc3On', noise: 'mixNoiseOn', 'external input': 'mixFeedbackOn' })[nm]] && q(rDx, function (n) { return n.attrs['aria-label'] === nm + ' on/off' && n.attrs.role === 'switch'; }).length === 1; }), 'with the engine rows: five mixer on/off rockers, one per source');
ok(dD.spec.mainOn && dD.spec.a440 && ctl(rDx, 'mainOn') && ctl(rDx, 'a440'), 'with the engine rows: the MAIN OUTPUT and A-440 rockers are drawn');
ok(dD.spec.pitchWheel && ctl(rDx, 'pitchWheel').attrs.role === 'slider' && !q(rDx, function (n) { return n.attrs['data-inactive'] === 'true'; }).length, 'with the pitchWheel row the pitch wheel is a live slider, not the dim inactive drawing');
var lamp0 = q(rDx, function (n) { return n.attrs['data-lamp'] === 'overload'; })[0];
ok(lamp0 && lamp0.attrs['data-live'] === (dD.ref && typeof dD.ref.overload === 'number' ? 'true' : 'false'), 'the overload lamp is live when the instrument reports overload (the worklet does; the fallback leaves it dim and says so)');
var specN = JSON.parse(JSON.stringify(dD.spec)); ['mixOsc1On', 'mixOsc2On', 'mixOsc3On', 'mixNoiseOn', 'mixFeedbackOn', 'mainOn', 'a440', 'pitchWheel'].forEach(function (k) { delete specN[k]; });
var rDn0 = P.render(Object.assign({}, dD, { spec: specN, id: 'track:norows' }), host);
ok(!q(rDn0, function (n) { return /on\/off$/.test(n.attrs['aria-label'] || ''); }).length && !ctl(rDn0, 'mainOn') && !ctl(rDn0, 'pitchWheel') && q(rDn0, function (n) { return n.attrs['data-inactive'] === 'true' && /not connected/.test(n.textContent); }).length === 1, 'without the rows (an older engine) the rockers and switches are not drawn and the pitch wheel is dim and says so');
rDn0.dispose();
rDx.dispose();
// the rows the engine will get (asked of B3): the panel draws their controls as soon as the spec has them
var spec3 = JSON.parse(JSON.stringify(dD.spec)), onRow = function (v) { return { min: 0, max: 1, value: v, unit: '', basis: 'source' }; };
['mixOsc1On', 'mixOsc2On', 'mixOsc3On', 'mixNoiseOn', 'mixFeedbackOn', 'mainOn'].forEach(function (k) { spec3[k] = onRow(1); });
spec3.a440 = onRow(0); spec3.pitchWheel = { min: -1, max: 1, value: 0, unit: '', basis: 'source' };
var dD3 = Object.assign({}, dD, { spec: spec3, id: 'track:modeld3', ref: { overload: 0 } });
var rD3 = P.render(dD3, host); rD3.update();
everyRow(rD3, spec3, 'HVT-D with the rows asked of B3');
ok(['oscillator 1', 'oscillator 2', 'oscillator 3', 'noise', 'external input'].every(function (nm) { return q(rD3, function (n) { return n.attrs['aria-label'] === nm + ' on/off' && n.attrs.role === 'switch'; }).length === 1; }), 'five mixer on/off rockers, one per source');
ok(ctl(rD3, 'mainOn').attrs['aria-label'] === 'main output on/off' && ctl(rD3, 'a440').attrs['aria-label'] === 'A-440 reference tone', 'MAIN OUTPUT and A-440 rockers');
var pw3 = ctl(rD3, 'pitchWheel');
ok(pw3 && pw3.attrs.role === 'slider' && pw3.attrs['aria-valuemin'] === '-1' && pw3.attrs['aria-valuemax'] === '1' && !q(rD3, function (n) { return n.attrs['data-inactive'] === 'true'; }).length, 'the pitch wheel is a live slider over -1..1 once the row exists');
var l3 = q(rD3, function (n) { return n.attrs['data-lamp'] === 'overload'; })[0];
ok(l3.attrs['data-live'] === 'true' && l3.attrs.fill === '#3a1510', 'overload lamp live and dark while the instrument reports 0');
dD3.ref.overload = 1; rD3.update();
ok(l3.attrs.fill === '#ff3b22', 'overload lamp lights when the instrument reports overload');
calls.hold = [];
q(rD3, function (n) { return n.attrs['aria-label'] === 'oscillator 2 on/off'; })[0].fire('click', {});
ok(calls.hold[0] === 'modeld.mixOsc2On', 'a mixer rocker writes its own row (modeld.mixOsc2On), one hold');
rD3.dispose();

var dAud = [];
var hostA = Object.create(host); hostA.audition = function (t, o) { dAud.push([t, o.midi]); return true; };
var rDa = P.render(dD, hostA);
var dk = rDa.el.find(function (n) { return n.attrs['data-midi'] != null; });
ok(dk.length === 44 && dk.some(function (k) { return k.attrs['data-midi'] === '41'; }) && dk.some(function (k) { return k.attrs['data-midi'] === '84'; }), 'HVT-D keyboard: 44 keys from F (MIDI 41)');
var k46 = dk.filter(function (k) { return k.attrs['data-midi'] === '46'; })[0];
k46.fire('pointerdown', { shiftKey: true }); k46.fire('pointerup', {});
ok(dAud.length === 1 && dAud[0][0] === 'modeld' && dAud[0][1] === 46, 'HVT-D key auditions one note on the modeld track (mono: no chord)');
rDa.dispose();
var rDn = P.render(dD, host);
var kbN = rDn.el.find(function (n) { return n.className === 'pn-keys' || n.attrs['class'] === 'pn-keys'; })[0];
ok(kbN && (typeof host.audition === 'function' ? kbN.attrs.role === 'group' : kbN.attrs['aria-hidden'] === 'true'), 'the keyboard is a live group only when the host can audition');
rDn.dispose();

// ---- HVT-D step sequencer (Showroom Crew W2): in a window REC starts off (keys only audition), REC on writes the step
var rDs = P.render(dD, hostA); rDs.update();
var dsk = rDs.el.find(function (n) { return /^Step \d+/.test(n.attrs['aria-label'] || ''); });
ok(dsk.length === 16 && rDs.el.find(function (n) { return n.attrs['data-seq'] === 'mono'; }).length === 1, 'HVT-D: the step sequencer is on the panel (16 keys shown)');
function cD() { var t = sb.Panels.util.findTrack(host.document(), 'modeld'), vn = sb.Panels.util.variantName(host.document().sections[host.transport.pos().section], 'modeld'); return vn ? t.variants[vn].cells : null; }
function kDs(re) { return rDs.el.find(function (n) { return re.test(n.attrs['aria-label'] || ''); })[0]; }
var dkey = function (m) { return rDs.el.find(function (n) { return n.attrs['data-midi'] === String(m); })[0]; };
var ud = undoN(), cBefore = JSON.stringify(cD());
dsk[2].fire('click', {}); dkey(60).fire('pointerdown', {}); dkey(60).fire('pointerup', {});
ok(undoN() === ud && JSON.stringify(cD()) === cBefore, 'HVT-D in a window: REC off, a key only auditions (no document change)');
kDs(/^Record: the keyboard/).fire('click', {}); rDs.update();
dsk[2].fire('click', {}); dkey(60).fire('pointerdown', {}); dkey(60).fire('pointerup', {});
var cd = cD();
ok(cd && cd[2] && cd[2].note === 60 && undoN() === ud + 1, 'HVT-D: REC on, the key writes C4 into step 3, one undo entry (and the section plays the track)');
rDs.update();
ok(/selected/.test(dsk[3].attrs['aria-label']), 'HVT-D: entry moves to the next step');
dsk[2].fire('click', {}); kDs(/^Ratchet the selected/).fire('click', {});
ok(cD()[2].rep === 2 && undoN() === ud + 2, 'HVT-D: RATCHET sets rep 2 (the sequencer plays rep as repeats)');
kDs(/^Pattern length/).fire('click', {});
ok(cD().length === (cd.length === 16 ? 32 : 16) && undoN() === ud + 3, 'HVT-D: LENGTH changes the variant\'s bars, one undo entry');
ed.undo(); host.commit();
ok(cD().length === cd.length, 'undo restores the length');
var rDp = P.render(dD, hostA, { layout: 'portrait' });
everyRow(rDp, dD.spec, 'HVT-D portrait');
ok(rDp.el.children[0].attrs.viewBox === '0 0 560 2082' && rDp.el.find(function (n) { return n.attrs['data-midi'] != null; }).length === 20, 'HVT-D portrait: 560 x 2082, a 20-key keyboard');
var okUp = rDp.el.find(function (n) { return n.attrs['aria-label'] === 'Keyboard an octave up'; })[0];
okUp.fire('click', {});
ok(rDp.el.find(function (n) { return n.attrs['data-midi'] === '48'; }).length === 0 && rDp.el.find(function (n) { return n.attrs['data-midi'] === '79'; }).length === 1, 'HVT-D portrait: the octave key moves the keyboard up (48..67 -> 60..79)');
rDp.dispose();
var LDs = LIVE.n; rDs.dispose();
ok(rDs.listenerCount() === 0 && listenersUnder(rDs.el) === 0 && LIVE.n < LDs, 'HVT-D with sequencer: dispose removes its listeners');

// ---- HVT-106 on a stub spec (P3's table; names from BRIEF.md)
var JUNO = {
  tune: { min: -100, max: 100, value: 0, unit: 'ct' }, bend: { min: 0, max: 12, value: 2, unit: 'st' }, portamento: { min: 0, max: 1, value: 0 },
  voiceMode: { value: 'poly', options: ['poly', 'unison'] }, lfoRate: { min: 0, max: 1, value: 0.35 }, lfoDelay: { min: 0, max: 1, value: 0 }, lfoAuto: { value: true },
  dcoLfo: { min: 0, max: 1, value: 0 }, pwm: { min: 0, max: 1, value: 0.5 }, pwmMode: { value: 'lfo', options: ['lfo', 'manual', 'env'] }, pulse: { value: false }, saw: { value: true },
  sub: { min: 0, max: 1, value: 0 }, noise: { min: 0, max: 1, value: 0 }, range: { value: 8, options: [16, 8, 4] }, hpf: { min: 0, max: 3, value: 1 },
  cutoff: { min: 0, max: 1, value: 0.6 }, resonance: { min: 0, max: 1, value: 0.15 }, envAmt: { min: -1, max: 1, value: 0.4 }, vcfLfo: { min: 0, max: 1, value: 0 }, vcfKey: { min: 0, max: 1, value: 0.5 },
  vcaMode: { value: 'env', options: ['env', 'gate'] }, attack: { min: 0, max: 1, value: 0.1 }, decay: { min: 0, max: 1, value: 0.5 }, sustain: { min: 0, max: 1, value: 0.7 }, release: { min: 0, max: 1, value: 0.35 },
  chorus: { value: 1, options: [0, 1, 2] }, chorusNoise: { min: 0, max: 1, value: 0 }, level: { min: 0, max: 1.5, value: 1 } };
var jv = {}, jh = { hold: [], set: [] };
var jhost = { getParam: function (p) { return jv[p]; }, setParam: function (p, v) { jv[p] = v; jh.set.push([p, v]); }, hold: function (p) { jh.hold.push(p); },
  devices: function () { return [jdev]; }, device: function () { return jdev; }, sections: function () { return []; }, transport: { pos: function () { return { step: 0 }; }, playing: false }, on: function () {}, off: function () {} };
var realJuno = CL && CL.has && CL.has('juno') ? CL.spec('juno') : null;
if (realJuno) JUNO = realJuno;                      // the engine's spec; the stub stays only for a context without the juno engine
console.log('  (HVT-106 checked against ' + (realJuno ? 'Classics.spec(juno), ' + Object.keys(JUNO).length + ' rows' : 'the stub from P3') + ')');
var auditions = [];
jhost.audition = function (t, o) { auditions.push([t, o.midi]); return true; };
var jdev = { id: 'track:juno', type: 'juno', kind: 'instrument', track: 'juno', name: 'juno', family: 'keys', pathPrefix: 'juno', spec: JUNO };
ok(P.for(jdev, jhost) === 'hvt106', 'juno opens HVT-106');
var rJ = P.render(jdev, jhost);
ok(/HVT-106/.test(rJ.el.textContent) && !/Roland|Juno/i.test(rJ.el.textContent), 'HVT-106 drawn, no maker marks');
everyRow(rJ, JUNO, 'HVT-106');
var chII = q(rJ, function (n) { return n.attrs.role === 'radio' && /^chorus II$/.test(n.attrs['aria-label']); })[0];
chII.fire('click', {}); rJ.update();
ok(jv['juno.chorus'] === 2 && jh.hold[jh.hold.length - 1] === 'juno.chorus' && chII.attrs['aria-checked'] === 'true', 'chorus II writes the number 2 with one hold and lights');
var r16 = q(rJ, function (n) { return n.attrs.role === 'radio' && /^range 16'$/.test(n.attrs['aria-label']); })[0];
r16.fire('click', {});
ok(jv['juno.range'] === 16, 'range 16\' writes 16');
var pulse = ctl(rJ, 'pulse'); pulse.fire('click', {});
ok(jv['juno.pulse'] === true && pulse.attrs['aria-checked'] === 'true', 'the pulse lamp switch writes a boolean');
var hpf = ctl(rJ, 'hpf');
hpf.fire('pointerdown', { button: 0, clientY: 300 }); hpf.fire('pointermove', { clientY: 230 }); hpf.fire('pointerup', {});
ok(jv['juno.hpf'] === Math.round(jv['juno.hpf']) && jv['juno.hpf'] > 1, 'the HPF fader snaps to whole positions (' + jv['juno.hpf'] + ')');
var bendC = ctl(rJ, 'bend');
ok(bendC && bendC.attrs['data-inactive'] === 'true' && bendC.attrs.opacity === '0.45' && bendC.find(function (n) { return n.tagName === 'TITLE' && /does not use it/.test(n.textContent); }).length === 1, 'bend is drawn dimmed with a title saying it is inactive');
var jkeys = rJ.el.find(function (n) { return n.attrs['data-midi'] != null; });
ok(jkeys.length === 49 && jkeys.every(function (k) { return k.attrs.role === 'button'; }), 'HVT-106 audition strip: 49 keys (C2..C6), buttons when the host has audition');
var c3 = jkeys.filter(function (k) { return k.attrs['data-midi'] === '48'; })[0];
c3.fire('pointerdown', { shiftKey: true }); c3.fire('pointerup', {});
ok(auditions.length === 3 && auditions.map(function (a) { return a[1]; }).join() === '48,52,55' && auditions[0][0] === 'juno' && rJ.kit.state.lastAudition.ok, 'Shift-click on C3 auditions a C major triad on the juno track');
ok(rJ.el.find(function (n) { return n.attrs['data-seq'] === 'poly'; }).length === 1 && rJ.el.find(function (n) { return /^Copy the selected chord/.test(n.attrs['aria-label'] || ''); })[0].attrs['aria-disabled'] === 'true', 'HVT-106: the poly sequencer is drawn, its edit keys disabled on a host without an editor');
var LJ = LIVE.n; rJ.dispose();
ok(rJ.listenerCount() === 0 && listenersUnder(rJ.el) === 0 && LIVE.n < LJ, 'HVT-106 dispose removes its listeners');

// ---- HVT-106 polyphonic sequencer on the real Host (Showroom Crew W2)
ed.group(function (e) { e.addTrack({ name: 'juno', type: 'juno', inst: 'juno', kind: 'melody', family: 'keys', gain: 0.8, variants: { A: { bars: 1, cells: [] } } }); });
host.commit();
var dJ = host.device('track:juno');
if (dJ) {
  var rP = P.render(dJ, host, { rec: true }); rP.update();
  function cJ() { var t = sb.Panels.util.findTrack(host.document(), 'juno'), vn = sb.Panels.util.variantName(host.document().sections[host.transport.pos().section], 'juno'); return vn ? t.variants[vn].cells : null; }
  var pk = function (m) { return rP.el.find(function (n) { return n.attrs['data-midi'] === String(m); })[0]; };
  var psk = rP.el.find(function (n) { return /^Step \d+/.test(n.attrs['aria-label'] || ''); });
  psk[4].fire('click', {});
  var up0 = undoN();
  [62, 65, 69, 72].forEach(function (m) { pk(m).fire('pointerdown', {}); pk(m).fire('pointerup', {}); });
  ok(cJ()[4] && cJ()[4].notes.join() === '62,65,69,72' && cJ()[4].note === 62 && undoN() === up0 + 4, 'HVT-106: with REC each key adds a chord note to step 5 (cell.notes, note = lowest), one undo entry each');
  rP.update();
  ok(/Step 5: Dm7/.test(psk[4].attrs['aria-label']), 'HVT-106: the step names the chord Dm7 (' + psk[4].attrs['aria-label'] + ')');
  ok(pk(65).attrs.fill === '#e8781e' && pk(64).attrs.fill !== '#e8781e', 'HVT-106: the keyboard lights the selected step\'s chord');
  rP.el.find(function (n) { return /^Copy the selected chord/.test(n.attrs['aria-label'] || ''); })[0].fire('click', {});
  ok(cJ()[5] && cJ()[5].notes.join() === '62,65,69,72' && undoN() === up0 + 5, 'HVT-106: COPY (chord memory) copies to step 6, one undo entry');
  rP.dispose();
}

// ==================================================================== machine functions (Showroom Crew W3)
// A machine page's song: every kit track holds variants A..; sections 'A' and 'B' play slot 1's A and B. The panel's bank:
// slot k = variants LET[2k] / LET[2k+1]; modes = the transport's loop; accent row = cell.acc on every hit of a step.
(function () {
  function bankDoc(kit, extra) {
    var pa = {}, pb = {};
    kit.forEach(function (t) { pa[t] = 'A'; pb[t] = 'B'; });
    return { v: 1, name: 'bank', bpm: 120, swing: 0, key: 'C', progression: [], sends: {},
      tracks: kit.map(function (t) { return { name: t, type: t, inst: t, kind: 'drum', family: 'drums', gain: 0.8, variants: { A: (extra[t] || ['................'])[0], B: (extra[t] || ['', '................'])[1] || '................' } }; }),
      sections: [{ name: 'A', bars: 1, play: pa }, { name: 'B', bars: 1, play: pb }] };
  }
  var K8 = ['bd808', 'sd808', 'lt808', 'mt808', 'ht808', 'lc808', 'mc808', 'hc808', 'rs808', 'cl808', 'cp808', 'ma808', 'cb808', 'cy808', 'oh808', 'ch808'];
  var hb = sb.Host.create({ doc: bankDoc(K8, { bd808: ['x...x...x...x...', 'x...x...x...x.x.'], sd808: ['....x.......x...', '....x.......x...'] }) });
  function U() { return hb.editor()._undo.length; }
  function cellsB(t, L) { var tr = sb.Panels.util.findTrack(hb.document(), t); return tr.variants[L] ? tr.variants[L].cells.slice(0, 16) : null; }
  var rb8 = P.render(hb.device('track:bd808'), hb, { layout: 'landscape' }), Mb = rb8.kit.machine;
  rb8.update();
  ok(Mb && Mb.bank() === true && Mb.slot() === 0 && Mb.mode() === 'AB', 'W3 808: the panel sees the bank (sections A and B), pattern 1, mode A then B');
  var kb8 = function () { return rb8.el.find(function (n) { return /^Step \d+/.test(n.attrs['aria-label'] || ''); }); };
  ok(kb8().length === 16 && rb8.el.find(function (n) { return n.attrs['class'] === 'pn-btn pn-slot'; }).length === 8, 'W3 808: sixteen keys and eight pattern slots');
  var modeBtn = function (re) { return rb8.el.find(function (n) { return /pn-mode/.test(n.attrs['class'] || '') && re.test(n.attrs['aria-label'] || ''); })[0]; };
  modeBtn(/^Variation A$/).fire('click', {});
  ok(Mb.mode() === 'A' && hb.transport.loopSection === 'A', 'W3 808: A loops section A');
  var u = U();
  kb8()[1].fire('click', {});
  ok(cellsB('bd808', 'A')[1] && !cellsB('bd808', 'B')[1] && U() === u + 1, 'W3 808: in A a key writes variant A only, one undo entry');
  modeBtn(/^Variation B$/).fire('click', {});
  ok(Mb.mode() === 'B' && hb.transport.loopSection === 'B', 'W3 808: B loops section B');
  rb8.update(); kb8()[3].fire('click', {});
  ok(cellsB('bd808', 'B')[3] && !cellsB('bd808', 'A')[3], 'W3 808: in B a key writes variant B');
  modeBtn(/^Play A then B$/).fire('click', {});
  ok(Mb.mode() === 'AB' && hb.transport.loopSection === null, 'W3 808: A then B lets the song loop (both sections)');
  // copy A to B
  modeBtn(/^Variation A$/).fire('click', {});
  u = U();
  rb8.el.find(function (n) { return /^Copy variation A onto B/.test(n.attrs['aria-label'] || ''); })[0].fire('click', {});
  ok(JSON.stringify(cellsB('bd808', 'A')) === JSON.stringify(cellsB('bd808', 'B')) && JSON.stringify(cellsB('sd808', 'A')) === JSON.stringify(cellsB('sd808', 'B')) && U() === u + 1, 'W3 808: COPY A>B makes every voice\'s B equal its A, one undo entry');
  // accent row
  Mb.select('AC'); rb8.update();
  ok(/accent/i.test(rb8.el.find(function (n) { return n.attrs['class'] === 'pn-info'; })[0].textContent), 'W3 808: AC selected, the info line says accent');
  u = U();
  kb8()[4].fire('click', {});                     // bd and sd both hit on step 5
  ok(cellsB('bd808', 'A')[4].acc === true && cellsB('sd808', 'A')[4].acc === true && cellsB('bd808', 'A')[4].vel === 1 && U() === u + 1, 'W3 808: an accent-row key accents every hit on its step, one undo entry');
  rb8.update();
  ok(kb8()[4].attrs['aria-pressed'] === 'true' && kb8()[5].attrs['aria-pressed'] === 'false', 'W3 808: the accent row shows on the keys');
  u = U(); kb8()[5].fire('click', {});
  ok(U() === u, 'W3 808: an accent on a step with no hit is not stored (the accent lives on the hits)');
  Mb.select('ch808'); rb8.update(); kb8()[4].fire('click', {});
  ok(cellsB('ch808', 'A')[4] && cellsB('ch808', 'A')[4].acc === true, 'W3 808: a new hit on a lit accent step is accented');
  kb8()[6].fire('click', { shiftKey: true });
  ok(cellsB('ch808', 'A')[6] && cellsB('ch808', 'A')[6].acc === true, 'W3 808: Shift-click makes an accented hit');
  // clear voice, clear pattern
  u = U();
  rb8.el.find(function (n) { return /^Clear the selected voice/.test(n.attrs['aria-label'] || ''); })[0].fire('click', {});
  ok(cellsB('ch808', 'A').every(function (c) { return !c; }) && cellsB('bd808', 'A').some(Boolean) && U() === u + 1, 'W3 808: CLR VOICE clears the selected voice only, one undo entry');
  u = U();
  rb8.el.find(function (n) { return /^Clear the pattern/.test(n.attrs['aria-label'] || ''); })[0].fire('click', {});
  ok(cellsB('bd808', 'A').every(function (c) { return !c; }) && cellsB('bd808', 'B').some(Boolean) && U() === u + 1, 'W3 808: CLR PTN clears the edited variation (A) of every voice, B stays, one undo entry');
  hb.editor().undo(); hb.commit();
  ok(cellsB('bd808', 'A').some(Boolean), 'W3 808: undo brings the pattern back');
  // slots
  u = U();
  rb8.el.find(function (n) { return n.attrs['aria-label'] === 'Pattern 3'; })[0].fire('click', {});
  var d8 = hb.document();
  ok(K8.every(function (t) { return d8.sections[0].play[t] === 'E' && d8.sections[1].play[t] === 'F' && sb.Panels.util.findTrack(d8, t).variants.E && sb.Panels.util.findTrack(d8, t).variants.F; }) && U() === u + 1,
    'W3 808: slot 3 makes section A play variant E and B play F on every kit track (made empty), one undo entry');
  ok(Mb.slot() === 2, 'W3 808: the panel reads slot 3 back from the document');
  // mute
  var mbd = rb8.el.find(function (n) { return /^Mute Bass Drum/.test(n.attrs['aria-label'] || ''); })[0];
  mbd.fire('click', {}); rb8.update();
  ok(hb.getParam('bd808.mute') === true && /muted/.test(mbd.attrs['aria-label']), 'W3 808: a column MUTE mutes the track');
  mbd.fire('click', {});
  ok(hb.getParam('bd808.mute') === false, 'W3 808: and unmutes it');
  ok(rb8.el.find(function (n) { return /^Mute /.test(n.attrs['aria-label'] || ''); }).length === 11, 'W3 808: eleven column mutes (not the accent column)');
  rb8.dispose();
  // portrait (phones)
  var rp8 = P.render(hb.device('track:sd808'), hb, { layout: 'portrait' });
  var vb8 = rp8.el.children[0].attrs.viewBox.split(' ');
  ok(vb8[2] === '560' && +vb8[3] > 900 && +vb8[3] < 1300, 'W3 808 portrait: 560 wide (' + vb8.join(' ') + ')');
  ok(rp8.el.find(function (n) { return /^Step \d+/.test(n.attrs['aria-label'] || ''); }).length === 16 && rp8.el.find(function (n) { return /pn-inst/.test(n.attrs['class'] || ''); }).length === 17, 'W3 808 portrait: sixteen keys and seventeen voice buttons (AC + 16)');
  var have8 = {}; rp8.el.walk(function (n) { if (n.attrs['data-param'] && /^SD /.test(n.attrs['aria-label'] || '')) have8[n.attrs['data-param']] = 1; });
  ok(Object.keys(hb.device('track:sd808').spec).filter(function (k) { return typeof hb.device('track:sd808').spec[k].min === 'number'; }).every(function (k) { return have8[k]; }), 'W3 808 portrait: every sd808 param has a knob');
  ok(!/Roland|TR-808|Rhythm Composer/i.test(rp8.el.textContent) && /HVT-808/.test(rp8.el.textContent), 'W3 808 portrait: HVT-808, no maker marks');
  rp8.el.find(function (n) { return n.attrs['aria-label'] === 'Select Cow Bell'; })[0].fire('click', {}); rp8.update();
  ok(/^CB/.test(rp8.el.find(function (n) { return n.attrs['class'] === 'pn-info'; })[0].textContent), 'W3 808 portrait: a voice button selects the voice');
  var Lp = LIVE.n; rp8.dispose();
  ok(rp8.listenerCount() === 0 && LIVE.n < Lp, 'W3 808 portrait: dispose removes its listeners');

  // 909: shuffle and the accent row on the INST row; portrait
  var K9 = ['bd909', 'sd909', 'lt909', 'mt909', 'ht909', 'rs909', 'cp909', 'ch909', 'oh909', 'cr909', 'rd909'];
  var h9 = sb.Host.create({ doc: bankDoc(K9, { bd909: ['x...x...x...x...', 'x...x...x...x...'] }) });
  var r9b = P.render(h9.device('track:bd909'), h9, { layout: 'landscape' });
  var shf = r9b.el.find(function (n) { return n.attrs.role === 'slider' && n.attrs['aria-label'] === 'Shuffle'; })[0];
  var hu = h9.editor()._undo.length;
  shf.focus(); shf.fire('keydown', { key: 'ArrowUp' }); shf.fire('keyup', {}); shf.fire('keydown', { key: 'ArrowUp' }); shf.fire('keyup', {});
  ok(Math.abs(h9.swing() - 0.4) < 1e-9 && h9.document().swing === 0.4 && h9.editor()._undo.length === hu + 2 && shf.attrs['aria-valuetext'] === '3', 'W3 909: SHUFFLE steps by a fifth (position 3 = swing 0.4), into the document, one undo entry a press');
  ok(r9b.el.find(function (n) { return /^Mute /.test(n.attrs['aria-label'] || ''); }).length === 11 && r9b.el.find(function (n) { return n.attrs['aria-label'] === 'Select accent'; }).length === 1, 'W3 909: eleven mutes and AC on the INST row');
  r9b.dispose();
  var r9p = P.render(h9.device('track:bd909'), h9, { layout: 'portrait' });
  ok(r9p.el.children[0].attrs.viewBox.split(' ')[2] === '560' && r9p.el.find(function (n) { return n.attrs['aria-label'] === 'Shuffle'; }).length === 1 && r9p.el.find(function (n) { return /pn-inst/.test(n.attrs['class'] || ''); }).length === 12, 'W3 909 portrait: 560 wide, shuffle, twelve voice buttons');
  r9p.dispose();

  // a song without the A/B sections (the main app): slots and A / B act on the section played, A then B is off
  var hs = sb.Host.create();
  hs.editor().group(function (e) { ['bd808', 'sd808'].forEach(function (t) { e.addTrack({ name: t, type: t, inst: t, family: 'drums', gain: 0.8, variants: { A: 'x...x...x...x...' } }); }); });
  var secN = hs.document().sections[0].name;
  hs.editor().setPlay(secN, 'bd808', 'A'); hs.commit();
  var rs = P.render(hs.device('track:bd808'), hs), Ms = rs.kit.machine;
  ok(Ms.bank() === false && Ms.canMode('AB') === false, 'W3 song: no bank, A then B is off');
  var us = hs.editor()._undo.length;
  rs.el.find(function (n) { return n.attrs['aria-label'] === 'Pattern 2'; })[0].fire('click', {});
  ok(hs.document().sections[0].play.bd808 === 'C' && hs.document().sections[0].play.sd808 === 'C' && hs.editor()._undo.length === us + 1, 'W3 song: slot 2 makes the current section play variant C on the kit tracks, one undo entry');
  Ms.setMode('B');
  ok(hs.document().sections[0].play.bd808 === 'D', 'W3 song: B makes it play the slot\'s B (D)');
  rs.dispose();
})();

// ---- HVT-909 voice source (Pressing Crew G2): SYNTH / SAMPLE / ROM, sampled tracks in their synthesized column
(function () {
  var S9 = sb.Sampled909, D = sb.Drums;
  ok(S9 && typeof S9.sampledOf === 'function' && D && typeof D.loadRom === 'function', 'G2 source: Sampled909 and Drums.loadRom loaded');
  var K9 = ['bd909', 'sd909', 'lt909', 'mt909', 'ht909', 'rs909', 'cp909', 'ch909', 'oh909', 'cr909', 'rd909'], pa = {}, pb = {};
  K9.forEach(function (t) { pa[t] = 'A'; pb[t] = 'B'; });
  var doc = { v: 1, name: 'src', bpm: 120, swing: 0, key: 'C', progression: [], sends: {},
    tracks: K9.map(function (t) { return { name: t, type: t, inst: t, kind: 'drum', family: 'drums', gain: 0.8, params: t === 'bd909' ? { decay: 0.2 } : undefined, variants: { A: 'x...x...x...x...', B: '................' } }; }),
    sections: [{ name: 'A', bars: 1, play: pa }, { name: 'B', bars: 1, play: pb }] };
  var h = sb.Host.create({ doc: doc });
  var r = P.render(h.device('track:bd909'), h, { layout: 'landscape' }), S = r.kit.source;
  ok(S && typeof S.set === 'function' && r.el.find(function (n) { return /(^| )pn-src( |$)/.test(n.attrs['class'] || ''); }).length === 3, 'G2 source: three source buttons and panel.kit.source');
  ok(S.value() === 'SYNTH' && S.groups().drums === 'SYNTH' && S.groups().hats === 'SYNTH', 'G2 source: a synthesized kit reads SYNTH for both groups');
  ok(S.reason('ROM') === 'no ROM images loaded' && S.reason('SAMPLE') === 'the sample files are not loaded', 'G2 source: reasons when nothing is loaded (' + S.reason('SAMPLE') + '; ' + S.reason('ROM') + ')');
  var romB = r.el.find(function (n) { return n.attrs['data-source'] === 'ROM'; })[0], samB = r.el.find(function (n) { return n.attrs['data-source'] === 'SAMPLE'; })[0];
  r.update();
  ok(romB.attrs['aria-disabled'] === 'true' && romB.attrs['data-reason'] === 'no ROM images loaded' && samB.attrs['aria-disabled'] === 'true', 'G2 source: ROM and SAMPLE drawn unavailable with their reasons');
  var u0 = h.editor()._undo.length;
  ok(S.set('SAMPLE') === false && h.editor()._undo.length === u0 && /not available/.test(S.msg), 'G2 source: SAMPLE refused while the files are not loaded, no undo entry');
  var avail = S9.available; S9.available = function () { return true; };      // as after a load
  r.update();
  ok(samB.attrs['aria-disabled'] === 'false', 'G2 source: SAMPLE enabled once the recordings are available');
  samB.fire('click', {});
  var d = h.document();
  ok(d.tracks.every(function (t) { return t.type === t.name + 's' && t.inst === t.type; }) && h.editor()._undo.length === u0 + 1, 'G2 source: SAMPLE switches every 909 track to its sampled twin, one undo entry');
  ok(d.tracks[0].params.decay === 0.2 && d.tracks[0].variants.A.cells.filter(Boolean).length === 4, 'G2 source: params and patterns carry over');
  ok(S.value() === 'SAMPLE' && P.for(h.device('track:bd909'), h) === 'hvt909' && r.kit.machine.kit().length === 11 && r.kit.machine.present('bd909'), 'G2 source: the panel still matches and draws the sampled kit in its columns');
  r.update();
  r.el.find(function (n) { return n.attrs['data-source'] === 'SYNTH'; })[0].fire('click', {});
  ok(h.document().tracks.every(function (t) { return t.type === t.name; }) && h.editor()._undo.length === u0 + 2, 'G2 source: SYNTH switches back, one undo entry');
  ok(h.editor().undo() && (h.commit(), true) && h.document().tracks[0].type === 'bd909s', 'G2 source: undo restores the sampled kit');
  h.editor().redo(); h.commit();
  // ROM: a refused image, then (test only) the checksum table naming a synthetic image so the verified path runs
  var bad = new Uint8Array(32768); for (var i = 0; i < bad.length; i++) bad[i] = (i * 7919) & 0xff;
  var done = false, res = null;
  S.loadFiles([{ name: 'bad.bin', arrayBuffer: function () { return Promise.resolve(bad.buffer.slice(0)); } }, { name: 'short.bin', arrayBuffer: function () { return Promise.resolve(new ArrayBuffer(10)); } }]).then(function (x) { res = x; done = true; });
  setImmediate(function () {
    ok(done && /bad\.bin: refused: its checksum matches none/.test(res[0].text) && /short\.bin: refused: 10 bytes/.test(res[1].text), 'G2 source: unverified and short images refused with readable messages (' + (res && res.map(function (x) { return x.text; }).join(' | ')) + ')');
    ok(S.reason('ROM') === 'no ROM images loaded' && h.document().tracks.every(function (t) { return t.type === t.name; }), 'G2 source: nothing changes after a refusal');
    var hash = D.romHash(bad), keep = { crc32: D.ROMCHIPS.hat.crc32, sha1: D.ROMCHIPS.hat.sha1 };
    D.ROMCHIPS.hat.crc32 = hash.crc32; D.ROMCHIPS.hat.sha1 = hash.sha1;
    var u1 = h.editor()._undo.length;
    S.loadFiles([{ name: 'hat.ic69', arrayBuffer: function () { return Promise.resolve(bad.buffer.slice(0)); } }]).then(function (x) {
      ok(/hat\.ic69: hat chip verified by checksum/.test(x[0].text) && S.chips().hat === 'verified' && S.reason('ROM') === '', 'G2 source: a verified image loads (' + x[0].text + ')');
      ok(S.groups().hats === 'MIXED' && h.editor()._undo.length === u1 + 0, 'G2 source: with the rom rows at their default the hats play ROM at once, the cymbals stay SYNTH (no undo entry)');
      S.set('SYNTH');
      var ch = sb.Panels.util.findTrack(h.document(), 'ch909');
      ok(ch.params.rom === 0 && S.groups().hats === 'SYNTH' && h.editor()._undo.length === u1 + 1, 'G2 source: SYNTH turns the loaded chip\'s rom rows off, one undo entry');
      S.set('ROM');
      ok(sb.Panels.util.findTrack(h.document(), 'ch909').params.rom === 1 && S.value() === 'ROM' && h.editor()._undo.length === u1 + 2, 'G2 source: ROM turns them on again, one undo entry');
      D.unloadRom(); D.ROMCHIPS.hat.crc32 = keep.crc32; D.ROMCHIPS.hat.sha1 = keep.sha1; S9.available = avail;
      var rp = P.render(h.device('track:bd909'), h, { layout: 'portrait' });
      ok(rp.kit.source && rp.el.find(function (n) { return /(^| )pn-src( |$)/.test(n.attrs['class'] || ''); }).length === 3, 'G2 source: the portrait layout has the source buttons too');
      rp.dispose(); r.dispose();
      timers.forEach(clearTimeout);
      console.log('OK: ' + passed + ' checks passed');
    });
  });
})();
