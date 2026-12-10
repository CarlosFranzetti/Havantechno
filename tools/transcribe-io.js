/* tools/transcribe-io.js (M1, Studio Crew): Node helpers shared by tools/transcribe.js, -score.js and -check.js.
 *   readWav(path) -> {L, R, sr}   (16-bit PCM, 24-bit PCM, 32-bit float; mono or stereo; other chunks skipped)
 *   load() -> the globals: Analysis (dsp plus the transcription files) and Importer, loaded into this Node context
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var REPO = path.resolve(__dirname, '..');

function readWav(p) {
  var b = fs.readFileSync(p), o = 12, fmt = null, data = null;
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error(p + ': not a RIFF WAVE file');
  while (o + 8 <= b.length) {
    var id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4);
    if (id === 'fmt ') fmt = { tag: b.readUInt16LE(o + 8), ch: b.readUInt16LE(o + 10), sr: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) };
    else if (id === 'data') { data = b.subarray(o + 8, Math.min(b.length, o + 8 + n)); break; }
    o += 8 + n + (n & 1);
  }
  if (!fmt || !data) throw new Error(p + ': no fmt or data chunk');
  var tag = fmt.tag === 0xFFFE ? (fmt.bits === 32 && fmt.float !== false ? 3 : 1) : fmt.tag;   // extensible: guess from bits
  var bps = fmt.bits / 8, frames = Math.floor(data.length / (bps * fmt.ch)), L = new Float32Array(frames), R = fmt.ch > 1 ? new Float32Array(frames) : null, i, c;
  function rd(off) {
    if (fmt.bits === 16) return data.readInt16LE(off) / 32768;
    if (fmt.bits === 24) { var v = data[off] | (data[off + 1] << 8) | (data[off + 2] << 16); if (v & 0x800000) v -= 0x1000000; return v / 8388608; }
    if (fmt.bits === 32) return tag === 3 ? data.readFloatLE(off) : data.readInt32LE(off) / 2147483648;
    if (fmt.bits === 8) return (data[off] - 128) / 128;
    throw new Error(p + ': ' + fmt.bits + '-bit audio is not read');
  }
  for (i = 0; i < frames; i++) {
    var base = i * bps * fmt.ch;
    L[i] = rd(base);
    if (R) { R[i] = rd(base + bps); for (c = 2; c < fmt.ch; c++) { /* extra channels ignored */ } }
  }
  return { L: L, R: R, sr: fmt.sr };
}

var FILES = ['app/analysis/dsp.js', 'app/analysis/grid.js', 'app/analysis/drumsteps.js', 'app/analysis/pitch.js', 'app/analysis/chords.js', 'app/analysis/patterns.js', 'app/analysis/sections.js', 'app/engine/importer.js'];
var loaded = false;
function load() {
  if (!loaded) {
    FILES.forEach(function (f) { var p = path.join(REPO, f); if (fs.existsSync(p)) vm.runInThisContext(fs.readFileSync(p, 'utf8'), { filename: f }); });
    loaded = true;
  }
  return { Analysis: globalThis.Analysis, Importer: globalThis.Importer };
}

module.exports = { readWav: readWav, load: load, REPO: REPO };
