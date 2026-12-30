import { bad, conflict, notFound, forbidden } from '../core/errors.js';
import { audit, emit, enqueue } from '../core/events.js';
import { json } from '../core/db.js';
import { getSettings, getSetting } from './settings.js';

const share = (part, whole, amount) => whole ? Math.floor(amount * part / whole) : 0;
/** Splits an amount across weights exactly: largest remainders absorb the rounding. */
export function allocate(amount, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!total) return weights.map(() => 0);
  const out = weights.map(w => share(w, total, amount));
  let left = amount - out.reduce((a, b) => a + b, 0);
  const order = weights.map((w, i) => [amount * w % total, i]).sort((a, b) => b[0] - a[0]);
  for (let i = 0; left > 0; i++, left--) out[order[i % order.length][1]]++;
  return out;
}
export const includedTax = (gross, bps) => bps ? gross - Math.round(gross * 10000 / (10000 + bps)) : 0;

/** Prices a basket on the server. Client-supplied prices are never used. */
export async function quote(d, user, items, { channel = 'retail', promoCode = null } = {}) {
  if (!items.length) throw bad('Your cart is empty.', 'cart_empty');
  if (channel === 'wholesale' && !user?.wholesale) throw forbidden('Wholesale prices need a verified business account.', 'wholesale_not_verified');
  const s = await getSettings(['market', 'tax', 'shipping'], d);
  const rows = await d.many(`select v.*, p.name product_name, p.vendor_id, p.weight_g, p.tax_bps, p.status, p.retail_enabled, p.wholesale_enabled, p.slug, p.emoji, ven.name vendor_name, ven.city vendor_city, ven.status vendor_status, ven.commission_bps,
      (select coalesce(sum(on_hand-reserved),0) from stock_levels where variant_id=v.id)::int available,
      (select coalesce(url, '/api/v1/media/'||media_id) from product_images where product_id=p.id order by position limit 1) image_url,
      coalesce((select jsonb_agg(jsonb_build_object('min',min_qty,'price',price_minor) order by min_qty desc) from price_tiers where variant_id=v.id),'[]') tiers
    from variants v join products p on p.id=v.product_id join vendors ven on ven.id=p.vendor_id where v.id = any($1)`, [items.map(i => i.variant_id)]);
  const byId = new Map(rows.map(r => [r.id, r])), problems = [], lines = [];
  for (const it of items) {
    const v = byId.get(it.variant_id);
    const sellable = v && v.active && v.status === 'published' && v.vendor_status === 'approved' && (channel === 'wholesale' ? v.wholesale_enabled && v.wholesale_price_minor != null : v.retail_enabled);
    if (!sellable) { problems.push({ variant_id: it.variant_id, code: 'unavailable', message: `${v?.product_name || 'An item'} is no longer available.` }); continue; }
    if (v.available < it.qty) problems.push({ variant_id: v.id, code: 'insufficient_stock', available: v.available, message: v.available ? `Only ${v.available} of ${v.product_name} left.` : `${v.product_name} is out of stock.` });
    let unit = v.price_minor;
    if (channel === 'wholesale') {
      if (it.qty < v.wholesale_moq) problems.push({ variant_id: v.id, code: 'below_moq', moq: v.wholesale_moq, message: `${v.product_name} has a minimum wholesale quantity of ${v.wholesale_moq}.` });
      unit = v.tiers.find(t => it.qty >= t.min)?.price ?? v.wholesale_price_minor;
    }
    lines.push({ variant_id: v.id, product_id: v.product_id, vendor_id: v.vendor_id, vendor_name: v.vendor_name, vendor_city: v.vendor_city, commission_bps: v.commission_bps ?? 0, name: v.product_name, variant: v.name, sku: v.sku, options: v.options, slug: v.slug, emoji: v.emoji, image_url: v.image_url, available: v.available, qty: it.qty, unit_minor: unit, line_minor: unit * it.qty, weight_g: v.weight_g * it.qty, tax_bps: v.tax_bps ?? s.tax.default_bps ?? 0 });
  }
  const subtotal = lines.reduce((a, l) => a + l.line_minor, 0);
  let promotion = null, discount = 0;
  if (promoCode) ({ promotion, discount } = await checkPromotion(d, user, promoCode, subtotal));
  allocate(discount, lines.map(l => l.line_minor)).forEach((x, i) => { lines[i].discount_minor = x; lines[i].tax_minor = includedTax(lines[i].line_minor - x, lines[i].tax_bps); });

  const groups = [];
  for (const l of lines) { let g = groups.find(g => g.vendor_id === l.vendor_id); if (!g) groups.push(g = { vendor_id: l.vendor_id, vendor_name: l.vendor_name, vendor_city: l.vendor_city, commission_bps: l.commission_bps, lines: [] }); g.lines.push(l); }
  const free = s.shipping.free_above_minor != null && subtotal - discount >= s.shipping.free_above_minor;
  for (const g of groups) {
    const sum = k => g.lines.reduce((a, l) => a + l[k], 0);
    g.subtotal_minor = sum('line_minor'); g.discount_minor = sum('discount_minor'); g.tax_minor = sum('tax_minor'); g.weight_g = sum('weight_g');
    g.shipping_minor = free ? 0 : Math.max(Math.round(g.weight_g * s.shipping.rate_per_kg_minor / 1000), s.shipping.minimum_minor);
    g.total_minor = g.subtotal_minor - g.discount_minor + g.shipping_minor;
  }
  const t = k => groups.reduce((a, g) => a + g[k], 0);
  return { channel, currency: s.market.currency, tax_label: s.tax.label, tax_rate_configured: s.tax.default_bps != null || lines.some(l => l.tax_bps), problems, groups, promotion: promotion && { id: promotion.id, code: promotion.code, name: promotion.name },
    subtotal_minor: subtotal, discount_minor: discount, shipping_minor: t('shipping_minor'), tax_minor: t('tax_minor'), total_minor: t('total_minor') };
}
/** The quote as shoppers see it. What a seller pays us is between us and the seller. */
export async function publicQuote(...a) { const q = await quote(...a), drop = ({ commission_bps, ...x }) => x; return { ...q, groups: q.groups.map(g => ({ ...drop(g), lines: g.lines.map(drop) })) }; }

async function checkPromotion(d, user, code, subtotal) {
  const p = await d.one(`select * from promotions where code=$1 and status='active' and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now())`, [code]);
  if (!p) throw bad('That promotion code is not valid.', 'promo_invalid');
  if (p.usage_limit != null && p.used >= p.usage_limit) throw bad('That promotion has been fully used.', 'promo_exhausted');
  if (subtotal < p.min_subtotal_minor) throw bad('Your basket is below the minimum for that code.', 'promo_minimum', { min_subtotal_minor: p.min_subtotal_minor });
  if (user) { const { n } = await d.one(`select count(*)::int n from orders where user_id=$1 and promotion_id=$2 and status<>'cancelled'`, [user.id, p.id]); if (n >= p.per_user_limit) throw bad('You have already used that code.', 'promo_used'); }
  let discount = p.kind === 'percent' ? Math.floor(subtotal * p.value / 10000) : p.value;
  if (p.max_discount_minor != null) discount = Math.min(discount, p.max_discount_minor);
  return { promotion: p, discount: Math.min(discount, subtotal) };
}

async function reserve(d, item, qty) {
  let left = qty;
  const levels = await d.many(`select s.* from stock_levels s join warehouses w on w.id=s.warehouse_id and w.active where s.variant_id=$1 and s.on_hand>s.reserved order by s.on_hand-s.reserved desc, s.warehouse_id for update of s`, [item.variant_id]);
  for (const l of levels) {
    if (!left) break;
    const take = Math.min(left, l.on_hand - l.reserved);
    await d.query('update stock_levels set reserved=reserved+$3 where warehouse_id=$1 and variant_id=$2', [l.warehouse_id, l.variant_id, take]);
    await d.insert('reservations', { order_item_id: item.id, warehouse_id: l.warehouse_id, variant_id: l.variant_id, qty: take });
    left -= take;
  }
  if (left) throw conflict(`${item.name} just sold out at that quantity. Update your cart and try again.`, 'insufficient_stock');
}

export async function placeOrder(d, ctx, { channel, paymentMethod, address, promoCode, idempotencyKey, source, utm, poReference }) {
  const { user } = ctx;
  await d.query('select pg_advisory_xact_lock(hashtext($1))', [`checkout:${user.id}`]);
  if (idempotencyKey) { const prior = await d.one('select * from orders where user_id=$1 and idempotency_key=$2', [user.id, idempotencyKey]); if (prior) return { order: prior, replay: true }; }
  const items = await d.many('select variant_id, qty from cart_items where user_id=$1 order by variant_id', [user.id]);
  const q = await quote(d, user, items, { channel, promoCode });
  if (q.problems.length) throw conflict(q.problems.map(p => p.message).join(' '), 'cart_changed');
  const { checkout } = await getSettings(['checkout'], d);
  const cod = paymentMethod === 'cod';
  if (cod && (!checkout.cod_enabled || (checkout.cod_max_minor != null && q.total_minor > checkout.cod_max_minor))) throw bad('Cash on delivery is not available for this order.', 'cod_unavailable');
  if (q.promotion) { const r = await d.one('update promotions set used=used+1 where id=$1 and (usage_limit is null or used<usage_limit) returning id', [q.promotion.id]); if (!r) throw bad('That promotion has been fully used.', 'promo_exhausted'); }
  const number = (await d.one("select next_number('ORD') n")).n, status = cod ? 'confirmed' : 'pending_payment';
  const order = await d.insert('orders', { number, user_id: user.id, channel, source, currency: q.currency, status, payment_method: paymentMethod, payment_status: cod ? 'unpaid' : 'pending', customer: { name: address.name, email: user.email, phone: address.phone }, address,
    subtotal_minor: q.subtotal_minor, discount_minor: q.discount_minor, shipping_minor: q.shipping_minor, tax_minor: q.tax_minor, total_minor: q.total_minor, promotion_id: q.promotion?.id, idempotency_key: idempotencyKey, utm: utm ?? undefined, po_reference: poReference,
    hold_expires_at: cod ? undefined : new Date(Date.now() + checkout.hold_minutes * 6e4) });
  const placed = [];
  for (const [i, g] of q.groups.entries()) {
    const vo = await d.insert('vendor_orders', { order_id: order.id, number: `${number}-V${String(i + 1).padStart(2, '0')}`, vendor_id: g.vendor_id, status: cod ? 'confirmed' : 'pending', subtotal_minor: g.subtotal_minor, discount_minor: g.discount_minor, shipping_minor: g.shipping_minor, tax_minor: g.tax_minor, total_minor: g.total_minor, commission_bps: g.commission_bps, commission_minor: Math.round((g.subtotal_minor - g.discount_minor) * g.commission_bps / 10000), weight_g: g.weight_g });
    for (const l of g.lines) placed.push(await d.insert('order_items', { vendor_order_id: vo.id, product_id: l.product_id, variant_id: l.variant_id, name: l.name, sku: l.sku, options: json(l.options), image_url: l.image_url, qty: l.qty, unit_minor: l.unit_minor, line_minor: l.line_minor, discount_minor: l.discount_minor, tax_minor: l.tax_minor }));
  }
  // Lock stock rows in one global order so concurrent checkouts cannot deadlock.
  for (const it of placed.sort((a, b) => a.variant_id < b.variant_id ? -1 : 1)) await reserve(d, it, it.qty);
  await d.query('delete from cart_items where user_id=$1', [user.id]);
  await d.insert('invoices', { number: (await d.one("select next_number('INV') n")).n, kind: 'customer', order_id: order.id, user_id: user.id, currency: q.currency, lines: json(placed.map(i => ({ description: i.name, sku: i.sku, qty: i.qty, unit_minor: i.unit_minor, discount_minor: i.discount_minor, total_minor: i.line_minor - i.discount_minor }))), subtotal_minor: q.subtotal_minor - q.discount_minor + q.shipping_minor, tax_minor: q.tax_minor, total_minor: q.total_minor });
  if (cod) await d.insert('payments', { order_id: order.id, user_id: user.id, provider: 'cod', provider_ref: `cod-${number}`, amount_minor: q.total_minor, currency: q.currency, status: 'pending' });
  else await enqueue(d, 'expire_order_hold', { orderId: order.id }, { runAt: order.hold_expires_at, uniqueKey: `hold:${order.id}` });
  await audit(d, ctx, 'order.placed', 'order', order.id, { number, total_minor: q.total_minor });
  await emit(d, cod ? 'order.confirmed' : 'order.placed', { order_id: order.id, user_id: user.id, number });
  return { order };
}

const releaseHolds = async (d, vendorOrderId) => {
  const held = await d.many(`update reservations r set state='released' from order_items i where i.id=r.order_item_id and i.vendor_order_id=$1 and r.state='held' returning r.*`, [vendorOrderId]);
  for (const r of held) await d.query('update stock_levels set reserved=reserved-$3 where warehouse_id=$1 and variant_id=$2', [r.warehouse_id, r.variant_id, r.qty]);
};

export async function cancelOrder(d, ctx, orderId, reason) {
  const o = await d.one('select * from orders where id=$1 for update', [orderId]);
  if (!o) throw notFound('Order');
  if (o.status === 'cancelled') return o;
  const vos = await d.many('select * from vendor_orders where order_id=$1 for update', [o.id]);
  if (vos.some(v => ['shipped', 'delivered'].includes(v.status))) throw conflict('Part of this order has already shipped. Request a return instead.', 'already_shipped');
  for (const v of vos) { await releaseHolds(d, v.id); await d.update('vendor_orders', v.id, { status: 'cancelled', updated_at: new Date() }); }
  const out = await d.update('orders', o.id, { status: 'cancelled', cancelled_reason: reason, updated_at: new Date() });
  await d.query(`update payments set status='cancelled', updated_at=now() where order_id=$1 and status in ('initiated','pending')`, [o.id]);
  await d.query(`update invoices set status='void' where order_id=$1 and status='issued'`, [o.id]);
  if (o.promotion_id) await d.query('update promotions set used=greatest(used-1,0) where id=$1', [o.promotion_id]);
  const paid = await d.one(`select * from payments where order_id=$1 and status='succeeded' for update`, [o.id]);
  if (paid && paid.refunded_minor < paid.amount_minor) for (const v of vos.filter(v => v.status !== 'cancelled')) await requestRefund(d, ctx, { payment: paid, order: o, vendorOrderId: v.id, amount: v.total_minor, reason: `Order cancelled: ${reason}` });
  await audit(d, ctx, 'order.cancelled', 'order', o.id, { reason });
  await emit(d, 'order.cancelled', { order_id: o.id, user_id: o.user_id, number: o.number });
  return out;
}

export async function requestRefund(d, ctx, { payment, order, vendorOrderId = null, returnId = null, amount, reason }) {
  const { open } = await d.one(`select coalesce(sum(amount_minor),0) open from refunds where payment_id=$1 and status in ('requested','approved','processing')`, [payment.id]);
  if (payment.refunded_minor + Number(open) + amount > payment.amount_minor) throw conflict('That refund would exceed the amount paid.', 'refund_exceeds_payment');
  if (vendorOrderId) {
    const { used, total } = await d.one(`select (select coalesce(sum(amount_minor),0) from refunds where vendor_order_id=$1 and status not in ('rejected','failed')) used, (select total_minor from vendor_orders where id=$1) total`, [vendorOrderId]);
    if (Number(used) + amount > total) throw conflict('That refund would exceed the amount paid to this seller.', 'refund_exceeds_payment');
  }
  const r = await d.insert('refunds', { number: (await d.one("select next_number('RFD') n")).n, payment_id: payment.id, order_id: order?.id, vendor_order_id: vendorOrderId, return_id: returnId, amount_minor: amount, reason, requested_by: ctx?.user?.id });
  await audit(d, ctx, 'refund.requested', 'refund', r.id, { amount_minor: amount, reason });
  return r;
}

const NEXT = { confirmed: ['packed'], packed: ['shipped'], shipped: ['delivered'] };
export async function advanceVendorOrder(d, ctx, id, to, shipment = {}) {
  const ref = await d.one('select order_id from vendor_orders where id=$1', [id]);
  if (!ref) throw notFound('Vendor order');
  const o = await d.one('select * from orders where id=$1 for update', [ref.order_id]); // always lock the parent first
  const vo = await d.one('select * from vendor_orders where id=$1 for update', [id]);
  if (!NEXT[vo.status]?.includes(to)) throw conflict(`An order that is ${vo.status} cannot move to ${to}.`, 'bad_transition');
  if (to === 'shipped') {
    if (!shipment.carrier) throw bad('Enter the carrier before marking this as shipped.');
    const held = await d.many(`update reservations r set state='shipped' from order_items i where i.id=r.order_item_id and i.vendor_order_id=$1 and r.state='held' returning r.*`, [id]);
    for (const r of held.sort((a, b) => a.variant_id < b.variant_id ? -1 : 1)) {
      const s = await d.one('update stock_levels set on_hand=on_hand-$3, reserved=reserved-$3 where warehouse_id=$1 and variant_id=$2 returning on_hand', [r.warehouse_id, r.variant_id, r.qty]);
      await d.insert('stock_movements', { warehouse_id: r.warehouse_id, variant_id: r.variant_id, kind: 'sale', qty: -r.qty, balance_after: s.on_hand, reference: vo.number, actor_id: ctx.user?.id });
    }
    const sh = await d.insert('shipments', { vendor_order_id: id, carrier: shipment.carrier, tracking_number: shipment.tracking_number, tracking_url: shipment.tracking_url, created_by: ctx.user?.id });
    await d.insert('shipment_events', { shipment_id: sh.id, status: 'dispatched' });
  }
  if (to === 'delivered') {
    for (const s of await d.many(`update shipments set status='delivered' where vendor_order_id=$1 and status<>'delivered' returning id`, [id])) await d.insert('shipment_events', { shipment_id: s.id, status: 'delivered' });
  }
  const out = await d.update('vendor_orders', id, { status: to, updated_at: new Date(), ...(to === 'delivered' && { delivered_at: new Date() }) });
  const all = (await d.many(`select status from vendor_orders where order_id=$1 and status<>'cancelled'`, [o.id])).map(r => r.status);
  const parent = all.every(s => s === 'delivered') ? 'delivered' : all.some(s => ['shipped', 'delivered'].includes(s)) ? 'shipped' : 'processing';
  await d.update('orders', o.id, { status: parent, updated_at: new Date(), ...(parent === 'delivered' && { delivered_at: new Date() }) });
  await audit(d, ctx, `vendor_order.${to}`, 'vendor_order', id, shipment);
  await emit(d, `order.${to}`, { order_id: o.id, user_id: o.user_id, number: vo.number });
  return out;
}

export async function adjustStock(d, ctx, { warehouseId, variantId, qty, kind = 'adjustment', reference, note }) {
  await d.query('insert into stock_levels(warehouse_id,variant_id) values ($1,$2) on conflict do nothing', [warehouseId, variantId]);
  const s = await d.one('select * from stock_levels where warehouse_id=$1 and variant_id=$2 for update', [warehouseId, variantId]);
  if (s.on_hand + qty < s.reserved) throw conflict(`Only ${s.on_hand - s.reserved} units are free to remove; ${s.reserved} are reserved for orders.`, 'insufficient_stock');
  const u = await d.one('update stock_levels set on_hand=on_hand+$3 where warehouse_id=$1 and variant_id=$2 returning *', [warehouseId, variantId, qty]);
  await d.insert('stock_movements', { warehouse_id: warehouseId, variant_id: variantId, kind, qty, balance_after: u.on_hand, reference, note, actor_id: ctx.user?.id });
  if (u.reorder_point > 0 && u.on_hand - u.reserved <= u.reorder_point && s.on_hand - s.reserved > s.reorder_point) await emit(d, 'stock.low', { variant_id: variantId, warehouse_id: warehouseId, available: u.on_hand - u.reserved });
  return u;
}

export async function requestReturn(d, ctx, { itemId, qty, reason, detail, resolution }) {
  const it = await d.one(`select i.*, vo.status, vo.delivered_at, o.user_id, p.returnable from order_items i join vendor_orders vo on vo.id=i.vendor_order_id join orders o on o.id=vo.order_id join products p on p.id=i.product_id where i.id=$1 for update of i`, [itemId]);
  if (!it || it.user_id !== ctx.user.id) throw notFound('Order item');
  if (it.status !== 'delivered') throw conflict('You can request a return once the item is delivered.', 'not_delivered');
  if (!it.returnable) throw conflict('This item is not returnable.', 'not_returnable');
  const { window_days } = await getSetting('returns', d);
  if (Date.now() - it.delivered_at > window_days * 864e5) throw conflict(`The ${window_days}-day return window has closed.`, 'window_closed');
  const { open } = await d.one(`select coalesce(sum(qty),0)::int open from returns where order_item_id=$1 and status in ('requested','approved')`, [itemId]);
  if (it.returned_qty + open + qty > it.qty) throw conflict('That is more than you bought or have left to return.', 'too_many');
  const r = await d.insert('returns', { number: (await d.one("select next_number('RET') n")).n, order_item_id: itemId, user_id: ctx.user.id, qty, reason, detail, resolution });
  await emit(d, 'return.requested', { return_id: r.id, user_id: ctx.user.id, number: r.number });
  return r;
}

export async function receiveReturn(d, ctx, id, { restock, note }) {
  const r = await d.one('select * from returns where id=$1 for update', [id]);
  if (r?.status !== 'approved') throw conflict('Only an approved return can be received.', 'bad_transition');
  const it = await d.one('select i.*, vo.order_id, vo.number vo_number from order_items i join vendor_orders vo on vo.id=i.vendor_order_id where i.id=$1 for update of i', [r.order_item_id]);
  await d.query('update order_items set returned_qty=returned_qty+$2 where id=$1', [it.id, r.qty]);
  if (restock) { const wh = await d.one('select warehouse_id from reservations where order_item_id=$1 limit 1', [it.id]); await adjustStock(d, ctx, { warehouseId: wh.warehouse_id, variantId: it.variant_id, qty: r.qty, kind: 'return', reference: r.number }); }
  if (r.resolution === 'refund') {
    const paid = await d.one(`select * from payments where order_id=$1 and status='succeeded' for update`, [it.order_id]);
    const net = it.line_minor - it.discount_minor;
    // The last units take whatever rounding is left, so full returns refund exactly what was paid.
    const amount = Math.floor(net * (it.returned_qty + r.qty) / it.qty) - Math.floor(net * it.returned_qty / it.qty);
    if (paid && amount > 0) await requestRefund(d, ctx, { payment: paid, order: { id: it.order_id }, vendorOrderId: it.vendor_order_id, returnId: r.id, amount, reason: `Return ${r.number}` });
  }
  const out = await d.update('returns', id, { status: 'received', restock, note, handled_by: ctx.user.id, updated_at: new Date() });
  await audit(d, ctx, 'return.received', 'return', id, { restock });
  await emit(d, 'return.received', { return_id: id, user_id: r.user_id, number: r.number });
  return out;
}
