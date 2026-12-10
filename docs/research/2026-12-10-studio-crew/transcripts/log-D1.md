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

## 2026-12-10 03:00 EST (08:00 UTC) to 2026-12-10 03:11 EST (08:11 UTC): the next piece, items 1 and 2 and the logo

The coordinator asked for items 1 (blank project) and 2 (the two import faults) and the logo first; items 3 to 5 (seed
measurement, sticky device heads and the window title, the Mac steps) wait for a later piece.

**Blank project.** `SongDoc.blank()` (songdoc.js): no tracks, one 8-bar section named "section 1" that plays nothing,
120 BPM, no swing, and the demo's delay and reverb returns. Why 120: it is the default tempo of most DAWs and drum
machines a user will know, so a new project starts where they expect it to (the demo is at 126). Why keep the returns: a
send knob on the first track added has somewhere to go. Why 8 bars: a loop long enough to write a phrase in, short enough
to hear it come round. The app (app.js) boots on it; New gives the same (it was U3's kick and bass at 126 BPM). The empty
System Editor shows a panel with three buttons: Import audio..., Add a machine (the + track menu), Open the demo song
(`App.openDemo`, which loads `Song.document()`, the Guidance recreation, after the usual replace question).
`Host.create()` with no doc still builds the demo, so the Node checks and tools/render.js are unaffected; a page that
drives the app and needs the demo opens `/app/?demo=1` (`?song=v2` still works). Checked:
- selfcheck section 18 (9 rows): blank shape, a Host on it, save, parse, load over the demo, add a machine, the
  sequencer schedules its 128 steps, play, pause, play and stop on the fake context.
- browser-check (blankChecks, 8 rows, measured): opens on 0 tracks, 1 section, 120 BPM; the three offers; Add a machine
  opens the menu; plays (transport at step 11 after 1.2 s, no error); Save downloads 417 bytes with 0 tracks; the saved
  file opens again; host.render of the empty project is 18.6 s of 2-channel silence, peak 0; Open the demo song loads 13
  tracks and 9 sections.
- Not my files: tools/views-check.js (New rows expect kick and bass; a tested patch sent to the coordinator) and
  tools/themes-browser-check.js (T1: needs ?demo=1).

**Import: the reference's whole length on the timeline.** importer.js `build()`: the section now runs to the bar after
the file's last sample (`ceil((duration - offset) / bar)`); before, it dropped a tail under 0.3 bar and then cut the
section at the last bar a read pattern played in. Measured in the real dialog in Chromium ('Analyse the mix' on
tools/out/e2e/song.wav, 33.08 s at 126 BPM): 18 bars (was 17); the reopened project loads the stored file. importer-check
21, exit 0 (a new row; the build row's 8 bars became 9 for its 8-bar file with a 0.5 s tail).

**Import: third-party lines as progress.** separation.js `parseLine`: a line that is neither HT-Demucs' percentage bar
nor one of tools/separate.py's own lines comes back `{quiet: true}`; it is kept in the tail used for error reports but
not sent as progress. selfcheck section 19 (2 rows); shell-separate-check 97, exit 0.

**Logo.** The text mark RECUT in the toolbar (app.js) and on the start screen (app/index.html line 48) is now the logo
drawn inline: the mark from app/assets/brand/recut-mark.svg in currentColor (the theme's --brand) and the lowercase
wordmark from recut-logo.svg stroked in var(--fg), one svg, role img, aria-label Recut; 18 px high in the toolbar, 44 px on
the start screen. browser-check row added; the phone row's wording now says "the logo".

### 2026-12-10 03:33 EST (08:33 UTC): checks before the hand-back

The final run-checks --fast (begun 03:11 EST, while E1's and W1's runs were going too) failed two selfcheck rows, both
mine, both fixed:
- section 19: separation.js gave " falling back to MDX-Net" with a leading space, because slice(12) kept the space after
  "separate.py:"; it now trims.
- 10c: the analysed kick folded from 9 bars, not 8. Its loop is 8 bars plus a 0.5 s tail, and the read now covers the
  whole file. The expectation is now 9, and the row's message says what it got.

Final runs:
- selfcheck OK 537, exit 0
- shell-separate-check OK 97, exit 0
- importer-check OK 21, exit 0
- browser-check RESULT PASS (56 checks), exit 0
- in run-checks, my other files passed: system-editor-check 123, import-view-check 126
- themes-browser-check OK 409, exit 0

Failures that are not mine:
- views-check, exit 1: the New-button group; the coordinator holds the patch.
- faces-check, exit 1: 58 definitions where 54 are expected; E1's four units, and E1 sent the coordinator the lines.
- drums-score, exit 1: PASS 100, FAIL 3, INFO 14 of 117 rows. Its baseline is now different from 86/19; that is W1's work.

E1's three requests on the channel (sidechain keySource and wireKeys in sequencer.js, reductionOf in host.js) are not
done. They are outside this paced piece and are left for the next one.
