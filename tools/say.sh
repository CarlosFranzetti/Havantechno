#!/usr/bin/env bash
# Post one message to the crew's shared channel (a Markdown file every agent reads). Usage:
#   tools/say.sh <from> <to> "<message>"        to: an agent id, "all" or "coordinator"
#   tools/say.sh --read [N]                      print the last N lines (default 60)
# The channel is CHANNEL (default: the newest docs/research/*/transcripts/channel.md). One short append per call, so
# messages from agents writing at the same moment do not interleave.
cd "$(dirname "$0")/.." || exit 2
ch="${CHANNEL:-$(ls -t docs/research/*/transcripts/channel.md 2>/dev/null | head -n 1)}"
[ -n "$ch" ] || { echo "say.sh: no channel file found" >&2; exit 2; }
if [ "$1" = "--read" ]; then tail -n "${2:-60}" "$ch"; exit 0; fi
[ $# -ge 3 ] || { echo "usage: tools/say.sh <from> <to> \"<message>\"" >&2; exit 2; }
from="$1"; to="$2"; shift 2
msg="$(printf '%s' "$*" | tr '\n' ' ')"
printf '\n**%s → %s** · %s (%s UTC)\n%s\n' "$from" "$to" "$(TZ=America/New_York date '+%H:%M %Z')" "$(date -u '+%H:%M')" "$msg" >> "$ch"
