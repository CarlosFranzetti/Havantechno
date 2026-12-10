#!/usr/bin/env node
/* tools/classics-check.js - Node check for app/engine/worklets.js, app/engine/classics.js and
 * app/engine/worklets/classics-processor.js (Patch Crew, P5).
 * Run: node tools/classics-check.js     Prints "OK: N checks passed" and exits 0 on success.
 *
 * 1. module, types, specs (the frozen names, rows, basis)       2. no AudioContext
 * 3. Worklets.load on a context without audioWorklet (fallback) 4. the FALLBACK path on the fake context
 * 5. the worklet path with a stub AudioWorkletNode: the event planner's automation (gate, trig, slide, accent, legato,
 *    locks, scheduled sets, panic)                              6. the processors run in Node (stubbed global scope)
 * 7. hooks: Synths.create fallback line, Host.FAMILY
 * The fake AudioContext is taken from app/engine/selfcheck.js (one source of truth), as tools/drums-check.js does.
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
var bad = [];
['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime'].forEach(function (m) {
  var orig = F.Param.prototype[m];
  F.Param.prototype[m] = function (v, t, tc) {
    if (!isFinite(v) || !isFinite(t) || (m === 'setTargetAtTime' && !(tc > 0))) bad.push(m + '(' + v + ',' + t + ',' + tc + ')');
    var r = orig.apply(this, arguments);
    if (m === 'setTargetAtTime') this.calls[this.calls.length - 1][3] = tc;
    return r;
  };
});
// recording context
function RecCtx(sr) { F.FakeContext.call(this, sr || 44100); this.nodes = []; }
RecCtx.prototype = Object.create(F.FakeContext.prototype);
['createGain', 'createOscillator', 'createBiquadFilter'].forEach(function (m) {
  RecCtx.prototype[m] = function () { var n = F.FakeContext.prototype[m].call(this); this.nodes.push(n); return n; };
});
function count(ctx, type) { return ctx.nodes.filter(function (n) { return n.type_ === type; }).length; }

// ------------------------------------------------------------------ stub AudioWorklet (for the worklet path)
// An AudioParam that keeps a timeline of setValueAtTime events and honours cancelScheduledValues, so the check can read
// the value a parameter has at any time.
function TLParam(v) { this.value = v; this.ev = []; this.calls = []; }
TLParam.prototype.setValueAtTime = function (v, t) {
  if (!isFinite(v) || !isFinite(t)) bad.push('TL setValueAtTime(' + v + ',' + t + ')');
  this.calls.push(['set', v, t]); this.ev.push([t, v]); this.ev.sort(function (a, b) { return a[0] - b[0]; });
};
TLParam.prototype.setTargetAtTime = function (v, t, tc) { this.calls.push(['target', v, t, tc]); this.ev.push([t, v]); this.ev.sort(function (a, b) { return a[0] - b[0]; }); };
TLParam.prototype.linearRampToValueAtTime = function (v, t) { this.calls.push(['lin', v, t]); this.ev.push([t, v]); };
TLParam.prototype.exponentialRampToValueAtTime = function (v, t) { this.calls.push(['exp', v, t]); this.ev.push([t, v]); };
TLParam.prototype.cancelScheduledValues = function (t) { this.calls.push(['cancel', t]); this.ev = this.ev.filter(function (e) { return e[0] < t; }); };
TLParam.prototype.at = function (t) { var v = this.value; for (var i = 0; i < this.ev.length; i++) if (this.ev[i][0] <= t) v = this.ev[i][1]; return v; };
TLParam.prototype.sets = function () { return this.ev.slice(); };

function sandbox(withWorklet) {
  var sb = { console: { log: console.log, warn: function (m) { sb._warns.push(String(m)); } }, _warns: [], Promise: Promise, Float32Array: Float32Array, WeakMap: WeakMap, Math: Math };
  sb.window = sb; sb.globalThis = sb;
  if (withWorklet) {
    sb.AudioWorkletNode = function (ctx, name, opts) {
      F.Node.call(this, ctx, 'worklet:' + name);
      var self = this, desc = PROCS[name].parameterDescriptors;
      this.name = name; this.opts = opts; this.messages = [];
      this.port = { postMessage: function (m) { self.messages.push(m); } };
      var map = new Map();
      desc.forEach(function (d) { map.set(d.name, new TLParam(d.defaultValue)); });
      this.parameters = map;
      ctx.worklets.push(this);
    };
    sb.AudioWorkletNode.prototype = Object.create(F.Node.prototype);
  }
  return vm.createContext(sb);
}
function WCtx(sr) {
  RecCtx.call(this, sr); this.worklets = []; this.modules = [];
  var self = this;
  this.audioWorklet = { addModule: function (u) { self.modules.push(u); return Promise.resolve(); } };
}
WCtx.prototype = Object.create(RecCtx.prototype);

function load(sb, files) {
  (files || ['core', 'synths', 'drums', 'worklets', 'classics']).forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(ENGINE, f + '.js'), 'utf8'), sb, { filename: f + '.js' });
  });
  return sb;
}

// the processors, run in Node with a stubbed AudioWorkletGlobalScope (new Function keeps global lookups fast)
var PROC_SRC = fs.readFileSync(path.join(ENGINE, 'worklets', 'classics-processor.js'), 'utf8');
function loadProcs(sr) {
  var reg = {};
  var AWP = function () { this.port = { onmessage: null }; };
  (new Function('sampleRate', 'registerProcessor', 'AudioWorkletProcessor', PROC_SRC))(sr || 44100, function (n, c) { reg[n] = c; }, AWP);
  return reg;
}
var PROCS = loadProcs(44100);
var MDL_FNV = 1295138594;   // the default HVT-D bass line (section 6): B3's 2026-12-10 change (delay-free default, circuit drive); was 3582143172

var FROZEN = {
  tb303: ['tune', 'wave', 'cutoff', 'resonance', 'envMod', 'decay', 'accent', 'slideTime', 'level', 'tuneError', 'filterModel'],   // tuneError: A3 (T2, 2026-11-27); filterModel: B3 (Operator Crew B1, 2026-12-09)
  modeld: ['tune', 'glide', 'glideOn', 'modMix', 'modAmount', 'oscMod', 'filterMod', 'osc1Range', 'osc1Wave', 'osc2Range', 'osc2Wave', 'osc2Detune',
           'osc3Range', 'osc3Wave', 'osc3Detune', 'osc3Keys', 'mixOsc1', 'mixOsc2', 'mixOsc3', 'mixNoise', 'noiseType', 'mixFeedback',
           'cutoff', 'emphasis', 'contour', 'keyTrack1', 'keyTrack2', 'fAttack', 'fDecay', 'fSustain', 'attack', 'decay', 'sustain',
           'decaySwitch', 'level', 'priority', 'pitchWheel', 'mixOsc1On', 'mixOsc2On', 'mixOsc3On', 'mixNoiseOn', 'mixFeedbackOn', 'a440', 'mainOn', 'filterModel'],   // the last eight: B3 for P2 (Studio Crew, 2026-12-10)
  juno: ['tune', 'bend', 'portamento', 'voiceMode', 'lfoRate', 'lfoDelay', 'lfoAuto', 'dcoLfo', 'pwm', 'pwmMode', 'pulse', 'saw', 'sub', 'noise', 'range',
         'hpf', 'cutoff', 'resonance', 'envAmt', 'vcfLfo', 'vcfKey', 'vcaMode', 'attack', 'decay', 'sustain', 'release', 'chorus', 'chorusNoise', 'level',
         'voiceTune', 'voiceCutoff', 'voiceEnv', 'driftTune', 'driftCutoff']   // the last five: A3 (T2, 2026-11-27)
};
var BASES = { manual: 1, paper: 1, source: 1, prior: 1 };

(async function main() {
  // ------------------------------------------------------------------ 1. module, types, specs
  console.log('1. module, types and specs');
  var sb = load(sandbox(false)), C = sb.Classics;
  ok(C && typeof C.create === 'function' && typeof C.has === 'function' && typeof C.types === 'function' && typeof C.spec === 'function', 'global Classics with create, has, types, spec');
  ok(JSON.stringify(C.types()) === '["tb303","modeld","juno"]' && C.has('tb303') && C.has('modeld') && C.has('juno') && !C.has('jx8p') && C.spec('nope') === null, 'types tb303, modeld, juno; has(); spec(unknown) null');
  ['tb303', 'modeld', 'juno'].forEach(function (t) {
    var s = C.spec(t), names = Object.keys(s);
    ok(JSON.stringify(names.slice().sort()) === JSON.stringify(FROZEN[t].slice().sort()), t + ' parameter names are exactly the frozen list (' + names.length + ')');
    var good = true;
    names.forEach(function (k) {
      var e = s[k];
      if (typeof e.value === 'string' || e.options) { if (!(e.options && e.options.indexOf(e.value) >= 0)) { good = false; console.log('   bad enum ' + t + '.' + k); } }
      else if (typeof e.value === 'boolean') { if (!(e.min === 0 && e.max === 1 && typeof e.unit === 'string')) { good = false; console.log('   bad switch ' + t + '.' + k); } }
      else if (!(typeof e.min === 'number' && typeof e.max === 'number' && e.min < e.max && e.value >= e.min && e.value <= e.max && typeof e.unit === 'string')) { good = false; console.log('   bad row ' + t + '.' + k); }
      if (!BASES[e.basis] || !e.label) { good = false; console.log('   no basis/label ' + t + '.' + k); }
    });
    ok(good, t + ' rows {min, max, value, unit} in range (enumerations with options), every row has a basis and a label');
    var desc = PROCS[C.processor(t)].parameterDescriptors.map(function (d) { return d.name; });
    ok(names.every(function (k) { return k === 'level' || C.values(t, k, s[k].value).every(function (pq) { return desc.indexOf(pq[0]) >= 0; }); }), t + ' every knob but level writes processor AudioParams (or is handled by the planner)');
    if (t === 'juno') ok([0, 1, 2, 3, 4, 5].every(function (v) { return ['pitch', 'gate', 'trig', 'glide'].every(function (k) { return desc.indexOf(k + v) >= 0; }); }), 'juno processor has pitch, gate, trig, glide for six voices');
    else ok(['pitch', 'gate', 'trig', 'slide', 'vel'].every(function (k) { return desc.indexOf(k) >= 0; }), t + ' processor has the event params pitch, gate, trig, slide, vel');
  });
  ok(C.spec('tb303').cutoff.min === 314 && C.spec('tb303').cutoff.max === 2394 && C.spec('tb303').decay.unit === 'ms' && C.spec('tb303').slideTime.value === 60, '303 ranges from P1 (cutoff 314-2394 Hz, decay ms, slide 60 ms)');
  var V = function (n, v) { return C.values('modeld', n, v); };
  ok(near(V('cutoff', 0)[0][1], 680 * 1.578, 0.01) && near(V('cutoff', -3)[0][1], 70 * 1.578, 0.01) && near(V('cutoff', 5)[0][1], 19000 * 1.578, 0.1) && near(V('cutoff', 0.5)[0][1], Math.sqrt(680 * 1485) * 1.578, 0.01), 'Model D cutoff marks map to the CA-72 corners (x 1.578, the singing ratio), log-linear between marks');
  ok(near(V('emphasis', 8)[0][1], 4.1, 1e-9) && near(V('emphasis', 5)[0][1], 2.05, 1e-9) && V('emphasis', 0)[0][1] === 0, 'emphasis marks map to k (mark 8 = 4.1, the onset)');
  ok(V('mixOsc1', 10)[0][1] === 1 && near(20 * Math.log10(V('mixOsc1', 4)[0][1]), -9.42, 1e-6) && V('mixOsc1', 0)[0][1] === 0, 'mixer volume law (0 dB at 10, -9.42 dB at 4, silent at 0)');
  ok(near(V('contour', 10)[0][1], 9.7, 1e-9) && near(V('contour', 5)[0][1], 9.7 * 0.489, 1e-9), 'contour amount in octaves (9.7 at 10)');
  var gl = V('glide', 5);
  ok(gl.length === 2 && gl[0][0] === 'glide' && near(gl[0][1], 29, 1e-6) && gl[1][0] === 'glideDown' && near(gl[1][1], 13, 1e-6), 'glide mark 5 = 29 oct/s up, 13 down');
  var la = V('attack', 6)[0][1], R = 9.3 / 5.28;
  ok(near(la * Math.log((R - 0.1) / (R - 0.9)), 0.457, 1e-6) && near(V('decay', 8.5)[0][1] * Math.log(1.8), 4.02, 1e-6) && near(V('sustain', 5)[0][1], Math.pow(0.5, 1.5), 1e-9), 'contour time laws: loudness attack 457 ms (10-90 %) at 6, decay 4.02 s (90-50 %) at 8.5, sustain (v/10)^1.5');
  var VJ = function (n, v) { return C.values('juno', n, v); };
  ok(near(VJ('cutoff', 0.5)[0][1], 7.8 * Math.pow(2, 100 / 12), 1e-6) && near(VJ('lfoRate', 0.5)[0][1], 3.39, 1e-9) && near(VJ('lfoRate', 0.625)[0][1], (3.39 + 11.49) / 2, 1e-9), 'juno cutoff (7.8 x 2^(200 s / 12)) and LFO rate table (linear between points)');
  ok(near(VJ('attack', 0.5)[0][1], 0.24, 1e-9) && near(VJ('decay', 1)[0][1], 19.783, 1e-9) && near(VJ('release', 0.25)[0][1], 0.096, 1e-9) && VJ('lfoDelay', 0.5).length === 2 && near(VJ('lfoDelay', 0.5)[1][1], 0.188, 1e-9), 'juno envelope and LFO delay tables (Juno-60 measurements)');
  ok(VJ('range', 16)[0][1] === 0.5 && VJ('range', 4)[0][1] === 2 && VJ('voiceMode', 'unison')[0][1] === 1 && VJ('pwmMode', 'env')[0][1] === 2 && VJ('pulse', true)[0][1] === 1 && near(VJ('envAmt', -0.5)[0][1], -6, 1e-9) && VJ('bend', 2).length === 0, 'juno selectors, switches, bipolar envAmt; bend and portamento stay on the main thread');
  ok(C.numeric('modeld', 'osc1Range', '8') === 3 && C.numeric('modeld', 'osc3Wave', 'revsaw') === 1 && C.numeric('modeld', 'osc1Wave', 'bogus') === 2 && C.numeric('tb303', 'wave', 'square') === 1, 'enumerations map to the processor indexes; unknown strings fall back to the default');

  // ------------------------------------------------------------------ 2. no AudioContext
  console.log('2. without an AudioContext');
  ['tb303', 'modeld', 'juno'].forEach(function (t) {
    var i = C.create(null, t), threw = false;
    try { i.trigger(0, { midi: 40, dur: 0.1, slide: true, accent: true }); i.set('level', 0.5); i.set('cutoff', 500); i.panic(); i.dispose(); } catch (e) { threw = true; }
    ok(!threw && i.params.level === 0.5 && i.out === null && i.engine === 'none', t + ' works without a context (silent, same API)');
  });
  var u = C.create(null, 'nope');
  ok(u.type === 'unknown' && sb._warns.some(function (w) { return /unknown instrument/.test(w); }), 'unknown type warns and gives a silent instrument');

  // ------------------------------------------------------------------ 3. Worklets on a context without audioWorklet
  console.log('3. Worklets without audioWorklet');
  var fctx = new RecCtx();
  var r = await sb.Worklets.load(fctx);
  ok(r === false && sb.Worklets.ready(fctx) === false && sb.Worklets.node(fctx, 'hvt-tb303') === null, 'load resolves false, ready false, node null');
  ok(sb.Worklets.load(fctx) === sb.Worklets.load(fctx), 'load is cached per context');
  ok(sb._warns.filter(function (w) { return /Worklets/.test(w); }).length === 1, 'the fallback is reported once in the console');
  var threwNull = false; try { await sb.Worklets.load(null); sb.Worklets.ready(null); sb.Worklets.node(null, 'x'); } catch (e) { threwNull = true; }
  ok(!threwNull, 'Worklets never throws on a null context');
  var fm = C.spec('tb303').filterModel;
  ok(fm && fm.value === 'draft' && JSON.stringify(fm.options) === '["draft","circuit"]' && fm.basis === 'source' && C.numeric('tb303', 'filterModel', 'circuit') === 1 && C.numeric('tb303', 'filterModel', 'draft') === 0,
     'B3: tb303 filterModel row, options draft / circuit, default draft (0), circuit writes 1');
  sb.Panels = {};
  var hidB = !('filterModel' in C.spec('tb303'));
  sb.Panels = { b3: true };
  var shownB = 'filterModel' in C.spec('tb303') && !('tuneError' in C.spec('tb303'));
  sb.Panels = { a3: true, b3: true };
  var bothB = 'filterModel' in C.spec('tb303') && 'tuneError' in C.spec('tb303');
  delete sb.Panels;
  ok(hidB && shownB && bothB, 'B3: on a page with panels.js the filterModel row is hidden until Panels.b3 === true (independent of Panels.a3)');

  // ------------------------------------------------------------------ 4. FALLBACK path on the fake context
  console.log('4. fallback path (fake context, plain nodes)');
  (function () {
    var ctx = new RecCtx(), i303 = C.create(ctx, 'tb303', { cutoff: 600 });
    ok(i303.engine === 'fallback' && i303.out && i303.params.cutoff === 600, 'tb303 builds the fallback on a context without worklets');
    ok(sb._warns.some(function (w) { return /fallback/.test(w) && /Classics/.test(w); }), 'Classics reports the fallback in the console');
    ok(i303.set('cutoff', 99999) && i303.params.cutoff === 2394 && i303.set('resonance', -1) && i303.params.resonance === 0 && i303.set('nope', 1) === false && i303.set('cutoff', 'x') === false, 'clamping and rejection');
    ok(i303.set('wave', 'square') && i303.params.wave === 'square', 'wave takes a string');
    ok(i303.set('filterModel', 'circuit') && i303.params.filterModel === 'circuit' && i303.set('filterModel', 'draft'), 'B3: the fallback takes filterModel (and ignores it: one filter on plain nodes)');
    i303.set('cutoff', 600);
    var st = 0.125, d = st * 0.95 - 0.01;
    i303.trigger(1, { midi: 36, dur: d, step: 0 });
    var osc1 = count(ctx, 'osc');
    i303.trigger(1 + st, { midi: 38, dur: d, step: 1, slide: true });
    var osc2 = count(ctx, 'osc');
    i303.trigger(1 + 2 * st, { midi: 48, dur: d, step: 2, accent: true });
    var osc3 = count(ctx, 'osc'), o3 = ctx.nodes.filter(function (n) { return n.type_ === 'osc'; })[osc2 - 1];
    ok(osc1 === 1 && osc2 === 2 && osc3 === 2, 'a note slid into keeps the running voice (no new oscillator): ' + [osc1, osc2, osc3]);
    ok(o3.frequency.calls.some(function (c) { return c[0] === 'setValueAtTime' && near(c[1], 130.81, 0.1) && near(c[2], 1 + 2 * st, 1e-9); }) &&
       o3.detune.calls.some(function (c) { return c[0] === 'setValueAtTime' && near(c[1], -1000, 1e-6) && near(c[2], 1 + 2 * st, 1e-9); }) &&
       o3.detune.calls.some(function (c) { return c[0] === 'setTargetAtTime' && c[1] === 0 && near(c[2], 1 + 2 * st, 1e-9) && near(c[3], 0.022, 1e-9); }),
       'B3 (wave 3): the fallback\'s slide is an RC in octaves from the present pitch (frequency steps to the new note, detune from -1000 ct to 0 with tau 22 ms at slideTime 60), as the worklet\'s and A2\'s slide.json');
    var g1 = ctx.nodes.filter(function (n) { return n.type_ === 'gain'; });
    ok(i303._live.length >= 2, 'notes are registered in _live (' + i303._live.length + ')');
    // accent: the accented note's level ramp and filter peak are higher (fresh instrument: two single notes)
    var c2 = new RecCtx(), j = C.create(c2, 'tb303', {});
    j.trigger(1, { midi: 36, dur: d, step: 0 }); j.trigger(1 + st, { midi: 36, dur: d, step: 1, accent: true });
    var gs = c2.nodes.filter(function (n) { return n.type_ === 'gain'; }).slice(2), bq = c2.nodes.filter(function (n) { return n.type_ === 'biquad'; });
    var lv = gs.map(function (g) { return g.gain.calls.filter(function (c) { return c[0] === 'linearRampToValueAtTime'; })[0][1]; });
    var fpk = [bq[0], bq[2]].map(function (b) { return b.frequency.calls[0][1]; });
    ok(lv[1] > lv[0] * 1.5 && fpk[1] > fpk[0], 'accent raises the level and the filter peak (' + lv.map(function (x) { return x.toFixed(3); }) + ' / ' + fpk.map(Math.round) + ')');
    j.panic();
    ok(j._live.length === 0, 'panic clears _live');
    c2.flush();
    ok(j._live.length === 0, '_live stays empty after the sources end');
    // a normal note's gate: half a step; the slid note holds to the next trigger
    var c3 = new RecCtx(), k3 = C.create(c3, 'tb303', {});
    k3.trigger(1, { midi: 36, dur: d, step: 0 }); k3.trigger(1 + st, { midi: 36, dur: d, step: 1 });
    var g3 = c3.nodes.filter(function (n) { return n.type_ === 'gain'; })[2];
    var rel = g3.gain.calls.filter(function (c) { return c[0] === 'setTargetAtTime' && c[1] === 0; })[0];
    ok(rel && near(rel[2], 1 + 3.5 / 6 * st, 1e-6), 'a one-step note is gated for 58.3 % of a step (release at ' + (rel && (rel[2] - 1).toFixed(4)) + ' s)');

    var md = C.create(ctx, 'modeld', { osc1Wave: 'square', osc3Range: 'lo' });
    ok(md.engine === 'fallback' && md.params.osc1Wave === 'square' && md.params.osc3Range === 'lo', 'modeld builds the fallback; enumerations stored');
    var n0 = count(ctx, 'osc');
    md.trigger(2, { midi: 48, dur: 0.3, step: 0 });
    var n1 = count(ctx, 'osc');
    md.trigger(2.2, { midi: 50, dur: 0.3, step: 1 });                 // overlaps the first note: legato
    var n2 = count(ctx, 'osc');
    md.trigger(3, { midi: 52, dur: 0.1, step: 2 });                   // after a gap: retrigger
    var n3 = count(ctx, 'osc');
    ok(n1 - n0 === 3 && n2 === n1 && n3 - n2 === 3, 'Model D: three oscillators per voice; an overlapping note is legato (no new voice), a gap retriggers');
    md.panic();
    ok(md._live.length === 0, 'Model D panic clears _live');
    // B3 (Studio Crew, 2026-12-10): the fallback takes P2's rows (wheel, rockers and main switch per note; no A-440 tone)
    var fc4 = new RecCtx(), mf = C.create(fc4, 'modeld', { pitchWheel: 1, mixOsc1On: 0, mixOsc2On: 1, mixOsc3On: 1, mixNoiseOn: 0, mixFeedbackOn: 0, a440: 1, mainOn: 1, osc2Detune: 0 }), thr = false;
    try { mf.trigger(1, { midi: 48, dur: 0.3, step: 0 }); mf.set('mainOn', 0); mf.set('pitchWheel', -1); mf.trigger(2, { midi: 48, dur: 0.3, step: 8 }); } catch (e) { thr = true; }
    var fo4 = fc4.nodes.filter(function (n) { return n.type_ === 'osc'; }), fg4 = fc4.nodes.filter(function (n) { return n.type_ === 'gain'; });
    var f1 = fo4[1].frequency.calls[0][1], f2 = fo4[4].frequency.calls[0][1];
    var amps = fg4.filter(function (g) { return g.gain.calls.some(function (c) { return c[0] === 'linearRampToValueAtTime'; }); }).map(function (g) { return g.gain.calls.filter(function (c) { return c[0] === 'linearRampToValueAtTime'; })[0][1]; });
    ok(!thr && mf.params.pitchWheel === -1 && mf.params.mainOn === 0 && near(f1, 440 * Math.pow(2, (55 - 69) / 12), 0.01) && near(f2, 440 * Math.pow(2, (41 - 69) / 12), 0.01),
       'fallback: the new rows are accepted; the wheel moves the oscillators +7 / -7 st (' + f1.toFixed(2) + ', ' + f2.toFixed(2) + ' Hz)');
    ok(amps.length === 2 && amps[0] > 0 && amps[1] === 0, 'fallback: mainOn 0 silences the next note (' + amps.map(function (a) { return a.toFixed(3); }).join(', ') + ')');
    var jc = new RecCtx(), ju = C.create(jc, 'juno');
    ok(ju.engine === 'fallback' && ju.params.saw === true && ju.params.range === 8 && ju.params.chorus === 1, 'juno builds the fallback; switches are booleans, range and chorus numbers');
    ok(ju.set('pulse', 1) && ju.params.pulse === true && ju.set('range', 16) && ju.params.range === 16 && ju.set('envAmt', -2) && ju.params.envAmt === -1, 'juno: booleans, selectors, envAmt clamps to -1..1');
    ju.trigger(1, { notes: [60, 64, 67], dur: 1 });
    var jo = count(jc, 'osc');
    ju.trigger(1.1, { notes: [62, 65, 69, 72], dur: 1 });
    ok(jo === 3 && count(jc, 'osc') === 7 && ju._plan.vo.filter(function (v) { return v.on >= 0; }).length === 6, 'a chord takes a voice per note; seven held notes use all six voice slots');
    var stolen = ju._plan.vo.filter(function (v) { return v.stolen; }).length;
    ok(stolen === 1 && ju._plan.vo[0].on === 1.1, 'the seventh note steals the oldest held voice (slot 0)');
    ju.panic();
    ok(ju._live.length === 0, 'juno panic clears _live');
    ok(bad.length === 0, 'no non-finite automation in the fallback (' + bad.slice(0, 3).join('; ') + ')');
  })();

  // ------------------------------------------------------------------ 5. worklet path with a stub AudioWorkletNode
  console.log('5. worklet path (stub AudioWorkletNode): the event planner');
  var sw = load(sandbox(true)), CW = sw.Classics, ctx = new WCtx();
  ok(CW.create(ctx, 'tb303').engine === 'fallback', 'before Worklets.load resolves, instruments use the fallback');
  var loaded = await sw.Worklets.load(ctx);
  ok(loaded === true && sw.Worklets.ready(ctx) && ctx.modules.length === 2 && /worklets\/classics-processor\.js$/.test(ctx.modules[0]) && /worklets\/fx-processor\.js$/.test(ctx.modules[1]), 'load adds engine/worklets/classics-processor.js and fx-processor.js once each; ready true');
  var t = CW.create(ctx, 'tb303', { cutoff: 700, wave: 'square' }), node = ctx.worklets[ctx.worklets.length - 1], W = {};
  node.parameters.forEach(function (p, k) { W[k] = p; });
  ok(t.engine === 'worklet' && node.name === 'hvt-tb303' && node.connections.indexOf(t.pre) >= 0, 'tb303 runs on one AudioWorkletNode connected to the instrument');
  ok(W.cutoff.value === 700 && W.wave.value === 1, 'initial knob values reach the AudioParams (enumerations as indexes)');
  var st = 0.125, d = st * 0.95 - 0.01, T0 = 1;
  t.trigger(T0, { midi: 36, dur: d, step: 0 });
  t.trigger(T0 + st, { midi: 40, dur: d, step: 1, slide: true });
  t.trigger(T0 + 2 * st, { midi: 48, dur: d, step: 2, accent: true });
  t.trigger(T0 + 3 * st, { midi: 36, dur: 3 * st * 0.95 - 0.01, step: 3 });
  ok(W.trig.at(T0) === 1 && W.trig.at(T0 + st) === 2 && W.trig.at(T0 + 2 * st) === 3 && W.trig.at(T0 + 3 * st) === 4, 'every note writes the next trig value at its time');
  ok(W.pitch.at(T0) === 36 && W.pitch.at(T0 + st) === 40 && W.pitch.at(T0 + 2 * st) === 48, 'pitch written at the note times');
  ok(W.gate.at(T0) === 1 && W.gate.at(T0 + 3.5 / 6 * st - 1e-4) === 1 && W.gate.at(T0 + 3.5 / 6 * st + 1e-4) === 0, 'a normal note is gated for 58.3 % of a step (P1 second pass)');
  ok(W.gate.at(T0 + st + 0.5 * st + 1e-3) === 1 && W.gate.at(T0 + 2 * st - 1e-4) === 1, 'a slide note holds its gate into the next note');
  ok(W.slide.at(T0 + st) === 0 && W.slide.at(T0 + 2 * st) === 1 && W.slide.at(T0 + 3 * st) === 0, 'the note after a slide is written legato (slide 1); the others 0');
  ok(W.acc.at(T0 + 2 * st) === 1 && W.acc.at(T0 + st) === 0 && W.acc.at(T0 + 3 * st) === 0, 'accent latched per note');
  ok(W.gate.at(T0 + 3 * st + (2 + 3.5 / 6) * st - 1e-3) === 1 && W.gate.at(T0 + 3 * st + (2 + 3.5 / 6) * st + 1e-3) === 0, 'a three-step tie holds its gate for 2.583 steps');
  // safety release: a slide with no following note
  var t2 = CW.create(ctx, 'tb303'), n2 = ctx.worklets[ctx.worklets.length - 1], W2 = {};
  n2.parameters.forEach(function (p, k) { W2[k] = p; });
  t2.trigger(1, { midi: 36, dur: d, step: 0 }); t2.trigger(1 + st, { midi: 36, dur: d, step: 1, slide: true });
  ok(W2.gate.at(1 + 3 * st - 1e-4) === 1 && W2.gate.at(1 + 3 * st + 1e-4) === 0, 'a slide with no next note releases two steps after it starts (P1 ruling)');
  // B3 (wave 3, 2026-12-09): B2's four requests (channel 19:38 EST), as the planner sees them. ev.next is the sequencer's
  // (D1's) field: the MIDI note of the step that will play next, null for a rest
  var t3 = CW.create(ctx, 'tb303'), n3 = ctx.worklets[ctx.worklets.length - 1], W3 = {}, G = 3.5 / 6;
  n3.parameters.forEach(function (p, k) { W3[k] = p; });
  t3.trigger(1, { midi: 36, dur: d, step: 0, slide: true, next: null });
  t3.trigger(1 + 2 * st, { midi: 40, dur: d, step: 2 });
  ok(W3.gate.at(1 + G * st - 1e-4) === 1 && W3.gate.at(1 + G * st + 1e-4) === 0 && W3.slide.at(1 + 2 * st) === 0, 'B3 (B2 request 1): a slide into a rest (ev.next null) is an ordinary note: the gate falls at 58.3 % of the step, the next note retriggers');
  t3.trigger(2, { midi: 36, dur: d, step: 8, slide: true, next: 43 }); t3.trigger(2 + st, { midi: 43, dur: d, step: 9 });
  ok(W3.gate.at(2 + G * st + 1e-3) === 1 && W3.gate.at(2 + st - 1e-4) === 1 && W3.slide.at(2 + st) === 1, 'B3: a slide with ev.next a pitch holds its gate and the next note is legato');
  t3.trigger(3, { midi: 36, dur: 2 * st * 0.95 - 0.01, step: 16, slide: true, next: 48 }); t3.trigger(3 + 2 * st, { midi: 48, dur: d, step: 18 });
  ok(W3.gate.at(3 + (1 + G) * st + 1e-3) === 1 && W3.gate.at(3 + 2 * st - 1e-4) === 1 && W3.pitch.at(3 + 1.5 * st) === 36 && W3.pitch.at(3 + 2 * st) === 48 && W3.slide.at(3 + 2 * st) === 1,
     'B3 (B2 request 2): slide, tie, note: the gate is held through the tie, the pitch moves (and glides) only at the end of the tied group');
  t3.trigger(4, { midi: 36, dur: 2 * st * 0.95 - 0.01, step: 24, slide: true, next: null });
  ok(W3.gate.at(4 + (1 + G) * st - 1e-4) === 1 && W3.gate.at(4 + (1 + G) * st + 1e-4) === 0, 'B3 (B2 request 2): slide, tie, rest: released at 58.3 % of the tie\'s last step');
  t3.trigger(5, { midi: 36, dur: d, step: 32, slide: true, next: 40 }); t3.trigger(5 + st, { midi: 40, dur: d, step: 33 });
  ok(W3.slide.at(5 + st) === 1 && W3.gate.at(5 + st - 1e-4) === 1, 'B3 (B2 request 3): a slide on the last step glides into the first step when the pattern repeats (the trigger at the loop start is legato)');
  t3.trigger(6, { midi: 36, dur: 3 * st * 0.95 - 0.01, step: 40, accent: true }); t3.trigger(6 + 4 * st, { midi: 36, dur: d, step: 44 });
  ok(W3.acc.at(6 + 2.5 * st) === 1 && W3.acc.at(6 + 3.5 * st) === 1 && W3.acc.at(6 + 4 * st) === 0, 'B3 (B2 request 4): an accent is latched through its tie and the rest after it, until the next (unaccented) note');
  // end to end (B3, 2026-12-10): the sequencer's ev.next (D1, sequencer.js nextNote) reaches plan303. One bar at 120 BPM:
  // step 0 slides into a rest, step 4 slides into step 5, step 15 slides across the loop point into step 0 (live loopAll)
  (function () {
    ['processors', 'songdoc', 'sequencer'].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(ENGINE, f + '.js'), 'utf8'), sw, { filename: f + '.js' }); });
    var t4 = CW.create(ctx, 'tb303'), n4 = ctx.worklets[ctx.worklets.length - 1], W4 = {}, seen = [], cells = [];
    n4.parameters.forEach(function (p, k) { W4[k] = p; });
    for (var c = 0; c < 16; c++) cells.push(null);
    cells[0] = { note: 36, len: 1, slide: true }; cells[4] = { note: 36, len: 1, slide: true }; cells[5] = { note: 43, len: 1 }; cells[15] = { note: 40, len: 1, slide: true };
    var spy = { trigger: function (tt, ev) { seen.push(ev); t4.trigger(tt, ev); }, out: null, set: function () {}, params: {} };
    var seq = sw.Sequencer.create(null);
    seq.bpm = 120; seq.addTrack('acid', { inst: spy, kind: 'melody', variants: { A: { bars: 1, cells: cells } } });
    seq.setArrangement([{ name: 'a', bars: 1, play: { acid: 'A' } }]);
    seq.scheduleAll(0, 1, 10);
    var s4 = seq.stepSec(), nx = seen.map(function (e) { return e.next; });
    ok(seen.length === 4 && nx[0] === null && nx[1] === 43 && nx[3] === null, 'B3 end to end: the sequencer writes ev.next (rest null, next pitch 43, null at the end of a render) [' + JSON.stringify(nx) + ']');
    ok(W4.gate.at(10 + G * s4 + 1e-4) === 0 && W4.slide.at(10 + 4 * s4) === 0 && W4.gate.at(10 + 4 * s4 + G * s4 + 1e-3) === 1 && W4.slide.at(10 + 5 * s4) === 1,
       'B3 end to end: a slide into a rest releases at 58.3 % of its step; a slide into a note holds and the next note is legato');
  })();
  // scheduled knob writes, locks
  t.set('cutoff', 900, { at: 5 });
  ok(W.cutoff.calls.some(function (c) { return c[0] === 'set' && c[1] === 900 && c[2] === 5; }), 'set(name, v, {at}) is a setValueAtTime at that time');
  t.set('resonance', 0.3);
  ok(W.resonance.calls.some(function (c) { return c[0] === 'target' && c[1] === 0.3; }), 'a live knob write glides (setTargetAtTime)');
  t.params.cutoff = 400;                                            // a lock, as the sequencer applies it around trigger()
  t.trigger(6, { midi: 36, dur: d, step: 40 });
  t.params.cutoff = 900;
  t.trigger(6 + st, { midi: 36, dur: d, step: 41 });
  ok(W.cutoff.at(6) === 400 && W.cutoff.at(6 + st) === 900, 'a parameter lock is written at its note and restored at the next');
  ok(t.set('wave', 'saw') && W.wave.calls.some(function (c) { return c[0] === 'set' && c[1] === 0; }), 'an enumeration write is an immediate step');
  // panic
  ok(t._live.length > 0, 'notes are in _live');
  ctx.currentTime = 6.05;
  t.panic();
  ok(t._live.length === 0 && W.gate.at(6.06) === 0 && W.gate.calls.some(function (c) { return c[0] === 'cancel' && c[1] === 6.05; }), 'panic clears _live, cancels pending gates and closes the gate now');
  ctx.currentTime = 0;
  t.dispose();
  ok(node.messages.indexOf('stop') >= 0 && node.connections.length === 0, 'dispose stops the processor and disconnects the node');

  // Juno: six voices, allocation, stealing, slide, portamento, unison
  var jn = CW.create(ctx, 'juno', { chorus: 2, pwmMode: 'manual' }), jnode = ctx.worklets[ctx.worklets.length - 1], JW = {};
  jnode.parameters.forEach(function (p, k) { JW[k] = p; });
  ok(jn.engine === 'worklet' && jnode.name === 'hvt-juno' && jnode.opts.outputChannelCount[0] === 2 && JW.chorus.value === 2 && JW.pwmMode.value === 1, 'juno runs on one stereo node; selectors as values');
  jn.trigger(1, { notes: [60, 64, 67], dur: 0.5, step: 0 });
  ok([0, 1, 2].every(function (v) { return JW['gate' + v].at(1.2) === 1 && JW['trig' + v].at(1) === 1; }) && JW.pitch0.at(1) === 60 && JW.pitch2.at(1) === 67 && JW.gate3.at(1.2) === 0, 'a chord gates one voice per note');
  ok(JW.gate0.at(1.49) === 1 && JW.gate0.at(1.51) === 0, 'each voice holds for dur');
  jn.trigger(1.2, { notes: [70, 72, 74], dur: 0.5, step: 2 });
  jn.trigger(1.3, { midi: 76, dur: 0.5, step: 3 });
  ok(JW.pitch3.at(1.2) === 70 && JW.pitch5.at(1.2) === 74 && JW.pitch0.at(1.3) === 76 && JW.trig0.at(1.3) === 2 && JW.gate0.at(1.45) === 1 && JW.gate0.at(1.81) === 0, 'the seventh note steals the oldest held voice; its old gate-off is cancelled');
  jn.trigger(3, { midi: 48, dur: 0.1, step: 16 });
  ok(JW.glide1.at(3) === 0 || JW.glide0.at(3) === 0, 'without portamento a note jumps (glide 0)');
  jn.trigger(3.125, { midi: 50, dur: 0.1, step: 17, slide: true });
  var sv = jn._plan.prev.slots[0];
  jn.trigger(3.25, { midi: 55, dur: 0.1, step: 18 });
  ok(JW['pitch' + sv].at(3.25) === 55 && JW['glide' + sv].at(3.25) >= 0.06, 'after a slide flag the next note reuses that voice and glides');
  jn.set('portamento', 0.5);
  jn.trigger(4, { midi: 60, dur: 0.1, step: 24 });
  var pv5 = jn._plan.prev.slots[0];
  ok(near(JW['glide' + pv5].at(4), 0.375, 1e-9), 'portamento 0.5 glides every note with tau 0.5^3 x 3 = 0.375 s');
  jn.set('voiceMode', 'unison');
  ok(JW.unison.calls.some(function (c) { return c[0] === 'set' && c[1] === 1; }), 'voiceMode unison writes the unison flag');
  jn.trigger(5, { midi: 40, dur: 0.2, step: 32 });
  ok([0, 1, 2, 3, 4, 5].every(function (v) { return JW['pitch' + v].at(5) === 40 && JW['gate' + v].at(5.1) === 1; }), 'unison puts all six voices on the note');
  jn.params.cutoff = 0.2; jn.trigger(6, { midi: 40, dur: 0.2, step: 40 }); jn.params.cutoff = jn._base.cutoff; jn.trigger(6.25, { midi: 40, dur: 0.2, step: 42 });
  ok(near(JW.cutoff.at(6), 7.8 * Math.pow(2, 0.2 * 200 / 12), 1e-6) && near(JW.cutoff.at(6.25), 7.8 * Math.pow(2, 0.6 * 200 / 12), 1e-6), 'a juno lock writes the mapped value at its note and restores it');
  ctx.currentTime = 6.3; jn.panic(); ctx.currentTime = 0;
  ok(jn._live.length === 0 && [0, 1, 2, 3, 4, 5].every(function (v) { return JW['gate' + v].at(6.31) === 0; }), 'juno panic closes every gate and clears _live');

  // Model D: single triggering, last-note priority, pitch return, slide
  ok(CW.spec('modeld').priority.value === 'low' && JSON.stringify(CW.spec('modeld').priority.options) === '["low","last"]' && CW.spec('modeld').priority.basis === 'source', 'modeld priority row: low (default, as the hardware) or last');
  var m = CW.create(ctx, 'modeld', { osc3Wave: 'revsaw', noiseType: 'pink', priority: 'last' }), mn = ctx.worklets[ctx.worklets.length - 1], M = {};
  mn.parameters.forEach(function (p, k) { M[k] = p; });
  ok(m.engine === 'worklet' && mn.name === 'hvt-modeld' && M.osc3Wave.value === 1 && M.noiseType.value === 1 && mn.opts.processorOptions.seed > 0, 'modeld runs on its node; enumerations as indexes; a fixed noise seed');
  ok(m.overload === 0 && typeof mn.port.onmessage === 'function' && (mn.port.onmessage({ data: { overload: 1 } }), m.overload === 1) && (mn.port.onmessage({ data: { overload: 0 } }), m.overload === 0),
     'B3 (for P2): inst.overload starts at 0 and follows the processor\'s {overload} messages');
  m.trigger(1, { midi: 48, dur: 0.5, step: 0 });
  m.trigger(1.25, { midi: 55, dur: 0.1, step: 2 });                  // inside the first note: legato, returns to 48 at 1.35
  m.trigger(2, { midi: 50, dur: 0.1, step: 8 });                     // after a gap: retrigger
  ok(M.slide.at(1) === 0 && M.slide.at(1.25) === 1 && M.slide.at(2) === 0, 'an overlapping note is legato (slide 1), a note after a gap retriggers (slide 0)');
  ok(M.pitch.at(1.3) === 55 && M.pitch.at(1.36) === 48, 'last-note priority: the newer note sounds, then the pitch returns to the held one');
  ok(M.gate.at(1.49) === 1 && M.gate.at(1.51) === 0 && M.gate.at(2.05) === 1 && M.gate.at(2.11) === 0, 'the gate falls when the last held note ends');
  ok(M.trig.at(1) === 1 && M.trig.at(1.25) === 2 && M.trig.at(2) === 3, 'trig counts every note');
  m.trigger(3, { midi: 48, dur: 0.1, step: 16, slide: true });
  m.trigger(3 + st, { midi: 52, dur: 0.1, step: 17 });
  ok(M.slide.at(3 + st) === 1 && M.gate.at(3 + st - 1e-3) === 1, 'ev.slide makes the next note legato with the gate held');
  m.panic();
  ok(m._live.length === 0, 'Model D panic clears _live');

  // Model D, priority 'low' (the default): overlapping note sets, the return to a held note, single triggering
  var lw = CW.create(ctx, 'modeld'), ln_ = ctx.worklets[ctx.worklets.length - 1], L = {};
  ln_.parameters.forEach(function (p, k) { L[k] = p; });
  ok(lw.params.priority === 'low', 'a new modeld plays lowest-note priority');
  lw.trigger(1, { midi: 48, dur: 1.0, step: 0 });                     // C3 held 1.0 .. 2.0
  lw.trigger(1.2, { midi: 55, dur: 0.3, step: 2 });                   // G3 over it: inaudible change
  ok(L.pitch.at(1.25) === 48 && L.slide.at(1.2) === 1 && L.trig.at(1.2) !== L.trig.at(1.1), 'a higher note over a held one: the lower keeps sounding, no retrigger (slide 1)');
  lw.trigger(1.4, { midi: 43, dur: 0.3, step: 4 });                   // G2 under both: it sounds, legato
  ok(L.pitch.at(1.45) === 43 && L.slide.at(1.4) === 1, 'a lower note takes over, legato');
  ok(L.pitch.at(1.71) === 48 && L.pitch.at(1.69) === 43, 'releasing the lowest returns to the next lowest still held (C3; G3 ended at 1.5)');
  ok(L.gate.at(1.99) === 1 && L.gate.at(2.01) === 0, 'the gate stays up while any note is held and falls with the last');
  lw.trigger(2.5, { midi: 60, dur: 0.6, step: 8 });                   // C4 held 2.5 .. 3.1
  lw.trigger(2.6, { midi: 52, dur: 0.3, step: 9 });                   // E3 2.6 .. 2.9
  lw.trigger(2.7, { midi: 57, dur: 0.6, step: 10 });                  // A3 2.7 .. 3.3
  ok(L.slide.at(2.5) === 0 && L.pitch.at(2.55) === 60 && L.pitch.at(2.65) === 52 && L.pitch.at(2.75) === 52 && L.pitch.at(2.95) === 57 && L.pitch.at(3.2) === 57, 'three overlapping notes: C4, then E3 (lowest), A3 over E3 changes nothing, E3 off returns to A3 (lowest of C4 and A3)');
  ok(L.gate.at(3.29) === 1 && L.gate.at(3.31) === 0 && L.slide.at(2.6) === 1 && L.slide.at(2.7) === 1, 'one trigger for the phrase; the gate falls at the last note off');
  lw.trigger(4, { notes: [55, 48, 52], dur: 0.2, step: 16 });         // a chord: one trigger, the lowest note
  ok(L.pitch.at(4.05) === 48 && L.slide.at(4) === 0, 'a chord event plays its lowest note on one trigger');
  // out of time order: a pattern note already scheduled at 5.1, an audition arrives for 5.0 (Host.audition at currentTime)
  lw.trigger(5.1, { midi: 50, dur: 0.1, step: 24 });
  lw.trigger(5.0, { midi: 45, dur: 0.25 });
  ok(L.pitch.at(5.02) === 45 && L.pitch.at(5.12) === 45 && L.pitch.at(5.22) === 45 && L.gate.at(5.24) === 1 && L.gate.at(5.26) === 0 && L.slide.at(5.0) === 0 && L.slide.at(5.1) === 1, 'an audition under a scheduled note: the audition (lower) sounds, the pattern note is merged legato, not cancelled');
  lw.trigger(6.1, { midi: 40, dur: 0.1, step: 32 });
  lw.trigger(6.0, { midi: 52, dur: 0.25 });
  ok(L.pitch.at(6.05) === 52 && L.pitch.at(6.15) === 40 && L.pitch.at(6.22) === 52 && L.slide.at(6.1) === 1 && L.trig.at(6.1) !== L.trig.at(6.05), 'an audition over a lower scheduled note: the pattern note still plays (legato), then the pitch returns to the held audition');
  lw.panic();
  ok(lw._live.length === 0 && lw._plan.notes.length === 0, 'panic clears the held-note list');
  ok(bad.length === 0, 'no non-finite automation (' + bad.slice(0, 3).join('; ') + ')');

  // ------------------------------------------------------------------ 6. the processors in Node
  console.log('6. processors (stubbed AudioWorkletGlobalScope)');
  function run(name, seconds, events, consts, popts) {
    var Pc = loadProcs(44100)[name], desc = Pc.parameterDescriptors, proc = new Pc({ processorOptions: popts || { seed: 22051 } });
    var N = Math.ceil(seconds * 44100), out = new Float32Array(N), outR = new Float32Array(N), cur = {}, evs = {}, prb = popts && popts.probe ? [0, 1, 2, 3].map(function () { return new Float32Array(N); }) : null;
    desc.forEach(function (dd) { cur[dd.name] = (consts && dd.name in consts) ? consts[dd.name] : dd.defaultValue; evs[dd.name] = ((events || {})[dd.name] || []).slice(); });
    for (var b = 0; b < N; b += 128) {
      var P = {}, o = new Float32Array(128), o2 = new Float32Array(128);
      desc.forEach(function (dd) {
        var e = evs[dd.name];
        if (!e.length || e[0][0] * 44100 >= b + 128 || dd.automationRate === 'k-rate') { while (dd.automationRate === 'k-rate' && e.length && e[0][0] * 44100 < b + 128) cur[dd.name] = e.shift()[1]; P[dd.name] = new Float32Array([cur[dd.name]]); return; }
        var a = new Float32Array(128);
        for (var q = 0; q < 128; q++) { while (e.length && e[0][0] * 44100 <= b + q) cur[dd.name] = e.shift()[1]; a[q] = cur[dd.name]; }
        P[dd.name] = a;
      });
      var pr = prb ? [0, 1, 2, 3].map(function () { return new Float32Array(128); }) : null;
      var alive = proc.process([], pr ? [[o, o2], pr] : [[o, o2]], P);
      out.set(o.subarray(0, Math.min(128, N - b)), b); outR.set(o2.subarray(0, Math.min(128, N - b)), b);
      if (pr) for (var c = 0; c < 4; c++) prb[c].set(pr[c].subarray(0, Math.min(128, N - b)), b);
    }
    out.alive = alive; out.proc = proc; out.R = outR; out.probe = prb;   // probe: cutoff Hz, oscillator Hz, VCA gain, accent wiper
    return out;
  }
  function peakOf(x, a, b) { var mm = 0; for (var q = a; q < b; q++) mm = Math.max(mm, Math.abs(x[q])); return mm; }
  var ev = { trig: [[0.1, 1], [0.225, 2]], gate: [[0.1, 1], [0.1625, 0], [0.225, 1], [0.2875, 0]], acc: [[0.225, 1]], pitch: [[0, 36]] };
  var a1 = run('hvt-tb303', 0.6, ev), a2 = run('hvt-tb303', 0.6, ev), same = true;
  for (var q = 0; q < a1.length; q++) if (a1[q] !== a2[q]) { same = false; break; }
  ok(a1.every(isFinite) && peakOf(a1, 0, 4410) === 0 && peakOf(a1, 4410, 9000) > 0.1, 'tb303 processor: silent before the first trig, sounds after it, finite');
  ok(same, 'tb303 processor output is identical on two runs');
  ok(peakOf(a1, 9922, 12600) > 1.8 * peakOf(a1, 4410, 9000), 'an accented note is louder (' + (peakOf(a1, 9922, 12600) / peakOf(a1, 4410, 9000)).toFixed(2) + 'x)');
  var mv = { trig: [[0.05, 1]], gate: [[0.05, 1], [0.4, 0]], pitch: [[0, 48]] };
  var b1 = run('hvt-modeld', 0.6, mv, { mixNoise: 0.4, noiseType: 1 }), b2 = run('hvt-modeld', 0.6, mv, { mixNoise: 0.4, noiseType: 1 }), same2 = true;
  for (q = 0; q < b1.length; q++) if (b1[q] !== b2[q]) { same2 = false; break; }
  ok(b1.every(isFinite) && peakOf(b1, 2205, 17000) > 0.05 && same2, 'modeld processor sounds, finite, identical on two runs (noise from a seeded generator)');
  var b3 = run('hvt-modeld', 0.6, mv, { decaySwitch: 0 });
  ok(peakOf(b3, 18500, 26460) < peakOf(b3, 2205, 17000) * 0.01 && peakOf(b1, 18500, 26460) > peakOf(b1, 2205, 17000) * 0.05, 'modeld: release 4 ms with the decay switch off, the decay time with it on');
  var s1 = run('hvt-modeld', 1.2, { trig: [[0.05, 1]], gate: [[0.05, 1]] }, { mixOsc1: 0, mixOsc2: 0, mixOsc3: 0, emphasis: 4.1, cutoff: 440, contour: 0, keyTrack1: 0, sustain: 1 });
  var s0 = run('hvt-modeld', 1.2, { trig: [[0.05, 1]], gate: [[0.05, 1]] }, { mixOsc1: 0, mixOsc2: 0, mixOsc3: 0, emphasis: 2.9, cutoff: 440, contour: 0, keyTrack1: 0, sustain: 1 });
  ok(peakOf(s1, 40000, 52000) > 0.05 && peakOf(s0, 40000, 52000) < 1e-4, 'the Model D ladder sings at k 4.1 (mark 8) with no source and is quiet at k 2.9 (mark 7)');
  var sl = run('hvt-tb303', 0.5, { trig: [[0.05, 1], [0.175, 2]], gate: [[0.05, 1], [0.4, 0]], slide: [[0.175, 1]], pitch: [[0, 36], [0.175, 48]] }, { cutoff: 2394, envMod: 0 });
  ok(sl.proc.freq > 130 && sl.proc.freq < 131.7, 'tb303 processor glides to the slid note (' + sl.proc.freq.toFixed(2) + ' Hz)');
  var x = run('hvt-tb303', 0.05, {}); x.proc.port.onmessage({ data: 'stop' });
  ok(x.proc.process([], [[new Float32Array(128)]], (function () { var P = {}; PROCS['hvt-tb303'].parameterDescriptors.forEach(function (dd) { P[dd.name] = new Float32Array([dd.defaultValue]); }); return P; })()) === false, "the 'stop' message ends the processor");

  // output level (coordinator, after the first verification): a hot default-ish patch peaks at or under 0.9
  var sd8 = 0.125, e8 = { trig: [], gate: [], pitch: [], acc: [] }, ln = [36, 36, 48, 36, 39, 36, 43, 48, 36, 36, 46, 36, 41, 36, 48, 51];
  for (q = 0; q < 32; q++) { var tq = 0.05 + q * sd8; e8.trig.push([tq, q + 1]); e8.pitch.push([tq, ln[q % 16]]); e8.acc.push([tq, [2, 5, 6, 10, 13, 14].indexOf(q % 16) >= 0 ? 1 : 0]); e8.gate.push([tq, 1], [tq + sd8 / 2, 0]); }
  var hot = run('hvt-tb303', 4.3, e8, { resonance: 0.8, envMod: 0.7, accent: 0.7 }), def3 = run('hvt-tb303', 4.3, e8, {});
  var dm = {}, sm = C.spec('modeld');
  Object.keys(sm).forEach(function (k) { if (k !== 'level') C.values('modeld', k, sm[k].value).forEach(function (pq) { dm[pq[0]] = pq[1]; }); });
  var mb = { trig: [], gate: [], pitch: [] }, bl8 = [36, 36, 43, 36, 39, 36, 41, 34];
  for (q = 0; q < 16; q++) { var tb = 0.05 + q * 0.25; mb.trig.push([tb, q + 1]); mb.pitch.push([tb, bl8[q % 8]]); mb.gate.push([tb, 1], [tb + 0.2275, 0]); }
  var mdl = run('hvt-modeld', 4.5, mb, dm);
  ok(peakOf(hot, 0, hot.length) <= 0.9 && peakOf(def3, 0, def3.length) <= 0.9 && peakOf(hot, 0, hot.length) > 0.5, 'tb303 output: resonance 0.8 / envMod 0.7 / accent 0.7 with six accents peaks ' + peakOf(hot, 0, hot.length).toFixed(3) + ', defaults with accents ' + peakOf(def3, 0, def3.length).toFixed(3) + ' (<= 0.9)');
  ok(peakOf(mdl, 0, mdl.length) <= 0.9 && peakOf(mdl, 0, mdl.length) > 0.5, 'modeld output: the default patch\'s eighth-note bass line peaks ' + peakOf(mdl, 0, mdl.length).toFixed(3) + ' (<= 0.9)');
  // B3 (Studio Crew, 2026-12-10): the HVT-D's ladder tiers in the filter-test mode (input in volts at the input pair, cutoff =
  // the single-stage corner fc, emphasis = k). tools/modeld-bench.js scores both against A6's SPICE tables; these rows hold
  // the properties that make the delay-free tier what it is
  (function () {
    function ftRun(tier, fc, k, n, input) {
      var Pc = PROCS['hvt-modeld'], proc = new Pc({ processorOptions: { seed: 22051, filterTest: true } }), P = {}, out = new Float32Array(n);
      Pc.parameterDescriptors.forEach(function (dd) { P[dd.name] = new Float32Array([dd.defaultValue]); });
      P.filterModel[0] = tier; P.cutoff[0] = fc; P.emphasis[0] = k;
      for (var b = 0; b < n; b += 128) { var o = new Float32Array(128), x = new Float32Array(128); for (var q = 0; q < 128 && b + q < n; q++) x[q] = input(b + q); proc.process([[x]], [[o]], P); out.set(o.subarray(0, Math.min(128, n - b)), b); }
      return out;
    }
    function gainAt(y, f) { var re = 0, im = 0; for (var i = 0; i < y.length; i++) { re += y[i] * Math.cos(2 * Math.PI * f * i / 44100); im -= y[i] * Math.sin(2 * Math.PI * f * i / 44100); } return Math.hypot(re, im); }
    var imp = function (i) { return i === 64 ? 1e-4 : 0; }, step = function (i) { return i >= 64 ? 1e-3 : 0; };
    var rel = [1000, 8000].map(function (fc) { var y = ftRun(1, fc, 0, 16384, imp); return gainAt(y, 0.4387 * fc) / gainAt(y, fc / 20); });
    ok(rel.every(function (r) { return near(20 * Math.log10(r), -3.01, 0.1); }), 'HVT-D delayfree: at k 0 the -3 dB point is 0.4387 fc at 1 and 8 kHz (four bilinear one-poles at fc): ' + rel.map(function (r) { return (20 * Math.log10(r)).toFixed(2); }).join(', ') + ' dB');
    var r0 = (function () { var y = ftRun(0, 8000, 0, 16384, imp); return 20 * Math.log10(gainAt(y, 0.4387 * 8000) / gainAt(y, 400)); })();
    ok(r0 > -2.5, 'HVT-D delayed (the engine before): at 8 kHz the one-sample loop delay moves the -3 dB point (' + r0.toFixed(2) + ' dB at 0.4387 fc)');
    var sing = function (tier, fc, k) { var y = ftRun(tier, fc, k, 44100, step), lo = Infinity, hi = -Infinity; for (var i = 35280; i < 44100; i++) { lo = Math.min(lo, y[i]); hi = Math.max(hi, y[i]); } return hi - lo; };
    var s39 = [250, 2000, 9000].map(function (fc) { return sing(1, fc, 3.9); }), s41 = [250, 2000, 9000].map(function (fc) { return sing(1, fc, 4.1); });
    ok(s39.every(function (v) { return v < 1e-3; }) && s41.every(function (v) { return v > 1e-3; }), 'HVT-D delayfree: stable at k 3.9 and sings at k 4.1 at 250, 2000 and 9000 Hz (p-p ' + s39.map(function (v) { return v.toExponential(1); }).join(' ') + ' / ' + s41.map(function (v) { return v.toFixed(3); }).join(' ') + ' V)');
    ok(sing(0, 9000, 3.5) > 0.01, 'HVT-D delayed (the engine before): sings at k 3.5 at 9 kHz, where a ladder needs k 4');
  })();
  // B3 (Studio Crew, 2026-12-10): P2's rows on the processor. At their defaults the default patch was bit-identical to the
  // engine before them (FNV 3582143172, sum of squares 12964.390967813852, computed with the 02:50 EST copy); the hash then
  // moved with the delay-free default and the circuit's drive (Changed behaviour in log-B3.md, Studio Crew), now MDL_FNV
  (function () {
    var fnv = function (x) { var u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength), h = 2166136261; for (var i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619) >>> 0; } return h; };
    ok(fnv(mdl) === MDL_FNV, 'modeld: the default patch renders the recorded hash (FNV ' + fnv(mdl) + ', expected ' + MDL_FNV + ')');
    ok(near(peakOf(mdl, 0, mdl.length), 0.846, 0.0085), 'modeld: P5\'s calibration kept: the default bass line peaks 0.846 within 1 % (' + peakOf(mdl, 0, mdl.length).toFixed(4) + ')');
    var drv = Number((PROC_SRC.match(/\n\s*drive:\s*([0-9.e-]+)/) || [])[1]), mV = drv * C.values('modeld', 'mixOsc1', 10)[0][1] * 0.0517 / 0.624 * 1000;
    ok(Math.abs(20 * Math.log10(mV / 13.072)) <= 1, 'modeld: one saw at mark 10 reaches the input pair at ' + mV.toFixed(2) + ' mV, A6\'s 13.07 mV (mixer.json) within 1 dB');
    ok(mdl.proc.ovSent === 0, 'modeld: the default patch does not light the overload lamp (the mixer at its circuit level)');
    ok(CW.spec('modeld').filterModel.value === 'delayfree' && PROCS['hvt-modeld'].parameterDescriptors.filter(function (dd) { return dd.name === 'filterModel'; })[0].defaultValue === 1,
       'modeld: the ladder tier defaults to delayfree in the spec and in the processor (a page that hides the row gets the same)');
    sw.Panels = { a3: true, b3: true };
    var hid = !('filterModel' in CW.spec('modeld')) && ('filterModel' in CW.spec('tb303')) && ('pitchWheel' in CW.spec('modeld'));
    sw.Panels.b3d = true;
    var shown = 'filterModel' in CW.spec('modeld');
    delete sw.Panels;
    ok(hid && shown, 'modeld filterModel is hidden on a page with panels until Panels.b3d is true (Panels.b3 alone shows only the 303\'s); P2\'s rows are not gated');
    var one = { mixOsc2: 0, mixOsc3: 0, cutoff: 8000, contour: 0, emphasis: 0, sustain: 1 }, ev1 = { trig: [[0.02, 1]], gate: [[0.02, 1]], pitch: [[0, 45]] };
    var b0 = run('hvt-modeld', 0.3, ev1, one), b7 = run('hvt-modeld', 0.3, ev1, Object.assign({ bend: 7 }, one));
    ok(near(b7.proc.dt1 / b0.proc.dt1, Math.pow(2, 7 / 12), 1e-6) && b7.proc.g === b0.proc.g, 'pitchWheel: bend 7 raises oscillator 1 by 7 st (' + (12 * Math.log2(b7.proc.dt1 / b0.proc.dt1)).toFixed(4) + ') and leaves the filter alone');
    ok(near(C.values('modeld', 'pitchWheel', 1)[0][1], 7, 1e-12) && C.values('modeld', 'pitchWheel', -1)[0][0] === 'bend' && near(C.values('modeld', 'pitchWheel', -1)[0][1], -7, 1e-12), 'pitchWheel -1..1 writes bend -7..7 st (RM p.80)');
    var m0 = run('hvt-modeld', 0.3, ev1, Object.assign({ mixOsc1On: 0 }, one));
    ok(peakOf(b0, 2205, 13000) > 0.1 && peakOf(m0, 2205, 13000) < 1e-3, 'mixOsc1On 0 mutes oscillator 1 (' + peakOf(m0, 2205, 13000).toExponential(2) + ' against ' + peakOf(b0, 2205, 13000).toFixed(3) + ')');
    var fbN = run('hvt-modeld', 0.3, ev1, Object.assign({ mixFeedback: 1, mixFeedbackOn: 0 }, one)), sameFb = true;
    for (var q = 0; q < b0.length; q++) if (fbN[q] !== b0[q]) { sameFb = false; break; }
    ok(sameFb, 'mixFeedbackOn 0 stops the feedback path: the output equals mixFeedback 0 sample for sample');
    var mo = run('hvt-modeld', 0.3, { trig: [[0.02, 1]], gate: [[0.02, 1]], pitch: [[0, 45]], mainOn: [[0.15, 0]] }, one);
    ok(peakOf(mo, 2205, 6000) > 0.1 && peakOf(mo, 0.15 * 44100 + 1400, 13000) < 1e-4, 'mainOn 0 mutes the output within 30 ms (5 ms smoothing)');
    var tn = run('hvt-modeld', 0.5, {}, { a440: 1 }), zc = 0;
    for (q = 0.1 * 44100; q < 0.5 * 44100; q++) if (tn[q - 1] < 0 && tn[q] >= 0) zc++;
    ok(zc >= 175 && zc <= 177 && near(peakOf(tn, 4410, 22050), 0.25, 0.002), 'a440: a 440 Hz tone (' + zc + ' upward crossings in 0.4 s) at 0.25 peak with no note playing');
    var tm = run('hvt-modeld', 0.5, {}, { a440: 1, mainOn: 0 });
    ok(peakOf(tm, 2205, 22050) < 1e-6, 'a440 sits before the main switch: silent with mainOn 0');
    var hot = { mixOsc1: 1, mixOsc2: 1, mixOsc3: 1, cutoff: 8000, contour: 0, emphasis: 0, sustain: 1 }, msg = [];
    var ho = run('hvt-modeld', 0.3, ev1, hot); ho.proc.port = ho.proc.port || {};
    ok(ho.proc.ovSent === 1, 'overload: three oscillators at 10 light the lamp');
    ok(b0.proc.ovSent === 0 && fnv(run('hvt-modeld', 0.05, {}, {})) === fnv(new Float32Array(Math.ceil(0.05 * 44100))), 'overload: one oscillator at 10 does not; an idle processor is silent');
  })();

  // B3 (Operator Crew B1, 2026-12-09): the second filter tier. filterModel 0 = draft (the filter above, unchanged), 1 = circuit
  function fnvOf(x) { var u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength), h = 2166136261; for (var i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619) >>> 0; } return h; }
  function ssOf(x) { var s = 0; for (var i = 0; i < x.length; i++) s += x[i] * x[i]; return s; }
  var e8s = { trig: e8.trig, gate: e8.gate, pitch: e8.pitch, acc: e8.acc, slide: [] };
  for (q = 0; q < 32; q++) e8s.slide.push([0.05 + q * sd8, [4, 8, 12].indexOf(q % 16) >= 0 ? 1 : 0]);
  var dr0 = run('hvt-tb303', 4.3, e8s, {}), dr1 = run('hvt-tb303', 4.3, e8s, { filterModel: 0 });
  // wave 3 (B3, 2026-12-09): the accent sweep changed (log-B3.md "Changed behaviour": on this pattern the difference is -25.5 dB
  // re the signal; the sum of squares was 1229.7142435146884, FNV 3592284978). The draft tier and filterModel 0 still agree.
  ok(fnvOf(dr0) === 77618970 && ssOf(dr0) === 1227.372647365165 && fnvOf(dr1) === 77618970,
     'B3: the draft tier (the default, and filterModel 0) on a 4.3 s accent/slide pattern: FNV ' + fnvOf(dr0) + ', sum of squares ' + ssOf(dr0) + ' (changed by wave 3\'s accent sweep only)');
  var c1 = run('hvt-tb303', 0.6, ev, { filterModel: 1 }), c2 = run('hvt-tb303', 0.6, ev, { filterModel: 1 }), sameC = true;
  for (q = 0; q < c1.length; q++) if (c1[q] !== c2[q]) { sameC = false; break; }
  ok(c1.every(isFinite) && peakOf(c1, 0, 4410) === 0 && peakOf(c1, 4410, 9000) > 0.05 && sameC, 'B3: the circuit tier is silent before the first trig, sounds after it, finite, identical on two runs');
  ok(peakOf(c1, 9922, 12600) > 1.8 * peakOf(c1, 4410, 9000), 'B3: on the circuit tier an accented note is louder (' + (peakOf(c1, 9922, 12600) / peakOf(c1, 4410, 9000)).toFixed(2) + 'x)');
  var chot = run('hvt-tb303', 4.3, e8, { resonance: 0.8, envMod: 0.7, accent: 0.7, filterModel: 1 }), cdef = run('hvt-tb303', 4.3, e8, { filterModel: 1 });
  var cr1 = run('hvt-tb303', 4.3, e8, { resonance: 1, envMod: 1, accent: 1, cutoff: 2394, wave: 1, filterModel: 1 });
  var rmsD = Math.sqrt(ssOf(def3) / def3.length), rmsC = Math.sqrt(ssOf(cdef) / cdef.length);
  console.log('  B3 levels: circuit hot peak ' + peakOf(chot, 0, chot.length).toFixed(3) + ', defaults peak ' + peakOf(cdef, 0, cdef.length).toFixed(3) + ' rms ' + rmsC.toFixed(4) + ' (draft rms ' + rmsD.toFixed(4) + ', hot peak ' + peakOf(hot, 0, hot.length).toFixed(3) + ', defaults peak ' + peakOf(def3, 0, def3.length).toFixed(3) + '), all knobs up peak ' + peakOf(cr1, 0, cr1.length).toFixed(3));
  ok(peakOf(chot, 0, chot.length) <= 0.9 && peakOf(cdef, 0, cdef.length) <= 0.9 && peakOf(chot, 0, chot.length) > 0.5, 'B3: circuit tier output, the hot patch peaks ' + peakOf(chot, 0, chot.length).toFixed(3) + ', the defaults ' + peakOf(cdef, 0, cdef.length).toFixed(3) + ' (<= 0.9)');
  ok(Math.abs(20 * Math.log10(rmsC / rmsD)) <= 3, 'B3: circuit tier level at the defaults within 3 dB of the draft (' + (20 * Math.log10(rmsC / rmsD)).toFixed(2) + ' dB rms)');
  ok(cr1.every(isFinite) && peakOf(cr1, Math.round(4.05 * 44100), cr1.length) < 1e-3, 'B3: circuit tier with resonance, envMod, accent and cutoff all at maximum stays finite and has no tail after the last gate (no self-oscillation, as in A2\'s SPICE deck)');
  var sw1 = run('hvt-tb303', 2.2, e8, { filterModel: 0, resonance: 0.9 }); // the tier switched every 0.3 s while notes play
  var swE = { filterModel: [] }; for (q = 1; q < 7; q++) swE.filterModel.push([q * 0.3, q % 2]);
  Object.keys(e8).forEach(function (kq) { swE[kq] = e8[kq]; });
  var sw2 = run('hvt-tb303', 2.2, swE, { resonance: 0.9 });
  ok(sw2.every(isFinite) && peakOf(sw2, 0, sw2.length) < 1.2 && peakOf(sw2, 0, sw2.length) > 0.05 && sw1.every(isFinite), 'B3: switching the tier every 0.3 s while notes play stays finite and bounded (peak ' + peakOf(sw2, 0, sw2.length).toFixed(3) + ')');
  // B3 (wave 3, 2026-12-09): the accent sweep against A2's accent-sweep.json (shape) and the circuit's routing (log-B3.md)
  var e0 = { trig: [], gate: [], pitch: [], acc: [], slide: [] };
  for (q = 0; q < 32; q++) { var t0q = 0.05 + q * sd8; e0.trig.push([t0q, q + 1]); e0.pitch.push([t0q, ln[q % 16]]); e0.acc.push([t0q, 0]); e0.gate.push([t0q, 1], [t0q + sd8 / 2, 0]); e0.slide.push([t0q, [4, 8, 12].indexOf(q % 16) >= 0 ? 1 : 0]); }
  var na0 = run('hvt-tb303', 4.3, e0, {}), na1 = run('hvt-tb303', 4.3, e0, { filterModel: 1 });
  ok(fnvOf(na0) === 3068591567 && fnvOf(na1) === 2338195226, 'B3 (wave 3): without accents both tiers are bit-identical to the engine before wave 3 (FNV ' + fnvOf(na0) + ', ' + fnvOf(na1) + ')');
  var accRun = function (consts, accs, nSteps, st2) {      // one note per step, pitch 36; accs: per-step accent flags; returns the probe
    var ea = { trig: [], gate: [], pitch: [[0, 36]], acc: [] }, sp = st2 || 0.125;
    for (var z = 0; z < nSteps; z++) { var tz = 0.02 + z * sp; ea.trig.push([tz, z + 1]); ea.gate.push([tz, 1], [tz + 0.583 * sp, 0]); ea.acc.push([tz, accs[z] ? 1 : 0]); }
    var r = run('hvt-tb303', 0.02 + (nSteps + 0.5) * sp, ea, consts, { probe: true }), pk = [];
    for (z = 0; z < nSteps; z++) { var a0 = Math.round((0.02 + z * sp) * 44100), a1 = Math.round((0.02 + (z + 1) * sp) * 44100), mw = 0, mf = 0; for (var y = a0; y < a1; y++) { mw = Math.max(mw, r.probe[3][y]); mf = Math.max(mf, r.probe[0][y]); } pk.push({ w: mw, fc: mf }); }
    return pk;
  };
  var lo4 = accRun({ cutoff: 400, envMod: 0, resonance: 0, accent: 1 }, [0, 1], 2), hi4 = accRun({ cutoff: 1600, envMod: 0, resonance: 0, accent: 1 }, [0, 1], 2);
  var rLo = lo4[1].fc / lo4[0].fc, rHi = hi4[1].fc / hi4[0].fc;
  ok(rLo > 1.2 && Math.abs(rHi / rLo - 1) < 0.01, 'B3 (wave 3): the accent sweep adds octaves (it enters the expo converter): the accented note\'s cutoff over the plain note\'s is the same at cutoff 400 and 1600 (' + rLo.toFixed(3) + ', ' + rHi.toFixed(3) + ')');
  var cal = accRun({ cutoff: 500, envMod: 0.5, resonance: 0, accent: 1 }, [0, 1], 2, 60 / 126 / 4);
  ok(Math.abs(cal[1].fc / 2485 - 1) < 0.01, 'B3 (wave 3): calibration kept: a single full accent at resonance 0, cutoff 500, envMod 0.5 peaks at ' + cal[1].fc.toFixed(0) + ' Hz (2485 before, within 1 %)');
  var k5 = accRun({ resonance: 0, accent: 0.5 }, [1], 1), k1 = accRun({ resonance: 0, accent: 1 }, [1], 1);
  ok(Math.abs((k5[0].w / k1[0].w) / 0.42 - 1) <= 0.1, 'B3 (wave 3): the accent knob law (VR7\'s source resistance and D24\'s drop): first wiper peak at knob 0.5 over knob 1 is ' + (k5[0].w / k1[0].w).toFixed(3) + ' (A2: 0.420, within 10 %)');
  var alt0 = accRun({ resonance: 0, accent: 1 }, [1, 0, 1], 3);
  ok(Math.abs((alt0[1].w / alt0[0].w) / 0.528 - 1) <= 0.1, 'B3 (wave 3): a plain step after an accent keeps ' + (alt0[1].w / alt0[0].w).toFixed(3) + ' of the first accent\'s wiper voltage at resonance 0 (A2: 0.528, within 10 %; the gang of VR4 is 50k)');
  var run4 = accRun({ resonance: 0, accent: 1 }, [1, 1, 1, 1, 1], 5);
  ok(run4[4].w / run4[0].w > 1.2 && run4[4].w / run4[0].w < 1.45, 'B3 (wave 3): consecutive accents build up: the fifth wiper peak is ' + (run4[4].w / run4[0].w).toFixed(3) + ' x the first at resonance 0 (A2: 1.319)');
  // B2 request 4 in the processor: an accent stays latched through a rest (no trigger) and ends at the next unaccented note
  var lat = run('hvt-tb303', 0.7, { trig: [[0.05, 1], [0.425, 2]], gate: [[0.05, 1], [0.123, 0], [0.425, 1], [0.5, 0]], acc: [[0.05, 1], [0.425, 0]], pitch: [[0, 36]] }, { accent: 0.8 }, { probe: true });
  var latOut = peakOf(lat, Math.round(0.2 * 44100), Math.round(0.42 * 44100));
  ok(latOut < 1e-6 && lat.proc.accentGain === 0, 'B3 (B2 request 4): no sound while the gate is low after an accented note (peak ' + latOut.toExponential(1) + '); the next, unaccented note clears the accent');

  // juno processor
  var je = { trig0: [[0.05, 1]], gate0: [[0.05, 1], [0.6, 0]], pitch0: [[0, 57]], trig1: [[0.05, 1]], gate1: [[0.05, 1], [0.6, 0]], pitch1: [[0, 61]] };
  var j0 = run('hvt-juno', 1, je, { chorus: 0 }), j1 = run('hvt-juno', 1, je, { chorus: 1 }), j1b = run('hvt-juno', 1, je, { chorus: 1 });
  var monoSame = true, stereoDiff = 0, same3 = true;
  for (q = 0; q < j0.length; q++) { if (j0[q] !== j0.R[q]) monoSame = false; stereoDiff = Math.max(stereoDiff, Math.abs(j1[q] - j1.R[q])); if (j1[q] !== j1b[q] || j1.R[q] !== j1b.R[q]) same3 = false; }
  ok(peakOf(j0, 2205, 26000) > 0.05 && j0.every(isFinite) && monoSame, 'juno with the chorus off: two voices sound, left equals right');
  ok(stereoDiff > 0.01 && same3, 'chorus I makes left and right differ (' + stereoDiff.toFixed(3) + '); two runs are identical');
  ok(peakOf(j0, 33000, 44100) < peakOf(j0, 2205, 26000) * 0.2, 'juno voices release after the gate');
  var jh = run('hvt-juno', 1, je, { chorus: 1, chorusNoise: 1 }), jh2 = run('hvt-juno', 1, je, { chorus: 1, chorusNoise: 1 }), sameH = true;
  for (q = 0; q < jh.length; q++) if (jh[q] !== jh2[q]) { sameH = false; break; }
  ok(sameH && peakOf(jh, 40000, 44100) > 0, 'chorusNoise adds hiss (deterministic, seeded)');
  // the bucket-brigade chorus (E1): silent with the hiss off, hiss at the default, none with the chorus off
  var sj = C.spec('juno').chorusNoise;
  ok(sj.value === 0.1 && sj.basis === 'prior' && /dB/.test(sj.label), 'chorusNoise default 0.1, basis prior, the label states its level in dB');
  var q0 = run('hvt-juno', 0.5, {}, { chorus: 1, chorusNoise: 0 }), qd = run('hvt-juno', 0.5, {}, { chorus: 2, chorusNoise: 0.1 }), qd2 = run('hvt-juno', 0.5, {}, { chorus: 2, chorusNoise: 0.1 }), qo = run('hvt-juno', 0.5, {}, { chorus: 0, chorusNoise: 1 });
  var rmsQ = function (x) { var s2 = 0; for (var z = 4410; z < x.length; z++) s2 += x[z] * x[z]; return Math.sqrt(s2 / (x.length - 4410)); }, sameQ = true;
  for (q = 0; q < qd.length; q++) if (qd[q] !== qd2[q] || qd.R[q] !== qd2.R[q]) { sameQ = false; break; }
  var hd = 20 * Math.log10(Math.max(rmsQ(qd), rmsQ(qd.R)));
  ok(peakOf(q0, 0, q0.length) === 0 && peakOf(q0.R, 0, q0.length) === 0 && peakOf(qo, 0, qo.length) === 0, 'no signal: the BBD lines are silent with chorusNoise 0, and there is no hiss with the chorus off');
  ok(sameQ && hd > -90 && hd < -70, 'hiss at the default is ' + hd.toFixed(1) + ' dBFS (between -90 and -70), identical on two runs');
  ok(j1.every(isFinite) && j1.R.every(isFinite) && peakOf(j1, 2205, 26000) < 1, 'the BBD chorus output is finite and under full scale');

  // ------------------------------------------------------------------ 6b. A2 and A3 (Selector Crew T2, 2026-11-27)
  console.log('6b. juno oversampling (A2), seeded variance and drift (A3), the 303 tuning error');
  function fftR(re, im) {
    var nn = re.length, ii, jj, kk, ll;
    for (ii = 1, jj = 0; ii < nn; ii++) { var bit = nn >> 1; for (; jj & bit; bit >>= 1) jj ^= bit; jj ^= bit; if (ii < jj) { var tt = re[ii]; re[ii] = re[jj]; re[jj] = tt; tt = im[ii]; im[ii] = im[jj]; im[jj] = tt; } }
    for (ll = 2; ll <= nn; ll <<= 1) {
      var ang = -2 * Math.PI / ll, wr = Math.cos(ang), wi = Math.sin(ang);
      for (ii = 0; ii < nn; ii += ll) { var cr = 1, ci = 0; for (kk = 0; kk < ll / 2; kk++) {
        var a = ii + kk, b = a + ll / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        var nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
    }
  }
  function bhSpec(xx, from, nn) {                                    // power spectrum, 4-term Blackman-Harris
    var re = new Float64Array(nn), im = new Float64Array(nn);
    for (var ii = 0; ii < nn; ii++) { var p = 2 * Math.PI * ii / (nn - 1); re[ii] = (xx[from + ii] || 0) * (0.35875 - 0.48829 * Math.cos(p) + 0.14128 * Math.cos(2 * p) - 0.01168 * Math.cos(3 * p)); }
    fftR(re, im);
    var pw = new Float64Array(nn / 2); for (ii = 0; ii < nn / 2; ii++) pw[ii] = re[ii] * re[ii] + im[ii] * im[ii];
    return pw;
  }
  // alias power over line power (dB), 20 Hz to 20 kHz: lines within 3 Hz of a multiple of g, aliases beyond 4 Hz (as juno-bench section 6)
  function aliasDb(xx, g) {
    var nn = 65536, pw = bhSpec(xx, 8820, nn), df = 44100 / nn, line = 0, al = 0;
    for (var ii = Math.ceil(20 / df); ii <= Math.floor(20000 / df); ii++) { var f = ii * df, d = Math.abs(f - g * Math.round(f / g)); if (d <= 3) line += pw[ii]; else if (d > 4) al += pw[ii]; }
    return 10 * Math.log10(al / line + 1e-30);
  }
  // the frequency of the strongest bin between lo and hi Hz, parabolic on log power
  function peakHz(xx, from, lo, hi) {
    var nn = 65536, pw = bhSpec(xx, from, nn), df = 44100 / nn, bi = Math.round(lo / df);
    for (var ii = Math.round(lo / df); ii <= Math.round(hi / df); ii++) if (pw[ii] > pw[bi]) bi = ii;
    var a = Math.log(pw[bi - 1]), b = Math.log(pw[bi]), c = Math.log(pw[bi + 1]);
    return (bi + 0.5 * (a - c) / (a - 2 * b + c)) * df;
  }
  var ZERO = { voiceTune: 0, voiceCutoff: 0, voiceEnv: 0, driftTune: 0, driftCutoff: 0 };
  function jc(o) { var r2 = { saw: 1, pulse: 0, cutoff: 1e6, resonance: 0, envAmt: 0, vcfKey: 0, attack: 0.0005, sustain: 1, chorus: 0, chorusNoise: 0 }, kq; for (kq in ZERO) r2[kq] = ZERO[kq]; for (kq in o) r2[kq] = o[kq]; return r2; }
  var one96 = { trig0: [[0.02, 1]], gate0: [[0.02, 1]], pitch0: [[0, 96]] };
  var f96 = 440 * Math.pow(2, 27 / 12), saw1 = run('hvt-juno', 1.75, one96, jc({}), { seed: 106, os: 1 }), saw4 = run('hvt-juno', 1.75, one96, jc({}), { seed: 106, os: 4 });
  var aS1 = aliasDb(saw1, f96), aS4 = aliasDb(saw4, f96);
  ok(saw4.proc.os === 4 && saw1.proc.os === 1 && run('hvt-juno', 0.01, {}, {}, { seed: 106 }).proc.os === 4, 'the juno voice loop runs at 4x by default (processorOptions.os 1 keeps the old loop)');
  ok(aS4 < -45 && aS4 < aS1 - 12, 'A2: saw at MIDI 96, alias power re the harmonics ' + aS1.toFixed(1) + ' dB at 1x, ' + aS4.toFixed(1) + ' dB at 4x (needs < -45 and 12 dB better)');
  var fl = f96 / 96, pwmC = jc({ saw: 0, pulse: 1, pwmMode: 0, pwm: 1, lfoRate: fl, lfoDelay: 0 });
  var pw1 = run('hvt-juno', 1.75, one96, pwmC, { seed: 106, os: 1 }), pw4 = run('hvt-juno', 1.75, one96, pwmC, { seed: 106, os: 4 });
  var aP1 = aliasDb(pw1, fl), aP4 = aliasDb(pw4, fl);
  ok(aP4 < -55 && aP4 < aP1 - 20, 'A2: bright PWM (duty 0.05 to 0.5 at ' + fl.toFixed(2) + ' Hz) at MIDI 96, alias power ' + aP1.toFixed(1) + ' dB at 1x, ' + aP4.toFixed(1) + ' dB at 4x (needs < -55 and 20 dB better)');
  var chA = { trig0: [[0.05, 1]], gate0: [[0.05, 1], [0.8, 0]], pitch0: [[0, 57]] }, dflt = {};
  ['pwm', 'resonance', 'envAmt', 'cutoff'].forEach(function (kq) { dflt[kq] = C.values('juno', kq, C.spec('juno')[kq].value)[0][1]; });
  var lo1 = run('hvt-juno', 1, chA, jc({ cutoff: dflt.cutoff, resonance: dflt.resonance, envAmt: dflt.envAmt, chorus: 0 }), { seed: 106, os: 1 });
  var lo4 = run('hvt-juno', 1, chA, jc({ cutoff: dflt.cutoff, resonance: dflt.resonance, envAmt: dflt.envAmt, chorus: 0 }), { seed: 106, os: 4 });
  var rmsR = function (xx, a, b) { var s2 = 0; for (var z = a; z < b; z++) s2 += xx[z] * xx[z]; return Math.sqrt(s2 / (b - a)); };
  var lvDb = 20 * Math.log10(rmsR(lo4, 4410, 33000) / rmsR(lo1, 4410, 33000));
  ok(Math.abs(lvDb) < 0.5, 'A2: a held A3 on the default filter keeps its level at 4x (' + lvDb.toFixed(2) + ' dB re 1x, needs within 0.5)');
  var q4 = run('hvt-juno', 0.5, {}, { chorus: 0 }, { seed: 106, os: 4 });
  ok(peakOf(q4, 0, q4.length) === 0, 'A2: with no notes the 4x path is exactly silent (the decimator sleeps)');

  // A3: seeds, deviates, bounds
  var SD = C.spec('juno');
  ok(['voiceTune', 'voiceCutoff', 'voiceEnv', 'driftTune', 'driftCutoff'].every(function (kq) { return SD[kq].basis === 'prior' && /3\.46/.test(SD[kq].label) && SD[kq].value > 0; }) && C.spec('tb303').tuneError.value === 0 && C.spec('tb303').tuneError.basis === 'prior',
     'A3 rows: juno voiceTune ' + SD.voiceTune.value + ' ct, voiceCutoff ' + SD.voiceCutoff.value + ' ct, voiceEnv ' + SD.voiceEnv.value + ' %, driftTune ' + SD.driftTune.value + ' ct, driftCutoff ' + SD.driftCutoff.value + ' ct (prior, each label states its bound); tb303 tuneError 0 by default');
  var dv = {}; Object.keys(SD).forEach(function (kq) { if (kq !== 'level') C.values('juno', kq, SD[kq].value).forEach(function (pq) { dv[pq[0]] = pq[1]; }); });
  dv.chorus = 1;
  var pad = { }, chord = [57, 60, 64, 69, 72, 76];
  chord.forEach(function (m, v) { pad['trig' + v] = [[0.05, 1]]; pad['gate' + v] = [[0.05, 1], [1.2, 0]]; pad['pitch' + v] = [[0, m]]; });
  var sA = run('hvt-juno', 1.5, pad, dv, { seed: 106, vseed: 7 }), sA2 = run('hvt-juno', 1.5, pad, dv, { seed: 106, vseed: 7 }), sB = run('hvt-juno', 1.5, pad, dv, { seed: 106, vseed: 8 });
  var idA = true, dAB = 0, rA = 0;
  for (q = 0; q < sA.length; q++) { if (sA[q] !== sA2[q] || sA.R[q] !== sA2.R[q]) idA = false; dAB = Math.max(dAB, Math.abs(sA[q] - sB[q])); rA = Math.max(rA, Math.abs(sA[q])); }
  ok(idA, 'A3: two renders of a six-note chord with the defaults and one seed are identical to the sample');
  var lvAB = 20 * Math.log10(rmsR(sB, 4410, 52000) / rmsR(sA, 4410, 52000));
  ok(dAB > 1e-3 && Math.abs(lvAB) < 1.5, 'A3: two seeds differ (largest sample difference ' + dAB.toFixed(4) + ' of peak ' + rA.toFixed(3) + ') at nearly the same level (' + lvAB.toFixed(2) + ' dB, needs within 1.5)');
  var zs = [], bound = true;
  [1, 2, 3, 7, 8, 1e6, 4294967295].forEach(function (sd) { var pz = run('hvt-juno', 0.01, {}, {}, { seed: 106, vseed: sd }).proc.z; pz.forEach(function (zz) { ['t', 'c', 'a', 'd', 'r'].forEach(function (kq) { zs.push(zz[kq]); if (!(Math.abs(zz[kq]) <= 3.4642)) bound = false; }); }); });
  var mz = zs.reduce(function (s2, v) { return s2 + v; }, 0) / zs.length, vz = zs.reduce(function (s2, v) { return s2 + (v - mz) * (v - mz); }, 0) / zs.length;
  ok(bound && Math.abs(mz) < 0.35 && vz > 0.5 && vz < 1.6, 'A3: the deviates are bounded by 3.46 and near unit spread (' + zs.length + ' values: mean ' + mz.toFixed(3) + ', variance ' + vz.toFixed(3) + ')');
  // the pitch offset through the DSP: one voice at A4, voiceTune 5 ct, two seeds; the measured difference is the predicted one
  var a4 = { trig0: [[0.02, 1]], gate0: [[0.02, 1]], pitch0: [[0, 69]] }, pA = run('hvt-juno', 1.8, a4, jc({ voiceTune: 5, cutoff: 2000 }), { seed: 106, vseed: 11 }), pB = run('hvt-juno', 1.8, a4, jc({ voiceTune: 5, cutoff: 2000 }), { seed: 106, vseed: 12 });
  var hA = peakHz(pA, 8820, 400, 480), hB = peakHz(pB, 8820, 400, 480), meas = 1200 * Math.log2(hA / hB), pred = 5 * (pA.proc.z[0].t - pB.proc.z[0].t);
  ok(Math.abs(meas - pred) < 0.3 && Math.abs(1200 * Math.log2(hA / 440) - 5 * pA.proc.z[0].t) < 0.5, 'A3: voiceTune 5 ct, two seeds: voice 0 at ' + hA.toFixed(3) + ' and ' + hB.toFixed(3) + ' Hz, ' + meas.toFixed(2) + ' ct apart, predicted ' + pred.toFixed(2) + ' (within 0.3)');
  // the envelope spread: the coefficients the voices use follow their deviates and stay within 1 +- 3.46 sd
  var eP = run('hvt-juno', 0.01, {}, jc({ voiceEnv: 0.2, attack: 0.5, decay: 1, release: 1 }), { seed: 106, vseed: 3 }).proc, envOk = true;
  for (var vv = 0; vv < 6; vv++) {
    var tA = -1 / (Math.log(eP.eco[3 * vv]) * 44100), sc = tA / 0.5;
    if (Math.abs(sc - Math.max(0.5, 1 + 0.2 * eP.z[vv].a)) > 1e-6 || Math.abs(sc - 1) > 0.2 * 3.4642 + 1e-9) envOk = false;
  }
  ok(envOk, 'A3: voiceEnv 20 %: each voice\'s attack time is 0.5 s x (1 + 0.2 z), within 1 +- 0.69');
  // drift: bounded, smooth, a function of song time (a processor started 10 s into the song agrees with one that ran there)
  var DRP = loadProcs(44100)['hvt-juno'], dA = new DRP({ processorOptions: { seed: 106, vseed: 5 } }), dB = new DRP({ processorOptions: { seed: 106, vseed: 5 } });
  var blk = function (pr, nb, off) { var P0 = {}; DRP.parameterDescriptors.forEach(function (dd) { P0[dd.name] = new Float32Array([dd.defaultValue]); }); P0.driftTune[0] = 1; P0.driftCutoff[0] = 100; P0.chorus[0] = 0; P0.songOff[0] = off;
    var o1 = new Float32Array(128), o2 = new Float32Array(128); for (var b = 0; b < nb; b++) pr.process([], [[o1, o2]], P0); };
  var nbD = Math.round(10 * 44100 / 128);
  var nb1 = Math.round(44100 / 128);
  blk(dA, nbD, 0); blk(dB, nb1, (nbD - nb1) * 128 / 44100);   // dB starts at song time 9 s and runs 1 s: both end at the same song time
  var dDiff = Math.abs(dA.drP - dB.drP); for (vv = 0; vv < 6; vv++) dDiff = Math.max(dDiff, Math.abs(dA.drC[vv] - dB.drC[vv]));
  var dMax = 0, dStep = 0, prev = null;
  var tt;
  var DA = (new Function('sampleRate', 'registerProcessor', 'AudioWorkletProcessor', PROC_SRC + '\n;return driftAt;'))(44100, function () {}, function () { this.port = {}; });
  for (tt = 0; tt < 400; tt += 0.01) { var dz = DA(5, 8, tt); dMax = Math.max(dMax, Math.abs(dz)); if (prev !== null) dStep = Math.max(dStep, Math.abs(dz - prev)); prev = dz; }
  ok(dDiff < 1e-3 && dMax <= 3.4642 && dStep < 0.01, 'A3: drift is a function of song time (a voice started at song 10 s agrees with one that ran 10 s: ' + dDiff.toExponential(1) + '), bounded (' + dMax.toFixed(2) + ' <= 3.46) and smooth (largest 10 ms step ' + dStep.toFixed(4) + ' sd)');

  // seeds and the song position reach the processor (stub worklet)
  var jS = CW.create(ctx, 'juno', { _seed: 4242 }), nS = ctx.worklets[ctx.worklets.length - 1], jD = CW.create(ctx, 'juno'), nD = ctx.worklets[ctx.worklets.length - 1], SW = {};
  nS.parameters.forEach(function (p, k) { SW[k] = p; });
  ok(nS.opts.processorOptions.vseed === 4242 && nS.opts.processorOptions.seed === 106 && nD.opts.processorOptions.vseed === 106 && !('os' in nD.opts.processorOptions), 'opts._seed reaches the juno as vseed (noise seed stays 106); without it vseed is 106; no os option unless a bench asks');
  ok(SW.voiceTune.value === 0.2 && SW.voiceEnv.value === 0.02 && SW.driftCutoff.value === 10, 'the A3 rows reach the processor (voiceEnv in percent becomes a fraction)');
  jS.trigger(2, { midi: 60, dur: 0.2, step: 32, songTime: 9.5 });
  jS.trigger(2.5, { midi: 62, dur: 0.2, step: 36 });
  ok(near(SW.songOff.at(2), 7.5, 1e-9) && near(SW.songOff.at(2.6), 7.5, 1e-9) && SW.songOff.calls.length === 1, 'ev.songTime writes songOff = songTime - t at the note (7.5); a note without it writes nothing');
  // the 303 key offsets (worklet stub and fallback)
  var tA303 = CW.create(ctx, 'tb303', { tuneError: 10, _seed: 1 }), nA = ctx.worklets[ctx.worklets.length - 1], tB303 = CW.create(ctx, 'tb303', { tuneError: 10, _seed: 2 }), nB = ctx.worklets[ctx.worklets.length - 1];
  var WA = {}, WB = {}; nA.parameters.forEach(function (p, k) { WA[k] = p; }); nB.parameters.forEach(function (p, k) { WB[k] = p; });
  var keys = [36, 38, 48, 36, 43, 60], offsA = [], offsB = [];
  keys.forEach(function (m, qq) { tA303.trigger(1 + qq * st, { midi: m, dur: d, step: qq }); tB303.trigger(1 + qq * st, { midi: m, dur: d, step: qq }); offsA.push(WA.pitch.at(1 + qq * st) - m); offsB.push(WB.pitch.at(1 + qq * st) - m); });
  ok(offsA.every(function (o) { return Math.abs(o) <= 0.3465; }) && offsB.every(function (o) { return Math.abs(o) <= 0.3465; }) && offsA[0] === offsA[3] && offsA[0] !== offsA[1] && offsA.some(function (o, qq) { return o !== offsB[qq]; }),
     'tb303 tuneError 10 ct: every key within 34.6 ct, a key keeps its offset (C2 twice: ' + (offsA[0] * 100).toFixed(2) + ' ct), keys differ, two seeds give two keyboards (' + offsA.map(function (o) { return (o * 100).toFixed(1); }).join(' ') + ' / ' + offsB.map(function (o) { return (o * 100).toFixed(1); }).join(' ') + ' ct)');
  var t0e = CW.create(ctx, 'tb303', { _seed: 1 }), n0e = ctx.worklets[ctx.worklets.length - 1], W0e = {}; n0e.parameters.forEach(function (p, k) { W0e[k] = p; });
  t0e.trigger(1, { midi: 37, dur: d, step: 0 });
  ok(W0e.pitch.at(1) === 37, 'tb303 tuneError 0 (the default): the pitch written is the key, exactly');
  var fc303 = new RecCtx(), fb303 = C.create(fc303, 'tb303', { tuneError: 10, _seed: 1 });
  fb303.trigger(1, { midi: 36, dur: d, step: 0 });
  var fo303 = fc303.nodes.filter(function (n) { return n.type_ === 'osc'; })[0], ff = fo303.frequency.calls[0][1];
  ok(near(1200 * Math.log2(ff / (440 * Math.pow(2, (36 - 69) / 12))), offsA[0] * 100, 0.01), 'the fallback 303 plays the same key offset (' + (1200 * Math.log2(ff / 65.406)).toFixed(2) + ' ct)');
  var fjc = new RecCtx(), fj = C.create(fjc, 'juno', { voiceTune: 5, _seed: 9 });
  fj.trigger(1, { midi: 69, dur: 0.5 });
  var fjo = fjc.nodes.filter(function (n) { return n.type_ === 'osc'; })[0], fjf = fjo.frequency.calls[0][1], zj = loadProcs(44100)['hvt-juno'];
  var zj0 = new zj({ processorOptions: { seed: 106, vseed: 9 } }).z[0].t;
  ok(fj.engine === 'fallback' && near(1200 * Math.log2(fjf / 440), 5 * zj0, 0.01), 'the fallback juno applies the same per-voice pitch offset as the worklet (' + (1200 * Math.log2(fjf / 440)).toFixed(2) + ' ct)');
  ok(bad.length === 0, 'no non-finite automation in the A3 writes');

  // ------------------------------------------------------------------ 7. hooks
  console.log('7. hooks');
  var sh = load(sandbox(false), ['core', 'synths', 'drums', 'worklets', 'classics', 'processors', 'songdoc', 'sequencer', 'song', 'host']);
  var viaSynths = sh.Synths.create(new RecCtx(), 'tb303');
  ok(viaSynths.type === 'tb303' && typeof viaSynths.trigger === 'function' && sh.Synths.create(null, 'modeld').type === 'modeld', 'Synths.create falls back to Classics for tb303 and modeld');
  ok(sh.Synths.types().indexOf('tb303') < 0, 'Synths.types() does not list the classics');
  ok(sh.Host.family('tb303') === 'bass' && sh.Host.family('modeld') === 'bass' && sh.Host.family('juno') === 'keys', 'Host.FAMILY: tb303 bass, modeld bass, juno keys');
  var host = sh.Host.create(), ed = host.editor();
  var cells = []; for (q = 0; q < 16; q++) cells.push({ note: 36 + (q % 4), acc: q === 2 || undefined, slide: q === 5 || undefined });
  ok(!!ed.addTrack({ name: 'acid', inst: 'tb303', kind: 'melody', params: { cutoff: 500 }, variants: { A: { bars: 1, cells: cells } } }), 'a tb303 track is added through the editor');
  ed.doc.sections.forEach(function (s) { ed.setPlay(s.name, 'acid', 'A'); });
  host.commit();
  var seq = host.engine(), seen = [];
  var orig = seq.tracks.acid.inst.trigger;
  seq.tracks.acid.inst.trigger = function (tt, e) { seen.push(e); return orig(tt, e); };
  seq.scheduleAll(0, 1, 0);
  ok(seen.length === 16 && seen[5].slide === true && seen[2].accent === true && seen[0].midi === 36, 'the sequencer hands the 303 midi, accent and slide (' + seen.length + ' notes)');

  // HVT-D note priority through Host.audition while a pattern plays (worklet stub; the sequencer writes notes ahead)
  var shw = load(sandbox(true), ['core', 'synths', 'drums', 'worklets', 'classics', 'processors', 'songdoc', 'sequencer', 'song', 'host']);
  var actx = new WCtx(), hostW = shw.Host.create({ context: actx });
  var okStart = await hostW.start();
  var edw = hostW.editor(), dcells = [];
  for (q = 0; q < 16; q++) dcells.push(q % 4 === 0 ? { note: 50 } : null);
  ok(okStart && !!edw.addTrack({ name: 'dbass', inst: 'modeld', kind: 'melody', variants: { A: { bars: 1, cells: dcells } } }), 'a modeld track on a started host (worklet stub context)');
  edw.doc.sections.forEach(function (s) { edw.setPlay(s.name, 'dbass', 'A'); });
  hostW.commit();
  var seqw = hostW.engine(), dtr = seqw.tracks.dbass, dnode = dtr && dtr.inst && dtr.inst._node, DW = {};
  if (dnode) dnode.parameters.forEach(function (p, k) { DW[k] = p; });
  ok(dtr && dtr.inst.engine === 'worklet' && dtr.inst.params.priority === 'low', 'the track instrument runs on the worklet with priority low');
  seqw.scheduleAll(0, 1, 0);
  var bpmS = 60 / (seqw.bpm || (seqw.params && seqw.params.bpm) || 120) / 4, firstOn = null;
  DW.trig.sets().forEach(function (e) { if (firstOn === null && e[0] > 0) firstOn = e[0]; });
  var pat2 = DW.trig.sets().filter(function (e) { return e[0] > 0; }).map(function (e) { return e[0]; });
  var tA = pat2[1] - 0.05;                                            // an audition 50 ms before the second pattern note
  actx.currentTime = tA;
  var auOk = hostW.audition('dbass', { midi: 38, dur: 0.25 });
  ok(auOk && DW.pitch.at(tA + 0.01) === 38 && DW.pitch.at(pat2[1] + 0.01) === 38 && DW.slide.at(pat2[1]) === 1 && DW.gate.at(tA + 0.24) === 1, 'Host.audition of a lower key while the pattern plays: it sounds, the pattern note under it is merged legato (' + pat2.slice(0, 3).map(function (x) { return x.toFixed(3); }) + ')');
  var tB = pat2[2] - 0.05; actx.currentTime = tB;
  hostW.audition('dbass', { midi: 62, dur: 0.2 });
  ok(DW.pitch.at(tB + 0.01) === 62 && DW.pitch.at(pat2[2] + 0.01) === 50 && DW.slide.at(pat2[2]) === 1, 'an audition above the pattern: the pattern note (lower) takes over legato at its time, nothing cancelled');
  ok(DW.trig.at(pat2[2]) !== DW.trig.at(tB) && DW.gate.at(pat2[2] + 0.05) === 1, 'the pattern note after the audition keeps its trigger and gate');
  hostW.dispose && hostW.dispose();

  console.log(fails ? 'FAILED: ' + fails + ' of ' + checks + ' checks failed' : 'OK: ' + checks + ' checks passed');
  process.exit(fails ? 1 : 0);
})().catch(function (e) { console.log('FAIL exception ' + (e && e.stack)); process.exit(1); });
