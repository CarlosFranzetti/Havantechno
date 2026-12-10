#!/usr/bin/env bash
# One-time set-up for stem separation on this computer (macOS or Linux).
# It makes a Python environment in ~/.recut/venv (outside this folder) and installs what tools/separate.py needs for
# HT-Demucs: numpy, scipy, torch and demucs. About 1 to 3 GB of downloads. Nothing is installed system-wide.
# Afterwards `node tools/serve.js` finds that Python by itself and the import dialog offers "Separate into stems".
# The model itself (about 80 MB) is downloaded by Demucs the first time a file is separated.
# Usage: tools/setup-separation.sh            (uses python3; set PYTHON=/path/to/python to choose another)
set -e
cd "$(dirname "$0")/.."
PY="${PYTHON:-python3}"
if ! command -v "$PY" >/dev/null 2>&1; then
  echo "Python 3 was not found. On a Mac, install it from https://www.python.org/downloads/ (or run: xcode-select --install), then run this again." >&2
  exit 1
fi
"$PY" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' || { echo "Python 3.9 or newer is needed; found: $("$PY" --version 2>&1)" >&2; exit 1; }
DIR="$HOME/.recut/venv"
echo "Making the environment in $DIR with $("$PY" --version 2>&1) ..."
mkdir -p "$HOME/.recut"
"$PY" -m venv "$DIR"
"$DIR/bin/python" -m pip install --upgrade pip
"$DIR/bin/python" -m pip install numpy scipy torch demucs
echo
echo "Self-check:"
"$DIR/bin/python" tools/separate.py --check --model htdemucs
echo
echo "Done. Start the app with:  node tools/serve.js   then open http://localhost:8000/app/"
