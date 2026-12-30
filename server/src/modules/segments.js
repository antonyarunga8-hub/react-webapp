import { bad } from '../core/errors.js';
export const FIELDS = { kind: 'c.kind', lifecycle: 'c.lifecycle', city: 'c.city', country: 'c.country', source: 'c.source', tag: 'tag', orders: 'x.orders', spent_minor: 'x.spent', days_since_order: 'x.days' };
export const OPS = { eq: '=', ne: '<>', gte: '>=', lte: '<=' };
/** Builds parameterised SQL from saved rules. Field and operator names come only from the whitelists above. */
export function segmentQuery(rules) {
  const params = [], w = rules.map(r => {
    if (!Object.hasOwn(FIELDS, r.field) || !Object.hasOwn(OPS, r.op)) throw bad('This segment uses an unknown rule.');
    const numeric = ['orders', 'spent_minor', 'days_since_order'].includes(r.field);
    if (numeric && !Number.isFinite(Number(r.value))) throw bad(`${r.field} needs a number.`);
    const p = `$${params.push(numeric ? Number(r.value) : String(r.value))}`;
    if (r.field === 'tag') return `${r.op === 'ne' ? 'not ' : ''}(${p} = any(c.tags))`;
    return `${FIELDS[r.field]} ${OPS[r.op]} ${p}`;
  });
  return { params, sql: `select c.id, c.name, c.email, c.lifecycle, x.orders from crm_contacts c cross join lateral (select (select count(*)::int from orders o where o.user_id=c.user_id and o.status<>'cancelled') orders, (select coalesce(sum(p.amount_minor-p.refunded_minor),0) from payments p where p.user_id=c.user_id and p.status='succeeded') spent, (select extract(day from now()-max(o.created_at)) from orders o where o.user_id=c.user_id and o.status<>'cancelled') days) x ${w.length ? `where ${w.join(' and ')}` : ''}` };
}
