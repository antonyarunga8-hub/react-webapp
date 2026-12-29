import React from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { ProductGrid } from '../components/ProductCard';
import { Button, Icon, Loaded } from '../components/ui';
import { useConfig } from '../context/ConfigContext';
import { useApi, useTitle } from '../lib/useApi';
import { money } from '../lib/format';
import { categoryIcon } from '../content/site';

const DOORS = [['/retail', 'bag-shopping', 'Shop retail', 'Browse and buy single items'], ['/wholesale', 'boxes-stacked', 'Buy wholesale', 'Trade prices for verified businesses'], ['/request-quote', 'file-invoice', 'Request a quote', 'Tell us what you need sourced'], ['/services', 'screwdriver-wrench', 'Book a service', 'Repairs and professional help']];
export const Section = ({ title, more, children, band }) => <section className={`section${band ? ' band' : ''}`}><div className="wrap"><div className="sect-head"><h2>{title}</h2>{more && <Link to={more}>See all</Link>}</div>{children}</div></section>;

function Banner({ item }) {
  const src = item.data?.image_url || (item.social_image_id && `/api/v1/media/${item.social_image_id}`), to = item.data?.link || '/retail';
  if (!src) return null;
  const img = <img src={src} alt={item.title} />;
  return /^https?:/.test(to) ? <a className="banner" href={to}>{img}</a> : <Link className="banner" to={to}>{img}</Link>;
}
export default function HomePage() {
  useTitle('Retail, wholesale and services');
  const { status, shipping, returns, payment_methods: pay } = useConfig(), ready = status === 'ready';
  const banner = useApi(ready ? '/content?type=banner&limit=1' : null), featured = useApi('/products?featured=true&limit=8'), fresh = useApi('/products?sort=newest&limit=8'), cats = useApi('/categories');
  const shown = new Set((featured.data?.items || []).map(p => p.id)), newer = (fresh.data?.items || []).filter(p => !shown.has(p.id)), stocked = (cats.data?.items || []).filter(c => c.products > 0);
  const hero = banner.data?.items[0];
  return (
    <Layout>
      {hero && <Banner item={hero} />}
      <section className="hero"><div className="wrap"><div><h1>Your local store for products and services</h1><p>Buy for yourself, stock your business, or ask us to find it. Based in Hubli, Karnataka.</p><Button to="/retail" tone="quiet">Start shopping</Button></div><nav className="doors" aria-label="Ways to buy">{DOORS.map(([to, i, t, d]) => <Link key={to} to={to}><Icon name={i} /><strong>{t}</strong><span>{d}</span></Link>)}</nav></div></section>
      {ready && <div className="wrap"><div className="facts">
        <div><Icon name="truck" /><div><strong>Delivery by weight</strong><p>From {money(shipping.minimum_minor)} per seller, shown before you pay{shipping.free_above_minor ? `. Free over ${money(shipping.free_above_minor)}` : ''}.</p></div></div>
        <div><Icon name="rotate-left" /><div><strong>{returns.window_days}-day returns</strong><p>Ask for a return from your order page after delivery. <Link to="/policies/refund">Read the policy</Link></p></div></div>
        {pay.some(p => p.key === 'cod') && <div><Icon name="money-bill" /><div><strong>Cash on delivery</strong><p>Pay when your order arrives.</p></div></div>}
      </div></div>}
      <Loaded state={featured}>{d => (d.items.length ? <Section title="Featured products" more="/retail"><ProductGrid items={d.items} /></Section> : null)}</Loaded>
      {stocked.length > 0 && <Section title="Shop by category" band><div className="cats">{stocked.slice(0, 12).map(c => <Link key={c.id} to={`/category/${c.slug}`}><span aria-hidden="true">{categoryIcon(c)}</span>{c.name}</Link>)}</div></Section>}
      {newer.length > 0 && <Section title="New arrivals" more="/retail?sort=newest"><ProductGrid items={newer.slice(0, 8)} /></Section>}
      <section className="section band-dark"><div className="wrap spread"><div><h2>Importing or exporting?</h2><p>Tell us the product, quantity and country. We’ll review it and reply with what we can arrange.</p></div><div className="cluster"><Button to="/import-export" tone="quiet">Import and export</Button><Button to="/contact-us">Contact us</Button></div></div></section>
    </Layout>
  );
}
