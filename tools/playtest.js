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
    firstRow.click();
    log('detail-hash', location.hash);
    setTimeout(() => {
      const view = document.getElementById('view-detail');
      log('detail', 'shown', !view.hidden, 'panels', view.querySelectorAll('.panel').length, 'plan-rows', view.querySelectorAll('table.plan tbody tr').length);
      const back = view.querySelector('.crumb button'); if (back) back.click();
      setTimeout(() => log('detail-back', 'board-shown', !document.getElementById('view-board').hidden), 50);
    }, 50);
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

  // Reprice selects must change the farm column sum.
  const sum = () => document.getElementById('rp-sum').textContent;
  const before = sum();
  const sel = document.getElementById('rp-t');
  if (sel && sel.options.length > 1) { sel.selectedIndex = 1; sel.dispatchEvent(new Event('change')); }
  log('reprice-changed', before !== sum());

  log('errors', JSON.stringify(errs));
})();
