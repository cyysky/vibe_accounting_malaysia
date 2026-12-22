// Console error check across sidebar routes.
const PORT = process.env.CDP_PORT || 18800;
const base = 'http://127.0.0.1/vibe';
const routes = ['/dashboard', '/audit-log', '/dashboard/books', '/dashboard/journal', '/reports',
  '/reports/bank-reconciliation', '/receivables', '/receivables/payments', '/receivables/credit-notes',
  '/payables', '/payables/payments', '/payables/debit-notes', '/sales', '/purchase', '/stock',
  '/stock/movements', '/recurring', '/einvoice/configs', '/einvoice/submissions', '/settings/books',
  '/settings/tax-codes', '/settings/fiscal-years', '/settings/bank-accounts', '/settings/users'];
const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const t = list.find((x) => x.type === 'page' && x.url.includes('/vibe/')) || list.find((x) => x.type === 'page');
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
let errors = [];
ws.onmessage = (m) => {
  const j = JSON.parse(m.data);
  if (j.method === 'Log.entryAdded' && j.params.entry.level === 'error') errors.push(j.params.entry.text.slice(0, 160));
  if (j.method === 'Runtime.exceptionThrown') errors.push('EXCEPTION ' + (j.params.exceptionDetails?.text ?? '').slice(0, 160));
  if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); }
};
const send = (method, params = {}) => new Promise((res) => { const n = ++id; pend.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Page.enable'); await send('Log.enable'); await send('Runtime.enable');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
for (const r of routes) {
  errors = [];
  await send('Page.navigate', { url: base + r });
  await sleep(1900);
  const real = errors.filter((e) => !/favicon|net::ERR_ABORTED/i.test(e));
  if (real.length) { bad++; console.log(JSON.stringify({ r, errors: real.slice(0, 4) })); }
}
console.log(`${bad}/${routes.length} routes with console errors`);
ws.close(); process.exit(bad ? 2 : 0);
