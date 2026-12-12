// Token Radar v35-c — the odds stage, and the category prior that lives in it.
//
// The question this stage answers: for a protocol sitting above the floor with no token field
// yet, how likely is it that a token gets recorded? Eleven terms, L2 logistic, coefficients
// published in raw units so the page can rebuild every probability from the same numbers.
//
// The change in this build is one block: five category dummies. It enters here and nowhere else.
// The value curve (lib/value.ts) is TVL x node, with no category inside the multiple and no
// growth or age in it either — those two are priced at this stage instead. That boundary is the
// whole point of the entry, so it is stated on the page and tested here.
//
// Everything below is measured on held-out rows: 300 seeded 70/30 splits, the same splits for the
// base design, the prior design and a placebo term. A term ships only if its mean Brier gain beats
// the placebo's noise floor and it wins in at least 60% of the splits.

import { auc, brier, fnv1a, lcg, logistic, mean, sd, sig } from './stat.ts';
import { AGE_UNKNOWN, ageDays, asOfMs, type Proto, type Snap } from './spec.ts';

export const L2_GRID = [0.3, 1, 3, 10];
export const SPLIT_RUNS = 300;
export const TRAIN_SHARE = 0.7;
export const TOP_CATS = 5;
export const SPLIT_SEED = 20261114;

/** The six population terms every fit carries. */
export const BASE_TERMS = ['ln_tvl', 'ln_age', 'undated', 'growth', 'ln_chains', 'watch'] as const;

export interface Design {
  rows: Proto[];
  F: number[][];
  names: string[];
  y: number[];
  cats: string[];
}

export const hasToken = (p: Proto): boolean =>
  p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;

/** Raw feature vector per protocol. `cats` are the five largest categories, reference = the rest. */
export function design(s: Snap): Design {
  const at = asOfMs(s);
  const watch = new Set(s.watchlist);
  const rows = s.protocols;
  const count = new Map<string, number>();
  for (const p of rows) count.set(p.category, (count.get(p.category) ?? 0) + 1);
  const cats = [...count.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TOP_CATS)
    .map(([c]) => c);
  const names = [...BASE_TERMS, ...cats.map((c) => 'cat:' + c)];
  const F = rows.map((p) => {
    const age = ageDays(p, at);
    const imp = age === null ? AGE_UNKNOWN : age;
    const row = [
      Math.log(p.tvl_usd + 1),
      Math.log(Math.max(imp, 1) + 1),
      age === null ? 1 : 0,
      (p.change_7d ?? 0) / 100,
      Math.log(new Set(p.chains).size + 1),
      watch.has(p.slug) ? 1 : 0,
    ];
    for (const c of cats) row.push(p.category === c ? 1 : 0);
    return row;
  });
  return { rows, F, names, y: rows.map((p) => (hasToken(p) ? 1 : 0)), cats };
}

export interface Model {
  /** column indices into Design.F */
  idx: number[];
  /** coef[0] is the intercept in raw units; coef[k+1] belongs to idx[k] */
  coef: number[];
}

/** Rounded so the build, the page and board.json all read the same digits. */
const round6 = (x: number): number => Number(x.toFixed(6));

/**
 * Fit on `tr`, standardise inside the training set, then convert the coefficients back to raw
 * units so any reader can score a row from the published numbers alone.
 */
export function fitModel(F: number[][], y: number[], tr: number[], idx: number[], l2: number): Model {
  const mu = idx.map((j) => mean(tr.map((i) => F[i][j])));
  const sg = idx.map((j) => sd(tr.map((i) => F[i][j])) || 1);
  const X = tr.map((i) => [1, ...idx.map((j, k) => (F[i][j] - mu[k]) / sg[k])]);
  const bz = logistic(X, tr.map((i) => y[i]), l2, 25);
  const coef = new Array(idx.length + 1).fill(0);
  coef[0] = bz[0];
  for (let k = 0; k < idx.length; k++) {
    coef[k + 1] = round6(bz[k + 1] / sg[k]);
    coef[0] -= coef[k + 1] * mu[k];
  }
  coef[0] = round6(coef[0]);
  return { idx, coef };
}

export const score = (m: Model, F: number[][], i: number): number => {
  let z = m.coef[0];
  for (let k = 0; k < m.idx.length; k++) z += m.coef[k + 1] * F[i][m.idx[k]];
  return sig(z);
};

export const scoreAll = (m: Model, F: number[][]): number[] => F.map((_, i) => score(m, F, i));

/** Six equal listing-date blocks over the full snapshot; undated rows sort last. */
export function walkBlocks(s: Snap): number[] {
  const idx = s.protocols.map((_, i) => i);
  idx.sort((a, b) => {
    const la = s.protocols[a].listed_at ? Date.parse(s.protocols[a].listed_at!) : Infinity;
    const lb = s.protocols[b].listed_at ? Date.parse(s.protocols[b].listed_at!) : Infinity;
    if (la !== lb) return la - lb;
    return s.protocols[a].slug.localeCompare(s.protocols[b].slug);
  });
  const blk = new Array(s.protocols.length).fill(0);
  idx.forEach((r, k) => {
    blk[r] = Math.min(5, Math.floor((k * 6) / s.protocols.length));
  });
  return blk;
}

/** Column indices for the first k population terms (k = 6 is the base design). */
export const baseIdx = (k = BASE_TERMS.length): number[] =>
  Array.from({ length: k }, (_, i) => i);

export const fullIdx = (d: Design): number[] => d.F[0].map((_, i) => i);

/** 5-fold CV on fnv1a(slug) over the grid; the lambda with the lowest held-out Brier ships. */
export function pickLambda(s: Snap, d: Design): { lambda: number; curve: [number, number][] } {
  const ids = d.rows.map((_, i) => i);
  const fold = d.rows.map((p) => fnv1a(p.slug) % 5);
  const idx = fullIdx(d);
  const curve: [number, number][] = L2_GRID.map((l2) => {
    let sum = 0;
    let n = 0;
    for (let f = 0; f < 5; f++) {
      const tr = ids.filter((i) => fold[i] !== f);
      const te = ids.filter((i) => fold[i] === f);
      const m = fitModel(d.F, d.y, tr, idx, l2);
      const p = te.map((i) => score(m, d.F, i));
      sum += brier(p, te.map((i) => d.y[i])) * te.length;
      n += te.length;
    }
    return [l2, Number((sum / n).toFixed(6))] as [number, number];
  });
  const best = curve.reduce((a, b) => (b[1] < a[1] ? b : a));
  return { lambda: best[0], curve };
}

const shuffle = (a: number[], rnd: () => number): number[] => {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = out[i];
    out[i] = out[j];
    out[j] = t;
  }
  return out;
};

export interface TermDelta {
  term: string;
  d_brier: number;
  d_auc: number;
  wins: number;
  runs: number;
  verdict: 'kept' | 'out';
}

export interface SplitResult {
  runs: number;
  train: number;
  test: number;
  base: { brier: number; auc: number };
  prior: { brier: number; auc: number };
  placebo: { brier: number; auc: number };
  delta_brier: number;
  delta_auc: number;
  wins: number;
  se: number;
  floor: number;
  terms: TermDelta[];
}

/**
 * The experiment the entry turns on: 300 seeded 70/30 splits, four fits per split — the base
 * design, the design plus the category block, the base plus a placebo column, and the base with
 * one population term removed. Same rows in, same rows out.
 */
export function compare(s: Snap, d: Design, l2: number, runs = SPLIT_RUNS): SplitResult {
  const n = d.rows.length;
  const cut = Math.floor(n * TRAIN_SHARE);
  const ids = d.rows.map((_, i) => i);
  const rnd = lcg(SPLIT_SEED);
  const noise = lcg(SPLIT_SEED ^ 0x5bd1e995);
  const placebo = d.rows.map(() => noise() * 2 - 1);

  const base = baseIdx();
  const full = fullIdx(d);
  const dummies = d.names.map((_, i) => i).filter((i) => d.names[i].startsWith('cat:'));

  const Fp = d.F.map((row, i) => [...row, placebo[i]]);
  const plc = placeIdx(d);

  const acc = {
    base_brier: 0, base_auc: 0, prior_brier: 0, prior_auc: 0, plc_brier: 0, plc_auc: 0,
  };
  const deltas: number[] = [];
  const plcDelta: number[] = [];
  const termDelta = new Map<string, number[]>();
  const termAuc = new Map<string, number[]>();
  const terms = ['ln_tvl', 'ln_age', 'growth', 'ln_chains', 'cat_prior'];
  for (const t of terms) {
    termDelta.set(t, []);
    termAuc.set(t, []);
  }

  for (let run = 0; run < runs; run++) {
    const order = shuffle(ids, rnd);
    const tr = order.slice(0, cut);
    const te = order.slice(cut);

    const mBase = fitModel(d.F, d.y, tr, base, l2);
    const mPrior = fitModel(d.F, d.y, tr, full, l2);
    const mPlc = fitModel(Fp, d.y, tr, [...base, plc], l2);

    const yTe = te.map((i) => d.y[i]);
    const pB = te.map((i) => score(mBase, d.F, i));
    const pP = te.map((i) => score(mPrior, d.F, i));
    const pL = te.map((i) => score(mPlc, Fp, i));

    acc.base_brier += brier(pB, yTe);
    acc.base_auc += auc(pB, yTe);
    acc.prior_brier += brier(pP, yTe);
    acc.prior_auc += auc(pP, yTe);
    acc.plc_brier += brier(pL, yTe);
    acc.plc_auc += auc(pL, yTe);

    const dB = brier(pP, yTe) - brier(pB, yTe);
    deltas.push(dB);
    plcDelta.push(brier(pL, yTe) - brier(pB, yTe));

    for (const t of terms) {
      let idx: number[];
      if (t === 'cat_prior') {
        idx = full.filter((i) => !dummies.includes(i));
      } else {
        const at = d.names.indexOf(t);
        idx = full.filter((i) => i !== at);
      }
      const m = fitModel(d.F, d.y, tr, idx, l2);
      const p = te.map((i) => score(m, d.F, i));
      const b = brier(p, yTe);
      termDelta.get(t)!.push(brier(pP, yTe) - b);
      termAuc.get(t)!.push(auc(pP, yTe) - auc(p, yTe));
    }
  }

  const meanOf = (a: number[]): number => a.reduce((x, z) => x + z, 0) / Math.max(a.length, 1);
  const seOf = (a: number[]): number => sd(a) / Math.sqrt(Math.max(a.length, 1));

  const floor = Number(Math.max(0.0002, Math.abs(meanOf(plcDelta)) + 1.96 * seOf(plcDelta)).toFixed(6));
  const rows: TermDelta[] = terms.map((t) => {
    const dd = termDelta.get(t)!;
    const da = termAuc.get(t)!;
    const dB = meanOf(dd);
    const wins = dd.filter((v) => v < 0).length;
    return {
      term: t,
      d_brier: Number(dB.toFixed(6)),
      d_auc: Number(meanOf(da).toFixed(6)),
      wins,
      runs,
      verdict: dB < -floor && wins >= Math.ceil(runs * 0.6) ? 'kept' : 'out',
    };
  });

  return {
    runs,
    train: cut,
    test: n - cut,
    base: { brier: Number((acc.base_brier / runs).toFixed(6)), auc: Number((acc.base_auc / runs).toFixed(6)) },
    prior: { brier: Number((acc.prior_brier / runs).toFixed(6)), auc: Number((acc.prior_auc / runs).toFixed(6)) },
    placebo: { brier: Number((acc.plc_brier / runs).toFixed(6)), auc: Number((acc.plc_auc / runs).toFixed(6)) },
    delta_brier: Number(meanOf(deltas).toFixed(6)),
    delta_auc: Number((acc.prior_auc / runs - acc.base_auc / runs).toFixed(6)),
    wins: deltas.filter((v) => v < 0).length,
    se: Number(seOf(deltas).toFixed(6)),
    floor,
    terms: rows,
  };
}

/** The placebo column sits after the six population terms, one column of hash noise. */
const placeIdx = (d: Design): number => d.names.length;

export interface EraSplit {
  train_n: number;
  test_n: number;
  auc: number;
  prior_auc: number;
  cut: string;
}

/**
 * Walk-forward across the calendar: fit on rows listed before the cut, score the ones after it.
 * One split only, so it is reported beside the random-split AUC, never instead of it.
 */
export function eraSplit(s: Snap, d: Design, l2: number, cut = '2024-01-01'): EraSplit {
  const tr: number[] = [];
  const te: number[] = [];
  d.rows.forEach((p, i) => {
    if (p.listed_at === null) return;
    if (p.listed_at < cut) tr.push(i);
    else te.push(i);
  });
  const yTe = te.map((i) => d.y[i]);
  const mBase = fitModel(d.F, d.y, tr, baseIdx(), l2);
  const mPrior = fitModel(d.F, d.y, tr, fullIdx(d), l2);
  return {
    train_n: tr.length,
    test_n: te.length,
    auc: Number(auc(te.map((i) => score(mBase, d.F, i)), yTe).toFixed(6)),
    prior_auc: Number(auc(te.map((i) => score(mPrior, d.F, i)), yTe).toFixed(6)),
    cut,
  };
}

export interface CatShift {
  category: string;
  n: number;
  base: number;
  prior: number;
  shift: number;
  coef: number;
}

/** What the block does to the pre-token rows: mean P(token), base design vs prior design. */
export function catShifts(s: Snap, d: Design, base: Model, prior: Model): CatShift[] {
  const g = new Map<string, { n: number; b: number; p: number }>();
  const off = new Map<string, number>();
  prior.idx.forEach((j, k) => {
    const name = d.names[j];
    if (name.startsWith('cat:')) off.set(name.slice(4), prior.coef[k + 1]);
  });
  d.rows.forEach((p, i) => {
    if (hasToken(p)) return;
    const b = score(base, d.F, i);
    const q = score(prior, d.F, i);
    const e = g.get(p.category) ?? { n: 0, b: 0, p: 0 };
    e.n += 1;
    e.b += b;
    e.p += q;
    g.set(p.category, e);
  });
  // shift is the difference of the two numbers the table prints, not of the unrounded means:
  // otherwise a reader subtracting the displayed columns can be off by 0.0001.
  return [...g.entries()]
    .map(([category, v]) => {
      const base = Number((v.b / v.n).toFixed(4));
      const prior = Number((v.p / v.n).toFixed(4));
      return {
        category,
        n: v.n,
        base,
        prior,
        shift: Number((prior - base).toFixed(4)),
        coef: off.get(category) ?? 0,
      };
    })
    .sort((a, b) => Math.abs(b.shift) - Math.abs(a.shift) || a.category.localeCompare(b.category));
}

/** Top-40 agreement between the two odds designs on the admitted rows, and the rank move count. */
export function overlap(
  scored: { slug: string; base: number; prior: number }[],
  k = 40,
): { overlap: number; moved: number; total: number; top: number } {
  const rank = (key: 'base' | 'prior'): string[] =>
    [...scored].sort((a, b) => b[key] - a[key] || a.slug.localeCompare(b.slug)).slice(0, k).map((r) => r.slug);
  const a = new Set(rank('base'));
  const b = rank('prior');
  const both = b.filter((s) => a.has(s)).length;
  const rb = new Map([...scored].sort((x, y) => y.base - x.base).map((r, i) => [r.slug, i]));
  const rp = new Map([...scored].sort((x, y) => y.prior - x.prior).map((r, i) => [r.slug, i]));
  const moved = scored.filter((r) => rb.get(r.slug) !== rp.get(r.slug)).length;
  return { overlap: both, moved, total: scored.length, top: k };
}

/** Full-population fits: the coefficients that ship and rank the board. */
export function fitAll(s: Snap, d: Design, l2: number): { base: Model; prior: Model } {
  const all = d.rows.map((_, i) => i);
  return {
    base: fitModel(d.F, d.y, all, baseIdx(), l2),
    prior: fitModel(d.F, d.y, all, fullIdx(d), l2),
  };
}
