# tools/spice/808: simulated reference for the HVT-808 voices

A2, Studio Crew, 10 December 2026. Built like `tools/spice/303/`: ngspice decks, a `run.js` with hand checks and exit codes, and tables in `ref/*.json` for the engine agent to fit to.

**Nobody has listened to anything here and nothing has been compared with a real TR-808.**

## Where the values come from, and how sure they are

A2 has **not** seen the TR-808 service notes. emusic-diy.org/rolandmanuals holds no TR-808 or TR-909 material (its Roland list is Juno-106, Jupiter-6, PG-800, SH-7, SH-101, SH-5 and the TB-303 main board). The other hosts that carry the notes were refused by this session's proxy, and A2 stopped there, as the brief requires.

Every part value in these decks is therefore **second-hand**. It is B2's reading of the notes (pp. 9, 13 and 14), recorded in `docs/research/2026-11-09-box-crew/transcripts/B2-808.md`, third pass, 11 November 2026. The "table" figures (periods and decays) are B2's readings of the check table on p. 14.

Certainty:

| What | Basis | How sure |
|---|---|---|
| Resonator part values (BD, SD, LT/LC, RS, CL) | B2's reading | medium: B2 read them twice and they reproduce the p. 14 frequencies to within 4% (BD aside) |
| Bridged-T (multiple-feedback) topology | B2's description and formula | medium |
| IC3 band-pass values (stage a and stage b) | B2's reading | medium for stage a (matches the paper's 7100 Hz); low for stage b (2614 Hz here against the paper's 3440) |
| High-pass topology (unity-gain Sallen-Key) | A2's assumption from B2's values | low: which resistor goes to the output is not recorded, so both orders are tabled (`topology_swap`) |
| Op-amp | A2's behavioural model, gain-bandwidth 100 MHz | the 808's op-amp types were not read; `gbw_sensitivity` shows 1 and 3 MHz |
| Trigger | a 1 ms, 40 uA current pulse (4 V through 100k, B2's normal trigger level) injected at the T node without loading it | low: the trigger path's parts were not read |

## What is not modelled

These are left out because A2 has not seen those parts of the drawing:

- decay pots and envelope networks
- the loading by trigger and output parts
- the accent switch (Q41 to Q43)
- the germanium diodes (D80/D81)
- the snare noise and snappy path
- the HD14584 oscillators (B2's 2.07/RC factor was fitted to the paper, so simulating it would be circular)
- the cowbell band-pass, whose topology is unclear
- the clap's sawtooth envelope and reverb tail
- the maracas
- the VCAs and output stages

So `ring_t10_ms` is the bare network's ring, not the voice's decay.

## Files

- `models.lib`: `OPA`, a behavioural op-amp (gain 1e5, one pole, `GBW` parameter).
- `bridged-t.cir`: the bridged-T core. It takes R1 (stem to ground), R2 (feedback), C1 (output to T) and C2 (T to inverting input). There is an AC current source at the T node, and a pulse current for the ring.
- `hat-filters.cir`: the multiple-feedback band-pass (`RA RB RF C`) and the unity-gain Sallen-Key high-pass (`HRA HRB HC`; `SWAP=1` exchanges the two resistors).
- `run.js`: rewrites each deck's `.param` line, runs `/usr/bin/ngspice -b`, measures, checks against hand formulas, and writes `ref/`.
- `ref/resonators.json`: one row per voice and setting. Each row carries:
  - R1, R2, C1 and C2
  - `hand_f0_hz`, `hand_q`
  - `ac_peak_hz`, `ac_q`
  - `ring_hz`, `ring_t10_ms`, `peak_v`
  - `table_hz`, `table_note`, `table_over_core`
- `ref/hat-filters.json`: the frequency grid `freqs_hz`. Each row carries:
  - `db`
  - band-pass `peak_hz`, `peak_db`, `q`, `gbw_sensitivity`
  - high-pass `f3_hz`, `max_db`, `max_hz`

## Running

```
node tools/spice/808/run.js                    # all tables
node tools/spice/808/run.js --only resonators  # or hat-filters
```

Exit codes:

- 0: tables written and every hand check within tolerance
- 1: a hand check failed
- 2: ngspice failed

A full run is 36 ngspice runs in under 2 s.

## Hand checks

- Bridged-T: f0 = 1/(2π√(R1·R2·C1·C2)) and Q = √(R2/R1)·√(C1·C2)/(C1+C2). Both are checked against the AC peak and -3 dB width, and f0 against the ring.
- Band-pass: f0 = (1/2πC)·√((R1+R2)/(R1·R2·R3)), and gain at the centre R3/(2·R1).
- High-pass: the -3 dB corner of a second-order high-pass with the hand f0 and Q.

## One finding to carry forward

The bass drum core alone, with R1 = R165 47k + R166 6.8k, rings at **45.6 Hz**. The table gives 56 Hz.

When the trigger was first injected through a 100k resistor to a grounded source, that resistor sat in parallel with R1 and the core rang at **56.8 Hz**. That was an earlier run of this script, which failed its hand check for exactly this reason.

So a path of about 100k from the T node to ground, through the trigger or pulse-shaper parts, would account for the table's pitch. Which part forms that path cannot be said without the drawing.
