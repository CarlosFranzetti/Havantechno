/* ReCut app engine - drums.js
 * Global `Drums`: TR-808 and TR-909 voice recreations (Box Crew batch 2, A12).
 *
 *   var inst = Drums.create(ctx, 'bd808', {decay: 0.5});
 *   inst.out.connect(ctx.destination);
 *   inst.trigger(ctx.currentTime, {vel: 1});          // accent: ev.vel (and ev.accent = x1.2, like Synths)
 *   Drums.types(); Drums.spec('sd909'); Drums.has('cp808');
 *
 * Same instrument API as synths.js: create(ctx, type, opts) -> {trigger(t, ev), set/get, params, spec, panic,
 * dispose, out, _live}. Every sounding voice is registered in inst._live; panic() cuts them. Nothing throws, and a
 * null context gives a silent instrument with the same API. Load after core.js (needs Kit).
 *
 * 808 types: bd808 sd808 cp808 ch808 oh808 cy808 cb808 lt808 mt808 ht808 lc808 mc808 hc808 rs808 cl808 ma808.
 * 909 types: bd909 sd909 lt909 mt909 ht909 rs909 cp909 ch909 oh909 cr909 rd909.
 *
 * Sources (docs/research/2026-11-09-box-crew/transcripts/B2-808.md and B3-909.md, third passes). Each spec entry carries
 * `basis`: 'manual' (Roland TR-808 / TR-909 service notes: check table values or values derived from the schematics),
 * 'paper' (Werner DAFx-14 / Werner-Abel-Smith ICMC|SMC 2014), 'source' (andremichelle/tr-909 constants), or
 * 'prior' (io-808 or ER-99 by-ear constants, memory notes, or a design choice: NOT circuit values, to be fitted by A9).
 *
 * Conventions: 808 `decay` is seconds to 1/10 of the peak (the service notes' "checking voices" table); the 909 bd/sd/tom/hat
 * `decay`/`tune`/`tone` are TIME CONSTANTS (andremichelle's panel mappings and the manual's RC values), their spec unit says so. The 909 hats are sampled in the original; here the sampled voices are
 * rendered once per context into AudioBuffers by plain JS DSP (no OfflineAudioContext needed) and played through
 * a hold + exponential decay. Hat groups: 'hat808' (ch808 chokes oh808) and 'hat909' (one channel, any new
 * hat voice stops the previous one).
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var K = root.Kit;
  var setV = K.setV, lin = K.lin, val = K.val, disc = K.disc, clamp = K.clamp, target = K.target, dbToGain = K.dbToGain;

  // Envelope stretch factors from A9's scoring (the measure is peak -> 1/10 of peak on the rendered sum of bands/stages):
  // the multi-band voices decay to 1/10 sooner than their slowest band's own constant, so the bands are lengthened to land on the table.
  var STRETCH = { hatO: 1.47, hatC: 1.13, cy: 1.36, cb: 1.9, cp: 1.7 };
  // W1, 10 Dec 2026: the hats now have one envelope each (Q27 / Q30) behind the circuit's narrow filters, which leave a few
  // beating partials; the peak-to-1/10 reading on that sum comes early, by 0.68 on the open hat and 0.88 on the closed one
  // (tools/drums-bench.js and drums-score), so each hat gets its own factor (was one 1.48 for both). The envelope's own time
  // to 1/10 is decay x factor.
  var LN10 = 2.302585;                         // ln(10): seconds-to-1/10 (the manual's decay definition) -> exponential time constant
  function tcOf(t10) { return Math.max(t10, 0.0005) / LN10; }

  // ------------------------------------------------------------ constants from the papers
  // Werner, Abel, Smith, "The TR-808 Cymbal: a Physically-Informed, Circuit-Bendable, Digital Model", ICMC|SMC 2014
  // (CC BY 3.0), section 3: six Schmitt-trigger oscillators, nominal 205.3, 369.6, 304.4, 522.7 Hz and two trimmed
  // to 800 and 540 Hz, duty 47.98 %, 5 V. Section 4: band-pass centres 3440 and 7100 Hz. Section 9: high-pass #3
  // corner about 10500 Hz with resonance. Cowbell: just the 800 and 540 Hz pair (Sound on Sound, Synth Secrets).
  var METAL = {
    freqs: [205.3, 369.6, 304.4, 522.7, 800, 540],
    duty: 0.4798,
    bp: [3440, 7210],                 // stage b 3440 (paper; the manual's values give 2620, unreconciled), stage a 7210 (manual; paper 7100)
    bpPaper: [3440, 7100],
    hp: 14400,                        // cymbal high-pass IC5a, manual (calculated natural frequency; the paper's measured corner is about 10500)
    hpPaper: 10500,
    hpOpen: 7800, hpClosed: 11700,    // hat Sallen-Key high-passes, manual (OH 7.8 kHz, CH 11.7 kHz)
    cowbell: [800, 540],
    // W1, 10 Dec 2026: the filter Qs, from B2's part values. Band-pass (multiple feedback), Q = 0.5 sqrt(Rf (R1 + R2) / (R1 R2)):
    // stage a (R55 22k, R58 560, R59 82k) 6.1, stage b (R52 33k, R53 1k, R57 82k) 4.6; A2's simulation gives the same
    // (tools/spice/808/ref/hat-filters.json). Order [stage b, stage a] as bp. They were Q 1 with no source. Stage b's
    // centre stays the paper's 3440 Hz (B2's values give 2614 Hz, unreconciled), so its Q is as uncertain as its centre.
    bpQ: [4.6, 6.1],
    // unity-gain Sallen-Key high-passes, Q = sqrt(Ra Rb) / (2 Rfeedback) with the smaller resistor in the feedback:
    // hats (2.7k, 68k) 2.51, cymbal IC5a (6.8k, 18k) 0.81 (A2: OH -3 dB 5.25 kHz and +8.2 dB at 8.2 kHz, CH 8.0 / 12.3 kHz,
    // cymbal 13.0 kHz). The other order gives Q 0.10 and 0.31 and corners of 24 to 27 kHz for all three filters, above the
    // audio band, which would make the 7.8 and 11.7 kHz values the circuit gives OH and CH pointless; so this order.
    // They were Chromium Q 1.5 (dB), a Q of about 1.19.
    hpQHat: 2.51, hpQCy: 0.81,
    // per-unit tolerance pattern for `spread` (a design choice: one fixed unit, not a new tuning on every hit as before)
    spread: [0.62, -0.41, 0.17, -0.88, 0.35, -0.09]
  };
  // Werner, "A Physically-Informed, Circuit-Bendable, Digital Model of the Roland TR-808 Bass Drum Circuit",
  // DAFx-14: 1 ms trigger pulse, centre frequency shift of more than an octave for about 6 ms, model centre
  // frequency 49.5 Hz (Roland's chart 56 Hz).
  // Service notes: 56 Hz typical at 12 o'clock (p. 14), stem 53.8k -> 6.8k gives a ratio of 2.81 (p. 9), accent doubling for the
  // 4 ms ON period of Q43 (p. 5).
  // W1, 10 Dec 2026: the attack shift is 2.34x, not 2.8x. 2.8 is the bare network's ratio (45.7 -> 128.7 Hz). The engine's
  // settled pitch is the table's 56 Hz, which the bare network does not give (45.6 Hz); A2's first SPICE run, with about 100k
  // from the T node to ground, gave 56.8 Hz settled and 132.8 Hz with the stem shortened, a ratio of 2.34 (A2 transcript,
  // section 2). With the load that gives the table's pitch, the shortened stem gives 2.34x; the manual says "twice". Which
  // part forms that load is not known without the drawing. And one window only: the manual's ACCENT doubling (Q43 ON for
  // 4 ms, p. 5) and Werner's shift on every trigger (5 to 6 ms) describe the same switch shortening the same stem, so the
  // engine no longer adds a 2x window after the shift on accented hits.
  var BD808 = { tune: 56, shift: 2.34, shiftTime: 0.006, pulseMs: 1 };
  // accent / normal peak ratios from the service notes' check table (CP is printed 6 / 2, a probable misprint: 2 is a prior)
  var ACC808 = { bd808: 2.86, sd808: 3.33, lc808: 3.43, lt808: 3.43, mc808: 3.33, mt808: 3.67, hc808: 3.43, ht808: 3.43, cl808: 3.2, rs808: 3.33,
                 ma808: 1.67, cp808: 2.0, cb808: 3.43, cy808: 2.0, oh808: 2.0, ch808: 2.0 };
  // andremichelle/tr-909 (AGPL-3.0-or-later): bassdrum.ts 7-9 hold 0.060 s, FreqStart 274, FreqEnd 53;
  // preset.ts 70-77 mappings; processor.ts 17 step levels -18 / -9 / 0 dB.
  var BD909 = { start: 274, end: 53, hold: 0.06 };
  // TR-909 service notes p. 5: sample clock about 30 kHz (60 kHz / 2), 6-bit, ROM lengths from the address counters
  var ROM909 = { rate: 30000, bits: 6, ch: 8192, oh: 24576, cr: 32768, rd: 32768 };
  var STEP_DB = [-18, -9, 0];

  // ------------------------------------------------------------ small helpers
  function velOf(ev) { return clamp(ev && typeof ev.vel === 'number' ? ev.vel : 0.8, 0, 1.5); }
  // 808: the accent hit is the full-scale hit; an unaccented hit is 1/ratio of it (ratios from the check table, ACC808)
  // OUT808: per-voice output scale so the accent peaks sit near the manual's proportions (the noisy hats, cymbal, cowbell and clap are lifted to about 0.8 because their crest factor is high and the RMS is what the ear balances) (check table accent Vpp 10..12 for
  // BD/SD/toms/congas/CB, 8 claves, 7 CY/OH, 6 CH, 5 maracas, scaled so the loudest accent is about 0.9 of full scale)
  // W1, 10 Dec 2026: the voices whose structure changed are re-trimmed so their accented RMS over the first 300 ms is what it
  // was (tools/drums-bench.js, before and after): sd808 +2.21 dB, ch808 +6.26, oh808 +0.37, cy808 +8.85, cb808 -1.38, toms and
  // congas +0.52 to +0.71, ma808 +2.82 (its filters now Butterworth). Their peaks move instead (listed in the W1 hand-back);
  // bd808, cp808, rs808, cl808 unchanged.
  var OUT808 = { bd808: 0.75, sd808: 0.954, cp808: 2.75, cb808: 2.901, ch808: 9.252, oh808: 2.191, cy808: 3.463, lt808: 0.818, mt808: 0.853, ht808: 0.821,
                 lc808: 0.809, mc808: 0.76, hc808: 0.808, rs808: 0.75, cl808: 0.6, ma808: 0.788 };
  function ampOf(ev, inst) {
    var r = (inst && ACC808[inst.type]) || 1, g = (inst && OUT808[inst.type]) || 1;
    return velOf(ev) * g * (ev && ev.accent ? 1 : 1 / r);
  }
  // 909 level (E1, 2026-11-26): the machine has three per-step levels, weak / normal / accent = -18 / -9 / 0 dB (B3).
  // The sequencer's ev.step is the song's ABSOLUTE step number (round robin), not a level, so it is never read here.
  // - ev.level909 0 / 1 / 2 (direct callers, the checks and the scorer): that level x velocity, as the old ev.step reading.
  // - otherwise from the event: ev.accent -> 0 dB; velocity under WEAK909 (0.5) -> the weak level -18 dB; else the normal
  //   level -9 dB, trimmed by velocity below the sequencer's default 0.85 (vel / 0.85, so 0.5 gives -13.6 dB).
  //   The accent is therefore 9 dB over a normal hit (B3 read about 6 dB by eye from the scope; the step ladder rules).
  var WEAK909 = 0.5, VREF909 = 0.85;
  function ampOf9(ev) {
    if (ev && typeof ev.level909 === 'number' && ev.level909 === ev.level909) return velOf(ev) * dbToGain(STEP_DB[clamp(Math.round(ev.level909), 0, 2)]);
    if (ev && ev.accent) return dbToGain(STEP_DB[2]);
    var v = velOf(ev);
    if (v < WEAK909) return dbToGain(STEP_DB[0]);
    return dbToGain(STEP_DB[1]) * Math.min(1, v / VREF909);
  }
  function P(min, max, value, unit, basis, label) {
    var o = { min: min, max: max, value: value, unit: unit || '' };
    if (basis) o.basis = basis;
    if (label) o.label = label;
    return o;
  }
  function con(a, b) { try { if (a && b) a.connect(b); } catch (e) {} return b; }
  function chain(nodes) {
    var last = null;
    for (var i = 0; i < nodes.length; i++) { if (!nodes[i]) continue; if (last) con(last, nodes[i]); last = nodes[i]; }
    return last;
  }
  // exponential-decay envelope from `amp`, optional hold, time constant tc; returns the time it is inaudible (-78 dB)
  function expEnv(g, t, amp, hold, tc) {
    setV(g, 0, t);
    lin(g, amp, t + 0.0003);
    if (hold > 0) setV(g, amp, t + 0.0003 + hold);
    target(g, 0, t + 0.0003 + hold, tc);
    return t + 0.0003 + hold + tc * 9 + 0.01;
  }
  // soft clip with a gentle drive range (own curve: the engine's Kit.shaperCurve is too hard for the default drives).
  // drive 0 is a straight line, so a voice is transparent until the knob is turned.
  function driveCurve(drive) {
    var n = 1024, c = new Float32Array(n), k = clamp(drive, 0, 1) * 6, d = Math.tanh(k), i;
    for (i = 0; i < n; i++) { var x = i * 2 / (n - 1) - 1; c[i] = k < 0.01 ? x : Math.tanh(x * k) / d; }
    return c;
  }

  // Chromium's BiquadFilterNode reads Q in dB for 'lowpass' and 'highpass' (the gain at the corner is Q dB; measured with
  // getFrequencyResponse, W1 10 Dec 2026) and as a plain Q for 'bandpass'. qdb() turns a circuit Q into the dB value;
  // Q_BW is a Butterworth corner (Q 0.707, -3 dB). The 808 voices used 0.7 meaning Butterworth, which Chromium read as
  // +0.7 dB (Q 1.08); the 909 voices are left as they were.
  function qdb(q) { return 20 * Math.log10(q); }
  var Q_BW = qdb(Math.SQRT1_2);

  // ------------------------------------------------------------ per-context caches (WeakMap)
  var CACHE = (typeof WeakMap === 'function') ? new WeakMap() : null;
  function cacheOf(ctx) {
    var c = CACHE ? CACHE.get(ctx) : null;
    if (!c) { c = { bank: null, pulse: {}, bufs: {}, groups: {} }; if (CACHE) CACHE.set(ctx, c); }
    return c;
  }

  // Fourier coefficients of a pulse wave of duty d with its DC removed, for PeriodicWave(real=cos, imag=sin)
  function pulseCoeffs(duty, n) {
    var real = new Float32Array(n + 1), imag = new Float32Array(n + 1);
    for (var k = 1; k <= n; k++) {
      real[k] = Math.sin(2 * Math.PI * k * duty) / (k * Math.PI);
      imag[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (k * Math.PI);
    }
    return { real: real, imag: imag };
  }

  // The shared metal-oscillator bank of a context: the frequency table and the 47.98 % pulse wave are created
  // once per context; each hit instantiates its own oscillators from them (fresh nodes per hit, so panic works).
  function bankOf(ctx) {
    var c = cacheOf(ctx);
    if (c.bank) return c.bank;
    var b = { freqs: METAL.freqs.slice(), duty: METAL.duty, bp: METAL.bp.slice(), bpPaper: METAL.bpPaper.slice(), hp: METAL.hp, hpPaper: METAL.hpPaper,
             hpOpen: METAL.hpOpen, hpClosed: METAL.hpClosed, cowbell: METAL.cowbell.slice(), wave: null };
    try {
      if (typeof ctx.createPeriodicWave === 'function') {
        var co = pulseCoeffs(METAL.duty, 96);
        b.wave = ctx.createPeriodicWave(co.real, co.imag);
      }
    } catch (e) { b.wave = null; }
    c.bank = b;
    return b;
  }

  // white noise, seeded: every context gets the same 2 s buffer, so a hit renders the same twice (the scoring tool compares levels
  // across renders on fresh contexts)
  function noiseBuf(ctx) {
    var c = cacheOf(ctx);
    if (c.noise) return c.noise;
    try {
      var sr = ctx.sampleRate || 44100, n = Math.floor(sr * 2), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), r = mulberry(1);
      for (var i = 0; i < n; i++) d[i] = r() * 2 - 1;
      c.noise = b;
      return b;
    } catch (e) { return null; }
  }

  // a 1 ms (or `ms`) DC pulse: the trigger edge of the analogue voices
  function pulseBuf(ctx, ms) {
    var c = cacheOf(ctx), key = String(ms);
    if (c.pulse[key]) return c.pulse[key];
    try {
      var sr = ctx.sampleRate || 44100, n = Math.max(2, Math.round(sr * ms / 1000)), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = 1;
      c.pulse[key] = b;
      return b;
    } catch (e) { return null; }
  }

  // ------------------------------------------------------------ choke groups per context
  function groupList(ctx, name) { var g = cacheOf(ctx).groups; return g[name] || (g[name] = []); }
  function chokeVoice(w, t) {
    var list = groupList(w.ctx, w.group), i = list.indexOf(w);
    if (i >= 0) list.splice(i, 1);
    if (w.chokeG) { setV(w.chokeG.gain, 1, t); lin(w.chokeG.gain, 0.0001, t + 0.005); }
    w.cut(t + 0.006);
  }
  // a new voice of `name` stops every live voice of the group (one hat channel), then joins it
  function joinGroup(v, name, t) {
    v.group = name;
    var list = groupList(v.ctx, name), old = list.slice();
    for (var i = 0; i < old.length; i++) chokeVoice(old[i], t);
    list.push(v);
  }

  // ------------------------------------------------------------ voice: node bag with auto cleanup (as synths.js)
  function voice(ctx, inst) {
    var v = { ctx: ctx, nodes: [], pending: 0, done: false, srcs: [], group: null, chokeG: null };
    if (inst && inst._live) inst._live.push(v);
    if (inst) { inst._noiseHit = inst._noiseHit == null ? 0 : inst._noiseHit + 1; v.noiseOffset = (inst._noiseHit * 0.3819660113) % 1.9; }
    v.track = function (n) { if (n) v.nodes.push(n); return n; };
    v.src = function (src, t0, t1) {
      v.pending++;
      src.onended = function () { v.pending--; if (v.pending <= 0) v.dispose(); };
      v.nodes.push(src); v.srcs.push(src);
      try { src.start(t0); } catch (e) {}
      if (t1 != null) { try { src.stop(t1); } catch (e) {} }
      return src;
    };
    v.osc = function (type, f, t0, t1) {
      var o = ctx.createOscillator();
      try { o.type = type; } catch (e) {}
      setV(o.frequency, f, t0);
      return v.src(o, t0, t1);
    };
    // metal-bank oscillator: the 47.98 % pulse wave when the context has PeriodicWave, else a plain square
    v.pulseOsc = function (bank, f, t0, t1) {
      var o = ctx.createOscillator(), done = false;
      try { if (bank.wave && typeof o.setPeriodicWave === 'function') { o.setPeriodicWave(bank.wave); done = true; } } catch (e) {}
      if (!done) { try { o.type = 'square'; } catch (e2) {} }
      setV(o.frequency, f, t0);
      return v.src(o, t0, t1);
    };
    // The buffer is the same for every hit, so each hit of an instrument starts it at a different place: a real machine never
    // repeats its noise, and identical replays read as samples to the analysis module (L2). The first hit starts at 0 (the scoring
    // tool's single hits are unchanged); later hits step through the buffer by a fixed irrational-ish stride, so a render is still
    // the same twice.
    v.noise = function (t0, t1) {
      var buf = noiseBuf(ctx);
      if (!buf) return null;
      var s = ctx.createBufferSource();
      s.buffer = buf; s.loop = true;
      v.pending++;
      s.onended = function () { v.pending--; if (v.pending <= 0) v.dispose(); };
      v.nodes.push(s); v.srcs.push(s);
      try { s.start(t0, v.noiseOffset || 0); } catch (e) { try { s.start(t0); } catch (e2) {} }
      if (t1 != null) { try { s.stop(t1); } catch (e3) {} }
      return s;
    };
    v.buf = function (buf, t0, t1, rate) {
      if (!buf) return null;
      var s = ctx.createBufferSource();
      s.buffer = buf;
      if (rate != null) setV(s.playbackRate, rate, t0);
      return v.src(s, t0, t1);
    };
    v.gain = function (g0) { var g = ctx.createGain(); val(g.gain, g0 == null ? 1 : g0); return v.track(g); };
    v.filter = function (type, f, q) {
      var b = ctx.createBiquadFilter();
      try { b.type = type; } catch (e) {}
      val(b.frequency, f); val(b.Q, q == null ? 1 : q);
      return v.track(b);
    };
    v.cut = function (t) { for (var i = 0; i < v.srcs.length; i++) { try { v.srcs[i].stop(t); } catch (e) {} } };
    v.dispose = function () {
      if (v.done) return;
      v.done = true;
      for (var i = 0; i < v.nodes.length; i++) disc(v.nodes[i]);
      v.nodes.length = 0;
      if (v.group) { var list = groupList(ctx, v.group), k = list.indexOf(v); if (k >= 0) list.splice(k, 1); }
      if (inst && inst._live) { var j = inst._live.indexOf(v); if (j >= 0) inst._live.splice(j, 1); }
    };
    return v;
  }
  // the voice's output node: a gain into inst.pre; hats join their group here (the gain is the choke fade)
  function outOf(v, inst, group, t) {
    var g = v.gain(1);
    v.chokeG = g;
    con(g, inst.pre);
    if (group) joinGroup(v, group, t);
    return g;
  }

  // ------------------------------------------------------------ instrument base
  function makeInst(ctx, type, spec, opts, build) {
    var inst = { type: type, ctx: ctx, out: null, pre: null, _shaper: null, _live: [] };
    K.defineParams(inst, spec, function (name, v, o) {
      if (!ctx) return;
      var at = (o && typeof o.at === 'number') ? o.at : ctx.currentTime;
      if (name === 'level' && inst.out) K.target(inst.out.gain, v, at, 0.01);
      if (name === 'drive' && inst._shaper) { try { inst._shaper.curve = driveCurve(v); } catch (e) {} }
      if (inst.onParam) inst.onParam(name, v, o);
    });
    if (opts) for (var k in opts) if (opts.hasOwnProperty(k) && spec.hasOwnProperty(k)) inst.set(k, opts[k]);
    inst.trigger = function () {};
    inst.panic = function () {
      try {
        if (!ctx || !inst.out) return;
        var now = ctx.currentTime, lv = inst.params.level == null ? 1 : inst.params.level;
        K.cancel(inst.out.gain, now); setV(inst.out.gain, lv, now); lin(inst.out.gain, 0.0001, now + 0.02); setV(inst.out.gain, lv, now + 0.05);
        var live = inst._live.slice();
        for (var i = 0; i < live.length; i++) live[i].cut(now + 0.03);
      } catch (e) {}
    };
    inst.dispose = function () { inst.panic(); disc(inst.pre); disc(inst.out); disc(inst._shaper); };
    if (!ctx) return inst;
    try {
      inst.out = ctx.createGain();
      val(inst.out.gain, inst.params.level == null ? 1 : inst.params.level);
      inst.pre = ctx.createGain();
      inst._shaper = ctx.createWaveShaper();
      try { inst._shaper.oversample = '2x'; } catch (e) {}
      try { inst._shaper.curve = driveCurve(inst.params.drive || 0); } catch (e) {}
      inst.pre.connect(inst._shaper);
      inst._shaper.connect(inst.out);
      build(inst);
    } catch (e) {
      inst.out = inst.out || null;
    }
    var raw = inst.trigger;
    inst.trigger = function (t, ev) {
      try { if (!inst.out) return; raw(t == null ? ctx.currentTime : t, ev || {}); } catch (e) {}
    };
    return inst;
  }

  var BUILD = {};
  function base(extra, drive) {
    var s = { level: P(0, 1.5, 1, ''), drive: P(0, 1, drive || 0, '') };
    for (var k in extra) if (extra.hasOwnProperty(k)) s[k] = extra[k];
    return s;
  }

  // ================================================================ TR-808
  // Values: Roland TR-808 service notes (manual) unless the spec row's basis says otherwise.
  // ---- bd808: 1 ms pulse into a bridged-T ringing near `tune` (56 Hz typical, p. 14). The stem is shortened for ~6 ms
  // after every trigger (centre-frequency ratio 2.34 with the loading that gives 56 Hz, see BD808; Werner's "more than an
  // octave", the manual's "twice" for Q43's ON period, p. 5). A slow "sigh" (droop) follows. Accent raises the trigger, so
  // the peak is 2.86x an unaccented hit (check table).
  BUILD.bd808 = {
    spec: base({
      tune: P(45, 70, BD808.tune, 'Hz', 'manual', 'p. 14: 18 ms period (56 Hz) at 12 o\'clock; bare RC 45.7 Hz, Werner model 49.5 Hz'),
      decay: P(0.05, 0.8, 0.3, 's', 'manual', 'p. 14: 50 / 300 / 800 ms, time to 1/10 of the peak'),
      tone: P(400, 5000, 1200, 'Hz', 'prior', 'low-pass after the resonator (TONE pot)'),
      shift: P(1, 3, BD808.shift, 'x', 'manual', 'attack centre-frequency ratio on every hit: stem 53.8k -> 6.8k with the load that gives 56 Hz, 2.34 (A2 SPICE); bare network 2.81; manual "twice"'),
      shiftTime: P(0.003, 0.012, BD808.shiftTime, 's', 'paper', 'duration of the attack shift, 5 to 6 ms'),
      droop: P(0, 1, 0.1, '', 'prior', 'pitch sigh over the decay (x 0.3 = fraction)'),
      click: P(0, 1, 0.3, '', 'paper', 'level of the 1 ms trigger edge')
    }, 0.15),
    build: function (inst) {
      var ctx = inst.ctx;
      inst.trigger = function (t, ev) {
        var p = inst.params, a = ampOf(ev, inst), v = voice(ctx, inst);
        var tc = tcOf(p.decay), st = p.shiftTime, f0 = p.tune * p.shift;
        var end = t + 0.002 + tc * 9 + 0.03;
        var o = v.osc('sine', f0, t, end), tEnd = t + st;
        target(o.frequency, p.tune, tEnd, 0.0015);
        target(o.frequency, p.tune * (1 - 0.3 * p.droop), tEnd + 0.008, p.decay / 3);
        var g = v.gain(0);
        setV(g.gain, 0, t); lin(g.gain, a * 0.9, t + 0.001); target(g.gain, 0, t + 0.001, tc);
        con(o, g);
        var lpC = v.filter('lowpass', 5000, Q_BW), cg = v.gain(a * 0.8 * p.click);
        var s1 = v.buf(pulseBuf(ctx, BD808.pulseMs), t, t + 0.01);
        con(s1, cg); con(cg, lpC);
        // the retriggering pulse (C39, R161, D52) when the shift ends
        var cg2 = v.gain(a * 0.4 * p.click), s2 = v.buf(pulseBuf(ctx, BD808.pulseMs), t + st, t + st + 0.01);
        con(s2, cg2); con(cg2, lpC);
        var lp = v.filter('lowpass', p.tone, Q_BW);
        con(g, lp); con(lpC, lp);
        con(lp, outOf(v, inst, null, t));
      };
    }
  };

  // ---- sd808: two bridged-T oscillators at 238 and 476 Hz (table; schematic 249.6 / 499 before loading) plus
  // contour-gated high-passed noise. TONE (VR8) is the output balance between the two resonators (p. 6), not a
  // noise filter. SNAPPY (VR9) sets the snappy contour, which is added to the trigger so it also kicks the oscillators.
  // W1, 10 Dec 2026:
  // - each resonator rings with its own decay. A2's simulation of B2's part values (tools/spice/808/ref/resonators.json):
  //   r1 (249.5 Hz) falls to 1/10 in 52.7 ms, r2 (498 Hz) in 16.7 ms, the bare cores; loading can only shorten them.
  //   `decay` is now the 238 Hz resonator's time to 1/10 (53 ms), and the 476 Hz one follows at 16.7 / 52.7 of it. Before,
  //   both shared one 60 ms envelope: the table's 60 ms is the whole voice, noise included (A2, section 4).
  // - the noise high-pass is the Sallen-Key pair B2 read (C66 = C67 0.0018u, R201 22k, R202 47k): natural frequency
  //   1/(2 pi sqrt(22k 47k) 1.8n) = 2750 Hz, Q 0.73 with the smaller resistor in the feedback (the order A2 takes for the hat
  //   filters; Q 0.34 the other way). Hand formula, topology assumed. Was 1200 Hz with no source. B2's first-order corner
  //   at 589 Hz (C69, R205) is left out: it takes 0.2 dB at 2.75 kHz.
  // - the noise level against the tone (a factory trimmer, p. 6, value unread) is set so the whole voice falls to 1/10 in
  //   the table's 60 ms at 12 o'clock, with the noise gate's own 48 ms time constant (Q48, C56 x R194) kept.
  var SD808 = { r2ratio: 16.7 / 52.7, hp: 2750, hpQ: 0.73, noise: 0.53 };
  BUILD.sd808 = {
    spec: base({
      tune: P(120, 400, 238, 'Hz', 'manual', 'p. 14: 4.2 ms period; the second resonator is tune x ratio'),
      ratio: P(1.5, 3, 2.0, 'x', 'manual', 'p. 14: 2.1 ms (476 Hz) over 4.2 ms (238 Hz)'),
      tone: P(0, 1, 0.5, '', 'manual', 'balance 238 Hz (0) to 476 Hz (1) resonator, p. 6; centre = equal'),
      snappy: P(0, 1, 0.5, '', 'manual', 'noise and snappy contour amplitude (VR9)'),
      decay: P(0.03, 0.5, 0.053, 's', 'manual', '238 Hz resonator to 1/10: simulated core 52.7 ms (A2, B2 part values); the 476 Hz one rings 16.7 / 52.7 as long'),
      noiseDecay: P(0.03, 0.6, 0.11, 's', 'manual', 'noise gate tau 48 ms (Q48, C56 x R194) = 0.11 s to 1/10')
    }, 0.1),
    build: function (inst) {
      var ctx = inst.ctx;
      inst.trigger = function (t, ev) {
        var p = inst.params, a = ampOf(ev, inst), v = voice(ctx, inst), sn = p.snappy;
        var tcN = tcOf(p.noiseDecay), end = t + Math.max(p.decay, p.noiseDecay, 0.06) * 4 + 0.05;
        var bus = v.gain(1), o1 = v.osc('sine', p.tune, t, end), o2 = v.osc('sine', p.tune * p.ratio, t, end);
        var g1 = v.gain(Math.min(1, 2 * (1 - p.tone))), g2 = v.gain(Math.min(1, 2 * p.tone));
        var e1 = v.gain(0), e2 = v.gain(0), gB = v.gain(0);
        expEnv(e1.gain, t, a * 0.3, 0, tcOf(p.decay));
        expEnv(e2.gain, t, a * 0.3, 0, tcOf(p.decay * SD808.r2ratio));
        expEnv(gB.gain, t, a * 0.15 * sn, 0, tcOf(0.05));
        con(o1, g1); con(o2, g2); con(g1, e1); con(g2, e2); con(e1, bus); con(e2, bus); con(g1, gB); con(g2, gB); con(gB, bus);
        var n = v.noise(t, end);
        if (n) {
          var hp = v.filter('highpass', SD808.hp, qdb(SD808.hpQ)), gN = v.gain(0);
          expEnv(gN.gain, t, a * SD808.noise * sn, 0, tcN);
          con(n, hp); con(hp, gN); con(gN, bus);
        }
        con(bus, outOf(v, inst, null, t));
      };
    }
  };

  // ---- claps (shared by cp808 and cp909): bandpassed noise, a few narrow pulses, then the main decay.
  // 808 (p. 6): three pulses gated by a 30 ms pulse, envelope tau 38.5 ms (R365 x C144), main decay after the third pulse.
  function clapVoice(inst, t, ev, o) {
    var ctx = inst.ctx, p = inst.params, a = o.nine ? ampOf9(ev) : ampOf(ev, inst), v = voice(ctx, inst);
    var sp = p[o.spacingKey], nb = Math.max(1, Math.round(p.bursts)), btc = p.burstDecay;
    if (o.gate) nb = Math.min(nb, Math.floor(o.gate / sp + 1e-9) + 1);       // the pulse generator only runs while the gate is on
    var tcT = tcOf(p.decay * (o.nine ? 1 : STRETCH.cp)), tLast = t + (nb - 1) * sp, end = tLast + Math.max(btc * 9, p.decay * 5.5) + 0.05;
    var n = v.noise(t, end);
    if (!n) return;
    var bp = v.filter('bandpass', p.tone, p.q), gB = v.gain(0), gT = v.gain(0), out = v.gain(1);
    if (o.hp) { var hp = v.filter('highpass', o.hp, 0.7); con(n, hp); con(hp, bp); } else con(n, bp);
    setV(gB.gain, 0, t);
    for (var i = 0; i < nb; i++) {
      var ti = t + i * sp, lv = (o.tau ? Math.exp(-i * sp / o.tau) : (i === 0 ? 1 : 0.5)) * a * 1.4;
      setV(gB.gain, lv, ti);
      target(gB.gain, 0, ti, btc);
    }
    setV(gT.gain, 0, t); setV(gT.gain, 0, tLast); lin(gT.gain, a * p.tail * 1.1, tLast + 0.006); target(gT.gain, 0, tLast + 0.006, tcT);   // the main decay swells in behind the last pulse
    con(bp, gB); con(bp, gT); con(gB, out); con(gT, out);
    con(out, outOf(v, inst, null, t));
  }
  BUILD.cp808 = {
    spec: base({
      tone: P(500, 3000, 1000, 'Hz', 'manual', 'band-pass 1000 Hz, block diagram p. 7'),
      q: P(0.5, 8, 2, '', 'prior', 'band-pass Q, no source'),
      bursts: P(1, 6, 3, '', 'manual', 'three pulses (Fig. 13-5), limited by the 30 ms gate'),
      spacing: P(0.004, 0.03, 0.01, 's', 'prior', 'tooth spacing, comparator-timed in the original, not derivable'),
      burstDecay: P(0.003, 0.02, 0.008, 's', 'prior', 'time constant of each narrow pulse, no source'),
      decay: P(0.05, 0.6, 0.1, 's', 'manual', 'p. 14: 100 ms main decay after the third pulse, to 1/10'),
      tail: P(0, 1, 0.5, '', 'prior', 'level of the main decay against the pulses')
    }, 0),
    build: function (inst) { inst.trigger = function (t, ev) { clapVoice(inst, t, ev, { spacingKey: 'spacing', hp: 0, nine: false, gate: 0.03, tau: 0.0385 }); }; }
  };

  // ---- the metal bank voices: ch808, oh808, cy808, cb808
  // sum of the six pulse oscillators (frequencies x tune ratio, optional per-unit tolerance spread)
  // The six Schmitt oscillators run all the time on the machine (cymbal paper section 3): a hit opens a VCA on oscillators
  // that are already running, so each hit catches them at a different phase. Each hit's oscillator is started at the time the
  // free-running one would have passed phase 0, t0 - frac(f t0) / f, so its phase at t0 is that of an oscillator running
  // since time 0 (W1, 10 Dec 2026; before, every hit started all six at phase 0, so every hit was the same waveform).
  // The VCAs sit after the band-passes, so the filters are already ringing on the running bank when the VCA opens.
  function metalSum(v, t0, t1, ratio, spread, freqs) {
    var bank = bankOf(v.ctx), sum = v.gain(0.16), list = freqs || bank.freqs;
    for (var i = 0; i < list.length; i++) {
      var j = spread > 0 ? 1 + METAL.spread[i % METAL.spread.length] * 0.05 * spread : 1, f = list[i] * ratio * j;
      var ts = t0 - (((f * t0) % 1) + 1) % 1 / f;
      con(v.pulseOsc(bank, f, ts >= 0 ? ts : t0, t1), sum);
    }
    return sum;
  }
  function hat808(open) {
    return {
      spec: base({
        tune: P(0.7, 1.4, 1, 'x', 'prior', 'ratio on the six oscillator frequencies'),
        spread: P(0, 1, 0, '', 'paper', 'per-oscillator tolerance jitter, +/-5 % at 1 (component tolerance, paper section 3)'),
        hp: open ? P(5000, 14000, METAL.hpOpen, 'Hz', 'manual', 'Sallen-Key high-pass C66 R147 R146 = 7.8 kHz (calculated)')
                 : P(5000, 14000, METAL.hpClosed, 'Hz', 'manual', 'Sallen-Key high-pass C72 R153 R155 = 11.7 kHz (calculated)'),
        decay: open ? P(0.09, 0.6, 0.45, 's', 'manual', 'p. 14: 90 / 450 / 600 ms, time to 1/10 of the peak')
                    : P(0.03, 0.1, 0.05, 's', 'manual', 'p. 14: 50 ms, fixed on the machine, to 1/10')
      }, 0),
      build: function (inst) {
        var ctx = inst.ctx;
        inst.trigger = function (t, ev) {
          var p = inst.params, a = ampOf(ev, inst), v = voice(ctx, inst), st = open ? STRETCH.hatO : STRETCH.hatC, end = t + p.decay * st * 4 + 0.1;
          var sum = metalSum(v, t, end, p.tune, p.spread);
          var bp1 = v.filter('bandpass', METAL.bp[0], METAL.bpQ[0]), bp2 = v.filter('bandpass', METAL.bp[1], METAL.bpQ[1]);
          var bands = v.gain(1), vca = v.gain(0), hp = v.filter('highpass', p.hp, qdb(METAL.hpQHat));
          // one VCA per hat: the service notes gate CH with Q30 and OH with Q27 (p. 6, p. 13, B2 third pass). W1, 10 Dec 2026:
          // was two bands with their own decays (0.6x on the upper band, a prior); with the circuit's filter Qs the high-pass
          // passes almost only stage a, so the voice's decay was the prior's 0.6x and OH measured 32 to 40 % short.
          expEnv(vca.gain, t, a * 1.6, 0, tcOf(p.decay * st));
          con(sum, bp1); con(sum, bp2); con(bp1, bands); con(bp2, bands); con(bands, vca);
          con(vca, hp);
          con(hp, outOf(v, inst, 'hat808', t));
        };
      }
    };
  }
  BUILD.ch808 = hat808(false);
  BUILD.oh808 = hat808(true);

  // ---- cy808: three bands (BPF a, BPF b, high-pass 14.4 kHz), each with its own decay; tone scales the third band
  BUILD.cy808 = {
    spec: base({
      tune: P(0.7, 1.4, 1, 'x', 'prior', 'ratio on the six oscillator frequencies'),
      spread: P(0, 1, 0, '', 'paper', 'per-oscillator tolerance jitter'),
      tone: P(0, 1, 0.5, '', 'manual', 'divider VR4 over the band outputs: mainly the third band (paper section 10)'),
      decay: P(0.35, 1.2, 0.8, 's', 'manual', 'p. 14: 350 / 800 / 1200 ms, time to 1/10; mid and high bands 0.57x and 0.21x are priors')
    }, 0),
    build: function (inst) {
      var ctx = inst.ctx;
      inst.trigger = function (t, ev) {
        var p = inst.params, a = ampOf(ev, inst), v = voice(ctx, inst), end = t + p.decay * STRETCH.cy * 4 + 0.1;
        var sum = metalSum(v, t, end, p.tune, p.spread), mix = v.gain(1);
        var bands = [[v.filter('bandpass', METAL.bp[0], METAL.bpQ[0]), 1, 1], [v.filter('bandpass', METAL.bp[1], METAL.bpQ[1]), 0.57, 1],
                     [v.filter('highpass', METAL.hp, qdb(METAL.hpQCy)), 0.21, 0.15 + 0.85 * p.tone]];
        for (var i = 0; i < bands.length; i++) {
          var g = v.gain(0);
          expEnv(g.gain, t, a * 0.95 * bands[i][2], 0, tcOf(p.decay * bands[i][1] * STRETCH.cy));
          con(sum, bands[i][0]); con(bands[i][0], g); con(g, mix);
        }
        con(mix, outOf(v, inst, null, t));
      };
    }
  };

  // ---- cb808: only the 800 and 540 Hz oscillators, band-pass, two-stage envelope (one contour generator)
  // W1, 10 Dec 2026: the two-stage envelope from the circuit B2 read. The manual (p. 6) says R82 and C34 in series, in
  // parallel with C9, give "abrupt level decay at the initial trailing edge". With C9 charged and C34 empty at the trigger,
  // C9 shares its charge into C34 through R82: tau = R82 x C9 C34 / (C9 + C34) = 33k x 0.32u = 10.55 ms, down to
  // C9 / (C9 + C34) = 0.32 of the start; both then discharge together (the long stage, set by the table's 50 ms; its
  // resistor was not read). So the fast part is 0.68 of the peak with tau 10.55 ms, times the long decay. Was 0.75 with a
  // 15 ms time to 1/10 (io-808).
  var CB808 = { w: 0.68, fastT10: 0.01055 * LN10 };
  BUILD.cb808 = {
    spec: base({
      tune: P(0.7, 1.4, 1, 'x', 'manual', 'ratio on 540 and 800 Hz (1.85 ms and 1.25 ms periods, p. 14)'),
      tone: P(1000, 5000, 2640, 'Hz', 'prior', 'band-pass centre; 2.64 kHz is Reid\'s CR8000 figure and io-808\'s, the manual\'s values give 1.0 kHz'),
      decay: P(0.02, 1, 0.05, 's', 'manual', 'p. 14: 50 ms, time to 1/10; long stage of the envelope'),
      fast: P(0.005, 0.05, CB808.fastT10, 's', 'manual', 'short stage to 1/10: C9 0.47u sharing its charge into R82 33k + C34 1u, tau 10.55 ms (p. 6 text, B2 values)')
    }, 0),
    build: function (inst) {
      var ctx = inst.ctx;
      inst.trigger = function (t, ev) {
        var p = inst.params, a = ampOf(ev, inst), v = voice(ctx, inst), end = t + Math.max(p.decay * STRETCH.cb, p.fast) * 4 + 0.1;
        var sum = metalSum(v, t, end, p.tune, 0, bankOf(ctx).cowbell);
        var bp = v.filter('bandpass', p.tone, 1), gF = v.gain(0), gL = v.gain(0), mix = v.gain(1);
        var tl = tcOf(p.decay * STRETCH.cb), tf = 1 / (1 / tcOf(p.fast) + 1 / tl);     // [w e^-t/tf + (1-w)] e^-t/tl as two exponentials
        expEnv(gF.gain, t, a * 2.0 * CB808.w, 0, tf);
        expEnv(gL.gain, t, a * 2.0 * (1 - CB808.w), 0, tl);
        con(sum, bp); con(bp, gF); con(bp, gL); con(gF, mix); con(gL, mix);
        con(mix, outOf(v, inst, null, t));
      };
    }
  };

  // ---- toms and congas: bridged-T resonator like the kick, higher pitch, short pitch drop, a little noise and a click
  // ms = the check table's periods (p. 14) at TUNING low / mid / high, hz = the same as frequencies (kept for callers),
  // dec = [osc decay, noise decay] seconds. Periods and the oscillator decay are the check table's; the noise decay is an
  // io-808 prior. The TUNING knob runs through all three table points (W1, 10 Dec 2026): the period is the quadratic
  // through (0, low), (0.5, mid), (1, high) in knob position, so the mid setting lands on the table's mid period. Before,
  // the pitch was linear in Hz between the ends, which put HT and LC at 192.5 Hz against the table's 185, MT at 140 against
  // 135 and HC at 412.5 against 400 at 12 o'clock.
  var TOMS = {
    lt808: { ms: [12.5, 11.1, 10.0], hz: [100, 80], dec: [0.2, 0.2] }, mt808: { ms: [8.3, 7.4, 6.3], hz: [160, 120], dec: [0.13, 0.155] },
    ht808: { ms: [6.1, 5.4, 4.5], hz: [220, 165], dec: [0.1, 0.125] },
    lc808: { ms: [6.1, 5.4, 4.5], hz: [220, 165], dec: [0.18, 0.2] }, mc808: { ms: [4.0, 3.6, 3.2], hz: [310, 250], dec: [0.1, 0.155] },
    hc808: { ms: [2.7, 2.5, 2.2], hz: [455, 370], dec: [0.08, 0.125] }
  };
  function tomHz(d, tune) {
    var u = clamp(tune, 0, 100) / 100, a = d.ms[0], b = d.ms[1], c = d.ms[2];
    var ms = a * (1 - u) * (1 - 2 * u) + 4 * b * u * (1 - u) + c * u * (2 * u - 1);   // Lagrange quadratic through the three table points
    return 1000 / ms;
  }
  // noise: io-808's pink noise at gain 0.2 against its oscillator (tomConga.js 64, 74; B2 second pass), a prior. A12 had
  // doubled it to 0.4 with no source; at 0.4 the noise was as loud as the tone (centroid 960 Hz on a 90 Hz tom) and the
  // period could not be read from the render, where the service notes' table reads one clean period per voice (W1, measured
  // with tools/drums-bench.js). Back to io-808's 0.2.
  var TOM_NOISE = 0.2;
  function tom808(name) {
    var d = TOMS[name];
    return {
      spec: base({
        tune: P(0, 100, 50, '%', 'manual', 'panel TUNING through the p. 14 periods at low / mid / high (quadratic in the knob)'),
        decay: P(d.dec[0] * 0.4, d.dec[0] * 4, d.dec[0], 's', 'manual', 'p. 14 mid decay, time to 1/10 of the peak'),
        noiseDecay: P(0.03, 0.5, d.dec[1], 's', 'prior', 'noise decay (io-808)'),
        sweep: P(0, 1, 0.3, '', 'manual', 'germanium diodes: first few ms 1.2 to 1.4x higher in pitch (p. 6)'),
        noise: P(0, 1, 1, '', 'prior', 'noise level; 1 = io-808 gain 0.2'),
        click: P(0, 1, 1, '', 'prior', 'trigger edge (io-808 1 ms, gain 0.3)')
      }, 0),
      build: function (inst) {
        var ctx = inst.ctx;
        inst.trigger = function (t, ev) {
          var p = inst.params, a = ampOf(ev, inst), v = voice(ctx, inst), f = tomHz(d, p.tune);
          var end = t + Math.max(p.decay, p.noiseDecay) * 4 + 0.05, mix = v.gain(1);
          var o = v.osc('sine', f * (1 + p.sweep), t, end);
          target(o.frequency, f, t, 0.005);
          var g = v.gain(0);
          expEnv(g.gain, t, a * 0.65, 0, tcOf(p.decay));
          con(o, g); con(g, mix);
          var n = v.noise(t, end);
          if (n) {
            var lp = v.filter('lowpass', 10000, Q_BW), gN = v.gain(0);
            expEnv(gN.gain, t, a * TOM_NOISE * p.noise, 0, tcOf(p.noiseDecay));
            con(n, lp); con(lp, gN); con(gN, mix);
          }
          var cg = v.gain(a * 0.3 * p.click), s = v.buf(pulseBuf(ctx, 1), t, t + 0.01);
          con(s, cg); con(cg, mix);
          con(mix, outOf(v, inst, null, t));
        };
      }
    };
  }
  for (var tn in TOMS) if (TOMS.hasOwnProperty(tn)) BUILD[tn] = tom808(tn);

  // ---- cl808: IC20a bridged-T, R312 R308 C117 give 2526 Hz (table 2500 Hz), 25 ms
  BUILD.cl808 = {
    spec: base({
      tune: P(1500, 4000, 2526, 'Hz', 'manual', 'schematic 2526 Hz, check table 2500 Hz (0.4 ms)'),
      decay: P(0.01, 0.1, 0.025, 's', 'manual', 'p. 14: 25 ms, time to 1/10'),
      q: P(0.5, 12, 3, '', 'prior', 'band-pass Q')
    }, 0),
    build: function (inst) {
      var ctx = inst.ctx;
      inst.trigger = function (t, ev) {
        var p = inst.params, a = ampOf(ev, inst), v = voice(ctx, inst), tc = tcOf(p.decay), end = t + p.decay * 4 + 0.03;
        var o = v.osc('triangle', p.tune, t, end), bp = v.filter('bandpass', p.tune, p.q), g = v.gain(0);
        expEnv(g.gain, t, a * 1.6, 0, tc);
        con(o, bp); con(bp, g); con(g, outOf(v, inst, null, t));
      };
    }
  };

  // ---- rs808: IC21 bridged-T at 452.5 Hz (table 455 Hz) and the table's 1667 Hz element, plus a click; decay 10 ms
  // W1, 10 Dec 2026: the 455 Hz part is now what the circuit is, a resonator struck by the 1 ms trigger pulse (p. 4): the
  // pulse into a band-pass whose Q sets the ring, Q = t10 x pi x f / ln 10 (6.2 for the table's 10 ms at 455 Hz; A2's bare
  // core is Q 6.66, 11.8 ms, and loading damps it towards the table). Before, a sine at 452.5 Hz was switched on at full
  // level under an envelope and then band-passed, which measured 12.4 ms against the table's 10. The level is scaled so the
  // ring's peak is the old envelope's (1.4) at any TUNE or DECAY. The 1667 Hz element and the click are unchanged priors.
  function ring808(v, t, f, t10, amp, pulseMs) {
    var q = Math.max(0.5, t10 * Math.PI * f / LN10), tau = pulseMs / 1000;
    var pf = Math.abs(Math.sin(Math.PI * f * tau)) / (Math.PI * f);             // |spectrum| of the pulse at f
    var g = v.gain(amp / Math.max(1e-9, pf * 2 * Math.PI * f / q)), bp = v.filter('bandpass', f, q);
    con(v.buf(pulseBuf(v.ctx, pulseMs), t, t + pulseMs / 1000 + 0.005), bp); con(bp, g);
    return g;
  }
  // the whole voice (pulse onset, click and 1667 Hz element) reaches 1/10 about 2.8 ms later than the ring alone (measured,
  // tools/drums-bench.js: ring 10 ms -> voice 12.8 ms; ring 30 ms -> 31.5 ms), and the table's 10 ms is the whole voice's
  var RS808_ONSET = 0.0028;
  BUILD.rs808 = {
    spec: base({
      tune: P(0.5, 2, 1, 'x', 'prior', 'ratio on every frequency'),
      decay: P(0.005, 0.08, 0.01, 's', 'manual', 'p. 14: 10 ms, time to 1/10 (the ring of the 455 Hz resonator)'),
      click: P(0, 1, 0.5, '', 'prior', '2 ms trigger edge')
    }, 0.2),
    build: function (inst) {
      var ctx = inst.ctx;
      inst.trigger = function (t, ev) {
        var p = inst.params, a = ampOf(ev, inst), v = voice(ctx, inst), tc = tcOf(p.decay), end = t + p.decay * 4 + 0.03, r = p.tune;
        var mix = v.gain(1);
        con(ring808(v, t, 455 * r, Math.max(0.002, p.decay - RS808_ONSET), a * 1.4, 1), mix);
        var o2 = v.osc('triangle', 1667 * r, t, end), hp = v.filter('highpass', 1667 * r, Q_BW), g2 = v.gain(0);
        expEnv(g2.gain, t, a * 0.6, 0, tc);
        con(o2, hp); con(hp, g2); con(g2, mix);
        var cg = v.gain(a * 0.5 * p.click), s = v.buf(pulseBuf(ctx, 2), t, t + 0.02);
        con(s, cg); con(cg, mix);
        con(mix, outOf(v, inst, null, t));
      };
    }
  };

  // ---- ma808: noise through the Q68 high-pass (RC corners 2.34 to 10.6 kHz), linear decay 25 ms (short) or 35 ms (long)
  BUILD.ma808 = {
    spec: base({
      tone: P(1500, 9000, 2340, 'Hz', 'manual', 'high-pass lower corner 1/(2 pi 68k 1n) = 2.34 kHz; a 10.6 kHz low-pass follows'),
      decay: P(0.01, 0.1, 0.025, 's', 'manual', 'p. 14: 25 ms (short) or 35 ms (long)')
    }, 0),
    build: function (inst) {
      var ctx = inst.ctx;
      inst.trigger = function (t, ev) {
        var p = inst.params, a = ampOf(ev, inst), v = voice(ctx, inst), end = t + p.decay + 0.03;
        var n = v.noise(t, end);
        if (!n) return;
        var hp = v.filter('highpass', p.tone, Q_BW), lp = v.filter('lowpass', 10600, Q_BW), g = v.gain(0);
        setV(g.gain, 0, t); lin(g.gain, a * 0.5, t + 0.0002); lin(g.gain, 0, t + 0.0002 + p.decay / 0.9);   // a linear fall reaches 1/10 at 0.9 of its length; `decay` is the time to 1/10 (W1)
        con(n, hp); con(hp, lp); con(lp, g); con(g, outOf(v, inst, null, t));
      };
    }
  };

  // ================================================================ TR-909
  // ---- bd909: sine body with an exponential pitch fall from `start` to `end` (time constant = panel Tune), flat for
  // `hold` then a time-constant decay, plus a click (panel Attack). andremichelle/tr-909 bassdrum.ts / preset.ts.
  BUILD.bd909 = {
    spec: base({
      start: P(150, 400, BD909.start, 'Hz', 'source', 'bassdrum.ts FreqStart 274; the VCO frequency is not resolved in the manual'),
      end: P(40, 70, BD909.end, 'Hz', 'source', 'bassdrum.ts FreqEnd 53'),
      tune: P(0.007, 0.04, 0.007, 's (time constant)', 'manual', 'pitch envelope R57 22k x C9 0.33u = 7.3 ms, with VR2 100k = 40 ms; source default 7 ms (7 to 29.4)'),
      decay: P(0.0155, 0.35, 0.035, 's (time constant)', 'manual', 'R58 47k x C8 0.33u = 15.5 ms up to 346 ms with VR5 1M; source default 35 ms (12 to 100)'),
      hold: P(0, 0.1, BD909.hold, 's', 'source', 'ReleaseStartTime 0.060'),
      attack: P(-12, 6, 0, 'dB', 'source', 'panel Attack = click gain in dB (bassdrum.ts 36); the range is a choice'),
      clickDecay: P(0.0003, 0.003, 0.0007, 's', 'manual', 'ENV2: R41 22k x C12 0.033u = 0.73 ms'),
      clickLp: P(500, 8000, 3000, 'Hz', 'prior', 'ER-99 3 kHz')
    }, 0.1),
    build: function (inst) {
      var ctx = inst.ctx;
      inst.trigger = function (t, ev) {
        var p = inst.params, a = ampOf9(ev), v = voice(ctx, inst);
        var end = t + 0.0003 + p.hold + p.decay * 9 + 0.03;
        var o = v.osc('sine', p.start, t, end);
        target(o.frequency, p.end, t, p.tune);
        var g = v.gain(0), mix = v.gain(1);
        expEnv(g.gain, t, a * 0.65, p.hold, p.decay);
        con(o, g); con(g, mix);
        var n = v.noise(t, t + p.clickDecay * 9 + 0.02);
        if (n) {
          var lp = v.filter('lowpass', p.clickLp, 0.7), gc = v.gain(0);
          expEnv(gc.gain, t, a * 0.4 * dbToGain(p.attack), 0, p.clickDecay);
          con(n, lp); con(lp, gc); con(gc, mix);
        }
        con(mix, outOf(v, inst, null, t));
      };
    }
  };

  // ---- sd909: two sine body oscillators with a short downward glide + high-passed noise. Tune = octaves on the body
  // (snaredrum.ts 22), Tone = noise decay time constant 40 to 200 ms (preset.ts 73), Snappy = noise gain in dB.
  BUILD.sd909 = {
    spec: base({
      tune: P(-0.5, 0.5, 0, 'oct', 'source', 'preset.ts 76 TuneMapping, applied to the tone part only'),
      tone: P(0.10, 0.34, 0.2, 's (time constant)', 'source', 'noise decay, preset.ts 73 default 200 ms (range 40 to 200); the manual\'s RC gives 103 to 338 ms, unreconciled'),
      snappy: P(-18, 6, 0, 'dB', 'source', 'noise gain, snaredrum.ts 24; the range is a choice'),
      base: P(120, 300, 190, 'Hz', 'prior', 'body oscillator 1; absolute pitch not resolved in the manual (VR6 tune pot)'),
      ratio: P(1.2, 1.8, 1.47, 'x', 'manual', 'VCO-2 over VCO-1 = C69 0.01u / C71 0.0068u'),
      bodyDecay: P(0.04, 0.3, 0.1, 's', 'prior', 'seconds to 1/10, ER-99 100 ms'),
      glide: P(0, 4, 1, 'x', 'prior', 'extra pitch at the start = f x (1 + glide); ER-99 4x'),
      glideTime: P(0.01, 0.03, 0.02, 's', 'manual', 'pitch bend "about 20 ms" (p. 6)'),
      hpf: P(800, 6000, 2000, 'Hz', 'prior', 'noise high-pass, no source')
    }, 0.04),
    build: function (inst) {
      var ctx = inst.ctx;
      inst.trigger = function (t, ev) {
        var p = inst.params, a = ampOf9(ev), v = voice(ctx, inst), ng = dbToGain(p.snappy);
        var f1 = p.base * Math.pow(2, p.tune), tcB = tcOf(p.bodyDecay), end = t + Math.max(p.bodyDecay * 4, p.tone * 7) + 0.05;
        var bus = v.gain(1), gB = v.gain(0);
        expEnv(gB.gain, t, a * 0.4, 0, tcB);
        for (var i = 0; i < 2; i++) {
          var f = f1 * (i ? p.ratio : 1), o = v.osc('sine', f * (1 + p.glide), t, end);
          target(o.frequency, f, t, p.glideTime / 3);
          con(o, gB);
        }
        con(gB, bus);
        var n = v.noise(t, end);
        if (n) {
          var hp = v.filter('highpass', p.hpf, 0.7), gN = v.gain(0);
          expEnv(gN.gain, t, a * 0.35 * ng, 0, p.tone);
          con(n, hp); con(hp, gN); con(gN, bus);
        }
        con(bus, outOf(v, inst, null, t));
      };
    }
  };

  // ---- toms: pitched sine with a pitch envelope and a little noise; hold 30 ms then time-constant decay
  // (processor.ts 139-143, preset.ts 72). Base pitches and pitch envelope are priors (ER-99).
  var TOMS909 = { lt909: 100, mt909: 160, ht909: 240 };
  function tom909(name) {
    var f0 = TOMS909[name];
    return {
      spec: base({
        tune: P(-0.5, 0.5, 0, 'oct', 'source', 'preset.ts 76 TuneMapping around the tom base'),
        decay: P(0.038, 0.38, 0.15, 's (time constant)', 'manual', 'ENV2 R111 56k x C21 0.68u = 38 ms up to 378 ms with VR11 500k; source default 150 ms (40 to 150)'),
        hold: P(0.01, 0.1, 0.03, 's', 'source', 'processor.ts 139-143 release start 30 ms'),
        base: P(f0 * 0.6, f0 * 1.6, f0, 'Hz', 'prior', 'ER-99 100/200/300 adjusted, memory'),
        depth: P(0, 3, 1, 'x', 'prior', 'pitch envelope extra = f x depth; ER-99 2x'),
        pitchDecay: P(0.02, 0.25, 0.1, 's (time constant)', 'prior', 'ER-99 100 ms'),
        noise: P(0, 0.3, 0.05, '', 'prior', 'ER-99 0.05')
      }, 0.1),
      build: function (inst) {
        var ctx = inst.ctx;
        inst.trigger = function (t, ev) {
          var p = inst.params, a = ampOf9(ev), v = voice(ctx, inst), f = p.base * Math.pow(2, p.tune);
          var end = t + p.hold + p.decay * 9 + 0.05, mix = v.gain(1);
          var o = v.osc('sine', f * (1 + p.depth), t, end);
          target(o.frequency, f, t, p.pitchDecay);
          var g = v.gain(0);
          expEnv(g.gain, t, a * 0.65, p.hold, p.decay);
          con(o, g); con(g, mix);
          var n = v.noise(t, t + 0.06);
          if (n) { var gN = v.gain(0); expEnv(gN.gain, t, a * p.noise, 0, 0.008); con(n, gN); con(gN, mix); }
          con(mix, outOf(v, inst, null, t));
        };
      }
    };
  }
  for (var t9 in TOMS909) if (TOMS909.hasOwnProperty(t9)) BUILD[t9] = tom909(t9);

  // ---- rs909: click into three parallel band-passes F1 495, F2 219, F3 1053 Hz (manual, from C and R; ER-99 had 500/220/950
  // with Q 10.5 and gains 10:20:30, kept as priors), high-pass 100
  BUILD.rs909 = {
    spec: base({
      tune: P(0.5, 2, 1, 'x', 'manual', 'ratio on the three resonances 495, 219, 1053 Hz'),
      decay: P(0.003, 0.01, 0.005, 's', 'manual', 'scope: ringing about 5 ms; seconds to 1/10'),
      q: P(2, 20, 10.5, '', 'prior', 'ER-99 10.5')
    }, 0.6),
    build: function (inst) {
      var ctx = inst.ctx;
      inst.trigger = function (t, ev) {
        var p = inst.params, a = ampOf9(ev), v = voice(ctx, inst), end = t + p.decay * 4 + 0.05;
        var s = v.buf(pulseBuf(ctx, 1), t, t + 0.02), sum = v.gain(1), hp = v.filter('highpass', 100, 0.7), g = v.gain(0);
        var fs = [219, 495, 1053], gs = [10, 20, 30];
        for (var i = 0; i < 3; i++) {
          var bp = v.filter('bandpass', fs[i] * p.tune, p.q), gi = v.gain(gs[i] / 60 * 2.2);
          con(s, bp); con(bp, gi); con(gi, sum);
        }
        expEnv(g.gain, t, a * 1.0, 0, tcOf(p.decay));
        con(sum, hp); con(hp, g); con(g, outOf(v, inst, null, t));
      };
    }
  };

  // ---- cp909: the clap circuit (SOS: generated by a circuit, not a sample). Noise through a band-pass and a 185 Hz high-pass
  // (R202 39k, C56 0.022u, manual); burst count, spacing and band-pass centre are unresolved in the scan (ER-99: 1200 Hz, 10 ms).
  BUILD.cp909 = {
    spec: base({
      tone: P(700, 2500, 1200, 'Hz', 'prior', 'ER-99 band-pass 1200'),
      q: P(0.5, 4, 1, '', 'prior', 'band-pass Q'),
      spread: P(0.004, 0.02, 0.01, 's', 'prior', 'burst spacing, by eye on the scope, ER-99 10 ms'),
      bursts: P(3, 5, 4, '', 'prior', 'scope by eye, about 4 to 5'),
      burstDecay: P(0.003, 0.02, 0.008, 's', 'prior', 'time constant of each burst'),
      decay: P(0.1, 0.6, 0.1, 's', 'prior', 'tail, seconds to 1/10; the scope shows a tail of roughly 0.1 s'),
      tail: P(0, 1, 0.4, '', 'prior', 'tail amount')
    }, 0),
    build: function (inst) { inst.trigger = function (t, ev) { clapVoice(inst, t, ev, { spacingKey: 'spread', hp: 185, nine: true, gate: 0, tau: 0 }); }; }
  };

  // ---- the sampled 909 voices, synthesised once per context into buffers (plain JS DSP)
  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function biquad(type, fc, q, sr) {
    var w = 2 * Math.PI * Math.min(fc, sr * 0.45) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al, b0, b1, b2;
    if (type === 'lowpass') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: -2 * c / a0, a2: (1 - al) / a0 };
  }
  function runBiquad(co, x) {
    var x1 = 0, x2 = 0, y1 = 0, y2 = 0, y;
    for (var i = 0; i < x.length; i++) {
      y = co.b0 * x[i] + co.b1 * x1 + co.b2 * x2 - co.a1 * y1 - co.a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y;
    }
  }
  // kind: 'ch' | 'oh' (flat, the voice applies hold + decay), 'cr' | 'rd' (envelope baked in, plays through).
  // Lengths are the ROM address ranges at the 30 kHz sample clock (manual p. 5): closed 0x2000, open 0x6000, crash/ride 0x8000 samples.
  var HAT_KINDS = {
    ch: { n: ROM909.ch, hp: 6000, lp: 9000, noise: 0.6, env: null, seed: 909001 },
    oh: { n: ROM909.oh, hp: 6000, lp: 9000, noise: 0.5, env: null, seed: 909002 },
    cr: { n: ROM909.cr, hp: 3000, lp: 12000, noise: 0.7, env: [[0.22, 0.6], [0.55, 0.4]], seed: 909003 },
    rd: { n: ROM909.rd, hp: 2500, lp: 12000, noise: 0.35, env: [[0.25, 0.7], [0.6, 0.3]], seed: 909004 }
  };
  // crush 0: a clean buffer at the context rate; crush > 0: the 6-bit, 30 kHz ROM character (bits 8 - 2 x crush, 6 at 1)
  function renderHat(ctx, kind, crush) {
    var cfg = HAT_KINDS[kind], rom = crush > 0, sr = rom ? ROM909.rate : (ctx.sampleRate || 44100);
    var n = rom ? cfg.n : Math.round(cfg.n / ROM909.rate * sr), x = new Float32Array(n), rnd = mulberry(cfg.seed);
    var i, j, fr = METAL.freqs, ph = [];
    for (j = 0; j < fr.length; j++) ph.push(rnd());
    var mul = (kind === 'rd') ? 3 : (kind === 'cr' ? 5 : 7);          // oscillator ratios are priors; shifted up so the band-limit keeps metal
    for (i = 0; i < n; i++) {
      var s = 0, tt = i / sr;
      for (j = 0; j < fr.length; j++) { var q = (tt * fr[j] * mul + ph[j]) % 1; s += q < METAL.duty ? 1 : -1; }
      x[i] = s / fr.length * (1 - cfg.noise) + (rnd() * 2 - 1) * cfg.noise;
    }
    runBiquad(biquad('highpass', cfg.hp, 0.7, sr), x);
    runBiquad(biquad('lowpass', cfg.lp, 0.7, sr), x);
    runBiquad(biquad('lowpass', cfg.lp, 0.7, sr), x);
    var fade = Math.round(0.01 * sr);
    for (i = 0; i < n; i++) {
      var te = i / sr, e = 1;
      if (cfg.env) { e = 0; for (j = 0; j < cfg.env.length; j++) e += cfg.env[j][1] * Math.exp(-te / cfg.env[j][0]); e *= Math.min(1, te / 0.002); }
      if (n - i < fade) e *= (n - i) / fade;                           // no click when the ROM run ends
      x[i] *= e;
    }
    var pk = 0;
    for (i = 0; i < n; i++) if (Math.abs(x[i]) > pk) pk = Math.abs(x[i]);
    var sc = pk > 0 ? 0.9 / pk : 1;
    if (rom) {                                                          // 6-bit DAC (hex latch + resistor ladder)
      var lv = Math.pow(2, 8 - 2 * crush - 1);
      for (i = 0; i < n; i++) x[i] = Math.round(x[i] * sc * lv) / lv;
      sc = 1;
    }
    var b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    for (i = 0; i < n; i++) d[i] = x[i] * sc;
    return b;
  }
  function hatBuf(ctx, kind, crush) {
    var c = cacheOf(ctx), key = kind + ':' + Math.round(crush * 100);
    if (!c.bufs[key]) { try { c.bufs[key] = renderHat(ctx, kind, crush); } catch (e) { c.bufs[key] = null; } }
    return c.bufs[key];
  }
  // ---- the owner's TR-909 sample ROMs (E1, Pressing Crew 2026-11-26). The ROM images are Roland's copyright: they stay
  // on the owner's machine (git-ignored local/roms/tr909/) and are never in this repository; nothing here contains them.
  // Identification: every chip is 32768 bytes (HN61256P, 32 K x 8), so the size only says "a sample ROM"; the chip is
  // named by CRC32 and SHA-1 against the values MAME's roland_tr909.cpp records (C1-hardware.md 5.5). A file that matches
  // neither is refused unless the caller passes {allowUnverified: true, chip: 'hat' | 'crash' | 'ride'}; it then plays
  // flagged unverified.
  // Decoding (settled on the owner's ROMs, log-E1.md): the six data bits are D2..D7 (D0 and D1 are always 0 on the crash
  // and ride chips; the hat chip carries low bits only in the quiet tail of the open hat, which the six-bit latch IC68
  // drops), offset binary with silence at code 32 (every sound ends on 32): x = (code - 32) / 32, code = byte >> 2.
  // Address windows (service notes p. 5, B3; the owner's hat ROM agrees): open hat 0x0000-0x5FFF, closed hat
  // 0x6000-0x7FFF (two recordings, not one with two gates: the data at 0x6000 starts from silence with a new attack),
  // crash and ride the whole chip. Read clock about 30 kHz (60 kHz / 2, ROM909.rate); the crash and ride Tune scales it.
  // DAC: stair steps (zero-order hold), then the reconstruction low-pass the notes name without values (prior: two
  // 2nd-order 12 kHz sections), rendered once per context at 4x the context rate and decimated. Envelopes: hats through
  // the VCA (hold + decay, as the synthesized hats); crash and ride from the address (RA11, anti-log taper, Q71): an
  // exponential over the chip's length, CYM_ENV dB down at the last address. Crash and ride read clock: 30 kHz at the
  // Tune minimum, one octave of travel (CYM_TUNE0 = +0.5 oct at the panel's centre, Tune 0). Neither the envelope depth
  // nor the crash/ride clock is in the notes C1 and B3 read; both are fitted to the owner's Rob Roy set (CSHD0 / CSHDA,
  // RIDED0 / RIDEDA: the full chip at 30 kHz matches the Tune-0 lengths, the Tune-10 ones are half; the peak-to--20 dB
  // times 845 / 430 ms and 695 / 380 ms give about 15 and 13 dB): basis prior, one unit through one sampler (log-E1.md).
  var ROMSIZE = 0x8000, ROMGAIN = 0.9, RECON_HZ = 12000;
  var CYM_ENV = { cr909: 15, rd909: 13 }, CYM_TUNE0 = 0.5;
  var ROMCHIPS = {
    hat: { part: 'HN61256P-PC43', ic: 'IC69', file: 'hn61256p__c43.ic69', crc32: '2aaae11b', sha1: '22a34d603e78673bb096f5e56a8971afe14d8fee', voices: ['ch909', 'oh909'] },
    crash: { part: 'HN61256P-PC42', ic: 'IC62', file: 'hn61256p__c42.ic62', crc32: 'dc61cf1a', sha1: 'bc730107b0c391f4879c9777a3e85f3e57f3aad6', voices: ['cr909'] },
    ride: { part: 'HN61256P-PC44', ic: 'IC54', file: 'hn61256p__c44.ic54', crc32: '01a9b435', sha1: 'daa54c58c7e3ae3398f125568537ec82d5bd1dfd', voices: ['rd909'] }
  };
  var ROMWIN = { oh909: { chip: 'hat', from: 0, to: 0x6000 }, ch909: { chip: 'hat', from: 0x6000, to: 0x8000 },
                 cr909: { chip: 'crash', from: 0, to: 0x8000 }, rd909: { chip: 'ride', from: 0, to: 0x8000 } };
  var ROMS = { hat: null, crash: null, ride: null }, romGen = 0;
  var CRC_T = null;
  function crc32(u) {
    if (!CRC_T) { CRC_T = new Int32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c; } }
    var crc = -1;
    for (var i = 0; i < u.length; i++) crc = CRC_T[(crc ^ u[i]) & 0xff] ^ (crc >>> 8);
    return ('0000000' + ((crc ^ -1) >>> 0).toString(16)).slice(-8);
  }
  function sha1(u) {                                                  // FIPS 180-4, bytes in, hex out
    var ml = u.length, nb = ((ml + 8) >> 6) + 1, w = new Int32Array(nb * 16), i;
    for (i = 0; i < ml; i++) w[i >> 2] |= u[i] << (24 - (i & 3) * 8);
    w[ml >> 2] |= 0x80 << (24 - (ml & 3) * 8);
    w[nb * 16 - 1] = (ml * 8) >>> 0; w[nb * 16 - 2] = Math.floor(ml / 0x20000000);
    var h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0, W = new Int32Array(80);
    for (var b = 0; b < nb; b++) {
      for (i = 0; i < 16; i++) W[i] = w[b * 16 + i];
      for (i = 16; i < 80; i++) { var x = W[i - 3] ^ W[i - 8] ^ W[i - 14] ^ W[i - 16]; W[i] = (x << 1) | (x >>> 31); }
      var a = h0, bb = h1, c = h2, d = h3, e = h4;
      for (i = 0; i < 80; i++) {
        var f, k2;
        if (i < 20) { f = (bb & c) | (~bb & d); k2 = 0x5A827999; } else if (i < 40) { f = bb ^ c ^ d; k2 = 0x6ED9EBA1; }
        else if (i < 60) { f = (bb & c) | (bb & d) | (c & d); k2 = 0x8F1BBCDC; } else { f = bb ^ c ^ d; k2 = 0xCA62C1D6; }
        var tmp = (((a << 5) | (a >>> 27)) + f + e + k2 + W[i]) | 0;
        e = d; d = c; c = (bb << 30) | (bb >>> 2); bb = a; a = tmp;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + bb) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
    }
    return [h0, h1, h2, h3, h4].map(function (v) { return ('0000000' + (v >>> 0).toString(16)).slice(-8); }).join('');
  }
  function bytesOf(x) {
    if (!x) return null;
    if (x instanceof Uint8Array) return x;
    if (typeof ArrayBuffer !== 'undefined' && x instanceof ArrayBuffer) return new Uint8Array(x);
    if (x.buffer && typeof x.byteLength === 'number') return new Uint8Array(x.buffer, x.byteOffset || 0, x.byteLength);
    if (typeof x.byteLength === 'number' && typeof x.slice === 'function') { try { return new Uint8Array(x); } catch (e) {} }
    return null;
  }
  // six data bits D2..D7, offset binary, silence at code 32
  function decodeRom(u) { var x = new Float32Array(u.length); for (var i = 0; i < u.length; i++) x[i] = ((u[i] >> 2) - 32) / 32; return x; }
  function loadOne(u, opts) {
    var out = { chip: null, verified: false, voices: [], ok: false, size: u.length, crc32: null, sha1: null, error: null };
    if (u.length !== ROMSIZE) { out.error = 'size ' + u.length + ' bytes: a TR-909 sample ROM (HN61256P) is 32768'; return out; }
    out.crc32 = crc32(u); out.sha1 = sha1(u);
    var chip = null, k;
    for (k in ROMCHIPS) if (ROMCHIPS.hasOwnProperty(k) && ROMCHIPS[k].crc32 === out.crc32 && ROMCHIPS[k].sha1 === out.sha1) chip = k;
    if (chip) out.verified = true;
    else if (opts && opts.allowUnverified && ROMCHIPS.hasOwnProperty(opts.chip)) chip = opts.chip;
    else { out.error = 'checksum ' + out.crc32 + ' / ' + out.sha1 + ' matches no TR-909 sample ROM' + (opts && opts.allowUnverified ? ' (unverified needs opts.chip: hat, crash or ride)' : ' (pass {allowUnverified: true, chip} to play it anyway)'); return out; }
    if (opts && opts.chip && ROMCHIPS.hasOwnProperty(opts.chip) && opts.chip !== chip && out.verified) { out.error = 'the checksum says ' + chip + ', not ' + opts.chip; return out; }
    ROMS[chip] = { data: decodeRom(u), verified: out.verified, crc32: out.crc32, sha1: out.sha1, source: (opts && opts.source) || 'bytes' };
    romGen++;
    out.chip = chip; out.voices = ROMCHIPS[chip].voices.slice(); out.ok = true;
    return out;
  }
  // bytes: an ArrayBuffer / typed array of one chip, a concatenation of 32 KB chips, or an array of them.
  // Returns {chip, verified, voices, ok, error, crc32, sha1} for one chip; for several, also {chips: [...]} with chip
  // the names joined by ',', verified true only if all are, voices the union. Never throws.
  function loadRom(bytes, opts) {
    try {
      var list = [], i, j;
      if (Array.isArray(bytes)) { for (i = 0; i < bytes.length; i++) list.push(bytesOf(bytes[i])); }
      else list.push(bytesOf(bytes));
      var parts = [];
      for (i = 0; i < list.length; i++) {
        var u = list[i];
        if (!u) { parts.push({ chip: null, verified: false, voices: [], ok: false, error: 'not bytes (ArrayBuffer or Uint8Array expected)' }); continue; }
        if (u.length > ROMSIZE && u.length % ROMSIZE === 0) { for (j = 0; j < u.length; j += ROMSIZE) parts.push(loadOne(u.subarray(j, j + ROMSIZE), opts)); }
        else parts.push(loadOne(u, opts));
      }
      if (parts.length === 1) return parts[0];
      var good = parts.filter(function (p) { return p.ok; }), voices = [];
      good.forEach(function (p) { p.voices.forEach(function (v) { if (voices.indexOf(v) < 0) voices.push(v); }); });
      return { chips: parts, chip: good.map(function (p) { return p.chip; }).join(','), verified: good.length === parts.length && good.every(function (p) { return p.verified; }),
               voices: voices, ok: good.length > 0, error: good.length === parts.length ? null : parts.filter(function (p) { return !p.ok; }).map(function (p) { return p.error; }).join('; ') };
    } catch (e) { return { chip: null, verified: false, voices: [], ok: false, error: String(e && e.message) }; }
  }
  // chip: 'hat' | 'crash' | 'ride', or none for all: the synthesized buffers play again
  function unloadRom(chip) {
    var k, n = 0;
    for (k in ROMS) if (ROMS.hasOwnProperty(k) && (!chip || chip === k) && ROMS[k]) { ROMS[k] = null; n++; }
    if (n) romGen++;
    return n;
  }
  function romStatus() {
    var o = { loaded: [], verified: true, chips: {} }, k;
    for (k in ROMCHIPS) if (ROMCHIPS.hasOwnProperty(k)) {
      var r = ROMS[k], c = ROMCHIPS[k];
      o.chips[k] = { loaded: !!r, verified: !!(r && r.verified), part: c.part, ic: c.ic, file: c.file, size: ROMSIZE, crc32: r ? r.crc32 : null, sha1: r ? r.sha1 : null, expect: { crc32: c.crc32, sha1: c.sha1 }, voices: c.voices.slice(), source: r ? r.source : null };
      if (r) { o.loaded.push(k); if (!r.verified) o.verified = false; }
    }
    if (!o.loaded.length) o.verified = false;
    o.fetch = autoState;                                             // loadRomsFrom: 'off' (never asked), 'loading', 'loaded', 'absent'
    return o;
  }
  // a voice's ROM buffer on a context (null when its chip is not loaded): window, cymbal envelope, ZOH at 4x, low-pass, decimate
  function renderRom(ctx, type) {
    var w = ROMWIN[type], r = ROMS[w.chip], sr = ctx.sampleRate || 44100, os = 4, fo = sr * os, i;
    var len = w.to - w.from, src = new Float32Array(len), dB = CYM_ENV[type];
    for (i = 0; i < len; i++) src[i] = r.data[w.from + i] * (dB ? Math.pow(10, -dB / 20 * i / len) : 1);
    var nOut = Math.floor(len / ROM909.rate * sr), nOs = nOut * os, y = new Float32Array(nOs), step = ROM909.rate / fo;
    for (i = 0; i < nOs; i++) y[i] = src[Math.min(len - 1, Math.floor(i * step))];
    runBiquad(biquad('lowpass', RECON_HZ, Math.SQRT1_2, fo), y);
    runBiquad(biquad('lowpass', RECON_HZ, Math.SQRT1_2, fo), y);
    var b = ctx.createBuffer(1, nOut, sr), d = b.getChannelData(0), pk = 0;
    for (i = 0; i < nOut; i++) { d[i] = y[i * os] * ROMGAIN; if (Math.abs(d[i]) > pk) pk = Math.abs(d[i]); }
    if (pk > 0.98) for (i = 0; i < nOut; i++) d[i] *= 0.98 / pk;
    return b;
  }
  function romBuf(ctx, type) {
    var w = ROMWIN[type];
    if (!w || !ROMS[w.chip]) return null;
    var c = cacheOf(ctx), key = 'rom:' + type + ':' + romGen;
    if (c.bufs[key] === undefined) { try { c.bufs[key] = renderRom(ctx, type); } catch (e) { c.bufs[key] = null; } }
    return c.bufs[key];
  }
  // Pages: Drums.loadRomsFrom(baseUrl) fetches the three chips from a folder, ONLY when a caller asks (nothing is fetched
  // at load, at create or at start). Without an argument the base is app/assets/tr909-rom/, resolved from this script's
  // own URL as worklets.js does: the committed place planned for when the owner makes the repository private (until then
  // the files live in the git-ignored local/roms/tr909/, and a caller passes that folder). A missing file resolves to
  // "absent" for that chip; a failed fetch never throws (the browser itself still logs a 404 line when asked for a
  // missing file). Resolves to Drums.romStatus() plus {asked: base, chips: per-file results}.
  var autoState = 'off', scriptUrl = null;
  try { if (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) scriptUrl = document.currentScript.src; } catch (e) {}
  function defaultRomBase() {
    try { if (scriptUrl) return new URL('../assets/tr909-rom/', scriptUrl).href; } catch (e) {}
    return 'assets/tr909-rom/';
  }
  function loadRomsFrom(base) {
    base = (typeof base === 'string' && base) ? base.replace(/\/?$/, '/') : defaultRomBase();
    var done = function (chips) { var st = romStatus(); st.asked = base; st.results = chips; return st; };
    if (typeof fetch !== 'function') return Promise.resolve(done([]));
    var url = function (f) { try { return new URL(f, base).href; } catch (e) { return base + f; } };
    var get = function (k) {
      var u = url(ROMCHIPS[k].file);
      var p;
      try { p = fetch(u); } catch (e) { p = Promise.resolve(null); }
      return Promise.resolve(p).then(function (r) { return r && r.ok ? r.arrayBuffer() : null; }, function () { return null; })
        .then(function (ab) { return ab && ab.byteLength ? loadOne(new Uint8Array(ab), { source: u }) : { chip: k, ok: false, absent: true, file: ROMCHIPS[k].file }; },
              function () { return { chip: k, ok: false, absent: true, file: ROMCHIPS[k].file }; });
    };
    autoState = 'loading';
    return Promise.all([get('hat'), get('crash'), get('ride')]).then(function (all) {
      autoState = all.some(function (p) { return p.ok; }) ? 'loaded' : 'absent';
      return done(all);
    }, function () { autoState = 'absent'; return done([]); });
  }

  function hat909(open) {
    var kind = open ? 'oh' : 'ch';
    return {
      spec: base({
        decay: open ? P(0.03, 0.16, 0.069, 's (time constant)', 'source', 'preset.ts 74 OpenedHihatMapping, default about 69 ms')
                    : P(0.008, 0.06, 0.008, 's (time constant)', 'source', 'preset.ts 75 ClosedHihatMapping, default 8 ms; the manual puts the closed path at 1/10 of the open one for the same pot position'),
        hold: open ? P(0.004, 0.05, 0.012, 's', 'source', 'processor.ts 150 release start 0.012') : P(0.002, 0.05, 0.006, 's', 'source', 'processor.ts 151 release start 0.006'),
        crush: P(0, 1, 1, '', 'manual', '1 = the ROM: 6-bit (hex latch IC68 + RA9), 30 kHz clock (60 kHz / 2); 0 = a clean buffer'),
        rom: P(0, 1, 1, '', 'manual', '1 = play the owner\'s TR-909 hi-hat ROM (HN61256P-PC43, IC69) when one is loaded (Drums.loadRom), 0 = the synthesized buffer; with no ROM loaded the synthesized buffer plays either way')
      }, 0),
      build: function (inst) {
        var ctx = inst.ctx;
        inst.trigger = function (t, ev) {
          var p = inst.params, a = ampOf9(ev), v = voice(ctx, inst), b = (p.rom >= 0.5 && romBuf(ctx, inst.type)) || hatBuf(ctx, kind, p.crush);
          if (!b) return;
          var end = Math.min(t + p.hold + p.decay * 9 + 0.02, t + b.duration), g = v.gain(0);
          expEnv(g.gain, t, a, p.hold, p.decay);
          con(v.buf(b, t, end, 1), g);
          con(g, outOf(v, inst, 'hat909', t));
        };
      }
    };
  }
  BUILD.ch909 = hat909(false);
  BUILD.oh909 = hat909(true);
  function cym909(kind) {
    return {
      spec: base({
        tune: P(-0.5, 0.5, 0, 'oct', 'source', 'preset.ts 76 TuneMapping (crash, ride); the Tune pot (VR25 10k) wiring may allow only about +-2 st, unresolved. Pitch and length move together'),
        crush: P(0, 1, 1, '', 'manual', '1 = the ROM: 6-bit, 30 kHz; 0 = a clean buffer'),
        rom: P(0, 1, 1, '', 'manual', '1 = play the owner\'s TR-909 ' + (kind === 'cr' ? 'crash ROM (HN61256P-PC42, IC62)' : 'ride ROM (HN61256P-PC44, IC54)') + ' when one is loaded (Drums.loadRom), 0 = the synthesized buffer; with no ROM loaded the synthesized buffer plays either way')
      }, 0),
      build: function (inst) {
        var ctx = inst.ctx;
        inst.trigger = function (t, ev) {
          var p = inst.params, a = ampOf9(ev), v = voice(ctx, inst), rb = p.rom >= 0.5 ? romBuf(ctx, inst.type) : null, b = rb || hatBuf(ctx, kind, p.crush);
          if (!b) return;
          var rate = Math.pow(2, p.tune + (rb ? CYM_TUNE0 : 0)), g = v.gain(a);   // Tune: the read clock, so pitch and length move together
          con(v.buf(b, t, t + b.duration / rate + 0.02, rate), g);
          con(g, outOf(v, inst, null, t));
        };
      }
    };
  }
  BUILD.cr909 = cym909('cr');
  BUILD.rd909 = cym909('rd');

  // ------------------------------------------------------------ API
  var TYPES = [
    'bd808', 'sd808', 'cp808', 'ch808', 'oh808', 'cy808', 'cb808', 'lt808', 'mt808', 'ht808', 'lc808', 'mc808', 'hc808', 'rs808', 'cl808', 'ma808',
    'bd909', 'sd909', 'lt909', 'mt909', 'ht909', 'rs909', 'cp909', 'ch909', 'oh909', 'cr909', 'rd909'
  ];

  function has(type) { return BUILD.hasOwnProperty(type); }
  function create(ctx, type, opts) {
    var def = BUILD[type];
    if (!def) {
      try { if (typeof console !== 'undefined' && console.warn) console.warn('[Drums] unknown instrument "' + type + '"'); } catch (e) {}
      def = { spec: { level: { min: 0, max: 1.5, value: 1 } }, build: function () {} };
      type = 'unknown';
    }
    var spec = {};
    for (var p in def.spec) if (def.spec.hasOwnProperty(p)) {
      spec[p] = {};
      for (var q in def.spec[p]) if (def.spec[p].hasOwnProperty(q)) spec[p][q] = def.spec[p][q];
    }
    return makeInst(ctx || null, type, spec, opts, def.build);
  }

  root.Drums = {
    create: create, has: has,
    types: function () { return TYPES.slice(); },
    spec: function (t) { return BUILD[t] ? BUILD[t].spec : null; },
    bank: bankOf,                       // the shared metal bank of a context: {freqs, duty, bp, bpPaper, hp, hpPaper, hpOpen, hpClosed, cowbell, wave}
    ACC808: ACC808, ROM909: ROM909,
    METAL: METAL, STEP_DB: STEP_DB.slice(),
    pulseCoeffs: pulseCoeffs,
    // the owner's TR-909 sample ROMs (hats, crash, ride): see the ROM section above
    loadRom: loadRom, unloadRom: unloadRom, romStatus: romStatus, loadRomsFrom: loadRomsFrom, romBase: defaultRomBase,
    romHash: function (b) { var u = bytesOf(b); return u ? { crc32: crc32(u), sha1: sha1(u), size: u.length } : null; },
    ROMCHIPS: ROMCHIPS, ROMWIN: ROMWIN, decodeRom: function (b) { var u = bytesOf(b); return u ? decodeRom(u) : null; }
  };
})();
