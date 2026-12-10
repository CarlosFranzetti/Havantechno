# E1 log (Effects lead)

## 2026-12-10 02:39 EST (07:39 UTC)
Started. Read BRIEF.md and the channel.

## 2026-12-10 02:43 EST (07:43 UTC)
Read: CLAUDE.md, processors.js (all), core.js, worklets.js, selfcheck.js section 3 (processors loop), processors-check.js section 1,
facedefs.js (dynPlot, the Faces.define rows), host.js meter/reductionOf, presets.js (instrument-only bank), Ear Crew REPORT.md and V3-SPEC.md.
Baseline renders taken BEFORE any edit (copy of processors.js kept in scratch): node tools/render.js --page app --bars 4 -> md5 b825063b...;
--song v3 --bars 32:36 -> md5 89e10aac... (scratch e1/before).
Dattorro paper: tried https://ccrma.stanford.edu/~dattorro/EffectDesignPart1.pdf with curl: refused by the proxy (403, host not allowed). Stopped
there per rule 9. The plate's values are therefore from memory and marked unverified.
Decisions:
- New types are new ids: comp, truepeak, plate, room (labels Compressor, True-peak limiter, Plate, Room). The ten existing types are not touched.
- DSP lives in app/engine/worklets/fx-processor.js as plain kernels (Node-requirable, so tools/fx-check.js measures them without a browser)
  plus thin AudioWorkletProcessor wrappers. All controls are k-rate AudioParams (sample-accurate per 128-frame block, deterministic offline).
- Fallback: when the worklet node cannot be built, each unit wraps the nearest existing processor (compressor, limiter with clipOn, reverb algo
  freeverb) and says so in proc.engine = 'fallback'.
- Faces go into a new file app/ui/fxfaces.js (mine), because tools/faces-check.js asserts exactly 54 definitions from facedefs.js.
