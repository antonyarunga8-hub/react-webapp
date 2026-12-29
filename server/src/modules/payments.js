import { z } from 'zod';
import { db, tx } from '../core/db.js';
import { route, uuid } from '../core/http.js';
import { bad, conflict, notFound, unauthorized } from '../core/errors.js';
import { audit, emit, onJob, every, enqueue } from '../core/events.js';
import { config, isProd } from '../core/config.js';
import { hmacHex } from '../core/crypto.js';
import { providers, providerReady } from '../integrations/payment-providers.js';
import { getSetting, assertNotSelf } from './settings.js';
import { post } from './ledger.js';
import { cancelOrder, requestRefund } from './commerce.js';

export async function paymentMethods(checkout) {
  const { currency } = await getSetting('market');
  return [...(checkout.cod_enabled ? [{ key: 'cod', label: 'Cash on delivery', mode: 'offline' }] : []), ...Object.keys(providers).filter(k => providerReady(k, currency)).map(k => ({ key: k, label: providers[k].label, mode: providers[k].mode }))];
}

/** Starts a provider payment. The provider call happens outside any database transaction. */
export async function initiate({ user, order, invoice, provider, phone, client }) {
  const subject = order || invoice;
  if (!providerReady(provider, subject.currency)) throw bad('That payment method is not available.', 'payment_method_unavailable');
  const p = providers[provider];
  const open = await db.one(`select * from payments where ${order ? 'order_id' : 'invoice_id'}=$1 and provider=$2 and status='pending' and redirect_url is not null and created_at > now() - interval '20 minutes'`, [subject.id, provider]);
  if (open) return open;
  const payment = await db.insert('payments', { order_id: order?.id, invoice_id: invoice?.id, user_id: user.id, provider, amount_minor: subject.total_minor, currency: subject.currency });
  try {
    const r = await p.initiate({ payment, user, phone, label: `ApseShopping ${subject.number}`, returnUrl: `${config.publicUrl}/payment/return/${payment.id}${client === 'web' ? '' : '?app=1'}` });
    return db.update('payments', payment.id, { status: 'pending', provider_ref: r.ref, redirect_url: r.redirectUrl });
  } catch (e) { await db.update('payments', payment.id, { status: 'failed', failure_reason: e.message }); throw e; }
}

/** The only path that marks money as received. `result` must come from the provider, never from a client. */
export async function settle(d, ctx, paymentId, result) {
  const ref = await d.one('select order_id from payments where id=$1', [paymentId]);
  if (!ref) throw notFound('Payment');
  const order = ref.order_id && await d.one('select * from orders where id=$1 for update', [ref.order_id]); // lock order: order, then payment
  const p = await d.one('select * from payments where id=$1 for update', [paymentId]);
  if (p.status === 'succeeded') return p;
  if (result.status === 'pending') return p;
  if (result.status !== 'succeeded') {
    if (p.status !== 'pending') return p;
    const f = await d.update('payments', p.id, { status: 'failed', failure_reason: result.reason || 'Declined or cancelled', updated_at: new Date() });
    if (order) { await d.update('orders', order.id, { payment_status: 'failed' }); await emit(d, 'payment.failed', { payment_id: p.id, order_id: order.id, user_id: p.user_id, number: order.number }); }
    return f;
  }
  if (result.amount !== p.amount_minor || result.currency !== p.currency) {
    await audit(d, ctx, 'payment.amount_mismatch', 'payment', p.id, { expected: p.amount_minor, got: result.amount, currency: result.currency });
    return d.update('payments', p.id, { status: 'failed', failure_reason: 'Amount or currency did not match. Finance must review.', updated_at: new Date() });
  }
  const dup = await d.one(`select 1 from payments where ${p.order_id ? 'order_id' : 'invoice_id'}=$1 and status='succeeded'`, [p.order_id || p.invoice_id]);
  if (dup) { await audit(d, ctx, 'payment.duplicate', 'payment', p.id, {}); return d.update('payments', p.id, { status: 'failed', failure_reason: 'Duplicate payment received. Refund it at the provider.', updated_at: new Date() }); }
  const done = await d.update('payments', p.id, { status: 'succeeded', failure_reason: null, succeeded_at: new Date(), updated_at: new Date(), recorded_by: result.recordedBy });
  const lines = [{ account: `cash:${p.provider}`, debit: p.amount_minor }];
  if (order) {
    const vos = await d.many('select * from vendor_orders where order_id=$1', [order.id]);
    for (const v of vos) lines.push({ account: 'vendor_payable', credit: v.total_minor - v.commission_minor, vendorId: v.vendor_id }, { account: 'commission_revenue', credit: v.commission_minor, vendorId: v.vendor_id });
    await post(d, { currency: p.currency, refType: 'payment', refId: p.id, memo: order.number }, lines);
    await d.update('orders', order.id, { payment_status: 'paid', ...(order.status === 'pending_payment' && { status: 'confirmed' }), updated_at: new Date() });
    if (order.status === 'cancelled') { for (const v of vos) await requestRefund(d, ctx, { payment: done, order, vendorOrderId: v.id, amount: v.total_minor, reason: 'Payment arrived after the order was cancelled' }); }
    else { await d.query(`update vendor_orders set status='confirmed', updated_at=now() where order_id=$1 and status='pending'`, [order.id]); await d.query(`update invoices set status='paid', paid_at=now() where order_id=$1 and status='issued'`, [order.id]); }
    await emit(d, order.status === 'pending_payment' ? 'order.confirmed' : 'payment.succeeded', { order_id: order.id, user_id: order.user_id, number: order.number });
  } else {
    const inv = await d.one(`update invoices set status='paid', paid_at=now() where id=$1 returning *`, [p.invoice_id]);
    lines.push({ account: 'vendor_payable', credit: inv.total_minor - inv.commission_minor, vendorId: inv.vendor_id }, { account: 'commission_revenue', credit: inv.commission_minor, vendorId: inv.vendor_id });
    await post(d, { currency: p.currency, refType: 'payment', refId: p.id, memo: inv.number }, lines);
    if (inv.rfq_id) await d.query(`update rfqs set status='paid', updated_at=now() where id=$1 and status='invoiced'`, [inv.rfq_id]);
    await emit(d, 'invoice.paid', { invoice_id: inv.id, user_id: inv.user_id, number: inv.number });
  }
  await audit(d, ctx, 'payment.succeeded', 'payment', p.id, { provider: p.provider, amount_minor: p.amount_minor });
  return done;
}

/** `late` also re-checks attempts we had given up on: the customer may have paid after the hold ended, and that money must be refunded. */
export async function refreshPayment(ctx, p, { late = false } = {}) {
  if (!(p.status === 'pending' || (late && p.provider_ref && ['cancelled', 'failed'].includes(p.status))) || !providers[p.provider]) return p;
  const r = await providers[p.provider].verify(p);
  return r.status === 'pending' ? p : tx(d => settle(d, ctx, p.id, r));
}

const publicPayment = p => ({ id: p.id, order_id: p.order_id, invoice_id: p.invoice_id, provider: p.provider, status: p.status, amount_minor: p.amount_minor, currency: p.currency, redirect_url: p.status === 'pending' ? p.redirect_url : null, failure_reason: p.failure_reason });
const ownPayment = async (id, user) => { const p = await db.one('select * from payments where id=$1 and user_id=$2', [uuid.parse(id), user.id]); if (!p) throw notFound('Payment'); return p; };

route('post', '/orders/:id/pay', { auth: 'user', tx: false, body: { provider: z.string().max(20), phone: z.string().max(20).optional(), client: z.enum(['web', 'android', 'ios']).default('web') }, summary: 'Start or restart online payment for an order' }, async ({ user, params, body }) => {
  const order = await db.one('select * from orders where id=$1 and user_id=$2', [params.id, user.id]);
  if (!order) throw notFound('Order');
  if (order.status !== 'pending_payment') throw conflict('This order is not waiting for payment.', 'not_payable');
  return publicPayment(await initiate({ user, order, ...body }));
});
route('post', '/invoices/:id/pay', { auth: 'user', tx: false, body: { provider: z.string().max(20), phone: z.string().max(20).optional(), client: z.enum(['web', 'android', 'ios']).default('web') }, summary: 'Pay an RFQ or booking invoice' }, async ({ user, params, body }) => {
  const invoice = await db.one(`select * from invoices where id=$1 and user_id=$2 and kind<>'customer'`, [params.id, user.id]);
  if (!invoice) throw notFound('Invoice');
  if (invoice.status !== 'issued') throw conflict('This invoice is not payable.', 'not_payable');
  return publicPayment(await initiate({ user, invoice, ...body }));
});
route('get', '/payments/:id', { auth: 'user', summary: 'Payment status, re-checked with the provider' }, async ctx => publicPayment(await refreshPayment(ctx, await ownPayment(ctx.params.id, ctx.user))));

route('post', '/webhooks/:provider', { auth: 'public', raw: true, tx: false, summary: 'Provider callbacks; signature or query-verified' }, async ({ req, params, body }) => {
  const p = Object.hasOwn(providers, params.provider) && providers[params.provider];
  if (!p || p.vars.some(v => !process.env[v])) throw notFound('Provider');
  let ev; try { ev = p.webhook(body.toString('utf8'), req.headers, req.query); } catch { ev = null; }
  if (!ev) throw unauthorized('Signature check failed.', 'bad_signature');
  const seen = await db.one('select result from payment_events where provider=$1 and event_id=$2', [params.provider, ev.eventId]);
  if (seen?.result) return { received: true, duplicate: true };
  await db.query('insert into payment_events(provider,event_id,type,payload) values ($1,$2,$3,$4) on conflict do nothing', [params.provider, ev.eventId, ev.type, JSON.stringify(ev.payload)]);
  const pay = ev.ref && await db.one('select * from payments where provider=$1 and provider_ref=$2', [params.provider, ev.ref]);
  let result = 'ignored';
  if (pay) result = (await refreshPayment({ ip: req.ip }, pay, { late: true })).status; // ask the provider; the event body alone is not proof
  await db.query('update payment_events set result=$3 where provider=$1 and event_id=$2', [params.provider, ev.eventId, result]);
  return { received: true };
});

if (!isProd) route('post', '/dev/sandbox-payments/:id', { auth: 'user', tx: false, body: { outcome: z.enum(['succeeded', 'failed']) }, summary: 'Development only: finish a sandbox payment through the signed webhook' }, async ({ req, user, params, body }) => {
  const p = await ownPayment(params.id, user);
  if (p.provider !== 'sandbox') throw notFound('Payment');
  const raw = JSON.stringify({ id: `evt_${p.id}`, ref: p.provider_ref, outcome: body.outcome });
  const r = await fetch(`http://127.0.0.1:${req.socket.localPort}/api/v1/webhooks/sandbox`, { method: 'POST', body: raw, headers: { 'x-sandbox-signature': hmacHex(process.env.SANDBOX_PAYMENT_SECRET, raw) } });
  return { ok: r.ok };
});

export async function recordOffline(d, ctx, paymentId, reference) {
  const p = await d.one('select * from payments where id=$1', [paymentId]);
  if (!p || p.provider !== 'cod' || p.status !== 'pending') throw conflict('Only a pending cash-on-delivery payment can be recorded by hand.');
  const o = await d.one('select status from orders where id=$1', [p.order_id]);
  if (o.status !== 'delivered') throw conflict('Record the cash once every parcel in the order is delivered.', 'not_delivered');
  await audit(d, ctx, 'payment.cash_recorded', 'payment', p.id, { reference });
  return settle(d, ctx, p.id, { status: 'succeeded', amount: p.amount_minor, currency: p.currency, recordedBy: ctx.user.id });
}

export async function approveRefund(d, ctx, id) {
  const r = await d.one('select * from refunds where id=$1 for update', [id]);
  if (r?.status !== 'requested') throw conflict('This refund is not waiting for approval.', 'bad_transition');
  await assertNotSelf(d, ctx, r.requested_by, 'refund', id);
  await audit(d, ctx, 'refund.approved', 'refund', id, {});
  await enqueue(d, 'process_refund', { refundId: id }, { uniqueKey: `refund:${id}` });
  return d.update('refunds', id, { status: 'approved', approved_by: ctx.user.id });
}
export async function completeRefund(d, ctx, id, reference) {
  const r = await d.one('select * from refunds where id=$1 for update', [id]);
  if (!['approved', 'processing'].includes(r?.status)) throw conflict('Only an approved refund can be completed.', 'bad_transition');
  const p = await d.one('select * from payments where id=$1 for update', [r.payment_id]);
  const vo = r.vendor_order_id && await d.one('select * from vendor_orders where id=$1', [r.vendor_order_id]);
  const refunded = p.refunded_minor + r.amount_minor;
  await d.update('payments', p.id, { refunded_minor: refunded, updated_at: new Date() });
  if (p.order_id) await d.update('orders', p.order_id, { payment_status: refunded === p.amount_minor ? 'refunded' : 'partially_refunded' });
  const inv = p.invoice_id && await d.one('select * from invoices where id=$1', [p.invoice_id]);
  const commission = refundCommission(r.amount_minor, vo || inv), vendorId = vo?.vendor_id ?? inv?.vendor_id;
  await post(d, { currency: p.currency, refType: 'refund', refId: r.id, memo: r.number }, [{ account: 'vendor_payable', debit: r.amount_minor - commission, vendorId }, { account: 'commission_revenue', debit: commission, vendorId }, { account: `cash:${p.provider}`, credit: r.amount_minor }]);
  await audit(d, ctx, 'refund.succeeded', 'refund', id, { reference });
  await emit(d, 'refund.succeeded', { refund_id: id, order_id: p.order_id, user_id: p.user_id, number: r.number });
  return d.update('refunds', id, { status: 'succeeded', provider_ref: reference, completed_at: new Date() });
}
/** Commission returned with a refund, in proportion to the seller's order total. */
export const refundCommission = (amount, src) => src?.total_minor ? Math.floor(src.commission_minor * amount / src.total_minor) : 0;

onJob('process_refund', async ({ refundId }) => {
  const r = await db.one(`update refunds set status='processing' where id=$1 and status in ('approved','processing') returning *`, [refundId]);
  if (!r) return;
  const p = await db.one('select * from payments where id=$1', [r.payment_id]), prov = providers[p.provider];
  if (!prov?.refund) { await db.query(`update refunds set status='approved' where id=$1`, [refundId]); return; } // finance completes it by hand with a reference
  const out = await prov.refund(p, r);
  if (out.done) await tx(d => completeRefund(d, null, refundId, out.ref)); else await db.query('update refunds set provider_ref=$2 where id=$1', [refundId, out.ref]);
});
onJob('expire_order_hold', async ({ orderId }) => {
  const o = await db.one('select * from orders where id=$1', [orderId]);
  if (o?.status !== 'pending_payment') return;
  for (const p of await db.many(`select * from payments where order_id=$1 and status='pending'`, [orderId])) await refreshPayment(null, p).catch(() => {}); // last check before letting stock go
  await tx(async d => { const now = await d.one('select status from orders where id=$1 for update', [orderId]); if (now.status === 'pending_payment') await cancelOrder(d, null, orderId, 'Payment was not completed in time'); });
});
onJob('poll_payments', async () => { for (const p of await db.many(`select * from payments where (status='pending' or (status='cancelled' and provider_ref is not null and created_at > now()-interval '1 day')) and provider = any($1) and created_at between now()-interval '3 days' and now()-interval '3 minutes' order by updated_at limit 50`, [Object.keys(providers)])) await refreshPayment(null, p, { late: true }).catch(() => {}); });
every(5, 'poll_payments');
