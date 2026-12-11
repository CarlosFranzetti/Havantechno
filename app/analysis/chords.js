/* ReCut analysis - chords.js (M1, Import team, Studio Crew)
 * Global `Analysis.chords`: a polyphonic stem (pads, stabs, keys) to chords on a grid, with no model weights.
 *
 *   Analysis.chords.read(buffer, grid, o) -> {bars, lead, offset, cells, chords: [{step, t, notes, len, vel}], stats}
 *     grid: {bpm, offset, swing} (Analysis.grid.read, or known). cells: bars*16 entries, null or
 *     {note: lowest, notes: [midi..], len, vel}: the SongDoc chord cell a poly synth (RC-106, juno) plays.
 *   Method: onsets (Importer.onsets) snapped to the 16th grid are the chord changes; for each, one long FFT (zero padded to
 *   16384 points) over the stretch up to the next change (25 to 350 ms) gives spectral peaks; peaks near a semitone are
 *   note candidates; going up from the lowest, a candidate that sits on a harmonic (2nd to 16th) of a note already taken
 *   is that note's harmonic unless it is clearly louder than such a harmonic would be. A chord's length is where its level
 *   falls under 30 % of the level just after the attack, or the next change.
 *   What it cannot do: notes held across a change are read again at the change; two notes an octave apart where the upper
 *   one is quiet read as one; a sub-oscillator an octave down reads as a note. Measured only on the app's juno renders.
 *   Requires Analysis.grid (grid.js) and Importer (app/engine/importer.js) at call time.
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var A = root.Analysis = root.Analysis || {};

  function rms(x, sr, t0, t1) { var a = Math.max(0, Math.round(t0 * sr)), z = Math.min(x.length, Math.round(t1 * sr)), s = 0; for (var i = a; i < z; i++) s += x[i] * x[i]; return z > a ? Math.sqrt(s / (z - a)) : 0; }

  // spectral peaks of x[t0, t1): [{hz, midi, mag}] between loHz and hiHz, magnitude relative to the strongest
  function peaks(x, sr, t0, t1, o) {
    var G = A.grid, N = 16384, a = Math.max(0, Math.round(t0 * sr)), n = Math.min(N, Math.max(64, Math.round((t1 - t0) * sr))), re = new Float64Array(N), im = new Float64Array(N), i, k;
    for (i = 0; i < n && a + i < x.length; i++) re[i] = x[a + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / n));
    G.fft(re, im);
    var lo = Math.max(2, Math.floor(o.loHz * N / sr)), hi = Math.min(N / 2 - 2, Math.ceil(o.hiHz * N / sr)), mag = new Float64Array(hi + 2), mx = 0, out = [];
    for (k = lo - 1; k <= hi + 1; k++) { mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]); if (k >= lo && k <= hi && mag[k] > mx) mx = mag[k]; }
    if (!(mx > 0)) return out;
    for (k = lo; k <= hi; k++) if (mag[k] > mag[k - 1] && mag[k] >= mag[k + 1] && mag[k] > o.floor * mx) {
      var l0 = Math.log(mag[k - 1] + 1e-12), l1 = Math.log(mag[k] + 1e-12), l2 = Math.log(mag[k + 1] + 1e-12), den = l0 - 2 * l1 + l2, sh = den !== 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (l0 - l2) / den)) : 0;
      var hz = (k + sh) * sr / N;
      out.push({ hz: hz, midi: 69 + 12 * Math.log(hz / 440) / Math.LN2, mag: mag[k] / mx });
    }
    return out;
  }

  // peaks -> notes: candidates near a semitone, harmonics of a lower note taken out
  function pick(pk, o) {
    var byNote = {};
    pk.forEach(function (p) { var m = Math.round(p.midi); if (Math.abs(p.midi - m) > o.cents / 100) return; if (!byNote[m] || byNote[m].mag < p.mag) byNote[m] = { midi: m, mag: p.mag }; });
    var cand = Object.keys(byNote).map(function (k) { return byNote[k]; }).sort(function (a, b) { return a.midi - b.midi; });
    var taken = [];
    cand.forEach(function (c) {
      if (c.mag < o.noteFloor) return;
      for (var i = 0; i < taken.length; i++) {
        for (var h = 2; h <= 16; h++) {
          var d = c.midi - taken[i].midi - 12 * Math.log(h) / Math.LN2;
          if (Math.abs(d) < 0.5 && c.mag < o.harmonicLoud * taken[i].mag / h) return;
        }
      }
      taken.push(c);
    });
    taken.sort(function (a, b) { return b.mag - a.mag; });
    taken = taken.slice(0, o.maxNotes);
    return taken.map(function (c) { return c.midi; }).sort(function (a, b) { return a - b; });
  }

  // held mode: notes held across beats; segments where that set changes (see the header)
  function readHeld(x, sr, g, bars, P, o) {
    var sd = 15 / g.bpm, nB = bars * 4, W = [], lv = [], j, e, Pb = {};
    Object.keys(P).forEach(function (k) { Pb[k] = P[k]; }); Pb.maxNotes = 12;   // per beat keep every candidate; the chord keeps the loudest P.maxNotes
    for (e = 0; e < nB; e++) {
      var tb = g.offset + e * 4 * sd, t0 = tb + 0.015, t1 = Math.min(t0 + 0.37, tb + 4 * sd - 0.01), mags = {};
      if (t0 < 0) { W.push(mags); lv.push(0); continue; }   // before the recording starts (the lead bar)
      var pk = peaks(x, sr, t0, t1, Pb), notes = pick(pk, Pb);
      pk.forEach(function (p) { var r = Math.round(p.midi); if (notes.indexOf(r) >= 0 && !(mags[r] > p.mag)) mags[r] = p.mag; });
      W.push(mags); lv.push(rms(x, sr, tb, tb + 4 * sd));
    }
    function sim(p, q) { var ks = {}, a = 0, z = 0; Object.keys(p).concat(Object.keys(q)).forEach(function (k) { ks[k] = 1; }); Object.keys(ks).forEach(function (k) { a += Math.min(p[k] || 0, q[k] || 0); z += Math.max(p[k] || 0, q[k] || 0); }); return z ? a / z : 1; }
    function mean(b0, b1) { var s = {}; for (var i = b0; i < b1; i++) Object.keys(W[i]).forEach(function (k) { s[k] = (s[k] || 0) + W[i][k] / (b1 - b0); }); return s; }
    var SIM = o.sim > 0 ? o.sim : 0.45, TH = o.held_th > 0 ? o.held_th : 0.7, segs = [{ b0: 0, b1: Math.min(1, nB) }];
    for (j = 1; j < nB; j++) {
      var cur = segs[segs.length - 1], ref = mean(cur.b0, cur.b1);
      if (sim(W[j], ref) < SIM && (j + 1 >= nB || sim(W[j + 1], ref) < SIM)) segs.push({ b0: j, b1: j + 1 }); else cur.b1 = j + 1;
    }
    var chords = [], peak = 0, nSeg = 0;
    lv.forEach(function (v) { if (v > peak) peak = v; });
    segs.forEach(function (sg) {
      var cnt = {}, mg = {}, n = sg.b1 - sg.b0, i, l = 0;
      for (i = sg.b0; i < sg.b1; i++) { l += lv[i] / n; Object.keys(W[i]).forEach(function (k) { cnt[k] = (cnt[k] || 0) + 1; mg[k] = (mg[k] || 0) + W[i][k]; }); }
      var notes = Object.keys(cnt).filter(function (k) { return cnt[k] >= TH * n; }).sort(function (p, q) { return mg[q] - mg[p]; }).slice(0, P.maxNotes)
        .map(Number).sort(function (p, q) { return p - q; });
      if (!notes.length) return;
      nSeg++;
      var vel = Math.round(Math.max(0.1, Math.min(1, peak > 0 ? l / peak : 1)) * 100) / 100;
      for (var s0 = sg.b0 * 4; s0 < sg.b1 * 4; s0 = (Math.floor(s0 / 16) + 1) * 16)
        chords.push({ step: s0, t: Math.round(A.grid.cellTime(g, s0) * 10000) / 10000, notes: notes.slice(), len: Math.min(sg.b1 * 4, (Math.floor(s0 / 16) + 1) * 16) - s0, vel: vel });
    });
    return { chords: chords, segments: nSeg };
  }

  function read(b, g, o) {
    o = o || {};
    var G = A.grid, I = root.Importer;
    if (!G) throw new Error('Analysis.chords: Analysis.grid (grid.js) is not loaded');
    if (!I || typeof I.onsets !== 'function') throw new Error('Analysis.chords: Importer (app/engine/importer.js) is not loaded');
    if (!g || !(g.bpm > 0) || g.offset == null) throw new Error('Analysis.chords: a grid {bpm, offset} is needed');
    var H = !!o.held;
    var P = { loHz: o.loHz || (H ? 90 : 60), hiHz: o.hiHz || (H ? 1500 : 2500), floor: o.floor || 0.01, cents: o.cents || 40, noteFloor: o.noteFloor || (H ? 0.2 : 0.08),
              harmonicLoud: o.harmonicLoud || (H ? 2 : 3), maxNotes: o.maxNotes || (H ? 4 : 6) };
    var barSec = 240 / g.bpm, lead = g.offset > barSec / 16 ? Math.ceil((g.offset - barSec / 16) / barSec) : 0;
    g = { bpm: g.bpm, offset: g.offset - lead * barSec, swing: g.swing || 0 };
    var m = G.input(b), x = m.x, sr = m.sr, sd = 15 / g.bpm;
    var bars = o.bars > 0 ? (o.bars | 0) : Math.max(1, Math.ceil((m.duration - g.offset) / (16 * sd) - 0.3)), n = bars * 16, cells = [], k;
    for (k = 0; k < n; k++) cells.push(null);
    if (H) {
      var hr = readHeld(x, sr, g, bars, P, o);
      hr.chords.forEach(function (c) { cells[c.step] = { note: c.notes[0], notes: c.notes.slice(), len: c.len, vel: c.vel }; });
      var spb = Math.round(hr.segments / Math.max(1, bars - lead) * 100) / 100;
      return { bars: bars, lead: lead, offset: g.offset, cells: cells, chords: hr.chords, stats: { mode: 'held', segments: hr.segments, chords: hr.chords.length,
        segmentsPerBar: spb, chordLike: spb <= 1,
        notesPerChord: hr.chords.length ? Math.round(hr.chords.reduce(function (a, c) { return a + c.notes.length; }, 0) / hr.chords.length * 100) / 100 : 0 } };
    }
    var hits = I.onsets({ data: x, sampleRate: sr }, { floor: o.onsetFloor || 0.1, minPeak: 0.03 }), steps = [], seen = {};
    hits.forEach(function (h) {
      var u = (h.t - g.offset) / sd, s = Math.round(u);
      if (s < 0 || s >= n || Math.abs(G.cellTime(g, s) - h.t) > 0.35 * sd || seen[s]) return;
      seen[s] = 1; steps.push(s);
    });
    steps.sort(function (p, q) { return p - q; });
    var chords = [], peak = 0;
    steps.forEach(function (s, i) {
      var t = G.cellTime(g, s), tNext = i + 1 < steps.length ? G.cellTime(g, steps[i + 1]) : Math.min(m.duration, t + 16 * sd);
      var t0 = t + 0.012, t1 = Math.min(tNext - 0.008, t0 + 0.35);
      if (t1 - t0 < 0.025) return;
      var notes = pick(peaks(x, sr, t0, t1, P), P);
      if (!notes.length) return;
      // length: the level falls under 30 % of the level just after the attack, or the next change
      var ref = rms(x, sr, t + 0.005, t + 0.035), end = tNext, w = 0.01;
      for (var u = t + 0.04; u < tNext; u += w) if (rms(x, sr, u, u + w) < 0.5 * ref) { end = u; break; }
      var len = Math.max(1, Math.min(steps[i + 1] != null ? steps[i + 1] - s : 16, Math.round((end - t) / sd)));
      if (ref > peak) peak = ref;
      chords.push({ step: s, t: Math.round(t * 10000) / 10000, notes: notes, len: len, ref: ref });
    });
    chords.forEach(function (c) {
      c.vel = Math.round(Math.max(0.1, Math.min(1, peak > 0 ? c.ref / peak : 1)) * 100) / 100; delete c.ref;
      cells[c.step] = { note: c.notes[0], notes: c.notes.slice(), len: c.len, vel: c.vel };
    });
    return { bars: bars, lead: lead, offset: g.offset, cells: cells, chords: chords, stats: { onsets: hits.length, changes: steps.length, chords: chords.length } };
  }

  A.chords = { read: read, peaks: peaks, pick: pick };
})();
