#!/bin/bash
# Check the end proof line on the cover shot: it renders only in shot mode, so the
# playtest page never carries it. The strip and the proof line each print the ghost
# residual; both must name the shipped Δ from data.js, both must print every row
# matching and a $0 residual, and the two must agree with each other.
# Usage: bash tools/endproof-check.sh   (needs out/ built, Chrome)
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd -W)"
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
WORK="$ROOT/tmp/shot"
rm -rf "$WORK" && mkdir -p "$WORK"
cp out/dashboard/* out/data.js "$WORK/"
sed -i 's#src="../data.js"#src="data.js"#' "$WORK/index.html"
DOM="$("$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=1440,1000 --virtual-time-budget=6000 --dump-dom "file:///$WORK/index.html?shot=cover" 2>/dev/null)"
LINE="$(printf '%s' "$DOM" | grep -o 'End proof, re-run on this page:[^<]*' | head -1)"
STRIP="$(printf '%s' "$DOM" | grep -o 'closed against the shipped Δ [^<]*' | head -1)"
# The shipped Δ and row count come from data.js, read in node with a window shim.
WANT="$(node -e "
global.window = {};
require('$ROOT/out/data.js');
const g = window.RADAR.fork.ghost;
const d = g.delta;
process.stdout.write('\$' + (Math.abs(d) >= 1e6 ? (d / 1e6).toFixed(1) + 'M' : String(d)) + ' ' + g.match + '/' + g.rows);
")"
WANT_D="${WANT%% *}"
WANT_M="${WANT#* }"
EP_D="$(printf '%s' "$LINE" | sed -n 's/.*ghost Δ \(\$[^ ]*\).*/\1/p')"
EP_R="$(printf '%s' "$LINE" | sed -n 's/.*re-run residual \(\$[^)]*\)).*/\1/p')"
EP_M="$(printf '%s' "$LINE" | sed -n 's/.*(\([0-9]*\/[0-9]*\) rows.*/\1/p')"
ST_D="$(printf '%s' "$STRIP" | sed -n 's/.*shipped Δ \(\$[^ ]*\).*/\1/p')"
ST_R="$(printf '%s' "$STRIP" | sed -n 's/.*residual \(\$[^,]*\),.*/\1/p')"
ST_M="$(printf '%s' "$DOM" | grep -o '[0-9]* of [0-9]* match the shipped base to 1e-6' | head -1 | sed 's/ of /\//; s/ match.*//')"
echo "PT endproof-line $(printf '%s' "$LINE" | cut -c1-300)"
echo "PT endproof-strip $STRIP"
echo "PT endproof-shipped $WANT_D rows $WANT_M proof $EP_D/$EP_R/$EP_M strip $ST_D/$ST_R/$ST_M"
if [ -n "$EP_D" ] && [ "$EP_D" = "$WANT_D" ] && [ "$ST_D" = "$WANT_D" ] && [ "$EP_R" = "$ST_R" ] && [ "$EP_R" = "\$0" ] \
  && [ "$EP_M" = "$WANT_M" ] && [ "$ST_M" = "$WANT_M" ]; then
  echo "PT endproof-ok true"
else
  echo "PT endproof-ok false"
  exit 1
fi
