import { db, tx } from '../core/db.js';
import { onJob, every, enqueue, emit, audit } from '../core/events.js';
import { notify, queueMessage } from './messaging.js';
import { segmentQuery } from './segments.js';
import { publishContent } from './resources-business.js';
import { socialStatus, publishSocial } from '../integrations/social.js';
import { config } from '../core/config.js';

async function contactFor(d, userId) {
  if (!userId) return null;
  const c = await d.one('select * from crm_contacts where user_id=$1', [userId]); if (c) return c;
  const u = await d.one(`select * from users where id=$1 and status<>'deleted'`, [userId]); if (!u) return null;
  return await d.one('update crm_contacts set user_id=$1, updated_at=now() where email=$2 and user_id is null returning *', [u.id, u.email]) || d.insert('crm_contacts', { name: u.name, email: u.email, phone: u.phone, user_id: u.id, source: u.acquisition_source || 'website', lifecycle: 'onboarding' });
}
const NOTIFY = new Set(['order.confirmed', 'order.shipped', 'order.delivered', 'order.cancelled', 'payment.failed', 'refund.succeeded', 'invoice.paid']);

// One event, one transaction: if any part fails, nothing is applied and the job retries.
onJob('dispatch_event', ({ eventId }) => tx(async d => {
  const e = await d.one('select * from events where id=$1', [eventId]), p = e.payload;
  const contact = await contactFor(d, p.user_id);
  if (contact) {
    if (e.name === 'order.confirmed') { const { n } = await d.one(`select count(*)::int n from orders where user_id=$1 and status<>'cancelled'`, [p.user_id]); await d.update('crm_contacts', contact.id, { lifecycle: n > 1 ? 'repeat' : 'first_purchase', updated_at: new Date() }); }
    if (e.name === 'vendor.applied') await d.update('crm_contacts', contact.id, { kind: 'vendor', vendor_id: p.vendor_id });
    if (e.name === 'business_account.verified') await d.update('crm_contacts', contact.id, { kind: 'business' });
    await d.insert('interactions', { contact_id: contact.id, kind: e.name, summary: `${e.name.replace(/[._]/g, ' ')}${p.number ? `: ${p.number}` : ''}`, detail: p, at: e.at });
  }
  if (NOTIFY.has(e.name) && p.user_id) await notify(d, p.user_id, e.name, { number: p.number }, { link: p.order_id ? `/my-orders?order=${p.order_id}` : '/my-orders' });
  for (const r of await d.many('select * from automation_rules where enabled and event=$1', [e.name])) {
    if (!r.conditions.every(c => test(p[c.field], c.op, c.value))) continue;
    const run = await d.one('insert into automation_runs(rule_id,event_id) values ($1,$2) on conflict do nothing returning id', [r.id, e.id]);
    if (run) await enqueue(d, 'run_automation', { runId: run.id }, { runAt: new Date(Date.now() + r.delay_minutes * 6e4), uniqueKey: `auto:${run.id}` });
  }
}));
const test = (a, op, b) => ({ eq: a === b, ne: a !== b, gte: a >= b, lte: a <= b })[op];

const ACTIONS = {
  async create_task(d, r, p) { const t = r.params; await d.insert('staff_tasks', { department: t.department || 'sales', title: `${t.title || r.name}${p.number ? ` (${p.number})` : ''}`, detail: JSON.stringify(p), priority: t.priority || 'normal', assignee_id: t.assignee_id, due_at: new Date(Date.now() + (t.due_hours ?? 24) * 36e5), entity: r.event, entity_id: p.lead_id || p.vendor_id || p.ticket_id || p.order_id || p.rfq_id || p.booking_id }); return 'Task created'; },
  async assign_lead(d, r, p) { const u = await d.one(`select u.id, u.name from users u join user_roles x on x.user_id=u.id where x.role=$1 and u.status='active' order by (select count(*) from leads where owner_id=u.id and status in ('new','contacted','qualified')), u.id limit 1`, [r.params.role || 'sales_agent']); if (!u) return { skip: `Nobody has the role ${r.params.role || 'sales_agent'}` }; const l = await d.one(`update leads set owner_id=$2, next_follow_up=coalesce(next_follow_up, now()+interval '1 day') where id=$1 and owner_id is null returning id`, [p.lead_id, u.id]); return l ? `Assigned to ${u.name}` : { skip: 'Lead already has an owner' }; },
  async send_notification(d, r, p) { if (!p.user_id) return { skip: 'Event has no customer' }; await d.insert('notifications', { user_id: p.user_id, title: r.params.title || r.name, body: r.params.body || '' }); return 'In-app message sent'; },
  async add_tag(d, r, p) { const c = await contactFor(d, p.user_id); if (!c) return { skip: 'No contact' }; await d.query(`update crm_contacts set tags=(select array_agg(distinct t) from unnest(tags||$2::text) t) where id=$1`, [c.id, r.params.tag]); return 'Tagged'; },
  async set_lifecycle(d, r, p) { const c = await contactFor(d, p.user_id); if (!c) return { skip: 'No contact' }; await d.update('crm_contacts', c.id, { lifecycle: r.params.lifecycle }); return 'Lifecycle set'; },
  async escalate_ticket(d, r, p) { const t = await d.one(`update tickets set status='escalated', priority=case when priority='low' then 'normal' when priority='normal' then 'high' else 'urgent' end where id=$1 and status in ('open','pending_customer') returning number`, [p.ticket_id]); return t ? `${t.number} escalated` : { skip: 'Ticket is not open' }; },
};
onJob('run_automation', async ({ runId }, job) => {
  try {
    await tx(async d => {
      const run = await d.one(`select * from automation_runs where id=$1 and status in ('queued','failed') for update`, [runId]); if (!run) return;
      const r = await d.one('select * from automation_rules where id=$1', [run.rule_id]), e = await d.one('select * from events where id=$1', [run.event_id]);
      const out = r.enabled ? await ACTIONS[r.action](d, r, e.payload) : { skip: 'Rule was switched off' };
      await d.query('update automation_runs set status=$2, result=$3, attempts=attempts+1, finished_at=now() where id=$1', [runId, out.skip ? 'skipped' : 'succeeded', out.skip || out]);
    });
  } catch (e) { await db.query(`update automation_runs set attempts=attempts+1, status=$2, result=$3 where id=$1`, [runId, job && job.attempts >= job.max_attempts ? 'failed' : 'queued', e.message]); throw e; }
});

onJob('scheduled_content', async () => {
  for (const c of await db.many(`select * from content_items where status='scheduled' and publish_at<=now()`)) await tx(async d => { const x = await d.one(`select * from content_items where id=$1 and status='scheduled' for update`, [c.id]); if (!x) return; if (x.approved_version !== x.draft_version) { await d.update('content_items', x.id, { status: 'draft' }); await audit(d, null, 'content.schedule_blocked', 'content', x.id, { reason: 'Changed after approval' }); } else await publishContent(d, null, x.id, x.approved_version); });
});
onJob('due_calendar', async () => { for (const i of await db.many(`select id from calendar_items where publishing_status='queued' and scheduled_for<=now()`)) await enqueue(db, 'publish_calendar_item', { id: i.id }, { uniqueKey: `cal:${i.id}:${Math.floor(Date.now() / 6e5)}`, maxAttempts: 1 }); });
onJob('publish_calendar_item', async ({ id }) => {
  const i = await db.one(`select * from calendar_items where id=$1 and publishing_status='queued' and approval_status='approved'`, [id]); if (!i) return;
  if (socialStatus(i.channel).state !== 'configured') {
    await tx(async d => { await d.update('calendar_items', id, { publishing_status: 'awaiting_manual', failure_reason: 'Automatic posting is not active for this channel. Post it by hand, then record the link.' }); await d.insert('staff_tasks', { department: 'marketing', title: `Post to ${i.channel}: ${i.headline}`, priority: 'high', assignee_id: i.assignee_id, due_at: new Date(), entity: 'calendar', entity_id: id }); }); return;
  }
  // Mark failed first: if the process dies mid-call we ask a person to check rather than post twice.
  await db.update('calendar_items', id, { publishing_status: 'failed', failure_reason: 'Publishing started but did not report back. Check the channel before retrying.' });
  try { const url = await publishSocial(i); await db.update('calendar_items', id, { publishing_status: 'published', published_url: url, published_at: new Date(), failure_reason: null }); } catch (e) { await db.update('calendar_items', id, { publishing_status: 'failed', failure_reason: e.message.slice(0, 500) }); }
});
onJob('send_email_campaign', async ({ id }) => tx(async d => {
  const e = await d.one(`select * from email_campaigns where id=$1 and status='sending' for update`, [id]); if (!e) return;
  let people;
  if (e.segment_id) { const s = await d.one('select rules from segments where id=$1', [e.segment_id]), q = segmentQuery(s.rules); people = (await d.many(`select x.email, (select id from subscribers where email=x.email) sub from (${q.sql}) x where x.email is not null and (select granted from consents where contact_id=x.id and channel='email' and purpose='marketing' order by at desc, id desc limit 1) and not exists (select 1 from subscribers s where s.email=x.email and s.status='unsubscribed')`, q.params)); }
  else people = await d.many(`select email, id sub from subscribers where status='subscribed'`);
  let n = 0;
  for (const p of people) {
    const sub = p.sub || (await d.insert('subscribers', { email: p.email, status: 'subscribed', source: 'crm_consent', token_hash: `crm-${id}-${p.email}`, confirmed_at: new Date() })).id;
    if (await d.one('select 1 from messages_outbox where email_campaign_id=$1 and recipient=$2', [id, p.email])) continue;
    await queueMessage(d, { channel: 'email', topic: 'marketing', recipient: p.email, subject: e.subject, body: `${e.body}\n\n--\nYou receive this because you agreed to marketing email from ApseShopping.\nUnsubscribe: ${config.publicUrl}/newsletter/unsubscribe?id=${sub}`, email_campaign_id: id }); n++;
  }
  await d.update('email_campaigns', id, { status: 'sent', recipients: n, sent_at: new Date() });
}));
onJob('sla_scan', async () => { for (const t of await db.many(`select * from tickets where status in ('open','pending_customer') and (resolution_due<now() or (first_responded_at is null and first_response_due<now()))`)) await tx(async d => { const r = await d.one(`insert into jobs(kind,unique_key,status,finished_at) values ('sla_marker',$1,'done',now()) on conflict do nothing returning id`, [`sla:${t.id}:${+t.resolution_due}`]); if (r) await emit(d, 'ticket.sla_breached', { ticket_id: t.id, number: t.number, priority: t.priority }); }); });
onJob('follow_ups', async () => { for (const l of await db.many(`select id from leads where next_follow_up<=now() and status in ('new','contacted','qualified')`)) await tx(async d => { const x = await d.one('update leads l set next_follow_up=null where id=$1 and next_follow_up<=now() returning *', [l.id]); if (x) await d.insert('staff_tasks', { department: 'sales', title: `Follow up with ${x.name}`, assignee_id: x.owner_id, due_at: new Date(), entity: 'lead', entity_id: x.id }); }); });
onJob('lifecycle_scan', async () => { for (const c of await db.many(`select c.id, c.user_id, c.lifecycle, max(o.created_at) last from crm_contacts c join orders o on o.user_id=c.user_id and o.status<>'cancelled' where c.lifecycle in ('first_purchase','repeat','at_risk') group by c.id having max(o.created_at) < now()-interval '90 days'`)) { const next = Date.now() - c.last > 180 * 864e5 ? 'lapsed' : 'at_risk'; if (next !== c.lifecycle) await tx(async d => { await d.update('crm_contacts', c.id, { lifecycle: next }); if (next === 'at_risk') await emit(d, 'contact.at_risk', { user_id: c.user_id, contact_id: c.id }); }); } });
onJob('housekeeping', async () => { await db.query(`delete from jobs where status='done' and finished_at<now()-interval '30 days'`); await db.query(`delete from sessions where expires_at<now()-interval '30 days'`); await db.query(`delete from auth_tokens where expires_at<now()-interval '7 days'`); await db.query(`delete from analytics_events where at<now()-interval '25 months'`); await db.query(`update supplier_documents set status='expired' where expires_on<current_date and status='verified'`); });
every(1, 'scheduled_content'); every(1, 'due_calendar'); every(5, 'sla_scan'); every(15, 'follow_ups'); every(1440, 'lifecycle_scan'); every(1440, 'housekeeping');

export const DEFAULT_RULES = [
  { name: 'Assign new leads', event: 'lead.created', action: 'assign_lead', params: { role: 'sales_agent' } },
  { name: 'Call strong leads', event: 'lead.created', action: 'create_task', params: { department: 'sales', title: 'Call this lead', priority: 'high', due_hours: 4 }, conditions: [{ field: 'score', op: 'gte', value: 50 }] },
  { name: 'Review seller application', event: 'vendor.applied', action: 'create_task', params: { department: 'operations', title: 'Review seller application', due_hours: 48 } },
  { name: 'Verify business account', event: 'business_account.applied', action: 'create_task', params: { department: 'sales', title: 'Verify business account', due_hours: 48 } },
  { name: 'Invite sellers to quote', event: 'rfq.created', action: 'create_task', params: { department: 'sales', title: 'Invite sellers to quote', due_hours: 24 } },
  { name: 'Approve purchase order', event: 'purchase_order.submitted', action: 'create_task', params: { department: 'procurement', title: 'Approve purchase order', due_hours: 24 } },
  { name: 'Reorder low stock', event: 'stock.low', action: 'create_task', params: { department: 'operations', title: 'Stock is at its reorder point', due_hours: 24 } },
  { name: 'Escalate overdue tickets', event: 'ticket.sla_breached', action: 'escalate_ticket', params: {} },
  { name: 'Help after a failed payment', event: 'payment.failed', action: 'create_task', params: { department: 'support', title: 'Payment failed: offer help', due_hours: 12 } },
];
