# K5 log: path and link audit of the rewritten Markdown

## 2026-12-10 02:42 EST (07:42 UTC): audit done, owners told

Read first: `docs/research/2026-12-10-studio-crew/BRIEF.md` (Rules, the document layout, Wave 1 K5 line) and `tools/say.sh --read 80` (K1 to K4, A2, A7, B3, D1, E1, M1, P2).

### Method

- Read: the 16 files named in the brief, and `docs/archive/README.md`, `.vercelignore`, `vercel.json`, `app/electron-builder.config.js` and `.github/workflows/build.yml` for the few references that depend on a build or a deploy config.
- Measured: `/tmp/claude-0/k5/audit.py` and `/tmp/claude-0/k5/audit2.py` (the second is the one used; output in `/tmp/claude-0/k5/out3.txt`). Each reference in a backtick span or a Markdown link or image target was tested against the repository root and against the file's own folder. Bare file names were searched for across the repository. Skipped as the brief says: URLs, `*`, `<name>`, `~`, `/root`, `/tmp`, `local/`, `tools/out/`, `app/dist/`, `app/node_modules/`, extension-only tokens such as `.icns`. HTML `src`/`srcset` and the README's Markdown image targets were checked in a second command.
- Result: 1,154 references resolved. Anchors (`#...`) and external URLs were not checked.
- Timing note: `memory.md` was rewritten by the coordinator while I was auditing (first pass saw the old version with dumps; the second pass, at 02:42, sees the 27-line **Now** version). Findings for `memory.md` below are from the second pass.
- Check counts: read from the run list in the brief, which matches `memory.md` **Now** (every count there agrees with the list, except `panels` see below).

### Table 1: broken paths

No path or link that should exist in the repository is missing. Everything below is named but not broken; the verdict column says why.

| File | Line | Path as written | Verdict |
|---|---|---|---|
| README.md, ROADMAP.md, HISTORY.md, RESEARCH.md, memory.md, docs/BUILD.md, prd.md | several | `claude/` (and `claude/song-...`) | Old git branch name, not a path. Fine. |
| ROADMAP.md | 145, 240 | `app/assets/tr909-rom/` | Planned. ROM images are not in the repository (manifest says `tr909-rom` false). |
| app/assets/README.md | 7 | `tr909-rom/` | Planned, written as a conditional. |
| ROADMAP.md | 57 | `analysis.json` | Planned output of the offline front end, not built. |
| ROADMAP.md | 193 | `docs/manual/` | Planned ("to come"). |
| ROADMAP.md | 22 | `legacy/dub-studio/` | Planned move. |
| ROADMAP.md | 21, 192 | `docs/superpowers/specs/` | Old; the rows say it moved to `docs/specs/`. |
| RESEARCH.md | 26 | `ref/` | Shorthand for `tools/spice/303/ref/`, which exists. |
| RESEARCH.md | 57 | `transcripts/B2-808.md` | Shorthand for `docs/research/2026-11-09-box-crew/transcripts/B2-808.md`. Does not resolve as written. |
| HISTORY.md | 140, 152 | `transcripts/channel.md`, `transcripts/C1-ux-review.md` | Shorthand for the 8 December crew folder (section heading). Resolves with that prefix. |
| HISTORY.md | 178, 182 | `transcripts/log-coordinator.md` | Shorthand for the 10 December crew folder. Resolves. |
| HISTORY.md | 92 | `worklets/classics-processor.js` | Shorthand for `app/engine/worklets/`. |
| docs/research/README.md | 31 | `transcripts/` | Shorthand for a group folder. |
| docs/BUILD.md, docs/DEPLOY.md, tools/README.md 315, app/assets/README.md 4 | several | `engine/`, `ui/`, `analysis/`, `shell/`, `solo/`, `engine/assets.js`, `engine/selfcheck.js` | Relative to `app/`, which is where they are. Resolves. |
| THIRD_PARTY.md | 7, 13, 14, 15 | `docs/circuit/`, `src/junox/junox.js`, `voice.js`, `dco.js`, `chorus.js`, `juno60Envelope.js`, `bassdrum.ts`, `channel.ts`, `preset.ts`, `processor.ts`, `Cargo.toml` | Files in the upstream projects named beside them (CA-72, pendragon-andyh/junox, and others). Not in this repository. |
| THIRD_PARTY.md | 14 | `stems.json` | Shorthand. The file written is `<name>-stems.json` (`tools/separate.py` line 437). |
| RESEARCH.md | 18, 20, 80, 81 | `cdn.roland.com/...pdf`, `emusic-diy.org/...gif`, `cdn.inmusicbrands.com/...pdf` | External URLs written without `https://`. Not repository paths. |
| RESEARCH.md | 109 | `juno106_service_manual.pdf` | File in the external `fraej/youth106` repository. |
| docs/BUILD.md | 11, 21, 24, 35, 51, 53, 63, 67, 85 | `app-builder-lib/.../MacTargetHelper.js`, `/Applications/Recut.app`, `/opt/Recut`, `Info.plist`, `.icns`, `LICENSE.txt`, `SHA256SUMS.txt`, `resources/tools/`, `app-update.yml`, `scheme.json`, `out/` | Install locations or files inside the built package or electron-builder's own tree. `LICENSE.txt` is copied from `LICENSE` (`app/electron-builder.config.js` line 32); `SHA256SUMS.txt` is written by `.github/workflows/build.yml` line 149. |
| tools/README.md | 40, 42, 44 | `/opt/pw-browsers/...`, `/usr/bin/ffmpeg` | Machine paths. |
| tools/README.md, CLAUDE.md, app/README.md | 53, 40, 90 | `Sequencer.wav`, `host.wav`, `rr3.wav`, `v100.wav` | Function names and example file names, not files. |
| RESEARCH.md | 109 | (see above) | |
| README.md, ROADMAP.md, DEPLOY.md, memory.md | several | `/api/separate`, `/app/solo/303`, `/memory.md`, `/CLAUDE.md`, `/olde%20Havantechno%20dub%20studio/` | Served URLs. `/api/separate` is the rewrite in `vercel.json` line 11 to `/hosted/separate.json`, which exists. The others are site paths. |

### Table 2: old-path mentions outside `docs/archive/`, not describing the move

| File | Line | Text | Verdict |
|---|---|---|---|
| prd.md | 3 | "Anything not built yet lives in `future.md`." | **Stale.** The file is `docs/archive/future.md` and open items are in `ROADMAP.md`. |
| ROADMAP.md | 212 | "From `future.md`, `memory.md` and the plans" | Bare old name in a source note. Should read `docs/archive/future.md`. |
| ROADMAP.md | 215 | "Item 3 of `future.md` Open items" | Bare old name; the same line gives the right path. Minor. |
| docs/DEPLOY.md | 17 | "as of 10 December it names `memory.md`, `context.md`, `context history.md`, `future.md` ..." | Dated list is fine. The sentence after it is **stale** (see the notes below). |
| HISTORY.md | 41 | "Also written: ... `future.md` ..." (21 October entry) | Dated record. Fine. |
| ROADMAP.md | 3, 20 | "`future.md` (now `docs/archive/future.md`)"; "`context history.md` ... moved there" | Describe the move. Fine. |
| docs/archive/README.md, CLAUDE.md 19, HISTORY.md, ROADMAP.md 39, 60, 76, 100, 121, 178-183, 215-219 | several | `docs/archive/...` paths | Current paths. Fine. |
| memory.md | 3, 88 (first pass) | `context history.md` | Gone from the rewritten **Now** (second pass). |

Note: the archived file is `docs/archive/context-history.md` (hyphen). The brief, ROADMAP.md 20 and DEPLOY.md 17 write `context history.md` (space). The archive README and HISTORY.md use the hyphen. One spelling should be chosen.

### Table 3: check counts that disagree with today's run

Today's run (brief list, matched in `memory.md` **Now** line 21): selfcheck 504, analysis 26, browser 47, classics 174, drums 372, export 66, faces 2499, import-view 126, importer 20, panels 273, presets 1908, processors 92, rom909 12, sampled909 116, separate 25, shell-files 227, shell-separate 97, solo 245, step-view 102, synths 169, system-editor 123, views 182, widgets 157. Drums-score 86 pass, 19 fail (baseline).

| File | Line | Count given | Today | Dated or stale |
|---|---|---|---|---|
| README.md | 159 | `panels-check` 272 (the table of checks, present tense) | 273 | **Stale.** Fix to 273. |
| HISTORY.md | 168 | "every check exit 0 ... panels 272" (10 December, "as they left it on 10 December") | 273 | Dated, but it conflicts with the 10 December run recorded in `memory.md`. K1 to check which run it reports. |
| README.md | 156-166 | all other rows | match | Fine. |
| CLAUDE.md | 10, 11 | selfcheck 504, browser 47 | match | Fine. |
| memory.md | 21 | all 23 | match | Fine. |
| README.md | 170; CLAUDE.md 10; prd.md 36, 56 | archived studio "161 checks" | not in today's list | Not checked by me (archived studio's selfcheck was not run). Present tense in three places. Owner to confirm. |
| docs/research/README.md | 19 | "classics-check 110", "panels-check 116" (Patch Crew row, no date) | historic | Dated by content (11 November). The row has no date; add one. |
| ROADMAP.md | 40, 62, 130, 145, 170 | step-view 102, export 66, drums-score 86/19, rom909 12, U1 243 | match or dated | Fine. |
| HISTORY.md | 13, 39, 62, 83, 92, 94, 122, 150, 152, 154 | older counts (161, 337, 392, 448, 475, 233, 243, 272) | dated by section | Fine. |

### Notes for owners

- docs/DEPLOY.md, line 17 (K4): says `.vercelignore` does not name `ROADMAP.md`, `HISTORY.md` or `RESEARCH.md`. The file now names `/ROADMAP.md`, `/HISTORY.md`, `/RESEARCH.md`, `/memory.md`, `/prd.md`, `/CLAUDE.md`, `/README.md` and `/docs`, and no longer names `context.md`, `context history.md` or `future.md`. The sentence needs rewriting.
- prd.md, line 3 (coordinator): `future.md` to `docs/archive/future.md`, or `ROADMAP.md` for open items.
- ROADMAP.md, lines 212 and 215 (K3): add `docs/archive/`.
- README.md, line 159 (K4): panels-check 272 to 273.
- HISTORY.md, line 168 (K1): panels 272 against the 273 in `memory.md`. Confirm which run.
- Spelling of the archived file: `context-history.md` in the archive and in HISTORY.md, `context history.md` in ROADMAP.md 20 and DEPLOY.md 17. Pick one (coordinator).
- Not checked: `#anchors`, external URLs, and the content of the archived studio's checks (not run).

Nothing was fixed or edited. No git commands were run other than none.

Files read: README.md, ROADMAP.md, HISTORY.md, RESEARCH.md, CLAUDE.md, memory.md, prd.md, THIRD_PARTY.md, app/README.md, app/assets/README.md, app/assets/brand/README.md, docs/BUILD.md, docs/DEPLOY.md, docs/research/README.md, docs/archive/README.md, tools/README.md, plus `.vercelignore`, `vercel.json`, `app/electron-builder.config.js`, `.github/workflows/build.yml`, `tools/spice/303/`.
