#!/usr/bin/env node
/* app/build/make-icon.js: draws the ReCut app icon (original artwork, no third-party material) as a 1024 px PNG
 * with headless Chromium (Playwright). The mark is the splice: four waveform bars cut on a slant and slipped apart,
 * in the brand pink (#ff5fa2) on the dark ground (#0b0b10). Same path data as app/assets/brand/recut-mark.svg.
 * electron-builder derives the .icns, .ico and Linux sizes from build/icon.png.
 *
 * Usage: node app/build/make-icon.js [out.png]      (default: app/build/icon.png)
 * Env:   PLAYWRIGHT_PATH (default /opt/node22/lib/node_modules/playwright), CHROMIUM_PATH (default /opt/pw-browsers/chromium) */
'use strict';
var fs = require('fs'), path = require('path');
var OUT = path.resolve(process.argv[2] || path.join(__dirname, 'icon.png'));
var SIZE = 1024;

var HTML = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}</style>' +
  '<canvas id="c" width="' + SIZE + '" height="' + SIZE + '"></canvas><script>' +
  'var c=document.getElementById("c"),x=c.getContext("2d");' +
  'function rr(a,b,w,h,r){x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath();}' +
  // ground: rounded square with the 10% margin the desktop platforms expect
  'rr(64,64,896,896,200);x.fillStyle="#0b0b10";x.fill();' +
  'rr(64,64,896,896,200);x.lineWidth=10;x.strokeStyle="#2a2a36";x.stroke();' +
  // mark: four waveform bars sliced on a slant, the lower halves slipped down and the upper halves up (the splice)
  'x.fillStyle="#ff5fa2";x.save();x.translate(212,212);x.scale(6,6);x.fill(new Path2D("M2 16.8 20 16.8 20 53.8 2 59.2ZM2 69.6 20 64.2 20 83.2 2 83.2ZM28 0.8 46 0.8 46 46 28 51.4ZM28 61.8 46 56.4 46 99.2 28 99.2ZM54 6.8 72 6.8 72 38.2 54 43.6ZM54 54 72 48.6 72 93.2 54 93.2ZM80 20.8 98 20.8 98 30.4 80 35.8ZM80 46.2 98 40.8 98 79.2 80 79.2Z"));x.restore();' +
  '</script>';

(async function () {
  var pw = require(process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright');
  var exe = process.env.CHROMIUM_PATH || '';
  var opts = { headless: true };
  if (exe) { try { if (fs.statSync(exe).isFile()) opts.executablePath = exe; } catch (e) { /* a folder: let Playwright find its own */ } }
  var browser = await pw.chromium.launch(opts);
  try {
    var page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1 });
    await page.setContent(HTML);
    var png = await page.locator('#c').screenshot({ omitBackground: true });
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, png);
    console.log('wrote ' + OUT + ' (' + png.length + ' bytes, ' + SIZE + 'x' + SIZE + ')');
  } finally { await browser.close(); }
})().catch(function (e) { console.error(e && e.stack || e); process.exit(1); });
