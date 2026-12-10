#!/usr/bin/env node
/* tools/transcribe-check.js (M1, Import team, Studio Crew): checks of app/analysis/{grid,drumsteps,pitch,chords,patterns}.js
 * and tools/transcribe.js on signals made here (no renders, no files under tools/out). Prints "OK: N checks passed" and
 * exits 0, or lists the failures and exits 1. The scores on the app's own instruments are tools/transcribe-score.js.
 */
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
var io = require('./transcribe-io.js');
var L = io.load(), A = L.Analysis, I = L.Importer;
var passed = 0, failed = [];
function ok(c, msg) { if (c) passed++; else failed.push(msg); }
function near(a, b, tol, msg) { ok(Math.abs(a - b) <= tol, msg + ' (got ' + a + ', want ' + b + ' +/- ' + tol + ')'); }

var SR = 44100;
function buf(sec) { return new Float32Array(Math.round(sec * SR)); }
var seed = 12345; function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1; }
function kick(x, t, a) { var i0 = Math.round(t * SR), ph = 0; for (var i = 0; i < 0.25 * SR && i0 + i < x.length; i++) { var u = i / SR, f = 50 + 120 * Math.exp(-u / 0.03); ph += 2 * Math.PI * f / SR; x[i0 + i] += a * Math.sin(ph) * Math.exp(-u / 0.12); } }
function hat(x, t, a, dec) { var i0 = Math.round(t * SR), p = 0; for (var i = 0; i < 0.3 * SR && i0 + i < x.length; i++) { var n = rnd(), h = n - p; p = n; x[i0 + i] += a * h * Math.exp(-(i / SR) / dec); } }
function snare(x, t, a) { var i0 = Math.round(t * SR); for (var i = 0; i < 0.2 * SR && i0 + i < x.length; i++) { var u = i / SR; x[i0 + i] += a * (0.6 * rnd() * Math.exp(-u / 0.06) + 0.5 * Math.sin(2 * Math.PI * 190 * u) * Math.exp(-u / 0.05)); } }
// a band-limited saw voice whose pitch follows midiAt(t); env(t) is its gain
function voice(x, t0, t1, midiAt, a, env) {
  var ph = 0, i0 = Math.round(t0 * SR), i1 = Math.min(x.length, Math.round(t1 * SR));
  for (var i = i0; i < i1; i++) {
    var t = i / SR, f = 440 * Math.pow(2, (midiAt(t) - 69) / 12), s = 0; ph += f / SR; ph -= Math.floor(ph);
    for (var h = 1; h * f < 6000 && h <= 24; h++) s += Math.sin(2 * Math.PI * h * ph) / h;
    var g = env ? env(t - t0, t1 - t) : Math.min(1, (t - t0) / 0.003, (t1 - t) / 0.005);
    x[i] += a * 0.5 * s * g;
  }
}
function wav16(x) {
  var n = x.length, b = Buffer.alloc(44 + 2 * n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + 2 * n, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(2 * n, 40);
  for (var i = 0; i < n; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), 44 + 2 * i);
  return b;
}

ok(A && A.grid && A.drumSteps && A.pitch && A.chords && A.patterns && I, 'the analysis files and the Importer load in Node');

// ---------------------------------------------------------------- grid: 126 BPM, kick on beats, snare on 2 and 4, hats on 8ths
(function () {
  var bpm = 126, sd = 15 / bpm, off = 0.25, bars = 8, x = buf(off + bars * 16 * sd + 1);
  for (var k = 0; k < bars * 16; k++) {
    var t = off + k * sd;
    if (k % 4 === 0) kick(x, t, 0.8);
    if (k % 16 === 4 || k % 16 === 12) snare(x, t, 0.5);
    if (k % 2 === 0) hat(x, t, 0.12, k % 4 === 2 ? 0.12 : 0.02);
  }
  var g = A.grid.read({ data: x, sampleRate: SR });
  near(g.bpm, bpm, 0.1, 'grid: tempo of a 126 BPM drum loop');
  var beat = 60 / bpm, d = ((g.offset - off) / beat) % 1; if (d < 0) d += 1; d = Math.min(d, 1 - d) * beat;
  near(d * 1000, 0, 20, 'grid: beat phase (ms off the nearest beat)');
  ok(g.tempoKnown === true, 'grid: says it knows the tempo');
  ok(Array.isArray(g.why), 'grid: gives its reasons');
  var c = A.grid.cellTime({ bpm: 120, offset: 1, swing: 0.5 }, 3), sd2 = 15 / 120;
  near(c, 1 + 3 * sd2 + 0.5 * sd2 * 0.33, 1e-9, 'grid: cellTime puts odd 16ths late by swing * step * 0.33');
  // with drums: steps by piece
  var dr = A.drumSteps.read({ data: x, sampleRate: SR }, { bpm: bpm, offset: off, swing: 0 });
  var kicks = dr.pieces.kick.filter(Boolean).length, all = 0;
  Object.keys(dr.pieces).forEach(function (p) { all += dr.pieces[p].filter(Boolean).length; });
  ok(kicks >= 0.75 * bars * 4 && kicks <= bars * 4 + 2, 'drums: kicks on the beats read as kick (' + kicks + ' of ' + bars * 4 + ')');
  ok(all >= bars * 8, 'drums: every hit step is read as some piece (' + all + ')');
  var dr0 = A.drumSteps.read({ data: x, sampleRate: SR }, { bpm: bpm, offset: 0.05, swing: 0 });
  ok(dr0.lead === 0 && Math.abs(dr0.offset - 0.05) < 1e-9, 'drums: no lead bar when bar 1 is within a 16th of the start');
  ok(dr.lead === 1 && Math.abs(dr.offset - (off - 16 * sd)) < 1e-6, 'drums: a bar 1 more than a 16th in starts the reading a bar earlier');
  var dr2 = A.drumSteps.read({ data: x, sampleRate: SR }, { bpm: bpm, offset: off + 16 * sd, swing: 0 });
  ok(dr2.lead === 2 && Math.abs(dr2.offset - (off - 16 * sd)) < 1e-6, 'drums: a bar 1 read a bar late starts two bars earlier');
})();

// ---------------------------------------------------------------- mono line: notes, a glide (slide) and a legato jump (no slide)
(function () {
  var bpm = 120, sd = 15 / bpm, off = 0.2, x = buf(off + 32 * sd + 0.5);
  var line = [[0, 36, 2], [4, 43, 1], [6, 41, 1], [8, 45, 2, 'glide'], [10, 41, 2], [12, 38, 2, 'jump'], [14, 40, 2], [16, 36, 1, 'acc'], [20, 36, 1], [24, 48, 2], [28, 43, 2]];
  line.forEach(function (n, i) {
    if (i > 0 && (line[i - 1][3] === 'glide' || line[i - 1][3] === 'jump')) return;   // played by the note before, legato
    var t0 = off + n[0] * sd, t1 = t0 + n[2] * sd * 0.9, nx = line[i + 1];
    if (n[3] === 'glide' || n[3] === 'jump') t1 = off + nx[0] * sd + nx[2] * sd * 0.9;
    var m0 = n[1], m1 = nx ? nx[1] : n[1], tb = nx ? off + nx[0] * sd : 1e9;
    var f = n[3] === 'glide' ? function (t) { return t < tb ? m0 : m1 + (m0 - m1) * Math.exp(-(t - tb) / 0.03); }
          : n[3] === 'jump' ? function (t) { return t < tb ? m0 : m1; } : function () { return m0; };
    voice(x, t0, t1, f, n[3] === 'acc' ? 0.6 : 0.3);
  });
  var r = A.pitch.notes({ data: x, sampleRate: SR }, { bpm: bpm, offset: off, swing: 0 });
  var byStep = {}; r.notes.forEach(function (n) { byStep[n.step - 16 * r.lead] = n; });
  var want = { 0: 36, 4: 43, 6: 41, 8: 45, 12: 38, 16: 36, 20: 36, 24: 48, 28: 43 }, hit = 0, tot = 0;
  Object.keys(want).forEach(function (k) { tot++; if (byStep[k] && byStep[k].midi === want[k]) hit++; });
  ok(hit >= tot - 1, 'pitch: notes of a saw line on their steps (' + hit + ' of ' + tot + ')');
  ok(byStep[8] && byStep[8].slide === true, 'pitch: a glide into the next note is a slide');
  ok(!(byStep[12] && byStep[12].slide), 'pitch: a legato jump with no glide is not a slide');
  ok(byStep[16] && byStep[16].acc === true, 'pitch: a note twice as loud is an accent');
  ok(!(byStep[20] && byStep[20].acc), 'pitch: a plain note is not an accent');
  var tr = A.pitch.track({ data: x, sampleRate: SR });
  var fi = Math.round((off + 1 * sd - tr.t0) / tr.dt);
  near(tr.midi[fi], 36, 0.3, 'pitch: the tracker reads C2 inside a held note');
})();

// ---------------------------------------------------------------- chords
(function () {
  var bpm = 120, sd = 15 / bpm, off = 0.2, x = buf(off + 32 * sd + 0.5);
  var ch = [[0, [57, 60, 64], 4], [8, [53, 57, 60, 64], 4], [16, [55, 59, 62], 8], [24, [48, 52, 55, 59], 6]];
  ch.forEach(function (c) { c[1].forEach(function (m) { voice(x, off + c[0] * sd, off + (c[0] + c[2]) * sd * 0.98, function () { return m; }, 0.15); }); });
  var r = A.chords.read({ data: x, sampleRate: SR }, { bpm: bpm, offset: off, swing: 0 });
  var byStep = {}; r.chords.forEach(function (c) { byStep[c.step - 16 * r.lead] = c; });
  ch.forEach(function (c) { ok(byStep[c[0]] && byStep[c[0]].notes.join() === c[1].join(), 'chords: ' + c[1].join(',') + ' at step ' + c[0] + ' (read ' + (byStep[c[0]] ? byStep[c[0]].notes.join(',') : 'nothing') + ')'); });
  ok(r.chords.length === ch.length, 'chords: one chord per change (' + r.chords.length + ')');
  ok(byStep[16] && Math.abs(byStep[16].len - 8) <= 1, 'chords: a held chord keeps its length');
  ok(r.cells[16 * r.lead] && r.cells[16 * r.lead].note === 57 && r.cells[16 * r.lead].notes.length === 3, 'chords: a cell carries note (lowest) and notes');
})();

// ---------------------------------------------------------------- patterns and MIDI
(function () {
  var cells = []; for (var k = 0; k < 64; k++) cells.push(null);
  [0, 16, 32, 48].forEach(function (k) { cells[k] = { note: 36, vel: 0.8, len: 2, slide: true }; });
  [8, 24, 40, 56].forEach(function (k) { cells[k] = { note: 43, vel: 0.8, acc: true }; });
  var t = A.patterns.melodyTrack({ bars: 4, cells: cells }, { inst: 'tb303' });
  ok(t.kind === 'melody' && t.inst === 'tb303' && t.gate === 1, 'patterns: a melody track for the tb303');
  ok(t.variants.A.bars === 1 && t.variants.A.cells.length === 16, 'patterns: a line that repeats every bar folds to one bar');
  ok(t.variants.A.cells[0].slide === true && t.variants.A.cells[0].len === 2 && t.variants.A.cells[8].acc === true, 'patterns: slide, len and accent are kept');
  var nf = A.patterns.melodyTrack({ bars: 4, cells: cells }, { fold: false });
  ok(nf.variants.A.bars === 4, 'patterns: fold false keeps every bar');
  var pd = {}; A.drumSteps.PIECES.forEach(function (p) { pd[p] = []; for (var k2 = 0; k2 < 32; k2++) pd[p].push(null); });
  [0, 4, 8, 12, 16, 20, 24, 28].forEach(function (k) { pd.kick[k] = { vel: 1 }; });
  [2, 6, 10, 14, 18, 22, 26, 30].forEach(function (k) { pd.ohh[k] = { vel: 0.5 }; });
  var dts = A.patterns.drumTracks({ pieces: pd, bars: 2 }, { kit: 'tr808' });
  ok(dts.length === 2 && dts[0].inst === 'bd808' && dts[1].inst === 'oh808', 'patterns: one drum track per piece with hits, 808 voices');
  var chord = A.patterns.chordTrack({ bars: 1, cells: [{ note: 57, notes: [57, 60, 64], len: 4, vel: 0.7 }].concat(new Array(15).fill(null)) });
  ok(chord.variants.A.cells[0].notes.join() === '57,60,64', 'patterns: a chord track keeps the chord');
  var mid = A.patterns.toMidi(dts.concat([nf, chord]), { bpm: 125, ppq: 480, name: 'check' });
  ok(mid[0] === 0x4d && mid[1] === 0x54 && mid[2] === 0x68 && mid[3] === 0x64, 'midi: starts with MThd');
  var m = A.patterns.readMidi(mid);
  ok(m.format === 1 && m.ppq === 480 && m.tracks.length === 5, 'midi: type 1, 480 ppq, a tempo track and four tracks');
  ok(m.tracks[0].tempo === Math.round(60000000 / 125), 'midi: tempo 125 BPM');
  ok(m.tracks[1].notes.length === 4 && m.tracks[1].notes[0].ch === 9 && m.tracks[1].notes[0].midi === 36, 'midi: kicks (folded to one bar) on channel 10, note 36');
  ok(m.tracks[2].notes[0].midi === 46 && m.tracks[2].notes[0].tick === 240, 'midi: open hat note 46 on the third 16th');
  var bass = m.tracks[3].notes;
  ok(bass.length === 8 && bass[0].ch === 0 && bass[0].midi === 36, 'midi: the line on channel 1');
  ok(bass[0].dur > 2 * 120, 'midi: a slid note overlaps into the next step (legato)');
  ok(bass[1].vel > bass[0].vel, 'midi: an accent is louder');
  ok(m.tracks[4].notes.length === 3 && m.tracks[4].notes[0].tick === 0, 'midi: a chord is three notes at once');
  var sw = A.patterns.readMidi(A.patterns.toMidi(dts, { bpm: 120, swing: 0.5 }));
  ok(sw.tracks[2].notes[0].tick === 240, 'midi: swing leaves even 16ths in place');
  var t1 = [{ name: 'x', inst: 'ch909', kind: 'drum', variants: { A: { bars: 1, cells: [{ vel: 1 }, { vel: 1 }].concat(new Array(14).fill(null)) } } }];
  ok(A.patterns.readMidi(A.patterns.toMidi(t1, { bpm: 120, swing: 0.5 })).tracks[1].notes[1].tick === 120 + Math.round(0.5 * 0.33 * 120), 'midi: swing makes odd 16ths late');
  var threw = false; try { A.patterns.toMidi([], {}); } catch (e) { threw = true; }
  ok(threw, 'midi: a missing bpm is an error');
})();

// ---------------------------------------------------------------- the command line
(function () {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'transcribe-check-')), wv = path.join(dir, 'line.wav'), md = path.join(dir, 'line.mid');
  var bpm = 120, sd = 15 / bpm, off = 0.1, x = buf(off + 64 * sd + 0.3);
  for (var k = 0; k < 64; k += 2) voice(x, off + k * sd, off + (k + 1.6) * sd, (function (mm) { return function () { return mm; }; })([36, 36, 48, 36, 43, 36, 41, 39][(k / 2) % 8]), 0.3);
  fs.writeFileSync(wv, wav16(x));
  var r = cp.spawnSync(process.execPath, [path.join(__dirname, 'transcribe.js'), wv, '--stem', 'bass', '--bpm', '120', '--offset', String(off), '--json', '--mid', md], { encoding: 'utf8' });
  ok(r.status === 0, 'cli: exits 0 on a bass stem (' + r.status + ' ' + (r.stderr || '').trim() + ')');
  var j = null; try { j = JSON.parse(r.stdout); } catch (e) { j = null; }
  ok(j && j.grid && j.grid.bpm === 120 && j.tracks.length === 1, 'cli: --json prints the grid and one track');
  ok(j && j.tracks[0].variants.A.bars === 1 && j.tracks[0].variants.A.cells.filter(Boolean).length === 8, 'cli: the line folds to its one-bar repeat of 8 notes');
  ok(fs.existsSync(md) && A.patterns.readMidi(fs.readFileSync(md)).tracks.length === 2, 'cli: --mid writes a type-1 file');
  var bad = cp.spawnSync(process.execPath, [path.join(__dirname, 'transcribe.js'), wv, '--stem', 'flute'], { encoding: 'utf8' });
  ok(bad.status === 2, 'cli: a bad --stem exits 2');
  var miss = cp.spawnSync(process.execPath, [path.join(__dirname, 'transcribe.js'), path.join(dir, 'none.wav')], { encoding: 'utf8' });
  ok(miss.status === 1, 'cli: a missing file exits 1');
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
})();

if (failed.length) { failed.forEach(function (f) { console.log('FAIL: ' + f); }); console.log(failed.length + ' failed, ' + passed + ' passed'); process.exit(1); }
console.log('OK: ' + passed + ' checks passed');
