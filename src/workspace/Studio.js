import React, { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Field, Notice } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { uploadFile } from '../lib/api';
import { useAction, useTitle } from '../lib/useApi';
import { label } from '../lib/format';
import { TEMPLATES, THEMES, render } from '../marketing/templates';
import { useWorkspace } from './parts';

const WORDS = [['kicker', 'Small line above', 60], ['headline', 'Headline', 110], ['body', 'Detail', 260], ['cta', 'Button', 36]];
const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const toPng = (svg, w, h) => new Promise((yes, no) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(i, 0, 0, w, h); c.toBlob(b => (b ? yes(b) : no(new Error('This browser couldn’t make the picture.'))), 'image/png'); }; i.onerror = () => no(new Error('This browser couldn’t draw the template.')); i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
/** Fill in a brand template and download it. Text sizes itself to fit; colours come from the brand set only. */
export default function Studio() {
  useTitle('Creative studio'); const { template } = useParams(), key = template?.replace(/\.svg$/, ''), { base } = useWorkspace(), go = useNavigate(), t = Object.hasOwn(TEMPLATES, key || '') ? TEMPLATES[key] : null;
  if (t) return <Editor key={key} id={key} t={t} />;
  return <><h1>Creative studio</h1><p className="muted ws-desc">Pick a template, change the words and download it. Use our own photos, and check every price and claim before you post.</p>{[...new Set(Object.values(TEMPLATES).map(x => x.group))].map(g => <section key={g} className="ws-section"><h2>{g}</h2><ul className="ws-templates">{Object.entries(TEMPLATES).filter(([, x]) => x.group === g).map(([k, x]) => <li key={k}><button type="button" onClick={() => go(`${base}/studio/${k}`)}><img src={`/marketing/templates/${k}.svg`} alt="" loading="lazy" /><strong>{x.name}</strong><span className="muted">{x.w} × {x.h}</span></button></li>)}</ul></section>)}</>;
}
function Editor({ id, t }) {
  const { base } = useWorkspace(), { can } = useAuth(), toast = useToast(), act = useAction(), [text, setText] = useState(t.text), [theme, setTheme] = useState(t.theme), [photo, setPhoto] = useState(null), input = useRef(null), takesPhoto = ['photo', 'product', 'cover'].includes(t.layout);
  const svg = useMemo(() => render(id, { text, theme, photo }), [id, text, theme, photo]), src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, blank = takesPhoto && !photo;
  const load = f => act.run(async () => { if (!/^image\/(jpeg|png|webp)$/.test(f.type)) throw new Error('Choose a JPEG, PNG or WebP photo.'); if (f.size > 12e6) throw new Error('That photo is over 12 MB. Choose a smaller one.'); setPhoto(await new Promise((y, n) => { const r = new FileReader(); r.onload = () => y(r.result); r.onerror = () => n(new Error('That photo couldn’t be read.')); r.readAsDataURL(f); })); });
  return <><p className="crumbs"><Link to={`${base}/studio`}>All templates</Link></p><h1>{t.name}</h1><div className="ws-studio"><div><img className={`ws-art${t.h > t.w * 1.6 ? ' tall' : ''}`} src={src} alt={`Preview: ${text.headline}`} /></div><form className="card pad" onSubmit={e => e.preventDefault()}>{act.error && <Notice tone="bad">{act.error.message}</Notice>}
    {WORDS.filter(([k]) => k !== 'cta' || !['cover', 'step'].includes(t.layout)).filter(([k]) => k !== 'body' || t.layout !== 'cover').map(([k, l, max]) => <Field key={k} label={t.layout === 'product' && k === 'cta' ? 'Price' : t.layout === 'step' && k === 'kicker' ? 'Step number' : t.layout === 'list' && k === 'body' ? 'Points, one on each line' : l} optional={false} as={k === 'body' ? 'textarea' : 'input'} maxLength={max} value={text[k]} onChange={e => setText({ ...text, [k]: e.target.value })} />)}
    <Field as="select" label="Colours" optional={false} value={theme} onChange={e => setTheme(e.target.value)}>{Object.keys(THEMES).map(k => <option key={k} value={k}>{{ sun: 'Yellow' }[k] || label(k)}</option>)}</Field>
    {takesPhoto && <div className="field"><label htmlFor="studio-photo">Photo</label><input id="studio-photo" ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => e.target.files[0] && load(e.target.files[0])} /><p className="hint">Our own photo, with permission from anyone in it. It stays on this device until you save.</p></div>}
    {blank && <Notice tone="warn">Add a photo before you download.</Notice>}
    <div className="stack"><Button block busy={act.busy} disabled={blank} onClick={() => act.run(async () => save(await toPng(svg, t.w, t.h), `${id}.png`))}>Download PNG</Button><Button block tone="quiet" onClick={() => save(new Blob([svg], { type: 'image/svg+xml' }), `${id}.svg`)}>Download editable SVG</Button>
      {can('media.manage') && <Button block tone="quiet" busy={act.busy} disabled={blank} onClick={() => act.run(async () => { const b = await toPng(svg, t.w, t.h); await uploadFile(new File([b], `${id}.png`, { type: 'image/png' }), { alt: [text.headline, text.body].filter(Boolean).join('. ').replace(/\n/g, ', ').slice(0, 300), origin: photo ? 'uploaded' : 'illustration', tags: `template,${id}` }); toast.success('Saved to the media library'); })}>Save to media library</Button>}</div></form></div></>;
}
