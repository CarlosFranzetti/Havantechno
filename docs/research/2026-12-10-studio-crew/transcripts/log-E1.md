# E1 log (Effects lead)

## 2026-12-10 02:39 EST (07:39 UTC)
Started. Read BRIEF.md and the channel.

## 2026-12-10 02:43 EST (07:43 UTC)
Read: CLAUDE.md, processors.js (all), core.js, worklets.js, selfcheck.js section 3 (processors loop), processors-check.js section 1,
facedefs.js (dynPlot, the Faces.define rows), host.js meter/reductionOf, presets.js (instrument-only bank), Ear Crew REPORT.md and V3-SPEC.md.
Baseline renders taken BEFORE any edit (copy of processors.js kept in scratch): node tools/render.js --page app --bars 4 -> md5 b825063b...;
--song v3 --bars 32:36 -> md5 89e10aac... (scratch e1/before).
Dattorro paper: tried https://ccrma.stanford.edu/~dattorro/EffectDesignPart1.pdf with curl: refused by the proxy (403, host not allowed). Stopped
there per rule 9. The plate's values are therefore from memory and marked unverified.
Decisions:
- New types are new ids: comp, truepeak, plate, room (labels Compressor, True-peak limiter, Plate, Room). The ten existing types are not touched.
- DSP lives in app/engine/worklets/fx-processor.js as plain kernels (Node-requirable, so tools/fx-check.js measures them without a browser)
  plus thin AudioWorkletProcessor wrappers. All controls are k-rate AudioParams (sample-accurate per 128-frame block, deterministic offline).
- Fallback: when the worklet node cannot be built, each unit wraps the nearest existing processor (compressor, limiter with clipOn, reverb algo
  freeverb) and says so in proc.engine = 'fallback'.
- Faces go into a new file app/ui/fxfaces.js (mine), because tools/faces-check.js asserts exactly 54 definitions from facedefs.js.

## 2026-12-10 03:14 EST (08:14 UTC)
Built and measured (all numbers from `node tools/fx-check.js`, exit 0, 85 checks; and `node tools/fx-bench.js --old <copy of the old processors.js>`, exit 0, 21 checks):

- **Compressor (comp)**: static curve within 0.07 dB of the soft-knee law (Giannoulis, Massberg and Reiss 2012, from memory) at 9 levels;
  attack 20 ms measured 19.98 ms to 63 %; release 200 ms measured 200 ms; program-dependent release (release x (1 + 3 s), s = a 1 s average
  of "compressing by more than 1 dB") gives 132 ms after a 50 ms burst and 366 ms after a 2 s burst at release 100 ms; lookahead 5 ms =
  240 samples, reported as proc.latency; detector high-pass 200 Hz removes a 40 Hz sine's 10 dB of reduction; external key on input 2:
  a synthetic kick (52 + 210 e^(-t/24 ms) Hz, 60 ms decay) keyed into a 51.5 Hz saw at -12 dBFS, T -30, R 8, attack 2 ms, release 120 ms:
  deepest -22.9 dB in the 10 to 20 ms window, back above -3 dB at 340 ms. Deterministic.
- **True-peak limiter (truepeak)**: 4x detection with a 32-tap-per-phase Kaiser (beta 7) interpolator plus a parabola through each local
  maximum of the 4x points; the gain is the sliding minimum of the requirement over lookahead + 16 samples, a one-pole release, then a
  moving average over the lookahead (so the gain is down before the peak; every sample within +-8 of a peak gets the peak's gain);
  an internal target 0.2 dB under the ceiling. Measured by an independent 16x meter (128 taps per phase, Blackman) on 10 torture signals at
  ceilings -0.1, -1 and -3 dBTP: worst output -0.067 dB re the ceiling (full-scale naive square), the rest -0.11 to -0.2 dB.
  Not counted, said plainly: full-band white noise (energy to Nyquist) at +12 dB comes out at +0.45 dB over the ceiling; I measured the
  per-segment under-read of short interpolators on such noise at 1.2 to 2.4 dB (scratch tp2.js), so no 4x detector of this length can hold
  it. Band-limited to 20 kHz the same noise is held (-0.19 dB). Latency 95 samples at 48 kHz (16 + 72 - 1 + 8). Below the ceiling the
  output is the input delayed, sample for sample.
- **Plate**: Dattorro's figure-eight tank. FROM MEMORY, UNVERIFIED (the paper's host was refused): input diffusers 142, 107, 379, 277
  samples at 29761 Hz with 0.75, 0.75, 0.625, 0.625; tank allpasses 672 / 908 (decay diffusion 1 = 0.70, negative sign), delays 4453 / 4217,
  allpasses 1800 / 2656 (decay diffusion 2 = decay + 0.15 clamped to 0.25..0.5), delays 3720 / 3163; excursion 16 samples; output taps
  L: +266 +2974 (from the 4217 delay) -1913 (2656 allpass) +1996 (3163) -1990 (4453) -187 (1800 allpass) -1066 (3720);
  R: +353 +3627 (4453) -1228 (1800 allpass) +2673 (3720) -2111 (4217) -335 (2656 allpass) -121 (3163),
  output gain 0.6. My own choices: the LFO rates (0.83, 1.07 Hz), linear interpolation in the modulated allpasses, the decay as an RT60 in
  seconds (gain per segment from its length), damping as the frequency where the RT halves (a one-pole pole solved per half), input
  low cut and high cut as one-pole filters (the paper's "bandwidth" filter becomes high cut). Measured: RT60 at 1 kHz within 8.5 % of the
  setting over 7 settings (0.5 to 8 s, size 0.5 to 2); damping 3 kHz halves the RT at 3 kHz (ratio 0.52); 44.1/48/96 kHz: 2.12/2.03/2.06 s
  for 2 s; echo density >= 0.8 from 205 ms (diffusion 0: not within 0.8 s); DC in -> wet mean 2e-13; tail L/R correlation -0.01.
- **Room**: 8-line FDN, lines 29.7 to 67.1 ms at size 1, orthonormal Hadamard, four input allpasses, four modulated lines (0.3 ms at mod 1),
  per-line one-pole absorption with the DC gain from the RT and the pole chosen so the RT halves at the damping frequency (Jot's method).
  RT60 within 4.5 % over 7 settings; damping ratio 0.58 at 3 kHz (band of Q 4 around it, so the measured value includes some of the longer
  band below); 1.96/1.92/1.95 s at 44.1/48/96 kHz; echo density >= 0.8 from 70 ms (diffusion 0: 225 ms); DC mean 7e-13; correlation 0.01.
- **Robustness**: every control at min and max one at a time, all at min, all at max and a non-finite parameter set, with noise, silence, DC,
  a full-scale square and an input carrying NaN, +-Infinity and 1e30: every output sample finite in all 430 runs.
- **Worklet path** (headless Chromium, the module added by hand): each unit's offline render equals the Node kernel bit for bit and itself;
  the comp's key input ducks a saw by 21 dB; the meter message arrives. Create() options are written to the AudioParams directly (val),
  so a unit starts at its settings (a first version glided from the defaults over 15 ms, found by this comparison).
- **CPU** (fx-bench, 8 instances, 10 s at 48 kHz offline, best of 3, the machine shared with nine agents, so +-20 %): comp 0.7 to 0.8 %,
  truepeak 1.5 to 1.9 %, plate 2.4 % (4.3 % before I removed per-sample closures), room 2.7 % of one core per instance.
- **Existing units unchanged**: fx-bench identity renders every existing type (filter, saturator, delay x2, reverb ir x2, eq3, compressor,
  limiter x2, sidechain with triggers, widener, chorus, decorrelate), the master chain and a three-unit chain from the old and the new
  processors.js: 0 samples differ in each. Not comparable: reverb algo 'freeverb', which differs from ITSELF between two renders of the old
  file (Chromium renders that native feedback graph non-deterministically); old against new differs by the same order. Also: two renders of
  the default song with render.js differ from each other with the SAME code (up to 6 LSB in about 49 000 frames, snapshot test), so the
  song renders cannot show bit-identity; that is why the proof is per unit. processors-check 92 OK; selfcheck 526 OK.

## Design note for the Guidance team: what the sources ask of these units (read: docs/research/2026-10-24-ear-crew/REPORT.md section 3,
V3-SPEC.md sections 2.1, 2.8, 3.7 and 4; nothing here has been rendered with the new units, nobody has listened)
- **Sub ducking** (V3-SPEC 2.1, E1 final): the record's sub dips -5.5 dB at 10 ms, -11 at 20 ms, -15 at 40 to 44 ms, a -11.5 dB shelf at
  80 to 120 ms, -3 dB at 177 ms, -1 dB at 265 ms after each kick. The existing trigger ducker already fits it at 0.98 dB rms (depth 0.78,
  attack 0.01, hold 0.08, release 0.12, curve 'db'). A keyed comp follows the kick's real envelope instead; the shelf at 80 to 120 ms suggests
  the record's ducker held while the kick body (cut at about 197 ms) was still above threshold, which a keyed comp with a short release
  (about 0.08 to 0.12 s), a high ratio (8 or more) and a threshold that the kick's tail crosses at about 150 ms would reproduce. Next step:
  fit threshold / ratio / release of comp keyed from the V3 kick against that curve (the same grid fit A9 ran for the ducker).
- **Clap reverb** (V3-SPEC 2.8, 4.2): clap send 0.25; the reference clap reaches -20 dB in 89 ms dry; its tail and the noise bursts'
  (send 0.35, "reverb tail about -8 dB at step 1 and -16 dB at step 5 of the next bar") need a decay in the 1 to 2 s range. The end tail
  (3.7): RT60 by band 200 to 250 Hz 6.9 s, 313 Hz 6.5 s, 413 Hz 5.5 s, 1 to 2.5 kHz 4.6 s, 2.5 to 6 kHz 5.1 s, 8 kHz 1.2 s, L/R correlation
  -0.02. The REPORT notes one damping lowpass cannot give that (the render rang 2.9 s at 500 Hz against 5.5, and 2.3 s at 8 kHz against 1.2).
  Room or plate with decay about 6 s and damping about 4 to 5 kHz gives the halving above it by design; the 8 kHz value (1.2 s, a fifth)
  needs high cut around 6 to 8 kHz as well. A three-band decay (separate low multiplier) is not built: the record's low band is LONGER
  (6.9 s at 200 Hz) than the mids, which these units can only approach with decay set to the low value and damping placed in the mids.
- **Master** (REPORT section 3, V3-SPEC 4.1): sample-peak ceiling -0.55 dBFS, crest 10.6 to 13.8 dB, no glue in the record's measured chain
  (the V3 master bypasses glue and saturator; their native makeup gains reshaped the balance). truepeak at ceiling -0.55 holds the true peak
  (the record's true peak is not stated in the sources I read; REPORT says the V3 render reached -0.10 dBTP with the clip). A glue comp
  ('Glue 2:1', RMS, auto release) has no hidden makeup, so it can be tried again on the master with mix and makeup at known values; the
  sources give no target for it beyond "only if a scored render improves" (LOG 00:54 ruling 2).

## 2026-12-10 03:24 EST (08:24 UTC)
Requests posted: B3 (worklets.js FILES gets 'fx-processor.js'; classics-check line 266 modules.length 2), D1 (sequencer key wiring with
exact lines, host.js reductionOf for comp/truepeak, latency note), coordinator (faces-check TYPES and counts 54 -> 58; faces.js FAMILY rows).
Suite (tools/run-checks.sh --fast, RECUT_PYTHON set): everything 0 except faces-check (the count, waiting on the request), views-check (New
button / App.newSong rows, not effects) and drums-score (its baseline). A later selfcheck run showed 2 of 537 failing (kick band fold,
separation progress lines): files in flight elsewhere, not processors.js (processors-check and fx-check pass on the same tree).
Not done: the Guidance fits (keyed comp against the sub-duck curve; plate/room against the end tail), a three-band decay, a UI to add a
keyed insert, delay compensation. Handing back.

## 2026-12-10 03:43 EST (08:43 UTC)
New piece from the coordinator: keyed compressor usable from the app (ruling 9 lends me sequencer.js addTrack end + keySource/wireKeys, host.js reductionOf + one setKey method).

## 2026-12-10 10:51 EST (15:51 UTC): keyed compressor end to end, step 1 done (ruling 9)

Resumed after the usage-limit stop; no half-written edits found (`node --check` on all six of my files and the two lent ones, no key code present).

What I changed:
- `app/engine/sequencer.js` (lent places only): `seq.wireKeys()` at the end of `addTrack`; new `seq.keySource(name, tap)` and `seq.wireKeys()`. Post-fader is the default tap: the source's channel output (after its inserts, fader, pan and mute), so muting the kick stops it ducking, as in the DAWs I know of (memory, not checked). `keyTap: 'pre'` takes the instrument output. Web Audio mutes a cycle with no delay in it (the spec, from memory), so a key on its own track, or a post-fader key that would close a loop (a from b while b from a), falls back to Self in track order. Pre-fader keys cannot loop (an instrument output has no input).
- `app/engine/host.js` (lent places only): `reductionOf` reads comp and truepeak like compressor and limiter; new `host.setKey(track, index, source, tap)`: index is the entry's place in the document chain; source null, '' or 'self' removes the key; one undo step, then commit (rebuild).
- `app/engine/processors.js`: `Processors.clearKey(proc)`; `wireKeys` passes the unit as a third argument to resolve and falls back to Self (key unplugged, extKey off) when resolve gives null.
- `tools/fx-check.js`: section 7 (22 rows, fake context: sequencer, Song.build, Host.setKey, Project serialize and parse, older file, undo, removed source, meters) and section 8 (6 rows, headless Chromium, Sequencer.render with the real worklets). Section 8 is skipped by --quick.

Measured (section 8, 124 BPM, bass C2 on every sixteenth, kick on the beats, comp threshold -40, ratio 10, knee 0, attack 1 ms, release 60 ms, master glue, saturator and limiter bypassed so the mix is linear): pre-fader key with the kick fader at 0 (the output is the bass alone): bass 10-60 ms after each kick -15.15 dB re 252-302 ms after it; Key = Self at the same settings +0.01 dB. Post-fader key, bass = mix minus a kick-only render: -16.90 dB; Self +0.01 dB. Against the bass with no comp, the keyed bass is -15.1 dB at 10-20 ms, -32.4 dB at 40-50 ms, back to -0.8 dB at 320-330 ms. With the master's glue and limiter left in, the same measure read only -3.9 dB (pre) because the master compressed the loud mid-beat bass: the first version of the check failed on that, so the bypass is part of the method.

Found, not fixed (not my file): inserting a comp on a mono instrument raises the track by about 2.7 dB (measured at the end of the beat, keyed re no comp). The cause I believe (not proved): the worklet's output is stereo, and the channel's StereoPanner applies the equal-power law (-3 dB) only to a mono input. Every stereo-output insert would do the same.

Latency: the comp adds round(lookahead x rate) samples (0 at the default; 240 at 5 ms, 48 kHz, measured in fx-check section 2); truepeak 95 samples at 48 kHz. Reported by proc.latency; not compensated on the track.

Checks: fx-check exit 0 (113); processors-check exit 0 (92); selfcheck exit 0 (537); browser-check exit 0 (56). faces-check not rerun (facedefs.js not touched). Nobody has listened.

Step 2 (insert add, remove, reorder and the Key menu in the interface) needs host.js beyond ruling 9 and app/ui/system-editor.js: asked on the channel, handing back.

## 2026-12-10 11:04 EST (16:04 UTC): step 2 (ruling 12): inserts and the Key menu in the interface

- `app/engine/host.js` (lent): `host.addInsert(track, type, index)` (returns the index or -1; refuses sidechain, unknown types, missing tracks; a second unit of a type gets a name of its own, comp2, so it has a device id), `host.removeInsert(track, index)`, `host.moveInsert(track, from, to)`. Each is one undo step, then a commit. D1 was editing host.js at the same time: one run of system-editor-check fell back to the fake host while D1's edit at line 1446 was half written; it passed once D1's edit was complete. I re-read the file before each edit.
- **What a key is stored as**: the source track's name, on the keyed entry (`key: 'kick'`, plus `keyTap: 'pre'` when asked). Never an insert index. So adding, removing or moving inserts on any track cannot misdirect a key; `setKey`'s index is only the place of the entry at the moment of the call. A comp is keyed from a whole track (its channel output), not through an insert of that track, so removing an insert on the kick leaves the bass keyed from the kick (fx-check row). A key whose track is removed falls back to Self at the next build (fx-check row).
- `app/ui/system-editor.js` (lent, device row): on each insert a bar (role toolbar, labelled "<unit> insert on <track>") with Key (a comp only: "Key: Self" or "Key: <track>", a menu of Self and the other tracks; post-fader only, pre-fader left out to keep the bar small), move earlier, move later (disabled at the ends) and remove; "+ Insert" after the last insert opens a menu of the insert types (all of `Processors.types()` except sidechain). Buttons are `<button>`s with aria-labels, the existing se-btn and se-menu classes, no new colours. After an action rebuilds the row, focus returns to the same control (or "+ Insert"). Menus open above the button when they would run off the bottom of the window: the walkthrough found the "+ Insert" menu off-screen at 1400x900 before that.
- `tools/system-editor-check.js` (lent): 19 rows. `tools/fx-check.js`: 11 more rows in section 7 for the three Host methods, undo and a Project serialize, parse and load round trip.
- `docs/manual/processors/processors.md`: the Comp "The key" paragraph rewritten. `docs/manual/guide.md` line 95: the sentence "I found no control in the interface that adds an insert to a track." replaced by where + Insert is and what the bar does. Line 190 of guide.md still says the key and the insert control do not exist; it was not lent.

Walkthrough in headless Chromium (script: scratchpad e1/walk.js; mouse clicks through Playwright, keyboard for the threshold): Start audio; + track, RC-808 kit; + track, RC-303 (its panel window closed with its close button); steps 1, 5, 9, 13 on bd808; steps on RC-303; select RC-303; + Insert, comp; Key: Self, then bd808 (stored `{"type":"comp","key":"bd808"}`); on the comp face, focus threshold and press Home (-60 dB: at the default -18 dB the meter read only -0.3 dB, the kick meter peak being 0.273); Play. The comp's engine was worklet; Host.meter reduction sampled every 100 ms for 4 s: -25.6 to -10.8 dB, deepest at each kick and recovering through the beat. With Key = Self picked from the same menu: -25.4 to -5.0 dB (the bass itself, far over a -60 dB threshold). Enter on the focused Key button opened the menu with its first item focused. No page errors. Screenshots: scratchpad e1/walk-keymenu.png (the Key menu open over the track list) and e1/walk-playing.png. Nobody has listened.

The 2.7 dB on a mono instrument, proved (scratchpad e1/monoprobe.js, OfflineAudioContext in Chromium, 48 kHz):
- plain Web Audio, a 220 Hz sine into a StereoPanner at 0: -6.0206 dB RMS per channel when the panner gets the mono signal; -3.0103 dB when a GainNode with channelCount 2 (explicit, speakers) upmixes it first. The step is 3.0103 dB, the equal-power law (cos 45 degrees) that a StereoPanner applies to a mono input and not to a stereo one.
- the engine, a bass track (mono instrument) with the master's glue, saturator and limiter bypassed: no insert -4.2906 dB; a filter insert (mono out) -4.2904 dB; a comp at ratio 1, threshold 0 (worklet, two output channels, otherwise unity) -1.2803 dB: +3.0103 dB.
So the cause is the panner's mono law, not the comp. Every insert whose output is stereo (the four new units; I have not listed which existing ones are) does the same. Proposal posted on the channel; nothing changed.

Checks: system-editor-check exit 0 (142), fx-check exit 0 (124), processors-check exit 0 (92), faces-check exit 0 (2663), selfcheck exit 0 (549, D1's rows included), info-check exit 0 (263), browser-check exit 0 (56).

## 2026-12-10 11:11 EST (16:11 UTC): ruling 13, mono input at the four units; the device row's titles

Changed:
- `app/engine/processors.js`: the four units' AudioWorkletNode input is `channelCountMode: 'clamped-max'` (was 'explicit'), so a mono source reaches the processor as one channel (a stereo one as two, more than two clamped to two). Nothing else in the file.
- `app/engine/worklets/fx-processor.js`: when the main input has one channel, both output channels are multiplied by 1/sqrt(2) after the kernel. The kernels are unchanged.
- `app/ui/system-editor.js` (device row): after an insert control rebuilds the row, focus returns with preventScroll and the control's whole device box is scrolled into view (nearest).
- `tools/fx-check.js` section 8: two rows and two printed lines (below). `docs/manual/processors/processors.md`: one line each in Comp, Truepeak, Plate and Room.

Measured (fx-check section 8, Sequencer.render in Chromium, a mono bass track, master glue, saturator and limiter bypassed, level re the same track with no insert):
- worklet: unity comp (ratio 1, threshold 0) 0.000 dB (was +3.010 dB before, monoprobe.js at 11:0x EST); plate and room at mix 0: 0.000 dB; truepeak at ceiling 0: -0.376 dB (it limits the unscaled bass, then the 3 dB scale; the track's peaks sit about 3 dB under the ceiling at centre, said in the manual). L - R 0.
- fallback (page without worklets.js, so AudioWorkletNode cannot be built): comp +3.01, plate +3.01, room +3.01, truepeak +2.773 dB. Not fixed: the fallback is the older compressor, limiter and reverb, which themselves output stereo from a mono input (list below), and plain nodes cannot tell a mono input from a stereo one, so there is nothing to scale on. Printed by fx-check, not counted. The fallback runs only where AudioWorklet is missing (the Node checks; Chromium and Electron have it).
- The ducking figures did not move: -15.14 dB (pre) and -16.90 dB (post) re mid-beat, Self +0.01 and +0.08 dB.

Which units turn a mono signal stereo (scratchpad e1/mono2.js: a 220 Hz sine at 0.25 through the unit at its defaults, then a centred StereoPanner, against the unit's output folded to mono before the panner; 0 means the output stays mono). Changed none of the older ones:
- filter 0, saturator 0, eq3 0: mono stays mono.
- compressor +3.010, limiter +3.010: stereo copies of a mono input, the plain equal-power step.
- delay +2.924, reverb +3.228 (freeverb mode in the fallback page +3.382): stereo output, the step plus their own decorrelated wet part.
- chorus +1.807, widener +9.031, decorrelate +15.097: here the figure mixes the step with what folding a decorrelated or side-boosted pair to mono loses, so it is not the step alone.
- the four new units in the worklet path read +3.010 to +3.216 on this measure (the measure asks whether the output is stereo, which it still is) while their track level step is 0.000 (above).
So compressor and limiter (both in the master chain and as inserts) and delay, reverb, chorus, widener, decorrelate as inserts raise a mono track at centre by about 3 dB. This is for D1 and the coordinator; I changed nothing there.

Device row titles: with RC-303 plus comp, plate and room, every box's title row sits below its bar (bar 580-608 px, title 613-647 px) and nothing is scrolled vertically. The comp title missing from walk-keymenu.png was horizontal: the row had scrolled so that the focused Key button (right-aligned in its bar) was in view, which cut off the box's left part with the title. Fixed as above; after picking the kick in the Key menu, the comp box is 386-860 px inside the chain's 8-860 px, title at 394 px (screenshot e1/walk-afterkey.png).

Checks: fx-check exit 0 (126), processors-check exit 0 (92), system-editor-check exit 0 (142), selfcheck exit 0 (549), info-check exit 0 (263), browser-check exit 0 (56). fx-bench not rerun. Nobody has listened.

## 2026-12-10 12:06 EST (17:06 UTC): ruling 15, the master's optional true-peak stage

Design: `Processors.master` ends with a seventh unit, `tp` (type truepeak, its own spec copy with one more parameter, `on`, default false). Off: its input goes to its output through one GainNode at 1 (and makeProc's bypass path at 0), and no worklet is built. On (`set('on', true)`): a truepeak unit is built inside it (worklet, or the limiter fallback) and the through gain goes to 0. A document turns it on with `master: {tp: {on: true, ceiling: -0.3}}`; Song.build and the Host already apply doc.master entries as `master.tp.<param>`, so no line in host.js, songdoc.js or sequencer.js was needed for play, render and export. `latency` is a getter: the inner unit's while on, 0 while off.

Neutral when off:
- fx-bench identity, old (`scratchpad e1/processors.notp.js`: today's file without the stage) against current: master chain 0 of 192000 samples differ; every other unit 0 too (freeverb not comparable, as before). Exit 0, 16 checks.
- baseline mainA (bars 40-72, Host.render at 44.1 kHz, Math.random seeded, `scratchpad e1/ident.js`): before vs before 72 LSB (2.06 M of 5.43 M samples differ), after vs after 72 LSB, before vs after 71 LSB. The app's render is not bit-repeatable in Chromium (also with an unchunked Sequencer.render: 72/72/71 LSB), so this shows only that the difference is inside its own repeatability; the bit-exact statement rests on the unit-level identity above.
- selfcheck's schedule, render and saved-document rows did not move; only count pins did (lent): lines 166 (6 -> 7), 339 (the device list: devs.length === want.length + 1, master:tp present, message says so; the list of expected units itself unchanged), 449 and 453 (49 -> 50), 552 (52 -> 53, message too), 565 (49 -> 50), 634 (55 -> 56); processors-check line 269 (6 -> 7, "six" -> "seven").

Latency: 16 + round(lookahead x rate) - 1 + 8 samples: 95 at 48 kHz (fx-check: a click through the master with the stage off and on is 95 samples later; reported 95), 89 at 44.1 kHz. It delays the whole mix, so no compensation between tracks. Export: the length is unchanged (bars plus tail); the content moves 2 ms later, inside the tail. render.js's latency probe renders through the same master, so its sidecar includes it. A/B: Host's measureLatency measures a default master (stage off), so with the stage on the song is 95 samples (48 kHz) later than the reference: not fixed; one host.js line asked for on the channel.

V4 (`app/engine/song.js`, the GUIDANCE_V4 block, one setting and its comment): `tp: { on: true, ceiling: -0.3 }`. tools/render.js --page app --song v4 --sections mainA,mainB, then score.py (RECUT venv):
- before (stage off): mainA -9.143 LUFS, -0.263 dBTP; mainB -9.041 LUFS, +0.067 dBTP.
- after: mainA -9.148 LUFS, -0.492 dBTP; mainB -9.055 LUFS, -0.483 dBTP. Both under -0.3; loudness within 0.014 LU. Sample peaks -0.550 dBFS in all four (the limiter's clipper). Nobody has listened.

Interface: an Off/On button beside the master tp chip in the System Editor's device row (aria-pressed, labelled), calling host.setParam('master.tp.on'); the chip opens the truepeak face (the `on` switch is in the face's "more" drawer). Manual: processors.md Truepeak section, one sentence; guide.md line 53 (device row paragraph, MASTER chips), one sentence.

Checks rows: fx-check section 7 (off by default, nothing built; an older file loads, saves, parses and reloads without tp; on survives Project serialize, parse and load; master:tp is a truepeak device) and section 8 (V4's limiter settings, a 12 kHz sine at 45 degrees: +0.469 dBTP with the stage off, -1.195 dBTP with it on at -1, independent 16x meter; latency 95 = reported). system-editor-check: 3 rows for the button.

### 12:15 EST (17:15 UTC) Ruling 15: whole suite

RECUT_PYTHON=/root/.recut/venv/bin/python tools/run-checks.sh: exit 0. Every line 0 except drums-score (exit 1, its baseline 100/3) and fit-check (not run). selfcheck 558, fx-check 136, processors-check 92, export-check 66, presets-check 1909, faces-check 2665, system-editor-check 145, browser-check 56, views-check 188, info-check 263. The A/B alignment line in host.js went to D1 (ruling 18). Nobody has listened.

## 2026-12-10 19:04 EST (2026-12-11 00:04 UTC): ruling 19, the `bandwidth` unit (a new agent finishing it from the records)

Who writes this: a new agent started as E1 at 18:52 EST (23:52 UTC) on 10 December from this log, the channel, the coordinator's log (ruling 19, 12:27 EST) and R1's section 11.3. The earlier E1 stopped at 13:08 EST and left no log entry for ruling 19; its two channel messages (12:31 and 13:08 EST) are the record of the design. What follows separates what I found in the tree from what I did. Nobody has listened to this unit, and nothing has been compared with any other width processor.

Found in the tree when I started (23:52 UTC; read, and run: `node tools/fx-check.js --quick` exit 0, 141 rows). The coordinator's commit `c2a0452` (23:54 UTC) already holds my first edit of `processors.js`, so the fallback as I found it is the one in `1fc6000`:
- `app/engine/worklets/fx-processor.js`: the kernel `BandKernel` and the processor `rc-fx-bandwidth`, in the design of the 13:08 message: the side in three Linkwitz-Riley 4th-order bands times their widths, the mid through the crossovers' all-pass, LR8 bands of the mid times sqrt(amount) through 24 all-pass sections into the side, a high-pass on the side for monoBelow, rho meters per LR8 band over 300 ms. Parameters flat: xLow, xHigh, lowWidth, midWidth, highWidth, lowDecor, midDecor, highDecor, monoBelow.
- `app/engine/processors.js`: the spec, the worklet node, four presets (Spread the mids, Mono lows, Narrow highs, Wide pad), and a plain-node fallback that was still the first design (a subtractive split, the mid untouched), so it did not match the worklet.
- `app/ui/facedefs.js`: the face (`heroBandwidth`, groups low, mid, high, crossover) and its glyph; `app/ui/faces.js` (utility family); `app/ui/info.js` (the Info button's map names a "Bandwidth" heading the manual did not have: info-check's one failing row).
- `tools/fx-check.js` section 4b: 16 kernel rows, two rows in section 6.

The three rulings, and the choice on the first:
1. **The defaults row: the second choice.** The unit at its defaults is flat in magnitude and leaves the correlation unchanged; it is not a null against the input. Measured (fx-check 4b, 48 kHz): magnitude within 0.000 dB from 20 Hz to 20 kHz for a centred and a one-sided impulse (0.1 allowed); a left-only impulse leaves the right at 3.6e-16; the correlation of stereo pink noise moves by at most 0.001 in five bands; a mono input gives L = R exactly. Printed and not counted: the defaults against the input sample for sample are +0.47 dB re the input, that is, no null at all (the all-pass). The reason for the choice is the earlier E1's (channel, 13:08): the split that nulls has a high band only 0.6 dB down at 1 kHz with the crossover at 3 kHz. I did not re-measure that figure; the row "one band alone" shows the built design does separate (highWidth 0: 10-20 kHz rho 1.000, 20-300 Hz 0.740 against 0.740 in, 300 Hz-1 kHz 0.728 against 0.728).
2. **Mono sum within 0.2 dB at any setting.** L+R of the output is L+R of the defaults sample for sample (largest difference 4.5e-8) at three extreme settings, and, a new row, while widths, amounts and monoBelow are stepped every 50 ms; per band it is within 0.02 dB of the input's (48 kHz; 0.01 at 44.1 kHz).
3. **A mono input stays mono unless a decorrelate amount is above 0.** L = R exactly with widths 3 / 0 / 2 and monoBelow 200; highDecor 0.3 gives a largest L - R of 0.2. In Chromium with a one-channel source, the same (rows below).
- **No latency.** Reported 0; an impulse at sample 700 starts coming out at sample 700 at the defaults, with every amount at 1 and with the crossovers at their ends (kernel), and at 1000 for 1000 in Chromium, worklet and fallback. The crossovers' all-pass delays the low end by its group delay; that is phase, not a reported latency, and I did not measure it.

R1's check (mono pink noise, midDecor 0.5 alone, FFT bands, 48 kHz): rho 300 Hz-1 kHz 0.391 (under 0.5 asked), 3-10 kHz 0.982 (1.00 within 0.02 asked), mono sum within 0.006 dB (0.2 asked); also 1-3 kHz 0.398, 20-300 Hz 0.992, stereo level of the mid band +1.58 dB. At 44.1 kHz: 0.387, 0.982, 0.004 dB. R1's fourth item, a null to -90 dB at the defaults, is the row replaced under ruling 1.

What I did:
- `app/engine/processors.js`, `bandFallback` only: rebuilt to the worklet's design (LR4 side bands with the all-pass of xHigh on the low band, the mid through all-passes at xLow and xHigh, the LR8 decorrelation bands taken after that all-pass). Two more fixes found by the new Chromium row: the options given to `create()` are now set exactly from the first sample (they glided from the defaults over 15 ms, which the worklet path does not do: the first comparison read -17 and -3 dB re the input peak with decorrelation or moved crossovers); monoBelow turns on above 20.5 Hz as the kernel's high-pass does (it was above 0). After: the fallback against the worklet on the same stereo noise, largest sample difference -106.6 dB (defaults), -98.1 dB (midDecor 0.5), -99.4 dB (every control moved) re the input peak. Not matched, and said in the comment and the manual: no rho meters; a later control change glides over 15 ms where the worklet ramps over one block, and a crossover glides where the worklet steps; a mono source is not lowered by 3 dB (measured -0.001 dB against the worklet's -3.011: plain nodes cannot tell a mono input from a stereo one).
- `app/engine/worklets/fx-processor.js`: the header comment only (the processor and its meter message were not listed). The kernel is unchanged.
- `tools/fx-check.js`: 34 more rows than the tree had (141 to 146 with `--quick`, 161 to 175 in full). Section 4b per rate: the defaults row now also checks the silent side of a one-sided impulse (its second half was an expression that always gave 0), the moving-controls row, the no-latency row, one printed line. Section 7g, three rows on the fake context: `Host.addInsert(bass, 'bandwidth')` gives the device `track:bass:bandwidth`; the path `bass.bandwidth.midDecor` sets the unit and is stored on the insert; Project serialize, parse and load brings it back. Section 8, seven rows in headless Chromium: the worklet's output is the kernel's on the same noise at three settings (largest difference 6.0e-8); a one-channel source stays mono and becomes stereo with an amount; ruling 13 holds (-3.011 dB a side); no latency; the rho meters reach `proc.node.rho` (mono noise, midDecor 0.5: 0.970 / 0.395 / 0.997, 1/3 expected in the mid band); the fallback against the worklet within -80 dB (measured -98.1); the fallback's mono, impulse, latency and null meters.
- `tools/faces-check.js`: `bandwidth` added to the list of types it draws (the count pin 58 to 59 in that list; the definitions pin was already 59). 2665 to 2706 rows. This file was lent to E1 for count pins before; I did not ask again for this line, and say so.
- `docs/manual/processors/processors.md`: a Bandwidth section (controls, how it is made, the three rulings and the choice, R1's figures, the face, paths, presets, the fallback); the opening paragraph and the notes say five units; one stale note corrected (+ Insert exists since ruling 12).

Walk in headless Chromium (script: scratchpad e1/walk.js; `tools/serve.js` on port 8137, `/app/?demo=1`, Start audio clicked): `host.addInsert('kick', 'bandwidth')`, midDecor 0.5, highWidth 0.6, monoBelow 120 by path, the face opened with `Windows.open`, Play. Engine worklet, latency 0, no page errors; `node.rho` every 500 ms for 4 s: low 1.00, mid 0.39 to 0.49, high 0.89 to 0.98. On the pad track the meters stayed null for the first 4 s (the pad does not play in the intro). Screenshot e1/bandwidth-face.png: bars, crossover lines, the three meter dots and the nine knobs are drawn; the band labels under the bars ("low 1", "mid 0.4", "high 0.91") are faint against the bar fill and hard to read. Not changed (`facedefs.js`).

The high band reading 0.89 to 0.98 with only midDecor up is the LR8 skirt of the mid band's decorrelated copy above 3 kHz, where a kick has little of its own; on pink noise the same setting reads 0.982 from 3 to 10 kHz.

CPU (fx-check, the kernel alone in Node, 48 kHz, shared machine): 49 to 65 microseconds per 128-frame block, 1.8 to 2.4 percent of one core per instance, about the plate's. 16 of its biquads are the meters' output bands, which run whether or not a face is open. Not optimised.

Checks, each run directly, 18:5x to 19:03 EST: `node tools/fx-check.js` exit 0 (175); `RECUT_PYTHON=/root/.recut/venv/bin/python bash tools/run-checks.sh --fast` exit 0, every line 0 except drums-score at its baseline (exit 1, 100 pass, 3 fail): selfcheck 565, fx-check (quick) 146, faces-check 2706, info-check 266 (was exit 1, one row), presets-check 1909, processors-check 92, system-editor-check 145, views-check 188 and the rest as listed in the hand-back. Not run: the checks `--fast` leaves out (browser-check, export-check, importer-check, pages-audio, site, themes-browser), fit-check, fx-bench.

Not done: the unit is in no song (R1 places it in V4; `song.js` is R1's). The fallback's three differences above. The face's labels. No automation row for a crossover sweep (a stepped crossover in the worklet is not checked for clicks). Nobody has listened.
