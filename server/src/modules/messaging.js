import nodemailer from 'nodemailer';
import { createSign } from 'node:crypto';
import { z } from 'zod';
import { db } from '../core/db.js';
import { config } from '../core/config.js';
import { enqueue, onJob, PermanentError } from '../core/events.js';
import { route, paging, uuid } from '../core/http.js';
import { notFound } from '../core/errors.js';

const env = process.env;
let smtp, fcm = { token: null, exp: 0 };
const ok = async (r, what) => { const j = await r.json().catch(() => ({})); if (!r.ok) { const m = `${what} ${r.status}: ${JSON.stringify(j).slice(0, 300)}`; throw r.status < 500 && r.status !== 429 ? new PermanentError(m) : new Error(m); } return j; };
const post = (url, headers, body) => fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(15000) });

export const channels = {
  email: { label: 'Email (SMTP)', vars: ['SMTP_URL', 'EMAIL_FROM'], async send(m) { smtp ??= nodemailer.createTransport(env.SMTP_URL); const i = await smtp.sendMail({ from: env.EMAIL_FROM, to: m.recipient, subject: m.subject, text: m.body }); return i.messageId; } },
  sms: { label: 'SMS (Twilio)', vars: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM'], async send(m) { return (await ok(await post(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, { authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64')}` }, new URLSearchParams({ To: m.recipient, From: env.TWILIO_FROM, Body: m.body })), 'Twilio')).sid; } },
  // Business-initiated WhatsApp messages must use a template Meta has approved; ours takes one body parameter.
  whatsapp: { label: 'WhatsApp Business (Meta Cloud API)', vars: ['WHATSAPP_PHONE_ID', 'WHATSAPP_TOKEN', 'WHATSAPP_TEMPLATE', 'WHATSAPP_TEMPLATE_LANG'], async send(m) { return (await ok(await post(`https://graph.facebook.com/${env.WHATSAPP_API_VERSION || 'v21.0'}/${env.WHATSAPP_PHONE_ID}/messages`, { authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'content-type': 'application/json' }, JSON.stringify({ messaging_product: 'whatsapp', to: m.recipient, type: 'template', template: { name: env.WHATSAPP_TEMPLATE, language: { code: env.WHATSAPP_TEMPLATE_LANG }, components: [{ type: 'body', parameters: [{ type: 'text', text: m.body.replace(/\s+/g, ' ') }] }] } })), 'WhatsApp')).messages?.[0]?.id; } },
  push: { label: 'Mobile push (Firebase Cloud Messaging)', vars: ['FCM_PROJECT_ID', 'FCM_CLIENT_EMAIL', 'FCM_PRIVATE_KEY'], async send(m) {
    if (fcm.exp < Date.now()) {
      const iat = Math.floor(Date.now() / 1000), b = o => Buffer.from(JSON.stringify(o)).toString('base64url');
      const head = `${b({ alg: 'RS256', typ: 'JWT' })}.${b({ iss: env.FCM_CLIENT_EMAIL, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 })}`;
      const sig = createSign('RSA-SHA256').update(head).sign(env.FCM_PRIVATE_KEY.replace(/\\n/g, '\n'), 'base64url');
      const t = await ok(await post('https://oauth2.googleapis.com/token', {}, new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${sig}` })), 'FCM auth');
      fcm = { token: t.access_token, exp: Date.now() + (t.expires_in - 60) * 1000 };
    }
    return (await ok(await post(`https://fcm.googleapis.com/v1/projects/${env.FCM_PROJECT_ID}/messages:send`, { authorization: `Bearer ${fcm.token}`, 'content-type': 'application/json' }, JSON.stringify({ message: { token: m.recipient, notification: { title: m.subject, body: m.body }, ...(m.link && { data: { link: m.link } }) } })), 'FCM')).name;
  } },
};
export const channelStatus = k => { const missing = channels[k].vars.filter(v => !env[v]); return { state: missing.length ? 'awaiting_configuration' : 'configured', missing }; };

export const DEFAULT_TEMPLATES = {
  verify_email: ['Confirm your email address', 'Hello {{name}},\n\nConfirm your email address for ApseShopping:\n{{link}}\n\nThe link works for 24 hours. If you did not create an account, ignore this message.'],
  reset_password: ['Reset your password', 'Hello {{name}},\n\nSet a new ApseShopping password here:\n{{link}}\n\nThe link works for 1 hour. If you did not ask for this, your password has not changed.'],
  'order.confirmed': ['Order {{number}} confirmed', 'Hello {{name}}, your order {{number}} is confirmed. We will tell you when each seller ships.'],
  'order.shipped': ['{{number}} has shipped', 'Hello {{name}}, parcel {{number}} is on its way.'],
  'order.delivered': ['{{number}} was delivered', 'Hello {{name}}, parcel {{number}} was marked as delivered. If something is wrong, request a return from your orders.'],
  'order.cancelled': ['Order {{number}} was cancelled', 'Hello {{name}}, order {{number}} was cancelled. Any payment you made will be refunded.'],
  'payment.failed': ['Payment for {{number}} did not go through', 'Hello {{name}}, the payment for order {{number}} failed. You can try again from your orders while the items are held.'],
  'invoice.paid': ['Payment received for {{number}}', 'Hello {{name}}, we received your payment for invoice {{number}}.'],
  'refund.succeeded': ['Refund {{number}} completed', 'Hello {{name}}, refund {{number}} has been sent to your original payment method.'],
  'return.approved': ['Return {{number}} approved', 'Hello {{name}}, your return {{number}} is approved. Check the order for what to do next.'],
  'return.rejected': ['Return {{number}} was not approved', 'Hello {{name}}, we could not approve return {{number}}. The reason is shown in your order.'],
  'ticket.replied': ['We replied to {{number}}', 'Hello {{name}}, there is a new reply on support request {{number}}.'],
  'rfq.quoted': ['New quotation for {{number}}', 'Hello {{name}}, a seller has sent a quotation for {{number}}.'],
  'booking.updated': ['Booking {{number}}: {{status}}', 'Hello {{name}}, booking {{number}} is now {{status}}.'],
  'vendor.reviewed': ['Your seller application: {{status}}', 'Hello {{name}}, your seller application is now {{status}}.'],
  confirm_subscription: ['Confirm your subscription', 'Confirm that you want marketing email from ApseShopping:\n{{link}}\n\nIf you did not ask for this, ignore this message.'],
};
export async function seedTemplates(d) { for (const [key, [subject, body]] of Object.entries(DEFAULT_TEMPLATES)) await d.query(`insert into notification_templates(key,channel,subject,body) values ($1,'email',$2,$3) on conflict do nothing`, [key, subject, body]); }
const fill = (s, v) => (s || '').replace(/{{(\w+)}}/g, (_, k) => v[k] ?? '');

export async function queueMessage(d, m) {
  const row = await d.insert('messages_outbox', m);
  await enqueue(d, 'deliver_message', { id: row.id }, { uniqueKey: `msg:${row.id}` });
  return row;
}
/** Sends a templated transactional notice: always in-app, plus email/SMS/WhatsApp/push where the person allows it. */
export async function notify(d, userId, key, vars = {}, { link = null, emailOnly = false } = {}) {
  const u = await d.one(`select * from users where id=$1 and status='active'`, [userId]);
  if (!u) return;
  const t = await d.one(`select * from notification_templates where key=$1 and channel='email'`, [key]) || { subject: DEFAULT_TEMPLATES[key][0], body: DEFAULT_TEMPLATES[key][1] };
  const v = { name: u.name, ...vars }, subject = fill(t.subject, v), body = fill(t.body, v);
  if (!emailOnly) await d.insert('notifications', { user_id: u.id, title: subject, body, link });
  const pref = Object.fromEntries((await d.many(`select channel, enabled from notification_preferences where user_id=$1 and topic='transactional'`, [u.id])).map(p => [p.channel, p.enabled]));
  if (emailOnly || pref.email !== false) await queueMessage(d, { user_id: u.id, channel: 'email', recipient: u.email, subject, body, template_key: key });
  if (emailOnly) return;
  if (u.phone) for (const c of ['sms', 'whatsapp']) if (pref[c]) await queueMessage(d, { user_id: u.id, channel: c, recipient: u.phone, subject, body, template_key: key });
  if (pref.push !== false) for (const t of await d.many('select t.token from device_tokens t join sessions s on s.id=t.session_id where t.user_id=$1 and s.user_id=$1 and s.revoked_at is null and s.expires_at>now()', [u.id])) await queueMessage(d, { user_id: u.id, channel: 'push', recipient: t.token, link, subject, body, template_key: key });
}

onJob('deliver_message', async ({ id }, job) => {
  const m = await db.one('select * from messages_outbox where id=$1', [id]);
  if (!m || m.status === 'sent' || m.status === 'suppressed') return;
  if (channelStatus(m.channel).missing.length) { await db.query(`update messages_outbox set status='awaiting_configuration' where id=$1`, [id]); return; }
  try {
    const ref = await channels[m.channel].send(m);
    await db.query(`update messages_outbox set status='sent', provider_ref=$2, sent_at=now(), attempts=attempts+1, last_error=null where id=$1`, [id, ref]);
  } catch (e) {
    const dead = e instanceof PermanentError || (job && job.attempts >= job.max_attempts);
    await db.query(`update messages_outbox set status=$3, attempts=attempts+1, last_error=$2 where id=$1`, [id, e.message.slice(0, 500), dead ? 'failed' : 'queued']);
    throw e;
  }
});

route('get', '/me/notifications', { auth: 'user', query: { ...paging }, summary: 'In-app notifications' }, async ({ d, user, query }) => ({ unread: (await d.one('select count(*)::int n from notifications where user_id=$1 and read_at is null', [user.id])).n, items: await d.many('select * from notifications where user_id=$1 order by created_at desc limit $2 offset $3', [user.id, query.limit, query.offset]) }));
route('post', '/me/notifications/read', { auth: 'user', body: { id: uuid.optional() }, summary: 'Mark one or all notifications read' }, async ({ d, user, body }) => { await d.query('update notifications set read_at=now() where user_id=$1 and read_at is null and ($2::uuid is null or id=$2)', [user.id, body.id ?? null]); });
route('get', '/me/notification-preferences', { auth: 'user', summary: 'Channel preferences' }, async ({ d, user }) => {
  const rows = await d.many('select channel, topic, enabled from notification_preferences where user_id=$1', [user.id]);
  const get = (c, t, def) => rows.find(r => r.channel === c && r.topic === t)?.enabled ?? def;
  return { transactional: { email: get('email', 'transactional', true), sms: get('sms', 'transactional', false), whatsapp: get('whatsapp', 'transactional', false), push: get('push', 'transactional', true) }, marketing: { email: get('email', 'marketing', false), sms: get('sms', 'marketing', false), whatsapp: get('whatsapp', 'marketing', false), push: get('push', 'marketing', false) }, available: Object.fromEntries(Object.keys(channels).map(k => [k, channelStatus(k).state === 'configured'])) };
});
route('put', '/me/notification-preferences', { auth: 'user', body: { channel: z.enum(['email', 'sms', 'whatsapp', 'push']), topic: z.enum(['transactional', 'marketing']), enabled: z.boolean() }, summary: 'Change one preference; marketing changes are recorded as consent' }, async ({ d, user, body }) => {
  await d.query('insert into notification_preferences values ($1,$2,$3,$4) on conflict (user_id,channel,topic) do update set enabled=excluded.enabled', [user.id, body.channel, body.topic, body.enabled]);
  if (body.topic === 'marketing') { const c = await d.one('select id from crm_contacts where user_id=$1', [user.id]); if (c) await d.insert('consents', { contact_id: c.id, channel: body.channel, granted: body.enabled, source: 'account_preferences' }); }
});
route('post', '/me/devices', { auth: 'user', body: { token: z.string().min(10).max(500), platform: z.enum(['android', 'ios']) }, summary: 'Register a push token' }, async ({ d, user, body }) => { await d.query('insert into device_tokens(token,user_id,platform,session_id) values ($1,$2,$3,$4) on conflict (token) do update set user_id=excluded.user_id, session_id=excluded.session_id', [body.token, user.id, body.platform, user.session_id]); });
route('delete', '/me/devices', { auth: 'user', body: { token: z.string().min(10).max(500) }, summary: 'Stop notifications to this phone. Signing out does this too' }, async ({ d, user, body }) => { await d.query('delete from device_tokens where token=$1 and user_id=$2', [body.token, user.id]); });
route('post', '/admin/messages/:id/retry', { auth: 'system.read', summary: 'Requeue a failed or unconfigured message' }, async ({ d, params }) => {
  const m = await d.one(`update messages_outbox set status='queued' where id=$1 and status in ('failed','awaiting_configuration') returning *`, [params.id]);
  if (!m) throw notFound('Message'); await enqueue(d, 'deliver_message', { id: m.id }); return m;
});
export { config };
