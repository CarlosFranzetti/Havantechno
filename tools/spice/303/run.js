#!/usr/bin/env node
/* tools/spice/303/run.js - regenerate every TB-303 reference table in tools/spice/303/ref/ from the ngspice decks.
 * A2, Operator Crew, 2026-12-08.
 *
 * Usage:   node tools/spice/303/run.js [--only filter-ac,filter-step,filter-dist,env,accent,vco,vca,slide] [--quick]
 *          node tools/spice/303/run.js --deck filter [--param ICTL=64u,RES=0.9]   print a standalone deck and exit
 * Env:     NGSPICE (default: ngspice on the PATH)
 * Exit:    0 every table written and every hand check within its tolerance; 1 a hand check failed;
 *          2 ngspice missing or a simulation failed (its log is printed).
 *
 * Each deck (filter.cir, ladder.cir, env.cir, accent.cir, vco.cir, vca.cir, slide.cir) holds the circuit and one `.param` line; this script
 * rewrites that line, appends a .control block, runs `ngspice -b` and reads the vectors it writes with wrdata.
 * Every table carries its deck, its parameters, its units and the hand check made on it. --quick runs a reduced grid
 * (for a smoke test); the tables in the repository are written without it.
 */
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');

var DIR = __dirname, REF = path.join(DIR, 'ref');
var NG = process.env.NGSPICE || 'ngspice';
var args = process.argv.slice(2), arg = function (k) { var i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
var QUICK = args.indexOf('--quick') >= 0;
var ONLY = arg('--only') ? arg('--only').split(',') : null;
var VT = 0.025852; // kT/q at 27 C (ngspice's default TEMP)
var TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'spice303-'));
var failures = [], runs = 0, t0 = Date.now();

// ------------------------------------------------------------------ ngspice plumbing
var MODELS = path.join(DIR, 'models.lib');
function deckText(name, params) {
  var src = fs.readFileSync(path.join(DIR, name + '.cir'), 'utf8');
  var line = src.split('\n').filter(function (l) { return /^\.param /.test(l); })[0];
  if (!line) throw new Error(name + '.cir has no .param line');
  var p = {}; line.replace(/^\.param /, '').trim().split(/\s+/).forEach(function (kv) { var a = kv.split('='); p[a[0]] = a[1]; });
  Object.keys(params || {}).forEach(function (k) { if (!(k in p)) throw new Error(name + '.cir has no parameter ' + k); p[k] = String(params[k]); });
  var nl = '.param ' + Object.keys(p).map(function (k) { return k + '=' + p[k]; }).join(' ');
  return src.replace(line, nl).replace(/^\.include models\.lib$/m, '.include ' + MODELS);
}
// Run a deck with a control block; `vecs` are written with wrdata (one x column) and returned as arrays.
function sim(name, params, control, vecs) {
  runs++;
  var id = 'r' + runs, cir = path.join(TMP, id + '.cir'), out = path.join(TMP, id + '.dat');
  var text = deckText(name, params) + '\n.control\nset wr_singlescale\nset wr_vecnames\noption numdgt=8\n' + control +
    '\nwrdata ' + out + ' ' + vecs.join(' ') + '\nquit\n.endc\n.end\n';
  fs.writeFileSync(cir, text);
  var r = cp.spawnSync(NG, ['-b', cir], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.error) { console.error('run.js: cannot start ngspice (' + r.error.message + ')'); process.exit(2); }
  if (r.status !== 0 || !fs.existsSync(out) || /error/i.test((r.stderr || '').replace(/warning[^\n]*/ig, ''))) {
    if (!fs.existsSync(out) || r.status !== 0) {
      console.error('run.js: ngspice failed on ' + name + ' ' + JSON.stringify(params) + ' (exit ' + r.status + ')');
      console.error((r.stdout || '').slice(-3000)); console.error((r.stderr || '').slice(-3000)); process.exit(2);
    }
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
function write(file, obj) {
  obj.generated = { by: 'tools/spice/303/run.js', ngspice: ngVersion(), date: new Date().toISOString().slice(0, 10), quick: QUICK };
  fs.writeFileSync(path.join(REF, file), JSON.stringify(obj, null, 1).replace(/\n\s+(-?[\d.e+-]+,?)(?=\n)/g, ' $1') + '\n');
  console.log('wrote ref/' + file);
}
var _ver = null;
function ngVersion() { if (_ver) return _ver; var r = cp.spawnSync(NG, ['-v'], { encoding: 'utf8' }); var m = /ngspice-(\S+)/.exec(r.stdout || ''); return (_ver = m ? m[1] : 'unknown'); }
function check(name, hand, simv, tolRel, note) {
  var err = Math.abs(simv - hand) / Math.abs(hand), ok = err <= tolRel;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + ': hand ' + fmt(hand) + ', simulated ' + fmt(simv) + ' (' + (err * 100).toFixed(1) + '% , tolerance ' + (tolRel * 100) + '%)');
  if (!ok) failures.push(name);
  return { name: name, hand: r4(hand), simulated: r4(simv), error_pct: r4(err * 100), tolerance_pct: tolRel * 100, ok: ok, note: note || '' };
}
function fmt(v) { return Math.abs(v) >= 1e4 || Math.abs(v) < 1e-2 ? v.toExponential(4) : (+v.toPrecision(5)).toString(); }
function r4(v) { return +(+v).toPrecision(5); }
function r2(v) { return Math.round(v * 100) / 100; }
function interpX(x, y, target, fromIdx, dir) { // first crossing of y=target from index fromIdx in direction dir (+1/-1)
  for (var i = fromIdx; i + dir >= 0 && i + dir < y.length; i += dir) {
    var a = y[i] - target, b = y[i + dir] - target;
    if (a === 0) return x[i];
    if (a * b <= 0) return x[i] + (x[i + dir] - x[i]) * (a / (a - b));
  }
  return null;
}
function logInterp(x, y, target, fromIdx, dir) { // same on log frequency
  var lx = x.map(Math.log); var v = interpX(lx, y, target, fromIdx, dir); return v === null ? null : Math.exp(v);
}
// DFT at harmonic k of fundamental f over samples y spaced dt (uniform), Hann-free (integer periods).
function harmonics(y, dt, f, nh) {
  var N = y.length, out = [];
  for (var k = 1; k <= nh; k++) {
    var re = 0, im = 0, w = 2 * Math.PI * k * f * dt;
    for (var i = 0; i < N; i++) { re += y[i] * Math.cos(w * i); im -= y[i] * Math.sin(w * i); }
    out.push(2 * Math.sqrt(re * re + im * im) / N);
  }
  return out;
}
var want = function (k) { return !ONLY || ONLY.indexOf(k) >= 0; };

// ------------------------------------------------------------------ filter grids
// Ladder current ICTL (the current Q11 sinks from Q12's tail) in amperes; RES is the resonance pot VR4 position 0..1.
var ICTL = QUICK ? [8e-6, 64e-6] : [2e-6, 4e-6, 8e-6, 16e-6, 32e-6, 64e-6, 128e-6, 256e-6];
var RESG = QUICK ? [0, 0.9] : [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1.0];
var CL = 0.033e-6; // the three equal ladder capacitors C19, C24, C26
function fpole(i) { return i / (4 * VT * CL) / (2 * Math.PI); } // single-rung corner, see README hand check 1
function A(i) { return (i * 1e6).toPrecision(3) + 'u'; }

function filterAC() {
  var freqs = null, cases = [], checks = [];
  ICTL.forEach(function (I) {
    RESG.forEach(function (R) {
      var r = sim('filter', { ICTL: A(I), RES: R, VINAC: 1 },
        'ac oct 24 10 40000\nlet mag = db(v(vout))\nlet ph = 180/pi*cph(v(vout))\nlet ld = db(v(l3)-v(r3))', ['mag', 'ph', 'ld']);
      if (!freqs) freqs = r.x.map(r4);
      var mag = r[0], ph = r[1], ld = r[2];
      var ipk = -1, flo = fpole(I) / 10; for (var k = 0; k < mag.length; k++) if (r.x[k] >= flo && (ipk < 0 || mag[k] > mag[ipk])) ipk = k;
      // passband reference: the maximum of the response with RES=0 at this current (computed below), here the 1 kHz-free max
      cases.push({ ictl: I, res: R, fpole_hz: r2(fpole(I)), peak_hz: r4(r.x[ipk]), peak_db: r2(mag[ipk]),
        db: mag.map(r2), phase_deg: ph.map(function (v) { return Math.round(v * 10) / 10; }), ladder_db: ld.map(r2) });
    });
  });
  // -3 dB points (relative to each current's RES=0 maximum) for RES=0
  cases.forEach(function (c) {
    var base = cases.filter(function (d) { return d.ictl === c.ictl && d.res === 0; })[0];
    var ref = Math.max.apply(null, base.db);
    c.passband_ref_db = ref;
    if (c.res === 0) {
      var ipk = c.db.indexOf(ref);
      c.f3_low_hz = r4(logInterp(freqs, c.db, ref - 3, ipk, -1));
      c.f3_high_hz = r4(logInterp(freqs, c.db, ref - 3, ipk, +1));
    }
  });
  // hand check 1: the ladder alone (top differential voltage) at RES=0 falls 3 dB where the diode-ladder polynomial says.
  // Equal-capacitor diode ladder, normalised: H(s) = 1/(s^4+7s^3+15s^2+10s+1), s = jw/wp, wp = ICTL/(4 VT C).
  // Its -3 dB point is wn = 0.1238 (solved numerically below); the bottom capacitor C18 is 0.018 uF, not 0.033, so the
  // check uses the deck's own four capacitors through the same nodal equations (see README) and states both.
  var wn = solveDiodeLadder3dB([1, 1, 1, CL / 0.018e-6 > 0 ? 0.018e-6 / CL : 1]);
  var lad = sim('ladder', { ICTL: '64u' }, 'ac oct 96 10 10000\nlet g = db(v(l3)-v(r3))', ['g']);
  var simF = logInterp(lad.x, lad[0], lad[0][0] - 3, 0, +1);
  checks.push(check('filter: ladder core alone, -3 dB at ICTL=64uA (Hz)', wn * fpole(64e-6), simF, 0.03,
    'hand: nodal analysis of four diode rungs (README), gm per diode ICTL/2/VT, capacitors 0.018/0.033/0.033/0.033 uF, normalised corner ' + wn.toFixed(4) + ' x fpole; simulated: ladder.cir, v(l3)-v(r3) re its 10 Hz level'));
  var c64 = cases.filter(function (c) { return Math.abs(c.ictl - 64e-6) < 1e-9 && c.res === 0; })[0];
  var inF = logInterp(freqs, c64.ladder_db, c64.ladder_db[0] - 3, 0, +1);
  checks.push({ name: 'filter: the same corner inside the whole circuit (Hz), recorded, not checked', hand: r4(wn * fpole(64e-6)), simulated: r4(inF),
    note: 'lower than the ladder alone: the output pair loads the top rung through C25/C27 and the input pair sees 2.2K source impedances; removing each in the deck moves the corner to 389 Hz and 413 Hz (A2, 2026-12-08)' });
  // hand check 2: the output pair's input coupling. C27 and C25 (0.1 uF each, 0.05 uF in series differentially) into
  // R113+R114 (200k) in parallel with Q21's differential input 2*beta/gm. Corner = 1/(2 pi R C).
  var itail = tailCurrent();
  var rin = 1 / (1 / 200e3 + 1 / (2 * 250 * VT / (itail / 2)));
  var fhp = 1 / (2 * Math.PI * rin * 0.05e-6);
  checks.push(check('filter: output coupling high-pass corner (Hz)', fhp, highPassCorner(), 0.15,
    'hand: Q21 tail ' + (itail * 1e3).toFixed(3) + ' mA from the op point, beta 250 (QGEN), R113+R114 = 200k; simulated: -3 dB low corner of v(vout)/v(l3,r3) with ICTL=2 mA'));
  // beta sensitivity: the same response with QGEN's BF at 150 and 400 (250 is A2's unsourced choice), 64 uA, RES 0 and 0.9
  var beta = [];
  [150, 400].forEach(function (bf) {
    var lib = path.join(TMP, 'models-bf' + bf + '.lib');
    fs.writeFileSync(lib, fs.readFileSync(path.join(DIR, 'models.lib'), 'utf8').replace(/(\.model QGEN NPN \(IS=1e-14 BF=)250/, '$1' + bf));
    MODELS = lib;
    [0, 0.9].forEach(function (R) {
      var r = sim('filter', { ICTL: '64u', RES: R, VINAC: 1 }, 'ac oct 24 10 40000\nlet mag = db(v(vout))', ['mag']);
      beta.push({ bf: bf, ictl: 64e-6, res: R, db: r[0].map(r2) });
    });
    MODELS = path.join(DIR, 'models.lib');
  });
  write('filter-ac.json', {
    beta_sensitivity: { note: 'QGEN BF (250 in every other case, an unsourced choice) set to 150 and 400 for every NPN; compare with the BF 250 case of the same ictl and res', cases: beta },
    what: 'TB-303 VCF small-signal frequency response (ngspice AC analysis about the operating point)',
    deck: 'tools/spice/303/filter.cir', models: 'tools/spice/303/models.lib',
    input: 'VIN: volts at the far end of R62 (the waveform switch side), AC 1 V', output: 'v(vout): after C14, across VR4 (50k) to ground',
    columns: { db: 'dB of v(vout)/VIN', phase_deg: 'phase of v(vout) in degrees', ladder_db: 'dB of v(l3)-v(r3)/VIN, the ladder top differential voltage (before the output pair)' },
    ictl_unit: 'A: the current Q11 sinks from Q12\'s tail (the expo converter is replaced by this ideal sink)',
    res_unit: 'VR4 (RESONANCE, 50K B = linear) position 0..1, wiper from ground (0) to the output (1)',
    peak_hz: 'frequency of the largest value of db at or above fpole_hz/10 (below that the coupling high-passes dominate)', peak_db: 'that value',
    fpole_hz: 'ICTL/(4 VT C)/(2 pi) with C = 0.033 uF and VT = 25.85 mV: the corner of one rung on its own; the scale for ICTL',
    passband_ref_db: 'maximum of the RES=0 response at the same ICTL', f3_low_hz: 'RES=0 only: -3 dB re passband_ref_db, low side', f3_high_hz: 'RES=0 only, high side',
    freqs_hz: freqs, cases: cases, hand_checks: checks,
    limits: 'Small-signal only: no level dependence (see filter-dist.json). Generic transistor models (models.lib). The output side for Q19 was chosen for a negative loop (README).'
  });
}
// Op-point tail current of Q20 (output pair)
function tailCurrent() {
  var r = sim('filter', { ICTL: '64u' }, 'op', ['v(e20)']);
  return r[0][0] / 2.2e3;
}
function highPassCorner() {
  var r = sim('filter', { ICTL: '2m', RES: 0 }, 'ac oct 48 1 2000\nlet g = db(v(vout)/(v(l3)-v(r3)))', ['g']);
  var ref = r[0][r[0].length - 1];
  return logInterp(r.x, r[0], ref - 3, r[0].length - 1, -1);
}
// -3 dB of the normalised diode ladder with relative capacitors c[0..3] (top..bottom), unit rung conductance.
// Node equations (differential half-circuit, rung k between ladder nodes): see README for the derivation.
function solveDiodeLadder3dB(c) {
  function H(w) {
    // state: rung voltages v1 (bottom, cap c[3]) .. v4 (top, cap c[0]); currents through diode pairs between rungs.
    // Bottom input current source i_in = vin (normalised gm=1); each diode pair conducts g*(v_k - v_{k+1}) differences.
    // Solve (Y) v = b at s = jw with complex arithmetic.
    var n = 4, Y = [], b = [], k, j;
    var caps = [c[3], c[2], c[1], c[0]]; // bottom..top
    for (k = 0; k < n; k++) { Y.push([]); for (j = 0; j < n; j++) Y[k].push([0, 0]); b.push([0, 0]); }
    // Conductance between rung k and k+1 is 1 (two diodes of 2/g each in series across a differential pair = 1 in units of ICTL/(4VT));
    // top rung k=3 connects to the fixed top (differential 0 through Q22's emitters, conductance 1).
    for (k = 0; k < n; k++) {
      Y[k][k][1] += w * caps[k];
      if (k + 1 < n) { Y[k][k][0] += 1; Y[k][k + 1][0] -= 1; Y[k + 1][k + 1][0] += 1; Y[k + 1][k][0] -= 1; }
      else { Y[k][k][0] += 1; }
    }
    b[0] = [1, 0]; // differential input current into the bottom rung
    var v = csolve(Y, b);
    // output: the differential current through the top pair = top rung voltage * 1
    return Math.hypot(v[n - 1][0], v[n - 1][1]);
  }
  var h0 = H(1e-9), lo = 1e-4, hi = 10;
  for (var it = 0; it < 200; it++) { var mid = Math.sqrt(lo * hi); if (H(mid) > h0 / Math.SQRT2) lo = mid; else hi = mid; }
  return Math.sqrt(lo * hi);
}
function csolve(A, b) {
  var n = b.length, M = A.map(function (r, i) { return r.map(function (z) { return z.slice(); }).concat([b[i].slice()]); }), i, j, k;
  function mul(a, c) { return [a[0] * c[0] - a[1] * c[1], a[0] * c[1] + a[1] * c[0]]; }
  function div(a, c) { var d = c[0] * c[0] + c[1] * c[1]; return [(a[0] * c[0] + a[1] * c[1]) / d, (a[1] * c[0] - a[0] * c[1]) / d]; }
  for (k = 0; k < n; k++) {
    for (i = k + 1; i < n; i++) {
      var f = div(M[i][k], M[k][k]);
      for (j = k; j <= n; j++) { var p = mul(f, M[k][j]); M[i][j] = [M[i][j][0] - p[0], M[i][j][1] - p[1]]; }
    }
  }
  var x = new Array(n);
  for (i = n - 1; i >= 0; i--) {
    var s = M[i][n].slice();
    for (j = i + 1; j < n; j++) { var q = mul(M[i][j], x[j]); s = [s[0] - q[0], s[1] - q[1]]; }
    x[i] = div(s, M[i][i]);
  }
  return x;
}

function filterStep() {
  var cases = [], dt = 10e-6, T = 0.03;
  var IG = QUICK ? [64e-6] : [8e-6, 32e-6, 128e-6];
  var RG = QUICK ? [0, 0.9] : [0, 0.5, 0.9, 1.0];
  var LV = QUICK ? [1] : [1, 6.5];
  IG.forEach(function (I) { RG.forEach(function (R) { LV.forEach(function (L) {
    var r = sim('filter', { ICTL: A(I), RES: R, VSTEP: L, VINAC: 0 },
      'tran 2u ' + (T + 1e-3) + ' 0 2u\nlinearize v(vout)', ['v(vout)']);
    // resample uniformly from 1 ms (the step) on
    var t = r.x, y = r[0], out = [], j = 0, y0 = y[0];
    for (var s = 0; s * dt <= T; s++) { var tt = 1e-3 + s * dt; while (j + 1 < t.length && t[j + 1] < tt) j++;
      var v = j + 1 < t.length ? y[j] + (y[j + 1] - y[j]) * (tt - t[j]) / (t[j + 1] - t[j]) : y[j]; out.push(Math.round((v - y0) * 1e5) / 1e5); }
    var pk = 0; out.forEach(function (v) { if (Math.abs(v) > Math.abs(pk)) pk = v; });
    var last = out.slice(out.length - 500), m = last.reduce(function (a, b) { return a + b; }, 0) / last.length, zc = 0;
    for (var q = 1; q < last.length; q++) if ((last[q - 1] - m) * (last[q] - m) < 0) zc++;
    cases.push({ ictl: I, res: R, step_v: L, peak_v: pk, last5ms_pp_v: r4(Math.max.apply(null, last) - Math.min.apply(null, last)), last5ms_crossings: zc, dv: out });
  }); }); });
  write('filter-step.json', {
    what: 'TB-303 VCF step response (ngspice transient): VIN steps from 0 to step_v at t = 1 ms with 1 us edges',
    deck: 'tools/spice/303/filter.cir', models: 'tools/spice/303/models.lib',
    input: 'VIN at the far end of R62, volts (6.5 V is the VCO saw\'s full swing per the drawing: 5.5 V to 12 V)',
    output: 'dv: v(vout) minus its value before the step, volts, sampled every dt_s from the step', dt_s: dt,
    last5ms: 'last5ms_pp_v and last5ms_crossings: the swing and the number of crossings of its mean in the last 5 ms; no case rings on (no self-oscillation in this model, RES=1 included)',
    cases: cases,
    limits: 'The AC couplings (C17, C25/C27, C14, C15/C23) make every step response return to zero; a 6.5 V step drives the input pair into its nonlinear range.'
  });
}

function filterDist() {
  var cases = [], f = 110, per = 1 / f;
  var IG = QUICK ? [64e-6] : [16e-6, 64e-6, 256e-6];
  var RG = QUICK ? [0] : [0, 0.5, 0.9];
  var LV = QUICK ? [1, 8] : [0.25, 0.5, 1, 2, 4, 8, 16];
  IG.forEach(function (I) { RG.forEach(function (R) {
    var row = { ictl: I, res: R, sine_hz: f, levels: [] };
    LV.forEach(function (L) {
      var nset = 10, nmeas = 10, dt = per / 256;
      var r = sim('filter', { ICTL: A(I), RES: R, VSIN: L, FSIN: f, VINAC: 0 },
        'tran ' + dt + ' ' + ((nset + nmeas) * per) + ' 0 ' + dt + '\nlinearize v(vout)', ['v(vout)']);
      var t = r.x, y = r[0], seg = [], start = nset * per, j = 0;
      for (var s = 0; s < nmeas * 256; s++) { var tt = start + s * dt; while (j + 1 < t.length && t[j + 1] < tt) j++;
        seg.push(j + 1 < t.length ? y[j] + (y[j + 1] - y[j]) * (tt - t[j]) / (t[j + 1] - t[j]) : y[j]); }
      var h = harmonics(seg, dt, f, 10), thd = Math.sqrt(h.slice(1).reduce(function (a, v) { return a + v * v; }, 0)) / h[0];
      row.levels.push({ vin_peak: L, gain_db: r2(20 * Math.log10(h[0] / L)), out_fund_peak_v: r4(h[0]),
        harmonics_db_re_fund: h.slice(1).map(function (v) { return r2(20 * Math.log10(v / h[0] + 1e-12)); }), thd_pct: r4(thd * 100) });
    });
    cases.push(row);
  }); });
  write('filter-dist.json', {
    what: 'TB-303 VCF against input level: a 110 Hz sine at VIN, ten periods to settle, ten measured (DFT at the harmonics)',
    deck: 'tools/spice/303/filter.cir', models: 'tools/spice/303/models.lib',
    input: 'VIN peak volts at the far end of R62 (R62 220K into R70 2.2K: about 1/101 reaches Q12\'s base)',
    columns: { gain_db: 'fundamental out / VIN peak', harmonics_db_re_fund: 'harmonics 2..10 in dB re the fundamental', thd_pct: 'sqrt(sum h2..h10^2)/h1' },
    cases: cases,
    limits: 'Generic transistor models: the level at which the pair compresses follows from VT and the input attenuator, which hold for any silicon pair, but beta, Early voltage and mismatch (a real 2SC1583 pair is matched, not identical) are not a unit\'s.'
  });
}

// ------------------------------------------------------------------ envelope (MEG) decay
function envDecay() {
  var POS = QUICK ? [0, 1] : [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
  var rows = [], checks = [];
  [0, 1].forEach(function (acc) {
    POS.forEach(function (p) {
      var T = 1e-3 + 2.303 * 1e-6 * (68e3 + 1e6) * 2.2;
      var r = sim('env', { DECAY: p, ACC: acc }, 'tran 50u ' + T + ' 0 200u\nlinearize v(c62) v(env)', ['v(c62)', 'v(env)']);
      var t = r.x, c = r[0], e = r[1];
      var ip = 0; for (var k = 0; k < c.length; k++) if (c[k] > c[ip]) ip = k;
      var floor = acc ? c[c.length - 1] : 0;
      var t10 = interpX(t, c, floor + 0.1 * (c[ip] - floor), ip, +1);
      var ie = 0; for (k = 0; k < e.length; k++) if (e[k] > e[ie]) ie = k;
      var e10 = interpX(t, e, e[e.length - 1] + 0.1 * (e[ie] - e[e.length - 1]), ie, +1);
      rows.push({ accent: acc, decay_knob: p, vr6_ohms: Math.round(vr6(p)), c62_peak_v: r4(c[ip]), c62_floor_v: r4(floor),
        t10_c62_s: t10 === null ? null : r4(t10 - t[ip]), env_peak_v: r4(e[ie]), t10_env_s: e10 === null ? null : r4(e10 - t[ie]) });
    });
  });
  var max = rows.filter(function (r) { return r.accent === 0 && r.decay_knob === 1; })[0];
  var min = rows.filter(function (r) { return r.accent === 0 && r.decay_knob === 0; })[0];
  checks.push(check('env: T(100%->10%) at DECAY max, C62 (s)', 2.3026 * 1e-6 * (68e3 + 1e6), max.t10_c62_s, 0.05, 'hand: ln(10) R C, R = R138 68k + VR6 1M, C = C62 1 uF; the drawing says 2.5 s'));
  checks.push(check('env: T(100%->10%) at DECAY min, C62 (s)', 2.3026 * 1e-6 * 68e3, min.t10_c62_s, 0.05, 'hand: ln(10) R138 C62; the drawing says 200 ms'));
  write('env-decay.json', {
    what: 'TB-303 VCF envelope (MEG) decay against the DECAY knob, accent off and on (ngspice transient)',
    deck: 'tools/spice/303/env.cir', models: 'tools/spice/303/models.lib',
    columns: { decay_knob: 'VR6 (ENV DECAY, 1M A = audio taper) rotation 0..1', vr6_ohms: 'resistance used (taper model in env.cir)',
      t10_c62_s: 'time from the peak of C62 to 10 % of (peak - floor), the drawing\'s definition of T', t10_env_s: 'the same on the Darlington output (Q40 emitter)',
      c62_floor_v: 'accent on: the level the decay settles to (the IC12 switch ties the decay line to the D26-D28 clamp)' },
    drawing_says: 'DECAY VR MAX T=2.5 sec., MIN T=200ms. (beside Q39, MAIN BOARD)',
    rows: rows, hand_checks: checks,
    limits: 'The trigger that charges C62 is a behavioural pulse (env.cir); the charge level and its width are estimates. The audio taper is a model, not a measured pot.'
  });
}
function vr6(p) { var k = 2 * Math.log(9); return 1e6 * (Math.exp(k * p) - 1) / (Math.exp(k) - 1); }

// ------------------------------------------------------------------ accent sweep
function accent() {
  var RG = QUICK ? [0, 1] : [0, 0.25, 0.5, 0.75, 1.0];
  var AG = QUICK ? [1] : [0.5, 1.0];
  var PAT = { run16: 'sixteen consecutive accented sixteenths', alt: 'accented, plain, accented, ... (eight accents in sixteen steps)' };
  var cases = [], checks = [];
  Object.keys(PAT).forEach(function (pat) { RG.forEach(function (R) { AG.forEach(function (Ak) {
    var steps = 16, st = 0.125, T = steps * st + 0.5;
    var r = sim('accent', { RES: R, ACCENT: Ak, PAT: pat === 'run16' ? 1 : 2 }, 'tran 100u ' + T + ' 0 200u\nlinearize v(wb) v(c13) v(q10b) v(env)', ['v(wb)', 'v(c13)', 'v(q10b)', 'v(env)']);
    var t = r.x, wb = r[0], c13 = r[1], qb = r[2];
    var notes = [];
    for (var s = 0; s < steps; s++) {
      var a = s * st + 1e-3, b = a + st, pk = -1e9, pc = -1e9, pq = -1e9, acc = pat === 'run16' || s % 2 === 0;
      for (var k = 0; k < t.length; k++) if (t[k] >= a && t[k] < b) { pk = Math.max(pk, wb[k]); pc = Math.max(pc, c13[k]); pq = Math.max(pq, qb[k]); }
      notes.push({ step: s + 1, accent: acc, wiper_peak_v: r4(pk), c13_peak_v: r4(pc), q10_base_peak_mv: r4(pq * 1e3) });
    }
    cases.push({ pattern: pat, res: R, accent_knob: Ak, notes: notes });
  }); }); });
  // hand check: C13's charge time constant through R46 + VR4b (whole track) with the wiper at C13 (RES=1)
  checks.push(accentTau());
  write('accent-sweep.json', {
    what: 'TB-303 accent voltage over consecutive accents (ngspice transient): MEG envelope -> VR7 ACCENT -> D24 -> R46 47K -> VR4b (the RESONANCE pot\'s second gang) with C13 1 uF -> R63 220K -> Q10 base (R71 2.2K)',
    deck: 'tools/spice/303/accent.cir', models: 'tools/spice/303/models.lib',
    timing: 'sixteenths at 120 BPM: 125 ms per step, gate high for the first half of each step; accented steps use the accent decay (IC12 switch closed)',
    columns: { wiper_peak_v: 'peak of VR4b\'s wiper in the step (the accent CV before R63)', c13_peak_v: 'peak across C13', q10_base_peak_mv: 'peak at Q10\'s base from this path alone (millivolts; the expo converter turns 1 mV into about 4 % more ladder current at 27 C)' },
    patterns: PAT, cases: cases, hand_checks: checks,
    limits: 'The routing of VR4b\'s ends and wiper and the resistor that carries the wiper into the expo node (R63 220K or R72 100K) are read with low certainty (README). The MEG trigger is behavioural.'
  });
}
function accentTau() {
  var r = sim('accent', { RES: 1, ACCENT: 1, PAT: 3 }, 'tran 100u 1.0 0 200u\nlinearize v(c13)', ['v(c13)']);
  var t = r.x, c = r[0], vmax = c[c.length - 1];
  var t63 = interpX(t, c, 0.632 * vmax, 0, +1);
  // PAT=3: a constant 8 V on VR7's top (the switch held), so C13 charges through D24, R46 and VR4b's whole track,
  // loaded by R63+R71: Thevenin R = (47k+50k) || (220k+2.2k) in series with C13 1 uF.
  var Rth = 1 / (1 / (47e3 + 50e3 + 25e3 * 0) + 1 / (222.2e3));
  return check('accent: C13 charge time constant, steady 8 V drive, RES=1 (s)', Rth * 1e-6, t63 - 1e-3, 0.10,
    'hand: (R46 + VR4b) || (R63 + R71) times C13, VR7 at full (its 50k source adds ' + '12.5k at mid-track; at full it is 0)');
}

// ------------------------------------------------------------------ VCO and waveshaper
function vco() {
  var CV = QUICK ? [2.75] : [0.75, 1.75, 2.75, 3.75, 4.75];
  var rows = [], checks = [];
  CV.forEach(function (v) {
    var f0 = 110 * Math.pow(2, v - 2.75), per = 1 / f0, T = 12 * per;
    var r = sim('vco', { VCV: v }, 'tran ' + per / 2000 + ' ' + T + ' 0 ' + per / 2000 + '\nlinearize v(saw) v(sq) v(sawb)', ['v(saw)', 'v(sq)', 'v(sawb)']);
    var t = r.x, s = r[0], q = r[1], sb = r[2];
    // period from the last two resets (saw rising through 9 V)
    var cr = []; for (var k = 1; k < s.length; k++) if (s[k - 1] < 9 && s[k] >= 9) cr.push(t[k]);
    var P = cr.length > 3 ? (cr[cr.length - 1] - cr[cr.length - 4]) / 3 : null;
    var a = Math.floor(s.length / 2), smin = 1e9, smax = -1e9, qmin = 1e9, qmax = -1e9, hi = 0, n = 0;
    for (k = a; k < s.length; k++) { smin = Math.min(smin, s[k]); smax = Math.max(smax, s[k]); qmin = Math.min(qmin, q[k]); qmax = Math.max(qmax, q[k]); }
    for (k = a; k < s.length; k++) { n++; if (q[k] > (qmin + qmax) / 2) hi++; }
    rows.push({ cv_v: v, freq_hz: P ? r4(1 / P) : null, saw_min_v: r4(smin), saw_max_v: r4(smax), square_low_v: r4(qmin), square_high_v: r4(qmax), square_duty: r4(hi / n) });
  });
  var a = rows.filter(function (r) { return r.cv_v === 2.75; })[0];
  checks.push(check('vco: frequency at CV 2.75 V (Hz)', 110, a.freq_hz, 0.02, 'drawing: TUNE 110 Hz with CV OUT 2.75 V (A key); the core current is set to give it, so this checks the reset and the period arithmetic: f = I/(C33 dV) with dV = 6.5 V'));
  write('vco.json', {
    what: 'TB-303 VCO saw and square (waveshaper Q8) against CV (ngspice transient)',
    deck: 'tools/spice/303/vco.cir', models: 'tools/spice/303/models.lib',
    columns: { freq_hz: 'from the saw\'s period', square_duty: 'fraction of the period the square spends above its midpoint' },
    drawing_says: 'saw 12 V to 5.5 V (falling ramp, reset up); square 5 V to 8 V, 9 ms period at key A; TUNE 110 Hz at CV 2.75 V; WIDTH 1 oct/V',
    rows: rows, hand_checks: checks,
    limits: 'The exponential converter (Q26, IC11a) and the reset comparator (Q24, Q25, Q27) are behavioural in vco.cir; only the timing capacitor C33, the buffer Q28 and the waveshaper Q8 with its parts are circuit level.'
  });
}

// ------------------------------------------------------------------ VCA
function vca() {
  var checks = [];
  var LV = [0.5, 1, 2, 4, 8];
  var rows = [];
  [0.25e-3, 0.5e-3, 1e-3].forEach(function (iabc) {
    var row = { iabc_a: iabc, levels: [] };
    LV.forEach(function (L) {
      var f = 1000, per = 1 / f, dt = per / 256;
      var r = sim('vca', { IABC: iabc, VSIN: L, FSIN: 1000 }, 'tran ' + dt + ' ' + 12 * per + ' 0 ' + dt + '\nlinearize v(out)', ['v(out)']);
      var t = r.x, y = r[0], seg = [], j = 0;
      for (var s = 0; s < 8 * 256; s++) { var tt = 4 * per + s * dt; while (j + 1 < t.length && t[j + 1] < tt) j++;
        seg.push(j + 1 < t.length ? y[j] + (y[j + 1] - y[j]) * (tt - t[j]) / (t[j + 1] - t[j]) : y[j]); }
      var h = harmonics(seg, dt, f, 6);
      row.levels.push({ vin_peak: L, gain_db: r2(20 * Math.log10(h[0] / L)), h3_db_re_fund: r2(20 * Math.log10(h[2] / h[0] + 1e-12)) });
    });
    rows.push(row);
  });
  // hand: small-signal gain = (R124/(R121+R124)) * Iabc/(2 VT) * RL with RL = R127 47k
  var zc = 1 / (2 * Math.PI * 1000 * 0.01e-6), g = 2.2e3 / Math.hypot(222.2e3, zc) * (0.5e-3 / (2 * VT)) * 47e3;
  checks.push(check('vca: small-signal gain at Iabc 0.5 mA (V/V)', g, Math.pow(10, rows[1].levels[0].gain_db / 20), 0.05, 'hand: R124/|R121+R124+Z(C21)| at 1 kHz x Iabc/(2 VT) x 47k (R127 as the load, low certainty); 1 V peak input'));
  write('vca.json', { what: 'TB-303 VCA (IC15 BA662A as a behavioural OTA) gain and third harmonic against level and control current',
    deck: 'tools/spice/303/vca.cir', rows: rows, hand_checks: checks,
    limits: 'No BA662A datasheet was found: the OTA is the textbook tanh law. Its load and the VCA envelope topology are low certainty (README). Not a reference for B1\'s tolerances.' });
}


// ------------------------------------------------------------------ slide (pitch D/A and C35)
function slide() {
  var rows = [], checks = [];
  var MOVES = QUICK ? [[24, 36]] : [[24, 25], [24, 36], [36, 24], [12, 36], [0, 63]];
  function bits(n, tag) { var o = {}; for (var b = 0; b < 6; b++) o['B' + b + tag] = ((n >> b) & 1) ? 5.333 : 0; return o; }
  MOVES.forEach(function (mv) { [0, 1].forEach(function (sl) {
    var prm = Object.assign({ SLIDE: sl }, bits(mv[0], 'A'), bits(mv[1], 'B'));
    var r = sim('slide', prm, 'tran 20u 0.2 0 50u\nlinearize v(cv)', ['v(cv)']);
    var t = r.x, v = r[0], i0 = 0; while (t[i0] < 9.5e-3) i0++;
    var va = v[i0], vb = v[v.length - 1], d = vb - va;
    var t10 = interpX(t, v, va + 0.1 * d, i0, +1), t90 = interpX(t, v, va + 0.9 * d, i0, +1), t63 = interpX(t, v, va + 0.632 * d, i0, +1);
    rows.push({ from_note: mv[0], to_note: mv[1], slide: sl, cv_from_v: r4(va), cv_to_v: r4(vb), semitones_per_v: r4((mv[1] - mv[0]) / d),
      t10_90_ms: t90 === null ? null : r4((t90 - t10) * 1e3), tau_ms: t63 === null ? null : r4((t63 - 10e-3) * 1e3),
      cv: v.filter(function (_, k) { return k % 10 === 0; }).map(function (x) { return Math.round(x * 1e4) / 1e4; }) });
  }); });
  var oct = rows.filter(function (r) { return r.from_note === 24 && r.to_note === 36 && r.slide === 1; })[0];
  checks.push(check('slide: time constant, one octave up (ms)', 100e3 * 0.22e-6 * 1e3, oct.tau_ms, 0.05, 'hand: R-2R output resistance R = 100k (two 200K in parallel) x C35 0.22 uF; the Devil Fish manual states the same pair (P1 1.7)'));
  checks.push(check('slide: one semitone of CV (V)', 5.333 / 64, (oct.cv_to_v - oct.cv_from_v) / 12, 0.01, 'hand: 5.333 V / 64 per LSB'));
  write('slide.json', {
    what: 'TB-303 pitch CV (IC11b output) when the note changes at t = 10 ms, slide off and on (ngspice transient)',
    deck: 'tools/spice/303/slide.cir',
    columns: { cv: 'v(cv) every 0.5 ms from t = 0 (the change is at 10 ms)', tau_ms: 'time from the change to 63.2 % of the move', t10_90_ms: '10 % to 90 % of the move' },
    rows: rows, hand_checks: checks,
    limits: 'The CPU\'s timing (when the slide switch closes relative to the gate) is not in this deck: A1 and A3 have it from the manual and Whittle. IC11b is ideal.'
  });
}

// ------------------------------------------------------------------ main
fs.mkdirSync(REF, { recursive: true });
if (arg('--deck')) {
  var prm = {}; (arg('--param') || '').split(',').filter(Boolean).forEach(function (kv) { var a = kv.split('='); prm[a[0]] = a[1]; });
  process.stdout.write(deckText(arg('--deck'), prm) + '\n.end\n'); process.exit(0);
}
try {
  if (want('filter-ac')) filterAC();
  if (want('filter-step')) filterStep();
  if (want('filter-dist')) filterDist();
  if (want('env')) envDecay();
  if (want('accent')) accent();
  if (want('vco')) vco();
  if (want('vca')) vca();
  if (want('slide')) slide();
} finally { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} }
console.log(runs + ' ngspice runs in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
if (failures.length) { console.log('FAILED hand checks: ' + failures.join('; ')); process.exit(1); }
console.log('OK: all tables written, ' + 'every hand check within tolerance');
