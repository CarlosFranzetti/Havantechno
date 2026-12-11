/* Recut studio - processors.js
 * Global `Processors`: Web Audio effect units with a uniform shape.
 *
 *   var d = Processors.create(ctx, 'delay', {division: '3/16', bpm: 126, feedback: 0.45, mix: 0.2});
 *   src.connect(d.input); d.output.connect(ctx.destination);
 *   d.set('mix', 0.3); d.set('mix', 0, {at: t, ramp: 4});   // ramps are scheduled on the AudioParam
 *   d.bypass(true); d.dispose();
 *
 * Types: filter, saturator, delay (stereo ping-pong, tempo-synced; loop = filters in the feedback path; modRate/modDepth),
 *        reverb (generated impulse, or algo 'freeverb' on native nodes; seed makes the impulse repeatable),
 *        eq3, compressor, limiter, sidechain (ducker: proc.trigger(t); curve 'lin'|'db'),
 *        widener (mid/side; monoBelow keeps the low end mono), chorus (base delay; invert the right channel).
 *        comp, truepeak, plate, room, bandwidth (AudioWorklet units, worklets/fx-processor.js; a native fallback without it; see below).
 * Helpers: Processors.chain(ctx, specs), Processors.channel(ctx), Processors.master(ctx); for the AudioWorklet units
 *        Processors.connectKey(proc, node), Processors.wireKeys(chain, resolve) (a chain spec's key: '<track>') and
 *        Processors.presets(type).
 * Nothing throws: without an AudioContext every unit is an inert object with the same API.
 * Every parameter added after the first version defaults to the old behaviour.
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var K = root.Kit;
  var setV = K.setV, lin = K.lin, expo = K.expo, val = K.val, disc = K.disc, target = K.target, cancel = K.cancel, clamp = K.clamp;

  // schedule a parameter change: immediate (smoothed), or a ramp {at, ramp, from, curve:'lin'|'expo'}
  function auto(ctx, p, v, o) {
    if (!p) return;
    var at = (o && typeof o.at === 'number') ? o.at : ctx.currentTime;
    if (o && o.ramp > 0) {
      cancel(p, at);
      var from = (o.from != null) ? o.from : p.value;
      setV(p, from, at);
      if (o.curve === 'lin' || v <= 0 || from <= 0) lin(p, v, at + o.ramp); else expo(p, v, at + o.ramp);
    } else if (o && typeof o.at === 'number') {
      target(p, v, at, o.tc || 0.03);
    } else {
      target(p, v, at, 0.015);
    }
  }

  // division string '3/16' or '1/8' -> seconds at bpm
  function divSeconds(div, bpm) {
    var m = /^(\d+)\/(\d+)(d|t)?$/.exec(String(div || '').trim());
    if (!m) return null;
    var whole = 4 * 60 / bpm, s = whole * parseInt(m[1], 10) / parseInt(m[2], 10);
    if (m[3] === 'd') s *= 1.5; else if (m[3] === 't') s *= 2 / 3;
    return s;
  }

  // seeded generator (mulberry32): the same seed gives the same stream, so a seeded impulse repeats exactly
  function seededRandom(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // same envelope and high-pass as K.impulse (core.js, not owned here), with the seeded generator instead of Math.random
  function impulseSeeded(ctx, seconds, decay, hp, seed) {
    try {
      var sr = ctx.sampleRate || 44100, n = Math.max(1, Math.floor(sr * seconds));
      var buf = ctx.createBuffer(2, n, sr), ch, i, d, k = 2.5 + 6 * (1 - clamp(decay, 0, 1)), rnd = seededRandom(seed);
      var a = hp ? Math.exp(-2 * Math.PI * hp / sr) : 0;
      for (ch = 0; ch < 2; ch++) {
        d = buf.getChannelData(ch);
        var px = 0, py = 0;
        for (i = 0; i < n; i++) {
          var x = (rnd() * 2 - 1) * Math.pow(1 - i / n, k);
          if (hp) { py = a * (py + x - px); px = x; d[i] = py; } else d[i] = x;
        }
      }
      return buf;
    } catch (e) { return null; }
  }

  // ------------------------------------------------------------ base
  function makeProc(ctx, type, spec, opts, build) {
    var proc = { type: type, ctx: ctx, input: null, output: null, nodes: [], _bypassed: false };
    proc.track = function (n) { if (n) proc.nodes.push(n); return n; };
    K.defineParams(proc, spec, function (name, v, o) { if (ctx && proc.onParam) { try { proc.onParam(name, v, o); } catch (e) {} } });
    proc.bypass = function (b) {
      proc._bypassed = !!b;
      if (!ctx || !proc._wet || !proc._dryBypass) return;
      target(proc._wet.gain, b ? 0 : 1, ctx.currentTime, 0.01);
      target(proc._dryBypass.gain, b ? 1 : 0, ctx.currentTime, 0.01);
    };
    proc.dispose = function () { for (var i = 0; i < proc.nodes.length; i++) disc(proc.nodes[i]); proc.nodes.length = 0; };
    // opts.bypass: true starts the unit bypassed (no fade, so the first sample is already dry). It is not a spec
    // parameter; the Host and a chain spec's `bypass: true` both use it. A bypassed unit's wet path is at gain 0,
    // so its internal makeup gain (DynamicsCompressorNode) reaches the output with no level.
    if (!ctx) {
      if (opts) for (var k in opts) if (opts.hasOwnProperty(k) && k !== 'bypass') proc.set(k, opts[k]);
      if (opts && opts.bypass) proc._bypassed = true;
      proc.trigger = function () {};
      return proc;
    }
    try {
      proc.input = proc.track(ctx.createGain());
      proc.output = proc.track(ctx.createGain());
      proc._wet = proc.track(ctx.createGain());         // processed path -> output
      proc._dryBypass = proc.track(ctx.createGain());   // bypass path
      val(proc._dryBypass.gain, 0);
      proc.input.connect(proc._dryBypass); proc._dryBypass.connect(proc.output);
      proc._wet.connect(proc.output);
      build(proc);                                      // must connect proc.input ... -> proc._wet
      if (opts) for (var k2 in opts) if (opts.hasOwnProperty(k2) && k2 !== 'bypass') proc.set(k2, opts[k2]);
      if (opts && opts.bypass) { proc._bypassed = true; val(proc._wet.gain, 0); val(proc._dryBypass.gain, 1); }
    } catch (e) {
      proc.input = proc.input || null; proc.output = proc.output || null;
    }
    if (!proc.trigger) proc.trigger = function () {};
    return proc;
  }

  var BUILD = {};

  BUILD.filter = {
    spec: { mode: { value: 'lowpass' }, cutoff: { min: 20, max: 20000, value: 20000, unit: 'Hz' }, q: { min: 0.05, max: 20, value: 0.7 },
            gain: { min: -24, max: 24, value: 0, unit: 'dB' } },
    build: function (p) {
      var ctx = p.ctx, f = p.track(ctx.createBiquadFilter());
      f.type = p.params.mode; val(f.frequency, p.params.cutoff); val(f.Q, p.params.q); val(f.gain, p.params.gain);
      p.input.connect(f); f.connect(p._wet);
      p.onParam = function (n, v, o) {
        if (n === 'mode') { try { f.type = v; } catch (e) {} }
        else if (n === 'cutoff') auto(ctx, f.frequency, v, o);
        else if (n === 'q') auto(ctx, f.Q, v, o);
        else if (n === 'gain') auto(ctx, f.gain, v, o);
      };
    }
  };

  // Level: the curve is tanh(k x)/tanh(k), k = 1 + 40 drive, so the wet path's gain is about k/tanh(k) at small signal and
  // falls as the signal grows. With mix m the total gain is (1-m) + m x wet slope, which is level dependent: at drive 0.12,
  // mix 0.5 A9 measured +10.44 dB at -40 dBFS and +4.44 dB at -6 dBFS (mix 1.0: +15.27 dB at small signal; mix 0: 0 dB).
  // No fixed trim makes it unity at every level. The V3 master bypasses it for this reason.
  BUILD.saturator = {
    spec: { drive: { min: 0, max: 1, value: 0.3 }, mix: { min: 0, max: 1, value: 1 }, tone: { min: 500, max: 20000, value: 12000, unit: 'Hz' },
            trim: { min: 0, max: 2, value: 1 } },
    build: function (p) {
      var ctx = p.ctx, sh = p.track(ctx.createWaveShaper()), lp = p.track(ctx.createBiquadFilter());
      var wet = p.track(ctx.createGain()), dry = p.track(ctx.createGain()), trim = p.track(ctx.createGain());
      try { sh.oversample = '2x'; } catch (e) {}
      sh.curve = K.shaperCurve(p.params.drive);
      lp.type = 'lowpass'; val(lp.frequency, p.params.tone); val(lp.Q, 0.5);
      val(wet.gain, p.params.mix); val(dry.gain, 1 - p.params.mix); val(trim.gain, p.params.trim);
      p.input.connect(sh); sh.connect(lp); lp.connect(wet); wet.connect(trim);
      p.input.connect(dry); dry.connect(trim); trim.connect(p._wet);
      p.onParam = function (n, v, o) {
        if (n === 'drive') { try { sh.curve = K.shaperCurve(v); } catch (e) {} }
        else if (n === 'mix') { auto(ctx, wet.gain, v, o); auto(ctx, dry.gain, 1 - v, o); }
        else if (n === 'tone') auto(ctx, lp.frequency, v, o);
        else if (n === 'trim') auto(ctx, trim.gain, v, o);
      };
    }
  };

  // loop: false (default) puts tone and hp on the input, so only the first echo is filtered as well.
  //       true puts them in the feedback path (left and right each have their own pair), so every repeat darkens.
  // modRate/modDepth: a sine LFO (Hz) scaled by modDepth (s) and added to both delay times.
  BUILD.delay = {
    spec: { time: { min: 0.01, max: 2, value: 0.357, unit: 's' }, division: { value: '' }, bpm: { min: 40, max: 300, value: 126 },
            feedback: { min: 0, max: 0.95, value: 0.4 }, mix: { min: 0, max: 1, value: 0.25 }, tone: { min: 300, max: 20000, value: 3500, unit: 'Hz' },
            pingpong: { value: true }, hp: { min: 20, max: 5000, value: 200, unit: 'Hz' },
            loop: { value: false }, modRate: { min: 0, max: 20, value: 0, unit: 'Hz' }, modDepth: { min: 0, max: 0.05, value: 0, unit: 's' } },
    build: function (p) {
      var ctx = p.ctx, P = p.params;
      var src = p.track(ctx.createGain());                                        // fan-out of the input
      var dL = p.track(ctx.createDelay(2.1)), dR = p.track(ctx.createDelay(2.1));
      var fbL = p.track(ctx.createGain()), fbR = p.track(ctx.createGain());
      var lp = p.track(ctx.createBiquadFilter()), hp = p.track(ctx.createBiquadFilter());     // input filters (loop off), left loop filters (loop on)
      var lpR = p.track(ctx.createBiquadFilter()), hpR = p.track(ctx.createBiquadFilter());   // right loop filters (loop on)
      var wet = p.track(ctx.createGain()), dry = p.track(ctx.createGain()), inR = p.track(ctx.createGain());
      var merger = p.track(ctx.createChannelMerger(2));
      var lfo = p.track(ctx.createOscillator()), lfoG = p.track(ctx.createGain());
      lp.type = 'lowpass'; lpR.type = 'lowpass'; hp.type = 'highpass'; hpR.type = 'highpass';
      val(lp.frequency, P.tone); val(lpR.frequency, P.tone); val(lp.Q, 0.5); val(lpR.Q, 0.5);
      val(hp.frequency, P.hp); val(hpR.frequency, P.hp); val(hp.Q, 0.5); val(hpR.Q, 0.5);
      val(dL.delayTime, P.time); val(dR.delayTime, P.time);
      val(fbL.gain, P.feedback); val(fbR.gain, P.feedback); val(wet.gain, P.mix); val(dry.gain, 1 - P.mix);
      lfo.type = 'sine'; val(lfo.frequency, P.modRate); val(lfoG.gain, P.modDepth);
      lfo.connect(lfoG); lfoG.connect(dL.delayTime); lfoG.connect(dR.delayTime);
      try { lfo.start(); } catch (e) {}
      p.input.connect(src);
      // The routing is set again whenever loop or pingpong changes: disconnect the nodes below, then connect the mode's graph.
      function wire() {
        var pp = !!P.pingpong;
        [src, dry, inR, lp, hp, lpR, hpR, fbL, fbR, dL, dR, merger, wet].forEach(disc);
        src.connect(dry); dry.connect(p._wet);
        if (P.loop) { src.connect(dL); src.connect(inR); }                       // the input enters unfiltered
        else { src.connect(hp); hp.connect(lp); lp.connect(dL); lp.connect(inR); }
        inR.connect(dR);
        if (P.loop) {
          dL.connect(fbL); fbL.connect(hp); hp.connect(lp); lp.connect(pp ? dR : dL);          // tone and hp inside the loop
          dR.connect(fbR); fbR.connect(hpR); hpR.connect(lpR); lpR.connect(pp ? dL : dR);
        } else {
          dL.connect(fbL); fbL.connect(pp ? dR : dL);
          dR.connect(fbR); fbR.connect(pp ? dL : dR);
        }
        dL.connect(merger, 0, 0); dR.connect(merger, 0, 1);
        merger.connect(wet); wet.connect(p._wet);
        val(inR.gain, pp ? 0 : 1);
      }
      function retime(o) {
        var s = P.division ? divSeconds(P.division, P.bpm) : null;
        if (s == null) s = P.time;
        s = clamp(s, 0.01, 2);
        auto(ctx, dL.delayTime, s, o); auto(ctx, dR.delayTime, s, o);
      }
      p.onParam = function (n, v, o) {
        if (n === 'time' || n === 'division' || n === 'bpm') retime(o);
        else if (n === 'feedback') { auto(ctx, fbL.gain, v, o); auto(ctx, fbR.gain, v, o); }
        else if (n === 'mix') { auto(ctx, wet.gain, v, o); auto(ctx, dry.gain, 1 - v, o); }
        else if (n === 'tone') { auto(ctx, lp.frequency, v, o); auto(ctx, lpR.frequency, v, o); }
        else if (n === 'hp') { auto(ctx, hp.frequency, v, o); auto(ctx, hpR.frequency, v, o); }
        else if (n === 'pingpong' || n === 'loop') wire();
        else if (n === 'modRate') auto(ctx, lfo.frequency, v, o);
        else if (n === 'modDepth') auto(ctx, lfoG.gain, v, o);
      };
      wire();
      var d0 = p.dispose; p.dispose = function () { try { lfo.stop(); } catch (e) {} d0(); };
    }
  };

  // Freeverb (Jezar, public domain): per channel 8 parallel lowpass-feedback combs, then 4 series allpasses.
  // Lengths are at 44.1 kHz and scale with sampleRate; the right channel adds `spread` to every length.
  // input: Freeverb's fixed input gain 0.015 times its output scale 3, folded into one gain (the network is linear).
  var FV = { comb: [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], ap: [556, 441, 341, 225], spread: 23, input: 0.045 };

  // reverb. algo 'ir' (default): a generated stereo impulse in a ConvolverNode; decay, seed and hp shape the impulse.
  //         algo 'freeverb': 8 combs + 4 allpasses per channel on native nodes (about 90 nodes per instance). size is
  //         the RT60 in seconds (comb feedback set per comb from its length, so it automates without a buffer swap),
  //         damp is the comb damping, decay and seed do not apply. predelay, hp and mix apply to both.
  // Switching algo drops the old nodes and builds the new ones.
  BUILD.reverb = {
    spec: { size: { min: 0.2, max: 8, value: 2.2, unit: 's' }, decay: { min: 0, max: 1, value: 0.6 }, damp: { min: 500, max: 20000, value: 5000, unit: 'Hz' },
            predelay: { min: 0, max: 0.2, value: 0.012, unit: 's' }, mix: { min: 0, max: 1, value: 0.25 }, hp: { min: 20, max: 2000, value: 160, unit: 'Hz' },
            algo: { value: 'ir' }, seed: { min: 0, max: 999999, value: 0 } },
    build: function (p) {
      var ctx = p.ctx, P = p.params, sr = ctx.sampleRate;
      var pre = p.track(ctx.createDelay(0.25));
      var wet = p.track(ctx.createGain()), dry = p.track(ctx.createGain());
      var algoNodes = [], conv = null, lp = null, hpF = null, combs = [];
      val(pre.delayTime, P.predelay); val(wet.gain, P.mix); val(dry.gain, 1 - P.mix);
      p.input.connect(pre); p.input.connect(dry); dry.connect(p._wet); wet.connect(p._wet);

      function own(n) { algoNodes.push(p.track(n)); return n; }
      function clear() {
        for (var i = 0; i < algoNodes.length; i++) {
          disc(algoNodes[i]);
          var j = p.nodes.indexOf(algoNodes[i]); if (j >= 0) p.nodes.splice(j, 1);
        }
        algoNodes = []; conv = null; lp = null; hpF = null; combs = [];
      }
      function fbGain(len, rt) { return Math.pow(10, -3 * (len / sr) / rt); }   // loop gain giving -60 dB after rt seconds
      function regen() {
        if (!conv) return;
        var ir = (P.seed > 0) ? impulseSeeded(ctx, P.size, P.decay, P.hp, Math.floor(P.seed)) : K.impulse(ctx, P.size, P.decay, P.hp);
        if (ir) { try { conv.buffer = ir; } catch (e) {} }
      }
      function buildIR() {
        conv = own(ctx.createConvolver()); lp = own(ctx.createBiquadFilter());
        lp.type = 'lowpass'; val(lp.frequency, P.damp); val(lp.Q, 0.5);
        pre.connect(conv); conv.connect(lp); lp.connect(wet);
        regen();
      }
      function buildFreeverb() {
        var sc = sr / 44100, c, i, k, len, D, lpC, g, G, N, O, prev, off, fed;
        hpF = own(ctx.createBiquadFilter()); hpF.type = 'highpass'; val(hpF.frequency, P.hp); val(hpF.Q, 0.5);
        try { hpF.channelCount = 2; hpF.channelCountMode = 'explicit'; } catch (e) {}
        var spl = own(ctx.createChannelSplitter(2)), gl = own(ctx.createGain()), gr = own(ctx.createGain());
        var mg = own(ctx.createChannelMerger(2));
        val(gl.gain, FV.input); val(gr.gain, FV.input);
        pre.connect(hpF); hpF.connect(spl); spl.connect(gl, 0); spl.connect(gr, 1);
        mg.connect(wet);
        for (c = 0; c < 2; c++) {
          off = c ? Math.round(FV.spread * sc) : 0;
          fed = [];
          for (i = 0; i < FV.comb.length; i++) {
            // comb: the delay's input sums (L+R) and the loop gain g; loop = delay -> lowpass (damp) -> g -> delay
            len = Math.round(FV.comb[i] * sc) + off;
            D = own(ctx.createDelay(1)); val(D.delayTime, len / sr);
            lpC = own(ctx.createBiquadFilter()); lpC.type = 'lowpass'; val(lpC.frequency, P.damp); val(lpC.Q, -3);
            g = own(ctx.createGain()); val(g.gain, fbGain(len, P.size));
            gl.connect(D); gr.connect(D); D.connect(lpC); lpC.connect(g); g.connect(D);
            combs.push({ g: g, f: lpC, len: len });
            fed.push(D);
          }
          prev = fed;
          for (i = 0; i < FV.ap.length; i++) {
            // allpass (feedback 0.5): input + 0.5 * delayed into the delay, output = delayed - input
            len = Math.round(FV.ap[i] * sc) + off;
            D = own(ctx.createDelay(1)); val(D.delayTime, len / sr);
            G = own(ctx.createGain()); val(G.gain, 0.5);
            N = own(ctx.createGain()); val(N.gain, -1);
            O = own(ctx.createGain());
            for (k = 0; k < prev.length; k++) { prev[k].connect(D); prev[k].connect(N); }
            D.connect(G); G.connect(D); D.connect(O); N.connect(O);
            prev = [O];
          }
          prev[0].connect(mg, 0, c);
        }
      }
      function setAlgo() {
        clear(); disc(pre);
        if (P.algo === 'freeverb') buildFreeverb(); else buildIR();
      }
      setAlgo();
      p.onParam = function (n, v, o) {
        if (n === 'algo') setAlgo();
        else if (n === 'size') { regen(); for (var i = 0; i < combs.length; i++) auto(ctx, combs[i].g.gain, fbGain(combs[i].len, v), o); }
        else if (n === 'decay' || n === 'seed') regen();
        else if (n === 'hp') { regen(); if (hpF) auto(ctx, hpF.frequency, v, o); }
        else if (n === 'damp') { if (lp) auto(ctx, lp.frequency, v, o); for (var j = 0; j < combs.length; j++) auto(ctx, combs[j].f.frequency, v, o); }
        else if (n === 'predelay') auto(ctx, pre.delayTime, v, o);
        else if (n === 'mix') { auto(ctx, wet.gain, v, o); auto(ctx, dry.gain, 1 - v, o); }
      };
    }
  };

  BUILD.eq3 = {
    spec: { low: { min: -24, max: 24, value: 0, unit: 'dB' }, lowFreq: { min: 30, max: 1000, value: 120, unit: 'Hz' },
            mid: { min: -24, max: 24, value: 0, unit: 'dB' }, midFreq: { min: 100, max: 10000, value: 1000, unit: 'Hz' }, midQ: { min: 0.1, max: 10, value: 1 },
            high: { min: -24, max: 24, value: 0, unit: 'dB' }, highFreq: { min: 1000, max: 16000, value: 6000, unit: 'Hz' } },
    build: function (p) {
      var ctx = p.ctx, P = p.params;
      var lo = p.track(ctx.createBiquadFilter()), mid = p.track(ctx.createBiquadFilter()), hi = p.track(ctx.createBiquadFilter());
      lo.type = 'lowshelf'; val(lo.frequency, P.lowFreq); val(lo.gain, P.low);
      mid.type = 'peaking'; val(mid.frequency, P.midFreq); val(mid.Q, P.midQ); val(mid.gain, P.mid);
      hi.type = 'highshelf'; val(hi.frequency, P.highFreq); val(hi.gain, P.high);
      p.input.connect(lo); lo.connect(mid); mid.connect(hi); hi.connect(p._wet);
      p.onParam = function (n, v, o) {
        var map = { low: lo.gain, lowFreq: lo.frequency, mid: mid.gain, midFreq: mid.frequency, midQ: mid.Q, high: hi.gain, highFreq: hi.frequency };
        if (map[n]) auto(ctx, map[n], v, o);
      };
    }
  };

  // The DynamicsCompressorNode adds its own automatic makeup gain (measured in Chromium by A9, V3 settings:
  // threshold -14, ratio 2.5, knee 8, attack 0.02, release 0.25: +3.68 dB at small signal, +4.18 dB with the 0.5 dB
  // `makeup` below). It cannot be switched off. `autoTrim` is a gain after `makeup` that cancels it. Its value is the
  // negative of the automatic part only (V3 glue: -3.68, leaving the explicit makeup 0.5 dB: net +0.5 dB at small
  // signal), or -4.18 to cancel the whole 4.18 dB including that makeup (unity at small signal). It is valid only for
  // the settings it was measured at.
  // Default 0 dB = unity, so the output is unchanged. A bypassed unit (wet gain 0) adds no level at all.
  BUILD.compressor = {
    spec: { threshold: { min: -60, max: 0, value: -18, unit: 'dB' }, ratio: { min: 1, max: 20, value: 3 }, attack: { min: 0, max: 1, value: 0.01, unit: 's' },
            release: { min: 0.01, max: 1, value: 0.2, unit: 's' }, knee: { min: 0, max: 40, value: 6, unit: 'dB' }, makeup: { min: -12, max: 24, value: 0, unit: 'dB' },
            autoTrim: { min: -12, max: 0, value: 0, unit: 'dB' } },
    build: function (p) {
      var ctx = p.ctx, P = p.params, c = p.track(ctx.createDynamicsCompressor()), mk = p.track(ctx.createGain()), tr = p.track(ctx.createGain());
      val(c.threshold, P.threshold); val(c.ratio, P.ratio); val(c.attack, P.attack); val(c.release, P.release); val(c.knee, P.knee);
      val(mk.gain, K.dbToGain(P.makeup)); val(tr.gain, K.dbToGain(P.autoTrim));
      p.input.connect(c); c.connect(mk); mk.connect(tr); tr.connect(p._wet);
      p.node = c;
      p.onParam = function (n, v, o) {
        if (n === 'makeup') auto(ctx, mk.gain, K.dbToGain(v), o);
        else if (n === 'autoTrim') auto(ctx, tr.gain, K.dbToGain(v), o);
        else if (c[n]) auto(ctx, c[n], v, o);
      };
    }
  };

  // limiter: a compressor (ratio 20, 1 ms attack; it has no true-peak control, so it overshoots on fast transients),
  // then `ceiling` as an output trim (dB, the level stage as before), then a safety clipper.
  // The clipper is off by default (no curve, no oversampling: exact pass-through). With clipOn it hard-clips at `clip` dBFS
  // in two stages: a 4x oversampled shaper, then a sample-rate clamp (oversample none, same curve). The oversampled
  // shaper's output is filtered by the downsampler and can ring a little above the clip level (A9 measured -1.0025 against
  // a clip of 0.9386 at V3 bar 127); the clamp is memoryless, so no sample leaves the clip level. Keep the compressor
  // threshold below clip - ceiling so the clipper rarely acts.
  // Makeup: the compressor's automatic makeup is +0.69 dB at small signal (A9, V3 settings), so an active limiter sits
  // that much above `ceiling`. Compensate with `ceiling` (e.g. -0.69) if the level matters; ceiling is the output trim.
  function clipCurve(level) {
    var n = 4096, out = new Float32Array(n), i, x;
    for (i = 0; i < n; i++) {
      x = i * 2 / (n - 1) - 1;
      out[i] = x > level ? level : (x < -level ? -level : x);
    }
    return out;
  }
  BUILD.limiter = {
    spec: { threshold: { min: -30, max: 0, value: -3, unit: 'dB' }, release: { min: 0.01, max: 1, value: 0.08, unit: 's' }, ceiling: { min: -12, max: 0, value: -0.5, unit: 'dB' },
            clipOn: { value: false }, clip: { min: -12, max: 0, value: -0.5, unit: 'dBFS' } },
    build: function (p) {
      var ctx = p.ctx, P = p.params, c = p.track(ctx.createDynamicsCompressor()), out = p.track(ctx.createGain());
      var sh = p.track(ctx.createWaveShaper()), cl = p.track(ctx.createWaveShaper());   // oversampled clip, then the sample-rate clamp
      val(c.threshold, P.threshold); val(c.ratio, 20); val(c.attack, 0.001); val(c.release, P.release); val(c.knee, 1);
      val(out.gain, K.dbToGain(P.ceiling));
      p.input.connect(c); c.connect(out); out.connect(sh); sh.connect(cl); cl.connect(p._wet);
      p.node = c;
      function setClip() {
        try {
          var cv = P.clipOn ? clipCurve(K.dbToGain(P.clip)) : null;
          sh.curve = cv; sh.oversample = P.clipOn ? '4x' : 'none';
          cl.curve = cv; cl.oversample = 'none';
        } catch (e) {}
      }
      setClip();
      p.onParam = function (n, v, o) {
        if (n === 'threshold') auto(ctx, c.threshold, v, o);
        else if (n === 'release') auto(ctx, c.release, v, o);
        else if (n === 'ceiling') auto(ctx, out.gain, K.dbToGain(v), o);
        else if (n === 'clipOn' || n === 'clip') setClip();
      };
    }
  };

  // sidechain ducker: a gain that dips on trigger(t) (the kick calls it), Web Audio has no key input.
  // curve 'lin' (default): the recovery is a linear ramp to 1. curve 'db': exponentialRampToValueAtTime (linear in dB).
  // Retrigger: the level the envelope has reached at t is read from the breakpoints scheduled so far (pts), the old
  // schedule from t onwards is cancelled (cancelScheduledValues), and the new dip starts with setValueAtTime at that
  // level. The gain therefore ramps from where it is and never steps. Without a retrigger that level is 1, as before.
  BUILD.sidechain = {
    spec: { depth: { min: 0, max: 1, value: 0.6 }, attack: { min: 0.001, max: 0.1, value: 0.004, unit: 's' }, hold: { min: 0, max: 0.5, value: 0.02, unit: 's' },
            release: { min: 0.01, max: 2, value: 0.22, unit: 's' }, curve: { value: 'lin' } },
    build: function (p) {
      var ctx = p.ctx, P = p.params, g = p.track(ctx.createGain()), pts = [];
      p.node = g;
      p.input.connect(g); g.connect(p._wet);
      // gain value at time t from the scheduled breakpoints {t, v, c}; c is how the segment ending at that point is drawn
      function levelAt(t) {
        var a = null, b = null, i, f;
        for (i = 0; i < pts.length; i++) { if (pts[i].t <= t) a = pts[i]; else { b = pts[i]; break; } }
        if (!a) return 1;
        if (!b || b.c === 'set') return a.v;
        f = (t - a.t) / (b.t - a.t);
        if (b.c === 'exp' && a.v > 0 && b.v > 0) return a.v * Math.pow(b.v / a.v, f);
        return a.v + (b.v - a.v) * f;
      }
      p.trigger = function (t) {
        if (P.depth <= 0) return;
        var lo = 1 - P.depth, end = P.attack + P.hold, len = end + P.release;
        var from = levelAt(t), rec = (P.curve === 'db' && lo > 0) ? 'exp' : 'lin';
        cancel(g.gain, t);
        setV(g.gain, from, t);
        lin(g.gain, lo, t + P.attack);
        setV(g.gain, lo, t + end);
        if (rec === 'exp') expo(g.gain, 1, t + len); else lin(g.gain, 1, t + len);
        pts = [{ t: t, v: from, c: 'set' }, { t: t + P.attack, v: lo, c: 'lin' }, { t: t + end, v: lo, c: 'set' }, { t: t + len, v: 1, c: rec }];
      };
      p.onParam = function (n, v) { if (n === 'depth' && v <= 0) { cancel(g.gain, ctx.currentTime); target(g.gain, 1, ctx.currentTime, 0.02); pts = []; } };
    }
  };

  // mid/side width: 0 = mono, 1 = as is, 2 = twice the side signal.
  // monoBelow (Hz): above 0 the side signal is high-passed at that frequency (Butterworth, Q -3 dB), so the low end stays mono.
  // Off (0), the side goes through unchanged: the high-pass path is gated to 0 and the direct path to 1.
  BUILD.widener = {
    spec: { width: { min: 0, max: 3, value: 1 }, monoBelow: { min: 0, max: 500, value: 0, unit: 'Hz' } },
    build: function (p) {
      var ctx = p.ctx, P = p.params;
      var sp = p.track(ctx.createChannelSplitter(2)), mg = p.track(ctx.createChannelMerger(2));
      var lHalf = p.track(ctx.createGain()), rHalf = p.track(ctx.createGain()), lHalf2 = p.track(ctx.createGain()), rNeg = p.track(ctx.createGain());
      var mid = p.track(ctx.createGain()), side = p.track(ctx.createGain()), sW = p.track(ctx.createGain()), sWn = p.track(ctx.createGain());
      var sA = p.track(ctx.createGain()), sB = p.track(ctx.createGain()), hpS = p.track(ctx.createBiquadFilter());
      val(lHalf.gain, 0.5); val(rHalf.gain, 0.5); val(lHalf2.gain, 0.5); val(rNeg.gain, -0.5);
      val(sW.gain, P.width); val(sWn.gain, -P.width);
      hpS.type = 'highpass'; val(hpS.frequency, Math.max(P.monoBelow, 20)); val(hpS.Q, -3);
      val(sA.gain, P.monoBelow > 0 ? 0 : 1); val(sB.gain, P.monoBelow > 0 ? 1 : 0);
      p.input.connect(sp);
      sp.connect(lHalf, 0); sp.connect(rHalf, 1); lHalf.connect(mid); rHalf.connect(mid);
      sp.connect(lHalf2, 0); sp.connect(rNeg, 1); lHalf2.connect(side); rNeg.connect(side);
      side.connect(sA); side.connect(hpS); hpS.connect(sB);
      sA.connect(sW); sA.connect(sWn); sB.connect(sW); sB.connect(sWn);
      sW.connect(mg, 0, 0); sWn.connect(mg, 0, 1);
      mid.connect(mg, 0, 0); mid.connect(mg, 0, 1);
      mg.connect(p._wet);
      p.onParam = function (n, v, o) {
        if (n === 'width') { auto(ctx, sW.gain, v, o); auto(ctx, sWn.gain, -v, o); }
        else if (n === 'monoBelow') { auto(ctx, hpS.frequency, Math.max(v, 20), o); auto(ctx, sA.gain, v > 20.5 ? 0 : 1, o); auto(ctx, sB.gain, v > 20.5 ? 1 : 0, o); }
      };
    }
  };

  // Juno-style stereo chorus. The left line sits at `base` ms and the right at 1.5 x base (14 and 21 ms at the default,
  // as before), both swept by one LFO in opposite senses (depth in s). invert flips the right channel's wet signal.
  // Juno-60 analysis figures (base 3.5 ms, depth 1.85 ms) can be dialled in, but the right line is 1.5 x base, not equal to it.
  var CHORUS_SECOND_LINE = 1.5;
  BUILD.chorus = {
    spec: { rate: { min: 0.05, max: 10, value: 0.8, unit: 'Hz' }, depth: { min: 0, max: 0.01, value: 0.003, unit: 's' }, mix: { min: 0, max: 1, value: 0.4 },
            base: { min: 2, max: 30, value: 14, unit: 'ms' }, invert: { value: false } },
    build: function (p) {
      var ctx = p.ctx, P = p.params;
      var d1 = p.track(ctx.createDelay(0.1)), d2 = p.track(ctx.createDelay(0.1)), lfo = p.track(ctx.createOscillator());
      var g1 = p.track(ctx.createGain()), g2 = p.track(ctx.createGain()), wet = p.track(ctx.createGain()), dry = p.track(ctx.createGain());
      var invR = p.track(ctx.createGain()), mg = p.track(ctx.createChannelMerger(2));
      val(d1.delayTime, P.base / 1000); val(d2.delayTime, P.base * CHORUS_SECOND_LINE / 1000);
      val(g1.gain, P.depth); val(g2.gain, -P.depth);
      val(invR.gain, P.invert ? -1 : 1);
      lfo.type = 'sine'; val(lfo.frequency, P.rate);
      lfo.connect(g1); lfo.connect(g2); try { g1.connect(d1.delayTime); g2.connect(d2.delayTime); } catch (e) {}
      try { lfo.start(); } catch (e) {}
      val(wet.gain, P.mix); val(dry.gain, 1 - P.mix);
      p.input.connect(d1); p.input.connect(d2); d1.connect(mg, 0, 0); d2.connect(invR); invR.connect(mg, 0, 1); mg.connect(wet); wet.connect(p._wet);
      p.input.connect(dry); dry.connect(p._wet);
      p.onParam = function (n, v, o) {
        if (n === 'rate') auto(ctx, lfo.frequency, v, o);
        else if (n === 'depth') { auto(ctx, g1.gain, v, o); auto(ctx, g2.gain, -v, o); }
        else if (n === 'mix') { auto(ctx, wet.gain, v, o); auto(ctx, dry.gain, 1 - v, o); }
        else if (n === 'base') { auto(ctx, d1.delayTime, v / 1000, o); auto(ctx, d2.delayTime, v * CHORUS_SECOND_LINE / 1000, o); }
        else if (n === 'invert') auto(ctx, invR.gain, v ? -1 : 1, o);
      };
      var d0 = p.dispose; p.dispose = function () { try { lfo.stop(); } catch (e) {} d0(); };
    }
  };

  // decorrelate: a mono source in, stereo out: left = the input, right = the input delayed by `time` s.
  // A mid/side widener cannot widen a mono source (side = (L-R)/2 is 0 when L = R, so width does nothing), and
  // a pan cannot separate one. For a noise voice, a delay of about 11 ms gives L/R correlation near 0, because
  // the noise's correlation time is far shorter. Not suitable for tonal input (the delayed copy comb-filters).
  BUILD.decorrelate = {
    spec: { time: { min: 0.001, max: 0.05, value: 0.011, unit: 's' } },
    build: function (p) {
      var ctx = p.ctx, P = p.params, dR = p.track(ctx.createDelay(0.06)), mg = p.track(ctx.createChannelMerger(2));
      val(dR.delayTime, P.time);
      p.input.connect(mg, 0, 0); p.input.connect(dR); dR.connect(mg, 0, 1);
      mg.connect(p._wet);
      p.onParam = function (n, v, o) { if (n === 'time') auto(ctx, dR.delayTime, v, o); };
    }
  };

  // ------------------------------------------------------------ effect units on AudioWorklet (Effects team, E1)
  // comp, truepeak, plate, room, bandwidth: the DSP is app/engine/worklets/fx-processor.js (processors rc-fx-*), which the context must have
  // loaded (Worklets.load, once the module is in its list). Every control is a k-rate AudioParam of the same name, so set() with
  // {at, ramp} automates it like the native units. Choices and switches are 0/1 on the node (detector 'peak' 0, 'rms' 1).
  // When the node cannot be built (no AudioWorklet, module not loaded, the Node checks' fake context) the unit wraps the nearest
  // existing processor instead and says so: proc.engine is 'worklet', 'fallback' or 'none' (no context), as the classic synths do.
  //   comp      -> compressor (DynamicsCompressorNode: no lookahead, mix, detector choice, detector high-pass or external key)
  //   truepeak  -> a gain (drive) then limiter (threshold ceiling - 1, clipOn at the ceiling: a sample-peak clip, not true peak)
  //   plate     -> reverb algo 'freeverb' (size = decay time, damp = damping, hp = low cut; no high cut, size, diffusion, mod)
  //   room      -> the same
  //   bandwidth -> the same design in plain nodes (bandFallback; no rho meters)
  // proc.key (comp only): a GainNode wired to the node's second input, the external key; Processors.connectKey(proc, node) or a
  // chain spec's `key: '<track>'` with Processors.wireKeys(chain, resolve) feeds it, and turns extKey on.
  // proc.node: {reduction: dB} on the worklet path (updated about every 1024 frames from the processor), the native compressor
  // node on the fallback path, so a meter reading node.reduction works on both. proc.latency: samples of delay the unit adds.
  var FX_SPECS = {
    comp: { threshold: { min: -60, max: 0, value: -18, unit: 'dB' }, ratio: { min: 1, max: 20, value: 3 }, knee: { min: 0, max: 24, value: 6, unit: 'dB' },
            attack: { min: 0, max: 0.25, value: 0.01, unit: 's' }, release: { min: 0.005, max: 2, value: 0.15, unit: 's' }, autoRelease: { value: false },
            detector: { value: 'peak' }, lookahead: { min: 0, max: 0.01, value: 0, unit: 's' }, makeup: { min: -12, max: 24, value: 0, unit: 'dB' },
            autoMakeup: { value: false }, mix: { min: 0, max: 1, value: 1 }, scHp: { min: 20, max: 500, value: 20, unit: 'Hz' }, extKey: { value: false } },
    truepeak: { ceiling: { min: -12, max: 0, value: -1, unit: 'dBTP' }, release: { min: 0.001, max: 1, value: 0.1, unit: 's' },
                lookahead: { min: 0.0005, max: 0.005, value: 0.0015, unit: 's' }, gain: { min: 0, max: 24, value: 0, unit: 'dB' } },
    plate: { predelay: { min: 0, max: 0.25, value: 0.01, unit: 's' }, size: { min: 0.3, max: 2, value: 1 }, decay: { min: 0.2, max: 20, value: 2.5, unit: 's' },
             damping: { min: 500, max: 20000, value: 8000, unit: 'Hz' }, diffusion: { min: 0, max: 1, value: 1 }, mod: { min: 0, max: 2, value: 1 },
             lowCut: { min: 20, max: 1000, value: 80, unit: 'Hz' }, highCut: { min: 1000, max: 20000, value: 12000, unit: 'Hz' }, mix: { min: 0, max: 1, value: 0.25 } },
    room: { predelay: { min: 0, max: 0.25, value: 0.005, unit: 's' }, size: { min: 0.3, max: 2, value: 1 }, decay: { min: 0.1, max: 20, value: 1.2, unit: 's' },
            damping: { min: 500, max: 20000, value: 6000, unit: 'Hz' }, diffusion: { min: 0, max: 1, value: 1 }, mod: { min: 0, max: 2, value: 1 },
            lowCut: { min: 20, max: 1000, value: 80, unit: 'Hz' }, highCut: { min: 1000, max: 20000, value: 14000, unit: 'Hz' }, mix: { min: 0, max: 1, value: 0.25 } },
    bandwidth: { xLow: { min: 80, max: 1000, value: 300, unit: 'Hz' }, xHigh: { min: 1000, max: 10000, value: 3000, unit: 'Hz' },
                 lowWidth: { min: 0, max: 3, value: 1 }, midWidth: { min: 0, max: 3, value: 1 }, highWidth: { min: 0, max: 3, value: 1 },
                 lowDecor: { min: 0, max: 1, value: 0 }, midDecor: { min: 0, max: 1, value: 0 }, highDecor: { min: 0, max: 1, value: 0 },
                 monoBelow: { min: 0, max: 500, value: 0, unit: 'Hz' } }
  };
  var FX_NODE = { comp: 'rc-fx-comp', truepeak: 'rc-fx-truepeak', plate: 'rc-fx-plate', room: 'rc-fx-room', bandwidth: 'rc-fx-bandwidth' };
  var fxWarned = false;
  function fxNum(name, v) { return name === 'detector' ? (v === 'rms' ? 1 : 0) : (typeof v === 'boolean' ? (v ? 1 : 0) : v); }
  function fxNode(ctx, type, P) {
    var AWN = root.AudioWorkletNode;
    if (typeof AWN !== 'function' || !ctx || !ctx.audioWorklet) return null;
    try {
      var pd = {};
      for (var k in P) if (P.hasOwnProperty(k)) pd[k] = fxNum(k, P[k]);
      return new AWN(ctx, FX_NODE[type], { numberOfInputs: type === 'comp' ? 2 : 1, numberOfOutputs: 1, outputChannelCount: [2],
        channelCount: 2, channelCountMode: 'clamped-max', channelInterpretation: 'speakers', parameterData: pd });
    } catch (e) { return null; }
  }
  function fxLatency(type, P, sr) {
    if (type === 'comp') return Math.round(P.lookahead * sr);
    if (type === 'truepeak') return 16 + Math.max(1, Math.round(P.lookahead * sr)) - 1 + 8;   // TP_M, TP_K in fx-processor.js
    return 0;
  }
  // the fallback: parameters of the wrapped native unit from this unit's
  function fxInnerParams(type, P) {
    if (type === 'comp') return { threshold: P.threshold, ratio: P.ratio, knee: P.knee, attack: clamp(P.attack, 0, 1), release: clamp(P.release, 0.01, 1), makeup: P.makeup };
    if (type === 'truepeak') return { threshold: clamp(P.ceiling - 1, -30, 0), release: clamp(P.release, 0.01, 1), ceiling: 0, clipOn: true, clip: P.ceiling };
    return { algo: 'freeverb', size: clamp(P.decay, 0.2, 8), damp: P.damping, predelay: clamp(P.predelay, 0, 0.2), hp: clamp(P.lowCut, 20, 2000), mix: P.mix };
  }
  // bandwidth without the worklet: the worklet's design in plain nodes. The side is split into Linkwitz-Riley 4th-order bands
  // (low = low-pass at xLow then the all-pass of xHigh; mid = high-pass at xLow then low-pass at xHigh; high = the same
  // high-pass then high-pass at xHigh), each times its width; the mid passes the two crossovers' all-pass (second order, Q
  // 1/sqrt 2, at xLow and at xHigh), which is what the three side bands sum to; LR8 bands of that mid, times sqrt(amount),
  // through 24 all-pass biquads into the side; a high-pass on the side for monoBelow. Differences from the worklet: no rho
  // meters (node.rho stays null); the input is up-mixed to two channels first, so a mono source comes out at the level of
  // a stereo one (the 3 dB step of ruling 13 is not corrected here: plain nodes cannot tell a mono input from a stereo one);
  // a control's change glides (15 ms) where the worklet ramps over one block, and a crossover glides where the worklet
  // steps; monoBelow under 20.5 Hz is off in both, here by a cross-fade of two paths.
  var BW_DB = 20 * Math.log(Math.SQRT1_2) / Math.LN10, BW4_Q = [0.5411961001461969, 1.3065629648763766], BW_AP = { n: 24, f0: 40, f1: 16000, q: 0.6 };
  function bandFallback(p) {
    var ctx = p.ctx, P = p.params, i;
    function g(v) { var n = p.track(ctx.createGain()); val(n.gain, v); return n; }
    function bq(type, f, q) { var n = p.track(ctx.createBiquadFilter()); n.type = type; val(n.frequency, f); val(n.Q, q); return n; }
    function series(list) { for (var k = 1; k < list.length; k++) list[k - 1].connect(list[k]); return { first: list[0], last: list[list.length - 1], list: list }; }
    function lr4(type, f) { return series([bq(type, f, BW_DB), bq(type, f, BW_DB)]); }
    // Web Audio's low-pass and high-pass Q is in dB
    function lr8(type, f) { var l = []; for (var k = 0; k < 4; k++) l.push(bq(type, f, 20 * Math.log(BW4_Q[k & 1]) / Math.LN10)); return series(l); }
    var up = p.track(ctx.createGain());
    try { up.channelCount = 2; up.channelCountMode = 'explicit'; up.channelInterpretation = 'speakers'; } catch (e) {}
    var sp = p.track(ctx.createChannelSplitter(2)), mg = p.track(ctx.createChannelMerger(2));
    var M = g(1), S = g(1), lh = g(0.5), rh = g(0.5), lh2 = g(0.5), rn = g(-0.5);
    p.input.connect(up); up.connect(sp);
    sp.connect(lh, 0); sp.connect(rh, 1); lh.connect(M); rh.connect(M);
    sp.connect(lh2, 0); sp.connect(rn, 1); lh2.connect(S); rn.connect(S);
    var xh = Math.max(P.xHigh, P.xLow * 1.25);
    // the mid through the crossovers' all-pass
    var apLm = bq('allpass', P.xLow, Math.SQRT1_2), apHm = bq('allpass', xh, Math.SQRT1_2), Mo = g(1);
    M.connect(apLm); apLm.connect(apHm); apHm.connect(Mo);
    // the side in LR4 bands: low (then the all-pass of xHigh), and the rest above xLow split at xHigh
    var sl = lr4('lowpass', P.xLow), apHs = bq('allpass', xh, Math.SQRT1_2), rest = lr4('highpass', P.xLow), sm = lr4('lowpass', xh), sh = lr4('highpass', xh);
    S.connect(sl.first); sl.last.connect(apHs); S.connect(rest.first); rest.last.connect(sm.first); rest.last.connect(sh.first);
    var wl = g(P.lowWidth), wm = g(P.midWidth), wh = g(P.highWidth), so = g(1);
    apHs.connect(wl); sm.last.connect(wm); sh.last.connect(wh); wl.connect(so); wm.connect(so); wh.connect(so);
    // decorrelation from LR8 bands of the mid
    var bl = lr8('lowpass', P.xLow), bmh = lr8('highpass', P.xLow), bml = lr8('lowpass', xh), bh = lr8('highpass', xh);
    bmh.last.connect(bml.first);
    var gl = g(Math.sqrt(P.lowDecor)), gm = g(Math.sqrt(P.midDecor)), gh = g(Math.sqrt(P.highDecor)), dsum = g(1);
    Mo.connect(bl.first); Mo.connect(bmh.first); Mo.connect(bh.first);
    bl.last.connect(gl); bml.last.connect(gm); bh.last.connect(gh); gl.connect(dsum); gm.connect(dsum); gh.connect(dsum);
    var aps = [];
    for (i = 0; i < BW_AP.n; i++) aps.push(bq('allpass', BW_AP.f0 * Math.pow(BW_AP.f1 / BW_AP.f0, (i + 0.5) / BW_AP.n), BW_AP.q));
    var ap = series(aps);
    dsum.connect(ap.first); ap.last.connect(so);
    // monoBelow, as the widener: the high-pass path gated in above 20.5 Hz (where the worklet's high-pass turns on)
    var sA = g(P.monoBelow > 20.5 ? 0 : 1), sB = g(P.monoBelow > 20.5 ? 1 : 0), hpS = bq('highpass', Math.max(P.monoBelow, 20), BW_DB);
    so.connect(sA); so.connect(hpS); hpS.connect(sB);
    var sP = g(1), sN = g(-1);
    sA.connect(sP); sA.connect(sN); sB.connect(sP); sB.connect(sN);
    Mo.connect(mg, 0, 0); Mo.connect(mg, 0, 1); sP.connect(mg, 0, 0); sN.connect(mg, 0, 1);
    mg.connect(p._wet);
    p.engine = 'fallback'; p.latency = 0; p.node = { reduction: 0, rho: null };
    var W = { lowWidth: wl, midWidth: wm, highWidth: wh }, D = { lowDecor: gl, midDecor: gm, highDecor: gh };
    // the options given to create() are set exactly from the first sample (no glide), as on the worklet path
    p._fxInit = true;
    function A(prm, v, o) { if (p._fxInit) val(prm, v); else auto(ctx, prm, v, o); }
    p.onParam = function (n, v, o) {
      if (W[n]) A(W[n].gain, v, o);
      else if (D[n]) A(D[n].gain, Math.sqrt(Math.max(0, v)), o);
      else if (n === 'xLow' || n === 'xHigh') {
        var a = P.xLow, b = Math.max(P.xHigh, P.xLow * 1.25), k;
        A(apLm.frequency, a, o); A(apHm.frequency, b, o); A(apHs.frequency, b, o);
        for (k = 0; k < 2; k++) { A(sl.list[k].frequency, a, o); A(rest.list[k].frequency, a, o); A(sm.list[k].frequency, b, o); A(sh.list[k].frequency, b, o); }
        for (k = 0; k < 4; k++) { A(bl.list[k].frequency, a, o); A(bmh.list[k].frequency, a, o); A(bml.list[k].frequency, b, o); A(bh.list[k].frequency, b, o); }
      } else if (n === 'monoBelow') { A(hpS.frequency, Math.max(v, 20), o); A(sA.gain, v > 20.5 ? 0 : 1, o); A(sB.gain, v > 20.5 ? 1 : 0, o); }
    };
  }
  function fxBuild(type) {
    return function (p) {
      var ctx = p.ctx, P = p.params, node = fxNode(ctx, type, P);
      p.latency = fxLatency(type, P, ctx.sampleRate || 48000);
      if (type === 'comp') p.key = p.track(ctx.createGain());
      if (node) {
        p.engine = 'worklet';
        p._fxInit = true;
        p.track(node);
        var meter = { reduction: 0 };
        if (type === 'bandwidth') meter.rho = [null, null, null];
        p.node = meter;
        try { node.port.onmessage = function (e) { var d = e && e.data; if (d && d.type === 'meter') { meter.reduction = d.gr; p.latency = d.latency; if (d.rho) meter.rho = d.rho; } }; } catch (e) {}
        p.input.connect(node, 0, 0);
        if (p.key) p.key.connect(node, 0, 1);
        node.connect(p._wet);
        p.onParam = function (n, v, o) {
          var prm = node.parameters && node.parameters.get(n);
          if (!prm) return;
          var x = fxNum(n, v);
          if (p._fxInit) val(prm, x);                       // the options given to create(): exact from the first sample, no glide
          else if (typeof p.spec[n].value === 'number') auto(ctx, prm, x, o); else setV(prm, x, (o && typeof o.at === 'number') ? o.at : ctx.currentTime);
          if (n === 'lookahead') p.latency = fxLatency(type, P, ctx.sampleRate || 48000);
        };
        var d0 = p.dispose; p.dispose = function () { try { node.port.postMessage('stop'); } catch (e) {} d0(); };
        return;
      }
      p.engine = 'fallback';
      p.latency = 0;
      if (type === 'bandwidth') { bandFallback(p); return; }
      if (!fxWarned) { fxWarned = true; try { if (typeof console !== 'undefined' && console.warn) console.warn('[Processors] effect worklet not available on this context: ' + type + ' (and later units) use the nearest native processor'); } catch (e) {} }
      var innerType = type === 'comp' ? 'compressor' : (type === 'truepeak' ? 'limiter' : 'reverb');
      var inner = create(ctx, innerType, fxInnerParams(type, P)), drive = null;
      p.inner = inner;
      p.node = inner.node || null;
      if (type === 'truepeak') { drive = p.track(ctx.createGain()); val(drive.gain, K.dbToGain(P.gain)); p.input.connect(drive); drive.connect(inner.input); }
      else p.input.connect(inner.input);
      inner.output.connect(p._wet);
      p.onParam = function (n, v, o) {
        if (n === 'gain' && drive) { auto(ctx, drive.gain, K.dbToGain(v), o); return; }
        var ip = fxInnerParams(type, P);
        for (var k in ip) if (ip.hasOwnProperty(k) && inner.params[k] !== ip[k]) inner.set(k, ip[k], o);
      };
      var d1 = p.dispose; p.dispose = function () { inner.dispose(); d1(); };
    };
  }
  for (var fxt in FX_SPECS) if (FX_SPECS.hasOwnProperty(fxt)) BUILD[fxt] = { spec: FX_SPECS[fxt], build: fxBuild(fxt) };

  // Factory presets for the effect units (original settings written for Recut). `key` names the track a chain spec would key
  // the unit from; it is not a parameter.
  var FX_PRESETS = {
    comp: [
      { name: 'Kick ducks bass', key: 'kick', params: { threshold: -30, ratio: 8, knee: 6, attack: 0.002, release: 0.12, detector: 'peak', lookahead: 0.002, mix: 1, extKey: true } },
      { name: 'Glue 2:1', params: { threshold: -16, ratio: 2, knee: 10, attack: 0.03, release: 0.3, autoRelease: true, detector: 'rms', makeup: 1 } },
      { name: 'Drum bus punch', params: { threshold: -20, ratio: 4, knee: 4, attack: 0.015, release: 0.08, makeup: 3, mix: 0.6 } },
      { name: 'Vocal level', params: { threshold: -24, ratio: 3, knee: 8, attack: 0.005, release: 0.15, autoRelease: true, detector: 'rms', scHp: 100, makeup: 4 } },
      { name: 'Parallel crush', params: { threshold: -40, ratio: 20, knee: 0, attack: 0.001, release: 0.05, makeup: 12, mix: 0.3 } }
    ],
    truepeak: [
      { name: 'Master -1 dBTP', params: { ceiling: -1, release: 0.1, lookahead: 0.0015, gain: 0 } },
      { name: 'Loud master +3 dB', params: { ceiling: -1, release: 0.15, lookahead: 0.002, gain: 3 } },
      { name: 'Ceiling -0.55', params: { ceiling: -0.55, release: 0.08, lookahead: 0.0015, gain: 0 } }
    ],
    plate: [
      { name: 'Vocal plate', params: { predelay: 0.03, size: 1, decay: 1.8, damping: 7000, diffusion: 0.85, mod: 1, lowCut: 150, highCut: 10000, mix: 0.2 } },
      { name: 'Bright plate', params: { predelay: 0.01, size: 1.2, decay: 2.8, damping: 14000, diffusion: 1, mod: 0.7, lowCut: 200, highCut: 16000, mix: 0.25 } },
      { name: 'Clap plate', params: { predelay: 0.005, size: 0.8, decay: 1.2, damping: 6000, diffusion: 1, mod: 0.5, lowCut: 300, highCut: 9000, mix: 0.25 } }
    ],
    room: [
      { name: 'Short room', params: { predelay: 0.004, size: 0.6, decay: 0.5, damping: 5000, diffusion: 0.9, mod: 0.5, lowCut: 100, highCut: 12000, mix: 0.2 } },
      { name: 'Hall', params: { predelay: 0.025, size: 1.6, decay: 3.5, damping: 5000, diffusion: 1, mod: 1, lowCut: 60, highCut: 12000, mix: 0.25 } },
      { name: 'Long tail 6 s', params: { predelay: 0.02, size: 2, decay: 6, damping: 4000, diffusion: 1, mod: 1, lowCut: 80, highCut: 12000, mix: 0.3 } }
    ],
    bandwidth: [
      { name: 'Spread the mids', params: { xLow: 300, xHigh: 1000, lowWidth: 1, midWidth: 1, highWidth: 1, lowDecor: 0, midDecor: 0.5, highDecor: 0, monoBelow: 0 } },
      { name: 'Mono lows', params: { xLow: 150, xHigh: 3000, lowWidth: 0, midWidth: 1, highWidth: 1, lowDecor: 0, midDecor: 0, highDecor: 0, monoBelow: 120 } },
      { name: 'Narrow highs', params: { xLow: 300, xHigh: 3000, lowWidth: 1, midWidth: 1, highWidth: 0.6, lowDecor: 0, midDecor: 0, highDecor: 0, monoBelow: 0 } },
      { name: 'Wide pad', params: { xLow: 250, xHigh: 4000, lowWidth: 0.8, midWidth: 1.2, highWidth: 1.2, lowDecor: 0, midDecor: 0.4, highDecor: 0.25, monoBelow: 150 } }
    ]
  };
  function presets(type) {
    return (FX_PRESETS[type] || []).map(function (e) {
      var o = { name: e.name, type: type, params: {} };
      for (var k in e.params) if (e.params.hasOwnProperty(k)) o.params[k] = e.params[k];
      if (e.key) o.key = e.key;
      return o;
    });
  }

  // external key: feed `node` to a unit's key input (comp), and switch extKey on
  function connectKey(proc, node) {
    if (!proc || !proc.key || !node) return false;
    if (proc._keyFrom === node) return true;
    try { if (proc._keyFrom) proc._keyFrom.disconnect(proc.key); } catch (e) {}
    try { node.connect(proc.key); } catch (e) { return false; }
    proc._keyFrom = node;
    if (proc.spec && proc.spec.extKey && !proc.params.extKey) proc.set('extKey', true);
    return true;
  }
  // back to Self: unplug the external key and switch extKey off, so the unit detects its own input
  function clearKey(proc) {
    if (!proc) return;
    try { if (proc._keyFrom && proc.key) proc._keyFrom.disconnect(proc.key); } catch (e) {}
    proc._keyFrom = null;
    if (proc.spec && proc.spec.extKey && proc.params && proc.params.extKey) proc.set('extKey', false);
  }
  // every unit of a chain whose spec named a key source: resolve(sourceName, tap, proc) -> AudioNode or null. A null
  // (a missing track, its own track, a loop) falls back to Self. Idempotent; returns the number of keys wired.
  function wireKeys(ch, resolve) {
    var n = 0;
    if (!ch || !ch.procs || typeof resolve !== 'function') return 0;
    for (var i = 0; i < ch.procs.length; i++) {
      var p = ch.procs[i];
      if (!p.keySource || !p.key) continue;
      var src = null;
      try { src = resolve(p.keySource, p.keyTap || 'post', p); } catch (e) { src = null; }
      if (src && connectKey(p, src)) n++;
      else clearKey(p);
    }
    return n;
  }

  // ------------------------------------------------------------ API
  var TYPES = [];
  for (var k in BUILD) if (BUILD.hasOwnProperty(k)) TYPES.push(k);

  function copySpec(spec) {
    var out = {};
    for (var p in spec) if (spec.hasOwnProperty(p)) { out[p] = {}; for (var q in spec[p]) if (spec[p].hasOwnProperty(q)) out[p][q] = spec[p][q]; }
    return out;
  }

  function create(ctx, type, opts) {
    var def = BUILD[type];
    if (!def) {
      try { if (typeof console !== 'undefined' && console.warn) console.warn('[Processors] unknown processor "' + type + '"'); } catch (e) {}
      def = { spec: {}, build: function (p) { p.input.connect(p._wet); } };
      type = 'unknown';
    }
    var proc = makeProc(ctx || null, type, copySpec(def.spec), opts, def.build);
    if (FX_SPECS.hasOwnProperty(type)) {
      proc._fxInit = false;
      if (!proc.engine) { proc.engine = 'none'; proc.latency = 0; proc.key = proc.key || null; }
    }
    return proc;
  }

  // specs: [procObject | 'type' | {type, name, ...params} | ['type', {params}]] -> chain in series
  function chain(ctx, specs) {
    var ch = { ctx: ctx, procs: [], byName: {}, input: null, output: null };
    var i, s, p, name;
    for (i = 0; i < (specs || []).length; i++) {
      s = specs[i];
      if (s && s.input !== undefined && s.set) { p = s; name = s.name || s.type; }
      else if (typeof s === 'string') { p = create(ctx, s); name = s; }
      else if (Object.prototype.toString.call(s) === '[object Array]') { p = create(ctx, s[0], s[1]); name = (s[1] && s[1].name) || s[0]; }
      else if (s && s.type) {
        var o = {}; for (var q in s) if (s.hasOwnProperty(q) && q !== 'type' && q !== 'name') o[q] = s[q];
        p = create(ctx, s.type, o); name = s.name || s.type;
      } else continue;
      p.name = name;
      // a key source named in the spec (effect units with a key input): {type: 'comp', key: 'kick', keyTap: 'pre' | 'post'}
      var ks = (s && s.type && !s.set) ? s : (Object.prototype.toString.call(s) === '[object Array]' ? s[1] : null);
      if (ks && typeof ks.key === 'string' && ks.key) { p.keySource = ks.key; p.keyTap = ks.keyTap === 'pre' ? 'pre' : 'post'; }
      ch.procs.push(p);
      if (!ch.byName[name]) ch.byName[name] = p;
    }
    if (ctx) {
      try {
        ch.input = ctx.createGain(); ch.output = ctx.createGain();
        var last = ch.input;
        for (i = 0; i < ch.procs.length; i++) { if (!ch.procs[i].input) continue; last.connect(ch.procs[i].input); last = ch.procs[i].output; }
        last.connect(ch.output);
      } catch (e) {}
    }
    ch.get = function (name) { return ch.byName[name] || null; };
    // set('reverb.mix', 0.3, opts) or set('mix', v) on the first proc that has it
    ch.set = function (path, v, o) {
      var parts = String(path).split('.'), ok = false;
      if (parts.length >= 2) { var pr = ch.byName[parts[0]]; return pr ? pr.set(parts[1], v, o) : false; }
      for (i = 0; i < ch.procs.length; i++) if (ch.procs[i].spec && ch.procs[i].spec.hasOwnProperty(path)) { ok = ch.procs[i].set(path, v, o) || ok; }
      return ok;
    };
    ch.dispose = function () { for (i = 0; i < ch.procs.length; i++) ch.procs[i].dispose(); disc(ch.input); disc(ch.output); };
    return ch;
  }

  // channel strip: gain + pan + mute
  function channel(ctx, opts) {
    var c = { ctx: ctx, input: null, output: null, type: 'channel' };
    var g = null, pn = null, mute = null;
    K.defineParams(c, { gain: { min: 0, max: 2, value: 1 }, pan: { min: -1, max: 1, value: 0 }, mute: { value: false } }, function (n, v, o) {
      if (!ctx) return;
      if (n === 'gain' && g) auto(ctx, g.gain, v, o);
      else if (n === 'pan' && pn) auto(ctx, pn.pan, v, o);
      else if (n === 'mute' && mute) target(mute.gain, v ? 0 : 1, ctx.currentTime, 0.01);
    });
    if (ctx) {
      try {
        c.input = ctx.createGain(); g = ctx.createGain(); mute = ctx.createGain(); c.output = ctx.createGain();
        c.input.connect(g); g.connect(mute);
        if (typeof ctx.createStereoPanner === 'function') { try { pn = ctx.createStereoPanner(); } catch (e) { pn = null; } }
        if (pn) { mute.connect(pn); pn.connect(c.output); } else mute.connect(c.output);
      } catch (e) {}
    }
    if (opts) for (var k in opts) if (opts.hasOwnProperty(k)) c.set(k, opts[k]);
    c.dispose = function () { disc(c.input); disc(g); disc(mute); disc(pn); disc(c.output); };
    return c;
  }

  // master chain: eq -> hp -> lp -> glue compressor -> saturator -> limiter
  // the master's optional true-peak stage (ruling 15): a truepeak unit named 'tp' after the limiter, with one more
  // parameter, on (default false). Off, its input reaches its output through one gain at 1 (sample for sample: the
  // renders of every document that does not turn it on are unchanged) and no worklet is built; on, a truepeak unit is
  // built inside it (worklet, or the limiter fallback) and takes the signal. A document turns it on with
  // master: {tp: {on: true, ceiling: -0.3}}; Song.build and the Host apply doc.master entries as master.tp.<param>.
  function masterTruePeak(ctx) {
    var spec = copySpec(FX_SPECS.truepeak);
    spec.on = { value: false };
    var p = makeProc(ctx || null, 'truepeak', spec, null, function (q) {
      var thru = q.track(q.ctx.createGain()), gate = q.track(q.ctx.createGain()), inner = null;
      val(gate.gain, 0);
      q.input.connect(thru); thru.connect(q._wet); gate.connect(q._wet);
      q.engine = 'off'; q.node = null;
      // latency in samples: the inner unit's (it updates from the worklet's messages) while on, 0 while off
      try { Object.defineProperty(q, 'latency', { configurable: true, enumerable: true, get: function () { return q.params.on && inner ? (inner.latency || 0) : 0; }, set: function () {} }); } catch (e) { q.latency = 0; }
      function setG(g, v) { if (!q.ctx.currentTime) val(g.gain, v); else target(g.gain, v, q.ctx.currentTime, 0.005); }
      q.onParam = function (n, v, o) {
        if (n === 'on') {
          if (v && !inner) {
            var P0 = {};
            for (var k in q.params) if (q.params.hasOwnProperty(k) && k !== 'on') P0[k] = q.params[k];
            inner = create(q.ctx, 'truepeak', P0);
            q.input.connect(inner.input); inner.output.connect(gate);
          }
          setG(thru, v ? 0 : 1); setG(gate, v ? 1 : 0);
          q.engine = v ? (inner ? inner.engine : 'none') : 'off';
          q.node = v && inner ? inner.node : null;
          return;
        }
        if (inner) inner.set(n, v, o);
      };
      var d0 = q.dispose; q.dispose = function () { if (inner) inner.dispose(); d0(); };
    });
    if (!ctx) { p.engine = 'none'; p.latency = 0; }
    p._fxInit = false;
    p.name = 'tp';
    return p;
  }

  function master(ctx, opts) {
    var ch = chain(ctx, [
      { type: 'eq3', name: 'eq', low: 1.5, lowFreq: 90, mid: -1, midFreq: 400, midQ: 0.8, high: 1, highFreq: 8000 },
      { type: 'filter', name: 'hp', mode: 'highpass', cutoff: 24, q: 0.7 },
      { type: 'filter', name: 'lp', cutoff: 20000, q: 0.7 },
      { type: 'compressor', name: 'glue', threshold: -14, ratio: 2.5, attack: 0.02, release: 0.25, knee: 8, makeup: 0.5 },
      { type: 'saturator', name: 'sat', drive: 0.12, mix: 0.5, tone: 16000 },
      { type: 'limiter', name: 'limiter', threshold: -6, release: 0.08, ceiling: -4.2, clipOn: true, clip: -0.5 },
      masterTruePeak(ctx)
    ]);
    if (opts) for (var k in opts) if (opts.hasOwnProperty(k)) ch.set(k, opts[k]);
    return ch;
  }

  root.Processors = { create: create, chain: chain, channel: channel, master: master, divSeconds: divSeconds,
    connectKey: connectKey, clearKey: clearKey, wireKeys: wireKeys, presets: presets,
    types: function () { return TYPES.slice(); }, spec: function (t) { return BUILD[t] ? BUILD[t].spec : null; } };
})();
