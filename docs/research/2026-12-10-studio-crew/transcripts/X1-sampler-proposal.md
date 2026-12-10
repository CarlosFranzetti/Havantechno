# X1: sampler machine and audio track with recording (read and propose)

Written 2026-12-10 11:55 EST (16:55 UTC) by X1, Sampler lead, Studio Crew. First piece: read and propose only. I changed no code and ran nothing (no check, no server, no browser, no network). Every statement below comes from a file I read; the file and line are given. Where I could not find or did not read something, it says so.

The owner's words (10 December): "we're going to add a sampler machine and use that for repetitive samples but also have a audio track should there be a live vocal part or any sort of live instrumentation".

## 1. What exists today

Paths are under `/home/user/recut/`. "Checks" lists only what I saw named in the files I read; I did not run any of them.

| Capability | Where | How it is stored in the document | How the user reaches it | Checks that cover it |
|---|---|---|---|---|
| Sampler instrument, single-file path: one slice of a decoded buffer per hit, with `start`, `end`, `pitch`, `attack`, `release`, `loop`, `choke`, `level` | `app/engine/synths.js` 995-1057 (`BUILD.sampler`: spec 996-1014, `trigger` 1017-1055); created by name only, kept out of `Synths.types()` (1061, 1091) | A track `{type:'sampler', inst:'sampler', params:{buffer: <id>, ...}}`; `songdoc.js` 166-175 (`normSampler`) | "+ track" menu, or drop an audio file on the System Editor track list: `system-editor.js` 952-1035, `host.addSampler` at `host.js` 824-836 | `tools/synths-check.js` section 7 (line 259 on), `app/engine/selfcheck.js` (33 lines mention sampler; I read 560-620 and 870-880 only) |
| Sampler instrument, program path: regions, key and velocity ranges, 38 flat params incl. `gate`, filter, envelopes, LFO, `poly`; SFZ import and export, folder auto-map, slicing, pitch detection | `synths.js` 699-992 (`programTrigger`, I read only the header and the spec); `app/engine/programs.js` (not read, described by `CONTRACT.md` 198-232 and `docs/manual/machines/sampler.md`) | `doc.programs[id]`, track `params.program = id`; `songdoc.js` 209-232 | System Editor drop of several files or a folder or an `.sfz` (`system-editor.js` 987-1035), "+ track" menu entries, the sampler face's "Load SFZ", "Map folder", "Slice" (`sampler.md` 17-25) | `tools/synths-check.js`, `tools/faces-check.js`, `selfcheck.js` 873-880 and 907 on |
| Choke groups | `synths.js` 666-688 (registry `chokeGroups(ctx)`, per context, across instances); used in the single path at 1035-1036 and 1049-1054 | `params.choke` string; the face offers `'', 'A','B','C','D'` (`facedefs.js` 943) | Sampler face, section "voice" (`facedefs.js` 949) | `synths-check.js` line 322 ("a hit stops the live voice of the same group in another sampler") |
| Sampler face (not a panel): waveform hero with start, end and loop handles, zone map, region panel, five control sections | `app/ui/facedefs.js` 939-949 (`Faces.define('sampler', ...)`); `sampler.md` 7-9 says "The sampler has no hardware-style panel" | Writes track params through `host.setParam` | Opens in the device window | `tools/faces-check.js` (16 lines mention sampler) |
| Audio files as references | `host.js` 733-748 (`store`), 749-759 (`loadAudio`), 785-805 (`reloadAudio`); `songdoc.js` 193-208 (`normAudio`) | `doc.audio[id] = {name, src, duration, sampleRate, channels, hash?, meta?, analysis?}`; never bytes. Keys not in `AUDIO_KEYS` (194) are dropped on load | Any import path | `selfcheck.js` 562-620 |
| Reload of missing audio | Web: URL or relative path through fetch (`host.js` 791); Electron: `RecutShell.readFile(src, {base})` (792-797); `app/shell/main.js` 297-312 serves only audio extensions up to 1 GiB. Otherwise listed missing and the track stays silent | `src` string | "Re-add sample..." button on a sampler window with a missing file: `app/ui/windows.js` 157-204 | `selfcheck.js` 593-614 |
| Audio track with clips, played on the timeline | `app/engine/audiotrack.js` 1-113 (`AudioTrack.create`, `onStep` 89-106); called by the sequencer at `sequencer.js` 564; built for a def of type 'audio' at `sequencer.js` 187 | `{name, type:'audio', inst:'audio', gain, pan, clips:[{audio, bar, offset, length, gain}]}`; `songdoc.js` 176-192, 531-565 (`addClip`, `moveClip`, `trimClip`, `setClip`, `removeClip`, one undo step each) | Only "Import audio" in the Export dialog: `export-dialog.js` 474-490, `host.addAudioTrack` at `host.js` 1910-1923; and the import pipeline, which puts stems on audio tracks (`host.js` 1445 and 1453, not read in detail) | `tools/export-check.js` sections 2 and 4 (lines 119 and 156) |
| Clips drawn on the timeline | `system-editor.js` 568-660 (`audioClips`, `drawClips`; row class `audio`, 52 px high) | read from `track.clips` | System Editor rows | `tools/system-editor-check.js` (18 lines mention sampler or audio; not read) |
| Clip editing in the interface | **Not found.** A search of `app/ui/*.js` for `moveClip`, `trimClip`, `setClip`, `removeClip`, `addClip` returns nothing. The editor operations exist (`songdoc.js` 535-565) and nothing calls them from the UI | | | `export-check.js` calls them at editor level (section 2) |
| Playing one note on a live instrument | `host.js` 553-560 (`host.audition(track, {midi, vel, dur})`; midi defaults to 48, which is the sampler single path's unshifted note: `synths.js` 1029-1031 uses `ev.midi - 48`) | none | Panels (keyboards) | not looked up |
| Hardware-style panel registry and the drum-machine panel | `app/ui/panels.js` 758-777 (`Panels.define/for/render`); shared machine logic 821 on (`machine(P, cfg)`); RC-808 definition 1310-1526; Recut logo `P.brand` (707) | Pattern bank is variants A to P on every kit track (808-818); accents are `cell.acc` | A drum voice's device window opens on its panel first | `tools/panels-check.js` |
| Audio output and context options | `host.js` 1925 on (`setAudioOptions`, `audioOptions` reports `baseLatency`, `outputLatency`, `canSetSink` per `CONTRACT.md` 107); `outputDevices` at `host.js` 2006-2011 calls `getUserMedia({audio:true})` and stops it at once, only to get device labels | `Settings` keys `audio.*` (`CONTRACT.md` 287) | Settings dialog, Audio tab | `selfcheck.js` 1342 on |
| Microphone permission in the desktop shell | `app/shell/main.js` 131-151: `'media'` is granted to the app's own origin for audio, refused for video; `app/electron-builder.config.js` 47: the macOS usage string says "Recut asks for audio access only so that it can list your audio output devices by name. It does not record." `app/build/entitlements.mac.plist` line 4 comment says audio-input is there for the device list | | | `tools/shell-files-check.js` (not read; I do not know whether it covers permissions) |
| Writing a file from the page in Electron | `app/shell/files.js` 4-11 and 134-137 (writes only inside folders granted by `pickDirectory` this run, or the app-data folder; `makeDirectory` follows the same rule); `preload.js` exposes `writeFile`, `copyFile`, `makeDirectory`, `appDataPath`, `readAppData`, `writeAppData` (per `CONTRACT.md` 164 and the `main.js` handlers at 390-442) | | | `tools/shell-files-check.js` |
| Bundles keep audio with the project | `project.js` 545-580 (`saveBundle`): a file with no readable path is written as 32-bit float WAV of its decoded audio (line 577) | `doc.audio[id].hash` | Project menu (not read) | `export-check.js` section 4 |
| Recording from an input | **Not found.** Search of `app/` for `getUserMedia`, `MediaRecorder`, `mediaDevices` finds only `host.js` 2006-2011 (labels) and `selfcheck.js` 1342 (the outputDevices test). No capture node, no recorder worklet (`app/engine/worklets/` holds `classics-processor.js` and `fx-processor.js`, listed in `worklets.js` 20). `ROADMAP.md` line 99 says the same ("Not started") | | | none |
| A sampler "machine" (pads) | **Not found.** `Panels.keys()` as defined in `panels.js` are rc808, rc909, rc303, rcd, rc106 (defines at 1310, 1807, 2104, 2874, 3065). No pad grid anywhere in `app/ui` that I found; I searched `panels.js` and `facedefs.js` by name only | | | none |

What is not found and what I did not read (so you can discount accordingly): `app/engine/programs.js` and `synths.js` 699-992 beyond headers; `app/ui/step-view.js` and `mixer-view.js` (I rely on `CONTRACT.md` 153-154 that the Step View is generic over tracks; I did not confirm it for sampler tracks); `app/ui/app.js` drop handling; the sampler face's handle code (`heroSampler`, `facedefs.js` 477-700); the team table in `docs/research/2026-12-10-studio-crew/BRIEF.md` (I read only its first 30 lines, so I do not know who owns `panels.js` this round); `memory.md`; `HISTORY.md`; `RESEARCH.md`; `prd.md` beyond lines found by search (D18 at line 117, "Audio in"); nothing under `local/` or `/tmp/claude-0/ref/`.

## 2. Gaps against the two features

### Sampler machine

1. No pad surface. The sampler is a face with sliders; there is no panel with pads, no model name, no step keys. (`sampler.md` 7-9; `panels.js` registry.)
2. Panel machinery is keyed by voice type, not by track. `machine(P, cfg)` and `P.voice(type)` find a device by `voiceType(d.type)` (`panels.js` 132-147, 824, 839). Every pad of a sampler machine has type `'sampler'`, so `P.voice('sampler')` returns the first one. A pad panel needs a way to name one track. This is the main code gap.
3. Single-file path lacks things a pad needs: `reverse` is in the spec but "accepted, not implemented yet" (`synths.js` 665, and the trigger at 1017-1055 never reads `P.reverse`); `gate` (play only while held) belongs to the program path only (`CONTRACT.md` 202, spec row at `synths.js` 1003; the single path ignores `ev.dur` unless `loop` is on, 662 and 1034); no filter, no pitch envelope on the single path.
4. Choke group names are four letters A to D in the face (`facedefs.js` 943); the engine accepts any string (`synths.js` 663).
5. No "audition a pad" path other than `host.audition` (exists, 553) and no "drop a file onto a pad". The track-list drop (`system-editor.js` 1286-1301) makes new tracks, it does not fill an existing one.
6. No grouping of 16 sampler tracks as one kit. `RC-909 kit (sampled)` is the precedent for adding eleven tracks in one undo step (`CONTRACT.md` 308); nothing like it for a sampler kit.
7. Kits and presets: `Presets` stores parameters (`CONTRACT.md` 246-262); a sampler kit is parameters plus audio references. Nothing covers audio inside a preset. Not solved here.
8. The drum-machine pattern bank (A to P variants, A/B sections) is written for tracks that share a section layout (`panels.js` 808-818). It would work on pad tracks once gap 2 is closed; not verified.

### Audio track and recording

1. No recording of any kind (section 1). Everything below is new: capture path, buffer handling, latency compensation, storage of the take, UI.
2. No UI for editing clips (move, trim, split, delete). The only way to get an audio track is Import audio, and a long file dropped on the track list becomes a sampler track, not an audio track (`system-editor.js` 1034: one file becomes a plain sampler).
3. Clips are not time-stretched (`audiotrack.js` 9-13). A recording made against the song's tempo is fine; a recording imported at another tempo drifts. Not caused by this work, but it limits "live part" use if the owner changes tempo after recording.
4. In the browser a recorded or imported file is not stored in the project: `doc.audio` holds `src` only (`songdoc.js` 193), reload needs a URL or the user re-adding the file by name (`host.js` 651, 785-805). The desktop shell can read paths and write files (`files.js`). So a take has no home on the web, which matters more for recording than for imports.
5. The desktop shell says it does not record (`electron-builder.config.js` 47). The permission handler already allows audio (`main.js` 136-150); the user-facing text and the owner's expectations do not match.
6. Latency: the Host reports `baseLatency` and `outputLatency` (`CONTRACT.md` 107) and measures the master chain's look-ahead latency once (`CONTRACT.md` 97, 19.3 ms in Chromium); it has no input latency and no round-trip measure. `ROADMAP.md` line 260 says "nobody has measured" monitoring latency in the browser's audio stack.
7. Document fields: `normAudio` drops any key not in `AUDIO_KEYS` except `meta` and `analysis` (`songdoc.js` 194-206). A new field on a take (when and how it was recorded) needs a change in `songdoc.js`, which `CONTRACT.md` 39 lists as not owned this wave: it goes through the Host owner.

## 3. Proposal: the sampler machine

### Name

Candidates in the family (RC-303, RC-808, RC-909, RC-D, RC-106): **RC-S** (S for sampler, one letter like RC-D), **RC-P16** (pads, sixteen), **RC-X** (the unknown quantity). My pick: **RC-S**, panel key `rcs`. The owner decides (section 5).

### What it is, in the document

Reuse the sampler track as it is. One pad is one sampler track, single-file path (`params.buffer`), exactly as `host.addSampler` makes it (`host.js` 810-818). The kit is sixteen such tracks marked as belonging to the machine. Reason: Step View, mixer, mute, solo, locks, send levels, choke and export all already work on tracks, and the RC-808 and RC-909 do the same (one track per voice). The alternative, one track playing a program with a key lock per step, was rejected: the program path reads `params.key` when a track has no `ev.midi` (`CONTRACT.md` 202), so one drum-style row per pad would need a key lock on every step. Possible later, awkward now.

Marking: two new fields on the track, nothing else.

```
{ name: "pad01", type: "sampler", inst: "sampler", family: "drums", gain: 0.8,
  machine: "rcs", pad: 0,                       // 0..15; new, optional
  params: { buffer: "kick_a", start: 0, end: 0, pitch: 0, attack: 0.002, release: 0.02, loop: 0, choke: "A", level: 1 },
  variants: { A: "................" } }
```

- Older files: no `machine` and no `pad`, so they open as plain sampler tracks with the face, exactly as today.
- Newer file in an older build: the track copy loop in `trackFromLegacy` copies every field except patterns and variants (`songdoc.js` 266), so the fields survive load and save and the older build shows the sampler face. I read that loop; I did not run a load.
- No new top-level document key. No change to `doc.audio` for this feature.
- `Panels.for` matches a device when `d.type === 'sampler'` and the document track has `machine === 'rcs'`. `match(device, host)` receives the host (`panels.js` 8, 771), so it can read `host.document()`.

### The panel (RC-S)

Landscape, like the RC-808: a 4 by 4 pad grid on the left, the selected pad's controls on the right, the 16 step keys along the bottom (piece 2). Recut logo through `P.brand`, model name RC-S, no other maker's marks.

| Control | Maps to | Exists in the single path? |
|---|---|---|
| 16 pads (click or touch) | `host.audition(track)` plays the pad (`host.js` 553; default midi 48 is the unshifted note); the click also selects the pad | yes |
| Pad shows its file name and a mini waveform; empty pad shows "drop or load" | `host.buffer(id)`, `host.audio()` | yes |
| Drop an audio file on a pad, or LOAD button on the selected pad | `host.loadAudio(file)` then set the pad's `params.buffer` (the face's buffer select writes the same string param: `facedefs.js` 943, 945; I did not read how it writes) | yes |
| Waveform with START and END handles | `params.start`, `params.end` (0 to 1 of the file; `synths.js` 996) | yes; the face's `heroSampler` already draws handles (`facedefs.js` 477 on, not read): reuse or copy its drawing |
| PITCH knob | `params.pitch`, -24 to 24 st (`synths.js` 997) | yes |
| LEVEL knob | `params.level`, 0 to 1.5 (1000); the pad's channel gain is the mixer's | yes |
| ATTACK, RELEASE knobs | `params.attack` 0.0005 to 10 s, `params.release` 0.001 to 20 s (998) | yes |
| LOOP toggle | `params.loop` (999): loops start..end until `ev.dur` | yes |
| CHOKE A, B, C, D, off | `params.choke` (999, registry 666-688) | yes |
| MODE: ONE-SHOT or GATE | `params.gate` (program path only today) | **new for the single path** (piece 3) |
| REVERSE | `params.reverse` | **spec row exists, not implemented in the single path** (`synths.js` 665) (piece 3) |
| Per-pad mute, add pad | `host.mute`, `P.addVoice`-like (new, see below) | yes |
| 16 step keys, running light, accent row, A/B and slot bank | the existing `machine()` logic (`panels.js` 821-1100) | needs the key change below (piece 2) |
| Tempo knob, start and stop | as the RC-808 | yes |

I propose no filter, LFO or per-pad pitch envelope on the panel. They exist on the program path and the face; a pad can be handed to the face ("more" drawer, as the other panels do for trimmers) later.

### Code changes, and who owns them

Owners are from `CONTRACT.md` 26-39, written in October. The Studio Crew's BRIEF has a newer team table that I did not read. The coordinator should assign these to the current owner of each file.

| File | Change | Piece |
|---|---|---|
| `app/ui/panels.js` | New `Panels.define('rcs', ...)`. Kit change: `P.voice(key)` and `machine(P, cfg)` take an optional `cfg.voiceKey(device)` that defaults to `voiceType(d.type)`; for pads it returns the track name. About six places: `panels.js` 132-147, 611-625 (`addVoice`), 824, 839, 1115 (`addButton`), plus the portrait layout (1183 on). I have not read `machine()` through its end, so this count is an estimate | 1 and 2 |
| `app/ui/panels.css`, `app/ui/theme.css` | Pad and key styles if the SVG needs any | 1 |
| `app/ui/system-editor.js` | "+ track" menu: "RC-S kit (16 pads)": one undo step adds sixteen empty pad tracks (as "RC-909 kit (sampled)", `CONTRACT.md` 308) | 1 |
| `app/engine/host.js` | `host.addSamplerKit({pads, names})` (adds the tracks in one `ed.group`, one commit); a `host.setPadFile(track, source)` that is `loadAudio` plus the buffer param in one undo step | 1 |
| `app/engine/songdoc.js` | Nothing required: the fields pass through. If the owner wants them validated (`pad` an integer 0 to 15, `machine` a string), a small `normSampler` addition | 1, optional |
| `app/engine/synths.js` | Single path: `reverse` (use `Synths.reversed`, exported at line 1094) and `gate` (end the voice at `ev.dur` when `gate` is on). Defaults keep today's sound | 3 |
| `app/ui/facedefs.js` | Nothing in piece 1. Piece 4: kit "more" drawer | 4 |
| `app/ui/windows.js` | A pad track's device window opens on the panel first; I believe this happens for any device whose `Panels.for` answers (`windows.js` and `CONTRACT.md` 290), not checked | 1 |
| `tools/panels-check.js` (new section), `tools/synths-check.js` (reverse and gate rows), `app/engine/selfcheck.js` (save and load of a kit track with the new fields) | Check rows | each piece |
| `docs/manual/machines/` | `rc-s.md` and a line in `README.md` of that folder | 1 |
| `app/index.html` | Nothing (the panel is in `panels.js`) | |

### Check rows it needs (all headless in Node, the fake DOM and fake context the checks already use)

Piece 1:
- `Panels.for` answers `rcs` for a sampler device whose track has `machine:'rcs'` and `null` for one without; the RC-808 still wins for its voices.
- 16 pads render; a click on pad 3 selects it and calls `host.audition` on that track (spy); an empty pad does not throw.
- A knob gesture on PITCH is one `host.hold` and a `setParam` on `<padTrack>.pitch`; double-click returns to the document's value.
- `host.addSamplerKit` adds 16 tracks with `machine`, `pad` 0 to 15, one undo entry (undo removes all 16), names unique, refuses nothing it should not.
- A loaded file on pad 5 (`host.loadAudio` of a fake WAV, as `selfcheck.js` 590 does) sets that pad's `params.buffer`; two pads can share one file.
- Save and load round trip keeps `machine` and `pad` (`selfcheck.js` style); a document without them loads as before; `node app/engine/selfcheck.js` count only goes up.
- Two pads in choke group `A`: a hit on one stops the other (the existing `synths-check.js` 322 pattern, on pad tracks).

Piece 3: `reverse` plays the buffer reversed (compare samples through the check's fake `AudioBufferSourceNode`, as `synths-check.js` does for the others; I did not read how it observes playback); `gate` ends the voice at `ev.dur`; default values leave all existing sampler rows unchanged.

What cannot be checked headlessly: how it sounds, whether a pad feels immediate, drag and drop from the operating system, real touch input. The panel-in-Chromium check (`tools/browser-check.js`, 56 checks) could gain one row that opens the panel.

### Cut into paced pieces

1. **S1, smallest usable.** "RC-S kit" in the "+ track" menu adds 16 empty pad tracks. The RC-S panel shows 16 pads; click plays the pad; drop or load a file on a pad; select a pad and set START, END, PITCH, LEVEL, ATTACK, RELEASE, LOOP and CHOKE. No step keys on the panel: the user programs the pad in the Step View and System Editor, which already show sampler tracks as rows. Files: `panels.js`, `system-editor.js`, `host.js`, manual, check rows. This is a thing a user could use: load a kick and a snare and write a beat in the Step View.
2. **S2, program it on the panel.** The 16 step keys, running light, accent row, A/B variations and pattern slots from the drum machines, through the `voiceKey` change. Mute per pad.
3. **S3, the missing pad behaviours.** `reverse` and `gate` in the single path (`synths.js`), a ONE-SHOT or GATE switch and REVERSE on the panel; start-of-pad "slice a long sample over the pads" (new `host.sliceToPads`, built on `Programs.slice`, which `CONTRACT.md` 228 lists; not read).
4. **S4, kits.** Save and load a kit (parameters plus references to its files) and export a kit with its audio (`Project.saveBundle` already copies referenced files, `project.js` 545-580); portrait layout; kit "more" drawer for the filter. The preset question (gap 7) is the open one here.

## 4. Proposal: the audio track with recording

### What the document already does

Audio lanes and clips are in place (section 1). A recorded take can be a clip with no new document concept:

- Take = a new entry in `doc.audio` (`{name, src, duration, sampleRate, channels}`) and one clip `{audio, bar, offset, length, gain}` on an audio track, which `host.addAudioTrack(source, {name, bar, fileName, src})` already does in one undo step (`host.js` 1910-1923).
- Latency compensation = the clip's `offset` (seconds into the file, `audiotrack.js` 14): playing from `offset = latency` lines the take up with the grid without changing `bar`. No new field.
- The input device and the measured latency are settings, not document: `Settings` keys `record.deviceId`, `record.latencyMs` (`CONTRACT.md` 287 shows how keys are added; localStorage `hv.settings` plus app data in Electron).

### What recording needs

1. **Capture.** `navigator.mediaDevices.getUserMedia({audio: {deviceId, echoCancellation: false, noiseSuppression: false, autoGainControl: false}})`, turned into a `MediaStreamAudioSourceNode` on the Host's own context, into an AudioWorklet that posts raw blocks. I recommend the worklet rather than `MediaRecorder`: it gives exact sample counts and uncompressed audio, and the app already loads worklet modules per context (`worklets.js` 1-30; `FILES` at line 20 lists the modules, a third file would be listed there). `CONTRACT.md` 239 forbids sending sound-shaping data over the MessagePort for the synths; a recorder is not a synth, but the owner of `worklets.js` should confirm the exception. The setting of the three processing switches to off is general browser knowledge, not from the repository.
2. **Permission.**
   - Electron: already granted for audio on the app's own origin (`main.js` 136-150). Needed: the macOS usage string (`electron-builder.config.js` 47) must stop saying it does not record; the entitlement file's audio-input line is already there (`entitlements.mac.plist` line 4 comment). No change expected on Windows or Linux; I cannot check any of this, nothing was run on those systems.
   - Web: the browser asks the user. Needs a secure context (https or localhost); that is general knowledge, not from the repository. Denied or no device: the Record button shows the reason in words, nothing throws.
3. **Input latency and how to compensate.** The take arrives late by (output latency to the performer's ears) plus (input latency of the interface) plus (the audio buffering). The Host can read `baseLatency` and `outputLatency` (`CONTRACT.md` 107); it cannot read input latency. I propose: a default of `outputLatency + baseLatency` as the estimate, and a **calibration** the user runs once per interface: the app plays a click, the user holds the microphone to the speaker or loops a cable, the app records, and finds the click's onset in the take (`Importer.onsets` exists, `CONTRACT.md` 97); the difference is stored as `record.latencyMs`. Each take is placed with `offset = latencyMs / 1000` seconds. There is a precedent: the reference track is delayed by the master chain's measured latency (`CONTRACT.md` 97). Numbers: I have none; nothing has been measured (`ROADMAP.md` 260).
4. **Where the take starts.** Record starts the transport from the playhead (or a count-in) and keeps the input blocks from the first scheduled step on. The clip's `bar` is the starting step divided by 16 (`audiotrack.js` 14, fractions allowed). The mapping between the worklet's frame counter and the sequencer's step times (`seq.stepSec()`, `onStep(absStep, t, seq)`, `audiotrack.js` 89-106) is the part I am least sure of: the Host knows the audio time of every scheduled step, so it can note the audio time of the step at which recording began, and drop the blocks before it. I have not designed the exact arithmetic and it needs a measurement (a loopback check) before it is trusted.
5. **Monitoring.** Two modes: none (the performer hears themself directly or through an interface's own monitor: zero added latency, and the recommended default) and software monitoring (input to destination through a gain node; added round-trip latency; feedback risk through speakers with echo cancellation off). Software monitoring is a toggle, off by default, with the warning in the button's tooltip. Whether the owner wants it is a question for him (`ROADMAP.md` 260, section 5 below).
6. **Where the take is kept.**
   - Desktop: write the WAV into `<userData>/takes/` with `RecutShell.writeFile`, which the page may do inside the app-data folder (`files.js` 4-11, 134-137; I did not read `createGuard` end to end, so confirm that app-data writes are allowed for `writeFile` and not only `makeDirectory`). `makeDirectory` makes the `takes` folder. The `src` is the absolute path, which reload reads through `RecutShell.readFile` (`main.js` 297-312 allows `.wav`). `Project.saveBundle` copies the file into the bundle's `audio/` folder (`project.js` 551 on).
   - Web: there is no project folder. Options: keep the take in memory (lost on reload; `host.audio()` would show it as missing after a reload), offer a download of the WAV straight after Stop, and keep a copy in IndexedDB so a reload does not lose it. I found no IndexedDB use in the engine files I searched (`project.js`, `host.js`, `app.js`, `sequencer.js`); `Project.autosave` uses localStorage (`CONTRACT.md` 114), which is too small for audio. My recommendation for the web in piece 1: memory plus an automatic WAV download offer, and IndexedDB in piece 4.
   - Either: the WAV is built with `host.wav(buffer, {bitDepth: 32})` (`host.js` 1764), then `host.addAudioTrack(wavBytes, {name:'vox', bar, fileName:'vox take 1.wav', src})`. That needs no new internals.
7. **Overlap.** `AudioTrack` plays every clip that covers a step (`audiotrack.js` 94-104), so a second take over the first would play both. For piece 1 each recording makes a new audio track (`vox`, `vox_2`, as `addAudioTrack` already numbers them, `host.js` 1913-1914). Takes on one track with a comp lane is a later piece.
8. **Stop and undo.** Stop (button, or the transport stopping) ends the capture, builds the take, adds the track in one undo step. Undo removes the track; the audio entry stays in `doc.audio` only while a track uses it (`host.unloadAudio` rule, `host.js` 774-782). A cancelled recording adds nothing.

### Document format

- Nothing new in piece 1.
- Piece 3 (optional): `doc.audio[id].rec = {at: ISO time, latencyMs, input: <device label>}`, so a take remembers how it was made. `normAudio` must keep it (`songdoc.js` 194-206: add it beside `meta` and `analysis`). Not needed to play.
- Track `arm` and monitor state: session state, not stored (the same rule as mute, `CONTRACT.md` 87).

### Files and owners (same caveat as above: names from `CONTRACT.md`, the current table is in the BRIEF)

| File | Change | Piece |
|---|---|---|
| `app/engine/host.js` | `host.record({track, bar, count, input, monitor})` returning a handle `{stop(), cancel(), level()}` and event `'record'`; `host.inputDevices({ask})` next to `outputDevices` (2006); reads `Settings`-passed options, never `Settings` itself | 1 |
| `app/engine/recorder.js` (new, global `Recorder`, loaded after `worklets.js`, before `host.js`; added to `CONTRACT.md` load order and `app/index.html`) | capture graph, block accumulation, WAV or AudioBuffer assembly, a `fake stream` seam for checks | 1 |
| `app/engine/worklets/recorder-processor.js` (new) and `app/engine/worklets.js` (`FILES` line 20) | the capture processor | 1 |
| `app/ui/app.js` | Record button on the control bar and key (R), meter while recording, status text | 1 |
| `app/ui/system-editor.js` | arm button on an audio row; a "+ track" entry "Audio track (record)"; input level meter | 2 |
| `app/ui/settings.js` | Audio tab: input device select, latency field, "Calibrate" | 2 |
| `app/shell/main.js` (permissions: no change expected), `app/electron-builder.config.js` 47 (usage text), `app/build/entitlements.mac.plist` (check) | desktop microphone text | 1 |
| `app/engine/selfcheck.js` (stubs for the capture nodes: CLAUDE.md "Gotchas" says a new node type needs a fake), `tools/export-check.js` or a new `tools/record-check.js` | check rows | each piece |
| `docs/manual` | a page for the audio track | 1 |

### Checks

Headless with a fake stream (Node, the fake context in `selfcheck.js` plus a stub for `createMediaStreamSource` and a fake worklet node whose port posts blocks):
- The recorder joins N blocks into exactly N frames; mono and stereo input; stop twice is harmless.
- A fake `getUserMedia` that rejects with `NotAllowedError` gives a readable message and adds no track; one that resolves with no device gives another.
- The WAV round trip: record known samples, `host.wav` 32-bit, `loadAudio`, the decoded buffer equals the input.
- `host.record` then stop adds one audio track whose clip has the expected `bar` and `offset = latencyMs / 1000`; one undo removes it; `cancel` adds none.
- Stop when the transport stops; recording with no audio started gives a message, not an exception.
- Name collision (`vox`, `vox_2`).
- Settings keys read and clamped.
- A render of the song with the take (`host.render`) equals the take at the clip's position: `export-check.js` already does this for imported clips (section 4); I did not read how it compares.

Cannot be checked headlessly: a real microphone, the real permission prompt and its wording, real input latency and whether the calibration lands within a few milliseconds, echo and feedback with speakers, Electron's entitlement on a signed Mac build, Windows or Linux device behaviour, how a take sounds, drift over a long take. The headless browser used by `tools/browser-check.js` is Chromium through Playwright; Chromium has launch flags for a fake capture device and an automatic permission answer. I know this from general knowledge, not from the repository, and I did not check whether the repo's launcher can pass them. If it can, one end-to-end row (record two seconds of the fake device's tone, find a clip) becomes possible. Even then the latency question stays open.

### Cut into paced pieces

1. **R1, smallest usable.** A Record button and R key; the default input device; starts the transport from the playhead, stops on Stop; the take becomes a new audio track at the starting bar through `host.addAudioTrack`; estimated latency offset from `outputLatency + baseLatency`; no monitoring. Desktop: the take is written to `<userData>/takes/` and reloads. Web: the take lives in memory and the page offers the WAV download after Stop, and says plainly that the project file does not hold it. Permission denied is explained in words. Checks as above (fake stream). The macOS text is corrected.
2. **R2, set up and calibrate.** Input device select and input meter, arm on an audio row, count-in of one bar, latency calibration and the stored `record.latencyMs`, software monitoring toggle with its warning.
3. **R3, editing a live part.** Clip UI in the System Editor: move, trim, split, delete through the editor operations that exist (`songdoc.js` 535-565); loop or punch recording; new take on the same track; `doc.audio[id].rec`.
4. **R4, web persistence.** IndexedDB copy of takes, the relink on reload, bundle and export checks for recorded audio.

## 5. Decisions for the owner

1. **Machine name.** RC-S, RC-P16 or RC-X? Recommend **RC-S**: one letter after the dash like RC-D, says what it is.
2. **Pad count.** 16, 12 or 8? Recommend **16** (4 by 4): it matches the 16 step keys, and the RC-808's 16 voices are the same shape. More pads can come as banks later.
3. **One track per pad, or one track playing a kit?** Recommend **one track per pad**: Step View rows, mute, solo, locks and export already work per track, and it is how the 808 and 909 are built. Cost: sixteen rows in the track list.
4. **Recording on web and desktop, or desktop first?** Recommend **both can record from R1, but only desktop keeps the take in the project**; on the web the take is in memory and offered as a download until R4. Why: the capture code is the same; only storage differs, and the web has no project folder.
5. **Monitoring: needed in the first version?** Recommend **not in R1**: use the interface's direct monitoring; software monitoring is a toggle in R2 because it adds latency and can feed back. This is also open question 4 in `ROADMAP.md` line 260.
6. **Should a long file dropped on the track list become an audio track instead of a sampler?** Today one dropped file always becomes a sampler (`system-editor.js` 1034). Recommend **ask the user on a drop of a file longer than about 10 seconds** (the number is my guess), because a verse and a snare are different things.
7. **Microphone wording.** The desktop app's installed text says "It does not record" (`electron-builder.config.js` 47). Recommend changing it to say it records only when the user presses Record. This changes what the owner tells users, so it is his to approve.
8. **Recorded files in the project.** Recommend a take is a normal audio file referenced by `doc.audio`, never stored inside the `.recut.json`. Why: the project rule "a reference, never bytes" (`CONTRACT.md` 192, `songdoc.js` 193); 11.5 MB per minute for mono 32-bit float at 48 kHz (my arithmetic: 48000 x 4 bytes x 60 s) would bloat the file.
9. **Time-stretching of audio clips** (not asked, but it decides how live parts behave when the tempo changes). Recommend **leave out for now** (it is out in `prd.md` D18 line 117).

## 6. Risks and what I am unsure of

- **The panel kit is built around voice types** (`panels.js` 132-147, 824, 839). I estimated six places from the lines I read; I did not read `machine()` through its end or the portrait layout. If the change spreads, S2 grows. S1 can avoid most of it by not using `machine()`.
- **Sixteen sampler tracks per kit**: the track list, the mixer and `host.devices()` get 16 more entries each; I did not read the mixer or the cost of sixteen worklet-free buffer voices. Samplers use plain Web Audio nodes (`synths.js` 1037-1048), no worklet, so I expect it is cheap, not measured.
- **`reverse` and `gate` in the single path** change a shared instrument. Defaults must reproduce today's sound; `selfcheck.js` has schedule-equivalence checks I did not read.
- **Capture latency is unmeasured.** Every number about it is missing. The calibration idea (click, record, find onset) depends on `Importer.onsets` being accurate to a few milliseconds on one click; I did not read `importer.js`.
- **Aligning the first captured sample to a sequencer step** is the hardest piece of R1 (section 4, item 4). A wrong design gives takes that are consistently early or late by a block or more. I recommend a loopback check on the target machine before R1 is called done.
- **Worklet recorder exception to the MessagePort rule** (`CONTRACT.md` 239) needs the coordinator's ruling.
- **Browser and desktop differences** in which processing the input applies (echo cancellation and the like): I could not check, and general knowledge may be out of date.
- **Memory**: a long take is held in memory as float chunks until Stop. A one-hour take at 48 kHz mono float is about 690 MB (my arithmetic). Piece 1 should cap the length and say so; I have no figure for how much the page can hold.
- **Electron write rule**: I read the comments of `files.js` (4-11, 134-137), not the guard code. If `writeFile` into `<userData>` is not allowed, desktop takes need a folder chosen with `pickDirectory` once per run.
- **Signed Mac build**: the entitlement and usage string are the usual cause of a silent microphone; nothing was run on a Mac (`ROADMAP.md` 223 says hardened runtime is unconfirmed).
- **Check counts and baselines** in this proposal are as written in the files; I ran none of them, so I do not know they are green today.
- **Nobody has listened** to the sampler, and nothing here has been compared with any other sampler or recorder.
