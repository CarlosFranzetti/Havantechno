# I1 log (Info lead, Studio Crew)

Times read from the machine clock. Written at 2026-12-10 03:05 EST (08:05 UTC).

## What was asked
Build the Info button and the Info window: the manuals in docs/manual shown inside the app, for each synth, drum machine and processor.

## What was done (read, measured)
- Read: CLAUDE.md, the Studio Crew BRIEF.md, app/CONTRACT.md (Windows, Faces), docs/manual/machines/README.md, hvt-303.md (headings), docs/manual/processors/processors.md, app/ui/windows.js, faces.js, app/shell/main.js (protocol handler), the last channel messages.
- Type names read by running the engine in Node (vm): Synths.types() = 14 built-in voices (kick sub bass fm stab clap hat_closed hat_open shaker perc lead pad riser impact); Drums.types() = 27 (16 x 808, 11 x 909); Classics.types() = tb303 modeld juno; Processors.types() = 15 (filter saturator delay reverb eq3 compressor limiter sidechain widener chorus decorrelate comp truepeak plate room); the sampler is created by name.
- New files: app/ui/info.js (global Info), app/ui/info.css, tools/info-check.js.
- Hooks: app/ui/windows.js (an Info button in the window head: 3 places, about 8 lines), app/ui/faces.js (an Info button in the face head at strip/face density: one block of 7 lines), app/index.html (one link line, one script line; asked N1 and T1 on the channel at 02:58, no reply, added at 03:02 and said so).
- Map: tb303/hvt303 -> hvt-303.md; modeld/hvtd -> hvt-d.md; juno/hvt106 -> hvt-106.md; the 16 808 voices and hvt808 -> hvt-808.md (voices open at "Panel tour"); the 11 909 voices and hvt909 -> hvt-909.md; sampler -> sampler.md; each of the eleven documented processors -> its ## section in processors.md; comp, truepeak, plate and room -> "Newer units not yet documented" (K6's wording: the section says they are not documented). The 14 built-in voices have no manual: Info.has is false and no button is drawn.
- The renderer builds DOM with createElement and textContent only, so nothing is HTML. Links: http, https and mailto open in a new tab with rel="noopener noreferrer"; a link to a .md file stays in the window; any other target (javascript:, data:, file:, //host, relative non-manual) is shown as its words.
- Info.render(markdownText, container) works with no network and no window, for the solo pages (G1) to inline a manual.

## Measured
- node tools/info-check.js: OK: 251 checks passed, exit 0 (read from the exit code, no pipe).
- node tools/browser-check.js: exit 0, RESULT: PASS (55 checks).
- node tools/panels-check.js: exit 0, OK: 275 checks passed (it opens real Windows).
- node tools/faces-check.js: exit 1, 1 of 2499 fails: "exactly 54 definitions ... (got 58, want 54)". The four extra are E1's comp, truepeak, plate and room; not from this work.
- node tools/views-check.js: exit 1, 8 FAIL lines, all in the "New" button and New song group (the check expects the old new song with kick and bass; app/ui/app.js has the blank-project New). Not from this work (neither file is mine).
- Chromium (Playwright, deviceScaleFactor 1, served by node tools/serve.js 8731): Start audio, open a reverb window, click Info: the Info window opens at the Reverb section with focus on its heading; Esc closes it. A track tb303 added through the editor: its HVT-303 panel window shows Info and the click opens hvt-303.md with nine contents entries. No page errors. Screenshots in tools/out/info/ (git-ignored): 1-window-head.png, 2-reverb-info.png, 3-303-window.png, 4-303-info.png. I looked at 2, 3 and 4.

## Not measured
- Nothing in the desktop shell (no Electron run). The shell serves only app/ at recut://app/; docs/ is not served there (see hand-back).
- Not run on a phone-size viewport; the CSS has one media rule for it, unseen.
- The 808, 909, D, 106 and sampler windows were not opened in Chromium (the same code path; checked in Node for 808 and reverb only).
- Sound is not involved here: nobody has listened to anything.
