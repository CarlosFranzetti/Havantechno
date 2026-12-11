/* ReCut app engine - importer.js (D1, Dubplate Crew)
 * Global `Importer`: reads tempo, drum steps and mono note lines out of audio, and builds track definitions from an
 * analysis (BRIEF "Frozen interface"). Pure JavaScript: runs in Node and in the page, needs no AudioContext.
 *
 *   Importer.tempo(buffer) -> {bpm, confidence, offset, downbeatConfidence, peakRatio}
 *   Importer.steps(buffer, {bpm, offset, bars}) -> {bars, cells, stats}       // onsets to sixteenths with velocity
 *   Importer.notes(buffer, {bpm, offset, bars}) -> {bars, cells, stats}       // mono pitch track: note, len, slide, acc
 *   Importer.build(analysis, {buffers, existing, spans, whole}) -> {tracks, sections, bars, spans, notes}
 *     whole: {drums: the whole drums stem}: its kick, snare and hats tracks take their steps from Analysis.drumSteps
 *     (ruling 20; Importer.steps on each band otherwise, and its count is kept in pattern.stats.importer); notes: lines
 *     for the report's unverified list (which reader read the drums, and how many steps of each piece)
 *   Importer.withGrid(tempo, gridRead, {from: 'drums' | 'mix'}) -> tempo with swing, shuffled, beatKnown, downbeatKnown,
 *     barOneSettled (M1's grid rules; ruling 21: a full shuffle is kept when it is read from the drums stem)
 *   Importer.loudness(buffer, {start, end}) -> {lufs, measure, blocks}        // ITU-R BS.1770-4 integrated loudness
 *   Importer.fold(variant, {agree, maxBars, kind}) -> {bars, cells, agreement} | null
 *
 * A buffer is an AudioBuffer (getChannelData, sampleRate), or {L, R, sr}, or {data, sampleRate}.
 * Offsets are in seconds of the buffer: the time of bar 1 beat 1. Everything read here is a first pass from audio:
 * stats and confidences say how much of it held together, they are not a measure of correctness (see
 * tools/importer-check.js --truth for that).
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var STEPS = 16;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function has(o, k) { return o != null && Object.prototype.hasOwnProperty.call(o, k); }
  function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
  function median(a) { var b = Array.prototype.slice.call(a).filter(function (x) { return x === x; }).sort(function (p, q) { return p - q; }), n = b.length; return n ? (n % 2 ? b[(n - 1) / 2] : 0.5 * (b[n / 2 - 1] + b[n / 2])) : NaN; }
  function pct(a, p) { var b = Array.prototype.slice.call(a).sort(function (x, y) { return x - y; }); return b.length ? b[Math.min(b.length - 1, Math.floor(p * b.length))] : 0; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function r3(x) { return Math.round(x * 1000) / 1000; }

  // ------------------------------------------------------------------ input
  // -> {x: mono Float32Array, L, R, sr, duration}
  function input(b) {
    if (!b) throw new Error('Importer: no audio');
    var L, R = null, sr;
    if (typeof b.getChannelData === 'function') { L = b.getChannelData(0); R = b.numberOfChannels > 1 ? b.getChannelData(1) : null; sr = b.sampleRate; }
    else if (b.L) { L = b.L; R = b.R || null; sr = b.sr || b.sampleRate; }
    else if (b.data) { L = b.data; sr = b.sampleRate || b.sr; }
    else throw new Error('Importer: unsupported audio input');
    if (!(sr > 0)) throw new Error('Importer: no sample rate');
    var x = L;
    if (R) { x = new Float32Array(L.length); for (var i = 0; i < L.length; i++) x[i] = 0.5 * (L[i] + R[i]); }
    return { x: x, L: L, R: R, sr: sr, duration: L.length / sr };
  }
  function peakAbs(x) { var p = 0; for (var i = 0; i < x.length; i++) { var a = x[i] < 0 ? -x[i] : x[i]; if (a > p) p = a; } return p; }
  // halve the rate by averaging pairs (enough for onset envelopes, which only look below a few kHz in effect)
  function halve(x) { var n = x.length >> 1, y = new Float32Array(n); for (var i = 0; i < n; i++) y[i] = 0.5 * (x[2 * i] + x[2 * i + 1]); return y; }

  // ------------------------------------------------------------------ FFT (radix 2, in place)
  var TABLES = {};
  function tables(n) {
    if (TABLES[n]) return TABLES[n];
    var cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n), bits = Math.round(Math.log(n) / Math.LN2), i;
    for (i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
    for (i = 0; i < n; i++) { var r = 0, v = i; for (var b = 0; b < bits; b++) { r = (r << 1) | (v & 1); v >>= 1; } rev[i] = r; }
    return (TABLES[n] = { cos: cos, sin: sin, rev: rev });
  }
  function fft(re, im) {
    var n = re.length, T = tables(n), i, j, k, size, half, step, t;
    for (i = 0; i < n; i++) { j = T.rev[i]; if (j > i) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (size = 2; size <= n; size <<= 1) {
      half = size >> 1; step = n / size;
      for (i = 0; i < n; i += size) for (j = i, k = 0; j < i + half; j++, k += step) {
        var tr = re[j + half] * T.cos[k] - im[j + half] * T.sin[k], ti = re[j + half] * T.sin[k] + im[j + half] * T.cos[k];
        re[j + half] = re[j] - tr; im[j + half] = im[j] - ti; re[j] += tr; im[j] += ti;
      }
    }
  }
  function hann(n) { var w = new Float64Array(n); for (var i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n); return w; }

  // spectral flux on log magnitudes (half-wave rectified). Frame f is centred at f*hop/sr seconds.
  // o.low: also a flux restricted to bins under o.low Hz. Input is normalised to its peak first.
  function flux(x, sr, N, hop, o) {
    o = o || {};
    var nF = x.length >= N ? Math.floor(x.length / hop) + 1 : 0, w = hann(N), half = N / 2 + 1, h2 = N / 2, len = x.length;
    var env = new Float32Array(nF), low = o.low ? new Float32Array(nF) : null, lowBin = o.low ? Math.max(1, Math.round(o.low * N / sr)) : 0;
    var re = new Float64Array(N), im = new Float64Array(N), prev = new Float64Array(half), cur = new Float64Array(half);
    var pk = peakAbs(x) || 1, g = 1 / pk, i, f;
    for (f = 0; f < nF; f++) {
      var s = f * hop - h2;                                   // frames are centred on f*hop (zeros before the start)
      for (i = 0; i < N; i++) { var j = s + i; re[i] = (j >= 0 && j < len ? x[j] : 0) * g * w[i]; im[i] = 0; }
      fft(re, im);
      var sum = 0, sl = 0;
      for (i = 0; i < half; i++) {
        var m = Math.log(1 + 100 * Math.sqrt(re[i] * re[i] + im[i] * im[i]));
        cur[i] = m;
        var d = m - prev[i];
        if (d > 0) { sum += d; if (i < lowBin) sl += d; }          // frame 0 against silence: a hit at the very start counts
      }
      env[f] = sum; if (low) low[f] = sl;
      var tmp = prev; prev = cur; cur = tmp;
    }
    return { env: env, low: low, hop: hop, N: N, sr: sr, t0: 0, dt: hop / sr };
  }
  function movingMean(e, half) {
    var n = e.length, out = new Float32Array(n), s = 0, a = 0, b = -1, i;
    for (i = 0; i < n; i++) {
      var lo = Math.max(0, i - half), hi = Math.min(n - 1, i + half);
      while (b < hi) s += e[++b];
      while (a < lo) s -= e[a++];
      out[i] = s / (hi - lo + 1);
    }
    return out;
  }

  // the rise of a hit near t (seconds): an rms envelope in 0.5 ms blocks over [t - before, t + after]; from the loudest
  // block, walk back while the envelope stays over 30 % of the way up from the level at the window's start. Walking
  // back from the peak keeps the noise of an earlier hit's tail from triggering it early.
  function refineOnset(x, sr, t, before, after) {
    var r1 = riseIn(x, sr, t, before, after, false), r2 = riseIn(x, sr, t, before, after, true);
    // the signal or its first difference, whichever rises more clearly (a hat over a kick's tail rises in the second)
    var r = !r1 ? r2 : !r2 ? r1 : (r2.ratio > r1.ratio * 1.5 ? r2 : r1);
    return r ? r.t : t;
  }
  function riseIn(x, sr, t, before, after, diff) {
    var a = Math.max(1, Math.round((t - before) * sr)), b = Math.min(x.length, Math.round((t + after) * sr)), w = Math.max(4, Math.round(0.0005 * sr));
    var nb = Math.floor((b - a) / w);
    if (nb < 4) return null;
    var e = new Float64Array(nb), k, i, kp = 0, v;
    for (k = 0; k < nb; k++) { var s2 = 0; for (i = a + k * w; i < a + (k + 1) * w; i++) { v = diff ? x[i] - x[i - 1] : x[i]; s2 += v * v; } e[k] = Math.sqrt(s2 / w); if (e[k] > e[kp]) kp = k; }
    var nb0 = Math.max(1, Math.min(kp, Math.round(0.004 * sr / w))), base = Infinity;
    for (k = 0; k < nb0; k++) base = Math.min(base, e[k]);
    if (!(e[kp] > base * 1.2)) return null;
    var th = base + 0.3 * (e[kp] - base);
    for (k = kp; k > 0 && e[k - 1] >= th; k--) {}
    var thA = th * 1.2, at = (a + k * w) / sr;
    for (i = a + Math.max(0, k - 1) * w; i < a + (k + 1) * w; i++) { v = diff ? x[i] - x[i - 1] : x[i]; if ((v < 0 ? -v : v) >= thA) { at = i / sr; break; } }
    return { t: at, ratio: e[kp] / Math.max(base, 1e-9) };
  }

  // onsets: flux peaks over an adaptive threshold, refined in time, with each hit's peak level.
  // -> [{t, strength, peak}] sorted by time
  function onsets(m, o) {
    o = o || {};
    var x = m.x, sr = m.sr, xs = sr > 32000 ? halve(x) : x, fsr = sr > 32000 ? sr / 2 : sr, N = 512, hop = 128, F = flux(xs, fsr, N, hop), e = F.env, n = e.length;
    if (!n) return [];
    var mean = movingMean(e, Math.max(2, Math.round(0.15 / F.dt))), pmax = 0, i;
    // the floor's reference is the largest frame away from the file's two ends. A frame that holds the start or the end
    // of the audio sees a cut edge (the signal against the zeros past it), which spreads over every bin: on a mix's kick
    // band cut from a whole track it read about 40 times a kick, and a floor of 0.08 of it let two frames through
    // (Studio Crew S1 and D1, 10 December). The end frames still count as candidates. Inside the file one frame cannot
    // set it either (a dropout to digital silence and back makes the same edges): the reference is at most 4 times the
    // 98th percentile frame. On a track with a hit a beat, hits fill about 3 % of the frames, so the 98th percentile
    // sits at an ordinary hit and the cap only bites on an outlier over 4 of them.
    var edge = Math.ceil(N / (2 * hop)) + 1, a0 = n > 4 * edge ? edge : 0, a1 = n > 4 * edge ? n - edge : n;
    for (i = a0; i < a1; i++) if (e[i] > pmax) pmax = e[i];
    var srt = Array.prototype.slice.call(e, a0, a1).sort(function (p, q) { return p - q; }), p98 = srt[Math.min(srt.length - 1, Math.floor(0.98 * srt.length))] || 0;
    if (p98 > 0 && pmax > 4 * p98) pmax = 4 * p98;
    var floor = (o.floor == null ? 0.08 : o.floor) * pmax, near = Math.max(1, Math.round(0.02 / F.dt)), out = [], minGap = o.minGap || 0.03;
    for (i = 0; i < n - 1; i++) {
      if (e[i] < floor || e[i] < mean[i] * 1.4) continue;
      var isMax = true;
      for (var k = Math.max(0, i - near); k <= Math.min(n - 1, i + near); k++) if (e[k] > e[i] || (e[k] === e[i] && k < i)) { isMax = false; break; }
      if (!isMax) continue;
      var tc = i * F.dt + F.t0, t = refineOnset(x, sr, tc, 0.008, 0.010);   // the flux peak of a centred frame sits within a few ms of the hit
      // a new hit raises the level: a flux peak inside a ringing hit (a kick's sweep) does not
      // (checked on the signal and on its first difference, which a hat over a kick's tail raises and a sweep does not)
      var after = rmsAt(x, sr, t, t + 0.025), before = rmsAt(x, sr, t - 0.027, t - 0.002);   // 25 ms: a period of a low note
      if (before > 1e-5 && after < 1.3 * before && diffRms(x, sr, t, t + 0.025) < 1.6 * diffRms(x, sr, t - 0.027, t - 0.002)) continue;
      if (out.length && t - out[out.length - 1].t < minGap) { if (e[i] > out[out.length - 1].strength) out.pop(); else continue; }
      out.push({ t: t, strength: e[i] });
    }
    var pkw = Math.round(0.04 * sr);
    out.forEach(function (h) {
      var a = Math.round(h.t * sr), p = 0;
      for (var j = a; j < Math.min(x.length, a + pkw); j++) { var v = x[j] < 0 ? -x[j] : x[j]; if (v > p) p = v; }
      h.peak = p;
    });
    var top = 0; out.forEach(function (h) { if (h.peak > top) top = h.peak; });
    var minPeak = (o.minPeak == null ? 0.06 : o.minPeak) * top;
    return out.filter(function (h) { return h.peak >= minPeak; });
  }

  // ------------------------------------------------------------------ tempo
  var MIN_BPM = 60, MAX_BPM = 200;
  function foldScore(e, dt, t0, P, bins) {
    var h = new Float64Array(bins), tot = 0, i;
    for (i = 0; i < e.length; i++) {
      var ph = ((i * dt + t0) / P) % 1, b = Math.floor(ph * bins);
      h[b] += e[i]; tot += e[i];
    }
    var best = -1, bi = 0;
    for (i = 0; i < bins; i++) {
      var v = h[i] + 0.5 * (h[(i + bins - 1) % bins] + h[(i + 1) % bins]);
      if (v > best) { best = v; bi = i; }
    }
    return { score: tot > 0 ? best / tot : 0, bin: bi, hist: h, total: tot };
  }
  function tempo(buffer, o) {
    o = o || {};
    var m = input(buffer), x = m.x, sr = m.sr;
    if (sr >= 32000) { x = halve(x); sr = sr / 2; }
    var F = flux(x, sr, 1024, 256, { low: 150 }), n = F.env.length, dt = F.dt, i;
    var none = { bpm: 120, confidence: 0, offset: 0, downbeatConfidence: 0, peakRatio: 0, why: 'too little audio to read a tempo' };
    if (n * dt < 4) return none;
    var mm = movingMean(F.env, Math.round(0.5 / dt)), e = new Float32Array(n), any = 0;
    for (i = 0; i < n; i++) { e[i] = Math.max(0, F.env[i] - mm[i]); any += e[i]; }
    if (!(any > 0)) { none.why = 'no onsets'; return none; }
    // autocorrelation over the beat lags, with support at two and four beats
    var maxLag = Math.min(n - 2, Math.ceil(4 * 60 / MIN_BPM / dt) + 2), ac = new Float64Array(maxLag + 1), L;
    for (L = 1; L <= maxLag; L++) { var s = 0; for (i = 0; i + L < n; i++) s += e[i] * e[i + L]; ac[L] = s / (n - L); }
    function acAt(l) { if (l >= maxLag) return 0; var a = Math.floor(l), f = l - a; return ac[a] * (1 - f) + ac[a + 1] * f; }
    var best = -1, b0 = 120;
    for (var bpm = MIN_BPM; bpm <= MAX_BPM; bpm += 0.25) {
      var l = 60 / bpm / dt, sc = acAt(l) + 0.5 * acAt(2 * l) + 0.25 * acAt(3 * l) + 0.25 * acAt(4 * l);
      var oc = Math.log(bpm / 120) / Math.LN2, prior = Math.exp(-0.5 * oc * oc);
      sc *= prior;
      if (sc > best) { best = sc; b0 = bpm; }
    }
    // refine by folding the whole envelope on the beat period (96 phase bins): the sharpest fold wins
    var BINS = 96;
    function search(lo, hi, stepB) {
      var bb = lo, bs = -1, bf = null;
      for (var b = lo; b <= hi + 1e-9; b += stepB) { var f = foldScore(e, dt, F.t0, 60 / b, BINS); if (f.score > bs) { bs = f.score; bb = b; bf = f; } }
      return { bpm: bb, fold: bf };
    }
    var r1 = search(b0 - 1.5, b0 + 1.5, 0.01), r2_ = search(r1.bpm - 0.012, r1.bpm + 0.012, 0.001), bpmF = r2_.bpm, fold = r2_.fold;
    var P = 60 / bpmF, sd = P / 4, meanBin = fold.total / BINS, peakRatio = meanBin > 0 ? (fold.score * fold.total) / (2 * meanBin) : 0;
    // phase from the fold, then tempo and phase fitted to the refined onset times (least squares of onset time
    // against its sixteenth index, twice), so the grid lands within a millisecond or two on clean material
    var phase = (fold.bin + 0.5) / BINS * P;                               // frame centres are already in F.t0
    var hits = onsets(m, { floor: 0.1 }), hitsT = hits, hitsTop = 0, latency = 0, fitN = 0, fitRms = null;
    hits.forEach(function (h) { if (h.peak > hitsTop) hitsTop = h.peak; });
    var strong = hits.filter(function (h) { return h.peak >= 0.15 * hitsTop; });
    // the fold's peak can be an off-beat (hats): the beat is the sixteenth of the four whose hits carry the most
    // low-frequency energy (kicks; under about 150 Hz, two one-pole lowpasses)
    // plus half the weight of mid-band (150 Hz to 4 kHz: snares, claps) energy, the backbeat that sits on beats too
    var lp = lowpass2(m.x, m.sr, 150), lp4 = lowpass2(m.x, m.sr, 4000), mid = new Float32Array(lp.length), lowAt = [0, 0, 0, 0], midAt = [0, 0, 0, 0], q;
    for (i = 0; i < mid.length; i++) mid[i] = lp4[i] - lp[i];
    strong.forEach(function (h) { var u = Math.round((h.t - phase) / sd), k = ((u % 4) + 4) % 4; h.low = rmsAt(lp, m.sr, h.t, h.t + 0.08); h.mid = rmsAt(mid, m.sr, h.t, h.t + 0.08); lowAt[k] += h.low; midAt[k] += h.mid; });
    var lM = Math.max.apply(null, lowAt) || 1, mM = Math.max.apply(null, midAt) || 1, qs = [0, 1, 2, 3].map(function (k) { return lowAt[k] / lM + 0.5 * midAt[k] / mM; });
    strong.forEach(function (h) { h.kick = h.low * h.low / Math.max(1e-9, h.low + h.mid); });   // low energy, weighted by how much of the hit is low
    var bestQ = 0; for (q = 1; q < 4; q++) if (qs[q] > qs[bestQ] * 1.02) bestQ = q;
    // the start prior: music usually starts on a beat. The sixteenth of the first strong hit stays the beat unless
    // another reads clearly more like one (1.6 times)
    var firstHit = null; for (i = 0; i < strong.length; i++) if (strong[i].peak >= 0.3 * hitsTop) { firstHit = strong[i]; break; }
    if (firstHit) { var fq = ((Math.round((firstHit.t - phase) / sd) % 4) + 4) % 4; if (qs[bestQ] < 1.6 * qs[fq]) bestQ = fq; }
    phase += bestQ * sd;
    function pairs(sdv, ph, tol) { var out = []; strong.forEach(function (h) { var u = (h.t - ph) / sdv, k = Math.round(u); if (Math.abs(u - k) < tol && k % 2 === 0) out.push([k, h.t]); }); return out; }   // even sixteenths: swing moves the odd ones
    function fit(pp, fixedSd) {
      var n2 = pp.length, sk = 0, st = 0, skk = 0, skt = 0, j;
      for (j = 0; j < n2; j++) { sk += pp[j][0]; st += pp[j][1]; skk += pp[j][0] * pp[j][0]; skt += pp[j][0] * pp[j][1]; }
      var slope = fixedSd || ((n2 * skt - sk * st) / (n2 * skk - sk * sk)), icp = (st - slope * sk) / n2, e2 = 0;
      for (j = 0; j < n2; j++) { var r = pp[j][1] - (icp + slope * pp[j][0]); e2 += r * r; }
      return { sd: slope, phase: icp, rms: Math.sqrt(e2 / n2) };
    }
    var phase0 = phase;
    for (var it = 0; it < 3; it++) {
      var pp = pairs(sd, phase, it ? 0.2 : 0.3), ks = {};
      pp.forEach(function (q) { ks[q[0]] = 1; });
      if (pp.length < 8 || Object.keys(ks).length < 4) break;
      var fr = fit(pp);
      if (!(fr.sd > 15 / MAX_BPM / 2 && fr.sd < 15 / MIN_BPM * 2) || Math.abs(fr.sd / sd - 1) > 0.02) break;
      sd = fr.sd; phase = fr.phase; fitN = pp.length; fitRms = fr.rms;
    }
    bpmF = 15 / sd;
    var near = Math.round(bpmF);
    if (Math.abs(near - bpmF) <= 0.05 && fitN) {
      var fi = fit(pairs(15 / near, phase, 0.2), 15 / near);
      if (fi.rms <= Math.max(0.002, 1.15 * fitRms)) { bpmF = near; sd = 15 / near; phase = fi.phase; fitRms = fi.rms; }
    } else if (Math.abs(near - bpmF) <= 0.05 && !fitN) bpmF = near;
    P = 4 * sd;
    phase = ((phase % P) + P) % P;
    latency = phase - phase0;
    // downbeat: the beat of four whose hits carry the most kick: low-band energy weighted by its share of the hit (a
    // kick alone scores more than a kick under a clap), read on the refined hits (a frame flux misses a kick that follows another kick a sixteenth before);
    // when two beats read within 0.1, the one the music starts on
    var sums = [0, 0, 0, 0], mids = [0, 0, 0, 0], bar = 4 * P, nBeats = Math.floor((m.duration - phase) / P);
    // read at the grid's beat times, not at detected hits (a kick right after another can go undetected)
    for (var bt = 0; bt < nBeats; bt++) {
      var tb = phase + bt * P, lo = rmsAt(lp, m.sr, tb, tb + 0.08), mi = rmsAt(mid, m.sr, tb, tb + 0.08);
      sums[bt % 4] += lo * lo / Math.max(1e-9, lo + mi); mids[bt % 4] += mi;
    }
    var lmax = Math.max.apply(null, sums) || 1, score = [0, 1, 2, 3].map(function (k) { return sums[k] / lmax; });
    var first0 = 0; for (i = 0; i < hitsT.length; i++) if (hitsT[i].peak >= 0.3 * hitsTop) { first0 = hitsT[i].t; break; }
    var startBeat = ((Math.round((first0 - phase) / P) % 4) + 4) % 4;
    var order = [0, 1, 2, 3].sort(function (a, b) { return score[b] - score[a]; }), db = order[0], gap = score[order[0]] - score[order[1]];
    // the same start prior for the downbeat: the beat the music starts on, unless another carries clearly more kick
    if (score[order[0]] - score[startBeat] < 0.5) db = startBeat;
    var dbConf = db === order[0] ? clamp(gap * 2, 0, 1) : 0;                // 0 when the start prior decided
    var off = phase + db * P;
    off = (((off + 0.25 * P) % bar) + bar) % bar - 0.25 * P;               // a hit right at the start is bar 1
    var first = hits.length ? hits[0].t : 0;
    while (off < first - 0.25 * P) off += bar;
    var conf = clamp((peakRatio - 1.5) / 6, 0, 1);
    return { bpm: Math.round(bpmF * 1000) / 1000, confidence: r2(conf), offset: Math.round(off * 10000) / 10000, downbeatConfidence: r2(dbConf), peakRatio: r2(peakRatio),
             beatPhase: r3(phase), latencyMs: Math.round(latency * 10000) / 10, firstOnset: r3(first), gridRmsMs: fitRms == null ? null : Math.round(fitRms * 10000) / 10, gridHits: fitN };
  }

  // ------------------------------------------------------------------ grid helpers
  // whole bars from the offset to the end; a last part bar counts when it holds more than 0.3 of a bar (not a tail)
  function barsFor(dur, off, bpm) { return Math.max(1, Math.ceil((dur - off) / (240 / bpm) - 0.3)); }
  function gridOf(m, o) {
    o = o || {};
    var bpm = o.bpm > 0 ? o.bpm : 120, off = typeof o.offset === 'number' ? o.offset : 0, sd = 15 / bpm;
    var bars = o.bars > 0 ? (o.bars | 0) : barsFor(m.duration, off, bpm);
    return { bpm: bpm, offset: off, sd: sd, bars: bars, n: bars * STEPS };
  }
  function emptyCells(n) { var c = []; for (var i = 0; i < n; i++) c.push(null); return c; }

  // ------------------------------------------------------------------ steps
  function steps(buffer, o) {
    o = o || {};
    var m = input(buffer), g = gridOf(m, o), cells = emptyCells(g.n), hits = onsets(m, o), top = 0, offGrid = 0, outside = 0, collisions = 0;
    hits.forEach(function (h) { if (h.peak > top) top = h.peak; });
    var tol = o.tolerance == null ? 0.4 : o.tolerance;
    hits.forEach(function (h) {
      var u = (h.t - g.offset) / g.sd, k = Math.round(u);
      if (k < 0 || k >= g.n) { outside++; return; }
      if (Math.abs(u - k) > tol) { offGrid++; return; }
      var vel = top > 0 ? clamp(Math.round(h.peak / top * 20) / 20, 0.05, 1) : 0.85;
      if (cells[k]) { collisions++; if (cells[k].vel >= vel) return; }
      cells[k] = { vel: vel };
    });
    var kept = cells.filter(Boolean).length;
    return { bars: g.bars, cells: cells, stats: { onsets: hits.length, kept: kept, offGrid: offGrid, outside: outside, collisions: collisions, onGrid: hits.length ? r2((hits.length - offGrid - outside) / Math.max(1, hits.length - outside)) : 0 } };
  }

  // ------------------------------------------------------------------ notes
  function lowpassDecimate(x, sr, target) {
    var d = Math.max(1, Math.round(sr / target));
    if (d === 1) return { y: x, sr: sr };
    var taps = 8 * d + 1, h = new Float64Array(taps), fc = 0.45 / d, s = 0, i, k;
    for (i = 0; i < taps; i++) { var u = i - (taps - 1) / 2, sinc = u === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * u) / (Math.PI * u); h[i] = sinc * (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (taps - 1))); s += h[i]; }
    for (i = 0; i < taps; i++) h[i] /= s;
    var n = Math.floor(x.length / d), y = new Float32Array(n), half = (taps - 1) / 2;
    for (i = 0; i < n; i++) {
      var c = i * d, acc = 0;
      for (k = 0; k < taps; k++) { var j = c + k - half; if (j >= 0 && j < x.length) acc += h[k] * x[j]; }
      y[i] = acc;
    }
    return { y: y, sr: sr / d };
  }
  // YIN at sample c of y: {hz, clarity} or null
  function yin(y, sr, c, W, minHz, maxHz, th) {
    var maxT = Math.floor(sr / minHz), minT = Math.max(2, Math.floor(sr / maxHz)), a = Math.round(c - (W + maxT) / 2);
    if (a < 0 || a + W + maxT + 1 >= y.length) return null;
    var d = new Float64Array(maxT + 2), t, j, run = 0, best = -1, e0 = 0;
    for (j = 0; j < W; j++) e0 += y[a + j] * y[a + j];
    if (e0 < 1e-10) return null;
    var cm = new Float64Array(maxT + 2); cm[0] = 1;
    for (t = 1; t <= maxT + 1; t++) {
      var s = 0;
      for (j = 0; j < W; j++) { var q = y[a + j] - y[a + j + t]; s += q * q; }
      d[t] = s; run += s; cm[t] = run > 0 ? s * t / run : 1;
    }
    for (t = minT; t <= maxT; t++) if (cm[t] < th) { while (t + 1 <= maxT && cm[t + 1] < cm[t]) t++; best = t; break; }
    if (best < 0) {
      var mv = Infinity; for (t = minT; t <= maxT; t++) if (cm[t] < mv) { mv = cm[t]; best = t; }
      if (mv > 0.35) return null;
    }
    var x0 = cm[best - 1], x1 = cm[best], x2 = cm[best + 1], den = x0 - 2 * x1 + x2, sh = den !== 0 ? 0.5 * (x0 - x2) / den : 0;
    var tau = best + clamp(sh, -1, 1);
    return { hz: sr / tau, clarity: clamp(1 - x1, 0, 1) };
  }
  function lowpass2(x, sr, hz) {
    var a = 1 - Math.exp(-2 * Math.PI * hz / sr), y = new Float32Array(x.length), s1 = 0, s2 = 0;
    for (var i = 0; i < x.length; i++) { s1 += a * (x[i] - s1); s2 += a * (s1 - s2); y[i] = s2; }
    return y;
  }
  function peakAt(x, sr, t) { var a = Math.max(0, Math.round(t * sr)), b = Math.min(x.length, a + Math.round(0.04 * sr)), p = 0; for (var i = a; i < b; i++) { var v = x[i] < 0 ? -x[i] : x[i]; if (v > p) p = v; } return p; }
  function diffRms(x, sr, t0, t1) { var a = Math.max(1, Math.round(t0 * sr)), b = Math.min(x.length, Math.round(t1 * sr)), s = 0; for (var i = a; i < b; i++) { var d = x[i] - x[i - 1]; s += d * d; } return b > a ? Math.sqrt(s / (b - a)) : 0; }
  function rmsAt(x, sr, t0, t1) { var a = Math.max(0, Math.round(t0 * sr)), b = Math.min(x.length, Math.round(t1 * sr)), s = 0; for (var i = a; i < b; i++) s += x[i] * x[i]; return b > a ? Math.sqrt(s / (b - a)) : 0; }
  function notes(buffer, o) {
    o = o || {};
    var m = input(buffer), g = gridOf(m, o), sd = g.sd, cells = emptyCells(g.n), i, s;
    var lp = lowpassDecimate(m.x, m.sr, 11025), y = lp.y, ysr = lp.sr, W = Math.round(0.046 * ysr), minHz = o.minHz || 30, maxHz = o.maxHz || 1500;
    var hits = onsets(m, { floor: 0.06, minPeak: 0.03 }), onsetAt = new Array(g.n), onsetStr = new Float32Array(g.n);
    hits.forEach(function (h) {
      var u = (h.t - g.offset) / sd, k = Math.round(u);
      if (k >= 0 && k < g.n && Math.abs(u - k) <= 0.35) { onsetAt[k] = true; onsetStr[k] = Math.max(onsetStr[k], h.strength); }
    });
    var info = [], lv = [];
    for (s = 0; s < g.n; s++) {
      var ts = g.offset + s * sd;
      var early = rmsAt(m.x, m.sr, ts + 0.05 * sd, ts + 0.45 * sd), late = rmsAt(m.x, m.sr, ts + 0.55 * sd, ts + 0.95 * sd);
      // pitch at 0.25, 0.45 and 0.75 of the step, each with the level around it
      var pts = [0.25, 0.45, 0.75].map(function (f) { var tc = ts + f * sd; return { p: yin(y, ysr, tc * ysr, W, minHz, maxHz, 0.15), lv: rmsAt(m.x, m.sr, tc - 0.1 * sd, tc + 0.1 * sd) }; });
      info.push({ early: early, late: late, pts: pts, p1: pts[0].p || pts[1].p }); lv.push(early);
    }
    var ref = pct(lv, 0.9), gate = (o.gate == null ? 0.1 : o.gate) * ref;
    function midiOf(p) { return p ? 69 + 12 * Math.log(p.hz / 440) / Math.LN2 : null; }
    var cur = null, noteLv = [], made = [], slides = 0;
    for (s = 0; s < g.n; s++) {
      var I = info[s], m1 = midiOf(I.p1), mp = null, q;
      // the pitch the note settles on: the latest reading in the step that still sounds (after a glide), else the first
      for (q = 2; q >= 0; q--) if (I.pts[q].p && I.pts[q].lv > 0.35 * I.early) { mp = midiOf(I.pts[q].p); break; }
      if (mp == null) mp = m1;
      var voiced = I.early > gate && mp != null;
      if (!voiced) { cur = null; continue; }
      var note = Math.round(mp), startPitch = m1 != null ? Math.round(m1) : note;
      var isNew = !cur || onsetAt[s] || note !== cur.note || startPitch !== cur.note;
      if (!isNew) { cur.cell.len++; continue; }
      var slide = !!cur && !onsetAt[s] && (note !== cur.note);
      if (slide) { cur.cell.slide = true; slides++; }
      var cell = { note: note, len: 1, vel: 0.85 };
      cells[s] = cell; made.push({ step: s, cell: cell, level: I.early });
      noteLv.push(I.early);
      cur = { note: note, cell: cell };
    }
    var med = median(noteLv), acc = 0;
    if (made.length >= 4) made.forEach(function (n) { if (n.level > 1.4 * med) { n.cell.acc = true; acc++; } });
    return { bars: g.bars, cells: cells, stats: { notes: made.length, slides: slides, accents: acc, onsets: hits.length, voicedSteps: info.filter(function (I) { return I.early > gate; }).length } };
  }

  // ------------------------------------------------------------------ fold a long pattern to its shortest repeat
  function cellKey(c, kind) { return c ? (kind === 'melody' ? 'n' + c.note : 'x') : '.'; }
  function fold(v, o) {
    o = o || {};
    var agree = o.agree == null ? 0.9 : o.agree, maxBars = o.maxBars || 16, kind = o.kind || 'drum', lens = [1, 2, 4, 8, 16];
    // bars after the last hit (the end of the file, a fade) do not count against a repeat
    var lastBar = -1; for (var z = v.cells.length - 1; z >= 0; z--) if (v.cells[z]) { lastBar = Math.floor(z / STEPS); break; }
    if (lastBar >= 0 && lastBar + 1 < v.bars) v = { bars: lastBar + 1, cells: v.cells.slice(0, (lastBar + 1) * STEPS) };
    for (var li = 0; li < lens.length; li++) {
      var Lb = lens[li];
      if (Lb > maxBars || v.bars < 2 * Lb) continue;
      var n = Lb * STEPS, cons = [], matches = 0, union = 0, j, k;
      for (j = 0; j < n; j++) {
        var count = {}, bestK = '.', bestN = -1, sample = {};
        for (k = j; k < v.cells.length; k += n) { var key = cellKey(v.cells[k], kind); count[key] = (count[key] || 0) + 1; if (v.cells[k] && !sample[key]) sample[key] = []; if (v.cells[k]) sample[key].push(v.cells[k]); }
        for (var q in count) if (has(count, q) && count[q] > bestN) { bestN = count[q]; bestK = q; }
        var c = null;
        if (bestK !== '.') {
          var list = sample[bestK]; c = {}; for (var f in list[0]) if (has(list[0], f)) c[f] = list[0][f];
          c.vel = r2(median(list.map(function (z) { return z.vel == null ? 0.85 : z.vel; })));
          if (kind === 'melody') { c.len = Math.round(median(list.map(function (z) { return z.len || 1; }))); var sl = list.filter(function (z) { return z.slide; }).length, ac = list.filter(function (z) { return z.acc; }).length; if (sl * 2 > list.length) c.slide = true; else delete c.slide; if (ac * 2 > list.length) c.acc = true; else delete c.acc; }
        }
        cons.push(c);
        for (k = j; k < v.cells.length; k += n) { var a = cellKey(v.cells[k], kind); if (a !== '.' || bestK !== '.') { union++; if (a === bestK) matches++; } }
      }
      var ag = union ? matches / union : 1;
      if (ag >= agree) return { bars: Lb, cells: cons, agreement: r3(ag) };
    }
    return null;
  }

  // ------------------------------------------------------------------ loudness (ITU-R BS.1770-4)
  // K-weighting: the standard's shelf and high-pass, recomputed for the sample rate (libebur128's formulas)
  function kFilters(sr) {
    var f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196, K = Math.tan(Math.PI * f0 / sr), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
    var a0 = 1 + K / Q + K * K, s1 = { b0: (Vh + Vb * K / Q + K * K) / a0, b1: 2 * (K * K - Vh) / a0, b2: (Vh - Vb * K / Q + K * K) / a0, a1: 2 * (K * K - 1) / a0, a2: (1 - K / Q + K * K) / a0 };
    f0 = 38.13547087602444; Q = 0.5003270373238773; K = Math.tan(Math.PI * f0 / sr);
    var d = 1 + K / Q + K * K, s2 = { b0: 1, b1: -2, b2: 1, a1: 2 * (K * K - 1) / d, a2: (1 - K / Q + K * K) / d };
    return [s1, s2];
  }
  function biquadRun(x, a, b, c) {
    var y = new Float64Array(b - a), x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (var i = a; i < b; i++) { var v = x[i], o = c.b0 * v + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i - a] = o; }
    return y;
  }
  var MEASURE = 'ITU-R BS.1770-4 integrated loudness (K-weighted, 400 ms blocks with 75 % overlap, gated at -70 LUFS absolute and -10 LU relative)';
  function loudness(buffer, o) {
    o = o || {};
    var m = input(buffer), sr = m.sr, a = Math.max(0, Math.round((o.start || 0) * sr)), b = Math.min(m.L.length, Math.round((o.end == null ? m.duration : o.end) * sr));
    var chans = m.R ? [m.L, m.R] : [m.L], kf = kFilters(sr), z = [];
    if (b - a < Math.round(0.4 * sr)) return { lufs: -Infinity, measure: MEASURE, blocks: 0 };
    chans.forEach(function (ch) { var y = biquadRun(ch, a, b, kf[0]); y = biquadRun(y, 0, y.length, kf[1]); var q = new Float64Array(y.length); for (var i = 0; i < y.length; i++) q[i] = y[i] * y[i]; z.push(q); });
    var blk = Math.round(0.4 * sr), hop = Math.round(0.1 * sr), n = b - a, L = [], i, j;
    // prefix sums for each channel's squares
    var pre = z.map(function (q) { var p = new Float64Array(q.length + 1); for (var k = 0; k < q.length; k++) p[k + 1] = p[k] + q[k]; return p; });
    for (i = 0; i + blk <= n; i += hop) { var s = 0; for (j = 0; j < pre.length; j++) s += (pre[j][i + blk] - pre[j][i]) / blk; L.push(s); }
    function lk(ms) { return -0.691 + 10 * Math.log(ms) / Math.LN10; }
    var abs = L.filter(function (v) { return v > 0 && lk(v) > -70; });
    if (!abs.length) return { lufs: -Infinity, measure: MEASURE, blocks: L.length };
    var mean1 = abs.reduce(function (p, q) { return p + q; }, 0) / abs.length, rel = lk(mean1) - 10;
    var gated = abs.filter(function (v) { return lk(v) > rel; });
    var mean2 = gated.reduce(function (p, q) { return p + q; }, 0) / gated.length;
    return { lufs: Math.round(lk(mean2) * 100) / 100, measure: MEASURE, blocks: gated.length };
  }

  // ------------------------------------------------------------------ build
  var ENGINE_DRUMS = { kick: 1, clap: 1, hat_closed: 1, hat_open: 1, shaker: 1, perc: 1 };
  var PITCHED = { tb303: 1, modeld: 1, juno: 1, fm: 1, bass: 1, lead: 1, sub: 1, stab: 1, pad: 1 };
  function isDrumType(t) {
    if (ENGINE_DRUMS[t]) return true;
    var D = root.Drums;
    if (D && typeof D.has === 'function') return !!D.has(t);
    return /(808|909)$/.test(String(t));
  }
  function specOf(t) {
    var S = root.Synths, D = root.Drums, C = root.Classics;
    return (S && S.spec && S.spec(t)) || (D && D.spec && D.spec(t)) || (C && C.spec && C.spec(t)) || null;
  }
  function knownType(t) {
    if (t === 'sampler' || isDrumType(t) || PITCHED[t]) return true;
    var S = root.Synths; return !!(S && S.types && S.types().indexOf(t) >= 0);
  }
  // parameters the instrument has (the analysis also reports measurements that are not knobs)
  function paramsFor(type, p) {
    var sp = specOf(type), out = {};
    if (!p) return out;
    for (var k in p) if (has(p, k) && (sp ? has(sp, k) : typeof p[k] === 'number') && p[k] != null && (typeof p[k] !== 'number' || p[k] === p[k])) {
      var v = p[k];
      if (sp && sp[k] && typeof v === 'number' && typeof sp[k].min === 'number') v = clamp(v, sp[k].min, sp[k].max);
      if (sp && sp[k] && sp[k].options && sp[k].options.indexOf(v) < 0) continue;
      out[k] = v;
    }
    return out;
  }
  var STEM_NAMES = { kick: 'kick', snare: 'snare', hat: 'hats' };
  function baseNameFor(el) {
    var s = String(el.name || el.id || 'element').toLowerCase();
    if (el.bandKey) return el.bandKey;
    if (/kick band/.test(s)) return 'kick';
    if (/snare|clap/.test(s) && /band/.test(s)) return 'snare';
    if (/hat|cymbal/.test(s) && /band/.test(s)) return 'hats';
    var b = String(el.stem || s).replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
    return b || 'element';
  }
  // the voice of a drums-stem band whose bandKey is gone (the host drops it after the import): by the band's lower edge
  function bandKeyOf(el) {
    if (!el || !isArr(el.band)) return null;
    return el.band[0] < 100 ? 'kick' : el.band[0] < 3000 ? 'snare' : 'hats';
  }
  function uniqueName(base, used) {
    var n = base.replace(/[^A-Za-z0-9_-]+/g, '_') || 'track', name = n, k = 2;
    if (name === 'send' || name === 'master') name = n + '_' + (k++);
    while (used[name]) name = n + '_' + (k++);
    used[name] = true;
    return name;
  }
  function word(p) { return p >= 0.8 ? 'high' : p >= 0.55 ? 'medium' : p > 0 ? 'low' : 'none'; }
  function decisionSummary(d) {
    var out = {};
    for (var k in d) if (has(d, k) && d[k]) {
      var v = d[k].value;
      out[k] = { value: v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v, confidence: d[k].confidence, p: d[k].p };
    }
    return out;
  }
  // a stretch of the stem for a sampler: the loudest hit with 80 ms or more to the next one (start and end as 0..1)
  function sliceOf(m, hits) {
    if (!hits.length) return { start: 0, end: 0, at: null };
    var best = null;
    for (var i = 0; i < hits.length; i++) {
      var next = i + 1 < hits.length ? hits[i + 1].t : m.duration, gap = next - hits[i].t;
      if (gap < 0.08) continue;
      if (!best || hits[i].peak > best.peak) best = { t: hits[i].t, end: Math.min(next, hits[i].t + 1.0), peak: hits[i].peak };
    }
    if (!best) best = { t: hits[0].t, end: Math.min(m.duration, hits[0].t + 0.25), peak: hits[0].peak };
    var a = Math.max(0, best.t - 0.002);
    return { start: r3(a / m.duration) || 0, end: Math.min(1, r3(best.end / m.duration)), at: r3(best.t) };
  }
  function midiMedian(v) {
    var ns = []; v.cells.forEach(function (c) { if (c && typeof c.note === 'number') ns.push(c.note); });
    return ns.length ? Math.round(median(ns)) : null;
  }
  // a melodic element's pattern (Studio Crew D1, 10 December): M1's readers when they are loaded (app/analysis/pitch.js and
  // chords.js), on the Importer's grid (with the swing withGrid let through, else none), else
  // Importer.notes. What they add, measured by M1 on the app's renders (tools/transcribe-score.js): pitch.notes keeps
  // Importer.notes' notes and checks each slide on a pitch track (modeld false slides 16-25 -> 0 per case, tb303 true
  // slides 48 -> 45 of 48); chords.read reads a poly part as chords (juno: exact chords 22 to 24 of 24 where a mono line
  // read 0). Nothing here is measured against a real recording's notes: there is no truth for those.
  function onImporterGrid(r, bars) {
    var lead = r.lead || 0, cells = r.cells.slice(lead * STEPS), n = bars * STEPS;
    while (cells.length < n) cells.push(null);
    cells.length = n;
    return cells;
  }
  // held (a stem, not a band of the mix): Analysis.chords' held mode (M1); a stem it does not read as chords
  // (stats.chordLike false: the set of held notes changes more than once a bar) keeps the line reading
  function readMelody(buf, m, go, poly, unver, held) {
    var A = root.Analysis, g = { bpm: go.bpm, offset: go.offset, swing: go.swing || 0 }, bars = go.bars > 0 ? go.bars : barsFor(m.duration, go.offset, go.bpm);
    var barSec = 240 / go.bpm, lead = go.offset > barSec / 16 ? Math.ceil((go.offset - barSec / 16) / barSec) : 0, src = buf || { data: m.x, sampleRate: m.sr };
    if (poly && A && A.chords && A.grid) {
      try {
        var c = A.chords.read(src, g, held ? { bars: bars + lead, held: true } : { bars: bars + lead });
        if (held && c.stats && c.stats.chordLike === false) {
          unver.push('the part did not read as chords (Analysis.chords, held mode: ' + c.stats.segmentsPerBar + ' changes of the held notes a bar, more than one): it is read as a line');
          var ln = notes(m, go); ln.stats = ln.stats || {}; ln.stats.chordRead = { mode: 'held', chordLike: false, segmentsPerBar: c.stats.segmentsPerBar };
          return { method: 'notes', pat: ln };
        }
        var cells = onImporterGrid(c, bars), voiced = 0, nn = 0;
        cells.forEach(function (x) { if (x) { voiced += x.len || 1; nn++; } });
        unver.push('chords read by Analysis.chords' + (held ? ' in held mode' : '') + ' (no model; an octave doubling reads as one note' + (held ? '' : ', a held note is read again at each change') + ')');
        return { method: 'chords', pat: { bars: bars, cells: cells, stats: { notes: nn, voicedSteps: voiced, chords: c.stats.chords, onsets: c.stats.onsets, mode: c.stats.mode || 'onsets', segmentsPerBar: c.stats.segmentsPerBar } } };
      } catch (e) { unver.push('the chord reader failed (' + (e && e.message) + '): a mono line was read instead'); }
    }
    if (poly) unver.push('several pitches sound at once: the pattern is a mono line read from a poly part (chords are not transcribed)');
    if (!poly && A && A.pitch && A.grid) {
      try {
        var r = A.pitch.notes(src, g, { bars: bars + lead }), st = r.stats || {}, base = st.importer || {};
        return { method: 'notes', pat: { bars: bars, cells: onImporterGrid(r, bars), stats: { notes: base.notes, voicedSteps: base.voicedSteps, onsets: base.onsets, slides: base.slides, accents: st.accents, slidesKept: st.slidesKept, slidesRemoved: st.slidesRemoved, slidesAdded: st.slidesAdded, reader: 'Analysis.pitch' } } };
      } catch (e) { unver.push('the pitch reader failed (' + (e && e.message) + '): Importer.notes was used'); }
    }
    return { method: 'notes', pat: notes(m, go) };
  }
  function patternConfidence(kind, st, tempoConf, bars) {
    var p;
    if (kind === 'melody') p = st.notes ? clamp(0.4 + 0.5 * Math.min(1, st.voicedSteps / Math.max(1, st.notes * 2)), 0, 0.9) : 0;
    else p = st.onsets ? clamp(st.onGrid, 0, 1) * 0.9 : 0;
    // a pattern read from almost nothing is not a confident one: under one hit (or note) a bar, p falls in proportion.
    // One kick in 242 bars read "high" (on grid 1.0) on 10 December (Studio Crew S1)
    var count = kind === 'melody' ? st.notes : st.kept != null ? st.kept : st.onsets;
    if (bars > 0 && count != null) p *= clamp(count / bars, 0, 1);
    p = Math.round(p * clamp(tempoConf == null ? 0.5 : 0.4 + 0.6 * tempoConf, 0, 1) * 100) / 100;
    return { p: p, confidence: word(p) };
  }
  // M1's grid (app/analysis/grid.js) over the Importer's tempo, by M1's four rules (channel, 10 December 11:28 EST;
  // ruled by the coordinator): (1) the grid is read from the drums stem, or the mix without stems, never from bass or
  // other (the caller picks the audio); (2) its bpm and beat phase are used only when g.beatKnown, else the Importer's
  // tempo stays; (3) its swing only when under 0.85 and no 'swing:' line in g.why; (4) its offset (bar 1) only when
  // g.downbeatKnown: otherwise the Importer's bar 1 is kept, moved to the grid's nearest beat when the beat is known.
  // tp: Importer.tempo's result; g: Analysis.grid.read's (or null); o.from: 'drums' when g was read from a drums stem
  // (else the mix). -> a tempo object like tp plus swing, shuffled (true when a swing of 0.85 or more is kept),
  // beatKnown, downbeatKnown, barOneSettled, grid {bpm, offset, swing, used: {tempo, swing, downbeat}}, notes [].
  function withGrid(tp, g, o) {
    o = o || {};
    var out = {}, k; for (k in tp) if (has(tp, k)) out[k] = tp[k];
    out.swing = 0; out.notes = [];
    out.importer = { bpm: tp.bpm, offset: tp.offset, confidence: tp.confidence };
    if (!g) { out.beatKnown = null; out.downbeatKnown = null; out.barOneSettled = !(tp.downbeatConfidence < 0.3); return out; }
    var why = isArr(g.why) ? g.why : [], swingWarn = why.some(function (w) { return /^swing:/.test(String(w)) && !/too few hits/.test(String(w)); });
    var useTempo = !!(g.beatKnown && g.bpm > 0), useBar = !!(useTempo && g.downbeatKnown && typeof g.offset === 'number');
    // rule (3), as ruling 21 changed it (10 December, on M1's measurement of Modus: the odd sixteenths of its drums
    // stem sit about a third of a sixteenth late, so the swing of 0.97 to 1 the grid reader gave was real, and dropping
    // it rebuilt a shuffled record straight). From the drums stem (o.from 'drums') a swing up to 1.15 is kept, the
    // reader's own "full shuffle, or triplets" line notwithstanding; any other swing warning still refuses it. From
    // the mix alone the old rule stands: under 0.85 and no warning, since triplet hits of any part read the same there.
    var fromDrums = o.from === 'drums', fullShuffleOnly = swingWarn && !why.some(function (w) { w = String(w); return /^swing:/.test(w) && !/too few hits/.test(w) && !/a full shuffle/.test(w); });
    var useSwing = !!(useTempo && g.swing > 0 && (fromDrums ? g.swing <= 1.15 && (!swingWarn || fullShuffleOnly) : g.swing < 0.85 && !swingWarn));
    if (useTempo) {
      out.bpm = Math.round(g.bpm * 1000) / 1000;
      var beat = 60 / out.bpm, bar = 4 * beat;
      if (useBar) out.offset = g.offset;
      else {
        // the Importer's bar 1, on the grid's nearest beat
        var o2 = g.offset + Math.round((tp.offset - g.offset) / beat) * beat;
        while (o2 < -0.25 * beat) o2 += bar;
        while (o2 >= bar - 0.25 * beat) o2 -= bar;
        out.offset = Math.round(o2 * 10000) / 10000;
      }
    } else out.notes.push('the grid reader did not place the beat (' + (why[0] || 'no reason given') + '): the Importer\'s tempo is used');
    if (useSwing) {
      out.swing = Math.round(g.swing * 100) / 100;
      // how late, in words: swing s puts the odd sixteenths s x 0.33 of a sixteenth late (sequencer.js)
      var lateMs = typeof g.swingMs === 'number' && g.swingMs > 0 ? g.swingMs : Math.round(out.swing * 0.33 * (15 / out.bpm) * 10000) / 10;
      if (out.swing >= 0.85) {
        out.shuffled = true;
        out.notes.push('the record reads as shuffled: on the drums stem the off-beat sixteenths sit about ' + lateMs + ' ms late, ' + (Math.round(out.swing * 33) / 100) + ' of a sixteenth (swing ' + out.swing + '; 1 is a triplet shuffle). The song is set to ' +
          (out.swing > 1 ? 'swing 1, the most the engine plays' : 'that swing') + ' and every pattern was read on the shuffled grid; if the record is straight with triplet hits, set the swing to 0');
      } else out.notes.push('swing ' + out.swing + ' read ' + (fromDrums ? 'on the drums stem' : 'on the mix') + ' (the off-beat sixteenths about ' + lateMs + ' ms late) is used');
    } else if (g.swing > 0) out.notes.push('swing ' + g.swing + ' read by the grid reader was not used (' +
      (!useTempo ? 'the beat is not placed' : fromDrums ? (g.swing > 1.15 ? 'over 1.15' : 'the reader warns about it') : g.swing >= 0.85 ? 'at or over 0.85 on a reading from the mix alone: triplet hits on a straight grid read the same there, and a drums stem would settle it' : 'the reader warns about it') + ')');
    out.beatKnown = !!g.beatKnown; out.downbeatKnown = !!g.downbeatKnown; out.barOneSettled = useBar;
    out.downbeatConfidence = typeof g.downbeatConfidence === 'number' ? g.downbeatConfidence : tp.downbeatConfidence;
    out.grid = { bpm: g.bpm, offset: g.offset, swing: g.swing, used: { tempo: useTempo, swing: useSwing, downbeat: useBar } };
    why.forEach(function (w) { if (/^bar 1:/.test(String(w))) out.notes.push(String(w)); });
    return out;
  }
  // M1's section reading (app/analysis/sections.js) -> the spans the import makes, by M1's trust rules (channel 11:55 EST,
  // ruled by the coordinator): a boundary is kept with confidence 0.5 or more on the 4-bar grid (M1's phrase phase);
  // when the reading is crowded (more than one boundary per 12 bars on average) only those at 0.7 or more; a flat
  // reading is one section. Each span takes the label and name of M1's section it starts with.
  // o.downbeatKnown false (Importer.withGrid's reading: bar 1 not placed) adds to an off-grid reason that the grid
  // itself may be a beat or a bar off. Each left-out boundary carries why, in plain words.
  // -> {spans: [{start, bars, label, name, confidence}], kept: [boundaries], left: [boundaries + why], crowded, flat, notes}
  function sectionsFrom(r, bars, o) {
    o = o || {};
    var out = { spans: [], kept: [], left: [], crowded: false, flat: true, notes: [] };
    if (!r || !isArr(r.sections) || !isArr(r.boundaries)) return null;
    var total = bars > 0 ? bars : r.bars, ph = r.phase || 0, all = r.boundaries.filter(function (x) { return x.bar > 0 && x.bar < total; });
    out.crowded = all.length > total / 12;
    var need = out.crowded ? 0.7 : 0.5;
    var gridDoubt = o.downbeatKnown === false ? '; bar 1 is not settled, so the bar lines themselves may be a beat or a bar off and this boundary may be a real one' : '';
    all.forEach(function (x) {
      var low = !(x.confidence >= need), off = ((x.bar - ph) % 4 + 4) % 4 !== 0, why = [];
      if (!low && !off) { out.kept.push(x); return; }
      if (low) why.push(out.crowded ? 'too weak a change for a reading this crowded: under 0.7, with more than one boundary per 12 bars read' : 'too weak a change to trust: under 0.5');
      // the reader's 4-bar lines need not start at bar 1 (its phrase phase): bar 193 is off them when they run 4, 8, 12...
      if (off) why.push('not on a 4-bar line' + (ph ? ' (the reader counts its 4-bar lines from bar ' + (((ph % 4) + 4) % 4 + 1) + ')' : '') + gridDoubt);
      var y = {}; Object.keys(x).forEach(function (k) { y[k] = x[k]; }); y.why = why.join(' and ');
      out.left.push(y);
    });
    if (r.flat || !out.kept.length) { out.spans = [{ start: 0, bars: total, label: 'A', name: null, confidence: r.flat ? 0.2 : 0.3 }]; out.notes.push(r.flat ? 'sections: no change between bars reached the reader\'s threshold: one section' : 'sections: no boundary passed the trust rules: one section'); return out; }
    out.flat = false;
    var starts = [0].concat(out.kept.map(function (x) { return x.bar; }));
    starts.forEach(function (s0, i) {
      var s1 = i + 1 < starts.length ? starts[i + 1] : total, m = null;
      r.sections.forEach(function (q) { if (q.start === s0) m = q; });
      out.spans.push({ start: s0, bars: s1 - s0, label: m ? m.label : String.fromCharCode(65 + Math.min(25, i)), name: m ? m.name : null, confidence: i ? out.kept[i - 1].confidence : 1 });
    });
    out.notes.push('sections are a first guess (Analysis.sections, no model; nobody has listened; the figure after each bar is the reader\'s confidence, 0 to 1): boundaries at ' + out.kept.map(function (x) { return 'bar ' + (x.bar + 1) + ' (' + x.confidence + ')'; }).join(', ') +
      (out.left.length ? '. Left out: ' + out.left.map(function (x) { return 'bar ' + (x.bar + 1) + ' (' + x.confidence + '), ' + x.why; }).join('. Left out: ') : ''));
    return out;
  }
  // a track's read pattern over the whole song -> one variant per section letter (A, A2 and A3 share 'A') when that
  // letter's bars fold to a loop no longer than its shortest span; otherwise each span keeps its own bars in a variant
  // named by its label (A2), so a section never plays another section's bars. -> {variants, play: [key|null per span], folded}
  function perSection(pat, spans, kind, foldIt, stemPlay) {
    var variants = {}, play = [], folded = {}, groups = {}, order = [];
    function cut(sp) { return pat.cells.slice(sp.start * STEPS, (sp.start + sp.bars) * STEPS); }
    function empty(c) { for (var i = 0; i < c.length; i++) if (c[i]) return false; return true; }
    if (stemPlay) { variants.S = { bars: spans[0].bars, cells: cut(spans[0]) }; spans.forEach(function (sp, i) { play.push(i ? null : 'S'); }); return { variants: variants, play: play, folded: null }; }
    spans.forEach(function (sp, i) { var L = String(sp.label || 'A').replace(/\d+$/, '') || 'A'; if (!groups[L]) { groups[L] = []; order.push(L); } groups[L].push(i); play.push(null); });
    order.forEach(function (L) {
      var idx = groups[L], cells = [], minB = Infinity;
      idx.forEach(function (i) { cells = cells.concat(cut(spans[i])); minB = Math.min(minB, spans[i].bars); });
      if (empty(cells)) return;
      var f = foldIt ? fold({ bars: cells.length / STEPS, cells: cells }, { kind: kind, agree: 0.9 }) : null;
      if (f && f.bars <= minB) { variants[L] = { bars: f.bars, cells: f.cells }; folded[L] = { bars: f.bars, agreement: f.agreement, from: cells.length / STEPS }; idx.forEach(function (i) { play[i] = L; }); return; }
      idx.forEach(function (i) {
        var c = cut(spans[i]); if (empty(c)) return;
        var key = spans[i].label || L, f2 = foldIt ? fold({ bars: spans[i].bars, cells: c }, { kind: kind, agree: 0.9 }) : null;
        variants[key] = f2 ? { bars: f2.bars, cells: f2.cells } : { bars: spans[i].bars, cells: c };
        if (f2) folded[key] = { bars: f2.bars, agreement: f2.agreement, from: spans[i].bars };
        play[i] = key;
      });
    });
    if (!Object.keys(variants).length) { variants.A = { bars: 1, cells: emptyCells(STEPS) }; play = play.map(function () { return 'A'; }); }
    return { variants: variants, play: play, folded: folded };
  }
  // ruling 20 (Studio Crew, 10 December; M1's call on the channel at 19:13 EST and final figures at 19:28 EST): the
  // three tracks an import builds from a drums STEM take their steps from Analysis.drumSteps, read once on the whole
  // stem, in place of Importer.steps on each band of it. Voice by voice, on M1's nine truth renders (the app's own
  // kits, every trigger known, true grid; F of Importer.steps, then of drumSteps): kick 0.951, 0.993; snare 0.363,
  // 0.906 (the 150 Hz to 5 kHz band read 699 hits for 156 true: kicks and hats sound in it); hats 0.875, 0.898. On
  // HT-Demucs drums stems of the same mixes: kick 0.741, 0.801; snare 0.413, 0.657; hats 0.862, 0.882. Importer.steps
  // is ahead only in recall (it reads nearly everything in a band). A band of the full mix (an import without stems)
  // stays with Importer.steps: both read it equally poorly (kick 0.478, 0.464). The truth is the app's own
  // instruments, not a record; nobody has listened. To give a voice back to Importer.steps, set its entry to false.
  var DRUM_READER = { kick: true, snare: true, hats: true };
  // the reading of one whole drums stem -> {kick, snare, hats: cells from bar 1, bars * 16 each, stats}, or null (and why)
  function readDrumStem(buf, g, bars) {
    var A = root.Analysis;
    if (!A || !A.drumSteps || typeof A.drumSteps.bandTracks !== 'function' || !A.grid) return { why: 'Analysis.drumSteps is not loaded' };
    try {
      var r = A.drumSteps.read(buf, { bpm: g.bpm, offset: g.offset, swing: g.swing || 0 }, { bars: bars, fromBarOne: true }), t = A.drumSteps.bandTracks(r), n = bars * STEPS, out = { stats: r.stats || {} };
      ['kick', 'snare', 'hats'].forEach(function (k) { var c = (t[k] || []).slice(0, n); while (c.length < n) c.push(null); out[k] = c; });
      return out;
    } catch (e) { return { why: 'Analysis.drumSteps failed (' + ((e && e.message) || e) + ')' }; }
  }
  // a drum element's steps: the whole-stem reading when one is given for its voice (dr: {cells, stats}), with what
  // Importer.steps read on the band kept beside it (stats.importer: the count before the switch, and onGrid, the
  // share of the band's onsets that sit on the grid, which is still what the pattern's confidence is made from)
  function drumPattern(m, go, dr, unver) {
    var own = steps(m, go);
    if (!dr || !dr.cells) return own;
    var n = own.cells.length, cells = dr.cells.slice(0, n), kept = 0;
    while (cells.length < n) cells.push(null);
    cells.forEach(function (c) { if (c) kept++; });
    unver.push('steps read by Analysis.drumSteps on the whole drums stem (' + kept + ' steps; Importer.steps read ' + own.stats.kept + ' on this band)');
    return { bars: own.bars, cells: cells, stats: { reader: 'Analysis.drumSteps', onsets: kept, kept: kept, onGrid: own.stats.onGrid, importer: own.stats } };
  }
  // one element -> a track definition (o: {buffer, bpm, offset, bars, tempoConf, used, spans, drumRead})
  function trackFor(el, o) {
    var rec = el.recreation && el.recreation.type && knownType(el.recreation.type) ? el.recreation : null, unver = [];
    var type = rec ? rec.type : 'sampler', percussive = !!(el.decisions && el.decisions.drumMachine) || el.role === 'drums';
    var buf = o.buffer, m = null;
    try { m = buf ? input(buf) : null; } catch (e) { m = null; }
    var go = { bpm: o.bpm, offset: o.offset, bars: o.bars, swing: o.swing || 0 }, def, pat = null, kind, method, params = {};
    if (!rec && el.recreation && el.recreation.type) unver.push('the suggested type ' + el.recreation.type + ' is not an engine instrument: a sampler holds the stem');
    if (type === 'sampler') {
      if (!m) { kind = 'drum'; method = 'none'; unver.push('no audio for the element: empty pattern'); }
      else if (!rec) {
        // no recreation: the stem itself, started on bar 1 and left to play (one hit spanning the section)
        kind = 'drum'; method = 'stem playback';
        var cells = emptyCells(o.bars * STEPS); cells[0] = { vel: 1 };
        pat = { bars: o.bars, cells: cells, stats: { onsets: 1, onGrid: 1, kept: 1 } };
        params = { buffer: el.source ? el.source.audio : '', start: r3(clamp(o.offset / m.duration, 0, 1)), gate: 0 };
        unver.push('no recreation was suggested: the track plays the stem from bar 1 (not a recreation)');
      } else if (percussive || el.recreation.params && el.recreation.params.slice) {
        kind = 'drum'; method = 'steps'; pat = drumPattern(m, go, o.drumRead, unver);
        var sl = sliceOf(m, onsets(m));
        params = { buffer: el.source ? el.source.audio : '', start: sl.start, end: sl.end, gate: 0 };
        unver.push('the sampler plays one hit cut from the ' + (el.band ? 'whole stem (other bands sound in it too)' : 'stem') + ' at ' + sl.at + ' s');
      } else {
        kind = 'melody'; method = 'notes'; pat = notes(m, go);
        var root_ = (el.recreation.params && el.recreation.params.root) || midiMedian(pat) || 48;
        var sl2 = sliceOf(m, onsets(m));
        params = { buffer: el.source ? el.source.audio : '', start: sl2.start, end: sl2.end, pitch: clamp(48 - root_, -24, 24), gate: 1 };
        unver.push('the sampler plays one note cut from the stem at ' + sl2.at + ' s, taken as MIDI ' + root_);
      }
    } else if (isDrumType(type)) {
      kind = 'drum'; method = 'steps'; params = paramsFor(type, rec.params);
      if (m) pat = drumPattern(m, go, o.drumRead, unver); else unver.push('no audio for the element: empty pattern');
    } else {
      kind = 'melody'; method = 'notes'; params = paramsFor(type, rec.params);
      var poly = type === 'juno' || (el.decisions && el.decisions.monoPoly && el.decisions.monoPoly.value === 'poly');
      if (m) { var rd = readMelody(buf, m, go, poly, unver, !!(el.stem && !el.band)); pat = rd.pat; method = rd.method; }
      else unver.push('no audio for the element: empty pattern');
    }
    if (!pat) pat = { bars: o.bars, cells: emptyCells(o.bars * STEPS), stats: { onsets: 0, notes: 0 } };
    var variant = { bars: pat.bars, cells: pat.cells }, folded = null, lastBar = -1, foldIt = method === 'steps' || method === 'notes' || method === 'chords', ps = null;
    for (var z = pat.cells.length - 1; z >= 0; z--) if (pat.cells[z]) { lastBar = Math.floor(z / STEPS); break; }
    if (isArr(o.spans) && o.spans.length > 1) ps = perSection(pat, o.spans, kind, foldIt, method === 'stem playback');
    else if (foldIt) {
      var f = fold(variant, { kind: kind, agree: 0.9 });
      if (f) { folded = { bars: f.bars, agreement: f.agreement, from: pat.bars }; variant = { bars: f.bars, cells: f.cells }; }
    }
    var pc = method === 'stem playback' ? { p: 1, confidence: 'high' } : patternConfidence(kind, pat.stats || {}, o.tempoConf, pat.bars);
    var name = uniqueName(baseNameFor(el), o.used);
    def = { name: name, inst: type, kind: kind, gain: 0.8, params: params, variants: ps ? ps.variants : { A: variant } };
    if (ps) { def._play = ps.play; folded = ps.folded; if (method === 'stem playback') unver.push('several sections: the stem plays from bar 1 in the first section only'); }
    if (type === 'sampler') { def.type = 'sampler'; def.family = percussive || method === 'stem playback' ? 'drums' : 'keys'; }
    if (kind === 'melody') def.gate = 1;
    def.analysis = {
      element: el.id, stem: el.stem || null, band: el.band || null,
      recreation: { type: type, suggested: el.recreation ? el.recreation.type : null, confidence: el.recreation ? el.recreation.confidence : 'none', why: el.recreation ? (el.recreation.why || []).slice() : [] },
      decisions: decisionSummary(el.decisions || {}),
      pattern: { method: method, reader: method === 'steps' ? ((pat.stats || {}).reader || 'Importer.steps') : undefined, confidence: pc.confidence, p: pc.p, stats: pat.stats || {}, folded: folded, bpm: o.bpm, offset: o.offset, lastBar: lastBar },
      unverified: unver
    };
    return def;
  }
  // analysis -> {tracks, sections, bars}. o.buffers: {elementId: audio} (the element's own audio: a stem or a band of
  // one); o.existing: track names already taken; o.bars overrides the section length.
  function build(analysis, o) {
    o = o || {};
    if (!analysis || !isArr(analysis.elements)) throw new Error('Importer.build: an analysis with elements is required');
    var bpmO = analysis.bpm || {}, bpm = bpmO.value > 0 ? bpmO.value : 120, off = typeof bpmO.offset === 'number' ? bpmO.offset : (analysis.offset || 0);
    var dur = analysis.source && analysis.source.duration > 0 ? analysis.source.duration : null, bars = o.bars;
    if (!(bars > 0)) {
      var bufs = o.buffers || {}, any = null;
      for (var k in bufs) if (has(bufs, k) && bufs[k]) { try { any = input(bufs[k]); } catch (e) { any = null; } if (any) break; }
      var d = dur || (any ? any.duration : 16 * 240 / bpm);
      // the section covers the reference for its whole length, from the first downbeat to the file's end (Studio Crew
      // D1: it used to end at the last bar a read pattern played in, so 'Analyse the mix' put 17 bars of an 18-bar file
      // on the timeline)
      bars = Math.max(1, Math.ceil((d - off) / (240 / bpm) - 1e-6));
    }
    var used = {}; (o.existing || []).forEach(function (n) { used[n] = true; });
    var tracks = [], play = {};
    // the spans (o.spans, from sectionsFrom): fitted to the bars here, the last one taking what is left over
    var spans = null;
    if (isArr(o.spans) && o.spans.length > 1) {
      spans = [];
      o.spans.forEach(function (sp) { var s0 = Math.max(0, sp.start | 0); if (s0 < bars && (!spans.length || s0 > spans[spans.length - 1].start)) spans.push({ start: s0, bars: 0, label: sp.label, name: sp.name, confidence: sp.confidence }); });
      spans.forEach(function (sp, i) { sp.bars = (i + 1 < spans.length ? spans[i + 1].start : bars) - sp.start; });
      if (spans.length < 2) spans = null;
    }
    var plays = spans ? spans.map(function () { return {}; }) : null;
    // o.whole: {stem name: the whole stem's audio} for drums stems (not for a lone mix): read once each (ruling 20)
    var whole = o.whole || {}, drumReads = {}, notes = [], swing = bpmO.swing > 0 ? bpmO.swing : 0;
    analysis.elements.forEach(function (el) {
      var key = el.bandKey || bandKeyOf(el), dr = null;
      if (el.stem && whole[el.stem] && key && DRUM_READER[key]) {
        if (!has(drumReads, el.stem)) {
          drumReads[el.stem] = readDrumStem(whole[el.stem], { bpm: bpm, offset: off, swing: swing }, bars);
          var q = drumReads[el.stem], st = q.stats || {};
          notes.push(q.why ? 'drum steps: ' + q.why + ', so each band of the ' + el.stem + ' stem is read by Importer.steps'
                           : 'drum steps of the ' + el.stem + ' stem: ' + ['kick', 'snare', 'hats'].filter(function (k) { return DRUM_READER[k]; }).join(', ') + ' read by Analysis.drumSteps on the whole stem (no model; its truth is the app\'s own kits, not a record; nobody has listened): kick ' + (st.kick || 0) + ', snare or clap ' + (st.snare || 0) + ', closed hat ' + (st.chh || 0) + ', open hat ' + (st.ohh || 0) + ', cymbal ' + (st.cym || 0) + ' steps' +
                             ((st.tom || st.other) ? '; ' + (st.tom || 0) + ' tom and ' + (st.other || 0) + ' other steps it read go to no track' : '') +
                             ['kick', 'snare', 'hats'].filter(function (k) { return !DRUM_READER[k]; }).map(function (k) { return '; ' + k + ' stays with Importer.steps'; }).join(''));
        }
        if (drumReads[el.stem][key]) dr = { cells: drumReads[el.stem][key], stats: drumReads[el.stem].stats };
      }
      var t = trackFor(el, { buffer: (o.buffers || {})[el.id] || null, bpm: bpm, offset: off, swing: swing, bars: bars, tempoConf: bpmO.confidence, used: used, spans: spans, drumRead: dr });
      if (spans) { (t._play || []).forEach(function (k, i) { if (k) plays[i][t.name] = k; }); delete t._play; }
      else play[t.name] = 'A';
      tracks.push(t);
    });
    if (!spans) return { tracks: tracks, sections: [{ name: o.section || 'import', bars: bars, play: play }], bars: bars, notes: notes };
    var taken = {}, secs = spans.map(function (sp, i) {
      var base = String(sp.name || sp.label || ('S' + (i + 1))), nm = base, k = 2;
      while (taken[nm]) nm = base + '_' + (k++);
      taken[nm] = true;
      return { name: nm, bars: sp.bars, play: plays[i] };
    });
    return { tracks: tracks, sections: secs, bars: bars, spans: spans, notes: notes };
  }

  root.Importer = { version: 1, tempo: tempo, steps: steps, notes: notes, build: build, withGrid: withGrid, sectionsFrom: sectionsFrom, fold: fold, loudness: loudness, onsets: function (b, o) { return onsets(input(b), o); },
                    trackFor: trackFor, knownType: knownType, isDrumType: isDrumType, LOUDNESS_MEASURE: MEASURE, _kFilters: kFilters };
})();
