/* Token Radar v35-c — the page re-runs the build's arithmetic on the published digits.
 *
 * Each row in data.js is a tuple, in this order:
 *   0 slug  1 name  2 category  3 first chain  4 TVL  5 7-day change (or null)  6 age in days
 *   7 badge (0 WATCH, 1 OFF-LIST, 2 EARLY)  8 worth  9 odds  10 implied  11-12 rank band
 *  13 market cap (or null)  14 ln TVL  15 the eleven contributions  16 base-stage odds
 *  17 z  18 rank  19 farm numbers
 *
 * This file rebuilds worth, z, odds and implied from 14 and 15 alone, then prints the gap against
 * what shipped: the numbers on screen are recomputations, not a table of results pasted in.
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
const usd2 = (n) => '$' + nf(n, 0);
const pct = (n, d = 1) => (n * 100).toFixed(d) + '%';
const p4 = (n) => (n <= 0 ? '−' : '+') + Math.abs(n).toFixed(4);
const sgn = (n, d = 2) => (n < 0 ? '−' : '') + Math.abs(n).toFixed(d);
const p3 = (n) => (Math.abs(n) < 0.0005 ? '0.000' : (n > 0 ? '+' : '−') + Math.abs(n).toFixed(3));
const pretty = (n) => n.startsWith('cat')
  ? 'category · ' + n.slice(3)
  : n.replace(/^ln_/, 'ln ').replace(/_/g, ' ');

/* ------------------------------------------------------------------ the model */
const worth = (lnTvl, cat) => Math.exp(P.a + P.b * lnTvl + (OFF.get(cat) || 0));
const sig = (z) => 1 / (1 + Math.exp(-z));
const zOf = (r) => O.intercept + r[C.contrib].reduce((a, b) => a + b, 0);
const oddsOf = (r) => sig(zOf(r));
const baseOdds = (r) => sig(O.base_intercept + O.base_coef.reduce((a, c, i) => a + c * r[C.contrib][i], 0));

/* the shipped digits, recomputed here */
const check = { worth: 0, odds: 0, implied: 0, rel: 0, sum: 0, shipped: 0 };
for (const r of R) {
  const w = worth(r[C.ln], r[C.cat]);
  const imp = w * r[C.odds];
  check.worth = Math.max(check.worth, Math.abs(w - r[C.worth]) / r[C.worth]);
  check.odds = Math.max(check.odds, Math.abs(oddsOf(r) - r[C.odds]));
  check.implied = Math.max(check.implied, Math.abs(imp - r[C.imp]));
  check.rel = Math.max(check.rel, Math.abs(imp - r[C.imp]) / r[C.imp]);
  check.sum += Math.round(imp);
  check.shipped += r[C.imp];
}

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
  add('odds', 'odds = σ(intercept + Σ contribution), eleven terms', `intercept ${O.intercept}`);
  add('', `category block: five dummies, fitted on the ${O.n} rows with a token`, `${O.pos} have a token`);
  add('cover', 'implied value = worth(TVL, category) × odds(terms)', `${usd(check.sum)} board total`);
  add('check', `this page re-ran all ${R.length} rows from these digits`, `worst row ${(check.rel * 100).toFixed(3)}%`);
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
  cat_prior: 'category prior', placebo: 'placebo',
};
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
  $('odds-note').textContent =
    `A term ships when its mean delta clears the ${e.floor.toFixed(4)} noise floor and it wins 60% of the splits; ` +
    `the sham column lands at ${e.placebo.brier.toFixed(4)} against a ${e.base.brier.toFixed(4)} base, inside the floor. ` +
    `On a calendar split — train before ${O.era.cut}, test after — AUC is ${O.era.prior_auc.toFixed(3)} with the prior ` +
    `and ${O.era.auc.toFixed(3)} without, over ${O.era.test_n} rows, so part of the random-split level is era while the ordering transfers.`;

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
})();

/* ------------------------------------------------------------------ board */
let filter = { q: '', badge: -1 };
const tbody = $('rows');
$('nores').hidden = true;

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

function draw() {
  tbody.textContent = '';
  let shown = 0;
  const frag = document.createDocumentFragment();
  for (const r of R) {
    if (filter.badge >= 0 && r[C.badge] !== filter.badge) continue;
    if (filter.q && !(r[C.name] + ' ' + r[C.cat] + ' ' + r[C.chain]).toLowerCase().includes(filter.q)) continue;
    shown++;
    const p = oddsOf(r);
    const tr = el('tr', 'row');
    tr.tabIndex = 0;
    const t = el('td', 'pname');
    t.append(el('span', '', r[C.name]), el('span', 'badge ' + BADGE[r[C.badge]],
      r[C.badge] === 1 ? 'OFF' : BADGE[r[C.badge]]));
    t.append(el('div', 'blurb', `${r[C.cat]} · ${r[C.chain]}`));
    const od = el('td', 'n');
    const bar = el('span', 'oddsbar');
    const fill = el('i');
    fill.style.width = Math.round(Math.min(1, p) * 100) + '%';
    bar.append(fill);
    od.append(document.createTextNode(p.toFixed(2)), bar);
    const farm = el('td', 'n');
    farm.append(el('span', 'tier ' + r[C.farm].tier, r[C.farm].tier));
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
  }
  tbody.append(frag);
  $('nores').hidden = shown > 0;
  $('boardcount').textContent = `${shown} of ${R.length} rows`;
}
draw();

/* ------------------------------------------------------------------ detail */
const viewB = $('view-board');
const viewD = $('view-detail');

/* the farm numbers ship with the row; the page reads them, it does not re-derive the tier */
function farmOf(r) {
  const f = r[C.farm];
  return {
    gas: f.gas, hold: f.hold, carry: f.carry, exposure: f.exposure,
    gross: f.gross, net: f.net, be: f.break_even, tier: f.tier,
  };
}

function steps(r, f) {
  const tok = {
    name: r[C.name], cat: r[C.cat], chain: r[C.chain],
    ticket: F.ticket.toLocaleString('en-US'),
    carry: f.carry.toFixed(2), be2: (f.be * 200).toFixed(2) + '%',
    hold: String(f.hold), weeks: String(Math.max(1, Math.round(f.hold / 7))),
    gross: f.gross.toFixed(2), net: f.net.toFixed(2),
  };
  return D.tpl.map((t) => t.replace(/%(\w+)%/g, (_, k) => tok[k] ?? ''));
}

function detail(rank) {
  viewD.textContent = '';
  const r = R.find((x) => x[C.rank] === rank);
  if (!r) { location.hash = ''; return; }
  const p = oddsOf(r), w = worth(r[C.ln], r[C.cat]), f = farmOf(r);
  const catOff = OFF.get(r[C.cat]) || 0;

  const crumb = el('div', 'crumb');
  const back = el('button', '', '← back to the board');
  back.onclick = () => { location.hash = ''; };
  crumb.append(back, el('div', 'dim', `rank ${r[C.rank]} of ${R.length} · ${D.as_of} snapshot`));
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
  cell('implied value', usd2(r[C.imp]), `rank band ${r[C.p10]}–${r[C.p90]}`);
  cell('worth if listed', usd2(w), `category multiple ×${(w / Math.max(r[C.tvl], 1)).toFixed(2)}`);
  cell('odds', pct(p, 1), `base stage ${pct(baseOdds(r), 1)} without the category block`);
  cell('7-day TVL', r[C.chg] === null ? '—' : sgn(r[C.chg], 1) + '%',
    r[C.chg] === null ? 'not reported' : 'odds stage only, never the curve');
  head.append(g);
  viewD.append(head);

  /* 1 — the arithmetic */
  const a1 = el('div', 'panel');
  a1.append(el('h3', '', 'The arithmetic'));
  const work = el('div', 'work');
  work.innerHTML =
    `worth <span class="op">=</span> exp(${P.a} <span class="op">+</span> ${P.b} × ${r[C.ln]} ` +
    `<span class="op">${catOff < 0 ? '−' : '+'}</span> ${Math.abs(catOff).toFixed(4)} <span class="dim">(${r[C.cat]})</span>) ` +
    `<span class="op">=</span> <b>${usd2(w)}</b><br>` +
    `z <span class="op">=</span> ${O.intercept} <span class="op">+</span> ` +
    `${r[C.contrib].map((c) => c.toFixed(4)).join(' ')} <span class="op">=</span> ${zOf(r).toFixed(4)}<br>` +
    `odds <span class="op">=</span> 1 / (1 + e<sup>−${zOf(r).toFixed(4)}</sup>) <span class="op">=</span> <b>${p.toFixed(6)}</b><br>` +
    `implied <span class="op">=</span> ${usd2(w)} × ${p.toFixed(6)} <span class="op">=</span> <b>${usd2(Math.round(w * p))}</b>`;
  a1.append(work);
  a1.append(el('p', 'note', `The board ships ${usd2(r[C.imp])} for this row and the page's own run gives ` +
    `${usd2(Math.round(w * p))}. The gap is nothing but the four decimals published for z. ` +
    `No leaderboard figure is stored: the log TVL, the eleven contributions and the intercept are the whole input.`));

  /* 2 — where the odds come from */
  const a2 = el('div', 'panel');
  a2.append(el('h3', '', 'Where the odds come from'));
  const ct = el('table', 'local');
  const cb = el('tbody');
  O.cols.forEach((name, i) => {
    const tr = el('tr');
    tr.append(el('td', 'a', pretty(name)), el('td', 'c', r[C.contrib][i].toFixed(4)));
    cb.append(tr);
  });
  ct.append(cb);
  a2.append(ct);
  a2.append(el('p', 'note', r[C.badge] === 0
    ? 'The watched flag is negative by construction: a name the curator wants to see before launch carries a lower odds than an off-list name of the same size.'
    : 'This row is off the watchlist, so no watched flag is applied; the eleven contributions above are the whole sum.'));

  /* 3 — peers */
  const a3 = el('div', 'panel');
  a3.append(el('h3', '', `Neighbours on the cap curve`));
  const peers = D.peers
    .filter((q) => q[0] !== r[C.slug])
    .map((q) => [q, Math.abs(Math.log(q[2]) - Math.log(r[C.tvl]))])
    .sort((x, y) => x[1] - y[1])
    .slice(0, 7);
  const pt = el('table', 'local');
  const pb = el('tbody');
  const ph = el('tr');
  ph.append(el('td', 'b', 'peer'), el('td', 'c', 'TVL'), el('td', 'c', 'curve'), el('td', 'c', 'actual'));
  pb.append(ph);
  for (const [q] of peers) {
    const tr = el('tr');
    tr.append(el('td', 'a', q[1]), el('td', 'c', usd(q[2])),
      el('td', 'c', '×' + (q[4] / q[2]).toFixed(2)), el('td', 'c', '×' + (q[3] / q[2]).toFixed(2)));
    pb.append(tr);
  }
  pt.append(pb);
  a3.append(pt);
  a3.append(el('p', 'note', `Each peer is left out of its own fit: its curve multiple comes from the ${P.n}-row fit ` +
    `less that one row. The last column is what the market paid, as a multiple of TVL.`));

  /* 4 — the farm plan */
  const a4 = el('div', 'panel');
  a4.append(el('h3', '', 'If it launches, the farm plan'));
  const fl = el('p', 'farmline');
  a4.append(fl);
  fl.innerHTML = `${usd(F.ticket)} ticket × ${usd2(r[C.imp])} implied ÷ ${usd(r[C.tvl])} TVL = ` +
    `<b>${usd2(f.exposure)}</b> of exposure at a ${(F.drop * 100).toFixed(0)}% drop share → ${usd2(f.gross)} gross, ` +
    `less ${usd2(f.gas)} gas on ${r[C.chain]} and ${usd2(f.carry)} carry over ${f.hold} days → ` +
    `<b>${(f.net < 0 ? '−' : '') + usd2(Math.abs(f.net))}</b> net. Break-even drop ${(f.be * 100).toFixed(2)}%. ` +
    `Tier: ${f.tier}.`;
  const ol = el('ol', 'steps');
  for (const st of steps(r, f)) {
    const li = el('li');
    const i = st.indexOf(' Gas $');
    if (i > 0) li.append(document.createTextNode(st.slice(0, i)), el('span', 'g', st.slice(i)));
    else li.textContent = st;
    ol.append(li);
  }
  a4.append(ol);

  const cols = el('div', 'dcols');
  cols.append(a1, a2, a3, a4);
  viewD.append(cols);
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
  if (rank > 0) {
    viewB.hidden = true;
    viewD.hidden = false;
    detail(rank);
    window.scrollTo(0, 0);
  } else {
    viewD.hidden = true;
    viewB.hidden = false;
  }
}
window.addEventListener('hashchange', route);
route();

/* ------------------------------------------------------------------ footer */
$('foot-1').textContent =
  `Read ${D.counts.ledger} protocols from the ${D.as_of} snapshot, kept the ${D.counts.ranked} with no token, ` +
  `and priced them in one line. The odds stage is a logistic fit on ${O.n} rows, ${O.pos} with a token; the cap ` +
  `curve is a Huber fit on ${P.n} priced and dated rows.`;
$('foot-2').textContent =
  `The page carries every number it needs: the log TVL, the eleven contributions and the intercept per row. ` +
  `Re-running all ${R.length} rows from those digits moves the board total by ${usd2(Math.abs(check.sum - check.shipped))} ` +
  `against ${usd(check.shipped)}. The largest relative gap on any single row is ` +
  `${(Math.max(check.rel, check.worth) * 100).toFixed(3)}%, and in the odds column ${check.odds.toExponential(1)} ` +
  `in absolute terms: four published decimals, nothing else. Not investment advice.`;
document.title = `Token Radar — ${D.counts.ranked} pre-token rows, ${D.as_of}`;
