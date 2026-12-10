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
