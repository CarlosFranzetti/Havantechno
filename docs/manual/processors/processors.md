# Processors

Processors are the effect units that sit on a track or on the master. A unit has an input, an output, a set of parameters and a bypass. They are written in `app/engine/processors.js` (the global `Processors`), and their faces (the controls in a device window) are in `app/ui/facedefs.js`. This file has one section per processor.

The brief for this file said ten processors. `Processors.types()` returns eleven original units: filter, saturator, delay, reverb, eq3, compressor, limiter, sidechain, widener, chorus and decorrelate. All eleven are covered below. In the working tree on 10 December 2026 the list also holds four newer units from the Effects team (comp, truepeak, plate and room); they are unfinished and are described at the end, not documented here as present.

None of these units is modelled on a maker's machine, so there are no maker's documents to read for them. Each section says what the unit is made from. Nobody has listened to these units against any other effect. Every figure below comes from the code (`Processors.create(null, type).spec` and the comments in `processors.js`) or from a transcript named in the section.

## How units behave

- Every unit has `bypass(true or false)` and `dispose()`. Without an audio context a unit is an inert object with the same shape, so a check in Node does not fail.
- A parameter change is smoothed (an exponential approach of about 15 ms) so that a step does not click. A change can also be given a time and a ramp.
- Parameters added after the first version default to the old behaviour, so older songs sound the same.
- The master chain, in order, is: EQ, high-pass, low-pass, glue compressor, saturator, limiter (`Processors.master`). The V3 settings are in that function.
- The ranges below are the engine's. A face control maps its range linearly, or logarithmically when the top is more than fifty times the bottom.

## Filter

A single filter on the input. It is one of the browser's own biquad filters, so its sound is the browser's.

| Parameter | What it does | Range (default) |
|---|---|---|
| mode | The filter type, by the browser's name for it. The parameter is named `mode`, not `type`, because `type` clashes with the constructor's own argument. | lowpass (default) |
| cutoff | The corner or centre frequency. | 20 to 20000 Hz (20000) |
| q | Resonance or width. | 0.05 to 20 (0.7) |
| gain | Gain, used by the shelf and peaking types. | -24 to 24 dB (0) |

Face: sections "type" and "response", grouped with the tone units.

## Saturator

A soft clipper. The input is shaped by tanh(k x) divided by tanh(k), where k is 1 plus 40 times the drive, with 2 times oversampling, then low-passed by tone and mixed with the dry signal.

| Parameter | What it does | Range (default) |
|---|---|---|
| drive | How hard the signal is pushed into the curve. | 0 to 1 (0.3) |
| mix | Dry to shaped. | 0 to 1 (1) |
| tone | Low-pass on the shaped signal. | 500 to 20000 Hz (12000) |
| trim | Output gain after the shaper. | 0 to 2 (1) |

The gain depends on level. At drive 0.12 and mix 0.5 the Ear Crew's measurement (A9) was +10.44 dB at -40 dBFS and +4.44 dB at -6 dBFS; no fixed trim makes it unity at every level. The V3 master therefore bypasses it.

## Delay

A stereo delay that can be tempo-synced.

| Parameter | What it does | Range (default) |
|---|---|---|
| time | Delay time in seconds. | 0.01 to 2 s (0.357) |
| division | A note length such as `3/16` or `1/8`; when set, it sets the time from `bpm`. | text |
| bpm | The tempo used by `division`. | 40 to 300 (126) |
| feedback | How much of the output returns to the input. | 0 to 0.95 (0.4) |
| mix | Dry to wet. | 0 to 1 (0.25) |
| tone | Low-pass on the echoes. | 300 to 20000 Hz (3500) |
| hp | High-pass on the echoes. | 20 to 5000 Hz (200) |
| pingpong | Alternates the echoes between left and right. | on (default) or off |
| loop | Off: tone and hp act on the input, so only the first echo is filtered. On: they sit in the feedback path, so every repeat gets darker. | off (default) |
| modRate, modDepth | A sine LFO that moves both delay times: rate, and depth in seconds. | 0 to 20 Hz (0); 0 to 0.05 s (0) |

## Reverb

Two algorithms, chosen by `algo`.

| Parameter | What it does | Range (default) |
|---|---|---|
| algo | `ir` (default): a generated stereo impulse in a convolver. `freeverb`: eight comb filters and four allpass filters per channel on native nodes (about 90 nodes per unit). | ir or freeverb |
| size | For `ir`, the length of the impulse. For `freeverb`, the decay time (RT60). | 0.2 to 8 s (2.2) |
| decay | The shape of the impulse's decay. Not used by `freeverb`. | 0 to 1 (0.6) |
| damp | High-frequency damping. | 500 to 20000 Hz (5000) |
| predelay | Delay before the reverb starts. | 0 to 0.2 s (0.012) |
| mix | Dry to wet. | 0 to 1 (0.25) |
| hp | High-pass on the reverb. | 20 to 2000 Hz (160) |
| seed | Makes the generated impulse repeat exactly: the same seed gives the same impulse. 0 means unseeded. Not used by `freeverb`. | 0 to 999999 (0) |

Freeverb is the design of Jezar, public domain; the code's comment gives the structure, not a copy of its source. The seeded random generator is mulberry32. Changing `algo` drops the old nodes and builds the new ones.

## EQ3

A three-band equaliser: a low shelf, a peaking mid band and a high shelf.

| Parameter | What it does | Range (default) |
|---|---|---|
| low, mid, high | Gain of each band. | -24 to 24 dB (0) |
| lowFreq | Low shelf corner. | 30 to 1000 Hz (120) |
| midFreq | Mid band centre. | 100 to 10000 Hz (1000) |
| midQ | Mid band width. | 0.1 to 10 (1) |
| highFreq | High shelf corner. | 1000 to 16000 Hz (6000) |

## Compressor

A compressor made on the browser's `DynamicsCompressorNode`, so its detector and curve are the browser's.

| Parameter | What it does | Range (default) |
|---|---|---|
| threshold | Level above which gain reduction starts. | -60 to 0 dB (-18) |
| ratio | Reduction ratio. | 1 to 20 (3) |
| attack | How fast reduction comes in. | 0 to 1 s (0.01) |
| release | How fast it lets go. | 0.01 to 1 s (0.2) |
| knee | Width of the soft knee. | 0 to 40 dB (6) |
| makeup | Gain after the compressor. | -12 to 24 dB (0) |
| autoTrim | A gain after makeup that cancels the node's own automatic makeup. | -12 to 0 dB (0) |

The browser's node adds its own automatic makeup gain and it cannot be switched off. The Ear Crew measured it in Chromium (A9) at the V3 settings (threshold -14, ratio 2.5, knee 8, attack 0.02, release 0.25): +3.68 dB at small signal, and +4.18 dB with 0.5 dB of explicit makeup. `autoTrim` cancels it, and its value is valid only for the settings it was measured at. The default 0 leaves the output unchanged.

## Limiter

A limiter built from a compressor, with an optional clipper.

| Parameter | What it does | Range (default) |
|---|---|---|
| threshold | Level where limiting starts. | -30 to 0 dB (-3) |
| release | Recovery time. | 0.01 to 1 s (0.08) |
| ceiling | An output trim after the compressor. | -12 to 0 dB (-0.5) |
| clipOn | Turns the safety clipper on. Off, the clipper is an exact pass-through. | off (default) |
| clip | The clipper's level. | -12 to 0 dBFS (-0.5) |

The compressor inside has a ratio of 20 and a 1 ms attack. It has no true-peak control, so fast transients overshoot. With `clipOn`, the clipper hard-clips in two stages: a 4 times oversampled shaper and then a sample-rate clamp, so no sample leaves the clip level (the first stage can ring slightly above it; A9 measured -1.0025 against a clip of 0.9386 at one bar of the V3 render). The compressor's automatic makeup is +0.69 dB at small signal, so an active limiter sits that far above `ceiling`; set `ceiling` to -0.69 to compensate. Keep the compressor threshold below the clip level minus the ceiling so the clipper rarely acts.

## Sidechain

A ducker. A gain dips when the unit is triggered, and recovers. Web Audio has no key input, so the unit does not listen to a signal: the song calls `trigger(t)` (the kick does).

| Parameter | What it does | Range (default) |
|---|---|---|
| depth | How far the gain dips. | 0 to 1 (0.6) |
| attack | Time to reach the dip. | 0.001 to 0.1 s (0.004) |
| hold | Time held at the dip. | 0 to 0.5 s (0.02) |
| release | Recovery time. | 0.01 to 2 s (0.22) |
| curve | Recovery shape: `lin` (a linear ramp to 1) or `db` (an exponential ramp, linear in dB). | lin (default) |

A new trigger reads the level the envelope has reached, cancels the schedule from that time and starts the dip from there, so the gain never steps.

## Widener

A mid and side stereo width control.

| Parameter | What it does | Range (default) |
|---|---|---|
| width | The side signal's gain: 0 is mono, 1 is unchanged, 2 is twice the side. | 0 to 3 (1) |
| monoBelow | High-passes the side signal at this frequency (Butterworth, Q at -3 dB), keeping the low end mono. 0 is off. | 0 to 500 Hz (0) |

A widener cannot widen a mono source: the side signal of a mono source is zero.

## Chorus

A stereo chorus in the style of the Juno's. Two delay lines, one on each side, swept by one LFO in opposite directions.

| Parameter | What it does | Range (default) |
|---|---|---|
| rate | LFO rate. | 0.05 to 10 Hz (0.8) |
| depth | How far the LFO moves the delay, in seconds. | 0 to 0.01 s (0.003) |
| mix | Dry to wet. | 0 to 1 (0.4) |
| base | The left line's delay; the right line sits at 1.5 times it (14 ms and 21 ms at the default). | 2 to 30 ms (14) |
| invert | Flips the right channel's wet signal. | off (default) |

The Juno-60 analysis figures (base 3.5 ms and depth 1.85 ms) can be dialled in, but the right line is 1.5 times base, not equal to it. The HVT-106's own chorus is a different, built-in model (see the HVT-106 manual).

## Decorrelate

Turns a mono source into a stereo signal that is not mono: the left channel is the input and the right channel is the input delayed.

| Parameter | What it does | Range (default) |
|---|---|---|
| time | The delay of the right channel. | 0.001 to 0.05 s (0.011) |

It is for noise voices: a delay of about 11 ms gives a left and right correlation near 0 because the noise's correlation time is much shorter. It is not for tonal input, because the delayed copy comb-filters. A widener cannot do this job, and a pan cannot separate a mono source.

## Newer units not yet documented

The Effects team (E1) is adding four units as AudioWorklets: `comp` (a compressor with an external key), `truepeak` (a true-peak limiter), `plate` and `room` (reverbs). They are in `app/engine/processors.js` in the working tree on 10 December 2026, are unfinished and have not been handed back, so they are not described here. When no worklet can be built each of them falls back to the nearest unit above. The eleven units above stay as they were: the Effects team's rule is that they are not changed and the existing renders stay identical (`docs/research/2026-12-10-studio-crew/transcripts/log-E1.md`).

## Sources

Repository files used: `app/engine/processors.js` (specs and comments), `app/ui/facedefs.js` and `app/ui/faces.js` (the faces and their grouping: delay, reverb and chorus as time units; filter, EQ3 and saturator as tone units; widener and decorrelate as utility units), `docs/research/2026-12-10-studio-crew/transcripts/log-E1.md` and the channel (`channel.md`) of 10 December 2026. The measurements credited to A9 are those recorded in the comments of `processors.js` (Ear Crew, `docs/research/`).
