#!/usr/bin/env node
/* PostToolUse hook (Edit|Write): syntax-check an edited .js file with `node --check`. The repository has no linter or
 * build step, so this is the only automatic check. A syntax error is handed back to Claude; anything else is silent. */
'use strict';
var fs = require('fs'), cp = require('child_process');
var input = '';
process.stdin.on('data', function (c) { input += c; });
process.stdin.on('end', function () {
  var file = '';
  try { var j = JSON.parse(input); file = (j.tool_input && j.tool_input.file_path) || (j.tool_response && j.tool_response.filePath) || ''; } catch (e) { process.exit(0); }
  if (!/\.js$/.test(file) || !fs.existsSync(file)) process.exit(0);
  var r = cp.spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (r.status === 0) process.exit(0);
  process.stdout.write(JSON.stringify({ decision: 'block', reason: 'node --check failed for ' + file + ':\n' + String(r.stderr || '').split('\n').slice(0, 8).join('\n') }));
  process.exit(0);
});
