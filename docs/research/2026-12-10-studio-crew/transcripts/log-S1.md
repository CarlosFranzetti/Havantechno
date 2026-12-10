# Log S1 (Studio Crew, Stem lead)

Agent S1. Piece: take two recordings the owner supplied, named here only "Guidance" and "Modus", through Recut's own
import end to end, produce a project file with stems for each, and report how good the result is, with numbers.
The recordings, their stems, excerpts and the project files made from them are kept outside the repository
(a scratch folder outside the working tree); nothing from them is in this log beyond figures. Files owned: `tools/import-run.js`
(new) and this log. Times are read from the machine clock. Nobody has listened to anything.

## 2026-12-10 03:02 EST (08:02 UTC): start

Read CLAUDE.md, the Studio Crew BRIEF.md, RESEARCH.md (separation, import, stems), tools/README.md, log-D1.md (this
round and the Operator Crew's, with its import table: a 33 s clip took about 590 s to separate through the dialog), D1's
scratch harness `import-e2e.js`, `tools/serve.js`, `app/shell/separation.js`, `tools/separate.py` (head) and
`app/ui/import-view.js` (the dialog). `separate.py --check --model htdemucs`: Python 3.13.18, nothing missing,
HT-Demucs weights cached, ffmpeg /usr/bin/ffmpeg.

## 03:13 EST (08:13 UTC): where the files go, my own readings, the harness

- **Keeping the recordings out of the repository.** `tools/serve.js` stores every upload and the separator's output
  under `<its root>/tools/out/separation/`, and `ROOT` is the folder above its own file. Inside the repository that is
  git-ignored but still inside the working tree. So `tools/import-run.js` serves the app from a *shadow root* outside
  the repository: every top-level entry a symbolic link to the repository (not `local/`, not `.git`), `tools/` a real
  folder of links whose `out/` is a real folder, and `node --preserve-symlinks --preserve-symlinks-main` so serve.js
  takes the shadow as its root. The app, serve.js, separation.js and separate.py that run are the repository's own files
  (links), unmodified. Default when `--out` is outside the repository.
- **My own tempo reading** (a scratch script, not in the repository): log-magnitude spectral flux (2048-point STFT, hop
  256), a Fourier tempogram over the whole file (60 to 200 BPM, 0.001 BPM steps around the peak), beat phase from the
  peak's phase, tempo per 32 s window; downbeat by the mean change of five band energies into each beat, grouped by beat
  index mod 4 (a heuristic). Measured on the full decoded files:
  - Guidance (390.37 s): **127.969 BPM**; candidates 127.95 (1.0), 191.95 (0.26), 63.95 (0.18); windows 127.89 to 128.17
    except the last (126.86, the end); first beat 0.214 s; downbeat phase 3 (z 2.46 against the other three), so the
    first downbeat at **1.621 s**, bar 1.8755 s. Not 126: this recording is not the 126 BPM reference the demo imitates.
  - Modus (464.01 s): **125.256 BPM**; candidates 125.25 (1.0), 187.9 (0.86), 62.6 (0.51); windows 124.92 to 125.52;
    first beat 0.2005 s; downbeat phase 3 (z 1.93, weak), first downbeat **1.638 s**, bar 1.9161 s.
- **tools/import-run.js** written (CLI as briefed; reads D1's harness for the dialog steps). First run: a 30 s excerpt
  of Guidance (a WAV cut outside the repository), `--mode mix --export 0:4 --play 3`: exit 0, 14 of 14 checks, import
  75.6 s through the dialog, 127.945 BPM, offset 0.0378 s, 16 bars, tracks mix (audio), kick (bd909), snare (cp909),
  hats (ma808); reopened in a fresh browser context with every file loaded; three exports of bars 0 to 4.
- **First fault seen (that excerpt, mix mode):** the kick track (the mix's 0-150 Hz band) holds **one hit in 16 bars**
  (Importer.steps stats: onsets 1, kept 1) and its pattern confidence says **high**. My own onset count in the same band:
  148 onsets, 7.6 a bar. To be checked on the drums stem before it goes to D1 and M1.

## 03:13 to 03:24 EST (08:13 to 08:24 UTC): timing, the stems path, the kick fault

- **Separation timing** (`separate.py --model htdemucs`, the dialog's settings, `nice -n 15`, one job; load average 10
  to 19 meanwhile, other agents' suites running): 10 s excerpt **517 s** wall (sidecar 506.5 s), residual -43.95 dB re
  the mix; 30 s excerpt **743 s** (sidecar 739.6 s), residual -43.31 dB. Linear fit: about 400 s fixed (model load and
  start under this load) plus about 11.3 s per second of audio. Estimates: Guidance whole about 80 min, Modus whole
  about 94 min. Posted on the channel. Plan: Guidance whole first, then Modus's first 96 bars, then Modus whole if
  time allows.
- **Stems supplied** (`--stems`): the server is started with RECUT_PYTHON pointing at a file that does not exist, so
  the dialog offers the drop zone; "Pick stem files…" is given drums, bass, other and vocals (the residual is not a stem
  role: STEM_ROLES in import-view.js has four, so a supplied residual cannot go on the timeline). Test on the 10 s
  excerpt: import 73.3 s, 128 BPM, offset 0.0398 s, 6 bars, four stem lanes and six instrument tracks (bass, other and
  vocals as juno; kick bd909, snare cp909, hats ma808), reopened with all five files. The meter check failed only
  because the bass stem is near silent in that excerpt (peak 0.0014): the check is now "the master and at least one
  lane", the quiet lanes listed in the report.
- **Fault: the kick track reads one hit.** On the 10 s drums stem: kick (0-150 Hz band) 1 hit in 6 bars, confidence
  "high", where my onsets give 6.7 a bar; snare 44 hits (recall 0.96, precision 1.0 against my onsets), hats 49 hits
  (recall 1.0, precision 0.91). importer.js run in Node with counters: of about 1720 flux frames all but one are under
  the floor (0.08 times the largest frame), so one candidate survives; 0.5 s of silence before it still gives 1, a 200 ms
  fade-in gives 0. Posted to D1 (importer.js) and M1, with the stem folder.
- **Guidance whole, started 03:24 EST (08:24 UTC)**: `RECUT_PYTHON=/root/.recut/venv/bin/python nice -n 15 node
  tools/import-run.js --file <Guidance mp3> --mode stems --out <outside>/guidance/import --root <outside>/guidance/serve-root
  --export 32:48 --play 5` (the whole run niced, so serve.js's separate.py child is niced too).

## 03:37 EST (08:37 UTC): the harness crash, the fix, the two mix imports, phase checks

- **Harness crash (03:24 EST run).** Seconds after "Separate into stems" the Node driver died: `ERR_STRING_TOO_LONG`
  ("Cannot create a string longer than 0x1fffffe8 characters") in Playwright's pipe transport. The page uploads the
  decoded track as a 32-bit float WAV (137,724,338 bytes for Guidance, stored by serve.js); Playwright receives request
  bodies inside its protocol messages and cannot hold that one. Not a fault of the app. The orphaned serve.js kept the
  separation job the dialog had started; I left it running (one job, niced, as it would have been) and will import its
  stems through the dialog's drop path.
- **Fix in tools/import-run.js:** the import page is a Chromium the tool starts itself (`--headless=new`,
  `--remote-debugging-port`), driven with `chromium.connectOverCDP`; after the button press the driver disconnects, waits
  until the server has stored the expected uploads (sizes steady 6 s), attaches again, sets the download folder with
  `Browser.setDownloadBehavior` and waits for the project file. Children are killed on exit. Retested on the 10 s
  excerpt with supplied stems: exit 0, 14 of 14. Page errors during the detached seconds are not seen (said in the header).
- **Null test** (my scratch script: the "audio lanes only" export against the same bars of the recording, best lag within
  50 ms): 10 s excerpt, stems supplied: lag **0 samples**, residual **-45.21 dB**, level difference 0.0 dB. The audio
  lanes sit sample-exact on the recording.
- **Modus, Analyse the mix, whole file:** exit 0, 14 of 14; import 73.8 s; **125.277 BPM**, offset 0.4997 s, **242
  bars**, tracks mix, kick (bd808), snare (cp808), hats (ma808). Meters over the first 5 s: kick 0 and hats 0.
- **Guidance, Analyse the mix, whole file:** exit 0, 14 of 14; import 50.8 s; **127.972 BPM**, offset 0.0285 s, **209
  bars**, tracks mix, kick (bd909), snare (cp808), hats (ma808).
- **My tempo, two methods:** Fourier tempogram (above) Guidance 127.969, Modus 125.256; kick-grid fit (onsets of the mix
  low-passed at 120 Hz; the BPM whose circular mean of onset phases has the largest resultant, 0.001 BPM steps)
  Guidance **127.989** (R 0.45), Modus **125.280** (R 0.33). So the engine's tempo is within 0.02 BPM of both methods on
  both tracks. My tempogram's beat phase was wrong (its kick-onset check put 19 % of kicks within 0.1 beat on Modus
  against 49 % with the engine's offset); I no longer use that phase. Beat phase from the kick grid: Modus 0.0014 s mod the
  beat (engine 0.4997 = 0.0208 mod the beat: 19 ms apart); Guidance 0.4451 mod the beat, engine 0.0285: 52 ms apart, and
  on the mix neither grid puts more than 40 % of low-band onsets within 0.1 beat (bass notes are in that band). To be
  settled on the drums stem.

## 03:43 EST (08:43 UTC): Guidance separated (the orphaned job), downbeat evidence, the end-to-end rerun

- The job the dialog started at 03:24 finished at 03:41 EST: sidecar **1038.6 s** for 390 s of audio, residual
  **-39.24 dB** re the mix (rms -49.82 dBFS, peak 0.137), sumCheck 3.7e-9; stem peaks drums 1.08, bass 0.74, other
  0.78, vocals 0.13. My estimate (80 min) was wrong by a factor of 4.6: the load average fell from 15-19 to 2-6. Told the
  channel; both tracks now go through "Separate into stems" end to end, no 96-bar cut.
- On that drums stem, my kick-grid fit: **127.974 BPM** (R 0.75, 70 % of low-band onsets within 0.1 beat), against the
  engine's 127.972 (mix import). Beat phase 32 ms from the engine's; with the engine's grid my kick onsets sit a median
  11.6 ms early, the same in each quarter of the file (so no drift over 6.5 min).
- **Downbeat** (my scratch script on the stems, the engine's grid): bass pitch changes by beat index mod 4 from the
  engine's bar 1 = **4, 2, 27, 69**; drum-level jumps over 3 dB = 1, 1, 0, 6. Both put bar 1 on the engine's beat 4:
  first downbeat about **1.435 s**, where the engine says 0.0285 s (and says itself "downbeat confidence 0"). So the
  timeline's bar lines fall one beat before the true bar lines (on the last beat of each bar). Snare band level by beat
  is flat (no backbeat to tell beats apart).
- 03:43 EST: Guidance end to end again, fixed harness, new shadow root (serve-root2): upload 137,724,338 bytes stored
  in 10.1 s, then separation.

## 10:30 EST (15:30 UTC): resumed after the usage stop; Guidance done, Modus separating

- Guidance end to end (run of 03:43 EST, finished before the stop): `tools/import-run.js` exit 0, **16 of 16**. Import
  594.4 s (upload 10.1 s, separation done at 482 s, tempo 503 s, analysis 547 s). 127.972 BPM, offset 0.0286 s, 209 bars
  in one section; lanes stem_drums, stem_bass, stem_other, stem_vocals, residual; instrument tracks kick (bd909), snare
  (perc), hats (ma808), bass (modeld), other (juno), vocals (juno). Reopened in a fresh context, 6 files loaded.
  Drums stem byte-identical to the first run's.
- My checks: the audio lanes over bars 32-48 null against the recording at -120.2 dB, lag 0. Kick 4.0 hits/bar on the
  whole drums stem (precision 0.98, recall 0.62 against my onsets): the one-hit fault does not show on the whole stem.
  Snare precision 0.997 recall 0.93; hats 0.92 / 0.97. Other (juno): same note on 0.44 of steps where both have a pitch,
  0.63 octave-equal. My bass pitch check voiced only 46 steps, so it says nothing about the bass line. Instrument tracks
  alone: -15.26 LUFS against -10.21 for the recording. Report written outside the repository. Nobody has listened.
- Modus "Separate into stems" started 10:28 EST through the fixed harness (upload 163,701,506 bytes in 12.5 s).

## 10:42 EST (15:42 UTC): Modus done; hand-back

- Modus end to end: `tools/import-run.js` exit 0, **16 of 16**; import 730.6 s (separation sidecar 623.7 s);
  125.276 BPM, offset 0.0205 s, 243 bars, one section; same six instrument tracks as Guidance. Residual -36.27 dB re the
  mix. My tempo: 125.256 (tempogram), 125.276 (kick grid on the drums stem). Downbeat not settled (bass changes by beat
  mod 4: 0, 0, 51, 41; drum jumps 3, 1, 4, 36; engine confidence 0.01).
- **The kick fault on the whole drums stem**: 1 hit in 243 bars, confidence "high" (my onsets 7.5 a bar). Snare precision
  0.80 / recall 0.94; hats 0.50 / 1.0 (engine about twice my count). Other: same note 0.39. Audio lanes against my decode
  -53.4 dB (48 kHz file, the browser's resampler). Instrument tracks alone -17.61 LUFS against -13.02.
- Reports and project files are outside the repository. Nobody has listened.
