import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { consent, setConsent, track, utm } from '../lib/analytics';
import { Button } from './ui';

export function PageViews() {
  const { pathname } = useLocation();
  useEffect(() => { utm(); }, []);
  useEffect(() => { track('page_view'); window.scrollTo(0, 0); }, [pathname]);
  return null;
}
/** Asks once. Both answers are one tap and equally easy. */
export default function Consent() {
  const [answer, set] = useState(consent);
  useEffect(() => { const f = () => set(consent()); window.addEventListener('apse:consent', f); return () => window.removeEventListener('apse:consent', f); }, []);
  if (answer) return null;
  const say = v => { setConsent(v); set(v); if (v === 'yes') track('page_view'); };
  return <aside className="consent" aria-label="Visit statistics"><p>May we count your visit to see which pages are useful? We don’t share it or use it for ads.</p><div><Button small onClick={() => say('yes')}>Allow</Button><Button small tone="quiet" onClick={() => say('no')}>No thanks</Button></div></aside>;
}
