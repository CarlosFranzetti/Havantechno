#!/usr/bin/env node
/* tools/drums-check.js - Node check for app/engine/drums.js (A12, Box Crew batch 2).
 * Run: node tools/drums-check.js     Prints "OK: N checks passed" and exits 0 on success.
 * The fake AudioContext is taken from the top section of app/engine/selfcheck.js (one source of truth); it is
 * extended here with recording of nodes and with createPeriodicWave.
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');

var ENGINE = path.join(__dirname, '..', 'app', 'engine');
var fails = 0, checks = 0;
function ok(cond, msg) { checks++; if (!cond) { fails++; console.log('  FAIL ' + msg); } }
function near(a, b, tol) { return Math.abs(a - b) <= tol; }

// ------------------------------------------------------------------ fake context from selfcheck.js
var sc = fs.readFileSync(path.join(ENGINE, 'selfcheck.js'), 'utf8');
var from = sc.indexOf('function Param(v)'), to = sc.indexOf('function load(sandbox)');
if (from < 0 || to < 0) { console.log('FAIL cannot find the fake context in selfcheck.js'); process.exit(1); }
var F = (new Function(sc.slice(from, to) + '; return {Param: Param, Node: Node, Src: Src, FakeContext: FakeContext, stats: stats};'))();
var bad = [];                                   // non-finite times or values handed to an AudioParam
['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime'].forEach(function (m) {
  var orig = F.Param.prototype[m];
  F.Param.prototype[m] = function (v, t, tc) {
    if (!isFinite(v) || !isFinite(t) || (m === 'setTargetAtTime' && !(tc > 0))) bad.push(m + '(' + v + ',' + t + ',' + tc + ')');
    var r = orig.apply(this, arguments);
    if (m === 'setTargetAtTime') this.calls[this.calls.length - 1][3] = tc;     // the fake drops the time constant
    return r;
  };
});
// the fake only flags _stopped; keep every stop time
var origStop = F.Src.prototype.stop;
F.Src.prototype.stop = function (t) { (this._stops || (this._stops = [])).push(t); return origStop.apply(this, arguments); };
var origStart = F.Src.prototype.start;
F.Src.prototype.start = function (t) { this._t0 = t; return origStart.apply(this, arguments); };
function lastStop(s) { return s._stops && s._stops.length ? s._stops[s._stops.length - 1] : Infinity; }

// recording context: remembers every node, optional PeriodicWave support
function RecCtx(sr, wave) {
  F.FakeContext.call(this, sr || 44100);
  this.nodes = []; this.bufs = []; this.waves = [];
  if (wave) {
    this.createPeriodicWave = function (re, im) { var w = { real: re, imag: im }; this.waves.push(w); return w; };
  }
  this._wave = !!wave;
}
RecCtx.prototype = Object.create(F.FakeContext.prototype);
['createGain', 'createOscillator', 'createBufferSource', 'createBiquadFilter', 'createWaveShaper'].forEach(function (m) {
  RecCtx.prototype[m] = function () {
    var n = F.FakeContext.prototype[m].call(this);
    this.nodes.push(n);
    if (m === 'createOscillator' && this._wave) n.setPeriodicWave = function (w) { n.wave = w; };
    return n;
  };
});
RecCtx.prototype.createBuffer = function (c, l, s) { var b = F.FakeContext.prototype.createBuffer.call(this, c, l, s); this.bufs.push(b); return b; };

function sandbox() {
  var sb = { console: console, Promise: Promise, Float32Array: Float32Array, WeakMap: WeakMap, Math: Math };
  sb.window = sb; sb.globalThis = sb;
  return vm.createContext(sb);
}
function load() {
  var sb = sandbox();
  ['core', 'drums'].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(ENGINE, f + '.js'), 'utf8'), sb, { filename: f + '.js' }); });
  return sb;
}

var EXPECT808 = ['bd808', 'sd808', 'cp808', 'ch808', 'oh808', 'cy808', 'cb808', 'lt808', 'mt808', 'ht808', 'lc808', 'mc808', 'hc808', 'rs808', 'cl808', 'ma808'];
var EXPECT909 = ['bd909', 'sd909', 'lt909', 'mt909', 'ht909', 'rs909', 'cp909', 'ch909', 'oh909', 'cr909', 'rd909'];
var BASES = { manual: 1, paper: 1, source: 1, prior: 1 };
var pendingAsync = [];

// ------------------------------------------------------------------ 1. module, types, specs
console.log('1. module, types and specs');
var sb = load(), D = sb.Drums;
ok(D && typeof D.create === 'function' && typeof D.types === 'function' && typeof D.spec === 'function', 'global Drums with create, types, spec');
var types = D.types();
ok(JSON.stringify(types) === JSON.stringify(EXPECT808.concat(EXPECT909)), 'types() lists the 16 + 11 voices in order (' + types.length + ')');
ok(D.spec('nope') === null && !D.has('nope') && D.has('bd808'), 'spec(unknown) is null, has()');
types.forEach(function (t) {
  var s = D.spec(t), good = !!s && !!s.level && !!s.drive;
  for (var k in s) {
    var e = s[k];
    if (!(typeof e.min === 'number' && typeof e.max === 'number' && typeof e.value === 'number' && e.min < e.max && e.value >= e.min && e.value <= e.max && typeof e.unit === 'string')) { good = false; console.log('   bad spec ' + t + '.' + k); }
    if (k !== 'level' && k !== 'drive' && !BASES[e.basis]) { good = false; console.log('   no basis ' + t + '.' + k); }
  }
  ok(good, t + ' spec rows {min, max, value, unit} in range, basis marked');
});

// ------------------------------------------------------------------ 2. no AudioContext
console.log('2. without an AudioContext');
types.forEach(function (t) {
  var i = D.create(null, t);
  i.trigger(0, { vel: 1 }); i.set('level', 0.5); i.panic(); i.dispose();
  ok(i.params.level === 0.5 && i.out === null && i.type === t, t + ' silent instrument, same API');
});
var unk = D.create(null, 'nonesuch'); ok(unk.type === 'unknown', 'unknown type gives a silent instrument');

// ------------------------------------------------------------------ 3. every voice triggers, lands in _live, panic clears
console.log('3. fake context: trigger, _live, panic');
types.forEach(function (t) {
  var ctx = new RecCtx(44100, false), i = D.create(ctx, t, { level: 0.8 });
  ok(!!i.out && !!i.pre, t + ' builds nodes');
  i.out.connect(ctx.destination);
  var s0 = F.stats.started;
  i.trigger(0.5, { vel: 1 });
  ok(F.stats.started > s0 && i._live.length === 1, t + ' trigger starts sources and registers one voice in _live');
  var v = i._live[0];
  ok(v && v.srcs.length > 0 && v.srcs.every(function (s) { return s._started; }), t + ' voice sources started');
  i.panic();
  ok(v.srcs.every(function (s) { return near(lastStop(s), ctx.currentTime + 0.03, 1e-9); }), t + ' panic stops every source of the live voice 30 ms from now');
  ctx.flush();
  ok(i._live.length === 0, t + ' voice leaves _live when its sources end');
  i.trigger(1.0, { vel: 0.3, accent: true }); i.trigger(1.0, {}); i.trigger(1.0, null);
  ok(i._live.length === 3, t + ' three overlapping hits, three voices');
  i.dispose();
  ctx.flush();
  ok(i._live.length === 0, t + ' dispose clears');
});
ok(bad.length === 0, 'no non-finite time, value or time constant handed to an AudioParam (' + bad.slice(0, 3).join(' ') + ')');

// ------------------------------------------------------------------ 4. choke
console.log('4. hat choke');
(function () {
  function chokedBy(a, b, t0, t1) {
    var ctx = new RecCtx(44100, false), ia = D.create(ctx, a), ib = D.create(ctx, b);
    ia.out.connect(ctx.destination); ib.out.connect(ctx.destination);
    ia.trigger(t0, { vel: 1 });
    var va = ia._live[0];
    ib.trigger(t1, { vel: 1 });
    var g = va.chokeG.gain.calls, ramp = g.filter(function (c) { return c[0] === 'linearRampToValueAtTime' && c[1] === 0.0001; });
    var stopped = va.srcs.every(function (s) { return near(lastStop(s), t1 + 0.006, 1e-9); });
    return ramp.length === 1 && near(ramp[0][2], t1 + 0.005, 1e-9) && stopped;
  }
  ok(chokedBy('oh808', 'ch808', 0.2, 0.5), 'ch808 chokes a sounding oh808 (5 ms fade at the closed hat)');
  ok(chokedBy('oh808', 'oh808', 0.2, 0.5), 'a new oh808 retriggers the single hat source');
  ok(!chokedBy('ch808', 'cp808', 0.2, 0.5) && !chokedBy('oh808', 'cb808', 0.2, 0.5) && !chokedBy('oh808', 'cy808', 0.2, 0.5), 'other 808 voices do not choke the open hat');
  ok(chokedBy('oh909', 'ch909', 0.2, 0.5), 'ch909 chokes oh909');
  ok(chokedBy('oh909', 'oh909', 0.2, 0.5) && chokedBy('ch909', 'oh909', 0.2, 0.5), 'the 909 hats are one channel: any new hat stops the previous');
  ok(!chokedBy('oh909', 'cr909', 0.2, 0.5) && !chokedBy('oh909', 'rd909', 0.2, 0.5) && !chokedBy('oh909', 'cp909', 0.2, 0.5), 'crash, ride and clap do not choke the 909 hat');
  ok(!chokedBy('oh808', 'ch909', 0.2, 0.5) && !chokedBy('oh909', 'ch808', 0.2, 0.5), '808 and 909 hats are separate channels');
  // another context is independent
  var c1 = new RecCtx(), c2 = new RecCtx(), a = D.create(c1, 'oh808'), b = D.create(c2, 'ch808');
  a.trigger(0, {}); b.trigger(0.3, {});
  ok(a._live[0].srcs.every(function (s) { return lastStop(s) > 0.4; }), 'choke groups are per context');
  // the choked voice leaves the group registry once it is gone: a later closed hat has nothing to choke
  var cx = new RecCtx(), oh = D.create(cx, 'oh808'), ch = D.create(cx, 'ch808');
  oh.trigger(0, {}); var vo = oh._live[0]; cx.flush();
  ch.trigger(1, {});
  ok(!vo.chokeG.gain.calls.some(function (c) { return c[0] === 'linearRampToValueAtTime' && c[1] === 0.0001 && c[2] > 0.9; }), 'a finished open hat is not choked');
})();

// ------------------------------------------------------------------ 5. parameter clamping
console.log('5. parameter ranges clamp');
types.forEach(function (t) {
  var i = D.create(new RecCtx(), t), s = D.spec(t), good = true, k;
  for (k in s) {
    i.set(k, s[k].max + 1000); if (i.get(k) !== s[k].max) good = false;
    i.set(k, s[k].min - 1000); if (i.get(k) !== s[k].min) good = false;
    i.set(k, s[k].value); if (i.get(k) !== s[k].value) good = false;
  }
  ok(good && i.set('nonesuch', 1) === false && i.set('level', NaN) === false, t + ' every parameter clamps to [min, max]');
});
(function () {
  var ctx = new RecCtx(), i = D.create(ctx, 'bd808', { decay: 99, tune: 1, bogus: 5 });
  ok(i.get('decay') === 0.8 && i.get('tune') === 45 && i.get('bogus') === undefined, 'create() options go through the clamp, unknown options are ignored');
  var c0 = i.out.gain.calls.length; i.set('level', 0.4);
  ok(i.out.gain.calls.length > c0 && i.out.gain.calls[i.out.gain.calls.length - 1][1] === 0.4, 'level writes the output gain');
  var cv = i._shaper.curve; i.set('drive', 1);
  ok(i._shaper.curve !== cv && i._shaper.curve.length > 0, 'drive rebuilds the shaper curve');
})();

// ------------------------------------------------------------------ 6. the metal bank and filters (Werner, Abel, Smith 2014)
console.log('6. metal bank and filter centres');
(function () {
  var plain = new RecCtx(44100, false), wave = new RecCtx(44100, true);
  var b = D.bank(wave);
  ok(JSON.stringify(b.freqs) === JSON.stringify([205.3, 369.6, 304.4, 522.7, 800, 540]), 'bank frequencies 205.3, 369.6, 304.4, 522.7, 800, 540 Hz');
  ok(b.duty === 0.4798 && JSON.stringify(b.bp) === JSON.stringify([3440, 7210]) && JSON.stringify(b.bpPaper) === JSON.stringify([3440, 7100]) && b.hp === 14400 && b.hpOpen === 7800 && b.hpClosed === 11700 && JSON.stringify(b.cowbell) === JSON.stringify([800, 540]), 'duty 47.98 %, band-passes 3440 (paper) and 7210 Hz (manual), high-passes 14400 (cymbal), 7800 (OH), 11700 Hz (CH), cowbell pair 800 and 540');
  ok(D.bank(wave) === b && wave.waves.length === 1 && b.wave === wave.waves[0], 'one bank and one PeriodicWave per context');
  ok(D.bank(plain).wave === null, 'no createPeriodicWave: the bank has no wave (voices fall back to square)');
  // the pulse wave really has the duty: fraction of the cycle above the mean
  var co = D.pulseCoeffs(0.4798, 200), up = 0, N = 2000, i, k;
  for (i = 0; i < N; i++) {
    var ph = 2 * Math.PI * i / N, s = 0;
    for (k = 1; k <= 200; k++) s += co.real[k] * Math.cos(k * ph) + co.imag[k] * Math.sin(k * ph);
    if (s > 0) up++;
  }
  ok(near(up / N, 0.4798, 0.01), 'PeriodicWave coefficients give a 47.98 % pulse (' + (up / N).toFixed(4) + ')');

  function freqsOf(ctx) {
    return ctx.nodes.filter(function (n) { return n.type_ === 'osc'; }).map(function (n) { return n.frequency.calls.filter(function (c) { return c[0] === 'setValueAtTime'; })[0][1]; });
  }
  function filtersOf(ctx) {
    return ctx.nodes.filter(function (n) { return n.type_ === 'biquad'; }).map(function (n) { return n.type + ':' + n.frequency.value; });
  }
  var c = new RecCtx(44100, true), h = D.create(c, 'ch808');
  h.trigger(0, { vel: 1 });
  var f = freqsOf(c).sort(function (x, y) { return x - y; });
  ok(JSON.stringify(f) === JSON.stringify([205.3, 304.4, 369.6, 522.7, 540, 800]), 'ch808 starts the six oscillators at the paper\'s frequencies');
  ok(c.nodes.filter(function (n) { return n.type_ === 'osc'; }).every(function (n) { return n.wave === b0(c); }), 'ch808 oscillators use the shared pulse wave');
  function b0(ctx) { return D.bank(ctx).wave; }
  var fl = filtersOf(c);
  ok(fl.indexOf('bandpass:3440') >= 0 && fl.indexOf('bandpass:7210') >= 0 && fl.indexOf('highpass:11700') >= 0, 'ch808 filters: band-pass 3440 and 7210, high-pass 11700 (' + fl.join(' ') + ')');
  // tune ratio and spread
  var c2 = new RecCtx(), h2 = D.create(c2, 'oh808', { tune: 1.25 }); h2.trigger(0, {});
  ok(near(freqsOf(c2).sort(function (x, y) { return x - y; })[0], 205.3 * 1.25, 1e-9), 'tune scales the bank');
  var c3 = new RecCtx(), h3 = D.create(c3, 'oh808', { spread: 1 }); h3.trigger(0, {});
  var f3 = freqsOf(c3).sort(function (x, y) { return x - y; }), ex = [205.3, 304.4, 369.6, 522.7, 540, 800];
  ok(f3.every(function (x, j) { return Math.abs(x / ex[j] - 1) <= 0.05 + 1e-9; }) && f3.some(function (x, j) { return x !== ex[j]; }), 'spread 1 jitters each oscillator by at most 5 %');
  // cowbell: exactly two oscillators at 800 and 540, band-pass 2640
  var c4 = new RecCtx(), h4 = D.create(c4, 'cb808'); h4.trigger(0, {});
  ok(JSON.stringify(freqsOf(c4).sort(function (x, y) { return x - y; })) === JSON.stringify([540, 800]) && filtersOf(c4).indexOf('bandpass:2640') >= 0, 'cb808 uses only the 540 and 800 Hz oscillators and a band-pass at 2640 Hz (prior)');
  // cymbal: three bands
  var c5 = new RecCtx(), h5 = D.create(c5, 'cy808'); h5.trigger(0, {});
  var f5 = filtersOf(c5);
  ok(f5.indexOf('bandpass:3440') >= 0 && f5.indexOf('bandpass:7210') >= 0 && f5.indexOf('highpass:14400') >= 0, 'cy808 has the three bands (3440, 7210, high-pass 14400)');
  // plain square fallback
  var c6 = new RecCtx(44100, false), h6 = D.create(c6, 'ch808'); h6.trigger(0, {});
  ok(c6.nodes.filter(function (n) { return n.type_ === 'osc'; }).every(function (n) { return n.type === 'square'; }), 'without PeriodicWave the oscillators are plain squares');
  // the open hat's bands decay with different time constants; the closed hat is shorter than the open one
  function tcs(type) {
    var cx = new RecCtx(), ins = D.create(cx, type); ins.trigger(0, {});
    var out = []; cx.nodes.forEach(function (n) { if (n.type_ === 'gain') n.gain.calls.forEach(function (cl) { if (cl[0] === 'setTargetAtTime' && cl[1] === 0) out.push(cl[3]); }); });
    return out;
  }
  var tc = tcs('ch808'), to = tcs('oh808');
  ok(Math.max.apply(null, to) > Math.max.apply(null, tc) * 4, 'oh808 rings several times longer than ch808 at default settings');
})();

// ------------------------------------------------------------------ 7. bd808 and bd909 pitch tracks
console.log('7. kick pitch tracks, hold and step levels');
(function () {
  function osc0(ctx) { return ctx.nodes.filter(function (n) { return n.type_ === 'osc'; })[0]; }
  function peakRamp(ctx) { var m = 0; ctx.nodes.forEach(function (n) { if (n.type_ === 'gain') n.gain.calls.forEach(function (c) { if (c[0] === 'linearRampToValueAtTime' && c[1] > m) m = c[1]; }); }); return m; }
  // bd909
  var c = new RecCtx(), k = D.create(c, 'bd909'); k.trigger(2, { vel: 1 });
  var fq = osc0(c).frequency.calls, set = fq.filter(function (x) { return x[0] === 'setValueAtTime'; })[0], tg = fq.filter(function (x) { return x[0] === 'setTargetAtTime'; })[0];
  ok(set[1] === 274 && set[2] === 2 && tg[1] === 53 && tg[2] === 2 && tg[3] === 0.007, 'bd909 pitch: starts at 274 Hz, falls to 53 Hz with the 7 ms Tune time constant');
  function fAt(t) { return tg[1] + (set[1] - tg[1]) * Math.exp(-t / tg[3]); }
  ok(near(fAt(0), 274, 1e-9) && near(fAt(0.2), 53, 1e-6) && fAt(0.007) < 274 && fAt(0.007) > 53, 'bd909 analytic pitch track: 274 Hz at the hit, 53 Hz settled');
  var g1 = c.nodes.filter(function (n) { return n.type_ === 'gain' && n.gain.calls.some(function (x) { return x[0] === 'setTargetAtTime'; }); })[0].gain.calls;
  var tgh = g1.filter(function (x) { return x[0] === 'setTargetAtTime'; })[0], hold = g1.filter(function (x) { return x[0] === 'setValueAtTime' && x[2] > 2.05; })[0];
  ok(tgh && hold && near(tgh[2] - 2, 0.0003 + 0.06, 1e-9) && tgh[3] === 0.035 && near(hold[2], tgh[2], 1e-9), 'bd909 amplitude is flat for 60 ms, then decays with the 35 ms time constant');
  var c1 = new RecCtx(), k1 = D.create(c1, 'bd909', { tune: 1, decay: 1, start: 1, end: 1 }); k1.trigger(0, {});
  var tg1 = osc0(c1).frequency.calls.filter(function (x) { return x[0] === 'setTargetAtTime'; })[0];
  ok(tg1[3] === 0.04 && tg1[1] === 40 && osc0(c1).frequency.calls[0][1] === 150, 'bd909 Tune maxes at 40 ms (manual); start and end clamp to 150 and 40 Hz');
  var lo = D.create(new RecCtx(), 'bd909'); lo.set('tune', 0); lo.set('decay', 0);
  ok(lo.get('tune') === 0.007 && lo.get('decay') === 0.0155, 'bd909 Tune and Decay clamp at 7 ms and 15.5 ms');
  // step levels
  var amps = [0, 1, 2].map(function (s) { var cx = new RecCtx(), q = D.create(cx, 'bd909'); q.trigger(0, { vel: 1, level909: s }); return peakRamp(cx); });
  ok(near(amps[1] / amps[0], Math.pow(10, 9 / 20), 1e-6) && near(amps[2] / amps[1], Math.pow(10, 9 / 20), 1e-6) && JSON.stringify(D.STEP_DB) === '[-18,-9,0]', '909 step levels weak / normal / accent are -18 / -9 / 0 dB (ev.level909 0 / 1 / 2)');
  var fromEv = [{ vel: 1, accent: true }, { vel: 1 }, { vel: 0.85 }, { vel: 0.4 }, { vel: 1, step: 2 }, { vel: 1, step: 0 }].map(function (e) { var cx = new RecCtx(), q = D.create(cx, 'bd909'); q.trigger(0, e); return peakRamp(cx); });
  ok(near(fromEv[0], amps[2], 1e-12) && near(fromEv[1], amps[1], 1e-12) && near(fromEv[2], fromEv[1], 1e-12) && near(fromEv[3], amps[0], 1e-12), 'without level909 the level comes from the event: accent 0 dB, normal -9 dB (vel >= 0.85), weak -18 dB under vel 0.5');
  ok(near(fromEv[4], fromEv[1], 1e-12) && near(fromEv[5], fromEv[1], 1e-12), 'ev.step (the sequencer\'s absolute step number) no longer changes the 909 level');
  // bd808
  var c8 = new RecCtx(), b8 = D.create(c8, 'bd808'); b8.trigger(1, { vel: 1 });
  var f8 = osc0(c8).frequency.calls, s8 = f8.filter(function (x) { return x[0] === 'setValueAtTime'; })[0], t8 = f8.filter(function (x) { return x[0] === 'setTargetAtTime'; });
  // W1, 10 Dec 2026: 2.34x, the stem-shortened ratio with the load that gives the table's 56 Hz (A2 transcript section 2,
  // SPICE 56.8 -> 132.8 Hz); was 2.8x, the bare network's ratio
  ok(near(s8[1], 56 * 2.34, 1e-9) && near(t8[0][2], 1.006, 1e-9) && t8[0][1] === 56 && t8[1][1] < 56 && t8[1][1] > 50 && D.spec('bd808').tune.value === 56, 'bd808: 56 Hz default; starts 2.34x up for 6 ms on every hit, returns to 56 Hz, then a slow droop');
  ok(near(1 / 56, 0.018, 0.0005), 'the 56 Hz default has the manual\'s 18 ms period');
  function peakAny(cx) { var m = 0; cx.nodes.forEach(function (n) { if (n.type_ === 'gain') n.gain.calls.forEach(function (c) { if ((c[0] === 'linearRampToValueAtTime' || c[0] === 'setValueAtTime') && c[1] > m && c[2] > 0) m = c[1]; }); }); return m; }
  function accRatio(type) { var r = [false, true].map(function (acc) { var cx = new RecCtx(), q = D.create(cx, type, { click: 0 }); q.trigger(0, { vel: 0.5, accent: acc }); return peakAny(cx); }); return r[1] / r[0]; }
  var tbl = D.ACC808, allAcc = true;
  Object.keys(tbl).forEach(function (k) { if (!near(accRatio(k), tbl[k], 1e-6)) { allAcc = false; console.log('   accent ratio ' + k + ' ' + accRatio(k) + ' vs ' + tbl[k]); } });
  ok(allAcc && tbl.bd808 === 2.86 && tbl.ma808 === 1.67 && tbl.mt808 === 3.67 && Object.keys(tbl).length === 16, 'accent peak ratios follow the service notes table (1.67 to 3.67) on all 16 808 voices');
  var cq = new RecCtx(), bq = D.create(cq, 'bd808'); bq.trigger(0, { vel: 1, accent: true });
  var fq8 = osc0(cq).frequency.calls, dbl = fq8.filter(function (x) { return x[0] === 'setValueAtTime'; })[1], tq = fq8.filter(function (x) { return x[0] === 'setTargetAtTime'; });
  // W1, 10 Dec 2026: the manual's ACCENT doubling (Q43, p. 5) and Werner's shift on every trigger are the same switch on the
  // same stem, so an accented hit has the same single 6 ms window (was: a second 2x window for 4 ms after the shift)
  ok(!dbl && near(fq8[0][1], 56 * 2.34, 1e-9) && near(tq[0][2], 0.006, 1e-9) && tq[0][1] === 56, 'bd808 accent: the same single 6 ms shift window as an unaccented hit, then 56 Hz');
  var cn = new RecCtx(), bn = D.create(cn, 'bd808'); bn.trigger(0, { vel: 1 });
  ok(osc0(cn).frequency.calls.filter(function (x) { return x[0] === 'setValueAtTime'; }).length === 1, 'bd808 unaccented: no doubling window');
  function bodyTau(type, dec) { var cx = new RecCtx(), q = D.create(cx, type, { decay: dec }); q.trigger(0, { vel: 1, accent: true }); var best = 0; cx.nodes.forEach(function (n) { if (n.type_ === 'gain') n.gain.calls.forEach(function (c) { if (c[0] === 'setTargetAtTime' && c[3] > best) best = c[3]; }); }); return best; }
  var LN10 = Math.LN10;
  ok(near(bodyTau('bd808', 0.05) * LN10, 0.05, 1e-6) && near(bodyTau('bd808', 0.8) * LN10, 0.8, 1e-6) && D.spec('bd808').decay.min === 0.05 && D.spec('bd808').decay.max === 0.8 && D.spec('bd808').decay.value === 0.3, 'bd808 decay 50 ms to 800 ms, 300 ms at mid (to 1/10)');
  ok(D.spec('cy808').decay.min === 0.35 && D.spec('cy808').decay.max === 1.2 && D.spec('cy808').decay.value === 0.8 && near(bodyTau('cy808', 1.2) * LN10, 1.2 * 1.36, 1e-6), 'cy808 decay 350 / 800 / 1200 ms');
  ok(D.spec('oh808').decay.min === 0.09 && D.spec('oh808').decay.max === 0.6 && D.spec('oh808').decay.value === 0.45 && near(bodyTau('oh808', 0.09) * LN10, 0.09 * 1.47, 1e-6) && D.spec('ch808').decay.value === 0.05, 'oh808 decay 90 / 450 / 600 ms, ch808 50 ms');
  function clapPulses(opts) { var cx = new RecCtx(), q = D.create(cx, 'cp808', opts); q.trigger(0, { vel: 1, accent: true }); var best = null; cx.nodes.forEach(function (n) { if (n.type_ === 'gain') { var sv = n.gain.calls.filter(function (c) { return c[0] === 'setValueAtTime' && c[1] > 0; }); var tg = n.gain.calls.filter(function (c) { return c[0] === 'setTargetAtTime'; }); if (sv.length > 1 && tg.length === sv.length) best = sv; } }); return best; }
  var pu = clapPulses({}), pu2 = clapPulses({ bursts: 6, spacing: 0.03 }), pu3 = clapPulses({ bursts: 6, spacing: 0.01 });
  ok(pu && pu.length === 3 && near(pu[1][2] - pu[0][2], 0.01, 1e-9) && near(pu[1][1] / pu[0][1], Math.exp(-0.01 / 0.0385), 1e-6), 'cp808 plays three pulses 10 ms apart with the 38.5 ms envelope');
  ok(pu2 && pu2.length === 2 && pu3 && pu3.length === 4, 'the 30 ms gate limits the pulse count (spacing 30 ms: 2, 10 ms: 4)');
  ok(near(bodyTau('cp808', 0.1) * LN10, 0.1 * 1.7, 1e-6) && D.spec('cp808').decay.value === 0.1 && D.spec('cp808').bursts.value === 3, 'cp808 main decay 100 ms after the third pulse');
  function freqsOfType(type, o) { var cx = new RecCtx(), q = D.create(cx, type, o); q.trigger(0, { vel: 1 }); return cx.nodes.filter(function (n) { return n.type_ === 'osc'; }).map(function (n) { return n.frequency.calls[0][1]; }).sort(function (x, y) { return x - y; }); }
  function filtersOfType(type, o) { var cx = new RecCtx(), q = D.create(cx, type, o); q.trigger(0, { vel: 1 }); return cx.nodes.filter(function (n) { return n.type_ === 'biquad'; }).map(function (n) { return n.type + ':' + n.frequency.value; }); }
  ok(JSON.stringify(freqsOfType('sd808')) === '[238,476]' && filtersOfType('sd808', { tone: 0 }).join() === filtersOfType('sd808', { tone: 1 }).join(), 'sd808: resonators at 238 and 476 Hz, TONE does not touch the noise filter (it is a balance)');
  // W1, 10 Dec 2026: rs808's 455 Hz part is a band-pass struck by the 1 ms trigger pulse (the table's 455 Hz), not an oscillator
  ok(JSON.stringify(freqsOfType('cl808')) === '[2526]' && freqsOfType('rs808').join() === '1667' && filtersOfType('rs808').indexOf('bandpass:455') >= 0 && filtersOfType('ma808')[0] === 'highpass:2340', 'cl808 2526 Hz, rs808 a 455 Hz resonator and a 1667 Hz element, ma808 high-pass 2340 Hz');
  ok(D.spec('cl808').decay.value === 0.025 && D.spec('rs808').decay.value === 0.01 && D.spec('ma808').decay.value === 0.025 && D.spec('cb808').decay.value === 0.05, 'claves 25 ms, rim 10 ms, maracas 25 ms, cowbell 50 ms');
  ok(['lt808', 'mt808', 'ht808', 'lc808', 'mc808', 'hc808'].map(function (k) { return D.spec(k).decay.value; }).join() === '0.2,0.13,0.1,0.18,0.1,0.08', 'tom and conga decays 200 / 130 / 100 and 180 / 100 / 80 ms');
  // W1, 10 Dec 2026: the table gives periods (p. 14); its Hz figures are those periods rounded, so the check is on the period
  function per(type, tune) { return 1000 / oscHz(type, tune); }
  ok(near(per('mt808', 0), 8.3, 1e-9) && near(per('mt808', 100), 6.3, 1e-9) && near(per('ht808', 0), 6.1, 1e-9) && near(per('ht808', 100), 4.5, 1e-9) && near(per('lc808', 0), 6.1, 1e-9) && near(per('mc808', 100), 3.2, 1e-9) && near(per('hc808', 0), 2.7, 1e-9), 'tom and conga tuning ends match the check table\'s periods');
  // 909 manual values
  var fs9 = freqsOfType('sd909', { glide: 0 });
  ok(near(fs9[1] / fs9[0], 1.47, 1e-9) && D.spec('sd909').ratio.value === 1.47 && D.spec('sd909').glideTime.value === 0.02, 'sd909: second oscillator at 1.47x, pitch bend about 20 ms');
  ok(filtersOfType('rs909').filter(function (x) { return /bandpass/.test(x); }).join() === 'bandpass:219,bandpass:495,bandpass:1053'.split(',').sort(function (a, b) { return 0; }).join() || ['bandpass:495', 'bandpass:219', 'bandpass:1053'].every(function (x) { return filtersOfType('rs909').indexOf(x) >= 0; }), 'rs909 band-passes at 495, 219 and 1053 Hz');
  ok(filtersOfType('cp909').indexOf('highpass:185') >= 0 && D.spec('rs909').decay.value === 0.005, 'cp909 high-pass 185 Hz, rs909 ringing 5 ms');
  ok(D.spec('bd909').clickDecay.value === 0.0007 && D.spec('bd909').tune.value === 0.007 && D.spec('bd909').decay.max === 0.35 && D.spec('bd909').tune.max === 0.04 && D.spec('lt909').decay.min === 0.038 && D.spec('lt909').decay.max === 0.38, 'bd909 click 0.7 ms, Tune up to 40 ms, Decay up to 350 ms; tom decay 38 to 380 ms');
  var a9 = [false, true].map(function (acc) { var cx = new RecCtx(), q = D.create(cx, 'bd909'); q.trigger(0, { vel: 1, accent: acc }); return peakAny(cx); });
  ok(near(a9[1] / a9[0], Math.pow(10, 9 / 20), 1e-6), '909 accent is the accent level, 9 dB over a normal hit (E1: the step ladder; B3 read about 6 dB by eye on the scope)');
  // toms: the 909 hold and tune endpoints
  var ct = new RecCtx(), tm = D.create(ct, 'lt909', { decay: 0.15 }); tm.trigger(0, {});
  var tg9 = ct.nodes.filter(function (n) { return n.type_ === 'gain'; }).map(function (n) { return n.gain.calls.filter(function (x) { return x[0] === 'setTargetAtTime' && x[3] === 0.15; })[0]; }).filter(Boolean)[0];
  ok(tg9 && near(tg9[2], 0.0003 + 0.03, 1e-9), 'lt909 holds 30 ms then decays with the 150 ms time constant');
  // 808 tom tune end points
  function oscHz(type, tune) { var cx = new RecCtx(), q = D.create(cx, type, { tune: tune, sweep: 0 }); q.trigger(0, {}); return osc0(cx).frequency.calls[0][1]; }
  // W1, 10 Dec 2026: TUNING runs through all three of the table's periods (p. 14), so 12 o'clock is the table's mid period
  // (was linear in Hz between the ends: MT 140 Hz at 50 against the table's 7.4 ms, 135 Hz)
  ok(near(per('lt808', 100), 10, 1e-9) && near(per('lt808', 0), 12.5, 1e-9) && near(per('hc808', 100), 2.2, 1e-9) && near(per('hc808', 0), 2.7, 1e-9) && near(per('mt808', 50), 7.4, 1e-9) && near(per('ht808', 50), 5.4, 1e-9) && near(per('lc808', 50), 5.4, 1e-9) && near(per('hc808', 50), 2.5, 1e-9) && per('ht808', 25) > 5.4 && per('ht808', 25) < 6.1, '808 tom and conga tuning passes through the table\'s low / mid / high periods, monotonic between');
})();

// ------------------------------------------------------------------ 7b. seeded noise: the same hit renders the same
(function () {
  function noiseHead(ctx) { var i = D.create(ctx, 'ma808'); i.trigger(0, {}); return ctx.bufs.filter(function (b) { return b.length === 2 * 44100; }).map(function (b) { return Array.prototype.slice.call(b.getChannelData(0), 0, 8).join(); })[0]; }
  var a = noiseHead(new RecCtx()), b = noiseHead(new RecCtx());
  ok(a && a === b && a.split(',').some(function (x) { return +x !== 0; }), 'drums noise is seeded: two contexts get the same 2 s buffer');
})();

// ------------------------------------------------------------------ 8. 909 hat buffers are rendered once per context
console.log('8. 909 sampled-voice fallbacks');
(function () {
  var c = new RecCtx(), h = D.create(c, 'ch909'), o = D.create(c, 'oh909');
  h.trigger(0, {}); var n1 = c.bufs.length; h.trigger(1, {}); o.trigger(2, {}); var n2 = c.bufs.length; o.trigger(3, {});
  ok(n1 === 1 && n2 === 2 && c.bufs.length === 2, 'each hat buffer is rendered once per context and reused (' + c.bufs.length + ' buffers)');
  var b = c.bufs[0], d = b.getChannelData(0), pk = 0, e = 0, i;
  for (i = 0; i < d.length; i++) { if (!isFinite(d[i])) pk = Infinity; pk = Math.max(pk, Math.abs(d[i])); e += d[i] * d[i]; }
  var sixbit = true; for (i = 0; i < d.length; i++) if (Math.abs(d[i] * 32 - Math.round(d[i] * 32)) > 1e-5) sixbit = false;
  ok(isFinite(pk) && pk > 0.85 && pk <= 0.92 && e > 0, 'closed-hat buffer is finite, peaks at 0.9, not silent');
  ok(b.sampleRate === 30000 && b.length === 8192 && near(b.duration, 0.2731, 1e-4) && c.bufs[1].sampleRate === 30000 && c.bufs[1].length === 24576 && near(c.bufs[1].duration, 0.8192, 1e-4), '909 sample clock 30 kHz: closed hat 8192 samples (0.273 s), open hat 24576 samples (0.819 s)');
  ok(sixbit, 'the ROM buffers are 6-bit (every sample a multiple of 1/32 at the default crush)');
  var cr = new RecCtx(), x = D.create(cr, 'cr909', { crush: 0 }), y = D.create(cr, 'rd909', { crush: 1 });
  x.trigger(0, {}); y.trigger(0, {});
  ok(cr.bufs.length === 2 && near(cr.bufs[0].duration, 1.0923, 2e-3) && cr.bufs[1].sampleRate === 30000 && cr.bufs[1].length === 32768 && near(cr.bufs[1].duration, 1.0923, 1e-3), 'crash and ride are 32768 samples (1.09 s); crush 0 is a clean buffer at the context rate');
  var rate = x._live[0].srcs[0].playbackRate.calls[0][1];
  ok(rate === 1, 'crash plays at rate 1 with Tune 0');
  x.set('tune', 0.5); x.trigger(1, {});
  ok(near(x._live[1].srcs[0].playbackRate.calls[0][1], Math.SQRT2, 1e-9), 'crash Tune +0.5 octave = rate sqrt(2)');
  var hc = D.create(new RecCtx(), 'ch909'), ho = D.create(new RecCtx(), 'oh909');
  ok(hc.get('decay') === 0.008 && ho.get('decay') === 0.069 && D.spec('ch909').hold.value === 0.006 && D.spec('oh909').hold.value === 0.012, '909 hat defaults: 8 ms and 69 ms time constants, 6 ms and 12 ms hold');
  hc.set('decay', 9); ho.set('decay', 0); ok(hc.get('decay') === 0.06 && ho.get('decay') === 0.03, '909 hat decay clamps at 60 ms (closed max) and 30 ms (open min)');
  ok(D.spec('oh909').decay.max === 0.16 && D.spec('ch909').decay.min === 0.008, 'hat decay ranges 8 to 60 ms closed, 30 to 160 ms open');
  ok(D.spec('sd909').tone.min === 0.1 && D.spec('sd909').tone.max === 0.34 && D.spec('bd909').decay.min === 0.0155 && D.spec('bd909').decay.max === 0.35 && D.spec('bd909').tune.min === 0.007 && D.spec('bd909').tune.max === 0.04, 'snare Tone 100 to 340 ms, bass drum Decay 15.5 to 350 ms, Tune 7 to 40 ms');
})();

// ------------------------------------------------------------------ 9. the TR-909 sample-ROM path, on SYNTHETIC images
// No ROM image is in this repository and none may be: these images are made here (a 6-bit ramp, a decaying noise burst).
// The owner's real chips are checked by tools/rom909-check.js when local/roms/tr909/ exists on the machine.
console.log('9. TR-909 sample ROMs (synthetic images; real ones: tools/rom909-check.js)');
(function () {
  var S = load(), R = S.Drums, i;
  function img(kind) {
    var u = new Uint8Array(32768), r = 7;
    for (i = 0; i < 32768; i++) {
      r = (Math.imul(r, 1103515245) + 12345) >>> 0;
      var code;
      if (kind === 'hat' && i < 0x6000) code = i % 64;                                        // the ramp: every code in turn
      else { var k = kind === 'hat' ? i - 0x6000 : i; code = Math.max(0, Math.min(63, 32 + Math.round(31 * Math.exp(-k / 1500) * ((r >>> 8) / 8388608 - 1)))); }
      u[i] = code << 2;
    }
    return u;
  }
  var H = img('hat'), C = img('crash');
  var st0 = R.romStatus();
  ok(st0.loaded.length === 0 && st0.verified === false && st0.fetch === 'off' && st0.chips.hat.size === 32768 && st0.chips.hat.expect.crc32 === '2aaae11b', 'no ROM loaded by default (no auto-load outside a page); romStatus lists the three chips and their expected checksums');
  var h1 = R.romHash(new Uint8Array([49, 50, 51, 52, 53, 54, 55, 56, 57])), h2 = R.romHash(new Uint8Array([97, 98, 99]));
  ok(h1.crc32 === 'cbf43926' && h1.sha1 === 'f7c3bc1d808e04732adf679965ccc34ca7ae3441' && h2.sha1 === 'a9993e364706816aba3e25717850c26c9cd0d89d', 'CRC32 and SHA-1 give the standard test vectors ("123456789", "abc")');
  var bad = R.loadRom(new Uint8Array(1000)), fw = R.loadRom(new Uint8Array(8192)), notb = R.loadRom('nope');
  ok(!bad.ok && /size 1000/.test(bad.error) && !fw.ok && /8192/.test(fw.error) && !notb.ok, 'identification by size: 1000 and 8192 bytes (the firmware size) are refused, a string is not bytes');
  var ref = R.loadRom(H.buffer);
  ok(!ref.ok && /checksum/.test(ref.error) && ref.crc32 === R.romHash(H).crc32 && R.romStatus().loaded.length === 0, 'a 32 KB image with an unknown checksum is refused (' + ref.crc32 + ')');
  var nochip = R.loadRom(H, { allowUnverified: true });
  ok(!nochip.ok && /opts.chip/.test(nochip.error), 'allowUnverified without a chip name is refused: the size cannot tell the three chips apart');
  var uh = R.loadRom(H, { allowUnverified: true, chip: 'hat' });
  ok(uh.ok && uh.chip === 'hat' && uh.verified === false && JSON.stringify(uh.voices) === '["ch909","oh909"]', 'with {allowUnverified: true, chip: "hat"} it loads, flagged unverified, for ch909 and oh909');
  var st1 = R.romStatus();
  ok(st1.chips.hat.loaded && !st1.chips.hat.verified && st1.verified === false && JSON.stringify(st1.loaded) === '["hat"]', 'romStatus shows the hat chip loaded and unverified');
  var dec = R.decodeRom(H), exact = true;
  for (i = 0; i < 32768; i++) if (dec[i] !== ((H[i] >> 2) - 32) / 32) { exact = false; break; }
  ok(exact && dec[0] === -1 && dec[32] === 0 && dec[63] === 31 / 32 && dec[64] === -1, 'decoding is exact: code = byte >> 2 (D2..D7), x = (code - 32) / 32: the ramp reads -1, 0 at code 32, 31/32 at 63');
  // playback: buffers at the context rate, lengths from the windows at the 30 kHz clock
  var c = new RecCtx(44100, false), oh = R.create(c, 'oh909'), ch = R.create(c, 'ch909');
  oh.out.connect(c.destination); ch.out.connect(c.destination);
  oh.trigger(0.2, { vel: 1, step: 2 });
  var bo = c.bufs[c.bufs.length - 1], vo = oh._live[0];
  ok(bo.sampleRate === 44100 && bo.length === Math.floor(0x6000 / 30000 * 44100) && near(bo.duration, 0.8192, 1e-4), 'the open hat plays its window 0x0000-0x5FFF: 24576 ROM samples = 0.819 s at 30 kHz (' + bo.length + ' samples at 44.1 kHz)');
  ok(vo.srcs[0].buffer === bo && vo.srcs[0].playbackRate.calls[0][1] === 1, 'the hats read at the fixed clock (rate 1, no Tune on the hats)');
  ch.trigger(0.5, { vel: 1, step: 2 });
  var bc = c.bufs[c.bufs.length - 1];
  ok(bc.length === Math.floor(0x2000 / 30000 * 44100) && near(bc.duration, 0.2731, 1e-4), 'the closed hat plays 0x6000-0x7FFF: 8192 samples = 0.273 s');
  var gch = vo.chokeG.gain.calls.filter(function (q) { return q[0] === 'linearRampToValueAtTime' && q[1] === 0.0001; });
  ok(gch.length === 1 && near(gch[0][2], 0.505, 1e-9) && vo.srcs.every(function (q) { return near(lastStop(q), 0.506, 1e-9); }), 'choke: the closed hat from the ROM stops the sounding open hat (5 ms fade), one channel as before');
  var d = bc.getChannelData(0), pk = 0, e = 0;
  for (i = 0; i < d.length; i++) { pk = Math.max(pk, Math.abs(d[i])); e += d[i] * d[i]; }
  var dOh = bo.getChannelData(0), pkO = 0; for (i = 0; i < dOh.length; i++) pkO = Math.max(pkO, Math.abs(dOh[i]));
  ok(pk > 0.3 && pk < 0.981 && pkO < 0.981 && e > 0 && d.every(isFinite), 'ROM buffers peak under 1.0 (closed ' + pk.toFixed(3) + ', open ' + pkO.toFixed(3) + '), finite');
  // the ramp survives the DAC model: the buffer's mean slope over one ramp period follows the codes
  var per = 64 / 30000 * 44100, a0 = Math.round(per * 10 + per * 0.25), a1 = Math.round(per * 10 + per * 0.75);
  ok(dOh[a1] - dOh[a0] > 0.6, 'the open-hat buffer rises along the 6-bit ramp (' + dOh[a0].toFixed(2) + ' -> ' + dOh[a1].toFixed(2) + ')');
  // the rom row: 0 = the synthesized buffer even with a ROM loaded
  var c2 = new RecCtx(44100, false), syn = R.create(c2, 'ch909', { rom: 0 });
  syn.trigger(0, { vel: 1 });
  ok(c2.bufs[c2.bufs.length - 1].sampleRate === 30000 && c2.bufs[c2.bufs.length - 1].length === 8192 && R.spec('ch909').rom.value === 1, 'rom 0 plays the synthesized buffer (30 kHz, 8192); the row defaults to 1');
  // crash: Tune is the read clock; 30 kHz at the Tune minimum
  var uc = R.loadRom([new Uint8Array(77), C], { allowUnverified: true, chip: 'crash' });
  ok(uc.ok && uc.chips.length === 2 && uc.chip === 'crash' && !uc.verified && /size 77/.test(uc.error), 'an array of images: the bad one is reported, the good one loads (chip "crash", unverified)');
  var c3 = new RecCtx(44100, false), cr = R.create(c3, 'cr909');
  cr.trigger(1, { vel: 1, step: 2 });
  var vc = cr._live[0], rc = vc.srcs[0].playbackRate.calls[0][1], bcr = vc.srcs[0].buffer;
  ok(bcr.length === Math.floor(32768 / 30000 * 44100) && near(rc, Math.SQRT2, 1e-9) && near(lastStop(vc.srcs[0]), 1 + bcr.duration / rc + 0.02, 1e-9), 'crash: the whole chip (1.092 s at 30 kHz); Tune 0 reads at 2^0.5 x 30 kHz, and pitch and length move together');
  cr.set('tune', -0.5); cr.trigger(3, {}); cr.set('tune', 0.5); cr.trigger(5, {});
  ok(cr._live[1].srcs[0].playbackRate.calls[0][1] === 1 && cr._live[2].srcs[0].playbackRate.calls[0][1] === 2, 'crash Tune min reads at 30 kHz (rate 1), max at 60 kHz (rate 2)');
  var dc = bcr.getChannelData(0), e1 = 0, e2 = 0, q4 = Math.floor(dc.length / 4);
  for (i = 0; i < q4; i++) e1 += dc[i] * dc[i]; for (i = 3 * q4; i < 4 * q4; i++) e2 += dc[i] * dc[i];
  ok(e2 < e1 * 0.01, 'crash: the address envelope and the burst decay through the chip (last quarter ' + (10 * Math.log10(e2 / e1)).toFixed(1) + ' dB re the first)');
  var rdNo = R.create(new RecCtx(44100, false), 'rd909');
  rdNo.trigger(0, {});
  ok(rdNo._live[0].srcs[0].buffer.sampleRate === 30000, 'the ride has no chip loaded: it stays synthesized');
  var n = R.unloadRom();
  var c4 = new RecCtx(44100, false), ch4 = R.create(c4, 'ch909'); ch4.trigger(0, {});
  ok(n === 2 && R.romStatus().loaded.length === 0 && c4.bufs[c4.bufs.length - 1].sampleRate === 30000, 'Drums.unloadRom() is the way back: the synthesized buffers play again');
  // loadRomsFrom: nothing fetched until asked; a missing file is "absent"; a fetch that throws or rejects never throws
  var S2 = load(), asked = [];
  S2.fetch = function (u) { asked.push(u); if (/c43/.test(u)) return Promise.resolve({ ok: true, arrayBuffer: function () { return Promise.resolve(H.buffer.slice(0)); } }); if (/c42/.test(u)) throw new Error('boom'); return Promise.resolve({ ok: false, status: 404 }); };
  var S3 = vm.createContext({ console: console, Math: Math, Float32Array: Float32Array, WeakMap: WeakMap, Promise: Promise, fetch: S2.fetch });
  S3.window = S3; S3.globalThis = S3;
  ['core', 'drums'].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(ENGINE, f + '.js'), 'utf8'), S3, { filename: f + '.js' }); });
  var cS = new RecCtx(44100, false), iS = S3.Drums.create(cS, 'ch909'); iS.trigger(0, {});
  ok(asked.length === 0 && S3.Drums.romStatus().fetch === 'off', 'nothing is fetched at load, at create or at a hit');
  pendingAsync.push(S3.Drums.loadRomsFrom('roms/').then(function (st) {
    var res = st.results;
    ok(asked.length === 3 && asked[0] === 'roms/hn61256p__c43.ic69' && st.asked === 'roms/' && st.fetch === 'absent', 'loadRomsFrom asks for the three chips in the given folder once');
    ok(res[0].chip === null && res[0].ok === false && /checksum/.test(res[0].error) && res[1].absent && res[2].absent && st.loaded.length === 0, 'an unverified hat image is refused, a throwing fetch and a 404 are "absent", no exception');
    ok(/^assets\/tr909-rom\/$|tr909-rom\/$/.test(S3.Drums.romBase()), 'the default base is app/assets/tr909-rom/ (resolved from the script URL in a page): ' + S3.Drums.romBase());
  }));
  console.log('   real ROM images: ' + (fs.existsSync(path.join(__dirname, '..', 'local', 'roms', 'tr909')) ? 'present in local/roms/tr909/: run node tools/rom909-check.js' : 'not on this machine (tools/rom909-check.js skips)'));
})();

// ------------------------------------------------------------------ 10. accent through the real Sequencer
console.log('10. 909 accent through the Sequencer (not a direct trigger)');
(function () {
  var sbS = sandbox();
  ['core', 'synths', 'drums', 'worklets', 'classics', 'processors', 'songdoc', 'sequencer', 'song', 'host'].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(ENGINE, f + '.js'), 'utf8'), sbS, { filename: f + '.js' }); });
  async function levels(accSteps) {
    var host = sbS.Host.create({ context: new RecCtx(44100, false) }), ed = host.editor(), cells = [], q;
    await host.start();
    for (q = 0; q < 16; q++) cells.push(q % 4 === 0 ? { vel: 0.85, acc: accSteps.indexOf(q + 1) >= 0 || undefined } : null);
    ed.addTrack({ name: 'k9', inst: 'bd909', kind: 'drum', variants: { A: { bars: 1, cells: cells } } });
    ed.doc.sections.forEach(function (sec) { ed.setPlay(sec.name, 'k9', 'A'); });
    host.commit();
    var seq = host.engine(), tr = seq.tracks.k9, out = {}, orig = tr.inst.trigger;
    tr.inst.trigger = function (t, e) { var n0 = tr.inst._live.length; orig(t, e); var v = tr.inst._live[tr.inst._live.length - 1], m = 0;
      if (tr.inst._live.length > n0 && v) v.nodes.forEach(function (n) { if (n.gain) n.gain.calls.forEach(function (c) { if (c[0] === 'linearRampToValueAtTime' && c[1] > m) m = c[1]; }); });
      out[(e.step % 16) + 1] = { amp: m, step: e.step, accent: e.accent }; };
    seq.scheduleAll(0, 2, 0);
    return out;
  }
  pendingAsync.push((async function () {
  var plain = await levels([]), acc = await levels([5, 9]);
  var r5 = 20 * Math.log10(acc[5].amp / plain[5].amp), r9 = 20 * Math.log10(acc[9].amp / plain[9].amp), r1 = 20 * Math.log10(plain[1].amp / plain[13].amp);
  ok(plain[1] && plain[5] && plain[9] && plain[13] && acc[5].accent === true, 'a bd909 drum track plays steps 1, 5, 9 and 13 through Host and Sequencer (ev.step ' + [plain[1].step, plain[5].step, plain[9].step].join(', ') + ')');
  ok(near(r5, 9, 1e-6) && near(r9, 9, 1e-6), 'cell.acc on steps 5 and 9 raises them by the accent step (' + r5.toFixed(2) + ' and ' + r9.toFixed(2) + ' dB)');
  ok(near(r1, 0, 1e-9) && near(acc[1].amp, plain[1].amp, 1e-12), 'unaccented hits are level whatever their absolute step number (step 1 against step 13: ' + r1.toFixed(2) + ' dB)');
  })());
})();

// ------------------------------------------------------------------ 11. 808 structure (W1, Studio Crew, 10 December 2026)
console.log('11. 808 structure from the service notes and A2\'s simulation');
(function () {
  function oscs(cx) { return cx.nodes.filter(function (n) { return n.type_ === 'osc'; }); }
  function biq(cx, type) { return cx.nodes.filter(function (n) { return n.type_ === 'biquad' && n.type === type; }); }
  // free-running metal bank: each oscillator starts where one running since time 0 would pass phase 0 (cymbal paper s. 3)
  var cx = new RecCtx(44100, true), h = D.create(cx, 'oh808'), T = 1.2345; h.trigger(T, { vel: 1 });
  var good = oscs(cx).every(function (o) { var f = o.frequency.calls[0][1], ph = (T - o._t0) * f; return o._t0 <= T && T - o._t0 < 1 / f + 1e-12 && near(ph, Math.round(ph * 1e6) / 1e6, 1e-6) && near((f * T) % 1, ph % 1, 1e-6); });
  ok(oscs(cx).length === 6 && good, 'metal bank: each hit\'s oscillators carry the phase of oscillators running since time 0');
  var cy = new RecCtx(44100, true); D.create(cy, 'oh808', { spread: 1 }).trigger(0.5, {}); var cz = new RecCtx(44100, true); D.create(cz, 'oh808', { spread: 1 }).trigger(0.5, {});
  ok(JSON.stringify(oscs(cy).map(function (o) { return o.frequency.calls[0][1]; })) === JSON.stringify(oscs(cz).map(function (o) { return o.frequency.calls[0][1]; })), 'spread is a fixed tolerance pattern, the same on every hit');
  // filter Qs: band-pass 4.6 / 6.1 (MFB, B2 values), high-pass Q 2.51 hats and 0.81 cymbal, in Chromium's dB form
  var bp = biq(cx, 'bandpass').map(function (b) { return b.Q.value; }).sort(), hp = biq(cx, 'highpass')[0].Q.value;
  ok(near(bp[0], 4.6, 1e-9) && near(bp[1], 6.1, 1e-9) && near(hp, 20 * Math.log10(2.51), 1e-9), 'hat filters: band-pass Q 4.6 and 6.1, high-pass Q 2.51 given as ' + hp.toFixed(2) + ' dB');
  var c5 = new RecCtx(); D.create(c5, 'cy808').trigger(0, {});
  ok(near(biq(c5, 'highpass')[0].Q.value, 20 * Math.log10(0.81), 1e-9), 'cymbal high-pass Q 0.81 in dB');
  // one VCA per hat (Q27 / Q30): exactly one gain node with a decaying envelope
  function envs(cx2) { return cx2.nodes.filter(function (n) { return n.type_ === 'gain' && n.gain.calls.some(function (c) { return c[0] === 'setTargetAtTime' && c[1] === 0; }); }); }
  var c6 = new RecCtx(); D.create(c6, 'ch808').trigger(0, {});
  ok(envs(cx).length === 1 && envs(c6).length === 1, 'one envelope per hat (OH Q27, CH Q30)');
  // snare: two resonator envelopes, the 476 Hz one at 16.7 / 52.7 of the 238 Hz one (A2's simulated cores)
  var c7 = new RecCtx(); D.create(c7, 'sd808').trigger(0, { vel: 1 });
  var tcs7 = envs(c7).map(function (g) { return g.gain.calls.filter(function (c) { return c[0] === 'setTargetAtTime'; })[0][3]; }).sort(function (a, b) { return b - a; });
  ok(D.spec('sd808').decay.value === 0.053 && tcs7.some(function (t) { return near(t, 0.053 / Math.LN10, 1e-9); }) && tcs7.some(function (t) { return near(t, 0.053 * 16.7 / 52.7 / Math.LN10, 1e-9); }), 'sd808: the 238 Hz resonator rings 53 ms to 1/10, the 476 Hz one 16.7 / 52.7 of that');
  ok(biq(c7, 'highpass')[0].frequency.value === 2750 && near(biq(c7, 'highpass')[0].Q.value, 20 * Math.log10(0.73), 1e-9), 'sd808 noise high-pass 2750 Hz, Q 0.73 (C66 C67 R201 R202)');
  // cowbell: 0.68 of the peak falls with tau 10.55 ms (C9 into R82 + C34), times the long stage
  var c8 = new RecCtx(); D.create(c8, 'cb808').trigger(0, { vel: 1, accent: true });
  var e8 = envs(c8).map(function (g) { var cl = g.gain.calls; return { amp: cl.filter(function (c) { return c[0] === 'linearRampToValueAtTime'; })[0][1], tc: cl.filter(function (c) { return c[0] === 'setTargetAtTime'; })[0][3] }; }).sort(function (a, b) { return a.tc - b.tc; });
  var tl = 0.05 * 1.9 / Math.LN10;
  ok(e8.length === 2 && near(e8[0].amp / (e8[0].amp + e8[1].amp), 0.68, 1e-9) && near(e8[0].tc, 1 / (1 / 0.01055 + 1 / tl), 1e-6) && near(e8[1].tc, tl, 1e-6), 'cb808: fast stage 0.68 with tau 10.55 ms, long stage the rest');
  // rim shot: the band-pass Q follows DECAY (Q = t10 pi f / ln 10)
  var c9 = new RecCtx(); D.create(c9, 'rs808', { decay: 0.03 }).trigger(0, {});
  ok(near(biq(c9, 'bandpass')[0].Q.value, (0.03 - 0.0028) * Math.PI * 455 / Math.LN10, 1e-6), 'rs808: the resonator\'s Q sets its ring from DECAY');
  // Butterworth corners on the 808 low/high-passes that meant Q 0.707 (Chromium reads lowpass/highpass Q in dB)
  var ca = new RecCtx(); D.create(ca, 'ma808').trigger(0, {});
  ok(biq(ca, 'highpass').concat(biq(ca, 'lowpass')).every(function (b) { return near(b.Q.value, 20 * Math.log10(Math.SQRT1_2), 1e-9); }), 'ma808 filters are Butterworth (-3.01 dB)');
})();

Promise.all(pendingAsync).then(function () {
  console.log(fails ? 'FAILED: ' + fails + ' of ' + checks + ' checks failed' : 'OK: ' + checks + ' checks passed');
  process.exit(fails ? 1 : 0);
}, function (e) { console.log('FAIL exception ' + (e && e.stack)); process.exit(1); });
