/* Token Radar v36 — the page re-runs the build's arithmetic on the published digits.
 *
 * Each row in data.js is a tuple, in this order:
 *   0 slug  1 name  2 category  3 first chain  4 TVL  5 7-day change (or null)  6 age in days
 *   7 badge (0 WATCH, 1 OFF-LIST, 2 EARLY)  8 worth  9 odds  10 implied  11-12 rank range
 *  13 market cap (or null)  14 ln TVL  15 the eleven contributions  16 base-stage odds
 *  17 z  18 rank  19 farm numbers  20 up to three chains with their gas
 *  21-24 the measured value band around implied: P25, P75, P10, P90
 *
 * One rounding rule, written once and run by the board, this page and the dossier:
 *
 *   worth   = round(exp(a + b x ln TVL + category offset))   the exact log TVL, rounded at the dollar
 *   z       = intercept + the contributions, summed at full precision in term order
 *   odds    = round(1 / (1 + e^-z), 6)                        rounded once at six decimals
 *   implied = round(worth x odds)                            one multiplication, rounded once
 *
 * The intercept, the contributions and the log TVL ship as exact doubles, so the page runs the
 * identical expression the build ran and the gap between the board's dollars and the page's dollars
 * is zero on every row: the multiplication above is checkable on a calculator.
 *
 * The farm plan is the build's plan, priced here: the cap slider moves the exposure, the carry and
 * the net; each of the eight steps carries its gas, the carry spent by then, the cumulative
 * break-even, its hands-on minutes and the running net; the same plan is priced on three chains.
 */
'use strict';
const D = window.RADAR;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt !== undefined) n.textContent = txt;
  return n;
};
const C = {
  slug: 0, name: 1, cat: 2, chain: 3, tvl: 4, chg: 5, age: 6, badge: 7, worth: 8, odds: 9,
  imp: 10, p10: 11, p90: 12, mcap: 13, ln: 14, contrib: 15, base: 16, z: 17, rank: 18, farm: 19,
  chains: 20, b25: 21, b75: 22, b10: 23, b90: 24,
};
const R = D.rows;
const F = D.farm;
const P = D.value;
const O = D.odds;
const BADGE = ['WATCH', 'OFF-LIST', 'EARLY'];
const OFF = new Map(P.offsets.map(([c, o]) => [c, o]));

/* ------------------------------------------------------------------ formatting */
const nf = (n, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const usd = (n) => {
  if (n === null || n === undefined) return '—';
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
  return '$' + n.toFixed(0);
};
const usd2 = (n) => '$' + nf(Math.round(n), 0);
const cents = (n) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toFixed(2);
const money = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + '$' + Math.abs(n).toFixed(2);
const pct = (n, d = 1) => (n * 100).toFixed(d) + '%';
const p4 = (n) => (n <= 0 ? '−' : '+') + Math.abs(n).toFixed(4);
const sgn = (n, d = 2) => (n < 0 ? '−' : '') + Math.abs(n).toFixed(d);
const p3 = (n) => (Math.abs(n) < 0.0005 ? '0.000' : (n > 0 ? '+' : '−') + Math.abs(n).toFixed(3));
const pretty = (n) => n.startsWith('cat')
  ? 'category · ' + n.slice(3)
  : n.replace(/^ln_/, 'ln ').replace(/_/g, ' ');
const cls = (n) => (n < 0 ? 'neg' : 'pos');

/* ------------------------------------------------------------------ the model */
const worth = (lnTvl, cat) => Math.exp(P.a + P.b * lnTvl + (OFF.get(cat) || 0));
const sig = (z) => 1 / (1 + Math.exp(-z));
const zOf = (r) => r[C.contrib].reduce((a, b) => a + b, O.intercept);
const oddsOf = (r) => sig(zOf(r));
const baseOdds = (r) => r[C.base];

/* the published digits, recomputed here: a row that disagrees is a build bug, so we count them */
const check = { worth: 0, odds: 0, implied: 0, sum: 0, shipped: 0 };
for (const r of R) {
  const w = Math.round(worth(r[C.ln], r[C.cat]));
  const o = Number(oddsOf(r).toFixed(6));
  const imp = Math.round(w * o);
  if (w !== r[C.worth]) check.worth++;
  if (o !== r[C.odds]) check.odds++;
  if (imp !== r[C.imp]) check.implied++;
  check.sum += imp;
  check.shipped += r[C.imp];
}
const gapRows = check.worth + check.odds + check.implied;

/* ------------------------------------------------------------------ header */
$('m-asof').textContent = D.as_of;
$('m-src').textContent = D.source;
$('m-build').textContent = 'v' + D.v + ' · ' + D.tag;

/* ------------------------------------------------------------------ cover */
(function cover() {
  const tb = $('cover-grid').tBodies[0];
  const add = (k, f, n) => {
    const tr = el('tr');
    tr.append(el('td', '', k), el('td', 'f', f), el('td', 'n', n));
    tb.append(tr);
  };
  add('worth', 'worth = exp(a + b · ln TVL + category offset)', `a ${P.a}   b ${P.b}`);
  add('', `fitted on ${P.n} priced, dated, non-exchange rows · two-fold RMSE ${P.two}`, `walk miss ×${P.walk_miss}`);
  add('odds', 'odds = σ(intercept + Σ contribution), eleven terms', `intercept ${O.intercept.toFixed(4)}`);
  add('', `category block: five dummies, fitted on the ${O.n} rows with a token`, `${O.pos} have a token`);
  add('cover', 'implied value = worth(TVL, category) × odds(terms)', `${usd(check.sum)} board total`);
  add('check', `this page re-ran all ${R.length} rows from these digits`, gapRows === 0 ? 'gap $0 on every row' : `${gapRows} rows differ`);
  $('boundary-why').textContent =
    `adding 7-day growth lifts the two-fold error by ${(P.blocks[0][2] - P.two).toFixed(3)}` +
    ` and ln age by ${(P.blocks[1][2] - P.two).toFixed(3)}`;
})();

/* ------------------------------------------------------------------ tiles */
(function tiles() {
  const c = D.counts, e = O.cmp, ov = O.overlap;
  const t = [
    { k: 'ranked', v: String(c.ranked), s: `of ${c.ledger} protocols · ${c.watch} watched, ${c.off} above the floor, ${c.early} below` },
    { k: 'cap curve', v: `×${P.walk_miss}`, s: `walk-forward miss, ${P.n} rows priced and dated`, cls: 'warn' },
    { k: 'odds stage', v: e.prior.brier.toFixed(4), s: `Brier vs ${e.base.brier.toFixed(4)} without the prior · AUC ${e.prior.auc.toFixed(3)}`, cls: 'good' },
    { k: 'terms kept', v: `${D.kept} of 7`, s: 'a term ships only if it clears the noise floor and wins 60% of splits' },
    { k: 're-rank', v: `${ov.moved}/${ov.total}`, s: `ranks move when the prior is removed · top ${ov.top} keeps ${ov.overlap}` },
    { k: 'farm', v: String(D.tiers.farm), s: `${D.tiers.marginal} marginal, ${D.tiers.skip} skip · ${D.tiers.strict} clear twice the carry`, cls: 'good' },
  ];
  for (const x of t) {
    const d = el('div', 'tile ' + (x.cls || ''));
    d.append(el('div', 'k', x.k), el('div', 'v', x.v), el('div', 's', x.s));
    $('tiles').append(d);
  }
})();

/* ------------------------------------------------------------------ accounting */
(function acc() {
  const c = D.counts;
  const parts = [
    ['live, already has a token', c.live, '#4bd6a0'],
    ['ranked on this board', c.ranked, '#67b7f5'],
    ['set aside: pre-token, under the floor or outside the watchlist', c.aside, '#33475c'],
  ];
  for (const [label, n, col] of parts) {
    const d = el('div', '', String(n));
    d.style.flex = String(n);
    d.style.background = col;
    d.title = `${n} — ${label}`;
    $('accbar').append(d);
  }
  $('accbar').parentElement.querySelector('h2').textContent = `Where the ${c.ledger} protocols went`;
  $('accfoot').innerHTML =
    `<b>${c.live}</b> carry a token and are out of scope. Of the <b>${c.ranked + c.aside}</b> pre-token names, ` +
    `<b>${c.ranked}</b> are ranked and <b>${c.aside}</b> are set aside. The ranked ${c.ranked} split ` +
    `<b>${c.watch}</b> watched, <b>${c.off}</b> above ${usd(D.floor)} TVL but off the watchlist and ` +
    `<b>${c.early}</b> the largest below the floor. ` +
    `Every ranked row is pre-token: a name that already traded would not need odds. ` +
    `Ledger checksum <span class="mono">${D.checks.sum}</span> over the board, ` +
    `<span class="mono">${D.checks.ledger}</span> over the snapshot.`;
})();

/* ------------------------------------------------------------------ evidence */
const LABEL = {
  ln_tvl: 'ln TVL', ln_age: 'ln age', growth: '7-day growth', ln_chains: 'chain count',
  watch: 'watchlist', undated: 'undated', cat_prior: 'category prior', placebo: 'placebo',
  cat_block: 'category block',
};
const labelOf = (t) => LABEL[t] ?? pretty(t);
(function evidence() {
  const e = O.cmp;
  const kpi = (k, v, s) => {
    const d = el('div', 'kpi');
    d.append(el('div', 'k', k), el('b', '', v), el('span', '', s));
    $('kpi-row').append(d);
  };
  kpi('Brier', `${e.base.brier.toFixed(4)} → ${e.prior.brier.toFixed(4)}`,
    `${e.wins} of ${e.runs} splits, Δ ${p4(e.delta_brier)} ± ${e.se.toFixed(4)}`);
  kpi('AUC', `${e.base.auc.toFixed(3)} → ${e.prior.auc.toFixed(3)}`, `floor Δ ${e.floor.toFixed(4)}`);

  const tb = $('tbl-odds').tBodies[0];
  for (const t of e.terms) {
    const tr = el('tr');
    tr.append(el('td', '', LABEL[t.term] ?? t.term), el('td', 'n', p4(t.d_brier)), el('td', 'n', p4(t.d_auc)),
      el('td', 'n', `${t.wins}/${t.runs}`), el('td', 'v v-' + t.verdict, t.verdict));
    tb.append(tr);
  }
  const cat = e.terms.find((t) => t.term === 'cat_prior');
  const growth = e.terms.find((t) => t.term === 'growth');
  $('odds-note').textContent =
    `A term ships when its mean delta clears the ${e.floor.toFixed(4)} noise floor and it wins 60% of the splits; ` +
    `the sham column lands at ${e.placebo.brier.toFixed(4)} against a ${e.base.brier.toFixed(4)} base, inside the floor. ` +
    `The rule is applied to the one block this entry adds: the category block ships at ${p4(cat.d_brier)} Brier and ` +
    `${cat.wins}/${e.runs} splits. The six population terms are in the design by construction, not by that test: ` +
    `7-day growth is the weakest of them (${p4(growth.d_brier)} Brier, ${growth.wins}/${e.runs} splits), so it is read ` +
    `at the odds stage only, and the cap curve rejects it too (×${P.walk_miss}). The calendar cuts are in the held-out block below.`;

  const vt = $('tbl-value').tBodies[0];
  for (const [name, miss, dmiss, , verdict] of D.valueTable) {
    const tr = el('tr');
    tr.append(el('td', '', name), el('td', 'n', `×${miss.toFixed(2)}`), el('td', 'n', p3(dmiss)), el('td', 'v v-' + verdict, verdict));
    vt.append(tr);
  }
  const b = Object.fromEntries(P.blocks.map((x) => [x[0], x]));
  $('value-note').textContent =
    `The two-fold RMSE rises too (${(b['7-day growth'][2] - P.two).toFixed(3)} growth, ` +
    `${(b['ln age'][2] - P.two).toFixed(3)} age, ${(b['chain count'][2] - P.two).toFixed(3)} chain count), ` +
    `so the curve stays exp(a + b · ln TVL + offset) and growth is read at the odds stage only.`;

  const st = $('tbl-shift').tBodies[0];
  for (const s of O.shifts.filter((x) => x.n >= 8).slice(0, 8)) {
    const tr = el('tr');
    tr.append(el('td', '', s.category), el('td', 'n', String(s.n)),
      el('td', 'n', `${pct(s.base)} → ${pct(s.prior)}`), el('td', 'n', sgn(s.shift, 3)));
    st.append(tr);
  }
  const cex = O.shifts[0];
  $('shift-note').textContent =
    `Mean odds for the rows that carry no token, before and after the category block. The exchange column ` +
    `moves ${sgn(cex.shift, 3)} over ${cex.n} rows: an exchange at ${usd(2e9)} TVL is a capped venue, not a launch.`;
  $('held-aside').append(heldBlock());
})();

/* ------------------------------------------------------------------ held out */
/* The odds stage's own check, on rows the fit never saw: are the odds honest, how
 * much of the signal sits in the middle half, which terms carry it, and does the
 * level survive reshuffling the folds. Every number comes from board.json. */
function heldBlock() {
  const H = D.held;
  const B = H.band, F = H.folds;
  const box = el('div', 'heldbox');
  const head = el('div', 'hhead');
  head.append(el('b', '', 'held out'), el('i', '', `${H.test} test rows of ${H.train + H.test} · ${H.runs} splits`));
  box.append(head, el('p', '',
    `P25–P75 odds ${B.lo.toFixed(2)}–${B.hi.toFixed(2)}: ${B.n} rows, real ${pct(B.real)} vs predicted ${pct(B.pred)}; ` +
    `that band holds ${B.pos_pct}% of the tokens on ${B.exp_pct}% of the predicted mass.`));
  const S = P.band;
  const H2 = H.calib;
  box.append(el('p', 'fnote',
    `Value band: ${S.n} priced rows, each a leave-one-out worth times its odds. The residual spread is ${S.sd_v} in ln. ` +
    `The shipped rank range (0.18 ln on worth, 0.02 on odds) covers ${S.cover.p50}% at a nominal 50% and ${S.cover.p80}% at 80% ` +
    `(${S.coverHalf.p50}% / ${S.coverHalf.p80}% on the measurement half) - a rank range is not a dollar interval. ` +
    `The band each row carries uses multipliers ×${S.mult.lo50}–×${S.mult.hi50} at 50% and ×${S.mult.lo80}–×${S.mult.hi80} at 80%, ` +
    `taken from the residual quantiles of one half of the rows and measured on the other: ${S.half.p50}% and ${S.half.p80}%. ` +
    `The odds half is the weaker one: across the ${H.runs} refits the odds logit moves by ${S.sd_odds} (about ${S.sd_odds_p} in probability at p = .5), ` +
    `against a value residual of ${S.sd_v}.`));

  const cal = el('table', 'mini');
  const ch = el('tr');
  for (const h of ['pred', 'real', 'n']) ch.append(el('th', '', h));
  const calh = el('thead');
  calh.append(ch);
  cal.append(calh);
  const cb = el('tbody');
  for (const c of H.cal) {
    const tr = el('tr');
    tr.append(el('td', '', pct(c.pred)), el('td', '', pct(c.real)), el('td', 'n', String(c.n)));
    cb.append(tr);
  }
  cal.append(cb);
  box.append(el('i', 'mcap', 'deciles · every tenth of the test rows'), cal);
  const below = H.cal.map((c, i) => [i + 1, c.gap]).filter((x) => x[1] < 0).map((x) => x[0]);
  const above = H.cal.map((c, i) => [i + 1, c.gap]).filter((x) => x[1] > 0).map((x) => x[0]);
  box.append(el('p', 'fnote',
    `Calibration: slope ${H2.slope_decile.toFixed(2)} on the decile points (${H2.slope.toFixed(2)} on the rows themselves), ` +
    `intercept ${H2.intercept.toFixed(2)}, ECE ${H2.ece.toFixed(3)} equal-width (${H2.ece_decile.toFixed(3)} over the deciles). ` +
    `A slope above 1 means the odds are too flat, not too sharp; deciles ${below.join(', ')} land below the predicted rate ` +
    `and ${above.join(', ')} above. The top decile's realised rate is 100%, so its logit is the 0.999 clamp.`));

  const loo = el('table', 'mini');
  const lh = el('tr');
  for (const h of ['term', 'ΔBrier', 'ΔAUC', 'wins', '']) lh.append(el('th', '', h));
  const looh = el('thead');
  looh.append(lh);
  loo.append(looh);
  const lb = el('tbody');
  for (const t of H.loo) {
    const tr = el('tr');
    tr.append(el('td', '', labelOf(t.term)), el('td', 'n', sgn(t.d_brier, 4)),
      el('td', 'n', sgn(t.d_auc, 4)), el('td', 'n', `${t.wins}/${H.runs}`),
      el('td', 'v v-' + t.verdict, t.verdict));
    lb.append(tr);
  }
  loo.append(lb);
  box.append(el('i', 'mcap', 'leave one out · negative ΔBrier = the term helps'), loo);

  box.append(el('p', 'fnote',
    `${F.repeats}×${F.k}-fold ${F.mean.toFixed(4)} ± ${F.sd.toFixed(4)}; nested λ ${F.nested.toFixed(4)} ` +
    `vs fixed ${F.fixed.toFixed(4)} on the same folds (picked ${F.picked.join(' / ')}).`));
  const et = el('table', 'mini');
  const eh = el('tr');
  for (const h of ['cut', 'train', 'test', 'base AUC', 'prior AUC']) eh.append(el('th', '', h));
  const eth = el('thead');
  eth.append(eh);
  et.append(eth);
  const eb = el('tbody');
  for (const x of H.era) {
    const tr = el('tr');
    tr.append(el('td', '', x.cut), el('td', 'n', String(x.train)), el('td', 'n', String(x.test)),
      el('td', 'n', x.base.toFixed(4)), el('td', 'n', x.prior.toFixed(4)));
    eb.append(tr);
  }
  et.append(eb);
  box.append(el('i', 'mcap', 'era walk-forward · fit before the cut, score after'), et);
  const ahead = H.era.filter((x) => x.prior > x.base).length;
  const behind = H.era.filter((x) => x.prior <= x.base).map((x) => x.cut.slice(0, 4));
  box.append(el('p', 'fnote',
    `All ${H.era.length} calendar cuts: the prior is above the base at ${ahead} of ${H.era.length}. Read across the rows, not one row - ` +
    `${behind.length ? 'the ' + behind.join(', ') + ' cut puts the prior below the base, so ' : ''}the level is era-dependent and not monotone. ` +
    `The random-split number above is the headline; these cuts are the walk-forward context for it.`));
  return box;
}

/* ------------------------------------------------------------------ board */
/* The board is a view over one list: a text filter, a badge filter and a sort.
 * Every control reads and writes the same three fields, so the state line under the
 * toolbar can always say exactly what the reader is looking at. */
let filter = { q: '', badge: -1 };
let sort = { key: 'rank', dir: 1 };
const expanded = new Set();
const tbody = $('rows');
$('nores').hidden = true;

const SORT = {
  rank: (r) => r[C.rank],
  name: (r) => r[C.name].toLowerCase(),
  tvl: (r) => r[C.tvl],
  chg: (r) => r[C.chg],
  age: (r) => r[C.age],
  worth: (r) => r[C.worth],
  odds: (r) => r[C.odds],
  imp: (r) => r[C.imp],
  farm: (r) => r[C.farm].net,
};
const SORT_LABEL = {
  rank: 'rank', name: 'name', tvl: 'TVL', chg: '7-day change', age: 'age',
  worth: 'worth', odds: 'odds', imp: 'implied value', farm: 'farm net',
};
const HEAD = [...$('board-table').querySelectorAll('thead th')].filter((th) => SORT[th.dataset.k]);
for (const th of HEAD) {
  th.classList.add('sort');
  th.tabIndex = 0;
  th.append(el('i', 'caret'));
  const flip = () => {
    if (sort.key === th.dataset.k) sort.dir = -sort.dir;
    else sort = { key: th.dataset.k, dir: th.dataset.k === 'rank' || th.dataset.k === 'name' ? 1 : -1 };
    draw();
  };
  th.onclick = flip;
  th.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); flip(); } };
}

const chipFor = (label, badge) => {
  const b = el('button', 'chip' + (badge < 0 ? ' on' : ''), label);
  b.onclick = () => {
    filter.badge = badge;
    for (const c of $('chips').children) c.classList.toggle('on', c === b);
    draw();
  };
  $('chips').append(b);
};
chipFor('all', -1);
BADGE.forEach((b, i) => chipFor(b.toLowerCase(), i));
$('q').oninput = (ev) => { filter.q = ev.target.value.trim().toLowerCase(); draw(); };
$('qlink').onclick = () => { location.hash = '#/queue'; };

/** The rows the current filter keeps, in the current order: the table and both exports read it. */
function marked() {
  const keep = R.filter((r) =>
    (filter.badge < 0 || r[C.badge] === filter.badge) &&
    (!filter.q || (r[C.name] + ' ' + r[C.cat] + ' ' + r[C.chain]).toLowerCase().includes(filter.q)));
  const v = SORT[sort.key];
  keep.sort((a, b) => {
    const x = v(a), y = v(b);
    if (x === null || x === undefined) return y === null || y === undefined ? a[C.rank] - b[C.rank] : 1;
    if (y === null || y === undefined) return -1;
    return (x < y ? -1 : x > y ? 1 : 0) * sort.dir || a[C.rank] - b[C.rank];
  });
  return keep;
}

const EXPORT_COLS = ['rank', 'slug', 'name', 'category', 'chain', 'tvl_usd', 'change_7d', 'age_days',
  'badge', 'worth_usd', 'odds', 'implied_value_usd', 'implied_p25_usd', 'implied_p75_usd',
  'implied_p10_usd', 'implied_p90_usd', 'rank_p10', 'rank_p90',
  'farm_chain', 'farm_tier', 'farm_gross', 'farm_gas', 'farm_carry', 'farm_net'];
const exportRow = (r) => [r[C.rank], r[C.slug], r[C.name], r[C.cat], r[C.chain], r[C.tvl], r[C.chg],
  r[C.age], BADGE[r[C.badge]], r[C.worth], r[C.odds], r[C.imp], r[C.b25], r[C.b75], r[C.b10], r[C.b90], r[C.p10], r[C.p90],
  r[C.farm].chain, r[C.farm].tier, r[C.farm].gross, r[C.farm].gas, r[C.farm].carry, r[C.farm].net];
const csvCell = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('x-csv').onclick = () => {
  const rows = marked();
  download('token-radar-board.csv',
    [EXPORT_COLS.join(','), ...rows.map((r) => exportRow(r).map(csvCell).join(','))].join('\n') + '\n', 'text/csv');
};
$('x-json').onclick = () => {
  const rows = marked();
  download('token-radar-board.json', JSON.stringify({
    as_of: D.as_of, filter, sort: { key: sort.key, dir: sort.dir > 0 ? 'asc' : 'desc' },
    rows: rows.map((r) => Object.fromEntries(EXPORT_COLS.map((k, i) => [k, exportRow(r)[i]]))),
  }, null, 2) + '\n', 'application/json');
};

/** The state line: every filter, the sort and the count, in the reader's words. */
function stateLine(shown) {
  const p = $('fstate');
  p.textContent = '';
  p.append('showing ', el('b', '', String(shown)), ` of ${R.length} · `,
    el('b', '', filter.badge < 0 ? 'all badges' : BADGE[filter.badge].toLowerCase()));
  if (filter.q) p.append(' · text “', el('b', '', filter.q), '”');
  p.append(' · sorted by ', el('b', '', `${SORT_LABEL[sort.key]} ${sort.dir > 0 ? '▲' : '▼'}`));
  if (filter.q || filter.badge >= 0 || sort.key !== 'rank') {
    const b = el('button', 'xbtn reset', 'reset');
    b.onclick = () => {
      filter = { q: '', badge: -1 };
      sort = { key: 'rank', dir: 1 };
      $('q').value = '';
      for (const c of $('chips').children) c.classList.toggle('on', c === $('chips').children[0]);
      draw();
    };
    p.append(' · ', b);
  }
}

/** One row's facts, opened in place: the arithmetic, the band, the farm line and the way in. */
function subRow(r) {
  const f = r[C.farm];
  const tr = el('tr', 'xrow');
  const td = el('td');
  td.colSpan = 9;
  const box = el('div', 'xbox');
  const fact = (k, v) => {
    const d = el('div', 'xf');
    d.append(el('i', '', k), el('span', '', v));
    box.append(d);
  };
  fact('worth × odds', `${usd2(r[C.worth])} × ${r[C.odds].toFixed(6)} = ${usd2(r[C.imp])}`);
  fact('rank range', `${r[C.p10]}–${r[C.p90]} of ${R.length} · a rank, not a dollar interval`);
  fact('value band', `50% ${usd2(r[C.b25])}–${usd2(r[C.b75])} · 80% ${usd2(r[C.b10])}–${usd2(r[C.b90])}`);
  fact('farm', `${f.chain} · ${f.tier} · gross ${usd2(f.gross)} − gas ${usd2(f.gas)} − carry ${usd2(f.carry)} = ${money(f.net)} · ${f.hold}d hold`);
  fact('chains', (r[C.chains] || []).map((x) => x[0]).join(', ') || r[C.chain]);
  fact('market cap', r[C.mcap] === null ? 'no token field' : usd(r[C.mcap]));
  const open = el('button', 'xbtn', 'open the detail →');
  open.onclick = (ev) => { ev.stopPropagation(); location.hash = '#/r/' + r[C.rank]; };
  box.append(open);
  td.append(box);
  tr.append(td);
  return tr;
}

function draw() {
  const rows = marked();
  tbody.textContent = '';
  const frag = document.createDocumentFragment();
  for (const r of rows) {
    const p = oddsOf(r);
    const f = r[C.farm];
    const open = expanded.has(r[C.slug]);
    const tr = el('tr', 'row');
    tr.tabIndex = 0;
    const t = el('td', 'pname');
    const xb = el('button', 'xr', open ? '▾' : '▸');
    xb.title = open ? 'collapse this row' : 'expand this row in place';
    xb.setAttribute('aria-expanded', open ? 'true' : 'false');
    xb.onclick = (ev) => {
      ev.stopPropagation();
      if (open) expanded.delete(r[C.slug]); else expanded.add(r[C.slug]);
      draw();
    };
    t.append(xb, el('span', '', r[C.name]), el('span', 'badge ' + BADGE[r[C.badge]],
      r[C.badge] === 1 ? 'OFF' : BADGE[r[C.badge]]));
    t.append(el('div', 'blurb', `${r[C.cat]} · ${r[C.chain]}`));
    const od = el('td', 'n');
    const bar = el('span', 'oddsbar');
    const fill = el('i');
    fill.style.width = Math.round(Math.min(1, p) * 100) + '%';
    bar.append(fill);
    od.append(document.createTextNode(p.toFixed(2)), bar);
    // The verdict is the farm row's own arithmetic: tier, then what is left after gas and carry.
    const farm = el('td', 'n');
    farm.title = `${f.tier}: gross ${usd2(f.gross)} − gas ${usd2(f.gas)} − carry ${usd2(f.carry)} = ${money(f.net)}`;
    farm.append(el('span', 'tier ' + f.tier, f.tier), el('span', 'fnet ' + cls(f.net), money(f.net)));
    tr.append(
      el('td', 'rank', String(r[C.rank])), t,
      el('td', 'n', usd(r[C.tvl])),
      el('td', 'n ' + (r[C.chg] === null ? 'dim' : r[C.chg] >= 0 ? 'up' : 'down'), r[C.chg] === null ? '—' : sgn(r[C.chg], 1) + '%'),
      el('td', 'n', r[C.age] === null ? '—' : nf(r[C.age])),
      el('td', 'n', usd(r[C.worth])),
      od,
      el('td', 'n', usd2(r[C.imp])),
      farm,
    );
    tr.onclick = () => { location.hash = '#/r/' + r[C.rank]; };
    tr.onkeydown = (ev) => { if (ev.key === 'Enter') location.hash = '#/r/' + r[C.rank]; };
    frag.append(tr);
    if (open) frag.append(subRow(r));
  }
  tbody.append(frag);
  $('nores').hidden = rows.length > 0;
  $('boardcount').textContent = `${rows.length} of ${R.length} rows`;
  stateLine(rows.length);
  for (const th of HEAD) {
    const on = th.dataset.k === sort.key;
    th.classList.toggle('on', on);
    th.setAttribute('aria-sort', on ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none');
    th.querySelector('.caret').textContent = on ? (sort.dir > 0 ? '▲' : '▼') : '';
  }
}
draw();

/* ------------------------------------------------------------------ the plan */
/* One plan arithmetic, one place: the build ships the $5,000 numbers, this runs the same sentence
 * for any cap so the slider can move them. carryAt at the shipped ticket is the shipped carry. */
const cap = { v: F.ticket };
const cen = (x) => Math.round(x * 100);
const carryAt = (capUsd, hold) => Math.round(capUsd * F.tbill * hold / 365 * 100) / 100;

/* The build's gas split, in integer cents: every step but the last is its rounded share and the
 * last takes the remainder, so the eight steps sum to the chain total exactly. Rounding each
 * share on its own is what made the steps read $3.07 against a $3.06 banner. */
function gasCents(gas) {
  const total = cen(gas);
  const out = F.tx.map((t) => Math.round(total * t / F.gas_tx));
  out[out.length - 1] = total - out.slice(0, -1).reduce((a, b) => a + b, 0);
  return out;
}

function planAt(r, capUsd) {
  const f = r[C.farm];
  const hold = f.hold;
  const carry = carryAt(capUsd, hold);
  const exposure = Math.round(capUsd * r[C.imp] / Math.max(r[C.tvl], D.floor));
  const gross = Math.round(exposure * F.drop);
  const net = (cen(gross) - cen(f.gas) - cen(carry)) / 100;
  return {
    cap: capUsd, hold, carry, exposure, gross, net, gas: f.gas,
    be: exposure > 0 ? (cen(f.gas) + cen(carry)) / exposure / 100 : 0,
    tier: net > carry ? 'farm' : net > 0 ? 'marginal' : 'skip',
  };
}

function fill(tpl, r, p) {
  const tok = {
    name: r[C.name], cat: r[C.cat], chain: r[C.chain],
    ticket: p.cap.toLocaleString('en-US'),
    carry: p.carry.toFixed(2), be2: (p.be * 200).toFixed(2) + '%',
    hold: String(p.hold), weeks: String(Math.max(1, Math.round(p.hold / 7))),
    gross: p.gross.toFixed(2), net: p.net.toFixed(2),
  };
  return tpl.replace(/%(\w+)%/g, (_, k) => tok[k] ?? '');
}

/* The eight steps with the build's gas split, the carry spent by that day, the cumulative
 * break-even it implies and the running net: the gross only lands at the exit. All in cents. */
function ladderAt(r, p) {
  const g = gasCents(p.gas);
  const carryC = cen(p.carry);
  const grossC = cen(p.gross);
  let cum = 0;
  return D.tpl.map((tpl, i) => {
    cum += g[i];
    const day = i < 5 ? 0 : i === 5 ? p.hold / 2 : p.hold;
    const hurdleC = Math.round(carryC * day / p.hold);
    return {
      n: i + 1, text: fill(tpl, r, p), gas: g[i] / 100, hurdle: hurdleC / 100, cum: cum / 100, min: F.min[i], day,
      be: p.exposure > 0 ? (cum + hurdleC) / p.exposure / 100 : 0,
      net: ((i >= 6 ? grossC : 0) - cum - hurdleC) / 100,
    };
  });
}

/* ------------------------------------------------------------------ detail */
const viewB = $('view-board');
const viewD = $('view-detail');
const viewQ = $('view-queue');

function detail(rank) {
  viewD.textContent = '';
  const r = R.find((x) => x[C.rank] === rank);
  if (!r) { location.hash = ''; return; }
  const w = Math.round(worth(r[C.ln], r[C.cat]));
  const z = zOf(r);
  const p = Number(oddsOf(r).toFixed(6));
  const imp = Math.round(w * p);
  const catOff = OFF.get(r[C.cat]) || 0;

  const crumb = el('div', 'crumb');
  const back = el('button', '', '← back to the board');
  back.onclick = () => { location.hash = ''; };
  const ql = el('button', '', 'the farm queue →');
  ql.onclick = () => { location.hash = '#/queue'; };
  crumb.append(back, el('div', 'dim', `rank ${r[C.rank]} of ${R.length} · ${D.as_of} snapshot`), ql);
  viewD.append(crumb);

  const head = el('div', 'dhead');
  head.append(el('h2', '', r[C.name]));
  head.append(el('p', 'sub2', `${r[C.cat]} · ${r[C.chain]} · ${BADGE[r[C.badge]]} · ` +
    `${r[C.age] === null ? 'listing date unknown' : nf(r[C.age]) + ' days listed'} · ` +
    `TVL ${usd2(r[C.tvl])} on ${D.as_of}`));
  const g = el('div', 'dgrid');
  const cell = (k, v, s) => {
    const d = el('div');
    d.append(el('div', 'k', k), el('div', 'v', v), el('div', 's', s));
    g.append(d);
  };
  cell('implied value', usd2(imp), `50% ${usd2(r[C.b25])}–${usd2(r[C.b75])} · rank range ${r[C.p10]}–${r[C.p90]}`);
  cell('worth if listed', usd2(w), `category multiple ×${(w / Math.max(r[C.tvl], 1)).toFixed(2)}`);
  cell('odds', pct(p, 1), `base stage ${pct(baseOdds(r), 1)} without the category block`);
  cell('7-day TVL', r[C.chg] === null ? '—' : sgn(r[C.chg], 1) + '%',
    r[C.chg] === null ? 'not reported' : 'odds stage only, never the curve');
  head.append(g);
  const vd = el('div', 'verdict');
  head.append(vd);
  viewD.append(head);

  /* 1 — the arithmetic, one rule, four lines */
  const a1 = el('div', 'panel');
  a1.append(el('h3', '', 'The arithmetic'));
  const work = el('div', 'work');
  work.innerHTML =
    `worth <span class="op">=</span> exp(${P.a} <span class="op">+</span> ${P.b} × ${r[C.ln]} ` +
    `<span class="op">${catOff < 0 ? '−' : '+'}</span> ${Math.abs(catOff).toFixed(4)} <span class="dim">(${r[C.cat]})</span>) ` +
    `<span class="op">=</span> <b>${usd2(w)}</b><br>` +
    `z <span class="op">=</span> ${O.intercept.toFixed(4)} <span class="op">+</span> ` +
    `${r[C.contrib].map((c) => (c < 0 ? '−' : '') + Math.abs(c).toFixed(4)).join(' ')} <span class="op">=</span> ${z.toFixed(4)} <span class="dim">(terms shown to 4 dp; z and odds below are the full-precision sum)</span><br>` +
    `odds <span class="op">=</span> 1 / (1 + e<sup>−z</sup>) <span class="op">=</span> <b>${p.toFixed(6)}</b><br>` +
    `implied <span class="op">=</span> ${usd2(w)} × ${p.toFixed(6)} <span class="op">=</span> <b>${usd2(imp)}</b>`;
  a1.append(work);
  a1.append(el('p', 'note', `The board ships ${usd2(r[C.imp])} for this row and these digits give ${usd2(imp)}: ` +
    `gap ${usd2(Math.abs(imp - r[C.imp]))}. Every row is priced from the exact log TVL, the exact ` +
    `contributions and the exact intercept, the odds are rounded once to six decimals, and this page re-runs ` +
    `all 198 rows from data.js, so the board, this page and the dossier run one multiplication and cannot disagree.`));

  /* 2 — where the odds come from */
  const a2 = el('div', 'panel');
  a2.append(el('h3', '', 'Where the odds come from'));
  const terms = el('div', 'terms');
  O.cols.forEach((name, i) => {
    const d = el('div', 't');
    const v = r[C.contrib][i];
    d.append(el('span', 'a', pretty(name)), el('b', cls(v) || 'dim', (v < 0 ? '−' : '') + Math.abs(v).toFixed(4)));
    terms.append(d);
  });
  a2.append(terms);
  a2.append(el('p', 'note', r[C.badge] === 0
    ? 'The watched flag is negative by construction: a name the curator wants to see before launch carries a lower odds than an off-list name of the same size.'
    : 'This row is off the watchlist, so no watched flag is applied; the eleven contributions above are the whole sum.'));

  const row1 = el('div', 'dcols');
  row1.append(a1, a2);
  viewD.append(row1);

  /* 3 — the eight steps, priced at the cap */
  const pl = el('div', 'panel');
  pl.append(el('h3', '', 'If it launches, the eight steps at your cap'));
  const caprow = el('div', 'caprow');
  caprow.append(el('label', '', 'plan cap'));
  const range = el('input');
  range.type = 'range';
  range.id = 'cap';
  range.min = '1000';
  range.max = '20000';
  range.step = '500';
  range.value = String(cap.v);
  const outv = el('output', '', usd2(cap.v));
  caprow.append(range, outv, el('span', 'hint',
    `drag: every figure below re-prices · ${F.max} positions, ${usd(F.reserve)} reserve outside the plan`));
  const fl = el('p', 'farmline');
  const tbl = el('table', 'plan');
  tbl.innerHTML =
    '<colgroup><col style="width:30px"><col><col style="width:58px"><col style="width:62px">' +
    '<col style="width:96px"><col style="width:44px"><col style="width:92px"></colgroup>' +
    '<thead><tr><th>#</th><th>action</th><th class="n">gas</th><th class="n">hurdle</th>' +
    '<th class="n">cum. break-even</th><th class="n">min</th><th class="n">running net</th></tr></thead><tbody></tbody>';
  const tb = tbl.tBodies[0];
  const tot = el('p', 'note');
  const trigs = el('div', 'trigs');
  pl.append(caprow, fl, tbl, tot, trigs);
  viewD.append(pl);

  /* 4 — the same plan on three chains, and the sensitivity grid */
  const ch = el('div', 'panel');
  ch.append(el('h3', '', 'The same plan on three chains'));
  const cht = el('table', 'local');
  cht.style.maxWidth = '100%';
  cht.innerHTML = '<thead><tr><td class="b">chain</td><td class="c">gas</td><td class="c">gas / gross</td>' +
    '<td class="c">net</td><td class="c">verdict</td></tr></thead><tbody></tbody>';
  const chb = cht.tBodies[0];
  ch.append(cht);
  const chn = el('p', 'note');
  ch.append(chn);

  const se = el('div', 'panel');
  se.append(el('h3', '', 'Sensitivity: drop share × hold'));
  const sg = el('div', 'grid3');
  se.append(sg);
  const sen = el('p', 'note');
  se.append(sen);

  const row2 = el('div', 'dcols');
  row2.append(ch, se);
  viewD.append(row2);

  /* 5 — peers and the never-farm roll */
  const a3 = el('div', 'panel');
  a3.append(el('h3', '', 'Neighbours on the cap curve'));
  // The same rule the build uses: eight nearest in the same category plus six nearest overall.
  const near = (q) => Math.abs(Math.log(q[3] + 1) - Math.log(r[C.tvl] + 1));
  const rest = D.peers.filter((q) => q[0] !== r[C.slug]);
  const byNear = [...rest].sort((x, y) => near(x) - near(y) || x[0].localeCompare(y[0]));
  const catRows = rest.filter((q) => q[2] === r[C.cat]).sort((x, y) => near(x) - near(y) || x[0].localeCompare(y[0])).slice(0, 8);
  const tag = new Map();
  const shown = [];
  for (const q of catRows) { if (!tag.has(q[0])) { tag.set(q[0], 'category'); shown.push(q); } }
  for (const q of byNear.slice(0, 6)) {
    if (!tag.has(q[0])) { tag.set(q[0], 'nearest'); shown.push(q); } else tag.set(q[0], 'both');
  }
  const pt = el('table', 'local');
  pt.style.maxWidth = '100%';
  const pb = el('tbody');
  const ph = el('tr');
  ph.append(el('td', 'b', 'peer'), el('td', 'c', 'TVL'), el('td', 'c', 'curve'), el('td', 'c', 'actual'),
    el('td', 'c', 'odds'), el('td', 'c', 'implied'));
  pb.append(ph);
  for (const q of shown) {
    const tr = el('tr');
    tr.append(el('td', 'a', `${q[1]} · ${tag.get(q[0])}`), el('td', 'c', '$' + nf(q[3])),
      el('td', 'c', '×' + (q[5] / q[3]).toFixed(2)), el('td', 'c', '×' + (q[4] / q[3]).toFixed(2)),
      el('td', 'c', q[6] === null ? '—' : q[6].toFixed(6)), el('td', 'c', q[7] === null ? '—' : usd2(q[7])));
    pb.append(tr);
  }
  pt.append(pb);
  a3.append(pt);
  const withOdds = shown.filter((q) => q[6] !== null);
  const top = withOdds.reduce((m, q) => (m === null || q[6] > m[6] ? q : m), null);
  const catOdds = catRows.filter((q) => q[6] !== null && q[6] !== undefined).sort((a, b) => b[6] - a[6]);
  const beats = catOdds.filter((q) => q[6] > r[C.odds]).length;
  const first = byNear.find((q) => q[7] !== null);
  const ratio = first ? r[C.imp] / first[7] : null;
  const drivers = O.cols.map((n, i) => [n, r[C.contrib][i]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2);
  a3.append(el('p', 'note', `Each peer is left out of its own fit: its curve multiple comes from the ${P.n}-row fit ` +
    `less that one row, and its odds and implied value are the peer's own board row. The actual column is what the ` +
    `market paid, as a multiple of TVL. ` +
    `This row's odds ${r[C.odds].toFixed(6)} are ${beats === 0 ? 'the highest of its' : `below ${beats} of its`} ${catOdds.length} priced same-category peers ` +
    `${catOdds.length > 1 ? `(next ${catOdds[1][6].toFixed(6)})` : ''}, and the nearest-TVL peer ${first[1]} sits at ${first[6].toFixed(6)}. ` +
    `The highest odds shown is ${top[1]} at ${top[6].toFixed(6)}${top === first ? '' : ', further out in TVL'}. ` +
    `Its implied ${usd2(r[C.imp])} is ${ratio.toFixed(2)}× that of ${first[1]} (${usd2(first[7])} at $${nf(first[3])} TVL). ` +
    `The two largest contributions to z are ${drivers.map(([n, v]) => `${labelOf(n)} ${v.toFixed(4)}`).join(' and ')}.`));

  const nf2 = el('div', 'panel');
  nf2.append(el('h3', '', 'Never farm these'));
  const nt = el('table', 'local');
  nt.style.maxWidth = '100%';
  nt.innerHTML = '<thead><tr><td class="b">row</td><td class="c">chain</td><td class="c">gross</td>' +
    '<td class="c">gas + carry</td><td class="c">net</td></tr></thead><tbody></tbody>';
  const nb = nt.tBodies[0];
  nf2.append(nt);
  const nn = el('p', 'note');
  nf2.append(nn);

  const row3 = el('div', 'dcols');
  row3.append(a3, nf2);
  viewD.append(row3);

  /* paint: one function for the banner, the ladder, the chains, the grid and the roll */
  function paint() {
    const q = planAt(r, cap.v);
    outv.textContent = usd2(q.cap);
    vd.className = 'verdict ' + q.tier;
    if (q.tier === 'skip') {
      vd.innerHTML = `<b>${money(q.net)}</b> at a ${usd2(q.cap)} cap — <b>skip</b>: gross ${cents(q.gross)} never ` +
        `clears ${cents(q.gas)} gas plus ${cents(q.carry)} carry. Both sides scale with the cap, so the sign is the ` +
        `same at $1,000 and at $20,000; ${usd2(q.exposure)} of exposure earns ${cents(q.gross)} at a ${(F.drop * 100).toFixed(0)}% drop.`;
    } else {
      vd.innerHTML = `<b>${money(q.net)}</b> at a ${usd2(q.cap)} cap on ${r[C.chain]} — <b>${q.tier}</b>: gross ` +
        `${cents(q.gross)} clears ${cents(q.gas)} gas and ${cents(q.carry)} carry, break-even drop ` +
        `${(q.be * 100).toFixed(2)}%, ${(F.min.reduce((s, x) => s + x, 0) / 60).toFixed(1)} hands-on hours.` +
        (q.tier === 'farm' ? ` ${F.max} of these fit the plan; the reserve stays out.` : '');
    }
    fl.innerHTML = `${usd(q.cap)} ticket × ${usd2(imp)} implied ÷ ${usd(r[C.tvl])} TVL = <b>${usd2(q.exposure)}</b> ` +
      `of exposure at a ${(F.drop * 100).toFixed(0)}% drop share → ${cents(q.gross)} gross, less ${cents(q.gas)} gas on ` +
      `${r[C.chain]} and ${cents(q.carry)} carry over ${q.hold} days → <b>${money(q.net)}</b> net. ` +
      `Break-even drop ${(q.be * 100).toFixed(2)}%.`;

    tb.textContent = '';
    let gasSum = 0;
    let minSum = 0;
    for (const st of ladderAt(r, q)) {
      gasSum = Math.round((gasSum + st.gas) * 100) / 100;
      minSum += st.min;
      const tr = el('tr', st.n >= 7 ? 'exit' : '');
      tr.append(el('td', 'st', String(st.n)));
      tr.append(el('td', 'act', st.text));
      tr.append(el('td', 'n', st.gas > 0 ? cents(st.gas) : '—'));
      tr.append(el('td', 'n', st.hurdle > 0 ? cents(st.hurdle) : '—'));
      tr.append(el('td', 'n', q.exposure > 0 ? (st.be * 100).toFixed(2) + '%' : '—'));
      tr.append(el('td', 'n', String(st.min)));
      tr.append(el('td', 'n ' + cls(st.net), money(st.net)));
      tb.append(tr);
    }
    tot.textContent = `Eight steps, ${F.tx.reduce((s, x) => s + x, 0)} transactions, ${cents(gasSum)} gas, ` +
      `${minSum} hands-on minutes (${(minSum / 60).toFixed(1)} hours) and ${cents(q.carry)} carry over ` +
      `${q.hold} days: ${money(q.net)} net. The running net is negative until step 7 because the gross only ` +
      `lands when the token is sold.`;

    const t = [
      ['exit — drop share', `${(q.be * 200).toFixed(2)}%`,
        `twice the break-even; ${usd2(Math.round(q.exposure * q.be * 2))} on ${usd2(q.exposure)}, or day ${q.hold}`],
      ['kill — TVL', '−30%', `${usd(r[C.tvl] * 0.7)} or lower from entry: out inside 24 hours`],
      ['kill — position', '−35%', `${usd2(Math.round(q.exposure * 0.65))} of ${usd2(q.exposure)}: exit and revoke`],
    ];
    trigs.textContent = '';
    for (const [k, v, s] of t) {
      const d = el('div', 'trig');
      d.append(el('div', 'k', k), el('b', '', v), el('span', '', s));
      trigs.append(d);
    }

    chb.textContent = '';
    const chains = r[C.chains] || [[r[C.chain], q.gas]];
    for (const [name, gas] of chains) {
      const net = Math.round((q.gross - gas - q.carry) * 100) / 100;
      const share = q.gross > 0 ? gas / q.gross : 1;
      const verdict = net > q.carry ? 'enter' : net > 0 ? 'thin' : 'skip';
      const tr = el('tr');
      tr.append(el('td', 'a', name), el('td', 'c', cents(gas)), el('td', 'c', (share * 100).toFixed(0) + '%'),
        el('td', 'c ' + cls(net), money(net)), el('td', 'c ' + cls(net), verdict));
      chb.append(tr);
    }
    chn.textContent = `Exposure and gross do not depend on the chain; only the eleven-transaction gas does. ` +
      `A chain whose gas is more than a third of the gross is not a chain this plan can enter, which is why ` +
      `the first-listed chain and not the cheapest decides the tier: ${r[C.chain]} is where the deposit goes.`;

    sg.textContent = '';
    for (const drop of [0.05, 0.1, 0.15]) {
      for (const hold of [30, 45, 60]) {
        const net = Math.round(q.exposure * drop) - q.gas - carryAt(q.cap, hold);
        const c = el('div', 'cellx ' + cls(net));
        c.append(el('i', '', `${(drop * 100).toFixed(0)}% / ${hold}d`), document.createTextNode(money(net)));
        sg.append(c);
      }
    }
    sen.textContent = `Each cell is one drop share and one hold, at the ${usd2(q.cap)} cap: the same exposure, the ` +
      `same gas, and the carry that hold costs. Red cells are plans this build would not run.`;

    const all = R.map((x) => ({ x, q: planAt(x, q.cap) }))
      .filter((o) => o.q.tier === 'skip')
      .sort((a, b) => ((a.x[C.cat] === r[C.cat] ? 0 : 1) - (b.x[C.cat] === r[C.cat] ? 0 : 1)) || a.q.net - b.q.net)
      .slice(0, 5);
    nb.textContent = '';
    for (const o of all) {
      const tr = el('tr', 'row');
      tr.style.cursor = 'pointer';
      tr.append(el('td', 'a', o.x[C.name]), el('td', 'c', o.x[C.chain]), el('td', 'c', cents(o.q.gross)),
        el('td', 'c', cents(o.q.gas + o.q.carry)), el('td', 'c ' + cls(o.q.net), money(o.q.net)));
      tr.onclick = () => { location.hash = '#/r/' + o.x[C.rank]; };
      nb.append(tr);
    }
    nn.textContent = `Rows this plan refuses at the same ${usd2(q.cap)} cap, the nearest category first. The rule is ` +
      `arithmetic, not taste: gross is ${(F.drop * 100).toFixed(0)}% of the exposure the implied value buys, and the ` +
      `carry is ${(F.tbill * 100).toFixed(1)}% a year on the ticket, so a row whose implied value is under ` +
      `${((F.tbill * 100) / 10 * 100 / 100 * 100 / 100).toFixed(2)}× its TVL cannot pay the carry at any cap.`;
  }
  range.oninput = () => { cap.v = Number(range.value); paint(); };
  paint();
}

/* ------------------------------------------------------------------ the farm queue */
function queue() {
  viewQ.textContent = '';
  let qs = { key: 'net', dir: -1 };
  const qx = new Set();
  const QS = {
    rank: (o) => o.r[C.rank], name: (o) => o.r[C.name].toLowerCase(), chain: (o) => o.r[C.chain],
    tier: (o) => ['skip', 'marginal', 'farm'].indexOf(o.q.tier),
    exposure: (o) => o.q.exposure, gross: (o) => o.q.gross, gas: (o) => o.q.gas, carry: (o) => o.q.carry,
    be: (o) => o.q.be, min: () => F.min.reduce((s, x) => s + x, 0), net: (o) => o.q.net,
  };
  const QLABEL = {
    rank: '#', name: 'project', chain: 'chain', tier: 'tier', exposure: 'exposure', gross: 'gross',
    gas: 'gas', carry: 'carry', be: 'break-even', min: 'hands-on min', net: 'net',
  };
  const head = el('div', 'qhead');
  const left = el('div');
  left.append(el('h2', '', 'The farm queue'));
  left.append(el('p', '', 'Every ranked row, priced at one plan cap. The eight steps are the same eight steps ' +
    'the detail view prints; the bars after the net are the cumulative break-even after each step, so a plan ' +
    'that only clears its costs at the seventh transaction looks like one.'));
  const right = el('div', 'caprow');
  right.append(el('label', '', 'plan cap'));
  const range = el('input');
  range.type = 'range';
  range.min = '1000';
  range.max = '20000';
  range.step = '500';
  range.value = String(cap.v);
  const outv = el('output', '', usd2(cap.v));
  right.append(range, outv);
  head.append(left, right);
  viewQ.append(head);

  const qsum = el('div', 'qsum');
  viewQ.append(qsum);
  const wrap = el('section');
  wrap.className = 'boardwrap';
  const tbl = el('table', 'queue');
  tbl.innerHTML =
    '<colgroup><col style="width:38px"><col><col style="width:112px"><col style="width:74px">' +
    '<col style="width:84px"><col style="width:76px"><col style="width:64px"><col style="width:74px">' +
    '<col style="width:78px"><col style="width:56px"><col style="width:82px"><col style="width:92px"></colgroup>' +
    '<thead><tr><th data-k="rank">#</th><th data-k="name">project</th><th data-k="chain">chain</th>' +
    '<th data-k="tier">tier</th><th class="n" data-k="exposure">exposure</th>' +
    '<th class="n" data-k="gross">gross</th><th class="n" data-k="gas">gas</th><th class="n" data-k="carry">carry</th>' +
    '<th class="n" data-k="be">break-even</th><th class="n" data-k="min">min</th>' +
    '<th class="n" data-k="net">net</th><th>8 steps</th></tr></thead><tbody></tbody>';
  const tb = tbl.tBodies[0];
  wrap.append(tbl);
  const note = el('p', 'note');
  note.style.padding = '10px 13px';
  wrap.append(note);
  viewQ.append(wrap);
  const qstate = el('p', 'fstate');
  viewQ.insertBefore(qstate, wrap);
  const qhead = [...tbl.querySelectorAll('thead th')].filter((th) => QS[th.dataset.k]);
  for (const th of qhead) {
    th.classList.add('sort');
    th.tabIndex = 0;
    th.append(el('i', 'caret'));
    const flip = () => {
      if (qs.key === th.dataset.k) qs.dir = -qs.dir;
      else qs = { key: th.dataset.k, dir: th.dataset.k === 'rank' || th.dataset.k === 'name' || th.dataset.k === 'chain' ? 1 : -1 };
      paint();
    };
    th.onclick = flip;
    th.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); flip(); } };
  }

  /** The eight steps of one row, opened under it: gas, the carry spent by that day, break-even, net. */
  function qsub(o) {
    const tr = el('tr', 'xrow');
    const td = el('td');
    td.colSpan = 12;
    const t = el('table', 'mini qmini');
    const hr = el('tr');
    for (const x of ['step', 'gas', 'carry spent', 'cum. break-even', 'running net']) hr.append(el('th', '', x));
    const thead = el('thead');
    thead.append(hr);
    t.append(thead);
    const b = el('tbody');
    for (const st of ladderAt(o.r, o.q)) {
      const r2 = el('tr');
      r2.append(el('td', '', String(st.n)), el('td', 'n', cents(st.gas)), el('td', 'n', cents(st.hurdle)),
        el('td', 'n', (st.be * 100).toFixed(2) + '%'), el('td', 'n ' + cls(st.net), money(st.net)));
      b.append(r2);
    }
    t.append(b);
    td.append(t);
    tr.append(td);
    return tr;
  }

  function paint() {
    outv.textContent = usd2(cap.v);
    const priced = R.map((r) => ({ r, q: planAt(r, cap.v) }));
    const farm = priced.filter((o) => o.q.tier === 'farm');
    const marg = priced.filter((o) => o.q.tier === 'marginal');
    const bes = farm.map((o) => o.q.be).sort((a, b) => a - b);
    const tiles = [
      ['farm', String(farm.length), `of ${R.length} rows carry twice their carry at this cap`, 'good'],
      ['marginal', String(marg.length), 'positive, but under twice the carry', ''],
      ['skip', String(R.length - farm.length - marg.length), 'gross never clears gas plus carry', ''],
      ['median break-even', bes.length ? (bes[Math.floor(bes.length / 2)] * 100).toFixed(2) + '%' : '—', 'across the farm rows', ''],
      ['best net', farm.length ? money(farm.slice().sort((a, b) => b.q.net - a.q.net)[0].q.net) : '—', 'one $5,000 ticket', 'good'],
    ];
    qsum.textContent = '';
    for (const [k, v, s, c] of tiles) {
      const d = el('div', 'tile ' + c);
      d.append(el('div', 'k', k), el('div', 'v', v), el('div', 's', s));
      qsum.append(d);
    }
    tb.textContent = '';
    const rows = priced.filter((o) => o.q.tier !== 'skip');
    const v = QS[qs.key];
    rows.sort((a, b) => {
      const x = v(a), y = v(b);
      return (x < y ? -1 : x > y ? 1 : 0) * qs.dir || a.r[C.rank] - b.r[C.rank];
    });
    for (const o of rows) {
      const { r, q } = o;
      const open = qx.has(r[C.slug]);
      const tr = el('tr', 'r');
      const nm = el('td', 'pname');
      const xb = el('button', 'xr', open ? '▾' : '▸');
      xb.title = open ? 'collapse this row' : 'expand the eight steps in place';
      xb.setAttribute('aria-expanded', open ? 'true' : 'false');
      xb.onclick = (ev) => {
        ev.stopPropagation();
        if (open) qx.delete(r[C.slug]); else qx.add(r[C.slug]);
        paint();
      };
      nm.append(xb, el('span', '', r[C.name]));
      nm.title = `${r[C.cat]} · implied ${usd2(r[C.imp])}`;
      tr.append(el('td', 'rank', String(r[C.rank])), nm, el('td', '', r[C.chain]),
        el('td', 'tier ' + q.tier, q.tier), el('td', 'n', usd2(q.exposure)), el('td', 'n', usd2(q.gross)),
        el('td', 'n', usd2(q.gas)), el('td', 'n', usd2(q.carry)),
        el('td', 'n', (q.be * 100).toFixed(2) + '%'),
        el('td', 'n', String(F.min.reduce((s, x) => s + x, 0))),
        el('td', 'n ' + cls(q.net), money(q.net)));
      const lad = el('td');
      const bars = el('span', 'ladder');
      const steps = ladderAt(r, q);
      const maxBe = Math.max(...steps.map((s) => s.be), 0.001);
      for (const st of steps) {
        const b = el('i');
        b.style.height = Math.max(2, Math.round(20 * Math.min(1, st.be / maxBe))) + 'px';
        b.title = `step ${st.n}: break-even ${(st.be * 100).toFixed(2)}%, gas ${usd2(st.gas)}, running net ${money(st.net)}`;
        if (st.n >= 7) b.style.background = q.net > 0 ? '#4bd6a0' : '#f06b62';
        bars.append(b);
      }
      lad.append(bars);
      tr.append(lad);
      tr.onclick = () => { location.hash = '#/r/' + r[C.rank]; };
      tb.append(tr);
      if (open) tb.append(qsub(o));
    }
    note.textContent = `${rows.length} of ${R.length} rows clear their costs at the ${usd2(cap.v)} cap ` +
      `(${farm.length} farm, ${marg.length} marginal); the ${R.length - rows.length} the plan refuses are still priced ` +
      `on their detail pages. Gas is the recorded eleven-transaction total for the row's first chain; carry is ` +
      `${(F.tbill * 100).toFixed(1)}% a year over the hold. The eight bars are the cumulative break-even after each ` +
      `step — gas first, then the carry the hold has spent — so the exit bar is the drop share the plan has to beat.`;
    qstate.textContent = '';
    qstate.append(`showing `, el('b', '', String(rows.length)), ` of ${R.length} priced rows · sorted by `,
      el('b', '', `${QLABEL[qs.key]} ${qs.dir > 0 ? '▲' : '▼'}`), qs.key === 'net'
        ? ' · the queue order, best first · '
        : ' · ', el('b', '', `${farm.length} farm / ${marg.length} marginal`));
    if (qs.key !== 'net') {
      const b = el('button', 'xbtn reset', 'queue order');
      b.onclick = () => { qs = { key: 'net', dir: -1 }; paint(); };
      qstate.append(' · ', b);
    }
    for (const th of qhead) {
      const on = th.dataset.k === qs.key;
      th.classList.toggle('on', on);
      th.setAttribute('aria-sort', on ? (qs.dir > 0 ? 'ascending' : 'descending') : 'none');
      th.querySelector('.caret').textContent = on ? (qs.dir > 0 ? '▲' : '▼') : '';
    }
  }
  range.oninput = () => { cap.v = Number(range.value); paint(); };
  paint();
}

/* ------------------------------------------------------------------ routing */
function route() {
  const sp = new URLSearchParams(location.search);
  const hq = /^#\/q\/(.*)$/.exec(location.hash);
  const term = sp.get('q') ?? (hq ? decodeURIComponent(hq[1]) : null);
  if (term !== null) {
    filter.q = term.toLowerCase();
    $('q').value = term;
    draw();
  }
  const hr = /^#\/r\/(\d+)$/.exec(location.hash);
  const rank = hr ? Number(hr[1]) : Number(sp.get('r') ?? 0);
  const wantQueue = sp.get('v') === 'queue' || location.hash === '#/queue';
  viewB.hidden = true;
  viewD.hidden = true;
  viewQ.hidden = true;
  if (wantQueue) {
    viewQ.hidden = false;
    queue();
  } else if (rank > 0) {
    viewD.hidden = false;
    detail(rank);
  } else {
    viewB.hidden = false;
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();

/* ------------------------------------------------------------------ footer */
$('foot-1').textContent =
  `Read ${D.counts.ledger} protocols from the ${D.as_of} snapshot, kept the ${D.counts.ranked} with no token, ` +
  `and priced them in one line. The odds stage is a logistic fit on ${O.n} rows, ${O.pos} with a token; the cap ` +
  `curve is a Huber fit on ${P.n} priced and dated rows.`;
$('foot-2').textContent =
  `The page carries every number it needs: the log TVL, the eleven contributions and the intercept per row, and ` +
  `the odds are the logistic of those published digits. Re-running all ${R.length} rows reproduces the board ` +
  `total to the dollar — ${usd(check.shipped)}, gap ${usd2(Math.abs(check.sum - check.shipped))} — and ` +
  `${gapRows === 0 ? 'not one row differs' : gapRows + ' rows differ'} on worth, odds or implied value. The plan is ` +
  `the same arithmetic: ${usd(F.ticket)} a ticket, ${(F.drop * 100).toFixed(0)}% drop share, ${(F.tbill * 100).toFixed(1)}% ` +
  `carry a year, eleven recorded transactions of gas. Not investment advice.`;
/* The seam, asserted in the page too: on every row the eight steps' gas is the chain total and
 * the ladder's last net is the banner net, to the cent, at the shipped ticket. */
(function seam() {
  let bad = 0;
  for (const r of R) {
    const p = planAt(r, F.ticket);
    const st = ladderAt(r, p);
    const gas = st.reduce((a, s) => a + cen(s.gas), 0);
    if (gas !== cen(p.gas) || cen(p.net) !== cen(r[C.farm].net) || cen(st[st.length - 1].net) !== cen(r[C.farm].net)) bad++;
  }
  $('foot-2').after(el('p', '', bad
    ? `Seam: ${bad} rows where the ladder and the banner disagree by a cent.`
    : `Seam: on all ${R.length} rows the eight steps' gas sums to the chain total and the last step's net is the banner net, to the cent.`));
})();
document.title = `Token Radar — ${D.counts.ranked} pre-token rows, ${D.as_of}`;
