#!/usr/bin/env node
/* tools/importer-check.js (D1, Dubplate Crew): checks for app/engine/importer.js.
 *
 *   node tools/importer-check.js            Node checks on synthetic audio with known answers (tempo at several tempos and
 *                                           offsets, steps with velocity, notes with len, slide and accent, folding,
 *                                           BS.1770-4 loudness, build). Prints "OK: N checks passed", exit 0, or exit 1.
 *   node tools/importer-check.js --truth    Measurement against the engine's own renders in headless Chromium: drum voices
 *                                           with known 16-step patterns, a tb303 and a modeld line with known notes,
 *                                           accents and slides, and a short multi-track song imported through
 *                                           Project.importTrack with its solo renders as stems. Prints the tempo error and
 *                                           the fraction of steps and notes recovered, writes tools/out/importer-truth/
 *                                           results.json. Exit 0 when it ran (the numbers are measurements, not a pass
 *                                           line), 2 on a harness error.
 *   node tools/importer-check.js --levels   Rulings 17 and 20 where they run, in headless Chromium (about half a minute): a
 *                                           16-bar song of the engine's own (909 kick, clap and hat, a tb303 line, at uneven
 *                                           levels) is rendered, its solo renders are given as drums and bass stems to
 *                                           Project.importTrack, and the rows hold the import's level match (each built track
 *                                           within 1 LU of its own audio or named as clamped, no gain over the fader's 2, the
 *                                           built tracks together under -1 dBFS over the whole song, measured again through
 *                                           host.exportAudio) and the drum reader (Analysis.drumSteps for the three drum tracks;
 *                                           the kick on its four beats). Prints "OK: N checks passed", exit 0; 1 on a failed
 *                                           row; 2 on a harness error. The Node rows cannot reach this: there is no
 *                                           OfflineAudioContext in Node, so the level match skips there.
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http');
var REPO = path.resolve(__dirname, '..');

// ------------------------------------------------------------------ synthetic material (Node)
function rng(s) { return function () { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; }; }
function synthDrums(bpm, off, bars, sr, o) {
  o = o || {};
  var R = rng(o.seed || 3), sd = 15 / bpm, n = Math.round((off + bars * 16 * sd + 0.5) * sr), L = new Float32Array(n), truth = {}, s, i, swing = o.swing || 0;
  function add(t, len, f, g) { var a = Math.round(t * sr); for (i = 0; i < len && a + i < n; i++) L[a + i] += g * f(i / sr); }
  var ph = 0, p = 0, pat = o.pattern || { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.' };
  for (s = 0; s < bars * 16; s++) {
    var t = off + s * sd + ((s % 2) ? swing * sd * 0.33 : 0), k = s % 16;
    if (pat.kick[k] !== '.') { ph = 0; add(t, Math.round(0.25 * sr), function (u) { ph += 2 * Math.PI * (50 + 150 * Math.exp(-u / 0.03)) / sr; return Math.sin(ph) * Math.exp(-u / 0.1); }, pat.kick[k] === 'X' ? 1 : 0.6); truth[s] = (truth[s] || 0) + 1; }
    if (pat.snare[k] !== '.') { add(t, Math.round(0.15 * sr), function (u) { return ((R() * 2 - 1) * 0.6 + 0.4 * Math.sin(2 * Math.PI * 190 * u)) * Math.exp(-u / 0.05); }, 0.6); truth[s] = (truth[s] || 0) + 1; }
    if (pat.hat[k] !== '.') { add(t, Math.round(0.05 * sr), function (u) { var w = R() * 2 - 1, d = w - p; p = w; return d * 0.5 * Math.exp(-u / 0.012); }, pat.hat[k] === 'X' ? 0.5 : 0.25); truth[s] = (truth[s] || 0) + 1; }
  }
  return { L: L, truth: truth };
}
var LINE = [[0, 36, 1, 0, 1], [2, 36, 1, 0, 0], [3, 48, 2, 0, 0], [6, 43, 1, 1, 0], [7, 46, 1, 0, 0], [10, 39, 2, 0, 1], [14, 41, 1, 0, 0]];
function synthLine(bpm, off, bars, sr, glide) {
  var sd = 15 / bpm, n = Math.round((off + bars * 16 * sd + 0.5) * sr), y = new Float32Array(n), ev = [], j = 0, f = 0, tf = 0, ph = 0, amp = 0, env = 0, gateOff = -1;
  for (var b = 0; b < bars; b++) LINE.forEach(function (q) { ev.push({ t: off + (b * 16 + q[0]) * sd, step: b * 16 + q[0], note: q[1], len: q[2], slide: q[3], acc: q[4] }); });
  for (var i = 0; i < n; i++) {
    var t = i / sr;
    while (j < ev.length && ev[j].t <= t) {
      var e = ev[j], pr = ev[j - 1], leg = pr && pr.slide && Math.abs(pr.t + pr.len * sd - e.t) < 1e-6;
      tf = 440 * Math.pow(2, (e.note - 69) / 12); if (!leg) { f = tf; env = e.acc ? 1 : 0.45; }
      gateOff = e.slide ? e.t + e.len * sd + 0.02 : e.t + (e.len - 0.5) * sd; j++;
    }
    f += (tf - f) * (1 - Math.exp(-1 / ((glide || 0.012) * sr)));
    var on = t < gateOff; amp += ((on ? env : 0) - amp) * (1 - Math.exp(-1 / (0.003 * sr))); if (on) env *= Math.exp(-1 / (0.5 * sr));
    ph += f / sr; ph -= Math.floor(ph); y[i] = amp * (2 * ph - 1) * 0.5;
  }
  return { L: y, ev: ev };
}

// a mix cut from inside a track (no fade at either end) and its < 150 Hz band as the analysis makes it
// (Analysis.dsp.band, 4th order, zero phase): a kick on every beat with o.tail s of decay, a saw bass changing note
// every eighth at o.bass, a clap and off-beat hats. o.gap: a 40 ms dropout to digital silence at that time in the band.
// Before 10 December the band's first or last frame (a cut edge, over every bin) set the onset floor and the kick read
// one hit in 8 bars (Studio Crew S1 measured the same on two real mixes: 0 hits in 242 bars, and a recall of 0.43)
function cutMixBand(D, o) {
  var sr = 44100, bpm = 128, sd = 15 / bpm, bars = 8, pre = 0.9, n = Math.round((pre + bars * 16 * sd) * sr), x = new Float32Array(n), R = rng(5), i, s;
  function add(t, len, f, g) { var a = Math.round(t * sr); for (i = 0; i < len && a + i < n; i++) if (a + i >= 0) x[a + i] += g * f(i / sr); }
  var notes = [33, 33, 45, 33, 36, 33, 43, 31], ph2 = 0;
  for (i = 0; i < n; i++) { var t = i / sr, e = Math.floor(t / (2 * sd)), hz = 440 * Math.pow(2, (notes[e % 8] - 69) / 12), u = t - e * 2 * sd; ph2 = (ph2 + hz / sr) % 1; x[i] += o.bass * (2 * ph2 - 1) * Math.min(1, u / 0.004) * (u < 1.9 * sd ? 1 : 0.3); }
  for (s = -4; s < bars * 16 + 4; s++) {
    var t0 = pre + 0.13 + s * sd;
    if (s % 4 === 0) { var ph = 0; add(t0, Math.round(0.5 * sr), function (u) { ph += 2 * Math.PI * (45 + 110 * Math.exp(-u / 0.03)) / sr; return Math.sin(ph) * Math.exp(-u / (o.tail || 0.15)); }, o.kick); }
    if (((s % 8) + 8) % 8 === 4) add(t0, Math.round(0.15 * sr), function (u) { return ((R() * 2 - 1) * 0.6 + 0.4 * Math.sin(2 * Math.PI * 190 * u)) * Math.exp(-u / 0.05); }, 0.5);
    if (((s % 2) + 2) % 2 === 1) add(t0, Math.round(0.04 * sr), function (u) { return (R() * 2 - 1) * Math.exp(-u / 0.01); }, 0.2);
  }
  var b = new Float32Array(D.band(x.subarray(Math.round(pre * sr)), 0, 150, sr, 4));
  if (o.gap) for (i = Math.round(o.gap * sr); i < Math.round((o.gap + 0.04) * sr); i++) b[i] = 0;
  return { data: b, sampleRate: sr };
}

function nodeChecks() {
  vm.runInThisContext(fs.readFileSync(path.join(REPO, 'app', 'engine', 'importer.js'), 'utf8'), { filename: 'importer.js' });
  var I = globalThis.Importer, SR = 44100, passed = 0, failed = [];
  function check(name, ok, info) { if (ok) passed++; else failed.push(name); console.log((ok ? 'pass ' : 'FAIL ') + name + (info ? '  ' + info : '')); }
  // tempo across tempos and offsets (174 is read as 87: a half-tempo reading, reported, not hidden)
  [[120, 0.05], [126, 0.31], [93.5, 0.05], [137, 1.1], [100, 0.0], [128, 2.0]].forEach(function (c) {
    var d = synthDrums(c[0], c[1], 16, SR), t = I.tempo({ data: d.L, sampleRate: SR });
    var offErr = Math.abs(t.offset - c[1]);
    check('tempo ' + c[0] + ' BPM, offset ' + c[1] + ' s', Math.abs(t.bpm - c[0]) < 0.01 && offErr < 0.002, t.bpm + ' BPM, offset ' + t.offset + ' (error ' + Math.round(offErr * 10000) / 10 + ' ms), confidence ' + t.confidence + ', downbeat confidence ' + t.downbeatConfidence);
  });
  var dnb = I.tempo({ data: synthDrums(174, 0.05, 16, SR, { pattern: { kick: 'x.........x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' } }).L, sampleRate: SR });
  check('a 174 BPM break reads 174 or 87 (a half-tempo reading is a known octave ambiguity)', dnb.bpm === 174 || dnb.bpm === 87, dnb.bpm + ' BPM');
  // swing: odd sixteenths late by swing * step * 0.33 (the engine's swing)
  var sw = synthDrums(124, 0.05, 8, SR, { swing: 0.6, pattern: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx' } }), ts = I.tempo({ data: sw.L, sampleRate: SR });
  var ss = I.steps({ data: sw.L, sampleRate: SR }, { bpm: ts.bpm, offset: ts.offset, bars: 8 }), got = ss.cells.filter(Boolean).length;
  check('swing 0.6: tempo and every hat step', ts.bpm === 124 && got === 128, ts.bpm + ' BPM, ' + got + ' of 128 steps');
  // steps with accents
  var ac = synthDrums(125, 0.05, 8, SR, { pattern: { kick: 'X..x..X...x.x...', snare: '....x.......x..x', hat: 'X.x.X.x.X.x.X.x.' } }), tp = I.tempo({ data: ac.L, sampleRate: SR });
  var sa = I.steps({ data: ac.L, sampleRate: SR }, { bpm: tp.bpm, offset: tp.offset, bars: 8 }), hit = 0, extra = 0;
  sa.cells.forEach(function (c, i) { if (c && ac.truth[i]) hit++; else if (c) extra++; });
  check('steps of a syncopated loop', hit === Object.keys(ac.truth).length && extra === 0, hit + ' of ' + Object.keys(ac.truth).length + ', ' + extra + ' extra (tempo ' + tp.bpm + ')');
  check('velocity: an accented kick reads louder than a plain one', sa.cells[0].vel > sa.cells[3].vel, sa.cells[0].vel + ' > ' + sa.cells[3].vel);
  // notes
  [[0.012, 'fast glide'], [0.025, 'slow glide']].forEach(function (g) {
    var ln = synthLine(128, 0.05, 4, SR, g[0]), nt = I.notes({ data: ln.L, sampleRate: SR }, { bpm: 128, offset: 0.05, bars: 4 }), n = 0, l = 0, s = 0, a = 0;
    ln.ev.forEach(function (e) { var c = nt.cells[e.step]; if (c && c.note === e.note) { n++; if (c.len === e.len) l++; if (!!c.slide === !!e.slide) s++; if (!!c.acc === !!e.acc) a++; } });
    check('notes, ' + g[1], n >= 0.85 * ln.ev.length, n + ' of ' + ln.ev.length + ' notes, len ' + l + ', slide ' + s + ', accent ' + a + ' (of those found)');
  });
  // loudness
  var sine = new Float32Array(SR * 2); for (var i = 0; i < sine.length; i++) sine[i] = 0.1 * Math.sin(2 * Math.PI * 997 * i / SR);
  check('BS.1770-4: 997 Hz at -20 dBFS on two channels reads -20.00 LUFS', I.loudness({ L: sine, R: sine, sr: SR }).lufs === -20);
  var quiet = new Float32Array(SR * 4); for (i = 0; i < SR * 2; i++) quiet[i] = sine[i];
  var lq = I.loudness({ L: quiet, R: quiet, sr: SR }).lufs;
  check('BS.1770-4: two seconds of silence are gated out (blocks across the edge still count)', Math.abs(lq + 20.34) <= 0.02, lq + ' LUFS (17 full blocks and 3 part blocks above the relative gate: -20.34 by hand)');
  var s48 = new Float32Array(48000 * 2); for (i = 0; i < s48.length; i++) s48[i] = 0.1 * Math.sin(2 * Math.PI * 997 * i / 48000);
  check('BS.1770-4 at 48 kHz', Math.abs(I.loudness({ L: s48, R: s48, sr: 48000 }).lufs + 20) <= 0.01);
  // fold
  var v = { bars: 8, cells: [] }; for (i = 0; i < 128; i++) v.cells.push((i % 32 === 0 || i % 32 === 20) ? { vel: 1 } : null);
  var fo = I.fold(v, {});
  check('fold: a two-bar pattern folds to two bars', fo && fo.bars === 2 && fo.cells[0] && fo.cells[20] && !fo.cells[4]);
  v.cells[100] = { vel: 1 }; v.cells[101] = { vel: 1 }; v.cells[102] = { vel: 1 };
  fo = I.fold(v, { agree: 0.95 });
  check('fold: a pattern with a fill does not fold at 95 % agreement', fo === null);
  // the kick band of a mix cut from inside a track (Studio Crew D1, 10 December): kicks on the 32 beats of 8 bars
  vm.runInThisContext(fs.readFileSync(path.join(REPO, 'app', 'analysis', 'dsp.js'), 'utf8'), { filename: 'dsp.js' });
  var DSP = globalThis.Analysis.dsp;
  function beatsFound(o) { var st = I.steps(cutMixBand(DSP, o), { bpm: 128, offset: 0.13, bars: 8 }), on = 0; st.cells.forEach(function (c, k) { if (c && k % 4 === 0) on++; }); return on; }
  [[1, 0.3, 30], [1, 0.6, 30], [0.6, 0.6, 24]].forEach(function (c) {
    var on = beatsFound({ kick: c[0], bass: c[1] });
    check('kick band cut from a mix, kick ' + c[0] + ' over a saw bass at ' + c[1] + ': the kicks are read', on >= c[2], on + ' of 32 beats (at least ' + c[2] + '; the bass notes in the band read as hits too)');
  });
  var onT = beatsFound({ kick: 1, bass: 0.6, tail: 0.5 });
  check('kick band cut from a mix, a kick with a 0.5 s tail over the bass: the kicks are read', onT >= 26, onT + ' of 32 beats (at least 26)');
  var onG = beatsFound({ kick: 1, bass: 0.3, gap: 8.3 });
  check('kick band with a 40 ms dropout inside: one outlier frame does not set the floor', onG >= 30, onG + ' of 32 beats (at least 30)');
  // a drum pattern read from one hit in many bars is not a confident one (it read "high" before 10 December)
  var one = new Float32Array(SR * 16); for (i = 0; i < 0.3 * SR; i++) one[Math.round(2 * SR) + i] = Math.sin(2 * Math.PI * 55 * i / SR) * Math.exp(-i / SR / 0.1);
  var an1 = { version: 1, source: { name: 'x', duration: 16, sampleRate: SR }, bpm: { value: 120, confidence: 1, offset: 0 },
              elements: [{ id: 'k', name: 'mix: kick band', role: 'drums', band: [0, 150], decisions: {}, recreation: { type: 'bd909', confidence: 'high' }, source: { audio: 'k' } }] };
  var t1 = I.build(an1, { buffers: { k: { data: one, sampleRate: SR } } }).tracks[0].analysis.pattern;
  check('build: one hit in 8 bars gives a low pattern confidence, not high', t1.confidence !== 'high' && t1.confidence !== 'medium' && t1.p < 0.2, t1.stats.kept + ' hit, p ' + t1.p + ', ' + t1.confidence);
  // build: element reports -> tracks
  var drums = synthDrums(125, 0.05, 8, SR), line = synthLine(125, 0.05, 8, SR);
  var an = { version: 1, source: { name: 'x', duration: drums.L.length / SR, sampleRate: SR }, bpm: { value: 125, confidence: 0.9, offset: 0.05 },
             elements: [{ id: 'drums-kick', name: 'drums: kick band', stem: 'drums', band: [0, 150], bandKey: 'kick', role: 'drums', decisions: { drumMachine: { value: { machine: 'tr909' }, confidence: 'high', p: 0.9 } }, recreation: { type: 'bd909', params: { decay: 0.5, bogus: 3 }, confidence: 'high' }, source: { audio: 'd' } },
                        { id: 'bass', name: 'bass', stem: 'bass', role: 'bass', decisions: { monoPoly: { value: 'mono', confidence: 'medium', p: 0.75 } }, recreation: { type: 'tb303', params: { wave: 'saw' }, confidence: 'low' }, source: { audio: 'b' } },
                        { id: 'other', name: 'other', stem: 'other', role: 'other', decisions: {}, recreation: null, source: { audio: 'o' } }] };
  var b = I.build(an, { buffers: { 'drums-kick': { data: drums.L, sampleRate: SR }, bass: { data: line.L, sampleRate: SR }, other: { data: line.L, sampleRate: SR } } });
  // the file is 8 bars and a 0.5 s tail (0.26 bar): the section covers the whole file, 9 bars (Studio Crew D1; it was 8)
  check('build: the section covers the whole file, to the bar after its last sample', I.build(an, { buffers: {} }).sections[0].bars === Math.ceil((an.source.duration - 0.05) / (240 / 125)), 'duration ' + an.source.duration + ' s');
  check('build: one track per element and one section playing them', b.tracks.length === 3 && b.sections.length === 1 && b.sections[0].bars === 9 && Object.keys(b.sections[0].play).length === 3, b.tracks.map(function (t) { return t.name + ':' + t.inst; }).join(', '));
  check('build: drum voice with steps, bass with notes, no recreation -> sampler playing the stem', b.tracks[0].kind === 'drum' && b.tracks[1].kind === 'melody' && b.tracks[2].type === 'sampler' && b.tracks[2].analysis.pattern.method === 'stem playback' && b.tracks[2].variants.A.cells[0]);
  check('build: confidences and the analysis decisions ride on the track', b.tracks[0].analysis.recreation.confidence === 'high' && b.tracks[0].analysis.decisions.drumMachine.confidence === 'high' && typeof b.tracks[1].analysis.pattern.p === 'number');
  // M1's readers in Importer.build (Studio Crew D1, 10 December): with app/analysis/grid.js, pitch.js and chords.js
  // loaded, a poly part (juno) is read as chords and a mono line goes through Analysis.pitch; without them, as before
  ['grid', 'pitch', 'chords'].forEach(function (f) { vm.runInThisContext(fs.readFileSync(path.join(REPO, 'app', 'analysis', f + '.js'), 'utf8'), { filename: f + '.js' }); });
  // a poly part: saw chords of three notes, each held for o.per sixteenths (16: one a bar, 8: two a bar) over 8 bars
  var CH = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [57, 60, 64]], csd = 15 / 125, cOff = 0.05;
  function chordPart(per) {
    var n = 8 * 16 / per, cn = Math.round((cOff + 8 * 16 * csd + 0.5) * SR), cx = new Float32Array(cn);
    for (var cb = 0; cb < n; cb++) CH[cb % 4].forEach(function (mn) {
      var hz = 440 * Math.pow(2, (mn - 69) / 12), a0 = Math.round((cOff + cb * per * csd) * SR), len = Math.round((per - 0.5) * csd * SR), ph = 0;
      for (var j = 0; j < len && a0 + j < cn; j++) { ph = (ph + hz / SR) % 1; cx[a0 + j] += 0.15 * (2 * ph - 1) * Math.min(1, j / (0.003 * SR), (len - j) / (0.003 * SR)); }
    });
    return { data: cx, sampleRate: SR, n: n, per: per, seconds: cn / SR };
  }
  function chordBuild(part, band) {
    var an = { version: 1, source: { name: 'x', duration: part.seconds, sampleRate: SR }, bpm: { value: 125, confidence: 0.9, offset: cOff },
               elements: [{ id: 'other', name: 'other', stem: 'other', band: band || undefined, role: 'other', decisions: { monoPoly: { value: 'poly', confidence: 'high', p: 0.9 } }, recreation: { type: 'juno', confidence: 'medium' }, source: { audio: 'o' } },
                          { id: 'bass', name: 'bass', stem: 'bass', role: 'bass', decisions: { monoPoly: { value: 'mono', confidence: 'medium', p: 0.75 } }, recreation: { type: 'tb303', confidence: 'low' }, source: { audio: 'b' } }] };
    return I.build(an, { buffers: { other: { data: part.data, sampleRate: SR }, bass: { data: line.L, sampleRate: SR } } });
  }
  function chordsExact(t, part) {
    var v = t.variants.A, exact = 0, got = [];
    for (var q = 0; q < part.n; q++) { var c0 = v.cells[(q * part.per) % v.cells.length], want = CH[q % 4].slice().sort().join(','), have = c0 && c0.notes ? c0.notes.slice().sort().join(',') : (c0 ? String(c0.note) : '-'); got.push(have); if (have === want) exact++; }
    return { exact: exact, got: got };
  }
  var p16 = chordPart(16), bC = chordBuild(p16), tC = bC.tracks[0], tB = bC.tracks[1], e16 = chordsExact(tC, p16);
  check('build: a stem held as chords (one a bar) is read as chords in held mode', tC.analysis.pattern.method === 'chords' && tC.analysis.pattern.stats.mode === 'held' && e16.exact >= 6, e16.exact + ' of ' + p16.n + ' exact (' + e16.got.join(' | ') + ')');
  var p8 = chordPart(8), b8 = chordBuild(p8), t8 = b8.tracks[0];
  check('build: a stem whose held notes change twice a bar is not chord-like: kept as a line, and said', t8.analysis.pattern.method === 'notes' && t8.analysis.unverified.some(function (u) { return /did not read as chords/.test(u); }),
    t8.analysis.pattern.method + '; ' + t8.analysis.unverified.filter(function (u) { return /chord/.test(u); }).join(' / '));
  var bBand = chordBuild(p8, [150, 5000]), tBand = bBand.tracks[0], eB = chordsExact(tBand, p8);
  check('build: a poly band (not a stem) is read by onsets as before', tBand.analysis.pattern.method === 'chords' && tBand.analysis.pattern.stats.mode === 'onsets' && eB.exact >= 14, eB.exact + ' of ' + p8.n + ' exact');
  check('build: a mono line goes through Analysis.pitch (same notes, slides checked)', tB.analysis.pattern.method === 'notes' && tB.analysis.pattern.stats.reader === 'Analysis.pitch' && tB.variants.A.cells.filter(Boolean).length === b.tracks[1].variants.A.cells.filter(Boolean).length,
    tB.variants.A.cells.filter(Boolean).length + ' notes against ' + b.tracks[1].variants.A.cells.filter(Boolean).length + ' from Importer.notes');
  // M1's grid over the Importer's tempo (Importer.withGrid, M1's four rules; Studio Crew D1, 10 December), on synthetic
  // drums and bass stems: a kick on every beat, claps on 2 and 4, sixteenth hats (o.swing makes the odd ones late), the
  // drums drop to -16 dB for a bar every fourth bar and come back on beat o.jump; the bass holds a note a beat and
  // changes on beat o.change of each bar (o.extra: more changes elsewhere). True bar 1 is o.bar1 beats after the first kick
  function gridDrums(o) {
    var bpm = o.bpm, sd = 15 / bpm, n = Math.round((o.off + o.bars * 16 * sd + 1) * SR), x = new Float32Array(n), R = rng(7), k, i;
    function add(t, len, f, g) { var a0 = Math.round(t * SR); for (i = 0; i < len && a0 + i < n; i++) if (a0 + i >= 0) x[a0 + i] += g * f(i / SR); }
    for (k = 0; k < o.bars * 16; k++) {
      var t = o.off + k * sd + ((k % 2) ? (o.swing || 0) * sd * 0.33 : 0), pos = (((k - o.jump * 4) % 64) + 64) % 64, g = pos >= 48 ? 0.15 : 1;
      if (k % 4 === 0) (function (g) { var ph = 0; add(t, Math.round(0.4 * SR), function (u) { ph += 2 * Math.PI * (45 + 90 * Math.exp(-u / 0.04)) / SR; return g * 0.9 * Math.sin(ph) * Math.exp(-u / 0.12) * Math.min(1, u / 0.002); }, 1); })(g);
      if (k % 16 === 4 || k % 16 === 12) add(t, Math.round(0.3 * SR), function (u) { return 0.4 * (R() * 2 - 1) * Math.exp(-u / 0.06) * Math.min(1, u / 0.004); }, g);
      (function () { var p = 0; add(t, Math.round(0.08 * SR), function (u) { var w = R() * 2 - 1, d = w - p; p = w; return d * 0.25 * Math.exp(-u / 0.02) * Math.min(1, u / 0.002); }, g * (k % 2 ? 0.8 : 1)); })();
    }
    return { data: x, sampleRate: SR };
  }
  function gridBass(o) {
    var beat = 60 / o.bpm, n = Math.round((o.off + o.bars * 4 * beat + 1) * SR), x = new Float32Array(n), NT = [33, 36, 31, 38, 29, 35], cur = 33, c = 0, ph = 0;
    for (var bt = 0; bt < o.bars * 4; bt++) {
      var pos = ((bt - o.bar1) % 4 + 4) % 4;
      if (pos === o.change || (o.extra && o.extra(pos, Math.floor(bt / 4)))) { c++; cur = NT[c % NT.length]; }
      var hz = 440 * Math.pow(2, (cur - 69) / 12), a0 = Math.round((o.off + bt * beat) * SR), len = Math.round(0.9 * beat * SR);
      for (var j = 0; j < len && a0 + j < n; j++) { ph = (ph + hz / SR) % 1; x[a0 + j] += 0.25 * (2 * ph - 1) * Math.min(1, j / (0.01 * SR), (len - j) / (0.01 * SR)); }
    }
    return { data: x, sampleRate: SR };
  }
  var A = globalThis.Analysis;
  function gridCase(o) { var d = gridDrums(o), tp = I.tempo(d), g = A.grid.read(d, { bass: gridBass(o) }); return { tp: tp, g: g, w: I.withGrid(tp, g) }; }
  var gT = { bpm: 127.97, off: 0.0286, bars: 24, jump: 1, bar1: 1, change: 0, extra: function (p, b) { return p === 3 && b % 3 === 0; } }, cT = gridCase(gT), bar1T = gT.off + 60 / gT.bpm;
  check('grid: bar 1 is taken from the grid when it is settled (bass changes and drum jumps agree)', cT.w.barOneSettled === true && Math.abs(cT.w.offset - bar1T) < 0.02 && Math.abs(cT.w.bpm - gT.bpm) < 0.05 && cT.w.swing === 0,
    'bpm ' + cT.w.bpm + ', bar 1 at ' + cT.w.offset + ' s (true ' + bar1T.toFixed(4) + '), settled ' + cT.w.barOneSettled + ', swing ' + cT.w.swing);
  var gL = { bpm: 127.97, off: 0.0286, bars: 24, jump: 0, bar1: 1, change: 2, extra: function (p, b) { return p === 3 && b % 5 !== 0; } }, cL = gridCase(gL), beatL = 60 / cL.w.bpm, dL = (cL.w.offset - cL.tp.offset) / beatL;
  check('grid: bar 1 not settled keeps the Importer\'s bar 1 (on the grid\'s beat) and says why', cL.g.downbeatKnown === false && cL.w.barOneSettled === false && Math.abs(dL - Math.round(dL)) < 0.05 && Math.abs(dL) < 0.5 && cL.w.notes.some(function (w) { return /^bar 1: not settled/.test(w); }),
    'grid offset ' + cL.g.offset + ', Importer ' + cL.tp.offset + ', used ' + cL.w.offset + '; ' + cL.w.notes.join(' / '));
  var gS = { bpm: 122, off: 0.03, bars: 12, jump: 0, bar1: 0, change: 0, swing: 1.0 }, cS = gridCase(gS);
  check('grid: a swing read at 0.85 or more (a full shuffle) on the mix alone is refused: the song stays straight, and the report says a drums stem would settle it', cS.g.swing >= 0.85 && cS.w.swing === 0 && !cS.w.shuffled && cS.w.notes.some(function (w) { return /was not used \(at or over 0\.85 on a reading from the mix alone/.test(w); }),
    'grid swing ' + cS.g.swing + ', used ' + cS.w.swing + '; ' + cS.w.notes.join(' / '));
  // ruling 21: the same reading from a drums stem is kept (Modus: the swing was real), and the report says how much
  var wSD = I.withGrid(cS.tp, cS.g, { from: 'drums' }), sdS = 15 / wSD.bpm;
  check('grid: the same full shuffle read from the drums stem is kept (up to 1.15), and the report says the record reads as shuffled and by how much', wSD.swing === Math.round(cS.g.swing * 100) / 100 && wSD.swing >= 0.85 && wSD.shuffled === true && wSD.grid.used.swing === true &&
    wSD.notes.some(function (w) { return /^the record reads as shuffled: on the drums stem the off-beat sixteenths sit about [0-9.]+ ms late, 0\.3[0-9]? of a sixteenth \(swing /.test(w); }),
    'played ' + (1.0 * 0.33 * sdS * 1000).toFixed(1) + ' ms late; ' + wSD.notes.join(' / '));
  var wOver = I.withGrid({ bpm: 125, offset: 0.1, confidence: 0.8, downbeatConfidence: 0.2 }, { bpm: 125, offset: 0.1, beatKnown: true, downbeatKnown: false, swing: 1.2, why: [] }, { from: 'drums' });
  var wWarn = I.withGrid({ bpm: 125, offset: 0.1, confidence: 0.8, downbeatConfidence: 0.2 }, { bpm: 125, offset: 0.1, beatKnown: true, downbeatKnown: false, swing: 0.9, why: ['swing: the off-beat sixteenths sit near a third of the beat (40 ms late): a full shuffle, or triplet hits read on a straight grid', 'swing: something else the reader warns about'] }, { from: 'drums' });
  check('grid: from the drums stem a swing over 1.15, or one the reader warns about for another reason, is still not used', wOver.swing === 0 && /over 1\.15/.test(wOver.notes.join(' ')) && wWarn.swing === 0 && /the reader warns about it/.test(wWarn.notes.join(' ')), wOver.notes.concat(wWarn.notes).join(' / '));
  var g4 = { bpm: 122, off: 0.03, bars: 12, jump: 0, bar1: 0, change: 0, swing: 0.4 }, c4 = gridCase(g4);
  check('grid: a swing of 0.4 with no warning is used', Math.abs(c4.w.swing - 0.4) <= 0.1, 'grid swing ' + c4.g.swing + ', used ' + c4.w.swing);
  var c0 = I.withGrid({ bpm: 125, offset: 0.1, confidence: 0.8, downbeatConfidence: 0.2 }, { bpm: 131, offset: 0.3, beatKnown: false, downbeatKnown: false, swing: 0.3, why: ['beat phase: two sixteenths read alike as the beat'] });
  check('grid: a grid that has not placed the beat changes nothing (tempo, bar 1, swing)', c0.bpm === 125 && c0.offset === 0.1 && c0.swing === 0 && c0.barOneSettled === false, JSON.stringify([c0.bpm, c0.offset, c0.swing, c0.barOneSettled]));
  // M1's sections in Importer.build (Importer.sectionsFrom, M1's trust rules; Studio Crew D1, 10 December), on a made
  // song: 8 bars of kick and hats, 8 bars of hats and a bass with no kick (a break), 8 bars of kick, hats and the bass,
  // 8 bars as the first; and on a flat loop of the first part for 32 bars
  vm.runInThisContext(fs.readFileSync(path.join(REPO, 'app', 'analysis', 'sections.js'), 'utf8'), { filename: 'sections.js' });
  function madeSong(plan, bpm, off) {
    var sd = 15 / bpm, bars = plan.length, n = Math.round((off + bars * 16 * sd + 1) * SR), dr = new Float32Array(n), bs = new Float32Array(n), R = rng(11), k, i, ph = 0;
    function add(x, t, len, f) { var a0 = Math.round(t * SR); for (i = 0; i < len && a0 + i < n; i++) if (a0 + i >= 0) x[a0 + i] += f(i / SR); }
    for (k = 0; k < bars * 16; k++) {
      var t = off + k * sd, P = plan[Math.floor(k / 16)];
      if (P.kick && k % 4 === 0) (function () { var q = 0; add(dr, t, Math.round(0.3 * SR), function (u) { q += 2 * Math.PI * (45 + 90 * Math.exp(-u / 0.04)) / SR; return 0.9 * Math.sin(q) * Math.exp(-u / 0.12); }); })();
      if (P.hats) (function () { var p0 = 0; add(dr, t, Math.round(0.05 * SR), function (u) { var w = R() * 2 - 1, d = w - p0; p0 = w; return d * 0.2 * Math.exp(-u / 0.015); }); })();
      if (P.bass && k % 2 === 0) { var hz = 55 * Math.pow(2, [0, 0, 7, 3][(k / 2) % 4] / 12); add(bs, t, Math.round(1.8 * sd * SR), function (u) { ph = (ph + hz / SR) % 1; return 0.3 * (2 * ph - 1) * Math.min(1, u / 0.003); }); }
    }
    return { drums: { data: dr, sampleRate: SR }, bass: { data: bs, sampleRate: SR }, seconds: n / SR };
  }
  function planOf(parts) { var pl = []; parts.forEach(function (pt) { for (var j = 0; j < 8; j++) pl.push(pt); }); return pl; }
  var KH = { kick: 1, hats: 1 }, BR = { hats: 1, bass: 1 }, FULL = { kick: 1, hats: 1, bass: 1 };
  function sectionCase(parts) {
    var song = madeSong(planOf(parts), 125, 0.05), g = { bpm: 125, offset: 0.05 };
    var rd = A.sections.read({ stems: { drums: song.drums, bass: song.bass } }, g), sf = I.sectionsFrom(rd, parts.length * 8);
    var an = { version: 1, source: { name: 'x', duration: song.seconds, sampleRate: SR }, bpm: { value: 125, confidence: 0.9, offset: 0.05 },
               elements: [{ id: 'drums-kick', name: 'kick', stem: 'drums', band: [0, 150], role: 'drums', decisions: {}, recreation: { type: 'bd909', confidence: 'medium' }, source: { audio: 'd' } }] };
    var bk = { data: Analysis.dsp.band(song.drums.data, 0, 150, SR, 4), sampleRate: SR };
    return { rd: rd, sf: sf, b: I.build(an, { buffers: { 'drums-kick': bk }, bars: parts.length * 8, spans: sf && !sf.flat ? sf.spans : null }) };
  }
  var Analysis = globalThis.Analysis, sc1 = sectionCase([KH, BR, FULL, KH]);
  var names1 = sc1.b.sections.map(function (x) { return x.name + ':' + x.bars; }), kick1 = sc1.b.tracks[0];
  check('sections: a made song (kick, break, full, kick) gets its sections, boundaries at bars 9, 17 and 25', !sc1.sf.flat && JSON.stringify(sc1.sf.kept.map(function (x) { return x.bar; })) === '[8,16,24]' && sc1.b.sections.length === 4,
    names1.join(' ') + '; kept ' + JSON.stringify(sc1.sf.kept) + '; left ' + JSON.stringify(sc1.sf.left));
  var brk = sc1.b.sections[1];
  check('sections: the break with no kick does not play the kick track; the first and last sections share one variant', !(kick1.name in brk.play) && sc1.b.sections[0].play[kick1.name] && sc1.b.sections[0].play[kick1.name] === sc1.b.sections[3].play[kick1.name],
    sc1.b.sections.map(function (x) { return x.name + '=' + (x.play[kick1.name] || '-'); }).join(' ') + '; variants ' + Object.keys(kick1.variants).join(','));
  var sc2 = sectionCase([KH, KH, KH, KH]);
  check('sections: a flat loop stays one section', sc2.b.sections.length === 1 && sc2.b.sections[0].name === 'import', sc2.b.sections.map(function (x) { return x.name + ':' + x.bars; }).join(' ') + '; flat ' + (sc2.sf && sc2.sf.flat));
  var crowd = I.sectionsFrom({ bars: 48, phase: 0, flat: false, sections: [{ start: 0, label: 'A' }, { start: 8, label: 'B' }, { start: 16, label: 'A2' }, { start: 24, label: 'B2' }, { start: 32, label: 'C' }],
    boundaries: [{ bar: 8, confidence: 0.9 }, { bar: 16, confidence: 0.6 }, { bar: 24, confidence: 0.75 }, { bar: 32, confidence: 0.55 }, { bar: 13, confidence: 0.95 }] }, 48);
  check('sections: a crowded reading keeps only 0.7 or more on the 4-bar grid', crowd.crowded && JSON.stringify(crowd.kept.map(function (x) { return x.bar; })) === '[8,24]', JSON.stringify(crowd.kept.map(function (x) { return x.bar; })) + ' of 5');
  var whyOf = function (sf) { var w = {}; sf.left.forEach(function (x) { w[x.bar] = x.why; }); return w; }, cw = whyOf(crowd);
  var loose = I.sectionsFrom({ bars: 96, phase: 0, flat: false, sections: [{ start: 0, label: 'A' }, { start: 32, label: 'B' }], boundaries: [{ bar: 32, confidence: 0.9 }, { bar: 48, confidence: 0.37 }, { bar: 85, confidence: 0.99 }] }, 96, { downbeatKnown: false });
  var lw = whyOf(loose), note = loose.notes.join(' | ');
  var DOUBT = '; bar 1 is not settled, so the bar lines themselves may be a beat or a bar off and this boundary may be a real one';
  check('sections: each left-out boundary says why in plain words, and one off the 4-bar lines adds the doubt about the bar lines when bar 1 is not settled',
    cw[16] === 'too weak a change for a reading this crowded: under 0.7, with more than one boundary per 12 bars read' && cw[13] === 'not on a 4-bar line' && lw[48] === 'too weak a change to trust: under 0.5' && lw[85] === 'not on a 4-bar line' + DOUBT &&
    note.indexOf('Left out: bar 86 (0.99), not on a 4-bar line; bar 1 is not settled') >= 0 && note.indexOf('Left out: bar 49 (0.37), too weak a change to trust: under 0.5') >= 0, JSON.stringify(cw) + ' ' + JSON.stringify(lw));
  // the reader's 4-bar lines can start off bar 1 (its phrase phase): the reason says where they start, so "bar 193 is
  // not on a 4-bar line" is not read as a mistake (Guidance without stems, 10 December: phase 3)
  var phased = I.sectionsFrom({ bars: 208, phase: 3, flat: false, sections: [{ start: 0, label: 'A' }, { start: 63, label: 'B' }], boundaries: [{ bar: 63, confidence: 1 }, { bar: 192, confidence: 1 }] }, 208, { downbeatKnown: true });
  check('sections: when the reader\'s 4-bar lines do not start at bar 1, a boundary off them says where they start', phased.kept.length === 1 && phased.kept[0].bar === 63 && phased.left.length === 1 && phased.left[0].why === 'not on a 4-bar line (the reader counts its 4-bar lines from bar 4)', JSON.stringify(whyOf(phased)));
  // ruling 20 (Studio Crew D1, 10 December): a drums stem's three tracks take their steps from Analysis.drumSteps, read
  // once on the whole stem (M1's call); without the whole stem, or when the reader fails, Importer.steps on each band
  ['dsp', 'drumsteps'].forEach(function (f) { vm.runInThisContext(fs.readFileSync(path.join(REPO, 'app', 'analysis', f + '.js'), 'utf8'), { filename: f + '.js' }); });
  var AD = globalThis.Analysis, dOff = 0.05, dBars = 8, dr8 = synthDrums(125, dOff, dBars, SR, { seed: 11 }), dDur = dr8.L.length / SR;
  var DB = [['kick', 0, 150, 'bd909'], ['snare', 150, 5000, 'sd909'], ['hats', 6000, SR / 2, 'ch909']];
  function drumAn() {
    return { version: 1, source: { name: 'd', duration: dDur, sampleRate: SR }, bpm: { value: 125, confidence: 0.9, offset: dOff },
             elements: DB.map(function (q) { return { id: 'drums-' + q[0], name: q[0] + ' band', stem: 'drums', band: [q[1], q[2]], bandKey: q[0], role: 'drums', decisions: { drumMachine: { value: '909', confidence: 'high', p: 0.9 } }, recreation: { type: q[3], confidence: 'high' }, source: { audio: 'd' } }; }) };
  }
  var dBufs = {}; DB.forEach(function (q) { dBufs['drums-' + q[0]] = { L: AD.dsp.band(dr8.L, q[1], q[2], SR, 4), R: null, sr: SR }; });
  function stepsOf(t) { var v = t.variants.A, out = []; v.cells.forEach(function (c, i) { if (c) out.push(i % 16); }); return out.filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(function (a, b) { return a - b; }).join(','); }
  function countOf(t) { return t.analysis.pattern.stats.kept; }
  var bW = I.build(drumAn(), { buffers: dBufs, whole: { drums: { L: dr8.L, R: null, sr: SR } }, bars: dBars }), bN = I.build(drumAn(), { buffers: dBufs, bars: dBars });
  // what the reader itself gives for this audio, called the way M1's call says: the import must hold exactly that. How well
  // the reader reads is M1's to score (tools/transcribe-score.js, on the app's own kits); on this made-up kit of sines and
  // noise it reads the kick exactly and names the noise snare partly as an open hat, and the row below does not hide it
  var dDirect = AD.drumSteps.read({ L: dr8.L, R: null, sr: SR }, { bpm: 125, offset: dOff, swing: 0 }, { bars: dBars, fromBarOne: true }), dT = AD.drumSteps.bandTracks(dDirect), dCount = {};
  ['kick', 'snare', 'hats'].forEach(function (k) { dCount[k] = dT[k].filter(Boolean).length; });
  var rdW = bW.tracks.map(function (t) { return t.analysis.pattern.reader; }), rdN = bN.tracks.map(function (t) { return t.analysis.pattern.reader; });
  check('drums: with the whole stem, kick, snare and hats are read by Analysis.drumSteps, and the report says which reader and how many steps',
    rdW.join() === 'Analysis.drumSteps,Analysis.drumSteps,Analysis.drumSteps' && bW.notes.length === 1 && /read by Analysis\.drumSteps on the whole stem/.test(bW.notes[0]) && bW.notes[0].indexOf('kick ' + dCount.kick + ', snare or clap ' + dCount.snare + ', closed hat ') > 0 &&
    bW.tracks.every(function (t) { return t.analysis.unverified.some(function (u) { return /^steps read by Analysis\.drumSteps/.test(u); }); }), rdW.join() + ' | ' + bW.notes.join(' / '));
  check('drums: the three tracks hold what the reader read (the same count for each voice), and the kick is the kick that was played (on the four beats, 32 steps)',
    countOf(bW.tracks[0]) === dCount.kick && countOf(bW.tracks[1]) === dCount.snare && countOf(bW.tracks[2]) === dCount.hats && stepsOf(bW.tracks[0]) === '0,4,8,12' && dCount.kick === 32,
    bW.tracks.map(function (t) { return t.name + ' ' + stepsOf(t) + ' (' + countOf(t) + ')'; }).join('; ') + '; played: snare on 4,12 (16), hats on 2,6,10,14 (32)');
  check('drums: what Importer.steps read on each band is kept beside it (the count before the switch), and the pattern\'s confidence still comes from the band\'s fit to the grid',
    bW.tracks.every(function (t, i) { var st = t.analysis.pattern.stats; return st.importer && st.importer.kept === countOf(bN.tracks[i]) && st.onGrid === st.importer.onGrid && t.analysis.pattern.p > 0; }),
    bW.tracks.map(function (t, i) { return t.name + ': drumSteps ' + countOf(t) + ', Importer.steps ' + countOf(bN.tracks[i]); }).join('; '));
  check('drums: without the whole stem (an import with no stems) each band stays with Importer.steps and nothing is said about drumSteps',
    rdN.join() === 'Importer.steps,Importer.steps,Importer.steps' && bN.notes.length === 0 && stepsOf(bN.tracks[0]) === '0,4,8,12', rdN.join());
  var keepRead = AD.drumSteps.read; AD.drumSteps.read = function () { throw new Error('made to fail'); };
  var bF = I.build(drumAn(), { buffers: dBufs, whole: { drums: { L: dr8.L, R: null, sr: SR } }, bars: dBars });
  AD.drumSteps.read = keepRead;
  check('drums: when the reader fails, Importer.steps reads each band and the report says why',
    bF.tracks.every(function (t) { return t.analysis.pattern.reader === 'Importer.steps'; }) && bF.notes.length === 1 && /made to fail/.test(bF.notes[0]) && /Importer\.steps/.test(bF.notes[0]) && stepsOf(bF.tracks[0]) === '0,4,8,12', bF.notes.join(' / '));
  // an element whose bandKey was dropped after the import (the host drops it) is read again the same way
  var anK = drumAn(); anK.elements = [anK.elements[1]]; delete anK.elements[0].bandKey;
  var bK = I.build(anK, { buffers: dBufs, whole: { drums: { L: dr8.L, R: null, sr: SR } }, bars: dBars });
  check('drums: a band read again later (no bandKey) finds its voice by its band and reads the same steps', bK.tracks[0].analysis.pattern.reader === 'Analysis.drumSteps' && stepsOf(bK.tracks[0]) === stepsOf(bW.tracks[1]) && countOf(bK.tracks[0]) === dCount.snare, stepsOf(bK.tracks[0]));
  console.log(failed.length ? 'FAILED: ' + failed.length + ' of ' + (passed + failed.length) + ' checks' : 'OK: ' + passed + ' checks passed');
  process.exit(failed.length ? 1 : 0);
}

// ------------------------------------------------------------------ truth in headless Chromium
var ENGINE = ['core', 'programs', 'synths', 'drums', 'worklets', 'classics', 'processors', 'songdoc', 'sequencer', 'song', 'host', 'project', 'importer'];
var ANALYSIS = ['dsp', 'features', 'decide', 'drumlib', 'report'];
var ANALYSIS_APP = ['dsp', 'features', 'decide', 'drumlib', 'report', 'grid', 'sections', 'drumsteps', 'pitch', 'chords', 'patterns'];   // app/index.html's list and order
var MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
function serve() {
  var page = '<!doctype html><meta charset="utf-8"><title>importer truth</title>' + ENGINE.map(function (f) { return '<script src="/app/engine/' + f + '.js"></script>'; }).join('') +
             ANALYSIS.map(function (f) { return '<script src="/app/analysis/' + f + '.js"></script>'; }).join('');
  return new Promise(function (res, rej) {
    var s = http.createServer(function (q, r) {
      var p = decodeURIComponent(q.url.split('?')[0]), H = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
      if (p === '/__importer__.html') { r.writeHead(200, Object.assign({ 'Content-Type': 'text/html' }, H)); return r.end(page); }
      if (p === '/__levels__.html') { r.writeHead(200, Object.assign({ 'Content-Type': 'text/html' }, H)); return r.end(page.split('<script src="/app/analysis/')[0] + ANALYSIS_APP.map(function (f) { return '<script src="/app/analysis/' + f + '.js"></script>'; }).join('')); }
      var f = path.normalize(path.join(REPO, p));
      if (f.indexOf(REPO + path.sep) !== 0) { r.writeHead(403); return r.end(); }
      fs.readFile(f, function (e, d) { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, Object.assign({ 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }, H)); r.end(d); });
    });
    s.on('error', rej); s.listen(0, '127.0.0.1', function () { res(s); });
  });
}

// runs in the page. Every case is a SongDoc rendered by Sequencer.render (bar 1 at 0.05 s of the buffer)
function pageTruth() {
  var OFF = 0.05, SR = 44100;
  function cells(bars, list) { var c = []; for (var i = 0; i < bars * 16; i++) c.push(null); list.forEach(function (x) { c[x[0]] = x[1]; }); return c; }
  function pat(str, bars, velOf) { var out = []; for (var b = 0; b < bars; b++) for (var i = 0; i < 16; i++) { var ch = str[i]; if (ch !== '.') out.push([b * 16 + i, { vel: velOf ? velOf(ch, b, i) : (ch === 'X' ? 1 : ch === 'o' ? 0.5 : 0.85) }]); } return out; }
  function doc(bpm, swing, tracks, bars) {
    var play = {}; tracks.forEach(function (t) { play[t.name] = 'A'; });
    return { v: 1, name: 'truth', bpm: bpm, swing: swing || 0, key: null, progression: ['Am'], sends: {}, tracks: tracks, sections: [{ name: 's', bars: bars, play: play }] };
  }
  function render(d, bars) { return Sequencer.render(function (s) { Song.build(s, SongDoc.load(d)); }, { from: 0, to: bars, sampleRate: SR, tail: 1 }); }
  function only(d, names) { var c = JSON.parse(JSON.stringify(d)); c.tracks = c.tracks.filter(function (t) { return names.indexOf(t.name) >= 0; }); return c; }
  function stepScore(truthCells, gotCells) {
    var tp = 0, fp = 0, fn = 0, velErr = [], tmax = 0, gmax = 0;
    truthCells.forEach(function (c) { if (c && (c.vel || 0.85) > tmax) tmax = c.vel || 0.85; });
    gotCells.forEach(function (c) { if (c && c.vel > gmax) gmax = c.vel; });
    for (var i = 0; i < truthCells.length; i++) {
      var t = truthCells[i], g = gotCells[i];
      if (t && g) { tp++; velErr.push(Math.abs((t.vel || 0.85) / tmax - g.vel / gmax)); } else if (t) fn++; else if (g) fp++;
    }
    velErr.sort(function (a, b) { return a - b; });
    return { truth: tp + fn, found: tp, extra: fp, recall: tp / Math.max(1, tp + fn), precision: tp / Math.max(1, tp + fp), velErrMedian: velErr.length ? Math.round(velErr[velErr.length >> 1] * 100) / 100 : null };
  }
  function noteScore(truthCells, gotCells) {
    var n = 0, tot = 0, len = 0, slT = 0, slTP = 0, slFP = 0, accOk = 0, extra = 0, wrongPitch = 0, near = 0;
    for (var i = 0; i < truthCells.length; i++) {
      var t = truthCells[i], g = gotCells[i];
      if (t) {
        tot++; if (t.slide) slT++;
        if (g && g.note === t.note) { n++; if ((g.len || 1) === (t.len || 1)) len++; if (t.slide && g.slide) slTP++; if (!t.slide && g.slide) slFP++; if (!!t.acc === !!g.acc) accOk++; }
        else if (g) { wrongPitch++; if (Math.abs(g.note - t.note) === 12) near++; }
      } else if (g) extra++;
    }
    return { truth: tot, found: n, recall: n / Math.max(1, tot), lenRight: len, slides: slT, slidesFound: slTP, slideFalse: slFP, accentRight: accOk, wrongPitch: wrongPitch, octaveOff: near, extra: extra };
  }
  function expand(v, bars) { var out = []; for (var i = 0; i < bars * 16; i++) out.push(v.cells[i % v.cells.length]); return out; }
  function union(list, bars) { var out = []; for (var i = 0; i < bars * 16; i++) { var best = null; list.forEach(function (c) { var x = c[i]; if (x && (!best || (x.vel || 0.85) > (best.vel || 0.85))) best = x; }); out.push(best); } return out; }

  var results = { cases: [], wavs: {} };
  function keep(name, buf) { var u = new Uint8Array(Sequencer.wav(buf)), str = ''; for (var j = 0; j < u.length; j += 0x8000) str += String.fromCharCode.apply(null, u.subarray(j, j + 0x8000)); results.wavs[name] = btoa(str); }
  // where the audio of bar 1 really starts: the master chain delays the scheduled time (0.05 s) by its own latency
  function audibleStart(b) { var x = b.getChannelData(0), pk = 0, i; for (i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i])); for (i = 0; i < x.length; i++) if (Math.abs(x[i]) > 0.01 * pk) return i / b.sampleRate; return null; }
  // ---- 1. TR-909 voices at 126 BPM, 8 bars, accents on the hats and the kick
  var B1 = 8, d1 = doc(126, 0, [
    { name: 'bd', inst: 'bd909', kind: 'drum', gain: 0.9, variants: { A: { bars: B1, cells: cells(B1, pat('X...x...X...x..x', B1)) } } },
    { name: 'sd', inst: 'sd909', kind: 'drum', gain: 0.7, variants: { A: { bars: B1, cells: cells(B1, pat('....x.......x.o.', B1)) } } },
    { name: 'ch', inst: 'ch909', kind: 'drum', gain: 0.5, variants: { A: { bars: B1, cells: cells(B1, pat('x.X.x.X.x.X.x.XX', B1)) } } },
    { name: 'cp', inst: 'cp909', kind: 'drum', gain: 0.6, variants: { A: { bars: B1, cells: cells(B1, pat('....x.......x...', B1)) } } }], B1);
  // ---- 2. TR-808 voices at 98 BPM with swing 0.4
  var d2 = doc(98, 0.4, [
    { name: 'bd', inst: 'bd808', kind: 'drum', gain: 0.9, variants: { A: { bars: B1, cells: cells(B1, pat('x..x..x...x..x..', B1)) } } },
    { name: 'sd', inst: 'sd808', kind: 'drum', gain: 0.7, variants: { A: { bars: B1, cells: cells(B1, pat('....x.......x..x', B1)) } } },
    { name: 'ch', inst: 'ch808', kind: 'drum', gain: 0.5, variants: { A: { bars: B1, cells: cells(B1, pat('xxXxxxXxxxXxxxXx', B1)) } } },
    { name: 'cb', inst: 'cb808', kind: 'drum', gain: 0.4, variants: { A: { bars: B1, cells: cells(B1, pat('..x.....x.....x.', B1)) } } }], B1);
  // ---- 3. tb303 and modeld lines: two bars, repeated (notes, lengths, accents, slides)
  var L303 = [[0, 33, 1, 0, 1], [2, 33, 1, 0, 0], [3, 45, 1, 1, 0], [4, 40, 2, 0, 0], [7, 36, 1, 0, 1], [8, 38, 1, 1, 0], [9, 43, 1, 0, 0], [11, 33, 3, 0, 0], [14, 45, 1, 0, 1],
              [16, 31, 1, 0, 0], [18, 31, 1, 1, 0], [19, 43, 2, 0, 1], [22, 38, 1, 0, 0], [24, 36, 1, 1, 0], [25, 41, 1, 0, 0], [27, 33, 2, 0, 1], [30, 40, 1, 1, 0], [31, 45, 1, 0, 0]];
  function lineCells(bars) { var c = []; for (var i = 0; i < bars * 16; i++) c.push(null); for (var b = 0; b < bars; b += 2) L303.forEach(function (q) { var x = { note: q[1], len: q[2], vel: 0.85 }; if (q[3]) x.slide = true; if (q[4]) x.acc = true; c[b * 16 + q[0]] = x; }); return c; }
  var d3 = doc(128, 0, [{ name: 'acid', inst: 'tb303', kind: 'melody', gain: 0.8, gate: 1, variants: { A: { bars: B1, cells: lineCells(B1) } } }], B1);
  var d4 = doc(122, 0, [{ name: 'md', inst: 'modeld', kind: 'melody', gain: 0.8, gate: 1, variants: { A: { bars: B1, cells: lineCells(B1).map(function (c) { if (!c) return c; var x = JSON.parse(JSON.stringify(c)); x.note += 12; return x; }) } } }], B1);
  var work = Promise.resolve();
  function drumCase(name, d) {
    work = work.then(function () {
      var bars = d.sections[0].bars, mix;
      return render(d, bars).then(function (m) {
        mix = m; keep(name.split(',')[0].replace(/[^a-z0-9]+/gi, '-'), m); var t0 = performance.now(), tp = Importer.tempo(m), ms = performance.now() - t0, aud = audibleStart(m);
        var c = { name: name, bpm: d.bpm, swing: d.swing, tempo: tp, tempoError: Math.round((tp.bpm - d.bpm) * 1000) / 1000, offsetErrorMs: Math.round((tp.offset - OFF) * 10000) / 10, audibleStart: aud, offsetVsAudibleMs: Math.round((tp.offset - aud) * 10000) / 10, tempoMs: Math.round(ms), voices: [] };
        var chain = Promise.resolve();
        d.tracks.forEach(function (t) {
          chain = chain.then(function () { return render(only(d, [t.name]), bars); }).then(function (solo) {
            var st = Importer.steps(solo, { bpm: d.bpm, offset: aud, bars: bars }), stE = Importer.steps(solo, { bpm: tp.bpm, offset: tp.offset, bars: bars });
            c.voices.push({ voice: t.inst, withTrueGrid: stepScore(t.variants.A.cells, st.cells), withReadGrid: stepScore(t.variants.A.cells, stE.cells), stats: stE.stats });
          });
        });
        return chain.then(function () {
          var all = union(d.tracks.map(function (t) { return t.variants.A.cells; }), bars), sm = Importer.steps(mix, { bpm: tp.bpm, offset: tp.offset, bars: bars });
          c.mixSteps = stepScore(all, sm.cells);
          results.cases.push(c);
        });
      });
    });
  }
  function lineCase(name, d) {
    work = work.then(function () {
      var bars = d.sections[0].bars, t = d.tracks[0];
      return render(d, bars).then(function (m) {
        keep(name.split(',')[0].replace(/[^a-z0-9]+/gi, '-'), m);
        var tp = Importer.tempo(m), aud = audibleStart(m), nt = Importer.notes(m, { bpm: d.bpm, offset: aud, bars: bars }), ntE = Importer.notes(m, { bpm: tp.bpm, offset: tp.offset, bars: bars });
        results.cases.push({ name: name, bpm: d.bpm, tempo: tp, tempoError: Math.round((tp.bpm - d.bpm) * 1000) / 1000, offsetErrorMs: Math.round((tp.offset - OFF) * 10000) / 10,
                             withTrueGrid: noteScore(t.variants.A.cells, nt.cells), withReadGrid: noteScore(t.variants.A.cells, ntE.cells), stats: nt.stats,
                             sample: nt.cells.slice(0, 32).map(function (x) { return x ? x.note + (x.slide ? 's' : '') + (x.acc ? '!' : '') + (x.len > 1 ? '/' + x.len : '') : '.'; }).join(' ') });
      });
    });
  }
  drumCase('909 kit, 126 BPM', d1);
  drumCase('808 kit, 98 BPM, swing 0.4', d2);
  lineCase('tb303 line, 128 BPM', d3);
  lineCase('modeld line, 122 BPM', d4);

  // ---- 5. a short song imported through Project.importTrack with its solo renders as stems
  var B5 = 16, chordCells = cells(B5, [[0, { note: 57, len: 8, vel: 0.8 }], [16, { note: 60, len: 8, vel: 0.8 }], [32, { note: 55, len: 8, vel: 0.8 }], [48, { note: 53, len: 8, vel: 0.8 }]].concat(
    [[64, { note: 57, len: 8, vel: 0.8 }], [80, { note: 60, len: 8, vel: 0.8 }], [96, { note: 55, len: 8, vel: 0.8 }], [112, { note: 53, len: 8, vel: 0.8 }], [128, { note: 57, len: 8, vel: 0.8 }], [144, { note: 60, len: 8, vel: 0.8 }], [160, { note: 55, len: 8, vel: 0.8 }], [176, { note: 53, len: 8, vel: 0.8 }], [192, { note: 57, len: 8, vel: 0.8 }], [208, { note: 60, len: 8, vel: 0.8 }], [224, { note: 55, len: 8, vel: 0.8 }], [240, { note: 53, len: 8, vel: 0.8 }]]));
  var d5 = doc(124, 0, [
    { name: 'kick', inst: 'bd909', kind: 'drum', gain: 0.9, variants: { A: { bars: B5, cells: cells(B5, pat('x...x...x...x...', B5)) } } },
    { name: 'clap', inst: 'cp909', kind: 'drum', gain: 0.6, variants: { A: { bars: B5, cells: cells(B5, pat('....x.......x...', B5)) } } },
    { name: 'hat', inst: 'ch909', kind: 'drum', gain: 0.45, variants: { A: { bars: B5, cells: cells(B5, pat('..x...x...x...xx', B5)) } } },
    { name: 'acid', inst: 'tb303', kind: 'melody', gain: 0.7, gate: 1, variants: { A: { bars: B5, cells: lineCells(B5) } } },
    { name: 'lead', inst: 'fm', kind: 'melody', gain: 0.35, gate: 1, params: {}, variants: { A: { bars: B5, cells: chordCells } } }], B5);
  work = work.then(function () {
    var stems = { drums: ['kick', 'clap', 'hat'], bass: ['acid'], other: ['lead'] }, bufs = {};
    var chain = render(d5, B5).then(function (m) { bufs.mix = m; keep('song-mix', m); });
    Object.keys(stems).forEach(function (k) { chain = chain.then(function () { return render(only(d5, stems[k]), B5); }).then(function (b) { bufs[k] = b; }); });
    return chain.then(function () {
      var host = Host.create(), saved = [], stages = [], t0 = performance.now();
      var shell = { saveFile: function (o) { saved.push(o.text.length); return Promise.resolve({ path: '/tmp/' + o.name }); } };
      // place: 'both': this check scores the instrument tracks the analysis builds; the default places the stems only
      return Project.importTrack({ host: host, shell: shell, place: 'both', file: { name: 'song.wav', bytes: Sequencer.wav(bufs.mix) },
        stems: ['drums', 'bass', 'other'].map(function (k) { return { name: k, source: { name: k + '.wav', bytes: Sequencer.wav(bufs[k]) } }; }),
        onProgress: function (e) { stages.push(e.stage + (e.note ? ': ' + e.note : '')); } }).then(function (r) {
        var dd = host.document(), an = r.analysis, out = { name: 'song import (16 bars, 124 BPM, stems drums/bass/other)', seconds: Math.round((performance.now() - t0) / 100) / 10, saved: saved.length, savedName: r.saved && r.saved.name,
          bpm: an.bpm, tempoError: Math.round((an.bpm.value - 124) * 1000) / 1000, offsetErrorMs: Math.round((an.bpm.offset - OFF) * 10000) / 10, audibleStart: audibleStart(bufs.mix), offsetVsAudibleMs: Math.round((an.bpm.offset - audibleStart(bufs.mix)) * 10000) / 10, reference: host.reference(), level: r.level, stages: stages.filter(function (s, i, a) { return a.indexOf(s) === i; }).slice(0, 40), elements: [] };
        var truthFor = { 'drums-kick': ['kick'], 'drums-snare': ['clap'], 'drums-hats': ['hat'], bass: ['acid'], other: ['lead'] };
        an.elements.forEach(function (el) {
          var tr = dd.tracks.filter(function (t) { return t.name === el.track; })[0], row = { element: el.id, track: el.track, type: tr ? tr.inst : null, recreation: el.recreation ? el.recreation.type + ' [' + el.recreation.confidence + ']' : null,
            decisions: Object.keys(el.decisions || {}).map(function (k) { var x = el.decisions[k]; var v = x.value; return k + '=' + (v && typeof v === 'object' ? (v.machine ? v.machine + ' ' + (v.voice || '') : JSON.stringify(v).slice(0, 40)) : v) + ' [' + x.confidence + ']'; }),
            pattern: tr ? tr.analysis.pattern : null, variantBars: tr ? tr.variants.A.bars : null };
          var tn = truthFor[el.id];
          if (tr && tn) {
            var T = union(d5.tracks.filter(function (t) { return tn.indexOf(t.name) >= 0; }).map(function (t) { return t.variants.A.cells; }), B5), G = expand(tr.variants.A, B5);
            row.score = tr.kind === 'melody' ? noteScore(T, G) : stepScore(T, G);
            row.scoreKind = tr.kind === 'melody' ? 'notes' : 'steps';
          }
          out.elements.push(row);
        });
        out.tracks = dd.tracks.map(function (t) { return t.name + ':' + t.inst; });
        out.sections = dd.sections.map(function (s) { return s.name + ' ' + s.bars + ' bars'; });
        out.unverified = an.unverified;
        // A/B and export: the reference is outside the render
        return host.render({ from: 0, to: 2 }).then(function (b) { out.exportChannels = b.numberOfChannels; results.cases.push(out); });
      });
    });
  });
  return work.then(function () { return results; });
}

// runs in the page (--levels): a song of the engine's own, imported with its solo renders as stems
function pageLevels() {
  var SR = 44100, B = 16, BPM = 124;
  function cells(bars, list) { var c = []; for (var i = 0; i < bars * 16; i++) c.push(null); list.forEach(function (x) { c[x[0]] = x[1]; }); return c; }
  function pat(str, bars) { var out = []; for (var b = 0; b < bars; b++) for (var i = 0; i < 16; i++) { var ch = str[i]; if (ch !== '.') out.push([b * 16 + i, { vel: ch === 'X' ? 1 : ch === 'o' ? 0.5 : 0.85 }]); } return out; }
  var LINE = [[0, 33, 1], [2, 33, 1], [3, 45, 1], [4, 40, 2], [7, 36, 1], [8, 38, 1], [9, 43, 1], [11, 33, 3], [14, 45, 1]];
  function line(bars) { var c = []; for (var i = 0; i < bars * 16; i++) c.push(null); for (var b = 0; b < bars; b++) LINE.forEach(function (q) { c[b * 16 + q[0]] = { note: q[1], len: q[2], vel: 0.85 }; }); return c; }
  // uneven on purpose: a loud kick, a quiet hat, a quiet line: the import's fixed 0.8 cannot be right for all of them
  var tracks = [
    { name: 'kick', inst: 'bd909', kind: 'drum', gain: 1.0, variants: { A: { bars: B, cells: cells(B, pat('x...x...x...x...', B)) } } },
    { name: 'clap', inst: 'cp909', kind: 'drum', gain: 0.5, variants: { A: { bars: B, cells: cells(B, pat('....x.......x...', B)) } } },
    { name: 'hat', inst: 'ch909', kind: 'drum', gain: 0.2, variants: { A: { bars: B, cells: cells(B, pat('..x...x...x...x.', B)) } } },
    { name: 'acid', inst: 'tb303', kind: 'melody', gain: 0.25, gate: 1, variants: { A: { bars: B, cells: line(B) } } }];
  var play = {}; tracks.forEach(function (t) { play[t.name] = 'A'; });
  var d = { v: 1, name: 'levels', bpm: BPM, swing: 0, key: null, progression: ['Am'], sends: {}, tracks: tracks, sections: [{ name: 's', bars: B, play: play }] };
  function render(names) { var c = JSON.parse(JSON.stringify(d)); c.tracks = c.tracks.filter(function (t) { return names.indexOf(t.name) >= 0; }); return Sequencer.render(function (s) { Song.build(s, SongDoc.load(c)); }, { from: 0, to: B, sampleRate: SR, tail: 1 }); }
  var bufs = {}, out = { rows: [] };
  return render(['kick', 'clap', 'hat', 'acid']).then(function (m) { bufs.mix = m; return render(['kick', 'clap', 'hat']); }).then(function (b) { bufs.drums = b; return render(['acid']); }).then(function (b) {
    bufs.bass = b;
    var shell = { saveFile: function (o) { return Promise.resolve({ path: '/tmp/' + o.name }); } }, host0 = Host.create(), host, t0, tp = performance.now();
    function stemList() { return ['drums', 'bass'].map(function (k) { return { name: k, source: { name: k + '.wav', bytes: Sequencer.wav(bufs[k]) } }; }); }
    // not asked (the default since 12 December 2026): the same import with no level match
    return Project.importTrack({ host: host0, shell: shell, place: 'both', file: { name: 'song.wav', bytes: Sequencer.wav(bufs.mix) }, stems: stemList() }).then(function () {
      var a0 = host0.analysis(), d0 = host0.document();
      out.plain = { seconds: Math.round((performance.now() - tp) / 100) / 10, levels: a0.levels || null, levelSeconds: a0.levelSeconds == null ? null : a0.levelSeconds, trim: a0.levelTrim || null,
        said: (a0.unverified || []).some(function (u) { return /^levels matched/.test(u); }), gains: d0.tracks.filter(function (t) { return t.type !== 'audio'; }).map(function (t) { return t.name + ' ' + t.gain; }) };
      host = Host.create(); t0 = performance.now();
    return Project.importTrack({ host: host, shell: shell, place: 'both', matchTracks: true, file: { name: 'song.wav', bytes: Sequencer.wav(bufs.mix) },
      stems: ['drums', 'bass'].map(function (k) { return { name: k, source: { name: k + '.wav', bytes: Sequencer.wav(bufs[k]) } }; }) }).then(function (r) {
      var an = host.analysis(), doc = host.document(), names = doc.tracks.map(function (t) { return t.name; });
      out.seconds = Math.round((performance.now() - t0) / 100) / 10;
      out.levels = an.levels || null; out.trim = an.levelTrim || null; out.levelSeconds = an.levelSeconds; out.unverified = an.unverified;
      out.tracks = doc.tracks.map(function (t) { var v = t.variants || {}, k0 = Object.keys(v)[0], steps = []; if (k0 && t.type !== 'audio') v[k0].cells.forEach(function (c, i) { if (c && steps.indexOf(i % 16) < 0) steps.push(i % 16); });
        return { name: t.name, inst: t.inst, type: t.type || null, gain: t.gain, muted: t.muted === true, reader: t.analysis && t.analysis.pattern ? t.analysis.pattern.reader || null : null, steps: steps.sort(function (a, b) { return a - b; }).join(','), element: t.analysis ? t.analysis.element : null }; });
      // measured again, outside the import: each matched track alone over its bars, then the built tracks together over the song
      var inst = doc.tracks.filter(function (t) { return t.type !== 'audio'; }).map(function (t) { return t.name; }), chain = Promise.resolve();
      function exportWith(heard, from, to) { names.forEach(function (n) { host.mute(n, heard.indexOf(n) < 0); }); return host.exportAudio({ scope: { from: from, to: to }, what: 'mix', tailSeconds: 0 }).then(function (f) { return { lufs: f[0].lufs, peakDb: f[0].peakDb, clipped: f[0].clipped }; }); }
      (an.levels || []).forEach(function (x) { if (x.silent || x.from == null) return; chain = chain.then(function () { return exportWith([x.track], x.from, x.to); }).then(function (m) { out.rows.push({ track: x.track, again: m }); }); });
      return chain.then(function () { return exportWith(inst, 0, B); }).then(function (m) { out.together = m; return out; });
    });
    });
  });
}
async function levels() {
  var pw;
  try { pw = require('playwright'); } catch (e) { try { pw = require(process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright'); } catch (e2) { console.error('importer-check: Playwright not found'); process.exit(2); } }
  var srv = await serve(), br = await pw.chromium.launch(), errs = [], passed = 0, failed = [];
  function check(name, ok, detail) { if (ok) passed++; else failed.push(name); console.log((ok ? 'pass ' : 'FAIL ') + name + (detail !== undefined ? '  ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); }
  try {
    var page = await br.newPage();
    page.on('pageerror', function (e) { errs.push(e.message); });
    page.on('console', function (m) { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto('http://127.0.0.1:' + srv.address().port + '/__levels__.html', { waitUntil: 'load' });
    page.setDefaultTimeout(0);
    var res = await page.evaluate(pageLevels), L = res.levels || [], trimDb = res.trim && typeof res.trim.totalDb === 'number' ? res.trim.totalDb : 0, byName = {};
    res.tracks.forEach(function (t) { byName[t.name] = t; });
    var built = res.tracks.filter(function (t) { return t.type !== 'audio'; }), againOf = {}; res.rows.forEach(function (r) { againOf[r.track] = r.again; });
    var PL = res.plain || {};
    check('levels: not asked, the import runs no level match: no rows, no trim, no line in the report, and the built tracks keep the gain they were built with', PL.levels === null && PL.levelSeconds === null && PL.trim === null && PL.said === false && (PL.gains || []).length >= 4,
      { seconds: PL.seconds, gains: PL.gains, withTheMatch: res.seconds });
    check('levels: the match ran in the browser and left a row for every instrument track the import built', L.length === built.length && built.length >= 4 && typeof res.levelSeconds === 'number', built.map(function (t) { return t.name + ':' + t.inst; }).join(', ') + '; ' + res.levelSeconds + ' s of a ' + res.seconds + ' s import');
    var open = L.filter(function (x) { return !x.silent && x.clamped == null; }), heard = L.filter(function (x) { return !x.silent; });
    check('levels: each track keeps its place: by the import\'s figures it reads within 1 LU of its own audio, less what every track came down by', open.length >= 3 && open.every(function (x) { return Math.abs(x.after - (x.stemLufs + trimDb)) <= 1; }),
      L.map(function (x) { return x.track + (x.silent ? ' silent' : ' ' + x.trackLufs + ' -> ' + x.after + ' for ' + x.stemLufs + (x.clamped != null ? ' (wanted ' + x.clamped + ' dB, ' + x.under + ' LU under its place)' : '')); }).join('; ') + '; every track ' + trimDb + ' dB (balance ' + (res.trim && res.trim.balanceDb) + ', peak ' + (res.trim && res.trim.db) + ')');
    check('levels: the fader ends at 2: the track that wanted most sits there and the others came down by what it lacked, so no track is named as out of place', !!res.trim && res.trim.balanceDb < 0 && !!res.trim.heldBy && byName[res.trim.heldBy] && byName[res.trim.heldBy].gain * Math.pow(10, -res.trim.db / 20) > 1.99 && L.every(function (x) { return x.silent || x.clamped == null; }),
      { heldBy: res.trim && res.trim.heldBy, gain: res.trim && byName[res.trim.heldBy] && byName[res.trim.heldBy].gain, balanceDb: res.trim && res.trim.balanceDb });
    check('levels: the gain written is the track\'s level in the document, and none is over the fader\'s 2', L.every(function (x) { var t = byName[x.track]; return t && t.gain === x.gain && t.gain <= 2 && t.gain > 0; }), L.map(function (x) { return x.track + ' ' + x.gain; }).join(', '));
    check('levels: measured again through host.exportAudio, each track alone reads what the import says (within 0.5 LU)', heard.length >= 3 && heard.every(function (x) { var a = againOf[x.track]; return a && Math.abs(a.lufs - x.after) <= 0.5; }),
      heard.map(function (x) { var a = againOf[x.track] || {}; return x.track + ' ' + (typeof a.lufs === 'number' ? a.lufs.toFixed(2) : a.lufs) + ' for ' + x.after; }).join('; '));
    check('levels: the built tracks were rendered together over the whole song, and what the import says of their peak holds when it is measured again (under -1 dBFS, no clipped sample)',
      !!res.trim && res.trim.from === 0 && res.trim.to >= 16 && typeof res.trim.peakDb === 'number' && res.together.peakDb <= -1 + 0.2 && res.together.clipped === 0 && Math.abs(res.together.peakDb - (res.trim.peakDb + res.trim.db)) <= 0.3,
      { trim: res.trim, again: res.together });
    check('levels: the report says what was done in one line', res.unverified.some(function (u) { return /^levels matched to each track's own audio/.test(u) && /Played together over the whole song/.test(u) && /keep the balance of their stems/.test(u); }), res.unverified.filter(function (u) { return /^levels matched/.test(u); })[0]);
    var drumT = built.filter(function (t) { return /^drums-/.test(String(t.element)); });
    check('drums: with a drums stem the import reads kick, snare and hats with Analysis.drumSteps, and the report says so', drumT.length === 3 && drumT.every(function (t) { return t.reader === 'Analysis.drumSteps'; }) && res.unverified.some(function (u) { return /^drum steps of the drums stem: .*read by Analysis\.drumSteps/.test(u); }),
      drumT.map(function (t) { return t.name + ' ' + t.reader; }).join(', '));
    var kickT = drumT.filter(function (t) { return t.element === 'drums-kick'; })[0];
    check('drums: the kick that was played (four to the bar) is the kick track\'s pattern', !!kickT && kickT.steps === '0,4,8,12', drumT.map(function (t) { return t.name + ' [' + t.steps + ']'; }).join(' ') + ' (played: kick 0,4,8,12; clap 4,12; hat 2,6,10,14)');
    check('no page or console errors', errs.length === 0, errs.slice(0, 5));
  } catch (e) { console.error('importer-check --levels: harness error: ' + (e && e.stack || e)); await br.close(); srv.close(); process.exit(2); }
  await br.close(); srv.close();
  console.log(failed.length ? 'FAILED: ' + failed.length + ' of ' + (passed + failed.length) + ' checks' : 'OK: ' + passed + ' checks passed');
  process.exit(failed.length ? 1 : 0);
}

(async function truth() {
  if (process.argv.indexOf('--levels') >= 0) return levels();
  if (process.argv.indexOf('--truth') < 0) return nodeChecks();
  var pw;
  try { pw = require('playwright'); } catch (e) { console.error('importer-check: Playwright not found'); process.exit(2); }
  var srv = await serve(), br = await pw.chromium.launch(), errs = [];
  try {
    var page = await br.newPage();
    page.on('pageerror', function (e) { errs.push(e.message); });
    page.on('console', function (m) { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto('http://127.0.0.1:' + srv.address().port + '/__importer__.html', { waitUntil: 'load' });
    page.setDefaultTimeout(0);
    var res = await page.evaluate(pageTruth);
    var dir = path.join(REPO, 'tools', 'out', 'importer-truth'); fs.mkdirSync(dir, { recursive: true });
    Object.keys(res.wavs || {}).forEach(function (k) { fs.writeFileSync(path.join(dir, k + '.wav'), Buffer.from(res.wavs[k], 'base64')); });
    delete res.wavs;
    fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(res, null, 1));
    res.cases.forEach(function (c) {
      console.log('\n== ' + c.name);
      console.log('tempo ' + (c.tempo ? c.tempo.bpm : c.bpm.value) + ' (error ' + c.tempoError + ' BPM), offset ' + (c.offsetVsAudibleMs == null ? '' : c.offsetVsAudibleMs + ' ms from the audible start of bar 1 (' + Math.round(c.audibleStart * 10000) / 10 + ' ms; scheduled 50 ms), ') + c.offsetErrorMs + ' ms from the scheduled time' + (c.tempo ? ', confidence ' + c.tempo.confidence + ', downbeat confidence ' + c.tempo.downbeatConfidence + ', grid rms ' + c.tempo.gridRmsMs + ' ms' : ''));
      (c.voices || []).forEach(function (v) { console.log('  ' + v.voice + ': steps recall ' + v.withReadGrid.recall.toFixed(2) + ' precision ' + v.withReadGrid.precision.toFixed(2) + ' (' + v.withReadGrid.found + '/' + v.withReadGrid.truth + ', ' + v.withReadGrid.extra + ' extra), vel error median ' + v.withReadGrid.velErrMedian + '; true grid recall ' + v.withTrueGrid.recall.toFixed(2)); });
      if (c.mixSteps) console.log('  full mix steps (any voice): recall ' + c.mixSteps.recall.toFixed(2) + ' precision ' + c.mixSteps.precision.toFixed(2));
      if (c.withReadGrid) { var s = c.withReadGrid; console.log('  notes ' + s.found + '/' + s.truth + ' (' + s.recall.toFixed(2) + '), len right ' + s.lenRight + ', slides ' + s.slidesFound + '/' + s.slides + ' (+' + s.slideFalse + ' false), accent right ' + s.accentRight + ', wrong pitch ' + s.wrongPitch + ' (octave ' + s.octaveOff + '), extra ' + s.extra + '; true grid ' + c.withTrueGrid.found + '/' + c.withTrueGrid.truth); console.log('  first 2 bars read: ' + c.sample); }
      if (c.elements) {
        console.log('  ' + c.seconds + ' s, saved ' + c.saved + ' (' + c.savedName + '), reference ' + JSON.stringify(c.reference) + ', level ' + JSON.stringify(c.level));
        console.log('  tracks: ' + c.tracks.join(', ') + '; sections: ' + c.sections.join(', '));
        c.elements.forEach(function (e) {
          var s = e.score, sc = !s ? '' : e.scoreKind === 'notes' ? 'notes ' + s.found + '/' + s.truth + ', slides ' + s.slidesFound + '/' + s.slides + ', extra ' + s.extra : 'steps recall ' + s.recall.toFixed(2) + ' precision ' + s.precision.toFixed(2);
          console.log('  ' + e.element + ' -> ' + e.track + ' (' + e.type + '; suggested ' + e.recreation + '; pattern ' + (e.pattern ? e.pattern.method + ' [' + e.pattern.confidence + '], ' + e.variantBars + ' bars' : '-') + '): ' + sc);
          console.log('     ' + e.decisions.join('; '));
        });
      }
    });
    console.log('\npage errors: ' + (errs.length ? errs.slice(0, 5).join(' | ') : 'none'));
    console.log('written: tools/out/importer-truth/results.json');
  } catch (e) { console.error('importer-check --truth: harness error: ' + (e && e.stack || e)); await br.close(); srv.close(); process.exit(2); }
  await br.close(); srv.close();
  process.exit(0);
})();
