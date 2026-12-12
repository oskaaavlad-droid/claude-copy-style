#!/usr/bin/env bash
# bootstrap.sh — the one command to type in a fresh Arena sandbox:
#
#   bash arena/bootstrap.sh
#
# It prepares everything (packages, Chromium + its libraries, FFmpeg/FFprobe, the Python venv with PyAV and yt-dlp,
# 17 font families, GSAP, the fontconfig for FFmpeg), checks the result, and tells you what to do next.
# Safe to run again: anything already prepared is skipped. About 1 minute, then ~15 s.
set -eu
ARENA=$(cd "$(dirname "$0")" && pwd)
cd "$ARENA"

echo "── Arena edition of copy-video-style ─────────────────────────────"
echo "Checking the basics first (no changes yet)…"
node --version
echo

if [ ! -d node_modules ] || [ ! -d .vendor ]; then
  echo "Preparing the offline toolchain (npm packages, Chromium, FFmpeg, fonts)…"
  node scripts/setup.mjs
else
  echo "Toolchain already prepared; verifying…"
  node scripts/setup.mjs | tail -20
fi

echo
node bin/cs.mjs check
cat <<'TXT'

Next steps
  1. Read arena/README.md (humans) or arena/AGENT.md (agents): the same flow with the exact commands.
  2. Put a reference video in arena/reference-videos/ (or use tests/fixtures/reference-sample.mp4).
  3. node bin/cs.mjs init arena/projects/my-style && cd arena/projects/my-style
     node cs.mjs reference ../../reference-videos/<file>
  4. Run the tutorial once to see what "done" looks like:  bash tests/smoke-test.sh
TXT
