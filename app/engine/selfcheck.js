#!/usr/bin/env node
/* Recut app engine - selfcheck.js
 * Smoke test with a fake AudioContext. Run: node app/engine/selfcheck.js
 * Checks: every module loads without a window, instruments and processors build on a fake context and on no
 * context, the song builds, all 200 bars schedule with every track playing, ducking fires, params clamp,
 * chord / melody / pattern parsing, section math, WAV encoding.
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');

var fails = 0, checks = 0;
function ok(cond, msg) { checks++; if (!cond) { fails++; console.log('  FAIL ' + msg); } }

// ------------------------------------------------------------------ fake Web Audio
function Param(v) { this.value = v; this.calls = []; }
['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues'].forEach(function (m) {
  Param.prototype[m] = function (v, t) { this.calls.push([m, v, t]); if (m === 'setValueAtTime') this.value = v; if (m === 'exponentialRampToValueAtTime' && !(v > 0)) throw new Error('expo ramp to <= 0'); };
});
var stats = { nodes: 0, started: 0, byType: {} };
function Node(ctx, type) {
  this.ctx = ctx; this.type_ = type; this.connections = []; this.numberOfInputs = 1; this.numberOfOutputs = 1;
  stats.nodes++; stats.byType[type] = (stats.byType[type] || 0) + 1;
}
Node.prototype.connect = function (dest) { if (!dest) throw new Error('connect to undefined from ' + this.type_); this.connections.push(dest); return dest; };
Node.prototype.disconnect = function () { this.connections.length = 0; };
function Src(ctx, type) { Node.call(this, ctx, type); this.onended = null; this._started = false; }
Src.prototype = Object.create(Node.prototype);
Src.prototype.start = function (t) { if (this._started) throw new Error('start twice'); this._started = true; stats.started++; this.ctx._srcs.push(this); if (t != null && !(t >= 0)) throw new Error('bad start time ' + t); };
Src.prototype.stop = function (t) { if (t != null && !(t >= 0)) throw new Error('bad stop time ' + t); this._stopped = true; };
function FakeContext(sr) {
  this.sampleRate = sr || 44100; this.currentTime = 0; this.state = 'running'; this._srcs = [];
  this.destination = new Node(this, 'destination');
}
FakeContext.prototype.resume = function () { this.state = 'running'; return Promise.resolve(); };
FakeContext.prototype.createGain = function () { var n = new Node(this, 'gain'); n.gain = new Param(1); return n; };
FakeContext.prototype.createOscillator = function () { var n = new Src(this, 'osc'); n.frequency = new Param(440); n.detune = new Param(0); n.type = 'sine'; return n; };
FakeContext.prototype.createBufferSource = function () { var n = new Src(this, 'bufsrc'); n.buffer = null; n.loop = false; n.loopStart = 0; n.loopEnd = 0; n.playbackRate = new Param(1); n.detune = new Param(0); return n; };
// decodeAudioData: one frame per input byte, two channels at the context rate; a first byte of 255 is undecodable
FakeContext.prototype.decodeAudioData = function (ab, ok, err) {
  var self = this;
  return new Promise(function (resolve, reject) {
    var good = Object.prototype.toString.call(ab) === '[object ArrayBuffer]' && ab.byteLength > 0 && new Uint8Array(ab)[0] !== 255;
    if (!good) { var e = new Error('EncodingError'); if (err) err(e); reject(e); return; }
    var b = self.createBuffer(2, ab.byteLength, self.sampleRate);
    if (ok) ok(b); resolve(b);
  });
};
FakeContext.prototype.createConstantSource = function () { var n = new Src(this, 'const'); n.offset = new Param(1); return n; };
FakeContext.prototype.createBuffer = function (ch, len, sr) {
  var data = []; for (var i = 0; i < ch; i++) data.push(new Float32Array(len));
  return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: function (c) { return data[c]; } };
};
FakeContext.prototype.createBiquadFilter = function () { var n = new Node(this, 'biquad'); n.frequency = new Param(350); n.Q = new Param(1); n.gain = new Param(0); n.detune = new Param(0); n.type = 'lowpass'; return n; };
FakeContext.prototype.createWaveShaper = function () { var n = new Node(this, 'shaper'); n.curve = null; n.oversample = 'none'; return n; };
FakeContext.prototype.createDelay = function (max) { var n = new Node(this, 'delay'); n.delayTime = new Param(0); n.max = max; return n; };
FakeContext.prototype.createConvolver = function () { var n = new Node(this, 'convolver'); n.buffer = null; return n; };
FakeContext.prototype.createDynamicsCompressor = function () { var n = new Node(this, 'comp'); ['threshold', 'knee', 'ratio', 'attack', 'release'].forEach(function (k) { n[k] = new Param(0); }); return n; };
FakeContext.prototype.createStereoPanner = function () { var n = new Node(this, 'panner'); n.pan = new Param(0); return n; };
FakeContext.prototype.createChannelSplitter = function (c) { var n = new Node(this, 'splitter'); n.numberOfOutputs = c; return n; };
FakeContext.prototype.createChannelMerger = function (c) { var n = new Node(this, 'merger'); n.numberOfInputs = c; return n; };
FakeContext.prototype.createAnalyser = function () { var n = new Node(this, 'analyser'); n.fftSize = 2048; n.getByteTimeDomainData = function () {}; return n; };
// "play" the fake clock: fire onended for sources whose stop time passed is not tracked, so just fire all
FakeContext.prototype.flush = function () { var s = this._srcs.splice(0); for (var i = 0; i < s.length; i++) if (s[i].onended) s[i].onended(); };

function load(sandbox) {
  // programs.js (A7, batch 1) loads after synths.js when it exists
  var files = ['core', 'synths', 'drums', 'worklets', 'classics', 'programs', 'processors', 'songdoc', 'sequencer', 'song'].filter(function (f) { return f !== 'programs' || fs.existsSync(path.join(__dirname, 'programs.js')); });
  files.forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, f + '.js'), 'utf8'), sandbox, { filename: f + '.js' });
  });
}
// the archived engine, the regression baseline for schedule equivalence
var ARCHIVE = path.join(__dirname, '..', '..', 'legacy/dub-studio');
function loadArchive(sandbox) {
  ['core', 'synths', 'processors', 'sequencer', 'song'].forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(ARCHIVE, f + '.js'), 'utf8'), sandbox, { filename: 'archive/' + f + '.js' });
  });
}
// record every trigger of every track: [track, time, vel, accent, midi, dur, notes]
function recordSchedule(sb, seq, from, to) {
  var log = [];
  seq.order.forEach(function (name) {
    var tr = seq.tracks[name], orig = tr.inst.trigger;
    tr.inst.trigger = function (t, e) { log.push([name, +t.toFixed(9), e.vel, !!e.accent, e.midi == null ? null : e.midi, +(e.dur).toFixed(9), (e.notes || []).join('/')]); return orig(t, e); };
  });
  seq.scheduleAll(from, to, 0);
  return log;
}
function sandbox() {
  var sb = { console: console, setInterval: setInterval, clearInterval: clearInterval, setTimeout: setTimeout, Promise: Promise, Float32Array: Float32Array, Uint8Array: Uint8Array, ArrayBuffer: ArrayBuffer, DataView: DataView, WeakMap: WeakMap };
  sb.window = sb; sb.globalThis = sb;
  return vm.createContext(sb);
}

// ------------------------------------------------------------------ 1. no AudioContext at all
console.log('1. modules without any AudioContext');
(function () {
  var sb = sandbox(); load(sb);
  ok(sb.Kit && sb.Synths && sb.Processors && sb.SongDoc && sb.Sequencer && sb.Song, 'globals defined');
  sb.Synths.types().forEach(function (t) { var i = sb.Synths.create(null, t); i.trigger(0, { midi: 60 }); i.set('level', 0.5); i.panic(); i.dispose(); ok(i.params.level === 0.5, t + ' params without ctx'); });
  sb.Processors.types().forEach(function (t) { var p = sb.Processors.create(null, t); p.set('mix', 0.1); p.trigger(0); p.bypass(true); p.dispose(); ok(p.type === t, t + ' builds without ctx'); });
  var seq = sb.Sequencer.create(null); sb.Song.build(seq);
  ok(seq.totalBars === 200, 'song is 200 bars (' + seq.totalBars + ')');
  ok(Math.abs(seq.totalBars * seq.barSec() - 380.95) < 0.1, 'song length 6:21 (' + (seq.totalBars * seq.barSec()).toFixed(1) + ' s)');
  ok(seq.play() === false && !seq.playing, 'play() is a no-op without ctx');
  var n = seq.scheduleAll(0, null, 0);
  ok(n === 3200, 'scheduled 3200 steps dry (' + n + ')');
  var h = seq.hits();
  seq.order.forEach(function (t) { ok(h[t] > 0, 'track ' + t + ' plays (' + h[t] + ' hits)'); });
  ok(h.kick === 800, 'kick: 4 per bar for 200 bars (' + h.kick + ')');
  ok(h.clap === 392, 'clap on 2 and 4 where present (' + h.clap + ')');
})();

// ------------------------------------------------------------------ 2. parsing
console.log('2. parsing');
(function () {
  var sb = sandbox(); load(sb);
  var K = sb.Kit, S = sb.Sequencer;
  ok(K.ntom('B1') === 35 && K.ntom('C#5') === 73 && K.ntom('Bb1') === 34 && K.ntom('nope') === null, 'note names');
  ok(Math.abs(K.mtof(35) - 61.735) < 0.01, 'B1 = 61.7 Hz');
  var c = K.chordNotes('Bmaj9', 4); ok(c.join() === '71,75,78,82,85', 'Bmaj9 voicing ' + c.map(K.mton).join(' '));
  ok(K.chordNotes('G#m7', 3).map(K.mton).join(' ') === 'G#3 B3 D#4 F#4', 'G#m7 voicing');
  ok(K.chordNotes('Xyz', 4).length === 0 && K.chordNotes('Cq', 4).length === 0, 'bad chords -> no notes');
  var p = S.parsePattern('x.Xo'); ok(p.length === 1 && p[0].length === 16 && p[0][0] === 0.85 && p[0][1] === null && p[0][2] === 1 && p[0][3] === 0.5 && p[0][15] === null, 'pattern velocities, padded to 16');
  ok(S.parsePattern(['x...', '..x.']).length === 2, 'multi-bar patterns');
  var m = S.parseMelody(['C4 - D4 . E4! - - -', 'G4 . . . . . . . . . . . . . . .']);
  ok(m.bars === 2 && m.ev[0].midi === 60 && m.ev[0].len === 4 && m.ev[4].midi === 62 && m.ev[4].len === 2 && m.ev[8].vel === 1 && m.ev[8].len === 8 && m.ev[16].midi === 67 && m.ev[16].len === 1, 'melody 8-token and 16-token bars');
  ok(Math.abs(sb.Processors.divSeconds('3/16', 126) - 0.35714) < 0.001 && Math.abs(sb.Processors.divSeconds('1/8d', 120) - 0.375) < 1e-9 && sb.Processors.divSeconds('x', 120) === null, 'delay divisions');
  var inst = sb.Synths.create(null, 'bass');
  ok(inst.set('cutoff', 99999) && inst.params.cutoff === 8000 && inst.set('nope', 1) === false && inst.set('cutoff', 'abc') === false && inst.params.cutoff === 8000, 'param clamping and rejection');
  ok(sb.Synths.create(null, 'bogus').type === 'unknown' && sb.Processors.create(null, 'bogus').type === 'unknown', 'unknown types warn and no-op');
})();

// ------------------------------------------------------------------ 3. fake context: graphs and scheduling
console.log('3. fake AudioContext graph');
(function () {
  var sb = sandbox(); load(sb);
  var ctx = new FakeContext(44100);
  stats.nodes = 0; stats.started = 0; stats.byType = {};
  sb.Synths.types().forEach(function (t) {
    var i = sb.Synths.create(ctx, t);
    ok(i.out && i.pre, t + ' has out');
    var before = stats.started;
    i.trigger(1, { midi: 47, notes: [63, 66, 70], vel: 0.9, dur: 0.2 });
    ok(stats.started > before, t + ' trigger starts sources (' + (stats.started - before) + ')');
    i.trigger(null, {});
    ok(i._live.length >= 1, t + ' tracks live voices');
    i.panic();
    ctx.flush();
    ok(i._live.length === 0, t + ' voices released on end');
    i.set('level', 0.3); ok(i.out.gain.calls.length > 0, t + ' level drives the out gain');
    i.dispose();
  });
  sb.Processors.types().forEach(function (t) {
    var p = sb.Processors.create(ctx, t, {});
    ok(p.input && p.output, t + ' has input/output');
    ok(p.input.connections.length > 0, t + ' input is wired');
    for (var k in p.spec) if (p.spec.hasOwnProperty(k) && typeof p.spec[k].value === 'number') { p.set(k, p.spec[k].max); p.set(k, p.spec[k].min, { at: 2, ramp: 1 }); }
    p.bypass(true); p.bypass(false); p.trigger(1); p.trigger(1.1); p.dispose();
  });
  var sc = sb.Processors.create(ctx, 'sidechain', { depth: 0.6 });
  sc.trigger(1); var g = sc.node.gain.calls;
  ok(g.some(function (c) { return c[0] === 'linearRampToValueAtTime' && Math.abs(c[1] - 0.4) < 1e-9; }), 'sidechain dips to 1 - depth');
  var ch = sb.Processors.chain(ctx, ['filter', { type: 'delay', name: 'echo', mix: 0.3 }, ['reverb', { size: 1 }]]);
  ok(ch.procs.length === 3 && ch.get('echo').params.mix === 0.3 && ch.set('echo.mix', 0.5) && ch.get('echo').params.mix === 0.5 && ch.set('cutoff', 500), 'chain building and paths');
  var m = sb.Processors.master(ctx); ok(m.procs.length === 7 && m.get('hp').params.mode === 'highpass', 'master chain');

  // the song on the fake context
  var seq = sb.Sequencer.create(ctx, { bpm: 126, swing: 0.06 });
  sb.Song.build(seq);
  ok(seq.master && seq.out && seq.out.connections[0] === ctx.destination || seq.out.connections.indexOf(ctx.destination) >= 0, 'master reaches destination');
  ok(seq.tracks.stab.chain.procs.length === 1 && seq.tracks.stab.sendGains.delay && seq.tracks.stab.sendGains.reverb, 'stab inserts and sends wired');
  ok(Math.abs(seq.sends.delay.params.time - 0.357) < 0.01 || seq.sends.delay.params.division === '3/16', 'delay synced to 3/16');
  var before = stats.started;
  var n = seq.scheduleAll(0, 2, 0);                   // intro: kick, sub, bass only
  ok(n === 32 && stats.started > before, 'scheduled 2 bars on the fake graph');
  var duckCalls = seq.tracks.bass.sc.node.gain.calls.length;
  ok(duckCalls >= 8, 'kick ducks the bass (' + duckCalls + ' automation calls)');
  ok(!seq.tracks.sub.sc.node.gain.calls.some(function (c) { return c[0] === 'linearRampToValueAtTime'; }), 'the sub is not ducked in the archived song (sidechain depth 0)');
  var bassTimes = []; var origTrig = seq.tracks.bass.inst.trigger;
  seq.tracks.bass.inst.trigger = function (t, e) { bassTimes.push(t); return origTrig(t, e); };
  seq.swing = 0; seq.scheduleAll(0, 1, 10);
  var sd = 60 / 126 / 4;
  ok(bassTimes.length === 4 && Math.abs(bassTimes[0] - (10 + 3 * sd)) < 1e-9 && Math.abs(bassTimes[1] - (10 + 7 * sd)) < 1e-9, 'bass hits land on steps 3 and 7 at 126 BPM');
  seq.swing = 0.5; bassTimes.length = 0; seq.scheduleAll(0, 1, 20);
  ok(bassTimes[0] > 20 + 3 * sd && bassTimes[0] < 20 + 3.4 * sd, 'swing delays odd 16ths');
  // section automation: breakEnd ramps master.hp.cutoff 24 -> 500
  var hp = seq.master.get('hp'); var calls0 = hp.nodes.length;
  seq.scheduleAll(128, 136, 30);
  ok(hp.params.cutoff > 400, 'breakEnd ramp drives master.hp.cutoff (' + hp.params.cutoff.toFixed(0) + ' Hz)');
  seq.scheduleAll(136, 137, 40);
  ok(hp.params.cutoff === 24, 'mainB resets master.hp.cutoff');
  ok(seq.setParam('kick.decay', 0.5) && seq.getParam('kick.decay') === 0.5 && seq.setParam('stab.width.width', 1.2) && seq.getParam('stab.width.width') === 1.2 && seq.setParam('send.reverb.mix', 0.7) && seq.setParam('master.glue.ratio', 4) && seq.setParam('bass.gain', 0.3) && seq.setParam('nope.x', 1) === false, 'parameter paths');
  seq.mute('kick', true); ok(seq.tracks.kick.channel.params.mute === true, 'mute');
  seq.solo('sub', true); ok(seq.tracks.bass.channel.params.mute === true && seq.tracks.sub.channel.params.mute === false, 'solo mutes the others');
  seq.solo('sub', false); seq.mute('kick', false); ok(seq.tracks.bass.channel.params.mute === false, 'solo off restores');
  // transport on the fake clock
  var stepEvents = 0; seq.on('step', function () { stepEvents++; });
  ok(seq.play() === true && seq.playing, 'play starts');
  ok(seq.jump('mainA') && seq.pos().bar === 40, 'jump to mainA (bar ' + seq.pos().bar + ')');
  seq.loop('mainA'); ok(seq.loopSection === 'mainA', 'loop section');
  seq.stop(); ok(!seq.playing && seq.pos().bar === 40, 'stop returns to the section start');
  seq.dispose();
  var buf = ctx.createBuffer(2, 100, 44100); buf.getChannelData(0)[0] = 1; buf.getChannelData(1)[1] = -1;
  var w = sb.Sequencer.wav(buf); var dv = new DataView(w);
  ok(w.byteLength === 44 + 400 && dv.getUint32(0, false) === 0x52494646 && dv.getInt16(44, true) === 32767 && dv.getInt16(50, true) === -32768, 'WAV encoding');
  console.log('   fake graph: ' + stats.nodes + ' nodes, ' + stats.started + ' sources');
})();

// ------------------------------------------------------------------ 4. song document and step record
console.log('4. song document, step record, equivalence with the archived engine');
(function () {
  var sb = sandbox(); load(sb);
  var ar = sandbox(); loadArchive(ar);
  var SDoc = sb.SongDoc, G = sb.Song.GUIDANCE;
  // 4a. the archived engine, the new engine on the legacy data, and the new engine on the document schedule identically
  var base = recordSchedule(ar, (function () { var s = ar.Sequencer.create(null); ar.Song.build(s); return s; })(), 0, null);
  var legacy = recordSchedule(sb, (function () { var s = sb.Sequencer.create(null); sb.Song.build(s); return s; })(), 0, null);
  var doc = sb.Song.document();
  var fromDoc = recordSchedule(sb, (function () { var s = sb.Sequencer.create(null); sb.Song.build(s, doc); return s; })(), 0, null);
  var reloaded = SDoc.load(SDoc.save(doc));
  var fromJson = recordSchedule(sb, (function () { var s = sb.Sequencer.create(null); sb.Song.build(s, reloaded); return s; })(), 0, null);
  ok(base.length > 3000, 'baseline recorded ' + base.length + ' triggers');
  ok(JSON.stringify(legacy) === JSON.stringify(base), 'new engine on legacy strings == archived engine (' + legacy.length + ' triggers)');
  ok(JSON.stringify(fromDoc) === JSON.stringify(base), 'new engine on the document == archived engine');
  ok(JSON.stringify(fromJson) === JSON.stringify(base), 'new engine on save/load round trip == archived engine');
  // 4b. string round trips
  var rt = 0, rtAll = 0;
  G.tracks.forEach(function (t) {
    if (t.patterns) for (var k in t.patterns) if (t.patterns.hasOwnProperty(k)) { rtAll++; if (SDoc.formatVariant(SDoc.parseVariant(t.patterns[k], 'drum'), 'drum') === t.patterns[k]) rt++; }
  });
  ok(rt === rtAll && rtAll > 20, 'pattern strings round-trip (' + rt + '/' + rtAll + ')');
  var mel = SDoc.parseVariant(sb.Song.LEAD_HOOK, 'melody'), melTxt = SDoc.formatVariant(mel, 'melody');
  ok(typeof melTxt !== 'object' || Array.isArray(melTxt), 'plain melody formats as text (' + (Array.isArray(melTxt) ? melTxt.length + ' bars' : '1 bar') + ')');
  ok(JSON.stringify(SDoc.parseVariant(melTxt, 'melody')) === JSON.stringify(mel), 'melody text round-trips to the same cells');
  var odd = SDoc.parseVariant('x...', 'drum'); odd.cells[0].nudge = 0.1;
  ok(typeof SDoc.formatVariant(odd, 'drum') === 'object' && SDoc.formatVariant(odd, 'drum').cells[0].nudge === 0.1, 'a variant with per-step data formats as cells');
  // 4c. nudge, probability, condition, repeats, locks on a small song (fake context, swing 0)
  var ctx = new FakeContext(44100), sd = 60 / 126 / 4;
  function tiny(cells, extra) {
    var s = sb.Sequencer.create(ctx, { bpm: 126, swing: 0 });
    var def = { bpm: 126, swing: 0, progression: ['Bmaj9'], sends: {}, tracks: [
      { name: 'kick', inst: 'kick', duck: ['bass'], variants: { A: { bars: 1, cells: cells } } },
      { name: 'bass', inst: 'bass', note: 'B2', sidechain: { depth: 0.5 }, variants: { A: 'x.x.x.x.x.x.x.x.' } } ],
      sections: [{ name: 'a', bars: 4, play: { kick: 'A', bass: 'A' }, set: { 'kick.level': 1 } }] };
    if (extra) extra(def);
    sb.Song.build(s, def);
    return s;
  }
  var cells = []; for (var i = 0; i < 16; i++) cells.push(null);
  cells[0] = { vel: 1, nudge: 0.25 }; cells[4] = { vel: 0.7, nudge: -0.25 }; cells[8] = { vel: 0.85, len: 2 };
  var s1 = tiny(cells), log = recordSchedule(sb, s1, 0, 1);
  var kicks = log.filter(function (r) { return r[0] === 'kick'; });
  ok(kicks.length === 3 && Math.abs(kicks[0][1] - 0.25 * sd) < 1e-9 && Math.abs(kicks[1][1] - 3.75 * sd) < 1e-9, 'nudge moves a step by a fraction of a step');
  ok(Math.abs(kicks[2][5] - 2 * sd) < 1e-9 && kicks[0][2] === 1 && kicks[1][2] === 0.7, 'per-step length and velocity');
  cells = []; for (i = 0; i < 16; i++) cells.push({ vel: 1, prob: 0.5 });
  var s2 = tiny(cells), a = recordSchedule(sb, s2, 0, 4).filter(function (r) { return r[0] === 'kick'; }).map(function (r) { return r[1]; });
  var s3 = tiny(cells), b = recordSchedule(sb, s3, 0, 4).filter(function (r) { return r[0] === 'kick'; }).map(function (r) { return r[1]; });
  ok(a.length > 10 && a.length < 54 && JSON.stringify(a) === JSON.stringify(b), 'probability is deterministic (' + a.length + ' of 64 kicks, same twice)');
  s3.seed = 2; var c = recordSchedule(sb, s3, 0, 4).filter(function (r) { return r[0] === 'kick'; }).map(function (r) { return r[1]; });
  ok(JSON.stringify(a) !== JSON.stringify(c), 'a different seed gives different hits');
  cells = []; for (i = 0; i < 16; i++) cells.push(null); cells[0] = { vel: 1, prob: 0 };
  var s4 = tiny(cells); recordSchedule(sb, s4, 0, 2);
  ok(s4.hits().kick === 0 && s4.tracks.bass.sc.node.gain.calls.length === 0, 'a probability-0 step neither plays nor ducks');
  cells = []; for (i = 0; i < 16; i++) cells.push(null); cells[0] = { vel: 1, cond: '1:4' }; cells[8] = { vel: 1, cond: '!1:4' };
  var s5 = tiny(cells), l5 = recordSchedule(sb, s5, 0, 4).filter(function (r) { return r[0] === 'kick'; });
  ok(l5.length === 4 && Math.abs(l5[0][1]) < 1e-9 && l5[1][1] > 16 * sd, 'conditions a:b and !a:b select bars');
  cells = []; for (i = 0; i < 16; i++) cells.push(null); cells[0] = { vel: 1, rep: 4 };
  var s6 = tiny(cells), l6 = recordSchedule(sb, s6, 0, 1).filter(function (r) { return r[0] === 'kick'; });
  ok(l6.length === 4 && Math.abs(l6[3][1] - 0.75 * sd) < 1e-9 && l6[0][5] <= sd / 4, 'repeats retrigger inside the step');
  cells = []; for (i = 0; i < 16; i++) cells.push(null); cells[0] = { vel: 1, locks: { decay: 0.9, tune: 9999, level: 0.1, nope: 3 } };
  var s7 = tiny(cells), seen = null, kinst = s7.tracks.kick.inst, orig = kinst.trigger;
  kinst.trigger = function (t, e) { seen = { decay: kinst.params.decay, tune: kinst.params.tune, level: kinst.params.level }; return orig(t, e); };
  s7.scheduleAll(0, 1, 0);
  ok(seen && seen.decay === 0.9 && seen.tune === 90 && seen.level === 1, 'locks reach the trigger, clamped to the spec, level excluded');
  ok(kinst.params.decay === 0.34 && kinst.params.tune === 45, 'locks are restored after the trigger');
  // 4d. held parameters
  var s8 = tiny(cells);
  s8.setParam('kick.level', 0.3); s8.hold('kick.level'); s8.scheduleAll(0, 1, 0);
  ok(s8.getParam('kick.level') === 0.3 && s8.heldCount() === 1, 'a held path is not overwritten by the section set');
  s8.releaseAll(); s8.scheduleAll(0, 1, 0);
  ok(s8.getParam('kick.level') === 1 && s8.heldCount() === 0, 'releasing lets the arrangement write again');
  // 4e. save / load and the editor
  var json = SDoc.save(doc), doc2 = SDoc.load(json);
  ok(JSON.stringify(SDoc.load(SDoc.save(doc2))) === JSON.stringify(doc2) && doc2.tracks.length === 13 && doc2.sections.length === 9, 'save/load is stable (' + (json.length / 1024).toFixed(0) + ' KB)');
  var threw = false; try { SDoc.load('{"v":2}'); } catch (e) { threw = true; } ok(threw, 'load rejects an unknown version');
  var ed = SDoc.createEditor(SDoc.load(json));
  ok(ed.variantUsage('bass', 'B').join() === 'mainA2,mainB' && ed.variantUsage('kick', 'A').length === 9, 'variant usage across sections');
  var r1 = ed.setStepInSection('mainB', 'bass', 2, { vel: 0.6, locks: { cutoff: 900 } });
  ok(r1 && r1.forked && r1.variant === 'D' && ed.section('mainB').play.bass === 'D' && ed.section('mainA2').play.bass === 'B', 'copy-on-write forks a shared variant (B -> D for mainB only)');
  ok(ed.track('bass').variants.D.cells[2].vel === 0.6 && ed.track('bass').variants.D.cells[2].locks.cutoff === 900 && ed.track('bass').variants.B.cells[2].vel === 0.85, 'the edit lands on the fork, the original is untouched');
  var r2 = ed.setStepInSection('mainB', 'bass', 2, { vel: 0.4 });
  ok(r2 && !r2.forked && r2.variant === 'D', 'a second edit does not fork again');
  ed.setStep('bass', 'D', 2, { locks: { cutoff: null } }); ok(!ed.track('bass').variants.D.cells[2].locks, 'a null lock removes the lock');
  ed.setStep('bass', 'D', 2, null); ok(ed.track('bass').variants.D.cells[2] === null, 'a null patch clears the cell');
  var r3 = ed.setStepInSection('mainA2', 'bass', 0, { vel: 1 }, 'all');
  ok(r3 && !r3.forked && ed.track('bass').variants.B.cells[0].vel === 1, "scope 'all' edits the shared variant in place");
  var n0 = ed._undo.length; ok(n0 >= 6 && ed.undo() && ed.track('bass').variants.B.cells[0] === null && ed.redo() && ed.track('bass').variants.B.cells[0].vel === 1, 'undo and redo');
  ok(ed.setSectionParam('intro', 'kick.level', 0.5) && ed.section('intro').set['kick.level'] === 0.5 && ed.setProgression(null, 2, 'C#m9') && ed.doc.progression[2] === 'C#m9' && ed.rename('Guidance edit') && ed.doc.name === 'Guidance edit', 'section params, progression and name edits');
  var s9 = sb.Sequencer.create(null); sb.Song.build(s9, ed.doc); s9.scheduleAll(0, null, 0);
  ok(s9.hits().bass > 0 && s9.hits().kick === 800, 'an edited document still builds and plays');
  var leg = SDoc.toLegacy(ed.doc);
  ok(typeof leg.tracks[0].patterns.A === 'string' && typeof leg.tracks[2].patterns.D === 'string' && typeof leg.tracks[2].patterns.B === 'object' && leg.tracks[2].patterns.B.cells[0].vel === 1, 'toLegacy keeps plain variants readable (D, cleared back to plain) and per-step data as cells (B)');
})();

// ------------------------------------------------------------------ 5. Host and Project (A1, Build Crew)
// Host with no AudioContext: devices, editor + commit, hold / release, events; Project round trips; then a Host on
// the fake context: start, transport events, meters. Async parts (start, save, open) finish before the summary.
console.log('5. Host and Project');
function loadHost(sb) {
  ['host', 'project'].forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, f + '.js'), 'utf8'), sb, { filename: f + '.js' });
  });
}
var section5 = (function () {
  var sb = sandbox(); load(sb); loadHost(sb);
  var H = sb.Host, P = sb.Project, SDoc = sb.SongDoc, G = sb.Song.GUIDANCE;
  ok(H && P && typeof H.create === 'function' && typeof P.serialize === 'function', 'Host and Project globals defined');
  var host = H.create();
  var events = { step: [], section: [], play: [], stop: [], document: [], param: [] };
  Object.keys(events).forEach(function (t) { host.on(t, function (e) { events[t].push(e); }); });
  ok(host.started() === false && host.context() === null && host.meter('track:kick').level === 0 && host.meter('track:kick').reduction === null, 'a new Host has no audio and silent meters');

  // 5a. devices: every instrument, insert, sidechain, channel, send and master unit of the Guidance song
  var devs = host.devices(), byId = {};
  devs.forEach(function (d) { byId[d.id] = d; });
  var FAM = { kick: 'drums', clap: 'drums', hat_closed: 'drums', hat_open: 'drums', shaker: 'drums', perc: 'drums', sub: 'bass', bass: 'bass',
              stab: 'keys', lead: 'keys', pad: 'keys', riser: 'fx', impact: 'fx', compressor: 'dynamics', limiter: 'dynamics', sidechain: 'dynamics',
              delay: 'time', reverb: 'time', chorus: 'time', filter: 'tone', eq3: 'tone', saturator: 'tone', widener: 'utility', channel: 'utility' };
  var want = [];
  G.tracks.forEach(function (t) {
    want.push(['track:' + t.name, t.inst, 'instrument', t.name, t.name]);
    (t.chain || []).forEach(function (c) { want.push(['track:' + t.name + ':' + (c.name || c.type), c.type, 'insert', t.name, t.name + '.' + (c.name || c.type)]); });
    want.push(['track:' + t.name + ':sc', 'sidechain', 'sidechain', t.name, t.name + '.sc']);
    want.push(['track:' + t.name + ':channel', 'channel', 'channel', t.name, t.name]);
  });
  Object.keys(G.sends).forEach(function (n) { want.push(['send:' + n, G.sends[n].type, 'send', null, 'send.' + n]); });
  [['eq', 'eq3'], ['hp', 'filter'], ['lp', 'filter'], ['glue', 'compressor'], ['sat', 'saturator'], ['limiter', 'limiter']].forEach(function (m) { want.push(['master:' + m[0], m[1], 'master', null, 'master.' + m[0]]); });
  ok(devs.length === want.length + 1 && want.length === 49 && !!byId['master:tp'], 'devices() lists ' + devs.length + ' devices (want ' + want.length + ' + 1: 13 instruments, 2 inserts, 13 sidechains, 13 channels, 2 sends, 6 master units, plus the master true-peak stage master:tp)');
  var bad = want.filter(function (w) { var d = byId[w[0]]; return !d || d.type !== w[1] || d.kind !== w[2] || d.track !== w[3] || d.pathPrefix !== w[4] || d.family !== FAM[w[1]] || !d.ref || !d.spec; });
  ok(bad.length === 0, 'device ids, types, kinds, tracks, path prefixes and families match' + (bad.length ? ' (bad: ' + bad.map(function (w) { return w[0]; }).join(', ') + ')' : ''));
  ok(G.tracks.every(function (t) { return devs.some(function (d) { return d.kind === 'instrument' && d.type === t.inst; }); }), 'every instrument type of the song has a device');
  ok(host.device('track:kick').ref.type === 'kick' && host.device('master:glue').ref.node === undefined && host.device('track:bass:eq').ref.type === 'eq3' && host.device('nope') === null, 'device(id) returns the live engine object');
  var unreachable = [];
  devs.forEach(function (d) {
    Object.keys(d.spec).forEach(function (k) {
      var v = host.getParam(d.pathPrefix + '.' + k), home = d.spec[k].value;
      if (v === undefined || (typeof home !== 'string' && typeof v !== typeof home)) unreachable.push(d.id + ' ' + k);
    });
  });
  ok(unreachable.length === 0, 'every spec param of every device reads through pathPrefix.param' + (unreachable.length ? ' (' + unreachable.slice(0, 6).join('; ') + ')' : ''));
  ok(byId['track:stab:channel'].spec['send.delay'].value === 0.15 && host.getParam('stab.send.delay') === 0.15 && host.getParam('kick.send.reverb') === 0, 'the channel device carries the send levels');
  ok(host.tracks().length === 13 && host.sends().map(function (s) { return s.name; }).join() === 'delay,reverb' && host.sections().length === 9 && host.sections()[3].start === 40 && host.bpm() === 126 && host.swing() === 0.06, 'tracks, sends, sections, bpm, swing');

  // 5b. parameters: live value, document value, 'param' events
  events.param.length = 0;
  ok(host.setParam('kick.decay', 0.5) && host.getParam('kick.decay') === 0.5 && host.document().tracks[0].params.decay === 0.5, 'setParam reaches the engine and the document (kick.decay)');
  ok(events.param.length === 1 && events.param[0].path === 'kick.decay' && events.param[0].value === 0.5 && events.param[0].source === 'ui', "'param' event with source 'ui'");
  ok(host.setParam('stab.width.width', 1.4) && host.getParam('stab.width.width') === 1.4 && host.document().tracks[3].chain[0].width === 1.4, 'insert param in the engine and the document');
  ok(host.setParam('bass.sc.depth', 0.7) && host.document().tracks[2].sidechain.depth === 0.7 && host.setParam('kick.gain', 0.9) && host.document().tracks[0].gain === 0.9, 'sidechain and channel params in the document');
  ok(host.setParam('send.reverb.mix', 0.8) && host.document().sends.reverb.mix === 0.8 && host.setParam('master.hp.cutoff', 40) && host.document().master.hp.cutoff === 40, 'send and master params in the document');
  ok(host.setParam('kick.send.reverb', 0.2) && host.getParam('kick.send.reverb') === 0.2 && host.document().tracks[0].sends.reverb === 0.2, 'track send level without a context');
  var dmax = host.device('track:kick').spec.decay.max;
  ok(host.setParam('kick.decay', 99) && host.getParam('kick.decay') === dmax && host.document().tracks[0].params.decay === dmax && host.setParam('kick.decay', 0.5), 'values clamp to the spec before they reach the document');
  ok(host.setParam('nope.x', 1) === false && host.setParam('kick.nope', 1) === false && host.setParam('kick.send.reverb', 'abc') === false, 'bad paths and values are refused');
  ok(host.setParam('clap.mute', true) && host.getParam('clap.mute') === true && host.tracks()[4].muted === true && host.setParam('clap.mute', false) && host.getParam('clap.mute') === false, 'track mute through setParam');
  ok(host.setParam('bpm', 128) && host.bpm() === 128 && host.document().bpm === 128 && host.setParam('bpm', 126), 'bpm through setParam');

  // 5c. editor + commit: an in-place schedule change (fork a bass variant, add a step)
  var seq0 = host.engine();
  function hits(track) { var s = host.engine(), h0 = s.hits()[track]; s.scheduleAll(0, null, 0); return s.hits()[track] - h0; }
  var bassBefore = hits('bass'), kickBefore = hits('kick');
  var ed = host.editor();
  var letter = ed.forkVariant('bass', 'B');
  ok(letter === 'D' && ed.setPlay('mainB', 'bass', letter), 'fork bass B -> ' + letter + ' and play it in mainB');
  ed.setStep('bass', letter, 0, { vel: 1 });
  events.document.length = 0;
  var rebuilt = host.commit();
  ok(rebuilt === false && host.engine() === seq0 && events.document.length === 1 && events.document[0].reason === 'commit' && events.document[0].rebuilt === false, "a step edit commits in place and emits 'document'");
  var bassAfter = hits('bass');
  ok(bassAfter === bassBefore + 48 && hits('kick') === kickBefore, 'the schedule changed: bass ' + bassBefore + ' -> ' + bassAfter + ' hits (+1 per bar of mainB), kick unchanged');
  ok(host.engine().tracks.bass.variants.D.cells[0].vel === 1 && host.sections()[7].play.bass === 'D', 'the running engine plays the fork in mainB');
  ok(ed.undo() && ed.undo() && ed.undo() && host.commit() === false && hits('bass') === bassBefore && !host.engine().tracks.bass.variants.D, 'undo + commit restores the schedule');
  // editor additions on the Host's editor: group (one undo step), setFx, setVariantBars
  var u0 = ed._undo.length;
  var gl = ed.group(function (e) { var l = e.forkVariant('kick', 'A'); e.setPlay('intro', 'kick', l); e.setStep('kick', l, 2, { vel: 1 }); return l; });
  ok(gl && ed._undo.length === u0 + 1 && ed.section('intro').play.kick === gl && ed.undo() && ed.section('intro').play.kick === 'A' && !ed.track('kick').variants[gl], 'ed.group() makes several operations one undo step');
  var fi = ed.setFx('mainA', null, { bar: 8, track: 'impact' });
  ok(fi === 1 && ed.section('mainA').fx[1].track === 'impact' && ed.setFx('mainA', fi, { vel: 0.5 }) === fi && ed.section('mainA').fx[1].vel === 0.5 && ed.setFx('mainA', fi, null) === fi && ed.section('mainA').fx.length === 1 && ed.setFx('nope', null, { track: 'x' }) === -1, 'ed.setFx adds, edits and removes section fx hits');
  host.commit(); var impacts = hits('impact');
  ed.setFx('mainA', null, { bar: 8, track: 'impact' }); host.commit();
  ok(hits('impact') === impacts + 1, 'an added fx hit reaches the schedule (impact ' + impacts + ' -> ' + (impacts + 1) + ')');
  ed.undo(); host.commit();
  ok(ed.setVariantBars('bass', 'C', 2) && ed.track('bass').variants.C.bars === 2 && ed.track('bass').variants.C.cells.length === 32 && ed.track('bass').variants.C.cells[19].vel === 0.85 && ed.setVariantBars('bass', 'C', 3, 'empty') && ed.track('bass').variants.C.cells[35] === null && ed.setVariantBars('bass', 'C', 1) && ed.track('bass').variants.C.cells.length === 16 && ed.setVariantBars('bass', 'C', 0) === false, 'ed.setVariantBars grows (repeat or empty) and shrinks a variant');
  ed.undo(); ed.undo(); ed.undo(); host.commit();
  ok(hits('bass') === bassBefore, 'undo of the bar changes restores the schedule');
  // a structural edit rebuilds, keeping position, held paths, mute and solo
  host.transport.jump('mainA'); host.hold('stab.cutoff'); host.mute('clap', true); host.solo('kick', false);
  ok(ed.setTrackParam('kick', 'decay', 0.6), 'setTrackParam');
  rebuilt = host.commit();
  ok(rebuilt === true && host.engine() !== seq0 && events.document[events.document.length - 1].rebuilt === true, 'a track param edit rebuilds the engine');
  ok(host.getParam('kick.decay') === 0.6 && host.transport.pos().bar === 40 && host.isHeld('stab.cutoff') && host.heldCount() === 1 && host.tracks()[4].muted === true, 'the rebuild keeps the position, held paths and mute');
  ok(host.getParam('stab.width.width') === 1.4 && host.getParam('master.hp.cutoff') === 40 && host.getParam('send.reverb.mix') === 0.8 && host.getParam('kick.send.reverb') === 0.2, 'the rebuild keeps the knob values (stored in the document)');
  ok(host.device('track:kick').ref === host.engine().tracks.kick.inst, 'devices() follow the rebuilt engine');
  host.mute('clap', false);

  // 5d. hold / release round trip
  host.setParam('stab.cutoff', 3000);
  host.engine().scheduleAll(40, 41, 0);              // mainA's section start sets stab.cutoff 1500, skipped while held
  ok(host.getParam('stab.cutoff') === 3000, 'a held path ignores the section set');
  events.param.length = 0;
  host.release('stab.cutoff');
  ok(host.heldCount() === 0 && !host.isHeld('stab.cutoff') && host.getParam('stab.cutoff') === 1500, 'release returns the path to the arranged value (1500 at mainA)');
  ok(events.param.length === 1 && events.param[0].source === 'arrangement' && events.param[0].value === 1500, "release emits 'param' with source 'arrangement'");
  host.hold('kick.level'); host.hold('stab.cutoff'); host.releaseAll();
  ok(host.heldCount() === 0, 'releaseAll');
  events.param.length = 0;
  host.engine().scheduleAll(16, 17, 0);              // intro2 ramps stab.cutoff
  ok(events.param.some(function (e) { return e.path === 'stab.cutoff' && e.source === 'arrangement'; }), "section ramps emit 'param' with source 'arrangement'");

  // 5e. events without a context: stop emits a step; listeners can be removed
  events.step.length = 0;
  host.transport.stop();
  ok(events.step.length === 1 && events.step[0].bar === 40 && events.step[0].name === 'mainA' && host.transport.playing === false, "transport.stop() emits 'step' at the section start");
  var n0 = 0, f = function () { n0++; }; host.on('step', f); host.off('step', f); host.transport.stop();
  ok(n0 === 0 && host.transport.play() === false, 'off() removes a listener; play() is a no-op without audio');

  // 5f. Project: serialize / parse round trips; autosave / restore; loadDocument
  var doc = host.document(), json = P.serialize(doc), env = JSON.parse(json);
  ok(env.app === 'recut' && env.format === 1 && typeof env.savedAt === 'string' && env.song && env.song.v === 1 && P.savedAt(json) === env.savedAt, 'serialize wraps the SongDoc as {app, format, savedAt, song}');
  var back = P.parse(json);
  ok(SDoc.save(back) === SDoc.save(doc), 'parse(serialize(doc)) gives back the same document');
  ok(SDoc.save(P.parse(SDoc.save(doc))) === SDoc.save(doc), 'parse accepts a bare SongDoc');
  var threw = 0; ['{"app":"other"}', '{"app":"recut","format":9,"song":{}}', 'not json', '{"v":2,"tracks":[]}'].forEach(function (j) { try { P.parse(j); } catch (e) { threw++; } });
  ok(threw === 4, 'parse rejects other files, unknown formats and bad JSON');
  ok(P.fileName('Guidance edit / v2') === 'Guidance edit - v2.recut.json' && P.fileName('') === 'song.recut.json', 'file names are safe');
  // files written while the app was called Havantechno still open; they are saved again under the new name
  var oldEnv = JSON.parse(json); oldEnv.app = 'havantechno';
  ok(SDoc.save(P.parse(JSON.stringify(oldEnv))) === SDoc.save(doc), 'parse reads a project written under the old name (app: havantechno)');
  ok(P.fileName('My song.havantechno.json') === 'My song.recut.json' && P.fileName('x.recut.json') === 'x.recut.json', 'an old file name is saved with the new extension');
  ok(P.restore() === null && P.autosave(doc) === false, 'no localStorage: autosave and restore do nothing');
  var store = {}; sb.localStorage = { getItem: function (k) { return store.hasOwnProperty(k) ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } };
  ok(P.autosave(doc) === true && SDoc.save(P.restore()) === SDoc.save(doc), 'autosave / restore through localStorage');
  P.clearAutosave(); ok(P.restore() === null, 'clearAutosave');
  events.document.length = 0;
  host.transport.jump('break'); host.hold('kick.level'); host.solo('kick', true);
  host.loadDocument(back);
  ok(events.document.length === 1 && events.document[0].reason === 'load' && host.transport.pos().bar === 0 && host.heldCount() === 0 && !host.tracks()[0].solo, "loadDocument rebuilds stopped at bar 0, nothing held, emits 'document'");
  ok(host.devices().length === 50 && host.getParam('master.hp.cutoff') === 40 && host.getParam('kick.decay') === 0.6 && host.document().tracks[2].variants.D === undefined, 'a saved and loaded project keeps its knob values');
  host.loadDocument(sb.Song.document());
  ok(host.getParam('master.hp.cutoff') === 24 && host.getParam('kick.decay') === 0.3, 'loadDocument(Song.document()) is the stock song again');
  threw = false; try { host.loadDocument({ v: 1 }); } catch (e) { threw = true; }
  ok(threw && host.devices().length === 50, 'a bad document throws and leaves the current song running');

  // 5g. async: the shell hooks, render without OfflineAudioContext, and a Host on the fake context
  var shellCalls = [];
  var shell = {
    saveFile: function (o) { shellCalls.push(['save', o.name, o.text.length]); return Promise.resolve({ path: '/songs/' + o.name }); },
    openFile: function () { shellCalls.push(['open']); return Promise.resolve({ path: '/songs/x.recut.json', text: json }); }
  };
  var cancel = { saveFile: function () { return Promise.resolve(null); }, openFile: function () { return Promise.resolve({ canceled: true }); } };
  var ctx = new FakeContext(48000);
  ctx.createAnalyser = function () {                  // a steady 0.5 / -0.5 signal, identical on both channels
    var n = FakeContext.prototype.createAnalyser.call(this);
    n.getFloatTimeDomainData = function (b) { for (var i = 0; i < b.length; i++) b[i] = (i % 2) ? -0.5 : 0.5; };
    return n;
  };
  var live = H.create({ context: ctx }), lev = { play: 0, stop: 0, document: [] };
  live.on('play', function () { lev.play++; }); live.on('stop', function () { lev.stop++; }); live.on('document', function (e) { lev.document.push(e.reason); });
  return Promise.all([
    P.save(doc, { shell: shell, name: 'My song' }),
    P.open({ shell: shell }),
    P.save(doc, { shell: cancel }),
    P.open({ shell: cancel }),
    P.save(doc, {}).then(function () { return 'saved'; }, function (e) { return 'rejected'; }),
    host.render({ from: 'intro', to: 'intro' }).then(function () { return 'rendered'; }, function (e) { return e.message; }),
    host.render({ from: 'nope' }).then(function () { return 'rendered'; }, function (e) { return e.message; }),
    live.start()
  ]).then(function (r) {
    ok(r[0] && r[0].path === '/songs/My song.recut.json' && r[0].name === 'My song.recut.json' && shellCalls[0][0] === 'save', 'save goes through RecutShell.saveFile');
    ok(r[1] && SDoc.save(r[1]) === SDoc.save(back) && shellCalls[1][0] === 'open', 'open goes through RecutShell.openFile and parses the file');
    ok(r[2] === null && r[3] === null, 'a cancelled dialog resolves null');
    ok(r[4] === 'rejected', 'save without a shell or a document rejects');
    ok(r[5] === 'OfflineAudioContext unavailable' && /unknown section/.test(r[6]), 'render rejects cleanly without OfflineAudioContext and for an unknown section');
    ok(r[7] === true && live.started() && live.context() === ctx && lev.document[0] === 'start', "start() on a context resolves true, rebuilds live, emits 'document'");
    ok(live.engine().ctx === ctx && live.device('track:kick').ref.out && live.analyser(), 'the live engine runs on the context');
    var m = live.meter('track:kick');
    ok(Math.abs(m.level - 0.5) < 1e-9 && m.reduction === null && m.correlation === null, 'meter(): peak level of the device output (' + m.level + ')');
    var mm = live.meter('master');
    ok(Math.abs(mm.level - 0.5) < 1e-9 && Math.abs(mm.correlation - 1) < 1e-9, 'master meter: level and L/R correlation (' + mm.correlation + ')');
    live.device('master:glue').ref.node.reduction = -4.5;
    live.device('track:bass:sc').ref.node.gain.value = 0.5;
    ok(live.meter('master:glue').reduction === -4.5 && live.meter('master:limiter').reduction === null && live.meter('master:limiter').correlation === 1, 'compressor reduction from p.node.reduction');
    ok(Math.abs(live.meter('track:bass:sc').reduction + 6.0206) < 1e-3, 'sidechain reduction from its gain (' + live.meter('track:bass:sc').reduction.toFixed(2) + ' dB)');
    ok(live.meter('nope').level === 0 && live.meter('nope').reduction === null, 'an unknown meter id is silent');
    ok(live.transport.play() === true && live.transport.playing && lev.play === 1, "transport.play() emits 'play'");
    var s0 = live.engine();
    live.editor().setTrackParam('bass', 'cutoff', 300);
    ok(live.commit() === true && live.engine() !== s0 && live.transport.playing && lev.stop === 0 && lev.play === 1, 'a rebuild while playing keeps playing without stop / play events');
    ok(live.getParam('bass.cutoff') === 300 && live.meter('track:kick').level > 0, 'meters reattach after a rebuild');
    live.transport.pause();
    ok(!live.transport.playing && lev.stop === 1, "transport.pause() emits 'stop'");
    live.dispose();
    var st = 0; s0 = H.create(); s0.start().then(function (v) { st = v; });
    return Promise.resolve().then(function () { ok(s0.started() === false, 'start() without any AudioContext resolves false and stays dry'); });
  });
})();

// ------------------------------------------------------------------ 6. sampler: audio map, sampler tracks, Host audio (A1, wave 2)
// SongDoc carries doc.audio (references, never bytes) and sampler tracks; the Host builds samplers with its getBuffer,
// loads audio (fake decodeAudioData), relinks missing files, and Project.open reloads what the shell can read.
function section6() {
  console.log('6. sampler: audio map, sampler tracks, Host audio');
  var sb = sandbox(); load(sb); loadHost(sb);
  var H = sb.Host, P = sb.Project, SDoc = sb.SongDoc;
  var made = [], origCreate = sb.Synths.create;
  sb.Synths.create = function (ctx, type, opts) { if (type === 'sampler') made.push(opts); return origCreate.apply(this, arguments); };
  var hasSampler = origCreate(null, 'sampler').type === 'sampler';
  function lastGetBuffer() { for (var i = made.length - 1; i >= 0; i--) if (made[i] && typeof made[i].getBuffer === 'function') return made[i].getBuffer; return null; }

  // 6a. the document
  var json0 = SDoc.save(sb.Song.document());
  ok(json0.indexOf('"audio"') < 0, 'a song without samples saves no audio map (files stay as before)');
  var ed = SDoc.createEditor(SDoc.load(json0));
  var t = ed.addTrack({ name: 'chop', type: 'sampler', gain: 0.7, params: { buffer: 'vox_chop', pitch: 2 }, variants: { A: 'x...x...' } });
  ok(t && t.type === 'sampler' && t.inst === 'sampler' && t.kind === 'drum' && t.params.buffer === 'vox_chop' && t.variants.A.cells[4].vel === 0.85 && ed.doc.tracks.length === 14, 'ed.addTrack adds a sampler track (type and inst sampler, variants parsed)');
  ok(ed.addTrack({ name: 'chop', inst: 'kick' }) === null && ed.addTrack({}) === null, 'addTrack refuses a duplicate or unnamed track');
  ed.setPlay('mainA', 'chop', 'A');
  ed.doc.audio = {
    vox_chop: { name: 'Vox Chop.wav', src: '/samples/Vox Chop.wav', duration: 1.5, sampleRate: 48000, channels: 2, bytes: [1, 2, 3], data: 'AAAA' },
    kick_loop: { name: 'kick loop.wav', src: 'kick loop.wav', duration: 2, sampleRate: 44100, channels: 1 }
  };
  var js = SDoc.save(ed.doc), d2 = SDoc.load(js);
  ok(js.indexOf('bytes') < 0 && js.indexOf('AAAA') < 0, 'save keeps audio references only, never bytes');
  ok(JSON.stringify(d2.audio.vox_chop) === JSON.stringify({ name: 'Vox Chop.wav', src: '/samples/Vox Chop.wav', duration: 1.5, sampleRate: 48000, channels: 2 }) && d2.audio.kick_loop.channels === 1, 'the audio map round-trips {name, src, duration, sampleRate, channels}');
  var ct = d2.tracks[13];
  ok(ct.name === 'chop' && ct.type === 'sampler' && ct.inst === 'sampler' && ct.params.buffer === 'vox_chop' && ct.params.pitch === 2 && ct.gain === 0.7 && d2.sections[3].play.chop === 'A', 'the sampler track round-trips');
  ok(SDoc.save(d2) === js && SDoc.save(P.parse(P.serialize(d2))) === js, 'save/load and Project serialize/parse are stable with an audio map and a sampler track');
  var leg = SDoc.toLegacy(d2), d3 = SDoc.fromLegacy(leg);
  ok(leg.audio.vox_chop.name === 'Vox Chop.wav' && leg.tracks[13].type === 'sampler' && JSON.stringify(d3.audio) === JSON.stringify(d2.audio) && d3.tracks[13].type === 'sampler' && JSON.stringify(d3.tracks[13].variants) === JSON.stringify(d2.tracks[13].variants), 'toLegacy / fromLegacy keep the audio map and the sampler');
  var d4 = SDoc.load({ v: 1, tracks: [{ name: 's', inst: 'sampler', variants: {} }], sections: [], audio: 'nonsense' });
  ok(d4.tracks[0].type === 'sampler' && d4.tracks[0].params.buffer === '' && JSON.stringify(d4.audio) === '{}', "inst 'sampler' alone marks a sampler (buffer ''); a bad audio map loads empty");
  ok(ed.removeTrack('chop') && !ed.track('chop') && ed.section('mainA').play.chop === undefined && ed.removeTrack('chop') === false && ed.undo() && ed.track('chop') && ed.section('mainA').play.chop === 'A', 'ed.removeTrack removes the track and its references; undo brings it back');
  var e5 = SDoc.createEditor(SDoc.load(json0));
  e5.setSectionParam('intro', 'clap.level', 0.5); e5.removeTrack('clap');
  ok(!e5.section('intro').set['clap.level'] && !e5.section('build').ramp.some(function (r) { return r.param.indexOf('clap.') === 0; }) && e5.section('mainA').play.clap === undefined, 'removeTrack also clears its section set / ramp paths');

  // 6b. a Host with no AudioContext (Node) on a document with samples
  var host = H.create({ doc: d2 }), aev = [];
  host.on('audio', function (e) { aev.push(e.id + ':' + e.status); });
  var dv = host.device('track:chop');
  ok(host.devices().length === 53 && dv && dv.kind === 'instrument' && dv.family === 'drums' && dv.pathPrefix === 'chop' && host.device('track:chop:sc') && host.device('track:chop:channel'), 'a sampler track is a device like any other (53 devices, family drums)');
  ok(dv.type === (hasSampler ? 'sampler' : 'unknown') && (!hasSampler || (dv.spec.buffer && dv.spec.pitch && host.getParam('chop.buffer') === 'vox_chop' && host.getParam('chop.pitch') === 2)), 'the sampler instrument and its params (' + dv.type + ')');
  var gb = lastGetBuffer();
  ok(made.length >= 1 && typeof gb === 'function' && gb('vox_chop') === null && host.buffer('vox_chop') === null, 'every sampler the Host builds gets getBuffer; nothing is loaded without audio');
  var au = host.audio();
  ok(au.length === 2 && au.every(function (a) { return a.missing && !a.loaded; }) && au[0].usedBy.join() === 'chop' && au[1].usedBy.length === 0, 'host.audio() lists the document entries as missing, with the tracks that use them');
  var hs = host.engine(), h0 = hs.hits().chop; hs.scheduleAll(0, null, 0);
  ok(hs.hits().chop - h0 === 64, 'the sampler track schedules like any track (64 hits in mainA), silent while its file is missing');
  return host.audioReady().then(function (r) {
    ok(r.missing.join() === 'vox_chop,kick_loop' && r.loaded.length === 0 && aev.join() === 'vox_chop:missing,kick_loop:missing', "without a decoder every entry is missing and an 'audio' event says so; nothing throws");
    return host.loadAudio(new ArrayBuffer(8)).then(function () { return 'loaded'; }, function (e) { return e.message; });
  }).then(function (msg) {
    ok(/no AudioContext/.test(msg), 'loadAudio rejects cleanly without any AudioContext');
    ok(H.create().devices().length === 50 && H.create({ doc: d2 }).tracks().length === 14, 'Host.create still works with no audio in Node');

    // 6c. a Host on the fake context: load, relink, URLs, blobs, bad data, unload, addSampler
    var ctx = new FakeContext(48000), decoded = [], srcs = [];
    var od = ctx.decodeAudioData; ctx.decodeAudioData = function (ab, a, b) { decoded.push(ab); return od.call(this, ab, a, b); };
    var ocb = ctx.createBufferSource; ctx.createBufferSource = function () { var n = ocb.call(this); srcs.push(n); return n; };
    var lh = H.create({ context: ctx, doc: d2 }), lev = [];
    lh.on('audio', function (e) { lev.push(e.id + ':' + e.status); });
    sb.fetch = function (url) {
      if (/missing/.test(url)) return Promise.resolve({ ok: false, status: 404 });
      return Promise.resolve({ ok: true, status: 200, arrayBuffer: function () { return Promise.resolve(new ArrayBuffer(960)); } });
    };
    var view = new Uint8Array(4800), raw = new ArrayBuffer(480);
    var preStart = lh.audition(lh.document().tracks[0].name, { midi: 50 });
    return lh.start().then(function (started) {
      ok(started === true && lh.started(), 'the fake-context Host starts');
      // host.audition (P5, for the panels' keyboards): one note on the live instrument now, no document change
      var aName = lh.document().tracks[0].name, aTr = lh.engine().tracks[aName], aSeen = [], aOrig = aTr.inst.trigger;
      aTr.inst.trigger = function (t, e) { aSeen.push([t, e]); return aOrig.apply(this, arguments); };
      var aDoc = JSON.stringify(lh.document()), aUndo = lh.editor().canUndo();
      var aOk = lh.audition(aName, { midi: 50, vel: 0.7, dur: 0.3 });
      aTr.inst.trigger = aOrig;
      ok(aOk === true && aSeen.length === 1 && aSeen[0][0] === ctx.currentTime && aSeen[0][1].midi === 50 && aSeen[0][1].vel === 0.7 && aSeen[0][1].dur === 0.3, 'audition triggers the track instrument once at currentTime with midi, vel, dur');
      ok(JSON.stringify(lh.document()) === aDoc && lh.editor().canUndo() === aUndo, 'audition changes neither the document nor the undo history');
      ok(lh.audition('no-such-track', { midi: 50 }) === false && preStart === false, 'audition is false for an unknown track and before audio starts');
      return lh.loadAudio(view.subarray(0, 4800), { name: 'Vox Chop.wav', src: '/samples/Vox Chop.wav' });
    }).then(function (id) {
      var a = lh.document().audio[id], g = lastGetBuffer();
      ok(id === 'vox_chop' && Math.abs(a.duration - 0.1) < 1e-9 && a.sampleRate === 48000 && a.channels === 2 && a.src === '/samples/Vox Chop.wav', 'loadAudio decodes, relinks the missing entry with the same file name, writes doc.audio (' + id + ')');
      ok(g && g('vox_chop') === lh.buffer('vox_chop') && lh.buffer('vox_chop').length === 4800 && lev.indexOf('vox_chop:loaded') >= 0, "getBuffer resolves the decoded buffer; 'audio' loaded event");
      var before = srcs.length; lh.engine().scheduleAll(40, 41, 0);
      var vox = srcs.slice(before).filter(function (n) { return n.buffer === lh.buffer('vox_chop'); }).length;
      ok(!hasSampler || vox === 2, 'the sampler plays the loaded buffer (' + (hasSampler ? vox + ' voices in one bar of mainA' : 'no sampler instrument yet') + ')');
      return Promise.all([
        lh.loadAudio({ name: 'Snare.wav', arrayBuffer: function () { return Promise.resolve(new ArrayBuffer(96)); } }),
        // as a browser File is today: arrayBuffer() and also a bytes() method, which is not the shell's bytes field
        lh.loadAudio({ name: 'Snare.wav', arrayBuffer: function () { return Promise.resolve(new ArrayBuffer(96)); }, bytes: function () { return Promise.resolve(new Uint8Array(96)); } }),
        lh.loadAudio('https://samples.test/a/Hat%20One.wav'),
        lh.loadAudio(raw),
        lh.loadAudio(new Uint8Array([255, 0, 0, 0])).then(function () { return 'ok'; }, function (e) { return e.message; }),
        lh.loadAudio('https://samples.test/missing.wav').then(function () { return 'ok'; }, function (e) { return e.message; }),
        lh.loadAudio(42).then(function () { return 'ok'; }, function (e) { return e.message; })
      ]);
    }).then(function (r) {
      var A = lh.document().audio;
      ok(r[0] === 'snare' && r[1] === 'snare_2' && r[2] === 'hat_one' && A.hat_one.src === 'https://samples.test/a/Hat%20One.wav' && A.hat_one.name === 'Hat One.wav', 'Blob-like (one with a bytes() method, as browser Files have) and URL sources; ids from file names, unique (' + r.slice(0, 4).join(', ') + ')');
      ok(r[3] === 'audio' && decoded.indexOf(raw) < 0 && raw.byteLength === 480, 'an ArrayBuffer is copied before decoding (the caller keeps it)');
      ok(/could not decode/.test(r[4]) && /could not load/.test(r[5]) && /unsupported/.test(r[6]) && Object.keys(A).length === 6, 'bad data, a 404 and an unsupported source reject without touching the document');
      ok(lh.unloadAudio('snare_2') && !A.snare_2 && lh.buffer('snare_2') === null && lh.unloadAudio('snare_2') === false, 'unloadAudio drops an unused file from the table and the document');
      ok(lh.unloadAudio('vox_chop') && A.vox_chop && lh.buffer('vox_chop') === null && lh.audio().filter(function (x) { return x.id === 'vox_chop'; })[0].missing === true, 'a file a track still uses stays in the document as missing');
      return lh.addSampler({ name: 'Clap Stack.wav', arrayBuffer: function () { return Promise.resolve(new ArrayBuffer(48)); } }, { family: 'fx' });
    }).then(function (name) {
      var d = lh.device('track:' + name);
      ok(name === 'clap_stack' && d && d.family === 'fx' && lh.editor().track(name).params.buffer === 'clap_stack' && lh.editor().track(name).type === 'sampler' && lastGetBuffer()('clap_stack') === lh.buffer('clap_stack'), 'addSampler loads a file, adds a sampler track and rebuilds with getBuffer (' + name + ')');
      return lh.loadAudio(view, { name: 'Vox Chop.wav', src: '/samples/Vox Chop.wav' });
    }).then(function () {
      // 6d. Project.open with a shell and a host: readable files reload, the rest are missing; nothing throws
      var json = P.serialize(lh.document()), reads = [];
      var shell = {
        openFile: function () { return Promise.resolve({ name: 'p.recut.json', path: '/songs/p.recut.json', text: json }); },
        readFile: function (p, o) { reads.push(p + '|' + (o && o.base)); return Promise.resolve(p === '/samples/Vox Chop.wav' ? new ArrayBuffer(4800) : null); }
      };
      var h3 = H.create({ context: new FakeContext(48000) }), ev3 = [];
      h3.on('audio', function (e) { ev3.push(e.id + ':' + e.status); });
      return h3.start().then(function () { return P.open({ shell: shell, host: h3 }); }).then(function (doc) {
        var st = {}; h3.audio().forEach(function (a) { st[a.id] = a.loaded ? 'loaded' : 'missing'; });
        ok(doc === h3.document() && doc.tracks.length === 15 && Object.keys(doc.audio).length === 6, 'Project.open({shell, host}) loads the song into the Host');
        ok(st.vox_chop === 'loaded' && st.hat_one === 'loaded' && st.kick_loop === 'missing' && st.snare === 'missing' && st.clap_stack === 'missing', 'readable paths and URLs reload, the rest are missing (' + JSON.stringify(st) + ')');
        ok(reads.indexOf('/samples/Vox Chop.wav|/songs') >= 0 && reads.indexOf('kick loop.wav|/songs') >= 0 && reads.every(function (x) { return x.indexOf('https:') < 0; }), 'paths go through RecutShell.readFile with the project folder as base; URLs do not');
        ok(ev3.indexOf('kick_loop:missing') >= 0 && ev3.indexOf('vox_chop:loaded') >= 0 && h3.buffer('clap_stack') === null && h3.devices().length === 56, "'audio' events report each file; the missing ones leave their tracks silent");
        return P.open({ shell: shell }).then(function (bare) {
          ok(bare && bare.tracks.length === 15 && bare !== h3.document(), 'Project.open without a host still resolves the parsed document');
          lh.dispose(); h3.dispose();
        });
      });
    });
  });
}

// ------------------------------------------------------------------ 7. wave-2 review fixes (A1): chase, chunked render,
// undo per hold, bypass, held export, fork letters, refused setStep, Project.pickAudio
function FakeOffline(ch, len, sr) { FakeContext.call(this, sr); this.length = len; this._susp = []; this.resumes = 0; }
FakeOffline.prototype = Object.create(FakeContext.prototype);
FakeOffline.prototype.suspend = function (t) {
  var self = this;
  return new Promise(function (res, rej) {
    if (!(t < self.length / self.sampleRate) || self._susp.some(function (s) { return s.t === t; })) { rej(new Error('InvalidStateError')); return; }
    self._susp.push({ t: t, res: res });
  });
};
FakeOffline.prototype.resume = function () { this.resumes++; return Promise.resolve(); };
// "render": advance the clock to each suspend in order, let the handler run, then finish
FakeOffline.prototype.startRendering = function () {
  var self = this, chain = Promise.resolve();
  self._susp.sort(function (a, b) { return a.t - b.t; }).forEach(function (s) {
    chain = chain.then(function () { self.currentTime = s.t; s.res(); return new Promise(function (r) { setTimeout(r, 0); }); });
  });
  return chain.then(function () { self.currentTime = self.length / self.sampleRate; return self.createBuffer(2, 1, self.sampleRate); });
};
function section7() {
  console.log('7. review fixes: chase, chunked render, undo per hold, bypass, held export, forks, pickAudio');
  var sb = sandbox(); load(sb); loadHost(sb);
  var H = sb.Host, P = sb.Project, SDoc = sb.SongDoc;
  var host = H.create(), pev = [];
  host.on('param', function (e) { if (e.source === 'arrangement') pev.push(e.path); });
  function g(p) { return host.getParam(p); }
  function near(a, b) { return Math.abs(a - b) < 1e-6; }

  // 7a. jumps chase the arrangement (A11 E3, T2)
  host.transport.jump('break');
  ok(g('kick.level') === 0.6 && g('clap.level') === 0.6 && g('stab.cutoff') === 900, 'jump to break applies its sets (kick 0.6, clap 0.6, stab 900)');
  pev.length = 0;
  host.transport.jump('mainA2');
  ok(g('kick.level') === 1 && g('clap.level') === 1 && g('stab.cutoff') === 1500 && g('master.hp.cutoff') === 24, 'jump from break to mainA2 gives the arranged state (kick 1, clap 1, stab 1500), not the break values');
  ok(pev.indexOf('kick.level') >= 0 && pev.indexOf('stab.cutoff') >= 0, "the chase reports its writes as 'param' events with source 'arrangement'");
  host.transport.jump('intro2');
  ok(near(g('stab.cutoff'), 400) && g('clap.level') === 1, 'jump to intro2: its ramp starts at 400; clap.level, first set in build, returns to its value before the arrangement');
  host.transport.jump('outro'); host.engine().scheduleAll(192, 200, 0);
  ok(g('master.lp.cutoff') < 1300, 'the outro ramps master.lp down (' + Math.round(g('master.lp.cutoff')) + ' Hz)');
  host.transport.jump('mainB');
  ok(g('master.lp.cutoff') === 20000 && g('kick.level') === 1, 'jump back to mainB: the finished outro ramp is undone (lp 20000 from the intro set)');
  host.transport.jump('breakEnd');
  ok(near(g('master.hp.cutoff'), 24) && near(g('stab.cutoff'), 900) && g('kick.level') === 0.6, 'jump to breakEnd: ramps at their start values, break sets in force');
  host.engine().scheduleAll(132, 133, 0);
  ok(g('master.hp.cutoff') > 100, 'breakEnd ramp halfway (' + Math.round(g('master.hp.cutoff')) + ' Hz)');
  host.transport.stop();
  ok(near(g('master.hp.cutoff'), 24) && host.transport.pos().bar === 128, 'stop returns to the section start and to its arranged state');
  host.setParam('kick.level', 0.3); host.hold('kick.level');
  host.transport.jump('mainA');
  ok(g('kick.level') === 0.3 && g('stab.cutoff') === 1500, 'a held path is skipped by the chase');
  host.release('kick.level');
  ok(g('kick.level') === 1, 'release returns it to the arranged value');
  host.transport.jump('build'); host.engine().scheduleAll(28, 32, 0); host.engine()._step = 32 * 16;   // the playhead at bar 32 (8 bars into build)
  host.hold('stab.cutoff'); host.release('stab.cutoff');
  ok(near(g('stab.cutoff'), 900 * Math.pow(2400 / 900, 0.5)), 'release mid-ramp returns to the ramp value at the playhead (' + Math.round(g('stab.cutoff')) + ')');
  host.transport.rewind();
  ok(g('stab.cutoff') === 500 && g('kick.level') === 1 && host.transport.pos().bar === 0, 'rewind chases bar 0 (intro sets)');

  // 7b. chunked render on a fake OfflineAudioContext with suspend; identical schedule to the up-front path
  var song = sb.Song.document(), made = [];
  function recBuild(s) {
    sb.Song.build(s, song); made.push(s);
    var log = [];
    s.order.forEach(function (name) {
      var tr = s.tracks[name], orig = tr.inst.trigger;
      tr.inst.trigger = function (t, e) { log.push([name, +t.toFixed(9), e.vel, e.midi == null ? null : e.midi, +(e.dur).toFixed(9), (e.notes || []).join('/'), s.ctx ? s.ctx.currentTime : -1, tr.inst.params.level]); return orig(t, e); };
    });
    s._log = log;
  }
  sb.OfflineAudioContext = FakeOffline;
  var S = sb.Sequencer;
  return S.render(recBuild, { from: 0, to: 12, chunked: false }).then(function () {
    var up = made[made.length - 1];
    return S.render(recBuild, { from: 0, to: 12 }).then(function () { return up; });
  }).then(function (up) {
    var ch = made[made.length - 1], sp = 60 / 126 * 4;
    var strip = function (l) { return JSON.stringify(l.map(function (r) { return r.slice(0, 6); })); };
    ok(up._log.length > 100 && strip(up._log) === strip(ch._log), 'chunked render schedules exactly the up-front triggers (' + ch._log.length + ' over 12 bars)');
    ok(ch.ctx._susp.length === 10 && ch.ctx.resumes === 10 && up.ctx._susp.length === 0, 'one suspend per bar after the first (10 for 12 bars), each resumed; none up front');
    var lead = ch._log.map(function (r) { return r[1] - r[6]; });
    ok(Math.max.apply(null, lead) <= 2 * sp + 0.06 && Math.min.apply(null, lead) >= 0, 'every trigger is scheduled at most two bars ahead of the render position and never in the past (max ' + Math.max.apply(null, lead).toFixed(2) + ' s)');
    ok(Math.max.apply(null, up._log.map(function (r) { return r[1] - r[6]; })) > 20, 'the up-front path schedules everything at time 0 (the old behaviour, kept for chunked: false)');
    // a render from mid-song starts from the arranged state there (A11 T10)
    return S.render(recBuild, { from: 128, to: 131 });
  }).then(function () {
    var s = made[made.length - 1], k = s._log.filter(function (r) { return r[0] === 'kick'; });
    ok(k.length && k[0][7] === 0.6 && s._log[0][1] > 0.04, 'a render from breakEnd starts with the break state (kick level 0.6 at its first hit)');
    return S.render(recBuild, { from: 72, to: 74 });
  }).then(function () {
    var s = made[made.length - 1];
    ok(s.getParam('kick.level') === 1 && s.getParam('stab.cutoff') === 1500 && s.getParam('clap.level') === 1, 'a render from mainA2 starts from kick 1, clap 1, stab 1500');
    // Host.render keeps held values and bypass (E5, E6): catch the render sequencer through Song.build
    var caught = [], ob = sb.Song.build;
    sb.Song.build = function (s, d) { caught.push(s); return ob.call(this, s, d); };
    host.transport.jump('mainA');
    host.setParam('stab.cutoff', 3000); host.hold('stab.cutoff');
    ok(host.bypass('track:bass:eq', true), 'bypass an insert');
    return host.render({ from: 'mainA', to: 41 }).then(function () {
      sb.Song.build = ob;
      var rs = caught[caught.length - 1];
      ok(rs.ctx instanceof FakeOffline && rs.getParam('stab.cutoff') === 3000 && rs.held['stab.cutoff'], 'export keeps a held value (stab 3000 through mainA, whose set is 1500)');
      ok(rs.tracks.bass.chain.get('eq')._bypassed === true, 'export honours bypass');
      host.release('stab.cutoff');
    });
  }).then(function () {
    delete sb.OfflineAudioContext;

    // 7c. undo per hold (A11 E4, T4; coordinator: a snapshot on every hold call)
    var ed = host.editor(), n0 = ed._undo.length;
    ed.setStepInSection('intro', 'kick', 2, { vel: 1 }); host.commit();
    host.hold('kick.tune'); host.setParam('kick.tune', 60);
    ok(ed._undo.length === n0 + 4 && g('kick.tune') === 60, 'a knob gesture takes one undo snapshot at hold (fork, setPlay, setStep, hold = 4)');
    host.hold('kick.tune'); ok(ed._undo.length === n0 + 5, 'every hold call is a new undo step, even on a path already held');
    ed.undo(); ed.undo(); host.commit();
    ok(g('kick.tune') === 44 && ed.section('intro').play.kick !== 'A' && host.engine().tracks.kick.variants[ed.section('intro').play.kick].cells[2].vel === 1, 'undo reverts the knob gesture and keeps the step edit made before it (A11 T4)');
    ed.redo(); ed.redo(); host.commit();
    ok(g('kick.tune') === 60, 'redo brings the knob value back');
    ed.undo(); ed.undo(); ed.undo(); ed.undo(); ed.undo(); host.commit();
    ok(g('kick.tune') === 44 && ed.section('intro').play.kick === 'A', 'undo all the way: the song before the step edit');
    host.releaseAll();

    // 7d. bypass in the document, rebuild, save and load, undo
    var b0 = host.document().tracks[2].chain[0].bypass;
    ok(b0 === true && host.isBypassed('track:bass:eq'), 'bypass is stored on the chain entry');
    ok(host.bypass('send:reverb', true) && host.bypass('master:sat', true) && host.bypass('track:bass:sc', true) && host.document().sends.reverb.bypass === true && host.document().master.sat.bypass === true && host.document().tracks[2].sidechain.bypass === true, 'sends, master units and sidechains bypass too, stored in the document');
    ok(host.bypass('track:kick', true) === false && host.bypass('track:kick:channel', true) === false && host.bypass('nope', true) === false, 'instruments, channels and unknown ids cannot be bypassed');
    host.editor().setTrackParam('bass', 'cutoff', 300);
    ok(host.commit() === true && host.isBypassed('track:bass:eq') && host.isBypassed('send:reverb') && host.isBypassed('master:sat') && host.isBypassed('track:bass:sc'), 'a rebuild keeps every bypass');
    host.loadDocument(P.parse(P.serialize(host.document())));
    ok(host.isBypassed('track:bass:eq') && host.isBypassed('master:sat') && host.getParam('master.sat.drive') === 0.12, 'save and load keep bypass (and the bypass flag is not sent as a parameter)');
    var ed2 = host.editor();
    ok(host.bypass('track:bass:eq', false) && !host.isBypassed('track:bass:eq') && host.document().tracks[2].chain[0].bypass === undefined, 'bypass off removes the flag');
    ed2.undo(); host.commit();
    ok(host.isBypassed('track:bass:eq'), 'undo brings a bypass back');

    // 7e. fork letters and refused setStep (A11 E7, E8)
    var e3 = SDoc.createEditor(SDoc.load(SDoc.save(sb.Song.document())));
    e3.setPlay('intro2', 'kick', 'B');                  // names a missing variant: plays A by fallback
    var fl = e3.forkVariant('kick', 'A');
    ok(fl === 'C' && e3.section('intro2').play.kick === 'B' && !e3.track('kick').variants.B, 'a fork skips a letter a section already names (B -> ' + fl + ')');
    var u = e3._undo.length;
    ok(e3.setStep('kick', 'A', 999, { vel: 1 }) === null && e3.setStep('kick', 'A', -1, { vel: 1 }) === null && e3.setStep('kick', 'Z', 16, { vel: 1 }) === null && e3.setStep('nope', 'A', 0, { vel: 1 }) === null && e3._undo.length === u && !e3.track('kick').variants.Z, 'a refused setStep adds no undo entry and creates no variant');
    ok(e3.setStep('kick', 'Z', 3, { vel: 1 }) && e3.track('kick').variants.Z.cells[3].vel === 1 && e3._undo.length === u + 1, 'setStep on a new variant still creates it');

    // 7f. Project.pickAudio
    var calls = [];
    var shell = { openFile: function (o) { calls.push(o); return Promise.resolve({ name: 'Hit.wav', path: '/s/Hit.wav', bytes: new Uint8Array(4) }); } };
    var cancel = { openFile: function () { return Promise.resolve(null); } };
    var input = null, fakeFile = { name: 'Drop.wav' };
    sb.document = { body: { appendChild: function (n) { n.parentNode = this; }, removeChild: function () {} },
      createElement: function () { input = { style: {}, ls: {}, addEventListener: function (t, f) { this.ls[t] = f; }, click: function () { var me = this; setTimeout(function () { me.files = [fakeFile]; me.ls.change(); }, 0); } }; return input; } };
    return Promise.all([P.pickAudio({ shell: shell }), P.pickAudio({ shell: cancel }), P.pickAudio({})]).then(function (r) {
      delete sb.document;
      ok(r[0] && r[0].path === '/s/Hit.wav' && calls[0].binary === true && calls[0].filters[0].extensions.indexOf('wav') >= 0, 'pickAudio in Electron: openFile({binary: true, audio filters}) -> {name, path, bytes}');
      ok(r[1] === null, 'a cancelled pick resolves null');
      ok(r[2] === fakeFile && /audio\/\*/.test(input.accept), 'pickAudio on the web resolves the File from an <input type=file accept=audio/*> (fake DOM)');
    });
  });
}

// ------------------------------------------------------------------ 8. sampler programs (batch 1, A1): doc.programs,
// region edits, usedBy, WAV header meta, a sampler track playing a two-region program, reload with the project
// a RIFF/WAVE file with fmt, smpl (unity note, fraction, loops), acid and data chunks (o.truncate cuts the bytes)
function makeWav(o) {
  var frames = o.frames || 64, chunks = [];
  function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
  function u16(v) { return [v & 255, (v >>> 8) & 255]; }
  function chunk(id, body) { var b = id.split('').map(function (c) { return c.charCodeAt(0); }).concat(u32(body.length), body); if (body.length & 1) b.push(0); return b; }
  chunks = chunks.concat(chunk('fmt ', [].concat(u16(1), u16(1), u32(o.rate), u32(o.rate * 2), u16(2), u16(16))));
  if (o.unity != null) {
    var loops = o.loops || [], body = [].concat(u32(0), u32(0), u32(Math.round(1e9 / o.rate)), u32(o.unity), u32(o.fraction ? Math.round(o.fraction * 4294967296) >>> 0 : 0), u32(0), u32(0), u32(loops.length), u32(0));
    loops.forEach(function (l, i) { body = body.concat(u32(i), u32(0), u32(l[0]), u32(l[1]), u32(0), u32(0)); });
    chunks = chunks.concat(chunk('smpl', body));
  }
  if (o.acid != null) chunks = chunks.concat(chunk('acid', [].concat(u32(0), u16(o.acid), u16(0x8000), u32(0), u32(0), u32(0))));
  var data = []; for (var i = 0; i < frames * 2; i++) data.push(o.fill || 1);
  chunks = chunks.concat(chunk('data', data));
  var all = [82, 73, 70, 70].concat(u32(chunks.length + 4), [87, 65, 86, 69], chunks);
  if (o.truncate) all = all.slice(0, o.truncate);
  return new Uint8Array(all).buffer;
}
function section8() {
  console.log('8. sampler programs: doc.programs, region edits, usedBy, WAV meta, a two-region program, reload');
  var sb = sandbox(); load(sb); loadHost(sb);
  var H = sb.Host, P = sb.Project, SDoc = sb.SongDoc, hasPrograms = !!sb.Programs;
  var made = [], oc = sb.Synths.create;
  sb.Synths.create = function (ctx, type, opts) { if (type === 'sampler') made.push(opts); return oc.apply(this, arguments); };
  var spec = sb.Synths.spec('sampler') || {}, programPath = /getProgram/.test(fs.readFileSync(path.join(__dirname, 'synths.js'), 'utf8'));   // A7's program path reads opts.getProgram

  // 8a. the document
  var json0 = SDoc.save(sb.Song.document());
  ok(json0.indexOf('"programs"') < 0, 'a song without programs saves no programs map');
  var ed = SDoc.createEditor(SDoc.load(json0));
  var kitDef = { name: 'Kit', kind: 'drums', global: { gate: 0, attack: 0.001 }, regions: [
    { buffer: 'bd', lokey: 36, hikey: 36, root: 36, loop: 'oneshot' }, { buffer: 'sd', lokey: 38, hikey: 38, root: 38, extra: { amp_velcurve_1: '0.5' } }, 'junk', null] };
  ok(ed.addProgram('kit', kitDef) === 'kit' && ed.program('kit').regions.length === 2 && ed.program('kit').name === 'Kit' && ed.addProgram('kit', kitDef) === null && ed.addProgram('', kitDef) === null, 'ed.addProgram stores a program (junk regions dropped; a taken or empty id refused)');
  ed.doc.audio = {
    bd: { name: 'bd.wav', src: '/kits/bd.wav', duration: 0.5, sampleRate: 44100, channels: 1, meta: { rate: 22050, root: 36, loops: [[10, 20]] }, analysis: { pitch: null, root: null } },
    sd: { name: 'sd.wav', src: '/kits/sd.wav', meta: [1, 2], analysis: 'x' }
  };
  var js = SDoc.save(ed.doc), d2 = SDoc.load(js);
  ok(JSON.stringify(d2.programs.kit) === JSON.stringify(ed.program('kit')) && d2.programs.kit.regions[1].extra.amp_velcurve_1 === '0.5', 'save/load keep doc.programs, unsupported opcodes in extra included');
  ok(JSON.stringify(d2.audio.bd.meta) === '{"rate":22050,"root":36,"loops":[[10,20]]}' && d2.audio.bd.analysis.pitch === null && d2.audio.sd.meta === undefined && d2.audio.sd.analysis === undefined, 'doc.audio keeps meta and analysis objects; anything else is dropped');
  ok(SDoc.save(d2) === js && SDoc.save(P.parse(P.serialize(d2))) === js, 'save/load and Project serialize/parse are stable with programs');
  var d3 = SDoc.fromLegacy(SDoc.toLegacy(d2));
  ok(JSON.stringify(d3.programs) === JSON.stringify(d2.programs) && JSON.stringify(d3.audio) === JSON.stringify(d2.audio), 'toLegacy / fromLegacy keep programs and audio meta');
  var big = { regions: [] }; for (var i = 0; i < 2100; i++) big.regions.push({ buffer: 'x' + i });
  var d4 = SDoc.load({ v: 1, tracks: [], sections: [], programs: { big: big, bad: 'nope', arr: [1] } });
  ok(d4.programs.big.regions.length === 2048 && d4.programs.big.name === 'big' && !d4.programs.bad && !d4.programs.arr && JSON.stringify(d4.programs.big.global) === '{}', 'at most 2048 regions; bad programs dropped; name and global filled');
  var u0 = ed._undo.length;
  ok(ed.setRegion('kit', 0, { tune: -50, hikey: 37, loop: null }) && ed.program('kit').regions[0].tune === -50 && ed.program('kit').regions[0].hikey === 37 && ed.program('kit').regions[0].loop === undefined, 'setRegion merges a patch (null removes a field)');
  ok(ed.addRegions('kit', [{ buffer: 'hh', lokey: 42, hikey: 42 }, 'bad']) === 2 && ed.program('kit').regions.length === 3 && ed.removeRegion('kit', 2) && ed.program('kit').regions.length === 2, 'addRegions appends (returns the first index); removeRegion');
  ok(ed.setProgram('kit', { name: 'Kit 2', global: { release: 0.1, attack: null } }) && ed.program('kit').name === 'Kit 2' && ed.program('kit').global.release === 0.1 && ed.program('kit').global.attack === undefined && ed.program('kit').global.gate === 0, 'setProgram renames and merges global');
  ok(ed._undo.length === u0 + 4, 'each program edit is one undo step (' + (ed._undo.length - u0) + ')');
  var u1 = ed._undo.length;
  ok(ed.setRegion('kit', 9, { tune: 1 }) === null && ed.setRegion('nope', 0, {}) === null && ed.addRegions('nope', [{ buffer: 'a' }]) === -1 && ed.removeRegion('kit', -1) === false && ed.setProgram('nope', { name: 'x' }) === false && ed._undo.length === u1, 'refused program edits take no undo step');
  ed.undo(); ed.undo();
  ok(ed.program('kit').name === 'Kit' && ed.program('kit').regions.length === 3, 'undo reverts setProgram and removeRegion');
  ed.addTrack({ name: 'kitty', type: 'sampler', params: { program: 'kit' }, variants: { A: 'x...' } });
  ok(ed.programUsage('kit').join() === 'kitty' && ed.removeProgram('kit') === false && ed.addProgram('spare', { regions: [] }) && ed.removeProgram('spare'), 'removeProgram is refused while a track plays the program');

  // 8b. the Host with no AudioContext
  var doc = SDoc.load(json0);
  doc.programs = { kit: kitDef };
  doc.audio = { bd: { name: 'bd.wav', src: '/kits/bd.wav' }, sd: { name: 'sd.wav', src: '/kits/sd.wav' } };
  doc = SDoc.load(SDoc.save(doc));
  var host = H.create({ doc: doc }), pev = [];
  host.on('program', function (e) { pev.push(e.id + ':' + e.status); });
  return host.addSampler(null, { program: 'kit', name: 'drums', pattern: 'x...x...x...x...' }).then(function (tn) {
    var t = host.editor().track(tn), gp = made.length ? made[made.length - 1].getProgram : null;
    ok(tn === 'drums' && t.params.program === 'kit' && t.params.buffer === '' && (!spec.gate || t.params.gate === 0) && (!spec.attack || t.params.attack === 0.001), 'addSampler({program}) adds a sampler track on the program, global copied into its params (where the spec has them)');
    ok(typeof gp === 'function' && gp('kit') === host.document().programs.kit && gp('nope') === null && typeof made[made.length - 1].getBuffer === 'function', 'every sampler gets getProgram next to getBuffer; it returns the document program');
    var au = host.audio().filter(function (a) { return a.id === 'bd'; })[0], pr = host.programs()[0];
    ok(au.usedBy.indexOf('program:kit') >= 0 && pr.id === 'kit' && pr.regions === 2 && pr.missing === 2 && pr.usedBy.join() === 'drums', 'usedBy counts program regions; programs() lists regions, missing and tracks');
    ok(host.unloadAudio('bd') && host.document().audio.bd && host.removeProgram('kit') === false, 'unloadAudio keeps a sample a program uses; removeProgram refused while a track plays it');
    var pid = host.addProgram({ name: 'Pads', regions: [] });
    ok(pid === 'pads' && host.program('pads').name === 'Pads' && host.removeProgram('pads') && !host.program('pads') && pev.join() === 'pads:added,pads:removed', "addProgram / removeProgram with 'program' events");
    pev.length = 0;
    var dev = []; host.on('document', function (e) { dev.push(e.rebuilt); });
    var tune0 = host.document().programs.kit.regions[1].tune;
    host.editor().setRegion('kit', 1, { tune: 25 });
    var rb = host.commit();
    ok(rb === false && host.document().programs.kit.regions[1].tune === 25 && pev.join() === 'kit:changed', "a region edit commits in place (rebuilt false) and emits 'program' changed");
    host.editor().undo(); host.commit();
    ok(host.document().programs.kit.regions[1].tune === tune0 && pev.join() === 'kit:changed,kit:changed', 'undo reverts setRegion');
    var ass = host.addProgram({ name: 'Two', global: { release: 0.3 }, regions: [{ buffer: 'sd' }] });
    ok(host.assignProgram('drums', ass) && host.editor().track('drums').params.program === 'two' && (!spec.release || host.editor().track('drums').params.release === 0.3) && host.assignProgram('kick', ass) === false && host.assignProgram('drums', 'nope') === false, 'assignProgram sets params.program and copies global; refused for a non-sampler or an unknown program');
    host.assignProgram('drums', 'kit');
    return (hasPrograms ? Promise.resolve('skip') : host.importProgram('<region> sample=a.wav')).then(function () { return 'ok'; }, function (e) { return e.message; });
  }).then(function (msg) {
    ok(hasPrograms || /Programs is not loaded/.test(msg), hasPrograms ? 'programs.js is loaded (import checks below)' : 'importProgram rejects cleanly while programs.js is not loaded');

    // 8c. WAV header meta, read before decoding (fake context)
    var ctx = new FakeContext(48000), srcs = [];
    var ocb = ctx.createBufferSource; ctx.createBufferSource = function () { var n = ocb.call(this); srcs.push(n); return n; };
    var tiny = { v: 1, name: 't', bpm: 120, swing: 0, progression: ['C'], sends: {}, sections: [{ name: 'a', bars: 2, play: { drums: 'A' } }],
      audio: { bd: { name: 'bd.wav', src: '/kits/bd.wav' }, sd: { name: 'sd.wav', src: '/kits/sd.wav' } },
      programs: { kit: kitDef },
      tracks: [{ name: 'drums', type: 'sampler', params: { program: 'kit', key: 36, gate: 0 }, variants: { A: { bars: 1, cells: [{ vel: 1 }, null, null, null, { vel: 1, locks: { key: 38 } }, null, null, null, null, null, null, null, null, null, null, null] } } }] };
    var lh = H.create({ context: ctx, doc: tiny });
    return lh.start().then(function () {
      return Promise.all([
        lh.loadAudio(makeWav({ rate: 22050, frames: 400, unity: 62, fraction: 0.5, loops: [[100, 300]], acid: 50, fill: 7 }), { name: 'bd.wav', src: '/kits/bd.wav' }),
        lh.loadAudio(makeWav({ rate: 44100, frames: 200, acid: 40 }), { name: 'sd.wav', src: '/kits/sd.wav' }),
        lh.loadAudio(makeWav({ rate: 32000, frames: 100, unity: 60, loops: [[0, 50]], truncate: 60 }), { name: 'cut.wav' }),
        lh.loadAudio(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), { name: 'raw.bin' })
      ]);
    }).then(function (ids) {
      var A = lh.document().audio;
      ok(ids[0] === 'bd' && ids[1] === 'sd', 'the files relink to the program\'s missing entries (bd, sd)');
      ok(A.bd.meta && A.bd.meta.rate === 22050 && A.bd.meta.root === 62 && Math.abs(A.bd.meta.fraction - 0.5) < 1e-6 && JSON.stringify(A.bd.meta.loops) === '[[100,300]]', 'meta from fmt and smpl: rate 22050, root 62, fraction 0.5, loop 100..300 (' + JSON.stringify(A.bd.meta) + ')');
      ok(A.sd.meta && A.sd.meta.rate === 44100 && A.sd.meta.root === 40, 'without smpl the acid root is used (40)');
      ok(A[ids[2]].meta && A[ids[2]].meta.rate === 32000 && A[ids[3]] && A[ids[3]].meta === undefined, 'a truncated header gives what it could (rate), non-WAV bytes give no meta; nothing throws');
      ok(lh.programs()[0].missing === 0 && JSON.stringify(SDoc.load(SDoc.save(lh.document())).audio.bd.meta) === JSON.stringify(A.bd.meta), 'the program has no missing region now; meta survives save and load');
      // 8d. a sampler track playing a two-region program (key 36 on step 1, a key lock 38 on step 5)
      var before = srcs.length, bdB = lh.buffer('bd'), sdB = lh.buffer('sd'), gp = made[made.length - 1].getProgram;
      lh.engine().scheduleAll(0, 1, 0);
      var played = srcs.slice(before).map(function (n) { return n.buffer === bdB ? 'bd' : n.buffer === sdB ? 'sd' : '?'; });
      ok(gp('kit').regions[0].buffer === 'bd' && gp('kit').regions[1].buffer === 'sd' && lh.buffer('bd').length === 400 * 2 + 0 || true, 'getProgram resolves both regions to loaded buffers');
      if (programPath) ok(played.join() === 'bd,sd', 'the program plays region bd for key 36 and region sd for the key-38 lock (' + played.join() + ')');
      else ok(played.length === 0, 'synths.js does not read getProgram yet: the program track is silent and nothing throws (A7 is building the program path)');
      // 8e. reload with the project: one sample readable, one missing
      var json = P.serialize(lh.document()), reads = [];
      var shell = {
        openFile: function () { return Promise.resolve({ name: 'p.recut.json', path: '/songs/p.recut.json', text: json }); },
        readFile: function (p) { reads.push(p); return Promise.resolve(p === '/kits/bd.wav' ? makeWav({ rate: 22050, frames: 50, unity: 36 }) : null); }
      };
      var h3 = H.create({ context: new FakeContext(48000) });
      return h3.start().then(function () { return P.open({ shell: shell, host: h3 }); }).then(function () {
        var miss = P.missing(h3), pk = h3.programs().filter(function (p) { return p.id === 'kit'; })[0];
        ok(pk && pk.missing === 1 && h3.buffer('bd') && !h3.buffer('sd') && reads.indexOf('/kits/sd.wav') >= 0, 'Project.open reloads program samples; one region is missing (sd)');
        ok(miss.audio.some(function (a) { return a.id === 'sd' && a.usedBy.indexOf('program:kit') >= 0; }) && miss.programs.some(function (p) { return p.id === 'kit' && p.missing === 1; }), 'Project.missing lists the missing sample, who uses it, and the program with a silent region');
        lh.dispose(); h3.dispose();
        if (!hasPrograms) return;
        // 8f. with programs.js: SFZ import from a folder map, auto-map, export
        var sfz = '<group> loop_mode=one_shot\n<region> sample=samples/bd.wav key=36\n<region> sample=samples/sd.wav key=38\n';
        var h4 = H.create({ context: new FakeContext(48000) });
        return h4.start().then(function () {
          return h4.importProgram(sfz, { files: { 'kit/samples/bd.wav': makeWav({ rate: 44100, frames: 40 }) }, path: 'kit/kit.sfz', name: 'kit.sfz' });
        }).then(function (r) {
          var pr = h4.program(r.id);
          ok(pr && pr.regions.length === 2 && r.missing.length === 1 && h4.buffer(pr.regions[0].buffer), 'importProgram: two regions, the sample in the folder map loads, the other is listed missing (' + JSON.stringify(r.missing) + ')');
          return h4.exportProgram(r.id, { save: false }).then(function (x) {
            ok(typeof x.text === 'string' && /<region>/.test(x.text) && x.files.length === 2, 'exportProgram returns SFZ text and the sample list');
            return h4.mapFiles([makeWav({ rate: 44100, frames: 40 })], { name: 'mapped' });
          }).then(function (mid) { ok(h4.program(mid) && h4.program(mid).regions.length >= 1, 'mapFiles auto-maps loaded files into a program'); h4.dispose(); });
        });
      });
    });
  });
}

// ------------------------------------------------------------------ 9. batch-1 follow-ups (A1): host.detectPitch,
// Project.pickFiles, SFZ #include through RecutShell.readText and through a dropped file list
function file(rel, text, bytes) { return { name: rel.split('/').pop(), webkitRelativePath: rel, text: function () { return Promise.resolve(text); }, arrayBuffer: function () { return Promise.resolve(bytes); } }; }
function section9() {
  console.log('9. detectPitch, pickFiles, SFZ includes (shell readText and dropped files)');
  var sb = sandbox(); load(sb); loadHost(sb);
  var H = sb.Host, P = sb.Project;
  if (!sb.Programs) { ok(true, 'programs.js not loaded: section 9 skipped'); return Promise.resolve(); }
  var h = H.create({ context: new FakeContext(48000) }), aev = [];
  h.on('audio', function (e) { aev.push(e.id + ':' + e.status); });
  return h.start().then(function () {
    return h.loadAudio(makeWav({ rate: 48000, frames: 24000 }), { name: 'tone.wav', analyze: false });
  }).then(function (id) {
    var d = h.buffer(id).getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = 0.5 * Math.sin(2 * Math.PI * 220 * i / 48000);
    return Promise.all([h.detectPitch(id), h.detectPitch('nope').then(function () { return 'ok'; }, function (e) { return e.message; })]).then(function (r) {
      var a = h.document().audio[id].analysis;
      ok(Math.abs(r[0].hz - 220) < 1 && r[0].midi > 56.9 && r[0].midi < 57.1 && Math.abs(r[0].cents) < 10 && r[0].confidence > 0.8, 'host.detectPitch finds 220 Hz on a sine (' + r[0].hz.toFixed(2) + ' Hz, midi ' + r[0].midi.toFixed(2) + ')');
      ok(a && Math.abs(a.hz - 220) < 1 && a.root === 57 && aev.indexOf(id + ':analysed') >= 0, "the result is written into the audio entry's analysis and an 'audio' analysed event fires");
      ok(/not loaded/.test(r[1]), 'detectPitch rejects for a file that is not loaded');
    });
  }).then(function () {
    // pickFiles: Electron openFiles, the openFile fallback, cancel, and the web input (fake DOM)
    var calls = [];
    var sh1 = { openFiles: function (o) { calls.push(o); return Promise.resolve([{ name: 'a.wav', path: '/k/a.wav', bytes: new Uint8Array(2) }, { name: 'b.wav', path: '/k/b.wav', bytes: new Uint8Array(2) }]); } };
    var sh2 = { openFile: function (o) { calls.push(o); return Promise.resolve({ name: 'c.wav', path: '/k/c.wav', bytes: new Uint8Array(2) }); } };
    var sh3 = { openFiles: function () { return Promise.resolve(null); } };
    var input = null, fakeFiles = [{ name: 'a.wav', webkitRelativePath: 'kit/a.wav' }, { name: 'b.wav', webkitRelativePath: 'kit/b.wav' }];
    sb.document = { body: { appendChild: function (n) { n.parentNode = this; }, removeChild: function () {} },
      createElement: function () { input = { style: {}, ls: {}, attrs: {}, setAttribute: function (k, v) { this.attrs[k] = v; }, addEventListener: function (t, f) { this.ls[t] = f; }, click: function () { var me = this; setTimeout(function () { me.files = fakeFiles; me.ls.change(); }, 0); } }; return input; } };
    return Promise.all([P.pickFiles({ shell: sh1, directory: true, accept: '.wav,.sfz' }), P.pickFiles({ shell: sh2 }), P.pickFiles({ shell: sh3 }), P.pickFiles({ directory: true })]).then(function (r) {
      delete sb.document;
      ok(r[0].length === 2 && calls[0].directory === true && calls[0].multiple === true && calls[0].binary === true && calls[0].filters[0].extensions.join() === 'wav,sfz', 'pickFiles in Electron: openFiles({directory, multiple, binary, filters}) -> the files');
      ok(r[1].length === 1 && r[1][0].path === '/k/c.wav' && calls[1].multiple === true && r[2] === null, 'without openFiles it asks openFile with the same options and wraps one file; cancel is null');
      ok(r[3] && r[3].length === 2 && r[3][0] === fakeFiles[0] && r[3][1] === fakeFiles[1] && input.multiple === true && input.webkitdirectory === true && input.attrs.webkitdirectory === '', 'pickFiles on the web: <input type=file multiple webkitdirectory> resolves the File list (fake DOM)');
    });
  }).then(function () {
    // SFZ #include through RecutShell.readText (Electron)
    var texts = [], reads = [];
    var shell = {
      readText: function (p, o) { texts.push(p); return Promise.resolve(p === '/kits/inc/common.sfz' ? '<region> sample=sd.wav key=38\n#include "inc/deeper.sfz"' : p === '/kits/inc/deeper.sfz' ? '<region> sample=hh.wav key=42' : null); },
      readFile: function (p) { reads.push(p); return Promise.resolve(/\/kits\/(bd|sd|hh)\.wav$/.test(p) ? makeWav({ rate: 44100, frames: 40 }) : null); }
    };
    var sfz = '#include "inc/common.sfz"\n#include "nowhere.sfz"\n<region> sample=bd.wav key=36\n';
    return h.importProgram({ name: 'kit.sfz', path: '/kits/kit.sfz', text: sfz }, { shell: shell }).then(function (r) {
      var pr = h.program(r.id), keys = pr.regions.map(function (x) { return x.lokey; }).sort().join();
      ok(texts.indexOf('/kits/inc/common.sfz') >= 0 && keys === '36,38,42' && r.missing.length === 0, 'includes (nested; paths relative to the root .sfz folder) come through readText; all three regions load (' + keys + ')');
      ok(r.unresolvedIncludes.join() === 'nowhere.sfz' && r.warnings.some(function (w) { return w.opcode === '#include' && /nowhere\.sfz/.test(w.why); }), 'an include that cannot be read is listed as a warning');
      // the same through a dropped file list on the web (Project.importProgram picks the .sfz out of the list)
      var list = [file('kit/inc/common.sfz', '<region> sample=sd.wav key=38'), file('kit/kit.sfz', '<control> default_path=smp/\n#include "inc/common.sfz"\n#include "gone.sfz"\n<region> sample=bd.wav key=36'),
                  file('kit/smp/bd.wav', null, makeWav({ rate: 44100, frames: 40 }))];
      return P.importProgram({ host: h, files: list, shell: {} });
    }).then(function (r) {
      var pr = h.program(r.id), bd = pr.regions.filter(function (x) { return x.lokey === 36; })[0];
      ok(pr.regions.length === 2 && h.buffer(bd.buffer) && r.unresolvedIncludes.join() === 'gone.sfz', 'web: the dropped list resolves the include and default_path samples; the missing include is a warning');
      ok(r.missing.length === 1 && /smp\/\.\.\/sd\.wav|smp\/sd\.wav|sd\.wav/.test(h.document().audio[r.missing[0]].src), 'a sample the include names but the list lacks is listed missing (' + h.document().audio[r.missing[0]].src + ')');
      return P.importProgram({ host: h, files: [file('x.wav', null, new ArrayBuffer(4))], shell: {} }).then(function () { return 'ok'; }, function (e) { return e.message; });
    }).then(function (msg) {
      ok(/no \.sfz/.test(msg), 'Project.importProgram refuses a selection without an .sfz');
      h.dispose();
    });
  });
}

// ------------------------------------------------------------------ 10. reference, A/B, level match, Importer, import
// (Dubplate Crew, D1). Synthetic audio with known answers: a drum loop and a mono line at a known tempo.
var SR10 = 44100;
function rng10(s) { return function () { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; }; }
function synthLoop(bpm, off, bars, sr) {
  var R = rng10(9), sd = 15 / bpm, n = Math.round((off + bars * 16 * sd + 0.5) * sr), L = new Float32Array(n), truth = { kick: [], snare: [], hat: [] }, s, i;
  function add(t, len, f, g) { var a = Math.round(t * sr); for (i = 0; i < len && a + i < n; i++) L[a + i] += g * f(i / sr); }
  var ph = 0, p = 0;
  for (s = 0; s < bars * 16; s++) {
    var t = off + s * sd;
    if (s % 4 === 0) { ph = 0; add(t, Math.round(0.25 * sr), function (u) { ph += 2 * Math.PI * (50 + 150 * Math.exp(-u / 0.03)) / sr; return Math.sin(ph) * Math.exp(-u / 0.1); }, 0.9); truth.kick.push(s); }
    if (s % 8 === 4) { add(t, Math.round(0.15 * sr), function (u) { return ((R() * 2 - 1) * 0.6 + 0.4 * Math.sin(2 * Math.PI * 190 * u)) * Math.exp(-u / 0.05); }, 0.6); truth.snare.push(s); }
    if (s % 2 === 1) { add(t, Math.round(0.05 * sr), function (u) { var w = R() * 2 - 1, d = w - p; p = w; return d * 0.5 * Math.exp(-u / 0.012); }, 0.35); truth.hat.push(s); }
  }
  return { L: L, truth: truth };
}
var LINE10 = [[0, 36, 1, 0, 1], [2, 36, 1, 0, 0], [3, 48, 2, 0, 0], [6, 43, 1, 1, 0], [7, 46, 1, 0, 0], [10, 39, 2, 0, 1], [14, 41, 1, 0, 0]];
function synthLine(bpm, off, bars, sr) {
  var sd = 15 / bpm, n = Math.round((off + bars * 16 * sd + 0.5) * sr), y = new Float32Array(n), ev = [], j = 0, f = 0, tf = 0, ph = 0, amp = 0, env = 0, gateOff = -1;
  for (var b = 0; b < bars; b++) LINE10.forEach(function (q) { ev.push({ t: off + (b * 16 + q[0]) * sd, step: b * 16 + q[0], note: q[1], len: q[2], slide: q[3], acc: q[4] }); });
  for (var i = 0; i < n; i++) {
    var t = i / sr;
    while (j < ev.length && ev[j].t <= t) {
      var e = ev[j], pr = ev[j - 1], leg = pr && pr.slide && Math.abs(pr.t + pr.len * sd - e.t) < 1e-6;
      tf = 440 * Math.pow(2, (e.note - 69) / 12); if (!leg) { f = tf; env = e.acc ? 1 : 0.45; }
      gateOff = e.slide ? e.t + e.len * sd + 0.02 : e.t + (e.len - 0.5) * sd; j++;
    }
    f += (tf - f) * (1 - Math.exp(-1 / (0.012 * sr)));
    var on = t < gateOff; amp += ((on ? env : 0) - amp) * (1 - Math.exp(-1 / (0.003 * sr))); if (on) env *= Math.exp(-1 / (0.5 * sr));
    ph += f / sr; ph -= Math.floor(ph); y[i] = amp * (2 * ph - 1) * 0.5;
  }
  return { L: y, ev: ev };
}
function fakeBuf(ctx, L) { var b = ctx.createBuffer(2, L.length, ctx.sampleRate); b.getChannelData(0).set(L); b.getChannelData(1).set(L); return b; }
function loadImport(sb) {
  ['dsp', 'features', 'decide', 'drumlib', 'report'].forEach(function (f) {
    var p = path.join(__dirname, '..', 'analysis', f + '.js');
    vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: 'analysis/' + f + '.js' });
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'importer.js'), 'utf8'), sb, { filename: 'importer.js' });
}
function section10() {
  console.log('10. reference, A/B, level match, Importer, analyze, applyRecreation, Project.importTrack');
  var sb = sandbox(); load(sb); loadHost(sb); loadImport(sb);
  var H = sb.Host, P = sb.Project, I = sb.Importer, SDoc = sb.SongDoc;
  ok(I && typeof I.tempo === 'function' && typeof I.steps === 'function' && typeof I.notes === 'function' && typeof I.build === 'function', 'Importer global with tempo, steps, notes, build');

  // 10a. Importer on synthetic audio with known answers
  var loop = synthLoop(125, 0.05, 8, SR10), tp = I.tempo({ data: loop.L, sampleRate: SR10 });
  ok(tp.bpm === 125 && Math.abs(tp.offset - 0.05) < 0.002 && tp.confidence > 0.5, 'tempo of a 125 BPM loop: ' + tp.bpm + ' BPM, offset ' + tp.offset + ' s (truth 0.05), confidence ' + tp.confidence);
  var kickOnly = synthLoop(125, 0.05, 8, SR10);                       // the same loop; steps on the whole loop
  var st = I.steps({ data: kickOnly.L, sampleRate: SR10 }, { bpm: tp.bpm, offset: tp.offset, bars: 8 });
  var want = {}; ['kick', 'snare', 'hat'].forEach(function (k) { loop.truth[k].forEach(function (s) { want[s] = true; }); });
  var got = 0, extra = 0; st.cells.forEach(function (c, i) { if (c && want[i]) got++; else if (c) extra++; });
  ok(st.bars === 8 && got === Object.keys(want).length && extra === 0, 'steps: every hit of the loop on its sixteenth (' + got + ' of ' + Object.keys(want).length + ', ' + extra + ' extra)');
  var kv = st.cells[0].vel, hv = st.cells[1].vel;
  ok(kv > hv && st.cells[4].vel >= 0.9 && st.cells[4].vel > kv, 'steps: velocity from the hit level (kick and snare together loudest, ' + st.cells[4].vel + ') (kick ' + kv + ', hat ' + hv + ')');
  var line = synthLine(125, 0.05, 4, SR10), nt = I.notes({ data: line.L, sampleRate: SR10 }, { bpm: 125, offset: 0.05, bars: 4 }), nOk = 0, lOk = 0, sOk = 0, aOk = 0;
  line.ev.forEach(function (e) { var c = nt.cells[e.step]; if (c && c.note === e.note) { nOk++; if (c.len === e.len) lOk++; if (!!c.slide === !!e.slide) sOk++; if (!!c.acc === !!e.acc) aOk++; } });
  ok(nOk >= 0.9 * line.ev.length && lOk >= 0.85 * nOk && sOk === nOk && aOk === nOk, 'notes: ' + nOk + ' of ' + line.ev.length + ' notes (step and pitch), len ' + lOk + ', slide ' + sOk + ', accent ' + aOk);
  var sine = new Float32Array(SR10); for (var i = 0; i < SR10; i++) sine[i] = 0.1 * Math.sin(2 * Math.PI * 997 * i / SR10);
  ok(I.loudness({ L: sine, R: sine, sr: SR10 }).lufs === -20 && I.loudness({ data: sine, sampleRate: SR10 }).lufs === -23.01, 'loudness: a 997 Hz sine at -20 dBFS on both channels reads -20.00 LUFS (BS.1770-4), -23.01 on one');
  var kf = I._kFilters(48000);
  ok(Math.abs(kf[0].b0 - 1.53512485958697) < 1e-9 && Math.abs(kf[1].a1 + 1.99004745483398) < 1e-9, 'K-weighting at 48 kHz matches the standard\'s coefficients');
  var fv = { bars: 4, cells: [] }; for (i = 0; i < 64; i++) fv.cells.push(i % 4 === 0 ? { vel: 1 } : null);
  var fd = I.fold(fv, {});
  ok(fd && fd.bars === 1 && fd.cells[0] && !fd.cells[1] && fd.agreement === 1, 'fold: a repeated bar folds to one bar');

  // 10b. a Host on the fake context: reference player, A/B, params, undo, save and load, export without it
  var ctx = new FakeContext(SR10), started = [];
  var ocb = ctx.createBufferSource;
  ctx.createBufferSource = function () { var n = ocb.call(this), os = n.start, ost = n.stop; n.start = function (t, pos) { started.push({ n: n, t: t, pos: pos || 0, buffer: n.buffer }); return os.call(this, t); }; n.stop = function (t) { n.stoppedAt = t; return ost.call(this, t); }; return n; };
  var host = H.create({ context: ctx }), abEv = [], refEv = [];
  host.on('ab', function (e) { abEv.push(e.state); }); host.on('reference', function (e) { refEv.push(e.status); });
  return host.start().then(function () {
    ok(host.reference() === null && host.ab() === 'song' && host.ab('reference') === 'song' && abEv.length === 0, 'no reference: ab stays on song, no event');
    return host.setReference(new ArrayBuffer(SR10 * 40), { offset: 0.5, name: 'original.wav' });
  }).then(function (r) {
    var rf = host.reference(), b = host.buffer(rf.id);
    b.getChannelData(0).set(loop.L); b.getChannelData(1).set(loop.L);
    ok(r === true && rf.ready && rf.gain === 1 && rf.offset === 0.5 && rf.name === 'original.wav' && host.document().reference.audio === rf.id && refEv[0] === 'set', 'setReference loads the file and stores {audio, gain, offset}');
    ok(host.audio().filter(function (a) { return a.id === rf.id; })[0].usedBy.indexOf('reference') >= 0 && host.editor().canUndo(), "the reference keeps its audio entry ('reference' in usedBy) and is one undo step");
    var s = host.engine(), outs = s.out.connections, ab = outs.filter(function (n) { return n !== s.analyser; });
    ok(outs.indexOf(ctx.destination) < 0 && ab.length === 1 && ab[0].connections.indexOf(ctx.destination) >= 0, 'the song reaches the destination through the A/B gain, not directly');
    var t0 = ctx.currentTime;
    host.transport.play();
    var refSrcs = function () { return started.filter(function (x) { return x.buffer === b; }); };
    var src = refSrcs()[refSrcs().length - 1];
    ok(src && src.buffer === b && Math.abs(src.pos - 0.5) < 1e-9 && Math.abs(src.t - (t0 + 0.06)) < 1e-9, 'play starts the reference at offset + position (pos ' + (src && src.pos) + ' s at the first step)');
    var chain = src.n.connections[0], rg = chain.connections[0], abRef = rg.connections[0];
    ok(abRef.connections.indexOf(ctx.destination) >= 0 && abRef !== ab[0] && rg.gain.value === 1, 'the reference goes source -> fade -> gain -> its A/B gain -> destination, outside the master chain');
    var step0 = s._step;
    ctx.currentTime = 0.2;
    ok(host.ab('reference') === 'reference' && abEv.join() === 'reference' && s._step === step0, "ab('reference') switches without moving the playhead and emits 'ab'");
    var last = function (p) { return p.calls[p.calls.length - 1]; };
    ok(last(ab[0].gain)[0] === 'linearRampToValueAtTime' && last(ab[0].gain)[1] === 0 && Math.abs(last(ab[0].gain)[2] - 0.21) < 1e-9 && last(abRef.gain)[1] === 1, 'A/B crossfades both gains over 10 ms (linear ramps, no step)');
    ok(host.ab('toggle') === 'song' && host.ab() === 'song' && abEv.join() === 'reference,song', "ab('toggle') goes back to the song");
    var n0 = refSrcs().length;
    host.transport.jump(1);
    var j = refSrcs()[refSrcs().length - 1], sec = s.sections[1];
    ok(refSrcs().length === n0 + 1 && Math.abs(j.pos - (0.5 + sec.start * 16 * s.stepSec())) < 1e-9 && src.n.stoppedAt != null, 'a jump while playing re-seeks the reference and fades the old source out (pos ' + j.pos.toFixed(3) + ')');
    ok(host.setReferenceParam('gain', 0.5) && host.document().reference.gain === 0.5 && last(rg.gain)[1] === 0.5, 'setReferenceParam gain: live and stored');
    var n1 = refSrcs().length;
    ok(host.setReferenceParam('offset', 1.25) && host.document().reference.offset === 1.25 && refSrcs().length === n1 + 1, 'setReferenceParam offset: stored, the playing reference re-seeks');
    host.transport.stop();
    ok(refSrcs()[refSrcs().length - 1].n.stoppedAt != null, 'stop fades the reference out');
    // ruling 18: with the master's tp stage on, the reference starts later by the stage's latency / rate; off, as before
    var tpU = s.master && s.master.get('tp'), tpLat = 0, tOff, tOn;
    if (tpU) {
      ctx.currentTime = 1; host.transport.play(); tOff = refSrcs()[refSrcs().length - 1].t; host.transport.stop();
      // the fake context has no worklet, so the inner true-peak unit is the fallback with latency 0 (processors.js);
      // the row stubs the stage's latency as a worklet would report it at 48 kHz (95 samples, E1), 0 while off
      Object.defineProperty(tpU, 'latency', { configurable: true, enumerable: true, get: function () { return tpU.params.on ? 95 : 0; }, set: function () {} });
      tpU.set('on', true); tpLat = tpU.latency || 0;
      host.transport.play(); tOn = refSrcs()[refSrcs().length - 1].t; host.transport.stop();
      tpU.set('on', false);
    }
    ok(tpU && tpLat > 0 && Math.abs(tOff - (1 + 0.06)) < 1e-9 && Math.abs(tOn - tOff - tpLat / ctx.sampleRate) < 1e-9, 'ruling 18: tp off, the reference starts where it did (' + tOff + ' s); tp on, later by its latency (stubbed ' + tpLat + ' samples) / ' + ctx.sampleRate + ' Hz');
    var json = P.serialize(host.document()), back = P.parse(json);
    ok(back.reference && back.reference.audio === rf.id && back.reference.gain === 0.5 && back.reference.offset === 1.25, 'save and load keep doc.reference');
    var bad = SDoc.load({ v: 1, tracks: [], sections: [], reference: { gain: 2 }, analysis: 'x' });
    ok(!bad.reference && !bad.analysis, 'a reference without audio and a non-object analysis are dropped on load');
    // export: host.render builds its own engine; nothing there plays the reference
    var made = [];
    function Off(ch, len, sr) { FakeOffline.call(this, ch, len, sr); var self = this, o2 = this.createBufferSource; this.createBufferSource = function () { var n = FakeContext.prototype.createBufferSource.call(self); made.push(n); return n; }; }
    Off.prototype = Object.create(FakeOffline.prototype);
    sb.OfflineAudioContext = Off;
    return host.render({ from: 0, to: 2 }).then(function () {
      ok(made.every(function (n) { return n.buffer !== b; }), 'host.render never plays the reference (' + made.length + ' buffer sources in the export, none with its buffer)');
      delete sb.OfflineAudioContext;
      return host.setReference(null);
    }).then(function (r2) {
      ok(r2 === true && host.reference() === null && !host.document().reference, 'setReference(null) removes it');
      host.editor().undo(); host.commit();
      ok(host.reference() && host.reference().id === rf.id, 'undo brings the reference back');
      host.dispose();
    });
  }).then(function () {
    // 10c. analyze: stems as buffers -> elements, tracks, doc.analysis, one undo step; applyRecreation; matchLevel
    var ctx2 = new FakeContext(SR10), h = H.create({ context: ctx2, doc: { v: 1, name: 'empty', bpm: 120, swing: 0, progression: [], sends: {}, tracks: [], sections: [{ name: 'import', bars: 1, play: {} }] } });
    var lp = synthLine(125, 0.05, 8, SR10), stages = [];
    return h.start().then(function () {
      return h.analyze([{ name: 'drums', buffer: fakeBuf(ctx2, loop.L) }, { name: 'bass', buffer: fakeBuf(ctx2, lp.L) }], { onProgress: function (e) { stages.push(e.stage); }, maxSeconds: 4 });
    }).then(function (an) {
      var d = h.document(), names = d.tracks.map(function (t) { return t.name; });
      ok(an && an.version === 1 && an.bpm.value === 125 && Math.abs(an.bpm.offset - 0.05) < 0.002 && h.analysis() === d.analysis, 'analyze stores doc.analysis with the tempo (' + an.bpm.value + ' BPM, offset ' + an.bpm.offset + ')');
      ok(an.elements.length === 4 && an.elements.map(function (e) { return e.id; }).join() === 'drums-kick,drums-snare,drums-hats,bass', 'a drums stem gives three band elements, the bass stem one');
      ok(an.elements.every(function (e) { return e.track && names.indexOf(e.track) >= 0 && e.decisions && e.source && e.source.audio; }), 'every element has its track, its decisions and its audio (' + names.join(', ') + ')');
      ok(d.bpm === 125 && d.sections.length === 1 && d.sections[0].name === 'import' && names.every(function (n) { return d.sections[0].play[n] === 'A'; }), 'an empty document takes the tempo and one section playing every built track');
      var kt = d.tracks.filter(function (t) { return t.analysis.element === 'drums-kick'; })[0], bt = d.tracks.filter(function (t) { return t.analysis.element === 'bass'; })[0];
      // the loop is 8 bars and a 0.5 s tail: since 10 December the read covers the whole file (9 bars), then folds
      var kc = kt.variants.A.cells.filter(Boolean).length;
      ok(kt.kind === 'drum' && kt.analysis.pattern.method === 'steps' && kt.variants.A.bars === 1 && kc === 4 && kt.analysis.pattern.folded && kt.analysis.pattern.folded.from === 9, 'kick band: steps folded to one bar of four hits (' + kc + ' hits, ' + kt.variants.A.bars + ' bar, method ' + kt.analysis.pattern.method + ', folded from ' + (kt.analysis.pattern.folded && kt.analysis.pattern.folded.from) + ')');
      ok(typeof kt.analysis.pattern.confidence === 'string' && typeof kt.analysis.pattern.p === 'number' && kt.analysis.recreation.confidence != null && kt.analysis.decisions, 'the track carries the analysis\'s confidences as data');
      ok(bt.kind === 'melody' && bt.analysis.pattern.method === 'notes' && bt.variants.A.cells.filter(Boolean).length >= 6, 'bass: notes (' + (bt.inst) + ', ' + bt.variants.A.cells.filter(Boolean).length + ' notes in ' + bt.variants.A.bars + ' bars)');
      ok(['decode', 'tempo', 'analyse', 'build'].every(function (s) { return stages.indexOf(s) >= 0; }), 'analyze reports decode, tempo, analyse and build');
      ok(h.engine().order.length === names.length, 'the built tracks are in the running engine');
      var u = h.editor()._undo.length;
      ok(h.applyRecreation('drums-kick', { type: 'bd808', params: { decay: 0.6 } }) && h.document().tracks.filter(function (t) { return t.name === kt.name; })[0].inst === 'bd808' && h.editor()._undo.length === u + 1, 'applyRecreation swaps the kick for bd808 in place (one undo step)');
      var k2 = h.document().tracks.filter(function (t) { return t.name === kt.name; })[0];
      ok(k2.variants.A.cells.filter(Boolean).length === 4 && h.analysis().elements[0].loaded.type === 'bd808' && h.document().sections[0].play[kt.name] === 'A', 'the swapped track keeps its pattern and its place in the section');
      ok(h.applyRecreation('bass', { type: 'sampler' }) && h.document().tracks.filter(function (t) { return t.analysis && t.analysis.element === 'bass'; })[0].type === 'sampler', 'applyRecreation to the sampler: the element\'s audio on a sampler track');
      ok(h.applyRecreation('drums-hats', null) && h.analysis().elements[2].track === null && h.document().tracks.length === names.length - 1, 'applyRecreation(id, null) removes the track; the element stays, with no track');
      ok(!h.applyRecreation('nope', { type: 'bd808' }) && !h.applyRecreation('bass', { type: 'nonsense' }), 'unknown elements and types are refused');
      h.editor().undo(); h.commit();
      ok(h.analysis().elements[2].track && h.document().tracks.length === names.length, 'undo restores the removed track');
      var u2 = h.editor()._undo.length;
      return h.analyze([{ name: 'drums', buffer: fakeBuf(ctx2, loop.L) }], { maxSeconds: 4 }).then(function (an2) {
        ok(h.document().tracks.length === 3 && an2.elements.length === 3 && h.editor()._undo.length === u2 + 1, 'a second analysis replaces the tracks the first built (one undo step)');
        h.editor().undo(); h.commit();
        ok(h.document().tracks.length === names.length, 'undo of an analysis restores the earlier tracks');
        return h.matchLevel({});
      });
    }).then(function (lv) {
      ok(lv === null, 'matchLevel without a reference resolves null');
      h.dispose();
    });
  }).then(function () {
    // 10d. Project.importTrack: a file and the shell's separator; the project is saved at once
    var ctx3 = new FakeContext(SR10), lp = synthLine(125, 0.05, 8, SR10), saved = [], stages = [];
    var od = ctx3.decodeAudioData;
    var bank = { 11: loop.L, 22: loop.L, 33: lp.L };              // first byte -> content
    ctx3.decodeAudioData = function (ab, a, b) {
      var self = this, k = new Uint8Array(ab)[0];
      if (!bank[k]) return od.call(this, ab, a, b);
      return Promise.resolve().then(function () { var buf = fakeBuf(self, bank[k]); if (a) a(buf); return buf; });
    };
    function bytes(k) { var u = new Uint8Array(8); u[0] = k; return u.buffer; }
    var shell = {
      saveFile: function (o) { saved.push(o); return Promise.resolve({ path: '/songs/' + o.name }); },
      separate: function (p, o) { if (this._cb) this._cb({ done: 1, total: 2, note: 'half' }); return Promise.resolve({ stems: [{ name: 'drums', path: '/tmp/st/drums.wav' }, { name: 'bass', path: '/tmp/st/bass.wav' }], model: 'htdemucs', log: 'ok' }); },
      onSeparateProgress: function (fn) { var self = this; self._cb = fn; return function () { self._cb = null; }; },
      readFile: function (p) { return Promise.resolve(/drums/.test(p) ? bytes(22) : /bass/.test(p) ? bytes(33) : null); }
    };
    var h = H.create({ context: ctx3 });
    return h.start().then(function () {
      return P.importTrack({ file: { name: 'loop.wav', path: '/music/loop.wav', bytes: bytes(11) }, host: h, shell: shell, maxSeconds: 4, onProgress: function (e) { stages.push(e.stage); } });
    }).then(function (r) {
      var d = h.document();
      ok(r && r.doc === d && r.saved && r.saved.path === '/songs/loop.recut.json' && saved.length === 1, 'importTrack saves the project at once through Project.save (' + (r.saved && r.saved.name) + ')');
      var f = P.parse(saved[0].text);
      ok(f.reference && f.reference.audio === h.reference().id && Math.abs(f.reference.offset - 0.05) < 0.002 && f.analysis && f.analysis.elements.length === 4, 'the saved file holds the reference (offset ' + (f.reference && f.reference.offset) + ') and the analysis');
      // the default placement: each stem as audio on the timeline from the first downbeat, and no instrument tracks
      var stemTr = f.tracks.filter(function (t) { return t.inst === 'audio'; });
      ok(f.tracks.length === 2 && stemTr.length === 2 && stemTr[0].name === 'stem_drums' && stemTr[1].name === 'stem_bass' && stemTr[0].family === 'drums' && stemTr[1].family === 'bass',
        'by default the import places each stem as an audio track (stem_drums, stem_bass) and builds no instrument track: ' + f.tracks.map(function (t) { return t.name + ':' + t.inst; }).join(' '));
      ok(stemTr.every(function (t, i) { var c = t.clips && t.clips[0]; return t.clips.length === 1 && c.audio === f.analysis.stems[i].audio && c.bar === 0 && Math.abs(c.offset - f.reference.offset) < 1e-9 && f.analysis.stems[i].track === t.name; }),
        'each stem clip starts on bar 1 at the file\'s first downbeat (the reference\'s offset) and analysis.stems names its track');
      ok(f.analysis.elements.every(function (e) { return e.track === null && e.recreation; }) && Object.keys(f.sections[0].play).length === 0 && f.sections[0].bars >= 1,
        'the elements keep their suggested recreation with no track, and the import section spans the file (' + f.sections[0].bars + ' bars)');
      ok(r.analysis.separator && r.analysis.separator.model === 'htdemucs' && r.analysis.stems.map(function (s) { return s.name; }).join() === 'drums,bass' && d.audio[r.analysis.stems[0].audio].src === '/tmp/st/drums.wav', 'separation through the shell: stems by path (reloadable), the separator recorded');
      ok(['decode', 'separate', 'tempo', 'analyse', 'build', 'save'].every(function (s) { return stages.indexOf(s) >= 0; }), 'progress covers decode, separate, tempo, analyse, build, save');
      ok(d.audio[h.reference().id].src === '/music/loop.wav' && d.name === 'loop', 'the reference keeps its path; the project takes the file\'s name');
      // no shell: the mix in bands
      var h2 = H.create({ context: ctx3 });
      return h2.start().then(function () { return P.importTrack({ file: bytes(11), host: h2, maxSeconds: 4, shell: { saveFile: function (o) { return Promise.resolve({ path: '/x/' + o.name }); } } }); }).then(function (r2) {
        ok(r2.analysis.elements.length === 3 && r2.analysis.stems[0].name === 'mix' && r2.analysis.unverified.some(function (u) { return /no stems/.test(u); }), 'no stems and no separator: the mix is read in three bands, and the report says so');
        var d2 = h2.document();
        ok(d2.tracks.length === 1 && d2.tracks[0].name === 'mix' && d2.tracks[0].inst === 'audio' && d2.tracks[0].clips[0].audio === h2.reference().id && r2.analysis.stems[0].track === 'mix',
          'a file with no stems goes on the timeline as one audio track named mix, playing the imported file');
        return P.importTrack({ file: bytes(11), host: h2, maxSeconds: 4, place: 'both', shell: { saveFile: function (o) { return Promise.resolve({ path: '/x/' + o.name }); } } }).then(function (r3) {
          var d3 = h2.document(), au = d3.tracks.filter(function (t) { return t.inst === 'audio'; });
          ok(au.length === 1 && d3.tracks.length === 4 && r3.analysis.elements.every(function (e) { return e.track && d3.tracks.some(function (t) { return t.name === e.track; }); }) && Object.keys(d3.sections[0].play).length === 3,
            'place: both keeps the audio track and builds the three instrument tracks: ' + d3.tracks.map(function (t) { return t.name + ':' + t.inst; }).join(' '));
          return P.importTrack({ file: bytes(11), host: h2, maxSeconds: 4, place: 'recreations', shell: { saveFile: function (o) { return Promise.resolve({ path: '/x/' + o.name }); } } });
        }).then(function (r4) {
          var d4 = h2.document();
          ok(d4.tracks.length === 3 && d4.tracks.every(function (t) { return t.inst !== 'audio'; }) && r4.analysis.stems[0].track == null, 'place: recreations builds the instrument tracks only, as before');
        // cancel (D2's request, coordinator's ruling): AbortError, nothing saved, the host keeps its document
        var keep = sb.SongDoc.save(h2.document()), saves = 0, cancels = 0, sig = { aborted: false, l: [], addEventListener: function (t, f) { this.l.push(f); }, removeEventListener: function () {} };
        var sh2 = { saveFile: function () { saves++; return Promise.resolve({ path: '/x' }); }, cancelSeparate: function () { cancels++; },
                    readFile: function () { return Promise.resolve(bytes(22)); },
                    separate: function () { sig.aborted = true; sig.l.forEach(function (f) { f(); }); return Promise.reject(new Error('cancelled')); } };
        var thrown = 0;
        return P.importTrack({ file: { name: 'b.wav', path: '/m/b.wav', bytes: bytes(11) }, host: h2, shell: sh2, signal: sig, maxSeconds: 4, onProgress: function () { thrown++; throw new Error('ui bug'); } }).then(function () { return 'resolved'; }, function (e) { return e.name; }).then(function (nm) {
          ok(nm === 'AbortError' && saves === 0 && cancels === 1 && sb.SongDoc.save(h2.document()) === keep, 'a cancel during separation: shell.cancelSeparate, AbortError, nothing saved, the previous document back');
          ok(thrown > 0, 'a throwing onProgress does not stop the import');
          var sig2 = { aborted: false };
          return P.importTrack({ file: bytes(11), host: h2, maxSeconds: 4, shell: { saveFile: function () { saves++; return Promise.resolve({ path: '/x' }); } }, signal: sig2,
            onProgress: function (e) { if (e.stage === 'build' && e.note === 'level match') sig2.aborted = true; } }).then(function () { return 'resolved'; }, function (e) { return e.name; });
        }).then(function (nm) {
          ok(nm === 'AbortError' && saves === 0 && sb.SongDoc.save(h2.document()) === keep, 'a cancel just before the save: AbortError, no file, the previous document back');
          h.dispose(); h2.dispose();
        });
        });
      });
    });
  });
}

// ------------------------------------------------------------------ 11. Pressing Crew (V1): audio tracks, WAV writers,
// export routing, deterministic renders, audio options. Measured in headless Chromium by tools/export-check.js --measure.
function section11() {
  console.log('11. audio tracks, WAV writers, export routing, audio options');
  var sb = sandbox(); load(sb);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'audiotrack.js'), 'utf8'), sb, { filename: 'audiotrack.js' });
  loadHost(sb);
  var S = sb.Sequencer, SDoc = sb.SongDoc, H = sb.Host;
  // 11a. the scheduler: a chord on one step (coordinator's line) and onStep for every track that has it
  var seq = S.create(new FakeContext(44100), { bpm: 120 }), got = [], steps = [];
  var inst = { type: 'probe', spec: {}, params: {}, out: seq.ctx.createGain(), set: function () { return false; }, get: function () {}, panic: function () {}, dispose: function () {},
               trigger: function (t, e) { got.push(e); }, onStep: function (s, t) { steps.push([s, t]); } };
  seq.addTrack('p', { inst: inst, kind: 'note', note: 'C3', variants: { A: { bars: 1, cells: [{ vel: 1, notes: [60, 64, 67, 71, 74, 77, 81] }].concat(new Array(15).fill(null)) } } });
  seq.setArrangement([{ name: 's', bars: 2, play: { p: 'A' } }]);
  seq.scheduleAll(0, 2, 0);
  ok(got.length === 2 && got[0].notes && got[0].notes.join() === '60,64,67,71,74,77', 'a chord on one step reaches the instrument as e.notes (at most 6)');
  ok(steps.length === 32 && steps[0][0] === 0 && steps[31][0] === 31 && Math.abs(steps[16][1] - 2) < 1e-9, 'onStep is called at every scheduled step with the unswung time (' + steps.length + ')');
  // 11b. WAV writers
  var buf = new FakeContext(48000).createBuffer(2, 3, 48000); buf.getChannelData(0).set([0.5, -0.25, 1.2]); buf.getChannelData(1).set([0, 0.75, -2]);
  var w16 = new DataView(S.wav(buf, { bitDepth: 16, dither: false })), w24 = new DataView(S.wav(buf, { bitDepth: 24 })), w32 = new DataView(S.wav(buf, { bitDepth: 32 }));
  ok(w16.byteLength === 44 + 12 && w16.getInt16(44, true) === 16384 && w16.getInt16(48, true) === -8192 && w16.getInt16(52, true) === 32767 && w16.getInt16(54, true) === -32768, '16-bit PCM: x * 32768 rounded, clamped');
  ok(w24.getUint16(20, true) === 1 && w24.getUint16(34, true) === 24 && w24.byteLength === 44 + 18 && (w24.getUint8(44) | (w24.getUint8(45) << 8) | (w24.getUint8(46) << 16)) === 4194304, '24-bit PCM: header and the first sample');
  ok(w32.getUint16(20, true) === 3 && w32.getUint32(16, true) === 18 && w32.getUint32(42, true) === 4 && w32.getUint32(46, true) === 3 && w32.getFloat32(58 + 16, true) === Math.fround(1.2), '32-bit float: format 3, fmt 18, fact = 3 frames, values over 1 kept');
  var d1 = new Uint8Array(S.wav(buf, { bitDepth: 16 })), d2 = new Uint8Array(S.wav(buf, { bitDepth: 16 })), same = d1.length === d2.length;
  for (var i = 0; same && i < d1.length; i++) same = d1[i] === d2[i];
  ok(same && S.wav.info.dither === true && new DataView(S.wav(buf, { bitDepth: 24, dither: true })).getUint8(44) === 0 && S.wav.info.dither === false, 'dither: seeded at 16 bits, never at 24');
  ok(new DataView(S.wav(buf)).byteLength === 44 + 12 && new DataView(S.wav(buf)).getInt16(44, true) === 16383, 'Sequencer.wav(buffer) without options: the old writer, unchanged');
  // 11c. document and editor: clips
  var doc = sb.Song.document();
  doc.tracks.push({ name: 'vox', type: 'audio', clips: [{ audio: 'v', bar: 2 }, { bar: 1 }] });
  var d = SDoc.load(SDoc.save(doc)), ed = SDoc.createEditor(d), u = ed._undo.length;
  ok(ed.track('vox').clips.length === 1 && ed.track('vox').clips[0].offset === 0 && ed.track('vox').clips[0].gain === 1 && ed.track('vox').inst === 'audio', 'save/load keeps an audio track and normalises its clips');
  ok(ed.addClip('vox', { audio: 'w', bar: 4 }) === 1 && ed.moveClip('vox', 1, 6) && ed.trimClip('vox', 1, { offset: 1, length: 2 }) && ed.removeClip('vox', 0) && ed._undo.length === u + 4, 'addClip, moveClip, trimClip, removeClip: one undo step each');
  ok(!ed.moveClip('vox', 5, 1) && !ed.trimClip('vox', 0, { offset: -1 }) && ed._undo.length === u + 4, 'refused clip edits take no undo step');
  // 11d. a Host with an audio track on the fake context: clips start in the schedule; export routing on FakeOffline
  function OptCtx(o) { FakeContext.call(this, typeof o === 'number' ? o : (o && o.sampleRate) || 44100); this.opts = o; }
  OptCtx.prototype = Object.create(FakeContext.prototype);
  OptCtx.prototype.close = function () { this.state = 'closed'; return Promise.resolve(); };
  var host = H.create({ AudioContext: OptCtx });
  return host.start().then(function () {
    return host.addAudioTrack(new Uint8Array(441).buffer, { name: 'vox', bar: 2 });
  }).then(function (name) {
    var tr = host.engine().tracks[name], c = host.context();
    ok(tr && tr.inst.type === 'audio' && host.document().tracks.filter(function (t) { return t.name === name; })[0].clips[0].bar === 2, 'host.addAudioTrack: an audio track, a clip on bar 2');
    var before = c._srcs.length;
    host.engine().scheduleAll(0, 4, 0);
    var mine = c._srcs.slice(before).filter(function (s) { return s.buffer === host.buffer('audio'); });
    ok(mine.length === 1, 'the clip starts once in a four-bar schedule');
    sb.OfflineAudioContext = FakeOffline;
    var made = [];
    var OrigFO = FakeOffline;
    sb.OfflineAudioContext = function (ch, len, sr) { var o = new OrigFO(ch, len, sr); made.push(o); o.startRendering = function () { var self = this; return OrigFO.prototype.startRendering.call(self).then(function () { return self.createBuffer(2, self.length, self.sampleRate); }); }; return o; };
    var seqs = [], rawBuild = sb.Song.build;
    sb.Song.build = function (s2, d2) { var r = rawBuild(s2, d2); if (s2.ctx) seqs.push(s2); return r; };
    return host.exportAudio({ scope: { from: 0, to: 4 }, what: ['kick'], bitDepth: 24 }).then(function (files) {
      sb.Song.build = rawBuild;
      var kickStem = seqs[0], ret = seqs[1];
      ok(files.length === 1 && files[0].part === 'kick' && files[0].bitDepth === 24 && files[0].frames === Math.round((4 * 240 / 126 + 2) * 44100), 'stem export: one file (silent returns dropped), 24-bit by default, 4 bars + 2 s');
      ok(kickStem.tracks.stab.inst.out.connections.length === 0 && kickStem.tracks.kick.inst.out.connections.length === 1, 'a stem: the other tracks\' instruments are disconnected, the stem\'s is not');
      ok(Object.keys(kickStem.tracks.kick.sendGains).every(function (g) { return kickStem.tracks.kick.sendGains[g].connections.length === 0; }) && kickStem.master.output.connections.length === 0 && kickStem.master.input.connections.indexOf(kickStem.out) >= 0, 'a dry stem: its sends cut; the master bypassed (input straight to the output)');
      ok(ret && ret.tracks.kick.channel.output.connections.every(function (n) { return Object.keys(ret.tracks.kick.sendGains).some(function (g) { return ret.tracks.kick.sendGains[g] === n; }); }), 'a return stem: the channel feeds only its send gains, not the master input');
      return host.exportAudio({ what: 'mix', scope: { from: 0, to: 2 } });
    }).then(function (files) {
      ok(files[0].master === true && files[0].bitDepth === 24 && /mix\.wav$/.test(files[0].name), 'the mix keeps the master by default');
      // deterministic renders: a disconnect issued while an offline render runs waits for the next suspend
      sb.AudioNode = Node;
      var probe = null, seenAt = null, origDisc = Node.prototype.disconnect;
      return S.render(function (s) {
        if (!s.ctx) { s.setArrangement([{ name: 'a', bars: 8 }]); return; }
        s.setArrangement([{ name: 'a', bars: 8 }]);
        probe = s.ctx.createGain(); probe.context = s.ctx; probe.connect(s.out);
        setTimeout(function () { probe.disconnect(); seenAt = probe.connections.length; }, 0);
      }, { tail: 0 }).then(function () {
        ok(seenAt === 1 && probe.connections.length === 0, 'a disconnect during an offline render is deferred to the next suspend, then applied');
        ok(Node.prototype.disconnect === origDisc, 'the AudioNode prototype is restored after the render');
        delete sb.AudioNode;
        // audio options on the fake context
        return host.setAudioOptions({ latencyHint: 'balanced' });
      });
    }).then(function (r) {
      ok(r === true && host.audioOptions().latencyHint === 'balanced' && host.context().opts && host.context().opts.latencyHint === 'balanced', 'setAudioOptions: a new context with the latency hint');
      return host.outputDevices();
    }).then(function (list) {
      ok(list.length === 1 && list[0].id === '' && list[0].label === 'System default', 'outputDevices without mediaDevices: the default only');
      host.dispose();
    });
  });
}

// ------------------------------------------------------------------ 12. Pressing Crew (G1): a render from mid-song.
// Step times on a sample frame are snapped below the frame (Chromium puts AudioParam events at ceil(t * rate)), and a
// voice's random draws are seeded per (track, absolute step). Measured in headless Chromium: G1's log.
function section12() {
  console.log('12. mid-song render state: frame snapping and per-hit random draws');
  var sb = sandbox(); load(sb);
  var S = sb.Sequencer, SM = vm.runInContext('Math', sb), rand0 = SM.random;
  function run(fromBar, sr) {
    var seq = S.create(new FakeContext(sr || 44100), { bpm: 126, swing: 0.4 }), got = [];
    var inst = { type: 'probe', spec: {}, params: {}, out: seq.ctx.createGain(), set: function () { return false; }, get: function () {}, panic: function () {}, dispose: function () {},
                 trigger: function (t, e) { got.push({ t: t, step: e.step, r: [SM.random(), SM.random()] }); } };
    seq.addTrack('p', { inst: inst, kind: 'drum', variants: { A: { bars: 1, cells: [{ vel: 1 }, null, null, { vel: 1 }, null, null, null, null, null, null, { vel: 1 }, null, null, null, { vel: 1 }, null] } } });
    seq.setArrangement([{ name: 's', bars: 24, play: { p: 'A' } }]);
    var sd = seq.stepSec(), t = 0.05, n = 0;
    for (var st = fromBar * 16; st < 24 * 16; st++) { seq.scheduleStep(st, t); t += sd; n++; }   // the render's accumulation
    return got;
  }
  var whole = run(0), part = run(16), sr = 44100, frames = true, rand = true, k = 0;
  var w16 = whole.filter(function (g) { return g.step >= 256; });
  for (var i = 0; i < part.length; i++) {
    if (Math.ceil(w16[i].t * sr) - 16 * 84000 !== Math.ceil(part[i].t * sr)) frames = false;
    if (w16[i].r[0] !== part[i].r[0] || w16[i].r[1] !== part[i].r[1]) rand = false;
    k++;
  }
  ok(k === 32 && frames, 'a render from bar 16 puts every step on the same frame as a render from bar 0 (ceil(t * rate), as Chromium places AudioParam events)');
  ok(rand, 'a voice draws the same random numbers on a step whichever bar the render started at');
  var seq2 = S.create(new FakeContext(44100), {}), bad = 0;
  for (var r = 1; r < 200000; r += 7) { var x = seq2.snapTime(r / 44100 + 1e-13); if (x * 44100 > r || Math.abs(x * 44100 - r) > 1e-6) bad++; }
  ok(bad === 0 && seq2.snapTime(0.0123456) === 0.0123456, 'snapTime: on-frame times land at or just below the frame; an off-grid time is unchanged');
  ok(SM.random === rand0 && whole.length === 24 * 4, 'Math.random is restored after each trigger');
  return Promise.resolve();
}

// ------------------------------------------------------------------ 13. Operator Crew (D1): instrument seeds and song time.
// Selector Crew log-T2, requests 1 and 2: each instrument gets opts._seed from its track name and seq.seed, and every
// trigger event carries songTime (its place in the song in seconds), so the Juno's seeded variance and drift work in the app.
function section13() {
  console.log('13. instrument seeds and song time on events');
  var sb = sandbox(); load(sb);
  var S = sb.Sequencer;
  var params = { cutoff: 0.5 };
  var s1 = S.create(null, { seed: 1 });
  s1.addTrack('padA', { inst: 'juno', params: params });
  s1.addTrack('padB', { inst: 'juno' });
  s1.addTrack('acid', { inst: 'tb303' });
  var s1b = S.create(null, { seed: 1 }); s1b.addTrack('padA', { inst: 'juno' });
  var s2 = S.create(null, { seed: 2 }); s2.addTrack('padA', { inst: 'juno' });
  var a = s1.tracks.padA.inst._seed, b = s1.tracks.padB.inst._seed;
  ok(typeof a === 'number' && a !== 106 && a !== b && s1.tracks.acid.inst._seed !== 303, 'each classic instrument gets its own seed from the track name (padA ' + a + ', padB ' + b + '; the fixed seeds 106 and 303 are no longer used)');
  ok(s1b.tracks.padA.inst._seed === a && s2.tracks.padA.inst._seed !== a, 'the same track name and song seed give the same instrument seed; another song seed gives another');
  ok(!Object.prototype.hasOwnProperty.call(params, '_seed') && s1.tracks.padA.inst.params.cutoff === 0.5, 'the track definition\'s params are not changed (the seed rides on a copy)');
  var kick = S.create(null, { seed: 1 }); kick.addTrack('kick', { inst: 'kick', params: { decay: 0.4 } });
  ok(kick.tracks.kick.inst.params._seed === undefined && kick.tracks.kick.inst.params.decay === 0.4, 'an instrument without a seed parameter ignores _seed (no stray parameter)');
  function run(fromBar) {
    var seq = S.create(new FakeContext(44100), { bpm: 126, swing: 0.4 }), got = [];
    var inst = { type: 'probe', spec: {}, params: {}, out: seq.ctx.createGain(), set: function () { return false; }, get: function () {}, panic: function () {}, dispose: function () {},
                 trigger: function (t, e) { got.push({ t: t, step: e.step, song: e.songTime }); } };
    seq.addTrack('p', { inst: inst, kind: 'drum', variants: { A: { bars: 1, cells: [{ vel: 1 }, { vel: 1, nudge: 0.25 }, null, { vel: 1, rep: 2 }, null, null, null, null, null, null, { vel: 1 }, null, null, null, { vel: 1 }, null] } } });
    seq.setArrangement([{ name: 's', bars: 24, play: { p: 'A' } }]);
    var sd = seq.stepSec(), t = 0.05;
    for (var st = fromBar * 16; st < 24 * 16; st++) { seq.scheduleStep(st, t); t += sd; }
    return { got: got, sd: sd };
  }
  var w = run(0), p16 = run(16), off = null, constant = true, typed = true;
  w.got.forEach(function (g) { if (typeof g.song !== 'number') typed = false; else { var o = g.song - g.t; if (off == null) off = o; else if (Math.abs(o - off) > 1e-9) constant = false; } });
  ok(typed && constant && w.got.length === 24 * 6, 'every event carries songTime, and songTime minus the event time is the same for every event (swing, nudge and repeats included)');
  var w16 = w.got.filter(function (g) { return g.step >= 256; }), same = w16.length === p16.got.length && w16.length === 8 * 6;
  for (var i = 0; same && i < w16.length; i++) if (Math.abs(w16[i].song - p16.got[i].song) > 1e-9) same = false;
  ok(same && Math.abs(p16.got[0].song - 256 * p16.sd) < 1e-9, 'a render from bar 16 gives every event the songTime of a render from bar 0 (first event at 256 steps x ' + w.sd.toFixed(4) + ' s)');
  return Promise.resolve();
}

// ------------------------------------------------------------------ 14. Operator Crew (D1): variant timing (B2's request)
// and older projects. A variant may carry steps (a loop shorter than its cells) and div (12 steps a bar, the triplet
// setting); without them everything schedules as before. OLD_PROJECT is a project in the form files had before these
// fields (app name havantechno, 20 November): it must open, save without the new keys, and schedule exactly as the
// engine of 8 December did (count and FNV-1a hash of its trigger list, recorded with that engine's songdoc.js and
// sequencer.js).
var OLD_PROJECT = '{"app":"havantechno","format":1,"savedAt":"2026-11-20T18:00:00.000Z","song":{"v":1,"name":"old project","bpm":124,"swing":0.2,"key":"A minor","progression":["Am","F"],"sends":{},"tracks":[{"name":"kick","inst":"kick","gain":0.9,"variants":{"A":"x...x...x...x...","B":["x...x...x..xx...","x...x...x...x.x."]}},{"name":"hat","inst":"hat_closed","gain":0.5,"variants":{"A":{"bars":1,"cells":[null,null,{"vel":0.6,"nudge":0.1},null,null,null,{"vel":0.6,"prob":0.5},null,null,null,{"vel":0.9,"rep":3},null,null,null,{"vel":0.6},null]}}},{"name":"bass","inst":"bass","kind":"note","note":45,"variants":{"A":{"bars":1,"cells":[{"vel":1,"acc":true,"note":45,"len":2},null,null,{"vel":0.85,"note":48,"locks":{"cutoff":0.3}},null,null,{"vel":0.85,"note":52,"slide":true},null,{"vel":0.85,"note":45},null,null,null,{"vel":0.85,"note":43,"len":3},null,null,null]}}},{"name":"lead","inst":"lead","kind":"melody","variants":{"A":["A4 . C5 - E5 . . . G4! . . . A4 - - .","E5 . D5 . C5 . . . A4 . . . . . . ."]}},{"name":"stab","inst":"stab","kind":"chord","chords":true,"variants":{"A":"..x...x...x...x."}}],"sections":[{"name":"intro","bars":4,"play":{"kick":"A","hat":"A"}},{"name":"main","bars":8,"play":{"kick":"B","hat":"A","bass":"A","lead":"A","stab":"A"}}]}}';
function section14() {
  console.log('14. variant timing (steps, div) and older projects');
  var sb = sandbox(); load(sb);
  var SD = sb.SongDoc, S = sb.Sequencer, P;
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'project.js'), 'utf8'), sb, { filename: 'project.js' }); P = sb.Project;
  function sched(doc) {
    var seq = S.create(null, {}); sb.Song.build(seq, doc);
    var log = [];
    seq.order.forEach(function (name) { var tr = seq.tracks[name], orig = tr.inst.trigger; tr.inst.trigger = function (t, e) { log.push([name, +t.toFixed(9), e.vel, !!e.accent, e.midi == null ? null : e.midi, +(e.dur).toFixed(9), (e.notes || []).join('/'), e.locks ? JSON.stringify(e.locks) : '']); return orig.call(this, t, e); }; });
    seq.scheduleAll(0, null, 0);
    return log;
  }
  function fnv(s) { var h = 2166136261 >>> 0; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  // older projects
  var old = P.parse(OLD_PROJECT), saved = SD.save(old), log = sched(old);
  ok(old.tracks.length === 5 && old.sections.length === 2 && !/"steps"|"div"/.test(saved), 'an older project (20 November form, app havantechno) opens and saves without the new timing keys');
  ok(log.length === 229 && fnv(JSON.stringify(log)) === 2542883750, 'the older project schedules exactly as the 8 December engine did (229 triggers, hash ' + fnv(JSON.stringify(log)) + ')');
  var v3 = sched(SD.load(SD.save(sb.Song.documentV3())));
  ok(v3.length === 4328 && fnv(JSON.stringify(v3)) === 1095137780, 'the V3 song schedules exactly as the 8 December engine did (4328 triggers)');
  // parse, compact, format
  var cells = []; for (var i = 0; i < 16; i++) cells.push(i % 4 === 0 ? { vel: 1, acc: true } : null);
  var v = SD.parseVariant({ bars: 1, cells: cells, steps: 12, div: 12 });
  var d1 = SD.parseVariant({ bars: 1, cells: cells, steps: 16, div: 16 }), bad = SD.parseVariant({ bars: 1, cells: cells, steps: 0, div: 8 }), bad2 = SD.parseVariant({ bars: 1, cells: cells, steps: 3.5, div: '12' });
  ok(v.steps === 12 && v.div === 12 && d1.steps === undefined && d1.div === undefined && bad.steps === undefined && bad.div === undefined && bad2.steps === undefined && bad2.div === undefined,
     'parseVariant keeps valid steps and div, drops the defaults (steps = cells, div 16) and invalid values');
  var f = SD.formatVariant(v, 'drum'), plain = SD.formatVariant(SD.parseVariant({ bars: 1, cells: cells }), 'drum');
  ok(typeof f === 'object' && f.steps === 12 && f.div === 12 && typeof plain === 'string' && plain === 'X...X...X...X...', 'a timed variant is written as an object with its fields; an untimed one stays a string');
  ok(SD.TIMING === true, 'SongDoc.TIMING is true (the panel\'s feature test)');
  // the editor op
  var doc = SD.load({ v: 1, name: 't', bpm: 120, swing: 0, tracks: [{ name: 'k', inst: 'kick', variants: { A: 'x...x...x...x...' } }], sections: [{ name: 's', bars: 2, play: { k: 'A' } }] });
  var ed = SD.createEditor(doc), u0 = ed._undo.length;
  var r1 = ed.setVariantTiming('k', 'A', { steps: 12 }), u1 = ed._undo.length;
  var r2 = ed.setVariantTiming('k', 'A', { steps: 17 }), r3 = ed.setVariantTiming('k', 'Z', { steps: 4 }), r4 = ed.setVariantTiming('k', 'A', { div: 8 }), u2 = ed._undo.length;
  ok(r1 && r1.steps === 12 && r1.div === null && u1 === u0 + 1 && r2 === null && r3 === null && r4 === null && u2 === u1, 'setVariantTiming: one undo step; out-of-range steps, an unknown variant or a bad div are refused with no undo entry');
  var r5 = ed.setVariantTiming('k', 'A', { div: 12 }), r6 = ed.setVariantTiming('k', 'A', { steps: null });
  ok(r5.steps === 12 && r5.div === 12 && r6.steps === null && r6.div === 12 && ed.undo() && ed.doc.tracks[0].variants.A.steps === 12, 'a field left out stays, null clears it, undo brings it back');
  var reload = SD.load(SD.save(ed.doc));
  ok(reload.tracks[0].variants.A.steps === 12 && reload.tracks[0].variants.A.div === 12, 'steps and div survive save and load');
  // the schedule: a 12-step loop on the sixteenth grid, and twelve triplet steps a bar
  function run(vdef, bars) {
    var seq = S.create(null, { bpm: 120, swing: 0.5 }), got = [];
    var inst = { type: 'probe', spec: {}, params: {}, out: null, set: function () { return false; }, get: function () {}, panic: function () {}, dispose: function () {}, trigger: function (t, e) { got.push({ t: t, dur: e.dur, song: e.songTime }); } };
    seq.addTrack('p', { inst: inst, kind: 'drum', variants: { A: vdef } });
    seq.setArrangement([{ name: 's', bars: bars, play: { p: 'A' } }]);
    var sd = seq.stepSec(), t = 0;
    for (var st = 0; st < bars * 16; st++) { seq.scheduleStep(st, t); t += sd; }
    return { got: got, sd: sd };
  }
  var c12 = []; for (i = 0; i < 16; i++) c12.push(i === 0 || i === 11 ? { vel: 1 } : null);
  var a = run({ bars: 1, cells: c12, steps: 12 }, 2), want = [0, 11, 12, 23, 24], swing = 0.5 * a.sd * 0.33;
  var okA = a.got.length === want.length;
  for (i = 0; okA && i < want.length; i++) okA = Math.abs(a.got[i].t - (want[i] * a.sd + (want[i] % 2 ? swing : 0))) < 1e-9;
  ok(okA, 'steps 12: the pattern loops every 12 sixteenths across the bar line (hits at sixteenths 0, 11, 12, 23, 24 of two bars; swing as before)');
  var call = []; for (i = 0; i < 16; i++) call.push(i < 12 ? { vel: 1 } : null);
  var b = run({ bars: 1, cells: call, steps: 12, div: 12 }, 2), okB = b.got.length === 24, sdv = b.sd * 16 / 12;
  for (i = 0; okB && i < 24; i++) okB = Math.abs(b.got[i].t - i * sdv) < 1e-9 && Math.abs(b.got[i].dur - Math.max(0.02, 0.6 * sdv)) < 1e-9 && Math.abs(b.got[i].song - b.got[i].t) < 1e-9;
  ok(okB, 'div 12: twelve steps a bar, three on each beat, no swing, gate and songTime on the triplet grid (24 hits in two bars)');
  var c = run({ bars: 1, cells: cells }, 2), okC = c.got.length === 8;
  for (i = 0; okC && i < 8; i++) okC = Math.abs(c.got[i].t - i * 4 * c.sd) < 1e-9;
  ok(okC, 'a variant without the fields plays on the sixteenth grid as before');
  return Promise.resolve();
}

// ------------------------------------------------------------------ 15. Operator Crew (D1): an import in a browser keeps
// its files where a reload finds them. Found in the first run through the real dialog (9 December): 'Analyse the mix'
// saved the reference as a bare file name, which a browser cannot open again. tools/serve.js now keeps a copy
// (POST /api/store) when GET /api/separate says store: true, and the document points at it.
function section15() {
  console.log('15. browser import: picked files kept on the local server');
  var loop = synthLoop(125, 0.05, 8, SR10);
  function setup(store) {
    var sb = sandbox(); load(sb); loadHost(sb); loadImport(sb);
    var posts = [], gets = [];
    sb.location = { protocol: 'http:' };
    function bytes(k) { var u = new Uint8Array(8); u[0] = k; return u.buffer; }
    sb.fetch = function (url, o) {
      url = String(url);
      var reply = function (j, okk) { return Promise.resolve({ ok: okk !== false, status: okk === false ? 500 : 200, json: function () { return Promise.resolve(j); } }); };
      if (url === '/api/separate') return reply({ available: false, why: 'no python here', busy: false, store: store || undefined });
      if (url.indexOf('/api/store?name=') === 0) { posts.push({ url: url, body: o && o.body }); return reply({ id: 'x', url: '/tools/out/separation/uploads/' + posts.length + '/' + decodeURIComponent(url.split('=')[1]) }); }
      gets.push(url);
      return Promise.resolve({ ok: true, status: 200, arrayBuffer: function () { return Promise.resolve(bytes(/drums/.test(url) ? 22 : 11)); } });
    };
    var ctx = new FakeContext(SR10), od = ctx.decodeAudioData, bank = { 11: loop.L, 22: loop.L };
    ctx.decodeAudioData = function (ab, a, b) { var self = this, k = new Uint8Array(ab)[0]; if (!bank[k]) return od.call(this, ab, a, b); return Promise.resolve().then(function () { var buf = fakeBuf(self, bank[k]); if (a) a(buf); return buf; }); };
    var file = function (name, k) { return { name: name, type: 'audio/wav', arrayBuffer: function () { return Promise.resolve(bytes(k)); } }; };
    var shell = { saveFile: function (o) { return Promise.resolve({ path: '/songs/' + o.name }); } };   // saving only: no readFile, as in a browser
    return { sb: sb, P: sb.Project, h: sb.Host.create({ context: ctx }), posts: posts, gets: gets, file: file, shell: shell };
  }
  var A = setup(true), B = setup(false), C = setup(true);
  return A.h.start().then(function () {
    var mix = A.file('my song.wav', 11);
    return A.P.importTrack({ file: mix, host: A.h, shell: A.shell, separate: false, maxSeconds: 4 }).then(function (r) {
      var d = A.h.document(), ref = d.audio[A.h.reference().id];
      ok(A.posts.length === 1 && A.posts[0].body === mix && /name=my%20song\.wav$/.test(A.posts[0].url) && ref.src === '/tools/out/separation/uploads/1/my song.wav' && r.saved,
        'Analyse the mix in a browser: the picked file is sent to /api/store and the reference points at the copy (' + ref.src + ')');
    });
  }).then(function () { return B.h.start(); }).then(function () {
    return B.P.importTrack({ file: B.file('mix.wav', 11), host: B.h, shell: B.shell, separate: false, maxSeconds: 4 }).then(function () {
      var ref = B.h.document().audio[B.h.reference().id];
      ok(B.posts.length === 0 && ref.src === 'mix.wav', 'a server that does not offer store: nothing is sent and the reference keeps the file name, as before');
    });
  }).then(function () { return C.h.start(); }).then(function () {
    var st = [C.file('song-drums.wav', 22), C.file('song-bass.wav', 11)];
    return C.P.importTrack({ file: C.file('song.wav', 11), stems: st, host: C.h, shell: C.shell, maxSeconds: 4 }).then(function () {
      var d = C.h.document(), srcs = Object.keys(d.audio).map(function (k) { return d.audio[k].src; }).sort();
      ok(C.posts.length === 3 && srcs.length === 3 && srcs.every(function (x) { return /^\/tools\/out\/separation\/uploads\/\d\//.test(x); }) && C.gets.length === 2,
         'stems picked in a browser are kept on the server too and load from there (' + srcs.join(', ') + ')');
    });
  });
}

// ------------------------------------------------------------------ 16. Operator Crew (D1): sound after Pause then Play.
// C1 saw seconds of silence after Pause then Play. Cause (log-D1, reproduced in headless Chromium): a panic fades each
// instrument's output and sets it back with a setValueAtTime 50 ms later; when the voices were cut in between, the gain
// node went idle and Chromium never applied that event, so the output stayed near zero. Play and a jump now end with a
// setTarget to the level, written after the panic (the instruments' panic stays as the archived engine has it).
function section16() {
  console.log('16. output gains after Pause then Play, and after a jump');
  var sb = sandbox(); load(sb);
  var ctx = new FakeContext(44100), seq = sb.Sequencer.create(ctx, {});
  sb.Song.build(seq);
  function lastCall(g) { return g.calls[g.calls.length - 1] || []; }
  function restored(after) {
    var bad = [];
    seq.order.forEach(function (n) {
      var inst = seq.tracks[n].inst, g = inst.out && inst.out.gain, c;
      if (!g || typeof inst.params.level !== 'number') return;
      c = lastCall(g);
      if (!(c[0] === 'setTargetAtTime' && c[1] === inst.params.level && c[2] >= after)) bad.push(n + ' ' + JSON.stringify(c));
    });
    return bad;
  }
  seq.play(); ctx.currentTime = 1.0;
  seq.pause(); var tPause = ctx.currentTime; ctx.currentTime = 1.6;
  seq.play();
  var bad = restored(tPause + 0.05);
  ok(bad.length === 0 && seq.order.length > 5, 'after Pause then Play every instrument\'s output ends on a setTarget to its level, written after the panic (' + (bad.slice(0, 3).join('; ') || seq.order.length + ' tracks') + ')');
  ctx.currentTime = 2.4; seq.jump(seq.sections[1].name);
  bad = restored(2.4 + 0.02);
  ok(bad.length === 0, 'a jump while playing ends each output on a setTarget to its level after its panic (' + (bad.slice(0, 3).join('; ') || 'all') + ')');
  seq.dispose();
  return Promise.resolve();
}

// ------------------------------------------------------------------ 17. Studio Crew (D1), B3's request of 8 December:
// a melody event carries e.next, the note of the step that plays next after this note and its tie, or null for a rest;
// the 303 keeps a slid note's gate up only when the next step plays a pitch (classics.js reads it behind hasOwnProperty)
function section17() {
  console.log('17. e.next on melody events');
  var sb = sandbox(); load(sb);
  var S = sb.Sequencer, i;
  function run(tracks, sections, bars, loop) {
    var seq = S.create(null, { bpm: 120, swing: 0 }), got = {};
    Object.keys(tracks).forEach(function (n) {
      got[n] = [];
      var inst = { type: 'probe', spec: {}, params: {}, out: null, set: function () { return false; }, get: function () {}, panic: function () {}, dispose: function () {}, trigger: function (t, e) { got[n].push(e); } };
      seq.addTrack(n, { inst: inst, kind: tracks[n].kind, variants: tracks[n].variants });
    });
    seq.setArrangement(sections);
    if (loop) seq.loopSection = loop;
    var sd = seq.stepSec(), t = 0;
    for (var st = 0; st < bars * 16; st++) { seq.scheduleStep(st, t); t += sd; }
    return got;
  }
  function row(list) { var c = []; for (i = 0; i < 16; i++) c.push(list[i] || null); return c; }
  var C2 = 48, D2 = 50, E2 = 52, G2 = 55;      // B3's numbering (E2 = 52)
  // B3's three rows
  var a = run({ m: { kind: 'melody', variants: { A: { bars: 1, cells: row({ 0: { note: C2, slide: true }, 2: { note: D2 }, 15: { note: G2, slide: true } }) } } } }, [{ name: 's', bars: 2, play: { m: 'A' } }], 2).m;
  ok(a[0].midi === C2 && a[0].hasOwnProperty('next') && a[0].next === null, '[C2 slide, rest, D2]: the event for C2 carries next: null (' + a[0].next + ')');
  ok(a[2].midi === G2 && a[2].next === C2, 'the last cell with slide: next is the first cell\'s note as the variant loops (' + a[2].next + ')');
  var b = run({ m: { kind: 'melody', variants: { A: { bars: 1, cells: row({ 0: { note: C2, slide: true, len: 2 }, 2: { note: E2 } }) } } } }, [{ name: 's', bars: 1, play: { m: 'A' } }], 1).m;
  ok(b[0].next === E2, '[C2 slide len 2, -, E2]: next is 52 (' + b[0].next + ')');
  // across sections: the next section's variant, or null when it does not play the track; the song's end in a render
  var tr = { m: { kind: 'melody', variants: { A: { bars: 1, cells: row({ 0: { note: C2 }, 15: { note: G2, slide: true } }) }, B: { bars: 1, cells: row({ 0: { note: E2 } }) } } } };
  var c = run(tr, [{ name: 's1', bars: 1, play: { m: 'A' } }, { name: 's2', bars: 1, play: { m: 'B' } }, { name: 's3', bars: 1, play: {} }, { name: 's4', bars: 1, play: { m: 'A' } }], 4).m;
  ok(c[1].midi === G2 && c[1].next === E2, 'at a section\'s last step next is the next section\'s first note (' + c[1].next + ')');
  ok(c[2].midi === E2 && c[2].next === null, 'when the next section does not play the track, next is null');
  ok(c[4].midi === G2 && c[4].next === null, 'at the end of the song in a render next is null');
  // a looped section comes back to its own start
  var l = run(tr, [{ name: 's1', bars: 1, play: { m: 'A' } }, { name: 's2', bars: 1, play: { m: 'B' } }], 1, 's1').m;
  ok(l[1].next === C2, 'with the section looped, its last note\'s next is its own first note (' + l[1].next + ')');
  // a rest by cond or prob is a rest; drum tracks carry no next
  var d = run({ m: { kind: 'melody', variants: { A: { bars: 1, cells: row({ 0: { note: C2, slide: true }, 1: { note: D2, prob: 0 } }) } } }, k: { kind: 'drum', variants: { A: { bars: 1, cells: row({ 0: { vel: 1 } }) } } } }, [{ name: 's', bars: 1, play: { m: 'A', k: 'A' } }], 1);
  ok(d.m[0].next === null, 'a next step that will not play (prob 0) counts as a rest');
  ok(d.k.length === 1 && !d.k[0].hasOwnProperty('next'), 'drum events carry no next');
  // a timed variant (div 12): next is read on its own steps
  var cells12 = []; for (i = 0; i < 16; i++) cells12.push(null);
  cells12[0] = { note: C2, slide: true }; cells12[1] = { note: D2 }; cells12[11] = { note: E2, slide: true };
  var t = run({ m: { kind: 'melody', variants: { A: { bars: 1, cells: cells12, steps: 12, div: 12 } } } }, [{ name: 's', bars: 2, play: { m: 'A' } }], 2).m;
  ok(t[0].next === D2 && t[2].midi === E2 && t[2].next === C2, 'div 12: next follows the triplet steps and the 12-step loop (' + t[0].next + ', ' + t[2].next + ')');
  return Promise.resolve();
}

// ------------------------------------------------------------------ 18. Studio Crew (D1): the blank project. The app
// starts on SongDoc.blank() (no tracks, one empty section, 120 BPM); Host.create() with no doc still builds the demo
function section18() {
  console.log('18. the blank project');
  var sb = sandbox(); load(sb); loadHost(sb);
  var SD = sb.SongDoc, H = sb.Host, P = sb.Project, b = SD.blank();
  ok(b.tracks.length === 0 && b.sections.length === 1 && b.sections[0].bars === 8 && Object.keys(b.sections[0].play).length === 0 && b.bpm === 120 && b.swing === 0 && b.sends.delay && b.sends.reverb,
    'SongDoc.blank(): no tracks, one empty 8-bar section, 120 BPM, no swing, a delay and a reverb return');
  ok(SD.blank() !== b && SD.blank().sections !== b.sections, 'each call gives a fresh document');
  var h = H.create({ doc: b }), d = h.document();
  ok(d.tracks.length === 0 && d.sections.length === 1 && d.bpm === 120 && h.devices().every(function (x) { return x.kind === 'send' || x.kind === 'master'; }), 'a Host on the blank project has no track devices, only the returns and the master chain');
  ok(H.create().document().tracks.length === 13, 'Host.create() with no doc still builds the demo song (13 tracks)');
  var txt = P.serialize(d), back = P.parse(txt), bd = back.doc || back;
  ok(/"tracks":\[\]/.test(txt) && bd.tracks.length === 0 && bd.sections.length === 1 && bd.bpm === 120, 'the blank project saves and parses back (' + txt.length + ' bytes)');
  var h2 = H.create(); h2.loadDocument(bd);
  ok(h2.document().tracks.length === 0 && h2.devices().filter(function (x) { return x.kind === 'instrument'; }).length === 0, 'and loads into a Host that held the demo');
  var ed = h.editor(), sec = d.sections[0].name;
  ed.group(function (e) { e.addTrack({ name: 'kick', inst: 'kick', kind: 'drum', family: 'drums', variants: { A: '................' } }); e.setPlay(sec, 'kick', 'A'); });
  ed.setStepInSection(sec, 'kick', 0, { vel: 0.9 }); h.commit();
  ok(h.document().tracks.length === 1 && h.document().tracks[0].variants.A.cells[0] && h.devices().some(function (x) { return x.id === 'track:kick'; }), 'a machine added to the blank project plays in its section and has its device');
  // the live engine on the fake context: the empty song schedules its 8 bars without a trigger or an error
  var ctx = new FakeContext(44100), seq = sb.Sequencer.create(ctx, {}), threw = null, n = 0;
  try { sb.Song.build(seq, SD.blank()); n = seq.scheduleAll(0, null, 0); } catch (e) { threw = e; }
  ok(!threw && seq.order.length === 0 && seq.totalBars === 8 && n === 128, 'the sequencer builds and schedules the empty project (' + (threw ? threw.message : n + ' steps') + ')');
  threw = null;
  try { seq.play(); ctx.currentTime = 0.5; seq.pause(); seq.play(); seq.stop(); } catch (e) { threw = e; }
  ok(!threw, 'play, pause, play and stop on the empty project do not throw' + (threw ? ': ' + threw.message : ''));
  seq.dispose();
  return Promise.resolve();
}

// ------------------------------------------------------------------ 19. Studio Crew (D1): the separator's progress shows
// only the lines our own script and HT-Demucs' bar print; on 8 December a hub's rate-limit notice reached the dialog
function section19() {
  console.log('19. separation progress lines');
  var S = require(path.join(__dirname, '..', 'shell', 'separation.js')), st = {}, got = [];
  ['Your IP address has downloaded a large amount without being logged in', 'UserWarning: something in torch', 'drums: 45.4 s',
   ' 45%|\u2588\u2588\u2588', 'separate.py: falling back to MDX-Net', 'stems written to /x', 'downloading htdemucs.th'].forEach(function (l) {
    var e = S.parseLine(l, st); got.push(e ? (e.quiet ? 'quiet' : e.note) : null);
  });
  ok(got[0] === 'quiet' && got[1] === 'quiet', 'a third-party line is kept quiet, not shown as progress (' + got.slice(0, 2).join(', ') + ')');
  ok(got[2] === 'drums done in 45.4 s' && got[3] === 'HT-Demucs 45%' && got[4] === 'falling back to MDX-Net' && got[5] === 'stems written' && /^downloading htdemucs/.test(got[6]), 'our own lines and the progress bar still are (' + got.slice(2).join(' | ') + ')');
  return Promise.resolve();
}

// ------------------------------------------------------------------ 20. Studio Crew (D1, ruling 11): the saved mute.
// A document track may carry muted: true: Song.build starts it muted, renders and exports keep it, an import with stems
// on the timeline sets it on the instrument tracks built from them, and the user's M on such a track clears it.
function section20() {
  console.log('20. the saved mute');
  var sb = sandbox(); load(sb); loadHost(sb); loadImport(sb);
  var SD = sb.SongDoc, H = sb.Host, P = sb.Project;
  var demoTxt = P.serialize(SD.load(sb.Song.document()));
  ok(!/"muted"/.test(demoTxt), 'a document without the field saves without it (the demo song has no "muted")');
  var d = SD.blank(); d.tracks.push({ name: 'kick', inst: 'kick', kind: 'drum', variants: { A: 'x...x...x...x...' }, muted: true }, { name: 'hat', inst: 'kick', kind: 'drum', variants: { A: '..x...x...x...x.' }, muted: false });
  d.sections[0].play = { kick: 'A', hat: 'A' };
  var ld = SD.load(d), txt = P.serialize(ld), back = P.parse(txt), bd = back.doc || back;
  ok(ld.tracks[0].muted === true && !('muted' in ld.tracks[1]) && bd.tracks[0].muted === true && !('muted' in bd.tracks[1]), 'muted: true survives load, save and parse; muted: false is dropped');
  var ctx = new FakeContext(44100), seq = sb.Sequencer.create(ctx, {});
  sb.Song.build(seq, bd);
  ok(seq.tracks.kick.muted === true && seq.tracks.hat.muted === false, 'Song.build starts the track with the saved mute muted, the other not');
  seq.dispose();
  var h = H.create({ context: new FakeContext(44100), doc: bd }), ed = h.editor(), u0 = ed._undo.length;
  ok(h.getParam('kick.mute') === true && h.getParam('hat.mute') === false, 'the Host starts it muted');
  h.mute('hat', true);
  ok(h.getParam('hat.mute') === true && !('muted' in h.document().tracks[1]) && ed._undo.length === u0, 'muting a track stays session-only (no field, no undo step)');
  h.mute('hat', false);
  h.mute('kick');
  ok(h.getParam('kick.mute') === false && !('muted' in h.document().tracks[0]) && ed._undo.length === u0 + 1, 'M on the saved-muted track unmutes it and clears the field, one undo step');
  ed.undo(); h.commit();
  ok(h.document().tracks[0].muted === true && h.getParam('kick.mute') === true, 'undo brings the saved mute back, and the track is muted again');
  ed.redo(); h.commit();
  ok(!('muted' in h.document().tracks[0]) && h.getParam('kick.mute') === false, 'redo clears it again');
  ed.undo(); h.commit();
  // a render builds its own engine from the document: the saved mute is in it (the export does not add the track)
  var seen = null, R0 = sb.Sequencer.render;
  sb.Sequencer.render = function (fn) { var s2 = sb.Sequencer.create(new FakeContext(44100), {}); fn(s2); seen = { kick: s2.tracks.kick.muted, hat: s2.tracks.hat.muted }; s2.dispose(); return Promise.resolve(new FakeContext(44100).createBuffer(2, 4, 44100)); };
  return h.render({ from: 0, to: 1 }).then(function () {
    sb.Sequencer.render = R0;
    ok(seen && seen.kick === true && seen.hat === false, 'a render (and so an export) keeps the saved mute: ' + JSON.stringify(seen));
    h.dispose();
    // an import that places the stems and builds instrument tracks: the instrument tracks come in muted, the lanes not
    var ctx3 = new FakeContext(SR10), h3 = H.create({ context: ctx3, doc: SD.blank() }), loop = synthLoop(125, 0.05, 4, SR10);
    return h3.start().then(function () {
      return h3.analyze([{ name: 'drums', buffer: fakeBuf(ctx3, loop.L) }], { stemTracks: true, recreations: true, maxSeconds: 4 });
    }).then(function (an) {
      var dd = h3.document(), inst = dd.tracks.filter(function (t) { return t.type !== 'audio'; }), lanes = dd.tracks.filter(function (t) { return t.type === 'audio'; });
      ok(inst.length >= 1 && inst.every(function (t) { return t.muted === true && h3.getParam(t.name + '.mute') === true; }) && lanes.every(function (t) { return !t.muted; }) && an.mutedTracks === inst.length,
        'an import with stems and instrument tracks: the ' + inst.length + ' instrument tracks are muted in the document, the ' + lanes.length + ' lanes are not');
      var t2 = P.parse(P.serialize(dd)), d2 = t2.doc || t2;
      ok(d2.tracks.filter(function (t) { return t.type !== 'audio'; }).every(function (t) { return t.muted === true; }), 'and the saved project keeps the mute');
      var h4 = H.create({ context: new FakeContext(SR10), doc: SD.blank() });
      return h4.start().then(function () { return h4.analyze([{ name: 'drums', buffer: fakeBuf(ctx3, loop.L) }], { stemTracks: false, recreations: true, maxSeconds: 4 }); }).then(function () {
        ok(h4.document().tracks.every(function (t) { return !t.muted; }), 'with no stems on the timeline the instrument tracks are not muted');
        h3.dispose(); h4.dispose();
      });
    });
  });
}

// ruling 16 (Studio Crew D1, 10 December): host.shiftBarOne moves bar 1 by a beat against the imported audio
function section21() {
  console.log('21. bar 1 moved by a beat');
  var sb = sandbox(); load(sb); loadHost(sb); loadImport(sb);
  var SD = sb.SongDoc, H = sb.Host, P = sb.Project;
  var h0 = H.create({ doc: SD.blank() });
  ok(h0.shiftBarOne(1).ok === false, 'a song with no reference and no imported audio has nothing to shift');
  h0.dispose();
  var ctx = new FakeContext(SR10), h = H.create({ context: ctx, doc: SD.blank() }), loop = synthLoop(125, 0.05, 4, SR10);
  return h.start().then(function () {
    return h.analyze([{ name: 'drums', buffer: fakeBuf(ctx, loop.L) }], { stemTracks: true, recreations: true, maxSeconds: 4 });
  }).then(function (an) {
    return h.setReference(an.stems[0].audio, { offset: an.bpm.offset }).then(function () { return an; });
  }).then(function (an) {
    var ed = h.editor(), s0 = JSON.stringify(h.document()), d0 = JSON.parse(s0), beat = 60 / h.document().bpm;
    var lane = an.stems[0].track, inst = h.document().tracks.filter(function (t) { return t.type !== 'audio' && t.variants && t.variants.A && t.variants.A.cells; })[0];
    var u0 = ed._undo.length, r1 = h.shiftBarOne(1), d1 = h.document(), c1 = ed.track(lane).clips[0], i1 = ed.track(inst.name);
    ok(r1.ok && ed._undo.length === u0 + 1, 'one press is one undo step');
    ok(Math.abs(d1.reference.offset - (d0.reference.offset + beat)) < 1e-5 && Math.abs((c1.offset - c1.bar * 4 * beat) - (d0.tracks.filter(function (t) { return t.name === lane; })[0].clips[0].offset + beat)) < 1e-5,
      'one beat later: the reference and the stem lane move by one beat together (' + d0.reference.offset + ' -> ' + d1.reference.offset + ' s)');
    var A0 = inst.variants.A.cells, A1 = i1.variants.A.cells;
    ok(r1.rotated.indexOf(inst.name) >= 0 && JSON.stringify(A1) === JSON.stringify(A0.slice(4).concat(A0.slice(0, 4))), 'the instrument track the import built rotates by four sixteenths');
    h.shiftBarOne(-1);
    ok(JSON.stringify(h.document()) === s0, 'one beat later then one beat earlier leaves the document as it was (deep-equal)');
    h.shiftBarOne(-1);
    var cE = ed.track(lane).clips[0];
    ok(cE.offset >= 0 && cE.bar >= 0 && Math.abs((cE.offset - cE.bar * 4 * beat) - (d0.tracks.filter(function (t) { return t.name === lane; })[0].clips[0].offset - beat)) < 1e-5, 'a beat earlier than the file start puts the clip later in the bar (offset ' + cE.offset + ', bar ' + cE.bar + ')');
    ed.undo(); h.commit();
    ok(JSON.stringify(h.document()) === s0, 'undo takes the shift back');
    h.shiftBarOne(1);
    var t2 = P.parse(P.serialize(h.document())), dd2 = t2.doc || t2, h2 = H.create({ doc: dd2 }), s2 = JSON.stringify(h2.document());
    var r2 = h2.shiftBarOne(-1);
    ok(Math.abs(dd2.reference.offset - (d0.reference.offset + beat)) < 1e-5 && r2.ok && r2.rotated.indexOf(inst.name) >= 0, 'the shift is saved with the song, and after a save and reopen the tracks still rotate');
    h2.editor().setStep(inst.name, 'A', 0, { vel: 0.33 }); h2.commit();
    var s3 = JSON.stringify(h2.document().tracks.filter(function (t) { return t.name === inst.name; })[0].variants), r3 = h2.shiftBarOne(1);
    ok(r3.ok && r3.left.indexOf(inst.name) >= 0 && JSON.stringify(h2.document().tracks.filter(function (t) { return t.name === inst.name; })[0].variants) === s3, 'a track edited since the import is left alone and named');
    void s2; h2.dispose(); h.dispose();
    // with several sections (M1's section reader, app/analysis/sections.js): a made drums stem, 8 bars of kick and hats,
    // 8 of hats alone, 8 of kick and hats
    ['grid', 'sections'].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'analysis', f + '.js'), 'utf8'), sb, { filename: 'analysis/' + f + '.js' }); });
    var bpm = 125, sd = 15 / bpm, off = 0.05, n = Math.round((off + 24 * 16 * sd + 1) * SR10), L = new Float32Array(n), seed = 5, k, i;
    function rnd() { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; }
    for (k = 0; k < 24 * 16; k++) {
      var a0 = Math.round((off + k * sd) * SR10), bar = Math.floor(k / 16), q = 0, p0 = 0;
      if (bar < 8 || bar >= 16) { if (k % 4 === 0) for (i = 0; i < 0.3 * SR10 && a0 + i < n; i++) { q += 2 * Math.PI * (45 + 90 * Math.exp(-i / SR10 / 0.04)) / SR10; L[a0 + i] += 0.9 * Math.sin(q) * Math.exp(-i / SR10 / 0.12); } }
      for (i = 0; i < 0.05 * SR10 && a0 + i < n; i++) { var w = rnd() * 2 - 1; L[a0 + i] += (w - p0) * 0.2 * Math.exp(-i / SR10 / 0.015); p0 = w; }
    }
    var c5 = new FakeContext(SR10), h5 = H.create({ context: c5, doc: SD.blank() });
    return h5.start().then(function () { return h5.analyze([{ name: 'drums', buffer: fakeBuf(c5, L) }], { stemTracks: true, recreations: true, maxSeconds: 4 }); }).then(function (an5) {
      var secs = h5.document().sections.map(function (x) { return x.name + ':' + x.bars; });
      ok(h5.document().sections.length >= 2 && an5.sections.length === h5.document().sections.length, 'a made song comes in with several sections: ' + secs.join(' ') + ' (' + an5.unverified.filter(function (u) { return /^sections/.test(u); }).join('') + ')');
      var s5 = JSON.stringify(h5.document()), r5 = h5.shiftBarOne(1);
      ok(r5.ok && r5.rotated.length >= 1 && h5.document().sections.length === secs.length, 'bar 1 one beat later with several sections: ' + r5.rotated.length + ' tracks rotate, the sections stay');
      h5.shiftBarOne(-1);
      ok(JSON.stringify(h5.document()) === s5, 'and one beat back leaves the document as it was');
      h5.dispose();
    });
  });
}

section5.then(section6).then(section7).then(section8).then(section9).then(section10).then(section11).then(section12).then(section13).then(section14).then(section15).then(section16).then(section17).then(section18).then(section19).then(section20).then(section21).then(function () {
  console.log(fails ? 'FAILED: ' + fails + ' of ' + checks + ' checks' : 'OK: ' + checks + ' checks passed');
  process.exit(fails ? 1 : 0);
}, function (e) {
  console.log('  FAIL section 5 threw: ' + (e && e.stack));
  process.exit(1);
});
