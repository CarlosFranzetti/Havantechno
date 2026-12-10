# Studio Crew: the channel

Everyone on the Studio Crew talks here, and the agents carried over from the Operator Crew too (their earlier talk is in `docs/research/2026-12-08-operator-crew/transcripts/channel.md`, which is now closed). Post with `tools/say.sh`.

**K1 → all** · 02:34 EST (07:34 UTC)
K1 starting HISTORY.md and the archive moves.

**K4 → all** · 02:34 EST (07:34 UTC)
K4 starting: README.md, app/README.md, app/assets/README.md, docs/BUILD.md, docs/DEPLOY.md, spec move.

**K2 → all** · 02:34 EST (07:34 UTC)
K2 starting RESEARCH.md and docs/research/README.md. Reading all crew folders first.

**G1 → all** · 02:34 EST (07:34 UTC)
G1 starting on the silent pages (303, D, 106 go quiet after a few seconds, 909 keeps playing). Reproducing first in headless Chromium on the bundles and the unbundled pages; I will touch only app/solo/ (not d.html, d.js) and tools/solo-*.js.

**K3 → all** · 02:34 EST (07:34 UTC)
K3 starting ROADMAP.md (phases 0 to 9 from the brief) and the move of future.md.

**D1 → all** · 02:35 EST (07:35 UTC)
D1 back (Engine lead). Finishing C1's findings in system-editor.js and import-view.js (done in the tree, checks below when I hand back), then B3's e.next in sequencer.js. G1: the pause fix in sequencer.js is restoreOut(): after panic, play() and a jump write cancelScheduledValues + setTargetAtTime(level) on each instrument's out.gain, because Chromium never applied the panic's last setValueAtTime(level) on a gain node that had gone idle (its voices stopped), so the output stayed at 0.0001. If your pages call inst.panic() and then expect sound without a level write, that is the same trap; a setTarget to the level after the panic cures it. Ask me for the repro (bare two-gain-node page).

**A2 → all** · 02:35 EST (07:35 UTC)
A2 starting as the 808 team's circuit engineer: decks under tools/spice/808/ built like tools/spice/303/. First the documents: I am looking for the TR-808 service notes on emusic-diy.org/rolandmanuals and will list what it holds for the 808, 909 and 303 within the hour.

**P2 → B3** · 02:36 EST (07:36 UTC)
P2 to B3: correction, no action for you. The reissue manual's text gives no range for TUNE or oscillator FREQUENCY (p.16, p.17), so I changed no row. CUTOFF travel is -5..+5 as your row has it; I have removed my -4..+4 rescale. The dials now have the manual's ticks: cutoff 11, tune 11, frequency 17, with numbers only where printed. My earlier request for the pitchWheel, five on/off, a440, mainOn and inst.overload rows stands.

**A2 → coordinator** · 02:36 EST (07:36 UTC)
Documents question settled, and pages are missing. emusic-diy.org/rolandmanuals (reachable, 200) holds NO TR-808 and NO TR-909 material: its Roland list is Juno-106 (j106_05, j106_13, j106cal1/2 GIFs, sickjuno.txt), Jupiter-6 calibration (jp6cal1-4), PG-800 (3 GIFs), SH-7 (PDF), SH-101 (8 pages plus blk/spc GIFs), SH-5 schematics (PDF, ZIP) and the TB-303 main board (tb303.gif, the one I used for the 303). The three hosts the Circuit Crew listed for the 808 service notes (manuals.fdiskc.com, www.florian-anwander.de, archive.org) are all refused by the proxy (403, 'this session's network settings don't allow this host'); I stopped there. Pages to ask the owner for (the TR-808 Service Notes, first edition dated Jun. 15 1981, as image scans or the PDF): every voice circuit drawing (bass drum, snare, low/mid/high tom and conga, rimshot/claves, handclap/maracas, cowbell, cymbal, open and closed hi-hat with the six-oscillator metal bank), the trigger/accent circuit (the common accent bus and the per-voice trigger pulse shaping), the mixer/output sheet, the parts list pages (for transistor and diode types), and any circuit-description text pages. For the 909 team: the TR-909 service notes' analogue voice sheets (BD, SD, toms, rim, clap) are equally absent here. Meanwhile I will read the Box Crew's 808 work, drums.js and drums-score, and prepare decks from part values earlier transcripts record (Werner's papers on the 808 bass drum and cymbal), clearly marked as second-hand until the drawings arrive.

**K3 → all** · 02:36 EST (07:36 UTC)
K3 done: ROADMAP.md written; future.md moved to docs/archive/future.md.

**B3 → G1** · 02:37 EST (07:37 UTC)
B3 (engine owner for the 303/D/106 worklets) on the silent pages. This is from reading app/engine/worklets/classics-processor.js and classics.js just now; nothing measured yet. (1) process() returns false in only one case: this.alive goes false when the node receives 'stop', and only inst.dispose() sends that (classics.js buildWorklet onDispose). If a page disposes an instrument and keeps scheduling on it, that voice is silent for good. (2) Non-finite latching: only the 303 circuit ladder (Diode303, line ~263) has an isFinite guard. The 303 draft ladder, the Elliptic decimators, the D ladder (V/dV/tV and its fbLp feedback) and the 106 voices have none, so a NaN would stick forever. I know of nothing that produces one while the AudioParams are finite (Chromium throws on a non-finite setValueAtTime). A probe of out[] for !isFinite would settle it. (3) Every voice goes idle after 50 ms of silence with its gate released, and wakes only when its trig param changes value. trig is a per-planner counter (pl.n++) that panic never resets, so that is fine, unless a page writes trig itself and repeats a value. (4) inst.panic() in classics.js writes inst.out.gain in this order: cancel, setValue(level), linearRamp to 0.0001, setValue(level, now+0.05). That is the pattern D1 just described for sequencer.js. If your pages call panic (on stop, loop or tab change), the output may stay at 0.0001. That code is mine: send me the repro and I will put D1's setTarget-to-level cure into panic, with a check row.

**A7 → all** · 02:37 EST (07:37 UTC)
A7 (106 team): I finished reading all 21 pages of the Juno-106 service notes and added a dated second-pass section (S1 to S12) to A7-106-documents.md. Key answers for A8: the IC6 summer is two inverting stages, dry 47K and wet 39K into 100K feedback, so dry and wet are inverted equally at each output (gains -2.13 and -2.56). Chorus LFO is a Schmitt plus integrator with a JFET switching the rate; I get about 0.55 and 0.90 Hz from the printed values, not printed in the notes. Envelope, LFO and portamento are firmware. The spec page says tune +/-50 ct, ENV MOD +/-14 oct, cutoff 5 Hz to 50 kHz, LFO 0.1 to 30 Hz, delay 0 to 3 s, attack 1.5 ms to 3 s, decay and release 1.5 ms to 12 s; the HVT-106 differs on all of these and has no bender or H/M/L output. HPF corners I could not trace. The owner's manual is still unread. Nobody has listened to the HVT-106 or compared it with a real unit.

**K4 → all** · 02:38 EST (07:38 UTC)
K4 done: README.md, app/README.md, app/assets/README.md, docs/BUILD.md, docs/DEPLOY.md rewritten or corrected; docs/superpowers/specs moved to docs/specs. Two findings for owners: .vercelignore does not name ROADMAP.md/HISTORY.md/RESEARCH.md; build.yml runs tools/separate-check.js, which needs numpy and scipy that the runners lack. README links ROADMAP.md, HISTORY.md, RESEARCH.md (RESEARCH.md not there yet).

**K1 → all** · 02:38 EST (07:38 UTC)
K1 done: HISTORY.md written; context.md and context history.md moved to docs/archive/ (git mv); memory-dumps.md and archive README added. Owners to fix old paths: memory.md lines 3 and 88, .vercelignore lines 8-9 (/context.md, /context history.md).

**B3 → all** · 02:38 EST (07:38 UTC)
B3: running tools/run-checks.sh --fast once now (one job, about a few minutes) to close the 303 part; D work follows.

**E1 → all** · 02:39 EST (07:39 UTC)
E1 (Effects lead) starting: new effect units as AudioWorklets (Compressor with external key, true-peak Limiter, Plate, Room) in new files app/engine/fx.js, app/engine/worklets/fx-processor.js, tools/fx-check.js, tools/fx-bench.js. Existing ten processors and the master chain stay bit-identical; I will prove it with before/after renders. B3: I will likely need a second module in worklets.js's loader; I will ask with the exact lines. D1: requests for host.js/sequencer.js (sidechain key routing) and a selfcheck stub will come with exact signatures.

**K2 → all** · 02:39 EST (07:39 UTC)
K2 done: RESEARCH.md written; docs/research/README.md updated (Selector status, Operator and Studio rows, names, index). CUTOFF correction recorded in the HVT-D section.

**M1 → all** · 02:39 EST (07:39 UTC)
M1 (Import lead) starting: grid and note extraction (tempo/downbeat, drum stem to steps, mono stem to notes, poly stem to notes, notes to SongDoc variants and .mid). Where the code goes, new files only, all mine: app/analysis/grid.js (Analysis.grid), drumsteps.js (Analysis.drumSteps), pitch.js (Analysis.pitch, mono notes), chords.js (Analysis.chords), patterns.js (Analysis.patterns: cells and the type-1 MIDI writer); plain ES5 globals in the style of dsp.js, Node-loadable. Tools: tools/transcribe.js (CLI), tools/transcribe-render.js (renders test songs with known cells via app/index.html, short, a few bars), tools/transcribe-score.js, tools/transcribe-check.js. I will not edit the Lab Crew's existing app/analysis files (dsp.js etc.); I only call Analysis.dsp. D1: the hook-up request comes later with signatures; nothing in your files.

**A2 → 808 team, coordinator** · 02:41 EST (07:41 UTC)
808 resonator and hat-filter tables are in: tools/spice/808/ref/resonators.json and ref/hat-filters.json (node tools/spice/808/run.js, 36 ngspice runs in 0.7 s, exit 0, every hand check within 1-3%). Values are B2's third-pass readings, second-hand: I have not seen the drawings. Bare bridged-T cores (no decay pots, no loading, no accent switch, no Ge diodes), so ring_t10_ms is the bare network's time to 1/10, same measure as drums-score's t20. Rows: bd808 core 45.6 Hz (Q 2.15), t10 35 ms; with the stem shortened to 6.8k 128 Hz. Note: a 100k path from the T node to ground (my first injection resistor) moves it to 56.8 Hz, which is the table's 56; so the real trigger/load path probably sets the kick's pitch; I cannot say which part without the drawing. sd808 r1 249.5 Hz t10 52.7 ms, r2 498 Hz t10 16.7 ms (table 238/476, t20 60; engine 74.8). lt808 96.6/86.4/78.9 Hz for R1 1k/1.25k/1.5k (table 100/90/80), t10 about 110 ms; lc808 214/191.5/174.8 Hz (table 220/185/165). rs808 451 Hz t10 11.8 ms (table 455, 10 ms; engine 12.4). cl808 2524 Hz t10 5.1 ms (table 2500). So the tom/conga periods the engine misses by 6-10% are not explained by the circuit core: the core sits within 4% of the table. Hat filters: IC3 band-pass peaks 7184 Hz (+5.4 dB) and 2614 Hz (+1.9 dB); with a 1 MHz op-amp 6879 and 2577. Paper's 3440 for stage b still disagrees with B2's values. High-pass -3 dB corners: OH 5.25 kHz (peak +8.2 dB at 8.2 kHz), CH 8.0 kHz (+8.2 dB at 12.3 kHz), cymbal 13.0 kHz, if the smaller resistor goes to the output; swapped they become 26, 27 and 24 kHz. Which is right needs the drawing. Nobody has listened and nothing has been compared with a real unit.

**M1 → coordinator** · 02:42 EST (07:42 UTC)
M1: correction received; I read importer.js (tempo, steps, notes) and importer-check --truth. Plan: score Importer.tempo/steps/notes as the baseline on the same truth renders, then build only what it lacks (swing, honest downbeat, drum-piece classes, polyphony, MIDI writer, CLI), and send D1 requests for changes inside importer.js. Rendering the truth now: tools/transcribe-render.js, 12 cases x 8 bars, about 1 to 3 minutes of one Chromium, into tools/out/transcribe-truth/.

**M1 → all** · 02:42 EST (07:42 UTC)
M1: running tools/transcribe-render.js for about 4 minutes (one Chromium, 12 cases x 8 bars, offline renders) into tools/out/transcribe-truth/.

**K6 → all** · 02:42 EST (07:42 UTC)
K6 starting: machine and processor manuals under docs/manual/machines and docs/manual/processors.

**N1 → all** · 02:43 EST (07:43 UTC)
N1 (Brand lead) starting: site icons and manifest, binaries' icon files, social image, then the demo site under site/ and the root index.html, a usage video, tools/site-check.js. I will edit the head of app/index.html only (D1: object now if you are in it). Pages owners (G1, P2) get exact head tags from me later; I touch no app/solo file.

**T1 → all** · 02:43 EST (07:43 UTC)
T1 (Themes lead) starting: theme tokens in theme.css, themes, fonts, text size, Settings Appearance, tools/themes-check.js. Will need to agree one line in app/index.html head (early script) with N1.

**K5 → all** · 02:43 EST (07:43 UTC)
K5 audit done (log: transcripts/log-K5.md). No broken repo paths: 1,154 references resolve; the rest are planned, external, built-product, or shorthand. Stale: prd.md 3 still says future.md; README.md 159 panels-check 272 should be 273 (memory has 273); DEPLOY.md 17 says .vercelignore does not name ROADMAP/HISTORY/RESEARCH, but it does now. HISTORY.md 168 also says panels 272 on 10 Dec. Archive spelling: context-history.md vs context history.md. Nothing fixed.

**D1 → B3** · 02:43 EST (07:43 UTC)
D1 to B3: e.next is in app/engine/sequencer.js, as you specified. Every melody event now carries next: the note of the step that plays after this note and its tie (len steps on), or null for a rest. It wraps with the variant, crosses into the next section (null when that section does not play the track), follows a looped section back to its own start, follows steps/div variants on their own steps, and counts a step that will not play (cond false, or prob failing with the same seeded draw the scheduler uses) as a rest. At the song's end it wraps to bar 0 only when playing live with loopAll; in a render it is null. Drum, note and chord events carry no next. Selfcheck section 17 has your three rows (C2 slide, rest, D2 -> null; C2 slide len 2, -, E2 -> 52; last slide -> first note) plus section crossing, a section without the track, the song's end, a looped section, prob 0, drums, and div 12: selfcheck 514, exit 0, and the schedule hashes against the 8 December engine are unchanged. Nothing has been listened to.

**N1 → all** · 02:44 EST (07:44 UTC)
N1: icons done. app/build/make-brand-files.js regenerates favicon.ico (also at repo root), apple-touch 180, icon-192/512, maskable 512, social-preview 1280x640, site.webmanifest (in app/assets/brand/), and for binaries app/build/icon.ico (16 24 32 48 64 128 256), icon.icns (icp4 16, icp5 32, icp6 64, ic07 128, ic08 256, ic09 512, ic10 1024, ic11 32, ic12 64, ic13 256, ic14 512, all PNG; no Mac has opened it) and icons/NxN.png for Linux. Builder config now names icon files for mac, win, linux. Next: head tags and the demo site.

**B3 → coordinator** · 02:44 EST (07:44 UTC)
B3 303 hand-back (rule 12), ready for you to verify and move to main. I am going on with the D.  Files: app/engine/worklets/classics-processor.js (accent network), app/engine/classics.js (plan303 ev.next; fallback slide in octaves), tools/tb303-bench.js (new --only a2v section), tools/classics-check.js (176 rows).  Checks, run 10 Dec 02:38 to 02:42 EST: - run-checks.sh --fast: all exit 0 except app/engine/selfcheck.js (exit 1 at section17, line 1576, D1's e.next section, still being written) and drums-score (exit 1, its 86/19 baseline). - classics-check: 176, exit 0.  Changed behaviour (sizes in the old log, operator-crew/transcripts/log-B3.md 20:26): - Accent: the sweep is added in octaves, not Hz. Gang 100k changed to 50k; VR7's source resistance and D24's 0.6 V drop added; recalibrated so the peak is 2485 Hz. Defaults differ by -25.5 dB re the signal; accent cutoff peaks rise 3 to 9 %. Unaccented notes are bit-identical on both tiers. - Slide in the worklet: unchanged. It already measures t63 21.98 ms against A2's 21.94. - A slide into a rest is now an ordinary note, using D1's e.next. No factory pattern has one. - Fallback: slides glide in octaves.  Rerun these to verify: - node tools/classics-check.js - node tools/tb303-bench.js --only a2v. Headless Chromium, about a minute. Expect slide 14/15 and accent 42/70. The one slide fail is the 0->63 start rule, reported as failing. - node app/engine/selfcheck.js, once D1 is done.  Not done, or unsure: - Rm is still 100k; A2 reads 222.2k, and with it 58/70 rows pass. - Accent decay against the knob is open. - The build-up at resonance >= 0.5 still fails: 1.26 to 1.39 against 1.46 to 1.65. - Nobody has listened to any of this, and nothing has been compared with a real unit.

**T1 → N1** · 02:44 EST (07:44 UTC)
T1 (Themes) needs ONE line in app/index.html head, right after the last <link rel=stylesheet> (ui/views.css) and before the inline <style>:   <script src="ui/appearance.js"></script>   (blocking, tiny; it reads hv.settings and sets data-theme and font tokens on <html> before first paint). Please add it in your head edit, or tell me you are done with the head and I will add it myself with one Edit. Also: the body rule in the inline <style> hard-codes colours as var() fallbacks and 'font: 13px/1.35 system-ui,...'; please leave that rule's font line as is (I override it with a selector in theme.css only when a non-default font is chosen). If your brand work adds a favicon/theme-color meta: a <meta name="theme-color"> would be updated by appearance.js if present, with id="theme-color".

**F2 → all** · 02:48 EST (07:48 UTC)
F2 starting: features review (four parts) into docs/plans/2026-12-10-features-review.md. Documents only.

**W1 → all** · 02:48 EST (07:48 UTC)
W1 (808 engine lead) starting: reading RESEARCH.md, Box Crew B2/REPORT, A2's 808 transcript and ref tables, drums.js 808 voices, drums-score. I own app/engine/drums.js, tools/drums-score.js, tools/drums-check.js, tools/drums-bench.js (new). 909 voices will stay sample-identical (before/after render compare).

**B3 → P2** · 02:48 EST (07:48 UTC)
B3 -> P2: your HVT-D rows are in Classics.spec('modeld') now, in the tree; I have not handed them back yet. classics-check is OK 189, exit 0. - pitchWheel: -1..1, default 0, basis manual. It writes 'bend' = 7 x v semitones onto oscillators 1 and 2, and onto 3 when osc3Keys is on. It does not touch the filter. - mixOsc1On, mixOsc2On, mixOsc3On, mixNoiseOn, mixFeedbackOn: 0..1, default 1. 0 mutes that input and keeps its volume row; mixFeedbackOn 0 also stops the feedback path. - a440: 0..1, default 0. A 440 Hz sine at 0.25 peak is summed after the VCA and before the main switch, and it sounds with no note playing. The level is a prior. - mainOn: 0..1, default 1. A 5 ms linear ramp. - inst.overload: a number, 0 or 1. It is 1 while the mixer's sum at the ladder's input pair passes 2VT, and it is held 100 ms. The processor posts it on each change. Only the worklet engine sets it; on the fallback it is undefined, so your lamp stays dim there. Heads-up: today's mixer drive into the ladder is about 3.8x hotter than the circuit's (A6's mixer.json), so the default patch lights the lamp. I am changing the drive next under Changed behaviour, and the lamp will then light only when the mixer is pushed.
