# Log B3 (Operator Crew, wave 3): the HVT-303's open points, then the HVT-D's ladder and mixer

Builder B3. Task: row B3 of the "Wave 3" table in `../BRIEF.md`. Files owned: `app/engine/worklets/classics-processor.js`,
`app/engine/classics.js`, `tools/tb303-bench.js`, `tools/juno-bench.js`, `tools/classics-check.js`, `tools/modeld-bench.js`
(new). No commits. Times are read from the machine's clock (`TZ=America/New_York date`, `date -u`).

## 2026-12-08 20:16 EST (01:16 UTC): read, and "before"

Read BRIEF.md (all), CLAUDE.md, the channel (last 120 entries), log-B1.md, A2-303-circuit.md (accent and slide parts),
tools/spice/303/README.md and its slide.json, env-decay.json and accent-sweep.json, A3-303-emulations.md (sections 4 and 5),
log-B2.md and B2's requests on the channel (19:38 EST), the processor and classics.js.

Copies of the five files as they were at 20:16 EST are in my scratch folder (`b3/before/`). `node tools/classics-check.js`:
OK, 161 checks, exit 0. Machine: 4 cores, load average 3.8 / 4.4 / 5.4 at 01:16 UTC (other agents at work).

What the worklet does today, read from the code before measuring:
- Slide: a one-pole on the pitch in semitones (so exponential in octaves), from the present pitch, tau = 0.022 s x slideTime / 60,
  22 ms at the default slideTime 60 (P1's second pass, 2026-11-13). A3's "12 ms in Hz" is Open303's original, which the worklet
  no longer has; the FALLBACK path (classics.js, plain nodes) still glides with setTargetAtTime on the oscillator's frequency
  in Hz.
- Accent sweep: Whittle's network (diode and 47k into a 100k pot gang, 1 uF at its CW end, wiper through 100k), the wiper
  voltage times accentHz 1260 ADDED in Hz to the cutoff.
- Accent decay: the MEG's time constant is 200 ms on an accented note whatever the decay knob (normal notes: the knob, 200 to
  2000 ms).

## 2026-12-08 20:17 EST (01:17 UTC): tolerances, fixed before any comparison with A2's tables

Slide, against tools/spice/303/ref/slide.json (A2: tau 21.936 ms, 10-90 % 48.448 ms for every interval, slide on):
- measured on the worklet path (tb303-bench, the probe's oscillator frequency), in octaves: log2(f) normalised to the move;
  the five intervals of A2's table (24->25, 24->36, 36->24, 12->36, 0->63), slideTime 60 (the default);
- t63 (trigger of the slid-into note to 63.2 % of the move) within +-3 % of 21.936 ms; t10-90 within +-3 % of 48.448 ms;
  both for every interval (an exponential in octaves has the same times for every interval; one in Hz does not);
- the glide starts from the present pitch: the first sample after the trigger within 0.05 semitone of the previous note.

Accent sweep, against accent-sweep.json, SHAPE only (A2: "treat that table as shape, not level"): the wiper voltage from
the probe, sixteen accented sixteenths (run16) and accent on odd steps (alt), 120 BPM, accent knob 0.5 and 1, resonance 0,
0.25, 0.5, 0.75, 1 (A2's grid). The MEG retriggers on every step in both.
- (a) build-up, run16: peak of step n over peak of step 1, n = 2, 3, 5, 16; pass within +-10 % (relative) of A2's ratio
  from q10_base_peak_mv;
- (b) alt: peak of the plain step 2 over step 1, and of the accented step 3 over step 1; pass within +-10 %;
- (c) the accent knob: first peak at knob 0.5 over first peak at knob 1, per resonance; pass within +-10 %;
- (d) reported, not counted: the first peak against resonance (res r over res 0, knob 1). A2's routing of VR4b is the
  uncertain part of the table, and this ratio depends on it.

Accent decay, against env-decay.json: reported, not counted for a change unless the comparison is unambiguous: the ratio of
the accented decay to the normal decay at the knob's minimum, at the knob's two ends, on the Darlington output (t10_env,
the node that drives the cutoff) and on C62 (t10_c62); our knob ends 200 and 2000 ms taken as VR6 at 0 and 1.

## 2026-12-08 20:26 EST (01:26 UTC): Part 1, the HVT-303's open points

New bench section `node tools/tb303-bench.js --only a2v` (14 slide, 15 accent shape, 16 accent decay), rules as above. One
measurement defect found and fixed after the first run, before any model change: the per-step window of section 15 ran one
sample into the next step (S(t) + S(STEP) overlaps the next trigger's sample), so the plain step's peak read the next accent's.
The first run's output is kept in scratch (`b3/before/a2v-run1-window-bug.txt`); every number below is from the fixed window.

(a) Slide. Today's worklet, against slide.json (tolerance 3 %), all five intervals: t63 21.977 ms (A2 21.936), t10-90 48.339 ms
(A2 48.448), the same for every interval, so exponential in octaves (the same glide in Hz has 10-90 from 41.9 to 66.3 ms by
interval). 10 of 10 time rows pass. The start row fails on 0->63 (0.065 semitone against 0.05): the sample read is the first
one after the trigger, which already carries one sample of a 63-semitone glide (63 x (1 - exp(-1/(0.022 x 44100))) = 0.065).
That is my rule's fault, not a jump; reported as failing, rule unchanged. Slide: 14 of 15 rows pass. No change to the worklet
(it already is the circuit's RC: 22 ms = 100k x 0.22 uF, in octaves, from the present pitch). A3's "12 ms in Hz" described
Open303's original. The FALLBACK (plain nodes) glided in Hz; changed to an RC in octaves (frequency steps to the new note,
detune from the present offset to 0 with the same tau): fallback only, see Changed behaviour.

(b) Accent. Before: 33 of 70 shape rows pass; the knob law fails everywhere (0.5 against A2's 0.42 to 0.43), the plain step
after an accent keeps 0.29 of the first peak at resonance 0 (A2 0.53), build-up too small at resonance 1 (1.31 against 1.50).
Evidence and changes (each in T303 with its source):
- VR4 is a 50K(B) dual gang (A2, "sure", read on the drawing); Whittle's text says 100k (read through a summarising fetch by
  P1/A3, with a 2012 note that parts may be wrong). accPot 100k -> 50k.
- the ACCENT pot VR7 50K(B) drives D24 from its wiper (A2 "sure"; Whittle names the diode): its Thevenin resistance
  50k x k(1-k) is now in series with R46, and D24's drop (0.6 V of the MEG's 9.55 V peak, A2's env_peak_v) is subtracted.
- the accent CV enters the exponential converter's input (A2: R63 and R72 are both CV inputs at Q10's base, "sure";
  Whittle: "one of the two summing nodes for filter frequency"; Open303 also adds it in the exponent): the sweep now adds
  octaves (accentOct x wiper) instead of Hz (accentHz x wiper). accentOct 1.1239, set by the rule P5 used for accentHz: a single
  full accent at resonance 0, cutoff 500, envMod 0.5 peaks at the same cutoff as before (2485.0 Hz, bisection in Node).
- NOT changed: the mixing resistor (100k; A2 is unsure between R63 220K and R72 100K and chose R63 with low certainty; Whittle
  says 100k). With A2's 220k the shape rows would be 58 of 70 (scratch variant), but that adopts A2's least certain reading.
After: 42 of 70 shape rows pass; the knob law 10 of 10. Still failing: build-up at resonance 0.5 to 1 (1.26 to 1.39 against
1.46 to 1.65) and the alt pattern's third step at resonance 0.25 and up. (d), not counted: the first accent against resonance
falls less than A2's (0.73 at res 1 against 0.55), the routing question.
- Accent decay (16): the model's accented MEG has one time constant (200 ms) whatever the knob, equal to the knob's minimum.
  A2: accented/normal-min 1.0 at VR6 0 on both nodes, 1.54 (Darlington output) or 2.63 (C62) at VR6 1; normal max/min 15.6
  against the model's 10. Not changed: the answer depends on which node the model's MEG stands for and on how our 200 to 2000
  ms knob maps to VR6 (and our MEG time constants are about 2.3 to 3 times A2's t10 on the env node at both ends, which is
  the normal decay's question, not the accent's). Open.

(c) B2's four requests. Mine or D1's:
1. slide into a rest: needs the sequencer to say what the next step is. Planner side done in classics.js: `ev.next`
   (MIDI note of the step that plays next, null for a rest) read behind hasOwnProperty; null makes the slide an ordinary
   58.3 % note. Asked D1 (channel 20:26 EST) to write `e.next` in sequencer.js. Until then nothing changes.
2. slide through a tie: already works (the planner holds a slid note's gate to one step past its own length, the glide
   starts at the next trigger); with ev.next null after a tie the gate falls at 58.3 % of the tie's last step. Rows added.
3. slide across the loop point: already works in the planner given the events the sequencer sends (the next trigger lands
   inside the held gate, so it is legato). Row added. Whether the sequencer sets the slide flag at the last step of a
   section that changes pattern is D1's question (asked in the same message, via ev.next's wrap rule).
4. accent latched through ties and rests: the worklet keeps accentGain from one trigger to the next, so it holds through a
   tie and a rest and ends at the next unaccented note; the VCA is closed while the gate is low. Rows added (planner and
   processor).

(d) Rows in tools/classics-check.js (174, was 161), each run against a scratch copy with the change undone:
- accent in Hz instead of octaves: 3 rows fail (octave row, calibration row, the draft pattern's hash);
- VR7 and D24 out: 3 fail (knob law, calibration, hash); the gang back to 100k: 3 fail (plain-after-accent, calibration,
  hash); ev.next ignored: 2 fail (B2 request 1, slide-tie-rest); the fallback row requires the detune glide (the old
  Hz form fails it).
- The B1 row "draft bit-identical" now holds the new hash and sum of squares, and a new row shows that a pattern without
  accents is bit-identical to before on both tiers (FNV 3068591567 and 2338195226, computed with the 20:16 copy).

Changed behaviour (default filterModel draft, Node render of the processor, 4.3 s, the 32-step pattern of classics-check with
six accents and three slides per bar):
- notes without an accent: bit-identical (both tiers).
- defaults: difference -25.5 dB re the signal; peak 0.763 -> 0.763; the accented notes' peak cutoff 3951 to 4051 Hz ->
  4072 to 4412 Hz (up 3 to 9 %).
- resonance 0.8, envMod 0.7, accent 0.7: difference -19.5 dB; peak 0.863 -> 0.873; accent peaks 5582 to 5744 -> 5717 to 6435 Hz.
- resonance 0.2, cutoff 2394, accent 1: difference -21.3 dB; peak 1.086 -> 1.112; accent peaks about 9.8 kHz -> 11.8 to 13.3 kHz
  (the octave sweep is larger at high cutoffs, where an added 1260 Hz was a small fraction).
- resonance 1, cutoff 314, accent 1: difference -13.9 dB; peak 0.979 -> 0.978; accent peaks 1137 to 1437 -> 1137 to 1411 Hz.
- fallback path only: a slide glides in octaves (was Hz); same time constant.
