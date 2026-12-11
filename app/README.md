# app/

The ReCut program: a remix DAW in plain JavaScript with no bundler. The same `app/index.html` runs in a browser and in
Electron. For what ReCut is and how to run it, read the root `README.md`. This file is for people changing the code. The
module contract (load order, one owner per file, the Host, Project, Widgets, Faces, Windows, SystemEditor and StepView
interfaces) is `app/CONTRACT.md`; the decisions behind the app are in `prd.md` section 6b; the build plan is
`docs/plans/2026-10-23-desktop-build-plan.md`. Version 0.2.0.

## Folder layout

```
app/
  CONTRACT.md          module contract and file ownership (the coordinator owns it)
  README.md            this file
  index.html           the page for the web and for Electron; the script load order is here
  package.json         scripts: start (electron .), web (the repo's server), pack, dist, dist:linux, dist:mac, dist:win, icon
  engine/              audio engine, song document, Host and Project (plain globals)
  ui/                  views, widgets, faces, panels, device windows, the app frame
  analysis/            the element classifier and its report (dsp.js, features.js, decide.js, drumlib.js, fit.js, report.js)
  shell/               Electron: main.js, preload.js (the RecutShell bridge), files.js, separation.js
  solo/                the instrument pages: 303, d, 106, 808 and 909 on the shared framework solo.js
  assets/              brand/ (the logo; its README), tr909-robroy/ (the Rob Roy set, own terms, never modified),
                       manifest.json (which optional sets this copy carries, read by engine/assets.js)
  build/               make-icon.js, icon.png and entitlements.mac.plist for electron-builder
  electron-builder.config.js   packaging (docs/BUILD.md)
tools/                 serve.js, the checks, solo-bundle.js, render.js, score.py, drums-score.js, separate.py, setup-separation.sh
```

`tools/serve.js` serves the repository root with COOP and COEP headers, and also answers `/api/separate` so a browser can
split a file into stems on the local machine (`tools/setup-separation.sh` installs the Python side). Nothing in `app/`
uses `SharedArrayBuffer`.

## Run

Web: `node tools/serve.js` from the repository root, then `http://localhost:8000/app/` (the instrument pages are in
`app/solo/`). Desktop: `cd app && npm install && npm start`. Set `RECUT_URL=http://localhost:8000/app/index.html` before
`npm start` to load the dev server instead of the `recut://app/` scheme. `window.RecutShell` exists only in Electron
(`shell/preload.js`). Keys are set in `ui/app.js`: Space plays and pauses, Tab switches within a pair of views, Alt or
Ctrl/Cmd with 1 to 4 picks a view, Ctrl/Cmd+comma opens Settings, Ctrl/Cmd+Shift+E opens Export, V hides the device windows,
Ctrl/Cmd+Z undoes, Ctrl/Cmd+S saves, Ctrl/Cmd+O opens.

## Checks

`tools/run-checks.sh [--fast]` runs `engine/selfcheck.js` and every `tools/*-check.js`. Run checks directly and read the
exit code (a pipe to `tail` hides it). The counts on 10 December 2026, measured by the coordinator, are in the root
`README.md`. The checks use fake DOMs and fake audio contexts where their headers say so; `tools/browser-check.js`,
`export-check.js` and `importer-check.js` start headless Chromium, and `sampled909-check.js --browser` does too.
`tools/drums-score.js` is not a check: it exits 1 while any of its rows fails (86 pass, 19 fail).
They compare numbers, not sound.

## Module map

| Module | Role |
|---|---|
| `engine/core.js` | `Kit` helpers (`setV`, `lin`, `expo`, `target`, `defineParams`, `mtof`, noise and shaper utilities). Differs from the archive's copy in one added chord-table entry (`m11f`) and the header. |
| `engine/synths.js` | `Synths.create(ctx, type, opts)`: instruments with `trigger`, `set`/`get`, `panic`, `dispose`. Includes the sampler (not in `Synths.types()`), its program path and `fm`; falls back to `Drums` and `Classics`. |
| `engine/programs.js` | `Programs`: sampler programs as plain data. SFZ parse and write, the file-name parser, auto-map, slicing, YIN pitch detection, WAV metadata. No AudioContext; runs in Node. |
| `engine/drums.js` | `Drums`: 27 TR-808 and TR-909 voices on the `Synths` API. The 909 hats, ride and crash are rendered once per context into buffers, or played from the owner's chip images (`loadRom`, `romStatus`, `unloadRom`, `loadRomsFrom`). |
| `engine/sampled909.js` | `Sampled909`: the 909's eleven voices played from the Rob Roy set (`sampledOf`, `synthOf`, `load`, `available`, `loadFiles`). |
| `engine/assets.js` | `Assets`: reads `assets/manifest.json` and loads only the sets it lists (`ready(ctx, doc)`); awaited by `Host.start` and `Sequencer.render`. |
| `engine/worklets.js`, `engine/classics.js`, `engine/worklets/classics-processor.js` | `Worklets` and `Classics`: the RC-303 (`tb303`, filter tiers `draft` and `circuit`), RC-D (`modeld`) and RC-106 (`juno`) as AudioWorklet instruments with a plain-node fallback. The worklet must be loaded on a real context: `await Worklets.load(ctx)`. |
| `engine/processors.js` | `Processors`: effect units and channel strips: filter, saturator, delay, reverb (generated impulse or Freeverb), eq3, compressor, limiter, sidechain, widener, chorus. |
| `engine/audiotrack.js` | `AudioTrack`: audio tracks with clips on the grid, not time-stretched. |
| `engine/importer.js` | `Importer`: import a track and its stems, analysis, loudness. |
| `engine/presets.js` | `Presets`: factory and user patches, kits and patterns; validation, storage, text import and export, `Presets.menu`. |
| `engine/songdoc.js` | `SongDoc`: the song as one JSON document (sparse step cells, variants, `v: 1`, the audio map, programs) and an editor with undo per gesture. |
| `engine/sequencer.js` | `Sequencer`: lookahead scheduler, tracks, sends, parameter paths, holds, the arrangement chase, chunked offline `render`, `wav`. |
| `engine/song.js` | `Song.GUIDANCE` (frozen), `Song.GUIDANCE_V2`, `Song.document()`, `Song.documentV2()`, `Song.build(seq, docOrDef)`. |
| `engine/host.js` | `Host`: the one object the UI talks to (transport, parameters, devices, meters, document and editor, bypass, audio, programs, render, export, `audition`). |
| `engine/project.js` | `Project`: serialize, parse, save, open, bundles (a folder with the audio beside the document), `importTrack`, `pickAudio`, `pickFiles`, `importProgram`, autosave and restore. |
| `engine/selfcheck.js` | Node self-check of the engine and the Host. |
| `ui/widgets.js`, `ui/theme.css` | `Widgets` (knob, slider, toggle, select, steps with gesture phases, meter, curve) and the colour tokens. |
| `ui/faces.js`, `ui/facedefs.js` | `Faces`: the registry and definitions of device faces, `Faces.lint`, the fallback. |
| `ui/panels.js`, `ui/panels.css` | `Panels`: the hardware-style panels (RC-808, RC-909 with its voice source, RC-303, RC-D, RC-106) and the drum machines' pattern bank. |
| `ui/system-editor.js`, `ui/step-view.js`, `ui/mixer-view.js`, `ui/clip-view.js` | The four views. `clip-view.js` is the Sections view. |
| `ui/windows.js` | `Windows`: device windows (in-page on the web, child windows in Electron), link modes, tile, cascade, the Preset menu; opens on the panel or the controls as `Settings.get('view.deviceOpen')` says. |
| `ui/export-dialog.js`, `ui/settings.js`, `ui/import-view.js`, `ui/views.css`, `ui/import-view.css` | `ExportDialog`, `Settings` (tabs audio, appearance, view, about), `ImportView` (the import dialog, the report, the reference lane). |
| `ui/app.js` | Frame, control bar, view switch, keys, the start gate, New, open, save, export, relink. |
| `solo/solo.js` and the page files | `Solo.boot(opts)`: the framework of the instrument pages (the `sections` option is for the drum machines); one page per instrument. |
| `shell/main.js`, `shell/preload.js`, `shell/files.js`, `shell/separation.js` | The Electron main process, the `RecutShell` bridge (dialogs, file reads, device windows, ROM import) and the stem-separation runner (also used by `tools/serve.js`). |

## Sampler

A sampler track plays audio from the song document, either a single buffer or a program: zones that map keys and
velocities to regions of one or more files (`doc.programs[id]`, plain JSON). Contract: `CONTRACT.md`, "Sampler" and
"Sampler programs".

- Add one from the System Editor: drop an audio file, several files, a folder or an `.sfz` on the track list, or use "+ track": Sampler track from file, from folder, or Import SFZ. From code, `host.addSampler(file, opts)` and `host.importProgram(sfzFile, opts)`.
- A region has key and velocity ranges, root, tune, pan, gain, round robin (`seq`, `seqLen`, `lorand`, `hirand`), loops (`none`, `oneshot`, `continuous`, `sustain`, with a crossfade baked into the buffer), envelopes, a filter, LFOs, choke groups (`off_by`) and polyphony. Opcodes the engine does not play are kept in `extra` and written back on SFZ export.
- Files are mapped by name first (`Snare rr3.wav`, `Piano C4 v100.wav`), then by pitch (`Programs.detectPitch`).
- The project file stores references to audio files, never the bytes. A reference whose bytes are not loaded plays silence and is listed by `Project.missing(host)`; adding a file with the same name relinks it. In Electron a stored path is read again; on the web the user adds the file.
- The face (`ui/facedefs.js`) has a waveform with offset, end and loop handles, a zone map of 128 keys by 127 velocities, a region panel, and Load SFZ, Map folder, Slice, Export SFZ and Re-detect pitch.

## Drum machines

`engine/drums.js` holds 27 voices: sixteen for the TR-808 (`bd808 sd808 cp808 ch808 oh808 cy808 cb808 lt808 mt808 ht808
lc808 mc808 hc808 rs808 cl808 ma808`) and eleven for the TR-909 (`bd909 sd909 lt909 mt909 ht909 rs909 cp909 ch909 oh909
cr909 rd909`). "+ track" offers an RC-808 kit (nine tracks), an RC-909 kit (eleven), a sampled RC-909 kit and a "Drum
voice…" submenu. Each parameter row in a voice's spec has a `basis`: `manual` (the service notes' tables), `paper` (the
Werner papers, CC BY), `source` (constants read from andremichelle/tr-909, AGPL-3.0-or-later, cited by file and line in
the code) or `prior` (a guess; the control shows a dotted ring).

The 909 has three sources, chosen at the top of its panel: synthesized; sampled (`engine/sampled909.js`, the Rob Roy set,
each knob picks the nearest recorded setting); and ROM (`Drums.loadRom(bytes)` takes the three 32 KB chip images,
identified by CRC32 and SHA-1; the `rom` row on `ch909`, `oh909`, `cr909` and `rd909` plays the chip when loaded). The
switch lives in `ui/panels.js`; each change that alters the document is one undo entry. The 909 page reads the manifest at
the first tap and opens on the most real source present for each voice. To bundle that page,
`node tools/solo-bundle.js app/solo/909.html --test --asset-dir assets/tr909-robroy=app/assets/tr909-robroy --write-file 'assets/manifest.json={"tr909-rom":false,"tr909-robroy":true}'`.

## Offline render and export

`Sequencer.render` renders offline in two-bar chunks (it schedules two bars ahead and suspends once per bar); 48 bars took
about 13 s in headless Chromium, against 115 s before the change. A full 200-bar render has not been timed since.
`Host.exportAudio` and `Project.exportAudio` write the mix, stems or chosen tracks; every file of one export has the same
length and starts at the same bar. `tools/render.js` renders sections through a page and `tools/score.py` measures them
(`tools/README.md`).

## What is unverified

- Sound. No instrument has been compared with a real unit by ear or with a recording; nobody has listened to the sampler, the `fm` instrument, the processors or the 909's sampled and ROM sources in a considered way. The drum scorer's baseline is 86 rows passing and 19 failing.
- A real sample library has not been loaded into the sampler. Real pointer drags on the zone map, waveform handles and System Editor have been tested with simulated events only.
- Electron on macOS and Windows, the native open and save dialogs, and `pickDirectory`, `readRoms`, `importRoms` and `makeDirectory` in Electron. Electron has run on Linux under Xvfb only, and the packaged build predates the rename to ReCut.
- A full 200-bar export; the build workflow (`docs/BUILD.md`).
- The app on a phone: the toolbar folds below 760 px, and the instrument pages are the phone version.
- Kits and patterns on a sampled 909 kit (`Presets.machineOf` knows the synthesized types only), and `assets.js` asks for the Rob Roy set when the manifest cannot be read.
- Licence rows: `THIRD_PARTY.md` has a row for each port named above; check it when adding code from another project.
