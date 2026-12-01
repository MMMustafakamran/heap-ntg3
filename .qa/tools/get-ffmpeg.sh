#!/usr/bin/env bash
# Puts ffmpeg + ffprobe in ~/ffmpeg-static (CI steps add that folder to PATH).
# Sources in order, so no single download site can fail a run:
#   1. ~/ffmpeg-static from the actions cache
#   2. ffmpeg already on the runner
#   3. apt (Ubuntu mirrors)
#   4. BtbN static build on GitHub releases
# apt / runner copies are symlinked: on a fresh runner a cached symlink dangles, fails -x, and the chain runs again.
set -u
D="$HOME/ffmpeg-static"
mkdir -p "$D"
ok() { [ -x "$D/ffmpeg" ] && [ -x "$D/ffprobe" ]; }
link_system() {
  local f p
  f=$(command -v ffmpeg 2>/dev/null) || return 1
  p=$(command -v ffprobe 2>/dev/null) || return 1
  ln -sf "$f" "$D/ffmpeg"; ln -sf "$p" "$D/ffprobe"
}
if ok; then echo "ffmpeg: cache"; exit 0; fi
if link_system && ok; then echo "ffmpeg: runner"; exit 0; fi
if sudo apt-get update -qq >/dev/null 2>&1 && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends ffmpeg >/dev/null 2>&1 \
   && link_system && ok; then
  echo "ffmpeg: apt"; exit 0
fi
T="${RUNNER_TEMP:-/tmp}/ffmpeg-btbn"
rm -rf "$T"; mkdir -p "$T"
if curl -fsSL --retry 5 --retry-all-errors --connect-timeout 20 -o "$T/ff.tar.xz" \
     https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linux64-gpl.tar.xz \
   && tar -xJf "$T/ff.tar.xz" -C "$T" --strip-components=1; then
  rm -f "$D/ffmpeg" "$D/ffprobe"
  cp "$T/bin/ffmpeg" "$T/bin/ffprobe" "$D/" && chmod +x "$D/ffmpeg" "$D/ffprobe"
  if ok; then echo "ffmpeg: BtbN"; exit 0; fi
fi
echo "::error::ffmpeg/ffprobe unavailable (cache, runner, apt and BtbN all failed)"
exit 1
