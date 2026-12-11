/* ReCut analysis - drumsteps.js (M1, Import team, Studio Crew)
 * Global `Analysis.drumSteps`: a drum stem (or a drum loop) to steps per piece, on a grid.
 *
 *   Analysis.drumSteps.read(buffer, grid, o) -> {pieces: {kick, snare, chh, ohh, tom, cym, other: cells}, bars, lead, offset, hits, stats}
 *     grid: {bpm, offset, swing} (Analysis.grid.read, or known); cells: bars*16 entries, null or {vel}; vel 0.1..1
 *     hits: [{step, t, piece, vel, why}] one per piece and step, for display and for checks
 *     o: {bars, fromBarOne (cells start at the grid's bar 1; o.bars then counts from bar 1), minAct, features}
 *   Analysis.drumSteps.bandTracks(r) -> {kick, snare, hats}: cells for the three tracks an import builds from a drums stem
 *   Analysis.drumSteps.PIECES: the piece names; Analysis.drumSteps.VOICES: the RC-909 / RC-808 voice for each piece
 *
 * Method: each sixteenth of the grid is looked at around its time (swing included). Its attack spectrum (the rise in
 * 24 log-spaced bands, 30 Hz to 11 kHz) is split by a small NMF into five templates started from kick, tom, snare, hat and
 * other shapes (the templates adapt for 10 iterations, then hold); a template is named by the shape it started from, and a
 * piece sounds on a step where its template carries enough of that step's attack. Hats are split into closed and open by
 * their decay above 6 kHz (two groups found in the stem itself); a short bright hit with a fast rise can be a cymbal.
 * Several pieces can sound on one step. Rules added on 10 December 2026 for real separated stems: bands under 150 Hz
 * take their attack peak over 70 ms (a kick's sub builds after the click); the hat template holds nothing under 1.5 kHz;
 * a low template that sounds on the step(s) right after another is that sound's tail (and when it is the kick template,
 * the sound it follows is the kick); a swell under 90 Hz with no real rise above it on the step after a kick is not a
 * kick (its sub growing, or a sub-bass note bleeding into the drums stem); on a kick step a hat that falls 1.5 times
 * faster than the fastest hats elsewhere is the kick's click, and a weak snare must stand out from the kick's own;
 * a clap on some of the kicks is not merged into the kick. A template sounds on a step at 0.15 of its largest
 * activation (o.minAct), the hat template at 0.07 (o.minActHat; since 11 December 2026: quiet hats beside loud ones,
 * which the common floor missed; at 0.07 for every template the snare gains false hits under reverb). Rules of
 * 11 December 2026: a clap or snare covered by a kick's click is read from the noise it leaves after the click
 * (stats.lateNoise, stats.lateSnares); a tom where the snare template sounds too is the body of a snare with little
 * noise (stats.snareBodies); a snare on the sixteenth after a snare, under half of it, is its ring (stats.snareTails).
 * A closed hat on the same step as an open hat or a cymbal is not read apart from it, and a closed hat under a
 * kick's click can be dropped with the click. On a shuffled grid (swing near 1) a sixteenth's window and its long
 * low-band window stop short of the next step, and the sound a tail follows must carry a quarter of its own step.
 * A snare of white noise reads as a snare and an open hat (above 5 kHz it is one). On HT-Demucs stems of the app's
 * kits (truth known) the open/closed split and the toms are poor (F 0.39 and 0.28): use bandTracks' single hats row. No trained model: measured on the app's own 808, 909 and synth kits (tools/transcribe-score.js)
 * and on synthetic cases in tools/transcribe-check.js; simultaneous open and closed hats still read as open.
 * A bar 1 more than a 16th after the start is read from whole bars earlier: lead (bars) and offset say where cells start.
 * Requires Analysis.grid (grid.js).
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var A = root.Analysis = root.Analysis || {};
  var PIECES = ['kick', 'snare', 'chh', 'ohh', 'tom', 'cym', 'other'];
  var VOICES = { tr909: { kick: 'bd909', snare: 'sd909', chh: 'ch909', ohh: 'oh909', tom: 'lt909', cym: 'cr909', other: 'rs909' },
                 tr808: { kick: 'bd808', snare: 'sd808', chh: 'ch808', ohh: 'oh808', tom: 'mt808', cym: 'cy808', other: 'cb808' } };
  var EDGES = [30, 90, 250, 1200, 4000, 8000, 11000];
  var SUB = 0, LOW = 1, MID = 2, HMID = 3, HI = 4, AIR = 5;
  var NB = 24, LOG_EDGES = []; (function () { for (var i = 0; i <= NB; i++) LOG_EDGES.push(30 * Math.pow(11000 / 30, i / NB)); })();

  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function db(x) { return 10 * Math.log(1e-12 + x) / Math.LN10; }

  // 4th-order Butterworth high-pass at 6 kHz (two RBJ biquads)
  function hp6k(x, sr) {
    var y = x, qs = [0.5412, 1.3066];
    qs.forEach(function (q) {
      var w = 2 * Math.PI * Math.min(6000, 0.45 * sr) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
      var b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, b2 = (1 + c) / 2 / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0, out = new Float32Array(y.length), x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (var i = 0; i < y.length; i++) { var v = b0 * y[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = y[i]; y2 = y1; y1 = v; out[i] = v; }
      y = out;
    });
    return y;
  }
  // bands under LOWHZ take their attack peak over a longer window (a kick's sub builds for tens of ms after the click)
  var LOWHZ = 150, LOWWIN = 0.07;
  function read(b, g, o) {
    o = o || {};
    var G = A.grid;
    if (!G) throw new Error('Analysis.drumSteps: Analysis.grid (grid.js) is not loaded');
    if (!g || !(g.bpm > 0) || g.offset == null) throw new Error('Analysis.drumSteps: a grid {bpm, offset} is needed');
    // a bar 1 read after the start of the file would drop the hits before it: start whole bars earlier (lead)
    var barSec = 240 / g.bpm, lead = g.offset > barSec / 16 ? Math.ceil((g.offset - barSec / 16) / barSec) : 0;
    g = { bpm: g.bpm, offset: g.offset - lead * barSec, swing: g.swing || 0 };
    var m = G.input(b), F = G.frames(m, { N: 1024, hop: 128, edges: EDGES.concat([]) }), B = F.bands, sd = 15 / g.bpm, nb = B.length, j, k;
    var F2 = G.frames(m, { N: 1024, hop: 128, edges: LOG_EDGES }), LB = F2.bands;
    // the top band's power envelope (above 6 kHz, 3 ms mean), at about 11 kHz, for the decay of hats
    var esr = m.sr, hpx = hp6k(m.x, m.sr), hpE = new Float32Array(hpx.length), W3 = Math.max(1, Math.round(0.003 * esr)), acc = 0, qq;
    for (qq = 0; qq < hpx.length; qq++) { acc += hpx[qq] * hpx[qq]; if (qq >= W3) acc -= hpx[qq - W3] * hpx[qq - W3]; hpE[qq] = Math.max(0, acc / W3); }
    var bars = o.bars > 0 ? (o.bars | 0) + (o.fromBarOne ? lead : 0) : Math.max(1, Math.ceil((m.duration - g.offset) / (16 * sd) - 0.3)), n = bars * 16;
    function mean(arr, t, a, c) { var i0 = Math.max(0, Math.round((t + a) / F.dt)), i1 = Math.min(F.n - 1, Math.round((t + c) / F.dt)), s = 0, q = 0; for (var i = i0; i <= i1; i++) { s += arr[i]; q++; } return q ? s / q : 0; }
    function peak(arr, t, a, c) { var i0 = Math.max(0, Math.round((t + a) / F.dt)), i1 = Math.min(F.n - 1, Math.round((t + c) / F.dt)), p = 0; for (var i = i0; i <= i1; i++) if (arr[i] > p) p = arr[i]; return p; }
    var bmax = []; for (j = 0; j < nb; j++) { var mx = 0; for (k = 0; k < F.n; k++) if (B[j][k] > mx) mx = B[j][k]; bmax.push(mx); }
    var win = Math.min(0.045, 0.45 * sd), cells = {}, hits = [], stats = { steps: 0, onsetSteps: 0 };
    PIECES.forEach(function (p) { cells[p] = []; for (k = 0; k < n; k++) cells[p].push(null); });
    var feats = [];
    for (k = 0; k < n; k++) {
      var t = G.cellTime({ bpm: g.bpm, offset: g.offset, swing: g.swing || 0 }, k);
      if (t + 0.02 > m.duration) break;
      // the frame of the largest broadband rise within +-0.3 of a sixteenth is the hit's time
      // (on a swung grid the late side stops 0.45 of a sixteenth before the next step's place, so that a shuffled
      // sixteenth's window does not reach the rise of the beat after it; on a straight grid that is past +-0.3 anyway)
      var best = t, bestR = -1, tt, tHi = Math.max(t + 0.05 * sd, Math.min(t + 0.3 * sd, G.cellTime({ bpm: g.bpm, offset: g.offset, swing: g.swing || 0 }, k + 1) - 0.45 * sd));
      for (tt = t - 0.3 * sd; tt <= tHi; tt += F.dt) {
        var r = 0; for (j = 0; j < nb; j++) r += Math.max(0, db(mean(B[j], tt, 0, 0.012)) - db(mean(B[j], tt, -0.03, -0.008)));
        if (r > bestR) { bestR = r; best = tt; }
      }
      // the long window of the low bands must not reach the next step's kick: on a shuffled sixteenth (the next step's
      // place nearer than 0.8 of a sixteenth) it stops 30 ms before that place
      var gapN = G.cellTime({ bpm: g.bpm, offset: g.offset, swing: g.swing || 0 }, k + 1) - t, lowWin = Math.min(LOWWIN, 0.6 * sd);
      if (gapN < 0.8 * sd) lowWin = Math.min(lowWin, Math.max(0.02, t + gapN - best - 0.03));
      var f = { k: k, t: best, rise: [], lev: [], ring: [], tail: [], spec: [], flux: bestR };
      for (j = 0; j < NB; j++) {
        var lowB = LOG_EDGES[j + 1] <= LOWHZ, pa = peak(LB[j], best, 0, lowB ? lowWin : Math.min(0.03, 0.4 * sd)), pb = mean(LB[j], best, -win, -0.01);
        f.spec.push(Math.sqrt(Math.max(0, pa - pb)));
      }
      for (j = 0; j < nb; j++) {
        var after = peak(B[j], best, 0, Math.min(0.03, 0.4 * sd)), before = mean(B[j], best, -win, -0.01);
        f.rise.push(db(after) - db(before));
        f.lev.push(db(after) - db(bmax[j]));
        f.ring.push(db(mean(B[j], best, 0.09, 0.14)) - db(after));          // level 90-140 ms after, re the peak
        f.tail.push(db(mean(B[j], best, 0.3, 0.45)) - db(after));          // 300-450 ms after
      }
      // decay of the top bands until just before the next sixteenth (dB per second, positive = falling): 5 ms after
      // the peak against the last 15 ms of the window, so the next hit does not count
      var wEnd = Math.min(0.8 * sd, 0.12), i0 = Math.max(0, Math.round((best - 0.02) * esr)), pk = 0, q2, iPk = i0;
      for (q2 = i0; q2 < Math.min(hpE.length, i0 + Math.round(0.06 * esr)); q2++) if (hpE[q2] > pk) { pk = hpE[q2]; iPk = q2; }
      i0 = iPk; wEnd = Math.min(wEnd, Math.max(0.03, G.cellTime({ bpm: g.bpm, offset: g.offset, swing: g.swing || 0 }, k + 1) - iPk / esr - 0.006));
      var eEnd = 0, nE = 0; for (q2 = i0 + Math.round((wEnd - 0.012) * esr); q2 < Math.min(hpE.length, i0 + Math.round(wEnd * esr)); q2++) { eEnd += hpE[q2]; nE++; }
      f.decay = (db(pk) - db(nE ? eEnd / nE : 0)) / (wEnd - 0.006);
      f.hatRise = Math.max(f.rise[HI], f.rise[AIR]);
      // noise that outlasts the attack: the level of 4 to 11 kHz from 60 ms after the hit's rise until just before the next
      // sixteenth (95 ms at most), re its own peak in the first 30 ms; null when a sixteenth is too short for the window
      var lEnd = Math.min(0.095, G.cellTime({ bpm: g.bpm, offset: g.offset, swing: g.swing || 0 }, k + 1) - best - 0.024);   // clear of the next step's rise
      var lateP = lEnd - 0.06 >= 0.012 ? mean(B[HI], best, 0.06, lEnd) + mean(B[AIR], best, 0.06, lEnd) : null;
      f.late = lateP == null ? null : db(lateP) - db(peak(B[HI], best, 0, Math.min(0.03, 0.4 * sd)) + peak(B[AIR], best, 0, Math.min(0.03, 0.4 * sd)));
      f.lateAbs = lateP == null ? null : db(lateP) - db(bmax[HI] + bmax[AIR]);                    // re the loudest the stem gets up there
      feats.push(f);
    }
    stats.steps = feats.length;
    // ---- decomposition: each step's rise spectrum (24 log bands, magnitude) = sum of a few templates times activations
    // (non-negative matrix factorisation, multiplicative updates, Euclidean). The templates start as five prototypes
    // (kick, tom, snare or clap, hat, bell) and adapt to the stem; each is named afterwards by where its energy sits.
    var R = feats.map(function (f) { return f.spec; }), nB = NB, K = 5, W = [], H = [], it, c, bb;
    var fcs = []; for (bb = 0; bb < nB; bb++) fcs.push(Math.sqrt(LOG_EDGES[bb] * LOG_EDGES[bb + 1]));
    function gauss(f, c0, w) { var u = Math.log(f / c0) / Math.LN2 / w; return Math.exp(-0.5 * u * u); }
    var PROTO = [function (f) { return gauss(f, 80, 1.2) + 0.1 * gauss(f, 3000, 1); }, function (f) { return gauss(f, 180, 0.6); },
                 function (f) { return 0.6 * gauss(f, 220, 0.6) + gauss(f, 2500, 1.3); }, function (f) { return gauss(f, 9000, 0.8); }, function (f) { return gauss(f, 700, 0.4); }];
    for (c = 0; c < K; c++) { W.push([]); for (bb = 0; bb < nB; bb++) W[c].push(c === 3 && fcs[bb] < 1500 ? 1e-6 : PROTO[c](fcs[bb]) + 1e-3); }
    var scale = 0; R.forEach(function (r) { r.forEach(function (v) { if (v > scale) scale = v; }); }); scale = scale || 1;
    R = R.map(function (r) { return r.map(function (v) { return v / scale; }); });
    for (k = 0; k < R.length; k++) { H.push([]); for (c = 0; c < K; c++) H[k].push(0.1); }
    function recon(kk, bq) { var v = 0; for (var cc = 0; cc < K; cc++) v += H[kk][cc] * W[cc][bq]; return v + 1e-12; }
    for (it = 0; it < (o.iterations || 150); it++) {
      for (k = 0; k < R.length; k++) for (c = 0; c < K; c++) {
        var num = 0, den = 0; for (bb = 0; bb < nB; bb++) { num += W[c][bb] * R[k][bb]; den += W[c][bb] * recon(k, bb); }
        H[k][c] *= num / (den + 1e-12);
      }
      if (it < (o.adapt == null ? 10 : o.adapt)) for (c = 0; c < K; c++) {
        for (bb = 0; bb < nB; bb++) { var nu = 0, de = 0; for (k = 0; k < R.length; k++) { nu += H[k][c] * R[k][bb]; de += H[k][c] * recon(k, bb); } W[c][bb] *= nu / (de + 1e-12); }
        if (c === 3) for (bb = 0; bb < nB; bb++) if (fcs[bb] < 1500) W[c][bb] = 1e-6;   // the hat template stays a hat: nothing under 1.5 kHz
        var nm = 0; for (bb = 0; bb < nB; bb++) nm += W[c][bb]; nm = nm || 1;
        for (bb = 0; bb < nB; bb++) W[c][bb] /= nm; for (k = 0; k < R.length; k++) H[k][c] *= nm;
      }
    }
    // name each template by the share of its energy below 120 Hz, 120-450, 450-1500, 1.5-5 kHz and above 5 kHz
    var names = W.map(function (w) {
      var sh = [0, 0, 0, 0, 0], tot = 0;
      for (bb = 0; bb < nB; bb++) { var fc = fcs[bb], e = w[bb], z = fc < 120 ? 0 : fc < 450 ? 1 : fc < 1500 ? 2 : fc < 5000 ? 3 : 4; sh[z] += e; tot += e; }
      sh = sh.map(function (v) { return v / (tot || 1); });
      var nm2 = o.nameByShape ? null : ['kick', 'tom', 'snare', 'hat', 'other'][W.indexOf(w)];
      if (!nm2) nm2 = sh[0] >= 0.4 ? 'kick' : sh[4] >= 0.5 ? 'hat' : (sh[3] + sh[4] >= 0.3 && sh[1] + sh[2] >= 0.15) ? 'snare' : sh[1] >= 0.4 ? 'tom' : sh[2] >= 0.35 ? 'other' : (sh[3] + sh[4] > 0.5 ? 'snare' : 'tom');
      return { name: nm2, shares: sh.map(function (v) { return Math.round(v * 100) / 100; }) };
    });
    stats.templates = names;
    var cmax = []; for (c = 0; c < K; c++) { var mxh = 0; for (k = 0; k < R.length; k++) { var e2 = H[k][c]; if (e2 > mxh) mxh = e2; } cmax.push(mxh); }
    // which template is active on which step
    var act = [], share = [];
    feats.forEach(function (f, kk) {
      var tot = 0, part = [];
      for (c = 0; c < K; c++) { var e4 = 0; for (bb = 0; bb < nB; bb++) e4 += H[kk][c] * W[c][bb]; part.push(e4); tot += e4; }
      share.push(part.map(function (e5) { return tot > 0 ? e5 / tot : 0; }));
      act.push(part.map(function (e5, cc) { return f.flux >= (o.minRise == null ? 3 : o.minRise) && e5 >= 0.03 * tot && H[kk][cc] >= (cc === 3 ? (o.minActHat || o.minAct || 0.07) : (o.minAct || 0.15)) * cmax[cc]; }));
    });
    // a template that sounds almost only together with a louder one is part of that sound (a kick split in two):
    // its hits on shared steps are dropped
    var partOf = []; for (c = 0; c < K; c++) partOf.push(-1);
    var energy = []; for (c = 0; c < K; c++) { var en = 0; for (k = 0; k < feats.length; k++) en += H[k][c]; energy.push(en); }
    for (c = 0; c < K; c++) for (var c2 = 0; c2 < K; c2++) {
      if (c2 === c || energy[c2] <= energy[c]) continue;
      var cs = 0, na = 0, nb3 = 0; for (bb = 0; bb < nB; bb++) { cs += W[c][bb] * W[c2][bb]; na += W[c][bb] * W[c][bb]; nb3 += W[c2][bb] * W[c2][bb]; }
      if (cs / Math.sqrt(na * nb3 + 1e-24) < 0.25) continue;            // only a neighbour in the spectrum can be part of a sound
      var nb2 = 0, both = 0, n2 = 0; for (k = 0; k < act.length; k++) { if (act[k][c2]) n2++; if (act[k][c]) { nb2++; if (act[k][c2]) both++; } }
      // and it sounds on most of the louder one's steps too: a clap on every other kick is its own sound
      if (nb2 && both / nb2 >= 0.8 && both / (n2 || 1) >= 0.6 && (partOf[c] < 0 || energy[c2] > energy[partOf[c]])) partOf[c] = c2;
    }
    stats.partOf = partOf;
    // a template that sounds mostly (half its steps or more) one or two steps AFTER another, and seldom with it, is that sound's tail (the sub of
    // a long pitched kick arriving late, a body ringing on): its hits there are dropped; when the tail is the kick
    // template, the sound it follows is the kick
    var tailOf = []; for (c = 0; c < K; c++) tailOf.push(-1);
    var cent = W.map(function (w) { var a = 0, z = 0; for (bb = 0; bb < nB; bb++) { a += w[bb] * Math.log(fcs[bb]); z += w[bb]; } return Math.exp(a / (z || 1)); });
    stats.centroids = cent.map(function (v) { return Math.round(v); });
    for (c = 0; c < K; c++) {
      if (cent[c] > 500) continue;                                                     // only a low sound rings on as a tail
      var nAct = 0; for (k = 0; k < act.length; k++) if (act[k][c]) nAct++;
      if (nAct < 4) continue;
      for (c2 = 0; c2 < K; c2++) {
        if (c2 === c || cent[c2] < cent[c] || cent[c2] > 2000) continue;               // a tail sits at or below the sound it follows
        // (the sound it follows must carry a quarter of its own step: a faint template on the step before every kick,
        // under a hat there, is not that kick's attack)
        var lead2 = function (q) { return q >= 0 && act[q][c2] && (o.noTailShare || share[q][c2] >= 0.25); };
        var fol = 0; for (k = 0; k < act.length; k++) if (act[k][c] && !act[k][c2] && (lead2(k - 1) || (k >= 2 && lead2(k - 2) && act[k - 1][c] && !act[k - 1][c2]))) fol++;
        if (fol / nAct >= 0.5 && (tailOf[c] < 0 || energy[c2] > energy[tailOf[c]])) tailOf[c] = c2;
      }
    }
    stats.tailOf = tailOf;
    function isTail(cc, kk) { var c3 = tailOf[cc]; return c3 >= 0 && !act[kk][c3] && ((kk >= 1 && act[kk - 1][c3]) || (kk >= 2 && act[kk - 2][c3] && act[kk - 1][cc] && !act[kk - 1][c3])); }
    // closed or open: the hat steps' decay rates split in two groups when the stem has both (1-D two-means on log
    // decay; split only when the groups' means differ by 1.6 times and the smaller holds a tenth); one group is closed
    // hats when it falls faster than 60 dB/s, else open
    var kickC = names.map(function (nm) { return nm.name; }).indexOf('kick');
    var hatC = names.map(function (nm) { return nm.name; }).indexOf('hat'), hatDec = [];
    // a kick's click is not a hat: on a kick step a hat whose top band falls 1.5 times faster than the fastest hats on
    // other steps (their 90th percentile) is the click
    var kickAtt = kickC >= 0 ? tailOf[kickC] : -1;                                     // the attack template of a late-sub kick
    var kickOn = function (kk) { return kickC >= 0 && (act[kk][kickC] || (kickAtt >= 0 && act[kk][kickAtt])); }, freeDec = [];
    if (hatC >= 0) feats.forEach(function (f, kk) { if (act[kk][hatC] && !kickOn(kk) && f.decay > 0) freeDec.push(f.decay); });
    freeDec.sort(function (a, c3) { return a - c3; });
    var clickDec = freeDec.length >= 4 ? 1.5 * freeDec[Math.floor(0.9 * (freeDec.length - 1))] : Infinity, isClick = function (f, kk) { return kickOn(kk) && f.decay > clickDec; };
    stats.clickDecay = isFinite(clickDec) ? Math.round(clickDec) : null;
    if (hatC >= 0) feats.forEach(function (f, kk) { if (act[kk][hatC] && f.decay > 0 && !isClick(f, kk)) hatDec.push(Math.log(f.decay)); });
    var hatSplit = o.closedDecay || null;
    if (!hatSplit && hatDec.length >= 6) {
      var hs = hatDec.slice().sort(function (a, c3) { return a - c3; }), bestS = -1, bestV = Infinity;
      for (var si = Math.max(1, Math.floor(0.1 * hs.length)); si <= hs.length - Math.max(1, Math.floor(0.1 * hs.length)); si++) {
        var m1 = 0, m2 = 0, v = 0, q3; for (q3 = 0; q3 < si; q3++) m1 += hs[q3]; m1 /= si; for (q3 = si; q3 < hs.length; q3++) m2 += hs[q3]; m2 /= (hs.length - si);
        for (q3 = 0; q3 < hs.length; q3++) { var dv = hs[q3] - (q3 < si ? m1 : m2); v += dv * dv; }
        if (v < bestV) { bestV = v; bestS = si; stats.hatGroups = [Math.round(Math.exp(m1)), Math.round(Math.exp(m2))]; }
      }
      if (stats.hatGroups && stats.hatGroups[1] / stats.hatGroups[0] >= 1.6) hatSplit = Math.sqrt(stats.hatGroups[0] * stats.hatGroups[1]);
      else hatSplit = Math.exp(hs[hs.length >> 1]) > 60 ? 1 : 1e9;              // one group: all closed, or all open
    }
    stats.hatSplit = hatSplit && Math.round(hatSplit);
    var snareClick = [];
    for (c = 0; c < K; c++) {
      // what the snare template does on the kick's steps. A click sounds on every kick; a template that sounds on six
      // kicks in ten or fewer is not the click (a kick with no click leaves it silent, and a snare on some kicks is a
      // snare): then (-1) no margin over the other kicks is asked, only 0.3 of the template's loudest
      var onK = [], nK = 0; if (names[c].name === 'snare') for (k = 0; k < act.length; k++) if (kickOn(k) && feats[k].flux >= (o.minRise == null ? 3 : o.minRise)) { nK++; if (act[k][c]) onK.push(H[k][c]); }
      onK.sort(function (a, c4) { return a - c4; });
      snareClick.push(nK >= 4 && onK.length <= 0.6 * nK ? -1 : (onK.length >= 4 ? onK[Math.floor(onK.length / 4)] : 0));
    }
    var levs = {}, kickStep = {}, gots = [], snPrev = null;
    feats.forEach(function (f, kk) {
      var tot = 0, part = [], got = {};
      for (c = 0; c < K; c++) { var e3 = 0; for (bb = 0; bb < nB; bb++) e3 += H[kk][c] * W[c][bb]; part.push(e3); tot += e3; }
      if (f.flux < (o.minRise == null ? 3 : o.minRise)) return;                 // no hit on this step
      for (c = 0; c < K; c++) {
        if (!act[kk][c]) continue;
        if (partOf[c] >= 0 && act[kk][partOf[c]]) continue;
        if (isTail(c, kk)) continue;
        var p = names[c].name;
        if (p !== 'kick' && kickC >= 0 && tailOf[kickC] === c) p = 'kick';                  // the attack of a kick whose sub comes late
        // a swell under 90 Hz with no rise above it, on the step after a kick, is that kick's sub growing or a sub-bass
        // note under its tail (bleed in a separated drums stem): not a new kick
        if (p === 'kick' && f.k > 0 && kickStep[f.k - 1] && [LOW, MID, HMID].every(function (jb) { return f.rise[jb] < 3 || f.lev[jb] < -30; })) { stats.subSwells = (stats.subSwells || 0) + 1; continue; }
        if (p === 'hat' && isClick(f, kk)) continue;
        if (p === 'hat') p = f.decay > (hatSplit || 120) ? 'chh' : (f.decay < (o.cymDecay || 20) && f.hatRise >= 10) ? 'cym' : 'ohh';
        if ((p === 'tom' || p === 'other') && part[c] < 0.3 * tot) continue;   // a rare piece must carry the step
        // a kick's click is not a snare: on a kick step a snare that carries under a fifth of the step must stand out
        // from what the snare template does on the kick's other steps (1.1 times their lower quartile)
        if (p === 'snare' && kickOn(kk) && part[c] < 0.2 * tot && !(snareClick[c] < 0 ? H[kk][c] >= 0.3 * cmax[c] : (snareClick[c] > 0 && H[kk][c] >= 1.1 * snareClick[c]))) continue;
        // a hat's mids are not a snare: on a hat step a weak snare (under 0.3 of its loudest) carrying under a quarter
        if (p === 'snare' && hatC >= 0 && act[kk][hatC] && !kickOn(kk) && H[kk][c] < 0.3 * cmax[c] && part[c] < 0.25 * tot) continue;
        // a snare's noise rings into the next sixteenth: under half the snare before it, it is that snare's
        // tail (alone, or under a hat that hits there), not a second snare
        if (p === 'snare' && snPrev && snPrev.k === f.k - 1 && snPrev.c === c && H[kk][c] < 0.5 * snPrev.h && !o.noSnareTail) { stats.snareTails = (stats.snareTails || 0) + 1; continue; }
        if (p === 'snare') snPrev = { k: f.k, c: c, h: H[kk][c] };
        var L = 20 * Math.log(H[kk][c] / (cmax[c] || 1)) / Math.LN10;
        if (got[p] != null && got[p] >= L) continue;
        got[p] = L;
        if (p === 'snare') got._weakSnare = part[c] < 0.5 * tot;
      }
      // a snare is a body and noise together (an 808's body sits where a tom does): a tom on a step where the snare
      // template sounds too (0.07 of its loudest is enough here), with no kick there, is that snare's body
      var snC = names.map(function (nm) { return nm.name; }).indexOf('snare');
      if (got.tom != null && got.kick == null && snC >= 0 && H[kk][snC] >= 0.07 * cmax[snC] && part[snC] >= 0.03 * tot && !o.noBody) { if (got.snare == null || got.snare < got.tom) got.snare = got.tom; delete got.tom; delete got._weakSnare; stats.snareBodies = (stats.snareBodies || 0) + 1; }
      if (got.kick != null) kickStep[f.k] = 1;
      gots.push({ f: f, got: got });
    });
    // a clap or a snare under a kick's click: when the kick's own attack covers it (a loud broadband click), the two
    // are one attack spectrum and the rules above see a kick. What is left is noise that goes on after the click. On
    // the kick steps with no hat, that late level falls in two groups when only some kicks carry a clap (split at
    // the widest empty space; the groups' means 8 dB and three times the spread inside them apart, 4 dB of empty space
    // between them, the smaller with two steps and a tenth): the upper group has a snare, and a weak snare read on the lower group is the click.
    var lateList = [], lateCut = null, lateTop = 0;
    // (a step with nothing up there at all, attack or after, says nothing: under -60 dB re the stem's loudest, left out)
    gots.forEach(function (q) { q.late = q.f.late != null && q.f.lateAbs - q.f.late > -60 && q.got.kick != null && q.got.chh == null && q.got.ohh == null && q.got.cym == null ? q.f.late : null; if (q.late != null) lateList.push(q.late); });
    if (lateList.length >= 6 && !o.noLate) {
      var ls = lateList.slice().sort(function (a, c5) { return a - c5; }), minG = Math.max(2, Math.floor(0.1 * ls.length)), bS = -1, bM = null, q4;
      for (var li = minG; li <= ls.length - minG; li++) if (bS < 0 || ls[li] - ls[li - 1] > ls[bS] - ls[bS - 1]) bS = li;       // the widest empty space
      var lVar = 0;
      if (bS > 0) { bM = [0, 0]; for (q4 = 0; q4 < ls.length; q4++) bM[q4 < bS ? 0 : 1] += ls[q4] / (q4 < bS ? bS : ls.length - bS); for (q4 = 0; q4 < ls.length; q4++) { var d5 = ls[q4] - bM[q4 < bS ? 0 : 1]; lVar += d5 * d5 / ls.length; } }
      if (bS > 0 && bM[1] - bM[0] >= 8 && bM[1] - bM[0] >= 3 * Math.sqrt(lVar) && ls[bS] - ls[bS - 1] >= 4) { lateCut = 0.5 * (ls[bS] + ls[bS - 1]); lateTop = ls[ls.length - 1]; stats.lateNoise = { low: Math.round(bM[0]), high: Math.round(bM[1]), steps: ls.length - bS, of: ls.length }; }
    }
    gots.forEach(function (q) {
      var got = q.got, weak = got._weakSnare, any = false; delete got._weakSnare;
      if (lateCut != null && q.late != null) {
        if (q.late >= lateCut && got.snare == null && q.f.lateAbs >= -40) { got.snare = Math.max(-20, q.late - lateTop); stats.lateSnares = (stats.lateSnares || 0) + 1; }
        else if (q.late < lateCut && got.snare != null && weak) { delete got.snare; stats.lateClicks = (stats.lateClicks || 0) + 1; }
      }
      Object.keys(got).forEach(function (p) { any = true; (levs[p] = levs[p] || []).push(got[p]); hits.push({ step: q.f.k, t: Math.round(q.f.t * 10000) / 10000, piece: p, lev: got[p] }); });
      if (any) stats.onsetSteps++;
    });
    // velocity: amplitude re the piece's loudest hit, 0.1..1
    var top = {}; Object.keys(levs).forEach(function (p) { top[p] = Math.max.apply(null, levs[p]); });
    hits.forEach(function (h) {
      h.vel = Math.round(clamp(Math.pow(10, (h.lev - top[h.piece]) / 20), 0.1, 1) * 20) / 20;
      cells[h.piece][h.step] = { vel: h.vel };
      delete h.lev;
    });
    PIECES.forEach(function (p) { stats[p] = hits.filter(function (h) { return h.piece === p; }).length; });
    if (o.features) feats.forEach(function (f, kk) { f.H = H[kk].slice(); f.act = act[kk].slice(); });   // for checks and scratch work
    // o.fromBarOne: the cells start at the grid's bar 1 (the lead bars were read, for the templates, and are left out)
    if (o.fromBarOne && lead) {
      PIECES.forEach(function (p) { cells[p] = cells[p].slice(lead * 16); });
      hits = hits.filter(function (h) { return h.step >= lead * 16; }); hits.forEach(function (h) { h.step -= lead * 16; });
      stats.leadBars = lead; bars -= lead; g = { bpm: g.bpm, offset: g.offset + lead * barSec, swing: g.swing }; lead = 0;
      PIECES.forEach(function (p) { stats[p] = hits.filter(function (h) { return h.piece === p; }).length; });
    }
    return { pieces: cells, bars: bars, lead: lead, offset: g.offset, hits: hits, stats: stats, features: o.features ? feats : undefined };
  }
  // the three drum tracks an import builds from a drums stem (kick, snare, hats) out of a reading: the snare track is
  // snares and claps (one piece here); the hats track is closed hats, open hats and cymbals on one row (the louder
  // where two fall on a step). Toms and 'other' are not in any of the three.
  function bandTracks(r) {
    var n = r.bars * 16, out = { kick: [], snare: [], hats: [] }, k;
    for (k = 0; k < n; k++) {
      out.kick.push(r.pieces.kick[k] ? { vel: r.pieces.kick[k].vel } : null);
      out.snare.push(r.pieces.snare[k] ? { vel: r.pieces.snare[k].vel } : null);
      var v = 0; ['chh', 'ohh', 'cym'].forEach(function (p) { if (r.pieces[p][k] && r.pieces[p][k].vel > v) v = r.pieces[p][k].vel; });
      out.hats.push(v ? { vel: v } : null);
    }
    return out;
  }

  A.drumSteps = { read: read, bandTracks: bandTracks, PIECES: PIECES, VOICES: VOICES, EDGES: EDGES };
})();
