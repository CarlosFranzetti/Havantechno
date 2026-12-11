/* ReCut studio - sequencer.js
 * Global `Sequencer`: a 16-step pattern sequencer with an arrangement, a mixer and offline rendering.
 *
 *   var seq = Sequencer.create(ctx, {bpm: 126, swing: 0.08});
 *   seq.addSend('delay', {type: 'delay', division: '3/16', mix: 1});
 *   seq.addTrack('kick', {inst: 'kick', patterns: {A: 'x...x...x...x...'}, duck: ['sub', 'bass']});
 *   seq.addTrack('stab', {inst: 'stab', chords: true, octave: 4, patterns: {A: '..x...xx..x...xx'}, sends: {delay: 0.2}});
 *   seq.progression = ['Bmaj9', 'Bmaj9', 'G#m7', 'Emaj7'];
 *   seq.setArrangement([{name: 'intro', bars: 16, play: {kick: 'A'}}, {name: 'main', bars: 32, play: {kick: 'A', stab: 'A'}}]);
 *   seq.play(); seq.jump('main'); seq.loop('main'); seq.stop();
 *   seq.on('step', function (e) { e.step, e.bar, e.section, e.time });
 *   Sequencer.render(buildFn, {sampleRate: 44100}).then(function (audioBuffer) { ... });
 *
 * Pattern strings: 16 chars per bar, 'x' hit, 'X' accent, 'o' soft, '.' rest (arrays = several bars).
 * Melodies: 8 or 16 tokens per bar, note names ('C#5', 'C#5!' = accent), '-' sustain, '.' rest.
 * Section fields: name, bars, play {track: variation}, set {path: value}, ramp [{param, from, to, bars:[a,b], curve}],
 *                 fx [{bar, step, track, bars, vel}], progression [chords].
 * Parameter paths: 'kick.decay', 'stab.gain', 'stab.delay.mix' (an insert by name), 'send.reverb.mix', 'master.hp.cutoff'.
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var K = root.Kit, Synths = root.Synths, Processors = root.Processors, SD = root.SongDoc;
  var clamp = K.clamp, disc = K.disc;
  var VEL = { x: 0.85, X: 1.0, o: 0.5, 'x!': 1 };
  var STEPS = 16;

  function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
  function warn(msg) { try { if (typeof console !== 'undefined' && console.warn) console.warn('[Sequencer] ' + msg); } catch (e) {} }

  // ------------------------------------------------------------ parsing
  // 'x...x...' | ['x...', '....'] -> [[vel|null x16], ...]
  function parsePattern(p) {
    var bars = isArr(p) ? p : [p], out = [], b, i, s, row;
    for (b = 0; b < bars.length; b++) {
      s = String(bars[b] || '').replace(/\s+/g, '');
      row = [];
      for (i = 0; i < STEPS; i++) { var c = s.charAt(i); row.push(VEL.hasOwnProperty(c) ? VEL[c] : null); }
      out.push(row);
    }
    return out;
  }
  // melody bars -> {bars, ev: {stepIndex: {midi, len (steps), vel}}}
  function parseMelody(lines) {
    var bars = isArr(lines) ? lines : [lines], ev = {}, last = null, b, i;
    for (b = 0; b < bars.length; b++) {
      var tk = String(bars[b] || '').trim().split(/\s+/), per = tk.length <= 8 ? 2 : 1;
      for (i = 0; i < tk.length && i * per < STEPS; i++) {
        var tok = tk[i], st = b * STEPS + i * per;
        if (tok === '-') { if (last) last.len += per; continue; }
        last = null;
        if (!tok || tok === '.') continue;
        var acc = /!$/.test(tok), m = K.ntom(tok.replace(/!$/, ''));
        if (m == null) continue;
        last = { midi: m, len: per, vel: acc ? 1 : 0.85 };
        ev[st] = last;
      }
    }
    return { bars: bars.length, ev: ev };
  }

  // ------------------------------------------------------------ WAV encoder (16-bit PCM)
  // mulberry32: a small seeded generator (dither noise; the Host's seeded export renders)
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // WAV writer with options (Pressing Crew, V1): {bitDepth: 16 | 24 | 32, dither, seed}.
  //   16 and 24: integer PCM (format 1), x * 2^(n-1) rounded and clamped to [-2^(n-1), 2^(n-1) - 1]. Dither only at
  //   16 bits (on unless dither: false; never at 24 or 32, R2's ruling): TPDF, the difference of two uniform draws,
  //   +-1 LSB peak, no noise shaping, from a generator seeded by `seed` (default 1): the same buffer gives the same file.
  //   32: IEEE float (format 3, an 18-byte fmt chunk and a fact chunk); samples are written as they are, over 1 included.
  // Returns an ArrayBuffer; wav.info(last call) has {peak, clipped}. Without options: the 16-bit writer below, unchanged.
  function wavx(buffer, o) {
    var bits = o.bitDepth === 24 ? 24 : o.bitDepth === 32 ? 32 : 16, ch = buffer.numberOfChannels, n = buffer.length, sr = buffer.sampleRate;
    var bps = bits / 8, isFloat = bits === 32, fmtLen = isFloat ? 18 : 16, head = 12 + 8 + fmtLen + (isFloat ? 12 : 0) + 8;
    var dataLen = n * ch * bps, ab = new ArrayBuffer(head + dataLen + (dataLen & 1)), dv = new DataView(ab), p = 0, i, c;
    function str(s) { for (var k = 0; k < s.length; k++) dv.setUint8(p++, s.charCodeAt(k)); }
    function u32(v) { dv.setUint32(p, v, true); p += 4; }
    function u16(v) { dv.setUint16(p, v, true); p += 2; }
    str('RIFF'); u32(ab.byteLength - 8); str('WAVE');
    str('fmt '); u32(fmtLen); u16(isFloat ? 3 : 1); u16(ch); u32(sr); u32(sr * ch * bps); u16(ch * bps); u16(bits);
    if (isFloat) { u16(0); str('fact'); u32(4); u32(n); }
    str('data'); u32(dataLen);
    var data = [];
    for (c = 0; c < ch; c++) data.push(buffer.getChannelData(c));
    var dither = bits === 16 && o.dither !== false, r = dither ? rng(o.seed == null ? 1 : o.seed) : null;   // only when reducing to 16 bits
    var scale = bits === 24 ? 8388608 : 32768, lo = -scale, hi = scale - 1, peak = 0, clipped = 0;
    for (i = 0; i < n; i++) for (c = 0; c < ch; c++) {
      var x = data[c][i], ax = x < 0 ? -x : x;
      if (ax > peak) peak = ax;
      if (isFloat) { dv.setFloat32(p, x, true); p += 4; continue; }
      var v = x * scale;
      if (r) v += r() - r();
      v = Math.round(v);
      if (v > hi) { v = hi; clipped++; } else if (v < lo) { v = lo; clipped++; }
      if (bits === 16) { dv.setInt16(p, v, true); p += 2; }
      else { dv.setUint8(p, v & 255); dv.setUint8(p + 1, (v >> 8) & 255); dv.setUint8(p + 2, (v >> 16) & 255); p += 3; }
    }
    wav.info = { peak: peak, clipped: clipped, bitDepth: bits, dither: dither };
    return ab;
  }
  function wav(buffer, o) {
    if (o && typeof o === 'object') return wavx(buffer, o);
    var ch = buffer.numberOfChannels, n = buffer.length, sr = buffer.sampleRate, i, c;
    var bytes = 44 + n * ch * 2, ab = new ArrayBuffer(bytes), dv = new DataView(ab), p = 0;
    function str(s) { for (var k = 0; k < s.length; k++) dv.setUint8(p++, s.charCodeAt(k)); }
    function u32(v) { dv.setUint32(p, v, true); p += 4; }
    function u16(v) { dv.setUint16(p, v, true); p += 2; }
    str('RIFF'); u32(bytes - 8); str('WAVE'); str('fmt '); u32(16); u16(1); u16(ch); u32(sr); u32(sr * ch * 2); u16(ch * 2); u16(16);
    str('data'); u32(n * ch * 2);
    var data = [];
    for (c = 0; c < ch; c++) data.push(buffer.getChannelData(c));
    for (i = 0; i < n; i++) for (c = 0; c < ch; c++) {
      var x = clamp(data[c][i], -1, 1);
      dv.setInt16(p, x < 0 ? x * 32768 : x * 32767, true); p += 2;
    }
    return ab;
  }

  // ------------------------------------------------------------ sequencer
  function create(ctx, opts) {
    opts = opts || {};
    var seq = {
      ctx: ctx || null, tracks: {}, order: [], sends: {}, sendOrder: [], sections: [], totalBars: 0, progression: ['C'],
      playing: false, loopSection: null, loopAll: true, master: null, out: null, analyser: null,
      _bpm: opts.bpm || 120, _swing: clamp(opts.swing || 0, 0, 1), _lookahead: opts.lookahead || 0.12, _interval: opts.interval || 25,
      seed: opts.seed || 1, held: {}, _base: {},
      _step: 0, _next: 0, _timer: null, _events: [], _listeners: {}, _hitCount: {}, _pendingSet: [], _soloed: 0, _counted: 0
    };
    var live = !!ctx;

    // master + output
    if (live) {
      try {
        seq.master = Processors.master(ctx);
        seq.out = ctx.createGain();
        seq.master.output.connect(seq.out);
        if (typeof ctx.createAnalyser === 'function') {
          try { seq.analyser = ctx.createAnalyser(); seq.analyser.fftSize = 256; seq.out.connect(seq.analyser); } catch (e) { seq.analyser = null; }
        }
        seq.out.connect(ctx.destination);
      } catch (e) { live = false; seq.master = Processors.master(null); }
    } else {
      seq.master = Processors.master(null);
    }

    Object.defineProperty(seq, 'bpm', {
      enumerable: true, get: function () { return seq._bpm; },
      set: function (v) {
        v = Number(v); if (v !== v) return;
        seq._bpm = clamp(v, 40, 300);
        for (var k in seq.sends) if (seq.sends.hasOwnProperty(k) && seq.sends[k].spec && seq.sends[k].spec.bpm) seq.sends[k].set('bpm', seq._bpm);
        for (var t in seq.tracks) if (seq.tracks.hasOwnProperty(t) && seq.tracks[t].chain) {
          var pr = seq.tracks[t].chain.procs;
          for (var i = 0; i < pr.length; i++) if (pr[i].spec && pr[i].spec.bpm) pr[i].set('bpm', seq._bpm);
        }
      }
    });
    Object.defineProperty(seq, 'swing', { enumerable: true, get: function () { return seq._swing; }, set: function (v) { v = Number(v); if (v === v) seq._swing = clamp(v, 0, 1); } });
    seq.stepSec = function () { return 60 / seq._bpm / 4; };
    seq.barSec = function () { return 240 / seq._bpm; };

    // ---------------------------------------------------------- sends
    seq.addSend = function (name, spec) {
      var p = (spec && spec.input !== undefined) ? spec : null;
      if (!p) {
        var o = {}, type = typeof spec === 'string' ? spec : (spec && spec.type) || name;
        if (spec && typeof spec === 'object') for (var k in spec) if (spec.hasOwnProperty(k) && k !== 'type') o[k] = spec[k];
        p = Processors.create(seq.ctx, type, o);
      }
      p.name = name;
      if (p.spec && p.spec.bpm) p.set('bpm', seq._bpm);
      if (live && p.output) { try { p.output.connect(seq.master.input); } catch (e) {} }
      seq.sends[name] = p;
      seq.sendOrder.push(name);
      return p;
    };

    // ---------------------------------------------------------- tracks
    seq.addTrack = function (name, def) {
      def = def || {};
      var tr = { name: name, def: def, inst: null, chain: null, sc: null, channel: null, sendGains: {}, variants: {},
                 muted: false, solo: false, noteIdx: 0, kind: 'drum' };
      tr.inst = (def.inst && def.inst.trigger) ? def.inst
        : ((def.type === 'audio' || def.inst === 'audio') && root.AudioTrack) ? root.AudioTrack.create(seq.ctx, { clips: def.clips, getBuffer: def.getBuffer })
        : Synths.create(seq.ctx, def.inst || name, seeded(def.params, instSeed(name)));
      if (def.params && tr.inst.set) for (var pk in def.params) if (def.params.hasOwnProperty(pk)) tr.inst.set(pk, def.params[pk]);
      var k;
      if (def.kind) tr.kind = def.kind;
      else if (def.chords) tr.kind = 'chord';
      else if (def.melody) tr.kind = 'melody';
      else if (def.note != null || def.notes) tr.kind = 'note';
      // variants: {A: 'x...' | ['x...', ...] | melody tokens | {bars, cells}} (SongDoc), plus the old patterns / melody keys
      if (def.variants) for (k in def.variants) if (def.variants.hasOwnProperty(k)) tr.variants[k] = SD.parseVariant(def.variants[k], tr.kind);
      if (def.patterns) for (k in def.patterns) if (def.patterns.hasOwnProperty(k)) tr.variants[k] = SD.parsePattern(def.patterns[k]);
      if (def.pattern) tr.variants.A = SD.parsePattern(def.pattern);
      if (def.melody) {
        if (isArr(def.melody) || typeof def.melody === 'string') tr.variants.A = SD.parseMelody(def.melody);
        else for (k in def.melody) if (def.melody.hasOwnProperty(k)) tr.variants[k] = SD.parseMelody(def.melody[k]);
      }
      tr.note = def.note != null ? K.ntom(def.note) : null;
      tr.notes = def.notes ? (isArr(def.notes) ? def.notes : String(def.notes).trim().split(/\s+/)).map(K.ntom) : null;
      tr.octave = def.octave == null ? 4 : def.octave;
      tr.voicing = def.voicing || null;
      tr.gate = def.gate == null ? 0.6 : def.gate;          // in steps
      tr.duck = def.duck || null;
      tr.chain = Processors.chain(seq.ctx, def.chain || []);
      tr.sc = Processors.create(seq.ctx, 'sidechain', def.sidechain || {});
      tr.channel = Processors.channel(seq.ctx, { gain: def.gain == null ? 0.8 : def.gain, pan: def.pan || 0 });
      if (live) {
        try {
          tr.inst.out.connect(tr.chain.input);
          tr.chain.output.connect(tr.sc.input);
          tr.sc.output.connect(tr.channel.input);
          tr.channel.output.connect(seq.master.input);
          if (def.sends) for (k in def.sends) if (def.sends.hasOwnProperty(k) && seq.sends[k] && seq.sends[k].input) {
            var g = ctx.createGain(); K.val(g.gain, def.sends[k]);
            tr.channel.output.connect(g); g.connect(seq.sends[k].input); tr.sendGains[k] = g;
          }
        } catch (e) {}
      }
      seq.tracks[name] = tr;
      seq.order.push(name);
      seq._hitCount[name] = 0;
      seq.wireKeys();                                      // E1, ruling 9: keys naming this track, or named by it
      return tr;
    };
    // ---------------------------------------------------------- key inputs (E1, ruling 9)
    // the signal a keyed insert listens to: 'post' (default) is the source track's channel output, after its inserts,
    // fader, pan and mute, so muting the kick stops it ducking the bass; 'pre' is the instrument's own output, before
    // its inserts. null for a track that does not exist (the insert then keys from its own input).
    seq.keySource = function (name, tap) {
      var s = seq.tracks[name];
      if (!s) return null;
      if (tap === 'pre') return (s.inst && s.inst.out) || null;
      return (s.channel && s.channel.output) || null;
    };
    // (re)wire every keyed insert of every track. Idempotent; called at the end of addTrack, so the order tracks are
    // added in does not matter. A key on its own track, or a post-fader key that would close a loop (A keyed from B
    // while B is keyed from A: Web Audio mutes a cycle with no delay in it), falls back to Self, in track order.
    seq.wireKeys = function () {
      if (!live) return 0;
      var n = 0, edges = {}, i, j;
      function reaches(a, b, seen) {                       // is there a post-fader key path a -> ... -> b?
        if (a === b) return true;
        if (seen[a]) return false; seen[a] = true;
        var out = edges[a] || [];
        for (var q = 0; q < out.length; q++) if (reaches(out[q], b, seen)) return true;
        return false;
      }
      for (i = 0; i < seq.order.length; i++) {
        var tname = seq.order[i], tr = seq.tracks[tname];
        if (!tr || !tr.chain || !tr.chain.procs) continue;
        for (j = 0; j < tr.chain.procs.length; j++) {
          var p = tr.chain.procs[j];
          if (!p || !p.keySource || !p.key) continue;
          var src = p.keySource, tap = p.keyTap === 'pre' ? 'pre' : 'post', ok = src !== tname && !!seq.tracks[src];
          if (ok && tap === 'post') {
            if (reaches(tname, src, {})) ok = false;       // tname already feeds src: keying tname from src loops
            else (edges[src] = edges[src] || []).push(tname);
          }
          p._keyOk = ok;
        }
        n += Processors.wireKeys(tr.chain, function (name, tp, proc) {
          return proc && proc._keyOk === false ? null : seq.keySource(name, tp);
        });
      }
      return n;
    };

    seq.setSend = function (track, send, level) {
      var tr = seq.tracks[track]; if (!tr) return false;
      if (tr.sendGains[send]) { K.target(tr.sendGains[send].gain, clamp(level, 0, 1.5), ctx.currentTime, 0.02); return true; }
      if (live && seq.sends[send] && seq.sends[send].input) {
        try { var g = ctx.createGain(); K.val(g.gain, clamp(level, 0, 1.5)); tr.channel.output.connect(g); g.connect(seq.sends[send].input); tr.sendGains[send] = g; return true; } catch (e) {}
      }
      return false;
    };
    seq.sendLevel = function (track, send) {
      var tr = seq.tracks[track]; if (!tr) return 0;
      if (tr.sendGains[send]) return tr.sendGains[send].gain.value;
      return (tr.def.sends && tr.def.sends[send]) || 0;
    };

    function applyMutes() {
      for (var n in seq.tracks) if (seq.tracks.hasOwnProperty(n)) {
        var tr = seq.tracks[n];
        tr.channel.set('mute', tr.muted || (seq._soloed > 0 && !tr.solo));
      }
    }
    seq.mute = function (name, b) { var tr = seq.tracks[name]; if (!tr) return; tr.muted = b == null ? !tr.muted : !!b; applyMutes(); return tr.muted; };
    seq.solo = function (name, b) {
      var tr = seq.tracks[name]; if (!tr) return;
      var was = tr.solo; tr.solo = b == null ? !tr.solo : !!b;
      if (tr.solo !== was) seq._soloed += tr.solo ? 1 : -1;
      applyMutes(); return tr.solo;
    };

    // ---------------------------------------------------------- held parameters
    // A path the user is holding is skipped by section `set` and `ramp` until released ("re-enable arranged").
    seq.hold = function (path) { seq.held[String(path)] = true; return seq; };
    seq.release = function (path) { delete seq.held[String(path)]; return seq; };
    seq.releaseAll = function () { seq.held = {}; return seq; };
    seq.heldCount = function () { var n = 0; for (var k in seq.held) if (seq.held.hasOwnProperty(k)) n++; return n; };

    // ---------------------------------------------------------- parameter paths
    // 'kick.decay' | 'stab.gain' | 'stab.delay.mix' | 'stab.sc.depth' | 'send.reverb.mix' | 'master.hp.cutoff' | 'bpm'
    seq.setParam = function (path, v, o) {
      try {
        var parts = String(path).split('.');
        if (parts.length === 1) { if (path === 'bpm') { seq.bpm = v; return true; } if (path === 'swing') { seq.swing = v; return true; } return false; }
        if (parts[0] === 'master') return parts.length >= 3 ? seq.master.set(parts[1] + '.' + parts[2], v, o) : seq.master.set(parts[1], v, o);
        if (parts[0] === 'send') { var s = seq.sends[parts[1]]; return s ? s.set(parts[2], v, o) : false; }
        var tr = seq.tracks[parts[0]];
        if (!tr) return false;
        if (parts.length === 2) {
          if (tr.inst.spec && tr.inst.spec.hasOwnProperty(parts[1])) return tr.inst.set(parts[1], v, o);
          if (tr.channel.spec.hasOwnProperty(parts[1])) return tr.channel.set(parts[1], v, o);
          return tr.chain.set(parts[1], v, o);
        }
        if (parts[1] === 'sc') return tr.sc.set(parts[2], v, o);
        if (parts[1] === 'send') return seq.setSend(parts[0], parts[2], v);
        return tr.chain.set(parts[1] + '.' + parts[2], v, o);
      } catch (e) { return false; }
    };
    seq.getParam = function (path) {
      try {
        var parts = String(path).split('.');
        if (parts[0] === 'master') { var p = seq.master.get(parts[1]); return p ? p.get(parts[2]) : undefined; }
        if (parts[0] === 'send') { var s = seq.sends[parts[1]]; return s ? s.get(parts[2]) : undefined; }
        var tr = seq.tracks[parts[0]]; if (!tr) return undefined;
        if (parts.length === 2) {
          if (tr.inst.spec && tr.inst.spec.hasOwnProperty(parts[1])) return tr.inst.get(parts[1]);
          return tr.channel.get(parts[1]);
        }
        if (parts[1] === 'sc') return tr.sc.get(parts[2]);
        var pr = tr.chain.get(parts[1]); return pr ? pr.get(parts[2]) : undefined;
      } catch (e) { return undefined; }
    };

    // ---------------------------------------------------------- arrangement
    seq.setArrangement = function (sections) {
      seq.sections = [];
      var bar = 0, i;
      for (i = 0; i < (sections || []).length; i++) {
        var s = sections[i], sec = {
          name: s.name || ('part' + i), bars: Math.max(1, s.bars | 0), start: bar, play: s.play || {}, set: s.set || {},
          ramp: s.ramp || [], fx: s.fx || [], progression: s.progression || null, index: i
        };
        bar += sec.bars;
        seq.sections.push(sec);
      }
      seq.totalBars = bar;
      return seq;
    };
    seq.sectionAt = function (bar) {
      for (var i = seq.sections.length - 1; i >= 0; i--) if (bar >= seq.sections[i].start) return seq.sections[i];
      return null;
    };
    seq.section = function (ref) {
      if (typeof ref === 'number') return seq.sections[ref] || null;
      for (var i = 0; i < seq.sections.length; i++) if (seq.sections[i].name === ref) return seq.sections[i];
      return null;
    };
    seq.pos = function () {
      var bar = Math.floor(seq._step / STEPS), sec = seq.sectionAt(bar);
      return { step: seq._step % STEPS, bar: bar, section: sec ? sec.index : -1, sectionName: sec ? sec.name : '', barInSection: sec ? bar - sec.start : bar };
    };

    // ---------------------------------------------------------- scheduling
    function chordFor(sec, bar) {
      var prog = (sec && sec.progression) || seq.progression;
      return prog[(bar - (sec ? sec.start : 0)) % prog.length];
    }
    function rampValue(r, u) {
      if (r.curve === 'expo' && r.from > 0 && r.to > 0) return r.from * Math.pow(r.to / r.from, u);
      return r.from + (r.to - r.from) * u;
    }
    // the value a path had before the arrangement first wrote it (restored when a jump goes back before any write)
    function readParam(p) {
      if (p === 'bpm') return seq._bpm;
      if (p === 'swing') return seq._swing;
      var parts = String(p).split('.');
      if (parts.length === 3 && parts[1] === 'send' && seq.tracks[parts[0]]) return seq.sendLevel(parts[0], parts[2]);
      return seq.getParam(p);
    }
    function noteBase(p) { if (!seq._base.hasOwnProperty(p)) { var v = readParam(p); if (v !== undefined) seq._base[p] = v; } }
    function ramps(sec, bar, st, t) {
      for (var i = 0; i < sec.ramp.length; i++) {
        var r = sec.ramp[i], a = r.bars ? r.bars[0] : 0, b = r.bars ? r.bars[1] : sec.bars;
        if (seq.held[r.param]) continue;
        var pos = (bar - sec.start) + st / STEPS;
        if (pos < a || pos > b) continue;
        var u = b > a ? clamp((pos - a) / (b - a), 0, 1) : 1;
        noteBase(r.param);
        seq.setParam(r.param, rampValue(r, u), { at: t });
      }
    }
    // The arrangement's state at an absolute step: every section `set` up to the section playing there (later wins),
    // each finished ramp's end value and the running ramps' current value; paths the arrangement writes only later go
    // back to their value before the arrangement. Returns {values: {path: v}, order: [paths]}.
    seq.arranged = function (absStep) {
      var bar = Math.floor(absStep / STEPS), st = absStep % STEPS, tgt = seq.sectionAt(bar), vals = {}, order = [], all = {}, i, j, p;
      function put(q, v) { if (!vals.hasOwnProperty(q)) order.push(q); vals[q] = v; }
      for (i = 0; i < seq.sections.length; i++) {
        var sec = seq.sections[i];
        for (p in sec.set) if (sec.set.hasOwnProperty(p)) all[p] = 1;
        for (j = 0; j < sec.ramp.length; j++) all[sec.ramp[j].param] = 1;
        if (!tgt || i > tgt.index) continue;
        for (p in sec.set) if (sec.set.hasOwnProperty(p)) put(p, sec.set[p]);
        for (j = 0; j < sec.ramp.length; j++) {
          var r = sec.ramp[j], a = r.bars ? r.bars[0] : 0, b = r.bars ? r.bars[1] : sec.bars, u;
          if (i < tgt.index) u = 1;
          else { var pos = (bar - sec.start) + st / STEPS; if (pos < a) continue; u = b > a ? clamp((pos - a) / (b - a), 0, 1) : 1; }
          put(r.param, rampValue(r, u));
        }
      }
      for (p in all) if (all.hasOwnProperty(p) && !vals.hasOwnProperty(p) && seq._base.hasOwnProperty(p)) put(p, seq._base[p]);
      return { values: vals, order: order };
    };
    // apply the arrangement's state at absStep (jump, stop, loop, a render from mid-song), skipping held paths
    seq.chase = function (absStep, t) {
      if (t == null) t = live ? ctx.currentTime : 0;
      var a = seq.arranged(absStep), n = 0;
      for (var i = 0; i < a.order.length; i++) {
        var p = a.order[i];
        if (seq.held[p]) continue;
        noteBase(p);
        if (seq.setParam(p, a.values[p], { at: t })) n++;
      }
      return n;
    };
    // deterministic per (track, absolute step, variant, seed): export equals playback
    function hash32(s) { var h = 2166136261 >>> 0; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
    // each instrument's own seed (Selector Crew log-T2, request 1): from the track's name and seq.seed, so two tracks of
    // one type differ and a project keeps its sound. Passed as opts._seed on a copy of the params (def.params is not
    // changed); instruments that do not read _seed ignore it (only spec keys are set from opts).
    function instSeed(name) { return hash32('inst:' + name + ':' + seq.seed); }
    function seeded(p, s) { var o = {}, k; if (p) for (k in p) if (p.hasOwnProperty(k)) o[k] = p[k]; o._seed = s; return o; }
    function chance(name, absStep, variation) { return hash32(name + ':' + absStep + ':' + variation + ':' + seq.seed) / 4294967296; }
    // 'a:b' plays on bar a (1-based) of every b bars of the section; '!a:b' plays on the others
    function condOk(cond, bis) {
      var m = /^(!?)(\d+):(\d+)$/.exec(String(cond)); if (!m) return true;
      var a = +m[2], b = +m[3]; if (!(b > 0)) return true;
      var hit = (bis % b) === ((a - 1) % b);
      return m[1] ? !hit : hit;
    }
    // parameter locks: set the voice parameters for this trigger only, then restore (voices read inst.params at trigger
    // time). `level` and processor parameters act on shared nodes and are not lockable here.
    // A time that falls on a sample frame up to rounding noise is moved to the largest double whose t * sampleRate is
    // not above that frame (G1, the mid-song render mismatch). Chromium places an AudioParam event at
    // ceil(t * sampleRate) (measured: setValueAtTime at r/sr lands on frame r + 1 whenever (r/sr) * sr > r in doubles),
    // and at 126 BPM and 44.1 kHz every step is exactly 5250 frames, so an onset's frame depended on the float noise of
    // the accumulated step time, which differs between a render from bar 0 and one from bar 16: envelopes started one
    // frame apart (-24 dB rms residual on the bass). Snapped, a step's frame depends on its song position only.
    // Off-grid times (nudges, swing that is not a whole frame) are left alone.
    function snapT(t) {
      var sr = live && ctx && ctx.sampleRate;
      if (!sr || typeof t !== 'number' || !(t > 0)) return t;
      var f = t * sr, r = Math.round(f);
      if (Math.abs(f - r) > 1e-6) return t;
      var x = r / sr;
      for (var i = 0; i < 4 && x * sr > r; i++) x -= x * 2.220446049250313e-16;
      return x;
    }
    seq.snapTime = snapT;
    // Random draws inside a voice (noise start offsets, the noise click, drum spread) come from a generator seeded by
    // (track, absolute step, n-th trigger of that track on that step, seq.seed) for the length of the trigger (G1), so
    // a hit draws the same numbers whether the render started at bar 0 or mid-song (before: one Math.random stream
    // for the whole render, so a render from bar 16 had every noise voice at another offset). The shared noise buffer
    // (core.js K.noise, made on a context's first use) is made first, outside the per-hit generator.
    function hitRng(tr, absStep) {
      if (tr._rStep === absStep) tr._rN++; else { tr._rStep = absStep; tr._rN = 0; }
      return rng(hash32(tr.name + ':' + absStep + ':' + tr._rN + ':' + seq.seed));
    }
    function trigger(tr, t, ev, absStep) {
      t = snapT(t);
      if (absStep == null && ev && typeof ev.step === 'number') absStep = ev.step;
      var M = Math, rand0 = M.random, rnd = null;
      if (typeof absStep === 'number') {
        if (live && K && typeof K.noise === 'function') K.noise(ctx);
        rnd = hitRng(tr, absStep); M.random = rnd;
      }
      try { return trigger1(tr, t, ev); } finally { if (rnd && M.random === rnd) M.random = rand0; }
    }
    function trigger1(tr, t, ev) {
      var saved = null, k;
      if (ev && ev.locks && tr.inst.params && tr.inst.spec) {
        saved = {};
        for (k in ev.locks) if (ev.locks.hasOwnProperty(k) && tr.inst.spec.hasOwnProperty(k) && k !== 'level') {
          var sp = tr.inst.spec[k], lv = ev.locks[k];
          if (typeof sp.value === 'number') { lv = Number(lv); if (lv !== lv) continue; lv = clamp(lv, sp.min, sp.max); }
          saved[k] = tr.inst.params[k]; tr.inst.params[k] = lv;
        }
      }
      if (ev) ev.hit = seq._hitCount[tr.name];   // hit index within this run (round robin); ev.step is the absolute step
      try { tr.inst.trigger(t, ev); }
      finally { if (saved) for (k in saved) if (saved.hasOwnProperty(k)) tr.inst.params[k] = saved[k]; }
      seq._hitCount[tr.name]++;
      if (tr.duck) for (var i = 0; i < tr.duck.length; i++) { var d = seq.tracks[tr.duck[i]]; if (d && d.sc && d.sc.trigger) d.sc.trigger(t); }
    }
    // schedule one absolute step at audio time t. Returns false past the end of the arrangement.
    // The cell of track tr that starts in sixteenth A of the song, after cond and prob, or null when none plays there:
    // the same lookup as schedule() below. For a variant with div (fewer steps than sixteenths) and no step starting
    // in A, the next step to start is taken.
    function cellAt(tr, A) {
      var bar = Math.floor(A / STEPS), st = A % STEPS, sec = seq.sectionAt(bar);
      if (!sec || bar >= seq.totalBars) return null;
      var variation = sec.play[tr.name];
      if (!variation) return null;
      if (variation === true) variation = 'A';
      var v = tr.variants[variation] || tr.variants.A, bis = bar - sec.start, cell;
      if (!v) return null;
      if (v.steps == null && v.div == null) cell = v.cells[(bis % v.bars) * STEPS + st];
      else { var dv = v.div || STEPS; cell = v.cells[Math.ceil((bis * STEPS + st) * dv / STEPS) % (v.steps || v.cells.length)]; }
      if (!cell) return null;
      if (cell.cond && !condOk(cell.cond, bis)) return null;
      if (cell.prob != null && cell.prob < 1 && chance(tr.name, A, variation) >= cell.prob) return null;
      return cell;
    }
    // B3's request (Operator Crew channel, 8 December 20:26): the MIDI note of the step a melody track plays next after
    // this note and its tie (len steps on), or null when that step is a rest. It wraps with the variant, crosses into
    // the next section (null when that section does not play the track), follows a looped section back to its start,
    // and at the song's end wraps to bar 0 only while playing live with loopAll (a render ends there: null).
    function nextNote(tr, sec, absStep, st, bis, v, cell) {
      var len = cell.len == null ? 1 : Math.max(1, cell.len), A;
      if (v.steps == null && v.div == null) A = absStep + len;
      else {
        var dv = v.div || STEPS, kk = Math.ceil((bis * STEPS + st) * dv / STEPS) + len;
        A = sec.start * STEPS + Math.floor(kk * STEPS / dv);
      }
      if (seq.loopSection != null) {
        var ls = seq.section(seq.loopSection);
        if (ls && A >= (ls.start + ls.bars) * STEPS) A = ls.start * STEPS + (A - (ls.start + ls.bars) * STEPS) % (ls.bars * STEPS);
      }
      if (A >= seq.totalBars * STEPS) {
        if (!(live && seq.loopAll && seq.loopSection == null && seq.totalBars > 0)) return null;
        A = A % (seq.totalBars * STEPS);
      }
      var c = cellAt(tr, A);
      return c && c.note != null ? c.note : null;
    }
    function schedule(absStep, t, quiet) {
      var bar = Math.floor(absStep / STEPS), st = absStep % STEPS, sec = seq.sectionAt(bar);
      if (!sec || bar >= seq.totalBars) return false;
      var sd = seq.stepSec(), ts = t + ((st % 2) ? seq._swing * sd * 0.33 : 0), i, n, tr;
      var tFloor = live ? ctx.currentTime : 0;      // a negative nudge cannot land in the past
      if (st === 0 && bar === sec.start) {
        for (var p in sec.set) if (sec.set.hasOwnProperty(p) && !seq.held[p]) { noteBase(p); seq.setParam(p, sec.set[p], { at: t }); }
        if (!quiet) seq._events.push({ time: t, type: 'section', section: sec.index, name: sec.name });
      }
      if (sec.ramp.length) ramps(sec, bar, st, t);
      for (i = 0; i < sec.fx.length; i++) {
        var fx = sec.fx[i];
        if ((fx.bar | 0) === bar - sec.start && ((fx.step | 0) === st)) {
          tr = seq.tracks[fx.track];
          if (tr) trigger(tr, ts, { vel: fx.vel == null ? 1 : fx.vel, dur: (fx.bars || 1) * seq.barSec(), notes: tr.kind === 'chord' ? K.chordNotes(chordFor(sec, bar), tr.octave, tr.voicing) : undefined, songTime: absStep * sd + (ts - t) }, absStep);
        }
      }
      for (n = 0; n < seq.order.length; n++) {
        tr = seq.tracks[seq.order[n]];
        if (tr.inst.onStep) { try { tr.inst.onStep(absStep, t, seq); } catch (x) {} }   // audio tracks (audiotrack.js) follow the transport
        var variation = sec.play[tr.name];
        if (!variation) continue;
        if (variation === true) variation = 'A';
        var bis = bar - sec.start;
        var v = tr.variants[variation] || tr.variants.A;
        if (!v) continue;
        // sdv: this variant's step length; base: the time of its step. A variant with steps (a loop shorter than its
        // cells) or div (12 steps a bar, the triplet setting) is read by its own step count from the section start (B2);
        // with div 12 at most one step starts in a sixteenth, at an offset, and swing does not apply to it.
        var sdv = sd, base = ts, cell;
        if (v.steps == null && v.div == null) cell = v.cells[(bis % v.bars) * STEPS + st];
        else {
          var dv = v.div || STEPS, ps = bis * STEPS + st, kk = Math.ceil(ps * dv / STEPS);
          if (kk >= Math.ceil((ps + 1) * dv / STEPS)) continue;     // no step of this variant starts in this sixteenth
          cell = v.cells[kk % (v.steps || v.cells.length)];
          sdv = sd * STEPS / dv;
          if (dv !== STEPS) base = t + (kk * STEPS / dv - ps) * sd;
        }
        if (!cell) continue;
        if (cell.cond && !condOk(cell.cond, bis)) continue;
        if (cell.prob != null && cell.prob < 1 && chance(tr.name, absStep, variation) >= cell.prob) continue;
        var tc = base + (cell.nudge ? cell.nudge * sdv : 0);
        if (tc < tFloor) tc = tFloor;
        // songTime: where the event sits in the song, in seconds at the current tempo (swing and nudge included), so an
        // instrument that drifts with song time (the Juno, log-T2 request 2) draws the same curve from any start point
        var e = { vel: cell.vel == null ? 0.85 : cell.vel, accent: !!cell.acc, step: absStep, songTime: absStep * sd + (tc - t) };
        if (tr.kind === 'melody') {
          if (cell.note == null) continue;
          e.midi = cell.note;
          e.dur = Math.max(0.03, (cell.len == null ? 1 : cell.len) * sdv * 0.95 - 0.01);
          e.next = nextNote(tr, sec, absStep, st, bis, v, cell);
        } else {
          e.dur = Math.max(0.02, (cell.len == null ? tr.gate : cell.len) * sdv);
          if (tr.kind === 'chord') e.notes = K.chordNotes(chordFor(sec, bar), tr.octave, tr.voicing);
          else if (tr.kind === 'note') {
            if (cell.note != null) e.midi = cell.note;
            else if (tr.notes && tr.notes.length) { e.midi = tr.notes[tr.noteIdx % tr.notes.length]; tr.noteIdx++; }
            else e.midi = tr.note;
          }
        }
        if (cell.locks) e.locks = cell.locks;
        if (cell.slide) e.slide = true;               // 303-style slide into the next note (mono synths read it; others ignore it)
        if (cell.notes && cell.notes.length > 1) e.notes = cell.notes.slice(0, 6);   // a chord on one step (poly synths read it; mono ones play e.midi)
        var rep = cell.rep > 1 ? (cell.rep | 0) : 1;
        if (rep === 1) trigger(tr, tc, e);
        else for (var r = 0; r < rep; r++) {
          var e2 = {}; for (var ek in e) if (e.hasOwnProperty(ek)) e2[ek] = e[ek];
          e2.dur = Math.min(e.dur, sdv / rep * 0.9);
          e2.songTime = e.songTime + r * sdv / rep;
          trigger(tr, tc + r * sdv / rep, e2);
        }
      }
      if (!quiet) seq._events.push({ time: t, type: 'step', step: st, bar: bar, section: sec.index });
      return true;
    }
    seq.scheduleStep = schedule;

    // schedule everything from bar a to bar b (exclusive) starting at audio time t0 (offline rendering)
    seq.scheduleAll = function (fromBar, toBar, t0) {
      var a = (fromBar | 0) * STEPS, b = (toBar == null ? seq.totalBars : toBar) * STEPS, t = t0 || 0, sd = seq.stepSec(), n = 0;
      for (var s = a; s < b; s++) { if (!schedule(s, t, true)) break; t += sd; n++; }
      return n;
    };

    // ---------------------------------------------------------- transport
    function emit(type, e) { var l = seq._listeners[type]; if (!l) return; for (var i = 0; i < l.length; i++) { try { l[i](e); } catch (x) {} } }
    seq.on = function (type, fn) { (seq._listeners[type] = seq._listeners[type] || []).push(fn); return seq; };
    seq.off = function (type, fn) { var l = seq._listeners[type]; if (!l) return seq; var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); return seq; };

    function flushEvents(now) {
      while (seq._events.length && seq._events[0].time <= now) emit(seq._events[0].type, seq._events.shift());
    }
    function tick() {
      try {
        if (!live) return;
        var now = ctx.currentTime;
        flushEvents(now);
        if (!seq.playing) return;
        if (seq._next < now - 0.3) seq._next = now + 0.05;        // throttled tab: do not burst
        var sd = seq.stepSec();
        while (seq._next < now + seq._lookahead) {
          var bar = Math.floor(seq._step / STEPS), sec = seq.sectionAt(bar);
          if (seq.loopSection != null) {
            var ls = seq.section(seq.loopSection);
            if (ls && (bar < ls.start || bar >= ls.start + ls.bars)) { seq._step = ls.start * STEPS; seq.chase(seq._step, seq._next); }
          } else if (bar >= seq.totalBars || !sec) {
            if (seq.loopAll && seq.totalBars > 0) { seq._step = 0; seq.chase(0, seq._next); } else { seq._stopAt = seq._next + 2; seq.playing = false; seq._events.push({ time: seq._next + 2, type: 'stop' }); return; }
          }
          schedule(seq._step, seq._next, false);
          seq._step++;
          seq._next += sd;
        }
      } catch (e) {}
    }
    seq.play = function () {
      if (!live) return false;
      try { if (ctx.state && ctx.state !== 'running' && ctx.resume) { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); } } catch (e) {}
      if (seq.playing) return true;
      seq.playing = true;
      seq._next = ctx.currentTime + 0.06;
      restoreOut(ctx.currentTime + 0.02);
      seq._events.length = 0;
      if (!seq._timer) seq._timer = setInterval(tick, seq._interval);
      emit('play', { step: seq._step });
      tick();
      return true;
    };
    function panicAll() { for (var n in seq.tracks) if (seq.tracks.hasOwnProperty(n) && seq.tracks[n].inst.panic) seq.tracks[n].inst.panic(); }
    // put every instrument's output gain back to its level from time t. A panic fades the output to silence and sets it
    // back 50 ms later; Chromium does not apply that last event when the gain node has gone idle in between (its voices
    // were cut at +30 ms), so the gain stayed near zero until the next level write: seconds of silence after Pause then
    // Play (C1, 9 December; reproduced in log-D1). A setTarget written after the panic is applied when the node wakes.
    function restoreOut(t) {
      for (var n in seq.tracks) if (seq.tracks.hasOwnProperty(n)) {
        var inst = seq.tracks[n].inst, g = inst && inst.out && inst.out.gain, lv = inst && inst.params ? inst.params.level : null;
        if (g && typeof lv === 'number') { K.cancel(g, t); K.target(g, lv, t, 0.003); }
      }
    }
    seq.pause = function () { if (!seq.playing) return; seq.playing = false; seq._events.length = 0; panicAll(); emit('stop', { step: seq._step }); };
    seq.stop = function () {
      var sec = seq.sectionAt(Math.floor(seq._step / STEPS));
      seq.pause();
      seq._step = sec ? sec.start * STEPS : 0;
      seq.chase(seq._step);
      emit('step', { type: 'step', step: 0, bar: Math.floor(seq._step / STEPS), section: sec ? sec.index : 0, time: live ? ctx.currentTime : 0 });
    };
    seq.rewind = function () { seq.pause(); seq._step = 0; seq.chase(0); };
    seq.toggle = function () { if (seq.playing) seq.pause(); else seq.play(); return seq.playing; };
    seq.jump = function (ref) {
      var sec = typeof ref === 'number' && ref >= seq.sections.length ? seq.sectionAt(ref) : seq.section(ref);
      if (!sec) return false;
      if (seq.playing) { panicAll(); restoreOut(ctx.currentTime + 0.025); seq._events.length = 0; seq._next = ctx.currentTime + 0.05; }
      seq._step = sec.start * STEPS;
      seq.chase(seq._step, seq.playing ? seq._next : null);
      return true;
    };
    seq.loop = function (ref) { seq.loopSection = (ref == null) ? null : (seq.section(ref) ? seq.section(ref).name : null); return seq.loopSection; };
    seq.dispose = function () {
      seq.pause();
      if (seq._timer) { clearInterval(seq._timer); seq._timer = null; }
      var n;
      for (n in seq.tracks) if (seq.tracks.hasOwnProperty(n)) { var tr = seq.tracks[n]; tr.inst.dispose(); tr.chain.dispose(); tr.sc.dispose(); tr.channel.dispose(); for (var g in tr.sendGains) if (tr.sendGains.hasOwnProperty(g)) disc(tr.sendGains[g]); }
      for (n in seq.sends) if (seq.sends.hasOwnProperty(n)) seq.sends[n].dispose();
      seq.master.dispose(); disc(seq.out); disc(seq.analyser);
    };
    seq.describe = function () {
      var out = { bpm: seq._bpm, swing: seq._swing, totalBars: seq.totalBars, seconds: seq.totalBars * seq.barSec(), tracks: seq.order.slice(), sends: seq.sendOrder.slice(), sections: [] };
      for (var i = 0; i < seq.sections.length; i++) out.sections.push({ name: seq.sections[i].name, start: seq.sections[i].start, bars: seq.sections[i].bars });
      return out;
    };
    seq.hits = function () { var o = {}; for (var k in seq._hitCount) if (seq._hitCount.hasOwnProperty(k)) o[k] = seq._hitCount[k]; return o; };
    return seq;
  }

  // ---------------------------------------------------------- offline rendering
  // buildFn(seq) adds sends/tracks/arrangement. opts: {sampleRate, from (bar), to (bar), tail (s), chunked, onProgress(fraction)}
  // A render from mid-song starts from the arrangement's state there (seq.chase). Steps are scheduled two bars ahead of
  // the render position through OfflineAudioContext.suspend, so finished voices leave the graph (rendering the whole
  // range up front kept every voice connected: about quadratic in the length). chunked: false, or a context without
  // suspend, schedules everything up front as before.
  // Deterministic renders (Pressing Crew, V1): voices disconnect their nodes in onended handlers on the main thread,
  // which run while the offline renderer keeps going, so a node still ringing was cut at a moment that changed from one
  // render to the next (measured: up to 1e-5 per instrument, 4e-4 on the mix). While a render runs, disconnect() on its
  // own nodes is queued and applied at the next suspend (a bar boundary), the same point in every render.
  // opts.deterministic === false keeps the old behaviour. Nodes of other contexts are not affected.
  var deferring = [], rawDisconnect = null;
  function deferDisconnects(octx) {
    var AN = root.AudioNode && root.AudioNode.prototype;
    if (!AN || typeof AN.disconnect !== 'function') return null;
    var job = { ctx: octx, queue: [] };
    if (!deferring.length) {
      rawDisconnect = AN.disconnect;
      AN.disconnect = function () {
        for (var i = 0; i < deferring.length; i++) if (deferring[i].ctx === this.context && deferring[i].live) { deferring[i].queue.push([this, arguments]); return undefined; }
        return rawDisconnect.apply(this, arguments);
      };
    }
    deferring.push(job);
    job.flush = function () { var q = job.queue; job.queue = []; for (var i = 0; i < q.length; i++) { try { rawDisconnect.apply(q[i][0], q[i][1]); } catch (e) {} } };
    job.end = function () {
      var i = deferring.indexOf(job); if (i >= 0) deferring.splice(i, 1);
      job.queue = [];
      if (!deferring.length && rawDisconnect) { AN.disconnect = rawDisconnect; rawDisconnect = null; }
    };
    return job;
  }
  function render(buildFn, opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      try {
        var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
        if (!OAC) { reject(new Error('OfflineAudioContext unavailable')); return; }
        var dry = create(null, { seed: opts.seed });       // opts.seed: seq.seed while the tracks are built (instrument seeds)
        buildFn(dry);
        var from = opts.from | 0, to = opts.to == null ? dry.totalBars : Math.min(opts.to, dry.totalBars);
        if (to <= from) { reject(new Error('empty range')); return; }
        var sr = opts.sampleRate || 44100, seconds = (to - from) * dry.barSec() + (opts.tail == null ? 2.5 : opts.tail) + 0.1;
        var octx = new OAC(2, Math.ceil(sr * seconds), sr);
        // worklet modules (worklets.js) must have resolved on this context before instruments are built on it
        var WL = root.Worklets, go = function () { try { build(); } catch (e) { reject(e); } };
        // then the recorded voices the tracks use (assets.js: sampled 909, 909 ROMs; or Sampled909 alone), so a render
        // is complete from its first hit; skipped when neither module is loaded or the tracks use none (G1, after K1)
        var AS = root.Assets, S9 = root.Sampled909, g0 = go;
        if (AS && typeof AS.ready === 'function') go = function () { Promise.resolve(AS.ready(octx, dry)).then(g0, g0); };
        else if (S9 && typeof S9.load === 'function' && S9.typesIn(dry).length) go = function () { S9.load(octx, { types: S9.typesIn(dry) }).then(g0, g0); };
        if (WL && typeof WL.load === 'function') WL.load(octx).then(go, go); else go();
      } catch (e) { reject(e); }
      function build() {
        var dj = opts.deterministic === false ? null : deferDisconnects(octx);
        var seq = create(octx, { bpm: dry.bpm, swing: dry.swing, seed: opts.seed });
        buildFn(seq);
        var t0 = 0.05, a = from * STEPS, b = to * STEPS, sd = seq.stepSec(), chunk = seq.barSec();
        if (from > 0) seq.chase(a, t0);
        if (typeof octx.suspend !== 'function' || opts.chunked === false || to - from <= 2) seq.scheduleAll(from, to, t0);
        else {
          var next = a, tNext = t0;                       // the same time accumulation as scheduleAll
          var ahead = function (until) {
            while (next < b && tNext < until) {
              if (!seq.scheduleStep(next, tNext, true)) { next = b; break; }
              next++; tNext += sd;
            }
          };
          ahead(t0 + 2 * chunk);
          for (var k = 1; k <= to - from - 2 && k * chunk < seconds - 0.01; k++) {
            (function (k) {
              octx.suspend(k * chunk).then(function () {
                if (dj) dj.flush();
                ahead(t0 + (k + 2) * chunk);
                if (typeof opts.onProgress === 'function') { try { opts.onProgress(Math.min(1, k * chunk / seconds)); } catch (e) {} }
                octx.resume();
              },
                                           function () { ahead(Infinity); });
            })(k);
          }
        }
        if (dj) dj.live = true;                             // from here on, disconnects on this context wait for a suspend
        var p = octx.startRendering();
        var done = function (v) { if (dj) dj.end(); resolve(v); }, fail = function (e) { if (dj) dj.end(); reject(e); };
        if (p && p.then) p.then(done, fail);
        else { octx.oncomplete = function (e) { done(e.renderedBuffer); }; }
      }
    });
  }

  root.Sequencer = { create: create, render: render, wav: wav, rng: rng, parsePattern: parsePattern, parseMelody: parseMelody,
                     parseVariant: SD ? SD.parseVariant : null, STEPS: STEPS };
})();
