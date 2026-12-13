// Round audit: re-derive the board's counts and totals from the snapshot and out/board.json.
const fs = require('fs');
const snap = JSON.parse(fs.readFileSync('../kit197/token-radar-01-kit/input/snapshot.json', 'utf8'));
const board = JSON.parse(fs.readFileSync('out/board.json', 'utf8'));
const rows = board.rows;
const dataSrc = fs.readFileSync('out/data.js', 'utf8');
const vm = require('vm');
const box = {};
vm.runInNewContext(dataSrc, { window: box });
const D = box.RADAR;
const out = [];
const check = (name, ok, detail) => { out.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`); return ok; };

const watch = new Set(snap.watchlist);
const slugs = new Set(rows.map((r) => r.slug));
check('rows 100-4000', rows.length >= 100 && rows.length <= 4000, `${rows.length}`);
check('every watchlist protocol on the board', snap.watchlist.every((w) => slugs.has(w)), `${snap.watchlist.length} watched, ${snap.watchlist.filter((w) => slugs.has(w)).length} on board`);
const c = D.counts;
check('counts reconcile', c.ledger === snap.protocols.length && c.ranked + c.live + c.aside === c.ledger,
  `${c.ledger} = ${c.ranked} + ${c.live} + ${c.aside}`);
check('watch split', c.watch + c.off + c.early === c.ranked, `${c.watch} + ${c.off} + ${c.early} = ${c.ranked}`);
check('no ranked row already listed', rows.every((r) => snap.protocols.find((p) => p.slug === r.slug).symbol === null));
check('ranks 1..n', rows.every((r, i) => r.rank === i + 1));
const t = D.tiers;
check('tiers sum', t.farm + t.marginal + t.skip === rows.length, `${t.farm} + ${t.marginal} + ${t.skip}`);
const sumImp = rows.reduce((a, r) => a + r.implied_value_usd, 0);
check('sum implied = board total', sumImp === D.fork.board_total, `${sumImp} vs ${D.fork.board_total}`);
const farmRows = rows.filter((r) => r.farm.tier === 'farm');
const cents = (xs, k) => xs.reduce((a, r) => a + Math.round(r.farm[k] * 100), 0);
const ft = D.fork.farm_total;
check('farm totals', ft.n === farmRows.length &&
  cents(farmRows, 'gross') === Math.round(ft.gross * 100) && cents(farmRows, 'gas') === Math.round(ft.gas * 100) &&
  cents(farmRows, 'carry') === Math.round(ft.carry * 100) && cents(farmRows, 'net') === Math.round(ft.net * 100),
  `n ${ft.n} gross ${ft.gross} gas ${ft.gas} carry ${ft.carry} net ${ft.net}`);
check('farm totals reconcile', Math.round(ft.gross * 100) - Math.round(ft.gas * 100) - Math.round(ft.carry * 100) === Math.round(ft.net * 100));
check('every row 8 steps', rows.every((r) => r.farm_steps.length === 8), `${[...new Set(rows.map((r) => r.farm_steps.length))]}`);
const fk = D.fork;
check('fork picks cover farm rows', fk.farm_now + fk.farm_wait === farmRows.length, `${fk.farm_now} + ${fk.farm_wait}`);
check('fork picks cover all priced rows', fk.now + fk.wait + fk.unpriced === rows.length, `${fk.now} + ${fk.wait} + ${fk.unpriced}`);
const order = rows.every((r, i) => i === 0 || rows[i - 1].implied_value_usd >= r.implied_value_usd);
check('rank sorts implied value', order);
check('hooks: 758 in spec line', `${c.ledger}` === '758');
check('spec terms 7', D.terms.length === 7, `${D.terms.length}`);
check('kept count matches terms', D.kept === D.terms.filter((x) => x.verdict === 'kept').length, `${D.kept}`);
const gap = rows.filter((r) => {
  const w = Math.round(Math.exp(D.value.a + D.value.b * Math.log(r.tvl_usd + 1) + (Object.fromEntries(D.value.offsets.map((o) => [o[0], o[1]]))[r.category] || 0)));
  return w !== r.value_usd;
}).length;
check('worth re-derives', gap === 0, `${gap} rows differ`);
const bandKeys = ['implied_p10_usd', 'implied_p25_usd', 'implied_p75_usd', 'implied_p90_usd'];
check('bands ordered', rows.every((r) => r.implied_p10_usd <= r.implied_p25_usd && r.implied_p25_usd <= r.implied_p75_usd && r.implied_p75_usd <= r.implied_p90_usd));
check('rank bands ordered', rows.every((r) => r.rank_p10 <= r.rank_p90));
const shots = fs.readdirSync('screenshots').filter((n) => !n.startsWith('.'));
const dims = shots.map((n) => {
  const b = fs.readFileSync('screenshots/' + n);
  return [n, b.readUInt32BE(16), b.readUInt32BE(20), b.length];
});
check('screenshots 3-4', shots.length >= 3 && shots.length <= 4, shots.join(', '));
check('screenshots within caps', dims.every(([, w, h, bytes]) => Math.max(w, h) <= 1440 && Math.min(w, h) >= 800 && bytes <= 524288), dims.map(([n, w, h, b]) => `${n} ${w}x${h} ${b}B`).join(' | '));
check('screenshots at 1440 long side', dims.every(([, w, h]) => Math.max(w, h) === 1440));
console.log(out.join('\n'));
console.log(out.some((l) => l.startsWith('FAIL')) ? 'ROUND FAIL' : 'ROUND CLEAN');
