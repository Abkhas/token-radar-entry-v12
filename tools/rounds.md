# Internal rounds

Ten build-playtest-fix rounds over the Token Radar entry. Each round runs the
four audits and records what it found. Tools: `tools/playtest.sh` (rendered
behavior at 320-1440 px and the detail/filtered routes), the exact-math audit
(re-derives the board from the snapshot), and the contrast probe.

## Round 1
- Threat: 8 `innerHTML` sinks in `dashboard/app.js` (118, 584, 639, 652, 728,
  743, 747, 752). Every snapshot-derived string passes through `hs()`; the
  rest are numbers and fixed markup. No injection path.
- Exact-math: board checksum, ledger hash, counts, worth, z, implied, farm
  and tiers all match. Worth re-derivation needed the page's own
  `(offset || 0)` fallback (main.ts:273).
- Scale: 390/768/1440 clean - no overflow, no zero-width cells, all sorts
  ordered, search/chips 40/20/138 rows, expansion 6 fields, detail 8 panels,
  reprice changes, 0 JS errors.
- Legibility: screenshots read at 390 and 1440.
- Commit: `d3ad88e` tracks the harness as `tools/`.

## Round 2
- Re-ran the harness from its new location; it printed nothing because Chrome
  needs a Windows file URL. Fixed with `pwd -W`.
- Commit: `7578662`.

## Round 3
- Legibility: a contrast sweep over every visible text node found the
  accounting bar's set-aside label at ~2:1 (dark ink on `#33475c`). The label
  ink now follows the segment luminance.
- Rebuild: `board.json` byte-identical; dossier text 64,716 B, cut after 9 of
  10 index.html lines (same vendor cut rule as round 13; fitting it whole
  needs ~820 B and there is no dead CSS or markup to trim).
- Commit: `e1c6226`.

## Round 4
- Exact-math rerun on the rebuilt output: 0 mismatches on checksum, ledger,
  counts, worth, z, implied, farm and tiers; odds differs by at most 1.2e-5 on
  183 rows, the known 4-dp-z vs 6-dp-odds single-rounding. Peer monotonicity
  43 is the expected category-offset behavior.

## Round 5
- Threat/latest: console clean, no favicon request, no errors; the sinks are
  unchanged from round 1.

## Round 6
- Scale: 768 px clean (tiles reflow, board scrolls inside its wrapper, no
  overflow, 0 JS errors). Detail and filtered routes clean at 390 and 1440.
