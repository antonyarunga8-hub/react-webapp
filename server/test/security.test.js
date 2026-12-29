import test, { after } from 'node:test'; import assert from 'node:assert/strict';
import { client, person, seller, ok, db, done, base, PASSWORD, jobs } from './helpers.js';
import { totp, newTotpSecret, checkTotp, encrypt, decrypt, hashPassword, verifyPassword } from '../src/core/crypto.js';
import { routes } from '../src/core/http.js';
import { resources, toCsv } from '../src/core/resources.js';
after(done);
const eq = assert.equal;

test('TOTP matches the RFC 6238 SHA-1 vectors', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // "12345678901234567890"
  for (const [t, code] of [[59, '94287082'], [1111111109, '07081804'], [1234567890, '89005924'], [20000000000, '65353130']]) eq(totp(secret, Math.floor(t / 30), 8), code);
  const s = newTotpSecret(); eq(checkTotp(s, '000000x'), null); assert.ok(checkTotp(s, totp(s)));
});
test('passwords are salted scrypt and secrets are encrypted', async () => {
  const [a, b] = await Promise.all([hashPassword('x'.repeat(12)), hashPassword('x'.repeat(12))]); assert.notEqual(a, b);
  assert.ok(await verifyPassword('x'.repeat(12), a)); assert.ok(!await verifyPassword('nope', a)); eq(await verifyPassword('plain', 'plain'), false);
  const e = encrypt('hello'); assert.ok(!e.includes('hello')); eq(decrypt(e), 'hello'); assert.throws(() => decrypt(e.slice(0, -4) + 'AAAA'));
});
test('every protected route rejects anonymous callers, and every staff route rejects customers', async () => {
  const anon = client(), cust = await person(), id = '00000000-0000-0000-0000-000000000000'; let checked = 0;
  for (const r of routes) {
    if (r.auth === 'public') continue;
    const path = r.path.replace(/:key/, 'orders').replace(/:\w+/g, id), m = { get: 'get', post: 'post', put: 'put', patch: 'patch', delete: 'del' }[r.method];
    eq((await anon[m](path)).status, 401, `${r.method} ${r.path} anonymous`); checked++;
    if (r.path.startsWith('/admin') || r.path.startsWith('/vendor/') || !['user', 'vendor'].includes(r.auth)) eq((await cust[m](path)).status, 403, `${r.method} ${r.path} customer`);
  }
  assert.ok(checked > 60);
});
test('each staff role sees only the sections its permissions allow', async () => {
  const { ROLES } = await import('../src/core/permissions.js');
  await Promise.all(['support_agent', 'finance', 'copywriter', 'procurement_staff', 'executive'].map(async role => {
    const s = await person(role), perms = ROLES[role].permissions;
    for (const r of resources.values()) eq((await s.get(`/admin/r/${r.key}`)).status, perms.includes(r.read) ? 200 : 403, `${role} ${r.key}`);
  }));
});
test('administrators can open every section, detail view and export', async () => {
  const a = await person('admin');
  for (const r of resources.values()) { const x = await a.get(`/admin/r/${r.key}`); eq(x.status, 200, `${r.key}: ${JSON.stringify(x.body)}`); eq((await a.get(`/admin/r/${r.key}?format=csv`)).status, 200, r.key); if (x.body.items[0]) eq((await a.get(`/admin/r/${r.key}/${encodeURIComponent(x.body.items[0].id)}`)).status, 200, `${r.key} detail`); if (r.search.length) eq((await a.get(`/admin/r/${r.key}?q=a%25`)).status, 200, `${r.key} search`); }
  const meta = await ok(a.get('/admin/meta')); eq(meta.resources.length, resources.size);
  for (const area of (await ok(a.get('/admin/analytics'))).areas ?? []) eq((await a.get(`/admin/analytics/${area.key ?? area}`)).status, 200);
  for (const p of ['/admin/queue', '/admin/system', '/admin/integrations', '/admin/settings']) eq((await a.get(p)).status, 200, p);
});
test('registration ignores or rejects any attempt to choose a role', async () => {
  const r = await client().post('/auth/register', { name: 'E', email: 'e@example.test', password: PASSWORD, role: 'admin', client: 'ios' }); eq(r.status, 400);
  const g = await ok(client().post('/auth/register', { name: 'E', email: 'e@example.test', password: PASSWORD, client: 'ios' }));
  const me = await ok(client(g.token).get('/me')); assert.deepEqual(me.user.roles, ['customer']); eq(me.user.is_staff, false);
  eq((await client(g.token).patch('/me', { roles: ['admin'] })).status, 400);
  eq((await client().post('/auth/register', { name: 'E', email: 'E@example.test', password: PASSWORD })).code, 'email_taken');
});
test('staff without user management cannot grant roles; the last administrator is protected', async () => {
  const admin = await db.one(`select u.id from users u join user_roles r on r.user_id=u.id where r.role='admin'`), a2 = await person('admin'), ops = await person('operations');
  eq((await ops.act('admin', 'staff', ops.id, 'grant', { role: 'admin' })).status, 403);
  await ok(a2.act('admin', 'staff', admin.id, 'revoke', { role: 'admin' })); eq((await a2.act('admin', 'staff', a2.id, 'revoke', { role: 'admin' })).status, 409);
  eq((await a2.act('admin', 'staff', a2.id, 'suspend', { reason: 'x' })).status, 409);
});
test('sellers cannot reach another seller’s records', async () => {
  const admin = await person('admin'), a = await seller(admin), b = await seller(admin), p = await a.product();
  for (const [k, id] of [['products', p.id], ['variants', p.variant], ['warehouses', a.warehouse], ['stock', `${a.warehouse}:${p.variant}`]]) {
    eq((await b.get(`/vendor/r/${k}/${id}`)).status, 404, k); assert.ok(!(await ok(b.get(`/vendor/r/${k}`))).items.some(x => x.id === id));
  }
  eq((await b.patch(`/vendor/r/variants/${p.variant}`, { price_minor: 1 })).status, 404);
  eq((await b.post('/vendor/r/variants', { product_id: p.id, sku: 'steal', name: 'x', price_minor: 1 })).status, 400);
  eq((await b.post('/vendor/r/stock', { warehouse_id: a.warehouse, variant_id: p.variant, on_hand: 5 })).status, 400);
  eq((await b.post(`/vendor/r/products?vendor_id=${a.vendor}`, { name: 'x', weight_g: 1, retail_enabled: true, wholesale_enabled: false, returnable: true })).status, 403);
  eq((await a.act('vendor', 'products', p.id, 'publish')).status, 404); // moderation is staff-only
  eq((await a.patch(`/vendor/r/vendors/${a.vendor}`, { commission_bps: 0 })).status, 400);
  for (const r of resources.values()) eq((await a.get(`/vendor/r/${r.key}`)).status, r.vendor ? 200 : 404, r.key);
});
test('cookie sessions need the client header and a trusted origin', async () => {
  const p = await person(), r = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: p.email, password: PASSWORD }) });
  const set = r.headers.get('set-cookie'); assert.match(set, /HttpOnly/); assert.match(set, /SameSite=Lax/); const cookie = set.split(';')[0]; eq((await r.json()).token, undefined);
  const patch = h => fetch(`${base}/me`, { method: 'PATCH', headers: { cookie, 'content-type': 'application/json', ...h }, body: '{"name":"New"}' }).then(x => x.status);
  eq(await patch({}), 403); eq(await patch({ 'x-apse-client': 'web', origin: 'https://evil.example' }), 403); eq(await patch({ 'x-apse-client': 'web', origin: 'http://localhost:3000' }), 204);
  const pre = await fetch(`${base}/me`, { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }); eq(pre.headers.get('access-control-allow-origin'), null);
});
test('accounts lock after repeated bad passwords, and codes cannot be replayed', async () => {
  const p = await person(); for (let i = 0; i < 8; i++) eq((await client().post('/auth/login', { email: p.email, password: 'wrong' })).code, 'bad_credentials');
  eq((await client().post('/auth/login', { email: p.email, password: PASSWORD })).code, 'account_locked');
  const m = await person(), { secret } = await ok(m.post('/auth/mfa/setup', { password: PASSWORD })); await ok(m.post('/auth/mfa/confirm', { otp: totp(secret) }));
  const login = otp => client().post('/auth/login', { email: m.email, password: PASSWORD, otp });
  eq((await login()).code, 'otp_required'); eq((await login(totp(secret))).code, 'bad_otp'); // same step as setup
  await ok(login(totp(secret, Math.floor(Date.now() / 30000) + 1)));
  for (let i = 0; i < 7; i++) await login('000000'); // together with earlier failures this locks the account
  await login('000000'); eq((await login('000000')).code, 'account_locked');
});
test('reset links work once and end every session', async () => {
  const p = await person(); await ok(client().post('/auth/forgot-password', { email: p.email }));
  const known = await client().post('/auth/forgot-password', { email: p.email }), unknown = await client().post('/auth/forgot-password', { email: 'nobody@example.test' }); assert.deepEqual(known.body, unknown.body);
  const token = /token=([\w-]+)/.exec((await db.one(`select body from messages_outbox where recipient=$1 and template_key='reset_password' order by created_at desc limit 1`, [p.email])).body)[1];
  await ok(client().post('/auth/reset-password', { token, password: 'a brand new password' })); eq((await p.get('/orders')).status, 401);
  eq((await client().post('/auth/reset-password', { token, password: 'another new password' })).code, 'bad_token');
});
test('history cannot be rewritten in the database', async () => {
  await assert.rejects(db.query(`update audit_logs set action='x'`)); await assert.rejects(db.query('delete from audit_logs'));
  await assert.rejects(db.query(`insert into ledger_entries(txn_id,account,currency,debit_minor,credit_minor,ref_type,ref_id) values (gen_random_uuid(),'a','INR',5,0,'t','1')`), /balance/i);
});
test('uploads are typed by content and private files stay private', async () => {
  const admin = await person('admin'), s = await seller(admin), other = await person(), png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  eq((await s.post(`/media?vendor_id=${s.vendor}&name=x.png`, '<script>alert(1)</script>')).code, 'unsupported_file'); eq((await other.post('/media', png)).status, 403);
  const m = await ok(s.post(`/media?vendor_id=${s.vendor}&name=x.png&alt=x`, png)), r = await client().get(`/media/${m.id}`); eq(r.headers.get('content-type'), 'image/png'); assert.match(r.headers.get('content-security-policy'), /sandbox/);
  const pdf = await ok(s.post(`/media?vendor_id=${s.vendor}`, Buffer.from('%PDF-1.4 test'))); eq((await other.get(`/media/${pdf.id}`)).status, 404); eq((await s.get(`/media/${pdf.id}`)).status, 200);
});
test('CSV exports neutralise spreadsheet formulas and are audited', async () => {
  eq(toCsv(['a'], [{ a: '=HYPERLINK("x")' }]), 'a\r\n"\'=HYPERLINK(""x"")"'); eq(toCsv(['a'], [{ a: -5 }]), 'a\r\n-5');
  const a = await person('admin'); await a.get('/admin/r/leads?format=csv'); assert.ok(await db.one(`select 1 from audit_logs where action='data.exported' and actor_id=$1`, [a.id]));
});
test('people can export their data and have it erased', async () => {
  const a = await person('admin'), p = await person(); await jobs(); const x = await ok(p.get('/me/data-export')); eq(x.profile.email, p.email); eq(x.profile.password_hash, undefined);
  eq((await p.post('/me/deletion-request', { password: 'nope' })).status, 400); const r = await ok(p.post('/me/deletion-request', { password: PASSWORD })); await ok(a.act('admin', 'data_requests', r.id, 'complete'));
  eq((await p.get('/orders')).status, 401); const u = await db.one('select * from users where id=$1', [p.id]); eq(u.name, 'Deleted user'); assert.ok(!u.email.includes('example.test'));
});
