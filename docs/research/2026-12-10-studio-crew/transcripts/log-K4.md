# K4 log (Desk team): README, app README, assets README, BUILD, DEPLOY, spec move

## 2026-12-10 02:34 EST (07:34 UTC): started
Read BRIEF.md, app/assets/brand/README.md, memory.md "Now", the Operator Crew coordinator log, the old README, app/README.md, docs/BUILD.md, docs/DEPLOY.md, package.json, electron-builder.config.js, build.yml, vercel.json, .vercelignore.

## 2026-12-10 02:38 EST (07:38 UTC): done
- Moved docs/superpowers/specs to docs/specs with git mv; removed the empty docs/superpowers.
- README.md rewritten (logo in a picture element, width 320; state of the sound; what works, each line with its file; run; import and separation; instruments; checks with the coordinator's counts of 10 December; layout; branches; builds; licence; credits). Roundtable table removed. Verified in code: settings tabs (audio, view, about; no theme or font options), HVT-303 filter tier switch (panels.js, classics.js), D 16 or 32 steps with ratchet, 106 chords up to six, serve.js prints "Stem separation: ...", Rob Roy set is 160 WAV plus TR909SET.TXT, clips not time-stretched (audiotrack.js).
- app/README.md rewritten short: dropped the dated status tables, the 2026-10-24 status and the stale THIRD_PARTY "none yet" lines; module map checked against the files on disk; core.js is not byte-identical to the archive (one added chord entry, m11f).
- app/assets/README.md: added brand/ and manifest.json.
- docs/BUILD.md: header, what was never run, workflow note that separate-check.js needs numpy and scipy and the runners install none, how the first run can start (default branch is not main), the dist files still carry the old name.
- docs/DEPLOY.md: states nothing is deployed and no project exists; .vercelignore does not name ROADMAP.md, HISTORY.md, RESEARCH.md; the 336 px overflow figure is out of date.
Not run: no check (documents only). Not verified: the macOS and Windows statements in BUILD.md (marked from memory in the file).
