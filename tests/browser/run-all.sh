#!/bin/sh
# Starts a local server, runs every browser check, stops the server. Needs PLAYWRIGHT set to the playwright index.mjs path.
cd "$(dirname "$0")/../.." || exit 1
node tools/build-precache.mjs >/dev/null
python3 -m http.server 8765 >/dev/null 2>&1 & SRV=$!
sleep 1
GAMES=$(ls src/games | grep -v '^_\|index' | sed 's/\.js//' | paste -sd,)
FAIL=0
for t in app pages life register; do node tests/browser/$t.mjs | grep -v '^ok' | sed "s/^/[$t] /"; [ "${PIPESTATUS:-0}" ] ; done
GAMES=$GAMES node tests/browser/play.mjs | grep -v ': ok' | sed 's/^/[games] /'
kill $SRV
