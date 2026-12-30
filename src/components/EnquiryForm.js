import React, { useState } from 'react';
import { useAuth, usePrefill } from '../context/AuthContext';
import { post } from '../lib/api';
import { useAction } from '../lib/useApi';
import { Button, Field, Notice } from './ui';
import { CONTACT } from '../content/site';

/** Every enquiry on the site goes through here and becomes a lead for staff. `extra` fields travel in `detail`. */
export default function EnquiryForm({ source, extra = [], submit = 'Send', message = 'Message', messageRequired, company, interest }) {
  const { user } = useAuth(), blank = { name: user?.name || '', email: user?.email || '', phone: user?.phone || '', company: '', message: '', website: '' }, [f, set] = useState(blank), [d, setD] = useState({}), [ref, setRef] = useState(''), act = useAction();
  usePrefill(set, { name: 'name', email: 'email', phone: 'phone' });
  const b = k => ({ value: f[k], onChange: e => set({ ...f, [k]: e.target.value }), error: act.fields[k] });
  if (ref) return <div><Notice tone="good">Sent. Your reference is <strong>{ref}</strong>. We’ll reply by phone or email.</Notice><Button tone="quiet" onClick={() => { setRef(''); set(blank); setD({}); }}>Send another</Button></div>;
  const send = e => { e.preventDefault(); act.run(async () => { const body = Object.fromEntries(Object.entries({ ...f, interest: d.interest || interest }).filter(([, v]) => v)); const detail = Object.fromEntries(extra.filter(x => x.name !== 'interest' && d[x.name]).map(x => [x.name, x.type === 'number' ? Number(d[x.name]) : d[x.name]])); setRef((await post('/enquiries', { source, ...body, detail })).reference); }); };
  return <form onSubmit={send}>
    {act.error && <Notice tone="bad">{act.error.message}{act.error.code === 'not_configured' && <> Call {CONTACT.phone} or email {CONTACT.email} instead.</>}</Notice>}
    <div className="form-grid"><Field label="Your name" required autoComplete="name" maxLength={120} {...b('name')} />{company && <Field label="Business name" required={company === 'required'} autoComplete="organization" maxLength={160} {...b('company')} />}<Field label="Phone or WhatsApp" type="tel" required={!f.email} autoComplete="tel" maxLength={20} {...b('phone')} /><Field label="Email" type="email" required={!f.phone} autoComplete="email" {...b('email')} />
      {extra.map(({ name, label, options, ...p }) => <Field key={name} label={label} maxLength={300} {...p} as={options ? 'select' : 'input'} value={d[name] || ''} onChange={e => setD({ ...d, [name]: e.target.value })}>{options && [<option key="" value="">Choose</option>, ...options.map(o => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>))]}</Field>)}</div>
    <Field as="textarea" label={message} required={messageRequired} maxLength={4000} rows={5} {...b('message')} />
    <div className="sr" aria-hidden="true"><label>Leave this empty<input tabIndex={-1} autoComplete="off" value={f.website} onChange={e => set({ ...f, website: e.target.value })} /></label></div>
    <Button type="submit" busy={act.busy}>{submit}</Button>
  </form>;
}
