/* Recut app engine - worklets/fx-processor.js (Effects team, E1)
 * AudioWorklet processors for the effect units, and the same DSP as plain kernels that Node can require (tools/fx-check.js).
 *
 *   rc-fx-comp      Compressor: feed-forward, peak or RMS detector, soft knee, attack / release (optional program-dependent
 *                    release), lookahead, make-up and auto make-up, dry/wet, a high-pass on the detector, and an external key on
 *                    the node's second input. Stereo-linked (the louder channel drives both).
 *   rc-fx-truepeak  True-peak limiter: input gain, 4x oversampled peak detection, lookahead (hold + moving average, so the
 *                    gain reaches its value before the peak arrives), release, ceiling in dBTP.
 *   rc-fx-plate     Plate: the figure-eight tank of J. Dattorro, "Effect Design Part 1: Reverberator and Other Filters",
 *                    J. Audio Eng. Soc. 45(9), 1997. The delay lengths, coefficients and output taps below are FROM MEMORY:
 *                    the paper could not be read from this machine (the host was refused), so they are unverified against it.
 *   rc-fx-room      Room: an 8-line feedback delay network, Hadamard mixing, an absorption filter per line that sets the decay
 *                    time at low frequencies and half of it at the damping frequency (two-band per-line decay, Jot's method).
 *   rc-fx-bandwidth Band width: stereo width and decorrelation in three bands (Linkwitz-Riley crossovers at xLow and xHigh).
 *                    Only the side signal is changed, so the mono sum keeps its magnitude at every setting; a rho meter
 *                    (the L/R correlation) per band. The design notes are above its kernel (BandKernel).
 *
 * All controls are k-rate AudioParams (read once per 128-frame block). Nothing here draws random numbers, so an offline render
 * equals itself. No non-finite value leaves a kernel: inputs that are not finite count as 0, and a kernel whose state turns
 * non-finite or grows past 1e6 resets and outputs silence for that block.
 * Latency: comp = lookahead (samples, rounded); truepeak = 16 + lookahead samples - 1 + 8 (the detector's interpolator plus the
 * lookahead); plate and room report 0 (the pre-delay is a control); bandwidth 0. Each processor posts {type:'meter', gr,
 * latency} about every 1024 frames (gr in dB, <= 0); bandwidth adds rho: [low, mid, high] (a number, or null while silent).
 */
'use strict';

var LN10_20 = Math.LN10 / 20;
function dbToLin(db) { return Math.exp(db * LN10_20); }
function linToDb(x) { return x > 1e-30 ? 20 * Math.log(x) / Math.LN10 : -600; }
function clampf(x, a, b) { return x < a ? a : (x > b ? b : x); }
function fin(x) { return (typeof x === 'number' && x - x === 0) ? x : 0; }   // 0 for NaN, +-Infinity and anything not a number
function coefT(t, sr) { return t > 0 ? Math.exp(-1 / (t * sr)) : 0; }   // one-pole coefficient for a time constant t (s)

// ------------------------------------------------------------------ parameter tables (k-rate; bools and choices are 0/1)
var PARAMS = {
  comp: [
    ['threshold', -60, 0, -18], ['ratio', 1, 20, 3], ['knee', 0, 24, 6], ['attack', 0, 0.25, 0.01], ['release', 0.005, 2, 0.15],
    ['autoRelease', 0, 1, 0], ['detector', 0, 1, 0], ['lookahead', 0, 0.01, 0], ['makeup', -12, 24, 0], ['autoMakeup', 0, 1, 0],
    ['mix', 0, 1, 1], ['scHp', 20, 500, 20], ['extKey', 0, 1, 0]
  ],
  truepeak: [['ceiling', -12, 0, -1], ['release', 0.001, 1, 0.1], ['lookahead', 0.0005, 0.005, 0.0015], ['gain', 0, 24, 0]],
  plate: [
    ['predelay', 0, 0.25, 0.01], ['size', 0.3, 2, 1], ['decay', 0.2, 20, 2.5], ['damping', 500, 20000, 8000], ['diffusion', 0, 1, 1],
    ['mod', 0, 2, 1], ['lowCut', 20, 1000, 80], ['highCut', 1000, 20000, 12000], ['mix', 0, 1, 0.25]
  ],
  room: [
    ['predelay', 0, 0.25, 0.005], ['size', 0.3, 2, 1], ['decay', 0.1, 20, 1.2], ['damping', 500, 20000, 6000], ['diffusion', 0, 1, 1],
    ['mod', 0, 2, 1], ['lowCut', 20, 1000, 80], ['highCut', 1000, 20000, 14000], ['mix', 0, 1, 0.25]
  ],
  bandwidth: [
    ['xLow', 80, 1000, 300], ['xHigh', 1000, 10000, 3000], ['lowWidth', 0, 3, 1], ['midWidth', 0, 3, 1], ['highWidth', 0, 3, 1],
    ['lowDecor', 0, 1, 0], ['midDecor', 0, 1, 0], ['highDecor', 0, 1, 0], ['monoBelow', 0, 500, 0]
  ]
};
function defaults(type) { var o = {}, t = PARAMS[type]; for (var i = 0; i < t.length; i++) o[t[i][0]] = t[i][3]; return o; }
// sanitise a parameter object: every name present, finite, in range
function readParams(type, src) {
  var o = {}, t = PARAMS[type];
  for (var i = 0; i < t.length; i++) {
    var v = src ? src[t[i][0]] : undefined;
    v = (typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity) ? v : t[i][3];
    o[t[i][0]] = clampf(v, t[i][1], t[i][2]);
  }
  return o;
}

// ------------------------------------------------------------------ building blocks
// RBJ high-pass biquad (Q 0.7071) on doubles, direct form I
function HP2() { this.x1 = 0; this.x2 = 0; this.y1 = 0; this.y2 = 0; this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.f = -1; this.on = false; }
HP2.prototype.set = function (f, sr) {
  if (f === this.f) return;
  this.f = f; this.on = f > 20.5;
  var w = 2 * Math.PI * Math.min(f, 0.45 * sr) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2), a0 = 1 + al;
  this.b0 = (1 + c) / 2 / a0; this.b1 = -(1 + c) / a0; this.b2 = (1 + c) / 2 / a0; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
};
HP2.prototype.run = function (x) {
  if (!this.on) return x;
  var y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
  this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
  return y;
};
HP2.prototype.reset = function () { this.x1 = this.x2 = this.y1 = this.y2 = 0; };

// one-pole low-pass / high-pass pair for the reverbs' input (low cut, high cut)
function OnePole() { this.lp = 0; this.hpS = 0; this.a = 0; this.h = 0; }
OnePole.prototype.set = function (lowCut, highCut, sr) {
  this.a = Math.exp(-2 * Math.PI * Math.min(highCut, 0.45 * sr) / sr);     // low-pass pole
  this.h = Math.exp(-2 * Math.PI * lowCut / sr);                            // high-pass: x - lowpass(x)
};
OnePole.prototype.run = function (x) {
  this.lp = x + this.a * (this.lp - x);
  var y = this.lp;
  this.hpS = y + this.h * (this.hpS - y);
  return y - this.hpS;
};
OnePole.prototype.reset = function () { this.lp = 0; this.hpS = 0; };

// delay line with integer and linearly interpolated reads
function Line(n) { this.buf = new Float64Array(n); this.n = n; this.w = 0; }
Line.prototype.write = function (x) { this.buf[this.w] = x; if (++this.w === this.n) this.w = 0; };
Line.prototype.read = function (d) { var i = this.w - 1 - d; if (i < 0) i += this.n; return this.buf[i]; };   // d = 0: the last write; 0 <= d < n
Line.prototype.readFrac = function (d) {
  var di = Math.floor(d), f = d - di, a = this.read(di), b = this.read(di + 1);
  return a + (b - a) * f;
};
Line.prototype.reset = function () { this.buf.fill(0); };

// Schroeder allpass: w = x + g w[n-M]; y = -g w + w[n-M]. len may be fractional (modulated) when frac is set.
function AP(maxLen) { this.line = new Line(maxLen + 4); this.len = 1; }
AP.prototype.run = function (x, g, len) {
  var d = this.line.readFrac(len - 1);
  var w = x + g * d;
  this.line.write(w);
  return d - g * w;
};
// a tap into the allpass's internal line, `k` samples back from its input
AP.prototype.tap = function (k) { return this.line.read(k); };

// ------------------------------------------------------------------ Compressor kernel
var RMS_TIME = 0.01;            // RMS detector window (one-pole time constant, s)
var AUTO_SLOW = 1.0;            // program-dependent release: time constant (s) of the "how long has it been compressing" average
function CompKernel(sr) {
  this.sr = sr;
  this.maxLa = Math.ceil(0.01 * sr) + 2;
  this.dl = new Line(this.maxLa + 2); this.dr = new Line(this.maxLa + 2);
  this.hpL = new HP2(); this.hpR = new HP2();
  this.reset();
}
CompKernel.prototype.reset = function () {
  this.env = 0; this.ms = 0; this.sus = 0; this.dl.reset(); this.dr.reset(); this.hpL.reset(); this.hpR.reset(); this.minGr = 0;
};
// static curve: gain change in dB (<= 0) for a detector level x in dB (Giannoulis, Massberg and Reiss 2012, soft knee)
function gainComputer(x, T, R, W) {
  var d = x - T;
  if (W > 0 && 2 * Math.abs(d) <= W) { var t = d + W / 2; return (1 / R - 1) * t * t / (2 * W); }
  return d > 0 ? (1 / R - 1) * d : 0;
}
CompKernel.prototype.latency = function (P) { return Math.round(P.lookahead * this.sr); };
// iL/iR: main input, kL/kR: key (may be null), oL/oR: output, n frames, P: readParams('comp', ...)
CompKernel.prototype.process = function (iL, iR, kL, kR, oL, oR, n, P) {
  var sr = this.sr, la = Math.min(this.latency(P), this.maxLa), useKey = P.extKey >= 0.5;
  var aA = coefT(P.attack, sr), aRbase = P.release, aS = coefT(AUTO_SLOW, sr), aM = coefT(RMS_TIME, sr);
  var T = P.threshold, R = P.ratio, W = P.knee, rms = P.detector >= 0.5, auto = P.autoRelease >= 0.5;
  var mk = P.makeup + (P.autoMakeup >= 0.5 ? -gainComputer(0, T, R, W) / 2 : 0), mix = P.mix, i, minGr = 0;
  this.hpL.set(P.scHp, sr); this.hpR.set(P.scHp, sr);
  var aR = coefT(aRbase, sr);
  for (i = 0; i < n; i++) {
    var xl = fin(iL[i]), xr = fin(iR[i]);
    var sl = useKey ? (kL ? fin(kL[i]) : 0) : xl, sr2 = useKey ? (kR ? fin(kR[i]) : (kL ? fin(kL[i]) : 0)) : xr;
    sl = this.hpL.run(sl); sr2 = this.hpR.run(sr2);
    var lev;
    if (rms) { var p2 = Math.max(sl * sl, sr2 * sr2); this.ms = p2 + aM * (this.ms - p2); lev = 10 * Math.log(this.ms + 1e-30) / Math.LN10; }
    else { var pk = Math.max(Math.abs(sl), Math.abs(sr2)); lev = linToDb(pk); }
    var gr = gainComputer(lev, T, R, W);
    if (gr < this.env) this.env = gr + aA * (this.env - gr);
    else {
      if (auto) aR = coefT(aRbase * (1 + 3 * this.sus), sr);
      this.env = gr + aR * (this.env - gr);
    }
    if (auto) { var on = this.env < -1 ? 1 : 0; this.sus = on + aS * (this.sus - on); }
    if (this.env < minGr) minGr = this.env;
    this.dl.write(xl); this.dr.write(xr);
    var yl = la > 0 ? this.dl.read(la) : xl, yr = la > 0 ? this.dr.read(la) : xr;
    var g = dbToLin(this.env + mk), w = (1 - mix) + mix * g;
    oL[i] = yl * w; oR[i] = yr * w;
  }
  this.minGr = minGr;
  return this.guard(oL, oR, n);
};
CompKernel.prototype.guard = function (oL, oR, n) {
  var bad = !(this.env === this.env && Math.abs(this.env) < 1e6 && this.ms === this.ms && this.ms < 1e12 && this.sus === this.sus), i;
  if (!bad) for (i = 0; i < n; i++) { if (!(Math.abs(oL[i]) < 1e6) || !(Math.abs(oR[i]) < 1e6)) { bad = true; break; } }
  if (bad) { this.reset(); for (i = 0; i < n; i++) { oL[i] = 0; oR[i] = 0; } }
  return !bad;
};

// ------------------------------------------------------------------ True-peak limiter kernel
var TP_M = 16;                  // interpolator half length: 32 taps per phase, detection delay 16 samples
var TP_PHASES = [0.25, 0.5, 0.75];
var TP_K = 8;                    // the gain at a peak also holds over +-TP_K samples around it, so the interpolated output near the
                                // peak is scaled as a whole (the output's true peak is not that of the input times the gain when
                                // the gain moves under the interpolation kernel)
var TP_MARGIN_DB = 0.2;         // internal target below the ceiling, for the residual error of the 4x estimate (fx-check measures it)
function besselI0(x) { var s = 1, t = 1, k; for (k = 1; k < 30; k++) { t *= (x / (2 * k)) * (x / (2 * k)); s += t; } return s; }
function tpCoefs() {
  // windowed sinc (Kaiser, beta 7) for fractions 1/4, 2/4, 3/4 between x[c] and x[c+1], from x[c-M+1] .. x[c+M]; each phase sums to 1
  var out = [], beta = 7, i0b = besselI0(beta);
  for (var p = 0; p < TP_PHASES.length; p++) {
    var f = TP_PHASES[p], h = new Float64Array(2 * TP_M), s = 0, k;
    for (k = -TP_M + 1; k <= TP_M; k++) {
      var t = f - k, x = Math.PI * t, sinc = Math.abs(t) < 1e-12 ? 1 : Math.sin(x) / x, r = t / TP_M;
      var w = Math.abs(r) >= 1 ? 0 : besselI0(beta * Math.sqrt(1 - r * r)) / i0b;
      h[k + TP_M - 1] = sinc * w; s += sinc * w;
    }
    for (k = 0; k < h.length; k++) h[k] /= s;
    out.push(h);
  }
  return out;
}
var TP_H = tpCoefs();
// largest |y| of the oversampled points v[1..4] and of the parabolas through each local maximum (v[0] and v[5] are neighbours)
function vpeak(v) {
  var pk = 0, k;
  for (k = 1; k <= 4; k++) {
    var a = v[k - 1], b = v[k], c = v[k + 1], ab = Math.abs(b);
    if (ab > pk) pk = ab;
    if (ab >= Math.abs(a) && ab >= Math.abs(c)) {
      var den = a - 2 * b + c;
      if (den !== 0) { var e = Math.abs(b - (a - c) * (a - c) / (8 * den)); if (e > pk && e < 2 * ab + 1e-9) pk = e; }
    }
  }
  return pk;
}
function TPKernel(sr) {
  this.sr = sr;
  this.maxL = Math.ceil(0.005 * sr) + 2;
  this.hist = [new Float64Array(2 * TP_M), new Float64Array(2 * TP_M)];   // detector history per channel (newest last)
  this.aud = [new Line(this.maxL + 2 * TP_M + 2 * TP_K + 4), new Line(this.maxL + 2 * TP_M + 2 * TP_K + 4)];
  this.L = -1;
  this.reset();
}
TPKernel.prototype.reset = function () {
  this.hist[0].fill(0); this.hist[1].fill(0); this.aud[0].reset(); this.aud[1].reset();
  this.prevSeg = 0; this.r = 1; this.p3 = [0, 0]; this.vl = new Float64Array(6); this.vr = new Float64Array(6); this.minGr = 0; this.setL(this.L > 0 ? this.L : 1);
};
TPKernel.prototype.setL = function (L) {
  this.L = L; this.H = L + 2 * TP_K;
  this.dqV = new Float64Array(this.H + 2); this.dqI = new Float64Array(this.H + 2); this.dqH = 0; this.dqN = 0; this.k = 0;   // sliding minimum
  this.box = new Float64Array(L); this.boxW = 0; this.boxSum = L; this.box.fill(1);                                    // moving average
};
TPKernel.prototype.lookSamples = function (P) { return Math.max(1, Math.min(this.maxL, Math.round(P.lookahead * this.sr))); };
TPKernel.prototype.latency = function (P) { return TP_M + this.lookSamples(P) - 1 + TP_K; };
TPKernel.prototype.process = function (iL, iR, oL, oR, n, P) {
  var L = this.lookSamples(P);
  if (L !== this.L) { this.setL(L); this.r = 1; }
  var ceil = dbToLin(P.ceiling - TP_MARGIN_DB), clampV = dbToLin(P.ceiling), drive = dbToLin(P.gain), aR = coefT(P.release, this.sr);
  var hL = this.hist[0], hR = this.hist[1], N2 = 2 * TP_M, i, j, p, minGr = 0, delay = TP_M + L - 1 + TP_K, H = this.H, Q = H + 2;
  for (i = 0; i < n; i++) {
    var xl = fin(iL[i]) * drive, xr = fin(iR[i]) * drive;
    // shift the detector histories (newest at the end); centre sample c = hist[M-1], the segment is c .. c+1
    for (j = 0; j < N2 - 1; j++) { hL[j] = hL[j + 1]; hR[j] = hR[j + 1]; }
    hL[N2 - 1] = xl; hR[N2 - 1] = xr;
    // the 4x points of the segment, then a parabola through each local maximum of |y| (refines the 4x grid)
    var seg = Math.max(Math.abs(hL[TP_M - 1]), Math.abs(hR[TP_M - 1]), Math.abs(hL[TP_M]), Math.abs(hR[TP_M]));
    var vl = this.vl, vr = this.vr;
    vl[0] = this.p3[0]; vr[0] = this.p3[1]; vl[1] = hL[TP_M - 1]; vr[1] = hR[TP_M - 1]; vl[5] = hL[TP_M]; vr[5] = hR[TP_M];
    for (p = 0; p < 3; p++) {
      var h = TP_H[p], yl = 0, yr = 0;
      for (j = 0; j < N2; j++) { yl += h[j] * hL[j]; yr += h[j] * hR[j]; }
      vl[p + 2] = yl; vr[p + 2] = yr;
    }
    this.p3[0] = vl[4]; this.p3[1] = vr[4];
    seg = Math.max(seg, vpeak(vl), vpeak(vr));
    var tp = seg > this.prevSeg ? seg : this.prevSeg;   // the peak around sample c: segments (c-1, c) and (c, c+1)
    this.prevSeg = seg;
    var req = tp > ceil ? ceil / tp : 1;
    // sliding minimum of req over the last L + 2 TP_K values (monotone deque)
    var k = this.k++;
    while (this.dqN > 0 && this.dqV[(this.dqH + this.dqN - 1) % Q] >= req) this.dqN--;
    this.dqV[(this.dqH + this.dqN) % Q] = req; this.dqI[(this.dqH + this.dqN) % Q] = k; this.dqN++;
    while (this.dqI[this.dqH] <= k - H) { this.dqH = (this.dqH + 1) % Q; this.dqN--; }
    var hold = this.dqV[this.dqH];
    // release: fall at once, rise with the release time constant (never above the held value)
    this.r = hold < this.r ? hold : hold + aR * (this.r - hold);
    // moving average over L: every value in the window is <= the requirement of each sample within +-TP_K of the one
    // L - 1 + TP_K back, so the mean is too
    this.boxSum += this.r - this.box[this.boxW]; this.box[this.boxW] = this.r; this.boxW = (this.boxW + 1) % L;
    if (this.boxW === 0) { var s = 0; for (j = 0; j < L; j++) s += this.box[j]; this.boxSum = s; }   // no drift
    var g = this.boxSum / L;
    this.aud[0].write(xl); this.aud[1].write(xr);
    var ol = this.aud[0].read(delay) * g, or = this.aud[1].read(delay) * g;
    oL[i] = ol > clampV ? clampV : (ol < -clampV ? -clampV : ol);
    oR[i] = or > clampV ? clampV : (or < -clampV ? -clampV : or);
    var gd = linToDb(g); if (gd < minGr) minGr = gd;
  }
  this.minGr = minGr;
  var bad = !(this.r === this.r && this.boxSum === this.boxSum);
  if (!bad) for (i = 0; i < n; i++) { if (!(Math.abs(oL[i]) < 1e6) || !(Math.abs(oR[i]) < 1e6)) { bad = true; break; } }
  if (bad) { this.reset(); for (i = 0; i < n; i++) { oL[i] = 0; oR[i] = 0; } }
  return !bad;
};

// ------------------------------------------------------------------ reverb shared parts
// pole of a one-pole low-pass (unity at DC) whose magnitude at frequency f is m (0 < m < 1): solves
// (1-p)^2 = m^2 (1 - 2 p cos w + p^2)
function dampPole(f, m, sr) {
  if (!(f < 0.45 * sr) || !(m > 0 && m < 1)) return 0;
  var c = Math.cos(2 * Math.PI * f / sr), G = m * m, A = 1 - G, B = 1 - G * c, disc = B * B - A * A;
  if (A <= 1e-12 || disc < 0) return 0;
  return clampf((B - Math.sqrt(disc)) / A, 0, 0.9999);
}
function loopGain(lenSamples, rt, sr) { return Math.pow(10, -3 * lenSamples / (sr * rt)); }

// ------------------------------------------------------------------ Plate (Dattorro 1997 topology; values from memory, unverified)
var DAT_SR = 29761;
var DAT = {
  inAP: [142, 107, 379, 277],                 // input diffusers: coefficients inDiff1 (first two), inDiff2 (last two)
  inDiff1: 0.75, inDiff2: 0.625, decDiff1: 0.70,
  // tank halves: modulated allpass, delay, (damping, decay), allpass, delay, (decay)
  ap1: [672, 908], d1: [4453, 4217], ap2: [1800, 2656], d2: [3720, 3163],
  excursion: 16,                              // peak excursion of the modulated allpasses (samples at 29761 Hz)
  // output taps [source, index, tap position, sign]; source: d1, ap2, d2 of tank half 0 (left in the figure) or 1
  tapsL: [['d1', 1, 266, 1], ['d1', 1, 2974, 1], ['ap2', 1, 1913, -1], ['d2', 1, 1996, 1], ['d1', 0, 1990, -1], ['ap2', 0, 187, -1], ['d2', 0, 1066, -1]],
  tapsR: [['d1', 0, 353, 1], ['d1', 0, 3627, 1], ['ap2', 0, 1228, -1], ['d2', 0, 2673, 1], ['d1', 1, 2111, -1], ['ap2', 1, 335, -1], ['d2', 1, 121, -1]],
  outGain: 0.6
};
var PLATE_LFO = [0.83, 1.07];                 // Hz, the two modulated allpasses (my choice; the paper's rates are not recalled)
function PlateKernel(sr) {
  this.sr = sr;
  var k = sr / DAT_SR * 2, i;              // room for size up to 2
  this.pre = new Line(Math.ceil(0.25 * sr) + 4);
  this.inAP = []; for (i = 0; i < 4; i++) this.inAP.push(new AP(Math.ceil(DAT.inAP[i] * k) + 4));
  this.ap1 = []; this.d1 = []; this.ap2 = []; this.d2 = [];
  for (i = 0; i < 2; i++) {
    this.ap1.push(new AP(Math.ceil((DAT.ap1[i] + 2 * DAT.excursion) * k) + 8));   // excursion up to size 2 x mod 2 = 4x
    this.d1.push(new Line(Math.ceil(DAT.d1[i] * k) + 4));
    this.ap2.push(new AP(Math.ceil(DAT.ap2[i] * k) + 4));
    this.d2.push(new Line(Math.ceil(DAT.d2[i] * k) + 4));
  }
  this.filt = new OnePole();
  this.reset();
}
PlateKernel.prototype.reset = function () {
  var i; this.pre.reset(); for (i = 0; i < 4; i++) this.inAP[i].line.reset();
  for (i = 0; i < 2; i++) { this.ap1[i].line.reset(); this.d1[i].reset(); this.ap2[i].line.reset(); this.d2[i].reset(); }
  this.lp = [0, 0]; this.fb = [0, 0]; this.phase = [0, 0.25]; this.filt.reset(); this.minGr = 0;
};
PlateKernel.prototype.latency = function () { return 0; };
PlateKernel.prototype.process = function (iL, iR, oL, oR, n, P) {
  var sr = this.sr, sc = sr / DAT_SR * P.size, i, h, t;
  this.filt.set(P.lowCut, P.highCut, sr);
  var preN = Math.min(this.pre.n - 2, Math.round(P.predelay * sr));
  var L = {
    inAP: DAT.inAP.map(function (x) { return Math.max(1, x * sc); }),
    ap1: DAT.ap1.map(function (x) { return x * sc; }), d1: DAT.d1.map(function (x) { return Math.max(1, Math.round(x * sc)); }),
    ap2: DAT.ap2.map(function (x) { return Math.max(1, Math.round(x * sc)); }), d2: DAT.d2.map(function (x) { return Math.max(1, Math.round(x * sc)); })
  };
  var exc = DAT.excursion * sr / DAT_SR * P.size * P.mod;
  // decay: gain per segment from its length, so the tank's RT60 is the decay setting at frequencies below the damping
  var gA = [loopGain(L.ap1[0] + L.d1[0], P.decay, sr), loopGain(L.ap1[1] + L.d1[1], P.decay, sr)];
  var gB = [loopGain(L.ap2[0] + L.d2[0], P.decay, sr), loopGain(L.ap2[1] + L.d2[1], P.decay, sr)];
  var damp = [dampPole(P.damping, gA[0] * gB[0], sr), dampPole(P.damping, gA[1] * gB[1], sr)];
  var dif = P.diffusion, in1 = DAT.inDiff1 * dif, in2 = DAT.inDiff2 * dif, dd1 = -DAT.decDiff1 * (0.5 + 0.5 * dif);
  var dd2 = clampf((gA[0] * gB[0] + gA[1] * gB[1]) / 2 + 0.15, 0.25, 0.5);
  var w = [2 * Math.PI * PLATE_LFO[0] / sr, 2 * Math.PI * PLATE_LFO[1] / sr], mix = P.mix, og = DAT.outGain;
  // output taps for this block: the line each reads, its position and sign (positions scale with size)
  var self = this, tLl = [], tLp = [], tLs = [], tRl = [], tRp = [], tRs = [];
  function prep(taps, ln, ps, sg) {
    for (var q = 0; q < taps.length; q++) {
      var tp = taps[q], src = tp[0], k = tp[1], len = src === 'd1' ? L.d1[k] : (src === 'd2' ? L.d2[k] : L.ap2[k]);
      ln.push(src === 'ap2' ? self.ap2[k].line : self[src][k]); ps.push(Math.min(Math.round(tp[2] * sc), len - 1)); sg.push(tp[3]);
    }
  }
  prep(DAT.tapsL, tLl, tLp, tLs); prep(DAT.tapsR, tRl, tRp, tRs);
  var nT = tLl.length, TWO_PI = 2 * Math.PI;
  for (i = 0; i < n; i++) {
    var xl = fin(iL[i]), xr = fin(iR[i]);
    this.pre.write((xl + xr) * 0.5);
    var x = preN > 0 ? this.pre.read(preN) : (xl + xr) * 0.5;
    x = this.filt.run(x);
    x = this.inAP[0].run(x, in1, L.inAP[0]); x = this.inAP[1].run(x, in1, L.inAP[1]);
    x = this.inAP[2].run(x, in2, L.inAP[2]); x = this.inAP[3].run(x, in2, L.inAP[3]);
    var fb0 = this.fb[1], fb1 = this.fb[0];          // cross-feed: each half takes the other's last output
    for (h = 0; h < 2; h++) {
      var u = x + (h === 0 ? fb0 : fb1);
      var md = L.ap1[h] + exc * Math.sin(this.phase[h]);
      this.phase[h] += w[h]; if (this.phase[h] > TWO_PI) this.phase[h] -= TWO_PI;
      u = this.ap1[h].run(u, dd1, md > 1 ? md : 1);
      this.d1[h].write(u);
      var v = this.d1[h].read(L.d1[h] - 1);
      this.lp[h] = v + damp[h] * (this.lp[h] - v);
      v = this.lp[h] * gA[h];
      v = this.ap2[h].run(v, dd2, L.ap2[h]);
      this.d2[h].write(v);
      this.fb[h] = this.d2[h].read(L.d2[h] - 1) * gB[h];
    }
    var yl = 0, yr = 0;
    for (t = 0; t < nT; t++) { yl += tLs[t] * tLl[t].read(tLp[t]); yr += tRs[t] * tRl[t].read(tRp[t]); }
    yl *= og; yr *= og;
    oL[i] = xl * (1 - mix) + yl * mix; oR[i] = xr * (1 - mix) + yr * mix;
  }
  return this.guard(oL, oR, n);
};
PlateKernel.prototype.guard = function (oL, oR, n) {
  var bad = !(Math.abs(this.fb[0]) < 1e6 && Math.abs(this.fb[1]) < 1e6 && Math.abs(this.lp[0]) < 1e6 && Math.abs(this.lp[1]) < 1e6), i;
  if (!bad) for (i = 0; i < n; i++) { if (!(Math.abs(oL[i]) < 1e6) || !(Math.abs(oR[i]) < 1e6)) { bad = true; break; } }
  if (bad) { this.reset(); for (i = 0; i < n; i++) { oL[i] = 0; oR[i] = 0; } }
  return !bad;
};

// ------------------------------------------------------------------ Room (8-line FDN)
var ROOM = {
  lines: [0.0297, 0.0371, 0.0411, 0.0437, 0.0479, 0.0533, 0.0593, 0.0671],   // s at size 1 (my choice: no common factors at 48 kHz)
  inAP: [0.00477, 0.00359, 0.01273, 0.00931], inC: [0.75, 0.75, 0.625, 0.625],
  modLines: 4, modDepth: 0.0003, modRate: [0.51, 0.73, 0.97, 1.21],              // s and Hz at mod 1
  signL: [1, -1, 1, -1, 1, -1, 1, -1], signR: [1, 1, -1, -1, 1, 1, -1, -1], inSign: [1, 1, 1, 1, -1, -1, -1, -1],
  outGain: 0.35
};
function RoomKernel(sr) {
  this.sr = sr;
  var i;
  this.pre = new Line(Math.ceil(0.25 * sr) + 4);
  this.inAP = []; for (i = 0; i < 4; i++) this.inAP.push(new AP(Math.ceil(ROOM.inAP[i] * 2 * sr) + 4));
  this.lines = []; for (i = 0; i < 8; i++) this.lines.push(new Line(Math.ceil((ROOM.lines[i] * 2 + 4 * ROOM.modDepth) * sr) + 8));
  this.filt = new OnePole();
  this.y = new Float64Array(8); this.lp = new Float64Array(8);
  this.reset();
}
RoomKernel.prototype.reset = function () {
  var i; this.pre.reset(); for (i = 0; i < 4; i++) this.inAP[i].line.reset(); for (i = 0; i < 8; i++) this.lines[i].reset();
  this.y.fill(0); this.lp.fill(0); this.filt.reset(); this.phase = [0, 1.3, 2.6, 3.9]; this.minGr = 0;
};
RoomKernel.prototype.latency = function () { return 0; };
RoomKernel.prototype.process = function (iL, iR, oL, oR, n, P) {
  var sr = this.sr, i, j, y = this.y, lp = this.lp;
  this.filt.set(P.lowCut, P.highCut, sr);
  var preN = Math.min(this.pre.n - 2, Math.round(P.predelay * sr));
  var len = [], g = [], pole = [], apL = [], apC = [];
  for (j = 0; j < 8; j++) {
    len.push(Math.max(2, ROOM.lines[j] * P.size * sr));
    g.push(loopGain(len[j], P.decay, sr));
    pole.push(dampPole(P.damping, g[j], sr));     // RT halves at the damping frequency: |H(f)| = g there, so g^2 per pass
  }
  for (j = 0; j < 4; j++) { apL.push(Math.max(1, ROOM.inAP[j] * P.size * sr)); apC.push(ROOM.inC[j] * P.diffusion); }
  var mdep = ROOM.modDepth * sr * P.mod, wv = ROOM.modRate.map(function (f) { return 2 * Math.PI * f / sr; }), mix = P.mix, og = ROOM.outGain;
  var s8 = 1 / Math.sqrt(8), sL = ROOM.signL, sR = ROOM.signR, inS = ROOM.inSign;
  for (i = 0; i < n; i++) {
    var xl = fin(iL[i]), xr = fin(iR[i]);
    this.pre.write((xl + xr) * 0.5);
    var x = preN > 0 ? this.pre.read(preN) : (xl + xr) * 0.5;
    x = this.filt.run(x);
    for (j = 0; j < 4; j++) x = this.inAP[j].run(x, apC[j], apL[j]);
    // read every line (four of them modulated), absorb
    for (j = 0; j < 8; j++) {
      var d = len[j] - 1;
      if (j < ROOM.modLines && mdep > 0) { d += mdep * (1 + Math.sin(this.phase[j])); this.phase[j] += wv[j]; if (this.phase[j] > 6.283185307179586) this.phase[j] -= 6.283185307179586; }
      var v = j < ROOM.modLines ? this.lines[j].readFrac(d) : this.lines[j].read(Math.round(d));
      v *= g[j];
      lp[j] = v + pole[j] * (lp[j] - v);
      y[j] = lp[j];
    }
    var yl = 0, yr = 0;
    for (j = 0; j < 8; j++) { yl += sL[j] * y[j]; yr += sR[j] * y[j]; }
    // Hadamard 8 (fast Walsh-Hadamard, orthonormal)
    var a0 = y[0] + y[1], a1 = y[0] - y[1], a2 = y[2] + y[3], a3 = y[2] - y[3], a4 = y[4] + y[5], a5 = y[4] - y[5], a6 = y[6] + y[7], a7 = y[6] - y[7];
    var b0 = a0 + a2, b1 = a1 + a3, b2 = a0 - a2, b3 = a1 - a3, b4 = a4 + a6, b5 = a5 + a7, b6 = a4 - a6, b7 = a5 - a7;
    var xi = x * 0.5, ln = this.lines;
    ln[0].write((b0 + b4) * s8 + inS[0] * xi); ln[1].write((b1 + b5) * s8 + inS[1] * xi); ln[2].write((b2 + b6) * s8 + inS[2] * xi); ln[3].write((b3 + b7) * s8 + inS[3] * xi);
    ln[4].write((b0 - b4) * s8 + inS[4] * xi); ln[5].write((b1 - b5) * s8 + inS[5] * xi); ln[6].write((b2 - b6) * s8 + inS[6] * xi); ln[7].write((b3 - b7) * s8 + inS[7] * xi);
    yl *= og; yr *= og;
    oL[i] = xl * (1 - mix) + yl * mix; oR[i] = xr * (1 - mix) + yr * mix;
  }
  var bad = false;
  for (j = 0; j < 8; j++) if (!(Math.abs(lp[j]) < 1e6)) bad = true;
  if (!bad) for (i = 0; i < n; i++) { if (!(Math.abs(oL[i]) < 1e6) || !(Math.abs(oR[i]) < 1e6)) { bad = true; break; } }
  if (bad) { this.reset(); for (i = 0; i < n; i++) { oL[i] = 0; oR[i] = 0; } }
  return !bad;
};

// ------------------------------------------------------------------ Band width kernel (bandwidth; ruling 19, R1's section 11.3)
// Width and decorrelation in three bands, split at xLow and xHigh by Linkwitz-Riley 4th-order crossovers. Everything the unit
// changes is in the side (L-R)/2; the mid (L+R)/2 only passes the crossovers' all-pass, so the mono sum keeps its magnitude
// at every setting:
//   side bands: low = LR4 low-pass at xLow then the all-pass of xHigh; mid = LR4 high-pass at xLow then low-pass at xHigh;
//     high = the same high-pass then LR4 high-pass at xHigh. The three sum to AP(S), AP = the all-pass of xLow times that of
//     xHigh (second order each, Q 1/sqrt 2), and the mid goes through the same AP. So at the defaults the output is AP(input):
//     the magnitude is flat, L and R get the same phase (the correlation of any input is unchanged), a mono input stays mono,
//     but it is not the input sample for sample: the phase turns near the crossovers (ruling 1, option two). A subtractive
//     split (low = LP(S), rest = S - low) would give a true null, but its bands are not bands: with xHigh at 3 kHz its high
//     band is at -0.6 dB at 1 kHz and falls 6 dB an octave below that, so a band's width would move the others.
//   decorrelation: LR8 bands of the mid (after the AP), each times sqrt(amount), summed, through one all-pass chain (BW_AP:
//     second-order sections spread over the audio band), added to the side. For a band of a centred source, amount a gives an
//     L/R correlation of (1 - a) / (1 + a): 0.5 gives 1/3, 1 gives 0. In the side only, it adds no comb and no level in mono;
//     the stereo level of that band rises by 10 log10(1 + a) dB (+3.01 dB at 1). LR8 (48 dB an octave) keeps a band's
//     decorrelation in its band; with LR4 a third of the mid band's reached 3-10 kHz.
//   monoBelow: a Butterworth high-pass on the side (off at 0), as the widener's.
// Meters: rho[low, mid, high] = the L/R correlation of the OUTPUT in each LR8 band over the last 300 ms (null while silent).
// Latency 0 (the crossovers are IIR; the all-pass delays the low end by its group delay, as any IIR crossover does).
// Widths and amounts glide linearly over each 128-frame block; a crossover change steps the coefficients.
function BQ() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.x1 = 0; this.x2 = 0; this.y1 = 0; this.y2 = 0; }
BQ.prototype.set = function (type, f, q, sr) {
  var w = 2 * Math.PI * Math.min(f, 0.45 * sr) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  if (type === 'lp') { this.b0 = (1 - c) / 2 / a0; this.b1 = (1 - c) / a0; this.b2 = this.b0; }
  else if (type === 'hp') { this.b0 = (1 + c) / 2 / a0; this.b1 = -(1 + c) / a0; this.b2 = this.b0; }
  else { this.b0 = (1 - al) / a0; this.b1 = -2 * c / a0; this.b2 = 1; }            // all-pass: b2 = a0 / a0
  this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
};
BQ.prototype.run = function (x) {
  var y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
  this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
  return y;
};
BQ.prototype.reset = function () { this.x1 = this.x2 = this.y1 = this.y2 = 0; };
// Linkwitz-Riley 4th order: two Butterworth biquads (Q 1/sqrt 2) in series
function LR4() { this.a = new BQ(); this.b = new BQ(); }
LR4.prototype.set = function (type, f, sr) { this.a.set(type, f, Math.SQRT1_2, sr); this.b.set(type, f, Math.SQRT1_2, sr); };
LR4.prototype.run = function (x) { return this.b.run(this.a.run(x)); };
LR4.prototype.reset = function () { this.a.reset(); this.b.reset(); };
// Linkwitz-Riley 8th order: a 4th-order Butterworth (biquads at Q 0.5412 and 1.3066) twice
var BW4_Q = [0.5411961001461969, 1.3065629648763766];
function LR8() { this.s = [new BQ(), new BQ(), new BQ(), new BQ()]; }
LR8.prototype.set = function (type, f, sr) { for (var i = 0; i < 4; i++) this.s[i].set(type, f, BW4_Q[i & 1], sr); };
LR8.prototype.run = function (x) { var s = this.s; return s[3].run(s[2].run(s[1].run(s[0].run(x)))); };
LR8.prototype.reset = function () { for (var i = 0; i < 4; i++) this.s[i].reset(); };
// LR8 bands of one signal: [low, mid, high]
function Bands3() { this.lo = new LR8(); this.mh = new LR8(); this.ml = new LR8(); this.hi = new LR8(); this.out = [0, 0, 0]; }
Bands3.prototype.set = function (xl, xh, sr) { this.lo.set('lp', xl, sr); this.mh.set('hp', xl, sr); this.ml.set('lp', xh, sr); this.hi.set('hp', xh, sr); };
Bands3.prototype.run = function (x) { var o = this.out; o[0] = this.lo.run(x); o[1] = this.ml.run(this.mh.run(x)); o[2] = this.hi.run(x); return o; };
Bands3.prototype.reset = function () { this.lo.reset(); this.mh.reset(); this.ml.reset(); this.hi.reset(); };
// the decorrelating all-pass chain: second-order sections at log-spaced frequencies, so the phase turns through a full
// circle many times across each band and the copy's correlation with the mid averages near 0 within a band
var BW_AP = { n: 24, f0: 40, f1: 16000, q: 0.6 };
var BW_METER = 0.3;            // seconds of the rho meters' window
var BW_TAIL = 0.5;             // seconds the decorrelation chain keeps running after every amount reached 0
function BandKernel(sr) {
  this.sr = sr;
  this.lpL = new LR4(); this.hpL = new LR4(); this.lpH = new LR4(); this.hpH = new LR4(); this.apHs = new BQ();
  this.apLm = new BQ(); this.apHm = new BQ();
  this.mb = new Bands3(); this.ob = new Bands3();
  this.ap = []; for (var i = 0; i < BW_AP.n; i++) this.ap.push(new BQ());
  this.hp = new HP2();
  this.xl = -1; this.xh = -1;
  this.blocks = Math.max(1, Math.round(BW_METER * sr / 128));
  this.acc = new Float64Array(this.blocks * 9);
  this.reset();
}
BandKernel.prototype.reset = function () {
  this.lpL.reset(); this.hpL.reset(); this.lpH.reset(); this.hpH.reset(); this.apHs.reset(); this.apLm.reset(); this.apHm.reset();
  this.mb.reset(); this.ob.reset(); this.hp.reset();
  for (var i = 0; i < this.ap.length; i++) this.ap[i].reset();
  this.w = null; this.g = null; this.acc.fill(0); this.slot = 0; this.tail = 0; this.minGr = 0;
  this.rho = [null, null, null];
};
BandKernel.prototype.latency = function () { return 0; };
BandKernel.prototype.setX = function (xl, xh) {
  var sr = this.sr, i;
  if (xl === this.xl && xh === this.xh) return;
  this.xl = xl; this.xh = xh;
  this.lpL.set('lp', xl, sr); this.hpL.set('hp', xl, sr); this.lpH.set('lp', xh, sr); this.hpH.set('hp', xh, sr);
  this.apHs.set('ap', xh, Math.SQRT1_2, sr); this.apLm.set('ap', xl, Math.SQRT1_2, sr); this.apHm.set('ap', xh, Math.SQRT1_2, sr);
  this.mb.set(xl, xh, sr); this.ob.set(xl, xh, sr);
  if (!this.apSet) {
    this.apSet = true;
    for (i = 0; i < BW_AP.n; i++) this.ap[i].set('ap', BW_AP.f0 * Math.pow(BW_AP.f1 / BW_AP.f0, (i + 0.5) / BW_AP.n), BW_AP.q, sr);
  }
};
BandKernel.prototype.process = function (iL, iR, oL, oR, n, P) {
  var i, j, b, sr = this.sr;
  this.setX(P.xLow, Math.max(P.xHigh, P.xLow * 1.25));
  this.hp.set(P.monoBelow, sr);
  var w1 = [P.lowWidth, P.midWidth, P.highWidth], g1 = [Math.sqrt(P.lowDecor), Math.sqrt(P.midDecor), Math.sqrt(P.highDecor)];
  var w0 = this.w || w1, g0 = this.g || g1;
  this.w = w1; this.g = g1;
  var anyG = g0[0] > 0 || g0[1] > 0 || g0[2] > 0 || g1[0] > 0 || g1[1] > 0 || g1[2] > 0;
  if (anyG) this.tail = Math.ceil(BW_TAIL * sr / n);
  var runAp = anyG || this.tail > 0;
  var ap = this.ap, na = ap.length, acc = this.acc, base = this.slot * 9;
  for (i = 0; i < n; i++) {
    var u = (i + 1) / n, xl = fin(iL[i]), xr = fin(iR[i]);
    var M = this.apHm.run(this.apLm.run((xl + xr) * 0.5)), S = (xl - xr) * 0.5;
    var lo = this.apHs.run(this.lpL.run(S)), rest = this.hpL.run(S), mi = this.lpH.run(rest), hi = this.hpH.run(rest);
    var so = (w0[0] + (w1[0] - w0[0]) * u) * lo + (w0[1] + (w1[1] - w0[1]) * u) * mi + (w0[2] + (w1[2] - w0[2]) * u) * hi;
    var mb = this.mb.run(M);
    if (runAp) {
      var d = (g0[0] + (g1[0] - g0[0]) * u) * mb[0] + (g0[1] + (g1[1] - g0[1]) * u) * mb[1] + (g0[2] + (g1[2] - g0[2]) * u) * mb[2];
      for (j = 0; j < na; j++) d = ap[j].run(d);
      so += d;
    }
    so = this.hp.run(so);
    oL[i] = M + so; oR[i] = M - so;
    var ob = this.ob.run(so);
    for (b = 0; b < 3; b++) { var mm = mb[b], ss = ob[b]; acc[base + b * 3] += mm * mm; acc[base + b * 3 + 1] += ss * ss; acc[base + b * 3 + 2] += mm * ss; }
  }
  var bad = !(Math.abs(this.hpH.b.y1) < 1e6) || !(Math.abs(this.ob.hi.s[3].y1) < 1e6) || !(Math.abs(ap[na - 1].y1) < 1e6) || !(Math.abs(this.mb.lo.s[3].y1) < 1e6);
  if (!bad) for (i = 0; i < n; i++) { if (!(Math.abs(oL[i]) < 1e6) || !(Math.abs(oR[i]) < 1e6)) { bad = true; break; } }
  if (bad) { this.reset(); for (i = 0; i < n; i++) { oL[i] = 0; oR[i] = 0; } return false; }
  // the chain's tail has rung out: stop running it (its state is cleared, so the next use starts clean)
  if (!anyG && this.tail > 0 && --this.tail === 0) for (j = 0; j < na; j++) ap[j].reset();
  // the meters: sums of mid^2, side^2 and mid x side per band over the last `blocks` blocks
  this.slot = (this.slot + 1) % this.blocks;
  var tot = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (j = 0; j < this.blocks; j++) for (b = 0; b < 9; b++) tot[b] += acc[j * 9 + b];
  for (b = 0; b < 9; b++) acc[this.slot * 9 + b] = 0;
  for (b = 0; b < 3; b++) {
    var MM = tot[b * 3], SS = tot[b * 3 + 1], MS = tot[b * 3 + 2];
    var den = (MM + SS) * (MM + SS) - 4 * MS * MS;          // E[L^2] E[R^2], with L = M + S, R = M - S
    this.rho[b] = (MM + SS > 1e-12 && den > 0) ? clampf((MM - SS) / Math.sqrt(den), -1, 1) : null;
  }
  return true;
};

var KERNELS = { comp: CompKernel, truepeak: TPKernel, plate: PlateKernel, room: RoomKernel, bandwidth: BandKernel };

// ------------------------------------------------------------------ AudioWorklet wrappers
if (typeof registerProcessor === 'function' && typeof AudioWorkletProcessor === 'function') {
  var ZERO = new Float32Array(128), MONO_SCALE = Math.SQRT1_2;
  var makeProcessor = function (type) {
    var desc = PARAMS[type].map(function (r) { return { name: r[0], minValue: r[1], maxValue: r[2], defaultValue: r[3], automationRate: 'k-rate' }; });
    return class extends AudioWorkletProcessor {
      static get parameterDescriptors() { return desc; }
      constructor(options) {
        super(options);
        var self = this;
        this.kernel = new KERNELS[type](sampleRate);
        this.alive = true; this.count = 0; this.minGr = 0; this.P = {}; this.spareR = new Float32Array(128);
        this.port.onmessage = function (e) {
          var d = e && e.data;
          if (d === 'stop' || (d && d.type === 'stop')) self.alive = false;
          else if (d && d.type === 'reset') self.kernel.reset();
        };
      }
      process(inputs, outputs, params) {
        var out = outputs[0], n = out && out[0] ? out[0].length : 128, k, i, raw = this.P;
        if (!out || !out[0]) return this.alive;
        for (k in params) if (Object.prototype.hasOwnProperty.call(params, k)) raw[k] = params[k][0];
        var P = readParams(type, raw);
        var inp = inputs[0] || [], iL = inp[0] || ZERO, iR = inp[1] || iL;
        if (iL.length < n) iL = ZERO;
        if (iR.length < n) iR = iL;
        if (this.spareR.length < n) this.spareR = new Float32Array(n);
        var oL = out[0], oR = out[1] || this.spareR;
        if (type === 'comp') {
          var key = inputs[1] || [], kL = key[0] || null, kR = key[1] || null;
          this.kernel.process(iL, iR, kL, kR, oL, oR, n, P);
        } else this.kernel.process(iL, iR, oL, oR, n, P);
        // a mono main input (the node's channelCountMode is clamped-max, so a mono source arrives as one channel): the
        // output is two channels, so it is scaled by 1/sqrt(2). The channel's StereoPanner applies its equal-power law
        // (-3.01 dB at centre) to a mono input only; with this, a mono track has the same level at centre with or
        // without the unit (ruling 13). Off centre, the panner then follows its stereo balance law.
        if (inp.length === 1) for (i = 0; i < n; i++) { oL[i] *= MONO_SCALE; oR[i] *= MONO_SCALE; }
        for (i = 2; i < out.length; i++) out[i].set(oL);
        if (this.kernel.minGr < this.minGr) this.minGr = this.kernel.minGr;
        if (++this.count >= 8) {
          var msg = { type: 'meter', gr: this.minGr, latency: this.kernel.latency(P) };
          if (this.kernel.rho) msg.rho = this.kernel.rho.slice();          // bandwidth: the L/R correlation per band
          this.port.postMessage(msg);
          this.count = 0; this.minGr = 0;
        }
        return this.alive;
      }
    };
  };
  registerProcessor('rc-fx-comp', makeProcessor('comp'));
  registerProcessor('rc-fx-truepeak', makeProcessor('truepeak'));
  registerProcessor('rc-fx-plate', makeProcessor('plate'));
  registerProcessor('rc-fx-room', makeProcessor('room'));
  registerProcessor('rc-fx-bandwidth', makeProcessor('bandwidth'));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { PARAMS: PARAMS, defaults: defaults, readParams: readParams, KERNELS: KERNELS, gainComputer: gainComputer,
    dampPole: dampPole, TP_H: TP_H, TP_M: TP_M, DAT: DAT, ROOM: ROOM, dbToLin: dbToLin, linToDb: linToDb };
}
