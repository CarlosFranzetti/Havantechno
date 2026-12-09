# Operator Crew: coordinator's log

## 2026-12-08 19:28 EST (00:28 UTC) — ten agents dispatched

The owner's words are in BRIEF.md. Read as: continue the plan one instrument at a time, the HVT-303 first (the owner's earlier "Let's focus on the 303" and step B of the strategy plan), with the app's own track beside it; up to ten agents across Opus, Sonnet and Haiku in parallel, talking to each other; a conversation transcript for the owner at the end; documents, logo, push and deployment (production from `main`, preview for what is not fully working) before the day's usage runs out.

Dispatched together: A1 (Sonnet) the 303's documents; A2 (Opus) its circuit as ngspice decks and reference tables; A3 (Sonnet) open emulations and what is known of the chips; B1 (Opus) a ladder-filter tier in the worklet measured against A2's reference; B2 (Opus) the panel and sequencer against the manual's operations; C1 (Sonnet) a UX review with evidence; D1 (Opus) the engine core and the import flow through the real dialog; L1 (Sonnet) a logo; F1 (Sonnet) the hosting files; H1 (Haiku) the research index and a list of stale statements.

Rulings given in the dispatch messages beyond the brief: the agents talk through `transcripts/channel.md` with `tools/say.sh`, and that file is what the owner's transcript is made from; D1 owns the engine's core files and answers the others' requests for them; B1 keeps the present filter as the default tier until the new one is shown better against the reference and does not move a tolerance after seeing a result; B2 builds anything that needs an engine change behind a feature test; C1 and H1 change no code; F1 and every other agent never deploy: the coordinator does. The owner's phrase about the team's past employer is carried as a standard of work only; no document says who built anything.

Deployment found at dispatch: the owner's Vercel account has one team and no project for this repository. GitHub's default branch is still the old `claude/` branch, so production is deployed from `main` by name.

State at dispatch: main at f744917; the full suite last ran clean on 1 December and the fast suite on 5 December.

## 2026-12-08 19:37 EST (00:37 UTC) — L1 and H1 handed back

L1 (logo): a mark of four waveform bars cut on a slant and slipped apart, a lower-case wordmark drawn as paths, a favicon, and the app icon redrawn from the mark with the same path data. The coordinator looked at the 512-pixel sheet, checked that each SVG parses and references nothing outside itself, added the favicon link to `app/index.html` and the logo to the top of `README.md` (dark and light sources), and ran browser-check (PASS, 30). L1's stated limits: at 16 pixels the cut reads as a notch; the wordmark goes soft under about 28 pixels of height. Not verified: the icon in a packaged build. Sent to the owner.

H1 (index): the transcript index of `docs/research/README.md` regenerated, 184 files; three counts checked by H1 against `wc -l`. Its list of statements the repository no longer bears out, to be applied when the documents are updated at the end of the round:
- `CLAUDE.md`: selfcheck count (475 written, 481 run); the crew list lacks the Operator Crew; the check list lacks `tools/separate-check.js`.
- `README.md`: the Roundtable table lacks the Selector, Cutting and Operator crews.
- `app/README.md`: two statements that `THIRD_PARTY.md` lists no entries (it has eleven rows; the Freeverb and mulberry32 rows A11 once suggested are still absent); `core.js` called byte-identical to the archive (it differs in the header line and one chord-table entry); "Next, as one change: the rename to Recut" (done on 27 November); dated check tables whose counts have moved (selfcheck 481, classics 151, presets 1908, shell-separate 97, drums 372, system-editor 105, faces 2499, analysis 26).
H1 also saw `tools/panels-check.js` and `tools/solo-check.js` exit 1 at that moment: B2's files, mid-edit.

## 2026-12-08 19:38 EST (00:38 UTC) — A1 handed back (the 303's documents)

`transcripts/A1-303-documents.md`: the owner's manual (edition of December 1981, 92 pages) and the service notes (19 February 1982, 8 pages) read in full as text; the main-board schematic read as an image. A specification with sources, 66 numbered sequencer operations (posted to B2), the chip and transistor list with designators (IC8 uPD650C-133 CPU, IC3 to IC5 uPD444C RAM, IC15 BA662A VCA, AN6562 op-amps, the 2SC1583 pairs of the filter), and the adjustment targets that survived.

Limits A1 states, which stand as open: both documents were read through a text layer made by character recognition, with no page images (the document reader's credits ran out and the hosts of the scans are refused by this session's network rules), so the tempo, clock and filter trimmer targets, the IC pin tables and some selector labels are lost or marked as inferred; page numbers of the manual are estimates where the text does not print them. Conflicts left open: the tuning range (±500 in the manual's text, about ±700 cents in the service notes), the pitch of the A key at adjustment (110 Hz in the notes, 220 Hz in the manual), the tolerance of the converter's resistors between two printings. Neither document gives numeric ranges for the five tone knobs, the slide time, or the oscillator's range in hertz.

To ask the owner: the two PDFs uploaded, or the two hosts allowed, so the pages can be read as images.

## 2026-12-08 19:41 EST (00:41 UTC) — F1 handed back; branches for production and preview; the Vercel project could not be created

F1 (hosting files): `vercel.json` (no build, `/app` to `/app/`, revalidate-always caching with a day for the sample set, content types for `.wav` and `.WAV`, a rewrite of `/api/separate` to `hosted/separate.json` so the hosted app's separator probe gets an answer, not a 404), `.vercelignore` (documents, tools, `local/`, the archived studio, the desktop shell), a root `index.html` linking the app and the five instrument pages, `docs/DEPLOY.md`. F1's test, on a stand-in server that applies those two files, in headless Chromium at 1280 and 390 pixels: the root page, the app and the five pages with no console errors and no failed requests; output peaks 0.47 to 0.53 after the start click; the 909 page fetched 152 of the sample set's files with `audio/wav`; ignored paths 404; the Import dialog on the hosted site says separation is not available there and still places a file. Cross-origin isolation headers are left out: nothing in `app/` uses shared memory and F1's test passed the same with and without them. Nothing was run on Vercel: `docs/DEPLOY.md` lists what only Vercel can show. The coordinator has not repeated F1's test.

Branches, by the owner's rule ("always push to production the latest and to preview things that are not fully working"): from now the working branch is `preview` (created at 21cd2f1 and pushed); the agents' unfinished files are committed there. `main` receives only what the coordinator has verified. The WIP snapshots already on `main` from earlier today stay in its history; nothing is rewritten.

Vercel: the owner's account has one team and no project for this repository. The coordinator's call to create a project linked to the repository was refused ("403 forbidden: you don't have permission to create the project"). No other route was tried: a deployment call that creates a project as a side effect would be the same act by another door. Left to the owner: in Vercel, Add New, Project, import this repository, framework preset "Other", production branch `main`. After that every push to `main` deploys production and every push to `preview` deploys a preview, with no step by the session.

## 2026-12-08 19:41 EST (00:41 UTC) — A3 handed back (open emulations and the digital side)

`transcripts/A3-303-emulations.md`. JC303's diode-ladder filter (midilab/jc303, commit 93bf58f) read in full and described for a port: four equal stage poles, the loop-gain tables fitted to that author's own SPICE netlist, a five-section feedback coupling network after Stinchcombe's analysis, an output network; the filter files carry AGPL-3.0-or-later in their headers (the repository's root is GPL-3.0, its Open303 files MIT). A3's own check: the equal-stage ladder's characteristic polynomial reduces to Stinchcombe's. That author states that nothing in it has been verified by ear or on a physical unit. Sequencer behaviour posted to B2 (slide and tie are one hold flag; the gate stays high only when the step holds and the next step plays a pitch; accents latch through ties and rests; slides wrap at the pattern's end). The row for `THIRD_PARTY.md` is in section 7, to be added when B1's port is verified.

Open, from A3: the slide as a 22 ms lag in log-frequency (JC303) against Open303's 12 ms in hertz, to be confirmed by A2 on the schematic before the app changes; the accent sweep's time constant (about 0.1 to 0.15 s by A3's arithmetic from Whittle's values, against 15 ms in the models), for A2's simulation; two sets of numerator zeros attributed to Stinchcombe that disagree. Secondhand: Stinchcombe's and Whittle's pages were read through a summarising fetch; seven hosts did not resolve; the CPU timing study is known only through JC303's notes. No firmware image was fetched; who dumped the original ROM and on what terms was not found. A3 corrected two of its own slips on the channel (the netlist is in the clone; an output corner is 71.6 Hz, not 3.25 Hz).

## 2026-12-08 19:49 EST (00:49 UTC) — correction to this log's times; B2 handed back (the HVT-303 panel and sequencer)

**Correction.** The five headings above carried times I estimated instead of reading from the clock: they said 19:30, 19:45, 19:55, 20:10 and 20:15 EST, and the last two were later than the clock when I wrote them. Each heading now carries the time of the commit that first held its entry (19:28, 19:37, 19:38, 19:41, 19:41 EST), so each is an upper bound that is at most a few minutes late. From this entry on, the time is read with `TZ=America/New_York date` before the heading is written. (This entry's own heading first said 19:52, typed two minutes ahead of the clock; it now carries its commit's time. Later headings are written by the shell from the clock.)

**B2 (HVT-303 panel and sequencer), handed back.** Files: `app/ui/panels.js`, `app/solo/solo.js`, `app/solo/303.js`, `app/solo/303.html`, `tools/panels-check.js`, `tools/solo-check.js`.

- Built: a WRITE MODE row (STEP, PITCH, TIME); PATTERN keys 1 to 8 (variants A to H of the viewed section; a change waits for the next measure while running; Shift chains within a block of four); LENGTH 1 to 16 and TRIPLET on D1's variant timing (`steps`, `div`); a FILTER DRAFT / CIRCUIT switch for B1's `filterModel` row, with `Panels.b3 = true`; a NOTE key beside TIE and REST. The panel is now 1200 by 710 in landscape and 560 by 1338 in portrait.
- Checked by me: `node tools/panels-check.js` 233 checks, exit 0 (was 202); `node tools/solo-check.js` 160 checks, exit 0 (was 151). I looked at B2's screenshot of the page at 1280 px with a pattern written in TIME mode: the new row is there, the keys read as described, the wordmark is HAVANTECHNO and the model name HVT-303, and no maker's mark appears.
- Not checked by me: the behaviour of each write mode step by step against A1's section 2 (B2's check rows cover it; I did not repeat them by hand), the phone layout, and the sound. Nobody has listened.
- Gaps B2 states against the real machine's operations: no tap-timing entry, no track write, no D.C. or D.S., and 8 of the 64 pattern slots.
- Open requests from B2 to B1 and D1: a slide into a rest must not hold; a slide through a tie; glide across the loop point; accent through ties and rests.
- C1's findings on this page (the page bar and the panel both carry run, tempo, volume and pattern selectors; Space does not start the page; the panel is not what '+ track' shows first in the app) are not addressed yet. They go to the next wave.
- State of the suite when B2 ran it: everything exit 0 except `tools/classics-check.js` (1 of 151, "tb303 parameter names are exactly the frozen list (11)"), which is B1's file and B1 is still at work.

## 2026-12-08 19:51 EST (00:51 UTC) — C1 handed back (the UX review); wave 2 dispatched

**C1 (UX review), handed back.** File: `transcripts/C1-ux-review.md` (116 lines: 11 timed tasks, 9 ranked findings, each split into observed and judgement, with a fix, a file and an owner). No code changed.

- Repeated by me in headless Chromium on a server of my own (port 38500): on the 303 page the transport button reads Stop before and after Space (finding 6 holds); at the iPhone 13 profile the app's layout is 726 px wide (finding 5 holds). I looked at C1's screenshot `tools/out/ux/t2-01-bass-selected.png`: at 1440 by 900 the bass device pane is cut off below its first row of knobs (finding 2 holds). The same picture still shows "stem lane: empty" above each group, which D1 says it has since removed.
- Not repeated by me: the click counts and timings, the pause-then-play silence (2 of 5 trials, a meter reading on a loaded machine; with D1), the Step View's silent click (finding 1).
- C1's run of the suite: exit 0 everywhere except `tools/classics-check.js` (1 of 151; B1's file, B1 still at work); selfcheck 502.

**Wave 2.** Seven agents, written into BRIEF.md: U1 (Sonnet, the pages and panels), U2 (Sonnet, Step View), U3 (Opus, the app shell), U4 (Sonnet, Mixer and export dialog), and for milestone M2 (the HVT-D) A4 (Sonnet, documents), A5 (Sonnet, open emulations) and A6 (Opus, circuit and simulation). Ruling given to all of them: B2's files pass to U1; the parts of findings 1, 2, 3, 4 and 8 that live in D1's files wait for D1. A2, B1 and D1 are still running, so ten agents are at work.

## 2026-12-08 19:55 EST (00:55 UTC) — A2 handed back (the 303's circuit as a simulated reference)

**A2 (circuit and simulation), handed back.** Files: `tools/spice/303/` (seven decks, `models.lib`, `run.js`, `README.md`, eight tables under `ref/`, 1.6 MB in all) and `transcripts/A2-303-circuit.md`. No app code touched.

- Checked by me: `node tools/spice/303/run.js` exit 0, 263 ngspice runs in 33.9 s, all nine hand checks inside their tolerances (ladder corner 435.9 Hz by hand against 434.4 simulated; decay to 10 % 2.459 s against 2.438 s at the knob's maximum and 0.1566 s against 0.1565 s at its minimum; slide time constant 22.0 ms against 21.9 ms; one D/A step 83.33 mV against 83.31 mV). The regenerated tables are byte-identical to the ones A2 left (no difference in the working tree after my run). I redid two of the hand figures on my own: 100 kΩ times 0.22 µF is 22.0 ms, and 5.333 V over 64 is 83.33 mV. No image or PDF of the schematic is in the repository (searched `tools/spice` and the crew's folder).
- Not checked by me: the part values against the drawing (I have not looked at the drawing), and the topology choices A2 lists as uncertain (ten items in its section 2.6, among them which collector of Q21 drives Q19, how the accent reaches the filter, and the supply R116 goes to).
- What the reference is and is not: generic transistor models chosen by A2, an ideal exponential converter, a textbook law for the VCA chip. Nothing has been compared with a real unit or a recording. In this model the filter does not self-oscillate at full resonance (loop gain 16.2 against the 18.7 A3 read in Stinchcombe's analysis); A2 puts the uncertainty of that gain at 10 to 20 percent. The accent table is to be read as a shape, not a level.
- Two places where the simulation disagrees with figures printed on the drawing: minimum decay 157 ms against 200 ms, and the square wave's top 9.0 V against 8 V. Both stay open.

## 2026-12-08 20:02 EST (01:02 UTC) — U2 handed back (Step View: the silent click)

**U2 (Step View), handed back.** Files: `app/ui/step-view.js`, `tools/step-view-check.js`.

- Built: a click (or a drag across several cells, or Enter on a focused cell) on a track that has no pattern in the viewed section now creates a variant with the first free letter, plays it in that section and sets the step or steps, as one undo step, and the message line says so ("New pattern for hat_closed in intro (F, 1 step set). hat_closed is still empty in 2 other sections.") with Undo and "Copy to the 2 empty" buttons. A "Copy this pattern to the N sections where the track is empty" button also sits in the variant panel; it sets the same letter to play in those sections and copies no cells.
- Checked by me: `node tools/step-view-check.js` 102 checks, exit 0 (was 72). In the real app in headless Chromium on a server of my own (port 38501): 128 cells carry the class `inert` in the intro and each has a tooltip that says a click starts a pattern; a click on hat_closed step 3 changed the document and added variant F; my screenshot shows the step lit, the chip reading F and the message line as quoted. I then clicked "Copy to the 2 empty" in the real app, which U2 had covered only in the Node check: the document changed, one undo took the copy back, a second undo returned the document to exactly its first state (string-equal), and the page raised no errors.
- Not checked by anyone: touch dragging, browsers other than Chromium, the sound (U2 read a meter; nobody listened).
- Still open from finding 1: the same silent case in the System Editor, which is D1's file.

## 2026-12-08 20:07 EST (01:07 UTC) — A4 handed back (the Model D's documents); the service manual could not be reached

**A4 (HVT-D documents), handed back.** File: `transcripts/A4-D-documents.md` (225 lines). No code changed.

- Read by A4: the 2022 reissue's owner's manual (84 pages, text layer in full, seven pages as images) and one 1970 drawing, the early triple-oscillator board (drawing 1441, 21 December 1970). Each fact from the reissue manual is tagged as the original's behaviour, reissue-only or not stated.
- **Not read: the technical service manual and the 1970s operation manual.** Every host that carries them (archive.org, synfo.nl, synthzone.com, manualmachine.com and others) is refused by this session's network rules, and the search service had no credits left until 06:40 UTC. A4 did not route around the refusals, and neither do I. What the file says about the filter, contour and power-supply boards is from search summaries and is marked so. A6 therefore has one board of the instrument to read.
- What the file gives the engine work: a 41-row table of behaviours with page references and a column for what the present HVT-D has. Differences A4 reads from the manual against our code (not yet checked by me against the code): the cutoff knob prints -4 to +4 where ours is -5 to +5; contour width 4 octaves against our 9.7; both keyboard-control switches give tracking 1.0 against our 0.967; glide 1 ms to 10 s per octave against our 0.6 s at most. Missing: pitch wheel, mixer on/off switches, the A-440 tone, the overload lamp, a real external input.
- Checked by me: no manual, drawing or image entered the repository (searched the crew's folder and `tools/spice` for image and PDF files newer than the brief: none).
- **Ruling:** the owner is asked for the service manual (a PDF upload, or the hosts allowed in the environment's settings). Until then nothing about the Model D's filter, contours or supply is written as read from a document. The HVT-D's engine work starts from A5's survey and A6's oscillator board, and the manual-derived differences above wait for a second reader before any constant changes.

**THIRD_PARTY.md.** Row added for the JC303 port (B1's text from the channel). I read the licence lines myself in both agents' scratch clones of `midilab/jc303` at commit 93bf58f: lines 1 and 2 of `dfl_DiodeLadderFilter.h`, `.cpp` and `dfl_TB303OutputNetwork.h` are the AGPL-3.0-or-later identifier and the author's copyright line; the repository's top-level LICENSE file is the GNU GPL version 3. Both fit this project's licence; the row says both.

## 2026-12-08 20:12 EST (01:12 UTC) — B1, U4, U1 and A5 handed back

**B1 (the HVT-303's second filter tier), handed back.** Files: `app/engine/worklets/classics-processor.js`, `app/engine/classics.js`, `tools/tb303-bench.js`, `tools/classics-check.js`.

- Built: a "circuit" tier (`filterModel: 'circuit'`), a port of JC303's diode ladder and output network, beside the existing filter, which stays as the "draft" tier and the default. Stage 1 uses the schematic's 18 nF where JC303 uses half of the other capacitors' value.
- Checked by me: `node tools/classics-check.js` 161 checks, exit 0 (was 151). `node tools/tb303-bench.js --only ref`, exit 0: against A2's simulated reference the draft tier passes 2 of 84 passband rows, 1 of 49 peak-height rows and 10 of 49 peak-frequency rows; the circuit tier passes 17 of 84, 39 of 49 and 47 of 49 (tolerances fixed beforehand by B1: 0.5 dB, 1 dB, 2 percent). These are the counts B1 reported. Against Stinchcombe's published figures the circuit tier passes 6 of 15, 0 of 9 and 0 of 9: it follows A2's model, not that analysis. For the claim that the draft tier is unchanged I ran the bench's nine voice sections from a separate copy of `main` (commit 14d2544) and from the working tree on the draft tier: the two printouts differ only in the header line and the closing lines, every measured figure is the same.
- Not checked by me: B1's cost and aliasing figures (live 17 against 103 microseconds per block for one instance; aliasing 18 to 28 dB worse on a high resonant note). B1 measured them on this loaded machine.
- **Ruling:** the draft tier stays the default, as B1 recommends. The circuit tier ships as a switch on the panel, labelled as what it is: closer to one simulation of the circuit, three to six times the cost, more aliasing, never compared with a real unit and never listened to. Its open points go to the next 303 pass: the 256 µA rows near the top of the 4x core's band, the transistor-gain question A2 could not source, and the aliasing.

**U4 (Mixer and export dialog), handed back.** Files: `app/ui/mixer-view.js`, `app/ui/export-dialog.js`, `tools/export-check.js`.

- Checked by me: `node tools/export-check.js` 66 checks, exit 0 (was 51). My own screenshot of the Mixer at 1280 by 800: groups DRUMS (6), BASS (2), OTHER (3), FX (2) in the System Editor's names and order (hat_closed before hat_open), every strip and the Master in view, no horizontal page scroll, and the note under the Master meter reads as help. In the export dialog the First bar and Last bar fields are no longer disabled.
- Not checked by me: the progress line while an export runs (U4 saw "bar 4 of 6 · 56% · 0:02 elapsed" on a 6-bar export; the percentage counts the 2 s tail, so it leads the bar count on short exports), a whole-song export, and the several-files case.
- Reported, not changed: mute and solo are session state by the contract (`app/CONTRACT.md`, Host section). Saving them needs a document field and a ruling; it stays as it is for now.

**U1 (the five instrument pages and the panels), handed back.** Files: `app/solo/solo.js`, `solo.css`, `303.html`, `303.js`, `drums-solo.js`, `app/ui/panels.js`, `tools/solo-check.js`, `tools/panels-check.js`.

- Checked by me: `node tools/solo-check.js` 243 checks, exit 0 (was 160); `node tools/panels-check.js` 250 checks, exit 0 (was 233). In headless Chromium on a server of my own, on each of the five pages: the transport button goes Stop, Play, Stop on two presses of Space, with no page errors; at the iPhone 13 profile the layout is 390 px wide and the panel starts at 153 (303), 200 (D), 217 (106), 149 (808) and 148 (909) px, where C1 measured about 780 px of bar before it. My screenshots of the 303 page at both sizes: the bar no longer repeats tempo and patterns, "Backing kick: off" replaces "Kick off", pattern keys 7 and 8 draw as empty, the phone bar is Stop, Backing kick, Drive, Undo, Redo and one Presets button; HAVANTECHNO and HVT-303 only, no maker's mark.
- Not checked by me: Space with a button focused, the octave readout's new meaning in each mode, other browsers.
- Decided by U1 and kept: STEP mode does not advance after a note (the manual has the advancing entry in PITCH mode, which does advance; STEP is this project's own editor). CLEAR still has no confirmation; one undo takes it back.

**A5 (open Model D emulations and published analyses), handed back.** File: `transcripts/A5-D-emulations.md` (159 lines). No code changed.

- Checked by me: in A5's scratch clone of `idlefoundry/ca-72` (commit bd7f5ad, 1 December 2026) `Cargo.toml` line 22 reads `license = "GPL-3.0-or-later"` and `LICENSE` is the GNU GPL version 3 text. That fits this project's licence.
- Not read by anyone: the papers. Every host that carries them is refused or does not resolve from this session, so each paper in the file is cited from search summaries and marked so.
- A5's ranking for the HVT-D's engine: first make the ladder's feedback loop delay-free so the two empirical tuning patches can go; then set the mixer's drive from the circuit's own ratios; keep 4x oversampling; shaper tables and per-stage offsets only on evidence from A6. Costs are unknown.

**State of the suite as the agents report it:** every check exit 0 except `tools/synths-check.js` (1 of 169: "app synths with default parameters == archived synths", after D1's change to `synths.js`; D1 is still at work and has been told) and, in A5's run only, `tools/views-check.js` (1 of 182; U3's file, U3 still at work). I run the whole suite myself when D1 and U3 have handed back.

## 2026-12-08 20:12 EST (01:12 UTC) — wave 3 dispatched

Four agents, written into BRIEF.md: B3 (Opus; the 303's open points in the worklet, then the HVT-D's ladder and mixer), P2 (Sonnet; the HVT-D's panel and page against A4's table), A7 (Sonnet; the Juno-106's documents), A8 (Sonnet; open Juno emulations). With D1, U3 and A6 that makes seven at work. Rulings given to them: B1's files pass to B3 and U1's to P2; the 303's draft tier stays the default; a constant of the HVT-D changes only on evidence that names its source; nothing from the Model D's unread service manual counts as read.

## 2026-12-08 20:16 EST (01:16 UTC) — U3 handed back (the app shell)

**U3 (app shell), handed back.** Files: `app/ui/app.js`, `app/ui/windows.js`, `tools/browser-check.js`, `tools/views-check.js`.

- Built: a New button (a kick and a bass, one 8-bar section, 126 BPM); a question "Replace this song?" (Save first, Replace, Cancel) before New, Open or Import replaces a song with unsaved edits; after an import the System Editor is shown and the report is a button on the toast and in the toolbar; below 760 px the toolbar folds to the name, the transport, the position and a More button; adding a track whose instrument has a panel opens its window once, titled by model, with a toast saying how to reopen it; "Release held knobs (n)" replaces "Re-enable arranged (n)"; error messages no longer name files; the Save toast says where the file went.
- Checked by me: `node tools/browser-check.js` PASS, 47 checks, exit 0 (was 30); `node tools/views-check.js` 182 checks, exit 0 (was 144). In headless Chromium on a server of my own (port 38504), at 1440 by 900: New on the untouched demo did not ask and left two tracks, kick and bass; after I typed a new tempo, New asked; Escape closed the question and replaced nothing (tempo still 131). "+ track", "Bass line synth (HVT-303)": my screenshot shows a window titled "HVT-303 · bass line" with "track tb303" beside it, on the panel, and the toast "HVT-303 panel opened for track tb303. To open it again, double-click the track's device title; V hides all windows." No page errors. At the iPhone 13 profile the layout is 390 px wide (it was 726) and the toolbar shows RECUT, the transport, the position and More.
- Not checked by me: Save first, Open and Import through the question; the landing view after a real import (U3's row uses a stand-in for the import); the More menu opened on the phone; the desktop shell.
- Not run by anyone: the Electron application. Its branch of `app.js` was exercised in Node with a stand-in shell only.
- Left for D1: naming a new instrument track by its model (it is still called `tb303`) and an "Open panel" button in the device pane.
