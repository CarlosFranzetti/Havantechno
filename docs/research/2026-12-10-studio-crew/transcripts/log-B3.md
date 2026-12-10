# B3 log (Studio Crew): 303 team lead, D team engine owner

The Operator Crew log, `docs/research/2026-12-08-operator-crew/transcripts/log-B3.md`, stays as it was left. It holds the
Part 1 work (slide, accent, B2's requests), the tolerances, the before and after numbers and the changed behaviour. This log
continues from there.

## 2026-12-10 02:36 EST (07:36 UTC): resumed

I read the new BRIEF.md and the channel. D1 has written `e.next` in sequencer.js (`nextNote`, line ~484, read). Its rules:
null for a rest; it wraps with the variant and follows a looped section; it is null when the next section does not play the
track; at the song's end it wraps only when live with loopAll.

I answered G1 (channel, 02:40 EST) from reading classics-processor.js and classics.js. Nothing is measured yet.
- `process()` returns false only after a 'stop' message, which only `inst.dispose()` sends.
- Only Diode303 has an isFinite guard. The draft ladder, the decimators, the D ladder and the 106 voices have none, so a
  NaN would latch for good. I know of nothing that produces one while the AudioParams are finite.
- A voice goes idle after 50 ms of silence and wakes only when its trig changes value.
- `inst.panic()` writes cancel, setValue, ramp to 0.0001, then setValue(level). That is the order D1 found Chromium leaving
  at 0.0001 on an idle gain. The fix is mine if G1 brings a repro.

## 2026-12-10 02:44 EST (07:44 UTC): item 1 closed (303)

- I added two end-to-end rows to tools/classics-check.js (section 5). The real Sequencer, built with `Sequencer.create(null)`
  and one melody track of `{bars, cells}`, drives a tb303 on the stub worklet. It checks the values of ev.next: null, 43,
  and null at the end of the render. It checks that a slide into a rest releases at 58.3 % of its step, and that a slide
  into a note holds its gate and makes the next note legato.
- Mutation test, on a scratch copy with plan303 ignoring ev.next: 4 rows fail, including the end-to-end gate row.
  Measured with `node tools/classics-check.js` in the copy.
- `node tools/classics-check.js`: OK 176, exit 0.
- Measured with `tools/run-checks.sh --fast`, 3 min 35 s, load average 1.9 at the start. Every check exits 0 except two:
  - app/engine/selfcheck.js exits 1, at section17 line 1576. That is D1's new e.next section, in D1's file, which D1 is
    still writing. Reported, not touched.
  - drums-score exits 1 at its baseline (86 pass, 19 fail).
- The factory patterns (presets.js FP.tb303) have no slide followed by a rest, so they play as before. Read, not rendered.
  The default song has no tb303 track.

## 2026-12-10 02:46 to 02:51 EST (07:46 to 07:51 UTC): the D, P2's rows, and the delay-free tier in the tree

- P2's rows are in the spec and the processor: pitchWheel (writes 'bend'), mixOsc1On to mixFeedbackOn, a440, mainOn, and
  inst.overload. At their defaults the default patch is bit-identical (FNV 3582143172, measured before the change with a
  scratch copy of classics-check). classics-check: 189, exit 0. I told P2 on the channel.
- filterModel 1 is the delay-free ladder, written from the method (trapezoidal implicit, Newton on four unknowns, closed-form
  solve of the bidiagonal-plus-corner Jacobian, prewarped G = tan(pi fc / fo)). No code was ported, so it needs no
  THIRD_PARTY row. A filter-test mode (processorOptions.filterTest) feeds volts at the input pair.
- Before fixing the tolerances below, I ran one look at our own two tiers' small-signal response, with no A6 numbers
  involved (scratch ftq.js). At k 3.5 the tier-0 ladder self-oscillates at fc 4000 and 10000 Hz: a peak of 93 and 104 dB,
  where k 3.5 should be stable. At k 0, tier 1's f3/fc is 0.4387 at every fc; tier 0's drifts from 0.454 to 0.568.

## 2026-12-10 02:51 EST (07:51 UTC): tolerances for the HVT-D, fixed before any comparison with A6

All rows below come from tools/modeld-bench.js. It runs headless Chromium on the worklet path at 44.1 kHz with the
filter-test mode: input 0 is in volts at Q29's base, cutoff is A6's fc_hz = I/(8 pi VT C), emphasis is k. Both tiers run
in one pass, and tier 0 is today's code path. Every row is printed, pass or fail, and a failing row is reported as failing.

Which A6 cases are used, and why:
- A6 cases with fc_hz <= 10 kHz, because our fmax is 0.45 fs, about 19.8 kHz.
- Currents of 50 uA and up, because at 10 and 25 uA A6's k_est is distorted by the output coupling's bass loss: it goes
  negative at 10 uA.

1. Ladder alone, k 0: f3/fc against A6's ladder_f3_hz / fc_hz (50, 100, 200, 400 uA). Pass within 3 %.
2. Passband loss: our level at A6's passband_hz with k = A6's k_est, against k 0, compared with A6's passband_loss_db.
   Every REMPH with k_est < 3.9, at 50 to 400 uA. Pass within 0.5 dB.
3. Peak with emphasis, at REMPH 7000, 5000, 3000, 2000 and 1000 (k_est about 0.9 to 3.3) and 50 to 400 uA, k = k_est:
   - the frequency of the maximum above fc/5 (fc/5 is my choice), over fc, against A6's peak_hz / fc_hz. Pass within 3 %.
   - the height, peak minus the level at passband_hz, against A6's peak_db minus A6's db at passband_hz (linear
     interpolation on A6's grid). Pass within 1.5 dB.
4. Self-oscillation: a 1 mV step in, k stepped by 0.02, 1.2 s each. "Oscillates" means the last 0.2 s has a peak-to-peak
   over 10 mV and does not fall between its first and last 0.05 s.
   - Onset: the A6 interval is (k of the last REMPH that does not oscillate, k of the first that does), with k from
     filter-ac's k_est at the same current, interpolated in REMPH when the AC grid lacks that REMPH. Pass when our
     onset lies in the interval widened by 0.05 on each side. Currents: 25 uA (printed, not counted, for the reason
     above), 100 and 400 uA.
   - Frequency: freq / fc from rising zero crossings over the last 0.2 s, at A6's first oscillating REMPH, at REMPH 0.01,
     and at k = max(that k, our onset + 0.05). Pass within 3 % of A6's freq_over_fc.
5. Distortion against level, emphasis off: a 220 Hz sine at A6's VIN, 100 uA only (1 mA is fc 22.6 kHz, past our
   fmax).
   - filter-dist levels 5 to 160 mV at REMPH open, 10000 and 5000 (k = k_est).
   - mixer drive_cases at 100 uA, knobs 10 and 5, one to three oscillators.
   - THD and H3 (dB re the fundamental), from an FFT of 4 periods after 0.1 s.
   - Pass within 3 dB of A6, where A6's THD is 0.3 % to 25 %. Below 0.3 % the row is printed, not counted.
   - Above 160 mV A6's own limits note the output pair. Not used.
6. Mixer drive: our level at the input pair for one saw at mark 10 is drive x volGain(10) x 1.0 (saw peak) x 2VT / VT2,
   in volts, against A6's q29_base_over_source x 1.0794 V = 13.07 mV. Pass within 1 dB. The knob law at marks 2, 5 and 8
   is printed against A6's, not counted: A6 takes the pot as linear, which A6 itself calls an assumption, and ours is
   CA-72's measured law.
7. Keyboard tracking, voice path: oscillators off, both keyboard switches on, contour 0, emphasis marks 8 and 10, notes
   24 to 96 in steps of 12. The singing frequency is compared with the cutoff parameter x 2^(0.967 (n - 36) / 12), which
   is LAW.sing's definition of where the ladder sings. Pass within 10 cents while the expected frequency is 8 kHz or
   below.
8. Cost. Printed, with no pass mark:
   - offline: render time of 20 s of the default bass line per tier, best of 3;
   - live: microseconds per process() call for 1 and 8 instances over 6 s, best of 3, and underruns.
   - The block budget is 128 / 44100 s = 2902 us. The default tier may cost at most 1.5x tier 0 offline, my own limit.
   - The load average is printed with the results.

## 2026-12-10 02:57 EST (07:57 UTC): a units slip in rule 4, corrected

In rule 4, "oscillating" used a 10 mV peak-to-peak threshold. That figure was meant to be A6's 50 mV, but A6 measures
its 50 mV at the output node, which sits 36.03 dB above the ladder (A6's gain at 100 uA, k 0). Our filter-test output is
the ladder's last stage, so A6's threshold referred to the ladder is 0.79 mV.

I found this while writing a check row, not by comparing with A6: the delay-free ladder at k 4.1 settles at 8 mV
peak-to-peak at the ladder. The threshold is now 0.79 mV (TOL.oscPP in the bench).

The first bench run (scratch mb-run1.txt, started 02:55 EST) used 10 mV. Its onset rows are kept and reported as run 1.
The osc section is rerun with the corrected threshold. Nothing else in the rules changed.

## 2026-12-10 03:11 EST (08:11 UTC): HVT-D results, decisions, changed behaviour

Bench runs: tools/modeld-bench.js. Run 1 started 02:55 EST with all sections and both tiers; load average 12.6 on 4 cores,
because other agents were running. Run 2 started about 03:08 EST with drive, osc (the corrected threshold), cpu and live
after the drive change; load average 6.7. Outputs are in scratch as mb-run1.txt/json and mb-run2.txt/json.
- Tier 0 ("delayed") is the code that was in the tree this morning, so its rows are the "before".
- The filter-test sections (ac, osc, dist) do not depend on MD.drive or the output gain. Track uses the voice with the
  oscillators off, so it depends on neither.

| Section (rule) | Tier 0, delayed (before) | Tier 1, delay-free |
|---|---|---|
| ac (1 to 3) | 60 / 96 | 93 / 96 |
| osc (4), run 2 | 3 / 8 | 8 / 8 |
| dist (5) | 30 / 30 (+18 info) | 30 / 30 (+18 info) |
| track (7) | 4 / 8 (+6 info) | 0 / 8 (+6 info) |
| drive (6) | 0 / 1 at drive 0.6 (49.7 mV against 13.07) | 1 / 1 at drive 0.1578 (13.074 mV) |

Tier 0's failures, measured:
- The k-0 corner drifts with fc: f3/fc is 0.481 at 100 uA, 0.517 at 200 uA and 0.568 at 400 uA, against A6's 0.450,
  0.439 and 0.432.
- The peaks sit 5 to 28 % sharp at k 0.9 to 2.3.
- It is unstable at 200 and 400 uA from k 3.2: the peak is 97 and 112 dB.
- Onset k 3.64 at 100 uA and 3.30 at 400 uA, against A6's (3.87, 4.08] and (3.84, 4.04].
- It sings at 0.89 fc at 400 uA, against A6's 0.97.

Tier 1's failures:
- f3/fc at 50 uA is 0.4388 against 0.4712. A6's ladder top at 50 uA carries something our ideal ladder does not; A6's own
  figure moves with current, from 0.471 to 0.432.
- Peak f/fc at 400 uA R7000 is 0.5745 against 0.5992.
- Peak height at 400 uA R1000 is 17.37 dB against 19.13.
- Track: a constant offset of -10.6 cents at mark 8 (k 4.1) and -43.7 cents at mark 10 (k 4.51), the same within 0.5
  cents from 549 Hz to 15.7 kHz. The tracking itself holds. The offset is the ladder singing flat as k rises, and A6's
  circuit does the same: 0.987 at k 4.08, 0.946 at k 5.46. It fails rule 7, which takes the cutoff parameter (LAW.sing's
  1.578 x corner) as the singing frequency at every emphasis. Not tuned away: the evidence says the circuit is flat too.
  LAW.sing is CA-72's figure, measured at an emphasis I do not know, so this stays open.

Diagnostics, not under any fixed rule (scratch singlvl.js, Node, filter-test):
- The self-oscillation level at the ladder against A6's output level referred to the ladder (/ 63.3), at 100 uA:
  - tier 1: 7.3, 17.5 and 24.6 mV p-p at k 4.08, 4.53 and 5.46, against A6's 8.8, 18.0 and 24.7;
  - tier 0: 18.5, 23.9 and 29.1.
- Newton iterations (scratch iters.js, a hot patch at k 4.3): 1 iteration is -16.6 dB from the converged answer,
  2 iterations -80.5 dB, 3 iterations -160 dB. MD.zdfIter = 2.

Cost:
- Chromium offline, 20 s of the default bass line, best of 3: tier 0 1291 ms, tier 1 1069 ms (run 2, load 6.7).
  Run 1 gave 1293 and 1096.
- Node, the same 20 s, best of 3 (load 4.5): tier 0 1109 ms, tier 1 1050 ms.
- About 5.5 % of real time per voice, or roughly 160 us of the 2902 us block budget.
- Live, us per process() call (Date.now() has 1 ms resolution, so these are averages of coarse samples):
  - 1 instance: tier 0 73 us, tier 1 64 us, no underruns;
  - 8 instances: tier 0 118 us with 5 underruns, tier 1 140 us with 39 underruns (run 2).
  - In run 1 the same rows were 54 / 28 us and 101 / 119 us, with 9 and 10 underruns.
  - At a load average of 6.7 to 12.6 on 4 cores the live rows are not reliable in either direction.
- Why tier 1 is no dearer: the voice's cost is mostly the three oscillators and the decimator at 4x. I have not
  profiled this further.

Decisions:
- The default tier is delayfree. It measures better on ac (93 against 60 of 96) and osc (8 against 3 of 8), equal on
  dist, and costs the same within the noise offline, under my 1.5x limit.
- 4x oversampling is kept: nothing measured gave a reason to change it.
- The delayed tier stays selectable as filterModel 'delayed'. It is hidden on pages with panels until Panels.b3d.
- MD.drive is 0.1578, the circuit's ratio. outGain was re-measured by P5's rule: the default bass line peaks 0.8463,
  against 0.8462 before.
- The overload lamp threshold is 0.5 x 2VT (prior). The default patch stays dark, and three oscillators at 10 light it.

Changed behaviour. Node, 4 s of the eighth-note bass line, scratch cb.js, before = the 02:46 copy:
- defaults: the difference is -24.4 dB re the signal; peak 0.846 -> 0.846; RMS -0.37 dB.
- three oscillators at 10, emphasis 6, contour 6: -10.1 dB; peak 0.628 -> 0.678; RMS -0.65 dB. The mixer no longer
  saturates the input pair by default: 3.8x (11.6 dB) less drive.
- one oscillator at 4, emphasis 2: -25.1 dB; peak 0.218 -> 0.190; RMS -0.42 dB.
- emphasis 9, cutoff -1 (singing): +5.0 dB, meaning the difference is larger than the signal; peak 0.353 -> 0.566;
  RMS +4.9 dB. The singing tone is louder against the notes. Its level at the ladder now follows A6 (above), and the
  output gain is set by P5's rule on the notes.
- The default patch's hash: 3582143172 -> 1295138594 (MDL_FNV in classics-check).

A4's readings that differ from the code. None was changed: brief 2(d), and the coordinator's ruling of 10 December for
the cutoff.
- Cutoff dial: the code has marks -5..+5. A4 read -4..+4 in the reissue manual. The coordinator looked at the page at
  400 dpi: eleven ticks from -5 to +5, numbers at -4, -2, 0, 2, 4. Not rescaled. Settled for the dial's scale. The
  corner per mark is CA-72's measurement; an original unit's corner per mark would test it.
- Contour width: the code has 9.7 oct at 10 (CA-72, derived); RM p.80 says 0 to 4 octaves. What would settle it: the
  cutoff swing at contour 10, measured on a unit or in a SPICE deck of the contour-to-ladder current path, and which
  document of the original (not the reissue) gives a width.
- Keyboard tracking with both switches: the code has 0.967 (CA-72); RM p.30 and p.80 say one octave per octave. What
  would settle it: the KBD control's resistor ratios on the original's drawing (A6 has no deck for it), or a tracking
  measurement on a unit.
- Glide range: the code has 116 / 58 / 29 / 3.9 / 1.65 oct/s up at marks 0 / 2.5 / 5 / 7.5 / 10 (CA-72); RM p.80 prints
  "1 ms to 10 s" per octave. What would settle it: the glide RC (pot and capacitor values) from the original's keyboard
  drawing, and whether the manual's figure is a time per octave or a time constant.

Rows in tools/classics-check.js: 198, exit 0. Mutation results, each on a scratch copy with one change undone:

| Change undone | Rows that fail |
|---|---|
| drive back to 0.6 | 7 |
| voice ignores the delay-free tier | 8 |
| filter test ignores it | 3 |
| spec default 'delayed' | 4 |
| no b3d gate | 2 |
| bend ignored | 2 |
| osc 1 rocker ignored | 2 |
| main switch ignored | 2 |
| overload never posted | 2 |
| overload message ignored | 2 |

Nothing in this section was listened to, and nothing was compared with a real unit. A6's tables are SPICE with generic
transistor models.

## 2026-12-10 03:25 EST (08:25 UTC): suite and hand-back

`tools/run-checks.sh --fast` (load average 16.3 at the start). Every check exits 0, including classics 198 and panels 275
after P2's update, except four. None of the four is in a file I own:
- selfcheck: 2 of 537, "kick band: steps folded".
- faces: 58 definitions against 54.
- views: the New-song rows, harness TypeError at line 722.
- drums-score: 100 / 3, exit 1.
I posted the D hand-back to the coordinator and the panel note to P2.
