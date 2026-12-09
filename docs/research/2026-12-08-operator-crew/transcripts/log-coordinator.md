# Operator Crew: coordinator's log

## 2026-12-08 19:30 EST (00:30 UTC) — ten agents dispatched

The owner's words are in BRIEF.md. Read as: continue the plan one instrument at a time, the HVT-303 first (the owner's earlier "Let's focus on the 303" and step B of the strategy plan), with the app's own track beside it; up to ten agents across Opus, Sonnet and Haiku in parallel, talking to each other; a conversation transcript for the owner at the end; documents, logo, push and deployment (production from `main`, preview for what is not fully working) before the day's usage runs out.

Dispatched together: A1 (Sonnet) the 303's documents; A2 (Opus) its circuit as ngspice decks and reference tables; A3 (Sonnet) open emulations and what is known of the chips; B1 (Opus) a ladder-filter tier in the worklet measured against A2's reference; B2 (Opus) the panel and sequencer against the manual's operations; C1 (Sonnet) a UX review with evidence; D1 (Opus) the engine core and the import flow through the real dialog; L1 (Sonnet) a logo; F1 (Sonnet) the hosting files; H1 (Haiku) the research index and a list of stale statements.

Rulings given in the dispatch messages beyond the brief: the agents talk through `transcripts/channel.md` with `tools/say.sh`, and that file is what the owner's transcript is made from; D1 owns the engine's core files and answers the others' requests for them; B1 keeps the present filter as the default tier until the new one is shown better against the reference and does not move a tolerance after seeing a result; B2 builds anything that needs an engine change behind a feature test; C1 and H1 change no code; F1 and every other agent never deploy: the coordinator does. The owner's phrase about the team's past employer is carried as a standard of work only; no document says who built anything.

Deployment found at dispatch: the owner's Vercel account has one team and no project for this repository. GitHub's default branch is still the old `claude/` branch, so production is deployed from `main` by name.

State at dispatch: main at f744917; the full suite last ran clean on 1 December and the fast suite on 5 December.

## 2026-12-08 19:45 EST (00:45 UTC) — L1 and H1 handed back

L1 (logo): a mark of four waveform bars cut on a slant and slipped apart, a lower-case wordmark drawn as paths, a favicon, and the app icon redrawn from the mark with the same path data. The coordinator looked at the 512-pixel sheet, checked that each SVG parses and references nothing outside itself, added the favicon link to `app/index.html` and the logo to the top of `README.md` (dark and light sources), and ran browser-check (PASS, 30). L1's stated limits: at 16 pixels the cut reads as a notch; the wordmark goes soft under about 28 pixels of height. Not verified: the icon in a packaged build. Sent to the owner.

H1 (index): the transcript index of `docs/research/README.md` regenerated, 184 files; three counts checked by H1 against `wc -l`. Its list of statements the repository no longer bears out, to be applied when the documents are updated at the end of the round:
- `CLAUDE.md`: selfcheck count (475 written, 481 run); the crew list lacks the Operator Crew; the check list lacks `tools/separate-check.js`.
- `README.md`: the Roundtable table lacks the Selector, Cutting and Operator crews.
- `app/README.md`: two statements that `THIRD_PARTY.md` lists no entries (it has eleven rows; the Freeverb and mulberry32 rows A11 once suggested are still absent); `core.js` called byte-identical to the archive (it differs in the header line and one chord-table entry); "Next, as one change: the rename to Recut" (done on 27 November); dated check tables whose counts have moved (selfcheck 481, classics 151, presets 1908, shell-separate 97, drums 372, system-editor 105, faces 2499, analysis 26).
H1 also saw `tools/panels-check.js` and `tools/solo-check.js` exit 1 at that moment: B2's files, mid-edit.

## 2026-12-08 19:55 EST (00:55 UTC) — A1 handed back (the 303's documents)

`transcripts/A1-303-documents.md`: the owner's manual (edition of December 1981, 92 pages) and the service notes (19 February 1982, 8 pages) read in full as text; the main-board schematic read as an image. A specification with sources, 66 numbered sequencer operations (posted to B2), the chip and transistor list with designators (IC8 uPD650C-133 CPU, IC3 to IC5 uPD444C RAM, IC15 BA662A VCA, AN6562 op-amps, the 2SC1583 pairs of the filter), and the adjustment targets that survived.

Limits A1 states, which stand as open: both documents were read through a text layer made by character recognition, with no page images (the document reader's credits ran out and the hosts of the scans are refused by this session's network rules), so the tempo, clock and filter trimmer targets, the IC pin tables and some selector labels are lost or marked as inferred; page numbers of the manual are estimates where the text does not print them. Conflicts left open: the tuning range (±500 in the manual's text, about ±700 cents in the service notes), the pitch of the A key at adjustment (110 Hz in the notes, 220 Hz in the manual), the tolerance of the converter's resistors between two printings. Neither document gives numeric ranges for the five tone knobs, the slide time, or the oscillator's range in hertz.

To ask the owner: the two PDFs uploaded, or the two hosts allowed, so the pages can be read as images.

## 2026-12-08 20:10 EST (01:10 UTC) — F1 handed back; branches for production and preview; the Vercel project could not be created

F1 (hosting files): `vercel.json` (no build, `/app` to `/app/`, revalidate-always caching with a day for the sample set, content types for `.wav` and `.WAV`, a rewrite of `/api/separate` to `hosted/separate.json` so the hosted app's separator probe gets an answer, not a 404), `.vercelignore` (documents, tools, `local/`, the archived studio, the desktop shell), a root `index.html` linking the app and the five instrument pages, `docs/DEPLOY.md`. F1's test, on a stand-in server that applies those two files, in headless Chromium at 1280 and 390 pixels: the root page, the app and the five pages with no console errors and no failed requests; output peaks 0.47 to 0.53 after the start click; the 909 page fetched 152 of the sample set's files with `audio/wav`; ignored paths 404; the Import dialog on the hosted site says separation is not available there and still places a file. Cross-origin isolation headers are left out: nothing in `app/` uses shared memory and F1's test passed the same with and without them. Nothing was run on Vercel: `docs/DEPLOY.md` lists what only Vercel can show. The coordinator has not repeated F1's test.

Branches, by the owner's rule ("always push to production the latest and to preview things that are not fully working"): from now the working branch is `preview` (created at 21cd2f1 and pushed); the agents' unfinished files are committed there. `main` receives only what the coordinator has verified. The WIP snapshots already on `main` from earlier today stay in its history; nothing is rewritten.

Vercel: the owner's account has one team and no project for this repository. The coordinator's call to create a project linked to the repository was refused ("403 forbidden: you don't have permission to create the project"). No other route was tried: a deployment call that creates a project as a side effect would be the same act by another door. Left to the owner: in Vercel, Add New, Project, import this repository, framework preset "Other", production branch `main`. After that every push to `main` deploys production and every push to `preview` deploys a preview, with no step by the session.
