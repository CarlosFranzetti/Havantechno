/* ReCut analysis - pitch.js (M1, Import team, Studio Crew)
 * Global `Analysis.pitch`: a monophonic stem (bass line, lead) to notes on a grid.
 *
 *   Analysis.pitch.track(buffer, o) -> {dt, t0, f0: Float32Array (Hz, 0 = unvoiced), midi: Float32Array (NaN unvoiced), voicedProb}
 *     a pYIN-class tracker: YIN's cumulative mean normalised difference per frame (11 kHz, 46 ms window, 5.8 ms hop),
 *     every dip under a threshold is a candidate, weighted by how many thresholds of a beta(2, 18) prior it passes
 *     (Mauch and Dixon 2014, the method only; nothing copied), then one Viterbi path over candidates and an unvoiced state
 *     with a transition cost growing with the jump in semitones.
 *   Analysis.pitch.notes(buffer, grid, o) -> {bars, cells, stats, notes}
 *     grid: {bpm, offset, swing}. The note grid and pitches are Importer.notes (app/engine/importer.js, Dubplate Crew,
 *     measured 79/80 on the app's tb303); this file checks its slides on the pitch track: a slide is kept only where the
 *     pitch glides (approaches the new note from the old side for at least 20 ms, with no new attack), a
 *     legato jump without a glide becomes a tie (the earlier note held up to the next), and a glide the Importer missed
 *     is added. Accents: louder and brighter than the line's median (level 1.3 x, or level 1.15 x with the spectral
 *     centroid 1.15 x).
 *   Requires Importer (at call time) and Analysis.grid (grid.js).
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var A = root.Analysis = root.Analysis || {};

  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function median(v) { var a = v.filter(function (x) { return x === x; }).sort(function (p, q) { return p - q; }), n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : 0.5 * (a[n / 2 - 1] + a[n / 2])) : NaN; }

  // decimate to about 11 kHz with a windowed-sinc low-pass
  function decimate(x, sr, target) {
    var d = Math.max(1, Math.round(sr / target));
    if (d === 1) return { y: x, sr: sr };
    var taps = 8 * d + 1, h = new Float64Array(taps), fc = 0.45 / d, s = 0, i, k, half = (taps - 1) / 2;
    for (i = 0; i < taps; i++) { var u = i - half; h[i] = (u === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * u) / (Math.PI * u)) * (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (taps - 1))); s += h[i]; }
    for (i = 0; i < taps; i++) h[i] /= s;
    var n = Math.floor(x.length / d), y = new Float32Array(n);
    for (i = 0; i < n; i++) { var c = i * d, acc = 0; for (k = 0; k < taps; k++) { var j = c + k - half; if (j >= 0 && j < x.length) acc += h[k] * x[j]; } y[i] = acc; }
    return { y: y, sr: sr / d };
  }

  // beta(2, 18) over thresholds 0.01..1 (the pYIN prior's shape), as weights per threshold
  var THR = [], THW = [];
  (function () { var s = 0, i; for (i = 1; i <= 100; i++) { var x = i / 100, w = x * Math.pow(1 - x, 17); THR.push(x); THW.push(w); s += w; } for (i = 0; i < THW.length; i++) THW[i] /= s; })();

  function track(b, o) {
    o = o || {};
    var G = A.grid, m = G.input(b), dec = decimate(m.x, m.sr, 11025), y = dec.y, sr = dec.sr;
    var minHz = o.minHz || 30, maxHz = o.maxHz || 1200, W = Math.round((o.window || 0.046) * sr), hop = Math.round((o.hop || 0.0058) * sr);
    var maxT = Math.min(Math.floor(sr / minHz), W), minT = Math.max(2, Math.floor(sr / maxHz)), nF = Math.max(0, Math.floor((y.length - W - maxT) / hop));
    var cands = [], rms = new Float32Array(nF), f, t, j, peak = 0;
    var d = new Float64Array(maxT + 2), cm = new Float64Array(maxT + 2);
    for (f = 0; f < nF; f++) {
      var a = f * hop, e0 = 0;
      for (j = 0; j < W; j++) e0 += y[a + j] * y[a + j];
      rms[f] = Math.sqrt(e0 / W); if (rms[f] > peak) peak = rms[f];
      var list = [];
      if (e0 > 1e-9) {
        var run = 0; cm[0] = 1;
        for (t = 1; t <= maxT + 1; t++) { var s = 0; for (j = 0; j < W; j++) { var q = y[a + j] - y[a + j + t]; s += q * q; } d[t] = s; run += s; cm[t] = run > 0 ? s * t / run : 1; }
        // dips: local minima of the normalised difference under 1
        for (t = minT; t <= maxT; t++) if (cm[t] < cm[t - 1] && cm[t] <= cm[t + 1] && cm[t] < 1) {
          var x0 = cm[t - 1], x1 = cm[t], x2 = cm[t + 1], den = x0 - 2 * x1 + x2, sh = den !== 0 ? clamp(0.5 * (x0 - x2) / den, -1, 1) : 0;
          list.push({ tau: t + sh, v: x1 });
        }
        // pYIN: for each threshold the first dip under it takes the threshold's weight
        list.forEach(function (c) { c.p = 0; });
        for (var ti = 0; ti < THR.length; ti++) {
          for (var ci = 0; ci < list.length; ci++) if (list[ci].v < THR[ti]) { list[ci].p += THW[ti]; break; }
        }
        list = list.filter(function (c) { return c.p > 0.01; }).map(function (c) { return { hz: sr / c.tau, midi: 69 + 12 * Math.log(sr / c.tau / 440) / Math.LN2, p: c.p }; });
      }
      cands.push(list);
    }
    // Viterbi over candidates plus an unvoiced state; quiet frames lean to unvoiced
    var path = new Array(nF), prevCost = null, back = [], UNV = -1;
    for (f = 0; f < nF; f++) {
      var lv = rms[f] / (peak || 1), quiet = lv < 0.02 ? 1 : lv < 0.05 ? 0.5 : 0;
      var states = cands[f].concat([{ midi: NaN, p: 0, unv: true }]), cost = [], bk = [];
      for (var si = 0; si < states.length; si++) {
        var st = states[si], obs = st.unv ? -Math.log(clamp(0.2 + 0.7 * quiet + 0.3 * (cands[f].length ? 0 : 1), 1e-3, 1)) : -Math.log(clamp(st.p * (1 - 0.9 * quiet), 1e-4, 1));
        var best = Infinity, bi = 0;
        if (!prevCost) best = 0;
        else for (var pj = 0; pj < prevCost.length; pj++) {
          var ps = prevCost[pj].s, tr;
          if (st.unv && ps.unv) tr = 0; else if (st.unv || ps.unv) tr = 2.5; else { var jump = Math.abs(st.midi - ps.midi); tr = jump < 0.6 ? 0 : 0.8 + 0.15 * Math.min(jump, 24); }
          var c2 = prevCost[pj].c + tr; if (c2 < best) { best = c2; bi = pj; }
        }
        cost.push({ c: best + obs, s: st }); bk.push(bi);
      }
      back.push(bk); prevCost = cost;
    }
    var out = { dt: hop / sr, t0: (W / 2) / sr, f0: new Float32Array(nF), midi: new Float32Array(nF), level: rms };
    if (nF) {
      var bestEnd = 0; for (j = 1; j < prevCost.length; j++) if (prevCost[j].c < prevCost[bestEnd].c) bestEnd = j;
      var idx = bestEnd;
      for (f = nF - 1; f >= 0; f--) {
        var stt = (cands[f].concat([{ midi: NaN, unv: true }]))[idx];
        out.midi[f] = stt.unv ? NaN : stt.midi; out.f0[f] = stt.unv ? 0 : 440 * Math.pow(2, (stt.midi - 69) / 12);
        idx = back[f][idx];
      }
    }
    return out;
  }

  // spectral centroid (Hz) of a stretch, for accents
  function centroid(x, sr, t0, t1) {
    var G = A.grid, N = 2048, a = Math.max(0, Math.round(t0 * sr)), re = new Float64Array(N), im = new Float64Array(N), i, k;
    var n = Math.min(N, Math.max(16, Math.round((t1 - t0) * sr)));
    for (i = 0; i < N; i++) { re[i] = i < n && a + i < x.length ? x[a + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)) : 0; im[i] = 0; }
    G.fft(re, im);
    var num = 0, den = 0;
    for (k = 1; k < N / 2; k++) { var mg = Math.sqrt(re[k] * re[k] + im[k] * im[k]); num += mg * k * sr / N; den += mg; }
    return den > 0 ? num / den : 0;
  }

  function notes(b, g, o) {
    o = o || {};
    var I = root.Importer;
    if (!I || typeof I.notes !== 'function') throw new Error('Analysis.pitch: Importer (app/engine/importer.js) is not loaded');
    var m = A.grid.input(b), buf = { data: m.x, sampleRate: m.sr };
    // a bar 1 found after the start of the file (a pickup, or a downbeat read late) would drop the notes before it:
    // start reading whole bars earlier, so the pattern opens with a partial bar (lead) instead
    var barSec = 240 / g.bpm, lead = g.offset > barSec / 16 ? Math.ceil((g.offset - barSec / 16) / barSec) : 0;
    g = { bpm: g.bpm, offset: g.offset - lead * barSec, swing: g.swing || 0 };
    var base = I.notes(buf, { bpm: g.bpm, offset: g.offset, bars: o.bars }), cells = base.cells, sd = 15 / g.bpm;
    var tr = track(buf, o), stats = { importer: base.stats, slidesKept: 0, slidesRemoved: 0, slidesAdded: 0, accents: 0 };
    function T(k) { return A.grid.cellTime(g, k); }
    function midiAt(t0, t1) { var a = Math.max(0, Math.round((t0 - tr.t0) / tr.dt)), z = Math.min(tr.midi.length - 1, Math.round((t1 - tr.t0) / tr.dt)), v = []; for (var i = a; i <= z; i++) v.push(tr.midi[i]); return v; }
    // glide between note a (midi ma) and note b (mb) starting at t. A legato jump smeared by the 46 ms window crosses
    // over in a few frames and lands on the new pitch; a 303-style slide (an RC on pitch) approaches it slowly from the
    // old side. So: after the track first comes nearer b than a (within 0.6 step of t), the time it spends between 0.08 and
    // 0.7 semitone short of b, on a's side (measured on the app's tb303: 30 to 60 ms; modeld legato jumps: 0 to 12 ms)
    function glideMs(ma, mb, t) {
      var v = midiAt(t - 0.6 * sd, t + 0.6 * sd), dir = mb > ma ? 1 : -1, i = 0, n = 0;
      while (i < v.length && !(v[i] === v[i] && Math.abs(v[i] - mb) < Math.abs(v[i] - ma))) i++;
      for (; i < v.length; i++) { var x = v[i]; if (x !== x) continue; var short = (mb - x) * dir; if (short > 0.08 && short < 0.7) n++; }
      return n * tr.dt * 1000;
    }
    var list = []; cells.forEach(function (c, k) { if (c) list.push({ k: k, c: c }); });
    var onsets = I.onsets(buf, { floor: 0.06, minPeak: 0.03 });
    function attackNear(t) { for (var i = 0; i < onsets.length; i++) if (Math.abs(onsets[i].t - t) < 0.3 * sd) return true; return false; }
    for (var i = 0; i + 1 < list.length; i++) {
      var A1 = list[i], B1 = list[i + 1], end = A1.k + (A1.c.len || 1), touching = end >= B1.k;
      if (!touching || A1.c.note === B1.c.note) { if (A1.c.slide && A1.c.note === B1.c.note && touching) { /* a slide to the same note: kept as a tie */ } continue; }
      var gl = glideMs(A1.c.note, B1.c.note, T(B1.k)), glides = gl >= (o.minGlideMs || 20) && !attackNear(T(B1.k));
      if (A1.c.slide && !glides) { delete A1.c.slide; A1.c.len = B1.k - A1.k; stats.slidesRemoved++; }
      else if (A1.c.slide) stats.slidesKept++;
      else if (glides) { A1.c.slide = true; stats.slidesAdded++; }
    }
    // accents: level (the Importer's own rule) and brightness
    var lv = [], ce = [];
    list.forEach(function (n) { var t0 = T(n.k); n.lv = 0; var a = Math.round(t0 * m.sr), z = Math.min(m.x.length, a + Math.round(0.5 * sd * m.sr)); for (var j = a; j < z; j++) n.lv += m.x[j] * m.x[j]; n.lv = Math.sqrt(n.lv / Math.max(1, z - a)); n.ce = centroid(m.x, m.sr, t0 + 0.005, t0 + Math.min(0.06, 0.6 * sd)); lv.push(n.lv); ce.push(n.ce); });
    var mlv = median(lv), mce = median(ce);
    if (list.length >= 4 && o.accents !== false) list.forEach(function (n) {
      var acc = n.lv > 1.3 * mlv || (n.lv > 1.15 * mlv && n.ce > 1.15 * mce);
      if (acc) { n.c.acc = true; stats.accents++; } else delete n.c.acc;
    });
    var out = [];
    list.forEach(function (n) { out.push({ step: n.k, t: Math.round(T(n.k) * 10000) / 10000, midi: n.c.note, len: n.c.len || 1, slide: !!n.c.slide, acc: !!n.c.acc, vel: n.c.vel }); });
    return { bars: base.bars, lead: lead, offset: g.offset, cells: cells, stats: stats, notes: out, track: o.keepTrack ? tr : undefined };
  }

  A.pitch = { track: track, notes: notes, decimate: decimate };
})();
