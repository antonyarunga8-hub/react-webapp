// Each test file gets its own throwaway database, so files can run side by side. Fixtures exist only here.
import pg from 'pg';
import { admin, name } from './env.js';
const c = new pg.Client({ connectionString: admin }); await c.connect();
await c.query(`drop database if exists ${name} with (force)`); await c.query(`create database ${name}`); await c.end();

const { migrate, pool, db, tx } = await import('../src/core/db.js');
const { createApp, bootstrap } = await import('../src/app.js');
const { createUser } = await import('../src/modules/auth.js');
const { runDueJobs } = await import('../src/core/events.js');
await migrate(); await bootstrap();
const server = createApp().listen(0); await new Promise(r => server.once('listening', r));
export const base = `http://127.0.0.1:${server.address().port}/api/v1`;
export const root = base.replace('/api/v1', '');
export { db, tx, pool };
export async function done() { server.closeAllConnections(); server.close(); await pool.end(); }
export const jobs = async () => { while (await runDueJobs()); };

export function client(token) {
  const call = async (method, path, body, headers = {}) => {
    const raw = Buffer.isBuffer(body) || typeof body === 'string';
    const r = await fetch(base + path, { method, headers: { ...(body !== undefined && !raw && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }), ...headers }, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
    const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: r.status, body: data, code: data?.error?.code, headers: r.headers };
  };
  return { get: (p, h) => call('GET', p, undefined, h), post: (p, b = {}, h) => call('POST', p, b, h), put: (p, b = {}) => call('PUT', p, b), patch: (p, b = {}) => call('PATCH', p, b), del: (p, b) => call('DELETE', p, b),
    act: (aud, key, id, action, b = {}) => call('POST', `/${aud}/r/${key}/${id}/actions/${action}`, b) };
}
/** Asserts success and returns the body. */
export const ok = async p => { const r = await p; if (r.status >= 300) throw new Error(`Expected success, got ${r.status}: ${JSON.stringify(r.body)}`); return r.body; };
export const PASSWORD = 'correct horse battery';
let n = 0;
export async function person(...roles) {
  const email = `t${++n}@example.test`, u = await tx(d => createUser(d, { name: `Test ${n}`, email, password: PASSWORD, roles: ['customer', ...roles] }));
  const { token } = await ok(client().post('/auth/login', { email, password: PASSWORD, client: 'android' }));
  return { ...client(token), id: u.id, email, token };
}
/** An approved seller with one warehouse, plus a way to list products in it. */
export async function seller(staff, { commission = 1000, kind = 'both' } = {}) {
  const p = await person();
  const v = await ok(p.post('/vendors/apply', { name: `Seller ${n}`, kind, contact_name: 'A', contact_phone: '9000000000', city: 'Hubli', country: 'IN', description: 'A test seller for automated tests' }));
  await ok(staff.act('admin', 'vendors', v.id, 'approve', { commission_bps: commission, note: 'test' }));
  const w = await ok(p.post('/vendor/r/warehouses', { name: 'Main', code: `W${n}`, city: 'Hubli', country: 'IN' }));
  const product = async ({ price = 10000, stock = 10, weight = 500, publish = true, ...x } = {}) => {
    const { wholesale, ...rest } = x;
    const pr = await ok(p.post('/vendor/r/products', { name: `Product ${++n}`, description: 'd', weight_g: weight, retail_enabled: true, wholesale_enabled: !!wholesale, returnable: true, ...rest }));
    const va = await ok(p.post('/vendor/r/variants', { product_id: pr.id, sku: `SKU-${n}`, name: 'Standard', price_minor: price, ...wholesale }));
    if (stock) await ok(p.post('/vendor/r/stock', { warehouse_id: w.id, variant_id: va.id, on_hand: stock }));
    if (publish) { await ok(p.act('vendor', 'products', pr.id, 'submit')); await ok(staff.act('admin', 'products', pr.id, 'publish')); }
    return { id: pr.id, variant: va.id, sku: `SKU-${n}` };
  };
  return { ...p, vendor: v.id, slug: v.slug, warehouse: w.id, product };
}
export const address = { name: 'Buyer', phone: '9000000001', line1: '1 Test Street', city: 'Hubli', region: 'Karnataka', postal_code: '580020', country: 'IN' };
export async function buy(who, lines, { method = 'cod', key = `k${++n}`, ...x } = {}) {
  for (const [v, q] of lines) await ok(who.put(`/cart/items/${v}`, { qty: q }));
  return who.post('/checkout', { address, payment_method: method, client: 'android', ...x }, { 'idempotency-key': key });
}
export const payOnline = (who, paymentId, outcome = 'succeeded') => ok(who.post(`/dev/sandbox-payments/${paymentId}`, { outcome }));
export async function fulfil(s, orderId) {
  const vo = await db.one('select id from vendor_orders where order_id=$1 and vendor_id=$2', [orderId, s.vendor]);
  await ok(s.act('vendor', 'fulfilment', vo.id, 'pack')); await ok(s.act('vendor', 'fulfilment', vo.id, 'ship', { carrier: 'Test Courier', tracking_number: 'T1' })); await ok(s.act('vendor', 'fulfilment', vo.id, 'deliver'));
  return vo.id;
}
export const ledgerBalanced = async () => (await db.one('select count(*)::int n from (select txn_id from ledger_entries group by 1 having sum(debit_minor)<>sum(credit_minor)) x')).n === 0;
