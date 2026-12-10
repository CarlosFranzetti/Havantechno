#!/usr/bin/env node
/* tools/transcribe-score.js (M1, Studio Crew): scores grid, drum-step and note extraction against the truth renders of
 * tools/transcribe-render.js. Measures the app's own instruments only, not real records.
 *
 *   node tools/transcribe-score.js [--dir tools/out/transcribe-truth] [--method baseline|new|both] [--only prefix,...]
 *                                  [--part grid,drums,notes,chords] [--json out.json] [--verbose] [--true-grid]
 *   DRUM_OPTS='{"adapt":10}' passes options to Analysis.drumSteps.read (for trying its settings; off by default).
 *
 * baseline: Importer.tempo / steps / notes (app/engine/importer.js, Dubplate Crew), unchanged.
 * new:      Analysis.grid / drumSteps / pitch / chords (this team's files).
 *
 * Grid: tempo error in BPM; downbeat error in ms, folded to a bar (a whole-bar shift is not an error: bar 1 is any
 * downbeat); 'right' when the tempo is within 0.1 BPM and the downbeat within 25 ms; 'unknown' when the method says so.
 * Each stem is read as rendered and with its first 1.37 beats cut off, so that the file does not start on a downbeat.
 * Drums: per piece (kick, snare/clap, closed hat, open hat, tom, cymbal, other), an onset matches a truth hit of the same
 * piece within half a sixteenth; precision, recall, F and a confusion table (rows truth, columns read).
 * Notes: note F-measure, onset within a 32nd note, pitch equal to the semitone (within 50 cents), plus slides and accents
 * on the matched notes (modeld takes no accent, so its accents are not scored). Chords: note P/R/F over matched chord
 * onsets, chord-onset F and exact chords. A reader that returns its own offset (lead bars) is scored from that offset.
 * The grid used is the method's own grid read from the mix (end to end) unless --true-grid.
 */
'use strict';
var fs = require('fs'), path = require('path');
var IO = require('./transcribe-io.js');

var PIECE = { bd: 'kick', kick: 'kick', sd: 'snare', cp: 'snare', clap: 'snare', ch: 'chh', hat_closed: 'chh', oh: 'ohh', hat_open: 'ohh',
              lt: 'tom', mt: 'tom', ht: 'tom', perc: 'tom', cr: 'cym', cb: 'other', shaker: 'other' };
var PIECES = ['kick', 'snare', 'chh', 'ohh', 'tom', 'cym', 'other'];

function args() {
  var o = { dir: path.join(IO.REPO, 'tools', 'out', 'transcribe-truth'), method: 'both', only: null, parts: ['grid', 'drums', 'notes', 'chords'], json: null, verbose: false, trueGrid: false }, a = process.argv.slice(2);
  for (var i = 0; i < a.length; i++) {
    if (a[i] === '--dir') o.dir = path.resolve(a[++i]);
    else if (a[i] === '--method') o.method = a[++i];
    else if (a[i] === '--only') o.only = a[++i].split(',');
    else if (a[i] === '--part') o.parts = a[++i].split(',');
    else if (a[i] === '--json') o.json = path.resolve(a[++i]);
    else if (a[i] === '--verbose') o.verbose = true;
    else if (a[i] === '--true-grid') o.trueGrid = true;
    else { console.error('usage: see the header of tools/transcribe-score.js'); process.exit(2); }
  }
  return o;
}
function cut(w, sec) { var a = Math.round(sec * w.sr); return { L: w.L.subarray(a), R: w.R ? w.R.subarray(a) : null, sr: w.sr }; }
function r1(x) { return Math.round(x * 10) / 10; }
function r2(x) { return Math.round(x * 100) / 100; }
function r3(x) { return Math.round(x * 1000) / 1000; }
function fold(err, P) { return ((err % P) + 1.5 * P) % P - 0.5 * P; }

// ---------------------------------------------------------------- methods
function methods(G) {
  var I = G.Importer, A = G.Analysis;
  return {
    baseline: {
      grid: function (w) { var t = I.tempo(w); return { bpm: t.bpm, offset: t.offset, swing: 0, downbeatKnown: true, beatKnown: true, info: { confidence: t.confidence, downbeatConfidence: t.downbeatConfidence } }; },
      drums: function (w, g) { var s = I.steps(w, { bpm: g.bpm, offset: g.offset }); return { pieces: { any: s.cells } }; },
      notes: function (w, g) { return I.notes(w, { bpm: g.bpm, offset: g.offset }); }
    },
    'new': A && A.grid ? {
      grid: function (w) { return A.grid.read(w); },
      drums: A.drumSteps ? function (w, g) { var r = A.drumSteps.read(w, g, process.env.DRUM_OPTS ? JSON.parse(process.env.DRUM_OPTS) : undefined); return { pieces: r.pieces, offset: r.offset }; } : null,
      notes: A.pitch ? function (w, g) { return A.pitch.notes(w, g); } : null,
      chords: A.chords ? function (w, g) { return A.chords.read(w, g); } : null
    } : null
  };
}
// cells on a grid -> times in seconds of the file
function cellTime(g, k) { var sd = 15 / g.bpm; return g.offset + k * sd + ((k % 2) ? (g.swing || 0) * sd * 0.33 : 0); }

// ---------------------------------------------------------------- scoring
function matchTimes(truth, got, tol) {          // greedy nearest match; truth/got: [{t, ...}] -> pairs [[ti, gi]]
  var pairs = [], used = {}, i, j;
  var cand = [];
  for (i = 0; i < truth.length; i++) for (j = 0; j < got.length; j++) { var d = Math.abs(truth[i].t - got[j].t); if (d <= tol) cand.push([d, i, j]); }
  cand.sort(function (a, b) { return a[0] - b[0]; });
  var ut = {};
  cand.forEach(function (c) { if (!ut[c[1]] && !used[c[2]]) { ut[c[1]] = 1; used[c[2]] = 1; pairs.push([c[1], c[2]]); } });
  return pairs;
}
function prf(tp, nT, nG) { var p = nG ? tp / nG : (nT ? 0 : 1), r = nT ? tp / nT : 1; return { tp: tp, truth: nT, read: nG, precision: r2(p), recall: r2(r), f: r2(p + r ? 2 * p * r / (p + r) : 0) }; }

function scoreGrid(name, stemName, w, truth, M) {
  var out = [], bar1 = truth.bar1Sample / truth.sampleRate, P = 60 / truth.bpm, bar = 4 * P;
  [0, 1.37 * P].forEach(function (trim) {
    var a = cut(w, trim), g, err = null, t0 = Date.now();
    try { g = M.grid(a); } catch (e) { g = { error: e.message }; }
    var row = { stem: stemName, trimBeats: r2(trim / P), ms: Date.now() - t0 };
    if (g.error) { row.error = g.error; out.push(row); return; }
    row.bpm = g.bpm == null ? null : r3(g.bpm); row.bpmErr = g.bpm == null ? null : r3(g.bpm - truth.bpm);
    var trueOff = bar1 - trim;
    if (g.offset != null && g.bpm != null) {
      row.beatErrMs = r1(fold(g.offset - trueOff, P) * 1000);
      row.downbeatErrMs = r1(fold(g.offset - trueOff, bar) * 1000);
      if (Math.abs(row.downbeatErrMs - row.beatErrMs) > 1) row.downbeatOffBeats = Math.round((row.downbeatErrMs - row.beatErrMs) / 1000 / P);
    }
    row.swing = g.swing == null ? null : r2(g.swing); row.swingTruth = truth.swing;
    row.downbeatKnown = g.downbeatKnown !== false;
    var tempoOk = row.bpmErr != null && Math.abs(row.bpmErr) <= 0.1;
    var dbOk = row.downbeatErrMs != null && Math.abs(row.downbeatErrMs) <= 25;
    var beatOk = row.beatErrMs != null && Math.abs(row.beatErrMs) <= 25;
    row.tempoKnown = g.tempoKnown !== false; row.beatKnown = g.beatKnown !== false;
    // a claim that is wrong is 'wrong'; a part the method declined is 'unknown'
    if (!row.tempoKnown) row.verdict = 'tempo unknown';
    else if (!tempoOk) row.verdict = 'tempo wrong';
    else if (!row.beatKnown) row.verdict = beatOk ? 'tempo right, beat unknown (guess right)' : 'tempo right, beat unknown (guess wrong)';
    else if (!beatOk) row.verdict = 'tempo right, beat wrong';
    else if (!row.downbeatKnown) row.verdict = 'tempo and beat right, downbeat unknown';
    else row.verdict = dbOk ? 'right' : 'tempo and beat right, downbeat wrong';
    if (g.info) row.info = g.info;
    out.push(row);
  });
  return out;
}
function truthDrumHits(truth) {
  var bar1 = truth.bar1Sample / truth.sampleRate, hits = [];
  Object.keys(truth.events).forEach(function (n) {
    var pc = PIECE[n]; if (!pc) return;
    truth.events[n].forEach(function (e) { hits.push({ t: bar1 + e.t, piece: pc, vel: e.vel, track: n, step: e.step }); });
  });
  return hits.sort(function (a, b) { return a.t - b.t; });
}
function scoreDrums(rd, g, truth) {
  g = gridOf(rd, g); var res = rd.pieces;
  var sd = 15 / truth.bpm, T = truthDrumHits(truth), out = {};
  // any piece: steps (union)
  var tSteps = {}, gSteps = [];
  T.forEach(function (h) { tSteps[Math.round(h.t * 1000)] = h; });
  var tU = []; var seen = {};
  T.forEach(function (h) { var k = h.step; if (!seen[k]) { seen[k] = 1; tU.push({ t: h.t }); } });
  var gU = [], gs = {};
  Object.keys(res).forEach(function (pc) { (res[pc] || []).forEach(function (c, k) { if (c && !gs[k]) { gs[k] = 1; gU.push({ t: cellTime(g, k) }); } }); });
  out.any = prf(matchTimes(tU, gU, sd / 2).length, tU.length, gU.length);
  if (res.any) return out;
  // per piece, and confusion: for each truth hit, which read pieces sit on its step
  var conf = {};
  PIECES.forEach(function (p) {
    var tp = T.filter(function (h) { return h.piece === p; }), gp = [];
    (res[p] || []).forEach(function (c, k) { if (c) gp.push({ t: cellTime(g, k), vel: c.vel }); });
    if (!tp.length && !gp.length) return;
    out[p] = prf(matchTimes(tp, gp, sd / 2).length, tp.length, gp.length);
  });
  T.forEach(function (h) {
    var row = conf[h.piece] = conf[h.piece] || {}, any = false;
    PIECES.forEach(function (p) { (res[p] || []).forEach(function (c, k) { if (c && Math.abs(cellTime(g, k) - h.t) <= sd / 2) { row[p] = (row[p] || 0) + 1; any = true; } }); });
    if (!any) row.none = (row.none || 0) + 1;
  });
  out.confusion = conf;
  return out;
}
// a reader that starts whole bars before the grid's bar 1 (a lead-in) returns the offset its cells start at
function gridOf(res, g) { return res && typeof res.offset === 'number' ? { bpm: g.bpm, offset: res.offset, swing: g.swing } : g; }
function cellsToNotes(cells, g) {
  var sd = 15 / g.bpm, out = [];
  cells.forEach(function (c, k) { if (c && typeof c.note === 'number') out.push({ t: cellTime(g, k), midi: c.note, len: c.len || 1, slide: !!c.slide, acc: !!c.acc, notes: c.notes }); });
  return out;
}
function scoreNotes(res, g, truth, track) {
  var bar1 = truth.bar1Sample / truth.sampleRate, sd = 15 / truth.bpm;
  // modeld takes no accent (classics.js BUILD.modeld reads only pitch, gate, legato and velocity, and the truth renders send
  // accented notes at the same velocity), so its accents are not in the audio and are not scored
  var silentAcc = truth.tracks && truth.tracks[track] && truth.tracks[track].inst === 'modeld';
  var T = (truth.events[track] || []).map(function (e) { return { t: bar1 + e.t, midi: e.midi, slide: !!e.slide, acc: !!e.accent && !silentAcc, dur: e.dur }; });
  var G = cellsToNotes(res.cells, gridOf(res, g));
  var pairs = matchTimes(T, G, sd / 2), tp = 0, slide = { tt: 0, tf: 0, ft: 0, ff: 0 }, acc = { tt: 0, tf: 0, ft: 0, ff: 0 }, octave = 0, wrong = 0;
  pairs.forEach(function (p) {
    var t = T[p[0]], q = G[p[1]];
    if (q.midi === t.midi) {
      tp++;
      slide[(t.slide ? 't' : 'f') + (q.slide ? 't' : 'f')]++;
      acc[(t.acc ? 't' : 'f') + (q.acc ? 't' : 'f')]++;
    } else if (Math.abs(q.midi - t.midi) % 12 === 0) octave++; else wrong++;
  });
  var r = prf(tp, T.length, G.length);
  r.onsetOnly = prf(pairs.length, T.length, G.length).f;
  r.octaveErrors = octave; r.pitchErrors = wrong;
  r.slides = slide; r.accents = acc;
  return r;
}
function scoreChords(res, g, truth, track) {
  // frame-level pitch-class/note accuracy per sixteenth step: for each step where the truth sounds a chord, compare the
  // set of MIDI notes read at that step (a chord's notes repeat over its len) with the truth set
  var bar1 = truth.bar1Sample / truth.sampleRate, sd = 15 / truth.bpm, T = truth.events[track] || [];
  var tp = 0, fp = 0, fn = 0, onsets = prf(0, 0, 0), chordExact = 0, chordN = 0;
  var tOn = T.map(function (e) { return { t: bar1 + e.t, notes: (e.notes || [e.midi]).slice().sort(function (a, b) { return a - b; }) }; });
  var G = cellsToNotes(res.cells, gridOf(res, g)).map(function (n) { return { t: n.t, notes: (n.notes || [n.midi]).slice().sort(function (a, b) { return a - b; }), len: n.len }; });
  var pairs = matchTimes(tOn, G, sd / 2);
  pairs.forEach(function (p) {
    var a = tOn[p[0]].notes, b = G[p[1]].notes;
    a.forEach(function (m) { if (b.indexOf(m) >= 0) tp++; else fn++; });
    b.forEach(function (m) { if (a.indexOf(m) < 0) fp++; });
    chordN++; if (a.join() === b.join()) chordExact++;
  });
  var unmatchedT = tOn.length - pairs.length, unmatchedG = G.length - pairs.length;
  tOn.forEach(function (x, i) { if (!pairs.some(function (p) { return p[0] === i; })) fn += x.notes.length; });
  G.forEach(function (x, i) { if (!pairs.some(function (p) { return p[1] === i; })) fp += x.notes.length; });
  var r = prf(tp, tp + fn, tp + fp);
  r.chordOnsets = prf(pairs.length, tOn.length, G.length);
  r.chordsExact = chordExact + '/' + tOn.length;
  return r;
}

// ---------------------------------------------------------------- main
function main() {
  var o = args(), G = IO.load(), MS = methods(G), names = o.method === 'both' ? ['baseline', 'new'] : [o.method], report = {};
  var files = fs.readdirSync(o.dir).filter(function (f) { return /\.json$/.test(f); }).sort();
  files.forEach(function (f) {
    var truth = JSON.parse(fs.readFileSync(path.join(o.dir, f), 'utf8')), cn = truth.name;
    if (o.only && !o.only.some(function (p) { return cn.indexOf(p) === 0; })) return;
    var wav = {}; function stem(k) { var p = path.join(o.dir, cn + '-' + k + '.wav'); if (!(k in wav)) wav[k] = fs.existsSync(p) ? IO.readWav(p) : null; return wav[k]; }
    var trueGrid = { bpm: truth.bpm, offset: truth.bar1Sample / truth.sampleRate, swing: truth.swing };
    report[cn] = {};
    names.forEach(function (mn) {
      var M = MS[mn]; if (!M) return;
      var R = report[cn][mn] = {}, gMix = null;
      if (stem('mix')) { try { gMix = M.grid(stem('mix')); } catch (e) { gMix = null; } }
      var gUse = o.trueGrid || !gMix || gMix.bpm == null || gMix.offset == null ? trueGrid : gMix;
      R.gridUsed = o.trueGrid ? 'true' : (gUse === trueGrid ? 'true (no grid read)' : 'read from mix');
      if (o.parts.indexOf('grid') >= 0) {
        R.grid = [];
        ['mix', 'drums', 'nodrums'].forEach(function (k) { if (stem(k)) R.grid = R.grid.concat(scoreGrid(cn, k, stem(k), truth, M)); });
      }
      if (o.parts.indexOf('drums') >= 0 && stem('drums') && M.drums) R.drums = scoreDrums(M.drums(stem('drums'), gUse), gUse, truth);
      if (o.parts.indexOf('notes') >= 0 && stem('bass') && M.notes) {
        var bt = truth.stems.bass[0];
        R.notes = scoreNotes(M.notes(stem('bass'), gUse), gUse, truth, bt);
      }
      if (o.parts.indexOf('chords') >= 0 && stem('chords')) {
        var ct = truth.stems.chords[0];
        if (M.chords) R.chords = scoreChords(M.chords(stem('chords'), gUse), gUse, truth, ct);
        else if (M.notes) R.chordsAsMono = scoreChords(M.notes(stem('chords'), gUse), gUse, truth, ct);
      }
    });
  });
  print(report, o);
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(report, null, 1) + '\n');
}

function print(rep, o) {
  Object.keys(rep).forEach(function (cn) {
    Object.keys(rep[cn]).forEach(function (mn) {
      var R = rep[cn][mn];
      console.log('\n== ' + cn + ' [' + mn + '] grid for steps/notes: ' + R.gridUsed);
      (R.grid || []).forEach(function (g) {
        console.log('  grid ' + g.stem + (g.trimBeats ? ' (cut ' + g.trimBeats + ' beats)' : '') + ': ' + (g.error ? 'ERROR ' + g.error : g.bpm + ' BPM (err ' + g.bpmErr + '), beat ' + g.beatErrMs + ' ms, downbeat ' + g.downbeatErrMs + ' ms' + (g.downbeatOffBeats ? ' (' + g.downbeatOffBeats + ' beats off)' : '') + ', swing ' + g.swing + '/' + g.swingTruth + ' -> ' + g.verdict) + (o.verbose && g.info ? '  ' + JSON.stringify(g.info) : ''));
      });
      if (R.drums) {
        Object.keys(R.drums).forEach(function (p) { if (p !== 'confusion') { var s = R.drums[p]; console.log('  drums ' + p + ': P ' + s.precision + ' R ' + s.recall + ' F ' + s.f + ' (' + s.tp + '/' + s.truth + ', read ' + s.read + ')'); } });
        if (R.drums.confusion) { console.log('  confusion (rows truth, columns read; a hit can count under several columns):'); Object.keys(R.drums.confusion).forEach(function (p) { console.log('    ' + p + ': ' + JSON.stringify(R.drums.confusion[p])); }); }
      }
      if (R.notes) { var n = R.notes; console.log('  notes: P ' + n.precision + ' R ' + n.recall + ' F ' + n.f + ' (' + n.tp + '/' + n.truth + ', read ' + n.read + '), onset-only F ' + n.onsetOnly + ', octave ' + n.octaveErrors + ', other pitch ' + n.pitchErrors + '; slides tt/tf/ft ' + n.slides.tt + '/' + n.slides.tf + '/' + n.slides.ft + '; accents tt/tf/ft ' + n.accents.tt + '/' + n.accents.tf + '/' + n.accents.ft); }
      ['chords', 'chordsAsMono'].forEach(function (k) { if (R[k]) { var c = R[k]; console.log('  ' + k + ': note P ' + c.precision + ' R ' + c.recall + ' F ' + c.f + '; chord onsets F ' + c.chordOnsets.f + '; exact chords ' + c.chordsExact); } });
    });
  });
}

if (require.main === module) main();
module.exports = { scoreGrid: scoreGrid, scoreDrums: scoreDrums, scoreNotes: scoreNotes, scoreChords: scoreChords, PIECE: PIECE, PIECES: PIECES };
