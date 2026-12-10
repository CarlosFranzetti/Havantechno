# Minimoog Model D circuit decks (ngspice)

A simulated reference for the HVT-D: the Model D's filter, its cutoff converter, an oscillator's waveshapers and (with second-hand values) the mixer, as ngspice netlists, with part values read from two drawings, and reference tables made from them. Written by A6 of the Operator Crew on 9 December 2026 (ET), in the layout A2 used for the 303 (`tools/spice/303/`). The full account (every value with its certainty, what the tables say, what an engine must reproduce) is `docs/research/2026-12-08-operator-crew/transcripts/A6-D-circuit.md`.

A simulation with generic transistor models is not a measurement of a unit. Nobody has compared these tables with a real Model D, and nobody has listened to the HVT-D against them.

## Run

```
node tools/spice/modeld/run.js                    # every table, about 23 s on this machine (272 ngspice runs)
node tools/spice/modeld/run.js --only filter-ac   # one group: filter-ac, filter-selfosc, filter-step, filter-dist, filter-input, expo, osc, mixer
node tools/spice/modeld/run.js --quick            # reduced grids, a smoke test (it overwrites ref/ with tables marked quick: true)
node tools/spice/modeld/run.js --deck filter --param ICTL=100u,REMPH=5k   # print a standalone deck for ngspice -b
```

Exit 0: every table written and every hand check within its tolerance. Exit 1: a hand check failed (named in the output). Exit 2: ngspice could not start or a simulation failed (its log is printed). `NGSPICE` overrides the binary (tested with ngspice-42). `mixer` reads `ref/osc.json`, so run `osc` first or together.

## Sources of the values

- **Filter and cutoff converter:** the drawing titled "CIRCUIT NO. 6 VOLTAGE CONTROLLED FILTER", `https://emusic-diy.org/_media/schematics:filters:minifilt.gif` (3000 x 1771 GIF, linked from `https://emusic-diy.org/schematics:filters` as "Moog Minimoog Filter"). It has no title block, no date and no revision; its notes refer to C17 and C25, which are not on it, so it is an excerpt. Moog's designators.
- **Oscillator:** R.A. Moog Co., "Mini Moog D, Board 1, Triple Oscillator", DWG No. 1441, dated 12/21/70, drawn by Scott: `https://emusic-diy.org/_media/moogmanuals:minivco1.gif` (3000 x 2323). This is the **early** oscillator board, not the one most Model Ds carry: it has no shark-tooth shaper, and only oscillator #3 has the reverse sawtooth.
- **Mixer (second-hand):** not on either drawing. The 25K VOLUME pots and 33K series resistors are a third party's transcription of the service manual's Figure 9-17 and Moog dwg 1446 (`idlefoundry/ca-72`, `docs/circuit/board4.md`, commit bd7f5ad, GPL-3.0-or-later; read in a clone A5 made). Not verified against a drawing. The same transcription agrees with A6's reading of the filter where they overlap (R54 470, R76 330, the four 0.068 uF, R73 1K, the expo converter) and says the panel EMPHASIS control is a 50K reverse-audio pot used as a rheostat between pins 7 and 6, which is how `filter.cir` models it.

Both drawings were fetched to a scratch folder and read as image crops; neither is in this repository.

## Decks

| File | Block | What is circuit level, what is not |
|---|---|---|
| `models.lib` | device models | Generic cards (the same NPN and PNP cards A2 chose for the 303), no datasheet fit: `QGEN` NPN (TIS97, TIS92, 2N3392, 2N4400), `PGEN` PNP (TIS93, 2N4058), `PJGEN` P-JFET (2N4360). |
| `filter.cir` | VCF: bias string R4 220, R16/R32/R41/R52 150, R67 200, C24 220 uF; the ladder (four TIS97 pairs, C16/C11/C7/C3 0.068 uF); input pair Q29/Q30 with C27 10 uF and R54 470; feedback return R73 1K (REGEN CAL) and R76 330; output amplifier C5/C1 0.22 uF, R31/R38 47K, followers Q8/Q6 on R24/R20 220K, pair Q7/Q5 on R26 1K, loads R3 1K and R7 180, R6 47 with C9 100 uF, C10 10 uF to pin 7 | Circuit level except: Q28 is an ideal sink `ICTL` behind R60 680 (expo.cir has the converter); the panel EMPHASIS is a series resistance `REMPH` from pin 7 to pin 6; REGEN CAL at mid travel (`REGEN=0.5`, assumed); ideal +-10 V supplies. |
| `expo.cir` | cutoff converter: control node (pin 5) with R70 1.8K + SCALE R49 500 (at mid) and C18 100 pF to ground, R74 47K from pin 16, Q26 (TIS93) base on the node, collector R45 330 to -10 V, emitter fed by RANGE R39 10K through R46 68K; Q28 (TIS92) base on Q26's emitter | The off-board control inputs are one ideal current `I5` into pin 5; Q28's collector is held at 1.3 V. |
| `input.cir` | the ladder and bias string with a DC source `VD` in series with R54, for the input pair's static transfer | C27 open (DC). |
| `osc.cir` | oscillator #3: C502 0.018 uF, discharge Q506 with R519 910, JFET buffer Q507 with current source Q508 (R517 180, LEVEL trimmer R515 2.5K over R516 3.3K), Schmitt trigger Q509/Q510 (R520 22K, R521 22K, R522 82K, R523 10K, R524 1K); outputs: sawtooth divider R525/R526/R527 (pin 7B), reverse sawtooth Q515 (pin 13B), triangle Q511/Q512 (pin 15B), pulse Q513/Q514 with the SW8 taps R44/R43/R42 (pin 14B) | `CORE=1`: the core as read (it latches, see below). `CORE=0` (used for the tables): an ideal sawtooth source at the buffer's output between the two levels the circuit-level core gives. The exponential current source is an ideal `IO`. R538 not legible (`A538=1.5k` assumed); Q508's supply label not legible (`VQ=10` assumed). |
| `mixer.cir` | one channel: source behind `ROSC`, 25K pot at `LEV`, 33K onto the bus, two more channels' 33K at level 0, C27 and R54 | Second-hand values (above); the input pair's base current neglected. |

Each deck has one `.param` line that `run.js` rewrites, and no analysis of its own.

## Tables (`ref/`)

Every file says its deck, span, units, columns, hand checks and limits. "Span" is from which node to which node.

| File | Span | Contents |
|---|---|---|
| `filter-ac.json` | VIN at pin 4 (AUDIO INPUT, the source side of C27) to `out`, Q7's collector (the drawing's "to VCA"); `ladder_db` is the differential voltage across C3 (the ladder top) over VIN | AC, 288 frequencies 10 Hz to 40 kHz (24 per octave); 7 ladder currents (10 uA to 0.8 mA) x 17 emphasis resistances (open, 200K down to 0); `db`, `phase_deg` (degrees, unwrapped), `ladder_db`; per case `fc_hz` = I/(8 pi VT C), `peak_hz`, `peak_db`, `passband_hz`, `passband_db`, `passband_loss_db`, `k_est` (the loop gain that loss implies), and for no feedback `f3_high_hz`, `ladder_f3_hz`. |
| `filter-selfosc.json` | as above, transient | 3 currents x 10 emphasis resistances (10K to 0), no input but a 1 mV step: `oscillates`, `freq_hz`, `freq_over_fc`, `last10ms_pp_v` (V), `out_mean_v`. |
| `filter-step.json` | as above, transient | Steps of 20 mV and 200 mV at pin 4 at t = 1 ms; 3 currents x 4 emphasis settings; `dv` = v(out) minus its value before the step (V), every `dt_s` = 10 us for 20 ms. |
| `filter-dist.json` | as above, transient | 220 Hz sine at pin 4, 5 mV to 2.56 V peak (10 levels); 100 uA and 1 mA; emphasis open, 10K and 5K; `gain_db`, `out_fund_peak_v` (V), `harmonics_db_re_fund` (h2..h10, dB re the fundamental), `thd_pct`. |
| `filter-input.json` | DC volts added at Q29's base (in series with R54) to the fraction of the tail current steered, (i29 - i30)/(i29 + i30) | DC sweep -200..+200 mV in 2 mV steps, at 100 uA and 1 mA. |
| `expo.json` | current into pin 5 (the control node) to Q28's collector current | DC sweep -60..+60 uA, RANGE 0, 0.25, 0.5, 0.75, 1; columns `i5_a`, `v5_v`, `ictl_a`, `fc_hz`; `per_octave` gives 17.92 mV at the node, 8.74 uA into it with SCALE at mid. |
| `osc.json` | buffer output (`buffer_saw`, Q507's source) and the board's output pins 7B (saw), 13B (reverse saw), 15B (triangle), 14B (pulse), unloaded | One period, 512 samples, at 110 Hz and 880 Hz; pulse for SW8 positions 1, 2, 3 with `pulse_high_fraction`; `core_as_read` (the latch), `sawtooth_span_v`, `triangle_knee_v`. Volts. |
| `mixer.json` | source to pin 4 and to Q29's base (`transfer`); then pin 4 to `out` (`drive_cases`) | Mixer gain against the VOLUME knob (0..10) at 1 kHz; the filter's distortion with a 220 Hz sine whose peak equals one, two or three early-board sawtooth peaks through the mixer at VOLUME 10 and 5, at 100 uA and 1 mA, emphasis off. Second-hand values. |

Not made, for want of a drawing: the VCA, the two contour generators (attack, decay, sustain, the DECAY switch), glide, the noise source, the production oscillator board's shark tooth and its levels. The transcript says what is known of them and from where.

## Hand checks (run.js prints and records them)

| Check | Hand | Simulated |
|---|---|---|
| Ladder alone, -3 dB at 100 uA, no feedback | 984.5 Hz (0.4350 x I/(8 pi VT C), C 0.068 uF) | 1019.4 Hz |
| Ladder passband gain, 100 uA | 1 | 0.954 |
| Output amplifier, out over the ladder top, 300 Hz | 66.5 (followers at 42.5 uA into Q7/Q5, (R3 + R7)/(2 re)) | 66.5 |
| Self-oscillation frequency, 100 uA, REMPH 0 | 2263 Hz (fc) | 2141 Hz |
| Gain at 5 mV, transient against AC | 63.36 | 63.31 |
| Input pair half switched | 28.40 mV (2 VT atanh 0.5) | 28.49 mV |
| Input pair 90 % switched | 76.12 mV | 76.43 mV |
| Control node volts per octave | 17.92 mV (VT ln 2) | 18.15 mV |
| Q28 current at V5 = 0.5 mV, RANGE mid | 56.96 uA (R46's current, alpha, Early factors) | 56.87 uA |
| Control node resistance | 1964 ohm (R70 + R49/2, parallel R74) | 1964 ohm |
| Schmitt trigger switching level | 4.04 V | 4.12 V |
| Sawtooth period from IO, C502 and the span | 9.091 ms | 9.091 ms (a consistency check) |
| Triangle turning point (Q511 bottoms) | 0.936 V | 0.910 V |
| Mixer, Q29 base over source at VOLUME 10 | 0.01211 | 0.01211 |

## What the decks cannot settle

- **The oscillator's reset latches as read.** With Q510 off its collector sits near 5.1 V (R524 1K against R519 910 into Q506), which through R521 holds the Schmitt input above Q509's threshold until the buffer falls below about -1.2 V; with C502 discharged the buffer sits at about +0.2 V. Hand and ngspice agree. Either a value is misread (R523 and R524 swapped would release it), the 1970 drawing is in error, or the selected 2N4360 does something a generic JFET does not. The waveshape tables therefore use an ideal reset between the switching level the circuit gives (4.1 V) and the discharged level (0.21 V).
- **The panel's emphasis law.** `REMPH` is the rheostat's resistance; the knob-to-resistance law (a 50K reverse-audio part, second-hand) is not modelled. Use `k_est` and `filter-selfosc.json` for what the filter does at a given loop gain.
- **Trimmer settings.** REGEN CAL (R73), RANGE (R39), SCALE (R49) and the oscillator LEVEL (R515) are at mid travel or as listed; the factory procedure that sets them is not in a document A6 could read.
