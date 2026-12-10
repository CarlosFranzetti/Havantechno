/* Recut app - ui/facedefs.js
 * The 23 face definitions for Faces.define: 13 instruments, 10 processor types (filter, saturator, delay, reverb, eq3,
 * compressor, limiter, sidechain, widener, chorus) and the channel strip. (Later additions: fm, sampler, decorrelate, the drum
 * voices, and the effect units comp, truepeak, plate and room, E1, 10 December 2026.) Data plus one hero-graph function each.
 * A definition names parameters only; min, max, unit and default come from device.spec at render time.
 * Hero graphs are pure canvas drawing from parameter values (RBJ-style responses are computed here, no AudioContext),
 * in the family colours that Faces.palette supplies. compressor, limiter, sidechain, widener and channel also read
 * host.meter(device.id) / the live node, so they are marked live and redrawn every update().
 * Design sources: faceplate-layout round 1 and 5 transcripts (FH3, FH4), FS4 table of glyph and hero per device.
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var Faces = root.Faces;
  if (!Faces) { try { console.warn('[facedefs] Faces is not loaded; load ui/faces.js first'); } catch (e) {} return; }

  // ------------------------------------------------------------------ drawing helpers
  var LN = Math.log, TAU = Math.PI * 2;
  function pal() { return Faces.palette || { ink: '#b0b8c5', dim: '#6a6f77', wash: '#1d1f23', fg: '#d8d8e6', line: '#2a2a3a', bg: '#15151e', on: '#75f97f', dashed: false }; }
  function P(d, host, n) { return Faces.param(d, host, n); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lx(v, lo, hi) { return clamp((LN(Math.max(v, 1e-9)) - LN(lo)) / (LN(hi) - LN(lo)), 0, 1); }
  function plot(w, h, small) {
    var l = small ? 3 : 6, r = small ? 3 : 6, t = small ? 3 : 6, b = small ? 3 : 13;
    return { x0: l, y0: t, x1: w - r, y1: h - b, w: w - l - r, h: h - t - b, small: !!small };
  }
  function region(g, fx0, fx1) { var w = g.w; return { x0: g.x0 + w * fx0, x1: g.x0 + w * fx1, w: w * (fx1 - fx0), y0: g.y0, y1: g.y1, h: g.h, small: g.small }; }
  function dash(c, on) { if (c.setLineDash) c.setLineDash(on ? [4, 3] : []); }
  function path(c, pts, color, lw, dashed) {
    if (!pts.length) return;
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.strokeStyle = color; c.lineWidth = lw || 1.5; c.lineJoin = 'round';
    dash(c, dashed || pal().dashed); c.stroke(); dash(c, false);
  }
  function area(c, pts, baseY, color, alpha) {
    if (pts.length < 2) return;
    c.beginPath(); c.moveTo(pts[0][0], baseY);
    for (var i = 0; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.lineTo(pts[pts.length - 1][0], baseY); c.closePath();
    c.globalAlpha = alpha == null ? 0.2 : alpha; c.fillStyle = color; c.fill(); c.globalAlpha = 1;
  }
  function line(c, x0, y0, x1, y1, color, lw, dashed) {
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = color; c.lineWidth = lw || 1; dash(c, dashed); c.stroke(); dash(c, false);
  }
  function dot(c, x, y, r, color, ring) {
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    if (ring) { c.strokeStyle = color; c.lineWidth = 1.5; c.stroke(); } else { c.fillStyle = color; c.fill(); }
  }
  function txt(c, s, x, y, align, color) {
    c.font = '9px system-ui, sans-serif'; c.textAlign = align || 'left'; c.fillStyle = color || pal().dim; c.textBaseline = 'alphabetic'; c.fillText(String(s), x, y);
  }
  function sample(n, fn) { var a = [], i; for (i = 0; i <= n; i++) a.push(fn(i / n, i)); return a; }
  function fhz(f) { return f >= 1000 ? (Math.round(f / 100) / 10) + 'k' : String(Math.round(f)); }
  function box(c, g, color) { c.strokeStyle = color || pal().line; c.lineWidth = 1; dash(c, false); c.strokeRect(g.x0 + 0.5, g.y0 + 0.5, g.w, g.h); }

  // Web Audio biquad magnitude in dB (analog prototype). lowpass and highpass Q is in dB in Web Audio, the others are linear.
  function resp(type, f0, q, gdb, f) {
    var r = f / f0, r2 = r * r, A = Math.pow(10, gdb / 40), sA = Math.sqrt(A), m, ql;
    ql = (type === 'lowpass' || type === 'highpass') ? Math.pow(10, q / 20) : Math.max(q, 0.05);
    var d0 = (1 - r2) * (1 - r2) + r2 / (ql * ql);
    switch (type) {
      case 'highpass': m = r2 / Math.sqrt(d0); break;
      case 'bandpass': m = (r / ql) / Math.sqrt(d0); break;
      case 'notch': m = Math.abs(1 - r2) / Math.sqrt(d0); break;
      case 'allpass': m = 1; break;
      case 'peaking': m = Math.sqrt(((1 - r2) * (1 - r2) + Math.pow(A * r / ql, 2)) / ((1 - r2) * (1 - r2) + Math.pow(r / (A * ql), 2))); break;
      case 'lowshelf': m = A * Math.sqrt((Math.pow(A - r2, 2) + Math.pow(sA * r / ql, 2)) / (Math.pow(1 - A * r2, 2) + Math.pow(sA * r / ql, 2))); break;
      case 'highshelf': m = A * Math.sqrt((Math.pow(1 - A * r2, 2) + Math.pow(sA * r / ql, 2)) / (Math.pow(A - r2, 2) + Math.pow(sA * r / ql, 2))); break;
      default: m = 1 / Math.sqrt(d0);
    }
    return 20 * Math.log10(Math.max(m, 1e-6));
  }
  // frequency-response plot into region g (log Hz 20..20k, dB lo..hi). fn(f) -> dB. Returns point list.
  function freqPts(g, lo, hi, fn, n) {
    return sample(n || 72, function (u) {
      var f = 20 * Math.pow(1000, u), db = clamp(fn(f), lo, hi);
      return [g.x0 + u * g.w, g.y1 - (db - lo) / (hi - lo) * g.h];
    });
  }
  function freqGrid(c, g, lo, hi, zero) {
    var p = pal(), fs = [100, 1000, 10000], i;
    for (i = 0; i < fs.length; i++) { var x = g.x0 + lx(fs[i], 20, 20000) * g.w; line(c, x, g.y0, x, g.y1, p.line, 1); if (!g.small) txt(c, fhz(fs[i]), x + 2, g.y1 + 10); }
    if (zero != null) { var y = g.y1 - (zero - lo) / (hi - lo) * g.h; line(c, g.x0, y, g.x1, y, p.line, 1); }
  }
  function wave(c, kind, g, cycles, amp, color, alpha) {
    var pts = sample(96, function (u) {
      var ph = (u * cycles) % 1, y;
      if (kind === 'square') y = ph < 0.5 ? 1 : -1; else if (kind === 'triangle') y = 1 - 4 * Math.abs(ph - 0.5); else if (kind === 'sine') y = Math.sin(ph * TAU); else y = 1 - 2 * ph;
      return [g.x0 + u * g.w, g.y0 + g.h / 2 - y * amp * g.h / 2];
    });
    c.globalAlpha = alpha == null ? 0.35 : alpha; path(c, pts, color, 1, false); c.globalAlpha = 1;
  }
  function envT(fn, g, T, amp, n) { return sample(n || 80, function (u) { return [g.x0 + u * g.w, g.y1 - clamp(fn(u * T), 0, 1.2) * amp * g.h]; }); }
  var DB1000 = 6.9078;                                         // ln(1000): exponential decay to -60 dB over the decay time

  // ------------------------------------------------------------------ instruments: heroes
  function heroKick(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), tune = P(d, host, 'tune'), punch = P(d, host, 'punch'), sweep = P(d, host, 'sweep'), decay = P(d, host, 'decay'), click = P(d, host, 'click');
    var tau = P(d, host, 'tau') || 0, hold = P(d, host, 'hold') || 0;
    var T = Math.max(decay * 1.1 + hold, tau > 0 ? tau * 5 : sweep * 3, 0.1), i, ff = [50, 100, 200];
    function X(t) { return g.x0 + t / T * g.w; } function Y(f) { return g.y1 - lx(f, 30, 400) * g.h; }
    if (!g.small) for (i = 0; i < ff.length; i++) { line(c, g.x0, Y(ff[i]), g.x1, Y(ff[i]), p.line, 1); txt(c, ff[i], g.x1 - 2, Y(ff[i]) - 2, 'right'); }
    var amp = sample(80, function (u) { var t = u * T; return [X(t), g.y1 - (t < 0.0015 ? t / 0.0015 : (t < 0.0015 + hold ? 1 : Math.exp(-(t - 0.0015 - hold) / decay * DB1000))) * g.h * 0.45]; });
    area(c, amp, g.y1, p.ink, 0.18); path(c, amp, p.dim, 1);
    path(c, sample(80, function (u) { var t = u * T; return [X(t), Y(tau > 0 ? tune + (punch - tune) * Math.exp(-t / tau) : (t < sweep ? punch * Math.pow(tune / punch, t / sweep) : tune))]; }), p.ink, 2);
    if (click > 0) line(c, g.x0 + 1, g.y1, g.x0 + 1, g.y1 - click * g.h * 0.6, p.fg, 2);
    if (!g.small) { txt(c, 'punch ' + Math.round(punch), g.x0 + 4, Y(punch) - 3); txt(c, 'tune ' + Math.round(tune), X(Math.min(T, (tau > 0 ? tau * 2 : sweep * 1.6))), Y(tune) - 3); txt(c, Math.round(decay * 1000) + ' ms', g.x1, g.y1 + 10, 'right'); }
  }
  function heroSub(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), att = P(d, host, 'attack'), dec = P(d, host, 'decay'), har = P(d, host, 'harmonic'), glide = P(d, host, 'glide');
    var drone = P(d, host, 'mode') === 'drone', rel = P(d, host, 'release') || 0.03, HOLD = 1;
    var T = drone ? att + HOLD + rel * 1.5 : att + dec * 1.2;
    function env(t, k) {
      if (drone) return t < att ? t / att : (t < att + HOLD ? 1 : Math.max(0, 1 - (t - att - HOLD) / rel));
      return t < att ? t / att : Math.exp(-(t - att) / (dec * k) * DB1000);
    }
    var e = envT(function (t) { return env(t, 1); }, g, T, 0.5, 90);
    var mirror = e.map(function (q) { return [q[0], g.y0 + g.h / 2 - (g.y1 - q[1])]; });
    area(c, e, g.y0 + g.h / 2, p.ink, 0.15); path(c, e, p.dim, 1); path(c, mirror, p.dim, 1);
    path(c, sample(240, function (u) { var t = u * T; return [g.x0 + u * g.w, g.y0 + g.h / 2 - env(t, 1) * Math.sin(u * 14 * TAU) * g.h * 0.5]; }), p.ink, 1.5);
    if (har > 0) path(c, sample(240, function (u) { var t = u * T; return [g.x0 + u * g.w, g.y0 + g.h / 2 - env(t, 0.6) * har * Math.sin(u * 28 * TAU) * g.h * 0.5]; }), p.dim, 1);
    if (!g.small) { txt(c, (drone ? 'drone' : 'pluck') + '  harmonic ' + Math.round(har * 100) + '%', g.x0 + 3, g.y1 + 10); if (glide > 0) txt(c, 'glide ' + Math.round(glide * 1000) + ' ms', g.x1, g.y1 + 10, 'right'); }
  }
  function filterPlot(c, g, d, host, withWave) {
    var p = pal(), cut = P(d, host, 'cutoff'), env = P(d, host, 'env'), res = P(d, host, 'res'), lo = -36, hi = 24;
    freqGrid(c, g, lo, hi, 0);
    if (withWave) wave(c, P(d, host, 'wave') || 'sawtooth', g, 3, 0.5, p.fg, 0.18);
    var peak = clamp(cut + env, 20, 18000);
    if (env > 0) path(c, freqPts(g, lo, hi, function (f) { return resp('lowpass', peak, res, 0, f); }), p.dim, 1, true);
    var pts = freqPts(g, lo, hi, function (f) { return resp('lowpass', cut, res, 0, f); });
    area(c, pts, g.y1, p.ink, 0.15); path(c, pts, p.ink, 2);
    var cx = g.x0 + lx(cut, 20, 20000) * g.w; line(c, cx, g.y0, cx, g.y1, p.dim, 1, true);
    if (!g.small) txt(c, 'cutoff ' + fhz(cut), cx + 3, g.y0 + 9);
  }
  function heroBass(c, w, hh, d, host) { filterPlot(c, plot(w, hh, hh < 64), d, host, true); }
  var CHORD = [63, 66, 70, 73];
  function heroStab(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), spread = P(d, host, 'spread'), det = P(d, host, 'detune'), hp = P(d, host, 'hp'), cut = P(d, host, 'cutoff');
    var cx = g.x0 + g.w / 2, side = spread * g.w * 0.46, i, off = det / 50 * Math.max(2, g.h * 0.09);
    line(c, g.x0, g.y1, g.x1, g.y1, p.line, 1); line(c, cx, g.y0, cx, g.y1, p.line, 1, true);
    for (i = 0; i < CHORD.length; i++) {
      var y = g.y1 - 3 - (CHORD[i] - 60) / 16 * (g.h - 8), s = (i % 2 ? -1 : 1) * side;
      line(c, cx - side, y, cx + side, y, p.dim, 1);
      dot(c, cx + s, y - off, 3, p.ink); dot(c, cx - s, y + off, 3, p.ink);
    }
    if (!g.small) {
      txt(c, 'L', g.x0 + 2, g.y0 + 9); txt(c, 'R', g.x1 - 2, g.y0 + 9, 'right');
      txt(c, 'spread ' + Math.round(spread * 100) + '%  detune ' + Math.round(det) + ' ct', cx, g.y1 + 10, 'center');
      var hx = g.x0 + lx(hp, 20, 2000) * g.w * 0.25; c.globalAlpha = 0.25; c.fillStyle = p.fg; c.fillRect(g.x0, g.y0, hx - g.x0, g.h); c.globalAlpha = 1;
      txt(c, 'cutoff ' + fhz(cut), g.x1 - 2, g.y1 - 4, 'right');
    }
  }
  function heroClap(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), fl = Math.round(P(d, host, 'flams')), flam = P(d, host, 'flam'), dec = P(d, host, 'decay'), tail = P(d, host, 'tail'), td = P(d, host, 'tailDecay');
    var tb = fl * flam, T = tb + Math.max(dec, td) * 1.15 + 0.01, i;
    function X(t) { return g.x0 + t / T * g.w; }
    for (i = 0; i < fl; i++) {
      var pts = [[X(i * flam), g.y1 - g.h * 0.7], [X((i + 1) * flam - 0.001), g.y1 - g.h * 0.12]];
      path(c, pts, p.ink, 2);
    }
    var main = sample(60, function (u) { var t = u * dec; return [X(tb + t), g.y1 - Math.exp(-t / dec * DB1000) * g.h * 0.95]; });
    area(c, main, g.y1, p.ink, 0.2); path(c, main, p.ink, 2);
    if (tail > 0) { var tl = sample(60, function (u) { var t = u * td; return [X(tb + t), g.y1 - Math.exp(-t / td * DB1000) * tail * g.h * 0.5]; }); area(c, tl, g.y1, p.dim, 0.4); path(c, tl, p.dim, 1); }
    line(c, g.x0, g.y1, g.x1, g.y1, p.line, 1);
    if (!g.small) txt(c, fl + ' flams x ' + (Math.round(flam * 10000) / 10) + ' ms', g.x0 + 2, g.y1 + 10);
  }
  var RING = [0.62, 0.78, 1.0, 1.21, 1.47, 1.73];
  function heroHat(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), dec = P(d, host, 'decay'), ring = P(d, host, 'ring'), metal = P(d, host, 'metal'), tone = P(d, host, 'tone'), open = d.type === 'hat_open';
    var L = region(g, 0, 0.62), Rg = region(g, 0.68, 1), T = 0.6, i;
    function env(t) { if (!open) return Math.exp(-t / dec * DB1000); return t < 0.05 ? 0.6 - 8 * t : 0.2 * Math.exp(-(t - 0.05) / Math.max(0.01, dec - 0.05) * DB1000); }
    var e = sample(90, function (u) { var t = u * T; return [L.x0 + u * L.w, L.y1 - clamp(env(t) / 0.6, 0, 1) * L.h * 0.95]; });
    area(c, e, L.y1, p.ink, 0.2); path(c, e, p.ink, 2); line(c, L.x0, L.y1, L.x1, L.y1, p.line, 1);
    for (i = 0; i < RING.length; i++) {
      var bx = Rg.x0 + lx(ring * RING[i], 300, 14000) * Rg.w, bh = (0.2 + 0.75 * metal) * Rg.h;
      line(c, bx, Rg.y1, bx, Rg.y1 - bh, p.ink, 2);
    }
    var tx = Rg.x0 + lx(tone, 300, 14000) * Rg.w; line(c, tx, Rg.y0, tx, Rg.y1, p.dim, 1, true);
    var mh = P(d, host, 'metalHp') || 0;
    if (mh > 0) { var mx = Rg.x0 + lx(Math.max(mh, 300), 300, 14000) * Rg.w; c.globalAlpha = 0.25; c.fillStyle = p.fg; c.fillRect(Rg.x0, Rg.y0, mx - Rg.x0, Rg.h); c.globalAlpha = 1; }
    line(c, Rg.x0, Rg.y1, Rg.x1, Rg.y1, p.line, 1);
    if (!g.small) { txt(c, Math.round(dec * 1000) + ' ms', L.x0 + 2, g.y1 + 10); txt(c, 'ring ' + fhz(ring), Rg.x0, g.y1 + 10); }
  }
  function heroShaker(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), tone = P(d, host, 'tone'), q = P(d, host, 'q'), att = P(d, host, 'attack'), dec = P(d, host, 'decay');
    var L = region(g, 0, 0.5), Rg = region(g, 0.56, 1), T = att + dec * 1.3, lo = -30, hi = 6;
    var bell = sample(72, function (u) { var f = 500 * Math.pow(32, u), db = clamp(resp('bandpass', tone, q, 0, f), lo, hi); return [L.x0 + u * L.w, L.y1 - (db - lo) / (hi - lo) * L.h]; });
    area(c, bell, L.y1, p.ink, 0.18); path(c, bell, p.ink, 2);
    var e = sample(80, function (u) { var t = u * T; return [Rg.x0 + u * Rg.w, Rg.y1 - (t < att ? t / att : Math.exp(-(t - att) / dec * DB1000)) * Rg.h * 0.95]; });
    area(c, e, Rg.y1, p.ink, 0.2); path(c, e, p.ink, 2);
    if (!g.small) { txt(c, fhz(tone) + ' Hz  q ' + (Math.round(q * 10) / 10), L.x0, g.y1 + 10); txt(c, Math.round(dec * 1000) + ' ms', Rg.x0, g.y1 + 10); }
  }
  function heroPerc(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), pitch = P(d, host, 'pitch'), drop = P(d, host, 'drop'), dec = P(d, host, 'decay'), noise = P(d, host, 'noise');
    var T = Math.max(dec * 1.3, 0.1);
    function X(t) { return g.x0 + t / T * g.w; } function Y(f) { return g.y1 - lx(f, 60, 2200) * g.h; }
    var amp = sample(70, function (u) { var t = u * T; return [X(t), g.y1 - Math.exp(-t / dec * DB1000) * g.h * 0.4]; });
    area(c, amp, g.y1, p.ink, 0.18); path(c, amp, p.dim, 1);
    path(c, sample(70, function (u) { var t = u * T; return [X(t), Y(t < 0.04 ? pitch * Math.pow(drop, t / 0.04) : pitch * drop)]; }), p.ink, 2);
    if (noise > 0) line(c, g.x0 + 1, g.y1, g.x0 + 1, g.y1 - noise * g.h * 0.7, p.fg, 2);
    if (!g.small) { txt(c, Math.round(pitch) + ' Hz', g.x0 + 5, Y(pitch) - 3); txt(c, 'drop x' + (Math.round(drop * 100) / 100), g.x1, g.y1 + 10, 'right'); }
  }
  function heroLead(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), L = region(g, 0, 0.42), Rg = region(g, 0.5, 1), glide = P(d, host, 'glide');
    var T = 0.4, a = 1, b = 1.5;
    function Y(f) { return L.y1 - (LN(f) - LN(0.8)) / (LN(1.8) - LN(0.8)) * L.h; }
    line(c, L.x0, Y(a), L.x1, Y(a), p.line, 1); line(c, L.x0, Y(b), L.x1, Y(b), p.line, 1);
    path(c, sample(70, function (u) { var t = u * T, f = t < 0.1 ? a : (glide > 0 ? (t - 0.1 >= glide ? b : a * Math.pow(b / a, (t - 0.1) / glide)) : b); return [L.x0 + u * L.w, Y(f)]; }), p.ink, 2);
    var ax = L.x0 + L.w * (0.1 / T + glide / T * 0.5); dot(c, ax, Y(a), 2.5, p.ink); dot(c, L.x0 + L.w * clamp((0.1 + glide) / T, 0, 1), Y(b), 2.5, p.ink);
    filterPlot(c, Rg, d, host, true);
    if (!g.small) txt(c, 'glide ' + Math.round(glide * 1000) + ' ms', L.x0, g.y1 + 10);
  }
  function heroPad(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), att = P(d, host, 'attack'), rel = P(d, host, 'release'), lfo = P(d, host, 'lfo'), depth = P(d, host, 'depth'), HOLD = 1.5;
    var T = att + HOLD + rel;
    var e = sample(120, function (u) { var t = u * T, v = t < att ? t / att : (t < att + HOLD ? 1 : Math.max(0, 1 - (t - att - HOLD) / rel)); return [g.x0 + u * g.w, g.y1 - v * g.h * 0.8]; });
    area(c, e, g.y1, p.ink, 0.2); path(c, e, p.ink, 2);
    if (lfo > 0 && depth > 0) path(c, sample(160, function (u) { return [g.x0 + u * g.w, g.y0 + g.h * 0.12 - Math.sin(u * T * lfo * TAU) * (depth / 50) * g.h * 0.12]; }), p.dim, 1);
    if (!g.small) { txt(c, 'attack ' + (Math.round(att * 100) / 100) + ' s', g.x0 + 2, g.y1 + 10); txt(c, 'release ' + (Math.round(rel * 100) / 100) + ' s', g.x1, g.y1 + 10, 'right'); }
  }
  function heroRiser(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), from = P(d, host, 'from'), to = P(d, host, 'to'), q = P(d, host, 'q'), tone = P(d, host, 'tone');
    function X(u) { return g.x0 + u * g.w; } function Y(f) { return g.y1 - lx(f, 40, 20000) * g.h; }
    if (tone > 0) { c.globalAlpha = 0.25 + 0.6 * tone; path(c, sample(40, function (u) { return [X(u), Y(55 * Math.pow(2, u))]; }), p.dim, 1.5, false); c.globalAlpha = 1; }
    var bw = 0.5 / Math.max(q, 0.2), up = sample(60, function (u) { return [X(u), Y(from * Math.pow(to / from, u) * Math.pow(2, bw))]; }), dn = sample(60, function (u) { return [X(u), Y(from * Math.pow(to / from, u) * Math.pow(2, -bw))]; });
    var ribbon = up.concat(dn.slice().reverse());
    c.beginPath(); c.moveTo(ribbon[0][0], ribbon[0][1]); for (var i = 1; i < ribbon.length; i++) c.lineTo(ribbon[i][0], ribbon[i][1]); c.closePath();
    c.globalAlpha = 0.2; c.fillStyle = p.ink; c.fill(); c.globalAlpha = 1;
    path(c, sample(60, function (u) { return [X(u), Y(from * Math.pow(to / from, u))]; }), p.ink, 2);
    if (!g.small) { txt(c, fhz(from), g.x0 + 2, Y(from) + 10); txt(c, fhz(to), g.x1 - 2, Y(to) - 3, 'right'); txt(c, '4 s', g.x1, g.y1 + 10, 'right'); }
  }
  function heroImpact(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), tune = P(d, host, 'tune'), dec = P(d, host, 'decay'), wash = P(d, host, 'wash');
    var T = Math.max(dec * 1.1, 0.3);
    function X(t) { return g.x0 + t / T * g.w; } function Y(f) { return g.y1 - lx(f, 18, 110) * g.h; }
    if (wash > 0) { var cl = sample(60, function (u) { var t = u * 0.6; return [X(t), g.y1 - Math.exp(-t / 0.6 * 4) * wash * g.h * 0.5]; }); area(c, cl, g.y1, p.dim, 0.45); }
    var amp = sample(70, function (u) { var t = u * T; return [X(t), g.y1 - Math.exp(-t / dec * DB1000) * g.h * 0.4]; });
    area(c, amp, g.y1, p.ink, 0.18); path(c, amp, p.dim, 1);
    path(c, sample(70, function (u) { var t = u * T; return [X(t), Y(t < 0.12 ? 95 * Math.pow(tune / 95, t / 0.12) : tune)]; }), p.ink, 2);
    if (!g.small) { txt(c, 'tune ' + Math.round(tune) + ' Hz', g.x1, Y(tune) - 3, 'right'); txt(c, (Math.round(dec * 100) / 100) + ' s', g.x1, g.y1 + 10, 'right'); }
  }

  // ------------------------------------------------------------------ processors: heroes
  function heroFilter(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), mode = P(d, host, 'mode') || 'lowpass', cut = P(d, host, 'cutoff'), q = P(d, host, 'q'), gain = P(d, host, 'gain'), lo = -36, hi = 30;
    var gdb = (mode === 'peaking' || mode === 'lowshelf' || mode === 'highshelf') ? gain : 0;
    freqGrid(c, g, lo, hi, 0);
    var pts = freqPts(g, lo, hi, function (f) { return resp(mode, cut, q, gdb, f); });
    var zeroY = g.y1 - (0 - lo) / (hi - lo) * g.h;
    area(c, pts, zeroY, p.ink, 0.15); path(c, pts, p.ink, 2);
    var cx = g.x0 + lx(cut, 20, 20000) * g.w;
    line(c, cx, g.y0, cx, g.y1, p.dim, 1, true);
    dot(c, cx, clamp(g.y1 - (clamp(resp(mode, cut, q, gdb, cut), lo, hi) - lo) / (hi - lo) * g.h, g.y0, g.y1), 3.5, p.ink);
    if (!g.small) txt(c, mode + ' ' + fhz(cut) + ' Hz', g.x0 + 3, g.y0 + 9);
  }
  function heroSat(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), drive = P(d, host, 'drive'), mix = P(d, host, 'mix'), tone = P(d, host, 'tone'), trim = P(d, host, 'trim');
    var side = Math.min(g.h, g.w), sq = { x0: g.x0 + 2, y0: g.y0, w: side, h: side }, k = 1 + drive * 40, tk = Math.tanh(k);
    function X(v) { return sq.x0 + (v + 1) / 2 * sq.w; } function Y(v) { return sq.y0 + sq.h - (clamp(v, -1, 1) + 1) / 2 * sq.h; }
    c.strokeStyle = p.line; c.lineWidth = 1; dash(c, false); c.strokeRect(sq.x0 + 0.5, sq.y0 + 0.5, sq.w, sq.h);
    line(c, X(-1), Y(0), X(1), Y(0), p.line, 1); line(c, X(0), Y(-1), X(0), Y(1), p.line, 1);
    line(c, X(-1), Y(-1), X(1), Y(1), p.dim, 1, true);
    path(c, sample(80, function (u) { var x = u * 2 - 1; return [X(x), Y(((Math.tanh(x * k) / tk) * mix + x * (1 - mix)) * trim)]; }), p.ink, 2);
    var cx = sq.x0 + sq.w + 14, cw = Math.max(20, g.x1 - cx);
    if (cw > 24 && !g.small) {
      var lg = { x0: cx, y0: g.y0 + 2, w: cw, h: Math.min(g.h * 0.5, 40), y1: g.y0 + 2 + Math.min(g.h * 0.5, 40), small: true };
      var pts = sample(50, function (u) { var f = 500 * Math.pow(40, u), db = clamp(resp('lowpass', tone, 0, 0, f), -30, 3); return [lg.x0 + u * lg.w, lg.y1 - (db + 30) / 33 * lg.h]; });
      path(c, pts, p.dim, 1.5); txt(c, 'tone ' + fhz(tone), lg.x0, lg.y1 + 10);
      txt(c, 'drive ' + Math.round(drive * 100) + '%  mix ' + Math.round(mix * 100) + '%', cx, g.y1 - 2);
    }
  }
  function effTime(d, host) {
    var div = P(d, host, 'division'), bpm = P(d, host, 'bpm'), t = P(d, host, 'time'), Pr = root.Processors;
    if (div && Pr && Pr.divSeconds) { var s = Pr.divSeconds(div, bpm); if (s != null) t = clamp(s, 0.01, 2); }
    return t;
  }
  function heroDelay(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), t = effTime(d, host), fb = P(d, host, 'feedback'), mix = P(d, host, 'mix'), pp = !!P(d, host, 'pingpong'), tone = P(d, host, 'tone'), hp = P(d, host, 'hp');
    var T = 4, mid = pp ? g.y0 + g.h / 2 : g.y1, half = pp ? g.h / 2 : g.h, n, x, last = -9;
    line(c, g.x0, mid, g.x1, mid, p.line, 1);
    line(c, g.x0 + 1, mid, g.x0 + 1, mid - half * 0.95, p.dim, 3);
    for (n = 1; n * t < T; n++) {
      x = g.x0 + n * t / T * g.w;
      if (x - last < 2) break; last = x;
      var amp = mix * Math.pow(fb, n - 1) * 0.95 * half, dir = pp ? (n % 2 ? -1 : 1) : -1;
      line(c, x, mid, x, mid + dir * amp, p.ink, 3);
    }
    if (!g.small) {
      var fx = g.x1 - 58, fy = g.y0 + 2;
      var pts = sample(40, function (u) { var f = 20 * Math.pow(1000, u), db = clamp(resp('highpass', hp, 0, 0, f) + resp('lowpass', tone, 0, 0, f), -30, 3); return [fx + u * 54, fy + 24 - (db + 30) / 33 * 24]; });
      path(c, pts, p.dim, 1);
      txt(c, (Math.round(t * 1000)) + ' ms' + (pp ? '  ping-pong' : ''), g.x0 + 3, g.y1 + 10); txt(c, 'fb ' + Math.round(fb * 100) + '%', g.x1 - 60, g.y1 + 10, 'left');
    }
  }
  function heroReverb(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), size = P(d, host, 'size'), dec = P(d, host, 'decay'), damp = P(d, host, 'damp'), pre = P(d, host, 'predelay'), mix = P(d, host, 'mix');
    var T = Math.max(1, size * 1.2), k = 2.5 + 6 * (1 - dec), hf = 1 + 3 * (1 - lx(damp, 500, 20000));
    function X(t) { return g.x0 + t / T * g.w; }
    function lvl(t, m) { var u = (t - pre) / size; if (u < 0) return 0; if (u >= 1) return 0; var db = Math.max(-60, 20 * Math.log10(Math.max(Math.pow(1 - u, k * m), 1e-4))); return (db + 60) / 60; }
    var main = sample(100, function (u) { var t = u * T; return [X(t), g.y1 - lvl(t, 1) * g.h * 0.92]; });
    var hi = sample(100, function (u) { var t = u * T; return [X(t), g.y1 - lvl(t, hf) * g.h * 0.92]; });
    area(c, main, g.y1, p.ink, 0.18); path(c, main, p.ink, 2); path(c, hi, p.dim, 1, true);
    var px = X(pre); line(c, px, g.y0, px, g.y1, p.dim, 1, true);
    c.globalAlpha = 0.12 + mix * 0.5; c.fillStyle = p.fg; c.fillRect(g.x1 - 6, g.y1 - mix * g.h, 4, mix * g.h); c.globalAlpha = 1;
    if (!g.small) { txt(c, (Math.round(size * 10) / 10) + ' s', g.x1 - 10, g.y0 + 9, 'right'); txt(c, 'pre ' + Math.round(pre * 1000) + ' ms  damp ' + fhz(damp), g.x0 + 2, g.y1 + 10); }
  }
  function heroEq(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), lo = -26, hi = 26, lg = P(d, host, 'low'), lf = P(d, host, 'lowFreq'), mg = P(d, host, 'mid'), mf = P(d, host, 'midFreq'), mq = P(d, host, 'midQ'), hg = P(d, host, 'high'), hf = P(d, host, 'highFreq');
    freqGrid(c, g, lo, hi, 0);
    var pts = freqPts(g, lo, hi, function (f) { return resp('lowshelf', lf, 0.707, lg, f) + resp('peaking', mf, mq, mg, f) + resp('highshelf', hf, 0.707, hg, f); }, 90);
    var zeroY = g.y1 - (0 - lo) / (hi - lo) * g.h;
    area(c, pts, zeroY, p.ink, 0.15); path(c, pts, p.ink, 2);
    var nodes = [[lf, lg], [mf, mg], [hf, hg]], i;
    for (i = 0; i < 3; i++) dot(c, g.x0 + lx(nodes[i][0], 20, 20000) * g.w, g.y1 - (clamp(nodes[i][1], lo, hi) - lo) / (hi - lo) * g.h, 4, p.ink, i === 1 ? false : false);
    if (!g.small) txt(c, '+/-24 dB', g.x1 - 2, g.y0 + 9, 'right');
  }
  function meterOf(d, host) { return safe(function () { return host.meter(d.id); }, null) || {}; }
  function safe(fn, dflt) { try { var v = fn(); return v === undefined ? dflt : v; } catch (e) { return dflt; } }
  function grBar(c, x, y0, y1, gr, color, w) {
    var bw = w || 8, lim = 20, v = clamp(-(gr || 0), 0, lim);
    c.strokeStyle = pal().line; c.lineWidth = 1; dash(c, false); c.strokeRect(x + 0.5, y0 + 0.5, bw, y1 - y0);
    c.fillStyle = color; c.fillRect(x + 1, y0 + 1, bw - 1, (y1 - y0 - 1) * v / lim);
  }
  function compOut(x, T, R, K) {
    if (K <= 0) return x <= T ? x : T + (x - T) / R;
    if (2 * (x - T) < -K) return x;
    if (2 * (x - T) > K) return T + (x - T) / R;
    var t = x - T + K / 2; return x + (1 / R - 1) * t * t / (2 * K);
  }
  function dynPlot(c, w, hh, d, host, kind) {
    var p = pal(), g = plot(w, hh, hh < 64), lo = kind === 'lim' ? -36 : -60, side = Math.min(g.h, g.w), sq = { x0: g.x0 + 2, y0: g.y0, w: side, h: side };
    var T = P(d, host, 'threshold'), R = kind === 'lim' ? 20 : P(d, host, 'ratio'), K = kind === 'lim' ? 1 : P(d, host, 'knee'), mk = kind === 'lim' ? P(d, host, 'ceiling') : P(d, host, 'makeup');
    function X(db) { return sq.x0 + (clamp(db, lo, 0) - lo) / -lo * sq.w; } function Y(db) { return sq.y0 + sq.h - (clamp(db, lo, 0) - lo) / -lo * sq.h; }
    c.strokeStyle = p.line; c.lineWidth = 1; dash(c, false); c.strokeRect(sq.x0 + 0.5, sq.y0 + 0.5, sq.w, sq.h);
    line(c, X(lo), Y(lo), X(0), Y(0), p.dim, 1, true);
    line(c, X(T), sq.y0 + sq.h, X(T), sq.y0, p.line, 1);
    if (kind === 'lim') line(c, sq.x0, Y(mk), sq.x0 + sq.w, Y(mk), p.dim, 1, true);
    var clipOn = kind === 'lim' && !!P(d, host, 'clipOn'), clipDb = kind === 'lim' ? P(d, host, 'clip') : 0;
    if (clipOn) line(c, sq.x0, Y(clipDb), sq.x0 + sq.w, Y(clipDb), p.fg, 1, true);
    var pts = sample(80, function (u) { var x = lo + u * -lo, o = compOut(x, T, R, K) + mk; return [X(x), Y(clipOn && o > clipDb ? clipDb : o)]; });
    path(c, pts, p.ink, 2);
    var m = meterOf(d, host), gr = (typeof m.reduction === 'number') ? m.reduction : null;
    if (typeof m.level === 'number' && m.level > 0.001 && gr !== null) {
      var out = 20 * Math.log10(m.level);
      dot(c, X(out - gr - mk), Y(out), 3.5, p.on);
    }
    var bx = sq.x0 + sq.w + 10;
    grBar(c, bx, sq.y0, sq.y0 + sq.h, gr, p.ink, 8);
    if (!g.small) {
      txt(c, 'GR', bx + 4, sq.y0 + sq.h + 10, 'center');
      var tx = bx + 22;
      if (g.x1 - tx > 50) {
        txt(c, kind === 'lim' ? 'threshold ' + Math.round(T * 10) / 10 + ' dB' : 'T ' + Math.round(T * 10) / 10 + ' dB   R ' + (Math.round(R * 10) / 10) + ':1', tx, sq.y0 + 10);
        txt(c, kind === 'lim' ? 'ceiling ' + Math.round(mk * 10) / 10 + ' dB' : 'knee ' + Math.round(K) + ' dB   makeup ' + Math.round(mk * 10) / 10 + ' dB', tx, sq.y0 + 22);
        if (gr !== null) txt(c, 'GR ' + (Math.round(gr * 10) / 10) + ' dB', tx, sq.y0 + 34, 'left', p.fg);
      }
    }
    if (kind === 'lim' && !g.small) {
      var ly = sq.y0 + sq.h - 4, lx0 = bx + 22, lw = g.x1 - lx0;
      if (lw > 40 && typeof m.level === 'number') {
        var ldb = m.level > 0.0001 ? 20 * Math.log10(m.level) : -60;
        c.strokeStyle = p.line; c.lineWidth = 1; c.strokeRect(lx0 + 0.5, ly - 6.5, lw, 7);
        c.fillStyle = p.ink; c.fillRect(lx0 + 1, ly - 6, Math.max(0, (clamp(ldb, -36, 0) + 36) / 36 * (lw - 1)), 6);
        line(c, lx0 + (clamp(mk, -36, 0) + 36) / 36 * lw, ly - 10, lx0 + (clamp(mk, -36, 0) + 36) / 36 * lw, ly + 2, p.fg, 1);
      }
    }
  }
  function heroComp(c, w, hh, d, host) { dynPlot(c, w, hh, d, host, 'comp'); }
  function heroLimiter(c, w, hh, d, host) { dynPlot(c, w, hh, d, host, 'lim'); }
  // ---- effect units on AudioWorklet (E1, engine/worklets/fx-processor.js): comp, truepeak, plate, room
  function heroFxComp(c, w, hh, d, host) { dynPlot(c, w, hh, d, host, 'comp'); }
  // true-peak limiter: output level against input level (input gain, then the ceiling), the gain-reduction bar from the meter
  function heroTruePeak(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), lo = -36, side = Math.min(g.h, g.w), sq = { x0: g.x0 + 2, y0: g.y0, w: side, h: side };
    var ceil = P(d, host, 'ceiling'), gain = P(d, host, 'gain') || 0;
    function X(v) { return sq.x0 + (clamp(v, lo, 0) - lo) / -lo * sq.w; } function Y(v) { return sq.y0 + sq.h - (clamp(v, lo, 0) - lo) / -lo * sq.h; }
    c.strokeStyle = p.line; c.lineWidth = 1; dash(c, false); c.strokeRect(sq.x0 + 0.5, sq.y0 + 0.5, sq.w, sq.h);
    line(c, X(lo), Y(lo), X(0), Y(0), p.dim, 1, true);
    line(c, sq.x0, Y(ceil), sq.x0 + sq.w, Y(ceil), p.fg, 1, true);
    path(c, sample(80, function (u) { var x = lo + u * -lo; return [X(x), Y(Math.min(x + gain, ceil))]; }), p.ink, 2);
    var m = meterOf(d, host), gr = (typeof m.reduction === 'number') ? m.reduction : null, bx = sq.x0 + sq.w + 10;
    grBar(c, bx, sq.y0, sq.y0 + sq.h, gr, p.ink, 8);
    if (!g.small) {
      txt(c, 'GR', bx + 4, sq.y0 + sq.h + 10, 'center');
      var tx = bx + 22;
      if (g.x1 - tx > 50) {
        txt(c, 'ceiling ' + Math.round(ceil * 100) / 100 + ' dBTP', tx, sq.y0 + 10);
        txt(c, 'gain +' + Math.round(gain * 10) / 10 + ' dB   look ' + Math.round(P(d, host, 'lookahead') * 10000) / 10 + ' ms', tx, sq.y0 + 22);
        if (gr !== null) txt(c, 'GR ' + (Math.round(gr * 10) / 10) + ' dB', tx, sq.y0 + 34, 'left', p.fg);
      }
    }
  }
  // plate / room: the decay in dB against time (straight lines: the low band falls 60 dB in `decay`, the band at `damping`
  // twice as fast, as the units are designed), pre-delay marked, the mix as a bar
  function heroFxVerb(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), pre = P(d, host, 'predelay') || 0, dec = P(d, host, 'decay'), damp = P(d, host, 'damping'), mix = P(d, host, 'mix');
    var T = pre + dec * 1.15;
    function X(t) { return g.x0 + clamp(t / T, 0, 1) * g.w; } function Y(db) { return g.y0 + clamp(-db / 66, 0, 1) * g.h; }
    var lo = sample(60, function (u) { var t = u * T; return [X(t), t < pre ? g.y1 : Y(-60 * (t - pre) / dec)]; });
    var hi = sample(60, function (u) { var t = u * T; return [X(t), t < pre ? g.y1 : Y(-120 * (t - pre) / dec)]; });
    area(c, lo, g.y1, p.ink, 0.15); path(c, lo, p.ink, 2); path(c, hi, p.dim, 1, true);
    line(c, X(pre), g.y0, X(pre), g.y1, p.dim, 1, true);
    line(c, g.x0, Y(-60), g.x1, Y(-60), p.line, 1, true);
    c.globalAlpha = 0.12 + mix * 0.5; c.fillStyle = p.fg; c.fillRect(g.x1 - 6, g.y1 - mix * g.h, 4, mix * g.h); c.globalAlpha = 1;
    if (!g.small) { txt(c, 'RT60 ' + (Math.round(dec * 100) / 100) + ' s', g.x1 - 10, g.y0 + 9, 'right'); txt(c, 'pre ' + Math.round(pre * 1000) + ' ms   half RT at ' + fhz(damp) + ' Hz', g.x0 + 2, g.y1 + 10); }
  }
  function heroDuck(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), depth = P(d, host, 'depth'), att = P(d, host, 'attack'), hold = P(d, host, 'hold'), rel = P(d, host, 'release');
    var len = att + hold + rel, T = len * 1.5, t0 = len * 0.15, barW = 10;
    var gw = g.w - barW - 6;
    function X(t) { return g.x0 + t / T * gw; } function Y(v) { return g.y1 - v * g.h * 0.9 - g.h * 0.05; }
    var lo = 1 - depth, db = P(d, host, 'curve') === 'db' && lo > 0;
    var pts = [[X(0), Y(1)], [X(t0), Y(1)], [X(t0 + att), Y(lo)], [X(t0 + att + hold), Y(lo)]];
    if (db) for (var ri = 1; ri < 24; ri++) pts.push([X(t0 + att + hold + rel * ri / 24), Y(lo * Math.pow(1 / lo, ri / 24))]);
    pts.push([X(t0 + len), Y(1)], [X(T), Y(1)]);
    line(c, g.x0, Y(1), g.x0 + gw, Y(1), p.line, 1, true);
    var fillPts = pts.slice(); area(c, fillPts, Y(1), p.ink, 0.2); path(c, pts, p.ink, 2);
    var live = safe(function () { return d.ref.node.gain.value; }, null);
    if (typeof live !== 'number') { var m = meterOf(d, host); live = (typeof m.reduction === 'number') ? Math.pow(10, m.reduction / 20) : null; }
    var bx = g.x1 - barW;
    c.strokeStyle = p.line; c.lineWidth = 1; dash(c, false); c.strokeRect(bx + 0.5, g.y0 + 0.5, barW, g.h);
    if (typeof live === 'number') { c.fillStyle = p.ink; c.fillRect(bx + 1, g.y1 - clamp(live, 0, 1) * g.h, barW - 1, clamp(live, 0, 1) * g.h); }
    if (!g.small) {
      txt(c, 'depth ' + Math.round(depth * 100) + '%', X(t0 + att + hold / 2), Y(1 - depth) + 11, 'center');
      txt(c, 'trigger: kick  release ' + (db ? 'in dB' : 'linear'), g.x0 + 2, g.y1 + 10); txt(c, Math.round(att * 1000) + ' / ' + Math.round(hold * 1000) + ' / ' + Math.round(rel * 1000) + ' ms', g.x0 + gw, g.y1 + 10, 'right');
    }
  }
  function heroWidener(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), width = P(d, host, 'width'), cx = g.x0 + g.w / 2, by = g.y1, R = Math.min(g.h * 0.95, g.w * 0.3);
    var th = Math.min(width, 3) / 3 * (Math.PI / 2) * 0.95, i;
    for (i = 1; i <= 2; i++) { c.beginPath(); c.arc(cx, by, R * i / 2, Math.PI * 1.08, Math.PI * 1.92); c.strokeStyle = p.line; c.lineWidth = 1; dash(c, false); c.stroke(); }
    var a0 = -Math.PI / 2 - th, a1 = -Math.PI / 2 + th;
    c.beginPath(); c.moveTo(cx, by); c.arc(cx, by, R, a0, a1); c.closePath(); c.globalAlpha = 0.2; c.fillStyle = p.ink; c.fill(); c.globalAlpha = 1;
    line(c, cx, by, cx, by - R, p.dim, 1.5);
    line(c, cx, by, cx + Math.cos(a0) * R, by + Math.sin(a0) * R, p.ink, 2); line(c, cx, by, cx + Math.cos(a1) * R, by + Math.sin(a1) * R, p.ink, 2);
    var m = meterOf(d, host);
    if (typeof m.correlation === 'number') {
      var cw = Math.min(g.w * 0.3, 120), bx = g.x1 - cw, y = g.y1 - 4;
      line(c, bx, y, bx + cw, y, p.line, 3); dot(c, bx + (m.correlation + 1) / 2 * cw, y, 3, p.on);
      if (!g.small) txt(c, 'corr', bx, y - 6);
    }
    var mb = P(d, host, 'monoBelow') || 0;
    if (!g.small) txt(c, (width === 0 ? 'mono' : 'width ' + (Math.round(width * 100) / 100)) + (mb > 0 ? '  mono below ' + Math.round(mb) + ' Hz' : ''), cx, g.y1 + 10, 'center');
  }
  // bandwidth (E1, ruling 19): three bands on a log frequency axis split at the two crossovers; per band, the width as the
  // height of a solid bar (1 = the dashed line, 0 = the floor, 3 = the top), the decorrelation as a lighter bar above it, and
  // the band's live L/R correlation (worklet meter, rho) as a dot on a -1..+1 scale under the band; mono below shaded
  function heroBandwidth(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), xl = P(d, host, 'xLow'), xh = Math.max(P(d, host, 'xHigh'), xl * 1.25), mb = P(d, host, 'monoBelow') || 0;
    var ms = g.small ? 0 : 10, gh = g.h - ms, i;
    function X(f) { return g.x0 + lx(f, 20, 20000) * g.w; }
    function Y(v) { return g.y0 + gh - clamp(v, 0, 3) / 3 * gh; }
    var edges = [20, xl, xh, 20000], names = ['low', 'mid', 'high'];
    var m = safe(function () { return d.ref && d.ref.node ? d.ref.node : null; }, null), rho = m && m.rho ? m.rho : null;
    if (mb > 0) { c.globalAlpha = 0.12; c.fillStyle = p.dim; c.fillRect(X(20), g.y0, X(mb) - X(20), gh); c.globalAlpha = 1; }
    line(c, g.x0, Y(1), g.x1, Y(1), p.line, 1, true);
    for (i = 0; i < 3; i++) {
      var a = X(edges[i]) + 2, b = X(edges[i + 1]) - 2, wd = P(d, host, names[i] + 'Width'), dc = P(d, host, names[i] + 'Decor') || 0;
      c.globalAlpha = 0.35; c.fillStyle = p.ink; c.fillRect(a, Y(wd), b - a, Y(0) - Y(wd)); c.globalAlpha = 1;
      line(c, a, Y(wd), b, Y(wd), p.ink, 2);
      if (dc > 0) { var top = Y(wd) - dc * gh * 0.25; c.globalAlpha = 0.25; c.fillStyle = p.fg; c.fillRect(a, top, b - a, Y(wd) - top); c.globalAlpha = 1; }
      if (ms) {
        var y = g.y1 - 2, r = rho && typeof rho[i] === 'number' ? rho[i] : null;
        line(c, a, y, b, y, p.line, 3);
        if (r !== null) dot(c, a + (r + 1) / 2 * (b - a), y, 3, p.on);
        if (b - a > 40) txt(c, names[i] + (r !== null ? ' ' + (Math.round(r * 100) / 100) : ''), (a + b) / 2, y - 5, 'center');
      }
    }
    line(c, X(xl), g.y0, X(xl), g.y1, p.fg, 1); line(c, X(xh), g.y0, X(xh), g.y1, p.fg, 1);
    if (!g.small) txt(c, fhz(xl) + ' Hz  |  ' + fhz(xh) + ' Hz' + (mb > 0 ? '   mono below ' + Math.round(mb) + ' Hz' : ''), g.x0 + 2, g.y1 + 10);
  }
  function heroChorus(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), rate = P(d, host, 'rate'), depth = P(d, host, 'depth') * 1000, mix = P(d, host, 'mix'), T = Math.min(2 / rate, 4);
    var base = P(d, host, 'base') || 14, inv = !!P(d, host, 'invert'), lo = Math.max(0, base - 8), hi = base * 1.5 + 8, bar = g.small ? 0 : 6, gh = g.h - bar;
    function Y(ms) { return g.y0 + gh - (ms - lo) / (hi - lo) * gh; }
    path(c, sample(100, function (u) { return [g.x0 + u * g.w, Y(base + depth * Math.sin(u * T * rate * TAU))]; }), p.ink, 2);
    path(c, sample(100, function (u) { return [g.x0 + u * g.w, Y(base * 1.5 - depth * Math.sin(u * T * rate * TAU))]; }), p.dim, 2, inv ? true : undefined);
    if (bar) { c.strokeStyle = p.line; c.lineWidth = 1; c.strokeRect(g.x0 + 0.5, g.y1 - 3.5, g.w, 5); c.fillStyle = p.ink; c.fillRect(g.x0 + 1, g.y1 - 3, g.w * mix, 4); }
    if (!g.small) txt(c, (Math.round(rate * 100) / 100) + ' Hz   depth ' + (Math.round(depth * 10) / 10) + ' ms   base ' + (Math.round(base * 10) / 10) + ' ms   mix ' + Math.round(mix * 100) + '%' + (inv ? '   inverted' : ''), g.x0 + 2, g.y1 + 10);
  }
  function heroDecor(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), t = P(d, host, 'time'), T = 0.05, mid = g.y0 + g.h / 2;
    line(c, g.x0, mid, g.x1, mid, p.line, 1);
    var x = g.x0 + t / T * g.w;
    line(c, g.x0 + 2, mid, g.x0 + 2, mid - g.h * 0.42, p.ink, 3); line(c, x, mid, x, mid + g.h * 0.42, p.fg, 3);
    line(c, g.x0 + 2, mid - g.h * 0.42, x, mid - g.h * 0.42, p.dim, 1, true);
    if (!g.small) { txt(c, 'L = input', g.x0 + 8, g.y0 + 9); txt(c, 'R = input + ' + (Math.round(t * 10000) / 10) + ' ms', g.x1, g.y1 + 10, 'right'); }
  }
  function heroChannel(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), gain = P(d, host, 'gain'), pan = P(d, host, 'pan'), mute = !!P(d, host, 'mute'), m = meterOf(d, host);
    var lvl = typeof m.level === 'number' ? clamp(m.level, 0, 1) : 0, ldb = lvl > 0.0006 ? 20 * Math.log10(lvl) : -60;
    var mh = Math.max(6, g.h * 0.32), y = g.y0 + 2;
    c.strokeStyle = p.line; c.lineWidth = 1; dash(c, false); c.strokeRect(g.x0 + 0.5, y + 0.5, g.w, mh);
    c.fillStyle = mute ? p.dim : p.ink; c.fillRect(g.x0 + 1, y + 1, (clamp(ldb, -60, 0) + 60) / 60 * (g.w - 1), mh - 1);
    var gx = g.x0 + clamp(gain / 2, 0, 1) * g.w, gy = y + mh + 6 + (g.small ? 0 : 2);
    line(c, g.x0, gy, g.x1, gy, p.line, 2); line(c, g.x0 + g.w / 2, gy - 4, g.x0 + g.w / 2, gy + 4, p.dim, 1); dot(c, gx, gy, 3.5, p.ink);
    var py = gy + (g.small ? 9 : 14);
    line(c, g.x0, py, g.x1, py, p.line, 2); line(c, g.x0 + g.w / 2, py - 4, g.x0 + g.w / 2, py + 4, p.dim, 1); dot(c, g.x0 + (pan + 1) / 2 * g.w, py, 3.5, p.fg);
    if (!g.small) { txt(c, 'gain ' + (Math.round(gain * 100) / 100) + (mute ? '  muted' : ''), g.x0, g.y1 + 10); txt(c, 'pan ' + (Math.round(pan * 100) / 100), g.x1, g.y1 + 10, 'right'); }
  }

  // ------------------------------------------------------------------ sampler
  // The buffer comes from host.buffer(id) and the list from host.audio() (an array of {id, name, duration}); with no buffer, the hero shows a flat line and "no sample" (the handles and the controls still work).
  function bufferOf(d, host, id) {
    if (!id) return null;
    var b = (host && typeof host.buffer === 'function') ? safe(function () { return host.buffer(id); }, null) : null;
    return (b && b.getChannelData) ? b : null;
  }
  function audioList(host) {
    var a = safe(function () { return host.audio(); }, null), out = [], k;
    if (!a || !a.length) return out;
    for (k = 0; k < a.length; k++) out.push({ id: a[k].id, name: a[k].name, duration: a[k].duration });
    return out;
  }
  function audioInfo(host, id) { var l = audioList(host), i; for (i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  var PEAKS = [];
  function peaksOf(buf, n) {
    var i, hit;
    for (i = 0; i < PEAKS.length; i++) if (PEAKS[i].buf === buf && PEAKS[i].n === n) return PEAKS[i].data;
    var ch = buf.getChannelData(0), len = ch.length, step = Math.max(1, Math.floor(len / n)), data = [], x, j, mn, mx, v, stride = Math.max(1, Math.floor(step / 48));
    for (x = 0; x < n; x++) {
      mn = 0; mx = 0;
      for (j = x * step; j < (x + 1) * step && j < len; j += stride) { v = ch[j]; if (v < mn) mn = v; if (v > mx) mx = v; }
      data.push([mn, mx]);
    }
    hit = { buf: buf, n: n, data: data }; PEAKS.push(hit); if (PEAKS.length > 8) PEAKS.shift();
    return data;
  }
  // ---- program path: shared state per device (selection, a drag in progress), program cache, region geometry
  var SEL = {};                                   // device.id -> {sel: [region indices], drag: {index, field, value}|null, ver}
  function selOf(d) { return SEL[d.id] || (SEL[d.id] = { sel: [0], drag: null, ver: 0 }); }
  var GVER = 0, WATCHED = [], PCACHE = {};
  function watch(host) {
    if (!host || typeof host.on !== 'function' || WATCHED.indexOf(host) >= 0) return;
    WATCHED.push(host);
    safe(function () { host.on('program', function () { GVER++; }); host.on('document', function () { GVER++; }); });
  }
  function progOf(d, host) {
    var id = P(d, host, 'program');
    if (!id || !host || typeof host.program !== 'function') return null;
    watch(host);
    var c = PCACHE[id], t = Date.now();
    if (c && c.gver === GVER && t - c.t < 500) return c.prog;
    var prog = safe(function () { return host.program(id); }, null);
    PCACHE[id] = { gver: GVER, t: t, prog: prog };
    return prog;
  }
  function selIndex(d, prog) {
    var s = selOf(d), i;
    s.sel = s.sel.filter(function (x) { return x >= 0 && x < prog.regions.length; });
    if (!s.sel.length && prog.regions.length) s.sel = [0];
    return s.sel.length ? s.sel[0] : -1;
  }
  function regionOf(d, prog, i) {          // the region with a drag in progress applied
    var r = prog.regions[i], s = selOf(d);
    if (s.drag && s.drag.index === i) { r = Object.assign({}, r); r[s.drag.field] = s.drag.value; }
    return r;
  }
  function totalFrames(buf, info) {
    var rate = (info && info.meta && info.meta.rate) || buf.sampleRate || 44100;
    return Math.max(1, (buf.duration || (buf.length / (buf.sampleRate || 44100))) * rate);
  }
  function sampleColors(colors) {
    return { ink: colors.ink, dim: colors.famDim || colors.dim, wash: colors.wash, fg: colors.fg, line: colors.line, bg: colors.panel || colors.bg, on: colors.on, dashed: false };
  }
  function drawWave(c, g, buf, rev, color) {
    var n = Math.max(32, Math.min(400, Math.round(g.w))), pk = peaksOf(buf, n), amp = g.h * 0.46, mid = g.y0 + g.h / 2, i;
    c.beginPath();
    for (i = 0; i < n; i++) { var q = pk[rev ? n - 1 - i : i], x = g.x0 + (i + 0.5) / n * g.w; c.moveTo(x, mid - q[1] * amp - 0.5); c.lineTo(x, mid - q[0] * amp + 0.5); }
    c.strokeStyle = color; c.lineWidth = Math.max(1, g.w / n); dash(c, false); c.stroke();
  }
  function flag(c, x, y, right, color) { line(c, x, y, x, y + 14, color, 2); c.fillStyle = color; c.fillRect(right ? x - 7 : x, y, 7, 8); }

  function heroSampler(c, w, hh, d, host) {
    var prog = progOf(d, host);
    if (prog && prog.regions.length) return heroProgram(c, w, hh, d, host, prog);
    var p = pal(), g = plot(w, hh, hh < 64), id = P(d, host, 'buffer'), s = P(d, host, 'start') || 0, e = P(d, host, 'end') || 1, rev = P(d, host, 'reverse') >= 0.5, loop = P(d, host, 'loop') >= 0.5;
    var buf = bufferOf(d, host, id), info = audioInfo(host, id), dur = (buf && buf.duration) || (info && info.duration) || 0, mid = g.y0 + g.h / 2;
    line(c, g.x0, mid, g.x1, mid, p.line, 1);
    if (buf) drawWave(c, g, buf, rev, p.ink);
    else if (!g.small) txt(c, id ? 'sample not loaded' : 'no sample', g.x0 + g.w / 2, mid - 6, 'center');
    var xs = g.x0 + s * g.w, xe = g.x0 + e * g.w;
    c.globalAlpha = 0.55; c.fillStyle = p.bg; c.fillRect(g.x0, g.y0, Math.max(0, xs - g.x0), g.h); c.fillRect(xe, g.y0, Math.max(0, g.x1 - xe), g.h); c.globalAlpha = 1;
    if (dur > 0) {
      var att = P(d, host, 'attack') || 0, rel = P(d, host, 'release') || 0, span = (e - s) * dur, fa = clamp(att / Math.max(span, 1e-6), 0, 0.5), fr = clamp(rel / Math.max(span, 1e-6), 0, 0.5);
      path(c, [[xs, g.y1], [xs + fa * (xe - xs), g.y0 + 2], [xe - fr * (xe - xs), g.y0 + 2], [xe, g.y1]], p.fg, 1, true);
    }
    [xs, xe].forEach(function (hx, k) { line(c, hx, g.y0, hx, g.y1, p.fg, 2); c.fillStyle = p.fg; c.fillRect(k === 0 ? hx : hx - 7, g.y0, 7, 10); });
    if (!g.small) {
      txt(c, 'start ' + Math.round(s * 100) + '%   end ' + (P(d, host, 'end') ? Math.round(e * 100) + '%' : 'whole'), g.x0 + 2, g.y1 + 10);
      txt(c, (dur ? (Math.round(dur * 100) / 100) + ' s   ' : '') + (P(d, host, 'pitch') ? 'pitch ' + (Math.round(P(d, host, 'pitch') * 10) / 10) + ' st   ' : '') + (loop ? 'loop' : ''), g.x1, g.y1 + 10, 'right');
    }
  }

  // the handles of the selected region: offset, end, and (for looping regions) loop start and end, in fractions of the file
  function regionHandles(r, total) {
    var hs = [{ field: 'offset', frac: clamp((r.offset || 0) / total, 0, 1) }, { field: 'end', frac: r.end ? clamp(r.end / total, 0, 1) : 1 }];
    if ((r.loop === 'continuous' || r.loop === 'sustain') && r.loopEnd > 0) { hs.push({ field: 'loopStart', frac: clamp((r.loopStart || 0) / total, 0, 1) }); hs.push({ field: 'loopEnd', frac: clamp(r.loopEnd / total, 0, 1) }); }
    return hs;
  }
  function heroProgram(c, w, hh, d, host, prog) {
    var p = pal(), g = plot(w, hh, hh < 64), i = selIndex(d, prog), r = regionOf(d, prog, i), buf = bufferOf(d, host, r.buffer), info = audioInfo(host, r.buffer), mid = g.y0 + g.h / 2;
    line(c, g.x0, mid, g.x1, mid, p.line, 1);
    if (!buf) { if (!g.small) txt(c, r.buffer ? 'sample "' + r.buffer + '" not loaded' : 'no sample', g.x0 + g.w / 2, mid - 6, 'center'); }
    else {
      drawWave(c, g, buf, !!r.reverse, p.ink);
      var tot = totalFrames(buf, info), hs = regionHandles(r, tot), X = function (f) { return g.x0 + f * g.w; };
      var o = hs[0].frac, en = hs[1].frac;
      c.globalAlpha = 0.55; c.fillStyle = p.bg; c.fillRect(g.x0, g.y0, Math.max(0, X(o) - g.x0), g.h); c.fillRect(X(en), g.y0, Math.max(0, g.x1 - X(en)), g.h); c.globalAlpha = 1;
      if (hs.length > 2) {
        var ls = hs[2].frac, le = hs[3].frac, rate = (info && info.meta && info.meta.rate) || buf.sampleRate || 44100, xf = clamp((r.xfade || 0) * rate / tot, 0, le - ls);
        c.globalAlpha = 0.12; c.fillStyle = p.ink; c.fillRect(X(ls), g.y0, X(le) - X(ls), g.h); c.globalAlpha = 1;
        if (xf > 0) { c.beginPath(); c.moveTo(X(le) - xf * g.w, g.y1); c.lineTo(X(le), g.y1); c.lineTo(X(le), g.y0); c.closePath(); c.globalAlpha = 0.35; c.fillStyle = p.fg; c.fill(); c.globalAlpha = 1; }
        flag(c, X(ls), g.y1 - 14, false, p.ink); flag(c, X(le), g.y1 - 14, true, p.ink);
      }
      flag(c, X(o), g.y0, false, p.fg); flag(c, X(en), g.y0, true, p.fg);
      var lh = safe(function () { return d.ref._lastHit; }, null), now = safe(function () { return host.context().currentTime; }, null);
      if (lh && lh.region === i && typeof lh.t0 === 'number' && now != null) {
        var fr = o + (now - lh.t0) * (lh.rate || 1) * (buf.sampleRate || 44100) / tot;
        if (fr >= o && fr <= en) line(c, X(fr), g.y0, X(fr), g.y1, p.on, 1);
      }
      if (!g.small) txt(c, (Math.round((buf.duration || 0) * 100) / 100) + ' s   ' + (r.loop || 'none'), g.x1, g.y1 + 10, 'right');
    }
    if (!g.small) txt(c, prog.name + '   region ' + (i + 1) + '/' + prog.regions.length + '   keys ' + r.lokey + '..' + r.hikey, g.x0 + 2, g.y1 + 10);
  }

  function samplerPointer(phase, pt, d, host, api, st) {
    var g = plot(pt.w, pt.h, pt.h < 64), prog = progOf(d, host);
    if (prog && prog.regions.length) return programPointer(phase, pt, g, d, host, api, st, prog);
    var s = P(d, host, 'start') || 0, e = P(d, host, 'end') || 1;
    if (phase === 'down') {
      var xs = g.x0 + s * g.w, xe = g.x0 + e * g.w, ds = Math.abs(pt.x - xs), de = Math.abs(pt.x - xe);
      if (Math.min(ds, de) > 12) return null;
      return { which: ds < de ? 'start' : (de < ds ? 'end' : (pt.x < xs ? 'start' : 'end')) };
    }
    if (phase === 'move' && st) {
      var v = clamp((pt.x - g.x0) / g.w, 0, 1);
      if (st.which === 'start') api.write('start', Math.min(v, e - 0.001));
      else { var ev = Math.max(v, s + 0.001); api.write('end', ev >= 0.995 ? 0 : ev); }
    }
    return st || null;
  }
  // drag a region handle: preview while dragging, one setRegion (one undo step) on release
  function programPointer(phase, pt, g, d, host, api, st, prog) {
    var i = selIndex(d, prog), s = selOf(d);
    if (phase === 'down') {
      var r = prog.regions[i], buf = bufferOf(d, host, r.buffer);
      if (!buf) return null;
      var tot = totalFrames(buf, audioInfo(host, r.buffer)), hs = regionHandles(r, tot), best = null, bd = 12;
      hs.forEach(function (hd) { var dd = Math.abs(pt.x - (g.x0 + hd.frac * g.w)); if (dd < bd) { bd = dd; best = hd; } });
      return best ? { field: best.field, index: i, tot: tot, id: P(d, host, 'program') } : null;
    }
    if (!st) return null;
    var f = clamp((pt.x - g.x0) / g.w, 0, 1), cur = regionOf(d, prog, st.index), val;
    if (phase === 'move') {
      var fr = Math.round(f * st.tot);
      if (st.field === 'end') val = f >= 0.995 ? 0 : Math.max(fr, (cur.offset || 0) + 1);
      else if (st.field === 'offset') val = Math.min(fr, (cur.end || st.tot) - 1);
      else if (st.field === 'loopStart') val = Math.min(fr, cur.loopEnd - 1);
      else val = Math.max(fr, (cur.loopStart || 0) + 1);
      s.drag = { index: st.index, field: st.field, value: val };
      s.ver++; api.redraw();
    } else if (phase === 'up') {
      var dr = s.drag; s.drag = null; s.ver++;
      if (dr) { var patch = {}; patch[dr.field] = dr.value; safe(function () { host.editor().setRegion(st.id, dr.index, patch); host.commit(); }); }
      api.redraw();
    }
    return st;
  }
  function bufferOptions(d, host) {
    var out = [{ value: '', label: '(none)' }], l = audioList(host), i;
    for (i = 0; i < l.length; i++) out.push({ value: l[i].id, label: l[i].name || String(l[i].id) });
    var cur = P(d, host, 'buffer');
    if (cur && !l.some(function (x) { return x.id === cur; })) out.push({ value: cur, label: cur + ' (missing)' });
    return out;
  }
  function programOptions(d, host) {
    var out = [{ value: '', label: '(single sample)' }], l = safe(function () { return host.programs(); }, []) || [], i;
    for (i = 0; i < l.length; i++) out.push({ value: l[i].id, label: (l[i].name || l[i].id) + (l[i].missing ? ' (' + l[i].missing + ' missing)' : '') });
    var cur = P(d, host, 'program');
    if (cur && !l.some(function (x) { return x.id === cur; })) out.push({ value: cur, label: cur + ' (missing)' });
    return out;
  }
  function assignProgram(v, d, host) { if (typeof host.assignProgram === 'function') host.assignProgram(d.track, v || ''); else host.setParam(d.pathPrefix + '.program', v || ''); }

  // ---- zone map: 128 keys x 127 velocities, regions as rectangles (window density, program path)
  var ZONE_STRIP = 14;
  function zoneRects(prog, w, gh) {
    return prog.regions.map(function (r, i) {
      var off = (r.seqLen > 1 ? 2 * (r.seq - 1) : 0), lo = Math.max(0, r.lokey);
      return { i: i, x0: lo / 128 * w + off, x1: (r.hikey + 1) / 128 * w + off, y0: (127 - r.hivel) / 127 * gh + off, y1: (128 - r.lovel) / 127 * gh + off };
    });
  }
  function zoneDraw(c, w, hh, d, host, colors) {
    Faces.palette = sampleColors(colors || {});
    var p = pal(), prog = progOf(d, host), gh = hh - ZONE_STRIP, k, s = selOf(d);
    c.fillStyle = p.wash; c.fillRect(0, 0, w, hh);
    for (k = 0; k < 128; k += 12) { var x = k / 128 * w; line(c, x, 0, x, gh, p.line, 1); if (w > 300) txt(c, 'C' + (k / 12 - 1), x + 2, gh - 3); }
    line(c, 0, gh + 0.5, w, gh + 0.5, p.line, 1);
    if (!prog) { txt(c, 'no program: choose one in SOURCE, or load, map or slice', w / 2, gh / 2, 'center'); return; }
    var lh = safe(function () { return d.ref._lastHit; }, null), now = safe(function () { return host.context().currentTime; }, null);
    zoneRects(prog, w, gh).forEach(function (q) {
      var r = regionOf(d, prog, q.i), rect = q;
      if (s.drag && s.drag.index === q.i) rect = zoneRects({ regions: [r] }, w, gh)[0];
      var missing = !bufferOf(d, host, r.buffer), sel = s.sel.indexOf(q.i) >= 0, hit = lh && lh.region === q.i && now != null && typeof lh.t0 === 'number' && now - lh.t0 < 0.15;
      c.globalAlpha = hit ? 0.8 : (missing ? 0.12 : 0.32); c.fillStyle = hit ? p.on : p.ink; c.fillRect(rect.x0, rect.y0, rect.x1 - rect.x0, rect.y1 - rect.y0); c.globalAlpha = 1;
      if (missing) for (var hx = rect.x0 - (rect.y1 - rect.y0); hx < rect.x1; hx += 6) {
        var ax = Math.max(rect.x0, hx), ay = rect.y1 - (ax - hx), bx = Math.min(rect.x1, hx + (rect.y1 - rect.y0)), by = rect.y1 - (bx - hx);
        if (bx > ax) line(c, ax, Math.min(ay, rect.y1), bx, Math.max(by, rect.y0), p.dim, 1);
      }
      c.strokeStyle = sel ? p.fg : p.ink; c.lineWidth = sel ? 2 : 1; dash(c, false); c.strokeRect(rect.x0 + 0.5, rect.y0 + 0.5, rect.x1 - rect.x0, rect.y1 - rect.y0);
      var rx = (r.root + 0.5) / 128 * w; line(c, rx, gh + 2, rx, hh - 2, sel ? p.fg : p.ink, 2);
    });
  }
  function zoneMap(api) {
    var W = root.Widgets, d = api.device, host = api.host;
    if (!W || typeof W.curve !== 'function') return null;
    var cw = Math.max(200, api.width), ch = 150, el = document.createElement('div'), st = { w: cw, h: ch }, drag = null;
    var cv = W.curve({ width: cw, height: ch, draw: function (c, w, hh, colors) { zoneDraw(c, w, hh, d, host, colors); } });
    el.className = 'face-section hv-zone'; el.style.flex = '1 1 100%';
    var title = document.createElement('h4'); title.className = 'face-section-title'; title.textContent = 'zones (key by velocity)';
    el.appendChild(title); el.appendChild(cv.el);
    function where(ev) { var r = cv.el.getBoundingClientRect ? cv.el.getBoundingClientRect() : { left: 0, top: 0 }; return { x: (ev.clientX || 0) - r.left, y: (ev.clientY || 0) - r.top }; }
    function mk(ev, hitIdx) { return where(ev); }
    cv.el.addEventListener('pointerdown', function (ev) {
      if (ev.button) return;
      var prog = progOf(d, host); if (!prog) return;
      var pt = where(ev), gh = st.h - ZONE_STRIP, rects = zoneRects(prog, st.w, gh), hit = null, i, s = selOf(d);
      for (i = rects.length - 1; i >= 0; i--) if (pt.x >= rects[i].x0 - 4 && pt.x <= rects[i].x1 + 4 && pt.y >= rects[i].y0 - 4 && pt.y <= rects[i].y1 + 4 && pt.y <= gh) { hit = rects[i]; break; }
      if (!hit) { if (!ev.shiftKey) { s.sel = []; s.ver++; } return; }
      var edges = [['lokey', Math.abs(pt.x - hit.x0)], ['hikey', Math.abs(pt.x - hit.x1)], ['hivel', Math.abs(pt.y - hit.y0)], ['lovel', Math.abs(pt.y - hit.y1)]].sort(function (a, b) { return a[1] - b[1]; });
      if (s.sel.indexOf(hit.i) >= 0 && edges[0][1] <= 4) { drag = { index: hit.i, field: edges[0][0], gh: gh, id: P(d, host, 'program') }; if (cv.el.setPointerCapture && ev.pointerId != null) safe(function () { cv.el.setPointerCapture(ev.pointerId); }); return; }
      var at = s.sel.indexOf(hit.i);
      if (ev.shiftKey) { if (at >= 0) s.sel.splice(at, 1); else s.sel.push(hit.i); } else s.sel = [hit.i];
      s.ver++; cv.redraw();
    });
    cv.el.addEventListener('pointermove', function (ev) {
      if (!drag) return;
      var pt = where(ev), s = selOf(d), prog = progOf(d, host), r = prog && prog.regions[drag.index], val;
      if (!r) return;
      if (drag.field === 'lokey') val = clamp(Math.floor(pt.x / st.w * 128), 0, r.hikey);
      else if (drag.field === 'hikey') val = clamp(Math.floor(pt.x / st.w * 128), Math.max(0, r.lokey), 127);
      else if (drag.field === 'hivel') val = clamp(127 - Math.floor(pt.y / drag.gh * 127), r.lovel, 127);
      else val = clamp(128 - Math.round(pt.y / drag.gh * 127), 1, r.hivel);
      s.drag = { index: drag.index, field: drag.field, value: val }; s.ver++; cv.redraw();
    });
    function end() {
      if (!drag) return;
      var s = selOf(d), dr = s.drag, id = drag.id; drag = null; s.drag = null; s.ver++;
      if (dr) { var patch = {}; patch[dr.field] = dr.value; safe(function () { host.editor().setRegion(id, dr.index, patch); host.commit(); }); }
      cv.redraw();
    }
    cv.el.addEventListener('pointerup', end); cv.el.addEventListener('pointercancel', end);
    var last = '';
    return { el: el, update: function () { var s = selOf(d), sg = GVER + ':' + s.ver + ':' + JSON.stringify(s.sel) + ':' + P(d, host, 'program'); var lh = safe(function () { return d.ref._lastHit; }, null); if (sg !== last || lh) { last = sg; cv.redraw(); } },
             resize: function (w) { st.w = Math.max(200, w | 0); if (cv.resize) cv.resize(st.w, st.h); }, zone: cv, rects: function () { var pr = progOf(d, host); return pr ? zoneRects(pr, st.w, st.h - ZONE_STRIP) : []; } };
  }

  // ---- region panel: edits the selected region(s) through the document (setRegion), not setParam
  var REGION_NUM = [['root', 0, 127, 1], ['lokey', 0, 127, 1], ['hikey', 0, 127, 1], ['lovel', 1, 127, 1], ['hivel', 1, 127, 1], ['tune', -100, 100, 1], ['gain', -24, 24, 0.1], ['pan', -1, 1, 0.05], ['xfade', 0, 5, 0.001], ['seq', 1, 16, 1], ['seqLen', 1, 16, 1]];
  function regionPanel(api) {
    var d = api.device, host = api.host, doc = document, el = doc.createElement('section'), fields = {}, last = '';
    el.className = 'face-section hv-region'; el.style.flex = '1 1 100%';
    var title = doc.createElement('h4'); title.className = 'face-section-title'; title.textContent = 'region'; el.appendChild(title);
    var row = doc.createElement('div'); row.className = 'face-controls'; el.appendChild(row);
    function targets() { var prog = progOf(d, host); if (!prog) return []; selIndex(d, prog); return selOf(d).sel.slice(); }
    function apply(patch) {
      var prog = progOf(d, host), id = P(d, host, 'program'), t = targets(), ed = safe(function () { return host.editor(); }, null);
      if (!prog || !ed || !t.length) return;
      var run = function () { t.forEach(function (i) { ed.setRegion(id, i, patch); }); };
      if (typeof ed.group === 'function') ed.group(run); else run();
      safe(function () { host.commit(); });
      selOf(d).ver++;
    }
    function labelled(name, input) { var l = doc.createElement('label'); l.className = 'hv-regfield'; l.style.display = 'flex'; l.style.flexDirection = 'column'; l.style.fontSize = '10px'; var s = doc.createElement('span'); s.textContent = name; l.appendChild(s); l.appendChild(input); row.appendChild(l); }
    REGION_NUM.forEach(function (f) {
      var inp = doc.createElement('input'); inp.type = 'number'; inp.min = f[1]; inp.max = f[2]; inp.step = f[3]; inp.style.width = '64px'; inp.style.background = 'var(--panel-raised)'; inp.style.color = 'var(--fg)'; inp.style.border = '1px solid var(--line)'; inp.setAttribute('aria-label', f[0]);
      inp.addEventListener('change', function () { var v = parseFloat(inp.value); if (v === v) { var patch = {}; patch[f[0]] = clamp(v, f[1], f[2]); apply(patch); } });
      fields[f[0]] = inp; labelled(f[0], inp);
    });
    ['group', 'offBy'].forEach(function (n) {
      var inp = doc.createElement('input'); inp.type = 'text'; inp.style.width = '64px'; inp.style.background = 'var(--panel-raised)'; inp.style.color = 'var(--fg)'; inp.style.border = '1px solid var(--line)'; inp.setAttribute('aria-label', n);
      inp.addEventListener('change', function () { var patch = {}; patch[n] = String(inp.value); apply(patch); });
      fields[n] = inp; labelled(n, inp);
    });
    var W = root.Widgets, loopSel = null, rev = null;
    if (W && W.select) { loopSel = W.select({ label: 'loop', options: ['none', 'oneshot', 'continuous', 'sustain'], value: 'none', size: 'face', onInput: function (v) { apply({ loop: v }); } }); row.appendChild(loopSel.el); }
    if (W && W.toggle) { rev = W.toggle({ label: 'reverse', value: false, size: 'face', onInput: function (v) { apply({ reverse: v ? 1 : 0 }); } }); row.appendChild(rev.el); }
    var clear = doc.createElement('button'); clear.type = 'button'; clear.textContent = 'overrides: clear'; clear.className = 'btn'; clear.setAttribute('aria-label', 'clear region overrides');
    clear.addEventListener('click', function () { apply({ env: null, filter: null, fenv: null, vib: null, lfo: null }); });
    row.appendChild(clear);
    function update() {
      var s = selOf(d), prog = progOf(d, host), sg = GVER + ':' + s.ver + ':' + JSON.stringify(s.sel) + ':' + (prog ? prog.regions.length : -1);
      if (sg === last) return; last = sg;
      var i = prog ? selIndex(d, prog) : -1, r = i >= 0 ? prog.regions[i] : null;
      title.textContent = r ? 'region ' + (i + 1) + ' of ' + prog.regions.length + (s.sel.length > 1 ? ' (' + s.sel.length + ' selected: edits apply to all)' : '') : 'region (none selected)';
      Object.keys(fields).forEach(function (k) { fields[k].value = r && r[k] != null ? r[k] : ''; fields[k].disabled = !r; });
      if (loopSel && r) loopSel.set(r.loop || 'none'); if (rev && r) rev.set(!!r.reverse);
      clear.disabled = !r;
    }
    update();
    return { el: el, update: update, fields: fields, apply: apply };
  }

  // ---- buttons: load, map, slice, export, re-detect; the status line counts import warnings
  function buttonsPanel(api) {
    var d = api.device, host = api.host, doc = document, el = doc.createElement('section'), row = doc.createElement('div'), status = doc.createElement('span'), warn = [];
    el.className = 'face-section hv-prog-buttons'; el.style.flex = '1 1 100%'; row.className = 'face-controls'; el.appendChild(row);
    status.className = 'hv-prog-status'; status.setAttribute('role', 'status');
    function report(msg, w) { warn = w || []; status.textContent = msg + (warn.length ? ' (' + warn.length + ' warnings)' : ''); status.title = warn.join('\n'); }
    function btn(label, fn, enabled) {
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = label; b.setAttribute('aria-label', label);
      if (!enabled) b.disabled = true;
      b.addEventListener('click', function () { try { fn(); } catch (e) { report(label + ' failed: ' + (e && e.message ? e.message : e)); } });
      row.appendChild(b); return b;
    }
    function pick(accept, dir, cb) {
      var inp = doc.createElement('input'); inp.type = 'file'; inp.multiple = true; if (accept) inp.accept = accept; if (dir) inp.setAttribute('webkitdirectory', '');
      inp.addEventListener('change', function () { cb(inp.files ? Array.prototype.slice.call(inp.files) : []); });
      if (inp.click) inp.click();
    }
    function finish(p, what) {
      Promise.resolve(p).then(function (r) { var id = r && r.id != null ? r.id : r; if (id) assignProgram(id, d, host); report(what + ': ' + (id || 'nothing'), r && r.warnings); }, function (e) { report(what + ' failed: ' + (e && e.message ? e.message : e)); });
    }
    function has(fn) { return typeof host[fn] === 'function'; }
    btn('Load SFZ…', function () {
      pick('.sfz,audio/*,.wav,.aif,.aiff,.flac', false, function (files) {
        var sfz = files.filter(function (f) { return /\.sfz$/i.test(f.name); })[0], map = {};
        files.forEach(function (f) { map[f.webkitRelativePath || f.name] = f; map[f.name] = f; });
        if (sfz) finish(host.importProgram(sfz, { files: map }), 'loaded ' + sfz.name);
      });
    }, has('importProgram'));
    btn('Map folder…', function () { pick('audio/*', true, function (files) { if (files.length) finish(host.mapFiles(files, { mode: 'auto' }), 'mapped ' + files.length + ' files'); }); }, has('mapFiles'));
    btn('Slice…', function () {
      var prog = progOf(d, host), r = prog && prog.regions[selIndex(d, prog)], bid = (r && r.buffer) || P(d, host, 'buffer');
      if (!bid) { report('slice: no sample selected'); return; }
      finish(host.sliceToProgram(bid, {}), 'sliced ' + bid);
    }, has('sliceToProgram'));
    btn('Export SFZ…', function () {
      host.exportProgram(d.track, { shell: root.RecutShell }).then(function (r) {
        report('exported ' + ((r && r.id) || d.track));
        if (r && r.text && !r.path && root.Blob && root.URL && root.URL.createObjectURL && doc.body) {
          var a = doc.createElement('a'); a.href = root.URL.createObjectURL(new root.Blob([r.text], { type: 'text/plain' })); a.download = String(r.id || d.track) + '.sfz'; doc.body.appendChild(a); if (a.click) a.click(); if (a.remove) a.remove();
        }
      }, function (e) { report('export failed: ' + (e && e.message ? e.message : e)); });
    }, has('exportProgram'));
    btn('Re-detect pitch', function () {
      var prog = progOf(d, host), r = prog && prog.regions[selIndex(d, prog)], bid = (r && r.buffer) || P(d, host, 'buffer');
      if (bid) Promise.resolve(host.detectPitch(bid)).then(function () { report('pitch re-detected for ' + bid); });
    }, has('detectPitch'));
    row.appendChild(status);
    return { el: el, update: function () {}, report: report };
  }
  var PROGRAM_PANELS = [
    { density: ['window'], build: function (a) { return zoneMap(a); } },
    { density: ['window'], build: function (a) { return regionPanel(a); } },
    { density: ['window'], build: function (a) { return buttonsPanel(a); } }
  ];


  // FM (DX-style pair): the sideband spectrum from Bessel functions of the index, and the carrier and modulator envelopes
  function besselJ(n, x) { var sum = 0, k, term = Math.pow(x / 2, n) / fact(n); for (k = 0; k < 30; k++) { sum += term; term *= -(x * x / 4) / ((k + 1) * (k + 1 + n)); } return sum; }
  function fact(n) { var r = 1; for (var i = 2; i <= n; i++) r *= i; return r; }
  function heroFM(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), L = region(g, 0, 0.58), R = region(g, 0.64, 1), ratio = P(d, host, 'ratio'), idx = P(d, host, 'index') * (0.5 + 0.5 * (1 - P(d, host, 'indexEnv') * 0.5)), n;
    var cx = L.x0 + L.w * 0.35, unit = L.w * 0.06 * Math.min(1, 2 / Math.max(ratio, 0.5));
    line(c, L.x0, L.y1, L.x1, L.y1, p.line, 1);
    for (n = -6; n <= 12; n++) {
      var a = Math.abs(besselJ(Math.abs(n), idx)), x = cx + n * ratio * unit;
      if (x < L.x0 || x > L.x1 || a < 0.02) continue;
      line(c, x, L.y1, x, L.y1 - clamp(a, 0, 1) * L.h * 0.95, n === 0 ? p.fg : p.ink, 2);
    }
    var at = P(d, host, 'attack'), de = P(d, host, 'decay'), su = P(d, host, 'sustain'), re = P(d, host, 'release'), ma = P(d, host, 'modAttack'), md = P(d, host, 'modDecay'), HOLD = 0.4, T = at + de + HOLD + re;
    envLine(c, R, T, function (t) { return t < at ? t / at : t < at + de ? 1 - (1 - su) * (t - at) / de : t < at + de + HOLD ? su : su * Math.max(0, 1 - (t - at - de - HOLD) / re); }, p.ink, 0.18);
    path(c, sample(60, function (u) { var t = u * T, v = t < ma ? t / ma : Math.exp(-(t - ma) / md * 2); return [R.x0 + u * R.w, R.y1 - v * R.h * 0.92]; }), p.dim, 1.5, true);
    if (!g.small) { txt(c, 'ratio ' + (Math.round(ratio * 100) / 100) + '  index ' + (Math.round(P(d, host, 'index') * 10) / 10), L.x0 + 2, g.y1 + 10); txt(c, 'carrier / modulator', R.x1, g.y1 + 10, 'right'); }
  }

  // ------------------------------------------------------------------ definitions
  function W(s, f, w) { return { strip: s, face: f, window: w }; }
  function sec(title, params, widget) { var o = { title: title, params: params }; if (widget) o.widget = widget; return o; }
  var OUT = sec('out', ['level']);

  var G = {   // glyphs, 16x16, stroke currentColor
    kick: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3"/>', clap: '<path d="M3 5l1 3M8 3v5M13 5l-1 3M4 13h8"/>',
    hat_closed: '<path d="M3 12h10M8 6v6"/>', hat_open: '<path d="M3 13h10M8 3v10"/>',
    shaker: '<path d="M1 8q2-5 4 0t4 0t4 0"/>', perc: '<path d="M8 2l6 6-6 6-6-6z"/>',
    sub: '<path d="M1 8q3.5-8 7 0t7 0"/>', bass: '<path d="M2 12L7 4v8l6-8v8"/>',
    stab: '<path d="M3 4h10M3 8h7M3 12h10"/>', lead: '<path d="M2 13L7 8l2 2 5-7"/>', pad: '<path d="M1 13Q8-4 15 13"/>',
    riser: '<path d="M2 13L14 3M9 3h5v5"/>', impact: '<path d="M8 1v14M1 8h14M3 3l10 10M13 3L3 13"/>',
    compressor: '<path d="M3 13a7 7 0 0 1 10 0M8 12L11 6"/>', limiter: '<path d="M2 4h12M4 13V8h3v5M9 13V6h3v7"/>',
    sidechain: '<path d="M1 4h4l2 8h2l2-8h4"/>', delay: '<path d="M3 13V3M7 13V5M10.5 13V8M13.5 13v-2.5"/>',
    reverb: '<path d="M2 3v10M2 5Q6 5 14 13"/>', chorus: '<path d="M1 8c2-6 4-6 5 0s3 6 5 0 3-3 4 0"/>',
    filter: '<path d="M1 6h8Q12 6 15 14"/>', eq3: '<path d="M1 10Q4 4 8 9T15 6"/><circle cx="3" cy="8" r="1"/><circle cx="8" cy="9" r="1"/><circle cx="13" cy="7" r="1"/>',
    saturator: '<path d="M2 13C7 13 5 3 14 3"/>', widener: '<path d="M3 3Q-1 8 3 13M13 3Q17 8 13 13M8 4v8"/>',
    channel: '<path d="M5 2v12M11 2v12M3 6h4M9 10h4"/>', fm: '<path d="M1 8q2-6 4 0t4 0t4 0M3 13h10"/>', decorrelate: '<path d="M2 12V4M5 12V7M10 12V4M13 12V7"/>', bandwidth: '<path d="M2 13V9M7 13V4M12 13V7M5 2v12M10 2v12"/>', sampler: '<path d="M2 8h1M4 5v6M6 3v10M8 6v4M10 2v12M12 5v6M14 7v2"/>'
  };

  Faces.define('kick', { glyph: G.kick, hero: heroKick, width: W(176, 440, 560),
    sections: [sec('pitch', ['punch', 'tune', 'sweep', 'tau']), sec('body', ['hold', 'decay']), sec('click', ['click']), sec('drive', ['drive']), OUT],
    strip: ['punch', 'tune', 'decay', 'drive'] });
  Faces.define('sub', { glyph: G.sub, hero: heroSub, width: W(176, 320, 440),
    options: { mode: ['pluck', 'drone'] },
    sections: [sec('osc', ['mode', 'harmonic', 'glide']), sec('amp', ['attack', 'decay', 'release']), OUT], strip: ['mode', 'decay', 'harmonic', 'level'] });
  Faces.define('bass', { glyph: G.bass, hero: heroBass, width: W(176, 560, 640),
    sections: [sec('osc', ['wave', 'detune', 'sub', 'glide']), sec('filter', ['cutoff', 'res', 'env', 'decay']), sec('amp', ['attack', 'release']), sec('drive', ['drive']), OUT],
    strip: ['cutoff', 'res', 'env', 'drive'] });
  Faces.define('stab', { glyph: G.stab, hero: heroStab, width: W(176, 540, 620),
    sections: [sec('voice', ['spread', 'detune']), sec('filter', ['cutoff', 'res', 'env', 'decay']), sec('hp', ['hp']), sec('amp', ['attack', 'release']), sec('drive', ['drive']), OUT],
    strip: ['cutoff', 'res', 'spread', 'drive'] });
  Faces.define('fm', { glyph: G.fm, hero: heroFM, width: W(176, 500, 620),
    sections: [sec('operators', ['ratio', 'index', 'indexEnv', 'feedback']), sec('amp', ['attack', 'decay', 'sustain', 'release']), sec('mod env', ['modAttack', 'modDecay']), sec('pitch', ['detune', 'glide']), OUT],
    strip: ['ratio', 'index', 'decay', 'release'] });
  Faces.define('clap', { glyph: G.clap, hero: heroClap, width: W(176, 400, 520),
    sections: [sec('burst', ['flams', 'flam', 'decay']), sec('tone', ['tone', 'q']), sec('tail', ['tail', 'tailDecay']), OUT], strip: ['tone', 'decay', 'tail'] });
  var HAT = function (glyph) { return { glyph: glyph, hero: heroHat, width: W(176, 360, 480),
    sections: [sec('env', ['decay']), sec('tone', ['tone']), sec('ring', ['ring', 'metal', 'metalHp']), OUT], strip: ['decay', 'tone', 'metal'] }; };
  Faces.define('hat_closed', HAT(G.hat_closed));
  Faces.define('hat_open', HAT(G.hat_open));
  Faces.define('shaker', { glyph: G.shaker, hero: heroShaker, width: W(176, 340, 460),
    sections: [sec('band', ['tone', 'q']), sec('env', ['attack', 'decay']), OUT], strip: ['tone', 'q', 'decay'] });
  Faces.define('perc', { glyph: G.perc, hero: heroPerc, width: W(176, 340, 460),
    sections: [sec('pitch', ['pitch', 'drop']), sec('body', ['decay']), sec('noise', ['noise']), OUT], strip: ['pitch', 'drop', 'decay'] });
  Faces.define('lead', { glyph: G.lead, hero: heroLead, width: W(176, 560, 640),
    sections: [sec('osc', ['wave', 'detune', 'sub', 'glide']), sec('filter', ['cutoff', 'res', 'env', 'decay']), sec('amp', ['attack', 'release']), sec('drive', ['drive']), OUT],
    strip: ['cutoff', 'res', 'glide', 'drive'] });
  Faces.define('pad', { glyph: G.pad, hero: heroPad, width: W(176, 440, 560),
    sections: [sec('amp', ['attack', 'release']), sec('osc', ['detune']), sec('lfo', ['lfo', 'depth']), sec('filter', ['cutoff']), OUT], strip: ['attack', 'release', 'cutoff'] });
  Faces.define('riser', { glyph: G.riser, hero: heroRiser, width: W(176, 360, 480),
    sections: [sec('sweep', ['from', 'to']), sec('band', ['q']), sec('drone', ['tone']), OUT], strip: ['from', 'to', 'q'] });
  Faces.define('impact', { glyph: G.impact, hero: heroImpact, width: W(176, 340, 460),
    sections: [sec('boom', ['tune', 'decay']), sec('wash', ['wash']), OUT], strip: ['tune', 'decay', 'wash'] });

  Faces.define('filter', { glyph: G.filter, hero: heroFilter, width: W(176, 340, 480), heroH: { strip: 40, face: 84, window: 190 },
    sections: [sec('type', ['mode']), sec('response', ['cutoff', 'q', 'gain'])], strip: ['mode', 'cutoff', 'q'] });
  Faces.define('saturator', { glyph: G.saturator, hero: heroSat, width: W(176, 340, 460), heroH: { strip: 40, face: 90, window: 190 },
    sections: [sec('drive', ['drive', 'tone']), sec('blend', ['mix', 'trim'])], strip: ['drive', 'mix', 'tone'] });
  Faces.define('delay', { glyph: G.delay, hero: heroDelay, width: W(176, 460, 600),
    sections: [sec('time', ['division', 'time', 'bpm']), sec('feedback', ['feedback', 'pingpong', 'loop']), sec('tone', ['tone', 'hp']), sec('mod', ['modRate', 'modDepth']), sec('mix', ['mix'])], strip: ['time', 'feedback', 'mix'] });
  Faces.define('reverb', { glyph: G.reverb, hero: heroReverb, width: W(176, 420, 560),
    sections: [sec('space', ['algo', 'size', 'decay', 'predelay', 'seed']), sec('tone', ['damp', 'hp']), sec('mix', ['mix'])], strip: ['size', 'decay', 'mix'] });
  Faces.define('eq3', { glyph: G.eq3, hero: heroEq, width: W(176, 460, 640), heroH: { strip: 40, face: 96, window: 200 },
    sections: [sec('low', ['low', 'lowFreq']), sec('mid', ['mid', 'midFreq', 'midQ']), sec('high', ['high', 'highFreq'])], strip: ['low', 'mid', 'high'] });
  Faces.define('compressor', { glyph: G.compressor, hero: heroComp, live: true, width: W(176, 420, 520), heroH: { strip: 44, face: 100, window: 200 },
    sections: [sec('threshold', ['threshold', 'ratio', 'knee']), sec('timing', ['attack', 'release']), sec('out', ['makeup'])], strip: ['threshold', 'ratio', 'makeup'] });
  Faces.define('limiter', { glyph: G.limiter, hero: heroLimiter, live: true, width: W(176, 360, 480), heroH: { strip: 44, face: 100, window: 200 },
    sections: [sec('level', ['threshold', 'ceiling']), sec('timing', ['release']), sec('clip', ['clipOn', 'clip'])], strip: ['threshold', 'ceiling', 'release'] });
  Faces.define('sidechain', { glyph: G.sidechain, hero: heroDuck, live: true, width: W(176, 360, 480),
    sections: [sec('duck', ['depth']), sec('envelope', ['attack', 'hold', 'release', 'curve'])], strip: ['depth', 'release'] });
  Faces.define('widener', { glyph: G.widener, hero: heroWidener, live: true, width: W(176, 260, 360),
    sections: [sec('width', ['width', 'monoBelow'])], strip: ['width'] });
  Faces.define('comp', { glyph: G.compressor, hero: heroFxComp, live: true, width: W(176, 460, 600), heroH: { strip: 44, face: 100, window: 200 },
    options: { detector: ['peak', 'rms'] },
    sections: [sec('threshold', ['threshold', 'ratio', 'knee']), sec('timing', ['attack', 'release', 'autoRelease', 'lookahead']),
      sec('detector', ['detector', 'scHp', 'extKey']), sec('out', ['makeup', 'autoMakeup', 'mix'])], strip: ['threshold', 'ratio', 'makeup'] });
  Faces.define('truepeak', { glyph: G.limiter, hero: heroTruePeak, live: true, width: W(176, 360, 480), heroH: { strip: 44, face: 100, window: 200 },
    sections: [sec('level', ['gain', 'ceiling']), sec('timing', ['release', 'lookahead'])], strip: ['gain', 'ceiling', 'release'] });
  Faces.define('plate', { glyph: G.reverb, hero: heroFxVerb, width: W(176, 460, 600),
    sections: [sec('space', ['predelay', 'size', 'decay', 'diffusion', 'mod']), sec('tone', ['damping', 'lowCut', 'highCut']), sec('mix', ['mix'])], strip: ['decay', 'damping', 'mix'] });
  Faces.define('room', { glyph: G.reverb, hero: heroFxVerb, width: W(176, 460, 600),
    sections: [sec('space', ['predelay', 'size', 'decay', 'diffusion', 'mod']), sec('tone', ['damping', 'lowCut', 'highCut']), sec('mix', ['mix'])], strip: ['decay', 'size', 'mix'] });
  Faces.define('bandwidth', { glyph: G.bandwidth, hero: heroBandwidth, live: true, width: W(176, 420, 560), heroH: { strip: 44, face: 100, window: 200 },
    sections: [sec('low', ['lowWidth', 'lowDecor']), sec('mid', ['midWidth', 'midDecor']), sec('high', ['highWidth', 'highDecor']),
      sec('crossover', ['xLow', 'xHigh', 'monoBelow'])], strip: ['midWidth', 'midDecor', 'highWidth'] });
  Faces.define('chorus', { glyph: G.chorus, hero: heroChorus, width: W(176, 340, 460),
    sections: [sec('modulation', ['rate', 'depth']), sec('voices', ['base', 'invert']), sec('mix', ['mix'])], strip: ['rate', 'depth', 'mix'] });
  Faces.define('sampler', { glyph: G.sampler, hero: heroSampler, heroPointer: samplerPointer, panels: PROGRAM_PANELS,
    live: function (d, host) { return !!(d.ref && typeof d.ref === 'object' && P(d, host, 'program')); },
    sigExtra: function (d, host) { var id = P(d, host, 'buffer'), s = selOf(d); watch(host); return !!bufferOf(d, host, id) + ':' + (audioInfo(host, id) ? 1 : 0) + ':' + GVER + ':' + s.ver + ':' + JSON.stringify(s.sel); },
    width: W(176, 460, 700), heroH: { strip: 44, face: 90, window: 200 },
    options: { buffer: bufferOptions, choke: ['', 'A', 'B', 'C', 'D'] },
    sections: [
      sec('source', [{ p: 'program', options: programOptions, write: assignProgram }, 'buffer', 'key', 'shift', 'pitch', 'fine', 'start', 'end', { p: 'reverse', widget: 'toggle' }]),
      sec('amp', ['delay', 'attack', 'hold', 'decay', 'sustain', 'release', 'veltrack']),
      sec('filter', ['filter', 'cutoff', 'reso', 'fEnv', 'fAttack', 'fDecay', 'fSustain', 'fRelease', 'fKey', 'fVel']),
      sec('lfo', ['vibRate', 'vibDepth', 'vibDelay', 'lfoWave', 'lfoRate', 'lfoCutoff', 'lfoAmp']),
      sec('voice', [{ p: 'gate', widget: 'toggle' }, 'poly', 'choke', { p: 'loop', widget: 'toggle' }, 'level'])],
    quick: ['pitch', 'attack', 'release', 'level', 'cutoff', 'key'],
    strip: ['pitch', 'attack', 'release', 'level'] });
  Faces.define('decorrelate', { glyph: G.decorrelate, hero: heroDecor, width: W(176, 300, 400), heroH: { strip: 40, face: 70, window: 140 },
    sections: [sec('delay', ['time'])], strip: ['time'] });
  Faces.define('channel', { glyph: G.channel, hero: heroChannel, live: true, width: W(176, 280, 400), heroH: { strip: 44, face: 70, window: 110 },
    labels: { gain: 'level' }, sections: [sec('level', ['gain']), sec('pan', ['pan']), sec('mute', ['mute']), { title: 'sends', match: '^send\\.' }], strip: ['gain', 'pan', 'mute'] });
  // ------------------------------------------------------------------ drum voices (A12, engine/drums.js): 27 types, 5 hero shapes
  // One hero per shape, read from whichever params the voice has (so the three 808 toms and three congas, the 909 toms and the
  // hats share a drawing). Controls marked basis 'prior' in the spec get a dotted ring (faces.js).
  function pv(d, host, n, dflt) { var v = (d.spec && d.spec[n]) ? P(d, host, n) : undefined; return v == null ? dflt : v; }
  var EXP60 = DB1000;
  function envLine(c, g, T, fn, color, alpha) {
    var pts = sample(90, function (u) { var t = u * T; return [g.x0 + u * g.w, g.y1 - clamp(fn(t), 0, 1) * g.h * 0.92]; });
    area(c, pts, g.y1, color, alpha == null ? 0.18 : alpha); path(c, pts, color, 2);
  }
  // kick: pitch glide (log Hz) over the amplitude envelope. 808: tune x shift falling over shiftTime, droop; 909: start -> end with a time constant, hold, decay
  function heroDKick(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), nine = pv(d, host, 'start', null) != null, f0, f1, T, pitch, amp;
    if (nine) {
      var st = pv(d, host, 'start', 274), en = pv(d, host, 'end', 53), tp = pv(d, host, 'tune', 0.007), hold = pv(d, host, 'hold', 0.06), td = pv(d, host, 'decay', 0.035);
      T = Math.max(0.1, hold + td * 6); f0 = en; f1 = st;
      pitch = function (t) { return en + (st - en) * Math.exp(-t / tp); };
      amp = function (t) { return t < hold ? 1 : Math.exp(-(t - hold) / td); };
    } else {
      var tune = pv(d, host, 'tune', 50), shift = pv(d, host, 'shift', 2), sT = pv(d, host, 'shiftTime', 0.006), droop = pv(d, host, 'droop', 0.1), dec = pv(d, host, 'decay', 0.35);
      T = Math.max(0.15, dec * 1.1); f0 = tune; f1 = tune * shift;
      pitch = function (t) { return (t < sT ? tune * Math.pow(shift, 1 - t / sT) : tune) * (1 - droop * 0.2 * (t / dec)); };
      amp = function (t) { return Math.exp(-t / dec * EXP60); };
    }
    function Y(f) { return g.y1 - lx(f, 30, 450) * g.h; }
    if (!g.small) [50, 100, 200].forEach(function (f) { line(c, g.x0, Y(f), g.x1, Y(f), p.line, 1); txt(c, f, g.x1 - 2, Y(f) - 2, 'right'); });
    envLine(c, { x0: g.x0, w: g.w, y1: g.y1, h: g.h * 0.5 }, T, amp, p.ink, 0.18);
    path(c, sample(90, function (u) { var t = u * T; return [g.x0 + u * g.w, Y(pitch(t))]; }), p.ink, 2);
    var click = pv(d, host, 'click', null);
    if (click != null) line(c, g.x0 + 1, g.y1, g.x0 + 1, g.y1 - click * g.h * 0.6, p.fg, 2);
    if (!g.small) { txt(c, Math.round(f1) + ' Hz', g.x0 + 4, Y(f1) - 3); txt(c, Math.round(f0) + ' Hz  ' + Math.round(T * 1000) + ' ms', g.x1, g.y1 + 10, 'right'); }
  }
  var TOM_HZ = { lt: 100, mt: 150, ht: 200, lc: 200, mc: 280, hc: 380 };
  // toms and congas: short pitch sweep over the amplitude decay, a noise tail
  function heroDTom(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), base = TOM_HZ[d.type.slice(0, 2)] || 150, nine = d.type.slice(2) === '909', f0, f1, tp, hold = 0, dec, T, nz;
    if (nine) { f0 = pv(d, host, 'base', base) * Math.pow(2, pv(d, host, 'tune', 0)); f1 = f0 * (1 + pv(d, host, 'depth', 1)); tp = pv(d, host, 'pitchDecay', 0.1); hold = pv(d, host, 'hold', 0.03); dec = pv(d, host, 'decay', 0.08); nz = pv(d, host, 'noise', 0.05); }
    else { f0 = base * (0.75 + 0.5 * pv(d, host, 'tune', 50) / 100); f1 = f0 * (1 + 2 * pv(d, host, 'sweep', 0.3)); tp = 0.012; dec = pv(d, host, 'decay', 0.2); nz = pv(d, host, 'noise', 0); }
    T = Math.max(0.1, hold + dec * (nine ? 6 : 1.1));
    function Y(f) { return g.y1 - lx(f, 40, 1200) * g.h; }
    var amp = nine ? function (t) { return t < hold ? 1 : Math.exp(-(t - hold) / dec); } : function (t) { return Math.exp(-t / dec * EXP60); };
    envLine(c, { x0: g.x0, w: g.w, y1: g.y1, h: g.h * 0.5 }, T, amp, p.ink, 0.18);
    var nd = pv(d, host, 'noiseDecay', dec);
    if (nz > 0) envLine(c, { x0: g.x0, w: g.w, y1: g.y1, h: g.h * 0.3 }, T, function (t) { return nz * Math.exp(-t / nd * EXP60); }, p.dim, 0.35);
    path(c, sample(90, function (u) { var t = u * T; return [g.x0 + u * g.w, Y(f0 + (f1 - f0) * Math.exp(-t / tp))]; }), p.ink, 2);
    if (!g.small) { txt(c, Math.round(f0) + ' Hz', g.x1 - 2, Y(f0) - 3, 'right'); txt(c, Math.round(T * 1000) + ' ms', g.x1, g.y1 + 10, 'right'); }
  }
  // snare: two resonators and the noise band on a log frequency axis
  function heroDSnare(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), nine = d.type === 'sd909', f1, ratio = pv(d, host, 'ratio', 2), sn, nlo;
    if (nine) { f1 = pv(d, host, 'base', 190) * Math.pow(2, pv(d, host, 'tune', 0)); sn = Math.pow(10, pv(d, host, 'snappy', 0) / 20) * 0.6; nlo = pv(d, host, 'hpf', 2000); }
    else { f1 = pv(d, host, 'tune', 238); sn = pv(d, host, 'snappy', 0.5) * 1.1; nlo = 1000 + 3000 * pv(d, host, 'tone', 0.5); }
    function X(f) { return g.x0 + lx(f, 80, 14000) * g.w; }
    [100, 1000, 10000].forEach(function (f) { line(c, X(f), g.y0, X(f), g.y1, p.line, 1); if (!g.small) txt(c, fhz(f), X(f) + 2, g.y1 + 10); });
    var x0 = X(nlo), nz = [[x0, g.y1], [x0, g.y1 - clamp(sn, 0, 1) * g.h * 0.5], [g.x1, g.y1 - clamp(sn, 0, 1) * g.h * 0.5], [g.x1, g.y1]];
    c.beginPath(); c.moveTo(nz[0][0], nz[0][1]); nz.forEach(function (q) { c.lineTo(q[0], q[1]); }); c.closePath(); c.globalAlpha = 0.28; c.fillStyle = p.dim; c.fill(); c.globalAlpha = 1;
    [[f1, 0.95], [f1 * ratio, 0.65]].forEach(function (r) { var x = X(r[0]); line(c, x, g.y1, x, g.y1 - r[1] * g.h * 0.92, p.ink, 3); dot(c, x, g.y1 - r[1] * g.h * 0.92, 3, p.ink); });
    if (!g.small) { txt(c, Math.round(f1) + ' Hz', X(f1) - 3, g.y0 + 9, 'right'); txt(c, Math.round(f1 * ratio) + ' Hz', X(f1 * ratio) + 4, g.y0 + 9); txt(c, 'noise > ' + fhz(nlo), g.x1, g.y1 - 4, 'right'); }
  }
  var BANK = [205.3, 304.4, 369.6, 522.7, 540, 800];
  // hats and cymbals: the six-oscillator metal bank as lines, the filter curve over them, and the voice's envelope
  function heroDMetal(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), t = d.type, nine = /909$/.test(t), cb = t === 'cb808', L = region(g, 0, 0.62), R = region(g, 0.68, 1);
    var ratio = nine ? Math.pow(2, pv(d, host, 'tune', 0)) : pv(d, host, 'tune', 1), spread = pv(d, host, 'spread', 0), freqs = cb ? BANK.slice(4) : BANK;
    function X(f) { return L.x0 + lx(f, 150, 16000) * L.w; }
    [1000, 10000].forEach(function (f) { line(c, X(f), L.y0, X(f), L.y1, p.line, 1); if (!g.small) txt(c, fhz(f), X(f) + 2, g.y1 + 10); });
    var hp = pv(d, host, 'hp', 7000), tone = pv(d, host, 'tone', 0.5), bpf = cb ? pv(d, host, 'tone', 2640) : 3400;
    function curve(fn, alpha, dashed) { path(c, sample(80, function (u) { var f = 150 * Math.pow(16000 / 150, u), db = clamp(fn(f), -40, 6); return [L.x0 + u * L.w, L.y1 - (db + 40) / 46 * L.h]; }), p.dim, 1.5, dashed); }
    if (t === 'cy808') { curve(function (f) { return resp('bandpass', 3400, 1, 0, f) + 20 * Math.log10(Math.max(0.05, 1 - tone)); }, 1, true); curve(function (f) { return resp('highpass', 7000, 0, 0, f) + 20 * Math.log10(Math.max(0.05, tone)); }, 1, false); }
    else if (!nine) { curve(function (f) { return resp('bandpass', bpf, 1, 0, f) + (cb ? 0 : resp('highpass', hp, 0, 0, f)); }, 1, false); }
    else curve(function (f) { return resp('bandpass', 3400, 1, 0, f) + resp('highpass', 6000, 0, 0, f); }, 1, false);
    freqs.forEach(function (f, i) {
      var x = X(f * ratio); line(c, x, L.y1, x, L.y1 - L.h * 0.62, p.ink, 2);
      if (spread > 0) { var j = f * ratio * 0.05 * spread; line(c, X(f * ratio - j), L.y1 - L.h * 0.3, X(f * ratio + j), L.y1 - L.h * 0.3, p.fg, 1); }
    });
    // envelope
    var dec = pv(d, host, 'decay', 0.1), hold = pv(d, host, 'hold', 0), T, fn;
    if (t === 'oh808') { T = Math.max(0.2, dec * 1.2); fn = function (u) { return u < 0.03 ? 1 - 0.75 * u / 0.03 : 0.25 * Math.exp(-(u - 0.03) / dec * EXP60); }; }
    else if (t === 'ch808') { T = Math.max(0.1, dec * 1.3); fn = function (u) { return Math.exp(-u / dec * EXP60); }; }
    else if (t === 'cy808') { T = dec * 1.1; fn = function (u) { return u < 0.005 ? u / 0.005 : Math.exp(-(u - 0.005) / dec * EXP60); }; }
    else if (cb) { var fa = pv(d, host, 'fast', 0.015); T = Math.max(0.2, dec * 1.3); fn = function (u) { return u < fa ? 1 - 0.7 * u / fa : 0.3 * Math.exp(-(u - fa) / dec * EXP60); }; }
    else if (t === 'cr909' || t === 'rd909') { T = t === 'cr909' ? 2.2 : 2.6; fn = function (u) { return Math.exp(-u / (T / 1.2) * EXP60 * 0.8); }; }
    else { T = Math.max(0.05, hold + dec * 6); fn = function (u) { return u < hold ? 1 : Math.exp(-(u - hold) / dec); }; }
    envLine(c, R, T, fn, p.ink, 0.2);
    var cr = pv(d, host, 'crush', null);
    if (cr != null && R.w > 20) for (var i = 0; i < Math.round(cr * 8); i++) line(c, R.x0 + 2 + i * 4, R.y0 + 2, R.x0 + 2 + i * 4, R.y0 + 8, p.fg, 2);
    if (!g.small) { txt(c, (T >= 1 ? Math.round(T * 10) / 10 + ' s' : Math.round(T * 1000) + ' ms'), R.x1, g.y1 + 10, 'right'); if (ratio !== 1) txt(c, 'x' + (Math.round(ratio * 100) / 100), L.x0 + 2, g.y1 + 10); }
  }
  // claps: the burst train, then the tail
  function heroDBurst(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), nine = d.type === 'cp909', n = Math.round(pv(d, host, 'bursts', 4)), sp = pv(d, host, nine ? 'spread' : 'spacing', 0.01), bd = pv(d, host, 'burstDecay', 0.008), dec = pv(d, host, 'decay', 0.2), tail = pv(d, host, 'tail', 0.5), i;
    var tb = n * sp, T = tb + Math.max(dec, bd) * 1.1 + 0.01;
    function X(t) { return g.x0 + t / T * g.w; }
    for (i = 0; i < n; i++) path(c, [[X(i * sp), g.y1 - g.h * 0.8], [X(i * sp + bd * 3), g.y1]], p.ink, 2);
    var tl = sample(60, function (u) { var t = u * dec; return [X(tb + t), g.y1 - Math.exp(-t / dec * EXP60) * (0.15 + 0.8 * tail) * g.h * 0.92]; });
    area(c, tl, g.y1, p.ink, 0.2); path(c, tl, p.ink, 2); line(c, g.x0, g.y1, g.x1, g.y1, p.line, 1);
    if (!g.small) txt(c, n + ' bursts x ' + (Math.round(sp * 10000) / 10) + ' ms   tail ' + Math.round(dec * 1000) + ' ms', g.x0 + 2, g.y1 + 10);
  }
  // rim, claves, maracas: resonator lines (log Hz) and a short envelope
  function heroDShort(c, w, hh, d, host) {
    var p = pal(), g = plot(w, hh, hh < 64), t = d.type, L = region(g, 0, 0.58), R = region(g, 0.64, 1), dec = pv(d, host, 'decay', 0.03), tune = pv(d, host, 'tune', 1), peaks, q = pv(d, host, 'q', 3);
    if (t === 'rs808') peaks = [1700 * tune, 480 * tune]; else if (t === 'rs909') peaks = [1700 * tune]; else if (t === 'cl808') peaks = [tune, tune * 1.5]; else peaks = [];
    function X(f) { return L.x0 + lx(f, 200, 12000) * L.w; }
    [1000, 10000].forEach(function (f) { line(c, X(f), L.y0, X(f), L.y1, p.line, 1); });
    if (t === 'ma808') { var hp = pv(d, host, 'tone', 5000); path(c, sample(60, function (u) { var f = 200 * Math.pow(60, u), db = clamp(resp('highpass', hp, 0, 0, f), -40, 3); return [L.x0 + u * L.w, L.y1 - (db + 40) / 43 * L.h]; }), p.ink, 2); }
    peaks.forEach(function (f, i) {
      var x = X(f), h0 = i ? 0.55 : 0.9;
      if (t === 'rs909' || t === 'cl808') path(c, sample(40, function (u) { var ff = f * Math.pow(2, (u - 0.5) * 2); return [L.x0 + lx(ff, 200, 12000) * L.w, L.y1 - clamp(1 / (1 + Math.pow((ff / f - f / ff) * q, 2)), 0, 1) * h0 * L.h]; }), p.dim, 1);
      line(c, x, L.y1, x, L.y1 - h0 * L.h, p.ink, 3);
    });
    var att = t === 'ma808' ? 0.003 : 0.0005, T = Math.max(0.03, dec * 1.4);
    envLine(c, R, T, function (u) { return u < att ? u / att : Math.exp(-(u - att) / dec * EXP60); }, p.ink, 0.2);
    var ck = pv(d, host, 'click', null); if (ck != null) line(c, R.x0 + 1, R.y1, R.x0 + 1, R.y1 - ck * R.h * 0.8, p.fg, 2);
    if (!g.small) { txt(c, Math.round(dec * 1000) + ' ms', R.x1, g.y1 + 10, 'right'); if (peaks.length) txt(c, fhz(peaks[0]) + ' Hz', L.x0 + 2, g.y1 + 10); }
  }

  var SKIN808 = { ink: '#ff5a36', dim: '#a3402a', wash: '#2b0e08' }, SKIN909 = { ink: '#cfd3da', dim: '#767a82', wash: '#16171a' };
  var DG = {   // glyphs
    kick: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3"/>', snare: '<path d="M2 6h12M3 6v4Q8 13 13 10V6M5 3l2 3M11 3l-2 3"/>', clap: G.clap, hat: '<path d="M2 10Q8 4 14 10M8 10v4"/>',
    cym: '<path d="M2 8Q8 2 14 8Q8 6 2 8M8 8v6"/>', tom: '<ellipse cx="8" cy="6" rx="5.5" ry="2.5"/><path d="M2.5 6v5Q8 14 13.5 11V6"/>', rim: '<path d="M3 12L8 4l5 8M5.5 8h5"/>', bell: '<path d="M4 12h8M5 12Q5 5 8 4Q11 5 11 12"/>', shaker: G.shaker
  };
  function drumFace(type, skin, hero, glyph, groups, strip, w) {
    Faces.define(type, { glyph: glyph, hero: hero, skin: skin, width: W(176, w || 400, (w || 400) + 120), heroH: { strip: 44, face: 84, window: 180 },
      sections: groups.map(function (g) { return sec(g[0], g[1]); }).concat([sec('out', ['drive', 'level'])]), strip: strip });
  }
  drumFace('bd808', SKIN808, heroDKick, DG.kick, [['pitch', ['tune', 'shift', 'shiftTime', 'droop']], ['body', ['decay', 'tone', 'click']]], ['tune', 'decay', 'tone']);
  drumFace('sd808', SKIN808, heroDSnare, DG.snare, [['body', ['tune', 'ratio', 'decay']], ['snap', ['snappy', 'tone', 'noiseDecay']]], ['tune', 'tone', 'snappy']);
  drumFace('cp808', SKIN808, heroDBurst, DG.clap, [['bursts', ['bursts', 'spacing', 'burstDecay']], ['tone', ['tone', 'q']], ['tail', ['decay', 'tail']]], ['tone', 'bursts', 'decay']);
  drumFace('ch808', SKIN808, heroDMetal, DG.hat, [['metal', ['tune', 'spread']], ['filter', ['hp']], ['env', ['decay']]], ['tune', 'hp', 'decay']);
  drumFace('oh808', SKIN808, heroDMetal, DG.hat, [['metal', ['tune', 'spread']], ['filter', ['hp']], ['env', ['decay']]], ['tune', 'hp', 'decay']);
  drumFace('cy808', SKIN808, heroDMetal, DG.cym, [['metal', ['tune', 'spread']], ['filter', ['tone']], ['env', ['decay']]], ['tune', 'tone', 'decay']);
  drumFace('cb808', SKIN808, heroDMetal, DG.bell, [['metal', ['tune']], ['filter', ['tone']], ['env', ['fast', 'decay']]], ['tune', 'tone', 'decay']);
  ['lt', 'mt', 'ht', 'lc', 'mc', 'hc'].forEach(function (k) {
    drumFace(k + '808', SKIN808, heroDTom, DG.tom, [['pitch', ['tune', 'sweep']], ['body', ['decay', 'click']], ['noise', ['noise', 'noiseDecay']]], ['tune', 'decay', 'sweep']);
  });
  drumFace('rs808', SKIN808, heroDShort, DG.rim, [['resonators', ['tune']], ['env', ['decay', 'click']]], ['tune', 'decay']);
  drumFace('cl808', SKIN808, heroDShort, DG.rim, [['tone', ['tune', 'q']], ['env', ['decay']]], ['tune', 'decay']);
  drumFace('ma808', SKIN808, heroDShort, DG.shaker, [['tone', ['tone']], ['env', ['decay']]], ['tone', 'decay']);
  drumFace('bd909', SKIN909, heroDKick, DG.kick, [['pitch', ['start', 'end', 'tune']], ['body', ['attack', 'hold', 'decay']], ['click', ['clickDecay', 'clickLp']]], ['start', 'end', 'decay'], 460);
  drumFace('sd909', SKIN909, heroDSnare, DG.snare, [['body', ['base', 'tune', 'ratio', 'bodyDecay']], ['glide', ['glide', 'glideTime']], ['snap', ['snappy', 'tone', 'hpf']]], ['tune', 'tone', 'snappy'], 460);
  ['lt', 'mt', 'ht'].forEach(function (k) {
    drumFace(k + '909', SKIN909, heroDTom, DG.tom, [['pitch', ['base', 'tune', 'depth', 'pitchDecay']], ['body', ['hold', 'decay']], ['noise', ['noise']]], ['tune', 'decay', 'depth']);
  });
  drumFace('rs909', SKIN909, heroDShort, DG.rim, [['resonator', ['tune', 'q']], ['env', ['decay']]], ['tune', 'q', 'decay']);
  drumFace('cp909', SKIN909, heroDBurst, DG.clap, [['bursts', ['bursts', 'spread', 'burstDecay']], ['tone', ['tone', 'q']], ['tail', ['decay', 'tail']]], ['tone', 'bursts', 'decay']);
  drumFace('ch909', SKIN909, heroDMetal, DG.hat, [['env', ['decay', 'hold']], ['crush', ['crush']]], ['decay', 'hold', 'crush']);
  drumFace('oh909', SKIN909, heroDMetal, DG.hat, [['env', ['decay', 'hold']], ['crush', ['crush']]], ['decay', 'hold', 'crush']);
  drumFace('cr909', SKIN909, heroDMetal, DG.cym, [['metal', ['tune']], ['crush', ['crush']]], ['tune', 'crush']);
  drumFace('rd909', SKIN909, heroDMetal, DG.cym, [['metal', ['tune']], ['crush', ['crush']]], ['tune', 'crush']);
})();
