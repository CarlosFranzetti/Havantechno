# Product requirements: Recut

Status: written from the code as it stands on `claude/song-synths-sequencer-processors-e79zyb`, 2026-10-23. Where a requirement describes what the code already does, it says so. Anything not built yet is in `ROADMAP.md` (the earlier list is `docs/archive/future.md`).

## 1. Purpose

The first studio (archived in `legacy/dub-studio/`, and called by the project's earlier name when it was made) is a Web Audio page that recreates a Guidance-style electro track (126 BPM, key B). It has one synth per element, a 16-step sequencer that runs a 200-bar arrangement, a processor rack, and WAV export.

## 2. Users

- **Producers and tinkerers** open `legacy/dub-studio/` to listen to the track, change any synth or processor parameter live, and export a section or the whole song.
- **Developers and coding agents** change the track's patterns in `legacy/dub-studio/song.js` or the processors in `legacy/dub-studio/processors.js` and reload. They need no toolchain.

## 3. Constraints

- **C1. No build step, no package manager, no audio files.** Plain JS globals loaded by `<script>` tags. Every sound is synthesised in the browser.
- **C2. No network at runtime.** The studio fetches nothing after load.
- **C3. Runs from a static HTTP server.** The README says to use `python3 -m http.server`.
- **C4. Silent until a gesture.** Audio starts only after the user presses Play.
- **C5. Never throws without an AudioContext.** Every instrument and processor is a no-op when the context is missing.

## 4. Studio requirements

| ID | Requirement | Status |
|----|-------------|--------|
| S1 | Thirteen instruments, one per element of the track: kick, sub, bass, stab, clap, closed and open hats, shaker, perc, lead, pad, riser, impact. | Built |
| S2 | Each instrument exposes `trigger`, `set`/`get`, `panic` and `dispose`, and every live voice can be stopped. | Built |
| S3 | A 16-step sequencer with swing, a lookahead scheduler (25 ms tick, 120 ms lookahead), pattern notation (`x`, `X`, `o`, `.`) and melody notation with sustain (`-`). | Built |
| S4 | A 200-bar arrangement across nine sections (intro, intro2, build, mainA, mainA2, break, breakEnd, mainB, outro), with per-section play maps, parameter sets and ramps. | Built |
| S5 | Ten processors: filter, saturator, delay (tempo-synced ping-pong), reverb, eq3, compressor, limiter, sidechain ducker, widener, chorus. | Built |
| S6 | A master chain of EQ, highpass, lowpass, glue compressor, saturator and limiter. | Built |
| S7 | Live tweaking of every track's level, pan, sends, duck depth and synth parameters, plus its insert processors, from the page. | Built |
| S8 | Mute and solo per track. | Built |
| S9 | Jump to a section, loop it, and play, pause, stop, rewind. | Built |
| S10 | Export the current section or the whole song as 16-bit PCM WAV, rendered offline. | Built |
| S11 | `node "legacy/dub-studio/selfcheck.js"` runs without a browser and passes its checks. | Built (161 checks pass) |
| S12 | The lead melody and the chord progression are transcribed from the reference track. | **Not built.** The current material is an inspired version |

## 4b. Direction set on 2026-10-23 (not built)

The owner set a longer-term direction for the studio. None of it is built; it is recorded here so the requirements and the research in `docs/research/` point the same way.

| ID | Requirement | Status |
|----|-------------|--------|
| D1 | Each device (instrument or processor) has its own panel and look, the way a DAW shows a different view per device, instead of identical slider lists. | Not built |
| D2 | The reference track lives in the studio as a modifiable track: every element as a separate stem with its own MIDI and parameters, all tweakable. | Not built |
| D3 | A remix pipeline: source song → stems → MIDI and parameter data → loaded into the studio → the song recreated with the existing synths and processors, with a modified one, or with a new one when nothing fits. | Not built |
| D4 | A researched gear list of plugins, instruments, effects and analysis tools that could achieve D3, with what can run in a browser. | In progress: Gear Crew round 1 done, round 2 running, see `docs/research/2026-10-23-plugin-gear/` |
| D6 | **Desktop platform.** The studio becomes a Mac or PC DAW (named Recut since 27 November 2026), not a browser-only page, so it can host real plugins and use more power. The browser studio stays as the archived first step. Platform choice (wrap the existing Web Audio code in a desktop shell, or go native) is open. | Direction set 2026-10-23, not built |
| D8 | **Samples as elements.** A source track's sample-based elements (vocals first) become sampler tracks sliced from the separated stems, editable per section and processed like any other track; the pipeline decides synth vs sample per element. | Direction set 2026-10-23, not built |
| D7 | **Views.** The voted layout is one view, named **System Editor**. A second view, **Step View**, shows the same shape but lets every step of every track's sequence be edited (hit, accent, note, per-step parameters). A Logic-like main window with **floating windows per device**, each with its own look, is the third element. | Direction set 2026-10-23, not built |
| D5 | A researched DAW layout, with Ableton Live and Logic Pro as references, chosen by group discussion and vote, with mockups. | Researched: Strip Bench chosen (8 of 12 first places). Report, discussion, vote and mockups in `docs/research/2026-10-23-faceplate-layout/`. Not built. |

## 5. Acceptance criteria

- `node "legacy/dub-studio/selfcheck.js"` exits 0 and prints `OK: N checks passed`.
- Opening `/legacy/dub-studio/` and pressing Play plays audio with no page errors, and jumping to `mainA` keeps it playing.
- Exported section and song WAV files open in an audio editor at the stated length and sample rate.

## 6. Out of scope

- Saving or loading songs, MIDI input, and plug-in formats.
- Any server-side component.

## 6b. Decisions taken on 2026-10-23

The owner answered the questions the research raised:

| # | Decision | Answer | What it rules in |
|---|----------|--------|------------------|
| 1 | Desktop shell | **Electron** around the existing JavaScript and Web Audio engine. | All current code and the Faceplate UI carry over; files, save/load and a Python sidecar. Plugin hosting stays a later decision behind a `Host` interface. |
| 2 | Repo licence | **Whatever lets everything be used.** Recorded as **AGPL-3.0-or-later**: it is compatible with the GPL-3.0 and AGPL-3.0 sources the research found (Surge XT, junox, webOBXD, Mz101, Dragonfly, ZL EQ, Essentia.js, openDAW) and with JUCE's AGPL option, and permissive code (MIT, BSD, Apache, ISC) can be included. Anyone who distributes the app or serves it over a network must offer its source. CC BY-NC models (madmom, LarsNet) remain non-commercial under their own terms regardless. | 
| 3 | Editing and saving | **Version 1 edits the song and saves it.** A song is saved under a name and stays an editable track in the DAW. Save/load is in scope from the first build. | The step record, the song document and the JSON save format come first in the build order. |
| 4 | Audio files | **Yes, and samples are a first-class element.** The owner's clarification: every source track provided is a different track; when it is separated into elements, any element that is itself a sample (vocal samples, found sounds, anything a synth should not imitate) stays a sample, played by a **sampler track** from the separated audio, and runs through the same processors as the synth tracks. The rest of the elements are recreated by synths. Files are loaded at runtime from the user's tracks; the repo itself ships no audio. | A `sampler` instrument (buffer or slice, start/end, pitch, gain, envelope, choke) joins the synth list; the load/modify/create rule gains a fourth outcome, **sample**; stems are sliced per section so each slice is editable like any step. |

## 7. Open questions

Raised by the research and waiting on the owner:

- **Desktop shell.** Decided: Electron (6b). Kept here for the record of the options: Electron or Tauri around the existing JavaScript and Web Audio engine (keeps all current code; plugin hosting needs a native bridge), or a native app (JUCE in C++, or Swift on Mac) with the engine rewritten. This decides almost everything else about plugin hosting.

- **Licence.** (Settled on 23 October 2026, section 6b: AGPL-3.0-or-later, `LICENSE`, `THIRD_PARTY.md`. The question as first written follows.) The repo has no LICENSE file. Several candidate engines are GPL or AGPL (webOBXD, junox, Dexed, Mz101, Dragonfly Reverb, openDAW). Without a decision, only MIT/BSD/Apache code and reimplementation from published algorithms are safe.
- **Offline or in-browser analysis.** Stem separation and transcription tools mostly run in Python. May the pipeline run offline and export a bundle (stems, MIDI, tempo/key/sections JSON) that the page imports?
- **Audio files.** The studio has none by design. A stems workflow needs them, at least for the source.
- **Hosting headers.** Browser-side separation and SharedArrayBuffer need COOP/COEP headers, which `python3 -m http.server` does not send.

Earlier:

- The studio's 300 Hz to 1 kHz band is several dB hotter than the reference in every section. This was measured, not listened to. Is the balance wanted as it is?

## 4c. Deconstruction and recreation (direction set 2026-11-08 ET)

- **D9. Element identification.** For each isolated sound in an imported track the app decides: synth or sample; if synth, mono or poly, FM or analog/subtractive; reverb present or not and its decay; whether the effects sound built in to the instrument or outboard (a heuristic, stated as such). It names the nearest DAW recreation and, where none fits, suggests an external plugin.
- **D10. Auto-load.** The app loads its own recreation for each identified sound onto a track, with a first-pass parameter fit, so the imported track opens as an editable project.
- **D11. Drum machines.** An obvious 808 or 909 sound loads the DAW's 808 or 909 recreation; an unknown drum sound gets a best guess with the confidence shown; a sampled drum goes to the sampler with its slice.
- **D12. The sampler.** A Kontakt-class sampler is a first-class instrument: multi-zone programs, velocity layers, round robins, loops, envelopes, filter, LFOs, choke groups, a program format, drag-in and auto-mapping.
- **D13. Projects.** Load and save; an imported audio file becomes a saved project immediately after analysis, with the original on an audio track and the recreation beside it; A/B with level match is always available.
- **D14. Minimal targets.** The first targets after Guidance are very minimal tracks (one synth, one drum machine; early electro), so few instruments must exist to recreate a whole track.

## 6c. Decisions taken 2026-11-08 ET

- Work proceeds in batches: sampler, then 808/909, then classification, then import and A/B (docs/plans/2026-11-09-roadmap.md).
- The app is non-commercial, for the owner and a few friends. Shipped samples are redistributable (public domain, CC0 or a permitting free licence); synthesis needs none. Ported code is GPL/AGPL/MIT with attribution.
- Research crews run before each build batch, Roundtable style, with transcripts and reports under docs/research/.

## 4d. Classic instruments and hardware-style windows (direction set 2026-11-11 ET)

- **D15. Classic synths.** The DAW carries its own recreations of a TB-303 (`tb303`), a Minimoog Model D class mono (`modeld`) and a Juno-106 class poly (`juno`), built from circuit analyses, manuals and open-source emulations with every value tagged by its basis. They are both instruments to play and the targets the element classifier loads (D9, D10).
- **D16. Hardware-style windows.** A device's floating window shows a panel modelled after the hardware, the way Arturia's and Roland Cloud's plugins do: the TR-808 and TR-909 as whole machines with their step keys, the 303, the Model D, the Juno. Layout, colour and control shapes follow the originals; no maker's logo or model badge appears; each carries the project's own mark and a plain model name (HVT-808 and so on with the earlier wordmark until 10 December 2026; since then the Recut logo and RC-808, RC-909, RC-303, RC-D, RC-106: section 6e).

## 4e. Versions 0.2 and 0.3 (direction set 2026-11-26 ET)

The owner, 26 November: "I want the next version to have save and load and import/export audio (entire arrangement track and individual tracks and the compiled Mac pc and Linux versions available for download the version after will allow for loading vst/au for instruments as well as for processing fx. We should also have multiple views like ableton does and some settings like [Native Instruments]/ableton/logic for the audio settings and view settings." And for the instruments: "a separate web artifact for each instrument ... each one should have a step sequencer ... add a save load for the sequencer and a presets engine as well".

**Version 0.2**
- **D17. Audio out.** Export the whole arrangement, a section or a bar range, and individual tracks as stems, at 16, 24 or 32-bit float and a chosen sample rate. Stems and mix line up to the sample; the rule for the master chain and the sends is stated in the dialog.
- **D18. Audio in.** Audio files become audio tracks with clips on the arrangement, played in sync, mixed and exported like any track. No time-stretching in this version.
- **D19. Projects that travel.** A project can be saved with its audio collected beside it and opened on another machine. Plain save, open and autosave stay.
- **D20. Views.** A view switcher: the arrangement, a mixer, and a clip view of tracks against sections. One song, several views; the last view is remembered.
- **D21. Settings.** Audio (output device, sample rate, latency, what the engine reports, a test tone) and view (default view, density and zoom, meters), remembered between runs.
- **D22. Downloads.** Packaged desktop apps for macOS (Apple silicon and Intel), Windows and Linux, built by a workflow and offered on a release page; unsigned unless signing identities are supplied, with the first-launch steps documented.
- **D23. Instruments on their own.** Each instrument has a single page that plays in a browser: the RC-303, RC-D and RC-106 with step sequencers, the RC-808 and RC-909 working like the machines.
- **D24. Presets and patterns.** A presets engine for every instrument (factory and user patches, import and export as text) and save and load of sequencer patterns, in the single pages and in the app's device windows. Factory content is original.

**Version 0.3**
- **D25. Plug-ins.** Load VST and AU plug-ins as instruments and as effects. The architecture comes from the Pressing Crew's research (R1) before anything is built.

**Acceptance for 0.2.** Each item has a check that can fail: an export compared with the engine's own render to the sample; stems summed against the mix; a clip landing on the grid; a bundle reopened from a different folder; every view driven in a browser with screenshots looked at; a packaged Linux build started and playing here, and the macOS and Windows builds stated as untested until someone runs them.

## 6d. Decisions taken 2026-11-26 and 2026-11-27 ET

The owner answered the questions put on 26 November:

| # | Decision | Answer |
|---|----------|--------|
| 1 | The app's name | **Recut.** Applied on 27 November: the app's title, its files (`<name>.recut.json`, read alongside files with the older extension), the desktop bridge (`RecutShell`), the application id and the installer names. The earlier name stays as the maker's mark on the instrument panels and pages, with the RC model names. The repository keeps its name until the owner renames it. |
| 2 | The owner's computer | A Mac with an Apple chip. |
| 3 | Builds | An automatic build with installers attached to a draft release. |
| 4 | Separation models with a non-commercial or missing licence | Optional downloads, labelled as such. |
| 5 | The 909's sample ROM and sample sets | Included, with a way to load them later; the project is not for commercial release. The ROM images go into the repository once the owner has made it private. |
| 6 | RC-D note priority | A switch, lowest note by default. |
| 7 | RC-106 chorus | Realistic, switchable. |

## 6e. Decision taken 2026-12-10 ET

The owner renamed the repository to Recut and wrote: "This is recut it used to by havantepe rebrand very thing with the new logo and update all references to recut then update the graphics on all the machines to RC-Machines".

| # | Decision | Answer |
|---|----------|--------|
| 1 | The maker's mark | **Recut**, with its logo, everywhere: the earlier wordmark no longer appears on panels or pages. This replaces the last sentence of row 1 in section 6d. |
| 2 | The instruments' names | **The RC machines**: RC-303, RC-808, RC-909, RC-D, RC-106 (they were HVT-303 and so on). Read by the coordinator as a new prefix for the five model names; the owner has not yet confirmed that reading. |
| 3 | What keeps the old names | Dated records only (`docs/research/`, `docs/archive/`, `docs/plans/`, `docs/specs/`, earlier entries of `HISTORY.md`) and the code that still opens files saved under the old name. |
