#!/usr/bin/env node
/* app/build/make-brand-files.js (N1, Brand team): regenerates every raster and container icon from the mark's path data
 * (the same data as app/assets/brand/recut-mark.svg). Original artwork. Headless Chromium through Playwright draws each
 * size as vectors (no downscaling); the .ico and .icns containers are written by hand as lists of PNGs.
 *
 * Writes:
 *   app/assets/brand/  favicon.ico (16, 32, 48), apple-touch-icon.png (180), icon-192.png, icon-512.png,
 *                      icon-maskable-512.png, social-preview.png (1280x640), site.webmanifest
 *   favicon.ico        (repository root: browsers ask for /favicon.ico whatever the page says)
 *   app/build/         icon.png (1024), icon.ico (16 24 32 48 64 128 256), icon.icns (see ICNS below),
 *                      icons/<N>x<N>.png (16 24 32 48 64 128 256 512 1024) for Linux
 *
 * Usage: node app/build/make-brand-files.js
 * Env:   PLAYWRIGHT_PATH (default /opt/node22/lib/node_modules/playwright), CHROMIUM_PATH (default: Playwright's own) */
'use strict';
var fs = require('fs'), path = require('path');
var ROOT = path.resolve(__dirname, '..', '..');
var BRAND = path.join(ROOT, 'app', 'assets', 'brand');
var BUILD = path.join(ROOT, 'app', 'build');

var MARK = 'M2 16.8 20 16.8 20 53.8 2 59.2ZM2 69.6 20 64.2 20 83.2 2 83.2ZM28 0.8 46 0.8 46 46 28 51.4ZM28 61.8 46 56.4 46 99.2 28 99.2ZM54 6.8 72 6.8 72 38.2 54 43.6ZM54 54 72 48.6 72 93.2 54 93.2ZM80 20.8 98 20.8 98 30.4 80 35.8ZM80 46.2 98 40.8 98 79.2 80 79.2Z';
var PINK = '#ff5fa2', GROUND = '#0b0b10', LINE = '#2a2a36';

// Runs in the page. kind: 'app' (rounded square inset 6.25%, as make-icon.js), 'site' (the favicon.svg shape),
// 'touch' (full-bleed square, mark at 76%), 'maskable' (full-bleed, mark at 54% so it sits inside the 80% safe circle).
var PAGE_FN = function (kind, size, markPath, pink, ground, line) {
  var c = document.createElement('canvas'); c.width = c.height = size;
  var x = c.getContext('2d'), k = size / 100, p = new Path2D(markPath);
  function rr(a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  var s, r0, in0;
  if (kind === 'app') {
    in0 = 6.25 * k; rr(in0, in0, size - 2 * in0, size - 2 * in0, 19.5 * k * 1.0);
    x.fillStyle = ground; x.fill();
    if (size >= 128) { rr(in0, in0, size - 2 * in0, size - 2 * in0, 19.5 * k); x.lineWidth = Math.max(1, size / 100); x.strokeStyle = line; x.stroke(); }
    s = 0.6;
  } else if (kind === 'site') { rr(0, 0, size, size, 22 * k); x.fillStyle = ground; x.fill(); s = 0.76; }
  else if (kind === 'touch') { x.fillStyle = ground; x.fillRect(0, 0, size, size); s = 0.76; }
  else { x.fillStyle = ground; x.fillRect(0, 0, size, size); s = 0.54; }
  x.save(); x.translate(size * (1 - s) / 2, size * (1 - s) / 2); x.scale(k * s, k * s); x.fillStyle = pink; x.fill(p); x.restore();
  return c.toDataURL('image/png');
};

function ico(pngs) { // pngs: [{size, buf}] -> Buffer (ICONDIR, ICONDIRENTRYs, PNG data; 256 is written as 0)
  var n = pngs.length, head = Buffer.alloc(6 + 16 * n), off = 6 + 16 * n;
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(n, 4);
  pngs.forEach(function (e, i) {
    var o = 6 + 16 * i;
    head[o] = e.size >= 256 ? 0 : e.size; head[o + 1] = e.size >= 256 ? 0 : e.size; head[o + 2] = 0; head[o + 3] = 0;
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(e.buf.length, o + 8); head.writeUInt32LE(off, o + 12);
    off += e.buf.length;
  });
  return Buffer.concat([head].concat(pngs.map(function (e) { return e.buf; })));
}

// ICNS: 'icns' + total length (big-endian), then entries of type(4) + length(4, header included) + PNG data.
// Types written: icp4 16, icp5 32, icp6 64, ic07 128, ic08 256, ic09 512, ic10 1024 (512@2x), ic11 32 (16@2x),
// ic12 64 (32@2x), ic13 256 (128@2x), ic14 512 (256@2x). All PNG; no Mac has opened the result.
var ICNS = [['icp4', 16], ['icp5', 32], ['icp6', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024],
            ['ic11', 32], ['ic12', 64], ['ic13', 256], ['ic14', 512]];
function icns(get) {
  var parts = ICNS.map(function (t) {
    var d = get(t[1]), h = Buffer.alloc(8); h.write(t[0], 0, 'ascii'); h.writeUInt32BE(8 + d.length, 4); return Buffer.concat([h, d]);
  });
  var body = Buffer.concat(parts), h = Buffer.alloc(8); h.write('icns', 0, 'ascii'); h.writeUInt32BE(8 + body.length, 4);
  return Buffer.concat([h, body]);
}

function manifest() {
  var t = fs.readFileSync(path.join(ROOT, 'app', 'ui', 'theme.css'), 'utf8');
  var bg = /--bg:\s*(#[0-9a-f]{6})/i.exec(t)[1], brand = /--brand:\s*(#[0-9a-f]{6})/i.exec(t)[1];
  return JSON.stringify({
    name: 'ReCut', short_name: 'ReCut',
    description: 'A remix program that takes a record apart and builds it again with its own instruments.',
    start_url: '../../../', scope: '../../../', display: 'standalone', background_color: bg, theme_color: bg,
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  }, null, 2) + '\n';
}

(async function () {
  var pw = require(process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright');
  var opts = { headless: true };
  var exe = process.env.CHROMIUM_PATH || '';
  if (exe) { try { if (fs.statSync(exe).isFile()) opts.executablePath = exe; } catch (e) { /* a folder */ } }
  var browser = await pw.chromium.launch(opts);
  try {
    var page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 1 });
    await page.setContent('<!doctype html><meta charset="utf-8">');
    var cache = {};
    async function draw(kind, size) {
      var key = kind + size;
      if (!cache[key]) {
        var url = await page.evaluate('(' + PAGE_FN.toString() + ')(' + JSON.stringify(kind) + ',' + size + ',' + JSON.stringify(MARK) + ',' +
          JSON.stringify(PINK) + ',' + JSON.stringify(GROUND) + ',' + JSON.stringify(LINE) + ')');
        cache[key] = Buffer.from(url.split(',')[1], 'base64');
      }
      return cache[key];
    }
    var log = [];
    function put(file, buf) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, buf); log.push(path.relative(ROOT, file) + ' (' + buf.length + ' bytes)'); }

    // site icons
    var favPngs = [];
    for (var n of [16, 32, 48]) favPngs.push({ size: n, buf: await draw('site', n) });
    var fav = ico(favPngs);
    put(path.join(BRAND, 'favicon.ico'), fav); put(path.join(ROOT, 'favicon.ico'), fav);
    put(path.join(BRAND, 'apple-touch-icon.png'), await draw('touch', 180));
    put(path.join(BRAND, 'icon-192.png'), await draw('site', 192));
    put(path.join(BRAND, 'icon-512.png'), await draw('site', 512));
    put(path.join(BRAND, 'icon-maskable-512.png'), await draw('maskable', 512));
    put(path.join(BRAND, 'site.webmanifest'), Buffer.from(manifest()));

    // social preview: the dark logo on the ground, one line of text
    var logo = fs.readFileSync(path.join(BRAND, 'recut-logo-dark.svg'), 'utf8').replace(/<svg /, '<svg width="760" height="189.1" ');
    var social = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:1280px;height:640px;background:' + GROUND + '}' +
      'body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:44px;font:500 34px/1.3 system-ui,"Segoe UI",sans-serif;color:#8a8aa0}' +
      '.bar{width:120px;height:4px;background:' + PINK + '}p{margin:0;text-align:center}b{color:#d8d8e6;font-weight:600}</style>' +
      logo + '<div class="bar"></div><p>A remix program that takes a record apart<br>and builds it again with its own instruments.</p>';
    await page.setContent(social);
    put(path.join(BRAND, 'social-preview.png'), await page.screenshot({ clip: { x: 0, y: 0, width: 1280, height: 640 } }));

    // binaries
    put(path.join(BUILD, 'icon.png'), await draw('app', 1024));
    var icoSizes = [16, 24, 32, 48, 64, 128, 256], bp = [];
    for (n of icoSizes) bp.push({ size: n, buf: await draw('app', n) });
    put(path.join(BUILD, 'icon.ico'), ico(bp));
    var sizes = {};
    for (var t of ICNS) sizes[t[1]] = await draw('app', t[1]);
    put(path.join(BUILD, 'icon.icns'), icns(function (s) { return sizes[s]; }));
    for (n of [16, 24, 32, 48, 64, 128, 256, 512, 1024]) put(path.join(BUILD, 'icons', n + 'x' + n + '.png'), await draw('app', n));
    console.log(log.join('\n'));
  } finally { await browser.close(); }
})().catch(function (e) { console.error(e && e.stack || e); process.exit(1); });
