# Log D1 (Operator Crew): the engine core and the import flow

Agent D1. Row D1 of `../BRIEF.md`. Files owned: `app/engine/host.js`, `project.js`, `sequencer.js`, `songdoc.js`,
`synths.js`, `selfcheck.js`, `app/ui/import-view.js`, `import-view.css`, `system-editor.js`, `tools/serve.js`,
`tools/setup-separation.sh`, `tools/importer-check.js`, `tools/import-view-check.js`, `tools/system-editor-check.js`.
Every number below was measured in this session with the command named. Nobody has listened to anything.

## 2026-12-08 19:30 EST (00:30 UTC): reading

Read the brief, CLAUDE.md, memory.md "Now", README "Import and A/B", the Selector Crew coordinator's entry of 27
November 09:01 EST, log-T1.md and log-T2.md (its Requests 1 and 2), `app/ui/import-view.js`, `tools/serve.js`,
`Project.importTrack`, `save`, `open`, `pickAudio`, and the sequencer's track creation and `schedule()`.

Copies of my files as they were before any change are in my scratch folder (`before/`), used below for the
"before" runs; md5 of the starting files: sequencer.js b78a2868..., host.js 4311ee99..., project.js 55c65b4a...,
songdoc.js c1bd0f89..., serve.js 6351fca7..., selfcheck.js 9299c21d..., import-view.js e01e3e5e....

## 19:30 to 20:20 EST: the import through the real dialog

Harness (my scratch folder, `import-e2e.js`, offered to the coordinator below): starts `RECUT_PYTHON=/root/.recut/venv/bin/python
node tools/serve.js <random port>`, opens `/app/` in headless Chromium 1440x900, clicks Start audio, presses
**Import…**, gives the file chooser the file, clicks the dialog's button, waits for the project download, then checks
the document, the clip canvases, the meters over 5 s of playback, the saved text, and after a reload opens the saved
file with **Open** and checks every audio entry. Output: `tools/out/e2e/run-*/` (git-ignored): screenshots
1-dialog, 2-working, 3-timeline, 4-playing, 5-reopened, and state.json, meters.json, reopened.json, log.txt.

| run | import | tempo | tracks | meters (max over 5 s) | reopened | checks |
|---|---|---|---|---|---|---|
| WAV, Separate into stems (first run, 00:31 UTC) | 637.3 s (separation about 590 s) | 126, offset 0.0696 s, 18 bars | stem_drums, stem_bass, stem_other, stem_vocals, residual (-24.42 dB rel. to the mix) | drums 0.494, bass 0.566, other 0.518, vocals 0.0068, residual 0.074, master 0.523 | all 6 files loaded, 33.08 s each | 12 of 13: two console 404s |
| WAV, Analyse the mix (first run) | 23.6 s | 126, 17 bars | mix | mix 0.516 | **reference missing** | 8 of 11 |
| WAV, Analyse the mix (after the fixes) | 21.0 s | 126, 17 bars | mix | mix 0.509 | loaded | 12 of 12 |
| mp3 (ffmpeg, libmp3lame 192 kb/s, 33.12 s), Separate into stems | 575.8 s | 126, 18 bars | 4 stems + residual (-24.54 dB) | drums 0.512, bass 0.507, other 0.506, vocals 0.0061, residual 0.056, master 0.536 | all 6 loaded (the mp3 decodes to 33.08 s) | 14 of 14 |
| mp3, Analyse the mix | 29.3 s | 126, 17 bars | mix | mix 0.509 | loaded | 12 of 12 |

Looked at the screenshots: `run-sep-wav/5-reopened.png` shows the reference lane and the five lanes with their
waveforms, aligned, under one 18-bar section. `3-timeline.png` of the first WAV run shows the analysis report, not the
timeline (the app opened the report after an import; U3 has since changed app.js to land on the System Editor; my
harness now closes the report before the screenshot).

Faults found and fixed:
1. **'Analyse the mix' in a browser left the project unopenable.** The reference's `src` was the bare file name, which a
   browser cannot read again; after a reload Open reported it missing. Separation did not have this fault because the
   upload's stored copy became the reference. Fix: `tools/serve.js` answers `POST /api/store?name=` (the same loopback and
   same-origin rules as separation, the same folder `tools/out/separation/uploads/<id>/`) and `GET /api/separate` says
   `store: true`; `Project.importTrack` sends a picked file (a Blob with no path, no shell that can read it) there when the
   server offers it, and the reference (and stems picked in the browser) point at the copy. Without such a server
   nothing changes. Check rows: selfcheck section 15 (3 rows; the first and third fail on the old project.js).
2. **'stem lane: empty' on every group head** above the stem tracks (a placeholder from an earlier design).
   Removed in `system-editor.js`; row in `tools/system-editor-check.js` (106).
3. **Two console 404s** in the first runs: not seen by the page's response events, gone in every run after the
   coordinator added `<link rel="icon">` to `app/index.html`. Most likely `/favicon.ico`; not proven.

Seen and not fixed (not my files, or a choice): during separation the dialog showed a stderr line from a Python
library ("Your IP address has downloaded a large amount without being logged in…", a Hugging Face message; the weights
are cached and the run completed) because `app/shell/separation.js`'s `parseLine` shows any unrecognised line; three
minutes passed between it and the first percentage. The mix-only import makes 17 bars and the stem import 18 for the
same file (the importer trims the section to the last bar a read pattern plays in; the mix's last 0.33 bar, the render's
tail, falls outside): audio after bar 17 is not on the timeline for 'Analyse the mix'.

## 19:40 EST: T2's requests (sequencer.js)

1. A seed per instrument: `Synths.create(ctx, type, seeded(def.params, hash32('inst:' + name + ':' + seq.seed)))`,
   on a copy of the params; `Sequencer.render` takes `opts.seed` so a render's instruments get the song's seed
   (`host.render` and `host.exportAudio` pass `st.seed`).
2. `songTime` on every trigger event: `absStep * sd + (tc - t)` (swing, nudge and repeats included), so `songTime` minus
   the event time is one constant for a whole render and a render from bar 16 gives the same values as one from bar 0.

Measured: the default song and the V3 song use no tb303, modeld or juno track, and in the app (panels.js loaded) the
seeded Juno rows are hidden until `Panels.a3`, so no existing render moves. The schedule of the V3 song (4328 triggers)
and of an older project (229 triggers) has the same count and FNV-1a hash with the old and the new engine files
(`oldsched.js` in my scratch folder). Two renders with the same seed: not run in Chromium for a Juno track (see Not
verified). Check rows: selfcheck section 13 (6 rows; 4 fail on the old sequencer.js).

## 19:50 EST: B2's request, variant timing (songdoc.js, sequencer.js, host.js)

As B2 specified: `steps` and `div` on a variant's object form, `ed.setVariantTiming`, `SongDoc.TIMING = true`; the
sequencer reads a timed variant by its own step count from the section start; `host.setVariantBars` drops a `steps`
longer than the new cells. Older projects: selfcheck section 14 parses a project in the 20 November form and checks its
schedule's hash against the one recorded with the 8 December engine. 10 rows; the timing rows fail on the old files.

## 20:00 EST: C1's silent resume after Pause then Play

Reproduced (`pause-repro.js`): 6 of 7 resumes had no sound for 3 s although every trigger was scheduled on time. The
kick's output gain read 0.0001 after the pause and stayed there. Trace of its automation: `cancelScheduledValues(now)`,
`setValueAtTime(1, now)`, `linearRampToValueAtTime(0.0001, now + 0.02)`, `setValueAtTime(1, now + 0.05)`; the voices are
cut at `now + 0.03`. Reproduced in a bare page (`autom3.js`): a gain node fed through a second gain whose source stops at
+30 ms keeps 0.0001 after the last event (a linear ramp back reads 0.3969); fed directly, or with a setTargetAtTime as
the last event, it comes back to 1. So Chromium does not apply automation that falls while the node is idle. A plain
Stop then Play never showed it because `chase` writes the level with a setTarget.
Fix: `restoreOut(t)` in sequencer.js, called by `play()` (t = now + 20 ms) and by a jump while playing (now + 25 ms):
cancel each instrument's output gain at t and setTarget it to `params.level` (tc 3 ms). After: 7 of 7 resumes sound,
first peak 80 to 339 ms after Play (the next hit of the pattern). I first also changed synths.js's panic; that moved the
archived-engine comparison in synths-check (1 of 169), so it is reverted. Check rows: selfcheck section 16 (2 rows,
both fail without restoreOut).
