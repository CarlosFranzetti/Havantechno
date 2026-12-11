# Processors

Processors are the effect units that sit on a track or on the master. A unit has an input, an output, a set of parameters and a bypass. They are written in `app/engine/processors.js` (the global `Processors`), and their faces (the controls in a device window) are in `app/ui/facedefs.js`. This file has one section per processor.

The brief for this file said ten processors. `Processors.types()` returns eleven original units: filter, saturator, delay, reverb, eq3, compressor, limiter, sidechain, widener, chorus and decorrelate. All eleven are covered below. The list also holds five newer units from the Effects team (E1): comp, truepeak, plate, room and bandwidth. They are AudioWorklets and have their own sections after Decorrelate.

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

The Juno-60 analysis figures (base 3.5 ms and depth 1.85 ms) can be dialled in, but the right line is 1.5 times base, not equal to it. The RC-106's own chorus is a different, built-in model (see the RC-106 manual).

## Decorrelate

Turns a mono source into a stereo signal that is not mono: the left channel is the input and the right channel is the input delayed.

| Parameter | What it does | Range (default) |
|---|---|---|
| time | The delay of the right channel. | 0.001 to 0.05 s (0.011) |

It is for noise voices: a delay of about 11 ms gives a left and right correlation near 0 because the noise's correlation time is much shorter. It is not for tonal input, because the delayed copy comb-filters. A widener cannot do this job, and a pan cannot separate a mono source.

## Comp

A feed-forward compressor with a soft knee, written as an AudioWorklet (`rc-fx-comp`, `app/engine/worklets/fx-processor.js`). It is a separate unit from Compressor above: it does not use the browser's compressor node, it has no hidden makeup gain, and it can look ahead and take an external key. The louder of the two channels drives the gain of both. A face in the device window shows it (`Faces.define('comp')`, four groups: threshold, timing, detector, out; the strip shows threshold, ratio and makeup).

| Parameter | What it does | Range (default) |
|---|---|---|
| threshold | Level above which gain reduction starts. | -60 to 0 dB (-18) |
| ratio | Reduction ratio. | 1 to 20 (3) |
| knee | Width of the soft knee. | 0 to 24 dB (6) |
| attack | How fast reduction comes in. | 0 to 0.25 s (0.01) |
| release | How fast it lets go. | 0.005 to 2 s (0.15) |
| autoRelease | Makes the release depend on the programme: the release is lengthened according to a one-second average of how much the signal has been compressing by more than 1 dB. | off (default) |
| detector | What the level detector reads: the peak, or an RMS value (a window of 10 ms). | peak (default) or rms |
| lookahead | Delays the audio so the gain can fall before a peak arrives. The unit reports this as its latency. | 0 to 0.01 s (0) |
| makeup | Gain after the compressor. | -12 to 24 dB (0) |
| autoMakeup | Adds half of the gain reduction that a 0 dB signal would get at the current threshold, ratio and knee. | off (default) |
| mix | Dry to compressed, for parallel compression. | 0 to 1 (1) |
| scHp | A high-pass filter on the detector's input only; the audio itself is not filtered. | 20 to 500 Hz (20) |
| extKey | Reads the level from the key input instead of the unit's own input. | off (default) |

Measured by E1 (`tools/fx-check.js`, 85 checks, exit 0): the static curve is within 0.07 dB of the soft-knee law at nine levels; attack 20 ms reached 63 percent in 19.98 ms; release 200 ms measured 200 ms; lookahead of 5 ms is 240 samples at 48 kHz.

**The key.** The unit has a second input, the key. With extKey on, the detector reads that input and the gain it works out is applied to the main input; this is how a bass can be ducked by a kick. In the System Editor, select the track, add a comp with **+ Insert** and pick a track in the comp's **Key** menu (or **Self** for its own input). The choice is saved on the insert in the song as `key: '<track>'`, so it comes back when the project is opened, and the offline render uses it. The key is the source track after its inserts, fader and mute (post-fader), so muting the kick stops the ducking; a chain spec can ask for the instrument's output before its inserts with `keyTap: 'pre'` (not offered in the menu). A key naming a track that is missing, the comp's own track, or a post-fader key that would make a loop (two tracks keyed from each other) falls back to Self. E1 measured a render of a bass under a four-on-the-floor kick (threshold -40 dB, ratio 10, attack 1 ms, release 60 ms, the master's compressor and limiter bypassed): the bass was 16.9 dB lower 10 to 60 ms after each kick than half a beat later, and 0.0 dB lower with Key = Self. Nobody has listened to it.

On a mono track (most instruments are mono) the unit's stereo output is lowered by 3 dB so the track's level at centre pan is the same with or without the unit; off centre, the pan control then works as a balance between the two channels rather than the equal-power pan a mono track gets. Factory presets (`Processors.presets('comp')`): Kick ducks bass (it names `kick` as its key), Glue 2:1, Drum bus punch, Vocal level, Parallel crush. Whether the interface lists them is not confirmed.

When no AudioWorklet can be built (the Node checks, a context without the module) the unit wraps the Compressor above and `proc.engine` says `fallback`. Then there is no lookahead, no mix, no detector choice and no key.

## Truepeak

A limiter that works on the true peak, written as an AudioWorklet (`rc-fx-truepeak`). It raises the signal by gain, looks for peaks on a copy at four times the sample rate, and brings the gain down before each peak arrives, so the output stays under the ceiling. Below the ceiling the output is the input delayed, sample for sample. Face: `Faces.define('truepeak')`, groups level (gain, ceiling) and timing (release, lookahead).

| Parameter | What it does | Range (default) |
|---|---|---|
| ceiling | The highest true peak the output may reach. | -12 to 0 dBTP (-1) |
| release | How fast the gain recovers. | 0.001 to 1 s (0.1) |
| lookahead | How far ahead the gain starts to fall. | 0.0005 to 0.005 s (0.0015) |
| gain | Input gain before the limiter. | 0 to 24 dB (0) |

The unit's latency is 16 + lookahead in samples - 1 + 8; E1 measured 95 samples at 48 kHz at the default. The detector aims 0.2 dB under the ceiling. E1 measured the output with an independent meter at 16 times oversampling on ten test signals at ceilings of -0.1, -1 and -3 dBTP: the worst case was 0.067 dB under the ceiling. E1 states what it does not hold: full-band white noise raised by 12 dB came out 0.45 dB over the ceiling, and no detector of this length can hold it (the same noise limited to 20 kHz is held).

On a mono track the output is lowered by 3 dB after limiting, so the track's level at centre pan is the same with or without the unit; the track's peaks then sit about 3 dB under the ceiling. Off centre, the pan control works as a balance rather than the equal-power pan a mono track gets. The master chain ends with one of these as an optional stage (`tp`, after the limiter), off by default: off, it passes the mix through unchanged sample for sample and adds no latency; a song turns it on with `master: {tp: {on: true, ceiling: -0.3}}` or the **On** button beside its MASTER chip, and then the whole mix is delayed by its latency (95 samples at 48 kHz at the default lookahead). The V4 mix preset uses it at -0.3 dBTP. Factory presets: Master -1 dBTP, Loud master +3 dB, Ceiling -0.55. Without a worklet the unit wraps the Limiter above (threshold at the ceiling minus 1 dB, the clipper on at the ceiling), which clips on the sample peak, not the true peak; `proc.engine` says `fallback`.

## Plate

A plate reverb in the figure-eight tank design of J. Dattorro (Journal of the Audio Engineering Society 45(9), 1997), written as an AudioWorklet (`rc-fx-plate`). **The delay lengths, coefficients and output taps were written from memory: the paper could not be read from the development machine, so they are not checked against it.** The decay time, the damping and the filters are E1's own choices. Face: `Faces.define('plate')`, groups space, tone and mix; the strip shows decay, damping and mix.

| Parameter | What it does | Range (default) |
|---|---|---|
| predelay | Delay before the reverb starts. | 0 to 0.25 s (0.01) |
| size | Scales the tank's delay lengths. | 0.3 to 2 (1) |
| decay | The time for the tail to fall by 60 dB (RT60), at frequencies below the damping. | 0.2 to 20 s (2.5) |
| damping | The frequency at which the decay time is half of the decay setting. | 500 to 20000 Hz (8000) |
| diffusion | How much the input and the tank smear the sound. | 0 to 1 (1) |
| mod | Depth of the slow modulation inside the tank. | 0 to 2 (1) |
| lowCut | A one-pole high-pass on the input. | 20 to 1000 Hz (80) |
| highCut | A one-pole low-pass on the input. | 1000 to 20000 Hz (12000) |
| mix | Dry to wet. | 0 to 1 (0.25) |

E1's measurements: the decay time came within 8.5 percent of the setting over seven settings from 0.5 to 8 s and sizes 0.5 to 2; a damping of 3 kHz made the decay at 3 kHz 0.52 of that at 1 kHz; a 2 s decay measured 2.12, 2.03 and 2.06 s at 44.1, 48 and 96 kHz. The unit reports no latency. On a mono track (most instruments are mono) the unit's stereo output is lowered by 3 dB so the track's level at centre pan is the same with or without the unit; off centre, the pan control then works as a balance between the two channels rather than the equal-power pan a mono track gets. The two LFO rates (0.83 and 1.07 Hz) are E1's choice. Factory presets: Vocal plate, Bright plate, Clap plate. Without a worklet the unit wraps the Reverb above in its `freeverb` mode, which has no high cut, size, diffusion or modulation.

## Room

A room reverb made of eight delay lines mixed by a Hadamard matrix (a feedback delay network), written as an AudioWorklet (`rc-fx-room`). Each line has an absorption filter that sets the decay time at low frequencies and half of it at the damping frequency (the method of J. Jot). The lines run from 29.7 to 67.1 ms at size 1. It has the same controls as Plate and a different tank, and a face with the same groups (the strip shows decay, size and mix).

| Parameter | What it does | Range (default) |
|---|---|---|
| predelay | Delay before the reverb starts. | 0 to 0.25 s (0.005) |
| size | Scales the delay lines. | 0.3 to 2 (1) |
| decay | The time for the tail to fall by 60 dB (RT60), at frequencies below the damping. | 0.1 to 20 s (1.2) |
| damping | The frequency at which the decay time is half of the decay setting. | 500 to 20000 Hz (6000) |
| diffusion | How much the input allpasses smear the sound. | 0 to 1 (1) |
| mod | Depth of the modulation of four of the lines (0.3 ms at 1). | 0 to 2 (1) |
| lowCut | A one-pole high-pass on the input. | 20 to 1000 Hz (80) |
| highCut | A one-pole low-pass on the input. | 1000 to 20000 Hz (14000) |
| mix | Dry to wet. | 0 to 1 (0.25) |

E1's measurements: the decay time came within 4.5 percent of the setting over seven settings; the damping ratio at 3 kHz was 0.58 (the measure includes some of the longer band below it); a 2 s decay measured 1.96, 1.92 and 1.95 s at 44.1, 48 and 96 kHz. On a mono track (most instruments are mono) the unit's stereo output is lowered by 3 dB so the track's level at centre pan is the same with or without the unit; off centre, the pan control then works as a balance between the two channels rather than the equal-power pan a mono track gets. Factory presets: Short room, Hall, Long tail 6 s. Without a worklet the unit falls back as Plate does.

## Bandwidth

Stereo width and decorrelation in three frequency bands, written as an AudioWorklet (`rc-fx-bandwidth`). The Widener and Decorrelate above act on every frequency at once; this unit lets one band be widened, narrowed or spread without moving the others. It was built to R1's specification (section 11.3 of `R1-guidance-deconstruction.md`, the round of 10 December 2026) for one measure, the left and right correlation between 300 Hz and 1 kHz. Face: `Faces.define('bandwidth')`, groups low, mid, high and crossover; the strip shows midWidth, midDecor and highWidth. Nobody has listened to this unit; everything below is measured or read from the code.

| Parameter | What it does | Range (default) |
|---|---|---|
| xLow | The crossover between the low and the mid band. | 80 to 1000 Hz (300) |
| xHigh | The crossover between the mid and the high band. It is held at 1.25 times xLow or above. | 1000 to 10000 Hz (3000) |
| lowWidth, midWidth, highWidth | The band's side gain: 0 is mono, 1 is unchanged, 2 is twice the side (as the Widener's width). | 0 to 3 (1) |
| lowDecor, midDecor, highDecor | How much of a decorrelated copy of the band's mid signal is added to its side. | 0 to 1 (0) |
| monoBelow | High-passes the side at this frequency (Butterworth), whatever the low band's width. 0 is off. | 0 to 500 Hz (0) |

How it is made. The signal is split into mid, (L+R)/2, and side, (L-R)/2. Only the side is changed. The side goes through fourth-order Linkwitz-Riley crossovers into three bands, each multiplied by its width. The three bands sum to the side passed through an all-pass filter (the phase turns near each crossover, the level does not change), and the mid passes the same all-pass, so left and right stay in step. For decorrelation, the mid is split into the same three bands with steeper (eighth-order) filters, each band multiplied by the square root of its amount, and the sum is passed through a chain of 24 all-pass filters and added to the side. Because the copy goes into the side only, it cancels in the mono sum: it adds no comb filtering and no level in mono.

What that gives:

- **At the defaults the unit is flat but not a null.** The magnitude is flat within 0.1 dB from 20 Hz to 20 kHz (measured 0.000 dB), the correlation of a stereo signal is unchanged in every band (largest change measured 0.001) and a mono signal stays mono. The output is not the input sample for sample, because of the all-pass. R1's specification asked for a null at the defaults; the coordinator's ruling 19 allowed either a split that sums to the input or this, and E1 chose this: a split that sums exactly to the input has bands that overlap far too much (its high band at 3 kHz was 0.6 dB down at 1 kHz), so one band's control moved the others.
- **The mono sum keeps its level at any setting.** L+R of the output is L+R of the defaults sample for sample (largest difference 4.5e-8 at three extreme settings and with the controls moving), and within 0.02 dB of the input's in every band.
- **A mono input stays mono** at any width while every decorrelation amount is 0 (L equals R exactly). An amount above 0 makes it stereo.
- **Decorrelation amount a** gives a centred source a correlation of (1 - a) / (1 + a) in that band: 0.5 gives one third, 1 gives 0. The stereo level of the band rises by 10 log10(1 + a) dB (3 dB at 1); the mono level does not. Measured on mono pink noise with midDecor 0.5 alone at 48 kHz: correlation 0.391 from 300 Hz to 1 kHz and 0.398 from 1 to 3 kHz, 0.982 from 3 to 10 kHz, 0.992 from 20 to 300 Hz; the stereo level of the mid band rose 1.6 dB.
- **One band alone.** highWidth 0 made 10 to 20 kHz mono (correlation 1.000) and left 20 to 300 Hz at 0.740 and 300 Hz to 1 kHz at 0.728, where the input had them.
- **No latency.** The unit reports 0, and an impulse starts coming out on the sample it went in. The low end is delayed by the crossovers' phase turn, as with any crossover of this kind.

The face draws the three bands on a frequency axis: a solid bar for each width, a lighter bar above it for the decorrelation, the two crossovers as vertical lines, and under each band a dot on a scale from -1 to +1 for that band's correlation at the output over the last 300 ms (`proc.node.rho`, three numbers, or null while the band is silent). In a walk through the app in headless Chromium (the demo song's kick with midDecor 0.5 and highWidth 0.6) the meters read 1.00, 0.39 to 0.49 and 0.89 to 0.98 while it played.

A song or a path addresses the controls by flat names, `<track>.<unit>.midDecor`, for example `pad.bandwidth.midDecor`; the specification's `pad.bw.mid.width` form is not used, because paths have three parts. On a mono track (most instruments are mono) the unit's stereo output is lowered by 3 dB so the track's level at centre pan is the same with or without the unit; off centre, the pan control then works as a balance between the two channels. Factory presets: Spread the mids, Mono lows, Narrow highs, Wide pad. Without a worklet the unit is built from plain filter nodes to the same design (`proc.engine` says `fallback`): rendered in Chromium against the worklet on the same noise at three settings, the largest difference was 98 dB under the input's peak. The fallback has no correlation meters, glides a changed control over about 15 ms where the worklet ramps over one block, and does not lower a mono track by 3 dB.

## Notes for the five units

- All five have only k-rate controls: a value is read once per 128-frame block, so an offline render is the same each time. The units draw no random numbers. A value that is not a finite number counts as the default or 0; E1 ran 430 runs with extreme settings and bad input on the first four and 110 on bandwidth, and every output sample was finite.
- Every control is an AudioParam of the same name, so a setting can be automated like those of the older units. Choices and switches are 0 or 1 on the node.
- CPU, measured by E1 on a shared machine (plus or minus 20 percent), as a share of one core per instance: comp 0.7 to 0.8, truepeak 1.5 to 1.9, plate 2.4, room 2.7, bandwidth 1.8 to 2.4 (the kernel alone, timed in Node at 48 kHz).
- **+ Insert** after the last insert in the System Editor's device row adds one of these units to a track. They are in `Processors.types()`, have faces and presets, and a song document or chain spec can name them.
- The existing eleven units were left as they were: E1 compared offline renders of each, the master chain and a three-unit chain from the old and the new `processors.js`, and 0 samples differed. The Reverb in its `freeverb` mode could not be compared (Chromium renders it differently from itself between two runs).

## Newer units not yet documented

This heading is kept because the Info button once found the newer units by it. The five units are documented above, under Comp, Truepeak, Plate, Room and Bandwidth, and the Info button opens each unit's own section (`app/ui/info.js`, the map `PROCESSORS`).

## Sources

Repository files used: `app/engine/processors.js` (specs, presets and comments, including the four effect units), `app/engine/worklets/fx-processor.js`, `app/ui/facedefs.js` and `app/ui/faces.js` (the faces and their grouping: delay, reverb and chorus as time units; filter, EQ3 and saturator as tone units; widener and decorrelate as utility units), `docs/research/2026-12-10-studio-crew/transcripts/log-E1.md` and the channel (`channel.md`) of 10 December 2026. The measurements credited to A9 are those recorded in the comments of `processors.js` (Ear Crew, `docs/research/`).
