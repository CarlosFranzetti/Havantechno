#!/usr/bin/env node
/* tools/site-video.js (N1, Brand team): records the short usage video of the demo site.
 * Playwright's recordVideo on headless Chromium, 1280x720, driving app/index.html through its real buttons: start audio,
 * play, add a RC-303 track, open its panel, turn a knob, Step View, Mixer, Export dialog. Captions are burned into the
 * picture (a DOM bar added to the page) and written as WebVTT. The recording is SILENT (headless Chromium records no
 * audio): nobody has listened to the app, and the video does not present a sound.
 *
 * Output (committed): site/video/recut-usage.webm, recut-usage.mp4, recut-usage-poster.jpg, recut-usage.vtt, captions.json
 * Raw recording and scratch go to tools/out/site-video/ (git-ignored).
 * Needs /usr/bin/ffmpeg (FFMPEG to override) and Playwright (PLAYWRIGHT_PATH, default /opt/node22/lib/node_modules/playwright).
 * Usage: node tools/site-video.js [--keep-raw]     (about 70 s of wall clock) */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process'), http = require('http');
var ROOT = path.resolve(__dirname, '..');
var OUTDIR = path.join(ROOT, 'tools', 'out', 'site-video');
var SITE = path.join(ROOT, 'site', 'video');
var FFMPEG = process.env.FFMPEG || '/usr/bin/ffmpeg';

function serve() { // a plain static server on a free port (no COOP/COEP needed)
  var types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
    '.png': 'image/png', '.wav': 'audio/wav', '.WAV': 'audio/wav', '.md': 'text/plain', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
  var srv = http.createServer(function (req, res) {
    var u = decodeURIComponent(req.url.split('?')[0]);
    if (u === '/api/separate') { res.setHeader('content-type', 'application/json'); return res.end(fs.readFileSync(path.join(ROOT, 'hosted', 'separate.json'))); }
    var f = path.join(ROOT, u); if (f.indexOf(ROOT) !== 0) { res.statusCode = 403; return res.end(); }
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); var b = fs.readFileSync(f);
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(b); } catch (e) { res.statusCode = 404; res.end('not found'); }
  });
  return new Promise(function (ok) { srv.listen(0, '127.0.0.1', function () { ok(srv); }); });
}

(async function () {
  var pw = require(process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright');
  fs.mkdirSync(OUTDIR, { recursive: true }); fs.mkdirSync(SITE, { recursive: true });
  fs.readdirSync(OUTDIR).forEach(function (f) { if (/\.webm$/.test(f)) fs.unlinkSync(path.join(OUTDIR, f)); });
  var srv = await serve(), base = 'http://127.0.0.1:' + srv.address().port;
  var browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  var ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: OUTDIR, size: { width: 1280, height: 720 } } });
  var page = await ctx.newPage();
  var errors = []; page.on('console', function (m) { if (m.type() === 'error') errors.push(m.text()); });
  var t0 = Date.now(), caps = [];
  var CAPS = '#site-cap{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99999;max-width:1000px;padding:10px 20px;' +
    'font:600 22px/1.3 system-ui,sans-serif;color:#fff;background:rgba(11,11,16,.88);border:1px solid #ff5fa2;border-radius:6px;text-align:center;pointer-events:none}';
  async function cap(text) {
    var t = (Date.now() - t0) / 1000;
    if (caps.length) caps[caps.length - 1].end = t;
    caps.push({ start: t, end: null, text: text });
    await page.evaluate(function (a) {
      var d = document.getElementById('site-cap');
      if (!d) { var s = document.createElement('style'); s.textContent = a.css; document.head.appendChild(s); d = document.createElement('div'); d.id = 'site-cap'; document.body.appendChild(d); }
      d.textContent = a.text;
    }, { text: text, css: CAPS });
  }
  var wait = function (ms) { return page.waitForTimeout(ms); };

  await page.goto(base + '/app/?demo=1'); await wait(1500);   // the demo song: a bare /app/ opens an empty project, and the captions speak of the demo arrangement
  await cap('ReCut in a browser. Audio starts after one click.'); await wait(2500);
  await page.click('#start-audio'); await wait(1200);
  await cap('Play: the built-in demo arrangement runs on the timeline.');
  await page.click('button[aria-label="Play"]'); await wait(5000);

  await cap('+ track: add a bass line synth, the RC-303.');
  await page.click('button:has-text("+ track")'); await wait(1600);
  await page.click('button:has-text("Bass line synth (RC-303)")'); await wait(2500);

  await cap('Double-click the new track to open the RC-303\'s panel.');
  var opened = false;
  try { // the new track's row is selected, so its instrument is the second box of the device row: double-click that box's head
    var dv = await page.locator('.se-chain .se-dev').nth(1).boundingBox();
    await page.mouse.dblclick(dv.x + 60, dv.y + 14); await wait(600);
    await page.evaluate(function () { window.getSelection().removeAllRanges(); });
    opened = (await page.locator('.wn-win').count()) > 0;
    if (!opened) errors.push('dblclick: no device window opened');
  } catch (e) { errors.push('dblclick: ' + e.message); }
  await wait(2500);

  await cap('Turn a knob: drag it up or down; a label shows its value.');
  try {
    var k = page.locator('.wn-win [aria-label="Cut off freq"]').first();
    var bb = await k.boundingBox();
    if (bb) { var cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
      await page.mouse.move(cx, cy); await page.mouse.down();
      for (var i = 0; i < 30; i++) { await page.mouse.move(cx, cy - i * 3); await wait(45); }
      for (i = 0; i < 30; i++) { await page.mouse.move(cx, cy - 90 + i * 4); await wait(45); }
      await page.mouse.up(); } else errors.push('knob not found');
  } catch (e) { errors.push('knob: ' + e.message); }
  await wait(1500);

  await cap('Step View: write a pattern by clicking steps.');
  await page.keyboard.press('Escape');
  await page.click('button[aria-label^="Step View"]'); await wait(3500);
  try { var steps = page.locator('.hv-step'); var n = await steps.count();
    for (var j = 0; j < Math.min(n, 16); j += 3) { await steps.nth(j).click({ timeout: 1500 }); await wait(350); } } catch (e) { /* ignore */ }
  await wait(2000);

  await cap('Mixer: levels, pans, mutes and solos for every track.');
  await page.click('button[aria-label^="Mixer"]'); await wait(5000);

  await cap('Export: the mix or stems, the whole song or a span, as WAV.');
  await page.click('button:has-text("Export…")'); await wait(5500);
  await page.keyboard.press('Escape'); await wait(800);

  await cap('This recording is silent. Nobody has listened to ReCut yet.');
  await page.click('button[aria-label^="System Editor"]'); await wait(4500);
  if (caps.length) caps[caps.length - 1].end = (Date.now() - t0) / 1000;
  var dur = (Date.now() - t0) / 1000;

  var vpath = await page.video().path();
  await ctx.close(); await browser.close(); srv.close();

  function ts(s) { var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = (s % 60).toFixed(3).padStart(6, '0'); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + x; }
  var vtt = 'WEBVTT\n\n' + caps.map(function (c, i) { return (i + 1) + '\n' + ts(c.start) + ' --> ' + ts(c.end) + '\n' + c.text + '\n'; }).join('\n');
  fs.writeFileSync(path.join(SITE, 'recut-usage.vtt'), vtt);
  fs.writeFileSync(path.join(SITE, 'captions.json'), JSON.stringify(caps.map(function (c) { return { start: +c.start.toFixed(1), end: +c.end.toFixed(1), text: c.text }; }), null, 1) + '\n');

  function ff(args) { var r = cp.spawnSync(FFMPEG, ['-y', '-loglevel', 'error'].concat(args), { encoding: 'utf8' }); if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr); }
  ff(['-i', vpath, '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '38', '-row-mt', '1', '-pix_fmt', 'yuv420p', path.join(SITE, 'recut-usage.webm')]);
  ff(['-i', vpath, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(SITE, 'recut-usage.mp4')]);
  ff(['-ss', '7', '-i', vpath, '-frames:v', '1', '-q:v', '4', path.join(SITE, 'recut-usage-poster.jpg')]);
  ['webm', 'mp4'].forEach(function (e) { console.log('recut-usage.' + e + ': ' + fs.statSync(path.join(SITE, 'recut-usage.' + e)).size + ' bytes'); });
  console.log('duration ' + dur.toFixed(1) + ' s, opened panel by double-click: ' + opened + ', console errors: ' + errors.length);
  errors.forEach(function (e) { console.log('  ' + e); });
  if (!process.argv.includes('--keep-raw')) try { fs.unlinkSync(vpath); } catch (e) { /* ignore */ }
})().catch(function (e) { console.error(e && e.stack || e); process.exit(1); });
