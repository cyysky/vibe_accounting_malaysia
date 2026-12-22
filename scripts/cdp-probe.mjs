// Quick look at what the audited tab currently shows.
const PORT = process.env.CDP_PORT || 18800;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const t = list.find((x) => x.type === 'page' && x.url.includes('/vibe/'));
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const j = JSON.parse(m.data); if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } };
const send = (method, params = {}) => new Promise((res) => { const n = ++id; pend.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Runtime.enable');
const expression = process.argv[2] || `JSON.stringify({href:location.href,title:document.title,h1:document.querySelector('h1')?.textContent,buttons:[...document.querySelectorAll('button')].map(b=>b.textContent.trim()).slice(0,30),body:document.body.innerText.slice(0,400)})`;
const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
console.log(r.result?.result?.value ?? JSON.stringify(r).slice(0, 500));
ws.close(); process.exit(0);
