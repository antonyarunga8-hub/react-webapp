import express from 'express';
import { z } from 'zod';
import { db, tx } from './db.js';
import { config, isProd } from './config.js';
import { sha256, newToken } from './crypto.js';
import { AppError, bad, unauthorized, forbidden } from './errors.js';
import { can, STAFF_ROLES } from './permissions.js';
import { log } from './log.js';

export const router = express.Router();
export const routes = [];
const COOKIE = 'apse_session';

const cookieOf = req => (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);

export async function createSession(d, req, res, user, { kind = 'web', mfaPassed = false } = {}) {
  const token = newToken();
  await d.insert('sessions', { token_hash: sha256(token), user_id: user.id, kind, mfa_passed: mfaPassed, user_agent: (req.get('user-agent') || '').slice(0, 300), ip: req.ip, expires_at: new Date(Date.now() + config.sessionDays * 864e5) });
  if (kind === 'web') { res.cookie(COOKIE, token, { httpOnly: true, secure: isProd, sameSite: 'lax', path: '/', maxAge: config.sessionDays * 864e5 }); return null; }
  return token; // native clients keep this in Keychain / Keystore-backed storage
}
export const clearSession = res => res.clearCookie(COOKIE, { httpOnly: true, secure: isProd, sameSite: 'lax', path: '/' });

export async function loadUser(req) {
  const bearer = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  const token = bearer || cookieOf(req);
  if (!token) return null;
  const s = await db.one(`select s.id session_id, s.mfa_passed, s.last_seen_at, u.id, u.email, u.name, u.phone, u.mfa_enabled, u.email_verified_at, u.created_at,
      coalesce((select array_agg(role) from user_roles where user_id=u.id), '{}') roles,
      coalesce((select array_agg(distinct p.permission) from user_roles r join role_permissions p on p.role=r.role where r.user_id=u.id), '{}') permissions,
      coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'slug',v.slug,'status',v.status,'kind',v.kind,'role',m.role)) from vendor_members m join vendors v on v.id=m.vendor_id where m.user_id=u.id), '[]') vendors,
      (select status from business_accounts where user_id=u.id) business_status
    from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.revoked_at is null and s.expires_at > now() and u.status='active'`, [sha256(token)]);
  if (!s) return null;
  if (Date.now() - s.last_seen_at > 3e5) db.query('update sessions set last_seen_at=now() where id=$1', [s.session_id]).catch(() => {});
  return { ...s, permissions: new Set(s.permissions), viaCookie: !bearer, isStaff: s.roles.some(r => STAFF_ROLES.includes(r)), wholesale: s.business_status === 'verified' };
}

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Cookie-authenticated writes need a custom header (which forces a CORS preflight) and an allowed Origin. */
function checkCsrf(req) {
  if (req.get('x-apse-client') !== 'web') throw forbidden('Request blocked: missing client header.', 'csrf');
  const origin = req.get('origin');
  if (origin && !config.webOrigins.includes(origin) && origin !== `${req.protocol}://${req.get('host')}`) throw forbidden('Request blocked: untrusted origin.', 'csrf');
}

export function requireStaff(user) {
  if (!user) throw unauthorized();
  if (!user.isStaff) throw forbidden();
  requireMfa(user);
}
export function requirePermission(user, perm) {
  if (!user) throw unauthorized();
  if (!can(user, perm)) throw forbidden();
  requireMfa(user);
}
function requireMfa(user) {
  if (config.requireStaffMfa && user.isStaff && !user.mfa_passed) throw forbidden('Staff accounts must sign in with two-step verification.', 'mfa_required');
}

/**
 * Registers a route. Every route states who may call it:
 *   auth: 'public' | 'user' | 'vendor' | 'staff' | permission string
 * Non-GET handlers run in one database transaction unless tx:false.
 */
export function route(method, path, opts, handler) {
  const { auth, body, query, summary = '', raw = false, limiter } = opts;
  if (!auth) throw new Error(`${method} ${path} must declare auth`);
  const useTx = opts.tx ?? method !== 'get';
  routes.push({ method, path, auth, summary, body, query });
  const mw = [limiter, raw ? express.raw({ type: () => true, limit: raw === true ? '1mb' : raw }) : express.json({ limit: '1mb' })].filter(Boolean);
  router[method](path, ...mw, async (req, res) => {
    const user = await loadUser(req);
    if (user?.viaCookie && !SAFE.has(req.method)) checkCsrf(req);
    if (auth !== 'public') {
      if (!user) throw unauthorized();
      if (auth === 'vendor') { if (!user.vendors.length) throw forbidden('This area is for vendor accounts.'); }
      else if (auth === 'staff') requireStaff(user);
      else if (auth !== 'user') requirePermission(user, auth);
    }
    const ctx = { req, res, user, ip: req.ip, params: req.params, log };
    if (body) ctx.body = parse(body, req.body); else if (raw) ctx.body = req.body;
    ctx.query = query ? parse(query, req.query) : req.query;
    const out = useTx ? await tx(d => handler({ ...ctx, d })) : await handler({ ...ctx, d: db });
    if (!res.headersSent) out === undefined ? res.status(204).end() : res.json(out);
  });
}
/** Validation messages people can act on. Anything with its own wording in the schema keeps it. */
const plain = i => {
  if (i.code === 'invalid_type') return /undefined|null/.test(i.message) ? 'Fill this in.' : 'This isn’t the right kind of value.';
  if (i.code === 'invalid_value') return 'Choose one of the options.';
  if (i.code === 'unrecognized_keys') return `Unknown field: ${i.keys.join(', ')}.`;
  if (i.code === 'too_small') return i.origin === 'string' ? i.minimum <= 1 ? 'Fill this in.' : `Use at least ${i.minimum} characters.` : i.origin === 'array' ? `Add at least ${i.minimum}.` : `Must be ${i.minimum} or more.`;
  if (i.code === 'too_big') return i.origin === 'string' ? `Use ${i.maximum} characters or fewer.` : i.origin === 'array' ? `No more than ${i.maximum}.` : `Must be ${i.maximum} or less.`;
  if (i.code === 'invalid_format') return { email: 'Enter a valid email address.', url: 'Enter a full web address.', date: 'Enter a date.', datetime: 'Enter a date and time.' }[i.format] || 'Check the format.';
  return i.message;
};
const reason = i => (/^(Invalid|Too|Unrecognized|Expected)/.test(i.message) ? plain(i) : i.message);
export const parse = (schema, value) => {
  const r = (schema instanceof z.ZodType ? schema : z.object(schema).strict()).safeParse(value ?? {});
  if (!r.success) throw bad(r.error.issues.map(i => `${i.path.join('.') || 'request'}: ${reason(i)}`).join('; '), 'validation_failed', { fields: Object.fromEntries(r.error.issues.map(i => [i.path.join('.'), reason(i)])) });
  return r.data;
};

export function errorHandler(err, req, res, _next) {
  if (res.headersSent) return res.end();
  let e = err;
  if (err?.code === '23505') e = new AppError(409, 'duplicate', 'That already exists.');
  else if (err?.code === '23503') e = new AppError(409, 'in_use', 'This is linked to other records, or a linked record does not exist.');
  else if (['23514', '22P02', '23502', '22007', '22003', '22008'].includes(err?.code)) e = new AppError(400, 'invalid_request', 'One of the values is not allowed.');
  else if (err?.type === 'entity.too.large') e = new AppError(413, 'too_large', 'That file or request is too large.');
  else if (err?.type?.startsWith?.('entity.')) e = bad('The request body is not valid JSON.');
  if (!(e instanceof AppError)) { log.error({ err: err?.stack || String(err), path: req.path, requestId: req.id }, 'unhandled error'); e = new AppError(500, 'internal', 'Something went wrong on our side. Try again.'); }
  else if (err !== e) log.info({ pg: err.code, constraint: err.constraint, path: req.path }, 'constraint rejected request');
  res.status(e.status).json({ error: { code: e.code, message: e.message, requestId: req.id, ...e.extra } });
}

export const paging = { limit: z.coerce.number().int().min(1).max(100).default(24), offset: z.coerce.number().int().min(0).max(100000).default(0) };
export const uuid = z.string().uuid();
export const slugify = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'item';
export async function uniqueSlug(d, table, text) {
  const base = slugify(text);
  for (let i = 1; ; i++) { const s = i === 1 ? base : `${base}-${i}`; if (!await d.one(`select 1 from ${table} where slug=$1`, [s])) return s; }
}
