#!/bin/sh
# 用法（在專案根目錄）：sh docs/reviews/2026-10-20/sims/onset/run.sh tempest [abyssal ...]
# 需要 ffmpeg、python3＋numpy。中間檔寫到 $TMPDIR（預設 /tmp）。
set -e
HERE=$(cd "$(dirname "$0")" && pwd); OUT=${TMPDIR:-/tmp}/ba-onset; mkdir -p "$OUT"
for id in "$@"; do
  node "$HERE/dump.js" "$id" > "$OUT/$id.json"
  ffmpeg -v error -y -i "assets/music/$id.mp3" -ac 1 -ar 22050 -f s16le "$OUT/$id.raw"
done
cd "$OUT" && python3 -I "$HERE/analyze.py" "$@"
