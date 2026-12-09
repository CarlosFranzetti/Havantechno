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
