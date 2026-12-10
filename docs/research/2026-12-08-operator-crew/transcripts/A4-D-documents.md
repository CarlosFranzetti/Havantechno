# A4: the documents of the Minimoog Model D (Operator Crew)

Agent A4 (Sonnet), 8 December 2026 ET (9 December UTC). Layout follows A1's `A1-303-documents.md`. Nothing was copied into the repository; the documents were read in a scratch folder outside it (`/tmp/claude-0/a4/`) and every line below is my own wording, a part number or a figure, or a short quoted label. Nobody has listened to the HVT-D and it has not been compared with a real unit; this document says nothing of either.

## 0. What I found and what I read

**The headline: I could read only two Model D documents, and neither is the 1970s manual or the service manual.** The two documents that matter most for A6 (the service manual with its schematics and calibration procedures, and the 1970s operation manual) exist on the web, but every host that carries them is refused by this session's proxy. Everything below that comes from them is a **search summary** (a one-paragraph summary returned by the search tool, not the page) or **from memory**, and is marked so.

Source tags: **READ-TEXT** = read in the PDF's own text layer (not OCR; page numbers certain); **READ-IMAGE** = looked at the page or drawing as an image myself; **SEARCH** = search-tool summary only, not read; **MEMORY** = from memory, unverified.

| Id | Document | Address | How read |
|---|---|---|---|
| RM | "Minimoog Model D User's Manual Version 2", (c) 2022 Moog Music Inc., the owner's manual of the **2022 reissue** (not of the 1970s instrument), 84 pages, printed page = PDF page | `https://cdn.inmusicbrands.com/Moog/Model%20D/Minimoog_Model_D_Manual.pdf` (10.97 MB; `curl` HTTP 200) | READ-TEXT in full, all 84 pages (pdftotext per page); READ-IMAGE of pages 16, 22, 26, 28, 32, 52 and 53 (panels and the signal-flow drawing). The signal flow is a two-page spread (52 and 53) and I saw both halves. |
| VCO1 | "MINI MOOG D, TRIPLE OSCILLATOR, BOARD 1", R.A. MOOG CO., TRUMANSBURG, NEW YORK, dwg no. 1441, dated 12/21/70, drawn by "Scott", one sheet, GIF 3000 x 2323, contributor line "Terry Michaels", hosting page names it "VCO Board - 151K - Early revision" | `https://emusic-diy.org/_media/moogmanuals:minivco1.gif` (page `https://emusic-diy.org/moogmanuals`; `curl` HTTP 200, 154 KB) | READ-IMAGE, whole sheet and four crops. Legible down to part values; a few values are marked "reads" below where the scan is ambiguous. |
| FSM | "The Minimoog Model D Technical Service Manual" by R. J. Folkman (Moog Music; one catalogue entry gives manual no. 993-043232.002, 82 pages) | seen as search results at `https://www.synfo.nl/servicemanuals/Moog/MINIMOOG-D_SERVICE_MANUAL.pdf`, `http://www.synthzone.com/midi/moog/minimoog/mm_svc_a4.pdf`, `https://archive.org/stream/moog_MINIMOOG-D_SERVICE_MANUAL/MINIMOOG-D_SERVICE_MANUAL_djvu.txt`, `https://ia801705.us.archive.org/0/items/JL11387/Minimoog%20Service%20Manual_text.pdf`, `https://www.benmook.com/tech/documents/Schematics%202/Schematics%201/minimoog2.pdf`, `https://manualmachine.com/moogmusic/minimoogd/4651727-service-manual`, `https://www.lost-manuals.com/pdf/moog-music--minimoog-204d--service--ID9864.pdf`, Scribd copies | **NOT READ.** `curl` to each: proxy 403 on CONNECT (`[agent-proxy] connect_rejected`) for manualmachine.com, lost-manuals.com, archive.org, synfo.nl, synthzone.com, benmook.com, scribd.com; WebFetch: "ENOTFOUND" for manualmachine.com, archive.org, synfo.nl. Firecrawl is out of credits until 2026-12-09 06:40 UTC (its message). I did not try to route around the refusals. What I know of the service manual is two search-tool summaries (section 6, marked SEARCH). |
| OPM | "The Minimoog Model D operation manual" (Thomas L. Rhea, Moog Music, 1974; "and Addendum" in a museum catalogue entry) | seen only as catalogue entries and mirrors (manualmachine.com, manualslib.com, manualshive.com, scribd.com), all refused | **NOT READ.** Not found in any host this session can reach. |
| WK | Wikipedia "Minimoog" | `https://en.wikipedia.org/wiki/Minimoog` (HTTP 200) | Searched the text for a few terms; only "44-note, low-note priority" and "24 dB/oct, 4-pole lowpass" in the infobox are used here (READ-TEXT). |
| Matrixsynth, Moog forum, Gearspace, Mini Moop (GitHub), ajhsynth, analoguediehard, Harmony Central, Modwiggler pages | | | SEARCH only (all refused or "not enabled for this session"). |

**What would unblock the real service manual:** `archive.org`, `synfo.nl` (or `synthzone.com`) and `manualmachine.com` allowed in the session's network settings, or the owner supplying the PDF. The service manual is the one document that gives the filter, contour and power-supply schematics and the calibration targets. Until then A6 has one board of the instrument (section 7).

**Reading-order caveat for RM.** RM is a manual for the reissue (2022). Its panel, controls and sound engine are described as the original's ("no changes have been made to the original sound engine", RM p.10), with additions listed on p.10 and p.20. I mark each fact **[orig]** (the reissue states or implies it is the original's behaviour), **[reissue]** (an addition or change, not in the 1970s instrument) or **[?]** (the text does not say). The additions the reissue lists on p.10: Fatar TP-9 keyboard with velocity and aftertouch, dedicated LFO, expanded patch bay, power-on commands, MIDI, external supply, spring-loaded pitch wheel; on p.20 two new rocker switches (OSC 3 / FILTER EG and NOISE / LFO).

## 1. Signal path

From RM p.52 and p.53 (READ-IMAGE) and RM pp.15 to 33 (READ-TEXT):

1. **Keyboard and MIDI** (RM p.52) outputs: key CV, key gate, a modulation amount from the mod wheel. The **pitch wheel** adds to the key CV. A **sample-and-hold glide block** with GLIDE (ON/OFF) and GLIDE (time) follows the key CV. **TUNE** adds a fixed offset to the oscillator CV. The Oscillator Input jack (external control) adds 1 V/oct.
2. The pitch CV feeds **OSC 1** and **OSC 2** directly (hard-wired), and **OSC 3** through the **OSC 3 CONTROL** switch (OFF = free-running). Each oscillator has RANGE, a waveform select, and (2 and 3) a FREQUENCY knob. The oscillator-modulation bus (OSCILLATOR MODULATION switch) adds to the CV of the oscillators. RM p.52 draws the modulation switch after the OSC 3 branch, so I read it as acting on the oscillators as a group; RM p.19 says "the Oscillators can be modulated". I could not tell from the drawing whether OSC 3 itself receives the modulation when it is the source: the sources list (p.19) includes OSC 3.
3. **Mixer** (RM p.26): five inputs, each with a volume knob and an ON/OFF rocker: OSC 1, OSC 2, OSC 3, NOISE (WHITE/PINK), EXTERNAL INPUT. The output feeds the **ladder filter**.
4. **External input** (RM p.27, p.36, p.52): the EXT. SIGNAL INPUT jack goes through the EXT. INPUT PREAMP (drawn with an OVERLOAD lamp) and the EXTERNAL INPUT VOLUME. With nothing plugged in, the main output "attenuated slightly" (drawn as FIXED ATTENUATION, p.52) is normalled to this input. The feedback is taken after the main-output volume (RM p.27: "the External Input Volume control is post Main Output volume. This means that the MAIN OUTPUT VOLUME knob will affect the amount of overload").
5. **Filter** (RM p.29, p.53): the ladder, with FILTER EMPHASIS (feedback), CUTOFF FREQUENCY; the cutoff CV is the sum of: cutoff knob, FILTER MODULATION switch (modulation bus), KEYBOARD CONTROL 1, KEYBOARD CONTROL 2, the filter contour (through AMOUNT OF CONTOUR), and the external filter CV input jack (+5 V on its ring for a pedal).
6. **VCA 1** (driven by the loudness contour, with the Loudness input jack's CV summed) then **VCA 2** (RM p.53: "VCA 1" and "VCA 2" are drawn in series, with a summing node between them where the A-440 reference joins through its switch).
7. After VCA 2: main-output VOLUME and MAIN OUTPUT switch, then the HIGH and LOW jacks (LOW is 30 dB under HIGH, RM p.33), and the PHONES volume and jack.
8. **Modulation bus** (RM p.52): the LFO (reissue only) and a "MOD VCA" (the MODULATION wheel's amount) after the MODULATION MIX; MODULATION MIX blends the OSC 3 / FILTER EG switch's source and the NOISE / LFO switch's source; the MOD. SRC. jack breaks the normalled noise connection. The bus goes to oscillators and filter through their two switches (RM p.20, p.24).
9. **Contours** (RM p.52): FILTER CONTOUR and LOUDNESS CONTOUR, each ATTACK TIME, DECAY TIME and SUSTAIN LEVEL; one **DECAY switch** (drawn as one switch ganged across both contours) and the gate from the keyboard OR the external V-trigger.

The reissue's colour code (RM p.15): orange switches connect modulation sources to destinations, blue switch audio sources, white performance features, black select between modulation sources.

## 2. The panel, control by control

Every line: control, printed marking, range or positions, source. "RM p.n" is read in the reissue manual. Marks were read in the page images (16, 22, 26, 28, 32); only where I quote a number was it legible.

### 2.1 Controllers (RM p.16, p.20 to p.21, p.23)
- **TUNE**: master tune of the oscillators (RM p.17: "the tuning of Oscillator-1 is determined by the master TUNE knob"). Printed marks (READ-IMAGE, p.16): -2, -1, 0 (top), 1, 2, with ticks between. The unit is not printed and I found no stated range in the text. [orig]
- **GLIDE** knob: printed 0 to 10 (p.16, image). RM p.80: "Glide Rate (octave): 1 millisecond to 10 seconds". Whether this means time per octave, I cannot tell: the line is under KEYBOARD in the specification, and reads exactly as quoted. **GLIDE** switch (rocker, ON). RM p.23: "the amount of time needed to transition from one note to the next". [orig]
- **MODULATION MIX**: printed from "OSC. 3 / FILTER EG" (counter-clockwise end) to "NOISE / LFO" (clockwise end), 0 to 10 marks (p.16 image). RM p.21: fully CCW = only the OSC. 3 (or FILTER EG) source; fully CW = only the NOISE (or LFO) source; centre = both equally. [orig for OSC 3 and NOISE; reissue for the other two]
- **OSC. 3 / FILTER EG** rocker (black): CCW source. "Originally this modulation source was fixed to OSC. 3". FILTER EG uses the Filter Contour's attack, decay and sustain (RM p.21). [reissue]
- **NOISE / LFO** rocker (black): CW source. "Originally ... fixed to NOISE". The mixer's NOISE white/pink switch also picks the noise for modulation: with WHITE selected the modulation source is **pink** noise, with PINK selected it is **red** noise (RM p.21, p.37). [orig for the noise behaviour, as stated; reissue for LFO]
- **MOD. SRC.** jack (RM p.21, p.37): inserting a TS cable breaks the normalled noise source; a TRS to TS insert cable also gives the noise send on the ring. [reissue panel; the normalled noise is original per "Originally"]
- **OSCILLATOR MODULATION** rocker (orange, in the oscillator bank panel, RM p.16, p.19): ON applies the modulation bus (mod wheel position times the mix) to oscillator pitch. **FILTER MODULATION** rocker (orange, in the filter section, RM p.29): ON applies it to the cutoff. Sources: "Noise Generator, Filter Contour, Oscillator 3, and LFO" (RM p.29). [orig]
- **Modulation wheel** (RM p.24): zero is all the way down. Applies the mix of the two selected sources to the destinations enabled by the two switches. [orig]
- **Pitch wheel** (RM p.24): zero at centre, "up a fifth in its maximum position and down a fifth in its minimum position"; RM p.80: "Pitch Bend Range: (+/-) 7 semitones". Spring-loaded to centre on release in the reissue (RM p.10, p.24); not stated for the original. [orig for range; reissue for the spring]
- **LFO RATE** (left-hand panel, push/pull knob, RM p.22, p.23): printed 0 to 10; pull up for square, down for triangle; RM p.80: "Rate: 0.05Hz to 200Hz". [reissue]
- **DECAY** rocker (left-hand panel, ON): see section 2.5. **GLIDE** rocker is repeated on the left-hand panel image (RM p.22: GLIDE ON, DECAY ON, LFO RATE, pitch and mod wheels). [orig]

### 2.2 Oscillator bank (RM p.16 to p.19, p.80)
- **RANGE**, one per oscillator: six positions printed **LO, 32', 16', 8', 4', 2'** (p.16 image; p.17: "five-octave range ... a sixth LO setting brings the pitch down even further"). RM p.80: "Frequency Range: 0.1 to 20kHz (In Six Overlapping Ranges)". [orig]
- **FREQUENCY** (osc 2 and 3 only; no frequency knob on osc 1, whose pitch is the TUNE knob): printed marks -7 ... 7 around the knob (p.16 image: -7, -5, -3, -1, 1, 3, 5, 7 with 0 at the top). RM p.17: detunes the oscillator from OSC 1. RM p.42 patch: "Perfect Fifth (7 semitones)", "Perfect Fourth (-5 semitones)". The unit printed is not stated; the marks match semitones. [orig]
- **WAVEFORM**, one per oscillator, six positions (RM p.17 to p.19): 1 TRIANGLE, 2 TRIANGLE/SAWTOOTH (osc 1 and 2 only), 3 SAWTOOTH, 4 PULSE 1 / SQUARE, 5 PULSE 2 / WIDE RECTANGLE, 6 PULSE 3 / NARROW RECTANGLE; **osc 3 has REVERSE SAWTOOTH in position 2** in place of the triangle/sawtooth ("REVERSE SAWTOOTH (OSCILLATOR-3 ONLY) ... similar to the regular Sawtooth wave"; RM p.18, p.80). The text gives no duty cycles; the square is 50 % (RM p.18: "the width of these two portions of the wave is equal"). [orig]
- **OSC. 3 CONTROL** rocker (orange): OFF releases OSC 3 from keyboard (and pitch wheel) control so it runs free as modulation source, with "a greater range of frequency control" (RM p.19). The 1970s schematic's equivalent is SW2 "KEYBOARD CONTROL OF OSC 3" (VCO1, section 7). [orig]
- Oscillator stability (short term): printed as "> 0.25 %" in RM p.80 (which I take for a misprint of "<" and do not rely on).

### 2.3 Mixer and noise (RM p.26 to p.27, image p.26)
- Five audio sources in the order printed down the left: OSC 1, OSC 2, OSC 3 volume knobs, each with a blue ON/OFF rocker beside it; on the right EXTERNAL INPUT VOLUME (with its rocker), NOISE VOLUME (with its rocker), the OVERLOAD lamp, and the WHITE / PINK switch. Each volume knob printed 0 to 10 (marks 2, 4, 6, 8, 10). The rockers "allow any source to be quickly removed from the mix while preserving their Volume knob position". [orig]
- **External input**: described in section 1 (4). The OVERLOAD lamp lights when the mixer overloads, "regardless of whether or not the EXTERNAL INPUT switch is set to ON or OFF" (RM p.36). Warning (RM p.27): with no cable, external-input volume and main-output volume both fully up, "it is possible to overload the mixer to the point that only one sound is heard and different pitches do not sound". Keep the main volume at or below 6 for the "most musical" overdrive (RM p.33, p.36). **The well-known patch**: the manual states it as the normalled behaviour: no cable in the EXT. SIGNAL INPUT jack gives output-into-input feedback. [orig, stated as normal behaviour]
- **Noise**: WHITE = "equal energy per frequency"; PINK = "equal energy per octave" (RM p.27). [orig]

### 2.4 Filter (RM p.28 to p.30, image p.28)
- **CUTOFF FREQUENCY**: printed **-4 ... +4** (labels -4, -2, 0 at the top, 2, 4; ticks every mark; READ-IMAGE of p.28 at 200 dpi). Not -5 to +5: an earlier transcript (`P2-modeld.md` line 174, PRIOR) says -5 to +5 "in the original" and the present panel and spec use -5 to +5. The reissue prints -4 to +4. RM p.80: "Cutoff Frequency Range: 10Hz to 20kHz"; RM p.29: "10Hz-32kHz frequency response" (two figures in the same manual: the first is a range of the knob, the second a response; I do not reconcile them). 24 dB/octave (RM p.29, p.80). [orig scale, per the reissue]
- **EMPHASIS**: printed 0 to 10. A portion of the filter output goes back to the input, giving a resonance peak at the cutoff; "By turning the Emphasis control up and lowering the Filter Cutoff Frequency, the Filter can be coaxed into a self-oscillating state, acting as a sine-wave oscillator whose pitch can be controlled or played via the keyboard" (RM p.29). The point where it starts is not printed in RM. SEARCH (service-manual summary): "regeneration should start when the EMPHASIS control is between 7 and 8". [orig]
- **AMOUNT OF CONTOUR**: printed 0 to 10. RM p.80: "Filter Contour Width: 0 to 4 Octaves". [orig]
- **KEYBOARD CONTROL 1** and **2** (white/orange rockers at the left of the filter section, ON positions): "Keyboard Control 1 provides 1/3 of the total amount of available key tracking. Keyboard Control 2 provides 2/3 ... By using both switches together, the full amount ... (1/3 + 2/3 = 1) is applied, resulting in an octave change in filter cutoff per octave change played on the keyboard" (RM p.30). RM p.80 lists both as "Switchable Connections: Filter (Keyboard Tracking 1/3), Filter (Keyboard Tracking 2/3)". [orig]
- **FILTER MODULATION** rocker: section 2.1.

### 2.5 Contours (RM p.30 to p.31, image p.28, p.80)
- **FILTER CONTOUR**: ATTACK TIME, DECAY TIME (both printed 10, 200, 600 M-SEC then 1, 5, 10 SEC around the dial, p.28 image), SUSTAIN LEVEL (0 to 10).
- **LOUDNESS CONTOUR**: the same three knobs with the same printing.
- Times: "Attack Time: 1 millisecond to 10 seconds; Decay Time: 4 milliseconds to > 35 seconds; Sustain Level: 0 to 100% of Contour peak" (RM p.80). The decay range is much longer than the attack range, which the dial printing (same 10 s end on both) does not show; I cannot say how a mark on the decay dial maps to a time beyond its 10-second print.
- **Attack** raises the filter cutoff from its manual setting to the maximum "determined by the Amount of Contour knob" (filter) or loudness from zero to maximum (RM p.30, p.31). **Decay** lowers to the **Sustain Level** (RM p.30, p.31). Sustain is held while the key is held (RM p.31).
- **DECAY switch** (RM p.23, p.30, p.31): the Decay Time knob "can also control the amount of time required for the Filter to return to its manual setting after the key is released" and "for the note to completely fade out after a key is released". "This second function of the Decay Time knob is activated by the DECAY switch." With the switch OFF the release is not stated by RM; the sentence implies a short release. RM p.23: "When the DECAY switch is ON, the last note played will continue to sound as it fades and the Filter Cutoff Frequency will lower at the rate set using the DECAY TIME knobs". So **one switch acts on both contours, and with it ON the release time equals the corresponding Decay Time**. [orig]
- Loudness contour dynamic range: 80 dB (RM p.80). Both contours are triggered by the key gate or by the external V-trigger (RM p.37, p.52). Both contours restart under multi-trigger; see section 4.

### 2.6 Output (RM p.32, p.33, image p.32)
- **VOLUME** (main), printed 0 to 10; **MAIN OUTPUT** rocker (ON; mutes the main outputs only, RM p.33); **A-440** rocker (ON): a reference tone "pitched at A-440Hz", sent to both main and phones outputs, level controlled by the main VOLUME knob (RM p.12, p.33); **PHONES** jack with its own VOLUME; **POWER** rocker and lamp. [orig]
- Outputs (RM p.80): HIGH typical 0.5 V, maximum 4.2 V peak to peak, 3 kOhm source; LOW 30 dB under HIGH, typically 15 mV, 1 kOhm; headphones max 0.3 V, 8 Ohm. External input: input impedance 100 kOhm and "+10 millivolts (min); +10 volt (max.)" under AUDIO INPUT LEVELS, but "+10 millivolts to +2 volts" and "1 MEGOhms" under EXTERNAL INPUT; the manual disagrees with itself on the same page. [orig levels, as printed]
- Keyboard output voltages: typical 0.5 V, maximum 4.0 V peak to peak, 3 kOhm (RM p.80, under KEYBOARD; the sentence follows the keyboard lines and I cannot tell whether it describes the keyboard or the audio; I do not rely on it).

### 2.7 Patch panel (reissue; RM p.35 to p.37, p.81)
Control inputs: LOUDNESS (0 to +5 V, +5 V = unity gain), FILTER (1 V per octave), OSCILLATOR (1 V per octave), MOD. SRC., EXT. V-TRIG (+5 V). Outputs: PITCH (-3 V to +7 V, "C1 = 1 volt"; RM p.35 says the default is "C0 to generate zero volts, not accessible from the keyboard"; RM p.51 says the key a C above low F, MIDI 48, gives 1.00 V, so MIDI 36 gives 0 V), GATE (0 to +5 V), VELOCITY, AFTER PRESSURE, V-TRIG OUT. All [reissue]. The oscillator CV of the instrument is 1 V per octave: RM p.37 "1 V/Octave additive control voltage".

## 3. The keyboard: priority and triggering (RM p.25, p.47, p.48, p.80)

- 44 keys, "F to C", 3.5 octaves; the manual names them F0 to C4 (RM p.25, p.46, p.80). The keyboard in the reissue is a Fatar TP-9; "the original keyboards ... have long since vanished" (RM p.25), the 1970s one is called Pratt-Read in RM p.49.
- **Note priority**: "Traditionally, Minimoog Model D used Low-Note Priority; this can now be set to Last-Note priority" (RM p.25). Power-on commands (RM p.47): last note (hold C3, E3, G3), **low note (hold C3, Eb3, G3): "the default setting and how a classic Model D behaves"**, high note (hold C3, E3, G#3). RM p.80: "Priority (Low, High, Last): User Selectable". Wikipedia (READ-TEXT): "44-note, low-note priority". [orig = low; last and high are reissue]
- **Triggering**: the reissue has multi-trigger **ON** ("each new note ... will send a new pitch to the Oscillators, and will trigger the Filter and Loudness Contour Generators", hold D3, F#3, A3) and **OFF** ("Legato Mode": the contours trigger only if all notes have been released before a new note is played, hold D3, F3, A3) (RM p.47). **RM does not say which is the default or which the original did.** From memory (unverified): the original is usually described as single-triggered, not retriggering on a legato key; I did not read it in a document. [?]
- With low priority and a second, higher key pressed over a held one, the pitch is the lowest held key; releasing the lowest key returns the pitch to the next lowest held key (from memory, the usual description of low-note priority; RM p.47 defines it as "prioritizes the lowest note played" only).
- Gate source: RM p.48 lists external V-trigger only, external plus local keys, external plus MIDI, all (default). [reissue]
- **Keyboard tuning error** (RM p.49): "The Pratt-Read keyboard on the original ... used a fixed resistor network on each key to set the pitch"; the reissue can add a random error "within 10 cents" per key, constant for each key. [reissue option; says what the original did]

## 4. Stated ranges, levels, tuning and calibration

### 4.1 Specifications as printed (RM p.80 and p.81, READ-TEXT)
Oscillators 3; frequency 0.1 to 20 kHz in six overlapping ranges; noise white and pink; LFO 0.05 to 200 Hz; filter low-pass 24 dB/oct, 10 Hz to 20 kHz, resonance at the cutoff; contours as in 2.5; VCA dynamic range 80 dB; glide 1 ms to 10 s; pitch bend +/- 7 semitones; keys F0 to C4, 44; pitch CV -3 V to +7 V; loudness input 0 to +5 V (+5 V = unity); filter and oscillator inputs 1 V per octave; operating 10 to 35 C nominal; power 100 to 240 V external, under 12 W. RM p.12: "allow it to warm up for 10-20 minutes". [mostly orig; MIDI and keyboard items reissue]

### 4.2 Oscillator tuning procedure (RM p.43 to p.45, READ-TEXT). This is the reissue's own procedure ("only by a qualified technician"); the 1970s service procedure differs in detail (not read).
Before: global reset (hold F0, G0, A0, B0 at power-on). Panel: TUNE centred, GLIDE fully CCW, MODULATION MIX fully CCW, all three oscillators at 4' with sawtooth, osc 2 and 3 FREQUENCY centred, OSC 3 CONTROL ON, osc 1 volume 10 and ON, filter contour and decay off, pitch wheel centred, mod wheel down (RM p.43).
1. **OSC 1 RANGE and SCALE** (trimpots on board 1): A-440 ON, CUTOFF at maximum, EMPHASIS minimum, loudness SUSTAIN and DECAY maximum; press the **highest A** and adjust OSC 1 RANGE for zero beats against the A-440 tone; press the **lowest A** and adjust OSC 1 SCALE for zero beats; repeat until both are zero (RM p.44). So: the highest A key (A3 in the manual's naming) at the 4' range = 440 Hz, which puts the lowest A (A0, three octaves down) at 55 Hz at 4'. Target figures are zero beats, not hertz; the hertz follow from the A-440 tone (my inference from "zero beats").
2. **OCT TRIM**: osc 1 and osc 2 at 4', tune osc 2 to osc 1 on the highest A; then osc 1 to 16' and adjust the OCT trimpot for zero beats; repeat (RM p.44).
3. **OSC 2 and OSC 3 RANGE and SCALE**: each to zero beats against osc 1, highest A with RANGE, lowest A with SCALE (RM p.45).
Also "Periodically check the tuning of the A-440 tuner ... use the A-440 trimpot" (RM p.44). RM p.76 (patch "West Coast Ghost Lead"): "press A2 on the keyboard and tune the Cutoff Frequency to A-440 (approx. 9 o'clock)".

### 4.3 What the service manual says (SEARCH, not read; verify before relying)
From a search-tool summary of the Folkman manual (sources named there: synthzone.com and synfo.nl PDFs, archive.org full text, a Gearspace thread): the +10 V and -10 V supplies are measured at the oscillator board and set with two trimpots on the power-supply board (board 3) to +10.00 V and -10.00 V; tracking between any two oscillators is checked and touched up; **filter range: set CUTOFF FREQUENCY at -1 and EMPHASIS at 10, turn on A-440, adjust the filter board's Range trimpot for zero beats**; regeneration (self-oscillation) should start when EMPHASIS is "between 7 and 8". The same summary gives board numbering: **board 1 oscillator, board 2 contour generator (assembly 93-114), board 3 power supply (93-115), board 4 filter** (also holding the external-input preamp, the overload lamp driver, VCA 1, VCA 2 and the A-440 oscillator). I have not seen the page, the exact text, or the numbers beyond these.

## 5. The ICs and transistors

### 5.1 Read in the drawing: the early oscillator board (VCO1, 12/21/70)
Every type below was read off the image; the designators are the drawing's. "M" in a circle on the drawing marks a matched pair.

| Designator | Type | Role |
|---|---|---|
| Q201, Q202 | TIS97, "M" (a matched pair) | differential input stage of the control-voltage summing amplifier ("OP AMP", circuit 2); tail R211 120K to -10 V |
| Q203 | 2N4058 (PNP) | second stage of that amplifier |
| Q204 | 2N3392 (NPN) | output follower of that amplifier; output node is the "control sum" bus to all three oscillators |
| Q205, Q206 | 2N3391A, "M" | differential pair of the 7.5 V reference amplifier |
| Q207 | 2N5702 (reads) | pass transistor of the 7.5 V reference (the drawing labels the block "7.5 VOLT REFERENCE"; the bus "7.5 V REF") |
| Q208 | TIS97 | "range switch current source" (octave scale; R226 100, R227 1K pot, R228 9.1K, R229 7.5K, R230 1.6K, R231 560) |
| Q302/Q303, Q402/Q403, Q502/Q503 | 2N4058, "M" | the **matched exponential-converter pair** of osc 1, osc 2, osc 3 ("EXP. CURRENT SOURCE"), each with 220 ohm emitter resistors (R304/R314, R404/R414, R504 and its mate) and a 100 ohm wire-wound scale trimpot (R312, R412, R512) with 453 ohm 1 % (R313, R413, R513) |
| Q501 | 2N4058 | osc 3 current-source helper (R501 100, R502 10K, R503 510, C501 0.022 uF) |
| Q504, Q505 | TIS97, "M" | osc 3 range current source (pair; R510 47K, R511 56K; frequency trim R508 2.5K wire-wound, R509 2.2K, R507 1.8K) |
| Q506 | 2N4400 | osc 3 sawtooth oscillator's switch transistor (the Schmitt trigger and integrator set, C502 0.018 uF; R518 100, R519 910) |
| Q507 | 2N4360 ("selected"), a transistor with a dot mark; footnote "Q507 selected" | **the integrator's current-source/gate device** of osc 3 ("2N4360 SELECTED"; a P-channel JFET type, from memory) feeding the integrating cap; level pot R515 2.5K, R516 3.3K, R517 180 |
| Q508 | 2N4058 | osc 3 level buffer |
| Q509, Q510 | 2N4400 | the **Schmitt trigger** pair of osc 3 (R521 22K, R522 82K, R523 10K, R524 1K) |
| Q511 | 2N3392 | triangle shaper (R528 10K 1 %, R529 10.7K 1 %) |
| Q512 | TIS97 | triangle output stage (C503 0.1 uF, R530 3.3K, R531 430) |
| Q513 | 2N3392 | pulse stage (R532 47K, R533 2.2M, R534 47K) |
| Q514 | 2N4058 | pulse output (R535 100K, R536 100K, R537 56K) |
| Q515 | 2N3392 | **reverse sawtooth** (osc 3 only; "except for rev. sawtooth circuit"; C504 10 uF, R543 22K, R544 47K, R545 1K, R546 100, R547 6.2K, R548 12K, R542 22K) |

Other values read (not exhaustive): the five summing inputs of the CV amplifier are the pitch bend (R203, R204 and so on, 51.1K 1 % / 68.1K 1 %), tune, keyboard, modulation and external control; R209 5.62K 1 %; R210 12K; R212 100 with C201 0.022 uF; R213 3.3K; R214 82K; R215 1.2K; R216 100; R217 1K 3 % with C202 100 pF (compensation); R218 3.32K 1 %; R219 680; R220 220; R221 33; R222 10K 1 %; R223 3.3K; R224 68; R225 1K. Octave switch resistors R25 to R28 "10 ohm 1 %" and R29 47 ohm (the 2', 4', 8', 16', 32', LO taps). Waveform outputs go to board connector tags (9B osc 1 saw, 20B pulse, 21B triangle ... and 7B, 13B, 14B, 15B for osc 3). The drawing notes "all 1 % resistors 1/4 W RN 60 D". Osc 1 and osc 2 are "identical to osc 3" except for the reverse-sawtooth circuit.

Supply rails on this drawing: **+10 V, ground, -10 V** only, each with "sense out to P.S." lines (the board returns +10, ground and -10 sense wires to the power supply; connector tags 1A, 1B, 2B for +10; 2A, 3B, 4B for ground; 3A, 5B, 6B for -10). A 7.5 V reference is generated on the board from +10 V.

### 5.2 Revisions of the oscillator board (SEARCH and MEMORY; not read in a document)
A search summary of a hobby project page (`github.com/tfraudet/mini-moop`, refused here) and of forum posts says the Model D's oscillator board changed three times: **a first fully discrete board (this is the 12/21/70 drawing, which is discrete); a later board using a CA3046 transistor-array package with 741 op amps; and a last board using a uA726 "heated pair"** (matched dual held at about 80 C, no temperature coefficient). The serial cut-offs differ between sources (10175 is one figure given for the uA726 board); I cannot give a reliable figure. Opinions on the sound are anecdotal (the first board "sweetest", the uA726 board "sharper"): not measurements, not used here. [SEARCH]

### 5.3 The filter, VCA, contours and power supply (SEARCH and MEMORY; not read)
- Filter board 4 (search summary of an archive.org service-manual text and a Matrixsynth post dated "7-73 MINI D FILTER BOARD ASSY. SCHEMATIC BOARD 4"): transistor notes include "2N3904, 2N3392 NPN transistors" (garbled OCR). The ladder uses 2N3392 (SEARCH, consistent with the 2N3392 on VCO1 above). [SEARCH]
- Matched pairs in the ladder, the sound-relevant revision difference (forum posts via search; anecdotal): early units had **all five transistor pairs of the ladder matched**; later units only the **top and bottom pairs**, with the CA3046 array mentioned for those. One replica designer says only the bottom pair is marked "M" on the schematic. Treat as unverified; the effect is unequal poles. [SEARCH]
- Contour/keyboard board 2 (a builder "re-tested the matched 2N3392" there). [SEARCH]
- Power supply, board 3: +10 V and -10 V regulated, with trimpots (section 4.3). [SEARCH]
- Substitutions in the field (2N3904 for 2N3392 at one position, Q24). [SEARCH]
- From memory (unverified, no source): the filter's ladder has four capacitor stages; the VCAs use differential transistor pairs. Not used below.

**I could list no part type for boards 2, 3 or 4 from a document I read.** A6 and the coordinator should not treat the entries in 5.3 as part numbers.

## 6. What changed between production revisions and the sound (summary)
| Difference | From | Status |
|---|---|---|
| Oscillator board: discrete, then CA3046 + 741, then uA726 heated pairs | search summary of a hobby page and forum posts | not read; serial cut-offs disputed |
| Ladder filter: all pairs matched early, only top and bottom pairs later | forum posts via search | anecdote; the 1970s service manual would settle it |
| Reissue additions (LFO, FILTER EG source, velocity, multi-trigger, Last/High priority, tuning error, MIDI) | RM p.10, p.20, p.47 to p.51 | read |
| Reissue's original design note: "no changes have been made to the original sound engine" | RM p.10 | read; it is a manufacturer's statement |

## 7. For A6: the schematic that exists for you
`https://emusic-diy.org/_media/moogmanuals:minivco1.gif`, board 1 (oscillators), early revision, dwg 1441, 12/21/70. It is the exponential converters (matched 2N4058 pairs), the summing amplifier, the 7.5 V reference, the Schmitt-trigger sawtooth oscillator of osc 3 with the sawtooth, reverse-sawtooth, triangle and pulse shapers, and the octave-range resistor ladder. It does **not** include the ladder filter, VCAs, contour generators, mixer or power supply. Those need the service manual, which this session cannot reach.

## 8. What the HVT-D must do to behave as the manual says: the test table

"Present" is my reading of `app/engine/classics.js` (`SPEC.modeld`, `MAP.modeld`, `planLow`/`planD`), `app/engine/worklets/classics-processor.js` (processor `hvt-modeld`) and `app/ui/panels.js` (the `modeld` panel), without running anything. **HAS** = the code does it as the row says; **LACKS** = it does not; **DIFFERS** = it does something else, with the figures; **?** = I could not tell from the code or from the manual. "Source" is the document line; RM is the reissue manual and applies to the original only where tagged [orig].

| # | Behaviour to test | Source | Present |
|---|---|---|---|
| 1 | Six range positions per oscillator, LO, 32', 16', 8', 4', 2', one octave apart (LO is lower still) | RM p.16, p.17 | HAS: `RANGES` lo/32/16/8/4/2, octave steps; lo = 4.74 octave under 32' (CA-72 prior); LO's frequency against the manual's 0.1 Hz floor not checkable (?) |
| 2 | Six waveforms on osc 1 and 2: triangle, triangle/saw, saw, square, wide rectangle, narrow rectangle | RM p.17 to p.19 | HAS (`WAVES`); the triangle/saw is a 50/50 mix of triangle and saw (labelled "prior"); the manual gives no mix (?) |
| 3 | Osc 3 has reverse saw in the triangle/saw position | RM p.18, p.80 | HAS (`WAVES3`, `-saw`) |
| 4 | Square 50 %; wide and narrow pulses are unequal widths | RM p.18, p.19 | HAS (duty 0.5, 0.3, 0.18, from CA-72 not from RM); the manual gives no wide/narrow duty (?) |
| 5 | OSC 2 and OSC 3 FREQUENCY knobs detune against osc 1 over about -7 to +7 semitones on the printed scale | RM p.16, p.17, p.42 | HAS (osc2Detune, osc3Detune, +/-8.35 st, panel marks -7 to +7) |
| 6 | OSC 3 CONTROL OFF frees osc 3 from the keyboard; it runs as a free oscillator or LFO with a wider frequency range | RM p.19 | HAS (`osc3Keys`, 198.8 Hz free centre, knob x4.12) |
| 7 | OSCILLATOR MODULATION ON applies the modulation (mix x wheel) to oscillator pitch; FILTER MODULATION ON applies it to cutoff | RM p.19, p.24, p.29 | HAS (`oscMod`, `filterMod`); the processor applies the modulation to osc 1 and 2 only (the manual says "the Oscillators"); whether it also modulates osc 3 is not stated (?) |
| 8 | MODULATION MIX: CCW all OSC 3, CW all NOISE, centre both equally | RM p.21 | HAS (gains min(1, 2(1-m)) and min(1, 2m)) |
| 9 | The CCW source can be switched to FILTER EG; the CW source to LFO | RM p.20, p.21 | LACKS (reissue-only; osc 3 and noise are fixed) |
| 10 | With WHITE selected, modulation noise is pink; with PINK it is red | RM p.21, p.37 | HAS (`mNoise`: pink when white, red when pink) |
| 11 | Mod wheel: zero at the bottom; amount scales both sources' effect on pitch and filter | RM p.24 | HAS (`modAmount`); the panel's wheel starts at 0.5 as a default patch value, not a wheel-at-zero; (?) whether a project saves it |
| 12 | Pitch wheel: centre = no bend; +/- 7 semitones; adds to oscillator CV | RM p.24, p.80 | LACKS: no `bend` row on `modeld` (the 106 has one); the panel prints "PITCH" with no control |
| 13 | Glide: switch ON/OFF; the knob sets 1 ms to 10 s per octave (as printed under "Glide Rate (octave)") | RM p.23, p.80 | DIFFERS: constant-rate slide measured on a recreation (CA-72): 116 / 58 / 29 / 3.9 / 1.65 oct/s up at marks 0 / 2.5 / 5 / 7.5 / 10; at mark 10 that is 0.6 s per octave, not 10 s; which is right is open (the manual's line may mean something else) |
| 14 | Cutoff knob: printed -4 to +4, 10 Hz to 20 kHz, 24 dB/octave | RM p.28, p.29, p.80 | DIFFERS in scale: marks -5 to +5 (corner 18.6 Hz to 19 kHz, 24 dB/oct ladder); the manual prints -4 to +4 (RM is the reissue; the original's printing is unverified) |
| 15 | Emphasis 0 to 10; the filter self-oscillates as a sine, playable from the keys, when emphasis is up and cutoff low | RM p.29 | HAS (k to 4.4, sings from about mark 8, 1.578 x the corner) |
| 16 | Self-oscillation starts between emphasis 7 and 8 | SEARCH of FSM | DIFFERS slightly: sings from 8 (CA-72); not read in the document |
| 17 | Cutoff -1, emphasis 10, sings at 440 Hz (the A-440 zero-beat calibration) | SEARCH of FSM | DIFFERS: corner at -1 is 299 Hz x 1.578 = 472 Hz in the present map (about 1.2 semitones above 440); not read in the document |
| 18 | KEYBOARD CONTROL 1 = 1/3, 2 = 2/3 of the tracking; both = 1 octave per octave | RM p.30, p.80 | DIFFERS slightly: 1/3 and 2/3 as specified, but both = 0.967 (CA-72), not 1.0 |
| 19 | Filter contour amount 0 to 10 knob; width 0 to 4 octaves | RM p.31, p.80 | DIFFERS: 9.7 octaves at full (CA-72 derived), 4 octaves in the manual |
| 20 | Contour attack 1 ms to 10 s; dial printed 10, 200, 600 ms, 1, 5, 10 s | RM p.28, p.80 | HAS roughly: dial labels used for the lower marks (`timePts`), 10-90 % times to 9.5 s at mark 10 |
| 21 | Contour decay 4 ms to more than 35 s | RM p.80 | ? : decay is specified as 90-50 % time up to 5.5 to 5.8 s at mark 10 (CA-72); the manual's figure is longer; metrics differ |
| 22 | Sustain 0 to 100 % of the contour peak | RM p.80 | ? : level (v/10)^1.5, a curve fitted at one point; the manual states only the end points |
| 23 | DECAY switch ON: release takes the contour's Decay Time (filter and loudness); OFF: short release | RM p.23, p.30, p.31 | HAS (`decaySwitch`, one switch both contours, 10 ms dump when off) |
| 24 | Both contours start on a key gate and on the external V-trigger | RM p.37 | HAS for the key gate; no external trigger input (LACKS, reissue patch point) |
| 25 | Low-note priority is the default and "how a classic Model D behaves"; releasing the lowest returns to the next lowest | RM p.25, p.47 | HAS (`priority` 'low', `planLow`) |
| 26 | Last-note and high-note priority selectable | RM p.47 | HAS last; LACKS high |
| 27 | Multi-trigger ON retriggers on every new key; OFF (legato) only when all keys were released | RM p.47 | LACKS as a switch: the engine is single-triggered (legato notes do not restart the contours); the manual does not say which is the original's (?) |
| 28 | Five mixer sources, each with a volume 0 to 10 and an ON/OFF switch that keeps the knob position | RM p.26 | LACKS the switches (a volume of 0 is the only off); five volumes HAS (mixOsc1 to 3, mixNoise, mixFeedback) |
| 29 | Noise: white and pink, with pink having equal energy per octave | RM p.27 | HAS (`noiseType`, pink filter) |
| 30 | With nothing in the external input jack the main output, attenuated, feeds the external input path after the main volume; high levels overload the mixer; the OVERLOAD lamp lights | RM p.27, p.36 | PARTLY: `mixFeedback` feeds `prevOut` (after the loudness contour and velocity) back into the ladder input (with a 4 kHz one-pole and tanh), levels -39.5 to 0 dB. LACKS: scaling by the main volume (applied outside the processor, ?), the OVERLOAD lamp, the lamp lighting regardless of the switch |
| 31 | A real external audio input (jack) through the same volume, filtered and gated by the contours | RM p.36, p.39 | LACKS: the processor reads no `inputs` |
| 32 | A-440 reference tone through the main and phones outputs, level set by the main volume | RM p.12, p.33 | LACKS (no row, no panel switch) |
| 33 | MAIN OUTPUT switch mutes the main outputs only; PHONES has its own volume | RM p.33 | LACKS (one `level`) |
| 34 | TUNE knob printed -2 to +2 centred; the oscillators move together | RM p.16, p.17 | ? : `tune` +/-100 cents "not measured"; the manual prints the knob but not its unit or span |
| 35 | Oscillator tuning: highest A key at 4' range, zero beats against the A-440 tone (so A at the 4' range of the highest A key is 440 Hz) | RM p.44 | ? : maps 8' to concert pitch from MIDI note; whether the instrument's key numbering puts the highest A (A3 in RM naming) at 440 Hz at 4' cannot be settled from RM alone, since RM does not number the keys in MIDI notes except "the C above low F is MIDI 48" (p.51) |
| 36 | Pitch CV: 1 V per octave; C1 = 1 V, MIDI note 48 = 1 V, MIDI 36 = 0 V | RM p.35, p.51, p.81 | ? : no CV output; pitch is MIDI-based |
| 37 | Contours and VCA: loudness dynamic range 80 dB | RM p.80 | ? : not tested |
| 38 | Per-key tuning error (optional, up to 10 cents, constant per key), the original's resistor-network error | RM p.49 | LACKS as a row (a fixed 2 ct offset and a drift per oscillator exist, labelled "prior") |
| 39 | LFO 0.05 to 200 Hz, triangle or square | RM p.80 | LACKS (reissue-only) |
| 40 | Keys F0 to C4, 44 keys | RM p.25, p.80 | ? : not an engine property; the panel's keyboard layout was not checked |
| 41 | Matched exponential converters; ladder pair matching changes between revisions | VCO1 and SEARCH | not modelled (the ladder is a tanh-per-stage model with four equal stages; a matching difference is a candidate row, see section 9) |

## 9. Gaps and what I recommend
1. The two documents that hold the real answers (the 1970s operation manual and the service manual) are unreachable. Allow `archive.org`, `synfo.nl` and `manualmachine.com`, or supply the PDF, and re-run this step: the filter, contour and power-supply schematics, every IC and transistor type of boards 2 to 4, the calibration voltages and the revision list are all in it.
2. Items to settle from the service manual, listed because the present values come from an unread source (CA-72 measurements via the earlier P2 transcript) and differ from the reissue manual: cutoff printing (-5 to +5 or -4 to +4); contour width (4 octaves or 9.7); both-keyboard-switches tracking (1.0 or 0.967); glide time range (10 s per octave or 0.6 s); decay range (4 ms to over 35 s) and what a mark on the dial means; self-oscillation point (7 to 8 or 8); the A-440 reference for the filter range calibration (-1 mark = 440 Hz or 472 Hz).
3. Behaviours the HVT-D lacks that the manual describes: pitch wheel (+/- 7 semitones); mixer on/off switches; A-440 tone; main output switch; OVERLOAD lamp; real external audio input; the feedback's dependence on the main volume; high-note priority; multi-trigger switch; and, for the reissue only, the FILTER EG and LFO modulation sources, an LFO, velocity and aftertouch. The coordinator should decide whether the reissue-only items belong in an instrument named for the Model D.
4. Not verified anywhere: that the 1970s panel matches the reissue's printing, the 1970s default trigger mode, any sound claim (nobody has listened to the HVT-D or compared it with a unit).

## 10. Messages and files
Posted to A6 on the channel (the VCO schematic's address, board, dating and what it holds). Final summary to `all` posted after this file. Files written: this file and `transcripts/log-A4.md`. Scratch (outside the repository): `/tmp/claude-0/a4/` (the reissue manual PDF and its text, the VCO GIF and crops, a Wikipedia copy); none of it goes in the repository.
