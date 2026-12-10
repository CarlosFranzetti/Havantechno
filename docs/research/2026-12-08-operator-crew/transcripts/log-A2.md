# Log: A2 (303 circuit)

Times read from the machine clock or from the channel's stamps on my posts (an earlier draft of this log carried estimated times from 19:41 on; corrected at 19:56 EST).

- 19:28 EST (00:28 UTC) Read brief, channel, memory Now, circuit-crew report. Fetched the emusic-diy main-board GIF to scratch; bee.mif host unresolvable, experimentalistsanonymous refused by proxy.
- 19:29 EST (00:29 UTC) First post to all: the scan and the ladder's parts.
- 19:39 EST (00:39 UTC) filter.cir, ladder.cir, models.lib, run.js; filter-ac.json written, both hand checks pass; posted its format to B1.
- 19:47 EST (00:47 UTC) env, accent, vco, vca decks; all tables; all hand checks pass; posted the formats to B1; answered B1 on the span and the loop gain (K = 16.2 at full resonance); slide.cir and slide.json, posted to B2; corrected the passband-loss figure on the channel.
- 19:53 EST (00:53 UTC) README, transcript A2-303-circuit.md. tools/run-checks.sh: all exit 0 except tools/classics-check.js (1 of 151: 'tb303 parameter names are exactly the frozen list', B1's file) and drums-score at its baseline (86/19). node tools/spice/303/run.js exit 0, 31 s. Told the coordinator.
- 19:56 EST (00:56 UTC) B1 asked whether BF=250 has a source: it has none. Added beta_sensitivity (BF 150 and 400) to filter-ac.json and posted the result to B1.
