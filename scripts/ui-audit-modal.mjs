// Open the primary "New ..." modal on each list page and check overflow.
// Robust: auto-dismisses JS dialogs and times out stalled evaluations.
const PORT = process.env.CDP_PORT || 18800;
const width = Number(process.argv[2] || 1024);
const base = 'http://127.0.0.1/vibe';
const pages = (process.argv[3] ? process.argv.slice(3) : null) || ['/receivables', '/payables', '/stock', '/sales', '/purchase', '/recurring',
  '/receivables/credit-notes', '/payables/debit-notes', '/dashboard/journal', '/receivables/payments',
  '/payables/payments', '/settings/users', '/settings/tax-codes', '/settings/books',
  '/settings/bank-accounts', '/settings/fiscal-years', '/stock/movements', '/einvoice/configs'];

const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('/vibe/')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.method === 'Page.javascriptDialogOpening') {
    ws.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: false } }));
    return;
  }
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}, ms = 15000) => new Promise((res) => {
  const n = ++id; let done = false;
  const timer = setTimeout(() => { if (!done) { done = true; pending.delete(n); res({ timeout: true }); } }, ms);
  pending.set(n, (msg) => { if (!done) { done = true; clearTimeout(timer); res(msg); } });
  ws.send(JSON.stringify({ id: n, method, params }));
});
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
const evaluate = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }, 12000))?.result?.result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const probe = `(() => { const out=[]; for (const e of document.querySelectorAll('*')) { if (e.clientWidth>0 && e.scrollWidth>e.clientWidth+2 && getComputedStyle(e).overflowX==='visible') out.push({cls:String(e.className).slice(0,60),sw:e.scrollWidth,cw:e.clientWidth,text:(e.textContent||'').trim().slice(0,40)}); } return JSON.stringify({modal: !!document.querySelector('[role=dialog]'), count:out.length, els:out.slice(0,5)}); })()`;

let bad = 0;
const hardStop = setTimeout(() => { console.error('WATCHDOG exit'); process.exit(3); }, (pages.length + 2) * 9000);
for (const p of pages) {
  const nav = await send('Page.navigate', { url: base + p }, 15000);
  if (nav.timeout) { console.log(JSON.stringify({ p, timeout: 'navigate' })); continue; }
  await sleep(1500);
  const clicked = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/^(New|Add|Create|Record|Issue)\\b/i.test((x.textContent||'').trim())); if(!b) return false; b.click(); return true; })()`);
  await sleep(800);
  let d; try { d = JSON.parse(await evaluate(probe) ?? '{}'); } catch { d = { count: -1 }; }
  if (!clicked) { console.log(JSON.stringify({ p, skipped: 'no New button' })); continue; }
  if (d.count !== 0) { bad++; console.log(JSON.stringify({ p, ...d })); } else { console.log(JSON.stringify({ p, ok: true, modal: d.modal })); }
  await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/cancel|close/i.test(x.textContent||'')); if(b) b.click(); })()`);
  await sleep(250);
}
clearTimeout(hardStop);
console.log(`Width ${width}: ${bad}/${pages.length} modals with overflow`);
ws.close(); process.exit(bad ? 2 : 0);
