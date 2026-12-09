# Log B1 (Operator Crew): the HVT-303's filter tiers

Builder B1. Task: row B1 of `../BRIEF.md` (strategy step B3). Files owned: `app/engine/worklets/classics-processor.js`,
`app/engine/classics.js`, `tools/tb303-bench.js`, `tools/juno-bench.js`, `tools/classics-check.js`. No commits.

## 2026-12-08 19:28 EST (00:28 UTC): read and "before"

Read BRIEF.md, CLAUDE.md, memory.md (Now), the strategy (B3), the Patch Crew report and P1's second pass, the Circuit Crew
report, Selector Crew log-T2 (how `Panels.a3` gated the A3 rows), the processor and classics.js.

Before any change (copies of the four files and the outputs kept in my scratch folder):
- `node tools/classics-check.js`: OK, 151 checks, exit 0.
- `node tools/tb303-bench.js`: exit 0, 26.2 s. Response rows of the draft filter (dB re its own passband at 0.5 / 1 / 2 / 4 x fc;
  peak dB at Hz): cutoff 1000, resonance 1: 2.5 / 3.6 / -15.2 / -36.2, peak 8.0 at 752 Hz (0.90 fc); cutoff 2394, resonance 1:
  peak 8.7 at 1635 Hz (0.84 fc); cutoff 314, resonance 1: peak 4.8 at 262 Hz. Accent level +11.1 dB at knob 1; slide t90 57.3 ms
  at slideTime 60; gate 0.712 of a step; output peak 0.761 on the default pattern, grid max 4.119 (cutoff 2394, resonance 0,
  envMod 1, accent 1).

## 2026-12-08 19:40 EST (00:40 UTC): the tier

Read Stinchcombe's two pages (timstinchcombe.co.uk ?pge=diode and ?pge=diode2, fetched to scratch): the full function is
1.06 s^3 (s+109.9)(s+34.0)(s+7.41) / (Hcore^-1 (s+97.5)(s+38.5)(s+4.45)(s+578.1)(s+20.0)(s+7.41) + 18.7 k s^4 (s+46.5)(s+4.40)),
with Hcore normalised (constant 1) and k the resonance; "based on SPICE simulation, so take it for what its worth".
Checked in Node that the Open303 ladder matrix (rows 2(x - y1 + y2), y1 - 2y2 + y3, y2 - 2y3 + y4, y3 - 2y4) has exactly
Stinchcombe's H_tb polynomial (1, 6.727, 14.142, 9.514, 1 after normalising), so the draft's linear core was already right.

First wrote my own tier from Stinchcombe's function alone (a tanh ladder, trapezoidal, coupling sections split so the linear
function is exactly his). It matched his function to 0.01 dB in Node. Replaced it the same hour with a port of JC303's filter
once A3 posted it (channel 19:29 and 19:33): JC303's loop gain is fitted to a transistor-level SPICE model, it has the Q21 load
and the output network, so it is the stronger candidate; Stinchcombe's function stays in the bench as an analytic cross-check.
Cloned midilab/jc303 at 93bf58f into scratch and ported dfl_DiodeLadderFilter.h (Hi-Fi path) and dfl_TB303OutputNetwork.h
at the default character settings. AGPL-3.0-or-later (SPDX lines of both files).

Draft tier unchanged: two 4.3 s patterns (defaults; resonance 0.9 / square) give the same sum of squares, peak and FNV-1a hash
of the samples with the old and the new processor.

Posted on the channel: the tier runs (to all), the row name and range (to B2).

## 2026-12-08 19:43 EST (00:43 UTC): measurement rules, written before any comparison with A2's tables

The bench's new section (10) measures the filter alone: `Classics.create(ctx, 'tb303', {_filterTest: true})` gives a node whose
input replaces the oscillator; the cutoff parameter is the filter's fc in Hz (no envelope, accent, VCA; the circuit tier keeps
C14, the node A2 calls vout). Excitation: an impulse of 1e-3, 2^18 samples, magnitude of the FFT.

Rules, fixed now (the S09 rows were run once at 01:00 UTC under the same rules, before A2's tables were read):
- One gain offset per model, reference and cutoff: the mean of (reference - model) in dB over the passband points at
  resonance 0. Passband points: 40, 60, 100, 150, 250, 400 Hz, those at or under 0.3 fc.
- Passband row: max |model - reference| over the passband points, at every resonance; pass within 0.5 dB.
- Peak rows (resonance 0.5 and up): the maximum over 0.3 fc to 3 fc (capped at 20 kHz), parabolic on the dB values; height pass
  within 1 dB, frequency within 2 %.
- A2's filter-ac.json is driven by a current, not a knob. Mapping, from the circuit (decided before running): a rung of two
  diodes at ICTL / 2 each is a conductance ICTL / (4 VT) across 33 nF, so the stage rate is 2 pi fpole (A2's fpole_hz); the
  processor's stages 2 to 4 run at 2 pi fc / sqrt(2) (both tiers: the draft's b0 and JC303's g = sqrt(2) tan(pi fc / fs)), so
  fc = sqrt(2) fpole. A2's res is the pot position; the processor's resonance knob is compared at the same value (for the
  circuit tier it is the pot; the draft applies Open303's skew to it). Currents whose fc lies in 200 Hz to 20 kHz (4 to 256 uA),
  all twelve resonance values. The reference's dB is interpolated linearly in log frequency between its 288 points.
- Every row printed, pass or fail; no tolerance changed after a result.
