# RESEARCH

This file holds what the project knows and what it has read, by subject, with a pointer to the record behind each statement. `HISTORY.md` is the story of what was done, by date. `ROADMAP.md` is the plan. `memory.md` "Now" is the state to read first.

How research is done here. The Roundtable is the process: a coordinator (the Fable session) writes a brief, a crew of agents on several models researches or builds in parallel, and each agent writes every finding to its own transcript. Nothing is reported that is not in a transcript; the standing rules are to cite only URLs that were seen, to mark each claim verified or unverified, to invent no names or figures, and to write "not found" in place of a guess. `docs/research/README.md` lists every crew, its brief, its folder and its status, and indexes the transcripts. Transcripts are records and are not edited; where a later check disagrees with one, the correction is written here and in the coordinator's log.

## Rules for reading this file

- No copy of any maker's manual, schematic, paper or recording is in the repository. Every "document" below was read on the web or was supplied by the owner and is not stored here. Owner-supplied files that were lost with the cloud machine are listed in the owner list near the end.
- Tags follow the sources. READ-TEXT is a document read as text (often OCR). READ-IMAGE is a page read as an image. SEARCH or SUMMARY is a search-result summary only, not the document. MEMORY is what an agent recalled without a source. PRIOR is an earlier crew's value. MEASURED is a number an agent or the coordinator produced by running a check or a simulation.
- Nobody has listened to any sound described in this project, and no engine voice has been compared with a real unit. Every statement below about a sound, a score or a match is a measurement of the app's own output or a reading of a document, and nothing more.
- Times are Eastern Time as in `CLAUDE.md`; entries quoted from earlier logs keep their own times.
- Where two sources disagree, both are given and the disagreement is marked CONFLICT.

## HVT-303 (TB-303)

**Documents** (record: `docs/research/2026-12-08-operator-crew/transcripts/A1-303-documents.md`, read by A1; A2 read the schematic)
- Owner's manual, dated "'81 DEC.", 92 PDF pages (printed pages to 89), `cdn.roland.com/assets/media/pdf/TB-303_OM.pdf`. Read in full as OCR text through Firecrawl, no page images. Page numbers are estimates except where the manual gives them.
- Service notes, 19 February 1982, first edition, 8 pages, from `bee.mif.pg.gda.pl`. Read in full as OCR text; page order is plus or minus one.
- Main-board schematic, GIF 3000 by 2080, `emusic-diy.org/_media/rolandmanuals:tb303:tb303.gif`. Read as an image by A2 (`A2-303-circuit.md`) and by A1. There is no switch-board sheet.
- Lost to OCR in both texts: the tempo, clock and VCF trimmer (TM1 to TM3) targets, the IC pin tables, the Troubleshooting pages (printed 81 to 87), the panel callouts and the note-symbol tables.
- Both hosts are unreachable from this machine now (see the hosts list). No copy is in the repository.
- Earlier, from memory or second hand: Patch Crew P1 (`docs/research/2026-11-11-patch-crew/transcripts/P1-303.md`, `P1-303-second-pass.md`) took Open303's values and drew the panel from memory; Circuit Crew C1 (`docs/research/2026-11-21-circuit-crew/transcripts/C1-hardware.md`) had read no Roland drawing as an image.

**Circuit and measurements**
- A2 built `tools/spice/303/`: 7 ngspice decks, `models.lib`, `run.js`, a README, 8 reference tables under `ref/`. The transistor models are generic (BF 250 has no source); the exponential converter is an ideal sink. Record: `A2-303-circuit.md`, `tools/spice/303/README.md`.
- The coordinator's run (`log-coordinator.md` of the Operator Crew): 263 ngspice runs in 33.9 s, exit 0, nine hand checks within tolerance, tables byte-identical to the committed ones.
- Hand checks against simulation: ladder corner 435.9 Hz by hand and 434.4 Hz simulated; decay at the knob's maximum 2.459 s and 2.438 s; at its minimum 0.1566 s and 0.1565 s; slide 22.0 ms and 21.9 ms; D/A step 83.33 mV and 83.31 mV.
- A1 from the manual (READ-TEXT): decay MAX 2.5 s and MIN 200 ms (time to 10 %); control voltage +1 to +5 V at 1 V per octave; pitch D/A is a 6-bit R-2R of 200K, 83.33 mV per step; 66 sequencer operations; chips IC8 uPD650C-133 (CPU), IC3 to IC5 uPD444C (RAM), IC9 4174, IC15 BA662A, AN6562 and 2SC1583 pairs. No numeric range is printed for the five tone knobs, the slide time or the oscillator range in Hz.
- Uncertainty: A2 puts the model's uncertainty at 10 to 20 %. It lists ten topology uncertainties (A2 section 2.6). The simulation's minimum decay is 157 ms against 200 ms printed, and its square-wave top is 9.0 V against 8 V on the drawing. Loop gain is 16.2 in A2's model against 18.7 in Stinchcombe's analysis (second hand, via A3), so this model does not self-oscillate.
- Not simulated: gate and trigger logic, the VCA envelope, the mixer, the headphone amplifier, the cutoff and envelope-mod knob table, the parts list.
- CONFLICT inside A1's documents: tuning range about plus or minus 500 cents in one place and about 700 in another; the A key is 110 Hz in the service notes and 220 Hz in the owner's manual; resistors R74 to R90 are 0.1 % in one printing and 1 % in the other; the manual says in two places different things about whether SHIFT works in PATTERN PLAY.
- CONFLICT on one transistor: A2 is unsure which collector Q19 and Q21 use, and JC303 made a different guess for Q22 (diode-connected or through R115).
- Nothing was compared with a real 303 and nobody has listened.

**Open emulations and code** (record: `A3-303-emulations.md`; `THIRD_PARTY.md`)
- Open303 (MIT): code ported earlier. A3 corrected line numbers: the sequencer code is at `rosic_Open303.h:318-355` and the stock slew constant is 60 ms.
- JC303 (AGPL-3.0-or-later, commit 93bf58f): the files `dfl_DiodeLadderFilter.h`, `dfl_DiodeLadderFilter.cpp` and `dfl_TB303OutputNetwork.h` were ported as the circuit tier of the filter; the coordinator added the row to `THIRD_PARTY.md`. The repository root is GPL-3 and its Open303 files are MIT.
- `dfl_BlendOscillator.h`: licence undetermined (no SPDX header), not used.
- a1k0n/303: no licence, not used. OS-303 (MIT): facts only. Aciduino (MIT): nothing needed.
- Analyses known from summaries only: Stinchcombe, Whittle, the Schmidt CPU-timing study (via JC303's notes) and a 2012 synth-diy slide thread (a snippet).
- Firmware: A3 records that a ROM dump circulates; who dumped it and on what terms is not stated. No image was fetched. The sequencer is built from observed behaviour.
- CONFLICT, slide: JC303 uses about 22 ms as a lag in log frequency; Open303 uses 12 ms in Hz. B3 later measured the worklet's slide at 21.98 ms in octaves against A2's 21.94 ms, so A3's remark that the app uses 12 ms is superseded (`log-B3.md`).
- Open: the accent time constant (about 0.1 to 0.15 s by arithmetic from the drawing, 15 ms in the models); two disagreeing zero sets in the analyses.

**Decisions and open questions**
- Ruling (Operator Crew brief and coordinator log): the draft filter tier stays the default; the circuit tier (port of JC303's diode ladder) is selectable. Bench against A2's tables (B1, MEASURED): draft passes 2 of 84 passband, 1 of 49 peak height, 10 of 49 peak frequency; circuit passes 17, 39 and 47 (tolerances 0.5 dB, 1 dB, 2 %). Against Stinchcombe's published figures the circuit tier passes 6 of 15, 0 of 9 and 0 of 9. Cost: 17 against 103 microseconds per block for one instance; aliasing 18 to 28 dB worse on a high resonant note. The coordinator confirmed the draft tier is unchanged (classics-check).
- B3 (`log-B3.md`): accent now changed in three places, with the sweep in octaves rather than Hz; the plain-node fallback glides in octaves; slide, tie and accent-latch behaviour rows added to `tools/classics-check.js`.
- B2 built the panel and sequencer: WRITE MODE STEP, PITCH and TIME, 8 patterns, LENGTH, TRIPLET, FILTER DRAFT or CIRCUIT. Gaps stated by B2: no tap-timing entry, no track write, no D.C. or D.S., 8 of the real machine's 64 slots. U1 fixed Space, the phone bar, duplicated controls and the octave readout.
- Asked of the owner: the two PDFs as page images, or the hosts allowed (A1). See the owner list.

## HVT-808 and HVT-909

**Documents** (record: `docs/research/2026-11-09-box-crew/`; `docs/plans/2026-11-21-strategy.md`; `memory.md`)
- On 11 November the owner supplied the TR-808 service notes and owner's manual and the TR-909 service notes. The Box Crew fitted the voices to their tables.
- Those three files were lost when the cloud machine was replaced. The owner is asked to upload them again (strategy plan, decision 4; `memory.md` "Lost and needed again"). No copy is in the repository.
- The 808 research is from Werner's DAFx-14 and ICMC 2014 papers (CC BY) (Box Crew B2, `transcripts/B2-808.md`). The 909 constants come from andremichelle/tr-909 (AGPL) (`B3-909.md`). Circuit Crew C2 found no open circuit-level 808 voice set (`docs/research/2026-11-21-circuit-crew/transcripts/C2-open-emulations.md`).
- `emusic-diy.org/rolandmanuals` holds no TR-808 or TR-909 material (A2, channel, 10 December 02:36).

**Circuit and measurements**
- `app/engine/drums.js` holds 27 voices; spec rows carry `basis: manual|paper|source|prior`.
- `node tools/drums-score.js` scores the voices against the manuals' tables: 61 pass and 44 fail after A12's first fit, then 86 pass and 19 fail; it exits 1 at that baseline, still so on 10 December (`log-coordinator.md` of the Studio Crew).
- The 909 has three sources: synthesised voices; the Rob Roy samples (`app/assets/tr909-robroy/`, kept whole, not under the AGPL, non-commercial, never modified); and the owner's ROM images (in `local/`, git-ignored, not read by this file's author).
- Pressing Crew E1 (`log-E1.md`): the ROM format, hats about 0.4 octave darker than the Rob Roy recordings, a 9 dB accent step. CONFLICT: B3 of the Box Crew gave roughly 6 dB by eye.
- Nobody has listened to any 808 or 909 voice, and none has been compared with a unit.

**Open emulations and code**
- andremichelle/tr-909 (AGPL): constants. Werner's papers (CC BY): voice models. Rob Roy samples: used as samples, non-commercial. See `THIRD_PARTY.md`.

**Decisions and open questions**
- The 909 page is the one that uses the engine the other pages should use (owner's request of 10 December); the silence on the other pages is under G1's work (`docs/research/2026-12-10-studio-crew/transcripts/log-G1.md`).
- Sharing the 909 page shares the samples and the ROM images (coordinator's warning, Pressing Crew).
- Asked of the owner: the three manuals again; reference hits of the 808 and 909; the repository made private so the ROM images can be committed (26 November decision; not confirmed done).

## HVT-D (Minimoog Model D)

**CORRECTION recorded on 10 December, 02:32 EST.** A4's transcript (`A4-D-documents.md`) says the reissue manual prints the CUTOFF dial from -4 to +4. The coordinator checked page 28 at 400 dpi on 8 December. The dial runs from -5 to +5 and prints numbers only at -4, -2, 0, 2 and 4, with eleven ticks. The source is the Operator Crew coordinator log, entry of 10 December 02:32 EST. A4's transcript is not edited. A4's table row 14 still reads "DIFFERS in scale"; the ruling stands that the engine row is not rescaled. P2 printed the dial as -4 to +4 before the correction and has removed that rescale (channel, P2 to B3, 10 December 02:36 EST). P2 was asked to check the FREQUENCY and TUNE end ticks the same way; P2 reports the manual's text gives no range for TUNE or oscillator FREQUENCY, so no row changed.

**Documents** (record: `A4-D-documents.md`, read by A4; `A6-D-circuit.md`, A6)
- READ: the 2022 reissue "User's Manual Version 2", 84 pages, `cdn.inmusicbrands.com/Moog/Model%20D/Minimoog_Model_D_Manual.pdf`. Text layer in full; pages 16, 22, 26, 28, 32, 52 and 53 as images. This is the reissue's manual, not the 1970s instrument's.
- READ-IMAGE: the early VCO board drawing 1441, dated 12/21/70, `emusic-diy.org/_media/moogmanuals:minivco1.gif`. A6 also read the filter drawing "Circuit No. 6", `emusic-diy.org/_media/schematics:filters:minifilt.gif`, which has no date, title block or revision and was excerpted.
- NOT READ: the Folkman technical service manual (archive.org, synfo.nl, synthzone.com, manualmachine.com, lost-manuals, benmook and scribd were all refused) and the 1970s operation manual. Only search summaries exist for the service manual: board numbering (1 oscillator, 2 contour, 3 power supply, 4 filter), the filter range calibration at CUTOFF -1 and EMPHASIS 10 for zero beats against A-440, regeneration at EMPHASIS 7 to 8, and plus and minus 10 V supplies. Ruling in the Operator Crew brief: nothing about the Model D filter, contour or supply counts as read until the service manual is read.

**Circuit and measurements**
- A4's table of 41 behaviours is in `A4-D-documents.md` section 8. Differences it finds against the code: contour width 4 octaves against the engine's 9.7; keyboard tracking 1.0 against 0.967; glide 1 ms to 10 s against 0.6 s. Missing in the engine: pitch wheel, mixer on/off switches, A-440 tone, overload lamp, real external input. P2 waits on B3 rows for pitchWheel, five mixer on/off switches, a440, mainOn and overload.
- A6 built `tools/spice/modeld/`: 5 decks, 8 tables. Coordinator's run: 272 ngspice runs in 21.7 s, 14 hand checks pass, exit 0. Findings (MEASURED, simulated): the filter self-oscillates at a loop gain of about 4 (0.93 to 1.02 times fc); the input pair is an undegenerated tanh, half switched at 28.4 mV; distortion with emphasis off is 0.4 % at 10 mV, 5.9 % at 40 mV and 19 % at 80 mV.
- The 1970 oscillator as read latches in simulation for a cause not found; the table uses an ideal saw. The emphasis axis is resistance, not knob position. No decks exist for the VCA, contours, DECAY switch, glide, noise or the production shark-tooth board.
- Mixer values (25K pots, 33K per channel) and the emphasis rheostat are SECOND HAND, from CA-72's transcription of the drawings (values only; `THIRD_PARTY.md`).
- Patch Crew P2 (`docs/research/2026-11-11-patch-crew/transcripts/P2-modeld.md`): ladder and laws from CA-72's calibration data; the passband sits about 2.5 dB under the reference near the corner. CONFLICT corrected later: P2 called CA-72's data measurements of a hardware unit; Circuit Crew C2 found it is calibrated against a modern recreation, and `THIRD_PARTY.md` says so.
- Nobody has listened, and nothing has been compared with a real Model D.

**Open emulations and code** (record: `A5-D-emulations.md`; `THIRD_PARTY.md`)
- CA-72 (GPL-3.0-or-later): data only is taken; its code was not ported. A5 suggests porting `light.rs` `Ladder::tick` as an option.
- ImprovedMoog (ISC): already ported. HyperionMoog, Stilson, Krajeski and Microtracker (Unlicense) and RK (BSD): reviewed. Faug, minimoog.js and VAMoogFilterOS: no licence, not used. Huovilainen's file is LGPL, not used. sst-filters is GPL-3.0-or-later. OpenMini moved to Codeberg (GPLv3 per its README), not seen.
- No paper was read: every paper entry is a search summary because the hosts refused.
- A5's ranking: a delay-free loop first (removing the two empirical patches tuneFix 5.1 and tuneGain 1.025), then mixer drive, then keep 4x oversampling.

**Decisions and open questions**
- Pressing Crew E1: a note-priority switch, lowest by default.
- The owner is asked for the service manual (PDF upload, or the hosts allowed).
- Open for the owner: whether features that exist only on the reissue belong in the HVT-D (the panel marks them "not drawn: reissue").

## HVT-106 (Juno-106)

**Documents** (record: `A7-106-documents.md`; `A8-106-emulations.md`)
- READ-IMAGE by A7: four pages of the service manual dated 31 July 1984 (adjustment pages 1 and 2, block diagram page 5, module-board schematic page 13), scans from `emusic-diy.org/rolandmanuals`; a text file on bad voice chips; Wikipedia wikitext.
- Facts read: the DCO is two 82C53 timers from an 8 MHz crystal; MC5534 wave chips; a uPD7811 slave CPU; six A1QH800170 modules; calibration targets (filter 248 Hz at C4 per key and 992 Hz at C6; resonance 4.8 V peak to peak; PWM 50 % and 93 to 97 %).
- A8 read pages 1, 8, 9 and 15 as images: attack 1.5 ms to 3 s; decay and release 1.5 ms to 12 s; LFO 0.1 to 30 Hz; delay 0 to 3 s; cutoff 5 Hz to 50 kHz; envelope plus and minus 14 octaves; tune plus and minus 50 cents. The 80017A is an IR3109 with two BA662 (page 9 block drawing plus a search summary). Chorus parts are MN3009 and MN3101 by designator on page 15.
- A7 was resumed on 8 December and read all 21 pages of the service notes in `fraej/youth106` (`juno106_service_manual.pdf`); at 02:37 EST on 10 December it reported a dated second-pass section S1 to S12 in `A7-106-documents.md` (channel). That section was not re-read for this file.
- NOT READ: the owner's manual. No Juno-60 documents were found. Ranges in A7's section 2.3 are search summaries only. No datasheets were found for the MN3009, MN3101, MC5534 or BA662 (A8).
- Coordinator's check of the cutoff-law arithmetic (`log-coordinator.md`, Operator Crew): 5.53 Hz times 2^(128 x byte / 1143) gives 248.1 Hz at byte 49; the engine sits about 1.7 octaves higher at the mid slider (2515.8 against 794.8 Hz).
- CONFLICT: the block diagram prints "MC55134" and the IC data "MC5534A"; A7 reads this as a typographical difference. A8 notes the service-note test table prints "6.3" where Youth106 gives 248 Hz at about slider 3.9; A8 calls it a misprint and did not check it.

**Circuit and measurements**
- A7's 31-row comparison against the HVT-106 was read from the code, not run. It lacks the bender with three sensitivities, the LFO manual trigger, key transpose and the non-rotary assign mode. It has one bipolar envelope slider where the instrument has a polarity switch, an extra PWM mode, and LFO, envelope and chorus figures taken from Juno-60 measurements.
- No circuit decks exist for the 106.

**Open emulations and code** (record: `A8-106-emulations.md`; `THIRD_PARTY.md`)
- KR-106 (`kayrockscreenprinting/ultramaster_kr106`, GPL-3.0 with no "or later" in its LICENSE and README; no per-file header). Its current code contradicts Patch Crew P3 (`P3-juno.md`): the saw is linear, the envelope is the firmware's linear-attack integer envelope on a 4.2335 ms tick, there is a measured VCA table, high-pass corners from ngspice (236 and 754 Hz), chorus centre delay 3.30 ms with dry 0.863 and wet 1.257. The code was not run. CONFLICT: its older documents (CHORUS_SPEC.md) and its code disagree.
- Youth106 (`fraej/youth106`, GPL-3.0-or-later, Rust). Junox (GPL-3.0-or-later, numbers only). Juno60 (MIT, numbers). Hera (mixed licences; ISC for the BBD files). BBDDelay (BSD-3-Clause; a `THIRD_PARTY.md` row exists). junologue-chorus (MIT). Lavoie-Viau's Juno-60 (LGPL-3.0, not used).
- `j106roms` holds Roland firmware: ruling is that nothing is taken from it and no ROM-derived table is ported.
- Not reachable, so second hand only: Electric Druid, the 80017A teardown, AMSynths and the papers.
- CONFLICT: chorus II rate 0.863 Hz in the Juno-60 sources against 0.835 Hz in the 106 sources (Youth106); A8's table lists several chorus I rates.

**Decisions and open questions**
- Rulings (Operator Crew coordinator log): the cutoff law changes only after A7 has read the specification and adjustment pages, and the change is listed under changed behaviour; GPL-3.0 code may be ported with attribution; unlicensed projects are not used.
- A8's ranking: cutoff law and limits, then the 106 envelope, the VCA table, the chorus mix, then filter topology.
- Earlier: Patch Crew P3 (Juno-60 numbers, no service manual); Pressing Crew E1 (BBD chorus, hiss default 0.1); Selector Crew T2 (4x oversampling and seeded variance; the seeded rows are dormant in the app until the panels use them).
- Asked of the owner: the Juno-106 owner's manual and the full service notes.

## The sampler

**Documents**
- No maker's document. SFZ is the interchange format; the Box Crew's SFZ chunk layout (smpl, acid) and several defaults are assumptions not checked against the specification (`docs/research/2026-11-09-box-crew/transcripts/B1-sampler.md`).

**Circuit and measurements** (MEASURED by the Box Crew, B1)
- `programs.js`: SFZ round trip over 60 opcodes; YIN pitch detection within 3 cents on 41 to 1046 Hz; baked loop crossfade with seam error 0.399 reduced to 0.0003.
- `sliceToTrack` is not built (Build Crew).

**Open emulations and code**
- See `THIRD_PARTY.md` for any sampler-related rows; none was checked again for this file.

**Decisions and open questions**
- The owner has been asked to try the sampler on a library of their own samples.
- The owner's message of 10 December asks for a sampler machine and an audio track; neither is a research finding.

## Separation and stems

**Documents**
- iZotope RX 12, read on iZotope's site by Stem Crew S1 (`docs/research/2026-11-21-stem-crew/transcripts/S1-izotope.md`); beyond that only summaries. S2 on separation (`S2-separation.md`), S3 on detection (`S3-detection.md`).
- Demucs and MDX-Net model weights: the MDX-Net weights are the KUIELab Zenodo 5717356 upload (CC BY 4.0) (Lab Crew L2, `docs/research/2026-11-09-lab-crew/transcripts/log-L2.md`).

**Circuit and measurements** (MEASURED on the app's own renders, not on a record)
- Lab Crew L2: SDR drums 9.7, bass 7.5, other 15.9 dB (MDX-Net) against 24.0, 17.7 and 19.4 dB (HT-Demucs). HT-Demucs is the default; MDX-Net is the fallback.
- Selector Crew T1 (`docs/research/2026-11-27-selector-crew/transcripts/log-T1.md`): float stems, a residual lane and sidecar fields. 25.45, 12.67 and 18.59 dB on that day's render. CONFLICT: the bass row fails the 1 dB tolerance against 17.7 of 11 November; Demucs' own command line also gives 12.48, so the cause is not established. `separate-check` has 25 rows by default and 38 or 39 with `--full`. The MDX-Net path was not run.
- Coordinator's browser path (Operator log): an import took 272 s, residual -24.4 dB, level match -0.05 dB. The residual lane on screen has not been seen. D1 is to prove a full import through the real dialog.
- Only 16-bar clean renders were separated; no real record.

**Open emulations and code**
- Demucs and MDX-Net are used as installed models (`RECUT_MODELS`); see `THIRD_PARTY.md`.

**Decisions and open questions**
- Selector Crew T1 was resumed after the pause and handed back; the coordinator's record says the coordinator had rerun none of its checks at the pause.
- Strategy plan steps C1 to C5 (`docs/plans/2026-11-21-strategy.md`) are pending.

## Analysis and detection

**Documents**
- Lab Crew L1 on methods (`docs/research/2026-11-09-lab-crew/transcripts/L1-methods.md`); Stem Crew S3 on detection.

**Circuit and measurements** (MEASURED on the engine's own renders only)
- `app/analysis/` (decide.js, features.js, dsp.js, drumlib.js, report.js; fit.js unfinished) makes 6 decisions. Results from the Lab Crew: 0 confident wrong calls of 55 on synth against sample; 29 of 29 mono against poly; FM 21 of 23; machine 118 of 135 and voice 90 of 135 with leave-one-out; reverb time 1.16 s for 1.2 s.
- The Dubplate Crew import pipeline (`docs/research/2026-11-11-dubplate-crew/`) reads tempo, drum steps and notes from audio, with an A/B at matched level. In the one import measured it reported the wrong recreation type for pitched parts.

**Open emulations and code**
- Selector Crew T3 (`log-T3.md`) stopped at reading: `app/analysis/fit.js` and `tools/fit-check.js` are unfinished. `tools/fit-check.js` must not be run; it starts a render of about 4 GB. The owner said not to worry about instrument assignment.

**Decisions and open questions**
- Nothing has been tried on a real record.

## MIDI and note extraction

- Nothing in the sources states that a MIDI file exporter or a general MIDI extraction tool exists.
- What exists: the Importer (Dubplate Crew D1, `docs/research/2026-11-11-dubplate-crew/transcripts/log-D1.md`) reads mono note lines, with length, slide and accent, from audio into the app's patterns. Polyphonic parts are read as one mono line.
- What was designed and not built: Gear Crew S5 (`docs/research/2026-10-23-plugin-gear/transcripts/round1-S5-stems-transcription.md`) designed a Python front end (Basic Pitch, Apache-2.0, and librosa). The strategy plan's step C3, a transcriber, is not built.
- The owner's message of 10 December asks for MIDI extraction. It is on `ROADMAP.md`.

## Plug-in hosting (VST and AU)

**Documents**
- Pressing Crew R1 (`docs/research/2026-11-26-pressing-crew/transcripts/R1-plugin-hosting.md`): a separate native host process slaved to the page's audio clock, owning the editor windows; no native Node addon; staged, from an offline bounce with Pedalboard to a C++ sidecar. Not to be attempted: VST2, hosting inside the app's process, editors embedded in the page. The VST3 SDK is MIT; "VST" may not be used in a product name; JUCE is AGPLv3 or commercial.
- Gear Crew O2 (`round1-O2-daw-possibilities.md`): no VST or AU binary runs in a browser; Web Audio Modules 2.0 (MIT) is the browser option.

**Circuit and measurements**
- None. R1 loaded no plug-in and measured no latency.

**Open emulations and code**
- None taken.

**Decisions and open questions**
- Ruling of 10 December (Studio Crew coordinator log): hosting AU and VST needs native code; it starts as a design with the Pressing Crew's research, and the owner is asked before it is built.
- Asked of the owner: a list of VST and AU plug-ins wanted (`memory.md` "Waiting on the owner").

## The app's layout and UX

**Documents**
- Faceplate (`docs/research/2026-10-23-faceplate-layout/`): Ableton Live and Logic Pro as references; Strip Bench (28 points) became the System Editor; later rounds on floating windows, Step View and Electron. The ballots are in `VOTE.md`.
- Build Crew (`docs/research/2026-10-23-build-crew/REPORT.md`); Pressing Crew on views, Settings and export (`R2-views-settings-distribution.md`).

**Circuit and measurements**
- Operator Crew C1 (`C1-ux-review.md`): 11 timed tasks, 9 ranked findings. Fixed since, each with its checks recorded in its log: Space and the phone bar (U1); the Step View click on an empty cell (U2); New song, the unsaved-edit question, the report one click away and the phone toolbar (U3); Mixer groups, 1280 px width and export progress (U4); the silence after Pause then Play, caused by an output-gain automation event Chromium did not apply while the node was idle, fixed in `app/engine/sequencer.js` (D1). D1 was taking findings 1, 2, 4 and 8 in `system-editor.js` and `import-view.js` when stopped.
- Mute and solo are not saved: `app/CONTRACT.md` says mute is session state (U4's log lists what saving them would need).
- Not tested by anyone: touch dragging, Safari and Firefox, screen readers, the Electron shell, a Mac.

**Open emulations and code**
- None.

**Decisions and open questions**
- The owner asked for theme and font options in Settings (10 December).
- Pages with no sound (G1, `log-G1.md`) are under investigation by G1 and B3.

## The Guidance reference track

**Documents**
- The owner's MP3 of "Guidance", a 192 kbps file, 126 BPM. It was lost with the cloud machine and is to be uploaded again (strategy plan section 6.4; `memory.md`). It was never in the repository.
- Gear Crew round-4 O1 (`round4-O1.md`) measured it (MEASURED): 126.0 BPM (one beat is exactly 21,000 samples at 44.1 kHz), first kick at 0.568 s, sub at 34.47 Hz, master -10.7 LUFS.

**Circuit and measurements**
- Ear Crew (`docs/research/2026-10-24-ear-crew/REPORT.md`): kick 52 Hz plus 210 Hz times e^(-t/24 ms); a sub drone at 34.475 Hz; bass G#1 from bar 88; chord G#m11; off-beat hats; clap from bar 40; break bed from bar 108.
- Scores of the recreation (MEASURED against the MP3): whole song -10.41 LUFS against -10.65; within 0.5 LU in all nine sections; 13 to 18 of 29 third-octave bands within 2 dB after the fourth pass.
- Cutting Crew (`docs/research/2026-12-05-cutting-crew/transcripts/log-coordinator.md`): 13 MP3s. R2: full V3 render at -10.41 LUFS, sample peak -0.55 dBFS, residual -13.1 dB against the 24 October MP3, attributed to two changes of 27 November.
- Limits: no stems were available then (the Demucs weights were blocked), a 192 kbps reference, and nobody has listened to the recreation or the 13 MP3s.
- The Gear Crew's earlier spec rows that did not survive measurement (130 to 43 Hz sweep, a pluck sub, click, hat ring, clock times) are listed in the Ear Crew report.

**Open emulations and code**
- None. The recreation is the archived studio (`olde Havantechno dub studio/`) and `app/`.

**Decisions and open questions**
- The owner's 10 December message says the track the owner calls "haantepe" is still to be used for testing; it is not identified here with the Guidance recording and nothing in the sources says whether it is the same file.

## Packaging and deployment

**Documents**
- electron-builder 26.18.0 and `.github/workflows/build.yml` (Pressing Crew V3, `log-V3.md`). R2 on unsigned apps needing manual steps is from reading.
- Operator Crew F1 (`log-F1.md`): `vercel.json`, `.vercelignore`, the root `index.html`, `hosted/separate.json` and `docs/DEPLOY.md`.

**Circuit and measurements**
- One Linux AppImage of 126,120,538 bytes and a deb of 101,406,592 bytes were built and run once by an agent under the old name. No macOS or Windows build has ever been made. Signing is ad hoc and notarisation is off. CONFLICT: R2 and V3 disagree on the hardened runtime; the coordinator's note gives `hardenedRuntime: hasCert`.
- F1's tests ran on a stand-in server (152 sample files, ignored paths 404, peaks 0.47 to 0.53). Nothing has run on Vercel.

**Open emulations and code**
- Electron and electron-builder, see `THIRD_PARTY.md`.

**Decisions and open questions**
- The GitHub workflow has never run on GitHub: the coordinator's attempt to call the Actions API was refused with 403, and the default branch is still an old `claude/` branch. The first run is the owner's to start.
- The Vercel project could not be created (403, "you don't have permission to create the project"). The owner's Vercel account has one team and no project for this repository. Steps for the owner: Add New, Project, import the repository, preset Other, production branch `main`. Branches: `main` holds verified work, `preview` holds unfinished work.
- Owner decisions of 26 November: Mac with an Apple chip; automatic builds; the repository to be made private so the ROM images can be committed (not confirmed done).
- Ruling of 10 December: makers' manuals and brochures are not copied into pages, the app or the repository, because they are others' copyright and the repository and pages are public. Each machine gets an Info panel with a manual written here, its sources named, and links to where the makers' documents can be read. The owner can rule otherwise for a private copy.

## What the owner has been asked for and has not yet supplied

Taken from the sources named in each line.

- The Guidance recording, uploaded again (strategy plan 6.4; `memory.md`).
- The TR-808 owner's manual and service notes, and the TR-909 service notes, uploaded again (strategy plan decision 4; `memory.md`).
- The Minimoog Model D service manual, and the 1970s operation manual: a PDF upload, or the hosts allowed (`A4-D-documents.md`).
- The Juno-106 owner's manual and the full service notes (`A7-106-documents.md`, `A8-106-emulations.md`).
- The TB-303 owner's manual and service notes as page images, or the hosts allowed (`A1-303-documents.md`).
- Dry recordings of a real 303, Model D, Juno, 808 or 909 with the settings written down, and panel photos of the 303 and 106 (Operator Crew reports).
- A list of VST and AU plug-ins wanted (`memory.md`).
- Listening: to the pages, the Render Room, the 13 MP3s and the V3 render against the record; reference hits for the 808 and 909; sample sets the owner owns.
- Account steps: the repository made private; GitHub's default branch set to `main`; the first GitHub build started; the Vercel project created by import.
- Decisions: the Mac confirmation of the ad-hoc signature; a signing purchase; the repository rename; whether reissue-only Model D features belong in the HVT-D; whether a private copy of manuals may be kept.

## Hosts that this machine cannot reach

From the Operator Crew's logs (`docs/research/2026-12-08-operator-crew/transcripts/`), so nobody tries them again. "Refused" is the proxy's 403 on the tunnel; "no DNS" is a failure to resolve.

- Roland: `cdn.roland.com`, `www.roland.com`, `static.roland.com`, `support.roland.com`, `www.rolandcloud.com`.
- Manual sites: `manualmachine.com`, `lost-manuals.com`, `archive.org` (and `ia801705.us.archive.org`), `synfo.nl`, `synthzone.com`, `benmook.com`, `scribd.com`, `manualslib.com`, `emanuals.com`, `matrixsynth.com` (and `www.matrixsynth.com`), `hinzen.de`, `vintagesynth.com`, `synthxl.com`, `synthmanuals.com`, `bitsavers.org`, `elektrotanya.com`, `sdiy.org`, `polynominal.com`, `retrosynth.com`, `atwiki.jp`, `adorama.com`, `zzounds`, `gear4music`, `sweetwater.com`, `synthfool.com`, `fdiskc.com`.
- A1 and A2: `bee.mif.pg.gda.pl` (no DNS) and `experimentalistsanonymous.com` (refused).
- A3: `synth-diy.org`, `sonic-potions.com`, `notebook.zoeblade.com`, `www.synthtopia.com`, `blog.imseankim.com`, `www.tubeohm.com` (did not resolve).
- A5: `dafx.de`, `ccrma.stanford.edu`, `aaltodoc.aalto.fi`, `arxiv.org`, `allaboutcircuits.com` (not resolving); `levien.com` and `dafx.de` by curl (refused). `timstinchcombe.co.uk` resolved but its Moog page returned a PHP error.
- A8: `electricdruid.net` and `obsoletetechnology.wordpress.com` (no DNS); the clone of `nagualcode/youth106` was refused (repository missing or private).
- A7: `github.com` root returned HTTP 400 to curl; no clone was tried from there.
- Not a host: Firecrawl ran out of credits until 2026-12-09 06:40 UTC (a service limit).
- Reachable, for contrast: `emusic-diy.org`, `cdn.inmusicbrands.com`, `en.wikipedia.org`, and GitHub clones (A3, A5 and A8 cloned repositories).
- From earlier crews, not the Operator Crew: reverb.com refuses automated clients; Equipboard has a bot wall; Mixmag and GearNews were outside the allowed hosts (Crate Crew); the TR-808 and TR-909 service manuals sat behind bot walls before the owner supplied them (Box Crew). The GitHub Actions API call and the Vercel project creation were refused with 403.
- Rule: if a host is refused, say so and stop; do not look for a way around the proxy.
