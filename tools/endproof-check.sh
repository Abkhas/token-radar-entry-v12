#!/bin/bash
# Check the end proof line on the cover shot: it renders only in shot mode, so the
# playtest page never carries it. The strip and the proof line each print the ghost
# residual; both must name the shipped Δ from data.js and agree with each other.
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
# The shipped Δ comes from data.js, read in node with a window shim.
WANT="$(node -e "
global.window = {};
require('$ROOT/out/data.js');
const d = window.RADAR.fork.ghost.delta;
process.stdout.write('\$' + (Math.abs(d) >= 1e6 ? (d / 1e6).toFixed(1) + 'M' : String(d)));
")"
EP_D="$(printf '%s' "$LINE" | sed -n 's/.*ghost Δ \(\$[^ ]*\).*/\1/p')"
EP_R="$(printf '%s' "$LINE" | sed -n 's/.*re-run residual \(\$[^)]*\)).*/\1/p')"
ST_D="$(printf '%s' "$STRIP" | sed -n 's/.*shipped Δ \(\$[^ ]*\).*/\1/p')"
ST_R="$(printf '%s' "$STRIP" | sed -n 's/.*residual \(\$[^,]*\),.*/\1/p')"
echo "PT endproof-line $(printf '%s' "$LINE" | cut -c1-300)"
echo "PT endproof-strip $STRIP"
echo "PT endproof-shipped $WANT proof $EP_D/$EP_R strip $ST_D/$ST_R"
if [ -n "$EP_D" ] && [ "$EP_D" = "$WANT" ] && [ "$ST_D" = "$WANT" ] && [ "$EP_R" = "$ST_R" ] && [ -n "$EP_R" ]; then
  echo "PT endproof-ok true"
else
  echo "PT endproof-ok false"
  exit 1
fi
