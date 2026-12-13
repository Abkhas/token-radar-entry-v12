# Internal rounds

Ten build-playtest-fix rounds over the Token Radar entry. Each round runs the
four audits and records what it found. Tools: `tools/playtest.sh` (rendered
behavior at 320-1440 px and the detail/filtered routes), the exact-math audit
(re-derives the board from the snapshot), and the contrast probe.

## Round 46-3
- Final build: `token radar v46`, 758 protocols, 40 watched, 198 ranked; dossier
  text 65,505 B of 65,536 (cut inside app.js, index.html left out), hash-matched.
- Shots: the three 1440 screenshots re-taken and identical in `screenshots/` and
  `out/screenshots/` (191,796/125,843/254,869 B); the cover shot was viewed: the
  whole loop in one 1440x1000 frame, 12 board rows, 6/6 claims true.
- Checks: `tools/endproof-check.sh` ok, playtest clean at 390/768/1440 (30
  assertions true, no overflow, no errors), the board audit ROUND CLEAN and the
  round 46 audit AUDIT CLEAN 15/15.

## Round 46-2
- Calibration made auditable: the decile table and the SVG curve are drawn from
  `held.cal`, and the note's ECE is re-derived from the table (0.1408, exactly),
  with the weighted bias +0.0142 and the worst decile (8, at 0.2839) named. The
  playtest re-derives it in the page: `calibration rows 10 dots 10 ece 0.1408`.
- The farm profile the bracket is paid on is printed in the peek: $5,000 ticket,
  4 positions max, $5K reserve, 10% drop, 4.3% T-bill, 11 gas steps over 1.67 h
  hands-on, carry $17.67/$26.51/$35.34 at 30/45/60 days. Playtest `profile ...
  equal true`.
- The coefficient table carries one row per term plus the intercept: the odds
  contribution, x e^coef, the full-stage d'AUC and wins where a test exists, and
  the held-out LOO d'Brier fallback tagged (LOO); the ablation column is that
  same d'Brier. The page's z on a row equals the shipped z to 4 decimals.

## Round 46-1
- Added the odds-stage coefficient table, the calibration block (decile table +
  SVG curve + slope/intercept/ECE note) and the farm profile line, all from
  data.js fields already shipped; the audit `tmp/audit46.js` checks the
  coefficients, the ablation sources, the ECE re-derivation, the profile and the
  bracket against data.js: AUDIT CLEAN 15/15.

## Round 45-3
- Final build: `token radar v45`, 758 protocols, 40 watched, 198 ranked; dossier
  text 65,492 B of 65,536 (cut inside app.js, index.html left out), hash-matched.
- Shots: the three 1440 screenshots re-taken and identical in `screenshots/` and
  `out/screenshots/` (194,262/125,826/254,853 B); the cover shot was viewed: the
  whole loop in one 1440x1000 frame, 12 board rows, 6/6 claims true.
- Checks: `tools/endproof-check.sh` ok, playtest clean at 390/768/1440 and both
  routes, the board audit ROUND CLEAN.

## Round 45-2
- The claims line is asserted at load on every page, not only in the shot: six
  lines, each from the page's own digits (headline, giants, never farm, ghost,
  bracket = wait delta, farm tier); the playtest logs `claims ... true 6 false 0`.
- The cover frame holds the whole loop: the never-ranked and never-farm strips
  are back in the shot, the board shows 12 farm rows, and the KPI row (Brier,
  top-40 overlap, AUC) is giant and light above the board.

## Round 45-1
- The end proof now ends with the deadline from data.js (`Mon 17:00`, Monday
  2026-12-14 in +07:00), and `tools/endproof-check.sh` asserts that, the
   Brier/AUC against data.js, 12-14 board rows and every claim true.
- Fixed a load-order error: the claims line runs after planFor/forkOf exist.

## Round 44-3
- Final build: `token radar v44`, 758 protocols, 40 watched, 198 ranked; dossier
  text 65,111 B of 65,536 (cut inside app.js, index.html left out).
- Shots: the three 1440 screenshots re-taken from the v44 build and identical in
  `screenshots/` and `out/screenshots/` (174,920/125,803/255,841 B); the board
  shot reproduces byte for byte after the last rebuild.
- Checks: playtest clean at 390/768/1440 and both routes, the board audit
  ROUND CLEAN, `tools/endproof-check.sh` ok.

## Round 44-2
- End proof: `tools/endproof-check.sh` now requires the proof line and the strip
  to print 198/198 rows and a $0 residual, both naming the shipped Δ from
  data.js: `PT endproof-shipped $19.4M rows 198/198 proof $19.4M/$0/198/198
  strip $19.4M/$0/198/198`.
- Version: data `v: 44` and the build line say v44.

## Round 44-1
- The ghost was open on one digit: the page only saw the first three chains, so
  46 rows missed the shipped base. The row now carries its distinct chain count
  (field 25), and the rebuild matches all 198 rows (max residual under 1e-6).
- The running Δ now closes at $0: `strip-ghost-exact` reports 198 of 198 with the
  shipped Δ reproduced exactly, and the playtest checks the residual is $0.

## Round 41-3
- Bundle: the entry's own session was not the one that wrote the dashboard, so
  the bundle names the radar sessions (this one plus the v35-c build rounds):
  check now reads 1,488 of 4,794 counted lines (31.0%), 16 passed, 0 failed.
- Determinism: two builds of out/ compared byte for byte, identical.

## Round 41-2
- Build: the page still labelled itself v36; a v41 entry now says v41
  (`v: 41` in data.js, the build line and the header comment).
- Playtest: `playtest.sh 390` was really 500 px, because headless Chrome clamps
  its window to 500. Widths under 500 now render in an exact-width iframe;
  390 is 390 wide with nothing past the edge and 0 JS errors.
- Screenshots: all three reproduced byte-identically from the v41 build (the
  board via `?shot=cover`), then were re-shot for the version fix; 1440 long
  side, 800+ short side, 168,845/120,324/253,614 B.

## Round 41-1
- Audit (`tools/audit-board.js`, snapshot vs board): 23 checks clean - counts
  reconcile 758 = 198 + 416 + 144, watch 40 + 20 + 138, tiers 28 + 43 + 127,
  farm totals reconcile, every row 8 steps, fork picks cover all priced rows,
  worth re-derives on every row, bands ordered, screenshots within caps.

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

## Round 10
- Content/exact-math: all tiles and tooltips match the locked counts (198 of
  758 ranked, 40 watched / 20 above / 138 below, 416 live, 144 aside, Brier
  0.1978, AUC 0.795, farm 28/43/127/9). Tooltip sums differ from their rounded
  terms only by display rounding ($44 - $3 - $18 = 23 vs +23.27), which the
  board's own arithmetic note explains.
- Math audit on the final build: checksum and ledger match, worth/z/implied/
  farm/tier 0 problems; odds 183 rows worst 1.2e-5 (6 dp rounding); the 198
  band-order and 43 peer-monotonicity flags are the documented category-offset
  behavior, not errors. Clean, no fix needed.

## Round 9
- Accessibility: opening a detail dropped focus to body (the focused row is
  hidden), the back button never restored focus, and the plan-cap slider's
  visible label was not associated with it.
- Fix: focus the back button when a detail opens, restore focus to the
  originating row on back (deferred a task, since the board redraws first),
  and link the cap label with for/id. Probe now reports 0 unlabeled controls
  and back focus on TR.row.

## Round 8
- Legibility/scale: headless Chrome on Windows clamps the window to 500 px, so
  a 390 px screenshot is a cropped 500 px render. A 390 px iframe probe found
  the detail view overflowing to 417 px: the 4-column figure grid, the fixed
  180 px plan slider and the steps table's inline column widths.
- Fix: two figure columns under 860 px, a full-width slider, and the plan
  columns moved to CSS classes with tighter phone widths. The 390 iframe is
  now 390 wide with nothing past the edge; the 1440 detail is unchanged.
- Rebuild: board.json byte-identical; dossier text 65,070 B, still cut after
  9 of index.html's 10 lines.

## Round 7
- Latest: the kit's RULES.txt confirms the caps (dashboard under 400 files and
  4 MiB, board 100-4,000 rows, screenshots 3-4 at 300-350 KB, dossier text
  65,536 B). The dashboard source is 65,594 B, so index.html's last line
  (1,239 B: the footer markup and script tags) is cut from the dossier; app.css
  and app.js are shown whole. Fitting it whole needs ~300 B trimmed from
  visible help text or tooltips, a worse trade than one line of markup, so it
  stays noted. Every other requirement holds.
