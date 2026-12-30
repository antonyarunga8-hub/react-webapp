import { z } from 'zod';
import { createHash } from 'node:crypto';
import { route, paging, uuid, requirePermission } from '../core/http.js';
import { bad, notFound, forbidden, conflict } from '../core/errors.js';
import { can } from '../core/permissions.js';
import { audit, emit } from '../core/events.js';

const LIVE = `p.status='published' and ven.status='approved'`;
const CARD = `p.id, p.legacy_id, p.slug, p.name, p.emoji, p.featured, p.is_demo, p.rating_avg, p.rating_count, p.tags, p.published_at, p.weight_g, p.wholesale_enabled, p.retail_enabled, p.returnable,
  c.name category_name, c.slug category_slug, b.name brand_name, ven.name vendor_name, ven.slug vendor_slug,
  (select coalesce(url,'/api/v1/media/'||media_id) from product_images where product_id=p.id order by position limit 1) image_url,
  coalesce((select m.origin in ('illustration','generated') from product_images i left join media_assets m on m.id=i.media_id where i.product_id=p.id order by i.position limit 1),false) image_is_illustration,
  (select jsonb_build_object('id',v.id,'price_minor',v.price_minor,'compare_at_minor',v.compare_at_minor,'sku',v.sku) from variants v where v.product_id=p.id and v.active order by v.position, v.price_minor limit 1) default_variant,
  (select count(*)::int from variants v where v.product_id=p.id and v.active) variant_count,
  (select coalesce(sum(s.on_hand-s.reserved),0)::int from stock_levels s join variants v on v.id=s.variant_id where v.product_id=p.id and v.active) available`;
const FROM = `from products p join vendors ven on ven.id=p.vendor_id left join categories c on c.id=p.category_id left join brands b on b.id=p.brand_id`;

route('get', '/products', { auth: 'public', summary: 'Search, filter and sort products', query: { ...paging, q: z.string().trim().max(100).optional(), category: z.string().max(80).optional(), brand: z.string().max(80).optional(), vendor: z.string().max(80).optional(), tag: z.string().max(80).optional(), min: z.coerce.number().int().min(0).optional(), max: z.coerce.number().int().min(0).optional(), in_stock: z.enum(['true']).optional(), rating: z.coerce.number().min(1).max(5).optional(), featured: z.enum(['true']).optional(), channel: z.enum(['retail', 'wholesale']).default('retail'), ids: z.string().max(2000).optional(), sort: z.enum(['relevance', 'newest', 'price_asc', 'price_desc', 'rating']).default('relevance') } }, async ({ d, query: f, user }) => {
  const w = [LIVE], a = []; const p = v => `$${a.push(v)}`;
  if (!f.ids) w.push(f.channel === 'wholesale' ? 'p.wholesale_enabled' : 'p.retail_enabled');
  let rank = 'p.featured desc, p.published_at desc nulls last';
  if (f.q) { const q = p(f.q); w.push(`(p.search @@ websearch_to_tsquery('english',${q}) or p.search @@ websearch_to_tsquery('simple',${q}) or p.name ilike '%'||replace(replace(${q},'%','\\%'),'_','\\_')||'%' or word_similarity(${q},p.name) > 0.45 or b.name ilike ${q} or c.name ilike ${q})`); rank = `ts_rank(p.search, websearch_to_tsquery('english',${q})) + word_similarity(${q},p.name) desc`; }
  if (f.category) { const c = p(f.category); w.push(`p.category_id in (with recursive t as (select id from categories where slug=${c} union all select x.id from categories x join t on x.parent_id=t.id) select id from t)`); }
  if (f.brand) w.push(`b.slug=${p(f.brand)}`); if (f.vendor) w.push(`ven.slug=${p(f.vendor)}`); if (f.tag) w.push(`${p(f.tag)} = any(p.tags)`);
  if (f.rating) w.push(`p.rating_avg >= ${p(f.rating)}`); if (f.featured) w.push('p.featured');
  if (f.ids) w.push(`p.id = any(${p(f.ids.split(',').filter(x => uuid.safeParse(x).success))})`);
  const price = '(select min(price_minor) from variants where product_id=p.id and active)';
  if (f.min != null) w.push(`${price} >= ${p(f.min)}`); if (f.max != null) w.push(`${price} <= ${p(f.max)}`);
  if (f.in_stock) w.push('exists (select 1 from stock_levels s join variants v on v.id=s.variant_id where v.product_id=p.id and s.on_hand>s.reserved)');
  const order = { relevance: rank, newest: 'p.published_at desc nulls last', price_asc: `${price} asc`, price_desc: `${price} desc`, rating: 'p.rating_avg desc nulls last, p.rating_count desc' }[f.sort];
  const where = w.join(' and '), n = a.length;
  const items = await d.many(`select ${CARD} ${FROM} where ${where} order by ${order}, p.id limit $${n + 1} offset $${n + 2}`, [...a, f.limit, f.offset]);
  const total = (await d.one(`select count(*)::int n ${FROM} where ${where}`, a)).n;
  const facets = f.offset === 0 ? { brands: await d.many(`select b.slug, b.name, count(*)::int n ${FROM} where ${where} and b.id is not null group by 1,2 order by 3 desc limit 20`, a), categories: await d.many(`select c.slug, c.name, count(*)::int n ${FROM} where ${where} and c.id is not null group by 1,2 order by 3 desc limit 30`, a) } : undefined;
  if (f.q && f.offset === 0) await d.query(`insert into analytics_events(name,user_id,props) values ('search',$1,$2)`, [user?.id ?? null, JSON.stringify({ q: f.q.toLowerCase(), results: total })]);
  if (f.channel === 'wholesale' && user?.wholesale) for (const i of items) i.wholesale = await d.one('select wholesale_price_minor price_minor, wholesale_moq moq from variants where product_id=$1 and active and wholesale_price_minor is not null order by position limit 1', [i.id]);
  return { items, total, facets, limit: f.limit, offset: f.offset };
});
route('get', '/search/suggestions', { auth: 'public', query: { q: z.string().trim().min(1).max(60) }, summary: 'Type-ahead suggestions' }, async ({ d, query }) => {
  const like = `%${query.q.replace(/[%_\\]/g, '\\$&')}%`;
  return { products: await d.many(`select p.slug, p.name ${FROM} where ${LIVE} and p.name ilike $1 order by word_similarity($2,p.name) desc limit 6`, [like, query.q]), categories: await d.many('select slug, name from categories where active and name ilike $1 limit 4', [like]), vendors: await d.many(`select slug, name from vendors where status='approved' and name ilike $1 limit 3`, [like]), services: await d.many(`select s.slug, s.title name from services s join vendors v on v.id=s.vendor_id where s.status='published' and v.status='approved' and s.title ilike $1 limit 3`, [like]) };
});
route('get', '/products/:slug', { auth: 'public', summary: 'Product detail by slug, id or legacy id' }, async ({ d, params, user }) => {
  const key = params.slug;
  const p = await d.one(`select ${CARD}, p.description, p.specs, p.seo_title, p.seo_description, p.status, ven.status vendor_status, p.vendor_id, ven.city vendor_city ${FROM} where p.slug=$1 or p.legacy_id=$1 or p.id::text=$1`, [key]);
  if (!p) throw notFound('Product');
  if ((p.status !== 'published' || p.vendor_status !== 'approved') && !(can(user, 'catalogue.read') || user?.vendors.some(v => v.id === p.vendor_id))) throw notFound('Product');
  p.images = await d.many(`select coalesce(i.url,'/api/v1/media/'||i.media_id) url, coalesce(nullif(i.alt,''),$2) alt, coalesce(m.origin,'legacy') origin from product_images i left join media_assets m on m.id=i.media_id where i.product_id=$1 order by i.position`, [p.id, p.name]);
  p.variants = await d.many(`select v.id, v.sku, v.name, v.options, v.price_minor, v.compare_at_minor, (select coalesce(sum(on_hand-reserved),0)::int from stock_levels where variant_id=v.id) available from variants v where v.product_id=$1 and v.active order by position, price_minor`, [p.id]);
  if (user?.wholesale && p.wholesale_enabled) p.wholesale = await d.many(`select v.id variant_id, v.wholesale_price_minor price_minor, v.wholesale_moq moq, coalesce((select jsonb_agg(jsonb_build_object('min_qty',min_qty,'price_minor',price_minor) order by min_qty) from price_tiers where variant_id=v.id),'[]') tiers from variants v where v.product_id=$1 and v.active and v.wholesale_price_minor is not null`, [p.id]);
  p.reviews = await d.many(`select r.id, r.rating, r.title, r.body, r.vendor_reply, r.created_at, split_part(u.name,' ',1) author from reviews r join users u on u.id=r.user_id where r.product_id=$1 and r.status='published' order by r.created_at desc limit 20`, [p.id]);
  p.related = await d.many(`select ${CARD} ${FROM} where ${LIVE} and p.id<>$1 and c.slug=$2 order by p.rating_avg desc nulls last, p.published_at desc limit 4`, [p.id, p.category_slug]);
  return p;
});
route('get', '/categories', { auth: 'public', summary: 'Active categories with live product counts' }, async ({ d }) => ({ items: await d.many(`select c.id, c.parent_id, c.slug, c.name, c.icon, c.description, (select count(*)::int from products p join vendors ven on ven.id=p.vendor_id where p.category_id=c.id and ${LIVE}) products from categories c where active order by position, name`) }));
route('get', '/brands', { auth: 'public', summary: 'Active brands' }, async ({ d }) => ({ items: await d.many('select slug, name, description from brands where active order by name') }));
route('get', '/vendors/:slug', { auth: 'public', summary: 'Public storefront of an approved vendor' }, async ({ d, params }) => {
  const v = await d.one(`select id, slug, name, description, kind, city, region, country, logo_id, created_at from vendors where slug=$1 and status='approved'`, [params.slug]);
  if (!v) throw notFound('Seller');
  return { ...v, products: await d.many(`select ${CARD} ${FROM} where ${LIVE} and ven.id=$1 order by p.published_at desc limit 48`, [v.id]), services: await d.many(`select slug, title, pricing, price_minor, rating_avg, rating_count from services where vendor_id=$1 and status='published'`, [v.id]) };
});

// Media: stored in Postgres so files share the database's durability and backups.
const SNIFF = [['image/png', b => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))], ['image/jpeg', b => b[0] === 255 && b[1] === 216 && b[2] === 255], ['image/webp', b => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'], ['image/gif', b => /^GIF8[79]a$/.test(b.toString('latin1', 0, 6))], ['application/pdf', b => b.toString('latin1', 0, 5) === '%PDF-'], ['video/mp4', b => b.toString('latin1', 4, 8) === 'ftyp']];
export async function storeMedia(d, ctx, bytes, meta) {
  if (!Buffer.isBuffer(bytes) || !bytes.length) throw bad('Choose a file to upload.');
  const mime = SNIFF.find(([, f]) => f(bytes))?.[0]; // trust the content, not the name or header
  if (!mime) throw bad('Upload a PNG, JPEG, WebP, GIF, PDF or MP4 file.', 'unsupported_file');
  const m = await d.insert('media_assets', { file_name: (meta.name || 'file').replace(/[^\w. -]/g, '_').slice(0, 120), mime, size_bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), kind: mime.split('/')[0] === 'application' ? 'document' : mime.split('/')[0], origin: meta.origin || 'uploaded', alt: meta.alt || '', tags: meta.tags || [], licence_note: meta.licence, is_public: mime !== 'application/pdf' && meta.is_public !== false, owner_id: ctx.user?.id, vendor_id: meta.vendorId });
  await d.query('insert into media_blobs values ($1,$2)', [m.id, bytes]);
  return m;
}
route('post', '/media', { auth: 'user', raw: '8mb', query: { name: z.string().max(200).optional(), alt: z.string().max(300).optional(), origin: z.enum(['uploaded', 'photograph', 'illustration', 'generated']).optional(), licence: z.string().max(300).optional(), vendor_id: uuid.optional(), tags: z.string().max(300).optional() }, summary: 'Upload a file (raw body, 8 MB max). Type is detected from content.' }, async ctx => {
  const { d, user, body, query } = ctx;
  if (query.vendor_id) { if (!user.vendors.some(v => v.id === query.vendor_id)) throw forbidden(); } else if (user.isStaff) requirePermission(user, 'media.manage'); else throw forbidden('Only sellers and staff can upload files.');
  return storeMedia(d, ctx, body, { ...query, vendorId: query.vendor_id, tags: query.tags?.split(',').map(s => s.trim()).filter(Boolean) });
});
route('get', '/media/:id', { auth: 'public', summary: 'Serve a file' }, async ({ d, params, user, res }) => {
  const m = await d.one('select m.*, b.bytes from media_assets m join media_blobs b on b.media_id=m.id where m.id=$1', [params.id]);
  if (!m || (!m.is_public && !(user && (m.owner_id === user.id || user.vendors.some(v => v.id === m.vendor_id) || can(user, 'media.manage'))))) throw notFound('File');
  res.set({ 'content-type': m.mime, 'cache-control': m.is_public ? 'public, max-age=31536000, immutable' : 'private, no-store', 'content-security-policy': "default-src 'none'; sandbox", 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'cross-origin', ...(m.kind === 'document' && { 'content-disposition': `attachment; filename="${m.file_name}"` }) });
  res.end(m.bytes);
});

export async function moderateProduct(d, ctx, id, decision, note) {
  const p = await d.one('select p.*, v.status vendor_status, v.commission_bps from products p join vendors v on v.id=p.vendor_id where p.id=$1 for update of p', [id]);
  if (!p) throw notFound('Product');
  if (decision === 'published') {
    const { isProd } = await import('../core/config.js');
    if (p.is_demo && isProd) throw conflict('Placeholder products cannot be published in production. Replace it with a real listing.', 'demo_product');
    if (p.vendor_status !== 'approved') throw conflict('Approve the seller before publishing its products.', 'vendor_not_approved');
    if (!await d.one('select 1 from variants where product_id=$1 and active and price_minor>0', [id])) throw conflict('Add at least one active variant with a price first.', 'no_price');
  } else if (!note) throw bad('Say why, so the seller can fix it.');
  const out = await d.update('products', id, { status: decision, review_note: note ?? null, updated_at: new Date(), ...(decision === 'published' && !p.published_at && { published_at: new Date() }) });
  await audit(d, ctx, `product.${decision}`, 'product', id, { note });
  await emit(d, `product.${decision}`, { product_id: id, vendor_id: p.vendor_id });
  return out;
}
