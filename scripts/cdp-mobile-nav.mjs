// Mobile-width check: menu button opens the drawer, nav works, drawer closes.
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
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }))?.result?.result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const sizes = [[390, 844], [320, 700], [768, 900], [1024, 800]];
let failed = 0;
for (const [w, h] of sizes) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 640 });
  await send('Page.navigate', { url: base + '/dashboard' });
  await sleep(1800);
  const before = JSON.parse(await ev(`JSON.stringify({ hamburger: !!document.querySelector('button[aria-label="Open navigation"]'), shown: (()=>{const b=document.querySelector('button[aria-label="Open navigation"]'); return b ? getComputedStyle(b).display !== 'none' : false})(), asideVisible: (()=>{const a=document.querySelector('aside'); return a ? getComputedStyle(a).display !== 'none' : false})() })`));
  let result = { w, ...before };
  if (before.shown) {
    await ev(`document.querySelector('button[aria-label="Open navigation"]').click()`);
    await sleep(600);
    const drawer = JSON.parse(await ev(`JSON.stringify({ open: !!document.querySelector('[role=dialog][aria-label="Navigation"]'), links: document.querySelectorAll('[role=dialog][aria-label="Navigation"] nav a').length, overflowX: (()=>{const d=document.documentElement; return d.scrollWidth > d.clientWidth+1})() })`));
    result.drawer = drawer;
    if (!drawer.open || drawer.links < 20) failed++;
    // navigate via drawer
    await ev(`(() => { const a=[...document.querySelectorAll('[role=dialog][aria-label="Navigation"] nav a')].find(x=>x.getAttribute('href')==='/vibe/payables'); a.click(); })()`);
    await sleep(1800);
    result.afterNav = JSON.parse(await ev(`JSON.stringify({ url: location.pathname, h1: document.querySelector('h1')?.textContent, drawerOpen: !!document.querySelector('[role=dialog][aria-label="Navigation"]'), active: [...document.querySelectorAll('aside a')].filter(a=>/bg-brand-50/.test(a.className)).map(a=>a.getAttribute('href')) })`));
    if (result.afterNav.h1 !== 'Payables') failed++;
    if (result.afterNav.drawerOpen) failed++;
    if (result.afterNav.active.length !== 1) failed++;
  } else {
    if (!before.asideVisible) failed++;
  }
  console.log(JSON.stringify(result));
}
console.log('failures:', failed);
ws.close(); process.exit(failed ? 2 : 0);
