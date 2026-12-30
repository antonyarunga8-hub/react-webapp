import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http';
import { done } from './helpers.js'; import { hmacHex } from '../src/core/crypto.js';
// A stub that answers like the documented provider APIs. It proves our requests and signature checks, not the providers’ live behaviour.
const seen = [], stub = http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => { seen.push({ m: req.method, url: req.url, h: req.headers, b }); const j = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
  if (req.url.startsWith('/v1/checkout/sessions/')) return j({ id: 'cs_1', payment_status: 'paid', amount_total: 5000, currency: 'inr', payment_intent: 'pi_1' }); if (req.url === '/v1/checkout/sessions') return j({ id: 'cs_1', url: 'https://pay.example/cs_1' }); if (req.url === '/v1/refunds') return j({ id: 're_1', status: 'succeeded' });
  if (req.url.startsWith('/v1/payment_links/')) return j({ id: 'plink_1', status: 'paid', amount: 5000, amount_paid: 5000, currency: 'INR', payments: [{ status: 'captured', payment_id: 'pay_1' }] }); if (req.url === '/v1/payment_links') return j({ id: 'plink_1', short_url: 'https://rzp.example/1' }); if (req.url.endsWith('/refund')) return j({ id: 'rfnd_1', status: 'processed' });
  if (req.url.startsWith('/oauth')) return j({ access_token: 'tok' }); if (req.url.includes('stkpush/')) return j({ CheckoutRequestID: 'ws_1' }); if (req.url.includes('stkpushquery')) return j({ ResultCode: '1032', ResultDesc: 'Cancelled by user' }); res.statusCode = 404; j({}); }); });
await new Promise(r => stub.listen(0, r)); const u = `http://127.0.0.1:${stub.address().port}`;
Object.assign(process.env, { STRIPE_API_BASE: u, RAZORPAY_API_BASE: u, MPESA_API_BASE: u, STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec', RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 's', RAZORPAY_WEBHOOK_SECRET: 'rz', MPESA_CONSUMER_KEY: 'a', MPESA_CONSUMER_SECRET: 'b', MPESA_SHORTCODE: '174379', MPESA_PASSKEY: 'p', MPESA_CALLBACK_TOKEN: 'cb' });
const { providers, providerStatus, providerReady } = await import('../src/integrations/payment-providers.js'); after(() => { stub.close(); return done(); });
const payment = { id: '11111111-1111-1111-1111-111111111111', amount_minor: 5000, currency: 'INR', provider_ref: 'cs_1' }, args = { payment, label: 'L', returnUrl: 'https://shop/return', user: { name: 'N', email: 'n@example.test' } }, last = () => seen.at(-1);
test('Stripe: session, verification, signed webhook and refund', async () => {
  assert.deepEqual(await providers.stripe.initiate(args), { ref: 'cs_1', redirectUrl: 'https://pay.example/cs_1' }); assert.match(last().b, /unit_amount%5D=5000/); assert.equal(last().h['idempotency-key'], payment.id); assert.deepEqual(await providers.stripe.verify(payment), { status: 'succeeded', amount: 5000, currency: 'INR' });
  const raw = JSON.stringify({ id: 'evt', type: 'checkout.session.completed', data: { object: { id: 'cs_1' } } }), t = Math.floor(Date.now() / 1000), sig = (ts, s = 'whsec') => ({ 'stripe-signature': `t=${ts},v1=${hmacHex(s, `${ts}.${raw}`)}` });
  assert.equal(providers.stripe.webhook(raw, sig(t)).ref, 'cs_1'); assert.equal(providers.stripe.webhook(raw, sig(t - 900)), null); assert.equal(providers.stripe.webhook(raw, sig(t, 'x')), null); assert.equal(providers.stripe.webhook(raw + ' ', sig(t)), null); assert.deepEqual(await providers.stripe.refund(payment, { id: 'r', amount_minor: 1000 }), { ref: 're_1', done: true });
});
test('Razorpay: link, verification, signed webhook and refund', async () => {
  assert.equal((await providers.razorpay.initiate(args)).redirectUrl, 'https://rzp.example/1'); assert.equal(JSON.parse(last().b).amount, 5000); assert.equal((await providers.razorpay.verify(payment)).status, 'succeeded');
  const raw = JSON.stringify({ event: 'payment_link.paid', payload: { payment_link: { entity: { id: 'plink_1' } } } }); assert.equal(providers.razorpay.webhook(raw, { 'x-razorpay-signature': hmacHex('rz', raw) }).ref, 'plink_1'); assert.equal(providers.razorpay.webhook(raw, { 'x-razorpay-signature': 'no' }), null); assert.equal((await providers.razorpay.refund(payment, { number: 'R', amount_minor: 10 })).done, true);
});
test('M-Pesa: phone and amount checks, status query decides, callback needs its token', async () => {
  await assert.rejects(providers.mpesa.initiate({ ...args, phone: '0712' }), /2547/); await assert.rejects(providers.mpesa.initiate({ ...args, payment: { ...payment, amount_minor: 5050 }, phone: '254712345678' }), /whole/);
  assert.equal((await providers.mpesa.initiate({ ...args, phone: '254712345678' })).ref, 'ws_1'); assert.equal(JSON.parse(last().b).Amount, 50); assert.equal((await providers.mpesa.verify(payment)).status, 'failed');
  const raw = JSON.stringify({ Body: { stkCallback: { CheckoutRequestID: 'ws_1', ResultCode: 0 } } }); assert.equal(providers.mpesa.webhook(raw, {}, { token: 'bad' }), null); assert.equal(providers.mpesa.webhook(raw, {}, { token: 'cb' }).ref, 'ws_1');
});
test('live keys stay off until the owner approves them, and methods match the currency', () => {
  assert.equal(providerStatus('stripe').state, 'test_mode'); process.env.STRIPE_SECRET_KEY = 'sk_live_x'; assert.equal(providerStatus('stripe').state, 'awaiting_owner_approval'); assert.equal(providerReady('stripe', 'INR'), false); assert.equal(providerReady('mpesa', 'INR'), false); assert.equal(providerReady('mpesa', 'KES'), true); assert.equal(providerReady('razorpay', 'KES'), false);
});
