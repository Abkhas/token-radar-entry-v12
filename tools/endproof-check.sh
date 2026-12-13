#!/bin/bash
# Check the cover shot: it renders only in shot mode, so the playtest page never
# carries it. It must hold the whole loop in one 1440 frame: the strips, 12-14
# board rows, every claim true, and an end proof that re-runs the ghost, the
# shipped Δ, the farm tier, the Brier/AUC and the deadline from data.js.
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
ROWS="$(printf '%s' "$DOM" | grep -o '<tr class="row' | wc -l)"
BAD="$(printf '%s' "$DOM" | grep -o '✗' | wc -l)"
GOOD="$(printf '%s' "$DOM" | grep -o '✓' | wc -l)"
# The shipped Δ, row count, Brier/AUC and deadline come from data.js, read in node.
WANT="$(node -e "
global.window = {};
require('$ROOT/out/data.js');
const R = window.RADAR;
const g = R.fork.ghost, d = g.delta, e = R.odds.cmp;
process.stdout.write('\$' + (Math.abs(d) >= 1e6 ? (d / 1e6).toFixed(1) + 'M' : String(d)) + ' ' + g.match + '/' + g.rows
  + ' ' + e.prior.brier.toFixed(6) + ' ' + e.prior.auc.toFixed(6) + ' ' + e.base.brier.toFixed(6) + ' ' + e.base.auc.toFixed(6)
  + ' ' + R.odds.deadline.label);
")"
WANT_D="${WANT%% *}"; REST="${WANT#* }"
WANT_M="${REST%% *}"; REST="${REST#* }"
WANT_B="${REST%% *}"; REST="${REST#* }"
WANT_A="${REST%% *}"; REST="${REST#* }"
WANT_BB="${REST%% *}"; REST="${REST#* }"
WANT_AA="${REST%% *}"; WANT_DL="${REST#* }"
EP_D="$(printf '%s' "$LINE" | sed -n 's/.*ghost Δ \(\$[^ ]*\).*/\1/p')"
EP_R="$(printf '%s' "$LINE" | sed -n 's/.*re-run residual \(\$[^)]*\)).*/\1/p')"
EP_M="$(printf '%s' "$LINE" | sed -n 's/.*(\([0-9]*\/[0-9]*\) rows.*/\1/p')"
EP_B="$(printf '%s' "$LINE" | sed -n 's/.*Brier \([0-9.]*\) \/ AUC.*/\1/p')"
EP_A="$(printf '%s' "$LINE" | sed -n 's/.*Brier [0-9.]* \/ AUC \([0-9.]*\),.*/\1/p')"
EP_BB="$(printf '%s' "$LINE" | sed -n 's/.*(base \([0-9.]*\) \/.*/\1/p')"
EP_AA="$(printf '%s' "$LINE" | sed -n 's/.*(base [0-9.]* \/ \([0-9.]*\)).*/\1/p')"
EP_DL="$(printf '%s' "$LINE" | sed -n 's/.*deadline \(Mon [0-9:]*\).*/\1/p')"
ST_D="$(printf '%s' "$STRIP" | sed -n 's/.*shipped Δ \(\$[^ ]*\).*/\1/p')"
ST_R="$(printf '%s' "$STRIP" | sed -n 's/.*residual \(\$[^,]*\),.*/\1/p')"
ST_M="$(printf '%s' "$DOM" | grep -o '[0-9]* of [0-9]* match the shipped base to 1e-6' | head -1 | sed 's/ of /\//; s/ match.*//')"
echo "PT endproof-line $(printf '%s' "$LINE" | cut -c1-400)"
echo "PT endproof-strip $STRIP"
echo "PT endproof-shipped $WANT_D rows $WANT_M proof $EP_D/$EP_R/$EP_M strip $ST_D/$ST_R/$ST_M"
echo "PT cover-rows $ROWS (12-14), claims $GOOD true / $BAD false, deadline $EP_DL (want $WANT_DL)"
echo "PT cover-stats proof $EP_B/$EP_A base $EP_BB/$EP_AA (want $WANT_B/$WANT_A base $WANT_BB/$WANT_AA)"
if [ -n "$EP_D" ] && [ "$EP_D" = "$WANT_D" ] && [ "$ST_D" = "$WANT_D" ] && [ "$EP_R" = "$ST_R" ] && [ "$EP_R" = "\$0" ] \
  && [ "$EP_M" = "$WANT_M" ] && [ "$ST_M" = "$WANT_M" ] \
  && [ "$ROWS" -ge 12 ] && [ "$ROWS" -le 14 ] && [ "$BAD" -eq 0 ] && [ "$GOOD" -ge 6 ] \
  && [ "$EP_B" = "$WANT_B" ] && [ "$EP_A" = "$WANT_A" ] && [ "$EP_BB" = "$WANT_BB" ] && [ "$EP_AA" = "$WANT_AA" ] \
  && [ "$EP_DL" = "$WANT_DL" ]; then
  echo "PT endproof-ok true"
else
  echo "PT endproof-ok false"
  exit 1
fi
