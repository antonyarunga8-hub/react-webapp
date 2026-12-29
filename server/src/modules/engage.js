// Support, public content, newsletter, enquiries, first-party analytics capture, SEO endpoints.
import { z } from 'zod';
import { db } from '../core/db.js';
import { config } from '../core/config.js';
import { route, router, uuid, paging } from '../core/http.js';
import { bad, conflict, notFound } from '../core/errors.js';
import { audit, emit } from '../core/events.js';
import { newToken, sha256 } from '../core/crypto.js';
import { limiter } from './auth.js';
import { queueMessage, DEFAULT_TEMPLATES } from './messaging.js';

const formLimit = limiter(15), beaconLimit = limiter(600);
route('post', '/tickets', { auth: 'user', limiter: formLimit, body: { subject: z.string().trim().min(3).max(160), body: z.string().trim().min(5).max(5000), category: z.enum(['general', 'order', 'payment', 'return', 'account', 'seller', 'service']).default('general'), order_id: uuid.optional() }, summary: 'Open a support request' }, async ctx => {
  const { d, user, body } = ctx;
  if (body.order_id && !await d.one('select 1 from orders where id=$1 and user_id=$2', [body.order_id, user.id])) throw notFound('Order');
  const priority = body.category === 'payment' ? 'high' : 'normal', sla = await d.one('select * from sla_policies where priority=$1', [priority]);
  const t = await d.insert('tickets', { number: (await d.one("select next_number('TKT') n")).n, user_id: user.id, subject: body.subject, category: body.category, order_id: body.order_id, priority, first_response_due: new Date(Date.now() + sla.first_response_minutes * 6e4), resolution_due: new Date(Date.now() + sla.resolution_minutes * 6e4) });
  await d.insert('ticket_messages', { ticket_id: t.id, sender_id: user.id, from_staff: false, body: body.body });
  await audit(d, ctx, 'ticket.opened', 'ticket', t.id); await emit(d, 'ticket.opened', { ticket_id: t.id, user_id: user.id, number: t.number }); return { id: t.id, number: t.number, status: t.status };
});
route('get', '/tickets', { auth: 'user', query: { ...paging }, summary: 'Your support requests' }, async ({ d, user, query }) => ({ items: await d.many('select id, number, subject, category, status, created_at, updated_at, csat from tickets where user_id=$1 order by updated_at desc limit $2 offset $3', [user.id, query.limit, query.offset]) }));
const mine = async (d, id, user) => { const t = await d.one('select * from tickets where id=$1 and user_id=$2', [uuid.parse(id), user.id]); if (!t) throw notFound('Support request'); return t; };
route('get', '/tickets/:id', { auth: 'user', summary: 'Your request and its replies. Internal notes are never included.' }, async ({ d, user, params }) => { const t = await mine(d, params.id, user); return { id: t.id, number: t.number, subject: t.subject, category: t.category, status: t.status, csat: t.csat, created_at: t.created_at, messages: await d.many('select id, from_staff, body, at from ticket_messages where ticket_id=$1 and not internal order by at', [t.id]) }; });
route('post', '/tickets/:id/messages', { auth: 'user', body: { body: z.string().trim().min(1).max(5000) }, summary: 'Reply; reopens a resolved request' }, async ({ d, user, params, body }) => { const t = await mine(d, params.id, user); if (t.status === 'closed') throw conflict('This request is closed. Open a new one.', 'closed'); await d.insert('ticket_messages', { ticket_id: t.id, sender_id: user.id, from_staff: false, body: body.body }); await d.query(`update tickets set status=case when status='escalated' then status else 'open' end, resolved_at=null, updated_at=now() where id=$1`, [t.id]); });
route('post', '/tickets/:id/feedback', { auth: 'user', body: { rating: z.number().int().min(1).max(5), comment: z.string().max(1000).optional() }, summary: 'Rate a resolved request' }, async ({ d, user, params, body }) => { const t = await mine(d, params.id, user); if (!['resolved', 'closed'].includes(t.status)) throw conflict('You can rate this once it is resolved.'); await d.update('tickets', t.id, { csat: body.rating, csat_comment: body.comment }); });

/** Explainable lead scoring: each reason carries its own points, stored with the lead. */
export function scoreLead(l) {
  const r = []; const add = (points, reason) => r.push({ points, reason });
  if (l.company) add(20, 'Named a company'); if (l.phone) add(10, 'Left a phone number'); if (l.email) add(10, 'Left an email address');
  const q = Number(l.detail?.qty); if (q >= 1000) add(30, 'Quantity of 1,000 or more'); else if (q >= 100) add(20, 'Quantity of 100 or more');
  if ((l.message || '').length > 80) add(10, 'Described the requirement in detail'); if (['wholesale', 'import_export'].includes(l.source)) add(15, 'Came from a trade enquiry form');
  return { score: Math.min(100, r.reduce((a, x) => a + x.points, 0)), score_reasons: r };
}
route('post', '/enquiries', { auth: 'public', limiter: formLimit, body: { source: z.enum(['contact', 'wholesale', 'import_export', 'trade_in', 'service']), name: z.string().trim().min(1).max(120), email: z.string().trim().toLowerCase().email().optional(), phone: z.string().trim().max(20).optional(), company: z.string().max(160).optional(), interest: z.string().max(160).optional(), message: z.string().max(4000).optional(), detail: z.record(z.string().max(60), z.union([z.string().max(300), z.number(), z.boolean()])).default({}), website: z.string().max(0).optional() }, summary: 'Contact, wholesale, trade and trade-in forms. Creates a CRM lead.' }, async ({ d, body, user }) => {
  if (!body.email && !body.phone) throw bad('Leave an email address or phone number so we can reply.', 'validation_failed');
  const { website, ...l } = body, { json } = await import('../core/db.js'), s = scoreLead(l);
  const lead = await d.insert('leads', { ...l, score: s.score, score_reasons: json(s.score_reasons), contact_id: user ? (await d.one('select id from crm_contacts where user_id=$1', [user.id]))?.id : undefined });
  await emit(d, 'lead.created', { lead_id: lead.id, source: lead.source, score: lead.score }); return { reference: lead.id.slice(0, 8).toUpperCase() };
});

route('post', '/newsletter', { auth: 'public', limiter: formLimit, body: { email: z.string().trim().toLowerCase().email(), source: z.string().max(60).default('footer') }, summary: 'Start a double opt-in subscription' }, async ({ d, body }) => {
  const token = newToken(), s = await d.one('select * from subscribers where email=$1', [body.email]);
  if (s?.status !== 'subscribed') {
    await d.query(`insert into subscribers(email,source,token_hash) values ($1,$2,$3) on conflict (email) do update set token_hash=excluded.token_hash, status='pending'`, [body.email, body.source, sha256(token)]);
    const [subject, text] = DEFAULT_TEMPLATES.confirm_subscription;
    await queueMessage(d, { channel: 'email', recipient: body.email, subject, body: text.replace('{{link}}', `${config.publicUrl}/newsletter/confirm?token=${token}`), template_key: 'confirm_subscription' });
  }
  return { message: 'Check your inbox for a confirmation link.' };
});
route('post', '/newsletter/confirm', { auth: 'public', limiter: formLimit, body: { token: z.string().max(100) }, summary: 'Confirm a subscription' }, async ({ d, body }) => { const s = await d.one(`update subscribers set status='subscribed', confirmed_at=now() where token_hash=$1 and status='pending' returning id`, [sha256(body.token)]); if (!s) throw bad('This link has expired or was already used.', 'bad_token'); });
route('post', '/newsletter/unsubscribe', { auth: 'public', body: { id: uuid }, summary: 'Unsubscribe from marketing email' }, async ({ d, body }) => { await d.query(`update subscribers set status='unsubscribed', unsubscribed_at=now() where id=$1`, [body.id]); });

const LIVE = `i.live_version is not null and i.status <> 'archived' and (i.unpublish_at is null or i.unpublish_at > now())`;
const CT = `i.id, i.type, i.slug, i.published_at, i.position, v.title, v.data, v.seo_title, v.seo_description, v.social_image_id`;
route('get', '/content', { auth: 'public', query: { type: z.string().max(200), ...paging }, summary: 'Published content by type (comma-separated)' }, async ({ d, query }) => ({ items: await d.many(`select ${CT}, left(v.body, 280) excerpt, case when i.type in ('faq','announcement','banner','navigation') then v.body end body from content_items i join content_versions v on v.content_id=i.id and v.version=i.live_version where ${LIVE} and i.type = any($1) order by i.position, i.published_at desc limit $2 offset $3`, [query.type.split(','), query.limit, query.offset]) }));
route('get', '/content/:type/:slug', { auth: 'public', summary: 'One published page' }, async ({ d, params }) => { const c = await d.one(`select ${CT}, v.body from content_items i join content_versions v on v.content_id=i.id and v.version=i.live_version where ${LIVE} and i.type=$1 and i.slug=$2`, [params.type, params.slug]); if (!c) throw notFound('Page'); return c; });

route('post', '/events', { auth: 'public', limiter: beaconLimit, tx: false, body: { name: z.enum(['page_view', 'product_view', 'add_to_cart', 'checkout_started', 'purchase']), visitor: z.string().max(40).optional(), platform: z.enum(['web', 'android', 'ios']).default('web'), path: z.string().max(300).optional(), props: z.record(z.string().max(60), z.union([z.string().max(200), z.number()])).default({}), utm: z.object({ source: z.string().max(100).optional(), medium: z.string().max(100).optional(), campaign: z.string().max(100).optional() }).default({}) }, summary: 'First-party analytics event (sent only after the visitor allows analytics)' }, async ({ body, user }) => { await db.insert('analytics_events', { name: body.name, visitor: body.visitor, user_id: user?.id, platform: body.platform, path: body.path, props: body.props, utm_source: body.utm.source, utm_medium: body.utm.medium, utm_campaign: body.utm.campaign }); });

const xml = s => String(s).replace(/[<>&'"]/g, c => `&#${c.charCodeAt(0)};`);
router.get('/sitemap.xml', async (req, res) => {
  const rows = [...['', 'retail', 'wholesale', 'services', 'import-export', 'request-quote', 'about-us', 'contact-us', 'help', 'blog'].map(p => ({ loc: `/${p}` })), ...await db.many(`select '/category/'||slug loc from categories where active`), ...await db.many(`select '/product-info/'||p.slug loc, p.updated_at from products p join vendors v on v.id=p.vendor_id where p.status='published' and v.status='approved' order by p.updated_at desc limit 40000`), ...await db.many(`select '/services/'||slug loc from services where status='published'`), ...await db.many(`select '/store/'||slug loc from vendors where status='approved'`), ...await db.many(`select case when type in ('post','guide') then '/blog/' else '/p/' end||slug loc, published_at updated_at from content_items i where ${LIVE} and type in ('post','guide','page','landing','campaign_page')`)];
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows.map(r => `<url><loc>${xml(config.publicUrl + r.loc)}</loc>${r.updated_at ? `<lastmod>${r.updated_at.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`).join('')}</urlset>`);
});
