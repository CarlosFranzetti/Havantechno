# A2: 808 circuit reference (Studio Crew, 10 December 2026)

Role: circuit engineer of the 808 team. Owns `tools/spice/808/**` and this transcript. Did not edit `app/engine/drums.js` or `tools/drums-score.js`.

**Nobody has listened to anything here and nothing has been compared with a real TR-808.**

## 1. Documents (02:35 to 02:36 EST, 07:35 to 07:36 UTC)

- emusic-diy.org/rolandmanuals answered (HTTP 200). It holds **no TR-808 and no TR-909 material**. Its Roland list:
  - Juno-106
  - Jupiter-6 calibration
  - PG-800
  - SH-7
  - SH-101
  - SH-5
  - the TB-303 main board (`tb303.gif`, used for `tools/spice/303/`)

  How I know: read (the directory listing).
- The proxy refused manuals.fdiskc.com, www.florian-anwander.de and archive.org (403). I stopped there and did not look for another route. How I know: measured (curl through the proxy).
- **Pages still needed**, posted to the coordinator at 02:36 EST. All are from the TR-808 Service Notes (first edition, 15 June 1981):
  - every voice drawing: BD, SD, LT/MT/HT and LC/MC/HC, RS/CL, CP/MA, CB, CY, OH/CH with the six-oscillator bank
  - the trigger and accent circuit
  - the mixer and output sheet
  - the parts list, for transistor and diode types
  - the circuit-description text pages

  The 909's analogue voice sheets are equally absent from emusic-diy.
- So every part value below is **second-hand**. It is B2's reading of the notes, from `docs/research/2026-11-09-box-crew/transcripts/B2-808.md`, third pass, 11 November 2026, which I read. I have not re-read any value against a drawing.

## 2. What was built

Everything is under `tools/spice/808/` (see its README):

- `models.lib`: a behavioural op-amp, GBW parameter, default 100 MHz.
- `bridged-t.cir`: the multiple-feedback bridged-T resonator core.
- `hat-filters.cir`: IC3's band-pass and the Sallen-Key high-passes.
- `run.js`: runs the decks, checks against hand formulas and writes the tables. The final run was 36 ngspice runs in 0.7 s, exit 0.
- `ref/resonators.json`, `ref/hat-filters.json`.

Only the cores that B2's values allow are covered:

- **covered:** the BD, SD, LT/LC, RS and CL resonators, and the metal-voice filters
- **not covered:**
  - the snare's noise path
  - the cowbell (topology unclear)
  - the clap envelope
  - the maracas
  - the HD14584 oscillators (B2's 2.07/RC factor is fitted, so a deck would be circular)
  - the accent switch, the Ge diodes, the decay pots, and any loading

Toms and congas are tabled for LT and LC only; B2 recorded the MT, HT, MC and HC values only through the table.

### Errors along the way (measured, `node tools/spice/808/run.js`)

The first run exited 1. Six checks failed:

| Check | Hand | Simulated |
|---|---|---|
| BD centre | 45.7 Hz | 56.8 Hz |
| BD stem shortened | 128.7 Hz | 132.8 Hz |
| RS | 452 Hz | 464 Hz |
| CL | 2526 Hz | 2447 Hz |
| IC3 stage a | 7207 Hz | 6879 Hz |

There were two causes:

1. **The injection resistor loaded the network.** The trigger went in through 100k from a grounded source, which put 100k in parallel with R1. The fix was to inject a current; the pulse is 40 uA, which is B2's 4 V normal trigger through 100k.
2. **The 1 MHz op-amp pulled high-Q, high-frequency stages down.** The GBW is now 100 MHz, so the checks test the network. The band-pass rows also carry `gbw_sensitivity` at 1 and 3 MHz.

After both fixes every check is within 0.4 to 2.7%.

## 3. Tables (measured, run.js; values second-hand from B2)

`ring_t10_ms` is the bare core's time from peak to 1/10. It is the same measure as drums-score's `t20`, but **without** the voice's decay network or loading.

| Voice, setting | Core f (Hz) | Core Q | Core t10 (ms) | Table (B2, p. 14) |
|---|---|---|---|---|
| bd808, R1 53.8k | 45.6 | 2.15 | 35 | 56 Hz |
| bd808, stem 6.8k (accent path) | 128 | 6.05 | 36 | "twice" (p. 5) |
| sd808 r1 | 249.5 | 17.1 | 52.7 | 238 Hz, t20 60 ms |
| sd808 r2 | 498 | 10.6 | 16.7 | 476 Hz |
| lt808 R1 1k / 1.25k / 1.5k | 96.6 / 86.4 / 78.9 | 14.2 / 12.7 / 11.6 | about 110 | 100 / 90 / 80 Hz |
| lc808 R1 1k / 1.25k / 1.5k | 214 / 191.5 / 174.8 | 10.9 / 9.7 / 8.9 | 38 to 41 | 220 / 185 / 165 Hz |
| rs808 | 451 | 6.66 | 11.8 | 455 Hz, 10 ms |
| cl808 | 2524 | 14.2 | 5.1 | 2500 Hz |

Hat and cymbal filters:

| Filter | Result | Comparison |
|---|---|---|
| IC3 stage a band-pass | peak 7184 Hz, +5.4 dB, Q 6.1 | paper 7100 Hz; 6879 Hz with a 1 MHz op-amp |
| IC3 stage b band-pass | peak 2614 Hz, +1.9 dB, Q 4.6 | paper 3440 Hz: B2's values do not give it |
| OH high-pass | -3 dB at 5.25 kHz, +8.2 dB at 8.2 kHz | 26 kHz if the resistors are swapped |
| CH high-pass | -3 dB at 8.0 kHz, +8.2 dB at 12.3 kHz | 27 kHz swapped |
| Cymbal high-pass (IC5a) | -3 dB at 13.0 kHz, +0.3 dB | 24 kHz swapped; paper corner about 10.5 kHz |

Posted on the channel at 02:40 EST (07:40 UTC).

## 4. For the engine agent: failing and `prior` 808 rows in drums-score

drums-score was run once at the start (measured, `node tools/drums-score.js`). It exited 1 at its baseline of 86 pass and 19 fail.

| drums-score row (engine vs table) | What the simulation says | Trust |
|---|---|---|
| lt808 period: low 11.45 vs 12.5 ms; default 10.19 vs 11.1 | The core rings at 78.9 Hz (12.7 ms) and 86.4 Hz (11.6 ms). That is within 2 to 4% of the table and slightly long. Being 8 to 10% short is the engine's own doing (sweep or start pitch), not the circuit's. Fit the settled pitch to the table, not higher. | medium (values second-hand; Ge bend and loading not modelled) |
| mt808 6.96 vs 7.4; ht808 5.73 vs 6.1 and 4.82 vs 5.4 | Not simulated (B2 recorded the R and C only for LT/LC). The LT result suggests the same: the core does not run fast. | low |
| lc808 5.08 vs 5.4; mc808 3.69/3.31/2.89 vs 4/3.6/3.2; hc808 2.43/2.29/2.04 vs 2.7/2.5/2.2 | LC core: 4.67 / 5.22 / 5.72 ms against the table's 4.5 / 5.4 / 6.1. The core's span (1.22 to 1) is narrower than the table's (1.36 to 1). The engine is short at every setting, by 6 to 10%. | medium for LC, low for MC/HC |
| sd808 t20 74.8 vs 60 ms | The r1 core alone falls to 1/10 in 52.7 ms; r2 in 16.7 ms. Loading can only shorten it. So the tonal part should be at or under about 53 ms, and the 60 ms in the table must include the noise/snappy tail. The engine's tone is too long. | medium |
| sd808 partials 238/476 (passing) | The core is 249.5 / 498 Hz, 4.5% above the table. Loading or tolerance would lower it. | medium |
| sd808 noise high-pass 1200 Hz (`prior`) | Not simulated: the noise network's topology is not recorded. | none |
| rs808 t20 12.4 vs 10 ms | The core falls to 1/10 in 11.8 ms at 451 Hz. The table's 10 ms is shorter than the bare core, so loading damps it. The engine should come down, towards 10. | medium-low |
| bd808 tune 56 (`manual`) | The core alone is 45.6 Hz. A path of about 100k to ground at the T node gives 56.8 Hz. Keep the engine at the table's 56. | low on the cause; the table stands |
| bd808 tone, droop (`prior`) | Not simulated (tone network and pulse shaper not read). The accent path (stem 6.8k) gives 128 Hz, so a pitch at the attack about 2.8 times the core's; B2's p. 5 note says "twice". | low |
| ch808 / oh808 metal oscillator set | Not simulated: the oscillator factor is fitted, so a deck would be circular. | none |
| oh808 high-pass (engine 7.8 kHz natural frequency) | With the smaller resistor to the output, the filter peaks +8 dB at 8.2 kHz and is -3 dB at 5.25 kHz. That is consistent with the engine's 7.8 kHz natural frequency if the engine gives the filter a Q near 2.5, not 0.7. | low (topology) |
| cy808 peaks (INFO); METAL.bp [3440, 7210] | Stage a 7184 Hz confirms 7210. Stage b gives 2614 Hz from B2's values, not 3440. That stays unreconciled until the drawing is read. | medium for a, low for b |
| cy808 high-pass 14.4 kHz (`manual`) | Natural frequency 14.4 kHz, Q 0.81: -3 dB at 13.0 kHz with almost no peak. The paper's about 10.5 kHz corner is not reached with B2's values. | low (topology) |
| cp808 accent (INFO), cb808, ma808 | Not simulated. | none |

## 5. Checks

- `node tools/spice/808/run.js`: exit 0.
- `node tools/drums-score.js`: exit 1, at its baseline of 86 pass and 19 fail. No engine file was changed.
- `tools/run-checks.sh --fast`: see the log and the hand-back.

## 6. What I am unsure of

- Every value is B2's reading, not mine.
- The high-pass resistor order.
- IC3 stage b.
- What loads the BD's T node.
- Whether the toms' MT/HT and congas' MC/HC parts scale as LT/LC do.
- The op-amp types.
