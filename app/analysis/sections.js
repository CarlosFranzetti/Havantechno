/* ReCut analysis - sections.js (M1, Import team, Studio Crew)
 * Global `Analysis.sections`: section boundaries of a whole song at bar resolution, on a known grid, with no model weights.
 *
 *   Analysis.sections.read(input, grid, o) -> {bars, sections: [{start, bars, label, name, confidence}], boundaries:
 *       [{bar, confidence, novelty, snapped}], flat, why[], perBar}
 *     input: an AudioBuffer-like mix ({L, R, sr}, {data, sampleRate} or an AudioBuffer), or {mix, stems: {drums, bass,
 *       other, vocals, ...}} (any of them; stems given alone are summed for the mix features).
 *     grid: {bpm, offset} where offset is the time of bar 1 (Analysis.grid.read, or known). Bar n starts at
 *       offset + n * 240 / bpm; bars before offset are not read.
 *     o.bars: bars to read (default: to the end). o.minBars (4): the shortest section. o.window (4): bars each side in the
 *       novelty measure. o.threshold (1.0): the novelty a boundary needs. o.snap (true): move a boundary to a multiple of
 *       8, else 4, bars when that bar is within one bar and its change is at least 70 % of the best bar's.
 *   Per bar: level in four bands (dB), spectral flux (onset density), the share of beats with a kick-like low rise, a
 *   12-bin chroma, and with stems each stem's level (dB) and how far it is on, both against the mix's loudest bar (on
 *   from 24 dB under it, off at 36 dB under it), so a stem that holds only leakage does not count as a part.
 *   Novelty at bar b: distance between the mean of bars [b-w, b) and of [b, b+w), on fixed scales (6 dB a unit, kick
 *   share 0.5, flux a factor 2, chroma 0.35, a stem switching on or off 1, each stem's terms divided by the square root of
   *   the number of stems), not normalised to the song, so a flat song
 *   stays flat. A 2-bar window (nov2) also counts, but only where the music then holds: the largest distance of any of
 *   the next o.hold (4) bars from their mean must be at most o.holdTol (0.5) times nov2. So a part that comes in for 2
 *   bars and goes again, inside a section, is not a boundary; a change that holds 4 bars is.
 *   A peak at or above the threshold is a boundary; its bar is the sharpest single-bar change within two bars, but a
 *   bar within two bars with at least 40 % of that change is taken instead when the o.hold bars after it are steadier
 *   (spread under 60 %), so a boundary lands on the first bar after a fill rather than on the fill; then snapped.
 *   Measured on a synthetic crowded arrangement (parts in and out every 2 or 4 bars, a fill each 8; before: 8 and 15
 *   and 39 for 16, 32, 40; after: 16, 32, 40) and on the demo render (7 of 8 within one bar, 0 false, before and
 *   after). On two real recordings with no truth it gave fewer boundaries (12 against 23 on one mix) but still 22 on
 *   that recording's stems: changes that hold 4 to 6 bars are still read as boundaries. Confidence of a boundary: (novelty - need / 2) / (1.5 * need), clipped to 0..1, where need is the
   *   threshold (times o.offGrid off the 4-bar grid).
 *   With no boundary the whole song is one section with confidence 0.2 and flat true.
 *   Labels by similarity of section means (same scales; under 0.7 is the same letter): A, B, A2, C... Names only on plain
 *   evidence: no kick in a section (kick share under 0.2) where the song has kicks: 'intro' if first, 'outro' if last,
 *   else 'break'; otherwise name is null.
 *   What it cannot do: tell a variation that changes only notes or a filter by a little (under the threshold) from the
 *   same section; place a boundary inside a bar; it assumes the grid's bar 1 is right (a grid one beat off puts every
 *   boundary at the nearest bar). Measured on the app's demo song render (tools/transcribe-check.js, synthetic rows only
 *   in the check). Requires Analysis.grid (grid.js) at call time.
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var A = root.Analysis = root.Analysis || {};

  function db(p) { return 10 * Math.log(1e-10 + p) / Math.LN10; }

  // per-bar features of one signal
  var KDB = 6;
  function barFeatures(F, g, bars) {
    var barSec = 240 / g.bpm, beat = 60 / g.bpm, out = [], G = A.grid;
    for (var b = 0; b < bars; b++) {
      var t0 = g.offset + b * barSec, i0 = Math.max(0, Math.round(t0 / F.dt)), i1 = Math.min(F.n, Math.round((t0 + barSec) / F.dt)), n = Math.max(1, i1 - i0);
      var lo = 0, mi = 0, hi = 0, ai = 0, fl = 0, ch = new Float64Array(12), i, k;
      for (i = i0; i < i1; i++) { lo += F.low[i]; mi += F.mid[i]; hi += F.high[i]; ai += F.air[i]; fl += F.flux[i]; for (k = 0; k < 12; k++) ch[k] += F.chroma[i][k]; }
      var cs = 0; for (k = 0; k < 12; k++) cs += ch[k]; for (k = 0; k < 12; k++) ch[k] = cs > 0 ? ch[k] / cs : 0;
      var kicks = 0;
      for (var q = 0; q < 4; q++) {
        var t = t0 + q * beat, after = G.meanAt(F.low, F, t, 0, Math.min(0.06, 0.25 * beat)), before = G.meanAt(F.low, F, t, -Math.min(0.06, 0.2 * beat), -0.015);
        if (db(after) - db(before) > KDB) kicks++;
      }
      out.push({ low: db(lo / n), mid: db(mi / n), high: db(hi / n), air: db(ai / n), flux: Math.log(1e-6 + fl / n), kick: kicks / 4, chroma: ch, total: db((lo + mi + hi + ai) / n) });
    }
    return out;
  }

  function readInput(input) {
    var G = A.grid, stems = null, mix = input;
    if (input && input.stems && !(input.L || input.data || input.getChannelData)) { stems = input.stems; mix = input.mix || null; }
    var S = {};
    if (stems) Object.keys(stems).forEach(function (k) { if (stems[k]) S[k] = G.input(stems[k]); });
    var m = mix ? G.input(mix) : null;
    if (!m) {   // sum the stems
      var keys = Object.keys(S); if (!keys.length) throw new Error('Analysis.sections: no audio');
      var len = 0; keys.forEach(function (k) { len = Math.max(len, S[k].x.length); });
      var x = new Float32Array(len); keys.forEach(function (k) { var y = S[k].x; for (var i = 0; i < y.length; i++) x[i] += y[i]; });
      m = { x: x, sr: S[keys[0]].sr, duration: len / S[keys[0]].sr };
    }
    return { mix: m, stems: S };
  }

  function read(input, g, o) {
    o = o || {};
    var G = A.grid;
    if (!G || typeof G.frames !== 'function') throw new Error('Analysis.sections: Analysis.grid (grid.js) is not loaded');
    if (!g || !(g.bpm > 0) || g.offset == null) throw new Error('Analysis.sections: a grid {bpm, offset} is needed');
    var I = readInput(input), barSec = 240 / g.bpm, HOP = o.hop > 0 ? o.hop : 512;
    var bars = o.bars > 0 ? (o.bars | 0) : Math.max(1, Math.floor((I.mix.duration - g.offset) / barSec + 0.25));
    var W = o.window > 0 ? o.window | 0 : 4, TH = o.threshold > 0 ? o.threshold : 1.0, MINB = o.minBars > 0 ? o.minBars | 0 : 4, OFF = o.offGrid > 0 ? o.offGrid : 1.5, HOLD = o.hold > 0 ? o.hold | 0 : 4, HOLDTOL = o.holdTol > 0 ? o.holdTol : 0.5, why = [];
    var FM = G.frames(I.mix, { hop: HOP }), P = barFeatures(FM, g, bars);
    var stemNames = Object.keys(I.stems), SP = {};
    var loudestMix = -Infinity; P.forEach(function (f) { if (f.total > loudestMix) loudestMix = f.total; });
    // A stem is measured against the MIX, not against its own loudest bar (11 December 2026): a stem that holds only
    // leakage (the vocals stem of an instrumental, 40 dB under the mix, coming and going) used to count as a part
    // switching on and off and split a steady loop into sections. A stem is on from 24 dB under the mix's loudest bar,
    // off at 36 dB under it, in between in proportion; its level counts down to 30 dB under the mix's loudest bar.
    // o.stemRef 'own' gives the earlier measure (each stem against its own loudest bar).
    stemNames.forEach(function (k) {
      var lv = barFeatures(G.frames(I.stems[k], { hop: HOP }), g, bars).map(function (f) { return f.total; }), mx = -Infinity;
      lv.forEach(function (v) { if (v > mx) mx = v; });
      if (o.stemRef === 'own') { SP[k] = lv.map(function (v) { return { level: v, on: v > mx - 30 ? 1 : 0 }; }); SP[k].max = mx; }
      else { SP[k] = lv.map(function (v) { return { level: v, on: Math.max(0, Math.min(1, (v - (loudestMix - 36)) / 12)) }; }); SP[k].max = loudestMix; }
    });
    var stemW = stemNames.length ? 1 / Math.sqrt(stemNames.length) : 0;   // all the stems together weigh about as much as one band of the mix
    var songKick = 0; P.forEach(function (f) { songKick = Math.max(songKick, f.kick); });
    var loudest = -Infinity; P.forEach(function (f) { if (f.total > loudest) loudest = f.total; });
    // a bar's vector on fixed scales
    function vec(b) {
      var f = P[b], v = [Math.max(f.low, loudest - 60) / 6, Math.max(f.mid, loudest - 60) / 6, Math.max(f.high, loudest - 60) / 6, Math.max(f.air, loudest - 60) / 6, f.flux / Math.LN2, f.kick / 0.5];
      for (var k = 0; k < 12; k++) v.push(f.chroma[k] / 0.35);
      stemNames.forEach(function (s) { v.push(SP[s][b].on * stemW); v.push(Math.max(SP[s][b].level, SP[s].max - 30) / 6 * stemW); });
      return v;
    }
    var V = []; for (var b = 0; b < bars; b++) V.push(vec(b));
    function meanV(b0, b1) { var d = V[0].length, s = new Float64Array(d), n = 0; for (var i = Math.max(0, b0); i < Math.min(bars, b1); i++) { n++; for (var k = 0; k < d; k++) s[k] += V[i][k]; } if (n) for (k = 0; k < d; k++) s[k] /= n; return s; }
    function dist(p, q) { var s = 0; for (var k = 0; k < p.length; k++) s += (p[k] - q[k]) * (p[k] - q[k]); return Math.sqrt(s); }
    var nov = new Float64Array(bars + 1), sharp = new Float64Array(bars + 1), nov4 = new Float64Array(bars + 1), nov2 = new Float64Array(bars + 1), steadyAfter = new Float64Array(bars + 1);
    function spread(b0, b1) { var m = meanV(b0, b1), s = 0, n = 0; for (var i = Math.max(0, b0); i < Math.min(bars, b1); i++) { s = Math.max(s, dist(V[i], m)); n++; } return n ? s : 0; }
    for (b = 1; b < bars; b++) {
      var w = Math.min(W, b, bars - b), w2 = Math.min(2, w);
      nov4[b] = nov[b] = w >= 1 ? dist(meanV(b - w, b), meanV(b, b + w)) * (w < W ? Math.sqrt(w / W) : 1) : 0;   // short windows at the ends count less
      // two bars each side (a short section, or a ramp into a change) count only when the bars after the change hold
      // steady for o.hold (4) bars: parts that come and go every two bars inside a section do not make a boundary
      if (w2 >= 2) {
        nov2[b] = dist(meanV(b - 2, b), meanV(b, b + 2));
        steadyAfter[b] = spread(b, b + HOLD);
        if (b + HOLD <= bars && steadyAfter[b] <= HOLDTOL * nov2[b]) nov[b] = Math.max(nov[b], nov2[b]);
      }
      sharp[b] = dist(V[b - 1], V[b]);
    }
    // phrase phase: where bar-to-bar changes fall, mod 4 bars (0 unless one phase clearly leads: 1.25 times the next)
    var ph = [0, 0, 0, 0], phN = [0, 0, 0, 0];
    for (b = 1; b < bars; b++) { ph[b % 4] += sharp[b]; phN[b % 4]++; }
    var phM = ph.map(function (v, i) { return phN[i] ? v / phN[i] : 0; }), phOrder = [0, 1, 2, 3].sort(function (p, q) { return phM[q] - phM[p]; });
    var phase = o.phase != null ? ((o.phase % 4) + 4) % 4 : (phM[phOrder[0]] >= 1.25 * phM[phOrder[1]] ? phOrder[0] : 0);
    if (phase) why.push('changes fall mostly on bars ' + phase + ' mod 4: phrases taken to start there (bar 1 of the grid may be ' + phase + ' bars off a phrase)');
    function onGrid(bar, m) { return ((bar - phase) % m + m) % m === 0; }
    // peaks
    var cand = [];
    for (b = 1; b < bars; b++) {
      if (nov[b] < TH) continue;
      var isPeak = true; for (var d = -MINB + 1; d < MINB; d++) if (d && b + d > 0 && b + d < bars && nov[b + d] > nov[b]) isPeak = false;
      if (isPeak) cand.push(b);
    }
    var bounds = [];
    cand.forEach(function (pk) {
      var best = pk, k;
      for (k = Math.max(1, pk - 2); k <= Math.min(bars - 1, pk + 2); k++) if (sharp[k] > sharp[best]) best = k;
      // a fill in the last bar of a section is also a sharp change: of the sharp bars (at least 0.4 of the sharpest)
      // take the one after which the music holds steadiest for the next HOLD bars
      var sb = sharp[best];
      for (k = Math.max(1, pk - 2); k <= Math.min(bars - 1, pk + 2); k++) if (sharp[k] >= 0.4 * sb && k + HOLD <= bars && steadyAfter[best] > 0 && spread(k, k + HOLD) < 0.6 * spread(best, best + HOLD)) best = k;
      var at = best, snapped = false;
      if (o.snap !== false) [8, 4].some(function (m) {
        for (var j = best - 1; j <= best + 1; j++) if (j > 0 && j < bars && onGrid(j, m) && sharp[j] >= 0.7 * sharp[best]) { snapped = j !== best; at = j; return true; }
        return false;
      });
      var need = onGrid(at, 4) ? TH : OFF * TH;   // a boundary off the 4-bar grid needs more evidence
      if (nov[pk] < need) return;
      var conf = Math.max(0, Math.min(1, (nov[pk] - need / 2) / (1.5 * need)));
      bounds.push({ bar: at, confidence: Math.round(conf * 100) / 100, novelty: Math.round(nov[pk] * 100) / 100, sharp: Math.round(sharp[best] * 100) / 100, snapped: snapped });
    });
    bounds.sort(function (p, q) { return p.bar - q.bar; });
    // keep sections at least MINB bars: drop the weaker of two boundaries that are too close
    var kept = [];
    bounds.forEach(function (x) {
      var last = kept[kept.length - 1];
      if (x.bar < MINB || bars - x.bar < MINB) return;
      if (last && x.bar - last.bar < MINB) { if (x.novelty > last.novelty) kept[kept.length - 1] = x; return; }
      kept.push(x);
    });
    var starts = [0].concat(kept.map(function (x) { return x.bar; })), sections = [], reps = [];
    starts.forEach(function (s0, i) {
      var s1 = i + 1 < starts.length ? starts[i + 1] : bars, inner = s1 - s0 > 2 ? meanV(s0 + 1, s1 - 1) : meanV(s0, s1), kick = 0;
      for (var j = s0; j < s1; j++) kick += P[j].kick / (s1 - s0);
      var label = null, best = Infinity, bi = -1;
      reps.forEach(function (r, ri) { var dd = dist(r.v, inner); if (dd < best) { best = dd; bi = ri; } });
      if (bi >= 0 && best < 0.7) { reps[bi].n++; label = reps[bi].letter + reps[bi].n; }
      else { var letter = String.fromCharCode(65 + Math.min(25, reps.length)); reps.push({ v: inner, letter: letter, n: 1 }); label = letter; }
      var name = null;
      if (songKick >= 0.5 && kick < 0.2) name = i === 0 ? 'intro' : (i === starts.length - 1 ? 'outro' : 'break');
      sections.push({ start: s0, bars: s1 - s0, label: label, name: name, kick: Math.round(kick * 100) / 100,
        confidence: i === 0 ? (kept.length ? 1 : 0.2) : kept[i - 1].confidence });
    });
    if (!kept.length) why.push('no bar-to-bar change reached the threshold (' + TH + '): one section, low confidence');
    if (!stemNames.length) why.push('no stems given: boundaries from the mix alone');
    return { bars: bars, sections: sections, boundaries: kept, flat: !kept.length, phase: phase, why: why,
      perBar: P.map(function (f, i) { return { bar: i, low: Math.round(f.low * 10) / 10, kick: f.kick, novelty: Math.round(nov[i] * 100) / 100, nov4: Math.round(nov4[i] * 100) / 100, nov2: Math.round(nov2[i] * 100) / 100, steadyAfter: Math.round(steadyAfter[i] * 100) / 100, sharp: Math.round(sharp[i] * 100) / 100 }; }) };
  }

  A.sections = { read: read };
})();
