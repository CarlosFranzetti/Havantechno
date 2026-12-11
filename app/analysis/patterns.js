/* ReCut analysis - patterns.js (M1, Import team, Studio Crew)
 * Global `Analysis.patterns`: what the readers found -> SongDoc track definitions, and a type-1 standard MIDI file.
 *
 *   Analysis.patterns.drumTracks(drums, o) -> [track]       drums: Analysis.drumSteps.read(...) result
 *     o.kit 'tr909' (default) | 'tr808': voices from Analysis.drumSteps.VOICES; o.fold (default true): Importer.fold to the
 *     shortest repeat; o.variant (default 'A'); o.prefix (default ''). One drum track per piece that has hits.
 *   Analysis.patterns.melodyTrack(notes, o) -> track         notes: Analysis.pitch.notes(...) or Importer.notes(...) result
 *     o.inst (default 'tb303'), o.name (default 'bass'). Cells keep note, len, slide, acc, vel (SongDoc's own fields).
 *   Analysis.patterns.chordTrack(chords, o) -> track         chords: Analysis.chords.read(...) result
 *     o.inst (default 'juno'), o.name (default 'chords'). Cells carry notes (the chord) and note (its lowest note).
 *   Analysis.patterns.toMidi(tracks, o) -> Uint8Array       a type-1 SMF: track 0 tempo, 4/4 and name; one track a track
 *     o.bpm (required), o.ppq (default 480), o.swing (0..1, the sequencer's: odd 16ths late by swing * step * 0.33),
 *     o.name. Drum tracks go on channel 10 with General MIDI note numbers (by piece, else by the voice's name);
 *     melody and chord tracks on channels 1 to 9, 11 to 16. A slide is written as an overlap into the next note (how a
 *     piano roll shows legato); an accent as velocity raised by o.accentVel (default 20).
 *   Each track is {name, inst, kind, gain, gate?, variants: {A: {bars, cells}}, lead?}. lead is the number of bars the
 *   reader started before the grid's bar 1 (a pickup, or bar 1 read late); the caller decides where the track starts.
 *   A folded track holds its shortest repeat (Importer.fold), so lead does not apply to it and is dropped.
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var A = root.Analysis = root.Analysis || {};
  var STEPS = 16;

  function round2(x) { return Math.round(x * 100) / 100; }
  function folded(v, kind, o) {
    var I = root.Importer;
    if (o.fold === false || !I || typeof I.fold !== 'function') return null;
    var f = I.fold(v, { kind: kind, agree: o.agree });
    return f && f.bars && f.bars < v.bars ? { bars: f.bars, cells: f.cells } : null;
  }
  // lead: bars read before the grid's bar 1; when they are empty they are dropped (lead 0)
  function variantOf(cells, bars, kind, o, lead) {
    lead = lead || 0;
    var empty = true; for (var e = 0; e < lead * STEPS; e++) if (cells[e]) { empty = false; break; }
    if (lead && empty && bars > lead) { cells = cells.slice(lead * STEPS); bars -= lead; lead = 0; }
    var v = { bars: bars, cells: cells.slice(0, bars * STEPS) };
    while (v.cells.length < bars * STEPS) v.cells.push(null);
    var f = folded(v, kind, o);
    // a partly filled lead bar (a pickup) can spoil the repeat: fold what follows it, if that repeats
    if (!f && lead && bars > lead + 1) f = folded({ bars: bars - lead, cells: v.cells.slice(lead * STEPS) }, kind, o);
    return { v: f || v, folded: !!f, lead: f ? 0 : lead };
  }

  // ------------------------------------------------------------ drums
  var GM = { kick: 36, snare: 38, chh: 42, ohh: 46, tom: 45, cym: 49, other: 56 };
  function drumTracks(dr, o) {
    o = o || {};
    var kit = o.kit || 'tr909', V = (A.drumSteps && A.drumSteps.VOICES && A.drumSteps.VOICES[kit]) || {}, out = [];
    var pieces = dr.pieces || dr, bars = dr.bars || Math.ceil(((pieces.kick || []).length || STEPS) / STEPS);
    Object.keys(pieces).forEach(function (pc) {
      var cs = pieces[pc] || [], any = false;
      var cells = cs.map(function (c) { if (!c) return null; any = true; var o2 = { vel: round2(c.vel == null ? 0.85 : c.vel) }; if (c.acc) o2.acc = true; return o2; });
      if (!any) return;
      var r = variantOf(cells, bars, 'drum', o, dr.lead), t = { name: (o.prefix || '') + pc, inst: V[pc] || (kit === 'tr808' ? 'bd808' : 'bd909'), kind: 'drum', gain: 0.8, piece: pc, variants: {} };
      t.variants[o.variant || 'A'] = r.v;
      if (r.lead) t.lead = r.lead;
      out.push(t);
    });
    return out;
  }

  // ------------------------------------------------------------ melody and chords
  function melodyTrack(res, o) {
    o = o || {};
    var cells = (res.cells || []).map(function (c) {
      if (!c || typeof c.note !== 'number') return null;
      var o2 = { note: c.note, vel: round2(c.vel == null ? 0.85 : c.vel) };
      if (c.len > 1) o2.len = c.len;
      if (c.slide) o2.slide = true;
      if (c.acc) o2.acc = true;
      return o2;
    });
    var bars = res.bars || Math.max(1, Math.ceil(cells.length / STEPS)), r = variantOf(cells, bars, 'melody', o, res.lead);
    var t = { name: o.name || 'bass', inst: o.inst || 'tb303', kind: 'melody', gain: 0.6, gate: 1, variants: {} };
    t.variants[o.variant || 'A'] = r.v;
    if (r.lead) t.lead = r.lead;
    return t;
  }
  function chordTrack(res, o) {
    o = o || {};
    var cells = (res.cells || []).map(function (c) {
      if (!c || !c.notes || !c.notes.length) return null;
      var o2 = { note: c.notes[0], notes: c.notes.slice(), vel: round2(c.vel == null ? 0.8 : c.vel) };
      if (c.len > 1) o2.len = c.len;
      return o2;
    });
    var bars = res.bars || Math.max(1, Math.ceil(cells.length / STEPS)), r = variantOf(cells, bars, 'melody', o, res.lead);
    var t = { name: o.name || 'chords', inst: o.inst || 'juno', kind: 'melody', gain: 0.4, gate: 1, variants: {} };
    t.variants[o.variant || 'A'] = r.v;
    if (r.lead) t.lead = r.lead;
    return t;
  }

  // ------------------------------------------------------------ standard MIDI file, type 1
  function vlq(n) { var b = [n & 0x7f]; n >>>= 7; while (n > 0) { b.unshift((n & 0x7f) | 0x80); n >>>= 7; } return b; }
  function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
  function text(s) { var b = []; s = String(s || ''); for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); b.push(c < 128 ? c : 63); } return b; }
  function chunk(id, data) { return text(id).concat(u32(data.length), data); }
  function trackBytes(events) {   // events: [{tick, order, bytes}] -> MTrk data with end of track
    events.sort(function (a, b) { return a.tick - b.tick || a.order - b.order; });
    var out = [], last = 0;
    events.forEach(function (e) { out = out.concat(vlq(Math.max(0, e.tick - last)), e.bytes); last = Math.max(last, e.tick); });
    return out.concat([0, 0xff, 0x2f, 0]);
  }
  function gmFor(t) {
    if (t.piece && GM[t.piece] != null) return GM[t.piece];
    var n = String(t.inst || t.name || '');
    if (/^bd|kick/.test(n)) return 36; if (/^sd|snare/.test(n)) return 38; if (/^cp|clap/.test(n)) return 39; if (/^rs|rim/.test(n)) return 37;
    if (/^ch|hat_closed|closed/.test(n)) return 42; if (/^oh|hat_open|open/.test(n)) return 46; if (/^lt/.test(n)) return 45; if (/^mt/.test(n)) return 47;
    if (/^ht/.test(n)) return 50; if (/^cr|crash/.test(n)) return 49; if (/^rd|ride/.test(n)) return 51; if (/^cy/.test(n)) return 49; if (/^cb/.test(n)) return 56;
    return 37;
  }
  function toMidi(tracks, o) {
    o = o || {};
    if (!(o.bpm > 0)) throw new Error('Analysis.patterns.toMidi: o.bpm is needed');
    var ppq = o.ppq || 480, tps = ppq / 4, swing = o.swing || 0, accentVel = o.accentVel == null ? 20 : o.accentVel;
    function tickOf(k) { return Math.round(k * tps + (k % 2 ? swing * 0.33 * tps : 0)); }
    var us = Math.round(60000000 / o.bpm), files = [];
    var t0 = [{ tick: 0, order: 0, bytes: [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] },
              { tick: 0, order: 1, bytes: [0xff, 0x58, 4, 4, 2, 24, 8] }];
    if (o.name) { var nm = text(o.name); t0.push({ tick: 0, order: 2, bytes: [0xff, 0x03].concat(vlq(nm.length), nm) }); }
    files.push(chunk('MTrk', trackBytes(t0)));
    var chan = 0;
    tracks.forEach(function (t) {
      var v = t.variants && (t.variants[o.variant || 'A'] || t.variants[Object.keys(t.variants)[0]]);
      if (!v) return;
      var drum = t.kind === 'drum', ch = drum ? 9 : chan, ev = [], nm2 = text(t.name || t.inst || 'track');
      if (!drum) { chan++; if (chan === 9) chan++; if (chan > 15) chan = 0; }
      ev.push({ tick: 0, order: 0, bytes: [0xff, 0x03].concat(vlq(nm2.length), nm2) });
      var cells = v.cells || [], reps = o.bars ? Math.max(1, Math.ceil(o.bars / v.bars)) : 1, n = cells.length;
      for (var r = 0; r < reps; r++) for (var k = 0; k < n; k++) {
        var c = cells[k]; if (!c) continue;
        var step = r * n + k, on = tickOf(step), vel = Math.max(1, Math.min(127, Math.round((c.vel == null ? 0.85 : c.vel) * 110) + (c.acc ? accentVel : 0)));
        var notes = drum ? [gmFor(t)] : (c.notes && c.notes.length ? c.notes : [c.note]);
        var len = drum ? 1 : (c.len || 1), off = tickOf(step + len) - (drum ? Math.round(tps / 2) : 1);
        if (!drum && c.slide) off = tickOf(step + len) + Math.round(tps / 4);   // overlap into the next note: legato
        if (!drum && !c.slide) off = Math.max(on + 1, Math.round(on + (tickOf(step + len) - on) * 0.95));
        notes.forEach(function (mn) {
          mn = Math.max(0, Math.min(127, mn | 0));
          ev.push({ tick: on, order: 2, bytes: [0x90 | ch, mn, vel] });
          ev.push({ tick: Math.max(on + 1, off), order: 1, bytes: [0x80 | ch, mn, 0] });
        });
      }
      files.push(chunk('MTrk', trackBytes(ev)));
    });
    var head = chunk('MThd', [0, 1].concat([(files.length >> 8) & 255, files.length & 255], [(ppq >> 8) & 255, ppq & 255]));
    var all = head; files.forEach(function (f) { all = all.concat(f); });
    return new Uint8Array(all);
  }

  // a minimal reader for the files toMidi writes (for checks): -> {format, ppq, tracks: [{name, notes: [{tick, ch, midi, vel, dur}], tempo?}]}
  function readMidi(bytes) {
    var p = 0, b = bytes;
    function rd(n) { var v = 0; for (var i = 0; i < n; i++) v = v * 256 + b[p++]; return v; }
    function id() { var s = ''; for (var i = 0; i < 4; i++) s += String.fromCharCode(b[p++]); return s; }
    function vl() { var v = 0, c; do { c = b[p++]; v = v * 128 + (c & 0x7f); } while (c & 0x80); return v; }
    if (id() !== 'MThd') throw new Error('not a MIDI file');
    rd(4); var format = rd(2), ntr = rd(2), ppq = rd(2), tracks = [];
    for (var t = 0; t < ntr; t++) {
      if (id() !== 'MTrk') throw new Error('bad track chunk');
      var len = rd(4), end = p + len, tick = 0, run = 0, tr = { name: '', notes: [] }, open = {};
      while (p < end) {
        tick += vl(); var st = b[p];
        if (st & 0x80) p++; else st = run;
        if (st === 0xff) { var ty = b[p++], l = vl(), data = Array.prototype.slice.call(b, p, p + l); p += l; if (ty === 3) tr.name = String.fromCharCode.apply(null, data); if (ty === 0x51) tr.tempo = data[0] * 65536 + data[1] * 256 + data[2]; continue; }
        run = st; var hi = st & 0xf0, ch = st & 15;
        if (hi === 0x90 || hi === 0x80) { var mn = b[p++], vv = b[p++], key = ch + ':' + mn;
          if (hi === 0x90 && vv > 0) { (open[key] = open[key] || []).push({ tick: tick, ch: ch, midi: mn, vel: vv }); }
          else if (open[key] && open[key].length) { var nt = open[key].shift(); nt.dur = tick - nt.tick; tr.notes.push(nt); } }
        else if (hi === 0xc0 || hi === 0xd0) p += 1; else p += 2;
      }
      tr.notes.sort(function (x, y) { return x.tick - y.tick || x.midi - y.midi; });
      tracks.push(tr); p = end;
    }
    return { format: format, ppq: ppq, tracks: tracks };
  }

  A.patterns = { drumTracks: drumTracks, melodyTrack: melodyTrack, chordTrack: chordTrack, toMidi: toMidi, readMidi: readMidi, GM: GM };
})();
