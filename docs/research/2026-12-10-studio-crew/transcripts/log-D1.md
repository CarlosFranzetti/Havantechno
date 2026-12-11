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
wordmark from recut-logo.svg stroked in var(--fg), one svg, role img, aria-label ReCut; 18 px high in the toolbar, 44 px on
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

## 2026-12-10 10:41 EST (15:41 UTC) to 2026-12-10 10:48 EST (15:48 UTC): the kick fault in Importer.onsets

Resumed after the usage stop. `node --check` passed on every file I own; no half-written edits were found.

**Reproduced first, on real material** (read-only, outside the repository; numbers only). Each mix or drums stem was
split into its 0-150 Hz band with Analysis.dsp.band, order 4, then read with Importer.steps on the engine's own grid
(bpm, offset and bars from S1's s1stems.json). The old importer.js gave:
- Modus mix: 0 cells in 242 bars.
- Guidance mix: 819 cells, 3.92 a bar. These equal S1's "engine" figures (0 and 713 + 106).
- Modus drums stem: 1 cell in 243 bars.
- Guidance drums stem: 3.96 a bar.

**Cause** (measured on S1's 30 s kick-band array):
- The flux maximum is on the file's first frame (666) and its last frame (757). The 99th percentile frame is 15 and
  the median 2.3.
- A frame that holds the start or end of the audio sees a cut edge against the zeros past it, and that edge spreads
  over every bin of the log-magnitude flux.
- The floor is 0.08 of the largest frame, so it let 2 frames through.
- S1's own note fits this: a 200 ms fade-in still gave 0 hits, because the end edge was still there.
- Kicks in a low band rise softly, so their flux is small next to an edge. In a band with snares or hats, a hit's
  flux is large and the edge does not dominate, which is why snare and hats read well.

**Fix** (importer.js `onsets`):
- The floor's reference is the largest frame away from the two ends (the first and last 3 frames).
- It is also capped at 4 times the 98th percentile frame, so a single outlier inside the file cannot set it either; a
  40 ms dropout to digital silence makes the same edges.
- Why the 98th percentile: with a hit on every beat, hits fill about 3 % of the frames, so the 98th percentile is an
  ordinary hit, and the cap bites only on a frame over 4 of them. A median-based floor would sit in the noise on sparse
  material.
- The end frames still count as candidates.
- `patternConfidence` now scales p by hits (or notes) per bar when there are fewer than one a bar. One hit in 8 bars
  gives p 0.11, "low"; it was 0.9, "high".

**After the fix**, the same inputs give:

| input | before | after | S1's own onsets |
|---|---|---|---|
| Modus mix | 0 a bar | 7.24 a bar (1753 cells, 2 bars silent) | 7.65 a bar |
| Guidance mix | 3.92 a bar | 5.56 a bar | 7.86 a bar |
| Modus drums stem | 1 cell | 5.31 a bar (4 bars silent) | 7.48 a bar |
| Guidance drums stem | 3.96 a bar | 3.96 a bar, unchanged | 6.31 a bar |

- On the Guidance drums stem the floor was never the limit there. The remaining gap (recall 0.62 by S1) is
  not explained yet.
- I could not give recall and precision against S1's onsets: S1's comparison JSON holds counts, not onset times. I
  have asked S1 for the lists.
- Hats on the Modus drums stem read 7.38 a bar before and after (S1's own count is 3.67), so they are not this
  threshold.

**Synthetic reproduction** (importer-check rows; synthetic audio only). The material is a mix cut from inside a
track, then its band from Analysis.dsp.band: a kick on every beat, a saw bass changing note every eighth, a clap and
hats. Six rows; all fail on the old importer.js (0 of 32 beats each; one hit read "high", p 0.9) and pass on the new:

| case | before | after | threshold |
|---|---|---|---|
| kick 1, bass 0.3 | 0 of 32 | 31 of 32 | at least 30 |
| kick 1, bass 0.6 | 0 of 32 | 31 of 32 | at least 30 |
| kick 0.6, bass 0.6 | 0 of 32 | 26 of 32 | at least 24 |
| kick with a 0.5 s tail, bass 0.6 | 0 of 32 | 29 of 32 | at least 26 |
| 40 ms dropout inside | 0 of 32 | 31 of 32 | at least 30 |

- A variant without the cap (ends excluded only) reads 0 of 32 on the dropout row.
- The bass notes in the band read as hits too (30 to 44 off-beat cells): a band split cannot keep a bass out of the
  kick band.

Nobody has listened to any of this.

**Coordinator's item 2, the import mute:** the document has no saved mute (host.js persists every track parameter but
.mute; SongDoc tracks have no mute field). I posted a proposal on the channel and wait for the coordinator's word
before writing it.

### 10:51 EST (15:51 UTC): checks

- selfcheck: OK 537, exit 0
- importer-check: OK 27, exit 0
- import-view-check: OK 126, exit 0
- views-check: OK 188, exit 0
- browser-check: RESULT PASS (56 checks), exit 0
- analysis-check: OK 26, exit 0

All were run niced while a separation job was running.

## to 2026-12-10 11:02 EST (16:02 UTC): ruling 11, the saved mute

What changed:
- **songdoc.js**
  - `ed.setMuted(track, b)`: one undo step; refused, with no undo entry, when nothing changes.
  - load and serialize keep `muted` only when it is true. A file without the field reads and saves as before.
- **song.js**: `Song.build` mutes a track whose document carries `muted: true`, after the addTrack loop. Only that
  loop was touched.
- **host.js**
  - `structKey` ignores `muted`, so a change to it does not rebuild the engine.
  - `syncSavedMutes` runs after a commit or a rebuild. When an edit, undo or redo changes a saved mute, the track
    follows; a session mute on another track is left alone.
  - `userMute` sits behind `host.mute` and the `.mute` parameter path. Unmuting a track that carries the saved mute
    clears it (setMuted, one undo step). Muting stays session-only.
  - `analyze`: with stems on the timeline and instrument tracks built, the built tracks get `muted: true`, and
    `analysis.mutedTracks` gives the count.
- **import-view.js**
  - The import toast says how many instrument tracks are muted in the song and that M on one plays it (and unmutes it
    in the saved song).
  - The "Also build instrument tracks" box now says they come in muted.
- **system-editor.js**: only `doMute`. It toggles what the Host has (`host.getParam`), not the row's own flag.
  - The buildRow line, so the M button shows pressed for a saved-muted track, is asked of E1 and not done.
- **The manual**
  - guide.md: the M and S sentence and the import box's quoted label (it must match the dialog).
  - tutorial.md: Route B step 3.

Checks:
- selfcheck section 20 adds 12 rows: no field in the demo; true survives and false is dropped; Song.build starts it
  muted; the Host starts it muted; a session mute leaves no field; M clears the field in one undo step; undo and redo;
  a render keeps it; an import with stems mutes the instrument tracks and not the lanes; the saved project keeps it;
  without stems nothing is muted.
- selfcheck OK 549, exit 0; importer-check 27, exit 0; import-view-check 126, exit 0; views-check 188, exit 0;
  export-check 66, exit 0; system-editor-check 142, exit 0; browser-check PASS 56, exit 0.

Not measured: the loudness of a real stems export after the change. The render row shows the instrument tracks are
muted in the export's engine; nobody has listened.

## 2026-12-10 11:30 EST (16:30 UTC): step 2, first piece (M1's readers in the import) and the owed stems export

How I know: each figure below comes from a run named beside it; nobody has listened to any of it, and nothing has been
compared with a real unit.

The stems export as it plays (owed from the saved-mute piece). S1's tools/import-run.js could not take the stems:
Playwright refuses a transfer over 50 MB (the WAV stems are 137 MB, FLAC 95 MB), Opus at 31 MB timed out setFiles at
30 s twice, and its 'all' export calls h.mute(name, false) on every track, which clears the saved mute. I did not change
it (said on the channel). I used my own driver outside the repo: serve a shadow root, fetch the Guidance recording and
its four stems in the page, Project.importTrack with place 'both', export bars 32-48 as 'mix', tail 0, no mute touched.
- exportAudio: -10.21 LUFS, peak -0.33 dBFS, 0 clipped samples; 6 instrument tracks came in saved-muted.
- tools/score.py on the export: integrated -10.213 LUFS, sample peak -0.329 dBFS, true peak -0.306 dBTP.
  The recording itself over the same bars: -10.210 LUFS, -0.355 dBFS, -0.323 dBTP.
- Before the saved mute the same export read -9.09 LUFS and clipped (+0.55 dBTP).

The M button walk-through (same driver, after the stems import): before my fix, undo left the button showing unmuted
while the engine and document were muted. Fix: onMuteParam beside syncMS in app/ui/system-editor.js (lent for this),
listening to 'param' events with source 'document'. After: import pressed/live/saved true/true/true; one press
false/false/false; Ctrl+Z true/true/true.

M1's readers wired into Importer.build (app/engine/importer.js), on the importer's own grid, swing 0; grid.js not used
yet (M1 answered at 11:28 EST; that is the next piece):
- a part judged poly (juno, or monoPoly 'poly') is read by Analysis.chords.read; method 'chords', one unverified line.
- a mono line is read by Analysis.pitch.notes (same notes as Importer.notes, slides and accents checked); reader
  'Analysis.pitch'.
- if a reader is missing or throws, the present reading is kept, with an unverified line.
On the real stems (no truth exists): bass notes identical; slides Guidance 508 -> 264, Modus 427 -> 139; accents rise
(222 -> 315, 145 -> 202). Chords on the 'other' stems: 751 chords on each song, about 6 notes a chord, likely an
over-reading; kept with its unverified line. M1's untested guess for such a stem is {maxNotes 4, noteFloor 0.2,
hiHz 1500}; not applied.
- app/index.html loads grid, drumsteps, pitch, chords, patterns after analysis/report.js; app/CONTRACT.md lists them.
- tools/importer-check.js: two rows on synthetic audio: four saw chords read 8 of 8 exact as chords; a mono line goes
  through Analysis.pitch with 7 notes against 7.

Checks (niced, run directly): selfcheck OK 549 exit 0; importer-check 29 exit 0; import-view-check 126 exit 0;
analysis-check 26 exit 0; transcribe-check 64 exit 0; shell-files-check 227 exit 0; system-editor-check 142 exit 0;
views-check 188 exit 0; export-check 66 exit 0; browser-check PASS 56 exit 0.

## 2026-12-10 11:53 EST (16:53 UTC): step 2, second piece (M1's grid in the import; import-run.js lent)

How I know: each figure comes from a run named beside it. Nobody has listened to any of it.

Grid, by M1's four rules (channel 11:28 EST, ruled by the coordinator):
- app/engine/importer.js: Importer.withGrid(tempo, gridRead) applies the rules. The grid's bpm and beat phase only when
  beatKnown; swing only under 0.85 with no 'swing:' warning in why; bar 1 (offset) only when downbeatKnown. Otherwise the
  Importer's bar 1 stays, moved to the grid's nearest beat. Reasons go into the unverified list.
- app/engine/host.js (analyze, not E1's places): Analysis.grid.read on the drums stem, or the lone mix, with the bass stem
  for bar 1; never on bass or other. analysis.bpm records swing, beatKnown, downbeatKnown, barOneSettled, the Importer's
  own reading and the grid's. A fresh import sets doc.swing only when the swing is used. When bar 1 is not settled the
  report's unverified list says so, and that ReCut has no control yet that moves bar 1.
- app/ui/import-view.js: the finishing message says the same in one sentence. No check row covers that sentence.
- Finding: no control in the app shifts the song's first bar by a beat. The engine can (the stems' clip offset,
  host.setReferenceParam('offset')), but no page offers it. None built.
- tools/importer-check.js, five rows on synthetic drums and bass stems:
  - bar 1 settled is used: 0.4984 s against the true 0.4975 s;
  - bar 1 not settled keeps the Importer's bar 1 and says why;
  - a full shuffle (grid swing 1.0) is refused;
  - a swing of 0.4 is used;
  - a grid that has not placed the beat changes nothing.
  34 checks, exit 0.

Guidance stems through tools/import-run.js (--stems, --export 32:48), exit 0, 18 of 18 checks:
- tempo 127.972 BPM: Importer and grid agree (S1's reading 127.969); grid beatKnown true; bar 1 not settled (bass pitch
  changes 141,141,72,142 by beat); the Importer's offset 0.0286 s was kept; swing 0 (M1 measured 0.53-0.69 before
  M1's fix).
- export as it plays: score.py -10.213 LUFS, true peak -0.306 dBTP, 0 clipped. The recording reads -10.210 LUFS.
  Exports: audio lanes only -10.21 LUFS; instruments only -14.02 LUFS, peak +0.40 dBFS, clipped.
- The saved mutes stayed as they were after each of the three exports.
Modus not rerun.

tools/import-run.js (lent by the coordinator; S1 has finished). Options and exit codes unchanged.
- The 'all' export touches no mute. The other two put the session mutes and the saved mutes back.
- Three new checks: in 'all' the saved-muted tracks stay muted; for each export, the saved mutes are as before afterwards.
- Files and stems go to the tool's own Chromium by path (CDP DOM.setFileInputFiles). If that fails, Playwright copies
  them; over 50 MB the run stops with exit 2 and a message naming the limit.
- Runs:
  - a 17 s synthetic song: exit 0, 18 of 18;
  - a 6-minute synthetic song with 68 MB of stems: exit 0, 11 of 11, handed by path;
  - Guidance (550 MB of stems): exit 0, as above.

Checks:
- importer-check 34, import-view-check 126, analysis-check 26, transcribe-check 88, shell-files-check 227,
  views-check 188, system-editor-check 142, export-check 66: all exit 0. browser-check PASS 56, exit 0.
- selfcheck FAILED 7 of 549, exit 1. All 7 are the device and master-unit count rows E1 listed at 11:45 EST for the
  7th master unit 'tp' (lines 166, 449, 453, 565, 634 and the sampler '52 devices' row). None is in my rows.

## 2026-12-10 12:08 EST (17:08 UTC): ruling 16, moving bar 1 by a beat

How I know: from the checks and the headless Chromium run named below. Nobody has listened to any of it.

- app/engine/host.js: host.shiftBarOne(+1 | -1), one undo step, saved with the song.
  - The reference offset and every clip on the import's audio tracks (analysis.stems[].track, analysis.extra[].track)
    move by one beat. A clip's start in the recording is kept as offset minus bar times bar length. Past the file
    start, the clip moves later in the bar (fractional bar, offset 0).
  - Instrument tracks the import built rotate by 4 sixteenths, wrapping within each variant. This happens only when
    their steps match a fingerprint (cellsKey) taken at the import and after each shift. A track edited since, or from
    an earlier import, is left alone and named in the result.
  - analysis.bpm.offset follows the shift; analysis.barShift counts the beats.
  - With no reference and no imported audio it refuses.
- app/ui/import-view.js and import-view.css: two buttons on the REFERENCE row, "‹ beat" and "beat ›", aria-labelled,
  with a status line (role status). The "bar 1 is not settled" sentence in the report and the finishing message now
  points at them.
- Headless Chromium: the buttons show at 44x28 px. Enter on the focused button moves the offset 0.5 -> 1 s.
  Control+Z puts it back. Space on a focused button starts the transport instead (the app's play key), so Space does
  not press it.
- Checks:
  - selfcheck section 21 (9 rows): +1 then -1 is deep-equal; undo; past the file start; save and reopen; an edited
    track left alone.
  - import-view-check, 5 rows on the real Host through the System Editor: two labelled buttons; one press = one
    beat and one undo step; save and parse; undo; earlier then later.
- Manual: guide.md import section (one paragraph) and tutorial Route B step 1 (one sentence).
- selfcheck OK 558 exit 0; importer-check 34 exit 0; import-view-check 131 exit 0; views-check 188 exit 0;
  system-editor-check 145 exit 0; browser-check PASS 56 exit 0.
- Instrument level, not changed: an imported instrument track gets a fixed gain 0.8 (Importer.trackFor). Its level then
  comes from its instrument's preset and the read velocities; nothing measures it against its stem. host.matchLevel
  sets the reference's gain to the song's loudness; it never sets a track. Imported projects start with the master
  effects off, so nothing limits the peak.

## 2026-12-10 12:27 EST (17:27 UTC): M1's sections and held-mode chords in the import

How I know: from the checks and the runs named below. Nobody has listened to any of it.

Sections:
- app/analysis/sections.js is loaded after grid.js (index.html); CONTRACT.md lists it. shell-files-check 227, exit 0.
- host.analyze runs Analysis.sections.read on the mix with the stems, on the import's grid. project.js passes the file
  as o.mix (its import part, mine).
- Importer.sectionsFrom applies M1's rules:
  - keep boundaries at 0.5 or more on the 4-bar grid;
  - when there is more than one boundary per 12 bars, keep only 0.7 or more;
  - a flat reading stays one section.
- Importer.build makes one section per span, named by M1's name or label.
- Each track's pattern is cut per span, and the spans of one letter (A, A2) are folded together. If the fold is no
  longer than the shortest of those spans, they share one variant. Otherwise each span keeps its own bars in a variant
  named by its label, so a section never plays another section's bars.
- A track with nothing in a span is left out of that section's play.
- A stem played back whole (no recreation) plays in the first section only.
- The audio lanes stay one clip. The report's unverified list gives the kept boundaries with their confidence, the ones
  left out, and says they are a first guess.
- Rows:
  - importer-check: a made song gets boundaries at bars 9, 17 and 25; the break leaves the kick out; A and A2 share a
    variant; a flat loop stays one section; a crowded reading keeps 0.7 or more.
  - selfcheck section 21: an import with several sections, shifted one beat and back, is deep-equal.

Guidance through tools/import-run.js (--stems, --export 32:48): exit 0, 18 of 18 checks; import 156.6 s.
- Boundaries kept (bar numbers from 1): 57 (0.68), 65 (1), 97 (0.99), 129 (0.54), 145 (1), 153 (1), 161 (1), 193 (1).
- Left out: 49 (0.37, under 0.5) and 186 (0.99, off the 4-bar grid). M1's ten, counted from 0, were 48, 56, 64, 96,
  128, 144, 152, 160, 185, 192: the same ten.
- Sections: A 1-56, C 57-64, D 65-96, D2 97-128, E 129-144, F 145-152, G 153-160, D3 161-192, H 193-209.
- The bass, other and vocals tracks keep separate variants for D, D2 and D3: their bars did not fold to one loop.
- 'other' and 'vocals' did not read as chords in held mode (2.63 and 3.76 changes a bar) and were kept as lines.
- Exports: as it plays -10.21 LUFS, peak -0.33 dBFS, no clipping; instruments alone -15.43 LUFS, peak -1.3 dBFS,
  no clipping. The level match of ruling 17 is not built yet; the export no longer clips because the patterns changed.

Chords:
- A stem is read with {held: true}. When stats.chordLike is false, the part keeps the line reading (Importer.notes)
  with an unverified line. A band of the mix keeps the onset reading.
- Rows: held one a bar, 6 of 8 exact (two A minor chords read as 60,64); twice a bar, not chord-like, kept as a line;
  a band, 16 of 16 by onsets.
- 751: no cap. The onset reading found 860 onsets on Guidance's other stem and 1046 on Modus's. Off the grid:
  86 and 254. On a step already taken: 22 and 41. That leaves 752 and 751 changes; one Guidance change was too short.
  The equal counts are a coincidence.

Checks:
- selfcheck 561, importer-check 40, import-view-check 131, analysis-check 26, transcribe-check 89,
  shell-files-check 227, views-check 188, export-check 66, system-editor-check 145: all exit 0.
- browser-check PASS 56, exit 0.

## 2026-12-10 13:08 EST (18:08 UTC) - resumed after the usage limit; rulings 17 and 18, left-out reasons

- The coordinator's 13:01 note: selfcheck failed 1 of 565. It was my own half-made ruling 18 row, not one of E1's count
  pins. The row turned on the master's tp stage and read its latency. On the fake context there is no worklet, so the
  inner true-peak unit is the fallback with latency 0 (processors.js), and the row saw 0 samples. The row now stubs
  the stage's latency at 95 samples while on (0 while off) and says so in its text.
- Ruling 18 is in host.js:
  - `tpDelay()` = `seq.master.get('tp').latency / ctx.sampleRate` (0 when off or absent). The names were checked
    against processors.js (`p.name = 'tp'`, the latency getter) and sequencer.js (`master.get`).
  - `startRef` adds it to the old source's fade-out time and to the new source's start.
  - `stopRef` fades at once (now), so it is unchanged.
- Left-out reasons: `Importer.sectionsFrom(r, bars, {downbeatKnown})` gives each left-out boundary a `why`:
  - "under 0.5" or "under 0.7 (a crowded reading)";
  - "not on the 4-bar grid", with "(bar 1 is not settled, so the grid itself may be a beat or a bar off)" when
    downbeatKnown is false.
  host.analyze passes `tp.downbeatKnown` from Importer.withGrid. One importer-check row: 41, exit 0.
- Ruling 17 (matchTrackLevels in host.js) was written before the stop. In Node there is no OfflineAudioContext, so it
  gives the skip line. It has not yet run on Guidance.

## 2026-12-10 19:27 EST (00:27 UTC): a new D1 takes over; the separator on a fresh container; ruling 17 seen in a browser (no stems)

A new agent, working from this log, the channel, the brief and the coordinator's log (rulings 17, 18, 20); the earlier
D1 cannot be resumed. How I know: each figure comes from the run named beside it. Nobody has listened to any of it, and
there is no ground truth for the two recordings (named only Guidance and Modus; they and everything cut from them stay
under the git-ignored local/).

The separator did not work here, and the import said nothing was wrong until its last lines:
- Run: `node tools/import-run.js --file local/guidance.mp3 --mode stems --out local/runs/guidance-sep --root
  local/serve-root --export 32:48` (the dialog's own "Separate into stems"). Exit 1, 17 of 20: no stem lanes.
  The dialog's separate stage read "done" after 17 s and the import went on with the mix.
- Cause (read in the installed package, `demucs/hf.py` and `pretrained.py`): this container's demucs is 4.1.0, which
  takes `<signature>.safetensors` from the Hugging Face Hub into the Hub's cache. tools/separate.py loaded the model,
  then looked for the weight file only under torch hub's `checkpoints/` to record its hash, did not find it and exited 1.
- Change, tools/separate.py: `demucs_weight_files()` looks in both caches (no torch or demucs import); the sidecar's
  `weights` and `--check`'s `htdemucsCached` use it. `--check` now says `htdemucsCached: true` here.
- Not changed: the dialog shows a failed separation as a finished stage ("done") and falls back to the mix; the only
  word of it is the first line of the report's unverified list. That is import-view.js and project.js; noted, not touched.
- Guidance separated once, from the WAV the dialog had uploaded: `python tools/separate.py <upload>.wav --out
  local/stems/guidance --model htdemucs`. 32 min 0 s wall, 44 min CPU, on four cores shared with two other agents
  (load average about 10); residual -39.2 dB against the mix. ffmpeg's decode of the recording and Chromium's are the
  same samples (largest difference 4e-6, lag 0), so Modus is separated from the MP3 directly.

tools/import-run.js (mine):
- A second run into the same --out waited for ever: the saved project has the same name as the last run's, and the
  harness told a new file by its name. It now goes by modification time. (I stopped that run by hand; its processes
  are gone.)
- New level rows (default on, `--no-levels` skips): when the import matched levels (analysis.levels), each matched
  track is exported alone, in the reopened project, over the bars the match used and must read within 1 LU of its own
  audio less the common trim; a clamped match is listed, not failed. With --export, the instruments export must not
  clip. `report.levels` holds the rows.

Ruling 17 in a browser, first on Guidance WITHOUT stems (the run above, then `--mode mix` into local/runs/guidance-mix):
- It runs. 9.6 s for three tracks (two 8-bar renders each), about 1.6 s a render.
- What it gave, before any change of mine (gain from the fixed 0.8; LUFS over the 8 bars it chose):
  - kick: +5.61 dB (gain 1.5261), bars 192-199; band -10.86, track before -16.47, after -10.86.
  - snare: written +12 dB (gain 3.1849), bars 57-64; band -16.87, track before -28.17, after -20.21: 3.3 LU short.
  - hats: +1.14 dB (gain 0.9122), bars 97-104; band -22.76, before -23.9, after -22.76.
- Two faults:
  1. A track's level stops at 2 (the channel strip's fader, processors.js `gain: {min: 0, max: 2}`), so a written gain of
     3.18 plays as 2. The match allowed +12 dB, wrote a number the engine does not play, and did not say the snare stayed
     3.3 LU under its band. Now the match is clamped at what the fader gives (+7.96 dB from 0.8), `clamped` carries
     the gain it wanted, and the report line says how far under its audio the track stays.
  2. The three matched tracks together clipped: instruments export of bars 33-48, peak +1.32 dBFS, 22 clipped samples
     (ruling 17 says the sum must not clip). A record's stems sum to a limited master; rebuilt tracks at the same
     loudness have their peaks, and an import's master has nothing on. Now the built tracks are rendered together once
     over the whole song and, when the sample peak is over -1 dBFS, all are lowered by the same amount, and the report
     says so (analysis.levelTrim). I first tried the 8 loudest bars by the stems' energy: trimmed on bars 76-83, and
     bars 33-48 still clipped (+0.15 dBFS), so it is the whole song.
- After (the saved project of the second `--mode mix` run; that run is the one I stopped, so it has no report.json):
  kick gain 1.0922, snare 1.4314 (clamped: wanted +11.3 dB), hats 0.6528; together over the whole song they peaked at
  +1.91 dBFS, so all came down 2.91 dB. The whole-song render took 54.3 s of the 66.3 s the level match took, on the
  loaded machine. That cost is to be measured again on the stems run and on a quiet machine.
- In the no-stems case the kick's "own audio" is everything under 150 Hz in the mix, bass included, so the kick is
  matched to kick plus bass. Not changed: that is what a band is.

Ruling 20, second half (M1 posted the score table and the call at 19:13 EST):
- app/engine/importer.js: `Importer.build(analysis, {whole: {drums: the whole stem}})` reads the stem once with
  `Analysis.drumSteps.read(buf, {bpm, offset, swing}, {bars, fromBarOne: true})` and `bandTracks`; the kick, snare and
  hats tracks take those cells. `DRUM_READER = {kick, snare, hats}` holds the choice voice by voice, with M1's F figures
  in its comment (all three go to drumSteps). Importer.steps still reads each band: its count is kept beside the new one
  (`pattern.stats.importer`), its onGrid still feeds the pattern's confidence, and it is the pattern when there is no
  drums stem, a voice is switched off, or the reader throws. `pattern.reader` names the reader; build returns `notes`,
  one line per drums stem with the counts per piece, which host.analyze puts in the report's unverified list.
- app/engine/host.js: analyze hands the drums stem over whole (not a lone mix: M1's figures say nothing is gained on
  bands of a full mix); applyRecreation reads a drums band again the same way.
- tools/importer-check.js, six rows: the readers and the report line; the tracks hold what the reader read and the kick
  is the kick played; Importer.steps' count kept beside; no whole stem, Importer.steps; the reader made to fail, the
  fallback and the reason; a band without its bandKey. 47, exit 0. The rows test the wiring. On this check's made-up
  kit drumSteps reads the kick 32 of 32 but the snare 15 on steps 0, 4, 8 and the hats 48: told to M1.

## 2026-12-10 23:21 EST (04:21 UTC): ruling 17 with stems, ruling 21, the final runs, the closing checks

Written after the usage limit stopped me at about 22:30 EST; the work below was done between 19:27 and 20:25 EST, and
the two final runs and the checks at 23:05 to 23:30 EST on a quiet machine. Nothing was half-written in code at the stop.
How I know: each figure comes from the run named beside it. Nobody has listened to any of it; there is no ground truth for
either recording.

Commands (the same for every stems run; outputs under local/runs/, git-ignored):
- `node tools/import-run.js --file local/guidance.mp3 --mode stems --stems local/stems/guidance --out
  local/runs/guidance-stems --root local/serve-root --export 32:48`, and the same with modus.
- Stems: local/stems/guidance/ and local/stems/modus/ (told to M1). Modus separated in 19 min 53 s wall, 45 min CPU,
  residual -36.2 dB against the mix.

Ruling 17 on Guidance WITH stems, what the first run showed (25 of 25, exit 0, before the changes below):
- The snare track was held against bars 1-8 of its band, where the track plays nothing (its 273 steps begin in bar 38;
  the band's loudest bars are the kick's knock). It read -65.97 LUFS and the match asked for +47.5 dB.
  Fix: the 8 bars are chosen among the bars the track itself has a step in (barsPlayed); a render under -60 LUFS counts
  as silent.
- The six matched tracks together peaked at +5.17 dBFS over the whole song.
- Each level render built every track and every audio lane and muted them: a muted track still plays all its voices.
  Fix: the other tracks are left out of the render (kept and muted only when a track ducks another). The six per-track
  matches went from about 44 s to about 13 s.
- Two of six tracks on each song want more than the fader gives (Guidance snare +14.74 dB, Modus kick +12.82 dB; a
  default bd909 or perc at gain 2 is still under a mastered record's drum). Clamping only that track left it 5 to 7 LU
  under the others. Fix: every track comes down by what the neediest lacks (at most 4.04 dB, since a want over +12 dB
  is not followed), so the built tracks keep their stems' balance; analysis.levelTrim.balanceDb, heldBy.
- So an import's built tracks end UNDER their stems by one common amount: the balance trim plus the peak trim
  (levelTrim.totalDb). "Within 1 LU of its stem" holds only less that amount. This is the ruling's two sentences
  pulling against each other, and it is the coordinator's to rule: see "not sure" below.

Final runs, quiet machine (load average under 2.5), both exit 0, 25 of 25:
- Guidance: 127.972 BPM, 209 bars, 9 sections, bar 1 not settled, swing 0. Import 241.6 s; level match 89.4 s of it,
  of which the whole-song render together 75.8 s.
  Per track (LUFS over its 8 bars: stem, track at the fixed 0.8, track after; final gain):
  - bass: -17.21, -16.37, -25.18; gain 0.29.
  - kick: -11.29, -18.23, -19.26; gain 0.7101.
  - snare: -18.71, -33.45, -29.48; gain 1.2716; wanted +14.74 dB, stays 2.8 LU under its place.
  - hats: -22.75, -24.42, -30.72; gain 0.3871.
  - other: -21.87, -26.72, -29.84; gain 0.5583.
  - vocals: -37.62, -25.06, -45.47; gain 0.0752.
  Every track 7.97 dB under its audio (balance 4.04 for the snare, peak 3.93: together they peaked at +2.93 dBFS).
  Measured again in the reopened project, each track alone reads what the import says within 0.01 LU.
  Exports of bars 33-48: as it plays -10.21 LUFS, -0.33 dBFS; instruments alone -18.48 LUFS, -4.16 dBFS, 0 clipped.
- Modus: 125.276 BPM, 243 bars, 18 sections, bar 1 not settled, swing 1 (ruling 21). Import 278.7 s; level match
  108.3 s, the render together 96.1 s.
  - bass: -15, -18.42, -19.74; gain 0.6875.
  - kick: -15.21, -28.03, -20.78; gain 1.846; wanted +12.82 dB, stays 0.83 LU under its place.
  - snare: -21.48, -27.51, -26.22; gain 0.9284.
  - hats: -21.47, -25.82, -26.21; gain 0.7652.
  - other: -28.2, -17.98, -32.94; gain 0.143.
  - vocals: -29.02, -24.13, -33.76; gain 0.2641.
  Every track 4.74 dB under its audio (balance 4.04 for the kick, peak 0.7: together they peaked at -0.3 dBFS).
  Exports of bars 33-48: as it plays -13.03 LUFS, -0.8 dBFS; instruments alone -18.01 LUFS, -2.54 dBFS, 0 clipped.
- The timings were the same under load (89.8 s and 111.4 s at load 3 to 4), so the cost is the render, not the machine.
  The earlier D1's Guidance import without the level match took 156.6 s.

Ruling 20 on the two recordings (steps over the whole song, Analysis.drumSteps then Importer.steps on the band):
- Guidance, 209 bars: kick 839, 828 (4.01 and 3.96 a bar); snare or clap 319, 1526 (1.53 and 7.30); hats 1334, 1757
  (6.38 and 8.41). 10 "other" steps go to no track.
- Modus, 243 bars, on the shuffled grid: kick 992, 1289 (4.08 and 5.30 a bar); snare or clap 800, 2183 (3.29 and
  8.98); hats 1421, 1794 (5.85 and 7.38). 258 tom and 2 other steps go to no track. Read straight, before ruling 21:
  kick 1012, snare 780, hats 1334.

Ruling 21 (coordinator, 20:13 EST):
- importer.js: `Importer.withGrid(tp, g, {from: 'drums' | 'mix'})`. From the drums stem a swing up to 1.15 is kept,
  the grid reader's own "full shuffle, or triplets" line notwithstanding; another swing warning still refuses it.
  From the mix alone the old rule stands (under 0.85, no warning), and the report now says a drums stem would settle
  it. A kept swing of 0.85 or more sets `shuffled` and one report line: how many ms and what part of a sixteenth.
- host.js: analyze says where the grid was read; the document's swing is at most 1 (the sequencer plays 0 to 1).
- importer-check: three rows (refused from the mix; kept from the drums stem with the line; over 1.15 or another
  warning not used). 50, exit 0.
- What the rebuilt Modus drums then do: the song's swing is 1, so the engine plays every odd sixteenth 0.33 of a
  sixteenth late, 39.5 ms at this tempo; the grid reader put the record's at about 42.8 ms. The kick now folds to a
  regular pattern in the last two sections (2 bars, 10 steps; read straight they were 8 bars with 45 steps and 2 bars
  with 14). Read back with the grid reader from the instruments export of bars 33-48: only 3 and 5 hits fall on the two
  off-beat sixteenths there, too few for it to give a swing; their medians are 41.7 and 38.8 ms late (the stems'
  export: 0 and 4 hits, 37.6 ms). That is a thin reading: it agrees with the arithmetic, it does not prove the feel.

The left-out list (the open request):
- Reasons in plain words: "too weak a change to trust: under 0.5", "too weak a change for a reading this crowded:
  under 0.7, with more than one boundary per 12 bars read", "not on a 4-bar line".
- When bar 1 is not settled: "; bar 1 is not settled, so the bar lines themselves may be a beat or a bar off and this
  boundary may be a real one". Guidance shows it for bar 186.
- When the reader's 4-bar lines do not start at bar 1, the reason says where they start (Guidance without stems read
  "bar 193, not on the 4-bar grid", which looked like a mistake: its lines ran from bar 4).
- The line says the figure after each bar is the reader's confidence. Rows in importer-check.

tools/importer-check.js --levels (new): the browser path of rulings 17 and 20 on a 16-bar song of the engine's own with
its solo renders as stems. 10 rows, exit 0, about 40 s. Not in tools/run-checks.sh (that file is not mine). It does not
reach the peak trim (its song peaks at -2.96 dBFS): that branch is covered only by the two recordings' harness rows.

Checks, each run directly at the end on the quiet machine:
- selfcheck 565, importer-check 50, import-view-check 131, views-check 188, shell-files-check 227: exit 0.
- browser-check PASS 56, exit 0. importer-check --levels 10, exit 0.
- Also: shell-separate-check 97, separate-check 25, export-check 66, system-editor-check 145, transcribe-check 136,
  analysis-check 26: exit 0.

Not done:
- tools/separate-check.js --full (the real HT-Demucs score) was not run; the changed separator ran on both recordings.
- tools/README.md has no section on import-run.js; not mine to edit.
- The dialog still shows a failed separation as a finished stage.
- No selfcheck row reaches the level match (no OfflineAudioContext in Node).

Not sure of:
- Whether the built tracks should come down at all. As built, they keep the stems' balance and cannot clip, and sit 8
  and 4.7 dB under their stems. Without the two trims each would be within 1 LU of its stem (bar the clamped one) and
  together they would peak at about +5.2 dBFS on Guidance. `Host.analyze({levelTrim: false})` skips the render
  together and the peak trim, and saves its 76 to 96 s; nothing in the app passes it.
- Whether following the neediest track is right when its want is doubtful: Guidance's snare is a "perc" blip held
  against a band that also holds the kick's knock, and it pulls every track down 4 dB.
- applyRecreation reads only the first section's bars when a song has several sections (as before my change); with
  ruling 20 it also runs the whole-stem drum read again (M1 timed that read at 6.8 s for 366 s of drums).
- Sample peak only; no true-peak measure in the trim.
