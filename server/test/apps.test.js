// What the phone apps rely on, and what shoppers must not see.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { client, person, seller, ok, db, tx, done, jobs, root } from './helpers.js';
import { withMeta } from '../src/app.js';
import { notify } from '../src/modules/messaging.js';
after(done);
const pushes = id => db.many(`select recipient, link from messages_outbox where user_id=$1 and channel='push'`, [id]);

test('notifications stop when a phone signs out, and never follow it to the next person', async () => {
  const a = await person(), b = await person(), token = 'device-token-1';
  await ok(a.post('/me/devices', { token, platform: 'android' }));
  await tx(d => notify(d, a.id, 'order.shipped', { number: 'X1' }, { link: '/my-orders?order=1' }));
  assert.deepEqual(await pushes(a.id), [{ recipient: token, link: '/my-orders?order=1' }]);
  await ok(a.post('/auth/logout')); await tx(d => notify(d, a.id, 'order.shipped', { number: 'X2' })); assert.equal((await pushes(a.id)).length, 1);
  await ok(b.post('/me/devices', { token, platform: 'android' })); await tx(d => notify(d, a.id, 'order.shipped', { number: 'X3' })); assert.equal((await pushes(a.id)).length, 1);
  const c = await person(); await ok(c.del('/me/devices', { token })); assert.equal((await db.one('select user_id from device_tokens where token=$1', [token])).user_id, b.id);
  await jobs();
});
test('a shopper never sees what a seller pays in commission', async () => {
  const s = await seller(await person('admin'), { commission: 1234 }), p = await s.product({ price: 10000 }), buyer = await person();
  const items = [{ variant_id: p.variant, qty: 1 }], q = await ok(client().post('/cart/quote', { items })); assert.equal(q.groups.length, 1);
  await ok(buyer.put(`/cart/items/${p.variant}`, { qty: 1 }));
  const o = await ok(buyer.post('/checkout', { address: { name: 'A B', phone: '9876543210', line1: '1 Road', city: 'Hubli', region: 'Karnataka', postal_code: '580023', country: 'IN' }, payment_method: 'cod', channel: 'retail', client: 'ios', utm: { source: 'whatsapp', campaign: 'x' } }, { 'idempotency-key': 'commission-check-1' }));
  for (const [n, x] of Object.entries({ quote: q, cart: await ok(buyer.get('/cart?channel=retail')), order: await ok(buyer.get(`/orders/${o.order.id}`)), list: await ok(buyer.get('/orders')) })) assert.doesNotMatch(JSON.stringify(x), /commission/, n);
});
test('settings save, and mistakes come back in plain words', async () => {
  const a = await person('admin'), all = await ok(a.get('/admin/settings')), value = { ...all.returns, window_days: 9 };
  await ok(a.patch('/admin/settings/returns', { value })); assert.equal((await ok(client().get('/config'))).returns.window_days, 9); await ok(a.patch('/admin/settings/returns', { value: all.returns }));
  const e = await client().post('/enquiries', { source: 'contact', name: '', email: 'nope', website: '' }); assert.equal(e.status, 400); assert.equal(e.body.error.fields.name, 'Fill this in.'); assert.equal(e.body.error.fields.email, 'Enter a valid email address.');
  assert.ok((await ok(client().post('/enquiries', { source: 'import_export', name: 'Test', email: 'a@example.test', detail: { country: 'India', qty: 4 }, website: '' }))).reference);
});
test('app link files appear only once the owner sets the app identities', async () => {
  assert.equal((await fetch(`${root}/.well-known/assetlinks.json`)).status, 404); process.env.ANDROID_APP_ID = 'com.example.app'; process.env.ANDROID_CERT_SHA256 = 'AA:BB, CC:DD'; process.env.APPLE_APP_ID = 'TEAM.com.example.app';
  const r = await fetch(`${root}/.well-known/assetlinks.json`); assert.match(r.headers.get('content-type'), /application\/json/); assert.deepEqual((await r.json())[0].target.sha256_cert_fingerprints, ['AA:BB', 'CC:DD']);
  const i = await fetch(`${root}/.well-known/apple-app-site-association`); assert.match(i.headers.get('content-type'), /application\/json/); assert.equal((await i.json()).applinks.details[0].appIDs[0], 'TEAM.com.example.app');
});
test('search engines get the real price and stock, and names can not break out of the page', async () => {
  const s = await seller(await person('admin')), p = await s.product({ price: 12345 }), shell = '<html><head><title>x</title><meta name="description" content=""/></head></html>';
  const { slug } = await db.one(`update products set name='Lens </script><script>alert(1)</script>' where id=(select product_id from variants where id=$1) returning slug`, [p.variant]);
  const html = await withMeta(shell, `/product-info/${slug}`), ld = JSON.parse(/ld\+json">(.*?)<\/script>/.exec(html)[1]);
  assert.equal(ld.offers.price, '123.45'); assert.equal(ld.offers.priceCurrency, 'INR'); assert.match(ld.offers.availability, /InStock|OutOfStock/); assert.ok(!html.includes('<script>alert')); assert.equal(ld.aggregateRating, undefined);
  await db.query(`update vendors set status='suspended' where id=(select vendor_id from products where slug=$1)`, [slug]); assert.ok(!(await withMeta(shell, `/product-info/${slug}`)).includes('ld+json'));
});
test('saved trade items stay listed, and a suspended seller\'s products disappear everywhere', async () => {
  const s = await seller(await person('admin')), p = await s.product({ retail_enabled: false, wholesale: { wholesale_price_minor: 8000, wholesale_moq: 5 } }), list = async () => (await ok(client().get(`/products?ids=${p.id}`))).items;
  const [row] = await list(); assert.equal(row.id, p.id); assert.equal(row.image_is_illustration, false);
  const m = await db.one(`insert into media_assets(file_name,mime,size_bytes,sha256,origin,is_public) values ('a.png','image/png',1,'x','illustration',true) returning id`); await db.query('insert into product_images(product_id,media_id) values ($1,$2)', [p.id, m.id]); assert.equal((await list())[0].image_is_illustration, true);
  assert.equal((await client().get(`/products/${row.slug}`)).status, 200);
  await db.query(`update vendors set status='suspended' where id=$1`, [s.vendor]); assert.equal((await list()).length, 0); assert.equal((await client().get(`/products/${row.slug}`)).status, 404); assert.equal((await s.get(`/products/${row.slug}`)).status, 200);
});
