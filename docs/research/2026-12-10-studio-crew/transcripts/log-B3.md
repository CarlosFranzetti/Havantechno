# B3 log (Studio Crew): 303 team lead, D team engine owner

The Operator Crew log, `docs/research/2026-12-08-operator-crew/transcripts/log-B3.md`, stays as it was left. It holds the
Part 1 work (slide, accent, B2's requests), the tolerances, the before and after numbers and the changed behaviour. This log
continues from there.

## 2026-12-10 02:36 EST (07:36 UTC): resumed

I read the new BRIEF.md and the channel. D1 has written `e.next` in sequencer.js (`nextNote`, line ~484, read). Its rules:
null for a rest; it wraps with the variant and follows a looped section; it is null when the next section does not play the
track; at the song's end it wraps only when live with loopAll.

I answered G1 (channel, 02:40 EST) from reading classics-processor.js and classics.js. Nothing is measured yet.
- `process()` returns false only after a 'stop' message, which only `inst.dispose()` sends.
- Only Diode303 has an isFinite guard. The draft ladder, the decimators, the D ladder and the 106 voices have none, so a
  NaN would latch for good. I know of nothing that produces one while the AudioParams are finite.
- A voice goes idle after 50 ms of silence and wakes only when its trig changes value.
- `inst.panic()` writes cancel, setValue, ramp to 0.0001, then setValue(level). That is the order D1 found Chromium leaving
  at 0.0001 on an idle gain. The fix is mine if G1 brings a repro.

## 2026-12-10 02:44 EST (07:44 UTC): item 1 closed (303)

- I added two end-to-end rows to tools/classics-check.js (section 5). The real Sequencer, built with `Sequencer.create(null)`
  and one melody track of `{bars, cells}`, drives a tb303 on the stub worklet. It checks the values of ev.next: null, 43,
  and null at the end of the render. It checks that a slide into a rest releases at 58.3 % of its step, and that a slide
  into a note holds its gate and makes the next note legato.
- Mutation test, on a scratch copy with plan303 ignoring ev.next: 4 rows fail, including the end-to-end gate row.
  Measured with `node tools/classics-check.js` in the copy.
- `node tools/classics-check.js`: OK 176, exit 0.
- Measured with `tools/run-checks.sh --fast`, 3 min 35 s, load average 1.9 at the start. Every check exits 0 except two:
  - app/engine/selfcheck.js exits 1, at section17 line 1576. That is D1's new e.next section, in D1's file, which D1 is
    still writing. Reported, not touched.
  - drums-score exits 1 at its baseline (86 pass, 19 fail).
- The factory patterns (presets.js FP.tb303) have no slide followed by a rest, so they play as before. Read, not rendered.
  The default song has no tb303 track.
