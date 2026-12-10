/* Recut analysis - chords.js (M1, Import team, Studio Crew)
 * Global `Analysis.chords`: a polyphonic stem (pads, stabs, keys) to chords on a grid, with no model weights.
 *
 *   Analysis.chords.read(buffer, grid, o) -> {bars, lead, offset, cells, chords: [{step, t, notes, len, vel}], stats}
 *     grid: {bpm, offset, swing} (Analysis.grid.read, or known). cells: bars*16 entries, null or
 *     {note: lowest, notes: [midi..], len, vel}: the SongDoc chord cell a poly synth (HVT-106, juno) plays.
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

  function read(b, g, o) {
    o = o || {};
    var G = A.grid, I = root.Importer;
    if (!G) throw new Error('Analysis.chords: Analysis.grid (grid.js) is not loaded');
    if (!I || typeof I.onsets !== 'function') throw new Error('Analysis.chords: Importer (app/engine/importer.js) is not loaded');
    if (!g || !(g.bpm > 0) || g.offset == null) throw new Error('Analysis.chords: a grid {bpm, offset} is needed');
    var P = { loHz: o.loHz || 60, hiHz: o.hiHz || 2500, floor: o.floor || 0.01, cents: o.cents || 40, noteFloor: o.noteFloor || 0.08,
              harmonicLoud: o.harmonicLoud || 3, maxNotes: o.maxNotes || 6 };
    var barSec = 240 / g.bpm, lead = g.offset > barSec / 16 ? Math.ceil((g.offset - barSec / 16) / barSec) : 0;
    g = { bpm: g.bpm, offset: g.offset - lead * barSec, swing: g.swing || 0 };
    var m = G.input(b), x = m.x, sr = m.sr, sd = 15 / g.bpm;
    var bars = o.bars > 0 ? (o.bars | 0) : Math.max(1, Math.ceil((m.duration - g.offset) / (16 * sd) - 0.3)), n = bars * 16, cells = [], k;
    for (k = 0; k < n; k++) cells.push(null);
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
