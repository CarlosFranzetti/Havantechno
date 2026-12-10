# TB-303 circuit decks (ngspice)

A simulated reference for the HVT-303: the TB-303's circuits as ngspice netlists, with part values read from the service notes' MAIN BOARD drawing, and reference tables made from them. Written by A2 of the Operator Crew on 8 December 2026 (ET). The full account (every value with its certainty, the hand checks, how far to trust the tables) is in `docs/research/2026-12-08-operator-crew/transcripts/A2-303-circuit.md`.

A simulation with generic transistor models is not a measurement of a unit. Nobody has compared these tables with a real TB-303.

## Run

```
node tools/spice/303/run.js                     # every table, about 31 s on this machine (259 ngspice runs)
node tools/spice/303/run.js --only filter-ac    # one group: filter-ac, filter-step, filter-dist, env, accent, vco, vca, slide
node tools/spice/303/run.js --quick             # reduced grids, a smoke test (tables marked quick: true)
node tools/spice/303/run.js --deck filter --param ICTL=64u,RES=0.9   # print a standalone deck for ngspice -b
```

Exit 0: every table written and every hand check within its tolerance. Exit 1: a hand check failed (named in the output). Exit 2: ngspice could not start or a simulation failed (its log is printed). `NGSPICE` overrides the binary (tested with ngspice-42).

## Source of the values

TB-303 service notes, MAIN BOARD drawing, as the single-page scan `https://emusic-diy.org/_media/rolandmanuals:tb303:tb303.gif` (3000 x 2080 GIF, fetched to a scratch folder and viewed as images in crops, twice; not in this repository). Designators are Roland's. Transistor types printed on the drawing: Q12, Q21, Q26 2SC1583; Q22 2SC2291; Q28 2SK30(O); Q39 2SK30(Y); A1 reads every other NPN as 2SC945(P) and PNP as 2SA733(P) from the parts notes. The circled-plus node is the 5.333 V reference (the drawing: "5.333V connects to pin 7 of IC16").

## Decks

| File | Block | What is circuit level, what is not |
|---|---|---|
| `models.lib` | device models | Generic cards chosen by A2 (no datasheet fit): `QGEN` NPN, `PGEN` PNP, `DGEN` diode, `JGEN` N-JFET. |
| `filter.cir` | VCF: input attenuator R62/C17/R70, bias R68/C16/R98, Q12 pair, R69, four-rung diode ladder (Q13-Q17, Q23 diode-connected; C18 .018, C19/C24/C26 .033 uF), top pair Q22 on R115/C30, output coupling C27/C25 .1 uF, Q21 pair (R110/R111 22K, R113/R114 100K, R116 10K, C29, Q20 with R112/R109/R108), Q19 follower R96, C14; resonance loop VR4a 50K(B), C15, R67, Q18 (R99, R66, C22, R94), C23, R97 | All circuit level except the expo converter Q9/Q10/Q11, replaced by an ideal tail sink `ICTL`. Q19's side of Q21 chosen for a negative loop (see the transcript). |
| `ladder.cir` | the ladder core alone with an ideal differential current drive | For the hand check of the ladder's corner. |
| `env.cir` | VCF envelope (MEG): C62 1 uF, R138 68K, VR6 1M(A), R152 100, D37, accent clamp IC12 (pins 3-4), D26-D28, R117 22K, Darlington Q41/Q40, Q39 | The trigger (Q37, C54, Q38, R148-R151) is a behavioural 1 ms pulse of 11.3 V. |
| `accent.cir` | accent sweep: the MEG, IC12 (pins 1-2), VR7 50K(B), D24, R46 47K, VR4b (second gang of RESONANCE), C13 1 uF, R63 220K into R71 2.2K at Q10's base | Routing of VR4b and the choice of R63 read with low certainty. |
| `vco.cir` | VCO timing capacitor C33 .01 uF, buffer Q28 + R105, square waveshaper Q8 with R35, C10, R34, R45, C11, R36 | The expo converter (Q26, IC11a) and reset comparator (Q24, Q25, Q27) are behavioural. |
| `vca.cir` | VCA input R121/C21/R124/R125 and IC15 BA662A | The OTA is a textbook tanh law (no datasheet found); load R127 low certainty. |
| `slide.cir` | pitch D/A (6-bit R-2R of 200K, R74-R90, R78) from 5.333 V, IC11b, IC12 pins 8-9 and 10-11, C35 0.22 uF | IC11b is an ideal follower. |

Each deck has one `.param` line that `run.js` rewrites, and no analysis of its own.

## Tables (`ref/`)

Every file says its deck, input, output, units, columns, hand checks and limits.

| File | Contents |
|---|---|
| `filter-ac.json` | AC response VIN (R62's far end) to vout (after C14): 288 frequencies, 10 Hz to 40 kHz; 8 ladder currents (2 to 256 uA) x 12 resonance positions; magnitude, phase, and the bare ladder top `ladder_db`. |
| `filter-step.json` | Step of 1 V and 6.5 V at VIN; 3 currents x 4 resonance positions; 30 ms at 10 us. |
| `filter-dist.json` | 110 Hz sine at VIN, 0.25 to 16 V peak; 3 currents x 3 resonance positions; fundamental gain, harmonics 2 to 10, THD. |
| `env-decay.json` | Decay time to 10 % against the DECAY knob (11 positions), accent off and on. |
| `accent-sweep.json` | Accent CV per step over 16 consecutive accents and an every-other pattern; 5 resonance x 2 accent positions. |
| `vco.json` | Frequency, saw and square levels and square duty against CV. |
| `vca.json` | VCA gain and third harmonic against level and control current (context only). |
| `slide.json` | Pitch CV after a note change, slide off and on, five intervals. |

## Hand checks (run.js prints and records them)

| Check | Hand | Simulated |
|---|---|---|
| Ladder alone, -3 dB at 64 uA | 435.9 Hz (nodal analysis, normalised corner 0.1460 x ICTL/(4 VT C)) | 434.4 Hz |
| Output coupling high-pass (C25/C27 into R113+R114 and Q21) | 78.6 Hz | 76.8 Hz |
| MEG decay to 10 %, DECAY max | 2.459 s (ln 10 x 1.068M x 1 uF; drawing 2.5 s) | 2.438 s |
| MEG decay to 10 %, DECAY min | 0.1566 s (ln 10 x 68K x 1 uF; drawing 200 ms) | 0.1565 s |
| C13 charge time constant, RES=1 | 67.5 ms ((R46 + 50K) parallel (R63 + R71), x 1 uF) | 68.2 ms |
| VCO at CV 2.75 V | 110 Hz (drawing) | 110.9 Hz |
| VCA small-signal gain, 0.5 mA | 4.489 | 4.477 |
| Slide time constant | 22.0 ms (100K x 0.22 uF) | 21.9 ms |
| D/A step | 83.33 mV (5.333 V / 64) | 83.31 mV |
