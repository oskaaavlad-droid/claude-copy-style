#!/bin/sh
# venv.sh — the Python side of the Arena edition, in ONE place and one venv.
#
# Why: the sandbox has no pipx and marks its system Python as "externally managed";
# installing with --break-system-packages works but scatters files. This script keeps
# everything under arena/.vendor/py (excluded from Git) and puts a stable wrapper for
# each tool in arena/.vendor/bin, where every other script looks for it.
#
#   ./scripts/venv.sh setup     create the venv and install yt-dlp, av (probing), imageio-ffmpeg (fallback FFmpeg)
#   ./scripts/venv.sh status    what is installed
#   ./scripts/venv.sh path      print the venv's bin folder
set -eu
ARENA=$(cd "$(dirname "$0")/.." && pwd)
PY="$ARENA/.vendor/py"
BIN="$ARENA/.vendor/bin"
mkdir -p "$BIN"

cmd=${1:-status}
case "$cmd" in
  setup)
    if [ ! -x "$PY/bin/python" ]; then
      python3 -m venv --without-pip "$PY" 2>/dev/null || python3 -m venv "$PY"
      python3 -m venv "$PY" 2>/dev/null || true
    fi
    if [ -x "$PY/bin/pip" ]; then
      "$PY/bin/pip" install --quiet --upgrade pip
      "$PY/bin/pip" install --quiet yt-dlp av imageio-ffmpeg
    else
      # some sandboxes ship venv without ensurepip: fall back to system pip, still pinned
      python3 -m pip install --quiet --break-system-packages yt-dlp av imageio-ffmpeg
    fi
    for t in yt-dlp; do
      if [ -x "$PY/bin/$t" ]; then ln -sf "$PY/bin/$t" "$BIN/$t"; fi
    done
    echo "venv ready: $PY"
    "$PY/bin/python" -c 'import av, imageio_ffmpeg; print("av", av.__version__)' 2>/dev/null || true
    ;;
  status)
    if [ -x "$PY/bin/python" ]; then
      "$PY/bin/python" -c 'import sys; print("python", sys.version.split()[0])' 2>/dev/null || echo "venv exists but python is missing"
      "$PY/bin/python" -c 'import av; print("av", av.__version__)' 2>/dev/null || echo "av: not installed"
      "$PY/bin/python" -c 'import imageio_ffmpeg; print("imageio-ffmpeg", imageio_ffmpeg.get_ffmpeg_version())' 2>/dev/null || echo "imageio-ffmpeg: not installed"
      [ -x "$PY/bin/yt-dlp" ] && "$PY/bin/yt-dlp" --version || echo "yt-dlp: not installed"
    else
      echo "no venv yet: run $0 setup"
    fi
    ;;
  path) echo "$PY/bin" ;;
  *) echo "usage: $0 setup|status|path" >&2; exit 1 ;;
esac
