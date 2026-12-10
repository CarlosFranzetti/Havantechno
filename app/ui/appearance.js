/* Appearance (Themes, T1): the theme, the interface font, the numbers font and the text size.
 *
 * Loaded in <head> after the stylesheets, before the body exists, so the choice is on <html> before first paint.
 * It reads the same store as Settings ('hv.settings' in localStorage; keys view.theme, view.fontUi, view.fontMono,
 * view.textSize) and sets, on <html>:
 *   data-theme="default|light|contrast|tape|graphite|night"   (ui/theme.css has one block of tokens per theme)
 *   data-font-ui / data-font-mono  and the tokens --font-ui / --font-mono   (only when not the default stack)
 *   --ts                           the text scale (small .9, default 1, large 1.12)
 * Nothing is set for the defaults except data-theme, so the default look is exactly the CSS as written.
 *
 * Text scale and fonts reach rules that hard-code px sizes or system stacks (the toolbar, the System Editor, the device
 * windows, which inject their own <style>) through one generated <style id="hv-appearance-rules">: for every rule that
 * sets a px font-size it adds the same selector with `font-size: calc(Npx * var(--ts)) !important`, and for every rule
 * that names a literal sans or monospace stack it adds `font-family: var(--font-ui|--font-mono) !important`. The
 * instrument panels (.pn-*) keep their own type. It is rebuilt when new <style> or <link> nodes appear.
 *
 *   Appearance.THEMES, FONTS_UI, FONTS_MONO, SIZES      lists of {id, label, ...}
 *   Appearance.DEFAULTS                                  {theme, fontUi, fontMono, textSize}
 *   Appearance.read() -> values from the store;  Appearance.apply(values);  Appearance.current() -> what is applied
 *   Appearance.resolve(themeChoice) -> a theme id ('system' follows prefers-color-scheme: light -> 'light', else 'default')
 *
 * A page that wants to follow the same setting (an instrument page under app/solo/) needs two lines in its <head>:
 *   <link rel="stylesheet" href="../ui/theme.css">   and   <script src="../ui/appearance.js"></script>
 * (and its own CSS must use the tokens in theme.css instead of literal colours).
 */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : this;
  var doc = root.document;

  var THEMES = [
    { id: 'default', label: 'Recut dark', scheme: 'dark', note: 'The original dark chassis.' },
    { id: 'light', label: 'Paper', scheme: 'light', note: 'Light grey and white, dark ink.' },
    { id: 'contrast', label: 'High contrast', scheme: 'dark', note: 'Black and white, strong outlines.' },
    { id: 'tape', label: 'Tape', scheme: 'dark', note: 'Warm brown-black, amber ink.' },
    { id: 'graphite', label: 'Graphite', scheme: 'dark', note: 'Cool grey, soft blue accents.' },
    { id: 'night', label: 'Night', scheme: 'dark', note: 'Low blue light: red-brown and amber only.' }
  ];
  var FONTS_UI = [
    { id: 'system', label: 'System', stack: null },
    { id: 'humanist', label: 'Humanist', stack: 'Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", source-sans-pro, sans-serif' },
    { id: 'geometric', label: 'Geometric', stack: 'Avenir, "Avenir Next", Montserrat, Corbel, "URW Gothic", source-sans-pro, sans-serif' },
    { id: 'rounded', label: 'Rounded', stack: 'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, Manjari, "Arial Rounded MT", "Arial Rounded MT Bold", Calibri, source-sans-pro, sans-serif' },
    { id: 'serif', label: 'Serif', stack: 'Charter, "Bitstream Charter", "Sitka Text", Cambria, "Iowan Old Style", Georgia, serif' }
  ];
  var FONTS_MONO = [
    { id: 'system', label: 'System', stack: null },
    { id: 'code', label: 'Code', stack: '"Cascadia Code", "Cascadia Mono", "Source Code Pro", "Fira Code", Menlo, Consolas, "DejaVu Sans Mono", monospace' },
    { id: 'typewriter', label: 'Typewriter', stack: '"Courier New", Courier, "Nimbus Mono PS", "Liberation Mono", monospace' }
  ];
  var SIZES = [
    { id: 'small', label: 'Small', scale: 0.9 },
    { id: 'default', label: 'Default', scale: 1 },
    { id: 'large', label: 'Large', scale: 1.12 }
  ];
  var DEFAULTS = { theme: 'default', fontUi: 'system', fontMono: 'system', textSize: 'default' };
  var KEYS = { theme: 'view.theme', fontUi: 'view.fontUi', fontMono: 'view.fontMono', textSize: 'view.textSize' };
  var LS_KEY = 'hv.settings';
  var RULES_ID = 'hv-appearance-rules';

  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function safe(fn, d) { try { return fn(); } catch (e) { return d; } }

  function read() {
    var out = { theme: DEFAULTS.theme, fontUi: DEFAULTS.fontUi, fontMono: DEFAULTS.fontMono, textSize: DEFAULTS.textSize };
    var o = safe(function () { var t = root.localStorage.getItem(LS_KEY); return t ? JSON.parse(t) : null; }, null);
    if (!o || typeof o !== 'object') return out;
    if (o[KEYS.theme] === 'system' || find(THEMES, o[KEYS.theme])) out.theme = o[KEYS.theme];
    if (find(FONTS_UI, o[KEYS.fontUi])) out.fontUi = o[KEYS.fontUi];
    if (find(FONTS_MONO, o[KEYS.fontMono])) out.fontMono = o[KEYS.fontMono];
    if (find(SIZES, o[KEYS.textSize])) out.textSize = o[KEYS.textSize];
    return out;
  }

  var mq = null, mqBound = false, applied = null;
  function resolve(choice) {
    if (choice !== 'system') return find(THEMES, choice) ? choice : 'default';
    if (!mq) mq = safe(function () { return root.matchMedia('(prefers-color-scheme: light)'); }, null);
    return mq && mq.matches ? 'light' : 'default';
  }

  // ---- generated rules for text scale and fonts
  var obs = null, timer = 0;
  function wrap(cond, body) { return body ? cond + '{' + body + '}' : ''; }
  function walk(rules, out) {
    var css = '';
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.type === 1) {
        var sel = r.selectorText || '', st = r.style;
        if (!sel || /\.pn-/.test(sel)) continue;
        var fs = st.fontSize, size = '';
        if (/^[\d.]+px$/.test(fs) && parseFloat(fs) > 0) size = fs;
        else if (!fs) {
          var f = st.getPropertyValue('font');
          var m = f && /(?:^|\s)(\d*\.?\d+px)(?:\/|\s|$)/.exec(f);
          if (m) size = m[1];
        }
        if (size && applied.textSize !== 'default') css += sel + '{font-size:calc(' + size + ' * var(--ts)) !important}\n';
        var ff = st.fontFamily || '';
        if (ff && !/var\(/.test(ff)) {
          if (/monospace/i.test(ff)) { if (applied.fontMono !== 'system') css += sel + '{font-family:var(--font-mono) !important}\n'; }
          else if (/system-ui|sans-serif|serif/i.test(ff)) { if (applied.fontUi !== 'system') css += sel + '{font-family:var(--font-ui) !important}\n'; }
        }
      } else if (r.type === 4 && r.cssRules) css += wrap('@media ' + r.media.mediaText, walk(r.cssRules, out));
      else if (r.type === 12 && r.cssRules) css += wrap('@supports ' + r.conditionText, walk(r.cssRules, out));
    }
    return css;
  }
  function rebuild() {
    timer = 0;
    var head = doc && doc.head;
    if (!head) return;
    var st = doc.getElementById(RULES_ID);
    var want = applied && (applied.textSize !== 'default' || applied.fontUi !== 'system' || applied.fontMono !== 'system');
    if (!want) { if (st && st.parentNode) st.parentNode.removeChild(st); return; }
    var css = '';
    var sheets = doc.styleSheets;
    for (var i = 0; i < sheets.length; i++) {
      var sh = sheets[i];
      if (sh.ownerNode && sh.ownerNode.id === RULES_ID) continue;
      var rules = safe(function () { return sh.cssRules; }, null);
      if (rules) css += walk(rules);
    }
    if (!st) { st = doc.createElement('style'); st.id = RULES_ID; }
    if (st.textContent !== css) st.textContent = css;
    if (st.parentNode !== head || head.lastChild !== st) head.appendChild(st);   // last, so it wins ties
  }
  function schedule() {
    if (timer) return;
    timer = root.setTimeout(rebuild, 30);
  }
  function watch() {
    if (obs || !doc || !root.MutationObserver) return;
    obs = new root.MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) for (var j = 0; j < list[i].addedNodes.length; j++) {
        var n = list[i].addedNodes[j];
        if (n.id === RULES_ID) continue;
        if (n.tagName === 'STYLE' || n.tagName === 'LINK') { schedule(); return; }
      }
    });
    obs.observe(doc.head || doc.documentElement, { childList: true });
    doc.addEventListener('DOMContentLoaded', schedule);
    root.addEventListener('load', schedule);
  }

  function apply(v) {
    var de = doc && doc.documentElement;
    if (!de) return null;
    v = v || read();
    var cur = { theme: v.theme, fontUi: find(FONTS_UI, v.fontUi) ? v.fontUi : 'system', fontMono: find(FONTS_MONO, v.fontMono) ? v.fontMono : 'system', textSize: find(SIZES, v.textSize) ? v.textSize : 'default' };
    if (cur.theme !== 'system' && !find(THEMES, cur.theme)) cur.theme = 'default';
    var id = resolve(cur.theme);
    cur.resolved = id;
    de.setAttribute('data-theme', id);
    de.setAttribute('data-theme-choice', cur.theme);
    var meta = doc.querySelector && doc.querySelector('meta[name="theme-color"]');
    if (meta && root.getComputedStyle) safe(function () { meta.setAttribute('content', root.getComputedStyle(de).getPropertyValue('--bg').trim()); });
    var fu = find(FONTS_UI, cur.fontUi), fm = find(FONTS_MONO, cur.fontMono), sz = find(SIZES, cur.textSize), st = de.style;
    if (fu.stack) { de.setAttribute('data-font-ui', fu.id); st.setProperty('--font-ui', fu.stack); }
    else { de.removeAttribute('data-font-ui'); st.removeProperty('--font-ui'); }
    if (fm.stack) { de.setAttribute('data-font-mono', fm.id); st.setProperty('--font-mono', fm.stack); }
    else { de.removeAttribute('data-font-mono'); st.removeProperty('--font-mono'); }
    if (sz.scale !== 1) { de.setAttribute('data-text-size', sz.id); st.setProperty('--ts', String(sz.scale)); }
    else { de.removeAttribute('data-text-size'); st.removeProperty('--ts'); }
    applied = cur;
    if (cur.theme === 'system' && !mqBound) {
      mq = mq || safe(function () { return root.matchMedia('(prefers-color-scheme: light)'); }, null);
      if (mq) {
        var on = function () { if (applied && applied.theme === 'system') apply(applied); };
        if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on);
        mqBound = true;
      }
    }
    watch();
    rebuild();
    return cur;
  }

  root.Appearance = {
    THEMES: THEMES, FONTS_UI: FONTS_UI, FONTS_MONO: FONTS_MONO, SIZES: SIZES, DEFAULTS: DEFAULTS, KEYS: KEYS,
    read: read, apply: apply, resolve: resolve,
    current: function () { return applied ? { theme: applied.theme, fontUi: applied.fontUi, fontMono: applied.fontMono, textSize: applied.textSize, resolved: applied.resolved } : null; },
    rebuild: rebuild
  };
  apply(read());
}).call(this);
