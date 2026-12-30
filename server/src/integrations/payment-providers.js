import { config, isProd } from '../core/config.js';
import { hmacHex, safeEqual } from '../core/crypto.js';
import { AppError } from '../core/errors.js';

const env = process.env;
// Endpoint bases can be pointed at a stub server in tests.
const STRIPE = () => env.STRIPE_API_BASE || 'https://api.stripe.com', RZP = () => env.RAZORPAY_API_BASE || 'https://api.razorpay.com', MPESA = () => env.MPESA_API_BASE || 'https://sandbox.safaricom.co.ke';
async function call(url, opts) {
  let r; try { r = await fetch(url, { ...opts, signal: AbortSignal.timeout(20000) }); } catch { throw new AppError(502, 'provider_unreachable', 'The payment provider did not respond. You have not been charged; try again.'); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new AppError(502, 'provider_error', `The payment provider rejected the request: ${data?.error?.message || data?.error?.description || data?.errorMessage || r.status}`);
  return data;
}
const form = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null)).toString();

const stripe = {
  label: 'Card (Stripe)', mode: 'redirect', currencies: null, vars: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'], live: () => env.STRIPE_SECRET_KEY?.startsWith('sk_live_'),
  headers: () => ({ authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'content-type': 'application/x-www-form-urlencoded' }),
  async initiate({ payment, label, returnUrl }) {
    const s = await call(`${STRIPE()}/v1/checkout/sessions`, { method: 'POST', headers: { ...this.headers(), 'idempotency-key': payment.id }, body: form({ mode: 'payment', client_reference_id: payment.id, success_url: returnUrl, cancel_url: returnUrl, 'line_items[0][quantity]': 1, 'line_items[0][price_data][currency]': payment.currency.toLowerCase(), 'line_items[0][price_data][unit_amount]': payment.amount_minor, 'line_items[0][price_data][product_data][name]': label }) });
    return { ref: s.id, redirectUrl: s.url };
  },
  async verify(payment) { const s = await call(`${STRIPE()}/v1/checkout/sessions/${encodeURIComponent(payment.provider_ref)}`, { headers: this.headers() }); return { status: s.payment_status === 'paid' ? 'succeeded' : s.status === 'expired' ? 'failed' : 'pending', amount: s.amount_total, currency: s.currency?.toUpperCase() }; },
  webhook(raw, headers) {
    const parts = Object.fromEntries((headers['stripe-signature'] || '').split(',').map(p => p.split('=')));
    if (!parts.t || Math.abs(Date.now() / 1000 - parts.t) > 300 || !safeEqual(hmacHex(env.STRIPE_WEBHOOK_SECRET, `${parts.t}.${raw}`), parts.v1 || '')) return null;
    const e = JSON.parse(raw); return { eventId: e.id, type: e.type, ref: e.type.startsWith('checkout.session.') ? e.data.object.id : null, payload: e };
  },
  async refund(payment, refund) { const s = await call(`${STRIPE()}/v1/checkout/sessions/${encodeURIComponent(payment.provider_ref)}`, { headers: this.headers() }); const r = await call(`${STRIPE()}/v1/refunds`, { method: 'POST', headers: { ...this.headers(), 'idempotency-key': refund.id }, body: form({ payment_intent: s.payment_intent, amount: refund.amount_minor }) }); return { ref: r.id, done: r.status === 'succeeded' }; },
};
const razorpay = {
  label: 'UPI, card or net banking (Razorpay)', mode: 'redirect', currencies: ['INR'], vars: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'], live: () => env.RAZORPAY_KEY_ID?.startsWith('rzp_live_'),
  headers: () => ({ authorization: `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64')}`, 'content-type': 'application/json' }),
  async initiate({ payment, label, returnUrl, user }) { const l = await call(`${RZP()}/v1/payment_links`, { method: 'POST', headers: this.headers(), body: JSON.stringify({ amount: payment.amount_minor, currency: payment.currency, reference_id: payment.id, description: label, customer: { name: user.name, email: user.email }, callback_url: returnUrl, callback_method: 'get' }) }); return { ref: l.id, redirectUrl: l.short_url }; },
  async verify(payment) { const l = await call(`${RZP()}/v1/payment_links/${encodeURIComponent(payment.provider_ref)}`, { headers: this.headers() }); return { status: l.status === 'paid' ? 'succeeded' : ['cancelled', 'expired'].includes(l.status) ? 'failed' : 'pending', amount: l.amount_paid || l.amount, currency: l.currency }; },
  webhook(raw, headers) { if (!safeEqual(hmacHex(env.RAZORPAY_WEBHOOK_SECRET, raw), headers['x-razorpay-signature'] || '')) return null; const e = JSON.parse(raw); return { eventId: headers['x-razorpay-event-id'] || hmacHex('event', raw), type: e.event, ref: e.payload?.payment_link?.entity?.id ?? null, payload: e }; },
  async refund(payment, refund) { const l = await call(`${RZP()}/v1/payment_links/${encodeURIComponent(payment.provider_ref)}`, { headers: this.headers() }); const pid = l.payments?.find(p => p.status === 'captured')?.payment_id; if (!pid) throw new AppError(502, 'provider_error', 'No captured payment was found at the provider.'); const r = await call(`${RZP()}/v1/payments/${pid}/refund`, { method: 'POST', headers: this.headers(), body: JSON.stringify({ amount: refund.amount_minor, receipt: refund.number }) }); return { ref: r.id, done: r.status === 'processed' }; },
};
const mpesa = {
  label: 'M-Pesa', mode: 'phone', currencies: ['KES'], vars: ['MPESA_CONSUMER_KEY', 'MPESA_CONSUMER_SECRET', 'MPESA_SHORTCODE', 'MPESA_PASSKEY', 'MPESA_CALLBACK_TOKEN'], live: () => MPESA().includes('//api.safaricom'),
  async token() { return (await call(`${MPESA()}/oauth/v1/generate?grant_type=client_credentials`, { headers: { authorization: `Basic ${Buffer.from(`${env.MPESA_CONSUMER_KEY}:${env.MPESA_CONSUMER_SECRET}`).toString('base64')}` } })).access_token; },
  stamp() { const ts = new Date(Date.now() + 3 * 36e5).toISOString().replace(/\D/g, '').slice(0, 14); return { Timestamp: ts, Password: Buffer.from(env.MPESA_SHORTCODE + env.MPESA_PASSKEY + ts).toString('base64'), BusinessShortCode: env.MPESA_SHORTCODE }; },
  async initiate({ payment, phone }) {
    if (!/^254[17]\d{8}$/.test(phone || '')) throw new AppError(400, 'phone_required', 'Enter a Safaricom number as 2547XXXXXXXX.');
    if (payment.amount_minor % 100) throw new AppError(400, 'amount_not_supported', 'M-Pesa accepts whole shillings only.');
    const r = await call(`${MPESA()}/mpesa/stkpush/v1/processrequest`, { method: 'POST', headers: { authorization: `Bearer ${await this.token()}`, 'content-type': 'application/json' }, body: JSON.stringify({ ...this.stamp(), TransactionType: 'CustomerPayBillOnline', Amount: payment.amount_minor / 100, PartyA: phone, PartyB: env.MPESA_SHORTCODE, PhoneNumber: phone, CallBackURL: `${config.apiUrl}/api/v1/webhooks/mpesa?token=${env.MPESA_CALLBACK_TOKEN}`, AccountReference: payment.id.slice(0, 12), TransactionDesc: 'ApseShopping' }) });
    return { ref: r.CheckoutRequestID };
  },
  // Daraja callbacks are unsigned, so the callback only prompts a status query that we make ourselves. The query returns no amount: the amount is fixed by the STK request we sent.
  async verify(payment) { const r = await call(`${MPESA()}/mpesa/stkpushquery/v1/query`, { method: 'POST', headers: { authorization: `Bearer ${await this.token()}`, 'content-type': 'application/json' }, body: JSON.stringify({ ...this.stamp(), CheckoutRequestID: payment.provider_ref }) }); return { status: String(r.ResultCode) === '0' ? 'succeeded' : r.ResultCode == null ? 'pending' : 'failed', amount: payment.amount_minor, currency: 'KES', reason: r.ResultDesc }; },
  webhook(raw, headers, query) { if (!env.MPESA_CALLBACK_TOKEN || !safeEqual(query.token || '', env.MPESA_CALLBACK_TOKEN)) return null; const e = JSON.parse(raw), c = e.Body?.stkCallback; return c && { eventId: c.CheckoutRequestID, type: `stk.${c.ResultCode}`, ref: c.CheckoutRequestID, payload: e }; },
  refund: null, // reversals need a separately approved Daraja product; finance records them by hand
};
// Exercises the full signed-webhook path without a real provider. Never available in production.
const sandbox = {
  label: 'Sandbox payment (no money moves)', mode: 'redirect', currencies: null, vars: ['SANDBOX_PAYMENT_SECRET'], live: () => false,
  state: new Map(),
  async initiate({ payment }) { this.state.set(`sbx_${payment.id}`, { status: 'pending', amount: payment.amount_minor, currency: payment.currency }); return { ref: `sbx_${payment.id}`, redirectUrl: `${config.publicUrl}/payment/sandbox/${payment.id}` }; },
  async verify(p) { return this.state.get(p.provider_ref) || { status: 'pending' }; },
  webhook(raw, headers) { if (!safeEqual(hmacHex(env.SANDBOX_PAYMENT_SECRET, raw), headers['x-sandbox-signature'] || '')) return null; const e = JSON.parse(raw); if (e.outcome) this.state.set(e.ref, { ...this.state.get(e.ref), status: e.outcome, ...(e.amount && { amount: e.amount }) }); return { eventId: e.id, type: e.outcome, ref: e.ref, payload: e }; },
  async refund(p, r) { return { ref: `sbxr_${r.id}`, done: true }; },
};
export const providers = { razorpay, stripe, mpesa, ...(isProd ? {} : { sandbox }) };
export function providerStatus(key) {
  const p = providers[key], missing = p.vars.filter(v => !env[v]);
  if (missing.length) return { state: 'awaiting_configuration', missing };
  if (p.live() && !config.livePaymentsApproved) return { state: 'awaiting_owner_approval', missing: ['PAYMENTS_LIVE_APPROVED'] };
  return { state: p.live() ? 'live' : 'test_mode', missing: [] };
}
export const providerReady = (key, currency) => { const p = providers[key]; return !!p && ['live', 'test_mode'].includes(providerStatus(key).state) && (!p.currencies || p.currencies.includes(currency)); };
