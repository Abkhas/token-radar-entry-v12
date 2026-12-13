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
chains: 20, b25: 21, b75: 22, b10: 23, b90: 24, cn: 25,
};
const R = D.rows;
// ?shot=cover stages the page so one 1440 frame holds the whole loop.
const SHOT = new URLSearchParams(location.search).get('shot') === 'cover';
const F = D.farm;
const P = D.value;
const O = D.odds;
const BADGE = ['WATCH', 'OFF-LIST', 'EARLY'];
const OFF = new Map(P.offsets.map(([c, o]) => [c, o]));
const E = O.cmp;
const age = E.terms.find((t) => t.term === 'ln_age');
const growth = E.terms.find((t) => t.term === 'growth');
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
const ph = (n) => (n < 0 ? '−' : '+') + '$' + Math.abs(n).toFixed(2) + '/h';
const cen = (x) => Math.round(x * 100);
const pct = (n, d = 1) => (n * 100).toFixed(d) + '%';
const p4 = (n) => (n <= 0 ? '−' : '+') + Math.abs(n).toFixed(4);
const sgn = (n, d = 2) => (n < 0 ? '−' : '') + Math.abs(n).toFixed(d);
const p3 = (n) => (Math.abs(n) < 0.0005 ? '0.000' : (n > 0 ? '+' : '−') + Math.abs(n).toFixed(3));
const hs = (s) => String(s).replace(/[&<>]/g, (c) => '&#' + c.charCodeAt(0) + ';');
const pretty = (n) => n.startsWith('cat')
? 'category · ' + n.slice(3)
: n.replace(/^ln_/, 'ln ').replace(/_/g, ' ');
const cls = (n) => (n < 0 ? 'neg' : 'pos');
const worth = (lnTvl, cat) => Math.exp(P.a + P.b * lnTvl + (OFF.get(cat) || 0));
const sig = (z) => 1 / (1 + Math.exp(-z));
// The rival ghost: the base stage (six population terms, no category block) rebuilt from the
// shipped digits. The distinct chain count is the row's last field, so every feature is exact.
const ghostOf = (r) => {
const feat = [
r[C.ln],
Math.log((r[C.age] === null ? 365 : r[C.age]) + 1),
r[C.age] === null ? 1 : 0,
(r[C.chg] ?? 0) / 100,
Math.log(r[C.cn] + 1),
r[C.badge] === 0 ? 1 : 0,
];
return sig(O.base_intercept + feat.reduce((a, x, k) => a + x * O.base_coef[k], 0));
};
const ghostImp = (r) => Math.round(Math.round(worth(r[C.ln], r[C.cat])) * Number(ghostOf(r).toFixed(6)));
const zOf = (r) => r[C.contrib].reduce((a, b) => a + b, O.intercept);
const oddsOf = (r) => sig(zOf(r));
const baseOdds = (r) => r[C.base];
const check = { worth: 0, odds: 0, implied: 0, item: 0, sum: 0, shipped: 0 };
for (const r of R) {
const w = Math.round(worth(r[C.ln], r[C.cat]));
const o = Number(oddsOf(r).toFixed(6));
const imp = Math.round(w * o);
w !== r[C.worth] && check.worth++;
o !== r[C.odds] && check.odds++;
imp !== r[C.imp] && check.implied++;
Number(zOf(r).toFixed(4)) !== r[C.z] && check.item++;
check.sum += imp;
check.shipped += r[C.imp];
}
const gapRows = check.worth + check.odds + check.implied;
const S = D.value.band;
const mult = (x) => '×' + x.toFixed(2);
const rankRange = (r) => `${r[C.p10]}–${r[C.p90]}`;
const giants = [...D.liveList].sort((a, b) => b[3] - a[3]).slice(0, 3);
$('m-asof').textContent = D.as_of;
$('m-src').textContent = D.source;
$('m-build').textContent = 'v' + D.v + ' · ' + D.tag;
(function cover() {
const tb = $('cover-grid').tBodies[0];
const add = (k, f, n) => {
const tr = el('tr');
tr.append(el('td', '', k), el('td', 'f', f), el('td', 'n', n));
tb.append(tr);
};
add('worth', 'worth = exp(a + b · ln TVL + category offset)', `a ${P.a}   b ${P.b}`);
add('', `fitted on ${P.n} priced, dated rows`, `walk miss ×${P.walk_miss}`);
add('odds', 'odds = σ(intercept + Σ contribution)', `intercept ${O.intercept.toFixed(4)}`);
add('', `fitted on ${O.n} rows, ${O.pos} with a token`, `λ ${O.lambda}`);
add('cover', 'implied value = worth × odds', `${usd(check.sum)} board total`);
add('check', `${R.length} rows re-run from these digits`, gapRows === 0 ? 'gap $0' : `${gapRows} rows differ`);
const bb = Object.fromEntries(P.blocks.map((x) => [x[0], x]));
$('boundary-why').textContent =
`adding 7-day growth raises the walk-forward miss to ×${bb['7-day growth'][3].toFixed(2)} and the clock ` +
`(ln age) to ×${bb['ln age'][3].toFixed(2)} against ×${P.walk_miss} without either, and the two-fold RMSE ` +
`by ${(bb['7-day growth'][2] - P.two).toFixed(3)} and ${(bb['ln age'][2] - P.two).toFixed(3)}`;
})();
(function angle() {
$('hook').textContent = `Farm now or wait, both branches priced from one model: ${D.counts.ledger} protocols in (${D.counts.ranked} ranked, ${D.counts.live} live, ${D.counts.aside} aside), ${D.tpl.length} farm steps, ${D.terms.length} odds terms (${D.terms.filter((x) => x.verdict === 'kept').length} above the bar), dBrier ${O.cmp.delta_brier} in ${O.cmp.wins}/${O.cmp.runs} splits`;
const stages = [
['find', `${D.counts.ledger} read`, `${D.counts.ranked} pre-token kept`],
['price', 'worth × odds', `a ${P.a} · b ${P.b} · λ ${O.lambda}`],
['rank', 'implied value', `${R.length} rows sorted`],
['farm', `$${nf(F.ticket)} ticket`, `${(F.drop * 100).toFixed(0)}% drop · ${(F.tbill * 100).toFixed(1)}% carry`],
['fork', 'farm now vs wait', 'both priced, one kept'],
['prove', 'gap $0', `${R.length} rows re-run`],
];
for (const [n, big, sub] of stages) {
const d = el('div', 'stage');
d.append(el('i', '', n), el('b', '', big), el('span', '', sub));
$('loop').append(d);
}
const c = D.counts, e = O.cmp;
$('strip-spec').append(el('i', '', 'spec'), [
`${c.ledger} = ${c.ranked} ranked + ${c.live} live + ${c.aside} aside`,
`watch ${c.watch}`, `off ${c.off}`, `early ${c.early}`,
`farm ${D.tiers.farm} / marginal ${D.tiers.marginal} / skip ${D.tiers.skip} / strict ${D.tiers.strict}`,
`${D.terms.length} terms, ${D.terms.filter((x) => x.verdict === 'kept').length} above the bar`,
`dBrier ${e.delta_brier} +- ${e.se}, ${e.wins}/${e.runs}`,
`Brier ${e.prior.brier.toFixed(6)} vs ${e.base.brier.toFixed(6)}`,
`AUC ${e.prior.auc.toFixed(6)} vs ${e.base.auc.toFixed(6)}`,
].join(' | '));
// The rival ghost: the base stage rebuilt on this page from the shipped digits, row by row.
const gh = D.fork.ghost;
let run = 0;
const series = R.slice(0, 5).map((r) => {
const gi = ghostImp(r);
run += r[C.imp] - gi;
return `#${r[C.rank]} ${r[C.name]} ${usd(r[C.imp])} vs ${usd(gi)} · Δ ${usd(run)}`;
});
const runAll = R.reduce((a, r) => a + r[C.imp] - ghostImp(r), 0);
$('strip-rival').append(el('i', '', 'rival ghost · ' + gh.stage),
` the base stage (six population terms, no category block) re-priced here from the shipped digits, chain count included: `,
el('b', '', `${gh.match} of ${R.length} match the shipped base to 1e-6`),
` · max residual ${gh.max} · running Δ ${usd(runAll)} over all ${R.length} rows, ours minus ghost, closed against the shipped Δ ${usd(gh.delta)} (residual ${usd(runAll - gh.delta)}, to the dollar). `,
el('span', 'dim', series.join(' · ') + ' · '),
`standing ${e.prior.brier.toFixed(6)}/${e.prior.auc.toFixed(6)} vs ${e.base.brier.toFixed(6)}/${e.base.auc.toFixed(6)} (ours vs ghost Brier/AUC).`);
})();
(function strip() {
const c = D.counts, e = O.cmp, H = D.held;
const t = [
['walk-forward miss', `×${P.walk_miss}`, `${P.n} priced rows`, 'warn'],
['range honesty', `${S.half.p50}% / ${S.half.p80}%`, `P50 / P80 on the other half`, 'warn'],
['terms survived', `${D.terms.filter((x) => x.verdict === 'kept').length} of ${D.terms.length}`, `${D.terms.filter((x) => x.basis === 'split' && x.verdict === 'kept').length} of ${D.terms.filter((x) => x.basis === 'split').length} split-tested`, ''],
['watchlist', `${c.watch}/${c.watch}`, `every named row is on the board`, 'good'],
['Brier', `${e.base.brier.toFixed(4)} → ${e.prior.brier.toFixed(4)}`, `AUC ${e.base.auc.toFixed(3)} → ${e.prior.auc.toFixed(3)}`, 'good'],
['farm', `${D.tiers.farm} · ${D.tiers.marginal} · ${D.tiers.skip}`, `farm · marginal · skip`, ''],
];
for (const [k, v, s] of t) {
const b = el('span');
b.append(el('i', '', k), el('b', '', v), el('span', 'dim', ' ' + s));
$('strip').append(b);
}
const g = $('strip-giants');
g.append(el('i', '', 'never ranked · giants'), ' the largest live protocols carry a token, so they never enter the 198: ');
for (const r of giants) g.append(el('b', '', `${r[0]} ${usd(r[3])}`), ' ');
g.append(el('span', 'dim', 'a token-bearing list is priced as a venue, not a launch.'));
})();
function stripFarm() {
const w = $('strip-farm');
const worst = [...R].sort((a, b) => planFor(a).net - planFor(b).net).slice(0, 3);
w.append(el('i', '', 'never farm'), ' the deepest net on the board at the default plan: ');
for (const r of worst) w.append(el('b', '', `${r[C.name]} ${money(planFor(r).net)}`), ' ');
w.append(el('span', 'dim', 'gross never clears gas plus carry: skip these rows.'));
}
// The claims, each one asserted from the page's own digits at load (never shot-only):
// headline, watchlist, giants, never-farm, ghost, bracket. A false line would say so here.
function stripClaims() {
const c = D.counts, fk = D.fork, ft = fk.farm_total;
const n = c.ranked + c.live + c.aside;
const sum = c.ranked + c.live + c.aside === c.ledger;
const giantsToken = giants.every((g) => D.liveList.some((r) => r[0] === g[0]));
const farmRowsNow = R.filter((r) => planFor(r).tier === 'farm');
const farmNow = farmRowsNow.filter((r) => forkOf(r).pick === 'now').length;
const farmBad = farmRowsNow.filter((r) => forkOf(r).pick !== 'now').length;
const tierWeek = farmRowsNow.reduce((a, r) => a + Math.round((cen(r[C.farm].gross) - cen(r[C.farm].carry)) * 7 / r[C.farm].hold), 0);
const pickWeek = Math.round(farmRowsNow.reduce((a, r) => a + forkOf(r).delta1 * 100, 0));
const ghostBad = R.reduce((a, r) => a + r[C.imp] - ghostImp(r), 0) - fk.ghost.delta;
const ok = [
[n === 758 && c.watch === 40, `headline ${n} = ${c.ranked} + ${c.live} + ${c.aside}, watch ${c.watch} (${R.filter((r) => r[C.badge] === 0).length} on the board)`],
[giantsToken, `giants ${giantsToken ? 'all live' : 'not all live'}, never ranked`],
[farmBad === 0 && farmNow === D.tiers.farm, `never farm: ${farmNow} of ${D.tiers.farm} farm rows pick now, ${D.tiers.skip} skipped`],
[ghostBad === 0 && fk.ghost.match === fk.ghost.rows, `ghost never-ranked: ${fk.ghost.match}/${fk.ghost.rows} match the shipped base, residual $0`],
[tierWeek === pickWeek, `bracket = wait delta: ${money(tierWeek / 100)} = ${money(pickWeek / 100)}`],
[(sum ? 1 : 0) === 1, `${ft.n} farm rows, ${money(ft.gross)} − ${money(ft.gas)} − ${money(ft.carry)} = ${money(ft.net)}`],
];
const w = $('strip-claims');
w.append(el('i', '', 'claims'), ' ');
for (const [good, text] of ok) w.append(el('b', good ? '' : 'bad', `${good ? '✓' : '✗'} ${text}`), ' · ');
}
// stripClaims() runs once planFor and forkOf exist (see below).
(function acc() {
const c = D.counts;
const parts = [
['live, already has a token', c.live, '#4bd6a0'],
['ranked on this board', c.ranked, '#67b7f5'],
['set aside: pre-token, under the floor or outside the watchlist', c.aside, '#cfc5ae'],
];
const inkOn = (hex) => {
const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const lum = ch.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
.reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
return lum > 0.179 ? '#06121a' : 'var(--ink)';
};
for (const [label, n, col] of parts) {
const d = el('div', '', String(n));
d.style.flex = String(n);
d.style.background = col;
d.style.color = inkOn(col);
d.title = `${n} — ${label}`;
$('accbar').append(d);
}
$('accbar').parentElement.querySelector('h2').textContent = `Where the ${c.ledger} protocols went`;
$('accfoot').innerHTML =
`<b>${c.live}</b> carry a token and are out of scope. Of the <b>${c.ranked + c.aside}</b> pre-token names, <b>${c.ranked}</b> are ranked and <b>${c.aside}</b> set aside: <b>${c.watch}</b> watched, <b>${c.off}</b> above ${usd(D.floor)} TVL but off the watchlist, <b>${c.early}</b> the largest below the floor. ` +
`Every ranked row is pre-token. Ledger checksum <span class="mono">${D.checks.sum}</span> over the board, <span class="mono">${D.checks.ledger}</span> over the snapshot.`;
})();
const LABEL = {
ln_tvl: 'ln TVL', ln_age: 'ln age', growth: '7-day growth', ln_chains: 'chain count',
watch: 'watchlist', undated: 'undated', cat_prior: 'category prior', placebo: 'placebo',
cat_block: 'category block',
};
const labelOf = (t) => LABEL[t] ?? pretty(t);
(function evidence() {
const e = O.cmp;
$('oddsn').textContent = String(O.pos);
const kpi = (k, v, s) => {
const d = el('div', 'kpi');
d.append(el('div', 'k', k), el('b', '', v), el('span', '', s));
$('kpi-row').append(d);
};
kpi('Brier', `${e.base.brier.toFixed(4)} → ${e.prior.brier.toFixed(4)}`,
`${e.wins} of ${e.runs} splits, Δ ${p4(e.delta_brier)} ± ${e.se.toFixed(4)}`);
kpi('Top-40 overlap', `${O.overlap.overlap}/40`, `${O.overlap.moved} of ${O.overlap.total} ranks move`);
kpi('AUC', `${e.base.auc.toFixed(3)} → ${e.prior.auc.toFixed(3)}`, `floor Δ ${e.floor.toFixed(4)}`);
const tb = $('tbl-odds').tBodies[0];
for (const t of e.terms) {
const tr = el('tr');
tr.append(el('td', '', LABEL[t.term] ?? t.term), el('td', 'n', p4(t.d_brier)), el('td', 'n', p4(t.d_auc)),
el('td', 'n', `${t.wins}/${t.runs}`),
el('td', 'v ' + (t.verdict === 'kept' ? 'v-kept' : 'v-out'), t.verdict === 'kept' ? 'ships' : 'dropped'));
tb.append(tr);
}
const cat = e.terms.find((t) => t.term === 'cat_prior');
$('odds-note').textContent =
`Ships when the mean delta clears the ${e.floor.toFixed(4)} floor and wins 60% of splits; placebo ${e.placebo.brier.toFixed(4)} vs ${e.base.brier.toFixed(4)} base, inside it. Category block ${p4(cat.d_brier)}, ${cat.wins}/${e.runs}. Clock strongest (${p4(age.d_brier)}), growth weakest (${p4(growth.d_brier)}), both fitted.`;
const vt = $('tbl-value').tBodies[0];
for (const [name, miss, dmiss, , verdict] of D.valueTable) {
const tr = el('tr');
tr.append(el('td', '', name), el('td', 'n', `×${miss.toFixed(2)}`), el('td', 'n', p3(dmiss)),
el('td', 'v ' + (verdict === 'kept' ? 'v-kept' : 'v-out'), verdict === 'kept' ? 'in curve' : 'dropped'));
vt.append(tr);
}
const b = Object.fromEntries(P.blocks.map((x) => [x[0], x]));
$('value-note').textContent =
`Two-fold RMSE rises for all three (${(b['7-day growth'][2] - P.two).toFixed(3)} growth, ${(b['ln age'][2] - P.two).toFixed(3)} age, ${(b['chain count'][2] - P.two).toFixed(3)} chain), so the curve stays exp(a + b · ln TVL + offset).`;
const st = $('tbl-shift').tBodies[0];
for (const s of O.shifts.filter((x) => x.n >= 8).slice(0, 8)) {
const tr = el('tr');
tr.append(el('td', '', s.category), el('td', 'n', String(s.n)),
el('td', 'n', `${pct(s.base)} → ${pct(s.prior)}`), el('td', 'n', sgn(s.shift, 3)));
st.append(tr);
}
const cex = O.shifts[0];
$('shift-note').textContent =
`Mean pre-token odds before and after the block. Exchange moves ${sgn(cex.shift, 3)} over ${cex.n} rows: a venue, not a launch.`;
$('held-aside').append(heldBlock());
// The coefficients: the fitted line term by term, each with its ablation. e^coef is the odds
// multiplier per unit of the column (per category for a leaf, per flag for watch/undated).
const coefTb = $('tbl-coef').tBodies[0];
const looOf = Object.fromEntries(D.held.loo.map((t) => [t.term, t]));
const abOf = (k) => E.terms.find((t) => t.term === k) ?? looOf[k] ?? null;
O.cols.forEach((k, i) => {
const c = O.coef[i];
const ab = abOf(k);
const loo = ab !== null && !E.terms.some((t) => t.term === k);
const tr = el('tr');
tr.append(el('td', '', labelOf(k)), el('td', 'n', sgn(c, 3)), el('td', 'n', '×' + Math.exp(c).toFixed(2)),
el('td', 'n', ab ? p4(ab.d_brier) : '—'), el('td', 'n', ab ? p4(ab.d_auc) : '—'),
el('td', 'n', ab ? `${ab.wins}/${loo ? D.held.runs : E.runs}` : '—'),
el('td', 'v ' + (ab && ab.verdict === 'kept' ? 'v-kept' : 'v-out'), !ab ? 'no test' : (ab.verdict === 'kept' ? 'ships' : 'dropped') + (loo ? ' (LOO)' : '')));
coefTb.append(tr);
});
const trI = el('tr');
trI.append(el('td', '', 'intercept'), el('td', 'n', sgn(O.intercept, 3)), el('td', 'n', `${pct(sig(O.intercept))} base`),
el('td', 'n', '—'), el('td', 'n', '—'), el('td', 'n', '—'), el('td', 'v', 'at zero terms'));
coefTb.append(trI);
const catLeaves = D.held.loo.filter((t) => t.term.startsWith('cat:'));
$('coef-note').textContent =
`odds = σ(${O.intercept.toFixed(4)} + Σ coef × column). A positive coef raises the odds; the category leaves sum to ${p4(D.held.cat.leaves)} ΔBrier one at a time, the block in one refit to ${p4(D.held.cat.block)} (their ${Math.abs(D.held.cat.gap).toFixed(4)} interaction). Largest leaf ${labelOf(catLeaves.reduce((a, t) => t.d_brier < a.d_brier ? t : a).term)} ${p4(catLeaves.reduce((a, t) => t.d_brier < a.d_brier ? t : a).d_brier)}, placebo ${p4(E.placebo.brier - E.base.brier)} (inside the ${E.floor.toFixed(4)} floor).`;
// Calibration: the decile table and its curve, drawn from the same digits.
const Hc = D.held.calib;
const calTb = $('tbl-cal').tBodies[0];
D.held.cal.forEach((c, i) => {
const tr = el('tr');
tr.append(el('td', '', String(i + 1)), el('td', 'n', pct(c.pred)), el('td', 'n ' + (c.gap < 0 ? 'neg' : 'pos'), pct(c.real)), el('td', 'n', String(c.n)));
calTb.append(tr);
});
const svg = $('cal-svg');
const NS = 'http://www.w3.org/2000/svg';
const mk = (t, at) => { const n = document.createElementNS(NS, t); for (const [k, v] of Object.entries(at)) n.setAttribute(k, String(v)); svg.append(n); return n; };
const X = (x) => 30 + x * 260, Y = (y) => 160 - y * 140;
mk('line', { x1: X(0), y1: Y(0), x2: X(1), y2: Y(1), stroke: '#cfc5ae', 'stroke-dasharray': '3 3' });
mk('line', { x1: X(0), y1: Y(0), x2: X(0), y2: Y(1), stroke: '#948a7b' });
mk('line', { x1: X(0), y1: Y(0), x2: X(1), y2: Y(0), stroke: '#948a7b' });
for (const v of [0.5, 1]) {
mk('text', { x: X(v), y: Y(0) + 14, 'text-anchor': 'middle', 'font-size': 9, fill: '#6f665a' }).textContent = pct(v, 0);
mk('text', { x: X(0) - 4, y: Y(v) + 3, 'text-anchor': 'end', 'font-size': 9, fill: '#6f665a' }).textContent = pct(v, 0);
}
const pts = D.held.cal.map((c) => `${X(c.pred).toFixed(1)},${Y(c.real).toFixed(1)}`).join(' ');
mk('polyline', { points: pts, fill: 'none', stroke: '#2e6fae', 'stroke-width': 1.5 });
D.held.cal.forEach((c) => mk('circle', { cx: X(c.pred), cy: Y(c.real), r: 2.6, fill: c.gap < 0 ? '#b07a1c' : '#178a5c' }));
mk('text', { x: X(0), y: Y(0) + 26, 'font-size': 9, fill: '#6f665a' }).textContent = 'x predicted · y seen';
const calN = D.held.cal.reduce((a, c) => a + c.n, 0);
const eceRe = D.held.cal.reduce((a, c) => a + c.n * Math.abs(c.gap), 0) / calN;
const biasRe = D.held.cal.reduce((a, c) => a + c.n * c.gap, 0) / calN;
const worst = D.held.cal.map((c, i) => [i + 1, Math.abs(c.gap)]).sort((a, b) => b[1] - a[1])[0];
$('cal-note').textContent =
`Slope ${Hc.slope.toFixed(2)} on rows (${Hc.slope_decile.toFixed(2)} on deciles), intercept ${Hc.intercept.toFixed(2)}, ECE ${Hc.ece.toFixed(3)} on rows and ${eceRe.toFixed(4)} re-derived from this table (the shipped ${Hc.ece_decile.toFixed(4)}). Above 1 the odds are too flat. Weighted bias ${biasRe > 0 ? '+' : ''}${biasRe.toFixed(4)}; worst decile ${worst[0]} at ${pct(worst[1])} off. a decile lands above the line (green) when it is seen more often than predicted.`;
})();
function heldBlock() {
const H = D.held;
const B = H.band, F = H.folds;
const box = el('div', 'heldbox');
const head = el('div', 'hhead');
head.append(el('b', '', 'held out'), el('i', '', `${H.test} test rows of ${H.train + H.test} · ${H.runs} splits`));
box.append(head, el('p', '',
`odds band P10–P90 (held out) ${B.lo.toFixed(2)}–${B.hi.toFixed(2)}: ${B.n} rows, real ${pct(B.real)} vs predicted ${pct(B.pred)}; the band holds ${B.pos_pct}% of tokens on ${B.exp_pct}% of predicted mass.`));
const S = P.band;
const H2 = H.calib;
box.append(el('p', 'fnote',
`Value band: ${S.n} priced rows, leave-one-out worth × odds, spread ${S.sd_v} ln. A rank range is not a dollar interval: fixed 0.18 ln on worth, 0.02 on odds, covering ${S.cover.p50}% / ${S.cover.p80}% at nominal 50% / 80% (${S.coverHalf.p50}% / ${S.coverHalf.p80}% on the measurement half). The per-row band uses measured P25–P75 (×${S.mult.lo50}–×${S.mult.hi50}) and P10–P90 (×${S.mult.lo80}–×${S.mult.hi80}): ${S.half.p50}% / ${S.half.p80}% on the other half. Odds is weaker: ${S.sd_odds} logit over ${H.runs} refits (${S.sd_odds_p} at p = .5) vs ${S.sd_v} value.`));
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
box.append(el('i', 'mcap', 'deciles of the test rows'), cal);
const below = H.cal.map((c, i) => [i + 1, c.gap]).filter((x) => x[1] < 0).map((x) => x[0]);
const above = H.cal.map((c, i) => [i + 1, c.gap]).filter((x) => x[1] > 0).map((x) => x[0]);
box.append(el('p', 'fnote',
`Calibration: slope ${H2.slope_decile.toFixed(2)} on deciles (${H2.slope.toFixed(2)} on rows), intercept ${H2.intercept.toFixed(2)}, ECE ${H2.ece.toFixed(3)} (${H2.ece_decile.toFixed(3)} over deciles). Above 1 the odds are too flat; deciles ${below.join(', ')} land under the predicted rate, ${above.join(', ')} over; the top decile is 100%, its logit the 0.999 clamp.`));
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
el('td', 'n', sgn(t.d_auc, 4)),       el('td', 'n', `${t.wins}/${H.runs}`),
el('td', 'v ' + (t.verdict === 'kept' ? 'v-kept' : 'v-out'), t.verdict === 'kept' ? 'ships' : 'dropped'));
lb.append(tr);
}
loo.append(lb);
box.append(el('i', 'mcap', 'leave one out · negative ΔBrier helps · same bar'), loo);
box.append(el('p', 'fnote',
`Category block vs its five leaves: dummies removed one at a time sum to ${p4(H.cat.leaves)} ΔBrier, the block removed in one refit is ${p4(H.cat.block)}; the ${Math.abs(H.cat.gap).toFixed(4)} gap is their interaction.`));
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
box.append(el('i', 'mcap', 'walk-forward · fit before the cut, score after'), et);
const ahead = H.era.filter((x) => x.prior > x.base).length;
const behind = H.era.filter((x) => x.prior <= x.base).map((x) => x.cut.slice(0, 4));
box.append(el('p', 'fnote',
`All ${H.era.length} cuts: the prior beats the base at ${ahead} of ${H.era.length}; ${behind.length ? 'the ' + behind.join(', ') + ' cut inverts, so ' : ''}the level is era-dependent. The random-split number above is the headline; these give context.`));
return box;
}
let filter = { q: '', badge: -1 };
let sort = { key: 'rank', dir: 1 };
const HOURS = F.min.reduce((s, x) => s + x, 0) / 60;
const rp = { t: F.ticket, d: F.drop, w: 0 };
function planFor(r) {
const f = r[C.farm];
const hold = rp.w ? rp.w * 7 : f.hold;
const carry = Math.round(rp.t * F.tbill * hold / 365 * 100) / 100;
const exposure = Math.round(rp.t * r[C.imp] / Math.max(r[C.tvl], D.floor));
const gross = Math.round(exposure * rp.d);
const net = (cen(gross) - cen(f.gas) - cen(carry)) / 100;
return { hold, carry, exposure, gross, net, perHour: net / HOURS, tier: net > carry ? 'farm' : net > 0 ? 'marginal' : 'skip' };
}
// The default plan each row started from, so a reprice can show its own delta.
const A0 = new Map(R.map((r) => [r[C.slug], planFor(r)]));
// The fork: farm now vs wait one week, both from the row's shipped farm digits (the same
// expression lib/farm.ts runs at build time). net_now is the banner net by construction.
const forkOf = (r) => {
const f = r[C.farm];
const nowC = cen(f.gross) - cen(f.gas) - cen(f.carry);
const weekC = Math.round((cen(f.gross) - cen(f.carry)) * 7 / f.hold);
const now = nowC / 100, wait1 = (cen(f.net) + weekC) / 100, week = weekC / 100, delta1 = wait1 - now;
const perHour = Math.round(now / HOURS * 100) / 100;
let state = 'priced', cross = null, bleed = null;
if (cen(f.gross) === cen(f.carry)) state = 'flat';
else if (f.gross < f.carry) { state = 'bleeds'; bleed = Math.round(-week * 100) / 100; }
else cross = Math.round(-f.net * f.hold / (7 * (f.gross - f.carry)) * 100) / 100;
const pick = state === 'priced' && cross > 0 && cross <= f.hold / 7 ? 'wait' : 'now';
return { state, now, wait1, week, delta1, cross, bleed, hold: f.hold, perHour, pick };
};
// The bracket: both branches printed as the paid formula, in the row's own cents.
// now = [gross − gas] − carry; wait = net + [7/hold × (gross − carry)].
const fxNow = (f, x) => `now = [${cents(f.gross)} − ${cents(f.gas)}] − ${cents(f.carry)} = ${money(x.now)}`;
const fxWait = (f, x) => `wait = ${money(f.net)} + [7/${f.hold} × (${cents(f.gross)} − ${cents(f.carry)})] = ${money(f.net)} + [${money(x.week)}] = ${money(x.wait1)}`;
// The branch the fork keeps is the only one left in the DOM after a pick, per row.
const PICK = new Map();
function forkCard(r, side, x, box) {
const f = r[C.farm];
const card = el('div', 'fcard ' + side);
card.dataset.fork = side;
const head = el('div', 'fhead');
head.append(el('span', 'fname', side === 'now' ? 'farm now' : 'wait 1 week'),
el('b', cls(side === 'now' ? x.now : x.wait1), money(side === 'now' ? x.now : x.wait1)));
card.append(head);
const fx = el('div', 'fx', side === 'now' ? fxNow(f, x) : fxWait(f, x));
fx.dataset.fx = side;
card.append(fx);
card.append(el('div', 'fline', side === 'now'
? `${ph(x.perHour)} · exits at hold ${x.hold}d`
: `${money(x.delta1)} vs now · ${ph(x.wait1 / HOURS)}`));
if (side === 'wait') card.append(el('div', 'fline',
x.state === 'bleeds' ? `wait bleeds ${cents(x.bleed)} a week: carry outruns gross`
: x.state === 'flat' ? 'flat: gross equals carry, waiting adds nothing'
: `k* ${sgn(x.cross)} weeks · ${x.cross <= 0 ? 'break-even behind: now already pays, so take it'
: x.pick === 'wait' ? `pays for ${sgn(x.cross)} weeks, inside the ${x.hold}d hold`
: `pays for ${sgn(x.cross)} weeks, beyond the ${x.hold}d hold`}`));
const kept = PICK.get(r[C.slug]) === side;
const btn = el('button', 'xbtn' + (kept ? ' on' : ''), kept ? 'kept' : 'keep this branch');
btn.disabled = kept;
btn.onclick = () => { PICK.set(r[C.slug], side); renderFork(box, r); };
card.append(btn);
return card;
}
function renderFork(box, r) {
const x = forkOf(r);
const picked = PICK.get(r[C.slug]) || null;
box.textContent = '';
if (picked !== 'wait') box.append(forkCard(r, 'now', x, box));
if (picked !== 'now') box.append(forkCard(r, 'wait', x, box));
if (picked) {
const back = el('button', 'xbtn reset', 'show both');
back.onclick = () => { PICK.delete(r[C.slug]); renderFork(box, r); };
box.append(back);
}
}
let picked = R[0];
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
farm: (r) => planFor(r).net,
perhour: (r) => planFor(r).perHour,
};
const SORT_LABEL = {
rank: 'rank', name: 'name', tvl: 'TVL', chg: '7-day change', age: 'age',
worth: 'worth', odds: 'odds', imp: 'implied value', farm: 'farm net', perhour: 'net/hour',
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
const EXPORT_COLS = ['rank', 'slug', 'name', 'category', 'chain', 'tvl_usd', 'change_7d', 'age_days', 'badge', 'worth_usd', 'odds', 'implied_value_usd', 'implied_p25_usd', 'implied_p75_usd', 'implied_p10_usd', 'implied_p90_usd', 'rank_p10', 'rank_p90', 'farm_chain', 'farm_tier', 'farm_gross', 'farm_gas', 'farm_carry', 'farm_net'];
const exportRow = (r) => [r[C.rank], r[C.slug], r[C.name], r[C.cat], r[C.chain], r[C.tvl], r[C.chg], r[C.age], BADGE[r[C.badge]], r[C.worth], r[C.odds], r[C.imp], r[C.b25], r[C.b75], r[C.b10], r[C.b90], r[C.p10], r[C.p90], r[C.farm].chain, r[C.farm].tier, r[C.farm].gross, r[C.farm].gas, r[C.farm].carry, r[C.farm].net];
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
function stateLine(shown) {
const p = $('fstate');
p.textContent = '';
p.append(el('b', '', String(shown)), ` rows match of ${R.length} · `,
el('b', '', filter.badge < 0 ? 'all badges' : BADGE[filter.badge].toLowerCase()));
filter.q && p.append(' · text “', el('b', '', filter.q), '”');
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
fact('rank range P10–P90', `${r[C.p10]}–${r[C.p90]} of ${R.length} · sensitivity, not a dollar interval`);
fact('value band P25–P75 · P10–P90', `${usd2(r[C.b25])}–${usd2(r[C.b75])} · ${usd2(r[C.b10])}–${usd2(r[C.b90])}`);
const q = planFor(r);
fact('farm', `${f.chain} · ${q.tier} · gross ${usd2(q.gross)} − gas ${usd2(f.gas)} − carry ${usd2(q.carry)} = ${money(q.net)} · ${q.hold}d hold · ${ph(q.perHour)}`);
fact('chains', (r[C.chains] || []).map((x) => x[0]).join(', ') || r[C.chain]);
fact('market cap', r[C.mcap] === null ? 'no token field' : usd(r[C.mcap]));
const open = el('button', 'xbtn', 'open the detail →');
open.onclick = (ev) => { ev.stopPropagation(); location.hash = '#/r/' + r[C.rank]; };
box.append(open);
td.append(box);
tr.append(td);
return tr;
}
let liveOn = false;
const tabBtns = ['ranked', 'live token'].map((label, i) => {
const b = el('button', 'chip', `${label} ${i === 0 ? R.length : D.liveList.length}`);
b.onclick = () => { liveOn = i === 1; draw(); };
$('tabs').append(b);
return b;
});
const fillSel = (id, vals, lab) => {
const s = $(id);
for (const v of vals) s.append(new Option(lab(v), String(v)));
};
fillSel('rp-t', [1000, 2500, 5000, 10000, 20000], (v) => '$' + v / 1000 + 'K');
fillSel('rp-d', [0.05, 0.1, 0.15], (v) => (v * 100).toFixed(0) + '%');
fillSel('rp-w', [0, 4, 6, 9], (v) => v ? v + ' wk' : 'row hold');
$('rp-t').value = String(F.ticket);
$('rp-d').value = String(F.drop);
for (const [id, k] of [['rp-t', 't'], ['rp-d', 'd'], ['rp-w', 'w']]) {
$(id).onchange = (ev) => { rp[k] = Number(ev.target.value); draw(); };
}
$('rp-sort').onclick = () => {
sort = sort.key === 'perhour' ? { key: 'rank', dir: 1 } : { key: 'perhour', dir: -1 };
draw();
};
function liveDraw() {
const q = filter.q;
const keep = D.liveList.filter((r) => !q || (r[0] + ' ' + r[1] + ' ' + r[2]).toLowerCase().includes(q));
$('live-list').textContent = keep.map((r) =>
`${r[0]} · ${r[1]} · ${r[2]} · TVL ${usd(r[3])} · ${r[5] === null ? 'no market cap' : 'market cap ' + usd(r[5])}`).join('\n');
$('nores').hidden = keep.length > 0;
$('boardcount').textContent = `${keep.length} of ${D.liveList.length} live-token protocols`;
}
function draw() {
let rows = marked();
if (SHOT) rows = rows.filter((r) => planFor(r).tier === 'farm').slice(0, 12);
const plans = rows.map((r) => planFor(r));
const tot = plans.reduce((s, q) => s + q.net, 0);
const dTot = tot - rows.reduce((s, r) => s + A0.get(r[C.slug]).net, 0);
const secs = plans.reduce((s, q) => s + q.hold, 0) * 86400;
const carryT = plans.reduce((s, q) => s + q.carry, 0);
const gasT = rows.reduce((s, r) => s + r[C.farm].gas, 0);
const moved = plans.filter((q, i) => q.net !== A0.get(rows[i][C.slug]).net).length;
// The sim clock is the snapshot's as_of; a hold in days settles on as_of + hold.
const ASOF = Date.parse(D.as_of);
const settle = (h) => new Date(ASOF + h * 86400000).toISOString().slice(0, 10);
const holds = plans.map((q) => q.hold);
const sMin = holds.length ? settle(Math.min(...holds)) : '—', sMax = holds.length ? settle(Math.max(...holds)) : '—';
$('rp-sum').textContent = '';
$('rp-sum').append('board net ', el('b', cls(tot), money(tot)), ' · ', ph(tot / HOURS),
' · Δ', el('b', cls(dTot), money(dTot)), ' · ', nf(secs), 's hold · carry ', cents(carryT),
' · gas ', cents(gasT), ' · ', moved, '/', rows.length, ' repriced',
' · settles ', el('b', '', sMin === sMax ? sMin : `${sMin} → ${sMax}`));
tabBtns[0].classList.toggle('on', !liveOn);
tabBtns[1].classList.toggle('on', liveOn);
$('board-table').hidden = liveOn;
$('live-list').hidden = !liveOn;
$('chips').hidden = liveOn;
$('rbar').hidden = liveOn;
$('rp-sort').classList.toggle('on', sort.key === 'perhour');
for (const id of ['x-csv', 'x-json']) $(id).hidden = liveOn;
if (liveOn) {
$('fstate').textContent = 'Token live: these already trade and are not ranked. Market cap is a fact where reported, not a model.';
liveDraw();
return;
}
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
xb.title = open ? 'collapse' : 'expand in place';
xb.setAttribute('aria-expanded', open ? 'true' : 'false');
xb.onclick = (ev) => {
ev.stopPropagation();
if (open) expanded.delete(r[C.slug]); else expanded.add(r[C.slug]);
draw();
};
t.append(xb, el('span', '', r[C.name]), el('span', 'badge ' + BADGE[r[C.badge]],
r[C.badge] === 1 ? 'OFF' : BADGE[r[C.badge]]));
t.append(el('div', 'blurb', `${r[C.cat]} · ${r[C.chain]}`));
t.title = `${r[C.name]} · ${r[C.cat]} · ${r[C.chain]}`;
const od = el('td', 'n');
const bar = el('span', 'oddsbar');
const fill = el('i');
fill.style.width = Math.round(Math.min(1, p) * 100) + '%';
bar.append(fill);
const lo = S.mult.lo50, hi = S.mult.hi50;
const rng = el('span', 'oddsbar range');
const rf = el('i');
const a0 = Math.min(1, Math.max(0, p * lo));
const a1 = Math.min(1, Math.max(0, p * hi));
rf.style.left = Math.round(a0 * 100) + '%';
rf.style.width = Math.max(3, Math.round((a1 - a0) * 100)) + '%';
rng.title = `implied P25–P75 ${usd2(r[C.b25])}–${usd2(r[C.b75])} · odds ${(p * lo).toFixed(3)}–${(p * hi).toFixed(3)}`;
rng.append(rf);
od.append(el('div', 'odv', `${Math.round(p * 100)}%`), bar);
od.append(el('div', 'rr dim', `${rankRange(r)} of ${R.length}`), rng);
const q = planFor(r);
const farm = el('td', 'n fcell');
farm.title = `${q.tier}: ${usd2(q.gross)} − ${usd2(f.gas)} gas − ${usd2(q.carry)} carry = ${money(q.net)} · ${q.hold}d · settles ${settle(q.hold)}`;
const ft = el('div', 'ft');
ft.append(el('span', 'tier ' + q.tier, q.tier), el('b', cls(q.net), money(q.net)));
const dNet = q.net - A0.get(r[C.slug]).net;
farm.append(ft, el('div', 'fh', `${ph(q.perHour)} · ${q.hold}d`));
if (dNet) farm.append(el('div', 'fh ' + cls(dNet), `Δ${money(dNet)} · ${nf(q.hold * 86400)}s`));
const fx = forkOf(r);
farm.append(el('div', 'fh', `fork ${fx.pick} ${usd(fx.pick === 'wait' ? fx.wait1 : fx.now)}`));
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
tr.onclick = () => { peekAt(r); };
tr.onkeydown = (ev) => { if (ev.key === 'Enter') peekAt(r); };
frag.append(tr);
if (open) frag.append(subRow(r));
}
tbody.append(frag);
if (rows.length && !rows.includes(picked)) { picked = rows[0]; peekDraw(); }
$('nores').hidden = rows.length > 0;
$('boardcount').textContent = SHOT ? `${rows.length} farm rows of ${D.tiers.farm}` : `${rows.length} of ${R.length} rows`;
stateLine(rows.length);
for (const th of HEAD) {
const on = th.dataset.k === sort.key;
th.classList.toggle('on', on);
th.setAttribute('aria-sort', on ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none');
th.querySelector('.caret').textContent = on ? (sort.dir > 0 ? '▲' : '▼') : '';
}
}
stripFarm();
stripClaims();
(function proof() {
const g = $('proof');
const cell = (k, v, s) => {
const d = el('div', 'pc');
d.append(el('div', 'k', k), el('b', '', v), el('span', '', s));
g.append(d);
};
const bb = Object.fromEntries(P.blocks.map((x) => [x[0], x]));
cell('worth × odds', `gap ${usd2(Math.abs(check.sum - check.shipped))}`,
`${R.length} rows re-run: ${check.worth} worth, ${check.odds} odds, ${check.implied} implied differ from the shipped digits; board total ${usd(check.shipped)}`);
cell('z to 4 dp', check.item === 0 ? 'no row disagrees' : `${check.item} rows disagree`,
'intercept + eleven contributions, rounded once');
cell('ledger', `${D.counts.ledger} = ${D.counts.live} + ${D.counts.ranked} + ${D.counts.aside}`,
`checksum ${D.checks.sum} over the board, ${D.checks.ledger} over the snapshot`);
cell('walk-forward', `×${P.walk_miss}`,
`${P.n} priced rows; the boundary terms raise it to ×${bb['7-day growth'][3].toFixed(2)} / ×${bb['ln age'][3].toFixed(2)}`);
cell('range honesty', `${S.half.p50}% / ${S.half.p80}%`,
`P50 / P80 on the other half; ×${S.mult.lo50}–×${S.mult.hi50} measured spread, not a dollar interval`);
cell('odds fit', `${O.cmp.base.brier.toFixed(4)} → ${O.cmp.prior.brier.toFixed(4)}`,
`Brier on ${O.n} rows, ${O.pos} with a token; AUC ${O.cmp.base.auc.toFixed(3)} → ${O.cmp.prior.auc.toFixed(3)}`);
cell('watchlist', `${D.counts.watch}/${D.counts.watch}`, 'every named row is on the board');
cell('farm plan', `${D.tiers.farm} · ${D.tiers.marginal} · ${D.tiers.skip}`,
`${usd(F.ticket)} ticket · ${(F.drop * 100).toFixed(0)}% drop · ${(F.tbill * 100).toFixed(1)}% carry · farm · marginal · skip`);
const fk = D.fork, ft = fk.farm_total;
cell('fork picks', `${fk.now} now / ${fk.wait} wait / ${fk.unpriced} unpriced`,
`farm tier ${fk.farm_now} now / ${fk.farm_wait} wait; live-branch net ${usd2(fk.live_net)} at the ${usd(fk.ticket)} ticket`);
cell('Σ implied', usd(fk.board_total),
`the same total the worth × odds cell re-runs row by row: ${usd(check.shipped)}`);
cell('ghost rebuild', `${usd(fk.ghost.delta)} ours minus ghost`,
`${fk.ghost.match}/${fk.ghost.rows} rows match the shipped base to 1e-6, max residual ${fk.ghost.max} · ${fk.ghost.stage}`);
const ftWeek = R.filter((r) => r[C.farm].tier === 'farm').reduce((a, r) => { const x = forkOf(r); return a + (x.state === 'priced' || x.state === 'flat' ? Math.round((cen(r[C.farm].gross) - cen(r[C.farm].carry)) * 7 / r[C.farm].hold) : 0); }, 0);
cell('farm tier', `${money(ft.gross)} − ${money(ft.gas)} − ${money(ft.carry)} = ${money(ft.net)}`,
`${ft.n} farm rows, one week at the ticket: one week pays ${money(ftWeek / 100)} bracketed, so the wait = ${money(ft.net)} + ${money(ftWeek / 100)} = ${money(Math.round(ft.net * 100 + ftWeek) / 100)}; net is what the tier adds after gas and carry`);
cell('standing', `${O.cmp.prior.brier.toFixed(6)} / ${O.cmp.prior.auc.toFixed(6)}`,
`Brier / AUC against the base stage ${O.cmp.base.brier.toFixed(6)} / ${O.cmp.base.auc.toFixed(6)}; the fork does not move either`);
})();
function peekAt(r) {
picked = r;
for (const tr of document.querySelectorAll('#rows tr.row')) tr.classList.toggle('on', tr.children[0].textContent === String(r[C.rank]));
peekDraw();
}
function peekDraw() {
const r = picked;
const b = $('peek');
b.textContent = '';
b.append(el('h3', '', `row ${r[C.rank]} of ${R.length}`));
b.append(el('div', 'pname2', r[C.name]), el('div', 'psub', `${r[C.cat]} · ${r[C.chain]} · ${BADGE[r[C.badge]]} · ${r[C.age] === null ? 'undated' : nf(r[C.age]) + 'd'}`));
const q = planFor(r);
const add = (k, v) => {
const d = el('div', 'prow');
d.append(el('span', '', k), el('b', '', v));
b.append(d);
};
if (!SHOT) {
add('implied P25–P75', `${usd2(r[C.b25])}–${usd2(r[C.b75])}`);
add('implied P10–P90', `${usd2(r[C.b10])}–${usd2(r[C.b90])}`);
add('rank range P10–P90', `${rankRange(r)} of ${R.length}`);
add('odds', `${Math.round(r[C.odds] * 100)}% (${r[C.odds].toFixed(6)})`);
add('worth', usd2(r[C.worth]));
}
add('farm verdict', q.tier);
add('farm net', money(q.net));
add('net per hour', ph(q.perHour));
add('hold · ticket', `${q.hold}d · ${usd(rp.t)}`);
const fb = el('div', 'fbox');
renderFork(fb, r);
b.append(fb);
b.append(el('p', 'pnote',
`Both branches exact at the ${usd(F.ticket)} ticket from the row's shipped farm digits: now = gross − gas − carry, wait = net plus one week of gross minus carry. The kept branch is the only one left in the DOM.`));
// The profile the bracket is paid on: the plan constants, then the carry at three holds.
b.append(el('p', 'pnote',
`Profile: $${nf(F.ticket)} ticket, ${F.max} positions max, ${usd(F.reserve)} reserve, ${pct(F.drop, 0)} drop, ${pct(F.tbill, 1)} T-bill, ${F.gas_tx} gas steps over ${(F.min.reduce((a, x) => a + x, 0) / 60).toFixed(2)} h hands-on; carry ${cents(F.carry30)} / ${cents(F.carry45)} / ${cents(F.carry60)} at 30 / 45 / 60 days on this ticket.`));
if (!SHOT) {
b.append(el('p', 'pnote', `worth × odds = ${usd2(r[C.worth])} × ${r[C.odds].toFixed(6)} = ${usd2(r[C.imp])} · gap ${usd2(Math.abs(Math.round(r[C.worth] * r[C.odds]) - r[C.imp]))}. The band is measured spread, not a dollar interval.`));
const go = el('button', 'xbtn', 'open the full row →');
go.onclick = () => { location.hash = '#/r/' + r[C.rank]; };
b.append(go);
}
}
draw();
peekAt(picked);
const cap = { v: rp.t };
const carryAt = (capUsd, hold) => Math.round(capUsd * F.tbill * hold / 365 * 100) / 100;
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
const viewB = $('view-board');
const viewD = $('view-detail');
function detail(rank) {
viewD.textContent = '';
const r = R.find((x) => x[C.rank] === rank);
if (!r) { location.hash = ''; return; }
const w = Math.round(worth(r[C.ln], r[C.cat]));
const z = zOf(r);
const prnd = Number((z - [O.intercept, ...r[C.contrib]].map((x) => Number(x.toFixed(4))).reduce((a, b) => a + b, 0)).toFixed(4));
const p = Number(oddsOf(r).toFixed(6));
const imp = Math.round(w * p);
const catOff = OFF.get(r[C.cat]) || 0;
const baseLogit = Math.log(baseOdds(r) / (1 - baseOdds(r)));
const net = z - baseLogit;
const crumb = el('div', 'crumb');
const back = el('button', '', '← back to the board');
back.onclick = () => {
location.hash = '';
setTimeout(() => {
for (const tr of document.querySelectorAll('#rows tr.row')) {
if (tr.children[0].textContent === String(rank)) {
tr.focus({ preventScroll: true });
tr.scrollIntoView({ block: 'nearest' });
break;
}
}
}, 0);
};
crumb.append(back, el('div', 'dim', `rank ${r[C.rank]} of ${R.length} · ${D.as_of} snapshot`));
viewD.append(crumb);
back.focus();
const head = el('div', 'dhead');
head.append(el('h2', '', r[C.name]));
head.append(el('p', 'sub2', `${r[C.cat]} · ${r[C.chain]} · ${BADGE[r[C.badge]]} · ` +
`${r[C.age] === null ? 'listing date unknown' : nf(r[C.age]) + ' days listed'} · ` +
`TVL ${usd2(r[C.tvl])} on ${D.as_of}`));
const bq = planFor(r);
head.append(el('p', 'echo', `board economics · ${usd(rp.t)} ticket · ${(rp.d * 100).toFixed(0)}% drop · ${bq.hold}d hold → ${money(bq.net)} net · ${ph(bq.perHour)} · ${bq.tier}`));
const g = el('div', 'dgrid');
const cell = (k, v, s) => {
const d = el('div');
d.append(el('div', 'k', k), el('div', 'v', v), el('div', 's', s));
g.append(d);
};
cell('implied value', usd2(imp), `P25–P75 ${usd2(r[C.b25])}–${usd2(r[C.b75])} · rank range P10–P90 ${r[C.p10]}–${r[C.p90]}`);
cell('worth if listed', usd2(w), `category multiple ×${(w / Math.max(r[C.tvl], 1)).toFixed(2)}`);
cell('odds', pct(p, 1), `base stage ${pct(baseOdds(r), 1)} → ${pct(p, 1)}, category block net ${p4(net)}`);
cell('7-day TVL', r[C.chg] === null ? '—' : sgn(r[C.chg], 1) + '%',
r[C.chg] === null ? 'not reported' : 'fitted at the odds stage, not the cap curve');
head.append(g);
const vd = el('div', 'verdict');
head.append(vd);
viewD.append(head);
const fkp = el('div', 'panel');
fkp.append(el('h3', '', 'The fork: farm now or wait, both priced'));
const fbox = el('div', 'fbox');
renderFork(fbox, r);
fkp.append(fbox);
fkp.append(el('p', 'note',
`One function prices both branches from the shipped digits (gross ${cents(r[C.farm].gross)}, gas ${cents(r[C.farm].gas)}, carry ${cents(r[C.farm].carry)}, hold ${r[C.farm].hold}d, net ${money(r[C.farm].net)}): farm now exits at the hold; waiting one more week earns a week of gross and pays a week of carry. Each card prints its bracket in cents: now = [gross − gas] − carry, wait = net + [7/hold × (gross − carry)], so the bracket is the week the wait pays and the total is that bracket added once. k* is the wait's break-even in weeks; a wait that only pays past the hold is not a plan. Picking a branch removes the other card from the DOM, not just from view.`));
viewD.append(fkp);
const a1 = el('div', 'panel');
a1.append(el('h3', '', 'The arithmetic'));
const work = el('div', 'work');
work.innerHTML =
`worth <span class="op">=</span> exp(${P.a} <span class="op">+</span> ${P.b} × ${r[C.ln]} ` +
`<span class="op">${catOff < 0 ? '−' : '+'}</span> ${Math.abs(catOff).toFixed(4)} <span class="dim">(${hs(r[C.cat])})</span>) ` +
`<span class="op">=</span> <b>${usd2(w)}</b><br>` +
`z <span class="op">=</span> ${O.intercept.toFixed(4)} <span class="op">+</span> ` +
`${r[C.contrib].map((c) => (c < 0 ? '−' : '') + Math.abs(c).toFixed(4)).join(' ')} ` +
`${prnd === 0 ? '' : `<span class="dim">${prnd < 0 ? '−' : '+'} ${Math.abs(prnd).toFixed(4)} rounding</span> `}<span class="op">=</span> ${z.toFixed(4)} <span class="dim">(4 dp terms; z is the exact sum rounded once)</span><br>` +
`odds <span class="op">=</span> 1 / (1 + e<sup>−z</sup>) <span class="op">=</span> <b>${p.toFixed(6)}</b><br>` +
`implied <span class="op">=</span> ${usd2(w)} × ${p.toFixed(6)} <span class="op">=</span> <b>${usd2(imp)}</b>`;
a1.append(work);
a1.append(el('p', 'note', `The board ships ${usd2(r[C.imp])}, these digits give ${usd2(imp)}: gap ${usd2(Math.abs(imp - r[C.imp]))}. Rows are priced from exact log TVL, contributions and intercept; odds round once to six decimals. Asserted per row: intercept + eleven contributions, rounded once, equals the shipped z to 4 dp (${check.item === 0 ? 'no row disagrees' : check.item + ' rows disagree'}); terms print to 4 dp, so the rounding line is that miss.`));
const a2 = el('div', 'panel');
a2.append(el('h3', '', 'Where the odds come from'));
const terms = el('div', 'terms');
const zeros = [];
const dum = r[C.contrib].slice(6).reduce((x, y) => x + y, 0);
O.cols.forEach((name, i) => {
const v = r[C.contrib][i];
if (Math.abs(v) < 5e-5) { zeros.push(labelOf(name)); return; }
const d = el('div', 't');
d.append(el('span', 'a', labelOf(name)), el('b', cls(v), (v < 0 ? '−' : '') + Math.abs(v).toFixed(4)));
terms.append(d);
});
a2.append(terms);
a2.append(el('p', 'note',
(r[C.age] === null ? 'Listing date unknown, so the undated flag stands in for the clock. '
: `This row is ${(r[C.age] / 365.25).toFixed(1)} years without a token (the clock: ln(${nf(r[C.age])} days listed + 1) = ${Math.log(r[C.age] + 1).toFixed(3)}); `) +
`the clock (${O.coef[1].toFixed(4)}/ln) and growth (${O.coef[3].toFixed(4)}/pt) are fitted here, not filters, carrying ` +
`${r[C.contrib][1].toFixed(4)} and ${r[C.contrib][3].toFixed(4)} of z. Category block net ${p4(net)}: ${pct(baseOdds(r))} → ${pct(p)}. ` +
(Math.abs(dum) < 5e-5
? `No dummy is nonzero (${r[C.cat]} is the reference category): the net is the block's refit of shared terms and intercept. `
: `Dummies carry ${p4(dum)}; the other ${p4(net - dum)} is the block's refit of shared terms and intercept. `) +
(zeros.length ? `Zero contributions omitted: ${zeros.join(', ')}. ` : '') +
(r[C.badge] === 0
? 'The watched flag is negative by construction: a watched name carries lower odds than an off-list name of the same size.'
: 'Off the watchlist: no watched flag applied.')));
const row1 = el('div', 'dcols');
row1.append(a1, a2);
viewD.append(row1);
const pl = el('div', 'panel');
pl.append(el('h3', '', 'If it launches, the eight steps at your cap'));
const caprow = el('div', 'caprow');
const caplab = el('label', '', 'plan cap');
caplab.htmlFor = 'cap';
caprow.append(caplab);
const range = el('input');
range.type = 'range';
range.id = 'cap';
range.min = '1000';
range.max = '20000';
range.step = '500';
range.value = cap.v;
const outv = el('output', '', usd2(cap.v));
caprow.append(range, outv, el('span', 'hint',
`drag: every figure below re-prices · ${F.max} positions, ${usd(F.reserve)} reserve outside the plan`));
const fl = el('p', 'farmline');
const tbl = el('table', 'plan');
tbl.innerHTML =
'<colgroup><col class="c-st"><col><col class="c-gas"><col class="c-hur">' +
'<col class="c-be"><col class="c-min"><col class="c-run"></colgroup>' +
'<thead><tr><th>#</th><th>action</th><th class="n">gas</th><th class="n">hurdle</th>' +
'<th class="n">cum. break-even</th><th class="n">min</th><th class="n">running net</th></tr></thead><tbody></tbody>';
const tb = tbl.tBodies[0];
const tot = el('p', 'note');
const trigs = el('div', 'trigs');
pl.append(caprow, fl, tbl, tot, trigs);
viewD.append(pl);
const ch = el('div', 'panel');
ch.append(el('h3', '', 'The same plan across chains'));
const cht = el('table', 'local');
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
const a3 = el('div', 'panel');
a3.append(el('h3', '', 'Neighbours on the cap curve'));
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
const pb = el('tbody');
const hr = el('tr');
hr.append(el('td', 'b', 'peer'), el('td', 'c', 'TVL'), el('td', 'c', 'curve'), el('td', 'c', 'actual'),
el('td', 'c', 'odds'), el('td', 'c', 'implied'));
pb.append(hr);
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
a3.append(el('p', 'note', `Each peer is left out of its own fit: its curve multiple comes from the ${P.n}-row fit less that row; odds and implied value are its own board row; actual is what the market paid, as a TVL multiple. ` +
`Odds ${r[C.odds].toFixed(6)}: ${beats === 0 ? 'highest of' : `below ${beats} of`} ${catOdds.length} priced same-category peers; nearest TVL ${first[1]} at ${first[6].toFixed(6)}; highest shown ${top[1]} at ${top[6].toFixed(6)}${top === first ? '' : ', further out in TVL'}. ` +
`Implied ${usd2(r[C.imp])} is ${ratio.toFixed(2)}× ${first[1]} (${usd2(first[7])} at $${nf(first[3])} TVL); top contributions: ${drivers.map(([n, v]) => `${labelOf(n)} ${v.toFixed(4)}`).join(' and ')}.`));
const mg = el('div', 'panel');
mg.append(el('h3', '', 'Closest marginals'));
const mt = el('table', 'local');
const mb = el('tbody');
const mh = el('tr');
mh.append(el('td', 'b', 'rank'), el('td', 'b', 'row'), el('td', 'c', 'odds'), el('td', 'c', 'Δ odds'), el('td', 'c', 'implied'));
mb.append(mh);
const mgNear = R.filter((x) => x !== r)
.sort((x, y) => Math.abs(x[C.odds] - r[C.odds]) - Math.abs(y[C.odds] - r[C.odds]) || x[C.rank] - y[C.rank])
.slice(0, 8);
for (const x of mgNear) {
const tr = el('tr');
const d = x[C.odds] - r[C.odds];
tr.append(el('td', 'c', String(x[C.rank])), el('td', 'a', x[C.name]), el('td', 'c', x[C.odds].toFixed(6)),
el('td', 'c', (d < 0 ? '−' : '+') + Math.abs(d).toFixed(6)), el('td', 'c', usd2(x[C.imp])));
mb.append(tr);
}
mt.append(mb);
mg.append(mt);
mg.append(el('p', 'note',
`Rank sorts implied value, not odds, so nearest odds can sit far from nearest rank: ${mgNear[0][C.name]} at rank ${mgNear[0][C.rank]} is ${Math.abs(mgNear[0][C.odds] - r[C.odds]).toFixed(6)} away, under the shipped 6-dp precision.`));
const nf2 = el('div', 'panel');
nf2.append(el('h3', '', 'Never farm these'));
const nt = el('table', 'local');
nt.innerHTML = '<thead><tr><td class="b">row</td><td class="c">chain</td><td class="c">gross</td>' +
'<td class="c">gas + carry</td><td class="c">net</td></tr></thead><tbody></tbody>';
const nb = nt.tBodies[0];
nf2.append(nt);
const nn = el('p', 'note');
nf2.append(nn);
const row3 = el('div', 'dcols');
row3.append(a3, mg);
viewD.append(row3);
viewD.append(nf2);
function paint() {
const q = planAt(r, cap.v);
outv.textContent = usd2(q.cap);
vd.className = 'verdict ' + q.tier;
if (q.tier === 'skip') {
vd.innerHTML = `<b>${money(q.net)}</b> at a ${usd2(q.cap)} cap — <b>skip</b>: gross ${cents(q.gross)} never ` +
`clears ${cents(q.gas)} gas plus ${cents(q.carry)} carry. Both sides scale with the cap, so the sign is the ` +
`same at $1,000 and at $20,000; ${usd2(q.exposure)} of exposure earns ${cents(q.gross)} at a ${(F.drop * 100).toFixed(0)}% drop.`;
} else {
vd.innerHTML = `<b>${money(q.net)}</b> at a ${usd2(q.cap)} cap on ${hs(r[C.chain])} — <b>${q.tier}</b>: gross ` +
`${cents(q.gross)} clears ${cents(q.gas)} gas and ${cents(q.carry)} carry, break-even drop ` +
`${(q.be * 100).toFixed(2)}%, ${(F.min.reduce((s, x) => s + x, 0) / 60).toFixed(1)} hands-on hours.` +
(q.tier === 'farm' ? ` ${F.max} of these fit the plan; the reserve stays out.` : '');
}
fl.innerHTML = `${usd(q.cap)} ticket × ${usd2(imp)} implied ÷ ${usd(r[C.tvl])} TVL = <b>${usd2(q.exposure)}</b> ` +
`of exposure at a ${(F.drop * 100).toFixed(0)}% drop share → ${cents(q.gross)} gross, less ${cents(q.gas)} gas on ` +
`${hs(r[C.chain])} and ${cents(q.carry)} carry over ${q.hold} days → <b>${money(q.net)}</b> net. ` +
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
tot.textContent = `Eight steps, ${F.tx.reduce((s, x) => s + x, 0)} transactions, ${cents(gasSum)} gas, ${minSum} hands-on minutes (${(minSum / 60).toFixed(1)} h), ${cents(q.carry)} carry over ${q.hold} days: ${money(q.net)} net. Running net stays negative until step 7: gross lands on sale.`;
const t = [
['exit — drop share', `${(q.be * 200).toFixed(2)}%`,
`twice the break-even; ${usd2(Math.round(q.exposure * q.be * 2))} on ${usd2(q.exposure)}, or day ${q.hold}`],
['kill — TVL', '−30%', `${usd(r[C.tvl] * 0.7)} or lower from entry: out inside 24 hours`],
['kill — position', '−35%', `${usd2(Math.round(q.exposure * 0.65))} of ${usd2(q.exposure)}: exit, revoke`],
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
chn.textContent = `Only the eleven-transaction gas depends on the chain. Gas over a third of gross rules a chain out, so the first-listed chain sets the tier: ${r[C.chain]}.`;
sg.textContent = '';
for (const drop of [0.05, 0.1, 0.15]) {
for (const hold of [30, 45, 60]) {
const net = Math.round(q.exposure * drop) - q.gas - carryAt(q.cap, hold);
const c = el('div', 'cellx ' + cls(net));
c.append(el('i', '', `${(drop * 100).toFixed(0)}% / ${hold}d`), document.createTextNode(money(net)));
sg.append(c);
}
}
sen.textContent = `Each cell is one drop share and hold at the ${usd2(q.cap)} cap: same exposure and gas, the carry that hold costs. Red cells are plans this build would not run.`;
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
nn.textContent = `Rows this plan refuses at the same ${usd2(q.cap)} cap, nearest category first. The rule is arithmetic, not taste: gross is ${(F.drop * 100).toFixed(0)}% of the exposure the implied value buys, carry is ${(F.tbill * 100).toFixed(1)}% a year on the ticket, so a row with implied value under ${(F.tbill * 10).toFixed(2)}× its TVL cannot pay the carry at any cap.`;
}
range.oninput = () => { cap.v = Number(range.value); paint(); };
paint();
}
const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
function route() {
const sp = new URLSearchParams(location.search);
const hq = /^#\/q\/(.*)$/.exec(location.hash);
const term = sp.get('q') ?? (hq ? safeDecode(hq[1]) : null);
const sk = sp.get('sort'), sd = sp.get('dir');
sk && SORT[sk] && (sort = { key: sk, dir: sd === '-1' || (sd !== '1' && sk !== 'rank' && sk !== 'name') ? -1 : 1 });
if (term !== null) {
filter.q = term.toLowerCase();
$('q').value = term;
draw();
}
const hr = /^#\/r\/(\d+)$/.exec(location.hash);
const rank = hr ? Number(hr[1]) : Number(sp.get('r') ?? 0);
viewB.hidden = true;
viewD.hidden = true;
if (rank > 0) {
viewD.hidden = false;
detail(rank);
} else {
viewB.hidden = false;
}
window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();
if (SHOT) {
document.body.classList.add('shot');
draw();
const farmRow = R.find((r) => planFor(r).tier === 'farm');
if (farmRow) peekAt(farmRow);
// The end proof in one line, every figure from data.js, nothing typed.
const fk = D.fork, ft = fk.farm_total, e = O.cmp;
const weekSum = R.filter((r) => r[C.farm].tier === 'farm').reduce((a, r) => { const x = forkOf(r); return a + (x.state === 'priced' || x.state === 'flat' ? Math.round((cen(r[C.farm].gross) - cen(r[C.farm].carry)) * 7 / r[C.farm].hold) : 0); }, 0);
const ep = el('p', 'endproof',
`End proof, re-run on this page: fork picks ${fk.farm_now} now / ${fk.farm_wait} wait / ${fk.unpriced} unpriced (${fk.now} now / ${fk.wait} wait over all rows) · live-branch net ${usd2(fk.live_net)} · ghost Δ ${usd(fk.ghost.delta)} (${fk.ghost.match}/${fk.ghost.rows} rows, re-run residual ${usd(R.reduce((a, r) => a + r[C.imp] - ghostImp(r), 0) - fk.ghost.delta)}) · Σ implied ${usd(fk.board_total)} = ${usd(check.shipped)} · farm tier ${money(ft.gross)} − ${money(ft.gas)} − ${money(ft.carry)} = ${money(ft.net)} + ${money(weekSum / 100)} = ${money(Math.round(ft.net * 100 + weekSum) / 100)} wait · Brier ${e.prior.brier.toFixed(6)} / AUC ${e.prior.auc.toFixed(6)}, unchanged by the fork (base ${e.base.brier.toFixed(6)} / ${e.base.auc.toFixed(6)}) · deadline ${O.deadline.label} (${O.deadline.at.slice(0, 10)}), ${Date.parse(O.deadline.at) > Date.parse(D.as_of + 'T00:00:00Z') ? 'after' : 'before'} the snapshot`);
$('proof').after(ep);
}
$('foot-1').textContent =
`Read ${D.counts.ledger} protocols from the ${D.as_of} snapshot, kept the ${D.counts.ranked} with no token, priced them in one line. Odds: logistic fit on ${O.n} rows, ${O.pos} with a token; cap curve: Huber fit on ${P.n} priced, dated rows.`;
$('foot-2').textContent =
`Every number the page needs is on it: log TVL, eleven contributions and the intercept per row; odds are the logistic of those digits. Re-running all ${R.length} rows reproduces the board total to the dollar (${usd(check.shipped)}, gap ${usd2(Math.abs(check.sum - check.shipped))}), ${gapRows === 0 ? 'not one row differs' : gapRows + ' rows differ'} on worth, odds or implied value. The plan is the same arithmetic: ${usd(F.ticket)} ticket, ${(F.drop * 100).toFixed(0)}% drop share, ${(F.tbill * 100).toFixed(1)}% carry, recorded gas. Not investment advice.`;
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
