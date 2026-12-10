/* Recut analysis - grid.js (M1, Import team, Studio Crew)
 * Global `Analysis.grid`: the beat grid of a mix or a stem: tempo, beat phase, bar 1 and swing, with an honest
 * "not known" when the audio does not decide. Plain ES5, no imports; loads in the browser and in Node.
 *
 *   Analysis.grid.read(buffer, o) -> {bpm, offset, swing, swingMs, beatKnown, downbeatKnown, tempoKnown, bars, why, info}
 *     buffer: AudioBuffer, {L, R, sr} or {data, sampleRate} (the Importer's forms)
 *     offset: seconds of the buffer at a bar start (bar 1 beat 1); the earliest bar start at or after -1/4 beat
 *     swing:  in the app's units (odd sixteenths late by swing x 0.33 x a sixteenth, sequencer.js), 0..1
 *     o.bpm:  a known tempo (skips the tempo search; the phase, bar and swing are still read)
 *   Analysis.grid.frames(buffer, o) -> {sr, hop, n, dt, low, mid, high, air, chroma: [n][12], flux}   (shared front end)
 *   Analysis.grid.cellTime(grid, k) -> seconds of sixteenth k on a grid (swing included)
 *
 * Tempo and the sixteenth lattice come from Importer.tempo (app/engine/importer.js, Dubplate Crew), which measured exact
 * on the app's renders. What this file adds: the beat phase read from the whole file (no start-of-file prior), the bar
 * phase from four cues (harmonic change, kick, backbeat, crash), a confidence margin that says "unknown", and swing.
 * Requires Importer at call time (it loads after this file in app/index.html).
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var A = root.Analysis = root.Analysis || {};

  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function median(v) { var a = v.filter(function (x) { return x === x; }).sort(function (p, q) { return p - q; }), n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : 0.5 * (a[n / 2 - 1] + a[n / 2])) : NaN; }
  function r3(x) { return Math.round(x * 1000) / 1000; }

  // ------------------------------------------------------------ input (the Importer's forms)
  function input(b) {
    var L, R = null, sr;
    if (b && typeof b.getChannelData === 'function') { L = b.getChannelData(0); R = b.numberOfChannels > 1 ? b.getChannelData(1) : null; sr = b.sampleRate; }
    else if (b && b.L) { L = b.L; R = b.R || null; sr = b.sr || b.sampleRate; }
    else if (b && b.data) { L = b.data; sr = b.sampleRate || b.sr; }
    else throw new Error('Analysis.grid: unsupported audio input');
    var x = L, i;
    if (R) { x = new Float32Array(L.length); for (i = 0; i < L.length; i++) x[i] = 0.5 * (L[i] + R[i]); }
    return { x: x, sr: sr, duration: L.length / sr };
  }

  // ------------------------------------------------------------ FFT (radix 2, in place)
  var TW = {};
  function fft(re, im) {
    var n = re.length, i, j = 0, k, len, t, T = TW[n];
    if (!T) { T = TW[n] = { c: new Float64Array(n / 2), s: new Float64Array(n / 2) }; for (i = 0; i < n / 2; i++) { T.c[i] = Math.cos(2 * Math.PI * i / n); T.s[i] = -Math.sin(2 * Math.PI * i / n); } }
    for (i = 1; i < n; i++) { k = n >> 1; while (j & k) { j ^= k; k >>= 1; } j |= k; if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (len = 2; len <= n; len <<= 1) {
      var h = len >> 1, st = n / len;
      for (i = 0; i < n; i += len) for (j = 0; j < h; j++) {
        var wr = T.c[j * st], wi = T.s[j * st], a = i + j + h, ar = re[a] * wr - im[a] * wi, ai = re[a] * wi + im[a] * wr;
        re[a] = re[i + j] - ar; im[a] = im[i + j] - ai; re[i + j] += ar; im[i + j] += ai;
      }
    }
  }

  // ------------------------------------------------------------ shared front end: band energies and chroma per frame
  // mono at about 22 kHz, Hann frames of 2048 (93 ms), hop 256 (11.6 ms), frame f centred at f*dt.
  // Bands (power, linear): low 30-150 Hz, mid 150-2000, high 2000-6000, air 6000-11000. chroma: 12 pitch classes of the
  // peak-normalised magnitude between 55 Hz and 2 kHz (C = 0). flux: half-wave rectified log-magnitude flux.
  function frames(b, o) {
    o = o || {};
    var m = b && b.x ? b : input(b), x = m.x, sr = m.sr, i, f, k;
    if (sr > 32000) { var n2 = x.length >> 1, y = new Float32Array(n2); for (i = 0; i < n2; i++) y[i] = 0.5 * (x[2 * i] + x[2 * i + 1]); x = y; sr = sr / 2; }
    var N = o.N || 2048, hop = o.hop || 256, half = N / 2, nF = Math.max(0, Math.floor(x.length / hop) + 1), w = new Float64Array(N);
    for (i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    var low = new Float32Array(nF), mid = new Float32Array(nF), high = new Float32Array(nF), air = new Float32Array(nF), flux = new Float32Array(nF), chroma = [];
    var bin = sr / N, re = new Float64Array(N), im = new Float64Array(N), prev = new Float64Array(half + 1), pc = new Int8Array(half + 1);
    for (k = 0; k <= half; k++) { var fk = k * bin; pc[k] = fk >= 55 && fk <= 2000 ? ((Math.round(12 * Math.log(fk / 440) / Math.LN2) + 9) % 12 + 12) % 12 : -1; }
    var bLo = [Math.round(30 / bin), Math.round(150 / bin), Math.round(2000 / bin), Math.round(6000 / bin), Math.min(half, Math.round(11000 / bin))];
    for (f = 0; f < nF; f++) {
      var s0 = f * hop - half;
      for (i = 0; i < N; i++) { var j = s0 + i; re[i] = j >= 0 && j < x.length ? x[j] * w[i] : 0; im[i] = 0; }
      fft(re, im);
      var c = new Float32Array(12), fl = 0;
      for (k = 1; k <= half; k++) {
        var p = re[k] * re[k] + im[k] * im[k], mg = Math.sqrt(p), lm = Math.log(1e-6 + mg);
        if (k >= bLo[0] && k < bLo[1]) low[f] += p; else if (k < bLo[2]) mid[f] += p; else if (k < bLo[3]) high[f] += p; else if (k < bLo[4]) air[f] += p;
        if (pc[k] >= 0) c[pc[k]] += mg;
        var d = lm - prev[k]; if (d > 0 && f > 0) fl += d; prev[k] = lm;
      }
      chroma.push(c); flux[f] = fl;
    }
    return { sr: sr, hop: hop, N: N, dt: hop / sr, n: nF, low: low, mid: mid, high: high, air: air, chroma: chroma, flux: flux, duration: m.duration };
  }

  // band level around time t: mean power of frames in [t+a, t+b] seconds
  function meanAt(arr, F, t, a, b) {
    var i0 = Math.max(0, Math.round((t + a) / F.dt)), i1 = Math.min(F.n - 1, Math.round((t + b) / F.dt)), s = 0, n = 0;
    for (var i = i0; i <= i1; i++) { s += arr[i]; n++; }
    return n ? s / n : 0;
  }
  // onset strength of a band at t: rise of log power from just before to just after (dB, >= 0)
  function riseAt(arr, F, t, sd) {
    var after = meanAt(arr, F, t, 0.0, Math.min(0.06, 0.5 * sd)), before = meanAt(arr, F, t, -Math.min(0.05, 0.45 * sd), -0.012);
    return Math.max(0, 10 * Math.log(1e-12 + after) / Math.LN10 - 10 * Math.log(1e-12 + before) / Math.LN10) * Math.sqrt(after);
  }
  function chromaMean(F, t0, t1) {
    var i0 = Math.max(0, Math.round(t0 / F.dt)), i1 = Math.min(F.n - 1, Math.round(t1 / F.dt)), c = new Float64Array(12), i, k;
    for (i = i0; i <= i1; i++) for (k = 0; k < 12; k++) c[k] += F.chroma[i][k];
    var s = 0; for (k = 0; k < 12; k++) s += c[k] * c[k]; s = Math.sqrt(s) || 1;
    for (k = 0; k < 12; k++) c[k] /= s;
    return c;
  }
  function chromaDist(a, b) { var d = 0; for (var k = 0; k < 12; k++) d += a[k] * b[k]; return 1 - d; }
  function tonalEnergy(F, t0, t1) { var i0 = Math.max(0, Math.round(t0 / F.dt)), i1 = Math.min(F.n - 1, Math.round(t1 / F.dt)), s = 0; for (var i = i0; i <= i1; i++) for (var k = 0; k < 12; k++) s += F.chroma[i][k]; return s / Math.max(1, i1 - i0 + 1); }

  function cellTime(g, k) { var sd = 15 / g.bpm; return g.offset + k * sd + ((k % 2 + 2) % 2 ? (g.swing || 0) * sd * 0.33 : 0); }

  // ------------------------------------------------------------ the reader
  function read(b, o) {
    o = o || {};
    var I = root.Importer;
    if (!I || typeof I.tempo !== 'function') throw new Error('Analysis.grid: Importer (app/engine/importer.js) is not loaded');
    var m = input(b), info = {}, out = { bpm: null, offset: null, swing: 0, swingMs: 0, tempoKnown: false, beatKnown: false, downbeatKnown: false, bars: 0, why: [], info: info };
    var buf = { data: m.x, sampleRate: m.sr };
    var t = I.tempo(buf);
    info.importer = { bpm: t.bpm, offset: t.offset, confidence: t.confidence, downbeatConfidence: t.downbeatConfidence, peakRatio: t.peakRatio, gridRmsMs: t.gridRmsMs, gridHits: t.gridHits };
    var bpm = o.bpm > 0 ? o.bpm : t.bpm;
    if (!(o.bpm > 0) && (!(t.confidence > 0) || t.why)) { out.why.push('tempo: ' + (t.why || 'the beat is too weak to read (confidence 0)')); }
    else out.tempoKnown = true;
    if (!(bpm > 0)) return out;
    var sd = 15 / bpm, P = 4 * sd, BAR = 4 * P;
    out.bpm = bpm;
    // the sixteenth lattice: the Importer's offset sits on a sixteenth (its fit uses even sixteenths); keep its phase mod a sixteenth
    var F = frames(m), base = ((t.offset % sd) + sd) % sd, nS = Math.floor((m.duration - base) / sd);
    // ---- tempo octave: when many onsets sit halfway between the sixteenths of the read tempo, the sixteenth is too long
    // (a 174 BPM line read at 87). Weighted by onset strength; the doubled tempo must stay under 200 BPM.
    var hits = I.onsets(buf, { floor: 0.06, minPeak: 0.05 }), half = 0, whole = 0;
    hits.forEach(function (hh) { var u = (hh.t - t.offset) / sd, fr = Math.abs(u - Math.round(u)); if (fr > 0.3) half += hh.strength; else if (fr < 0.15) whole += hh.strength; });
    info.octave = { halfway: r3(half / Math.max(1e-9, half + whole)), onsets: hits.length };
    if (!(o.bpm > 0) && half > 0.12 * (half + whole) && bpm * 2 <= 200) { bpm = bpm * 2; sd = sd / 2; P = 4 * sd; BAR = 4 * P; out.bpm = bpm; info.octave.doubled = true; }
    // ---- per sixteenth: how likely each kind of onset is (0..1): kick (low band), snare (mid band), open hat or cymbal
    // (air band that keeps ringing), pitched (chroma energy rising)
    var F = frames(m), base = ((t.offset % sd) + sd) % sd, nS = Math.floor((m.duration - base) / sd), S = [], k;
    function lv(arr, tk, a, c) { return meanAt(arr, F, tk, a, c); }
    function db(x) { return 10 * Math.log(1e-12 + x) / Math.LN10; }
    var mx = { low: 0, mid: 0, air: 0, ton: 0 };
    for (k = 0; k < F.n; k++) { if (F.low[k] > mx.low) mx.low = F.low[k]; if (F.mid[k] > mx.mid) mx.mid = F.mid[k]; if (F.air[k] > mx.air) mx.air = F.air[k]; }
    var ta = Math.min(0.05, 0.45 * sd), tb = Math.min(0.06, 0.5 * sd);
    function pres(arr, tk, mxv) {
      var after = lv(arr, tk, 0, tb), before = lv(arr, tk, -ta, -0.012), rise = db(after) - db(before);
      return clamp(rise / 9, 0, 1) * clamp(db(after) - db(mxv) + 30, 0, 20) / 20;
    }
    for (k = 0; k < nS; k++) {
      var tk = base + k * sd, ton0 = tonalEnergy(F, tk - 0.5 * sd, tk - 0.02), ton1 = tonalEnergy(F, tk, tk + 0.5 * sd);
      var airP = pres(F.air, tk, mx.air), ring = db(lv(F.air, tk, 0.12, 0.2)) - db(lv(F.air, tk, 0.005, 0.03));
      S.push({ t: tk, kick: pres(F.low, tk, mx.low), snare: pres(F.mid, tk, mx.mid), air: airP, open: airP * clamp((ring + 15) / 10, 0, 1),
               ton: clamp((db(ton1) - db(ton0)) / 6, 0, 1), chroma: chromaMean(F, tk + 0.01, tk + sd - 0.01), tonal: ton1 });
    }
    var tonMax = 0; S.forEach(function (s) { if (s.tonal > tonMax) tonMax = s.tonal; });
    S.forEach(function (s) { s.ton *= clamp(db(s.tonal) - db(tonMax) + 30, 0, 20) / 20; });
    // ---- beat phase: kicks, backbeats and note starts sit on beats; an open hat sits off them
    var bq = [0, 0, 0, 0], q;
    S.forEach(function (s, i) { bq[i % 4] += s.kick + 1.5 * s.snare + 0.7 * s.ton - 1.0 * s.open; });
    var order = [0, 1, 2, 3].sort(function (a, c) { return bq[c] - bq[a]; }), bestQ = order[0], spread = Math.max(1e-9, bq[order[0]] - Math.min.apply(null, bq));
    info.beatPhaseScores = bq.map(r3);
    out.beatKnown = out.tempoKnown && (bq[order[0]] - bq[order[1]]) > 0.15 * spread;
    if (!out.beatKnown && out.tempoKnown) out.why.push('beat phase: two sixteenths read alike as the beat (' + r3(bq[order[0]]) + ' and ' + r3(bq[order[1]]) + ')');
    // ---- bar phase. For each of the four beats as beat 1, four cues, each scaled to its range over the four:
    //  backbeat: snares on beats 2 and 4, not 1 and 3; change: a new chord on beat 1 (chroma distance between the beat
    //  before and the beat after, weighted by how pitched the audio is); crash: the air band rising for half a second;
    //  variation: where consecutive bars differ (a crash or a new chord at the start, a fill in the last beat).
    var nb = Math.floor((nS - bestQ) / 4), beats = [];
    for (k = 0; k < nb; k++) beats.push(bestQ + 4 * k);
    var cue = { backbeat: [0, 0, 0, 0], change: [0, 0, 0, 0], crash: [0, 0, 0, 0], variation: [0, 0, 0, 0] }, d, bi;
    var hc = beats.map(function (kk) { var tk = S[kk].t; return chromaDist(chromaMean(F, tk - P + 0.03, tk - 0.03), chromaMean(F, tk + 0.03, tk + P - 0.03)) * clamp(db(tonalEnergy(F, tk, tk + P)) - db(tonMax) + 30, 0, 30) / 30; });
    var cr = beats.map(function (kk) { var tk = S[kk].t; return clamp((db(lv(F.air, tk, 0.05, 0.5)) - db(lv(F.air, tk, -0.5, -0.05)) - 3) / 6, 0, 1) * S[kk].air; });
    function vec(s) { var v = [s.kick, s.snare, s.air, s.open, s.ton]; for (var c = 0; c < 12; c++) v.push(0.3 * s.chroma[c] * clamp(db(s.tonal) - db(tonMax) + 30, 0, 30) / 30); return v; }
    var V = new Float64Array(nS);
    for (k = 16; k < nS; k++) { var a1 = vec(S[k]), a0 = vec(S[k - 16]), dd = 0; for (var j = 0; j < a1.length; j++) dd += Math.abs(a1[j] - a0[j]); V[k] = dd; }
    for (d = 0; d < 4; d++) {
      for (bi = 0; bi < beats.length; bi++) {
        var pos = ((bi - d) % 4 + 4) % 4, s = S[beats[bi]];
        cue.backbeat[d] += (pos === 1 || pos === 3 ? 1 : -1) * s.snare;
        if (pos === 0) { cue.change[d] += hc[bi]; cue.crash[d] += cr[bi]; }
      }
      var st0 = bestQ + 4 * d;                                           // a candidate bar start, in sixteenths
      for (k = 16; k < nS; k++) {
        var p16 = ((k - st0) % 16 + 16) % 16;
        cue.variation[d] += p16 === 0 ? 2 * V[k] : p16 >= 12 ? V[k] / 2 : p16 >= 2 && p16 <= 10 ? -V[k] / 4.5 : 0;
      }
    }
    var W = { backbeat: 1, change: 1.2, crash: 1, variation: 1 }, sc = [0, 0, 0, 0], used = {};
    Object.keys(cue).forEach(function (c) {
      var v = cue[c], lo = Math.min.apply(null, v), hi = Math.max.apply(null, v), scale = c === 'variation' || c === 'backbeat' ? Math.max(hi - lo, 1e-9) : Math.max(hi, 1e-9);
      var rel = c === 'backbeat' ? (hi - lo) / Math.max(1, beats.length / 4) : c === 'variation' ? (hi - lo) / Math.max(1, nS / 16) : hi / Math.max(1, beats.length / 4);
      used[c] = r3(rel);
      if (rel < 0.08) return;                                            // a cue too weak to count
      for (d = 0; d < 4; d++) sc[d] += W[c] * (v[d] - lo) / scale;
    });
    var dOrder = [0, 1, 2, 3].sort(function (a, c) { return sc[c] - sc[a]; }), db1 = dOrder[0], margin = sc[dOrder[0]] - sc[dOrder[1]];
    info.downbeatScores = sc.map(r3); info.downbeatCues = {}; Object.keys(cue).forEach(function (c) { info.downbeatCues[c] = cue[c].map(r3); }); info.cueStrength = used;
    info.downbeatMargin = r3(margin);
    out.downbeatKnown = out.beatKnown && beats.length >= 8 && margin >= (o.downbeatMargin == null ? 0.35 : o.downbeatMargin);
    if (out.beatKnown && !out.downbeatKnown) out.why.push('bar 1: beats ' + (dOrder[0] + 1) + ' and ' + (dOrder[1] + 1) + ' of the bar read alike (margin ' + r3(margin) + ')');
    var db = db1;
    // offset: the earliest bar start at or after -1/4 beat
    var first = beats[db] != null ? S[beats[db]].t : base + bestQ * sd;
    var off = ((first % BAR) + BAR) % BAR;
    if (off > BAR - 0.25 * P) off -= BAR;
    out.offset = r3(off) === 0 ? 0 : Math.round(off * 10000) / 10000;
    out.bars = Math.max(1, Math.ceil((m.duration - out.offset) / BAR - 0.3));
    // ---- swing: onsets near odd sixteenths, late against the even ones
    var ev = [], od = [];
    hits.forEach(function (hh) {
      var u = (hh.t - out.offset) / sd, kk = Math.round(u - 0.15), dv = (hh.t - (out.offset + kk * sd)) / sd;
      if (dv < -0.3 || dv > 0.45) return;
      if (((kk % 2) + 2) % 2) od.push(dv); else ev.push(dv);
    });
    if (od.length >= 6 && ev.length >= 6) {
      var late = median(od) - median(ev);
      out.swing = Math.round(clamp(late / 0.33, 0, 1) * 100) / 100;
      out.swingMs = Math.round(late * sd * 10000) / 10;
      if (out.swing < 0.03) out.swing = 0;
      info.swingHits = { odd: od.length, even: ev.length, evenMedianMs: Math.round(median(ev) * sd * 10000) / 10 };
    } else { info.swingHits = { odd: od.length, even: ev.length }; out.why.push('swing: too few off-beat sixteenths to read (' + od.length + ')'); }
    return out;
  }

  A.grid = { read: read, frames: frames, cellTime: cellTime, input: input, fft: fft, riseAt: riseAt, meanAt: meanAt, chromaMean: chromaMean };
})();
