import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout, { savedCity } from '../components/Layout';
import { PromoForm, Problems, Totals } from './CartPage';
import { Button, Check, Empty, ErrorState, Field, Loading, Notice } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useConfig } from '../context/ConfigContext';
import { newKey, post } from '../lib/api';
import { track, utm } from '../lib/analytics';
import { useAction, useApi, useTitle } from '../lib/useApi';
import { money } from '../lib/format';
import { STATES } from '../content/site';

const pick = a => ({ name: a.name, phone: a.phone, line1: a.line1, line2: a.line2 || '', city: a.city, region: a.region || '', postal_code: a.postal_code, country: a.country });

export function AddressFields({ value, onChange, errors = {} }) {
  const { market } = useConfig(), f = k => ({ value: value[k] || '', onChange: e => onChange({ ...value, [k]: e.target.value }), error: errors[`address.${k}`] || errors[k] }), india = value.country === 'IN';
  return <><div className="form-grid"><Field label="Full name" required autoComplete="name" maxLength={120} {...f('name')} /><Field label="Phone" type="tel" required autoComplete="tel" minLength={market?.phone_min_digits || 7} maxLength={20} hint="The courier may call this number." {...f('phone')} /></div>
    <Field label="Address" required autoComplete="address-line1" minLength={3} maxLength={200} {...f('line1')} /><Field label="Area or landmark" autoComplete="address-line2" maxLength={200} {...f('line2')} />
    <div className="form-grid"><Field label="City or town" required autoComplete="address-level2" maxLength={100} {...f('city')} />{india ? <Field as="select" label="State" required autoComplete="address-level1" {...f('region')}><option value="">Choose a state</option>{STATES.map(s => <option key={s}>{s}</option>)}</Field> : <Field label="Region" autoComplete="address-level1" maxLength={100} {...f('region')} />}<Field label={india ? 'PIN code' : 'Postal code'} required autoComplete="postal-code" inputMode={india ? 'numeric' : undefined} pattern={(india && market?.postal_code_pattern) || undefined} title={india ? 'Six digits' : undefined} maxLength={12} {...f('postal_code')} /></div></>;
}
export default function CheckoutPage() {
  useTitle('Checkout');
  const { user } = useAuth(), { quote, items, loading, error, refresh, channel, promo } = useCart(), config = useConfig(), go = useNavigate(), act = useAction(), saved = useApi('/me/addresses');
  const [address, setAddress] = useState({ name: user.name, phone: user.phone || '', line1: '', line2: '', city: savedCity(), region: '', postal_code: '', country: config.market?.country || 'IN' }), [choice, setChoice] = useState(null), [keep, setKeep] = useState(true), [pay, setPay] = useState(''), [po, setPo] = useState('');
  const key = useRef(null), body = useRef(''), done = useRef(false);
  const list = saved.data?.items || [], method = pay || config.payment_methods?.[0]?.key;
  useEffect(() => { if (choice === null && saved.data) { const d = list.find(a => a.is_default) || list[0]; setChoice(d ? d.id : 'new'); if (d) setAddress(pick(d)); } }, [saved.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { track('checkout_started'); }, []);

  if (!items.length && !loading && !done.current) return <Layout><Empty icon="cart-shopping" title="Your cart is empty" action={<Button to="/retail">Start shopping</Button>} /></Layout>;
  if (!quote) return <Layout>{error ? <ErrorState error={error} retry={refresh} /> : <Loading label="Pricing your order" />}</Layout>;

  const submit = e => {
    e.preventDefault();
    act.run(async () => {
      const a = Object.fromEntries(Object.entries(address).filter(([, v]) => v !== ''));
      const order = { address: a, payment_method: method, channel, ...(promo && { promo }), ...(po && { po_reference: po }), phone: address.phone, client: 'web', ...(Object.keys(utm()).length && { utm: utm() }) };
      // The same attempt keeps its key, so a retry after a dropped connection finds the first order instead of making a second.
      const text = JSON.stringify([order, items]); if (text !== body.current) { body.current = text; key.current = newKey(); }
      try {
        const r = await post('/checkout', order, { 'Idempotency-Key': key.current });
        done.current = true; track('purchase', { order: r.order.number });
        if (choice === 'new' && keep) await post('/me/addresses', { ...a, is_default: !list.length }).catch(() => {});
        if (r.payment?.redirect_url) { window.location.assign(r.payment.redirect_url); return; }
        refresh(); go(r.payment ? `/payment/return/${r.payment.id}` : `/my-orders?order=${r.order.id}&placed=1`, { replace: true, state: { payment_error: r.payment_error } });
      } catch (err) { if (err.status >= 400 && err.status < 500) { body.current = ''; refresh(); } throw err; }
    });
  };
  return (
    <Layout><div className="wrap section"><h1>Checkout</h1><form className="side-right" onSubmit={submit}><div>
      <Problems quote={quote} />
      <fieldset><legend>Deliver to</legend>
        {list.map(a => <label key={a.id} className="choice"><input type="radio" name="address" checked={choice === a.id} onChange={() => { setChoice(a.id); setAddress(pick(a)); }} /><span><strong>{a.name}</strong><small>{[a.line1, a.line2, a.city, a.region, a.postal_code].filter(Boolean).join(', ')}</small></span></label>)}
        {list.length > 0 && <label className="choice"><input type="radio" name="address" checked={choice === 'new'} onChange={() => { setChoice('new'); setAddress({ ...address, line1: '', line2: '', postal_code: '' }); }} /><span>A different address</span></label>}
        {choice === 'new' && <><AddressFields value={address} onChange={setAddress} errors={act.fields} /><Check label="Save this address for next time" checked={keep} onChange={e => setKeep(e.target.checked)} /></>}
      </fieldset>
      <fieldset><legend>Pay with</legend>{config.payment_methods?.length ? config.payment_methods.map(m => <label key={m.key} className="choice"><input type="radio" name="pay" checked={method === m.key} onChange={() => setPay(m.key)} /><span>{m.label}{m.mode === 'redirect' && <small>You’ll finish on the payment provider’s page, then come back here.</small>}</span></label>) : <Notice tone="warn">No payment method is available right now. Contact us to order.</Notice>}</fieldset>
      {channel === 'wholesale' && <Field label="Your purchase order number" maxLength={60} value={po} onChange={e => setPo(e.target.value)} />}
    </div><aside className="card pad" aria-busy={loading}><h2>Your order</h2><ul className="mini-lines">{quote.groups.flatMap(g => g.lines).map(l => <li key={l.variant_id}><div>{l.name}<p>{l.qty} × {money(l.unit_minor)}</p></div><span>{money(l.line_minor)}</span></li>)}</ul><div style={{ marginTop: 12 }}><Totals quote={quote} /></div>
      {act.error && <Notice tone="bad">{act.error.message}</Notice>}
      <Button type="submit" block busy={act.busy} disabled={!!quote.problems.length || loading || !method}>{method === 'cod' ? 'Place order' : `Pay ${money(quote.total_minor)}`}</Button>
      <p className="fine" style={{ marginTop: 10 }}>{quote.groups.length > 1 && 'Each seller sends its own parcel. '}By ordering you accept the <a href="/policies/terms" target="_blank" rel="noreferrer">terms</a>.</p>
    </aside></form>
      <div style={{ maxWidth: 350, marginLeft: 'auto' }}><PromoForm /></div></div></Layout>
  );
}
