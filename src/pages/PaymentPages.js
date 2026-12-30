import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { Button, Empty, ErrorState, Loading, Notice } from '../components/ui';
import { useCart } from '../context/CartContext';
import { api, post } from '../lib/api';
import { useAction, useTitle } from '../lib/useApi';
import { money } from '../lib/format';

/** Coming back from the provider proves nothing. This asks our server, which asks the provider. */
export function PaymentReturnPage() {
  useTitle('Payment');
  const { id } = useParams(), [query] = useSearchParams(), { refresh } = useCart(), [p, setP] = useState(null), [error, setError] = useState(null), [tries, setTries] = useState(0);
  const waiting = !p || p.status === 'pending';
  useEffect(() => {
    if (p && p.status !== 'pending') { refresh(); return undefined; }
    if (tries >= 20) return undefined;
    let live = true;
    const t = setTimeout(() => api(`/payments/${id}`).then(x => { if (live) { setP(x); setError(null); setTries(n => n + 1); } }, e => { if (live) { setError(e); if (e.status !== 404 && e.status !== 401) setTries(n => n + 1); } }), tries === 0 ? 0 : Math.min(2000 + tries * 500, 8000));
    return () => { live = false; clearTimeout(t); };
  }, [id, p, tries, refresh]);
  const app = query.get('app') === '1', appLink = `apse://payment/return/${id}`;
  useEffect(() => { if (app && !waiting) window.location.assign(appLink); }, [app, waiting, appLink]);
  const back = p?.order_id ? `/my-orders?order=${p.order_id}` : p?.invoice_id ? '/my-orders?tab=invoices' : '/my-orders';
  let view;
  if (app) view = <Empty icon="mobile-screen" title="Return to the app" action={<a className="btn btn-primary" href={appLink}>Open the app</a>}>Your payment result will appear there. {p?.status === 'succeeded' && 'We’ve received your payment.'}</Empty>;
  else if (error && !p && (error.status === 404 || tries >= 20)) view = <ErrorState error={error} retry={() => setTries(0)} />;
  else if (waiting && tries < 20) view = <Loading label="Checking your payment with the provider" />;
  else if (waiting) view = <Empty icon="hourglass-half" title="Your payment is still being confirmed" action={<div className="cluster" style={{ justifyContent: 'center' }}><Button onClick={() => setTries(0)}>Check again</Button><Button to={back} tone="quiet">View order</Button></div>}>Please don’t pay again. We’ll update the order as soon as the provider answers.</Empty>;
  else if (p.status === 'succeeded') view = <Empty icon="circle-check" title="Payment received" action={<Button to={back}>View details</Button>}>{money(p.amount_minor, p.currency)} paid.</Empty>;
  else view = <Empty icon="circle-exclamation" title="The payment didn’t go through" action={<Button to={back}>{p.order_id ? 'Go to the order to try again' : 'Go to your invoices to try again'}</Button>}>{p.failure_reason || 'Nothing was charged.'}</Empty>;
  return <Layout>{view}</Layout>;
}
/** Development only: the server refuses this in production. */
export function SandboxPaymentPage() {
  const { id } = useParams(), act = useAction(), finish = outcome => act.run(async () => { await post(`/dev/sandbox-payments/${id}`, { outcome }); window.location.assign(`/payment/return/${id}`); });
  useTitle('Sandbox payment');
  return <Layout><div className="wrap section tight"><div className="card pad"><h1>Sandbox payment</h1><Notice tone="warn">Test page. No money moves.</Notice>{act.error && <Notice tone="bad">{act.error.message}</Notice>}<div className="cluster"><Button busy={act.busy} onClick={() => finish('succeeded')}>Simulate success</Button><Button tone="danger" busy={act.busy} onClick={() => finish('failed')}>Simulate failure</Button></div></div></div></Layout>;
}
