import test, { after, before } from 'node:test'; import assert from 'node:assert/strict';
import { client, person, seller, ok, db, done, buy, payOnline, fulfil, ledgerBalanced, jobs, base, address } from './helpers.js';
import { allocate, includedTax } from '../src/modules/commerce.js';
import { hmacHex } from '../src/core/crypto.js';
after(done); const eq = assert.equal; let admin, fin, s1, s2;
before(async () => { admin = await person('admin'); fin = await person('finance'); s1 = await seller(admin); s2 = await seller(admin); });
const pay = id => db.one('select * from payments where order_id=$1 order by created_at desc limit 1', [id]);
const online = async (who, lines, x) => { const r = await ok(buy(who, lines, { method: 'sandbox', ...x })); await payOnline(who, r.payment.id); return r.order; };

test('discount allocation and included tax are exact', () => {
  assert.deepEqual(allocate(100, [1, 1, 1]), [34, 33, 33]); for (let i = 0; i < 200; i++) { const w = Array.from({ length: 1 + i % 7 }, () => Math.floor(Math.random() * 1e6)), a = Math.floor(Math.random() * 1e6); if (w.some(Boolean)) eq(allocate(a, w).reduce((x, y) => x + y, 0), a); }
  eq(includedTax(11800, 1800), 1800); eq(includedTax(100, 0), 0);
});
test('the server prices the basket, splits it by seller and charges shipping by weight', async () => {
  const b = await person(), p = await s1.product({ price: 10000, weight: 500 }), q = await s2.product({ price: 5000, weight: 3000 });
  const { order } = await ok(buy(b, [[p.variant, 2], [q.variant, 1]])); eq(order.vendor_orders.length, 2); eq(order.subtotal_minor, 25000);
  const by = Object.fromEntries(order.vendor_orders.map(v => [v.subtotal_minor, v])); eq(by[20000].shipping_minor, 4900); eq(by[5000].shipping_minor, 12000); eq(order.total_minor, 41900);
  eq((await b.post('/checkout', { address, payment_method: 'cod', total_minor: 1 }, { 'idempotency-key': 'zz' })).status, 400); eq((await b.post('/checkout', { address, payment_method: 'cod' })).code, 'idempotency_key_required');
  eq((await buy(b, [[p.variant, 1]], { method: 'stripe' })).code, 'payment_method_unavailable');
  eq((await b.post('/checkout', { address: { ...address, postal_code: '12' }, payment_method: 'cod' }, { 'idempotency-key': 'q' })).code, 'validation_failed');
});
test('a retried checkout returns the same order', async () => {
  const b = await person(), p = await s1.product(); for (const v of [p.variant]) await ok(b.put(`/cart/items/${v}`, { qty: 1 }));
  const send = () => b.post('/checkout', { address, payment_method: 'cod' }, { 'idempotency-key': 'same' });
  const r = await Promise.all([send(), send(), send()]); eq(new Set(r.map(x => x.body.order.id)).size, 1); eq((await db.one('select count(*)::int n from orders where user_id=$1', [b.id])).n, 1);
});
test('twenty buyers racing for three units: exactly three win and stock never goes negative', async () => {
  const p = await s1.product({ stock: 3 }), people = await Promise.all(Array.from({ length: 20 }, () => person()));
  await Promise.all(people.map(b => ok(b.put(`/cart/items/${p.variant}`, { qty: 1 }))));
  const r = await Promise.all(people.map((b, i) => b.post('/checkout', { address, payment_method: 'cod' }, { 'idempotency-key': `r${i}` })));
  eq(r.filter(x => x.status === 200).length, 3); assert.ok(r.filter(x => x.status !== 200).every(x => x.status === 409)); const l = await db.one('select * from stock_levels where variant_id=$1', [p.variant]); eq(l.reserved, 3); eq(l.on_hand, 3);
});
test('an online order is paid only after the provider says so', async () => {
  const b = await person(), p = await s1.product(), { order, payment } = await ok(buy(b, [[p.variant, 1]], { method: 'sandbox' })); eq(order.status, 'pending_payment'); assert.ok(payment.redirect_url);
  eq((await ok(b.get(`/payments/${payment.id}`))).status, 'pending');
  const forged = await fetch(`${base}/webhooks/sandbox`, { method: 'POST', headers: { 'x-sandbox-signature': 'bad' }, body: JSON.stringify({ id: 'e', ref: `sbx_${payment.id}`, outcome: 'succeeded' }) }); eq(forged.status, 401);
  eq((await ok(b.get(`/orders/${order.id}`))).payment_status, 'pending'); eq((await (await person()).get(`/orders/${order.id}`)).status, 404);
  await payOnline(b, payment.id); const o = await ok(b.get(`/orders/${order.id}`)); eq(o.payment_status, 'paid'); eq(o.status, 'confirmed');
  const lines = await db.many('select account, debit_minor, credit_minor from ledger_entries where ref_id=$1', [payment.id]); eq(lines.reduce((a, l) => a + l.debit_minor, 0), order.total_minor); eq(lines.find(l => l.account === 'commission_revenue').credit_minor, 1000);
  await payOnline(b, payment.id); eq((await db.many('select 1 from ledger_entries where ref_id=$1', [payment.id])).length, 3); assert.ok(await ledgerBalanced());
});
test('a wrong amount is refused and left for finance', async () => {
  const b = await person(), p = await s1.product(), { order, payment } = await ok(buy(b, [[p.variant, 1]], { method: 'sandbox' }));
  const raw = JSON.stringify({ id: 'evt_amt', ref: `sbx_${payment.id}`, outcome: 'succeeded', amount: 100 }); await fetch(`${base}/webhooks/sandbox`, { method: 'POST', headers: { 'x-sandbox-signature': hmacHex('test-secret', raw) }, body: raw });
  const x = await pay(order.id); eq(x.status, 'failed'); assert.match(x.failure_reason, /did not match/); eq((await ok(b.get(`/orders/${order.id}`))).payment_status, 'pending');
});
test('a declined payment can be retried; unpaid stock is released when the hold ends', async () => {
  const b = await person(), p = await s1.product({ stock: 1 }), { order, payment } = await ok(buy(b, [[p.variant, 1]], { method: 'sandbox' }));
  await payOnline(b, payment.id, 'failed'); eq((await ok(b.get(`/orders/${order.id}`))).payment_status, 'failed'); const again = await ok(b.post(`/orders/${order.id}/pay`, { provider: 'sandbox' })); assert.notEqual(again.id, payment.id);
  await db.query(`update jobs set run_at=now() where kind='expire_order_hold'`); await jobs();
  eq((await ok(b.get(`/orders/${order.id}`))).status, 'cancelled'); eq((await db.one('select reserved from stock_levels where variant_id=$1', [p.variant])).reserved, 0);
  await payOnline(b, again.id); const r = await db.one('select * from refunds where order_id=$1', [order.id]); eq(r.amount_minor, order.total_minor); eq(r.status, 'requested'); // money that arrives late is queued for refund
});
test('fulfilment moves stock once, in order, and only for the right seller', async () => {
  const b = await person(), p = await s1.product({ stock: 5 }), order = await online(b, [[p.variant, 2]]), vo = await db.one('select id from vendor_orders where order_id=$1', [order.id]);
  eq((await s2.act('vendor', 'fulfilment', vo.id, 'pack')).status, 404); eq((await s1.act('vendor', 'fulfilment', vo.id, 'deliver')).code, 'bad_transition');
  await fulfil(s1, order.id); const l = await db.one('select * from stock_levels where variant_id=$1', [p.variant]); eq(l.on_hand, 3); eq(l.reserved, 0);
  const o = await ok(b.get(`/orders/${order.id}`)); eq(o.status, 'delivered'); eq(o.vendor_orders[0].shipments[0].tracking_number, 'T1'); eq((await b.post(`/orders/${order.id}/cancel`, { reason: 'x' })).code, 'already_shipped');
});
test('returns restock and refund exactly what was paid, with two people involved', async () => {
  const b = await person(), p = await s1.product({ price: 3333, stock: 5 }), order = await online(b, [[p.variant, 3]]); const item = (await ok(b.get(`/orders/${order.id}`))).vendor_orders[0].items[0];
  eq((await b.post(`/orders/items/${item.id}/return`, { qty: 1, reason: 'damaged' })).code, 'not_delivered'); await fulfil(s1, order.id);
  eq((await b.post(`/orders/items/${item.id}/return`, { qty: 4, reason: 'damaged' })).code, 'too_many');
  for (const q of [1, 2]) { const r = await ok(b.post(`/orders/items/${item.id}/return`, { qty: q, reason: 'damaged' })); await ok(s1.act('vendor', 'returns', r.id, 'approve', { note: 'Send it back' })); await ok(s1.act('vendor', 'returns', r.id, 'receive', { restock: true })); }
  const rf = await db.many('select * from refunds where order_id=$1 order by amount_minor', [order.id]); assert.deepEqual(rf.map(r => r.amount_minor), [3333, 6666]);
  for (const r of rf) await ok(fin.act('admin', 'refunds', r.id, 'approve')); await jobs(); const x = await pay(order.id); eq(x.refunded_minor, 9999); eq((await ok(b.get(`/orders/${order.id}`))).payment_status, 'partially_refunded');
  eq((await db.one('select on_hand from stock_levels where variant_id=$1', [p.variant])).on_hand, 5); assert.ok(await ledgerBalanced());
  eq((await fin.act('admin', 'payments', x.id, 'refund', { vendor_order: order.vendor_orders[0].number, amount_minor: order.total_minor, reason: 'x' })).code, 'refund_exceeds_payment');
  const own = await ok(fin.act('admin', 'payments', x.id, 'refund', { vendor_order: order.vendor_orders[0].number, amount_minor: 100, reason: 'goodwill' })); assert.ok(own); const mine = await db.one('select id from refunds where order_id=$1 and amount_minor=100', [order.id]); eq((await fin.act('admin', 'refunds', mine.id, 'approve')).code, 'self_approval');
});
test('cash on delivery is recorded only after delivery, then settles net of commission', async () => {
  const s = await seller(admin, { commission: 1500 }), b = await person(), p = await s.product({ price: 20000 }), { order } = await ok(buy(b, [[p.variant, 1]])), x = await pay(order.id);
  assert.ok((await fin.act('admin', 'payments', x.id, 'record_cash', { reference: 'R1' })).status >= 400); await fulfil(s, order.id); await ok(fin.act('admin', 'payments', x.id, 'record_cash', { reference: 'R1' }));
  eq((await fin.post('/admin/r/settlements', { vendor_id: s.vendor })).code, 'nothing_to_settle'); // return window still open
  await db.query(`update vendor_orders set delivered_at=now()-interval '8 days' where vendor_id=$1`, [s.vendor]);
  const st = await ok(fin.post('/admin/r/settlements', { vendor_id: s.vendor })), row = (await ok(s.get(`/vendor/r/settlements/${st.id}`))).item; eq(row.commission_minor, 3000); eq(row.net_minor, 21900); // 20000 + 4900 shipping - 3000
  eq((await fin.act('admin', 'settlements', st.id, 'approve')).code, 'self_approval'); await ok(admin.act('admin', 'settlements', st.id, 'approve')); await ok(fin.act('admin', 'settlements', st.id, 'pay', { reference: 'BANK1' }));
  eq((await db.one(`select sum(credit_minor-debit_minor)::int b from ledger_entries where account='vendor_payable' and vendor_id=$1`, [s.vendor])).b, 0); assert.ok(await ledgerBalanced()); eq((await fin.post('/admin/r/settlements', { vendor_id: s.vendor })).code, 'nothing_to_settle');
});
test('promotions respect limits under concurrent use', async () => {
  const p = await s1.product({ stock: 50 }), pr = await ok(admin.post('/admin/r/promotions', { code: 'TEN', name: 'Ten', kind: 'percent', value: 1000, usage_limit: 2 })); await ok(admin.act('admin', 'promotions', pr.id, 'activate'));
  const people = await Promise.all(Array.from({ length: 6 }, () => person())), r = await Promise.all(people.map(b => buy(b, [[p.variant, 1]], { promo: 'TEN' }))); eq(r.filter(x => x.status === 200).length, 2); eq(r.find(x => x.status === 200).body.order.discount_minor, 1000);
});
test('wholesale prices need verification, a minimum quantity and apply tiers', async () => {
  const p = await s1.product({ stock: 500, wholesale: { wholesale_price_minor: 8000, wholesale_moq: 10 } }); await ok(s1.post('/vendor/r/price_tiers', { variant_id: p.variant, min_qty: 100, price_minor: 7000 }));
  const b = await person(); eq((await buy(b, [[p.variant, 10]], { channel: 'wholesale' })).code, 'wholesale_not_verified'); assert.equal((await ok(b.get(`/products/${p.id}`))).wholesale, undefined);
  await ok(b.post('/business-account', { company: 'Shop Ltd' })); await ok(admin.act('admin', 'business_accounts', b.id, 'verify', { note: 'Checked' }));
  const q = async n => { await ok(b.put(`/cart/items/${p.variant}`, { qty: n })); return ok(b.get('/cart?channel=wholesale')); }; eq((await q(5)).problems[0].code, 'below_moq'); eq((await q(10)).groups[0].lines[0].unit_minor, 8000); eq((await q(100)).groups[0].lines[0].unit_minor, 7000);
});
test('search finds products with typos, filters, and hides anything not on sale', async () => {
  const p = await s1.product({ name: 'Zebra Headphones Deluxe', price: 77700 }), hidden = await s1.product({ name: 'Zebra Hidden', publish: false });
  for (const q of ['zebra', 'headphone', 'hedphones deluxe']) assert.ok((await ok(client().get(`/products?q=${encodeURIComponent(q)}`))).items.some(x => x.id === p.id), q);
  eq((await client().get(`/products/${hidden.id}`)).status, 404); eq((await ok(client().get('/products?q=zebra&min=80000'))).total, 0); eq((await ok(client().get(`/products?vendor=${s1.slug}&q=zebra`))).total, 1); eq((await client().get("/products?q=%25';drop table users")).status, 200);
  const vs = await seller(admin), v = await vs.product({ name: 'Yak wool' }); await ok(admin.act('admin', 'vendors', vs.vendor, 'suspend', { note: 'x' })); eq((await ok(client().get('/products?q=yak'))).total, 0); const b = await person(); eq((await buy(b, [[v.variant, 1]])).status, 409);
});
test('only delivered buyers can review, and ratings count published reviews only', async () => {
  const b = await person(), p = await s1.product(); eq((await b.post(`/products/${p.id}/reviews`, { rating: 5 })).code, 'not_purchased'); const { order } = await ok(buy(b, [[p.variant, 1]])); await fulfil(s1, order.id);
  const r = await ok(b.post(`/products/${p.id}/reviews`, { rating: 4, body: 'Good' })); eq((await ok(client().get(`/products/${p.id}`))).rating_count, 0); await ok(admin.act('admin', 'reviews', r.id, 'publish')); const x = await ok(client().get(`/products/${p.id}`)); eq(x.rating_count, 1); eq(x.rating_avg, 4);
});
