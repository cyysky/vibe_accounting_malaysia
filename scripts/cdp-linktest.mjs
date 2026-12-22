// Verify sidebar active state is unique and table links stay under basePath.
const PORT = process.env.CDP_PORT || 18800;
const base = 'http://127.0.0.1/vibe';
const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const t = list.find((x) => x.type === 'page' && x.url.includes('/vibe/')) || list.find((x) => x.type === 'page');
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const j = JSON.parse(m.data); if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } };
const send = (method, params = {}) => new Promise((res) => { const n = ++id; pend.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Page.enable'); await send('Runtime.enable');
const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))?.result?.result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1) sidebar active entries per route
const routes = ['/payables', '/payables/payments', '/payables/suppliers/123257dc-78d3-45c9-acf1-0f138b84975f', '/receivables', '/stock', '/stock/movements', '/dashboard', '/dashboard/books', '/settings/books', '/einvoice/submissions'];
let multi = 0;
for (const r of routes) {
  await send('Page.navigate', { url: base + r });
  await sleep(1500);
  const active = await ev(`JSON.stringify([...document.querySelectorAll('aside a')].filter(a=>/bg-brand-50/.test(a.className)).map(a=>a.getAttribute('href')))`);
  const arr = JSON.parse(active || '[]');
  if (arr.length !== 1) { multi++; console.log('ACTIVE', r, active); } else console.log('active', r, '->', arr[0]);
}

// 2) supplier link from the payables table
await send('Page.navigate', { url: base + '/payables' });
await sleep(1800);
const href = await ev(`(() => { const a=[...document.querySelectorAll('table a')].find(x=>/\\/payables\\/suppliers\\//.test(x.getAttribute('href')||'')); return a ? a.getAttribute('href') : 'none'; })()`);
console.log('supplier link href:', href);
if (href && href !== 'none') {
  const clicked = await ev(`(() => { const a=[...document.querySelectorAll('table a')].find(x=>/\\/payables\\/suppliers\\//.test(x.getAttribute('href')||'')); a.click(); return true; })()`);
  await sleep(1800);
  console.log('after click url:', await ev('location.href'), 'h1:', await ev(`document.querySelector('h1')?.textContent`));
}
console.log(`active-state issues: ${multi}`);
ws.close(); process.exit(multi ? 2 : 0);
