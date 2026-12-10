# Log W1: HVT-808 engine lead (Studio Crew)

Owns `app/engine/drums.js` (808 voices; the 909 voices must stay sample-identical), `tools/drums-score.js`, `tools/drums-check.js`, `tools/drums-bench.js` (new). Nobody has listened to any voice and nothing has been compared with a real TR-808.

## 2026-12-10 02:49 EST (07:49 UTC) Start

- Read: BRIEF.md, channel, RESEARCH.md (HVT-808 and HVT-909), Box Crew REPORT.md with the 11 November addendum, B2-808.md (all three passes), A2-808-circuit.md, tools/spice/808/README.md, drums.js (808 section lines 328 to 631 and the API), drums-score.js.
- Copies of the three owned files before any edit are in my scratchpad (not in the repository).
- Measured, `node tools/drums-score.js`: exit 1, PASS 86 FAIL 19 INFO 12 (117 rows), the baseline. 808 fails: sd808 t20 74.8 vs 60; ch808 and oh808 "metal oscillator set" (labelled INFO but scored FAIL); lt808 x2, mt808 x1, ht808 x2, lc808 x1, mc808 x3, hc808 x3 periods 6 to 11 % short; rs808 t20 12.4 vs 10. 909 fails (not mine, unchanged by this work): rs909 partials, cp909 count, ch909 tc at min.

## 2026-12-10 02:56 EST (07:56 UTC) Tools; toms and congas

- New `tools/drums-bench.js`; `tools/drums-score.js` now exports its DSP and harness (runs as before). Bench baseline saved in my scratchpad (bench-before.json, 909-before/ raw renders).
- Measured (bench): rs909 is not bit-repeatable between two runs of the same code in Chromium (max difference 4e-7 to 2e-5); every other 909 render is. The identity proof allows rs909 1e-4, every other render 0.
- Measured (getFrequencyResponse in Chromium): highpass/lowpass Q is in dB (gain at f0 = Q dB; Q 0.7 gives +0.75 dB, a linear Q of 1.08). Bandpass Q is linear.
- Toms/congas, measured with bench keys: with noise=0 the oscillator sits on the engine's pitch exactly; the noise prior (io-808 0.2 doubled to 0.4 by A12, no source) was as loud as the tone and pulled the autocorrelation 6 to 11 % short. With the noise at io-808's 0.2 the remaining 2 to 6 % comes from the p. 6 diode bend (sweep 0.3, tc 5 ms) inside the scorer's 100 ms window; with sweep=0 the settled pitch is the table's to 0.1 %.
- Engine: TUNING runs through the table's three periods (quadratic in the knob; before, linear in Hz between the ends, so HT/LC mid were 192.5 Hz against 185, MT 140 against 135, HC 412.5 against 400); noise gain 0.4 -> 0.2 (io-808); the noise low-pass gets a Butterworth Q (Q_BW, -3.01 dB) instead of 0.7 dB.
- Scorer (for ruling): tom/conga period rows read from 10 ms after the attack (diode bend, p. 6). Result: 30/30 tom and conga rows pass, periods within 1.6 % of the table.

## 2026-12-10 03:00 EST (08:00 UTC) sd808, rs808, hats, cymbal, cowbell

- sd808: each resonator its own decay, r1 t10 53 ms and r2 at 16.7/52.7 of it (A2's simulated cores); noise high-pass 2750 Hz Q 0.73 (B2's C66/C67/R201/R202, Sallen-Key assumed, hand formula; was 1200 Hz with no source); noise level against tone (trimmer, unread) set to 0.53 so the whole voice reaches 1/10 in the table's 60 ms (measured 59.2 ms; 0.42 gave 53.5, 0.7 gave 67.9). Noise gate tau 48 ms kept.
- rs808: the 455 Hz part is now the 1 ms trigger pulse into a band-pass of Q = t10 pi f / ln10 (a struck resonator, as the bridged-T is). Ring 10 ms measured 12.8 ms on the whole voice; the onset, click and 1667 Hz element add about 2.8 ms (measured at 10 and 30 ms), so the ring is set 2.8 ms under the knob: voice measures 9.8 ms. The level is scaled so the ring's peak is the old envelope's 1.4 at any setting.
- Metal bank: free-running oscillator phase (each hit's oscillators start where an oscillator running since time 0 would be); band-pass Qs 4.6 / 6.1 (B2 values, MFB hand formula = A2's simulation); hat high-pass Q 2.51, cymbal high-pass Q 0.81 (Sallen-Key, smaller resistor in the feedback, as A2's main rows). Spread is a fixed per-unit pattern now, not Math.random per hit.
- Hats: with those filters the two-band hat (0.6x prior on the upper band) measured OH 32 to 40 % short; the service notes gate each hat with one transistor (Q27 OH, Q30 CH), so one VCA per hat. The peak-to-1/10 read on the beating sum is early (0.68 OH, 0.88 CH), so STRETCH is per hat: OH 1.47, CH 1.13 (was 1.48 both). OH 88 / 394 / 616 ms against 90 / 450 / 600, CH 48.6 against 50.
- Scorer (for ruling): peaks rows marked info now report INFO (the ch808/oh808 metal-set rows were labelled INFO but scored FAIL).
- cb808: envelope from the circuit B2 read (C9 shares into R82 + C34: tau 10.55 ms, to 0.32): fast part 0.68 (was 0.75 with io-808's 15 ms); long stage refit STRETCH.cb 2.2 -> 1.9: t10 50.4 ms against 50.

## 2026-12-10 03:26 EST (08:26 UTC) bd808, Butterworth corners, levels, scorer fix, checks

- bd808: attack shift 2.8x -> 2.34x (A2's SPICE run with the ~100k load that gives 56.8 Hz settled gave 132.8 Hz shortened); one 6 ms window on every hit, the extra 2x/4 ms window on accent removed (manual p. 5 and Werner describe the same Q43 switch on the same stem).
- Butterworth corners (Q_BW = -3.01 dB) on the 808 filters meant as Q 0.707: bd808 click and TONE low-passes, ma808 high- and low-pass, tom noise low-pass. 909 untouched.
- ma808: its linear fall now reaches 1/10 at DECAY (was at 0.9 x DECAY): t10 21.4 -> 23.9 ms against 25.
- Levels: OUT808 re-trimmed so the accented RMS over 300 ms is unchanged for every voice whose structure changed (sd, ch, oh, cy, cb, toms, congas, ma); peaks move instead (table below).
- drums-score: the autocorrelation now takes its 0.9 threshold from the largest local maximum. With the old rule the kick returned no period (a 56 Hz signal correlates 0.94 at the 1 ms minimum lag). For ruling.
- Measured: drums-score new scorer + new engine 100 pass / 3 fail (the three 909 rows); new scorer + old engine (mirror of the tree in my scratchpad with the saved drums.js) 94 / 9; old scorer + new engine 95 / 10 (bd808 period n/a, ch/oh metal-set rows, mc808 high and hc808 x3 periods with the diode bend in the window).
- 909 identity: `node tools/drums-bench.js --voices <eleven 909> --hash-only --against <before dump>`: all 22 renders identical (max difference 0). sd909 accented also flickers by 1.9e-8 between runs of unchanged code (seen 3 of 4 runs); allowance 1e-6, rs909 1e-4.
- drums-check: 6 rows updated (each with its source in a comment), 10 new rows in section 11: 382, exit 0.
- run-checks --fast (RECUT_PYTHON set): exit 1 from app/engine/selfcheck.js (2 of 537: "kick band: steps folded" and a separation progress line) and faces-check (58 definitions, wants 54). selfcheck fails the same two with the old drums.js (mirror run, exit 1); faces counts 27 drum voices, unchanged by me. Not mine. Every other check exit 0; drums-score 100/3, exit 1.

Before and after (tools/drums-bench.js, vel 1, 44.1 kHz; "a -> b" where it changed):

| voice | f at 0 ms / 40 ms (Hz) | t10 (ms) | peak normal / accent (dBFS) | accent ratio | RMS accent 300 ms (dBFS) | centroid 0-100 ms (Hz) |
|---|---|---|---|---|---|---|
| bd808 | 56.4 / 55.5 → 57.1 / 55.5 | 290.9 → 303.0 | -9.2 / -1.2 → -9.7 / -1.6 | 2.50 → 2.53 | -11.4 | 56 |
| sd808 | 240.6 / 249.4 → 240.7 / 249.5 | 74.8 → 59.2 | -11.8 / -1.9 → -11.2 / -1.3 | 3.14 → 3.11 | -22.2 | 5403 → 6628 |
| cp808 | - | 97.1 | -8.6 / -2.6 | 2.00 | -20.4 | 1562 |
| ch808 | - | 49.3 → 48.6 | -8.1 / -2.1 → -10.4 / -4.4 | 2.00 | -27.7 | 10228 → 9463 |
| oh808 | - | 437.8 → 394.0 | -8.2 / -2.2 → -11.3 / -5.2 | 2.00 | -19.1 | 8017 → 7565 |
| cy808 | - | 780.9 → 790.0 | -8.4 / -2.4 → -9.9 / -3.9 | 2.00 | -19.2 | 2935 → 3801 |
| cb808 | 800.6 / 800.4 → 800.4 / 802.5 | 53.3 → 50.4 | -11.7 / -1.0 → -10.8 / -0.1 | 3.43 | -24.0 → -23.9 | 2008 → 2009 |
| lt808 | 98.0 / 95.9 → 92.8 / 90.5 | 180.1 → 181.1 | -11.7 / -1.0 → -12.4 / -1.7 | 3.43 | -16.7 | 962 → 236 |
| mt808 | 158.4 / 147.3 → 143.2 / 135.9 | 116.9 → 116.1 | -11.7 / -0.5 → -12.4 / -1.1 | 3.67 | -18.1 | 1223 → 320 |
| ht808 | 215.8 / 201.0 → 198.5 / 187.3 | 90.5 → 86.4 | -11.6 / -0.9 → -12.1 / -1.4 | 3.43 | -19.5 | 1352 → 396 |
| lc808 | 215.8 / 196.7 → 198.3 / 186.5 | 164.9 → 162.7 | -11.6 / -0.9 → -12.2 / -1.5 | 3.43 | -17.3 | 1125 → 349 |
| mc808 | 319.2 / 295.4 → 302.1 / 278.7 | 91.7 → 90.1 | -12.3 / -1.9 → -12.8 / -2.4 | 3.33 | -20.1 | 1816 → 555 |
| hc808 | 462.3 / 439.1 → 436.2 / 398.9 | 82.5 → 76.9 | -12.0 / -1.3 → -12.6 / -1.9 | 3.43 | -20.5 | 2082 → 706 |
| rs808 | 426.8 / - → 436.5 / - | 12.4 → 9.8 | -9.7 / -1.1 → -10.2 / -1.5 | 2.68 → 2.74 | -23.7 → -23.6 | 614 → 711 |
| cl808 | 2523.6 / 2526.1 | 25.4 | -13.8 / -3.7 | 3.20 | -23.2 | 2527 |
| ma808 | - | 21.4 → 23.9 | -12.4 / -8.0 | 1.67 | -32.7 → -32.2 | 7066 → 6912 |
