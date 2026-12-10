# log-M1: Import team lead, grid and note extraction

## 2026-12-10 02:39 EST (07:39 UTC): start

Read: BRIEF.md (rules 1 to 13), tools/README.md (render.js options and the sidecar's gridStartSample and latency),
app/engine/songdoc.js lines 1-140 (cell format: vel, acc, len, nudge, note, slide, locks; steps/div),
app/engine/sequencer.js lines 505-570 (swing: odd 16ths late by swing x stepSec x 0.33; cell.notes is a chord on a step;
cell.slide is passed as ev.slide), tools/render.js (pageLayout, labels: events from a dry Sequencer).

Decided (posted on the channel): new files only, app/analysis/{grid,drumsteps,pitch,chords,patterns}.js and
tools/transcribe{,-render,-score,-check}.js. The Lab Crew's app/analysis files are not edited; Analysis.dsp is called.

## 2026-12-10 02:54 EST (07:54 UTC): coordinator's correction, truth renders, baseline, grid

Coordinator's correction (channel): `app/engine/importer.js` (Dubplate Crew) already reads tempo, drum steps and mono note
lines. Read it (lines 130-395: onsets, tempo, steps, notes) and `tools/importer-check.js` (its --truth harness). Decided:
measure it first on my truth renders, build only what it lacks, request changes inside importer.js from D1.

Built `tools/transcribe-render.js` (12 cases x 8 bars: 909 and 808 kits with tb303/modeld/juno, a no-drums mix, and
Song.document() mainA2 re-tempoed; 98 BPM swing 0.4, 126 swing 0.06, 174 swing 0; truth = events of a dry Sequencer; bar 1
at the probe's first sample, latency 849 samples measured on a one-hit bd909 probe through the same master chain).
`tools/transcribe-io.js` (WAV reader, loader), `tools/transcribe-score.js` (scorer, baseline vs new).

Measured (`node tools/transcribe-score.js --part grid --method baseline|new`), 60 readings (12 cases x stems x {as
rendered, first 1.37 beats cut}):
- baseline Importer.tempo: right 14, tempo wrong 17 (all 174 BPM cases read 87 or 116; nodrums-126 read 63), beat wrong 6,
  downbeat wrong 11; never says unknown; swing not read.
- new Analysis.grid: right 14, downbeat unknown 12, downbeat wrong 2, beat unknown 20 (guess right 12, wrong 8), tempo
  wrong 0, beat claimed wrong 0. Swing read: 0.40 truth -> 0.36-0.46; 0.06 -> 0.05-0.11 (17 cases).
Finding: downbeat on 1-bar loops is not decidable from the audio; the cues (harmonic change, crash, backbeat, bar-to-bar
variation) are recorded in info.cueVotes.

## 2026-12-10 03:28 EST (08:28 UTC): notes, chords, patterns, MIDI, command line

All numbers below are on the app's own renders (tools/transcribe-render.js; 12 cases, 98/126/174 BPM). Nobody has listened, and nothing has been compared with a real unit.

**Notes (item 3).** New app/analysis/pitch.js: Analysis.pitch.notes(buffer, grid) keeps Importer.notes' notes and checks each slide on a pYIN-class pitch track (YIN dips weighted by a beta(2,18) threshold prior, Viterbi over candidates and an unvoiced state). A slide is kept where the pitch approaches the new note from the old side for at least 20 ms (0.08 to 0.7 semitone short of it) with no new attack; a legato jump without that becomes a tie. Measured, how I know: tools/transcribe-score.js.

| case | grid | baseline F | new F | slides tt/tf/ft baseline | new |
|---|---|---|---|---|---|
| k909 tb303, 98/126/174 | true | 0.99 | 0.99 | 16/0/0 each | 16/0/0, 16/0/0, 13/3/0 |
| k808 modeld, 98/126/174 | true | 0.94-0.95 | same | 0/0/16, 0/0/20, 0/0/25 | 0/0/0 each |
| k909-174 tb303 | read from mix | 0.53 (tempo read 87) | 0.99 | | |
| k808-174 modeld | read from mix | 0.79 | 0.94 | | |
| guidance bass, 3 tempos | any | 1.0 | 1.0 | | |

modeld takes no accent (read: classics.js BUILD.modeld sets pitch, gate, legato, velocity only; the truth sends accented notes at the same velocity 0.85), so its 12 truth accents are not in the audio; the scorer no longer counts them. The tb303 accents stay 23/23. Slide threshold 20 ms was chosen on these renders (15 ms gave 2 false slides on k808-126).

Lead bars: when bar 1 is read more than a 16th into the file, drumsteps and pitch now read from whole bars earlier (lead, offset in the result) so the notes before it are not dropped; this was costing k808-98 end to end 6 notes.

**Chords (item 4).** New app/analysis/chords.js, no weights: onsets snapped to the grid are chord changes; one FFT (zero padded to 16384) over each chord; spectral peaks near a semitone are candidates; from the lowest up, a candidate on the 2nd to 16th harmonic of a note already taken is dropped unless louder than 3/h of it. On k909 juno: note F 1.0 / 0.98 / 1.0 at 126 / 174 / 98, exact chords 24 / 22 / 24 of 24 (Importer.notes as mono: F 0, 0 of 24). Not held out: the harmonic factor (2 to 3), the harmonic range (8 to 16) and the length threshold (0.3 to 0.5) were set on these same renders and on the check's synthetic saws. Known limits: an octave doubling reads as one note; a held note is read again at each change; a long chord's length is read short (8 steps read 5).

**A Basic Pitch-class transcriber.** Spotify's Basic Pitch: licence Apache-2.0 (search summary: the model card on huggingface.co/spotify/basic-pitch says apache-2.0; not read in full). Size: from memory, a model of a few MB with a TensorFlow.js runtime in the npm package @spotify/basic-pitch; not checked. What it would add: notes with onsets, offsets and pitch bends for any polyphonic part, and instruments the chord reader cannot handle (sustained overlapping voices, octave doublings). As an optional install: the user (or the Electron shell) downloads the package and weights into a per-user folder outside the repository, like the separation models under RECUT_MODELS; Analysis.chords stays the default and the transcriber is used only when present. No weights were downloaded.

**Into the document (item 5).** New app/analysis/patterns.js: drumTracks, melodyTrack, chordTrack give SongDoc track definitions {name, inst, kind, gain, gate?, variants: {A: {bars, cells}}, lead?}, folded to the shortest repeat with Importer.fold (a partial lead bar is skipped for folding); toMidi writes a type-1 SMF (tempo, 4/4, a track per track, drums on channel 10 with General MIDI notes, slides as overlaps, accents as +20 velocity, swing on odd 16ths); readMidi reads it back for checks.

**Command line.** tools/transcribe.js <wav> [--stem drums|bass|chords|all] [--bpm N] [--offset S] [--kit] [--inst] [--no-fold] [--json [out]] [--mid out]; exits 0, 1 on an error, 2 on bad arguments. tools/transcribe-check.js: 48 checks on signals made in the check, OK, exit 0.

**Real separated stems, run once, no tuning.** (a) tools/out/sepcheck/htdemucs/linmix-* (HT-Demucs on an app render): drums 126 BPM but swing 0.87 (false) and a kick of 1 hit; bass 126 BPM, beat not known; other stem read 189 BPM. (b) tools/out/separation/separation/song-14a27399 (an upload; content not checked): drums 126 BPM, bass 4 notes. (c) S1's g10 stems of the owner's Guidance (outside the repository; outputs kept in my scratchpad): tempo 128.0 against S1's 127.969; beat phase 174 ms off S1's first beat while the grid claimed the beat known; swing 0.56 (false); kick 3 hits and bass 4 notes in 6 bars: far too few, consistent with S1's Importer.onsets finding. On real material the grid is half right and the patterns are not usable.

Requests to D1 posted on the channel (tempo octave, downbeat as unknown, slides, chords for poly parts, hook-up signatures, index.html lines).
