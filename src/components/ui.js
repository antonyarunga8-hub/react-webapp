import React, { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { label as say, tone } from '../lib/format';

export const Icon = ({ name, brand }) => <i className={`${brand ? 'fab' : 'fas'} fa-${name}`} aria-hidden="true" />;
export const Pill = ({ value, children }) => <span className={`pill pill-${tone(value)}`}>{children || say(value)}</span>;
export function Button({ to, tone: t = 'primary', busy, small, block, className = '', children, ...p }) {
  const cls = `btn btn-${t}${small ? ' btn-small' : ''}${block ? ' btn-block' : ''} ${className}`.trim();
  if (to) return <Link to={to} className={cls} {...p}>{children}</Link>;
  return <button type="button" {...p} className={cls} disabled={busy || p.disabled} aria-busy={busy || undefined}>{busy ? 'Working…' : children}</button>;
}
export function Notice({ tone: t = 'info', children }) { return children ? <div className={`notice notice-${t}`} role={t === 'bad' ? 'alert' : 'status'}>{children}</div> : null; }

/** Label, control, hint and error, wired together for screen readers. */
export function Field({ label, hint, error, as: As = 'input', children, className = '', ...p }) {
  const auto = useId(), id = p.id || auto, msg = Array.isArray(error) ? error[0] : error;
  const described = [hint && `${id}-h`, msg && `${id}-e`].filter(Boolean).join(' ') || undefined;
  const props = { id, 'aria-invalid': msg ? true : undefined, 'aria-describedby': described, ...p };
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}{!p.required && !p.disabled && p.optional !== false && <span className="optional"> (optional)</span>}</label>
      {(() => { const { optional, ...rest } = props; return As === 'select' ? <select {...rest}>{children}</select> : <As {...rest} />; })()}
      {hint && <p className="hint" id={`${id}-h`}>{hint}</p>}
      {msg && <p className="error" id={`${id}-e`}>{msg}</p>}
    </div>
  );
}
export const Check = ({ label, hint, ...p }) => <label className="check"><input type="checkbox" {...p} /><span>{label}{hint && <small>{hint}</small>}</span></label>;

export function Empty({ icon = 'box-open', title, children, action }) { return <div className="empty"><Icon name={icon} /><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>; }
export function Loading({ label = 'Loading' }) { return <div className="loading" role="status"><span className="spinner" />{label}…</div>; }
export function ErrorState({ error, retry }) {
  if (error?.status === 404 && error.code !== 'not_configured') return <Empty icon="magnifying-glass" title="We can’t find that">It may have been removed, or the link is wrong.</Empty>;
  return <Empty icon="plug-circle-xmark" title={error?.code === 'not_configured' ? 'This part of the shop isn’t open yet' : 'That didn’t load'} action={retry && <Button onClick={retry}>Try again</Button>}>{error?.code === 'not_configured' ? 'Call or message us and we’ll help you directly.' : error?.message}</Empty>;
}
/** Renders children(data) once loaded, otherwise the right waiting or failure state. */
export function Loaded({ state, children, label }) { if (state.data) return children(state.data); if (state.error) return <ErrorState error={state.error} retry={state.reload} />; return <Loading label={label} />; }

export function Dialog({ title, onClose, children, side }) {
  const ref = useRef(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement, el = ref.current;
    (el.querySelector('input:not([type=hidden]),select,textarea') || el).focus();
    const key = e => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); }
      if (e.key === 'Tab') { const f = [...el.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),select,textarea')]; if (!f.length) return; const [a, z] = [f[0], f[f.length - 1]]; if (e.shiftKey && (document.activeElement === a || document.activeElement === el)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    };
    el.addEventListener('keydown', key); document.body.style.overflow = 'hidden';
    return () => { el.removeEventListener('keydown', key); document.body.style.overflow = ''; before?.focus?.(); };
  }, []);
  return <div className={`scrim${side ? ' scrim-side' : ''}`} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div className={side ? 'drawer' : 'dialog'} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}><header><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="xmark" /></button></header>{children}</div></div>;
}
export function Tabs({ tabs, value, onChange, label }) {
  const move = e => { const i = tabs.findIndex(t => t[0] === value), n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null; if (n === null) return; const t = tabs[(n + tabs.length) % tabs.length]; onChange(t[0]); e.currentTarget.children[(n + tabs.length) % tabs.length].focus(); };
  return <div className="tabs" role="tablist" aria-label={label} onKeyDown={move}>{tabs.map(([k, l]) => <button type="button" role="tab" key={k} aria-selected={k === value} tabIndex={k === value ? 0 : -1} onClick={() => onChange(k)}>{l}</button>)}</div>;
}
export function PageHead({ title, children, crumbs, tone: t }) { return <header className={`page-head${t ? ` head-${t}` : ''}`}><div className="wrap">{crumbs && <nav className="crumbs" aria-label="Breadcrumb">{crumbs.map(([l, to], i) => <React.Fragment key={l}>{i > 0 && <span aria-hidden="true"> / </span>}{to ? <Link to={to}>{l}</Link> : <span aria-current="page">{l}</span>}</React.Fragment>)}</nav>}<h1>{title}</h1>{children}</div></header>; }
export function Pager({ total, limit, offset, onChange }) { if (total <= limit) return null; return <nav className="pager" aria-label="Pages"><Button tone="quiet" small disabled={!offset} onClick={() => onChange(Math.max(0, offset - limit))}>Previous</Button><span>{offset + 1}–{Math.min(offset + limit, total)} of {total}</span><Button tone="quiet" small disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>Next</Button></nav>; }
/** Plain-text pages from the CMS: headings, lists, bold and links. Never injects HTML. */
export function RichText({ text }) {
  const inline = s => s.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\((?:https?:\/\/|\/)[^)\s]+\))/g).map((p, i) => { const l = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(p); if (l) return l[2][0] === '/' && l[2][1] !== '/' ? <Link key={i} to={l[2]}>{l[1]}</Link> : <a key={i} href={l[2]} rel="noopener noreferrer">{l[1]}</a>; return p.startsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : p; });
  return <div className="prose">{String(text || '').split(/\n{2,}/).map((b, i) => { const h = /^(#{1,3}) (.*)$/.exec(b.trim()); if (h) { const H = h[1].length === 3 ? 'h3' : 'h2'; return <H key={i}>{inline(h[2])}</H>; } const ls = b.trim().split('\n'); if (ls.every(l => /^[-*] /.test(l))) return <ul key={i}>{ls.map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul>; return b.trim() ? <p key={i}>{ls.map((l, j) => <React.Fragment key={j}>{j > 0 && <br />}{inline(l)}</React.Fragment>)}</p> : null; })}</div>;
}
