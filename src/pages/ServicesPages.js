import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import EnquiryForm from '../components/EnquiryForm';
import { ProductGrid } from '../components/ProductCard';
import { Reviews } from './ProductDetailPage';
import Stars from '../components/Stars';
import { Button, Empty, Field, Loaded, Notice, PageHead } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { post } from '../lib/api';
import { useAction, useApi, useTitle } from '../lib/useApi';
import { getMarket, money } from '../lib/format';

const KINDS = [['🔧', 'Repair and servicing', 'Electronics, kitchen and home appliances, commercial equipment'], ['🚚', 'Delivery and logistics', 'Moving goods locally or further away'], ['🏭', 'Business procurement', 'Sourcing and regular supply for companies'], ['📋', 'Product inspection', 'Checking bulk, imported or used goods before you commit']];
const price = s => (s.pricing === 'quote' ? 'Price on request' : `${money(s.price_minor)}${s.pricing === 'hourly' ? ' an hour' : ''}`);

export function ServicesPage() {
  useTitle('Services and pre-owned'); const [city, setCity] = useState(''), [applied, setApplied] = useState(''), s = useApi(`/services?limit=60${applied ? `&city=${encodeURIComponent(applied)}` : ''}`), used = useApi('/products?tag=Pre-owned&limit=12');
  return <Layout><PageHead title="Services and pre-owned"><p>Book a service, buy used goods, or trade in something you no longer need.</p></PageHead>
    <section className="wrap section"><div className="spread"><h2>Book a service</h2><form className="cluster" onSubmit={e => { e.preventDefault(); setApplied(city.trim()); }}><input aria-label="City" placeholder="City" style={{ width: 180 }} value={city} onChange={e => setCity(e.target.value)} /><Button type="submit" tone="quiet">Filter</Button></form></div>
      <Loaded state={s}>{d => (d.items.length ? <ul className="grid">{d.items.map(x => <li key={x.id} className="card pad"><h3><Link to={`/services/${x.slug}`}>{x.title}</Link></h3><p className="muted">{x.vendor_name}{x.city && `, ${x.city}`}</p><p>{x.description.slice(0, 120)}{x.description.length > 120 && '…'}</p><Stars value={x.rating_avg} count={x.rating_count} /><p><strong>{price(x)}</strong></p></li>)}</ul> : <Empty icon="screwdriver-wrench" title={applied ? `No services listed in ${applied}` : 'No services listed yet'} action={<Button to="/request-quote">Request a quote</Button>}>Tell us what you need and we’ll look for a provider.</Empty>)}</Loaded></section>
    <section className="band section"><div className="wrap"><h2>Work we can quote for</h2><div className="grid">{KINDS.map(([i, t, d]) => <div key={t} className="card pad"><span style={{ fontSize: '1.9rem' }} aria-hidden="true">{i}</span><h3>{t}</h3><p className="muted">{d}</p><Link to={`/request-quote?product=${encodeURIComponent(t)}`}>Request a quote</Link></div>)}</div></div></section>
    <section className="wrap section" id="preowned"><h2>Pre-owned products</h2>{used.data?.items.length ? <ProductGrid items={used.data.items} /> : <p>Nothing pre-owned is listed right now. <Link to="/request-quote">Tell us what you’re looking for</Link>.</p>}</section>
    <section className="band section" id="tradein"><div className="wrap narrow"><h2>Trade something in</h2><p>Tell us what you have. We’ll contact you with a valuation; any offer depends on seeing the item.</p><EnquiryForm source="trade_in" submit="Ask for a valuation" extra={[{ name: 'interest', label: 'What are you trading in?', required: true, placeholder: 'For example, Samsung Galaxy S10' }, { name: 'condition', label: 'Condition', required: true, placeholder: 'For example, works but the screen is cracked' }, { name: 'expected_price', label: 'Price you’re hoping for' }]} /></div></section></Layout>;
}
function Booking({ s }) {
  const { user } = useAuth(), toast = useToast(), go = useNavigate(), act = useAction(), iso = d => new Intl.DateTimeFormat('en-CA').format(d), [day, setDay] = useState(iso(new Date(Date.now() + 864e5))), [slot, setSlot] = useState(null), [address, setAddress] = useState(''), [notes, setNotes] = useState(''), free = useApi(`/services/${s.slug}/slots?date=${day}`);
  const time = v => new Intl.DateTimeFormat(getMarket().locale, { hour: 'numeric', minute: '2-digit', timeZone: free.data?.time_zone }).format(new Date(v));
  const book = e => { e.preventDefault(); act.run(async () => { try { const b = await post(`/services/${s.slug}/book`, { starts_at: slot, ...(address && { address }), ...(notes && { notes }) }); toast.success(`Booking ${b.number} requested`); go('/my-orders?tab=bookings'); } catch (err) { if (err.code === 'slot_taken') { setSlot(null); free.reload(); } throw err; } }); };
  return <form className="card pad" onSubmit={book}><h2>Book a time</h2><Field label="Date" type="date" required min={iso(new Date())} value={day} onChange={e => { if (e.target.value) { setDay(e.target.value); setSlot(null); } }} /><Loaded state={free}>{d => (d.items.length ? <fieldset><legend className="legend">Time ({d.time_zone.replace('_', ' ')})</legend><div className="options">{d.items.map(x => <label key={x.starts_at}><input type="radio" name="slot" required checked={slot === x.starts_at} onChange={() => setSlot(x.starts_at)} />{time(x.starts_at)}</label>)}</div></fieldset> : <p>No free times that day. Try another date.</p>)}</Loaded><Field label="Address for the visit" maxLength={400} value={address} onChange={e => setAddress(e.target.value)} /><Field as="textarea" label="Notes for the provider" maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} />{act.error && <Notice tone="bad">{act.error.message}</Notice>}{user ? <Button type="submit" block busy={act.busy} disabled={!slot}>Request booking</Button> : <Notice><Link to="/login" state={{ from: `/services/${s.slug}` }}>Sign in</Link> to book.</Notice>}<p className="fine" style={{ marginTop: 10 }}>The provider confirms before it’s final. You can cancel a confirmed booking up to {s.cancel_window_hours} hours before.</p></form>;
}
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function ServiceDetailPage() {
  const { slug } = useParams(), state = useApi(`/services/${slug}`); useTitle(state.data?.title);
  return <Layout><Loaded state={state}>{s => <div className="wrap section"><p className="crumbs"><Link to="/services">Services</Link></p><div className="side-right"><div><h1>{s.title}</h1><p className="muted">{<Link to={`/store/${s.vendor_slug}`}>{s.vendor_name}</Link>}{s.city && `, ${s.city}`} · about {s.duration_min} minutes</p><Stars value={s.rating_avg} count={s.rating_count} /><p className="price price-big"><strong>{price(s)}</strong></p>{s.image_url && <img src={s.image_url} alt="" />}<p className="prose" style={{ whiteSpace: 'pre-line' }}>{s.description}</p>{s.hours.length > 0 && <><h2>Hours</h2><ul>{s.hours.map((h, i) => <li key={i}>{DAYS[h.weekday]}: {h.opens.slice(0, 5)}–{h.closes.slice(0, 5)}</li>)}</ul></>}<h2 style={{ marginTop: 24 }}>Reviews</h2><Reviews items={s.reviews} /></div><aside><Booking s={s} /></aside></div></div>}</Loaded></Layout>;
}
