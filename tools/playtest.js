// In-page playtest: reads the rendered board, exercises filters/sort/search/detail,
// and reports overflow per viewport plus any JS error. Injected after app.js.
(() => {
  const log = (...a) => console.log('PT', ...a);
  const vw = innerWidth;
  const errs = [];
  addEventListener('error', (e) => errs.push(String(e.message)));

  const rows = document.querySelectorAll('#rows tr.row');
  log('vw', vw, 'scrollWidth', document.documentElement.scrollWidth, 'rows', rows.length);

  // Overflow outside the intentionally scrolling board.
  const past = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1 && !el.closest('.boardwrap')) past.push(el.tagName + '.' + String(el.className).split(' ').join('.') + ':' + Math.round(r.right));
  }
  log('past-right', JSON.stringify(past.slice(0, 6)));

  // Header typography sanity: nothing may render at zero width.
  const zero = [];
  for (const el of document.querySelectorAll('th, .tile, .kpi, .trig, .dgrid .v')) {
    if (el.closest('[hidden]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1) zero.push(el.tagName + '.' + el.className);
  }
  log('zero-width', JSON.stringify(zero.slice(0, 6)));

  // Sort each numeric column and check the order holds.
  const colOf = (k) => [...document.querySelectorAll('table.board thead th')].findIndex((th) => th.dataset.k === k);
  const cellNum = (tr, k) => {
    const i = colOf(k);
    const td = i < 0 ? null : tr.children[i];
    if (!td) return NaN;
    const m = /(-?[0-9.]+)\s*([KMB]?)/.exec(String(td.textContent).replace(/,/g, ''));
    if (!m) return NaN;
    const mul = { K: 1e3, M: 1e6, B: 1e9 }[m[2]] ?? 1;
    return parseFloat(m[1]) * mul;
  };
  for (const k of ['rank', 'tvl', 'worth', 'odds', 'imp']) {
    const th = document.querySelector('th.sort[data-k="' + k + '"]');
    if (!th) continue;
    th.click();
    const dir = th.getAttribute('aria-sort');
    const vals = [...document.querySelectorAll('#rows tr.row')].map((tr) => cellNum(tr, k)).filter((v) => !Number.isNaN(v));
    let ok = true;
    for (let i = 1; i < vals.length; i++) if (dir === 'descending' ? vals[i] > vals[i - 1] + 1e-9 : vals[i] < vals[i - 1] - 1e-9) ok = false;
    log('sort', k, dir, 'ordered', ok, 'n', vals.length);
  }
  document.querySelector('th.sort[data-k="rank"]').click();
  log('sort-reset', document.querySelector('th.sort[data-k="rank"]').getAttribute('aria-sort'));

  // Search: a term in the first row must keep it, a nonsense term must empty.
  const q = document.getElementById('q');
  const firstName = rows[0]?.querySelector('.pname span:not(.badge)')?.textContent ?? '';
  q.value = firstName.slice(0, 4); q.dispatchEvent(new Event('input'));
  log('search', JSON.stringify(firstName.slice(0, 4)), 'kept', document.querySelectorAll('#rows tr.row').length);
  q.value = 'zzzzqqqq'; q.dispatchEvent(new Event('input'));
  log('search-none', document.querySelectorAll('#rows tr.row').length, 'empty-shown', !document.getElementById('nores').hidden);
  q.value = ''; q.dispatchEvent(new Event('input'));

  // Chips: each filter keeps or empties the table consistently.
  for (const chip of document.querySelectorAll('#chips .chip')) {
    chip.click();
    log('chip', JSON.stringify(chip.textContent.trim()), 'rows', document.querySelectorAll('#rows tr.row').length);
    chip.click();
  }

  // Expand the first row's detail, then open the detail view.
  const first = document.querySelector('#rows tr.row');
  if (first) {
    first.querySelector('.xr').click();
    log('xrow', !!document.querySelector('tr.xrow'), 'xbox-fields', document.querySelectorAll('tr.xrow .xf').length);
    document.querySelector('#rows tr.row .xr').click();
  }
  const firstRow = document.querySelector('#rows tr.row');
  if (firstRow) {
    // A row click peeks in place; the detail view opens from the peek's button or the route.
    firstRow.click();
    log('peek', 'shown', !!document.querySelector('#peek .pname2'), 'title', JSON.stringify(document.querySelector('#peek h3')?.textContent));
    location.hash = '#/r/' + firstRow.children[0].textContent;
    log('detail-hash', location.hash);
    // hashchange fires async and later timers reset the hash, so route() is called directly.
    route();
    {
      const view = document.getElementById('view-detail');
      log('detail', 'shown', !view.hidden, 'panels', view.querySelectorAll('.panel').length, 'plan-rows', view.querySelectorAll('table.plan tbody tr').length);
      const back = view.querySelector('.crumb button'); if (back) back.click();
      setTimeout(() => log('detail-back', 'board-shown', !document.getElementById('view-board').hidden), 50);
    }
  }

  // Keyboard: Enter on the first row opens its detail.
  const kr = document.querySelector('#rows tr.row');
  if (kr) {
    location.hash = '';
    kr.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    log('keyboard-enter-hash', location.hash);
  }

  // Exports: capture the blob text the CSV/JSON buttons build.
  const blobs = [];
  const orig = URL.createObjectURL;
  URL.createObjectURL = (b) => { blobs.push(b); return 'blob:x'; };
  for (const id of ['x-csv', 'x-json']) { const b = document.getElementById(id); if (b) b.click(); }
  URL.createObjectURL = orig;
  log('exports', blobs.length, 'types', JSON.stringify(blobs.map((b) => b.type)));
  Promise.all(blobs.map((b) => b.text())).then((texts) => texts.forEach((t, i) => {
    const lines = t.split('\n').filter((l) => l.length);
    log('export', i, 'lines', lines.length, 'first', JSON.stringify(lines[0]?.slice(0, 60)));
  }));

  // Invalid deep links must land somewhere sane, not a blank page.
  for (const bad of ['#/r/99999', '#/q/zzzz', '#/nope']) {
    location.hash = bad;
    setTimeout(() => log('route', bad, 'board', !document.getElementById('view-board').hidden, 'detail', !document.getElementById('view-detail').hidden, 'rows', document.querySelectorAll('#rows tr.row').length), 50);
  }
  setTimeout(() => { location.hash = ''; }, 120);

  // Reprice: the bar's net, seconds, cost and delta must equal the rows' own figures.
  const num = (s) => { const m = /([-+\u2212]?)\$([\d,.]+)/.exec(String(s)); return m ? (m[1] === '\u2212' || m[1] === '-' ? -1 : 1) * parseFloat(m[2].replace(/,/g, '')) : NaN; };
  const rowAgg = () => {
    const out = { net: 0, secs: 0, delta: 0, moved: 0 };
    for (const tr of document.querySelectorAll('#rows tr.row')) {
      out.net += num(tr.querySelector('.fcell b').textContent);
      const fh = [...tr.querySelectorAll('.fcell .fh')].map((e) => e.textContent).join(' ');
      const sm = /([\d,]+)s\b/.exec(fh);
      if (sm) out.secs += parseFloat(sm[1].replace(/,/g, ''));
      const dm = /\u0394([-+\u2212]?\$[\d,.]+)/.exec(fh);
      if (dm) { out.delta += num(dm[1]); out.moved += 1; }
    }
    return out;
  };
  const readSum = () => {
    const t = document.getElementById('rp-sum').textContent;
    const dates = [...t.matchAll(/(\d{4}-\d{2}-\d{2})/g)].map((m) => m[1]);
    return {
      text: t,
      net: num(/board net ([-+\u2212]?\$[\d,.]+)/.exec(t)?.[1]),
      secs: parseFloat((/([\d,]+)s hold/.exec(t)?.[1] ?? 'NaN').replace(/,/g, '')),
      delta: num(/\u0394([-+\u2212]?\$[\d,.]+)/.exec(t)?.[1]),
      moved: parseInt(/(\d+)\/\d+ repriced/.exec(t)?.[1] ?? 'NaN', 10),
      settle: dates.length === 1 ? [dates[0], dates[0]] : dates,
    };
  };
  // The sim clock: every printed settle date must be the snapshot's as_of + that row's hold days.
  const ASOF = Date.parse(window.RADAR.as_of);
  const dateOf = (h) => new Date(ASOF + h * 86400000).toISOString().slice(0, 10);
  const holdsOf = () => [...document.querySelectorAll('#rows tr.row .fcell')].map((e) => {
    const m = /· ([\d.]+)d · settles (\d{4}-\d{2}-\d{2})$/.exec(e.title);
    return { hold: m ? parseFloat(m[1]) : NaN, date: m?.[2] };
  });
  const base = readSum();
  const close = (a, b, tol = 0.011) => Math.abs(a - b) <= tol;
  for (const [id, idx] of [['rp-t', 1], ['rp-w', 2], ['rp-d', 2]]) {
    const sel = document.getElementById(id);
    if (!sel || sel.options.length <= idx) continue;
    sel.selectedIndex = idx; sel.dispatchEvent(new Event('change'));
    const s = readSum(), a = rowAgg(), hs = holdsOf();
    const hmin = hs.length ? dateOf(Math.min(...hs.map((x) => x.hold))) : '\u2014', hmax = hs.length ? dateOf(Math.max(...hs.map((x) => x.hold))) : '\u2014';
    log('reprice', id, 'net-reconciles', close(s.net, a.net), 'secs-reconciles', s.secs === a.secs,
      'delta-reconciles', close(s.delta, s.net - base.net), 'moved-matches', s.moved === a.moved,
      'moved', s.moved, 'of', document.querySelectorAll('#rows tr.row').length,
      'secs-clock-reconciles', close(s.secs / 86400, hs.reduce((q, x) => q + x.hold, 0), 0.01),
      'settle-reconciles', hs.every((x) => x.date === dateOf(x.hold)) && s.settle[0] === hmin && s.settle[1] === hmax);
  }
  const wsel = document.getElementById('rp-w');
  if (wsel) {
    wsel.selectedIndex = 1; wsel.dispatchEvent(new Event('change'));
    const wk = parseInt(wsel.value, 10);
    const firstSecs = [...document.querySelectorAll('#rows tr.row .fh')].map((e) => parseInt((/([\d,]+)s\b/.exec(e.textContent)?.[1] ?? '0').replace(/,/g, ''), 10));
    log('reprice-weeks', wk, 'wk =', wk * 7, 'd', 'every-row-seconds-multiple-of-week', firstSecs.every((x) => x % (wk * 7 * 86400) === 0));
    wsel.selectedIndex = 0; wsel.dispatchEvent(new Event('change'));
  }
  for (const id of ['rp-t', 'rp-d']) { const sel = document.getElementById(id); if (sel) { sel.selectedIndex = 0; sel.dispatchEvent(new Event('change')); } }

  // Back to the shipped plan first: the reprice selects above left a $1K ticket behind.
  rp.t = F.ticket; rp.d = F.drop; rp.w = 0; draw();
  // Fork: both branches for every farm-tier row, from the same function the page draws.
  const farmRows = R.filter((r) => planFor(r).tier === 'farm');
  let forkBad = 0;
  for (const r of farmRows) {
    const x = forkOf(r), f = r[C.farm];
    // net now = gross - gas - carry from the shipped digits, and it equals the shipped net.
    if (Math.round(x.now * 100) !== Math.round(cen(f.gross) - cen(f.gas) - cen(f.carry))) forkBad++;
    if (Math.round(x.now * 100) !== Math.round(f.net * 100)) forkBad++;
    // wait one week = now + 7/hold*(gross - carry).
    if (Math.round(x.wait1 * 100) !== Math.round(x.now * 100 + 7 / f.hold * (cen(f.gross) - cen(f.carry)))) forkBad++;
    if (Math.round(x.delta1 * 100) !== Math.round(x.wait1 * 100) - Math.round(x.now * 100)) forkBad++;
    const want = x.cross > 0 && x.cross <= f.hold / 7 ? 'wait' : 'now';
    log('fork', r[C.rank], JSON.stringify(r[C.name]), 'now', x.now.toFixed(2), 'wait', x.wait1.toFixed(2), 'delta', x.delta1.toFixed(2), 'k*', x.cross, 'pick', x.pick, 'rule', want, 'ok', x.pick === want);
  }
  log('fork-now-eq-net', forkBad === 0 ? 'all ' + farmRows.length : forkBad + ' rows differ');

  // The bracket: each card's printed formula re-adds to the shipped cents.
  const toC = (s) => Math.round(parseFloat(String(s).replace(/[+,$]/g, '').replace(/\u2212/g, '-')) * 100);
  let fxBad = 0;
  for (const r of farmRows) {
    const f = r[C.farm];
    const box = document.createElement('div');
    renderFork(box, r);
    const nowT = box.querySelector('[data-fx="now"]')?.textContent ?? '';
    const waitT = box.querySelector('[data-fx="wait"]')?.textContent ?? '';
    const n = /now = \[(.+?) \u2212 (.+?)\] \u2212 (.+?) = (.+)$/.exec(nowT);
    const w = /wait = (.+?) \+ \[(\d+)\/(\d+) \u00d7 \((.+?) \u2212 (.+?)\)\] = (.+?) \+ \[(.+?)\] = (.+)$/.exec(waitT);
    const weekC = Math.round((cen(f.gross) - cen(f.carry)) * 7 / f.hold);
    const okN = !!n && toC(n[1]) === cen(f.gross) && toC(n[2]) === cen(f.gas) && toC(n[3]) === cen(f.carry) &&
      toC(n[4]) === cen(f.gross) - cen(f.gas) - cen(f.carry) && toC(n[4]) === cen(f.net);
    const okW = !!w && Number(w[2]) === 7 && Number(w[3]) === f.hold && toC(w[4]) === cen(f.gross) &&
      toC(w[5]) === cen(f.carry) && toC(w[6]) === cen(f.net) && toC(w[7]) === weekC && toC(w[8]) === cen(f.net) + weekC &&
      toC(w[8]) === toC(n?.[4]) + weekC;
    if (!okN || !okW) { fxBad++; log('fork-bracket-row', r[C.rank], JSON.stringify(nowT), JSON.stringify(waitT)); }
  }
  log('fork-bracket', fxBad === 0 ? 'all ' + farmRows.length : fxBad + ' rows differ');

  // Pick deletion: keeping a branch removes the other card from the DOM, not just from view.
  if (farmRows[0]) {
    peekAt(farmRows[0]);
    const box = document.querySelector('#peek .fbox');
    const cards = () => [...box.querySelectorAll('.fcard')].map((c) => c.dataset.fork).join('+');
    box.querySelector('.fcard.now .xbtn').click();
    log('fork-dom-keep-now', cards(), 'wait-gone', !document.querySelector('#peek [data-fork="wait"]'));
    box.querySelector('.xbtn.reset').click();
    box.querySelector('.fcard.wait .xbtn').click();
    log('fork-dom-keep-wait', cards(), 'now-gone', !document.querySelector('#peek [data-fork="now"]'));
    box.querySelector('.xbtn.reset').click();
    log('fork-dom-reset', cards());
  }

  // End proof: the printed totals are the sums of the same function, recomputed here.
  const pcs = [...document.querySelectorAll('#proof .pc')];
  const cellB = (k) => pcs.find((p) => p.querySelector('.k').textContent === k)?.querySelector('b')?.textContent ?? '';
  const tierNet = farmRows.reduce((a, r) => a + Math.round(forkOf(r).now * 100), 0) / 100;
  const tierGross = farmRows.reduce((a, r) => a + cen(r[C.farm].gross), 0) / 100;
  const tierGas = farmRows.reduce((a, r) => a + cen(r[C.farm].gas), 0) / 100;
  const tierCarry = farmRows.reduce((a, r) => a + cen(r[C.farm].carry), 0) / 100;
  const impSum = R.reduce((a, r) => a + r[C.imp], 0);
  const gDelta = R.reduce((a, r) => a + r[C.imp] - ghostImp(r), 0);
  const picks = R.map((r) => forkOf(r).pick);
  const nNow = picks.filter((p) => p === 'now').length, nWait = picks.filter((p) => p === 'wait').length;
  const fNow = farmRows.filter((r) => forkOf(r).pick === 'now').length, fWait = farmRows.length - fNow;
  const tierWeek = farmRows.reduce((a, r) => a + Math.round((cen(r[C.farm].gross) - cen(r[C.farm].carry)) * 7 / r[C.farm].hold), 0);
  log('proof-farm-tier', JSON.stringify(cellB('farm tier')), 'sums', money(tierGross), money(tierGas), money(tierCarry), money(tierNet),
    'equal', cellB('farm tier') === `${money(tierGross)} − ${money(tierGas)} − ${money(tierCarry)} = ${money(tierNet)}`,
    'bracket', money(tierWeek / 100), 'wait-sum', money(Math.round(tierNet * 100 + tierWeek) / 100),
    'bracket-eq-wait-delta', tierWeek === Math.round(farmRows.reduce((a, r) => a + Math.round(forkOf(r).delta1 * 100), 0)));
  log('proof-implied', JSON.stringify(cellB('Σ implied')), 'sum', usd(impSum), 'equal', cellB('Σ implied') === usd(impSum));
  log('proof-ghost', JSON.stringify(cellB('ghost rebuild')), 'sum', usd(gDelta), 'equal', cellB('ghost rebuild').startsWith(usd(gDelta)));
  const stripT = document.querySelector('#strip-rival')?.textContent ?? '';
  const mClosed = /closed against the shipped Δ (\$.+?) \(residual (\$.+?), to the dollar\)/.exec(stripT);
  log('strip-ghost-closed', JSON.stringify(mClosed?.[0] ?? ''), 'shipped', usd(D.fork.ghost.delta), 'sum', usd(gDelta),
    'equal', !!mClosed && mClosed[1] === usd(D.fork.ghost.delta) && mClosed[2] === usd(gDelta - D.fork.ghost.delta));
  const mExact = /(\d+) of (\d+) match the shipped base to 1e-6/.exec(stripT);
  log('strip-ghost-exact', JSON.stringify(mExact?.[0] ?? ''), 'shipped', `${D.fork.ghost.match}/${D.fork.ghost.rows}`,
    'equal', !!mExact && mExact[1] === String(D.fork.ghost.rows) && mExact[2] === String(D.fork.ghost.rows) && mClosed?.[2] === '$0');
  log('proof-picks', JSON.stringify(cellB('fork picks')), 'computed', `${nNow} now / ${nWait} wait / 0 unpriced`, 'farm', `${fNow} now / ${fWait} wait`,
    'equal', cellB('fork picks') === `${nNow} now / ${nWait} wait / 0 unpriced`);
  // The claims line: every claim is asserted from the page's own digits at load.
  const claimsT = document.querySelector('#strip-claims')?.textContent ?? '';
  const nGood = (claimsT.match(/✓/g) ?? []).length, nBad = (claimsT.match(/✗/g) ?? []).length;
  log('claims', JSON.stringify(claimsT.slice(0, 160)), 'true', nGood, 'false', nBad,
    'equal', nGood === 6 && nBad === 0 && claimsT.includes(`never farm: ${D.tiers.farm} of ${D.tiers.farm}`));
  // The model block: one coefficient row per column plus the intercept, and the page's z on a row.
  const coefRows = [...document.querySelectorAll('#tbl-coef tbody tr')];
  // The board is sorted, so find the row by slug and read that row's shipped z.
  const r0 = R.find((r) => r[0] === 'bitfi-basis') ?? R[0];
  const zPage = r0[15].reduce((a, b) => a + b, D.odds.intercept);
  log('coef', 'rows', coefRows.length, 'want', D.odds.cols.length + 1, 'z', zPage.toFixed(4), 'shipped', r0[17],
    'equal', coefRows.length === D.odds.cols.length + 1 && Math.abs(zPage - r0[17]) < 5e-5 && coefRows.some((tr) => tr.textContent.startsWith('intercept')));
  // Calibration: the decile table and the dots, and the ECE re-derived from the table.
  const calRows = [...document.querySelectorAll('#tbl-cal tbody tr')];
  const calN = D.held.cal.reduce((a, c) => a + c.n, 0);
  const ecePage = D.held.cal.reduce((a, c) => a + c.n * Math.abs(c.gap), 0) / calN;
  const dots = document.querySelectorAll('#cal-svg circle').length;
  log('calibration', 'rows', calRows.length, 'dots', dots, 'ece', ecePage.toFixed(4), 'shipped', D.held.calib.ece_decile,
    'equal', calRows.length === D.held.cal.length && dots === D.held.cal.length && Math.abs(ecePage - D.held.calib.ece_decile) < 1e-4);
  // The farm profile the bracket is paid on: the peek prints the ticket and all three carries.
  const peekT = document.querySelector('#peek')?.textContent ?? '';
  const carries = [F.carry30, F.carry45, F.carry60].map((c) => '$' + c.toFixed(2));
  log('profile', JSON.stringify(peekT.slice(-220)), 'carries', carries.join(' '),
    'equal', peekT.includes('Profile:') && peekT.includes('$' + F.ticket.toLocaleString('en-US') + ' ticket') && carries.every((c) => peekT.includes(c)));

  log('errors', JSON.stringify(errs));
})();
