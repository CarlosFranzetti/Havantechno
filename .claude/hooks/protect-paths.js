#!/usr/bin/env node
/* PreToolUse hook (Edit|Write): refuse edits to paths this project keeps as they are.
 *   app/assets/tr909-robroy/      the Rob Roy sample set: its terms forbid changing, adding or deleting files
 *   local/                        the owner's ROM images and sample pack: never committed, never touched by tools
 *   olde Havantechno dub studio/  the archived first studio: frozen
 * It covers the Edit and Write tools only; a shell command is not seen by this hook. */
'use strict';
var path = require('path');
var ROOT = path.resolve(__dirname, '..', '..');
var KEEP = [['app/assets/tr909-robroy', 'the Rob Roy sample set must not be changed (its own terms)'],
            ['local', 'local/ holds the owner\'s ROM images and samples and is never edited by tools'],
            ['olde Havantechno dub studio', 'the archived studio is frozen (CLAUDE.md)']];
var input = '';
process.stdin.on('data', function (c) { input += c; });
process.stdin.on('end', function () {
  var file = '';
  try { var j = JSON.parse(input); file = (j.tool_input && j.tool_input.file_path) || ''; } catch (e) { process.exit(0); }
  if (!file) process.exit(0);
  var rel = path.relative(ROOT, path.resolve(ROOT, file));
  if (!rel || rel.indexOf('..') === 0 || path.isAbsolute(rel)) process.exit(0);
  rel = rel.split(path.sep).join('/');
  for (var i = 0; i < KEEP.length; i++) {
    if (rel === KEEP[i][0] || rel.indexOf(KEEP[i][0] + '/') === 0) {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'Refused by .claude/hooks/protect-paths.js: ' + KEEP[i][1] + '.' } }));
      process.exit(0);
    }
  }
  process.exit(0);
});
