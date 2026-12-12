// Token Radar v36 — the held-out apparatus behind the odds stage.
//
// Every figure here is measured at build time from the sealed snapshot, on
// rows the fit did not see; none is typed in. Four questions, four answers:
//
//   calibration  when the model says 30%, does 30% of those rows carry a token?
//                Ten equal-count deciles of one seeded 70/30 split, predicted
//                against realised, with the counts printed.
//   the band     the middle half of the held-out predictions (P25-P75), and
//                what it actually covers: the predicted token mass inside it
//                against the realised token share, as measured percentages.
//   leave one out  each of the seven shipped terms removed from the full design
//                and refitted over many splits: mean dBrier and dAUC, the
//                spread, the splits won, and a verdict by the same floor rule
//                the headline table uses.
//   folds        repeated 5-fold (20 repeats) for a mean +- spread, and a
//                nested 5-fold that picks lambda inside every outer training
//                set, against the fixed lambda on the same outer folds.
//
// The era split is the odds stage's own walk-forward, reported beside the
// random-split level, never instead of it: one cut, both designs lower after
// it, so part of the level is era and the ordering is what transfers.

import { auc, brier, lcg, mean, sd } from './stat.ts';
import { fitModel, score, L2_GRID, SPLIT_SEED, TRAIN_SHARE, type Design } from './odds.ts';

export const HELD_RUNS = 60;
export const FOLD_REPEATS = 20;
export const FOLD_K = 5;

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

export interface CalBin {
  n: number;
  pred: number;
  real: number;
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

export interface LooRow {
  term: string;
  d_brier: number;
  d_auc: number;
  spread: number;
  wins: number;
  verdict: 'kept' | 'rejected';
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

export interface Held {
  runs: number;
  train: number;
  test: number;
  cal: CalBin[];
  band: Band;
  loo: LooRow[];
  folds: Folds;
}

const fullIdxOf = (d: Design): number[] => d.F[0].map((_, i) => i);

export function heldOut(d: Design, l2: number, floor: number, runs = HELD_RUNS): Held {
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

  // Deciles: ten equal-count buckets by predicted odds, predicted vs realised.
  const byP = te.map((_, k) => k).sort((a, b) => ps[a] - ps[b] || a - b);
  const cal: CalBin[] = [];
  for (let b = 0; b < 10; b++) {
    const part = byP.slice(Math.floor((b * byP.length) / 10), Math.floor(((b + 1) * byP.length) / 10));
    if (!part.length) continue;
    cal.push({ n: part.length, pred: r4(mean(part.map((k) => ps[k]))), real: r4(mean(part.map((k) => ys[k]))) });
  }

  // The middle half of the predictions, and what it actually covers.
  const sortedP = [...ps].sort((a, b) => a - b);
  const q = (t: number): number => sortedP[Math.min(sortedP.length - 1, Math.floor(t * (sortedP.length - 1)))];
  const lo = q(0.25);
  const hi = q(0.75);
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

  // Leave one term out, seven times per split, against the full design's score.
  const dummies = d.names.map((_, i) => i).filter((i) => d.names[i].startsWith('cat:'));
  const terms = ['ln_tvl', 'ln_age', 'undated', 'growth', 'ln_chains', 'watch', 'cat_prior'];
  const pruned = new Map<string, number[]>(terms.map((t) => [
    t,
    t === 'cat_prior' ? full.filter((i) => !dummies.includes(i)) : full.filter((i) => i !== d.names.indexOf(t)),
  ]));
  const dB = new Map<string, number[]>(terms.map((t) => [t, []]));
  const dA = new Map<string, number[]>(terms.map((t) => [t, []]));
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
      verdict: mB < -floor && wins >= Math.ceil(runs * 0.6) ? 'kept' : 'rejected',
    };
  });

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

  return { runs, train: cut, test: n - cut, cal, band, loo, folds };
}
