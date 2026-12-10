---
name: checks
description: Run every check of this repository and report each count and exit code. Use before committing verified work, after an agent hands back, and whenever asked whether the checks pass.
---

# Run the checks

This repository has no test runner: each check is a Node script that prints `OK: N checks passed` and exits 0.

1. From the repository root run `tools/run-checks.sh` (add `--fast` to leave out the three checks that start headless Chromium: browser-check, export-check, importer-check). Give it up to 10 minutes.
2. For the separator's check, set `RECUT_PYTHON` to a Python that has numpy and scipy (and Demucs for `--full`): `RECUT_PYTHON=/path/to/python tools/run-checks.sh`.
3. Report every line: the exit code, the check, the count. Do not summarise a failure away: for a non-zero exit, run that check alone and quote its failing rows.
4. `tools/drums-score.js` exits 1 at its baseline (86 pass, 19 fail). Report its numbers; a change in either number is a finding.
5. Never run `tools/fit-check.js` unless asked: it is unfinished and starts a render job of about 4 GB.

Rules that go with it (CLAUDE.md, memory.md): run checks directly and read the exit code (a pipe to `tail` hides it); a count that changed is stated with the reason; nothing is called verified until the coordinator has run it.
