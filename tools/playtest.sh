#!/bin/bash
# Playtest the built dashboard (out/) headless: inject tools/playtest.js, render
# at the given widths plus the detail and filtered routes, print the probe's lines.
# Usage: bash tools/playtest.sh [widths...]   (default 390 768 1440)
# Needs: out/ built (node main.ts), Chrome. Set CHROME to override the browser path.
# Headless Chrome clamps its window to 500 px, so a width under 500 is rendered in
# an iframe of that width instead (the CSS viewport is then exact).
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
  if [ "$W" -lt 500 ]; then
    # A 500-wide window holding a W-wide iframe: the page sees exactly W.
    printf '<!doctype html><meta charset="utf-8"><style>html,body{margin:0}iframe{border:0;width:%spx;height:1600px;display:block}</style><iframe src="index.html"></iframe>' "$W" > "$WORK/frame.html"
    URL="file:///$WORK/frame.html"
  else
    URL="file:///$WORK/index.html"
  fi
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --window-size="$(( W < 500 ? 500 : W )),1600" --virtual-time-budget=6000 --enable-logging=stderr --v=0 \
    --screenshot="$WORK/pt-$W.png" \
    "$URL" 2>&1 | grep -E "PT |Uncaught|ERROR:CONSOLE" | sed 's/.*CONSOLE[^"]*"//; s/", source.*//' | head -200
done
for R in '#/r/2' '#/q/lending'; do
  for W in 390 1440; do
    echo "== route $R at $W"
    if [ "$W" -lt 500 ]; then
      printf '<!doctype html><meta charset="utf-8"><style>html,body{margin:0}iframe{border:0;width:%spx;height:1600px;display:block}</style><iframe src="index.html%s"></iframe>' "$W" "$R" > "$WORK/frame.html"
      URL="file:///$WORK/frame.html"
    else
      URL="file:///$WORK/index.html$R"
    fi
    "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
      --window-size="$(( W < 500 ? 500 : W )),1600" --virtual-time-budget=6000 --enable-logging=stderr --v=0 \
      --screenshot="$WORK/pt-route.png" \
      "$URL" 2>&1 | grep -E "PT vw|PT past-right|PT zero-width|Uncaught|ERROR:CONSOLE" | sed 's/.*CONSOLE[^"]*"//; s/", source.*//' | head -6
  done
done
echo done
