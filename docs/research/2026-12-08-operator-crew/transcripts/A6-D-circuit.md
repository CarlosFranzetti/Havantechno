# A6: the Minimoog Model D's circuit as a simulated reference

A6 (Opus), Operator Crew, 8 December 2026, 19:53 to about 20:40 EST (00:53 to 01:40 UTC, 9 December). Brief: `../BRIEF.md` (wave 2). Files written: `tools/spice/modeld/**` (decks, models, `run.js`, `README.md`, `ref/*.json`) and this transcript. Log: `log-A6.md`. Layout follows A2's `tools/spice/303/`.

Nobody has listened to the HVT-D against anything here, and no table has been compared with a measurement of a real Model D. Every number below is read from a drawing, read from a third party's transcription (said so each time), worked out by hand, or simulated with generic device models.

## 1. The documents

- **Read (filter):** the drawing titled "CIRCUIT NO. 6 VOLTAGE CONTROLLED FILTER", `https://emusic-diy.org/_media/schematics:filters:minifilt.gif` (3000 x 1771 GIF), linked from `https://emusic-diy.org/schematics:filters` as "Moog Minimoog Filter". Fetched to `/tmp/claude-0/a6/` only and read as image crops at 1x to 3x, the ladder, the expo converter, R54 and the output amplifier twice. It has **no title block, no date and no revision**. Its note 4 ("C17, C25 selected 600-1200 pF") names parts that are not on it, so it is an excerpt of a larger sheet. Its notes say: resistors in ohms, 1/4 W, 5 %; capacitors in uF; TIS92 may be replaced by 2N3904 and TIS93 by 2N3906; "Q26 & Q28 matched to ±3 mV at 20 mA" (printed "mA"; at the currents this converter runs, uA is likelier, but the print says mA).
- **Read (oscillator):** R.A. Moog Co., Trumansburg NY, "Mini Moog D, Board 1, Triple Oscillator", DWG No. 1441, dated 12/21/70, drawn by Scott: `https://emusic-diy.org/_media/moogmanuals:minivco1.gif` (3000 x 2323). A4 found it too (channel 19:54). It is the **early** oscillator board: it says "Osc #3 drawn fully. The portions not shown for osc #1 & osc #2 are identical to osc #3 (except for rev. sawtooth circuit)". It has a sawtooth, a triangle, a pulse with a three-position width switch (SW8) and, on oscillator 3 only, a reverse sawtooth. It has **no shark-tooth (tri-saw) shaper**: the shark tooth of the production panel is on a later board that no reachable host carries.
- **Not reachable:** synthfool.com, fdiskc.com, lost-manuals.com, manualmachine.com (refused by the proxy or not resolving); A4 reports archive.org, scribd, synfo.nl and synthzone refused as well. So the service manual (Folkman), its Figures 9-7 (contour and keyboard board), 9-11 (filter board) and 9-17 (front panel wiring) and the power supply were **not read by me**.
- **Second-hand (used, and marked):** A5 cloned `idlefoundry/ca-72` (GPL-3.0-or-later; commit bd7f5ad, 1 December 2026) to `/tmp/claude-0/a5/ca-72`. Its `docs/circuit/board4.md` and `board2.md` are a third party's transcription of Figures 9-7, 9-11, 9-17 and Moog dwgs 1445/1446. I read them as data. Where they overlap with the drawing I read, they agree (section 2.1). I used their mixer values (25K VOLUME pots, 33K per channel) for `mixer.cir` and their statement that EMPHASIS is a 50K reverse-audio rheostat between pins 7 and 6, which I had assumed before reading it. Every such value carries the label **second-hand** below.

## 2. Part values, with designators and certainty

Certainty: **clear** (read twice, characters unambiguous), **doubt** (an alternative is given), **assumed** (not legible or not on the drawing; what stands in its place is stated), **second-hand** (from ca-72's transcription, not seen in a drawing by me).

### 2.1 Filter ("Circuit No. 6")

| Designator | Value | Certainty | Role |
|---|---|---|---|
| Q2/Q3, Q10/Q11, Q9/Q20, Q23/Q24 | TIS97 pairs | clear (type); "Q9" read with doubt (ca-72 has Q19) | ladder, collectors up, each pair's bases joined |
| Q29/Q30 | TIS97 pair | clear | input pair; Q29 audio, Q30 feedback; emitters at node M |
| C3, C7, C11, C16 | 0.068 uF each | clear | across each pair's emitters; C3 at the top (output), C16 at the bottom |
| R4 | 220 | clear | +10 V to the top bias tap |
| R16, R32, R41, R52 | 150 each | clear | bias string between the pairs' base taps |
| R67 | 200 | clear | bottom of the string to ground |
| C24 | 220 uF | clear | across R67 (the bottom tap is an AC ground) |
| R54 | 470 | doubt (printed "4?0", the middle digit is a 7 or a 1; 470 is the E12 value; ca-72 reads 470) | bottom tap to Q29's base |
| C27 | 10 uF | clear | pin 4 (AUDIO INPUT) to Q29's base |
| R76 | 330 | clear (ca-72: 330 on Figure 9-11, 150 on dwg 1446 rev C) | bottom tap to R73 |
| R73 | 1K trimmer, REGEN CAL | clear (value); wiper setting assumed mid | wiper to Q30's base, far end to pin 6 |
| R60 | 680 | clear | node M to Q28's collector |
| Q28 | TIS92 (alt. 2N3904) | clear | the ladder's tail (expo output) |
| Q26 | TIS93 (alt. 2N3906) | clear; matched to Q28 (note 3) | expo reference: base on the control node, emitter on Q28's base |
| R45 | 330 | clear; its far end goes to pin 3, drawn beside pin 8 "-10V": doubt whether pin 3 is -10 V (assumed -10 V; ca-72 says -10 V) | Q26's collector |
| R46 | 68K | clear | RANGE wiper to Q26's emitter |
| R39 | 10K trimmer, RANGE, +10 V to ground | clear; setting assumed (mid, and swept 0..1 in expo.json) | sets Q28's current at zero control |
| R70 | 1.8K | clear | control node to SCALE |
| R49 | 500 trimmer, SCALE (wiper strapped to one end) | clear; setting assumed mid | in series with R70 to ground |
| R74 | 47K | clear | pin 16 (AMOUNT OF CONTOUR) to the control node |
| C18 | 100 pF | clear | control node to ground |
| C5, C1 | 0.22 uF each | clear | ladder top (left, right) to the followers |
| R31, R38 | 47K each | clear | follower bases to ground |
| Q8, Q6 | TIS97 | clear | followers; Q8's collector is on the output node (as drawn), Q6's on +10 V |
| R24, R20 | 220K each | clear | follower emitters to -10 V |
| Q7, Q5 | TIS97 | clear | output pair, emitters joined |
| R26 | 1K | clear | tail to -10 V |
| R3 | 1K | clear | Q7's collector (output, "to VCA") to the tap |
| R7 | 180 | clear | tap to the decoupled rail |
| R6 | 47 | clear | +10 V (at Q5/Q6's collectors) to the decoupled rail |
| C9 | 100 uF | clear | decoupled rail to ground |
| C10 | 10 uF | clear | tap to pin 7 (EMPHASIS out) |
| EMPHASIS (panel) | not on the drawing; **50K reverse audio, used as a rheostat between pins 7 and 6** | assumed wiring (my reading: pin 6 must not be DC-loaded or Q30's base would be pulled off its bias); second-hand value and taper | modelled as `REMPH` |
| Control-node inputs (panel) | not on the drawing; second-hand: CUTOFF 5K linear across +-10 V through R55 200K, keyboard R53 300K and R54 150K, filter modulation R52 33K, external R51 100K | second-hand, not used in a deck | |

### 2.2 Oscillator #3 (DWG 1441, 12/21/70)

| Designator | Value | Certainty | Role |
|---|---|---|---|
| C502 | 0.018 uF | clear | timing capacitor |
| Q502/Q503 | 2N4058 matched pair | clear | exponential current source (an ideal `IO` in the deck) |
| Q501 | 2N4058; R501 100, R502 10K, R503 510, C501 0.022, R504 220, R505 150K, R506 430K | clear (R506 "430K" with doubt) | expo source's servo (not simulated) |
| Q504/Q505 | TIS97 matched; R507 1.8K, R508 2.5K w.w. (OSC 3 RANGE), R509 2.2K, R510 47K, R511 56K | clear | range trim (not simulated) |
| Q506 | 2N4400 | clear | discharge |
| R519 | 910 | clear | Schmitt output to Q506's base |
| Q507 | 2N4360 "selected" (P-JFET) | clear | buffer, source follower, gate on C502 |
| R518 | 100 | clear | Q507's drain to -10 V |
| Q508 | 2N4058 | clear | current source into Q507's source |
| R517 | 180 | clear; its supply label is not legible ("+6"? "+V"?): **assumed +10 V** | Q508's emitter resistor |
| R515, R516 | 2.5K trimmer (OSC 3 LEVEL), 3.3K | clear; trimmer assumed mid | Q508's base divider |
| R520, R521, R522 | 22K, 22K, 82K (to -10 V) | clear | Schmitt input node |
| Q509, Q510 | 2N4400 | clear; emitters to ground; Q509's collector to Q510's base (dot), R521 and R519 from Q510's collector (dot at R524) | Schmitt trigger |
| R523, R524 | 10K, 1K | clear (but see 4.6) | collector loads |
| R525, R526, R527 | 3.3K, 4.7K, 33K (to -10 V) | R526 doubt: drawn like "4.1K"; 4.7K (E12) assumed | sawtooth output divider to pin 7B |
| Q515 | 2N3392 | clear | reverse-saw inverter |
| R542, R543, R544 | 22K, 22K, 47K | clear | its base network (R543 collector-to-base) |
| R545, R546, C504 | 1K, 100, 10 uF | clear | collector load and its decoupling |
| R547, R548 | 6.2K, 12K (to -10 V) | clear | level shift to pin 13B |
| Q511 | 2N3392 | clear | triangle shaper (inverts below its saturation, follows above) |
| R528, R529 | 10K 1 %, 10.7K 1 % | clear | its collector and emitter resistors |
| Q512 | TIS97 | clear | follower |
| C503 | ".1" | doubt (the leading point is faint; 1 uF would slew-limit the triangle badly at 880 Hz) | follower emitter to ground |
| R531, R530 | 430, 3.3K (to -10 V) | clear | to pin 15B |
| Q513 | 2N3392 | clear | pulse comparator |
| R532, R533, R534 | 47K, 2.2M (to -10 V), 47K (from SW8) | clear | its base network |
| R535, R536 | 100K, 100K | clear | Q514's base divider |
| Q514 | 2N4058 | clear | pulse output |
| R537, R539 | 56K, 12K (to -10 V) | clear | to pin 14B |
| R538 | "1.?K" | **not legible** (the digit after the point is blotted); **assumed 1.5K** | pin 14B to ground; sets the pulse's level, not its width |
| R44, R43, R42 | 1.5K, 1K, 7.5K (ground to -10 V) | clear | SW8 taps: 0 V, -1.5 V, -2.5 V |

### 2.3 Blocks with no drawing read

| Block | What is known | Source |
|---|---|---|
| Mixer | Each VOLUME pot 25K linear, wiper through 33K onto pin 4 (oscillators, external); noise through 11K (12K on dwg 1446) | second-hand (ca-72 board4.md, from Figure 9-17 and dwg 1446) |
| VCA | Two cascaded TIS97 pairs and a PNP output pair (Q16/Q15, Q14/Q13, Q12/Q17), the filter's output through R2 (47K, 160K or 82K in three documented states) and C6 0.33 uF; the loudness contour into Q18 through R59 68K | second-hand (ca-72 board4.md); not simulated |
| Contour generators | Timing capacitor 10 uF each (C5, C2); ATTACK 1M audio rheostat with R7 100 from a +9.3 V rail; DECAY 1M audio into a sustain node held through R10 27K; SUSTAIN 5K pot; DECAY switch off dumps the capacitor through 1.5K at key release | second-hand (ca-72 board2.md, from Figure 9-7); not simulated |
| Glide | C6 1 uF, GLIDE 5M rheostat with R61 330, inside an amplifier loop that saturates while gliding (so the glide is a slew toward the amplifier's rail, not an exponential toward the note) | second-hand (ca-72 board2.md); not simulated |
| Noise | nothing read | |

From the second-hand contour values one can write hand time constants (attack RC = (100 + R_attack) x 10 uF: 1 ms at 0 ohm, 10 s at 1M; decay toward sustain (R_decay + 27K) x 10 uF), but where the attack stops (the flip-flop's threshold) and the decay's end level depend on the circuit around them, which I have not seen. I give no table for them.

## 3. What was simulated and how

ngspice-42, batch mode, one simulation at a time; 272 runs in about 23 s. `run.js` rewrites each deck's `.param` line, appends a `.control` block, and reads vectors written with `wrdata`; harmonics by a DFT over whole periods (as A2's runner). Device models (`models.lib`) are generic: the NPN and PNP cards are A2's, so the 303 and the Model D references share their device assumptions; the P-JFET is mine (IDSS 6 mA, VTO -2 V). The supplies are ideal +-10 V.

Choices that are mine, not the drawing's:

1. **The tail as an ideal sink** in the filter tables (`ICTL`), so the tables are indexed by ladder current; `expo.json` maps control to current separately. The in-circuit Q28 saturates at high currents (ca-72 reports about 1.7 mA); the expo deck holds Q28's collector at 1.3 V and does not show that.
2. **EMPHASIS as a series resistance** `REMPH` from pin 7 to pin 6 (see 2.1), and REGEN CAL at mid travel. The tables' emphasis axis is that resistance and the loop gain `k_est` it gives; the knob's law is not modelled.
3. **The oscillator's reset as an ideal switch** (section 4.6).

## 4. What the tables say

### 4.1 Ladder and output amplifier (`filter-ac.json`)

- The operating point matches a hand calculation: bias taps 7.84 V (top) to 1.96 V (bottom) in 1.47 V steps, the ladder top at 7.27 V, Q7's collector at 4.84 V, 18.7 mA from +10 V.
- The ladder is a four-pole transistor ladder with corner fc = I/(8 pi VT C) per stage, C = 0.068 uF: 2263 Hz at 100 uA, so the cutoff spans roughly 226 Hz at 10 uA to 18.1 kHz at 0.8 mA. With no feedback the ladder top falls 3 dB at 0.427 to 0.450 x fc for 100 uA and above (hand 0.435 for four equal poles); at 25 and 10 uA the ratio rises to 0.51 and 0.59 because the input coupling (C27 into R54: 34 Hz) and the follower coupling (15 Hz) take the low end down (passband -1.5 and -3.5 dB).
- Passband gain, pin 4 to `out`, is about +36 dB: the ladder is near unity (0.954) and the output amplifier gives 66.5, of which the followers lose 27 % (they run on 42.5 uA into Q7/Q5's input resistance).
- **Emphasis is negative feedback as drawn**: the passband falls as REMPH falls, and a peak forms. From the passband loss, the loop gain k is 0.04 at 200K, 0.15 at 50K, 0.68 at 10K, 1.2 at 5K, 3.2 at 1K, 4.1 at 500 ohm, 5.5 at 0 (100 uA; at 25 uA up to 15 % lower, at 0.8 mA within 3 %). At k = 4 the passband is 14 dB down, as a four-pole ladder with feedback 4 gives (20 log 5).

### 4.2 Self-oscillation (`filter-selfosc.json`)

- The model self-oscillates when REMPH is 500 ohm or less at 100 uA and 400 uA (k_est 4.1), 400 ohm or less at 25 uA; at 600 ohm and above it does not within 60 ms. So oscillation sets in where k reaches about 4, as the ideal ladder predicts.
- Frequency 0.93 to 1.02 x fc (2141 to 2234 Hz at 100 uA, falling as REMPH falls: the stronger the loop, the more the limiting lowers the frequency).
- Level at `out` 0.6 to 1.6 V peak-to-peak, growing as REMPH falls. Its value depends on REGEN CAL (assumed) and on the generic transistors' limiting.
- With a 50K reverse-audio pot as the panel control (second-hand), k = 4 sits where the rheostat is near 500 ohm, close to the knob's end.

### 4.3 Steps (`filter-step.json`)

The step is differentiated by C27/R54 (4.7 ms) and by the follower couplings, so the output returns to zero; with emphasis it rings at about fc. A 200 mV step saturates the input pair (peak change 2.7 to 4.4 V at `out`, against 0.5 to 1.2 V for 20 mV, ten times smaller input).

### 4.4 Distortion (`filter-dist.json`, `filter-input.json`)

- The input pair is undegenerated: its transfer is tanh(VD/(2 VT)), half switched at 28.5 mV (hand 28.4), 90 % at 76 mV. Any source driving pin 4 sees about 470 ohm.
- 220 Hz sine at pin 4, 100 uA, no emphasis: THD 0.13 % at 5 mV peak, 0.40 % at 10 mV, 1.5 % at 20 mV, 5.9 % at 40 mV, 19 % at 80 mV, about 31 % (the third harmonic at -11.4 dB) from 0.32 V up, where both the input pair and the output pair are fully switched and `out` sits at 4.8 V peak. At 1 mA the numbers are similar at low levels (0.20 % at 10 mV, 7.1 % at 80 mV) and the output clips at 6.3 V peak.
- The output pair limits at almost the same differential level as the input pair (both undegenerated, the ladder near unity), so the clipping heard at `out` is shared between the two. The table cannot separate them; `filter-input.json` gives the input pair alone.
- Emphasis lowers the distortion at a given input (the feedback linearises), as with A2's 303: at 40 mV, 5.9 % open, 1.6 % at 10K, 0.7 % at 5K (100 uA).
- At 2.56 V peak the gain collapses and the second harmonic jumps to -15 dB: Q29's base is pulled below its emitters' range and the ideal sink keeps pulling; the real Q28 would saturate first. Treat the 2.56 V rows as outside the model.

### 4.5 Mixer drive (`mixer.json`, second-hand values)

- With 25K pots and 33K per channel into 470 ohm, the bus is a current-summing node: at VOLUME 10 an oscillator reaches Q29's base at 0.0121 of its voltage (-38.3 dB), at VOLUME 5 at 0.0053 (-45.5 dB); the law is close to linear in the knob because the 33K dominates.
- The only oscillator level I have is the early board's sawtooth at pin 7B: 2.16 V peak-to-peak (1.08 V peak about its mean), source resistance 1.83K. Through the mixer at VOLUME 10 that is 13 mV peak at the pair: one oscillator 0.66 % THD (100 uA) or 0.28 % (1 mA, harmonics unfiltered); two in phase 26 mV, 2.5 % / 0.8 %; three in phase 39 mV, 5.7 % / 1.7 %. At VOLUME 5: 5.7, 11.5 and 17 mV, 0.16 to 1.1 %. So with these levels one oscillator stays near the linear region, and three at 10 reach the bend of the tanh (half switched at 28 mV). A production board with larger outputs would drive harder; its levels are not known here.

### 4.6 Cutoff converter (`expo.json`)

- 18.15 mV per octave at the control node (hand VT ln 2 = 17.92 at 27 C); the node's resistance is 1.96K (R70 + half of R49, with R74 47K in parallel), so 8.7 uA into the node per octave with SCALE at mid.
- RANGE sets the current at zero control: 0 (wiper at ground: the filter shut), 25, 57, 91, 129 uA at 0.25, 0.5, 0.75, 1 (fc 564, 1287, 2055, 2911 Hz).
- The match between Q26 and Q28 is perfect in the models, but their Early voltages differ (Q26's collector sits near -10 V): that alone takes Q28's current 10 % below R46's (hand check within 0.2 %). A real matched pair at +-3 mV adds up to +-12 %.
- What the panel's CUTOFF, keyboard and contour do in octaves needs the panel resistors (second-hand: 200K, 300K, 150K, 33K, 100K, and R74 47K); not simulated.

### 4.7 Oscillator (`osc.json`)

- **As read, the reset latches.** When the buffer reaches the Schmitt trigger's level (4.12 V simulated, 4.04 V by hand), Q510 turns off and its collector rises to about 5.1 V (R524 1K against R519 910 into Q506's base). Through R521 22K that holds the input node above Q509's threshold until the buffer falls below about -1.2 V; but with C502 discharged the buffer (a P-JFET follower) sits at +0.21 V. So Q506 stays on and the oscillator stops. ngspice and the hand analysis agree. Possible causes: a misread value (R523 and R524 swapped would give about 1.5 V of hysteresis and a working oscillator; I have not adopted that), an error on the 1970 drawing, or a property of the selected 2N4360 that a generic JFET does not have.
- The waveshape tables therefore drive the shapers with an ideal sawtooth from 0.21 V to 4.12 V (2 us reset). Then: pin 7B sawtooth -0.43 to +1.72 V; pin 13B reverse sawtooth -1.54 to +0.75 V; pin 15B triangle -1.42 to +1.26 V, turning where Q511 bottoms (buffer at 0.91 V, hand 0.94 V), so the triangle is not symmetric: about 18 % of the ramp falls, 82 % rises; pin 14B pulse high for 0.73, 0.36 and 0.12 of the period at SW8 positions 1, 2, 3 (position 1, drawn as the square, is not 50 % with this span); the pulse swings only 0.26 V with R538 at the assumed 1.5K.
- 110 Hz and 880 Hz give the same shapes within about 10 mV (no slew limit at 880 Hz with C503 at 0.1 uF).

## 5. What the digital model must reproduce

Proposed tolerances, and why. "Reference" means these tables. They hold for the HVT-D's filter (circuit No. 6) whatever oscillator board it is paired with.

| # | Behaviour | Reference | Tolerance | Why this tolerance |
|---|---|---|---|---|
| 1 | Ladder corner against current: fc = I/(8 pi VT C), no-feedback -3 dB at 0.43-0.45 fc for I >= 100 uA | filter-ac `ladder_f3_hz`, `f3_high_hz` | +-2 % (a third of a semitone) | The law rests on VT and C, which any silicon ladder shares; the simulation's residual is base current and RE. |
| 2 | Four-pole slope and phase: -24 dB/octave above the corner, -180 deg at fc | filter-ac `db`, `phase_deg` at 0.5..4 fc, k = 0 | +-0.5 dB where within 40 dB of the passband; +-5 deg | Same reason; below that, numerical noise and coupling capacitors. |
| 3 | Passband loss with emphasis: 1/(1 + k) | filter-ac `passband_loss_db` against `k_est` | +-0.5 dB | It is the defining trait of the Moog ladder's resonance (14 dB at k = 4). |
| 4 | Resonant peak height and frequency for 0.5 <= k < 4 | filter-ac `peak_db`, `peak_hz` | height +-1 dB, frequency +-2 % | As B1 used for the 303; the knob-to-k law must come from elsewhere. |
| 5 | Self-oscillation onset at k = 4.0 +- 0.2, frequency 0.93-1.02 fc | filter-selfosc | onset +-5 % in k; frequency +-3 % | Onset is a property of the topology; frequency shifts with the loop's limiting, which generic models get only roughly. |
| 6 | Input clipping: tanh(v/(2 VT)) at Q29's base, no degeneration | filter-input | +-3 % in the 50 %-switched voltage | Physics of an undegenerated pair; the reason the Model D's mixer overdrives. |
| 7 | Harmonic content against drive, emphasis off | filter-dist h2, h3, THD from 5 to 160 mV | h3 +-2 dB where above -60 dBc; THD +-20 % relative | The tanh shape is robust; the absolute output level (4.8 V clip) depends on the output pair's current and on generic beta. |
| 8 | Emphasis linearises: THD at a given input falls with k | filter-dist 10K and 5K cases | same as 7 | Qualitative trait worth keeping; exact values model-dependent. |
| 9 | Low-frequency loss: input coupling 34 Hz, output coupling 15 Hz | filter-ac below 100 Hz | +-1 dB | Fixed by C27/R54 and C5/R31, values read clearly. |
| 10 | Mixer as a current sum into 470 ohm, about -38 dB per channel at VOLUME 10 | mixer `transfer` | +-0.5 dB | Second-hand values: hold the engine to it only until the drawing is read. |
| 11 | Expo law: 17.9 mV/octave at the node (temperature 27 C), RANGE as an offset current | expo | +-1 % in volts per octave | VT ln 2; the panel's octaves need the summing resistors (not read). |
| 12 | Triangle asymmetry and pulse widths of the **early** board | osc | shapes +-5 % of span; duty +-0.02 | Only if the HVT-D means to be that board; the production board's shapes are unknown here, and the latch (4.7) makes even these conditional. |

## 6. What a simulation with generic transistor models can and cannot tell

It can tell: the topology's behaviour that follows from the junction law and the part values read clearly: the ladder's corner law and slope, where resonance and self-oscillation set in as a function of loop gain, the passband loss with resonance, the tanh clipping of the undegenerated pairs, the time constants of the couplings, the expo converter's volts per octave, and the shape of the waveshapers given their input.

It cannot tell: what a particular Model D does. Beta, Early voltage, saturation, the TIS97's and 2N4360's real characteristics, pair mismatch (offsets that put even harmonics into a real filter and set where a real unit oscillates), trimmer settings (REGEN CAL, RANGE, SCALE, LEVEL), the panel pots' laws, temperature, supply ripple, component tolerance (5 % resistors; capacitors of the period were wider), and anything on a drawing I did not read (mixer, VCA, contours, glide, noise, production oscillators). The self-oscillation level, the clip levels and the oscillator span are the numbers most dependent on these. No table here has been compared with a measurement of a real unit.

## 7. Least certain, in order

1. The oscillator's reset (4.7): as read it does not oscillate; the shapes rest on an ideal reset.
2. EMPHASIS wiring and law (my assumption, matched by second-hand data) and REGEN CAL's setting.
3. The mixer values and the oscillator levels into it (second-hand; early board).
4. R538 (not legible, 1.5K assumed), Q508's rail (not legible, +10 V assumed), R526 (4.7K or 4.1K), C503 (.1 with doubt), R54 (470 with doubt, agreed second-hand), pin 3 as -10 V.
5. The drawing of circuit No. 6 has no revision; ca-72 reports R76 as 150 on dwg 1446 rev C and 330 on Figure 9-11: the value read here (330) matches the later figure.

## 8. To unblock the rest

Read the service manual's Figures 9-7 (contours and glide), 9-11 (filter board with VCA), 9-17 (panel wiring) and the production oscillator board (Figure 9-3 or dwg 08-001). The hosts that carry them are refused here (A4 lists them); if the owner supplies the PDF, decks for the VCA, contours and glide can follow the same layout, and the oscillator latch can be checked against a second drawing.
