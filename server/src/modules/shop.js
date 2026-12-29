import { z } from 'zod';
import { db, tx } from '../core/db.js';
import { route, uuid, paging } from '../core/http.js';
import { conflict, notFound, bad } from '../core/errors.js';
import { audit, emit } from '../core/events.js';
import { publicQuote, placeOrder, cancelOrder, requestReturn } from './commerce.js';
import { initiate } from './payments.js';
import { addressSchema } from './auth.js';
import { getSetting } from './settings.js';
import { providers, providerReady } from '../integrations/payment-providers.js';

const qty = z.number().int().min(1).max(100000), channel = z.enum(['retail', 'wholesale']).default('retail');
const empty = async d => ({ groups: [], problems: [], currency: (await getSetting('market', d)).currency, subtotal_minor: 0, discount_minor: 0, shipping_minor: 0, tax_minor: 0, total_minor: 0 });
const cart = (d, user) => d.many('select variant_id, qty from cart_items where user_id=$1 order by added_at', [user.id]);

route('get', '/cart', { auth: 'user', query: { channel, promo: z.string().max(40).optional() }, summary: 'Your cart, priced by the server' }, async ({ d, user, query }) => { const items = await cart(d, user); return items.length ? publicQuote(d, user, items, { channel: query.channel, promoCode: query.promo }) : empty(d); });
route('post', '/cart/quote', { auth: 'public', tx: false, body: { items: z.array(z.object({ variant_id: uuid, qty })).max(100), channel, promo: z.string().max(40).optional() }, summary: 'Price a guest basket' }, async ({ d, user, body }) => body.items.length ? publicQuote(d, user, body.items, { channel: body.channel, promoCode: body.promo }) : empty(d));
route('put', '/cart/items/:variantId', { auth: 'user', body: { qty: z.number().int().min(0).max(100000) }, summary: 'Set a quantity; 0 removes the line' }, async ({ d, user, params, body }) => {
  if (!body.qty) return void await d.query('delete from cart_items where user_id=$1 and variant_id=$2', [user.id, params.variantId]);
  await d.query('insert into cart_items(user_id,variant_id,qty) values ($1,$2,$3) on conflict (user_id,variant_id) do update set qty=excluded.qty', [user.id, params.variantId, body.qty]);
});
route('post', '/cart/merge', { auth: 'user', body: { items: z.array(z.object({ variant_id: uuid, qty })).max(100) }, summary: 'Merge a guest basket after sign-in (larger quantity wins)' }, async ({ d, user, body }) => {
  for (const i of body.items) await d.query('insert into cart_items(user_id,variant_id,qty) select $1,id,$3 from variants where id=$2 on conflict (user_id,variant_id) do update set qty=greatest(cart_items.qty,excluded.qty)', [user.id, i.variant_id, i.qty]);
});
route('get', '/wishlist', { auth: 'user', summary: 'Saved product ids' }, async ({ d, user }) => ({ product_ids: (await d.many('select product_id from wishlist_items where user_id=$1 order by added_at desc', [user.id])).map(r => r.product_id) }));
route('put', '/wishlist/:productId', { auth: 'user', summary: 'Save a product' }, async ({ d, user, params }) => { await d.query('insert into wishlist_items(user_id,product_id) values ($1,$2) on conflict do nothing', [user.id, params.productId]); });
route('delete', '/wishlist/:productId', { auth: 'user', summary: 'Remove a saved product' }, async ({ d, user, params }) => { await d.query('delete from wishlist_items where user_id=$1 and product_id=$2', [user.id, params.productId]); });

const checkoutBody = z.object({ address: addressSchema, payment_method: z.string().max(20), channel, promo: z.string().max(40).optional(), phone: z.string().max(20).optional(), client: z.enum(['web', 'android', 'ios']).default('web'), utm: z.record(z.string().max(30), z.string().max(100)).optional(), po_reference: z.string().max(60).optional() }).strict();
route('post', '/checkout', { auth: 'user', tx: false, body: checkoutBody, summary: 'Place an order from your cart. Send an Idempotency-Key header so a retry cannot order twice.' }, async ctx => {
  const { user, body, req } = ctx, market = await getSetting('market'), key = req.get('idempotency-key')?.slice(0, 100);
  if (!key) throw bad('Send an Idempotency-Key header.', 'idempotency_key_required');
  if (body.address.country === market.country && market.postal_code_pattern && !new RegExp(market.postal_code_pattern).test(body.address.postal_code)) throw bad('Enter a valid postal code.', 'validation_failed', { fields: { 'address.postal_code': 'Enter a valid postal code.' } });
  if (body.payment_method !== 'cod' && !(Object.hasOwn(providers, body.payment_method) && providerReady(body.payment_method, market.currency))) throw bad('That payment method is not available.', 'payment_method_unavailable');
  const { order, replay } = await tx(d => placeOrder(d, ctx, { channel: body.channel, paymentMethod: body.payment_method, address: body.address, promoCode: body.promo, idempotencyKey: key, source: body.client, utm: body.utm, poReference: body.po_reference }));
  let payment = null, payment_error = null;
  if (order.status === 'pending_payment') try { const p = await initiate({ user, order, provider: body.payment_method, phone: body.phone, client: body.client }); payment = { id: p.id, redirect_url: p.redirect_url, status: p.status }; } catch (e) { payment_error = e.message; } // the order is held; the customer can retry payment
  return { order: await orderView(db, order.id), payment, payment_error, replay: !!replay };
});

export async function orderView(d, id) {
  const o = await d.one(`select id, number, channel, currency, status, payment_method, payment_status, customer, address, subtotal_minor, discount_minor, shipping_minor, tax_minor, total_minor, hold_expires_at, cancelled_reason, po_reference, created_at, delivered_at from orders where id=$1`, [id]);
  if (!o) return null;
  o.vendor_orders = await d.many(`select vo.id, vo.number, vo.status, vo.subtotal_minor, vo.discount_minor, vo.shipping_minor, vo.tax_minor, vo.total_minor, vo.weight_g, vo.delivered_at, v.name vendor_name, v.city vendor_city, v.slug vendor_slug,
    (select jsonb_agg(jsonb_build_object('id',i.id,'product_id',i.product_id,'name',i.name,'sku',i.sku,'image_url',i.image_url,'qty',i.qty,'returned_qty',i.returned_qty,'unit_minor',i.unit_minor,'line_minor',i.line_minor,'discount_minor',i.discount_minor)) from order_items i where i.vendor_order_id=vo.id) items,
    coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'carrier',s.carrier,'tracking_number',s.tracking_number,'tracking_url',s.tracking_url,'status',s.status,'events',(select jsonb_agg(jsonb_build_object('at',e.at,'status',e.status,'note',e.note,'location',e.location) order by e.at) from shipment_events e where e.shipment_id=s.id))) from shipments s where s.vendor_order_id=vo.id),'[]') shipments
    from vendor_orders vo join vendors v on v.id=vo.vendor_id where vo.order_id=$1 order by vo.number`, [id]);
  o.returns = await d.many('select r.id, r.number, r.order_item_id, r.qty, r.reason, r.resolution, r.status, r.note, r.created_at from returns r join order_items i on i.id=r.order_item_id join vendor_orders v on v.id=i.vendor_order_id where v.order_id=$1 order by r.created_at', [id]);
  o.refunds = await d.many('select number, amount_minor, status, reason, created_at, completed_at from refunds where order_id=$1 order by created_at', [id]);
  o.invoices = await d.many('select id, number, status, total_minor, issued_at from invoices where order_id=$1', [id]);
  return o;
}
route('get', '/orders', { auth: 'user', query: { ...paging }, summary: 'Your orders' }, async ({ d, user, query }) => ({ items: await d.many(`select o.id, o.number, o.status, o.payment_status, o.payment_method, o.channel, o.currency, o.total_minor, o.created_at, (select sum(i.qty)::int from order_items i join vendor_orders v on v.id=i.vendor_order_id where v.order_id=o.id) item_count, (select count(*)::int from vendor_orders where order_id=o.id) vendor_count from orders o where user_id=$1 order by created_at desc limit $2 offset $3`, [user.id, query.limit, query.offset]), total: (await d.one('select count(*)::int n from orders where user_id=$1', [user.id])).n }));
const owned = async (d, id, user) => { const o = await d.one('select id, status from orders where user_id=$2 and (id::text=$1 or number=$1)', [id, user.id]); if (!o) throw notFound('Order'); return o; };
route('get', '/orders/:id', { auth: 'user', summary: 'Order detail with parcels, tracking, returns and refunds' }, async ({ d, user, params }) => orderView(d, (await owned(d, params.id, user)).id));
route('post', '/orders/:id/cancel', { auth: 'user', body: { reason: z.string().trim().min(1).max(300) }, summary: 'Cancel before anything ships' }, async ctx => { const o = await owned(ctx.d, ctx.params.id, ctx.user); await cancelOrder(ctx.d, ctx, o.id, ctx.body.reason); return orderView(ctx.d, o.id); });
route('post', '/orders/items/:id/return', { auth: 'user', body: { qty, reason: z.enum(['damaged', 'wrong_item', 'not_as_described', 'changed_mind', 'other']), detail: z.string().max(1000).optional(), resolution: z.enum(['refund', 'exchange']).default('refund') }, summary: 'Request a return' }, async ctx => requestReturn(ctx.d, ctx, { itemId: uuid.parse(ctx.params.id), ...ctx.body }));
route('get', '/invoices/:id', { auth: 'user', summary: 'Invoice you received or issued' }, async ({ d, user, params }) => {
  const i = await d.one(`select i.*, u.name buyer_name, v.name vendor_name, v.tax_id vendor_tax_id, o.address from invoices i left join users u on u.id=i.user_id left join vendors v on v.id=i.vendor_id left join orders o on o.id=i.order_id where i.id=$1 and (i.user_id=$2 or i.vendor_id = any($3))`, [uuid.parse(params.id), user.id, user.vendors.map(v => v.id)]);
  if (!i) throw notFound('Invoice'); const { commission_minor, settlement_id, ...pub } = i; return { ...pub, seller: await getSetting('contact', d) };
});
route('get', '/me/invoices', { auth: 'user', summary: 'Your invoices' }, async ({ d, user }) => ({ items: await d.many('select id, number, kind, status, currency, total_minor, issued_at, due_at, order_id, rfq_id, booking_id from invoices where user_id=$1 order by issued_at desc limit 200', [user.id]) }));

route('post', '/products/:id/reviews', { auth: 'user', body: { rating: z.number().int().min(1).max(5), title: z.string().trim().max(120).optional(), body: z.string().trim().max(3000).default('') }, summary: 'Review a product you received' }, async ({ d, user, params, body }) => {
  const it = await d.one(`select i.id from order_items i join vendor_orders v on v.id=i.vendor_order_id join orders o on o.id=v.order_id where o.user_id=$1 and i.product_id=$2 and v.status='delivered' limit 1`, [user.id, uuid.parse(params.id)]);
  if (!it) throw conflict('You can review a product after it has been delivered to you.', 'not_purchased');
  return d.insert('reviews', { user_id: user.id, product_id: params.id, order_item_id: it.id, ...body });
});
export async function recalcRating(d, r) {
  const [t, k, id] = r.product_id ? ['products', 'product_id', r.product_id] : ['services', 'service_id', r.service_id];
  await d.query(`update ${t} set (rating_avg, rating_count) = (select round(avg(rating),2), count(*) from reviews where ${k}=$1 and status='published') where id=$1`, [id]);
}

route('post', '/business-account', { auth: 'user', body: { company: z.string().trim().min(2).max(160), tax_id: z.string().trim().max(40).optional(), website: z.string().url().max(200).optional(), city: z.string().max(100).optional(), region: z.string().max(100).optional(), country: z.string().length(2).toUpperCase().optional() }, summary: 'Apply for wholesale access' }, async ctx => {
  const { d, user, body } = ctx;
  const prior = await d.one('select status from business_accounts where user_id=$1', [user.id]);
  if (prior && prior.status !== 'rejected') throw conflict(prior.status === 'verified' ? 'Your business account is already verified.' : 'Your application is being reviewed.', 'already_applied');
  await d.query('delete from business_accounts where user_id=$1', [user.id]);
  const b = await d.insert('business_accounts', { user_id: user.id, ...body });
  await audit(d, ctx, 'business_account.applied', 'business_account', user.id); await emit(d, 'business_account.applied', { user_id: user.id }); return b;
});
route('get', '/business-account', { auth: 'user', summary: 'Your wholesale application' }, async ({ d, user }) => ({ account: await d.one('select company, tax_id, status, review_note, created_at from business_accounts where user_id=$1', [user.id]) }));
