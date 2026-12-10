# P2 log (HVT-D panel and page, wave 3)

- 2026-12-08 20:14 EST (01:14 UTC): read CLAUDE.md, the brief, A4 sections 2 and 8, log-U1, log-B2, the channel. Baseline panels-check 250, solo-check 243, both exit 0. Screenshots before: tools/out/ux3/before-*.
- 2026-12-08 20:16 EST (01:16 UTC): asked B3 on the channel for the rows pitchWheel, mixOsc1On..mixFeedbackOn, a440, mainOn and the read-out inst.overload.
- 2026-12-08 20:22 EST (01:22 UTC): changes done, checks below. Nobody has listened to anything; nothing here is compared with a unit. No engine constant touched.

## Table: A4 section 2 (controls) against the panel

Status: OK = present and as the manual prints; FIXED = was marked differently, changed now; WAITS = needs an engine row, drawn behind a feature test; OPEN = not done, why.

| Control (RM page) | Was | Now |
|---|---|---|
| TUNE, printed -2..+2 (p.16, [orig]) | printed -5..+5 | FIXED, -2 -1 0 1 2, 9 ticks. Unit not printed in RM; row stays +/-100 ct (prior) |
| GLIDE knob 0..10, GLIDE switch (p.16, p.23) | OK | OK. Time law 1 ms..10 s vs 0.6 s per octave: engine, open (A4 row 13) |
| MODULATION MIX, OSC 3 to NOISE (p.16, p.21) | OK | OK. FILTER EG / LFO ends are reissue: not drawn |
| OSC. MOD, FILT. MOD rockers (p.19, p.29) | OK | OK, aria labels say oscillator / filter modulation |
| Mod wheel, zero at the bottom (p.24) | OK | OK. Row default 0.5 (a patch value, not wheel at zero): engine, open |
| Pitch wheel, centre, +/-7 st (p.24, p.80) | decoration with no control | WAITS (pitchWheel). Drawn dim, data-inactive, titled "not connected"; live slider -1..1 with a centre mark when the row exists. No spring: RM names the spring as reissue only |
| LFO RATE (p.22) | absent | not drawn: reissue |
| RANGE, 6 positions LO 32' 16' 8' 4' 2' (p.16) | OK | OK |
| FREQUENCY osc 2, 3, printed -7..+7 (p.16) | 3 labels, 11 ticks | FIXED, -7 -5 -3 -1 1 3 5 7 with 0 at the top, 15 ticks. Row range +/-8.35 st against printed 7: engine, open |
| WAVEFORM, 6 positions, osc 3 reverse saw (p.17 to 19) | text SHK, RSAW | FIXED: six waveform pictures; the reading (aria) is the manual's name (Triangle / sawtooth, Wide rectangle (pulse 2) ...) |
| OSC. 3 CONTROL (p.19) | caption OSC 3 CTRL | FIXED caption OSC 3 CONTROL |
| MIXER layout: OSC 1 to 3 left, EXT INPUT and NOISE right, OVERLOAD, WHITE/PINK (p.26) | one column in the order 1, EXT, 2, NOISE, 3, no scale | FIXED two columns as the manual, volume 0..10 printed on every knob |
| Mixer ON/OFF rockers, five (p.26) | absent | WAITS (mixOsc1On..mixFeedbackOn) |
| OVERLOAD lamp (p.26, p.36) | absent | WAITS (inst.overload): drawn dim and titled while absent, lights when the instrument reports it |
| EXT. SIGNAL INPUT jack, real audio (p.36) | absent | not planned: no jack in a browser. The EXT INPUT volume stays the normalled output feedback |
| CUTOFF, printed -4..+4 (p.28, p.29, [orig scale per the reissue]) | -5..+5 | FIXED, printed from the row's own range (mark x 4 / spec.max) so it stays right if the row is rescaled; readout +4.0 at the end. Row, laws, aria-valuemin/max unchanged |
| EMPHASIS 0..10 | OK | OK |
| AMOUNT OF CONTOUR 0..10 | caption CONTOUR AMT | FIXED caption. Width 4 oct vs 9.7: engine, open |
| KEYBOARD CONTROL 1, 2 (p.30) | OK | OK, aria says 1/3, 2/3. Both = 0.967 vs 1.0: engine, open |
| Contour ATTACK / DECAY dials printed 10 200 600 M-SEC, then 1 5 10 SEC (p.28 image) | 0..10 | FIXED, placed where the engine reads them (marks 1 2 4 6 8.5 10), seconds in a second colour. SUSTAIN 0..10 OK |
| DECAY switch, one for both contours (p.23, p.30) | OK | OK |
| VOLUME 0..10 | OK | OK (row 0..1.5, prior) |
| MAIN OUTPUT rocker (p.33) | absent | WAITS (mainOn) |
| A-440 rocker (p.12, p.33) | absent | WAITS (a440) |
| PHONES volume and jack, POWER (p.33) | absent | not planned: one output; the power switch is not an instrument control |
| Sections CONTROLLERS, OSCILLATOR BANK, MIXER, MODIFIERS, OUTPUT, left to right | OK | OK |
| Note priority LOW / LAST rocker | present | an app control (the owner's request, 26 Nov); RM's last / high are reissue power-on commands. Left |
| Keyboard, 44 keys F to C (p.25, p.80) | 44 keys, MIDI 41 to 84 | OK, and checked |

A4 section 8, rows by owner. Panel (this log): 1, 2, 3, 5, 6, 7, 8, 10, 14 (printing), 20 (dial printing), 23, 29, 40 are present as the manual says or now printed as it prints. Engine (B3, not mine): 12 pitch wheel, 13 glide law, 14 scale of the row, 16 to 19, 21, 22, 24, 26 high note, 27 multi-trigger, 28 on/off, 30 overload and feedback after main volume, 31, 32, 33, 34 to 39, 41. Reissue only, not done: 9, 39, 24 (external trigger), 26 high note, 27, 38.

## Page d.html

- Keyboard: 44 keys, MIDI 41 (F) to 84 (C), the manual's F to C; names use C4 = 60 (the manual calls the span F0 to C4). Checked in both check files.
- Which note sounds: the page decides nothing. A panel key calls host.audition(track, {midi, vel, dur 0.4}); the note goes through the instrument's planner in app/engine/classics.js (planLow, the 'priority' row, default low; single trigger in both modes). Report to B3 and D1: host.audition has no note-off, so the on-screen keys cannot hold a note; low-note priority therefore shows only for overlapping fixed-length notes and step patterns, not for a held chord.
- Glide, wheels: panel only; Space handling and phone layout untouched (solo-check rows still pass; portrait screenshot looked at).

## Open

- Engine rows asked of B3 (pitchWheel, five on/off, a440, mainOn, inst.overload): not answered at 20:22 EST.
- Everything tagged SEARCH or MEMORY by A4 left alone: self-oscillation at 7 to 8, the -1 mark at A-440, the original's printing of the dials, multi-trigger default.
- The cutoff printing is the reissue's; the 1970s panel's printing is unverified (an earlier transcript said -5..+5).
- Per-key tuning error, mod-wheel default 0.5, A4 rows 13, 19, 21, 22: engine and evidence questions.

## Checks

- node tools/panels-check.js: 272 (was 250), exit 0. New rows: cutoff, tune, frequency and contour dial printing, waveform pictures and names, no rockers or lamp lit without rows, dim pitch wheel; with the future rows: everyRow, five rockers, main and A-440, live pitch wheel, lamp lit and dark, a rocker writes its row. Mutation: cutoff printed on -5..5 made one row fail.
- node tools/solo-check.js: 245 (was 243), exit 0. New: 44 keys F to C on the page; pitch wheel dim until the row exists.
- Screenshots: tools/out/ux3/ before-* and after-* (page desk and phone, panel only, zoomed left, right and wheels, the future-rows mixer and wheels, the app with the HVT-D window).
- 2026-12-08 20:30 EST: tools/run-checks.sh once: all exit 0 (selfcheck 504, browser-check 47, classics-check 174, panels 272, solo 245, synths-check 169 now passes) except drums-score at its baseline (86 pass, 19 fail). Test server stopped.
- 2026-12-10 02:36 EST (07:36 UTC): coordinator's correction. Rendered RM p.16 at 400 dpi (pdftoppm, scratch /tmp/claude-0/p2render) and counted: TUNE has 11 ticks, numbers -2 -1 0 1 2 on ticks 2, 4, 6, 8, 10, two unnumbered end ticks; FREQUENCY has 17 ticks, numbers -7..7 at the odd ticks, unnumbered end ticks beyond 7 (osc 2 and 3 alike); RM p.17 text gives no range for either. CUTOFF per the coordinator (p.28): 11 ticks, numbers -4 -2 0 2 4, end ticks -5 and +5. Panel now prints numbers where the manual prints them and ticks where it has them; the rescale "mark x 4 / spec.max" is gone; readouts are the row's own value (cutoff end of travel +5.0). panels-check 273, solo-check 245, both exit 0. Screenshots tools/out/ux3/fix-zoom-left.png, fix-zoom-right.png. This corrects the earlier table rows for CUTOFF, TUNE and FREQUENCY above (those were wrong: the ends carry ticks, not numbers).
