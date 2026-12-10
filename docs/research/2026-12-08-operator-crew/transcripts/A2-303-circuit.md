# A2: the TB-303's circuit as a simulated reference

A2 (Opus), Operator Crew, 8 December 2026, 19:28 to 19:57 EST (00:28 to 00:57 UTC, 9 December). Brief: `../BRIEF.md`, strategy steps B1 and B2 (`docs/plans/2026-11-21-strategy.md`). Files written: `tools/spice/303/**` (decks, models, `run.js`, `README.md`, `ref/*.json`) and this transcript. Log: `log-A2.md`.

Nobody has listened to anything here and no table has been compared with a real TB-303. Every number below is either read from a drawing, worked out by hand, or simulated with generic device models.

## 1. The document

- **Read:** TB-303 service notes, MAIN BOARD drawing, as the single-page scan `https://emusic-diy.org/_media/rolandmanuals:tb303:tb303.gif` (3000 x 2080 GIF; the Circuit Crew's C1 had listed this address but not viewed it). Fetched to my scratch folder only. I viewed it as images in crops at 1.1x to 2.2x, every block twice (a first pass for values, a second pass at higher zoom over the ladder, the envelope and the accent wiring). A1 viewed the same scan independently and agrees it is the best one available (channel, 19:33 EST); A1 found no switch-board sheet on that host.
- **Not reachable:** `bee.mif.pg.gda.pl` (no DNS from here), `experimentalistsanonymous.com` (refused by the proxy). The parts list with Roland part numbers (C1 had read its text layer earlier) was therefore not re-read by me.
- **Annotations on the scan itself** (read): "TUNE: 110 Hz (SET TUNING CV OUT: 2.75 V (A KEY))", "WIDTH: 1 OCT/VOLT", "POSISTOR: R100", "(R74-R90) MATCHED PAIR .1% SELECTED MFR: R74-R90" (A1 notes the other printing says 1 %), "5.333V connects to pin 7 of IC16 (POWER SUPPLY)", "DECAY VR MAX T=2.5 sec. MIN T=200ms." with a sketch defining T as 100 % to 10 %, the saw "12V / 5.5V / GND", the square "8V / 5V / GND (9 ms KEY A)", the TP6 burst "2 ms ± .5 ms, 5.8 V / 5.2 V, (15 ms KEY C: see ADJ. VCF)", and, next to R126, a note in another hand: "ROLAND TYPO-2.?K" (the digit after the point is not legible).
- The circled-plus node symbol is the 5.333 V reference (from the box quoted above). The arrow symbol is the 12 V rail (the label "12V" at IC16, and the saw's top at 12 V).

## 2. Part values, with designators and certainty

Certainty: **sure** (read twice, the characters are clear), **likely** (read twice, one character or the connection is less clear), **uncertain** (alternatives given). "Connection" marks a value I am sure of whose wiring I am not.

### 2.1 VCF (four-pole diode ladder, coupling, output pair, resonance path)

| Designator | Value | Certainty | Role in the deck |
|---|---|---|---|
| R62 | 220K | sure | input from the waveform switch |
| C17 | 1 uF 50 V | sure | input coupling to Q12's left base |
| R70, R98 | 2.2K, 2.2K | sure | Q12 bases to the bias node |
| R68 | 2.2K | sure | bias node from 5.333 V |
| C16 | 10 uF 16 V | sure | bias node decoupling |
| Q12 | 2SC1583 (dual) | sure | input pair |
| R69 | 2.2K | sure | Q12's emitters to Q11's collector |
| Q13, Q14, Q16 / Q15, Q17, Q23 | type not printed (2SC945 per A1's general reading) | sure (designators); the diode connection (base strapped to collector) likely | ladder rungs |
| C18 | 0.018 uF | sure | bottom rung |
| C19, C24, C26 | 0.033 uF each | sure | rungs 2, 3, top |
| Q22 | 2SC2291 (dual) | sure | top pair, bases joined |
| R115 | 10K | sure | Q22 bases from the rail (connection likely: JC303's deck treats Q22 as diode-connected instead, A3 19:33) |
| C30 | 10 uF 16 V | sure | Q22 base decoupling |
| R95, C28 | 100, 47 uF 16 V | sure | VCF rail filter |
| C27, C25 | 0.1 uF each | sure | ladder top to Q21's bases |
| R113, R114 | 100K, 100K | sure | Q21 base bias |
| R116 | 10K | sure; connection likely (to the 5.333 V node) | bias for R113/R114 and the Q20 divider |
| C29 | 1 uF 50 V | sure | that bias node's decoupling |
| R112, R109 | 10K, 10K | sure | Q20 base divider |
| Q20, R108 | (2SC945), 2.2K | sure | Q21 tail |
| Q21 | 2SC1583 (dual) | sure | output pair |
| R111, R110 | 22K, 22K | sure | Q21 collector loads |
| Q19, R96 | (2SC945), 10K | sure; **which Q21 collector drives Q19: uncertain** | output follower |
| C14 | 1 uF 50 V | sure | output coupling |
| C15 | 1 uF 50 V | sure | resonance wiper to Q18 |
| R67 | 2.2K | sure; connection likely | into Q18's base |
| R99, R66, C22 | 100K, 100K, 1 uF 50 V | sure | Q18 bias from 5.333 V |
| Q18, R94 | (2SC945), 10K | sure; R94's far end (to ground through the FREQ test point) likely | feedback buffer |
| C23, R97 | 1 uF 50 V, 10K | sure | feedback into Q12's right base |
| VR4 | 50K(B), dual gang ("B" is linear in Japanese part coding, from memory) | sure | RESONANCE: gang a in the feedback, gang b in the accent path |
| Q9, Q10, Q11 | (2SC945) | sure | expo converter (not simulated: replaced by an ideal sink) |
| R71 | 2.2K | sure | Q10's base to ground (the CV summing resistor) |
| R73, TM3 | 100K, 470K trimmer | sure | cutoff trim ("FREQ") |
| R63, R72 | 220K, 100K | sure; which of them carries the accent and which the envelope: uncertain | CV inputs to Q10's base |
| R64, R65 | 10K, 10K | sure | Q9's base divider |
| R47, R61 | 10K, 10K | sure | CUTOFF and ENV MOD pot ends |
| VR3 | CUTOFF FREQ: value not legible in my crops | not read | |
| VR5 | 50K(A) | sure | ENV MOD |

### 2.2 VCO and waveshaper

| Designator | Value | Certainty |
|---|---|---|
| Q26 | 2SC1583 | sure |
| C33 | 0.01 uF | sure (the timing capacitor: it sits at Q28's gate, where the 5.5 to 12 V saw is drawn) |
| Q28, R105 | 2SK30(O), 10K | sure |
| R103 | 220K | sure |
| R102 | "100" | uncertain: 100 ohm or 100K (the "K" printed nearby may belong to TM4) |
| TM4 | TUNE trimmer, value "1K(B)" | uncertain (alternatives: 4.7K; characters crowded) |
| TM5, R106 | 4.7K trimmer (WIDTH), 27K | sure |
| R100 | 560 ohm, posistor | sure |
| R104 | 2.2K | sure |
| C34 | 0.001 uF | sure (IC11a's feedback) |
| R118, R101 | 100K, 10K | sure |
| Q24, Q25, Q27, D25 | reset comparator | types not printed |
| C31, C32 | 10 uF 16 V each | sure |
| Q8 | PNP (2SA733 per A1) | sure (designator) |
| R35, C10, R34 | 100K, 0.01 uF, 10K | sure |
| R45, C11 | 22K, 1 uF 50 V | sure |
| R36 | 10K, to 5.333 V | sure |

### 2.3 VCA

| Designator | Value | Certainty |
|---|---|---|
| IC15 | BA662A | sure |
| R121, C21 | 220K, 0.01 uF | sure |
| R122, C22 (VCA) | 100K, 0.01 uF | value sure; **designator C22 also appears in the VCF (1 uF by R66)**: one of the two is a drawing error or my misreading |
| R124, R125 | 2.2K, 2.2K | sure |
| R126 | "2.?K" with the note "ROLAND TYPO" | uncertain (2.2K assumed; not used in a deck) |
| C37, C38 | 10 uF 16 V, 1 uF 50 V | sure |
| R127, R128, R129 | 47K, 220K, 22K | values sure; network connection uncertain (R127 used as the OTA's load) |
| R119, R120, C36, D27 (VCA) | 47K, 22K, 0.033 uF | values sure; **D27 also appears in the envelope clamp** (same issue as C22) |
| C40, R162 | 10 uF 16 V, 2.2K | sure |
| VCA envelope: D36, R134, C41, Q32, R130, R132, R123, C42, Q31, R131, R133 | -, 22K, 0.1 uF, -, 100, 100, 1.5M, 1 uF 35 V, -, 220K, 2.2K | values sure; topology not resolved, not simulated |
| D34, R137, D35 | -, 1K, - | sure; the accent's path into the VCA, not simulated |

### 2.4 Envelope generator (MEG) and accent

| Designator | Value | Certainty |
|---|---|---|
| C62 | 1 uF 35 V | sure |
| R138 | 68K | sure |
| VR6 | 1M(A), ENV DECAY, wiper joined to pin 3 | sure; its far end to ground likely |
| R152, D37 | 100, - | sure |
| C54, R148, R149, R150, R151, C55, Q38 | 0.047 uF, 10K, 10K, 22, 22K, 47 uF 16 V | sure (trigger; behavioural in the deck) |
| Q41, Q40 | Darlington | sure |
| Q39 | 2SK30(Y), gate to source | sure |
| IC12 | 4066 (pins 3-4 control 5 from ACCENT; pins 1-2 control 13) | sure; what pins 1-2 switch, likely |
| D28, D27, D26 | clamp chain | sure |
| R117 | 22K, from 5.333 V | value sure; joins at D27/D26: likely (alternative: across D28+D27) |
| VR7 | 50K(B), ACCENT | sure |
| D24, R46 | -, 47K | sure |
| C13 | 1 uF 50 V | sure |
| VR4b | the RESONANCE pot's second gang: pin 1 to R46, pin 3 to C13, wiper out | uncertain (read from three lines entering the pot; the orientation decides whether high resonance takes the accent from C13 or from R46) |
| Q37, R146, R144; Q36, R142, C72, R147, R143, R145; IC13 HD14013, Q35, R139, R140, R141 | -, 22K, 10K; -, 10K, 10 uF 16 V, 22, 10K, 10K; -, -, 100K, 100K, 100K | sure (gate and slide logic; not simulated) |

### 2.5 Slide and pitch D/A

| Designator | Value | Certainty |
|---|---|---|
| R74 to R90 | 200K, matched pairs (".1 %" on this scan, "1 %" on the later printing per C1 and A1) | sure (value); tolerance uncertain |
| R78 | 200K (ladder termination) | likely |
| IC9 | 4174 | sure |
| IC11b, R107 | AN6562, 2.2K feedback | sure |
| IC12 | pins 8-9 (control 6) and 10-11 (control 12) | sure |
| C35 | 0.22 uF | sure |
| Q30, Q29, R93, R92, R91, R59 | -, -, 100K, 100K, 1M, 100K | sure (they drive the two switch controls in opposite senses) |
| D30, D31 | CV clamp diodes | sure |

The ladder reads as a 6-bit R-2R network: each bit through one 200K, each rung two 200K in parallel (100K), so its output resistance is 100K and one bit is 5.333 V / 64 = 83.3 mV, one semitone at 1 V/oct. That the 5.333 V reference divides to exactly 1/12 V per step is a consistency check on the reading. The Devil Fish manual (Patch Crew P1, section 1.7) gives the same pair, 100K and 0.22 uF, for the slide.

### 2.6 Values I could not read with certainty (summary)

1. Which Q21 collector drives Q19 (decides the loop's sign). Chosen: the one that makes the resonance loop negative at low frequency; the other gives no resonance peak and a loop with gain about 16 at low frequency that would latch. JC303's deck made a choice too ("Q19 driven from c21a", A3).
2. VR4b's orientation, and whether R63 (220K) or R72 (100K) carries the accent. Chosen: R46 at pin 1, C13 at pin 3, wiper through R63.
3. R116's supply (5.333 V chosen). If it were 12 V, Q21's tail and the loop gain change.
4. R117's junction (D27/D26 chosen).
5. R102 (100 or 100K) and TM4 (1K(B) or 4.7K).
6. VR3 (CUTOFF) value: not read.
7. Duplicate designators D27 and C22 (VCF and VCA each).
8. R126 ("2.?K", annotated as a Roland typo on the scan).
9. R74 to R90 tolerance: 0.1 % or 1 %.
10. The ladder transistors' type (not printed beside them) and their diode connection (base to collector) - likely; the drawing shows no bias resistors for their bases, which only fits a diode connection.

## 3. Models

All in `tools/spice/303/models.lib`, chosen by me; none is a fit to a Roland part or a datasheet.

- `QGEN` NPN: IS 1e-14, BF 250, BR 4, VAF 100, IKF 0.1, RB 20, RE 0.5, RC 2, CJE 8p, CJC 4p, TF 0.5n, TR 50n. Stands in for 2SC1583, 2SC2291 and 2SC945.
- `PGEN` PNP: the same kind for 2SA733.
- `DGEN` diode: IS 2.5n, N 1.75, RS 0.6 (of the kind quoted for a 1N4148, from memory).
- `JGEN` N-JFET: VTO -1, BETA 2m (IDSS 2 mA, inside the 1.2 to 3.0 mA range I remember for the Y grade; from memory, not read).
- Behavioural parts: the expo converter (ideal tail sink `ICTL`), the MEG's trigger (a 1 ms, 11.3 V pulse through D37 and R152), the VCO's expo converter and reset comparator (ideal current and a hysteresis switch), the BA662A (tanh OTA), IC11b (ideal follower), the 4066 switches (300 ohm on).
- Temperature 27 C, VT 25.85 mV. ngspice-42.

## 4. Hand checks

Each is computed in `run.js` and printed on every run; a failure exits 1.

| Check | Hand | Simulated | Tolerance |
|---|---|---|---|
| Ladder core alone (`ladder.cir`), -3 dB at ICTL 64 uA | 435.9 Hz | 434.4 Hz | 3 % |
| Output coupling high-pass, C25/C27 into R113+R114 and Q21's input (2 beta / gm) | 78.6 Hz | 76.8 Hz | 15 % |
| MEG decay to 10 %, DECAY full (ln 10 x (68K + 1M) x 1 uF) | 2.459 s | 2.438 s | 5 % |
| MEG decay to 10 %, DECAY zero (ln 10 x 68K x 1 uF) | 0.1566 s | 0.1565 s | 5 % |
| C13 charge time constant, RES 1, steady 8 V on VR7 ((47K + 50K) parallel 222.2K, x 1 uF) | 67.5 ms | 68.2 ms | 10 % |
| VCO frequency at CV 2.75 V | 110 Hz | 110.9 Hz | 2 % |
| VCA gain at 1 kHz, Iabc 0.5 mA (2.2K / abs(222.2K + Z(C21)) x Iabc/(2 VT) x 47K) | 4.489 | 4.477 | 5 % |
| Slide time constant (100K x 0.22 uF) | 22.0 ms | 21.9 ms | 5 % |
| One D/A step (5.333 / 64) | 83.33 mV | 83.31 mV | 1 % |

How the ladder's hand figure is made: in the differential half-circuit each rung node has the two diodes' conductance g = (ICTL/2)/VT to its neighbours (the top rung to Q22's fixed bases, the bottom rung driven by Q12's differential current), and twice the rung capacitor to ground. With s scaled by wp = ICTL/(4 VT C), C = 0.033 uF, the four node equations give the response; with equal capacitors they reduce to 1/(s^4 + 7s^3 + 15s^2 + 10s + 1) (the solver reproduces that polynomial's -3 dB point, 0.1185), and with the 0.018 uF bottom rung the -3 dB point is 0.1460 wp.

Comparisons with the drawing's own figures: the decay at DECAY full agrees (2.44 s against 2.5 s); at DECAY zero the deck gives 0.157 s against the drawing's 200 ms (22 % short: the pot's end resistance, C62's tolerance or a part I have not placed). The square from Q8 sits at 5.3 V to 9.0 V at 110 Hz against the drawing's 5 V to 8 V (the high level is 1 V higher; the generic PNP and my reading of the C10/R34/R35 network are the suspects); its duty falls from 0.53 at 28 Hz to 0.41 at 110 Hz and 0.11 at 442 Hz.

Two figures recorded but not checked: the same ladder corner inside the whole circuit is 362 Hz, not 434 Hz, because the output pair loads the top rung (removing C25/C27 gives 389 Hz) and the input pair works from 2.2K sources (shorting R98 gives 413 Hz). The loop gain at full resonance is 16.2 (forward 93.0 from Q12's base difference to vout, times 0.1745 back to Q12's right base at 500 Hz, ICTL 256 uA), against the 18.7 x pot B1 quotes from Stinchcombe.

## 5. The tables

`tools/spice/303/ref/`, regenerated by `node tools/spice/303/run.js` in about 31 s (259 ngspice runs, 4-core machine), exit 0. Each file states its deck, input and output nodes, units, columns, hand checks and limits.

- `filter-ac.json`: small-signal response from VIN (R62's far end) to vout (after C14, across VR4), 288 frequencies from 10 Hz to 40 kHz, for 8 ladder currents (2 to 256 uA) and 12 resonance positions; magnitude, phase and the bare ladder top. Findings: unity-gain ladder; the RES 0 response has a low-frequency roll-off near 77 Hz (C25/C27 into Q21) and a high side at 0.121 x fpole (fpole = ICTL/(4 VT C)); the resonance peak moves up with resonance, from about 0.45 x fpole at RES 0.2 to 1.36 x fpole at RES 1, far above the RES 0 corner, as a diode ladder's does; raising resonance lowers the passband (at 110 Hz, 64 uA: -2.4 dB at RES 0, -9.3 at 0.1, -19.0 at 0.5, -24.2 at 0.9, -25.4 at 1; the 303's bass loss); at RES 1 the peak is +2.3 dB at 64 uA and +11.5 dB at 256 uA and absent at 8 uA, because the coupling high-passes sit inside the loop and weaken resonance at low cutoff.
- `filter-step.json`: 1 V and 6.5 V steps (6.5 V is the saw's full swing) at 3 currents and 4 resonance positions; no case rings on, so this model does not self-oscillate at RES 1.
- `filter-dist.json`: a 110 Hz sine at 0.25 to 16 V peak. At RES 0 and 64 uA, THD 0.39 % at 1 V, 5.8 % at 4 V, 22 % at 8 V, 34 % at 16 V; with resonance the loop linearises the pair (0.38 % at 16 V at RES 0.5).
- `env-decay.json`: decay to 10 % against DECAY (11 positions): 0.157 s to 2.44 s at C62, 0.11 s to 1.71 s at the Darlington output. With accent the clamp shortens the decay: the output reaches 10 % in 0.11 to 0.17 s whatever the knob, which is the "accent forces the short decay" behaviour.
- `accent-sweep.json`: the accent CV per step for 16 consecutive accented sixteenths at 120 BPM and an every-other pattern. At ACCENT full and RES 1 the first accent puts 23 mV on Q10's base and the run settles at 34.6 mV by the fifth (x 1.50); at RES 0 it goes from 42 to 55 mV (x 1.32). About 4 % more ladder current per millivolt.
- `vco.json`, `vca.json`: context; not references for tolerances.
- `slide.json`: the pitch CV after a note change, slide off and on: tau 21.9 ms and 10-90 % in 48.4 ms for any interval (an exponential in volts, so in octaves); without slide, a step in under 0.1 ms.

## 6. How far to trust them

- **What the simulation can stand for.** The ladder's shape against frequency comes from the diode law (VT and current) and the capacitor values, which every silicon junction shares; so the shape of `filter-ac.json` at small signal, the place of the resonance peak relative to fpole, the coupling corners and the time constants (decay, accent, slide) are as good as the value readings and the topology. The hand checks agree with the decks within 1 % where the circuit is simple enough to compute.
- **What it cannot stand for.** (1) Generic models: beta (which sets the 77 Hz corner through Q21's input resistance, and part of the loop gain: `filter-ac.json`'s `beta_sensitivity` shows BF 150 and 400 against the unsourced 250 moving the RES 0 response by -3.2 / +2.3 dB at 40 Hz and the RES 0.9 peak by -2.1 / +1.9 dB), Early voltage, mismatch between the halves of a 2SC1583 pair, leakage and noise are not a unit's; a real pair's offset would add even harmonics that this symmetric model lacks. (2) The expo converter is ideal, so there is no table of the CUTOFF and ENV MOD knobs against frequency; the TP6 adjustment target (15 ms burst at key C) is not used. (3) Topology choices in section 2.6, above all the loop's sign and the accent routing; the accent table is a shape, not a level. (4) The loop gain (16.2 at full resonance) depends on Q21's tail current, so on R116's supply; it is near the diode ladder's critical value (about 18 for equal rungs), so small changes decide whether a unit self-oscillates, and units are said to differ (not verified). (5) Temperature: 27 C; the expo converter's drift and the posistor R100 are not modelled. (6) Tolerances: capacitors are taken at nominal; electrolytics in the coupling and the envelope (C62, C13, C14, C15, C17, C23) could be 20 % or more off in a 1982 unit. (7) Nothing here has been compared with a recording or a measurement of a TB-303.

## 7. What B1 and the others were told (channel)

- 19:29 EST to all: the scan, the ladder's capacitors and transistors.
- 19:39 and 19:47 EST to B1: each table's path and format as it appeared, the span (VIN to vout, what sits between), the column order, the loop gain, and a correction of the passband-loss figure; 19:56 EST: BF 250 has no source, and the beta sensitivity.
- To B2: the slide circuit and `slide.json`.

## 8. Not done

- No deck for the gate and trigger logic (Q35, Q36, Q37, Q38, IC13), the VCA envelope, the mixer or the headphone amplifier.
- No table of the cutoff and env-mod knobs against frequency (needs the expo converter's wiring, read with only partial certainty).
- The parts list text (Roland part numbers) was not re-read: its host is unreachable from here.
