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

## 2026-12-10 11:30 EST (16:30 UTC): resume, grid on real stems (swing, beat phase, downbeat)

**Reproduction first (synthetic audio only, made in tools/transcribe-check.js).** New helpers `realish()` (straight or swung sixteenths with onset smear and jitter, a kick with a long tail and a click, claps, a reverb made of four feedback combs, an off-beat bass, triplet hats, drop-outs before sections) and `verb()`. New rows: straight hats with one late position (swing must read 0), smeared straight sixteenths (swing <= 0.08, phase < 15 ms), swung 0.4 (read 0.4 +- 0.1), off-beat bass (must not claim a wrong beat), triplet hats at 125.276 (tempo +- 0.1), eighths only (tempo, swing 0), a Guidance-like case (bass changes on beat 1 with extra changes on beat 4 every third bar, drum jumps on bar 1: must settle, confidence >= 0.5), a Modus-like case (bass changes on beat 3 and on beat 4 in 80 % of bars: must say not settled, confidence <= 0.3, why contains 'bar 1: not settled'), and a steady loop (not settled, confidence 0). Against main 4b1010b's grid.js: 5 rows fail, exit 1 (late-one-position swing 0.57, smear swing 0.11, off-beat bass beat claimed at -224 ms, triplet hats read 187.915 BPM, no downbeat function). With my grid.js: `node tools/transcribe-check.js` -> OK: 64 checks passed, exit 0.

**Fixes in app/analysis/grid.js.** (1) Swing: hits grouped by sixteenth position; both odd positions need 4+ hits and lateness within 0.12 step of each other, else straight with a why line; below 0.05 reads 0; 0.85 or more adds 'a full shuffle, or triplet hits read on a straight grid'. (2) Tempo octave: x2 needs a fit 0.015 better; x1.5 needs 0.05 better and must keep the kicks on beats. (3) Beat known needs bright percussive evidence (air and high bands weighted against the loudest band, discounted by tonality), so an off-beat bass cannot claim the beat. (4) New `Analysis.grid.downbeat(g, {bass, drums, mix})`: counts bass pitch changes (or chroma changes without a bass) and drum level jumps by beat mod 4; a cue is decisive when its top beat has 5+ counts, 3 more than and twice the second, and 40 % of the total; settled only when decisive cues agree and no large cue leans elsewhere; confidence 1 - prod((second+1)/(top+1)), capped at 0.3 when blocked, 0 with no decisive cue. `read()` takes `o.bass` and `o.drums` and returns `downbeatConfidence`; the older cue vote may only claim bar 1 when the counted evidence does not lean elsewhere.

**The 174 ms phase error was not the grid's.** g10 is the Guidance excerpt starting at 60 s (envelope correlation 1.000 there). Against S1's whole-track engine beats g10's phase is -1.9 ms; the 174 ms came from S1's earlier heuristic first beat (0.214 s).

**Truth renders (60 readings, app renders with known truth).** Right (tempo, beat, bar 1 claimed and right) 5; tempo and beat right with bar 1 not claimed 23 (guess right 10, wrong 13); beat not known 20 (guess right 12, wrong 8); tempo wrong 0; bar 1 claimed wrong 0. Before: 14 right, one or two claimed wrong. Swing: the 0.06 truths mostly read 0; of the 0.4 truths k808-98 drums and nodrums-98 mix (two readings each) now read 0 (lost), the rest 0.36-0.42.

**Real stems (S1's separations, read-only outside the repository; tempo from 30 s excerpts at 0, 60, 150, 250 s, then whole files).**

| stem | tempo vs S1 | phase | swing | downbeat |
|---|---|---|---|---|
| Guidance drums, excerpts | within 0.03 BPM | -4.2 to +3.7 ms | 0 (was 0.53-0.69) | not known |
| Guidance drums + bass, whole | 127.972 | 0.0 ms | 0 | not settled, confidence 0; guess 3 beats after the engine's bar 1 (agrees with S1); bass changes by beat 141,141,72,142, drum jumps 2,0,0,4 |
| Modus drums, excerpts | within 0.03 BPM (x1.5 error gone) | -17.9 to +18.3 ms | 0.97-1.0, flagged possible triplets | excerpt at 60 s claims known |
| Modus drums + bass, whole | 125.276 | as above | as above | not settled; bass changes 120,53,111,106, drum jumps 2,1,0,0 |
| bass and other stems | some 96/192 BPM | some +-217-237 ms | some 0.29-0.56 | mostly beat not known; Guidance other @250 s and Modus other @0 and @250 s still claim a beat |

**Remaining, not fixed.** Beat claims on bass and other stems (read the grid from drums or the mix); Modus swing near 1 is unverified (true shuffle or triplet hats or a misread: nobody has listened); fewer bar-1 claims on renders; swing lost on k808-98 drums; my bass-change counts do not reproduce S1's (method unknown; the Guidance bass is a busy riff, so per-beat changes are near uniform). Answered D1 on the channel (signatures, when to trust swing and bar 1, an untested chords option guess). Nobody has listened, and nothing has been compared with a real unit.

## 2026-12-10 11:55 EST (16:55 UTC): chords on busy stems, and a section reader

**Chords on a busy stem.** A synthetic 'other'-like stem in tools/transcribe-check.js (busyStem): a 3- or 4-note pad changing every two bars (held with a slow attack, or struck each beat), a top line in eighths on chord tones an octave up, drums and a bass line bleeding at -20 dB RMS, a reverb (four combs, 1.6 s). Scored per read chord against the pad (a top-line note sounding then also counts right). Scratch runs over 16 bars (8 changes):

| case | options | chords | notes a chord | precision | pad recall | changes found |
|---|---|---|---|---|---|---|
| held pad | defaults | 44 | 4.55 | 0.78 | 1.00 | 3/8 |
| held pad | {maxNotes 4, noteFloor 0.2, hiHz 1500} | 44 | 3.73 | 0.95 | 1.00 | 3/8 |
| held pad | {held: true} (new) | 16 | 3.50 | 1.00 | 1.00 | 8/8 |
| pad struck each beat | defaults / guess / held | 77 / 77 / 16 | 4.42 / 3.57 / 3.88 | 0.89 / 0.97 / 1.00 | 0.95 / 0.82 / 1.00 | 8/8 each |
| bleed at -12 dB | defaults / guess / held | 112 / 112 / 18 | 5.76 / 3.96 / 3.67 | 0.64 / 0.90 / 0.99 | 0.94 / 0.90 / 1.00 | 7/8, 7/8, 8/8 |
| 100 BPM, 3 s reverb | defaults / guess / held | 55 / 55 / 17 | 4.71 / 3.91 / 3.88 | 0.87 / 0.96 / 0.94 | 0.99 / 0.90 / 1.00 | 3/8, 3/8, 8/8 |

So the earlier guess cuts the wrong notes but not the over-reading of changes; held mode (new in app/analysis/chords.js) fixes both on this material. It reads the notes held across beats (one FFT a beat), changes where two beats in a row differ from the running chord, keeps notes present in 70 % of the chord's beats (the loudest 4), strikes a chord longer than a bar again at each bar line, and reports stats.segmentsPerBar and chordLike (at most one change a bar). Check rows: 7 (the defaults over-read, held finds every change at about one chord a bar, held reads the pad notes, for both the held and the struck pad; one chord held for 8 bars is one segment).

Real 'other' stems, read-only, at S1's tempo and offset. No truth exists for them and nobody has listened:

| song | defaults | guess | held |
|---|---|---|---|
| Guidance (208 bars) | 751 chords, 5.88 notes, 12 pitch classes | 749, 3.79, 12 | 607 chords, 3.81 notes, 549 segments (2.6 a bar: chordLike false) |
| Modus (242 bars) | 751, 6.00, 10 | 751, 3.99, 9 | 243 chords, 3.99 notes, 2 segments: one chord, midi 65,69,71,72, held all song (chordLike true) |

Both songs give exactly 751 chords with the defaults, which looks like a cap on the onset count rather than a property of the music (not checked). Told D1 to pass {held: true} and to keep a part with chordLike false as a line or a sampler track, not as chords.

**Section reader.** New file app/analysis/sections.js, Analysis.sections.read(input, grid, o). It works per bar on a known grid. Features: four band levels, flux, a kick share and chroma, plus each stem's level and on/off when stems are given. Novelty is the larger of the 4-bar and 2-bar distances on fixed scales, so a flat song stays flat. A boundary is moved to the sharpest single-bar change within two bars, then to a multiple of 8, else 4, bars counted from a phrase phase. Off the 4-bar grid it needs 1.5 times the evidence. Confidence is given per boundary. Labels come from the similarity of section means; names ('intro', 'break', 'outro') are given only for a section with no kick. Check rows on synthetic material (madeSong: intro 8, main 16, break 8, main 16, outro 8), 18 in all:
- for mix, stems, and mix with stems: the four boundaries found within one bar, none false; mains A and A2 style; intro and break named; confidence of 0.5 or more;
- a steady loop is one section with confidence 0.2;
- the loop rising 2.5 dB stays one section;
- a 4-bar drop at 12 to 16 is found;
- phrases 2 bars off bar 1 are found at 6, 22, 30 and 46, with phase 2;
- a missing grid is an error.

The app's demo song was rendered whole (node tools/render.js --page app --bars 0:200, 126 BPM, bar 1 at sample 2927), mix only. Truth: 16, 24, 40, 72, 104, 128, 136, 184. Found: 16, 24, 40, 72, 104, 136, 184. That is 7 within one bar, 1 missed (128: the 8-bar breakEnd ramps down into 136) and 0 false. Labels: A, B, C, C2, D, E, D2, F (mainA reads like the build, and mainB like mainA2). The kick share reads 0.5 in many demo bars that have a kick on every beat, so it is unreliable on this render and gave no names there.

The two recordings, read-only, bar numbers from the engine's bar 1 (S1's offset). No truth exists; nobody has listened:
- Guidance mix: 64, 128, 152, 160, 185, 192.
- Guidance stems (drums, bass, other, vocals), and mix with stems: 48, 56, 64, 96, 128, 144, 152, 160, 185, 192.
- Modus mix: 16, 32, 40, 56, 76, 84, 92, 100, 108, 120, 128, 134, 140, 148, 158, 164, 172, 182, 192, 200, 206, 224. Those with confidence 0.7 or more: 16, 32, 40, 120, 128, 140.
- Modus stems, and mix with stems: 16, 32, 40, 56, 84, 95, 100, 105, 111, 120, 126, 136, 140, 159, 167, 172, 182, 192, 198, 204, 208, 216, 224, 230.
- Phrase phase: 0 on both songs.

Modus reads as many small changes. Whether these are real sections or the reader over-splitting an evolving track is unknown.

**Checks.** node tools/transcribe-check.js: OK, 89 checks passed, exit 0.

**Not done, noted.** Swing on the 808 render at 98 BPM is still lost. The kick share is unreliable on the demo render. Section names are rare. Labels are not checked against an arrangement. Nothing here has been listened to or compared with a real unit.

## 12:37 EST (17:37 UTC): drum reading on hard material, sections on crowded arrangements, the 751 chords

Nobody has listened to anything below. Nothing has been compared with a real unit. On the real recordings there is no truth.

**Where S1's two drum figures came from.** S1's REPORT.md files and log-S1.md show that both figures compare the Importer's drum tracks (importer.js, D1's) with S1's "second reading". That reading is onset counts per band of the drums stem: kick 0-150 Hz, snare 150-5000 Hz, hats above 6 kHz. S1 calls it "other methods, not ground truth".
- Guidance, kick: engine 4.0 hits a bar against S1's 6.3 onsets a bar, so precision 0.98 and recall 0.62.
- Modus, hats: engine 7.4 a bar against S1's 3.7, so precision 0.50 and recall 1.0. S1 says which is right is not established.
- Neither figure measured Analysis.drumSteps.

**Analysis.drumSteps on the real stems before this round:**
- Guidance: the kick was read as "tom" (4.00 a bar, on the beats), plus a "kick" at 2.09 a bar on sixteenth 1.
- Modus: hats 4.8 a bar, of which 1.10 a bar of "open hat" sat on the beat.

**Synthetic cases.** These are now in tools/transcribe-check.js, under "drums on hard material": 8 bars at 128 BPM, 8 cases, 3 rows each. The cases:
- a kick under a loud hat on the same step;
- a kick under a clap on the same step;
- a long pitched kick;
- a long kick with a 16th kick in its decay;
- hats in a long reverb;
- a sub swell on the step after each kick;
- a kick with a bright click, hats off the beat;
- ghost hats at -20 dB.

With the old drumsteps, 23 of those rows fail: the kick is missed or named tom, and hats are over-read (61 read for 32 true on the bright kick). With the new code, every case has kick, hat and clap precision and recall of 1. The ghost hats are not read: recall 0.33, or 0.64 with o.minAct 0.07, which also adds a few false snares in the reverb case.

**Fixes in app/analysis/drumsteps.js:**
- Bands below 150 Hz take their attack peak over 70 ms.
- The hat template is masked below 1.5 kHz.
- A tail rule: a low template that follows a brighter one on the next step is that hit's tail, and the kick attack is named kick.
- A click rule: a hat with a decay longer than 1.5 times the 90th percentile on non-kick steps is dropped on a kick step.
- Snare guards on kick steps and on hat steps.
- A sub-swell rule: a "kick" on the step after a kick with no rise above the sub is dropped.
- partOf needs 60 % overlap.
- o.minAct.

**Truth renders** (transcribe-score, 9 renders, mean F, old to new):

| Voice | Old | New |
|---|---|---|
| any | 0.963 | 0.971 |
| kick | 0.652 | 0.993 |
| snare | 0.651 | 0.678 |
| chh | 0.686 | 0.651 |
| ohh | 0.892 | 0.896 |
| tom | 0.716 | 0.835 |

**Real stems, per bar, no truth, before to after:**
- Guidance: kick 2.13 (mostly sixteenth 1) plus "tom" 4.00, to kick 4.03 (3.94 on the beats); snare 0.08 to 1.31; chh 2.59 to 2.52; ohh 2.69 to 2.67. Guidance's sixteenth-1 "kicks" were a sub swell: the sub band rises 7 dB and the bands above fall.
- Modus: kick 4.00 to 4.18; snare 2.80 to 2.96; chh 2.57 to 2.69; ohh 2.24 (1.10 on the beat) to 1.99 (0.87 on the beat); tom 0.15 to 1.00 (unexplained). Hats total 4.68 a bar, against S1's 3.7 and the Importer's 7.4.

**Sections, crowded.** I made a synthetic song with sections of 16, 16, 8 and 24 bars. Inside them, hats, a second percussion line and the bass enter and leave every 2 or 4 bars, and each 8 ends in a fill.
- The old reader gave 8, 15, 32 and 39: one false boundary, and two placed on the fills.
- Changes to app/analysis/sections.js:
  - A 2-bar novelty counts only when the next 4 bars hold steady (o.hold 4, o.holdTol 0.5).
  - A boundary moves to a bar within two whose next 4 bars are steadier, so it lands after a fill.
- The new reader gives 16, 32 and 40 exactly.
- A harder variant (louder hats and a third line) misses 16, before and after.
- The demo render is still 7 of 8 within one bar, 0 false.

Real recordings, number of boundaries, old to new:

| Recording | Old | New |
|---|---|---|
| Guidance mix | 6 | 7 (adds 96, confidence 0.47) |
| Guidance stems | 10 | 10 (same bars) |
| Modus mix | 23 | 12 |
| Modus stems | 25 | 22 |

Changes that hold 4 to 6 bars are still taken as boundaries on Modus's stems.

**The 751 chords.** chords.read's own stats agree with D1's count:
- Guidance: 860 onsets, 752 changes, 751 chords.
- Modus: 1046 onsets, 751 changes, 751 chords.

There is no cap in my files; the equal counts are a coincidence.

**Checks:**
- node tools/transcribe-check.js: OK, 117 checks passed, exit 0. Before this round it was 89; 24 drum rows and 4 section rows were added.
- node tools/analysis-check.js: OK, 26 checks passed, exit 0. Renders skipped as absent.

**Open:**
- Ghost hits are not read.
- On the guidance-174 render the snare is 0 of 16: partOf merges the clap into the kick attack.
- chh F is down 0.035 on the truth renders.
- Modus tom at 1.00 a bar is unexplained.
- Modus stems give 22 boundaries.
- importer.js does not call Analysis.drumSteps, so the Importer's drum figures are D1's.

## 2026-12-10 19:13 EST (00:13 UTC): a new agent takes over; ruling 20, both drum readers scored on the same truth

I am a new agent working from the records (this log, the channel, the coordinator's log, `memory.md`); the earlier M1 could not be resumed. Started 18:52 EST (23:52 UTC) on 10 December. Nobody has listened to anything below, and nothing has been compared with a real unit. The truth is the app's own instruments, not a record.

**Rebuilt.** The truth renders: `node tools/transcribe-render.js --out <scratch>/truth` (12 cases, exit 0, latency 849 samples as before). A scratch script `compare.js` (in my scratchpad, not in the repository) that reads each drums stem two ways and scores both against the same truth hits:
- Importer: what `host.analyze` does today. The stem is cut into three bands with `Analysis.dsp.band` (under 150 Hz, 150 Hz to 5 kHz, over 6 kHz; `BANDS` in `app/engine/host.js`), and `Importer.steps` reads each band on the grid.
- drumSteps: `Analysis.drumSteps.read` on the whole stem, on the same grid.
- A read hit counts when it is within half a sixteenth of a truth hit. Tracks: kick (truth: the kick), snare (truth: snare or clap), hats (truth: closed hat, open hat, cymbal, shaker; for drumSteps the pieces chh, ohh and cym on one row).

**Scores, nine renders (909 kit, 808 kit, the demo song's drums; 98, 126, 174 BPM; 8 bars each), hits summed, true grid.** The first drumSteps column is the reader as I found it; the second is after the three rules below.

| Track | Importer P / R / F | drumSteps as found | drumSteps now |
|---|---|---|---|
| kick | 0.927 / 0.976 / 0.951 | 0.993 / 0.993 / 0.993 | 0.993 / 0.993 / 0.993 |
| snare and clap | 0.222 / 0.994 / 0.363 | 0.704 / 0.718 / 0.711 | 0.837 / 0.987 / 0.906 |
| hats | 0.876 / 0.874 / 0.875 | 0.952 / 0.836 / 0.890 | 0.952 / 0.836 / 0.890 |

On the grid the import reads itself (`Importer.tempo`, `Analysis.grid.read`, `Importer.withGrid`): kick 0.934 against 0.998, snare 0.366 against 0.890, hats 0.855 against 0.888 (Importer, then drumSteps now).

Recall by truth voice inside its track, Importer then drumSteps now: kick 0.976, 0.993; snare 0.991, 0.981; clap 1.000, 1.000; closed hat 0.860, 0.813; open hat 0.935, 1.000; cymbal 1.000, 1.000.

Where the Importer's false hits sit: in the snare band 183 on kicks, 195 on closed hats, 154 on open hats, 12 on the cowbell (699 read for 156 true); in the kick band 12 on toms and 9 on snares; in the hat band 60 on kicks, 12 on snares, 8 on the cowbell.

Pieces only drumSteps names (now): closed hat P 1.000 R 0.500 F 0.667; open hat P 0.716 R 0.991 F 0.831; tom P 1.000 R 0.667 F 0.800 (was P 0.480 R 0.667); cymbal 0 of 12 (2 read); other 0 of 24 (8 read).

On the nine full mixes, no stems (what an import without separation reads): kick F 0.478 Importer, 0.464 drumSteps; snare 0.164, 0.143; hats 0.755, 0.748. Neither is usable and neither is better.

**Verdict posted to D1 and the coordinator (channel, 19:13 EST (00:13 UTC, 11 December)).** Kick: drumSteps (F +0.04). Snare: drumSteps (F +0.54). Hats as one track: drumSteps by 0.015, a tie on clean stems (fewer false hats, more quiet ones missed); taken for the 60 kick clicks the hat band reads. Stay as it is: one hats track, not a closed and an open one; no tom, cymbal or other track; an import without stems keeps `Importer.steps`; the sampler slice, instrument choice, folding, sections and confidence are D1's.

**The call posted.** `r = Analysis.drumSteps.read(drumsBuf, {bpm, offset, swing}, {bars, fromBarOne: true}); t = Analysis.drumSteps.bandTracks(r)`; `t.kick`, `t.snare`, `t.hats` go to the elements with bandKey kick, snare, hats. Two additions in `drumsteps.js` for it: `o.fromBarOne` (cells start at the grid's bar 1, `o.bars` counts from bar 1) and `bandTracks(r)`.

**Three rules added to `app/analysis/drumsteps.js`, each with its reproducing case first.**
1. *The snare read 0 of 16 on one truth render (guidance-174).* Reproduced on the render and on synthetic audio. Cause: the demo song's kick has a loud broadband click that covers the clap's attack, so the snare template sounds on every kick step (0.72 to 1.00 of its loudest, clap or no clap) and `partOf` takes it as part of the kick; at 126 and 98 BPM the clap was only read through a 1.1 times margin. What the clap leaves is noise after the click: 4 to 11 kHz, 60 to 95 ms after the rise, sits 11 to 15 dB higher on the clap's kicks. Rule: on kick steps with no hat read, when that late level falls in two groups (split at the widest gap; means 8 dB and three times the inner spread apart; 4 dB of empty space; the smaller group two steps and a tenth), the upper group has a snare and a weak snare on the lower group is dropped. Demo song's drums now 16 of 16 at 98, 126 and 174 BPM (precision 1.00, 0.94, 1.00).
2. *An 808-style snare read as a tom* (found in the scoring: 808 kit at 126 and 174 BPM, 5 and 4 of 16 snares, 16 toms read for 4). Cause: the snare's body takes the tom template, and its noise is under the activation floor because a loud clap sets the snare template's scale. Rule: a tom on a step where the snare template sounds at 0.07 of its loudest, with no kick there, is the snare's body. Now 16 of 16, toms 4 of 4 with none false.
3. *A snare's ring read again on the next sixteenth* (909 kit at 126 BPM: 36 snares read for 20). Rule: a snare on the sixteenth right after a snare, under half its activation, is the tail. Now 26 read for 20. No synthetic case reproduces this one; the render is its case.

Check rows added to `tools/transcribe-check.js` (synthetic audio): a clap at half level under a kick with a long loud click at 174 and at 98 BPM, the same kick with no clap (3 rows each), and an 808-style snare under loud claps with a tom (2 rows). With the three rules switched off (`o.noLate`, `o.noBody`, `o.noSnareTail`, kept as options) 4 of the new rows fail; with them, `node tools/transcribe-check.js`: OK, 128 checks passed, exit 0.

**Separated stems with known truth.** HT-Demucs (`tools/separate.py --model htdemucs`) on the nine truth mixes, niced, in my scratchpad. Five done when this was written (the machine is shared with D1's separation of the recordings): kick F 0.667 Importer and 0.698 drumSteps, snare 0.466 and 0.647, hats 0.871 and 0.919. On the 808 kit the separated drums stem holds little of the kick (both readers under F 0.45 there; Demucs appears to send it to the bass stem, not checked by listening or by measuring the bass stem).

## 2026-12-10 19:30 EST (00:30 UTC): the closed hat, ghost hats, separated truth stems, Guidance

Nobody has listened. On the recording there is no truth.

**The closed hat's lower F, reproduced and explained, not fixed.** The reader of main (`git show 4b1010b:app/analysis/drumsteps.js`) and the reader as I found it, on the same nine renders, each of the 600 true closed hats put in one class:

| Class | Before 10 December | As found |
|---|---|---|
| read as a closed hat | 316 | 300 |
| on the same step as an open hat or a cymbal (one hit is read, named open) | 142 | 142 |
| not read, under a kick, snare or clap | 57 | 75 |
| named open or cymbal (it falls in a ring) | 48 | 46 |
| not read, alone | 37 (25 of them at velocity 0.5) | 37 |

The 16 lost are closed hats under a kick, snare or clap (18 more lost there, 2 fewer named open). Ten of them are dropped with the kick's click by the 10 December click rule (a hat on a kick step that falls 1.5 times faster than the fastest hats elsewhere): measured later the same evening with that rule switched off in a scratch copy, 310 read as closed against 300. The other 6 come from the other 10 December changes and were not isolated. The click rule is what stopped 61 hats being read for 32 on the bright-click case, so I kept it. Most of the low recall is not a fault of the reader at all: 142 of the 600 are closed hats written on the same step as an open hat, which no reader can give as two hits. Two things tried and taken out again because they did not pay: naming a hit closed when it lands in a ring and the step ends lower than it began (closed hats F +0.007, open hats F -0.011), and letting a quiet hat through on its top-band rise alone (hats F 0.898 to 0.914 on clean stems, but precision 0.917 to 0.873 on separated stems and one check row failed: claps read as hats).

**Ghost hats.** Cause: one activation floor for every template, 0.15 of its loudest step (-16.5 dB). The hat template now has its own floor, 0.07 (`o.minActHat`); the others keep 0.15, so the false snares that 0.07 for all gave under reverb do not come back. The check's ghost case (ghosts at -20 dB on every odd sixteenth): 0 of 64 read before, 23 of 64 now, none of the 32 full hats lost and none false; the 41 still missing sit right after a kick or a full hat. The row no longer counts a ghost that is read as a false hat. Truth renders: hats R 0.836 to 0.851, P 0.952 to 0.951, F 0.890 to 0.898; separated truth stems: F 0.875 to 0.881 (8 renders at the time).

**Final scores with tonight's reader, nine renders, hits summed, Importer then drumSteps (P / R / F).**

| Stems | Grid | Kick | Snare and clap | Hats |
|---|---|---|---|---|
| clean | true | 0.927 / 0.976 / 0.951, 0.993 / 0.993 / 0.993 | 0.222 / 0.994 / 0.363, 0.837 / 0.987 / 0.906 | 0.876 / 0.874 / 0.875, 0.951 / 0.851 / 0.898 |
| clean | the import's own | 0.931 / 0.938 / 0.934, 0.997 / 1.000 / 0.998 | 0.225 / 0.974 / 0.366, 0.829 / 0.962 / 0.890 | 0.871 / 0.839 / 0.855, 0.954 / 0.851 / 0.900 |
| HT-Demucs | true | 0.676 / 0.819 / 0.741, 0.829 / 0.774 / 0.801 | 0.266 / 0.923 / 0.413, 0.610 / 0.712 / 0.657 | 0.857 / 0.867 / 0.862, 0.917 / 0.851 / 0.882 |
| HT-Demucs | the import's own | 0.716 / 0.816 / 0.763, 0.863 / 0.767 / 0.813 | 0.273 / 0.917 / 0.421, 0.633 / 0.718 / 0.673 | 0.863 / 0.839 / 0.851, 0.929 / 0.846 / 0.886 |

Pieces only drumSteps names, clean stems then separated: closed hat F 0.680, 0.780; open hat 0.828, 0.393; tom 0.800, 0.276; cymbal 0 of 12 both; other 0 of 24 both. So on separated stems the open/closed split and the toms are not usable, which is why the import gets one hats row and no tom track.

Where drumSteps is behind on separated stems: the 808 kit. Its separated drums stem holds little of the kick (Importer 35 of 84 kicks, drumSteps 20) and the 808 snare is read 12 of 48 by drumSteps against 36 of 48 by the Importer's band (at a precision of 0.24). Not looked into further.

**Timing.** `Analysis.drumSteps.read` on 366 s of drums (192 bars): 6.8 s in Node with the machine loaded.

**Guidance, D1's HT-Demucs stems (`local/stems/guidance`, read-only; no truth).** Grid read as the import reads it: 127.972 BPM, bar 1 not settled. Per bar, Importer bands: kick 3.98, snare 7.34, hats 8.45. drumSteps before today and now: kick 4.03 and 4.03; snare 1.31 and 1.31 (0.60 and 0.66 of the bars on beats 2 and 4, nothing on the kicks alone); closed hat 2.52 and 3.50; open hat 2.67 and 2.91. None of the three new snare rules fired on this stem; the lower hat floor added hats on the second sixteenth of beats 1 and 3 (0.26 and 0.45 of the bars), where the Importer's hat band also reads 0.40 and 0.58. Which count of hats is right is not known.

## 2026-12-10 19:39 EST (00:39 UTC): D1's made-up kit, two more fixes, the scores as they stand

D1 wired the call (channel 19:27 EST: `Importer.build` takes `o.whole {drums}`, reads it once, keeps `Importer.steps` beside each track and as the fallback) and reported a case: on his check's made-up kit (a sine kick on every beat, a white-noise snare with a 190 Hz tone on beats 2 and 4, hats on the off eighths) drumSteps read the snare on beats 1, 2 and 3 and 48 hats for 32. Reproduced with his `synthDrums` (`tools/importer-check.js`), then:

1. *An old fault.* With the late-noise rule switched off the snare was read on 1 kick of 16. The margin a snare needs over the kick's click was taken from the snare template's own steps, so only the loudest snare passed it. A click sounds on every kick: when the snare template sounds on six kicks in ten or fewer it is not the click, and now needs only 0.3 of its loudest.
2. *A fault of tonight's late-noise rule.* The sine kicks have nothing above 4 kHz, so the rule compared silence with silence and put a snare on beats 1 and 3. Steps with nothing up there (under -60 dB re the stem's loudest) are left out, and a late snare needs -40 dB.

His kit now reads kick 32 of 32, snare 16 of 16 on beats 2 and 4. Still 48 hats for 32: an open hat is named on each snare. The snare is white noise, and above 5 kHz a white-noise burst and a snare with a hat on it look the same to this reader. Not fixed; told D1.

Rows added to `tools/transcribe-check.js`: the kit's shape (kick and snare, 2 rows), `fromBarOne` and `bandTracks` (2 rows), and a `--verbose` flag that prints every row. `node tools/transcribe-check.js`: OK, 132 checks passed, exit 0.

**Scores as they stand (these replace the table above for the snare; kick and hats did not move), nine renders, hits summed, Importer then drumSteps, P / R / F.**

| Stems | Grid | Kick | Snare and clap | Hats |
|---|---|---|---|---|
| clean | true | 0.927 / 0.976 / 0.951, 0.993 / 0.993 / 0.993 | 0.222 / 0.994 / 0.363, 0.852 / 0.994 / 0.917 | 0.876 / 0.874 / 0.875, 0.951 / 0.851 / 0.898 |
| clean | the import's own | 0.931 / 0.938 / 0.934, 0.997 / 1.000 / 0.998 | 0.225 / 0.974 / 0.366, 0.847 / 0.994 / 0.914 | 0.871 / 0.839 / 0.855, 0.954 / 0.851 / 0.900 |
| HT-Demucs | true | 0.676 / 0.819 / 0.741, 0.829 / 0.774 / 0.801 | 0.266 / 0.923 / 0.413, 0.613 / 0.712 / 0.659 | 0.857 / 0.867 / 0.862, 0.917 / 0.851 / 0.882 |
| HT-Demucs | the import's own | 0.716 / 0.816 / 0.763, 0.863 / 0.767 / 0.813 | 0.273 / 0.917 / 0.421, 0.633 / 0.718 / 0.673 | 0.863 / 0.839 / 0.851, 0.929 / 0.846 / 0.886 |

Recall by truth voice inside its track, clean stems and true grid, Importer then drumSteps: kick 0.976, 0.993; snare 0.991, 0.991; clap 1.000, 1.000; closed hat 0.860, 0.830; open hat 0.935, 1.000; cymbal 1.000, 1.000. On the HT-Demucs stems: kick 0.819, 0.774; snare 0.889, 0.583; clap 1.000, 0.952; closed hat 0.853, 0.830; open hat 0.926, 1.000.

The snare on the truth renders, the reader as I found it against now: F 0.711 to 0.917 on clean stems (mean of the per-render F 0.642 to 0.924).

**Sections on the Guidance stems, D1's separation (no truth).** The same ten boundaries the earlier M1 logged on S1's separation: 48, 56, 64, 96, 128, 144, 152, 160, 185, 192.

Checks at this point: transcribe-check 132, analysis-check 26, importer-check 48 (D1 is adding rows), each exit 0.

## 2026-12-10 20:07 EST (01:07 UTC): Modus (the tom, swing, sections), the leakage stem, hand-back

Nobody has listened to anything below. For the two recordings there is no truth: every figure from them is a reading, not a score. D1 separated them (HT-Demucs through `tools/separate.py`; stems under `local/stems/`, git-ignored); I read them in place and copied nothing.

**Modus stems over-split: a cause found, reproduced on synthetic audio, fixed.** Reproducing case (now two rows in the check): a steady 48-bar loop with drums, bass and other, plus a fourth stem that holds only leakage 40 dB under the mix, on for 2 to 5 bars and off for 1 to 4. `Analysis.sections.read` split it at bars 7, 16, 28 and 41 with confidence up to 1 (and in 5 to 7 places at -25 to -50 dB). Cause: each stem's level and on/off were measured against that stem's own loudest bar, so leakage switching on and off weighed as much as a real part. Now each stem is measured against the mix's loudest bar (on from 24 dB under it, off at 36 dB under; `o.stemRef: 'own'` keeps the old measure for comparison). The loop stays one section at all four levels. Measured on D1's stems: the vocals stem is 36.4 dB under the sum of the four stems on Modus and 46.7 dB under on Guidance.
- Modus, stems, old measure: 21 boundaries, 5 on odd bars (95, 105, 126, 161, 198). New: 18, none off the 4-bar grid: 16, 32, 40 (1), 56 (0.55), 96 (0.6), 120, 128 (1), 132 (0.92), 144, 160 (0.55), 172 (0.35), 192, 200, 204, 208 (1), 216 (0.54), 224 (0.81), 232 (0.83).
- Guidance, stems: 10 before, 9 now (48 at 0.37 is gone; 96 went from 0.99 to 0.5, 144 from 1 to 0.6).
- Whether 18 sections is right for Modus is not known.

**The Modus tom at 1.00 a bar, explained as far as measuring goes.** Read on D1's stems at 125.276 BPM, straight grid (what the import uses). The 1.00 a bar had three parts:
- 0.35 a bar on sixteenth 3: the low body of a hit that the reader also names a snare there (0.55 of the bars). With tonight's snare-body rule it is a snare only. Tom now 0.65 a bar.
- 0.24 a bar on beat 1 with the kick, only in bars 120 to 143 and 192 to 239 (58 hits).
- 0.22 a bar on sixteenth 13 in bars 0 to 36, 120 to 142 and 192 to 238 (54 hits), read as a kick part of the time (32 hits).
What those low hits are (a tom, a second kick layer, bass in the drums stem) cannot be told without listening. The tom goes to no track of the import.

**Modus is shuffled, and the import reads it straight.** The drums stem folded over the bar (bars 60 to 180, six bands, an eighth of a sixteenth resolution; scratch `modfold.js`): rises on the even sixteenths at x.00, and on the odd ones at 3.38, 7.38, 9.38, 11.38, 13.38 to 13.50 and 1.13 to 1.38. The odd sixteenths are about a third of a sixteenth late. So the earlier grid reading of swing 0.97 to 1.0 on Modus ("a full shuffle, or triplet hits read on a straight grid") was a shuffle. `Importer.withGrid` rule (3) does not use a swing at or over 0.85 (the earlier M1's advice), so the import reads Modus straight: the steps still land on the right sixteenths (found at the edge of the reader's window: 245 of 641 odd-sixteenth hits), but nothing rebuilt from it will shuffle. Posted to D1 and the coordinator with my advice: use the swing up to 1.15 when the grid reader gives it on the drums stem. The rule is the coordinator's to change; `importer.js` is D1's.

Two faults of drumSteps on a shuffled grid, each with its case first (two rows in the check, a full shuffle at 100 and at 125 BPM read with swing 1):
- The window of a shuffled sixteenth and the long low-band window reached the kick on the next beat: with swing 0.97 Modus gave 51 to 91 "kicks" on each of sixteenths 3, 7, 11 and 15. Both now stop short of the next step's place (the first 0.45 of a sixteenth before it, the second 30 ms before it; on a straight grid nothing changes). Modus with swing 0.97 now: kick 4.09 a bar, snare 3.31, closed hat 3.73, open hat 2.02 (straight: 4.18, 3.22, 3.56, 1.94).
- In the synthetic shuffle at 100 BPM the kick was read on the sixteenth before the beat, 32 of 32: a faint template under the hat there was taken for the kick's attack and the kick for its tail. The sound a tail follows must now carry a quarter of its own step. With that guard off (`o.noTailShare`) the row fails (kick 1 right of 33).
The truth-render scores did not move with these two changes.

**The two recordings' drums with tonight's reader, per bar (no truth).** Guidance: kick 4.03, snare 1.53 (0.72 and 0.75 of the bars on beats 2 and 4; it was 1.31 before today), closed hat 3.50 (2.52), open hat 2.91 (2.67); Importer bands: kick 3.98, snare 7.34, hats 8.45. Modus: kick 4.18, snare 3.22 (2.95), closed hat 3.56 (2.69), open hat 1.94 (1.99), tom 0.65 (1.00); Importer bands: kick 5.33, snare 9.02, hats 7.41.

**Files changed by me in this session:** `app/analysis/drumsteps.js`, `app/analysis/sections.js`, `tools/transcribe-check.js`, this log. Nothing else; `importer.js` and `host.js` not touched. Scratch (scripts, truth renders, separated truth stems): `/tmp/claude-0/s/929601625569/scratchpad/M1/`, outside the repository.

**Checks, each run directly, at the end:** `node tools/transcribe-check.js` OK 136, exit 0 (117 when I started; 19 rows added); `node tools/analysis-check.js` OK 26, exit 0; `node tools/importer-check.js` OK 48, exit 0 (41 when I started; the new rows are D1's); `node app/engine/selfcheck.js` OK 565, exit 0; `node tools/import-view-check.js` OK 131, exit 0. Not run by me: anything that opens Chromium except `tools/transcribe-render.js`; `tools/run-checks.sh`.

**Open in my files.**
- Closed hats: 142 of 600 on the truth renders share a step with an open hat and cannot be read apart; 75 are lost under a kick, snare or clap (10 of those to the click rule); 46 fall in a ring and are named open.
- Ghost hats right after a kick or a full hat are still not read (41 of 64 in the check's case).
- The open/closed split and the toms are poor on separated stems (F 0.39 and 0.28 on HT-Demucs stems of the app's kits); cymbal and 'other' are read 0 of 12 and 0 of 24 even on clean stems.
- On the separated 808 kit the reader finds 20 of 84 kicks and 12 of 48 snares (the Importer's bands 35 and 36, at low precision); not looked into.
- A white-noise snare reads as a snare and an open hat.
- The late-noise rule, the snare-body rule and the lower hat floor have fired on synthetic audio and the app's renders; on the two recordings only the body rule (86 times on Modus) and the hat floor changed anything, and whether for the better is not known.
- `tools/transcribe-score.js` still scores snare and clap as one piece and its baseline is `Importer.steps` on the whole stem, not the three bands the import cuts; the voice-by-voice comparison lives only in my scratch `compare.js`. It should become a tool in `tools/` if the comparison is to be repeated.
- `app/CONTRACT.md` and the manual do not yet name `fromBarOne`, `bandTracks`, `o.minActHat` or `o.stemRef` (not my files).
