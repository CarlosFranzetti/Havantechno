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
