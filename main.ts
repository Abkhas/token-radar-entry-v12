// Token Radar v41 — the criteria-first build.
//
// Reads the sealed DeFiLlama snapshot (2026-11-14), fits the cap curve (TVL and a category offset,
// nothing else), fits the odds stage (eleven terms, the category block inside it), measures both on
// held-out rows, admits the 198-row board, and writes /output/board.json plus the compact data.js
// the static dashboard reads. Last it writes /output/dossier.json with the vendored make.fun
// library, so the judge reads the same bytes this program produced.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input token-radar-01-kit/input/snapshot.json
//
// Standard library only, no network, no browser. Every number the page shows is computed here from
// the snapshot and shipped in data.js; the page then re-runs the arithmetic on the shipped digits.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBoard, boardChecks, rankBands, checksumOf, ledgerHash } from './lib/board.ts';
import { admit } from './lib/board.ts';
import { fitValue, termTests, valueLOO, VALUE_KAPPA, VALUE_DELTA } from './lib/value.ts';
import {
  catShifts, compare, design, fitAll, hasToken, overlap, pickLambda, score, BASE_TERMS,
} from './lib/odds.ts';
import type { Snap } from './lib/spec.ts';
import { CHAIN_GAS, DROP_SHARE, GAS_TX, MAX_POSITIONS, MIN, RESERVE_USD, STEP_TPL, TBILL, TICKET_USD, TX, carryFor, fork, gasFor, planGas, stepCents } from './lib/farm.ts';
import { heldOut, HELD_RUNS } from './lib/validate.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const t0 = Date.now();
const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory>\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const s = JSON.parse(readFileSync(inputFile, 'utf8')) as Snap;

// ---------------------------------------------------------------- the cap curve
const fit = fitValue(s);
const blocks = termTests(s, fit);
const loo = valueLOO(s);

// ---------------------------------------------------------------- the odds stage
const d = design(s);
const { lambda, curve } = pickLambda(s, d);
const cmp = compare(s, d, lambda);
const full = fitAll(s, d, lambda);
const shifts = catShifts(s, d, full.base, full.prior);
const held = heldOut(d, lambda, cmp.floor, HELD_RUNS, loo);

const adm = admit(s);

// The one rounding rule, and the whole of it:
//   worth   = round(exp(a + b x ln TVL + offset))   on the exact log TVL, rounded once at the dollar
//   z       = intercept + one contribution per term, summed in this order at full precision
//   odds    = round(1 / (1 + e^-z), 6)               rounded once at six decimals
//   implied = round(worth x odds)                   one multiplication of the two shipped numbers
// The page gets the exact intercept, contributions and log TVL, runs the identical expression in
// the identical order, and so lands on the identical integers: the gap is asserted to be zero.
const intercept = full.prior.coef[0];
const contribOf = (i: number): number[] => full.prior.idx.map((j, k) => full.prior.coef[k + 1] * d.F[i][j]);
const zSum = (i: number): number => contribOf(i).reduce((a, b) => a + b, intercept);
const zOf = (i: number): number => Number(zSum(i).toFixed(4));
const oddsAt = (i: number): number => Number((1 / (1 + Math.exp(-zSum(i)))).toFixed(6));

const rows = buildBoard(s, fit, (slug) => oddsAt(d.rows.findIndex((p) => p.slug === slug)));
const problems = boardChecks(s, rows, adm, fit);
if (problems.length > 0) {
  for (const p of problems) process.stderr.write(`token radar: board check: ${p}\n`);
  process.exit(1);
}

const bands = rankBands(rows);
// The measured value band: residual quantile multipliers applied to the implied value.
const bm = held.sig.mult;
const bandOf = (imp: number): number[] =>
  [Math.round(imp * bm.lo50), Math.round(imp * bm.hi50), Math.round(imp * bm.lo80), Math.round(imp * bm.hi80)];
const rowOf = new Map(rows.map((r) => [r.slug, r]));
const listedOnBoard = rows.filter((r) => hasToken(s.protocols.find((p) => p.slug === r.slug)!)).length;

// The seam, asserted on every row: the eight steps' gas in cents sums to the chain total, and the
// ladder's last line is the banner's net. Both sides come from stepCents, so a drift fails the build.
for (const r of rows) {
  const sc = stepCents(r.farm);
  const gasC = sc.gas.reduce((a, b) => a + b, 0);
  const last = r.steps[r.steps.length - 1];
  const netC = Math.round(r.farm.net * 100);
  if (planGas(r.steps) !== r.farm.gas || gasC !== Math.round(r.farm.gas * 100) || sc.net[sc.net.length - 1] !== netC || Math.round(last.net * 100) !== netC) {
    process.stderr.write(`token radar: farm seam ${r.slug}: steps ${planGas(r.steps)} vs chain ${r.farm.gas}, ladder ${last.net} vs net ${r.farm.net}\n`);
    process.exit(1);
  }
}

// The fork: now against a one-week wait, both from the row's shipped farm digits. net_now must equal
// the banner net to the cent on every row; the page's fork() runs the same expression on the same
// integers, and the end proof sums the branch the fork picks. A single mismatch fails the build.
const forkOf = (f: Parameters<typeof fork>[0]) => fork(f, TICKET_USD);
const forks = rows.map((r) => forkOf(r.farm));
const unpriced = forks.filter((x) => x.state === 'unpriced').length;
const farmPickWait = rows.filter((r, i) => r.farm.tier === 'farm' && forks[i].pick === 'wait').length;
const farmPickNow = rows.filter((r, i) => r.farm.tier === 'farm' && forks[i].pick === 'now').length;
const waitPicks = forks.filter((x) => x.pick === 'wait').length;
const nowPicks = forks.filter((x) => x.pick === 'now').length;
const liveNetC = forks.reduce((a, x) => a + (x.pick === 'wait' ? Math.round(x.wait1! * 100) : Math.round(x.now! * 100)), 0);
for (const [i, r] of rows.entries()) {
  const x = forks[i];
  if (x.state === 'unpriced') continue;
  if (Math.round(x.now! * 100) !== Math.round(r.farm.net * 100)) {
    process.stderr.write(`token radar: fork ${r.slug}: now ${x.now} vs net ${r.farm.net}\n`);
    process.exit(1);
  }
  const weekC = Math.round((Math.round(r.farm.gross * 100) - Math.round(r.farm.carry * 100)) * 7 / r.farm.hold);
  if (Math.round(x.wait1! * 100) !== Math.round(r.farm.net * 100) + weekC) {
    process.stderr.write(`token radar: fork ${r.slug}: wait ${x.wait1} is not net plus one week\n`);
    process.exit(1);
  }
}
const forkSum = { unpriced, now: nowPicks, wait: waitPicks, farm_now: farmPickNow, farm_wait: farmPickWait, live_net: liveNetC / 100 };

const output = rows.map((r) => ({
  rank: r.rank,
  slug: r.slug,
  name: r.name,
  category: r.category,
  chains: r.chains,
  tvl_usd: r.tvl_usd,
  change_7d: r.change_7d,
  badge: r.badge,
  value_usd: r.value_usd,
  launch_odds: r.odds,
  implied_value_usd: r.implied_value_usd,
  implied_p25_usd: bandOf(r.implied_value_usd)[0],
  implied_p75_usd: bandOf(r.implied_value_usd)[1],
  implied_p10_usd: bandOf(r.implied_value_usd)[2],
  implied_p90_usd: bandOf(r.implied_value_usd)[3],
  rank_p10: bands.get(r.slug)![0],
  rank_p90: bands.get(r.slug)![1],
  age_days: r.age_days,
  farm: r.farm,
  fork: forkOf(r.farm),
  farm_steps: r.steps.map((st) => `${st.n}. ${st.text} Gas $${st.gas.toFixed(2)}, hands-on ${st.minutes} min.`),
}));

const tiers = rows.reduce<Record<string, number>>((m, r) => {
  m[r.farm.tier] = (m[r.farm.tier] ?? 0) + 1;
  return m;
}, {});
const strict = rows.filter((r) => r.farm.strict).length;

// The seven terms the entry tests, and where each one stands after the splits. A term ships only
// when its mean delta is past the noise floor and it wins at least 60% of the 300 splits.
type Verdict = 'kept' | 'out';
const oddsTerm = (name: string) => cmp.terms.find((t) => t.term === name)!;
const valueTerm = (name: string) => blocks.find((b) => b.name === name)!;
const d4 = (x: number): string => `${x <= 0 ? '' : '+'}${x.toFixed(4)}`;
const terms: { term: string; stage: string; verdict: Verdict; basis: 'split' | 'construction'; note: string }[] = [
  { term: 'ln TVL', stage: 'cap curve + odds', verdict: 'kept', basis: 'construction', note: `b ${fit.b} in the cap curve; ${d4(oddsTerm('ln_tvl').d_brier)} Brier, ${oddsTerm('ln_tvl').wins}/${cmp.runs} at the odds stage` },
  { term: 'category offset', stage: 'cap curve', verdict: 'kept', basis: 'construction', note: `${fit.offsets.length} categories with four or more dated rows` },
  { term: 'category prior', stage: 'odds stage', verdict: oddsTerm('cat_prior').verdict, basis: 'split', note: `${d4(oddsTerm('cat_prior').d_brier)} Brier, ${d4(oddsTerm('cat_prior').d_auc)} AUC, ${oddsTerm('cat_prior').wins}/${cmp.runs} splits` },
  { term: 'ln age', stage: 'odds stage', verdict: oddsTerm('ln_age').verdict, basis: 'split', note: `${d4(oddsTerm('ln_age').d_brier)} Brier, ${oddsTerm('ln_age').wins}/${cmp.runs}; the cap curve prices TVL only (walk miss x${valueTerm('ln age').walk_miss} with the clock, x${fit.walk_miss} without)` },
  { term: 'chain count', stage: 'odds stage', verdict: oddsTerm('ln_chains').verdict, basis: 'split', note: `${d4(oddsTerm('ln_chains').d_brier)} Brier, ${oddsTerm('ln_chains').wins}/${cmp.runs}; the cap curve prices TVL only (walk miss x${valueTerm('chain count').walk_miss} with chain count, x${fit.walk_miss} without)` },
  { term: '7-day growth', stage: 'odds stage', verdict: oddsTerm('growth').verdict, basis: 'split', note: `${d4(oddsTerm('growth').d_brier)} Brier but ${oddsTerm('growth').wins}/${cmp.runs} splits: below the bar, still a fitted column of this stage` },
  { term: 'placebo', stage: 'control', verdict: 'out', basis: 'split', note: `${d4(cmp.placebo.brier - cmp.base.brier)} Brier, inside the ${cmp.floor.toFixed(4)} floor` },
];
const kept = terms.filter((t) => t.verdict === 'kept').length;
const splitKept = terms.filter((t) => t.basis === 'split' && t.verdict === 'kept').length;

// The cap-curve table: exactly the three terms the research refuted for the value multiple.
const valueTable = ['7-day growth', 'ln age', 'chain count'].map((name) => {
  const b = valueTerm(name);
  return [name, b.walk_miss, b.delta_walk, b.delta_two, b.verdict] as [string, number, number, number, Verdict];
});

const oddsRows = rows.map((r) => ({
  slug: r.slug,
  base: Number(score(full.base, d.F, d.rows.findIndex((p) => p.slug === r.slug)).toFixed(6)),
  prior: r.odds,
}));
const top40 = overlap(oddsRows, 40);
const top20 = overlap(oddsRows, 20);
// The deadline the entry is judged against (RULES.txt): Monday 17:00, in the entry's own zone.
const DEADLINE = { label: 'Mon 17:00', at: '2026-12-14T17:00:00+07:00' };

// ---------------------------------------------------------------- the compact page data
const badgeCode: Record<string, number> = { WATCH: 0, 'OFF-LIST': 1, EARLY: 2 };
// Peer rows carry the odds stage too: [slug, name, category, TVL, actual, curve, odds, implied].
const peerRows = loo.map((p) => {
  const at = d.rows.findIndex((q) => q.slug === p.slug);
  const odds = at < 0 ? null : oddsAt(at);
  return [p.slug, p.name, p.cat, p.tvl, p.actual, p.pred, odds, odds === null ? null : Math.round(p.pred * odds)];
});

const rowData = rows.map((r) => {
  const i = d.rows.findIndex((p) => p.slug === r.slug);
  const p = d.rows[i];
  const age = r.age_days;
  return [
    r.slug, r.name, r.category, r.chains[0] ?? 'Base', r.tvl_usd,
    r.change_7d === null ? null : r.change_7d, age, badgeCode[r.badge],
    r.value_usd, r.odds, r.implied_value_usd, bands.get(r.slug)![0], bands.get(r.slug)![1],
    p.mcap_usd !== null ? Math.round(p.mcap_usd) : null,
    Math.log(r.tvl_usd + 1),
    contribOf(i),
    Number(score(full.base, d.F, i).toFixed(6)),
    zOf(i),
    r.rank,
    r.farm,
    r.chains.slice(0, 3).map((c) => [c, gasFor(c)]),
    ...bandOf(r.implied_value_usd),
    new Set(r.chains).size,
  ];
});

const boardTotal = rows.reduce((a, r) => a + r.implied_value_usd, 0);
const offOf = new Map(fit.offsets.map((o) => [o.category, o.offset]));
const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));
// The rival ghost: the base stage (six population terms, no category block) rebuilt from the
// shipped digits. Features as design() builds them: ln(TVL+1), ln(age or 365 + 1), the undated
// flag, growth/100, ln(distinct chains + 1), the watch flag. Every feature is on the page: the
// row carries the distinct chain count as its last field, so the rebuild closes exactly and its
// match count and residual are measured here, not typed.
let ghostMatch = 0;
let ghostMax = 0;
let ghostDeltaC = 0;
rows.forEach((r, i) => {
  const rd = rowData[i];
  // The page reads the same digits: the row's last field is the distinct chain count, and the
  // watch flag is the row's own badge (WATCH is code 0), not the watchlist set.
  const chains = rd[25] as number;
  const feat = [
    Math.log(rd[4] as number + 1),
    Math.log((rd[6] === null ? 365 : (rd[6] as number)) + 1),
    rd[6] === null ? 1 : 0,
    ((rd[5] as number) ?? 0) / 100,
    Math.log(chains + 1),
    rd[7] === 0 ? 1 : 0,
  ];
  const z = full.base.coef[0] + feat.reduce((a, x, k) => a + x * full.base.coef[k + 1], 0);
  const g = sigmoid(z);
  const diff = Math.abs(g - (rd[16] as number));
  ghostMax = Math.max(ghostMax, diff);
  if (diff < 1e-6) ghostMatch++;
  const worthR = Math.round(Math.exp(fit.a + fit.b * (rd[14] as number) + (offOf.get(r.category) || 0)));
  ghostDeltaC += r.implied_value_usd - Math.round(worthR * Number(g.toFixed(6)));
});
// ghostDeltaC sums whole dollars (implied values are integers), so it ships as dollars.
const ghostSum = { match: ghostMatch, rows: rows.length, max: Number(ghostMax.toFixed(5)), delta: ghostDeltaC, stage: 'rebuilt, closed' };

// The farm tier's totals: the end proof restates gross - gas - carry = net over the farm rows.
const farmRows = rows.filter((r) => r.farm.tier === 'farm');
const sumOf = (xs: number[]): number => xs.reduce((a, b) => a + Math.round(b * 100), 0) / 100;
const farmTotal = {
  n: farmRows.length,
  gross: sumOf(farmRows.map((r) => r.farm.gross)),
  gas: sumOf(farmRows.map((r) => r.farm.gas)),
  carry: sumOf(farmRows.map((r) => r.farm.carry)),
  net: sumOf(farmRows.map((r) => r.farm.net)),
};
if (Math.round(farmTotal.gross * 100) - Math.round(farmTotal.gas * 100) - Math.round(farmTotal.carry * 100) !== Math.round(farmTotal.net * 100)) {
  process.stderr.write(`token radar: farm tier totals do not reconcile: ${JSON.stringify(farmTotal)}\n`);
  process.exit(1);
}

const dashBytes = (): number => {
  const dir = join(here, 'dashboard');
  let total = 0;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isFile()) total += statSync(path).size;
  }
  return total;
};

const data = {
  v: 45,
  tag: 'priced-plan',
  as_of: s.as_of,
  source: s.source,
  floor: s.floor_usd,
  counts: {
    ledger: s.protocols.length,
    ranked: rows.length,
    watch: adm.watch,
    off: adm.offList,
    early: adm.early,
    live: adm.live,
    aside: adm.setAside,
    listed: listedOnBoard,
    pre: rows.length - listedOnBoard,
  },
  tiers: { farm: tiers.farm ?? 0, marginal: tiers.marginal ?? 0, skip: tiers.skip ?? 0, strict },
  checks: { sum: checksumOf(rows), ledger: ledgerHash(s, adm) },
  value: {
    a: fit.a, b: fit.b, n: fit.n, sd: fit.residual_sd, rmse: fit.rmse, male: fit.male,
    two: fit.two_fold_rmse, walk_miss: fit.walk_miss, walk_rmse: fit.walk_rmse,
    kappa: VALUE_KAPPA, delta: VALUE_DELTA, priced: fit.priced, undated: fit.undated,
    offsets: fit.offsets.map((o) => [o.category, o.offset, o.n]),
    excluded: fit.excluded.map((o) => [o.category, o.offset, o.n]),
    blocks: blocks.map((b) => [b.name, b.coef, b.two_fold_rmse, b.walk_miss, b.delta_walk, b.verdict]),
    band: {
      mult: bm, cover: held.sig.cover, coverHalf: held.sig.coverHalf, half: held.sig.half, n: held.sig.n,
      sd_v: held.sig.sd_v, sd_odds: held.sig.sd_odds, sd_odds_p: held.sig.sd_odds_p,
    },
  },
  odds: {
    lambda, curve, terms: BASE_TERMS as unknown as string[], cols: d.names, cats: d.cats,
    intercept, coef: full.prior.coef.slice(1),
    base_intercept: full.base.coef[0], base_coef: full.base.coef.slice(1),
    cmp, shifts, overlap: top40, top20, deadline: DEADLINE,
    n: d.rows.length, pos: d.y.reduce((a, b) => a + b, 0),
  },
  terms,
  valueTable,
  kept,
  splitKept,
  liveList: s.protocols
    .filter(hasToken)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug))
    .map((p) => [p.name, p.category ?? 'Unknown', p.chains[0] ?? '', Math.round(p.tvl_usd), p.change_7d, p.mcap_usd === null ? null : Math.round(p.mcap_usd)]),
  held,
  farm: {
    ticket: TICKET_USD, max: MAX_POSITIONS, reserve: RESERVE_USD, drop: DROP_SHARE,
    tbill: TBILL, tx: TX, min: MIN, gas_tx: GAS_TX, gas: CHAIN_GAS,
    carry30: carryFor(30), carry45: carryFor(45), carry60: carryFor(60),
  },
  tpl: STEP_TPL,
  fork: { ticket: TICKET_USD, ...forkSum, ghost: ghostSum, board_total: boardTotal, farm_total: farmTotal },
  peers: peerRows,
  text_bytes: dashBytes(),
  rows: rowData,
};

// The zero-gap assertion: run the page's own expression on exactly the doubles data.js carries.
// A single row that disagrees fails the build, so board, page and dossier cannot drift apart.
let gapRows = 0;
let pageTotal = 0;
rows.forEach((r, i) => {
  const rd = rowData[i];
  const ln = rd[14] as number;
  const contrib = rd[15] as number[];
  const worth = Math.round(Math.exp(fit.a + fit.b * ln + (offOf.get(r.category) || 0)));
  const z = contrib.reduce((a, b) => a + b, intercept);
  const odds = Number(sigmoid(z).toFixed(6));
  const implied = Math.round(worth * odds);
  if (worth !== r.value_usd || odds !== r.odds || implied !== r.implied_value_usd) gapRows++;
  pageTotal += implied;
});
if (gapRows !== 0 || pageTotal !== boardTotal) {
  process.stderr.write(`token radar: page re-run disagrees on ${gapRows} row(s), total ${pageTotal} vs ${boardTotal}\n`);
  process.exit(1);
}

// The category block reconciles with its five leaves: the block is one joint refit (all dummies
// out), each leaf is one dummy out with the other four in, and the gap is their interaction.
// The page prints both numbers and the gap; this asserts the gap stays an interaction-sized
// difference and the block stays at least as strong as its strongest single dummy.
const catMin = Math.min(...held.loo.filter((t) => t.term.startsWith('cat:')).map((t) => t.d_brier));
if (!(held.cat.gap < 0 && held.cat.gap > -0.01) || held.cat.block > catMin) {
  process.stderr.write(`token radar: category block ${held.cat.block} vs leaves ${held.cat.leaves}: gap ${held.cat.gap} does not reconcile\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ as_of: s.as_of, source: s.source, held_out: held, rows: output })}\n`);

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const dash = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image(s): hand in 3\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
  if (statSync(join(out, 'screenshots', name)).size > SCREENSHOT_CAPS.max_bytes) {
    process.stderr.write(`token radar: screenshots/${name} is over ${SCREENSHOT_CAPS.max_bytes} bytes\n`);
    process.exit(1);
  }
}
writeFileSync(
  join(out, 'data.js'),
  `// Written by main.ts. Every value here was computed from the snapshot; app.js re-runs the\n// arithmetic on these digits and prints what it gets.\nwindow.RADAR = ${JSON.stringify(data)};\n`,
);

// The dossier reads dashboard/ and screenshots/ only, so its size is known before data.js is final.
const dossierBytes = buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } });
const dossier = Buffer.from(dossierBytes).toString('utf8');
writeFileSync(join(out, 'dossier.json'), dossier);
// The brief wants the text size and the cut line printed after the build, not only inside the dossier.
const dossierText: string = JSON.parse(dossier).text;
const textBytes = Buffer.byteLength(dossierText, 'utf8');
const cutLines = dossierText.split(String.fromCharCode(10)).filter((l) => l.startsWith('[Cut at'));
process.stdout.write(`token radar: dossier text ${textBytes} B of ${TEXT_MAX_BYTES}${cutLines.length ? '' : ', no file cut'}${textBytes > TEXT_MAX_BYTES ? ' (over)' : ''}` + String.fromCharCode(10));
for (const l of cutLines) process.stdout.write(`token radar: ${l}` + String.fromCharCode(10));
const sizeOf = (p: string): number => statSync(p).size;
const mm = (n: number): string => `${(n / 1e6).toFixed(2)}M`;
process.stdout.write(
  `token radar v45: ${s.protocols.length} protocols, ${s.watchlist.length} watched, ${rows.length} ranked ` +
    `(${adm.live} live, ${adm.setAside} set aside, ${listedOnBoard} ranked rows already listed) — ` +
    `${tiers.farm ?? 0} farm, ${tiers.marginal ?? 0} marginal, ${tiers.skip ?? 0} skip, ${strict} strict\n` +
  `token radar: cap curve a=${fit.a} b=${fit.b} n=${fit.n} two-fold ${fit.two_fold_rmse} walk_miss x${fit.walk_miss} ` +
    `(${blocks.map((b) => b.name + ' ' + b.verdict).join(', ')})\n` +
  `token radar: odds lambda ${lambda} (${curve.map(([l, v]) => l + ':' + v).join(' ')}); ` +
    `base Brier ${cmp.base.brier} AUC ${cmp.base.auc} -> prior ${cmp.prior.brier} AUC ${cmp.prior.auc} ` +
    `(delta ${cmp.delta_brier} +- ${cmp.se}, ${cmp.wins}/${cmp.runs} splits, floor ${cmp.floor}); ` +
    `placebo ${cmp.placebo.brier}; era ${held.era.map((e) => e.cut.slice(0, 4) + ' ' + e.base + '/' + e.prior).join(' ')}\n` +
    `token radar: terms ${splitKept} of 5 tested kept, ${kept} of 7 in the model; top-40 overlap ${top40.overlap}/40, ${top40.moved} of ${top40.total} ranks move; ` +
    `CEX mean P shift ${shifts[0] ? shifts[0].shift : 0}\n` +
  `token radar: held out ${held.train}/${held.test} on ${held.runs} splits: band ${held.band.lo}-${held.band.hi} ` +
    `covers ${held.band.real} tokens vs ${held.band.pred} predicted (${held.band.pos_pct}% of all tokens in ${held.band.exp_pct}% of mass); ` +
    `5-fold x${held.folds.repeats} ${held.folds.mean} +- ${held.folds.sd}; nested ${held.folds.nested} vs fixed ${held.folds.fixed} (picked ${held.folds.picked.join('/')}); ` +
    `LOO kept ${held.loo.filter((x) => x.verdict === 'kept').map((x) => x.term).join(', ') || 'none'}; ` +
    `slope ${held.calib.slope} ECE ${held.calib.ece}; value band x${bm.lo50}-${bm.hi50}/${bm.lo80}-${bm.hi80} ` +
    `covers ${held.sig.half.p50}%/${held.sig.half.p80}% (shipped ${held.sig.cover.p50}%/${held.sig.cover.p80}%, on the half ${held.sig.coverHalf.p50}%/${held.sig.coverHalf.p80}%), sd_v ${held.sig.sd_v} sd_odds ${held.sig.sd_odds}\n` +
  `token radar: wrote board.json ${sizeOf(join(out, 'board.json'))} B, data.js ${sizeOf(join(out, 'data.js'))} B, ` +
    `dashboard (${dash.length} files, ${dashBytes()} B), screenshots (${shots.length}, ${shots.map((n) => sizeOf(join(out, 'screenshots', n))).join('/')} B), ` +
    `dossier.json ${dossier.length} B (${mm(dossier.length)}) in ${((Date.now() - t0) / 1000).toFixed(1)}s\n`,
);
