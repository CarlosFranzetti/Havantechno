#!/usr/bin/env node
// tools/themes-browser-check.js (T1, Themes): the browser part of the theme work, in headless Chromium.
//   1. the default theme is untouched: the four views (System Editor, Step View, Mixer, Sections) are byte-identical PNGs
//      with ui/appearance.js and without it (the page as it was before there were themes)
//   2. each setting is on <html> before the body exists (first paint), is remembered across a reload, and "System"
//      follows prefers-color-scheme live
//   3. Settings > Appearance: every choice applies at once, is stored under hv.settings, and Reset appearance restores them
//   4. fonts: the interface font reaches the toolbar and the device windows, the numbers font reaches the readouts, the text
//      size scales the toolbar's text by its factor
//   5. no horizontal overflow, and no label clipped that was not clipped before, in the four views at 1280x800 for every
//      theme, every text size and every font choice; and at 390 px wide for every theme
//   6. screenshots of every theme (System Editor, Mixer) and of the Appearance tab in tools/out/themes/
// Token and contrast checks are in tools/themes-check.js (Node only). Exit 0 when every check passed; 2 when the harness
// could not run. Env: PLAYWRIGHT_PATH, CHROMIUM_PATH as in tools/browser-check.js.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'tools', 'out', 'themes');
const PLAYWRIGHT_PATH = process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright';
const CHROMIUM_PATH = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.txt': 'text/plain', '.md': 'text/plain' };
const THEMES = ['default', 'light', 'contrast', 'tape', 'graphite', 'night'];
const SIZES = ['small', 'default', 'large'];
const VIEWS = ['system', 'step', 'mixer', 'clips'];
const FONTS_UI = ['system', 'humanist', 'geometric', 'rounded', 'serif'];
const FONTS_MONO = ['system', 'code', 'typewriter'];

let passed = 0, failed = 0;
function ok(cond, what) { if (cond) passed++; else { failed++; console.log('FAIL: ' + what); } }

function serve() {
  return http.createServer((req, res) => {
    const h = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cache-Control': 'no-store' };
    let u; try { u = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400, h); res.end(); return; }
    if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u);
    if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404, h); res.end('not found'); return; }
    h['Content-Type'] = MIME[path.extname(f).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, h); res.end(fs.readFileSync(f));
  });
}

// in the page: what to measure after a view is shown
const MEASURE = () => {
  const vw = window.innerWidth;
  const out = { docOver: document.documentElement.scrollWidth - vw, over: [], clipped: [] };
  const scrolls = (el) => {            // is el inside something that scrolls or clips sideways on purpose?
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return true;
      if (p.id === 'view' || p.id === 'frame') break;
    }
    return false;
  };
  const roots = [document.getElementById('frame'), document.getElementById('view')];
  roots.forEach((r) => {
    if (!r) return;
    r.querySelectorAll('*').forEach((el) => {
      const rc = el.getBoundingClientRect();
      if (!rc.width || !rc.height) return;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') return;
      if (rc.right > vw + 1 && !scrolls(el)) out.over.push(el.tagName.toLowerCase() + '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className).split(' ')[0] + ' right=' + Math.round(rc.right));
      if (el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && (cs.overflowX === 'hidden' || cs.overflowX === 'clip')) {
        out.clipped.push(el.tagName.toLowerCase() + '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className).split(' ')[0] + '|' + el.textContent.trim().slice(0, 24));
      }
    });
  });
  out.clipped = Array.from(new Set(out.clipped));
  out.over = Array.from(new Set(out.over));
  return out;
};

(async function main() {
  let chromium;
  try { chromium = require(PLAYWRIGHT_PATH).chromium; } catch (e) { console.log('harness: playwright not found at ' + PLAYWRIGHT_PATH); process.exit(2); }
  fs.mkdirSync(OUT, { recursive: true });
  const srv = serve();
  await new Promise((r) => srv.listen(0, r));
  const base = 'http://localhost:' + srv.address().port + '/app/index.html?demo=1';
  let browser;
  try { browser = await chromium.launch({ executablePath: CHROMIUM_PATH, args: ['--autoplay-policy=no-user-gesture-required'] }); }
  catch (e) { console.log('harness: could not start Chromium: ' + String(e.message).split('\n')[0]); srv.close(); process.exit(2); }
  const errors = [];

  // a page with the given hv.settings seeded, an early probe, and optional blocking of appearance.js
  async function open(opts) {
    opts = opts || {};
    const ctx = opts.ctx || await browser.newContext({ viewport: { width: opts.w || 1280, height: opts.h || 800 }, colorScheme: opts.scheme || 'dark' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e.message).split('\n')[0]));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push('console: ' + m.text().slice(0, 140)); });
    if (opts.noAppearance) await page.route('**/ui/appearance.js', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '/* blocked by the check */' }));
    const seed = opts.seed;
    await page.addInitScript((seed) => {
      try { if (seed && !sessionStorage.getItem('__seeded')) { localStorage.setItem('hv.settings', JSON.stringify(seed)); sessionStorage.setItem('__seeded', '1'); } } catch (e) { /* ignore */ }
      window.__early = null;
      const mo = new MutationObserver(() => {
        if (document.body && !window.__early) {
          const de = document.documentElement;
          window.__early = { theme: de.getAttribute('data-theme'), fontUi: de.getAttribute('data-font-ui'), fontMono: de.getAttribute('data-font-mono'), size: de.getAttribute('data-text-size'), bgToken: getComputedStyle(de).getPropertyValue('--bg').trim() };
          mo.disconnect();
        }
      });
      mo.observe(document, { childList: true, subtree: true });
    }, seed || null);
    await page.goto(base);
    if (opts.start !== false) { await page.click('#start-audio'); await page.waitForTimeout(1200); }
    return page;
  }
  const show = async (page, v) => { await page.evaluate((v) => App.showView(v), v); await page.waitForTimeout(350); };
  const setAll = (page, o) => page.evaluate((o) => { Object.keys(o).forEach((k) => Settings.set(k, o[k])); }, o);

  // ---- 1. the default theme is untouched
  {
    const a = await open({}), b = await open({ noAppearance: true });
    ok(await b.evaluate(() => typeof window.Appearance === 'undefined'), 'control page loads without appearance.js (the page before themes)');
    ok(await a.evaluate(() => Appearance.current().resolved === 'default' && document.documentElement.getAttribute('data-theme') === 'default'), 'a fresh profile gets the default theme');
    for (const v of VIEWS) {
      await show(a, v); await show(b, v);
      let pa = await a.screenshot(), pb = await b.screenshot();
      // a moving readout can differ by a pixel between two shots: on 12 December 2026 the row failed with 3 pixels of the toolbar's
      // output meter (x 999 to 1001, y 40 to 41 at 1280 by 800) one level apart, more often on a slow machine. The test stays an
      // exact one; it is given more tries, a pause apart, to catch the two pages at rest
      for (let k = 0; k < 12 && !pa.equals(pb); k++) { await a.waitForTimeout(200); pa = await a.screenshot(); pb = await b.screenshot(); }
      if (!pa.equals(pb)) { fs.writeFileSync(path.join(OUT, 'diff-' + v + '-with.png'), pa); fs.writeFileSync(path.join(OUT, 'diff-' + v + '-without.png'), pb); }
      ok(pa.equals(pb), 'default theme, ' + v + ' view: identical to the page without appearance.js, byte for byte (' + pa.length + ' bytes)');
    }
    await a.context().close(); await b.context().close();
  }

  // ---- 2. before first paint, persistence, System
  for (const id of THEMES) {
    const p = await open({ seed: { 'view.theme': id }, start: false });
    const e = await p.evaluate(() => window.__early);
    ok(e && e.theme === id, id + ': data-theme is on <html> before the body exists (' + JSON.stringify(e && e.theme) + ')');
    const want = await p.evaluate((id) => { const x = document.createElement('i'); document.documentElement.appendChild(x); x.remove(); return getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); }, id);
    ok(e && e.bgToken === want && /^#[0-9a-f]{6}$/.test(want), id + ': the theme tokens are already in force at that point (--bg ' + (e && e.bgToken) + ')');
    const meta = await p.evaluate(() => { const m = document.querySelector('meta[name="theme-color"]'); return m && m.getAttribute('content'); });
    ok(!meta || meta === want, id + ': the theme-color meta follows --bg (' + meta + ')');
    await p.context().close();
  }
  {
    const p = await open({ seed: { 'view.fontUi': 'serif', 'view.fontMono': 'typewriter', 'view.textSize': 'large' }, start: false });
    const e = await p.evaluate(() => window.__early);
    ok(e && e.fontUi === 'serif' && e.fontMono === 'typewriter' && e.size === 'large', 'fonts and text size are on <html> before the body exists (' + JSON.stringify(e) + ')');
    await p.context().close();
  }
  {   // choose in Settings, reload, still there
    const p = await open({});
    await p.evaluate(() => Settings.open('appearance'));
    await p.waitForTimeout(150);
    const sels = await p.evaluate(() => [...document.querySelectorAll('.hvs-panel:not([hidden]) select')].map((s) => ({ label: s.getAttribute('aria-label') || (document.querySelector('label[for="' + s.id + '"]') || {}).textContent, options: [...s.options].map((o) => o.textContent) })));
    ok(sels.length === 4 && sels.map((s) => s.label).join() === 'Theme,Interface font,Numbers font,Text size', 'the Appearance tab has Theme, Interface font, Numbers font and Text size (' + sels.map((s) => s.label).join() + ')');
    ok(sels[0] && sels[0].options.length === 7 && /^System/.test(sels[0].options[0]), 'the theme list is System plus six themes (' + (sels[0] && sels[0].options.length) + ')');
    ok(sels[1] && sels[1].options.length === 5 && sels[2] && sels[2].options.length === 3 && sels[3] && sels[3].options.length === 3, 'five interface fonts, three numbers fonts, three sizes');
    const pick = async (n, val) => { await p.evaluate(([n, val]) => { const s = document.querySelectorAll('.hvs-panel:not([hidden]) select')[n]; s.selectedIndex = val; s.dispatchEvent(new Event('change', { bubbles: true })); }, [n, val]); await p.waitForTimeout(80); };
    await pick(0, 2);   // light
    ok(await p.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'light', 'choosing a theme applies it at once');
    ok(await p.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(231, 232, 238)', 'the page background is the light theme\'s --bg');
    await pick(1, 4); await pick(2, 2); await pick(3, 2);
    const s1 = await p.evaluate(() => JSON.parse(localStorage.getItem('hv.settings')));
    ok(s1['view.theme'] === 'light' && s1['view.fontUi'] === 'serif' && s1['view.fontMono'] === 'typewriter' && s1['view.textSize'] === 'large', 'the four choices are stored under hv.settings (' + JSON.stringify(s1) + ')');
    await p.screenshot({ path: path.join(OUT, 'settings-appearance-light.png') });
    await p.reload(); await p.waitForTimeout(300);
    const e = await p.evaluate(() => window.__early), now = await p.evaluate(() => Appearance.current());
    ok(e && e.theme === 'light' && e.fontUi === 'serif' && e.fontMono === 'typewriter' && e.size === 'large' && now.theme === 'light', 'after a reload the four choices are back, before first paint (' + JSON.stringify(e) + ')');
    await p.evaluate(() => Settings.open('appearance')); await p.waitForTimeout(150);
    const shown = await p.evaluate(() => [...document.querySelectorAll('.hvs-panel:not([hidden]) select')].map((s) => s.options[s.selectedIndex].textContent.split(' - ')[0]));
    ok(shown.join() === 'Paper,Serif,Typewriter,Large', 'the Appearance tab shows what is applied (' + shown.join() + ')');
    await p.evaluate(() => [...document.querySelectorAll('.hvs-panel:not([hidden]) button')].find((b) => b.textContent === 'Reset appearance').click());
    await p.waitForTimeout(150);
    const r = await p.evaluate(() => ({ de: ['data-theme', 'data-font-ui', 'data-font-mono', 'data-text-size'].map((a) => document.documentElement.getAttribute(a)), st: Settings.get(), shown: [...document.querySelectorAll('.hvs-panel:not([hidden]) select')].map((s) => s.options[s.selectedIndex].textContent.split(' - ')[0]), rules: !!document.getElementById('hv-appearance-rules'), ts: document.documentElement.style.getPropertyValue('--ts') }));
    ok(r.de.join() === 'default,,,' || r.de.join() === 'default,null,null,null' || (r.de[0] === 'default' && !r.de[1] && !r.de[2] && !r.de[3]), 'Reset appearance puts the attributes back (' + r.de.join() + ')');
    ok(r.st['view.theme'] === 'default' && r.st['view.fontUi'] === 'system' && r.st['view.fontMono'] === 'system' && r.st['view.textSize'] === 'default' && r.shown[0] === 'ReCut dark' && !r.rules && r.ts === '', 'Reset appearance restores the stored values, the lists and drops the generated rules (' + r.shown.join() + ')');
    await p.context().close();
  }
  {   // System follows the operating system, live
    const p = await open({ seed: { 'view.theme': 'system' }, scheme: 'light', start: false });
    ok((await p.evaluate(() => window.__early)).theme === 'light', 'System with a light operating system gives the light theme before first paint');
    await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(150);
    ok(await p.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'default', 'System follows a switch to dark while open (default theme)');
    await p.emulateMedia({ colorScheme: 'light' }); await p.waitForTimeout(150);
    ok(await p.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'light', 'System follows a switch back to light');
    ok(await p.evaluate(() => document.documentElement.getAttribute('data-theme-choice')) === 'system', 'the choice stays "system" while the theme follows');
    await p.context().close();
  }

  // ---- 4. fonts and sizes reach the interface
  {
    const p = await open({});
    const probe = () => p.evaluate(() => {
      const btn = document.querySelector('#frame .ap-btn'), m = document.createElement('span');
      m.className = 'mono'; document.body.appendChild(m);
      const win = document.querySelector('#view button') || btn;
      const r = { btnFont: getComputedStyle(btn).fontFamily, btnSize: parseFloat(getComputedStyle(btn).fontSize), monoFont: getComputedStyle(m).fontFamily, bodyFont: getComputedStyle(document.body).fontFamily, bodySize: parseFloat(getComputedStyle(document.body).fontSize), viewBtn: getComputedStyle(win).fontFamily };
      m.remove(); return r;
    });
    const d0 = await probe();
    await setAll(p, { 'view.fontUi': 'serif' }); await p.waitForTimeout(200);
    const d1 = await probe();
    ok(/Charter/.test(d1.bodyFont) && /Charter/.test(d1.btnFont) && /Charter/.test(d1.viewBtn), 'the interface font reaches the page, the toolbar and the view (' + d1.btnFont.slice(0, 30) + ')');
    await setAll(p, { 'view.fontUi': 'system', 'view.fontMono': 'typewriter' }); await p.waitForTimeout(200);
    const d2 = await probe();
    ok(/Courier New/.test(d2.monoFont) && d2.btnFont === d0.btnFont, 'the numbers font reaches the readouts and leaves the interface font alone (' + d2.monoFont.slice(0, 30) + '; toolbar ' + d0.btnFont.slice(0, 40) + ' -> ' + d2.btnFont.slice(0, 40) + ')');
    await setAll(p, { 'view.fontMono': 'system', 'view.textSize': 'large' }); await p.waitForTimeout(250);
    const d3 = await probe();
    ok(Math.abs(d3.btnSize - d0.btnSize * 1.12) < 0.6 && Math.abs(d3.bodySize - d0.bodySize * 1.12) < 0.6, 'large text scales the toolbar and the page by 1.12 (' + d0.btnSize + ' -> ' + d3.btnSize + ', body ' + d0.bodySize + ' -> ' + d3.bodySize + ')');
    await setAll(p, { 'view.textSize': 'small' }); await p.waitForTimeout(250);
    const d4 = await probe();
    ok(Math.abs(d4.btnSize - d0.btnSize * 0.9) < 0.6, 'small text scales the toolbar by 0.9 (' + d4.btnSize + ')');
    const viewText = await (async () => { await show(p, 'mixer'); return p.evaluate(() => { const e = document.querySelector('.mx-name') || document.querySelector('.mx-type'); return e && parseFloat(getComputedStyle(e).fontSize); }); })();
    await setAll(p, { 'view.textSize': 'default' }); await p.waitForTimeout(250);
    const viewText0 = await p.evaluate(() => { const e = document.querySelector('.mx-name') || document.querySelector('.mx-type'); return e && parseFloat(getComputedStyle(e).fontSize); });
    ok(viewText && viewText0 && Math.abs(viewText - viewText0 * 0.9) < 0.6, 'the views scale too (mixer name ' + viewText0 + ' -> ' + viewText + ')');
    // a device window opened later (its style is injected on first use) is scaled as well
    await setAll(p, { 'view.textSize': 'large' }); await p.waitForTimeout(100);
    await p.evaluate(() => Windows.open('track:kick', RecutApp.host)); await p.waitForTimeout(500);
    const wn = await p.evaluate(() => { const e = document.querySelector('.wn-wt'); return e && parseFloat(getComputedStyle(e).fontSize); });
    await p.evaluate(() => { Windows.closeAll(); Settings.set('view.textSize', 'default'); }); await p.waitForTimeout(200);
    await p.evaluate(() => Windows.open('track:kick', RecutApp.host)); await p.waitForTimeout(400);
    const wn0 = await p.evaluate(() => { const e = document.querySelector('.wn-wt'); return e && parseFloat(getComputedStyle(e).fontSize); });
    ok(wn && wn0 && wn > wn0 * 1.05, 'a device window opened under large text is scaled (' + wn0 + ' -> ' + wn + ')');
    await p.context().close();
  }

  // ---- 5. overflow and clipped labels
  const measureAll = async (page, tag, baseline, set) => {
    const res = {};
    for (const v of VIEWS) {
      await show(page, v);
      const m = await page.evaluate(MEASURE);
      res[v] = m;
      if (baseline) {
        const newClip = m.clipped.filter((c) => baseline[v].clipped.indexOf(c) < 0);
        ok(m.docOver <= 0, tag + ' ' + v + ': the page does not scroll sideways (' + m.docOver + ' px over)');
        ok(m.over.length <= baseline[v].over.length, tag + ' ' + v + ': nothing runs past the right edge that did not before (' + m.over.filter((x) => baseline[v].over.indexOf(x) < 0).slice(0, 4).join('; ') + ')');
        ok(newClip.length === 0, tag + ' ' + v + ': no label is clipped that was not clipped by default (' + newClip.slice(0, 4).join('; ') + ')');
      }
    }
    return res;
  };
  {
    const p = await open({});
    const base = await measureAll(p, 'default', null);
    VIEWS.forEach((v) => ok(base[v].docOver <= 0, 'default theme, ' + v + ' at 1280x800: no horizontal overflow of the page (' + base[v].docOver + ')'));
    console.log('  baseline at 1280x800: ' + VIEWS.map((v) => v + ' clipped ' + base[v].clipped.length + ', past-edge ' + base[v].over.length).join('; '));
    for (const th of THEMES) for (const sz of SIZES) {
      if (th === 'default' && sz === 'default') continue;
      await setAll(p, { 'view.theme': th, 'view.textSize': sz }); await p.waitForTimeout(250);
      await measureAll(p, th + '/' + sz, base);
    }
    await setAll(p, { 'view.theme': 'default', 'view.textSize': 'default' });
    for (const f of FONTS_UI) {
      if (f === 'system') continue;
      await setAll(p, { 'view.fontUi': f }); await p.waitForTimeout(250);
      await measureAll(p, 'font ' + f, base);
    }
    await setAll(p, { 'view.fontUi': 'system' });
    for (const f of FONTS_MONO) {
      if (f === 'system') continue;
      await setAll(p, { 'view.fontMono': f }); await p.waitForTimeout(250);
      await measureAll(p, 'numbers ' + f, base);
    }
    // the worst combination: the widest fonts at large size
    await setAll(p, { 'view.fontUi': 'geometric', 'view.fontMono': 'typewriter', 'view.textSize': 'large', 'view.theme': 'contrast' }); await p.waitForTimeout(250);
    await measureAll(p, 'geometric+typewriter+large', base);
    await p.context().close();
  }
  {   // 390 px wide: every theme, every view, against the default at that width
    const p = await open({ w: 390, h: 800 });
    const base = await measureAll(p, 'default@390', null);
    VIEWS.forEach((v) => ok(base[v].docOver <= 0, 'default theme, ' + v + ' at 390 px: the page does not scroll sideways (' + base[v].docOver + ' px over)'));
    for (const th of THEMES) {
      if (th === 'default') continue;
      await setAll(p, { 'view.theme': th }); await p.waitForTimeout(200);
      await measureAll(p, th + '@390', base);
    }
    await setAll(p, { 'view.theme': 'default', 'view.textSize': 'large' }); await p.waitForTimeout(250);
    for (const v of VIEWS) { await show(p, v); const m = await p.evaluate(MEASURE); ok(m.docOver <= 0, 'large text at 390 px, ' + v + ': the page does not scroll sideways (' + m.docOver + ' px over)'); }
    await p.context().close();
  }

  // ---- 6. screenshots
  for (const th of THEMES) {
    const p = await open({ seed: { 'view.theme': th } });
    for (const v of ['system', 'mixer']) { await show(p, v); await p.screenshot({ path: path.join(OUT, th + '-' + v + '.png') }); }
    if (th === 'default' || th === 'contrast') { await show(p, 'step'); await p.screenshot({ path: path.join(OUT, th + '-step.png') }); }
    if (th === 'default' || th === 'tape') {
      await p.evaluate(() => Settings.open('appearance')); await p.waitForTimeout(200);
      await p.screenshot({ path: path.join(OUT, 'settings-appearance-' + th + '.png') });
    }
    await p.context().close();
  }
  {
    const p = await open({ seed: { 'view.theme': 'graphite', 'view.fontUi': 'humanist', 'view.textSize': 'large' } });
    await show(p, 'system'); await p.screenshot({ path: path.join(OUT, 'graphite-humanist-large-system.png') });
    await p.context().close();
  }
  {   // the About tab shows the logo, recoloured by the theme
    const p = await open({ seed: { 'view.theme': 'light' } });
    await p.evaluate(() => Settings.open('about')); await p.waitForTimeout(200);
    const lg = await p.evaluate(() => { const l = document.querySelector('.hvs-logo'); const pa = l && l.querySelector('path'); return l && { name: l.getAttribute('aria-label'), role: l.getAttribute('role'), fill: getComputedStyle(pa).fill, h: l.getBoundingClientRect().height }; });
    ok(lg && lg.name === 'ReCut' && lg.role === 'img' && lg.h > 20, 'About shows the ReCut logo with the name "ReCut"');
    ok(lg && lg.fill === 'rgb(176, 18, 92)', 'the logo mark takes --brand of the theme (' + (lg && lg.fill) + ')');
    await p.screenshot({ path: path.join(OUT, 'settings-about-light.png') });
    await p.context().close();
  }
  ok(THEMES.every((t) => fs.existsSync(path.join(OUT, t + '-system.png')) && fs.existsSync(path.join(OUT, t + '-mixer.png'))), 'screenshots written to tools/out/themes/ for every theme');

  ok(errors.length === 0, 'no page error or console error (' + errors.slice(0, 3).join(' | ') + ')');
  await browser.close();
  srv.close();
  if (failed) { console.log(failed + ' failed, ' + passed + ' passed'); process.exit(1); }
  console.log('OK: ' + passed + ' checks passed');
  process.exit(0);
})().catch((e) => { console.log('harness error: ' + (e && e.stack || e)); process.exit(2); });
