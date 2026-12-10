# Memory

This file is **Now**: the state to read first when work resumes. It is rewritten as the project moves. What has been done, by date, is in `HISTORY.md`; what is to be done, in order, in `ROADMAP.md`; what is known and held, by subject, in `RESEARCH.md`. The earlier dumps that used to follow here are in `docs/archive/memory-dumps.md`, word for word.

## Now (updated 2026-12-10 02:41 EST (07:41 UTC))

**What this is.** **Recut** (called Havantechno until 27 November 2026; Havantechno stays as the maker's mark on the instrument panels and pages, and as the repository's name): a remixing DAW that takes a record apart and rebuilds it with its own instruments. Web app plus an Electron desktop shell, plain JavaScript with no build step, AGPL-3.0-or-later, for the owner and a few friends, not for sale. Repository `CarlosFranzetti/Havantechno`, **public** (read from GitHub on 10 December), default branch still an old `claude/` branch.

**Branches.** `main` holds work the coordinator has verified (tip `21cd2f1` on 10 December). `preview` holds work in progress, including agents' unfinished files in commits labelled WIP, and is well ahead of `main`. Production deploys from `main`, the preview from `preview`; nothing is deployed, because no Vercel project exists for this repository (the owner must create it).

**The round in progress: the Studio Crew** (`docs/research/2026-12-10-studio-crew/`: brief, channel, coordinator's log). It is run as teams, one lead per machine or feature. At work on 10 December:
- Engine (D1): C1's findings in the System Editor and import dialog, `e.next` for the 303's slides; then the audio engine on every platform.
- 303 and D engine (B3): the 303's slide into a rest, then the HVT-D's ladder against the simulated reference and the panel's waiting controls.
- Pages (G1): why the 303, D and 106 pages go silent after a few seconds where the 909 page does not.
- Import (M1): the grid and note extraction, measured against what `app/engine/importer.js` already does.
- Effects (E1): a worklet compressor with an external key, a true-peak limiter, plate and room reverbs, sidechain routing.
- 808 circuit (A2): `tools/spice/808/`; the TR-808 service notes cannot be fetched from this machine.
- Desk (K1 to K5): `HISTORY.md`, `RESEARCH.md`, `ROADMAP.md`, the README and the app's documents, a path audit.
The Operator Crew (8 December) has no report yet; it is written when D1 and B3 hand back.

**What exists and is checked.** The whole suite, run by the coordinator on 10 December on the `preview` tree, every check exit 0: selfcheck 504, analysis 26, browser 47, classics 174, drums 372, export 66, faces 2499, import-view 126, importer 20, panels 273, presets 1908, processors 92, rom909 12, sampled909 116, separate 25, shell-files 227, shell-separate 97, solo 245, step-view 102, synths 169, system-editor 123, views 182, widgets 157; `tools/drums-score.js` 86 pass, 19 fail (exit 1, its baseline). `tools/run-checks.sh` runs them (`RECUT_PYTHON=/root/.recut/venv/bin/python` for the separation check). What the app does is listed in `README.md`, each line with its file.

**Published pages (private to the owner), not republished since 27 November.** HVT-303 https://claude.ai/artifact/CK2Y94feFhT1N68CmY33Fh , HVT-D https://claude.ai/artifact/GGVMp2gh9LHXaVBTxhWa4T , HVT-106 https://claude.ai/artifact/XcP8dCgjCuCsgDJ7wXXqF4 , HVT-808 https://claude.ai/artifact/QMD7Xk4yr5MfZuTgnkjzXk , HVT-909 https://claude.ai/artifact/VjyMn1eweUDvBAz8vbBHyB ; the thirteen MP3s https://claude.ai/artifact/EfcxaAkxg99JMRa4WCJh18 ; Render Room https://claude.ai/artifact/D9a1XyaKNManzV714jEUzj . Each page is built with `node tools/solo-bundle.js app/solo/<name>.html --test --note "…"` and published from `tools/out/bundles/<name>/` (the `publish-pages` skill has the 909's extra options). They are republished after G1's fault is fixed and verified.

**Waiting on the owner** (the full list is at the end of `ROADMAP.md`): create the Vercel project (import the repository, framework Other, production branch `main`); set GitHub's default branch to `main`; start the first desktop build; the Guidance recording again; the TR-808 and TR-909 service notes again, the Minimoog Model D service manual, the Juno-106 owner's manual (or the manual hosts allowed in the environment); whether native code is acceptable for hosting AU and VST; make the repository private before any ROM image is committed; a run on a Mac; listening.

**Nobody has listened.** Every statement about sound in this repository is a measurement. No instrument has been compared with a real unit. The HVT-D's knob laws follow a modern recreation, not an original.

**Standing rules.**
- Commit messages name no model; trailers are `Co-Authored-By: Claude <noreply@anthropic.com>` and the session link. No force-push or history rewrite without permission. Commit and push after every verified piece; agents' unfinished files go in commits labelled WIP on `preview`.
- The coordinator verifies before committing: runs the checks itself and reads exit codes, looks at screenshots, and re-measures at least pitch and level for an instrument. Rulings given to agents are written into the coordinator's log at the time. Log times are read from the machine clock, never estimated.
- Agents: one owner per file; no commits; never git stash, checkout, restore, reset or clean in the shared tree; logs with Eastern Time and UTC; they talk on the round's channel with `tools/say.sh`.
- Nothing under someone else's copyright in the repository, the pages or the app (reference audio, manuals, brochures, schematics, firmware, model weights). The makers' manuals are linked from each machine's Info panel, not copied. The ROM images and the unlicensed sample pack stay in the git-ignored `local/` folder, and nothing from it enters a tracked path, until the owner says the repository is private. `app/assets/tr909-robroy/` is never modified. No maker's marks on panels. Original patterns and presets only. Nothing from Roland firmware.
- The owner's name, e-mail address and the project's name never go into a search query or a request to an outside service. A refusal (a host, a GitHub or Vercel action) is not worked around by another route.
- Research: every claim tagged as read, measured, search summary or memory; no invented sources.
- The other repository on this machine (AassMaster) is not touched.

**Lost and needed again.** The cloud machine has been replaced more than once and its scratch folders wiped: the Guidance recording and the Roland manuals must be uploaded again when work needs them. Scratch folders that exist today (outside the repository): `/tmp/claude-0/a4/` (the Model D reissue manual), `/tmp/claude-0/a8/` (the Juno-106 service notes inside a public clone), `/tmp/claude-0/a5/`, `/tmp/claude-0/a6/`.
