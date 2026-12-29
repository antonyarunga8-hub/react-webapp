// Declarative resources for the staff and vendor workspaces. Reads, writes, exports and actions are all authorised here.
import { z } from 'zod';
import { route, parse, requirePermission } from './http.js';
import { bad, forbidden, notFound } from './errors.js';
import { can } from './permissions.js';
import { audit } from './events.js';
import { json } from './db.js';

export const resources = new Map();
export const defineResource = def => { resources.set(def.key, { idCol: 'id', label: def.key, fields: {}, actions: {}, search: [], filters: [], sort: 'created_at desc', labelCol: 'name', ...def }); };

const opt = s => z.preprocess(v => v === '' ? null : v, s.nullable()).optional();
function fieldSchema(f) {
  let s;
  switch (f.type) {
    case 'number': case 'bps': s = z.coerce.number().int().min(f.min ?? -1e12).max(f.max ?? 1e12); break;
    case 'money': s = z.coerce.number().int().min(f.min ?? 0).max(1e13); break;
    case 'bool': s = z.boolean(); break;
    case 'date': s = z.string().date(); break;
    case 'datetime': s = z.string().datetime({ offset: true }); break;
    case 'time': s = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/); break;
    case 'enum': s = z.enum(f.options); break;
    case 'ref': case 'media': s = z.string().uuid(); break;
    case 'tags': s = z.array(z.string().trim().min(1).max(60)).max(40); break;
    case 'json': s = f.schema || z.any(); break;
    case 'email': s = z.string().trim().toLowerCase().email().max(254); break;
    case 'url': s = z.string().trim().url().max(500).refine(u => /^https?:/.test(u), 'Use a http(s) address.'); break;
    default: s = z.string().trim().max(f.max ?? (f.type === 'textarea' ? 20000 : 300));
  }
  if (f.required) { if (s instanceof z.ZodString) s = s.min(1, 'Required'); return s; }
  return opt(s);
}
const inputSchema = (fields, names, partial) => { const o = z.object(Object.fromEntries(names.map(n => [n, fieldSchema(fields[n])]))).strict(); return partial ? o.partial() : o; };
const encodeFields = (r, row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, r.fields[k]?.type === 'json' && v != null ? json(v) : v]));

const publicField = ([name, f]) => ({ name, label: f.label || name.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), type: f.type || 'text', required: !!f.required, options: f.options, ref: f.ref, help: f.help });
const mode = (r, aud) => aud === 'vendor' ? r.vendor : r;
const names = (r, aud, op) => { const m = mode(r, aud), v = m?.[op]; if (!v) return []; if (Array.isArray(v)) return v; return Object.keys(r.fields).filter(n => !r.fields[n].system && !(op === 'update' && r.fields[n].createOnly)); };

function canDo(r, aud, user, op) {
  if (aud === 'vendor') return !!r.vendor && (op === 'read' || !!r.vendor[op]);
  if (op === 'read') return can(user, r.read);
  return !!r[op] && can(user, r[`${op}Perm`] || r.write);
}
const actionsFor = (r, aud, user) => Object.entries(r.actions).filter(([k, a]) => aud === 'vendor' ? r.vendor?.actions?.includes(k) : can(user, a.permission || r.write));

export function describe(aud, user) {
  return [...resources.values()].filter(r => canDo(r, aud, user, 'read') && !(aud === 'vendor' && r.vendor.when && !user.vendors.some(r.vendor.when))).map(r => ({
    key: r.key, label: r.label, singular: r.singular || r.label.replace(/ies$/, 'y').replace(/s$/, ''), group: (aud === 'vendor' && r.vendor.group) || r.group, description: r.description, list: (aud === 'vendor' && r.vendor.list) || r.list, filters: r.filters, searchable: r.search.length > 0, label_column: r.labelCol,
    fields: Object.entries(r.fields).map(publicField), columns: r.columns || {},
    create: canDo(r, aud, user, 'create') ? names(r, aud, 'create') : null, update: canDo(r, aud, user, 'update') ? names(r, aud, 'update') : null, export: aud === 'vendor' || can(user, r.exportPerm || r.read),
    actions: actionsFor(r, aud, user).map(([key, a]) => ({ key, label: a.label, tone: a.tone, confirm: a.confirm, bulk: false, when: a.when, fields: Object.entries(a.fields || {}).map(publicField) })),
  }));
}
const get = (key, aud, user, op = 'read') => { const r = resources.get(key); if (!r || (aud === 'vendor' && !r.vendor)) throw notFound('Section'); if (aud === 'admin') { requirePermission(user, r.read); } if (!canDo(r, aud, user, op)) throw forbidden(); return r; };
const vids = user => user.vendors.filter(v => v.status !== 'rejected').map(v => v.id);
const source = r => r.view ? `(${r.view})` : r.table;
const strip = (r, aud, row) => { if (row) for (const k of [...(r.hidden || []), ...(aud === 'vendor' ? r.vendor.hidden || [] : [])]) delete row[k]; return row; };
async function load(d, r, aud, user, id) {
  const row = await d.one(`select t.* from ${source(r)} t where t.${r.idCol}::text=$1 ${aud === 'vendor' ? `and t.${r.vendor.scope || 'vendor_id'} = any($2)` : ''}`, aud === 'vendor' ? [id, vids(user)] : [id]);
  if (!row) throw notFound(r.singular || 'Record'); return strip(r, aud, row);
}
/** A vendor may only point a record at records it can itself see. */
async function checkRefs(d, r, aud, user, input) {
  if (aud !== 'vendor') return;
  for (const [k, v] of Object.entries(input)) { const f = r.fields[k]; if (v && f?.type === 'ref') { const t = resources.get(f.ref); if (t?.vendor) await load(d, t, aud, user, v).catch(() => { throw bad(`${f.label || k}: choose one of your own records.`); }); } }
}
const csvCell = v => { if (v == null) return ''; let s = v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (cols, rows) => [cols.join(','), ...rows.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\r\n');

for (const aud of ['admin', 'vendor']) {
  const auth = aud === 'vendor' ? 'vendor' : 'user', base = `/${aud}/r/:key`;
  const staff = user => { if (aud === 'admin' && !user.isStaff) throw forbidden(); };
  route('get', `/${aud}/meta`, { auth, summary: `Sections, fields and actions available to this ${aud === 'vendor' ? 'seller' : 'staff member'}` }, async ({ user }) => { staff(user); return { resources: describe(aud, user) }; });
  route('get', base, { auth, summary: 'List, search, filter, sort or export (format=csv)' }, async ({ d, user, params, query: q, res }) => {
    staff(user); const r = get(params.key, aud, user), a = [], w = ['true']; const p = v => `$${a.push(v)}`;
    if (aud === 'vendor') w.push(`t.${r.vendor.scope || 'vendor_id'} = any(${p(vids(user))})`);
    if (q.q && r.search.length) { const s = p(`%${String(q.q).slice(0, 100).replace(/[%_\\]/g, '\\$&')}%`); w.push(`(${r.search.map(c => `t.${c}::text ilike ${s}`).join(' or ')})`); }
    for (const f of [...r.filters, ...Object.keys(r.fields).filter(k => r.fields[k].type === 'ref')]) if (typeof q[f] === 'string' && q[f] !== '') w.push(`t.${f}::text=${p(q[f])}`);
    if (q.mine === 'true' && r.ownerCol) w.push(`t.${r.ownerCol}=${p(user.id)}`);
    if (r.dateCol) { if (q.from) w.push(`t.${r.dateCol} >= ${p(q.from)}`); if (q.to) w.push(`t.${r.dateCol} < ${p(q.to)}::date + 1`); }
    const cols = new Set([...r.list, ...Object.keys(r.fields), 'created_at']), m = /^(-?)(\w+)$/.exec(q.sort || '');
    const sort = m && cols.has(m[2]) ? `t.${m[2]} ${m[1] ? 'desc' : 'asc'} nulls last` : r.sort.split(',').map(s => `t.${s.trim()}`).join(', ');
    const csv = q.format === 'csv'; if (csv && aud === 'admin') requirePermission(user, r.exportPerm || r.read);
    const limit = csv ? 10000 : Math.min(Math.max(+q.limit || 50, 1), 200), offset = csv ? 0 : Math.max(+q.offset || 0, 0), where = w.join(' and ');
    const items = (await d.many(`select t.* from ${source(r)} t where ${where} order by ${sort} limit ${limit} offset ${offset}`, a)).map(x => strip(r, aud, x));
    if (csv) { await audit(d, { user }, 'data.exported', r.key, null, { rows: items.length }); const c = [...new Set(['id', ...((aud === 'vendor' && r.vendor.list) || r.list), ...Object.keys(r.fields)])].filter(k => !items[0] || k in items[0]); res.set({ 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${r.key}.csv"` }); res.end(toCsv(c, items)); return; }
    return { items, total: (await d.one(`select count(*)::int n from ${source(r)} t where ${where}`, a)).n, limit, offset };
  });
  route('get', `${base}/:id`, { auth, summary: 'One record with related sections and available actions' }, async ({ d, user, params }) => {
    staff(user); const r = get(params.key, aud, user), row = await load(d, r, aud, user, params.id);
    return { item: row, sections: r.detail ? (await r.detail(d, row, { user, aud })).filter(Boolean) : [], actions: actionsFor(r, aud, user).filter(([, x]) => matches(x.when, row)).map(([k]) => k) };
  });
  route('post', base, { auth, summary: 'Create' }, async ctx => {
    const { d, user, params, req } = ctx; staff(user); const r = get(params.key, aud, user, 'create');
    let input = parse(inputSchema(r.fields, names(r, aud, 'create')), req.body); await checkRefs(d, r, aud, user, input);
    if (aud === 'vendor' && r.vendor.stamp) { const id = req.query.vendor_id || vids(user)[0]; if (!vids(user).includes(id)) throw forbidden(); input[r.vendor.stamp] = id; }
    if (r.beforeCreate) input = await r.beforeCreate(d, input, { ...ctx, aud }) ?? input;
    const row = r.insert ? await r.insert(d, input, ctx) : await d.insert(r.table, encodeFields(r, input));
    if (r.afterWrite) await r.afterWrite(d, row, ctx, null);
    await audit(d, ctx, `${r.key}.created`, r.key, row[r.idCol]); return { id: row[r.idCol] };
  });
  route('patch', `${base}/:id`, { auth, summary: 'Update' }, async ctx => {
    const { d, user, params, req } = ctx; staff(user); const r = get(params.key, aud, user, 'update'), before = await load(d, r, aud, user, params.id);
    let input = parse(inputSchema(r.fields, names(r, aud, 'update'), true), req.body); await checkRefs(d, r, aud, user, input);
    if (r.beforeUpdate) input = await r.beforeUpdate(d, input, before, { ...ctx, aud }) ?? input;
    if (!Object.keys(input).length) throw bad('Nothing to change.');
    const row = await d.update(r.table, params.id, { ...encodeFields(r, input), ...(r.touch && { updated_at: new Date() }) });
    if (r.afterWrite) await r.afterWrite(d, row, ctx, before);
    await audit(d, ctx, `${r.key}.updated`, r.key, params.id, { changes: Object.fromEntries(Object.keys(input).map(k => [k, [before[k] ?? null, input[k]]])) }); return { id: params.id };
  });
  route('post', `${base}/:id/actions/:action`, { auth, summary: 'Run a workflow action' }, async ctx => {
    const { d, user, params, req } = ctx; staff(user); const r = get(params.key, aud, user), a = Object.hasOwn(r.actions, params.action) && r.actions[params.action];
    if (!a || (aud === 'vendor' && !r.vendor.actions?.includes(params.action))) throw notFound('Action');
    if (aud === 'admin') requirePermission(user, a.permission || r.write);
    const row = await load(d, r, aud, user, params.id);
    if (!matches(a.when, row)) throw bad('That step is not available for this record right now.', 'bad_transition');
    const fields = a.fields || {}, input = parse(inputSchema(fields, Object.keys(fields)), req.body);
    const out = await a.run(d, { ...ctx, aud }, row, input);
    await audit(d, ctx, `${r.key}.${params.action}`, r.key, params.id, Object.keys(input).length ? input : {}); return { ok: true, ...(out?.message && { message: out.message }) };
  });
}
/** `when` is data, not code, so the interface can evaluate it too: { column: [allowed values] }. */
export const matches = (when, row) => !when || Object.entries(when).every(([k, v]) => v.includes(row[k] ?? null));
