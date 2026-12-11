# Roundtable

What the crews found, by subject and with pointers into these folders, is in `RESEARCH.md` at the repository root. This file lists the crews and indexes their records.

Roundtable is the name for how research is done in this repo: a team of agents on different models researches a question in parallel, writes every finding to a transcript file, reads each other's work, argues about it in writing, and (when asked) votes. The coordinator (the Fable session) writes the brief, runs the rounds and writes the final referenced report. Nothing is reported that is not in a transcript.

Standing rules, repeated in every brief: cite only URLs actually seen, mark every claim verified or unverified, invent no names, give prices only with dates, say "not found" rather than guess.

## Groups

| Group | Date | Question | Folder | Status |
|-------|------|----------|--------|--------|
| Gear Crew | 2026-10-23 | What plugins, instruments, effects and analysis tools could recreate a source track inside Recut, and what runs in a browser? | `2026-10-23-plugin-gear/` | Complete: 12 reports, 2 critiques with measurements, 10 answers, 2 syntheses. See REPORT.md; the corrected measurement table is in transcripts/round4-O1.md. |
| Build Crew | 2026-10-23 | Build the web and desktop app from the reports: Host, widgets, faces, System Editor, Step View, windows, Electron shell, audio fixes, scoring loop. | `2026-10-23-build-crew/` | Complete (2026-10-24). Wave 1 built `app/`; wave 2 reviewed, fixed and added the sampler. `DISCUSSION.md` (compiled from the logs) and `REPORT.md`. |
| Ear Crew | 2026-10-24 | Make the recreation sound like the original, with every sound accounted for: five analysts measure the owner's file against the app, a cross-read settles disputes, a spec is built and scored in a render loop. | `2026-10-24-ear-crew/` | Round 3 paused after four scored passes (within 0.5 LU per section, 13 to 18 of 29 bands within 2 dB) for the owner to listen. `V3-SPEC.md`, `DISCUSSION.md` (35 threads), `REPORT.md`. |
| Crate Crew | 2026-11-09 | Very minimal tracks (one synth, one drum machine; early electro) to target after Guidance, with documented gear. | `2026-11-09-crate-crew/` | Done: 38 candidates, ten picks; `REPORT.md`. The owner supplies the files. |
| Box Crew | 2026-11-09 | Batch 1 the Kontakt-class sampler, batch 2 the TR-808 and TR-909: what the instruments do, the circuits, the licences, then the build. | `2026-11-09-box-crew/` | Built: sampler and 27 drum voices fitted to the owner's service manuals in two passes and scored against the manuals' tables (86 pass, 19 fail); `REPORT.md` with an addendum of 11 November. The coordinator's log for all three 2026-11-09 crews is here. |
| Lab Crew | 2026-11-09 | Element classification: synth or sample, mono or poly, FM or analog, reverb, 808 or 909, nearest recreation; separation that runs in the sandbox. | `2026-11-09-lab-crew/` | Done to its first plan: `app/analysis/` with six decisions, confidences and a suggested recreation, `tools/analyze.js`, HT-Demucs as the default separator; scored on the engine's own renders only. `REPORT.md`. |
| Patch Crew | 2026-11-11 | Classic synths and hardware-style windows: a TB-303, a Minimoog Model D and a Juno-style poly as AudioWorklet instruments, and floating panels drawn after the hardware for those and the drum machines. | `2026-11-11-patch-crew/` | Done: the engine (`tb303`, `modeld`, `juno`; classics-check 110) and five panels (panels-check 116). `DISCUSSION.md` (25 threads), `REPORT.md`. Nobody has listened yet. |
| Dubplate Crew | 2026-11-11 | Batch 4: import a track, separate and analyse it, build a project from the suggested recreations, save it at once, and A/B it against the original with level match. | `2026-11-11-dubplate-crew/` | Built and verified; `REPORT.md` (compiled by the scribe from the records, 27 November). |
| Stem Crew | 2026-11-21 | Research: how commercial tools (iZotope RX and others) analyse and separate audio, every open separation engine and how stems are handled, and a second version of the app's detection engine. | `2026-11-21-stem-crew/` | Done: three transcripts and `REPORT.md`; the plan is `docs/plans/2026-11-21-strategy.md`. |
| Circuit Crew | 2026-11-21 | Research: the chips and schematics of the five instruments, open emulations and reverse-engineering projects, and the modelling methods the best emulations use. | `2026-11-21-circuit-crew/` | Done: three transcripts and `REPORT.md`; the plan is `docs/plans/2026-11-21-strategy.md`. |
| Showroom Crew | 2026-11-26 | A page for each instrument that plays in a browser, with step sequencers, a presets engine and pattern save and load, also in the app. | `2026-11-26-showroom-crew/` | Built and verified; five pages published; `REPORT.md`. |
| Pressing Crew | 2026-11-26 | Version 0.2: audio export and import, a mixer and a clip view, settings, packaged builds for three platforms; research for 0.3 (VST and AU hosting). | `2026-11-26-pressing-crew/` | Built and verified as version 0.2.0; builds never run on GitHub; `REPORT.md`. |
| Selector Crew | 2026-11-27 | First build round of the strategy plan: the separator's float output and residual, oversampling and seeded variance in the Juno, and fitting by synthesis on the app's own renders (the detection engine's second version, step C1). | `2026-11-27-selector-crew/` | Built 27 November, resumed 8 December, no REPORT.md. T1 (float stems, residual, sidecar fields) and T2 (4x Juno oversampling, seeded variance, 303 `tuneError` row) handed back with their own checks; the coordinator had rerun none at the pause, and T2's requests to the engine owner were not applied then (the Juno rows are dormant in the app). T3 (`fit.js`, `fit-check.js`) stopped at reading and is unfinished; `fit-check.js` must not be run. See `RESEARCH.md`. |
| Cutting Crew | 2026-12-05 | Thirteen MP3s for the owner: the V3 fourth pass of 24 October, the renders since, the same material from today's tree, and a new V3 with the 909; titled, described and tagged. | `2026-12-05-cutting-crew/` | Delivered 5 December; the coordinator's log holds the checks. |
| Operator Crew | 2026-12-08 | The standing brief of 8 December: one synthesizer at a time (303, Model D, 106), their documents, circuits and open emulations, and a UX review of the app. | `2026-12-08-operator-crew/` | Three agents (D1, B3, A7) were stopped by the usage limit on 8 December and resumed on 10 December; `REPORT.md` written 10 December from the records. |
| Studio Crew | 2026-12-10 | First round run as teams, each with a lead who keeps a machine or feature across rounds: housekeeping and documents, the engine, import, the 303, 808, Model D and 106 teams, pages, effects, brand and plug-ins. | `2026-12-10-studio-crew/` | In progress. |
| Faceplate | 2026-10-23 | How should the Recut DAW be laid out, and how does each device get its own look? Ableton Live and Logic Pro as references. | `2026-10-23-faceplate-layout/` | Complete: 12 reports, 12 discussion files, 12 ballots; Strip Bench won and is now the System Editor view. A round-5 follow-up (desktop, floating windows, Step View) is in transcripts/round5-*. See REPORT.md, DISCUSSION.md, VOTE.md and the canvas linked in the report. |

Each group folder holds `BRIEF.md`, `transcripts/` (one file per agent per round), and `REPORT.md` by the coordinator. Faceplate also has `DISCUSSION.md` and `VOTE.md`, the separate transcript of the group's debate and ballot.

## Names

- **Roundtable** is the process: agent teams on several models research in parallel, write every finding to a transcript, read each other, argue in writing, vote or settle disputes by measurement, and the coordinator writes the report.
- **The Soundsystem** is the whole company of agents across every group, named 2026-10-24 at the owner's request. In dub a sound system is the crew as a whole, from the selectors and the engineer to the box builders, and that is what these agents are to this studio. The coordinator (the Fable session) is its operator.
- Each group is a **crew** with its own name and roster: Gear Crew, Faceplate, Build Crew, Ear Crew, Crate Crew, Box Crew, Lab Crew, Patch Crew, Dubplate Crew, Stem Crew, Circuit Crew, Showroom Crew, Pressing Crew, Selector Crew, Cutting Crew, Operator Crew, Studio Crew. Inside a crew, agents carry a role id (H1, S3, O2; F-S4; A7; E1) and a model, not a personal name, so a reader can tell which model said what.
- Compilers of the discussion transcripts are "the scribe"; the coordinator appears in every log as "the coordinator".

## Transcript index

Every file an agent wrote, as a record. Line counts at the time of this index.

**`2026-10-23-build-crew/`**

- `2026-10-23-build-crew/BRIEF.md` (28 lines)
- `2026-10-23-build-crew/DISCUSSION.md` (815 lines)
- `2026-10-23-build-crew/REPORT.md` (99 lines)
- `2026-10-23-build-crew/transcripts/log-A1.md` (127 lines)
- `2026-10-23-build-crew/transcripts/log-A10.md` (106 lines)
- `2026-10-23-build-crew/transcripts/log-A11.md` (155 lines)
- `2026-10-23-build-crew/transcripts/log-A2.md` (55 lines)
- `2026-10-23-build-crew/transcripts/log-A3.md` (61 lines)
- `2026-10-23-build-crew/transcripts/log-A4.md` (97 lines)
- `2026-10-23-build-crew/transcripts/log-A5.md` (89 lines)
- `2026-10-23-build-crew/transcripts/log-A6.md` (95 lines)
- `2026-10-23-build-crew/transcripts/log-A7.md` (170 lines)
- `2026-10-23-build-crew/transcripts/log-A8.md` (192 lines)
- `2026-10-23-build-crew/transcripts/log-A9.md` (252 lines)
- `2026-10-23-build-crew/transcripts/log-coordinator.md` (207 lines)

**`2026-10-23-faceplate-layout/`**

- `2026-10-23-faceplate-layout/BRIEF.md` (66 lines)
- `2026-10-23-faceplate-layout/DISCUSSION.md` (1160 lines)
- `2026-10-23-faceplate-layout/REPORT.md` (98 lines)
- `2026-10-23-faceplate-layout/VOTE.md` (280 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FH1-ableton-layout.md` (208 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FH2-logic-layout.md` (226 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FH3-instrument-faces.md` (239 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FH4-effect-faces.md` (185 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FH5-mixer-transport-arrangement.md` (225 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FO1-design-director.md` (335 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FO2-tech-lead.md` (331 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FS1-browser-daws.md` (196 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FS2-implementation.md` (222 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FS3-remix-ia.md` (264 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FS4-visual-system.md` (256 lines)
- `2026-10-23-faceplate-layout/transcripts/round1-FS5-interaction.md` (176 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FH1.md` (76 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FH2.md` (65 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FH3.md` (74 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FH4.md` (75 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FH5.md` (60 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FO1.md` (153 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FO2.md` (155 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FS1.md` (82 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FS2.md` (68 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FS3.md` (77 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FS4.md` (81 lines)
- `2026-10-23-faceplate-layout/transcripts/round2-FS5.md` (91 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FH1-ballot.md` (13 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FH2-ballot.md` (13 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FH3-ballot.md` (13 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FH4-ballot.md` (13 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FH5-ballot.md` (15 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FO1-ballot.md` (13 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FO2-ballot.md` (13 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FS1-ballot.md` (10 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FS2-ballot.md` (13 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FS3-ballot.md` (13 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FS4-ballot.md` (13 lines)
- `2026-10-23-faceplate-layout/transcripts/round3-FS5-ballot.md` (13 lines)
- `2026-10-23-faceplate-layout/transcripts/round5-FH2-floating-windows.md` (162 lines)
- `2026-10-23-faceplate-layout/transcripts/round5-FH3-instrument-windows.md` (237 lines)
- `2026-10-23-faceplate-layout/transcripts/round5-FH4-effect-windows.md` (228 lines)
- `2026-10-23-faceplate-layout/transcripts/round5-FO1-window-system.md` (302 lines)
- `2026-10-23-faceplate-layout/transcripts/round5-FO2-desktop-build.md` (238 lines)
- `2026-10-23-faceplate-layout/transcripts/round5-FS5-step-view.md` (197 lines)

**`2026-10-23-plugin-gear/`**

- `2026-10-23-plugin-gear/BRIEF.md` (84 lines)
- `2026-10-23-plugin-gear/REPORT.md` (104 lines)
- `2026-10-23-plugin-gear/transcripts/round1-H1-kick-sub.md` (139 lines)
- `2026-10-23-plugin-gear/transcripts/round1-H2-bass.md` (130 lines)
- `2026-10-23-plugin-gear/transcripts/round1-H3-stab-pad.md` (132 lines)
- `2026-10-23-plugin-gear/transcripts/round1-H4-drums.md` (138 lines)
- `2026-10-23-plugin-gear/transcripts/round1-H5-lead-fx-browser-synths.md` (138 lines)
- `2026-10-23-plugin-gear/transcripts/round1-O1-whys-and-hows.md` (359 lines)
- `2026-10-23-plugin-gear/transcripts/round1-O2-daw-possibilities.md` (368 lines)
- `2026-10-23-plugin-gear/transcripts/round1-S1-sidechain-compression.md` (162 lines)
- `2026-10-23-plugin-gear/transcripts/round1-S2-delay-reverb.md` (148 lines)
- `2026-10-23-plugin-gear/transcripts/round1-S3-saturation-eq-filter.md` (207 lines)
- `2026-10-23-plugin-gear/transcripts/round1-S4-limiter-width-modulation.md` (154 lines)
- `2026-10-23-plugin-gear/transcripts/round1-S5-stems-transcription.md` (278 lines)
- `2026-10-23-plugin-gear/transcripts/round2-O1.md` (226 lines)
- `2026-10-23-plugin-gear/transcripts/round2-O2.md` (340 lines)
- `2026-10-23-plugin-gear/transcripts/round3-H1.md` (131 lines)
- `2026-10-23-plugin-gear/transcripts/round3-H2.md` (155 lines)
- `2026-10-23-plugin-gear/transcripts/round3-H3.md` (155 lines)
- `2026-10-23-plugin-gear/transcripts/round3-H4.md` (200 lines)
- `2026-10-23-plugin-gear/transcripts/round3-H5.md` (124 lines)
- `2026-10-23-plugin-gear/transcripts/round3-S1.md` (216 lines)
- `2026-10-23-plugin-gear/transcripts/round3-S2.md` (133 lines)
- `2026-10-23-plugin-gear/transcripts/round3-S3.md` (170 lines)
- `2026-10-23-plugin-gear/transcripts/round3-S4.md` (183 lines)
- `2026-10-23-plugin-gear/transcripts/round3-S5.md` (258 lines)
- `2026-10-23-plugin-gear/transcripts/round4-O1.md` (296 lines)
- `2026-10-23-plugin-gear/transcripts/round4-O2.md` (400 lines)

**`2026-10-24-ear-crew/`**

- `2026-10-24-ear-crew/BRIEF.md` (50 lines)
- `2026-10-24-ear-crew/DISCUSSION.md` (779 lines)
- `2026-10-24-ear-crew/REPORT.md` (98 lines)
- `2026-10-24-ear-crew/V3-SPEC.md` (706 lines)
- `2026-10-24-ear-crew/transcripts/E1-low-end.md` (545 lines)
- `2026-10-24-ear-crew/transcripts/E2-mids.md` (193 lines)
- `2026-10-24-ear-crew/transcripts/E3-drums-top.md` (299 lines)
- `2026-10-24-ear-crew/transcripts/E4-arrangement-samples.md` (273 lines)
- `2026-10-24-ear-crew/transcripts/E5-mix.md` (474 lines)
- `2026-10-24-ear-crew/transcripts/log-A7.md` (299 lines)
- `2026-10-24-ear-crew/transcripts/log-A8.md` (141 lines)
- `2026-10-24-ear-crew/transcripts/log-A9.md` (1073 lines)
- `2026-10-24-ear-crew/transcripts/log-coordinator.md` (162 lines)

**`2026-11-09-box-crew/`**

- `2026-11-09-box-crew/BRIEF.md` (17 lines)
- `2026-11-09-box-crew/REPORT.md` (58 lines)
- `2026-11-09-box-crew/transcripts/B1-sampler.md` (627 lines)
- `2026-11-09-box-crew/transcripts/B2-808.md` (306 lines)
- `2026-11-09-box-crew/transcripts/B3-909.md` (365 lines)
- `2026-11-09-box-crew/transcripts/log-A1.md` (91 lines)
- `2026-11-09-box-crew/transcripts/log-A12.md` (66 lines)
- `2026-11-09-box-crew/transcripts/log-A15.md` (73 lines)
- `2026-11-09-box-crew/transcripts/log-A3.md` (16 lines)
- `2026-11-09-box-crew/transcripts/log-A4.md` (34 lines)
- `2026-11-09-box-crew/transcripts/log-A6.md` (13 lines)
- `2026-11-09-box-crew/transcripts/log-A7.md` (45 lines)
- `2026-11-09-box-crew/transcripts/log-A9.md` (177 lines)
- `2026-11-09-box-crew/transcripts/log-coordinator.md` (127 lines)

**`2026-11-09-crate-crew/`**

- `2026-11-09-crate-crew/BRIEF.md` (18 lines)
- `2026-11-09-crate-crew/REPORT.md` (42 lines)
- `2026-11-09-crate-crew/transcripts/C1-electro.md` (97 lines)
- `2026-11-09-crate-crew/transcripts/C2-minimal.md` (94 lines)

**`2026-11-09-lab-crew/`**

- `2026-11-09-lab-crew/BRIEF.md` (15 lines)
- `2026-11-09-lab-crew/REPORT.md` (63 lines)
- `2026-11-09-lab-crew/transcripts/L1-methods.md` (360 lines)
- `2026-11-09-lab-crew/transcripts/log-L2.md` (440 lines)

**`2026-11-11-dubplate-crew/`**

- `2026-11-11-dubplate-crew/BRIEF.md` (73 lines)
- `2026-11-11-dubplate-crew/REPORT.md` (90 lines)
- `2026-11-11-dubplate-crew/transcripts/log-D1.md` (207 lines)
- `2026-11-11-dubplate-crew/transcripts/log-D2.md` (55 lines)
- `2026-11-11-dubplate-crew/transcripts/log-D3.md` (57 lines)
- `2026-11-11-dubplate-crew/transcripts/log-coordinator.md` (43 lines)

**`2026-11-11-patch-crew/`**

- `2026-11-11-patch-crew/BRIEF-303-focus.md` (29 lines)
- `2026-11-11-patch-crew/BRIEF.md` (39 lines)
- `2026-11-11-patch-crew/DISCUSSION.md` (469 lines)
- `2026-11-11-patch-crew/REPORT.md` (68 lines)
- `2026-11-11-patch-crew/transcripts/P1-303-second-pass.md` (187 lines)
- `2026-11-11-patch-crew/transcripts/P1-303.md` (207 lines)
- `2026-11-11-patch-crew/transcripts/P2-modeld.md` (399 lines)
- `2026-11-11-patch-crew/transcripts/P3-juno.md` (275 lines)
- `2026-11-11-patch-crew/transcripts/log-P4.md` (120 lines)
- `2026-11-11-patch-crew/transcripts/log-P5.md` (339 lines)
- `2026-11-11-patch-crew/transcripts/log-coordinator.md` (177 lines)

**`2026-11-21-circuit-crew/`**

- `2026-11-21-circuit-crew/BRIEF.md` (25 lines)
- `2026-11-21-circuit-crew/REPORT.md` (23 lines)
- `2026-11-21-circuit-crew/transcripts/C1-hardware.md` (446 lines)
- `2026-11-21-circuit-crew/transcripts/C2-open-emulations.md` (293 lines)
- `2026-11-21-circuit-crew/transcripts/C3-methods.md` (536 lines)
- `2026-11-21-circuit-crew/transcripts/log-coordinator.md` (45 lines)

**`2026-11-21-stem-crew/`**

- `2026-11-21-stem-crew/BRIEF.md` (27 lines)
- `2026-11-21-stem-crew/REPORT.md` (24 lines)
- `2026-11-21-stem-crew/transcripts/S1-izotope.md` (202 lines)
- `2026-11-21-stem-crew/transcripts/S2-separation.md` (255 lines)
- `2026-11-21-stem-crew/transcripts/S3-detection.md` (544 lines)
- `2026-11-21-stem-crew/transcripts/log-coordinator.md` (27 lines)

**`2026-11-26-pressing-crew/`**

- `2026-11-26-pressing-crew/BRIEF.md` (51 lines)
- `2026-11-26-pressing-crew/REPORT.md` (133 lines)
- `2026-11-26-pressing-crew/transcripts/N1-naming.md` (128 lines)
- `2026-11-26-pressing-crew/transcripts/R1-plugin-hosting.md` (229 lines)
- `2026-11-26-pressing-crew/transcripts/R2-views-settings-distribution.md` (296 lines)
- `2026-11-26-pressing-crew/transcripts/log-E1.md` (388 lines)
- `2026-11-26-pressing-crew/transcripts/log-G1.md` (145 lines)
- `2026-11-26-pressing-crew/transcripts/log-K1.md` (131 lines)
- `2026-11-26-pressing-crew/transcripts/log-V1.md` (68 lines)
- `2026-11-26-pressing-crew/transcripts/log-V2.md` (64 lines)
- `2026-11-26-pressing-crew/transcripts/log-V3.md` (18 lines)
- `2026-11-26-pressing-crew/transcripts/log-coordinator.md` (104 lines)

**`2026-11-26-showroom-crew/`**

- `2026-11-26-showroom-crew/BRIEF.md` (39 lines)
- `2026-11-26-showroom-crew/REPORT.md` (102 lines)
- `2026-11-26-showroom-crew/transcripts/log-G2.md` (116 lines)
- `2026-11-26-showroom-crew/transcripts/log-W1.md` (149 lines)
- `2026-11-26-showroom-crew/transcripts/log-W2.md` (110 lines)
- `2026-11-26-showroom-crew/transcripts/log-W3.md` (104 lines)
- `2026-11-26-showroom-crew/transcripts/log-W4.md` (5 lines)
- `2026-11-26-showroom-crew/transcripts/log-coordinator.md` (55 lines)

**`2026-11-27-selector-crew/`**

- `2026-11-27-selector-crew/BRIEF.md` (38 lines)
- `2026-11-27-selector-crew/transcripts/log-T1.md` (91 lines)
- `2026-11-27-selector-crew/transcripts/log-T2.md` (229 lines)
- `2026-11-27-selector-crew/transcripts/log-T3.md` (20 lines)
- `2026-11-27-selector-crew/transcripts/log-coordinator.md` (38 lines)

**`2026-12-05-cutting-crew/`**

- `2026-12-05-cutting-crew/BRIEF.md` (58 lines)
- `2026-12-05-cutting-crew/transcripts/log-coordinator.md` (25 lines)

**`2026-12-08-operator-crew/`**

- `2026-12-08-operator-crew/BRIEF.md` (83 lines)
- `2026-12-08-operator-crew/REPORT.md` (178 lines)
- `2026-12-08-operator-crew/transcripts/A1-303-documents.md` (240 lines)
- `2026-12-08-operator-crew/transcripts/A2-303-circuit.md` (207 lines)
- `2026-12-08-operator-crew/transcripts/A3-303-emulations.md` (236 lines)
- `2026-12-08-operator-crew/transcripts/A4-D-documents.md` (225 lines)
- `2026-12-08-operator-crew/transcripts/A5-D-emulations.md` (159 lines)
- `2026-12-08-operator-crew/transcripts/A6-D-circuit.md` (196 lines)
- `2026-12-08-operator-crew/transcripts/A7-106-documents.md` (339 lines)
- `2026-12-08-operator-crew/transcripts/A8-106-emulations.md` (202 lines)
- `2026-12-08-operator-crew/transcripts/C1-ux-review.md` (116 lines)
- `2026-12-08-operator-crew/transcripts/channel.md` (210 lines)
- `2026-12-08-operator-crew/transcripts/log-A1.md` (5 lines)
- `2026-12-08-operator-crew/transcripts/log-A2.md` (10 lines)
- `2026-12-08-operator-crew/transcripts/log-A3.md` (9 lines)
- `2026-12-08-operator-crew/transcripts/log-A4.md` (8 lines)
- `2026-12-08-operator-crew/transcripts/log-A5.md` (11 lines)
- `2026-12-08-operator-crew/transcripts/log-A6.md` (6 lines)
- `2026-12-08-operator-crew/transcripts/log-A7.md` (4 lines)
- `2026-12-08-operator-crew/transcripts/log-A8.md` (9 lines)
- `2026-12-08-operator-crew/transcripts/log-B1.md` (95 lines)
- `2026-12-08-operator-crew/transcripts/log-B2.md` (4 lines)
- `2026-12-08-operator-crew/transcripts/log-B3.md` (117 lines)
- `2026-12-08-operator-crew/transcripts/log-C1.md` (2 lines)
- `2026-12-08-operator-crew/transcripts/log-D1.md` (94 lines)
- `2026-12-08-operator-crew/transcripts/log-F1.md` (7 lines)
- `2026-12-08-operator-crew/transcripts/log-L1.md` (3 lines)
- `2026-12-08-operator-crew/transcripts/log-P2.md` (63 lines)
- `2026-12-08-operator-crew/transcripts/log-U1.md` (20 lines)
- `2026-12-08-operator-crew/transcripts/log-U2.md` (7 lines)
- `2026-12-08-operator-crew/transcripts/log-U3.md` (9 lines)
- `2026-12-08-operator-crew/transcripts/log-U4.md` (15 lines)
- `2026-12-08-operator-crew/transcripts/log-coordinator.md` (179 lines)

**`2026-12-10-studio-crew/`**

- `2026-12-10-studio-crew/BRIEF.md` (73 lines)
- `2026-12-10-studio-crew/transcripts/channel.md` (51 lines)
- `2026-12-10-studio-crew/transcripts/log-A2.md` (4 lines)
- `2026-12-10-studio-crew/transcripts/log-E1.md` (4 lines)
- `2026-12-10-studio-crew/transcripts/log-G1.md` (4 lines)
- `2026-12-10-studio-crew/transcripts/log-K1.md` (7 lines)
- `2026-12-10-studio-crew/transcripts/log-K3.md` (4 lines)
- `2026-12-10-studio-crew/transcripts/log-K4.md` (13 lines)
- `2026-12-10-studio-crew/transcripts/log-coordinator.md` (20 lines)

**`./`**

- `README.md` (275 lines)

**The earlier name.** On 10 December 2026 (evening) the owner had the app's earlier name replaced by Recut in every document, the transcripts, briefs and reports here included (718 places in 121 files, done by the coordinator in one pass; the HVT model names were left). That is the one edit made to these records. Where a sentence speaks of a rename "from Recut to Recut", or of a folder `olde Recut dub studio/`, the first name was the earlier one; `git log` has the original wording.
