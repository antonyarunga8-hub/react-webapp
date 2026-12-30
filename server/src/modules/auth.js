import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db, tx } from '../core/db.js';
import { config, isTest } from '../core/config.js';
import { route, createSession, clearSession, uuid } from '../core/http.js';
import { hashPassword, verifyPassword, DUMMY_HASH, newToken, sha256, newTotpSecret, checkTotp, encrypt, decrypt } from '../core/crypto.js';
import { AppError, bad, conflict, notFound, unauthorized } from '../core/errors.js';
import { audit, emit } from '../core/events.js';
import { notify } from './messaging.js';

export const limiter = (max, minutes = 15) => rateLimit({ windowMs: minutes * 6e4, limit: isTest && !process.env.TEST_RATE_LIMITS ? 1e6 : max, standardHeaders: 'draft-7', legacyHeaders: false, handler: (req, res) => res.status(429).json({ error: { code: 'rate_limited', message: 'Too many attempts. Wait a few minutes and try again.' } }) });
const loginLimit = limiter(20), formLimit = limiter(10);
const password = z.string().min(10, 'Use at least 10 characters.').max(200).refine(p => new Set(p).size > 4, 'Choose a less repetitive password.');
const client = z.enum(['web', 'android', 'ios']).default('web');
const email = z.string().trim().toLowerCase().email('Enter a valid email address.').max(254);
const phone = z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number.');

export const publicUser = u => u && ({ id: u.id, email: u.email, name: u.name, phone: u.phone, email_verified: !!u.email_verified_at, mfa_enabled: u.mfa_enabled, mfa_passed: u.mfa_passed, roles: u.roles, permissions: [...u.permissions], vendors: u.vendors, wholesale: u.wholesale, business_status: u.business_status, is_staff: u.isStaff, mfa_required: config.requireStaffMfa && u.isStaff && !u.mfa_passed });

async function issueToken(d, userId, purpose, hours) {
  await d.query('update auth_tokens set used_at=now() where user_id=$1 and purpose=$2 and used_at is null', [userId, purpose]);
  const t = newToken();
  await d.insert('auth_tokens', { token_hash: sha256(t), user_id: userId, purpose, expires_at: new Date(Date.now() + hours * 36e5) });
  return t;
}
const sendVerify = async (d, u) => notify(d, u.id, 'verify_email', { link: `${config.publicUrl}/verify-email?token=${await issueToken(d, u.id, 'verify_email', 24)}` }, { emailOnly: true });

export async function createUser(d, { name, email, phone, password, source, roles = ['customer'] }) {
  const u = await d.insert('users', { name, email, phone, password_hash: await hashPassword(password), acquisition_source: source });
  for (const r of roles) await d.insert('user_roles', { user_id: u.id, role: r });
  return u;
}

route('post', '/auth/register', { auth: 'public', limiter: formLimit, body: { name: z.string().trim().min(1).max(120), email, phone: phone.optional(), password, client, source: z.string().max(80).optional() }, summary: 'Create a customer account. Roles are never accepted from the client.' }, async ctx => {
  const { d, body, req, res } = ctx;
  if (await d.one('select 1 from users where email=$1', [body.email])) throw conflict('An account with this email already exists. Sign in or reset your password.', 'email_taken');
  const u = await createUser(d, body);
  await sendVerify(d, u);
  await audit(d, { ...ctx, user: u }, 'user.registered', 'user', u.id, { client: body.client });
  await emit(d, 'user.registered', { user_id: u.id });
  const token = await createSession(d, req, res, u, { kind: body.client });
  return { user: { id: u.id, name: u.name, email: u.email }, ...(token && { token }) };
});

/** Wrong passwords and wrong codes count together, so neither can be guessed at leisure. */
async function countFailure(ctx, id) {
  const r = await db.one(`update users set failed_logins=failed_logins+1, locked_until=case when failed_logins+1 >= 8 then now()+interval '15 minutes' end where id=$1 returning failed_logins, locked_until`, [id]);
  if (r.locked_until) { await audit(db, { ip: ctx.ip }, 'security.account_locked', 'user', id, { attempts: r.failed_logins }); await db.query('update users set failed_logins=0 where id=$1', [id]); }
}

route('post', '/auth/login', { auth: 'public', limiter: loginLimit, tx: false, body: { email, password: z.string().max(200), otp: z.string().regex(/^\d{6}$/).optional(), client }, summary: 'Sign in. Web gets an httpOnly cookie; native apps get a bearer token.' }, async ctx => {
  const { body, req, res } = ctx, fail = unauthorized('That email and password do not match.', 'bad_credentials');
  const u = await db.one('select * from users where email=$1', [body.email]);
  const locked = u?.locked_until && u.locked_until > new Date();
  const good = await verifyPassword(body.password, u?.password_hash || DUMMY_HASH);
  if (!u || u.status !== 'active' || locked || !good) {
    if (u && !locked && !good) await countFailure(ctx, u.id);
    throw locked ? new AppError(429, 'account_locked', 'Too many failed attempts. Try again in 15 minutes or reset your password.') : fail;
  }
  if (u.mfa_enabled) {
    if (!body.otp) throw new AppError(401, 'otp_required', 'Enter the 6-digit code from your authenticator app.');
    const step = checkTotp(decrypt(u.mfa_secret), body.otp);
    const fresh = step != null && await db.one('update users set mfa_last_step=$2 where id=$1 and (mfa_last_step is null or mfa_last_step<$2) returning id', [u.id, step]);
    if (!fresh) { await countFailure(ctx, u.id); throw unauthorized('That code is not valid. Wait for a new one and try again.', 'bad_otp'); }
  }
  return tx(async d => {
    await d.query('update users set failed_logins=0, locked_until=null, last_login_at=now() where id=$1', [u.id]);
    const token = await createSession(d, req, res, u, { kind: body.client, mfaPassed: u.mfa_enabled });
    await audit(d, { ...ctx, user: u }, 'user.signed_in', 'user', u.id, { client: body.client });
    return { user: { id: u.id, name: u.name, email: u.email }, ...(token && { token }) };
  });
});
route('post', '/auth/logout', { auth: 'user', summary: 'End this session' }, async ({ d, user, res }) => { await d.query('update sessions set revoked_at=now() where id=$1', [user.session_id]); clearSession(res); });
route('get', '/me', { auth: 'public', summary: 'Signed-in user, or null' }, async ({ user }) => ({ user: publicUser(user) }));
route('patch', '/me', { auth: 'user', body: { name: z.string().trim().min(1).max(120).optional(), phone: phone.nullable().optional() }, summary: 'Update profile' }, async ({ d, user, body }) => { await d.update('users', user.id, { ...body, updated_at: new Date() }); });
route('post', '/auth/verify-email', { auth: 'public', limiter: loginLimit, body: { token: z.string().max(100) }, summary: 'Confirm email address' }, async ({ d, body }) => {
  const t = await d.one(`update auth_tokens set used_at=now() where token_hash=$1 and purpose='verify_email' and used_at is null and expires_at>now() returning user_id`, [sha256(body.token)]);
  if (!t) throw bad('This link has expired or was already used.', 'bad_token');
  await d.query('update users set email_verified_at=now() where id=$1', [t.user_id]);
});
route('post', '/auth/resend-verification', { auth: 'user', limiter: formLimit, summary: 'Send the confirmation email again' }, async ({ d, user }) => { if (!user.email_verified_at) await sendVerify(d, user); });
route('post', '/auth/forgot-password', { auth: 'public', limiter: formLimit, body: { email }, summary: 'Request a reset link; the response is the same for unknown emails' }, async ({ d, body }) => {
  const u = await d.one(`select * from users where email=$1 and status='active'`, [body.email]);
  if (u) await notify(d, u.id, 'reset_password', { link: `${config.publicUrl}/reset-password?token=${await issueToken(d, u.id, 'reset_password', 1)}` }, { emailOnly: true });
  return { message: 'If that email has an account, a reset link is on its way.' };
});
route('post', '/auth/reset-password', { auth: 'public', limiter: loginLimit, body: { token: z.string().max(100), password }, summary: 'Set a new password and end every session' }, async ctx => {
  const { d, body } = ctx;
  const t = await d.one(`update auth_tokens set used_at=now() where token_hash=$1 and purpose='reset_password' and used_at is null and expires_at>now() returning user_id`, [sha256(body.token)]);
  if (!t) throw bad('This link has expired or was already used.', 'bad_token');
  await d.query('update users set password_hash=$2, failed_logins=0, locked_until=null where id=$1', [t.user_id, await hashPassword(body.password)]);
  await d.query('update sessions set revoked_at=now() where user_id=$1 and revoked_at is null', [t.user_id]);
  await audit(d, ctx, 'user.password_reset', 'user', t.user_id);
});
route('post', '/auth/change-password', { auth: 'user', limiter: loginLimit, body: { current: z.string().max(200), password }, summary: 'Change password and end other sessions' }, async ctx => {
  const { d, user, body } = ctx, u = await d.one('select password_hash from users where id=$1', [user.id]);
  if (!await verifyPassword(body.current, u.password_hash)) throw bad('Your current password is not right.', 'bad_credentials');
  await d.query('update users set password_hash=$2 where id=$1', [user.id, await hashPassword(body.password)]);
  await d.query('update sessions set revoked_at=now() where user_id=$1 and id<>$2 and revoked_at is null', [user.id, user.session_id]);
  await audit(d, ctx, 'user.password_changed', 'user', user.id);
});
route('post', '/auth/mfa/setup', { auth: 'user', limiter: formLimit, body: { password: z.string().max(200) }, summary: 'Begin two-step verification' }, async ({ d, user, body }) => {
  const u = await d.one('select password_hash from users where id=$1', [user.id]);
  if (!await verifyPassword(body.password, u.password_hash)) throw bad('That password is not right.', 'bad_credentials');
  const secret = newTotpSecret();
  await d.query('update users set mfa_pending_secret=$2 where id=$1', [user.id, encrypt(secret)]);
  return { secret, otpauth_url: `otpauth://totp/ApseShopping:${encodeURIComponent(user.email)}?secret=${secret}&issuer=ApseShopping` };
});
route('post', '/auth/mfa/confirm', { auth: 'user', limiter: loginLimit, body: { otp: z.string().regex(/^\d{6}$/) }, summary: 'Turn on two-step verification' }, async ctx => {
  const { d, user, body } = ctx, u = await d.one('select mfa_pending_secret from users where id=$1', [user.id]);
  const step = u.mfa_pending_secret && checkTotp(decrypt(u.mfa_pending_secret), body.otp);
  if (!step) throw bad('That code is not valid. Check the time on your phone and try the next code.', 'bad_otp');
  await d.query('update users set mfa_secret=mfa_pending_secret, mfa_pending_secret=null, mfa_enabled=true, mfa_last_step=$2 where id=$1', [user.id, step]);
  await d.query('update sessions set mfa_passed=true where id=$1', [user.session_id]);
  await d.query('update sessions set revoked_at=now() where user_id=$1 and id<>$2 and revoked_at is null', [user.id, user.session_id]);
  await audit(d, ctx, 'user.mfa_enabled', 'user', user.id);
});
route('get', '/me/sessions', { auth: 'user', summary: 'Active sessions' }, async ({ d, user }) => ({ items: (await d.many('select id, kind, user_agent, ip, created_at, last_seen_at from sessions where user_id=$1 and revoked_at is null and expires_at>now() order by last_seen_at desc', [user.id])).map(s => ({ ...s, current: s.id === user.session_id })) }));
route('delete', '/me/sessions/:id', { auth: 'user', summary: 'End one of your sessions' }, async ({ d, user, params }) => { const r = await d.one('update sessions set revoked_at=now() where id=$1 and user_id=$2 and revoked_at is null returning id', [params.id, user.id]); if (!r) throw notFound('Session'); });

const address = { label: z.string().max(40).nullish(), name: z.string().trim().min(1).max(120), phone, line1: z.string().trim().min(3).max(200), line2: z.string().max(200).nullish(), city: z.string().trim().min(1).max(100), region: z.string().max(100).nullish(), postal_code: z.string().trim().min(2).max(12), country: z.string().length(2).toUpperCase() };
export const addressSchema = z.object(address).strict();
route('get', '/me/addresses', { auth: 'user', summary: 'Saved addresses' }, async ({ d, user }) => ({ items: await d.many('select * from addresses where user_id=$1 order by is_default desc, created_at desc', [user.id]) }));
route('post', '/me/addresses', { auth: 'user', body: { ...address, is_default: z.boolean().default(false) }, summary: 'Save an address' }, async ({ d, user, body }) => {
  if (body.is_default) await d.query('update addresses set is_default=false where user_id=$1', [user.id]);
  return d.insert('addresses', { ...body, user_id: user.id });
});
route('delete', '/me/addresses/:id', { auth: 'user', summary: 'Delete an address' }, async ({ d, user, params }) => { if (!await d.one('delete from addresses where id=$1 and user_id=$2 returning id', [uuid.parse(params.id), user.id])) throw notFound('Address'); });

// Privacy: self-service export and deletion request
route('get', '/me/data-export', { auth: 'user', limiter: formLimit, summary: 'Download everything held about you' }, async ({ d, user, res }) => {
  const q = (sql) => d.many(sql, [user.id]);
  res.setHeader('content-disposition', 'attachment; filename="apseshopping-my-data.json"');
  return { exported_at: new Date(), profile: await d.one('select id,email,name,phone,created_at,email_verified_at,last_login_at from users where id=$1', [user.id]), addresses: await q('select * from addresses where user_id=$1'), business_account: await d.one('select * from business_accounts where user_id=$1', [user.id]), orders: await q(`select o.*, (select jsonb_agg(to_jsonb(i)) from order_items i join vendor_orders v on v.id=i.vendor_order_id where v.order_id=o.id) items from orders o where user_id=$1`), returns: await q('select * from returns where user_id=$1'), reviews: await q('select * from reviews where user_id=$1'), rfqs: await q('select * from rfqs where user_id=$1'), bookings: await q('select * from bookings where user_id=$1'), tickets: await q(`select t.*, (select jsonb_agg(jsonb_build_object('at',m.at,'from_staff',m.from_staff,'body',m.body) order by m.at) from ticket_messages m where m.ticket_id=t.id and not m.internal) messages from tickets t where user_id=$1`), notifications: await q('select * from notifications where user_id=$1'), consents: await q('select c.* from consents c join crm_contacts k on k.id=c.contact_id where k.user_id=$1') };
});
route('post', '/me/deletion-request', { auth: 'user', body: { password: z.string().max(200), reason: z.string().max(500).optional() }, summary: 'Ask for the account to be deleted' }, async ctx => {
  const { d, user, body } = ctx, u = await d.one('select password_hash from users where id=$1', [user.id]);
  if (!await verifyPassword(body.password, u.password_hash)) throw bad('That password is not right.', 'bad_credentials');
  const r = await d.insert('data_requests', { user_id: user.id, kind: 'deletion', reason: body.reason });
  await audit(d, ctx, 'privacy.deletion_requested', 'user', user.id); return r;
});
/** Removes personal data. Orders and ledger rows stay, without the person's details, because they are financial records. */
export async function anonymiseUser(d, ctx, userId) {
  const open = await d.one(`select 1 from orders where user_id=$1 and status not in ('delivered','cancelled')`, [userId]);
  if (open) throw conflict('This person has orders in progress. Complete or cancel them first.', 'open_orders');
  if (await d.one(`select 1 from user_roles ur join roles r on r.key=ur.role where ur.user_id=$1 and r.is_staff`, [userId])) throw conflict('Remove staff roles before deleting this account.', 'is_staff');
  await d.query(`update users set email=$2, name='Deleted user', phone=null, password_hash='deleted', status='deleted', mfa_secret=null, mfa_pending_secret=null, mfa_enabled=false where id=$1`, [userId, `deleted-${userId}@invalid`]);
  await d.query('update sessions set revoked_at=now() where user_id=$1 and revoked_at is null', [userId]);
  for (const t of ['addresses', 'cart_items', 'wishlist_items', 'device_tokens', 'notifications', 'notification_preferences', 'business_accounts']) await d.query(`delete from ${t} where user_id=$1`, [userId]);
  await d.query(`update orders set customer='{"name":"Deleted user"}', address=jsonb_build_object('city',address->'city','country',address->'country') where user_id=$1`, [userId]);
  await d.query(`update messages_outbox set recipient='deleted', body='deleted', subject=null where user_id=$1`, [userId]);
  await d.query(`update rfqs set contact='{}' where user_id=$1`, [userId]);
  await d.query(`update leads set name='Deleted', email=null, phone=null, message=null, detail='{}' where contact_id in (select id from crm_contacts where user_id=$1)`, [userId]);
  await d.query(`delete from interactions where contact_id in (select id from crm_contacts where user_id=$1)`, [userId]);
  await d.query(`update crm_contacts set name='Deleted user', email=null, phone=null, company=null, tags='{}' where user_id=$1`, [userId]);
  await audit(d, ctx, 'privacy.account_deleted', 'user', userId);
}
