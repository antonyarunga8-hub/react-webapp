import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { ProductImage } from '../components/ProductCard';
import { Qty } from './ProductDetailPage';
import { Button, Empty, ErrorState, Field, Loading, Notice } from '../components/ui';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { useTitle } from '../lib/useApi';
import { money, weight } from '../lib/format';

export function Totals({ quote: q }) {
  return <dl className="sum"><div><dt>Items</dt><dd>{money(q.subtotal_minor)}</dd></div>{q.discount_minor > 0 && <div><dt>Discount{q.promotion?.code ? ` (${q.promotion.code})` : ''}</dt><dd>−{money(q.discount_minor)}</dd></div>}<div><dt>Delivery{q.groups.length > 1 ? ` from ${q.groups.length} sellers` : ''}</dt><dd>{q.shipping_minor ? money(q.shipping_minor) : 'Free'}</dd></div><div className="total"><dt>Total</dt><dd>{money(q.total_minor)}</dd></div>{q.tax_minor > 0 && <div className="muted"><dt>Includes {q.tax_label}</dt><dd>{money(q.tax_minor)}</dd></div>}</dl>;
}
export const Problems = ({ quote }) => (quote?.problems?.length ? <Notice tone="warn"><ul>{quote.problems.map((p, i) => <li key={i}>{p.message}</li>)}</ul></Notice> : null);
export function PromoForm() {
  const { promo, setPromo, quote } = useCart(), [code, setCode] = useState(promo);
  return <form onSubmit={e => { e.preventDefault(); setPromo(code.trim().toUpperCase()); }} style={{ margin: '14px 0' }}><Field label="Promotion code" optional={false} value={code} maxLength={40} autoComplete="off" onChange={e => setCode(e.target.value)} /><div className="cluster"><Button type="submit" small tone="quiet">Apply code</Button>{promo && <Button small tone="quiet" onClick={() => { setPromo(''); setCode(''); }}>Remove</Button>}{promo && quote?.promotion && <span className="muted">{quote.promotion.code} applied</span>}</div></form>;
}
export default function CartPage() {
  useTitle('Your cart');
  const { quote, items, setQty, clear, loading, error, refresh, channel, setChannel } = useCart(), { user } = useAuth(), toast = useToast();
  const change = async (id, n) => { try { await setQty(id, n); } catch (e) { toast.error(e.message); } };
  return (
    <Layout><div className="wrap section"><h1>Your cart</h1>
      {!items.length && !loading ? <Empty icon="cart-shopping" title="Your cart is empty" action={<Button to="/retail">Start shopping</Button>} />
        : !quote ? error ? <ErrorState error={error} retry={refresh} /> : <Loading label="Pricing your cart" />
          : <div className="side-right"><div>
            {error && <Notice tone="bad">{error.message}</Notice>}<Problems quote={quote} />
            {user?.wholesale && <div className="cluster" style={{ marginBottom: 12 }}><label className="cluster">Buying as <select style={{ width: 'auto' }} value={channel} onChange={e => setChannel(e.target.value)}><option value="retail">Retail</option><option value="wholesale">Wholesale</option></select></label></div>}
            {quote.groups.map(g => <section key={g.vendor_id}><h2 style={{ fontSize: '1rem', marginTop: 18 }}>From {g.vendor_name}{g.vendor_city && `, ${g.vendor_city}`}</h2><ul className="lines">{g.lines.map(l => (
              <li key={l.variant_id}><span className="line-thumb"><ProductImage product={l} /></span>
                <div><Link to={`/product-info/${l.slug}`}>{l.name}</Link>{l.variant !== 'Standard' && <p className="muted">{l.variant}</p>}<p className="muted">{money(l.unit_minor)} each</p><div className="cluster"><Qty label={`Quantity of ${l.name}`} value={l.qty} onChange={n => change(l.variant_id, n)} /><button type="button" className="link" onClick={() => change(l.variant_id, 0)}>Remove</button></div></div>
                <strong>{money(l.line_minor)}</strong></li>))}</ul><p className="muted">Delivery for {weight(g.weight_g)}: {g.shipping_minor ? money(g.shipping_minor) : 'free'}</p></section>)}
            <div className="spread" style={{ marginTop: 20 }}><Button to="/retail" tone="quiet">Continue shopping</Button><Button tone="quiet" onClick={clear}>Empty cart</Button></div>
          </div><aside className="card pad" aria-busy={loading}><h2>Summary</h2><Totals quote={quote} /><PromoForm /><Button to="/checkout" block>Check out</Button><Button to="/request-quote" tone="quiet" block>Ask for a bulk quote</Button></aside></div>}
    </div></Layout>
  );
}
