#!/usr/bin/env node
/* tools/spice/modeld/run.js - regenerate every Minimoog Model D reference table in tools/spice/modeld/ref/ from the
 * ngspice decks. A6, Operator Crew, 2026-12-09. Layout and plumbing follow tools/spice/303/run.js (A2).
 *
 * Usage:   node tools/spice/modeld/run.js [--only filter-ac,filter-selfosc,filter-step,filter-dist,filter-input,expo,osc,mixer] [--quick]
 *          node tools/spice/modeld/run.js --deck filter [--param ICTL=100u,REMPH=5k]   print a standalone deck and exit
 * Env:     NGSPICE (default: ngspice on the PATH)
 * Exit:    0 every table written and every hand check within its tolerance; 1 a hand check failed;
 *          2 ngspice missing or a simulation failed (its log is printed).
 *
 * Each deck (filter.cir, expo.cir, input.cir, osc.cir) holds the circuit and one `.param` line; this script rewrites
 * that line, appends a .control block, runs `ngspice -b` and reads the vectors it writes with wrdata. Every table
 * carries its deck, its parameters, its units, its span and the hand checks made on it. --quick runs reduced grids
 * (a smoke test; tables are marked quick: true); the tables in the repository are written without it.
 */
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');

var DIR = __dirname, REF = path.join(DIR, 'ref');
var NG = process.env.NGSPICE || 'ngspice';
var args = process.argv.slice(2), arg = function (k) { var i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
var QUICK = args.indexOf('--quick') >= 0;
var ONLY = arg('--only') ? arg('--only').split(',') : null;
var VT = 0.025852; // kT/q at 27 C (ngspice's default TEMP)
var CL = 0.068e-6; // the four ladder capacitors C3, C7, C11, C16
var C502 = 0.018e-6; // oscillator timing capacitor
var MODELS = path.join(DIR, 'models.lib');
var failures = [], runs = 0, t0 = Date.now();

// ------------------------------------------------------------------ ngspice plumbing (as in tools/spice/303/run.js)
function deckText(name, params) {
  var src = fs.readFileSync(path.join(DIR, name + '.cir'), 'utf8');
  var line = src.split('\n').filter(function (l) { return /^\.param /.test(l); })[0];
  if (!line) throw new Error(name + '.cir has no .param line');
  var p = {}; line.replace(/^\.param /, '').trim().split(/\s+/).forEach(function (kv) { var a = kv.split('='); p[a[0]] = a[1]; });
  Object.keys(params || {}).forEach(function (k) { if (!(k in p)) throw new Error(name + '.cir has no parameter ' + k); p[k] = String(params[k]); });
  var nl = '.param ' + Object.keys(p).map(function (k) { return k + '=' + p[k]; }).join(' ');
  return src.replace(line, nl).replace(/^\.include models\.lib$/m, '.include ' + MODELS);
}
if (arg('--deck')) {
  var pp = {}; (arg('--param') || '').split(',').filter(Boolean).forEach(function (kv) { var a = kv.split('='); pp[a[0]] = a[1]; });
  process.stdout.write(deckText(arg('--deck'), pp) + '\n.end\n'); process.exit(0);
}
var TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'spicemd-'));
function sim(name, params, control, vecs) {
  runs++;
  var id = 'r' + runs, cir = path.join(TMP, id + '.cir'), out = path.join(TMP, id + '.dat');
  var text = deckText(name, params) + '\n.control\nset wr_singlescale\nset wr_vecnames\noption numdgt=8\n' + control +
    '\nwrdata ' + out + ' ' + vecs.join(' ') + '\nquit\n.endc\n.end\n';
  fs.writeFileSync(cir, text);
  var r = cp.spawnSync(NG, ['-b', cir], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.error) { console.error('run.js: cannot start ngspice (' + r.error.message + ')'); process.exit(2); }
  if (r.status !== 0 || !fs.existsSync(out)) {
    console.error('run.js: ngspice failed on ' + name + ' ' + JSON.stringify(params) + ' (exit ' + r.status + ')');
    console.error((r.stdout || '').slice(-3000)); console.error((r.stderr || '').slice(-3000)); process.exit(2);
  }
  var lines = fs.readFileSync(out, 'utf8').trim().split('\n');
  var head = lines.shift().trim().split(/\s+/);
  var cols = head.map(function () { return []; });
  lines.forEach(function (l) { var f = l.trim().split(/\s+/); for (var i = 0; i < cols.length; i++) cols[i].push(+f[i]); });
  var res = { x: cols[0] };
  for (var i = 1; i < head.length; i++) res[i - 1] = cols[i];
  fs.unlinkSync(cir); fs.unlinkSync(out);
  return res;
}
var _ver = null;
function ngVersion() { if (_ver) return _ver; var r = cp.spawnSync(NG, ['-v'], { encoding: 'utf8' }); var m = /ngspice-(\S+)/.exec(r.stdout || ''); return (_ver = m ? m[1] : 'unknown'); }
function write(file, obj) {
  obj.generated = { by: 'tools/spice/modeld/run.js', ngspice: ngVersion(), date: new Date().toISOString().slice(0, 10), quick: QUICK };
  fs.writeFileSync(path.join(REF, file), JSON.stringify(obj, null, 1).replace(/\n\s+(-?[\d.e+-]+,?)(?=\n)/g, ' $1') + '\n');
  console.log('wrote ref/' + file);
}
function check(name, hand, simv, tolRel, note) {
  var err = Math.abs(simv - hand) / Math.abs(hand), ok = isFinite(err) && err <= tolRel;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + ': hand ' + fmt(hand) + ', simulated ' + fmt(simv) + ' (' + (err * 100).toFixed(1) + '%, tolerance ' + (tolRel * 100) + '%)');
  if (!ok) failures.push(name);
  return { name: name, hand: r4(hand), simulated: r4(simv), error_pct: r4(err * 100), tolerance_pct: tolRel * 100, ok: ok, note: note || '' };
}
function fmt(v) { return Math.abs(v) >= 1e4 || Math.abs(v) < 1e-2 ? (+v).toExponential(4) : (+(+v).toPrecision(5)).toString(); }
function r4(v) { return +(+v).toPrecision(5); }
function r2(v) { return Math.round(v * 100) / 100; }
function interpX(x, y, target, fromIdx, dir) {
  for (var i = fromIdx; i + dir >= 0 && i + dir < y.length; i += dir) {
    var a = y[i] - target, b = y[i + dir] - target;
    if (a === 0) return x[i];
    if (a * b <= 0) return x[i] + (x[i + dir] - x[i]) * (a / (a - b));
  }
  return null;
}
function logInterp(x, y, target, fromIdx, dir) { var lx = x.map(Math.log); var v = interpX(lx, y, target, fromIdx, dir); return v === null ? null : Math.exp(v); }
function harmonics(y, dt, f, nh) { // DFT at k*f over uniform samples spanning whole periods
  var N = y.length, out = [];
  for (var k = 1; k <= nh; k++) {
    var re = 0, im = 0, w = 2 * Math.PI * k * f * dt;
    for (var i = 0; i < N; i++) { re += y[i] * Math.cos(w * i); im -= y[i] * Math.sin(w * i); }
    out.push(2 * Math.sqrt(re * re + im * im) / N);
  }
  return out;
}
var want = function (k) { return !ONLY || ONLY.indexOf(k) >= 0; };
function fc(i) { return i / (8 * Math.PI * VT * CL); } // single-stage corner of the transistor ladder, see README hand check 1
function A_(i) { return A(i); }
function A(i) { return (i * 1e6).toPrecision(4) + 'u'; }
function R(r) { return r >= 1e9 ? '1e9' : String(r); }

// ------------------------------------------------------------------ grids
var ICTL = QUICK ? [25e-6, 100e-6, 400e-6] : [10e-6, 25e-6, 50e-6, 100e-6, 200e-6, 400e-6, 800e-6];
var REMPH = QUICK ? [1e9, 10e3, 0.01] : [1e9, 200e3, 100e3, 50e3, 30e3, 20e3, 15e3, 10e3, 7e3, 5e3, 3e3, 2e3, 1e3, 700, 500, 300, 0.01];
var SPAN = 'VIN (pin 4, AUDIO INPUT, the source side of C27) to out (Q7\'s collector, the node the drawing marks "to VCA"); the panel EMPHASIS control is the assumed series resistance REMPH from pin 7 to pin 6';

// ------------------------------------------------------------------ filter: small-signal response
function filterAC() {
  var freqs = null, cases = [], checks = [];
  ICTL.forEach(function (I) {
    REMPH.forEach(function (Re) {
      var r = sim('filter', { ICTL: A(I), REMPH: R(Re), VINAC: 1 },
        'ac oct 24 10 40000\nlet mag = db(v(out))\nlet ph = 180/pi*cph(v(out))\nlet ld = db(v(t1l)-v(t1r))', ['mag', 'ph', 'ld']);
      if (!freqs) freqs = r.x.map(r4);
      var mag = r[0], ph = r[1], ld = r[2];
      var ipk = -1; for (var k = 0; k < mag.length; k++) if (r.x[k] >= fc(I) / 20 && (ipk < 0 || mag[k] > mag[ipk])) ipk = k;
      cases.push({ ictl: I, remph_ohms: Re >= 1e9 ? null : Re, fc_hz: r2(fc(I)), peak_hz: r4(r.x[ipk]), peak_db: r2(mag[ipk]),
        db: mag.map(r2), phase_deg: ph.map(function (v) { return Math.round(v * 10) / 10; }), ladder_db: ld.map(r2) });
    });
  });
  // passband reference: the response at fc/10 (or 120 Hz if higher, above C27's input high-pass) with and without feedback;
  // the loop gain at that frequency follows as k = 10^((pb_open - pb)/20) - 1 (a four-pole ladder with negative feedback k
  // has passband gain 1/(1+k)).
  cases.forEach(function (c) {
    var open = cases.filter(function (d) { return d.ictl === c.ictl && d.remph_ohms === null; })[0];
    var fpb = Math.max(c.fc_hz / 10, 120), i = 0; while (freqs[i] < fpb) i++;
    c.passband_hz = freqs[i]; c.passband_db = c.db[i];
    c.passband_loss_db = r2(open.db[i] - c.db[i]);
    c.k_est = r4(Math.pow(10, c.passband_loss_db / 20) - 1);
    if (c.remph_ohms === null) {
      var mx = Math.max.apply(null, c.db.slice(i)), j = c.db.indexOf(mx);
      c.f3_high_hz = r4(logInterp(freqs, c.db, mx - 3, j, +1));
      var lmx = Math.max.apply(null, c.ladder_db), lj = c.ladder_db.indexOf(lmx);
      c.ladder_f3_hz = r4(logInterp(freqs, c.ladder_db, lmx - 3, lj, +1));
      c.ladder_max_db = r2(lmx);
    }
  });
  // hand check 1: the ladder top (v(t1l)-v(t1r)) over VIN, no feedback, falls 3 dB at sqrt(2^(1/4)-1) x fc
  // with fc = I/(8 pi VT C): four equal poles, each stage's time constant 4 VT C / I (README).
  var I0 = 100e-6, c0 = cases.filter(function (c) { return c.ictl === I0 && c.remph_ohms === null; })[0];
  checks.push(check('filter: ladder -3 dB at 100 uA, no feedback (Hz)', Math.sqrt(Math.pow(2, 0.25) - 1) * fc(I0), c0.ladder_f3_hz, 0.05,
    'hand: 0.4350 x I/(8 pi VT C), C = 0.068 uF, VT = 25.85 mV'));
  checks.push(check('filter: ladder passband gain at 100 uA, no feedback (ratio)', 1, Math.pow(10, c0.ladder_max_db / 20), 0.08,
    'hand: unity (each stage inverts with gain 1; the input pair sees all of VIN above C27/R54\'s 34 Hz corner)'));
  // hand check 2: output amplifier, out over the ladder top at 100 uA in the passband: (R3 + R7)/(2 re), re = VT/Ic,
  // Ic = (10 V - 2 Vbe)/R26/2 with Vbe = 0.65 V; the C5/R31 and C1/R38 high-passes (15.4 Hz) are far below.
  // Q8 and Q6 run on only (10 V - Vbe)/220K = 42.5 uA, so their emitter resistance VT/I8 = 608 ohms works against the
  // input resistance of Q7/Q5, (BF + 1)(VT/Ic + RE): gain = Rin/(Rin + VT/I8) x (R3 + R7)/(2 (VT/Ic + RE)).
  var Ic = (10 - 1.3) / 1000 / 2, re = VT / Ic + 0.5, rin = 251 * re, r8 = VT / ((10 - 0.65) / 220e3), ia = 0; while (freqs[ia] < 300) ia++;
  checks.push(check('filter: output amplifier gain out/(t1l-t1r) at 300 Hz, 100 uA (ratio)', rin / (rin + r8) * 1180 / (2 * re),
    Math.pow(10, (c0.db[ia] - c0.ladder_db[ia]) / 20), 0.08, 'hand: followers Q8/Q6 at 42.5 uA (VT/I = 608 ohm) into Q7/Q5 (251 x (VT/4.35 mA + RE 0.5)), times (R3 1K + R7 180)/(2 (VT/Ic + RE)); BF 251 and RE are models.lib values'));
  write('filter-ac.json', {
    what: 'Minimoog Model D VCF small-signal response (ngspice AC): magnitude and phase for a grid of ladder currents and emphasis resistances',
    deck: 'tools/spice/modeld/filter.cir', models: 'tools/spice/modeld/models.lib', span: SPAN,
    units: { freqs_hz: 'Hz', db: 'dB of v(out)/v(VIN)', phase_deg: 'degrees, unwrapped (cph)', ladder_db: 'dB of (v(t1l) - v(t1r))/v(VIN), the differential voltage across C3 at the ladder top', ictl: 'A, the ladder tail current (Q28 collector) as an ideal sink', remph_ohms: 'ohms between pins 7 and 6; null = open (no feedback)' },
    columns: { fc_hz: 'I/(8 pi VT C), the single-stage corner (scale for the grid)', peak_hz: 'frequency of the largest magnitude above fc/20', passband_hz: 'frequency used for the passband: max(fc/10, 120 Hz)', passband_loss_db: 'passband level with REMPH open minus with REMPH', k_est: '10^(loss/20) - 1, the loop gain the loss implies', f3_high_hz: 'REMPH open only: upper -3 dB point of out', ladder_f3_hz: 'REMPH open only: -3 dB point of ladder_db' },
    freqs_hz: freqs, cases: cases, hand_checks: checks,
    limits: 'Small-signal (linear) response about the operating point. Where k_est >= 4 the circuit self-oscillates (filter-selfosc.json) and this table is the linearised transfer, not what one hears. The mapping from the panel EMPHASIS knob to REMPH is not known (the pot is not on the drawing). Generic transistor models: the corner rests on VT and C (any silicon pair), the gain of the output pair on Ic and the emitter resistances, not on a TIS97 datasheet.'
  });
}

// ------------------------------------------------------------------ filter: self-oscillation
function filterSelfOsc() {
  var IG = QUICK ? [100e-6] : [25e-6, 100e-6, 400e-6];
  var RG = QUICK ? [10e3, 0.01] : [10e3, 3e3, 1e3, 800, 700, 600, 500, 400, 300, 0.01];
  var cases = [], checks = [];
  IG.forEach(function (I) {
    RG.forEach(function (Re) {
      var T = 0.06, dt = Math.min(5e-6, 1 / (fc(I) * 50));
      var r = sim('filter', { ICTL: A(I), REMPH: R(Re), VINAC: 0, VSTEP: '1m', TSTEP: '1m' },
        'tran ' + dt + ' ' + T + ' 0 ' + dt + '\nlinearize v(out)', ['v(out)']);
      var t = r.x, y = r[0], a = t.length - Math.round(0.01 / (t[1] - t[0])), mx = -1e9, mn = 1e9, mean = 0, n = 0;
      for (var k = a; k < t.length; k++) { mx = Math.max(mx, y[k]); mn = Math.min(mn, y[k]); mean += y[k]; n++; }
      mean /= n; var cr = []; for (k = a + 1; k < t.length; k++) if (y[k - 1] < mean && y[k] >= mean) cr.push(interpX(t, y, mean, k - 1, +1));
      var f = cr.length > 2 ? (cr.length - 1) / (cr[cr.length - 1] - cr[0]) : null;
      var pp = mx - mn, osc = pp > 0.05 && f !== null;
      cases.push({ ictl: I, remph_ohms: Re, fc_hz: r2(fc(I)), last10ms_pp_v: r4(pp), oscillates: osc, freq_hz: osc ? r4(f) : null, freq_over_fc: osc ? r4(f / fc(I)) : null, out_mean_v: r4(mean) });
    });
  });
  var c = cases.filter(function (c) { return c.ictl === 100e-6 && c.oscillates; }).sort(function (a, b) { return a.remph_ohms - b.remph_ohms; })[0];
  if (c) checks.push(check('filter: self-oscillation frequency at 100 uA, REMPH ' + c.remph_ohms + ' (Hz)', fc(100e-6), c.freq_hz, 0.10,
    'hand: an ideal four-pole ladder oscillates at fc = I/(8 pi VT C) when k = 4; the coupling high-passes and the loop\'s extra gain move it'));
  else { console.log('FAIL filter: no case at 100 uA self-oscillates'); failures.push('filter self-oscillation'); }
  write('filter-selfosc.json', {
    what: 'Minimoog Model D VCF self-oscillation (ngspice transient, no input but a 1 mV step at 1 ms): does it oscillate, at what frequency and level, against REMPH',
    deck: 'tools/spice/modeld/filter.cir', models: 'tools/spice/modeld/models.lib', span: SPAN,
    columns: { last10ms_pp_v: 'peak-to-peak of v(out) over the last 10 ms of 60 ms (V)', oscillates: 'last10ms_pp_v > 50 mV with a steady period', freq_hz: 'mean frequency from rising crossings of the mean', out_mean_v: 'mean of v(out) over the same window (V)' },
    cases: cases, hand_checks: checks,
    limits: 'The level of a self-oscillation is set by the input pair\'s and the output pair\'s limiting with generic models, and by REGEN CAL (here at mid travel, assumed). 60 ms may not reach the final level near the threshold.'
  });
}

// ------------------------------------------------------------------ filter: step response
function filterStep() {
  var IG = QUICK ? [100e-6] : [25e-6, 100e-6, 400e-6], RG = QUICK ? [1e9, 5e3] : [1e9, 10e3, 5e3, 3e3], SG = [0.02, 0.2];
  var cases = [];
  IG.forEach(function (I) { RG.forEach(function (Re) { SG.forEach(function (S) {
    var dt = 10e-6, T = 0.021;
    var r = sim('filter', { ICTL: A(I), REMPH: R(Re), VINAC: 0, VSTEP: S, TSTEP: '1m' }, 'tran ' + dt + ' ' + T + ' 0 ' + dt + '\nlinearize v(out)', ['v(out)']);
    var t = r.x, y = r[0], base = y[0], dv = [], pk = 0;
    for (var k = 0; k < t.length; k++) if (t[k] >= 1e-3 - 1e-9) { dv.push(r4(y[k] - base)); if (Math.abs(y[k] - base) > Math.abs(pk)) pk = y[k] - base; }
    cases.push({ ictl: I, remph_ohms: Re >= 1e9 ? null : Re, step_v: S, out_before_v: r4(base), peak_dv_v: r4(pk), dt_s: dt, dv: dv });
  }); }); });
  write('filter-step.json', {
    what: 'Minimoog Model D VCF step response (ngspice transient): VIN steps from 0 to step_v at t = 1 ms; dv is v(out) minus its value before the step, from t = 1 ms every dt_s for 20 ms',
    deck: 'tools/spice/modeld/filter.cir', models: 'tools/spice/modeld/models.lib', span: SPAN,
    cases: cases,
    limits: 'C27 (10 uF) into R54 (470 ohm) differentiates the step with a 4.7 ms time constant, and the output pair is AC-coupled (C5, C1 into 47K, 10 ms): the response returns to zero. Large steps (0.2 V) drive the input pair far past its linear range (about +-50 mV).'
  });
}

// ------------------------------------------------------------------ filter: distortion
function filterDist() {
  var IG = QUICK ? [100e-6] : [100e-6, 1e-3], RG = QUICK ? [1e9] : [1e9, 10e3, 5e3];
  var LV = QUICK ? [0.01, 0.16] : [0.005, 0.01, 0.02, 0.04, 0.08, 0.16, 0.32, 0.64, 1.28, 2.56];
  var F = 220, cases = [], checks = [];
  IG.forEach(function (I) { RG.forEach(function (Re) {
    var levels = [];
    LV.forEach(function (V) {
      var P = 1 / F, dt = P / 400, T0 = 0.03, T = T0 + 4 * P;
      var r = sim('filter', { ICTL: A(I), REMPH: R(Re), VINAC: 0, VSIN: V, FSIN: F },
        'tran ' + dt + ' ' + T + ' 0 ' + dt + '\nlinearize v(out)', ['v(out)']);
      var y = [], t = r.x; for (var k = 0; k < t.length; k++) if (t[k] >= T0 - 1e-12 && y.length < 1600) y.push(r[0][k]);
      var h = harmonics(y, dt, F, 10), thd = Math.sqrt(h.slice(1).reduce(function (s, v) { return s + v * v; }, 0)) / h[0];
      levels.push({ vin_peak: V, out_fund_peak_v: r4(h[0]), gain_db: r2(20 * Math.log10(h[0] / V)),
        harmonics_db_re_fund: h.slice(1).map(function (v) { return r2(20 * Math.log10(Math.max(v, 1e-12) / h[0])); }), thd_pct: r4(thd * 100) });
    });
    cases.push({ ictl: I, fc_hz: r2(fc(I)), remph_ohms: Re >= 1e9 ? null : Re, levels: levels });
  }); });
  // hand check: the input pair alone: at 5 mV peak the third harmonic of a tanh pair is (x/2)^2/12 ... use the small-signal
  // gain instead: the lowest level's gain must equal filter-ac at 220 Hz (same circuit, linear), within 0.3 dB.
  var c = cases[0], ac = sim('filter', { ICTL: A(c.ictl), REMPH: R(1e9), VINAC: 1 }, 'ac lin 1 220 220\nlet m = db(v(out))', ['m']);
  checks.push(check('filter: gain at 5 mV, 220 Hz, ' + (c.ictl * 1e6) + ' uA, transient vs AC (ratio)', Math.pow(10, ac[0][0] / 20), Math.pow(10, c.levels[0].gain_db / 20), 0.035,
    'the same circuit linearised: a transient at 5 mV peak must give the AC gain'));
  write('filter-dist.json', {
    what: 'Minimoog Model D VCF distortion against input level (ngspice transient): a 220 Hz sine at VIN, fundamental gain, harmonics 2..10 and THD at v(out)',
    deck: 'tools/spice/modeld/filter.cir', models: 'tools/spice/modeld/models.lib', span: SPAN,
    input: 'VIN peak volts at pin 4. C27 10 uF couples it to Q29\'s base, which R54 470 ties to the bias tap (AC ground through C24 220 uF): the input pair sees nearly all of VIN above 34 Hz, and a source driving pin 4 sees about 470 ohms.',
    columns: { gain_db: 'fundamental out / VIN peak', harmonics_db_re_fund: 'harmonics 2..10 in dB re the fundamental', thd_pct: 'sqrt(sum h2..h10^2)/h1 x 100' },
    analysis: 'four periods after 30 ms (C27\'s 4.7 ms settling), 400 samples per period',
    oscillator_levels: 'Not mapped: the mixer (oscillator level pots and the resistors into pin 4) is not on any drawing A6 could read, so which VIN one, two or three oscillators at level 10 or 5 produce is not known. See README.',
    cases: cases, hand_checks: checks,
    limits: 'Generic transistor models; at 1 mA (fc 22.6 kHz) harmonics up to the 10th (2.2 kHz) pass the ladder, at 100 uA (fc 2.26 kHz, -3 dB near 1 kHz) the ladder filters them, so THD there is after filtering.'
  });
}

// ------------------------------------------------------------------ filter input pair: static transfer
function filterInput() {
  var IG = [100e-6, 1e-3], cases = [], checks = [];
  IG.forEach(function (I) {
    var r = sim('input', { ICTL: A(I) }, 'dc VDS -0.2 0.2 0.002\nlet d = i(vc29) - i(vc30)\nlet s = i(vc29) + i(vc30)', ['d', 's']);
    cases.push({ ictl: I, vd_v: r.x.map(r4), idiff_over_itail: r[0].map(function (v, k) { return r4(v / r[1][k]); }) });
  });
  var c = cases[0], half = interpX(c.vd_v, c.idiff_over_itail, 0.5, 100, +1), ninety = interpX(c.vd_v, c.idiff_over_itail, 0.9, 100, +1);
  checks.push(check('input pair: VD at half the tail current switched, 100 uA (V)', 2 * VT * Math.atanh(0.5), half, 0.05, 'hand: (i29 - i30)/(i29 + i30) = tanh(VD/(2 VT))'));
  checks.push(check('input pair: VD at 90 % switched, 100 uA (V)', 2 * VT * Math.atanh(0.9), ninety, 0.05, 'hand: 2 VT atanh(0.9)'));
  write('filter-input.json', {
    what: 'Minimoog Model D VCF input pair Q29/Q30, static transfer (ngspice DC sweep): the fraction of the tail current steered against the DC voltage added at Q29\'s base',
    deck: 'tools/spice/modeld/input.cir', models: 'tools/spice/modeld/models.lib',
    span: 'VD (a DC source in series with R54, so Q29\'s base sits at the bias tap + VD through 470 ohms) to (i(Q29) - i(Q30))/(i(Q29) + i(Q30)), the collector currents into the ladder\'s bottom stage',
    columns: { vd_v: 'V', idiff_over_itail: 'dimensionless, -1..1' },
    cases: cases, hand_checks: checks,
    limits: 'This is where the Model D\'s filter clips: the pair is undegenerated, so it is a tanh of VD/(2 VT) whatever the current: 10 % distortion-level bending starts near 15 mV, half-switched at 28 mV, 90 % at 76 mV.'
  });
}

// ------------------------------------------------------------------ cutoff converter
function expo() {
  var RG = QUICK ? [0.5] : [0, 0.25, 0.5, 0.75, 1.0], cases = [], checks = [];
  RG.forEach(function (Rg) {
    var r = sim('expo', { RANGE: Rg }, 'dc I5S -60u 60u 1u\nlet ic = i(vq)\nlet v5 = v(n5)', ['ic', 'v5']);
    cases.push({ range: Rg, i5_a: r.x.map(r4), v5_v: r[1].map(r4), ictl_a: r[0].map(r4), fc_hz: r[0].map(function (v) { return r4(fc(v)); }) });
  });
  var c = cases.filter(function (c) { return c.range === 0.5; })[0];
  // octave spacing in V5 from the middle of the sweep: ln(2) VT
  var i0 = c.v5_v.indexOf(c.v5_v.reduce(function (a, b) { return Math.abs(b) < Math.abs(a) ? b : a; }));
  var Ic0 = c.ictl_a[i0], v2 = interpX(c.v5_v, c.ictl_a, 2 * Ic0, i0, +1), v1 = interpX(c.v5_v, c.ictl_a, Ic0 / 2, i0, -1);
  checks.push(check('expo: control-node volts per octave, RANGE mid (V)', VT * Math.LN2, (v2 - v1) / 2, 0.03, 'hand: VT ln 2 = 17.92 mV (Q28 and Q26 matched)'));
  // current at V5 ~ 0: the current R46 feeds Q26's emitter (Q28's IS = Q26's IS in models.lib)
  // hand: Ie = (5 V - V5 - VbeP)/(R46 + 2.5K wiper), VbeP = VT ln(Ie/IS); Q28's base sits at V5 + VbeP, so with equal IS
  // I28 = Ic26 exp(V5/VT) x (1 + Vce28/VAF_npn)/(1 + |Vce26|/VAF_pnp) (models.lib: VAF 100 V and 80 V; Q26's collector
  // sits near -10 V through R45, Q28's at 1.3 V): the Early factors, not the match, set the 10 % between them.
  var Ie = 62e-6; for (var it = 0; it < 20; it++) Ie = (5 - c.v5_v[i0] - VT * Math.log(Ie / 1e-14)) / (68e3 + 2.5e3);
  var vbeP = VT * Math.log(Ie / 1e-14), ve = c.v5_v[i0] + vbeP, vce26 = Math.abs(-10 + 330 * Ie - ve);
  var Ihand = Ie * 200 / 201 * Math.exp(c.v5_v[i0] / VT) * (1 + 1.3 / 100) / (1 + vce26 / 80);
  checks.push(check('expo: Q28 current at V5 = ' + fmt(c.v5_v[i0]) + ' V, RANGE mid (A)', Ihand, Ic0, 0.05, 'hand: R46 current x alpha x exp(V5/VT) x Early factors (1 + 1.3/100)/(1 + |Vce26|/80), equal IS'));
  // control node load: dV5/dI5 = R70 + R49 (1.8K + 250)
  var k1 = c.i5_a.indexOf(-10e-6), k2 = c.i5_a.indexOf(10e-6);
  checks.push(check('expo: control node resistance, RANGE mid (ohm)', 1 / (1 / 2050 + 1 / 47e3), (c.v5_v[k2] - c.v5_v[k1]) / 20e-6, 0.05, 'hand: R70 1.8K + R49 at half its 500 ohms, in parallel with R74 47K to pin 16 at 0 V'));
  write('expo.json', {
    what: 'Minimoog Model D filter cutoff converter Q26/Q28 (ngspice DC sweep): ladder tail current against the current summed into the control node (pin 5)',
    deck: 'tools/spice/modeld/expo.cir', models: 'tools/spice/modeld/models.lib',
    span: 'I5 (an ideal current into pin 5, standing for the off-board control inputs; pin 16 at 0 V) to Q28\'s collector current with node M held at 1.3 V',
    columns: { range: 'RANGE trimmer R39 wiper position 0..1 (0 = ground end)', i5_a: 'A into the control node', v5_v: 'control node voltage', ictl_a: 'Q28 collector current = the ladder tail current', fc_hz: 'ictl/(8 pi VT C), the ladder corner it gives' },
    per_octave: { control_node_mv: r4(VT * Math.LN2 * 1e3), i5_ua_with_scale_mid: r4(VT * Math.LN2 / 2050 * 1e6) },
    cases: cases, hand_checks: checks,
    limits: 'The resistors that bring the keyboard, the CUTOFF knob, the modulation and the contour into pin 5 are not on this drawing (except R74 47K from pin 16): the volts-per-octave at the panel are not known from it. SCALE (R49) at mid travel and RANGE as listed are assumptions about trimmer settings. Q26 and Q28 are a PNP and an NPN with equal IS here; a real pair matched to +-3 mV gives up to exp(3/25.85) = 12 % current offset.'
  });
}

// ------------------------------------------------------------------ oscillator
function osc() {
  var checks = [];
  // 1. circuit-level core as read: the operating point with no charging current (the latched reset state)
  var op = sim('osc', { CORE: 1, IO: '20u' }, 'tran 2u 5m 0 2u uic', ['v(saw)', 'v(cap)', 'v(q510c)']);
  var n = op.x.length - 1, vlo = op[0][n], latched = { t_s: op.x[n], saw_v: r4(op[0][n]), cap_v: r4(op[1][n]), q510_collector_v: r4(op[2][n]) };
  // 2. Schmitt threshold: DC sweep of the buffer output in CORE=0 (the sawtooth source's DC value), rising
  var sw = sim('osc', { CORE: 0 }, 'dc VSAW 0 6 0.005', ['v(q510c)', 'v(c511)']);
  var j = 1; while (j < sw.x.length && !(sw[0][j] - sw[0][j - 1] > 1)) j++;
  var vhi = sw.x[j];
  var G = 2 / 22e3 + 1 / 82e3, vbe = 0.62, vsat = 0.05, vonHand = 22e3 * (vbe * G + 10 / 82e3 - vsat / 22e3);
  checks.push(check('osc: Schmitt trigger switching level at the buffer (V)', vonHand, vhi, 0.06, 'hand: R520/R521/R522 node reaches Vbe 0.62 V with Q510 saturated (0.05 V): 22K x (0.62 G + 10/82K - 0.05/22K)'));
  // the release level with Q510 off: its collector held up by R524 1K against R519 910 into Q506 (Vbe 0.75 V)
  var vq = (10 + 0.75 * 1000 / 910) / (1 + 1000 / 910), voffHand = 22e3 * (0.55 * G + 10 / 82e3 - vq / 22e3);
  // 3. waveforms with an ideal sawtooth between vlo and vhi, at two pitches
  var pitches = QUICK ? [110] : [110, 880], waves = [];
  pitches.forEach(function (f) {
    var P = 1 / f, trst = 2e-6, tr = P - trst, io = C502 * (vhi - vlo) / tr; // the charging current that gives f with this span
    [1, 2, 3].forEach(function (s8) {
      var dt = P / 512;
      var r = sim('osc', { CORE: 0, VLO: r4(vlo), VHI: r4(vhi), TRAMP: tr, TRST: trst, SW8: s8 },
        'tran ' + dt + ' ' + (4 * P) + ' 0 ' + dt + '\nlinearize v(saw) v(o7b) v(o13b) v(o15b) v(o14b)', ['v(saw)', 'v(o7b)', 'v(o13b)', 'v(o15b)', 'v(o14b)']);
      var a = r.x.length - 513, take = function (v) { return v.slice(a, a + 512).map(r4); };
      var pul = take(r[4]), pmx = Math.max.apply(null, pul), pmn = Math.min.apply(null, pul), hi = pul.filter(function (v) { return v > (pmx + pmn) / 2; }).length;
      var w = { pitch_hz: f, io_a: r4(io), sw8: s8, samples: 512, t0_s: r4(r.x[a]), dt_s: r4(dt), pulse_14b: pul, pulse_high_fraction: r4(hi / 512) };
      if (s8 === 1) { w.buffer_saw = take(r[0]); w.saw_7b = take(r[1]); w.revsaw_13b = take(r[2]); w.triangle_15b = take(r[3]); }
      waves.push(w);
    });
  });
  checks.push(check('osc: sawtooth period from IO = C502 dV/T at 110 Hz (s)', 1 / 110, C502 * (vhi - vlo) / waves[0].io_a + 2e-6, 0.001, 'consistency: the ideal saw\'s ramp is the one IO into C502 would draw over the read span'));
  // triangle: Q511's collector turns where Q511 saturates (DC sweep of the buffer, minimum of v(c511))
  var c511 = sw[1], imin = 0; for (var k = 0; k < c511.length; k++) if (sw.x[k] < vhi && c511[k] < c511[imin]) imin = k;
  var vknee = sw.x[imin];
  checks.push(check('osc: triangle turning point (Q511 saturates) at the buffer (V)', (10 - 10e3 / 10.7e3 * (10 - 0.65) + 0.55) / (1 + 10e3 / 10.7e3), vknee, 0.10,
    'hand: the collector, 10 - (R528/R529)(Vb + 10 - 0.65), bottoms when it meets Ve + VCEsat = Vb - 0.65 + 0.1: Vb = (10 - 0.9346 x 9.35 + 0.55)/1.9346'));
  write('osc.json', {
    what: 'Minimoog Model D oscillator #3 waveshapes, early board (ngspice transient): the waveshapers driven by an ideal sawtooth whose span comes from the circuit-level core, one period sampled at two pitches',
    deck: 'tools/spice/modeld/osc.cir', models: 'tools/spice/modeld/models.lib',
    drawing: 'R.A. Moog Co., Mini Moog D, Board 1, Triple Oscillator, DWG No. 1441, 12/21/70 (early revision)',
    span: 'buffer_saw is Q507\'s source (the node R520, R525, R532, R542 and Q511\'s base hang on); saw_7b, revsaw_13b, triangle_15b and pulse_14b are the board\'s output pins, unloaded',
    triangle_knee_v: r4(vknee), core_as_read: { latched_after_5ms_with_io_20ua: latched, schmitt_on_v: r4(vhi), schmitt_release_v_hand: r4(voffHand), note: 'With the values as read, the reset latches: the Schmitt trigger releases only when the buffer falls below about ' + r2(voffHand) + ' V, but with C502 discharged the buffer sits at ' + r2(vlo) + ' V (the JFET\'s gate-source voltage at the bias LEVEL gives). Hand analysis and ngspice agree. Either a value is misread, the drawing is in error, or a real 2N4360 (selected) behaves differently; the shapes below therefore use an ideal reset between the two levels the circuit does give.' },
    sawtooth_span_v: { low: r4(vlo), high: r4(vhi), low_source: 'CORE=1 buffer output with C502 discharged (depends on the assumed JFET and the LEVEL trimmer at mid)', high_source: 'CORE=0 DC sweep: Schmitt switching level' },
    columns: { io_a: 'charging current IO that gives the pitch with this span: C502 (high - low)/T', sw8: 'pulse-width switch position 1..3 (taps 0, -1.5, -2.5 V)', pulse_high_fraction: 'fraction of the period pulse_14b is above its midpoint', reset_s: 2e-6 },
    waves: waves, hand_checks: checks,
    limits: 'Not the production oscillator board: this early drawing has no shark-tooth (tri-saw) shaper and only oscillator #3 has the reverse sawtooth. R538 (pulse output load) is not legible: 1.5K assumed, which sets the pulse level (not its width). C503 (.1, read with doubt) shapes the triangle\'s falling slope at high pitch. The span low end depends on the assumed JFET (IDSS 6 mA, VTO -2 V) and on the rail of R517, whose label is not legible (+10 V assumed).'
  });
}


// ------------------------------------------------------------------ mixer into the filter (second-hand values, see mixer.cir)
function mixDrive() {
  var checks = [], LG = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0], ROSC = 1830, rows = [];
  LG.forEach(function (L) {
    var r = sim('mixer', { LEV: L, ROSC: ROSC }, 'ac lin 1 1000 1000\nlet g = mag(v(inb))\nlet gb = mag(v(bus))', ['g', 'gb']);
    rows.push({ level: L, knob: L * 10, pin4_over_source: r4(r[1][0]), q29_base_over_source: r4(r[0][0]), db: r2(20 * Math.log10(Math.max(r[0][0], 1e-12))) });
  });
  // hand: bus load Rb = 33K || 33K || 470 (C27 a short at 1 kHz); pot at full: top loaded by 25K || (33K + Rb)
  var Rb = 1 / (2 / 33e3 + 1 / 470), Rl = 1 / (1 / 25e3 + 1 / (33e3 + Rb)), hand = Rl / (ROSC + Rl) * Rb / (33e3 + Rb);
  checks.push(check('mixer: Q29 base over the source at level 10 (ratio)', hand, rows[10].q29_base_over_source, 0.01, 'hand: 25K||(33K + Rb)/(ROSC + that) x Rb/(33K + Rb), Rb = 33K||33K||470'));
  // oscillator-equivalent levels: a sine with the peak of N in-phase early-board saws (osc.json, saw_7b at 110 Hz)
  var o = JSON.parse(fs.readFileSync(path.join(REF, 'osc.json'), 'utf8')).waves[0].saw_7b;
  var A = (Math.max.apply(null, o) - Math.min.apply(null, o)) / 2, F = 220, cases = [];
  var IG = QUICK ? [100e-6] : [100e-6, 1e-3];
  IG.forEach(function (I) { [1, 0.5].forEach(function (L) { [1, 2, 3].forEach(function (N) {
    var ratio = rows.filter(function (r) { return r.level === L; })[0].pin4_over_source, V = N * A * ratio;
    var P = 1 / F, dt = P / 400, T0 = 0.03, T = T0 + 4 * P;
    var r = sim('filter', { ICTL: A_(I), REMPH: '1e9', VINAC: 0, VSIN: r4(V), FSIN: F }, 'tran ' + dt + ' ' + T + ' 0 ' + dt + '\nlinearize v(out)', ['v(out)']);
    var y = [], t = r.x; for (var k = 0; k < t.length; k++) if (t[k] >= T0 - 1e-12 && y.length < 1600) y.push(r[0][k]);
    var h = harmonics(y, dt, F, 10), thd = Math.sqrt(h.slice(1).reduce(function (s, v) { return s + v * v; }, 0)) / h[0];
    cases.push({ ictl: I, fc_hz: r2(fc(I)), oscillators: N, knob: L * 10, pin4_peak_v: r4(V), out_fund_peak_v: r4(h[0]), gain_db: r2(20 * Math.log10(h[0] / V)),
      harmonics_db_re_fund: h.slice(1).map(function (v) { return r2(20 * Math.log10(Math.max(v, 1e-12) / h[0])); }), thd_pct: r4(thd * 100) });
  }); }); });
  write('mixer.json', {
    what: 'Minimoog Model D mixer into the filter input (ngspice AC) and the filter\'s distortion at levels equivalent to one, two and three oscillators at VOLUME 10 and 5 (ngspice transient)',
    deck: 'tools/spice/modeld/mixer.cir and filter.cir', models: 'tools/spice/modeld/models.lib',
    second_hand: 'The mixer values (25K linear VOLUME pots, 33K per channel) are NOT from a drawing A6 read: they are a third party\'s transcription (idlefoundry/ca-72 docs/circuit/board4.md, commit bd7f5ad, GPL-3.0-or-later; from the service manual\'s Figure 9-17 and Moog dwg 1446). The oscillator level is the EARLY board\'s sawtooth output (osc.json), not the production board\'s.',
    span: 'transfer: the source VO (behind ROSC = 1830 ohm, the early board\'s sawtooth output resistance R525 || (R526 || R527)) to pin 4 (pin4_over_source) and to Q29\'s base (q29_base_over_source) at 1 kHz; drive cases: VIN at pin 4 to v(out) as in filter-dist.json',
    transfer: rows, oscillator_peak_v: r4(A),
    drive_cases: cases, drive_note: 'Each case is a 220 Hz sine whose peak equals N in-phase sawtooth peaks (' + r2(A) + ' V each) through the mixer at that knob: an upper bound on the peak a real mix of detuned saws reaches, and a sine, not a saw. Emphasis off.',
    hand_checks: checks,
    limits: 'The pot law is taken as linear (the third party measured a different law on its reference: not used). Real oscillators at different pitches sum to a lower and wandering peak.'
  });
}

// ------------------------------------------------------------------ main
console.log('tools/spice/modeld/run.js: ngspice ' + ngVersion() + (QUICK ? ' (quick grids)' : ''));
if (want('filter-ac')) filterAC();
if (want('filter-selfosc')) filterSelfOsc();
if (want('filter-step')) filterStep();
if (want('filter-dist')) filterDist();
if (want('filter-input')) filterInput();
if (want('expo')) expo();
if (want('osc')) osc();
if (want('mixer')) mixDrive();
fs.rmSync(TMP, { recursive: true, force: true });
console.log(runs + ' ngspice runs in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
if (failures.length) { console.log('hand checks failed: ' + failures.join('; ')); process.exit(1); }
console.log('all hand checks within tolerance');
process.exit(0);
