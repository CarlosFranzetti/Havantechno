/* Recut studio - song.js
 * Global `Song`: a Guidance-style electro track (126 BPM, B) written for the studio sequencer.
 * The numbers come from an analysis of the reference mix (see docs/superpowers/specs/2026-10-21-guidance-studio-design.md):
 * four-on-the-floor kick with a long sub, a syncopated mid bass on B1, off-beat open hats, claps on 2 and 4,
 * short wide chord stabs, a pentatonic 8th-note lead in the breakdown.
 *
 *   Song.build(seq)              adds sends, tracks and the arrangement to a Sequencer
 *   Song.GUIDANCE                the plain data (edit patterns / sections here)
 *   Song.GUIDANCE_V2             the re-measured preset (kick tau/hold, drone sub, break split); documentV2() for SongDoc
 *   Song.GUIDANCE_V4             the baseline's notes with a mix and master measured on the 10 December recording; documentV4()
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);

  var LEAD_BREAK = [
    'F#4 .   C#5 G#4 C#5 G#4 C#5 C#5',
    'C#5 -   C#5 -   G#4 -   C#5 -',
    'F#4 C#5 -   -   C#5 -   D#5 G#4',
    'F#4 .   G#4 C#5 G#4 F#4 C#5 -',
    'G#4 -   G#4 F#4 G#4 -   C#5 -',
    'F#4 C#5 -   -   G#4 F#4 G#4 -',
    'G#4 C#5 G#4 C#5 .   C#5 G#4 -',
    'G#4 D#5 G#4 C#5 G#4 -   C#5 -'
  ];
  var LEAD_HOOK = [
    'F#4 .   C#5 G#4 C#5 .   .   .',
    '.   .   .   .   .   .   .   .',
    'F#4 .   C#5 .   D#5 -   G#4 .',
    '.   .   .   .   .   .   .   .'
  ];

  var GUIDANCE = {
    name: 'Guidance-style', bpm: 126, swing: 0.06, key: 'B',
    progression: ['Bmaj9', 'Bmaj9', 'G#m7', 'Emaj7'],
    sends: {
      delay: { type: 'delay', division: '3/16', feedback: 0.42, mix: 1, tone: 2800, hp: 300, pingpong: true },
      reverb: { type: 'reverb', size: 2.4, decay: 0.55, damp: 4500, predelay: 0.015, mix: 1, hp: 220 }
    },
    tracks: [
      { name: 'kick', inst: 'kick', gain: 1.0, params: { tune: 44, punch: 190, sweep: 0.07, decay: 0.3, click: 0.12, drive: 0.45 },
        duck: ['bass', 'stab', 'pad', 'lead'],
        patterns: { A: 'x...x...x...x...', F: 'x...x...x...x.xx', H: 'x.......x.......' } },
      { name: 'sub', inst: 'sub', note: 'B1', gain: 0.55, params: { decay: 0.4, harmonic: 0.15 }, gate: 8, sidechain: { depth: 0 },
        patterns: { A: 'x...x...x...x...', B: 'x...x.x.x...x.x.', O: 'x.............x.' } },
      { name: 'bass', inst: 'bass', note: 'B2', gain: 0.9, gate: 0.8, params: { cutoff: 220, env: 300, res: 3, decay: 0.15, drive: 0.15, sub: 0 },
        chain: [{ type: 'eq3', name: 'eq', low: 2, lowFreq: 200, mid: 0, midFreq: 250, midQ: 1.2, high: -8, highFreq: 1500 }], sidechain: { depth: 0.5, release: 0.2 },
        patterns: { A: '...x...x..x...x.', B: '..x...x.x...x.x.', C: '...x......x...x.' } },
      { name: 'stab', inst: 'stab', chords: true, octave: 4, gain: 0.4, gate: 0.55, pan: 0,
        params: { cutoff: 1500, env: 2400, decay: 0.17, release: 0.09, detune: 11, spread: 0.5, hp: 180 },
        chain: [{ type: 'widener', name: 'width', width: 1.1 }], sends: { delay: 0.15, reverb: 0.1 }, sidechain: { depth: 0.5, release: 0.2 },
        patterns: { A: '..x...xx..x...xx', B: '..x...x...x...x.', C: '..x.......x.....' } },
      { name: 'clap', inst: 'clap', gain: 0.7, params: { tone: 1900, decay: 0.16, tail: 0.3 }, sends: { reverb: 0.25 },
        patterns: { A: '....x.......x...', F: '....x.......x.xx', R: '....x...x.x.xxxx' } },
      { name: 'hat_open', inst: 'hat_open', gain: 0.45, pan: 0.08, params: { decay: 0.26, tone: 7000, ring: 1500, metal: 0.5 }, sends: { reverb: 0.06 },
        patterns: { A: '..x...x...x...x.' } },
      { name: 'hat_closed', inst: 'hat_closed', gain: 0.4, pan: -0.08, params: { decay: 0.055, tone: 7500, metal: 0.4 },
        patterns: { A: '.......x.......x', B: '...x...x...x...x', C: 'x.x..xx...xx..x.', D: 'XxXxXxXxXxXxXxXx', E: 'x.x.x.x.x.x.x.x.' } },
      { name: 'shaker', inst: 'shaker', gain: 0.3, pan: 0.3, params: { tone: 6500, decay: 0.07 },
        patterns: { A: 'XoxoXoxoXoxoXoxo' } },
      { name: 'perc', inst: 'perc', gain: 0.4, pan: -0.3, params: { pitch: 380, drop: 0.5, decay: 0.12 }, sends: { delay: 0.3 },
        patterns: { A: 'x.x..xx.x.xx.xx.', B: 'x.x..x..x.x..x..' } },
      { name: 'lead', inst: 'lead', gain: 0.35, params: { cutoff: 1300, env: 2600, res: 3, decay: 0.22, release: 0.14, detune: 9, glide: 0.035 },
        sends: { delay: 0.35, reverb: 0.18 }, sidechain: { depth: 0.3, release: 0.2 },
        melody: { A: LEAD_BREAK, B: LEAD_HOOK } },
      { name: 'pad', inst: 'pad', chords: true, octave: 3, gain: 0.25, gate: 16, params: { attack: 0.6, release: 1.2, cutoff: 1000, detune: 12 },
        sends: { reverb: 0.4 }, sidechain: { depth: 0.45, release: 0.25 },
        patterns: { A: 'x...............' } },
      { name: 'riser', inst: 'riser', gain: 0.5, params: { from: 300, to: 7000, tone: 0.25 }, sends: { reverb: 0.3 }, patterns: {} },
      { name: 'impact', inst: 'impact', gain: 0.8, params: { tune: 38, decay: 1.4, wash: 0.5 }, sends: { reverb: 0.3 }, patterns: {} }
    ],
    // 200 bars = 6:20 at 126 BPM
    sections: [
      { name: 'intro', bars: 16, play: { kick: 'A', sub: 'A', bass: 'A' },
        set: { 'stab.cutoff': 500, 'kick.level': 1, 'master.hp.cutoff': 24, 'master.lp.cutoff': 20000 } },
      { name: 'intro2', bars: 8, play: { kick: 'A', sub: 'A', bass: 'A', stab: 'C', hat_closed: 'A' },
        ramp: [{ param: 'stab.cutoff', from: 400, to: 900, curve: 'expo' }] },
      { name: 'build', bars: 16, play: { kick: 'A', sub: 'A', bass: 'A', stab: 'B', hat_open: 'A', hat_closed: 'B', clap: 'A' },
        set: { 'clap.level': 0.7 },
        ramp: [{ param: 'stab.cutoff', from: 900, to: 2400, curve: 'expo' }, { param: 'master.hp.cutoff', from: 24, to: 180, bars: [8, 16], curve: 'expo' }],
        fx: [{ bar: 12, track: 'riser', bars: 4 }] },
      { name: 'mainA', bars: 32, play: { kick: 'A', sub: 'A', bass: 'A', stab: 'A', clap: 'A', hat_open: 'A', hat_closed: 'A' },
        set: { 'stab.cutoff': 1500, 'master.hp.cutoff': 24, 'clap.level': 1 },
        fx: [{ bar: 0, track: 'impact' }] },
      { name: 'mainA2', bars: 32, play: { kick: 'A', sub: 'A', bass: 'B', stab: 'A', clap: 'A', hat_open: 'A', hat_closed: 'C', lead: 'B' },
        fx: [{ bar: 28, track: 'riser', bars: 4 }] },
      { name: 'break', bars: 24, play: { kick: 'A', sub: 'A', bass: 'C', stab: 'B', clap: 'A', shaker: 'A', perc: 'A', pad: 'A', lead: 'A' },
        set: { 'kick.level': 0.6, 'stab.cutoff': 900, 'clap.level': 0.6 } },
      { name: 'breakEnd', bars: 8, play: { kick: 'A', sub: 'A', bass: 'C', stab: 'B', clap: 'R', shaker: 'A', perc: 'B', pad: 'A', lead: 'A', hat_closed: 'D' },
        ramp: [{ param: 'master.hp.cutoff', from: 24, to: 500, curve: 'expo' }, { param: 'stab.cutoff', from: 900, to: 3000, curve: 'expo' }],
        fx: [{ bar: 0, track: 'riser', bars: 8 }] },
      { name: 'mainB', bars: 48, play: { kick: 'A', sub: 'A', bass: 'B', stab: 'A', clap: 'A', hat_open: 'A', hat_closed: 'C', lead: 'B' },
        set: { 'kick.level': 1, 'stab.cutoff': 1500, 'master.hp.cutoff': 24, 'clap.level': 1 },
        fx: [{ bar: 0, track: 'impact' }, { bar: 44, track: 'riser', bars: 4 }] },
      { name: 'outro', bars: 16, play: { kick: 'A', sub: 'A', bass: 'A', clap: 'A', stab: 'C' },
        ramp: [{ param: 'stab.cutoff', from: 1500, to: 300, curve: 'expo' }, { param: 'master.lp.cutoff', from: 20000, to: 1200, bars: [8, 16], curve: 'expo' }] }
    ]
  };

  // ------------------------------------------------------------ GUIDANCE_V2 (A7)
  // The re-measured preset (docs/research/2026-10-23-plugin-gear/transcripts/round4-O1.md, sections 1 and 2).
  // GUIDANCE above is the frozen baseline and is not changed. V2 is built as a deep copy and then edited.
  function copy(o) {
    if (o === null || typeof o !== 'object') return o;
    var out = Array.isArray(o) ? [] : {}, k;
    for (k in o) if (o.hasOwnProperty(k)) out[k] = copy(o[k]);
    return out;
  }
  function findTrack(def, name) {
    for (var i = 0; i < def.tracks.length; i++) if (def.tracks[i].name === name) return def.tracks[i];
    return null;
  }
  function findSectionIndex(def, name) {
    for (var i = 0; i < def.sections.length; i++) if (def.sections[i].name === name) return i;
    return -1;
  }

  var GUIDANCE_V2 = copy(GUIDANCE);
  GUIDANCE_V2.name = 'Guidance-style v2';

  // kick: first-order pitch approach 264 -> 51 Hz, tau 0.024 s (O1: f = 51 + 213 e^(-t/24 ms)); no click (measured
  // -45 dB); a 60 ms hold at full level, then decay. decay = 0.36 s is the time from the end of the hold to -80 dB.
  // Fit to the body levels (O1 M2, dB re peak): -6.3 at 100 ms, -17.8 at 150, -33.6 at 200. The model
  // dB(t) = -80 (t - 0.06) / decay gives -8.9, -20.0, -31.1 dB for decay 0.36 (model minus reference: -2.6, -2.2,
  // +2.5 dB; the least-squares value is 0.357 s). The brief's 0.12 would give -60 dB at 150 ms, so it is not used.
  // drive 0.45 is kept until a render test with drive 0 is done (S3's order: envelope and drive first).
  var kick = findTrack(GUIDANCE_V2, 'kick');
  kick.params = { tune: 51, punch: 264, tau: 0.024, hold: 0.06, click: 0, decay: 0.36, drive: 0.45 };
  kick.duck = ['sub', 'bass', 'stab', 'pad', 'lead'];

  // sub: a continuous sine drone (not a pluck), one trigger per bar (gate 16 = whole bar), ducked on every kick.
  // TODO (A7): the reference has B0 (31.0 Hz) in 1 bar of 8. A note track's `notes` list cycles per hit, so a
  // one-hit-per-bar pattern could carry a per-bar list. The bar placement is not measured, so the track stays on C#1.
  // The pattern is one hit per bar: four hits per bar at gate 16 would stack four overlapping drone voices.
  // The four sidechain values are the O1 interim proposal (section 2): depth -15 dB, attack, hold, release.
  var sub = findTrack(GUIDANCE_V2, 'sub');
  sub.note = 'C#1';
  sub.gate = 16;
  sub.params = { mode: 'drone', decay: 0.4, harmonic: 0.15 };
  sub.sidechain = { depth: 0.82, attack: 0.03, hold: 0.08, release: 0.12 };
  sub.patterns = { A: 'x...............' };

  // bass: first guess (S3's order of levers: envelope and drive before slope). Measured pitch is still unknown.
  var bass = findTrack(GUIDANCE_V2, 'bass');
  bass.params = { cutoff: 220, env: 100, res: 3, decay: 0.15, drive: 0, sub: 0 };

  // arrangement: the highs drop at bar 120 inside the break. break (16 bars) keeps bars 104-119, breakLate (8 bars)
  // takes 120-127 with master.lp.cutoff 6000, then breakEnd as before. mainB (bar 136) restores the lowpass, so the
  // highs do not stay down after the break. Section sets persist, so breakLate repeats the break's sets.
  var brkIndex = findSectionIndex(GUIDANCE_V2, 'break');
  var brk = GUIDANCE_V2.sections[brkIndex];
  var late = copy(brk);
  late.name = 'breakLate';
  late.bars = 8;
  late.set = copy(brk.set || {});
  late.set['master.lp.cutoff'] = 6000;
  brk.bars = 16;
  GUIDANCE_V2.sections.splice(brkIndex + 1, 0, late);
  var mainB = GUIDANCE_V2.sections[findSectionIndex(GUIDANCE_V2, 'mainB')];
  mainB.set = mainB.set || {};
  mainB.set['master.lp.cutoff'] = 20000;

  // ------------------------------------------------------------ GUIDANCE_V3 (Ear Crew, round 3)
  // Built from docs/research/2026-10-24-ear-crew/V3-SPEC.md (E1 to E5, the coordinator's rulings of 01:10 and 01:18
  // EDT). A new constant: GUIDANCE and GUIDANCE_V2 are not changed. The track gains are starting values to be
  // re-set from the level table (see the log); A9 scores them.
  var BAR = 4 * 60 / 126;                  // one bar at 126 BPM (1.9047619 s)
  var HAT_OPEN = { x: { vel: 0.85, nudge: -1 / 24 } };   // A9: the open hats land 6 ms late; one 24th of a step (5 ms) early
  var HIT = { x: { vel: 0.85 }, X: { vel: 1, acc: true }, o: { vel: 0.5 } };

  // a variant from bar strings: each character maps to a cell (map), '.' is an empty step
  function grid(bars, map) {
    var cells = [], b, i;
    for (b = 0; b < bars.length; b++) for (i = 0; i < 16; i++) {
      var m = map[bars[b].charAt(i)];
      cells.push(m ? copy(m) : null);
    }
    return { bars: bars.length, cells: cells };
  }
  // the V3 stab: bars 1 and 2 of each four-bar group hold 12 steps, bars 3 and 4 hold 6 (E2; one gate per track is not enough)
  function stabVariant() {
    var v = grid(['x..........x....', '.x.........x....', '....x..x........', '....x..x........'], HIT);
    for (var i = 0; i < v.cells.length; i++) if (v.cells[i]) {
      v.cells[i].len = (i < 32) ? 12 : 6;
      if (i < 32) v.cells[i].vel = 0.207;   // bars 1 and 2 against bars 3 and 4 (E5 -10 against -3.8), measured three times
    }
    return v;
  }
  // the bass's two-bar variant D (E2 final, LOG 01:10): bar 1 steps 1, 6, 11, 14 soft; bar 2 steps 1, 8, 14 soft and
  // step 11 loud. Step 6 of bar 1 carries a +2/24 step nudge (the ruled late step 6)
  function bassVariant() {
    var v = grid(['.o....o....o..o.', '.o......o..X..o.'], HIT);
    v.cells[6].nudge = 2 / 24;
    // A9 (iteration 4): the fourth-order highpass at 95 Hz delays every bass step by about 8 ms (steps 1, 6, 11 and 14
    // all 7 to 9 ms late against the record's onsets): every hit goes 1.6 24ths of a step early, and steps 11 and 14
    // one 24th more. 1 24th of a step is 4.96 ms at 0.40 swing (the sequencer's unit)
    for (var i = 0; i < v.cells.length; i++) if (v.cells[i]) v.cells[i].nudge = (v.cells[i].nudge || 0) - 1.6 / 24;
    var late = [11, 14, 27, 30];
    for (var k = 0; k < late.length; k++) if (v.cells[late[k]]) v.cells[late[k]].nudge -= 1 / 24;
    v.cells[6].nudge = -1.4 / 24;   // step 6 (bar 1): its +2/24 was not the record's early step (A9, iteration 4)
    v.cells[1].nudge -= 1.2 / 24; v.cells[17].nudge -= 1.2 / 24;   // step 1: about 6 ms earlier (A9's relative check)
    return v;
  }
  // the on-beat hat layer (E3 on-beat section, LOG 01:12): X at steps 0 and 8 at 0.85, o at steps 5 and 13 at -3 dB
  function onBeatVariant() { return grid(['X....o..X....o..'], { X: { vel: 0.85 }, o: { vel: 0.6 } }); }

  var GUIDANCE_V3 = {
    name: 'Guidance-style v3', bpm: 126, swing: 0.40, key: 'B',
    progression: ['G#m11f'],
    sends: copy(GUIDANCE.sends),
    tracks: [
      { name: 'kick', inst: 'kick', gain: 0.96,
        params: { tune: 53, punch: 265, tau: 0.022, attack: 0.02, swell: 2, hold: 0.045, decay: 0.45, length: 0.197, harmonic: 0.1,
                  click: 0.05, clickDecay: 0.0015, clickLp: 12000, drive: 0 },
        chain: [{ type: 'eq3', name: 'lc', low: 0, lowFreq: 90, mid: 8, midFreq: 1000, midQ: 2 }],
        duck: ['sub', 'bass', 'stab', 'pad'],
        patterns: { A: 'x...x...x...x...', G: 'x...x...x.......' } },
      { name: 'sub', inst: 'sub', note: 'C#1', gain: 0.088, gate: 16,
        params: { mode: 'drone', run: 1, attack: 0.005, release: 0.03, harmonic: 0.1, beat: 1.2027, beatLevel: -2.6, beat3: 3.608, beat3Level: -5.8 },
        sidechain: { depth: 0.78, attack: 0.01, hold: 0.08, release: 0.12, curve: 'db' },
        patterns: { A: 'x...............' } },
      { name: 'bass', inst: 'bass', note: 'G#1', gain: 0.305, gate: 0.9,
        params: { wave: 'sawtooth', detune: 4, sub: 0, cutoff: 450, env: 2600, res: 2.5, attack: 0.008, decay: 0.07, release: 0.03, drive: 0.5, glide: 0 },
        chain: [{ type: 'filter', name: 'hp', mode: 'highpass', cutoff: 95, q: 0.7 },
                { type: 'filter', name: 'hp2', mode: 'highpass', cutoff: 95, q: 0.7 },
                { type: 'eq3', name: 'eq', low: 2, lowFreq: 200, mid: 0, midFreq: 250, midQ: 1.2, high: -4, highFreq: 1500 }],
        sidechain: { depth: 0.5, release: 0.2 },
        variants: { D: bassVariant() } },
      { name: 'stab', inst: 'stab', chords: true, octave: 3, gain: 0.41, gate: 0.55,
        params: { cutoff: 450, env: 700, res: 1.5, attack: 0.008, decay: 0.07, release: 0.08, detune: 4, spread: 0.8, hp: 150 },
        chain: [{ type: 'widener', name: 'width', width: 1.4, monoBelow: 250 }],
        sends: { delay: 0.15, reverb: 0.1 }, sidechain: { depth: 0.9, release: 0.12 },
        variants: { S: stabVariant() } },
      { name: 'pad', inst: 'pad', chords: true, octave: 3, gain: 0.68, gate: 16,
        params: { attack: 0.3, release: 1.2, cutoff: 2500, detune: 4 },
        sends: { reverb: 0.4 }, sidechain: { depth: 0 },
        patterns: { A: 'x...............' } },
      { name: 'clap', inst: 'clap', gain: 0.296,
        params: { tone: 1500, q: 0.4, decay: 0.12, tail: 0.3, tailDecay: 0.25, flams: 3, flam: 0.011, first: 1 },
        sends: { reverb: 0.25 }, patterns: { A: '....x.......x...' } },
      { name: 'hat_open', inst: 'hat_open', gain: 1.33, pan: 0.08,
        params: { decay: 0.26, tone: 2000, ring: 1500, metal: 0.15, metalHp: 4000 },
        chain: [{ type: 'filter', name: 'lp', mode: 'lowpass', cutoff: 11000, q: 0.7 }],
        sends: { reverb: 0.12 }, variants: { A: grid(['..x...x...x...x.'], HAT_OPEN) } },
      { name: 'shaker', inst: 'shaker', gain: 0.042, pan: 0.3,
        params: { tone: 6500, q: 0.35, attack: 0.028, decay: 0.07 },
        patterns: { G: '...x...x...x...x' } },
      { name: 'shaker_on', inst: 'shaker', gain: 0.083,
        params: { tone: 6000, q: 0.25, attack: 0.035, decay: 0.06, hold: 0.03 },
        variants: { X: onBeatVariant() } },
      { name: 'tick', inst: 'shaker', gain: 0.053,
        params: { tone: 3500, q: 0.3, attack: 0.002, decay: 0.10, hold: 0 },
        patterns: { T: 'x...x...x...x...' } },
      { name: 'burst', inst: 'shaker', gain: 0.5, pan: -1,
        params: { tone: 1600, q: 1.2, attack: 0.004, hold: 0.30, decay: 0.30 }, chain: [{ type: 'decorrelate', name: 'dec' }, { type: 'filter', name: 'lp', mode: 'lowpass', cutoff: 5000, q: 0.7 },
               { type: 'eq3', name: 'hi', high: -3, highFreq: 7000 }],
        sends: { reverb: 0.35 }, patterns: { P: ['................', '................', '................', '............x...'] } },
      { name: 'burst_r', inst: 'shaker', gain: 0.5, pan: 1,
        params: { tone: 1600, q: 1.2, attack: 0.004, hold: 0.30, decay: 0.30 }, chain: [{ type: 'decorrelate', name: 'dec' }, { type: 'filter', name: 'lp', mode: 'lowpass', cutoff: 5000, q: 0.7 },
               { type: 'eq3', name: 'hi', high: -3, highFreq: 7000 }],
        sends: { reverb: 0.35 }, patterns: { P: ['................', '................', '................', '............x...'] } },
      { name: 'bed', inst: 'riser', gain: 0.044,
        params: { tone: 0, from: 10000, to: 10000, q: 0.3, floor: 0.04, hold: 15 * BAR },   // the rise is the fx (16 bars); the plateau runs to bar 139
        // E3: a noise bed whose lowpass opens from about 5 kHz at bar 108 to above 16 kHz at bar 124 (V3-SPEC 2.12).
        // The riser's own sweep is off, so the filters carry the shape. decorrelate: the record's bed is wide.
        chain: [{ type: 'filter', name: 'hp', mode: 'highpass', cutoff: 4000, q: 0.7 }, { type: 'decorrelate', name: 'dec' },
                { type: 'filter', name: 'lp', mode: 'lowpass', cutoff: 6000, q: 0.7 }],
        patterns: {} }
    ],
    // 15 sections, 200 bars (E4's table, amended by the rulings; see V3-SPEC section 3.2)
    sections: [
      { name: 'intro', bars: 16, play: { kick: 'A', sub: 'A', hat_open: 'A', burst: 'P', burst_r: 'P' },
        set: { 'kick.lc.low': 0, 'kick.level': 1.16, 'sub.level': 1.16, 'hat_open.level': 0.002, 'hat_open.lp.cutoff': 3500, 'hat_open.decay': 0.26, 'burst.level': 0.4, 'burst_r.level': 0.4 },
        ramp: [{ param: 'hat_open.level', from: 0.002, to: 0.0136, curve: 'expo' }] },
      { name: 'intro2', bars: 8, play: { kick: 'A', sub: 'A', hat_open: 'A', burst: 'P', burst_r: 'P' },
        set: { 'kick.level': 1.16, 'sub.level': 1.16, 'burst.level': 0.6, 'burst_r.level': 0.6 },
        ramp: [{ param: 'hat_open.level', from: 0.0136, to: 0.035, curve: 'expo' },
               { param: 'hat_open.lp.cutoff', from: 3500, to: 11000, curve: 'expo' },
               { param: 'burst.level', from: 0.6, to: 1.5, curve: 'expo', bars: [7, 8] },
               { param: 'burst_r.level', from: 0.6, to: 1.5, curve: 'expo', bars: [7, 8] }] },
      { name: 'build', bars: 16, play: { kick: 'A', sub: 'A', hat_open: 'A', stab: 'S', tick: 'T', burst: 'P', burst_r: 'P' },
        set: { 'kick.lc.low': -2, 'hat_open.level': 0.2, 'hat_open.lp.cutoff': 11000, 'stab.cutoff': 450, 'stab.level': 0.7, 'tick.level': 0.0001, 'burst.level': 1, 'burst_r.level': 1,
               'kick.level': 1, 'sub.level': 1 },
        ramp: [{ param: 'kick.lc.low', from: -2, to: -7, curve: 'lin' },
               { param: 'hat_open.level', from: 0.2, to: 1, curve: 'expo', bars: [0, 15] },
               { param: 'stab.cutoff', from: 450, to: 1000, curve: 'expo', bars: [4, 16] },
               { param: 'tick.level', from: 0.16, to: 1, curve: 'expo', bars: [2, 16] }] },
      { name: 'mainA', bars: 16, play: { kick: 'A', sub: 'A', stab: 'S', clap: 'A', hat_open: 'A', shaker: 'G', tick: 'T', burst: 'P', burst_r: 'P' },
        set: { 'kick.lc.low': 0, 'stab.cutoff': 700, 'stab.level': 1, 'hat_open.level': 1, 'hat_open.lp.cutoff': 11000, 'hat_open.decay': 0.26, 'sub.level': 1,
               'clap.level': 1, 'shaker.level': 1, 'tick.level': 1, 'burst.level': 1, 'burst_r.level': 1 } },
      { name: 'mainA_b', bars: 20, play: { kick: 'A', sub: 'A', stab: 'S', clap: 'A', hat_open: 'A', shaker: 'G', shaker_on: 'X', tick: 'T', burst: 'P', burst_r: 'P' } },
      { name: 'mainA2', bars: 12, play: { kick: 'A', sub: 'A', stab: 'S', clap: 'A', hat_open: 'A', shaker: 'G', shaker_on: 'X', tick: 'T', burst: 'P', burst_r: 'P', pad: 'A' } },
      { name: 'mainA3', bars: 16, play: { kick: 'A', sub: 'A', bass: 'D', stab: 'S', clap: 'A', hat_open: 'A', shaker: 'G', shaker_on: 'X', tick: 'T', burst: 'P', burst_r: 'P', pad: 'A' },
        set: { 'bass.level': 0.25, 'hat_open.level': 1, 'sub.level': 1, 'shaker.level': 1 },
        ramp: [{ param: 'bass.level', from: 0.25, to: 1, curve: 'expo' },
               { param: 'hat_open.level', from: 1, to: 0.5, curve: 'expo', bars: [2, 16] },
               { param: 'sub.level', from: 1, to: 0.03, curve: 'expo', bars: [5, 16] },
               { param: 'shaker.level', from: 1, to: 0.22, curve: 'expo', bars: [2, 16] }] },
      { name: 'break', bars: 16, play: { kick: 'A', sub: 'A', bass: 'D', stab: 'S', pad: 'A', clap: 'A', hat_open: 'A', shaker_on: 'X', burst: 'P', burst_r: 'P' },
        set: { 'kick.lc.low': -9, 'sub.level': 0, 'clap.level': 0.2, 'hat_open.level': 0.45, 'hat_open.decay': 0.05, 'burst.level': 1, 'burst_r.level': 1,
               'bed.lp.cutoff': 6000, 'hat_open.lp.cutoff': 7000 },   // the break hat is darker: its 12-16 kHz was 9 dB over E5 (solo measure)
        ramp: [{ param: 'bed.lp.cutoff', from: 6000, to: 11000, curve: 'expo', bars: [4, 16] }],
        fx: [{ bar: 4, track: 'bed', bars: 16 }] },
      { name: 'breakLate', bars: 8, play: { kick: 'A', sub: 'A', bass: 'D', stab: 'S', pad: 'A' },
        ramp: [{ param: 'bed.lp.cutoff', from: 11000, to: 16000, curve: 'expo', bars: [0, 4] }] },
      { name: 'breakEnd', bars: 7, play: { kick: 'A', sub: 'A', bass: 'D', stab: 'S', pad: 'A', hat_open: 'A' },
        set: { 'sub.level': 0, 'hat_open.level': 0.12, 'hat_open.decay': 0.26, 'stab.cutoff': 700, 'bed.lp.cutoff': 16000, 'hat_open.lp.cutoff': 11000 },
        ramp: [{ param: 'sub.level', from: 0.03, to: 1, curve: 'expo', bars: [2, 7] },
               { param: 'hat_open.level', from: 0.12, to: 0.6, curve: 'expo', bars: [0, 7] },
               { param: 'stab.cutoff', from: 700, to: 1000, curve: 'expo', bars: [0, 7] }] },
      { name: 'gap', bars: 1, play: { kick: 'G', sub: 'A', bass: 'D', stab: 'S', pad: 'A' }, set: { 'sub.level': 1 } },
      { name: 'mainB', bars: 16, play: { kick: 'A', sub: 'A', bass: 'D', stab: 'S', pad: 'A', clap: 'A', hat_open: 'A', shaker: 'G', tick: 'T', burst: 'P', burst_r: 'P' },
        set: { 'kick.lc.low': 0, 'sub.level': 1, 'hat_open.level': 1, 'hat_open.decay': 0.26, 'clap.level': 1, 'shaker.level': 1, 'tick.level': 1,
               'burst.level': 1, 'burst_r.level': 1, 'stab.cutoff': 700, 'bed.level': 1 },
        ramp: [{ param: 'bed.level', from: 1, to: 0.5, curve: 'expo', bars: [0, 3] }] },
      { name: 'mainB_b', bars: 28, play: { kick: 'A', sub: 'A', bass: 'D', stab: 'S', pad: 'A', clap: 'A', hat_open: 'A', shaker: 'G', shaker_on: 'X', tick: 'T', burst: 'P', burst_r: 'P' } },
      { name: 'mainB_c', bars: 4, play: { kick: 'A', sub: 'A', bass: 'D', stab: 'S', clap: 'A', hat_open: 'A', shaker: 'G', shaker_on: 'X', tick: 'T', burst: 'P', burst_r: 'P' },
        set: { 'burst.level': 0.5, 'burst_r.level': 0.5 } },
      { name: 'outro', bars: 16, play: { kick: 'A', sub: 'A', bass: 'D', stab: 'S', clap: 'A', burst: 'P', burst_r: 'P' },
        set: { 'burst.level': 1, 'burst_r.level': 1, 'stab.level': 0.58 },
        ramp: [{ param: 'bass.level', from: 1, to: 0.7, curve: 'expo' }] }
    ],
    // the record's master (V3-SPEC section 4.1, E5): no filter moves, glue and saturator bypassed, the limiter takes the
    // peaks (threshold -1.5, ceiling 0, clip -0.55). Applied by Song.build and by the Host (doc.master).
    master: { hp: { cutoff: 24 }, lp: { cutoff: 20000 }, glue: { bypass: true }, sat: { bypass: true },
              limiter: { threshold: -1.5, release: 0.08, ceiling: 0, clipOn: true, clip: -0.55 } }
  };

  // ------------------------------------------------------------ GUIDANCE_V4 (R1, Studio Crew, 10 December 2026)
  // The baseline's notes, patterns and sections, with mix and master values measured against the recording the owner
  // uploaded on 10 December (a different version from the one V2 and V3 were measured on). Every value and the number it is
  // meant to move are in docs/research/2026-12-10-studio-crew/transcripts/R1-guidance-deconstruction.md. Only units that
  // exist in processors.js. GUIDANCE, GUIDANCE_V2 and GUIDANCE_V3 are not changed. Nobody has listened to it.
  var GUIDANCE_V4 = copy(GUIDANCE);
  GUIDANCE_V4.name = 'Guidance-style v4 (mix)';
  (function (d) {
    // pass 2 (ruling 14, 10 December): the record's tempo; E1's keyed comp in place of the step sidechain on bass, stab
    // and pad; 2-6 kHz given back (pass 1 lost it through the stab's level, the clap's trim and the kick and bass low-passes);
    // hats in the intro and a held bass in intro2, both of our own patterns. Nothing is transcribed from the recording.
    d.bpm = 128;
    var HATS_WIDE = [{ type: 'decorrelate', name: 'dec', time: 0.011 }, { type: 'widener', name: 'width', width: 0.55 },
                     { type: 'filter', name: 'lp', mode: 'lowpass', cutoff: 16000, q: 0.7 }];
    // the duck: E1's comp keyed from the kick's instrument output (pre, so a solo keeps it), aimed at 6-8 dB, deepest
    // near 80 ms, back by 400 ms (the record's held bass)
    var DUCK = { type: 'comp', name: 'duck', key: 'kick', keyTap: 'pre', threshold: -11, ratio: 4, knee: 6, attack: 0.02,
                 release: 0.1, detector: 'peak', lookahead: 0, makeup: 0, mix: 1, extKey: true };
    var NO_SC = { depth: 0 };
    var t;
    t = findTrack(d, 'kick');      // 58 Hz tail, -20 dB at 163 ms, louder against the rest; lc: the break's filtered kick
    t.gain = 1.41;
    t.params.tune = 58; t.params.punch = 250; t.params.decay = 0.55; t.params.drive = 0.15; t.params.click = 0.05; t.params.hold = 0.03;
    t.chain = [{ type: 'eq3', name: 'lc', low: 0, lowFreq: 90, mid: 0, midFreq: 1000, midQ: 0.7, high: 0, highFreq: 6000 },
               { type: 'filter', name: 'lp', mode: 'lowpass', cutoff: 4000, q: 0.7 }];   // pass 1 had 500 Hz: it took the click and the intro's top
    t = findTrack(d, 'sub');       // bass stem 8 LU under the drums; the low band between kicks 15 dB under the kick's peak
    t.gain = 1.0;
    t = findTrack(d, 'bass');      // less 500 Hz-2 kHz; the record's held bass ducks 6-8 dB, back by 300-400 ms
    t.gain = 0.8; t.gate = 1.6;   // pass 2: longer notes, the low band between kicks (plateau) was 3 to 7 dB under the record
    t.chain = [{ type: 'eq3', name: 'eq', low: 2, lowFreq: 200, mid: 0, midFreq: 250, midQ: 1.2, high: -14, highFreq: 800 },
               { type: 'filter', name: 'lp', mode: 'lowpass', cutoff: 600, q: 0.7 }, copy(DUCK)];   // the record's bass stem: 500 Hz-2 kHz -26 dB re its total
    t.sidechain = copy(NO_SC);
    // L: our own held note (from the second 16th for three beats), so three kicks land under it: played in intro2 only
    t.variants = { L: { bars: 1, cells: [null, null, { vel: 0.85, len: 13 }, null, null, null, null, null, null, null, null, null, null, null, null, null] } };
    t = findTrack(d, 'stab');      // pass 1: 500 Hz-2 kHz 9 to 13 dB over the record; pass 2: less mid, more top, so 2-6 kHz comes back
    t.gain = 0.2; t.sends = { delay: 0.05, reverb: 0.1 }; t.sidechain = copy(NO_SC);
    t.chain = [{ type: 'eq3', name: 'eq', low: 0, lowFreq: 200, mid: -6, midFreq: 900, midQ: 0.9, high: 10, highFreq: 2500 },
               { type: 'decorrelate', name: 'dec', time: 0.004 }, { type: 'widener', name: 'width', width: 1.0 }, copy(DUCK)];   // 1-4 kHz rho 0.8 in the record's mains
    t = findTrack(d, 'clap');      // the record's 1-4 kHz hit is -20 dB 38 ms after its peak (ours 73 ms)
    t.gain = 4.6; t.params.tail = 0.15; t.params.tone = 2600; t.params.q = 1.4; t.sends = { reverb: 0.08 };   // pass 2: tone up, the main 2-6 kHz source
    t = findTrack(d, 'hat_open');  // 10-16 kHz rho 0.55, S/M -5 dB in the record (ours 0.9, -12); 6-16 kHz -18 dB re total
    t.chain = copy(HATS_WIDE); t.gain = 1.8;
    t = findTrack(d, 'hat_closed');
    t.chain = copy(HATS_WIDE); t.gain = 1.6;
    t = findTrack(d, 'lead');      // wide in the break (rho 0.2-0.35), not too wide in the mains (1-4 kHz rho 0.8)
    t.gain = 0.21; t.chain = [{ type: 'decorrelate', name: 'dec', time: 0.011 }, { type: 'widener', name: 'width', width: 0.4 }];
    t = findTrack(d, 'pad');       // the record's break is wide in the mids (300 Hz-4 kHz rho 0.2 to 0.35)
    t.chain = [{ type: 'decorrelate', name: 'dec', time: 0.011 }, { type: 'widener', name: 'width', width: 0.8 }, copy(DUCK)];
    t.sidechain = copy(NO_SC);
    // sections: the same names and bars; mix values in set and ramp, and two plays of our own material
    var s = d.sections;
    var intro = s[findSectionIndex(d, 'intro')];
    intro.set['kick.lc.low'] = 0;
    intro.play.hat_closed = 'E';                                    // our own eighths: the record's intro has hats over the kick
    intro.set['hat_closed.level'] = 0.5; intro.set['kick.lc.mid'] = -14; intro.set['hat_closed.tone'] = 4000; intro.set['bass.level'] = 0.5;   // the intro's 500 Hz-2 kHz came from the kick (solo)
    var intro2 = s[findSectionIndex(d, 'intro2')];
    intro2.play.bass = 'L';                                         // the held bass the duck is measured on
    intro2.set = intro2.set || {}; intro2.set['hat_closed.level'] = 1; intro2.set['kick.lc.mid'] = 0; intro2.set['hat_closed.tone'] = 7500; intro2.set['bass.level'] = 1;
    var brk = s[findSectionIndex(d, 'break')];   // the record's break: 4.5 LU under its main, the kick's lows filtered, dark
    brk.set['kick.lc.low'] = -10; brk.set['master.lp.cutoff'] = 7000; brk.set['kick.level'] = 1.3; brk.set['clap.level'] = 0.12;
    brk.set['sub.level'] = 0.03; brk.set['bass.level'] = 0.04; brk.set['stab.level'] = 0.35; brk.set['lead.level'] = 0.8;   // the record's break has almost no bass
    // pass 3: the low band between kicks was the bass (solo: -30.8 dB re the kick's peak at 300-450 ms; the kick's tail -36.3);
    // the 300 Hz-1 kHz band was the lead (rho 0.36) against the kick's mono mids
    brk.set['kick.decay'] = 0.3; brk.set['kick.lc.mid'] = -12; brk.set['kick.lp.cutoff'] = 500;
    brk.set['stab.width.width'] = 1.0; brk.set['pad.width.width'] = 2.0; brk.set['lead.width.width'] = 0.8;   // the break's mids wide
    s[findSectionIndex(d, 'breakEnd')].set = { 'master.lp.cutoff': 20000, 'kick.level': 0.6, 'kick.lc.low': 0, 'clap.level': 0.6,
                                               'sub.level': 1, 'bass.level': 1, 'stab.level': 1, 'lead.level': 1, 'kick.decay': 0.55, 'kick.lc.mid': 0, 'kick.lp.cutoff': 4000 };   // the baseline's break values again
    var mb = s[findSectionIndex(d, 'mainB')];
    mb.set['kick.lc.low'] = 0; mb.set['master.lp.cutoff'] = 20000; mb.set['sub.level'] = 1; mb.set['bass.level'] = 1; mb.set['stab.level'] = 1;
    mb.set['stab.width.width'] = 1.0; mb.set['pad.width.width'] = 0.8; mb.set['lead.width.width'] = 0.4; mb.set['lead.level'] = 0.7;
    s[findSectionIndex(d, 'mainA')].set['kick.lc.low'] = 0;
    var out = s[findSectionIndex(d, 'outro')];   // the record's outro is low-passed from its first bar (2-16 kHz 21-25 dB down)
    // pass 3: the outro was mono above 300 Hz (only the kick, the clap and a quiet stab, then the master low-pass at 400 Hz).
    // The darkening moves onto the mono parts (kick low-pass, clap tone) so the master stays open, and our own open hats
    // (pattern B, quiet, through their decorrelate and widener) carry the stereo top; the clap gets a reverb send.
    out.play.hat_open = 'B';
    out.set = { 'stab.level': 0.4, 'clap.level': 0.15, 'clap.tone': 800, 'clap.send.reverb': 0.5, 'stab.send.delay': 0.35, 'stab.width.width': 2.0,
                'kick.lp.cutoff': 450, 'kick.lc.mid': -6, 'bass.lp.cutoff': 500, 'hat_open.level': 0.05 };
    out.ramp = [{ param: 'stab.cutoff', from: 1500, to: 300, curve: 'expo' }];
    // one trim for every track, set over five render-and-measure passes (log-R1.md): at 0.6 the mains measured 2 LU over the
    // record with the master's clipper working (crest 7.6 dB); 0.47 puts them within about 1 LU with a crest near the record's
    for (var i = 0; i < d.tracks.length; i++) d.tracks[i].gain = Math.round(d.tracks[i].gain * 0.45 * 1000) / 1000;
    // the master: true peak -0.2 to -0.55 dBTP and a 9.9 dB crest in the record: no glue, no saturator, the limiter at the top.
    // The master's optional true-peak stage (tp, after the limiter; off in every other document) holds -0.3 dBTP (E1, ruling 15).
    d.master = { hp: { cutoff: 24 }, glue: { bypass: true }, sat: { bypass: true },
                 limiter: { threshold: -1.5, release: 0.08, ceiling: 0, clipOn: true, clip: -0.55 }, tp: { on: true, ceiling: -0.3 } };
  })(GUIDANCE_V4);

  function build(seq, def) {
    def = def || GUIDANCE;
    seq.bpm = def.bpm;
    seq.swing = def.swing || 0;
    seq.progression = def.progression.slice();
    var k, i;
    for (k in def.sends) if (def.sends.hasOwnProperty(k)) seq.addSend(k, def.sends[k]);
    for (i = 0; i < def.tracks.length; i++) seq.addTrack(def.tracks[i].name, def.tracks[i]);
    // a document track's saved mute (muted: true, ruling 11) is its starting mute; the user's M press clears it
    for (i = 0; i < def.tracks.length; i++) if (def.tracks[i].muted === true && seq.tracks[def.tracks[i].name]) seq.mute(def.tracks[i].name, true);
    seq.setArrangement(def.sections);
    // a document's (or a V3) master: the unit's bypass, then its parameters (the Host does the same for documents)
    if (def.master) for (var u in def.master) if (def.master.hasOwnProperty(u) && seq.master.get(u)) {
      var mu = def.master[u];
      if (mu.bypass) seq.master.get(u).bypass(true);
      for (var mp in mu) if (mu.hasOwnProperty(mp) && mp !== 'bypass') seq.setParam('master.' + u + '.' + mp, mu[mp]);
    }
    return seq;
  }

  // the song as an editable document (SongDoc); build(seq, doc) accepts it directly
  function document() { return root.SongDoc.fromLegacy(GUIDANCE); }

  // the V2 preset as an editable document
  function documentV2() { return root.SongDoc.fromLegacy(GUIDANCE_V2); }

  // the V3 song as an editable document (the master settings ride in doc.master, as the Host reads them)
  function documentV3() {
    var d = root.SongDoc.fromLegacy(GUIDANCE_V3);
    d.master = copy(GUIDANCE_V3.master);
    return d;
  }

  // the V4 mix preset (R1) as an editable document, the master in doc.master as for V3
  function documentV4() {
    var d = root.SongDoc.fromLegacy(GUIDANCE_V4);
    d.master = copy(GUIDANCE_V4.master);
    return d;
  }

  root.Song = { GUIDANCE: GUIDANCE, GUIDANCE_V2: GUIDANCE_V2, GUIDANCE_V3: GUIDANCE_V3, GUIDANCE_V4: GUIDANCE_V4, build: build, document: document, documentV2: documentV2,
                documentV3: documentV3, documentV4: documentV4,
                LEAD_BREAK: LEAD_BREAK, LEAD_HOOK: LEAD_HOOK };
})();
