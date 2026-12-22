// Log failing network responses on one route.
const PORT = process.env.CDP_PORT || 18800;
const url = process.argv[2] || 'http://127.0.0.1/vibe/settings/users';
const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const t = list.find((x) => x.type === 'page' && x.url.includes('/vibe/')) || list.find((x) => x.type === 'page');
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
const bad = [];
ws.onmessage = (m) => {
  const j = JSON.parse(m.data);
  if (j.method === 'Network.responseReceived' && j.params.response.status >= 400) bad.push({ status: j.params.response.status, url: j.params.response.url });
  if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); }
};
const send = (method, params = {}) => new Promise((res) => { const n = ++id; pend.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Network.enable'); await send('Page.enable');
await send('Page.navigate', { url });
await new Promise((r) => setTimeout(r, 4000));
const me = await send('Runtime.evaluate', { expression: `fetch('/vibe/api/auth/me').then(async r => r.status + ' ' + (await r.text()).slice(0,200))`, awaitPromise: true, returnByValue: true });
console.log('me:', me.result?.result?.value);
console.log(JSON.stringify(bad.slice(0, 15), null, 1));
ws.close(); process.exit(0);
