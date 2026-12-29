import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { ProductGrid } from '../components/ProductCard';
import { Button, Check, Empty, Field, Loaded, PageHead, Pager } from '../components/ui';
import { useApi, useTitle } from '../lib/useApi';
import { query } from '../lib/api';
import { fromMinor, toMinor } from '../lib/format';

const SORTS = [['relevance', 'Best match'], ['newest', 'Newest'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['rating', 'Best reviewed']];
const SIZE = 24;

function PriceRange({ min, max, onApply }) {
  const [lo, setLo] = useState(fromMinor(min)), [hi, setHi] = useState(fromMinor(max)), [bad, setBad] = useState('');
  useEffect(() => { setLo(fromMinor(min)); setHi(fromMinor(max)); }, [min, max]);
  const apply = e => { e.preventDefault(); const a = lo.trim() ? toMinor(lo) : '', b = hi.trim() ? toMinor(hi) : ''; if (a === null || b === null) { setBad('Enter numbers only.'); return; } setBad(''); onApply({ min: a, max: b }); };
  return <form onSubmit={apply}><p className="legend">Price</p><div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}><Field label="Lowest" optional={false} inputMode="decimal" value={lo} onChange={e => setLo(e.target.value)} /><Field label="Highest" optional={false} inputMode="decimal" value={hi} onChange={e => setHi(e.target.value)} /></div>{bad && <p className="error" role="alert">{bad}</p>}<Button type="submit" small tone="quiet">Apply price</Button></form>;
}
/** The one product listing. All state is in the address, so results can be shared and Back works. */
export function Listing({ fixed = {}, channel = 'retail', empty, showCategories = true }) {
  const [params, setParams] = useSearchParams(), get = k => params.get(k) || '', offset = Math.max(0, Number(get('offset')) || 0);
  const sort = SORTS.some(s => s[0] === get('sort')) ? get('sort') : 'relevance';
  const url = `/products${query({ q: get('q'), category: get('category'), brand: get('brand'), min: get('min'), max: get('max'), in_stock: get('in_stock') === 'true' ? 'true' : '', sort, channel, ...fixed, limit: SIZE, offset })}`;
  const state = useApi(url, { keep: true }), base = useApi(`/products${query({ q: get('q'), channel, ...fixed, limit: 1 })}`), facets = base.data?.facets;
  const set = next => { const p = new URLSearchParams(params); if (!('offset' in next)) p.delete('offset'); Object.entries(next).forEach(([k, v]) => { if (v === '' || v === null || v === undefined) p.delete(k); else p.set(k, v); }); setParams(p); };
  const [showFilters, setShowFilters] = useState(false), active = ['category', 'brand', 'min', 'max', 'in_stock'].some(k => get(k));
  const facet = (title, key, list) => list?.length > 1 && <div><p className="legend">{title}</p><ul>{list.map(f => <li key={f.slug}><button type="button" aria-pressed={get(key) === f.slug} onClick={() => set({ [key]: get(key) === f.slug ? '' : f.slug })}><span>{f.name}</span><span className="muted">{f.n}</span></button></li>)}</ul></div>;
  return (
    <div className="wrap section with-side">
      <aside className={`filters stack${showFilters ? ' open' : ''}`} aria-label="Filters">
        <Button block tone="quiet" className="filters-toggle" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>{showFilters ? 'Hide filters' : active ? 'Filters (on)' : 'Filters'}</Button>
        {showCategories && facet('Category', 'category', facets?.categories)}{facet('Brand', 'brand', facets?.brands)}
        <PriceRange min={get('min')} max={get('max')} onApply={set} />
        <Check label="In stock only" checked={get('in_stock') === 'true'} onChange={e => set({ in_stock: e.target.checked ? 'true' : '' })} />
        {active && <Button small tone="quiet" onClick={() => set({ category: '', brand: '', min: '', max: '', in_stock: '' })}>Clear filters</Button>}
      </aside>
      <div aria-busy={state.loading}><Loaded state={state}>{d => (<>
        <div className="spread" style={{ marginBottom: 16 }}><p role="status" style={{ margin: 0 }}>{d.total} product{d.total === 1 ? '' : 's'}</p><label className="cluster">Sort by <select style={{ width: 'auto' }} value={sort} onChange={e => set({ sort: e.target.value })}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label></div>
        {d.items.length ? <><ProductGrid items={d.items} /><Pager total={d.total} limit={SIZE} offset={offset} onChange={o => { set({ offset: o || '' }); window.scrollTo(0, 0); }} /></> : active ? <Empty icon="filter" title="Nothing matches those filters" action={<Button onClick={() => set({ category: '', brand: '', min: '', max: '', in_stock: '' })}>Clear filters</Button>} /> : empty || <Empty title="No products yet" action={<Button to="/request-quote">Request a quote</Button>}>We can still source it for you.</Empty>}
      </>)}</Loaded></div>
    </div>
  );
}
export const QuoteCta = ({ title = 'Can’t find what you need?' }) => <section className="section band"><div className="wrap spread"><div><h2>{title}</h2><p>Describe it once and we’ll look for a seller who can quote.</p></div><Button to="/request-quote">Request a quote</Button></div></section>;

export function RetailPage() { useTitle('Shop retail'); return <Layout><PageHead title="Shop retail"><p>Everything our sellers have listed for individual buyers.</p></PageHead><Listing /><QuoteCta /></Layout>; }
export function CategoryPage() {
  const { slug } = useParams(), cats = useApi('/categories'), all = cats.data?.items || [], cat = all.find(c => c.slug === slug), kids = all.filter(c => c.parent_id === cat?.id), parent = all.find(c => c.id === cat?.parent_id);
  const name = cat?.name || slug.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()); useTitle(name);
  const fixed = useMemo(() => ({ category: slug }), [slug]);
  return <Layout><PageHead title={name} crumbs={[['Home', '/'], ['Retail', '/retail'], ...(parent ? [[parent.name, `/category/${parent.slug}`]] : []), [name]]}>{cat?.description && <p>{cat.description}</p>}</PageHead>
    {kids.length > 0 && <div className="wrap cluster" style={{ paddingTop: 20 }}>{kids.map(k => <Button key={k.id} small tone="quiet" to={`/category/${k.slug}`}>{k.name}</Button>)}</div>}
    <Listing key={slug} fixed={fixed} showCategories={false} empty={<Empty title={`Nothing in ${name} yet`} action={<Button to="/request-quote">Request a quote</Button>}>Tell us what you’re after and we’ll look for it.</Empty>} /><QuoteCta title={`Need something else in ${name}?`} /></Layout>;
}
export function SearchPage() {
  const [params] = useSearchParams(), q = (params.get('q') || '').trim(); useTitle(q ? `Results for ${q}` : 'Search');
  const services = useApi(q ? `/services?q=${encodeURIComponent(q)}&limit=6` : null);
  return <Layout><PageHead title={q ? `Results for “${q}”` : 'Search'} />{q ? <>{services.data?.items.length > 0 && <div className="wrap" style={{ paddingTop: 24 }}><h2>Services</h2><div className="cluster">{services.data.items.map(s => <Button key={s.id} small tone="quiet" to={`/services/${s.slug}`}>{s.title}</Button>)}</div></div>}<Listing key={q} empty={<Empty icon="magnifying-glass" title={`No products match “${q}”`} action={<Button to="/request-quote">Ask us to source it</Button>}>Check the spelling or try a broader word.</Empty>} /></> : <Empty icon="magnifying-glass" title="What are you looking for?" action={<Button to="/retail">Browse all products</Button>}>Use the search box at the top of the page.</Empty>}</Layout>;
}
