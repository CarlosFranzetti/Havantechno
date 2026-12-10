#!/usr/bin/env node
// tools/themes-check.js (T1, Themes): the token and contrast part of the theme work. Node only, no browser.
//   - every theme in app/ui/theme.css defines every token the default defines (a theme is a block of the same names)
//   - the default theme's tokens are the frozen originals (the app looked like this before there were themes)
//   - WCAG 2.x contrast, computed here from the hex values: text 4.5:1, control boundaries and marks 3:1, for every theme
//     (the default theme is pinned: its one known shortfall, --line-ctl, equals the old --line and is listed below)
//   - no colour literal is left in theme.css or views.css outside the token blocks (a black shadow is allowed)
//   - the lists in ui/appearance.js and the validators in ui/settings.js agree; the fonts are system stacks only
// The browser part (first paint, persistence, overflow, screenshots) is tools/themes-browser-check.js.
// Exit 0 when every check passed.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let passed = 0, failed = 0;
function ok(cond, what) { if (cond) passed++; else { failed++; console.log('FAIL: ' + what); } }

// ------------------------------------------------------------------ contrast (WCAG 2.x relative luminance)
function rgb(hex) { const h = hex.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16)); }
function lum(hex) { const c = rgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
if (require.main !== module) { module.exports = { ratio, lum }; }

// ------------------------------------------------------------------ parse the tokens
const css = read('app/ui/theme.css').replace(/\/\*[\s\S]*?\*\//g, '');
const themes = {};
(function () {
  const re = /(:root|html\[data-theme="([a-z]+)"\])\s*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const id = m[1] === ':root' ? 'default' : m[2];
    const t = themes[id] || (themes[id] = {});
    const r2 = /--([a-z0-9-]+)\s*:\s*([^;]+);/g;
    let q;
    while ((q = r2.exec(m[3]))) t[q[1]] = q[2].trim();
  }
})();
const IDS = ['default', 'light', 'contrast', 'tape', 'graphite', 'night'];
const FAMS = ['drums', 'fx', 'time', 'keys', 'tone', 'bass', 'dynamics', 'utility'];
// custom properties that are not part of a theme
const NOT_THEME = new Set(['fam-ink', 'fam-dim', 'fam-wash', 'font-ui', 'font-mono', 'ts', 'u', 'r-mod', 'r-ctl']);
const TOKENS = Object.keys(themes.default || {}).filter((k) => !NOT_THEME.has(k));
const HEX = /^#[0-9a-f]{6}$/;

ok(IDS.every((id) => themes[id]), 'theme.css has a block for each of ' + IDS.join(', ') + ' (found ' + Object.keys(themes).join(', ') + ')');
const BASE = ['bg', 'panel', 'panel-raised', 'line', 'line-ctl', 'fg', 'dim', 'on', 'arm', 'solo', 'brand', 'on-brand', 'hatch', 'hatch-strong', 'hatch-rail', 'plate-a', 'plate-b', 'scrim', 'scrim-soft', 'scrim-start'];
FAMS.forEach((f) => ['ink', 'dim', 'wash'].forEach((k) => BASE.push('fam-' + f + '-' + k)));
ok(BASE.every((k) => TOKENS.indexOf(k) >= 0) && TOKENS.length === BASE.length, 'the default theme defines exactly the expected ' + BASE.length + ' tokens (' + TOKENS.length + ' found)');
IDS.forEach((id) => {
  const t = themes[id] || {};
  const missing = TOKENS.filter((k) => !(k in t));
  const extra = Object.keys(t).filter((k) => !NOT_THEME.has(k) && TOKENS.indexOf(k) < 0);
  ok(missing.length === 0, id + ' defines every token (missing: ' + missing.join(', ') + ')');
  ok(extra.length === 0, id + ' defines no token the default lacks (' + extra.join(', ') + ')');
  const solid = TOKENS.filter((k) => !/^(hatch|plate|scrim)/.test(k));
  ok(solid.every((k) => HEX.test(t[k] || '')), id + ': every colour token is a 6-digit hex (' + solid.filter((k) => !HEX.test(t[k] || '')).join(', ') + ')');
});

// ------------------------------------------------------------------ the default theme is the original
const ORIGINAL = {
  bg: '#0b0b10', panel: '#15151e', 'panel-raised': '#1b1b26', line: '#2a2a3a', fg: '#d8d8e6', dim: '#8a8aa0', on: '#75f97f', arm: '#ff4c4d', solo: '#eeeeee', brand: '#ff5fa2',
  'fam-drums-ink': '#fc9b6f', 'fam-drums-dim': '#9a5d40', 'fam-drums-wash': '#31180c', 'fam-fx-ink': '#d8b349', 'fam-fx-dim': '#836c28', 'fam-fx-wash': '#281e02',
  'fam-time-ink': '#21d1ca', 'fam-time-dim': '#0c7f7a', 'fam-time-wash': '#002624', 'fam-keys-ink': '#55c4fe', 'fam-keys-dim': '#30779c', 'fam-keys-wash': '#042232',
  'fam-tone-ink': '#9cb4fe', 'fam-tone-dim': '#5a6ca4', 'fam-tone-wash': '#171e35', 'fam-bass-ink': '#c4a4fe', 'fam-bass-dim': '#77629c', 'fam-bass-wash': '#231a32',
  'fam-dynamics-ink': '#ea97d8', 'fam-dynamics-dim': '#8f5a84', 'fam-dynamics-wash': '#2c1628', 'fam-utility-ink': '#b0b8c5', 'fam-utility-dim': '#6a6f77', 'fam-utility-wash': '#1d1f23',
  // literals that sat in the rules before they became tokens
  'line-ctl': '#2a2a3a', 'on-brand': '#16060d', hatch: 'rgba(255, 255, 255, .05)', 'hatch-strong': 'rgba(255, 255, 255, .06)', 'hatch-rail': 'rgba(0, 0, 0, .45)',
  'plate-a': 'rgba(255, 255, 255, .04)', 'plate-b': 'rgba(255, 255, 255, .06)', scrim: 'rgba(5, 5, 8, .78)', 'scrim-soft': 'rgba(10, 10, 12, .72)', 'scrim-start': 'rgba(10, 10, 12, .92)'
};
ok(Object.keys(ORIGINAL).every((k) => themes.default && themes.default[k] === ORIGINAL[k]), 'the default theme holds the original values (' + Object.keys(ORIGINAL).filter((k) => !themes.default || themes.default[k] !== ORIGINAL[k]).join(', ') + ' differ)');

// ------------------------------------------------------------------ contrast
// text 4.5:1 (pairs the interface really draws), marks and control boundaries 3:1
function pairs(t) {
  const P = [];
  const text = (name, a, b) => P.push({ name, a, b, min: 4.5 });
  const mark = (name, a, b) => P.push({ name, a, b, min: 3 });
  ['bg', 'panel', 'panel-raised'].forEach((s) => {
    text('fg on ' + s, t.fg, t[s]); text('dim on ' + s, t.dim, t[s]); mark('control boundary on ' + s, t['line-ctl'], t[s]);
  });
  mark('on (playhead, lamp) on panel', t.on, t.panel); mark('on on bg', t.on, t.bg);
  ['on', 'arm', 'solo', 'dim', 'fg', 'brand'].forEach((k) => text('bg text on a --' + k + ' fill', t.bg, t[k]));
  text('on-brand text on brand', t['on-brand'], t.brand); text('brand on bg', t.brand, t.bg); text('brand on panel', t.brand, t.panel);
  FAMS.forEach((f) => {
    const ink = t['fam-' + f + '-ink'], dim = t['fam-' + f + '-dim'], wash = t['fam-' + f + '-wash'];
    text(f + ' fg on wash', t.fg, wash); text(f + ' dim on wash', t.dim, wash); text(f + ' ink on wash', ink, wash);
    text(f + ' ink on panel', ink, t.panel); text(f + ' ink on bg', ink, t.bg);
    mark(f + ' dim ink on panel', dim, t.panel); mark(f + ' dim ink on bg', dim, t.bg);
  });
  return P;
}
const BASELINE = { // the default theme is pinned to the original pixels; these are the pairs it is known to miss
  default: ['control boundary on bg', 'control boundary on panel', 'control boundary on panel-raised']
};
let worst = {};
IDS.forEach((id) => {
  if (!themes[id]) return;
  const fails = [];
  pairs(themes[id]).forEach((p) => {
    const r = ratio(p.a, p.b);
    if (!worst[id] || r / p.min < worst[id].r / worst[id].min) worst[id] = { r, min: p.min, name: p.name };
    if (r < p.min) fails.push(p.name + ' ' + r.toFixed(2) + ' < ' + p.min);
  });
  const allowed = BASELINE[id] || [];
  const unexpected = fails.filter((f) => !allowed.some((a) => f.indexOf(a) === 0));
  const missing = allowed.filter((a) => !fails.some((f) => f.indexOf(a) === 0));
  ok(unexpected.length === 0, id + ' meets 4.5:1 for text and 3:1 for marks and control boundaries (' + unexpected.join('; ') + ')');
  ok(missing.length === 0, id + ': the pinned shortfalls are still the only ones (now passing, remove from BASELINE: ' + missing.join(', ') + ')');
});
if (process.argv.indexOf('--list') >= 0) IDS.forEach((id) => console.log(id.padEnd(9), 'tightest pair: ' + worst[id].name + ' ' + worst[id].r.toFixed(2) + ' (needs ' + worst[id].min + ')'));
// the high-contrast theme goes well past the minimum: 7:1 for text
(function () {
  const t = themes.contrast; if (!t) return;
  const low = pairs(t).filter((p) => p.min === 4.5 && ratio(p.a, p.b) < 7);
  ok(low.length === 0, 'the high contrast theme gives 7:1 for text (' + low.map((p) => p.name + ' ' + ratio(p.a, p.b).toFixed(2)).join('; ') + ')');
})();
// the themes are different: no two share a background and a text colour
(function () {
  const seen = {}; let dup = [];
  IDS.forEach((id) => { const k = themes[id] && (themes[id].bg + themes[id].fg + themes[id].panel); if (seen[k]) dup.push(id + '=' + seen[k]); seen[k] = id; });
  ok(dup.length === 0, 'no two themes share their chassis colours (' + dup.join(', ') + ')');
})();

// ------------------------------------------------------------------ no colour literals in the files this check covers
function literals(file) {
  let s = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
  s = s.replace(/(:root|html\[data-theme="[a-z]+"\])\s*\{[^}]*\}/g, '');
  const bad = [];
  s.split('\n').forEach((l, i) => {
    const hits = l.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g) || [];
    hits.forEach((h) => { if (!/^rgba\(0,\s*0,\s*0,/.test(h) || !/box-shadow/.test(l)) bad.push(file + ':' + (i + 1) + ' ' + h); });
  });
  return bad;
}
['app/ui/theme.css', 'app/ui/views.css'].forEach((f) => { const b = literals(f); ok(b.length === 0, f + ' keeps every colour in a token outside the theme blocks (' + b.join('; ') + ')'); });
(function () {
  const vs = read('app/ui/views.css'), lines = vs.split('\n').filter((l) => /border: 1px solid var\(--line\)/.test(l) && /hvs-select|hvs-num/.test(l));
  ok(lines.length === 0, 'Settings controls use --line-ctl for their boundary');
})();

// ------------------------------------------------------------------ the lists agree; system fonts only
const ap = read('app/ui/appearance.js'), st = read('app/ui/settings.js');
function listIds(src, name) { const m = new RegExp('var ' + name + ' = \\[([\\s\\S]*?)\\n  \\];').exec(src); return m ? (m[1].match(/id: '([a-z]+)'/g) || []).map((x) => x.slice(5, -1)) : []; }
function oneOf(key) { const m = new RegExp("'" + key + "': \\[([^\\]]*)\\]").exec(st); return m ? (m[1].match(/'([a-z]+)'/g) || []).map((x) => x.slice(1, -1)) : []; }
const TH = listIds(ap, 'THEMES');
ok(TH.join() === IDS.join(), 'appearance.js lists the six themes, in order, with the ids theme.css defines (' + TH.join() + ')');
ok(oneOf('view.theme').join() === ['system'].concat(TH).join(), 'settings.js accepts "system" and the same theme ids');
ok(oneOf('view.fontUi').join() === listIds(ap, 'FONTS_UI').join() && listIds(ap, 'FONTS_UI').length === 5, 'settings.js and appearance.js agree on the five interface fonts');
ok(oneOf('view.fontMono').join() === listIds(ap, 'FONTS_MONO').join() && listIds(ap, 'FONTS_MONO').length === 3, 'settings.js and appearance.js agree on the three numbers fonts');
ok(oneOf('view.textSize').join() === 'small,default,large' && listIds(ap, 'SIZES').join() === 'small,default,large', 'text sizes: small, default, large in both');
ok(!/@font-face|url\(|https?:\/\//.test(ap.replace(/\/\*[\s\S]*?\*\//g, '')) && !/@import|fonts\.googleapis/.test(css), 'no font file, no web font, no network address in appearance.js or theme.css');
ok(/DEFAULTS = \{[^}]*'view\.theme': 'default'[^}]*'view\.fontUi': 'system'[^}]*'view\.fontMono': 'system'[^}]*'view\.textSize': 'default'/.test(st.replace(/\n/g, ' ')), 'the defaults are the default theme, the system fonts and the default size');
ok(!/data:font|\.woff|\.ttf|\.otf/i.test(ap + css + read('app/ui/views.css')), 'no font file is named anywhere');

if (failed) { console.log(failed + ' failed, ' + passed + ' passed'); process.exit(1); }
console.log('OK: ' + passed + ' checks passed');
process.exit(0);
