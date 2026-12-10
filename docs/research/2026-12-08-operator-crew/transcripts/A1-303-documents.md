# A1: the documents of the Roland TB-303 (Operator Crew)

Agent A1 (Sonnet), 8 December 2026 ET (9 December UTC). Builds on `docs/research/2026-11-11-patch-crew/transcripts/P1-303.md` and `P1-303-second-pass.md` and on `docs/research/2026-11-21-circuit-crew/transcripts/C1-hardware.md` (section 3); I did not repeat what they hold. Nothing was copied into the repository; the documents were read in my scratch folder and every line below is my own wording or a short quoted label.

## 0. What I read, and how

Source tags: **READ-TEXT** = read in a text layer returned by a scraper (OCR of a scan: glyphs such as note symbols, arrows and circled letters are lost, and page breaks are not marked); **READ-IMAGE** = looked at the page as an image myself; **PRIOR** = taken from an earlier transcript, not re-read; **MEMORY** = from memory, unverified.

| Id | Document | Address | How read |
|---|---|---|---|
| OM | TB-303 Owner's Manual, "'81 DEC." (cover "TB-303 Owner's Manual", footer "TB-303 OWNER'S MANUAL '81 DEC."), 92 PDF pages, printed page numbers up to 89 | `http://cdn.roland.com/assets/media/pdf/TB-303_OM.pdf` (a Roland-hosted scan) | READ-TEXT in full, through the Firecrawl scraper (92 credits). No page breaks in the text: I cite the **printed page number** where the manual's own contents or cross references give one (contents: Basic Course 7 and 9, Intermediate 33, 35, 38, 49, Advanced 69 and 73, Troubleshooting 81, Sound range 88, Specifications 89) and otherwise the section heading. |
| SN1 | TB-303 Service Notes, "Feb.19, 1982", First Edition, 8 pages | `http://bee.mif.pg.gda.pl/ciasteczkowypotwor/%23pro_audio/Roland/Roland%20TB-303%20Bass%20Line%20Service%20Manual.pdf` | READ-TEXT in full (8 credits). Pages cited as "SN1 p.n" in the order the pages came back (1 specification and parts drawing, 2 IC data, 3 block diagram, 4 board drawings, 5 main board drawing text, 6 adjustment, 7 diagnosis, 8 VCF envelope note and parts list); the order is the scraper's, so treat n as plus or minus one. |
| SCH | "MAIN BOARD" schematic, one sheet, GIF 3000 x 2080, contributor line "Kevin Lightner" on the hosting page | `https://emusic-diy.org/_media/rolandmanuals:tb303:tb303.gif` (page `https://emusic-diy.org/rolandmanuals:tb303`) | READ-IMAGE, whole sheet and five crops. Found first by A2 on the channel; I fetched it with `curl` (HTTP 200) and read the labels. It is the best scan found: legible down to part values. It has no switch-board sheet. |

Hosts that did not work for me: `curl` could not resolve `cdn.roland.com`, `bee.mif.pg.gda.pl` (the proxy gives no route); `experimentalistsanonymous.com` is refused by the proxy (403 tunnel, and WebFetch "ENOTFOUND"). The Firecrawl account ran out of credits after the two reads (message: allowance resets 2026-12-09 06:40 UTC), so the later printing of the service notes (annotation "TUNE : 110 Hz (SET TUNING CV OUT: 2.75 V (A KEY))", "R74-R90 200K MATCHED PAIR 1% SELECTED") was not re-read; the same annotations are printed on SCH, which I did read as an image.

**Page-number caveat (applies to every "OM p.n" below).** The OM text layer has no page breaks. Page numbers are certain only where the manual's own text or contents gives them: 2, 7, 8, 10, 11, 17, 22, 29 to 31, 33, 35, 38, 40, 42, 43, 47, 49, 66, 69, 73, 81, 88, 89. Every other "OM p.n" is **my estimate from the order of sections** and may be off by several pages; the section name in the same line is the dependable locator. Likewise SN1 page numbers are the scraper's order, plus or minus one.

## 1. The specification

Each line: value, then where it was read.

**Memory and sequencer limits**
1. Pattern memory: 64 patterns = 8 switches x 2 sections (A, B) x 4 groups (I to IV). OM p.89 (Specifications), SN1 p.1.
2. A pattern stores pitch, length of note ("value" in SN1), accent and slide. OM p.89, SN1 p.1.
3. Steps per pattern: 1 to 16 in the sixteenth-note step mode ("2, 3 or 4 meter" in SN1) and 1 to 15 in the triplet step mode ("2, 3, 4 or 5 meter"). OM p.89, SN1 p.1. The OM text on page 53 gives 16 and 12 steps (4/4 and 3/4), 20 steps at 5/4 as impossible in one pattern, and the triplet maximum as 15.
4. Scale: three octaves in a pattern with TRANSPOSE; four octaves in a track with key shift (an extra shift of up to one octave). OM p.89 and "Sound Range Diagram" p.88; SN1 p.1.
5. Track memory: 7 tracks of 64 measures; "256 measures maximum" in total (SN1 p.1: "Total 256 measures (64 x 7 TRACKs)"); a track stores pattern order, shift (TRANSPOSE) and the D.C. mark. OM p.89, SN1 p.1. Combining tracks: starting at track 1 to 4 allows 256 measures, track 5 192, track 6 128, track 7 64 (OM "Fig. 4", Advanced of section B.2, about p.66; READ-TEXT).
6. Memory is non-volatile, held by four 1.5 V (UM-2) cells; "If the batteries are changed within one minute, the memory will hold the DATA". OM "Important Notes" p.2. SN1 p.4 block diagram: "1.5V x 4 CMOS MEMORY BACK UP".

**Tempo and tuning**
7. Tempo control range: 40 to 300 (the unit symbol, a note glyph, is lost in the OCR; SN1 p.1 prints "TEMPO Control: (note = 40 to 300)"); OM p.89 the same figures. Basis: read in the document, unit not legible.
8. Tuning control: SN1 p.1 "approx. +-700 cents (perfect fifth)". The OM p.89 line reads "( +- 500 overcents)" in the text layer; I cannot tell if this is "500" or "700" misread. Conflict, unresolved; SN1 is the clearer line. I did not see the page image of OM p.89.
9. Tuning adjustment target on the main board: A key (in PITCH mode) 110 Hz with the TUNING knob "in its middle position" (SN1 p.6, SCH: "TUNE : 110 Hz (SET TUNING ... CV OUT: 2.75 V (A KEY))"). The OM's tuning method (OM Intermediate Course 1A, p.33) says to hold PITCH MODE, press the A key, press TAP and tune to "exactly A (220 Hz)" and "(approx 220Hz)". The 110 Hz of the service notes and the 220 Hz of the manual differ by an octave; the owner's text may count the key in the octave the sample scores use ("All the sample scores in this manual are indicated one octave higher than the actual notes", OM p.88). Unresolved; B1 should not take either as a measurement.

**Oscillator and waveforms**
10. One oscillator. The WAVEFORM switch (S1, rear panel) selects between two waveforms (OM Intermediate 1B.6, p.33: "two waveforms"); the drawing shows the saw-tooth, square and a combined symbol next to S1 (SCH, S1 label), which I read as the terminal marks and not as three positions. The OM does not call them sawtooth and square in words in the text I read; SN1 p.6 names "SAWT[OOTH]" as the WAVEFORM position for the VCF adjustment. Frequency range of the oscillator in hertz: **not stated** in either document; the pitch CV runs +1 V to +5 V at 1 V per octave (item 17) and the A key is 110 Hz (item 9).
11. Oscillator waveform voltages printed on the drawing (SCH): saw 5.5 V to 12 V with GND shown (at the Q8/Q28 stage, "12V / 5.5V / GND"), and a rectangle 5 V to 8 V of "9 ms KEY A" at the next stage ("8V / 5V / 6ND"). 9 ms at key A is consistent with a period of 9.09 ms = 110 Hz. Reading of the symbols is mine from the image.
12. Octave ratio adjustment: "While tapping CL and CH keys alternately, adjust TM5 WIDTH for 2:1 waveforms ... Confirm 4:1 +-0.5% with CL and CH + TRANSPOSE UP" (SN1 p.6; check point Q28 source or S1 terminal). SCH: "WIDTH : 1 OCT/VOLT".

**Filter, envelope, accent, slide**
13. Tone controls: CUTOFF FREQ, RESONANCE, ENV MOD, DECAY, ACCENT, WAVEFORM. OM Intermediate 1B, p.33. The OM states **no numeric range** for any of them; it only says direction: cutoff counter-clockwise "shave[s] off the upper harmonics ... reducing the volume", resonance stronger clockwise, ENV MOD "controls the tone movement of a note", DECAY longer clockwise for both volume and tone, ACCENT "controls the accent pattern", stronger clockwise.
14. Decay time: "DECAY VR MAX T=2.5 sec. MIN T=200 ms." (SN1 p.5, SCH, drawn beside a 100 % to 10 % curve, so T is the time to 10 %); the decay pot is 1 MA (SN1 p.8 parts list "K161B0-1MA DECAY").
15. Filter envelope waveform printed on the drawing (SCH, TP6 label): a burst of damped oscillation, "2 ms +-.5 ms" and "15 ms KEY C : see ADJ. VCF", levels 5.8 V and 5.2 V; read from the image, meaning unclear to me (resonance ringing at the filter test point).
16. Filter envelope offset ("gimmick"): SN1 p.8 text (read in full): Q9 develops bias for Q10 and Q11 "to set initial cutoff point at the center of frequency range"; moving the ENV MOD wiper (VR5) toward terminal 3 raises the modulation voltage into Q10's base and lowers the bias, "equal to turning CUTOFF knob counterclockwise"; Q10 and Q11 convert control voltage to current "in anti-log fashion". (P1 and C1 quoted this already; I confirm it read in the same text.)
17. Accent: OM Intermediate 2 and Advanced 2C.1: "Accent in the TB-303 has no effect on the CV and therefore cannot be applied to other synthesizers" (p.74-77 region). The amount is set by the ACCENT knob; accent is a per-step flag. A trigger/accent circuit (Q31, Q32, accent diodes D34 to D36) is on the drawing (SCH).
18. Slide: "works the same way as the portamento on synthesizers, so when the pitch slides, the CV also changes smoothly" (OM Advanced 2C.1 note). No slide time is stated in OM or SN1. The block diagram (SN1 p.3) has "SLIDE" and, beside the CV path, "TIME VR 2"; I do not read what VR 2 is there (the drawing labels VR2 as TUNING), so I do not claim a slide-time control.
19. Slide and gate: with SLIDE the gate stays on across the two notes instead of a gap (OM Advanced 2C.1, Table 2 note "GATE output with SLIDE", shape lost in the OCR). The GATE time "is set a little shorter than the length of the note on the score" (same table), and is OFF on a rest.

**Outputs, inputs, power**
20. OUTPUT: regular jack, output impedance 10 kOhm (OM p.89, SN1 p.1). HEADPHONE: stereo jack, 8 to 30 Ohm headphones (same). Do not connect anything to the output jack when using headphones (OM p.7).
21. GATE OUT: mini-jack, OFF 0 V, ON +12 V (OM p.89, SN1 p.1). CV OUT: mini-jack, +1 V to +5 V, 1 volt per octave (same). Drawing (SCH, TP5): "CV KEY C=1.000 V, C-bar=4.000 V" (the second symbol is a C with a bar; I read it as the high C with TRANSPOSE UP; check against the adjustment in item 26). A synthesizer sounding middle C at +2 V with an 8' range needs 32' to match the 303 (OM Advanced 2C.1).
22. SYNC IN: DIN connector (TR-606, CR-8000, MC-4, CSQ-600 named; TR-808 and EP-11 shown in the sync pages). A slide switch "SYNC in/out" is in the parts list (SN1 p.8, SSFZ-22-07). OM p.89, 73-78.
23. MIX IN: regular jack, impedance 100 kOhm, input/output level 1:1 ("Gain: Unity" in SN1 p.1). It does not work when the 303 is switched off (OM Advanced 2B.1.c).
24. Power: battery 6 V (four UM-2), AC adaptor 9 V (BOSS ACA-100 or ACA-220/240 by country); current drain 80 mA minimum, 120 mA maximum. OM p.2 and p.89, SN1 p.1. Size 300 x 146 x 55 mm, 1.0 kg.
25. Power supply on the drawing (SCH): an MC102 transformer/DC-DC stage (T2) with Q42 to Q45, a 6 V rail, a 5.333 V rail from IC16, and +12 V; the 5.333 V rail "connects to pin 7 of IC16" (text box on the drawing).

**Adjustment targets read** are in section 3.

## 2. The sequencer as the manual describes operating it

Source for every line: OM, with the printed page where the manual gives one. A fact marked "(OCR)" depends on a text layer in which the control marks (circled letters) are lost; B2 should confirm the physical label on the panel before testing it. Labels used by the manual: MODE selector (PATTERN WRITE, PATTERN PLAY, TRACK WRITE, TRACK PLAY), TRACK/PATTERN GROUP selector, PITCH MODE button and indicator, TIME MODE button and indicator, FUNCTION button, NORMAL MODE indicator, CLEAR/RESET button, BACK button (the OCR reads "/BACK"), TAP button (printed "D.S. WRITE/NEXT TAP"), RUN/STOP button, BATTERY CHECK/RUN indicator, twelve SELECTOR switches with indicators: 1 to 8 (pattern number and sustain), 9, 0, 100 and 200 (called "STEP"/transpose down, triplet/transpose up, ACCENT/section A... see below), and a one-octave key-switch row (C, C#, D, D#, E, F, F#, G, G#, A, A#, B, upper C written C'). The manual's own cross-references show the functions of the last four selectors: 9 = TRANSPOSE DOWN and note ("sound begins") and STEP switch; 0 = TRANSPOSE UP and "sound continues" and triplet step mode; 100 = PATT SECTION A, ACCENT and rest in time mode; 200 = PATT SECTION B and SLIDE (OM Basic Course p.9-21, "ON STEP | ON L3 | A B PATT SECTION 100 200" and "ACCENT SLIDE"). Key-switches double as DEL (the C-sharp key) and INS (the D-sharp key) when FUNCTION is held in track write (OM Advanced 1C; the OCR shows "C^-" and "D=" so the sharp keys are my reading).

**2.1 Power on and the display (OM p.8 "Initial settings")**
1. On power-on (POWER SWITCH/VOLUME clockwise) the NORMAL MODE indicator lights, one of selector indicators 1 to 8 flashes and one of 100 or 200 is lit.
2. The MODE selector must not be moved while the BATTERY CHECK/RUN indicator is lit (running); if a wrong operation is made, power off and on returns to the normal condition (OM Part 2 notes, p.38).
3. The RUN/STOP button toggles run; the BATTERY CHECK/RUN indicator is lit while running and goes out on stop; stop is immediate (OM p.15, 28).

**2.2 Selecting and clearing a pattern (PATTERN WRITE; OM p.9-11)**
4. Set MODE to PATTERN WRITE with the machine stopped.
5. Choose the group with the TRACK/PATTERN GROUP selector (positions I to IV; positions between two levels may be set to either, OM p.10).
6. Choose the section with selector 100 (section A) or 200 (section B); its indicator lights.
7. Choose the pattern number with selector 1 to 8; its indicator flashes (the section indicator stays lit).
8. Clear the pattern: while holding the pattern's selector switch down press CLEAR/RESET (OM Basic p.9 operation 6). This clears the memory position and sets the step mode to sixteenth steps with 16 steps (OM Advanced Intermediate 4A, "By pressing the CLEAR/RESET button, the TB-303 is set automatically to a STEP MODE of [sixteenths] and the step number is 16"; "set automatically ... whenever you select and clear a new memory position"). Other indicators lighting during this is "not out of order".
9. Not found in the OM text: a pattern-to-pattern copy operation. The manual describes re-using a pattern by choosing it again in a track, with a shift, not by copying it.

**2.3 Pitch mode: writing notes (OM p.11-12)**
10. Press PITCH MODE; its indicator lights; the machine accepts pitches.
11. Press key-switches in playing order; each press sounds the note, lights the key indicator, and writes the next pitch. (One octave of keys, 13 positions C to C'.)
12. Wrong key: press BACK once to step back one note and press the right key (OM p.12 "HOW TO USE THE BACK BUTTON"). To start over, repeat from operation 10.
13. Octave down for a note: hold selector 9 and press the key; octave up: hold selector 0 and press the key (OM Basic 2, TRANSPOSE, p.13; a black bar under the letter in the writing tables means down, over means up). Pattern range is three octaves with these (item 4).
14. Press FUNCTION to leave pitch mode: the NORMAL MODE indicator lights and the pitches are written (OM p.12).
15. Check pitches: press PITCH MODE, then press TAP once per written note; each TAP sounds the next note and lights its key; do not press key-switches (it would rewrite the pitch); more TAPs than notes plays "a random selection of notes" (OM p.12). Press FUNCTION to return.
16. Re-writing a pitch clears the accent and slide of that note; re-writing only the length of notes does not (OM Intermediate 3, "Writing accent/slide" note, p.41; "CORRECTING THE PITCH" p.45).

**2.4 Time mode: writing lengths with the selector switches (OM p.12-14, 49-56)**
17. Press TIME MODE; its indicator lights; the length of notes can be written; "When writing in the TIME MODE, no sound is produced".
18. Per step, press selector 9 for "sound begins" (a note, one sixteenth), selector 0 for "sound continues" (a tie: lengthens the previous note by one step), selector 100 for a rest of one step (OM p.53, "NOTE" table). Steps are entered in order from the first step.
19. Writing a 0 (tie) or 100 at the very start of a pattern is rewritten automatically as a note (OM p.64 "NOTES", glyphs lost in the OCR; the stated rule is that a tie as the first step is written as a note).
20. When as many steps have been entered as the step number (16 by default), the machine returns to NORMAL MODE by itself and the NORMAL MODE indicator lights (OM p.13).
21. Check lengths: press TIME MODE and press TAP once per step; the indicators show the written timing in order, no sound; after the last step the machine returns to NORMAL MODE (OM p.14).
22. The number of pitches written in pitch mode and the number of note-beginnings written in time mode are paired in order: the nth "sound begins" plays the nth pitch (OM p.45 "Incorrect number of notes ... mistake in pressing the SELECTOR switches 9, 0 and 100").

**2.5 Time by tapping (OM p.35-37 "Alternative method")**
23. After writing pitches (pitch mode, FUNCTION), press RUN/STOP, then CLEAR/RESET: a metronome rings (eighth-note intervals in sixteenth step mode, quarter-note intervals in triplet step mode); the lower metronome sound is step 1 of the pattern; tempo by the TEMPO knob.
24. Press TAP in time with the metronome: each tap sounds the next written pitch for as long as it is held, "just like playing a keyboard"; holding any selector 1 to 8 while tapping sustains the note to the next step (SUSTAIN). When the measure completes, the pattern plays repeatedly and the metronome fades. Slight timing errors are "corrected" (quantised to steps).
25. With tap-writing all steps are written as note or tie; there are no rests (OM p.64).
26. Pressing CLEAR/RESET after writing lengths while running clears the timing but keeps the pitches (OM p.37 note).

**2.6 Accent and slide entry (OM p.40-43)**
27. Press PITCH MODE; press TAP once per note to step to the note to be edited (each TAP sounds the note).
28. To set accent on a note: press and hold TAP, then press selector 100 (ACCENT) while TAP is down; to set slide: hold TAP and press selector 200 (SLIDE). Do not release TAP before pressing, or nothing is written.
29. The accent and slide indicators light when the flag is written; re-pressing a switch on the same note cancels it. Checking: press PITCH MODE, hold TAP on each note and read the indicators; "The accent indicator should light up at the 3rd note and the slide indicator at the 4th" (OM example).
30. Press FUNCTION to leave. Then TAP through the rest of the measure.
31. A slide is written on the first of the two notes ("To slide from one note to another, write the slide on the first of the two notes"); if a rest lies between the notes the slide does not work; a slide between two notes of the same pitch gives a tied note; a slide can cross from the last note of one pattern to the first of the next when chained, and a repeated pattern ending in a slide slides into its own first note (OM p.40-41, "Writing a slide between two patterns" p.62-63).

**2.7 Step mode, step count, triplets (OM p.49-64)**
32. Default step mode is sixteenth notes, one beat = 4 steps, 16 steps = 4/4.
33. Triplet step mode (one beat = 3 steps): in NORMAL MODE (after selecting and clearing the pattern) hold FUNCTION and press selector 0; the triplet-mode indicator lights and the step number is set to 12 automatically (OM p.56).
34. Set another step number: hold FUNCTION and press selector 9 (the STEP switch) once per step wanted (for 3/4 in sixteenth steps, 12 presses); a mistake: press FUNCTION again and repeat (OM p.57). Maximum 16 steps (sixteenth mode) or 15 (triplet mode).
35. After setting the triplet mode you cannot go back to sixteenths without clearing the position again (OM p.64). Two step modes cannot share one pattern; write the two halves in two patterns (OM p.60-61).
36. Patterns longer than 16 steps: write in two adjacent patterns (same block, group and section) and join them in a track; they play as one measure (OM p.57-59). The track still stores each pattern as a separate measure.

**2.8 Playing (PATTERN PLAY; OM p.28, 47-48)**
37. MODE to PATTERN PLAY; choose group (selector), section (100 or 200), number (1 to 8); press RUN/STOP. While running, selector 1 to 8, 100 and 200 may be changed; the new pattern starts on the first note of the next measure; the group cannot change while running (OM p.47).
38. While running in PATTERN PLAY, holding PITCH MODE and pressing a key shifts the key from the next measure (OM p.47 operation 5); changing to another pattern removes the shift. The same page's NOTE says "Shift cannot be done at PATTERN PLAY": the manual contradicts itself; I cannot tell which is right from the text.
39. Do not press TAP while running in pattern play (OM p.48 note).
40. Tuning method (OM p.33): MODE PATTERN PLAY, hold PITCH MODE and press the A key (indicators light), press TAP: A sounds; adjust TUNING (clockwise raises); to tune to another note press that key then TAP.

**2.9 Chaining (OM p.58-59)**
41. The eight pattern switches form two blocks (1 to 4 and 5 to 8). Pressing two switches of one block at the same time plays the patterns from the lower to the higher in series (1 and 3 gives 1, 2, 3; 1 and 4 gives 1 to 4; 3 and 4 gives 3, 4). Patterns must be in the same group and section.
42. Pressing two switches from different blocks does not chain (only the first plays); descending order and skipping (1, 3, 4) cannot be done (OM p.59).
43. During chaining a pattern change waits until the series ends; a shift applies to all the chained patterns; the indicator of the sounding pattern flashes. Chaining can also be used when writing into a track (one measure per pattern is stored) (OM p.58, 66).

**2.10 Track write (OM p.23-31, 64-68)**
44. MODE to TRACK WRITE, machine stopped. Choose the track with the TRACK/PATTERN GROUP selector (tracks 1 to 7; the pattern group follows the track: tracks 1 to 4 give groups I to IV, OM p.65 "Fig. 2"; how tracks 5 to 7 map is not legible in the text).
45. Press CLEAR/RESET: in track write it resets the track to the first measure.
46. Press RUN/STOP: the previous song's measure 1 plays (writing is by replacing the old track measure by measure, OM p.64).
47. Choose the new pattern for the measure with selectors 100/200 and 1 to 8 (press the selector again even if that pattern is already playing); press TAP: the measure is written and the machine moves to the next measure.
48. Shift for a measure: hold PITCH MODE and press the key at the interval from C (F is a perfect fourth up, G a fifth up, OM p.24); then TAP. The key indicator of C stays lit for no shift, or the pressed key's indicator for a shift (OM p.30).
49. Last measure: select the pattern (and shift), press CLEAR/RESET (assigns the D.C. sign to this measure), then TAP, then RUN/STOP to stop (OM p.26). On play the track returns from the D.C. measure to measure 1.
50. D.C. rules: one per track (with several, only the last operates); with none newly set the old one remains; set it at the last measure (OM p.65).
51. A track holds 64 measures; to continue past 64, writing carries on into the following tracks and the limits of item 5 apply; the group is fixed by the first track; set one D.C.; to play or correct, set the selector to the first track of the combined song, and do not change it while playing (OM p.66-68).
52. Changing the selector to another track while playing: the current track plays to its D.C. measure and then the new track starts from its first measure (OM p.67).
53. Check and correct a track: CLEAR/RESET (first measure), RUN/STOP, TAP to move one measure at a time, hold PITCH MODE to read the shift on the key indicators (OM p.29-31).

**2.11 Track play (OM p.31-32)**
54. MODE to TRACK PLAY with the machine stopped; choose the track; press CLEAR/RESET to go to bar 1; press RUN/STOP; the track plays bar 1 to the D.C. measure repeatedly and the selector indicators show the playing pattern. To play once, press RUN/STOP at the end (or write two blank rest measures at the end to give room, OM p.65 Fig. 3). Starting halfway through a track by selector position is not allowed (OM p.68).

**2.12 Measure number, D.S., delete, insert (OM p.69-72)**
55. Designate a measure (TRACK PLAY or TRACK WRITE, stopped): hold FUNCTION and press selector switches for the digits, largest figure first (selectors 1 to 0, 100 and 200 are the digit keys); release FUNCTION; the pattern indicator of that measure flashes. Display rule: in a three-digit number the first two indicators light and the last flashes; a repeated digit alternates between lit and flashing (OM p.69). The examples in the OCR are garbled; the exact digit-to-switch map (how 100 and 200 stand for hundreds) needs the page image.
56. Play from a designated measure: designate, then RUN/STOP. Write from it: designate, then follow the track-write steps from operation 4 (OM p.70). Do not designate a number above the D.C. measure.
57. Change the D.C.: designate the new last measure, press RUN/STOP, then CLEAR/RESET and TAP (OM p.70, 45).
58. D.S. sign: in TRACK WRITE designate a measure, press RUN/STOP, press BACK to write the sign there (one sign per track, not on the D.C. measure; without a new one the old stays). While a track plays, pressing TAP during a measure makes the track return to the D.S. measure after that measure ends; pressing TAP before the D.S. measure jumps to it; during the D.C. measure it returns to the D.S. measure (OM p.70-71). Not to be used while changing tracks.
59. Delete a measure: TRACK WRITE, designate the measure, hold FUNCTION and press the DEL key-switch; following measures move forward; the D.C. position updates by itself; do not delete the D.C. measure or later ones (OM p.71-72).
60. Insert a measure: TRACK WRITE, designate the measure before which to insert, hold FUNCTION and press the INS key-switch, press RUN/STOP, choose the pattern (and shift), press TAP, press RUN/STOP; later patterns move back; the D.C. moves with them; do not insert after D.C.; past 256 measures the D.C. moves into the next track (OM p.72-73).
61. Show the measure number while playing or writing: press FUNCTION, the selector indicators show the bar number (OM p.74). Show the D.C. measure: stopped, hold FUNCTION and press CLEAR/RESET; show the D.S. measure: hold FUNCTION and press BACK (OM p.74).
62. Show the shift while writing a track: press PITCH MODE while running; the key indicator shows the shift (OM p.73).

**2.13 Sync, CV and gate (OM p.75-80)**
63. With SYNC in (rear slide switch to input; the TR-606 / TR-808 / CR-8000 sync selector set to OUTPUT), tempo, start and stop follow the other unit; press CLEAR/RESET on the 303 (and the 606) before starting; with a TR-606 TAP plays D.S. on both; the TR-808 cannot do D.S.; do not restart after stopping halfway with a CSQ-600 or MC-4.
64. CV output follows the note (1 V per octave, +1 to +5 V), also while writing except when writing lengths; gate on for the note (shorter than the note), off on a rest; accent does not reach the CV.

**2.14 Not found in the text layer**
65. The Troubleshooting pages (printed 81 to 87) did not appear in the text layer; the text goes from the sample bass lines to the sound range diagram. Whatever those pages say about operations is not read.
66. The panel drawings (the numbered circled callouts A to R) are images; I know the callouts only from how the procedures name them, so the physical positions of the buttons and the exact printed legends on the selector switches are not read.

## 3. From the service notes (SN1) and the main-board drawing (SCH)

### 3.1 Parts with designators

Marked SN1 (text), SCH (image), PRIOR (C1/P1). Types printed on the drawing next to a part are read from the image; a designator with no type printed there falls under the board note.

**ICs**
| Designator | Type | Job | Read |
|---|---|---|---|
| IC8 | uPD650C-133 (SN1 p.4 and SCH-side switch drawing "uPD650C -133"; parts list "uPCD650C-133 CMOS CPU" 15179126) | CPU "MICRO PROCESSOR IC 8": scans the switch matrix, runs the sequencer, writes pitch to the latch, sets gate, slide and accent flags | SN1 p.2-4, 8. SN1 p.2 prints the port table under the heading "uPD650C-085" (the heading is of an older or sister part; the board is -133). |
| IC3, IC4, IC5 | uPD444C CMOS RAM (parts list 15179305) | pattern and track memory, three chips, battery backed; IC "MC14556B" selects among them | SN1 p.3 block "CMOS MEMORY IC 3,4,5", p.8 parts list; MC14556B per SN1 p.2 |
| IC9 | 4174 (MC14174B hex D flip-flop; SN1 p.2 data page) | latch: holds the pitch data and slide on/off from the CPU; its six outputs feed the resistor ladder R74 to R90 | SCH "IC9 4174" pins; SN1 p.3 "LATCH IC 9" |
| R74 to R90 | 200K resistors, ".1 % selected, matched pair, MFR: R74-R90" (SCH); the later printing says "200K MATCHED PAIR 1% SELECTED" (PRIOR C1) | D/A converter: pitch CV | SCH image; I read ".1 %" on this scan, C1 recorded "1%" from the other printing: the two scans disagree, unresolved |
| IC10 | 4050 (HD14050BP hex buffer, SN1 p.8) | buffers between the latch and the R-ladder | SCH; parts list |
| IC11a, IC11b | AN6562 (dual op-amp) | IC11a: VCO integrator stage (C34 .001 uF); IC11b: the buffer/summing amplifier at the pitch CV, with TP4 | SCH |
| IC12 | 4066 (MC14066B quad analog switch; SN1 p.2) | switches in the VCO reset (pins 8-13 near C35 .22) and in the envelope/accent routing (D26 to D28 area) | SCH, SN1 p.2 |
| IC13 | HD14013 (HD14013BP or MN4013B dual D flip-flop, SN1 p.8) | slide on/off state flip-flop (D, T pins, output to Q35) | SCH |
| IC14 | LA4140 | headphone amplifier (SN1 p.3 "H.P AMP IC 14") | SCH, SN1 p.3 |
| IC15 | BA662A (the drawing; the service notes' IC data page lists "BA662") | the VCA: a vari-conductance (OTA) amplifier, pins 1 to 9, with a buffer half (pins 4, 7, 8, 9); fed from the accent and envelope circuit (R119 to R133, C36, C38, D27) | SCH, SN1 p.2 |
| IC16 | AN6562 | dual op-amp in the power supply: reference/regulator for the 5.333 V rail (TP5) and the CV trimmer TM6 | SCH |
| IC1, IC6 | gates (the tempo oscillator, divider, Schmitt trigger, interrupt clock; "D.F/F DIVIDER IC 1", "SCHMITT TRIGGER IC 6", "OSC IC 6") | tempo clock | SN1 p.3 block diagram; chip types not printed in text |
| IC7 | 4001 (HD14001BP / MC14001B quad NOR, SN1 p.2, 8) | "STATUS BUFFER GATE IC 7" in the CPU circuit | SN1 p.3-4 |
| T1, T2 | S74230 IFT coil (yellow) for the CPU clock; MC102 / "MC102C DC-DC converter" | CPU clock tank; the power-supply converter transformer T2 | SN1 p.8, SCH |

**Transistors** (board notes: all NPN on the main board 2SC945(P), all PNP 2SA733(P); on the switch board NPN 2SC2021(R), PNP 2SA937(Q); the adjustment checklist on SN1 p.7 also lists 2SC536F). Types printed beside a part on the drawing:
| Designator | Type printed | Where / job |
|---|---|---|
| Q26 (matched pair) | 2SC1583 | VCO anti-log (exponential) converter pair, with Q8 |
| Q12 (pair) | 2SC1583 | filter: bottom differential pair of the ladder |
| Q22 (pair) | 2SC2291 | filter: top differential pair |
| Q21 (pair) | 2SC1583 | filter output differential amplifier; load R110/R111 22K |
| Q28 | 2SK30(O) | FET following the oscillator saw (source output; waveform check point, SN1 p.6) |
| Q39 | 2SK30(Y) | FET in the decay circuit (decay pot / "DECAY" capacitor discharge) |
| Q42 | 2SC536 | power supply (printed "Q42 2SC536") |
| Q43 | 2SD667C | power supply converter driver |
| Q44 | 2SB647(C) | power switch / series pass ("POWER SW") |
| Q45 | 2SB596(O) | power supply (printed "2SB 596(O)") |
Other designators, type is the board note: Q24, Q25, Q27 and Q29 to Q30 (VCO and reset), Q8 (anti-log, with Q26), Q9 (bias for Q10/Q11), Q10, Q11 (VCF control anti-log pair), Q13 to Q17, Q20, Q23 (ladder diode transistors and bias), Q18, Q19 (VCF feedback and Q19 coupling), Q31, Q32 (accent/VCA trigger), Q33, Q34 (mixer), Q35 to Q38, Q40, Q41 (envelope generators and slide; Q40/Q41 the "mono multi" with Q39), Q205 to Q208 on the switch board ("BOOSTER Q205-8" SN1 p.3). I could not tell from the image which of the ladder transistors Q13 to Q17, Q23 are used as diodes (the ladder is "TR. C LADDER AMP" in SN1 p.3).

**Diodes.** Types printed on the main board drawing: D40 RD6.8EB3 (a 6.8 V zener, power supply); D43 "1SZ46A" (as printed, in the CV trimmer divider next to TM6, a reference diode); D2, D30, D31, D32, D33, D34, D35, D36, D37, D38, D39, D41, D42, D24, D25 to D28 carry no type on the sheet. SN1 gives no diode types in the text I read. Not found: types for the rest. Switch board: D14 to D21 encoder diodes (SN1 p.3 "MODE, SCALE ENCODER D14-21"), D2 (switch board) not typed.

**Other semiconductors / trimmers in the parts list (SN1 p.8):** trimmers 13299116 H1051A016-47KB, 13299119 H1051A021-220KB, 13299122 H1051A023-470KB, 13299543 H1021A011-4.7KB (drawing: TM3 470K, TM5 4.7K); fuse resistor 2.7 Ohm FRNB; LED GL-3AR-2 (15029109); pots K161B0-50KA cut-off freq/env mod, K161B0-50KB tuning/accent, K161B0-1MA decay, K162T00W-50kB x2 resonance, K161100FAE-1MC tempo, VM11R-851A-5M1411-50KA master volume and power switch. The text layer of the parts list stops after HD14050BP: the rest of the IC list (MC14174B, MC14556B, MC14066B, AN6562, LA4140, BA662, MC14001) is known from the IC data pages and the drawing, not from a list row.

### 3.2 Adjustment procedure (SN1 p.6, as read)
1. Tempo: check point TP1, TEMPO full clockwise, adjust TM1 for a target that is **not in the text layer** (it is an image of a waveform).
2. Internal clock: check point TP2, adjust TM2 for a target **not in the text layer**.
3. Caution: adjustments 4 to 7 are done in PATTERN WRITE mode; copy down a pattern first if it must be kept.
4. CV: check point the CV out jack; in PITCH mode press low C and note the reading CVL; press high C and adjust TM6 for CVL + 1.000 V +-3 mV (CVM); holding TRANSPOSE UP press high C and confirm CVM + 1.000 V +-3 mV.
5. Oscillator width: check point Q28 source or the S1 WAVEFORM terminal; TUNE (knob) in its middle position; in PITCH mode tap the low C and high C keys alternately and adjust TM5 WIDTH for 2:1 waveforms.
6. Tune: press the A key and adjust TM4 for 110 Hz; confirm 4:1 +-0.5 % with low C and high C plus TRANSPOSE UP. (SCH: "TUNE : 110 Hz ... CV OUT: 2.75 V (A KEY)"; "WIDTH : 1 OCT/VOLT".)
7. VCF: check point TP6; panel settings CUTOFF FREQ centre, WAVEFORM sawtooth, RESONANCE full clockwise, ENV MOD, DECAY and ACC full counter-clockwise (read from fragments: "CUTOFF FREQ: cer[ter] / WAVEFORM: SAWT[OOTH] / RES: Full c[lockwise] / ENV MOD, DECAY, ACC: Full c[ounterclockwise]"); adjust TM3 for a target **not in the text layer** (a printed waveform; the drawing near TM3 shows "FREQ" and the ringing burst "2 ms +-.5 ms ... 15 ms KEY C : see ADJ. VCF").
Trimmers by designator (SN1 p.6 and SCH): TM1 tempo, TM2 internal clock, TM3 VCF (FREQ, 470K), TM4 TUNE (110 Hz), TM5 WIDTH (4.7K), TM6 CV (SCH shows TM6 beside the CV divider R174/R176/R180 at IC16).

### 3.3 Test voltages and waveforms printed
| Place | Print | Read |
|---|---|---|
| CV (TP5) | "CV KEY C=1.000V, C-bar=4.000V" | SCH |
| A key CV | 2.75 V at A (110 Hz), 1 octave per volt | SCH |
| Rails | 5.333 V (IC16), 12 V, +6 V (battery side) | SCH |
| Oscillator saw | 12 V / 5.5 V / GND levels shown | SCH |
| Oscillator square | 8 V / 5 V / GND, "9 ms KEY A" | SCH |
| Filter test point TP6 | bursts "2 ms +-.5 ms", levels 5.8 V and 5.2 V, "15 ms KEY C" | SCH |
| Decay | 100 % to 10 % in T; MAX T = 2.5 s, MIN T = 200 ms | SCH, SN1 p.5 |
| Gate out | 0 V off, +12 V on | OM p.89 |
| Test points named | TP1 tempo, TP2 internal clock, TP4 (IC11b output), TP5 (IC16 5.333 V), TP6 (VCF) | SN1 p.6, SCH |

### 3.4 Circuit values read on SCH that no earlier transcript lists (for A2 to verify, they own the circuit)
Filter ladder capacitors .033 (three) and .018 (the bottom stage, as A2 also found), coupling C27 and C25 0.1 uF, Q21 loads 22K, R98 and R97 10K/2.2K, TM3 470K with R73 100K and R63 220K, R72 100K, bias resistors R64/R65 10K and R71 2.2K; VCA: R121 220K and R122 100K with C21 and C22 .01 around IC15, R119 47K, R120 22K, R133 2.2K; mixer R153 100K, R155 47K, R156 100K, C58 1/50, C59 1/50; headphone amp IC14 with C45 .068 and C47 .0068, R159 33K; decay circuit R138 68K, R150 22, R151 22K, C62 1/35; VCO R103 220K, R100 560 and 2.2K/4.2K around the Q26 pair, R102 and R106 with TM4 and TM5 trimmers, C33 .01, C34 .001, C35 .22. These are read from a 1500 px reduction and 1000 px crops and not cross-checked; A2 has the larger reading.

## 4. What I could not find or read

1. The tempo, internal-clock and VCF adjustment targets (TM1, TM2, TM3): the text layer lost them and no page image was available (the Firecrawl credits ran out, the host that holds the PDF does not resolve for `curl`).
2. Any page of the service notes as an image: the switch-board drawing, the IC data pages (pin tables, truth tables), the block diagram's detail, the board layouts. The brief's second scan (`experimentalistsanonymous.com`) is refused by the proxy; `synthfool.com` and others did not resolve for me. Address of the only legible schematic: `https://emusic-diy.org/_media/rolandmanuals:tb303:tb303.gif`.
3. The owner's manual as page images: its figures, writing tables (note symbols), the troubleshooting pages (printed 81 to 87), the panel drawing with its callouts, the sound range table. Section 2 is from the text layer only; items marked (OCR) need the page image.
4. A numeric range for any of the five tone knobs, the slide time, the accent's size in volts or hertz: neither the manual nor the service notes states them.
5. The oscillator's frequency range in hertz beyond the 110 Hz tuning point and the 1 V per octave CV.
6. Whether the tuning range is +-500 or +-700 cents (item 8); whether R74 to R90 are .1 % or 1 % (item in 3.1); the 110 Hz versus 220 Hz tuning statements.
7. Diode types other than D40 and D43; the types of Q10, Q11, Q13 to Q20, Q23 beyond the board note; the type of IC1 and IC6.
8. A pattern copy function: the manual's text has none.
9. Datasheets of the chips (BA662A, AN6562, LA4140, uPD650C, uPD444C): not searched for in this run, not found by earlier crews either.

## 5. Sources of the file's claims, summarised
OM and SN1 text layers through Firecrawl (8 and 9 December UTC); SCH looked at as an image. No claim is from memory except where the line says MEMORY; none does.
