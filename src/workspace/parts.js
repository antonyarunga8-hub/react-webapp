import React, { createContext, useContext } from 'react';
import { Link } from 'react-router-dom';
import { Pill } from '../components/ui';
import { apiUrl } from '../lib/api';
import { date, dateTime, label, money, number } from '../lib/format';

/** { aud: 'admin'|'vendor', base: '/admin'|'/seller', resources } */
export const WorkspaceContext = createContext(null);
export const useWorkspace = () => { const w = useContext(WorkspaceContext); return { ...w, find: key => w.resources.find(r => r.key === key), url: key => `/${w.aud}/r/${key}` }; };

const NAMES = { is_demo: 'Test listing', low: 'Running low', price_minor: 'Price', cost_minor: 'Cost', sku: 'SKU', csat: 'Rating', url: 'Link', cta_url: 'Link', at: 'When', ip: 'IP address', po_reference: 'Buyer’s PO number' };
export const columnName = (key, r) => NAMES[key] || r?.fields.find(f => f.name === key)?.label || label(key.replace(/_(minor|bps|id|name)$/, ''));
/** Type for a column: what the server says, else what its name says. Money columns always end in _minor. */
export const columnType = (key, r) => r?.columns?.[key] || r?.fields.find(f => f.name === key)?.type || (/_minor$/.test(key) ? 'money' : /_bps$/.test(key) ? 'bps' : /_at$/.test(key) || key === 'at' ? 'datetime' : /^status$|_status$/.test(key) ? 'status' : undefined);
export const isNumeric = t => ['money', 'number', 'percent', 'bps'].includes(t);

export function Value({ value: v, type, row, empty = '—' }) {
  if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return <span className="muted">{empty}</span>;
  switch (type) {
    case 'money': return money(Number(v), row?.currency || undefined);
    case 'number': return typeof v === 'object' ? JSON.stringify(v) : number(Number(v));
    case 'percent': return `${number(Math.round(Number(v) * 10) / 10)}%`;
    case 'bps': return `${number(Number(v) / 100)}%`;
    case 'date': return date(v);
    case 'datetime': return dateTime(v);
    case 'status': case 'enum': return <Pill value={v} />;
    case 'bool': return v ? 'Yes' : 'No';
    case 'flag': return v ? <Pill value="pending">Yes</Pill> : <span className="muted">No</span>;
    case 'image': return <img className="ws-thumb" src={String(v)} alt="" loading="lazy" />;
    case 'media': return <a href={apiUrl(`/media/${v}`)} target="_blank" rel="noreferrer"><img className="ws-thumb" src={apiUrl(`/media/${v}`)} alt="Open the file" onError={e => { e.target.replaceWith('Open the file'); }} /></a>;
    case 'url': return /^https?:/.test(v) ? <a href={v} target="_blank" rel="noopener noreferrer">{v}</a> : String(v);
    case 'tags': return [].concat(v).join(', ');
    default:
      if (typeof v === 'boolean') return v ? 'Yes' : 'No';
      if (Array.isArray(v)) return v.every(x => typeof x !== 'object') ? v.join(', ') : <ul>{v.map((x, i) => <li key={i}>{Array.isArray(x) ? x.join(': ') : typeof x === 'object' ? Object.entries(x).map(([k, y]) => `${label(k)}: ${typeof y === 'object' ? JSON.stringify(y) : y}`).join(', ') : x}</li>)}</ul>;
      if (typeof v === 'object') return Object.entries(v).filter(([, y]) => y !== null && y !== '').map(([k, y]) => <span key={k} className="ws-kv"><span className="muted">{label(k)}</span> {typeof y === 'object' ? JSON.stringify(y) : String(y)}</span>);
      if (typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v)) return dateTime(v);
      return String(v);
  }
}
/** `link(row)` turns the first column into a link. */
export function DataTable({ columns, rows, resource, units, link, caption, sort, onSort, sortable }) {
  const type = c => units?.[c] || columnType(c, resource) || (rows.length && rows.every(r => r[c] === null || typeof r[c] === 'number') ? 'number' : undefined);
  return <div className="table-wrap" tabIndex={0} role="region" aria-label={caption}><table><caption className="sr">{caption}</caption><thead><tr>{columns.map(c => { const s = sort === c ? 'ascending' : sort === `-${c}` ? 'descending' : undefined; return <th key={c} scope="col" className={isNumeric(type(c)) ? 'num' : ''} aria-sort={s}>{onSort && sortable(c) ? <button type="button" className="ws-sort" onClick={() => onSort(s === 'ascending' ? `-${c}` : c)}>{columnName(c, resource)}<span aria-hidden="true">{s ? (s === 'ascending' ? ' ↑' : ' ↓') : ''}</span></button> : columnName(c, resource)}</th>; })}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={r.id || i}>{columns.map((c, j) => { const v = <Value value={r[c]} type={type(c)} row={r} empty={j === 0 && link ? 'Open' : '—'} />, long = typeof r[c] === 'string' && r[c].length > 70; return <td key={c} className={isNumeric(type(c)) ? 'num' : long ? 'ws-long' : ''}>{j === 0 && link ? <Link to={link(r)}>{v}</Link> : v}</td>; })}</tr>)}</tbody></table></div>;
}
