/* ReCut app engine - songdoc.js
 * Global `SongDoc`: the song as one editable, saveable document, with a record per step.
 *
 *   var doc = SongDoc.fromLegacy(Song.GUIDANCE);      // strings -> cells
 *   var json = SongDoc.save(doc); var doc2 = SongDoc.load(json);
 *   var ed = SongDoc.createEditor(doc); ed.setStepInSection('mainB', 'bass', 2, {vel: 0.6, locks: {cutoff: 900}}); ed.undo();
 *
 * A variant is {bars, cells}: cells has bars*16 entries, each null (rest) or a sparse step record
 *   {vel, acc, len, nudge, note, prob, cond, rep, locks, slide}
 * vel 0..1 (default 0.85), acc accent flag, len gate in steps (default: the track gate; melodies: the note length),
 * nudge in steps (-0.5..0.5), note midi (default: the track note / the chord), prob 0..1 (default 1),
 * cond 'a:b' or '!a:b' (play on bar a of every b bars of the section), rep retriggers in the step (default 1),
 * locks {param: value} for this voice only.
 * The old string forms ('x.Xo' patterns, 'C4 - D4 .' melody tokens) parse to cells and format back whenever every
 * cell is plain, so song.js stays readable.
 * Samples (wave 2): doc.audio = {bufferId: {name, src, duration, sampleRate, channels}} holds references to audio
 * files, never their bytes; a track with type 'sampler' (inst 'sampler') plays params.buffer. ed.addTrack / removeTrack.
 * Programs (batch 1): doc.programs = {id: {name, kind, source, global, regions}}, a sampler plays params.program;
 * audio entries may carry meta (file header) and analysis (pitch). ed.addProgram / removeProgram / setProgram /
 * setRegion / addRegions / removeRegion.
 * Import (Dubplate Crew): doc.reference = {audio, gain, offset} (an audio id, linear gain, seconds of the reference at
 * bar 1 beat 1) and doc.analysis (the import's report, plain JSON) ride along; removeTrack clears an element's track.
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var K = root.Kit;
  var STEPS = 16;
  var VEL = { x: 0.85, X: 1.0, o: 0.5 };
  var LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function emptyVariant(bars) {
    var v = { bars: Math.max(1, bars | 0), cells: [] };
    for (var i = 0; i < v.bars * STEPS; i++) v.cells.push(null);
    return v;
  }

  // ------------------------------------------------------------ parsing
  // 'x...x...' | ['x...', '....'] -> variant. x 0.85, X 1.0 + accent, o 0.5, . rest. Padded to 16 per bar.
  function parsePattern(p) {
    var bars = isArr(p) ? p : [p], v = emptyVariant(bars.length), b, i;
    for (b = 0; b < bars.length; b++) {
      var s = String(bars[b] || '').replace(/\s+/g, '');
      for (i = 0; i < STEPS; i++) {
        var c = s.charAt(i);
        if (!has(VEL, c)) continue;
        var cell = { vel: VEL[c] };
        if (c === 'X') cell.acc = true;
        v.cells[b * STEPS + i] = cell;
      }
    }
    return v;
  }
  // melody token lines (8 or 16 per bar, '-' sustain, '.' rest, 'C#5!' loud) -> variant with note and len per cell.
  // Same reading as the archived engine: a loud note is vel 1 with no accent flag.
  function parseMelody(lines) {
    var bars = isArr(lines) ? lines : [lines], v = emptyVariant(bars.length), last = null, b, i;
    for (b = 0; b < bars.length; b++) {
      var tk = String(bars[b] || '').trim().split(/\s+/), per = tk.length <= 8 ? 2 : 1;
      for (i = 0; i < tk.length && i * per < STEPS; i++) {
        var tok = tk[i], st = b * STEPS + i * per;
        if (tok === '-') { if (last) last.len += per; continue; }
        last = null;
        if (!tok || tok === '.') continue;
        var loud = /!$/.test(tok), m = K.ntom(tok.replace(/!$/, ''));
        if (m == null) continue;
        last = { note: m, len: per, vel: loud ? 1 : 0.85 };
        v.cells[st] = last;
      }
    }
    return v;
  }
  function normalizeCell(c) {
    if (!c || typeof c !== 'object') return null;
    var o = {}, k, any = false;
    for (k in c) if (has(c, k) && c[k] != null) { o[k] = (k === 'locks') ? clone(c[k]) : c[k]; any = true; }
    return any ? o : null;
  }
  // a variant's timing (Operator Crew, B2's request): steps (1..cells.length, the loop length in steps) and div (12 or 16
  // steps per bar; 12 is three steps a beat, the triplet setting). Both optional: absent, or equal to the default
  // (steps = cells.length, div 16), the field is dropped and the variant plays exactly as before. Copies valid fields
  // of src onto v, and returns v.
  var DIVS = { 12: 1, 16: 1 };
  function timing(v, src) {
    delete v.steps; delete v.div;
    var st = src && src.steps, dv = src && src.div;
    if (typeof st === 'number' && st === Math.floor(st) && st >= 1 && st < v.cells.length) v.steps = st;
    if (typeof dv === 'number' && DIVS[dv] && dv !== STEPS) v.div = dv;
    return v;
  }
  function hasTiming(v) { return !!v && (v.steps != null || v.div != null); }
  // anything -> variant: a string or string array (pattern, or melody when kind is 'melody'), or {bars, cells}.
  function parseVariant(src, kind) {
    if (src && typeof src === 'object' && !isArr(src) && src.cells) {
      var n = src.bars ? (src.bars | 0) : Math.ceil(src.cells.length / STEPS), v = emptyVariant(n);
      for (var i = 0; i < v.cells.length; i++) v.cells[i] = normalizeCell(src.cells[i]);
      if (src.from) v.from = src.from;
      timing(v, src);
      return v;
    }
    return kind === 'melody' ? parseMelody(src) : parsePattern(src);
  }

  // ------------------------------------------------------------ formatting
  var PLAIN_KEYS = { vel: 1, acc: 1 };
  function isPlainPatternCell(c) {
    if (c == null) return true;
    for (var k in c) if (has(c, k) && !PLAIN_KEYS[k]) return false;
    var vel = c.vel == null ? 0.85 : c.vel;
    if (vel !== 0.5 && vel !== 0.85 && vel !== 1) return false;
    return !!c.acc === (vel === 1);
  }
  function isPlainMelodyCell(c) {
    if (c == null) return true;
    for (var k in c) if (has(c, k) && k !== 'vel' && k !== 'note' && k !== 'len') return false;
    if (typeof c.note !== 'number') return false;
    var vel = c.vel == null ? 0.85 : c.vel;
    if (vel !== 0.85 && vel !== 1) return false;
    var len = c.len == null ? 1 : c.len;
    return len >= 1 && len === Math.floor(len);
  }
  function compact(v) {
    var out = { bars: v.bars, cells: [] };
    for (var i = 0; i < v.cells.length; i++) out.cells.push(normalizeCell(v.cells[i]));
    if (v.from) out.from = v.from;
    if (v.steps != null) out.steps = v.steps;
    if (v.div != null) out.div = v.div;
    return out;
  }
  // variant -> readable string(s) when plain, else the {bars, cells} object.
  function formatVariant(v, kind) {
    var i, b, plain = !hasTiming(v), lines = [];
    if (kind === 'melody') {
      for (i = 0; i < v.cells.length && plain; i++) plain = isPlainMelodyCell(v.cells[i]);
      if (!plain) return compact(v);
      for (b = 0; b < v.bars; b++) {
        var toks = [], hold = 0;
        for (i = 0; i < STEPS; i++) {
          var c = v.cells[b * STEPS + i];
          if (c) { toks.push(K.mton(c.note) + (c.vel === 1 ? '!' : '')); hold = (c.len == null ? 1 : c.len) - 1; }
          else if (hold > 0) { toks.push('-'); hold--; }
          else toks.push('.');
        }
        lines.push(toks.join(' '));
      }
    } else {
      for (i = 0; i < v.cells.length && plain; i++) plain = isPlainPatternCell(v.cells[i]);
      if (!plain) return compact(v);
      for (b = 0; b < v.bars; b++) {
        var s = '';
        for (i = 0; i < STEPS; i++) {
          var cc = v.cells[b * STEPS + i], vel = cc ? (cc.vel == null ? 0.85 : cc.vel) : null;
          s += vel == null ? '.' : vel === 1 ? 'X' : vel === 0.5 ? 'o' : 'x';
        }
        lines.push(s);
      }
    }
    return lines.length === 1 ? lines[0] : lines;
  }

  // ------------------------------------------------------------ documents
  // a sampler track: type 'sampler' and inst 'sampler' (either one marks it), params.buffer = an id of doc.audio
  function isSampler(t) { return !!t && (t.type === 'sampler' || t.inst === 'sampler'); }
  function normSampler(t) {
    if (!isSampler(t)) return t;
    t.type = 'sampler'; t.inst = 'sampler';
    t.params = t.params || {};
    if (t.params.buffer == null) t.params.buffer = '';
    else t.params.buffer = String(t.params.buffer);
    return t;
  }
  // an audio track (Pressing Crew, V1): type 'audio' and inst 'audio' (either marks it), clips [{audio, bar, offset,
  // length, gain}]: audio a doc.audio id, bar 0-based (fractions allowed), offset and length in seconds of the file
  // (length 0 = to the end of the file), gain linear. A clip without an audio id is dropped. No variants are played.
  function isAudioTrack(t) { return !!t && (t.type === 'audio' || t.inst === 'audio'); }
  function fin(v, d) { v = Number(v); return v === v && isFinite(v) ? v : d; }
  function normClip(c) {
    if (!c || typeof c !== 'object' || isArr(c) || c.audio == null || c.audio === '') return null;
    return { audio: String(c.audio), bar: Math.max(0, fin(c.bar, 0)), offset: Math.max(0, fin(c.offset, 0)), length: Math.max(0, fin(c.length, 0)), gain: Math.max(0, fin(c.gain, 1)) };
  }
  function normAudioTrack(t) {
    if (!isAudioTrack(t)) return t;
    t.type = 'audio'; t.inst = 'audio';
    var list = isArr(t.clips) ? t.clips : [], out = [];
    for (var i = 0; i < list.length; i++) { var c = normClip(list[i]); if (c) out.push(c); }
    t.clips = out;
    return t;
  }
  // doc.audio: {bufferId: {name, src, duration, sampleRate, channels}}, references to audio files, never their bytes
  var AUDIO_KEYS = { name: 'string', src: 'string', duration: 'number', sampleRate: 'number', channels: 'number', hash: 'string' };   // hash: 'sha256:<hex>' (bundles)
  function normAudio(a) {
    var out = {}, id, k;
    if (!a || typeof a !== 'object' || isArr(a)) return out;
    for (id in a) if (has(a, id) && a[id] && typeof a[id] === 'object') {
      var e = a[id], o = {};
      for (k in AUDIO_KEYS) if (has(AUDIO_KEYS, k) && typeof e[k] === AUDIO_KEYS[k] && (AUDIO_KEYS[k] !== 'number' || isFinite(e[k]))) o[k] = e[k];
      // file metadata read from the header before decoding, and the pitch analysis (plain JSON objects; batch 1)
      if (e.meta && typeof e.meta === 'object' && !isArr(e.meta)) o.meta = clone(e.meta);
      if (e.analysis && typeof e.analysis === 'object' && !isArr(e.analysis)) o.analysis = clone(e.analysis);
      if (o.name == null) o.name = String(id);
      out[id] = o;
    }
    return out;
  }
  // doc.programs: {id: program} (B1 §6). Structure only here: a program is an object with a regions array (at most
  // 2048 region objects, each with a string `buffer`) and optional name, kind, source, global. Defaults are filled by
  // Programs.normalize (programs.js) in the Host; SongDoc keeps everything else as plain JSON so nothing is lost.
  var MAX_REGIONS = 2048;
  function normRegion(r) {
    if (!r || typeof r !== 'object' || isArr(r)) return null;
    var o = clone(r);
    o.buffer = o.buffer == null ? '' : String(o.buffer);
    return o;
  }
  function normProgram(p, id) {
    if (!p || typeof p !== 'object' || isArr(p)) return null;
    var o = clone(p), regs = isArr(p.regions) ? p.regions : [], i;
    o.name = o.name == null ? String(id) : String(o.name);
    if (o.kind != null) o.kind = String(o.kind);
    if (o.global == null || typeof o.global !== 'object' || isArr(o.global)) o.global = {};
    o.regions = [];
    for (i = 0; i < regs.length && o.regions.length < MAX_REGIONS; i++) { var r = normRegion(regs[i]); if (r) o.regions.push(r); }
    return o;
  }
  function normPrograms(m) {
    var out = {}, id;
    if (!m || typeof m !== 'object' || isArr(m)) return out;
    for (id in m) if (has(m, id)) { var p = normProgram(m[id], id); if (p) out[id] = p; }
    return out;
  }
  // doc.reference = {audio, gain, offset} (Dubplate Crew): the original audio an import or the owner set, for A/B.
  // doc.analysis = the import's report (plain JSON, version 1); kept as it is, dropped when it is not an object.
  function normReference(r) {
    if (!r || typeof r !== 'object' || isArr(r) || r.audio == null || r.audio === '') return null;
    var g = Number(r.gain), o = Number(r.offset);
    return { audio: String(r.audio), gain: g === g && isFinite(g) && g >= 0 ? g : 1, offset: o === o && isFinite(o) ? o : 0 };
  }
  function normExtras(d) {
    if (has(d, 'reference')) { var r = normReference(d.reference); if (r) d.reference = r; else delete d.reference; }
    if (has(d, 'analysis') && (!d.analysis || typeof d.analysis !== 'object' || isArr(d.analysis))) delete d.analysis;
    return d;
  }
  function kindOf(t) {
    if (t.kind) return t.kind;
    if (t.chords) return 'chord';
    if (t.melody) return 'melody';
    if (t.note != null || t.notes) return 'note';
    return 'drum';
  }
  // Song.GUIDANCE-style data -> document (v 1). Patterns and melodies become variants; everything else is copied.
  function fromLegacy(def) {
    var doc = { v: 1, name: def.name || 'song', bpm: def.bpm || 120, swing: def.swing || 0, key: def.key || null,
                progression: (def.progression || []).slice(), sends: clone(def.sends || {}), tracks: [], sections: clone(def.sections || []) };
    for (var i = 0; i < (def.tracks || []).length; i++) doc.tracks.push(trackFromLegacy(def.tracks[i]));
    if (def.audio) doc.audio = normAudio(def.audio);
    if (def.programs) doc.programs = normPrograms(def.programs);
    return doc;
  }
  // one legacy track (patterns / melody strings, or variants) -> a document track
  function trackFromLegacy(t) {
    var tr = {}, k;
    for (k in t) if (has(t, k) && k !== 'patterns' && k !== 'pattern' && k !== 'melody' && k !== 'variants') tr[k] = clone(t[k]);
    tr.kind = kindOf(t);
    tr.variants = {};
    if (t.variants) for (k in t.variants) if (has(t.variants, k)) tr.variants[k] = parseVariant(t.variants[k], tr.kind);
    if (t.patterns) for (k in t.patterns) if (has(t.patterns, k)) tr.variants[k] = parsePattern(t.patterns[k]);
    if (t.pattern) tr.variants.A = parsePattern(t.pattern);
    if (t.melody) {
      if (isArr(t.melody) || typeof t.melody === 'string') tr.variants.A = parseMelody(t.melody);
      else for (k in t.melody) if (has(t.melody, k)) tr.variants[k] = parseMelody(t.melody[k]);
    }
    return normAudioTrack(normSampler(tr));
  }
  // document -> Song.GUIDANCE-style data with readable strings where the variants are plain.
  function toLegacy(doc) {
    var def = { name: doc.name, bpm: doc.bpm, swing: doc.swing, key: doc.key, progression: doc.progression.slice(), sends: clone(doc.sends), tracks: [], sections: clone(doc.sections) };
    for (var i = 0; i < doc.tracks.length; i++) {
      var tr = doc.tracks[i], t = {}, k, out = {};
      for (k in tr) if (has(tr, k) && k !== 'variants') t[k] = clone(tr[k]);
      for (k in tr.variants) if (has(tr.variants, k)) out[k] = formatVariant(tr.variants[k], tr.kind);
      if (tr.kind === 'melody') t.melody = out; else t.patterns = out;
      def.tracks.push(t);
    }
    if (doc.audio) def.audio = normAudio(doc.audio);
    if (doc.programs) def.programs = normPrograms(doc.programs);
    return def;
  }
  function save(doc) {
    var d = clone(doc);
    d.v = 1;
    for (var i = 0; i < d.tracks.length; i++) {
      normSampler(d.tracks[i]); normAudioTrack(d.tracks[i]);
      if (d.tracks[i].muted !== true) delete d.tracks[i].muted;      // the saved mute is true or absent
      for (var k in d.tracks[i].variants) if (has(d.tracks[i].variants, k)) d.tracks[i].variants[k] = compact(d.tracks[i].variants[k]);
    }
    if (d.audio != null) d.audio = normAudio(d.audio);
    if (d.programs != null) d.programs = normPrograms(d.programs);
    normExtras(d);
    return JSON.stringify(d);
  }
  function load(json) {
    var d = typeof json === 'string' ? JSON.parse(json) : clone(json);
    if (d.v !== 1) throw new Error('SongDoc: unsupported version ' + d.v);
    if (!isArr(d.tracks) || !isArr(d.sections)) throw new Error('SongDoc: tracks and sections are required');
    for (var i = 0; i < d.tracks.length; i++) {
      var tr = d.tracks[i], k;
      tr.kind = kindOf(tr);
      var vs = tr.variants || {};
      tr.variants = {};
      for (k in vs) if (has(vs, k)) tr.variants[k] = parseVariant(vs[k], tr.kind);
      normSampler(tr); normAudioTrack(tr);
      if (tr.muted !== true) delete tr.muted;                       // the saved mute is true or absent
    }
    d.progression = d.progression || []; d.sends = d.sends || {};
    if (d.audio != null) d.audio = normAudio(d.audio);
    if (d.programs != null) d.programs = normPrograms(d.programs);
    normExtras(d);
    return d;
  }

  // ------------------------------------------------------------ editing (one write path, undo by snapshot)
  function createEditor(doc) {
    var ed = { doc: doc, _undo: [], _redo: [], limit: 200 };
    function snap() { ed._undo.push(JSON.stringify(ed.doc)); if (ed._undo.length > ed.limit) ed._undo.shift(); ed._redo.length = 0; }
    ed.track = function (name) { for (var i = 0; i < ed.doc.tracks.length; i++) if (ed.doc.tracks[i].name === name) return ed.doc.tracks[i]; return null; };
    ed.section = function (name) { for (var i = 0; i < ed.doc.sections.length; i++) if (ed.doc.sections[i].name === name) return ed.doc.sections[i]; return null; };
    // which sections play this variant of this track
    ed.variantUsage = function (track, variant) {
      var out = [];
      for (var i = 0; i < ed.doc.sections.length; i++) {
        var p = ed.doc.sections[i].play && ed.doc.sections[i].play[track];
        if (p === variant || (p === true && variant === 'A')) out.push(ed.doc.sections[i].name);
      }
      return out;
    };
    ed.setStep = function (track, variant, index, patch) {
      var tr = ed.track(track); if (!tr) return null;
      var v = tr.variants[variant];
      if (!(index >= 0 && index < (v ? v.cells.length : STEPS))) return null;   // refused: no undo entry
      snap();
      if (!v) { v = tr.variants[variant] = emptyVariant(1); }
      if (patch === null) { v.cells[index] = null; return null; }
      var cell = v.cells[index] ? clone(v.cells[index]) : {}, k;
      for (k in patch) if (has(patch, k)) {
        if (patch[k] == null) delete cell[k];
        else if (k === 'locks') { cell.locks = cell.locks || {}; for (var lk in patch.locks) if (has(patch.locks, lk)) { if (patch.locks[lk] == null) delete cell.locks[lk]; else cell.locks[lk] = patch.locks[lk]; } if (!Object.keys(cell.locks).length) delete cell.locks; }
        else cell[k] = patch[k];
      }
      v.cells[index] = normalizeCell(cell);
      return v.cells[index];
    };
    // a variant's timing (B2): patch {steps, div}; a field left out stays, null clears it (back to the default). Refused
    // (no undo entry, returns null) for an unknown track or variant or an invalid value: steps an integer 1..cells.length,
    // div 12 or 16. Returns {steps, div} as stored (null = the default) after one undo step.
    ed.setVariantTiming = function (track, variant, patch) {
      var tr = ed.track(track), v = tr && tr.variants[variant];
      if (!v || !patch || typeof patch !== 'object') return null;
      var want = { steps: v.steps, div: v.div };
      if (has(patch, 'steps')) {
        if (patch.steps == null) want.steps = undefined;
        else if (typeof patch.steps === 'number' && patch.steps === Math.floor(patch.steps) && patch.steps >= 1 && patch.steps <= v.cells.length) want.steps = patch.steps;
        else return null;
      }
      if (has(patch, 'div')) {
        if (patch.div == null) want.div = undefined;
        else if (DIVS[patch.div] && typeof patch.div === 'number') want.div = patch.div;
        else return null;
      }
      snap();
      timing(v, want);
      return { steps: v.steps == null ? null : v.steps, div: v.div == null ? null : v.div };
    };
    ed.forkVariant = function (track, from) {
      var tr = ed.track(track); if (!tr || !tr.variants[from]) return null;
      // a free letter: not a variant of the track, and not named by any section for it (a section may name a missing
      // variant and play A by fallback; a fork with that letter would silently change it)
      var letter = null, named = {};
      for (var s = 0; s < ed.doc.sections.length; s++) { var pl = ed.doc.sections[s].play && ed.doc.sections[s].play[track]; if (typeof pl === 'string') named[pl] = true; }
      for (var i = 0; i < LETTERS.length; i++) if (!has(tr.variants, LETTERS.charAt(i)) && !named[LETTERS.charAt(i)]) { letter = LETTERS.charAt(i); break; }
      if (!letter) return null;
      snap();
      var copy = clone(tr.variants[from]); copy.from = from;
      tr.variants[letter] = copy;
      return letter;
    };
    ed.setPlay = function (section, track, variant) {
      var sec = ed.section(section); if (!sec) return false;
      snap();
      sec.play = sec.play || {};
      if (variant == null) delete sec.play[track]; else sec.play[track] = variant;
      return true;
    };
    // copy-on-write: edit the variant this section plays; fork it first when other sections share it (scope 'section'),
    // or edit it in place for all of them (scope 'all'). Returns {variant, forked}.
    ed.setStepInSection = function (section, track, index, patch, scope) {
      var sec = ed.section(section), tr = ed.track(track); if (!sec || !tr) return null;
      var variant = sec.play && sec.play[track]; if (variant === true) variant = 'A';
      if (!variant) return null;
      var forked = false;
      if (scope !== 'all' && ed.variantUsage(track, variant).length > 1) {
        var letter = ed.forkVariant(track, variant);
        if (!letter) return null;
        ed.setPlay(section, track, letter);
        variant = letter; forked = true;
      }
      ed.setStep(track, variant, index, patch);
      return { variant: variant, forked: forked };
    };
    ed.setSectionParam = function (section, path, value) {
      var sec = ed.section(section); if (!sec) return false;
      snap();
      sec.set = sec.set || {};
      if (value == null) delete sec.set[path]; else sec.set[path] = value;
      return true;
    };
    ed.setProgression = function (section, index, chord) {
      snap();
      var prog = section ? ((ed.section(section) || {}).progression) : ed.doc.progression;
      if (!prog) { var sec = ed.section(section); if (!sec) return false; prog = sec.progression = ed.doc.progression.slice(); }
      prog[index] = chord;
      return true;
    };
    // the saved mute (ruling 11, 10 December): true mutes the track from the start of every play, render and export;
    // false removes the field. Refused (no undo entry) for an unknown track or when nothing changes.
    ed.setMuted = function (track, b) {
      var tr = ed.track(track); if (!tr || (tr.muted === true) === !!b) return false;
      snap(); if (b) tr.muted = true; else delete tr.muted; return true;
    };
    ed.setTrackParam = function (track, key, value) { var tr = ed.track(track); if (!tr) return false; snap(); tr.params = tr.params || {}; tr.params[key] = value; return true; };
    ed.rename = function (name) { snap(); ed.doc.name = String(name); return true; };
    // add a track (legacy strings or variants; a sampler: {name, type: 'sampler', params: {buffer}}) at index (default: the end)
    ed.addTrack = function (def, index) {
      if (!def || !def.name || ed.track(def.name)) return null;
      var t = trackFromLegacy(def);
      snap();
      var n = ed.doc.tracks.length, at = (index == null || index < 0 || index > n) ? n : index | 0;
      ed.doc.tracks.splice(at, 0, t);
      return t;
    };
    // remove a track and every reference to it: section play and fx, duck lists, section set and ramp paths
    // ---- programs (B1 §7.1): each operation is one undo step; refused operations take none
    function prog(id) { return ed.doc.programs && has(ed.doc.programs, id) ? ed.doc.programs[id] : null; }
    function patchInto(obj, patch) { for (var k in patch) if (has(patch, k)) { if (patch[k] == null) delete obj[k]; else obj[k] = clone(patch[k]); } }
    ed.program = function (id) { return prog(id); };
    ed.programUsage = function (id) {
      var out = [];
      for (var i = 0; i < ed.doc.tracks.length; i++) { var t = ed.doc.tracks[i]; if (isSampler(t) && t.params && t.params.program === id) out.push(t.name); }
      return out;
    };
    ed.addProgram = function (id, program) {
      id = String(id || '');
      if (!id || prog(id)) return null;
      var p = normProgram(program, id); if (!p) return null;
      snap();
      ed.doc.programs = ed.doc.programs || {};
      ed.doc.programs[id] = p;
      return id;
    };
    // refused while a track plays it
    ed.removeProgram = function (id) {
      if (!prog(id) || ed.programUsage(id).length) return false;
      snap();
      delete ed.doc.programs[id];
      return true;
    };
    // name, kind, source: replaced; global: merged (a null value removes a key)
    ed.setProgram = function (id, patch) {
      var p = prog(id); if (!p || !patch || typeof patch !== 'object') return false;
      snap();
      for (var k in patch) if (has(patch, k)) {
        if (k === 'regions') continue;
        if (k === 'global' && patch.global && typeof patch.global === 'object') patchInto(p.global, patch.global);
        else if (patch[k] == null) delete p[k];
        else p[k] = k === 'name' ? String(patch[k]) : clone(patch[k]);
      }
      if (!p.name) p.name = String(id);
      return true;
    };
    // merge a patch into one region (a null value removes the field; buffer cannot be removed)
    ed.setRegion = function (id, index, patch) {
      var p = prog(id); if (!p || !(index >= 0 && index < p.regions.length) || !patch || typeof patch !== 'object') return null;
      snap();
      var r = p.regions[index];
      patchInto(r, patch);
      r.buffer = r.buffer == null ? '' : String(r.buffer);
      return r;
    };
    // append regions; returns the index of the first, or -1
    ed.addRegions = function (id, regions) {
      var p = prog(id), list = isArr(regions) ? regions : [regions], add = [], i;
      if (!p) return -1;
      for (i = 0; i < list.length; i++) { var r = normRegion(list[i]); if (r) add.push(r); }
      if (!add.length || p.regions.length + add.length > MAX_REGIONS) return -1;
      snap();
      var first = p.regions.length;
      for (i = 0; i < add.length; i++) p.regions.push(add[i]);
      return first;
    };
    ed.removeRegion = function (id, index) {
      var p = prog(id); if (!p || !(index >= 0 && index < p.regions.length)) return false;
      snap();
      p.regions.splice(index, 1);
      return true;
    };
    ed.removeTrack = function (name) {
      var i, j, idx = -1;
      for (i = 0; i < ed.doc.tracks.length; i++) if (ed.doc.tracks[i].name === name) idx = i;
      if (idx < 0) return false;
      snap();
      ed.doc.tracks.splice(idx, 1);
      var pre = name + '.';
      for (i = 0; i < ed.doc.tracks.length; i++) {
        var dk = ed.doc.tracks[i].duck;
        if (dk) ed.doc.tracks[i].duck = dk.filter(function (x) { return x !== name; });
      }
      for (i = 0; i < ed.doc.sections.length; i++) {
        var s = ed.doc.sections[i], k;
        if (s.play) delete s.play[name];
        if (s.fx) s.fx = s.fx.filter(function (f) { return f.track !== name; });
        if (s.set) for (k in s.set) if (has(s.set, k) && k.indexOf(pre) === 0) delete s.set[k];
        if (s.ramp) { var keep = []; for (j = 0; j < s.ramp.length; j++) if (String(s.ramp[j].param).indexOf(pre) !== 0) keep.push(s.ramp[j]); s.ramp = keep; }
      }
      var an = ed.doc.analysis;                     // an imported element whose track goes keeps its report, no track
      if (an && isArr(an.elements)) for (i = 0; i < an.elements.length; i++) if (an.elements[i] && an.elements[i].track === name) an.elements[i].track = null;
      return true;
    };
    // ---- audio track clips (Pressing Crew, V1): each operation is one undo step; refused ones take none
    function audioTrack(name) { var t = ed.track(name); return isAudioTrack(t) ? t : null; }
    function clipAt(name, index) { var t = audioTrack(name); return t && t.clips && index >= 0 && index < t.clips.length ? t.clips[index] : null; }
    // add a clip {audio, bar, offset, length, gain}; returns its index or -1
    ed.addClip = function (track, clip) {
      var t = audioTrack(track), c = normClip(clip); if (!t || !c) return -1;
      snap();
      t.clips = t.clips || [];
      t.clips.push(c);
      return t.clips.length - 1;
    };
    // move a clip to another bar (0-based, fractions allowed)
    ed.moveClip = function (track, index, bar) {
      var c = clipAt(track, index), b = Number(bar); if (!c || !(b >= 0) || !isFinite(b)) return false;
      snap(); c.bar = b; return true;
    };
    // trim: {offset, length} (seconds of the file) and, for a trim at the left edge, the new {bar}, in one step
    ed.trimClip = function (track, index, patch) {
      var c = clipAt(track, index); if (!c || !patch || typeof patch !== 'object') return false;
      var n = { bar: c.bar, offset: c.offset, length: c.length }, k;
      for (k in n) if (has(patch, k) && patch[k] != null) { var v = Number(patch[k]); if (!(v >= 0) || !isFinite(v)) return false; n[k] = v; }
      snap(); c.bar = n.bar; c.offset = n.offset; c.length = n.length; return true;
    };
    // any clip field (audio, bar, offset, length, gain), validated as on load
    ed.setClip = function (track, index, patch) {
      var c = clipAt(track, index); if (!c || !patch || typeof patch !== 'object') return false;
      var m = {}, k; for (k in c) if (has(c, k)) m[k] = c[k];
      for (k in patch) if (has(patch, k) && has(m, k)) m[k] = patch[k];
      var n = normClip(m); if (!n) return false;
      snap(); for (k in n) if (has(n, k)) c[k] = n[k]; return true;
    };
    ed.removeClip = function (track, index) {
      var t = audioTrack(track); if (!clipAt(track, index)) return false;
      snap(); t.clips.splice(index, 1); return true;
    };
    ed.canUndo = function () { return ed._undo.length > 0; };
    ed.canRedo = function () { return ed._redo.length > 0; };
    ed.undo = function () { if (!ed._undo.length) return false; ed._redo.push(JSON.stringify(ed.doc)); ed.doc = JSON.parse(ed._undo.pop()); return true; };
    ed.redo = function () { if (!ed._redo.length) return false; ed._undo.push(JSON.stringify(ed.doc)); ed.doc = JSON.parse(ed._redo.pop()); return true; };
    return ed;
  }

  // A blank project (Studio Crew D1, the owner's 10 December message: "start with a blank project"): no tracks, one
  // empty 8-bar section, 120 BPM (the common default of DAWs and drum machines; the demo is at 126), no swing, and the
  // demo's two returns (a delay and a reverb) so a send knob on a new track has somewhere to go.
  function blank() {
    return { v: 1, name: 'Untitled', bpm: 120, swing: 0, key: null, progression: [],
      sends: { delay: { type: 'delay', division: '3/16', feedback: 0.35, mix: 1, tone: 2800, hp: 300, pingpong: true },
               reverb: { type: 'reverb', size: 2.0, decay: 0.5, damp: 4500, predelay: 0.015, mix: 1, hp: 220 } },
      tracks: [], sections: [{ name: 'section 1', bars: 8, play: {} }] };
  }
  root.SongDoc = { STEPS: STEPS, TIMING: true, blank: blank, parsePattern: parsePattern, parseMelody: parseMelody, parseVariant: parseVariant, formatVariant: formatVariant,
                   emptyVariant: emptyVariant, fromLegacy: fromLegacy,
                   isSampler: isSampler, isAudioTrack: isAudioTrack, normClip: normClip, normAudio: normAudio, normPrograms: normPrograms, MAX_REGIONS: MAX_REGIONS, toLegacy: toLegacy, save: save, load: load, createEditor: createEditor };
})();
