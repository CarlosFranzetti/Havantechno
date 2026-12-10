#!/usr/bin/env node
/* Check for app/ui/info.js (Studio Crew I1) in Node: a fake DOM, the real engine (for the type lists), the real manuals.
 *   node tools/info-check.js        prints "OK: N checks passed" and exits 0, else names the failing check and exits 1.
 * Covers: every Drums, Classics and Processors type, the sampler and every Panels key maps to a manual file that exists and to
 * a heading that exists in it (the legacy built-in voices of Synths have no manual: Info.has is false for them, so no button);
 * the Markdown renderer (headings, paragraphs, lists, tables, bold, inline code, links) and that it escapes markup and refuses
 * non-http links; every manual file renders with no raw Markdown left over; the window (dialog, contents list, Esc, opening at a
 * section, a failed fetch says what it tried); the Info buttons in windows.js and faces.js.
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var APP = path.join(__dirname, '..', 'app'), DOCS = path.join(__dirname, '..', 'docs', 'manual');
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

// stand-ins the browser has: fetch (reads the real manuals, or fails on a base that is not served) and URL
var fetchLog = [];
sb.fetch = function (url) {
  fetchLog.push(url);
  var m = /^http:\/\/served\/docs\/manual\/(.*)$/.exec(url);
  if (!m || !fs.existsSync(path.join(DOCS, m[1]))) return Promise.resolve({ ok: false, status: 404, text: function () { return Promise.resolve(''); } });
  return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(fs.readFileSync(path.join(DOCS, m[1]), 'utf8')); } });
};
sb.URL = URL;
function load(rel) { vm.runInContext(fs.readFileSync(path.join(APP, rel), 'utf8'), sb, { filename: rel }); }
['engine/core.js', 'engine/programs.js', 'engine/synths.js', 'engine/drums.js', 'engine/sampled909.js', 'engine/classics.js', 'engine/processors.js', 'engine/songdoc.js', 'engine/sequencer.js', 'engine/song.js', 'engine/host.js',
 'ui/widgets.js', 'ui/faces.js', 'ui/facedefs.js', 'ui/panels.js', 'ui/info.js', 'ui/windows.js'].forEach(load);

var passed = 0;
function ok(cond, msg) { if (!cond) { console.log('FAIL: ' + msg); process.exit(1); } passed++; }
var I = sb.Info;
ok(I && typeof I.open === 'function' && typeof I.render === 'function' && typeof I.has === 'function', 'Info exposes open, render and has');

// ------------------------------------------------------------------ the map
function manualText(file) { var p = path.join(DOCS, file); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; }
function headingsOf(md) { return I.parse(md).filter(function (b) { return b.t === 'h'; }).map(function (b) { return b.text; }); }
function mapped(key, label) {
  var m = I.manualFor(key);
  ok(m && I.has(key), label + ' ' + key + ' has a manual');
  var md = manualText(m.file);
  ok(md != null, key + ' -> ' + m.file + ' exists');
  if (m.heading) ok(headingsOf(md).indexOf(m.heading) >= 0, key + ' -> heading "' + m.heading + '" exists in ' + m.file);
}
var total = { drum: 0, classic: 0, proc: 0, panel: 0 };
sb.Drums.types().forEach(function (t) { mapped(t, 'drum voice'); total.drum++; });
sb.Classics.types().forEach(function (t) { mapped(t, 'classic synth'); total.classic++; });
sb.Processors.types().forEach(function (t) { mapped(t, 'processor'); total.proc++; });
mapped('sampler', 'instrument');
sb.Panels.keys().forEach(function (k) { if (/^hvt/.test(k)) { mapped(k, 'panel key'); total.panel++; } });
ok(total.drum === 27 && total.classic === 3 && total.proc >= 11 && total.panel >= 5, 'the engine lists 27 drum voices, 3 classics, at least 11 processors and 5 HVT panel keys (' + JSON.stringify(total) + ')');
sb.Synths.types().forEach(function (t) { ok(!I.has(t) && I.manualFor(t) === null, 'built-in voice ' + t + ' has no manual: no button'); });
ok(I.manualFor('bd808').file === 'machines/hvt-808.md' && I.manualFor('rd909').file === 'machines/hvt-909.md', 'the 808 voices map to hvt-808.md and the 909 voices to hvt-909.md');
ok(I.manualFor('tb303').file === 'machines/hvt-303.md' && I.manualFor('modeld').file === 'machines/hvt-d.md' && I.manualFor('juno').file === 'machines/hvt-106.md', 'tb303, modeld and juno map to their machine files');
ok(!I.has('') && !I.has(null) && !I.has('nonsense') && !I.has('bd707') && !I.has('__proto__') && !I.has('constructor'), 'unknown keys have no manual');
ok(I.open('nonsense') === null, 'open of an unknown key returns null and opens nothing');

// ------------------------------------------------------------------ the renderer
function box() { return new Node_('div'); }
function text(n) { return n.textContent; }
var c = box(), r = I.render('# Title\n\nA **bold** word, `code` and *italic*.\n\n## Section two\n\n- one\n- two with `x`\n\n1. first\n2. second\n\n### Sub\n\nlast', c);
ok(r.headings.length === 3 && r.headings[0].level === 1 && r.headings[1].text === 'Section two' && r.headings[2].level === 3, 'headings are found with their levels');
ok(c.find(function (n) { return n.tagName === 'H2' && n.tabIndex === -1; }).length === 1 && c.find(function (n) { return n.tagName === 'H1'; }).length === 1, 'headings are real h1, h2 and h3 elements, focusable');
ok(c.find(function (n) { return n.tagName === 'STRONG' && text(n) === 'bold'; }).length === 1, 'bold');
ok(c.find(function (n) { return n.tagName === 'CODE' && text(n) === 'code'; }).length === 1, 'inline code');
ok(c.find(function (n) { return n.tagName === 'EM' && text(n) === 'italic'; }).length === 1, 'italic');
ok(c.find(function (n) { return n.tagName === 'UL'; })[0].children.length === 2 && c.find(function (n) { return n.tagName === 'OL'; })[0].children.length === 2, 'a bullet list of two and a numbered list of two');
ok(/^#|\*\*|`/.test(text(c)) === false, 'no Markdown marks are left in the text');

// escaping: nothing becomes an element
var evil = '<script>alert(1)</script> and <img src=x onerror=alert(2)> & &amp; <b>x</b>\n\n| <i>h</i> | b |\n|---|---|\n| <script>z</script> | `<u>` |\n\n# <svg onload=1>\n\n- <iframe>';
c = box(); I.render(evil, c);
var bad = c.find(function (n) { return /^(SCRIPT|IMG|B|I|U|SVG|IFRAME)$/.test(n.tagName); });
ok(bad.length === 0, 'markup in the text makes no script, img, b, i, u, svg or iframe element (' + bad.map(function (n) { return n.tagName; }).join(',') + ')');
ok(text(c).indexOf('<script>alert(1)</script>') >= 0 && text(c).indexOf('<img src=x onerror=alert(2)>') >= 0 && text(c).indexOf('&amp;') >= 0, 'the markup is shown as the characters it is');
ok(c.find(function (n) { return n.attrs && Object.keys(n.attrs).some(function (k) { return /^on/i.test(k); }); }).length === 0, 'no element carries an on* attribute');

// links
c = box(); I.render('[ext](https://example.org/a?b=1) [js](javascript:alert(1)) [data](data:text/html,x) [rel](../x.html) [mail](mailto:a@b.c) [man](hvt-303.md#panel-tour) [proto](//evil.example/x) [file](file:///etc/passwd)', c);
var as = c.find(function (n) { return n.tagName === 'A'; });
function link(t) { return as.filter(function (a) { return text(a) === t; })[0]; }
ok(link('ext') && link('ext').attrs.href === 'https://example.org/a?b=1' && link('ext').attrs.target === '_blank' && link('ext').attrs.rel === 'noopener noreferrer', 'an https link opens in a new tab with rel="noopener noreferrer"');
ok(link('mail') && link('mail').attrs.target === '_blank', 'a mailto link is kept');
ok(!link('js') && !link('data') && !link('rel') && !link('proto') && !link('file'), 'javascript:, data:, file:, protocol-relative and relative non-manual targets are not links');
ok(text(c).indexOf('js') >= 0 && text(c).indexOf('data') >= 0, 'a refused link keeps its words');
ok(link('man') && link('man').attrs.target == null, 'a link to a manual file stays in the window');
var seen = null;
c = box(); I.render('[man](hvt-303.md#panel-tour)', c, { onLink: function (f, h) { seen = [f, h]; } });
c.find(function (n) { return n.tagName === 'A'; })[0].fire('click', {});
ok(seen && seen[0] === 'hvt-303.md' && seen[1] === 'panel-tour', 'a manual link calls onLink with its file and hash');

// tables
c = box(); I.render('| Parameter | Range |\n|---|:-:|\n| cutoff | 20 to 20000 Hz |\n| `a\\|b` | x |\n\nafter', c);
var tb = c.find(function (n) { return n.tagName === 'TABLE'; })[0];
ok(tb && tb.find(function (n) { return n.tagName === 'TH'; }).length === 2 && tb.find(function (n) { return n.tagName === 'TR'; }).length === 3, 'a table renders a header row of two and two body rows');
ok(tb.find(function (n) { return n.tagName === 'TD'; }).length === 4 && tb.find(function (n) { return n.tagName === 'TD' && text(n) === 'a|b'; }).length === 1, 'cells hold their text; an escaped pipe stays inside a cell');
ok(tb.find(function (n) { return n.tagName === 'TH'; })[1].style.textAlign === 'center', 'column alignment is read');
ok(c.find(function (n) { return n.tagName === 'P' && text(n) === 'after'; }).length === 1, 'text after a table is a paragraph');
ok(I.parse('a | b\nnot a table').every(function (b) { return b.t !== 'table'; }), 'a line with a pipe and no separator row is not a table');

// ------------------------------------------------------------------ every manual file renders cleanly
var files = [];
(function walk(d) { fs.readdirSync(d).forEach(function (f) { var p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.md$/.test(f)) files.push(path.relative(DOCS, p)); }); })(DOCS);
ok(files.length >= 8, 'the manual folder holds at least 8 files (' + files.length + ')');
files.forEach(function (f) {
  var md = manualText(f), el = box(), rr = I.render(md, el);
  var seps = md.split('\n').filter(function (l) { return /^\s*\|?\s*:?-{3,}:?\s*\|/.test(l); }).length;
  ok(el.find(function (n) { return n.tagName === 'TABLE'; }).length === seps, f + ': one table per separator row (' + seps + ')');
  ok(rr.headings.length > 0 && rr.headings[0].level === 1, f + ': starts with a level-1 heading');
  var plain = text(el);
  ok(!/\*\*|\]\(|^\|/m.test(plain) && !/\|---/.test(plain), f + ': no raw bold, link or table marks left in the text');
  ok(el.find(function (n) { return n.tagName === 'SCRIPT'; }).length === 0, f + ': no script element');
});
['hvt-303', 'hvt-808', 'hvt-909', 'hvt-d', 'hvt-106', 'sampler'].forEach(function (n) {
  var h2 = I.parse(manualText('machines/' + n + '.md')).filter(function (b) { return b.t === 'h' && b.level === 2; }).map(function (b) { return b.text; });
  ok(h2[0] === 'What it is' && h2[1] === 'Panel tour' && h2.indexOf('Quick start') > 0, n + ': the contents list will show What it is, Panel tour ... Quick start');
});

// ------------------------------------------------------------------ the window
var winLayer = sb.document.getElementById('windows');
I.register('machines/hvt-303.md', manualText('machines/hvt-303.md'));
I.register('processors/processors.md', manualText('processors/processors.md'));
function tick() { return new Promise(function (res) { setTimeout(res, 5); }); }
function winsNow() { return winLayer.find(function (n) { return n.className === 'info-win'; }); }
(async function () {
  var a = I.open('tb303');
  ok(a && winsNow().length === 1, 'Info.open(tb303) opens one window');
  await tick();
  var w = winsNow()[0];
  ok(w.attrs.role === 'dialog' && /HVT-303/.test(w.attrs['aria-label']) && w.tabIndex === -1, 'the window is a labelled dialog and focusable');
  ok(sb.document.activeElement === w, 'the window has the focus on opening');
  ok(w.find(function (n) { return n.tagName === 'H1'; }).length === 1 && w.find(function (n) { return n.tagName === 'H2'; }).length === 9, 'the manual is drawn: one h1 and the nine h2 headings');
  var nav = w.find(function (n) { return n.tagName === 'NAV'; })[0];
  var navBtns = nav.find(function (n) { return n.tagName === 'BUTTON'; });
  ok(nav && !nav.hidden && navBtns.length === 9 && navBtns[0].textContent === 'What it is' && navBtns[1].textContent === 'Panel tour', 'a contents list of the ## headings (9)');
  navBtns[3].fire('click', {});
  ok(sb.document.activeElement.tagName === 'H2' && sb.document.activeElement.textContent === 'Quick start', 'a contents entry moves the focus to its heading');
  ok(I.open('tb303') === a || winsNow().length === 1, 'opening the same manual again does not open a second window');
  ok(winsNow().length === 1, 'still one window');
  w.fire('keydown', { key: 'Escape' });
  ok(winsNow().length === 0 && I.openCount() === 0, 'Esc closes the window');

  I.open('reverb'); await tick();
  ok(winsNow().length === 1 && sb.document.activeElement.tagName === 'H2' && sb.document.activeElement.textContent === 'Reverb', 'Info.open(reverb) opens processors.md at the Reverb section');
  var pw = winsNow()[0], pn = pw.find(function (n) { return n.tagName === 'NAV'; })[0].find(function (n) { return n.tagName === 'BUTTON'; });
  ok(pn.length >= 12, 'the processors contents list holds every ## section (' + pn.length + ')');
  I.open('eq3'); await tick();
  ok(winsNow().length === 1 && sb.document.activeElement.textContent === 'EQ3', 'a second processor reuses the window and moves to its section');
  pw.find(function (n) { return n.tagName === 'BUTTON' && n.attrs['aria-label'] === 'Close Info'; })[0].fire('click', {});
  ok(winsNow().length === 0, 'the close button closes');

  // a fetch: the first base is not served, the second is (the repository root served, as the web server does)
  I.config({ bases: ['http://elsewhere/docs/manual/', 'http://served/docs/manual/'] });
  fetchLog.length = 0;
  I.open('bd808'); await tick(); await tick();
  ok(fetchLog.length === 2 && /elsewhere/.test(fetchLog[0]) && /served.*hvt-808\.md$/.test(fetchLog[1]), 'a manual that is not at the first base is fetched from the second');
  var w808 = winsNow()[0];
  ok(w808 && /HVT-808/.test(text(w808)) && sb.document.activeElement.textContent === 'Panel tour', 'a drum voice opens the HVT-808 manual at Panel tour');
  I.closeAll();
  // failure
  I.config({ bases: ['http://elsewhere/docs/manual/', 'http://nowhere/docs/manual/'] });
  I.open('hvt909'); await tick(); await tick();
  var wf = winsNow()[0];
  ok(wf && /could not be loaded/.test(text(wf)) && /elsewhere/.test(text(wf)) && /nowhere/.test(text(wf)), 'a failed fetch says which addresses it tried');
  ok(wf.find(function (n) { return n.attrs.role === 'alert'; }).length === 1, 'and is announced as an alert');
  I.closeAll();
  I.config({ bases: ['http://served/docs/manual/'] });
  I.open('hvt909'); await tick(); await tick();
  ok(winsNow().length === 1 && /HVT-909/.test(text(winsNow()[0])), 'a failure is not remembered: opening again after the base is right shows the manual');
  I.closeAll();

  // ---------------------------------------------------------------- the hooks
  var host = sb.Host.create();
  var devs = host.devices();
  var rev = devs.filter(function (d) { return d.type === 'reverb'; })[0], kick = devs.filter(function (d) { return d.type === 'kick' && d.kind === 'instrument'; })[0];
  ok(rev && kick, 'the default song has a reverb and a kick device');
  function infoBtns(el) { return el.find(function (n) { return n.tagName === 'BUTTON' && /^Info: /.test(n.attrs['aria-label'] || ''); }); }
  var f1 = sb.Faces.render(rev, 'face', host);
  var fb = infoBtns(f1.el);
  ok(fb.length === 1 && fb[0].textContent === 'Info' && fb[0].attrs['aria-label'] === 'Info: ' + (rev.name || rev.type), 'a processor face has an Info button in its head, labelled with its name');
  var stopped = 0; fb[0].fire('click', { stopPropagation: function () { stopped++; } });
  ok(stopped === 1 && winsNow().length === 1, 'its click opens the manual and does not reach the head');
  I.closeAll();
  ok(infoBtns(sb.Faces.render(kick, 'face', host).el).length === 0, 'a built-in voice with no manual gets no Info button');
  ok(infoBtns(sb.Faces.render(rev, 'window', host).el).length === 0, 'the window density has no head of its own: the window owns the button');
  f1.dispose && f1.dispose();
  sb.Windows.init({ host: host, layer: winLayer });
  sb.Windows.open(rev.id, host);
  var dw = winLayer.find(function (n) { return /(^| )wn-win( |$)/.test(n.className); })[0];
  var wb = dw.find(function (n) { return n.tagName === 'BUTTON' && /wn-info/.test(n.className); })[0];
  ok(wb && !wb.hidden && wb.textContent === 'Info' && /^Info: /.test(wb.attrs['aria-label']), 'a processor device window shows the Info button in its head');
  wb.fire('click', {});
  await tick(); await tick();
  ok(winsNow().length === 1 && /Reverb/.test(winsNow()[0].attrs['aria-label'] + text(winsNow()[0])), 'the window button opens the processor manual');
  I.closeAll(); sb.Windows.close(rev.id);
  sb.Windows.open(kick.id, host);
  dw = winLayer.find(function (n) { return /(^| )wn-win( |$)/.test(n.className); })[0];
  wb = dw.find(function (n) { return n.tagName === 'BUTTON' && /wn-info/.test(n.className); })[0];
  ok(wb && wb.hidden, 'the button stays hidden for a device with no manual');
  sb.Windows.close(kick.id);
  var hv = host.editor();
  hv.group(function (e) { e.addTrack({ name: 'bd808', type: 'bd808', inst: 'bd808', family: 'drums', gain: 0.8, variants: { A: '................' } }); });
  host.commit();
  sb.Windows.open('track:bd808', host);
  dw = winLayer.find(function (n) { return /(^| )wn-win( |$)/.test(n.className); })[0];
  wb = dw.find(function (n) { return n.tagName === 'BUTTON' && /wn-info/.test(n.className); })[0];
  ok(wb && !wb.hidden && wb.attrs['aria-label'] === 'Info: HVT-808', 'an HVT-808 voice window shows Info: HVT-808');
  sb.Windows.close('track:bd808');

  console.log('OK: ' + passed + ' checks passed');
  process.exit(0);
})().catch(function (e) { console.log('FAIL: exception ' + (e && e.stack || e)); process.exit(1); });
