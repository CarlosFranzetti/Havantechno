# G1 (Pages lead): log

## 2026-12-10 02:34 EST (07:34 UTC)
Started. Task: why the 303, D and 106 pages go silent after a few seconds while the 909 page keeps playing. Read BRIEF.md; channel empty but for its header.

## 2026-12-10 03:01 EST (08:01 UTC)
Harness in the scratchpad (not in the repo): tap.js (init script: every AudioContext's destination goes through a tap gain into an AnalyserNode; every AudioWorkletNode gets its own analyser; counts nodes made and AudioParam automation calls), run.js (Playwright, headless Chromium 1243: start, record RMS, peak, NaN count, context state every 250 ms; options CPU throttle, freeze, forced GC, no-worklet, sample rate, cross-origin sandboxed iframe, pause/resume actions), sweep.js (every knob to min and max while playing), offline.js (worklet render cost in Chromium).
Pulled the published 303 page's exact files (Artifact read of the live version, 27 November build) into the scratchpad as pub/303.
Measured, headless Chromium, nothing reproduced the fault:
- 90 s each, bundles of 9 December: 303, 106, D all play to the end; longest run of RMS < 1e-4 is 0.25 s (a pattern rest); no non-finite sample; context running throughout. The published 303 (27 November files) the same.
- Published 303: fallback path (addModule refused) 60 s, fine. 48 kHz and 96 kHz, fine. CPU throttle 6x, fine. Frozen page 10 to 20 s, fine after. Forced GC every 250 ms (also 106, D), fine. Five pause/resume cycles: every resume sounds (worklet node never goes idle, unlike D1's case).
- Sandboxed cross-origin iframe without allow-same-origin: addModule fails ("Failed to load worklet module script ... a dependency or cross-origin script failed to load"), page runs on the fallback and plays (status line amber). With allow-same-origin the worklet loads.
- Knob sweep (every numeric knob to min and max while playing, 303 7, D 27, 106 22 knobs): no NaN, no knob leaves the voice silent, all sound after.
- Offline render cost in Chromium, 20 s at 48 kHz: tb303 1.9 to 2.9 %, modeld 5.6 to 5.8 %, juno 7.7 to 11.6 % of real time (machine load average about 10 on 4 cores at the time). A Node vm bench gave 23 to 66 %, an artefact of the vm sandbox's global lookups; discarded.

## 2026-12-10 03:18 EST (08:18 UTC)
More measurements (headless Chromium): AudioParam automation audit (scratch autocheck.js: non-finite values or times, setTargetAtTime with tc <= 0, zero-length ramps, exponential ramps to <= 0) over 30 s with a pattern change and a random knob every 3 s on 303, D, 106, 909: none (2213, 3193, 2584, 1068 calls). Chromium itself resets a biquad whose state goes bad (it printed "BiquadFilterNode: state is bad, probably due to unstable filter caused by fast parameter automation" when I fed NaN in) and Chromium replaces NaN AudioParam values with the default (memory, not checked in its source today): Chromium hides a NaN that another engine (WebKit on every iPhone, Firefox) may keep for good. Only Chromium is installed here, so the owner's browsers are not tested.
Fix in my files (protection, since the cause is not reproduced): solo.js gets an engine choice (AudioWorklet or plain Web Audio, the 909's kind; #webaudio / #worklet in the address, remembered per page), a watchdog (context suspended or interrupted -> resume now and on the next tap/key/visibility; non-finite output or silence longer than the pattern's longest rest + 0.8 s (min 1.5 s) while notes were handed to the instrument -> a fresh context on the same engine; a second fault within 60 s on the worklet -> the plain engine) and a state line under the bar (context state, engine, rate, next/last note, level, last recovery and why). solo.css styles. New tools/pages-audio-check.js (39 rows, exit 0).
Default engine left at AudioWorklet: a ruling for the coordinator (the owner asked for the 909's engine; one option, engine: 'webaudio', in 303.js and 106.js, and in d.js through P2).
Servers I started (38601, 38602) stopped.
