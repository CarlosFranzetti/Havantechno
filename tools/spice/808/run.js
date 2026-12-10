#!/usr/bin/env node
/* tools/spice/808/run.js - regenerate the TR-808 reference tables in tools/spice/808/ref/ from the ngspice decks.
 * A2, Studio Crew, 2026-12-10. Built like tools/spice/303/run.js.
 *
 * Usage:   node tools/spice/808/run.js [--only resonators,hat-filters]
 * Env:     NGSPICE (default /usr/bin/ngspice if present, else ngspice on the PATH)
 * Exit:    0 every table written and every hand check within tolerance; 1 a hand check failed; 2 ngspice failed.
 *
 * The part values are B2's readings of the TR-808 service notes (docs/research/2026-11-09-box-crew/transcripts/
 * B2-808.md, third pass, 11 November 2026), not A2's: A2 could not reach the notes (README.md). Every table says so.
 */
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
var DIR = __dirname, REF = path.join(DIR, 'ref');
var NG = process.env.NGSPICE || (fs.existsSync('/usr/bin/ngspice') ? '/usr/bin/ngspice' : 'ngspice');
var args = process.argv.slice(2), arg = function (k) { var i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
var ONLY = arg('--only') ? arg('--only').split(',') : null, want = function (k) { return !ONLY || ONLY.indexOf(k) >= 0; };
var TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'spice808-')), failures = [], runs = 0, t0 = Date.now();
var SRC = 'B2-808.md third pass (Box Crew, 11 Nov 2026): values read by B2 from the TR-808 service notes pp. 9 and 13; not re-read by A2';

function deckText(name, params) {
  var src = fs.readFileSync(path.join(DIR, name + '.cir'), 'utf8');
  var line = src.split('\n').filter(function (l) { return /^\.param /.test(l); })[0];
  var p = {}; line.replace(/^\.param /, '').trim().split(/\s+/).forEach(function (kv) { var a = kv.split('='); p[a[0]] = a[1]; });
  Object.keys(params).forEach(function (k) { if (!(k in p)) throw new Error(name + '.cir has no parameter ' + k); p[k] = String(params[k]); });
  return src.replace(line, '.param ' + Object.keys(p).map(function (k) { return k + '=' + p[k]; }).join(' '))
    .replace(/^\.include models\.lib$/m, '.include ' + path.join(DIR, 'models.lib'));
}
function sim(name, params, control, vecs) {
  runs++;
  var cir = path.join(TMP, 'r' + runs + '.cir'), out = path.join(TMP, 'r' + runs + '.dat');
  fs.writeFileSync(cir, deckText(name, params) + '\n.control\nset wr_singlescale\nset wr_vecnames\noption numdgt=8\n' + control +
    '\nwrdata ' + out + ' ' + vecs.join(' ') + '\nquit\n.endc\n.end\n');
  var r = cp.spawnSync(NG, ['-b', cir], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.error) { console.error('run.js: cannot start ngspice (' + r.error.message + ')'); process.exit(2); }
  if (r.status !== 0 || !fs.existsSync(out)) {
    console.error('run.js: ngspice failed on ' + name + ' ' + JSON.stringify(params) + ' (exit ' + r.status + ')');
    console.error((r.stdout || '').slice(-3000)); console.error((r.stderr || '').slice(-3000)); process.exit(2);
  }
  var lines = fs.readFileSync(out, 'utf8').trim().split('\n'), head = lines.shift().trim().split(/\s+/);
  var cols = head.map(function () { return []; });
  lines.forEach(function (l) { var f = l.trim().split(/\s+/); for (var i = 0; i < cols.length; i++) cols[i].push(+f[i]); });
  var res = { x: cols[0] }; for (var i = 1; i < head.length; i++) res[i - 1] = cols[i];
  fs.unlinkSync(cir); fs.unlinkSync(out);
  return res;
}
function r4(v) { return v === null || v === undefined ? null : +(+v).toPrecision(5); }
function r2(v) { return Math.round(v * 100) / 100; }
function check(name, hand, simv, tol, note) {
  var err = Math.abs(simv - hand) / Math.abs(hand), ok = err <= tol;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + ': hand ' + r4(hand) + ', simulated ' + r4(simv) + ' (' + (err * 100).toFixed(1) + '%, tolerance ' + tol * 100 + '%)');
  if (!ok) failures.push(name);
  return { name: name, hand: r4(hand), simulated: r4(simv), error_pct: r4(err * 100), tolerance_pct: tol * 100, ok: ok, note: note || '' };
}
function write(file, obj) {
  var v = cp.spawnSync(NG, ['-v'], { encoding: 'utf8' }), m = /ngspice-(\S+)/.exec(v.stdout || '');
  obj.generated = { by: 'tools/spice/808/run.js', ngspice: m ? m[1] : 'unknown', date: new Date().toISOString().slice(0, 10) };
  obj.listened = 'Nobody has listened to anything here and nothing has been compared with a real TR-808.';
  fs.writeFileSync(path.join(REF, file), JSON.stringify(obj, null, 1) + '\n');
  console.log('wrote ref/' + file);
}
function logInterp(x, y, target, from, dir) {
  for (var i = from; i + dir >= 0 && i + dir < y.length; i += dir) {
    var a = y[i] - target, b = y[i + dir] - target;
    if (a * b <= 0 && a !== b) return Math.exp(Math.log(x[i]) + (Math.log(x[i + dir]) - Math.log(x[i])) * a / (a - b));
  }
  return null;
}

// ------------------------------------------------------------------ bridged-T resonators
// table: the service notes' check table (p. 14) as B2 transcribed it; mid knob unless stated.
var RES = [
  { voice: 'bd808', part: 'resonator (stem R165 47k + R166 6.8k)', R1: 53.8e3, R2: 1e6, C1: 0.015e-6, C2: 0.015e-6, table_hz: 56, table_note: 'p. 14: 18 ms period at 12 o\'clock' },
  { voice: 'bd808', part: 'resonator with the stem shortened to R166 6.8k (Q43 on)', R1: 6.8e3, R2: 1e6, C1: 0.015e-6, C2: 0.015e-6, table_hz: null, table_note: 'p. 5: twice the inherent frequency on accent (B2)' },
  { voice: 'sd808', part: 'resonator 1 (R196 680, R197 820k, C58 = C59 0.027 uF, as drawn)', R1: 680, R2: 820e3, C1: 0.027e-6, C2: 0.027e-6, table_hz: 238, table_note: 'p. 14: 4.2 ms' },
  { voice: 'sd808', part: 'resonator 2 (R195 2.2k, R198 1M, C60 = C61 0.0068 uF, as drawn)', R1: 2.2e3, R2: 1e6, C1: 0.0068e-6, C2: 0.0068e-6, table_hz: 476, table_note: 'p. 14: 2.1 ms' },
  { voice: 'lt808', part: 'R1 = R231 1k + VR11 at 0', R1: 1e3, R2: 820e3, C1: 0.056e-6, C2: 0.059e-6, table_hz: 100, table_note: 'p. 14: high end 10 ms' },
  { voice: 'lt808', part: 'R1 = 1.25k (VR11 mid)', R1: 1.25e3, R2: 820e3, C1: 0.056e-6, C2: 0.059e-6, table_hz: 90, table_note: 'p. 14: mid 11.1 ms' },
  { voice: 'lt808', part: 'R1 = 1.5k (VR11 at 500 ohm)', R1: 1.5e3, R2: 820e3, C1: 0.056e-6, C2: 0.059e-6, table_hz: 80, table_note: 'p. 14: low end 12.5 ms' },
  { voice: 'lc808', part: 'R1 = 1k (conga: C77 out, C2 = C78 0.012 uF)', R1: 1e3, R2: 820e3, C1: 0.056e-6, C2: 0.012e-6, table_hz: 220, table_note: 'p. 14: 4.5 ms' },
  { voice: 'lc808', part: 'R1 = 1.25k', R1: 1.25e3, R2: 820e3, C1: 0.056e-6, C2: 0.012e-6, table_hz: 185, table_note: 'p. 14: 5.4 ms' },
  { voice: 'lc808', part: 'R1 = 1.5k', R1: 1.5e3, R2: 820e3, C1: 0.056e-6, C2: 0.012e-6, table_hz: 165, table_note: 'p. 14: 6.1 ms' },
  { voice: 'rs808', part: 'IC21: R315 5.6k, R316 1M, C115 = C116 0.0047 uF', R1: 5.6e3, R2: 1e6, C1: 0.0047e-6, C2: 0.0047e-6, table_hz: 455, table_note: 'p. 14: 2.2 ms' },
  { voice: 'cl808', part: 'IC20a: R312 1k, R308 820k, C117 = C119 0.0022 uF', R1: 1e3, R2: 820e3, C1: 0.0022e-6, C2: 0.0022e-6, table_hz: 2500, table_note: 'p. 14: 0.4 ms' }
];
function resonators() {
  var rows = [], checks = [];
  RES.forEach(function (c) {
    var f0 = 1 / (2 * Math.PI * Math.sqrt(c.R1 * c.R2 * c.C1 * c.C2));
    var Q = Math.sqrt(c.R2 / c.R1) * Math.sqrt(c.C1 * c.C2) / (c.C1 + c.C2);
    var prm = { R1: c.R1, R2: c.R2, C1: c.C1, C2: c.C2 };
    var a = sim('bridged-t', prm, 'ac dec 400 ' + f0 / 4 + ' ' + f0 * 4 + '\nlet g = db(v(out))', ['g']);
    var ip = 0; a[0].forEach(function (v, i) { if (v > a[0][ip]) ip = i; });
    var lo = logInterp(a.x, a[0], a[0][ip] - 3, ip, -1), hi = logInterp(a.x, a[0], a[0][ip] - 3, ip, +1);
    // ring: a 1 ms, 40 uA current pulse into the T node (4 V through 100k (the 808's trigger is 1 ms, about 4 V without accent; p. 4 via B2)
    var tau = 2 * Q / (2 * Math.PI * f0), T = 1e-3 + 1e-3 + 8 * tau, dt = 1 / (f0 * 200);
    var tr = sim('bridged-t', prm, 'tran ' + dt + ' ' + T + ' 0 ' + dt + '\nlinearize v(out)', ['v(out)']);
    var t = tr.x, y = tr[0], cr = [];
    for (var k = 1; k < t.length; k++) if (t[k] > 2.5e-3 && y[k - 1] < 0 && y[k] >= 0) cr.push(t[k - 1] + (t[k] - t[k - 1]) * (-y[k - 1]) / (y[k] - y[k - 1]));
    var per = cr.length > 3 ? (cr[cr.length - 1] - cr[0]) / (cr.length - 1) : null;
    var pk = 0, ipk = 0; for (k = 0; k < y.length; k++) if (Math.abs(y[k]) > pk) { pk = Math.abs(y[k]); ipk = k; }
    var t10 = null; for (k = y.length - 1; k > ipk; k--) if (Math.abs(y[k]) >= pk / 10) { t10 = t[k] - 1e-3; break; }
    rows.push({ voice: c.voice, part: c.part, R1_ohm: c.R1, R2_ohm: c.R2, C1_F: c.C1, C2_F: c.C2,
      hand_f0_hz: r4(f0), hand_q: r4(Q), ac_peak_hz: r4(a.x[ip]), ac_q: lo && hi ? r4(a.x[ip] / (hi - lo)) : null,
      ring_hz: per ? r4(1 / per) : null, ring_t10_ms: t10 === null ? null : r4(t10 * 1e3), peak_v: r4(pk),
      table_hz: c.table_hz, table_note: c.table_note, table_over_core: c.table_hz ? r4(c.table_hz / a.x[ip]) : null });
    checks.push(check(c.voice + ' ' + c.part + ': centre (Hz)', f0, a.x[ip], 0.01, 'hand 1/(2 pi sqrt(R1 R2 C1 C2))'));
    if (lo && hi) checks.push(check(c.voice + ' ' + c.part + ': Q', Q, a.x[ip] / (hi - lo), 0.05, 'hand sqrt(R2/R1) sqrt(C1 C2)/(C1+C2)'));
  });
  write('resonators.json', {
    what: 'TR-808 bridged-T resonator cores: AC response (current into the T node, output at the op-amp) and the ring after a 1 ms, 4 V pulse through 100k',
    deck: 'tools/spice/808/bridged-t.cir', values: SRC,
    columns: { ac_peak_hz: 'frequency of the AC peak', ac_q: 'peak over the -3 dB bandwidth', ring_hz: 'mean frequency of the ring after the pulse', ring_t10_ms: 'from the pulse to the last sample at or above 1/10 of the peak', table_over_core: 'the check table\'s frequency over this core\'s: what the loading and the parts not in this core must add' },
    rows: rows, hand_checks: checks,
    limits: 'Core only. The decay networks (the BD DECAY pot, the tom and conga envelopes), the loading by the trigger and output parts, the accent switch Q41-Q43, the germanium diodes D80/D81 and the output stages are not in it, because A2 has not seen those parts of the drawing; so ring_t10_ms is the bare network\'s decay, not the voice\'s. The op-amp is behavioural (models.lib).'
  });
}

// ------------------------------------------------------------------ hat and cymbal filters
var FILT = [
  { name: 'IC3 stage a band-pass', mode: 'bp', prm: { RA: '22k', RB: 560, RF: '82k', C: '3300p' }, hand: function () { return bpf(22e3, 560, 82e3, 3.3e-9); }, paper_hz: 7100 },
  { name: 'IC3 stage b band-pass', mode: 'bp', prm: { RA: '33k', RB: '1k', RF: '82k', C: '6800p' }, hand: function () { return bpf(33e3, 1e3, 82e3, 6.8e-9); }, paper_hz: 3440 },
  { name: 'OH high-pass (C66 = C68 1500 pF, R147 2.7k, R146 68k)', mode: 'hp', prm: { HRA: '2.7k', HRB: '68k', HC: '1500p' }, hand: function () { return skf(2.7e3, 68e3, 1.5e-9); }, paper_hz: 10500 },
  { name: 'CH high-pass (C72 = C73 1000 pF, R153 2.7k, R155 68k)', mode: 'hp', prm: { HRA: '2.7k', HRB: '68k', HC: '1000p' }, hand: function () { return skf(2.7e3, 68e3, 1e-9); }, paper_hz: 10500 },
  { name: 'cymbal high-pass IC5a (C53 = C54 1000 pF, R106 6.8k, R109 18k)', mode: 'hp', prm: { HRA: '6.8k', HRB: '18k', HC: '1000p' }, hand: function () { return skf(6.8e3, 18e3, 1e-9); }, paper_hz: 10500 }
];
function bpf(R1, R2, R3, C) { return { f0: Math.sqrt((R1 + R2) / (R1 * R2 * R3)) / (2 * Math.PI * C), q: 0.5 * Math.sqrt(R3 * (R1 + R2) / (R1 * R2)), gain: R3 / (2 * R1) }; }
function skf(Ra, Rb, C) { return { f0: 1 / (2 * Math.PI * Math.sqrt(Ra * Rb) * C), q: 0.5 * Math.sqrt(Rb / Ra) }; }
function hatFilters() {
  var rows = [], checks = [], freqs = null;
  FILT.forEach(function (c) {
    [0, 1].forEach(function (swap) {
      if (c.mode === 'bp' && swap) return;
      var prm = Object.assign({}, c.prm); if (c.mode === 'hp') prm.SWAP = swap;
      var a = sim('hat-filters', prm, 'ac oct 48 200 40000\nlet g = db(v(' + (c.mode === 'bp' ? 'bpo' : 'hpo') + '))', ['g']);
      if (!freqs) freqs = a.x.map(r4);
      var g = a[0], ip = 0; g.forEach(function (v, i) { if (v > g[ip]) ip = i; });
      var h = c.hand(), row = { filter: c.name, topology_swap: swap, hand_f0_hz: r4(h.f0), hand_q: r4(swap ? 0.5 * Math.sqrt(1 / (h.q * h.q * 4)) : h.q), paper_hz: c.paper_hz, db: g.map(r2) };
      if (c.mode === 'bp') {
        var lo = logInterp(a.x, g, g[ip] - 3, ip, -1), hi = logInterp(a.x, g, g[ip] - 3, ip, +1);
        row.peak_hz = r4(a.x[ip]); row.peak_db = r2(g[ip]); row.q = r4(a.x[ip] / (hi - lo));
        checks.push(check(c.name + ': centre (Hz)', h.f0, a.x[ip], 0.02, 'hand (1/(2 pi C)) sqrt((R1+R2)/(R1 R2 R3))'));
        checks.push(check(c.name + ': gain at centre (dB)', 20 * Math.log10(h.gain), g[ip], 0.03, 'hand R3/(2 R1)'));
        row.gbw_sensitivity = [1e6, 3e6].map(function (gbw) {
          var b = sim('hat-filters', Object.assign({ GBW: gbw }, c.prm), 'ac oct 48 200 40000\nlet g = db(v(bpo))', ['g']), j = 0;
          b[0].forEach(function (v, i) { if (v > b[0][j]) j = i; });
          return { gbw_hz: gbw, peak_hz: r4(b.x[j]), peak_db: r2(b[0][j]) };
        });
      } else {
        var top = g[g.length - 1];
        row.f3_hz = r4(logInterp(a.x, g, top - 3, g.length - 1, -1)); row.max_db = r2(g[ip]); row.max_hz = r4(a.x[ip]);
        if (!swap) checks.push(check(c.name + ': -3 dB corner (Hz)', h.f0 * hpCornerRatio(h.q), row.f3_hz, 0.03, 'hand f0 x the -3 dB ratio of a second-order high-pass with Q = ' + r4(h.q)));
      }
      rows.push(row);
    });
  });
  write('hat-filters.json', {
    what: 'TR-808 metal-voice filters, small-signal AC response (input 1 V to the op-amp output)', deck: 'tools/spice/808/hat-filters.cir', values: SRC,
    freqs_hz: freqs, rows: rows, hand_checks: checks,
    topology: 'band-pass: textbook multiple-feedback (implied by B2\'s centre formula); high-pass: unity-gain Sallen-Key, topology_swap 0 = the smaller resistor to the output (resonant), 1 = swapped (damped); which is right needs the drawing',
    limits: 'Values second-hand (B2). Op-amp gain-bandwidth 100 MHz (near ideal) so the hand checks test the network; gbw_sensitivity gives the band-pass peaks with 1 and 3 MHz op-amps (the 808\'s op-amp types were not read by A2). The stage order, the gains between stages, the VCAs and the envelope paths are not in this deck. The op-amp is behavioural.'
  });
}
function hpCornerRatio(q) { // -3 dB frequency over f0 for H = s^2/(s^2 + s/q + 1)
  var lo = 0.05, hi = 20;
  function m(w) { return w * w / Math.hypot(1 - w * w, w / q); }
  for (var i = 0; i < 200; i++) { var mid = Math.sqrt(lo * hi); if (m(mid) < Math.SQRT1_2) lo = mid; else hi = mid; }
  return Math.sqrt(lo * hi);
}

fs.mkdirSync(REF, { recursive: true });
try {
  if (want('resonators')) resonators();
  if (want('hat-filters')) hatFilters();
} finally { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} }
console.log(runs + ' ngspice runs in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
if (failures.length) { console.log('FAILED hand checks: ' + failures.join('; ')); process.exit(1); }
console.log('OK: all tables written, every hand check within tolerance');
