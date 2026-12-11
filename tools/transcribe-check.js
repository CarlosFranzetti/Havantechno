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
var VERBOSE = process.argv.indexOf('--verbose') >= 0;   // --verbose prints every row
function ok(c, msg) { if (VERBOSE) console.log((c ? 'ok: ' : 'NOT OK: ') + msg); if (c) passed++; else failed.push(msg); }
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

// ---------------------------------------------------------------- grid on material made to look like real stems
// Straight sixteenths with onset smear (slow hat attacks, timing jitter), kicks with long tails, a reverb tail, late
// percussion at one place in the beat, an off-beat bass alone, triplet hats, eighth notes only. Each reproduces an error
// measured on real HT-Demucs stems or found while fixing them (M1's log, 10 December 2026).
function verb(x, t60, wet) {   // four feedback combs, a cheap reverb tail
  var y = new Float32Array(x.length), ds = [0.0297, 0.0371, 0.0411, 0.0437];
  ds.forEach(function (d) { var n = Math.round(d * SR), g = Math.pow(10, -3 * d / t60), buf2 = new Float32Array(x.length); for (var i = 0; i < x.length; i++) { buf2[i] = x[i] + (i >= n ? g * buf2[i - n] : 0); y[i] += buf2[i] * wet / 4; } });
  for (var i = 0; i < x.length; i++) x[i] += y[i];
  return x;
}
function realish(o) {
  var bpm = o.bpm, sd = 15 / bpm, off = o.off, bars = o.bars || 12, x = buf(off + bars * 16 * sd + 1.5), k;
  function add(t, fn, dur) { var i0 = Math.round(t * SR); for (var i = 0; i < dur * SR && i0 + i < x.length; i++) if (i0 + i >= 0) x[i0 + i] += fn(i / SR); }
  for (k = 0; k < bars * 16; k++) {
    var t = off + k * sd + (o.jit ? rnd() * o.jit : 0) + (o.swing && k % 2 ? o.swing * sd * 0.33 : 0), bar = Math.floor(k / 16);
    var gain = o.sections ? (bar % 4 === 3 && k % 16 >= 8 ? 0.15 : 1) : 1;   // the last half bar of every fourth bar drops out
    if (o.drumJumpAt != null) gain = ((k - o.drumJumpAt) % 64 + 64) % 64 < 8 && k >= o.drumJumpAt ? 1 : (((k - o.drumJumpAt) % 64 + 64) % 64 >= 56 ? 0.15 : 1);
    if (o.kick && k % 4 === 0) (function (tt, g) { var ph = 0; add(tt, function (u) { var f = 45 + 90 * Math.exp(-u / 0.04); ph += 2 * Math.PI * f / SR; return g * 0.9 * Math.sin(ph) * Math.exp(-u / o.kickTail) * Math.min(1, u / 0.002) + g * 0.2 * rnd() * Math.exp(-u / 0.004); }, 2.0); })(t, gain);
    if (o.clap && (k % 16 === 4 || k % 16 === 12)) (function (tt, g) { add(tt, function (u) { return g * 0.4 * rnd() * Math.exp(-u / 0.09) * Math.min(1, u / 0.006); }, 0.6); })(t, gain);
    if (o.perc && k % 16 === o.perc.pos) add(t + o.perc.late, function (u) { return o.perc.lev * Math.sin(2 * Math.PI * 620 * u) * Math.exp(-u / 0.05) * Math.min(1, u / 0.001); }, 0.3);
    if (o.trip && k % 4 === 0) [0, 4 / 3, 8 / 3].forEach(function (f) { var p = 0; add(t + f * sd, function (u) { var n = rnd(), h = n - p; p = n; return 0.1 * h * Math.exp(-u / 0.03) * Math.min(1, u / 0.003); }, 0.3); });
    if (o.hats && o.hats(k)) (function (tt, a, g) { var p = 0; add(tt, function (u) { var n = rnd(), h = n - p; p = n; return g * a * h * Math.exp(-u / 0.03) * Math.min(1, u / o.hatAtk); }, 0.3); })(t, k % 2 ? o.oddLev : o.evenLev, gain);
  }
  if (o.bass) o.bass(bars).forEach(function (nt) { voice(x, off + nt[0] * sd, off + (nt[0] + nt[2]) * sd * 0.999, (function (mm) { return function () { return mm; }; })(nt[1]), 0.25, function (u, left) { return Math.min(1, u / o.bassAtk, left / 0.01); }); });
  if (o.verb) verb(x, o.verb, o.wet);
  return { data: x, sampleRate: SR };
}
function phaseMs(g, off, bpm) { var beat = 60 / bpm, d = ((g.offset - off) / beat) % 1; if (d < 0) d += 1; return (d > 0.5 ? d - 1 : d) * beat * 1000; }
function barBeats(t, off, bpm) { var beat = 60 / bpm; return ((((t - off) / beat) % 4) + 4) % 4; }
(function () {
  var G = A.grid;
  var late1 = G.read(realish({ bpm: 127.97, off: 0.0286, kick: 1, kickTail: 0.4, clap: 1, hats: function (k) { return k % 4 === 2; }, evenLev: 0.12, oddLev: 0.1, hatAtk: 0.003, perc: { pos: 1, late: 0.022, lev: 0.3 }, verb: 1.0, wet: 0.4 }));
  ok(late1.swing === 0, 'grid real-ish: a percussion hit 22 ms late at one off-beat place each bar is not swing (read ' + late1.swing + ')');
  var smear = G.read(realish({ bpm: 125.276, off: 0.0205, kick: 1, kickTail: 0.4, clap: 1, hats: function () { return true; }, evenLev: 0.1, oddLev: 0.05, hatAtk: 0.03, verb: 1.5, wet: 0.7, jit: 0.003 }));
  ok(smear.swing <= 0.08, 'grid real-ish: straight sixteenths with slow, quiet off-beat hats in reverb read as (nearly) straight (read ' + smear.swing + ')');
  ok(Math.abs(phaseMs(smear, 0.0205, 125.276)) < 15, 'grid real-ish: beat phase within 15 ms with smeared hats and long kicks (' + phaseMs(smear, 0.0205, 125.276).toFixed(1) + ' ms)');
  var sw = G.read(realish({ bpm: 122, off: 0.03, kick: 1, kickTail: 0.3, clap: 1, hats: function () { return true; }, evenLev: 0.1, oddLev: 0.08, hatAtk: 0.003, swing: 0.4, verb: 0.8, wet: 0.3 }));
  near(sw.swing, 0.4, 0.1, 'grid real-ish: swung sixteenths (0.4) still read as swing');
  var ob = G.read(realish({ bpm: 125.276, off: 0.0205, bass: function (b) { var r = []; for (var k = 2; k < b * 16; k += 4) r.push([k, [33, 33, 45, 36][((k - 2) / 4) % 4], 1.6]); return r; }, bassAtk: 0.015, verb: 0.6, wet: 0.3 }));
  ok(!ob.beatKnown || Math.abs(phaseMs(ob, 0.0205, 125.276)) < 25, 'grid real-ish: an off-beat bass alone does not claim a beat it cannot see (known ' + ob.beatKnown + ', ' + phaseMs(ob, 0.0205, 125.276).toFixed(0) + ' ms)');
  var tr = G.read(realish({ bpm: 125.276, off: 0.0205, kick: 1, kickTail: 0.35, clap: 1, trip: 1, verb: 0.8, wet: 0.3 }));
  near(tr.bpm, 125.276, 0.1, 'grid real-ish: four-to-the-floor with triplet hats keeps its tempo (not 1.5 times it)');
  var e8 = G.read(realish({ bpm: 125.276, off: 0.0205, kick: 1, kickTail: 0.35, clap: 1, hats: function (k) { return k % 4 === 2; }, evenLev: 0.15, oddLev: 0.1, hatAtk: 0.003 }));
  near(e8.bpm, 125.276, 0.1, 'grid real-ish: eighth notes only keep their tempo (not half of it)');
  ok(e8.swing === 0, 'grid real-ish: eighth notes only read no swing');

  // bar 1 from counted evidence. True bar 1 is one beat after the first kick, as S1 read on a real stem.
  ok(typeof G.downbeat === 'function', 'downbeat: Analysis.grid.downbeat exists');
  if (typeof G.downbeat !== 'function') return;
  var bpm = 127.97, beat = 60 / bpm, off = 0.0286, trueBar = off + beat, bars = 24;
  function bassLine(changeAt, extra) {   // a stable note per beat; a new note on beat changeAt of each bar (+ extra beats)
    return function (b) { var r = [], notes = [33, 36, 31, 38, 29, 35], cur = 0, n = 0;
      for (var j = 0; j < b * 4; j++) { var pos = ((j - 1) % 4 + 4) % 4, barN = Math.floor((j - 1) / 4);
        if (pos === changeAt || (extra && extra(pos, barN))) { n++; cur = notes[n % notes.length]; }
        r.push([j * 4, cur, 3.6]); }
      return r; };
  }
  var drumsG = realish({ bpm: bpm, off: off, bars: bars, kick: 1, kickTail: 0.4, clap: 1, hats: function (k) { return k % 2 === 0; }, evenLev: 0.1, oddLev: 0.1, hatAtk: 0.003, drumJumpAt: 4, verb: 0.6, wet: 0.3 });
  var bassG = realish({ bpm: bpm, off: off, bars: bars, bass: bassLine(0, function (pos, barN) { return pos === 3 && barN % 3 === 0; }), bassAtk: 0.01 });
  var dg = G.downbeat({ bpm: bpm, offset: off }, { drums: drumsG, bass: bassG });
  ok(dg.settled === true && dg.confidence >= 0.5, 'downbeat: bass changes and drum jumps on the same beat settle bar 1 (settled ' + dg.settled + ', confidence ' + dg.confidence + ', ' + JSON.stringify(dg.evidence) + ')');
  ok(dg.offset != null && Math.min(barBeats(dg.offset, trueBar, bpm), 4 - barBeats(dg.offset, trueBar, bpm)) < 0.05, 'downbeat: bar 1 found one beat after the first kick');
  var rg = G.read(drumsG, { bass: bassG });
  ok(rg.downbeatKnown === true && Math.min(barBeats(rg.offset, trueBar, bpm), 4 - barBeats(rg.offset, trueBar, bpm)) < 0.05, 'grid: read with the bass stem knows bar 1 (' + rg.downbeatKnown + ', ' + barBeats(rg.offset, trueBar, bpm).toFixed(2) + ' beats off)');
  // Modus-like: the bass changes split between two beats, the drum jumps on a third
  var bassM = realish({ bpm: bpm, off: off, bars: bars, bass: bassLine(2, function (pos, barN) { return pos === 3 && barN % 5 !== 0; }), bassAtk: 0.01 });
  var drumsM = realish({ bpm: bpm, off: off, bars: bars, kick: 1, kickTail: 0.4, clap: 1, hats: function (k) { return k % 2 === 0; }, evenLev: 0.1, oddLev: 0.1, hatAtk: 0.003, drumJumpAt: 0, verb: 0.6, wet: 0.3 });
  var dm = G.downbeat({ bpm: bpm, offset: off }, { drums: drumsM, bass: bassM });
  ok(dm.settled === false && dm.confidence <= 0.3, 'downbeat: bass changes split between two beats and drum jumps on another are not settled (settled ' + dm.settled + ', confidence ' + dm.confidence + ', ' + JSON.stringify(dm.evidence) + ')');
  var rm = G.read(drumsM, { bass: bassM });
  ok(rm.downbeatKnown === false, 'grid: read with that bass stem does not claim bar 1');
  ok(rm.why.some(function (w) { return /bar 1: not settled/.test(w); }), 'grid: and says why');
  // a steady loop: nothing counted, nothing settled
  var steady = realish({ bpm: bpm, off: off, bars: 8, kick: 1, kickTail: 0.3, hats: function (k) { return k % 2 === 0; }, evenLev: 0.1, oddLev: 0.1, hatAtk: 0.003 });
  var ds = G.downbeat({ bpm: bpm, offset: off }, { drums: steady });
  ok(ds.settled === false && ds.confidence === 0, 'downbeat: a steady loop gives no settled bar 1');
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

// ---------------------------------------------------------------- drums on hard material (the causes suspected on real stems)
// Synthetic 8-bar loops at 128 BPM with known steps; scored per voice (kick; hats = chh, ohh, cym; clap = snare, other).
function drumCase(o) {
  var bpm = o.bpm || 128, sd = 15 / bpm, off = 0.1, bars = 8, x = buf(off + bars * 16 * sd + 1.5), hx = buf(off + bars * 16 * sd + 1.5), T = { kick: [], hat: [], clap: [] }, ghost = [], k;
  function add(y, t, dur, fn) { var i0 = Math.round(t * SR); for (var i = 0; i < dur * SR && i0 + i < y.length; i++) if (i0 + i >= 0) y[i0 + i] += fn(i / SR); }
  function kk(t, q) { var ph = 0, D = q.dur || 0.6; add(x, t, D, function (u) { var f = q.f1 + (q.f0 - q.f1) * Math.exp(-u / q.sweep); ph += 2 * Math.PI * f / SR; return q.a * Math.sin(ph) * Math.exp(-u / q.tau) * Math.min(1, u / 0.001, (D - u) / 0.03) + (q.click || 0) * rnd() * Math.exp(-u / (q.clickTau || 0.003)); }); }
  function hh(t, a, dec) { var p = 0, q = 0; add(hx, t, 0.5, function (u) { var n = rnd(), h = n - p; p = n; var h2 = h - q; q = h; return a * h2 * 0.5 * Math.exp(-u / dec) * Math.min(1, u / 0.0005); }); }
  function cl(t, a) { var w = 2 * Math.PI * 1200 / SR, r = 0.93, y1 = 0, y2 = 0; add(x, t, 0.3, function (u) { var e = 0; [0, 0.01, 0.02].forEach(function (d) { if (u >= d) e += Math.exp(-(u - d) / 0.008); }); if (u > 0.02) e += Math.exp(-(u - 0.02) / 0.08); var y = rnd() * e + 2 * r * Math.cos(w) * y1 - r * r * y2; y2 = y1; y1 = y; return a * y * 0.12; }); }
  for (k = 0; k < bars * 16; k++) {
    var t = off + k * sd;
    if (o.kickAt(k)) { kk(t, o.kick); T.kick.push(k); }
    if (o.subAfter && o.kickAt(k - 1)) (function (tt) { var ph = 0; add(x, tt, 0.3, function (u) { ph += 2 * Math.PI * 49 / SR; return o.subAfter * Math.sin(ph) * Math.min(1, u / 0.02) * Math.exp(-u / 0.1); }); })(t);
    var h = o.hatAt ? o.hatAt(k) : null; if (h) { hh(t, h[0], h[1]); if (!h[2]) T.hat.push(k); else ghost.push(k); }
    if (o.clapAt && o.clapAt(k)) { cl(t, o.clapAmp || 0.8); T.clap.push(k); }
  }
  if (o.hatVerb) verb(hx, o.hatVerb[0], o.hatVerb[1]);
  for (k = 0; k < x.length; k++) x[k] += hx[k];
  var r = A.drumSteps.read({ data: x, sampleRate: SR }, { bpm: bpm, offset: off, swing: 0 }), got = { kick: {}, hat: {}, clap: {}, rest: {} };
  r.hits.forEach(function (q) { var st = q.step - 16 * r.lead, v = q.piece === 'kick' ? 'kick' : /hh|cym/.test(q.piece) ? 'hat' : /snare|other/.test(q.piece) ? 'clap' : 'rest'; got[v][st] = 1; });
  var out = {};
  // a ghost hat (not required) that is read is neither a true hit nor a false one
  out.ghosts = Object.keys(got.hat).map(Number).filter(function (st) { return ghost.indexOf(st) >= 0; }).length; out.ghostN = ghost.length;
  ghost.forEach(function (st) { delete got.hat[st]; });
  ['kick', 'hat', 'clap'].forEach(function (v) { var rd = Object.keys(got[v]).map(Number), tp = rd.filter(function (st) { return T[v].indexOf(st) >= 0; }).length; out[v] = { P: rd.length ? tp / rd.length : (T[v].length ? 0 : 1), R: T[v].length ? tp / T[v].length : 1, read: rd.length, n: T[v].length }; });
  out.rest = Object.keys(got.rest).length;
  return out;
}
(function () {
  var K909 = { f0: 220, f1: 50, sweep: 0.03, tau: 0.25, a: 0.9, click: 0.4 }, KLONG = { f0: 230, f1: 45, sweep: 0.06, tau: 0.45, a: 0.9, click: 0.05, dur: 1.2 };
  var off2 = function (k) { return k % 4 === 2 ? [0.3, 0.05] : null; };
  var KBIG = { f0: 220, f1: 50, sweep: 0.03, tau: 0.25, a: 0.9, click: 0.9, clickTau: 0.012 };
  var cases = [
    ['a kick under a loud hat on the same step', { kick: K909, kickAt: function (k) { return k % 4 === 0; }, hatAt: function (k) { return [k % 4 === 0 ? 0.9 : 0.4, 0.03]; } }],
    ['a kick under a clap on the same step', { kick: K909, kickAt: function (k) { return k % 4 === 0; }, clapAt: function (k) { return k % 8 === 4 || k % 16 === 0; }, hatAt: off2 }],
    ['a long pitched kick at 128 BPM', { kick: KLONG, kickAt: function (k) { return k % 4 === 0; }, hatAt: off2 }],
    ['a long kick with a 16th kick in its decay', { kick: KLONG, kickAt: function (k) { return k % 4 === 0 || k % 16 === 7; }, hatAt: off2 }],
    ['hats in a long reverb', { kick: K909, kickAt: function (k) { return k % 4 === 0; }, hatAt: function (k) { return k % 4 === 2 ? [0.4, 0.08] : null; }, hatVerb: [1.2, 0.6] }],
    ['a sub-bass swell on the step after each kick', { kick: K909, kickAt: function (k) { return k % 4 === 0; }, subAfter: 1, hatAt: off2 }],
    ['a kick with a bright click, hats off the beat', { kick: { f0: 220, f1: 50, sweep: 0.03, tau: 0.25, a: 0.9, click: 0.9 }, kickAt: function (k) { return k % 4 === 0; }, hatAt: off2 }],
    // 11 December: the app's own song at 174 BPM read 0 of 16 claps (a kick whose click covers the clap's attack; the
    // snare template was taken as part of the kick). What is left of the clap is its noise after the click.
    ['a clap at half level under a kick with a long loud click, 174 BPM', { bpm: 174, kick: KBIG, kickAt: function (k) { return k % 4 === 0; }, clapAt: function (k) { return k % 8 === 4; }, clapAmp: 0.4, hatAt: off2 }],
    ['a clap at half level under a kick with a long loud click, 98 BPM', { bpm: 98, kick: KBIG, kickAt: function (k) { return k % 4 === 0; }, clapAt: function (k) { return k % 8 === 4; }, clapAmp: 0.4, hatAt: off2 }],
    ['the same kick with no clap, 174 BPM', { bpm: 174, kick: KBIG, kickAt: function (k) { return k % 4 === 0; }, hatAt: off2 }],
    ['ghost hats at -20 dB (not required)', { kick: K909, kickAt: function (k) { return k % 4 === 0; }, hatAt: function (k) { return k % 4 === 2 ? [0.4, 0.04] : (k % 2 === 1 ? [0.04, 0.02, true] : null); } }]
  ];
  cases.forEach(function (c) {
    var s = drumCase(c[1]), f = function (v) { return v + ' P ' + s[v].P.toFixed(2) + ' R ' + s[v].R.toFixed(2) + ' (' + s[v].read + '/' + s[v].n + ')'; }, line = ' (' + f('kick') + '; ' + f('hat') + '; ' + f('clap') + '; other pieces ' + s.rest + (s.ghostN ? '; ghost hats read ' + s.ghosts + ' of ' + s.ghostN : '') + ')';
    ok(s.kick.P >= 0.95 && s.kick.R >= 0.95, 'drums, ' + c[0] + ': every kick on its step and no other' + line);
    ok(s.hat.P >= 0.95 && s.hat.R >= 0.95, 'drums, ' + c[0] + ': the hats read, no kick click or tail read as a hat' + line);
    ok(s.clap.P >= 0.9 && s.clap.R >= 0.9 && s.rest <= 2, 'drums, ' + c[0] + ': claps where they are and nothing else invented' + line);
  });
})();

// An 808-style kit (11 December: on the app's 808 kit the snare read as a tom, 4 or 5 of 16 as a snare): the snare is
// a low body with a little mid-band noise, a loud clap falls on some of them, a tom plays twice, closed hats on eighths.
(function () {
  var bpm = 126, sd = 15 / bpm, off = 0.1, bars = 8, x = buf(off + bars * 16 * sd + 1.5), T = { snare: [], tom: [] }, k;
  function add(t, dur, fn) { var i0 = Math.round(t * SR); for (var i = 0; i < dur * SR && i0 + i < x.length; i++) x[i0 + i] += fn(i / SR); }
  function kk(t) { var ph = 0; add(t, 0.5, function (u) { ph += 2 * Math.PI * (50 + 170 * Math.exp(-u / 0.03)) / SR; return 0.9 * Math.sin(ph) * Math.exp(-u / 0.2) * Math.min(1, u / 0.001) + 0.3 * rnd() * Math.exp(-u / 0.003); }); }
  function sn(t) { var w = 2 * Math.PI * 2500 / SR, r = 0.8, y1 = 0, y2 = 0; add(t, 0.5, function (u) { var h = rnd() * Math.exp(-u / 0.05) + 2 * r * Math.cos(w) * y1 - r * r * y2; y2 = y1; y1 = h; return 0.5 * (Math.sin(2 * Math.PI * 180 * u) + 0.6 * Math.sin(2 * Math.PI * 330 * u)) * Math.exp(-u / 0.06) * Math.min(1, u / 0.001) + 0.045 * h; }); }
  function tm(t) { var ph = 0; add(t, 0.5, function (u) { ph += 2 * Math.PI * (140 + 60 * Math.exp(-u / 0.04)) / SR; return 0.6 * Math.sin(ph) * Math.exp(-u / 0.15) * Math.min(1, u / 0.001); }); }
  function hh(t, a) { var p = 0, q = 0; add(t, 0.3, function (u) { var n = rnd(), h = n - p; p = n; var h2 = h - q; q = h; return a * h2 * 0.5 * Math.exp(-u / 0.03) * Math.min(1, u / 0.0005); }); }
  function cl(t, a) { var w = 2 * Math.PI * 1200 / SR, r = 0.93, y1 = 0, y2 = 0; add(t, 0.3, function (u) { var e = 0; [0, 0.01, 0.02].forEach(function (d) { if (u >= d) e += Math.exp(-(u - d) / 0.008); }); if (u > 0.02) e += Math.exp(-(u - 0.02) / 0.08); var y = rnd() * e + 2 * r * Math.cos(w) * y1 - r * r * y2; y2 = y1; y1 = y; return a * y * 0.12; }); }
  for (k = 0; k < bars * 16; k++) {
    var t = off + k * sd, bar = Math.floor(k / 16), st = k % 16;
    if (st === 0 || st === 6 || st === 10) kk(t);
    if (st === 4 || st === 12) { sn(t); T.snare.push(k); }
    if (st === 12 && bar % 2 === 1) cl(t, 0.9);
    if (st === 14 && bar % 2 === 1) { tm(t); T.tom.push(k); }
    if (st % 2 === 0 && st !== 14) hh(t, 0.3);
  }
  var r = A.drumSteps.read({ data: x, sampleRate: SR }, { bpm: bpm, offset: off, swing: 0 }), got = { snare: [], tom: [] };
  r.hits.forEach(function (q) { if (got[q.piece]) got[q.piece].push(q.step - 16 * r.lead); });
  ['snare', 'tom'].forEach(function (v) {
    var tp = got[v].filter(function (q) { return T[v].indexOf(q) >= 0; }).length, P = got[v].length ? tp / got[v].length : 0, R = tp / T[v].length;
    ok(P >= 0.9 && R >= 0.9, 'drums, an 808-style snare (a low body, a little noise) under loud claps, with a tom: the ' + v + ' on its steps and not on the ' + (v === 'snare' ? 'tom\'s' : 'snare\'s') + ' (P ' + P.toFixed(2) + ' R ' + R.toFixed(2) + ', read ' + got[v].length + ' for ' + T[v].length + ')');
  });
})();

// A kick with no click (a sine sweep) on every beat, a noise snare on beats 2 and 4 over it, hats on the off eighths
// (D1's made-up kit, 11 December: the snare was read on 1 kick of 16, because the margin a snare must have over the
// kick's click was taken from the snare's own steps; then, with the late-noise rule, on the kicks that had none).
(function () {
  var bpm = 125, sd = 15 / bpm, off = 0.05, bars = 8, x = buf(off + bars * 16 * sd + 0.5), T = { kick: [], snare: [] }, k, p = 0;
  function add(t, dur, fn) { var i0 = Math.round(t * SR); for (var i = 0; i < dur * SR && i0 + i < x.length; i++) x[i0 + i] += fn(i / SR); }
  for (k = 0; k < bars * 16; k++) {
    var t = off + k * sd, st = k % 16;
    if (st % 4 === 0) { (function () { var ph = 0; add(t, 0.25, function (u) { ph += 2 * Math.PI * (50 + 150 * Math.exp(-u / 0.03)) / SR; return 0.6 * Math.sin(ph) * Math.exp(-u / 0.1); }); })(); T.kick.push(k); }
    if (st === 4 || st === 12) { add(t, 0.15, function (u) { return 0.6 * (rnd() * 0.6 + 0.4 * Math.sin(2 * Math.PI * 190 * u)) * Math.exp(-u / 0.05); }); T.snare.push(k); }
    if (st % 4 === 2) add(t, 0.05, function (u) { var w = rnd(), d = w - p; p = w; return 0.25 * d * 0.5 * Math.exp(-u / 0.012); });
  }
  var r = A.drumSteps.read({ data: x, sampleRate: SR }, { bpm: bpm, offset: off, swing: 0 }, { bars: bars, fromBarOne: true }), got = { kick: [], snare: [] };
  r.hits.forEach(function (q) { if (got[q.piece]) got[q.piece].push(q.step); });
  ['kick', 'snare'].forEach(function (v) {
    var tp = got[v].filter(function (q) { return T[v].indexOf(q) >= 0; }).length, P = got[v].length ? tp / got[v].length : 0, R = tp / T[v].length;
    ok(P >= 0.9 && R >= 0.9, 'drums, a noise snare over a kick with no click on beats 2 and 4: the ' + v + ' on its steps only (P ' + P.toFixed(2) + ' R ' + R.toFixed(2) + ', read ' + got[v].length + ' for ' + T[v].length + ')');
  });
  var t3 = A.drumSteps.bandTracks(r);
  ok(r.lead === 0 && r.bars === bars && t3.kick.length === bars * 16 && t3.snare.length === bars * 16 && t3.hats.length === bars * 16 && t3.kick.filter(Boolean).length === got.kick.length, 'drums: fromBarOne gives cells from bar 1 for the bars asked, and bandTracks three rows of that length (kick, snare, hats)');
  var late = A.drumSteps.read({ data: x, sampleRate: SR }, { bpm: bpm, offset: off + 2 * 16 * sd, swing: 0 }, { fromBarOne: true }), plain = A.drumSteps.read({ data: x, sampleRate: SR }, { bpm: bpm, offset: off + 2 * 16 * sd, swing: 0 });
  ok(plain.lead === 2 && late.lead === 0 && late.bars === plain.bars - 2 && late.pieces.kick.length === late.bars * 16 && Math.abs(late.offset - (off + 2 * 16 * sd)) < 1e-9 && late.hits.every(function (h) { return h.step >= 0 && h.step < late.bars * 16; }) && [0, 4, 8, 12].every(function (st) { return late.pieces.kick[st]; }),
     'drums: with bar 1 two bars into the file, fromBarOne leaves the lead bars out (lead ' + plain.lead + ' without it; ' + late.bars + ' bars from bar 1 with it)');
})();

// A shuffled bar (11 December; one recording's odd sixteenths fall a third of a sixteenth late): kicks on the beats, hats
// on the off eighths and on the sixteenth before each beat, played 0.333 of a sixteenth late, read on a grid with swing 1.
// At 100 BPM the kick was read on the shuffled sixteenth before it (32 of 32) and not on the beat: a faint template under
// the hat there was taken for the kick's attack, the kick for its tail.
(function () {
  [100, 125].forEach(function (bpm) {
    var sd = 15 / bpm, off = 0.1, bars = 8, x = buf(off + bars * 16 * sd + 1), T = { kick: [], hat: [] }, k;
    function add(t, dur, fn) { var i0 = Math.round(t * SR); for (var i = 0; i < dur * SR && i0 + i < x.length; i++) x[i0 + i] += fn(i / SR); }
    for (k = 0; k < bars * 16; k++) {
      var st = k % 16, t = off + k * sd + (k % 2 ? 0.333 * sd : 0);
      if (st % 4 === 0) { (function () { var ph = 0; add(t, 0.5, function (u) { ph += 2 * Math.PI * (50 + 170 * Math.exp(-u / 0.03)) / SR; return 0.9 * Math.sin(ph) * Math.exp(-u / 0.25) * Math.min(1, u / 0.001) + 0.4 * rnd() * Math.exp(-u / 0.003); }); })(); T.kick.push(k); }
      if (st % 4 === 2 || st % 4 === 3) { (function () { var p = 0, q = 0; add(t, 0.3, function (u) { var n = rnd(), h = n - p; p = n; var h2 = h - q; q = h; return 0.3 * h2 * 0.5 * Math.exp(-u / 0.03) * Math.min(1, u / 0.0005); }); })(); T.hat.push(k); }
    }
    var r = A.drumSteps.read({ data: x, sampleRate: SR }, { bpm: bpm, offset: off, swing: 1 }), got = { kick: [], hat: [] };
    r.hits.forEach(function (h) { var q = h.step - 16 * r.lead; if (h.piece === 'kick') got.kick.push(q); else if (/hh|cym/.test(h.piece)) got.hat.push(q); });
    var line = ['kick', 'hat'].map(function (v) { var tp = got[v].filter(function (q) { return T[v].indexOf(q) >= 0; }).length; return v + ' ' + tp + ' right of ' + got[v].length + ' read, ' + T[v].length + ' true'; }).join('; ');
    var good = ['kick', 'hat'].every(function (v) { var tp = got[v].filter(function (q) { return T[v].indexOf(q) >= 0; }).length; return tp >= 0.95 * T[v].length && tp >= 0.95 * got[v].length; });
    ok(good, 'drums, a full shuffle at ' + bpm + ' BPM read with swing 1: kicks on the beats and hats on their sixteenths, no kick on the sixteenth before a beat (' + line + ')');
  });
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

// ---------------------------------------------------------------- chords on a busy stem (a pad under a moving line, reverb, bleed)
// What a separated 'other' stem looks like: a 3- or 4-note pad changing every two bars (held, or struck each beat), a top
// line in eighths on chord tones an octave up, drums and a bass line bleeding in at -20 dB (RMS) and a reverb tail.
function busyStem(o) {
  var bpm = o.bpm || 125, sd = 15 / bpm, off = o.off || 0.15, bars = o.bars || 8, cb = 2, x = buf(off + bars * 16 * sd + 2), k, i;
  var CH = [[57, 60, 64, 67], [53, 57, 60], [48, 55, 60, 64], [55, 59, 62]], truth = [], top = [];
  function note(t0, t1, m, a, atk, rel) { voice(x, t0, t1 + rel, function () { return m; }, a, function (u, left) { return Math.min(1, u / atk) * (left < rel ? Math.exp(-(rel - left) / (rel / 4)) : 1); }); }
  for (var c = 0; c * cb < bars; c++) {
    var notes = CH[c % 4], s0 = c * cb * 16, s1 = Math.min(bars, (c + 1) * cb) * 16;
    if (o.stab) for (var s = s0; s < s1; s += 4) notes.forEach(function (m) { note(off + s * sd, off + (s + 2.4) * sd, m, 0.07, 0.004, 0.08); });
    else notes.forEach(function (m) { note(off + s0 * sd, off + s1 * sd - 0.01, m, 0.07, 0.06, 0.15); });
    truth.push({ s0: s0, s1: s1, notes: notes });
  }
  for (k = 0; k < bars * 16; k += 2) { var cn = CH[Math.floor(k / 16 / cb) % 4], mt = cn[(k / 2 * 3 + (k >> 4)) % cn.length] + 12; note(off + k * sd, off + (k + 1.7) * sd, mt, 0.09, 0.003, 0.05); top.push({ s: k, m: mt }); }
  var y = buf(x.length / SR);
  for (k = 0; k < bars * 16; k++) {
    var t = off + k * sd, i0 = Math.round(t * SR);
    if (k % 4 === 0) kick(y, t, 0.9);
    if (k % 2 === 0) hat(y, t, 0.5, 0.03);
    if (k % 16 === 4 || k % 16 === 12) snare(y, t, 0.5);
    if (k % 2 === 0) voice(y, t, t + 1.6 * sd, (function (mm) { return function () { return mm; }; })(CH[Math.floor(k / 16 / cb) % 4][0] - 24 + (k % 8 === 6 ? 12 : 0)), 1);
  }
  function rr(v) { var q = 0; for (var j = 0; j < v.length; j++) q += v[j] * v[j]; return Math.sqrt(q / v.length); }
  var gb = rr(x) / rr(y) * Math.pow(10, -20 / 20);
  for (i = 0; i < x.length; i++) x[i] += gb * y[i];
  verb(x, 1.6, 0.35);
  return { b: { data: x, sampleRate: SR }, truth: truth, top: top, bpm: bpm, off: off, bars: bars };
}
function chordScore(S, r) {   // read chords against the pad (a top-line note sounding at that step also counts as right)
  var n = 0, notes = 0, right = 0, padRight = 0, padN = 0, wrongPc = 0, found = 0;
  r.chords.forEach(function (c) {
    var s = c.step - 16 * r.lead, P = S.truth.filter(function (q) { return s >= q.s0 && s < q.s1; })[0], T = S.top.filter(function (q) { return s >= q.s && s < q.s + 2; })[0];
    if (!P) return;
    n++; notes += c.notes.length; padN += P.notes.length;
    c.notes.forEach(function (m) {
      var inP = P.notes.indexOf(m) >= 0;
      if (inP) padRight++;
      if (inP || (T && T.m === m)) right++;
      else if (!P.notes.some(function (q) { return (q - m) % 12 === 0; }) && !(T && (T.m - m) % 12 === 0)) wrongPc++;
    });
  });
  S.truth.forEach(function (q) { if (r.chords.some(function (c) { return c.step - 16 * r.lead === q.s0; })) found++; });
  return { chords: n, perBar: n / S.bars, notesPer: notes / Math.max(1, n), precision: right / Math.max(1, notes), padRecall: padRight / Math.max(1, padN), wrongPc: wrongPc, found: found, changes: S.truth.length };
}
(function () {
  [{ name: 'held pad', o: {} }, { name: 'pad struck each beat', o: { stab: true } }].forEach(function (cs) {
    var S = busyStem(cs.o), gg = { bpm: S.bpm, offset: S.off, swing: 0 };
    var d = chordScore(S, A.chords.read(S.b, gg)), h = chordScore(S, A.chords.read(S.b, gg, { held: true }));
    var line = ' (default: ' + d.chords + ' chords, ' + d.notesPer.toFixed(2) + ' notes, precision ' + d.precision.toFixed(2) + '; held: ' + h.chords + ', ' + h.notesPer.toFixed(2) + ', ' + h.precision.toFixed(2) + ', pad recall ' + h.padRecall.toFixed(2) + ', changes ' + h.found + '/' + h.changes + ')';
    ok(d.perBar > 1.5 && d.precision < 0.92, 'chords, busy stem, ' + cs.name + ': the onset reader over-reads it, as on the real stems' + line);
    ok(h.perBar <= 1.13 && h.found === h.changes, 'chords, busy stem, ' + cs.name + ': held mode finds every change and about one chord a bar' + line);
    ok(h.precision >= 0.95 && h.padRecall >= 0.9 && h.wrongPc === 0 && h.notesPer <= 4, 'chords, busy stem, ' + cs.name + ': held mode reads the pad notes' + line);
  });
  var x = buf(0.1 + 8 * 2 + 1); [57, 60, 64].forEach(function (m) { voice(x, 0.1, 0.1 + 16, function () { return m; }, 0.1); });
  var one = A.chords.read({ data: x, sampleRate: SR }, { bpm: 120, offset: 0.1, swing: 0 }, { held: true });
  ok(one.stats.segments === 1 && one.chords.every(function (c) { return c.notes.join() === '57,60,64'; }), 'chords, held: one chord held for 8 bars is one segment, struck again each bar (' + one.stats.segments + ' segments, ' + one.chords.length + ' cells)');
})();

// ---------------------------------------------------------------- sections
// A made song at 125 BPM: intro 8 bars (hats and a pad, no kick), main 16 (kick, clap, hats, bass, pad), break 8 (pad
// and a top line, no kick), main 16, outro 8 (kick and hats). Boundaries at bars 8, 24, 32, 48; bar 1 at 0.3 s.
function madeSong(o) {
  o = o || {};
  var bpm = 125, sd = 15 / bpm, off = 0.3, plan = o.plan || [['intro', 8], ['main', 16], ['break', 8], ['main', 16], ['outro', 8]], bars = 0;
  plan.forEach(function (p) { bars += p[1]; });
  var mk = function () { return buf(off + bars * 16 * sd + 1); }, drums = mk(), bass = mk(), other = mk(), b0 = 0;
  function tone(x, t0, t1, m, a, nh) { var i0 = Math.round(t0 * SR), i1 = Math.min(x.length, Math.round(t1 * SR)), f = 440 * Math.pow(2, (m - 69) / 12);
    for (var i = i0; i < i1; i++) { var u = (i - i0) / SR, s = 0; for (var h = 1; h <= nh; h++) s += Math.sin(2 * Math.PI * h * f * u) / h; x[i] += a * s * Math.min(1, u / 0.01, (t1 - i / SR) / 0.02); } }
  plan.forEach(function (p) {
    var kind = p[0];
    for (var bb = b0; bb < b0 + p[1]; bb++) {
      var tb = off + bb * 16 * sd, ch = [[57, 60, 64], [53, 57, 60]][Math.floor(bb / 2) % 2];
      for (var k = 0; k < 16; k++) {
        var t = tb + k * sd;
        if (kind !== 'intro' && kind !== 'break' && k % 4 === 0) kick(drums, t, 0.8);
        if (kind === 'main' && (k === 4 || k === 12)) snare(drums, t, 0.35);
        if (kind !== 'break' && k % 4 === 2) hat(drums, t, 0.15, 0.03);
        if (kind === 'main' && k % 2 === 0) tone(bass, t, t + 1.5 * sd, ch[0] - 24 + (k % 8 === 6 ? 12 : 0), 0.18, 4);
        if (kind === 'break' && k % 2 === 0) tone(other, t, t + 1.8 * sd, ch[(k / 2) % 3] + 12, 0.05, 3);
      }
      if (kind !== 'outro' && !o.flatPad) ch.forEach(function (m) { tone(other, tb, tb + 16 * sd - 0.01, m, kind === 'break' ? 0.06 : 0.03, 3); });
      if (o.flatPad) ch.forEach(function (m) { tone(other, tb, tb + 16 * sd - 0.01, m, 0.03, 3); });
    }
    b0 += p[1];
  });
  var mix = mk(); for (var i = 0; i < mix.length; i++) mix[i] = drums[i] + bass[i] + other[i];
  function B(x) { return { data: x, sampleRate: SR }; }
  return { mix: B(mix), stems: { drums: B(drums), bass: B(bass), other: B(other) }, grid: { bpm: bpm, offset: off }, bars: bars };
}
function boundScore(found, truth) { var used = {}, hit = 0, fal = 0; found.forEach(function (b) { var t = truth.filter(function (q) { return Math.abs(q - b) <= 1 && !used[q]; })[0]; if (t != null) { used[t] = 1; hit++; } else fal++; }); return { hit: hit, missed: truth.length - hit, fals: fal }; }
(function () {
  ok(A.sections && typeof A.sections.read === 'function', 'sections: Analysis.sections.read exists (app/analysis/sections.js)');
  if (!A.sections) return;
  var S = madeSong(), truth = [8, 24, 32, 48];
  [['mix', S.mix], ['stems', { stems: S.stems }], ['mix and stems', { mix: S.mix, stems: S.stems }]].forEach(function (c) {
    var r = A.sections.read(c[1], S.grid), bs = r.boundaries.map(function (x) { return x.bar; }), sc = boundScore(bs, truth);
    var line = ' (found ' + bs.join(',') + '; labels ' + r.sections.map(function (x) { return x.label + (x.name ? '/' + x.name : ''); }).join(',') + ')';
    ok(sc.hit === 4 && sc.fals === 0, 'sections, ' + c[0] + ': the four boundaries within one bar, none false' + line);
    ok(r.sections.length === 5 && r.sections[1].label.charAt(0) === r.sections[3].label.charAt(0) && r.sections[3].label !== r.sections[1].label && r.sections[2].label.charAt(0) !== r.sections[1].label.charAt(0), 'sections, ' + c[0] + ': the two mains share a letter (A, A2 style), the break does not' + line);
    ok(r.sections[0].name === 'intro' && r.sections[2].name === 'break' && r.sections[4].name === null, 'sections, ' + c[0] + ': intro and break named (no kick), the outro with a kick is not' + line);
    ok(r.boundaries.every(function (x) { return x.confidence >= 0.5; }), 'sections, ' + c[0] + ': each boundary has confidence 0.5 or more' + line);
  });
  var F = madeSong({ plan: [['main', 32]] }), rf = A.sections.read(F.mix, F.grid);
  ok(rf.flat && rf.sections.length === 1 && rf.sections[0].bars === 32 && rf.sections[0].confidence <= 0.3, 'sections: a steady 32-bar loop is one section with low confidence (' + rf.sections.length + ' sections, confidence ' + rf.sections[0].confidence + ')');
  // A stem that holds only leakage (11 December; the suspected cause of 22 sections on one recording's stems): a steady
  // 48-bar loop with a fourth stem 40 dB under the mix that comes in for 2 to 5 bars and goes for 1 to 4. Measured
  // against its own loudest bar (the earlier measure, o.stemRef 'own') it splits the loop; against the mix it does not.
  (function () {
    var S4 = madeSong({ plan: [['main', 48]] }), n4 = S4.mix.data.length, v4 = new Float32Array(n4), sd4 = 15 / 125, g4 = Math.pow(10, -40 / 20), rms = 0, i, bar = 0, on = true, lp = 0;
    for (i = 0; i < n4; i++) rms += S4.mix.data[i] * S4.mix.data[i]; rms = Math.sqrt(rms / n4);
    while (bar < 48) {
      var len = on ? 2 + Math.floor((rnd() + 1) * 2) : 1 + Math.floor((rnd() + 1) * 2);
      if (on) { var i0 = Math.round((0.3 + bar * 16 * sd4) * SR), i1 = Math.min(n4, Math.round((0.3 + (bar + len) * 16 * sd4) * SR)); for (i = i0; i < i1; i++) { lp = 0.9 * lp + 0.1 * rnd(); v4[i] = g4 * rms * 3 * lp * (0.6 + 0.4 * Math.sin(2 * Math.PI * 3 * i / SR)); } }
      bar += len; on = !on;
    }
    var mix4 = new Float32Array(n4); for (i = 0; i < n4; i++) mix4[i] = S4.mix.data[i] + v4[i];
    var in4 = { mix: { data: mix4, sampleRate: SR }, stems: { drums: S4.stems.drums, bass: S4.stems.bass, other: S4.stems.other, vocals: { data: v4, sampleRate: SR } } };
    var rNow = A.sections.read(in4, S4.grid), rOwn = A.sections.read(in4, S4.grid, { stemRef: 'own' });
    ok(rNow.flat && rNow.sections.length === 1, 'sections: a steady loop with a fourth stem of leakage 40 dB under the mix, in and out, stays one section (' + rNow.boundaries.length + ' boundaries; ' + rOwn.boundaries.length + ' when each stem is measured against its own loudest bar)');
    ok(rOwn.boundaries.length >= 3, 'sections: the same input with o.stemRef \'own\' shows the fault the mix reference removes (' + rOwn.boundaries.map(function (x) { return x.bar; }).join(',') + ')');
  })();
  var dr = F.mix.data.slice(), nd = dr.length; for (var i = 0; i < nd; i++) dr[i] *= 0.75 + 0.25 * i / nd;   // a slow 2.5 dB rise over the loop
  var rd = A.sections.read({ data: dr, sampleRate: SR }, F.grid);
  ok(rd.flat && rd.sections.length === 1, 'sections: the same loop rising 2.5 dB over 32 bars stays one section (' + rd.sections.length + ' sections)');
  var V = madeSong({ plan: [['main', 12], ['outro', 4], ['main', 16]] }), rv = A.sections.read(V.mix, V.grid), bv = rv.boundaries.map(function (x) { return x.bar; });
  ok(boundScore(bv, [12, 16]).hit === 2 && boundScore(bv, [12, 16]).fals === 0, 'sections: a 4-bar drop off the 8-bar grid is found at 12 and 16 (found ' + bv.join(',') + ')');
  var P2 = madeSong({ plan: [['intro', 6], ['main', 16], ['break', 8], ['main', 16], ['outro', 8]] }), r2 = A.sections.read(P2.mix, P2.grid), b2 = r2.boundaries.map(function (x) { return x.bar; }), s2 = boundScore(b2, [6, 22, 30, 46]);
  ok(s2.hit === 4 && s2.fals === 0, 'sections: phrases 2 bars off the grid\'s bar 1 are found at 6, 22, 30, 46 (found ' + b2.join(',') + ', phase ' + r2.phase + ')');
  var threw = false; try { A.sections.read(S.mix, { bpm: 0 }); } catch (e) { threw = true; }
  ok(threw, 'sections: a missing grid is an error');

  // A crowded arrangement: inside sections of 16, 16, 8 and 24 bars the hats, a second percussion line and the
  // bass come and go every 2 or 4 bars, and the last bar of each 8 is a fill (kick out, snare roll). The reader
  // must give the section boundaries (16, 32, 40) and not the arrangement changes or the fills.
  function crowdSong(o) {
    var sd0 = 15 / 125, off = 0.3, plan = [['A', 16], ['B', 16], ['C', 8], ['D', 24]], bars = 64, seed = 4242;
    function rn() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1; }
    var x = new Float32Array(Math.round((off + bars * 16 * sd0 + 1) * SR)), b0 = 0, truth = [];
    function add(t, dur, fn) { var i0 = Math.round(t * SR); for (var i = 0; i < dur * SR && i0 + i < x.length; i++) if (i0 + i >= 0) x[i0 + i] += fn(i / SR); }
    function kk(t) { var ph = 0; add(t, 0.3, function (u) { ph += 2 * Math.PI * (50 + 120 * Math.exp(-u / 0.03)) / SR; return 0.8 * Math.sin(ph) * Math.exp(-u / 0.12) * Math.min(1, (0.3 - u) / 0.02); }); }
    function ht(t, a, dec) { var p = 0; add(t, 0.2, function (u) { var n = rn(), h = n - p; p = n; return a * h * Math.exp(-u / dec); }); }
    function sn(t, a) { add(t, 0.2, function (u) { return a * (0.6 * rn() * Math.exp(-u / 0.06) + 0.5 * Math.sin(2 * Math.PI * 190 * u) * Math.exp(-u / 0.05)); }); }
    function tn(t0, t1, m, a, nh) { var i0 = Math.round(t0 * SR), i1 = Math.min(x.length, Math.round(t1 * SR)), f = 440 * Math.pow(2, (m - 69) / 12);
      for (var i = i0; i < i1; i++) { var u = (i - i0) / SR, s = 0; for (var h = 1; h <= nh; h++) s += Math.sin(2 * Math.PI * h * f * u) / h; x[i] += a * s * Math.min(1, u / 0.01, (t1 - i / SR) / 0.02); } }
    plan.forEach(function (p, pi) { if (pi) truth.push(b0); var kind = p[0];
      for (var bb = b0; bb < b0 + p[1]; bb++) { var rel = bb - b0, tb = off + bb * 16 * sd0, ch = [[57, 60, 64], [53, 57, 60]][Math.floor(bb / 2) % 2];
        var hatsOn = o.crowd ? rel % 4 < 2 : true, percOn = o.crowd && rel % 4 >= 2, fill = o.crowd && rel % 8 === 7, bassOn = o.crowd ? (rel % 8 < 6 || kind === 'A') : true;
        for (var k = 0; k < 16; k++) { var t = tb + k * sd0;
          if (kind !== 'C' && k % 4 === 0 && !(fill && k >= 12)) kk(t);
          if (kind !== 'C' && hatsOn && k % 4 === 2) ht(t, 0.15, 0.03);
          if (kind !== 'C' && percOn && k % 4 === 3) ht(t, 0.08, 0.08);
          if ((kind === 'B' || kind === 'D') && (k === 4 || k === 12)) sn(t, 0.35);
          if (fill && k >= 8) sn(t, 0.12 + 0.03 * (k - 8));
          if (kind !== 'C' && bassOn && k % 2 === 0) tn(t, t + 1.5 * sd0, ch[0] - 24 + (k % 8 === 6 ? 12 : 0), 0.18, 4);
          if ((kind === 'C' || kind === 'D') && k % 2 === 0 && (!o.crowd || rel % 4 < 3)) tn(t, t + 1.8 * sd0, ch[(k / 2) % 3] + 12, 0.04, 3); }
        if (kind !== 'A') ch.forEach(function (m) { tn(tb, tb + 16 * sd0 - 0.01, m, kind === 'C' ? 0.05 : 0.025, 3); }); }
      b0 += p[1]; });
    return { mix: { data: x, sampleRate: SR }, grid: { bpm: 125, offset: off }, truth: truth };
  }
  [['plain', {}], ['crowded', { crowd: true }]].forEach(function (c) {
    var C = crowdSong(c[1]), rc = A.sections.read(C.mix, C.grid), bc = rc.boundaries.map(function (x) { return x.bar; }), sc = boundScore(bc, C.truth);
    ok(sc.hit === 3 && sc.fals === 0, 'sections, ' + c[0] + ' arrangement (parts in and out every 2 or 4 bars, a fill each 8): 16, 32, 40 found, none false (found ' + bc.join(',') + ')');
  });
  var C2 = crowdSong({ crowd: true }), rx = A.sections.read(C2.mix, C2.grid), bx = rx.boundaries.map(function (x) { return x.bar; });
  ok(bx.join(',') === '16,32,40', 'sections, crowded arrangement: the boundaries fall on the first bar after each fill, not on the fill (found ' + bx.join(',') + ')');
  var rh = A.sections.read(C2.mix, C2.grid, { hold: 1 }), bh = rh.boundaries.map(function (x) { return x.bar; });
  ok(bh.join(',') !== '16,32,40', 'sections: with a 1-bar hold the crowded arrangement is read differently (boundaries on the fills), so the 4-bar hold is what places them (found ' + bh.join(',') + ')');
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
