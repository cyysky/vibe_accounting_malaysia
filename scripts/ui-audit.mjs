// UI overflow audit over CDP (no screenshots needed).
// Usage: node scripts/ui-audit.mjs [width] [routes...]
// Connects to the already-running OpenClaw-managed Edge via its remote debugging port.
const PORT = process.env.CDP_PORT || 18800;
const width = Number(process.argv[2] || 1024);
const base = 'http://127.0.0.1/vibe';
const defaultRoutes = [
  '/dashboard', '/audit-log', '/dashboard/books', '/dashboard/journal', '/reports',
  '/reports/bank-reconciliation', '/receivables', '/receivables/payments',
  '/receivables/credit-notes', '/payables', '/payables/payments', '/payables/debit-notes',
  '/sales', '/purchase', '/stock', '/stock/movements', '/recurring',
  '/einvoice/configs', '/einvoice/submissions', '/settings/books', '/settings/tax-codes',
  '/settings/fiscal-years', '/settings/bank-accounts', '/settings/users',
];
const routes = process.argv.slice(3).length ? process.argv.slice(3) : defaultRoutes;

const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('/vibe/')) || list.find((t) => t.type === 'page');
if (!target) { console.error('no page target'); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((res) => {
  const n = ++id; pending.set(n, res);
  ws.send(JSON.stringify({ id: n, method, params }));
});

await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.enable');
await send('Runtime.enable');

const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const probe = `(() => {
  const out = [];
  for (const e of document.querySelectorAll('*')) {
    if (e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'visible') {
      out.push({ cls: String(e.className).slice(0, 70), sw: e.scrollWidth, cw: e.clientWidth, text: (e.textContent || '').trim().slice(0, 45) });
    }
  }
  return JSON.stringify({ path: location.pathname, docW: document.documentElement.scrollWidth, winW: innerWidth, count: out.length, els: out.slice(0, 8) });
})()`;

const results = [];
for (const route of routes) {
  await send('Page.navigate', { url: base + route });
  await sleep(2200);
  let raw = await evaluate(probe);
  let data;
  try { data = JSON.parse(raw); } catch { data = { error: String(raw).slice(0, 200) }; }
  results.push({ route, ...data });
  console.log(JSON.stringify({ route, count: data.count, path: data.path, els: data.els, error: data.error }));
}
const bad = results.filter((r) => r.count > 0 || r.error);
console.log(`\nWidth ${width}: ${bad.length}/${results.length} routes with horizontal overflow`);
ws.close();
process.exit(bad.length ? 2 : 0);
