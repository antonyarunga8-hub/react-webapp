import express from 'express';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { config, isProd, isTest } from './core/config.js';
import { db, tx, pool } from './core/db.js';
import { router, errorHandler, route } from './core/http.js';
import { notFound } from './core/errors.js';
import { syncRoles } from './core/permissions.js';
import { log } from './core/log.js';
import { getSettings } from './modules/settings.js'; import './modules/messaging.js'; import { seedTemplates } from './modules/messaging.js';
import './modules/auth.js'; import './modules/catalogue.js'; import './modules/payments.js'; import './modules/shop.js'; import './modules/trade.js'; import './modules/engage.js';
import './modules/resources-commerce.js'; import './modules/resources-business.js'; import { DEFAULT_RULES } from './modules/automation.js'; import './modules/analytics.js';
import { socialStatus } from './integrations/social.js';

/** Idempotent start-up data: roles, message templates, default rules and channel rows. No customers, products or sales. */
export async function bootstrap() {
  await tx(async d => {
    await d.query('select pg_advisory_xact_lock(727275)');
    await syncRoles(d); await seedTemplates(d);
    if (!await d.one(`select 1 from platform_settings where key='bootstrap'`)) {
      for (const r of DEFAULT_RULES) await d.insert('automation_rules', { ...r, params: r.params, conditions: r.conditions ? JSON.stringify(r.conditions) : undefined, enabled: true });
      await d.query(`insert into platform_settings(key,value) values ('bootstrap','{"done":true}')`);
    }
    for (const c of ['instagram', 'facebook', 'tiktok', 'youtube', 'linkedin', 'x', 'whatsapp', 'email', 'website', 'blog']) await d.query('insert into social_accounts(channel,note) values ($1,$2) on conflict do nothing', [c, socialStatus(c).needs]);
  });
}

const started = Date.now();
route('get', '/admin/system', { auth: 'system.read', summary: 'Health of the database, queue, messaging and backups' }, async ({ d }) => ({
  uptime_seconds: Math.round((Date.now() - started) / 1000), node: process.version, database: (await d.one('select version() v')).v.split(' ').slice(0, 2).join(' '), database_size_bytes: (await d.one('select pg_database_size(current_database())::bigint n')).n, pool: { total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount }, migrations: await d.many('select name, applied_at from schema_migrations order by name'),
  jobs: await d.many('select status, count(*)::int n from jobs group by 1'), oldest_due_job_seconds: (await d.one(`select extract(epoch from now()-min(run_at))::int s from jobs where status='queued' and run_at<now()`)).s, messages: await d.many(`select status, count(*)::int n from messages_outbox group by 1`), last_backup: await d.one(`select at, ok, detail from backup_runs where kind='backup' order by id desc limit 1`), last_restore_test: await d.one(`select at, ok, detail from backup_runs where kind='restore_test' order by id desc limit 1`), security: { locked_accounts: (await d.one('select count(*)::int n from users where locked_until>now()')).n, lockouts_7d: (await d.one(`select count(*)::int n from audit_logs where action='security.account_locked' and at>now()-interval '7 days'`)).n, staff_without_mfa: (await d.one(`select count(distinct u.id)::int n from users u join user_roles r on r.user_id=u.id join roles x on x.key=r.role where x.is_staff and not u.mfa_enabled and u.status='active'`)).n, staff_mfa_required: config.requireStaffMfa },
}));

export function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy); app.disable('x-powered-by'); app.set('query parser', 'simple');
  app.use((req, res, next) => { req.id = req.get('x-request-id')?.slice(0, 64) || randomUUID(); res.set('x-request-id', req.id); const t = process.hrtime.bigint(); res.on('finish', () => log.info({ requestId: req.id, method: req.method, path: req.path, status: res.statusCode, ms: Number(process.hrtime.bigint() - t) / 1e6 }, 'request')); next(); });
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:', 'https:'], frameSrc: ['https://www.google.com', 'https://maps.google.com'], connectSrc: ["'self'"], fontSrc: ["'self'", 'data:'], objectSrc: ["'none'"], upgradeInsecureRequests: isProd ? [] : null } }, crossOriginEmbedderPolicy: false }));
  app.use((req, res, next) => { const o = req.get('origin'); res.vary('Origin'); if (o && config.webOrigins.includes(o)) { res.set({ 'access-control-allow-origin': o, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, x-apse-client, idempotency-key, authorization', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE' }); if (req.method === 'OPTIONS') return res.status(204).end(); } next(); });
  app.get('/healthz', (req, res) => res.json({ ok: true }));
  app.get('/readyz', async (req, res) => { try { await db.one('select 1'); res.json({ ok: true }); } catch { res.status(503).json({ ok: false }); } });
  app.use('/api/v1', router);
  app.use('/api', (req, res, next) => next(notFound('Endpoint')));
  // Lets links to the site open the installed apps. Served only once the owner's app identities are set.
  const wellKnown = (path, ready, body) => app.get(`/.well-known/${path}`, (req, res, next) => ready() ? res.type('json').send(JSON.stringify(body())) : next(notFound('File')));
  wellKnown('apple-app-site-association', () => process.env.APPLE_APP_ID, () => ({ applinks: { details: [{ appIDs: [process.env.APPLE_APP_ID], components: ['/product-info/*', '/category/*', '/my-orders', '/payment/return/*'].map(p => ({ '/': p })) }] } }));
  wellKnown('assetlinks.json', () => process.env.ANDROID_APP_ID && process.env.ANDROID_CERT_SHA256, () => [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: process.env.ANDROID_APP_ID, sha256_cert_fingerprints: process.env.ANDROID_CERT_SHA256.split(',').map(s => s.trim()) } }]);
  const build = fileURLToPath(new URL('../../build/', import.meta.url));
  if (!isTest && existsSync(`${build}index.html`)) {
    app.get('/sitemap.xml', (req, res) => { req.url = '/sitemap.xml'; router(req, res, errorHandler); });
    app.get('/robots.txt', (req, res) => res.type('text').send(`User-agent: *\nDisallow: /admin\nDisallow: /seller\nDisallow: /checkout\nDisallow: /my-orders\nSitemap: ${config.publicUrl}/sitemap.xml\n`));
    app.use(express.static(build, { index: false, setHeaders: (res, p) => { if (p.includes('/static/')) res.set('cache-control', 'public, max-age=31536000, immutable'); } }));
    app.get(/.*/, async (req, res) => res.type('html').set('cache-control', 'no-cache').send(await withMeta(await readFile(`${build}index.html`, 'utf8'), req.path)));
  }
  app.use(errorHandler);
  return app;
}
const abs = u => (u.startsWith('/') ? config.publicUrl + u : u);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** Fills title, description, canonical and Open Graph tags on the server so link previews and crawlers see them. */
export async function withMeta(html, path) {
  let t, desc, img, data; const m = /^\/(product-info|category|store|services|blog|p)\/([\w-]+)$/.exec(path);
  try {
    if (m?.[1] === 'product-info') { const p = await db.one(`select p.*, (select coalesce(url,'/api/v1/media/'||media_id) from product_images where product_id=p.id order by position limit 1) img from products p join vendors ven on ven.id=p.vendor_id and ven.status='approved' where (p.slug=$1 or p.legacy_id=$1) and p.status='published'`, [m[2]]);
      if (p) {
        [t, desc, img] = [p.seo_title || p.name, p.seo_description || p.description, p.img];
        const v = await db.one(`select v.sku, v.price_minor, coalesce((select sum(on_hand-reserved) from stock_levels where variant_id=v.id),0)::int stock from variants v where v.product_id=$1 and v.active order by v.price_minor limit 1`, [p.id]), { market } = await getSettings(['market']);
        // Only what the page itself shows. Ratings are left out rather than guessed.
        data = { '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description || undefined, image: img ? abs(img) : undefined, sku: v?.sku, ...(v && { offers: { '@type': 'Offer', url: config.publicUrl + path, priceCurrency: market.currency, price: (v.price_minor / 10 ** new Intl.NumberFormat('en', { style: 'currency', currency: market.currency }).resolvedOptions().maximumFractionDigits).toString(), availability: `https://schema.org/${v.stock > 0 ? 'InStock' : 'OutOfStock'}` } }) };
      } }
    if (m?.[1] === 'category') { const c = await db.one('select * from categories where slug=$1 and active', [m[2]]); if (c) [t, desc] = [c.name, c.description]; }
    if (m?.[1] === 'store') { const v = await db.one(`select * from vendors where slug=$1 and status='approved'`, [m[2]]); if (v) [t, desc] = [v.name, v.description]; }
    if (m?.[1] === 'services') { const s = await db.one(`select * from services where slug=$1 and status='published'`, [m[2]]); if (s) [t, desc] = [s.title, s.description]; }
    if (['blog', 'p'].includes(m?.[1])) { const c = await db.one(`select v.* from content_items i join content_versions v on v.content_id=i.id and v.version=i.live_version where i.slug=$1 and i.status<>'archived'`, [m[2]]); if (c) [t, desc, img] = [c.seo_title || c.title, c.seo_description || c.body.replace(/[#*_[\]]/g, ''), c.social_image_id && `/api/v1/media/${c.social_image_id}`]; }
  } catch (e) { log.warn({ err: e.message, path }, 'meta lookup failed'); }
  const url = config.publicUrl + path, title = t ? `${t} | ApseShopping` : null;
  if (title) html = html.replace(/<title>.*?<\/title>/, () => `<title>${esc(title)}</title>`).replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${esc((desc || '').slice(0, 170))}"/>`);
  return html.replace('</head>', () => `<link rel="canonical" href="${esc(url)}"/><meta property="og:url" content="${esc(url)}"/><meta property="og:site_name" content="ApseShopping"/>${title ? `<meta property="og:title" content="${esc(title)}"/><meta property="og:description" content="${esc((desc || '').slice(0, 200))}"/>` : ''}${img ? `<meta property="og:image" content="${esc(abs(img))}"/><meta name="twitter:card" content="summary_large_image"/>` : ''}${data ? `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>` : ''}</head>`);
}
