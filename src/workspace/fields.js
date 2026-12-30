import React, { useEffect, useId, useRef, useState } from 'react';
import { Button, Check, Field, Notice } from '../components/ui';
import { api, apiUrl, query, uploadFile } from '../lib/api';
import { useAction, useDebounced } from '../lib/useApi';
import { fromMinor, label, toMinor } from '../lib/format';
import { useWorkspace } from './parts';

const pad = n => String(n).padStart(2, '0');
const localInput = v => { if (!v) return ''; const d = new Date(v); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const isPairs = f => f.type === 'json' && ['specs', 'options'].includes(f.name);

/** Record value → what the control holds. */
export function toInput(f, v) {
  if (isPairs(f)) return Array.isArray(v) ? v.map(p => [...p]) : Object.entries(v || {});
  if (f.type === 'bool') return !!v;
  if (v === null || v === undefined) return '';
  switch (f.type) { case 'money': return fromMinor(v); case 'bps': return String(v / 100); case 'datetime': return localInput(v); case 'date': return String(v).slice(0, 10); case 'time': return String(v).slice(0, 5); case 'tags': return v.join(', '); case 'json': return JSON.stringify(v, null, 2); default: return String(v); }
}
/** Control value → what the API expects. Throws a field error when it cannot be read. */
export function fromInput(f, v) {
  const fail = m => { throw Object.assign(new Error(`${f.label}: ${m}`), { fields: { [f.name]: m } }); };
  if (isPairs(f)) { const rows = v.map(([a, b]) => [a.trim(), b.trim()]).filter(([a, b]) => a && b); return f.name === 'options' ? Object.fromEntries(rows) : rows; }
  if (f.type === 'bool') return v;
  const s = String(v).trim(); if (f.type === 'tags') return s ? s.split(',').map(x => x.trim()).filter(Boolean) : []; if (s === '') return null;
  switch (f.type) {
    case 'money': { const n = toMinor(s); return n === null ? fail('Enter an amount, like 250 or 249.50.') : n; }
    case 'bps': { const n = Math.round(Number(s) * 100); return Number.isFinite(n) ? n : fail('Enter a percentage.'); }
    case 'number': { const n = Number(s); return Number.isInteger(n) ? n : fail('Enter a whole number.'); }
    case 'datetime': return new Date(s).toISOString();
    case 'json': try { return JSON.parse(s); } catch { return fail('This isn’t valid JSON. Check brackets, commas and quotes.'); }
    default: return s;
  }
}
/** Search-as-you-type picker for a related record. */
function RefPicker({ field: f, value, onChange, error }) {
  const { aud } = useWorkspace(), id = useId(), [text, setText] = useState(''), [open, setOpen] = useState(false), [items, setItems] = useState([]), [at, setAt] = useState(-1), [failed, setFailed] = useState(false), q = useDebounced(text, 250), known = useRef('');
  useEffect(() => { if (!value) { known.current = ''; setText(t => (open ? t : '')); return; } api(`/lookup/${f.ref}${query({ id: value, as: aud })}`).then(r => { const hit = r.items.find(i => i.id === value); known.current = hit?.label || value; setText(known.current); }, () => setText(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!open) return undefined; let live = true; api(`/lookup/${f.ref}${query({ q: q === known.current ? '' : q, as: aud })}`).then(r => { if (live) { setItems(r.items); setAt(-1); setFailed(false); } }, () => { if (live) { setItems([]); setFailed(true); } }); return () => { live = false; }; }, [q, open, f.ref, aud]);
  const choose = i => { known.current = i.label; setText(i.label); onChange(i.id); setOpen(false); };
  const key = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) setOpen(true); else setAt(n => Math.max(0, Math.min(items.length - 1, n + (e.key === 'ArrowDown' ? 1 : -1)))); } else if (e.key === 'Enter' && open) { e.preventDefault(); if (items[at]) choose(items[at]); } else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } };
  return <div className="ws-ref"><Field label={f.label} required={f.required} hint={f.help} error={error} role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined} autoComplete="off" placeholder="Type to search" value={text} onFocus={() => setOpen(true)} onBlur={() => { setOpen(false); if (text.trim() === '') onChange(''); else setText(known.current); }} onChange={e => { setText(e.target.value); setOpen(true); }} onKeyDown={key} />
    {open && <ul id={id} role="listbox" aria-label={f.label}>{items.map((i, n) => <li key={i.id} id={`${id}-${n}`} role="option" aria-selected={n === at} onMouseDown={e => { e.preventDefault(); choose(i); }}>{i.label}</li>)}{!items.length && <li className="muted" role="option" aria-selected={false} aria-disabled="true">{failed ? 'Couldn’t load the list' : 'Nothing found'}</li>}</ul>}</div>;
}
const ORIGINS = [['photograph', 'A real photograph of the item'], ['illustration', 'An illustration or design'], ['generated', 'Made with AI'], ['uploaded', 'Something else']];
export function MediaPicker({ field: f, value, onChange, error, vendorId }) {
  const act = useAction(), [origin, setOrigin] = useState(''), [alt, setAlt] = useState(''), [file, setFile] = useState(null), { aud } = useWorkspace(), id = useId();
  const up = () => act.run(async () => { const m = await uploadFile(file, { alt, origin, vendor_id: aud === 'vendor' ? vendorId : undefined }); onChange(m.id); setFile(null); });
  return <fieldset className="card pad" style={{ marginBottom: 16 }}><legend className="legend">{f.label}{!f.required && <span className="optional"> (optional)</span>}</legend>{f.help && <p className="hint">{f.help}</p>}{(act.error || error) && <Notice tone="bad">{act.error?.message || [].concat(error)[0]}</Notice>}
    {value && <div className="cluster" style={{ marginBottom: 12 }}><img className="ws-preview" src={apiUrl(`/media/${value}`)} alt="Current file" /><Button small tone="quiet" onClick={() => onChange('')}>Remove</Button></div>}
    <label htmlFor={id}>{value ? 'Replace with' : 'Choose a file'}</label><input id={id} type="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,video/mp4" onChange={e => setFile(e.target.files[0] || null)} />
    {file && <div style={{ marginTop: 12 }}><Field label="Describe it for people who can’t see it" required value={alt} maxLength={300} onChange={e => setAlt(e.target.value)} /><Field as="select" label="What is it?" required value={origin} onChange={e => setOrigin(e.target.value)}><option value="">Choose</option>{ORIGINS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Field><Button small busy={act.busy} disabled={!alt.trim() || !origin} onClick={up}>Upload</Button></div>}</fieldset>;
}
function Pairs({ field: f, value, onChange, error }) { const set = (i, j, t) => onChange(value.map((p, n) => (n === i ? (j ? [p[0], t] : [t, p[1]]) : p))); return <fieldset style={{ marginBottom: 16 }}><legend className="legend">{f.label}<span className="optional"> (optional)</span></legend>{value.map((p, i) => <div key={i} className="ws-pair"><input aria-label={`Name ${i + 1}`} placeholder={f.name === 'options' ? 'Size' : 'Battery'} value={p[0]} onChange={e => set(i, 0, e.target.value)} /><input aria-label={`Value ${i + 1}`} placeholder={f.name === 'options' ? 'Large' : '5000 mAh'} value={p[1]} onChange={e => set(i, 1, e.target.value)} /><Button small tone="quiet" onClick={() => onChange(value.filter((_, n) => n !== i))}>Remove</Button></div>)}<Button small tone="quiet" onClick={() => onChange([...value, ['', '']])}>Add a row</Button>{error && <p className="error">{[].concat(error)[0]}</p>}</fieldset>; }

export function Control({ field: f, value, onChange, error, vendorId }) {
  if (f.type === 'ref') return <RefPicker field={f} value={value} onChange={onChange} error={error} />;
  if (f.type === 'media') return <MediaPicker field={f} value={value} onChange={onChange} error={error} vendorId={vendorId} />;
  if (isPairs(f)) return <Pairs field={f} value={value} onChange={onChange} error={error} />;
  if (f.type === 'bool') return <><Check label={f.label} hint={f.help} checked={value} onChange={e => onChange(e.target.checked)} />{error && <p className="error">{[].concat(error)[0]}</p>}</>;
  const p = { label: f.label, required: f.required, hint: f.type === 'tags' ? f.help || 'Separate with commas.' : f.type === 'bps' ? (/leave empty/i.test(f.help || '') ? 'Leave empty to use the platform default.' : undefined) : f.help, error, value, onChange: e => onChange(e.target.value) };
  if (f.type === 'bps') return <Field {...p} label={`${f.label.replace(/ \(basis points\)/i, '')} (%)`} inputMode="decimal" />;
  if (f.type === 'enum') return <Field as="select" {...p}><option value="">{f.required ? 'Choose' : 'None'}</option>{f.options.map(o => <option key={o} value={o}>{label(o)}</option>)}</Field>;
  if (f.type === 'textarea' || f.type === 'json') return <Field as="textarea" rows={f.name === 'body' ? 16 : 5} spellCheck={f.type !== 'json'} className={f.type === 'json' ? 'ws-code' : ''} {...p} />;
  return <Field {...p} type={{ number: 'number', date: 'date', datetime: 'datetime-local', time: 'time', email: 'email', url: 'url' }[f.type] || 'text'} inputMode={f.type === 'money' ? 'decimal' : undefined} />;
}
/** One form for creating, editing and running actions. Sends only what changed when `item` is given. */
export function RecordForm({ fields, item, initial, submit, submitLabel = 'Save', tone, onCancel, vendorId }) {
  const act = useAction(), [v, set] = useState(() => Object.fromEntries(fields.map(f => [f.name, toInput(f, item ? item[f.name] : initial?.[f.name] ?? (f.type === 'bool' && ['retail_enabled', 'returnable', 'active'].includes(f.name) ? true : undefined))]))), first = useRef(v), ref = useRef(null);
  useEffect(() => { if (act.error) ref.current?.scrollIntoView({ block: 'nearest' }); }, [act.error]);
  const save = e => { e.preventDefault(); act.run(async () => { const out = {}; for (const f of fields) { if (item && JSON.stringify(v[f.name]) === JSON.stringify(first.current[f.name])) continue; const x = fromInput(f, v[f.name]); if (item || x !== null) out[f.name] = x; else if (f.required) throw Object.assign(new Error(`${f.label} is needed.`), { fields: { [f.name]: 'Fill this in.' } }); } if (item && !Object.keys(out).length) throw new Error('You haven’t changed anything.'); await submit(out); }); };
  const wide = f => ['textarea', 'json', 'media', 'bool'].includes(f.type);
  return <form onSubmit={save} noValidate={false}><div ref={ref}>{act.error && <Notice tone="bad">{act.error.message}</Notice>}</div><div className="form-grid">{fields.map(f => <div key={f.name} className={wide(f) ? 'ws-wide' : ''}><Control field={f} vendorId={vendorId} value={v[f.name]} onChange={x => set(s => ({ ...s, [f.name]: x }))} error={act.fields[f.name]} /></div>)}</div><div className="cluster"><Button type="submit" tone={tone} busy={act.busy}>{submitLabel}</Button>{onCancel && <Button tone="quiet" onClick={onCancel}>Cancel</Button>}</div></form>;
}
