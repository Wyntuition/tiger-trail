#!/bin/sh
# Paints all four coats at the same time, then packs the game's files.
cd "$(dirname "$0")"
for c in bengal malayan sumatran amur; do python3 paint.py 2048 $c & done; wait
python3 pack.py > /dev/null
