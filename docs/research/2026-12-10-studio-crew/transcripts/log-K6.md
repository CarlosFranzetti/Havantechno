# Log K6 (Desk team, Sonnet): machine and processor manuals

2026-12-10 02:45 EST (07:45 UTC): started. Read BRIEF.md, panels.js (303, 808, 909, D, 106 and the step sequencer), the solo pages, the Classics, Drums, Synths (sampler) and Processors specs by loading the engine files in Node (scratch script outside the repository, same method as tools/classics-check.js), presets.js factory lists, RESEARCH.md and the Operator Crew transcripts A1, A4, A7 and the Box Crew report for sources and document addresses.

## 2026-12-10 02:54 EST (07:54 UTC)
Read-only spec dumps in Node (exit 0) for tb303, modeld, juno, drums, sampler and processors; no check suite run (documents only).
Written: docs/manual/machines/hvt-303.md, hvt-808.md, hvt-909.md, hvt-d.md, hvt-106.md, sampler.md, README.md and docs/manual/processors/processors.md.
Facts that differ from the brief or from my first notes: Processors.types() returns eleven original units, plus four newer ones from E1 (comp, truepeak, plate, room) in the working tree, left undocumented as unfinished; the HVT-D rows pitchWheel, mixOsc*On, mainOn and a440 are now in Classics.spec('modeld'), so those controls are drawn when the engine has the rows; the 808 and 909 solo pages pass no kick, drive or presets to the shared bar (presets: false), so the factory kits are not offered there; the 808 accent ratios are per voice from the service notes' table, not one fixed value.
Links: only addresses that transcripts record; the 808 and 909 service notes and the 106 owner's manual say "not linked" or name search-result addresses as such.

## 2026-12-10 02:58 EST (07:58 UTC)
Ruling 5 applied: third-party hosts removed from the manuals (303 service notes and schematic; 808 and 909 service notes; 106 service manual and the hinzen address; D drawings and the synfo service manual). Those rows now read "not linked here; found only as a third party's scan" with date and edition kept. Maker and open-standard links kept (cdn.roland.com, rolandcloud.com, cdn.inmusicbrands.com, soundonsound.com, sfzformat.com, linuxsampler.org). README states the rule. grep for bee.mif, fdiskc, archive.org, schematicsforfree, synfo, emusic-diy, dinsync, hinzen over docs/manual: no match (exit 1).
