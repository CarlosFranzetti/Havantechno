#!/usr/bin/env node
/* tools/modeld-bench.js - the HVT-D's ladder and mixer on the worklet path in headless Chromium, against A6's SPICE tables
 * (tools/spice/modeld/ref/). B3, Studio Crew, 2026-12-10, on the pattern of tools/tb303-bench.js.
 *
 * Usage:   node tools/modeld-bench.js [--only ac,osc,dist,drive,track,cpu,live] [--tiers 0,1] [--out tools/out/modeld-bench.json]
 * Env:     PLAYWRIGHT_PATH (default /opt/node22/lib/node_modules/playwright), CHROMIUM_PATH (default /opt/pw-browsers/chromium)
 * Exit:    0 measured and written (failing rows are printed as FAIL; they do not change the exit code); 2 the harness could
 *          not run (no Playwright, no Chromium, no worklet, no reference tables).
 *
 * Tiers: filterModel 0 'delayed' (the ImprovedMoog ladder with its one-sample loop delay and the tuneFix / tuneGain patches,
 * the engine before 2026-12-10) and 1 'delayfree' (the same circuit model solved implicitly). Both run in one pass.
 * The filter sections use the processor's filter-test mode (Classics opts._filterTest): the node's input, in volts at Q29's
 * base, replaces the mixer; the cutoff parameter is A6's fc_hz = I / (8 pi VT C) (the single-stage corner); emphasis is k.
 * Rules, fixed before any comparison was run (docs/research/2026-12-10-studio-crew/transcripts/log-B3.md, 02:51 EST):
 *  ac    (1) k 0: f3 / fc against A6's ladder_f3_hz / fc_hz, 50 to 400 uA, within 3 %.
 *        (2) passband loss at A6's passband_hz, k = A6's k_est, against A6's passband_loss_db, k_est < 3.9, within 0.5 dB.
 *        (3) REMPH 7000 / 5000 / 3000 / 2000 / 1000: peak frequency (maximum above fc / 5) over fc within 3 % of A6's
 *            peak_hz / fc_hz; peak height re the passband_hz level within 1.5 dB of A6's.
 *  osc   (4) self-oscillation, a 1 mV step in, k from 3.3 in steps of 0.02, 1.2 s each: oscillating = peak-to-peak over the
 *            last 0.2 s above A6's 50 mV at the output node referred to the ladder (0.79 mV) and not falling. Onset within A6's interval (k of the last REMPH that does not
 *            oscillate, k of the first that does; k from filter-ac's k_est, interpolated in REMPH) widened by 0.05;
 *            25 uA printed only. Frequency over fc (rising zero crossings, last 0.2 s) within 3 % of A6's freq_over_fc,
 *            at A6's first oscillating REMPH and at REMPH 0.01, at k = max(that k, our onset + 0.05).
 *  dist  (5) a 220 Hz sine at A6's VIN, 100 uA: filter-dist (5 to 160 mV; REMPH open, 10000, 5000 at k_est) and mixer.json
 *            drive_cases (knob 10 and 5, one to three oscillators); THD (h2..h10) and H3 re the fundamental from a DFT of
 *            four periods after 0.1 s; within 3 dB of A6 where A6's THD is 0.3 to 25 %, printed only elsewhere.
 *  drive (6) one saw at mark 10 at the input pair (MD.drive x volGain(10) x 2VT / VT2, volts) against A6's 13.07 mV
 *            within 1 dB; the knob law at marks 2, 5, 8 printed beside A6's (linear pot, A6's assumption).
 *  track (7) the voice with oscillators off, both keyboard switches, contour 0, emphasis marks 8 and 10, notes 24 to 96:
 *            singing frequency against the cutoff parameter x 2^(0.967 (n - 36) / 12), within 10 cents up to 8 kHz.
 *  cpu   (8) offline render time of 20 s of the default bass line per tier, best of 3.
 *  live  (8) microseconds per process() call, 1 and 8 instances, 6 s, best of 3 (the served processor's hvt-modeld is
 *            wrapped with Date.now() as tb303-bench does), underruns, the context clock against the wall clock.
 * Nothing here was listened to, and nothing is compared with a real instrument: A6's tables are a SPICE model with generic
 * transistor models.
 */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), os = require('os');

var ROOT = path.resolve(__dirname, '..');
var REF = path.join(ROOT, 'tools', 'spice', 'modeld', 'ref');
var PLAYWRIGHT_PATH = process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright';
var CHROMIUM_PATH = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
var SR = 44100, TWO_VT = 0.0517, VT2 = 2 * 0.312;
var args = process.argv.slice(2), arg = function (k) { var i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
var ONLY = arg('--only') ? arg('--only').split(',') : null;
var TIERS = (arg('--tiers') || '0,1').split(',').map(Number);
var OUT = arg('--out') || path.join(ROOT, 'tools', 'out', 'modeld-bench.json');
var PROC_URL = '/app/engine/worklets/classics-processor.js';
function want(k) { return !ONLY || ONLY.indexOf(k) >= 0; }
// oscPP: A6's 'oscillates' is 50 mV p-p at the output node, 36.03 dB above the ladder (A6's gain at 100 uA, k 0): 0.79 mV at
// the ladder, where this bench reads. The first run (log 02:51) used 10 mV here, a units slip found at 03:05 and corrected
var TOL = { oscPP: 0.05 / Math.pow(10, 36.03 / 20), f3Pct: 3, lossDb: 0.5, peakFPct: 3, peakDb: 1.5, onsetK: 0.05, oscFPct: 3, distDb: 3, distMin: 0.3, distMax: 25, driveDb: 1, trackCt: 10, trackMaxHz: 8000 };

// ------------------------------------------------------------------ maths
function fft(re, im) {
  var N = re.length, i, j, len;
  for (i = 1, j = 0; i < N; i++) { var bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (len = 2; len <= N; len <<= 1) {
    var ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (i = 0; i < N; i += len) { var cr = 1, ci = 0; for (var k = 0; k < len / 2; k++) { var a = i + k, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; var nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
}
function magnitude(x) {          // |FFT| of x (length a power of two); df = SR / N
  var N = x.length, re = new Float64Array(N), im = new Float64Array(N), i;
  for (i = 0; i < N; i++) re[i] = x[i];
  fft(re, im);
  var m = new Float64Array(N / 2); for (i = 0; i < N / 2; i++) m[i] = Math.hypot(re[i], im[i]);
  return { m: m, df: SR / N };
}
function dbAt(sp, f) { var i = Math.round(f / sp.df); return 20 * Math.log10(sp.m[i] + 1e-30); }
function interpDb(freqs, db, f) {
  for (var i = 1; i < freqs.length; i++) if (freqs[i] >= f) { var a = Math.log(freqs[i - 1]), b = Math.log(freqs[i]), u = (Math.log(f) - a) / (b - a); return db[i - 1] + u * (db[i] - db[i - 1]); }
  return db[db.length - 1];
}
function dft(x, from, n, f) { var re = 0, im = 0; for (var i = 0; i < n; i++) { var p = 2 * Math.PI * f * i / SR; re += x[from + i] * Math.cos(p); im -= x[from + i] * Math.sin(p); } return 2 * Math.hypot(re, im) / n; }
function pp(x, a, b) { var lo = Infinity, hi = -Infinity; for (var i = a; i < b; i++) { if (x[i] < lo) lo = x[i]; if (x[i] > hi) hi = x[i]; } return hi - lo; }
function zcFreq(x, a, b) {
  var m = 0, i; for (i = a; i < b; i++) m += x[i]; m /= (b - a);
  var first = -1, last = -1, n = 0;
  for (i = a + 1; i < b; i++) if (x[i - 1] < m && x[i] >= m) { var t = i - 1 + (m - x[i - 1]) / (x[i] - x[i - 1]); if (first < 0) first = t; else n++; last = t; }
  return n > 0 ? n * SR / (last - first) : 0;
}
function r2(v) { return Math.round(v * 100) / 100; }
function r3(v) { return Math.round(v * 1000) / 1000; }
function r4(v) { return Math.round(v * 10000) / 10000; }
function decode(b64) { var buf = Buffer.from(b64, 'base64'); return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4); }

// ------------------------------------------------------------------ server (COOP/COEP like tools/serve.js)
var MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
function serve() {
  return http.createServer(function (req, res) {
    var p = decodeURIComponent(req.url.split('?')[0]), file = path.normalize(path.join(ROOT, p));
    var h = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-store' };
    if (file.indexOf(ROOT) !== 0) { res.writeHead(403, h); return res.end(); }
    fs.readFile(file, function (e, d) {
      if (e) { res.writeHead(p === '/favicon.ico' ? 204 : 404, h); return res.end(); }
      h['Content-Type'] = MIME[path.extname(file)] || 'application/octet-stream';
      if (p === PROC_URL && want('live')) d = Buffer.from(timed(String(d)));
      res.writeHead(200, h); res.end(d);
    });
  });
}
function timed(src) {
  var reg = "registerProcessor('hvt-modeld', ModelDProcessor);";
  if (src.indexOf(reg) < 0) return src;
  return src.replace(reg, "class TimedModelD extends ModelDProcessor {\n" +
    "  constructor(o) { super(o); this.__ms = 0; this.__n = 0; var h = this.port.onmessage, self = this;\n" +
    "    this.port.onmessage = function (e) { if (e.data === '__stats') self.port.postMessage({ ms: self.__ms, n: self.__n }); else if (h) h(e); }; }\n" +
    "  process(i, o, p) { var t = Date.now(), r = super.process(i, o, p); this.__ms += Date.now() - t; this.__n++; return r; }\n" +
    "}\nregisterProcessor('hvt-modeld', TimedModelD);");
}

// ------------------------------------------------------------------ in the page
function pageHelper() {
  if (window.Panels) { window.Panels.a3 = true; window.Panels.b3 = true; window.Panels.b3d = true; }   // every engine row, for the bench
  window.__b64 = function (f) { var u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength), s = '', i; for (i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  // the filter alone: input in volts (impulse, step or sine), processor values set directly
  window.__ft = async function (a) {
    var n = a.n, octx = new OfflineAudioContext(1, n, 44100);
    if (!(await Worklets.load(octx))) throw new Error('worklet did not load');
    var inst = Classics.create(octx, 'modeld', { _filterTest: {} });
    if (inst.engine !== 'worklet') throw new Error('not on the worklet path');
    var P = {}; inst._node.parameters.forEach(function (p, k) { P[k] = p; });
    P.filterModel.value = a.tier; P.cutoff.value = a.fc; P.emphasis.value = a.k;
    inst._node.connect(octx.destination);
    var buf = octx.createBuffer(1, n, 44100), x = buf.getChannelData(0), i;
    if (a.sine) for (i = 0; i < n; i++) x[i] = a.amp * Math.sin(2 * Math.PI * a.sine * i / 44100);
    else if (a.step) for (i = a.at; i < n; i++) x[i] = a.amp;
    else x[a.at] = a.amp;
    var src = octx.createBufferSource(); src.buffer = buf; src.connect(inst._node); src.start(0);
    var b = await octx.startRendering();
    return window.__b64(b.getChannelData(0));
  };
  // the voice: spec options (panel marks), notes; returns the output and the render time
  window.__voice = async function (a) {
    var octx = new OfflineAudioContext(1, Math.ceil(44100 * a.seconds), 44100);
    if (!(await Worklets.load(octx))) throw new Error('worklet did not load');
    var inst = Classics.create(octx, 'modeld', a.opts);
    if (inst.engine !== 'worklet') throw new Error('not on the worklet path');
    inst.out.connect(octx.destination);
    a.notes.forEach(function (n) { inst.trigger(n.t, n); });
    var t0 = performance.now(), b = await octx.startRendering(), ms = performance.now() - t0;
    return [window.__b64(b.getChannelData(0)), ms];
  };
  window.__live = async function (a) {
    var ctx = new AudioContext({ sampleRate: 44100 });
    if (!(await Worklets.load(ctx))) throw new Error('worklet did not load (live)');
    await ctx.resume();
    var g = ctx.createGain(); g.gain.value = 0.02; g.connect(ctx.destination);
    var insts = [], k, t0 = ctx.currentTime + 0.3;
    for (k = 0; k < a.n; k++) {
      var o = {}, q; for (q in a.opts) o[q] = a.opts[q];
      var inst = Classics.create(ctx, 'modeld', o);
      if (inst.engine !== 'worklet') throw new Error('not on the worklet path (live)');
      inst.out.connect(g); insts.push(inst);
      a.notes.forEach(function (e) { var e2 = {}, z; for (z in e) e2[z] = e[z]; inst.trigger(t0 + e.t, e2); });
    }
    var ps = ctx.playbackStats || null, u0 = ps ? ps.underrunEvents : null, w0 = performance.now(), c0 = ctx.currentTime;
    await new Promise(function (r) { setTimeout(r, a.seconds * 1000 + 300); });
    var u1 = ps ? ps.underrunEvents : null, wall = (performance.now() - w0) / 1000, adv = ctx.currentTime - c0;
    var stats = await Promise.all(insts.map(function (inst) { return new Promise(function (res) {
      var port = inst._node.port, done = false, prev = port.onmessage;
      port.onmessage = function (e) { if (!done && e.data && e.data.n != null) { done = true; res(e.data); } else if (prev) prev(e); };
      port.postMessage('__stats'); setTimeout(function () { if (!done) { done = true; res(null); } }, 1000);
    }); }));
    insts.forEach(function (i) { i.dispose(); });
    await ctx.close();
    return { stats: stats, underruns: u0 == null ? null : u1 - u0, clockOverWall: adv / wall };
  };
}

// ------------------------------------------------------------------ the sections
var rows = [], pass = 0, fail = 0, info = 0;
function row(sec, tier, name, ours, ref, ok, counted) {
  var st = counted === false ? 'INFO' : (ok ? 'PASS' : 'FAIL');
  if (st === 'PASS') pass++; else if (st === 'FAIL') fail++; else info++;
  rows.push({ section: sec, tier: tier, name: name, ours: ours, ref: ref, status: st });
  console.log('  ' + st + '  t' + tier + '  ' + sec + '  ' + name + ': ours ' + ours + ', ref ' + ref);
}
function kAt(ac, ictl, remph) {     // A6's k_est at a current and REMPH, interpolated in REMPH (log) when not on the grid
  var cs = ac.cases.filter(function (c) { return c.ictl === ictl && c.remph_ohms != null; }).sort(function (a, b) { return a.remph_ohms - b.remph_ohms; });
  for (var i = 0; i < cs.length; i++) if (cs[i].remph_ohms === remph) return cs[i].k_est;
  for (i = 1; i < cs.length; i++) if (cs[i].remph_ohms > remph) { var a = cs[i - 1], b = cs[i], u = (Math.log(remph) - Math.log(a.remph_ohms)) / (Math.log(b.remph_ohms) - Math.log(a.remph_ohms)); return a.k_est + u * (b.k_est - a.k_est); }
  return null;
}

async function acSection(page, ac, tier, out) {
  var FT = async function (fc, k) { var n = 1 << 17; return decode(await page.evaluate(function (a) { return window.__ft(a); }, { n: n, tier: tier, fc: fc, k: k, amp: 1e-4, at: 100 })); };
  var curr = [5e-5, 1e-4, 2e-4, 4e-4];
  for (var ci = 0; ci < curr.length; ci++) {
    var I = curr[ci], open = ac.cases.filter(function (c) { return c.ictl === I && c.remph_ohms == null; })[0], fc = open.fc_hz;
    var sp0 = magnitude(await FT(fc, 0)), ref0 = sp0.m[Math.round(fc / 20 / sp0.df)], f3 = 0, i;
    for (i = Math.round(fc / 20 / sp0.df); i < sp0.m.length; i++) if (sp0.m[i] < ref0 * Math.SQRT1_2) { f3 = i * sp0.df; break; }
    var a6 = open.ladder_f3_hz / fc;
    row('ac', tier, 'f3/fc k0 ' + I * 1e6 + 'uA', r4(f3 / fc), r4(a6), Math.abs(f3 / fc / a6 - 1) * 100 <= TOL.f3Pct);
    out.push({ ictl: I, f3OverFc: f3 / fc, a6: a6 });
    var pb = open.passband_hz, l0 = dbAt(sp0, pb);
    var withK = ac.cases.filter(function (c) { return c.ictl === I && c.remph_ohms != null && c.k_est > 0 && c.k_est < 3.9; });
    for (var j = 0; j < withK.length; j++) {
      var c = withK[j], sp = magnitude(await FT(fc, c.k_est)), loss = l0 - dbAt(sp, pb);
      row('ac', tier, 'passband loss ' + I * 1e6 + 'uA R' + c.remph_ohms + ' k' + r3(c.k_est), r2(loss), c.passband_loss_db, Math.abs(loss - c.passband_loss_db) <= TOL.lossDb);
      if ([7000, 5000, 3000, 2000, 1000].indexOf(c.remph_ohms) >= 0) {
        var pk = 0, pf = 0;
        for (i = Math.round(fc / 5 / sp.df); i < sp.m.length; i++) if (sp.m[i] > pk) { pk = sp.m[i]; pf = i * sp.df; }
        var h = 20 * Math.log10(pk) - dbAt(sp, pb), hA = c.peak_db - interpDb(ac.freqs_hz, c.db, pb);
        row('ac', tier, 'peak f/fc ' + I * 1e6 + 'uA R' + c.remph_ohms, r4(pf / fc), r4(c.peak_hz / fc), Math.abs(pf / c.peak_hz - 1) * 100 <= TOL.peakFPct);
        row('ac', tier, 'peak height dB ' + I * 1e6 + 'uA R' + c.remph_ohms, r2(h), r2(hA), Math.abs(h - hA) <= TOL.peakDb);
        out.push({ ictl: I, remph: c.remph_ohms, k: c.k_est, loss: loss, peakOverFc: pf / fc, height: h, a6Height: hA });
      }
    }
  }
}

async function oscSection(page, ac, so, tier, out) {
  var N = Math.round(1.2 * SR), W = Math.round(0.2 * SR);
  var run = async function (fc, k) { return decode(await page.evaluate(function (a) { return window.__ft(a); }, { n: N, tier: tier, fc: fc, k: k, amp: 1e-3, at: 100, step: true })); };
  var sings = function (y) {
    var a = N - W, p = pp(y, a, N), pA = pp(y, a, a + Math.round(0.05 * SR)), pB = pp(y, N - Math.round(0.05 * SR), N);
    return p > TOL.oscPP && pB >= 0.9 * pA;
  };
  var curr = [2.5e-5, 1e-4, 4e-4];
  for (var ci = 0; ci < curr.length; ci++) {
    var I = curr[ci], cs = so.cases.filter(function (c) { return c.ictl === I; }).sort(function (a, b) { return b.remph_ohms - a.remph_ohms; });
    var fc = cs[0].fc_hz, lastNo = null, firstYes = null;
    cs.forEach(function (c) { if (!c.oscillates) lastNo = c; else if (!firstYes) firstYes = c; });
    var kLo = kAt(ac, I, lastNo.remph_ohms), kHi = kAt(ac, I, firstYes.remph_ohms), onset = null, k, y;
    for (k = 3.3; k <= 4.6 + 1e-9; k += 0.02) { y = await run(fc, k); if (sings(y)) { onset = k; break; } }
    row('osc', tier, 'onset k ' + I * 1e6 + 'uA', onset == null ? 'none to 4.6' : r2(onset), '(' + r3(kLo) + ', ' + r3(kHi) + ']',
        onset != null && onset >= kLo - TOL.onsetK && onset <= kHi + TOL.onsetK, I >= 5e-5);
    var at = [firstYes, cs.filter(function (c) { return c.remph_ohms === 0.01; })[0]];
    for (var q = 0; q < at.length; q++) {
      var c = at[q], kc = c.remph_ohms === 0.01 ? kAt(ac, I, 0.01) : kHi, kr = onset == null ? kc : Math.max(kc, onset + 0.05);
      y = await run(fc, kr);
      var f = sings(y) ? zcFreq(y, N - W, N) : 0;
      row('osc', tier, 'sing f/fc ' + I * 1e6 + 'uA R' + c.remph_ohms + ' k' + r2(kr), f ? r4(f / fc) : 'silent', c.freq_over_fc, f > 0 && Math.abs(f / fc / c.freq_over_fc - 1) * 100 <= TOL.oscFPct);
      out.push({ ictl: I, remph: c.remph_ohms, k: kr, fOverFc: f / fc, a6: c.freq_over_fc });
    }
    out.push({ ictl: I, onset: onset, a6: [kLo, kHi] });
  }
}

async function distOne(page, tier, fc, k, vin) {
  var n = Math.round(0.2 * SR) + 900, y = decode(await page.evaluate(function (a) { return window.__ft(a); }, { n: n, tier: tier, fc: fc, k: k, amp: vin, sine: 220 }));
  var from = Math.round(0.1 * SR), len = Math.round(4 * SR / 220), h = [], j;
  for (j = 1; j <= 10; j++) h.push(dft(y, from, len, 220 * j));
  var s = 0; for (j = 1; j < 10; j++) s += h[j] * h[j];
  return { thd: 100 * Math.sqrt(s) / h[0], h3: 20 * Math.log10(h[2] / h[0]) };
}
async function distSection(page, ac, dist, mix, tier, out) {
  var cases = dist.cases.filter(function (c) { return c.ictl === 1e-4; });
  var judge = function (name, o, A, h3A) {
    var counted = A.thd_pct >= TOL.distMin && A.thd_pct <= TOL.distMax, d = 20 * Math.log10(o.thd / A.thd_pct);
    row('dist', tier, name + ' THD %', r3(o.thd), r3(A.thd_pct), Math.abs(d) <= TOL.distDb, counted);
    row('dist', tier, name + ' H3 dB', r2(o.h3), h3A, Math.abs(o.h3 - h3A) <= TOL.distDb, counted);
  };
  for (var i = 0; i < cases.length; i++) {
    var c = cases[i], k = c.remph_ohms == null ? 0 : kAt(ac, 1e-4, c.remph_ohms);
    for (var j = 0; j < c.levels.length; j++) {
      var L = c.levels[j]; if (L.vin_peak > 0.16) continue;
      var o = await distOne(page, tier, c.fc_hz, k, L.vin_peak);
      judge('100uA R' + (c.remph_ohms == null ? 'open' : c.remph_ohms) + ' ' + L.vin_peak * 1000 + 'mV', o, L, L.harmonics_db_re_fund[1]);
      out.push({ remph: c.remph_ohms, vin: L.vin_peak, thd: o.thd, h3: o.h3, a6thd: L.thd_pct, a6h3: L.harmonics_db_re_fund[1] });
    }
  }
  var dc = mix.drive_cases.filter(function (c) { return c.ictl === 1e-4; });
  for (i = 0; i < dc.length; i++) {
    var d = dc[i], od = await distOne(page, tier, d.fc_hz, 0, d.pin4_peak_v);
    judge('mixer knob ' + d.knob + ' x' + d.oscillators, od, d, d.harmonics_db_re_fund[1]);
    out.push({ knob: d.knob, oscillators: d.oscillators, vin: d.pin4_peak_v, thd: od.thd, h3: od.h3, a6thd: d.thd_pct });
  }
}

function driveSection(mix, page, out) {
  var src = fs.readFileSync(path.join(ROOT, 'app', 'engine', 'worklets', 'classics-processor.js'), 'utf8');
  var drive = Number((src.match(/\n\s*drive:\s*([0-9.e-]+)/) || [])[1]);
  return page.evaluate(function () { return [2, 5, 8, 10].map(function (m) { return Classics.values('modeld', 'mixOsc1', m)[0][1]; }); }).then(function (g) {
    var volts = drive * g[3] * 1.0 * TWO_VT / VT2, a6 = mix.transfer.filter(function (t) { return t.knob === 10; })[0].q29_base_over_source * mix.oscillator_peak_v;
    row('drive', '-', 'one saw at mark 10 at Q29 (mV), MD.drive ' + drive, r3(volts * 1000), r3(a6 * 1000), Math.abs(20 * Math.log10(volts / a6)) <= TOL.driveDb);
    [2, 5, 8].forEach(function (m, i) {
      var tA = mix.transfer.filter(function (t) { return t.knob === m; })[0], a6db = 20 * Math.log10(tA.q29_base_over_source / mix.transfer.filter(function (t) { return t.knob === 10; })[0].q29_base_over_source);
      row('drive', '-', 'knob law dB re 10 at mark ' + m, r2(20 * Math.log10(g[i] / g[3])), r2(a6db), true, false);
    });
    out.drive = drive; out.mark10mV = volts * 1000; out.a6mV = a6 * 1000;
  });
}

async function trackSection(page, tier, out) {
  var notes = [24, 36, 48, 60, 72, 84, 96], marks = [8, 10];
  var cut0 = await page.evaluate(function () { return Classics.values('modeld', 'cutoff', 0)[0][1]; });
  for (var mi = 0; mi < marks.length; mi++) {
    var rel0 = null;
    for (var ni = 0; ni < notes.length; ni++) {
      var nn = notes[ni], opts = { filterModel: tier ? 'delayfree' : 'delayed', mixOsc1: 0, mixOsc2: 0, mixOsc3: 0, contour: 0, keyTrack1: 1, keyTrack2: 1, emphasis: marks[mi], cutoff: 0, sustain: 10, attack: 0, fSustain: 10 };
      var r = await page.evaluate(function (a) { return window.__voice(a); }, { seconds: 1.6, opts: opts, notes: [{ t: 0.02, midi: nn, dur: 1.55 }] });
      var y = decode(r[0]), f = pp(y, Math.round(1.1 * SR), Math.round(1.5 * SR)) > 1e-3 ? zcFreq(y, Math.round(1.1 * SR), Math.round(1.5 * SR)) : 0;
      var exp = cut0 * Math.pow(2, 0.967 * (nn - 36) / 12), ct = f ? 1200 * Math.log2(f / exp) : null;
      if (nn === 36) rel0 = ct;
      row('track', tier, 'mark ' + marks[mi] + ' note ' + nn + ' (expect ' + Math.round(exp) + ' Hz) cents', ct == null ? 'silent' : r2(ct), 0, ct != null && Math.abs(ct) <= TOL.trackCt, exp <= TOL.trackMaxHz);
      out.push({ mark: marks[mi], note: nn, f: f, expect: exp, cents: ct });
    }
  }
}

function bassLine(seconds) {
  var n = [], bl8 = [36, 36, 43, 36, 39, 36, 41, 34], q;
  for (q = 0; q * 0.25 < seconds - 0.3; q++) n.push({ t: 0.05 + q * 0.25, midi: bl8[q % 8], dur: 0.2275, step: q });
  return n;
}
async function cpuSection(page, tier, out) {
  var best = Infinity;
  for (var k = 0; k < 3; k++) {
    var r = await page.evaluate(function (a) { return window.__voice(a); }, { seconds: 20, opts: { filterModel: tier ? 'delayfree' : 'delayed' }, notes: bassLine(20) });
    best = Math.min(best, r[1]);
  }
  row('cpu', tier, 'offline 20 s default bass line (ms, best of 3)', Math.round(best), '-', true, false);
  out.offlineMs = best;
}
async function liveSection(page, tier, out) {
  for (var n of [1, 8]) {
    var best = null;
    for (var k = 0; k < 3; k++) {
      var r = await page.evaluate(function (a) { return window.__live(a); }, { n: n, seconds: 6, opts: { filterModel: tier ? 'delayfree' : 'delayed' }, notes: bassLine(6) });
      var ms = 0, calls = 0; r.stats.forEach(function (s) { if (s) { ms += s.ms; calls += s.n; } });
      var us = calls ? 1000 * ms / calls : null;
      if (us != null && (best == null || us < best.us)) best = { us: us, underruns: r.underruns, clockOverWall: r.clockOverWall };
    }
    row('live', tier, n + ' instance(s): us per process() call (Date.now resolution 1 ms), underruns, clock/wall', best ? r2(best.us) + ', ' + best.underruns + ', ' + r3(best.clockOverWall) : 'none', '-', true, false);
    out['n' + n] = best;
  }
}

// ------------------------------------------------------------------ main
async function main() {
  var t0 = Date.now(), playwright, ac, so, dist, mix;
  try {
    ac = JSON.parse(fs.readFileSync(path.join(REF, 'filter-ac.json'), 'utf8')); so = JSON.parse(fs.readFileSync(path.join(REF, 'filter-selfosc.json'), 'utf8'));
    dist = JSON.parse(fs.readFileSync(path.join(REF, 'filter-dist.json'), 'utf8')); mix = JSON.parse(fs.readFileSync(path.join(REF, 'mixer.json'), 'utf8'));
  } catch (e) { console.error('modeld-bench: cannot read A6\'s tables in ' + REF); return 2; }
  try { playwright = require(PLAYWRIGHT_PATH); } catch (e) { console.error('modeld-bench: cannot load Playwright from ' + PLAYWRIGHT_PATH); return 2; }
  var server = serve();
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  var browser;
  try { browser = await playwright.chromium.launch({ executablePath: CHROMIUM_PATH, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] }); }
  catch (e) { server.close(); console.error('modeld-bench: Chromium did not launch: ' + String(e).split('\n')[0]); return 2; }
  var page = await browser.newPage(), errors = [];
  page.on('pageerror', function (e) { errors.push(String(e)); });
  await page.goto('http://127.0.0.1:' + server.address().port + '/app/index.html');
  await page.waitForFunction(function () { return !!(window.Classics && window.Worklets); });
  await page.evaluate(pageHelper);
  var res = { meta: { date: new Date().toISOString(), sampleRate: SR, tiers: TIERS, loadavg: os.loadavg().map(r2), cpus: os.cpus().length, tol: TOL } };
  console.log('modeld-bench: load average ' + res.meta.loadavg.join(' ') + ' on ' + res.meta.cpus + ' cores');
  try {
    if (want('drive')) { console.log('(6) mixer drive'); res.drive = {}; await driveSection(mix, page, res.drive); }
    for (var ti = 0; ti < TIERS.length; ti++) {
      var tier = TIERS[ti], R = res['tier' + tier] = {};
      console.log('== tier ' + tier + (tier ? ' delayfree' : ' delayed'));
      if (want('ac')) { console.log('(1-3) small-signal response'); R.ac = []; await acSection(page, ac, tier, R.ac); }
      if (want('osc')) { console.log('(4) self-oscillation'); R.osc = []; await oscSection(page, ac, so, tier, R.osc); }
      if (want('dist')) { console.log('(5) distortion'); R.dist = []; await distSection(page, ac, dist, mix, tier, R.dist); }
      if (want('track')) { console.log('(7) keyboard tracking'); R.track = []; await trackSection(page, tier, R.track); }
      if (want('cpu')) { console.log('(8) offline cost'); R.cpu = {}; await cpuSection(page, tier, R.cpu); }
      if (want('live')) { console.log('(8) live cost'); R.live = {}; await liveSection(page, tier, R.live); }
    }
  } catch (e) { console.error('modeld-bench: ' + String(e).split('\n')[0]); await browser.close(); server.close(); return 2; }
  res.meta.seconds = r2((Date.now() - t0) / 1000); res.meta.pageErrors = errors.length; res.rows = rows;
  await browser.close(); server.close();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  var by = {};
  rows.forEach(function (r) { var k = r.section + ' t' + r.tier; by[k] = by[k] || { pass: 0, fail: 0, info: 0 }; by[k][r.status === 'PASS' ? 'pass' : (r.status === 'FAIL' ? 'fail' : 'info')]++; });
  console.log('summary: ' + Object.keys(by).map(function (k) { return k + ' ' + by[k].pass + '/' + (by[k].pass + by[k].fail) + (by[k].info ? ' (+' + by[k].info + ' info)' : ''); }).join('; '));
  console.log('PASS ' + pass + '  FAIL ' + fail + '  INFO ' + info + '  page errors ' + errors.length + '  ' + res.meta.seconds + ' s  -> ' + path.relative(ROOT, OUT));
  return 0;
}
main().then(function (c) { process.exit(c); }, function (e) { console.error(e); process.exit(2); });
