#!/usr/bin/env node
/* Import one audio file through ReCut's real Import dialog, end to end, in headless Chromium (S1, Studio Crew,
 * 2026-12-10; promoted from D1's scratch harness import-e2e.js of 8 December).
 *
 *   node tools/import-run.js --file <audio> --mode stems|mix --out <dir> [options]
 *
 * It serves the app with tools/serve.js on a free port, opens /app/, presses Start audio, presses Import…, gives the
 * file chooser the file and drives the dialog as a person would:
 *   --mode stems            "Separate into stems" (HT-Demucs through the server's /api/separate; RECUT_PYTHON is used)
 *   --mode stems --stems D  stems already separated: the server is started with no separator, so the dialog offers the
 *                           drop zone, and "Pick stem files…" is given every audio file in D whose name holds drums,
 *                           bass, other or vocals (a residual file is not a stem and is left out; see the report)
 *   --mode mix              "Analyse the mix"
 * then waits for the project download (the import saves at once), and writes into --out:
 *   <name>.recut.json   the project file as the app saved it
 *   report.json         tempo, offset, bars, sections, tracks (with what each read: hits, notes, pitch range, folding),
 *                       the analysis's unverified list, the separator's residual, stage timings, per-track meter peaks
 *                       over --play seconds of playback, the reopened project's state and meters, console errors,
 *                       exports, and the checks with pass/fail
 *   analysis.json       host.analysis() as the import left it
 *   1-dialog.png ... 5-reopened.png, log.txt
 * Options:
 *   --place both|stems      also build instrument tracks from the analysis (default both: drum steps and note lines go
 *                           into the project beside the stems; "stems" leaves only the audio lanes)
 *   --play S                seconds of playback for the meters (default 5)
 *   --export a:b            after reopening, export bars a to b (0-based, b exclusive) through host.exportAudio three
 *                           times: as it plays ("all": no mute touched, so instrument tracks saved muted beside stems
 *                           stay muted), the audio lanes only ("audio", instrument tracks muted) and the instrument
 *                           tracks only ("instruments", audio lanes muted); 24-bit WAVs, no tail. Mutes and saved
 *                           mutes are put back after each export
 *   --levels                tick the dialog's second box, "Match each instrument track's level to its stem" (with
 *                           --place both). Without it the import runs no level match (the owner's word of 12 December
 *                           2026) and a row holds that it left none
 *   --no-levels             skip the level rows. When the import matched the instrument tracks' levels to their
 *                           stems (analysis.levels, ruling 17), each such track is exported alone over the bars the
 *                           match used and must read what the import says it reads (within 0.5 LU) and within 1 LU of
 *                           its stem, less what the import says every track came down by (analysis.levelTrim.totalDb);
 *                           a track the import names as not keeping its place is held to the first only. With --export
 *                           the instruments export must not clip. report.levels holds the rows
 *   --root DIR              serve from DIR, a shadow of the repository (symbolic links to its files) whose tools/out is a
 *                           real folder: the upload, the stems and the separator's output land in DIR/tools/out, not in
 *                           the repository. Default: such a shadow in <out>/../.serve-root when --out is outside the
 *                           repository, else the repository itself (files under tools/out/separation, git-ignored)
 *   --timeout-min M         give up on the import after M minutes (default 300)
 *   --port N                server port (default: a random free one)
 * The import page is a Chromium this tool starts and drives over CDP; the driver detaches while the page uploads (a whole
 * track's float WAV is too large for Playwright's protocol pipe) and attaches again when the server has stored the uploads.
 * The file and the stems are handed to that Chromium by path (any size); if that fails, Playwright copies them, which it
 * refuses over 50 MB: the run then stops with exit 2 and a message naming the limit.
 * Exit 0 when every check passes, 1 when a check fails, 2 on a harness error (the page, the server, a timeout).
 * Nothing here judges sound; nobody has listened to anything this tool produces. */
'use strict';
var path = require('path'), fs = require('fs'), cp = require('child_process'), net = require('net');

var REPO = path.resolve(__dirname, '..');
function arg(name, def) { var i = process.argv.indexOf('--' + name); return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : def; }
var FILE = arg('file'), MODE = arg('mode', 'stems'), OUTA = arg('out'), STEMS = arg('stems', null);
var LEVELS = process.argv.indexOf('--levels') > 0;
var PLACE = arg('place', 'both'), PLAY = Number(arg('play', 5)), EXPORT = arg('export', null), TIMEOUT = Number(arg('timeout-min', 300)) * 60000;
if (!FILE || !OUTA || (MODE !== 'stems' && MODE !== 'mix') || (PLACE !== 'both' && PLACE !== 'stems')) {
  console.error('usage: node tools/import-run.js --file <audio> --mode stems|mix --out <dir> [--stems <dir>] [--place both|stems] [--levels] [--play s] [--export a:b] [--root dir] [--timeout-min m] [--port n]');
  process.exit(2);
}
var file = path.resolve(FILE), OUT = path.resolve(OUTA);
if (!fs.existsSync(file)) { console.error('import-run: no such file ' + file); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
function inside(p, dir) { var r = path.relative(dir, p); return !!r && r.indexOf('..') !== 0 && !path.isAbsolute(r); }
var ROOT = arg('root', null) ? path.resolve(arg('root')) : (inside(OUT, REPO) ? null : path.join(path.dirname(OUT), '.serve-root'));

var pw;
try { pw = require('playwright'); } catch (e) { pw = require(process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright'); }

var t0 = Date.now(), log = [], checks = [];
function el() { return ((Date.now() - t0) / 1000).toFixed(1) + 's'; }
function say(s) { var l = '[' + el() + '] ' + s; console.log(l); log.push(l); }
function check(name, ok, detail) { checks.push({ name: name, ok: !!ok, detail: detail }); say((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); }

// a shadow of the repository: every top-level entry a symbolic link, except tools/, whose files are links and whose out/
// is a real folder. local/ is never linked (rule 7 of the Studio Crew brief).
function shadow(dir) {
  fs.mkdirSync(path.join(dir, 'tools', 'out'), { recursive: true });
  fs.readdirSync(REPO).forEach(function (n) {
    if (n === 'tools' || n === '.git' || n === 'local' || n === 'node_modules') return;
    var d = path.join(dir, n);
    try { fs.lstatSync(d); } catch (e) { fs.symlinkSync(path.join(REPO, n), d); }
  });
  fs.readdirSync(path.join(REPO, 'tools')).forEach(function (n) {
    if (n === 'out') return;
    var d = path.join(dir, 'tools', n);
    try { fs.lstatSync(d); } catch (e) { fs.symlinkSync(path.join(REPO, 'tools', n), d); }
  });
}
function freePort() {
  return new Promise(function (resolve) { var s = net.createServer(); s.listen(0, '127.0.0.1', function () { var p = s.address().port; s.close(function () { resolve(p); }); }); });
}
function stemFiles(dir) {
  var out = [];
  fs.readdirSync(dir).sort().forEach(function (n) {
    if (!/\.(wav|wave|mp3|flac|ogg|aif|aiff|m4a)$/i.test(n) || /residual/i.test(n)) return;
    if (/drums|bass|other|vocals/i.test(n)) out.push(path.join(dir, n));
  });
  return out;
}
// give a file chooser its files. The import page runs in a Chromium this tool started on this machine, but Playwright,
// attached over CDP, treats it as remote and copies each file through its protocol: it refuses more than 50 MB in one
// call ("Cannot transfer files larger than 50Mb to a browser not co-located with the server"), and a 31 MB file timed out
// at 30 s (D1, 10 December). So the paths are handed to Chromium itself (CDP DOM.setFileInputFiles, as Playwright does for
// a local browser); setFiles is the fallback only under that limit (D1, lent by the coordinator, 10 December).
var TRANSFER_LIMIT = 50 * 1024 * 1024;
async function giveFiles(page, chooser, files) {
  files = [].concat(files);
  var total = files.reduce(function (a, f) { return a + fs.statSync(f).size; }, 0), why = null;
  try {
    var cdp = await page.context().newCDPSession(page);
    // the chooser's element lives in Playwright's own script world; the DOM is shared, so it is marked (and put in the
    // page for the moment if the app made it detached) and found again from the page's world
    var inp = chooser.element();
    var added = await inp.evaluate(function (el) { el.setAttribute('data-import-run', '1'); if (el.isConnected) return false; el.style.display = 'none'; document.body.appendChild(el); return true; });
    var r = await cdp.send('Runtime.evaluate', { expression: 'document.querySelector("input[data-import-run]")' });
    if (!r.result || !r.result.objectId) throw new Error('the file input was not found in the page');
    await cdp.send('DOM.setFileInputFiles', { files: files, objectId: r.result.objectId });
    await inp.evaluate(function (el, added) { el.removeAttribute('data-import-run'); if (added) el.remove(); }, added);
    await cdp.detach().catch(function () {});
    return 'paths';
  } catch (e) { why = (e && e.message) || String(e); }
  if (total > TRANSFER_LIMIT) throw new Error('the file(s) total ' + (total / 1048576).toFixed(1) + ' MB, over Playwright\'s 50 MB limit for one transfer, and handing Chromium their paths failed (' + why + ')');
  await chooser.setFiles(files, { timeout: 300000 });
  return 'transfer (by path failed: ' + why + ')';
}
function round(x, d) { var k = Math.pow(10, d == null ? 3 : d); return typeof x === 'number' && isFinite(x) ? Math.round(x * k) / k : x; }

(async function main() {
  var port = Number(arg('port', 0)) || await freePort();
  var serveJs = path.join(REPO, 'tools', 'serve.js'), nodeArgs = [];
  if (ROOT) { shadow(ROOT); serveJs = path.join(ROOT, 'tools', 'serve.js'); nodeArgs = ['--preserve-symlinks', '--preserve-symlinks-main']; }
  var env = Object.assign({}, process.env);
  if (STEMS) env.RECUT_PYTHON = path.join(OUT, 'no-separator', 'python');   // no separator: the dialog offers the drop zone
  else if (!env.RECUT_PYTHON) { var vp = path.join(require('os').homedir(), '.recut', 'venv', 'bin', 'python'); if (fs.existsSync(vp)) env.RECUT_PYTHON = vp; }
  var srv = cp.spawn(process.execPath, nodeArgs.concat([serveJs, String(port)]), { env: env, cwd: ROOT || REPO });
  var srvOut = '';
  process.on('exit', function () { try { srv.kill(); } catch (e) {} try { if (chrome) chrome.kill(); } catch (e) {} });
  srv.stdout.on('data', function (c) { srvOut += c; }); srv.stderr.on('data', function (c) { srvOut += c; });
  await new Promise(function (r) { var iv = setInterval(function () { if (/Stem separation:/.test(srvOut) || srv.exitCode != null) { clearInterval(iv); r(); } }, 200); setTimeout(function () { clearInterval(iv); r(); }, 60000); });
  say('server (' + (ROOT ? 'shadow root ' + ROOT : 'repository') + '): ' + srvOut.trim().split('\n').join(' | '));
  var report = { tool: 'tools/import-run.js', file: file, fileBytes: fs.statSync(file).size, mode: MODE, stemsDir: STEMS ? path.resolve(STEMS) : null, place: PLACE, root: ROOT || REPO,
                 started: new Date().toISOString(), timings: {}, stages: {}, errors: [], warnings: [] };
  var browser = await pw.chromium.launch();
  var exitCode = 0, saved = null, errors = report.errors, chrome = null;
  function watch(page, tag) {
    page.on('pageerror', function (e) { errors.push(tag + ' pageerror: ' + String(e && e.message || e)); });
    page.on('console', function (m) { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text() + ' @ ' + ((m.location() || {}).url || '?')); else if (m.type() === 'warning' && report.warnings.length < 80) report.warnings.push(tag + ': ' + m.text()); });
    page.on('response', function (r) { if (r.status() >= 400) errors.push(tag + ' http ' + r.status() + ' ' + r.url()); });
  }
  async function startApp(page) {
    await page.goto('http://localhost:' + port + '/app/', { waitUntil: 'load' });
    await page.click('#start-audio');
    await page.waitForFunction(function () { return document.getElementById('start-overlay').hidden === true; }, null, { timeout: 60000 });
  }
  async function meters(page, seconds) {
    await page.evaluate(function () { RecutApp.host.transport.play(); });
    var lv = {}, n = Math.max(1, Math.round(seconds * 5));
    for (var k = 0; k < n; k++) {
      await page.waitForTimeout(200);
      var m = await page.evaluate(function () { var h = RecutApp.host, o = {}; h.document().tracks.forEach(function (t) { o[t.name] = h.meter('track:' + t.name).level; }); o.master = h.meter('master').level; return o; });
      for (var x in m) if (typeof m[x] === 'number') lv[x] = Math.max(lv[x] || 0, m[x]);
    }
    await page.evaluate(function () { RecutApp.host.transport.stop(); });
    for (var y in lv) lv[y] = round(lv[y], 4);
    return lv;
  }
  // what the document holds, track by track, and what each instrument track read
  function stateOf() {
    var h = RecutApp.host, d = h.document(), an = h.analysis ? h.analysis() : null, STEPS = 16;
    function vsum(t) {
      var vs = t.variants || {}, out = {};
      Object.keys(vs).forEach(function (k) {
        var v = vs[k], cells = (v && v.cells) || [], bars = (v && v.bars) || Math.ceil(cells.length / STEPS), hits = 0, notes = [], lens = 0, slides = 0, acc = 0;
        cells.forEach(function (c) { if (!c) return; hits++; if (typeof c.note === 'number') { notes.push(c.note); lens += c.len || 1; } if (c.slide) slides++; if (c.acc) acc++; });
        out[k] = { bars: bars, hits: hits, perBar: bars ? Math.round(hits / bars * 100) / 100 : null, notes: notes.length, lo: notes.length ? Math.min.apply(null, notes) : null, hi: notes.length ? Math.max.apply(null, notes) : null,
                   distinct: notes.filter(function (x, i, a) { return a.indexOf(x) === i; }).length, meanLen: notes.length ? Math.round(lens / notes.length * 100) / 100 : null, slides: slides, accents: acc };
      });
      return out;
    }
    return {
      name: d.name, bpm: h.bpm(), swing: h.swing ? h.swing() : d.swing, totalBars: h.totalBars(), sections: h.sections().map(function (s) { return { name: s.name, start: s.start, bars: s.bars }; }),
      tracks: d.tracks.map(function (t) { return { name: t.name, type: t.type || null, inst: t.inst, kind: t.kind || null, muted: !!t.mute, clips: (t.clips || []).map(function (c) { return { audio: c.audio, bar: c.bar, offset: c.offset, length: c.length }; }), variants: vsum(t), analysis: t.analysis ? { element: t.analysis.element, stem: t.analysis.stem, band: t.analysis.band, recreation: t.analysis.recreation, pattern: t.analysis.pattern, unverified: t.analysis.unverified } : null }; }),
      audio: h.audio().map(function (a) { var b = h.buffer(a.id); return { id: a.id, name: a.name, src: a.src, missing: !!a.missing, duration: b ? b.duration : a.duration, sampleRate: b ? b.sampleRate : null }; }),
      reference: h.reference ? h.reference() : null, master: d.master,
      analysis: an ? { bpm: an.bpm, source: an.source, separator: an.separator ? { model: an.separator.model, stems: an.separator.stems, residual: an.separator.residual, error: an.separator.error, service: an.separator.service } : null,
                       elements: (an.elements || []).map(function (e) { return { id: e.id, stem: e.stem, role: e.role, band: e.band, track: e.track, recreation: e.recreation ? { type: e.recreation.type, confidence: e.recreation.confidence } : null, excerpt: e.excerpt }; }),
                       stems: an.stems, extra: an.extra || null, section: an.section, levels: an.levels || null, levelSeconds: an.levelSeconds == null ? null : an.levelSeconds, levelTrim: an.levelTrim || null,
                       sectionRead: an.sectionRead || null, unverified: an.unverified } : null
    };
  }
  try {
    // ---------------------------------------------------------------- 1. the import
    // The import page runs in a Chromium of this tool's own, driven over CDP. Playwright's driver is sent every request's
    // body inside its protocol messages, and the float WAV the app uploads for separation (a 390 s file is 138 MB) is more
    // than the driver can turn into one string (ERR_STRING_TOO_LONG, measured on 10 December): so the driver detaches
    // while the page uploads, and attaches again once the server has stored the uploads. Nothing in the page changes.
    var cdpPort = await freePort(), udir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'import-run-'));
    chrome = cp.spawn(pw.chromium.executablePath(), ['--headless=new', '--no-sandbox', '--remote-debugging-port=' + cdpPort, '--user-data-dir=' + udir,
      '--autoplay-policy=no-user-gesture-required', '--window-size=1440,900', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
    var attach = async function () {
      for (var tries = 0; tries < 120; tries++) {
        try {
          var b = await pw.chromium.connectOverCDP('http://127.0.0.1:' + cdpPort);
          var c = b.contexts()[0], pgs = c.pages(), pg = pgs.filter(function (q) { return /\/app\//.test(q.url()); })[0] || pgs[0] || await c.newPage();
          await pg.setViewportSize({ width: 1440, height: 900 });
          watch(pg, 'import');
          return { b: b, c: c, page: pg };
        } catch (e) { await new Promise(function (r) { setTimeout(r, 500); }); }
      }
      throw new Error('could not attach to the import browser over CDP');
    };
    var A = await attach(), page = A.page;
    await startApp(page);
    say('app started; audio context ' + await page.evaluate(function () { try { var c = RecutApp.host.context(); return c.state + ' ' + c.sampleRate + ' Hz'; } catch (e) { return '?'; } }));
    var both = await Promise.all([page.waitForEvent('filechooser'), page.click('button:text-is("Import…")')]);
    report.fileGiven = await giveFiles(page, both[0], file);
    await page.waitForSelector('.iv-dlg', { timeout: 30000 });
    var label = MODE === 'mix' ? (STEMS ? 'Skip: analyse the mix' : 'Analyse the mix') : (STEMS ? 'Use these stems' : 'Separate into stems');
    if (MODE === 'mix' && !STEMS) {
      // without a separator the mix button is "Skip: analyse the mix"
      await page.waitForSelector('.iv-dlg button:text-is("Analyse the mix"), .iv-dlg button:text-is("Skip: analyse the mix")', { timeout: 60000 });
      if (await page.$('.iv-dlg button:text-is("Skip: analyse the mix")')) label = 'Skip: analyse the mix';
    }
    var list = [];
    if (STEMS) {
      list = stemFiles(path.resolve(STEMS));
      if (!list.length) throw new Error('no stem files (names with drums, bass, other or vocals) in ' + STEMS);
      await page.waitForSelector('.iv-dlg button:text-is("Pick stem files…")', { timeout: 60000 });
      var pick = await Promise.all([page.waitForEvent('filechooser'), page.click('.iv-dlg button:text-is("Pick stem files…")')]);
      report.stemsGivenBy = await giveFiles(page, pick[0], list);
      await page.waitForFunction(function (n) { return document.querySelectorAll('.iv-stemrow').length === n; }, list.length, { timeout: 30000 });
      report.stemsGiven = await page.evaluate(function () { return Array.from(document.querySelectorAll('.iv-stemrow')).map(function (r) { return { file: r.querySelector('.iv-stemname').textContent, role: r.querySelector('select').value }; }); });
      say('stems given: ' + JSON.stringify(report.stemsGiven));
    }
    if (PLACE === 'both') await page.check('#iv-place-both');
    if (PLACE === 'both' && LEVELS) await page.check('#iv-match-levels');
    await page.waitForSelector('.iv-dlg button:text-is("' + label + '")', { timeout: 60000 });
    report.dialogLine = await page.evaluate(function () { var e = document.querySelector('.iv-sepstate'); return e ? e.textContent : null; });
    say('dialog: ' + report.dialogLine);
    await page.screenshot({ path: path.join(OUT, '1-dialog.png') });
    var upDir = path.join(ROOT || REPO, 'tools', 'out', 'separation', 'uploads');
    var upBefore = {}; try { fs.readdirSync(upDir).forEach(function (d) { upBefore[d] = true; }); } catch (e) {}
    // what is in --out before the import: a project file saved again under the same name (a second run into the same
    // folder) is told by its modification time, not by its name (D1, 10 December: such a run waited for ever)
    var projBefore = {}; fs.readdirSync(OUT).forEach(function (n) { try { projBefore[n] = fs.statSync(path.join(OUT, n)).mtimeMs; } catch (e) { projBefore[n] = Infinity; } });
    // uploads the page makes: the file (sent to the separator, or kept as the reference's copy) and each supplied stem
    var wantUploads = 1 + list.length;
    var tStart = Date.now();
    await page.click('.iv-dlg button:text-is("' + label + '")');
    say('pressed "' + label + '"; detaching until ' + wantUploads + ' upload(s) are stored');
    await A.b.close();                                      // disconnects; the page and its work go on
    var lastSizes = '', stableSince = Date.now(), upDeadline = Date.now() + 60 * 60000;
    for (;;) {
      await new Promise(function (r) { setTimeout(r, 2000); });
      var ups = []; try { fs.readdirSync(upDir).forEach(function (d) { if (!upBefore[d]) fs.readdirSync(path.join(upDir, d)).forEach(function (n) { ups.push(path.join(upDir, d, n)); }); }); } catch (e) {}
      var sizes = ups.map(function (f) { try { return fs.statSync(f).size; } catch (e) { return -1; } }).join(',');
      if (sizes !== lastSizes) { lastSizes = sizes; stableSince = Date.now(); }
      if (ups.length >= wantUploads && Date.now() - stableSince > 6000) break;
      if (Date.now() > upDeadline) throw new Error('the uploads did not arrive at the server within an hour (' + ups.length + ' of ' + wantUploads + ')');
    }
    report.timings.uploadSeconds = round((Date.now() - tStart) / 1000, 1);
    say('uploads stored (' + lastSizes + ' bytes) after ' + report.timings.uploadSeconds + ' s; attaching again');
    A = await attach(); page = A.page;
    var cdp = await A.b.newBrowserCDPSession();
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT, eventsEnabled: true });
    var lastNote = '', shot = false, stages = report.stages, failText = null, deadline = tStart + TIMEOUT;
    for (;;) {
      var n = await page.evaluate(function () {
        return { li: Array.from(document.querySelectorAll('.iv-stages li')).map(function (li) { return [li.getAttribute('data-state'), (li.querySelector('.iv-snote') || {}).textContent]; }), status: (document.querySelector('.iv-runstatus') || {}).textContent || '',
                 err: !!document.querySelector('.iv-runstatus.iv-err'), modal: !!document.querySelector('.iv-modal') };
      }).catch(function () { return null; });
      if (n) {
        var ids = ['decode', 'separate', 'tempo', 'analyse', 'build', 'save'], sec = (Date.now() - tStart) / 1000;
        n.li.forEach(function (x, i) {
          var id = ids[i], s = stages[id] || (stages[id] = {});
          if (x[0] === 'run' && s.run == null) s.run = round(sec, 1);
          if ((x[0] === 'done' || x[0] === 'skip') && s.done == null) s.done = round(sec, 1);
          s.state = x[0]; s.note = x[1];
        });
        var txt = n.li.map(function (x) { return x[0] + ':' + x[1]; }).join(' | ') + (n.status ? ' || ' + n.status : '');
        // a percentage that changes every second is not worth a line each time: a line when the states change, or each 10 %
        var key = txt.replace(/(\d+)%/g, function (m, p) { return Math.floor(p / 10) * 10 + '%'; });
        if (key !== lastNote) { say('dialog: ' + txt); lastNote = key; }
        if (!shot && n.li.length) { shot = true; await page.screenshot({ path: path.join(OUT, '2-working.png') }).catch(function () {}); }
        if (n.err) { failText = n.status; break; }
      }
      var got = fs.readdirSync(OUT).filter(function (x) { var mt = 0; try { mt = fs.statSync(path.join(OUT, x)).mtimeMs; } catch (e) {} return (projBefore[x] == null || mt > projBefore[x]) && /\.json$/.test(x) && !/\.crdownload$/.test(x) && x !== 'report.json' && x !== 'analysis.json'; });
      if (got.length && n && !n.modal) { saved = path.join(OUT, got[0]); break; }
      if (Date.now() > deadline) throw new Error('the import did not finish within --timeout-min');
      await new Promise(function (r) { setTimeout(r, 3000); });
    }
    if (failText != null) throw new Error('the dialog reported a failure: ' + failText);
    report.timings.importSeconds = round((Date.now() - tStart) / 1000, 1);
    var ctx = { close: function () { return A.b.close(); } };
    say('import finished in ' + report.timings.importSeconds + ' s; saved ' + saved);
    report.projectFile = saved;
    check('the import completes through the dialog and saves a project', true, report.timings.importSeconds + ' s');
    await page.waitForTimeout(1500);
    var st = await page.evaluate(stateOf);
    report.imported = st;
    fs.writeFileSync(path.join(OUT, 'analysis.json'), JSON.stringify(await page.evaluate(function () { return RecutApp.host.analysis ? RecutApp.host.analysis() : null; }), null, 1));
    say('state: ' + st.bpm + ' BPM, ' + st.totalBars + ' bars, offset ' + (st.analysis && st.analysis.bpm ? st.analysis.bpm.offset : '?') + ' s, tracks ' + st.tracks.map(function (t) { return t.name + '(' + (t.type || t.inst) + ')'; }).join(', '));
    var audioLanes = st.tracks.filter(function (t) { return t.type === 'audio'; }).map(function (t) { return t.name; });
    if (MODE === 'stems') {
      var stemLanes = audioLanes.filter(function (n) { return /^stem_/.test(n); }).sort();
      check('a stem lane per stem', STEMS ? stemLanes.length === report.stemsGiven.length : JSON.stringify(stemLanes) === JSON.stringify(['stem_bass', 'stem_drums', 'stem_other', 'stem_vocals']), stemLanes);
      if (!STEMS) {
        check('a residual lane', audioLanes.indexOf('residual') >= 0, audioLanes);
        check('the separator reported four stems and no error', !!(st.analysis && st.analysis.separator && (st.analysis.separator.stems || []).length === 4 && !st.analysis.separator.error), st.analysis && st.analysis.separator);
      }
    } else check('one mix lane', audioLanes.length === 1 && audioLanes[0] === 'mix', audioLanes);
    if (PLACE === 'both') check('instrument tracks built from the analysis', st.tracks.some(function (t) { return t.type !== 'audio' && t.analysis; }), st.tracks.filter(function (t) { return t.analysis; }).length);
    check('no audio missing after the import', st.audio.every(function (a) { return !a.missing; }), st.audio.filter(function (a) { return a.missing; }).map(function (a) { return a.name; }));
    var rep = await page.$('button:text-is("Close")');
    if (rep) { await rep.click(); await page.waitForTimeout(500); }
    await page.screenshot({ path: path.join(OUT, '3-timeline.png') });
    report.meters = await meters(page, PLAY);
    await page.screenshot({ path: path.join(OUT, '4-playing.png') });
    say('meters, peak over ' + PLAY + ' s: ' + JSON.stringify(report.meters));
    // a stem can be near silent in the first seconds (no bass in an intro), so the check is the master and at least one
    // lane; the lanes under 0.01 are listed in the report, not failed
    report.quietLanes = audioLanes.filter(function (n) { return !(report.meters[n] > 0.01); });
    check('the master and at least one audio lane move on playback (peak > 0.01)', audioLanes.some(function (n) { return report.meters[n] > 0.01; }) && report.meters.master > 0.01,
          audioLanes.map(function (n) { return n + ' ' + report.meters[n]; }).join(', ') + ', master ' + report.meters.master + (report.quietLanes.length ? '; quiet: ' + report.quietLanes.join(', ') : ''));
    var txt = fs.readFileSync(saved, 'utf8'), pj = JSON.parse(txt);
    var savedTracks = ((pj.song && pj.song.tracks) || []).map(function (t) { return t.name; });
    report.saved = { bytes: txt.length, app: pj.app, format: pj.format, tracks: savedTracks, audio: Object.keys((pj.song && pj.song.audio) || {}).map(function (k) { return { id: k, src: pj.song.audio[k].src }; }) };
    check('the saved project lists every track', savedTracks.length === st.tracks.length, savedTracks);
    check('every saved audio entry points at this server', report.saved.audio.length > 0 && report.saved.audio.every(function (a) { return /^\/[^/]/.test(String(a.src)); }), report.saved.audio.map(function (a) { return a.src; }));
    await ctx.close();

    // ---------------------------------------------------------------- 2. reopen the saved file in a fresh page
    var ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    var p2 = await ctx2.newPage();
    watch(p2, 'reopen');
    await startApp(p2);
    var tOpen = Date.now();
    var ch2 = await Promise.all([p2.waitForEvent('filechooser'), p2.click('button:text-is("Open")')]);
    await ch2[0].setFiles(saved);
    await p2.waitForFunction(function (n) { return RecutApp.host.document().tracks.length === n; }, st.tracks.length, { timeout: 300000 });
    await p2.evaluate(function () { return RecutApp.host.audioReady(); });
    report.timings.reopenSeconds = round((Date.now() - tOpen) / 1000, 1);
    await p2.waitForTimeout(1000);
    var st2 = await p2.evaluate(stateOf);
    report.reopened = { bpm: st2.bpm, totalBars: st2.totalBars, sections: st2.sections, tracks: st2.tracks.map(function (t) { return t.name; }), audio: st2.audio };
    await p2.screenshot({ path: path.join(OUT, '5-reopened.png') });
    check('reopened: the same tracks, tempo and bars', JSON.stringify(report.reopened.tracks) === JSON.stringify(st.tracks.map(function (t) { return t.name; })) && Math.abs(st2.bpm - st.bpm) < 0.01 && st2.totalBars === st.totalBars, { tracks: report.reopened.tracks.length, bpm: st2.bpm, bars: st2.totalBars });
    check('reopened: every audio file loaded', st2.audio.length === st.audio.length && st2.audio.every(function (a) { return !a.missing && a.duration > 0; }), st2.audio.map(function (a) { return a.name + ' ' + (a.missing ? 'MISSING' : round(a.duration, 2) + ' s'); }));
    report.reopenedMeters = await meters(p2, PLAY);
    say('reopened meters: ' + JSON.stringify(report.reopenedMeters));
    check('reopened: the master moves on playback', report.reopenedMeters.master > 0.01, report.reopenedMeters.master);

    // ---------------------------------------------------------------- 2b. ruling 17: each built track against its own audio
    // The import matched each instrument track's loudness to its stem (or band) over 8 bars and wrote the figures into
    // analysis.levels. Here, in the reopened project, each of those tracks is exported alone over the same bars and its
    // loudness (host.exportAudio's own figure) is held against the stem's: within 1 LU, after the common trim the import
    // says it applied (analysis.levelTrim), unless the match was clamped. Skipped with --no-levels.
    var LV = st.analysis && st.analysis.levels, trimDb = st.analysis && st.analysis.levelTrim ? (typeof st.analysis.levelTrim.totalDb === 'number' ? st.analysis.levelTrim.totalDb : (st.analysis.levelTrim.db || 0)) : 0;
    if (PLACE === 'both') check(LEVELS ? 'level match: asked for with --levels, it ran and left a row per built track' : 'level match: not asked for, so the import ran none', LEVELS ? !!(LV && LV.length) : !(LV && LV.length) && !(st.analysis && st.analysis.levelTrim), LEVELS ? (LV || []).length : 'no analysis.levels');
    if (LV && LV.length && process.argv.indexOf('--no-levels') < 0) {
      report.levels = { seconds: st.analysis.levelSeconds, trim: st.analysis.levelTrim || null, tracks: [] };
      say('level match at import: ' + st.analysis.levelSeconds + ' s for ' + LV.length + ' track(s)' + (trimDb ? ', every track ' + trimDb + ' dB (balance ' + (st.analysis.levelTrim.balanceDb || 0) + ', peak ' + (st.analysis.levelTrim.db || 0) + ')' : ''));
      for (var li = 0; li < LV.length; li++) {
        var rec = LV[li];
        if (rec.silent || rec.from == null) { report.levels.tracks.push(rec); say('level of ' + rec.track + ': not matched (' + rec.silent + ')'); continue; }
        var solo = await p2.evaluate(function (a) {
          var h = RecutApp.host, names = h.document().tracks.map(function (t) { return t.name; }), was = {}, saved = {};
          h.document().tracks.forEach(function (t) { was[t.name] = !!h.getParam(t.name + '.mute'); if (t.muted === true) saved[t.name] = true; });
          function putBack() {
            names.forEach(function (n) { if (!!h.getParam(n + '.mute') !== was[n]) h.mute(n, was[n]); });
            var ed = h.editor(), lost = names.filter(function (n) { var t = ed.track(n); return saved[n] && t && t.muted !== true; });
            if (lost.length) { ed.group(function () { lost.forEach(function (n) { ed.setMuted(n, true); }); }); h.commit(); }
          }
          names.forEach(function (n) { h.mute(n, n !== a.track); });
          return h.exportAudio({ scope: { from: a.from, to: a.to }, what: 'mix', tailSeconds: 0 }).then(function (files) { var f = files[0]; putBack(); return { lufs: f.lufs, peakDb: f.peakDb, clipped: f.clipped }; }, function (e) { putBack(); throw e; });
        }, { track: rec.track, from: rec.from, to: rec.to });
        var row = { track: rec.track, bars: [rec.from, rec.to], gain: rec.gain, gainDb: rec.gainDb, stemLufs: rec.stemLufs, before: rec.trackLufs, afterAtImport: rec.after, clamped: rec.clamped == null ? null : rec.clamped, under: rec.under == null ? null : rec.under,
                    reopenedLufs: round(solo.lufs, 2), reopenedPeakDb: solo.peakDb, miss: typeof solo.lufs === 'number' && isFinite(solo.lufs) ? round(solo.lufs - (rec.stemLufs + trimDb), 2) : null };
        report.levels.tracks.push(row);
        check('level of ' + rec.track + ': alone over bars ' + (rec.from + 1) + '-' + rec.to + ' it reads what the import says (within 0.5 LU)' + (rec.clamped != null ? ', which the import names as ' + rec.under + ' LU under its place' : ', within 1 LU of its own audio' + (trimDb ? ' less what every track came down by' : '')),
              typeof solo.lufs === 'number' && Math.abs(solo.lufs - rec.after) <= 0.5 && (rec.clamped != null || (row.miss != null && Math.abs(row.miss) <= 1)), row);
      }
    }

    // ---------------------------------------------------------------- 3. export a span three ways
    if (EXPORT) {
      var ab = EXPORT.split(':').map(Number);
      report.exports = [];
      var lanes = st.tracks.filter(function (t) { return t.type === 'audio'; }).map(function (t) { return t.name; });
      var insts = st.tracks.filter(function (t) { return t.type !== 'audio'; }).map(function (t) { return t.name; });
      // 'all' is the song as it plays: no mute is touched, so instrument tracks saved muted beside the stems (ruling 11)
      // stay muted. The other two mute one side and unmute the other; unmuting a saved-muted track clears its saved mute
      // (host.mute), so the session mutes and the saved mutes are put back after each export (D1, 10 December)
      var plans = [['all', null], ['audio', insts], ['instruments', lanes]];
      report.savedMuted = await p2.evaluate(function () { return RecutApp.host.document().tracks.filter(function (t) { return t.muted === true; }).map(function (t) { return t.name; }); });
      for (var pi = 0; pi < plans.length; pi++) {
        var tag = plans[pi][0], mute = plans[pi][1];
        if (tag === 'instruments' && !insts.length) continue;
        var tE = Date.now();
        var info = await p2.evaluate(function (a) {
          var h = RecutApp.host, names = h.document().tracks.map(function (t) { return t.name; }), was = {}, saved = {};
          h.document().tracks.forEach(function (t) { was[t.name] = !!h.getParam(t.name + '.mute'); if (t.muted === true) saved[t.name] = true; });
          function putBack() {
            names.forEach(function (n) { if (!!h.getParam(n + '.mute') !== was[n]) h.mute(n, was[n]); });
            var ed = h.editor(), lost = names.filter(function (n) { var t = ed.track(n); return saved[n] && t && t.muted !== true; });
            if (lost.length) { ed.group(function () { lost.forEach(function (n) { ed.setMuted(n, true); }); }); h.commit(); }
            return lost;
          }
          if (a.mute) names.forEach(function (n) { h.mute(n, a.mute.indexOf(n) >= 0); });
          var heard = names.filter(function (n) { return !h.getParam(n + '.mute'); });
          return h.exportAudio({ scope: { from: a.from, to: a.to }, what: 'mix', tailSeconds: 0 }).then(function (files) {
            var f = files[0], u8 = new Uint8Array(f.bytes);
            window.__s1Export = u8;
            var lost = putBack();
            return { name: f.name, bytes: u8.length, seconds: f.seconds, sampleRate: f.sampleRate, bitDepth: f.bitDepth, peakDb: f.peakDb, lufs: f.lufs, clipped: f.clipped, master: f.master, heard: heard, savedMutesPutBack: lost,
                     savedAfter: h.document().tracks.filter(function (t) { return t.muted === true; }).map(function (t) { return t.name; }) };
          }, function (e) { putBack(); throw e; });
        }, { from: ab[0], to: ab[1], mute: mute });
        var chunks = [], CH = 3 * 1024 * 1024;
        for (var off = 0; off < info.bytes; off += CH) chunks.push(Buffer.from(await p2.evaluate(function (a) { var s = '', u = window.__s1Export.subarray(a.o, a.o + a.n); for (var i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, { o: off, n: CH }), 'base64'));
        var wavPath = path.join(OUT, 'export-' + tag + '-bars' + ab[0] + '-' + ab[1] + '.wav');
        fs.writeFileSync(wavPath, Buffer.concat(chunks));
        info.path = wavPath; info.part = tag; info.muted = mute; info.renderSeconds = round((Date.now() - tE) / 1000, 1);
        report.exports.push(info);
        say('export ' + tag + ': ' + info.seconds.toFixed(2) + ' s, peak ' + info.peakDb + ' dBFS, ' + round(info.lufs, 2) + ' LUFS, ' + info.renderSeconds + ' s wall');
        check('export ' + tag + ' rendered sound', info.peakDb > -60, info.peakDb);
        if (tag === 'instruments' && LV && LV.length) check('export instruments: the built tracks together do not clip (ruling 17)', info.clipped === 0, { clipped: info.clipped, peakDb: info.peakDb });
        if (tag === 'all') check('export all: the tracks saved muted stay muted (the song as it plays)', report.savedMuted.every(function (n) { return info.heard.indexOf(n) < 0; }), { savedMuted: report.savedMuted, heard: info.heard });
        check('export ' + tag + ': the saved mutes are as before afterwards', JSON.stringify(info.savedAfter.slice().sort()) === JSON.stringify(report.savedMuted.slice().sort()), info.savedAfter);
      }
    }
    await ctx2.close();
    check('no page or console errors', errors.length === 0, errors.slice(0, 12));
  } catch (e) {
    say('ERROR ' + (e && e.stack || e));
    exitCode = 2;
  }
  report.timings.totalSeconds = round((Date.now() - t0) / 1000, 1);
  report.checks = checks;
  report.server = srvOut.slice(-6000);
  report.finished = new Date().toISOString();
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  fs.writeFileSync(path.join(OUT, 'log.txt'), log.join('\n') + '\n\nerrors:\n' + errors.join('\n') + '\n\nwarnings:\n' + report.warnings.join('\n') + '\n\nserver:\n' + srvOut);
  await browser.close().catch(function () {});
  if (chrome) chrome.kill();
  srv.kill();
  var fails = checks.filter(function (c) { return !c.ok; }).length;
  console.log((fails || exitCode ? 'FAILED: ' : 'OK: ') + (checks.length - fails) + ' of ' + checks.length + ' checks passed' + (exitCode ? ' (harness error)' : '') + '; report ' + path.join(OUT, 'report.json'));
  process.exit(exitCode || (fails ? 1 : 0));
})();
