/* Info: the manual of a machine or a processor, shown in a window (global Info). Owner: Studio Crew I1.
 *
 *   Info.has(key)                        true when a manual section exists for the key (an engine type such as 'tb303', 'bd808',
 *                                        'reverb', or a panel key such as 'hvt303'); the Info buttons use it to hide themselves
 *   Info.manualFor(key)                  -> { file, heading, title } or null (file is relative to docs/manual/)
 *   Info.open(key, opts)                 opens (or focuses) the manual window; opts.heading overrides the section;
 *                                        returns { el, close() } or null when the key has no manual
 *   Info.render(markdownText, container, opts) -> { headings: [{level, text, id, el}], el }
 *                                        draws Markdown into a container with no network access: the pages under app/solo/ call
 *                                        this with the text already inlined. opts.onLink(file, hash) handles links to other manuals.
 *   Info.parse(markdownText)             -> block list (the renderer's input; used by tools/info-check.js)
 *   Info.register(file, markdownText)    supplies a manual's text so no fetch is made for it
 *   Info.config({ bases: [urls] })       where manuals are fetched from (default: derived from this script's address)
 *   Info.load(file)                      -> Promise of the Markdown text of a manual file
 *
 * Safety: nothing here builds HTML from text. Every piece of text reaches the page through createElement and textContent,
 * so markup in a manual is shown as the characters it is. Links are drawn as links only for http(s) and mailto addresses
 * (new tab, rel="noopener noreferrer") and for other manual files (opened in the same window); any other target is shown as
 * plain text.
 *
 * Where the manuals are fetched from: docs/manual/ at the repository root. From app/index.html that is ../docs/manual/
 * (the web server serves the repository). The desktop shell serves only app/ at recut://app/, so there the second base,
 * docs/manual/ inside app/, has to exist (see the hand-back of I1). A fetch that fails shows the addresses it tried.
 *
 * Colours and fonts are the theme's custom properties (ui/theme.css); the styles are in ui/info.css. */
(function (root) {
  'use strict';
  var doc = root.document;

  // ------------------------------------------------------------------ the map: key -> manual file and section
  var MACHINES = {
    tb303:  { file: 'machines/hvt-303.md', title: 'HVT-303' },
    hvt303: { file: 'machines/hvt-303.md', title: 'HVT-303' },
    modeld: { file: 'machines/hvt-d.md', title: 'HVT-D' },
    hvtd:   { file: 'machines/hvt-d.md', title: 'HVT-D' },
    juno:   { file: 'machines/hvt-106.md', title: 'HVT-106' },
    hvt106: { file: 'machines/hvt-106.md', title: 'HVT-106' },
    hvt808: { file: 'machines/hvt-808.md', title: 'HVT-808' },
    hvt909: { file: 'machines/hvt-909.md', title: 'HVT-909' },
    sampler: { file: 'machines/sampler.md', title: 'Sampler' }
  };
  // the 27 drum voices are named <voice>808 and <voice>909 (Drums.types()); the voice knobs are in the machine's manual
  var DRUMS = { '808': { file: 'machines/hvt-808.md', title: 'HVT-808', heading: 'Panel tour' },
                '909': { file: 'machines/hvt-909.md', title: 'HVT-909', heading: 'Panel tour' } };
  var PROC_FILE = 'processors/processors.md';
  var PROCESSORS = {
    filter: 'Filter', saturator: 'Saturator', delay: 'Delay', reverb: 'Reverb', eq3: 'EQ3', compressor: 'Compressor',
    limiter: 'Limiter', sidechain: 'Sidechain', widener: 'Widener', chorus: 'Chorus', decorrelate: 'Decorrelate',
    // the Effects team's four newer units: the manual names them in one section and says they are not yet documented
    comp: 'Newer units not yet documented', truepeak: 'Newer units not yet documented',
    plate: 'Newer units not yet documented', room: 'Newer units not yet documented'
  };
  var PROC_TITLE = { eq3: 'EQ3' };

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function manualFor(key) {
    if (key == null) return null;
    key = String(key);
    if (has(MACHINES, key)) return { file: MACHINES[key].file, heading: null, title: MACHINES[key].title };
    if (has(PROCESSORS, key)) {
      return { file: PROC_FILE, heading: PROCESSORS[key], title: PROC_TITLE[key] || key.charAt(0).toUpperCase() + key.slice(1) };
    }
    var m = /^[a-z]{2}(808|909)$/.exec(key);
    if (m) return { file: DRUMS[m[1]].file, heading: DRUMS[m[1]].heading, title: DRUMS[m[1]].title };
    return null;
  }

  // ------------------------------------------------------------------ Markdown: blocks
  // Supported: # headings, paragraphs, - * + lists and 1. lists (one level of nesting by indent), pipe tables, fenced code,
  // > quotes, --- rules. Inline: `code`, **bold**, *italic*, [text](target). No HTML: a '<' is a character.
  function splitRow(line) {
    var s = line.trim();
    if (s.charAt(0) === '|') s = s.slice(1);
    if (s.charAt(s.length - 1) === '|' && s.charAt(s.length - 2) !== '\\') s = s.slice(0, -1);
    var cells = [], cur = '', i, inCode = false;
    for (i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === '`') inCode = !inCode;
      if (c === '\\' && s.charAt(i + 1) === '|') { cur += '|'; i++; continue; }
      if (c === '|' && !inCode) { cells.push(cur.trim()); cur = ''; continue; }
      cur += c;
    }
    cells.push(cur.trim());
    return cells;
  }
  function isTableSep(line) { return /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(line) && line.indexOf('-') >= 0 && (line.indexOf('|') >= 0); }
  var RE_LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

  function parse(text) {
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    var blocks = [], i = 0, m;
    function para(buf) { if (buf.length) blocks.push({ t: 'p', text: buf.join(' ') }); }
    while (i < lines.length) {
      var line = lines[i];
      if (/^\s*$/.test(line)) { i++; continue; }
      if ((m = /^\s*(```|~~~)\s*([A-Za-z0-9_-]*)\s*$/.exec(line))) {
        var fence = m[1], code = [];
        i++;
        while (i < lines.length && lines[i].trim().indexOf(fence) !== 0) { code.push(lines[i]); i++; }
        i++;
        blocks.push({ t: 'code', text: code.join('\n'), lang: m[2] || '' });
        continue;
      }
      if ((m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line))) { blocks.push({ t: 'h', level: m[1].length, text: m[2] }); i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { blocks.push({ t: 'hr' }); i++; continue; }
      if (line.indexOf('|') >= 0 && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        var head = splitRow(line), sep = splitRow(lines[i + 1]), align = sep.map(function (s) {
          return /^:-+:$/.test(s) ? 'center' : (/^-+:$/.test(s) ? 'right' : (/^:-+$/.test(s) ? 'left' : ''));
        }), rows = [];
        i += 2;
        while (i < lines.length && lines[i].indexOf('|') >= 0 && !/^\s*$/.test(lines[i])) { rows.push(splitRow(lines[i])); i++; }
        blocks.push({ t: 'table', head: head, align: align, rows: rows });
        continue;
      }
      if (/^\s*>/.test(line)) {
        var q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        blocks.push({ t: 'quote', text: q.join(' ') });
        continue;
      }
      if ((m = RE_LIST.exec(line))) {
        var ordered = /\d/.test(m[2].charAt(0)), items = [], base = m[1].length;
        while (i < lines.length) {
          var mm = RE_LIST.exec(lines[i]);
          if (mm && mm[1].length <= base + 1 && /\d/.test(mm[2].charAt(0)) === ordered) {
            items.push({ text: mm[3], sub: [] });
            i++;
          } else if (mm && mm[1].length > base + 1 && items.length) {
            items[items.length - 1].sub.push(mm[3]);
            i++;
          } else if (/^\s+\S/.test(lines[i]) && items.length && !mm) {
            items[items.length - 1].text += ' ' + lines[i].trim();      // a continuation line
            i++;
          } else break;
        }
        blocks.push({ t: ordered ? 'ol' : 'ul', items: items });
        continue;
      }
      var buf = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,6})\s/.test(lines[i]) && !/^\s*(```|~~~)/.test(lines[i]) &&
             !RE_LIST.test(lines[i]) && !/^\s*>/.test(lines[i]) && !(lines[i].indexOf('|') >= 0 && i + 1 < lines.length && isTableSep(lines[i + 1]))) {
        buf.push(lines[i].trim()); i++;
      }
      if (!buf.length) { buf.push(lines[i].trim()); i++; }
      para(buf);
    }
    return blocks;
  }

  // ------------------------------------------------------------------ Markdown: inline
  // Returns a list of {t:'text'|'code'|'b'|'i'|'a', ...}; 'b', 'i' and 'a' carry children.
  function inline(s) {
    var out = [], i = 0, buf = '', n = s.length;
    function flush() { if (buf) { out.push({ t: 'text', v: buf }); buf = ''; } }
    while (i < n) {
      var c = s.charAt(i), j;
      if (c === '\\' && i + 1 < n && /[\\`*_{}\[\]()#+\-.!|<>~]/.test(s.charAt(i + 1))) { buf += s.charAt(i + 1); i += 2; continue; }
      if (c === '`') {
        var ticks = /^`+/.exec(s.slice(i))[0];
        j = s.indexOf(ticks, i + ticks.length);
        if (j > 0) { flush(); out.push({ t: 'code', v: s.slice(i + ticks.length, j).replace(/^ (.*) $/, '$1') }); i = j + ticks.length; continue; }
        buf += ticks; i += ticks.length; continue;
      }
      if (c === '*' && s.charAt(i + 1) === '*') {
        j = s.indexOf('**', i + 2);
        if (j > i + 2) { flush(); out.push({ t: 'b', c: inline(s.slice(i + 2, j)) }); i = j + 2; continue; }
      }
      if (c === '*' && s.charAt(i + 1) !== ' ' && s.charAt(i + 1) !== '*' && i + 1 < n) {
        j = i + 1;
        while ((j = s.indexOf('*', j)) > 0 && (s.charAt(j - 1) === ' ' || s.charAt(j + 1) === '*' || s.charAt(j - 1) === '*')) j++;
        if (j > i + 1) { flush(); out.push({ t: 'i', c: inline(s.slice(i + 1, j)) }); i = j + 1; continue; }
      }
      if (c === '_' && (i === 0 || /[\s(]/.test(s.charAt(i - 1))) && s.charAt(i + 1) !== ' ' && s.charAt(i + 1) !== '_' && i + 1 < n) {
        j = s.indexOf('_', i + 1);
        if (j > i + 1 && (j + 1 >= n || /[\s).,;:!?]/.test(s.charAt(j + 1)))) { flush(); out.push({ t: 'i', c: inline(s.slice(i + 1, j)) }); i = j + 1; continue; }
      }
      if (c === '[') {
        var close = -1, depth = 0, k;
        for (k = i; k < n; k++) {
          if (s.charAt(k) === '[') depth++;
          else if (s.charAt(k) === ']') { depth--; if (depth === 0) { close = k; break; } }
        }
        if (close > 0 && s.charAt(close + 1) === '(') {
          var end = s.indexOf(')', close + 2);
          if (end > 0) {
            var target = s.slice(close + 2, end).trim().replace(/\s+"[^"]*"$/, '');
            flush();
            out.push({ t: 'a', href: target, c: inline(s.slice(i + 1, close)) });
            i = end + 1; continue;
          }
        }
      }
      buf += c; i++;
    }
    flush();
    return out;
  }

  // what a link target means: 'ext' (http, https, mailto), 'manual' (a .md file, maybe with #hash), 'hash', or 'none'
  function linkKind(href) {
    if (/^(https?:\/\/|mailto:)/i.test(href)) return 'ext';
    if (/^#/.test(href)) return 'hash';
    if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(href) || /^\/\//.test(href)) return 'none';       // any other scheme (javascript:, data:, file:)
    if (/\.md(#.*)?$/i.test(href)) return 'manual';
    return 'none';
  }
  function plainText(nodes) {
    return nodes.map(function (n) { return n.v != null ? n.v : plainText(n.c || []); }).join('');
  }
  function slug(s) {
    return String(s).toLowerCase().replace(/`/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
  }

  // ------------------------------------------------------------------ Markdown: DOM
  var instanceCount = 0;
  function mk(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function drawInline(parent, nodes, ctx) {
    nodes.forEach(function (n) {
      var e;
      if (n.t === 'text') parent.appendChild(doc.createTextNode(n.v));
      else if (n.t === 'code') parent.appendChild(mk('code', 'info-code', n.v));
      else if (n.t === 'b') { e = mk('strong'); drawInline(e, n.c, ctx); parent.appendChild(e); }
      else if (n.t === 'i') { e = mk('em'); drawInline(e, n.c, ctx); parent.appendChild(e); }
      else if (n.t === 'a') {
        var kind = linkKind(n.href);
        if (kind === 'none') { drawInline(parent, n.c, ctx); return; }          // not a link we may follow: show the words
        e = mk('a', 'info-link');
        e.setAttribute('href', n.href);
        if (kind === 'ext') { e.setAttribute('target', '_blank'); e.setAttribute('rel', 'noopener noreferrer'); }
        else {
          e.addEventListener('click', function (ev) {
            if (ev.preventDefault) ev.preventDefault();
            var p = n.href.split('#');
            if (kind === 'hash') ctx.goto(p[1] || '');
            else if (ctx.opts.onLink) ctx.opts.onLink(p[0], p[1] || '');
          });
        }
        drawInline(e, n.c, ctx);
        parent.appendChild(e);
      }
    });
  }
  function text(parent, s, ctx) { drawInline(parent, inline(s), ctx); return parent; }

  function render(markdown, container, opts) {
    opts = opts || {};
    var prefix = 'info' + (++instanceCount) + '-';
    var blocks = parse(markdown), headings = [], used = {};
    var ctx = { opts: opts, goto: function () {} };
    var article = mk('div', 'info-md');
    container.textContent = '';
    blocks.forEach(function (b) {
      var e, i;
      if (b.t === 'h') {
        var level = Math.min(6, b.level), nodes = inline(b.text), id = slug(plainText(nodes)), n = 1, base = id;
        while (used[id]) { n++; id = base + '-' + n; }
        used[id] = true;
        e = mk('h' + level, 'info-h info-h' + level);
        e.id = prefix + id;
        e.tabIndex = -1;
        drawInline(e, nodes, ctx);
        article.appendChild(e);
        headings.push({ level: level, text: plainText(nodes), id: e.id, el: e });
      } else if (b.t === 'p') { article.appendChild(text(mk('p', 'info-p'), b.text, ctx)); }
      else if (b.t === 'quote') { article.appendChild(text(mk('blockquote', 'info-quote'), b.text, ctx)); }
      else if (b.t === 'hr') { article.appendChild(mk('hr', 'info-hr')); }
      else if (b.t === 'code') { e = mk('pre', 'info-pre'); e.appendChild(mk('code', '', b.text)); article.appendChild(e); }
      else if (b.t === 'ul' || b.t === 'ol') {
        e = mk(b.t, 'info-list');
        b.items.forEach(function (it) {
          var li = mk('li');
          text(li, it.text, ctx);
          if (it.sub.length) { var sub = mk('ul', 'info-list'); it.sub.forEach(function (s) { sub.appendChild(text(mk('li'), s, ctx)); }); li.appendChild(sub); }
          e.appendChild(li);
        });
        article.appendChild(e);
      } else if (b.t === 'table') {
        var wrap = mk('div', 'info-tablewrap'), tb = mk('table', 'info-table'), thead = mk('thead'), tr = mk('tr'), tbody = mk('tbody');
        b.head.forEach(function (h, k) { var th = mk('th'); th.setAttribute('scope', 'col'); if (b.align[k]) th.style.textAlign = b.align[k]; tr.appendChild(text(th, h, ctx)); });
        thead.appendChild(tr);
        b.rows.forEach(function (r) {
          var row = mk('tr');
          for (i = 0; i < b.head.length; i++) {
            var td = mk('td'); if (b.align[i]) td.style.textAlign = b.align[i];
            row.appendChild(text(td, r[i] == null ? '' : r[i], ctx));
          }
          tbody.appendChild(row);
        });
        tb.appendChild(thead); tb.appendChild(tbody); wrap.appendChild(tb); article.appendChild(wrap);
      }
    });
    container.appendChild(article);
    var api = { headings: headings, el: article };
    // scroll to a heading by its text or its id (without the instance prefix); returns the heading element or null
    api.find = function (nameOrId) {
      var want = String(nameOrId || '').toLowerCase(), i;
      for (i = 0; i < headings.length; i++) if (headings[i].text.toLowerCase() === want || headings[i].id === prefix + want) return headings[i];
      return null;
    };
    ctx.goto = function (id) { var h = api.find(id); if (h) focusHeading(h.el); };
    return api;
  }
  function focusHeading(el) {
    try { if (el.scrollIntoView) el.scrollIntoView({ block: 'start' }); } catch (e) { /* ignore */ }
    try { el.focus({ preventScroll: true }); } catch (e2) { try { el.focus(); } catch (e3) { /* ignore */ } }
  }

  // ------------------------------------------------------------------ loading
  var inlined = {};
  var cache = {};
  var bases = null;
  function scriptBase() {
    var out = [];
    try {
      var src = (doc.currentScript && doc.currentScript.src) || '';
      if (src) {
        out.push(new root.URL('../../docs/manual/', src).href);       // the repository's docs/ (served by the web server)
        out.push(new root.URL('../docs/manual/', src).href);          // docs/manual/ inside app/ (what the desktop shell can serve)
      }
    } catch (e) { /* no URL */ }
    if (!out.length) out = ['../docs/manual/', 'docs/manual/'];
    return out;
  }
  var SCRIPT_BASES = scriptBase();
  function basesNow() { return bases || SCRIPT_BASES; }

  function load(file) {
    if (has(inlined, file)) return Promise.resolve(inlined[file]);
    if (cache[file]) return cache[file];
    var tried = [];
    function attempt(k) {
      var list = basesNow();
      if (k >= list.length || typeof root.fetch !== 'function') {
        var err = new Error('The manual ' + file + ' could not be loaded. Tried: ' + (tried.length ? tried.join(', ') : 'nothing (no fetch)'));
        err.tried = tried;
        return Promise.reject(err);
      }
      var url = list[k] + file;
      tried.push(url);
      return root.fetch(url).then(function (r) {
        if (!r || !r.ok) return attempt(k + 1);
        return r.text();
      }, function () { return attempt(k + 1); });
    }
    var p = attempt(0);
    cache[file] = p;
    p.then(null, function () { delete cache[file]; });       // a failure is not remembered: a later open tries again
    return p;
  }

  // ------------------------------------------------------------------ the window
  var wins = {};     // file -> window record
  var zTop = 100000;

  function open(key, opts) {
    opts = opts || {};
    var m = manualFor(key);
    if (!m || !doc) return null;
    var heading = opts.heading || m.heading;
    var w = wins[m.file];
    if (w) {
      w.show(heading, m.title);
      return w.api;
    }
    w = build(m, heading);
    wins[m.file] = w;
    return w.api;
  }

  function build(m, heading) {
    var layer = doc.getElementById('windows') || doc.body;
    var win = mk('div', 'info-win');
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-label', 'Info: ' + m.title);
    win.tabIndex = -1;
    var head = mk('div', 'info-head');
    var tt = mk('span', 'info-title', 'Info: ' + m.title);
    var sp = mk('span', 'info-sp');
    var bClose = mk('button', 'btn info-close', '×');
    bClose.type = 'button'; bClose.setAttribute('aria-label', 'Close Info'); bClose.title = 'Close (Esc)';
    head.appendChild(tt); head.appendChild(sp); head.appendChild(bClose);
    var main = mk('div', 'info-main');
    var nav = mk('nav', 'info-nav');
    nav.setAttribute('aria-label', 'Contents');
    var navTitle = mk('div', 'info-nav-title', 'Contents');
    var navList = mk('ul', 'info-nav-list');
    nav.appendChild(navTitle); nav.appendChild(navList);
    var scroller = mk('div', 'info-scroll');
    scroller.tabIndex = 0;
    scroller.setAttribute('role', 'document');
    scroller.setAttribute('aria-label', m.title + ' manual');
    var status = mk('p', 'info-status', 'Loading the manual…');
    status.setAttribute('role', 'status');
    scroller.appendChild(status);
    main.appendChild(nav); main.appendChild(scroller);
    win.appendChild(head); win.appendChild(main);
    layer.appendChild(win);

    var rec = { el: win, file: m.file, md: null, pending: heading, closed: false };
    var current = m;

    function bringFront() { zTop++; win.style.zIndex = String(zTop); }
    function close() {
      if (rec.closed) return;
      rec.closed = true;
      if (win.parentNode) win.parentNode.removeChild(win);
      delete wins[rec.file];
      if (rec.opener && rec.opener.focus) { try { rec.opener.focus(); } catch (e) { /* gone */ } }
    }
    rec.show = function (h, title) {
      bringFront();
      if (title && rec.file === PROC_FILE) { tt.textContent = 'Info: ' + title; win.setAttribute('aria-label', 'Info: ' + title); }
      var f = null;
      if (h && rec.md) f = rec.md.find(h);
      else if (!h && rec.md) scroller.scrollTop = 0;
      else rec.pending = h;
      if (f) focusHeading(f.el);
      else { try { win.focus(); } catch (e) { /* ignore */ } }
    };
    rec.api = { el: win, close: close, show: rec.show };
    try { rec.opener = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null; } catch (e) { rec.opener = null; }

    function fill(markdown) {
      rec.md = render(markdown, scroller, { onLink: function (file, hash) {
        var key2 = file.replace(/^.*\//, '');
        var fileKey = null, k;
        for (k in MACHINES) if (has(MACHINES, k) && MACHINES[k].file.replace(/^.*\//, '') === key2) { fileKey = k; break; }
        if (!fileKey && key2 === 'processors.md') fileKey = 'filter';
        if (fileKey) open(fileKey, { heading: hash ? hash.replace(/-/g, ' ') : null });
      } });
      navList.textContent = '';
      rec.md.headings.forEach(function (h) {
        if (h.level !== 2) return;
        var li = mk('li'), b = mk('button', 'info-nav-btn', h.text);
        b.type = 'button';
        b.addEventListener('click', function () { focusHeading(h.el); });
        li.appendChild(b); navList.appendChild(li);
      });
      nav.hidden = !navList.children.length;
      var h1 = rec.md.headings.filter(function (h) { return h.level === 1; })[0];
      if (h1 && rec.file !== PROC_FILE) tt.textContent = 'Info: ' + h1.text;      // processors.md holds every unit: the title names the one asked for
      if (rec.pending) { var f = rec.md.find(rec.pending); if (f) focusHeading(f.el); }
      rec.pending = null;
    }
    load(m.file).then(function (md) { if (!rec.closed) fill(md); }, function (e) {
      if (rec.closed) return;
      scroller.textContent = '';
      var p = mk('p', 'info-p info-error', (e && e.message) ? e.message : 'The manual could not be loaded.');
      p.setAttribute('role', 'alert');
      scroller.appendChild(p);
      nav.hidden = true;
    });

    bClose.addEventListener('click', close);
    win.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { if (ev.preventDefault) ev.preventDefault(); close(); }
      if (ev.stopPropagation) ev.stopPropagation();      // keep the app's own keys (Space, V, Tab) out of the manual
    });
    win.addEventListener('pointerdown', bringFront);
    // drag by the head
    head.addEventListener('pointerdown', function (ev) {
      if (ev.target && ev.target.closest && ev.target.closest('button')) return;
      var r = win.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
      function mv(e) {
        var x = Math.max(0, Math.min((root.innerWidth || 1024) - 60, e.clientX - dx)), y = Math.max(0, Math.min((root.innerHeight || 768) - 30, e.clientY - dy));
        win.style.left = x + 'px'; win.style.top = y + 'px';
      }
      function up() { doc.removeEventListener('pointermove', mv); doc.removeEventListener('pointerup', up); }
      doc.addEventListener('pointermove', mv); doc.addEventListener('pointerup', up);
    });
    // place: a little offset per open window, kept inside the viewport
    var n = Object.keys(wins).length;
    win.style.left = Math.max(8, Math.min((root.innerWidth || 1024) - 560, 120 + n * 28)) + 'px';
    win.style.top = (72 + n * 28) + 'px';
    bringFront();
    try { win.focus(); } catch (e) { /* ignore */ }
    return rec;
  }

  root.Info = {
    has: function (key) { return !!manualFor(key); },
    manualFor: manualFor,
    open: open,
    render: render,
    parse: parse,
    inline: inline,
    register: function (file, text) { inlined[file] = String(text); },
    config: function (o) { if (o && o.bases) bases = o.bases.slice(); },
    load: load,
    openCount: function () { return Object.keys(wins).length; },
    closeAll: function () { Object.keys(wins).forEach(function (k) { wins[k].api.close(); }); },
    map: { machines: MACHINES, processors: PROCESSORS, drums: DRUMS, processorsFile: PROC_FILE }
  };
})(typeof window !== 'undefined' ? window : this);
