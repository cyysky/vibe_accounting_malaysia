// Refresh the browser session token (same shape the web app stores).
const PORT = process.env.CDP_PORT || 18800;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const t = list.find((x) => x.type === 'page' && x.url.includes('/vibe/')) || list.find((x) => x.type === 'page');
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const j = JSON.parse(m.data); if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } };
const send = (method, params = {}) => new Promise((res) => { const n = ++id; pend.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Runtime.enable');
const expr = `(async () => {
  const r = await fetch('/vibe/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@example.com', password: 'ChangeMe!123' }) });
  const body = await r.json();
  const d = body.data ?? body;
  if (!d.accessToken) return 'login failed ' + JSON.stringify(body).slice(0, 200);
  localStorage.setItem('token', d.accessToken);
  localStorage.setItem('user', JSON.stringify(d.user));
  location.reload();
  return 'ok ' + d.user.email;
})()`;
const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result?.result?.value);
ws.close(); process.exit(0);
