# Operator Crew report: the HVT-303 circuit, the HVT-D and HVT-106 research, the app's first pass of fixes, and what was left open

Scribe's report (K10, Studio Crew; saved to this file by the coordinator, who checked ten of its figures against the records and corrected one), written 10 December 2026 (ET) from the round's written records only: `BRIEF.md`, `transcripts/log-A1.md` to `log-A8.md`, `log-B1.md`, `log-B2.md`, `log-B3.md`, `log-C1.md`, `log-D1.md`, `log-F1.md`, `log-L1.md`, `log-P2.md`, `log-U1.md` to `log-U4.md`, `log-coordinator.md`, the research transcripts `A1` to `A8`, `C1-ux-review.md`, and the channel (`channel.md`, read in part). For what happened after the round: `HISTORY.md`, `memory.md`, `ROADMAP.md` and the Studio Crew's `log-coordinator.md`, read in part. No check was run and nothing was measured for this report. Figures are given as "the log reports"; what the coordinator reran itself is kept apart from what only an agent measured.

Names: the round predates the rename of 10 December and its records use Havantechno, HVT-303, HVT-D, HVT-106, HVT-808 and HVT-909. This report uses those names. Since 10 December the instruments are called RC-303, RC-D, RC-106, RC-808 and RC-909 (CLAUDE.md, memory.md).

Stated plainly, as the records state it: nobody has listened to any of it, and nothing was compared with a real unit. No transcript or log of the round says otherwise. The ngspice tables are built from generic transistor models, not from measurements of a unit.

Models are given as the BRIEF's table gives them, as role labels. Wave 1 was dispatched at 19:28 EST (00:28 UTC on 9 December), wave 2 at about 19:51 EST, wave 3 at 20:12 EST (log-coordinator.md). Times in the logs are Eastern.

## 1. The question

The owner's brief of 8 December, as `BRIEF.md` carries it, sets the order of work: a finished HVT-303 first (milestone M1), then the HVT-D (M2), then the HVT-106 (M3), then the 808 and 909 (M4). Each instrument is first researched from documents and from open-source emulations, then its circuit is simulated, then the engine and panel are brought to it. The BRIEF also says the owner's standard of work is a standard only: write nothing that says who built this.

Roles (BRIEF table). Wave 1: A1 (Sonnet, 303 documents), A2 (Opus, 303 circuit), A3 (Sonnet, 303 emulations), B1 (Opus, filter tier), B2 (Opus, 303 panel and sequencer), C1 (Sonnet, user-experience review), D1 (Opus, engine core and import), L1 (Sonnet, logo), F1 (Sonnet, Vercel files), H1 (Haiku, research index). Wave 2: U1 (Sonnet, pages and panels), U2 (Sonnet, Step View), U3 (Opus, app shell), U4 (Sonnet, Mixer and export), A4 (Sonnet, Model D documents), A5 (Sonnet, Model D emulations), A6 (Opus, Model D circuit). Wave 3: B3 (Opus, 303 open points, then Model D ladder and mixer), P2 (Sonnet, Model D panel), A7 (Sonnet, Juno-106 documents), A8 (Sonnet, Juno emulations).

Terms. A tier is a selectable filter model; "draft" is the existing HVT-303 filter and "circuit" the new one. ngspice is a circuit simulator. A bench is a script comparing an engine voice with a reference table. A feature test is a check in panel code that an engine row exists before a control is shown. READ-TEXT, READ-IMAGE, SEARCH, MEMORY, FETCHED and MINE are the agents' evidence tags for how they got a fact.

## 2. Result in one paragraph

The HVT-303 got a second filter tier (a port of the JC303 ladder beside the existing filter, which stays the default), a panel and sequencer pass (write modes, patterns, length, triplet), and a corrected accent sweep and slide. The HVT-D and HVT-106 were researched from documents, schematics and open-source emulators, with an ngspice reference table for the Model D (A6) and a read of all 21 pages of the Juno-106 service notes (A7, second pass); no HVT-106 constant has changed. The app got fixes for the findings of an independent user-experience review (C1): Step View, the app shell, pages and mixer, a pause-then-play silence, and the import path. A logo, the Vercel files and a research index were also made. D1, B3 and A7 were stopped by a usage limit at about 20:30 EST on 8 December and were taken up again later. Nothing was heard.

## 3. What the research agents found

Each item gives its transcript and the agent's own statement of how sure it is.

### 3.1 HVT-303

**A1, documents (A1).**
- Read: the owner's manual (92 PDF pages, "'81 DEC.") and the service notes (19 February 1982, 8 pages) as an OCR text layer through a fetch tool, no page images; the main-board schematic as an image. The tool's credits ran out.
- Found: 66 numbered sequencer operations; chips IC8 uPD650C-133 (CPU), IC3 to IC5 uPD444C (RAM), IC9 4174, IC15 BA662A (VCA), IC11 and IC16 AN6562, IC12 4066, IC13 HD14013, IC14 LA4140; 64 patterns, 7 tracks of 64 measures, tempo 40 to 300; decay "MAX T=2.5 sec. MIN T=200 ms"; CV 1 V/oct with +1 to +5 V; gate 0 or +12 V.
- Left open by A1, both readings kept: tuning plus or minus 500 cents (owner's manual text) against 700 (service notes); tune key 110 Hz (service notes and schematic) against 220 Hz (owner's manual); R74 to R90 marked ".1 %" on the scan and "1 %" on another printing. Owner's manual p.47 contradicts itself on shift in pattern play.
- Not read or lost: TM1 to TM3 targets, IC pin tables, troubleshooting pages, panel callouts, the numeric ranges of the five tone knobs and of slide time, the oscillator range in Hz, the pattern copy function, datasheets. Manual page numbers are estimates except where printed.

**A2, circuit (A2).**
- Read the main-board schematic (one GIF, 3000 by 2080), viewed twice per block. Ten uncertain topology or value items (its section 2.6): which Q21 collector drives Q19; VR4b orientation and whether R63 or R72 carries the accent; R116's supply; the R117 junction; R102 and TM4; VR3 not read; duplicate designators D27 and C22; R126 (the scan carries "ROLAND TYPO-2.?K"); the R74 to R90 tolerance; the ladder transistor types and connections.
- Models are generic (a BF 250 generic transistor, no source; an ideal exponential converter; a textbook tanh BA662). Hand checks agree with the simulation: ladder 435.9 Hz by hand against 434.4 simulated; decay 2.459 s against 2.438 s and 0.1566 s against 0.1565 s; slide 22.0 ms against 21.9 ms; D/A step 83.33 mV against 83.31 mV; others.
- Tables: filter-ac, filter-step, filter-dist, env-decay, accent-sweep, vco, vca, slide. A2's transcript reports 259 ngspice runs in about 31 s; the coordinator's rerun reports 263 runs in 33.9 s (log-coordinator.md). log-A2.md puts a later addition (a beta sensitivity) at 19:56, after the transcript's 19:53; this may explain the difference, not confirmed.
- Findings: no self-oscillation at full resonance (loop gain 16.2 against 18.7 in the emulation literature; the coordinator's log gives the uncertainty as 10 to 20 percent); minimum decay 157 ms against the drawing's 200 ms; square top 9.0 V against 8 V; the accent table gives a shape, not a level.
- Not done: gate and trigger logic, VCA envelope, mixer, headphone amplifier; no knob-versus-frequency table.

**A3, emulations (A3).**
- Clones read: midilab/jc303 at 93bf58f (filter files AGPL-3.0-or-later, repository root GPL-3.0, Open303-derived files MIT), RobinSchmidt/Open303 (MIT), djphazer/OS-303 (MIT), aciduino (MIT). a1k0n/303 has no licence. Stinchcombe and Whittle pages were read only through a summarising fetch; seven hosts did not resolve.
- Corrected earlier records: Open303 line numbers; the Open303 default slide constant (60 ms against 12 ms); the netlist is in the jc303 clone.
- Sequencer quirks: hold flag is slide or tie; gate off at clock 3 of 6; a slide into a rest is an ordinary note; accent is latched through ties and rests. Slide is a 22 ms lag in log-frequency in JC303 and 12 ms in Hz in Open303.
- Not found: CPU timing except through JC303's notes (the Schmidt study was not fetched); a firmware image; who dumped the ROM. Two numerator-zero sets for the coupling network disagree, unresolved. The permission system refused running JC303's `tb303_vco_q8.py`; not retried. A3 corrected its own slip (tap A corner 71.6 Hz). THIRD_PARTY row texts are in A3's section 7.

### 3.2 HVT-D (Model D)

**A4, documents (A4).**
- Read: the 2022 reissue manual (84 pages, text layer and 7 page images) and one 1970 drawing (dwg 1441, 21 December 1970, early oscillator board). Not read: the service manual and the 1970s operation manual (all hosts refused). Service-manual content in A4 is from a search summary only (board numbering 1 oscillator, 2 contour, 3 power, 4 filter; "regeneration between 7 and 8"; filter-range calibration at cutoff -1 with A-440).
- A 41-row behaviour table. Differences claimed against the code: cutoff printed -4 to +4 (code -5 to +5); contour width 4 octaves against 9.7; both keyboard switches 1.0 against 0.967; glide 1 ms to 10 s against 0.6 s per octave. A4 flags the manual's own p.80 specification as self-contradictory. Rows missing in the code: pitch wheel, mixer on/off switches, A-440, main-output switch, overload lamp, external input, high-note priority, multi-trigger switch.
- The cutoff reading was later corrected by the coordinator (section 6, ruling 12). The manual is a reissue; A4 tags rows orig, reissue or "?".

**A5, emulations (A5).**
- Clones: idlefoundry/ca-72 (GPL-3.0-or-later; LICENSE and Cargo.toml read), MoogLadders (ImprovedMoog ISC, Hyperion Unlicense, Huovilainen LGPL), sst-filters (GPL-3), faustlibraries (STK-4.3), kocmoc (GPL-3.0-or-later), MoogFilter (MIT); Faug, VAMoogFilterOS and minimoog.js have no licence; OpenMini's README says GPLv3, code not seen. No paper text was read; every paper is a summary.
- CA-72's calibration measurements are of its owner's "modern recreation", not of an original unit.
- A5's ranking: (1) a delay-free ladder loop and drop the `tuneFix 5.1` and `tuneGain 1.025` constants; (2) calibrate the input stage against CA-72's drive table; (3) keep 4x oversampling; (4) triangle and rectangle tables as data; (5) per-stage mismatch; (6) the VCA pair. Costs unknown. Not found: a published mixer clipping voltage, measured drift. THIRD_PARTY row texts given.

**A6, circuit (A6).**
- Read two drawings: "Circuit No. 6 voltage controlled filter" (undated, no revision, an excerpt) and dwg 1441. The mixer (25K pots, 33K per channel, 11K noise), VCA, contours, glide values and EMPHASIS (a 50K reverse-audio rheostat) are second-hand from ca-72's board notes.
- Uncertain items, A6's own: R538 assumed 1.5K; Q508 rail assumed +10 V; R526 4.7K against 4.1K; C503 ".1"; R54 470 with doubt; pin 3 read as -10 V.
- Findings: ladder fc = I/(8 pi VT C) with C = 0.068 uF, 2263 Hz at 100 uA; self-oscillation at a loop gain of about 4, at 0.93 to 1.02 of fc; the undegenerated input pair is half-switched at 28.5 mV; THD figures; expo 18.15 mV per octave. Twelve proposed tolerances (its section 5).
- The 1970 oscillator as read does not oscillate in simulation (reset latches). Cause unknown; swapping R523 and R524 was tried and not adopted. Waveshape tables use an ideal saw.
- A6 reports 272 runs in 23 s and 14 hand checks; the coordinator's rerun reports 272 runs in 21.7 s and 14 hand checks.

### 3.3 HVT-106 (Juno-106)

**A7, documents (A7), two passes.**
- First pass: four service-manual pages (dated 31 July 1984), a technician's note and an encyclopedia page. Owner's manual not read; Juno-60 documents not found. Found: the signal chain; chips; calibration targets (VCF 248 Hz at C4 and 992 Hz at C6; resonance 4.8 Vpp; VCA gain 6 Vpp; noise 4 Vpp; PWM 48 to 52 and 93 to 97 percent; supplies -15 V and +5 V within 10 mV); a 31-row table against the code. The first pass mislabelled two pages ("Page 1/2" of an encyclopedia page are SN p.18 and 19); its S11 corrects this.
- Second pass (written 02:37 EST, 10 December): all 21 pages of "JUNO-106 SERVICE NOTES, First Edition", an image-only PDF that A8 found in a public repository; read as images; page numbers are the printed footers. Spec page: tune plus or minus 50 cents, DCO LFO plus or minus 400 cents, bender plus or minus 1200 cents, cutoff 5 Hz to 50 kHz, ENV plus or minus 14 octaves, LFO plus or minus 3.5 octaves, attack 1.5 ms to 3 s, decay and release 1.5 ms to 12 s, LFO 0.1 to 30 Hz, delay 0 to 3 s, and others.
- Structure as read: DCO of two 82C53 timers plus MC5534 wave chips; VCF and VCA in one module (A1QH800170 or 80017A: an IR3109 block with two BA662); chorus of two MN3009 BBDs with MN3101 clock drivers, three states only. ADSR, LFO and portamento are generated by the slave CPU's program; the envelope curve is not stated.
- Chorus rates are not printed. A7's own arithmetic gives about 0.55 and 0.90 Hz, medium confidence, assuming a symmetric swing and an ideal JFET. High-pass corners are not traceable (position 0 is called "off" in the MIDI table). The normal-play meaning of POLY I and II was not read.
- Still unread (A7, S12): owner's manual, Juno-60 documents, datasheets, curves, the BBD clock, high-pass corners, the chorus I and II mapping. `run-checks` was not run by A7.

**A8, emulations (A8).**
- Clones: ultramaster_kr106 (GPL-3.0, no "or later", no per-file headers), fraej/youth106 (GPL-3.0-or-later), junox (GPL-3.0-or-later), Juno60 (MIT), Hera (mixed GPL-3.0-or-later, ISC, BSL, GPL-3.0-only), BBDDelay (BSD-3), junologue-chorus (MIT), Juno-60 by Lavoie-Viau (LGPL-3; coordinator to rule), `j106roms` (Roland firmware, "do not use"). Service notes pages 1, 8, 9 and 15 were read as images. Two hosts did not resolve.
- KR-106 facts: linear saw; firmware linear-attack envelope on a 4.2335 ms tick; 1143 DAC counts per octave, 5.53 Hz at count 0, 248 Hz at byte 49; high-pass 236 and 754 Hz; chorus centre delay 3.30 ms. A8 states these are the author's fits to his own Juno-6 and one Juno-106 unit.
- Comparison table against the HVT-106 (envelope shape; cutoff law 7.8 Hz x 2^(200s/12) giving 2516 Hz at mid slider against about 795 Hz for a 106, in A8's words; spec limits; chorus mix; high-pass; others). A8's ranking: (1) cutoff law and spec limits; (2) the 106 envelope, not from ROM tables; (3) VCA table; (4) chorus mix and delay; (5) filter; (6) chorus hiss; (7) high-pass biquad, saw height, 7-bit mode. No CPU cost measured. Not found: any published null test; any decapping or die-level schematic of the IR3109 or 80017A. THIRD_PARTY row texts given.

### 3.4 User-experience review

**C1 (C1-ux-review.md).** Eleven timed tasks in the real app, nine ranked findings, no code changed: (1) a click on an empty-section cell in Step View does nothing audible; (2) the System Editor's lower half is cut off at 900 and 800 px; (3) Pause then Play gives silence, 2 of 5 trials, shown by the meter; (4) import replaces the song without asking and lands on the report, and there is no New song; (5) phone layout (a 726 px app, about 780 px of page bar); (6) Space does nothing on the five pages; (7) duplicate controls on the 303 page; (8) in the app the 303 shows a slider list and the panel is behind a double-click; (9) smaller costs. An export took 179.7 s on a loaded machine (a 101 MB WAV). Not tested: separation to completion, touch, Electron, Safari and Firefox, reproduction off a loaded machine.

## 4. What was built or changed, per builder

Counts are the logs' own; the coordinator's reruns are in section 5.

**B1, circuit filter tier (Opus), log-B1.md.** `filterModel: 'circuit'`, a port of the JC303 filter beside the unchanged draft. Bench against A2's tables: draft passes 2 of 84 passband rows, 1 of 49 height rows, 10 of 49 frequency rows; circuit 17, 39 and 47. Against S09 (Stinchcombe's published figures): draft 0 of 15, 1 of 9, 3 of 9; circuit 6 of 15, 0 of 9, 0 of 9. Tolerances were fixed before measuring: 0.5 dB passband, 1 dB height, 2 percent peak frequency. After the first comparison the model was changed to use C18 = 18 nF in stage 1, which took the frequency rows from 11 of 49 to 47 of 49, tolerances unchanged. A diagnostic with the Q21 corner at beta 250 (79 of 84, 41 of 49, 48 of 49) was not adopted. Cost: one instance 17 against 103 microseconds per 128-sample block; eight instances 55 against 141; a 20 s offline render 583 ms against 1802 ms (x3.09); aliasing -73 and -86.9 dB (draft) against -54.9 and -59.2 dB (circuit) at MIDI 72 and 84. Output gain 0.4533 by a peak-match rule; defaults 2.1 dB under the draft in rms. classics-check 161 (was 151); draft output bit-identical (FNV 3592284978). In run-checks all exited 0 except synths-check (1 of 169, not in B1's file); browser-check failed once and passed on rerun; drums-score at its baseline.

**B2, 303 panel and sequencer (Opus), log-B2.md.** WRITE MODE (STEP, PITCH, TIME), PATTERN 1 to 8, LENGTH, TRIPLET, a FILTER draft/circuit switch, a NOTE key; panel at 1200 by 710 landscape and 560 by 1338 portrait. panels-check 233 (was 202), solo-check 160 (was 151), both exit 0, with mutation tests. D1 landed variant timing (`steps`, `div`, `setVariantTiming`, `SongDoc.TIMING`). Gaps B2 lists: no tap-timing entry, no track write, no D.C. or D.S., 8 of 64 pattern slots. Four requests to the engine: slide into a rest, slide through a tie, slide across the loop point, accent through ties and rests.

**B3, 303 open points (Opus), log-B3.md (303 part only).** The slide was already in octaves (22 ms): 14 of 15 rows pass; the failing one is the start row at 0 to 63 (0.065 against 0.05 semitone), reported as failing with the rule unchanged. The plain-node fallback changed from Hz to octaves. Accent: 33 of 70 shape rows before, 42 of 70 after; knob law 10 of 10. Changes: VR4 gang 100k to 50k; VR7 and D24 source resistance put in; sweep in octaves with accentOct 1.1239. The mixing resistor was not changed: A2's 220k would give 58 of 70 but is A2's least certain reading. Accent decay not changed (open). classics-check 174 (was 161). Changed behaviour: unaccented notes bit-identical; defaults differ by -25.5 dB re signal; accent cutoff peaks rise 3 to 9 percent. The planner side of `ev.next` was done; B3 asked D1 on the channel (20:26) to write `e.next` in sequencer.js. B3's log ends there; its Model D ladder and mixer work is not in this round's log-B3.md (see section 7).

**D1, engine core and import (Opus), log-D1.md.**
- Real-dialog import runs of WAV and mp3: "Separate into stems" about 590 to 640 s, "Analyse the mix" 21 to 29 s. The log's tables read 12 of 13, then 8 of 11 and 12 of 12 after fixes, then 14 of 14 and 12 of 12. Residual -24.4 dB; reopened files loaded.
- Faults fixed: "Analyse the mix" left the project unopenable (reference stored as a bare name), fixed with `POST /api/store` in `tools/serve.js` and selfcheck section 15 (3 rows); "stem lane: empty" removed (a row in system-editor-check, 106); two console 404s, most likely the favicon, not proven. Seen, not fixed: separation.js shows a Hugging Face stderr line; a mix-only import makes 17 bars against 18 for stems.
- T2's requests done: a seed per instrument and `songTime`; schedule hash unchanged (4328 triggers for V3, 229 for older songs); selfcheck section 13. B2's variant timing: selfcheck section 14.
- Pause-then-Play reproduced on 6 of 7 resumes. Cause: Chromium does not apply gain automation that falls while a node is idle. Fix: `restoreOut(t)` in sequencer.js; 7 of 7 resumes then sound (first peak 80 to 339 ms); selfcheck section 16 (2 rows). A first change to the panic code in synths.js moved synths-check (1 of 169) and was reverted. Other logs put the selfcheck count at 502, then 504 and 505.
- D1 was stopped by the usage limit while on C1 findings 1, 2, 4 and 8 in system-editor.js and made no hand-back in the round (log-coordinator.md says "no hand-back"; log-D1.md and D1's channel post at 19:43 report the import work above).

**U1, pages and panels (Sonnet), log-U1.md.** Space toggles play on the pages; the phone page bar sits behind one "Presets" button (panel top 425 to 152 px on the 303, 425 to 200 on D, 421 to 217 on the 106, 225 to 148 on the 808 and 909); `Panels.define(..., {page: {tempo, patterns}})` hides duplicate controls; "Backing kick: off"; the 303 OCTAVE readout fixed (cause, PITCH mode, reproduced). STEP-mode auto-advance deliberately not changed (A1 items 10, 11, 27 to 29). Mutation tests failed as intended. solo-check 243 (was 160), panels-check 250 (was 233); solo-bundle test passed. Its run-checks at 20:12: selfcheck 505, browser 47, classics 161, panels 250, solo 243, all exit 0 except synths-check (1 of 169) and drums-score at the old baseline (86 pass, 19 fail).

**U2, Step View (Sonnet), log-U2.md.** A click on an empty-section cell creates a variant with the first free letter, plays it and sets the step or steps in one undo step; a message line with Undo and "Copy to the N empty"; `fillEmpty()`. step-view-check 102 (was 72). In the real app, undo restored the document JSON exactly; no page errors.

**U3, app shell (Opus), log-U3.md.** A New button (kick and bass, one 8-bar section, 126 BPM); "Replace this song?" with Save first, Replace, Cancel; import lands on the System Editor with a Report button; the toolbar folds below 760 px (scrollWidth 726 to 390); "Release held knobs (n)"; no file names in errors; the Save toast says where the file went; a new instrument track opens its panel once, titled by model. browser-check 47 (was 30); views-check 182 (was 144, after a `createTextNode` stub was added to the fake DOM; 182 includes new parts 6 and 7). Against the old app.js and windows.js the new checks gave 18 failed rows and a page error, exit 1. A WIP commit (ab2afc3) already held part of this work. Electron was not run. Left for D1: naming a new instrument track by model; an "Open panel" button.

**U4, mixer and export (Sonnet), log-U4.md.** Mixer groups from `SystemEditor.GROUPS`; compact strips fit at 1280 px; an export progress line ("bar 41 of 200", percentage); Bars and Section fields no longer disabled. Mute and solo not saved, as CONTRACT says. export-check 66 (was 51). The percentage counts the 2 s tail.

**P2, HVT-D panel (Sonnet), log-P2.md.** Panel set against A4's table. TUNE, FREQUENCY and CUTOFF printing was first rescaled on A4's reading, then corrected on 10 December on the coordinator's page render (TUNE 11 ticks, numbers -2 to 2; FREQUENCY 17 ticks, -7 to 7; CUTOFF 11 ticks, -4 to 4, end ticks -5 and +5), and the rescale removed. Pitch wheel, five mixer on/off rockers, A-440, MAIN OUT and an overload lamp are drawn dim behind feature tests, waiting on engine rows from B3. Page d.html: 44 keys, F to C, MIDI 41 to 84; `host.audition` has no note-off. panels-check 272, then 273; solo-check 245; a mutation test failed as intended. run-checks at 20:30: all exit 0 (selfcheck 504, browser 47, classics 174, synths 169).

**F1, Vercel files (Sonnet), log-F1.md.** `vercel.json`, `.vercelignore`, a root `index.html`, `hosted/separate.json`, `docs/DEPLOY.md`. Tested with a stand-in server and Playwright at 1280 and 390 px, no console errors; the 909 page fetched 152 sample files. COOP and COEP headers left out because nothing in `app/` uses shared memory. Nothing was run on Vercel.

**L1, logo (Sonnet), log-L1.md.** A mark of four waveform bars cut on a slant, wordmark paths, a favicon and an app icon from the same path data (`app/assets/brand/**`, `app/build/make-icon.js`). L1's stated limits: at 16 px the cut reads as a notch; the wordmark goes soft under about 28 px of height.

**H1, research index (Haiku).** No `log-H1.md` exists. From log-coordinator.md and `docs/research/README.md`: it regenerated the transcript index (184 files; three counts checked by `wc -l`) and listed stale statements (CLAUDE.md selfcheck 475 written and 481 run; the crew list; the check list; the README Roundtable table; app/README statements about THIRD_PARTY; core.js "byte-identical"; dated count tables). It changed no code.

## 5. What was checked, and by whom

The coordinator itself, per log-coordinator.md:
- A2: `run.js` reran, 263 runs in 33.9 s, 9 hand checks. A6: 272 runs in 21.7 s, 14 hand checks.
- B1: classics-check 161; the bench's nine voice sections against `main` (commit 14d2544) with identical figures; the draft-unchanged check. B1's cost and aliasing figures were not repeated.
- U1, U2, U3: browser checks repeated. U4: the coordinator's own screenshot. C1: findings 6, 5, 2 and 1 (with U2's clicks) repeated.
- L1: the coordinator looked at the 512 px sheet and ran browser-check (pass, 30). Not verified in a packaged build.
- On 10 December the coordinator ran the whole suite on the tree as the round left it (Studio Crew log-coordinator.md): every check exit 0 (selfcheck 504, analysis 26, browser 47, classics 174, drums 372, export 66, faces 2499, import-view 126, importer 20, panels 272, presets 1908, processors 92, rom909 12, sampled909 116, separate 25, shell-files 227, shell-separate 97, solo 245, step-view 102, synths 169, system-editor 123, views 182, widgets 157); drums-score at its baseline.

Not rerun by the coordinator, per its log: A1, A3, A5, A7's second pass, F1's Vercel test, D1's import runs.

## 6. The coordinator's rulings of the round (log-coordinator.md)

1. The channel is the owner's source for the transcript; D1 owns the core files and answers requests; B1 keeps the present filter as default and moves no tolerance after seeing a result; B2 builds engine-dependent things behind a feature test; C1 and H1 change no code; F1 and all others never deploy; the owner's past-employer phrase is a standard only.
2. Branches: from 19:41 EST the working branch is `preview` (created at 21cd2f1, pushed); `main` receives only verified work; earlier WIP on `main` is not rewritten.
3. Vercel: project creation was refused (403 forbidden); no other route was tried; left to the owner (Add New, Project, import the repository, framework "Other", production branch `main`).
4. At 19:49 the first five log headings, which carried estimated times, were given commit times; after that times were read from the clock.
5. A1: the owner asked for the two PDFs or for the hosts to be allowed.
6. B1: the draft tier stays the default. The circuit tier ships as a panel switch, labelled as closer to one simulation, 3 to 6 times the cost, more aliasing, never compared with a real unit and never listened to. Open for the next 303 pass: the 256 uA rows, the transistor-gain question, aliasing.
7. U4: mute and solo stay session state.
8. A4: the owner was asked for the Model D service manual. Until it is read, nothing about the Model D's filter, contours or supply is written as read from a document; HVT-D engine work starts from A5's survey and A6's oscillator board; A4's manual-derived differences wait for a second reader before any constant changes.
9. THIRD_PARTY.md: a JC303 row added (the coordinator read the licence lines itself at 93bf58f: AGPL-3.0-or-later SPDX lines; root LICENSE is GPL v3), and a row saying the Model D mixer and emphasis values are second-hand from CA-72.
10. Wave 3: a constant of the HVT-D changes only on evidence that names its source; B1's files pass to B3 and U1's to P2. A7: no HVT-106 constant changes on a search summary; the owner was asked for the 106 owner's manual.
11. A8: (1) nothing from `j106roms`; the cutoff-law constants come from the KR-106 documents (the service notes' 248 Hz target agrees) but the HVT-106's law changes only after A7 has read the spec and adjustment pages in full, and the change is then listed under changed behaviour; (2) GPL-3.0 code may be ported with attribution, LGPL-3.0 is left alone; (3) unlicensed projects are not used. A7 resumed and read all 21 pages.
12. 10 December, 02:32 EST (07:32 UTC): A4's cutoff reading of -4 to +4 was corrected from page 28 at 400 dpi (eleven ticks, numbers at -4, -2, 0, 2, 4, end ticks -5 and +5). CUTOFF is drawn with eleven ticks on -5 to +5, the readout shows the row's own value, the engine row is not rescaled; P2 to check FREQUENCY and TUNE the same way.
13. D1, B3 and A7 were stopped by the usage limit at about 20:30 EST on 8 December.

## 7. What was left open, and what the Studio Crew round has picked up

From the logs above, HISTORY.md, memory.md and the Studio Crew coordinator log:
- **HVT-D engine rows and ladder.** B3 resumed in the Studio round: the ladder became delay-free by default (`filterModel: 'delayfree'`: filter response 93 of 96 against 60 for the old ladder; self-oscillation 8 of 8 against 3; keyboard tracking 0 of 8, a flat offset that A6's circuit also shows, left open; mixer drive 0.6 to 0.1578; default patch -24.4 dB re signal); classics-check 198. The coordinator did not rerun `tools/modeld-bench.js` or `tools/tb303-bench.js --only a2v`. Open per B3: the 303's Rm (100k against A2's 222.2k), accent decay against the knob, build-up at high resonance; on the D, contour width, keyboard tracking, glide.
- **`ev.next` and slide quirks.** Picked up by B3 (the planner; "a slide into a rest is an ordinary note"; the 303 accent sweep in octaves with the circuit's parts).
- **HVT-D panel rows.** P2 handed back the corrected CUTOFF, TUNE and FREQUENCY dials; the coordinator reran panels-check 275 and solo-check 245; a screenshot showed the five rockers, MAIN OUT, A-440, a live pitch wheel and a dark OVERLOAD lamp. P2 did not see the lamp light. Whether every new row is wired live is not fully stated in the records I read.
- **HVT-106.** A7's second pass was handed back; the coordinator did not repeat it. I found no record in HISTORY.md or memory.md that any HVT-106 constant has changed, and ROADMAP.md lists the 106 engine work as not started. The owner's manual of the 106 is still unread. The service-note findings (cutoff law and spec limits, envelope, chorus) go to that work.
- **C1's findings.** Step View (U2), the toolbar and New song (U3), Space and the phone page bar (U1) and Pause-then-Play (D1) were fixed in the round. Findings 2, 4 and 8 in system-editor.js were not handed back; HISTORY.md says D1 resumed, the System Editor is now in three regions and the app opens on a blank project (`SongDoc.blank()`, `/app/?demo=1`), but I found no record that anyone checked whether the lower half now fits at 900 and 800 px. A pause and silence report on the 303, D and 106 pages was taken by G1 in the Studio round; the cause was not found, and the pages use the plain Web Audio engine by default.
- **Import.** D1's real-dialog runs are in log-D1.md; HISTORY.md and memory.md report a full import of two recordings by S1 and selfcheck 537 on 10 December. The ROADMAP.md row for the import flow through the real dialog still says "Not done", which disagrees with log-D1.md.
- **Vercel.** The project was not created in the round and, per memory.md, had still not been created on 10 December. The five pages were republished privately on 10 December under the RC names (Studio log: versions 6, 4, 4, 4, 4).
- **Drums.** The BRIEF's drums-score baseline was 86 pass and 19 fail; CLAUDE.md gives 100 pass and 3 fail since 10 December (the three are 909 rows). The 808 circuit is a Studio-round job for A2.
- **Documents the owner was asked for:** the Model D service manual, the Juno-106 owner's manual, the 303 PDFs (ROADMAP.md, memory.md).
- **Never done, from the round's records:** listening; comparison with a real unit; running in Electron; running on Vercel; testing in a packaged build.

## 8. Where the records disagree

- A2's transcript: 259 ngspice runs in about 31 s. log-coordinator.md: 263 runs in 33.9 s (a rerun). A later addition noted in log-A2.md may explain it; not confirmed.
- A4's cutoff -4 to +4 (code -5 to +5) against the page render read by the coordinator (eleven ticks, numbers -4 to 4, end ticks -5 and +5): the coordinator's reading was adopted (ruling 12).
- A7's first pass labels two emusic pages as service-manual pages 1 and 2; its second pass (S11) says they are SN p.18 and 19.
- HISTORY.md and log-coordinator.md say D1 made no hand-back; log-D1.md and D1's channel post (19:43) report completed import runs and fixes.
- ROADMAP.md "Not done" for the import flow, against log-D1.md and the later full import by S1.
- A1's two readings of the tune key (110 Hz and 220 Hz) and the tuning range (500 and 700 cents) are unresolved in the sources.

## 9. Decisions for the owner

- Create the Vercel project (ruling 3), or say which route to take.
- Send the Model D service manual, the Juno-106 owner's manual and the 303 PDFs, which would settle the open readings above.
- Whether the 303's circuit filter tier (closer to one simulation, three to six times the cost) stays a switch or is dropped.

## 10. Files

Sources: `BRIEF.md` and `transcripts/` of this folder; the Studio Crew's `docs/research/2026-12-10-studio-crew/transcripts/log-coordinator.md` (read in part); `HISTORY.md`, `memory.md`, `ROADMAP.md`. The round's code and bench files are named in the logs.
