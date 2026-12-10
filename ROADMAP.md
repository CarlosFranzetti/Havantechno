# Roadmap

What is to be done, in order, with the status of each item as the sources state it. Written on 10 December 2026 by K3 (Desk team, Studio Crew) from the owner's message of 10 December (quoted in `docs/research/2026-12-10-studio-crew/BRIEF.md`), `future.md` (now `docs/archive/future.md`), the status sections of `docs/plans/2026-10-23-desktop-build-plan.md`, `docs/plans/2026-11-09-roadmap.md` and `docs/plans/2026-11-21-strategy.md`, `memory.md`, `prd.md` sections 4b to 4e, 6b to 6d and 7, and the Operator Crew's and Pressing Crew's transcripts.

How to read it. The order of the phases is set by the coordinator from the owner's message. Each item has a **status** (done, in progress with who, not started, blocked on what) and the path of the file that states it. "Not started" means no source records work on the item. Nobody has listened to any sound in this project and nothing has been compared with a real unit (`memory.md`); that holds for every item that touches sound. No dates are promised. Items marked "(brief)" are in the Studio Crew's brief but no earlier source mentions them.

Standing items, in force through every phase:

- Push at every milestone: production from `main`, work in progress on `preview` (the owner's rule, recorded in `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md`). Status: `preview` exists and carries the WIP commits (latest `7d91559`); `main` receives what the coordinator has verified. Source: that log, entries of 8 and 10 December.
- A human-conversation transcript of decisions, made from the channel. Status: the Operator Crew's channel is closed and the Studio Crew's is open at `docs/research/2026-12-10-studio-crew/transcripts/channel.md`; a transcript for the owner at the end of the Operator Crew round was planned and its report is not yet written. Source: `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (entry of 10 December).
- Questions to the owner for anything big: the last two sections of this file.

---

## Phase 0. Housekeeping

| Item | Done means | Status | Source |
|---|---|---|---|
| Documents | `README.md`, `ROADMAP.md`, `HISTORY.md`, `RESEARCH.md`, `memory.md` (Now only), `CLAUDE.md`, `prd.md`, `THIRD_PARTY.md` brought to the layout of the brief; every path and link in them exists. | In progress: K1 (HISTORY.md, archive), K2 (RESEARCH.md), K3 (this file), K4 (README.md and the build and deploy documents), K5 audit after them; the coordinator owns `memory.md`, `CLAUDE.md`, `prd.md`, `THIRD_PARTY.md`. | `docs/research/2026-12-10-studio-crew/BRIEF.md` |
| `docs/archive/` | `context.md`, `context history.md` (now `context-history.md`), `future.md` and the old part of `memory.md` moved there word for word. | Done on 10 December by K1 and K3 (the copy of `memory.md`'s old part is identical by diff). | `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` |
| Spec folder | `docs/superpowers/specs/` moved to `docs/specs/`. | Done by K4 on 10 December. | `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` |
| Archived studio's folder | `olde Havantechno dub studio/` moved to `legacy/dub-studio/` in one commit with every path that names it, after the code agents are idle. | Done by the coordinator on 10 December, with the rebrand (no agent was running); both selfchecks rerun. | same; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` ruling 4 |
| Stale statements | The statements the repository no longer bears out are corrected: `CLAUDE.md` selfcheck count and crew list, the check list missing `tools/separate-check.js`, `README.md`'s Roundtable table, `app/README.md`'s THIRD_PARTY statements, `core.js` called byte-identical, dated check tables. | In progress with the documents above (H1's list). | `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (entry of 19:37 EST, 8 December) |

---

## Phase 1. The main DAW

### 1a. The audio engine on every platform (browsers; Electron on macOS, Windows, Linux)

Lead: D1 (Opus). Owner of the engine's core files (`sequencer.js`, `host.js`, `songdoc.js`, `project.js`, `importer.js`).

| Item | Done means | Status | Source |
|---|---|---|---|
| Pause then Play silence | Resume after pause sounds every time. | Fixed by D1 on 8 December: Chromium did not apply gain automation that fell while a node was idle; `restoreOut` in `app/engine/sequencer.js`, 7 of 7 resumes sounded in D1's run, two selfcheck rows. Not repeated by the coordinator. | `docs/research/2026-12-08-operator-crew/transcripts/log-D1.md` (entry 20:00 EST); C1 finding 3 in `docs/research/2026-12-08-operator-crew/transcripts/C1-ux-review.md` |
| Timing and scheduling robustness | Playback and offline render schedule the same events; the scheduler survives load. | Partly done: schedule equivalence with the archived engine, seeded probability so export equals playback, variant timing (`steps`, `div`), offline render two bars ahead (200 bars in 89 s). A full 200-bar render has not been timed since the change. Underruns on a loaded machine are not addressed beyond measurement (see below). | `docs/plans/2026-10-23-desktop-build-plan.md` (milestones 1 and 5); `CLAUDE.md`; `docs/research/2026-12-08-operator-crew/transcripts/log-D1.md` |
| Underruns and CPU | Live cost of the heaviest instruments is known and a dropout counter exists. | Open. Four Junos at 4x oversampling cost 0.44 of the audio budget and showed 16 underruns in 6 s on the 4-core build machine (0 at 1x); accepted as built with the risk recorded. No dropout counter in the Host: R1 proposes one for plug-in work. | `memory.md` (Import and stems paragraph); `docs/research/2026-11-26-pressing-crew/transcripts/R1-plugin-hosting.md` stage 2 |
| Audio device and latency settings | Output device, sample rate, latency hint, reported latency, test tone. | Built (Settings > Audio: `audio.sinkId`, `audio.latencyHint`, `audio.sampleRate`; `host.audioOptions()`). Not run in Electron or on a Mac. | `app/ui/settings.js`; `app/engine/host.js`; `prd.md` D21 |
| Electron on macOS, Windows, Linux | Packaged apps for the three platforms play, open and save, with native dialogs. | In progress. A Linux AppImage was built and run once by an agent under Xvfb. macOS and Windows builds have never been made. The workflow `.github/workflows/build.yml` has never run. Not tested: native open and save dialogs, bounds persistence across launches, `readRoms`, `importRoms`, `makeDirectory`; the hardened-runtime setting and the Open Anyway steps are unconfirmed on a Mac; installers are unsigned. | `memory.md`; `docs/plans/2026-10-23-desktop-build-plan.md` (milestone 3 status); `docs/archive/future.md` |
| Silent first click in the Step View and System Editor | A click on a cell of a track with no pattern in the section creates one. | Step View done by U2 (102 checks, exit 0, run by the coordinator). System Editor: D1 resumed on it (C1 findings 1, 2, 4, 8 in `system-editor.js`). | `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (U2 entry; entry of 10 December); C1 finding 1 |
| System Editor lower half cut off at 900 and 800 px | Track list and device pane scroll independently. | Handed back by D1 on 10 December: the System Editor now has three regions (`memory.md`). Not recorded as checked: whether the lower half fits at 900 and 800 px. `system-editor-check` 123, exit 0 in the coordinator's suite run. | C1 finding 2; `docs/research/2026-12-10-studio-crew/BRIEF.md`; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entries 03:35 and 03:41 EST) |
| Phone layout of the app | Toolbar fits a phone. | Partly done: U3 folded the toolbar below 760 px (390 px wide in headless Chromium); More menu on the phone not checked. | `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (U3 entry); `memory.md` (Open small items) |
| Small items from `memory.md` | See "Older open items". | Open. | `memory.md` |

### 1b. Import: audio import, analysis, stem separation, MIDI extraction, timeline handling

Lead: not yet named (Import team). Until then the first-wave work is D1's.

| Item | Done means | Status | Source |
|---|---|---|---|
| Audio import | Any audio file becomes a project: original on an audio track, saved at once, A/B with level match. | Built: `Project.importTrack` (`place`: stems, both, recreations), import dialog, reference lane, A/B with level match, analysis report. A file picked in a current browser was rejected until 5 December (fixed). | `memory.md`; `docs/plans/2026-11-09-roadmap.md` (batch 4); `prd.md` D13 |
| Import flow through the real dialog, to the end | One full import seen on screen, including the residual lane, and the land-on-song behaviour. | Done through the real dialog, with limits. On 8 December D1 ran imports of a WAV and an mp3 through the dialog (the Operator Crew's `log-D1.md`); on 10 December S1 imported both of the owner's recordings with stems through it (harness `tools/import-run.js`) and D1 fixed what that showed: the kick reading, instrument tracks saved muted beside their stems, the grid, chord and pitch readers, and two buttons that move bar 1 by a beat. In progress: sections, held chords for stems, and matching each built track's level to its stem (rulings 16 and 17). What an import reads on a real recording has no truth to compare with. Save first, Open and Import through the "Replace this song?" question were not checked. | `memory.md`; `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (U3 entry); C1 finding 4 |
| Import dialog says whether the separator is installed | One-line status above the buttons. | In progress: D1 resumed on C1 finding 4 in `import-view.js`. | C1 finding 4; BRIEF.md |
| Stem separation | HT-Demucs on the owner's machine, float output without rescaling, residual (mix minus the sum of stems) as its own lane, licence and hash in the sidecar. | Mostly done. `tools/separate.py` (HT-Demucs default); T1 delivered float stems and the residual; `node tools/serve.js` offers `/api/separate`; the shell offers separation. Separation runs on Linux only (`tools/setup-separation.sh`); not run on a Mac. The hosted site cannot separate (its probe is answered by `hosted/separate.json`). Optional downloads of models with non-commercial or missing licences are decided but no such model is listed as built. | `memory.md`; `docs/plans/2026-11-21-strategy.md` (A1); `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (F1 entry); `prd.md` 6d row 4 |
| Analysis (what each element is) | Synth or sample, mono or poly, FM or subtractive, 808 or 909, reverb, suggested recreation. | Built, scored on the app's own renders only. Detection engine second version (grid, notes, drum pieces, fitting by synthesis) not started; T3 (fitting) is paused and unfinished; do not run `tools/fit-check.js` (about 4 GB). | `memory.md`; `docs/plans/2026-11-21-strategy.md` (stage C); `docs/plans/2026-11-09-roadmap.md` (batch 3) |
| Grid: beat and downbeat tracker | Tempo and bar 1 correct on renders at 98, 126, 174 BPM and a drum-free section. | Built as tools by M1 on 10 December (`app/analysis/grid.js`); not loaded by the app yet (wiring is D1's). On the app's own renders the tempo was wrong in 0 of 60 readings, against 17 for the importer (M1's figures, not rerun by the coordinator). On real separated stems it is half right: beat phase 174 ms off on a Guidance excerpt. Not solved. | `docs/plans/2026-11-21-strategy.md` (C2); `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 03:39 EST) |
| MIDI (note) extraction | Notes and lengths for chords and bass lines (Basic Pitch class transcriber) written to the song document; a drum transcriber. | Built as tools by M1 on 10 December (`app/analysis/pitch.js`, `chords.js`, `drumsteps.js`, `patterns.js`; `tools/transcribe*.js`; `transcribe-check` 48, exit 0). Not loaded by the app yet. On the app's own renders: tb303 notes at 174 BPM F 0.99 against 0.53 for the importer; juno chords read at all; drums by piece a draft (kick F 0.72, snare 0.63, cymbal 0). Three parameters were set on the same renders, so the chord figures are not held out. On real separated stems the patterns are not usable. The remix pipeline's step 14 (the offline Python front end writing stems, `.mid`, `analysis.json`) is listed and not built. | `docs/plans/2026-11-21-strategy.md` (C3); `docs/plans/2026-10-23-desktop-build-plan.md` (milestone 6); `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 03:39 EST) |
| Drum stem into pieces | Public drum-piece models and the band split scored on the app's own 808 and 909 grooves; one adopted only if it wins by a preset margin. | Not started. Unknown whether public models work on electronic kits. | `docs/plans/2026-11-21-strategy.md` (C4, section 5) |
| Fitting on full songs and the interface | One lane per stem with the residual; a choice between the top two hypotheses by ear, stored as a label. | Not started. | `docs/plans/2026-11-21-strategy.md` (C5) |
| Timeline handling | Audio clips placed and edited on the arrangement. | Partly done. Audio tracks with clips play in sync, mix and export; the arrangement draws audio clips as waveforms; the clip view shows sections against tracks. Missing: clips are not time-stretched; free clip launching is not recorded (the clip view shows the arrangement's sections only); pattern length under sixteen steps could not be stored (variant timing `steps` and `div` was added by D1 on 8 December, selfcheck section 14); the overview-box drag, right-click variant cycling, chord-progression editing, paint-drag, length-drag, marquee, copy and paste and 2-bar view of the editors; `SongDoc.sliceToTrack`; Sections view and arrangement zoom beyond Settings. | `prd.md` D18, D20; `docs/archive/future.md` (Known gaps; After Build Crew wave 2); `docs/research/2026-12-08-operator-crew/transcripts/log-D1.md`; `memory.md` |
| Mute and solo are session state | Saved in the document. | Needs a ruling and a document field; stays as is. | `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (U4 entry) |
| Export | Mix, stems, section or bar range at 16, 24, 32-bit. | Built (U4 fixed the dialog; 66 checks, exit 0). Not checked: a whole-song export, the several-files case; progress percentage counts the tail. | `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (U4 entry); `prd.md` D17 |

### 1c. Starting blank

| Item | Done means | Status | Source |
|---|---|---|---|
| Empty project | The app opens to, or offers, an empty project into which the owner imports audio or adds machines. | Done by D1 on 10 December: the app opens on a blank project (`SongDoc.blank()`), with a start panel offering Import audio, Add a machine and Open the demo song (`/app/?demo=1` opens the demo song). The coordinator looked at it at 1280 px: no page errors. Before that, U3's New button made a kick and a bass track, one 8-bar section, 126 BPM. No way yet to remove the 11 tracks of a kit at once. | `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (U3 entry); C1 section 3; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 03:35 EST) |
| Naming new instrument tracks by model; "Open panel" button | A new 303 track is named RC-303 and its panel is one click away. | Window title and panel opening done by U3 (the track is still called `tb303`); naming and the button left for D1. | same (U3 entry) |

### 1d. A review of features we may want

| Item | Done means | Status | Source |
|---|---|---|---|
| Feature review | A written list of features a DAW at this standard has and Recut lacks, with a ruling on each. | Written by F2 on 10 December as `docs/plans/2026-12-10-features-review.md` (395 lines); the coordinator read F2's report, not the whole file, and its ranked lists feed the next rounds. Inputs it drew on: the lists under "What a well-rounded app still needs" (audio tracks with waveform editing, a mixer view, MIDI input and a piano roll, automation lanes, a plug-in host, presets per device, undo across everything, project templates, export of stems, true-peak limiter, latency compensation, keyboard shortcuts and accessibility passes, packaging, a help page per device) and C1's list of dead ends. Of that list the sources show built: mixer view, stem export, presets, undo per gesture, packaging config. Not recorded as built: MIDI input, piano roll, automation lanes, project templates, latency compensation. | `docs/plans/2026-11-09-roadmap.md`; C1 section 3; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 03:08 EST) |
| Accessibility | Contrast and colour-blind checks, screen-reader pass, touch. | Not started (the controls carry roles and labels; 338 of 339 interactive elements have a title or aria-label per C1; no screen reader was run). | `docs/archive/future.md`; C1 section 4 |
| Smaller UX costs | C1 finding 9: group and noun names, Mixer clipped at 1280 (FX group), developer wording in errors, stale "Starting audio" toast, export time estimate, Save name field and location. | Partly done: "Release held knobs" rename, errors no longer name files, Save toast says where the file went, Mixer group names and order aligned (U3, U4). Open: the "Import…/Audio…/Sampler track…" noun set, the Mixer's FX group at 1280, the stale toast, the export estimate. | `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (U3, U4 entries); C1 finding 9 |

---

## Phase 2. The rebrand with the new logo

| Item | Done means | Status | Source |
|---|---|---|---|
| The logo | Mark and wordmark as original artwork. | Done by L1 on 8 December: `app/assets/brand/` has `recut-mark.svg`, `recut-logo.svg`, `recut-logo-dark.svg`, `recut-logo-light.svg`, `favicon.svg`. Limits stated: at 16 px the cut reads as a notch; the wordmark goes soft under about 28 px height. | `app/assets/brand/README.md`; `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (L1 entry) |
| README | README carries the logo. | Logo added to the top of `README.md` (dark and light) on 8 December; README rewritten this round. On 10 December the coordinator replaced the old repository address in `README.md` after the owner's rename. | same; BRIEF.md (K4) |
| The site's icons | Favicon and touch icons on the app, the root page and the instrument pages. | Done for the site on 10 December by N1: icons, a web manifest and head tags built from the mark; the root `index.html` reworked (`site-check` 113, exit 0). Still open as N1 recorded: the instrument pages' heads lacked icon tags (G1 owns them); `og:image` needs an absolute address once a domain exists. Before that, favicon link added to `app/index.html`. | same; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 02:43 EST) |
| Vercel | Project created; production from `main`, preview from `preview`. | Still not created on 10 December: the coordinator's attempt was refused (403) and the owner has not created it. The default branch is `main` (set by the owner on 10 December). Hosting files exist (`vercel.json`, `.vercelignore`, root `index.html`, `docs/DEPLOY.md`), tested by F1 on a stand-in server, never run on Vercel. | `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (F1 entry); `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entries of 03:42 EST and later) |
| The binaries' icons | Installer and app icons from the mark. | Partly done: on 10 December N1 added `.icns` and `.ico` installer icons (`file` recognises them); not opened on a Mac or Windows, and no desktop build has run. `app/build/make-icon.js` draws `app/build/icon.png` (1024 px) from the mark's path data. | `app/assets/brand/README.md`; log-coordinator.md (L1 entry); `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 02:43 EST) |
| Rename leftovers | Globals and files say Recut; from 10 December the panels and pages carry the Recut logo and the instruments are the RC machines. | Done on 27 November (`RecutShell`, `<name>.recut.json`, `recut://app/`, application id) and on 10 December (the owner renamed the repository to Recut; the coordinator replaced the Havantechno wordmark with the Recut logo and HVT with RC everywhere outside dated records). Storage keys keep `hv.`. | `prd.md` 6d; `CLAUDE.md` |

---

## Phase 3. Machines and processors

| Item | Done means | Status | Source |
|---|---|---|---|
| Sampler machine for repeated samples | Kontakt-class sampler used for repeated samples in a project. | Built (batch 1): multi-zone programs, velocity zones, round robins, loops with crossfade, envelopes, filter, LFOs, choke groups, SFZ import and export, auto-mapping, drag-in, face with zone map and region panel, programs in the project. Missing or unverified: not exercised with the owner's real sample libraries; real pointer drags and Electron pickers unverified; round robin counts from a render's start; kits and patterns do nothing on a sampled 909 kit; `SongDoc.sliceToTrack` not built. | `docs/plans/2026-11-09-roadmap.md` (status 9 November); `docs/plans/2026-10-23-desktop-build-plan.md` (milestone 5b); `memory.md` |
| Audio track for a live vocal or instrument (recording) | Arm a track, record from an input into a clip with monitoring and latency compensation. | Not started. What exists: audio tracks with clips from imported files (no time-stretching). A search of `app/` finds no recording code or input-capture path in the engine; the sources record no work on recording. | `prd.md` D18; `memory.md`; search of `app/` on 10 December |
| Effects units: reverbs, compressors, sidechain and the like | A set of effect devices with faces, presets, and measured behaviour. | Partly done. On 10 December E1 added four types in `app/engine/processors.js` (`comp`, keyed with lookahead; `truepeak`; `plate`; `room`), DSP in `app/engine/worklets/fx-processor.js`, faces with gain-reduction meters and 14 presets (`fx-check` 85, exit 0). Since then (10 December, rulings 9, 12, 13 and 15): a compressor can take another track as its key (the Key menu in the device row), inserts are added, removed and reordered from the device row, the four new units keep a mono track's level in the worklet path, and the master has an optional true-peak stage `tp`, off by default (`fx-check` 136, exit 0). The plain-node fallback of the four units and the older compressor, limiter, delay and reverb inserts still raise a mono track by about 3 dB at centre; lookahead and true-peak latency are not compensated between tracks. Before that, `app/engine/processors.js` had ten processors (filter, saturator, delay, reverb, eq3, compressor, limiter, sidechain ducker, widener, chorus), a master chain (EQ, highpass, lowpass, glue compressor, saturator, limiter), a Freeverb-based reverb with seeded IR, trigger-driven sidechain with curve. Not done: an AudioWorklet glue compressor; sidechain offset; exponential IR envelope and IR swap click; Dattorro reverb; the saturator not yet measured as a peak source; per-track sidechain sources; reverbs, compressors and sidechain as separate Recut devices with faces, as the owner asked, are not recorded as started. Team to be named (Effects). | `docs/plans/2026-10-23-desktop-build-plan.md` (milestone 5 status); `docs/archive/future.md` (Processors; Findings; Ideas); BRIEF.md; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 03:35 EST) |
| Which other synths and processors to add | A ranked list with reasons. | Not started as a list. Existing instruments: 27 TR-808 and TR-909 voices, `tb303`, `modeld`, `juno`, sampler, the studio's 13 synths. Candidates named in sources: the Moog-class and Juno-class are built; no further list exists beyond the research reports. | `memory.md`; `docs/research/2026-10-23-plugin-gear/` (via `RESEARCH.md`) |
| Hosting AU and VST plug-ins, by platform | A design the owner approves, then a build. | Design written on 10 December by V1 (`docs/plans/2026-12-10-plugin-hosting-design.md`: design only; a separate native program beside the app, effects first, first proof on Linux). The owner has not answered. Research done: R1 recommends a separate native sidecar process, in stages (0: offline bounce through Pedalboard, days; 1: C++ sidecar scan and offline bake, weeks; 2: live effects; 3: instruments with MIDI; 4: editor windows and recall; 5: CLAP, LV2, Rosetta), VST3 first, AU on macOS only, no VST2. Nothing built. Native code is required; the owner is asked before it is built. | `docs/research/2026-11-26-pressing-crew/transcripts/R1-plugin-hosting.md` section 5; BRIEF.md ruling 3; `prd.md` D25; `docs/plans/2026-12-10-plugin-hosting-design.md`; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 03:02 EST) |

---

## Phase 4. Authenticity, one machine at a time

Standing facts: nobody has listened and nothing has been compared with a real unit. Reference tables are simulations. Nothing is taken from Roland firmware. Manuals are read in a scratch folder, never copied in.

### 4a. RC-303 (first)

Lead: B3 (Opus), with A2 (circuit) and B2/U1 (panel). Source for all rows: `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` unless named.

| Item | Done means | Status |
|---|---|---|
| Documents | Manual and service notes read in full. | Read as text through character recognition only (manual of December 1981, 92 pages; service notes of 19 February 1982, 8 pages); the main-board schematic read as an image. Lost: the tempo, clock and filter trimmer targets, IC pin tables, some selector labels. Conflicts open: tuning range (±500 cents in the manual's text, about ±700 in the service notes), the pitch of the A key at adjustment (110 Hz or 220 Hz), a converter resistor tolerance. The owner is asked for the two PDFs or the hosts allowed (A1). |
| Circuit reference | Simulation of the circuit with reference tables. | Built by A2: `tools/spice/303/` (seven decks, eight tables; `node tools/spice/303/run.js` exit 0 in the coordinator's run). Uncertain: ten topology readings (A2 section 2.6, among them which collector of Q21 drives Q19, how the accent reaches the filter, the supply R116 goes to); generic transistor models; the filter does not self-oscillate in the model (loop gain 16.2 against 18.7 read in Stinchcombe's analysis, uncertainty 10 to 20 percent); two disagreements with the drawing's printed figures (minimum decay 157 ms against 200 ms; the square wave's top 9.0 V against 8 V). |
| Circuit filter tier | Ladder filter measured against the reference. | Built by B1: `filterModel: 'circuit'`, port of JC303's diode ladder (AGPL-3.0-or-later; `THIRD_PARTY.md` row added). Passes 17 of 84 passband rows, 39 of 49 peak-height rows, 47 of 49 peak-frequency rows against A2's tables (draft tier 2, 1, 10). Against Stinchcombe's published figures 6 of 15, 0 of 9, 0 of 9. Default stays the draft tier. Open: the 256 µA rows near the top of the 4x core's band, the transistor-gain question, aliasing (18 to 28 dB worse on a high resonant note), three to six times the cost. |
| Accent, slide and gate behaviour | Sequencer and voice behaviour match the manual's operations. | Changed on 10 December by B3: the accent sweep is added in octaves with the circuit's parts; unaccented notes are bit-identical; a slide into a rest is an ordinary note. `classics-check` 198, exit 0 (coordinator); B3's benches not rerun by the coordinator (`log-coordinator.md`, entry 03:35 EST). Earlier, on 8 December, B3 changed accent sweep behaviour (notes without accent bit-identical; accented peak cutoff up 3 to 9 percent at defaults). Open from A3: the slide as a 22 ms lag in log frequency (JC303) against 12 ms in hertz (Open303); the accent sweep's time constant (about 0.1 to 0.15 s by arithmetic against 15 ms in the models). Requests from B2: slide into a rest must not hold, a slide through a tie, glide across the loop point, accent through ties and rests. |
| Panel and sequencer | Panel follows the manual's operations. | Built: WRITE MODE row (STEP, PITCH, TIME), pattern keys 1 to 8, LENGTH and TRIPLET, FILTER DRAFT/CIRCUIT switch, NOTE key. Gaps: no tap-timing entry, no track write, no D.C. or D.S., 8 of 64 pattern slots. A1 lists 66 sequencer operations. Panel is not what "+ track" shows first in the app (C1 finding 8; partly addressed by U3). |
| Detune and level | A 303 with resonance at zero is not much louder than the others. | Open: "the 303 is much louder with resonance at zero". Source: `docs/archive/future.md` (Known gaps). |
| Reverse-engineering loop (strategy stage B) | B1 read values, B2 reference tables, B3 port with bench tolerances (0.5 dB passband, 1 dB peak, 2 percent frequency), B4 Juno chorus, B5 Model D. | B1 (part values read from the drawings), B2 (tables) and B3 (port) done as above in part; the drawings were read through the text layer by A1 and as images by A2. Source: `docs/plans/2026-11-21-strategy.md` stage B; log-coordinator.md. |

### 4b. RC-808 (second)

Circuit engineer: A2 (resumed 10 December, building `tools/spice/808/`); the engine lead is named when A2's first tables exist. Source for all rows: `docs/plans/2026-11-09-roadmap.md`, `memory.md`, `docs/plans/2026-11-21-strategy.md`, the Studio Crew's channel.

| Item | Done means | Status |
|---|---|---|
| Voices fitted to the manual's tables | 808 voices match the service manual's tables. | Done in two passes by the Box Crew (`docs/research/2026-11-09-box-crew/REPORT.md`); `node tools/drums-score.js` read 86 pass, 19 fail before 10 December. On 10 December W1 changed the 808 voices and three scorer rules (ruling 8, none loosens a tolerance): it now reads 100 pass, 3 fail, the three being 909 rows (exit 1 is the baseline); `drums-check` 382, exit 0 (`log-coordinator.md`, entry 03:35 EST). The 808 changes rest on B2's second-hand readings. The Roland manuals were lost when the cloud machine was replaced; they must be uploaded again for further work on the 808 and 909. |
| Circuit models | A simulated reference for each 808 voice (decks, tables, hand checks), then the engine fitted to it. | In progress: A2, from 10 December. The TR-808 service notes cannot be fetched from this machine (the one reachable host has none; the others are refused), so the first decks rest on part values recorded second-hand in earlier transcripts and are marked so. Blocked on the owner for the drawings: the service notes' voice circuits, the trigger and accent circuit, the mixer sheet and the parts list. C2 found no open circuit-level 808 voice set and no public simulator netlist. |
| Page and panel | RC-808 page and panel. | Built (page published, panel, step sequencer; 909 page shares the drum page code). Not compared with a real machine. |
| Chips | The actual ICs and transistors identified from the parts list. | Not started for the 808: it waits on the service notes' parts list (A2's ask of 10 December). |

### 4c. RC-D (Model D), RC-106, RC-909 and the others

| Item | Done means | Status | Source |
|---|---|---|---|
| RC-D: documents | The service manual and the 1970s operation manual read. | Blocked on the owner: not read (every host that carries them is refused from the environment). Read: the 2022 reissue's owner's manual (84 pages) and two early drawings (the oscillator board, the filter "circuit no. 6"). The owner is asked for the service manual. | log-coordinator.md (A4 entry) |
| RC-D: circuit reference | Simulated reference. | Built by A6: `tools/spice/modeld/` (five decks, eight tables; `run.js` exit 0). Missing: VCA, contours, decay switch, glide, noise (no drawing read). The 1970 oscillator does not oscillate in simulation (cause unknown). Taper of the emphasis control is not on the drawing. | log-coordinator.md (A6 entry) |
| RC-D: engine | Delay-free ladder loop, drive from the circuit's ratios, 4x oversampling kept. | Changed on 10 December by B3: a delay-free ladder is now the default (`filterModel: 'delayfree'`). Against A6's simulated tables, filter response 93 of 96 rows (the old ladder 60) and self-oscillation 8 of 8 (old 3); keyboard tracking 0 of 8, left open. B3's benches not rerun by the coordinator. Differences A4 read against the code, not yet verified by a second reader: contour width 4 octaves against 9.7; keyboard tracking 1.0 against 0.967; glide 1 ms to 10 s per octave against 0.6 s at most. Missing: pitch wheel, mixer on/off switches, A-440 tone, overload lamp, external input. The cutoff dial's -4 to +4 reading by A4 was a misreading; travel is -5 to +5. Knob laws follow a modern recreation, not an original. | log-coordinator.md (A4, A5, 10 December correction); `memory.md` |
| RC-D: panel | Panel and page follow A4's 41-row table. | Handed back by P2 on 10 December: the CUTOFF, TUNE and FREQUENCY dials carry their numbers and end ticks (screenshots looked at by the coordinator). The desk has a live pitch wheel, MAIN OUT and A-440 rockers and an OVERLOAD lamp, which P2 did not see light. `panels-check` 275 and `solo-check` 245, exit 0. | log-coordinator.md (10 December entry) |
| RC-106: documents | The owner's manual and the full service notes read. | In progress: A7 resumed on the 21-page service notes found by A8. The owner's manual is unread; the owner is asked for it. | log-coordinator.md (A7, A8 entries) |
| RC-106: engine | Cutoff law and specification limits, then envelope shape, VCA table, chorus mix and centre delay, then topology. | Not started. The engine's filter sits about 1.7 octaves above the law at mid slider (arithmetic on read figures). Missing: the bender and its three sensitivities, LFO manual trigger, key transpose, the non-rotary assign mode. Pitch bend, Poly 2, filter oversampling and chorus character: open. Seeded per-voice variance and 4x oversampling done (T2). Nothing is taken from Roland firmware or tables derived from it. | log-coordinator.md (A7, A8 entries); `docs/plans/2026-11-09-roadmap.md` |
| RC-909: hats and cymbals | Real hats and cymbals from the owner's ROM images, verified by checksum. | Built: `Drums.loadRom`, images in `local/` (git-ignored); `rom909-check` 12 where the images are present. Blocked on the owner for committing the images: the repository must be made private first; `app/assets/tr909-rom/` is the target. | `memory.md`; `prd.md` 6d |
| RC-909: sampled set | The Rob Roy set as an option. | Done (`app/engine/sampled909.js`, `app/assets/tr909-robroy/`, never modified). | `memory.md` |
| RC-909: voices | Voices to the manual's tables. | As RC-808 (same score). | `memory.md` |
| Per-voice variance on the Juno, tuning error on the 303 | Seeded variance and drift. | Juno done (T2). 303 tuning error: not recorded as done. | `docs/plans/2026-11-21-strategy.md` (A3); `memory.md` |
| Juno chorus | Bucket-brigade model with Juno-60 values; delay sweep 1.66 to 5.35 ms. | Built (bucket-brigade chorus, switchable). Which figures are right for the 106 is unresolved until the manual is read. | `memory.md`; log-coordinator.md (A7 entry) |
| Listening and comparison | One real unit recorded with knob positions, compared with the app. | Blocked on the owner: no recording of a real unit is in hand. | `docs/plans/2026-11-21-strategy.md` section 6, point 5 |

---

## Phase 5. Settings: themes and font options

| Item | Done means | Status | Source |
|---|---|---|---|
| Themes | Several colour themes selectable in Settings, remembered. | Built by T1 on 10 December: Settings has an Appearance tab with seven themes and three text sizes (`themes-check` 46 and `themes-browser-check` 409, exit 0; the coordinator looked at the Paper theme's System Editor and the Tape theme's Appearance tab). Before that, Settings had an Audio tab and a View tab (default view, density, zoom, meter decay, peak hold, where a device opens) and an About tab; no theme or font key. Colours are defined in `app/ui/theme.css`. Which themes: question to the owner. | `app/ui/settings.js`; `prd.md` D21; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 03:35 EST) |
| Font options | A choice of UI fonts, no font files shipped unless licensed. | Built by T1 on 10 December: five interface fonts and three number fonts, taken from the computer's own installed fonts; no font files are shipped. Before that, no font files existed in the repository (no image, audio or font files; the app uses no fonts embedded). | `app/ui/settings.js`; `CLAUDE.md` (studio notes); `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 03:35 EST) |

---

## Phase 6. Info for every synth, drum machine and processor

| Item | Done means | Status | Source |
|---|---|---|---|
| Info button in the app and on each page | Each device window and page has an Info button opening a manual written here, naming its sources and linking to where the makers' documents can be read. | Built by I1 on 10 December: an Info window in the app (`Info.open(key)`) shows the manuals K6 wrote; `info-check` 251 and `browser-check` 56, exit 0; one screenshot (the HVT-303 manual, now RC-303) looked at. Not checked: Esc and focus return, the processor faces' buttons, phone width; the Info button on each page is not recorded. Ruling: the makers' manuals and brochures are not copied (other people's copyright; the repository and pages are public); the owner can rule otherwise for a private copy. A help page per device is in the old "well-rounded app" list. | `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` ruling 2; `docs/plans/2026-11-09-roadmap.md`; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entries 02:57 and 03:08 EST) |
| Manuals of our own | One written manual per instrument and processor. | Partly available as inputs: A1 (303), A4 (RC-D), A7 (106) transcripts; 808 and 909 service manuals were read by earlier crews and are lost; K6 wrote them on 10 December: seven machine files and one processor file under `docs/manual/` (992 lines; every machine file has the same eight headings). The figures were not re-derived by the coordinator. | `docs/research/2026-12-08-operator-crew/transcripts/`; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 02:57 EST) |
| Instrument pages go silent after a few seconds | The 303, D and 106 pages keep playing as the 909 page does. | Cause not found by G1 on 10 December (not reproduced in headless Chromium). By the owner's word the 303, D and 106 pages now default to the plain Web Audio engine, as the 909 does; the worklet voice is in each page's menu. G1 added a watchdog and a state line under each page's bar. The five pages were republished on 10 December. Nobody has listened. | `docs/research/2026-12-10-studio-crew/transcripts/log-G1.md`; BRIEF.md; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 03:35 EST) |
| Pages carry their own audio fixes | Space plays and stops, the page bar no longer repeats the panel's controls, phone widths. | Done by U1 (243 checks exit 0; transport goes Stop, Play, Stop on two presses of Space; page 390 px wide on the iPhone 13 profile). Not checked: Space with a button focused, other browsers. | `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (U1 entry); C1 findings 5 to 7 |

---

## Phase 7. The Guidance test track

| Item | Done means | Status | Source |
|---|---|---|---|
| Export considerably closer to the original | Render of the Guidance recreation matches the reference on level, bands, structure and the processing. | In progress as measurement only. The full render sits at -10.75 LUFS against the reference's -10.65. Open: V2 sub duck 14 to 15 dB too deep at 100 to 150 ms; baseline intro about 14 dB hot in the mids (synth level or EQ match, owner's call); mainA about 1 LU under its reference section; the 300 Hz to 1 kHz band several dB hotter than the reference in every section (measured, not listened to); the kick tune (44 Hz) a tritone off B and the "sub" possibly the kick's own tail; mid bass the likely cause of the mid excess. | `docs/plans/2026-10-23-desktop-build-plan.md` (milestone 5 status); `docs/archive/future.md` |
| Real lead melody and chord progression | `Song` data replaced by a transcription of the reference. | Not started (S12 not built). Depends on MIDI extraction (phase 1b) and the owner's recording. | `prd.md` S12; `docs/archive/future.md` (Open items 2) |
| Timbre measurements | Clap reverb decay, stab delay time, kick's first 20 ms, per-band L/R correlation, LUFS and true peak of the reference. | Not started (most synth settings in `song.js` are guesses). | `docs/archive/future.md` (Findings from research) |
| Analyse its processing and build the machines it needs | Reverb on the Freeverb topology with delay filters inside the feedback loop; AudioWorklet glue compressor; extended trigger-driven sidechain; worklet true-peak limiter. | Partly done (see phase 3 effects). Worklet true-peak limiter and the glue compressor not done. Open hat 1.5 kHz ring possibly filtered by its 3.5 kHz highpass; `song.js` sets `sub: 0` on the bass so the bass square layer is silent; the master meter reads about 10 percent of the signal: all listed as candidates, status unrecorded. | `docs/archive/future.md` |
| The Guidance recording | The reference file back on the machine. | Blocked on the owner: the recording was lost when the cloud machine was replaced and must be uploaded again. | `memory.md` (Lost and needed again) |
| Measurement method | Band-level method offset against O1, stab-step correlation, kick-glide fit on renders, build-section tempo octave. | Open (A9's list). | `docs/archive/future.md` (After Build Crew wave 2) |
| Listen | End-to-end listening. | Blocked on the owner: nobody has heard the app end to end. Thirteen MP3 renders were prepared for the owner on 5 December. | `memory.md` |

---

## Phase 8. Documents for the owner

| Item | Done means | Status | Source |
|---|---|---|---|
| One PDF of the design documents and specs | One PDF explaining the design and creation process, built from the design documents and specs. | Not started. Inputs: `docs/specs/` (moved from `docs/superpowers/specs/` this round), `docs/plans/`, `prd.md`. Desk team (K1 lead) owns it. | BRIEF.md (Documents table, Teams) |
| Instruction manual | A manual for the app and each instrument. | Not started. Folder `docs/manual/` is named in the brief "to come". | BRIEF.md |
| Tutorial | A step-by-step tutorial starting from a blank project. | Not started; depends on phase 1c. | BRIEF.md |

---

## Phase 9. The demo on Vercel

| Item | Done means | Status | Source |
|---|---|---|---|
| Playable pages as a small site | The five instrument pages and the app on one site with what this is and what it will be. | Partly done: on 10 December N1 reworked the root `index.html` as the demo's front page, with `site/` pages (about, credits, docs, video) and `tools/site-check.js` 113, exit 0. Before that, root `index.html` linked the app and the five pages; `vercel.json` and `.vercelignore` written; tested on a stand-in server (1280 and 390 px, no console errors, peaks 0.47 to 0.53 after start). Never run on Vercel. Blocked on the owner creating the Vercel project. | log-coordinator.md (F1 entry); `docs/DEPLOY.md` |
| Short usage video | A recorded short video. | Made by N1 on 10 December: a silent 54-second screen recording of the app, under `site/`. Not narrated; nobody has listened to it. | owner's message in BRIEF.md; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 02:43 EST) |
| Documents, GitHub links, credits | Pages for docs, links to the repository, credits and licences. | Partly done: on 10 December N1 built `site/` pages for docs, credits and the video (`site-check` 113, exit 0). `THIRD_PARTY.md` holds the credits table (eleven rows plus JC303 and CA-72 value rows added 8 December). | BRIEF.md; log-coordinator.md (A3, A6 entries); `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (entry 02:43 EST) |
| Pages' sharing terms | The hosted 909 page carries the Rob Roy samples and the owner's ROM images. | Open: the earlier private pages did; a public deployment must not carry the ROM images, and the repository must be private before they are committed. | `memory.md` (Published pages); `prd.md` 6d row 5 |
| Production and preview | Production from `main`, preview from `preview`. | The default branch is `main` now (set by the owner on 10 December, per the coordinator's last log entries). The Vercel project is still not created, so nothing is deployed; blocked on the owner. | log-coordinator.md (F1 entry) |

---

## Older open items

From `docs/archive/future.md`, `memory.md` and the plans, not placed above. Obsolete only where a source says so.

- Studio mix, 300 Hz to 1 kHz hot by several dB: in phase 7.
- Item 3 of the Open items of `docs/archive/future.md`, an unidentified 404 in the studio page's console, probably the favicon: not confirmed. Source: `docs/archive/future.md`. The archived studio is frozen (fix only if asked, `CLAUDE.md`).
- Item 4, attribution on commit `546a2c6` names a model; fixing it needs a rewrite of a pushed branch and the owner's go-ahead. Source: `docs/archive/future.md`.
- Item 5, automatic context dumps: not set up. The brief assigns the dump rule to the coordinator (`CLAUDE.md`: a dump every 7 to 8 user updates).
- The studio UI skips non-numeric spec entries; live tweaks overwritten by section ramps: both closed by the Build Crew (the `held` set, select and toggle widgets). Source: `docs/plans/2026-10-23-desktop-build-plan.md`. These two entries in `future.md` are obsolete by that source.
- Ideas: save and load a song as JSON (done: Project save and open), keyboard-driven pattern editor (the Step View), per-track sidechain sources (open), a reference-analysis script (done in part: `tools/score.py`), export stems (done). Source: `docs/archive/future.md`; `memory.md`.
- Milestone 6 pieces: `SongDoc.sliceToTrack`, the offline Python front end writing the bundle, A/B with level match (done), the load/modify/create rule. Source: `docs/plans/2026-10-23-desktop-build-plan.md`.
- Device windows as OS windows or in-app panels; whether instruments get a real bypass parameter; the two bass models' filter slope disagreement. Source: the same plan's "Open items".
- Native engine behind the `Host` interface (JUCE or Tracktion), and a one-week spike of `node-web-audio-api` first, if "more powerful" means real plug-ins and low latency. Source: the same. Related to phase 3's plug-in design.
- Kits and patterns do nothing on a sampled 909 kit; `assets.js` asks for the Rob Roy set when the manifest cannot be read; the app's toolbar is wider than a phone (partly fixed); the sampler's round robin counts from a render's start; nothing run in Electron for `readRoms`, `importRoms`, `makeDirectory`; hardened-runtime and Open Anyway unconfirmed on a Mac. Source: `memory.md` (Open small items).
- T2's seed requests for `sequencer.js` and panel knobs are not applied; T3 (fitting by synthesis) paused. Source: `memory.md`.
- Stage D of the strategy: a drum-piece separator trained on the app's own renders (needs a GPU the sandbox lacks); isolation by example. Source: `docs/plans/2026-11-21-strategy.md`.
- Pattern length under sixteen steps: addressed by variant timing on 8 December; the 303 panel's 8 of 64 pattern slots remain. Sources: D1's log; B2's entry.
- Minimal target tracks (batch 5): a catalogue of ten picks exists; the owner supplies the files; nothing is committed. Source: `docs/plans/2026-11-09-roadmap.md`.
- Two reports not written: the Operator Crew's report (written when D1, B3 and A7 hand back). Source: log-coordinator.md (10 December).
- Not read: the papers cited in A5's file, the Model D service manual, the Juno-106 owner's manual, and parts of S2, S3 and C3 that rest on search summaries. See `RESEARCH.md`.

---

## Waiting on the owner

Each of these is an ask recorded in a source; none can be done by the agents.

1. **Create the Vercel project**: Add New, Project, import this repository, framework preset "Other", production branch `main`. The coordinator's attempt was refused with a 403, and the project was still not created on 10 December. Source: `docs/research/2026-12-08-operator-crew/transcripts/log-coordinator.md` (F1 entry).
2. **Set GitHub's default branch to `main`** (it was still the old `claude/` branch; clone with `-b main`). Done by the owner on 10 December: the default branch is `main`. Source: `memory.md`; `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (last entries).
3. **Start the first desktop build**: Actions, build, Run workflow once the default branch is `main`, or push the tag `v0.2.0`. The session's attempt was refused. Source: `memory.md` (Next, in order).
4. **Make the repository private** so the 909's ROM images can go into `app/assets/tr909-rom/`. Source: `memory.md`; `prd.md` 6d.
5. **Upload the Roland manuals again** (the three Roland manuals were lost with the cloud machine) and **the Guidance recording**. Source: `memory.md` (Lost and needed again).
6. **The Model D's service manual** (and the 1970s operation manual); **the Juno-106 owner's manual**; **the 303's two PDFs** (or the hosts allowed in the environment's settings) so pages can be read as images. Sources: log-coordinator.md (A1, A4, A7 entries).
7. **The makers' manuals and brochures for each synth, drum machine and processor**: the agents were asked to find them or ask; they cannot reach the hosts. The ruling is that they are not copied into the pages; the owner can rule otherwise for a private copy. Sources: BRIEF.md; Studio Crew's coordinator log, ruling 2.
8. **Recordings of real units**: dry recordings of a 303, Model D, Juno, 808 or 909 with the knob settings written down; panel photos. Sources: `memory.md`; `docs/plans/2026-11-21-strategy.md` section 6.
9. **A run on a Mac**: the packaged app, the Open Anyway steps, the separator, Electron's native dialogs. Sources: `memory.md`; the plan's milestone 3 status.
10. **Listening**: to the five pages, the Render Room, the thirteen renders, and the app end to end. Source: `memory.md`.
11. **A list of VST and AU plug-ins wanted.** Source: `memory.md`.
12. **Renaming the repository**: done by the owner on 10 December 2026 (`CarlosFranzetti/Recut`).
13. **A ruling on the unsaved Mixer state** (mute and solo saved in the document or not) and on the 303 manual's conflicting values, when the sources come. Source: log-coordinator.md (U4 entry); A1 entry.

---

## Questions for the owner

Short, each answerable in a line.

1. **Plug-ins.** Which formats on which platforms: VST3 on all three, AU on macOS only, CLAP later? R1 recommends no VST2. Source for the options: `docs/research/2026-11-26-pressing-crew/transcripts/R1-plugin-hosting.md`.
2. **Native code.** Is a C++ sidecar (a separate native process, needs CMake and per-platform CI builds) acceptable in a repository that has had no build step until now? Same source.
3. **Plug-in latency.** Is a live plug-in path in the first version, or is an offline bake (render a track through a plug-in, load the result) enough to start? R1 stage 0 and 1 against stage 2.
4. **Recording.** Does a live vocal or instrument need monitoring with low latency while recording, or is record-then-play enough? Monitoring through the browser's audio stack carries latency that nobody has measured.
5. **Themes.** Which themes: dark and light only, or a list (for example one per instrument family)? Which fonts: system fonts only, or a few bundled open-licence fonts?
6. **Info panels.** Confirm that the makers' manuals are linked and not copied into the public pages, with a private-copy option left to you. Source: Studio Crew's coordinator log, ruling 2.
7. **Starting blank.** Should the app open on an empty project, or on a start screen with three choices (Import audio, Add machines, Open a project)?
8. **Order inside phase 4.** After the RC-303 and RC-808, which comes next: RC-909, RC-D or RC-106?
9. **Guidance.** For the closer export: is the target the mix as it is, or the 300 Hz to 1 kHz balance matched to the reference by an EQ match (the owner's call per the Ear Crew)? Source: `docs/plans/2026-10-23-desktop-build-plan.md` (milestone 5 status).
10. **Separation models.** Which optional models with non-commercial or missing licences should be listed as downloads? Source: `prd.md` 6d row 4; `docs/plans/2026-11-21-strategy.md` section 6.
11. **The demo.** Which pages go on the public site, and may the 909 page carry the Rob Roy samples there (its terms are in `app/assets/tr909-robroy/`)?
