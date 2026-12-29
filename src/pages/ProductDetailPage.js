import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { Price, ProductGrid, ProductImage, SaveButton } from '../components/ProductCard';
import Stars from '../components/Stars';
import { Button, Icon, Loaded, Notice, Tabs } from '../components/ui';
import { useCart } from '../context/CartContext';
import { useConfig } from '../context/ConfigContext';
import { useToast } from '../context/ToastContext';
import { track } from '../lib/analytics';
import { useAction, useApi, useTitle } from '../lib/useApi';
import { date, money, weight } from '../lib/format';
import { CONTACT } from '../content/site';

export function Qty({ value, onChange, min = 1, max = 100000, label = 'Quantity' }) {
  const [text, setText] = useState(String(value)); useEffect(() => setText(String(value)), [value]);
  const commit = v => { const n = Math.min(max, Math.max(min, Math.floor(Number(v)) || min)); setText(String(n)); if (n !== value) onChange(n); };
  return <div className="qty" role="group" aria-label={label}><button type="button" aria-label="One fewer" disabled={value <= min} onClick={() => commit(value - 1)}>−</button><input inputMode="numeric" aria-label={label} value={text} onChange={e => setText(e.target.value.replace(/\D/g, ''))} onBlur={() => commit(text)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(text); } }} /><button type="button" aria-label="One more" disabled={value >= max} onClick={() => commit(value + 1)}>+</button></div>;
}
export const Reviews = ({ items }) => (items.length ? <ul className="stack">{items.map((r, i) => <li key={r.id || i} className="card pad"><Stars value={r.rating} count={1} /> {r.title && <strong>{r.title}</strong>}<p>{r.body}</p><p className="muted">{r.author}, {date(r.created_at)}</p>{r.vendor_reply && <p><strong>Seller’s reply:</strong> {r.vendor_reply}</p>}</li>)}</ul> : <p>No reviews yet. Only customers who received this can write one.</p>);

function Detail({ p }) {
  const { add, setChannel } = useCart(), { shipping, returns, tax } = useConfig(), toast = useToast(), go = useNavigate(), act = useAction();
  const [vid, setVid] = useState((p.variants.find(v => v.available > 0) || p.variants[0])?.id), [qty, setQty] = useState(1), [shot, setShot] = useState(0), [tab, setTab] = useState('about');
  const v = p.variants.find(x => x.id === vid), trade = p.wholesale?.find(w => w.variant_id === vid), stock = v?.available || 0, img = p.images[shot];
  useTitle(p.name); useEffect(() => { if (!p.preview) track('product_view', { product: p.slug }); }, [p]);
  const buy = then => act.run(async () => { await add(v.id, qty, p); if (trade && qty >= trade.moq) setChannel('wholesale'); if (then) go(then); else toast.success('Added to your cart'); });
  return (
    <div className="wrap section">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> / <Link to="/retail">Retail</Link>{p.category_name && <> / <Link to={`/category/${p.category_slug}`}>{p.category_name}</Link></>}</nav>
      <div className="pdp">
        <div><figure className="shot" style={{ margin: 0 }}>{img ? <img src={img.url} alt={img.alt || p.name} /> : <ProductImage product={p} />}{['illustration', 'generated'].includes(img?.origin) && <figcaption>Illustration, not a photograph</figcaption>}</figure>{p.images.length > 1 && <div className="shot-pick">{p.images.map((x, i) => <button type="button" key={x.url} aria-pressed={i === shot} aria-label={`Picture ${i + 1}`} onClick={() => setShot(i)}><img src={x.url} alt="" /></button>)}</div>}</div>
        <div>
          <div className="spread" style={{ flexWrap: 'nowrap', alignItems: 'start' }}><h1>{p.name}</h1><span style={{ position: 'relative', width: 40, height: 40, flex: 'none' }}><SaveButton product={p} /></span></div>
          <p className="muted">{p.brand_name && <>{p.brand_name} · </>}{p.vendor_slug && <>Sold by <Link to={`/store/${p.vendor_slug}`}>{p.vendor_name}</Link>{p.vendor_city && `, ${p.vendor_city}`} · </>}{v && <>SKU {v.sku}</>}</p>
          <Stars value={p.rating_avg} count={p.rating_count} />
          {p.is_demo && <Notice tone="warn">Test listing. It can’t be published on the live shop.</Notice>}
          <Price v={v} size="big" />{tax?.inclusive && <p className="muted">Includes {tax.label}</p>}
          {trade && <div className="card pad" style={{ marginBottom: 16 }}><strong>Your trade price</strong><table><tbody><tr><td>From {trade.moq} units</td><td className="num">{money(trade.price_minor)} each</td></tr>{trade.tiers.map(t => <tr key={t.min_qty}><td>From {t.min_qty} units</td><td className="num">{money(t.price_minor)} each</td></tr>)}</tbody></table></div>}
          {p.variants.length > 1 && <fieldset><legend className="legend">Option</legend><div className="options">{p.variants.map(x => <label key={x.id}><input type="radio" name="variant" checked={x.id === vid} onChange={() => { setVid(x.id); setQty(1); }} />{x.name}{x.available < 1 && ' (sold out)'}</label>)}</div></fieldset>}
          {p.preview ? <Notice tone="warn">Online ordering isn’t switched on yet. To buy this, <a href={`https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(`I'd like to buy: ${p.name}`)}`} target="_blank" rel="noreferrer">message us on WhatsApp</a> or call {CONTACT.phone}.</Notice> : stock > 0 ? <>
            <div className="cluster" style={{ marginBottom: 14 }}><Qty value={qty} onChange={setQty} max={stock} /><span className="muted">{stock <= 5 ? `Only ${stock} left` : 'In stock'}</span></div>
            {act.error && <Notice tone="bad">{act.error.message}</Notice>}
            <div className="cluster"><Button tone="dark" busy={act.busy} onClick={() => buy()}><Icon name="cart-shopping" /> Add to cart</Button><Button disabled={act.busy} onClick={() => buy('/checkout')}>Buy now</Button></div>
          </> : <><p><strong>Out of stock.</strong></p><Button to={`/request-quote?product=${encodeURIComponent(p.name)}`}>Ask for a quote instead</Button></>}
        </div>
      </div>
      <div style={{ marginTop: 40 }}>
        <Tabs label="Product information" value={tab} onChange={setTab} tabs={[['about', 'Description'], ['specs', 'Specifications'], ['delivery', 'Delivery and returns'], ...(p.preview ? [] : [['reviews', `Reviews (${p.rating_count})`]])]} />
        <div role="tabpanel">
          {tab === 'about' && <p className="prose" style={{ whiteSpace: 'pre-line' }}>{p.description || 'The seller hasn’t added a description yet.'}</p>}
          {tab === 'specs' && (p.specs?.length ? <div className="table-wrap narrow"><table className="specs"><tbody>{p.specs.map(([k, x]) => <tr key={k}><th scope="row">{k}</th><td>{x}</td></tr>)}<tr><th scope="row">Shipping weight</th><td>{weight(p.weight_g)}</td></tr></tbody></table></div> : <p>No specifications listed.</p>)}
          {tab === 'delivery' && <div className="prose"><p>{shipping ? <>Delivery is charged by weight: {money(shipping.rate_per_kg_minor)} per kg, at least {money(shipping.minimum_minor)} for each seller. This item weighs {weight(p.weight_g)}. You’ll see the exact charge before you pay.</> : 'Delivery is worked out by weight for each seller.'}</p><p>{p.returnable === false ? 'This item can’t be returned unless it arrives damaged or isn’t what you ordered.' : `You can ask for a return within ${returns?.window_days ?? 7} days of delivery, from your order page.`} <Link to="/policies/refund">Returns policy</Link></p></div>}
          {tab === 'reviews' && <Reviews items={p.reviews} />}
        </div>
      </div>
      {p.related.length > 0 && <section style={{ marginTop: 40 }}><div className="sect-head"><h2>More in {p.category_name}</h2></div><ProductGrid items={p.related} /></section>}
    </div>
  );
}
export default function ProductDetailPage() { const { id } = useParams(), state = useApi(`/products/${encodeURIComponent(id)}`); return <Layout><Loaded state={state}>{p => <Detail key={p.id} p={p} />}</Loaded></Layout>; }
