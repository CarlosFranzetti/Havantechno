#!/usr/bin/env node
// Turns docs/design/recut-design.md into docs/design/recut-design.pdf.
// No network, no web fonts: a small Markdown converter of our own (headings, paragraphs, lists, tables,
// code spans and blocks, bold, italics, links, quotes, rules) and the Playwright that is already installed.
// Usage: node tools/make-design-pdf.js [--html out.html] [--png dir]
//   --html writes the intermediate HTML; --png writes PNG screenshots of A4-width pages for looking at the layout.
'use strict';
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var SRC = path.join(ROOT, 'docs/design/recut-design.md');
var OUT = path.join(ROOT, 'docs/design/recut-design.pdf');
var LOGO = path.join(ROOT, 'app/assets/brand/recut-logo-light.svg');

function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

// Inline: code spans first (kept out of the other rules), then bold, italics, links.
function inline(text) {
  var codes = [];
  text = text.replace(/`([^`]+)`/g, function (m, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
  text = esc(text);
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?![*\w])/g, '$1<em>$2</em>');
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  text = text.replace(/\u0000(\d+)\u0000/g, function (m, i) { return '<code>' + esc(codes[+i]) + '</code>'; });
  return text;
}

function splitRow(line) {
  line = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  var cells = [], cur = '', inCode = false;
  for (var i = 0; i < line.length; i++) {
    var ch = line[i];
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode) { cells.push(cur.trim()); cur = ''; } else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function convert(md) {
  var lines = md.replace(/\r/g, '').split('\n');
  var meta = {};
  if (lines[0] === '---') {
    var j = 1;
    while (j < lines.length && lines[j] !== '---') {
      var m = /^(\w+):\s*(.*)$/.exec(lines[j]);
      if (m) meta[m[1]] = m[2];
      j++;
    }
    lines = lines.slice(j + 1);
  }
  var html = [], toc = [], n2 = 0, n3 = 0, i = 0;
  function para(buf) { if (buf.length) html.push('<p>' + inline(buf.join(' ')) + '</p>'); }
  while (i < lines.length) {
    var line = lines[i];
    if (!line.trim()) { i++; continue; }
    // fenced code
    if (/^```/.test(line)) {
      var code = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
      i++;
      html.push('<pre>' + esc(code.join('\n')) + '</pre>');
      continue;
    }
    var h = /^(#{2,4})\s+(.*)$/.exec(line);
    if (h) {
      var lvl = h[1].length, title = h[2].trim(), num = '';
      if (lvl === 2) { n2++; n3 = 0; num = n2 + ''; }
      else if (lvl === 3) { n3++; num = n2 + '.' + n3; }
      var id = 's-' + (num ? num.replace('.', '-') : slug(title));
      if (lvl <= 3) toc.push({ lvl: lvl, num: num, title: title, id: id });
      html.push('<h' + lvl + ' id="' + id + '">' + (num ? '<span class="num">' + num + '</span> ' : '') + inline(title) + '</h' + lvl + '>');
      i++; continue;
    }
    if (/^---+\s*$/.test(line)) { html.push('<hr>'); i++; continue; }
    if (/^>/.test(line)) {
      var q = [];
      while (i < lines.length && /^>/.test(lines[i])) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
      html.push('<blockquote><p>' + inline(q.join(' ')) + '</p></blockquote>');
      continue;
    }
    if (/^\|/.test(line) && i + 1 < lines.length && /^\|\s*:?-{2,}/.test(lines[i + 1])) {
      var head = splitRow(line); i += 2;
      var rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) { rows.push(splitRow(lines[i])); i++; }
      var t = '<table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
      rows.forEach(function (r) { t += '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; });
      html.push(t + '</tbody></table>');
      continue;
    }
    var li = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(line);
    if (li) {
      var ordered = /\d/.test(li[2]), items = [];
      while (i < lines.length) {
        var mm = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(lines[i]);
        if (mm) { items.push(mm[3]); i++; }
        else if (/^\s+\S/.test(lines[i]) && items.length) { items[items.length - 1] += ' ' + lines[i].trim(); i++; }
        else break;
      }
      html.push((ordered ? '<ol>' : '<ul>') + items.map(function (x) { return '<li>' + inline(x) + '</li>'; }).join('') + (ordered ? '</ol>' : '</ul>'));
      continue;
    }
    var buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,4}\s|```|>|\||---+\s*$)/.test(lines[i]) && !/^(\s*)([-*]|\d+\.)\s+/.test(lines[i])) { buf.push(lines[i].trim()); i++; }
    if (!buf.length) { buf.push(lines[i]); i++; }
    para(buf);
  }
  return { meta: meta, body: html.join('\n'), toc: toc };
}

var CSS = [
  '@page { size: A4; }',
  '* { box-sizing: border-box; }',
  'html { font-size: 10pt; }',
  'body { margin: 0; color: #1c1c24; background: #fff; font-family: "Liberation Sans", "DejaVu Sans", Helvetica, Arial, sans-serif; line-height: 1.45; }',
  'code, pre { font-family: "DejaVu Sans Mono", "Liberation Mono", Menlo, Consolas, monospace; }',
  'code { font-size: 0.84em; background: #f1f1f5; border-radius: 2px; padding: 0 2px; overflow-wrap: break-word; }',
  'pre { font-size: 7.6pt; line-height: 1.35; background: #f6f6f9; border: 1px solid #dcdce4; border-radius: 3px; padding: 6px 8px; white-space: pre-wrap; overflow-wrap: break-word; break-inside: avoid; }',
  'h2 { font-size: 17pt; margin: 0 0 8px; padding-top: 4px; border-bottom: 2px solid #e0147a; padding-bottom: 4px; break-before: page; break-after: avoid; }',
  'h2:first-of-type { break-before: auto; }',
  'h3 { font-size: 12.5pt; margin: 16px 0 5px; break-after: avoid; }',
  'h4 { font-size: 10.5pt; margin: 12px 0 4px; break-after: avoid; }',
  '.num { color: #e0147a; margin-right: 4px; }',
  'p { margin: 0 0 7px; orphans: 3; widows: 3; }',
  'ul, ol { margin: 0 0 8px; padding-left: 20px; } li { margin-bottom: 3px; }',
  'a { color: #1c1c24; text-decoration: underline; }',
  'blockquote { margin: 8px 0 10px; padding: 7px 11px; background: #fdf0f7; border-left: 4px solid #e0147a; break-inside: avoid; }',
  'blockquote p { margin: 0; }',
  'table { width: 100%; border-collapse: collapse; margin: 6px 0 12px; font-size: 8.2pt; line-height: 1.35; table-layout: auto; }',
  'th, td { border: 1px solid #cfcfd9; padding: 3px 5px; vertical-align: top; text-align: left; overflow-wrap: break-word; }',
  'th { background: #ececf2; font-weight: 700; }',
  'thead { display: table-header-group; } tr { break-inside: avoid; }',
  'tbody tr:nth-child(even) td { background: #fafafc; }',
  'hr { border: 0; border-top: 1px solid #cfcfd9; margin: 12px 0; }',
  '.title { height: 247mm; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; break-after: page; }',
  '.title svg { width: 95mm; height: auto; margin-bottom: 18mm; }',
  '.title h1 { font-size: 40pt; margin: 0 0 4mm; line-height: 1.05; }',
  '.title .sub { font-size: 16pt; color: #4a4a58; margin: 0 0 10mm; }',
  '.title .date { font-size: 12pt; margin: 0 0 14mm; }',
  '.title .note { font-size: 9.5pt; max-width: 120mm; border-left: 4px solid #e0147a; padding-left: 10px; color: #33333f; }',
  '.toc { break-after: page; }',
  '.toc h2 { break-before: auto; }',
  '.toc ol { list-style: none; padding: 0; margin: 0; }',
  '.toc li { margin: 0; padding: 1px 0; }',
  '.toc .l2 { margin-top: 7px; font-weight: 700; font-size: 10.5pt; }',
  '.toc .l3 { padding-left: 24px; font-size: 9.5pt; }',
  '.toc a { text-decoration: none; }'
].join('\n');

function page(conv, mode) {
  var logo = fs.existsSync(LOGO) ? fs.readFileSync(LOGO, 'utf8').replace(/<\?xml[^>]*\?>/, '') : '';
  var toc = '<div class="toc"><h2>Contents</h2><ol>' + conv.toc.map(function (t) {
    return '<li class="l' + t.lvl + '"><a href="#' + t.id + '">' + t.num + '&nbsp;&nbsp;' + inline(t.title) + '</a></li>';
  }).join('') + '</ol></div>';
  var title = '<div class="title">' + logo + '<h1>' + esc(conv.meta.title || 'Recut') + '</h1><div class="sub">' + esc(conv.meta.subtitle || '') + '</div><div class="date">' + esc(conv.meta.date || '') + '</div>' +
    '<div class="note">Nobody has listened to the app’s sound with a view to judging it, and nothing has been compared with a real hardware unit. Every claim in this document comes from a file in the repository, named beside it.</div></div>';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + esc((conv.meta.title || 'Recut') + ': ' + (conv.meta.subtitle || '')) + '</title><style>' + CSS + '</style></head><body>' + title + toc + conv.body + '</body></html>';
}

function arg(name) { var k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : null; }

(async function () {
  var conv = convert(fs.readFileSync(SRC, 'utf8'));
  var html = page(conv);
  if (arg('--html')) fs.writeFileSync(arg('--html'), html);
  var pw = require('playwright');
  var browser = await pw.chromium.launch();
  try {
    var pg = await browser.newPage();
    await pg.setContent(html, { waitUntil: 'load' });
    var footer = '<div style="width:100%;font-size:8px;font-family:Helvetica,Arial,sans-serif;color:#555;padding:0 20mm;display:flex;justify-content:space-between;">' +
      '<span>Recut: the design and the creation process</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>';
    await pg.pdf({
      path: OUT, format: 'A4', printBackground: true,
      margin: { top: '18mm', right: '20mm', bottom: '20mm', left: '20mm' },
      displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: footer
    });
    if (arg('--png')) {
      var dir = arg('--png'); fs.mkdirSync(dir, { recursive: true });
      // A4 content width at 96 dpi: 210 mm minus 2 x 20 mm = 170 mm = about 642 px. Screenshot the flow at that width.
      var p2 = await browser.newPage({ viewport: { width: 642, height: 1000 } });
      await p2.emulateMedia({ media: 'print' });
      await p2.setContent(html, { waitUntil: 'load' });
      var h = await p2.evaluate(function () { return document.documentElement.scrollHeight; });
      var pageH = 961; // A4 content height 257 mm minus margins, at 96 dpi, roughly
      var count = Math.ceil(h / pageH);
      for (var k = 0; k < count; k++) {
        await p2.screenshot({ path: path.join(dir, 'flow-' + (k + 1) + '.png'), clip: { x: 0, y: k * pageH, width: 642, height: Math.min(pageH, h - k * pageH) } });
      }
      console.log('flow screenshots:', count, 'in', dir);
    }
  } finally { await browser.close(); }
  var st = fs.statSync(OUT);
  console.log('wrote', path.relative(ROOT, OUT), st.size, 'bytes,', conv.toc.length, 'toc entries');
})().catch(function (e) { console.error(e); process.exit(1); });
