import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, Dialog, Empty, Loaded, Notice, Pager, RichText } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, apiUrl, patch, post, query } from '../lib/api';
import { useAction, useApi, useDebounced, useTitle } from '../lib/useApi';
import { dateTime, label } from '../lib/format';
import { DataTable, Value, columnName, columnType, useWorkspace } from './parts';
import { RecordForm } from './fields';
import CalendarView from './CalendarView';

const LIMIT = 50, RESERVED = ['q', 'sort', 'offset', 'view'];
export function ListPage() {
  const { key } = useParams(), { find, url, base } = useWorkspace(), r = find(key), [params, setParams] = useSearchParams(), [text, setText] = useState(params.get('q') || ''), q = useDebounced(text);
  useTitle(r?.label);
  const change = (o, keepPage) => setParams(p => { const n = new URLSearchParams(p); Object.entries(o).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); if (!keepPage) n.delete('offset'); return n; }, { replace: true });
  useEffect(() => { if (q !== (params.get('q') || '')) change({ q }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = Object.fromEntries(params), { view, ...search } = all, offset = Number(all.offset) || 0, state = useApi(r && view !== 'month' ? `${url(key)}${query({ ...search, limit: LIMIT })}` : null, { keep: true });
  if (!r) return <Empty icon="lock" title="You can’t open this section">Your account doesn’t include it, or the link is wrong.</Empty>;
  const options = f => { const x = r.fields.find(y => y.name === f); return x?.options || (x?.type === 'bool' || /^(is_|has_|low$)/.test(f) ? ['true', 'false'] : null); }, own = Object.keys(search).filter(k => !RESERVED.includes(k) && !r.filters.includes(k));
  const seen = f => [...new Set([...(state.data?.items || []).map(i => i[f]), all[f]].filter(v => v !== null && v !== undefined && v !== '').map(String))].sort();
  const sortable = c => r.list.includes(c) || c === 'created_at';
  return <>
    <div className="spread"><h1>{r.label}</h1><div className="cluster">{key === 'calendar' && <Button tone="quiet" onClick={() => change({ view: view === 'month' ? '' : 'month' })}>{view === 'month' ? 'Show as a list' : 'Show by month'}</Button>}{r.export && <a className="btn btn-quiet" href={apiUrl(`${url(key)}${query({ ...search, offset: undefined, format: 'csv' })}`)} download>Export CSV</a>}{r.create && <Button to={`${base}/${key}/new${query(Object.fromEntries(own.map(k => [k, all[k]])))}`}>Add {r.singular.toLowerCase()}</Button>}</div></div>
    {r.description && <p className="muted ws-desc">{r.description}</p>}
    {view === 'month' ? <CalendarView /> : <><div className="ws-filters">{r.searchable && <input type="search" aria-label={`Search ${r.label.toLowerCase()}`} placeholder="Search" value={text} onChange={e => setText(e.target.value)} />}{r.filters.map(f => <select key={f} aria-label={columnName(f, r)} value={all[f] || ''} onChange={e => change({ [f]: e.target.value })}><option value="">{columnName(f, r)}: any</option>{(options(f) || seen(f)).map(o => <option key={o} value={o}>{o === 'true' ? 'Yes' : o === 'false' ? 'No' : label(o)}</option>)}</select>)}{own.length > 0 && <Button small tone="quiet" onClick={() => change(Object.fromEntries(own.map(k => [k, ''])))}>Showing related records only. Show all</Button>}</div>
      <Loaded state={state}>{d => (d.items.length ? <div aria-busy={state.loading}><DataTable caption={r.label} columns={r.list} rows={d.items} resource={r} link={i => `${base}/${key}/${i.id}`} sort={all.sort} onSort={s => change({ sort: s })} sortable={sortable} /><Pager total={d.total} limit={LIMIT} offset={offset} onChange={o => change({ offset: o ? String(o) : '' }, true)} />{d.total <= LIMIT && <p className="muted" style={{ marginTop: 10 }}>{d.total} {(d.total === 1 ? r.singular : r.label).toLowerCase()}</p>}</div> : <Empty icon="inbox" title={Object.keys(search).length ? 'Nothing matches' : `No ${r.label.toLowerCase()} yet`} action={Object.keys(search).length ? <Button tone="quiet" onClick={() => { setText(''); setParams({}); }}>Clear filters</Button> : r.create && <Button to={`${base}/${key}/new`}>Add {r.singular.toLowerCase()}</Button>} />)}</Loaded></>}
  </>;
}
export function CreatePage() {
  const { key } = useParams(), { find, url, base, aud } = useWorkspace(), r = find(key), [params] = useSearchParams(), go = useNavigate(), toast = useToast(), { user } = useAuth(), shops = (user.vendors || []).filter(v => v.status !== 'rejected'), [shop, setShop] = useState(shops[0]?.id);
  useTitle(r ? `Add ${r.singular.toLowerCase()}` : '');
  if (!r?.create) return <Empty icon="lock" title="You can’t add one here" />;
  return <><p className="crumbs"><Link to={`${base}/${key}`}>{r.label}</Link></p><h1>Add {r.singular.toLowerCase()}</h1>{aud === 'vendor' && shops.length > 1 && <label className="field">Shop <select value={shop} onChange={e => setShop(e.target.value)}>{shops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}<div className="card pad ws-form"><RecordForm fields={r.create.map(n => r.fields.find(f => f.name === n))} initial={Object.fromEntries(params)} vendorId={shop} submitLabel={`Add ${r.singular.toLowerCase()}`} onCancel={() => go(-1)} submit={async v => { const x = await post(`${url(key)}${aud === 'vendor' ? query({ vendor_id: shop }) : ''}`, v); toast.success('Added'); go(`${base}/${key}/${x.id}`, { replace: true }); }} /></div></>;
}
function Thread({ rows }) { return <ul className="thread">{rows.map(m => <li key={m.id} className={m.internal ? 'internal' : m.from_staff ? 'mine' : ''}><small>{m.author || (m.from_staff ? 'Staff' : 'Customer')}, {dateTime(m.at)}{m.internal && ' · internal note, the customer can’t see it'}</small>{m.body}</li>)}</ul>; }
const HIDE = /^(id|currency|.*_hash|bytes|storage_key|draft_version|live_version|approved_version|search)$/;
export function DetailPage() {
  const { key, id } = useParams(), { find, url, base, resources, aud } = useWorkspace(), r = find(key), state = useApi(r ? `${url(key)}/${id}` : null), toast = useToast(), act = useAction(), [open, setOpen] = useState(null), [preview, setPreview] = useState(null);
  const it = state.data?.item, name = it && (it[r.label_column] || it.number || it.name || r.singular); useTitle(it ? `${name}` : r?.singular);
  if (!r) return <Empty icon="lock" title="You can’t open this section" />;
  const run = async (a, body = {}) => { const x = await post(`${url(key)}/${id}/actions/${a.key}`, body); setOpen(null); toast.success(x.message || `${a.label}: done`); state.reload(); };
  const start = a => { if (a.fields.length || a.confirm || a.tone === 'danger') { act.setError(null); setOpen({ a }); } else act.run(() => run(a)); };
  return <Loaded state={state}>{d => {
    const refs = Object.fromEntries(r.fields.filter(f => f.type === 'ref').map(f => [f.name, f])), named = k => { const b = k.replace(/_id$/, ''); return it[b] || it[`${b}_name`] || it[`${b}_title`] || it[`${b}_number`]; };
    const keys = [...new Set([...r.fields.map(f => f.name), ...r.list, ...Object.keys(d.item)])].filter(k => k in d.item && !HIDE.test(k)).filter(k => !/_id$/.test(k) || refs[k] || columnType(k, r) === 'media').filter(k => !(d.item[k] === null && !r.fields.some(f => f.name === k))).filter(k => !Object.keys(refs).some(f => d.item[f] && ['', '_name', '_title', '_number'].some(s => `${f.replace(/_id$/, '')}${s}` === k) && named(f) === d.item[k]));
    const long = k => ['textarea', 'json'].includes(columnType(k, r)) || (typeof d.item[k] === 'string' && d.item[k].length > 160), avail = r.actions.filter(a => d.actions.includes(a.key));
    const related = resources.map(x => [x, x.fields.find(f => f.type === 'ref' && f.ref === key)]).filter(([x, f]) => f && x.key !== key && x.group);
    return <><p className="crumbs"><Link to={`${base}/${key}`}>{r.label}</Link></p><div className="spread"><h1>{String(name)}</h1>{'status' in d.item && <Value value={d.item.status} type="status" />}</div>{act.error && !open && <Notice tone="bad">{act.error.message}</Notice>}
      <div className="cluster ws-actions">{avail.map(a => <Button key={a.key} tone={a.tone || 'quiet'} busy={act.busy} onClick={() => start(a)}>{a.label}</Button>)}{r.update && <Button tone="quiet" onClick={() => setOpen({ edit: true })}>Edit</Button>}{key === 'content' && aud === 'admin' && <Button tone="quiet" onClick={() => act.run(async () => setPreview(await api(`/admin/content/${id}/preview`)))}>Preview draft</Button>}{key === 'rfqs' && aud === 'admin' && <Button tone="quiet" to={`${base}/rfqs/${id}/conversation`}>Open quotes and messages</Button>}{d.item.asset_ref && <a className="btn btn-quiet" href={`/marketing/templates/${d.item.asset_ref}`} target="_blank" rel="noreferrer">Open template</a>}</div>
      <dl className="ws-facts card pad">{keys.map(k => <div key={k} className={long(k) ? 'ws-wide' : ''}><dt>{columnName(k, r)}</dt><dd>{refs[k] && d.item[k] ? (find(refs[k].ref) && refs[k].ref !== 'staff_lookup' ? <Link to={`${base}/${refs[k].ref}/${d.item[k]}`}>{String(named(k) || 'Open')}</Link> : String(named(k) || '—')) : <Value value={d.item[k]} type={columnType(k, r)} row={d.item} />}</dd></div>)}</dl>
      {d.sections.map((s, i) => <section key={i} className="ws-section"><h2>{s.title}</h2>{s.type === 'thread' ? <Thread rows={s.rows} /> : s.rows.length ? <DataTable caption={s.title} columns={s.columns} rows={s.rows.map(x => ({ currency: d.item.currency, ...x }))} /> : <p className="muted">None yet.</p>}</section>)}
      {related.length > 0 && <section className="ws-section"><h2>Related</h2><div className="cluster">{related.map(([x, f]) => <Button key={x.key} small tone="quiet" to={`${base}/${x.key}?${f.name}=${id}`}>{x.label}</Button>)}</div></section>}
      {open?.edit && <Dialog title={`Edit ${r.singular.toLowerCase()}`} onClose={() => setOpen(null)}><RecordForm fields={r.update.map(n => r.fields.find(f => f.name === n))} item={d.item} vendorId={d.item.vendor_id || (key === 'vendors' ? id : undefined)} submit={async v => { await patch(`${url(key)}/${id}`, v); setOpen(null); toast.success('Saved'); state.reload(); }} /></Dialog>}
      {open?.a && <Dialog title={open.a.label} onClose={() => setOpen(null)}>{open.a.confirm && <p>{open.a.confirm === true ? 'Are you sure?' : open.a.confirm}</p>}{open.a.fields.length ? <RecordForm fields={open.a.fields} tone={open.a.tone === 'danger' ? 'danger' : undefined} submitLabel={open.a.label} initial={d.item} vendorId={d.item.vendor_id} submit={v => run(open.a, v)} /> : <>{act.error && <Notice tone="bad">{act.error.message}</Notice>}<p>This applies to {String(name)}.</p><div className="cluster"><Button tone={open.a.tone} busy={act.busy} onClick={() => act.run(() => run(open.a))}>{open.a.label}</Button><Button tone="quiet" onClick={() => setOpen(null)}>Go back</Button></div></>}</Dialog>}
      {preview && <Dialog title={`Draft: ${preview.title}`} onClose={() => setPreview(null)}><RichText text={preview.body} /></Dialog>}
    </>;
  }}</Loaded>;
}
