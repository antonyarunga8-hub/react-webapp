import React from 'react';
import { useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { Button, Loaded, Pill } from '../components/ui';
import { useApi, useTitle } from '../lib/useApi';
import { date, money } from '../lib/format';

export default function InvoicePage() {
  const { id } = useParams(), s = useApi(`/invoices/${id}`); useTitle(s.data ? `Invoice ${s.data.number}` : 'Invoice');
  return <Layout><div className="wrap section narrow"><Loaded state={s}>{i => { const m = v => money(v, i.currency); return <article className="card pad"><div className="spread"><h1>Invoice {i.number}</h1><Pill value={i.status} /></div><p className="muted">Issued {date(i.issued_at)}{i.paid_at && `, paid ${date(i.paid_at)}`}</p><div className="form-grid"><div><h2>From</h2><p>{i.vendor_name || 'ApseShopping'}{i.vendor_tax_id && <><br />Tax ID {i.vendor_tax_id}</>}<br />{i.seller.address}<br />{i.seller.email}</p></div><div><h2>To</h2><p>{i.buyer_name}{i.address && <><br />{i.address.line1}<br />{i.address.city} {i.address.postal_code}</>}</p></div></div><div className="table-wrap"><table><thead><tr><th>Description</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Amount</th></tr></thead><tbody>{i.lines.map((l, n) => <tr key={n}><td>{l.description}</td><td className="num">{l.qty}</td><td className="num">{m(l.unit_minor)}</td><td className="num">{m(l.total_minor)}</td></tr>)}</tbody></table></div><dl className="sum" style={{ marginTop: 16 }}><div className="total"><dt>Total</dt><dd>{m(i.total_minor)}</dd></div>{i.tax_minor > 0 && <div className="muted"><dt>Includes tax</dt><dd>{m(i.tax_minor)}</dd></div>}</dl>{i.terms && <p>Terms: {i.terms}</p>}<Button tone="quiet" onClick={() => window.print()}>Print or save as PDF</Button></article>; }}</Loaded></div></Layout>;
}
