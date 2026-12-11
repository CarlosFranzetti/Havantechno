#!/usr/bin/env node
/* Recut - tools/fx-check.js (Effects team, E1). Run: node tools/fx-check.js [--quick]
 * Measures the effect units' DSP (app/engine/worklets/fx-processor.js, the kernels the AudioWorklet processors run) in Node,
 * block by block exactly as the worklet calls them (128 frames, k-rate parameters), and checks the node side in processors.js
 * on the fake AudioContext of app/engine/selfcheck.js (the fallback path).
 * Exit 0 when every check passes, 1 otherwise. Every measured number is printed. Nobody has listened to any of it.
 *
 *  1. parameter tables: processors.js specs against the worklet's descriptors
 *  2. compressor: static curve (peak and RMS), attack and release times, program-dependent release, lookahead and latency,
 *     make-up and auto make-up, dry/wet, detector high-pass, external key ("kick ducks bass"), determinism
 *  3. true-peak limiter: inter-sample-peak torture signals, the output's true peak from an independent 16x meter
 *     (128-tap-per-phase Blackman-windowed sinc, a different design from the limiter's 4x Kaiser interpolator),
 *     transparency below the ceiling, release time, determinism
 *  4. reverbs (plate, room): RT60 from the energy decay curve (Schroeder integration, T30) against the decay setting at
 *     several sizes, the damping band ratio, the same settings at 44.1, 48 and 96 kHz, echo density (Abel and Huang's
 *     normalised echo density, 20 ms windows), no DC, determinism
 *  5. robustness: every control at its ends (one at a time and all together) with noise, silence, DC, a full-scale square and
 *     non-finite input samples: every output sample finite and bounded
 *  4b. bandwidth (ruling 19): flat magnitude and unchanged correlation at the defaults, R1's check, the mono sum at any
 *     setting, mono in stays mono, one band alone, no latency, determinism
 *  6. node side (fake context): the four types build, fall back, report engine 'fallback', accept every control, wire the key
 *  7. key routing and inserts in the engine (fake context); 8. offline renders in headless Chromium (the real worklets),
 *     including the bandwidth worklet against its kernel and its plain-node fallback against the worklet
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var ROOT = path.join(__dirname, '..');
var FX = require(path.join(ROOT, 'app', 'engine', 'worklets', 'fx-processor.js'));
var QUICK = process.argv.indexOf('--quick') >= 0;

var fails = 0, checks = 0;
function ok(cond, msg) { checks++; if (!cond) { fails++; console.log('  FAIL ' + msg); } else console.log('  ok   ' + msg); }
function r2(x) { return Math.round(x * 100) / 100; }
function r3(x) { return Math.round(x * 1000) / 1000; }
function db(x) { return 20 * Math.log10(Math.max(x, 1e-30)); }

// ------------------------------------------------------------------ harness: run a kernel block by block
function run(type, sr, inL, inR, params, opts) {
  var K = new FX.KERNELS[type](sr), n = inL.length, oL = new Float32Array(n), oR = new Float32Array(n);
  var key = opts && opts.key, B = 128, P = FX.readParams(type, params), i;
  var bL = new Float32Array(B), bR = new Float32Array(B), cL = new Float32Array(B), cR = new Float32Array(B), kL = new Float32Array(B), kR = new Float32Array(B);
  var grTrace = opts && opts.gr ? [] : null;
  for (i = 0; i < n; i += B) {
    var m = Math.min(B, n - i), j;
    for (j = 0; j < B; j++) { bL[j] = j < m ? inL[i + j] : 0; bR[j] = j < m ? inR[i + j] : 0; }
    if (opts && opts.paramsAt) P = FX.readParams(type, opts.paramsAt(i / sr) || params);
    if (type === 'comp') {
      if (key) for (j = 0; j < B; j++) { kL[j] = j < m ? key[0][i + j] : 0; kR[j] = j < m ? key[1][i + j] : 0; }
      K.process(bL, bR, key ? kL : null, key ? kR : null, cL, cR, B, P);
    } else K.process(bL, bR, cL, cR, B, P);
    for (j = 0; j < m; j++) { oL[i + j] = cL[j]; oR[i + j] = cR[j]; }
    if (grTrace) grTrace.push(K.minGr);
  }
  return { L: oL, R: oR, kernel: K, gr: grTrace, latency: K.latency(P) };
}
function sine(n, sr, f, amp, ph) { var a = new Float32Array(n); for (var i = 0; i < n; i++) a[i] = amp * Math.sin(2 * Math.PI * f * i / sr + (ph || 0)); return a; }
function peakAbs(a, from, to) { var p = 0; for (var i = from || 0; i < (to || a.length); i++) { var v = Math.abs(a[i]); if (v > p) p = v; } return p; }
// seeded noise (mulberry32)
function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function noise(n, amp, seed) { var r = rng(seed || 1), a = new Float32Array(n); for (var i = 0; i < n; i++) a[i] = amp * (r() * 2 - 1); return a; }
function same(a, b) { if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i] && !(a[i] !== a[i] && b[i] !== b[i])) return false; return true; }

// ------------------------------------------------------------------ independent true-peak meter: 16x, 128 taps per phase, Blackman
var TPM = (function () {
  var OS = 16, HALF = 64, phases = [], p, k;
  for (p = 0; p < OS; p++) {
    var f = p / OS, h = new Float64Array(2 * HALF), s = 0;
    for (k = -HALF + 1; k <= HALF; k++) {
      var t = f - k, x = Math.PI * t, sinc = Math.abs(t) < 1e-12 ? 1 : Math.sin(x) / x;
      var u = (t + HALF) / (2 * HALF), w = 0.42 - 0.5 * Math.cos(2 * Math.PI * u) + 0.08 * Math.cos(4 * Math.PI * u);
      h[k + HALF - 1] = sinc * w; s += sinc * w;
    }
    for (k = 0; k < h.length; k++) h[k] /= s;
    phases.push(h);
  }
  // a: the whole signal; peaks are read for c in [from, n - HALF) with full context on both sides (no edge ringing)
  return function (a, from) {
    var pk = 0, n = a.length, c, j, q;
    for (c = Math.max(from || 0, HALF); c < n - HALF; c++) {
      for (q = 0; q < OS; q++) {
        var y = 0, h = phases[q];
        if (q === 0) y = a[c];
        else for (j = 0; j < 2 * HALF; j++) { var idx = c - HALF + 1 + j; if (idx >= 0 && idx < n) y += h[j] * a[idx]; }
        if (Math.abs(y) > pk) pk = Math.abs(y);
      }
    }
    return pk;
  };
})();

// low-pass at 20 kHz (a 255-tap Blackman-windowed sinc), for band-limited torture signals
function lp20k(x, sr) {
  var N = 127, fc = 20000 / sr, h = [], s = 0, k, i, y = new Float32Array(x.length);
  for (k = -N; k <= N; k++) { var t = 2 * fc * k, sc = k === 0 ? 2 * fc : Math.sin(Math.PI * t) / (Math.PI * k), u = (k + N) / (2 * N), w = 0.42 - 0.5 * Math.cos(2 * Math.PI * u) + 0.08 * Math.cos(4 * Math.PI * u); h.push(sc * w); s += sc * w; }
  for (i = 0; i < x.length; i++) { var a = 0; for (k = 0; k < h.length; k++) { var j = i - k + N; if (j >= 0 && j < x.length) a += h[k] * x[j]; } y[i] = a / s; }
  return y;
}

// ------------------------------------------------------------------ 1. parameter tables
console.log('1. parameter tables: processors.js specs against the worklet descriptors');
var Proc = null, Fake = null;
(function () {
  var sc = fs.readFileSync(path.join(ROOT, 'app', 'engine', 'selfcheck.js'), 'utf8');
  var a = sc.indexOf('// ------------------------------------------------------------------ fake Web Audio'), b = sc.indexOf('function load(sandbox)');
  Fake = vm.runInNewContext(sc.slice(a, b) + '\n;({ FakeContext: FakeContext });', {}).FakeContext;
  var sb = { console: { warn: function () {}, log: console.log }, Float32Array: Float32Array, Uint8Array: Uint8Array, ArrayBuffer: ArrayBuffer, Math: Math };
  sb.window = sb; sb.globalThis = sb;
  var ctx = vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'engine', 'core.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'engine', 'processors.js'), 'utf8'), ctx);
  Proc = sb.Processors;
  ['comp', 'truepeak', 'plate', 'room', 'bandwidth'].forEach(function (t) {
    var spec = Proc.spec(t), rows = FX.PARAMS[t], bad = [];
    if (!spec) { ok(false, t + ': no spec in processors.js'); return; }
    rows.forEach(function (r) {
      var s = spec[r[0]];
      if (!s) { bad.push(r[0] + ' missing'); return; }
      if (typeof s.value === 'number') { if (s.min !== r[1] || s.max !== r[2] || s.value !== r[3]) bad.push(r[0] + ' range/default differ'); }
    });
    Object.keys(spec).forEach(function (k) { if (!rows.some(function (r) { return r[0] === k; })) bad.push(k + ' not in the worklet'); });
    ok(bad.length === 0, t + ': ' + rows.length + ' controls, ranges and defaults identical' + (bad.length ? ' (' + bad.join('; ') + ')' : ''));
  });
})();

// ------------------------------------------------------------------ 2. compressor
console.log('2. compressor');
(function () {
  var sr = 48000, n = sr, i;
  // static curve: 1 kHz sine, peak detector, slow release so the ripple between peaks is small
  var worst = 0, rows = [];
  [-40, -30, -24, -21, -18, -15, -12, -6, 0].forEach(function (lev) {
    var x = sine(n, sr, 1000, Math.pow(10, lev / 20));
    var P = { threshold: -20, ratio: 4, knee: 6, attack: 0.001, release: 1 };
    var o = run('comp', sr, x, x, P);
    var gain = db(peakAbs(o.L, n / 2) / peakAbs(x, n / 2)), want = FX.gainComputer(lev, -20, 4, 6), e = Math.abs(gain - want);
    worst = Math.max(worst, e); rows.push(lev + ':' + r2(gain) + '/' + r2(want));
  });
  ok(worst < 0.15, 'peak static curve (T -20, R 4, knee 6) within 0.15 dB of the soft-knee law at 9 levels, worst ' + r3(worst) + ' dB [in:measured/law ' + rows.join(' ') + ']');
  // RMS: a sine's RMS is 3.01 dB under its peak
  var x = sine(n, sr, 1000, Math.pow(10, -6 / 20));
  var o = run('comp', sr, x, x, { threshold: -20, ratio: 4, knee: 0, attack: 0.005, release: 0.5, detector: 1 });
  var g = db(peakAbs(o.L, n / 2) / peakAbs(x, n / 2)), want = FX.gainComputer(-6 - 3.0103, -20, 4, 0);
  ok(Math.abs(g - want) < 0.25, 'RMS detector on a -6 dBFS-peak sine: ' + r2(g) + ' dB against ' + r2(want) + ' (law at the RMS level)');
  // attack and release: a 10 kHz-free step (DC-free square burst of a 2 kHz sine): GR trace per sample from the kernel's env
  function envTrace(P, sig) {
    var K = new FX.KERNELS.comp(sr), B = 128, out = [], bL = new Float32Array(B), oL = new Float32Array(B), oR = new Float32Array(B);
    var PP = FX.readParams('comp', P);
    for (var s = 0; s < sig.length; s += B) {
      for (var j = 0; j < B; j++) bL[j] = sig[s + j] || 0;
      // one sample at a time is what the env does; read it back per sample by running blocks of 1
      for (var q = 0; q < B; q++) { var a1 = new Float32Array([bL[q]]); K.process(a1, a1, null, null, oL, oR, 1, PP); out.push(K.env); }
    }
    return out;
  }
  // a DC step on the detector is the cleanest: the env is then the one-pole response to a gain step
  var st = new Float32Array(Math.round(1.6 * sr)), on = Math.round(0.1 * sr), off = Math.round(0.6 * sr);
  for (i = on; i < off; i++) st[i] = Math.pow(10, -4 / 20);
  var P = { threshold: -20, ratio: 4, knee: 0, attack: 0.02, release: 0.2 };
  var tr = envTrace(P, st), fin = FX.gainComputer(-4, -20, 4, 0), t63 = -1, r63 = -1;
  for (i = on; i < off; i++) if (tr[i] <= fin * (1 - Math.exp(-1))) { t63 = (i - on) / sr; break; }
  for (i = off; i < tr.length; i++) if (tr[i] >= tr[off - 1] * Math.exp(-1)) { r63 = (i - off) / sr; break; }
  ok(Math.abs(t63 - 0.02) < 0.002, 'attack 20 ms: gain reduction reaches 63 % of ' + r2(fin) + ' dB in ' + r2(t63 * 1000) + ' ms');
  ok(Math.abs(r63 - 0.2) < 0.01, 'release 200 ms: recovers 63 % in ' + r2(r63 * 1000) + ' ms');
  // program-dependent release: after 50 ms of compression against after 2 s
  function relAfter(burst) {
    var s2 = new Float32Array(Math.round((burst + 2) * sr)), a = Math.round(0.05 * sr), b = a + Math.round(burst * sr);
    for (var k = a; k < b; k++) s2[k] = Math.pow(10, -4 / 20);
    var t2 = envTrace({ threshold: -20, ratio: 4, knee: 0, attack: 0.002, release: 0.1, autoRelease: 1 }, s2);
    for (var k2 = b; k2 < t2.length; k2++) if (t2[k2] >= t2[b - 1] * Math.exp(-1)) return (k2 - b) / sr;
    return -1;
  }
  var rs = relAfter(0.05), rl = relAfter(2);
  ok(rs > 0 && rl > 1.8 * rs, 'auto release (release 100 ms): 63 % recovery after a 50 ms burst ' + r2(rs * 1000) + ' ms, after a 2 s burst ' + r2(rl * 1000) + ' ms');
  // lookahead: latency and the gain falling before the delayed step
  var la = 0.005, imp = new Float32Array(sr / 10); imp[100] = 0.001;
  o = run('comp', sr, imp, imp, { lookahead: la, threshold: 0 });
  var at = -1; for (i = 0; i < imp.length; i++) if (o.L[i] !== 0) { at = i; break; }
  ok(at - 100 === Math.round(la * sr) && o.latency === Math.round(la * sr), 'lookahead 5 ms: the signal is delayed ' + (at - 100) + ' samples, latency reported ' + o.latency);
  var stp = new Float32Array(sr / 5); for (i = 4800; i < stp.length; i++) stp[i] = 0.9;
  o = run('comp', sr, stp, stp, { lookahead: la, threshold: -20, ratio: 20, knee: 0, attack: 0.001, release: 0.1 });
  var firstOut = 4800 + Math.round(la * sr);
  ok(o.L[firstOut + 60] < 0.9 * Math.pow(10, -6 / 20), 'lookahead: 60 samples after the delayed step the output is already ' + r2(db(o.L[firstOut + 60] / 0.9)) + ' dB down (attack 1 ms)');
  // make-up, auto make-up, mix 0
  x = sine(n / 4, sr, 500, 0.01);
  o = run('comp', sr, x, x, { makeup: 6 });
  ok(Math.abs(db(peakAbs(o.L, 4000) / peakAbs(x, 4000)) - 6) < 0.01, 'make-up 6 dB below threshold: ' + r3(db(peakAbs(o.L, 4000) / peakAbs(x, 4000))) + ' dB');
  o = run('comp', sr, x, x, { autoMakeup: 1, threshold: -18, ratio: 3, knee: 6 });
  ok(Math.abs(db(peakAbs(o.L, 4000) / peakAbs(x, 4000)) - (-FX.gainComputer(0, -18, 3, 6) / 2)) < 0.01, 'auto make-up = half the reduction a 0 dBFS level gets: ' + r3(db(peakAbs(o.L, 4000) / peakAbs(x, 4000))) + ' dB');
  x = noise(n / 4, 0.9, 3);
  o = run('comp', sr, x, x, { mix: 0, threshold: -40, ratio: 20 });
  ok(same(o.L, x), 'mix 0 returns the input sample for sample');
  // detector high-pass: a 40 Hz sine at -6 dBFS, threshold -20
  x = sine(n / 2, sr, 40, 0.5);
  var g20 = db(peakAbs(run('comp', sr, x, x, { threshold: -20, ratio: 4, release: 0.5 }).L, n / 4) / 0.5);
  var g200 = db(peakAbs(run('comp', sr, x, x, { threshold: -20, ratio: 4, release: 0.5, scHp: 200 }).L, n / 4) / 0.5);
  ok(g200 > g20 + 6, 'detector high-pass 200 Hz on a 40 Hz sine: gain change ' + r2(g20) + ' dB (off) against ' + r2(g200) + ' dB (on)');
  // external key: kick ducks bass. Kick: 55 Hz sine with a pitch sweep and a 150 ms decay at 126 BPM; bass: 51.5 Hz saw at -12 dBFS
  var dur = 4 * 60 / 126 * 2, N = Math.round(dur * sr), kick = new Float32Array(N), bass = new Float32Array(N), beat = 60 / 126, ph = 0;
  for (i = 0; i < N; i++) {
    var t = i / sr, tb = t % beat;
    var f = 52 + 210 * Math.exp(-tb / 0.024); ph += 2 * Math.PI * f / sr; if (tb < 1 / sr) ph = 0;
    kick[i] = 0.9 * Math.sin(ph) * Math.exp(-tb / 0.06);
    bass[i] = 0.25 * (2 * ((t * 51.5) % 1) - 1);
  }
  var K1 = { threshold: -30, ratio: 8, knee: 6, attack: 0.002, release: 0.12, extKey: 1 };
  o = run('comp', sr, bass, bass, K1, { key: [kick, kick], gr: true });
  var o0 = run('comp', sr, bass, bass, K1);   // extKey on, nothing on the key input
  // depth and timing on the 5th beat (a settled one): per-10 ms peak of output / input
  var b5 = Math.round(4 * beat * sr), w10 = Math.round(0.01 * sr), prof = [];
  for (i = 0; i < 45; i++) { var a0 = b5 + i * w10; prof.push(db(peakAbs(o.L, a0, a0 + w10) / peakAbs(bass, a0, a0 + w10))); }
  var deepest = Math.min.apply(null, prof), tDeep = prof.indexOf(deepest) * 10, back3 = -1;
  for (i = prof.indexOf(deepest); i < prof.length; i++) if (prof[i] > -3) { back3 = i * 10; break; }
  ok(deepest < -12 && back3 > 0 && db(peakAbs(o0.L, b5, b5 + 20 * w10) / peakAbs(bass, b5, b5 + 20 * w10)) > -0.01,
    'kick ducks bass (key = the kick, T -30, R 8, attack 2 ms, release 120 ms): deepest ' + r2(deepest) + ' dB in the window at ' + tDeep + ' ms, back above -3 dB at ' + back3 + ' ms; extKey on with nothing on the key input = no reduction');
  // determinism
  var d1 = run('comp', sr, bass, bass, K1, { key: [kick, kick] }), d2 = run('comp', sr, bass, bass, K1, { key: [kick, kick] });
  ok(same(d1.L, d2.L) && same(d1.R, d2.R), 'two runs of the same input are identical sample for sample');
})();

// ------------------------------------------------------------------ 3. true-peak limiter
console.log('3. true-peak limiter (output true peak by an independent 16x meter)');
(function () {
  var sr = 48000, n = Math.round(0.5 * sr), i;
  var sigs = [];
  // fs/4 at 45 degrees: sample peaks 0.707 of the true peak; scaled so the samples sit at 0 dBFS (true peak +3.01 dB)
  var a = new Float32Array(n); for (i = 0; i < n; i++) a[i] = Math.sin(Math.PI / 2 * i + Math.PI / 4) / Math.SQRT1_2 * 0.999; sigs.push(['fs/4 at 45 deg, samples at 0 dBFS', a]);
  [0.45, 0.49, 0.3333].forEach(function (fr) { sigs.push(['sine at ' + fr + ' fs, samples near 0 dBFS', sine(n, sr, fr * sr, 1, 0.37)]); });
  var sq = new Float32Array(n); for (i = 0; i < n; i++) sq[i] = ((i / (sr / 997)) % 1) < 0.5 ? 1 : -1; sigs.push(['full-scale square 997 Hz', sq]);
  var pp = new Float32Array(n); for (i = 0; i < n; i++) pp[i] = [1, 1, -1, -1][i % 4]; sigs.push(['1, 1, -1, -1 pattern', pp]);
  var nz = lp20k(noise(n, 4, 7), sr); sigs.push(['noise low-passed at 20 kHz, +12 dB', nz]);
  var cl = sine(n, sr, 3000, 10, 0.2); for (i = 0; i < n; i++) cl[i] = Math.max(-1, Math.min(1, cl[i])); sigs.push(['3 kHz sine clipped at full scale', cl]);
  var im = new Float32Array(n); for (i = 1000; i < n; i += 2400) { im[i] = 1; im[i + 1] = -1; } sigs.push(['doublets +1 -1', im]);
  var mx = new Float32Array(n), mn = lp20k(noise(n, 0.3, 11), sr); for (i = 0; i < n; i++) mx[i] = 0.6 * Math.sin(2 * Math.PI * 55 * i / sr) + 0.5 * Math.sin(2 * Math.PI * 11025.3 * i / sr + 1) + mn[i]; sigs.push(['55 Hz + 11 kHz + 20 kHz noise', mx]);
  var worst = -99;
  [-1, -0.1, -3].forEach(function (ceil) {
    sigs.forEach(function (s) {
      var x = s[1], inTp = db(TPM(x.subarray(0, 4800)));   // the input's true peak (first 0.1 s)
      var o = run('truepeak', sr, x, x, { ceiling: ceil, release: 0.05, lookahead: 0.0015 });
      var tp = db(Math.max(TPM(o.L, 200), TPM(o.R, 200)));
      worst = Math.max(worst, tp - ceil);
      ok(tp <= ceil + 0.001, 'ceiling ' + ceil + ' dBTP, ' + s[0] + ' (input ' + r2(inTp) + ' dBTP): output ' + r3(tp) + ' dBTP');
    });
  });
  console.log('     worst output true peak re ceiling: ' + r3(worst) + ' dB');
  // not counted: full-band white noise (energy up to Nyquist, where any short interpolator under-reads; see the log)
  var wn = noise(n, 4, 7), ow = run('truepeak', sr, wn, wn, { ceiling: -1, release: 0.05 });
  console.log('     not counted: full-band white noise at +12 dB, ceiling -1: output ' + r3(db(Math.max(TPM(ow.L, 200), TPM(ow.R, 200)))) + ' dBTP (16x meter)');
  // transparency below the ceiling: the output is the input delayed by the latency
  var x = sine(n, sr, 1000, Math.pow(10, -12 / 20), 0.1), o = run('truepeak', sr, x, x, { ceiling: -1 }), lat = o.latency, e = 0;
  for (i = lat; i < n; i++) e = Math.max(e, Math.abs(o.L[i] - x[i - lat]));
  ok(e === 0, 'below the ceiling: output = input delayed by the reported latency (' + lat + ' samples = ' + r2(lat / sr * 1000) + ' ms), max error ' + e);
  // release: a 10 ms burst 12 dB over, then quiet; the gain's recovery time constant
  var b = new Float32Array(sr); for (i = 4800; i < 5280; i++) b[i] = 4 * Math.sin(2 * Math.PI * 1000 * i / sr); for (i = 5280; i < sr; i++) b[i] = 0.1 * Math.sin(2 * Math.PI * 1000 * i / sr);
  var K = new FX.KERNELS.truepeak(sr), P = FX.readParams('truepeak', { ceiling: -1, release: 0.1 }), gtr = [], bl = new Float32Array(128), oL = new Float32Array(128), oR = new Float32Array(128);
  for (var s = 0; s < sr; s += 128) { bl.set(b.subarray(s, s + 128)); K.process(bl, bl, oL, oR, 128, P); gtr.push(K.boxSum / K.L); }
  var gmin = Math.min.apply(null, gtr), imin = gtr.indexOf(gmin), t63 = -1;
  for (i = imin; i < gtr.length; i++) if (gtr[i] >= gmin + (1 - gmin) * (1 - Math.exp(-1))) { t63 = (i - imin) * 128 / sr; break; }
  ok(t63 > 0.08 && t63 < 0.13, 'release 100 ms: the gain (linear) recovers 63 % from ' + r2(db(gmin)) + ' dB in about ' + r2(t63 * 1000) + ' ms (128-frame resolution, plus the lookahead average)');
  var d1 = run('truepeak', sr, nz, nz, {}), d2 = run('truepeak', sr, nz, nz, {});
  ok(same(d1.L, d2.L), 'two runs are identical');
})();

// ------------------------------------------------------------------ 4. reverbs
console.log('4. reverbs: RT60 (T30 of the energy decay curve), damping, sample rate, echo density, DC');
function bandpass(x, sr, f0, q) {   // RBJ band-pass (constant 0 dB peak)
  var w = 2 * Math.PI * f0 / sr, al = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + al;
  var b0 = al / a0, b2 = -al / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0, y = new Float64Array(x.length), x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (var i = 0; i < x.length; i++) { var v = b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
function rt60(h, sr, startAt) {      // Schroeder backward integration, line fit from -5 to -35 dB, extrapolated to 60
  var n = h.length, e = new Float64Array(n), s = 0, i;
  for (i = n - 1; i >= 0; i--) { s += h[i] * h[i]; e[i] = s; }
  var e0 = e[startAt || 0], i5 = -1, i35 = -1;
  for (i = startAt || 0; i < n; i++) { var d = 10 * Math.log10(e[i] / e0); if (i5 < 0 && d <= -5) i5 = i; if (d <= -35) { i35 = i; break; } }
  if (i5 < 0 || i35 < 0) return NaN;
  var sx = 0, sy = 0, sxx = 0, sxy = 0, m = 0;
  for (i = i5; i <= i35; i += 4) { var xx = i / sr, yy = 10 * Math.log10(e[i] / e0); sx += xx; sy += yy; sxx += xx * xx; sxy += xx * yy; m++; }
  var slope = (m * sxy - sx * sy) / (m * sxx - sx * sx);
  return -60 / slope;
}
function ir(type, sr, P, secs) {
  var n = Math.round(secs * sr), x = new Float32Array(n); x[0] = 1;
  var o = run(type, sr, x, x, Object.assign({ mix: 1, predelay: 0 }, P));
  return o;
}
(function () {
  ['plate', 'room'].forEach(function (type) {
    var sr = 48000, worst = 0, rows = [];
    var grid = QUICK ? [[1, 1], [2.5, 1]] : [[0.5, 1], [1, 0.5], [1, 1], [2.5, 1], [2.5, 1.5], [5, 1], [8, 2]];
    grid.forEach(function (g) {
      var dec = g[0], size = g[1];
      var o = ir(type, sr, { decay: dec, size: size, damping: 20000, lowCut: 20, highCut: 20000, diffusion: 1, mod: 0 }, Math.min(dec * 1.3 + 0.3, 12));
      var mono = new Float64Array(o.L.length); for (var i = 0; i < mono.length; i++) mono[i] = (o.L[i] + o.R[i]) / 2;
      var t = rt60(bandpass(mono, sr, 1000, 0.7), sr, Math.round(0.05 * sr)), e = Math.abs(t / dec - 1);
      worst = Math.max(worst, e); rows.push(dec + 's/' + size + ':' + r2(t));
    });
    ok(worst < 0.1, type + ': RT60 at 1 kHz within 10 % of the decay setting over ' + grid.length + ' settings, worst ' + r2(worst * 100) + ' % [setting/size:measured ' + rows.join(' ') + ']');
    // modulation on: RT still holds
    var om = ir(type, sr, { decay: 2.5, damping: 20000, lowCut: 20, highCut: 20000, mod: 1 }, 3.6), mm = new Float64Array(om.L.length);
    for (var i = 0; i < mm.length; i++) mm[i] = om.L[i];
    var tm = rt60(bandpass(mm, sr, 1000, 0.7), sr, Math.round(0.05 * sr));
    ok(Math.abs(tm / 2.5 - 1) < 0.1, type + ': with modulation 1 the RT60 at 1 kHz is ' + r2(tm) + ' s for a 2.5 s setting');
    // damping: RT at the damping frequency is about half the low-frequency RT
    var od = ir(type, sr, { decay: 3, damping: 3000, lowCut: 20, highCut: 20000, mod: 0 }, 4), md = new Float64Array(od.L.length);
    for (i = 0; i < md.length; i++) md[i] = (od.L[i] + od.R[i]) / 2;
    var tl = rt60(bandpass(md, sr, 250, 1.4), sr, Math.round(0.05 * sr)), th = rt60(bandpass(md, sr, 3000, 4), sr, Math.round(0.05 * sr));
    ok(tl > 2.6 && th / tl > 0.4 && th / tl < 0.65, type + ': damping 3 kHz, decay 3 s: RT60 ' + r2(tl) + ' s at 250 Hz, ' + r2(th) + ' s at 3 kHz (ratio ' + r2(th / tl) + ', design 0.5)');
    // sample rates
    var rts = [44100, 48000, 96000].map(function (s) {
      var o = ir(type, s, { decay: 2, damping: 20000, lowCut: 20, highCut: 20000, mod: 0 }, 2.8), m = new Float64Array(o.L.length);
      for (var k = 0; k < m.length; k++) m[k] = o.L[k];
      return rt60(bandpass(m, s, 1000, 0.7), s, Math.round(0.05 * s));
    });
    ok(Math.max.apply(null, rts) / Math.min.apply(null, rts) < 1.05, type + ': decay 2 s at 44.1 / 48 / 96 kHz: ' + rts.map(r2).join(' / ') + ' s');
    // echo density (normalised, Abel and Huang 2006: the fraction of samples beyond one standard deviation in a 20 ms window over
    // erfc(1/sqrt 2); 1 for Gaussian noise). Mixing time here: the start of the first window after which every window is >= 0.8.
    function mixTime(dif) {
      var h = ir(type, sr, { decay: 2, damping: 20000, lowCut: 20, highCut: 20000, mod: 1, diffusion: dif }, 0.8).L, W = Math.round(0.02 * sr), erfc1 = 0.3173105078629141, ned = [], c, k2;
      for (c = 0; c + W < h.length; c += Math.round(0.005 * sr)) {
        var ss = 0; for (k2 = c; k2 < c + W; k2++) ss += h[k2] * h[k2];
        var sd = Math.sqrt(ss / W), cnt = 0; for (k2 = c; k2 < c + W; k2++) if (Math.abs(h[k2]) > sd) cnt++;
        ned.push([c / sr, cnt / W / erfc1]);
      }
      var t = -1; for (c = ned.length - 1; c >= 0; c--) { if (ned[c][1] < 0.8) break; t = ned[c][0]; }
      return t;
    }
    var tMix = mixTime(1), tMix0 = mixTime(0);
    ok(tMix > 0 && tMix < 0.3 && (tMix0 < 0 || tMix <= tMix0), type + ': echo density stays >= 0.8 from ' + r2(tMix * 1000) + ' ms (diffusion 1); diffusion 0: ' + (tMix0 > 0 ? r2(tMix0 * 1000) + ' ms' : 'not within 0.8 s'));
    // DC: 0.5 for 4 s at mix 1 (decay 1 s, so the step's own tail is gone): the wet output's mean over the last 0.5 s
    var dc = new Float32Array(4 * sr); dc.fill(0.5);
    var od2 = run(type, sr, dc, dc, { mix: 1, decay: 1, lowCut: 20 }), mean = 0;
    for (i = 3.5 * sr; i < 4 * sr; i++) mean += od2.L[i] + od2.R[i];
    mean /= sr;
    ok(Math.abs(mean) < 1e-4, type + ': 0.5 DC in, wet mean over the last 0.5 s ' + mean.toExponential(2));
    var x = noise(sr / 2, 0.5, 5), a1 = run(type, sr, x, x, { mod: 1 }), a2 = run(type, sr, x, x, { mod: 1 });
    ok(same(a1.L, a2.L) && same(a1.R, a2.R), type + ': two runs are identical');
    // stereo: decorrelated tail
    var oc = ir(type, sr, { decay: 2, damping: 20000, lowCut: 20, highCut: 20000, mod: 1 }, 1.5), xl = 0, ll = 0, rr = 0;
    for (i = Math.round(0.1 * sr); i < oc.L.length; i++) { xl += oc.L[i] * oc.R[i]; ll += oc.L[i] * oc.L[i]; rr += oc.R[i] * oc.R[i]; }
    console.log('     ' + type + ': L/R correlation of the tail after 100 ms: ' + r3(xl / Math.sqrt(ll * rr)));
  });
})();

// ------------------------------------------------------------------ 4b. band width (bandwidth, ruling 19)
// pink noise (Paul Kellet's filter on the seeded noise); band measures by one FFT over 2^17 samples after 1 s: the band's
// correlation sum(L R) / sqrt(sum L^2 sum R^2) and its level from the bins inside the band (a brick-wall band)
function pink(n, seed) {
  var r = rng(seed), b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, o = new Float32Array(n);
  for (var i = 0; i < n; i++) {
    var w = r() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980; o[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.05; b6 = w * 0.115926;
  }
  return o;
}
function fftR(x, off, N) {
  var re = new Float64Array(N), im = new Float64Array(N), i, j = 0, k, len;
  for (i = 0; i < N; i++) re[i] = x[off + i] || 0;
  for (i = 1; i < N; i++) { var bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; } }
  for (len = 2; len <= N; len <<= 1) {
    var ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for (i = 0; i < N; i += len) { var cr = 1, ci = 0; for (k = 0; k < h; k++) { var a = i + k, b = a + h, vr = re[b] * cr - im[b] * ci, vi = re[b] * ci + im[b] * cr; re[b] = re[a] - vr; im[b] = im[a] - vi; re[a] += vr; im[a] += vi; var nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
  return [re, im];
}
function bandMeasure(L, R, sr, bands) {
  var N = 1 << 17, off = sr, A = fftR(L, off, N), B = fftR(R, off, N);
  return bands.map(function (bd) {
    var k0 = Math.ceil(bd[0] * N / sr), k1 = Math.floor(bd[1] * N / sr), ll = 0, rr = 0, lr = 0, ss = 0;
    for (var k = k0; k <= k1; k++) {
      ll += A[0][k] * A[0][k] + A[1][k] * A[1][k]; rr += B[0][k] * B[0][k] + B[1][k] * B[1][k]; lr += A[0][k] * B[0][k] + A[1][k] * B[1][k];
      var sr0 = A[0][k] + B[0][k], si = A[1][k] + B[1][k]; ss += sr0 * sr0 + si * si;
    }
    return { rho: lr / Math.sqrt(ll * rr), stereo: ll + rr, mono: ss };
  });
}
console.log('4b. bandwidth: three-band width and decorrelation (ruling 19)');
(function () {
  var BANDS = [[20, 300], [300, 1000], [1000, 3000], [3000, 10000], [10000, 20000]];
  [48000, 44100].forEach(function (sr) {
    if (QUICK && sr !== 48000) return;
    var n = sr + (1 << 17) + 256, x = pink(n, 7), y = pink(n, 9), xl = new Float32Array(n), xr = new Float32Array(n), i;
    for (i = 0; i < n; i++) { xl[i] = x[i] + 0.4 * y[i]; xr[i] = x[i] - 0.4 * y[i]; }
    var tag = ' (' + sr / 1000 + ' kHz)';
    // 1. defaults (ruling 1, the second option: LR4 bands sum to an all-pass, which the mid passes too): the magnitude is
    // flat, L and R get the same phase (the correlation of any input unchanged), a mono input stays mono
    var imp = new Float32Array(1 << 15); imp[0] = 1;
    var hi = run('bandwidth', sr, imp, imp, {}), H = fftR(hi.L, 0, 1 << 15), dev = 0, e;
    for (var k = Math.ceil(20 * (1 << 15) / sr); k <= Math.floor(20000 * (1 << 15) / sr); k++) dev = Math.max(dev, Math.abs(10 * Math.log10(H[0][k] * H[0][k] + H[1][k] * H[1][k])));
    var hs = run('bandwidth', sr, imp, new Float32Array(1 << 15), {}), Hs = fftR(hs.L, 0, 1 << 15), Hr = fftR(hs.R, 0, 1 << 15), devS = 0;
    for (k = Math.ceil(20 * (1 << 15) / sr); k <= Math.floor(20000 * (1 << 15) / sr); k++) devS = Math.max(devS, Math.abs(10 * Math.log10(Hs[0][k] * Hs[0][k] + Hs[1][k] * Hs[1][k])));
    var leak = peakAbs(hs.R);          // one-sided input: the other side stays silent (the side bands sum to the mid's all-pass)
    ok(dev <= 0.1 && devS <= 0.1 && leak < 1e-5, 'defaults (ruling 1, the second choice): the magnitude is flat within 0.1 dB from 20 Hz to 20 kHz, centre and one-sided input (largest ' + r3(Math.max(dev, devS)) + ' dB); a left-only impulse leaves the right silent (largest ' + leak.toExponential(1) + ')' + tag);
    var d0 = run('bandwidth', sr, xl, xr, {}), dm = run('bandwidth', sr, x, x, {}), md = bandMeasure(d0.L, d0.R, sr, BANDS), mi0 = bandMeasure(xl, xr, sr, BANDS), drho = 0, eM = 0;
    md.forEach(function (b, j) { drho = Math.max(drho, Math.abs(b.rho - mi0[j].rho)); });
    for (i = 0; i < n; i++) eM = Math.max(eM, Math.abs(dm.L[i] - dm.R[i]));
    ok(drho <= 0.01 && eM === 0, 'defaults: the correlation of stereo pink noise is unchanged in every band (largest change ' + r3(drho) + '; 0.01 allowed) and a mono input stays mono (L = R)' + tag);
    // 2. R1's check: mono pink noise, mid decorrelation 0.5 alone
    var o = run('bandwidth', sr, x, x, { midDecor: 0.5 }), m = bandMeasure(o.L, o.R, sr, BANDS), m0 = bandMeasure(x, x, sr, BANDS);
    var monoDb = m.map(function (b, j) { return 10 * Math.log10(b.mono / m0[j].mono); }), stDb = m.map(function (b, j) { return 10 * Math.log10(b.stereo / m0[j].stereo); });
    console.log('     midDecor 0.5, mono pink: rho ' + m.map(function (b, j) { return BANDS[j].join('-') + ' ' + r3(b.rho); }).join(', ') + '; mono sum re input ' + monoDb.map(r3).join(' / ') + ' dB; stereo level re input ' + stDb.map(r2).join(' / ') + ' dB; meters ' + o.kernel.rho.map(r3).join(' / '));
    ok(m[1].rho < 0.5, 'R1: midDecor 0.5 moves rho 300 Hz-1 kHz under 0.5 (' + r3(m[1].rho) + ')' + tag);
    ok(Math.abs(m[3].rho - 1) <= 0.02, 'R1: rho 3-10 kHz stays 1.00 within 0.02 (' + r3(m[3].rho) + ')' + tag);
    ok(monoDb.every(function (v) { return Math.abs(v) <= 0.2; }), 'R1 and ruling 2: the summed level (L+R) is the input\'s within 0.2 dB in every band (largest ' + r3(Math.max.apply(null, monoDb.map(Math.abs))) + ' dB)' + tag);
    // the meter against the FFT measure of the same output over its mid band (xLow-xHigh)
    var mm = bandMeasure(o.L, o.R, sr, [[300, 3000]])[0];
    ok(o.kernel.rho[1] !== null && Math.abs(o.kernel.rho[1] - mm.rho) <= 0.05, 'the mid band\'s rho meter reads ' + r3(o.kernel.rho[1]) + ' against ' + r3(mm.rho) + ' measured 300 Hz-3 kHz (within 0.05; LR8 band, 300 ms)' + tag);
    // 3. ruling 2 at any setting: the mono sum of the output is the mono sum of the input (the side alone is changed; the mid
    // passes the crossovers' all-pass, so its magnitude is kept and its samples are those of the defaults)
    var worst = 0, wsd = 0, sets = [{ lowWidth: 3, midWidth: 0, highWidth: 2, lowDecor: 1, midDecor: 1, highDecor: 1, xLow: 80, xHigh: 10000, monoBelow: 500 },
      { lowWidth: 0, midWidth: 2.5, highWidth: 0.3, lowDecor: 0.2, midDecor: 0.7, highDecor: 0, xLow: 1000, xHigh: 1000, monoBelow: 0 },
      { midWidth: 3, highDecor: 0.6, monoBelow: 120, xLow: 450, xHigh: 2200 }];
    sets.forEach(function (P) {
      var q = run('bandwidth', sr, xl, xr, P), mq = bandMeasure(q.L, q.R, sr, BANDS), mi = bandMeasure(xl, xr, sr, BANDS), q0 = run('bandwidth', sr, xl, xr, { xLow: P.xLow, xHigh: P.xHigh });
      mq.forEach(function (b, j) { worst = Math.max(worst, Math.abs(10 * Math.log10(b.mono / mi[j].mono))); });
      for (i = 0; i < n; i++) wsd = Math.max(wsd, Math.abs((q.L[i] + q.R[i]) - (q0.L[i] + q0.R[i])));
    });
    ok(worst <= 0.2 && wsd < 1e-6, 'ruling 2: at three extreme settings the mono sum L+R matches the input\'s within 0.2 dB in every band (largest ' + r3(worst) + ' dB), and is that of the defaults sample for sample (largest difference ' + wsd.toExponential(1) + ')' + tag);
    // 4. ruling 3: a mono input stays mono with every decorrelation at 0, whatever the widths; becomes stereo when one is above 0
    var a = run('bandwidth', sr, x, x, { lowWidth: 3, midWidth: 0, highWidth: 2, monoBelow: 200 }), b = run('bandwidth', sr, x, x, { highDecor: 0.3 }), dLR = 0, dLR2 = 0;
    for (i = 0; i < n; i++) { dLR = Math.max(dLR, Math.abs(a.L[i] - a.R[i])); dLR2 = Math.max(dLR2, Math.abs(b.L[i] - b.R[i])); }
    ok(dLR === 0 && dLR2 > 1e-3, 'ruling 3: a mono input stays mono (L = R) with decorrelation 0 at any width; highDecor 0.3 makes it stereo (largest L-R ' + r3(dLR2) + ')' + tag);
    // 5. equal widths are exact: 0 is mono, 2 doubles the side
    var w0 = run('bandwidth', sr, xl, xr, { lowWidth: 0, midWidth: 0, highWidth: 0 }), w2 = run('bandwidth', sr, xl, xr, { lowWidth: 2, midWidth: 2, highWidth: 2 }), e0 = 0, e2 = 0;
    for (i = 0; i < n; i++) { e0 = Math.max(e0, Math.abs(w0.L[i] - w0.R[i])); e2 = Math.max(e2, Math.abs((w2.L[i] - w2.R[i]) - 2 * (d0.L[i] - d0.R[i]))); }
    ok(e0 === 0 && e2 < 1e-6, 'equal widths act on the whole side: 0 gives L = R exactly, 2 gives twice the side (largest error ' + e2.toExponential(1) + ')' + tag);
    // not counted: how far the defaults are from the input sample for sample (they are not a null: the all-pass turns the phase)
    var eN = 0, eI = 0; for (i = sr; i < n; i++) { eN += (d0.L[i] - xl[i]) * (d0.L[i] - xl[i]); eI += xl[i] * xl[i]; }
    console.log('     not counted: the defaults against the input, sample for sample: ' + r2(10 * Math.log10(eN / eI)) + ' dB re the input (no null: the crossovers\' all-pass turns the phase; the magnitude row above is the one that holds)' + tag);
    // 6. ruling 2 while the controls move: widths and amounts stepped every 50 ms (the kernel glides them over a block); the
    // mono sum stays that of the defaults sample for sample
    var mv = run('bandwidth', sr, xl, xr, {}, { paramsAt: function (t) { var q = Math.floor(t / 0.05) % 4; return [{ lowWidth: 3, midDecor: 1 }, { midWidth: 0, highDecor: 0.7 }, { highWidth: 2.5, lowDecor: 0.4, monoBelow: 300 }, {}][q]; } }), eMv = 0, big = 0;
    for (i = 0; i < n; i++) { eMv = Math.max(eMv, Math.abs((mv.L[i] + mv.R[i]) - (d0.L[i] + d0.R[i]))); big = Math.max(big, Math.abs(mv.L[i]), Math.abs(mv.R[i])); }
    ok(eMv < 1e-6 && big < 4, 'ruling 2 while the controls move (stepped every 50 ms): L+R is still that of the defaults sample for sample (largest difference ' + eMv.toExponential(1) + '), largest |sample| ' + r2(big) + tag);
    // 7. no latency: an impulse comes out starting on the same sample, at every setting tried
    var lat = [{}, { midDecor: 1, lowDecor: 1, highDecor: 1 }, { xLow: 80, xHigh: 10000, monoBelow: 500, lowWidth: 3 }].map(function (P) {
      var im = new Float32Array(2048), z = new Float32Array(2048); im[700] = 1;
      var q = run('bandwidth', sr, im, z, P), f = -1; for (var t = 0; t < 2048; t++) if (q.L[t] !== 0 || q.R[t] !== 0) { f = t; break; }
      return { first: f, rep: q.latency };
    });
    ok(lat.every(function (v) { return v.first === 700 && v.rep === 0; }), 'ruling 4, no latency: an impulse at sample 700 starts coming out at sample ' + lat.map(function (v) { return v.first; }).join(', ') + ' (defaults, all decorrelation, extreme crossovers); reported latency ' + lat.map(function (v) { return v.rep; }).join(', ') + tag);
  });
  // 8. one band's width: highWidth 0 narrows 10-20 kHz to mono and leaves 20-300 Hz as it was
  var sr = 48000, n = sr + (1 << 17) + 256, x = pink(n, 7), y = pink(n, 9), xl = new Float32Array(n), xr = new Float32Array(n), i;
  for (i = 0; i < n; i++) { xl[i] = x[i] + 0.4 * y[i]; xr[i] = x[i] - 0.4 * y[i]; }
  var hw = run('bandwidth', sr, xl, xr, { highWidth: 0 }), HB = [[20, 300], [300, 1000], [10000, 20000]], h0 = bandMeasure(hw.L, hw.R, sr, HB), hin = bandMeasure(xl, xr, sr, HB);
  ok(h0[2].rho > 0.999 && Math.abs(h0[0].rho - hin[0].rho) < 0.01 && Math.abs(h0[1].rho - hin[1].rho) < 0.02, 'one band alone: highWidth 0 makes 10-20 kHz mono (rho ' + r3(h0[2].rho) + ') and leaves 20-300 Hz at ' + r3(h0[0].rho) + ' (input ' + r3(hin[0].rho) + '), 300 Hz-1 kHz at ' + r3(h0[1].rho) + ' (input ' + r3(hin[1].rho) + ')');
  // 9. determinism and latency 0
  var r1 = run('bandwidth', sr, xl, xr, { midDecor: 0.5, highWidth: 0.5 }), r2_ = run('bandwidth', sr, xl, xr, { midDecor: 0.5, highWidth: 0.5 });
  ok(same(r1.L, r2_.L) && same(r1.R, r2_.R) && r1.latency === 0, 'two runs are identical; latency 0');
  // 10. CPU per 128-frame block, not counted: the kernel against a mid/side widener written the same way in JS
  var K = new FX.KERNELS.bandwidth(sr), P = FX.readParams('bandwidth', { midDecor: 0.5, highWidth: 0.6 }), bl = xl.slice(0, 128), br = xr.slice(0, 128), oL = new Float32Array(128), oR = new Float32Array(128), it = QUICK ? 2000 : 20000, t0, t1, j;
  t0 = process.hrtime.bigint(); for (j = 0; j < it; j++) K.process(bl, br, oL, oR, 128, P); t1 = process.hrtime.bigint();
  var usB = Number(t1 - t0) / 1e3 / it, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  t0 = process.hrtime.bigint();
  for (j = 0; j < it; j++) for (i = 0; i < 128; i++) { var M = (bl[i] + br[i]) * 0.5, S = (bl[i] - br[i]) * 0.5 * 1.2, yy = 0.9 * S - 1.8 * x1 + 0.9 * x2 + 1.79 * y1 - 0.8 * y2; x2 = x1; x1 = S; y2 = y1; y1 = yy; oL[i] = M + yy; oR[i] = M - yy; }
  t1 = process.hrtime.bigint();
  var usW = Number(t1 - t0) / 1e3 / it;
  console.log('     CPU, not counted: bandwidth ' + r2(usB) + ' us per 128-frame block (' + r2(usB / (128 / sr * 1e6) * 100) + ' % of one core at 48 kHz); a JS mid/side widener with its high-pass ' + r2(usW) + ' us');
})();

// ------------------------------------------------------------------ 5. robustness
console.log('5. every control at its ends with noise, silence, DC, a full-scale square and non-finite input');
(function () {
  var sr = 48000, n = QUICK ? 6144 : 24576, i;
  var inputs = { noise: noise(n, 1, 9), silence: new Float32Array(n), dc: new Float32Array(n).fill(1), square: (function () { var a = new Float32Array(n); for (i = 0; i < n; i++) a[i] = (i % 96) < 48 ? 1 : -1; return a; })(),
    nonfinite: (function () { var a = noise(n, 1, 13); for (i = 0; i < n; i += 97) a[i] = [NaN, Infinity, -Infinity, 1e30][(i / 97) % 4 | 0]; return a; })() };
  ['comp', 'truepeak', 'plate', 'room', 'bandwidth'].forEach(function (type) {
    var rows = FX.PARAMS[type], sets = [{}], lo = {}, hi = {};
    rows.forEach(function (r) { var a = {}; a[r[0]] = r[1]; sets.push(a); var b = {}; b[r[0]] = r[2]; sets.push(b); lo[r[0]] = r[1]; hi[r[0]] = r[2]; });
    sets.push(lo, hi, { NaN: 1, threshold: NaN, decay: Infinity, ceiling: -Infinity });
    var bad = 0, worst = 0, runs = 0;
    sets.forEach(function (P) {
      Object.keys(inputs).forEach(function (k) {
        var x = inputs[k], o = run(type, sr, x, x, P, type === 'comp' ? { key: [x, x] } : null);
        runs++;
        for (i = 0; i < n; i++) {
          if (!isFinite(o.L[i]) || !isFinite(o.R[i])) { bad++; break; }
          var m = Math.max(Math.abs(o.L[i]), Math.abs(o.R[i])); if (m > worst) worst = m;
        }
      });
    });
    var bound = type === 'comp' ? 1e30 : 1000;   // comp: make-up +24 dB on a 1e30 sample is finite and large by design
    ok(bad === 0, type + ': ' + runs + ' runs (' + sets.length + ' settings x ' + Object.keys(inputs).length + ' inputs), every sample finite; largest |output| ' + (worst > 1e6 ? worst.toExponential(2) : r2(worst)));
    if (type !== 'comp') ok(worst < bound, type + ': output bounded (largest |sample| ' + r2(worst) + ')');
  });
})();

// ------------------------------------------------------------------ 6. node side on the fake context
console.log('6. processors.js on a context without AudioWorklet (fake): fallback');
(function () {
  if (!Proc || !Fake) { ok(false, 'processors.js could not be loaded'); return; }
  var c = new Fake(48000);
  [['comp', 'compressor'], ['truepeak', 'limiter'], ['plate', 'reverb'], ['room', 'reverb']].forEach(function (pair) {
    var p = Proc.create(c, pair[0], {});
    ok(p.type === pair[0] && p.engine === 'fallback' && p.inner && p.inner.type === pair[1], pair[0] + ': engine ' + p.engine + ', wraps the existing ' + (p.inner && p.inner.type));
    var okAll = true;
    for (var k in p.spec) if (p.spec.hasOwnProperty(k)) {
      var s = p.spec[k];
      if (typeof s.value === 'number') okAll = p.set(k, s.max) && p.set(k, s.min, { at: 1, ramp: 0.5 }) && okAll;
      else if (typeof s.value === 'boolean') okAll = p.set(k, !s.value) && okAll;
    }
    ok(okAll && p.input && p.output && p.input.connections.length > 0, pair[0] + ': every control accepted, input wired');
    p.dispose();
  });
  var cp = Proc.create(c, 'comp', {}), src = c.createGain();
  ok(!!cp.key && Proc.connectKey(cp, src) === true && src.connections.indexOf(cp.key) >= 0 && cp.params.extKey === true, 'connectKey(comp, node) wires the node to proc.key and turns extKey on');
  var ch = Proc.chain(c, [{ type: 'comp', name: 'duck', key: 'kick', threshold: -30 }, 'filter']);
  ok(ch.get('duck').keySource === 'kick' && ch.get('duck').keyTap === 'post', 'chain spec key: "kick" is kept as proc.keySource (tap post by default)');
  var kickOut = c.createGain(), asked = [];
  var nk = Proc.wireKeys(ch, function (name, tap) { asked.push(name + ':' + tap); return name === 'kick' ? kickOut : null; });
  ok(nk === 1 && kickOut.connections.indexOf(ch.get('duck').key) >= 0 && asked.join() === 'kick:post', 'wireKeys resolves the source and connects it (' + asked.join() + ')');
  ok(Proc.wireKeys(ch, function () { return kickOut; }) === 1 && kickOut.connections.filter(function (x) { return x === ch.get('duck').key; }).length === 1, 'wireKeys is idempotent (one connection after a second pass)');
  ok(Proc.presets('comp').length >= 3 && Proc.presets('plate').length >= 2 && Proc.presets('room').length >= 2 && Proc.presets('truepeak').length >= 2, 'presets: comp ' + Proc.presets('comp').length + ', truepeak ' + Proc.presets('truepeak').length + ', plate ' + Proc.presets('plate').length + ', room ' + Proc.presets('room').length);
  var allValid = true;
  ['comp', 'truepeak', 'plate', 'room'].forEach(function (t) {
    Proc.presets(t).forEach(function (pr) { var p = Proc.create(null, t); for (var k in pr.params) if (pr.params.hasOwnProperty(k)) { if (!p.set(k, pr.params[k]) || (typeof pr.params[k] === 'number' && p.params[k] !== pr.params[k])) { allValid = false; console.log('     preset ' + pr.name + ': ' + k + ' out of range or unknown'); } } });
  });
  ok(allValid, 'every preset value is a control of its type and within its range');
  // bandwidth (ruling 19): its own plain-node fallback (no wrapped unit)
  var bw = Proc.create(c, 'bandwidth', {}), okBw = true;
  for (var kb in bw.spec) if (bw.spec.hasOwnProperty(kb)) okBw = bw.set(kb, bw.spec[kb].max) && bw.set(kb, bw.spec[kb].min, { at: 1, ramp: 0.5 }) && okBw;
  ok(bw.type === 'bandwidth' && bw.engine === 'fallback' && !bw.inner && bw.latency === 0 && bw.node && bw.node.rho === null && okBw && bw.input.connections.length > 0,
    'bandwidth: engine ' + bw.engine + ' (plain nodes, no wrapped unit), latency 0, node.rho null (no meters without the worklet), every control accepted');
  bw.dispose();
  var bwp = Proc.presets('bandwidth'), bwValid = bwp.length >= 3;
  bwp.forEach(function (pr) { var p = Proc.create(null, 'bandwidth'); for (var k in pr.params) if (pr.params.hasOwnProperty(k)) if (!p.set(k, pr.params[k]) || p.params[k] !== pr.params[k]) bwValid = false; });
  ok(bwValid, 'bandwidth presets: ' + bwp.map(function (x) { return x.name; }).join(', ') + ' (every value a control, in range)');
})();

// ------------------------------------------------------------------ 7. key routing in the engine (fake context, Node)
// a song document with a kick on the four beats and a bass under it; the bass's comp is keyed from the kick
var STEPS16 = 16;
function duckDoc(key, opts) {
  opts = opts || {};
  var kc = [], bc = [], i;
  for (i = 0; i < STEPS16; i++) { kc.push(i % 4 === 0 ? { vel: 1 } : null); bc.push({ vel: 0.9 }); }
  var comp = { type: 'comp', threshold: -40, ratio: 10, knee: 0, attack: 0.001, release: 0.06 };
  if (key) comp.key = key;
  if (opts.tap) comp.keyTap = opts.tap;
  if (opts.noComp) comp = null;
  if (opts.unity === 'comp') comp = { type: 'comp', ratio: 1, threshold: 0 };
  else if (opts.unity === 'plate' || opts.unity === 'room') comp = { type: opts.unity, mix: 0 };
  else if (opts.unity === 'truepeak') comp = { type: 'truepeak', ceiling: 0 };
  return { v: 1, name: 'duck', bpm: 124, swing: 0, progression: ['C'], sends: {},
    sections: [{ name: 'a', bars: opts.bars || 4, play: { kick: 'A', bass: opts.noBass ? null : 'A' } }],
    tracks: [
      { name: 'bass', inst: 'bass', note: 'C2', gate: 1, gain: 0.8, chain: comp ? [comp] : [], variants: { A: { bars: 1, cells: bc } } },
      { name: 'kick', inst: 'kick', gain: opts.kickGain == null ? 0.8 : opts.kickGain, variants: { A: { bars: 1, cells: kc } } }
    ] };
}
function engineSandbox() {
  var sb = { console: { warn: function () {}, log: function () {}, error: console.error }, setInterval: setInterval, clearInterval: clearInterval, setTimeout: setTimeout, clearTimeout: clearTimeout,
    Promise: Promise, Float32Array: Float32Array, Uint8Array: Uint8Array, ArrayBuffer: ArrayBuffer, DataView: DataView, WeakMap: WeakMap, Math: Math };
  sb.window = sb; sb.globalThis = sb;
  var c = vm.createContext(sb);
  ['core', 'synths', 'drums', 'worklets', 'classics', 'programs', 'processors', 'songdoc', 'sequencer', 'song', 'host', 'project'].forEach(function (f) {
    var file = path.join(ROOT, 'app', 'engine', f + '.js');
    if (fs.existsSync(file)) vm.runInContext(fs.readFileSync(file, 'utf8'), c, { filename: f + '.js' });
  });
  return sb;
}
function keyedTo(proc, node) { return !!(proc && node && node.connections.indexOf(proc.key) >= 0); }
async function section7() {
  console.log('7. key routing and inserts: sequencer, Song.build, Host.setKey, addInsert, removeInsert, moveInsert, the document, meters (fake context)');
  var sb;
  try { sb = engineSandbox(); } catch (e) { ok(false, 'engine loads in Node: ' + e.message); return; }
  var S = sb.Sequencer, SD = sb.SongDoc, H = sb.Host, P = sb.Project;
  // 7a. the sequencer: a key named before its source exists is wired when the source is added
  var c = new Fake(48000), seq = S.create(c, { bpm: 124 });
  ok(typeof seq.keySource === 'function' && typeof seq.wireKeys === 'function', 'seq.keySource and seq.wireKeys exist');
  var bass = seq.addTrack('bass', { inst: 'bass', note: 'C2', chain: [{ type: 'comp', key: 'kick' }] });
  var cb = bass.chain.procs[0];
  ok(cb.params.extKey === false && !cb._keyFrom, 'a key naming a track not yet added: Self for now (extKey off), no throw');
  var kick = seq.addTrack('kick', { inst: 'kick' });
  ok(keyedTo(cb, kick.channel.output) && cb.params.extKey === true, 'adding the kick wires its channel output (post-fader) to the bass comp key, extKey on');
  ok(seq.keySource('kick') === kick.channel.output && seq.keySource('kick', 'pre') === kick.inst.out && seq.keySource('nope') === null, 'keySource: post = channel output, pre = instrument output, missing = null');
  var n0 = kick.channel.output.connections.length;
  ok(seq.wireKeys() === 1 && kick.channel.output.connections.length === n0, 'wireKeys again: 1 key, no second connection (idempotent)');
  var threw = false, miss;
  try { miss = seq.addTrack('pad', { inst: 'bass', chain: [{ type: 'comp', key: 'ghost' }] }); } catch (e) { threw = true; }
  ok(!threw && miss && miss.chain.procs[0].params.extKey === false && !miss.chain.procs[0]._keyFrom, 'a key naming a missing track falls back to Self without throwing');
  var self = seq.addTrack('lead', { inst: 'bass', chain: [{ type: 'comp', key: 'lead' }] });
  ok(self.chain.procs[0].params.extKey === false, 'a key naming its own track falls back to Self');
  // a loop: a keyed from b, b keyed from a (post-fader) -> the second, in track order, falls back
  var s2 = S.create(new Fake(48000), { bpm: 124 });
  var ta = s2.addTrack('a', { inst: 'bass', chain: [{ type: 'comp', key: 'b' }] });
  var tb = s2.addTrack('b', { inst: 'bass', chain: [{ type: 'comp', key: 'a' }] });
  var aOn = ta.chain.procs[0].params.extKey, bOn = tb.chain.procs[0].params.extKey;
  ok(aOn !== bOn && (aOn || bOn), 'a post-fader key loop (a from b, b from a): one is wired, the other falls back to Self (a ' + aOn + ', b ' + bOn + ')');
  var s3 = S.create(new Fake(48000), { bpm: 124 });
  var pa = s3.addTrack('a', { inst: 'bass', chain: [{ type: 'comp', key: 'b', keyTap: 'pre' }] });
  var pb = s3.addTrack('b', { inst: 'bass', chain: [{ type: 'comp', key: 'a', keyTap: 'pre' }] });
  ok(pa.chain.procs[0].params.extKey && pb.chain.procs[0].params.extKey && keyedTo(pa.chain.procs[0], pb.inst.out), 'pre-fader keys cannot loop: both wired, from the instrument outputs');
  // panic and stop keep the wiring
  try { seq.play && seq.play(); seq.stop && seq.stop(); } catch (e) {}
  ok(keyedTo(cb, kick.channel.output) && cb.params.extKey === true, 'play and stop (panic) leave the key wired');

  // 7b. Song.build from a document
  var doc = SD.load(duckDoc('kick'));
  var s4 = S.create(new Fake(48000), { bpm: 124 }); sb.Song.build(s4, doc);
  ok(keyedTo(s4.tracks.bass.chain.procs[0], s4.tracks.kick.channel.output), 'Song.build: the document entry key: "kick" wires the bass comp from the kick');

  // 7c. Host.setKey, save and open, an older file without key
  var host = H.create({ context: new Fake(48000), doc: SD.load(duckDoc(null)) });
  await host.start();
  ok(typeof host.setKey === 'function', 'Host.setKey exists');
  var e0 = host.document().tracks[0].chain[0];
  ok(e0.key === undefined && host.engine().tracks.bass.chain.procs[0].params.extKey === false, 'an older document with no key loads: Self');
  ok(host.setKey('bass', 0, 'kick') === true && host.document().tracks[0].chain[0].key === 'kick', 'Host.setKey(bass, 0, kick) stores key: "kick" on the insert');
  ok(keyedTo(host.engine().tracks.bass.chain.procs[0], host.engine().tracks.kick.channel.output), 'after setKey the running engine is rewired');
  ok(host.setKey('bass', 0, 'bass') === false && host.setKey('bass', 7, 'kick') === false && host.setKey('ghost', 0, 'kick') === false, 'setKey refuses its own track, a missing insert, a missing track');
  var json = P.serialize(host.document()), back = P.parse(json);
  ok(back.tracks[0].chain[0].key === 'kick', 'Project.serialize then parse keeps key: "kick"');
  host.loadDocument(back);
  ok(keyedTo(host.engine().tracks.bass.chain.procs[0], host.engine().tracks.kick.channel.output), 'the reopened document is wired again');
  ok(host.setKey('bass', 0, 'self') === true && host.document().tracks[0].chain[0].key === undefined && host.engine().tracks.bass.chain.procs[0].params.extKey === false, 'setKey(bass, 0, "self") removes the key: Self again');
  var undid = host.editor().undo(); host.commit();
  ok(undid && host.document().tracks[0].chain[0].key === 'kick' && keyedTo(host.engine().tracks.bass.chain.procs[0], host.engine().tracks.kick.channel.output), 'setKey is one undo step: undo brings key: "kick" back, wired');
  // a document naming a track that is later removed
  host.loadDocument(back);
  var ed = host.editor(); ed.removeTrack('kick'); threw = false;
  try { host.commit(); } catch (e) { threw = true; }
  ok(!threw && host.engine().tracks.bass.chain.procs[0].params.extKey === false, 'removing the source track: the comp falls back to Self, no throw');

  // 7d. Host.addInsert, removeInsert, moveInsert (ruling 12): one undo step each, keys stored by track name
  var ih = H.create({ context: new Fake(48000), doc: SD.load(duckDoc(null)) });
  await ih.start();
  function names(t) { return (ih.document().tracks.filter(function (x) { return x.name === t; })[0].chain || []).map(function (e) { return e.name || e.type; }); }
  var u0 = ih.editor()._undo.length;
  ok(ih.addInsert('kick', 'filter') === 0 && names('kick').join() === 'filter' && ih.editor()._undo.length === u0 + 1, 'addInsert(kick, filter) -> index 0, one undo step');
  ok(ih.addInsert('bass', 'room', 0) === 0 && names('bass').join() === 'room,comp', 'addInsert(bass, room, 0) puts it first: ' + names('bass').join());
  ok(ih.addInsert('bass', 'comp') === 2 && names('bass').join() === 'room,comp,comp2' && !!ih.device('track:bass:comp2'), 'a second comp is named comp2 and has its own device');
  ok(ih.addInsert('bass', 'sidechain') === -1 && ih.addInsert('bass', 'nope') === -1 && ih.addInsert('ghost', 'comp') === -1, 'addInsert refuses sidechain, an unknown type, a missing track');
  ok(ih.setKey('bass', 1, 'kick') && ih.moveInsert('bass', 1, 0) && names('bass').join() === 'comp,room,comp2', 'moveInsert(bass, 1, 0): ' + names('bass').join());
  var kc = ih.document().tracks[0].chain[0];
  ok(kc.key === 'kick' && keyedTo(ih.engine().tracks.bass.chain.byName.comp, ih.engine().tracks.kick.channel.output), 'the key moves with its entry (stored by track name, not by index) and stays wired');
  ok(ih.moveInsert('bass', 0, 9) === false && ih.removeInsert('bass', 9) === false && ih.moveInsert('ghost', 0, 1) === false, 'moveInsert and removeInsert refuse indexes out of range and a missing track');
  ok(ih.removeInsert('kick', 0) && names('kick').length === 0 && keyedTo(ih.engine().tracks.bass.chain.byName.comp, ih.engine().tracks.kick.channel.output), 'removing an insert on the kick track: the bass comp stays keyed from the kick (its channel output)');
  ok(ih.removeInsert('bass', 2) && names('bass').join() === 'comp,room', 'removeInsert(bass, 2): ' + names('bass').join());
  var pj = P.parse(P.serialize(ih.document()));
  ih.loadDocument(pj);
  ok(names('bass').join() === 'comp,room' && ih.document().tracks[0].chain[0].key === 'kick' && keyedTo(ih.engine().tracks.bass.chain.byName.comp, ih.engine().tracks.kick.channel.output), 'Project serialize, parse and load: the inserts, their order and the key come back wired');
  var ih2 = H.create({ context: new Fake(48000), doc: SD.load(duckDoc(null)) });
  await ih2.start();
  var b0 = JSON.stringify(ih2.document().tracks[0].chain);
  ih2.addInsert('bass', 'plate'); ih2.moveInsert('bass', 1, 0); ih2.removeInsert('bass', 1);
  var steps = 0; while (ih2.editor().undo()) steps++;
  ih2.commit();
  ok(steps === 3 && JSON.stringify(ih2.document().tracks[0].chain) === b0, 'add, move, remove are three undo steps; undoing all restores the chain');

  // 7e. the master's true-peak stage (ruling 15): off by default, absent from older files, on survives save and parse
  var Pm = sb.Processors.master(new Fake(48000)), mtp = Pm.get('tp');
  ok(Pm.procs.length === 7 && Pm.procs[6] === mtp && mtp.type === 'truepeak' && mtp.params.on === false && mtp.engine === 'off' && mtp.latency === 0, 'the master ends with tp, a truepeak stage, off by default (engine off, latency 0)');
  ok(mtp.input.connections.length === 2 && !mtp.inner, 'off: no unit built inside, its input goes straight through (and to the bypass path)');
  var oh = H.create({ context: new Fake(48000), doc: SD.load(duckDoc(null)) });
  await oh.start();
  var old1 = P.serialize(oh.document()), reo = P.parse(old1);
  ok(!(oh.document().master && oh.document().master.tp) && !(reo.master && reo.master.tp) && oh.engine().master.get('tp').params.on === false, 'an older document has no tp: it loads, saves and parses without one, and the stage is off');
  oh.loadDocument(reo);
  ok(!(P.parse(P.serialize(oh.document())).master || {}).tp, 'reloaded and saved again: still no tp');
  oh.setParam('master.tp.on', true); oh.setParam('master.tp.ceiling', -0.3);
  ok(oh.document().master.tp.on === true && oh.document().master.tp.ceiling === -0.3 && oh.engine().master.get('tp').params.on === true && oh.engine().master.get('tp').engine === 'fallback', 'setParam master.tp.on true: stored in doc.master.tp, the stage is on (fallback limiter on the fake context)');
  var tpj = P.parse(P.serialize(oh.document()));
  oh.loadDocument(tpj);
  var tpr = oh.engine().master.get('tp');
  ok(tpj.master.tp.on === true && tpr.params.on === true && tpr.params.ceiling === -0.3, 'on survives Project serialize, parse and load (on ' + tpr.params.on + ', ceiling ' + tpr.params.ceiling + ')');
  ok(!!oh.device('master:tp') && oh.device('master:tp').type === 'truepeak', 'the stage is a master device, master:tp, of type truepeak (the truepeak face draws it)');

  // 7f. meters: comp and truepeak report gain reduction through Host.meter like the compressor
  var mh = H.create({ context: new Fake(48000), doc: SD.load({ v: 1, name: 'm', bpm: 120, swing: 0, progression: ['C'], sends: {}, sections: [{ name: 'a', bars: 1, play: {} }],
    tracks: [{ name: 'x', inst: 'bass', chain: [{ type: 'comp' }, { type: 'truepeak' }], variants: {} }] }) });
  await mh.start();
  var dc = mh.device('track:x:comp'), dt = mh.device('track:x:truepeak');
  if (dc && dc.ref && dc.ref.node) dc.ref.node.reduction = -6.5;
  if (dt && dt.ref && dt.ref.node) dt.ref.node.reduction = -1.25;
  var mc = mh.meter('track:x:comp'), mt = mh.meter('track:x:truepeak');
  ok(!!dc && !!dt && mc.reduction === -6.5 && mt.reduction === -1.25, 'Host.meter reduction for comp ' + mc.reduction + ' dB, truepeak ' + mt.reduction + ' dB (read from the unit node)');

  // 7g. bandwidth as an insert (ruling 19): added from the Host, its controls by a three-part path, saved and reopened
  var bh = H.create({ context: new Fake(48000), doc: SD.load(duckDoc(null, { noComp: true })) });
  await bh.start();
  var bi = bh.addInsert('bass', 'bandwidth'), bd = bh.device('track:bass:bandwidth');
  ok(bi === 0 && !!bd && bd.type === 'bandwidth' && bd.ref && bd.ref.engine === 'fallback' && bd.ref.node && bd.ref.node.rho === null, 'addInsert(bass, bandwidth): a device track:bass:bandwidth of type bandwidth (fallback on the fake context, node.rho null)');
  bh.setParam('bass.bandwidth.midDecor', 0.5); bh.setParam('bass.bandwidth.highWidth', 0.6); bh.setParam('bass.bandwidth.xHigh', 2500);
  var be = bh.document().tracks[0].chain[0], bp = bh.engine().tracks.bass.chain.procs[0];
  ok(be.midDecor === 0.5 && be.highWidth === 0.6 && be.xHigh === 2500 && bp.params.midDecor === 0.5 && bp.params.highWidth === 0.6 && bp.params.xHigh === 2500, 'the path bass.bandwidth.midDecor (and highWidth, xHigh) sets the unit and is stored on the insert');
  var bj = P.parse(P.serialize(bh.document()));
  bh.loadDocument(bj);
  var bp2 = bh.engine().tracks.bass.chain.procs[0];
  ok(bj.tracks[0].chain[0].type === 'bandwidth' && bp2.type === 'bandwidth' && bp2.params.midDecor === 0.5 && bp2.params.highWidth === 0.6 && bp2.params.xHigh === 2500 && bp2.params.lowWidth === 1, 'Project serialize, parse and load: the bandwidth insert comes back with its settings');
}

// ------------------------------------------------------------------ 8. offline render in headless Chromium: the bass is ducked
// Sequencer.render (OfflineAudioContext, the real worklets) of a bass under a four-on-the-floor kick; the bass's own signal is
// isolated two ways: (a) pre-fader key with the kick's fader at 0, so the output is the bass alone; (b) post-fader key, the
// bass = full mix minus a kick-only render. Level in 10-60 ms after each kick against 252-302 ms after it (the same place in
// the sixteenth), keyed and with Key = Self at the same settings.
var PLAYWRIGHT_PATH = process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright';
var CHROMIUM_PATH = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
var RENDER_PAGE = '<!doctype html><meta charset="utf-8"><title>fx-check</title>' +
  ['core', 'programs', 'synths', 'drums', 'worklets', 'classics', 'processors', 'songdoc', 'sequencer', 'song'].map(function (f) { return '<script src="/app/engine/' + f + '.js"></script>'; }).join('');
async function section8() {
  console.log('8. offline render (headless Chromium, real worklets): a bass under a four-on-the-floor kick');
  var playwright, http = require('http');
  try { playwright = require(PLAYWRIGHT_PATH); } catch (e) { ok(false, 'Playwright not found at ' + PLAYWRIGHT_PATH + ' (use --quick to skip this section)'); return; }
  var server = http.createServer(function (req, res) {
    var p = decodeURIComponent(req.url.split('?')[0]);
    var h = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cache-Control': 'no-store' };
    if (p === '/__render.html') { h['Content-Type'] = 'text/html; charset=utf-8'; res.writeHead(200, h); return res.end(RENDER_PAGE); }
    if (p === '/__render_nowl.html') { h['Content-Type'] = 'text/html; charset=utf-8'; res.writeHead(200, h); return res.end(RENDER_PAGE.replace('<script src="/app/engine/worklets.js"></script>', '')); }
    var file = path.normalize(path.join(ROOT, p));
    if (file.indexOf(ROOT) !== 0) { res.writeHead(403, h); return res.end(); }
    fs.readFile(file, function (e, d) {
      if (e) { res.writeHead(404, h); return res.end(); }
      h['Content-Type'] = /\.js$/.test(file) ? 'text/javascript; charset=utf-8' : 'application/octet-stream';
      res.writeHead(200, h); res.end(d);
    });
  });
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  var browser;
  try {
    browser = await playwright.chromium.launch({ executablePath: CHROMIUM_PATH, headless: true });
    var page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + server.address().port + '/__render.html');
    var docs = { keyedPre: duckDoc('kick', { tap: 'pre', kickGain: 0 }), selfPre: duckDoc(null, { kickGain: 0 }),
                 keyedPost: duckDoc('kick'), selfPost: duckDoc(null), kickOnly: duckDoc('kick', { noBass: true }),
                 dryPre: duckDoc(null, { kickGain: 0, noComp: true }) };
    var out = await page.evaluate(function (docs) {
      var SR = 48000;
      function rms(x, a, b) { var s = 0, n = 0; for (var i = Math.max(0, a); i < Math.min(x.length, b); i++) { s += x[i] * x[i]; n++; } return Math.sqrt(s / Math.max(1, n)); }
      function one(d) {
        var doc = SongDoc.load(d), engine = null;
        // the master's glue compressor, saturator and limiter are bypassed so the mix is linear (mix - kick = bass)
        return Sequencer.render(function (s) {
          Song.build(s, doc);
          if (s.ctx) { engine = s; ['glue', 'sat', 'limiter'].forEach(function (n) { var u = s.master.get(n); if (u && u.bypass) u.bypass(true); }); }
        }, { sampleRate: SR, tail: 0.3 }).then(function (buf) {
          var p = engine && engine.tracks.bass && engine.tracks.bass.chain.procs[0];
          return { L: Array.from(buf.getChannelData(0)), engine: p ? p.engine : null, extKey: p ? p.params.extKey : null, latency: p ? p.latency : null };
        });
      }
      var names = Object.keys(docs), res = {};
      return names.reduce(function (pr, n) { return pr.then(function () { return one(docs[n]).then(function (r) { res[n] = r; }); }); }, Promise.resolve()).then(function () {
        var beat = 60 / 124, t0 = 0.05, out = {};
        function measure(x) {
          var aft = 0, mid = 0, k = 0, finite = true, i;
          for (i = 0; i < x.length; i++) if (!isFinite(x[i])) { finite = false; break; }
          for (var b = 1; b < 15; b++) {                      // skip the first beat (the comp's state settles) and the last
            var tk = t0 + b * beat;
            aft += rms(x, Math.round((tk + 0.010) * SR), Math.round((tk + 0.060) * SR));
            mid += rms(x, Math.round((tk + 0.252) * SR), Math.round((tk + 0.302) * SR));
            k++;
          }
          aft /= k; mid /= k;
          return { after: 20 * Math.log10(Math.max(aft, 1e-12)), mid: 20 * Math.log10(Math.max(mid, 1e-12)), finite: finite };
        }
        function minus(a, b) { var r = new Float32Array(a.length); for (var i = 0; i < a.length; i++) r[i] = a[i] - (b[i] || 0); return r; }
        out.keyedPre = measure(res.keyedPre.L); out.selfPre = measure(res.selfPre.L);
        out.keyedPost = measure(minus(res.keyedPost.L, res.kickOnly.L)); out.selfPost = measure(minus(res.selfPost.L, res.kickOnly.L));
        out.kickOnlyPeak = 0; for (var i = 0; i < res.kickOnly.L.length; i++) out.kickOnlyPeak = Math.max(out.kickOnlyPeak, Math.abs(res.kickOnly.L[i]));
        // gain reduction trace of the pre-fader keyed bass against the bass with no comp, 10 ms bins over one beat (beats 1-14)
        out.trace = [];
        for (var q = 0; q < 48; q++) {
          var a = 0, z = 0;
          for (var bb = 1; bb < 15; bb++) { var s0 = Math.round((t0 + bb * beat + q * 0.01) * SR); a += rms(res.keyedPre.L, s0, s0 + 480); z += rms(res.dryPre.L, s0, s0 + 480); }
          out.trace.push(Math.round(20 * Math.log10(Math.max(a, 1e-12) / Math.max(z, 1e-12)) * 10) / 10);
        }
        out.meta = {}; names.forEach(function (n) { out.meta[n] = { engine: res[n].engine, extKey: res[n].extKey, latency: res[n].latency }; });
        return out;
      });
    }, docs);
    function d(m) { return r2(m.after - m.mid); }
    console.log('     keyed bass re no comp, dB per 10 ms from the kick: ' + out.trace.join(' '));
    console.log('     engine ' + out.meta.keyedPre.engine + '; extKey keyedPre ' + out.meta.keyedPre.extKey + ', selfPre ' + out.meta.selfPre.extKey + ', keyedPost ' + out.meta.keyedPost.extKey + '; comp latency ' + out.meta.keyedPre.latency + ' samples (lookahead 0); kick-only peak ' + r3(out.kickOnlyPeak));
    console.log('     pre-fader key, kick fader 0 (bass alone): keyed after ' + r2(out.keyedPre.after) + ' dB, mid ' + r2(out.keyedPre.mid) + ' dB; Self after ' + r2(out.selfPre.after) + ', mid ' + r2(out.selfPre.mid));
    console.log('     post-fader key, bass = mix - kick-only: keyed after ' + r2(out.keyedPost.after) + ' dB, mid ' + r2(out.keyedPost.mid) + ' dB; Self after ' + r2(out.selfPost.after) + ', mid ' + r2(out.selfPost.mid));
    ok(out.meta.keyedPre.engine === 'worklet' && out.meta.keyedPre.extKey === true && out.meta.keyedPost.extKey === true && out.meta.selfPre.extKey === false, 'the render runs the worklet comp; keyed renders have extKey on, Self renders off');
    ok(out.keyedPre.finite && out.selfPre.finite && out.keyedPost.finite && out.selfPost.finite, 'every rendered sample finite');
    ok(d(out.keyedPre) <= -10, 'pre-fader key: the bass is ducked after each kick by ' + d(out.keyedPre) + ' dB (re mid-beat), at most -10 dB');
    ok(Math.abs(d(out.selfPre)) <= 1.5, 'Key = Self, same settings: after-kick re mid-beat ' + d(out.selfPre) + ' dB (within 1.5 dB: not ducked)');
    ok(d(out.keyedPost) <= -10, 'post-fader key (the default): the bass is ducked after each kick by ' + d(out.keyedPost) + ' dB, at most -10 dB');
    ok(Math.abs(d(out.selfPost)) <= 1.5, 'post-fader, Key = Self: ' + d(out.selfPost) + ' dB (within 1.5 dB: not ducked)');

    // ruling 13: a mono track (the bass instrument) has the same level at centre with or without a unity unit. Before the
    // fix a unity comp raised it by 3.01 dB (the panner's equal-power law applies to a mono input only)
    async function monoLevels(pg) {
      return pg.evaluate(function (docs) {
        function lv(x) { var s = 0; for (var i = 4800; i < x.length; i++) s += x[i] * x[i]; return 20 * Math.log10(Math.sqrt(s / (x.length - 4800))); }
        var res = {}, names = Object.keys(docs);
        return names.reduce(function (pr, n) {
          return pr.then(function () {
            var d = SongDoc.load(docs[n]), eng = '';
            return Sequencer.render(function (s) { Song.build(s, d); if (s.ctx) { ['glue', 'sat', 'limiter'].forEach(function (u) { var x = s.master.get(u); if (x && x.bypass) x.bypass(true); }); var p = s.tracks.bass.chain.procs[0]; eng = p ? p.engine : 'none'; } }, { sampleRate: 48000, tail: 0.2 })
              .then(function (b) { res[n] = { L: lv(b.getChannelData(0)), R: lv(b.getChannelData(1)), engine: eng }; });
          });
        }, Promise.resolve()).then(function () { return res; });
      }, { none: duckDoc(null, { kickGain: 0, noComp: true, bars: 2 }), comp: duckDoc(null, { kickGain: 0, unity: 'comp', bars: 2 }),
           plate: duckDoc(null, { kickGain: 0, unity: 'plate', bars: 2 }), room: duckDoc(null, { kickGain: 0, unity: 'room', bars: 2 }),
           truepeak: duckDoc(null, { kickGain: 0, unity: 'truepeak', bars: 2 }) });
    }
    var mw = await monoLevels(page);
    function st(r, k) { return r3(r[k].L - r.none.L); }
    console.log('     mono bass, level re no insert (worklet): comp ' + st(mw, 'comp') + ' dB, plate (mix 0) ' + st(mw, 'plate') + ', room (mix 0) ' + st(mw, 'room') + ', truepeak (ceiling 0) ' + st(mw, 'truepeak') + '; L-R ' + r3(mw.comp.L - mw.comp.R));
    ok(mw.comp.engine === 'worklet' && Math.abs(mw.comp.L - mw.none.L) <= 0.05 && Math.abs(mw.comp.R - mw.none.R) <= 0.05, 'a mono track with a unity comp (worklet) keeps its level at centre: ' + st(mw, 'comp') + ' dB (within 0.05; was +3.01 before ruling 13)');
    ok(Math.abs(mw.plate.L - mw.none.L) <= 0.05 && Math.abs(mw.room.L - mw.none.L) <= 0.05, 'plate and room at mix 0 on a mono track: ' + st(mw, 'plate') + ' and ' + st(mw, 'room') + ' dB (within 0.05)');
    var pf = await browser.newPage();
    await pf.goto('http://127.0.0.1:' + server.address().port + '/__render_nowl.html');
    var mf = await monoLevels(pf);
    console.log('     not counted, the fallback (no worklets.js): engine ' + mf.comp.engine + '; comp ' + st(mf, 'comp') + ' dB, plate ' + st(mf, 'plate') + ', room ' + st(mf, 'room') + ', truepeak ' + st(mf, 'truepeak') + ' re no insert: the wrapped older units output stereo, and plain nodes cannot tell a mono input from a stereo one');

    // ruling 19: the bandwidth unit in a real context. The worklet against the kernel run here in Node on the same input;
    // the plain-node fallback (the page without worklets.js) against the worklet; mono input; latency; the rho meters
    var BN = 24000, bxl = new Float32Array(BN), bxr = new Float32Array(BN), bn1 = noise(BN, 0.25, 21), bn2 = noise(BN, 0.25, 22), bi2;
    for (bi2 = 0; bi2 < BN; bi2++) { bxl[bi2] = bn1[bi2] + 0.4 * bn2[bi2]; bxr[bi2] = bn1[bi2] - 0.4 * bn2[bi2]; }
    var bimp = new Float32Array(BN); bimp[1000] = 1;
    var BSETS = { defaults: {}, mids: { midDecor: 0.5 }, mixed: { xLow: 250, xHigh: 4000, lowWidth: 0, midWidth: 1.6, highWidth: 0.5, lowDecor: 0.2, midDecor: 0.6, highDecor: 0.3, monoBelow: 150 } };
    async function bwRender(pg) {
      return pg.evaluate(async function (a) {
        async function one(L, R, P) {
          var c = new OfflineAudioContext(2, L.length, 48000);
          if (typeof Worklets !== 'undefined') await Worklets.load(c);
          var p = Processors.create(c, 'bandwidth', P), b = c.createBuffer(R ? 2 : 1, L.length, 48000);
          b.getChannelData(0).set(L); if (R) b.getChannelData(1).set(R);
          var src = c.createBufferSource(); src.buffer = b; src.connect(p.input); p.output.connect(c.destination); src.start(0);
          var out = await c.startRendering();
          await new Promise(function (r) { setTimeout(r, 60); });          // the worklet's last meter message
          return { L: Array.from(out.getChannelData(0)), R: Array.from(out.getChannelData(1)), engine: p.engine, latency: p.latency, rho: p.node ? p.node.rho : undefined };
        }
        var res = {};
        for (var k in a.sets) res[k] = await one(a.L, a.R, a.sets[k]);
        res.monoWidths = await one(a.L, null, { lowWidth: 3, midWidth: 0, highWidth: 2, monoBelow: 200 });
        res.monoDecor = await one(a.L, null, { midDecor: 0.5 });
        res.impulse = await one(a.imp, a.imp, {});
        res.impulseDecor = await one(a.imp, null, { midDecor: 1, highDecor: 1 });
        return res;
      }, { L: Array.from(bxl), R: Array.from(bxr), imp: Array.from(bimp), sets: BSETS });
    }
    function maxDiff(a, b, c2, d2) { var m = 0; for (var q = 0; q < a.length; q++) m = Math.max(m, Math.abs(a[q] - b[q]), Math.abs(c2[q] - d2[q])); return m; }
    function firstNz(r) { for (var q = 0; q < r.L.length; q++) if (r.L[q] !== 0 || r.R[q] !== 0) return q; return -1; }
    function lrDiff(r) { var m = 0; for (var q = 0; q < r.L.length; q++) m = Math.max(m, Math.abs(r.L[q] - r.R[q])); return m; }
    function rmsDb(x) { var e = 0; for (var q = 4800; q < x.length; q++) e += x[q] * x[q]; return 10 * Math.log10(e / (x.length - 4800) + 1e-30); }
    var bwW = await bwRender(page), bwK = {}, eK = 0, sigPk = Math.max(peakAbs(bxl), peakAbs(bxr));
    Object.keys(BSETS).forEach(function (k) { bwK[k] = run('bandwidth', 48000, bxl, bxr, BSETS[k]); eK = Math.max(eK, maxDiff(bwW[k].L, bwK[k].L, bwW[k].R, bwK[k].R)); });
    ok(Object.keys(BSETS).every(function (k) { return bwW[k].engine === 'worklet'; }) && eK <= 1e-6, 'bandwidth in Chromium is the worklet, and its output is the kernel\'s on the same stereo noise at three settings (largest difference ' + eK.toExponential(1) + ', input peak ' + r3(sigPk) + ')');
    var mwL = rmsDb(bwW.monoWidths.L) - rmsDb(bxl);
    ok(lrDiff(bwW.monoWidths) === 0 && lrDiff(bwW.monoDecor) > 1e-3, 'ruling 3 in the worklet: a one-channel source stays mono (L = R exactly) with widths 3 / 0 / 2 and decorrelation 0; midDecor 0.5 makes it stereo (largest L-R ' + r3(lrDiff(bwW.monoDecor)) + ')');
    ok(Math.abs(mwL + 3.0103) <= 0.05, 'ruling 13 holds for this unit too: a one-channel source comes out 3.01 dB down on each side (' + r3(mwL) + ' dB), so the track keeps its level at centre');
    ok(firstNz(bwW.impulse) === 1000 && firstNz(bwW.impulseDecor) === 1000 && bwW.impulse.latency === 0 && bwW.mixed.latency === 0, 'ruling 4, no latency (worklet): an impulse at sample 1000 starts coming out at sample ' + firstNz(bwW.impulse) + ' (defaults) and ' + firstNz(bwW.impulseDecor) + ' (decorrelation on); reported latency ' + bwW.impulse.latency);
    var rw = bwW.monoDecor.rho, rd = bwW.defaults.rho;
    console.log('     rho meters after the render (low / mid / high): mono noise with midDecor 0.5 ' + (rw ? rw.map(function (v) { return v === null ? 'null' : r3(v); }).join(' / ') : rw) + '; the stereo noise at the defaults ' + (rd ? rd.map(function (v) { return v === null ? 'null' : r3(v); }).join(' / ') : rd));
    ok(!!rw && typeof rw[1] === 'number' && Math.abs(rw[1] - 1 / 3) <= 0.1 && rw[0] > 0.9 && rw[2] > 0.9, 'the rho meters reach proc.node.rho from the worklet: mono noise with midDecor 0.5 reads ' + (rw ? r3(rw[1]) : rw) + ' in the mid band (1/3 expected, within 0.1) and over 0.9 in the other two');
    var bwF = await bwRender(pf), eF = 0, eFk = {};
    Object.keys(BSETS).forEach(function (k) { eFk[k] = maxDiff(bwF[k].L, bwW[k].L, bwF[k].R, bwW[k].R); eF = Math.max(eF, eFk[k]); });
    console.log('     fallback against worklet, largest sample difference: ' + Object.keys(BSETS).map(function (k) { return k + ' ' + eFk[k].toExponential(1) + ' (' + r2(db(eFk[k] / sigPk)) + ' dB re the input peak)'; }).join(', '));
    ok(Object.keys(BSETS).every(function (k) { return bwF[k].engine === 'fallback'; }) && eF <= sigPk * 1e-4, 'the plain-node fallback (page without worklets.js) matches the worklet on the same stereo noise at three settings within -80 dB of the input peak (largest ' + r2(db(eF / sigPk)) + ' dB)');
    var mfL = rmsDb(bwF.monoWidths.L) - rmsDb(bxl);
    ok(lrDiff(bwF.monoWidths) === 0 && lrDiff(bwF.monoDecor) > 1e-3 && firstNz(bwF.impulse) === 1000 && bwF.impulse.latency === 0 && bwF.defaults.rho === null, 'the fallback: a one-channel source stays mono with decorrelation 0 and becomes stereo with it, an impulse at sample 1000 starts at ' + firstNz(bwF.impulse) + ', latency 0, no meters (node.rho null)');
    console.log('     not counted, the fallback on a one-channel source: ' + r3(mfL) + ' dB re the input on each side (the worklet: ' + r3(mwL) + '); plain nodes cannot tell a mono input from a stereo one, so the 3 dB step of ruling 13 is not corrected there');

    // ruling 15: the master chain with tp off and on (ceiling -1 dBTP) on a signal whose inter-sample peaks the
    // limiter's sample clipper lets through: a 12 kHz sine at 45 degrees, raised until the clipper works
    var mt = await page.evaluate(async function () {
      var SR = 48000, N = SR;
      async function one(on, click) {
        var c = new OfflineAudioContext(2, N, SR); await Worklets.load(c);
        var m = Processors.master(c);
        // V4's master: glue and saturator bypassed, the limiter at the top with its sample clipper at -0.55 dBFS
        m.get('glue').bypass(true); m.get('sat').bypass(true);
        m.set('limiter.threshold', -1.5); m.set('limiter.ceiling', 0); m.set('limiter.clip', -0.55);
        if (on) { m.set('tp.ceiling', -1); m.set('tp.on', true); }
        var b = c.createBuffer(2, N, SR), L = b.getChannelData(0), R = b.getChannelData(1);
        if (click) L[24000] = R[24000] = 0.05;
        else for (var i = 0; i < N; i++) { L[i] = R[i] = 2 * Math.sin(2 * Math.PI * 12000 * i / SR + Math.PI / 4) * Math.min(1, i / 2400); }
        var src = c.createBufferSource(); src.buffer = b; src.connect(m.input); m.output.connect(c.destination); src.start(0);
        var out = await c.startRendering(), tp = m.get('tp');
        return { L: Array.from(out.getChannelData(0)), R: Array.from(out.getChannelData(1)), engine: tp.engine, latency: tp.latency };
      }
      var r = { off: await one(false), on: await one(true) }, c0 = await one(false, true), c1 = await one(true, true);
      function first(x) { var pk = 0, k; for (k = 0; k < x.length; k++) pk = Math.max(pk, Math.abs(x[k])); for (k = 0; k < x.length; k++) if (Math.abs(x[k]) > 0.5 * pk) return k; return -1; }
      r.lag = first(c1.L) - first(c0.L);
      return r;
    });
    var from = 12000, offTp = db(Math.max(TPM(Float32Array.from(mt.off.L), from), TPM(Float32Array.from(mt.off.R), from)));
    var onTp = db(Math.max(TPM(Float32Array.from(mt.on.L), from), TPM(Float32Array.from(mt.on.R), from)));
    var lagBest = mt.lag;      // a click at -26 dBFS through the chain with the stage off and on: first sample over half the peak
    console.log('     master chain, 12 kHz sine at 45 degrees into the clipper: tp off ' + r3(offTp) + ' dBTP; tp on (ceiling -1) ' + r3(onTp) + ' dBTP, engine ' + mt.on.engine + ', reported latency ' + mt.on.latency + ' samples, measured lag ' + lagBest + ' samples (48 kHz)');
    ok(offTp > -1 && mt.off.engine === 'off', 'without the stage the test signal overshoots -1 dBTP (' + r3(offTp) + ' dBTP)');
    ok(onTp <= -1 + 1e-6 && mt.on.engine === 'worklet', 'with the stage on at -1 dBTP the output stays at or under the ceiling (' + r3(onTp) + ' dBTP, independent 16x meter)');
    ok(lagBest === mt.on.latency, 'the stage delays the master by its reported latency (' + lagBest + ' samples)');
  } catch (e) {
    ok(false, 'offline render: ' + (e && e.message));
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

(async function () {
  try { await section7(); } catch (e) { ok(false, 'section 7 threw: ' + (e && e.stack)); }
  if (!QUICK) { try { await section8(); } catch (e) { ok(false, 'section 8 threw: ' + (e && e.stack)); } }
  else console.log('8. offline render: skipped (--quick)');
  console.log(fails ? 'FAILED: ' + fails + ' of ' + checks + ' checks' : 'OK: ' + checks + ' checks passed');
  process.exit(fails ? 1 : 0);
})();
