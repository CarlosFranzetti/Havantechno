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
