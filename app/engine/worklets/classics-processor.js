/* Recut app engine - worklets/classics-processor.js (AudioWorkletGlobalScope)
 * Whole-voice processors for the classic monos (Patch Crew, P5): 'hvt-tb303' and 'hvt-modeld'.
 * Loaded by app/engine/worklets.js with audioWorklet.addModule; never loaded as a page script.
 *
 * Every note reaches the DSP as AudioParam automation written by app/engine/classics.js at the event time:
 *   pitch (MIDI note), gate (0/1), trig (a counter: a new value = a note event at that sample), slide (1 = the note
 *   at this trig is legato: no envelope retrigger), acc (accent, 303), vel. The knobs are AudioParams too.
 * Nothing travels on the MessagePort except 'stop' (dispose). So an OfflineAudioContext render is deterministic:
 * noise comes from a seeded LCG, never Math.random.
 *
 * Third-party code (see THIRD_PARTY.md):
 * - Open303 by Robin Schmidt (MIT, "Copyright (c) 2009 Robin Schmidt (www.rs-met.com)"): the TB-303 voice structure,
 *   the TeeBeeFilter TB_303 mode (the mystran and kunn diode-ladder approximation), the measured envelope-mod mapping,
 *   the envelope, slide and accent constants, the 303 square shaping and the 12th-order elliptic quarter-band
 *   decimation filter. Ported to JavaScript; the accent sweep is changed (see TB303 below).
 * - ImprovedMoog by Stefano D'Angelo (ISC, "Copyright 2012 Stefano D'Angelo <zanga.mail@gmail.com>", via
 *   ddiakopoulos/MoogLadders): the Model D ladder, after D'Angelo and Valimaki, ICASSP 2013.
 * - BBDDelay by Jatin Chowdhury (BSD-3-Clause, "Copyright (c) 2020, jatinchowdhury18"): the Juno-60 BBD filter residues
 *   and poles and the Holters-Parker structure of the chorus lines (notice in full above BbdLine).
 * - JC303 by David Lowenfels (github.com/midilab/jc303, commit 93bf58f; its dfl_DiodeLadderFilter.h/.cpp and
 *   dfl_TB303OutputNetwork.h carry "SPDX-License-Identifier: AGPL-3.0-or-later" and "Copyright (C) 2026 David
 *   Lowenfels"): the 303 circuit filter tier (Diode303, Out303 and the T303C constants below). Ported to JavaScript;
 *   stage 1 is driven with the schematic's C18 = 18 nF where JC303 uses C26 / 2. This file is distributed under
 *   AGPL-3.0-or-later with the rest of Recut (see LICENSE).
 *
 * Permission notices of the ported sources:
 *   Open303 (MIT): Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
 *   associated documentation files (the "Software"), to deal in the Software without restriction, including without
 *   limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the
 *   Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
 *   The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 *   the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
 *   LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
 *   THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
 *   CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 *   THE SOFTWARE.
 *   ImprovedMoog (ISC): Permission to use, copy, modify, and/or distribute this software for any purpose with or
 *   without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all
 *   copies. THIS SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE
 *   INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY
 *   SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR
 *   PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION
 *   WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
'use strict';

var OS = 4;                      // oversampling factor of the oscillators and ladders (Open303 uses 4)
var TWO_PI = 2 * Math.PI;

// ------------------------------------------------------------------ shared DSP
function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
function pv(arr, i) { return arr.length > 1 ? arr[i] : arr[0]; }

// deterministic white noise in [-1, 1): 32-bit LCG (Numerical Recipes constants)
function Lcg(seed) { this.s = seed >>> 0; }
Lcg.prototype.next = function () { this.s = (Math.imul(this.s, 1664525) + 1013904223) >>> 0; return this.s / 2147483648 - 1; };

// PolyBLEP / PolyBLAMP residuals (t = phase in [0, 1), dt = phase increment)
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
function blamp(t, dt) {
  if (t < dt) { t = t / dt - 1; return -t * t * t / 3; }
  if (t > 1 - dt) { t = (t - 1) / dt + 1; return t * t * t / 3; }
  return 0;
}
// tanh by a [7/6] Pade approximant, exact to about 1e-6 for |x| < 4.97 and clamped beyond (Math.tanh is the cost centre)
function th(x) {
  if (x > 4.97) return 1;
  if (x < -4.97) return -1;
  var x2 = x * x;
  return x * (135135 + x2 * (17325 + x2 * (378 + x2))) / (135135 + x2 * (62370 + x2 * (3150 + 28 * x2)));
}
// exp(-k / (tau fs)) recomputed only when tau changes
function Coef(k) { this.k = k; this.tau = -1; this.c = 0; }
Coef.prototype.of = function (tau) { if (tau !== this.tau) { this.tau = tau; this.c = Math.exp(-this.k / (tau * sampleRate)); } return this.c; };
function wrap(x) { return x - Math.floor(x); }
// band-limited shapes, amplitude about +-1
function saw(t, dt) { return 2 * t - 1 - blep(t, dt); }
function pulse(t, dt, d) { return (t < d ? 1 : -1) + blep(t, dt) - blep(wrap(t - d), dt) - (2 * d - 1); }
function tri(t, dt) {
  var y = t < 0.5 ? 4 * t - 1 : 3 - 4 * t;
  return y + 4 * dt * (blamp(t, dt) - blamp(wrap(t + 0.5), dt));
}

// one-pole high-pass (dspguide form, as Open303's OnePoleFilter HIGHPASS) and all-pass (DAFX form)
function OnePole(mode, fc, fs) {
  this.x1 = 0; this.y1 = 0;
  if (mode === 'hp') { var x = Math.exp(-TWO_PI * fc / fs); this.b0 = 0.5 * (1 + x); this.b1 = -0.5 * (1 + x); this.a1 = x; }
  else { var t = Math.tan(Math.PI * fc / fs), a = (t - 1) / (t + 1); this.b0 = a; this.b1 = 1; this.a1 = -a; }
}
OnePole.prototype.run = function (x) { var y = this.b0 * x + this.b1 * this.x1 + this.a1 * this.y1; this.x1 = x; this.y1 = y; return y; };

// RBJ biquad low-pass (Open303's amp de-clicker: 200 Hz, 12 dB/oct)
function LowPass2(fc, q, gain, fs) {
  var w = TWO_PI * fc / fs, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  this.b0 = gain * (1 - c) / 2 / a0; this.b1 = gain * (1 - c) / a0; this.b2 = this.b0;
  this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
  this.x1 = this.x2 = this.y1 = this.y2 = 0;
}
LowPass2.prototype.run = function (x) {
  var y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
  this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y;
};

// Open303 EllipticQuarterBandFilter (MIT): 12th-order elliptic low-pass at a quarter of the band, the decimator of the
// 4x oversampled path. Direct form II, coefficients verbatim.
var EA = [-9.1891604652189471, 40.177553696870497, -110.11636661771178, 210.18506612078195, -293.84744771903240,
  308.16345558359234, -244.06786780384243, 144.81877911392738, -62.770692151724198, 18.867762095902137,
  -3.5327094230551848, 0.31183189275203149];
var EB = [0.00013671732099945628, -0.00055538501265606384, 0.0013681887636296387, -0.0022158566490711852,
  0.0028320091007278322, -0.0029776933151090413, 0.0030283628243514991, -0.0029776933151090413,
  0.0028320091007278331, -0.0022158566490711861, 0.0013681887636296393, -0.00055538501265606384,
  0.00013671732099945636];
function Elliptic() { this.w = new Float64Array(12); }
Elliptic.prototype.run = function (x) {
  var w = this.w, t = x + 1e-18, y, i;
  for (i = 0; i < 12; i++) t -= EA[i] * w[i];
  y = EB[0] * t;
  for (i = 0; i < 12; i++) y += EB[i + 1] * w[i];
  for (i = 11; i > 0; i--) w[i] = w[i - 1];
  w[0] = t;
  return y;
};
// the state update of run() alone, for the sub-samples whose output a decimator drops (the Juno's voice loop, A2)
Elliptic.prototype.push = function (x) {
  var w = this.w, t = x + 1e-18, i;
  for (i = 0; i < 12; i++) t -= EA[i] * w[i];
  for (i = 11; i > 0; i--) w[i] = w[i - 1];
  w[0] = t;
};

// ================================================================== TB-303
// Open303's voice (rosic_Open303.h getSample, MIT) with P1's second-pass corrections (transcripts/P1-303-second-pass.md
// section 4, applied 2026-11-13 under the coordinator's rulings):
// 1. accent sweep: the real network (diode and 47k into the Resonance pot's second gang, a 1 uF capacitor at its CW end,
//    the wiper through 100k into the filter's summing node), solved per sample; consecutive accents stack through the
//    capacitor's state (Whittle, 303-unique.html; Devil Fish manual, C13). B3 (2026-12-09): the gang is 50k, the ACCENT
//    pot's source resistance and the diode's drop are in, and the sweep adds octaves (it added Hz before), see T303;
// 2. resonance: feedback capped at 15 of the critical 17 (stock maximum between 8.5 and 17), feedback high-pass 95 Hz
//    (Stinchcombe's SPICE pole 92 Hz, a1k0n about 100 Hz; Open303 150);
// 3. slide: an RC on the pitch in semitones, tau 22 ms at slideTime 60 (100k x 0.22 uF);
// 4. VCA: 4 ms delay and 3 ms attack at the note start, 8 ms hold and an 8 ms linear ramp after the gate (the gate
//    itself, 58.3 % of a step, is set in classics.js); no accent-specific release;
// 5. accent into the VCA through the 47k / 0.033 uF network (1.55 ms) instead of Open303's 200 Hz de-click.
// Unchanged: Open303's TB_303 ladder, the measured env-mod mapping, the decay ranges, the square wave, the soft clip in
// the feedback path (prior), PolyBLEP oscillators at 4x with the elliptic decimator.
var T303 = {
  ampDecay: 1.23,                // s, VEG decay (Open303 ampEnv.setDecay(1230); the manual's "3 to 4 s" read as time to a low level)
  vcaDelay: 0.004, vcaAttack: 0.003,   // s, gate to audible start, then a linear attack (Devil Fish manual, stock figures; source, medium confidence)
  vcaHold: 0.008, vcaRamp: 0.008,      // s, full level after the gate falls, then a linear ramp to zero (same source)
  accentDecay: 0.2,              // s, MEG decay on accented notes (Open303; Devil Fish manual "fixed to 200 ms")
  ampByEnv: 0.45,                // VCA gets 0.45 x MEG on every note (Open303 calibration, kept as P1 suggests)
  ampByAccent: 4.15,             // accent x MEG into the VCA (P5: calibrated so accent 0.6 stays near +8 dB peak; Open303 had 4.0 with a 200 Hz de-click)
  vcaRc: 0.00155,                // s, 47k x 0.033 uF network on the MEG paths into the VCA (Whittle; schematic)
  slideTau: 0.022 / 60,          // pitch RC tau per ms of slideTime: 60 -> 22 ms (100k x 0.22 uF, Devil Fish manual; schematic)
  kMax: 15,                      // maximum ladder feedback of the critical 17 (P1 bracket 8.5..17; point: prior)
  // accent sweep network (Whittle 303-unique.html; schematic). B3 (2026-12-09), from A2's reading of the MAIN BOARD drawing
  // (A2-303-circuit.md 2.4, tools/spice/303/accent.cir): VR4 is a 50K(B) dual gang, so its second gang is 50k (Whittle's
  // text gives 100k; A2 reads 50K, "sure"); the ACCENT pot VR7 50K(B) feeds the diode from its wiper, so its Thevenin
  // resistance 50k x k (1 - k) adds to R46 (k = the accent knob); D24 drops about 0.6 V of the MEG's 9.55 V peak (A2's
  // env-decay.json, env_peak_v), 0.0628 in the units where MEG = 1. The mixing resistor stays 100k (Whittle; one of A2's
  // two candidates, R72; A2 chose R63 220K with low certainty).
  accR1: 47e3, accPot: 50e3, accRm: 100e3, accC: 1e-6, accR7: 50e3, accVd: 0.6 / 9.55,
  // octaves of cutoff per unit of wiper voltage (MEG = 1). The wiper's current enters the exponential converter's input
  // (Q10's base; A2: R63 and R72 are both CV inputs there; Whittle: "one of the two summing nodes for filter frequency"),
  // so the sweep adds octaves, as the envelope does (B3; before 2026-12-09 it added Hz: accentHz 1260). Calibration, the
  // rule P5 used for accentHz kept: a single full accent at resonance 0, cutoff 500, envMod 0.5 peaks at 2487 Hz.
  accentOct: 1.1239,
  hp1: 44.486, hp2: 24.167, ap: 14.008, fbHp: 95,   // Hz (Open303; feedback high-pass lowered from 150, P1 1.3)
  cutFloor: 200, cutCeil: 20000, // Hz (Open303 TeeBeeFilter clamp)
  duty: 0.47,                    // square: Open303 -tanh(dB2amp(36.9) x saw + 4.37) is high for 47 % of a period (unchanged: no source)
  outGain: 0.27                  // calibration (P5, measured; 0.3 before the second-pass corrections)
};
// ------------------------------------------------------------------ TB-303 filter, circuit tier (Operator Crew B1, strategy B3)
// filterModel 1 ('circuit'). The draft tier (filterModel 0, the default) is the Open303 ladder in Tb303Processor, unchanged.
// Ported from JC303's DiodeLadderFilter (Hi-Fi path) and TB303OutputNetwork by David Lowenfels, AGPL-3.0-or-later
// (src/dsp/open303/dfl_DiodeLadderFilter.h, dfl_TB303OutputNetwork.h, midilab/jc303 commit 93bf58f; see THIRD_PARTY.md),
// at that code's default character settings (drive 0 dB, bias, bite, tension and warmth 0, clip and sharpness 0.5, rail
// unlimited, Filter Feedback 79 Hz = Q21 beta 300, trim 1, lowpass mode, no bass compensation), which make every one of
// those controls drop out. Its own notes say it is calibrated to its author's SPICE netlist of the VCF, not to a unit.
//   - Four TPT stages, rates 0.917 (C26 / C18 / 2; JC303: 1), 0.5, 0.5, 0.5 x g with g = sqrt(2) tan(pi fc / fs) (fc = the core's 180-degree frequency,
//     where it sings, as for the draft tier); every diode pair passes tanh(0.5 dv) / 0.5; the input pair Q12 and the
//     output pair Q21 are tanh pairs at the same scale; the Q21 load (C27 / C25 on the top rung) as an extra conductance
//     with its own lowpass. Two Newton steps per sample from a linear extrapolation, 4 x 4 Jacobian by Cramer's rule.
//   - The resonance path: Stinchcombe's coupling network s^4 (s+46.5)(s+4.40) / ((s+578.1)(s+97.5)(s+38.5)(s+20)(s+7.41)
//     (s+4.45)) in the loop as five TPT sections (the 578.1 pole scaled by 79 / 115: 63.2 Hz), (s+4.4)/(s+4.45) left out;
//     the loop gain K from the pot and the cutoff by JC303's table KNT (fitted to its SPICE model), capped at 0.98 x the
//     oscillation threshold KNC. The resonance knob here is the pot's rotation (Open303's skew is the draft's).
//   - Input coupling C17 1 uF into 222.2k (0.72 Hz), and the output path after the decimator (C14, the two VCA taps
//     R121 / C21 and R122 / C22 from the filter output and the resonance-pot wiper, three subsonic poles) instead of the
//     draft's allpass and high-pass.
// Not taken: the drive, bias, tension, rail, character and mode code, the drive level table (a 0.05 to 0.44 dB trim at
// 0 dB drive), chowdsp's tanh (JC303's own tanhRational is used).
var T303C = {
  h: 0.5,                                              // headroomBias: the tanh scale of every pair (2 VT per unit)
  kappa: 0.1e-6 / (2 * 33e-9),                         // LOAD_KAPPA = C27 / (2 C26)
  // the bottom stage's rate re g: C26 / C18 / 2. JC303 takes C18 as half of C26 (1); the drawing has C18 0.018 uF, C19, C24
  // and C26 0.033 uF (A2, read on the service notes' MAIN BOARD sheet; A2's hand check of the core uses them). Changed by B1
  // after the first comparison with A2's simulation, see log-B1.md: it moves the core's 180-degree frequency down 2.15 %.
  stage1: 0.033 / 0.018 / 2,
  fbHz: 79, netPole: [578.1, 97.5, 20.0, 7.41, 38.5], shelfZero: 46.5,
  inHz: 1 / (2 * Math.PI * 1e-6 * 222.2e3),            // C17 into R62 + R70
  CN: [300, 500, 800, 1000, 2000, 3000, 5000, 8000, 12000, 16000, 20000], AN: [0, 0.2, 0.4, 0.6, 0.8, 0.9, 1],
  KNT: [[0, 3.438, 7.573, 8.984, 12.574, 14.438, 16.671], [0, 3.198, 6.025, 8.883, 12.397, 14.466, 16.893],
        [0, 3.169, 5.886, 9.122, 12.504, 14.543, 16.908], [0, 3.344, 6.126, 9.005, 12.583, 14.583, 16.931],
        [0, 3.145, 6.048, 9.074, 12.583, 14.614, 16.994], [0, 3.185, 6.072, 9.054, 12.560, 14.597, 16.988],
        [0, 3.091, 5.985, 9.040, 12.541, 14.600, 16.932], [0, 3.021, 5.925, 9.017, 12.466, 14.527, 16.885],
        [0, 2.909, 5.961, 8.955, 12.375, 14.419, 16.843], [0, 2.762, 5.866, 8.855, 12.287, 14.358, 16.702],
        [0, 2.588, 5.774, 8.761, 12.198, 14.250, 16.561]],
  KNC79: [30.769, 24.833, 21.745, 20.754, 18.835, 18.214, 17.722, 17.448, 17.295, 17.219, 17.172],   // threshold at 79 Hz
  kMargin: 0.98,
  potR: 50e3, wiperLoad: 96e3, tapAR: 220e3, tapBR: 100e3, tapC: 10e-9, otaR: 2.2e3, postHz: [1.25, 4.75, 8.25],
  outGain: 0.4533                                      // calibration (B1, 2026-12-09): the hot patch of tools/classics-check.js
                                                       // (res 0.8, envMod 0.7, accent 0.7) peaks as the draft's (0.863); at
                                                       // the defaults the circuit tier is then 2.1 dB under the draft in rms
};
// tanh(x) as x P(x^2) / Q(x^2), max error 5.8e-8 on |x| <= 9, clamped beyond (JC303 tanhRational)
function tanhR(x) {
  x = x > 9 ? 9 : (x < -9 ? -9 : x);
  var u = x * x;
  return x * (1 + u * (0.13390869692152904 + u * (0.0035073068980147394 + u * (2.0803216419499262e-05 + u * 1.3626260335743109e-08)))) /
             (1 + u * (0.46724189029648822 + u * (0.025921489787934984 + u * (0.00033048538750465151 + u * 7.8871635569881668e-07))));
}
function tpt(hz, fs) { var g = Math.tan(Math.PI * Math.min(hz, 0.45 * fs) / fs); return g / (1 + g); }
function Diode303(fs, fbHz) {
  this.fs = fs; this.fc = -1; this.pot = -1; this.g = 0; this.K = 0;
  this.netA = new Float64Array(5); this.ns = new Float64Array(5);
  var fb = fbHz || T303C.fbHz;                       // fbHz: the bench's diagnostic only (JC303's Filter Feedback, Q21 beta); K's cap stays at 79
  for (var i = 0; i < 5; i++) { var p = T303C.netPole[i] * (i === 0 ? fb / 115 : 1); var gn = Math.tan(Math.min(0.5 * p / fs, 1.4)); this.netA[i] = gn / (1 + gn); }
  this.shelf = T303C.shelfZero / T303C.netPole[4];
  this.couplingHz = T303C.netPole[0] / (2 * Math.PI) * fb / 115;
  this.loadA = tpt(this.couplingHz, fs); this.gl = Math.tan(Math.PI * Math.min(this.couplingHz, 0.45 * fs) / fs);
  this.inA = tpt(T303C.inHz, fs);
  this.z = new Float64Array(4); this.yp = new Float64Array(4); this.yp2 = new Float64Array(4); this.y = new Float64Array(4);
  this.clear();
}
Diode303.prototype.clear = function () {
  this.z.fill(0); this.yp.fill(0); this.yp2.fill(0); this.ns.fill(0);
  this.loadS = 0; this.ocs = 0; this.inS = 0;
};
// coefficients for a cutoff (Hz, clamped 200..20000 by the caller) and a pot rotation 0..1
Diode303.prototype.set = function (fc, pot) {
  if (fc === this.fc && pot === this.pot) return;
  var C = T303C, CN = C.CN, AN = C.AN;
  if (fc !== this.fc) { this.fc = fc; this.g = Math.SQRT2 * Math.tan(Math.PI * fc / this.fs); this.loadKR = C.kappa * this.gl / this.g; }
  this.pot = pot;
  var lc = Math.log(clamp(fc, CN[0], CN[10])), ci = 0;
  while (ci < 9 && Math.log(CN[ci + 1]) < lc) ++ci;
  var cf = (lc - Math.log(CN[ci])) / (Math.log(CN[ci + 1]) - Math.log(CN[ci])), ai = 0;
  while (ai < 5 && AN[ai + 1] < pot) ++ai;
  var af = clamp((pot - AN[ai]) / (AN[ai + 1] - AN[ai]), 0, 1);
  var at = function (c) { return C.KNT[c][ai] + af * (C.KNT[c][ai + 1] - C.KNT[c][ai]); };
  var k = at(ci) + cf * (at(ci + 1) - at(ci)), kc = C.KNC79[ci] + cf * (C.KNC79[ci + 1] - C.KNC79[ci]);
  this.K = Math.min(k, C.kMargin * kc);
};
// one sample at the filter's rate: the VCO signal in (before the C17 coupling), the filter's output (Q21 side) out
Diode303.prototype.run = function (vco) {
  var z = this.z, y = this.y, yp = this.yp, yp2 = this.yp2, ns = this.ns, nA = this.netA, sh = this.shelf;
  if (!isFinite(z[0] + z[1] + z[2] + z[3] + this.loadS)) { z.fill(0); this.loadS = 0; }
  // C17 coupling (one-pole TPT high-pass at 0.72 Hz)
  var vi = (vco - this.inS) * this.inA, li = vi + this.inS; this.inS = li + vi;
  var vIn = vco - li;
  var h = T303C.h, g = this.g, g0 = g * T303C.stage1, K = this.K;
  var aL = this.loadA, sw = this.loadS, lamA = this.loadKR * (1 - aL), lamW = lamA * sw;
  var c0 = 1 - nA[0], s0 = ns[0], netG = 1, netS = 0, i, it;
  for (i = 1; i < 5; i++) {
    var a = nA[i], c = 1 - a, gx = i < 4 ? c : c + sh * a, gs = i < 4 ? -c : (sh - 1) * c;
    netG *= gx; netS = gx * netS + gs * ns[i];
  }
  var KG = K * netG, un = 0;
  for (i = 0; i < 4; i++) y[i] = 2 * yp[i] - yp2[i];
  for (it = 0; it < 2; it++) {
    var u0 = c0 * (y[3] - s0), tq = tanhR(h * u0), Qv = tq / h, Qd = 1 - tq * tq;
    var tv = tanhR(h * (vIn - KG * Qv - K * netS));
    un = tv / h;
    var dun = (1 - tv * tv) * (-KG * Qd * c0);
    var t12 = tanhR(h * (y[0] - y[1])), t23 = tanhR(h * (y[1] - y[2])), t34 = tanhR(h * (y[2] - y[3])), t4 = tanhR(h * y[3]);
    var T12 = t12 / h, T23 = t23 / h, T34 = t34 / h, T4 = t4 / h;
    var d12 = 1 - t12 * t12, d23 = 1 - t23 * t23, d34 = 1 - t34 * t34, d4 = 1 - t4 * t4;
    var b0 = -(y[0] - z[0] - g0 * (un - T12));
    var b1 = -(y[1] - z[1] - g * 0.5 * (T12 - T23));
    var b2 = -(y[2] - z[2] - g * 0.5 * (T23 - T34));
    var b3 = -(y[3] - z[3] - g * (0.5 * (T34 - T4) - lamA * y[3] + lamW));
    var a00 = 1 + g0 * d12, a01 = -g0 * d12, a03 = -g0 * dun;
    var a10 = -0.5 * g * d12, a11 = 1 + 0.5 * g * (d12 + d23), a12 = -0.5 * g * d23;
    var a21 = -0.5 * g * d23, a22 = 1 + 0.5 * g * (d23 + d34), a23 = -0.5 * g * d34;
    var a32 = -0.5 * g * d34, a33 = 1 + 0.5 * g * (d34 + d4) + g * lamA;
    var D2 = a00 * a11 - a01 * a10, PP = a22 * a33 - a23 * a32;
    var det = D2 * PP - a00 * a12 * a21 * a33 - a03 * a10 * a21 * a32;
    var E = D2 * b2 - a00 * a21 * b1 + a10 * a21 * b0;
    var M32 = D2 * a23 + a03 * a10 * a21, M33 = D2 * a22 - a00 * a12 * a21;
    var F1 = b1 * PP - a12 * (a33 * b2 - a23 * b3);
    var N3 = b3 * M33 - a32 * E, N2 = a33 * E - b3 * M32;
    var N1 = a00 * F1 - a10 * (b0 * PP + a03 * (a32 * b2 - a22 * b3));
    var N0 = b0 * (a11 * PP - a12 * a21 * a33) - a01 * F1 - a03 * (a21 * a32 * b1 - a11 * (a32 * b2 - a22 * b3) - a12 * a21 * b3);
    var r = 1 / det;
    y[0] += N0 * r; y[1] += N1 * r; y[2] += N2 * r; y[3] += N3 * r;
  }
  for (i = 0; i < 4; i++) { z[i] = 2 * y[i] - z[i]; yp2[i] = yp[i]; yp[i] = y[i]; }
  // advance the coupling network (Q21 after section 0) and the load lowpass
  var x = y[3], q21r = 0;
  for (i = 0; i < 5; i++) {
    var v = (x - ns[i]) * nA[i], lpn = v + ns[i];
    ns[i] = lpn + v;
    x = i < 4 ? x - lpn : x - lpn + sh * lpn;
    if (i === 0) { var q = tanhR(h * x) / h; q21r = q - x; x = q; }
  }
  var lw = aL * y[3] + (1 - aL) * sw;
  this.loadS = 2 * lw - sw;
  // the output: lp4 through its own C27 / C25 coupling, plus Q21's distortion
  var vo = (y[3] - this.ocs) * nA[0], hp = y[3] - (vo + this.ocs);
  this.ocs += 2 * vo;
  return hp + q21r;
};
// JC303 TB303OutputNetwork (coupling in the filter): C14, the two VCA taps, three subsonic poles; at the host rate
function Out303(fs) { this.fs = fs; this.pot = -1; this.k = new Float64Array(6); this.s = new Float64Array(6); this.tapB = 0; }
Out303.prototype.set = function (pot) {
  if (pot === this.pot) return;
  var C = T303C, fs = this.fs;
  this.pot = pot;
  var lower = pot * C.potR * C.wiperLoad / (pot * C.potR + C.wiperLoad), upper = (1 - pot) * C.potR;
  var wiper = lower + upper > 0 ? lower / (lower + upper) : 0, rth = lower + upper > 0 ? lower * upper / (lower + upper) : 0;
  this.tapB = wiper * (C.tapAR + C.otaR) / (C.tapBR + C.otaR + rth);
  this.k[0] = tpt(3.2 + 0.8 * pot * pot, fs);
  this.k[1] = tpt(1 / (2 * Math.PI * (C.tapAR + C.otaR) * C.tapC), fs);
  this.k[2] = tpt(1 / (2 * Math.PI * (C.tapBR + C.otaR + rth) * C.tapC), fs);
  for (var i = 0; i < 3; i++) this.k[3 + i] = tpt(C.postHz[i], fs);
};
Out303.prototype.hp = function (i, x) { var v = (x - this.s[i]) * this.k[i], lp = v + this.s[i]; this.s[i] = lp + v; return x - lp; };
Out303.prototype.run = function (x, c14only) {
  x = this.hp(0, x);
  if (c14only) return x;
  x = this.hp(1, x) + this.tapB * this.hp(2, x);
  return this.hp(5, this.hp(4, this.hp(3, x)));
};
Out303.prototype.clear = function () { this.s.fill(0); };

// Open303 calculateEnvModScalerAndOffset, measured mapping (useMeasuredMapping = true)
function envMap(cutoff, envMod) {
  var c0 = 313.8152786059267, c1 = 2394.411986817546;
  var e = clamp(envMod, 0, 1), c = Math.log(cutoff / c0) / Math.log(c1 / c0);
  var sLo = 3.773996325111173 * e + 0.736965594166206, sHi = 4.194548788411135 * e + 0.864344900642434;
  return { scaler: (1 - c) * sLo + c * sHi, offset: 0.048292930943553 * c + 0.294391201442418 };
}

class Tb303Processor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'pitch', defaultValue: 36, minValue: 0, maxValue: 127 },
      { name: 'gate', defaultValue: 0, minValue: 0, maxValue: 1 },
      { name: 'trig', defaultValue: 0, minValue: 0, maxValue: 1e9 },
      { name: 'slide', defaultValue: 0, minValue: 0, maxValue: 1 },
      { name: 'acc', defaultValue: 0, minValue: 0, maxValue: 1 },
      { name: 'vel', defaultValue: 0.85, minValue: 0, maxValue: 2 },
      { name: 'tune', defaultValue: 0, minValue: -1200, maxValue: 1200 },
      { name: 'wave', defaultValue: 0, minValue: 0, maxValue: 1 },
      { name: 'cutoff', defaultValue: 1000, minValue: 20, maxValue: 20000 },
      { name: 'resonance', defaultValue: 0.5, minValue: 0, maxValue: 1 },
      { name: 'envMod', defaultValue: 0.5, minValue: 0, maxValue: 1 },
      { name: 'decay', defaultValue: 400, minValue: 10, maxValue: 10000 },
      { name: 'accent', defaultValue: 0.6, minValue: 0, maxValue: 1 },
      { name: 'slideTime', defaultValue: 60, minValue: 0, maxValue: 2000 },
      { name: 'filterModel', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }   // 0 draft, 1 circuit (B3)
    ];
  }
  constructor(options) {
    super();
    var fs = sampleRate, fo = fs * OS;
    this.alive = true;
    // test probe (tools/tb303-bench.js only, not a parameter): a second output carries the instantaneous cutoff (Hz),
    // oscillator frequency (Hz), VCA gain and the accent network's wiper voltage per sample
    this.probe = !!(options && options.processorOptions && options.processorOptions.probe);
    // filter test (tools/tb303-bench.js only, not a parameter): input 0 replaces the oscillator (held for the 4 sub-samples),
    // the cutoff knob is the filter's fc in Hz (no envelope, accent or tracking), no VCA and no output network
    this.ftest = !!(options && options.processorOptions && options.processorOptions.filterTest);
    this.tier = 0; this.lad = new Diode303(fo, this.ftest && options.processorOptions.fbHz); this.onet = new Out303(fs);
    this.port.onmessage = (e) => { if (e.data === 'stop') this.alive = false; };
    this.lastTrig = 0; this.gateOn = false; this.idle = true; this.quiet = 0;
    this.pitchNow = 36; this.freq = 65.4; this.phase = 0;
    this.env = 0; this.envC = Math.exp(-1 / (1 * fs));
    this.veg = 0; this.vegC = Math.exp(-1 / (T303.ampDecay * fs));
    this.shape = 0; this.stage = 0; this.stageT = 0; this.shape0 = 0;   // VCA gate shape: 0 off, 1 delay, 2 attack, 3 on, 4 hold, 5 ramp
    this.accentGain = 0; this.vc = 0; this.vw = 0; this.velL = 0.85;
    this.megLp = 0; this.megC = 1 - Math.exp(-1 / (T303.vcaRc * fs));
    this.hp1 = new OnePole('hp', T303.hp1, fo); this.fbHp = new OnePole('hp', T303.fbHp, fo);
    this.ap = new OnePole('ap', T303.ap, fs); this.hp2 = new OnePole('hp', T303.hp2, fs);
    this.dec = new Elliptic();
    this.y1 = this.y2 = this.y3 = this.y4 = 0;
    this.slewC = new Coef(1); this.resL = -1; this.rSk = 0; this.accW = -1; this.accK = -1;
  }
  reset() {
    this.phase = 0; this.y1 = this.y2 = this.y3 = this.y4 = 0;
    this.hp1 = new OnePole('hp', T303.hp1, sampleRate * OS); this.fbHp = new OnePole('hp', T303.fbHp, sampleRate * OS);
    this.dec = new Elliptic();
    this.lad.clear(); this.onet.clear();
  }
  // the accent sweep network for wiper position w (0 = ACW, the diode end): coefficients of the wiper voltage as a
  // function of the source Va and the capacitor voltage Vc, with the diode conducting or not
  // k = the accent knob (VR7's position: its wiper's Thevenin resistance is in series with R46)
  accentNet(w, k) {
    if (w === this.accW && k === this.accK) return;
    this.accW = w; this.accK = k;
    var Ra = w * T303.accPot, Rb = Math.max(500, (1 - w) * T303.accPot), R1 = T303.accR1 + Ra + T303.accR7 * k * (1 - k), Rm = T303.accRm;
    var Gs = 1 / R1, Gb = 1 / Rb, Gm = 1 / Rm, G = Gs + Gb + Gm;
    this.aOn = { s: Gs / G, c: Gb / G };                  // conducting: Vw = s Va + c Vc
    this.aOff = Gb / (Gb + Gm);                           // off: Vw = c' Vc
    this.accRb = Rb;
  }
  // the filter alone (processorOptions.filterTest): input 0 in, the filter's output out; fc = the cutoff knob in Hz
  filterTest(inputs, out, P, n) {
    var inp = inputs && inputs[0] && inputs[0][0], fo = sampleRate * OS, i, k, pC = P.cutoff, pR = P.resonance;
    for (i = 0; i < n; i++) {
      var u = inp ? inp[i] : 0, fc = clamp(pv(pC, i), T303.cutFloor, T303.cutCeil), res = pv(pR, i), y = 0;
      if (this.tier === 1) {
        this.lad.set(fc, res); this.onet.set(res);
        for (k = 0; k < OS; k++) y = this.dec.run(this.lad.run(u));
        y = this.onet.run(y, true);                         // C14 only: the node A2's deck calls vout
      } else {
        var r = res === this.resL ? this.rSk : (this.resL = res, this.rSk = (1 - Math.exp(-3 * res)) / (1 - Math.exp(-3))), fx = fc / fo * Math.SQRT1_2;
        var b0 = (0.00045522346 + 6.1922189 * fx) / (1 + 12.358354 * fx + 4.4156345 * fx * fx);
        var kf = fx * (fx * (fx * (fx * (fx * (fx + 7198.6997) - 5837.7917) - 476.47308) + 614.95611) + 213.87126) + 16.998792;
        var g = ((kf / 17 - 1) * r + 1) * (1 + r);
        kf *= r * T303.kMax / 17;
        for (k = 0; k < OS; k++) {
          var x = this.hp1.run(u), fb = this.fbHp.run(kf * this.y4);
          fb = fb / (1 + Math.abs(fb) * 0.15);
          var y0 = x - fb;
          this.y1 += 2 * b0 * (y0 - this.y1 + this.y2);
          this.y2 += b0 * (this.y1 - 2 * this.y2 + this.y3);
          this.y3 += b0 * (this.y2 - 2 * this.y3 + this.y4);
          this.y4 += b0 * (this.y3 - 2 * this.y4);
          y = this.dec.run(2 * g * this.y4);
        }
      }
      out[i] = y;
    }
    return this.alive;
  }
  process(inputs, outputs, P) {
    var out = outputs[0] && outputs[0][0];
    if (!out) return this.alive;
    var n = out.length, fs = sampleRate, fo = fs * OS, i, k, dtS = 1 / fs;
    var pr = this.probe && outputs[1] ? outputs[1] : null;
    var pP = P.pitch, pG = P.gate, pT = P.trig, pS = P.slide, pA = P.acc, pV = P.vel, pTu = P.tune, pW = P.wave,
        pC = P.cutoff, pR = P.resonance, pE = P.envMod, pD = P.decay, pAc = P.accent, pSt = P.slideTime;
    var tier = P.filterModel && P.filterModel[0] >= 0.5 ? 1 : 0;
    if (tier !== this.tier) { this.tier = tier; this.y1 = this.y2 = this.y3 = this.y4 = 0; this.lad.clear(); this.onet.clear(); this.dec = new Elliptic(); }
    if (this.ftest) return this.filterTest(inputs, out, P, n);
    for (i = 0; i < n; i++) {
      var trig = pv(pT, i), gate = pv(pG, i) >= 0.5;
      if (trig !== this.lastTrig) {                         // a note event at this sample
        this.lastTrig = trig;
        var acc = pv(pA, i) >= 0.5, legato = pv(pS, i) >= 0.5 && this.gateOn;
        this.accentGain = acc ? pv(pAc, i) : 0;             // the accent switch: on for the whole accented note
        this.envC = Math.exp(-1 / ((acc ? T303.accentDecay : Math.max(0.01, pv(pD, i) / 1000)) * fs));
        this.velL = pv(pV, i);
        if (!legato) {                                      // trigger: MEG and VEG restart, pitch jumps
          if (this.idle) this.reset();
          this.pitchNow = pv(pP, i) + pv(pTu, i) / 100;
          this.env = 1 / this.envC;
          this.veg = 1; this.stage = 1; this.stageT = 0; this.shape0 = this.shape;
        }                                                   // slide: the pitch glides, nothing retriggers
        this.gateOn = true; this.idle = false; this.quiet = 0;
        if (this.stage >= 4) { this.stage = 3; }            // a legato note re-opens a releasing gate
      } else if (!gate && this.gateOn) {                    // gate off: hold, then the linear ramp
        this.gateOn = false; this.stage = 4; this.stageT = 0;
      }
      if (this.idle) { out[i] = 0; continue; }
      // pitch: an RC on the pitch CV in semitones (22 ms at slideTime 60), then the exponential converter
      var target = pv(pP, i) + pv(pTu, i) / 100, st = Math.max(0.00005, T303.slideTau * pv(pSt, i));
      this.pitchNow = target + this.slewC.of(st) * (this.pitchNow - target);
      this.freq = mtof(this.pitchNow);
      // MEG
      this.env *= this.envC;
      // accent sweep network: source = accent x MEG through the diode while the note is accented
      var res = pv(pR, i);
      this.accentNet(res, this.accentGain);
      var va = Math.max(0, this.accentGain * this.env - T303.accVd), vwOn = this.aOn.s * va + this.aOn.c * this.vc, vw, aa, bb;
      if (this.accentGain > 0 && va > vwOn) { vw = vwOn; aa = this.aOn.c; bb = this.aOn.s * va; }
      else { aa = this.aOff; bb = 0; vw = aa * this.vc; }
      // capacitor: dVc/dt = (Vw - Vc) / (Rb C) with Vw = aa Vc + bb, solved exactly over one sample
      var tauC = this.accRb * T303.accC / (1 - aa), vss = bb / (1 - aa);
      this.vc = vss + (this.vc - vss) * Math.exp(-dtS / tauC);
      this.vw = vw;
      var cut = pv(pC, i), m = envMap(cut, pv(pE, i));
      var fc = clamp(cut * Math.pow(2, m.scaler * (this.env - m.offset) + T303.accentOct * vw), T303.cutFloor, T303.cutCeil);
      // VCA: gate shape (delay, linear attack, hold, linear ramp) x (VEG + the MEG paths through the 1.55 ms network)
      this.stageT += dtS;
      if (this.stage === 1) { this.shape = this.shape0 * Math.max(0, 1 - this.stageT / T303.vcaDelay); if (this.stageT >= T303.vcaDelay) { this.stage = 2; this.stageT = 0; this.shape0 = this.shape; } }
      else if (this.stage === 2) { this.shape = this.shape0 + (1 - this.shape0) * Math.min(1, this.stageT / T303.vcaAttack); if (this.stageT >= T303.vcaAttack) { this.stage = 3; this.shape = 1; } }
      else if (this.stage === 3) this.shape = 1;
      else if (this.stage === 4) { if (this.stageT >= T303.vcaHold) { this.stage = 5; this.stageT = 0; this.shape0 = this.shape; } }
      else if (this.stage === 5) { this.shape = this.shape0 * Math.max(0, 1 - this.stageT / T303.vcaRamp); if (this.shape <= 0) { this.stage = 0; this.shape = 0; } }
      this.veg *= this.vegC;
      this.megLp += this.megC * ((T303.ampByEnv + T303.ampByAccent * this.accentGain) * this.env - this.megLp);
      var a = this.shape * (this.veg + this.megLp);
      // TeeBeeFilter TB_303 coefficients (calculateCoefficientsApprox4, mode TB_303), feedback capped at kMax / 17
      var r = res === this.resL ? this.rSk : (this.resL = res, this.rSk = (1 - Math.exp(-3 * res)) / (1 - Math.exp(-3))), fx = fc / fo * Math.SQRT1_2;
      var b0 = (0.00045522346 + 6.1922189 * fx) / (1 + 12.358354 * fx + 4.4156345 * fx * fx);
      var kf = fx * (fx * (fx * (fx * (fx * (fx + 7198.6997) - 5837.7917) - 476.47308) + 614.95611) + 213.87126) + 16.998792;
      var g = ((kf / 17 - 1) * r + 1) * (1 + r);
      kf *= r * T303.kMax / 17;
      var dt = this.freq / fo, sq = pv(pW, i) >= 0.5, x = 0, y = 0;
      if (tier === 1) {                                     // circuit tier: the oscillator into the diode-ladder model
        var lad = this.lad;
        lad.set(fc, res);
        for (k = 0; k < OS; k++) {
          var phc = this.phase;
          x = sq ? pulse(phc, dt, T303.duty) : -saw(phc, dt);
          this.phase = phc + dt; if (this.phase >= 1) this.phase -= 1;
          y = this.dec.run(lad.run(x));
        }
      } else
      for (k = 0; k < OS; k++) {
        var ph = this.phase;
        x = sq ? pulse(ph, dt, T303.duty) : -saw(ph, dt);   // Open303 negates the oscillator (falling saw)
        this.phase = ph + dt; if (this.phase >= 1) this.phase -= 1;
        x = this.hp1.run(x);
        // diode ladder: y0 = in - HP(k y4) (Open303), the feedback soft-clipped (P5, prior)
        var fb = this.fbHp.run(kf * this.y4);
        fb = fb / (1 + Math.abs(fb) * 0.15);
        var y0 = x - fb;
        this.y1 += 2 * b0 * (y0 - this.y1 + this.y2);
        this.y2 += b0 * (this.y1 - 2 * this.y2 + this.y3);
        this.y3 += b0 * (this.y2 - 2 * this.y3 + this.y4);
        this.y4 += b0 * (this.y3 - 2 * this.y4);
        y = this.dec.run(2 * g * this.y4);
      }
      var o;
      if (tier === 1) { this.onet.set(res); o = this.onet.run(y, false) * a * this.velL * T303C.outGain; }
      else { y = this.hp2.run(this.ap.run(y)); o = y * a * this.velL * T303.outGain; }
      out[i] = o;
      if (pr) { pr[0][i] = fc; if (pr[1]) pr[1][i] = this.freq; if (pr[2]) pr[2][i] = a; if (pr[3]) pr[3][i] = vw; }
      // sleep when silent and released (state only; deterministic)
      if (!this.gateOn && this.stage === 0 && this.vc < 1e-6 && Math.abs(o) < 1e-6) { if (++this.quiet > fs * 0.05) this.idle = true; } else this.quiet = 0;
    }
    return this.alive;
  }
}
registerProcessor('hvt-tb303', Tb303Processor);

// ================================================================== Model D
// Block list after P2 (transcripts/P2-modeld.md sections 10 and 14, the CA-72 measurements). The processor's params are
// PHYSICAL values; classics.js maps the panel marks of the spec (cutoff -5..+5, the 0..10 knobs) to them:
//   cutoff = the ladder's tuning frequency in Hz (where it sings: 1.578 x the panel corner, CA-72), emphasis = k,
//   contour = octaves at full contour, glide / glideDown = slide rates in octaves per second, mix* = linear gains,
//   fAttack / attack = attack RC time constants, fDecay / decay = decay RC time constants, fSustain / sustain = levels,
//   osc*Detune = semitones (osc3 free: the knob is widened x4.12 in the processor), tune = cents.
var MD = {
  rangeOct: [-6.74, -2, -1, 0, 1, 2],        // 'lo' (4.74 oct under 32'), '32', '16', '8', '4', '2' (CA-72, source)
  duty: [0.5, 0.3, 0.18],                     // square, wide, narrow (CA-72 light.rs, source)
  wTri: 0.895, wPulse: 1.057,                 // level weights against a saw of 1.0 (CA-72 light.rs, source)
  noiseGain: 0.447,                           // white RMS 0.258 = half the RMS of osc 1's triangle (-6 dB, service manual 5.8 via CA-72)
  pinkGain: 0.149, redGain: 5.12,             // pink and red scaled to the white noise's RMS 0.258 (P5, computed in Node)
  redPole: 106,                               // Hz, the red noise of the modulation path (CA-72)
  modInv: 0.838,                              // modulation mix amplifier gain (CA-72 board4, source)
  modPitchSt: 6.75 / 0.838,                   // modAmount 1, a full-level square: 13.5 st p-p on osc 1 and 2 (CA-72, source)
  modCutOct: 2 / 0.838,                       // ... and 4 oct p-p of cutoff (CA-72, source)
  free3: 198.8, free3Wide: 68.8 / 16.7,       // osc 3 free-running: 198.8 Hz at 8' centred; knob span x4.12 (CA-72, source)
  pivot: 36,                                  // keyboard tracking pivot C2 (CA-72 change 11)
  trackBoth: 0.967,                           // both keyboard switches (CA-72, source)
  // ladder input scale (B3, 2026-12-10; was 0.6, P5's prior): the circuit's ratio. One saw (1.0794 V peak, the early board) at
  // mark 10 reaches Q29's base as 0.01211 x 1.0794 = 13.07 mV (A6, mixer.json, whose mixer values are CA-72's transcription);
  // in model units (2VT = 0.0517 V is VT2 = 0.624): 0.013072 x 0.624 / 0.0517 = 0.1578. tools/modeld-bench.js (6) checks it
  drive: 0.1578,
  outScale: 2.2,                              // output calibration (P5, measured)
  tuneFix: 5.1,                               // ladder tuning correction for the one-sample feedback delay (P5, measured)
  tuneGain: 1.025,                            // the ladder sings 2.5 % flat at emphasis 10 (k 4.5): raise the tuning (P5, measured)
  seedNoise: 1e-6,                            // thermal noise at the ladder input, so it can sing with no source (P5)
  rFilter: 9.3 / 4.49, rLoud: 9.3 / 5.28,     // attack: RC toward 9.3 V cut at 4.49 V (filter) / 5.28 V (loudness) (CA-72 board2)
  dump: 0.00243,                              // s, release RC with the decay switch off: -6 to -40 dB in 9.5 ms (CA-72)
  offsetCt: 2, driftCt: 1.5, driftTau: 4,     // static offset, drift walk and its time constant per oscillator (P2 14.3, prior)
  cutDriftOct: 0.01,
  zdfIter: 2,                                 // Newton iterations per sub-sample in the delay-free ladder (B3; tools/modeld-bench.js)
  twoVT: 0.0517,                              // 2 VT at the input pair, volts (A6, filter-input.json: tanh(VD / 2VT))
  a440Level: 0.25,                            // A-440 reference tone, peak (prior: no level in the manual's text)
  ovLevel: 0.5,                               // overload lamp: mixer sum at the input pair over 0.5 x 2VT = 26 mV (tanh 8 % short of linear; prior)
  outGain: 2.032                              // calibration, P5's rule: the default patch's eighth-note bass line peaks as before (0.846); re-measured
                                              // by B3 (2026-12-10) for drive 0.1578 and the delay-free tier (was 0.56 for drive 0.6, and 1 before that)
};

// The HVT-D's delay-free ladder (B3, Studio Crew, 2026-12-10; written from the method, no code ported). The same circuit
// model as the ImprovedMoog tier, in units of VT2: four stages dv_i/dt = wc (tanh(v_(i-1)) - tanh(v_i)), the first driven
// by -tanh(a + k v3) (the input pair, a = the mixer's signal / VT2), integrated with the trapezoidal rule and solved for
// the new sample implicitly, so the feedback loop has no one-sample delay. The cutoff is prewarped: G = tan(pi fc / fo) is
// h wc with h = 1 / (2 fo), so the small-signal stage is the bilinear transform of a one-pole at fc. Newton's method on the
// four unknowns: the Jacobian is lower bidiagonal plus one corner term (row 0, column 3, the feedback), solved in closed
// form by carrying each unknown as A + B x delta3. MD.zdfIter iterations from an explicit trapezoidal predictor.
class ZdfLadder {
  constructor() { this.v = [0, 0, 0, 0]; this.s = [0, 0, 0, 0]; this.iters = 0; this.resid = 0; }
  clear() { this.v.fill(0); this.s.fill(0); }
  // a: input / VT2, k: feedback, G: tan(pi fc / fo); returns v3 (the ladder's last stage, units of VT2)
  run(a, k, G) {
    var v = this.v, s = this.s, n0 = v[0], n1 = v[1], n2 = v[2], n3 = v[3];
    // predictor: the previous derivatives held (explicit trapezoid)
    var x0 = n0 + 2 * G * s[0], x1 = n1 + 2 * G * s[1], x2 = n2 + 2 * G * s[2], x3 = n3 + 2 * G * s[3];
    var ta, t0, t1, t2, t3, it, NI = MD.zdfIter;
    for (it = 0; it < NI; it++) {
      ta = th(a + k * x3); t0 = th(x0); t1 = th(x1); t2 = th(x2); t3 = th(x3);
      // residuals F_i = x_i - n_i - G (f_i(x) + s_i)
      var r0 = -(x0 - n0 - G * (-(ta + t0) + s[0])), r1 = -(x1 - n1 - G * (t0 - t1 + s[1]));
      var r2 = -(x2 - n2 - G * (t1 - t2 + s[2])), r3 = -(x3 - n3 - G * (t2 - t3 + s[3]));
      var d0 = G * (1 - t0 * t0), d1 = G * (1 - t1 * t1), d2 = G * (1 - t2 * t2), d3 = G * (1 - t3 * t3), da = G * k * (1 - ta * ta);
      // J = [[1+d0, 0, 0, da], [-d0, 1+d1, 0, 0], [0, -d1, 1+d2, 0], [0, 0, -d2, 1+d3]]
      var A0 = r0 / (1 + d0), B0 = -da / (1 + d0);
      var A1 = (r1 + d0 * A0) / (1 + d1), B1 = d0 * B0 / (1 + d1);
      var A2 = (r2 + d1 * A1) / (1 + d2), B2 = d1 * B1 / (1 + d2);
      var e3 = (r3 + d2 * A2) / (1 + d3 - d2 * B2);
      x0 += A0 + B0 * e3; x1 += A1 + B1 * e3; x2 += A2 + B2 * e3; x3 += e3;
    }
    ta = th(a + k * x3); t0 = th(x0); t1 = th(x1); t2 = th(x2); t3 = th(x3);
    s[0] = -(ta + t0); s[1] = t0 - t1; s[2] = t1 - t2; s[3] = t2 - t3;
    v[0] = x0; v[1] = x1; v[2] = x2; v[3] = x3;
    if (!(x3 === x3) || x3 > 1e6 || x3 < -1e6) this.clear();     // non-finite guard (never seen; keeps a fault from latching)
    return x3;
  }
}

class ModelDProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    var AR = { pitch: 1, gate: 1, trig: 1, slide: 1, vel: 1, cutoff: 1, emphasis: 1, contour: 1 };   // the rest are read once per block
    var d = function (name, def, min, max) { return { name: name, defaultValue: def, minValue: min, maxValue: max, automationRate: AR[name] ? 'a-rate' : 'k-rate' }; };
    return [
      d('pitch', 48, 0, 127), d('gate', 0, 0, 1), d('trig', 0, 0, 1e9), d('slide', 0, 0, 1), d('vel', 0.85, 0, 2),
      d('tune', 0, -100, 100), d('glide', 10, 0.01, 1e4), d('glideDown', 5, 0.01, 1e4), d('glideOn', 0, 0, 1),
      d('modMix', 0, 0, 1), d('modAmount', 0.5, 0, 1), d('oscMod', 0, 0, 1), d('filterMod', 0, 0, 1),
      d('osc1Range', 3, 0, 5), d('osc1Wave', 2, 0, 5), d('osc2Range', 3, 0, 5), d('osc2Wave', 2, 0, 5),
      d('osc2Detune', 0, -9, 9), d('osc3Range', 3, 0, 5), d('osc3Wave', 2, 0, 5), d('osc3Detune', 0, -9, 9),
      d('osc3Keys', 1, 0, 1), d('mixOsc1', 0.7, 0, 2), d('mixOsc2', 0.7, 0, 2), d('mixOsc3', 0.5, 0, 2),
      d('mixNoise', 0, 0, 2), d('noiseType', 0, 0, 1), d('mixFeedback', 0, 0, 2),
      d('cutoff', 1073, 5, 40000), d('emphasis', 0.3, 0, 6), d('contour', 4, 0, 12),
      d('keyTrack1', 1, 0, 1), d('keyTrack2', 0, 0, 1),
      d('fAttack', 0.005, 0.0001, 30), d('fDecay', 0.5, 0.0001, 30), d('fSustain', 0.16, 0, 1),
      d('attack', 0.003, 0.0001, 30), d('decay', 0.5, 0.0001, 30), d('sustain', 0.58, 0, 1), d('decaySwitch', 1, 0, 1),
      // B3 (Studio Crew, 2026-12-10), the rows P2's panel asked for: pitch wheel in semitones, the mixer's five rockers,
      // the A-440 reference and the main output switch (all k-rate; at their defaults the output is what it was before)
      d('bend', 0, -7, 7), d('mixOsc1On', 1, 0, 1), d('mixOsc2On', 1, 0, 1), d('mixOsc3On', 1, 0, 1), d('mixNoiseOn', 1, 0, 1),
      d('mixFeedbackOn', 1, 0, 1), d('a440', 0, 0, 1), d('mainOn', 1, 0, 1),
      d('filterModel', 1, 0, 1)                  // 1 (default) delay-free (B3); 0 the ImprovedMoog ladder (one-sample loop delay, tuned by tuneFix / tuneGain; the engine before 2026-12-10)
    ];
  }
  constructor(options) {
    super();
    var seed = (options && options.processorOptions && options.processorOptions.seed) || 22051, j;
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'stop') this.alive = false; };
    this.rng = new Lcg(seed); this.drng = new Lcg(seed ^ 0x5bd1e995);
    this.lastTrig = 0; this.gateOn = false; this.started = false; this.idle = true; this.quiet = 0; this.glideNow = false;
    this.note = 48; this.ph = [0, 0, 0];
    this.offset = []; this.drift = [0, 0, 0, 0];
    for (j = 0; j < 3; j++) this.offset.push(this.drng.next() * MD.offsetCt / 100);
    this.eF = 0; this.eA = 0; this.stF = 0; this.stA = 0;   // levels; stage 0 off, 1 attack, 2 decay/sustain, 3 release
    this.pk = [0, 0, 0]; this.red = 0;
    this.fbLp = 0; this.prevOut = 0; this.ctl = 0;
    this.V = [0, 0, 0, 0]; this.dV = [0, 0, 0, 0]; this.tV = [0, 0, 0, 0];
    this.dec = new Elliptic();
    this.cC = [new Coef(1), new Coef(1), new Coef(1), new Coef(1), new Coef(1), new Coef(1)];
    this.fbC = 1 - Math.exp(-TWO_PI * 4000 / sampleRate); this.redC = 1 - Math.exp(-TWO_PI * MD.redPole / sampleRate);
    this.dC = Math.exp(-64 / (MD.driftTau * sampleRate));
    this.dt1 = this.dt2 = this.dt3 = 0; this.g = 0; this.src = 0;
    this.mainG = 1; this.toneG = 0; this.tonePh = 0; this.ovHold = 0; this.ovSent = 0;
    this.tier = 0; this.zl = new ZdfLadder();
    // filter test (tools/modeld-bench.js only, not a parameter): input 0 in volts at the input pair's base replaces the
    // mixer, the cutoff parameter is the ladder's fc in Hz (single-stage corner; no tracking, contour, modulation or drift),
    // emphasis is k, no VCA; the output is -v3 in volts across the last stage
    this.ftest = !!(options && options.processorOptions && options.processorOptions.filterTest);
  }
  filterTest(inputs, out, P, n) {
    var inp = inputs && inputs[0] && inputs[0][0], fo = sampleRate * OS, VT2 = 2 * 0.312, i, k, V = this.V, dV = this.dV, tV = this.tV;
    var h = 1 / (2 * fo), toV = MD.twoVT / VT2, fmax = Math.min(20000, 0.45 * sampleRate), pC = P.cutoff, pE = P.emphasis;
    for (i = 0; i < n; i++) {
      var a = (inp ? inp[i] : 0) / MD.twoVT, kres = pv(pE, i), fc = clamp(pv(pC, i), 5, fmax), y = 0;   // a: VD / 2VT
      if (this.tier === 1) {
        var G = Math.tan(Math.PI * fc / fo);
        for (k = 0; k < OS; k++) y = this.dec.run(-this.zl.run(a, kres, G) * MD.twoVT);
      } else {
        fc = MD.tuneGain * fc / Math.max(0.5, 1 - MD.tuneFix * fc / fo);
        var x = Math.min(Math.PI * fc / fo, 0.45 * Math.PI), g = 4 * Math.PI * 0.312 * fc * (1 - x) / (1 + x);
        for (k = 0; k < OS; k++) {
          var dV0 = -g * (th(a + kres * V[3] / VT2) + tV[0]);
          V[0] += (dV0 + dV[0]) * h; dV[0] = dV0; tV[0] = th(V[0] / VT2);
          var dV1 = g * (tV[0] - tV[1]);
          V[1] += (dV1 + dV[1]) * h; dV[1] = dV1; tV[1] = th(V[1] / VT2);
          var dV2 = g * (tV[1] - tV[2]);
          V[2] += (dV2 + dV[2]) * h; dV[2] = dV2; tV[2] = th(V[2] / VT2);
          var dV3 = g * (tV[2] - tV[3]);
          V[3] += (dV3 + dV[3]) * h; dV[3] = dV3; tV[3] = th(V[3] / VT2);
          y = this.dec.run(-V[3] * toV);
        }
      }
      out[i] = y;
    }
    return this.alive;
  }
  osc(t, dt, w, three) {
    switch (w) {
      case 0: return MD.wTri * tri(t, dt);
      case 1: return three ? -saw(t, dt) : 0.5 * (MD.wTri * tri(t, dt) + saw(t, dt));   // osc 3: reverse saw; 1, 2: shark-fin (tri-saw mix, prior)
      case 2: return saw(t, dt);
      case 3: return MD.wPulse * pulse(t, dt, MD.duty[0]);
      case 4: return MD.wPulse * pulse(t, dt, MD.duty[1]);
      default: return MD.wPulse * pulse(t, dt, MD.duty[2]);
    }
  }
  naive(t, w) {                                              // modulation copy of osc 3, not band-limited (P2 block 2)
    switch (w) {
      case 0: return t < 0.5 ? 4 * t - 1 : 3 - 4 * t;
      case 1: return 1 - 2 * t;
      case 2: return 2 * t - 1;
      case 3: return t < MD.duty[0] ? 1 : -1;
      case 4: return t < MD.duty[1] ? 1 : -1;
      default: return t < MD.duty[2] ? 1 : -1;
    }
  }
  process(inputs, outputs, P) {
    var out = outputs[0] && outputs[0][0];
    if (!out) return this.alive;
    var n = out.length, fs = sampleRate, fo = fs * OS, i, k, j;
    var VT2 = 2 * 0.312, h = 1 / (2 * fo), V = this.V, dV = this.dV, tV = this.tV;
    var tier = P.filterModel && P.filterModel[0] >= 0.5 ? 1 : 0, zl = this.zl;
    if (tier !== this.tier) {                                 // a tier change clears both ladders and recomputes the cutoff now
      this.tier = tier; V.fill(0); dV.fill(0); tV.fill(0); zl.clear(); this.dec = new Elliptic(); this.ctl = 0;
    }
    if (this.ftest) return this.filterTest(inputs, out, P, n);
    // k-rate knobs: read once per block
    var k0 = function (a) { return a[0]; };
    var tune = k0(P.tune) / 100, upR = k0(P.glide), dnR = k0(P.glideDown), glOn = k0(P.glideOn) >= 0.5;
    var mm = k0(P.modMix), mAmt = k0(P.modAmount), oscMod = k0(P.oscMod) >= 0.5, filtMod = k0(P.filterMod) >= 0.5;
    var g3m = MD.modInv * Math.min(1, 2 * (1 - mm)), gnm = MD.modInv * Math.min(1, 2 * mm);
    var w1 = Math.round(k0(P.osc1Wave)), w2 = Math.round(k0(P.osc2Wave)), w3 = Math.round(k0(P.osc3Wave));
    var r1 = MD.rangeOct[Math.round(k0(P.osc1Range))], r2 = MD.rangeOct[Math.round(k0(P.osc2Range))], r3 = MD.rangeOct[Math.round(k0(P.osc3Range))];
    var d2 = k0(P.osc2Detune), d3 = k0(P.osc3Detune), keys3 = k0(P.osc3Keys) >= 0.5;
    var on = function (a) { return a && a[0] < 0.5 ? 0 : 1; };   // the mixer's rockers (a missing param counts as on)
    var g1 = k0(P.mixOsc1) * on(P.mixOsc1On), g2 = k0(P.mixOsc2) * on(P.mixOsc2On), g3 = k0(P.mixOsc3) * on(P.mixOsc3On);
    var gn = k0(P.mixNoise) * on(P.mixNoiseOn), gf = k0(P.mixFeedback) * on(P.mixFeedbackOn), pink = k0(P.noiseType) >= 0.5;
    var bend = P.bend ? k0(P.bend) : 0, mainT = on(P.mainOn), toneT = P.a440 && P.a440[0] >= 0.5 ? 1 : 0;
    var swC = 1 / (0.005 * fs), toneDt = 440 / fs, ovPk = 0;   // the switches ramp linearly over 5 ms (prior)
    if (!this.swInit) { this.swInit = true; this.mainG = mainT; }   // no fade at construction
    var kt1 = k0(P.keyTrack1) >= 0.5, kt2 = k0(P.keyTrack2) >= 0.5;
    var track = kt1 && kt2 ? MD.trackBoth : (kt1 ? 1 / 3 : 0) + (kt2 ? 2 / 3 : 0);
    var fA = k0(P.fAttack), fD = k0(P.fDecay), fS = k0(P.fSustain), aA = k0(P.attack), aD = k0(P.decay), aS = k0(P.sustain);
    var dsw = k0(P.decaySwitch) >= 0.5, fmax = Math.min(20000, 0.45 * fs);
    var free3 = MD.free3 * Math.pow(2, r3 + MD.free3Wide * d3 / 12);
    var pP = P.pitch, pG = P.gate, pT = P.trig, pS = P.slide, pV = P.vel, pC = P.cutoff, pE = P.emphasis, pK = P.contour;
    var dt1 = this.dt1, dt2 = this.dt2, dt3 = this.dt3, g = this.g, src = this.src, kres = 0;
    var upStep = upR / fs * 12, dnStep = dnR / fs * 12;      // semitones per sample
    for (i = 0; i < n; i++) {
      var trig = pv(pT, i), gate = pv(pG, i) >= 0.5;
      if (trig !== this.lastTrig) {
        this.lastTrig = trig;
        var legato = pv(pS, i) >= 0.5 && this.gateOn;
        if (!this.started) { this.note = pv(pP, i) + tune; this.started = true; }
        if (!legato) { this.stF = 1; this.stA = 1; }        // single triggering: contours restart only after a gap
        this.glideNow = legato;                              // glide only between held (overlapping or slid) notes (CA-72)
        this.vel = pv(pV, i);
        this.gateOn = true; this.idle = false; this.quiet = 0;
      } else if (!gate && this.gateOn) { this.gateOn = false; this.stF = 3; this.stA = 3; }
      // main output switch and the A-440 tone (summed after the VCA, before the switch; level MD.a440Level, prior)
      var tone = 0;
      if (this.mainG !== mainT) this.mainG = mainT > this.mainG ? Math.min(mainT, this.mainG + swC) : Math.max(mainT, this.mainG - swC);
      if (toneT || this.toneG > 0) {
        this.toneG = toneT ? Math.min(1, this.toneG + swC) : Math.max(0, this.toneG - swC);
        tone = MD.a440Level * this.toneG * Math.sin(TWO_PI * this.tonePh); this.tonePh += toneDt; if (this.tonePh >= 1) this.tonePh -= 1;
      }
      if (this.idle) { out[i] = tone * this.mainG; continue; }
      // pitch CV in semitones; glide is a constant rate (octaves per second, up faster than down)
      var target = pv(pP, i) + tune;
      if (glOn && this.glideNow) {
        var dn = target - this.note;
        this.note = dn > 0 ? (dn > upStep ? this.note + upStep : target) : (-dn > dnStep ? this.note - dnStep : target);
      } else this.note = target;
      // contours: attack is an RC toward R x peak cut at the peak; decay and release are RCs
      this.eF = this.contour(this.eF, 'stF', fA, fD, fS, dsw, MD.rFilter, 0);
      this.eA = this.contour(this.eA, 'stA', aA, aD, aS, dsw, MD.rLoud, 3);
      // noise (base rate, held across the oversampled loop); modulation noise is one step redder
      var w = this.rng.next(), pk = this.pk;
      pk[0] = 0.99765 * pk[0] + w * 0.0990460; pk[1] = 0.96300 * pk[1] + w * 0.2965164; pk[2] = 0.57000 * pk[2] + w * 1.0526913;
      var pinkS = (pk[0] + pk[1] + pk[2] + w * 0.1848) * MD.pinkGain;
      this.red += this.redC * (w - this.red);
      var noise = pink ? pinkS : w * MD.noiseGain, mNoise = pink ? this.red * MD.redGain : pinkS;
      kres = pv(pE, i);
      // control rate (every 4 samples): drift, oscillator increments, modulation source, cutoff
      if ((this.ctl++ & 3) === 0) {
        if ((this.ctl & 63) === 1) for (j = 0; j < 4; j++) this.drift[j] = this.dC * this.drift[j] + (1 - this.dC) * 8 * this.drng.next();
        var nt = this.note, nb = nt + bend, dr = MD.driftCt / 100;   // the pitch wheel moves the oscillators, not the filter's tracking
        src = -(g3m * this.naive(this.ph[2], w3) + gnm * mNoise);
        var om = oscMod ? src * mAmt * MD.modPitchSt : 0;
        dt1 = mtof(nb + 12 * r1 + om + this.offset[0] + this.drift[0] * dr) / fo;
        dt2 = mtof(nb + 12 * r2 + d2 + om + this.offset[1] + this.drift[1] * dr) / fo;
        dt3 = (keys3 ? mtof(nb + 12 * r3 + d3 + this.offset[2] + this.drift[2] * dr) : free3) / fo;
        // cutoff CV in octaves: knob, keyboard (pivot C2), contour, modulation, drift
        var oct = track * (nt - MD.pivot) / 12 + pv(pK, i) * this.eF + (filtMod ? src * mAmt * MD.modCutOct : 0) + this.drift[3] * MD.cutDriftOct;
        var fc = clamp(pv(pC, i) * Math.pow(2, oct), 5, fmax);
        if (tier === 1) g = Math.tan(Math.PI * fc / fo);      // delay-free: G, prewarped; no tuning patches
        else {
          fc = MD.tuneGain * fc / Math.max(0.5, 1 - MD.tuneFix * fc / fo);
          var x = Math.min(Math.PI * fc / fo, 0.45 * Math.PI);
          g = 4 * Math.PI * 0.312 * fc * (1 - x) / (1 + x);
        }
      }
      var y = 0;
      this.fbLp += this.fbC * (this.prevOut - this.fbLp);
      var ext = gn * noise + gf * this.fbLp + MD.seedNoise * w, ph = this.ph;
      for (k = 0; k < OS; k++) {
        var m = ext;
        if (g1 > 0) m += g1 * this.osc(ph[0], dt1, w1, false);
        if (g2 > 0) m += g2 * this.osc(ph[1], dt2, w2, false);
        if (g3 > 0) m += g3 * this.osc(ph[2], dt3, w3, true);
        ph[0] += dt1; if (ph[0] >= 1) ph[0] -= 1;
        ph[1] += dt2; if (ph[1] >= 1) ph[1] -= 1;
        ph[2] += dt3; if (ph[2] >= 1) ph[2] -= 1;
        // ImprovedMoog (D'Angelo, ISC): trapezoidal stages, tanh per stage, feedback from the previous V3. The input
        // pair's tanh is the mixer overdrive (CA-72 board4: no separate clipper)
        var dm = MD.drive * m; if (dm > ovPk) ovPk = dm; else if (-dm > ovPk) ovPk = -dm;
        if (tier === 1) { y = this.dec.run(-zl.run(dm / VT2, kres, g) * VT2 * MD.outScale); continue; }
        var dV0 = -g * (th((dm + kres * V[3]) / VT2) + tV[0]);
        V[0] += (dV0 + dV[0]) * h; dV[0] = dV0; tV[0] = th(V[0] / VT2);
        var dV1 = g * (tV[0] - tV[1]);
        V[1] += (dV1 + dV[1]) * h; dV[1] = dV1; tV[1] = th(V[1] / VT2);
        var dV2 = g * (tV[1] - tV[2]);
        V[2] += (dV2 + dV[2]) * h; dV[2] = dV2; tV[2] = th(V[2] / VT2);
        var dV3 = g * (tV[2] - tV[3]);
        V[3] += (dV3 + dV[3]) * h; dV[3] = dV3; tV[3] = th(V[3] / VT2);
        y = this.dec.run(-V[3] * MD.outScale);
      }
      var o = y * this.eA * this.vel * MD.outGain;
      this.prevOut = o;
      out[i] = this.mainG === 1 && tone === 0 ? o : (o + tone) * this.mainG;
      if (this.stA === 0 && Math.abs(o) < 1e-6) { if (++this.quiet > fs * 0.05) this.idle = true; } else this.quiet = 0;
    }
    this.dt1 = dt1; this.dt2 = dt2; this.dt3 = dt3; this.g = g; this.src = src;
    // overload lamp: lit while the mixer's sum at the ladder's input pair passes MD.ovLevel x 2VT, held 100 ms; posted on change
    if (ovPk / VT2 > MD.ovLevel) this.ovHold = Math.round(0.1 * fs); else this.ovHold = Math.max(0, this.ovHold - n);
    var ov = this.ovHold > 0 ? 1 : 0;
    if (ov !== this.ovSent) { this.ovSent = ov; try { this.port.postMessage({ overload: ov }); } catch (e) {} }
    return this.alive;
  }
  // a: attack RC time constant, R: attack target / peak; d: decay RC time constant; s: sustain level
  contour(lv, key, a, d, s, dsw, R, c) {
    var st = this[key], C = this.cC;
    if (st === 1) {
      lv += (R - lv) * (1 - C[c].of(Math.max(a, 0.0001)));
      if (lv >= 1) { lv = 1; this[key] = 2; }
    } else if (st === 2) {
      lv = s + (lv - s) * C[c + 1].of(Math.max(d, 0.0001));
    } else if (st === 3) {
      lv *= C[c + 2].of(dsw ? Math.max(d, 0.0001) : MD.dump);
      if (lv < 1e-6) { lv = 0; this[key] = 0; }
    }
    return lv;
  }
}
registerProcessor('hvt-modeld', ModelDProcessor);

// ================================================================== Juno (six voices, one processor)
// After P3 (transcripts/P3-juno.md sections 1 to 11): Juno-60 measured tables (pendragon-andyh/Juno60, MIT) and Junox
// constants (pendragon-andyh/junox, GPL-3.0-or-later; numbers only, cited by file and line in log-P5.md); no Junox code
// is ported. Per voice: free-running PolyBLEP DCO (saw, pulse with PWM, sub one octave down, shared 5 kHz noise), the
// Junox mix compression, a 4-pole zero-delay (TPT) ladder with one tanh at the loop input, an ADSR with the Juno-60
// shapes, a gate envelope for VCA gate mode. Shared: the triangle LFO with delay and fade (auto or per-note trigger),
// the four-position HPF, the stereo two-line chorus (triangle LFO, two bucket-brigade lines in antiphase: BbdLine above)
// with its hiss (chorusNoise; 0 = off).
// Voice allocation is on the main thread (classics.js); each voice has its own pitchN, gateN, trigN and glideN params.
// The processor's knob params are physical values; classics.js maps the 0..1 sliders.
var JU = {
  voices: 6,
  mixSaw: 0.2, mixPulse: 0.2, mixKnee: 0.26, mixAbove: 0.3,   // Junox junox.js 239-252 (source)
  mixNorm: 5,                                  // 1 / 0.2: a lone saw enters the filter at amplitude 1 (P5)
  noiseLp: 5000,                               // Hz, noise low-pass (Juno60 Noise README; Junox voice.js 126)
  subLp: 4200,                                 // Hz, the sub's passive RC (KR-106, via P3; source)
  gateA: 0.003, gateR: 0.006,                  // s, VCA gate mode (Juno60 Gate README; paper)
  attackTarget: 1 / 0.632,                     // attack is (1 - e^-x) / 0.632 (Juno60 Envelope README; paper)
  shortRelease: 0.01, shortBelow: 0.02,        // release 10 ms when sustain <= 0.02 (Junox juno60Envelope.js 214; source)
  hpfShelf: 65, hpfShelfGain: 2, hpf2: 225, hpf3: 720,   // HPF positions (P3 section 2; paper, sources disagree)
  chorusRate: [0, 0.513, 0.863],               // Hz, triangle (Juno60 Chorus README; paper)
  chorusMin: 0.00166, chorusMax: 0.00535,      // s, delay swing (Juno60 Chorus README; paper)
  chorusDry: 0.44, chorusWet: 0.56,            // Junox chorus.js (source)
  // the two lines are bucket-brigade models (BBD below, E1 2026-11-26), replacing the ideal interpolated delay and the
  // Junox one-poles (7237 / 10644 Hz) of the first version
  bbdStages: 256,                              // MN3009, 256 stages (KR-106 DSP_ARCHITECTURE.md via C2; source)
  bbdLoss: 4e-4,                               // charge lost per transfer (prior: no MN3009 datasheet read); N x loss = 0.1
  hiss: 0.0034,                                // hiss injected per BBD read at chorusNoise 1 (prior; see juno-bench: about -60 dB re one voice at 1)
  unisonGain: 0.6,                             // per voice with six voices on one note (P5, prior: the hardware is louder in unison)
  phase: [0, 0.81, 0.29, 0.64, 0.89, 0.86],    // fixed start phases of the free-running DCOs (Youth106: arbitrary offsets); chosen so unison sums near sqrt(6) per harmonic (P5)
  seedNoise: 1e-6,                             // thermal seed so the ladder can self-oscillate (KR-106 idea)
  outGain: 0.32,                               // calibration (P5, measured)
  // A2 (Selector Crew T2, 2026-11-27): the voice loop (DCO, sub, mix, ladder, VCA) runs at os x the sample rate and the
  // six voices' sum is decimated once by Open303's elliptic quarter-band filter (the 303's and the Model D's decimator).
  // The control values (pitch, cutoff, envelopes, LFO, noise) stay at the base rate and are held across the os
  // sub-samples. The cutoff cap stays 0.4 x the BASE rate, as before. processorOptions.os (1 or 4) overrides it for the
  // bench; 1 runs the old loop sample for sample.
  os: 4,
  // A3 (T2): seeded per-voice variance and slow drift. Every number is a prior (nothing measured on a unit). The static
  // offsets are fixed per voice by the seed; the drift is a smooth function of the song time (songOff: song seconds
  // minus context seconds, written by classics.js from ev.songTime when the sequencer gives it) with a new value every
  // driftT seconds per voice, interpolated with zero slope at the lattice points (smoothstep).
  driftT: 8,                                   // s between drift lattice points (prior)
  driftSmooth: 0.05                            // s, one-pole on the block-rate drift value (a jump of songOff at a loop is not a step)
};
// fmix32, the finaliser of MurmurHash3 (Austin Appleby, placed in the public domain): an integer mixer
function fmix(h) { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }
// a bounded near-normal number from integers (mean 0, sd 1, |z| <= 3.46): the sum of four hashed uniforms in [-1, 1)
function gz(seed, a, b) {
  var h = fmix(((seed ^ Math.imul(a + 1, 0x9e3779b1)) + Math.imul(b + 1, 0x632be5ab)) >>> 0), s = 0;
  for (var q = 0; q < 4; q++) { h = fmix((h + 0x6d2b79f5) >>> 0); s += h / 2147483648 - 1; }
  return s / 1.1547005383792515;
}
// the drift curve of stream a at time tau (s): lattice values gz(seed, a, m) every driftT seconds, smoothstep between
function driftAt(seed, a, tau) {
  var x = tau / JU.driftT, m = Math.floor(x), f = x - m, s = f * f * (3 - 2 * f);
  return gz(seed, a, m) + (gz(seed, a, m + 1) - gz(seed, a, m)) * s;
}

// ------------------------------------------------------------------ bucket-brigade delay line (Juno chorus)
// After Holters and Parker, "A Combined Model for a Bucket Brigade Device and its Input and Output Filters", DAFx-18
// (whose worked example is the Juno-60 chorus): the BBD is a discrete-time store clocked at its own, LFO-modulated rate,
// between two continuous-time filters written as sums of complex one-poles H(s) = sum r / (s - p). The input filter's
// state advances at the audio rate and is evaluated exactly at each BBD write instant; the output filter integrates the
// BBD's held (zero-order hold) output analytically from each read instant to the next audio sample, so the variable
// clock needs no interpolation and aliases as the hardware does. The Juno-60 residues and poles (rad/s) and the
// structure are from BBDDelay by Jatin Chowdhury (BSD-3-Clause, see the notice below and THIRD_PARTY.md), whose
// FilterSpec cites the paper's root/pole analysis; the paper itself was not read here (C3 had only its abstract). This
// port is a re-derivation, not a copy: BBDDelay raises exp(pTs) to powers in seconds (its exponents mix units); here every
// factor is exp(p dt) with dt in seconds, and the conjugate pairs are folded (two real parts instead of four poles).
// Added (prior, not from the paper): a charge-transfer loss per stage (Raffel and Smith's idea, DAFx-10, not read: a
// first-order FIR (1 - a) + a z^-1 at the BBD rate with a = N x loss) and hiss added to every read (white, seeded), so
// it is shaped by the output filter and, at a slow clock, packed into the audio band: louder on the longer line, as
// Youth106 describes for the Juno (P3). Not modelled: clock feedthrough, the input soft clip, any compander (the Juno-60
// has none, C3 from memory).
//
//   BBDDelay (https://github.com/jatinchowdhury18/BBDDelay, src/BBDFilters.h, src/BBDDelayLine.h/.cpp):
//   BSD 3-Clause License. Copyright (c) 2020, jatinchowdhury18. All rights reserved. Redistribution and use in source and
//   binary forms, with or without modification, are permitted provided that the following conditions are met:
//   1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following
//   disclaimer. 2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and
//   the following disclaimer in the documentation and/or other materials provided with the distribution. 3. Neither the
//   name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived
//   from this software without specific prior written permission. THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND
//   CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF
//   MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR
//   CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING,
//   BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
//   INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
//   (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
//   POSSIBILITY OF SUCH DAMAGE.
var BBDF = {
  // [re, im] residue r and pole p per one-pole; a conjugate pair is listed once with weight 2 (BBDDelay FilterSpec)
  inR: [[251589, 0], [-130428, 4165], [4634, 22873]], inP: [[-46580, 0], [-55482, 25082], [-26292, 59437]],
  outR: [[5092, 0], [-11256, 99566], [-13802, 24606]], outP: [[-176261, 0], [-51468, 21437], [-26276, 59699]],
  w: [1, 2, 2]
};
// H(j w) of a filter bank (for the bench and the normalisation)
function bbdH(R, Pp, f) {
  var w = TWO_PI * f, re = 0, im = 0;
  for (var m = 0; m < 3; m++) for (var c = 0; c < (BBDF.w[m] === 2 ? 2 : 1); c++) {
    var rr = R[m][0], ri = c ? -R[m][1] : R[m][1], pr = Pp[m][0], pi = c ? -Pp[m][1] : Pp[m][1];
    var dr = -pr, di = w - pi, d = dr * dr + di * di;              // r / (j w - p)
    re += (rr * dr + ri * di) / d; im += (ri * dr - rr * di) / d;
  }
  return [re, im];
}
function BbdInput(fs) {                                   // the shared input filter (both lines read it at their own instants)
  this.Ts = 1 / fs; this.xr = new Float64Array(3); this.xi = new Float64Array(3);
  this.er = new Float64Array(3); this.ei = new Float64Array(3);
  for (var m = 0; m < 3; m++) { var a = Math.exp(BBDF.inP[m][0] * this.Ts), b = BBDF.inP[m][1] * this.Ts; this.er[m] = a * Math.cos(b); this.ei[m] = a * Math.sin(b); }
}
BbdInput.prototype.at = function (tau) {                  // filter output tau seconds after the last input sample
  var y = 0, P = BBDF.inP, R = BBDF.inR, W = BBDF.w, Ts = this.Ts;
  for (var m = 0; m < 3; m++) {
    var a = Math.exp(P[m][0] * tau), b = P[m][1] * tau, cr = a * Math.cos(b), ci = a * Math.sin(b);
    var gr = Ts * (R[m][0] * cr - R[m][1] * ci), gi = Ts * (R[m][0] * ci + R[m][1] * cr);
    y += W[m] * (gr * this.xr[m] - gi * this.xi[m]);
  }
  return y;
};
BbdInput.prototype.push = function (u) {
  for (var m = 0; m < 3; m++) { var r = this.er[m] * this.xr[m] - this.ei[m] * this.xi[m] + u; this.xi[m] = this.er[m] * this.xi[m] + this.ei[m] * this.xr[m]; this.xr[m] = r; }
};
function BbdLine(fs, stages, loss, seed) {
  this.Ts = 1 / fs; this.N = stages; this.M = stages >> 1; this.buf = new Float64Array(this.M); this.wp = 0;
  this.tn = 0; this.even = true; this.yOld = 0; this.last = 0; this.a = Math.min(0.5, stages * loss);
  this.Xr = new Float64Array(3); this.Xi = new Float64Array(3); this.Ar = new Float64Array(3); this.Ai = new Float64Array(3);
  this.er = new Float64Array(3); this.ei = new Float64Array(3); this.H0 = 0;
  for (var m = 0; m < 3; m++) {
    var a = Math.exp(BBDF.outP[m][0] * this.Ts), b = BBDF.outP[m][1] * this.Ts; this.er[m] = a * Math.cos(b); this.ei[m] = a * Math.sin(b);
    // H0 = -Re sum r / p: the output filter's DC gain, applied to the held BBD value
    var R = BBDF.outR[m], Pp = BBDF.outP[m], d = Pp[0] * Pp[0] + Pp[1] * Pp[1];
    this.H0 -= BBDF.w[m] * (R[0] * Pp[0] + R[1] * Pp[1]) / d;
  }
  this.rng = new Lcg(seed);
}
// one audio sample: the ticks in [t(n-1), t(n)) read the input filter (state up to u(n-1)) or move the store
BbdLine.prototype.run = function (inp, Tb, hiss) {
  var Ts = this.Ts, P = BBDF.outP, R = BBDF.outR, m, Ar = this.Ar, Ai = this.Ai;
  Ar[0] = Ar[1] = Ar[2] = 0; Ai[0] = Ai[1] = Ai[2] = 0;
  while (this.tn < Ts) {
    if (this.even) {                                     // write: sample the input filter at this instant
      this.buf[this.wp] = inp.at(this.tn);
      this.wp = this.wp + 1 === this.M ? 0 : this.wp + 1;
    } else {                                             // read the oldest cell; the output steps; its step response is integrated
      var v = this.buf[this.wp], y = (1 - this.a) * v + this.a * this.last;
      this.last = v;
      if (hiss > 0) y += hiss * this.rng.next();
      var dlt = y - this.yOld, dt = Ts - this.tn;
      this.yOld = y;
      for (m = 0; m < 3; m++) {                          // (r / p) e^(p (Ts - tau)) x step
        var a = Math.exp(P[m][0] * dt), b = P[m][1] * dt, cr = a * Math.cos(b), ci = a * Math.sin(b);
        var d = P[m][0] * P[m][0] + P[m][1] * P[m][1], qr = (R[m][0] * P[m][0] + R[m][1] * P[m][1]) / d, qi = (R[m][1] * P[m][0] - R[m][0] * P[m][1]) / d;
        Ar[m] += dlt * (qr * cr - qi * ci); Ai[m] += dlt * (qr * ci + qi * cr);
      }
    }
    this.even = !this.even;
    this.tn += Tb;
  }
  this.tn -= Ts;
  var out = this.H0 * this.yOld;
  for (m = 0; m < 3; m++) {
    var xr = this.er[m] * this.Xr[m] - this.ei[m] * this.Xi[m] + Ar[m];
    this.Xi[m] = this.er[m] * this.Xi[m] + this.ei[m] * this.Xr[m] + Ai[m]; this.Xr[m] = xr;
    out += BBDF.w[m] * xr;
  }
  return out;
};
// group delay at DC of a filter bank (s), and the pair's DC gain: the line is normalised to unity and its delay measured end to end
function bbdDelayDC(R, Pp) { var e = 1, a = bbdH(R, Pp, 0), b = bbdH(R, Pp, e); return -(Math.atan2(b[1], b[0]) - Math.atan2(a[1], a[0])) / (TWO_PI * e); }

class JunoProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    var out = [], i, d = function (name, def, min, max, rate) { out.push({ name: name, defaultValue: def, minValue: min, maxValue: max, automationRate: rate || 'k-rate' }); };
    for (i = 0; i < JU.voices; i++) {
      d('pitch' + i, 60, 0, 127, 'a-rate'); d('gate' + i, 0, 0, 1, 'a-rate'); d('trig' + i, 0, 0, 1e9, 'a-rate'); d('glide' + i, 0, 0, 10, 'a-rate');
    }
    d('tune', 0, -100, 100); d('unison', 0, 0, 1);
    d('lfoRate', 1.9, 0.01, 50); d('lfoDelay', 0, 0, 10); d('lfoFade', 0, 0, 10); d('lfoAuto', 1, 0, 1);
    d('dcoLfo', 0, 0, 1200); d('pwm', 0.5, 0, 1); d('pwmMode', 0, 0, 2); d('pulse', 0, 0, 1); d('saw', 1, 0, 1);
    d('sub', 0, 0, 1); d('noise', 0, 0, 1); d('range', 1, 0.25, 4); d('hpf', 1, 0, 3);
    d('cutoff', 800, 1, 1e6, 'a-rate'); d('resonance', 0.6, 0, 5, 'a-rate'); d('envAmt', 4.8, -14, 14, 'a-rate');
    d('vcfLfo', 0, 0, 6); d('vcfKey', 0.5, 0, 1); d('vcaMode', 0, 0, 1);
    d('attack', 0.01, 0.0005, 30); d('decay', 0.98, 0.001, 30); d('sustain', 0.7, 0, 1); d('release', 0.3, 0.001, 30);
    d('chorus', 1, 0, 2); d('chorusNoise', 0.1, 0, 1);
    // A3: variance and drift (classics.js maps the spec rows; all 0 = the engine before 2026-11-27)
    d('voiceTune', 0, 0, 100); d('voiceCutoff', 0, 0, 1200); d('voiceEnv', 0, 0, 0.5); d('driftTune', 0, 0, 100); d('driftCutoff', 0, 0, 1200);
    d('songOff', 0, -1e7, 1e7);
    return out;
  }
  constructor(options) {
    super();
    var po = (options && options.processorOptions) || {}, seed = po.seed || 106, i, j, fs = sampleRate;
    this.alive = true;
    this.port.onmessage = (e) => { if (e.data === 'stop') this.alive = false; };
    this.seed = (po.vseed || seed) >>> 0;              // the variance and drift seed (the noise keeps `seed`)
    // A2: oversampling factor of the voice loop and its decimator
    this.os = po.os === 1 || po.os === 4 ? po.os : JU.os;
    this.acc = new Float64Array(this.os); this.dec = new Elliptic();
    // A3: per-voice static deviates (pitch, cutoff, attack, decay, release), fixed by the seed; drift state
    this.z = [];
    for (j = 0; j < JU.voices; j++) this.z.push({ t: gz(this.seed, 100 + j, 0), c: gz(this.seed, 100 + j, 1), a: gz(this.seed, 100 + j, 2), d: gz(this.seed, 100 + j, 3), r: gz(this.seed, 100 + j, 4) });
    this.drC = new Float64Array(JU.voices); this.drP = 0; this.drOn = false; this.frames = 0;
    this.rng = new Lcg(seed);
    this.v = [];
    for (i = 0; i < JU.voices; i++) {
      this.v.push({ lastTrig: 0, on: false, note: 60, glide: 0, ph: JU.phase[i], sph: (JU.phase[i] * 1.618 + 0.11) % 1, subLp: 0,
                    env: 0, st: 0, genv: 0, gst: 0, s1: 0, s2: 0, s3: 0, s4: 0, active: false, quiet: 0 });
    }
    this.lfoPh = 0.25; this.lfoEnv = 1; this.lfoT = 1e9;
    this.nLp = 0; this.nC = 1 - Math.exp(-TWO_PI * JU.noiseLp / fs); this.subC = 1 - Math.exp(-TWO_PI * JU.subLp / (fs * this.os));
    this.hp = { x1: 0, y1: 0, lp: 0 };
    this.hpC = [0, 0, Math.exp(-TWO_PI * JU.hpf2 / fs), Math.exp(-TWO_PI * JU.hpf3 / fs)];
    this.shelfC = 1 - Math.exp(-TWO_PI * JU.hpfShelf / fs);
    this.chPh = 0.25;
    this.bIn = new BbdInput(fs);
    this.bL = new BbdLine(fs, JU.bbdStages, JU.bbdLoss, (seed * 7919 + 1) >>> 0);
    this.bR = new BbdLine(fs, JU.bbdStages, JU.bbdLoss, (seed * 104729 + 3) >>> 0);
    var g0 = bbdH(BBDF.inR, BBDF.inP, 0), g1 = bbdH(BBDF.outR, BBDF.outP, 0);
    this.bNorm = 1 / (Math.hypot(g0[0], g0[1]) * Math.hypot(g1[0], g1[1]));
    // the measured 1.66 to 5.35 ms is taken as the whole wet path: the filters' group delay and half a tick come off the store
    this.bGd = bbdDelayDC(BBDF.inR, BBDF.inP) + bbdDelayDC(BBDF.outR, BBDF.outP);
    this.cC = [new Coef(1), new Coef(3.5), new Coef(3.5), new Coef(1), new Coef(1)];
    this.ga = new Coef(1); this.gr = new Coef(1);
  }
  process(inputs, outputs, P) {
    var o = outputs[0];
    if (!o || !o[0]) return this.alive;
    var L = o[0], R = o[1] || null, n = L.length, fs = sampleRate, i, j, V = this.v, NV = JU.voices;
    var ext = inputs && inputs[0] && inputs[0][0] ? inputs[0][0] : null;   // tools/juno-bench.js only (opts._probe: one input summed before the HPF)
    var k0 = function (a) { return a[0]; };
    var tune = k0(P.tune) / 100, uni = k0(P.unison) >= 0.5, lfoRate = k0(P.lfoRate), lDel = k0(P.lfoDelay), lFade = k0(P.lfoFade), lAuto = k0(P.lfoAuto) >= 0.5;
    var vib = k0(P.dcoLfo) / 100, pwmS = k0(P.pwm), pwmMode = Math.round(k0(P.pwmMode)), pulseOn = k0(P.pulse) >= 0.5, sawOn = k0(P.saw) >= 0.5;
    var subS = k0(P.sub), noiS = k0(P.noise), range = k0(P.range), hpfPos = Math.round(k0(P.hpf));
    var vLfo = k0(P.vcfLfo), vKey = k0(P.vcfKey), gateMode = k0(P.vcaMode) >= 0.5;
    var aT = k0(P.attack), dT = k0(P.decay), sus = k0(P.sustain), rT = k0(P.release), chorus = Math.round(k0(P.chorus)), hissS = k0(P.chorusNoise);
    if (sus <= JU.shortBelow) rT = Math.min(rT, JU.shortRelease);
    // mix gains with the Junox compression rule
    var gS = sawOn ? JU.mixSaw : 0, gP = pulseOn ? JU.mixPulse : 0, gB = subS * 0.195, gN = noiS * 0.21, sum = gS + gP + gB + gN, comp = 1;
    if (sum > JU.mixKnee) comp = JU.mixKnee / (JU.mixKnee + (sum - JU.mixKnee) * JU.mixAbove);
    comp *= JU.mixNorm;
    var cA = this.cC[0].of(Math.max(aT, 0.0005)), cD = this.cC[1].of(Math.max(dT, 0.001)), cR = this.cC[2].of(Math.max(rT, 0.001));
    var gA = this.ga.of(JU.gateA / 3), gR = this.gr.of(JU.gateR / 3);
    // A3: per-voice offsets for this block (cents of pitch, octaves of cutoff, envelope coefficients); all exactly 0 / the
    // shared coefficients when the rows are 0, so that case computes what the engine did before
    var vT = k0(P.voiceTune), vC = k0(P.voiceCutoff), vE = k0(P.voiceEnv), dTu = k0(P.driftTune), dCu = k0(P.driftCutoff), Z = this.z;
    var offP = this.offP || (this.offP = new Float64Array(NV)), offC = this.offC || (this.offC = new Float64Array(NV)), eco = this.eco || (this.eco = new Float64Array(3 * NV));
    if (dTu > 0 || dCu > 0) {
      var tau = (typeof currentFrame === 'number' ? currentFrame : this.frames) / fs + k0(P.songOff), sm = this.drOn ? 1 - Math.exp(-n / (JU.driftSmooth * fs)) : 1;
      this.drP += sm * (driftAt(this.seed, 7, tau) - this.drP);                  // pitch: one curve for all voices (one master clock)
      for (j = 0; j < NV; j++) this.drC[j] += sm * (driftAt(this.seed, 8 + j, tau) - this.drC[j]);   // cutoff: one per voice
      this.drOn = true;
    }
    for (j = 0; j < NV; j++) {
      offP[j] = (vT * Z[j].t + (dTu > 0 ? dTu * this.drP : 0)) / 100;
      offC[j] = (vC * Z[j].c + (dCu > 0 ? dCu * this.drC[j] : 0)) / 1200;
      if (vE > 0) {                                      // the same laws as cC: attack exp(-1 / (t fs)), decay and release exp(-3.5 / (t fs))
        eco[3 * j] = Math.exp(-1 / (Math.max(aT, 0.0005) * Math.max(0.5, 1 + vE * Z[j].a) * fs));
        eco[3 * j + 1] = Math.exp(-3.5 / (Math.max(dT, 0.001) * Math.max(0.5, 1 + vE * Z[j].d) * fs));
        eco[3 * j + 2] = Math.exp(-3.5 / (Math.max(rT, 0.001) * Math.max(0.5, 1 + vE * Z[j].r) * fs));
      }
    }
    this.frames += n;
    var OSJ = this.os, fo = fs * OSJ, acc = this.acc, dec = this.dec, kk;
    var vGain = (uni ? JU.unisonGain : 1) * JU.outGain, maxF = 0.4 * fs, lfoInc = lfoRate / fs;
    var chInc = JU.chorusRate[chorus] / fs || 0, aT_ = [], aG = [], aP = [], aL = [];
    var hiss = JU.hiss * hissS, mid = 0.5 * (JU.chorusMin + JU.chorusMax), span = 0.5 * (JU.chorusMax - JU.chorusMin), NB = JU.bbdStages, bIn = this.bIn, bGd = this.bGd;
    for (j = 0; j < NV; j++) { aT_.push(P['trig' + j]); aG.push(P['gate' + j]); aP.push(P['pitch' + j]); aL.push(P['glide' + j]); }
    var pC = P.cutoff, pR = P.resonance, pE = P.envAmt;
    for (i = 0; i < n; i++) {
      // note events per voice
      var anyOn = false;
      for (j = 0; j < NV; j++) if (V[j].on) { anyOn = true; break; }
      for (j = 0; j < NV; j++) {
        var v = V[j], tr = pv(aT_[j], i), g = pv(aG[j], i) >= 0.5;
        if (tr !== v.lastTrig) {
          v.lastTrig = tr;
          var target0 = pv(aP[j], i);
          v.glide = pv(aL[j], i);
          if (!(v.glide > 0) || !v.active) v.note = target0;
          v.st = 1; v.gst = 1; v.on = true; v.active = true; v.quiet = 0;
          if (!lAuto || !anyOn) this.lfoT = 0;            // LFO delay restarts: every note (manual) or the first after silence (auto)
          anyOn = true;
        } else if (!g && v.on) { v.on = false; v.st = 3; v.gst = 3; }
      }
      // LFO: triangle with delay then a linear fade-in
      this.lfoPh += lfoInc; if (this.lfoPh >= 1) this.lfoPh -= 1;
      var tri0 = this.lfoPh < 0.5 ? 4 * this.lfoPh - 1 : 3 - 4 * this.lfoPh;
      this.lfoT += 1 / fs;
      var le = this.lfoT < lDel ? 0 : (lFade > 0 ? Math.min(1, (this.lfoT - lDel) / lFade) : 1), lfo = tri0 * le;
      // shared noise, low-passed
      this.nLp += this.nC * (this.rng.next() - this.nLp);
      var noise = this.nLp * 1.7, mix = 0;
      for (kk = 0; kk < OSJ; kk++) acc[kk] = 0;
      var nAct = 0;
      for (j = 0; j < NV; j++) {
        var w = V[j];
        if (!w.active) continue;
        nAct++;
        var tgt = pv(aP[j], i);
        if (w.glide > 0) { if (w.glide !== w.gT) { w.gT = w.glide; w.gC = Math.exp(-1 / (w.glide * fs)); } w.note = tgt + w.gC * (w.note - tgt); } else w.note = tgt;
        // ADSR (Juno-60 shapes): attack RC toward 1/0.632 cut at 1, decay and release RCs with tau = time / 3.5
        var eA = cA, eD = cD, eR = cR;
        if (vE > 0) { eA = eco[3 * j]; eD = eco[3 * j + 1]; eR = eco[3 * j + 2]; }
        if (w.st === 1) { w.env += (JU.attackTarget - w.env) * (1 - eA); if (w.env >= 1) { w.env = 1; w.st = 2; } }
        else if (w.st === 2) w.env = sus + (w.env - sus) * eD;
        else if (w.st === 3) w.env *= eR;
        var vca;
        if (gateMode) {
          if (w.gst === 1) { w.genv += (1.0001 - w.genv) * (1 - gA); if (w.genv >= 1) { w.genv = 1; w.gst = 2; } }
          else if (w.gst === 3) w.genv *= gR;
          vca = w.genv;
        } else vca = w.env;
        if (w.st === 3 && w.env < 1e-5 && (!gateMode || w.genv < 1e-5)) { w.active = false; w.env = 0; w.genv = 0; continue; }
        // DCO (control values at the base rate; the waveform at os x the rate)
        var f = mtof(w.note + tune + vib * lfo + offP[j]) * range, dt = f / fo;
        var pw = pwmMode === 1 ? pwmS : (pwmMode === 2 ? pwmS * w.env : pwmS * (lfo + 1) * 0.5);
        var duty = 0.5 - 0.45 * clamp(pw, 0, 1);
        // VCF: cutoff law in octaves (Junox voice.js 180-192), TPT ladder (prewarped at the oversampled rate)
        var res = pv(pR, i);
        var oct = pv(pE, i) * w.env + vLfo * lfo + vKey * 5 * (w.note - 60) / 60 + 0.5 * res / 4.08 + offC[j];
        var fc = clamp(pv(pC, i) * Math.pow(2, oct), 20, maxF);
        var gg = Math.tan(Math.PI * fc / fo), G = gg / (1 + gg), iG = 1 - G, rD = 1 + res * G * G * G * G;
        for (kk = 0; kk < OSJ; kk++) {
          var ph = w.ph, x = 0;
          if (gS > 0) x += gS * saw(ph, dt);
          if (gP > 0) x += gP * pulse(ph, dt, duty);
          if (gB > 0) { var sq = pulse(w.sph, dt * 0.5, 0.5); w.subLp += this.subC * (sq - w.subLp); x += gB * w.subLp; }
          x += gN * noise;
          x = x * comp + JU.seedNoise * noise;
          w.ph = ph + dt; if (w.ph >= 1) w.ph -= 1;
          w.sph += dt * 0.5; if (w.sph >= 1) w.sph -= 1;
          var S1 = w.s1 * iG, S2 = w.s2 * iG, S3 = w.s3 * iG, S4 = w.s4 * iG;
          var sig = G * G * G * S1 + G * G * S2 + G * S3 + S4;
          var u = th((x - res * sig) / rD);
          var v1 = (u - w.s1) * G, y1 = v1 + w.s1; w.s1 = y1 + v1;
          var v2 = (y1 - w.s2) * G, y2 = v2 + w.s2; w.s2 = y2 + v2;
          var v3 = (y2 - w.s3) * G, y3 = v3 + w.s3; w.s3 = y3 + v3;
          var v4 = (y3 - w.s4) * G, y4 = v4 + w.s4; w.s4 = y4 + v4;
          acc[kk] += y4 * vca;
        }
      }
      if (OSJ === 1) mix = acc[0];
      else if (nAct > 0 || this.decLive) {               // the decimator runs while a voice sounds and until its tail is under 1e-12
        for (kk = 0; kk < OSJ - 1; kk++) dec.push(acc[kk]);
        mix = dec.run(acc[OSJ - 1]);
        this.decLive = nAct > 0 || Math.abs(mix) > 1e-12;
      }
      mix *= vGain;
      if (ext) mix += ext[i];
      // HPF: 0 low shelf +6 dB under 65 Hz, 1 flat, 2 and 3 first-order high-pass
      var hp = this.hp, yh;
      if (hpfPos >= 2) { var a = this.hpC[hpfPos]; yh = 0.5 * (1 + a) * (mix - hp.x1) + a * hp.y1; hp.x1 = mix; hp.y1 = yh; }
      else if (hpfPos === 0) { hp.lp += this.shelfC * (mix - hp.lp); yh = mix + (JU.hpfShelfGain - 1) * hp.lp; }
      else yh = mix;
      // chorus: one triangle LFO, two BBD lines in antiphase (clock periods from the swept delays), dry 0.44 + wet 0.56
      if (chorus > 0) {
        this.chPh += chInc; if (this.chPh >= 1) this.chPh -= 1;
        var ct = this.chPh < 0.5 ? 4 * this.chPh - 1 : 3 - 4 * this.chPh;
        var dL = mid + span * ct - bGd, dR = mid - span * ct - bGd;
        var wl = this.bL.run(bIn, dL / (NB - 0.5), hiss), wr = this.bR.run(bIn, dR / (NB - 0.5), hiss);
        bIn.push(yh);
        L[i] = JU.chorusDry * yh + JU.chorusWet * this.bNorm * wl;
        if (R) R[i] = JU.chorusDry * yh + JU.chorusWet * this.bNorm * wr;
      } else { L[i] = yh; if (R) R[i] = yh; }
    }
    return this.alive;
  }
}
registerProcessor('hvt-juno', JunoProcessor);
