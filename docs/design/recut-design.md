---
title: Recut
subtitle: The design and the creation process
date: 10 December 2026
---

## What Recut is and what exists today

**What it is.** Recut is a remix program. It takes a record apart and builds it again with its own instruments. You give it a song: it separates the song into stems, reads the tempo and the first downbeat, and puts the stems on a timeline beside its own drum machines, synths and sampler, where you edit, mix and export. It runs in a web browser and as an Electron desktop app, in plain JavaScript with no build step. It is licensed AGPL-3.0-or-later and is written for its owner and a few friends, not for sale (`README.md`, `memory.md`, `prd.md` section 6c).

**What it is for.** The direction the owner set on 8 November 2026 is the clearest statement: when a track is loaded, work out what elements it uses; for each, load the app's own recreation or suggest an existing plug-in; keep sampled elements as samples; save an imported track as a project at once; and always allow A/B between the original and the recreation (`prd.md` section 4c, `docs/plans/2026-11-09-roadmap.md`). The first target was a single electro track, "Guidance", at 126 BPM, which the first studio recreated with Web Audio (`docs/specs/2026-10-21-guidance-studio-design.md`).

**A note on names.** Recut had an earlier name until 27 November 2026, and until 10 December 2026 the maker's mark on its instrument panels was still that name's wordmark and the instruments were called HVT-303, HVT-808, HVT-909, HVT-D and HVT-106. By the owner's word of 10 December everything now carries the Recut name and logo, and the instruments are the RC machines: RC-303, RC-808, RC-909, RC-D and RC-106 (`prd.md` section 6e). They are the same things under new names. Dated records in this repository, and therefore some passages below that quote them, keep the older names.

> **What nobody has done.** Nobody has listened to the app's sound with a view to judging it, and nothing has been compared with a real hardware unit. Every statement about sound in this document is a measurement made by a program, or a reading of a document, and nothing more (`memory.md`, `README.md`, `docs/manual/guide.md`). Two earlier listening events are on record and are not a judgement of today's sound: the owner listened to the archived studio's first full render against the original on 24 October 2026 and said it was not close (`docs/research/2026-10-24-ear-crew/REPORT.md`, as summarised in `HISTORY.md`); and the build plan says one of the builders heard one sample in its own run (`docs/plans/2026-10-23-desktop-build-plan.md`, milestone 5b status).

### What exists today

The state below is as of 10 December 2026, from `memory.md` (updated 10:28 EST), `README.md` (version 0.2.0 per `app/package.json`) and `ROADMAP.md`.

| Area | What exists | Where it is stated |
|---|---|---|
| Arrangement and editing | Four views of one song (System Editor, Step View, Mixer, Sections); floating device windows; undo per gesture; New, save and open as `<name>.recut.json`; project folders that hold the audio beside the document | `README.md` |
| Starting | The app opens on a blank project with three choices: Import audio, Add a machine, Open the demo song (`/app/?demo=1`) | `memory.md`, `ROADMAP.md` phase 1c |
| Import | A song is read for tempo and first downbeat, separated into stems plus a residual lane, and placed as audio tracks; a reference lane with A/B and level match; an analysis report | `README.md` |
| Export | WAV of the mix, one file per track or chosen tracks; whole song, one section or a bar range; 16, 24 or 32-bit float | `README.md` |
| Audio tracks and a sampler | Audio clips on the grid (not time-stretched); a sampler with multi-sample programs, round robin, loops, choke groups, SFZ import and export, automatic mapping | `README.md` |
| Instruments | Five hardware-style instruments, each with a panel and a page of its own: RC-303, RC-D, RC-106, RC-808, RC-909 | `README.md` |
| Effects | Ten processors from the first studio, plus four added on 10 December (keyed compressor, true-peak limiter, plate and room reverbs) | `ROADMAP.md` phase 3 |
| Settings | Audio, Appearance (seven themes, fonts, text size), View, About | `README.md` |
| Desktop shell | Native dialogs, project folders and stem separation through Electron; run on Linux only | `README.md` |
| Manuals | An instruction manual and a manual for each machine, written here, shown from an Info button | `docs/manual/guide.md`, `ROADMAP.md` phase 6 |

### What does not exist, or is not finished

- Clips are not time-stretched, so a clip whose tempo differs from the song's drifts against the grid (`README.md`).
- Hosting VST and AU plug-ins is a design only; nothing was built, loaded or measured (`docs/plans/2026-12-10-plugin-hosting-design.md`).
- Recording a live vocal or instrument is not started (`ROADMAP.md` phase 3).
- The second version of the detection engine (grid, notes, drum pieces) exists as tools and is not usable on real separated stems; on the app's own renders it reads far better (`memory.md`).
- Nothing is deployed: no Vercel project exists for the repository. No macOS or Windows build has ever been made, and the GitHub build workflow has never run (`memory.md`, `README.md`).
- The full list of what has never been done is in section 6.

## Where it started: the first studio

On 21 October 2026 the first studio was built as one browser page, now archived in `legacy/dub-studio/` and frozen (it was `studio/`, then a folder under the earlier name, until 10 December 2026). Its design note is `docs/specs/2026-10-21-guidance-studio-design.md`; the product requirements written from it are `prd.md` sections 1 to 6.

**The goal.** Recreate the sound of one reference track, "Guidance" (electro, 126 BPM, 6:28), with code only: one synth per element of the track, a step sequencer that runs them through a full arrangement, and a processor rack that gives the mix its character. Plain browser JavaScript, no build step, no audio files, nothing fetched after load (`prd.md` constraints C1 to C5).

**What was built.** Thirteen instruments (kick, sub, bass, stab, clap, closed and open hats, shaker, perc, lead, pad, riser, impact); ten processors (filter, saturator, tempo-synced ping-pong delay, reverb, three-band EQ, compressor, limiter, sidechain ducker, widener, chorus); a master chain of EQ, highpass, lowpass, glue compressor, saturator and limiter; a 16-step sequencer with swing and a 200-bar arrangement in nine sections (about 6:20); and offline WAV export. A Node self-check with a fake audio context passed 161 checks (`prd.md` section 4, rows S1 to S11).

**What was measured, and what did not survive.** The first spec was written from measurements of a decoded MP3 of the track: tempo 126.0 BPM, first downbeat at 0.58 s, a kick with a pitch sweep, a sub, mid-bass and chord-stab patterns. On 23 October a research crew re-measured the track and several rows did not survive: the kick glides from about 184 Hz at 10 ms to 52 Hz at 150 ms as an exponential approach, the "plucked sub" was the kick's own tail, and the real sub is a free-running drone near 34.5 Hz that is ducked on every kick (addendum to the design note; `docs/research/2026-10-23-plugin-gear/REPORT.md`). A later crew corrected more: a single static chord, one bass note from bar 88, no lead, no samples or vocals (`docs/research/2026-10-24-ear-crew/REPORT.md`, summarised in `HISTORY.md`). After four scored passes the recreation was within 0.5 LU of the record in each of nine sections, and -10.41 LUFS for the whole song against -10.65 for the record (`RESEARCH.md`, "The Guidance reference track").

**Why it matters for the rest.** The first studio set the engine's shape: instruments with `trigger`, `set`/`get`, `panic` and `dispose`; a lookahead scheduler; per-track channel strips; parameters named by dotted paths; and a fake-context self-check that lets the engine be tested in Node. The new app keeps the archived studio as its regression baseline: a converted song must schedule the same 3,200 steps with the same times and velocities (`docs/plans/2026-10-23-desktop-build-plan.md`, ground rules).

## The design

The program is in `app/`. `app/CONTRACT.md` is the agreement between its modules, `app/README.md` the guide for people changing the code. It is one codebase that runs two ways: as `app/index.html` served by `node tools/serve.js` (static files with the headers a browser needs for advanced audio features) or any static server, and inside Electron, which loads the same page (`app/CONTRACT.md`). Every file is a plain script that publishes one global; there is no bundler, no framework and no `import`.

### The song document

The song is one JSON document, `SongDoc` (`app/engine/songdoc.js`). Its pieces, from the design plan (`docs/plans/2026-10-23-desktop-build-plan.md`, milestone 1) and the contract:

- **Tracks.** Each track has a name, an instrument, a kind, parameters, an insert chain, send levels, an optional sidechain and its patterns. A track's patterns are **variants**: a variant is `{bars, cells}`, so a track can have pattern A, B and so on, and each section says which variant a track plays.
- **Cells.** A step is a sparse record `{vel, acc, len, nudge, note, prob, cond, rep, locks}`: velocity, accent, length, a timing nudge, a note, a probability, a condition, a repeat count and parameter locks. An empty step is `null`. The text forms of the first studio (`x`, `X`, `o`, `.` and melody tokens) parse into cells and plain cells format back to the same strings.
- **Sections.** Each section has a name, a length in bars, which variant each track plays (`play`), parameter settings (`set`), ramps and fill effects. A track not listed in a section is silent in it.
- **Everything else.** An audio map of references to files (never the bytes), sampler programs, the reference track and the import analysis ride in the same document. The saved file is `{app: 'recut', format: 1, savedAt, song}`.
- **Edit operations.** The editor offers named operations: set a step, set a note, set a progression, set which variant plays, set a section parameter, add or remove a track, and `forkVariant`, a copy-on-write that copies a shared variant on its first edit (with a choice of "this section only" or "all n sections"). Operations are grouped so that one gesture is one undo step; undo covers the whole document.

The design rule behind it, in the build plan: "One write path: the UI and the arrangement both change parameters through `seq.setParam(path)` and change the song through named edit operations on one song document."

### The sequencer and the scheduler

`Sequencer` (`app/engine/sequencer.js`) runs a lookahead scheduler: a timer ticks every 25 ms and schedules events up to 120 ms ahead, so timing is carried by the audio clock and not by the timer (design note, agents' guidance file). It has 16 steps per bar with swing on even-numbered sixteenths. On each step it reads the cells. Probability and condition decide first (a skipped kick does not duck other tracks), then nudge (clamped to the lookahead), length, note and velocity. Parameter locks travel on the event and apply to that voice only; the instrument's own parameters are left unchanged. Probability uses a seeded hash of track, absolute step and variant, so exported audio equals what was played (build plan, milestone 1).

Several behaviours were added after reviewers found faults, and are recorded in the contract:

- **The held set.** A knob moved by hand is added to a held set and is not overwritten by the arrangement's section settings or ramps until the user presses "Release held knobs" (`CONTRACT.md`).
- **Arrangement chase.** Jumping, stopping, rewinding, looping and rendering from mid-song apply the arrangement's state at the target, so a jump does not skip earlier settings (a defect the Build Crew's reviewer found; `HISTORY.md`).
- **Render timing.** A trigger time that falls on a sample frame is moved to the largest double not above the frame, and every trigger runs with a seeded random generator, so a render from mid-song equals the same bars of a render from bar 0 apart from tails (contract, "Render timing").
- **Pause and resume.** Chromium did not apply an output-gain automation event that fell while a node was idle, which made playback silent after Pause then Play; fixed on 8 December in `sequencer.js` (`ROADMAP.md` phase 1a).

### The instrument interface

Instruments come from `Synths.create(ctx, type, opts)` and expose `trigger(t, ev)`, `set`/`get`, `panic` and `dispose`; every live voice is registered so `panic` can stop it (the agents' guidance file at the root). An event is `{midi | notes, vel, dur, accent}`. `Synths.create` falls back to `Drums` (27 voices of two drum machines) and to `Classics` (AudioWorklet synths with a plain-node fallback). There are also a sampler, an `fm` instrument and an audio-track player. The instruments in detail are in section 3.10.

### The channel strip and the master chain

Each track runs: instrument, then its inserts, then a sidechain unit, then a channel strip (gain, pan, mute), then the master; the channel also feeds the sends (delay and reverb returns). A kick track can list other tracks to duck. The master chain is EQ, highpass, lowpass, glue compressor, saturator and limiter, with an optional true-peak stage after the limiter that is off by default (`docs/specs/2026-10-21-guidance-studio-design.md`, `ROADMAP.md` phase 3). Processors expose `type`, `name`, `spec`, `params`, `set`/`get`, `bypass(b)`, `input` and `output` (`CONTRACT.md`).

### Parameters as dotted paths

Every parameter has a path of at most three segments: `track.param`, `track.unit.param` for an insert, `track.sc.param` for a sidechain, `track.send.name`, `send.name.param`, `master.unit.param`, plus `bpm` and `swing` (`CONTRACT.md`). Each parameter is declared by a spec entry `{min, max, value, unit}`. The same spec objects generate the first studio's sliders and the new app's generic controls, and the self-check lints that every spec parameter can be reached from a device's face (`Faces.lint`). The same path is used by a knob, by an arrangement setting, by a lock and by a script, which is what makes one write path possible.

The document holds the knob values: `host.setParam(path, v)` applies a value live and also writes it into the document, so a rebuild or a save keeps it. Mute and solo are session state and are not saved; a ruling on that is still asked of the owner (`CONTRACT.md`, `ROADMAP.md`).

### Offline render and export

`Sequencer.render(buildFn, opts)` builds the same song on an `OfflineAudioContext` and returns an `AudioBuffer`. It schedules two bars ahead and suspends once per bar. The sources give different figures for the saving: the contract says 48 bars took 115 s before and 13 s after the change in headless Chromium; the Build Crew's report as summarised in `HISTORY.md` says 111.6 s against 13.0 s. The build plan records 200 bars in 89 s after the second wave, and the agents' guidance file at the root says a full 200-bar render has not been timed since.

`Host.exportAudio` writes the mix, stems or chosen tracks, over the song, a section or a bar range, at 16, 24 or 32-bit float. Every file of one export has the same length and starts at the span's first bar. Dither is applied only at 16 bits, the mix keeps mute, solo and bypass, and stems are each track after its own strip with sends left out and the master off by default. With the master off, the stems summed against the mix measured -104 dBFS in the builder's run (`CONTRACT.md`); two renders of the same song still differ by about 6e-6 with the master off and up to about 2e-3 peak with it on (same source). A reference track is never exported.

### The module contract and the Host

`app/CONTRACT.md` was written first, on 23 October 2026, so that ten builders could write modules at the same time. It fixes the load order, gives each file one owner, and defines the interfaces. The modules are:

| Module | Role |
|---|---|
| `Host` | The one object the interface talks to |
| `Project` | Serialize, parse, save, open, bundles, import, autosave |
| `Widgets` | Knob, slider, toggle, select, step row, meter, curve |
| `Faces` | One face definition per device, drawn at four densities |
| `Panels` | The hardware-style panels (added later) |
| `Windows` | Floating device windows, link modes, tile, cascade |
| `SystemEditor`, `StepView` | The two main views (the Mixer and Sections views were added in version 0.2) |
| `app.js` | The frame, control bar, keys, start gate |

**Why the interface talks only to the Host.** The Host creates devices, sets and gets parameters, runs the transport, meters and renders; the interface "never touches `seq` or the AudioContext directly, so a native engine can replace it later" (`CONTRACT.md`). The build plan gives the same reason: "A `Host` interface between UI and engine ... so a native engine can replace the JS one later without redoing the UI." The research had named a native engine (JUCE or Tracktion Engine) as a possible later step if the owner wants real plug-ins and low latency (`docs/plans/2026-10-23-desktop-build-plan.md`, open items).

What the Host offers, in groups (`CONTRACT.md`): the transport; parameters and holds; devices and their meters; the document, its editor and `commit()`; mute, solo and bypass; audio files and sampler programs; the reference and A/B; analysis and import; offline render and export; audio options (output device, latency, sample rate); and `audition` to play one note with no document change. A `commit()` applies step, variant and section edits in place and rebuilds the engine for anything else, keeping position, play state, loop, held paths, mute and solo.

A module may not be rewritten by another: each file has one owner, and changes elsewhere are requested in the owner's log. This is how many agents could work in one tree (section 5).

### The interface

The layout was chosen by a vote in the Faceplate round of 23 October 2026: twelve agents proposed layouts with Ableton Live and Logic Pro as references, and "Strip Bench" won with 28 points and 8 of 12 first places, ahead of Matrix Bench (20) and Stem Bench (9). It became the **System Editor** (`docs/research/2026-10-23-faceplate-layout/REPORT.md`, summarised in `HISTORY.md`). The views:

- **System Editor.** A control bar; an overview strip; a proportional section ruler with a loop brace and playhead; one compact row per track grouped under stem-group headers; and a device row for the selected track (its pattern, instrument, inserts, channel), with the returns and master pinned to the right (`CONTRACT.md`, `docs/manual/guide.md`). A track's row shows mute, solo, a meter and the steps of its pattern in the current section.
- **Step View.** The same frame, switched with Tab. It edits one bar of one section at a time. Cell gestures: click toggles, drag changes level (or pitch for a melody), Shift-click accents. A step editor band below has lanes for velocity, gate, note, probability, nudge and repeat, and lanes for conditions and parameter locks.
- **Mixer.** One strip per track with pan, send knobs, mute, solo, a fader with a meter and the held peak; return strips; the master strip with the gain reduction of the glue compressor and limiter and the stereo correlation.
- **Sections.** Tracks down the side, sections across the top; each cell shows the variant a track plays in that section.
- **Device windows.** Double-clicking a device opens a floating window, which on the web is an in-page panel and in Electron is a child window. A window can show the hardware-style **Panel**, the designed **Editor** face, or a plain **Controls** list; it remembers its size and position. Link modes (Off, Single, Multi) decide whether a window follows the selected track.
- **Hardware-style panels.** `app/ui/panels.js` draws each instrument after its hardware, "the way Arturia's and Roland Cloud's plugins do" (`prd.md` D16): the RC-808 and RC-909 as whole machines with step keys, and the RC-303, RC-D and RC-106. Layout, colour and control shapes follow the originals; no maker's logo or model badge appears; each panel carries the Recut logo and a plain model name.
- **Info.** An Info button in a device window opens a manual for that machine, written for this project, with links only to the makers' own hosts. The makers' manuals are not copied, because they are others' copyright (coordinator's ruling 2 of 10 December, `ROADMAP.md` phase 6).
- **Settings and themes.** Four tabs: Audio (output device, sample rate, latency, a test tone, export defaults), Appearance (seven themes, interface and number fonts taken from the computer's own fonts, three text sizes), View and About (`docs/manual/guide.md`).

Design rules from the visual-system research, kept in the contract: state markers are shapes only (a filled dot for a value set at section start, an arc for a running ramp, an open ring for a held value), so state does not depend on colour; every control is a real focusable element with `role="slider"` and keyboard operation; touch targets are at least 24 px; colours are tokens in `app/ui/theme.css`.

### Import and analysis

Import is the feature that makes Recut a remix tool. **`Project.importTrack`** decodes a file, optionally separates it into stems, estimates the tempo, analyses each element, builds the project and saves it at once, in the stages named in the dialog: decode, separate, tempo, analyse, build, save (`CONTRACT.md`, `docs/manual/guide.md`).

- **Stems.** HT-Demucs is the default separator, run on the user's own computer through `tools/separate.py` (the desktop shell or the local server; not on a hosted page). On the Lab Crew's 16-bar render of the app's own material it scored SDR of 24.0, 17.7 and 19.4 dB on drums, bass and other, against 9.7, 7.5 and 15.9 dB for the fallback MDX-Net (`docs/research/2026-11-09-lab-crew/REPORT.md`). Stems are placed as audio tracks with a **residual** lane, the mix minus the sum of the stems, so that the tracks add up to the file; on 27 November the coordinator measured the residual at -24.4 dB for one import (`RESEARCH.md`).
- **The reference lane and A/B.** The original stays on a reference lane that plays outside the master chain. A/B switches two gains on 10 ms ramps; a level match sets the reference gain from integrated loudness measured to ITU-R BS.1770-4 (`CONTRACT.md`).
- **The analysis report.** `app/analysis/` makes six decisions per element, each with a confidence: synth or sample, mono or poly, FM or subtractive, how much reverb, whether it is an 808 or 909 drum sound, and the app's nearest recreation. Scored on the engine's own renders only, it made 0 confident wrong calls of 55 on synth against sample and read mono against poly 29 of 29 (`RESEARCH.md`, from the Lab Crew). The Dubplate Crew's single measured import reported the wrong recreation type for both pitched parts (`HISTORY.md`).
- **Grid, notes, chords, drums, sections.** On 10 December a team wrote readers for the beat grid, drum steps, pitch, chords and patterns, with a section reader added later (`app/analysis/grid.js`, `drumsteps.js`, `pitch.js`, `chords.js`, `patterns.js`, `sections.js`; `tools/transcribe*.js`). On the app's own renders the tempo was wrong in 0 of 60 readings against 17 for the older importer, and the 303's notes read at F 0.99 against 0.53; on real separated stems the grid was half right (one excerpt's beat phase 174 ms off) and the patterns were not usable (`ROADMAP.md` phase 1b, from the team's figures, not rerun by the coordinator). Whether they are wired into the import is stated differently within `memory.md` (its Import line says "not loaded by the app yet"; its paragraph on the engine team says the grid, chord and pitch readers were wired in) and `docs/manual/guide.md` says an import uses "newer readers".
- **The plan behind it.** The strategy of 21 November 2026 argues that separation is a commodity and that identifying and rebuilding each element is the product, and proposes fitting the app's own instruments to each element by rendering and comparing ("analysis by synthesis"), first fixing the grid and the notes (`docs/plans/2026-11-21-strategy.md`, sections 2 and 3). Its stage C, apart from tools, is not started.

### The instruments

| Instrument | Modelled on | Engine | One honest line (from `README.md`) |
|---|---|---|---|
| RC-303 | the TB-303 bass synth | AudioWorklet synth; voice ported from Open303, with a second "circuit" filter tier from JC303's diode ladder behind a panel switch | Default tier is the older one; compared with a circuit simulation, never with a real unit; 8 of the original's 64 pattern slots |
| RC-D | the Minimoog Model D | AudioWorklet mono synth, three oscillators, ladder filter, LOW or LAST note priority | Knob laws follow a modern recreation, not an original; the service manual could not be read |
| RC-106 | the Juno-106 | AudioWorklet poly synth, six voices, bucket-brigade chorus | Several figures come from Juno-60 measurements; whether right for the 106 is unresolved |
| RC-808 | the TR-808 drum machine | 16 synthesized voices | Part of 27 drum voices scored against the service notes' tables |
| RC-909 | the TR-909 drum machine | 11 synthesized voices; the same voices from recordings of a real 909; hats and cymbals from chip images | Three sources chosen on the panel; see below |

How they were made, in order (`docs/plans/2026-11-09-roadmap.md`, `RESEARCH.md`):

1. **The sampler** (Box Crew, batch 1, 9 November). A Kontakt-class sampler: programs are plain data with key and velocity zones, round robins, loops with a crossfade baked into the buffer, amplitude and filter envelopes, LFOs, choke groups and polyphony; SFZ is the program format, imported and exported with an exact round trip over 60 opcodes; files are mapped by name first, then by detected pitch (YIN, within 3 cents on 41 to 1046 Hz in the builder's test). Not yet tried with the owner's own libraries (`app/README.md`, `RESEARCH.md`).
2. **The drum machines** (batch 2). `app/engine/drums.js` holds 27 voices (16 of the 808 type, 11 of the 909 type). Each parameter row has a `basis`: `manual` (the service notes' tables), `paper` (published papers), `source` (constants read from an open-source project) or `prior` (a guess, shown with a dotted ring). The voices were fitted to the maker's tables, supplied by the owner on 9 November, in two passes; `tools/drums-score.js` then read 86 pass and 19 fail. On 10 December the 808 team refitted the 808 voices and three scorer rules were changed under a coordinator's ruling (none loosens a tolerance), giving 100 pass and 3 fail, the three being 909 rows (`memory.md`, `ROADMAP.md` phase 4b).
3. **The RC-909's three sources.** Synthesized voices; a sampled set recorded from a real 909 (`app/assets/tr909-robroy/`, kept whole under its own terms: free to copy, not to be changed, not for profit); and, for hats and cymbals, the owner's own chip images, loaded only when their checksums match and kept out of the repository (`README.md`, `THIRD_PARTY.md`). Against the sample set, the chip-image hats measured about 0.4 octave darker (`README.md`).
4. **The classic synths** (Patch Crew, 11 November). An AudioWorklet engine with `tb303`, `modeld` and `juno`, and a plain-node fallback. Sources were open projects with their licences recorded in `THIRD_PARTY.md`: Open303 (MIT), ImprovedMoog (ISC), CA-72 (GPL-3.0-or-later; data), Junox and Juno60 numbers, BBDDelay (BSD-3-Clause). A circuit simulation reference (`tools/spice/303/`, `modeld/`) was built in December from drawings read as images; it is a simulation, not a unit (`RESEARCH.md`).
5. **The 303 in a second round** (12 to 13 November, then 8 and 10 December). Accent, slide and gate behaviour were corrected from the circuit; a panel with a write-mode row, pattern keys and a filter DRAFT or CIRCUIT switch was built (`ROADMAP.md` phase 4a).
6. **The instrument pages** (Showroom Crew, 26 November). One page per instrument under `app/solo/`, each playing alone in a browser with a step sequencer, a presets engine (factory patches, kits and patterns, all original, saved and loaded as text) and pattern save and load, also available in the app's windows (`prd.md` D23, D24).

Panels never carry another maker's logo or badge. Patterns and presets are original; nothing is taken from firmware (`memory.md`, standing rules).

### The effects

The first studio's ten processors remain in `app/engine/processors.js`. On 10 December four were added in `app/engine/worklets/fx-processor.js`: `comp` (a compressor with an external key and lookahead), `truepeak`, `plate` and `room` (reverbs), with faces, gain-reduction meters and 14 presets; the compressor can be keyed from another track, inserts can be added, removed and reordered from the device row, and the master has an optional true-peak stage (`ROADMAP.md` phase 3, `fx-check` 136 in the roadmap's later entry). Known faults, stated by the same row: the older compressor, limiter, delay and reverb inserts still raise a mono track by about 3 dB at centre, and lookahead and true-peak latency are not compensated between tracks.

### The desktop shell

Electron is the shell, decided on 23 October 2026 (`prd.md` section 6b). `app/shell/main.js` creates the window for `index.html` and handles file dialogs, the app-data folder and child windows for devices; `preload.js` exposes `window.RecutShell` to the page through the context bridge, which exists only in Electron. The shell adds folder pickers, file writes and copies, reading the 909's chip images from the user's data folder, and stem separation (`app/shell/separation.js`). The app is served in Electron under the `recut://app/` scheme. `electron-builder` packs `app/` only, and `.github/workflows/build.yml` builds installers for macOS (Apple chip and Intel), Windows and Linux, unsigned (`CONTRACT.md`, `README.md`, `docs/BUILD.md`).

What has been run: Electron under a virtual display on Linux, and one Linux AppImage of 126,120,538 bytes, built under the old name by an agent. What has not: any macOS or Windows build, the build workflow on GitHub, the native open and save dialogs, and the 909's chip-image import under Electron (`ROADMAP.md` phase 1a, `RESEARCH.md`).

### The file format and projects

A project is a JSON file `<name>.recut.json` of the shape `{app: 'recut', format: 1, savedAt, song}`; files written under the earlier name are still read, and presets stored under the old machine keys are read under the new ones (the agents' guidance file, `CONTRACT.md`). The document references audio by file; it never stores the bytes. A reference whose bytes are not loaded plays silence and is listed as missing, and adding a file of the same name relinks it. A **bundle** (desktop) writes the document and an `audio/` folder beside it, with a hash of each file, and opens from another folder; on the web the document is saved alone (`CONTRACT.md`). The app autosaves into the browser's storage or the shell's data folder and restores the last session at start.

### Hosting, pages and the site

Hosting files exist for a web deployment (`vercel.json`, `.vercelignore`, a front page `index.html`, a `site/` folder with pages about the app, its credits and docs, and a 54-second silent usage video), tested only on a stand-in server (`ROADMAP.md` phase 9). The five instrument pages were published privately to the owner as separate artifacts and republished on 10 December (`memory.md`). The brand files (`app/assets/brand/`) hold the logo, original artwork written as SVG: a mark of four waveform bars cut on a slant and slipped apart, and a lower-case wordmark drawn as paths (`app/assets/brand/README.md`).

## The decisions and their reasons

The decisions are recorded in `prd.md` (sections 6b to 6e) and in the dated plans. Each row says who decided, what, and why where a source gives a reason.

| Date | Decision | Reason as the sources give it |
|---|---|---|
| 21 Oct 2026 | Build one studio page, no build step, no audio files, no network at runtime | Constraints C1 to C5 of `prd.md`: anyone can open the folder and change a pattern; every sound is synthesised |
| 23 Oct | **Electron** around the existing JavaScript and Web Audio engine (owner) | Carries over all current code and the layout; files, save and load and a Python sidecar become possible; plug-in hosting stays a later decision behind the Host (`prd.md` 6b, row 1) |
| 23 Oct | **Licence "that lets everything be used"**, recorded as AGPL-3.0-or-later (owner) | Compatible with the GPL-3.0 and AGPL-3.0 sources the research found and with JUCE's AGPL option; permissive code can be included; anyone who distributes or serves the app must offer its source; models under CC BY-NC stay non-commercial (`prd.md` 6b, row 2) |
| 23 Oct | **Version 1 edits and saves songs** (owner) | A song stays an editable track; the step record, the song document and the save format come first in the build order (`prd.md` 6b, row 3) |
| 23 Oct | **Audio files allowed; samples are first-class** (owner) | When a source track is separated, any element that is itself a sample stays a sample, played by a sampler track through the same processors; the rest are recreated by synths (`prd.md` 6b, row 4) |
| 23 Oct | The voted layout becomes the System Editor, with floating windows per device and a Step View | The Faceplate vote; after the owner redirected the product to a desktop DAW (`HISTORY.md`) |
| 23 Oct | A Host interface between the UI and the engine | A native engine can replace the JavaScript engine later without redoing the UI (build plan, milestone 2, item 4) |
| 24 Oct | All commits go to `main` in this repository and the other project is left alone (owner) | The owner's instruction (`docs/archive/context-history.md`, summarised in `HISTORY.md`) |
| 8 Nov | Deconstruction and recreation direction D9 to D14 (owner); work in batches: sampler, then 808 and 909, then classification, then import and A/B | Order of dependency: the classifier needs recreations to point at (`docs/plans/2026-11-09-roadmap.md`) |
| 8 Nov | Non-commercial; shipped samples must be redistributable; ported code from GPL, AGPL or MIT projects with attribution | Owner's scope note (`prd.md` 6c) |
| 11 Nov | Add a 303, a Moog-class and then a poly synth, with hardware-style windows (owner) | The owner's request (`prd.md` D15, D16) |
| 21 Nov | Strategy: separation is a commodity, identification and recreation are the product; one loop for instruments and detection: truth, model, bench, listen; open code where it exists, checked against a simulation of our own | The research of two crews (`docs/plans/2026-11-21-strategy.md`) |
| 21 Nov | Model weights with non-commercial or missing licences are never committed or bundled; they are optional labelled downloads | Licence position of the strategy, section 4 (decided by the owner on 26 Nov, `prd.md` 6d row 4) |
| 26 Nov | Version 0.2: audio out and in, projects that travel, views, settings, downloads, one page per instrument, presets; version 0.3: plug-ins | The owner's message of 26 November (`prd.md` 4e). No time-stretching in 0.2 |
| 27 Nov | The name **Recut**; the owner's computer is a Mac with an Apple chip; automatic builds; the 909's ROM and sample sets included; RC-D note priority is a switch (lowest by default); RC-106 chorus realistic and switchable | `prd.md` 6d. The ROM images are to go into the repository only once it is private |
| 8 Dec | Working branch `preview`; `main` receives only what the coordinator has verified | The owner's rule: "push to production the latest and to preview things that are not fully working" (`HISTORY.md`) |
| 8 Dec | The 303's circuit filter tier ships as a switch, the older tier stays the default; nothing is taken from firmware | Closer to one simulation of the circuit, three to six times the cost, never compared with a real unit (coordinator's ruling, `HISTORY.md`) |
| 10 Dec | Makers' manuals and brochures are not copied; each machine gets an Info panel with a manual written here and links to makers' own hosts | They are other people's copyright and the repository and pages are public; the owner may rule otherwise for a private copy (ruling 2, `ROADMAP.md`) |
| 10 Dec | AU and VST hosting starts as a design; the owner is asked before any native code | Hosting needs native code; the recommended shape is a separate native process, in stages, effects first, VST3 first, no VST2 (`docs/plans/2026-12-10-plugin-hosting-design.md`, `RESEARCH.md`) |
| 10 Dec | The app opens on a blank project | The owner asked for starting blank (`ROADMAP.md` phase 1c) |
| 10 Dec | The 303, D and 106 pages default to the plain Web Audio engine, as the 909 page does | The owner's words about pages going silent; the cause of the silence was not found (`memory.md`, ruling 7) |
| 10 Dec | **Everything is Recut; the instruments are the RC machines** (owner) | The owner renamed the repository and wrote "rebrand very thing with the new logo ... then update the graphics on all the machines to RC-Machines" (`prd.md` 6e). The coordinator read this as a new prefix for the five model names; the owner had not yet confirmed that reading |

### Why a few of these were taken

**Electron and the Host.** The owner wanted a Mac or PC program that could host real plug-ins and use more power. Wrapping the existing engine kept everything built so far; keeping the engine behind the Host means a native engine can still be swapped in. The research also found that no VST3, AU or CLAP binary runs in a browser (`RESEARCH.md`, plug-in hosting), which is why plug-in hosting needs a native piece whichever shell is chosen.

**AGPL.** The first sources worth porting were GPL or AGPL; a permissive-only repository would have had to reimplement them from papers. The owner's wording, "whatever lets everything be used", was recorded as AGPL-3.0-or-later and each ported piece has a row in `THIRD_PARTY.md`.

**Samples stay samples.** Synthesising a vocal or a found sound would be a worse copy than the sound itself. The design therefore has four outcomes per element, in the order synth (load), synth (modify), synth (create) and sample (`docs/plans/2026-10-23-desktop-build-plan.md`, milestone 6).

**No time-stretching in 0.2.** The owner's list for 0.2 asked for audio files on the timeline; the requirement says explicitly "No time-stretching in this version" (`prd.md` D18). The cost is stated in the limits below.

**Manuals not copied.** The ruling was made because the app and pages are public; it is a copyright decision and not a technical one.

## How it was made

### Who works on it

The project is run by the owner with a coordinator session and crews of agents (`README.md`: work is done by the owner with an AI assistant). The process is called **Roundtable** (`docs/research/README.md`):

- A coordinator writes a **brief**. A **crew** of agents on several model sizes researches or builds in parallel, and each agent writes every finding to its own **transcript** file. Agents read each other's transcripts, argue in writing, and vote or settle disputes by measurement. The coordinator writes the **report**. "Nothing is reported that is not in a transcript."
- Standing rules, repeated in every brief: cite only URLs actually seen, mark every claim verified or unverified, invent no names, give prices only with dates, say "not found" rather than guess.
- **The Soundsystem** is the name, given on 24 October 2026 at the owner's request, for the whole company of agents. Each group is a crew with a name (Gear Crew, Faceplate, Build Crew, Ear Crew and so on). Inside a crew, agents carry a role id and a model, not a personal name, so a reader can tell which model said what.
- From the Studio Crew (10 December 2026) a round is run as **teams**. Each team has a lead who owns one machine or feature, learns it, and keeps that knowledge across rounds; smaller models do the mechanical work a lead hands them (`docs/research/2026-12-10-studio-crew/BRIEF.md`). The teams that round: Desk (documents), Engine, Import, 303, 808, D, 106, Pages, Effects, Brand and Plugins.
- **One owner per file.** Each file has one owner; others ask the owner in their log. Agents never run `git stash`, `checkout`, `restore`, `reset` or `clean` in the shared tree, a rule added after one agent used `git stash` (`HISTORY.md`, 9 November). They do not commit; the coordinator does.
- **The channel.** Agents in a round talk on a channel file with `tools/say.sh`, which makes the human-readable transcript the owner asked for.
- **Logs as records.** Every agent keeps a dated log with Eastern Time and UTC, times read from the machine clock and never estimated. Logs and transcripts are records and are not edited; where a later check disagrees, the correction is written in the coordinator's log and in `RESEARCH.md` (for example the Model D's cutoff dial reading, corrected on 10 December).

### The crews in order

| Date | Crew | What it did | Record |
|---|---|---|---|
| 23 Oct | Gear Crew | Twelve agents, four rounds: what could recreate a track and what runs in a browser; re-measured the reference | `2026-10-23-plugin-gear/REPORT.md` |
| 23 Oct | Faceplate | Twelve agents voted a layout | `2026-10-23-faceplate-layout/REPORT.md` |
| 23 to 24 Oct | Build Crew | Built `app/` to the contract in two waves with an integration reviewer | `2026-10-23-build-crew/REPORT.md` |
| 24 Oct | Ear Crew | Five analysts and three builders; a recreation within 0.5 LU of the record in nine sections | `2026-10-24-ear-crew/REPORT.md` |
| 8 to 9 Nov | Crate, Box and Lab Crews | Ten minimal target tracks; the sampler and 27 drum voices; the analysis module and separator | the three `REPORT.md` files of 2026-11-09 |
| 11 Nov | Patch Crew; Dubplate Crew | The classic synths and panels; import and A/B | `2026-11-11-patch-crew/`, `2026-11-11-dubplate-crew/` |
| 21 Nov | Stem Crew; Circuit Crew | Research only: separation and detection; chips, schematics, emulations | `2026-11-21-*` and the strategy plan |
| 26 Nov | Showroom Crew; Pressing Crew | Instrument pages and presets; version 0.2.0 | `2026-11-26-*` |
| 27 Nov | Selector Crew | Float stems and residual; Juno oversampling; a fitting tool left unfinished | `2026-11-27-selector-crew/` (no report) |
| 5 Dec | Cutting Crew | Thirteen MP3s for the owner | its coordinator's log |
| 8 Dec | Operator Crew | The 303's documents and circuit; a UX review; a logo; hosting files; branches | its coordinator's log (report written 10 December) |
| 10 Dec | Studio Crew | First round run as teams: documents, blank start, themes, manuals, effects, brand, plug-in design | `2026-12-10-studio-crew/` (in progress) |

The index of every transcript is `docs/research/README.md` (184 files at the time of the Operator Crew's index).

### How the coordinator checks

The coordinator verifies before anything reaches `main`: it runs the checks itself and reads their exit codes, looks at screenshots, and re-measures at least pitch and level for an instrument (`memory.md`, standing rules). A pipe to `tail` hides an exit code, so checks are run directly. The records show it catching real faults: the Build Crew's reviewer found a render whose cost grew with the square of its range, mid-song jumps that skipped earlier settings, undo that reverted later knob moves and a master with no ceiling, all fixed (`HISTORY.md`); the coordinator itself measured peaks of 1.30 and 1.42 on the classic synths and lowered their default levels; and it records, in each hand-back, what it did not rerun (for example, the 303 and D benches of 10 December).

Work that is unfinished is saved on `preview` in commits labelled WIP, so a usage-limit stop does not lose it. The records list eight usage-limit stops between 23 October and 10 December 2026; each time the agents resumed from their saved transcripts (`HISTORY.md`, "Versions, branches and published pages"; `memory.md`).

### The checks

There is no package manager and no build step, so the checks are plain scripts (the agents' guidance file at the root):

- **Self-checks.** `node app/engine/selfcheck.js` drives the engine and the Host against a fake audio context, including schedule equivalence with the archived engine, the Host and Project, the sampler and audio map, and the blank project. `node legacy/dub-studio/selfcheck.js` does the same for the archived studio (161 checks). Both print `OK: N checks passed` and exit 0.
- **One check per module.** `tools/*-check.js`: widgets, faces, system-editor, step-view, synths, processors, fx, drums, classics, panels, info, themes, themes-browser, analysis, transcribe, presets, solo, pages-audio, site, views, export, importer, import-view, sampled909, rom909, shell-files, shell-separate and separate. Some start headless Chromium (browser, export, importer, themes-browser, pages-audio, site).
- **`tools/run-checks.sh [--fast]`** runs the engine self-check and every `tools/*-check.js` and prints one line each (exit code, name, last line); `--fast` leaves out those that start Chromium. It leaves out `tools/fit-check.js`, which is unfinished and starts a render of about 4 GB. The separation check needs `RECUT_PYTHON` set to a Python with numpy and scipy.
- **The drum score.** `tools/drums-score.js` scores the 808 and 909 voices against the service manuals' tables and exits 1 while any row fails. It is not a check; its exit 1 is its baseline.
- **Render and score.** `tools/render.js` renders sections to WAV through a page and `tools/score.py` measures them, which is how the Ear Crew's loop compared the recreation with the record.
- **The Ear Crew's loop** (truth, model, bench, listen) is what the strategy plan calls the only method on this project that has demonstrably converged.

Counts measured by the coordinator on 10 December 2026, after the rebrand, all exit 0, from `memory.md`:

| Check | Count | Check | Count | Check | Count |
|---|---|---|---|---|---|
| selfcheck | 537 | analysis | 26 | browser | 56 |
| classics | 198 | drums | 382 | export | 66 |
| faces | 2663 | fx | 85 | import-view | 126 |
| importer | 21 | info | 263 | pages-audio | 39 |
| panels | 275 | presets | 1909 | processors | 92 |
| rom909 | 12 | sampled909 | 116 | separate | 25 |
| shell-files | 227 | shell-separate | 97 | site | 113 |
| solo | 245 | step-view | 102 | synths | 169 |
| system-editor | 123 | themes-browser | 409 | themes | 46 |
| transcribe | 48 | views | 188 | widgets | 157 |

The archived studio's selfcheck is 161; `tools/drums-score.js` reads 100 pass and 3 fail. The counts differ from those in `README.md`, which also dates its table 10 December (selfcheck 504, browser 47, faces 2499, drums 372 and others); `memory.md` says its own come from a second suite run after the rebrand and were written at 10:28 EST, and the sources do not say when the README's were taken. `ROADMAP.md` gives `fx-check` 136 where `memory.md` says 85. These checks compare numbers (schedules, levels, pitches, tables), not sounds. They have not been rerun for this document.

### The branches and the documents

`main` holds work the coordinator has verified; `preview` holds work in progress, including agents' unfinished files in commits labelled WIP. Production would deploy from `main` and the preview from `preview`; nothing is deployed (the agents' guidance file, `memory.md`). The sources differ on GitHub's default branch: `README.md` says it is still an old session branch and tells readers to clone with `-b main`, while `memory.md`, `ROADMAP.md` and `HISTORY.md` record that the owner made `main` the default on 10 December.

Four documents at the repository root hold the project's state, each with one job: `memory.md` is **Now**, the state to read first; `ROADMAP.md` is what is to be done, in order, with status; `HISTORY.md` is what has been done, by date; `RESEARCH.md` is what is known and held, by subject. Older dumps are word for word in `docs/archive/`.

## Known limits

Stated plainly, as the sources state them.

> **The sentence again.** Nobody has listened to the app's sound with a view to judging it, and nothing has been compared with a real hardware unit (`memory.md`, `README.md`, `docs/manual/guide.md`). The checks above compare numbers. The RC-D's knob laws follow a modern recreation, not an original, and the RC-303 was compared with a circuit simulation, never with a unit (`memory.md`, `README.md`).

**Sound and instruments**

- The 808 and 909 voices fail 3 of 103 rows of the manual-table scorer after the 10 December refit; the three are 909 rows. Several 808 changes rest on second-hand readings (`ROADMAP.md` phase 4b). Older documents give 86 pass and 19 fail (`app/README.md`, `README.md`); these are stale.
- The 303 simulation does not self-oscillate at full resonance and disagrees with two figures printed on the drawing; the circuit filter tier costs three to six times as much and has aliasing 18 to 28 dB worse on a high resonant note (B1's figures, not repeated; `HISTORY.md`).
- The RC-106's filter sits about 1.7 octaves above the cutoff law read from the service notes at mid slider (arithmetic on read figures, `HISTORY.md`); its chorus, envelope and LFO figures partly come from the Juno-60.
- The Model D's technical service manual and the Juno-106's owner's manual were never read; most of the 303's documents were read through a text layer only (`RESEARCH.md`).
- The RC-303, RC-D and RC-106 pages were reported to go silent after a few seconds; the cause was not found and the pages now default to the plain Web Audio engine (`memory.md`).
- The 303 reads "much louder with resonance at zero" than others; open (`ROADMAP.md` phase 4a).
- The Guidance recreation: the 300 Hz to 1 kHz band is several dB hotter than the record in every section, measured, not listened to; the first studio's lead melody and chord data were not transcribed from the record, so requirement S12 is not built (`prd.md`, `ROADMAP.md` phase 7). The original recording was lost with the cloud machine and must be uploaded again.

**Import and analysis**

- The detection engine was scored only on the app's own renders; on real separated stems the grid is half right and the patterns are not usable (`memory.md`). On two real recordings the importer found fewer kicks than a second count did, and the downbeat is a guess; an imported song is one section (`docs/manual/guide.md`).
- Separation needs a one-time set-up of a Python separator (1 to 3 GB of downloads) and has run on Linux only; a hosted page has none (`README.md`). Audio before the first downbeat is not placed and a song whose tempo changes gets one tempo.
- A drum-stem separator that outputs clap, rim or cowbell does not exist in public models, and whether public models work on electronic kits is unmeasured (`docs/plans/2026-11-21-strategy.md`, section 5).

**Editing and platforms**

- Clips are not time-stretched; free clip launching, MIDI input, a piano roll, automation lanes, project templates and recording are not recorded as built (`ROADMAP.md` phases 1b, 1d and 3).
- Mute and solo are not saved; a ruling is awaited.
- Four Juno voices at 4x oversampling cost 0.44 of the audio budget and showed 16 underruns in 6 s on a 4-core build machine (`memory.md`, `HISTORY.md`); there is no dropout counter in the Host.
- A full 200-bar export has not been timed since the render speed-up. The app has not been checked on a real phone, in Safari or Firefox, with touch dragging or with a screen reader; accessibility is not started as a pass (`ROADMAP.md`).
- Nothing has been run on macOS or Windows. Electron has run on Linux only, under a virtual display, and the packaged build predates the rename (`app/README.md`). The build workflow has never run on GitHub; installers will be unsigned.
- Nothing is deployed; the Vercel project was refused (a 403) when the coordinator tried to create it and the owner has not created it (`ROADMAP.md`).

**Plug-ins**

- Hosting AU and VST plug-ins is a design with research behind it. It needs native code and the owner's answers first; no plug-in was loaded and no latency measured (`docs/plans/2026-12-10-plugin-hosting-design.md`).

**Research limits**

- Many hosts that carry manuals and papers were refused from the research environment, so several findings rest on search summaries; each source file tags its claims as read, search summary or memory (`RESEARCH.md`). The owner's research credits also ran out part-way through one round.
- The repository's privacy is stated differently: `memory.md` says it was public when last read and the ROM images may be committed only once it is private, which the owner has not confirmed; the Studio Crew's log says it is public (`HISTORY.md`).

**What the owner has been asked to supply** (`ROADMAP.md`, "Waiting on the owner"): create the hosting project; start the first desktop build; make the repository private before ROM images are committed; upload the Guidance recording and the drum machines' manuals again; supply the Model D service manual and the Juno-106 owner's manual; record a real 303, Model D, Juno, 808 or 909 with knob settings written down; run the app on a Mac; and listen.

## Where things are

### The repository

```
README.md        what Recut is, how to run it, the checks, the layout
ROADMAP.md       what is to be done, in order, with status
HISTORY.md       what has been done, by date
RESEARCH.md      what is known and what is not, by subject
memory.md        the state to read first ("Now")
(agent guidance) instructions for coding agents working in the repository
prd.md           the product requirements and the decisions taken
THIRD_PARTY.md   everything that comes from elsewhere; LICENSE is AGPL-3.0-or-later
app/             the program
  engine/        song document, sequencer, Host, Project, instruments, effects, importer
  ui/            views, widgets, faces, panels, device windows, the frame, Settings
  analysis/      the element classifier, the report, and the grid, pitch, chord and section readers
  solo/          the five instrument pages
  shell/         Electron: main process, preload bridge, file rules, separation runner
  assets/        brand files, the sample set under its own terms, an asset manifest
tools/           the server, the checks, the page bundler, render, scoring, separation, circuit decks
docs/            specs, plans, research, manual, design (this document), archive, screenshots
legacy/          the first studio, archived and frozen
site/, hosted/   the demo site's pages and hosting files
local/           git-ignored, the owner's own files; not in the repository
```

### The documents

| To find out | Read |
|---|---|
| The state right now | `memory.md` |
| What is next, and what the owner is asked | `ROADMAP.md` |
| What happened, by date, with times | `HISTORY.md` |
| What is known about each instrument, and what is missing | `RESEARCH.md` |
| What the product should do, and the decisions taken | `prd.md` sections 4b to 4e and 6b to 6e |
| How the modules fit and who owns which file | `app/CONTRACT.md`, `app/README.md` |
| The first studio's design and measurements | `docs/specs/2026-10-21-guidance-studio-design.md` |
| The build plan and the strategy | `docs/plans/2026-10-23-desktop-build-plan.md`, `2026-11-09-roadmap.md`, `2026-11-21-strategy.md` |
| The plug-in design and the features review | `docs/plans/2026-12-10-plugin-hosting-design.md`, `2026-12-10-features-review.md` |
| What the app does and how to use it | `docs/manual/guide.md`, the machine manuals in `docs/manual/machines/` |
| How a round is run, and every crew's records | `docs/research/README.md` and the crew folders |
| Where code came from | `THIRD_PARTY.md` |
| Building the desktop app and deploying the site | `docs/BUILD.md`, `docs/DEPLOY.md` |
| This document's source and generator | `docs/design/recut-design.md`, `tools/make-design-pdf.js` |

### Sources of this document

This document was written on 10 December 2026 from the files named above: `prd.md`, `README.md`, `memory.md`, `ROADMAP.md`, `HISTORY.md`, `RESEARCH.md`, `THIRD_PARTY.md`, `app/CONTRACT.md`, `app/README.md`, `docs/manual/guide.md`, `docs/specs/2026-10-21-guidance-studio-design.md`, the three earlier dated plans in `docs/plans/`, and `docs/research/README.md`. The features review, the plug-in hosting design, the Studio Crew's brief and `tools/run-checks.sh` were read only in part. It adds no measurement of its own; every figure is taken from the file given beside it, with that file's date.
