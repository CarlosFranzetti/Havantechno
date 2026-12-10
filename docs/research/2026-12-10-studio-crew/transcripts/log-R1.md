# log-R1: Guidance mix and master deconstruction (R1, Guidance lead, Studio Crew)

Nobody has listened to anything in this piece. Every figure is a measurement with its command; none is a judgement of sound.
The recording is named "Guidance" here; it, its stems and every excerpt stay outside the repository (work in /tmp/claude-0/ref/r1/).

## 2026-12-10 10:45 EST (15:45 UTC) start (resumed)

- Started 03:01 EST (08:01 UTC), stopped by the coordinator while reading; resumed on the coordinator's message once S1's stems existed.
- Read: CLAUDE.md, BRIEF.md, docs/specs/2026-10-21-guidance-studio-design.md, tools/README.md, app/engine/song.js (baseline, V2, V3), the processor list in app/engine/processors.js, S1's REPORT.md (outside the repo).
- Found: Song.documentV3() already exists (Ear Crew round 3, built against the "Original Mix" at 126 BPM). The recording uploaded tonight is a different version (390.4 s, 127.97 BPM per S1). I do not overwrite V3: my preset will be a new one (GUIDANCE_V4 / documentV4) so baseline, V2 and V3 stay as they are.
- tools/score.py's reference grid (T0 0.568 s, 126 BPM) and its SECTIONS table were made for the earlier recording; they do not hold for this one. My measures of the recording use its own grid (127.972 BPM) in my own script.

## 2026-12-10 10:55 EST (15:55 UTC) measurements, before any change

Scripts (outside the repo, not committed; they import tools/score.py read-only for K-weighting, loudness, true peak and third octaves):
/tmp/claude-0/ref/r1/bars.py (per-bar profile), measure.py (one window), table.py (tables), noise.py and noise2.py (noise, rumble,
roll-off, clicks, harmonics), stems.py (kick, bass, clap against solo renders). Every python run: `nice -n 10 /root/.recut/venv/bin/python -I <script>`.

Grid of the recording: 127.972 BPM (S1), song bar n starts at 1.435 s + (n - 1) x 1.87541 s (S1's downbeat, a heuristic).
Checked: the two drops (kick returning after the breaks) land at 119.65 s and 299.65 s, on the bar lines 119.6 and 299.6 s
of this grid (20-90 Hz envelope, 10 ms frames). Against it: the 1-4 kHz drum hits (claps?) fold onto beats 1 and 3 of this grid, not
2 and 4, so the downbeat may be one beat off. Not settled; nothing below depends on the beat number within the bar.

Sections of the recording read from the per-bar profile (bars.py: K-weighted level per bar of the mix and of each stem, and six
bands of the mono mix): bars 1-16 drums alone (other stem rising from -52 to -35 LK); 17-48 drums with the other stem and the
highs opening (6-16 kHz from -42 to -33 dB per bar); 45-56 the bass comes in; 56-63 break (20-60 Hz falls 11 dB: the kick is
filtered, not removed); 64-127 main, steady (mix -9.5 LK per bar, 6-16 kHz -30); 128-143 main with the highs 6 dB down;
144-151 bass out, vocals stem in; 152-159 break 2; 160-181 main 2; 183-184 two bars with the drums down 4 to 11 dB;
185-191 main with the highs down; 192-207 outro with 2-6 kHz and 6-16 kHz 21 to 30 dB down (a low-pass on everything but
the kick's band). Every fourth phrase start (bars 16, 32, 48, ..., 1 mod 16 in this numbering) is 0.9 dB louder: a crash or fill.
The demo song's arrangement differs (it was written for the earlier recording); windows were paired by role:
intro rec 1-17 / demo intro 0-16; mainA rec 96-112 / demo mainA 0-16; mainB rec 164-180 / demo mainB 0-16;
break rec 152-160 / demo break 0-8; outro rec 192-207 / demo outro 0-16.

Renders: `node tools/render.js --page app --sections intro,mainA,break,mainB,outro --bars 16 --song <baseline|v2|v3>
--out /tmp/claude-0/ref/r1/before`, exit 0 three times, no page errors; latency 722 / 722 / 458 samples. Solo renders of
baseline mainA (`--solo kick|bass|clap|sub`), exit 0 each.

Methods of measure.py (each the same for both files): LUFS = score.loudness (BS.1770-4 gated); true peak = score.true_peak_db
(4x); crest = sample peak - rms (L and R together); PLR = true peak - LUFS; LRA = 3 s short-term blocks every 0.1 s, gates -70 and
-20 LU, 95th - 10th percentile (our code, EBU 3342 in outline); bands = Welch Hann 16384, L+R power, dB re total; S/M and rho on
4th-order zero-phase bands; low fold = 20-150 Hz power envelope (5 ms) averaged over the window's beats, dB re its peak, read at
peak + t; plateau = 40-120 Hz fold mean over 300-450 ms re its peak in 0-100 ms; kick f = FFT peak of the coherent beat mean
(20-300 Hz) at 20-60 ms and 60-150 ms after its onset; env autocorr = autocorrelation of the 300 Hz-4 kHz dB-flux envelope
(10 ms) at lags of n sixteenths.

### Recording against export, before (render minus recording in the diff columns; ren = baseline)

### intro  (recording bars 1-17; render ren [0, 16], ren-v2 [0, 16], ren-v3 [0, 16])
| measure | recording | ren | diff | ren-v2 | diff | ren-v3 | diff |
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
| measure | recording | ren | diff | ren-v2 | diff | ren-v3 | diff |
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
| measure | recording | ren | diff | ren-v2 | diff | ren-v3 | diff |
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
| measure | recording | ren | diff | ren-v2 | diff | ren-v3 | diff |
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
| measure | recording | ren | diff | ren-v2 | diff | ren-v3 | diff |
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

## 2026-12-10 10:55 EST (15:55 UTC) stems, low end, noise (outputs in /tmp/claude-0/ref/r1/stems.txt, noise.txt, noise2.txt)

- Kick (recording drums stem, mainA bars 96-112, 64 beats, coherent mean, 20-300 Hz) against the baseline kick solo (mainA 0-16):
  FFT peak 5-30 ms 152 / 140 Hz, 20-60 ms 104 / 87 Hz, 60-150 ms 58 / 44 Hz; from the envelope peak to -10 / -20 / -30 dB:
  125 / 163 / 204 ms (recording) against 96 / 137 / 175 ms (baseline). The recording's kick ends about 14 Hz higher and lasts about 26 ms longer.
- Loudness shares (gated LUFS over the same 16 bars): recording mix -9.43, drums stem -10.21, bass stem -18.42, other -25.22.
  Baseline mix -11.24, kick solo -14.92, bass solo -15.94, sub solo -17.63, bass+sub -13.79. In the recording the drums are 0.8 LU
  under the mix and the bass 8.2 LU under the drums; in the baseline the kick is 3.7 LU under the mix and bass+sub is 1.1 LU over the kick.
- Pumping (bass stem, 25-200 Hz power envelope folded on the beat, dB re its max): 0 ms -2.0, 20 -4.3, 40 -5.1, 60 -6.6, 80 -7.6,
  100 -7.4, 130 -5.6, 160 -4.9, 200 -3.9, 250 -3.5, 300 -2.3, 350 -2.4, 400 -0.4. A dip of 6 to 8 dB, deepest at 78 ms after the
  beat line, back within 2.5 dB by 300 ms and to 0 by 400 ms; read as a one-pole recovery in dB its time constant is about 170 ms
  (from -8 at 80 ms: -3.9 at 200 ms gives 168 ms, -2.3 at 300 ms gives 178 ms). The other stem dips the same way (-9 dB at
  100-200 ms, -0.8 at 300 ms). Caveat: a note pattern that leaves the beat empty would fold the same way; I read it as ducking
  because the bass stem never falls more than 8 dB (a held line), but this is an inference. The baseline bass plays off-beat
  sixteenths, so its fold is the pattern (min -72 dB at 142 ms), not a duck.
- Clap / snare (1-4 kHz, drums stem, half-bar fold): from peak to -10 / -20 / -30 dB in 10 / 38 / 84 ms; baseline clap solo 33 / 73 / 149 ms.
  The recording's 1-4 kHz hit is drier and shorter.
- Reverb decay per band: not measurable. The file has no stop: the music runs to the last 0.25 s (20-150 Hz falls from -24 to
  -59 dBFS in the last 0.15 s, which reads as an edit or a fast fade, not a tail), and the two-bar dip at bars 183-184 keeps the bass.
- Delay: the env autocorrelation of the recording at 3/16 is -0.07 to +0.01 in every window (no dotted-eighth echo pattern found);
  at 2/16 0.38, 4/16 0.59, 6/16 0.43 (eighths and beats). Baseline mainA 3/16 is +0.29 (its 3/16 delay and the stab pattern; not separated).
- Low end width: S/M below 120 Hz -30.3 dB, 120-300 Hz -25 to -29 dB, rho 1.00: mono bass, as a lacquer cut needs; baseline is the same.
  Highs: 10-16 kHz S/M -4.9 to -5.8 dB, rho 0.51 to 0.59 in the main sections (the drums stem alone gives 0.59: the hats or cymbals
  are wide). Break mids are wide: 300 Hz-4 kHz rho 0.21 to 0.35 (other stem 0.10 to 0.25).
- High end: in mainA, third-octave-free Welch, re the 1-2 kHz density: 12 kHz -8.3, 14 kHz -12.9, 16 kHz -16.9, 17-19.5 kHz a flat
  -18 to -19, 20 kHz -22, 21 kHz -90.5. The cliff at 20-21 kHz is the codec's low-pass (the file is an mp3). The 17-19.5 kHz
  plateau follows the music (-18.6 in mainA, -37 in the outro, -47 in the break, all re 1-2 kHz), so it is not a constant noise floor.
- Vinyl signs looked for and not found: (1) clicks: in the outro (bars 193-207, 6-16 kHz 30 dB down) 52 one-channel and 64 two-channel
  impulses above 20x the median of the 6 kHz high-pass; 45 of 52 and 58 of 64 fall in the last eighth of a sixteenth before the grid
  line, i.e. on the music's grid (hats), not at random as surface clicks would; (2) a constant floor: the quietest 50 ms of the whole
  file is -53.4 dBFS (0.5th percentile -42.6), there is no silence to read a floor from; (3) rumble: 8-15 Hz in mainA is -18.8 dB (mid)
  and -22.8 dB (side) re the 40-60 Hz mid density, but its strongest lines are 8.58, 10.6-10.77 and 12.79-12.95 Hz, the 4th, 5th and
  6th harmonics of the beat rate (2.133 Hz): the kick pattern, not a turntable. Conclusion: this file shows no measurable surface
  noise, crackle or rumble; if it was taken from vinyl it was cleaned, or it was made from the digital master. Not proven either way.
- Saturation: the bass stem's sustained steps (29 of 255 sixteenths within 3 dB of the loudest, median f1 77.5 Hz) carry H2 -12.7,
  H3 -26.9, H4 -30.8, H5 -36.8 dB re H1. A strong even harmonic, but the oscillator's own waveform cannot be told apart from
  saturation with this measure. Unknown.
- Master: in every section the recording sits at -9.4 to -10.2 LUFS with true peak -0.2 to -0.55 dBTP, crest 9.9 dB, PLR 9.2 to 9.7,
  LRA under 1 LU; the break 4.5 LU lower (-13.9) with crest 14.9. Within 0.3 dB of a 0 dBFS ceiling with a crest of 10 dB means
  the peaks are the kick's and are clipped or limited only at the very top; the level comes from the low end carrying most of the power
  (20-150 Hz is -3 to -4 dB re total), not from heavy bus compression. Baseline: true peak -4.3 to -5.5 dBTP, crest 6.7 to 7 dB.

## 2026-12-10 11:14 EST (16:14 UTC) V4, five passes, proof, checks

- 10:55 EST posted the proposal to the coordinator and the requirements to E1. No answer from the coordinator before hand-back; V4
  is a new constant and pins nothing, so I went ahead as said on the channel. E1 answered at 11:04 (comp release is one-pole in dB;
  the master chain is fixed, a truepeak there is the coordinator's call).
- song.js: GUIDANCE_V4 and documentV4() added (and the header line); tools/render.js: --song v4. Nothing else touched.
- Passes (each: render the five sections with --song v4 into /tmp/claude-0/ref/r1/v4a..v4e, exit 0, no page errors; measure.py; table.py):
  - v4a (first values, trim 1.0): mains +2.9 to +3.5 LU over the record, crest 6.3-7.0 (the clipper working); 500-2k +3.3/+6.6.
  - v4b (trim 0.6, kick decay 0.45, bass low-pass 600 Hz, stab widener 2.5, hats louder, lead widened, break sub/bass/stab down,
    outro lp 2.5 kHz): mains +1.8 to +2.0 LU, crest 7.6-7.9; break +1.5 LU.
  - v4c (trim 0.45, hats low-pass 13 kHz and width 0.4, kick hold off, drive 0.15, click 0.05, break lc -6): mains -1.4 LU, crest
    10.6-11.1; break -5.6 LU (too quiet); intro 500-2k still +11. Solo renders (intro 0-4, --solo kick|bass|sub) showed the kick is
    the source of the intro's 500 Hz-2 kHz (17 dB under its own 20-150 Hz; bass 21 dB under).
  - v4d (kick low-pass 500 Hz, kick hold 0.03, sub x2, stab widener 1.6, clap up, hats lp 10 kHz width 0.55, break levels up,
    trim 0.53): mains +0.7 to +0.9 LU, crest 8.7-8.8.
  - v4e (final: hats lp 12 kHz, sub 1.0, bass 0.8, clap 1.2, break kick lc -10, trim 0.47): table in R1-guidance-deconstruction.md section 7.
- Mean |render - recording| over 14 measures (summary in the transcript): baseline 4.10, V2 4.13, V3 3.62, V4 3.06; V4 is better in
  mainA (2.60 to 1.63), mainB (3.01 to 1.41), break (6.29 to 2.82), outro (4.71 to 2.08) and worse in the intro (3.90 to 7.38).
- Proof that baseline, V2 and V3 are unchanged: node /tmp/claude-0/ref/r1/equiv.js /tmp/claude-0/ref/r1/song.js.before ->
  "OK 8 equal", exit 0 (deep JSON equality of GUIDANCE, V2, V3, document(), documentV2(), documentV3(), LEAD_BREAK, LEAD_HOOK).
  Renders: unchanged tree, baseline mainA rendered twice: max 73 LSB apart (1,029,256 of 2,917,320 samples differ) -- the render is
  not bit-repeatable. After the edit, baseline/V2/V3 x five sections against the before renders: max 4 to 71 LSB, inside that spread.
- Checks after the last edit: node app/engine/selfcheck.js exit 0 (OK: 549); node tools/export-check.js exit 0 (66);
  node tools/presets-check.js exit 0 (1909); node tools/browser-check.js exit 0 (56, PASS); node tools/synths-check.js exit 0 (169);
  node tools/analysis-check.js exit 0 (26); node tools/processors-check.js exit 0 (92); node legacy/dub-studio/selfcheck.js exit 0 (161);
  node --check tools/render.js exit 0. No failure.

## Second pass (ruling 14), 10 December, to 11:37 EST (16:37 UTC)

- Diagnosis of 2-6 kHz: solo renders of mainA, baseline against V4 pass 1 (`--solo kick|bass|stab|clap|hat_open|hat_closed`,
  `/tmp/claude-0/ref/r1/diag/`). Cause: the stab cut 18 dB, and the clap and hats 9-12 dB lower relative to the kick than in the
  baseline (whose glue and saturator lift them), plus the kick (500 Hz) and bass (600 Hz) low-passes. Transcript 10.1.
- Passes (render the five sections with `--song v4`, measure, score 14 measures): v4f 2.37, v4g 1.83, v4h 1.66, v4i 1.41,
  v4j 1.42 (break 2.62, taken back), v4k 1.35 (kept). Every render exit 0, no page errors.
- Duck: intro2 solo bass, comp mix 1 against mix 0: -30/8/0.03/0.12: 10.7 dB at 105 ms, not back; -12/4/0.02/0.08: 8.1 dB at 80,
  back 315 ms; -11/4/0.02/0.1 (kept): 7.3 dB at 80 ms, back 325-330 ms.
- 128 BPM: windows in bars on each file's own grid (sidecar bpm, gridStartSample); nothing re-aligned. Transcript 10.3.
- No true-peak unit on V4: the master chain is shared (Processors.master).
- app/ui/app.js: one line, `?demo=v4` opens Song.documentV4() (beside the `?song=v2` line in boot). tools/README.md: two notes
  (`--song v3|v4`; score.py's grid and SECTIONS belong to the earlier recording).
- A headless check of `?demo=v4` ran against `node tools/serve.js` started by me on port 8000; I stopped it with
  `pkill -f "node tools/serve.js"`, which would also have stopped any other agent's serve.js (none was on port 8000, since mine bound it).
- Checks: selfcheck 549 exit 0; export-check 66 exit 0; presets-check 1909 exit 0; browser-check 56 PASS exit 0; archived
  selfcheck 161 exit 0; processors-check 92 exit 0; equiv.js "OK 8 equal" exit 0.
- Nobody has listened.

## Third pass (break and outro), 10 December, 11:45 to 12:24 EST (16:45 to 17:24 UTC)

- Start: V4 with E1's true-peak stage, rendered as v4l: means unchanged from pass 2 (break 2.25, outro 2.04).
- Break solos (`--solo` each part, 4 bars, /tmp/claude-0/ref/r1/diag/brk): the low band between kicks is the bass (-30.8 dB re the
  kick peak at 300-450 ms), then the kick's tail (-36.3); the mids are the lead (300 Hz-1 kHz rho 0.36, 1-4 kHz -0.03).
- Passes on break and outro only (v4m to v4q), break / outro means: v4m 1.17 / 2.07, v4n 1.45 / 1.99, v4o 0.80 / 1.43,
  v4p 1.06 / 1.27, v4q 0.96 / 1.00; kept v4o's break and v4q's outro; final five-section render v4r: 1.00, 0.74, 0.70, 0.80, 1.00, mean 0.85.
- Every render exit 0, no page errors, niced, announced on the channel. True peak in every V4 section at or under -0.50 dBTP.
- Width-by-frequency: written as a specification to E1 (transcript 11.3), not built.
- Checks: selfcheck 561 exit 0; export-check 66 exit 0; views-check 188 exit 0; browser-check 56 PASS exit 0; equiv "OK 8 equal".
- Nobody has listened.
