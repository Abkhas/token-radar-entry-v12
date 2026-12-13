#!/bin/bash
# Playtest the built dashboard (out/) headless: inject tools/playtest.js, render
# at the given widths plus the detail and filtered routes, print the probe's lines.
# Usage: bash tools/playtest.sh [widths...]   (default 390 768 1440)
# Needs: out/ built (node main.ts), Chrome. Set CHROME to override the browser path.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd -W)"
WIDTHS="${*:-390 768 1440}"
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
WORK="$ROOT/tmp/play"
rm -rf "$WORK" && mkdir -p "$WORK"
cp out/dashboard/* out/data.js "$WORK/"
sed -i 's#src="../data.js"#src="data.js"#' "$WORK/index.html"
cat tools/playtest.js >> "$WORK/app.js"
for W in $WIDTHS; do
  echo "== width $W"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --window-size="$W,1600" --virtual-time-budget=6000 --enable-logging=stderr --v=0 \
    --screenshot="$WORK/pt-$W.png" \
    "file:///$WORK/index.html" 2>&1 | grep -E "PT |Uncaught|ERROR:CONSOLE" | sed 's/.*CONSOLE[^"]*"//; s/", source.*//' | head -200
done
for R in '#/r/2' '#/q/lending'; do
  for W in 390 1440; do
    echo "== route $R at $W"
    "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
      --window-size="$W,1600" --virtual-time-budget=6000 --enable-logging=stderr --v=0 \
      --screenshot="$WORK/pt-route.png" \
      "file:///$WORK/index.html$R" 2>&1 | grep -E "PT vw|PT past-right|PT zero-width|Uncaught|ERROR:CONSOLE" | sed 's/.*CONSOLE[^"]*"//; s/", source.*//' | head -6
  done
done
echo done
