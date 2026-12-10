# Log D1 (Studio Crew, Engine lead)

Agent D1. Continues `../../2026-12-08-operator-crew/transcripts/log-D1.md` (the Operator Crew log, which ends on
8 December 20:20 EST; that file is a record and is not edited). Times are read from the machine clock. Nobody has listened
to anything and nothing has been compared with a real unit.

## 2026-12-08 20:21 to about 20:30 EST (01:21 to 01:30 UTC), before the usage limit: C1's findings

Written up on 10 December from the session's own record; the times of the single steps were not read separately.

- **Finding 4 (import-view.js, .css).** The stems step of the import dialog now opens with one line, `.iv-sepstate`, before
  any button: "Stem separation: ready (desktop app)." / "ready (on this computer, through the local server)." /
  "not set up. " + the reason the page's server gave (its reason already names `tools/setup-separation.sh`), or, with no
  such server, a sentence naming the desktop app, `node tools/serve.js` and `tools/setup-separation.sh`. The old
  "Separation on this computer is not set up: ..." paragraph is folded into it. Rows in `tools/import-view-check.js`
  (browser without a separator, Electron ready, local server ready, local server with the reason): 126, exit 0.
- **Finding 1 (system-editor.js).** A click on a step of a track the current section does not play used to do nothing
  (no variant) or make the section play variant A (whose fork then copied A's steps). It now gives the section an empty
  one-bar pattern and sets the clicked step, as one undo step, and the status line says "New pattern F for hat_closed in
  intro." An empty pattern no section plays (a fresh sampler's A) is reused; otherwise a free letter is taken that no
  section names. Rows in `tools/system-editor-check.js`; they fail on the 8 December file (measured: the first row
  fails with the fork's copied steps). C1's optional "Apply to all sections where this track is empty" button is not done.
- **Finding 2 (system-editor.js).** The editor is now three regions: the track list (`.se-tracks`, scrolls on its own),
  a bar (`.se-split`, role separator, focusable), and the device row docked at the bottom at 40 % of the height. Drag the
  bar, or ArrowUp/ArrowDown on it (5 % a press), between 15 % and 80 %; double-click puts it back at 40 %; the share is
  kept per browser in `hv.se.devh`. Measured in headless Chromium (`ui-c1.js` in my scratch folder, 15 of 15 pass): at
  1440x900 the device row is 330 px high (570 to 900), at 1280x800 290 px; with `bass` selected its row and the CUTOFF
  knob are on screen together after a wheel over the device row, and that wheel leaves the track list's scroll and the
  page's scroll at 0. Screenshots: `tools/out/e2e/ui-c1/` (git-ignored).
- **Finding 8 (system-editor.js).** A classic synth from **+ track** is named by its model: HVT-303, HVT-D, HVT-106
  (then HVT-303_2 ...), not tb303; the status says "Added track HVT-303 (bass line synth). ...". An instrument device with
  a hardware-style panel (`Panels.for`) has an **Open panel** button above it that calls
  `Windows.open(id, host, {view: 'panel'})`. Measured in Chromium: the button opens one window with the HVT-303 panel.
  Track names may hold a hyphen (host.js `ID_RE` and the parameter paths split on dots only; read).

`tools/system-editor-check.js`: 123, exit 0 (was 106).

## 2026-12-10 02:34 EST (07:34 UTC): resumed as Engine lead

Read the Studio Crew brief and B3's request of 8 December 20:26 on the old channel. Told G1 on the channel what the
pause fix in `sequencer.js` is (restoreOut) in case the silent pages are the same trap.

## 02:36 to 02:42 EST: B3's request, e.next on melody events (sequencer.js)

Done as B3 specified: every melody event carries `next`, the note of the step that plays after this note and its tie
(`len` steps on), or null when that step is a rest. New helpers `cellAt(tr, A)` (the scheduler's own lookup for sixteenth
A, after cond and prob) and `nextNote(...)`. It wraps with the variant and with steps/div variants on their own steps,
crosses into the next section (null when that section does not play the track), follows a looped section back to its
start, and at the song's end wraps to bar 0 only when playing live with loopAll (null in a render). Drum, note and chord
events carry no `next`. Selfcheck section 17, 10 rows (B3's three plus seven): `node app/engine/selfcheck.js` 514,
exit 0, 155 s on the shared machine; the schedule hashes against the 8 December engine are unchanged. Only
`classics.js` (B3) reads `next`, and no existing song has a tb303 track, so no existing render changes (by reading; not
rendered). Told B3 on the channel at 02:42.

## 2026-12-10 02:48 EST (07:48 UTC): the suite, then hand-back

`RECUT_PYTHON=/root/.recut/venv/bin/python tools/run-checks.sh --fast` (exit 1): every check exit 0 (selfcheck 514,
system-editor 123, import-view 126, synths 169, classics 186, the rest as printed) except three. drums-score exits 1 at its
baseline (86 pass, 19 fail). panels-check fails "without the engine rows there are no mixer on/off rockers and no main or
A-440 switch" (panels.js and classics.js, P2 and B3's, the HVT-D rows in flight). views-check fails "three tabs: Audio,
View, About" in the Settings view (not my file; it passed at 182 on 8 December after my changes). Neither is in a file of
mine; reported, not fixed. browser-check, export-check and importer-check are skipped by --fast.
