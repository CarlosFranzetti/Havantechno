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
