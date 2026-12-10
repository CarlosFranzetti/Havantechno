#!/usr/bin/env node
/* tools/transcribe-render.js (M1, Studio Crew): renders the ground truth for note and grid extraction.
 *
 *   node tools/transcribe-render.js [--bars 8] [--only name,name] [--out tools/out/transcribe-truth]
 *
 * Renders, in headless Chromium through the app's own engine (Sequencer.render, the same scripts as tools/importer-check.js
 * --truth), short cases whose every trigger is known, and writes for each case <name>-<stem>.wav (16-bit stereo) and one
 * <name>.json with the truth: bpm, swing, the sample where bar 1 sounds (scheduled 0.05 s plus the master chain's latency,
 * measured on a one-hit probe), and per track every event the sequencer triggered (from a dry Sequencer built from the
 * same document: absolute step, time in seconds from bar 1, vel, accent, midi, notes, dur, slide).
 *
 * The patterns, lines and chords of the test cases are original (written for this check). The 'guidance' cases render
 * the app's own song (Song.document()) at other tempos. Everything here measures the app's own instruments, not records.
 */
'use strict';
var fs = require('fs'), path = require('path'), http = require('http');
var REPO = path.resolve(__dirname, '..');
var ENGINE = ['core', 'programs', 'synths', 'drums', 'sampled909', 'assets', 'worklets', 'classics', 'processors', 'songdoc', 'sequencer', 'song'];

function args() {
  var o = { bars: 8, only: null, out: path.join(REPO, 'tools', 'out', 'transcribe-truth') }, a = process.argv.slice(2);
  for (var i = 0; i < a.length; i++) {
    if (a[i] === '--bars') o.bars = parseInt(a[++i], 10);
    else if (a[i] === '--only') o.only = a[++i].split(',');
    else if (a[i] === '--out') o.out = path.resolve(a[++i]);
    else { console.error('usage: node tools/transcribe-render.js [--bars N] [--only a,b] [--out dir]'); process.exit(2); }
  }
  return o;
}

function serve() {
  var page = '<!doctype html><meta charset="utf-8"><title>transcribe truth</title>' + ENGINE.map(function (f) { return '<script src="/app/engine/' + f + '.js"></script>'; }).join('');
  return new Promise(function (res, rej) {
    var s = http.createServer(function (q, r) {
      var p = decodeURIComponent(q.url.split('?')[0]), H = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
      if (p === '/favicon.ico') { r.writeHead(204); return r.end(); }
      if (p === '/__truth__.html') { r.writeHead(200, Object.assign({ 'Content-Type': 'text/html' }, H)); return r.end(page); }
      var f = path.normalize(path.join(REPO, p));
      if (f.indexOf(REPO + path.sep) !== 0) { r.writeHead(403); return r.end(); }
      fs.readFile(f, function (e, d) { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, Object.assign({ 'Content-Type': /\.js$/.test(f) ? 'text/javascript' : 'application/octet-stream' }, H)); r.end(d); });
    });
    s.on('error', rej); s.listen(0, '127.0.0.1', function () { res(s); });
  });
}

// ---------------------------------------------------------------- the cases (original material)
function pat(str2, bars) {           // two one-bar strings, repeated; X accent (vel 1), x 0.85, o 0.5
  var c = [], b, i, s;
  for (b = 0; b < bars; b++) { s = str2[b % str2.length]; for (i = 0; i < 16; i++) { var ch = s[i]; c.push(ch === 'X' ? { vel: 1, acc: true } : ch === 'x' ? { vel: 0.85 } : ch === 'o' ? { vel: 0.5 } : null); } }
  return c;
}
function line(list, bars, shift) {   // list of [step in a 2-bar loop, midi, len, acc, slide]
  var c = [], b, i;
  for (i = 0; i < bars * 16; i++) c.push(null);
  for (b = 0; b < bars; b += 2) list.forEach(function (q) { var x = { note: q[1] + (shift || 0), len: q[2], vel: 0.85 }; if (q[3]) x.acc = true; if (q[4]) x.slide = true; if (b * 16 + q[0] < c.length) c[b * 16 + q[0]] = x; });
  return c;
}
function chordCells(list, bars) {    // [step in a 2-bar loop, [notes], len]
  var c = [], b, i;
  for (i = 0; i < bars * 16; i++) c.push(null);
  for (b = 0; b < bars; b += 2) list.forEach(function (q) { if (b * 16 + q[0] < c.length) c[b * 16 + q[0]] = { note: q[1][0], notes: q[1].slice(), len: q[2], vel: 0.8 }; });
  return c;
}
var ACID = [[0, 33, 1, 1, 0], [2, 33, 1, 0, 0], [3, 45, 1, 0, 1], [4, 43, 2, 0, 0], [7, 36, 1, 1, 0], [8, 33, 1, 0, 0], [10, 40, 1, 0, 1], [11, 38, 1, 0, 0], [12, 33, 1, 1, 0], [14, 45, 1, 0, 0],
            [16, 33, 1, 0, 0], [17, 33, 1, 0, 0], [19, 36, 1, 1, 0], [20, 38, 1, 0, 1], [21, 40, 2, 0, 0], [24, 31, 1, 1, 0], [26, 33, 1, 0, 0], [27, 45, 1, 0, 1], [28, 43, 1, 0, 0], [30, 36, 2, 1, 0]];
var DBASS = [[0, 28, 3, 0, 0], [3, 40, 1, 0, 0], [4, 28, 2, 0, 0], [6, 31, 2, 1, 0], [8, 28, 3, 0, 0], [11, 35, 1, 0, 0], [12, 38, 2, 0, 0], [14, 40, 2, 1, 0],
             [16, 26, 3, 0, 0], [19, 38, 1, 0, 0], [20, 26, 2, 0, 0], [22, 29, 2, 1, 0], [24, 31, 4, 0, 0], [28, 33, 2, 0, 0], [30, 35, 2, 0, 0]];
var CHORDS = [[0, [57, 60, 64, 67], 2], [3, [57, 60, 64, 67], 1], [6, [57, 60, 64, 67], 2], [10, [53, 57, 60, 64], 4],
              [16, [55, 59, 62, 65], 6], [24, [48, 52, 55, 59], 8]];
function trk(name, inst, kind, gain, cells, bars, extra) {
  var t = { name: name, inst: inst, kind: kind, gain: gain, variants: { A: { bars: bars, cells: cells } } };
  if (kind === 'melody') t.gate = 1;
  for (var k in (extra || {})) t[k] = extra[k];
  return t;
}
function kit909(B) {
  return [trk('bd', 'bd909', 'drum', 0.9, pat(['x...x...x...x...', 'x...x...x..xx...'], B), B),
          trk('sd', 'sd909', 'drum', 0.7, pat(['....x.......x...', '....x.......x..o'], B), B),
          trk('cp', 'cp909', 'drum', 0.6, pat(['................', '....x.......x...'], B), B),
          trk('ch', 'ch909', 'drum', 0.45, pat(['Xo.ox.xoXo.ox.xo', 'Xo.ox.xoXo.oxo..'], B), B),
          trk('oh', 'oh909', 'drum', 0.4, pat(['..x...x...x...x.', '..x...x...x.....'], B), B),
          trk('lt', 'lt909', 'drum', 0.6, pat(['................', '..............x.'], B), B),
          trk('ht', 'ht909', 'drum', 0.6, pat(['................', '.............x..'], B), B),
          trk('cr', 'cr909', 'drum', 0.4, pat(['x...............', '................'], B), B)];
}
function kit808(B) {
  return [trk('bd', 'bd808', 'drum', 0.9, pat(['x.....x...x.....', 'x.....x...x..x..'], B), B),
          trk('sd', 'sd808', 'drum', 0.7, pat(['....x.......x...', '....x.......x...'], B), B),
          trk('cp', 'cp808', 'drum', 0.6, pat(['................', '............x...'], B), B),
          trk('ch', 'ch808', 'drum', 0.5, pat(['x.x.x...x.x.x...', 'x.x.x...x.x.x.x.'], B), B),
          trk('oh', 'oh808', 'drum', 0.4, pat(['......x.......x.', '......x.........'], B), B),
          trk('cb', 'cb808', 'drum', 0.35, pat(['..........x.....', '...x............'], B), B),
          trk('mt', 'mt808', 'drum', 0.6, pat(['................', '..............x.'], B), B)];
}
var DRUM_NAMES = ['bd', 'sd', 'cp', 'ch', 'oh', 'lt', 'ht', 'mt', 'cr', 'cb'];
function doc(bpm, swing, tracks, bars) {
  var play = {}; tracks.forEach(function (t) { play[t.name] = 'A'; });
  return { v: 1, name: 'truth', bpm: bpm, swing: swing, key: null, progression: ['Am'], sends: {}, tracks: tracks, sections: [{ name: 's', bars: bars, play: play }] };
}
function cases(B) {
  var out = [];
  [[98, 0.4], [126, 0.06], [174, 0]].forEach(function (tc) {
    var bpm = tc[0], sw = tc[1];
    out.push({ name: 'k909-' + bpm, doc: doc(bpm, sw, kit909(B).concat([trk('acid', 'tb303', 'melody', 0.6, line(ACID, B), B), trk('keys', 'juno', 'melody', 0.35, chordCells(CHORDS, B), B)]), B),
               stems: { mix: null, drums: DRUM_NAMES, bass: ['acid'], chords: ['keys'] } });
    out.push({ name: 'k808-' + bpm, doc: doc(bpm, sw, kit808(B).concat([trk('bass', 'modeld', 'melody', 0.6, line(DBASS, B), B)]), B),
               stems: { mix: null, drums: DRUM_NAMES, bass: ['bass'] } });
    out.push({ name: 'nodrums-' + bpm, doc: doc(bpm, sw, [trk('acid', 'tb303', 'melody', 0.6, line(ACID, B, 12), B), trk('keys', 'juno', 'melody', 0.4, chordCells(CHORDS, B), B)], B),
               stems: { mix: null } });
    out.push({ name: 'guidance-' + bpm, guidance: { bpm: bpm, section: 'mainA2', bars: B },
               stems: { mix: null, drums: ['kick', 'clap', 'hat_open', 'hat_closed', 'shaker', 'perc'], bass: ['bass'], nodrums: ['sub', 'bass', 'stab', 'lead', 'pad'] } });
  });
  return out;
}

// ---------------------------------------------------------------- runs in the page
async function pageCase(c) {
  var SR = 44100, d, from = 0, to;
  if (c.guidance) {
    d = Song.document(); d.bpm = c.guidance.bpm;
    var sec = null, st = 0; d.sections.forEach(function (s) { if (s.name === c.guidance.section) sec = { start: st, bars: s.bars }; st += s.bars; });
    from = sec.start; to = from + c.guidance.bars;
    d = JSON.parse(SongDoc.save(d));
  } else { d = c.doc; to = d.sections[0].bars; }
  function build(s, soloList) { Song.build(s, SongDoc.load(d)); if (soloList) soloList.forEach(function (n) { if (s.tracks[n]) s.solo(n, true); }); }
  // truth: the events of a dry sequencer over the same bars
  var dry = Sequencer.create(null, {}), ev = {};
  Song.build(dry, SongDoc.load(d));
  dry.order.forEach(function (n) {
    var tr = dry.tracks[n]; ev[n] = [];
    tr.inst.trigger = function (t, e) {
      var x = { step: e.step - from * 16, t: t, vel: e.vel, dur: e.dur };
      if (typeof e.midi === 'number') x.midi = e.midi;
      if (e.notes) x.notes = e.notes.slice();
      if (e.accent) x.accent = true;
      if (e.slide) x.slide = true;
      ev[n].push(x);
    };
  });
  if (from > 0) dry.chase(from * 16, 0);
  dry.scheduleAll(from, to, 0);
  var types = {}; dry.order.forEach(function (n) { var tr = dry.tracks[n]; types[n] = { inst: typeof tr.def.inst === 'string' ? tr.def.inst : n, kind: tr.kind }; });
  Object.keys(ev).forEach(function (n) { if (!ev[n].length) delete ev[n]; });
  // latency probe: one bd909 hit at step 0 through the same master chain
  var probe = await Sequencer.render(function (s) { Song.build(s, SongDoc.load({ v: 1, name: 'p', bpm: 120, swing: 0, key: null, progression: [], sends: {}, tracks: [{ name: 'p', inst: 'bd909', kind: 'drum', variants: { A: { bars: 1, cells: [{ vel: 1 }] } } }], sections: [{ name: 's', bars: 1, play: { p: 'A' } }] })); }, { from: 0, to: 1, sampleRate: SR, tail: 0.1 });
  var px = probe.getChannelData(0), first = -1;
  for (var i = 0; i < px.length; i++) if (Math.abs(px[i]) > 1e-4) { first = i; break; }
  var wavs = {};
  for (var k in c.stems) {
    if (!c.stems.hasOwnProperty(k)) continue;
    var list = c.stems[k];
    var buf = await Sequencer.render(function (s) { build(s, list); }, { from: from, to: to, sampleRate: SR, tail: 1 });
    var u = new Uint8Array(Sequencer.wav(buf)), str = '';
    for (var j = 0; j < u.length; j += 0x8000) str += String.fromCharCode.apply(null, u.subarray(j, j + 0x8000));
    wavs[k] = btoa(str);
  }
  return { truth: { name: c.name, bpm: d.bpm, swing: d.swing, bars: to - from, from: from, sampleRate: SR, scheduledStart: 0.05, latencySamples: first - Math.round(0.05 * SR),
                    bar1Sample: first, stepSec: 15 / d.bpm, stems: c.stems, tracks: types, events: ev }, wavs: wavs };
}

(async function main() {
  var o = args(), pw;
  try { pw = require('playwright'); } catch (e) { try { pw = require('/opt/node22/lib/node_modules/playwright'); } catch (e2) { console.error('transcribe-render: Playwright not found'); process.exit(2); } }
  fs.mkdirSync(o.out, { recursive: true });
  var srv = await serve(), br = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] }), errs = [], code = 0;
  try {
    var page = await br.newPage();
    page.on('pageerror', function (e) { errs.push(e.message); });
    page.on('response', function (r) { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
    page.on('console', function (m) { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto('http://127.0.0.1:' + srv.address().port + '/__truth__.html', { waitUntil: 'load' });
    page.setDefaultTimeout(0);
    var list = cases(o.bars).filter(function (c) { return !o.only || o.only.some(function (n) { return c.name.indexOf(n) === 0; }); });
    for (var i = 0; i < list.length; i++) {
      var t0 = Date.now(), r = await page.evaluate(pageCase, list[i]);
      Object.keys(r.wavs).forEach(function (k) { fs.writeFileSync(path.join(o.out, list[i].name + '-' + k + '.wav'), Buffer.from(r.wavs[k], 'base64')); });
      fs.writeFileSync(path.join(o.out, list[i].name + '.json'), JSON.stringify(r.truth) + '\n');
      console.log(list[i].name + ': ' + Object.keys(r.wavs).join(',') + ', latency ' + r.truth.latencySamples + ' samples, ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
    }
  } catch (e) { console.error('transcribe-render: ' + (e && e.stack || e)); code = 2; }
  console.log('page errors: ' + (errs.length ? errs.slice(0, 5).join(' | ') : 'none'));
  await br.close(); srv.close();
  process.exit(code || (errs.length ? 1 : 0));
})();
