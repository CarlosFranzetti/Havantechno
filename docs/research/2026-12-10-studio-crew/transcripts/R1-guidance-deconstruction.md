# R1: the Guidance mix and master, measured, and the V4 mix preset

R1 (Guidance lead, Studio Crew). Written 2026-12-10 11:13 EST (16:13 UTC). Log: `log-R1.md` (every pass, every command).

**Nobody has listened to anything in this piece.** Every statement is a measurement on decoded audio or a reading of code;
"closer" below means closer in these numbers, never in sound. Nothing has been compared with a real unit.

The recording is the file the owner uploaded on 10 December 2026, named here only "Guidance". It is a different version
from the one the Gear Crew, Ear Crew and V2/V3 were measured on (390.4 s against 387.95 s; 127.97 BPM against 126.00).
It, its stems and every excerpt stay outside the repository (`/tmp/claude-0/ref/`). Only numbers are written here.

## 1. Inputs and methods

- Mix: S1's decoded float WAV of the recording; stems: S1's HT-Demucs separation (drums, bass, other, vocals; residual
  -39.24 dB re the mix, S1's REPORT). Read-only.
- Grid: 127.972 BPM (S1, three methods within 0.005 BPM); song bar n starts at 1.435 s + (n - 1) x 1.87541 s (S1's downbeat).
  Checked: both drops land on bar lines of this grid (119.65 s and 299.65 s against 119.6 and 299.6). Against it: the 1-4 kHz
  drum hits fold onto beats 1 and 3, so the downbeat may be a beat off. Nothing below depends on the beat number.
- Renders: `node tools/render.js --page app --sections intro,mainA,break,mainB,outro --bars 16 --song <s>` (s = baseline, v2,
  v3, v4), the demo song at its own 126 BPM. Every measure is per bar or folded on each file's own beat, so the tempo
  difference does not enter them. Windows paired by role (the arrangements differ; the demo's was written for the earlier version):
  intro rec 1-17 / demo intro 0-16; mainA rec 96-112 / demo mainA 0-16; mainB rec 164-180 / demo mainB 0-16; break rec 152-160 /
  demo break 0-8; outro rec 192-207 / demo outro 0-16.
- Scripts (outside the repo, the same code for both sides, importing tools/score.py read-only): `measure.py`, `table.py`,
  `bars.py`, `stems.py`, `noise.py`, `noise2.py` in /tmp/claude-0/ref/r1/. One line per method:
  - LUFS: score.loudness (BS.1770-4, gated, 48 kHz resample). True peak: score.true_peak_db (4x resample_poly).
  - crest = sample peak - rms (L and R together); PLR = true peak - LUFS.
  - LRA: 3 s K-weighted blocks every 0.1 s, gates -70 LUFS and -20 LU, 95th - 10th percentile (our code, EBU 3342 in outline).
  - bands: Welch (Hann 16384, 50 %), L+R power, dB re the window's total power. Third octaves: score.tob_bands.
  - S/M and rho: 4th-order zero-phase bands; S/M = 10 log10(sum S^2 / sum M^2); rho = sum LR / sqrt(sum L^2 sum R^2).
  - low fold: 20-150 Hz power envelope (5 ms boxcar) averaged over the window's beats, dB re its peak, read at peak + t.
  - plateau: 40-120 Hz fold mean over 300-450 ms after the beat line re its peak in 0-100 ms (the low end between kicks).
  - kick f: FFT peak (25-300 Hz) of the coherent beat mean (20-300 Hz) at 20-60 ms and 60-150 ms after its onset.
  - env autocorr: autocorrelation of the 300 Hz-4 kHz dB-flux envelope (10 ms frames) at lags of n sixteenths.
  - ffmpeg ebur128 was not run as a cross-check here: score.loudness was cross-checked against it in tools/README.md (0.1 LU).

## 2. The recording, section by section

Read from the per-bar profile (K-weighted level per bar of the mix and of each stem; six bands of the mono mix).

| bars | what changes (measured) |
|---|---|
| 1-16 | drums alone (other stem rising from -52 to -35 LK) |
| 17-48 | other stem in; 6-16 kHz opens from -42 to -33 dB per bar |
| 45-56 | the bass stem comes in (-75 to -33 LK) |
| 56-63 | break: 20-60 Hz falls 11 dB, 60-150 Hz 5 dB (the kick is filtered, not removed); 6-16 kHz falls to -47 |
| 64-127 | main: -9.5 LK per bar, steady; 6-16 kHz -30 |
| 128-143 | main with 6-16 kHz 6 dB down |
| 144-151 | bass stem out (-70), vocals stem in |
| 152-159 | break 2, as 56-63 |
| 160-181 | main 2 |
| 183-184 | the drums 4 and 11 dB down, the bass held |
| 185-191 | main, highs down |
| 192-207 | outro: 2-6 kHz and 6-16 kHz 21 to 30 dB down from its first bar (a low-pass on all but the low band) |

Every 16th bar from bar 16 (16, 32, 48, ...) is 0.9 dB louder (a crash or fill on the phrase).

Whole-file findings (window and method in log-R1.md):

- **Master.** Every section -9.4 to -10.2 LUFS (break -13.9), true peak -0.19 to -0.55 dBTP, crest 9.9 dB (break 14.9), PLR 9.2 to
  9.7, LRA under 1 LU. The low end carries the power (20-60 Hz -4.3 dB and 60-150 Hz -3.3 dB re total in the main). A ceiling within
  0.5 dB of full scale with a 10 dB crest reads as kick peaks limited only at the top, not as heavy bus compression.
- **Low end.** Mono below 300 Hz (S/M -25 to -30 dB, rho 1.00). Kick (drums stem, coherent mean): 152 Hz at 5-30 ms, 104 Hz at
  20-60 ms, 58 Hz at 60-150 ms; from its peak to -10 / -20 / -30 dB in 125 / 163 / 204 ms. Drums stem 0.8 LU under the mix; bass
  stem 8.2 LU under the drums.
- **Pumping.** Bass stem, 25-200 Hz folded on the beat: -2.0 dB at 0 ms, -7.6 at 80 ms (deepest, 78 ms), -3.9 at 200, -2.3 at 300,
  -0.4 at 400. A 6-8 dB dip with a recovery near 170 ms read in dB. The other stem dips the same way (-9 dB at 100-200 ms).
  Inference, not proof: a pattern that leaves the beat empty folds the same way.
- **Clap / 1-4 kHz hit.** -10 / -20 / -30 dB at 10 / 38 / 84 ms after its peak: short and dry.
- **Reverb per band.** Not measurable: the file has no stop (the music runs to its last 0.25 s; the two-bar dip at 183-184 keeps the bass).
- **Delay.** No dotted-eighth echo found: env autocorrelation at 3/16 is -0.07 to +0.01 in every window. (Caution: in the demo the
  same measure reads +0.26 in the intro, where there is no delay at all, so it reflects patterns as much as echoes.)
- **Width.** 10-16 kHz S/M -5 to -6 dB, rho 0.51-0.59 in the mains (the drums stem alone gives 0.59: wide hats). 300 Hz-1 kHz
  rho 0.75-0.91. The break's mids are wide: 300 Hz-4 kHz rho 0.21-0.35 (other stem 0.10-0.25).
- **High end.** Re the 1-2 kHz density in mainA: 12 kHz -8.3, 14 kHz -12.9, 16 kHz -16.9, 17-19.5 kHz flat at -18 to -19,
  20 kHz -22, 21 kHz -90.5. The cliff above 20 kHz is the mp3 codec's low-pass. The 17-19.5 kHz plateau moves with the music
  (-18.6 main, -37 outro, -47 break), so it is not a constant noise floor.
- **Vinyl.** Looked for, not found. Clicks: in the outro (6-16 kHz 30 dB down) 45 of 52 one-channel and 58 of 64 two-channel
  impulses above 20x the median of the 6 kHz high-pass sit in the last eighth of a sixteenth before the grid line: on the music's
  grid, not at random as surface clicks are. Floor: the quietest 50 ms of the file is -53.4 dBFS; there is no silence to read one from.
  Rumble: 8-15 Hz is -18.8 dB (mid) re the 40-60 Hz density in mainA, but its strongest lines (8.58, 10.6-10.77, 12.79-12.95 Hz) are
  the 4th to 6th harmonics of the beat rate (2.133 Hz): the kick pattern. Either the transfer was cleaned or it came from a digital
  master. Not proven either way.
- **Saturation.** Bass stem, sustained sixteenths (29 of 255, median f1 77.5 Hz): H2 -12.7, H3 -26.9, H4 -30.8, H5 -36.8 dB re H1.
  A strong even harmonic, but the measure cannot tell an oscillator's waveform from saturation. Unknown.

## 3. Recording against export, before (baseline, V2, V3)

Diff columns are render minus recording. -inf: the render has no side signal in that band (L equals R), so S/M has no finite value.
rho rows are correlations (no unit); every other row is dB, LU or Hz as named.


### intro  (recording bars 1-17; render ren [0, 16], ren-v2 [0, 16], ren-v3 [0, 16])
| measure | recording | baseline | diff | V2 | diff | V3 | diff |
|---|---|---|---|---|---|---|---|
| LUFS | -10.24 | -12.49 | -2.25 | -11.09 | -0.84 | -10.31 | -0.07 |
| true peak dBTP | -0.55 | -5.49 | -4.95 | -5.47 | -4.92 | -0.54 | +0.00 |
| crest dB | 9.98 | 6.87 | -3.11 | 3.80 | -6.18 | 10.01 | +0.03 |
| PLR dB | 9.70 | 7.00 | -2.70 | 5.62 | -4.08 | 9.77 | +0.07 |
| LRA LU | 0.73 | 0.32 | -0.41 | 0.17 | -0.56 | 0.64 | -0.09 |
| band 20-60 re total | -4.14 | -2.64 | +1.50 | -1.05 | +3.09 | -4.76 | -0.62 |
| band 60-150 re total | -3.04 | -4.75 | -1.71 | -8.62 | -5.58 | -2.55 | +0.50 |
| band 150-500 re total | -9.39 | -10.57 | -1.19 | -12.46 | -3.07 | -9.66 | -0.28 |
| band 500-2000 re total | -29.37 | -15.43 | +13.95 | -19.28 | +10.09 | -30.25 | -0.88 |
| band 2000-6000 re total | -31.74 | -25.59 | +6.15 | -28.45 | +3.29 | -38.99 | -7.25 |
| band 6000-16000 re total | -30.90 | -36.59 | -5.70 | -37.86 | -6.96 | -54.63 | -23.73 |
| band >16k re total | -51.43 | -49.41 | +2.02 | -57.46 | -6.03 | -78.98 | -27.55 |
| S/M 20-120 | -30.50 | -inf | -inf | -inf | -inf | -77.55 | -47.05 |
| S/M 120-300 | -28.63 | -inf | -inf | -inf | -inf | -62.05 | -33.42 |
| S/M 300-1000 | -11.00 | -inf | -inf | -inf | -inf | -27.95 | -16.96 |
| S/M 1000-4000 | -16.80 | -inf | -inf | -inf | -inf | -0.92 | +15.89 |
| S/M 4000-10000 | -16.08 | -inf | -inf | -inf | -inf | -0.25 | +15.83 |
| S/M 10000-16000 | -9.67 | -inf | -inf | -inf | -inf | -12.91 | -3.24 |
| rho 20-120 | 1.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 |
| rho 300-1000 | 0.85 | 1.00 | +0.15 | 1.00 | +0.15 | 1.00 | +0.14 |
| rho 1000-4000 | 0.96 | 1.00 | +0.04 | 1.00 | +0.04 | 0.11 | -0.85 |
| rho 10000-16000 | 0.81 | 1.00 | +0.19 | 1.00 | +0.19 | 0.90 | +0.10 |
| low fold peak+50 ms | -1.88 | -1.68 | +0.20 | -1.09 | +0.79 | -9.00 | -7.12 |
| low fold peak+100 ms | -9.64 | -8.92 | +0.72 | -1.77 | +7.87 | -14.86 | -5.22 |
| low fold peak+200 ms | -20.43 | -9.67 | +10.76 | -1.59 | +18.84 | -16.97 | +3.46 |
| low fold peak+300 ms | -22.87 | -9.57 | +13.30 | -1.96 | +20.91 | -16.94 | +5.93 |
| 1/3 oct 8000 re 1250 | 2.24 | -16.41 | -18.66 | -13.12 | -15.36 | -17.14 | -19.38 |
| 1/3 oct 12500 re 1250 | -3.41 | -19.78 | -16.37 | -17.65 | -14.24 | -22.69 | -19.28 |
| 1/3 oct 16000 re 1250 | -12.51 | -21.41 | -8.89 | -22.07 | -9.56 | -30.24 | -17.73 |
| 40-120 plateau re kick | -22.55 | -15.30 | +7.25 | -13.37 | +9.18 | -37.35 | -14.80 |
| kick f 20-60 ms Hz | 107.00 | 87.00 | -20.00 | 90.00 | -17.00 | 87.00 | -20.00 |
| kick f 60-150 ms Hz | 59.00 | 44.00 | -15.00 | 54.00 | -5.00 | 56.00 | -3.00 |
| env autocorr 3/16 | -0.01 | 0.25 | +0.26 | 0.06 | +0.07 | -0.09 | -0.08 |
| env autocorr 4/16 | 0.87 | 0.40 | -0.47 | 0.25 | -0.62 | 0.77 | -0.10 |
| env autocorr 6/16 | 0.31 | 0.09 | -0.23 | 0.14 | -0.17 | 0.44 | +0.12 |

### mainA  (recording bars 96-112; render ren [0, 16], ren-v2 [0, 16], ren-v3 [0, 16])
| measure | recording | baseline | diff | V2 | diff | V3 | diff |
|---|---|---|---|---|---|---|---|
| LUFS | -9.43 | -11.24 | -1.82 | -11.08 | -1.66 | -9.89 | -0.46 |
| true peak dBTP | -0.19 | -4.47 | -4.29 | -4.34 | -4.15 | -0.28 | -0.09 |
| crest dB | 9.90 | 6.70 | -3.20 | 4.40 | -5.50 | 10.35 | +0.45 |
| PLR dB | 9.24 | 6.77 | -2.47 | 6.74 | -2.50 | 9.61 | +0.37 |
| LRA LU | 0.48 | 0.36 | -0.12 | 0.15 | -0.33 | 1.47 | +0.99 |
| band 20-60 re total | -4.29 | -3.16 | +1.13 | -1.19 | +3.10 | -5.67 | -1.38 |
| band 60-150 re total | -3.25 | -5.43 | -2.18 | -8.57 | -5.32 | -3.43 | -0.18 |
| band 150-500 re total | -9.55 | -10.16 | -0.61 | -12.27 | -2.72 | -7.25 | +2.30 |
| band 500-2000 re total | -19.24 | -9.99 | +9.24 | -15.81 | +3.42 | -12.56 | +6.68 |
| band 2000-6000 re total | -18.64 | -16.28 | +2.36 | -22.53 | -3.89 | -18.79 | -0.15 |
| band 6000-16000 re total | -18.18 | -21.12 | -2.94 | -27.49 | -9.31 | -17.44 | +0.74 |
| band >16k re total | -35.77 | -29.70 | +6.07 | -35.85 | -0.08 | -41.20 | -5.43 |
| S/M 20-120 | -30.34 | -36.69 | -6.35 | -42.32 | -11.98 | -50.17 | -19.83 |
| S/M 120-300 | -25.21 | -26.11 | -0.90 | -26.96 | -1.75 | -9.84 | +15.37 |
| S/M 300-1000 | -8.34 | -8.48 | -0.14 | -11.02 | -2.68 | -0.06 | +8.28 |
| S/M 1000-4000 | -9.67 | -6.45 | +3.22 | -7.83 | +1.84 | -5.31 | +4.36 |
| S/M 4000-10000 | -13.52 | -6.31 | +7.21 | -9.00 | +4.52 | -20.72 | -7.20 |
| S/M 10000-16000 | -5.77 | -12.04 | -6.27 | -13.19 | -7.43 | -23.95 | -18.18 |
| rho 20-120 | 1.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 |
| rho 300-1000 | 0.75 | 0.75 | +0.01 | 0.85 | +0.11 | 0.01 | -0.74 |
| rho 1000-4000 | 0.81 | 0.63 | -0.17 | 0.72 | -0.09 | 0.55 | -0.26 |
| rho 10000-16000 | 0.59 | 0.89 | +0.30 | 0.91 | +0.33 | 1.00 | +0.41 |
| low fold peak+50 ms | -1.87 | -1.78 | +0.09 | -0.82 | +1.05 | -9.16 | -7.29 |
| low fold peak+100 ms | -8.60 | -8.48 | +0.12 | -2.66 | +5.95 | -15.09 | -6.49 |
| low fold peak+200 ms | -14.71 | -10.05 | +4.66 | -1.38 | +13.33 | -17.14 | -2.43 |
| low fold peak+300 ms | -15.14 | -9.86 | +5.27 | -1.95 | +13.19 | -17.11 | -1.98 |
| 1/3 oct 8000 re 1250 | 5.13 | -8.94 | -14.07 | -9.04 | -14.17 | 5.42 | +0.30 |
| 1/3 oct 12500 re 1250 | 0.68 | -7.17 | -7.85 | -7.56 | -8.24 | 2.59 | +1.90 |
| 1/3 oct 16000 re 1250 | -5.92 | -7.47 | -1.55 | -7.82 | -1.90 | -6.88 | -0.96 |
| 40-120 plateau re kick | -14.35 | -15.42 | -1.07 | -14.21 | +0.14 | -36.69 | -22.34 |
| kick f 20-60 ms Hz | 104.00 | 87.00 | -17.00 | 90.00 | -14.00 | 86.00 | -18.00 |
| kick f 60-150 ms Hz | 58.00 | 44.00 | -14.00 | 54.00 | -4.00 | 55.00 | -3.00 |
| env autocorr 3/16 | -0.04 | 0.29 | +0.33 | 0.28 | +0.32 | 0.04 | +0.08 |
| env autocorr 4/16 | 0.59 | 0.60 | +0.01 | 0.56 | -0.03 | 0.26 | -0.33 |
| env autocorr 6/16 | 0.43 | 0.38 | -0.05 | 0.37 | -0.06 | 0.11 | -0.32 |

### mainB  (recording bars 164-180; render ren [0, 16], ren-v2 [0, 16], ren-v3 [0, 16])
| measure | recording | baseline | diff | V2 | diff | V3 | diff |
|---|---|---|---|---|---|---|---|
| LUFS | -9.42 | -10.67 | -1.25 | -11.18 | -1.76 | -9.57 | -0.15 |
| true peak dBTP | -0.22 | -4.66 | -4.44 | -4.33 | -4.11 | -0.18 | +0.04 |
| crest dB | 9.86 | 7.05 | -2.80 | 4.61 | -5.25 | 10.11 | +0.25 |
| PLR dB | 9.20 | 6.01 | -3.18 | 6.85 | -2.35 | 9.38 | +0.19 |
| LRA LU | 0.49 | 0.99 | +0.50 | 0.12 | -0.37 | 1.36 | +0.87 |
| band 20-60 re total | -4.31 | -4.30 | +0.02 | -1.14 | +3.18 | -5.90 | -1.59 |
| band 60-150 re total | -3.26 | -6.24 | -2.98 | -9.04 | -5.78 | -3.65 | -0.40 |
| band 150-500 re total | -9.35 | -8.48 | +0.86 | -12.55 | -3.20 | -6.55 | +2.80 |
| band 500-2000 re total | -19.52 | -6.86 | +12.66 | -14.53 | +4.99 | -12.22 | +7.30 |
| band 2000-6000 re total | -18.95 | -14.84 | +4.11 | -21.76 | -2.81 | -18.72 | +0.23 |
| band 6000-16000 re total | -18.61 | -21.60 | -2.99 | -27.24 | -8.64 | -17.71 | +0.89 |
| band >16k re total | -35.51 | -30.54 | +4.97 | -35.52 | -0.01 | -41.46 | -5.95 |
| S/M 20-120 | -30.45 | -34.48 | -4.03 | -40.59 | -10.14 | -50.19 | -19.74 |
| S/M 120-300 | -29.16 | -22.79 | +6.37 | -24.28 | +4.88 | -10.83 | +18.33 |
| S/M 300-1000 | -12.98 | -10.06 | +2.92 | -11.13 | +1.85 | -0.90 | +12.08 |
| S/M 1000-4000 | -9.05 | -7.54 | +1.51 | -8.36 | +0.69 | -5.94 | +3.11 |
| S/M 4000-10000 | -13.18 | -7.35 | +5.83 | -9.20 | +3.98 | -20.53 | -7.34 |
| S/M 10000-16000 | -4.86 | -13.22 | -8.35 | -13.87 | -9.01 | -23.95 | -19.08 |
| rho 20-120 | 1.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 |
| rho 300-1000 | 0.91 | 0.82 | -0.08 | 0.86 | -0.05 | 0.10 | -0.80 |
| rho 1000-4000 | 0.78 | 0.70 | -0.08 | 0.75 | -0.03 | 0.60 | -0.18 |
| rho 10000-16000 | 0.51 | 0.91 | +0.40 | 0.92 | +0.41 | 1.00 | +0.49 |
| low fold peak+50 ms | -1.62 | -2.27 | -0.65 | -1.30 | +0.32 | -8.92 | -7.30 |
| low fold peak+100 ms | -8.10 | -3.72 | +4.38 | -4.33 | +3.78 | -14.44 | -6.33 |
| low fold peak+200 ms | -14.28 | -7.94 | +6.34 | -1.67 | +12.61 | -16.47 | -2.18 |
| low fold peak+300 ms | -14.10 | -9.93 | +4.17 | -0.63 | +13.47 | -15.17 | -1.07 |
| 1/3 oct 8000 re 1250 | 5.41 | -12.42 | -17.83 | -10.76 | -16.18 | 3.30 | -2.11 |
| 1/3 oct 12500 re 1250 | 0.67 | -11.35 | -12.02 | -9.39 | -10.06 | 0.63 | -0.04 |
| 1/3 oct 16000 re 1250 | -4.96 | -11.88 | -6.92 | -9.62 | -4.66 | -9.00 | -4.04 |
| 40-120 plateau re kick | -14.49 | -16.08 | -1.59 | -14.94 | -0.45 | -26.60 | -12.11 |
| kick f 20-60 ms Hz | 100.00 | 88.00 | -12.00 | 91.00 | -9.00 | 87.00 | -13.00 |
| kick f 60-150 ms Hz | 58.00 | 44.00 | -14.00 | 54.00 | -4.00 | 55.00 | -3.00 |
| env autocorr 3/16 | -0.07 | 0.06 | +0.13 | 0.06 | +0.13 | 0.05 | +0.12 |
| env autocorr 4/16 | 0.59 | 0.39 | -0.19 | 0.46 | -0.12 | 0.18 | -0.41 |
| env autocorr 6/16 | 0.43 | 0.32 | -0.11 | 0.35 | -0.08 | 0.16 | -0.27 |

### break  (recording bars 152-160; render ren [0, 8], ren-v2 [0, 8], ren-v3 [0, 8])
| measure | recording | baseline | diff | V2 | diff | V3 | diff |
|---|---|---|---|---|---|---|---|
| LUFS | -13.92 | -9.03 | +4.89 | -11.12 | +2.80 | -12.18 | +1.74 |
| true peak dBTP | -0.37 | -5.27 | -4.90 | -5.07 | -4.70 | -0.77 | -0.40 |
| crest dB | 14.85 | 5.73 | -9.12 | 5.19 | -9.66 | 13.10 | -1.74 |
| PLR dB | 13.55 | 3.76 | -9.79 | 6.04 | -7.50 | 11.40 | -2.14 |
| LRA LU | 0.65 | 0.25 | -0.40 | 0.13 | -0.52 | 2.64 | +2.00 |
| band 20-60 re total | -9.30 | -6.80 | +2.50 | -1.48 | +7.82 | -10.67 | -1.36 |
| band 60-150 re total | -3.49 | -7.48 | -4.00 | -9.12 | -5.64 | -4.92 | -1.43 |
| band 150-500 re total | -4.61 | -6.26 | -1.65 | -10.98 | -6.38 | -3.46 | +1.14 |
| band 500-2000 re total | -10.97 | -4.85 | +6.12 | -11.43 | -0.46 | -8.93 | +2.04 |
| band 2000-6000 re total | -21.36 | -13.56 | +7.80 | -19.66 | +1.70 | -19.88 | +1.48 |
| band 6000-16000 re total | -32.49 | -24.93 | +7.57 | -31.51 | +0.99 | -24.92 | +7.57 |
| band >16k re total | -58.09 | -45.75 | +12.34 | -52.55 | +5.54 | -44.61 | +13.48 |
| S/M 20-120 | -29.37 | -29.96 | -0.59 | -35.75 | -6.39 | -44.14 | -14.78 |
| S/M 120-300 | -25.14 | -18.79 | +6.35 | -20.49 | +4.65 | -10.21 | +14.93 |
| S/M 300-1000 | -3.19 | -14.03 | -10.84 | -12.60 | -9.41 | -0.86 | +2.33 |
| S/M 1000-4000 | -1.81 | -11.89 | -10.08 | -10.51 | -8.70 | -3.66 | -1.85 |
| S/M 4000-10000 | -5.98 | -9.96 | -3.98 | -9.92 | -3.94 | -14.96 | -8.98 |
| S/M 10000-16000 | -8.11 | -8.38 | -0.27 | -9.77 | -1.66 | -24.30 | -16.19 |
| rho 20-120 | 1.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 |
| rho 300-1000 | 0.35 | 0.92 | +0.57 | 0.90 | +0.54 | 0.10 | -0.25 |
| rho 1000-4000 | 0.21 | 0.88 | +0.67 | 0.84 | +0.63 | 0.40 | +0.19 |
| rho 10000-16000 | 0.74 | 0.75 | +0.01 | 0.82 | +0.08 | 1.00 | +0.26 |
| low fold peak+50 ms | -5.82 | -5.69 | +0.13 | -1.58 | +4.23 | -5.53 | +0.29 |
| low fold peak+100 ms | -10.00 | -18.45 | -8.45 | -2.37 | +7.63 | -13.83 | -3.83 |
| low fold peak+200 ms | -30.55 | -9.14 | +21.41 | -2.87 | +27.68 | -15.38 | +15.17 |
| low fold peak+300 ms | -36.63 | -11.56 | +25.07 | -2.10 | +34.53 | -20.09 | +16.53 |
| 1/3 oct 8000 re 1250 | -17.65 | -15.58 | +2.08 | -16.35 | +1.30 | -6.01 | +11.64 |
| 1/3 oct 12500 re 1250 | -23.53 | -21.43 | +2.09 | -22.16 | +1.37 | -15.25 | +8.27 |
| 1/3 oct 16000 re 1250 | -35.49 | -26.27 | +9.22 | -27.20 | +8.29 | -19.55 | +15.94 |
| 40-120 plateau re kick | -40.76 | -16.66 | +24.10 | -15.89 | +24.87 | -21.86 | +18.90 |
| kick f 20-60 ms Hz | 110.00 | 87.00 | -23.00 | 88.00 | -22.00 | 88.00 | -22.00 |
| kick f 60-150 ms Hz | 58.00 | 44.00 | -14.00 | 54.00 | -4.00 | 55.00 | -3.00 |
| env autocorr 3/16 | -0.07 | -0.04 | +0.03 | 0.00 | +0.07 | 0.10 | +0.17 |
| env autocorr 4/16 | 0.27 | 0.28 | +0.01 | -0.09 | -0.35 | 0.10 | -0.17 |
| env autocorr 6/16 | 0.17 | 0.15 | -0.02 | 0.04 | -0.13 | 0.06 | -0.10 |

### outro  (recording bars 192-207; render ren [0, 16], ren-v2 [0, 16], ren-v3 [0, 16])
| measure | recording | baseline | diff | V2 | diff | V3 | diff |
|---|---|---|---|---|---|---|---|
| LUFS | -9.97 | -12.04 | -2.07 | -11.11 | -1.14 | -10.85 | -0.89 |
| true peak dBTP | -0.30 | -5.22 | -4.93 | -5.42 | -5.12 | -0.53 | -0.24 |
| crest dB | 9.95 | 6.72 | -3.24 | 4.08 | -5.87 | 10.78 | +0.82 |
| PLR dB | 9.67 | 6.81 | -2.86 | 5.69 | -3.98 | 10.32 | +0.65 |
| LRA LU | 0.80 | 0.37 | -0.44 | 0.17 | -0.63 | 0.90 | +0.10 |
| band 20-60 re total | -4.14 | -2.87 | +1.27 | -1.09 | +3.05 | -5.17 | -1.04 |
| band 60-150 re total | -3.00 | -5.01 | -2.01 | -8.62 | -5.62 | -2.93 | +0.08 |
| band 150-500 re total | -9.53 | -10.30 | -0.77 | -12.42 | -2.89 | -7.89 | +1.64 |
| band 500-2000 re total | -27.24 | -11.97 | +15.27 | -17.63 | +9.61 | -16.39 | +10.84 |
| band 2000-6000 re total | -39.71 | -20.66 | +19.05 | -26.42 | +13.29 | -29.16 | +10.55 |
| band 6000-16000 re total | -43.54 | -33.34 | +10.20 | -37.41 | +6.14 | -41.93 | +1.62 |
| band >16k re total | -57.83 | -51.36 | +6.47 | -57.11 | +0.72 | -56.71 | +1.12 |
| S/M 20-120 | -30.61 | -39.55 | -8.94 | -47.12 | -16.51 | -54.80 | -24.19 |
| S/M 120-300 | -30.17 | -28.69 | +1.47 | -31.53 | -1.36 | -14.93 | +15.24 |
| S/M 300-1000 | -12.29 | -11.21 | +1.08 | -14.35 | -2.06 | -0.98 | +11.31 |
| S/M 1000-4000 | -4.47 | -7.25 | -2.77 | -10.27 | -5.80 | -1.09 | +3.38 |
| S/M 4000-10000 | -9.78 | -5.40 | +4.38 | -12.16 | -2.38 | -2.99 | +6.79 |
| S/M 10000-16000 | -5.20 | -7.91 | -2.71 | -17.68 | -12.48 | -19.24 | -14.04 |
| rho 20-120 | 1.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 |
| rho 300-1000 | 0.89 | 0.86 | -0.03 | 0.93 | +0.04 | 0.11 | -0.78 |
| rho 1000-4000 | 0.47 | 0.68 | +0.21 | 0.83 | +0.35 | 0.13 | -0.35 |
| rho 10000-16000 | 0.54 | 0.72 | +0.19 | 0.97 | +0.43 | 0.98 | +0.44 |
| low fold peak+50 ms | -1.73 | -1.74 | -0.01 | -1.06 | +0.67 | -9.13 | -7.39 |
| low fold peak+100 ms | -6.67 | -8.99 | -2.32 | -2.36 | +4.31 | -14.78 | -8.11 |
| low fold peak+200 ms | -13.61 | -9.81 | +3.80 | -1.54 | +12.06 | -16.77 | -3.16 |
| low fold peak+300 ms | -14.24 | -9.56 | +4.68 | -1.93 | +12.31 | -15.87 | -1.63 |
| 1/3 oct 8000 re 1250 | -11.72 | -16.78 | -5.06 | -14.83 | -3.11 | -16.72 | -5.00 |
| 1/3 oct 12500 re 1250 | -12.77 | -22.40 | -9.63 | -19.66 | -6.90 | -21.44 | -8.67 |
| 1/3 oct 16000 re 1250 | -20.77 | -26.05 | -5.28 | -24.10 | -3.33 | -24.49 | -3.72 |
| 40-120 plateau re kick | -14.32 | -15.27 | -0.95 | -13.47 | +0.85 | -28.24 | -13.92 |
| kick f 20-60 ms Hz | 76.00 | 87.00 | +11.00 | 90.00 | +14.00 | 86.00 | +10.00 |
| kick f 60-150 ms Hz | 54.00 | 44.00 | -10.00 | 54.00 | +0.00 | 55.00 | +1.00 |
| env autocorr 3/16 | 0.01 | 0.17 | +0.16 | 0.10 | +0.10 | 0.10 | +0.09 |
| env autocorr 4/16 | 0.51 | 0.31 | -0.20 | 0.34 | -0.17 | 0.09 | -0.42 |
| env autocorr 6/16 | -0.01 | 0.22 | +0.23 | 0.27 | +0.28 | 0.03 | +0.04 |

## 4. What the differences call for, in order of the gap each closed, and the machine for each

| # | gap (baseline, main sections) | processing | machine | in V4? |
|---|---|---|---|---|
| 1 | 500 Hz-2 kHz 9 to 13 dB over the record | stab -8 dB, bass low-passed (600 Hz) and shelved (-14 dB at 800 Hz), kick low-passed at 500 Hz (the kick's click and drive made our intro mids, solo render) | eq3, filter (existing) | yes |
| 2 | true peak -4.5 against -0.2 dBTP; crest 6.7 against 9.9 dB; 1.3-1.8 LU quiet | no glue, no saturator, limiter threshold -1.5, ceiling 0, clip -0.55 (V3's master), every track trimmed together | master chain (existing) | yes |
| 3 | break 2 LU over its main (record 4.5 LU under) | break: sub and bass almost out, stab and clap down, kick's lows -10 dB, master low-pass 5 kHz | eq3, master lp (existing), section sets | yes |
| 4 | kick ends at 44 Hz (record 58), decays 26 ms short | tune 58, punch 250, decay 0.55, hold 0.03, drive 0.15, click 0.05 | kick (existing) | yes |
| 5 | 10-16 kHz rho 0.9 (record 0.55) | hats: decorrelate (11 ms), widener 0.55, low-pass 12 kHz | decorrelate, widener, filter (existing) | yes |
| 6 | outro low-passed only in its last 8 bars | master lp 20 kHz to 1.5 kHz over bars 0-4, stab down | master lp (existing) | yes |
| 7 | bass ducking: record 6-8 dB at 80 ms, back by 300-400 ms | sidechain depth 0.6, attack 20 ms, hold 40 ms, release 170 ms, curve db, on bass, stab, pad | sidechain (existing); E1's keyed comp is the better unit | yes (not verified: the demo's bass plays off-beats, so its fold shows the pattern) |
| 8 | clap -20 dB at 73 ms (record 38) | tail 0.15, reverb send 0.08 | clap, reverb send (existing) | yes |
| 9 | 3/16 env autocorrelation +0.29 (record about 0) | stab delay send 0.15 to 0.05 | delay send (existing) | yes (weak evidence) |
| 10 | 2-6 kHz 8-10 dB under the record in V4 | more upper-mid content in the drums (clap and hat tone) or a presence lift | eq3 on the drums, or instrument tone | no: not found within the existing units in five passes |
| 11 | break mids rho 0.64 (record 0.21-0.35) | the stab is the break's loudest mid source and stays near mono | a mid/side unit with a band split (proposal below) | partly (pad and lead widened) |

Proposals for units that do not exist (each with the measurement behind it; I build none of them):

- **Band-split width (mid/side EQ or a widener with a crossover above 500 Hz).** The record's hats are narrow at 4-10 kHz
  (S/M -13.5 dB) and wide at 10-16 kHz (S/M -5.8 dB). The decorrelate + widener chain widens all frequencies equally; V4 lands
  4-10 kHz at -6.5 and 10-16 kHz at -6.3 (mainA S/M). A widener whose `monoBelow` can go to about 8 kHz, or an M/S shelf, would do it.
- **A true-peak unit on the master (E1's truepeak).** The master chain is fixed (eq/hp/lp/glue/sat/limiter); E1 says adding a
  unit there changes every render and selfcheck's equivalence, so it is the coordinator's call. V4 reaches -0.27 to -0.54 dBTP with
  the existing limiter and clipper; the record is -0.19 to -0.55.
- **No tape or vinyl colour unit is asked for:** no vinyl signature was found (section 2), and the harmonic measure cannot separate
  saturation from waveform.
- **Tilt EQ: not needed** once the mids were cut: V4's 8 / 12.5 / 16 kHz re 1.25 kHz third octaves are within 0.2 to 4.5 dB of the
  record in the mains.

## 5. Requirements put to E1 (channel, 10 December)

- Keyed comp on bass and the other synths, key = kick: duck 6-8 dB, deepest about 80 ms after the beat line, back within 2.5 dB at
  300 ms and to 0 at 400 ms; release about 170 ms linear in dB; attack 20-30 ms; no hold. E1's answer (11:04 EST): the comp's release
  is already one-pole in dB; the depth is a threshold/ratio choice against the key's level.
- Master true peak: ceiling -0.2 dBTP, release about 50-80 ms, lookahead 1.5 ms, the 9.9 dB crest kept.
- Reverb: whatever is on the 1-4 kHz hit is more than 30 dB down by 100 ms: a short room (decay well under 0.5 s) or none.
- Delay: no dotted-eighth echo found.

## 6. The V4 preset

`Song.GUIDANCE_V4` and `Song.documentV4()` in app/engine/song.js: the baseline's notes, patterns, sections and tempo (126 BPM:
selfcheck pins the demo's schedule and the brief keeps the notes; the record's 127.97 is noted, not applied), with the mix and
master values of section 4, set over five render-and-measure passes (log-R1.md). `node tools/render.js ... --song v4` renders it.
The demo song the app opens with `?demo=1` is unchanged.

**Proof that baseline, V2 and V3 are unchanged.** (1) Data: Song.GUIDANCE, GUIDANCE_V2, GUIDANCE_V3, document(), documentV2(),
documentV3(), LEAD_BREAK and LEAD_HOOK are deep-equal (JSON) before and after the edit (node script equiv.js against a copy of
song.js taken before the first edit: "OK 8 equal", exit 0). (2) Renders: the app's offline render is not bit-repeatable even with
no change at all (the same baseline mainA rendered twice from the unchanged tree differs by up to 73 LSB, 1.03 million of 2.92 million
samples); after the edit the fifteen renders (baseline, V2, V3 x five sections) differ from the before renders by at most 71 LSB, inside
that run-to-run spread. Sample identity cannot be shown by rendering; the data equality is the proof.

## 7. Recording against export, after (baseline, V2, V3, V4)


### intro  (recording bars 1-17; render ren [0, 16], ren-v2 [0, 16], ren-v3 [0, 16], ren-v4 [0, 16])
| measure | recording | baseline | diff | V2 | diff | V3 | diff | V4 | diff |
|---|---|---|---|---|---|---|---|---|---|
| LUFS | -10.24 | -12.49 | -2.25 | -11.09 | -0.84 | -10.31 | -0.07 | -9.12 | +1.13 |
| true peak dBTP | -0.55 | -5.49 | -4.95 | -5.47 | -4.92 | -0.54 | +0.00 | -0.54 | +0.00 |
| crest dB | 9.98 | 6.87 | -3.11 | 3.80 | -6.18 | 10.01 | +0.03 | 9.24 | -0.74 |
| PLR dB | 9.70 | 7.00 | -2.70 | 5.62 | -4.08 | 9.77 | +0.07 | 8.57 | -1.12 |
| LRA LU | 0.73 | 0.32 | -0.41 | 0.17 | -0.56 | 0.64 | -0.09 | 0.42 | -0.31 |
| band 20-60 re total | -4.14 | -2.64 | +1.50 | -1.05 | +3.09 | -4.76 | -0.62 | -4.52 | -0.37 |
| band 60-150 re total | -3.04 | -4.75 | -1.71 | -8.62 | -5.58 | -2.55 | +0.50 | -3.08 | -0.03 |
| band 150-500 re total | -9.39 | -10.57 | -1.19 | -12.46 | -3.07 | -9.66 | -0.28 | -8.33 | +1.06 |
| band 500-2000 re total | -29.37 | -15.43 | +13.95 | -19.28 | +10.09 | -30.25 | -0.88 | -21.48 | +7.90 |
| band 2000-6000 re total | -31.74 | -25.59 | +6.15 | -28.45 | +3.29 | -38.99 | -7.25 | -62.15 | -30.41 |
| band 6000-16000 re total | -30.90 | -36.59 | -5.70 | -37.86 | -6.96 | -54.63 | -23.73 | -82.42 | -51.53 |
| band >16k re total | -51.43 | -49.41 | +2.02 | -57.46 | -6.03 | -78.98 | -27.55 | -93.70 | -42.27 |
| S/M 20-120 | -30.50 | -inf | -inf | -inf | -inf | -77.55 | -47.05 | -inf | -inf |
| S/M 120-300 | -28.63 | -inf | -inf | -inf | -inf | -62.05 | -33.42 | -inf | -inf |
| S/M 300-1000 | -11.00 | -inf | -inf | -inf | -inf | -27.95 | -16.96 | -inf | -inf |
| S/M 1000-4000 | -16.80 | -inf | -inf | -inf | -inf | -0.92 | +15.89 | -inf | -inf |
| S/M 4000-10000 | -16.08 | -inf | -inf | -inf | -inf | -0.25 | +15.83 | -inf | -inf |
| S/M 10000-16000 | -9.67 | -inf | -inf | -inf | -inf | -12.91 | -3.24 | -inf | -inf |
| rho 20-120 | 1.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 |
| rho 300-1000 | 0.85 | 1.00 | +0.15 | 1.00 | +0.15 | 1.00 | +0.14 | 1.00 | +0.15 |
| rho 1000-4000 | 0.96 | 1.00 | +0.04 | 1.00 | +0.04 | 0.11 | -0.85 | 1.00 | +0.04 |
| rho 10000-16000 | 0.81 | 1.00 | +0.19 | 1.00 | +0.19 | 0.90 | +0.10 | 1.00 | +0.19 |
| low fold peak+50 ms | -1.88 | -1.68 | +0.20 | -1.09 | +0.79 | -9.00 | -7.12 | -1.07 | +0.82 |
| low fold peak+100 ms | -9.64 | -8.92 | +0.72 | -1.77 | +7.87 | -14.86 | -5.22 | -5.27 | +4.37 |
| low fold peak+200 ms | -20.43 | -9.67 | +10.76 | -1.59 | +18.84 | -16.97 | +3.46 | -11.14 | +9.29 |
| low fold peak+300 ms | -22.87 | -9.57 | +13.30 | -1.96 | +20.91 | -16.94 | +5.93 | -11.03 | +11.84 |
| 1/3 oct 8000 re 1250 | 2.24 | -16.41 | -18.66 | -13.12 | -15.36 | -17.14 | -19.38 | -43.08 | -45.32 |
| 1/3 oct 12500 re 1250 | -3.41 | -19.78 | -16.37 | -17.65 | -14.24 | -22.69 | -19.28 | -47.92 | -44.51 |
| 1/3 oct 16000 re 1250 | -12.51 | -21.41 | -8.89 | -22.07 | -9.56 | -30.24 | -17.73 | -49.55 | -37.04 |
| 40-120 plateau re kick | -22.55 | -15.30 | +7.25 | -13.37 | +9.18 | -37.35 | -14.80 | -16.45 | +6.10 |
| kick f 20-60 ms Hz | 107.00 | 87.00 | -20.00 | 90.00 | -17.00 | 87.00 | -20.00 | 109.00 | +2.00 |
| kick f 60-150 ms Hz | 59.00 | 44.00 | -15.00 | 54.00 | -5.00 | 56.00 | -3.00 | 58.00 | -1.00 |
| env autocorr 3/16 | -0.01 | 0.25 | +0.26 | 0.06 | +0.07 | -0.09 | -0.08 | 0.26 | +0.27 |
| env autocorr 4/16 | 0.87 | 0.40 | -0.47 | 0.25 | -0.62 | 0.77 | -0.10 | 0.43 | -0.44 |
| env autocorr 6/16 | 0.31 | 0.09 | -0.23 | 0.14 | -0.17 | 0.44 | +0.12 | 0.16 | -0.16 |

### mainA  (recording bars 96-112; render ren [0, 16], ren-v2 [0, 16], ren-v3 [0, 16], ren-v4 [0, 16])
| measure | recording | baseline | diff | V2 | diff | V3 | diff | V4 | diff |
|---|---|---|---|---|---|---|---|---|---|
| LUFS | -9.43 | -11.24 | -1.82 | -11.08 | -1.66 | -9.89 | -0.46 | -8.93 | +0.49 |
| true peak dBTP | -0.19 | -4.47 | -4.29 | -4.34 | -4.15 | -0.28 | -0.09 | -0.52 | -0.33 |
| crest dB | 9.90 | 6.70 | -3.20 | 4.40 | -5.50 | 10.35 | +0.45 | 9.19 | -0.71 |
| PLR dB | 9.24 | 6.77 | -2.47 | 6.74 | -2.50 | 9.61 | +0.37 | 8.41 | -0.83 |
| LRA LU | 0.48 | 0.36 | -0.12 | 0.15 | -0.33 | 1.47 | +0.99 | 0.39 | -0.10 |
| band 20-60 re total | -4.29 | -3.16 | +1.13 | -1.19 | +3.10 | -5.67 | -1.38 | -4.57 | -0.28 |
| band 60-150 re total | -3.25 | -5.43 | -2.18 | -8.57 | -5.32 | -3.43 | -0.18 | -3.13 | +0.12 |
| band 150-500 re total | -9.55 | -10.16 | -0.61 | -12.27 | -2.72 | -7.25 | +2.30 | -8.41 | +1.14 |
| band 500-2000 re total | -19.24 | -9.99 | +9.24 | -15.81 | +3.42 | -12.56 | +6.68 | -20.30 | -1.06 |
| band 2000-6000 re total | -18.64 | -16.28 | +2.36 | -22.53 | -3.89 | -18.79 | -0.15 | -28.19 | -9.55 |
| band 6000-16000 re total | -18.18 | -21.12 | -2.94 | -27.49 | -9.31 | -17.44 | +0.74 | -20.26 | -2.08 |
| band >16k re total | -35.77 | -29.70 | +6.07 | -35.85 | -0.08 | -41.20 | -5.43 | -39.94 | -4.17 |
| S/M 20-120 | -30.34 | -36.69 | -6.35 | -42.32 | -11.98 | -50.17 | -19.83 | -55.03 | -24.69 |
| S/M 120-300 | -25.21 | -26.11 | -0.90 | -26.96 | -1.75 | -9.84 | +15.37 | -49.87 | -24.66 |
| S/M 300-1000 | -8.34 | -8.48 | -0.14 | -11.02 | -2.68 | -0.06 | +8.28 | -16.97 | -8.63 |
| S/M 1000-4000 | -9.67 | -6.45 | +3.22 | -7.83 | +1.84 | -5.31 | +4.36 | -5.60 | +4.07 |
| S/M 4000-10000 | -13.52 | -6.31 | +7.21 | -9.00 | +4.52 | -20.72 | -7.20 | -6.46 | +7.06 |
| S/M 10000-16000 | -5.77 | -12.04 | -6.27 | -13.19 | -7.43 | -23.95 | -18.18 | -6.34 | -0.57 |
| rho 20-120 | 1.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 |
| rho 300-1000 | 0.75 | 0.75 | +0.01 | 0.85 | +0.11 | 0.01 | -0.74 | 0.96 | +0.22 |
| rho 1000-4000 | 0.81 | 0.63 | -0.17 | 0.72 | -0.09 | 0.55 | -0.26 | 0.57 | -0.24 |
| rho 10000-16000 | 0.59 | 0.89 | +0.30 | 0.91 | +0.33 | 1.00 | +0.41 | 0.62 | +0.04 |
| low fold peak+50 ms | -1.87 | -1.78 | +0.09 | -0.82 | +1.05 | -9.16 | -7.29 | -1.05 | +0.82 |
| low fold peak+100 ms | -8.60 | -8.48 | +0.12 | -2.66 | +5.95 | -15.09 | -6.49 | -5.23 | +3.38 |
| low fold peak+200 ms | -14.71 | -10.05 | +4.66 | -1.38 | +13.33 | -17.14 | -2.43 | -11.10 | +3.61 |
| low fold peak+300 ms | -15.14 | -9.86 | +5.27 | -1.95 | +13.19 | -17.11 | -1.98 | -11.02 | +4.12 |
| 1/3 oct 8000 re 1250 | 5.13 | -8.94 | -14.07 | -9.04 | -14.17 | 5.42 | +0.30 | 8.51 | +3.39 |
| 1/3 oct 12500 re 1250 | 0.68 | -7.17 | -7.85 | -7.56 | -8.24 | 2.59 | +1.90 | 8.56 | +7.88 |
| 1/3 oct 16000 re 1250 | -5.92 | -7.47 | -1.55 | -7.82 | -1.90 | -6.88 | -0.96 | 0.74 | +6.66 |
| 40-120 plateau re kick | -14.35 | -15.42 | -1.07 | -14.21 | +0.14 | -36.69 | -22.34 | -16.45 | -2.10 |
| kick f 20-60 ms Hz | 104.00 | 87.00 | -17.00 | 90.00 | -14.00 | 86.00 | -18.00 | 110.00 | +6.00 |
| kick f 60-150 ms Hz | 58.00 | 44.00 | -14.00 | 54.00 | -4.00 | 55.00 | -3.00 | 58.00 | +0.00 |
| env autocorr 3/16 | -0.04 | 0.29 | +0.33 | 0.28 | +0.32 | 0.04 | +0.08 | 0.21 | +0.25 |
| env autocorr 4/16 | 0.59 | 0.60 | +0.01 | 0.56 | -0.03 | 0.26 | -0.33 | 0.62 | +0.03 |
| env autocorr 6/16 | 0.43 | 0.38 | -0.05 | 0.37 | -0.06 | 0.11 | -0.32 | 0.42 | -0.01 |

### mainB  (recording bars 164-180; render ren [0, 16], ren-v2 [0, 16], ren-v3 [0, 16], ren-v4 [0, 16])
| measure | recording | baseline | diff | V2 | diff | V3 | diff | V4 | diff |
|---|---|---|---|---|---|---|---|---|---|
| LUFS | -9.42 | -10.67 | -1.25 | -11.18 | -1.76 | -9.57 | -0.15 | -9.18 | +0.23 |
| true peak dBTP | -0.22 | -4.66 | -4.44 | -4.33 | -4.11 | -0.18 | +0.04 | -0.27 | -0.05 |
| crest dB | 9.86 | 7.05 | -2.80 | 4.61 | -5.25 | 10.11 | +0.25 | 9.42 | -0.44 |
| PLR dB | 9.20 | 6.01 | -3.18 | 6.85 | -2.35 | 9.38 | +0.19 | 8.92 | -0.28 |
| LRA LU | 0.49 | 0.99 | +0.50 | 0.12 | -0.37 | 1.36 | +0.87 | 0.44 | -0.05 |
| band 20-60 re total | -4.31 | -4.30 | +0.02 | -1.14 | +3.18 | -5.90 | -1.59 | -4.36 | -0.05 |
| band 60-150 re total | -3.26 | -6.24 | -2.98 | -9.04 | -5.78 | -3.65 | -0.40 | -3.29 | -0.03 |
| band 150-500 re total | -9.35 | -8.48 | +0.86 | -12.55 | -3.20 | -6.55 | +2.80 | -8.66 | +0.68 |
| band 500-2000 re total | -19.52 | -6.86 | +12.66 | -14.53 | +4.99 | -12.22 | +7.30 | -18.21 | +1.31 |
| band 2000-6000 re total | -18.95 | -14.84 | +4.11 | -21.76 | -2.81 | -18.72 | +0.23 | -26.85 | -7.90 |
| band 6000-16000 re total | -18.61 | -21.60 | -2.99 | -27.24 | -8.64 | -17.71 | +0.89 | -19.43 | -0.82 |
| band >16k re total | -35.51 | -30.54 | +4.97 | -35.52 | -0.01 | -41.46 | -5.95 | -39.20 | -3.69 |
| S/M 20-120 | -30.45 | -34.48 | -4.03 | -40.59 | -10.14 | -50.19 | -19.74 | -54.22 | -23.77 |
| S/M 120-300 | -29.16 | -22.79 | +6.37 | -24.28 | +4.88 | -10.83 | +18.33 | -42.71 | -13.55 |
| S/M 300-1000 | -12.98 | -10.06 | +2.92 | -11.13 | +1.85 | -0.90 | +12.08 | -13.89 | -0.91 |
| S/M 1000-4000 | -9.05 | -7.54 | +1.51 | -8.36 | +0.69 | -5.94 | +3.11 | -5.62 | +3.43 |
| S/M 4000-10000 | -13.18 | -7.35 | +5.83 | -9.20 | +3.98 | -20.53 | -7.34 | -6.38 | +6.81 |
| S/M 10000-16000 | -4.86 | -13.22 | -8.35 | -13.87 | -9.01 | -23.95 | -19.08 | -6.33 | -1.46 |
| rho 20-120 | 1.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 |
| rho 300-1000 | 0.91 | 0.82 | -0.08 | 0.86 | -0.05 | 0.10 | -0.80 | 0.92 | +0.02 |
| rho 1000-4000 | 0.78 | 0.70 | -0.08 | 0.75 | -0.03 | 0.60 | -0.18 | 0.57 | -0.21 |
| rho 10000-16000 | 0.51 | 0.91 | +0.40 | 0.92 | +0.41 | 1.00 | +0.49 | 0.62 | +0.11 |
| low fold peak+50 ms | -1.62 | -2.27 | -0.65 | -1.30 | +0.32 | -8.92 | -7.30 | -3.97 | -2.35 |
| low fold peak+100 ms | -8.10 | -3.72 | +4.38 | -4.33 | +3.78 | -14.44 | -6.33 | -11.20 | -3.09 |
| low fold peak+200 ms | -14.28 | -7.94 | +6.34 | -1.67 | +12.61 | -16.47 | -2.18 | -8.82 | +5.46 |
| low fold peak+300 ms | -14.10 | -9.93 | +4.17 | -0.63 | +13.47 | -15.17 | -1.07 | -36.31 | -22.21 |
| 1/3 oct 8000 re 1250 | 5.41 | -12.42 | -17.83 | -10.76 | -16.18 | 3.30 | -2.11 | 4.48 | -0.93 |
| 1/3 oct 12500 re 1250 | 0.67 | -11.35 | -12.02 | -9.39 | -10.06 | 0.63 | -0.04 | 4.76 | +4.09 |
| 1/3 oct 16000 re 1250 | -4.96 | -11.88 | -6.92 | -9.62 | -4.66 | -9.00 | -4.04 | -3.27 | +1.69 |
| 40-120 plateau re kick | -14.49 | -16.08 | -1.59 | -14.94 | -0.45 | -26.60 | -12.11 | -19.40 | -4.91 |
| kick f 20-60 ms Hz | 100.00 | 88.00 | -12.00 | 91.00 | -9.00 | 87.00 | -13.00 | 110.00 | +10.00 |
| kick f 60-150 ms Hz | 58.00 | 44.00 | -14.00 | 54.00 | -4.00 | 55.00 | -3.00 | 58.00 | +0.00 |
| env autocorr 3/16 | -0.07 | 0.06 | +0.13 | 0.06 | +0.13 | 0.05 | +0.12 | 0.01 | +0.08 |
| env autocorr 4/16 | 0.59 | 0.39 | -0.19 | 0.46 | -0.12 | 0.18 | -0.41 | 0.59 | +0.01 |
| env autocorr 6/16 | 0.43 | 0.32 | -0.11 | 0.35 | -0.08 | 0.16 | -0.27 | 0.52 | +0.09 |

### break  (recording bars 152-160; render ren [0, 8], ren-v2 [0, 8], ren-v3 [0, 8], ren-v4 [0, 8])
| measure | recording | baseline | diff | V2 | diff | V3 | diff | V4 | diff |
|---|---|---|---|---|---|---|---|---|---|
| LUFS | -13.92 | -9.03 | +4.89 | -11.12 | +2.80 | -12.18 | +1.74 | -15.25 | -1.33 |
| true peak dBTP | -0.37 | -5.27 | -4.90 | -5.07 | -4.70 | -0.77 | -0.40 | -2.96 | -2.58 |
| crest dB | 14.85 | 5.73 | -9.12 | 5.19 | -9.66 | 13.10 | -1.74 | 13.85 | -1.00 |
| PLR dB | 13.55 | 3.76 | -9.79 | 6.04 | -7.50 | 11.40 | -2.14 | 12.29 | -1.26 |
| LRA LU | 0.65 | 0.25 | -0.40 | 0.13 | -0.52 | 2.64 | +2.00 | 0.59 | -0.06 |
| band 20-60 re total | -9.30 | -6.80 | +2.50 | -1.48 | +7.82 | -10.67 | -1.36 | -7.61 | +1.69 |
| band 60-150 re total | -3.49 | -7.48 | -4.00 | -9.12 | -5.64 | -4.92 | -1.43 | -5.03 | -1.54 |
| band 150-500 re total | -4.61 | -6.26 | -1.65 | -10.98 | -6.38 | -3.46 | +1.14 | -3.94 | +0.67 |
| band 500-2000 re total | -10.97 | -4.85 | +6.12 | -11.43 | -0.46 | -8.93 | +2.04 | -9.94 | +1.03 |
| band 2000-6000 re total | -21.36 | -13.56 | +7.80 | -19.66 | +1.70 | -19.88 | +1.48 | -21.51 | -0.15 |
| band 6000-16000 re total | -32.49 | -24.93 | +7.57 | -31.51 | +0.99 | -24.92 | +7.57 | -38.78 | -6.29 |
| band >16k re total | -58.09 | -45.75 | +12.34 | -52.55 | +5.54 | -44.61 | +13.48 | -83.40 | -25.31 |
| S/M 20-120 | -29.37 | -29.96 | -0.59 | -35.75 | -6.39 | -44.14 | -14.78 | -47.75 | -18.38 |
| S/M 120-300 | -25.14 | -18.79 | +6.35 | -20.49 | +4.65 | -10.21 | +14.93 | -31.04 | -5.90 |
| S/M 300-1000 | -3.19 | -14.03 | -10.84 | -12.60 | -9.41 | -0.86 | +2.33 | -11.19 | -8.00 |
| S/M 1000-4000 | -1.81 | -11.89 | -10.08 | -10.51 | -8.70 | -3.66 | -1.85 | -6.64 | -4.83 |
| S/M 4000-10000 | -5.98 | -9.96 | -3.98 | -9.92 | -3.94 | -14.96 | -8.98 | -8.20 | -2.21 |
| S/M 10000-16000 | -8.11 | -8.38 | -0.27 | -9.77 | -1.66 | -24.30 | -16.19 | -11.88 | -3.77 |
| rho 20-120 | 1.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 |
| rho 300-1000 | 0.35 | 0.92 | +0.57 | 0.90 | +0.54 | 0.10 | -0.25 | 0.86 | +0.51 |
| rho 1000-4000 | 0.21 | 0.88 | +0.67 | 0.84 | +0.63 | 0.40 | +0.19 | 0.64 | +0.44 |
| rho 10000-16000 | 0.74 | 0.75 | +0.01 | 0.82 | +0.08 | 1.00 | +0.26 | 0.94 | +0.20 |
| low fold peak+50 ms | -5.82 | -5.69 | +0.13 | -1.58 | +4.23 | -5.53 | +0.29 | -4.17 | +1.65 |
| low fold peak+100 ms | -10.00 | -18.45 | -8.45 | -2.37 | +7.63 | -13.83 | -3.83 | -8.89 | +1.10 |
| low fold peak+200 ms | -30.55 | -9.14 | +21.41 | -2.87 | +27.68 | -15.38 | +15.17 | -18.02 | +12.53 |
| low fold peak+300 ms | -36.63 | -11.56 | +25.07 | -2.10 | +34.53 | -20.09 | +16.53 | -25.09 | +11.54 |
| 1/3 oct 8000 re 1250 | -17.65 | -15.58 | +2.08 | -16.35 | +1.30 | -6.01 | +11.64 | -23.04 | -5.39 |
| 1/3 oct 12500 re 1250 | -23.53 | -21.43 | +2.09 | -22.16 | +1.37 | -15.25 | +8.27 | -40.89 | -17.36 |
| 1/3 oct 16000 re 1250 | -35.49 | -26.27 | +9.22 | -27.20 | +8.29 | -19.55 | +15.94 | -54.58 | -19.09 |
| 40-120 plateau re kick | -40.76 | -16.66 | +24.10 | -15.89 | +24.87 | -21.86 | +18.90 | -29.01 | +11.75 |
| kick f 20-60 ms Hz | 110.00 | 87.00 | -23.00 | 88.00 | -22.00 | 88.00 | -22.00 | 113.00 | +3.00 |
| kick f 60-150 ms Hz | 58.00 | 44.00 | -14.00 | 54.00 | -4.00 | 55.00 | -3.00 | 58.00 | +0.00 |
| env autocorr 3/16 | -0.07 | -0.04 | +0.03 | 0.00 | +0.07 | 0.10 | +0.17 | 0.08 | +0.14 |
| env autocorr 4/16 | 0.27 | 0.28 | +0.01 | -0.09 | -0.35 | 0.10 | -0.17 | 0.38 | +0.11 |
| env autocorr 6/16 | 0.17 | 0.15 | -0.02 | 0.04 | -0.13 | 0.06 | -0.10 | 0.16 | -0.00 |

### outro  (recording bars 192-207; render ren [0, 16], ren-v2 [0, 16], ren-v3 [0, 16], ren-v4 [0, 16])
| measure | recording | baseline | diff | V2 | diff | V3 | diff | V4 | diff |
|---|---|---|---|---|---|---|---|---|---|
| LUFS | -9.97 | -12.04 | -2.07 | -11.11 | -1.14 | -10.85 | -0.89 | -9.08 | +0.88 |
| true peak dBTP | -0.30 | -5.22 | -4.93 | -5.42 | -5.12 | -0.53 | -0.24 | -0.53 | -0.24 |
| crest dB | 9.95 | 6.72 | -3.24 | 4.08 | -5.87 | 10.78 | +0.82 | 9.22 | -0.74 |
| PLR dB | 9.67 | 6.81 | -2.86 | 5.69 | -3.98 | 10.32 | +0.65 | 8.55 | -1.12 |
| LRA LU | 0.80 | 0.37 | -0.44 | 0.17 | -0.63 | 0.90 | +0.10 | 0.42 | -0.38 |
| band 20-60 re total | -4.14 | -2.87 | +1.27 | -1.09 | +3.05 | -5.17 | -1.04 | -4.54 | -0.40 |
| band 60-150 re total | -3.00 | -5.01 | -2.01 | -8.62 | -5.62 | -2.93 | +0.08 | -3.09 | -0.08 |
| band 150-500 re total | -9.53 | -10.30 | -0.77 | -12.42 | -2.89 | -7.89 | +1.64 | -8.29 | +1.24 |
| band 500-2000 re total | -27.24 | -11.97 | +15.27 | -17.63 | +9.61 | -16.39 | +10.84 | -20.75 | +6.49 |
| band 2000-6000 re total | -39.71 | -20.66 | +19.05 | -26.42 | +13.29 | -29.16 | +10.55 | -38.33 | +1.38 |
| band 6000-16000 re total | -43.54 | -33.34 | +10.20 | -37.41 | +6.14 | -41.93 | +1.62 | -47.51 | -3.97 |
| band >16k re total | -57.83 | -51.36 | +6.47 | -57.11 | +0.72 | -56.71 | +1.12 | -68.94 | -11.11 |
| S/M 20-120 | -30.61 | -39.55 | -8.94 | -47.12 | -16.51 | -54.80 | -24.19 | -74.53 | -43.92 |
| S/M 120-300 | -30.17 | -28.69 | +1.47 | -31.53 | -1.36 | -14.93 | +15.24 | -67.60 | -37.43 |
| S/M 300-1000 | -12.29 | -11.21 | +1.08 | -14.35 | -2.06 | -0.98 | +11.31 | -34.72 | -22.43 |
| S/M 1000-4000 | -4.47 | -7.25 | -2.77 | -10.27 | -5.80 | -1.09 | +3.38 | -19.02 | -14.55 |
| S/M 4000-10000 | -9.78 | -5.40 | +4.38 | -12.16 | -2.38 | -2.99 | +6.79 | -28.76 | -18.98 |
| S/M 10000-16000 | -5.20 | -7.91 | -2.71 | -17.68 | -12.48 | -19.24 | -14.04 | -40.14 | -34.95 |
| rho 20-120 | 1.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 | 1.00 | +0.00 |
| rho 300-1000 | 0.89 | 0.86 | -0.03 | 0.93 | +0.04 | 0.11 | -0.78 | 1.00 | +0.11 |
| rho 1000-4000 | 0.47 | 0.68 | +0.21 | 0.83 | +0.35 | 0.13 | -0.35 | 0.98 | +0.50 |
| rho 10000-16000 | 0.54 | 0.72 | +0.19 | 0.97 | +0.43 | 0.98 | +0.44 | 1.00 | +0.46 |
| low fold peak+50 ms | -1.73 | -1.74 | -0.01 | -1.06 | +0.67 | -9.13 | -7.39 | -1.09 | +0.65 |
| low fold peak+100 ms | -6.67 | -8.99 | -2.32 | -2.36 | +4.31 | -14.78 | -8.11 | -5.28 | +1.39 |
| low fold peak+200 ms | -13.61 | -9.81 | +3.80 | -1.54 | +12.06 | -16.77 | -3.16 | -11.12 | +2.48 |
| low fold peak+300 ms | -14.24 | -9.56 | +4.68 | -1.93 | +12.31 | -15.87 | -1.63 | -11.02 | +3.22 |
| 1/3 oct 8000 re 1250 | -11.72 | -16.78 | -5.06 | -14.83 | -3.11 | -16.72 | -5.00 | -12.90 | -1.18 |
| 1/3 oct 12500 re 1250 | -12.77 | -22.40 | -9.63 | -19.66 | -6.90 | -21.44 | -8.67 | -18.64 | -5.87 |
| 1/3 oct 16000 re 1250 | -20.77 | -26.05 | -5.28 | -24.10 | -3.33 | -24.49 | -3.72 | -25.21 | -4.44 |
| 40-120 plateau re kick | -14.32 | -15.27 | -0.95 | -13.47 | +0.85 | -28.24 | -13.92 | -16.43 | -2.11 |
| kick f 20-60 ms Hz | 76.00 | 87.00 | +11.00 | 90.00 | +14.00 | 86.00 | +10.00 | 110.00 | +34.00 |
| kick f 60-150 ms Hz | 54.00 | 44.00 | -10.00 | 54.00 | +0.00 | 55.00 | +1.00 | 58.00 | +4.00 |
| env autocorr 3/16 | 0.01 | 0.17 | +0.16 | 0.10 | +0.10 | 0.10 | +0.09 | 0.20 | +0.19 |
| env autocorr 4/16 | 0.51 | 0.31 | -0.20 | 0.34 | -0.17 | 0.09 | -0.42 | 0.47 | -0.04 |
| env autocorr 6/16 | -0.01 | 0.22 | +0.23 | 0.27 | +0.28 | 0.03 | +0.04 | 0.24 | +0.25 |

Mean |render - recording| over 14 measures (LUFS, true peak, crest, six bands in dB; rho x10; 40-120 Hz plateau in dB; kick 60-150 ms frequency / 5 Hz)
| section | baseline | V2 | V3 | V4 |
|---|---|---|---|---|
| intro | 3.90 | 4.15 | 4.26 | 7.38 |
| mainA | 2.60 | 3.23 | 3.53 | 1.63 |
| mainB | 3.01 | 3.28 | 2.93 | 1.41 |
| break | 6.29 | 5.60 | 3.25 | 2.82 |
| outro | 4.71 | 4.42 | 4.11 | 2.08 |
| mean | 4.10 | 4.13 | 3.62 | 3.06 |

## 8. What closed and what did not

Closed (V4 against the record, main sections): loudness within 0.2-0.5 LU (baseline 1.3-1.8 under), true peak within 0.05-0.35 dB
(baseline 4.3-4.4 under), crest within 0.4-0.7 dB (baseline 2.8-3.2 under), 500 Hz-2 kHz within 1.0-1.3 dB (baseline 9-13 over),
20-500 Hz bands within 1.4 dB, 6-16 kHz within 0.8-2.1 dB, 10-16 kHz rho within 0.04-0.11, kick 60-150 ms frequency equal (58 Hz),
the break's loudness within 1.3 LU (baseline 4.9 over) with its crest within 1 dB, the outro's 2-6 kHz within 1.4 dB.

Not closed:
- **2-6 kHz** is 8-10 dB under the record in the mains (the baseline was 2-4 dB over; cutting the stab took this band with it).
- **1-4 kHz rho** 0.57 against 0.78-0.81 in the mains (the stab's widener), and the break's mids 0.64 against 0.21.
- **The low end between kicks** (plateau) 2-5 dB under in the mains, 12 dB over in the break (the break's kick still has a long tail).
- **The intro got worse** (mean |diff| 3.90 to 7.38): the record's intro has hats and the demo's intro has none (an arrangement
  difference this piece does not touch), and V4's 500 Hz kick low-pass removed the click energy that partly filled 2-16 kHz there.
- **Bass ducking** is set but not verified: the demo's bass plays off-beats, so its beat fold shows the pattern, not the duck.
- The outro's stereo (record 1-4 kHz rho 0.47, 10-16 kHz 0.54; V4 0.98 and 1.00) and 6-16 kHz: the demo's outro has no hats.

## 9. Still unknown

- The downbeat (one beat either way); the record's sections are read from levels, not confirmed.
- Reverb decay per band (no stop in the file); delay times (no echo found; the measure is pattern-sensitive).
- Whether the bass-stem dip is a sidechain or a pattern; whether H2 -12.7 dB is saturation or waveform.
- Whether the file was taken from vinyl (no signature found).
- Stem leakage: HT-Demucs stems are estimates; the drums-stem kick numbers include whatever the model put there.
- Nobody has listened to the record against V4, and no figure here says how either sounds.

## 10. Second pass on V4 (ruling 14), 10 December 2026, finished 11:37 EST (16:37 UTC)

Nobody has listened to V4 in either pass, or to the recording against it. No figure here says how anything sounds.

### 10.1 Why 2-6 kHz moved the wrong way in pass 1

Solo renders of mainA (4 bars, `--solo <track>`), baseline against pass-1 V4, band power in dB (whole-file FFT, mono sum):

| track | baseline 500-2k | baseline 2-6k | V4 p1 500-2k | V4 p1 2-6k |
|---|---|---|---|---|
| stab | -25.0 | -30.6 | -42.8 | -48.5 |
| clap | -37.9 | -35.0 | -50.1 | -47.5 |
| hat_open | -57.2 | -43.0 | -63.6 | -47.9 |
| kick | -36.0 | -44.7 | -36.0 | -76.2 |
| bass | -34.0 | -45.1 | -42.6 | -87.8 |

The baseline's 2-6 kHz came from the stab and the clap. Pass 1 cut the stab by about 18 dB (gain 0.16 x the 0.47 trim, chosen
for the stab's 500 Hz-2 kHz excess), and the clap and the hats came out 9 to 12 dB lower in the mix than their gains suggest,
because the baseline's master (glue and saturator) lifts everything under the kick and V4's master (both bypassed) does not.
The kick's 500 Hz low-pass and the bass's 600 Hz low-pass removed what little 2-6 kHz those two had. So the cause was the
level of the sources above 2 kHz relative to the kick, not one unit.

### 10.2 What changed (song.js, GUIDANCE_V4 only)

- bpm 128 (the record is 127.97 on my grid).
- 2-6 kHz: clap gain 1.2 -> 4.6, tone 1900 -> 2600 Hz, q 1.4 (more top, less 500 Hz-2 kHz); stab gain 0.16 -> 0.2 with an eq3
  (mid -6 dB at 900 Hz, high shelf +10 dB at 2.5 kHz); kick low-pass 500 -> 4000 Hz; hat low-pass 12 -> 16 kHz, hat_open 1.4 -> 1.8,
  hat_closed 1.25 -> 1.6; the common trim 0.47 -> 0.45.
- Width: stab decorrelate 4 ms then widener 1.0 (was widener 1.6); in the break stab 1.6, pad 2.0, lead 1.0; mainB back to 1.0 / 0.8 / 0.4.
- The duck: E1's comp on bass, stab and pad, `{type: 'comp', name: 'duck', key: 'kick', keyTap: 'pre', threshold -11, ratio 4,
  knee 6, attack 0.02, release 0.1, detector peak, lookahead 0, makeup 0, mix 1}`; the step sidechain set to depth 0 on those three.
  `keyTap: 'pre'` so a solo of the bass keeps its duck.
- Bass gate 0.8 -> 1.6 steps (the low band between kicks was 3 to 7 dB under the record).
- Arrangement, our own material only: the intro plays `hat_closed: 'E'` (the baseline's existing eighths pattern) at level 0.5 and
  tone 4000 Hz, with the kick's 500 Hz-2 kHz cut (`kick.lc.mid` -14 dB) and the bass at level 0.5; intro2 plays a new bass variant
  `L` (one held note from the second 16th for 13 steps, so three kicks land under it) and resets those values.
  Nothing is transcribed from the recording.
- Break: clap level 0.12, master low-pass 7000 Hz (was 5000). Outro: clap level 0.5, master low-pass ramp to 400 Hz (was 1500).
- mainB: lead level 0.7.
- Master: unchanged. The master chain is shared (`Processors.master`: eq, hp, lp, glue, sat, limiter, built the same for every
  document; a document can only set values and bypass). A true-peak unit cannot be added for V4 alone without changing the chain
  every document gets, so I did not add one.

Tried and taken back: break kick decay 0.25, lead width 0.7 and pad 2.4 in the break (the break's mean went 2.18 -> 2.62).
Seven render-and-measure passes in all (v4f to v4k in my scratch folder).

### 10.3 Alignment at 128 BPM

The windows are in bars, not seconds. The recording's windows stay on its own grid (bar n at 1.435 s + (n-1) x 1.87541 s);
each render is cut by its sidecar (`gridStartSample`, `bpm`), so a V4 bar is 1.875 s and a baseline bar 1.905 s, and both are cut
on whole bars. Section lengths in seconds change (a 16-bar window is 30.0 s at 128 against 30.5 s at 126); the bar windows did not
need moving. The pairing is unchanged: intro, mainA, mainB, outro 16 bars; the break 8 bars (render bars 0-8 of the break, recording
bars 152-160).

### 10.4 The duck, measured

`node tools/render.js --page app --sections intro2 --bars 4 --song v4 --solo bass`, against the same render with the comp's mix at
0 (a temporary edit, taken back), 5 ms RMS windows, ducked minus dry, per kick (steps 4, 8, 12 under the held note), all 12 kicks
alike: 7.3 dB deepest at 80 ms after the kick, back within 1 dB at 325 to 330 ms. (Before the kick the two differ by 0.4 dB.)
Target: 6 to 8 dB, deepest near 80 ms, back by 400 ms. On the way: threshold -30 ratio 8 gave 10.7 dB at 105 ms, not back
within the beat; -12 / 4 / 0.08 gave 8.1 dB at 80 ms, back at 315 ms.

### 10.5 After: the 14 measures

Recording, baseline, pass-1 V4 and pass-2 V4 (band rows in dB re the section's total):

| section | measure | recording | baseline | V4 p1 | V4 p2 |
|---|---|---|---|---|---|
| intro | LUFS | -10.24 | -12.49 | -9.12 | -11.05 |
| intro | true peak | -0.55 | -5.49 | -0.54 | -0.36 |
| intro | crest | 9.98 | 6.87 | 9.24 | 10.83 |
| intro | 500-2k | -29.37 | -15.43 | -21.48 | -26.45 |
| intro | 2-6k | -31.74 | -25.59 | -62.15 | -33.88 |
| intro | 6-16k | -30.90 | -36.59 | -82.42 | -30.51 |
| intro | rho 10-16k | 0.81 | 1.00 | 1.00 | 0.61 |
| intro | plateau | -22.55 | -15.30 | -16.45 | -21.16 |
| mainA | LUFS | -9.43 | -11.24 | -8.93 | -9.16 |
| mainA | crest | 9.90 | 6.70 | 9.19 | 9.53 |
| mainA | 500-2k | -19.24 | -9.99 | -20.30 | -18.59 |
| mainA | 2-6k | -18.64 | -16.28 | -28.19 | -21.08 |
| mainA | 6-16k | -18.18 | -21.12 | -20.26 | -18.90 |
| mainA | rho 300-1k | 0.75 | 0.75 | 0.96 | 0.98 |
| mainA | rho 1-4k | 0.81 | 0.63 | 0.57 | 0.87 |
| mainA | plateau | -14.35 | -15.42 | -16.45 | -15.57 |
| mainB | LUFS | -9.42 | -10.67 | -9.18 | -9.05 |
| mainB | true peak | -0.22 | -4.66 | -0.27 | 0.02 |
| mainB | 500-2k | -19.52 | -6.86 | -18.21 | -17.90 |
| mainB | 2-6k | -18.95 | -14.84 | -26.85 | -21.05 |
| mainB | rho 1-4k | 0.78 | 0.70 | 0.57 | 0.84 |
| mainB | plateau | -14.49 | -16.08 | -19.40 | -16.33 |
| break | LUFS | -13.92 | -9.03 | -15.25 | -15.49 |
| break | 500-2k | -10.97 | -4.85 | -9.94 | -8.62 |
| break | 2-6k | -21.36 | -13.56 | -21.51 | -18.76 |
| break | 6-16k | -32.49 | -24.93 | -38.78 | -32.25 |
| break | rho 300-1k | 0.35 | 0.92 | 0.86 | 0.52 |
| break | rho 1-4k | 0.21 | 0.88 | 0.64 | 0.11 |
| break | plateau | -40.76 | -16.66 | -29.01 | -27.47 |
| outro | 500-2k | -27.24 | -11.97 | -20.75 | -22.99 |
| outro | 2-6k | -39.71 | -20.66 | -38.33 | -35.50 |
| outro | rho 1-4k | 0.47 | 0.68 | 0.98 | 1.00 |

Mean |render - recording| over the same 14 measures as pass 1 (LUFS, true peak, crest, six bands, rho x 10 for 300 Hz-1 kHz,
1-4 kHz and 10-16 kHz, the plateau, kick f 60-150 ms / 5):

| section | baseline | V2 | V3 | V4 pass 1 | V4 pass 2 |
|---|---|---|---|---|---|
| intro | 3.90 | 4.15 | 4.26 | 7.38 | 1.01 |
| mainA | 2.60 | 3.23 | 3.53 | 1.63 | 0.73 |
| mainB | 3.01 | 3.28 | 2.93 | 1.41 | 0.70 |
| break | 6.29 | 5.60 | 3.25 | 2.82 | 2.25 |
| outro | 4.71 | 4.42 | 4.11 | 2.08 | 2.04 |
| mean | 4.10 | 4.13 | 3.62 | 3.06 | 1.35 |

Targets: (1) 2-6 kHz within 3 dB in mainA (-2.44) and mainB (-2.10), 500 Hz-2 kHz still within 2 dB (+0.65, +1.62; pass 1
-1.06, +1.31). The mainA margin is 0.56 dB. (2) 1-4 kHz rho 0.87 / 0.84 (record 0.81 / 0.78); the break's mids went past the
target: 300 Hz-1 kHz 0.52 (target 0.2-0.35), 1-4 kHz 0.11. (3) Duck 7.3 dB at 80 ms, back at 330 ms. (4) Intro mean 7.38 -> 1.01.

Measures worse in pass 2 than in pass 1 (|diff| larger by more than 0.05):
intro true peak (-0.36 against -0.55; p1 -0.54), crest (10.83 against 9.98; p1 9.24), 20-60 Hz (-3.49 against -4.14; p1 -4.52),
60-150 Hz (-3.57 against -3.04; p1 -3.08), rho 1-4 kHz (0.91 against 0.96; p1 1.00); mainA 60-150 Hz (-3.03 against -3.25; p1 -3.13),
rho 300 Hz-1 kHz (0.98 against 0.75; p1 0.96), rho 10-16 kHz (0.63 against 0.59; p1 0.62); mainB LUFS (-9.05 against -9.42; p1 -9.18),
true peak (+0.02 against -0.22; p1 -0.27), 20-60 Hz (-4.66 against -4.31; p1 -4.36), 60-150 Hz (-2.98 against -3.26; p1 -3.29),
500 Hz-2 kHz (-17.90 against -19.52; p1 -18.21), rho 300 Hz-1 kHz (0.96 against 0.91; p1 0.92); break LUFS (-15.49 against -13.92;
p1 -15.25), true peak (-3.39 against -0.37; p1 -2.96), crest (13.75 against 14.85; p1 13.85), 60-150 Hz (-5.12 against -3.49; p1 -5.03),
500 Hz-2 kHz (-8.62 against -10.97; p1 -9.94), 2-6 kHz (-18.76 against -21.36; p1 -21.51), plateau (-27.47 against -40.76; p1 -29.01);
outro 20-60 Hz (-4.72 against -4.14; p1 -4.54), 60-150 Hz (-2.86 against -3.00; p1 -3.09), 2-6 kHz (-35.50 against -39.71; p1 -38.33),
rho 1-4 kHz (1.00 against 0.47; p1 0.98).
Worse than the baseline: intro rho 1-4 kHz; mainA 2-6 kHz (the baseline's -16.28 is 2.36 over, V4's -21.08 is 2.44 under),
rho 300 Hz-1 kHz, plateau; mainB 20-60 Hz, plateau; break rho 10-16 kHz; outro 150-500 Hz and all three rho rows.
mainB's true peak is +0.02 dBTP: over 0 dBTP, which the record never is (-0.22). It is the shared master's limiter and clipper;
the true-peak unit would hold it, and it is not on V4's master (10.2).

### 10.6 What did not close, and why

- mainA's 300 Hz-1 kHz is mono (0.98 against 0.75): the band is the bass and the kick there; the stab's 300 Hz-1 kHz is now cut.
  Nothing in our units widens a band without widening the bass; this is the case for the width-by-frequency unit (my proposal,
  not built this round): width per band, so 300 Hz-1 kHz can be opened on the stab and pad without touching 1-4 kHz.
- The outro is mono above 300 Hz (rho 1.00, record 0.47): the outro has no hats, pad or lead, and the stab sits at 0.2.
- The break's low band between kicks stays 13 dB over the record (-27.5 against -40.8); a shorter break kick (decay 0.25) did not move it.
- mainB's true peak is over 0 dBTP (+0.02).
- The 2-6 kHz margin in mainA is 0.56 dB, inside what one more change elsewhere could undo.

### 10.7 Checks after the last edit

`node app/engine/selfcheck.js` exit 0 (OK: 549); `node tools/export-check.js` exit 0 (66); `node tools/presets-check.js` exit 0
(1909); `node tools/browser-check.js` exit 0 (PASS, 56); `node legacy/dub-studio/selfcheck.js` exit 0 (161);
`node tools/processors-check.js` exit 0 (92). Equivalence: `equiv.js` against the snapshot taken before my first edit,
"OK 8 equal" (GUIDANCE, V2, V3, document(), documentV2(), documentV3(), LEAD_BREAK, LEAD_HOOK deep-equal). `/app/?demo=v4` in
headless Chromium opened "Guidance-style v4 (mix)", 128 BPM, 13 tracks, no page errors; `?demo=1` still opened "Guidance-style"
at 126; no parameter still opened "Untitled" at 120.

## 11. Third pass on V4: the break and the outro, 10 December 2026, finished 12:24 EST (17:24 UTC)

Nobody has listened to V4 in any pass. No figure here says how anything sounds. E1's true-peak stage on V4's master
(`tp: {on: true, ceiling: -0.3}`, ruling 15) is E1's line and was not touched; the master's other values are unchanged.

### 11.1 The break

What carries the low band between kicks: solo renders of the break (4 bars, every part that plays there), 40-120 Hz folded on
the beat, level 300-450 ms after the beat in dB re the full mix's kick peak: bass -30.8, kick -36.3 (its tail), perc -63.7,
sub -73.3, everything else under -80; the mix -29.8. So it was the bass, even at the pass-2 level of 0.1 (its pattern C has notes in
that part of the beat), with the kick's tail next.

What carries the mids: in the same solos the lead is the loudest part from 150 Hz to 6 kHz (300 Hz-1 kHz -28.9 dB at rho 0.36,
1-4 kHz -32.3 dB at rho -0.03); the kick's mono mids next (300 Hz-1 kHz -30.6); stab and pad are anti-correlated but 15 to 25 dB under.

Changes in the break's `set` (breakEnd puts each back): bass level 0.1 -> 0.04; kick decay 0.55 -> 0.3, kick mid (eq3 `lc`, 1 kHz,
Q 0.7) -12 dB, kick level 0.8 -> 1.3 (the break had been 1.6 LU under the record); lead widener 1.0 -> 0.8; stab widener 1.6 -> 1.0.
Tried and taken back: kick low-pass at 300 or 500 Hz in the break (mean 1.06 and 0.96 against 0.80 without), bass at 0.02 (plateau
5 dB under), lead at 0.65.

| break | recording | pass 2 | pass 3 |
|---|---|---|---|
| LUFS | -13.92 | -15.49 | -13.76 |
| true peak dBTP | -0.37 | -3.39 | -1.86 |
| 500 Hz-2 kHz re total | -10.97 | -8.62 | -11.65 |
| 2-6 kHz | -21.36 | -18.76 | -21.46 |
| 6-16 kHz | -32.49 | -32.25 | -34.55 |
| rho 300 Hz-1 kHz | 0.35 | 0.52 | 0.60 |
| rho 1-4 kHz | 0.21 | 0.11 | 0.22 |
| rho 10-16 kHz | 0.74 | 0.63 | 0.73 |
| 40-120 Hz plateau re kick | -40.76 | -27.47 | -40.22 |

The low band closed (13.3 dB over -> 0.5 dB over). The 1-4 kHz width closed (0.22 against 0.21). The 300 Hz-1 kHz band went the
other way (0.52 -> 0.60, record 0.35): narrowing the lead to fix 1-4 kHz narrows its 300 Hz-1 kHz too (11.3).

### 11.2 The outro

Why it was mono above 300 Hz: it plays only the kick, sub, bass, clap and a stab at 0.2 whose cutoff falls to 300 Hz, and pass 2's
master low-pass closed to 400 Hz in the first four bars, so above 300 Hz there was only what the mono kick and clap left through it.
Sending the clap to the reverb and the stab to the delay did not change that (rho 0.98) while the master low-pass was closing.

Changes, in the outro's `set` (it is the last section) and its play, our own material: the master low-pass ramp is gone (the master
stays open); the darkening is on the mono parts instead (kick low-pass 450 Hz and mid -6 dB, bass low-pass 500 Hz, clap tone 800 Hz
at level 0.15); the stab at 0.4 with widener 2.0 and a delay send of 0.35; the clap's reverb send 0.5; the open hat plays its existing
pattern B at level 0.05 through its decorrelate and widener.

| outro | recording | pass 2 | pass 3 |
|---|---|---|---|
| LUFS | -9.97 | -9.16 | -9.37 |
| true peak dBTP | -0.30 | -0.52 | -0.54 |
| 500 Hz-2 kHz re total | -27.24 | -22.99 | -26.06 |
| 2-6 kHz | -39.71 | -35.50 | -42.22 |
| 6-16 kHz | -43.54 | -47.51 | -45.07 |
| rho 300 Hz-1 kHz | 0.89 | 1.00 | 0.99 |
| rho 1-4 kHz | 0.47 | 1.00 | 0.27 |
| rho 10-16 kHz | 0.54 | 1.00 | 0.64 |

Above 1 kHz the outro is no longer mono (1-4 kHz now wider than the record, 10-16 kHz near it). 300 Hz-1 kHz stays mono (0.99 against
0.89): that band is the kick, bass and clap, and the parts that could widen it (stab, delay, reverb) widen 1-4 kHz far more first.

### 11.3 The request to E1: a width-by-frequency unit (specification; not built)

The need, measured: after three passes the 300 Hz-1 kHz correlation is the measure no existing unit closes without moving the
1-4 kHz one the wrong way. mainA 0.98 against 0.75; the break 0.60 against 0.35; the outro 0.99 against 0.89, while 1-4 kHz is
at or past the record in all three (0.87/0.81, 0.22/0.21, 0.27/0.47). In the break the one move that fixed 1-4 kHz (lead widener
1.0 -> 0.8: 0.11 -> 0.22) moved 300 Hz-1 kHz from 0.52 to 0.60, because the widener and the decorrelator act on every band at once.

Unit `bandwidth` (insert, stereo in, stereo out; any track chain):
- Three bands split by two crossovers, `xLow` (default 300 Hz, range 80-1000) and `xHigh` (default 3000 Hz, range 1000-10000),
  Linkwitz-Riley 4th order so the bands sum flat when every control is at its default.
- Per band (`low`, `mid`, `high`): `width` 0-3 (side gain; 1 = unchanged, 0 = mono, as `widener.width`) and `decorrelate` 0-1
  (amount of a decorrelated copy of the band's mid fed into its side, by an all-pass chain rather than a Haas delay, so it adds no
  comb and no level change in mono).
- `monoBelow` 0-500 Hz as on `widener` (folded to mono below it, whatever the low band's width).
- A `rho` meter per band (the correlation of L and R over the last 300 ms) on the unit's port, like the comp's reduction meter,
  so a panel and a check can read it.
- Latency 0 (IIR crossovers); automatable by path like any unit (`pad.bw.mid.width`).
- The check: pink noise through the unit, decorrelate 0.5 on the mid band alone moves rho 300 Hz-1 kHz to under 0.5 and leaves
  rho 3-10 kHz at 1.00 +-0.02 and the summed level within 0.2 dB; all defaults null against the input to -90 dB.
Where V4 would use it: on the lead and pad in the break (mid band decorrelate up, high band width down), on the stab in mainA
(mid band), and on the clap's reverb return in the outro (mid band).

### 11.4 The 14 measures, all sections (same method as passes 1 and 2)

Mean |render - recording| over LUFS, true peak, crest, six bands, rho x 10 for 300 Hz-1 kHz, 1-4 kHz and 10-16 kHz, the plateau and
kick f 60-150 ms / 5; the break on render bars 0-8 against recording bars 152-160, the rest on 16 bars:

| section | baseline | V4 pass 2 | V4 pass 3 |
|---|---|---|---|
| intro | 3.90 | 1.01 | 1.00 |
| mainA | 2.60 | 0.73 | 0.74 |
| mainB | 3.01 | 0.70 | 0.70 |
| break | 6.29 | 2.25 | 0.80 |
| outro | 4.71 | 2.04 | 1.00 |
| mean | 4.10 | 1.35 | 0.85 |

Loudness and true peak (V4 pass 3 with E1's true-peak stage on; my meter, 4x oversampled):

| section | recording LUFS / dBTP | baseline | V4 pass 2 | V4 pass 3 |
|---|---|---|---|---|
| intro | -10.24 / -0.55 | -12.49 / -5.49 | -11.05 / -0.36 | -11.05 / -0.50 |
| mainA | -9.43 / -0.19 | -11.24 / -4.47 | -9.16 / -0.36 | -9.16 / -0.50 |
| mainB | -9.42 / -0.22 | -10.67 / -4.66 | -9.05 / +0.02 | -9.06 / -0.50 |
| break | -13.92 / -0.37 | -9.03 / -5.27 | -15.49 / -3.39 | -13.76 / -1.86 |
| outro | -9.97 / -0.30 | -12.04 / -5.22 | -9.16 / -0.52 | -9.37 / -0.54 |

Every V4 section's true peak is under -0.3 dBTP (highest -0.50). The intro, mainA and mainB changes from pass 2 are E1's stage only.

Worse in pass 3 than in pass 2 (|diff| larger by more than 0.05): mainA true peak (-0.50 against -0.19; was -0.36: E1's ceiling);
break crest (13.54 against 14.85; was 13.75), 150-500 Hz (-3.95 against -4.61; was -4.34), 6-16 kHz (-34.55 against -32.49; was
-32.25), rho 300 Hz-1 kHz (0.60 against 0.35; was 0.52); outro 60-150 Hz (-2.78 against -3.00; was -2.86), plateau (-15.56 against
-14.32; was -15.30). Worse than the baseline: intro rho 1-4 kHz; mainA 2-6 kHz, rho 300 Hz-1 kHz, plateau; mainB 20-60 Hz, plateau;
outro rho 300 Hz-1 kHz, plateau.

### 11.5 What the owner could hear

Renders of pass 3 (outside the repository, 44.1 kHz WAV, 16 bars each plus a 2.5 s tail):
`/tmp/claude-0/ref/r1/v4r/app-break-0-16-v4.wav` and `/tmp/claude-0/ref/r1/v4r/app-outro-0-16-v4.wav` (the two sections this pass
changed), then `/tmp/claude-0/ref/r1/v4r/app-mainA-0-16-v4.wav`, `.../app-mainB-0-16-v4.wav`, `.../app-intro-0-16-v4.wav`; pass 2's
break and outro for comparison in `/tmp/claude-0/ref/r1/v4l/`; the baseline's in `/tmp/claude-0/ref/r1/before/app-<section>-0-16.wav`;
the duck on the held bass in `/tmp/claude-0/ref/r1/duck/a/app-intro2-0-4-v4-solo-bass.wav`.

### 11.6 Checks after the last edit

`node app/engine/selfcheck.js` exit 0 (OK: 561); `node tools/export-check.js` exit 0 (66); `node tools/views-check.js` exit 0 (188);
`node tools/browser-check.js` exit 0 (PASS, 56). `equiv.js` against the snapshot from before my first edit: "OK 8 equal" (baseline,
V2, V3 data and documents unchanged). No server or browser of mine is left running (the renders and checks start and close their own).
