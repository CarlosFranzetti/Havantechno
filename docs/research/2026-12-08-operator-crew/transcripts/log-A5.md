# log-A5 (Sonnet, Operator Crew wave 2). Times: ET (UTC).

- 19:53 ET (00:53 UTC): read BRIEF.md, A3's document, THIRD_PARTY.md, the `modeld` block of classics-processor.js and classics.js, the channel.
- 19:54 to 19:56: cloned (outside the repo, /tmp/claude-0/a5/) MoogLadders, sst-filters, ca-72, Faug, openmini, minimoog.js, faustlibraries, kocmoc-rack-modules, MoogFilter, VAMoogFilterOS; read licence files and headers. `vital-audio/vital` clone failed (name wrong; not pursued).
- 19:56: WebFetch and curl to dafx.de, ccrma.stanford.edu, aaltodoc.aalto.fi, arxiv.org, allaboutcircuits.com failed (host not allowed / proxy 403); Firecrawl out of credits. Papers cited from search summaries only.
- 19:57: posted first findings to the channel (CA-72 licence and docs, MoogLadders licences, network limits).
- 19:57 to 20:00: read CA-72 docs/circuit board1 to board4, numerics, decisions R14 and R71, calibration README, light.rs ladder; wrote transcripts/A5-D-emulations.md.
- 20:01: fixed two line references in the document.
- No repository file other than my two transcripts was touched; no commits.
- tools/run-checks.sh started once at ~20:00 ET; result recorded below.
- 20:1x ET: run-checks once: all exit 0 except tools/synths-check.js (FAILED 1 of 169) and tools/views-check.js (1 failed, 181 passed), both files I do not own, not investigated; drums-score exit 1 at its baseline (86 pass, 19 fail). Tree is shared and moving, so these may not be caused by anything of mine (I changed no code).
