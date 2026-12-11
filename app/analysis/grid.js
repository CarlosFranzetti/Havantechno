/* ReCut analysis - grid.js (M1, Import team, Studio Crew)
 * Global `Analysis.grid`: the beat grid of a mix or a stem: tempo, beat phase, bar 1 and swing, with an honest
 * "not known" when the audio does not decide. Plain ES5, no imports; loads in the browser and in Node.
 *
 *   Analysis.grid.read(buffer, o) -> {bpm, offset, swing, swingMs, beatKnown, downbeatKnown, tempoKnown, bars, why, info}
 *     buffer: AudioBuffer, {L, R, sr} or {data, sampleRate} (the Importer's forms)
 *     offset: seconds of the buffer at a bar start (bar 1 beat 1); the earliest bar start at or after -1/4 beat
 *     swing:  in the app's units (odd sixteenths late by swing x 0.33 x a sixteenth, sequencer.js), 0..1
 *     o.bpm:  a known tempo (skips the tempo search; the phase, bar and swing are still read)
 *     o.bass: the bass stem (any of the forms above), for bar 1 from the bass's note changes; o.drums: a drums stem when
 *             buffer is a mix. Read the grid from the drums stem or the mix: on real bass and 'other' stems the tempo
 *             octave and the beat are often wrong (measured; the beat is then reported not known).
 *     downbeatConfidence: 0..1 (see downbeat below); downbeatKnown is true only when settled or, with little counted
 *             evidence, when the cue vote agrees with what is counted. why[] says why not.
 *     swing 0.85 or more comes with a why[] line: a full shuffle, or triplet hits on a straight grid.
 *   Analysis.grid.downbeat(grid, {bass, drums, mix}, o) -> {beat, offset, settled, confidence, blocked, evidence, why}
 *   Analysis.grid.frames(buffer, o) -> {sr, hop, n, dt, low, mid, high, air, chroma: [n][12], flux}   (shared front end)
 *   Analysis.grid.cellTime(grid, k) -> seconds of sixteenth k on a grid (swing included)
 *
 * Tempo and the sixteenth lattice come from Importer.tempo (app/engine/importer.js, Dubplate Crew), which measured exact
 * on the app's renders. What this file adds: the beat phase read from the whole file (no start-of-file prior), the bar
 * phase from counted evidence by beat (pitch changes, drum jumps) checked against four cues (harmonic change, kick,
 * backbeat, crash), a confidence that says "not settled", and swing measured against hits of the same kind.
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
    var edges = o.edges || null, bands = null, eb = null, ei;
    if (edges) { bands = []; eb = []; for (ei = 0; ei + 1 < edges.length; ei++) { bands.push(new Float32Array(nF)); eb.push([Math.max(1, Math.round(edges[ei] * N / (sr))), Math.min(N / 2 + 1, Math.round(edges[ei + 1] * N / sr))]); } }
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
      if (bands) for (ei = 0; ei < eb.length; ei++) { var bs = 0; for (k = eb[ei][0]; k < eb[ei][1]; k++) bs += re[k] * re[k] + im[k] * im[k]; bands[ei][f] = bs; }
      chroma.push(c); flux[f] = fl;
    }
    return { sr: sr, hop: hop, N: N, dt: hop / sr, n: nF, bands: bands, edges: edges, low: low, mid: mid, high: high, air: air, chroma: chroma, flux: flux, duration: m.duration };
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
    var m = input(b), info = {}, out = { bpm: null, offset: null, swing: 0, swingMs: 0, tempoKnown: false, beatKnown: false, downbeatKnown: false, downbeatConfidence: 0, bars: 0, why: [], info: info };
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
    // ---- tempo octave: the read tempo, twice it and one and a half times it (a 174 line read at 87 or 116) are tried as
    // lattices; the slowest that holds as many onsets as the best one wins. An onset fits a sixteenth within 0.12 of a
    // sixteenth, or up to 0.3 late on an odd one (swing). Onset strength weighs each.
    var hits = I.onsets(buf, { floor: 0.06, minPeak: 0.05 });
    function fitOf(bp, ph) {
      var s16 = 15 / bp, f = 0, tot = 0;
      hits.forEach(function (hh) { var u = (hh.t - ph) / s16, kk = Math.floor(u + 0.12), fr = u - kk, odd = ((kk % 2) + 2) % 2; tot += hh.strength; if (Math.abs(fr) <= 0.12 || (odd && fr > 0 && fr <= 0.3) || fr >= 0.88) f += hh.strength; });
      return tot > 0 ? f / tot : 0;
    }
    var cands = [];
    if (o.bpm > 0) cands.push({ bpm: bpm, ph: t.offset });
    else [1, 2, 1.5].forEach(function (mul) {
      var bp = bpm * mul; if (bp > 200.5) return;
      var steps = mul === 1.5 ? [0, 0.5] : [0];
      steps.forEach(function (j) { cands.push({ bpm: bp, ph: t.offset + j * 15 / bp }); });
    });
    cands.forEach(function (c) { c.fit = fitOf(c.bpm, c.ph); });
    // kicks (onsets with a clear low-band rise) sit on beats at the right tempo: at 1.5 times a 125 BPM four-to-the-floor
    // they fall on every sixth sixteenth, half of them off the beat. Twice the read tempo wins when it fits better by
    // 0.015 (the earlier rule); one and a half times it must fit better by 0.05 and must not put the kicks off the beats; a read tempo under 80 BPM is doubled when twice it fits as
    // well (eighth-note material fits a half-tempo lattice exactly). Measured on the app's renders and on real stems
    // (M1's log, 10 December 2026).
    function dbv(x) { return 10 * Math.log(1e-12 + x) / Math.LN10; }
    var lowMax = 0; for (var li = 0; li < F.n; li++) if (F.low[li] > lowMax) lowMax = F.low[li];
    var kicks = hits.filter(function (hh) { var aft = meanAt(F.low, F, hh.t, 0, 0.05); return dbv(aft) - dbv(meanAt(F.low, F, hh.t, -0.05, -0.012)) > 6 && dbv(aft) > dbv(lowMax) - 20; });
    function onBeat(c) {
      if (kicks.length < 6) return null;
      var s16 = 15 / c.bpm, q4 = [0, 0, 0, 0], tot = 0;
      kicks.forEach(function (hh) { var u = (hh.t - c.ph) / s16, kk = Math.round(u); tot += hh.strength; if (Math.abs(u - kk) < 0.2) q4[((kk % 4) + 4) % 4] += hh.strength; });
      return tot > 0 ? Math.max.apply(null, q4) / tot : null;
    }
    cands.forEach(function (c) { c.onBeat = onBeat(c); });
    var pick = cands[0];
    if (!(o.bpm > 0)) {
      var dbl = cands.filter(function (c) { return Math.abs(c.bpm / pick.bpm - 2) < 1e-6; })[0];
      if (pick.bpm < 80 && dbl && dbl.fit >= pick.fit - 0.02) pick = dbl;
      else cands.slice(1).forEach(function (c) {
        if (c.bpm <= pick.bpm) return;
        var dbl2 = Math.abs(c.bpm / pick.bpm - 2) < 1e-6, kickOk = dbl2 || c.onBeat == null || pick.onBeat == null || c.onBeat >= pick.onBeat - 0.1;
        if (c.fit >= pick.fit + (dbl2 ? 0.015 : 0.05) && kickOk) pick = c;
      });
    }
    info.octave = cands.map(function (c) { return { bpm: r3(c.bpm), fit: r3(c.fit), kicksOnBeat: c.onBeat == null ? null : r3(c.onBeat) }; });
    if (pick.bpm !== bpm) { bpm = pick.bpm; sd = 15 / bpm; P = 4 * sd; BAR = 4 * P; out.bpm = bpm; t = { offset: pick.ph };
      // refit the tempo on the onsets near even sixteenths of the new lattice (least squares), then snap to a whole BPM
      // within 0.06 (the Importer's own rule)
      var pr = [];
      hits.forEach(function (hh) { var u = (hh.t - t.offset) / sd, kk = Math.round(u); if (Math.abs(u - kk) < 0.12 && kk % 2 === 0) pr.push([kk, hh.t]); });
      if (pr.length >= 8) {
        var n0 = pr.length, sk = 0, st = 0, skk = 0, skt = 0; pr.forEach(function (q2) { sk += q2[0]; st += q2[1]; skk += q2[0] * q2[0]; skt += q2[0] * q2[1]; });
        var slope = (n0 * skt - sk * st) / (n0 * skk - sk * sk), icp = (st - slope * sk) / n0;
        if (Math.abs(slope / sd - 1) < 0.003) { bpm = 15 / slope; t.offset = icp; }
        if (Math.abs(bpm - Math.round(bpm)) <= 0.06) bpm = Math.round(bpm);
        bpm = Math.round(bpm * 1000) / 1000; sd = 15 / bpm; P = 4 * sd; BAR = 4 * P; out.bpm = bpm;
      }
    }
    // ---- per sixteenth: how likely each kind of onset is (0..1): kick (low band), snare (mid band), open hat or cymbal
    // (air band that keeps ringing), pitched (chroma energy rising)
    var F = frames(m), base = ((t.offset % sd) + sd) % sd, nS = Math.floor((m.duration - base) / sd), S = [], k;
    function lv(arr, tk, a, c) { return meanAt(arr, F, tk, a, c); }
    function db(x) { return 10 * Math.log(1e-12 + x) / Math.LN10; }
    var mx = { low: 0, mid: 0, high: 0, air: 0, ton: 0 };
    for (k = 0; k < F.n; k++) { if (F.low[k] > mx.low) mx.low = F.low[k]; if (F.mid[k] > mx.mid) mx.mid = F.mid[k]; if (F.high[k] > mx.high) mx.high = F.high[k]; if (F.air[k] > mx.air) mx.air = F.air[k]; }
    var ta = Math.min(0.05, 0.45 * sd), tb = Math.min(0.06, 0.5 * sd);
    function pres(arr, tk, mxv) {
      var after = lv(arr, tk, 0, tb), before = lv(arr, tk, -ta, -0.012), rise = db(after) - db(before);
      return clamp(rise / 9, 0, 1) * clamp(db(after) - db(mxv) + 30, 0, 20) / 20;
    }
    for (k = 0; k < nS; k++) {
      var tk = base + k * sd, ton0 = tonalEnergy(F, tk - 0.5 * sd, tk - 0.02), ton1 = tonalEnergy(F, tk, tk + 0.5 * sd);
      var airP = pres(F.air, tk, mx.air), ring = db(lv(F.air, tk, 0.12, 0.2)) - db(lv(F.air, tk, 0.005, 0.03));
      S.push({ t: tk, kick: pres(F.low, tk, mx.low), hi: pres(F.high, tk, mx.high), snare: Math.sqrt(pres(F.mid, tk, mx.mid) * pres(F.high, tk, mx.high)) * (1 - 0.7 * clamp((db(ton1) - db(ton0)) / 6, 0, 1)), air: airP, open: airP * clamp((ring + 15) / 10, 0, 1),
               ton: clamp((db(ton1) - db(ton0)) / 6, 0, 1), chroma: chromaMean(F, tk + 0.01, tk + sd - 0.01), tonal: ton1 });
    }
    var tonMax = 0; S.forEach(function (s) { if (s.tonal > tonMax) tonMax = s.tonal; });
    S.forEach(function (s) { s.ton *= clamp(db(s.tonal) - db(tonMax) + 30, 0, 20) / 20; });
    // ---- beat phase: kicks, backbeats and note starts sit on beats; an open hat sits off them
    var bq = [0, 0, 0, 0], q;
    S.forEach(function (s, i) { bq[i % 4] += s.kick + 1.5 * s.snare + 0.7 * s.ton - 1.0 * s.open; });
    var order = [0, 1, 2, 3].sort(function (a, c) { return bq[c] - bq[a]; }), bestQ = order[0], spread = Math.max(1e-9, bq[order[0]] - Math.min.apply(null, bq));
    info.beatPhaseScores = bq.map(r3);
    // low or pitched onsets alone do not show where the beat is (an off-beat bass line reads as on the beat): the beat
    // is known only when there are bright percussive onsets too (snare, hats, a kick's click)
    // each band's presence is relative to its own loudest moment, so a band that is nearly empty (a bass stem's top
    // octaves) is weighed by how loud it gets against the loudest band (full weight within 25 dB, none below 45 dB)
    var mxAll = Math.max(mx.low, mx.mid, mx.high, mx.air), wAir = clamp((db(mx.air) - db(mxAll) + 45) / 20, 0, 1), wHigh = clamp((db(mx.high) - db(mxAll) + 45) / 20, 0, 1);
    var bright = 0; S.forEach(function (s) { bright += (wAir * s.air + wHigh * (s.snare + s.kick * s.hi)) * (1 - s.ton); });   // a pitched onset's brightness is a note's, not a drum's
    info.bandWeights = { air: r3(wAir), high: r3(wHigh) };
    var percOk = bright > 0.05 * S.length;
    var lowSum = 0, airSum = 0, snSum = 0; S.forEach(function (s) { lowSum += s.kick; airSum += s.air; snSum += s.snare; }); info.beatAir = r3(airSum / Math.max(1, S.length)); info.beatSnare = r3(snSum / Math.max(1, S.length));
    info.beatBright = r3(bright / Math.max(1, S.length)); info.beatLow = r3(lowSum / Math.max(1, S.length));
    out.beatKnown = out.tempoKnown && (bq[order[0]] - bq[order[1]]) > 0.25 * spread && percOk;
    if (!out.beatKnown && out.tempoKnown) out.why.push(!percOk ? 'beat phase: no kick or snare to place the beat (pitched onsets alone can sit off the beat)' : 'beat phase: two sixteenths read alike as the beat (' + r3(bq[order[0]]) + ' and ' + r3(bq[order[1]]) + ')');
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
    // contrast of each cue, 0..1: how clearly it picks one beat (the backbeat only picks a pair: 1 and 3, or 2 and 4)
    var prof = new Float64Array(16), profN = new Float64Array(16);
    for (k = 16; k < nS; k++) { var pp = ((k - bestQ) % 16 + 16) % 16; prof[pp] += V[k]; profN[pp]++; }
    for (k = 0; k < 16; k++) prof[k] = profN[k] ? prof[k] / profN[k] : 0;
    var pm = median(Array.prototype.slice.call(prof)), sig = (Math.max.apply(null, prof) - pm) / Math.max(pm, 1e-3);
    var snareSum = 0; beats.forEach(function (kk) { snareSum += S[kk].snare; });
    function top2(v) { var o2 = [0, 1, 2, 3].sort(function (a, c) { return v[c] - v[a]; }); return o2; }
    var votes = [], sc = [0, 0, 0, 0];
    Object.keys(cue).forEach(function (c) {
      var v = cue[c], o2 = top2(v), hi = v[o2[0]], lo = Math.min.apply(null, v), con;
      if (c === 'backbeat') con = snareSum > 0 ? clamp(Math.abs(v[0] - v[1]) / snareSum, 0, 1) : 0;
      else if (c === 'variation') con = clamp(sig / 3, 0, 1) * (hi > lo ? (hi - v[o2[1]]) / (hi - lo) : 0);
      else con = hi > 0 ? (hi - v[o2[1]]) / hi : 0;
      votes.push({ cue: c, pick: o2[0], pair: c === 'backbeat', contrast: r3(con) });
      for (d = 0; d < 4; d++) sc[d] += con * (hi > lo ? (v[d] - lo) / (hi - lo) : 0);
    });
    var dOrder = top2(sc), db1 = dOrder[0], agree = 0, against = 0;
    votes.forEach(function (vt) {
      var ok = vt.pair ? (vt.pick % 2) === (db1 % 2) : vt.pick === db1;
      if (vt.contrast < 0.15) return;
      if (ok) agree += vt.contrast; else against += vt.contrast;
    });
    info.downbeatScores = sc.map(r3); info.downbeatCues = {}; Object.keys(cue).forEach(function (c) { info.downbeatCues[c] = cue[c].map(r3); }); info.cueVotes = votes; info.variationSignificance = r3(sig);
    // known: the cues that are clear agree (contrast summed at least 0.6, a single pair-only cue is not enough) and none
    // that is clear disagrees by more than a third of that
    var single = votes.filter(function (vt) { return vt.contrast >= 0.15 && !vt.pair && vt.pick === db1; }).length;
    var cuesKnown = beats.length >= 8 && agree >= 0.6 && single >= 1 && against <= agree / 3;
    info.downbeatAgree = r3(agree); info.downbeatAgainst = r3(against);
    // counted evidence by beat (pitch changes, drum level jumps; downbeat() below), with a bass stem when given: settled
    // evidence decides; evidence that leans to another beat makes bar 1 not known even when the cues above agree
    var db = db1, dbe = beats.length ? downbeat({ bpm: bpm, offset: S[beats[0]].t }, { mix: m, bass: o.bass || null, drums: o.drums || null }, { F: F }) : null;
    info.downbeatEvidence = dbe ? { beat: dbe.beat, settled: dbe.settled, confidence: dbe.confidence, blocked: dbe.blocked, cues: dbe.evidence } : null;
    if (dbe && dbe.settled) { db = dbe.beat; out.downbeatKnown = out.beatKnown; out.downbeatConfidence = dbe.confidence; }
    else if (dbe && dbe.blocked) { out.downbeatKnown = false; out.downbeatConfidence = dbe.confidence; if (dbe.beat != null) db = dbe.beat; }
    // the cues above decide only when there is too little counted evidence to say anything (a short loop): counted
    // evidence that exists and does not settle (12 or more counts in a cue) leaves bar 1 not known
    else if (dbe && dbe.counted >= 12) { out.downbeatKnown = false; out.downbeatConfidence = dbe.confidence; if (dbe.beat != null) db = dbe.beat; }
    else {
      // with little counted evidence the cues above may decide, but only where some counted evidence (4 or more in a
      // cue) exists and every such cue counts most on the same beat: on a real stem the cues alone claimed a bar 1
      // that the counted evidence (and S1's reading) put a beat later
      var some = dbe ? dbe.cueList.filter(function (c) { return c.total >= 4; }) : [], lean = some.filter(function (c) { return c.counts[db1] < c.counts[c.top]; });
      out.downbeatKnown = out.beatKnown && cuesKnown && some.length > 0 && lean.length === 0;
      if (lean.length && dbe.beat != null) db = dbe.beat;
      out.downbeatConfidence = out.downbeatKnown ? r3(clamp(agree / 2, 0.4, 0.6)) : 0;
      if (cuesKnown && !out.downbeatKnown) out.why.push('bar 1: the cues agree but ' + (some.length ? 'the counted evidence leans elsewhere (' + lean.map(function (c) { return c.name + ' ' + c.counts.join(','); }).join('; ') + ')' : 'there is no counted evidence (pitch changes, drum jumps) to confirm them'));
    }
    if (out.beatKnown && !out.downbeatKnown) out.why.push('bar 1: not settled (' + (dbe && dbe.why.length ? dbe.why.join('; ') : 'cues for ' + r3(agree) + ', against ' + r3(against)) + '); beat ' + (db + 1) + ' of the four read is a guess');
    // offset: the earliest bar start at or after -1/4 beat
    var first = beats[db] != null ? S[beats[db]].t : base + bestQ * sd;
    var off = ((first % BAR) + BAR) % BAR;
    if (off > BAR - 0.25 * P) off -= BAR;
    out.offset = r3(off) === 0 ? 0 : Math.round(off * 10000) / 10000;
    out.bars = Math.max(1, Math.ceil((m.duration - out.offset) / BAR - 0.3));
    // ---- swing: onsets on the two off-beat sixteenths of each beat, late against the hits on the eighth-note off-beats
    // (the third sixteenth, same kind of sound, same onset smear), or against all even sixteenths when those are few.
    // Swing moves both off-beat sixteenths alike; late hits at one place only (a flam, a late percussion hit) are part of
    // the pattern, not swing, and soft attacks read late everywhere, so the reference cancels them.
    var byPos = [[], [], [], []];
    hits.forEach(function (hh) {
      var u = (hh.t - out.offset) / sd, kk = Math.round(u - 0.15), dv = (hh.t - (out.offset + kk * sd)) / sd;
      if (dv < -0.3 || dv > 0.45) return;
      byPos[((kk % 4) + 4) % 4].push(dv);
    });
    var refP = byPos[2].length >= 6 ? byPos[2] : byPos[0].concat(byPos[2]), o1 = byPos[1], o3 = byPos[3];
    info.swingHits = { pos: byPos.map(function (v) { return v.length; }), refMedianMs: refP.length ? Math.round(median(refP) * sd * 10000) / 10 : null,
                       odd1MedianMs: o1.length ? Math.round(median(o1) * sd * 10000) / 10 : null, odd3MedianMs: o3.length ? Math.round(median(o3) * sd * 10000) / 10 : null };
    if (o1.length >= 4 && o3.length >= 4 && refP.length >= 6) {
      var l1 = median(o1) - median(refP), l3 = median(o3) - median(refP);
      if (Math.abs(l1 - l3) > 0.12) out.why.push('swing: the two off-beat sixteenths are late by different amounts (' + Math.round(l1 * sd * 1000) + ' and ' + Math.round(l3 * sd * 1000) + ' ms): read as straight');
      else {
        var late = (l1 * o1.length + l3 * o3.length) / (o1.length + o3.length);
        out.swing = Math.round(clamp(late / 0.33, 0, 1) * 100) / 100;
        out.swingMs = Math.round(late * sd * 10000) / 10;
        if (out.swing < 0.05) out.swing = 0;
        if (out.swing >= 0.85) out.why.push('swing: the off-beat sixteenths sit near a third of the beat (' + Math.round(late * sd * 1000) + ' ms late): a full shuffle, or triplet hits read on a straight grid');
      }
    } else out.why.push('swing: too few hits on both off-beat sixteenths to read (' + o1.length + ' and ' + o3.length + '): read as straight');
    return out;
  }

  // ------------------------------------------------------------ bar 1 from counted evidence by beat
  // downbeat(grid, sources, o) -> {beat, offset, settled, confidence, blocked, evidence: {pitch: [4], drums: [4]}, why}
  //   grid: {bpm, offset} with offset on a beat; sources: {bass, drums, mix} buffers (any; the Importer's forms).
  //   beat: 0..3, the beat after grid.offset that starts the bar; offset: that bar start, the earliest at or after -1/4 beat.
  //   Counted per beat position (mod 4): pitch changes (the bass stem's pitch, median per beat, against the beat
  //   before; without a bass stem, a chroma change of the mix,
  //   2.5 times the file's median change) and drum jumps (a beat 3 dB louder than the same beat a bar
  //   before and 1.5 dB louder than the beat before: a section or a fill ending). A cue is decisive when its top count is
  //   at least 5, 3 more than and twice the second, and 40 % of all its counts. Not settled, the guess is the beat with
  //   the largest summed share of each cue's counts. Settled: the decisive cues agree and no other cue with 12
  //   or more counts leans to another beat (S1's reading of two real stems, 10 December 2026). confidence: 1 - the product
  //   of (second + 1) / (top + 1) over the agreeing cues when settled; at most 0.3 otherwise.
  function downbeat(g, src, o) {
    o = o || {};
    var beat = 60 / g.bpm, out = { beat: null, offset: null, settled: false, blocked: false, confidence: 0, evidence: {}, why: [] }, j;
    function db(x) { return 10 * Math.log(1e-12 + x) / Math.LN10; }
    function posOf(jj) { return ((jj % 4) + 4) % 4; }
    var cues = [];
    var main = src.mix ? (src.mix.x ? src.mix : input(src.mix)) : null;
    // pitch changes
    var bass = src.bass ? (src.bass.x ? src.bass : input(src.bass)) : null;
    if (bass && A.pitch && typeof A.pitch.track === 'function') {
      var tr = A.pitch.track({ data: bass.x, sampleRate: bass.sr }, { maxHz: 500 }), nB = Math.floor((bass.duration - g.offset) / beat), prevN = null, cp = [0, 0, 0, 0];
      for (j = 0; j < nB; j++) {
        var t0 = g.offset + j * beat + 0.03, t1 = g.offset + (j + 0.6) * beat, a0 = Math.max(0, Math.round((t0 - tr.t0) / tr.dt)), a1 = Math.min(tr.midi.length - 1, Math.round((t1 - tr.t0) / tr.dt)), v = [], tot = 0;
        for (var i = a0; i <= a1; i++) { tot++; if (tr.midi[i] === tr.midi[i]) v.push(tr.midi[i]); }
        // the beat's note: the most common semitone among voiced frames, held by at least half of them (a stable note);
        // a change of a whole octave is read as the tracker's octave slip, not a new note
        var hist = {}, bestN = null, bestC = 0;
        v.forEach(function (x) { var r = Math.round(x); hist[r] = (hist[r] || 0) + 1; if (hist[r] > bestC) { bestC = hist[r]; bestN = r; } });
        var nn = v.length >= 0.3 * tot && v.length > 2 && bestC >= 0.5 * v.length ? bestN : null;
        if (nn != null && prevN != null && nn !== prevN && Math.abs(nn - prevN) !== 12) cp[posOf(j)]++;
        if (nn != null) prevN = nn;
      }
      cues.push({ name: 'bass pitch changes', counts: cp });
    } else if (main) {
      var Fm = o.F || frames(main), nM = Math.floor((main.duration - g.offset) / beat), cc = [0, 0, 0, 0], tmax = 0, cs = [], te = [];
      for (j = 0; j < nM; j++) { var tj = g.offset + j * beat; cs.push(chromaMean(Fm, tj + 0.02, tj + beat - 0.02)); te.push(tonalEnergy(Fm, tj, tj + beat)); if (te[j] > tmax) tmax = te[j]; }
      // a change: the chroma distance to the beat before at least 2.5 times the file's median distance (and 0.06)
      var dists = []; for (j = 1; j < nM; j++) dists.push(chromaDist(cs[j], cs[j - 1]));
      var dTh = Math.max(0.06, 2.5 * (median(dists) || 0));
      for (j = 1; j < nM; j++) if (db(te[j]) > db(tmax) - 25 && db(te[j - 1]) > db(tmax) - 25 && dists[j - 1] > dTh) cc[posOf(j)]++;
      cues.push({ name: 'harmonic changes', counts: cc });
    }
    // drum jumps
    var dr = src.drums ? (src.drums.x ? src.drums : input(src.drums)) : main;
    if (dr) {
      var nD = Math.floor((dr.duration - g.offset) / beat), lev = [], cj = [0, 0, 0, 0];
      for (j = 0; j < nD; j++) {
        var s0 = Math.max(0, Math.round((g.offset + j * beat) * dr.sr)), s1 = Math.min(dr.x.length, Math.round((g.offset + (j + 1) * beat) * dr.sr)), e = 0;
        for (var q = s0; q < s1; q++) e += dr.x[q] * dr.x[q];
        lev.push(db(e / Math.max(1, s1 - s0)));
      }
      for (j = 4; j < nD; j++) if (lev[j] - lev[j - 4] > 3 && lev[j] - lev[j - 1] > 1.5) cj[posOf(j)]++;
      cues.push({ name: 'drum jumps', counts: cj });
    }
    // the guess when nothing settles: each cue's counts as shares of its own total, summed
    function guess() { var sh = [0, 0, 0, 0], any = false; cues.forEach(function (c) { if (c.total > 0) { any = true; for (var d = 0; d < 4; d++) sh[d] += c.counts[d] / c.total; } }); if (!any) return null; var bi = 0; for (var d = 1; d < 4; d++) if (sh[d] > sh[bi]) bi = d; return bi; }
    var picks = [], conf = 1, blocked = false;
    out.counted = Math.max.apply(null, cues.map(function (c) { return c.counts[0] + c.counts[1] + c.counts[2] + c.counts[3]; }).concat([0]));
    cues.forEach(function (c) {
      var ord = [0, 1, 2, 3].sort(function (x, y) { return c.counts[y] - c.counts[x]; }), a = c.counts[ord[0]], b = c.counts[ord[1]], T = c.counts[0] + c.counts[1] + c.counts[2] + c.counts[3];
      c.top = ord[0]; c.total = T; c.decisive = a >= 5 && a - b >= 3 && a >= 2 * b && a >= 0.4 * T; c.ratio = (b + 1) / (a + 1);
      out.evidence[c.name] = c.counts.slice();
      if (c.decisive) picks.push(c);
    });
    if (!picks.length) { out.why.push('no cue counts clearly more on one beat (' + cues.map(function (c) { return c.name + ' ' + c.counts.join(','); }).join('; ') + ')'); out.beat = guess(); out.confidence = 0; }
    else {
      var pick = picks[0].top, agreeAll = picks.every(function (c) { return c.top === pick; });
      if (!agreeAll) { out.why.push('decisive cues point to different beats (' + picks.map(function (c) { return c.name + ' beat ' + (c.top + 1); }).join(', ') + ')'); blocked = true; }
      cues.forEach(function (c) { if (!c.decisive && c.total >= 12 && c.top !== pick && c.counts[c.top] > c.counts[pick]) { blocked = true; out.why.push(c.name + ' lean to beat ' + (c.top + 1) + ' (' + c.counts.join(',') + '), not beat ' + (pick + 1)); } });
      picks.forEach(function (c) { if (c.top === pick) conf *= c.ratio; });
      out.beat = pick; out.blocked = blocked; out.settled = !blocked;
      out.confidence = r3(blocked ? Math.min(0.3, 0.5 * (1 - conf)) : 1 - conf);
    }
    out.cueList = cues.map(function (c) { return { name: c.name, counts: c.counts.slice(), total: c.total, top: c.top }; });
    if (out.beat != null) { var BAR = 4 * beat, off = (((g.offset + out.beat * beat) % BAR) + BAR) % BAR; if (off > BAR - 0.25 * beat) off -= BAR; out.offset = Math.round(off * 10000) / 10000; }
    return out;
  }

  A.grid = { read: read, downbeat: downbeat, frames: frames, cellTime: cellTime, input: input, fft: fft, riseAt: riseAt, meanAt: meanAt, chromaMean: chromaMean };
})();
