#!/usr/bin/env node
// tools/drums-bench.js: measurements of the Drums voices (app/engine/drums.js) for before/after comparisons (W1, Studio Crew,
// 10 December 2026). Renders one hit per setting on app/index.html in headless Chromium (the same harness and DSP as
// tools/drums-score.js) and prints, per voice and setting:
//   f(t)      fundamental against time: autocorrelation over 20 ms windows starting at 0, 5, 10, 20, 40, 80 ms after the attack
//   per100    drums-score's period: autocorrelation over the first 100 ms (ms)
//   cyc       the first cycles' frequencies from zero crossings (tonal voices: the attack shape a 20 ms window smears)
//   t10       time (ms) from the envelope peak to 1/10 of it (drums-score's t20)
//   peak      peak level (dBFS) of a vel 1 hit, normal and accented, and their ratio
//   rms       RMS level over the first 300 ms (dBFS), normal and accented
//   cent      spectral centroid (Hz) over the first 100 ms (power-weighted, 20 Hz to 20 kHz)
//   sha       sha1 of the rendered Float32 samples (for the identity proof)
// Usage:
//   node tools/drums-bench.js [--voices bd808,sd808] [--all] [--json out.json] [--compare before.json] [--hash-only]
//     default voices: the sixteen 808 voices; --all adds the eleven 909 voices
//     --compare: exit 1 if any render's sha differs from the file's for a voice in --identity (default: every 909 voice)
//     --identity v1,v2: the voices that must be sample-identical against --compare
//     --keys k1,k2: settings to render besides def and acc, as name=value pairs joined by '&' ('noise=0&click=0', 'acc&tune=0')
//     --dump <dir>: also write each render as <dir>/<voice>_<setting>.f32 (raw Float32, 44.1 kHz)
//     --against <dir>: report the largest sample difference of each --identity render against a --dump folder. Every render
//       must be bit-identical, except two that are not bit-repeatable in Chromium even between runs of the same code
//       (measured 10 December over 8 runs: rs909 up to 2e-5, about -94 dBFS; sd909 accented 0 or 1.9e-8): rs909 must stay
//       under 1e-4 and sd909 under 1e-6.
// Exit: 0 done (and identity held), 1 identity broken, 2 harness error.
// Nobody has listened to these voices and nothing has been compared with a real TR-808 or TR-909.
'use strict';

var fs = require('fs');
var crypto = require('crypto');
var S = require('./drums-score.js');
var SR = S.SR;
var REPO = require('path').resolve(__dirname, '..');

var V808 = ['bd808', 'sd808', 'cp808', 'ch808', 'oh808', 'cy808', 'cb808', 'lt808', 'mt808', 'ht808', 'lc808', 'mc808', 'hc808', 'rs808', 'cl808', 'ma808'];
var V909 = ['bd909', 'sd909', 'lt909', 'mt909', 'ht909', 'rs909', 'cp909', 'ch909', 'oh909', 'cr909', 'rd909'];
// pitch search range per voice (Hz) for the autocorrelation; null = no pitch (noise voices)
var RANGE = { bd808: [30, 300], sd808: [150, 700], lt808: [50, 200], mt808: [80, 260], ht808: [110, 330], lc808: [110, 330], mc808: [160, 500],
  hc808: [250, 700], rs808: [300, 2500], cl808: [1500, 4000], cb808: [400, 1000], bd909: [30, 400], sd909: [100, 700], lt909: [50, 300], mt909: [80, 400],
  ht909: [120, 500], rs909: [150, 1500] };
// extra settings per voice (besides def and acc): the knob ends the table names
var EXTRA = { bd808: ['decay=0.05', 'decay=0.8', 'tone=400', 'tone=5000'], oh808: ['decay=0.09', 'decay=0.6'], cy808: ['decay=0.35', 'decay=1.2', 'tone=0', 'tone=1'],
  sd808: ['tone=0', 'tone=1', 'snappy=0', 'snappy=1'] };
['lt808', 'mt808', 'ht808', 'lc808', 'mc808', 'hc808'].forEach(function (v) { EXTRA[v] = ['tune=0', 'tune=100']; });

// a setting key is 'def', 'acc', or name=value pairs joined by '&' (an 'acc&' prefix accents the hit): 'noise=0&click=0'
function optsOf(key) {
  var o = {};
  key.split('&').forEach(function (kv) { var p = kv.split('='); if (p.length === 2) o[p[0]] = parseFloat(p[1]); });
  return o;
}
function evOf(key) { return /^acc/.test(key) ? { vel: 1, accent: true } : { vel: 1 }; }
function secsOf(v) { return v === 'cy808' ? 3.2 : (/^(ch909|oh909|cr909|rd909)$/.test(v) ? 1.5 : 2.0); }

function db(x) { return 20 * Math.log10(x + 1e-20); }
function rmsDb(x, a0, ms) { var n = Math.min(x.length - a0, Math.round(ms * SR / 1000)), s = 0; for (var i = 0; i < n; i++) s += x[a0 + i] * x[a0 + i]; return 10 * Math.log10(s / Math.max(1, n) + 1e-20); }
function centroid(x, a0, ms) {
  var len = Math.round(ms * SR / 1000), nf = 8192; while (nf < len) nf *= 2;
  var sp = S.spectrum(x, a0, len, nf), P = sp.P, df = sp.df, num = 0, den = 0;
  for (var k = Math.ceil(20 / df); k < P.length && k * df <= 20000; k++) { num += k * df * P[k]; den += P[k]; }
  return den > 0 ? num / den : NaN;
}
function pitchTrack(x, a0, r) {
  return [0, 5, 10, 20, 40, 80].map(function (ms) {
    var p = S.periodMs(x, a0 + Math.round(ms * SR / 1000), Math.max(Math.round(0.02 * SR), Math.round(2.6 * SR / r[0])), r[0], r[1]);
    return isFinite(p) ? 1000 / p : NaN;
  });
}
// frequencies of the first n cycles from positive-going zero crossings, with the cycle mid-time in ms
function cycles(x, a0, n) {
  var cr = [], i, out = [];
  for (i = a0 + 1; i < x.length && cr.length < n + 1; i++) if (x[i - 1] < 0 && x[i] >= 0) cr.push(i - 1 + (-x[i - 1]) / (x[i] - x[i - 1]));
  for (i = 1; i < cr.length; i++) out.push({ ms: ((cr[i] + cr[i - 1]) / 2 - a0) / SR * 1000, hz: SR / (cr[i] - cr[i - 1]) });
  return out;
}
function shaOf(x) { var f = new Float32Array(x.length); for (var i = 0; i < x.length; i++) f[i] = x[i]; return crypto.createHash('sha1').update(Buffer.from(f.buffer)).digest('hex'); }

function measure(v, key, x) {
  var a0 = S.attackOf(x), m = { key: key, sha: shaOf(x), peakDb: db(S.peakAbs(x)), rmsDb: rmsDb(x, a0, 300), t10: S.t20ms(x, a0), cent: centroid(x, a0, 100) };
  if (RANGE[v]) { m.f = pitchTrack(x, a0, RANGE[v]); m.cyc = cycles(x, a0, 6); m.per100 = S.periodMs(x, a0, Math.round(0.1 * SR), 30, 1000); }
  return m;
}
function f1(v) { return isFinite(v) ? v.toFixed(1) : 'n/a'; }

async function main() {
  var args = process.argv.slice(2), voices = V808.slice(), jsonOut = null, cmp = null, identity = V909.slice(), hashOnly = false, dumpDir = null, againstDir = null, diffs = [], keysOverride = null;
  for (var i = 0; i < args.length; i++) {
    if (args[i] === '--voices') voices = args[++i].split(',');
    else if (args[i] === '--all') voices = V808.concat(V909);
    else if (args[i] === '--json') jsonOut = args[++i];
    else if (args[i] === '--compare') cmp = JSON.parse(fs.readFileSync(args[++i], 'utf8'));
    else if (args[i] === '--identity') identity = args[++i].split(',');
    else if (args[i] === '--hash-only') hashOnly = true;
    else if (args[i] === '--dump') dumpDir = args[++i];
    else if (args[i] === '--keys') keysOverride = args[++i].split(',');
    else if (args[i] === '--against') againstDir = args[++i];
    else { console.error('drums-bench.js: unknown argument ' + args[i]); process.exit(2); }
  }
  var playwright = null;
  ['playwright', '/opt/node22/lib/node_modules/playwright'].some(function (m) { try { playwright = require(m); return true; } catch (e) { return false; } });
  if (!playwright) { console.error('drums-bench.js: Playwright not found'); process.exit(2); }
  var server = await S.startServer(REPO), port = server.address().port;
  var browser = await playwright.chromium.launch({ executablePath: S.CHROMIUM, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
  var out = {};
  try {
    var page = await browser.newPage();
    await page.addInitScript({ content: S.SEEDED_RANDOM });
    await page.goto('http://127.0.0.1:' + port + '/app/index.html', { waitUntil: 'load' });
    for (var vi = 0; vi < voices.length; vi++) {
      var v = voices[vi], keys = ['def', 'acc'].concat(hashOnly ? [] : (keysOverride || EXTRA[v] || []));
      out[v] = {};
      for (var ki = 0; ki < keys.length; ki++) {
        var b64 = await page.evaluate(S.pageRender, { type: v, opts: optsOf(keys[ki]), ev: evOf(keys[ki]), secs: secsOf(v), sr: SR });
        var xs = S.decodeF32(b64), fname = v + '_' + keys[ki].replace(/[^a-z0-9.]/gi, '_') + '.f32';
        out[v][keys[ki]] = measure(v, keys[ki], xs);
        if (dumpDir) { fs.mkdirSync(dumpDir, { recursive: true }); fs.writeFileSync(require('path').join(dumpDir, fname), Buffer.from(new Float32Array(xs).buffer)); }
        if (againstDir && identity.indexOf(v) >= 0) {
          var fp = require('path').join(againstDir, fname);
          if (fs.existsSync(fp)) {
            var bb = fs.readFileSync(fp), ref = new Float32Array(bb.buffer, bb.byteOffset, bb.length / 4), md = 0, n = Math.max(ref.length, xs.length);
            for (var si = 0; si < n; si++) { var dd = Math.abs((xs[si] || 0) - (ref[si] || 0)); if (dd > md) md = dd; }
            diffs.push({ v: v, k: keys[ki], max: md });
          }
        }
      }
    }
  } catch (e) { console.error('drums-bench.js: harness error: ' + (e && e.message || e)); await browser.close(); server.close(); process.exit(2); }
  await browser.close(); server.close();

  if (!hashOnly) {
    voices.forEach(function (v) {
      var d = out[v].def, a = out[v].acc;
      console.log(v + '  peak ' + f1(d.peakDb) + ' / acc ' + f1(a.peakDb) + ' dBFS (x' + Math.pow(10, (a.peakDb - d.peakDb) / 20).toFixed(2) + ')  rms300 ' + f1(d.rmsDb) + ' / ' + f1(a.rmsDb) +
        '  t10 ' + f1(d.t10) + ' ms (acc ' + f1(a.t10) + ')  cent ' + f1(d.cent) + ' Hz (acc ' + f1(a.cent) + ')');
      Object.keys(out[v]).forEach(function (k) {
        var m = out[v][k];
        var line = '    ' + (k + '            ').slice(0, 12) + ' t10 ' + f1(m.t10) + '  cent ' + f1(m.cent) + '  peak ' + f1(m.peakDb);
        if (m.f) line += '  per100 ' + f1(m.per100) + ' ms  f@0/5/10/20/40/80ms ' + m.f.map(f1).join(' ') + '  cyc ' + m.cyc.map(function (c) { return c.hz.toFixed(0) + '@' + c.ms.toFixed(1); }).join(' ');
        console.log(line);
      });
    });
  }
  var broken = [];
  if (cmp) {
    identity.forEach(function (v) {
      if (!out[v] || !cmp[v]) return;
      Object.keys(out[v]).forEach(function (k) { if (cmp[v][k] && cmp[v][k].sha !== out[v][k].sha) broken.push(v + ' ' + k); });
    });
    var checked = identity.filter(function (v) { return out[v] && cmp[v]; });
    console.log('identity against the file: ' + (broken.length ? 'BROKEN ' + broken.join(', ') : 'identical') + ' (' + checked.join(' ') + ')');
  }
  if (againstDir) {
    var worst = diffs.reduce(function (m, d) { return d.max > m.max ? d : m; }, { max: 0, v: '-', k: '-' });
    var nz = diffs.filter(function (d) { return d.max > 0; }).map(function (d) { return d.v + ' ' + d.k + ' ' + d.max.toExponential(2); });
    console.log('largest sample difference against ' + againstDir + ': ' + worst.max.toExponential(2) + ' (' + worst.v + ' ' + worst.k + '), ' + diffs.length + ' renders; non-zero: ' + (nz.join(', ') || 'none'));
    var ALLOW = { rs909: 1e-4, sd909: 1e-6 };
    diffs.forEach(function (d) { if (d.max > (ALLOW[d.v] || 0)) broken.push(d.v + ' ' + d.k + ' differs by ' + d.max.toExponential(2)); });
  }
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1));
  process.exit(broken.length ? 1 : 0);
}
main().catch(function (e) { console.error('drums-bench.js: ' + (e && e.stack || e)); process.exit(2); });
