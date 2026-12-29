import React, { useEffect, useRef, useState } from 'react';
import { date } from '../lib/format';
import { DataTable, Value } from './parts';

const nice = max => { if (max <= 0) return 1; const p = 10 ** Math.floor(Math.log10(max)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(v => v >= max); };
const compact = (v, unit) => { const n = unit === 'money' ? v / 100 : v; return new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(n); };
/** One series over time: a 2px line on a light wash, with a crosshair. The same numbers are in a table below it. */
export default function Chart({ series }) {
  const { title, unit, rows } = series, box = useRef(null), [w, setW] = useState(720), [at, setAt] = useState(null), H = 230, L = 58, R = 14, T = 14, B = 30;
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width))); o.observe(box.current); return () => o.disconnect(); }, []);
  const pts = rows.map(r => ({ x: r.x, y: Number(r.y) })), empty = !pts.some(p => p.y), top = nice(Math.max(...pts.map(p => p.y), 0)), X = i => L + (pts.length < 2 ? 0 : (i * (w - L - R)) / (pts.length - 1)), Y = v => T + (H - T - B) * (1 - v / top);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join(''), ticks = [0, top / 2, top], every = Math.max(1, Math.ceil(pts.length / Math.max(2, Math.floor(w / 110))));
  const move = x => setAt(Math.max(0, Math.min(pts.length - 1, Math.round(((x - box.current.getBoundingClientRect().left - L) / (w - L - R)) * (pts.length - 1)))));
  const key = e => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); setAt(a => Math.max(0, Math.min(pts.length - 1, (a ?? pts.length) + (e.key === 'ArrowRight' ? 1 : -1)))); } };
  return <figure className="ws-chart card pad"><figcaption>{title}</figcaption><div ref={box} className={`ws-plot${empty ? ' is-empty' : ''}`} style={{ height: H }}>
    {empty ? <p className="muted">Nothing recorded in this period.</p> : <svg width={w} height={H} role="img" tabIndex={0} aria-label={`${title}. Use the arrow keys to read each day, or open the table below.`} onPointerMove={e => move(e.clientX)} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
      {ticks.map(t => <g key={t}><line x1={L} x2={w - R} y1={Y(t)} y2={Y(t)} className="grid-line" /><text x={L - 8} y={Y(t) + 4} textAnchor="end">{compact(t, unit)}</text></g>)}
      {pts.map((p, i) => (i % every === 0 ? <text key={p.x} x={X(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i > pts.length - 2 ? 'end' : 'middle'}>{date(p.x).replace(/ \d{4}$/, '')}</text> : null))}
      <path d={`${line}L${X(pts.length - 1)},${Y(0)}L${X(0)},${Y(0)}Z`} className="wash" /><path d={line} className="mark" />
      {at !== null && <><line x1={X(at)} x2={X(at)} y1={T} y2={Y(0)} className="cross" /><circle cx={X(at)} cy={Y(pts[at].y)} r={5} className="dot" /></>}</svg>}
    {at !== null && !empty && <div className="ws-tip" role="status" style={{ left: Math.min(w - 150, Math.max(0, X(at) - 70)) }}><strong><Value value={pts[at].y} type={unit} /></strong><span>{date(pts[at].x)}</span></div>}</div>
    {!empty && <details><summary>Show as a table</summary><DataTable caption={title} columns={['day', 'value']} units={{ day: 'date', value: unit }} rows={pts.map(p => ({ day: p.x, value: p.y }))} /></details>}</figure>;
}
