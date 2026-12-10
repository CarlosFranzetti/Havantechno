# Features review

Written on 10 December 2026 by F2 (Studio Crew), from the code in `app/ui/`, `app/engine/` and `app/shell/`, and from two runs made for this document. It answers roadmap item 1d ("A review of features we may want", `ROADMAP.md`) and the owner's message of 10 December (`docs/research/2026-12-10-studio-crew/BRIEF.md`).

## How to read this

- **How I know.** Each statement is one of: *read* (the file is named), *measured* (a command or run I made is named), *memory* (my own knowledge of browsers, Electron or DAW practice, not checked in this session), *guess* (an estimate, marked as one). Nothing in the research files is quoted as new; where I use one, the path is given. Where nothing is on record I write "not researched".
- **Runs made for this document.**
  1. *Node run:* the engine loaded in a sandbox with the fake context of `app/engine/selfcheck.js`, fed documents with zero tracks and zero sections (scratch scripts outside the repository).
  2. *Browser run:* the real app (`app/index.html`, served by `node tools/serve.js 8791`, which I started and stopped) in headless Chromium through Playwright. I loaded documents through `RecutApp.host.loadDocument`, switched the four views with Alt+1 to Alt+4, pressed Space, clicked `+ track`, and called `host.exportAudio`, `host.render` and `host.addAudioTrack`. Three scripts, outside the repository.
- **Sizes.** *small* is about a day, *medium* a few days, *large* a week or more. All sizes are guesses by a person who has built this kind of software; none is measured.
- **Sound.** Nobody has listened to anything described here, and nothing has been compared with a real unit.
- **Concurrent work.** E1 is building a compressor with a sidechain key, a true-peak limiter, a plate and a room reverb in `app/engine/processors.js` (`Processors.types()` already lists `comp`, `truepeak`, `plate`, `room` in the working tree, measured at 03:00 EST). T1 is changing Settings > Appearance. D1 is in `system-editor.js`, `host.js` and `songdoc.js`. Items below that touch those files go to their owners.

---

## Part 1. What Recut has today

An inventory taken from the code. Each row names the file that implements it. I did not use `README.md` or older reports as a source for a row; where `ROADMAP.md` or C1's review (`docs/research/2026-12-08-operator-crew/transcripts/C1-ux-review.md`) say something that the code does not bear out, it is stated in the findings below.

### 1.1 The frame and the transport (`app/ui/app.js`, `app/index.html`, `app/engine/host.js`)

| What a user can do | Where |
|---|---|
| Open the page, click **Start audio** (a browser needs a gesture), and land on the demo song (the Guidance document, `Song.document()`), or on the last autosaved session if there is one | `index.html` overlay; `app.js` `setupGate`, `afterStart`; `host.js` `setDoc(opts.doc \|\| null)` loads `Song.document()` |
| Switch between four views: System Editor, Step View, Mixer, Sections | `app.js` `VIEWS`; buttons, Ctrl/Cmd+1 to 4, Alt+1 to 4; Tab swaps within a pair (System Editor and Step View, Mixer and Sections) |
| Play/pause, stop, rewind; Space toggles play | `app.js` `buildBar`; `host.transport` (`host.js` line 383) |
| Jump to the start of a section; loop one section (double-click its block in the ruler, or the launch button in Sections); there is no seek to a bar inside a section, no loop over a free bar range, no marker | `sequencer.js` `seq.jump` (always sets the step to the section's start), `seq.loop` (one section name or null) |
| Set BPM (40 to 240) and swing (0 to 0.6) in number fields (applied on Enter or change, one undo step) | `app.js` `numField` (`host.hold` then `host.setParam`) |
| Read the position (bar, step, section) and a master peak meter | `app.js` `updateBar`, `Widgets.meter` |
| A/B the song against a reference, match levels (BS.1770 integrated loudness), set reference gain | `import-view.js` `abControl`; `host.js` `host.ab`, `host.matchLevel` |
| See how many knobs are "held" (a hand-moved value that the arrangement will not overwrite) and release them all | `app.js` `B.rel`; `host.js` `hold`, `release`, `releaseAll` |
| Undo and redo (buttons, Ctrl/Cmd+Z, Shift+Z, Y) | `app.js` `doUndo`; `songdoc.js` `snap()`: a stack of whole-document JSON strings, 200 deep (`ed.limit`) |
| New, Save, Open, Import…, Report, Export…, Audio…, Windows menu, Settings | `app.js` `buildBar` |
| New: a song with a `kick` and a `bass` track, one 8-bar section `loop` that plays an empty pattern A on both, 126 BPM, a delay and a reverb return. It asks first when the current song has unsaved edits (a hash of the document against the last saved state) | `app.js` `newSongDocument`, `doNew`, `confirmReplace`, `isDirty` |
| Save: a download of `<name>.recut.json` in the browser; a save dialog in Electron. Open: a file input, or the Electron dialog | `project.js` `save`, `open`; `app.js` `doSave`, `doOpen` |
| Autosave 1.5 s after a document edit or a UI knob move, and when the page is hidden; restored silently at the next start with a toast ("Restored your last session") | `app.js` `scheduleAutosave`, `flushAutosave`, `afterStart`; `project.js` `autosave` (localStorage `recut.autosave`, or `autosave.recut.json` in Electron's app-data folder) |
| Keys: Space play; Tab pair switch; V hide or show device windows; A toggle A/B; Ctrl/Cmd+S, O, Z, Y, `,` (Settings), Shift+E (Export). None fires while a text field has focus or a modal is open | `app.js` `handleKey`, `installKeys` |
| On a phone width the bar folds behind a **More** button below 760 px | `app.js` CSS and `B.more` |

### 1.2 System Editor (`app/ui/system-editor.js`)

| What a user can do | Notes |
|---|---|
| See an overview strip, a proportional section ruler with a loop brace and playhead, and a reference lane when a reference exists | Ruler click jumps to a section start; double-click loops it (line 529) |
| See one row per track under collapsible groups (DRUMS, BASS, OTHER, FX, plus the families of added tracks) | `GROUPS`, `groupsFor`, `buildBody`; my browser run listed added tracks (`bd909` and the others, `HVT-303`) in the step and mixer views |
| Per row: mute, solo, a level meter, the current section's 16 steps (click toggles a step, vertical drag sets velocity, one undo step per gesture), a cell per section that shows the variant letter (click selects and jumps) | `buildRow`, `editStep`, `dragStep` |
| Click a step on a track the section does not play: the section gets an empty pattern and the step is written, as one undo step, and the status line says so | `editStep` (C1 finding 1, fixed) |
| Audio tracks draw their clips as waveforms across the whole timeline | `drawClips`, `peaksFor`. The clips cannot be moved, trimmed or deleted from here (see 1.9) |
| `+ track` menu: import a track, sampler track from a file or a folder, TR-808 kit (9 tracks), TR-909 kit (11), sampled TR-909 kit, one drum voice, HVT-303, HVT-D, HVT-106, import SFZ, remove the selected sampler, drum or synth track | `trackMenuItems`, `addDrumTracks`, `addClassicTrack`, `pickSampler`. One undo step per addition |
| Drop audio files, a folder or an `.sfz` onto the track list: sampler tracks | `wireDrop`, `handleItems` |
| Right-click a row: remove it (only sampler, drum and classic-synth tracks) | line 653 `isRemovable`; the 13 original tracks cannot be removed from the interface |
| Select a track: a device row below shows PATTERN, the instrument, its inserts, the sidechain and the channel, with RETURNS and MASTER chips; double-click opens a device window | `buildDeviceRow` area, `openWindow` |
| Arrow Up and Down select the previous or next row; Enter or Space selects | `buildRow` keydown |

### 1.3 Step View (`app/ui/step-view.js`)

| What a user can do | Notes |
|---|---|
| Choose the section, the bar of the pattern, "follow" the playhead | toolbar |
| Edit one bar of 16 steps per track; click a cell, drag across empty cells to write several, double-click or modifier keys for variants | `bindEmptyCell`, `startPattern` |
| The Step Editor band for the selected track: lanes VEL, GATE, NOTE, PROB, NUDGE, REP, plus lanes added from `+ lane`: COND (play on bar a of every b bars, cycle `1:2`, `2:4`, `!1:4` and so on) and parameter locks (a value for one step only) | `laneDefs`, `COND_CYCLE`, `laneMenu`. NOTE is a vertical drag per step; there is no piano roll |
| Chord tracks show a progression strip; riser and impact tracks take hits per section | `buildProgression`; `setFx` lines 504 to 511 |
| Variants A to Z per track: chips, `+ new`, usage count, a scope switch (this section only, or every section that plays the variant), fork on write when a variant is shared | `songdoc.js` `forkVariant`, `variantUsage`, `setStepInSection` |
| Undo, redo, and the same mute and solo as the System Editor | toolbar |

The step record (`songdoc.js` header): `vel, acc, len, nudge, note, prob, cond, rep, locks, slide`. A variant has `bars`, and optional `steps` and `div` (variant timing, so 12-step or other divisions are possible). The bar is always 4/4 (`sequencer.js` `barSec = 240 / bpm`), and 16 steps per bar.

### 1.4 Mixer (`app/ui/mixer-view.js`)

One strip per track grouped by family: the name (opens the device window), pan, one knob per send, mute, solo, a fader on the channel gain (-60 dB to +6 dB, double-click returns to 0 dB), a peak meter with decay and peak hold from Settings, and the held peak in dBFS (click clears). Return strips for each send unit (meter, return level, bypass, open). A master strip with the master meter, the gain reduction of the glue compressor and of the limiter, and the stereo correlation. Every move is one undo step. There are no group or bus strips, and no way to add an insert or a send (see findings).

### 1.5 Sections view (`app/ui/clip-view.js`)

A matrix of tracks against sections. A cell shows which variant the track plays in that section. Click or Enter opens a menu of the track's variants and "silent"; typing a letter picks a variant; Delete makes it silent; arrows, Home and End move. A launch button per section jumps to it and loops it. The file's own header says this is not free clip launching: nothing is recorded, and every track follows the same section.

### 1.6 Device windows, panels and presets (`windows.js`, `panels.js`, `faces.js`, `facedefs.js`, `presets.js`)

- Web: draggable, resizable in-page windows, position and size remembered per device (`hv.win.<id>` in localStorage). Electron: real child windows through the shell, bound to the main window by `RecutBridge`. Link modes Off, Single (follows the selection) and Multi; pin; tile; cascade; V hides all (`windows.js` header).
- Two views per device: **Panel** (a hardware-style SVG with live controls) and **Controls** (faces with a hero display). Panels exist for five machines only: `hvt808`, `hvt909`, `hvt303`, `hvtd`, `hvt106` (`panels.js` lines 1286, 1783, 2080, 2850, 3041). The drum panels, the HVT-D and the HVT-106 carry step sequencers; the HVT-303 has the WRITE MODE row. Faces exist for the other instruments and for the processors, and a sampler face with a zone map (`facedefs.js` `Faces.define('sampler', ...)`).
- A keyboard strip on a panel plays the track through `host.audition` with the pointer only. I found no mapping of the computer keyboard to notes (no `e.code` handling in `panels.js`).
- **Preset ▾** menu: factory and user presets, a machine's kits, the track's patterns, import and export as text (`presets.js` header). User presets go to localStorage, or to `presets.json` in Electron's app-data folder. Factory content is described in the file as original work.
- Every knob move is `host.hold(path)` once, then `host.setParam(path, v)`, and is written into the document (`CONTRACT.md`, "The document holds knob values").

### 1.7 Settings (`app/ui/settings.js`)

Tabs Audio, Appearance, View, About. Audio: output device (`host.outputDevices`), latency hint (interactive, balanced, playback), sample rate (0 for the device's, 44.1, 48, 88.2, 96 kHz), a readout of the context's sample rate, base and output latency, state and whether the worklets loaded, and a 1 kHz test tone at -18 dBFS for one second. Export defaults: bit depth 16, 24 or 32 float, sample rate, tail seconds. View: default view, density, zoom, meter decay, peak hold, how a device opens (panel or controls), theme, UI font, mono font, text size (the last four being built by T1 at the time of writing). Stored in localStorage `hv.settings`, and in `settings.json` in Electron.

### 1.8 Import and export

- **Import…** (`import-view.js` `importTrack`, `project.js` `importTrack`, `importer.js`, `analysis/`): pick one audio file; optionally pass stem files (Electron: `RecutShell.separate`, which runs `tools/separate.py` with the system Python; browser: drop or pick stems, or skip; the dev server `tools/serve.js` offers `/api/separate`); staged progress with Cancel (the document is restored as it was). It reads tempo, drum steps and a mono note line, classifies each element, builds a new document with the original or the stems as audio tracks (`place`: `stems` by default, `both`, or `recreations`) and, for `both` or `recreations`, instrument tracks, sets the reference for A/B, saves a project, and shows the analysis in **Report**. Recreation choices per element go through `host.applyRecreation`. I did not find a per-element switch between a stem and its replacement; the only A/B is `host.ab` (the whole song against the reference).
- **Audio…** (`export-dialog.js` `importAudio`): pick files, each becomes an audio track with one clip at the playhead's bar (`host.addAudioTrack`, one undo step). In my browser run this worked on a document with zero tracks and one section: the track `vocal` with one clip of 2 s, and the master meter read 0.47 during play (nobody listened).
- **Export…** (`export-dialog.js`, `host.js` `exportAudio`, `project.js` `exportAudio`): the mix, all stems, or chosen tracks; the whole song, one section or a bar range; 16, 24 or 32-bit float; sample rate; tail; progress with Cancel; the result lists each file's length, peak and LUFS. Electron asks for a folder first and writes each file as it is encoded; the web downloads one file at a time, 400 ms apart. Renders are seeded so a re-render is repeatable within the limits stated in `CONTRACT.md`.

### 1.9 The engine's sound set and arrangement model

- **Instruments** (measured with `Synths.types()`, `Drums.types()`, `Classics.types()` in the Node run): 14 legacy synths (`kick sub bass fm stab clap hat_closed hat_open shaker perc lead pad riser impact`; `fm` is a two-operator pair, `synths.js` line 375); 27 drum voices (TR-808 and TR-909 families, `drums.js`); 11 sampled TR-909 voices (`sampled909.js`, recordings in `app/assets/tr909-robroy/`); three worklet synths with a plain-node fallback (`classics.js`: `tb303`, `modeld`, `juno`); a sampler (`synths.js` line 995, `programs.js`: regions, velocity zones, round robin, loops with crossfade, per-region ADSR, filter with envelope, LFOs, choke groups through `group` and `offBy`, reverse, SFZ import and export, auto-map of a folder, `Programs.slice` by grid or transient up to 16 slices, YIN pitch detection); and `AudioTrack` (`audiotrack.js`) for clips.
- **Processors** (measured with `Processors.types()`): `filter saturator delay reverb eq3 compressor limiter sidechain widener chorus decorrelate`, and E1's new `comp truepeak plate room`. Master units in a document: `eq`, `hp`, `lp`, `glue`, `sat`, `limiter` (`project.js` line 347). Sends: the demo and New carry `delay` and `reverb` returns.
- **Arrangement model:** sections with `bars`, `play` (track to variant), `set` (parameter values written at the section's start) and `ramp` (a parameter moving between two values over bars, any path including `bpm`, `sequencer.js` lines 334 to 356), `fx` hits and a chord `progression`. `set` and `ramp` can be seen as a `~` mark on a section cell (`system-editor.js` line 115) but nothing in the interface writes them (`grep setSectionParam app/ui` finds no caller).
- **Audio clips:** `{audio, bar, offset, length, gain}`. The player starts clips on step boundaries, fades out over 4 ms at a jump, and does not time-stretch: a clip keeps its own speed when the song tempo differs (`audiotrack.js` header).
- **What is saved:** `<name>.recut.json`, `{app: 'recut', format: 1, savedAt, song}` where `song` holds the tracks (instrument parameters, variants, inserts, sidechain, sends, gain, pan), sections, sends, master, programs, audio *references* (name, `src`, header metadata, pitch analysis; never the bytes), the reference, and the analysis (`project.js`, `songdoc.js`). Not saved in the project: mute and solo (session state, by `CONTRACT.md`), the position, the window layout (`hv.win.*`), the last view (`hv.view`). In the browser an imported file's `src` is the file name only (`host.js` line 583 `src: o.src || path || name`), so after a reload the track is "missing" and the interface offers **Re-add…** (`app.js` `relinkMissing`). The only place the web build stores audio is the dev server's `/api/store` (`project.js` line 292).

### 1.10 What the desktop shell adds (`app/shell/main.js`, `preload.js`)

Native open, save, read and write dialogs, a folder picker that grants write access to that folder for the run, real child windows for devices, app-data files (settings, presets, autosave, window state), the separation process, and permissions granted to the app's own origin only: `media` (audio only; video is refused), `speaker-selection`, `midi` and `midiSysex`. Nothing in `app/ui` or `app/engine` uses a microphone or MIDI input; `host.js` calls `getUserMedia` once (line 1911) only to make Chromium list output device labels, and stops the tracks at once. Per `ROADMAP.md`, a Linux AppImage has been built and run once under Xvfb; macOS and Windows builds have never been made.

### 1.11 Findings from the walk

These are defects or limits I found by reading and by the two runs. Each is something a user would meet.

1. **Zero sections breaks the System Editor.** Loading a document with `tracks: []` and `sections: []` makes `SystemEditor.mount` fail: the page shows "System Editor could not start: Cannot read properties of undefined (reading 'bars')", the Host logs "listener for document threw", and the console shows `[App] mount system`. The stack names `update`; line 1213 (`d.sections[si].bars`, with the playhead's section index at -1 when there is no section) is the line that fits. Step View, Mixer and Sections mounted and showed empty lists. Play did nothing (`playing` stayed false, position `section: -1`), and both `host.exportAudio` and `host.render` rejected with "empty range". (Measured, headless Chromium.)
2. **One section and zero tracks works end to end.** All four views mount, Space plays (position `loop`, bar 0), `+ track` offers its menu, adding the TR-808 kit adds nine tracks, a click on a step creates the pattern, `Project.serialize` and `parse` round-trip, `exportAudio` writes one file (silence), `render` returns 820,261 frames at 120 BPM, 8 bars. No console error. (Measured.)
3. **The Node run agrees:** a document with zero tracks and zero sections loads, saves, parses, builds a sequencer with `totalBars` 0 and `order` 0, and `Host.create({doc})` lists 6 devices (the master and the sends); with zero tracks and one 8-bar section `totalBars` is 8. `SongDoc.save` throws on a raw legacy document whose variants are strings, which is not a defect (the app passes documents through `loadDocument`, which normalises them).
4. **There is no way to add, rename, resize, duplicate or delete a section.** The editor's methods (listed by my Node run) are `track section variantUsage setStep setVariantTiming forkVariant setPlay setStepInSection setSectionParam setProgression setTrackParam rename addTrack program programUsage addProgram removeProgram setProgram setRegion addRegions removeRegion removeTrack addClip moveClip trimClip setClip removeClip canUndo canRedo undo redo group setFx setVariantBars`. A song can only have the sections it started with. Together with finding 1, a blank document must carry one section for the editor to work.
5. **There is no way to add or remove an insert effect or a send, or to route tracks into a group.** None of the editor's methods touches `chain`, and the browser run showed every track added through `+ track` with no inserts (`devices` of `bd909`: instrument, sidechain, channel). Inserts and sends exist only in documents written by hand or by the importer. `Processors` are therefore unreachable from the interface for a new song except the master chain and the two returns.
6. **Audio clip operations exist in the document model with no interface.** `songdoc.js` has `addClip`, `moveClip`, `trimClip`, `setClip`, `removeClip`; no file in `app/ui` calls them.
7. **A track added with `+ track` is silent until its first step is clicked** (the section's `play` has no entry for it). The click creates the pattern; `Sections` also sets it. This is by design after C1 finding 1, but a user who adds a kit and presses Play hears nothing and gets no message. (Read, `editStep`; the run played the empty section.)
8. **In the browser, imported or added audio is not kept across a reload** (1.9). The autosave stores the references, so the session comes back with every audio track marked missing. This matters for workflows (b), (c) and (d) of Part 2.
9. **The restore on start is silent**: `afterStart` replaces the demo or blank document with the autosave and shows a three-second toast. There is a single autosave slot.
10. **`Release held`** labels and C1's "held" wording are in place (`app.js` `RELEASE_LABEL`); I did not review the wording.
11. **Mute and solo are not saved**, and `ROADMAP.md` records that this needs a ruling.

### Part 1: ranked list for work orders

Things to correct or finish in what exists, ranked by how soon a user of the three workflows meets them.

1. **Guard the System Editor against zero sections** and make Play and Export say why they do nothing (`system-editor.js` near 1213; `host.js` messages). Small. Owner: D1.
2. **Keep audio across reloads in the browser build** (an origin-private or IndexedDB store, referenced from `doc.audio`). Medium. Owner: D1 (engine) with the Import lead.
3. **Section editing in the editor and the Sections view** (add, rename, resize, duplicate, delete, reorder; refuse to delete the last). Medium. Owner: D1 (`songdoc.js`), then the view owner.
4. **Insert and send editing** (add, remove, reorder inserts from a list of processors; add and remove sends), so that E1's units can be used. Medium. Owner: D1, then the System Editor owner.
5. **A clip editing interface** over the existing `addClip` to `removeClip` operations. Medium (details in 2.2).
6. **An editor for section `set` and `ramp`** (an automation lane, 2.1). Large.
7. **Make the silent first step visible**: when a section does not play a track, say so in the System Editor row. Small.
8. **Autosave: more than one slot, and ask before restoring.** Small.
9. **Rule on mute and solo being saved.** Small once ruled.

---

## Part 2. What a DAW of this kind needs and Recut lacks

Compared against the four workflows the owner named. For each gap: what it is, why it matters here, what it touches (files and the contract in `app/CONTRACT.md`), a size (guess), and what it depends on. The contract's owners are in its table; the engine files named below (`host.js`, `songdoc.js`, `sequencer.js`, `project.js`) are D1's, and any contract change goes through the coordinator.

### 2.1 (a) Starting blank: machines, patterns, arrangement, mix, export

What works (Part 1): add machines from `+ track`, write steps, set a section's variants, mix, export. What stops a blank project from being comfortable:

| Gap | Why it matters here | Touches | Size (guess) | Depends on |
|---|---|---|---|---|
| **Section editing** (add, rename, resize, duplicate, delete, reorder) and a rule that a document has at least one section | A blank project has one section and cannot grow into an arrangement; finding 1 makes zero sections unusable | `songdoc.js` (editor methods; `CONTRACT.md` "Editor additions"), `host.js` `commit` (a structural change rebuilds, like `addTrack`), `clip-view.js`, `system-editor.js` ruler (context menu, drag the section edge), `step-view.js` section selector | medium | none |
| **Insert, send and bus editing** (add, remove, reorder inserts; add a send; route tracks into a group track) | Without it E1's compressor, plate and room cannot be used on a new song; no bus means no drum bus compression, the first thing a techno mix wants | `songdoc.js` (`addInsert`, `removeInsert`, `moveInsert`, `addSend`, `removeSend`; unique unit names, because device ids are `track:<name>:<unit>`), `host.js` `devices()` and rebuild, `sequencer.js` (route a strip to a group strip instead of the master; today a strip goes to the master and the sends), `mixer-view.js`, `system-editor.js` device row. Buses change the stem export rules (`CONTRACT.md` "Audio out") | inserts and sends: medium; group tracks: medium to large | E1's processors for value; the section work is independent |
| **Automation lanes** | Filter sweeps and level rides are the arrangement tools of techno and house. Today only section `set` and `ramp` exist, hand-written in data; a hand move is written to the document as the new constant value | `songdoc.js` (a document-level `automation: [{path, points: [{bar, v, curve}]}]`, saved and loaded, undone), `sequencer.js` `ramps()` (generalise it to points), `host.js` (the `hold` and `release` rule: a held path ignores automation until released), `system-editor.js` or a new lane view, faces (show an automated knob), optional recording of knob moves (touch and latch modes). `CONTRACT.md` parameter paths stay as they are | large | markers and seek (below) for editing at a bar; the path list is stable |
| **Transport: seek, free loop range, markers, metronome, count-in** | Writing and fixing a part means looping bars 5 to 8 and starting at bar 6. Today `jump` goes to a section's start and `loop` takes a section. A metronome does not exist (no click source in `app/`; checked by search) and recording (2.3) needs one | `sequencer.js` (`seek(bar, step)`, `loopRange(a, b)`, a click voice), `host.js` `transport` additions (contract), `system-editor.js` ruler (click to seek, drag to set a range, markers), `songdoc.js` (markers in the document) | medium | none |
| **Piano roll for melodic tracks** | NOTE is a per-step vertical drag. Melodies, chords and basslines of the 101, 303, D and 106 classes need pitch against time with note length and a scale. The sequencer already has `note`, `len` and `slide` per cell and `Importer.notes` writes them; the roll is a view over the same cells | new `app/ui/piano-roll.js` (a view or a band in the Step Editor), `songdoc.js` unchanged for mono; chords and polyphony need several notes per step, which the cell format does not hold (a chord track plays a progression; a poly synth takes `notes` from `ev.notes`). A cell with several notes is a change to the document format (version bump) | medium for mono; large with polyphony | the format ruling for polyphony |
| **MIDI keyboard input (Web MIDI)** and the computer keyboard as a piano | The owner will want to play a line in and to audition by playing. Nothing uses `requestMIDIAccess` (searched `app/ui`, `app/engine`, `app/shell`); the Electron shell already grants `midi` to the app's origin (`main.js`) | new `app/engine/midi-in.js` (device list, note on and off, learn), `host.js` (live voices need a held-note API: `host.audition(track, {midi, vel, dur})` takes a fixed duration; a keyboard needs `noteOn` and `noteOff`, and the instruments release at a scheduled time, so each instrument type needs a gate path; the classics worklets may already have one; not checked), `settings.js` (input list), a step-record mode in `step-view.js` (write the played note into the step under the playhead with `ed.setStep`). Browser support from memory: Chromium yes under a secure context and a permission prompt; Firefox and Safari differ and should be checked before the web build promises it | medium for live play, medium again for step and live record | the transport count-in for live record |
| **Browser for presets and samples** | The preset menu is per device, the sample picker is a file dialog per use. A producer works from a library: folders of kicks, loops, presets, with audition before loading | new `app/ui/browser.js` (a side panel), `presets.js` (list across types), the Host (`host.audition` for a file: decode and play on a preview bus), shell folder grants (`pickDirectory` exists for writing; reading a chosen tree needs a read grant and an index, which does not exist), the web build needs the File System Access API on Chromium or drop-in only (memory) | medium for presets and one chosen folder; large for search and tags over a big library | the persistent audio store (Part 1 ranked item 2) |
| **Project templates** | A blank start needs a few good starting points (Part 4) | `app/assets/templates/` with a manifest read through `assets.js`; `app.js` loader | small | the blank document and section rules |
| **Command palette and a shortcut registry** | The shortcuts are a hard-coded `switch` in `app.js` `handleKey`; there is no list, no remap, no search for an action, and each view adds its own key handler | new `app/ui/commands.js` (registry of `{id, label, keys, run, enabled}`), `app.js` (route `handleKey` through it), Settings (a list and remap), `windows.js` (forward keys from a child window through `RecutBridge.key`, which exists) | medium | none |
| **Undo history view** | Undo is a stack of document snapshots without labels (`songdoc.js` `snap()` has no name), so a list cannot say what each step was. Each snapshot is the whole document as JSON; with programs and analysis embedded it may be large (not measured) | `songdoc.js` (a label per snapshot, `ed.history()`, `ed.jumpTo(i)`), a panel | small | none |
| **Track freeze or bounce in place** | Heavy worklet synths (four Junos at 4x oversampling cost about 0.44 of the audio budget per `ROADMAP.md` 1a) and a stem you want to keep as audio | `host.exportAudio({what: [track]})` and `host.addAudioTrack` exist; a bounce is an export of one track at 32-bit float followed by an audio track and a `frozen` flag on the source. Freeze needs the source muted in the saved document; mute is session state today | medium | the mute ruling; the audio store |
| **Plug-in delay compensation** | E1 is adding `proc.latency` to processors (`processors.js` lines 538 to 602). Nothing in `sequencer.js` or `host.js` reads it, so a look-ahead unit on one path (a sidechain key, a parallel send) lands late | `sequencer.js` (delay the shorter paths by the difference), `host.js` (report total latency), contract note. Hosted plug-ins (roadmap Phase 3) make this large | small now; large with plug-in hosting | E1's `latency` values |
| **Metering: LUFS and true peak** | Export already reports peak and LUFS per file (`export-dialog.js` line 124) and `Importer.loudness` measures BS.1770-4 integrated loudness offline. The live meter shows peak, gain reduction and correlation. A master that targets a loudness (the Guidance reference measured -10.7 LUFS integrated, per `docs/research/2026-10-23-plugin-gear/REPORT.md` section 3) needs momentary, short-term and integrated LUFS and a true-peak reading while you mix | a worklet meter (K-weighting, gating, a 4x oversampled peak; designed as step 11 in `docs/research/2026-10-23-plugin-gear/transcripts/round4-O2.md`), a master face in `mixer-view.js`, E1's `truepeak` shares the oversampler | medium | E1 |
| **Tempo track and time signature** | The bar is 4/4 and the tempo one value (`barSec = 240 / bpm`), and everything is built on that: the sequencer, clip placement in bars, section lengths, export spans, the importer's grid. The music this app is for is 4/4 and nearly constant tempo, so this is the lowest priority of the list. A record with tempo drift, imported as audio, is the exception (2.2) | all of the above; a tempo map is a change to the contract's bar and step arithmetic | large | warp (2.2) for audio |
| **Autosave and crash recovery** | Present: one slot, 1.5 s debounce, silent restore. Missing: a prompt that says what is being restored and from when, a few versions, a clean-exit flag, recovery of audio in the browser (finding 8), a size check on localStorage for large documents (not measured) | `project.js` (`autosaveInfo()` that reads name and time without a full parse, versions), `app.js` start flow (Part 4), the audio store | small for the prompt and versions; medium with audio | the audio store |
| **Accessibility** | The controls carry roles and labels (C1: 338 of 339 interactive elements have a title or an aria-label); canvas displays (waveforms, hero curves, meters) have little text alternative; no screen-reader pass has been run by anyone; reduced motion is not read. Themes with a high-contrast set are being built by T1 | an audit and fixes across `ui/*`; no new module | medium, and ongoing | T1's themes |

### 2.2 (b) Starting from a record: import, separate, extract notes, replace with machines, A/B, export

What works (Part 1.8): import with optional stems, tempo, drum steps, a mono note line, element classification, recreation choices, reference, A/B with level match, Report, export. Gaps:

| Gap | Why it matters here | Touches | Size (guess) | Depends on |
|---|---|---|---|---|
| **Time-stretch and warp for audio clips** | The importer sets the song to the record's detected tempo, so a stem lines up until the tempo is changed or the record drifts; `audiotrack.js` says a clip "keeps its speed and drifts from the grid". A remix almost always changes tempo or fixes a loose bar | `audiotrack.js` (a per-clip `warp`: a list of `{sourceTime, bar}` markers and a stretch ratio; live stretching or a baked copy), a stretch algorithm (not researched: the choices are a phase vocoder or WSOLA written for the project, or a library whose licence must be read first; nothing is on record), `songdoc.js` (clip fields), a warp-marker editor on the clip lane, `host.js` | large for live stretch; medium for a baked offline stretch to the song tempo | clip editing (below); the beat tracker (`ROADMAP.md` 1b: "Not started") for automatic markers |
| **Clip editing: move, trim, split, fade, gain, reverse, duplicate, loop** | A stem has to be cut, moved, faded and looped. The operations `addClip`, `moveClip`, `trimClip`, `setClip`, `removeClip` exist (finding 6); fades are not in the player (only a 4 ms jump fade), reverse is not a clip field, split is two clips with offsets, crossfades do not exist | `system-editor.js` clip lane (pointer move and edge drag with snap to the grid, split at the playhead, a clip menu), `audiotrack.js` (per-clip `fadeIn`, `fadeOut`, `reverse`), `songdoc.js` (fields, `splitClip`), `host.js` `commit` path for clip edits (`setClips` is already called, line 282) | medium for move, trim, split, gain; small to medium more for fades and reverse | none |
| **Extract notes: polyphonic transcription, MIDI file in and out** | `Importer.notes` reads one mono line. Chords are read as one line; the polyphonic transcriber (Basic Pitch, Apache-2.0, per the gear report) is "not built" in `RESEARCH.md`. There is no MIDI file import or export at all (searched for `MThd` and a MIDI library in `app/`; `@tonejs/midi`, MIT, is listed in the gear report as a candidate, not taken) | `importer.js`, a Python front end (`tools/`), a MIDI file module for `app/engine/` (small by itself), `songdoc.js` polyphony (see piano roll) | medium for MIDI files; large for a transcriber, which belongs to the Import team (`ROADMAP.md` 1b) | the polyphony ruling |
| **Per-element A/B** | Replacing a stem with a machine is judged by switching between the original stem and the replacement, not between the whole song and the whole reference (`host.ab` is song against reference) | `import-view.js`, `mixer-view.js` (a pair switch on a stem and its replacement track), `host.js` (mute one, unmute the other as one gesture, with level match per element) | small to medium | none; the stems must be separate tracks (`place: 'stems'` or `'both'`) |
| **Replace-stem workflow without the Report** | The Report is the only door to `applyRecreation`. A user who works in the System Editor has no "replace this stem with a machine" command on the stem's row | `system-editor.js` row menu calling `host.applyRecreation` | small | none |
| **Warp-free tempo change helper** | Until warp exists, changing the BPM of an imported song moves the machines but not the stems; the interface does not say so | `app.js` BPM field (a notice when audio tracks exist) | small | none |

### 2.3 (c) Live material: recording a vocal or an instrument onto an audio track

Nothing exists. A search of `app/` finds no `MediaRecorder`, no `AudioWorklet` capture node and no input source; `getUserMedia` appears once, only for device labels (`host.js` line 1911). The playback side exists: audio tracks, clips, the channel strip (inserts, sidechain, gain, pan, sends) and export.

The design below is a proposal, from memory of how the browser and Electron behave plus the repository facts above. It must be checked against a real microphone and interface before it is built.

| Part | What it is | Notes |
|---|---|---|
| **Arming and input choice** | A record-arm button on an audio track, and an input device and channel choice in Settings > Audio (and per track: mono or stereo, which input) | `navigator.mediaDevices.enumerateDevices` and `getUserMedia({audio: {deviceId, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount}})` (memory: the three processing flags must be turned off or a browser colours a musical signal). The page must be a secure context: `http://localhost` and `https://` qualify, and the shell's `recut://` scheme is registered `secure: true` (`main.js` line 41). Electron already grants `media` for audio to the app's origin and refuses video (`main.js`). Not done: nothing asks for it |
| **Capture** | An `AudioWorklet` recorder that posts Float32 blocks from a `MediaStreamAudioSourceNode` into the page, to be stored as it arrives | Avoid `MediaRecorder`: it encodes to a lossy container and gives no sample-accurate start (memory). The project already has worklets (`worklets.js`, `classics-processor.js`) and a WAV writer with 16, 24 and 32-bit float (`Sequencer.wav`) |
| **Monitoring** | Input monitoring through the track's channel strip, with off, auto (while armed and stopped or recording) and on; a warning when the monitored path has latency over a set value; headphones advice | Browser monitoring runs through the page's context, so its delay is the input latency plus the context's base latency plus output latency. The Settings audio tab already reads `baseLatency` and `outputLatency` (`settings.js` line 189); the input latency is not available in the page API as far as I know (memory), so it has to be measured |
| **Latency compensation** | A calibration: play a click, record it through the input (a cable or a speaker and microphone), find the offset by cross-correlation, store it in Settings, and place every recorded clip earlier by that offset (`clip.offset` or a start shift) | A guess at the method, based on how DAWs do it; no code exists. The clip fields `bar`, `offset` already allow fractions of a bar and seconds into the file |
| **Count-in and metronome** | A click voice scheduled on the beat grid, a count-in of one or two bars, a pre-roll | Needs the transport additions in 2.1 (`sequencer.js` click, seek) |
| **Punch in and out, loop recording, takes** | Record only between two bars; record several passes over a looped range; keep each pass as a take (stacked clips on the track, the newest on top, a take menu to choose or to comp by splitting) | Needs the loop range (2.1), clip splitting (2.2), and a take list in the document: a `clips` array can already hold several clips; a `takes` field with `active` is a small addition to `songdoc.js` |
| **File format and where takes are stored** | Write each take as a WAV (24-bit, or 32-bit float to avoid clipping on input) | Electron: under the project folder in `audio/`, through `RecutShell.pickDirectory`, `makeDirectory` and `writeFile`, which exist (`main.js` lines 384 to 404); the document keeps a relative `src`. Browser: there is no store (finding 8). The takes must go to the origin-private file system or IndexedDB, with the document holding an id; this is the same store as Part 1 ranked item 2. Without it a recorded vocal is lost on a page reload |
| **What the browser can do and the desktop adds** | Browser: input, capture, monitoring and playback, bounded by the browser's buffer sizes and the operating system's audio stack, with no choice of driver. Desktop (Electron): the same Chromium audio path, plus files on disk, an app-data folder and a stable origin; Electron does not add a native audio driver (memory). A lower-latency route (ASIO, a native sidecar) is the same kind of work as the plug-in hosting design (`RESEARCH.md` "Plug-in hosting": a native sidecar process, staged) and should not be assumed | |

Size (guess): input and capture, arm, monitoring, one-take record to an audio track with the click and a count-in: large (about one to two weeks) once the audio store and the transport additions exist. Calibration: medium. Takes, punch and comping: medium more. Dependencies: the audio store; the metronome and seek; clip split.

Processors that matter once vocals exist: a gate, a de-esser, a tuner (Part 3).

### 2.4 (d) A sampler machine for repeated samples

**What the present sampler is.** One instrument type, `sampler`, plays a *program* (`programs.js`): regions mapped to keys with their own sample slice (`offset`, `end`), root, tune, gain, pan, velocity range, round-robin, loop, choke group (`group`, `offBy`, `offMode`), reverse, an envelope, a filter and its envelope, vibrato and an LFO; the instrument adds `gate`, `poly` and a global tuning. `Host.sliceToProgram(bufferId, opts)` turns one file into slices on keys from 36 by grid (`n` parts) or by transients (a novelty threshold and a 50 ms minimum gap, at most 16 slices). The face shows a zone map and a region panel; the **Slice…** button calls it with default options. A sampler is **one track**: one step row; each step plays the keys in `ev.notes`, `ev.midi` or `params.key`, so several slices can only be chosen one per step through the NOTE lane. Choke groups are shared by every sampler on the same context (`synths.js` lines 663 to 664), so several sampler tracks can choke one another. (Read.)

**What is missing for "repeated samples" as a machine.** A pad machine in the style of the HVT drum machines would give: a grid of pads (the slices), a step row per pad (so a kick and a hat can share a step, which a one-track sampler cannot do), per-pad controls, and a hardware-style panel with a step sequencer. The 808 and 909 machines already work this way: a kit is one track per voice, and `panels.js` draws one panel over several tracks (`P.voice(type)`, `P.addVoice`).

| Gap | What it is | Touches | Size (guess) | Depends on |
|---|---|---|---|---|
| **Data model: pads as tracks** | One track per pad (like the 808 kit), each a `sampler` track that plays one region of one program or one buffer slice, all tagged as members of one machine so a panel can find them. I recommend this over a single track with sixteen keys because a track cell holds one note (`songdoc.js` cell format), so a single track cannot play two pads on one step; a multi-row track would be a document change | `songdoc.js` (a `machine` tag on tracks; check that `trackFromLegacy` keeps unknown fields: not verified), `host.js` (`slicePads(bufferId, {n, mode, from})` creating the tracks in one undo step, as `addDrumTracks` does), `system-editor.js` (a `+ track` entry and a group header) | small to medium | none |
| **Slicing a loop or a stem into hits** | Exists engine-side (grid or transient, 16 at most). Missing: slice by the song's grid using the import's tempo and offset (`Importer.tempo`) so slices fall on 1/16 or 1/8; manual slice markers on the waveform; audition before committing; more than 16 pads (paged banks of 16); a fade at each slice end so a pad that ends at the next onset does not click (the per-region release covers it only if set) | `programs.js` `slice` (a `grid` mode with `bpm`, `offset`, `division`), a slicing view in the sampler face (`facedefs.js` `heroSampler`, `samplerPointer`) | medium | none |
| **Per-pad envelope, pitch, filter, choke, reverse** | All exist per region and per sampler track (faces: `delay attack hold decay sustain release veltrack`, `filter cutoff reso fEnv ...`, `pitch fine`, `choke` A to D, `reverse`, `loop`, `gate`). Missing: a pad-sized control set on the panel, a pad-wise choke group editor, a one-shot versus gate switch per pad | the new panel (below) | part of the panel | the data model |
| **Pad machine panel with a step sequencer** | An SVG panel (`Panels.define('hvtpad', ...)`, model name to be chosen by the owner; panels carry HAVANTECHNO and an HVT name, never a maker's logo): a 4x4 pad grid (click plays, velocity from the click position or a modifier), a step row per pad with 16 steps, selected-pad dials, page buttons for more than 16 slices or more than one bar, the same variant and pattern menu as the 808 panel, a waveform strip of the loaded sample with slice markers | `panels.js` (a new `define`; the 808 panel at lines 1286 to 1783 is the size reference: about 500 lines), `faces.js` for the Controls view, `presets.js` (factory pad kits cannot ship samples: nothing under someone else's copyright enters the repository, so factory content is empty kits and original synthesised sources) | large | the data model, slicing |
| **Drag a region of an audio clip onto a pad** | Select a time range on a clip in the System Editor lane (or in the sampler face's waveform), drag it onto a pad: the pad's region gets `buffer`, `offset`, `end` (in frames; `ed.setRegion` and `ed.addRegions` exist). "To pad" as a menu item is the keyboard route | `system-editor.js` clip lane selection (new, needs clip editing in 2.2), a drag payload `{audio, from, to}` shared with `panels.js`, `host.js` `setPadRegion` | medium | clip editing; the data model |
| **Sample sources for repeated samples** | Drop a file on a pad; record into a pad (needs 2.3); resample a track into a pad (bounce, 2.1) | `host.js`, `panels.js` | small each, after their dependencies | 2.1, 2.3 |
| **Sampler CPU and memory** | Sixteen sampler tracks each build their own nodes; the cost is not measured | a bench like `tools/juno-bench.js` | small | the data model |

The existing sampler face stays for zone editing (SFZ work); the pad machine is the performance and sequencing front end over the same programs. Size for the whole: large, about one to two weeks (guess).

### Part 2: ranked list for work orders

Ranked by what the owner's four workflows need first. Sizes are guesses.

1. **Section editing and the one-section rule** (2.1). Medium. D1. Unblocks a blank project and the templates.
2. **A persistent audio store for the browser** (Part 1 list item 2). Medium. D1. Unblocks import, recording, the pad machine and recovery in the web build.
3. **Insert, send and group editing** (2.1). Medium to large. D1 with the System Editor and Mixer owners. Unblocks E1's work reaching a user.
4. **Clip editing interface and fades** (2.2). Medium. System Editor owner and D1 (`audiotrack.js`). Unblocks remix cutting and drag-to-pad.
5. **Transport: seek, loop range, markers, metronome, count-in** (2.1). Medium. D1. Unblocks recording and fast editing.
6. **The pad sampler machine** (2.4). Large. Needs a lead named; the Pages or 808 team's panel experience applies.
7. **Audio recording on a track** (2.3). Large. Needs the store, the transport and a hardware check by the owner (one microphone or interface, one browser, one desktop).
8. **MIDI input, computer-keyboard piano, step record** (2.1). Medium.
9. **Automation lanes** (2.1). Large.
10. **Time-stretch and warp** (2.2). Large; start with a baked offline stretch to the song tempo (medium).
11. **Command palette and shortcut registry** (2.1). Medium.
12. **Live LUFS and true-peak meter** (2.1). Medium; after E1.
13. **Piano roll** (2.1). Medium for mono; the polyphony ruling decides the rest.
14. **Per-element A/B and "replace with a machine" on the stem row** (2.2). Small to medium.
15. **Freeze and bounce** (2.1). Medium; needs the mute ruling.
16. **Browser for presets and samples** (2.1). Medium to large.
17. **Undo history view; templates; autosave versions and prompt** (2.1). Each small.
18. **Plug-in delay compensation** (2.1). Small now, once E1's `latency` is in.
19. **Accessibility pass** (2.1). Medium, ongoing, after T1's themes.
20. **Tempo track and time signature** (2.1). Large; lowest priority for 4/4 music.

---

## Part 3. Which machines and processors to add next

Reasoning tied to the music in `docs/research/2026-11-09-crate-crew/REPORT.md` and the Guidance reference. What the present set cannot do is judged from Part 1.9. "On record" means a file in this repository says it; everything else is "not researched". Licences are those the research files state; I have not re-read any source. `CLAUDE.md` allows porting code from GPL-3.0 and AGPL-3.0 projects with attribution and a `THIRD_PARTY.md` row; CC BY-NC material stays non-commercial. The gear report's older "rules out: porting GPL/AGPL" line (`docs/research/2026-10-23-plugin-gear/transcripts/round4-O2.md`) was written before the AGPL licence decision and should be read with that in mind.

### 3.1 Instruments

| Candidate | What it adds that the set lacks | On record | Rank reason | Size (guess) |
|---|---|---|---|---|
| **SH-101-class mono synth** | A single-oscillator mono synth with a saw, a pulse with width modulation, a sub oscillator, one LFO, portamento and a built-in sequencer-style use. The HVT-D is a three-oscillator Model D and the HVT-303 an acid bass; neither has a pulse-width sweep or a sub square; the legacy `bass` and `lead` are simple | The first pick of the Crate Crew's list (Robert Hood, "Rhythm of Vision": SH-101, Juno-2, TR-909, DX100, [S, RBMA interview]) and the Egyptian Lover reserve rig name it (`docs/research/2026-11-09-crate-crew/REPORT.md`). Open material: Mz101, "SH-101 reference", AGPL-3.0, "accuracy not checked"; TAL-BassLine freeware for A/B listening (`docs/research/2026-10-23-plugin-gear/transcripts/round4-O2.md` rows 1a). Chip documents (the voice and filter chips), service notes: **not researched** | 1 | large (a worklet voice, a panel, presets, tests): about a week |
| **DX100-class FM synth (four operators with algorithms)** | The present `fm` is a two-operator pair. A four-operator voice with several algorithms, per-operator envelopes and key scaling gives the electric piano, bell and FM bass sounds that subtractive voices cannot | DX100 is in the Hood track's gear list (Crate Crew). The `fm` type was added "L1 ruling 6, the DX100 target" (`synths.js` line 371). Open: webdx7 (MIT) and the MSFA core (Apache-2.0), Dexed (GPL-3.0) (`round4-O2.md`). Chip and ROM documents: not researched | 2 | medium for four operators on native nodes; large for a faithful DX-class engine in a worklet |
| **TR-606 and TR-707 as further drum machines** | More drum character beyond the 808 and 909. The TR-707 is a sample machine, and the Crate Crew's "Acid Tracks" entry says its drums are samples ("TR-707/727 reported only"), which "exercises the sampler" | 707 and 727 samples cannot be in the repository (rule 7). The pad machine (2.4) covers them as user-supplied samples. TR-606: **not researched** (no document, no emulation named in any file). Nothing is taken from firmware | 3 for the 707 route through the sampler (no new engine); 8 for a synthesised 606 | 606: medium to large (needs the documents first; the 808 and 909 took several rounds) |
| **String machine** | A sustained ensemble pad with a built-in chorus, for house and electro pads | **Not researched** | 6 | medium: divide-down saw sections, a chorus (the Juno chorus lines in `classics-processor.js` can be reused) |
| **Jupiter- or Prophet-class poly** | A two-oscillator-per-voice poly with cross-modulation and a different filter from the Juno | Egyptian Lover rig (Jupiter-8) and "Planet Rock" (Prophet-5) are in the Crate Crew's reserve list, "as his general rig, not a per-track credit". Open: OB-Xd, GPL-3.0; webOBXD (an OB-X, not a Jupiter or Prophet); "Pro-54" Cmajor patch with no licence found; Surge XT, GPL-3.0 (`round4-O2.md`). Documents: not researched | 7 | large |
| **Wavetable or PPG-class synth** | Evolving spectral movement; none of the present voices has it | Vital (GPLv3 plus commercial; its free presets are not redistributable) is the only open wavetable synth named. PPG-class documents and emulations: **not researched** | 9 | large |
| **Vocoder** | A filter-bank vocoder that takes a synth as the carrier and a voice or any audio track as the modulator; part of the electro sound | Egyptian Lover's rig lists an SVC-350 vocoder and "Needle to the Groove" by Mantronix a vocoder (Crate Crew reserve list). No open emulation is named in any file. Documents: **not researched** | 5 (rank rises once audio recording exists) | medium: a band-pass bank and envelope followers in a worklet, plus a second input to a track (the key input E1 is building for the compressor may be reusable; check with E1) |

### 3.2 Processors

E1 is building the keyed compressor, the true-peak limiter, a plate and a room reverb, so those are not listed.

| Candidate | What it adds that the set lacks | On record | Rank reason | Size (guess) |
|---|---|---|---|---|
| **Parametric EQ with a spectrum display** | `eq3` is three bands. Every mix needs a four to six band EQ with a high-pass and a drawn curve; the spectrum is how you find the 300 Hz to 1 kHz excess the Guidance work chased | A six-band `peq` was designed in the gear report (names `bNtype`, `bNfreq`, `bNgain`, `bNq`, `bNon`; the Audio EQ Cookbook, a W3C note) and is not in `Processors.types()`. The master chain already has an analyser (`host.analyser()`) to feed a display. References: ZL EQ (AGPL-3.0), FreeEQ8 (GPL), Spectrum Thief and TDR Nova (free, closed) | 1 | medium |
| **Tape or BBD delay character** | The `delay` has tempo division, ping-pong, feedback filters in the loop and a modulation depth and rate. A tape or BBD mode adds the loop's saturation, high-frequency loss with each repeat, wow and flutter, and clock-noise for the dub and techno repeats | Chow Tape Model, GPL-3.0, listed as a reference; BBDDelay (BSD-3-Clause, a `THIRD_PARTY.md` row exists) and the BBD files of Hera (ISC) in `RESEARCH.md` "HVT-106"; the Juno chorus already uses a BBD model (`classics-processor.js`: `BBDF`, `BbdInput`, `BbdLine`) | 2 | small to medium (extend the existing unit with a `character` switch) |
| **Bitcrusher and sample-rate reducer** | Lo-fi drum and sample character (12-bit and low-rate sampler sound), useful on the pad machine's pads | **Not researched** | 3 | small (a worklet; the effect is a few lines) |
| **Transient shaper** | Attack and sustain control on drums and sliced loops without changing the level of the whole sound; the pad machine will need it | **Not researched** | 4 | small to medium (two envelope followers and a gain) |
| **Phaser and flanger** | Sweeping modulation for builds. The present `chorus` has `rate`, `depth`, `base` and `invert`; a flanger is close to it with feedback and a shorter delay, a phaser an all-pass chain | **Not researched** | 5 | small each |
| **Gate** | Cleaning drum and vocal tracks, rhythmic gating of pads | LSP Plugins (LGPLv3) is named as a dynamics suite with free sidechain compressors (`round4-O2.md`); a gate is not named. **Not researched** | 6 | small, and smaller once E1's key input exists |
| **Spring reverb** | A distinct reverb colour for dub and drum hits; `plate`, `room` and the present `reverb` are all diffuse | **Not researched** | 7 | medium |
| **Multiband compressor** | Taming the low end separately from the highs on a bus or master; E1's compressor is single band | **Not researched** | 9 | medium (crossovers and three keyed compressors) |
| **Chorus ensemble** | An ensemble effect for a string machine | The Juno chorus exists; an ensemble differs (three delay lines at fixed phases); **not researched** | 10 | small |
| **De-esser** | Sibilance control on a live vocal | **Not researched** | 8 (after recording exists) | small to medium |
| **Tuner** | Pitch readout for a live instrument track | `Programs.detectPitch` (YIN, within 3 cents on 41 to 1046 Hz per `RESEARCH.md` "The sampler") and `host.detectPitch` exist; a tuner is a display over them | 11 (after recording exists) | small |

### Part 3: ranked list for work orders

1. **Parametric EQ with a spectrum display** (`peq`). Medium. Effects team.
2. **Tape or BBD character on the delay.** Small to medium. Effects team.
3. **Bitcrusher and sample-rate reducer.** Small. Effects team; meets the pad machine.
4. **Transient shaper.** Small to medium. Effects team; meets the pad machine.
5. **SH-101-class mono synth** (HVT name to be chosen). Large. Needs a lead; the first documents to find are the owner's manual and service notes (the Roland hosts that hold them are refused from this machine, per `ROADMAP.md`; ask the owner).
6. **Four-operator FM synth** (DX100 class). Medium to large. A Pages or 106 lead.
7. **Phaser and flanger.** Small each.
8. **Gate**, after E1's key input. Small.
9. **Vocoder**, after the key input and, preferably, recording. Medium.
10. **String machine, spring reverb, multiband compressor, de-esser, tuner, TR-606, Jupiter or Prophet class, wavetable.** Each after the items above; the de-esser and tuner after recording.

---

## Part 4. A proposal for the blank start

### 4.1 What the app does today when it opens

`index.html` shows an overlay with the mark RECUT, the sentence "Browsers start audio only after a click." and one button, **Start audio**. Behind it `Host.create` has already chosen the Guidance document (`host.js` line 292, `Song.document()`), unless `?song=v2`. The click starts the audio context and builds that song (200 bars), then `Project.restoreAsync` replaces it with the last autosave if one exists (`app.js` `afterStart`). **New** in the bar makes a kick and bass song (U3). (Read.)

### 4.2 Is an empty document valid today? (measured)

| Document | Result |
|---|---|
| zero tracks, zero sections | Loads, saves, parses and builds in Node. In the app the **System Editor fails to mount** (finding 1); Step View, Mixer and Sections show empty views; Play does nothing; Export and render reject "empty range"; and no section can be added, so the document cannot be repaired from the interface |
| zero tracks, one section of 8 bars | Valid everywhere I tried: all four views, play, `+ track`, add the TR-808 kit, click a step, add an audio file through `host.addAudioTrack`, save and parse, export, render. No console error |
| one track, zero sections | The same failure as the first row (the track has nowhere to play) |

So **a truly empty document is "no tracks and one section"**, and the code should treat one section as a rule (editor refuses to delete the last; `SongDoc.load` adds a default section when a file has none) and also guard the System Editor against zero (older or hand-edited files).

### 4.3 The start screen

The start overlay becomes the start screen. Every choice is a button that starts audio (it is the user gesture the browser needs) and then does its action, so there is still one click before sound is possible.

```
+-----------------------------------------------------------------+
|  RECUT                                                          |
|                                                                 |
|  Continue "Night drive"  (autosaved 12 minutes ago)    [Open]   |  <- only when an autosave exists and differs from the last save
|                                                                 |
|  [ Import a record ]   Take a track apart: tempo, stems,        |
|                        notes, then rebuild it with machines.    |
|  [ Start with machines ]  Pick machines, write patterns.        |
|  [ Open a project ]    Find a .recut.json file.   Recent: ...   |
|  [ Open the demo song ]  A 200-bar electro track to look at.    |
|                                                                 |
|  Audio starts when you choose.   Settings   About               |
+-----------------------------------------------------------------+
```

Notes on the screen:
- The sentence under the mark says what happens, not what the browser does.
- "Continue" is the first choice only when `Project.autosaveInfo()` (new) reports a document that is not the last saved one; otherwise the screen has four choices.
- "Recent" lists the last five opened or saved files that a shell can reopen by path; the browser lists names only and says that a file must be chosen again (finding 8's reason).
- Keyboard: arrows move between the choices, Enter chooses, Escape does nothing (there is nothing behind it). The first choice has focus. Focus order and roles are those of the present overlay (`role="dialog"`, `aria-modal`).
- **New** in the toolbar opens this same screen as a dialog, with a fifth choice, "Blank song" (below), instead of making a kick and a bass directly.

### 4.4 What each choice leads to in three clicks

| Choice | Click 1 | Click 2 | Click 3 | Lands on |
|---|---|---|---|---|
| **Import a record** | the card (audio starts) opens the import flow already built (`ImportView.importTrack`): the file picker, or a drop target in the dialog | the file; if the separator is installed (`RecutShell.separate` or `/api/separate`) a "Separate stems" box is on by default, else the dialog says stems can be skipped or supplied | **Start** (progress, with Cancel) | The System Editor on a new document: the original or its stems as audio tracks, the reference lane, A/B ready, the Report one click away (U3's landing). Today the same flow is reached from `Import…` after the song has loaded |
| **Start with machines** | the card shows a list with check boxes: HVT-808 kit, HVT-909 kit, HVT-303, HVT-D, HVT-106, Sampler (pads, when built), Audio track, "Add later" | tick one or more | **Add** (one undo step: the tracks, one 8-bar section `A` that plays each, 120 BPM) | The Step View on the first new track, with a status line "Click a step to write; press Space to play". An option "with a starter pattern" fills each machine's first variant from `Presets.patterns` (original factory patterns) so that Space makes a sound at once |
| **Open a project** | the card shows Recent and a file button | the file or the recent entry | none (restore, missing-audio check, `Re-add…` toast as today) | the view that was last used (`hv.view`) |
| **Open the demo song** | the card loads `Song.document()` | none | none | the System Editor, with a toast naming it as the demo |
| **Blank song** (from New only) | an empty document: no tracks, one section `A` of 8 bars, 120 BPM, the delay and reverb returns | `+ track` (a message in the empty System Editor says so) | pick a machine | the System Editor with the new tracks |

Click counts are counted from the open page; "Start audio" no longer exists as a separate click.

### 4.5 Templates worth shipping (original content only)

Each is a `.recut.json` under a new `app/assets/templates/` with a manifest read through `assets.js` (the module already reads `<assets>/manifest.json`). All patterns are written for the project (the `presets.js` header says its factory presets and patterns are original work). No sample, recording or pattern from a record is included (rule 7). Nobody has listened to any of them.

1. **Blank**: no tracks, one section, 120 BPM, returns.
2. **Drum machine, 808**: the TR-808 kit, 8-bar loop, empty patterns, and a variant with a factory pattern.
3. **Drum machine, 909**: the same for the TR-909 kit.
4. **Acid line**: an HVT-303 track with a factory pattern and one kick.
5. **Mono bass and drums**: the SH-101-class synth once built; until then the HVT-D.
6. **Sampler session**: an empty pad machine and a drop prompt (once built).
7. **Record a part**: one audio track armed, metronome on, a four-bar count-in (once recording exists).

### 4.6 What must change in the code

| File | Change | Size | Owner |
|---|---|---|---|
| `app/ui/app.js` | `bootMain` passes a blank `opts.doc` to `Host.create` so that `Host.start` builds nothing the user did not choose (the demo loads only on request); the start overlay's logic (`setupGate`, `afterStart`) becomes the start screen and its actions; `doNew` opens the dialog instead of `newSongDocument()`; `newSongDocument` is replaced by a call to `SongDoc.blank()`; a `?start=` URL parameter for tests; an empty-state message when the song has no tracks | medium | D1 or the shell owner (`app.js` has no named owner after the Studio Crew round; ask the coordinator) |
| `app/index.html` | The overlay's markup (body only; N1 edits the head) | small | same |
| `app/engine/songdoc.js` | `SongDoc.blank(opts)` (one section, no tracks); editor methods `addSection`, `removeSection` (refuses the last), `renameSection`, `resizeSection`, `moveSection`, `duplicateSection` (all one undo step, referenced by name in `play`, `set`, `ramp`, `fx`, the loop; the same bookkeeping `removeTrack` does at line 501); `load` adds a default section when a file has none; `addTrack` takes an optional section to start playing in | medium | D1 |
| `app/engine/host.js` | `transport.play()` on a song with no bars returns false and emits a notice the interface can show; `exportAudio` and `render` say "There is nothing to export: the song has no bars" in place of "empty range"; templates and blank through `loadDocument` need no change | small | D1 |
| `app/engine/project.js` | `Project.autosaveInfo()` (name and time without a full parse), a recent list (`recent()`, `addRecent()` in localStorage, and in Electron's app data), `templates()` through `Assets` | small to medium | D1 |
| `app/ui/system-editor.js` | Guard `si < 0` in `update` (about line 1213) and any other `d.sections[si]` use; an empty state in the track list ("Add a machine, drop an audio file, or import a record") | small | D1 (in the file now) |
| `app/ui/step-view.js`, `mixer-view.js`, `clip-view.js` | A short empty-state message each (they mount and show an empty list today) | small | their owners |
| `app/assets/templates/` and `app/assets/manifest.json` | New templates and a manifest entry; content by whoever holds the pattern presets (`presets.js`: Showroom Crew's W1) | small | Desk or the Showroom lead |
| `app/CONTRACT.md` | Record the one-section rule and the new editor methods | small | coordinator |

### Part 4: ranked list for work orders

1. **Guard the System Editor against zero sections, and make Play and Export explain** (small; D1; same as Part 1 item 1).
2. **`SongDoc.blank()`, section editing and the one-section rule** (medium; D1; same as Part 2 item 1).
3. **Start screen and the New dialog** with the four choices and Blank (medium; shell or app owner).
4. **Blank `opts.doc` at boot, demo on request** (small; with item 3).
5. **`autosaveInfo`, recent list and the "Continue" choice** (small to medium; D1).
6. **"Start with machines" picker with an optional starter pattern** (small to medium; the System Editor and Showroom owners).
7. **Templates and their manifest** (small; after items 2 and 6; Desk or Showroom).
8. **Empty-state messages in the four views** (small).
9. **Record and sampler templates**, once those machines exist (small each).

---

## Appendix: what I did not check

- No packaged Electron build was run. The shell's behaviour in 1.10 is read from `main.js` and `preload.js` and from `ROADMAP.md`.
- I did not run the app in Firefox or Safari, on a phone, with a screen reader, or with a MIDI or audio interface. Statements about their support are from memory and are marked.
- I did not read the full text of `CONTRACT.md` past its Host, Project and the sections named; the sizes for contract changes assume the contract's rule that the UI talks only to `Host`.
- I did not count undo memory use, the CPU cost of sixteen sampler tracks, or the size of an autosave.
- The sources named in Part 3 are as the repository's files state them; I did not open any outside page.
