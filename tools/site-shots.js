#!/usr/bin/env node
/* tools/site-shots.js (N1, Brand team): takes the small screenshots the demo front page shows, in headless Chromium at
 * deviceScaleFactor 2, and stores compressed WebP copies under site/img/ (the page is 640 px wide in CSS, so 1280 px in
 * the file). One of the app (System Editor, the demo song) and one per instrument page. Needs /usr/bin/ffmpeg for the WebP encoding.
 * Usage: node tools/site-shots.js */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process'), http = require('http');
var ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'site', 'img'), TMP = path.join(ROOT, 'tools', 'out', 'site-shots');
var FFMPEG = process.env.FFMPEG || '/usr/bin/ffmpeg';
var PAGES = [
  ['app', '/app/?demo=1', true], ['rc-303', '/app/solo/303.html'], ['rc-d', '/app/solo/d.html'], ['rc-106', '/app/solo/106.html'],
  ['rc-808', '/app/solo/808.html'], ['rc-909', '/app/solo/909.html']
];
function serve() {
  var types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.WAV': 'audio/wav', '.md': 'text/plain', '.ico': 'image/x-icon' };
  var srv = http.createServer(function (req, res) {
    var u = decodeURIComponent(req.url.split('?')[0]);
    if (u === '/api/separate') { res.setHeader('content-type', 'application/json'); return res.end(fs.readFileSync(path.join(ROOT, 'hosted', 'separate.json'))); }
    var f = path.join(ROOT, u);
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f)); } catch (e) { res.statusCode = 404; res.end(); }
  });
  return new Promise(function (ok) { srv.listen(0, '127.0.0.1', function () { ok(srv); }); });
}
(async function () {
  var pw = require(process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright');
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
  var srv = await serve(), base = 'http://127.0.0.1:' + srv.address().port;
  var browser = await pw.chromium.launch();
  try {
    for (var p of PAGES) {
      var page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
      await page.goto(base + p[1]); await page.waitForTimeout(1500);
      if (p[2]) await page.click('#start-audio');
      else await page.click('button:has-text("Tap to start")');
      await page.waitForTimeout(1200);
      var png = path.join(TMP, p[0] + '.png'); await page.screenshot({ path: png }); await page.close();
      var out = path.join(OUT, p[0] + '.webp');
      var r = cp.spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=1280:-2', '-c:v', 'libwebp', '-quality', '78', out], { encoding: 'utf8' });
      if (r.status !== 0) throw new Error(r.stderr);
      console.log(path.relative(ROOT, out) + ' ' + fs.statSync(out).size + ' bytes');
    }
  } finally { await browser.close(); srv.close(); }
})().catch(function (e) { console.error(e && e.stack || e); process.exit(1); });
