// Collect detail-page links from list pages, then run the overflow audit on them.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
const PORT = process.env.CDP_PORT || 18800;
const width = Number(process.argv[2] || 1024);
const base = 'http://127.0.0.1/vibe';
const lists = ['/receivables', '/payables', '/stock', '/sales', '/purchase', '/recurring',
  '/receivables/credit-notes', '/payables/debit-notes', '/dashboard/journal', '/receivables/payments',
  '/payables/payments', '/settings/users', '/settings/tax-codes', '/settings/books',
  '/settings/bank-accounts', '/settings/fiscal-years', '/stock/movements'];

const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('/vibe/')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((res) => { const n = ++id; pending.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.enable'); await send('Runtime.enable');
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))?.result?.result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const detail = new Set();
for (const l of lists) {
  await send('Page.navigate', { url: base + l });
  await sleep(1800);
  const hrefs = await evaluate(`JSON.stringify([...new Set([...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).filter(h=>/^\\/(receivables|payables|sales|purchase|recurring|stock|settings|dashboard\\/journal|dashboard\\/books)\\//.test(h) && h.split('/').length>=3 && !h.endsWith('/payments') && !h.endsWith('/customers') && !h.endsWith('/suppliers') && !h.endsWith('/movements') && !h.endsWith('/configs')))])`);
  try { for (const h of JSON.parse(hrefs)) detail.add(h); } catch {}
}
const routes = [...detail];
console.log(`found ${routes.length} detail links`);

const probe = `(() => { const out=[]; for (const e of document.querySelectorAll('*')) { if (e.clientWidth>0 && e.scrollWidth>e.clientWidth+2 && getComputedStyle(e).overflowX==='visible') out.push({cls:String(e.className).slice(0,70),sw:e.scrollWidth,cw:e.clientWidth,text:(e.textContent||'').trim().slice(0,45)}); } return JSON.stringify({count:out.length, els:out.slice(0,6)}); })()`;
let bad = 0;
for (const r of routes) {
  await send('Page.navigate', { url: base + r });
  await sleep(2000);
  let d; try { d = JSON.parse(await evaluate(probe)); } catch { d = { count: -1 }; }
  if (d.count !== 0) { bad++; console.log(JSON.stringify({ r, ...d })); }
}
console.log(`Width ${width}: ${bad}/${routes.length} detail pages with overflow`);
ws.close(); process.exit(bad ? 2 : 0);
