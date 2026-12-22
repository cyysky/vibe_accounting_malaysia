// Minimal smoke seed: one large-value customer invoice so detail pages render
// with realistic full-width amounts during the UI audit.
const base = 'http://127.0.0.1:3004/api';
const j = async (res) => { const t = await res.text(); try { return JSON.parse(t); } catch { return { raw: t.slice(0, 300) }; } };
const loginEnv = await j(await fetch(base + '/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'admin@example.com', password: 'ChangeMe!123' }),
}));
const login = loginEnv.data ?? loginEnv;
if (!login.accessToken) { console.error('login failed', loginEnv); process.exit(1); }
const H = { 'content-type': 'application/json', authorization: 'Bearer ' + login.accessToken };
const custEnv = await j(await fetch(base + '/ar/customers', { headers: H }));
const cust = custEnv.data ?? custEnv;
const list = Array.isArray(cust) ? cust : cust.items ?? cust.customers ?? [];
if (!list.length) { console.error('no customers', JSON.stringify(custEnv).slice(0, 300)); process.exit(1); }
const c = list[0];
const invEnv = await j(await fetch(base + '/ar/invoices', {
  method: 'POST', headers: H,
  body: JSON.stringify({
    customerId: c.id, date: '2026-12-01', dueDate: '2026-12-31', currency: 'MYR',
    lines: [
      { description: 'Enterprise network switch (48-port managed, dual PSU, warranty 5 years)', quantity: 125, unitPrice: 18750.5, discount: 0 },
      { description: 'Rack cabling and installation service', quantity: 12, unitPrice: 4250 },
    ],
  }),
}));
const inv = invEnv.data ?? invEnv;
console.log(JSON.stringify({ customer: c.name, invoiceId: inv.id, number: inv.number, total: inv.total, message: inv.message }));
