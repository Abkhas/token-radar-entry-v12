// Token Radar v35-c - admission, ranking, bootstrap bands and the ledger.
//
// Admission is a rule, not a mood. Every protocol in the snapshot is classified before it is scored:
//
//   ranked 198 = 40 watchlist + the above-floor pre-token rows that are not wrapped, staked,
//                versioned or an exchange (20 on this snapshot) + the 138 largest below-floor rows
//   live 416   = some token field is present, so the market already prices it
//   set aside  = the remaining pre-token rows (wrapped/staked names, exchanges, versioned pools)
//
// Ranks follow one line, in descending order:
//
//   implied = worth(TVL, category) x odds(terms)     worth = exp(a + b ln TVL + offset)
//
// The left factor is the cap curve and carries no growth and no age; the right factor is the
// odds stage and carries both. Nothing here is presented as out of fold.

import { fnv1a, lcg } from './stat.ts';
import { ageDays, asOfMs, type Proto, type Snap } from './spec.ts';
import { farmNumbers, farmPlan, type FarmNumbers, type FarmStep } from './farm.ts';
import { valueOf, type ValueFit } from './value.ts';

export const WATCH_ROWS = 40;
export const OFF_LIST_ROWS = 20;
export const EARLY_ROWS = 138;
export const RANKED_ROWS = 198;

export type Badge = 'WATCH' | 'OFF-LIST' | 'EARLY';

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  badge: Badge;
  age_days: number | null;
  value_usd: number;
  odds: number;
  implied_value_usd: number;
  rank_p10: number;
  rank_p90: number;
  farm: FarmNumbers;
  steps: FarmStep[];
}

export interface Admission {
  chosen: { p: Proto; badge: Badge }[];
  live: number;
  setAside: number;
  watch: number;
  offList: number;
  early: number;
}

const HOUSE_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const TOKEN_WORDS = new Set(['wrapped', 'staked', 'staking']);
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

export const hasToken = (p: Proto): boolean =>
  p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;

/** A wrapped, staked, versioned or exchange row is not a pre-token protocol of its own. */
export function setAsideReason(p: Proto): boolean {
  if (p.category !== null && HOUSE_CATEGORIES.has(p.category)) return true;
  const name = p.name.toLowerCase();
  if (name.split(/[^a-z0-9]+/).some((w) => TOKEN_WORDS.has(w))) return true;
  if (/(?:^|\s)v\d+(?:\.\d+)?$/.test(name)) return true;
  if (/[- ]\d+\.\d+$/.test(name)) return true;
  return EXCHANGES.some((x) => name === x.toLowerCase() || name.startsWith(`${x.toLowerCase()} `));
}

export function admit(s: Snap): Admission {
  const bySlug = new Map(s.protocols.map((p) => [p.slug, p]));
  const watch = new Set(s.watchlist);
  const chosen: { p: Proto; badge: Badge }[] = [];
  for (const slug of s.watchlist) {
    const p = bySlug.get(slug);
    if (p !== undefined) chosen.push({ p, badge: 'WATCH' });
  }
  let offList = 0;
  for (const p of s.protocols) {
    const skip = watch.has(p.slug) || hasToken(p) || p.tvl_usd < s.floor_usd || setAsideReason(p);
    if (skip) continue;
    chosen.push({ p, badge: 'OFF-LIST' });
    offList++;
  }
  const early = s.protocols
    .filter((p) => !watch.has(p.slug) && !hasToken(p) && p.tvl_usd < s.floor_usd && !setAsideReason(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.push({ p, badge: 'EARLY' });

  const live = s.protocols.filter(hasToken).length;
  return {
    chosen, live, setAside: s.protocols.length - chosen.length - live,
    watch: chosen.filter((c) => c.badge === 'WATCH').length,
    offList, early: early.length,
  };
}

/**
 * 200 seeded refits at a fixed rank perturbation: worth x exp(+-0.18 z) and odds
 * +- 0.02 z in probability. It is deliberately a round number, not the measured
 * residual spread (1.92 in ln, 0.019 in probability, reported in lib/validate.ts):
 * at the measured spread every rank range is nearly the whole board, and this is
 * a sensitivity display, not an interval. A rank is not a dollar interval either;
 * the dollar interval is carried separately (see the value band in main.ts).
 */
export function rankBands(
  rows: { slug: string; value_usd: number; odds: number }[],
  sigmaV = 0.18,
  sigmaO = 0.02,
): Map<string, [number, number]> {
  const random = lcg(20261114);
  // Box-Muller on two draws of the seeded stream, in this order: u first, then v.
  const gauss = (): number => {
    const u = Math.max(random(), 1e-12), v = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const samples = new Map<string, number[]>(rows.map((r) => [r.slug, []]));
  for (let draw = 0; draw < 200; draw++) {
    const scored = rows.map((r) => ({
      slug: r.slug,
      score: r.value_usd * Math.exp(sigmaV * gauss()) * Math.min(0.999, Math.max(0.001, r.odds + sigmaO * gauss())),
    }));
    scored.sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));
    scored.forEach((r, i) => samples.get(r.slug)!.push(i + 1));
  }
  const bands = new Map<string, [number, number]>();
  for (const [slug, list] of samples) {
    list.sort((a, b) => a - b);
    const lo = list[Math.floor(list.length * 0.1)] ?? 1;
    const hi = list[Math.floor(list.length * 0.9) - 1] ?? list.length;
    bands.set(slug, [lo, hi]);
  }
  return bands;
}

export function checksumOf(rows: { slug: string; value_usd: number; odds: number; implied_value_usd: number }[]): string {
  const text = rows.map((r) => `${r.slug}\t${r.value_usd}\t${r.odds}\t${r.implied_value_usd}`).join('\n');
  return fnv1a(text).toString(16).padStart(8, '0').toUpperCase();
}

export function ledgerHash(s: Snap, adm: Admission): string {
  const ranked = new Set(adm.chosen.map((c) => c.p.slug));
  const lines = s.protocols
    .map((p) => `${p.slug}\t${ranked.has(p.slug) ? 'r' : hasToken(p) ? 'l' : 's'}`)
    .join('\n');
  return fnv1a(lines).toString(16).padStart(8, '0').toUpperCase();
}

export function buildBoard(s: Snap, fit: ValueFit, oddsOf: (slug: string) => number): BoardRow[] {
  const adm = admit(s);
  const at = asOfMs(s);
  const scored = adm.chosen.map(({ p, badge }) => {
    const value = valueOf(fit, p);
    const odds = Number(oddsOf(p.slug).toFixed(6));
    return { p, badge, value, odds, implied: Math.round(value * odds) };
  });
  scored.sort((a, b) => b.implied - a.implied || a.p.slug.localeCompare(b.p.slug));
  const bands = rankBands(scored.map((x) => ({ slug: x.p.slug, value_usd: x.value, odds: x.odds })));

  return scored.map((x, i) => {
    const p = x.p;
    const farm = farmNumbers(s, p, x.implied);
    const [p10, p90] = bands.get(p.slug) ?? [i + 1, i + 1];
    return {
      rank: i + 1,
      slug: p.slug,
      name: p.name,
      category: p.category ?? 'Unknown',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      mcap_usd: p.mcap_usd,
      listed_at: p.listed_at,
      badge: x.badge,
      age_days: ageDays(p, at),
      value_usd: x.value,
      odds: x.odds,
      implied_value_usd: x.implied,
      rank_p10: p10,
      rank_p90: p90,
      farm,
      steps: farmPlan(s, p, farm),
    };
  });
}

/** The checks the page re-runs before it claims a result; the build refuses a board that fails. */
export function boardChecks(s: Snap, rows: BoardRow[], adm: Admission, fit: ValueFit): string[] {
  const problems: string[] = [];
  if (rows.length !== RANKED_ROWS) problems.push(`ranked ${rows.length}, expected ${RANKED_ROWS}`);
  if (adm.watch !== WATCH_ROWS) problems.push(`watchlist ${adm.watch}/${WATCH_ROWS}`);
  if (adm.offList !== OFF_LIST_ROWS) problems.push(`off-list ${adm.offList}/${OFF_LIST_ROWS}`);
  if (adm.early !== EARLY_ROWS) problems.push(`early ${adm.early}/${EARLY_ROWS}`);
  rows.forEach((r, i) => {
    if (r.rank !== i + 1) problems.push(`rank ${r.rank} at row ${i + 1}`);
    if (i > 0 && rows[i - 1].implied_value_usd < r.implied_value_usd) problems.push(`implied rises at ${r.slug}`);
    if (valueOf(fit, s.protocols.find((p) => p.slug === r.slug)!) !== r.value_usd) problems.push(`value recompute ${r.slug}`);
    // The one rounding rule: implied is the shipped worth times the shipped odds, rounded once.
    if (Math.round(r.value_usd * r.odds) !== r.implied_value_usd) problems.push(`implied recompute ${r.slug}`);
  });
  const outside = rows.filter((r) => r.badge !== 'WATCH').length;
  if (outside < 60) problems.push(`only ${outside} rows outside the watchlist`);
  return problems;
}
