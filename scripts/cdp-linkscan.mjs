// Scan internal anchors on every sidebar route; report any without /vibe prefix.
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
ws.onmessage = (m) => { const j = JSON.parse(m.data); if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } };
const send = (method, params = {}) => new Promise((res) => { const n = ++id; pend.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Page.enable'); await send('Runtime.enable');
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }))?.result?.result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let bad = 0;
for (const r of routes) {
  await send('Page.navigate', { url: base + r });
  await sleep(1700);
  const raw = await ev(`JSON.stringify([...new Set([...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).filter(h=>h && !/^(https?:|mailto:|#|\\/vibe\\/|\\/api\\/)/.test(h)))])`);
  const arr = JSON.parse(raw || '[]');
  if (arr.length) { bad++; console.log(JSON.stringify({ r, hrefs: arr.slice(0, 8) })); }
}
console.log(`${bad}/${routes.length} routes with un-prefixed internal links`);
ws.close(); process.exit(bad ? 2 : 0);
