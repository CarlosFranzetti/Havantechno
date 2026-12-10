#!/usr/bin/env node
/* tools/pages-audio-check.js (Studio Crew G1, 10 December 2026): the instrument pages keep sounding.
 *
 *   node tools/pages-audio-check.js [--secs 20] [--cpu 4] [--pages 303,106,d,808,909] [--no-faults]
 *
 * Serves the repository on a free port, opens each page of app/solo/ in headless Chromium (Playwright), taps start, throttles
 * the main thread (CDP, default 4x) and reads the page's output every 250 ms through an AnalyserNode on a tap put in front of
 * the context's destination (an init script). Rows per page: it starts; the output never stays below -80 dBFS for longer
 * than 1.5 s (the watchdog's own floor: the stored patterns rest at most a few sixteenths); no non-finite sample; the
 * context stays running; the watchdog made no recovery (no false alarm); the state line under the bar is there and names
 * the context and the engine. Then, on the HVT-303 page, three faults are made and the page must notice and recover:
 * the instrument's output disconnected (sound back within 4 s, the line says why), the context suspended (running again
 * within 1 s), and the engine switched to plain Web Audio (the instrument says 'fallback' and sounds).
 * Prints one line per row and `OK: N checks passed` / `FAIL: n of N`; exits 0 or 1. About 2 minutes with the defaults.
 */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const SECS = +arg('secs', 20), CPU = +arg('cpu', 4), PAGES = String(arg('pages', '303,106,d,808,909')).split(',');
const FAULTS = argv.indexOf('--no-faults') < 0;
const GLOBAL = { '303': 'HVT303', '106': 'HVT106', d: 'HVTD', '808': 'HVT808', '909': 'HVT909' };
const FLOOR = 1e-4, MAX_QUIET = 1.5;

function loadPlaywright() {
  for (const p of ['playwright', '/opt/node-tools/node_modules/playwright', 'playwright-core']) { try { return require(p); } catch (e) { /* next */ } }
  try { return require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright')); } catch (e) { /* none */ }
  throw new Error('Playwright not found');
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wav': 'audio/wav' };
function serve() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const abs = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!abs.startsWith(ROOT) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(abs)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(abs).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}
// the tap: each AudioContext's destination getter returns a gain that feeds the real destination and an analyser
const TAP = `(function () {
  const get = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination').get;
  Object.defineProperty(BaseAudioContext.prototype, 'destination', { configurable: true, get: function () {
    const d = get.call(this); if (!(this instanceof AudioContext)) return d;
    if (!this.__tap) { const g = new GainNode(this), a = new AnalyserNode(this, { fftSize: 16384 });
      AudioNode.prototype.connect.call(g, d); AudioNode.prototype.connect.call(g, a); this.__tap = g; this.__an = a; window.__ctx = this;
      Object.defineProperty(g, 'maxChannelCount', { get: () => d.maxChannelCount }); }
    return this.__tap; } });
  window.__read = function () { const c = window.__ctx; if (!c) return null; const b = new Float32Array(c.__an.fftSize); c.__an.getFloatTimeDomainData(b);
    let pk = 0, bad = 0; for (const x of b) { if (!isFinite(x)) bad++; else if (Math.abs(x) > pk) pk = Math.abs(x); } return { pk, bad, st: c.state, t: c.currentTime }; };
})();`;

const rows = [];
function row(ok, name, info) { rows.push(ok); console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  (' + info + ')' : '')); }

async function open(browser, port, name) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(TAP);
  const cdp = await context.newCDPSession(page);
  if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  await page.goto('http://127.0.0.1:' + port + '/app/solo/' + name + '.html', { waitUntil: 'load' });
  await page.waitForTimeout(600);
  await page.click('#so-start');
  await page.waitForFunction(g => window[g] && window[g].started && window[g].started(), GLOBAL[name], { timeout: 15000 });
  return { context, page, errors, G: GLOBAL[name] };
}
// record for secs: the longest run below the floor (after the first second), non-finite reads, states seen
async function record(page, secs) {
  let quiet = 0, longest = 0, bad = 0, peak = 0; const states = {}; const t0 = Date.now(), gaps = [];
  let prev = null;
  while (Date.now() - t0 < secs * 1000) {
    const r = await page.evaluate(() => window.__read());
    if (r) {
      states[r.st] = (states[r.st] || 0) + 1; bad += r.bad; peak = Math.max(peak, r.pk);
      const dt = prev == null ? 0 : r.t - prev; prev = r.t;
      if (r.pk < FLOOR && Date.now() - t0 > 1000) { quiet += dt; longest = Math.max(longest, quiet); } else quiet = 0;
      gaps.push(r.pk);
    }
    await page.waitForTimeout(250);
  }
  return { longest, bad, peak, states };
}
const audio = (page, G) => page.evaluate(g => { const h = window[g]; const s = document.getElementById('so-state'); return { a: h.audioState || null, line: s ? s.textContent : null, engine: h.engine }; }, G);

(async () => {
  const pw = loadPlaywright();
  const { srv, port } = await serve();
  const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    for (const name of PAGES) {
      let o;
      try { o = await open(browser, port, name); } catch (e) { row(false, name + ': starts', e.message); continue; }
      row(true, name + ': starts');
      const m = await record(o.page, SECS);
      row(m.longest <= MAX_QUIET, name + ': never quiet for more than ' + MAX_QUIET + ' s in ' + SECS + ' s at CPU ' + CPU + 'x', 'longest ' + m.longest.toFixed(2) + ' s, peak ' + m.peak.toFixed(3));
      row(m.bad === 0, name + ': no non-finite sample', m.bad + ' seen');
      row(Object.keys(m.states).join() === 'running', name + ': context running throughout', JSON.stringify(m.states));
      const s = await audio(o.page, o.G);
      row(!!(s.a && s.a.recoveries === 0), name + ': the watchdog made no recovery', s.a ? s.a.recoveries + ' ' + s.a.message : 'no audioState');
      row(!!(s.line && /context running/.test(s.line) && /(AudioWorklet|Web Audio|plain nodes)/.test(s.line)), name + ': the state line names the context and the engine', s.line);
      row(o.errors.length === 0, name + ': no page error', o.errors.join(' | '));
      if (FAULTS && name === '303') {
        const p = o.page;
        // 1. the instrument's output disconnected: the watchdog hears silence while notes are played, and rebuilds
        await p.evaluate(g => window[g].host().engine().tracks.tb303.inst.out.disconnect(), o.G);
        const t1 = Date.now(); let back = null;
        await p.waitForTimeout(500);
        while (Date.now() - t1 < 8000) { const r = await p.evaluate(() => window.__read()); if (r && r.pk > 0.01 && Date.now() - t1 > 600) { const s1 = await audio(p, o.G); if (s1.a.recoveries > 0) { back = (Date.now() - t1) / 1000; break; } } await p.waitForTimeout(200); }
        const s1 = await audio(p, o.G);
        row(back != null && back <= 4, '303 fault: output disconnected -> sound back within 4 s', back == null ? 'not back; ' + s1.line : back.toFixed(1) + ' s');
        row(!!(s1.line && /Silent for/.test(s1.line)), '303 fault: the state line says why', s1.line);
        // 2. the context suspended: resumed by the watchdog
        await p.evaluate(() => window.__ctx.suspend());
        await p.waitForTimeout(1000);
        const st = await p.evaluate(() => window.__ctx.state);
        row(st === 'running', '303 fault: suspended context -> running again within 1 s', st);
        // 3. the plain Web Audio engine (the 909 page's kind)
        await p.evaluate(g => window[g].setEngine('webaudio'), o.G);
        await p.waitForTimeout(1500);
        const s3 = await audio(p, o.G), m3 = await record(p, 4);
        row(s3.engine === 'fallback' && m3.peak > 0.01 && m3.longest <= MAX_QUIET, '303: the plain Web Audio engine plays', 'engine ' + s3.engine + ', peak ' + m3.peak.toFixed(3) + ', longest quiet ' + m3.longest.toFixed(2) + ' s');
        await p.evaluate(g => window[g].setEngine('worklet'), o.G);      // the visitor's choice is stored: put it back
      }
      await o.context.close();
    }
  } finally { await browser.close(); srv.close(); }
  const fails = rows.filter(x => !x).length;
  console.log(fails ? 'FAIL: ' + fails + ' of ' + rows.length : 'OK: ' + rows.length + ' checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
