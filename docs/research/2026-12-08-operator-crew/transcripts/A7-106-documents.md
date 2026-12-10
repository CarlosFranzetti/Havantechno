# A7: the documents of the Roland Juno-106 (Operator Crew)

Agent A7 (Sonnet), 8 December 2026 ET (9 December UTC). Layout follows `A1-303-documents.md` and `A4-D-documents.md`. Nothing was copied into the repository; documents were fetched to `/tmp/claude-0/a7/` and read there. Every line below is my own wording, a part number, a figure or a short quoted label. Nobody has listened to the HVT-106 and it has not been compared with a real unit; this document says nothing of either.

## 0. What I found and what I read

**Headline.** I could read four pages of the Roland Juno-106 *service manual* (dated JUL. 31, 1984): the two adjustment pages, the block diagram and the module-board schematic. I could **not** read the owner's manual: every host that carries it is refused by this session's proxy or does not resolve. So the panel's printed marks and ranges, the chorus rates and the key-assign behaviour in normal (non-test) mode are **not** read from any Roland document; what I give for them is a search summary or memory and is marked so. The Juno-60 service documents were not found.

Source tags: **READ-IMAGE** = I looked at the page as an image myself (these are scanned GIFs, there is no text layer); **READ-TEXT** = read in a text file or page text; **SEARCH** = search-tool summary only, not read; **MEMORY** = from memory, unverified.

| Id | Document | Address | How read |
|---|---|---|---|
| SM1 | "JUNO-106" service manual, **ADJUSTMENT, page 1** (dated JUL. 31, 1984): the adjustment order, DC supply voltages, the test program with its switch table and 8-row bank table, DCO CV offset, VCA bias, VCA offset | `https://emusic-diy.org/_media/rolandmanuals:juno106:j106cal1.gif` (GIF 2936 x 2116, HTTP 200, 230 KB; listed on `https://emusic-diy.org/rolandmanuals` under "Roland Juno 106 Service Manual: Page 1, Page 2, Page 5, Page 13") | READ-IMAGE of the whole page (1600 px overview) and a full-resolution crop of the 8-row table. Legible down to every printed figure. |
| SM2 | same manual, **ADJUSTMENT, page 2**: module-board layout with test points TP1 to TP22, key designation, procedures 5 to 13 (VCF resonance, VCA gain, VCF frequency, VCF width, noise level, PWM, chorus bias, load offset, MIDI function switch check) | `.../j106cal2.gif` (GIF 2928 x 2160, 270 KB) | READ-IMAGE of the whole page and a full-resolution crop of procedures 5 to 8 and 10. The two trimmer tables whose headings sit in the neighbouring column (see 4.2) were assigned to their procedures by their position and by the schematic's labels. |
| SM5 | same manual, **BLOCK DIAGRAM, page 5** | `.../j106_05.gif` (GIF 3000 x 2319, 249 KB) | READ-IMAGE of the whole page; crops of the panel-board and jack/bender-board blocks. |
| SM13 | same manual, **MODULE BOARD schematic, page 13** | `.../j106_13.gif` (GIF 3000 x 2177, 464 KB) | READ-IMAGE of the whole page; crops of the voice block (IC10, IC12, IC13, IC11), the DCO clock block (IC35, IC33, IC34, IC37, IC39, IC38, IC36) and the VCA-CV, noise and power block. The lower-left S/H and D/A area was read only at overview size, so its resistor and capacitor values are not given. |
| BV | "Finding Bad Voice Chips", by Philip Pilgrim (text file) | `.../rolandmanuals:juno106:sickjuno.txt` (2.6 KB) | READ-TEXT in full. A technician's note, not a Roland document. |
| WK6, WK60 | Wikipedia "Roland Juno-106" and "Roland Juno-60" (wikitext) | `https://en.wikipedia.org/w/index.php?title=Roland_Juno-106&action=raw` and `...Roland_Juno-60...` (HTTP 200) | READ-TEXT by keyword search of the text (voice count, oscillator, LFO, chorus, 80017, chips). Secondary source. |
| OM | Juno-106 owner's manual | candidates seen as search results: `https://www.rolandcloud.com/getmedia/3d48e0af-afa3-4368-a68b-6d297cab4625/JUNO-106-Manual-E.pdf?ext=.pdf`, `http://www.hinzen.de/midi/juno-106/manual/` (linked from the emusic-diy page), `https://www.scribd.com/document/558261364/Juno-106`, `https://www.adorama.com/col/productManuals/ROJU06A.pdf` (a JU-06A manual), `https://cf3.zzounds.com/media/Product_Manual-79f4c5b08a32db8d6c98d3f27a0b4ad6.pdf`, `https://r2.gear4music.com/media/104/1047297/download_1047297.pdf` | **NOT READ.** See the host table below. |
| SMC | "Roland juno106 ... complete service manual" (a commercial listing), Matrixsynth post "Roland JUNO-106 Synthesizer Service Manual: Maintenance, Adjustments, Schematic" | `https://www.emanuals.com/roland-juno106-juno-106-juno-106-complete-service-manual.html`, `https://www.matrixsynth.com/2021/07/roland-juno-106-synthesizer-service.html` | **NOT READ** (refused / no DNS). They show the complete manual exists; the four pages above are what this session could reach of it. |
| JUNO-60 | Juno-60 service notes or owner's manual | none found | **NOT FOUND.** Only Wikipedia (WK60) was read for the 60. |

**Host by host** (curl through the proxy unless stated; time 20:14 to 20:40 ET, 9 December 01:14 to 01:40 UTC):

| Host | Result |
|---|---|
| `emusic-diy.org` | reachable (HTTP 200): `/rolandmanuals` page, four GIFs, the text file. The `/schematics` and `/roland` pages also load; neither lists Juno material I could find beyond the above. |
| `cdn.inmusicbrands.com` | reachable (HTTP 200 on the root); it carries Moog and other inMusic brands, not Roland, so nothing for this instrument. |
| `en.wikipedia.org` | reachable (HTTP 200). |
| `www.roland.com`, `static.roland.com`, `cdn.roland.com` | `connect_rejected`, 403 from the proxy (`[agent-proxy]` line named `www.roland.com:443`); curl code 000. |
| `support.roland.com` | HTTP 302 by curl; WebFetch of its Juno-106 technical-specifications article: HTTP 403. Not read. |
| `www.rolandcloud.com`, `www.hinzen.de`, `www.matrixsynth.com`, `www.sweetwater.com` | WebFetch: `getaddrinfo ENOTFOUND` (not in the session's allowed network domains). Curl: code 000 for rolandcloud. |
| `archive.org`, `www.synfo.nl`, `www.manualslib.com` (HTTP 403), `www.scribd.com`, `www.emanuals.com`, `www.vintagesynth.com`, `www.synthxl.com`, `www.synthmanuals.com`, `bitsavers.org`, `elektrotanya.com`, `www.sdiy.org`, `www.polynominal.com`, `www.retrosynth.com`, `www8.atwiki.jp`, `www.adorama.com`, `cf3.zzounds.com`, `r2.gear4music.com` | refused or not resolving (curl code 000, or 403). I did not try to route around any of these. |
| `github.com` | HTTP 400 on the root by curl (no clone attempted; A8's job). |
| Firecrawl | not used (out of credits until 06:40 UTC on 9 December, per earlier agents). |
| WebSearch | worked (five queries); results are summaries only and are tagged SEARCH. |

**What would unblock the owner's manual:** `www.roland.com` or `static.roland.com` (the plug-out and hardware manuals), `www.rolandcloud.com`, or `www.hinzen.de` allowed in the session's network settings, or the owner supplying the PDF. For the rest of the service manual (CPU board, jack board with the chorus, power supply, parts list, parts change notes), `www.matrixsynth.com` or `www.emanuals.com` allowed, or the PDF supplied.

**Page numbers.** The emusic-diy page labels the four scans "Page 1, Page 2, Page 5, Page 13" and names the files `cal1`, `cal2`, `_05`, `_13`. I use SM1, SM2, SM5, SM13 for those pages. The scans themselves carry the header "JUNO-106" and the date "JUL. 31, 1984" but no printed page number; the numbering is the host page's.

## 1. Signal path (what the documents show)

From SM5 (block diagram) and SM13 (module board), READ-IMAGE; Wikipedia where stated.

1. **Keyboard and CPUs.** A 61-key keyboard (SM5, "KEY BOARD (61 KEYS)"), scanned by a master CPU on the CPU board (SM5: CPU (MASTER) IC1, ROM IC2, RAM IC3, address latch IC6, latch and decode IC7 to 9, decode and LED drive IC10 and IC13). The panel board holds the LED matrix, the switch matrix and the pot multiplexer (IC1 and IC4 on that board). The master CPU talks by a **serial link** ("SERIAL IN") to a **slave CPU IC29** on the module board (SM13, SM5). The slave CPU drives the module board: a D/A converter, three 8-way analogue multiplexers and banks of sample-and-hold amplifiers (see 3). MIDI IN, OUT and THRU are on the MIDI board (SM5).
2. **DCO** (SM13). The slave CPU's data bus loads two **82C53** programmable timers (IC33, IC34; each shows pins A, CLK, GATE, OUT, DB0 to DB7). A crystal oscillator (marked "8MHz" on the drawing) goes through a **40H161** counter (IC35, with TP5 at its output) to the timers' CLK inputs. The timer outputs (CH1 to CH6 lines, "CH1 ... CH6" labels) go to the **MC5534** chips as CLK X and CLK Y. So each voice's pitch is a digital divide of one clock, set by the CPU: this is a *digitally controlled oscillator* with no analogue exponential converter in its pitch path.
3. **Waveform chip MC5534** (SM13, IC12 drawn; SM5 lists IC4, IC8, IC12). One chip serves **two voices**: pins "CLK X / CLK Y", "INTEG Xin / Yin", "WAVE Xout / Yout", "SUB Xout / Yout" and a shared "PWM CV" input with an on/off line; an integrating ramp (saw) per voice with a pulse and a sub output. A **4052** dual 4-channel analogue switch (IC10, one per MC5534, labelled X and Y with A and B select pins) switches between integrator resistors printed R85 399K, R87 200K, R86 100K (X) and R82 399K, R83 200K, R84 100K (Y), with C52 and C54 0.001 uF integrating capacitors drawn. My reading: the 4052 picks the integrator's input resistor per octave range (16', 8', 4'); the drawing does not say so in words. [reading, from the drawing]
4. **Mixing of waveform, sub and noise** (SM13): the "WAVE" output goes through a diode (D5/D6) and a 27K resistor (R97/R101) toward the filter module; the "SUB" output through a transistor stage (Tr19/Tr16, R101/R102 27K and 33K) to a separate input; the **noise** comes from one shared generator (IC14 BA662 with transistors Tr21 2SC945 "Noise Selected", Tr22, Tr14, "NOISE LEVEL" trimmer VR32 100KB) onto a "NOISE SIG." line to every voice (SM13, lower right).
5. **Voice filter and VCA: the module marked `A1QH800170`** (SM13: IC13 and IC11 are drawn and labelled with this text; SM5 gives "VCF, VCA IC3, 5, 7, 9, 11, 13", six modules, one per voice). Pins as printed on the drawing: VCF IN, RESO CONT, VCF CONT, VCF OUT, VCA IN, VCA CONT, VCA OUT, plus supply and ground. Trimmers around each module: for channel 1, VR26 "RESO", VR28 "WIDTH", VR29 "FREQ", VR27 "VCA GAIN", VR30 "VCA offset" (the other channels follow the number pattern in 4.2). Channel 1 has test points TP8 (near the VCA out pin) and TP19 (near the VCF out pin). The module is a single package containing a voltage-controlled filter and a VCA; the drawing does not show what is inside (see 3). Pitch tracking of the filter is by its own CV (VCF CV from the multiplexed S/H bank), not by the DCO clock.
6. **Voice sum.** The six VCA outputs (CH1 to CH6) go through 33K resistors (R3, R4 ... on the drawing) to the summing amplifier **IC1a** (M5218L), whose output is "SIG. OUT" to the jack board (SM13 and SM5, "SUM IC1").
7. **Jack board** (SM5): **HPF** (IC3, IC4; control lines "HPF A, B" from the module board's latch IC40) then **VCA** (IC5, control "VCA LEVEL") then the **CHORUS** (IC8 to IC11) fed by an **LFO (CHORUS)** (IC1, IC2) that supplies two triangle shapes and an on/off line, then the VOLUME control (two-ganged), the OUTPUT jacks with a H / M / L level switch each, and two headphone amplifiers ("HA", IC7 and one more). Also on the jack board: a tape interface (LOAD, SAVE: filters IC12, IC13 and IC12), the PEDAL HOLD and PATCH SHIFT jacks, and the TUNE control (SM5). The signal chain is therefore **DCO to filter to VCA (per voice) to sum to HPF to master VCA to chorus to volume**.
8. **Bender board** (SM5): a PB-9 bender (a lever: a potentiometer with a push contact "LFO TRIG"), "BENDER INTERFACE" (IC1, IC2), three sensitivity controls "BENDER DCO", "BENDER VCF", "LFO SENS", a PORTAMENTO control and a PORTAMENTO ON/OFF switch.
9. **Power supply board** (SM5, SM1): +15 V, -15 V, +5 V, +5.0 V, +9 V, RESET, digital and analogue ground.

**Wikipedia (WK6, READ-TEXT):** six voices; one DCO per voice (pulse, saw, square, noise); ADSR envelope generator; LFO triangle with delay and rate; chorus; 128 patches (the 60 has 56); one performance lever for pitch bend and modulation. "The Roland MKS-7 Super Quartet ... used the same 80017 filter chip as the Juno-106" (WK6).

## 2. The panel, control by control

**The owner's manual was not read, so no control's printed marks or ranges come from it.** What I can state from the service pages:

### 2.1 The panel as listed in the block diagram (SM5, READ-IMAGE, the box "PANEL BOARD")
- **Sliders (pots through the multiplexer):** LFO RATE, DELAY, PWM, DCO LFO, NOISE, SUB OSC., VCF FREQ., RESONANCE, VCF ENV., VCF LFO, KYBD, VCA LEVEL, A, D, S, R (16 in all).
- **Switches (switch matrix):** BANK NO. 1 to 8, PATCH NO. 1 to 8, KEY TRANSPOSE, POLY I and II, GROUP A/B, CHORUS I, II, OFF, SAVE, LOAD, VERIFY, the two waveform buttons (drawn as a sawtooth and a pulse), 4', 8', 16' (range), WRITE, MANUAL, MIDI CH, HPF FREQ 0 to 3, PWM LFO/MAN, VCF POLARITY, VCA ENV/GATE.
- **LEDs (LED matrix):** bank number, patch number, key transpose, poly I and II, group A/B, chorus I and II, save, load, verify, waveform and range lamps.
- **Off-panel and rear controls on the jack and bender boards:** TUNE, VOLUME, the H/M/L output level switches, BENDER DCO, BENDER VCF and LFO SENS, PORTAMENTO and its ON/OFF switch, PEDAL HOLD, PATCH SHIFT, MIDI FUNCTION (positions I, II, III) and MEMORY PROTECT (SM5).

### 2.2 The test mode's switch functions (SM1, READ-IMAGE; this is the *test program*, not normal play)
Enter: hold KEY TRANSPOSE and switch on; the display shows two dashes of 8s (read as "88"). In test mode: POLY 1 = UNISON (all six modules on a pressed key); POLY 2 = NON ROTARY (voices assigned to the keys in the order CH1 to CH6 while earlier keys are held; one-key staccato always CH1); POLY 1 and POLY 2 together = ROTARY (assigned cyclically; "7th key steals the voice from the 1st key"); the display shows the assigned channel. BANK GROUP A/B = HOLD OFF/ON; TAPE CHECK LEDs and MIDI CH have test functions (MIDI CH turns the D/A output to 0 V). Pressing BANK buttons 1 to 8 sets a fixed front-panel state (the table in 4.1) and PATCH buttons do nothing.

What this tells about **normal** play is only indirect: the names UNISON, NON ROTARY and ROTARY exist as voice-assignment schemes. The meaning of POLY I and II alone in normal play is **not read**; a search summary (SEARCH) says "the Juno-106 offers two Assign modes, Poly 1 and Poly 2" (Roland's plug-out documentation as summarised) and nothing about unison; from memory (MEMORY), unison is a separate mode on the hardware. Not relied on.

### 2.3 Stated ranges and printed marks (all SEARCH, none read)
From a search summary of Roland's support page "JUNO-106 ... Technical Specifications" (`support.roland.com/hc/en-us/articles/201966419-...`, refused by me, 403) and of a Sweetwater copy:
- Keyboard 61 keys, five octaves.
- LFO: rate 0.1 Hz to 30 Hz; delay time 0 to 3 s; triangle wave; modulates the DCO and the VCF.
- Envelope (ADSR): attack 1.5 ms to 3 s; decay and release each 1.5 ms to 12 s; sustain 0 to 100 % level.
- HPF: four positions, 0 / 1 / 2 / 3, non-resonant.
- Portamento: time knob plus an on/off switch (a Roland blog, as summarised).
- Bender lever with separate DCO and VCF sensitivity knobs.
- Chorus: two depths, Chorus II stronger than Chorus I (Roland blog as summarised); **no chorus rate in Hz found.**

From WK60 (READ-TEXT, citing a July 1982 magazine review): the **Juno-60's** chorus has two buttons with "slow modulation rates of 0.4 Hz and 0.6 Hz", and both buttons together give a stronger chorus; the Juno-60 has a high-pass filter that "would boost the bass level in its lowest position". The two chorus figures conflict with the 0.513 and 0.863 Hz the engine uses (from a different, measured source, see 4); I do not settle which applies to the 106.

## 3. The ICs and active parts

"Read" = printed on a service page I read as an image (SM13 module board unless noted). Types not printed on the four pages are marked.

| Designator | Part as printed | Role | Tag |
|---|---|---|---|
| IC29 | uPD7811G (the drawing also prints "uPD7810G" along the chip edge) | **slave CPU** of the module board, 12 MHz crystal X1; a note says "MODE 0: grounded, MODE 1: pulled up. When IC29 is uPD7811G-102 and IC39 and IC37 are absent, see PARTS CHANGE NOTES": a later part with built-in ROM replaced the external ROM and latch | READ-IMAGE |
| IC37 | 2764 | 8K x 8 EPROM holding the slave CPU's program | READ-IMAGE |
| IC39 | 40H373 | octal latch for the slave CPU's address/data bus (address latch, SM5) | READ-IMAGE |
| IC33, IC34 | 82C53 | the **DCO timers** (three counters each; this is the 8253's CMOS form): CLK, GATE, OUT per counter; 6 voices use 6 counters | READ-IMAGE (type); role from the drawing's pin labels |
| IC35 | 40H161 | 4-bit binary counter between the crystal (printed "8MHz") and the timers; TP5 at its output | READ-IMAGE |
| IC38, IC36 | 40H004, 40H000 | inverter and NAND gates in the timer gating and write logic (with TP6) | READ-IMAGE (types); role inferred |
| IC40 | 40174 | hex D latch holding control bits: HPF A and HPF B, CHORUS lines, VCA LEVEL to the jack board (the little tables "MODE 0 1 2 3" and "CHORUS OFF / I / II" on the drawing list the line states) | READ-IMAGE |
| IC4, IC8, IC12 | MC5534 (printed on IC12; IC4 and IC8 from SM5 "WAVEFORM IC4, 8, 12") | **DCO waveform generator**, one chip per two voices (X and Y) | READ-IMAGE |
| IC10 (and the matching 4052s of the other two chips, designators not read) | 4052 | dual 4-way analogue switch selecting integrator resistors per range | READ-IMAGE (type) |
| IC3, IC5, IC7, IC9, IC11, IC13 | the module package marked `A1QH800170` | **per-voice filter and VCA** ("80017A" is the name the repair literature uses); pins VCF IN, RESO CONT, VCF CONT, VCF OUT, VCA IN, VCA CONT, VCA OUT | READ-IMAGE (marking and pins; the package marking may be read as `A1QH80017O`, I could not separate the last character); "80017A" itself is SEARCH/MEMORY and WK6 says "80017" |
| inside the 80017A | an IR3109-type quad OTA filter and VCA stages | SEARCH: a hobbyist page (`polynominal.com/roland-ir3109`) describes the IR3109 as a quad OTA IC "developed in the 80s by International Rectifier for Roland" and lists the Juno-106 as "encapsulated on 80017a"; an eBay listing sells AR80017 replacements. The VCA part is **not** confirmed by any source I read. Neither a BA662 nor an IR3109 is drawn on the pages I read. | SEARCH |
| IC1a, IC1b (module board) | M5218L | dual op amp; IC1a is the voice **sum amplifier** (SIG. OUT); IC1b is shown next to IC17 in the S/H area | READ-IMAGE |
| IC23, IC24, IC26 | 4051 (with the note "except TC4051": a TC4051 does not fit these positions) | 8-way analogue **demultiplexers** (DMUX in SM5): IC24 for DCO CV and sub level, IC23 for VCF CV, VCA level and PWM CV, IC26 for VCA CV, resonance CV and noise level | READ-IMAGE |
| IC25 | 7407 | open-collector buffers with a 22K x 4 pull-up network RA2, drives the multiplexer address lines | READ-IMAGE |
| IC15, IC18, IC21, IC22 | "064 x2" (printed so) | quad-type op amps used as **sample-and-hold buffers** with hold capacitors (.01 uF values, C65 to C87) for the VCF CV, VCA CV, resonance CV, VCA level and PWM CV channels | READ-IMAGE (as printed; the full part name is not printed) |
| IC16, IC19, IC20 | "072 or 082 x3" | op-amp S/H buffers for the six DCO CV channels | READ-IMAGE |
| IC17a, IC17b | "082" | PWM CV buffer and sub-level S/H | READ-IMAGE |
| IC27, IC28 | "082 x2" | op amps after the D/A (offset VR33 "DCO CV offset", VR34 "VCA BIAS") | READ-IMAGE |
| IC30, IC31, IC32 | 4050 x3 | hex buffers driving the **R-2R resistor network RA3**; with IC27 and IC28 this is the slave CPU's **D/A converter** ("D-A IC28, 30, 31, 32" in SM5) | READ-IMAGE |
| IC14 | BA662 | the **noise generator** stage with Tr22 (noise junction), Tr21 2SC945 ("Noise Selected"), Tr14 (output); NOISE LEVEL trimmer VR32 | READ-IMAGE |
| LC1 | "DSS-310" printed beside it | supply filter on the +5 V and +15 V lines (value not read) | READ-IMAGE |
| CPU board (SM5): IC1, IC2, IC3, IC6, IC7 to IC9, IC10, IC13 | only roles printed: CPU (master), ROM, RAM, address latch, latch and decode, decode and LED drive | **types not on the pages I read**; a note says "SEE PARTS CHANGE NOTES" for IC2 and IC3 | READ-IMAGE (roles) |
| Jack board (SM5): IC3, IC4 | roles: HPF | types not read | READ-IMAGE (roles) |
| IC5 | role: VCA (master level) | type not read | READ-IMAGE (role) |
| IC8 to IC11 | role: **chorus** (the bucket-brigade delay lines and their clock) | types not read. SEARCH: several sources say the Juno-106's delay chip is the **Panasonic MN3009**, "a 256-stage bucket brigade chip", two of them on the jack board, and that a noisy chorus is cured by replacing them; one forum post quotes the datasheet delay range as 0.64 ms to 12.8 ms. WK60 (READ-TEXT) says the **Juno-60's** chorus uses "two identical circuits incorporating two ICs (MN3009 and MN3101)". The Juno-106's clock-driver type is **not found**; MEMORY says the MN3101 clock driver is shared by the family, not relied on. | SEARCH / WK60 |
| IC1, IC2 | role: LFO (chorus) | type not read | READ-IMAGE (role) |
| IC12, IC13 | role: tape-interface filters | types not read | READ-IMAGE (role) |
| IC7 and a second amplifier | "HA", headphone amplifiers | types not read | READ-IMAGE (role) |
| Bender board IC1, IC2 | role: bender interface | types not read | READ-IMAGE (role) |
| Transistors | Tr21 2SC945 is the only transistor type printed on the module board crops I examined; Tr7, Tr14 to Tr20, Tr22 to Tr24 and Tr15 to Tr18 carry no type | | READ-IMAGE |
| Voice "SIMs" (BV) | the repair note says there are only **three voice ICs** in a Juno-106, two voices each (it numbers them V6&5, V4&3, V2&1, right to left, "black epoxy coating"), and a smaller **filter SIM** per voice, with trimmers around each; a bad voice IC kills one pair; it has seen "only 2" filter failures and "about 12" voice-IC failures | consistent with the MC5534 (3, two voices each) and A1QH800170 (6) above | READ-TEXT |

Not found in any document I read: a datasheet for the MC5534, the 80017A or the MN3009; the 80017A's inside (SEARCH only, a single thin source); the master CPU's type; the chorus clock driver and the chorus LFO's chips; the transistor types of the voice circuits.

## 4. Stated figures and the calibration procedures (SM1, SM2, READ-IMAGE)

### 4.1 Order, supply voltages and the test-bank table
Adjustment order: power supply board, entering test mode, module board, jack board, checking MIDI function. Allow **at least 10 minutes** of warm-up, mandatory for the VCF adjustments (SM1).

**1. DC supply** (digital voltmeter, 10 mV resolution): VR1 for **-15 V +/- 10 mV** (point A); VR2 for **+5 V +/- 10 mV** (B); verify **+15 V +/- 0.8 V** (C) and **+5 V +/- 0.5 V** (D).

**Test program** (SM1): the eight BANK buttons set these panel states (all else the same: LFO rate 5, delay 0, range 8', PWM mode manual "M", HPF 1, VCF env 0, env polarity "N", VCF LFO 0, KYBD 10, VCA level 5, chorus 0, VCA ENV):

| Bank | Test function | Differences from the base state |
|---|---|---|
| 1 | VCA OFFSET | VCF freq 10, reso 0; sub 0, noise 0, PWM 0; ADSR 0 / 0 / 0 / 0 |
| 2 | SUB OSC | sub 10; S 10 |
| 3 | VCA GAIN VCF (also resonance, VCF frequency, width) | VCF freq **6.3**, reso **10**; S 10 |
| 4 | sawtooth | saw ON; S 10 |
| 5 | PWM 50 % | pulse ON; S 10 |
| 6 | NOISE LEVEL | noise 10; S 10 |
| 7 | VCF HIGH / LOW | VCF freq 10, reso 10; S 10 |
| 8 | RE-TRIGGER | pulse ON; A 0, D 1.3, S 0, R 1.3 |

(The numbers are slider positions on a 0 to 10 scale; the page does not give their units.)

### 4.2 The procedures (module board unless stated; trimmer numbers by channel 1 to 6)
| # | Adjustment | Test point and setup | Target |
|---|---|---|---|
| 2 | DCO CV offset | TP3, voltmeter 1 mV resolution, POLY 1 (unison in test mode); press MIDI CH so the D/A outputs 0 V | VR33 for **0 V** |
| 3 | VCA bias | TP7, voltmeter, MIDI CH on | VR34 for **+0.25 V to +0.27 V** |
| 4 | VCA offset | scope TP8 (CH1) to TP13 (CH6), bank 1 | VR30, 25, 20, 15, 10, 5 (CH1 to 6) for the **minimum thumps** (the drawing shows a pulse train vs a flat line) |
| 5 | **VCF resonance** | bank 3, hold **C4**, scope TP19 (CH1) to TP14 (CH6), after warm-up and after VCA bias | VR26, 21, 16, 11, 6, 1 for a **4.8 Vp-p sine wave** |
| 6 | **VCA gain** | bank 3, hold C4, scope TP8 to TP13, after resonance | VR27, 22, 17, 12, 7, 2 for a **6 Vp-p sine wave** |
| 7 | **VCF frequency** | bank 3, hold **C4**, frequency counter or tuner at TP8 to TP13, or the OUTPUT (POLY 1 + POLY 2, rotary, when checking at the output), after warm-up | VR29, 24, 19, 14, 9, 4 for **248 Hz ("B3 pitch")** |
| 8 | **VCF width** | bank 3, hold **C6**, same instrument | VR28, 23, 18, 13, 8, 3 for **992 Hz ("equal to B5 note")**; "Procedures 7 and 8 interact. Repeat ... within +/- 10 cents on the tuner" |
| 9 | **Noise level** | bank 6, scope TP8, hold any key, after VCA gain | VR32 for **4 Vp-p** |
| 10 | **PWM** | bank 5, scope TP8 to TP13, hold C4 | VR31 for a **50 % duty cycle** (tolerance **48 to 52 %**), all six channels within 48 to 52 %; then with PWM at 10 (after lowering and raising it again), all channels within **93 to 97 %** |
| 11 | Chorus bias (jack board) | scope on TP1 (CH1) and TP2 (CH2), VCA level 0, chorus I; feed a **10 Vp-p, 1 kHz** sine into TP2 of the module board | VR1 (CH1) and VR2 (CH2) on the jack board so positive and negative halves are symmetric about the centre line |
| 12 | Load offset (jack board) | TP5, voltmeter 1 mV resolution | VR3 for **0 mV** |
| 13 | MIDI function switch check | FUNCTION switch at each position | I: only the VERIFY LED lights; II: only SAVE; III: no LED |

The key-designation drawing on SM2 shows a 61-key keyboard from **C2 to C7** with C4, D4, A4, E5 marked and **A4 labelled 442 Hz**. My arithmetic (not printed): B3 at A4 = 442 Hz is 248.0 Hz and B5 is 992.2 Hz, so 248 Hz at C4 and 992 Hz at C6 are one semitone below each key's pitch, two octaves apart: the filter, resonating alone (bank 3: resonance 10, KYBD 10), tracks the keyboard at **one octave per octave** across that span. [inference from the printed figures]

The two adjustment pages say nothing of an envelope-time, LFO-rate or chorus-rate calibration; those figures are not in the pages I read.

## 5. What the HVT-106 must do to behave as the documents say

"Present" is my reading of `app/engine/classics.js` (`SPEC.juno`, `LAW.juno`, `MAP.juno`, `planJ`), the `JunoProcessor` in `app/engine/worklets/classics-processor.js` (lines 739 to 1109) and the `hvt106` panel in `app/ui/panels.js`, without running anything and without editing. **HAS** = the code does it; **LACKS** = it does not; **DIFFERS** = it does something else (how); **?** = could not tell from the code and the documents. Refs: SM1, SM2, SM5, SM13 as above; SEARCH rows are not from a document I read and must be verified before anything is changed.

| # | Behaviour | Source | Present |
|---|---|---|---|
| 1 | Six voices | SM5, SM13, WK6 | HAS (`planJ`, six slots, six processor voices) |
| 2 | Chain: voice DCO, filter, VCA, sum, then **HPF, master VCA, chorus**, then volume | SM5 | HAS: voices sum, HPF, chorus (`JunoProcessor`); the master VCA (IC5) is not a separate stage (`level` is a gain, see 22) |
| 3 | One DCO per voice with saw, pulse, sub, noise; saw and pulse independently switchable | SM1 table (separate saw and pulse columns), WK6 | HAS (`saw`, `pulse` booleans, `sub`, `noise`) |
| 4 | PWM: MAN or LFO, slider 0: 50 % duty (48 to 52 %), slider at 10: 93 to 97 % | SM1 bank 5, SM2 proc. 10 | HAS: duty 0.5 - 0.45 w, so 50 % to 5 % (equivalently 95 %); within the bands at both ends. DIFFERS by an extra `env` mode (the Juno-60's PWM-by-envelope) that the 106's switch (PWM LFO/MAN, SM5) does not have |
| 5 | Range switch 16', 8', 4' | SM5 | HAS (`range`, x0.5, x1, x2) |
| 6 | DCO LFO depth (slider "DCO LFO") | SM5 | HAS (`dcoLfo`, 400 ct at full, "conflict" with 300 noted in the row; not settled by any document read) |
| 7 | LFO: triangle with rate and delay; rate 0.1 to 30 Hz, delay 0 to 3 s | WK6 (shape); SEARCH (ranges) | DIFFERS from the SEARCH figures: rate 0.3 to 22.22 Hz, delay 0 to 2.79 s followed by a fade (Juno-60 measurements); the shape HAS |
| 8 | LFO manual trigger (the bender's push contact, "LFO TRIG") | SM5 | LACKS (`lfoAuto` is a different thing: it picks whether the delay restarts on the first note or on every note) |
| 9 | HPF with four positions 0 to 3, between the voice sum and the master VCA | SM5, SEARCH | HAS, four positions in the right place; the corner values (shelf at 65 Hz, 225 Hz, 720 Hz) come from sources that "disagree" per the row and no document I read gives them: ? |
| 10 | VCF: 24 dB low-pass with resonance; KYBD slider; LFO amount; envelope amount | SM5, SM13 (pins RESO CONT, VCF CONT) | HAS (four-pole ladder, `resonance`, `vcfKey`, `vcfLfo`, `envAmt`). The filter inside the 80017A is not documented in my sources: filter order and drive are ? |
| 11 | **VCF polarity switch** (normal / inverted) with a unipolar ENV slider | SM5 ("VCF POLARITY"), SM1 ("ENV POLA N") | DIFFERS: one bipolar `envAmt` slider (-1 to +1), 12 octaves at full; no switch |
| 12 | KYBD at its full setting tracks one octave per octave (248 Hz at C4 and 992 Hz at C6, one semitone under the key at A4 = 442) | SM2 proc. 7 and 8 (inference) | HAS at 1.0: `vcfKey` x 5 x (note - 60) / 60 octaves is one octave per octave at 1. Whether the self-oscillation lands one semitone under the key: ? (resonance up to 4 self-oscillates per the row; not measured against 248 / 992 Hz) |
| 13 | Resonance high enough for the filter to sine-oscillate at bank 3 (reso 10, freq 6.3), trimmed to 4.8 Vp-p | SM2 proc. 5 | ? (the row says the ladder "self-oscillates at 1"; the amplitude figure belongs to the module's trim and is not modelled) |
| 14 | VCA: env or gate | SM5 ("VCA ENV/GATE"), SM1 | HAS (`vcaMode`, gate rise 3 ms and release 6 ms from the Juno-60 measurement, not from a 106 page) |
| 15 | One ADSR shared by VCF and VCA | SM5 | HAS (`w.env` drives both) |
| 16 | Envelope times: attack 1.5 ms to 3 s; decay and release 1.5 ms to 12 s | SEARCH only | DIFFERS from the SEARCH figures: attack 1 ms to 3.25 s, decay and release 2 ms to 19.8 s (Juno-60 measurements). Neither is read from a 106 document |
| 17 | Chorus: OFF, I, II (three states) | SM13 (table "CHORUS OFF / I / II"), SM5 | HAS (`chorus` 0, 1, 2) |
| 18 | Chorus rates and delays for the 106 | not found; WK60 gives the 60's two rates as 0.4 and 0.6 Hz | DIFFERS from WK60: 0.513 and 0.863 Hz and a 1.66 to 5.35 ms swing (Juno-60 README); which is right for the 106 is ? |
| 19 | Chorus is built on bucket-brigade lines (MN3009, SEARCH) and is stereo, wet from both lines | SM5 (two outputs), SEARCH | HAS (two 256-stage BBD models in antiphase, left and right) |
| 20 | Chorus noise (BBD hiss) | none read | HAS a `chorusNoise` row labelled "prior" (not measured) |
| 21 | Output level switch H / M / L; headphone amps | SM5 | LACKS (only the `level` gain) |
| 22 | VCA LEVEL slider (a CV into the voice and master VCAs) | SM5, SM1 (VCA LEVEL 5 in the test base state) | DIFFERS or ?: `level` is an output gain (0 to 1.5, "prior"), not a CV into the VCAs |
| 23 | Bender lever with separate DCO, VCF and LFO sensitivities | SM5 | LACKS: `bend` is stored and drawn dimmed with a "not used by the engine" note; no VCF or LFO sensitivity rows, no bender input |
| 24 | Portamento: time control and an ON/OFF switch | SM5 | DIFFERS: a time row only (s^3 x 3 s from KR-106 per the row), no switch (0 is off) |
| 25 | Key transpose | SM5 | LACKS (no row; the keyboard in the page is a plain note range) |
| 26 | Key assign: UNISON, NON ROTARY and ROTARY exist (test-mode names) | SM1 | PARTLY: `poly` (the voice released longest ago, else steal the oldest held) and `unison`. LACKS a non-rotary mode (voices in the order CH1 to CH6 while keys are held; a lone staccato key always CH1); the rotary rule "the 7th key steals the first key's voice" matches the steal-oldest rule; the cyclic order of free voices differs from longest-released-first (a difference of detail: ?) |
| 27 | Master tune; A4 shown as 442 Hz in the keyboard drawing | SM2 | ? (`tune` is +/-100 ct with basis "prior"; whether the engine's reference is 440 or 442 Hz was not checked; the 442 is in the drawing used for calibration, and the manual's own reference pitch is not read) |
| 28 | DCO pitch is a digital divide of one clock, so the six voices are in tune with each other by construction | SM13 (82C53, 40H161, one crystal) | HAS in the sense that `voiceTune` is small (0.2 ct sd) and the drift is one curve for all six voices; both are labelled priors, and the oscillators are free-running PolyBLEP with fixed start phases, not timers: not the hardware's quantisation ? |
| 29 | Noise: one shared source, low-passed, level slider | SM13 (one generator, "NOISE SIG." to all voices) | HAS (shared noise low-passed at 5 kHz) |
| 30 | Patches: 8 banks of 8, groups A/B (128 patches), SAVE, LOAD, VERIFY, MANUAL, WRITE | SM5, WK6 | outside the engine: the app's own presets and projects play that part; not compared |
| 31 | Velocity: not mentioned in the block diagram | SM5 | HAS none (velocity ignored) |

## 6. Gaps

1. **The owner's manual is unread.** Panel printing, slider scales, patch and bank operation, normal-mode meaning of POLY I and II, the chorus buttons (is there an "I + II" state?), portamento range, bender ranges, transpose range, and the manual's own specification figures are all open. Allowing `www.roland.com` / `static.roland.com` / `www.rolandcloud.com` / `www.hinzen.de`, or supplying the PDF, closes it.
2. **The rest of the service manual** (CPU board, jack board with the chorus circuit, power supply, panel board, parts list and parts change notes) is unread: no chorus rates, no BBD and clock-driver types for the 106 from a document, no master CPU type, no filter or VCA internals. The module-board schematic's lower-left area (S/H arrays, D/A) was read at overview size only.
3. **The 80017A's inside and the MC5534** have no datasheet in my sources; the IR3109 relation is a single hobbyist page (SEARCH).
4. **Juno-60 documents:** none found; the engine's Juno-60 figures (rates, envelope times, chorus) come from open projects, not from any document I read.
5. Every number in "Stated ranges" under 2.3 is a search summary; the conflicts in rows 7, 16 and 18 of section 5 should be settled from the owner's manual or a measurement, not from this file.

## 7. Messages and files

Posted to A8 on the channel (what the schematic shows of the DCO, the voice modules and the CPUs). Final summary to `all` after this file. Files written: this file and `transcripts/log-A7.md`. Scratch (outside the repository): `/tmp/claude-0/a7/` (four GIFs, the text file, Wikipedia wikitext, PNG crops); none of it goes in the repository.

---

# Second pass: the whole service notes (written 2026-12-10 02:37 EST, 07:37 UTC)

Added on 10 December 2026 after the usage limit stopped the first pass. The first pass above is left as written; where this section changes it, section S9 says so. **Source: SN, "JUNO-106 SERVICE NOTES, First Edition", 21 pages, image-only PDF found by A8 in a public repository, read in A8's scratch folder (outside the repository; nothing copied in).** I read all 21 pages as images (110 dpi all, 220 to 400 dpi crops of the parts list, p.9 text, the p.15 chorus, HPF, LFO and summer blocks). Page numbers are those printed at the foot of each page, written **SN p.N**. Tags: READ-IMAGE (I read it on the page), MEMORY, SEARCH. Confidence: **high** = legible at the crop, **medium** = legible but one character could be misread, **low** = overview size only, **not legible** = I looked and cannot read it. **The owner's manual is still unread** (hosts refused, section 0 above); no Juno-60 document was found. Nobody has listened to the HVT-106 and it has not been compared with a real unit; nothing here says otherwise.

## S1. Page map of SN

1 specifications and exploded views; 2 panel parts and PARTS CHANGE NOTES; 3 and 4 PARTS LIST; 5 block diagram; 6 and 7 circuit descriptions (general, CPU board, key assignment, tape); 8 and 9 module-board descriptions and IC DATA; 10 panel and CPU board layouts; 11 panel and CPU board schematic; 12 module board layout; 13 module board schematic; 14 MIDI and jack board layouts; 15 jack and MIDI board schematic (chorus); 16 bender, fuse and power supply boards; 17 IC DATA (logic); 18 and 19 ADJUSTMENT; 20 and 21 MIDI. The four emusic scans of the first pass are SN p.18 (called SM1), p.19 (SM2), p.5 (SM5), p.13 (SM13); the host's "Page 1" and "Page 2" labels are wrong.

## S2. The specification page, SN p.1 (READ-IMAGE, high)

| Item | Printed figure |
|---|---|
| Keyboard | 61 keys, 5 octaves, C scale |
| DCO TUNE | +/-50 cents |
| DCO LFO MOD | +/-400 cents |
| DCO BENDER | +/-1200 cents |
| VCF CUTOFF FREQ | 5 Hz to 50 kHz |
| VCF RESONANCE | 0 to self oscillation |
| VCF ENV MOD | +/-14 octaves |
| VCF LFO MOD | +/-3.5 octaves |
| VCF BENDER | +/-3.5 octaves |
| VCF KEY FOLLOW | +3 / -2 octaves |
| ENV ATTACK | 1.5 ms to 3 s |
| ENV DECAY | 1.5 ms to 12 s |
| ENV SUSTAIN | 0 to 100 % |
| ENV RELEASE | 1.5 ms to 12 s |
| LFO RATE | 0.1 Hz to 30 Hz |
| LFO DELAY | 0 to 3 s |
| AUDIO OUTPUT | L -30 dBm, M -15 dBm, H 0 dBm |
| Size, weight, power | 992 x 320 x 120 mm; 10 kg; 25 W (20 W at 100 V) |

These agree with the search summaries of the first pass (so SEARCH becomes READ-IMAGE there).

## S3. CPU board, key assignment, firmware split (SN p.6, p.7, p.10, p.11; READ-IMAGE, high except p.11 values medium)

- Two CPUs, master IC1 (CPU board) and slave IC29 (module board), joined by a serial link at 31.25 kbaud (p.6). Master: scans 61 keys and 42 switches (full scan 1.6 ms), reads 16 pots and the bender through 4052 multiplexers (panel board IC1, IC4), drives LEDs, key assignment, patch edit and store, MIDI, cassette (2500 baud, 1024-byte groups, p.7). Slave: key on/off, timbre parameters, MIDI bender and modulation; reads tune, portamento, bender and LFO sense; writes the divide data into the 8253 timers; **generates the envelope, the LFO and portamento by program** (p.6). The ADSR and LFO are therefore firmware shapes, not RC circuits; the engine's Juno-60 shapes (analogue RC) are a different kind. The envelope curve itself is **not stated** in the pages: not legible/absent.
- Two key buffers (MIDI and keyboard) are ORed; no retrigger pulse when a held key is pressed on the other source (p.7).
- Patch RAM 2048 bytes (128 patches), battery BR2325-1HC (p.4, p.7). The p.7 text says "IC13 of CPU board is a 2048-byte RAM" while the p.11 drawing labels the RAM IC3 and IC13 as M54562/4: the two pages disagree (medium).
- CPU board designators (p.11): IC1 uPD7811G or 7810G; IC2 2764 (program EPROM); IC3 TC5517APL or MB8416-20L (RAM); IC4 TC40H000; IC5 TC40H032; IC6 TC40H373; IC7 TC40174BP; IC8, IC9 TC40H138; IC10 HD14555B (the sheet reads "4555"); IC11, IC12 4069UB; IC13 M54562P/M54564P; IC14 HD74LS03; IC15 M54522P or TD62084AP.
- Key assignment as the **test program** names it (SN p.18): POLY 1 = UNISON, POLY 2 = NON ROTARY (CH1 to CH6 in order while held; a lone staccato key always CH1), both = ROTARY (7th key steals the 1st). The normal-play meaning of POLY I and II is not in the pages.
- Switch matrix (p.6): bank 1 to 8, patch 1 to 8, range 16/8/4, waveform (pulse, saw), chorus off/1/2, PWM (LFO/MANUAL), ENV polarity (+/-), VCA (ENV/GATE), HPF 0 to 3, KEY TRANS, POLY 1, POLY 2, MIDI mode 1 to 3, GROUP, WRITE, SAVE, VERIFY, LOAD, MANUAL.

## S4. Module board: DCO, wave generator, D/A (SN p.8, p.9, p.12, p.13; READ-IMAGE, p.8 and p.9 text high, p.13 values medium or low)

- DCO: 8 MHz ceramic resonator (KMFC1034T1, parts list p.4), TC40H161P divider IC35 (divide by 2, 4 or 8 by range), two M82C53 timers IC33 and IC34 (six 16-bit counters). Divide data = key number plus LFO, bender, portamento and tune (p.8). Pitch is therefore a digital divide of one clock for all voices.
- Wave generator MC5534A (IC4, IC8, IC12, two voices each) with 4052 range switches IC2, IC6, IC10 choosing integrator resistors R85, R86, R87 (p.9, p.12). Sub oscillator is a flip-flop square one octave down, level set by a transistor's supply. DCO CV scaled with key and range keeps saw and pulse near **12 Vp-p**. PWM CV: **50 % at +6 V, 95 % at +0.6 V, off = -0.8 V** (p.9, high).
- Voice filter and VCA: module A1QH800170 (early) or A1QH80017A (later), fitted as IC13, IC11, IC9, IC7, IC5, IC3 for channels 1 to 6 (p.12). p.9 draws inside it a block "IR3109 chip" (exponential converter plus four OTA/buffer stages) and two BA662, one as resonance element and one as the VCA. VCF CV carries cutoff, ENV, LFO, key follow and bender; VCA CV carries ENV and GATE (p.9).
- D/A: 12 bits (upper 6 on PB0-5, lower 6 on PC2-7) through 4050 buffers (IC30 to IC32) and an R-2R network RA3; op amps IC27, IC28; demultiplexers IC24 (DCO CV, sub level), IC23 (VCF CV, VCA level, PWM CV), IC26 (VCA CV, RES CV, noise level; level-shifted by IC25 7407); sample-and-hold op amps IC15 to IC22; frame 4.2 ms (p.8, p.13; medium).
- Module-board ICs (p.13): IC1 M5218L (voice sum); IC2, IC6, IC10 4052; IC4, IC8, IC12 MC5534; IC14 BA662A (noise); IC15, IC18, IC21, IC22 TL064; IC16, IC19, IC20 TL072 or TL082; IC17 TL082; IC23, IC24, IC26 4051; IC25 7407; IC27, IC28 TL082; IC29 uPD7811G; IC30 to IC32 4050; IC33, IC34 82C53; IC35 TC40H161; IC36 TC40H000; IC37 2764; IC38 TC40H004; IC39 TC40H373; IC40 TC40174. (Medium: the "TL" prefix is from the parts list; the schematic prints only "064", "072/082".)

## S5. Jack board and the chorus circuit (SN p.15, p.14; READ-IMAGE, 220 to 400 dpi crops, values high unless marked)

**Chain.** SIG IN (jack-board pin 8) goes through C14 and the 4052 IC3 (see S6), M5218L IC4, the master VCA IC5 (uPC1252H2, level from the slave's VCA LEVEL), IC2b buffer, then two paths: **dry** straight to the summers, and **wet** through low-pass emitter followers Tr13 and Tr14, the BBD chips **MN3009 IC8 and IC10**, clock drivers **MN3101 IC9 and IC11**, followers Tr15 and Tr16, JFET followers **Tr11 and Tr12 (2SK30A)**. Both BBDs take the same input (via C44 and C47). Output summers: two inverting sections of **IC6 TA75558S**.

**Summer polarity (answer to A8's question on IC6).** OUT1: dry through R71 47K, wet through R72 39K, feedback R70 100K. OUT2: dry through R73 47K, wet through R74 39K, feedback R67 100K. The other op-amp input is grounded, so each section is inverting for both inputs. Dry gain -100/47 = -2.13, wet gain -100/39 = -2.56 (my arithmetic from the printed values), ratio wet to dry 1.21. Dry and wet are **inverted equally at each output**; the drawing does not show the wet inverted relative to the dry. Whether the BBD path itself inverts is not determinable from passive values. OUT1's wet comes from IC8 via Tr11, OUT2's from IC10 via Tr12; the two clock drivers are fed in antiphase.

**Chorus LFO** (IC1 TL062, IC2 M5218L): Schmitt trigger IC1a (R5 1M, R6 47K, R7 33K) and integrator IC1b (R8 2.2M, C3 0.1 uF). JFET Tr1 (2SK30A) with R4 680K and R3 2.2M switches the integrator resistance between two values, which is what the chorus mode switches (rate, not depth or delay). Triangle outputs TP4 (integrator) and TP3 (inverting stage IC2a) drive the two clock drivers in antiphase. **Rates are not printed.** My arithmetic from the values, assuming a symmetric output swing, C3 = 0.1 uF as read, the JFET fully on or off and its channel resistance neglected: thresholds are +/-0.70 of the supply swing (R7/R6); Tr1 on (680K shunt) about **0.55 Hz**; off (680K plus 2.2M) about **0.90 Hz**. Ratio 1:1.63. Which of I and II uses which state is **not determined** from the drawing. Three chorus states only: off, I, II.
The BBD clock frequency and delay times are **not legible/not stated** (the clock-driver RC values were read at overview size only).

## S6. The high-pass filter, four positions (SN p.15 crop h_hpf; READ-IMAGE, values medium, topology not settled)

IC3 (4052) selects one of four networks by HPF A and B (from IC40 on the module board); Tr3 inhibits it. Printed values near the four channels: caps .0047 (C11), .015 (C10), .022 (C6), .047 (C9), .01 (C8), series 47K resistors (R25 to R28, 47K x4), R24 220K, R22 and R20 47K, R19 10K, R18 100K, R23 and R21 1M. The panel's four positions are 0 to 3; the MIDI table (p.21) calls position 0 "off" ("11: off, 10: 1, 01: 2, 00: 3"). **I could not trace which capacitor and resistor give each position's corner, so no corner frequency is stated.** The HVT-106 uses 65 Hz shelf, flat, 225 Hz and 720 Hz, from "P3, sources disagree"; none of them is confirmed or refuted by these pages.

## S7. Power supply and bender (SN p.16; READ-IMAGE)
Secondaries 9.5 Vrms at 0.9 A and 19 Vrms at 0.25 A; +5 V AN7805 IC1 and M5231L IC3 with VR2 (+5.0 V ADJ); +/-15 V M5230L IC2 with VR1 (-15 V ADJ), pass transistors 2SB1015 and 2SD1406; +9 V rail; reset Tr3, Tr4. Bender board: PB-9 lever with LFO TRIG contact; TL022 IC1 and IC2; VR1 VOLUME 10K x2, VR2 to VR4 DCO, VCF and LFO sensitivities 50K, VR5 PORTAMENTO 50K; SW1 portamento on/off.

## S8. Adjustment and MIDI pages (SN p.18 to p.21; READ-IMAGE, high)
Same targets as the first pass section 4 (there labelled SM1 and SM2): supplies -15 V +/-10 mV (VR1) and +5 V +/-10 mV (VR2), 10 min warm-up; DCO CV offset 0 V at TP3 (VR33); VCA bias 0.25 to 0.27 V at TP7 (VR34); resonance 4.8 Vp-p and VCA gain 6 Vp-p at C4; VCF frequency 248 Hz at C4 and width 992 Hz at C6 (per-voice trimmers, items interact, within +/-10 cents); noise 4 Vp-p (VR32); PWM 48 to 52 % at 50 and 93 to 97 % at 10 (VR31); chorus bias 10 Vp-p at 1 kHz into TP2 (jack board VR1, VR2), offset 0 mV at TP5 (VR3). A4 is labelled 442 Hz in the key drawing; 248 and 992 Hz are one semitone below C4 and C6 at A4 = 442 (my arithmetic). MIDI (p.20, p.21): notes 24 to 108, **velocity ignored**, bender 14 bit (low 6 bits ignored on receive), mod wheel = controller 1, hold = controller 64, program change 0 to 63 group A and 64 to 127 group B, no MONO mode.

## S9. Parts list entries that matter to a model (SN p.3, p.4; READ-IMAGE, 220 dpi, medium to high)

| Function | Part (designator) |
|---|---|
| CPUs | uPD7810G (CPU IC2? external ROM, per p.2 note), uPD7811G-101 (CPU board), uPD7811G-102 (module board); the notes list -033, -037, -076 variants (p.2) |
| DCO | KMFC1034T1 8 MHz resonator, TC40H161P IC35, M82C53 IC33 and IC34 |
| Wave generator | MC5534A IC4, IC8, IC12 (three versions exist: MC5534, MC5534-1, MC5534A, p.2) |
| Filter and VCA | A1QH800170 or A1QH80017A, six per unit (compatible, but mixing versions in one unit not recommended, p.2); BA662A IC14 (noise); uPC1252H2 IC5 (jack board master VCA) |
| Chorus | MN3009 IC8 and IC10; MN3101 IC9 and IC11; 2SK30A Tr11, Tr12, Tr1 |
| Op amps and summers | M5218L, TL022 or IR9022, TL062, TL064, TL072, TL082, TA75558S |
| Other | 2SC945 "selected for noise generator"; 12 MHz KMFC1007T31 resonator for the CPUs; TLP552 photocoupler (MIDI in); BR2325-1HC battery |

Not in the parts list: datasheets, internal figures of MC5534, 80017A or MN3009.

## S10. Figure by figure: the HVT-106 today against the service notes

Engine figures read from `Classics.spec('juno')` rows in `app/engine/classics.js` (SPEC.juno, LAW.juno) and the `JU` constants and JunoProcessor in `app/engine/worklets/classics-processor.js`; no code edited. "Same" = equal figure; the SN figure is a printed range, not a measured curve.

| Figure | HVT-106 now | Service notes | Differs? (page, confidence) |
|---|---|---|---|
| Master tune | +/-100 ct (prior) | +/-50 cents (p.1, high) | yes |
| DCO LFO depth | 400 ct at full | +/-400 cents (p.1, high) | same |
| Bender range | row 0 to 12 st, stored, no bend input | +/-1200 cents DCO, +/-3.5 oct VCF, LFO sens slider (p.1, p.16) | engine has no bender: lacks |
| VCF LFO depth | 3.5 oct | +/-3.5 oct (p.1) | same |
| VCF ENV depth | bipolar slider, 12 oct | +/-14 oct; polarity is a switch (p.1, p.6, p.21) | yes (range, and control kind) |
| Cutoff range | 7.8 Hz x 2^(200 s/12), about 16.7 octaves by formula | 5 Hz to 50 kHz = 13.3 oct (p.1) | yes (top clamp in the engine not checked) |
| Key follow | 1 oct per oct at full, zero at note 60 | +3 / -2 oct (p.1); 61 keys, so same at the ends by my arithmetic | same |
| Resonance | self-oscillates at 1 | to self oscillation (p.1) | same in kind; pitch not compared |
| Attack | 1 ms to 3.25 s (Juno-60 measure) | 1.5 ms to 3 s (p.1) | yes, small |
| Decay, release | 2 ms to 19.8 s | 1.5 ms to 12 s (p.1) | yes (top end) |
| Sustain | 0 to 1 | 0 to 100 % | same |
| Envelope shape | analogue RC | slave CPU program; curve not stated (p.6) | cannot tell |
| LFO rate | 0.3 to 22.22 Hz (Juno-60 table) | 0.1 to 30 Hz (p.1) | yes |
| LFO delay | 0 to 2.79 s plus fade | 0 to 3 s (p.1) | yes, small |
| PWM | duty 0.5 minus 0.45 w; modes lfo, manual, env | 50 % to 95 % (equivalent by symmetry, my reading), modes LFO or MANUAL only (p.9, p.21) | env mode is extra |
| HPF | position 0 low shelf +6 dB under 65 Hz, 1 flat, 2 225 Hz, 3 720 Hz | position 0 called "off"; four networks on a 4052, corners not legible (p.15, p.21) | position 0 differs; corners cannot tell |
| Chorus rates | 0.513 and 0.863 Hz | circuit gives about 0.55 and 0.90 Hz by my arithmetic (p.15, medium); not printed | yes (small); derived |
| Chorus dry/wet | dry 0.44, wet 0.56 (ratio 1.27) | 100K/47K dry and 100K/39K wet, ratio 1.21 (p.15, high) | yes (small) |
| Chorus states | off, I, II | off, I, II (p.6, p.11) | same |
| Chorus stereo | two BBD lines, antiphase | two BBDs, two outputs, antiphase drivers (p.15) | same |
| Output level | one gain | H, M, L switch -30, -15, 0 dBm (p.1) | lacks |
| Velocity | ignored | ignored (p.20, p.21) | same |
| Voices | 6 | 6 (p.5) | same |
| Voice allocation | longest-released, else steal oldest; unison | rotary, non-rotary, unison named in test mode (p.18) | non-rotary lacks |
| Portamento | time row 0 to 3 s | pot plus on/off switch; time not stated (p.16) | cannot tell |
| Pitch reference | tune row, 440 or 442 not checked | A4 labelled 442 Hz (p.19) | cannot tell |

## S11. Corrections to the first pass above
1. "Page 1" and "Page 2" of the emusic scans are SN p.18 and p.19. 2. The 8 MHz and 12 MHz parts are ceramic resonators (KMFC1034T1, KMFC1007T31), not crystals. 3. The 4052 range switches are IC2, IC6, IC10, not IC10 only. 4. The 80017A inside is drawn on p.9 (an IR3109 chip block plus two BA662); the first pass said neither was drawn. 5. MN3009 and MN3101, the master CPU types, jack-board IC3, IC4, IC5, IC6 types and the transistor families are now read, not SEARCH or "not read". 6. New: ADSR and LFO are firmware; ENV polarity is a switch; HPF position 0 is "off" in the MIDI table; chorus has no I plus II state.

## S12. Still unread or not legible
The owner's manual (panel marks, slider scales, normal-mode meaning of POLY I and II, portamento and transpose ranges); any Juno-60 document; datasheets for MC5534, 80017A, MN3009; the envelope and LFO curves; the BBD clock frequency and delays; HPF corners; the chorus I and II state mapping; low-resolution parts of the module schematic (R and C values read at overview size). `tools/run-checks.sh` was not run: no code changed and the machine is shared.
