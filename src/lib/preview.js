/**
 * Read-only catalogue used only where the site is deployed without its API.
 * It is the product list this site shipped with, so visitors can still browse. Nothing here can be ordered.
 * Its star ratings are not shown: they did not come from customers.
 */
import { ALL_PRODUCTS } from '../data-products';

const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const card = p => ({
  id: p.id, legacy_id: p.id, slug: p.id, name: p.name, emoji: p.emoji, image_url: p.img || null, preview: true, tags: p.cats || [],
  category_name: p.cats?.[0], category_slug: slugify(p.cats?.[0] || 'other'), brand_name: p.brand || null, rating_avg: null, rating_count: 0, weight_g: Math.round((p.weightKg || 0) * 1000),
  default_variant: { id: p.id, sku: p.sku, price_minor: p.newPrice * 100, compare_at_minor: null }, variant_count: 1, available: 0,
});
const cats = () => { const n = {}; ALL_PRODUCTS.forEach(p => (p.cats || []).forEach(c => { n[c] = (n[c] || 0) + 1; })); return Object.entries(n).map(([name, count]) => ({ id: slugify(name), slug: slugify(name), name, products: count, n: count })); };

export function preview(path) {
  const [p, q] = path.split('?'), f = new URLSearchParams(q);
  if (p === '/categories') return { items: cats() };
  if (p === '/products') {
    const term = (f.get('q') || '').toLowerCase();
    let items = ALL_PRODUCTS.map(card).filter(x => (!term || `${x.name} ${x.brand_name} ${x.tags.join(' ')}`.toLowerCase().includes(term)) && (!f.get('category') || x.tags.some(t => slugify(t) === f.get('category'))) && (!f.get('min') || x.default_variant.price_minor >= +f.get('min')) && (!f.get('max') || x.default_variant.price_minor <= +f.get('max')));
    if (f.get('sort') === 'price_asc') items.sort((a, b) => a.default_variant.price_minor - b.default_variant.price_minor);
    if (f.get('sort') === 'price_desc') items.sort((a, b) => b.default_variant.price_minor - a.default_variant.price_minor);
    const total = items.length, limit = +f.get('limit') || 24, offset = +f.get('offset') || 0;
    items = items.slice(offset, offset + limit);
    return { items, total, limit, offset, facets: { brands: [], categories: cats() } };
  }
  const m = /^\/products\/([^/]+)$/.exec(p), x = m && ALL_PRODUCTS.find(y => y.id === decodeURIComponent(m[1]));
  if (x) { const c = card(x); return { ...c, description: x.desc, specs: x.specs || [], images: x.img ? [{ url: x.img, alt: x.name, origin: 'legacy' }] : [], variants: [{ ...c.default_variant, name: 'Standard', options: {}, available: 0 }], reviews: [], related: ALL_PRODUCTS.filter(y => y.id !== x.id && y.cats?.[0] === x.cats?.[0]).slice(0, 4).map(card) }; }
  return null;
}
