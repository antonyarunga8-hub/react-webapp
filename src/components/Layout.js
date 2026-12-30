import React, { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { useWishlist } from '../context/WishlistContext';
import { useToast } from '../context/ToastContext';
import { api, post } from '../lib/api';
import { useAction, useApi, useDebounced } from '../lib/useApi';
import { money } from '../lib/format';
import { CONTACT, categoryIcon } from '../content/site';
import { CITIES } from '../content/cities';
import { Button, Dialog, Field, Icon, Loading, Notice } from './ui';
import { ProductImage } from './ProductCard';
import Consent from './Consent';

const CITY = 'apse_city';
export const savedCity = () => { try { return localStorage.getItem(CITY) || ''; } catch { return ''; } };

function CityDialog({ onClose }) {
  const [city, setCity] = useState(savedCity), list = useId();
  const save = e => { e.preventDefault(); try { if (city.trim()) localStorage.setItem(CITY, city.trim()); else localStorage.removeItem(CITY); } catch { /* storage blocked */ } onClose(city.trim()); };
  return <Dialog title="Your city" onClose={() => onClose()}><form onSubmit={save}><Field label="City or town" optional={false} hint="Used to fill in delivery forms and find services near you. Kept on this device." value={city} onChange={e => setCity(e.target.value)} list={list} autoComplete="address-level2" maxLength={100} /><datalist id={list}>{CITIES.map(c => <option key={c} value={c} />)}</datalist><Button type="submit">Save city</Button></form></Dialog>;
}

function CartDrawer({ onClose }) {
  const { quote, items, setQty, loading, error, count } = useCart();
  const lines = quote?.groups.flatMap(g => g.lines) || [];
  return (
    <Dialog side title={`Your cart (${count})`} onClose={onClose}>
      {error && <Notice tone="bad">{error.message}</Notice>}
      {!items.length ? <p className="muted center">Your cart is empty.</p> : !lines.length && loading ? <Loading /> : <ul className="mini-lines">{lines.map(l => <li key={l.variant_id}><span className="mini-thumb"><ProductImage product={l} /></span><div><Link to={`/product-info/${l.slug}`} onClick={onClose}>{l.name}</Link><p>{l.qty} × {money(l.unit_minor)}</p></div><button type="button" className="icon-btn" aria-label={`Remove ${l.name}`} onClick={() => setQty(l.variant_id, 0)}><Icon name="xmark" /></button></li>)}</ul>}
      {!!items.length && <footer><p className="row-total"><span>Subtotal</span><strong>{money(quote?.subtotal_minor)}</strong></p><Button to="/view-cart" tone="quiet" block onClick={onClose}>View cart</Button><Button to="/checkout" block onClick={onClose}>Check out</Button></footer>}
    </Dialog>
  );
}

function SearchBox() {
  const [q, setQ] = useState(''), [open, setOpen] = useState(false), [found, setFound] = useState(null), [active, setActive] = useState(-1);
  const go = useNavigate(), id = useId(), term = useDebounced(q.trim(), 250), { status } = useConfig();
  useEffect(() => { if (term.length < 2 || status !== 'ready') { setFound(null); return undefined; } const c = new AbortController(); api(`/search/suggestions?q=${encodeURIComponent(term)}`, { signal: c.signal }).then(r => { setFound(r); setActive(-1); }, () => {}); return () => c.abort(); }, [term, status]);
  const opts = found ? [...found.products.map(p => [`/product-info/${p.slug}`, p.name, 'Product']), ...found.categories.map(c => [`/category/${c.slug}`, c.name, 'Category']), ...found.services.map(s => [`/services/${s.slug}`, s.name, 'Service']), ...found.vendors.map(v => [`/store/${v.slug}`, v.name, 'Seller'])] : [];
  const show = open && opts.length > 0;
  const leave = to => { setOpen(false); setQ(''); go(to); };
  const keys = e => { if (e.key === 'Escape') setOpen(false); if (!show) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive(a => (a + (e.key === 'ArrowDown' ? 1 : -1) + opts.length + 1) % (opts.length + 1)); } if (e.key === 'Enter' && opts[active]) { e.preventDefault(); leave(opts[active][0]); } };
  return (
    <form role="search" className="search" onSubmit={e => { e.preventDefault(); if (q.trim()) leave(`/search?q=${encodeURIComponent(q.trim())}`); }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <input type="search" aria-label="Search products and services" placeholder="Search products, brands and services" value={q} maxLength={60} onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={keys} role="combobox" aria-expanded={show} aria-controls={id} aria-autocomplete="list" aria-activedescendant={show && opts[active] ? `${id}-${active}` : undefined} />
      <button type="submit" aria-label="Search"><Icon name="magnifying-glass" /></button>
      {show && <ul id={id} role="listbox" aria-label="Suggestions">{opts.map(([to, name, kind], i) => <li key={to} id={`${id}-${i}`} role="option" aria-selected={i === active} onMouseDown={e => { e.preventDefault(); leave(to); }}><span>{name}</span><small>{kind}</small></li>)}</ul>}
    </form>
  );
}

function Newsletter() {
  const [email, setEmail] = useState(''), [done, setDone] = useState(''), { busy, error, run } = useAction();
  if (done) return <p role="status">{done}</p>;
  return <form onSubmit={e => { e.preventDefault(); run(async () => setDone((await post('/newsletter', { email, source: 'footer' })).message)); }}><label htmlFor="news">Offers and new arrivals by email. You can leave at any time.</label><input id="news" type="email" required placeholder="you@example.com" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /><Button type="submit" busy={busy}>Subscribe</Button>{error && <p className="error" role="alert">{error.message}</p>}</form>;
}

function Menu({ label, icon, children, className = '' }) {
  const [open, setOpen] = useState(false), ref = useRef(null);
  useEffect(() => { if (!open) return undefined; const f = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false); }; document.addEventListener('mousedown', f); document.addEventListener('keydown', f); return () => { document.removeEventListener('mousedown', f); document.removeEventListener('keydown', f); }; }, [open]);
  return <div className={`menu ${className}`} ref={ref}><button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}><Icon name={icon} /> <span>{label}</span> <Icon name="chevron-down" /></button>{open && <div className="menu-list" onClick={e => { if (e.target.closest('a,button')) setOpen(false); }}>{children}</div>}</div>;
}

const NAV = [['/retail', 'Retail'], ['/wholesale', 'Wholesale'], ['/request-quote', 'Request a quote'], ['/services', 'Services & pre-owned'], ['/import-export', 'Import & export'], ['/contact-us', 'Contact us']];

export default function Layout({ children }) {
  const [drawer, setDrawer] = useState(false), [cityOpen, setCityOpen] = useState(false), [city, setCity] = useState(savedCity), [nav, setNav] = useState(false);
  const { count } = useCart(), { user, logout, isStaff, isVendor } = useAuth(), { count: saved } = useWishlist(), config = useConfig(), toast = useToast(), go = useNavigate();
  const cats = useApi('/categories'), news = useApi(config.status === 'ready' ? '/content?type=announcement&limit=1' : null), unread = useApi(user ? '/me/notifications?limit=1' : null);
  const tree = (cats.data?.items || []).filter(c => !c.parent_id), phone = config.contact?.phone || CONTACT.phone, email = config.contact?.email || CONTACT.email;
  const signOut = async () => { try { await logout(); toast.info('You’re signed out'); go('/'); } catch (e) { toast.error(e.message); } };
  return (
    <div className="site">
      <a href="#main" className="skip">Skip to content</a>
      <div className="topbar"><div className="wrap">
        <div><a href={`tel:${phone}`}><Icon name="phone" /> {phone}</a><a href={`https://wa.me/${CONTACT.whatsapp}`} target="_blank" rel="noreferrer"><Icon brand name="whatsapp" /> WhatsApp</a>{config.shipping?.free_above_minor > 0 && <span className="wide"><Icon name="truck-fast" /> Free delivery over {money(config.shipping.free_above_minor)}</span>}</div>
        <div><button type="button" onClick={() => setCityOpen(true)}><Icon name="location-dot" /> {city || 'Choose your city'}</button>{!user && <><Link to="/login">Sign in</Link><Link to="/register">Register</Link></>}</div>
      </div></div>
      {config.status === 'not_configured' && <Notice tone="warn">You can browse here, but online ordering isn’t switched on yet. To buy, call {phone} or message us on WhatsApp.</Notice>}
      {config.status === 'down' && <Notice tone="bad">The shop isn’t responding right now. <button type="button" className="link" onClick={config.retry}>Try again</button></Notice>}
      {user && !user.email_verified && <Notice tone="warn">Confirm your email address to receive order updates. <button type="button" className="link" onClick={async () => { try { await post('/auth/resend-verification'); toast.info('We’ve asked for a new confirmation email'); } catch (e) { toast.error(e.message); } }}>Send the link again</button></Notice>}
      {news.data?.items[0] && <Notice><strong>{news.data.items[0].title}</strong> {news.data.items[0].body}</Notice>}
      <header className="masthead"><div className="wrap">
        <button type="button" className="burger" aria-expanded={nav} aria-label="Menu" onClick={() => setNav(n => !n)}><Icon name={nav ? 'xmark' : 'bars'} /></button>
        <Link to="/" className="brand"><img src="/assets/images/logo.png" alt="ApseShopping home" width="138" height="70" /></Link>
        <SearchBox />
        <div className="masthead-actions">
          {user && <Menu label={user.name.split(' ')[0]} icon="circle-user" className="menu-right"><Link to="/my-orders">Orders and requests</Link><Link to="/account">Account</Link><Link to="/notifications">Notifications{unread.data?.unread ? ` (${unread.data.unread})` : ''}</Link><Link to="/support">Support requests</Link>{isVendor && <Link to="/seller">Seller workspace</Link>}{isStaff && <Link to="/admin">Staff workspace</Link>}<button type="button" onClick={signOut}>Sign out</button></Menu>}
          <Link to="/wishlist" className="counter" aria-label={`Saved items, ${saved}`}><Icon name="heart" />{saved > 0 && <b>{saved}</b>}</Link>
          <button type="button" className="counter" aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`} onClick={() => setDrawer(true)}><Icon name="cart-shopping" />{count > 0 && <b>{count}</b>}</button>
        </div>
      </div></header>
      <nav className={`mainnav${nav ? ' is-open' : ''}`} aria-label="Main"><div className="wrap">
        <Menu label="All categories" icon="bars" className="menu-cats">{tree.length ? tree.map(c => <Link key={c.id} to={`/category/${c.slug}`} onClick={() => setNav(false)}><span aria-hidden="true">{categoryIcon(c)}</span> {c.name}</Link>) : <p className="muted">No categories yet</p>}</Menu>
        {NAV.map(([to, l]) => <NavLink key={to} to={to} onClick={() => setNav(false)}>{l}</NavLink>)}
      </div></nav>
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="footer"><div className="wrap footer-grid">
        <section><h2>Contact</h2><address>{CONTACT.address.map(l => <span key={l}>{l}<br /></span>)}</address><p><a href={`tel:${phone}`}>{phone}</a><br /><a href={`https://wa.me/${CONTACT.whatsapp}`} target="_blank" rel="noreferrer">WhatsApp</a><br /><a href={`mailto:${email}`}>{email}</a><br />{CONTACT.hours}</p><p className="social">{CONTACT.social.map(([i, l, u]) => <a key={i} href={u} target="_blank" rel="noreferrer" aria-label={l}><Icon brand name={i} /></a>)}</p></section>
        <section><h2>Information</h2><ul>{[['About us', '/about-us'], ['Shipping policy', '/policies/shipping'], ['Refunds and returns', '/policies/refund'], ['Privacy and cookies', '/policies/privacy'], ['Terms and conditions', '/policies/terms'], ['Disclaimer', '/policies/disclaimer'], ['Trademark and copyright', '/policies/copyright'], ['Blog and guides', '/blog'], ['Sitemap', '/sitemap']].map(([l, to]) => <li key={to}><Link to={to}>{l}</Link></li>)}</ul></section>
        <section><h2>Customer service</h2><ul>{[['Help centre', '/help'], ['Contact us', '/contact-us'], ['Your orders', '/my-orders'], ['Support requests', '/support'], ['Services and pre-owned', '/services'], ['Import and export', '/import-export'], ['Sell with us', '/sell'], ['Seller workspace', '/seller']].map(([l, to]) => <li key={to}><Link to={to}>{l}</Link></li>)}</ul></section>
        <section><h2>Newsletter</h2><Newsletter /></section>
      </div><div className="wrap footer-end"><p>© ApseShopping. All rights reserved.</p>{config.payment_methods?.length > 0 && <p>We accept: {config.payment_methods.map(m => m.label).join(', ')}</p>}</div></footer>
      {drawer && <CartDrawer onClose={() => setDrawer(false)} />}
      {cityOpen && <CityDialog onClose={c => { if (c !== undefined) setCity(c); setCityOpen(false); }} />}
      <Consent />
    </div>
  );
}
