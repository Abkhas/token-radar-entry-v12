// Token Radar v36 — the held-out apparatus behind the odds stage.
//
// Every figure here is measured at build time from the sealed snapshot, on
// rows the fit did not see; none is typed in. Six questions, six answers:
//
//   calibration  when the model says 30%, does 30% of those rows carry a token?
//                Ten equal-count deciles of one seeded 70/30 split, predicted
//                against realised, with the counts printed; the slope of
//                logit(real) on logit(pred) and the expected calibration error
//                summarise the table (a slope above 1 means the predictions are
//                too flat, an ECE is the count-weighted mean gap).
//   the band     the middle half of the held-out predictions (P25-P75), and
//                what it actually covers: the predicted token mass inside it
//                against the realised token share, as measured percentages.
//   the value band  the shipped rank range perturbs worth by a fixed 0.18 in
//                log and the odds by a fixed 0.02; here that construction is
//                measured against the 87 priced rows (LOO worth x odds) next to
//                one built from the residual quantiles themselves, calibration
//                half for the multipliers and the other half for the coverage.
//   the sigmas   what the two fixed constants should have been: the spread of
//                the value log-residual, and the spread of the odds logit across
//                the refits.
//   leave one out  every shipped column removed from the full design and
//                refitted over many splits: the six population terms, each of
//                the five category dummies, and the block: mean dBrier and dAUC,
//                the spread, the splits won, and a verdict by the same floor
//                rule the headline table uses.
//   folds        repeated 5-fold (20 repeats) for a mean +- spread, and a
//                nested 5-fold that picks lambda inside every outer training
//                set, against the fixed lambda on the same outer folds.
//
// The era cuts are the odds stage's own walk-forward, reported beside the
// random-split level, never instead of it: several calendar cuts at once,
// because one cut on its own reads as a trend and the cuts are not monotone.

import { auc, brier, lcg, logistic, mean, medianEven, quantile, sd } from './stat.ts';
import { baseIdx, fitModel, score, L2_GRID, SPLIT_SEED, TRAIN_SHARE, type Design } from './odds.ts';
import type { PeerRow } from './value.ts';

export const HELD_RUNS = 60;
export const FOLD_REPEATS = 20;
export const FOLD_K = 5;
export const ERA_CUTS = ['2023-01-01', '2024-01-01', '2025-01-01', '2026-01-01'];

/** The two normal quantiles the shipped rank range was drawn at. */
const Z50 = 0.6744897501960817;
const Z80 = 1.2815515655446004;
/** The shipped rank-range constants, kept here so the measurement can name them. */
const SHIPPED_SIGMA_V = 0.18;
const SHIPPED_SIGMA_O = 0.02;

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
const r4 = (x: number): number => Number(x.toFixed(4));
const pct1 = (x: number): number => Number((100 * x).toFixed(1));

export interface CalBin {
  n: number;
  pred: number;
  real: number;
  /** real minus predicted: negative means the decile was overconfident. */
  gap: number;
}

export interface Cal {
  /** logistic slope on the rows themselves: 1 is calibrated, < 1 overconfident, > 1 too flat. */
  slope: number;
  intercept: number;
  /** the same slope fitted to the ten decile points (top decile clamped at 0.999). */
  slope_decile: number;
  /** expected calibration error, equal-width bins. */
  ece: number;
  /** expected calibration error over the equal-count deciles. */
  ece_decile: number;
}

export interface Band {
  lo: number;
  hi: number;
  n: number;
  pred: number;
  real: number;
  pos_pct: number;
  exp_pct: number;
}

export interface SigBand {
  n: number;
  /** spread of ln(actual) - ln(LOO worth x odds) over the priced rows. */
  sd_v: number;
  /** spread of the odds logit across the refits, and what it is in probability at p = .5. */
  sd_odds: number;
  sd_odds_p: number;
  /** the shipped construction (0.18 in log, 0.02 in probability), coverage over all priced rows. */
  cover: { p50: number; p80: number };
  /** the same shipped construction, coverage on the measurement half only. */
  coverHalf: { p50: number; p80: number };
  /** the measured construction: multipliers from the calibration half, coverage on the other half. */
  half: { p50: number; p80: number };
  mult: { lo50: number; hi50: number; lo80: number; hi80: number };
}

export interface LooRow {
  term: string;
  d_brier: number;
  d_auc: number;
  spread: number;
  wins: number;
  verdict: 'kept' | 'out';
}

export interface Folds {
  repeats: number;
  k: number;
  mean: number;
  sd: number;
  nested: number;
  fixed: number;
  picked: number[];
}

export interface EraRow {
  cut: string;
  train: number;
  test: number;
  base: number;
  prior: number;
}

export interface Held {
  runs: number;
  train: number;
  test: number;
  cal: CalBin[];
  calib: Cal;
  band: Band;
  sig: SigBand;
  loo: LooRow[];
  /** cat_block minus the sum of the five cat:* leaves: the dummies' interaction in one refit. */
  cat: { block: number; leaves: number; gap: number };
  folds: Folds;
  era: EraRow[];
}

const fullIdxOf = (d: Design): number[] => d.F[0].map((_, i) => i);
const clamp01 = (p: number): number => Math.min(0.999, Math.max(0.001, p));
const logit = (p: number): number => Math.log(clamp01(p) / (1 - clamp01(p)));

export function heldOut(d: Design, l2: number, floor: number, runs = HELD_RUNS, priced?: PeerRow[]): Held {
  const n = d.rows.length;
  const cut = Math.floor(n * TRAIN_SHARE);
  const ids = d.rows.map((_, i) => i);
  const full = fullIdxOf(d);

  // One seeded held-out split, the same shape the headline Brier uses.
  const order = shuffle(ids, lcg(SPLIT_SEED));
  const tr = order.slice(0, cut);
  const te = order.slice(cut);
  const model = fitModel(d.F, d.y, tr, full, l2);
  const ps = te.map((i) => score(model, d.F, i));
  const ys = te.map((i) => d.y[i]);

  // Deciles: ten equal-count buckets by predicted odds, predicted vs realised,
  // with the signed gap so over- and under-confidence are both readable.
  const byP = te.map((_, k) => k).sort((a, b) => ps[a] - ps[b] || a - b);
  const cal: CalBin[] = [];
  for (let b = 0; b < 10; b++) {
    const part = byP.slice(Math.floor((b * byP.length) / 10), Math.floor(((b + 1) * byP.length) / 10));
    if (!part.length) continue;
    const pred = r4(mean(part.map((k) => ps[k])));
    const real = r4(mean(part.map((k) => ys[k])));
    cal.push({ n: part.length, pred, real, gap: r4(real - pred) });
  }
  // Slope of logit(real) on logit(pred): 1 is calibrated, >1 means the spread
  // is too narrow, <1 too wide. ECE is count-weighted |gap| over the deciles.
  const lx = ps.map((p) => [1, logit(p)]);
  const cb = logistic(lx, ys, 0, 25);
  // The same fit on the decile points, weighted by count (the top decile's real is
  // 1.0, so its logit is the 0.999 clamp; the unclamped fit drops that point instead).
  const wMean = (v: number[], w: number[]): number => v.reduce((a, x, i) => a + w[i] * x, 0) / w.reduce((a, b) => a + b, 0);
  const cx = cal.map((c) => logit(c.pred));
  const cy = cal.map((c) => logit(c.real));
  const cw = cal.map((c) => c.n);
  const mx = wMean(cx, cw);
  const my = wMean(cy, cw);
  const slopeDec = cx.reduce((a, x, i) => a + cw[i] * (x - mx) * (cy[i] - my), 0) /
    cx.reduce((a, x, i) => a + cw[i] * (x - mx) ** 2, 0);
  const ew = [] as { n: number; pred: number; real: number }[];
  for (let b = 0; b < 10; b++) {
    const part = te.map((_, k) => k).filter((k) => (b === 0 ? ps[k] <= (b + 1) / 10 : ps[k] > b / 10 && ps[k] <= (b + 1) / 10));
    if (!part.length) continue;
    ew.push({
      n: part.length,
      pred: mean(part.map((k) => ps[k])),
      real: mean(part.map((k) => ys[k])),
    });
  }
  const calib: Cal = {
    slope: r4(cb[1]),
    intercept: r4(cb[0]),
    slope_decile: r4(slopeDec),
    ece: r4(ew.reduce((s, c) => s + c.n * Math.abs(c.real - c.pred), 0) / Math.max(te.length, 1)),
    ece_decile: r4(cal.reduce((s, c) => s + c.n * Math.abs(c.real - c.pred), 0) / Math.max(te.length, 1)),
  };

  // The middle 80% of the predictions, and what it actually covers.
  const sortedP = [...ps].sort((a, b) => a - b);
  const q = (t: number): number => sortedP[Math.min(sortedP.length - 1, Math.floor(t * (sortedP.length - 1)))];
  // The 80% interval is the 10th and 90th percentiles, so the names say which one it is.
  const lo = q(0.10);
  const hi = q(0.90);
  const inside = te.map((_, k) => k).filter((k) => ps[k] >= lo && ps[k] <= hi);
  const posAll = ys.reduce((a, b) => a + b, 0);
  const posIn = inside.reduce((a, k) => a + ys[k], 0);
  const pAll = ps.reduce((a, b) => a + b, 0);
  const pIn = inside.reduce((a, k) => a + ps[k], 0);
  const band: Band = {
    lo: r4(lo),
    hi: r4(hi),
    n: inside.length,
    pred: r4(pIn / Math.max(inside.length, 1)),
    real: r4(mean(inside.map((k) => ys[k]))),
    pos_pct: Number((100 * posIn / Math.max(posAll, 1)).toFixed(1)),
    exp_pct: Number((100 * pIn / Math.max(pAll, 1e-12)).toFixed(1)),
  };

  // Leave one out, column by column: the eleven shipped columns (six
  // population terms, five category dummies) plus the block, against the full
  // design's score. Twelve fits per split.
  const dummies = d.names.map((_, i) => i).filter((i) => d.names[i].startsWith('cat:'));
  const terms = ['ln_tvl', 'ln_age', 'undated', 'growth', 'ln_chains', 'watch',
    ...dummies.map((i) => d.names[i]), 'cat_block'];
  const pruned = new Map<string, number[]>(terms.map((t) => [
    t,
    t === 'cat_block' ? full.filter((i) => !dummies.includes(i)) : full.filter((i) => i !== d.names.indexOf(t)),
  ]));
  const dB = new Map<string, number[]>(terms.map((t) => [t, []]));
  const dA = new Map<string, number[]>(terms.map((t) => [t, []]));
  const logits: number[][] = d.rows.map(() => []);
  const rnd = lcg(SPLIT_SEED ^ 0x9e3779b9);
  for (let run = 0; run < runs; run++) {
    const ord = shuffle(ids, rnd);
    const tr2 = ord.slice(0, cut);
    const te2 = ord.slice(cut);
    const y2 = te2.map((i) => d.y[i]);
    const mf = fitModel(d.F, d.y, tr2, full, l2);
    const pf = te2.map((i) => score(mf, d.F, i));
    const bf = brier(pf, y2);
    const af = auc(pf, y2);
    for (let i = 0; i < n; i++) logits[i].push(logit(score(mf, d.F, i)));
    for (const t of terms) {
      const m = fitModel(d.F, d.y, tr2, pruned.get(t)!, l2);
      const pp = te2.map((i) => score(m, d.F, i));
      dB.get(t)!.push(bf - brier(pp, y2));
      dA.get(t)!.push(af - auc(pp, y2));
    }
  }
  // Same convention as the headline term table: dBrier negative means the term helps.
  const loo: LooRow[] = terms.map((t) => {
    const dd = dB.get(t)!;
    const mB = mean(dd);
    const wins = dd.filter((v) => v < 0).length;
    return {
      term: t,
      d_brier: Number(mB.toFixed(6)),
      d_auc: Number(mean(dA.get(t)!).toFixed(6)),
      spread: Number(sd(dd).toFixed(6)),
      wins,
      verdict: mB < -floor && wins >= Math.ceil(runs * 0.6) ? 'kept' : 'out',
    };
  });

  // The value band, measured. Each priced row pairs its leave-one-out worth
  // with the odds this split's fit gives it; the residual is in log.
  // The odds at a priced row can be in-sample (that row may carry a token and
  // be part of the odds fit), so this measures the band's arithmetic, not a
  // second held-out score - the honest half is that the coverage is measured
  // on rows the multipliers never saw.
  const pr = (priced ?? []).map((p) => {
    const at = d.rows.findIndex((x) => x.slug === p.slug);
    const odds = at < 0 ? 0.5 : score(model, d.F, at);
    return { pred: p.pred, actual: p.actual, odds, lnr: Math.log(p.actual) - Math.log(p.pred * odds) };
  });
  const calHalf = pr.filter((_, i) => i % 2 === 0);
  const meaHalf = pr.filter((_, i) => i % 2 === 1);
  const rs = calHalf.map((x) => x.lnr);
  const mult = {
    lo50: Math.exp(quantile(rs, 0.25)), hi50: Math.exp(quantile(rs, 0.75)),
    lo80: Math.exp(quantile(rs, 0.10)), hi80: Math.exp(quantile(rs, 0.90)),
  };
  const share = (rows: typeof pr, inside: (x: typeof pr[number]) => boolean): number =>
    rows.length ? pct1(rows.filter(inside).length / rows.length) : 0;
  const measured = (rows: typeof pr, loM: number, hiM: number): number =>
    share(rows, (x) => x.lnr >= Math.log(loM) && x.lnr <= Math.log(hiM));
  // The shipped construction, row by row: worth x exp(+-z 0.18), odds +- z 0.02
  // in probability, clamped the way the rank range clamps it.
  const shipped = (rows: typeof pr, z: number): number =>
    share(rows, (x) => {
      const down = -SHIPPED_SIGMA_V * z + Math.log(Math.max(0.001, x.odds - SHIPPED_SIGMA_O * z) / x.odds);
      const up = SHIPPED_SIGMA_V * z + Math.log(Math.min(0.999, x.odds + SHIPPED_SIGMA_O * z) / x.odds);
      return x.lnr >= down && x.lnr <= up;
    });
  const sdOddsRow = d.rows.map((_, i) => sd(logits[i]));
  const sig: SigBand = {
    n: pr.length,
    sd_v: r4(sd(pr.map((x) => x.lnr))),
    sd_odds: r4(medianEven(sdOddsRow)),
    sd_odds_p: r4(0.25 * medianEven(sdOddsRow)),
    cover: { p50: shipped(pr, Z50), p80: shipped(pr, Z80) },
    coverHalf: { p50: shipped(meaHalf, Z50), p80: shipped(meaHalf, Z80) },
    half: { p50: measured(meaHalf, mult.lo50, mult.hi50), p80: measured(meaHalf, mult.lo80, mult.hi80) },
    mult: {
      lo50: r4(mult.lo50), hi50: r4(mult.hi50), lo80: r4(mult.lo80), hi80: r4(mult.hi80),
    },
  };

  // Repeated 5-fold: 20 shuffles, one mean Brier each, then mean +- spread.
  const repB: number[] = [];
  for (let rep = 0; rep < FOLD_REPEATS; rep++) {
    const ord = shuffle(ids, lcg(SPLIT_SEED + rep * 7919));
    let sum = 0;
    for (let f = 0; f < FOLD_K; f++) {
      const trf = ord.filter((_, k) => k % FOLD_K !== f);
      const tef = ord.filter((_, k) => k % FOLD_K === f);
      const m = fitModel(d.F, d.y, trf, full, l2);
      sum += brier(tef.map((i) => score(m, d.F, i)), tef.map((i) => d.y[i])) * tef.length;
    }
    repB.push(sum / n);
  }

  // Nested 5-fold: lambda picked by an inner 5-fold inside each outer train.
  const outer = shuffle(ids, lcg(SPLIT_SEED ^ 0x51ed270b));
  let nestedSum = 0;
  let fixedSum = 0;
  const picked: number[] = [];
  for (let f = 0; f < FOLD_K; f++) {
    const trO = outer.filter((_, k) => k % FOLD_K !== f);
    const teO = outer.filter((_, k) => k % FOLD_K === f);
    const yO = teO.map((i) => d.y[i]);
    let best = { l: l2, b: Infinity };
    for (const cand of L2_GRID) {
      const inner = shuffle(trO, lcg(SPLIT_SEED + f * 104729 + cand * 1009));
      let bsum = 0;
      for (let g = 0; g < FOLD_K; g++) {
        const tri = inner.filter((_, k) => k % FOLD_K !== g);
        const tei = inner.filter((_, k) => k % FOLD_K === g);
        const m = fitModel(d.F, d.y, tri, full, cand);
        bsum += brier(tei.map((i) => score(m, d.F, i)), tei.map((i) => d.y[i])) * tei.length;
      }
      if (bsum < best.b) best = { l: cand, b: bsum };
    }
    picked.push(best.l);
    const mn = fitModel(d.F, d.y, trO, full, best.l);
    nestedSum += brier(teO.map((i) => score(mn, d.F, i)), yO) * teO.length;
    const mf = fitModel(d.F, d.y, trO, full, l2);
    fixedSum += brier(teO.map((i) => score(mf, d.F, i)), yO) * teO.length;
  }
  const folds: Folds = {
    repeats: FOLD_REPEATS,
    k: FOLD_K,
    mean: Number(mean(repB).toFixed(6)),
    sd: Number(sd(repB).toFixed(6)),
    nested: Number((nestedSum / n).toFixed(6)),
    fixed: Number((fixedSum / n).toFixed(6)),
    picked,
  };

  // Calendar cuts, all of them: fit on rows listed before the cut, score the
  // rows after. A single cut reads as a trend; four cuts show it is not one.
  const era: EraRow[] = ERA_CUTS.map((c) => {
    const trC: number[] = [];
    const teC: number[] = [];
    d.rows.forEach((p, i) => {
      if (p.listed_at === null) return;
      if (p.listed_at < c) trC.push(i);
      else teC.push(i);
    });
    const yC = teC.map((i) => d.y[i]);
    const mB = fitModel(d.F, d.y, trC, baseIdx(), l2);
    const mP = fitModel(d.F, d.y, trC, full, l2);
    return {
      cut: c,
      train: trC.length,
      test: teC.length,
      base: r4(auc(teC.map((i) => score(mB, d.F, i)), yC)),
      prior: r4(auc(teC.map((i) => score(mP, d.F, i)), yC)),
    };
  });

  // The block row prunes all five dummies in one refit; the five leaf rows prune one at a time
  // with the other four still in. Their sums differ by exactly the dummies' interaction, so the
  // page can print the block and the leaves as reconciled rather than contradictory.
  const catLeaves = loo.filter((t) => t.term.startsWith('cat:'));
  const catBlock = loo.find((t) => t.term === 'cat_block')!;
  const cat = {
    block: catBlock.d_brier,
    leaves: Number(catLeaves.reduce((a, t) => a + t.d_brier, 0).toFixed(6)),
    gap: Number((catBlock.d_brier - catLeaves.reduce((a, t) => a + t.d_brier, 0)).toFixed(6)),
  };

  return { runs, train: cut, test: n - cut, cal, calib, band, sig, loo, cat, folds, era };
}
