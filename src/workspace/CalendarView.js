import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Loaded } from '../components/ui';
import { useApi } from '../lib/useApi';
import { getMarket, label } from '../lib/format';
import { useWorkspace } from './parts';

const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** The state that matters most to someone scanning the month. Always shown as words, never only as colour. */
const stage = i => (i.publishing_status === 'published' ? ['good', 'Published'] : i.publishing_status === 'failed' ? ['bad', 'Failed'] : i.publishing_status === 'awaiting_manual' ? ['warn', 'Post it now'] : i.publishing_status === 'queued' ? ['info', 'Scheduled'] : i.approval_status === 'approved' ? ['info', 'Approved'] : i.approval_status === 'changes_requested' ? ['warn', 'Needs changes'] : i.production_status === 'ready' ? ['info', 'To approve'] : ['plain', label(i.production_status)]);
export default function CalendarView() {
  const { base } = useWorkspace(), [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const days = useMemo(() => { const lead = (month.getDay() + 6) % 7, n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(), cells = Math.ceil((lead + n) / 7) * 7; return Array.from({ length: cells }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i - lead + 1)); }, [month]);
  const s = useApi(`/admin/r/calendar?limit=200&sort=scheduled_for&from=${ymd(days[0])}&to=${ymd(days[days.length - 1])}`, { keep: true }), fmt = o => new Intl.DateTimeFormat(getMarket().locale, o), move = n => setMonth(m => new Date(m.getFullYear(), m.getMonth() + n, 1));
  return <><div className="cluster" style={{ margin: '14px 0' }}><Button small tone="quiet" onClick={() => move(-1)}>Previous month</Button><h2 style={{ margin: 0 }} aria-live="polite">{fmt({ month: 'long', year: 'numeric' }).format(month)}</h2><Button small tone="quiet" onClick={() => move(1)}>Next month</Button></div>
    <Loaded state={s}>{d => { const by = {}; d.items.forEach(i => { (by[ymd(new Date(i.scheduled_for))] ??= []).push(i); }); return <><ol className="ws-cal">{days.map(x => { const k = ymd(x), items = by[k] || []; return <li key={k} className={`${x.getMonth() !== month.getMonth() ? 'other' : ''}${items.length ? '' : ' none'}`}><span className="day"><span className="wd">{fmt({ weekday: 'short' }).format(x)} </span>{x.getDate()}</span>{items.map(i => { const [t, w] = stage(i); return <Link key={i.id} to={`${base}/calendar/${i.id}`} className={`ws-event t-${t}`}><span>{label(i.channel)}</span> {i.headline}<small>{w}</small></Link>; })}</li>; })}</ol>{d.total > d.items.length && <p className="muted">Showing the first {d.items.length} of {d.total}. Use the list for the rest.</p>}{!d.items.length && <p className="muted">Nothing planned this month.</p>}</>; }}</Loaded></>;
}
