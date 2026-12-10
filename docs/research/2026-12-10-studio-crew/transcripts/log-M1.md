# log-M1: Import team lead, grid and note extraction

## 2026-12-10 02:39 EST (07:39 UTC): start

Read: BRIEF.md (rules 1 to 13), tools/README.md (render.js options and the sidecar's gridStartSample and latency),
app/engine/songdoc.js lines 1-140 (cell format: vel, acc, len, nudge, note, slide, locks; steps/div),
app/engine/sequencer.js lines 505-570 (swing: odd 16ths late by swing x stepSec x 0.33; cell.notes is a chord on a step;
cell.slide is passed as ev.slide), tools/render.js (pageLayout, labels: events from a dry Sequencer).

Decided (posted on the channel): new files only, app/analysis/{grid,drumsteps,pitch,chords,patterns}.js and
tools/transcribe{,-render,-score,-check}.js. The Lab Crew's app/analysis files are not edited; Analysis.dsp is called.
