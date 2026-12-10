#!/usr/bin/env node
// tools/browser-check.js: headless Chromium smoke test of the web app (app/index.html).
//
// Serves the repo root on a random port (COOP/COEP headers), opens /app/index.html, then:
//   load -> missing globals -> click Start audio -> Play -> transport runs -> Step View (Tab)
//   -> open one device window (double-click its title) -> toggle one step -> Save
//   -> page errors and console errors -> report.
//
// Usage:   node tools/browser-check.js
// Env:     PLAYWRIGHT_PATH   default /opt/node22/lib/node_modules/playwright
//          CHROMIUM_PATH     default /opt/pw-browsers/chromium
//          BROWSER_CHECK_ROOT  serve another folder with the same app/index.html layout (for testing the check)
// Exit:    0 every check passed; 1 a failed check or a page/console error; 2 the harness could not run.
//
// Selectors and globals are the CONTRACT defaults. Each check prints the selector or global it tried,
// so a missing piece is named in the report and the owner (CONTRACT file table) can act on it.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.env.BROWSER_CHECK_ROOT || path.join(__dirname, '..'));
const APP_URL_PATH = '/app/index.html';
const PLAYWRIGHT_PATH = process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright';
const CHROMIUM_PATH = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

// Globals the app needs, with the file and the owner from CONTRACT.md's file table.
const GLOBALS = [
  ['Kit', 'app/engine/core.js', 'engine lead (existing)'],
  ['Synths', 'app/engine/synths.js', 'A7 (existing)'],
  ['Processors', 'app/engine/processors.js', 'A8 (existing)'],
  ['SongDoc', 'app/engine/songdoc.js', 'engine (existing)'],
  ['Sequencer', 'app/engine/sequencer.js', 'engine (existing)'],
  ['Song', 'app/engine/song.js', 'A7 (existing)'],
  ['Host', 'app/engine/host.js', 'A1'],
  ['Project', 'app/engine/project.js', 'A1'],
  ['Widgets', 'app/ui/widgets.js', 'A2'],
  ['Faces', 'app/ui/faces.js', 'A3'],
  ['SystemEditor', 'app/ui/system-editor.js', 'A4'],
  ['StepView', 'app/ui/step-view.js', 'A5'],
  ['Windows', 'app/ui/windows.js', 'A6'],
  ['Presets', 'app/engine/presets.js', 'W1 (Showroom Crew)'],
  ['Settings', 'app/ui/settings.js', 'V2 (Pressing Crew)'],
  ['Sampled909', 'app/engine/sampled909.js', 'K1 (Pressing Crew)'],
  ['Assets', 'app/engine/assets.js', 'G1 (Pressing Crew)'],
];

// Owner of each app file (CONTRACT.md file table), used to annotate HTTP 404s.
const FILE_OWNERS = {
  'ui/theme.css': 'A2', 'ui/widgets.js': 'A2', 'ui/faces.js': 'A3', 'ui/facedefs.js': 'A3',
  'ui/system-editor.js': 'A4', 'ui/step-view.js': 'A5', 'ui/windows.js': 'A6', 'ui/app.js': 'A6',
  'engine/host.js': 'A1', 'engine/project.js': 'A1', 'engine/selfcheck.js': 'A1',
  'engine/synths.js': 'A7', 'engine/song.js': 'A7', 'engine/processors.js': 'A8',
};

// Selector candidates, in order. The first visible match wins.
const SEL = {
  start: ['#start-audio', '#start-overlay button', '#start', '[data-action="start"]', '.start-overlay button',
    'button:text-is("Start audio")'],
  play: ['#frame [data-action="play"]', '#frame button[aria-label="Play"]', '#frame button:text-is("Play")',
    '#play', '[data-action="play"]', '[data-transport="play"]', 'button[aria-label="Play"]',
    'button[title="Play"]', 'button:text-is("Play")'],
  stepSwitch: ['[data-view-switch="step"]', '[data-view="step-switch"]', 'button:text-is("Step View")',
    'button:text-is("Step")'],
  stepMark: ['[data-view="step"]', '[data-view="step-view"]', '.step-grid', '[data-role="step-grid"]',
    '.step-view'],
  // A3's face title bar (hv-head) is used in both views; A4's System Editor title is the fallback.
  deviceTitle: ['.hv-head', '.se-dtitle[title^="Double-click"]', '[data-device-title]', '[data-role="device-title"]',
    '.device-title', '.dev-title', '.device-row .title'],
  stepCell: ['.step-grid button.hv-step', 'button.hv-step[aria-pressed]', '.step-grid [role="checkbox"]',
    '.step-grid [data-step]', '[data-step]', '.step-grid button', '.step-cell', '.steps button'],
  save: ['#save', '[data-action="save"]', 'button[aria-label="Save"]', 'button:text-is("Save")'],
};

// The Host instance: app.js must expose it on one of these (see app/README.md, "Checks").
const HOST_EXPR = '(window.RecutHost || (window.RecutApp && window.RecutApp.host) || window.host || null)';

const report = [];
let checkCount = 0;
let failCount = 0;
const pageErrors = [];
const consoleErrors = [];
const consoleWarnings = [];
const badResponses = [];

function pass(name, detail) {
  checkCount++;
  report.push('[PASS] ' + name + (detail ? ' - ' + detail : ''));
}
function fail(name, detail) {
  checkCount++;
  failCount++;
  report.push('[FAIL] ' + name + (detail ? ' - ' + detail : ''));
}
function note(line) {
  report.push('       ' + line);
}

function serve(root) {
  return http.createServer((req, res) => {
    const headers = {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cache-Control': 'no-store',
    };
    let urlPath;
    try {
      urlPath = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
    } catch (e) {
      res.writeHead(400, headers);
      res.end('bad url');
      return;
    }
    if (urlPath === '/favicon.ico') {
      res.writeHead(204, headers); // no icon in the repo; avoid a console 404 on every run
      res.end();
      return;
    }
    if (urlPath.endsWith('/')) urlPath += 'index.html';
    const file = path.join(root, urlPath);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, headers);
      res.end('not found');
      return;
    }
    headers['Content-Type'] = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, headers);
    res.end(fs.readFileSync(file));
  });
}

// First visible element among the candidate selectors, or null.
async function firstVisible(page, selectors) {
  for (const sel of selectors) {
    const loc = page.locator(sel).first();
    try {
      if ((await loc.count()) > 0 && (await loc.isVisible())) return { sel, loc };
    } catch (e) {
      // an invalid or unsupported selector on this page: try the next candidate
    }
  }
  return null;
}

async function localStorageSnapshot(page) {
  return page.evaluate(() => {
    const out = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        out[k] = localStorage.getItem(k);
      }
    } catch (e) {
      out.__error = String(e);
    }
    return out;
  }).catch(() => ({}));
}

async function hostState(page) {
  return page.evaluate(`(() => {
    const h = ${HOST_EXPR};
    if (!h || !h.transport) return null;
    return {
      playing: !!h.transport.playing,
      pos: typeof h.transport.pos === 'function' ? JSON.stringify(h.transport.pos()) : null,
      doc: typeof h.document === 'function' ? JSON.stringify(h.document()) : null,
      devices: typeof h.devices === 'function' ? h.devices().length : null,
    };
  })()`).catch((e) => ({ error: String(e) }));
}

// ---- Operator Crew U3 rows: New, the replace question, the import landing view, the new-instrument window, wording
async function shellChecks(page) {
  const ev = (f, a) => page.evaluate(f, a).catch((e) => ({ __err: String(e).split('\n')[0] }));
  const toastText = () => ev(() => { const t = document.querySelector('.ap-toast'); return t && !t.hidden ? t.textContent : ''; });
  const modalCount = () => page.locator('.ap-modal').count();
  // the Save just above went to a download: the toast says where
  const st = await toastText();
  if (/downloads folder/.test(st)) pass('save toast names the downloads folder', JSON.stringify(st));
  else fail('save toast names the downloads folder', 'toast was ' + JSON.stringify(st) + ' (owner U3, app.js doSave)');
  const status = await ev(() => document.getElementById('start-status') ? document.getElementById('start-status').textContent : null);
  if (status === '') pass('start status cleared after the start', '#start-status empty');
  else fail('start status cleared after the start', '#start-status reads ' + JSON.stringify(status));
  const rel = await ev(() => { const b = [...document.querySelectorAll('#frame button')].find((x) => /held/.test(x.textContent)); return b ? [b.textContent, b.title] : null; });
  if (rel && /^Release held knobs \(\d+\)$/.test(rel[0]) && /by hand/.test(rel[1]) && /arrangement/.test(rel[1])) pass('held knobs button named and explained', rel[0]);
  else fail('held knobs button named and explained', JSON.stringify(rel));

  // New on a song with no unsaved edits: no question, the small empty song
  const nb = page.locator('#frame [data-action="new"]');
  const nbOk = (await nb.count()) === 1 && /empty project/.test((await nb.getAttribute('title')) || '');
  if (nbOk) pass('New button with a tooltip', '[data-action="new"]');
  else fail('New button with a tooltip', 'no #frame [data-action="new"] with a title naming the new song (owner U3, app.js)');
  await ev(() => { try { RecutApp.host.transport.stop(); } catch (e) { /* ignore */ } });
  if (nbOk) await nb.click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(400);
  let m = await modalCount();
  const nd = await ev(() => { const d = RecutApp.host.document(); return { names: d.tracks.map((t) => t.name).join(), bpm: d.bpm, sections: d.sections.length, dirty: App.isDirty() }; });
  if (m === 0 && nd.names === '' && nd.bpm === 120 && nd.sections === 1 && nd.dirty === false) pass('New without edits: no question, the blank project (no tracks, one section, 120 BPM)', JSON.stringify(nd));
  else fail('New without edits: no question, the blank project (no tracks, one section, 120 BPM)', 'modal ' + m + ', ' + JSON.stringify(nd));

  // an edit makes the song unsaved: New asks; Cancel and Escape keep the song; Replace replaces it
  // the blank project has no track: the edit adds a kick that the first section plays, then sets a step
  const edit = () => ev(() => {
    const h = RecutApp.host, ed = h.editor(), sec = h.document().sections[0].name;
    if (!ed.track('kick')) ed.group(function (e) { e.addTrack({ name: 'kick', inst: 'kick', kind: 'drum', family: 'drums', variants: { A: '................' } }); e.setPlay(sec, 'kick', 'A'); });
    ed.setStepInSection(sec, 'kick', 0, { vel: 0.9 }); h.commit(); return App.isDirty();
  });
  const kickSteps = () => ev(() => { const t = RecutApp.host.document().tracks.find((x) => x.name === 'kick'); return t ? JSON.stringify(t.variants).split('vel').length - 1 : 0; });
  const dirty = await edit();
  await nb.click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(300);
  m = await modalCount();
  const q = m ? await page.locator('.ap-dlg').textContent() : '';
  const choices = m ? await page.locator('.ap-dlg button').evaluateAll((bs) => bs.map((b) => b.textContent + '|' + (b.title ? 'tip' : 'no tip'))) : [];
  if (dirty === true && m === 1 && /not saved/.test(q) && choices.join() === 'Cancel|tip,Replace|tip,Save first|tip') pass('New with edits asks: Save first / Replace / Cancel', JSON.stringify(q.slice(0, 90)));
  else fail('New with edits asks: Save first / Replace / Cancel', 'dirty ' + dirty + ', modal ' + m + ', ' + JSON.stringify(choices));
  const focusIn = await ev(() => { const a = document.activeElement; return a && a.closest('.ap-dlg') ? a.textContent : null; });
  await page.keyboard.press('Space');               // pressing Space on the focused button must not start the transport
  await page.waitForTimeout(150);
  const playingInQ = await ev(() => RecutApp.host.transport.playing);
  if (focusIn === 'Save first' && playingInQ === false) pass('the question takes the keys', 'focus on Save first; Space does not reach the transport');
  else fail('the question takes the keys', 'focus ' + JSON.stringify(focusIn) + ', playing ' + playingInQ);
  // Space above may have pressed Save first (a download): wait for it to settle, then make the song unsaved again
  await page.waitForTimeout(600);
  if (!(await modalCount())) { await edit(); await nb.click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(300); }
  await page.locator('.ap-dlg [data-choice="cancel"]').click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(200);
  const afterCancel = [await modalCount(), await kickSteps(), await ev(() => App.isDirty())];
  await nb.click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(250);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const afterEsc = [await modalCount(), await kickSteps()];
  if (afterCancel[0] === 0 && afterCancel[1] >= 1 && afterCancel[2] === true && afterEsc[0] === 0 && afterEsc[1] >= 1) pass('Cancel and Escape keep the edited song', 'steps kept: ' + afterCancel[1]);
  else fail('Cancel and Escape keep the edited song', 'after Cancel ' + JSON.stringify(afterCancel) + ', after Escape ' + JSON.stringify(afterEsc));
  // Open with edits asks too (Cancel: no file chooser)
  let chooser = false;
  const onChooser = () => { chooser = true; };
  page.on('filechooser', onChooser);
  await page.locator('#frame button:text-is("Open")').click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(300);
  const mOpen = await modalCount();
  await page.locator('.ap-dlg [data-choice="cancel"]').click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(300);
  page.off('filechooser', onChooser);
  if (mOpen === 1 && !chooser) pass('Open with edits asks first', 'question shown, Cancel opened no file chooser');
  else fail('Open with edits asks first', 'modal ' + mOpen + ', file chooser ' + chooser);
  await nb.click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(250);
  await page.locator('.ap-dlg [data-choice="replace"]').click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(400);
  const afterRep = [await modalCount(), await kickSteps(), await ev(() => App.isDirty())];
  if (afterRep[0] === 0 && afterRep[1] === 0 && afterRep[2] === false) pass('Replace makes the new song', 'no steps, not dirty');
  else fail('Replace makes the new song', JSON.stringify(afterRep));

  // after an import: the System Editor, not the report; the toast's Report button opens it. ImportView.importTrack is
  // replaced by a stand-in that loads a song and calls back as the real one does (the real import is D1's check)
  await ev(() => {
    const IV = window.ImportView;
    window.__bcRealImport = IV.importTrack;
    IV.importTrack = function (host, o) {
      const d = App.newSongDocument(); d.name = 'imported';
      host.loadDocument(d);
      o.toast('Imported song.wav; saved as song.recut.json. A toggles the reference.', 6000);
      if (o.onDone) o.onDone({ doc: d });
      return Promise.resolve({ doc: d });
    };
  });
  await page.keyboard.press('Control+2');           // start from the Step View, so landing on the System Editor is seen
  await page.waitForTimeout(300);
  await edit();
  await page.locator('#frame button:text-is("Import…")').click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(300);
  const mImp = await modalCount();
  await page.locator('.ap-dlg [data-choice="replace"]').click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(600);
  const land = await ev(() => ({ view: App.viewId(), name: RecutApp.host.document().name, report: (([...document.querySelectorAll('#frame button')].find((x) => x.textContent === 'Report') || {}).getAttribute || (() => null)).call([...document.querySelectorAll('#frame button')].find((x) => x.textContent === 'Report'), 'aria-pressed'),
    toast: document.querySelector('.ap-toast').textContent, btn: !!([...document.querySelectorAll('.ap-toast button')].find((b) => b.textContent === 'Report')) }));
  if (mImp === 1 && land.view === 'system' && land.name === 'imported' && land.report === 'false' && land.btn && /^Imported song\.wav/.test(land.toast)) pass('after an import: the System Editor, report one click away', 'view ' + land.view + ', toast has a Report button');
  else fail('after an import: the System Editor, report one click away', 'question ' + mImp + ', ' + JSON.stringify(land));
  await ev(() => { window.ImportView.importTrack = window.__bcRealImport; });

  // a new HVT-303 track opens its window once, on the panel, titled by the model
  await ev(() => { try { Windows.closeAll(); } catch (e) { /* ignore */ } });
  const w = await ev(() => {
    const h = RecutApp.host;
    h.editor().addTrack({ name: 'tb303', type: 'tb303', inst: 'tb303', family: 'bass', gain: 0.8, variants: { A: '................' } });
    h.commit();
    return new Promise((r) => setTimeout(() => r({ ids: Windows.ids(), title: [...document.querySelectorAll('#windows .wn-wt')].map((e) => e.textContent),
      panel: document.querySelectorAll('#windows .pn-root').length, toast: document.querySelector('.ap-toast').textContent }), 700));
  });
  if (w.ids && w.ids.join() === 'track:tb303' && w.panel === 1 && /^HVT-303 · bass line/.test(w.title[0] || '') && /open it again/.test(w.toast)) pass('a new HVT-303 track opens its panel window once', JSON.stringify(w.title[0]));
  else fail('a new HVT-303 track opens its panel window once', JSON.stringify(w));
  const w2 = await ev(() => {
    const h = RecutApp.host;
    h.editor().addTrack({ name: 'kick2', inst: 'kick', kind: 'drum', variants: { A: '................' } });
    h.commit();
    return new Promise((r) => setTimeout(() => r(Windows.ids().join()), 400));
  });
  if (w2 === 'track:tb303') pass('a track without a panel opens no window', 'windows: ' + w2);
  else fail('a track without a panel opens no window', 'windows: ' + JSON.stringify(w2));
  await ev(() => { try { Windows.closeAll(); } catch (e) { /* ignore */ } });

  // shortcuts still work: Space plays and pauses, Ctrl+Z undoes the last add
  await page.locator('#view').click({ position: { x: 5, y: 5 }, timeout: 2000 }).catch(() => {});
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  const p1 = await ev(() => RecutApp.host.transport.playing);
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  const p2 = await ev(() => RecutApp.host.transport.playing);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  const names = await ev(() => RecutApp.host.document().tracks.map((t) => t.name).join());
  if (p1 === true && p2 === false && names === 'tb303') pass('Space and Ctrl+Z still work', 'play ' + p1 + ' -> ' + p2 + ', after undo: ' + names);
  else fail('Space and Ctrl+Z still work', 'play ' + p1 + ' -> ' + p2 + ', after undo: ' + names);

  // focus ring on the new button: keyboard focus shows the outline the other toolbar buttons have
  await page.keyboard.press('Shift');
  const ring = await ev(() => { const b = document.querySelector('#frame [data-action="new"]'); b.focus(); const cs = getComputedStyle(b); return [b.matches(':focus-visible'), cs.outlineStyle, cs.outlineWidth]; });
  if (ring && ring[0] === true && ring[1] !== 'none' && ring[2] !== '0px') pass('New shows a focus ring', JSON.stringify(ring));
  else fail('New shows a focus ring', JSON.stringify(ring));
}

// ---- Operator Crew U3: the app at phone width (iPhone 13 profile, 390 px): no sideways scroll, mark, Play, Stop visible
// ---- Studio Crew D1: the blank project. Without ?demo=1 the app opens on SongDoc.blank(): no tracks, one section,
// 120 BPM, and the empty System Editor offers Import audio, Add a machine and Open the demo song. An empty project
// plays, saves, opens again and renders silence without an error; the demo button opens the demo song.
async function blankChecks(browser, base) {
  let ctx;
  try {
    ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    const page = await ctx.newPage();
    page.on('pageerror', (err) => pageErrors.push('blank: ' + String(err && err.stack ? err.stack.split('\n')[0] : err)));
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push('blank: ' + msg.text()); });
    const ev = (f, a) => page.evaluate(f, a).catch((e) => ({ __err: String(e).split('\n')[0] }));
    await page.goto(base, { waitUntil: 'load', timeout: 15000 });
    await page.click('#start-audio', { timeout: 5000 }).catch(() => {});
    await page.waitForFunction(() => { const o = document.getElementById('start-overlay'); return !o || o.hidden; }, null, { timeout: 20000 }).catch(() => {});
    const d0 = await ev(() => { const d = RecutApp.host.document(); return { tracks: d.tracks.length, sections: d.sections.length, bars: d.sections[0] && d.sections[0].bars, bpm: d.bpm, dirty: App.isDirty() }; });
    if (d0.tracks === 0 && d0.sections === 1 && d0.bpm === 120 && d0.dirty === false) pass('blank: the app opens on an empty project', JSON.stringify(d0));
    else fail('blank: the app opens on an empty project', JSON.stringify(d0) + ' (owner D1, app.js and songdoc.js)');
    // the logo, inline (Studio Crew D1, 10 December): toolbar and start screen, accessible name Recut, brand colour
    const logo = await ev(() => { const t = document.querySelector('#frame .ap-mark svg'), s = document.querySelector('#start-overlay .hv-start-mark svg');
      return { bar: t ? t.getAttribute('aria-label') + ' ' + Math.round(t.getBoundingClientRect().height) + 'px' : null, start: s ? s.getAttribute('aria-label') : null, text: (document.querySelector('#frame .ap-mark') || {}).textContent || '', fill: t ? getComputedStyle(t.querySelector('path')).fill : null }; });
    if (logo.bar === 'Recut 18px' && logo.start === 'Recut' && !/RECUT/.test(logo.text) && /rgb/.test(logo.fill || '')) pass('the logo is drawn inline in the toolbar and on the start screen', JSON.stringify(logo));
    else fail('the logo is drawn inline in the toolbar and on the start screen', JSON.stringify(logo));
    const offers = await ev(() => [...document.querySelectorAll('.se-start [data-start]')].map((b) => b.getAttribute('data-start') + (b.disabled ? ':off' : '') + '|' + b.textContent));
    if (Array.isArray(offers) && offers.join() === 'import|Import audio\u2026,machine|Add a machine,demo|Open the demo song') pass('blank: the empty timeline offers Import audio, Add a machine, Open the demo song', offers.join(', '));
    else fail('blank: the empty timeline offers Import audio, Add a machine, Open the demo song', JSON.stringify(offers));
    // Add a machine opens the + track menu
    await page.click('.se-start [data-start="machine"]', { timeout: 2000 }).catch(() => {});
    const menu = await ev(() => [...document.querySelectorAll('.se-menuitem')].map((x) => x.textContent).filter((t) => /HVT-303|TR-909|Sampler track/.test(t)).length);
    await page.keyboard.press('Escape'); await page.mouse.click(5, 790);
    if (menu >= 2) pass('blank: Add a machine opens the track menu', menu + ' machine items');
    else fail('blank: Add a machine opens the track menu', JSON.stringify(menu));
    // play: the transport runs over the empty section with no error
    const errs0 = pageErrors.length;
    await page.click('#frame [data-action="play"], #frame button:text-is("Play")', { timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(1200);
    const pl = await ev(() => { const t = RecutApp.host.transport, p = t.pos(); return { playing: !!t.playing, step: p.step, bar: p.bar }; });
    await ev(() => RecutApp.host.transport.stop());
    if (pl.playing && (pl.step > 0 || pl.bar > 0) && pageErrors.length === errs0) pass('blank: an empty project plays', JSON.stringify(pl));
    else fail('blank: an empty project plays', JSON.stringify(pl) + ', page errors ' + (pageErrors.length - errs0));
    // save, then open the saved file again
    const dl = page.waitForEvent('download', { timeout: 6000 }).catch(() => null);
    await page.click('#frame button:text-is("Save")', { timeout: 2000 }).catch(() => {});
    const download = await dl;
    const file = download ? await download.path().catch(() => null) : null;
    const text = file ? fs.readFileSync(file, 'utf8') : '';
    let song = null; try { song = JSON.parse(text).song; } catch (e) { song = null; }
    if (song && /recut/.test(text) && Array.isArray(song.tracks) && song.tracks.length === 0 && song.bpm === 120) pass('blank: an empty project saves', text.length + ' bytes, 0 tracks');
    else fail('blank: an empty project saves', 'download ' + !!download + ', ' + text.slice(0, 120));
    if (file) {
      await ev(() => { RecutApp.host.loadDocument(Song.document()); });          // something else in the host first
      const ch = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
      await page.click('#frame button:text-is("Open")', { timeout: 2000 }).catch(() => {});
      await page.locator('.ap-dlg [data-choice="replace"]').click({ timeout: 1500 }).catch(() => {});
      const chooser = await ch;
      if (chooser) await chooser.setFiles(file);
      await page.waitForTimeout(1200);
      const d1 = await ev(() => { const d = RecutApp.host.document(); return { tracks: d.tracks.length, sections: d.sections.length, bpm: d.bpm }; });
      if (chooser && d1.tracks === 0 && d1.sections === 1 && d1.bpm === 120) pass('blank: the saved empty project opens again', JSON.stringify(d1));
      else fail('blank: the saved empty project opens again', 'chooser ' + !!chooser + ', ' + JSON.stringify(d1));
    }
    // export: the offline render of the empty project is silence, without an error
    const r = await ev(() => RecutApp.host.render({}).then((b) => {
      let peak = 0; for (let c = 0; c < b.numberOfChannels; c++) { const x = b.getChannelData(c); for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > peak) peak = a; } }
      const wav = typeof Sequencer.wav === 'function' ? Sequencer.wav(b) : null;
      return { seconds: +(b.length / b.sampleRate).toFixed(3), channels: b.numberOfChannels, peak: peak, wav: wav ? (wav.size || wav.byteLength || 0) : null };
    }));
    if (r && !r.__err && r.seconds > 15 && r.peak === 0) pass('blank: an empty project exports silence', JSON.stringify(r));
    else fail('blank: an empty project exports silence', JSON.stringify(r));
    // Open the demo song: from a project with no edits it asks nothing
    await ev(() => { RecutApp.host.loadDocument(SongDoc.blank()); });
    await page.waitForTimeout(400);
    await page.click('.se-start [data-start="demo"]', { timeout: 2000 }).catch(() => {});
    await page.locator('.ap-dlg [data-choice="replace"]').click({ timeout: 1500 }).catch(() => {});
    await page.waitForTimeout(800);
    const dd = await ev(() => { const d = RecutApp.host.document(); return { tracks: d.tracks.length, sections: d.sections.length, start: document.querySelectorAll('.se-start').length }; });
    if (dd.tracks >= 10 && dd.sections >= 5 && dd.start === 0) pass('blank: Open the demo song loads the demo', JSON.stringify(dd));
    else fail('blank: Open the demo song loads the demo', JSON.stringify(dd));
  } catch (e) {
    fail('blank: harness', String(e).split('\n')[0]);
  } finally { if (ctx) await ctx.close().catch(() => {}); }
}

async function phoneChecks(browser, url) {
  let ctx;
  try {
    const pw = require(PLAYWRIGHT_PATH);
    const dev = pw.devices && pw.devices['iPhone 13'] ? pw.devices['iPhone 13'] : { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
    ctx = await browser.newContext(dev);
    const page = await ctx.newPage();
    page.on('pageerror', (err) => pageErrors.push('phone: ' + String(err && err.stack ? err.stack.split('\n')[0] : err)));
    await page.goto(url, { waitUntil: 'load', timeout: 15000 });
    await page.waitForTimeout(600);
    await page.locator('#start-audio').click({ timeout: 5000 });
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => {
      const vis = (sel) => { const e = document.querySelector(sel); if (!e) return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.left >= 0 && b.right <= innerWidth; };
      return { sw: document.documentElement.scrollWidth, iw: innerWidth, mark: vis('#frame .ap-mark'), play: vis('#frame .ap-play'), stop: vis('#frame button[aria-label="Stop"]'), more: vis('#frame .ap-more') };
    });
    if (r.sw <= 390 && r.mark && r.play && r.stop) pass('phone 390 px: no sideways scroll; the logo, Play, Stop visible', 'scrollWidth ' + r.sw + ', innerWidth ' + r.iw);
    else fail('phone 390 px: no sideways scroll; the logo, Play, Stop visible', JSON.stringify(r) + ' (owner U3, app.js toolbar CSS)');
    await page.locator('#frame .ap-more').click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(300);
    const r2 = await page.evaluate(() => {
      const nb = document.querySelector('#frame [data-action="new"]'), b = nb ? nb.getBoundingClientRect() : null;
      return { sw: document.documentElement.scrollWidth, expanded: document.querySelector('#frame .ap-more').getAttribute('aria-expanded'), newVisible: !!(b && b.width > 0 && b.right <= innerWidth) };
    });
    if (r.more && r2.sw <= 390 && r2.expanded === 'true' && r2.newVisible) pass('phone: More shows the rest of the toolbar, still 390 px wide', JSON.stringify(r2));
    else fail('phone: More shows the rest of the toolbar, still 390 px wide', JSON.stringify(r2) + ', More visible ' + r.more);
  } catch (e) {
    fail('phone checks', String(e).split('\n')[0]);
  } finally {
    if (ctx) await ctx.close().catch(() => {});
  }
}

async function run() {
  let playwright;
  try {
    playwright = require(PLAYWRIGHT_PATH);
  } catch (e) {
    console.error('browser-check: cannot load Playwright from ' + PLAYWRIGHT_PATH + ' (set PLAYWRIGHT_PATH)');
    console.error(String(e));
    return 2;
  }
  if (!fs.existsSync(path.join(ROOT, APP_URL_PATH))) {
    fail('app present', 'missing ' + APP_URL_PATH + ' (owner A6)');
  }

  const server = serve(ROOT);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  // the app starts on a blank project (Studio Crew D1); these checks drive the demo song's tracks, so they ask for it
  // with ?demo=1, and blankChecks() below opens the page without it
  const base = 'http://127.0.0.1:' + port + APP_URL_PATH;
  const url = base + '?demo=1';
  report.push('browser-check: ' + url);

  let browser;
  try {
    browser = await playwright.chromium.launch({
      executablePath: CHROMIUM_PATH,
      headless: true,
      args: ['--autoplay-policy=no-user-gesture-required'],
    });
  } catch (e) {
    server.close();
    console.error('browser-check: Chromium did not launch from ' + CHROMIUM_PATH);
    console.error(String(e).split('\n').slice(0, 5).join('\n'));
    return 2;
  }

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(String(err && err.stack ? err.stack.split('\n')[0] : err)));
    page.on('console', (msg) => {
      const where = msg.location() && msg.location().url ? ' (' + msg.location().url + ')' : '';
      if (msg.type() === 'error') consoleErrors.push(msg.text() + where);
      else if (msg.type() === 'warning') consoleWarnings.push(msg.text() + where);
    });
    page.on('response', (r) => {
      if (r.status() >= 400 && r.url().startsWith('http://127.0.0.1:' + port)) {
        const rel = r.url().replace('http://127.0.0.1:' + port + '/app/', '');
        const owner = FILE_OWNERS[rel] ? ' (owner ' + FILE_OWNERS[rel] + ')' : '';
        badResponses.push(r.status() + ' ' + r.url().replace('http://127.0.0.1:' + port, '') + owner);
      }
    });

    // 1. Load and globals
    try {
      const resp = await page.goto(url, { waitUntil: 'load', timeout: 15000 });
      await page.waitForTimeout(800);
      if (resp && resp.status() >= 400) fail('page loads', 'HTTP ' + resp.status() + ' for ' + APP_URL_PATH);
      else pass('page loads', url);
    } catch (e) {
      fail('page loads', String(e).split('\n')[0]);
    }

    const present = await page.evaluate((names) => names.map((n) => [n, typeof window[n] !== 'undefined']),
      GLOBALS.map((g) => g[0])).catch(() => []);
    for (const [name, ok] of present) {
      const entry = GLOBALS.find((g) => g[0] === name);
      if (ok) pass('global ' + name, entry[1]);
      else fail('global ' + name + ' missing', 'defined by ' + entry[1] + ' (owner ' + entry[2] + '); not loaded or not published by app/index.html');
    }
    const hostOk = await page.evaluate(`!!${HOST_EXPR}`).catch(() => false);
    if (hostOk) pass('host handle exposed', 'window.RecutHost or window.RecutApp.host');
    else fail('host handle not exposed', 'app.js (A6) should set window.RecutApp = {host} or window.RecutHost; transport and step checks are weaker without it');

    // 2. Start audio
    const start = await firstVisible(page, SEL.start);
    if (!start) {
      fail('start overlay button', 'not found; tried ' + SEL.start.join(', ') + ' (owner A6, ui/app.js)');
    } else {
      try {
        await start.loc.click({ timeout: 5000 });
        await page.waitForTimeout(500);
        pass('start audio clicked', start.sel);
      } catch (e) {
        fail('start audio clicked', String(e).split('\n')[0]);
      }
    }

    // 3. Play
    const hostBeforePlay = await hostState(page);
    if (hostBeforePlay && hostBeforePlay.playing) {
      note('transport already playing after Start audio; Play not clicked');
    } else {
      const play = await firstVisible(page, SEL.play);
      if (!play) {
        fail('play button', 'not found; tried ' + SEL.play.join(', ') + ' (owner A6, ui/app.js or system-editor.js)');
      } else {
        try {
          await play.loc.click({ timeout: 5000 });
          pass('play clicked', play.sel);
        } catch (e) {
          fail('play clicked', String(e).split('\n')[0]);
        }
      }
    }

    // 4. Transport runs for 2 s
    await page.waitForTimeout(2000);
    const hostPlaying = await hostState(page);
    const viewChildren = await page.evaluate(() => {
      const v = document.querySelector('#view');
      return v ? v.children.length : -1;
    });
    if (viewChildren > 0) pass('#view has children', viewChildren + ' top-level elements');
    else fail('#view has children', viewChildren === -1 ? 'no #view element (owner A6, app.js)' : 'empty #view (no view mounted)');

    if (hostPlaying && !hostPlaying.error) {
      if (hostPlaying.playing) {
        const pos1 = hostPlaying.pos;
        await page.waitForTimeout(700);
        const pos2 = (await hostState(page)).pos;
        if (pos1 !== pos2) pass('transport playing', 'pos ' + pos1 + ' -> ' + pos2);
        else fail('transport playing', 'transport.playing is true but pos() did not advance (' + pos1 + ')');
      } else {
        fail('transport playing', 'host.transport.playing is false 2 s after Play');
      }
      note('devices: ' + hostPlaying.devices + ' (host.devices().length)');
    } else {
      fail('transport playing', 'cannot read host.transport (' + (hostPlaying && hostPlaying.error ? hostPlaying.error : 'no host handle') + ')');
    }

    // Helpers for the view switch
    async function inStepView() {
      return !!(await firstVisible(page, SEL.stepMark));
    }
    async function goStepView() {
      if (await inStepView()) return true;
      await page.keyboard.press('Tab');
      await page.waitForTimeout(400);
      if (await inStepView()) return true;
      const sw = await firstVisible(page, SEL.stepSwitch);
      if (sw) {
        await sw.loc.click();
        await page.waitForTimeout(400);
      }
      return inStepView();
    }

    // 5. Step View
    const stepOk = await goStepView();
    if (stepOk) pass('switch to Step View', 'Tab key (or view switch button); marker ' + (await firstVisible(page, SEL.stepMark)).sel);
    else fail('switch to Step View', 'no Step View marker after Tab or the view switch; tried ' + SEL.stepMark.join(', ') + ' (owners A5, A6)');

    // 6. Toggle one step in the Step View grid (before the device panel can cover the grid)
    await goStepView();
    const cell = await firstVisible(page, SEL.stepCell);
    if (!cell) {
      fail('step cell', 'no step cell in the Step View; tried ' + SEL.stepCell.join(', ') + ' (owner A5)');
    } else {
      const before = await hostState(page);
      const gridBefore = await page.evaluate(() => {
        const g = document.querySelector('.step-grid') || document.querySelector('#view');
        return g ? g.innerHTML.length + ':' + g.innerHTML.slice(0, 4000).replace(/\s+/g, '') : '';
      });
      try {
        await cell.loc.click({ timeout: 5000 });
        await page.waitForTimeout(400);
        const after = await hostState(page);
        const gridAfter = await page.evaluate(() => {
          const g = document.querySelector('.step-grid') || document.querySelector('#view');
          return g ? g.innerHTML.length + ':' + g.innerHTML.slice(0, 4000).replace(/\s+/g, '') : '';
        });
        if (before && after && before.doc && after.doc) {
          if (before.doc !== after.doc) pass('step toggled', cell.sel + ' changed host.document()');
          else fail('step toggled', 'host.document() unchanged after clicking ' + cell.sel + ' (owner A5 or A4 write path)');
        } else if (gridBefore !== gridAfter) {
          pass('step toggled', cell.sel + ' changed the grid DOM (no host handle to compare the document)');
        } else {
          fail('step toggled', 'no change after clicking ' + cell.sel);
        }
      } catch (e) {
        fail('step toggled', String(e).split('\n')[0]);
      }
    }

    // 7. Open one device window by double-clicking its title (the Step View is already checked)
    const winsBefore = await page.evaluate(() => {
      const w = document.querySelector('#windows');
      return w ? w.children.length : -1;
    });
    if (winsBefore === -1) {
      fail('#windows element', 'missing (owner A6, app.js or windows.js)');
    }
    // Look in the active view first; if the title is not there, Tab to the other view.
    // Step 7 returns to the Step View, so the double-click target is not hidden before it is used.
    let title = await firstVisible(page, SEL.deviceTitle);
    if (!title) {
      await page.keyboard.press('Tab');
      await page.waitForTimeout(400);
      title = await firstVisible(page, SEL.deviceTitle);
      note(title ? 'device title found in the other view (' + title.sel + ')' : 'no device title in either view');
    }
    if (!title) {
      fail('device title', 'not found; tried ' + SEL.deviceTitle.join(', ') + ' (owners A4, A5, A6)');
    } else {
      try {
        // count Windows.open calls, so the check sees the call as well as the panel
        await page.evaluate(() => {
          window.__bcOpenCalls = 0;
          const W = window.Windows;
          if (W && typeof W.open === 'function' && !W.__bcWrapped) {
            const orig = W.open;
            W.open = function () { window.__bcOpenCalls++; return orig.apply(this, arguments); };
            W.__bcWrapped = true;
          }
        }).catch(() => {});
        await title.loc.dblclick({ timeout: 5000 });
        await page.waitForTimeout(600);
        const winsAfter = await page.evaluate(() => {
          const w = document.querySelector('#windows');
          return w ? w.children.length : -1;
        });
        const openCalls = await page.evaluate(() => window.__bcOpenCalls || 0).catch(() => 0);
        const panel = winsAfter > Math.max(winsBefore, 0);
        if (panel && openCalls > 0) pass('device window opens on double-click', title.sel + ', Windows.open called ' + openCalls + 'x, #windows children ' + winsBefore + ' -> ' + winsAfter);
        else if (panel) pass('device window opens on double-click', title.sel + ', #windows children ' + winsBefore + ' -> ' + winsAfter + ' (Windows.open not spied: Windows.open is not a writable property)');
        else fail('device window opens on double-click', 'double-click on ' + title.sel + ' did not reach Windows.open (' + openCalls + ' calls) or put a panel in #windows (' + winsBefore + ' -> ' + winsAfter + ')');
      } catch (e) {
        fail('device window opens on double-click', String(e).split('\n')[0]);
      }
    }

    // 8. Save: a download or an autosave written to localStorage
    const lsBefore = await localStorageSnapshot(page);
    const downloadPromise = page.waitForEvent('download', { timeout: 4000 }).catch(() => null);
    const save = await firstVisible(page, SEL.save);
    if (save) {
      await save.loc.click({ timeout: 5000 }).catch(() => {});
    } else {
      note('no Save button found (tried ' + SEL.save.join(', ') + '); using Ctrl+S');
      await page.keyboard.press('Control+s');
    }
    const download = await downloadPromise;
    await page.waitForTimeout(2500); // autosave is debounced 1.5 s after edits
    const lsAfter = await localStorageSnapshot(page);
    const changedKeys = Object.keys(lsAfter).filter((k) => lsAfter[k] !== lsBefore[k]);
    const appKeys = changedKeys.filter((k) => /recut/.test(lsAfter[k] || ''));
    let saved = false;
    if (download) {
      const dlPath = await download.path().catch(() => null);
      const dlText = dlPath ? fs.readFileSync(dlPath, 'utf8') : '';
      const name = download.suggestedFilename();
      if (/recut/.test(dlText) && dlText.length > 0) {
        saved = true;
        pass('save downloads a song file', name + ' (' + dlText.length + ' bytes, contains "recut")');
      } else {
        fail('save downloads a song file', name + ' downloaded but does not contain "recut" (Project.serialize adds app:"recut")');
      }
    }
    if (appKeys.length) {
      saved = true;
      pass('autosave written', 'localStorage key ' + appKeys.join(', ') + ' contains "recut"');
    }
    if (!saved) {
      fail('save', (save ? 'clicked ' + save.sel : 'Ctrl+S') + ': no download and no localStorage autosave containing "recut" (changed keys: ' + (changedKeys.join(', ') || 'none') + ')');
    }

    // 8b. Operator Crew U3: the shell's share of C1's findings 4, 5, 8 and 9 (app.js, windows.js)
    await shellChecks(page);
    await blankChecks(browser, base);
    await phoneChecks(browser, url);

    // 9. Errors
    if (pageErrors.length) fail('no page errors', pageErrors.length + ' error(s)');
    else pass('no page errors');
    if (consoleErrors.length) fail('no console errors', consoleErrors.length + ' error(s)');
    else pass('no console errors');
    if (badResponses.length) fail('all app files load', badResponses.join('; '));
    else pass('all app files load', 'no HTTP 4xx/5xx from the local server');
    for (const e of pageErrors) note('page error: ' + e);
    for (const e of consoleErrors) note('console error: ' + e);
    for (const r of badResponses) note('HTTP error: ' + r);
    if (consoleWarnings.length) note('console warnings (not failing): ' + consoleWarnings.length);

    await context.close();
  } catch (e) {
    fail('harness', String(e).split('\n')[0]);
  } finally {
    await browser.close().catch(() => {});
    server.close();
  }
  return failCount || pageErrors.length || consoleErrors.length ? 1 : 0;
}

run().then(
  (code) => {
    console.log(report.join('\n'));
    console.log('');
    console.log(code === 0
      ? 'RESULT: PASS (' + checkCount + ' checks)'
      : 'RESULT: FAIL (' + failCount + ' failed check(s), ' + pageErrors.length + ' page error(s), ' + consoleErrors.length + ' console error(s))');
    process.exit(code);
  },
  (e) => {
    console.error('browser-check: harness error', e);
    process.exit(2);
  }
);
