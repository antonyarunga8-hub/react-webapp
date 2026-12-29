// Vendor onboarding, RFQs, services and bookings.
import { z } from 'zod';
import { route, uuid, paging, uniqueSlug } from '../core/http.js';
import { bad, conflict, notFound, forbidden } from '../core/errors.js';
import { audit, emit } from '../core/events.js';
import { json } from '../core/db.js';
import { can } from '../core/permissions.js';
import { getSettings } from './settings.js';
import { notify } from './messaging.js';

route('post', '/vendors/apply', { auth: 'user', body: { name: z.string().trim().min(2).max(120), kind: z.enum(['products', 'services', 'both']), contact_name: z.string().trim().min(1).max(120), contact_phone: z.string().trim().min(7).max(20), city: z.string().trim().min(1).max(100), region: z.string().max(100).optional(), country: z.string().length(2).toUpperCase(), tax_id: z.string().max(40).optional(), description: z.string().trim().min(10).max(2000) }, summary: 'Apply to sell products or services' }, async ctx => {
  const { d, user, body } = ctx;
  if (await d.one(`select 1 from vendor_members m join vendors v on v.id=m.vendor_id where m.user_id=$1 and m.role='owner' and v.status in ('pending','approved','suspended')`, [user.id])) throw conflict('You already have a seller account or application.', 'already_applied');
  const v = await d.insert('vendors', { ...body, contact_email: user.email, slug: await uniqueSlug(d, 'vendors', body.name) });
  await d.insert('vendor_members', { vendor_id: v.id, user_id: user.id });
  await audit(d, ctx, 'vendor.applied', 'vendor', v.id); await emit(d, 'vendor.applied', { vendor_id: v.id, user_id: user.id });
  return { id: v.id, name: v.name, slug: v.slug, status: v.status };
});

// ── RFQs ─────────────────────────────────────────────────────────
const vendorIds = u => u.vendors.filter(v => v.status === 'approved').map(v => v.id);
/** Who is looking: the buyer, an invited vendor (sees only its own thread and quotes), or staff. */
async function rfqAccess(d, id, user, lock = false) {
  const r = await d.one(`select * from rfqs where id::text=$1 or number=$1 ${lock ? 'for update' : ''}`, [id]);
  if (r?.user_id === user.id) return { r, side: 'buyer' };
  if (r) { const v = await d.one('select vendor_id from rfq_vendors where rfq_id=$1 and vendor_id = any($2) limit 1', [r.id, vendorIds(user)]); if (v) return { r, side: 'vendor', vendorId: v.vendor_id }; }
  if (r && can(user, 'rfqs.read')) return { r, side: 'staff' };
  throw notFound('Request');
}
route('post', '/rfqs', { auth: 'user', body: { title: z.string().trim().min(3).max(160), description: z.string().trim().min(5).max(5000), category: z.string().max(100).optional(), trade_type: z.string().max(60).default('wholesale'), qty: z.number().int().min(1).max(1e8), unit: z.string().max(30).default('units'), target_unit_minor: z.number().int().min(1).optional(), needed_by: z.string().date().optional(), city: z.string().max(100).optional(), region: z.string().max(100).optional(), postal_code: z.string().max(12).optional(), country: z.string().length(2).optional(), sample_required: z.boolean().default(false), delivery: z.enum(['full', 'installments']).default('full'), quality_requirements: z.string().max(2000).optional(), contact: z.object({ name: z.string().max(120), phone: z.string().max(20), company: z.string().max(160).optional() }) }, summary: 'Request a quotation' }, async ctx => {
  const { d, user, body } = ctx, { market } = await getSettings(['market'], d);
  const r = await d.insert('rfqs', { ...body, number: (await d.one("select next_number('RFQ') n")).n, user_id: user.id, currency: market.currency });
  await audit(d, ctx, 'rfq.created', 'rfq', r.id); await emit(d, 'rfq.created', { rfq_id: r.id, user_id: user.id, number: r.number }); return r;
});
route('get', '/rfqs', { auth: 'user', query: { ...paging, as: z.enum(['buyer', 'vendor']).default('buyer') }, summary: 'Requests you made, or were invited to quote' }, async ({ d, user, query }) => ({ items: query.as === 'buyer' ? await d.many(`select r.*, (select count(*)::int from quotations q where q.rfq_id=r.id and status='submitted') open_quotes from rfqs r where user_id=$1 order by created_at desc limit $2 offset $3`, [user.id, query.limit, query.offset])
  : await d.many(`select r.id, r.number, r.title, r.description, r.category, r.qty, r.unit, r.needed_by, r.city, r.region, r.sample_required, r.delivery, r.status, r.created_at, (r.accepted_quotation_id is not null and exists(select 1 from quotations q where q.id=r.accepted_quotation_id and q.vendor_id = any($1))) won from rfqs r where exists(select 1 from rfq_vendors v where v.rfq_id=r.id and v.vendor_id = any($1)) order by created_at desc limit $2 offset $3`, [vendorIds(user), query.limit, query.offset]) }));
route('get', '/rfqs/:id', { auth: 'user', summary: 'Request with the quotes and messages you are allowed to see' }, async ({ d, user, params }) => {
  const { r, side, vendorId } = await rfqAccess(d, params.id, user);
  const only = side === 'vendor' ? vendorId : null;
  const { contact, target_unit_minor, user_id, accepted_quotation_id, ...pub } = r;
  const won = accepted_quotation_id && await d.one('select 1 from quotations where id=$1 and vendor_id=$2', [accepted_quotation_id, only]);
  return { ...pub, side, my_vendor_id: vendorId, accepted_quotation_id: side !== 'vendor' || won ? accepted_quotation_id : null, ...(side !== 'vendor' && { target_unit_minor }), ...((side !== 'vendor' || won) && { contact }),
    quotations: await d.many('select q.*, v.name vendor_name, v.slug vendor_slug from quotations q join vendors v on v.id=q.vendor_id where q.rfq_id=$1 and ($2::uuid is null or q.vendor_id=$2) order by q.created_at desc', [r.id, only]),
    messages: await d.many('select m.id, m.vendor_id, m.sender_side, m.body, m.at, v.name vendor_name from rfq_messages m left join vendors v on v.id=m.vendor_id where m.rfq_id=$1 and ($2::uuid is null or m.vendor_id=$2) order by m.at', [r.id, only]),
    vendors: side === 'vendor' ? [] : await d.many('select v.id, v.name, v.slug from rfq_vendors rv join vendors v on v.id=rv.vendor_id where rv.rfq_id=$1', [r.id]),
    invoice: side === 'vendor' && !won ? null : await d.one('select id, number, status, total_minor, due_at, paid_at, fulfilled_at from invoices where rfq_id=$1', [r.id]) };
});
route('post', '/rfqs/:id/messages', { auth: 'user', body: { body: z.string().trim().min(1).max(4000), vendor_id: uuid.optional() }, summary: 'Message a vendor, or the buyer' }, async ({ d, user, params, body }) => {
  const { r, side, vendorId } = await rfqAccess(d, params.id, user);
  const target = side === 'vendor' ? vendorId : body.vendor_id;
  if (!target || !await d.one('select 1 from rfq_vendors where rfq_id=$1 and vendor_id=$2', [r.id, target])) throw bad('Choose which vendor to message.');
  return d.insert('rfq_messages', { rfq_id: r.id, vendor_id: target, sender_id: user.id, sender_side: side, body: body.body });
});
const terms = { unit_minor: z.number().int().min(1), qty: z.number().int().min(1), shipping_minor: z.number().int().min(0).default(0), moq: z.number().int().min(1).optional(), lead_time_days: z.number().int().min(0).max(730).optional(), shipping_terms: z.string().max(200).optional(), notes: z.string().max(2000).optional(), valid_until: z.string().date() };
route('post', '/rfqs/:id/quotations', { auth: 'user', body: { ...terms, vendor_id: uuid.optional() }, summary: 'Submit or revise a quote (vendor), or counter-offer (buyer)' }, async ctx => {
  const { d, user, params, body } = ctx, { r, side, vendorId } = await rfqAccess(d, params.id, user, true);
  if (!['open', 'quoted', 'negotiating'].includes(r.status)) throw conflict('This request is no longer open for quotes.', 'rfq_closed');
  if (side === 'staff') throw forbidden('Only the buyer and invited vendors can quote.');
  if (body.valid_until < new Date().toISOString().slice(0, 10)) throw bad('The quote must be valid until today or later.');
  const vid = side === 'vendor' ? vendorId : body.vendor_id;
  const last = vid && await d.one('select * from quotations where rfq_id=$1 and vendor_id=$2 order by revision desc limit 1', [r.id, vid]);
  if (side === 'buyer' && !last) throw bad('You can counter a quote after the vendor has sent one.');
  await d.query(`update quotations set status='superseded' where rfq_id=$1 and vendor_id=$2 and status='submitted'`, [r.id, vid]);
  const { vendor_id, ...t } = body;
  const q = await d.insert('quotations', { ...t, number: (await d.one("select next_number('QUO') n")).n, rfq_id: r.id, vendor_id: vid, revision: (last?.revision || 0) + 1, proposed_by: side, created_by: user.id });
  await d.update('rfqs', r.id, { status: side === 'buyer' || last ? 'negotiating' : r.status === 'open' ? 'quoted' : r.status, updated_at: new Date() });
  await audit(d, ctx, side === 'buyer' ? 'quotation.countered' : 'quotation.submitted', 'quotation', q.id, { unit_minor: q.unit_minor, qty: q.qty });
  if (side === 'vendor') await notify(d, r.user_id, 'rfq.quoted', { number: r.number }, { link: `/rfq/${r.id}` });
  return q;
});
route('post', '/quotations/:id/accept', { auth: 'user', summary: 'Accept the other side’s offer; issues the invoice' }, async ctx => {
  const { d, user, params } = ctx, q0 = await d.one('select * from quotations where id=$1', [uuid.parse(params.id)]);
  if (!q0) throw notFound('Quotation');
  const { r, side, vendorId } = await rfqAccess(d, q0.rfq_id, user, true);
  const q = await d.one('select * from quotations where id=$1 for update', [q0.id]);
  if (side === 'staff' || (side === 'vendor' && vendorId !== q.vendor_id)) throw notFound('Quotation');
  if (q.proposed_by === side) throw conflict('The other side must accept this offer.', 'own_offer');
  if (q.status !== 'submitted' || !['quoted', 'negotiating'].includes(r.status)) throw conflict('This offer is no longer open.', 'offer_closed');
  if (q.valid_until < new Date().toISOString().slice(0, 10)) throw conflict('This offer has expired. Ask for a new one.', 'offer_expired');
  const v = await d.one('select commission_bps from vendors where id=$1', [q.vendor_id]);
  const goods = q.unit_minor * q.qty, total = goods + q.shipping_minor;
  await d.update('quotations', q.id, { status: 'accepted' });
  await d.query(`update quotations set status='declined' where rfq_id=$1 and status='submitted'`, [r.id]);
  await d.update('rfqs', r.id, { status: 'invoiced', accepted_quotation_id: q.id, updated_at: new Date() });
  const inv = await d.insert('invoices', { number: (await d.one("select next_number('INV') n")).n, kind: 'rfq', rfq_id: r.id, vendor_id: q.vendor_id, user_id: r.user_id, currency: r.currency, lines: json([{ description: r.title, qty: q.qty, unit_minor: q.unit_minor, total_minor: goods }, ...(q.shipping_minor ? [{ description: 'Shipping', qty: 1, unit_minor: q.shipping_minor, total_minor: q.shipping_minor }] : [])]), subtotal_minor: total, total_minor: total, commission_minor: Math.round(goods * (v.commission_bps ?? 0) / 10000), terms: q.shipping_terms });
  await audit(d, ctx, 'quotation.accepted', 'quotation', q.id, { invoice: inv.number }); await emit(d, 'rfq.agreed', { rfq_id: r.id, user_id: r.user_id, number: r.number });
  return { invoice_id: inv.id, number: inv.number, total_minor: inv.total_minor };
});
route('post', '/rfqs/:id/delivered', { auth: 'user', summary: 'Vendor marks an agreed, paid order as delivered' }, async ctx => {
  const { r, side, vendorId } = await rfqAccess(ctx.d, ctx.params.id, ctx.user, true);
  const q = await ctx.d.one('select vendor_id from quotations where id=$1', [r.accepted_quotation_id]);
  if (side !== 'vendor' || q?.vendor_id !== vendorId || r.status !== 'paid') throw conflict('Only the winning vendor can do this, after payment.', 'bad_transition');
  await audit(ctx.d, ctx, 'rfq.delivered', 'rfq', r.id); return ctx.d.update('rfqs', r.id, { status: 'delivered', updated_at: new Date() });
});
route('post', '/rfqs/:id/confirm-delivery', { auth: 'user', summary: 'Buyer confirms delivery, which releases the vendor’s funds for settlement' }, async ctx => {
  const { r, side } = await rfqAccess(ctx.d, ctx.params.id, ctx.user, true);
  if (side !== 'buyer' || r.status !== 'delivered') throw conflict('You can confirm once the vendor marks this as delivered.', 'bad_transition');
  await ctx.d.query('update invoices set fulfilled_at=now() where rfq_id=$1', [r.id]);
  await audit(ctx.d, ctx, 'rfq.delivery_confirmed', 'rfq', r.id); return ctx.d.update('rfqs', r.id, { status: 'closed', updated_at: new Date() });
});
route('post', '/rfqs/:id/cancel', { auth: 'user', summary: 'Withdraw a request before agreement' }, async ctx => {
  const { r, side } = await rfqAccess(ctx.d, ctx.params.id, ctx.user, true);
  if (side !== 'buyer' || !['open', 'quoted', 'negotiating'].includes(r.status)) throw conflict('This request can no longer be cancelled.', 'bad_transition');
  await ctx.d.query(`update quotations set status='declined' where rfq_id=$1 and status='submitted'`, [r.id]); return ctx.d.update('rfqs', r.id, { status: 'cancelled', updated_at: new Date() });
});
export async function inviteVendor(d, ctx, rfqId, vendorId) {
  const r = await d.one('select * from rfqs where id=$1', [rfqId]);
  if (!['open', 'quoted', 'negotiating'].includes(r?.status)) throw conflict('This request is not open for quotes.');
  const v = await d.one(`select 1 from vendors where id=$1 and status='approved'`, [vendorId]); if (!v) throw bad('Choose an approved vendor.');
  if (await d.one('select 1 from vendor_members where vendor_id=$1 and user_id=$2', [vendorId, r.user_id])) throw conflict('The buyer owns this vendor.', 'self_dealing');
  await d.query('insert into rfq_vendors(rfq_id,vendor_id,invited_by) values ($1,$2,$3) on conflict do nothing', [rfqId, vendorId, ctx.user.id]);
  await audit(d, ctx, 'rfq.vendor_invited', 'rfq', rfqId, { vendor_id: vendorId }); return r;
}

// ── Services and bookings ────────────────────────────────────────
const SVC = `s.id, s.slug, s.title, s.description, s.category, s.pricing, s.price_minor, s.duration_min, s.city, s.image_url, s.cancel_window_hours, s.rating_avg, s.rating_count, v.name vendor_name, v.slug vendor_slug`;
route('get', '/services', { auth: 'public', query: { ...paging, q: z.string().max(100).optional(), category: z.string().max(80).optional(), city: z.string().max(80).optional() }, summary: 'Published services' }, async ({ d, query: f }) => {
  const a = [f.q ? `%${f.q.replace(/[%_\\]/g, '\\$&')}%` : null, f.category ?? null, f.city ?? null], w = `s.status='published' and v.status='approved' and ($1::text is null or s.title ilike $1 or s.description ilike $1) and ($2::text is null or s.category=$2) and ($3::text is null or s.city ilike $3)`;
  return { items: await d.many(`select ${SVC} from services s join vendors v on v.id=s.vendor_id where ${w} order by s.rating_avg desc nulls last, s.created_at desc limit $4 offset $5`, [...a, f.limit, f.offset]), total: (await d.one(`select count(*)::int n from services s join vendors v on v.id=s.vendor_id where ${w}`, a)).n };
});
route('get', '/services/:slug', { auth: 'public', summary: 'Service with hours and reviews' }, async ({ d, params }) => {
  const s = await d.one(`select ${SVC} from services s join vendors v on v.id=s.vendor_id where s.slug=$1 and s.status='published' and v.status='approved'`, [params.slug]); if (!s) throw notFound('Service');
  return { ...s, hours: await d.many('select weekday, opens, closes from service_hours where service_id=$1 order by weekday, opens', [s.id]), reviews: await d.many(`select r.rating, r.title, r.body, r.vendor_reply, r.created_at, split_part(u.name,' ',1) author from reviews r join users u on u.id=r.user_id where r.service_id=$1 and r.status='published' order by r.created_at desc limit 20`, [s.id]) };
});
const TZ = () => process.env.MARKET_TIME_ZONE || 'Asia/Kolkata';
const slots = (d, serviceId, date) => d.many(`with s as (select * from services where id=$1), x as (select ($2::date + h.opens) at time zone $3 o, ($2::date + h.closes) at time zone $3 c from service_hours h where h.service_id=$1 and h.weekday=extract(dow from $2::date))
  select t starts_at, t + make_interval(mins => s.duration_min) ends_at from x, s, generate_series(x.o, x.c - make_interval(mins => s.duration_min), make_interval(mins => s.duration_min)) t
  where t > now() + interval '1 hour' and not exists (select 1 from bookings b where b.service_id=$1 and b.status in ('requested','confirmed') and tstzrange(b.starts_at,b.ends_at) && tstzrange(t, t + make_interval(mins => s.duration_min))) order by t`, [serviceId, date, TZ()]);
route('get', '/services/:slug/slots', { auth: 'public', query: { date: z.string().date() }, summary: 'Free slots on a date' }, async ({ d, params, query }) => {
  const s = await d.one(`select s.id from services s join vendors v on v.id=s.vendor_id where s.slug=$1 and s.status='published' and v.status='approved'`, [params.slug]); if (!s) throw notFound('Service');
  return { time_zone: TZ(), items: await slots(d, s.id, query.date) };
});
route('post', '/services/:slug/book', { auth: 'user', body: { starts_at: z.string().datetime({ offset: true }), address: z.string().max(400).optional(), notes: z.string().max(1000).optional() }, summary: 'Book a free slot' }, async ctx => {
  const { d, user, params, body } = ctx;
  const s = await d.one(`select s.* from services s join vendors v on v.id=s.vendor_id where s.slug=$1 and s.status='published' and v.status='approved'`, [params.slug]); if (!s) throw notFound('Service');
  const start = new Date(body.starts_at), day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ() }).format(start);
  const slot = (await slots(d, s.id, day)).find(x => +x.starts_at === +start);
  if (!slot) throw conflict('That time is no longer free. Pick another.', 'slot_taken');
  const { market } = await getSettings(['market'], d);
  let b; try { b = await d.insert('bookings', { number: (await d.one("select next_number('BKG') n")).n, service_id: s.id, vendor_id: s.vendor_id, user_id: user.id, starts_at: slot.starts_at, ends_at: slot.ends_at, price_minor: s.pricing === 'quote' ? null : s.pricing === 'hourly' ? Math.round(s.price_minor * s.duration_min / 60) : s.price_minor, currency: market.currency, address: body.address, notes: body.notes }); }
  catch (e) { if (e.code === '23P01') throw conflict('That time is no longer free. Pick another.', 'slot_taken'); throw e; }
  await audit(d, ctx, 'booking.requested', 'booking', b.id); await emit(d, 'booking.requested', { booking_id: b.id, user_id: user.id, number: b.number }); return b;
});
const bookingSide = async (d, id, user, lock) => { const b = await d.one(`select * from bookings where id=$1 ${lock ? 'for update' : ''}`, [uuid.parse(id)]); const side = b?.user_id === user.id ? 'customer' : b && user.vendors.some(v => v.id === b.vendor_id) ? 'vendor' : b && can(user, 'bookings.manage') ? 'staff' : null; if (!side) throw notFound('Booking'); return { b, side }; };
route('get', '/bookings', { auth: 'user', query: { ...paging }, summary: 'Your bookings' }, async ({ d, user, query }) => ({ items: await d.many('select b.*, s.title service_title, s.slug service_slug, s.cancel_window_hours, v.name vendor_name from bookings b join services s on s.id=b.service_id join vendors v on v.id=b.vendor_id where b.user_id=$1 order by b.starts_at desc limit $2 offset $3', [user.id, query.limit, query.offset]) }));
route('get', '/bookings/:id', { auth: 'user', summary: 'Booking and its messages' }, async ({ d, user, params }) => { const { b, side } = await bookingSide(d, params.id, user); return { ...b, side, messages: await d.many('select m.id, m.body, m.at, (m.sender_id=$2) from_customer from booking_messages m where booking_id=$1 order by at', [b.id, b.user_id]) }; });
route('post', '/bookings/:id/messages', { auth: 'user', body: { body: z.string().trim().min(1).max(2000) }, summary: 'Message about a booking' }, async ({ d, user, params, body }) => { const { b } = await bookingSide(d, params.id, user); return d.insert('booking_messages', { booking_id: b.id, sender_id: user.id, body: body.body }); });
export async function moveBooking(d, ctx, id, to, { price_minor } = {}) {
  const { b, side } = await bookingSide(d, id, ctx.user, true);
  const ok = { confirmed: ['requested'], declined: ['requested'], completed: ['confirmed'], no_show: ['confirmed'], cancelled: ['requested', 'confirmed'] };
  if (!ok[to]?.includes(b.status) || (side === 'customer' && to !== 'cancelled')) throw conflict(`This booking is ${b.status}.`, 'bad_transition');
  if (side === 'customer') { const s = await d.one('select cancel_window_hours from services where id=$1', [b.service_id]); if (b.status === 'confirmed' && b.starts_at - Date.now() < s.cancel_window_hours * 36e5) throw conflict(`Confirmed bookings can be cancelled up to ${s.cancel_window_hours} hours before. Message the provider instead.`, 'too_late'); }
  if (to === 'confirmed' && b.price_minor == null && !price_minor) throw bad('Enter the agreed price to confirm this booking.', 'price_required');
  if (['completed', 'no_show'].includes(to) && b.starts_at > new Date()) throw conflict('This booking has not started yet.', 'not_started');
  const out = await d.update('bookings', b.id, { status: to, ...(to === 'confirmed' && b.price_minor == null && { price_minor }), ...(to === 'cancelled' && { cancelled_by: side }) });
  if (to === 'completed' && out.price_minor > 0) { const v = await d.one('select commission_bps from vendors where id=$1', [b.vendor_id]), s = await d.one('select title from services where id=$1', [b.service_id]); await d.insert('invoices', { number: (await d.one("select next_number('INV') n")).n, kind: 'booking', booking_id: b.id, vendor_id: b.vendor_id, user_id: b.user_id, currency: b.currency, lines: json([{ description: `${s.title} (${b.number})`, qty: 1, unit_minor: out.price_minor, total_minor: out.price_minor }]), subtotal_minor: out.price_minor, total_minor: out.price_minor, commission_minor: Math.round(out.price_minor * (v.commission_bps ?? 0) / 10000), fulfilled_at: new Date() }); }
  await audit(d, ctx, `booking.${to}`, 'booking', b.id, { by: side });
  if (side !== 'customer') await notify(d, b.user_id, 'booking.updated', { number: b.number, status: to.replace('_', ' ') }, { link: '/my-orders?tab=bookings' });
  return out;
}
route('post', '/bookings/:id/cancel', { auth: 'user', summary: 'Cancel your booking' }, async ctx => moveBooking(ctx.d, ctx, ctx.params.id, 'cancelled'));
route('post', '/bookings/:id/review', { auth: 'user', body: { rating: z.number().int().min(1).max(5), title: z.string().max(120).optional(), body: z.string().max(3000).default('') }, summary: 'Review a completed service' }, async ({ d, user, params, body }) => { const { b, side } = await bookingSide(d, params.id, user); if (side !== 'customer' || b.status !== 'completed') throw conflict('You can review a service after it is completed.'); return d.insert('reviews', { ...body, user_id: user.id, service_id: b.service_id, booking_id: b.id }); });
