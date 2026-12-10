#!/usr/bin/env node
/* tools/transcribe.js (M1, Import team, Studio Crew): a WAV stem -> patterns, as JSON or a type-1 MIDI file.
 *
 *   node tools/transcribe.js <wav> [--stem drums|bass|chords|all] [--bpm N] [--offset S] [--kit tr909|tr808]
 *                                  [--inst NAME] [--no-fold] [--json [out.json]] [--mid out.mid]
 *
 *   --stem   what the file holds (default all: drums, then a mono line, then chords, all from the same file)
 *   --bpm    the tempo if known (else Analysis.grid reads it); --offset the time of bar 1 in seconds (with --bpm)
 *   --json   print (or write) {grid, tracks, stats}: tracks are SongDoc track definitions (variants {A: {bars, cells}})
 *   --mid    write a type-1 standard MIDI file (drums on channel 10, General MIDI note numbers)
 *   Without --json or --mid, prints a short summary. Exit 0 on success, 1 on an error, 2 on bad arguments.
 *   Uses app/analysis/{dsp,grid,drumsteps,pitch,chords,patterns}.js and app/engine/importer.js, loaded in Node with vm.
 *   What it reads is measured only on the app's own instruments (tools/transcribe-score.js), not on records.
 */
'use strict';
var fs = require('fs');
var io = require('./transcribe-io.js');

function usage(msg) { if (msg) console.error(msg); console.error('usage: node tools/transcribe.js <wav> [--stem drums|bass|chords|all] [--bpm N] [--offset S] [--kit tr909|tr808] [--inst NAME] [--no-fold] [--json [out.json]] [--mid out.mid]'); process.exit(2); }

function main(argv) {
  var o = { stem: 'all', kit: 'tr909' }, i, file = null;
  for (i = 0; i < argv.length; i++) {
    var a = argv[i];
    if (a === '--stem') o.stem = argv[++i];
    else if (a === '--bpm') o.bpm = Number(argv[++i]);
    else if (a === '--offset') o.offset = Number(argv[++i]);
    else if (a === '--kit') o.kit = argv[++i];
    else if (a === '--inst') o.inst = argv[++i];
    else if (a === '--no-fold') o.fold = false;
    else if (a === '--json') { o.json = true; if (argv[i + 1] && !/^--/.test(argv[i + 1])) o.jsonOut = argv[++i]; }
    else if (a === '--mid') { o.mid = argv[++i]; if (!o.mid) usage('--mid needs a file name'); }
    else if (a === '-h' || a === '--help') usage();
    else if (/^--/.test(a)) usage('unknown option ' + a);
    else file = a;
  }
  if (!file) usage('a WAV file is needed');
  if (['drums', 'bass', 'chords', 'all'].indexOf(o.stem) < 0) usage('--stem is drums, bass, chords or all');
  if (o.bpm != null && !(o.bpm >= 40 && o.bpm <= 300)) usage('--bpm is 40 to 300');
  if (['tr909', 'tr808'].indexOf(o.kit) < 0) usage('--kit is tr909 or tr808');

  var L = io.load(), A = L.Analysis;
  if (!A || !A.grid || !L.Importer) throw new Error('the analysis files did not load');
  var w = io.readWav(file), buf = { L: w.L, R: w.R, sr: w.sr };
  var g;
  if (o.bpm && o.offset != null) g = { bpm: o.bpm, offset: o.offset, swing: 0, tempoKnown: true, beatKnown: true, downbeatKnown: true, why: ['tempo and bar 1 given'] };
  else g = A.grid.read(buf, o.bpm ? { bpm: o.bpm } : {});
  var grid = { bpm: g.bpm, offset: Math.round(g.offset * 10000) / 10000, swing: g.swing || 0, tempoKnown: !!g.tempoKnown, beatKnown: !!g.beatKnown, downbeatKnown: !!g.downbeatKnown, why: g.why || [] };
  var tracks = [], stats = {};
  if (o.stem === 'drums' || o.stem === 'all') {
    var d = A.drumSteps.read(buf, g); stats.drums = d.stats;
    A.patterns.drumTracks(d, { kit: o.kit, fold: o.fold }).forEach(function (t) { tracks.push(t); });
  }
  if (o.stem === 'bass' || o.stem === 'all') {
    var n = A.pitch.notes(buf, g); stats.notes = n.stats;
    if (n.notes.length) tracks.push(A.patterns.melodyTrack(n, { inst: o.stem === 'bass' ? (o.inst || 'tb303') : 'tb303', fold: o.fold }));
  }
  if (o.stem === 'chords' || o.stem === 'all') {
    var c = A.chords.read(buf, g); stats.chords = c.stats;
    if (c.chords.length) tracks.push(A.patterns.chordTrack(c, { inst: o.stem === 'chords' ? (o.inst || 'juno') : 'juno', fold: o.fold }));
  }
  if (o.mid) {
    var bytes = A.patterns.toMidi(tracks, { bpm: g.bpm, swing: g.swing || 0, name: require('path').basename(file) });
    fs.writeFileSync(o.mid, Buffer.from(bytes));
  }
  var out = { file: file, grid: grid, tracks: tracks, stats: stats, note: 'measured only on the app\'s own instruments; nobody has listened to the result' };
  if (o.json) {
    var s = JSON.stringify(out, null, 1) + '\n';
    if (o.jsonOut) fs.writeFileSync(o.jsonOut, s); else process.stdout.write(s);
  }
  if (!o.json || o.jsonOut) {
    console.log('grid: ' + grid.bpm + ' BPM, bar 1 at ' + grid.offset + ' s, swing ' + grid.swing + (grid.downbeatKnown ? '' : ' (downbeat not known)') + (grid.beatKnown ? '' : ' (beat not known)'));
    tracks.forEach(function (t) {
      var v = t.variants.A, hits = v.cells.filter(Boolean).length;
      console.log('  ' + t.name + ' (' + t.inst + ', ' + t.kind + '): ' + v.bars + ' bar(s), ' + hits + ' cells' + (t.lead ? ', starts ' + t.lead + ' bar(s) before bar 1' : ''));
    });
    if (o.mid) console.log('wrote ' + o.mid);
  }
}

try { main(process.argv.slice(2)); }
catch (e) { console.error('transcribe: ' + (e && e.message || e)); process.exit(1); }
