# Machine manuals

These manuals are written for this project. They describe the instruments and effects in Recut as they are built, from the code and from the research transcripts, and they name their sources. They do not copy the makers' documents, which are other people's copyright. Each machine file says which of the makers' documents the research read and where they can be found; it links only to the makers' own hosts (cdn.roland.com, rolandcloud.com, cdn.inmusicbrands.com) and to open standards and journalism (sfzformat.com, linuxsampler.org, soundonsound.com). A document the research found only as a scan on a third party's host is named with its date and edition and marked "not linked here; found only as a third party's scan"; its address stays in the research transcripts. These manuals ship in the app and on the public demo site, which is why.

Where a manual describes sound, nobody has listened and nothing has been compared with a real unit. Every figure comes from the code or from a named transcript.

## Machines

| File | Machine | Modelled on |
|---|---|---|
| `hvt-303.md` | HVT-303 bass line synthesizer | Roland TB-303 |
| `hvt-808.md` | HVT-808 rhythm composer | Roland TR-808 |
| `hvt-909.md` | HVT-909 rhythm composer | Roland TR-909 |
| `hvt-d.md` | HVT-D monophonic synthesizer | Moog Minimoog Model D |
| `hvt-106.md` | HVT-106 polyphonic synthesizer | Roland Juno-106 |
| `sampler.md` | Sampler | none (SFZ is its interchange format) |

The effect units are in one file, `../processors/processors.md`, with a section for each processor.

## Rule for the Info button

The Info button of each machine shows its file from this folder. The button reads the files by their headings, so the headings and their order must not change. Every machine file has these eight second-level headings, in this order:

1. What it is
2. Panel tour
3. The sequencer
4. Quick start (five numbered steps)
5. How it differs from the original
6. How it is made
7. The original's documents
8. Sources

A file may add a ninth heading, "Not explained from the code", after Sources. It lists anything on the panel that could not be explained from the code. Third-level headings inside a section are free.

The files are plain Markdown: headings, paragraphs, lists, simple tables and links. They contain no HTML and no images. A reader of the Info button should not need anything else.

## Keeping them true

When a panel control, an engine row or a range changes, change the manual in the same piece of work. The tables of ranges are read from the engine's spec rows (`Classics.spec('tb303')`, `Classics.spec('modeld')`, `Classics.spec('juno')`, `Drums.spec(type)`, `Processors.create(null, type).spec`), so a range that differs from the engine is a mistake in the manual. Controls that are drawn but not connected are marked as such (the HVT-106's BEND fader is one).
