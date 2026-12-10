#!/usr/bin/env node
/* Recut - tools/fx-bench.js (Effects team, E1): the effect units in headless Chromium.
 *
 * Usage:  node tools/fx-bench.js [--old <path to an earlier processors.js>] [--only identity,worklet,cpu] [--seconds 10]
 * Env:    PLAYWRIGHT_PATH (default /opt/node22/lib/node_modules/playwright), CHROMIUM_PATH (default /opt/pw-browsers/chromium)
 * Exit:   0 every check passed; 1 a check failed; 2 the harness could not run.
 *
 * identity  (needs --old) every existing processor type (the ten, decorrelate), the master chain and a sidechain ducker are built
 *           from the old and from the current processors.js in one OfflineAudioContext each (48 kHz, 2 s of seeded noise and a
 *           sweep in, Math.random seeded before each build), and the two renders are compared sample for sample (bit-exact).
 * worklet   with fx-processor.js added to the context: comp, truepeak, plate and room report engine 'worklet'; their render equals
 *           the same kernel run on the page's main thread (to float32 rounding of the parameters); a render equals itself; the
 *           comp's key input ducks (a 55 Hz burst on the key); the meter message arrives; every output sample is finite.
 * cpu       per-instance cost at 48 kHz: 8 instances of a unit in parallel on noise, an offline render of --seconds (default 10),
 *           best of three, minus the same graph with plain gain nodes; printed as percent of one core in real time.
 *           Short by design (the machine is shared): about 4 x 3 x 2 renders of 80 s of audio in total.
 */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path');
var ROOT = path.resolve(__dirname, '..');
var PLAYWRIGHT_PATH = process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright';
var CHROMIUM_PATH = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
var argv = process.argv.slice(2);
function arg(name, def) { var i = argv.indexOf(name); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : def; }
var OLD = arg('--old', null), ONLY = String(arg('--only', OLD ? 'identity,worklet,cpu' : 'worklet,cpu')).split(','), SECONDS = Number(arg('--seconds', 10));
var MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

var fails = 0, checks = 0;
function ok(c, m) { checks++; if (!c) { fails++; console.log('  FAIL ' + m); } else console.log('  ok   ' + m); }

var PAGE = '<!doctype html><meta charset="utf-8"><title>fx-bench</title>' +
  '<script src="/app/engine/core.js"></script>' +
  (OLD ? '<script src="/__old/processors.js"></script><script>window.OldP = window.Processors; window.Processors = undefined;</script>' : '') +
  '<script src="/app/engine/processors.js"></script><script src="/app/engine/worklets/fx-processor.js"></script>';

function serve() {
  return http.createServer(function (req, res) {
    var p = decodeURIComponent(req.url.split('?')[0]);
    var h = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-store' };
    if (p === '/__fx.html') { h['Content-Type'] = MIME['.html']; res.writeHead(200, h); return res.end(PAGE); }
    var file = p === '/__old/processors.js' && OLD ? path.resolve(OLD) : path.normalize(path.join(ROOT, p));
    if (file !== path.resolve(OLD || '') && file.indexOf(ROOT) !== 0) { res.writeHead(403, h); return res.end(); }
    fs.readFile(file, function (e, d) {
      if (e) { res.writeHead(404, h); return res.end(); }
      h['Content-Type'] = MIME[path.extname(file)] || 'application/octet-stream';
      res.writeHead(200, h); res.end(d);
    });
  });
}

// ------------------------------------------------------------------ in-page code
function pageHelpers() {
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function source(ctx, secs, seed) {
    var n = Math.round(secs * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate), r = rng(seed || 1), i, c;
    for (c = 0; c < 2; c++) { var d = b.getChannelData(c); for (i = 0; i < n; i++) { var t = i / ctx.sampleRate; d[i] = 0.3 * (r() * 2 - 1) + 0.5 * Math.sin(2 * Math.PI * (40 * t + 2000 * t * t)) * (t % 0.5 < 0.25 ? 1 : 0.1); } }
    var s = ctx.createBufferSource(); s.buffer = b; return s;
  }
  window.__identity = async function () {
    var types = ['filter', 'saturator', 'delay', 'reverb', 'eq3', 'compressor', 'limiter', 'sidechain', 'widener', 'chorus', 'decorrelate'];
    var variants = { reverb: [{}, { algo: 'freeverb' }, { seed: 7 }], delay: [{}, { loop: true, modRate: 2, modDepth: 0.002 }], limiter: [{}, { clipOn: true, clip: -3 }] };
    async function renderWith(P, build) {
      var ctx = new OfflineAudioContext(2, 2 * 48000, 48000), src = source(ctx, 2, 3);
      var origRandom = Math.random, rr = rng(99); Math.random = rr;
      var u; try { u = build(P, ctx); } finally { Math.random = origRandom; }
      src.connect(u.input); u.output.connect(ctx.destination); src.start(0);
      if (u.trigger) for (var t = 0.1; t < 2; t += 0.476) u.trigger(t);
      var b = await ctx.startRendering();
      return [b.getChannelData(0), b.getChannelData(1)];
    }
    var rows = [];
    async function cmp(name, build) {
      var a = await renderWith(window.OldP, build), b = await renderWith(window.Processors, build), a2 = await renderWith(window.OldP, build), diff = 0, det = 0, i, c;
      for (c = 0; c < 2; c++) for (i = 0; i < a[c].length; i++) { if (a[c][i] !== b[c][i]) diff++; if (a[c][i] !== a2[c][i]) det++; }
      rows.push({ name: name, diff: diff, selfDiff: det, n: 2 * a[0].length });
    }
    for (var k = 0; k < types.length; k++) {
      var vs = variants[types[k]] || [{}];
      for (var v = 0; v < vs.length; v++) await cmp(types[k] + (v ? ' ' + JSON.stringify(vs[v]) : ''), (function (t, o) { return function (P, ctx) { return P.create(ctx, t, o); }; })(types[k], vs[v]));
    }
    await cmp('master chain', function (P, ctx) { return P.master(ctx); });
    await cmp('chain filter + delay + reverb', function (P, ctx) { return P.chain(ctx, ['filter', { type: 'delay', name: 'echo', mix: 0.3 }, ['reverb', { size: 1 }]]); });
    return rows;
  };
  window.__worklet = async function () {
    var out = {}, types = ['comp', 'truepeak', 'plate', 'room'], sr = 48000;
    var settings = { comp: { threshold: -24, ratio: 4, knee: 6, attack: 0.005, release: 0.1, lookahead: 0.002, makeup: 3, detector: 'rms', autoRelease: true },
      truepeak: { ceiling: -1, gain: 9, release: 0.05 }, plate: { decay: 2, mix: 0.5, damping: 6000 }, room: { decay: 1.5, mix: 0.5 } };
    for (var k = 0; k < types.length; k++) {
      var t = types[k];
      async function once() {
        var ctx = new OfflineAudioContext(2, sr, sr); await ctx.audioWorklet.addModule('/app/engine/worklets/fx-processor.js');
        var src = source(ctx, 1, 5), u = window.Processors.create(ctx, t, settings[t]);
        src.connect(u.input); u.output.connect(ctx.destination); src.start(0);
        var b = await ctx.startRendering(); await new Promise(function (r) { setTimeout(r, 50); });
        return { engine: u.engine, L: b.getChannelData(0), R: b.getChannelData(1), meter: u.node && u.node.reduction, latency: u.latency, src: src.buffer };
      }
      var a = await once(), b = await once(), same = true, fin = true, i;
      for (i = 0; i < a.L.length; i++) { if (a.L[i] !== b.L[i] || a.R[i] !== b.R[i]) same = false; if (!isFinite(a.L[i]) || !isFinite(a.R[i])) fin = false; }
      // the same kernel on the main thread, parameters rounded to float32 as AudioParams hold them
      var p = {}, spec = window.Processors.spec(t), kk;
      for (kk in spec) if (spec.hasOwnProperty(kk)) { var v = settings[t].hasOwnProperty(kk) ? settings[t][kk] : spec[kk].value; v = kk === 'detector' ? (v === 'rms' ? 1 : 0) : (typeof v === 'boolean' ? (v ? 1 : 0) : v); p[kk] = Math.fround(v); }
      var K = new KERNELS[t](sr), P = readParams(t, p), n = a.L.length, iL = a.src.getChannelData(0), iR = a.src.getChannelData(1), oL = new Float32Array(128), oR = new Float32Array(128), err = 0, firstBad = -1;
      for (i = 0; i < n; i += 128) {
        if (t === 'comp') K.process(iL.subarray(i, i + 128), iR.subarray(i, i + 128), null, null, oL, oR, 128, P); else K.process(iL.subarray(i, i + 128), iR.subarray(i, i + 128), oL, oR, 128, P);
        for (var j = 0; j < 128; j++) { var ee = Math.max(Math.abs(oL[j] - a.L[i + j]), Math.abs(oR[j] - a.R[i + j])); if (ee > 1e-4 && firstBad < 0) firstBad = i + j; err = Math.max(err, ee); }
      }
      out[t] = { engine: a.engine, same: same, finite: fin, maxErr: err, firstBad: firstBad, meter: a.meter, latency: a.latency };
    }
    // key input: a bass tone, a 55 Hz burst on the key every 0.5 s
    var ctx = new OfflineAudioContext(2, sr, sr); await ctx.audioWorklet.addModule('/app/engine/worklets/fx-processor.js');
    var bass = ctx.createOscillator(); bass.frequency.value = 51.5; bass.type = 'sawtooth';
    var bg = ctx.createGain(); bg.gain.value = 0.25; bass.connect(bg);
    var kick = ctx.createOscillator(); kick.frequency.value = 55; var kg = ctx.createGain(); kg.gain.value = 0; kick.connect(kg);
    for (var tt = 0.1; tt < 1; tt += 0.5) { kg.gain.setValueAtTime(0.9, tt); kg.gain.setTargetAtTime(0, tt, 0.06); }
    var c = window.Processors.create(ctx, 'comp', { threshold: -30, ratio: 8, attack: 0.002, release: 0.12 });
    window.Processors.connectKey(c, kg);
    bg.connect(c.input); c.output.connect(ctx.destination); bass.start(0); kick.start(0);
    var buf = await ctx.startRendering(), d = buf.getChannelData(0);
    function pk(a0, a1) { var m = 0; for (var q = Math.round(a0 * sr); q < Math.round(a1 * sr); q++) m = Math.max(m, Math.abs(d[q])); return m; }
    out.key = { before: pk(0.02, 0.09), during: pk(0.13, 0.16), after: pk(0.5, 0.59), extKey: c.params.extKey };
    return out;
  };
  window.__cpu = async function (a) {
    var sr = 48000, N = 8, res = {};
    async function one(t) {
      var ctx = new OfflineAudioContext(2, Math.round(a.seconds * sr), sr); await ctx.audioWorklet.addModule('/app/engine/worklets/fx-processor.js');
      var src = source(ctx, a.seconds, 9), units = [];
      for (var i = 0; i < N; i++) {
        var u = t === 'gain' ? { input: ctx.createGain(), output: null } : window.Processors.create(ctx, t, t === 'truepeak' ? { gain: 9 } : (t === 'comp' ? { threshold: -30, lookahead: 0.003 } : {}));
        if (t === 'gain') u.output = u.input;
        src.connect(u.input); u.output.connect(ctx.destination); units.push(u);
      }
      src.start(0);
      var t0 = performance.now(); await ctx.startRendering(); return performance.now() - t0;
    }
    var types = ['gain', 'comp', 'truepeak', 'plate', 'room'];
    for (var k = 0; k < types.length; k++) { var best = 1e9; for (var r = 0; r < 3; r++) best = Math.min(best, await one(types[k])); res[types[k]] = best; }
    return res;
  };
}

async function main() {
  var playwright, browser;
  try { playwright = require(PLAYWRIGHT_PATH); } catch (e) { console.error('fx-bench: cannot load Playwright from ' + PLAYWRIGHT_PATH); return 2; }
  var server = serve(); await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  try { browser = await playwright.chromium.launch({ executablePath: CHROMIUM_PATH, headless: true }); }
  catch (e) { console.error('fx-bench: cannot launch Chromium: ' + e.message); server.close(); return 2; }
  var page = await browser.newPage(), errs = [];
  page.on('pageerror', function (e) { errs.push(String(e)); });
  await page.goto('http://127.0.0.1:' + server.address().port + '/__fx.html');
  await page.evaluate(pageHelpers);
  try {
    if (ONLY.indexOf('identity') >= 0 && OLD) {
      console.log('identity: existing units, old against current processors.js, bit-exact (48 kHz, 2 s)');
      var rows = await page.evaluate(function () { return window.__identity(); });
      rows.forEach(function (r) {
        if (r.selfDiff > 0) { console.log('     not compared: ' + r.name + ': the OLD file rendered twice differs from itself in ' + r.selfDiff + ' of ' + r.n + ' samples (Chromium does not render this native graph deterministically); old against current: ' + r.diff); return; }
        ok(r.diff === 0, r.name + ': ' + r.diff + ' of ' + r.n + ' samples differ (old against itself: 0)');
      });
    }
    if (ONLY.indexOf('worklet') >= 0) {
      console.log('worklet: the four units on AudioWorklet (48 kHz, 1 s)');
      var w = await page.evaluate(function () { return window.__worklet(); });
      ['comp', 'truepeak', 'plate', 'room'].forEach(function (t) {
        var r = w[t];
        ok(r.engine === 'worklet' && r.same && r.finite && r.maxErr < 1e-4, t + ': engine ' + r.engine + ', render equals itself: ' + r.same + ', finite: ' + r.finite + ', largest difference from the main-thread kernel ' + r.maxErr.toExponential(2) + (r.firstBad >= 0 ? ' (first above 1e-4 at sample ' + r.firstBad + ')' : '') + ', latency ' + r.latency + ', meter ' + (typeof r.meter === 'number' ? r.meter.toFixed(2) + ' dB' : r.meter));
      });
      var k = w.key, db = function (x) { return (20 * Math.log10(Math.max(x, 1e-9))).toFixed(1); };
      ok(k.extKey === true && k.during < 0.3 * k.before && k.after > 0.8 * k.before, 'comp key input: bass peak ' + db(k.before) + ' dBFS before the key burst, ' + db(k.during) + ' 30 to 60 ms into it, ' + db(k.after) + ' after; extKey ' + k.extKey);
    }
    if (ONLY.indexOf('cpu') >= 0) {
      console.log('cpu: 8 instances in parallel, ' + SECONDS + ' s at 48 kHz offline, best of 3');
      var c = await page.evaluate(function (a) { return window.__cpu(a); }, { seconds: SECONDS });
      console.log('     baseline (8 gain nodes): ' + c.gain.toFixed(0) + ' ms');
      ['comp', 'truepeak', 'plate', 'room'].forEach(function (t) {
        var per = Math.max(0, c[t] - c.gain) / 8, pct = per / (SECONDS * 1000) * 100;
        console.log('     ' + t + ': ' + c[t].toFixed(0) + ' ms for 8; per instance ' + per.toFixed(1) + ' ms per ' + SECONDS + ' s = ' + pct.toFixed(2) + ' % of one core');
      });
    }
  } catch (e) { console.error('fx-bench: ' + (e && e.stack || e)); fails++; }
  if (errs.length) { console.log('page errors: ' + errs.join(' | ')); fails++; }
  await browser.close(); server.close();
  console.log(fails ? 'FAILED: ' + fails + ' of ' + checks + ' checks' : 'OK: ' + checks + ' checks passed');
  return fails ? 1 : 0;
}
main().then(function (c) { process.exit(c); });
