#!/bin/bash
# Run after dropping new art in docs/art (Mac only, uses the built-in sips tool):
#   bash shrink-art.sh
# - pets: full image max 640px, plus a 240px thumbnail in docs/art/pets/sm/ for the grids
# - eggs: max 400px
# Transparency is kept. Safe to run again; already-small images are left alone.
set -e
cd "$(dirname "$0")/docs/art"
mkdir -p pets/sm
for f in pets/*.png; do
  [ -e "$f" ] || continue
  case "$f" in *" "[0-9]*.png) continue;; esac   # skip iCloud duplicate copies
  sips -Z 640 "$f" >/dev/null
  t="pets/sm/$(basename "$f")"
  if [ ! -e "$t" ] || [ "$f" -nt "$t" ]; then sips -Z 240 "$f" --out "$t" >/dev/null; fi
done
# remove thumbnails whose full image is gone
for t in pets/sm/*.png; do case "$t" in *" "[0-9]*.png) continue;; esac; [ -e "$t" ] && [ ! -e "pets/$(basename "$t")" ] && rm "$t"; done
for f in eggs/*.png; do [ -e "$f" ] && sips -Z 400 "$f" >/dev/null; done
# fingerprint every image and 3D model so the site loads replaced art fresh instead of an old cached copy
{
  echo "{"
  first=1
  for f in pets/*.png pets/sm/*.png eggs/*.png models/*.glb; do
    [ -e "$f" ] || continue
    case "$f" in *" "[0-9]*.png) continue;; esac
    [ $first = 1 ] && first=0 || echo ","
    printf '  "art/%s": "%s"' "$f" "$(md5 -q "$f" | cut -c1-8)"
  done
  echo
  echo "}"
} > versions.json
echo "Done: $(ls pets/*.png 2>/dev/null | grep -vE ' [0-9]+\.png' | wc -l | tr -d ' ') pet images, $(du -sh pets | cut -f1) total"
