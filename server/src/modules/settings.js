import { z } from 'zod';
import { db } from '../core/db.js';
import { audit } from '../core/events.js';
import { route } from '../core/http.js';
import { conflict } from '../core/errors.js';

// Defaults come from the storefront as it stood before this backend existed (India, INR, GST-inclusive prices, ₹40/kg with a ₹49 minimum).
// Values the business has not confirmed are null, and features that need them say so instead of guessing.
export const SETTINGS = {
  market: { schema: z.object({ currency: z.string().length(3), locale: z.string(), country: z.string().length(2), postal_code_pattern: z.string().nullable(), phone_min_digits: z.number().int().min(5).max(15) }),
    value: { currency: 'INR', locale: 'en-IN', country: 'IN', postal_code_pattern: '^[1-9][0-9]{5}$', phone_min_digits: 10 }, public: true },
  tax: { schema: z.object({ label: z.string(), inclusive: z.literal(true), default_bps: z.number().int().min(0).max(5000).nullable() }), value: { label: 'GST', inclusive: true, default_bps: null }, public: true },
  shipping: { schema: z.object({ rate_per_kg_minor: z.number().int().min(0), minimum_minor: z.number().int().min(0), free_above_minor: z.number().int().min(0).nullable() }), value: { rate_per_kg_minor: 4000, minimum_minor: 4900, free_above_minor: null }, public: true },
  returns: { schema: z.object({ window_days: z.number().int().min(0).max(90) }), value: { window_days: 7 }, public: true },
  commission: { schema: z.object({ default_bps: z.number().int().min(0).max(10000).nullable() }), value: { default_bps: null } },
  checkout: { schema: z.object({ hold_minutes: z.number().int().min(5).max(1440), cod_enabled: z.boolean(), cod_max_minor: z.number().int().min(0).nullable() }), value: { hold_minutes: 30, cod_enabled: true, cod_max_minor: null }, public: true },
  approvals: { schema: z.object({ purchase_order_auto_below_minor: z.number().int().min(0), allow_self_approval: z.boolean() }), value: { purchase_order_auto_below_minor: 0, allow_self_approval: false } },
  contact: { schema: z.object({ email: z.string().email(), phone: z.string(), address: z.string() }), value: { email: 'contact@apseshopping.com', phone: '8073667950', address: 'Hubli, Karnataka, India' }, public: true },
};
export async function getSetting(key, d = db) { const r = await d.one('select value from platform_settings where key=$1', [key]); return { ...SETTINGS[key].value, ...(r?.value || {}) }; }
export async function getSettings(keys, d = db) { return Object.fromEntries(await Promise.all(keys.map(async k => [k, await getSetting(k, d)]))); }

/** Two-person rule. A one-person business can switch it off in Settings; every use of that is audited. */
export async function assertNotSelf(d, ctx, requesterId, entity, id) {
  if (!requesterId || requesterId !== ctx.user.id) return;
  if (!(await getSetting('approvals', d)).allow_self_approval) throw conflict('Someone other than the person who raised this must approve it.', 'self_approval');
  await audit(d, ctx, 'approval.self', entity, id);
}

route('get', '/config', { auth: 'public', summary: 'Public market, tax, shipping and checkout configuration' }, async () => {
  const { paymentMethods } = await import('./payments.js');
  const s = await getSettings(Object.keys(SETTINGS).filter(k => SETTINGS[k].public));
  return { ...s, payment_methods: await paymentMethods(s.checkout) };
});
route('get', '/admin/settings', { auth: 'settings.manage', summary: 'All platform settings' }, async () => getSettings(Object.keys(SETTINGS)));
route('patch', '/admin/settings/:key', { auth: 'settings.manage', body: z.object({ value: z.record(z.any()) }), summary: 'Change one settings group' }, async ctx => {
  const { d, params, body, user } = ctx, def = SETTINGS[params.key];
  if (!def) throw (await import('../core/errors.js')).notFound('Setting');
  const before = await getSetting(params.key, d);
  const { parse } = await import('../core/http.js');
  const value = parse(def.schema, { ...before, ...body.value });
  await d.query(`insert into platform_settings(key,value,updated_by) values ($1,$2,$3) on conflict (key) do update set value=excluded.value, updated_by=excluded.updated_by, updated_at=now()`, [params.key, JSON.stringify(value), user.id]);
  await audit(d, ctx, 'settings.updated', 'setting', params.key, { before, after: value });
  return value;
});
