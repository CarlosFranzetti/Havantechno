# C1: UX review of Recut and the five instrument pages

Written 9 December 2026 (00:50 UTC, 19:50 ET on 8 December) by C1 (Sonnet). No code was changed. Nobody has listened to anything in this repository; every statement about sound below is a meter reading (`RecutApp.host.meter(...)`), and everything else is what was on screen.

**How it was done.** `node tools/serve.js 38417`, headless Chromium through Playwright at 1440x900, 1280x800 and an iPhone 13 profile (390 px wide), clicking the start overlay first. Screenshots are in `tools/out/ux/` (git-ignored, 100+ files; names below). The machine was busy with the other agents (load average about 9.6 on 4 cores during the export), so every timing is a loaded-machine figure. Scratch scripts: `/tmp/claude-0/c1/*.js`.

## 1. Tasks

"Clicks" counts pointer clicks and drags; a key press counts as a key; a wheel scroll is shown separately.

| # | Task | Steps taken and count | Result | What was unclear | Screenshot |
|---|---|---|---|---|---|
| 1 | Start and hear something | Click Start audio (1), press Space (1 key) or click Play (1). Page load to started: 1.9 to 2.5 s. | Works. Master meter peak 0.51 within 2.5 s; no console errors at any size. | The overlay says only "Browsers start audio only after a click." The demo song plays at once, so the first sound is a finished 1990s-style track, not the user's own. | `app-d1440-00-overlay.png`, `app-d1440-01-started.png` |
| 2 | Find and change a sound's cutoff | Click the `bass` row (1), scroll the page (1 wheel) because the knob is below the fold, drag the CUTOFF knob up 40 px (1 drag): 220 Hz to 585 Hz. Alternatives found: double-click resets (220), ArrowUp / Shift+ArrowUp nudge, Enter on a focused knob opens a typed field ("232.165"). | Works, and the curve above the knobs redraws. 3 actions, 4 if you count finding the scroll. | At 900 px high the knob is not on screen after selecting the row (section 2, finding 2). After the drag the toolbar shows "Re-enable arranged (1)" and the knob's spoken value says "held"; nothing says what that means. | `t2-01-bass-selected.png`, `t2-02-after-wheel.png`, `t2-04-knob-hover.png`, `t2-05-knob-enter.png` |
| 3a | Four-on-the-floor kick and off-beat hat, System Editor path | `+ track` (1), `TR-909 kit` (1), scroll to the bottom pane (1 wheel), click steps 1, 5, 9, 13 of `bd909` (4); then the `ch909` row (scroll up, 1) and steps 3, 7, 11, 15 (4). About 11 clicks and 2 scrolls. Verified only the kick: `bd909` track meter peak 0.26 after the four clicks. | Works for the kick; the pattern appears in the intro cell only (the other 8 section cells of the track stay "·"). | `+ track` added 11 tracks (bd909 to rd909), pushed the old tracks down and the bottom pane out of view. The new pattern cells in the editor look greyed until a step is lit. | `t3-02-after-909.png`, `t3-03-909-scrolled.png`, `t3-05-kick-row.png` |
| 3b | Same, Step View path, using the demo's `hat_closed` | Tab (1 key), click 4 hat cells (4): nothing happened, no message. Then chip `- ▾` (1), "+ new empty" (1), 4 cells (4) = 6 clicks, then Space. | Hat track meter peak 0.64 while playing. The new variant is named `F`. | Clicking a cell of a track that has no pattern in this section is silent (cells carry class `inert`). The hint line at the bottom is the same generic text. | `t6-02-inert-click.png`, `t6-03-chip-menu.png`, `t6-04-hat-written.png` |
| 4 | Open the 303 and write a line with an accent and a slide | Solo page: CLEAR (1), step 1 + note C (2), step 2 + note A + ACCENT (3), step 3 + note G + SLIDE (3), step 4 + note C octave-up (2) = 11 clicks. Labels read back correct ("2: A2, accent", "3: G2, slide"). In the app: `+ track`, `Bass line synth (HVT-303)` (2), scroll, double-click the small device head (1 double-click) to get the panel; the pane itself shows plain sliders. | Works on the page. In the app the panel opens in a floating window (with B2's new FILTER DRAFT / CIRCUIT switch). | See B2's list (finding 8 and 9). Selection does not advance after a note; "OCTAVE 1" is shown while the step reads C2. | `s303-d1280-01-started.png`, `s303-05-written.png`, `w1-02-303-in-pane.png`, `w5-01-303-window.png` |
| 5 | Add a track | `+ track` (1) then an item (1). A toast says "Added TR-909 kit (11 tracks)." | Works. | The menu mixes six different kinds of thing with no group headings; "Import track…" duplicates the toolbar's "Import…", and "Sampler track from file…" overlaps the toolbar's "Audio…". "Remove track" is greyed with the reason in the label. | `t3-01-addtrack-menu.png` |
| 6 | Import an audio file | `Import…` (1) opens the system file chooser; choose `tools/out/e2e/song.wav`; a dialog offers "Separate into stems" (highlighted), "Analyse the mix", Cancel and a tick box. "Analyse the mix" (1): 22 s on this machine, then the app shows the analysis report. I also clicked "Separate into stems": the dialog went to a step list (Decode the audio, Separate stems "using Python 3.13.18 (/root/.recut/venv/bin/python)", Estimate the tempo ...) with "Elapsed 0:03" and Cancel; I did not wait for it (D1 owns that flow). | Song replaced by one track `mix` and a reference lane; saved as `song.recut.json`. | The demo song is replaced without a question. The first screen after import is the report, not the song (finding 4). On this machine the separator is installed, so I could not see what a user without it is told before clicking; README says the dialog says what is missing. | `i2-01-import-dialog.png`, `i3-01-separate-click.png`, `i3-02-after-analyse.png` |
| 7 | Mute and solo | `M` / `S` on a row (1 each). Solo `riser` (silent in the intro) gave master peak 0.004; muting kick, sub and bass gave 0.001; so both act. | Works. | The Mixer's help line says "M and S are not saved with the song". | `t4-01-solo-kick.png`, `t4-02-mute-kick.png` |
| 8 | Save, reload, open again | Save (1) downloads `Guidance-style.recut.json` with no name prompt (toast "Saved Guidance-style.recut.json"). Open (1) + file chooser: "Opened song". Reload the page, Start audio: toast "Restored your last session". | Works. 11 KB file. | The toast does not say where the file went (the browser's Downloads folder). The name is the song's, not the user's. | `a1-01-save.png`, `a1-03-reload.png` |
| 9 | Export the mix | `Export…` (1) opens the dialog with sensible defaults (the mix, whole song 200 bars, 24-bit, engine rate); `Export` (1). Escape closes the dialog. Render and download took **179.7 s** on the loaded machine, a 101 MB WAV; the progress bar moved but the text stayed "Rendering: Guidance-style - mix.wav (1 of 1)…" throughout. | Works. | No time left or percentage; the bar and Cancel are the only signs. At the machine's load this is the figure to expect from a first try on a slow computer. The "Bars" fields stay disabled until the Bars radio is chosen (not an error, but my first attempt failed on it). | `a2-01-export-dialog.png`, `a3-01-export-progress.png` |
| 10 | Undo a mistake | Ctrl+Z (1 key) undid a step in Step View, a 303 step on the page, and a knob change is undoable from ↶ in the toolbar. Toast "Undo". | Works everywhere I tried. | The Step View also has its own Undo / Redo buttons beside the toolbar's ↶ ↷. | `t6-04-hat-written.png` |
| 11 | Find the settings | `Settings` button, or Ctrl+comma (stated in its tooltip). Three tabs, Audio (device, rate, latency, what the engine reports), View, About. | Easy to find. | "Output device: only the default output is available here" and a note that a page cannot set the buffer size: honest and clear. | `m1-01-settings.png` |

## 2. Findings, ranked by cost to the user

Each finding separates **Observed** (reproducible, steps given) from **Judgement**. "Owner" is from the brief's table; files not listed there belong to the coordinator.

### 1. Writing a beat has a silent trap, and the beat covers one section of nine
**Observed.** In Step View, `hat_closed` has no variant in `intro`; clicking its cells does nothing and shows nothing (4 clicks, 0 steps; `t6-02-inert-click.png`). The cells exist, are styled like live ones and carry the class `inert`. The way out is the `- ▾` chip, then "+ new empty" (menu lines show A used 2, B used 1 ... with a tiny dot preview), then the cells. The new variant gets a letter (`F`) that has no relation to the track. In the System Editor the same beat, written in the bottom pane, lands in the current section only; the other 8 section cells for that track stay `·`. The panel's edit scope reads "this section only (forks A to B on first edit)" and "all 9 sections".
**Judgement.** Pattern, variant, scope, section and "fork" are four ideas a new user must hold at once to put a hat on a beat; the silent no-op is the worst moment. A musician expects to click a grid cell and hear it.
**Fix.** In `step-view.js` and `system-editor.js`, when a cell of a track with no variant is clicked, create an empty variant for that section and set the first cell in one undo step (what the chip's "+ new empty" does), and say "New pattern for hat_closed in intro" in the message line. Offer "Apply to all sections where this track is empty" as a button beside the scope. **Files:** `app/ui/step-view.js`, `app/ui/system-editor.js` (D1 owns `system-editor.js`; `step-view.js` is the coordinator's).

### 2. The lower half of the System Editor is cut off at 900 and 800 px high
**Observed.** At 1440x900 with `bass` selected, the CUTOFF knob is at y 901 to 986 on a 900 px page (`t2-01-bass-selected.png`); the device row is 410 px tall inside a 279 px visible area; the device pane has no scroll of its own, so a wheel over it scrolls the whole page and the track list slides away (`t2-02-after-wheel.png`). Adding a TR-909 kit (11 tracks) makes the track list taller than the screen and the pattern and device pane drop out of view (`t3-02-after-909.png`). At 1280x800 the same, with less room.
**Judgement.** The thing you change (a knob) and the thing you hear it on (the track row) can't be on screen together at the two common laptop sizes. This costs a scroll on every edit. Not a bug in logic, a layout limit.
**Fix.** Make the track list and the device pane two independently scrolling regions (the pane docked at a fixed 40 % of the height, resizable by a drag handle), or collapse the device row to one line of knobs ("More (6)" already exists for extras). **File:** `app/ui/system-editor.js` (D1) and its injected CSS.

### 3. Pause then Play was silent for 3.5 s in 2 of 5 trials (meter reading)
**Observed.** Start audio, Space, wait 1.2 s, then five times: Space (pause), wait 0.3 to 1.1 s, Space (resume), poll `host.meter('master').peak` every 15 ms for 3.5 s. Three resumes had sound within 88 to 96 ms (peak 0.51 to 0.52). Two stayed under 0.05 for the whole 3.5 s while the position readout advanced (paused at 001·12 resumed to 003·10; paused at 006·02 resumed to 007·16). With only `bd909` soloed the first play peaked 0.48 and the resume gave 0.000 over 3 s. Stop then Play never showed it (0.50). I have not found the cause. Script `/tmp/claude-0/c1/t4i.js`. Reported to D1 on the channel.
**Judgement.** If it reproduces for someone else, it makes a user think the app has hung; it is the highest cost per occurrence here, but I give it rank 3 because I could only see the meter, not a cause, and the machine was loaded.
**Fix.** Not mine to specify: D1 to reproduce with the offline schedule and, if it is a scheduler resume bug, re-prime the lookahead on `play()` after `pause()`. **Files:** `app/engine/sequencer.js`, `app/engine/host.js` (D1).

### 4. Import replaces the song without asking and ends on a wall of jargon
**Observed.** "Analyse the mix" took 22 s here and replaced all 13 demo tracks with one `mix` track and a reference lane; the toast says "Imported song.wav; saved as song.recut.json. A toggles the reference." and the view shown is the full-screen Analysis report: "SYNTH OR SAMPLE", "REVERB SHARED OR OWN", "NO CALL", "WHAT THIS REPORT HAS NOT VERIFIED" (`i3-02-after-analyse.png`). The song is behind the Close button. There is no "New song" in the toolbar (no button called New, Clear, Reset or Delete). The dialog's highlighted button is "Separate into stems"; before it is clicked, the dialog says nothing about whether the separator is installed.
**Judgement.** A musician who imports a track wants to hear it next to the recreation; they get an audit. The unsaved demo edits are lost to the autosave. The report is good for an engineer and should be one click away, not the landing page.
**Fix.** After import, land on the System Editor with the toast's "Report" as a link (the toolbar's Report button already exists). Before replacing a song that has edits, ask "Keep the current song? Save first / Replace". Add a "New" button that makes an empty song with a kick and a bass track. In the import dialog, show a one-line status ("Stem separation: ready" or "not set up: run tools/setup-separation.sh") above the buttons, the way the README says it does. **Files:** `app/ui/import-view.js` (D1), `app/ui/app.js` (coordinator).

### 5. The phone is not supported by the app and thinly by the pages
**Observed.** App at 390 px: the layout viewport becomes 726 px wide and the toolbar (726 px) clips "RECUT" and "Play" on the left in the screenshot (`app-phone-01-started.png`); the track list shows only the first few step cells. Memory.md already lists "the app's toolbar is wider than a phone". On the five pages at 390 px: no horizontal scroll (scrollWidth 390), but the page bar (Stop, patterns, BPM, Drive, Undo, Patch and Pattern save/copy/paste rows) takes about 780 px of the 664 px screen before the panel starts (`s303-phone-01-started.png`); the 303 page is 1411 px high, the 106 page 1786 px, the 909 page 1277 px. Buttons under 32 px: 303 page at 1280, 61 of 122; 106, 67 of 131 (the panel's steps and keys are larger on the phone profile, 53 of 104 for the 106).
**Judgement.** The README says the panels rearrange for a phone, and they do; the bar above them is the cost. The app's phone layout is a gap, but the owner's stated use is a laptop browser and a Mac, so I rank it below the first four.
**Fix.** On the pages, below 720 px collapse the Patch and Pattern rows behind one "Presets" button (the 808 and 909 already do this with "Kits & patterns"). For the app, below 760 px hide the reference group and wrap the toolbar to two rows. **Files:** `app/solo/solo.css`, `app/solo/solo.js` (B2); `app/ui/app.js` (coordinator).

### 6. Space bar does nothing on the five instrument pages
**Observed.** After the tap-to-start the page is already running (button reads "Stop"). Clicking an empty part of the page and pressing Space leaves it at "Stop" on 303, D, 106, 808 and 909 (`/tmp/claude-0/c1/s8.js`). In the app Space toggles play and its tooltip says so ("Play (Space)").
**Judgement.** The 909 page's own help text lists Ctrl+Z, so the page has a key handler; Space is the first key a DAW user tries.
**Fix.** In `solo.js`, `keydown` Space (not in a field, not on a focused button) calls the same toggle as the Stop/Start button. **File:** `app/solo/solo.js` (B2).

### 7. Four controls on the 303 page do the same job twice
**Observed.** Run/Stop appears as the page's "Stop" and the panel's "RUN / STOP"; tempo as the BPM field (with − and +) and the TEMPO knob; level as the "Drive" slider and the VOLUME knob; pattern as the page's 1 to 6 and the panel's 1 to 8 (7 and 8 empty). Same on the other synth pages. The page's button also reads "Kick off" with no hint what it switches (a backing kick, judging by the name).
**Judgement.** Two sets of the same control is what a visitor reads as "one of them is broken".
**Fix.** Label the page bar's controls "Page" or hide the ones the panel already has; hide patterns 7 and 8 on the panel when they hold nothing and the bar has six; rename "Kick off" to "Backing kick: off". **Files:** `app/solo/solo.js`, `solo.css` (B2); `app/ui/panels.js` (B2).

### 8. The 303 in the app: wrong first look and a hidden way to the panel
**Observed.** `+ track` > "Bass line synth (HVT-303)" makes a track named `tb303` with a plain circle icon; its device pane shows a slider list (TUNE, "WAVE sine", CUTOFF, RESONANCE, ENVMOD, DECAY, ACCENT, SLIDETIME, TRIM) (`w1-02-303-in-pane.png`), not the HVT-303 faceplate; the faceplate appears only after a double-click on the face head, whose only hint is the tooltip "Double-click to open in a window" (and the default Settings "View > device opens on: the panel" applies to the window, not this pane). The window title reads "tb303 · bass". The window itself is good (Panel / Editor / Controls switch, Preset, Link; `w5-01-303-window.png`). Double-clicking the wrong element (the pane's "PATTERN · tb303" label) does nothing, with no message.
**Judgement.** The faceplate is this project's showpiece and the first thing offered is a list of sliders with different names (ENVMOD, a "sine" wave the real unit has no switch for).
**Fix.** Name new instrument tracks by model ("HVT-303"), open the device window once when it is added (toast: "Double-click a device to reopen it"), and give the pane's device head an explicit "Open panel" button. **Files:** `app/ui/system-editor.js` (D1), `app/ui/windows.js` (coordinator).

### 9. Smaller costs (each a few lines)
- **Unexplained "held":** the toolbar's "Re-enable arranged (n)" and "held" in a knob's spoken value. Rename to "Release held knobs (1)" with a tooltip saying why. `app/ui/app.js` (coordinator).
- **Group names differ between views:** the System Editor says OTHER (3), the Mixer says KEYS (3); the Mixer lists `hat_open` before `hat_closed`, the System Editor the reverse (`t5-mixer-d1280.png`, `app-d1440-01-started.png`). `app/ui/mixer-view.js` (coordinator).
- **Same thing, different names:** "Import…" (toolbar), "Import track…" (+ track menu), "Audio…", "Sampler track from file…"; "pattern" in the System Editor, "variant" in Step View and Sections, "pattern variant" in the Sections help; "TR-909 kit" vs "bd909" rows vs the page's "HVT-909". Pick one set of nouns.
- **Mixer clipped at 1280:** the FX group is cut off at the right edge; the Master strip's note "The engine has no master volume: set track faders, or the limiter's ceiling in its window" sits where a master fader would be (`t5-mixer-d1280.png`).
- **Developer wording in errors:** "Settings are not available: ui/settings.js did not load.", "Import audio is not available: ui/export-dialog.js did not load." (`app/ui/app.js` lines 294 to 354). A user cannot act on a file name.
- **Stale status:** the "Starting audio…" toast stays in the status list after the start.
- **Export has no time estimate** (3 minutes with the bar and one fixed line). Show "bar 41 of 200".
- **Save has no name field and says nothing about where the file went.** Toast: "Saved to your Downloads folder".
- **Mute and solo are not saved** (stated in the Mixer help), which surprises anyone who reopens a project.
- **Phone, instruments:** the 303's patterns on the panel can't be chosen in the app window (B2's own list).

## 3. What a DAW user expects, and what was found

| Expectation | Found |
|---|---|
| Space plays | App: yes. Pages: no (finding 6). |
| Undo / redo | Ctrl+Z, Ctrl+Shift+Z, ↶ ↷ everywhere tried; toast "Undo". |
| Save / open shortcuts, settings shortcut | Ctrl/Cmd+S, O, comma, Shift+E, 1 to 4, Tab, V, A: all stated in tooltips (338 of 339 interactive elements carry a title or aria-label). A strength. |
| Tooltips | Present on nearly everything, including why a disabled button is disabled ("No reference: import a track (Import…) to compare against it."). A strength. |
| Visible focus | `:focus-visible` outline 2 px in `theme.css`, `views.css`, `solo.css`; the 303 panel's SVG keys expose roles and spoken labels ("Step 4: A2, accent", "Accent on the selected step"). A strength; the Tab order on the pages visits the page bar before the panel. |
| Drag behaviour | Knobs: vertical drag, wheel acts only on the focused control, double-click resets, Enter types a value. Steps: drag sets level, Shift accent, Alt soft (hint line). |
| Zoom | Settings > View has zoom and density; no zoom in the arrangement view itself (not tested further). |
| Clear sign of selection | Selected track row gets a coloured outline; Step View marks the selected row; the 303 panel's "STEP 1 · rest — section intro · not playing here yet" line is good. In the System Editor the selection alone decides what the bottom pane edits, with no label naming the section being edited. |
| Empty states | Good for tracks ("Drop audio files, a folder or an .sfz on the track list ..."; "stem lane: empty"); poor for a track with no pattern in a section (finding 1). |
| Error messages that say what to do | "Missing sample" toasts carry a "Re-add…" button; some errors cite file names (section 2, finding 9). |
| Dead ends | The inert Step View cells (finding 1); the import report as the landing page (finding 4); no New song; no way to remove the 11 tracks of a kit at once ("Remove track" removes one). |
| Overlap or unreadable | The 909 voice pane's "(time constant)" labels sit in the knob row and crowd it (`t3-03-909-scrolled.png`); the phone app toolbar clips; otherwise no overlapping text at 1440 or 1280. |

## 4. Not tested, or tested only in part

- The separation run to completion (D1's task) and the state of a machine without the separator.
- Touch dragging on the phone profile (I tapped only the start overlay).
- Screen readers; I read the roles and labels from the DOM only.
- The Electron shell, a Mac, Safari, Firefox.
- Whether the pause/resume silence reproduces off a loaded machine (finding 3).
- Whether anything sounds right: no listening was done.

## 5. Files and owners for the fixes

| File | Owner | Findings |
|---|---|---|
| `app/ui/system-editor.js` | D1 | 1, 2, 8 |
| `app/ui/import-view.js` | D1 | 4 |
| `app/engine/sequencer.js`, `host.js` | D1 | 3 |
| `app/solo/solo.js`, `solo.css`, `app/ui/panels.js` | B2 | 5, 6, 7 |
| `app/ui/step-view.js`, `app/ui/app.js`, `app/ui/mixer-view.js`, `app/ui/windows.js` | coordinator | 1, 4, 5, 8, 9 |
