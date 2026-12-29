import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Button, Empty, Icon, Loaded, Loading } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../lib/useApi';
import { WorkspaceContext } from './parts';
import { CreatePage, DetailPage, ListPage } from './records';
import Studio from './Studio';
import { AnalyticsPage, IntegrationsPage, Overview, RfqPage, SellerRfqs, SettingsPage, SideLink, SystemPage } from './pages';

/** Staff and seller workspaces are the same screens over different permissions. What appears here comes from the server's list for this person. */
export default function WorkspaceApp({ aud }) {
  const { user, isStaff, isVendor, can, logout } = useAuth(), allowed = aud === 'admin' ? isStaff : isVendor, blocked = aud === 'admin' && user.mfa_required && !user.mfa_enabled, base = aud === 'admin' ? '/admin' : '/seller', meta = useApi(allowed && !blocked ? `/${aud}/meta` : null), [open, setOpen] = useState(false), { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);
  const value = useMemo(() => ({ aud, base, resources: meta.data?.resources || [] }), [aud, base, meta.data]);
  if (!allowed) return <div className="ws-gate"><Empty icon="lock" title={aud === 'admin' ? 'This area is for staff' : 'You don’t have a shop yet'} action={<Button to={aud === 'admin' ? '/' : '/sell'}>{aud === 'admin' ? 'Go to the shop' : 'Apply to sell'}</Button>} /></div>;
  if (blocked) return <Navigate to="/account?setup=mfa" replace />;
  const groups = [...new Set(value.resources.map(r => r.group).filter(Boolean))], here = pathname.split('/')[2], current = value.resources.find(r => r.key === here)?.group;
  return <WorkspaceContext.Provider value={value}><div className="ws"><a className="skip" href="#ws-main">Skip to content</a>
    <header className="ws-top"><button type="button" className="icon-btn ws-menu" aria-expanded={open} aria-controls="ws-nav" aria-label="Sections" onClick={() => setOpen(!open)}><Icon name="bars" /></button><Link to={base} className="ws-brand">ApseShopping <span>{aud === 'admin' ? 'Staff' : 'Seller'}</span></Link><div className="cluster">{aud === 'admin' && isVendor && <Link to="/seller">Seller view</Link>}{aud === 'vendor' && isStaff && <Link to="/admin">Staff view</Link>}<Link to="/">Shop</Link><Link to="/account">{user.name.split(' ')[0]}</Link><button type="button" className="link" onClick={logout}>Sign out</button></div></header>
    <nav id="ws-nav" className={`ws-nav${open ? ' open' : ''}`} aria-label="Sections"><SideLink to={base} end icon="house">Overview</SideLink>{(aud === 'vendor' || can('analytics.read')) && <SideLink to={`${base}/analytics`} icon="chart-line">Reports</SideLink>}{aud === 'vendor' && <SideLink to={`${base}/quotes`} icon="file-invoice">Quote requests</SideLink>}
      {groups.map(g => <details key={`${g}${g === current}`} open={g === current || groups.length < 5}><summary>{g}</summary>{value.resources.filter(r => r.group === g).map(r => <SideLink key={r.key} to={`${base}/${r.key}`}>{r.label}</SideLink>)}</details>)}
      {aud === 'admin' && <>{can('marketing.read') && <SideLink to={`${base}/studio`} icon="palette">Creative studio</SideLink>}{can('settings.manage') && <SideLink to={`${base}/settings`} icon="sliders">Settings</SideLink>}{can('system.read') && <><SideLink to={`${base}/integrations`} icon="plug">Integrations</SideLink><SideLink to={`${base}/system`} icon="heart-pulse">System health</SideLink></>}</>}</nav>
    <main id="ws-main" tabIndex={-1}><Loaded state={meta}>{() => <Routes><Route index element={<Overview />} /><Route path="analytics" element={<AnalyticsPage />} /><Route path="analytics/:area" element={<AnalyticsPage />} />{aud === 'admin' && <><Route path="studio" element={<Studio />} /><Route path="studio/:template" element={<Studio />} /><Route path="settings" element={<SettingsPage />} /><Route path="integrations" element={<IntegrationsPage />} /><Route path="system" element={<SystemPage />} /><Route path="rfqs/:id/conversation" element={<RfqPage />} /></>}{aud === 'vendor' && <><Route path="quotes" element={<SellerRfqs />} /><Route path="quotes/:id" element={<RfqPage />} /></>}<Route path=":key" element={<Keyed><ListPage /></Keyed>} /><Route path=":key/new" element={<Keyed><CreatePage /></Keyed>} /><Route path=":key/:id" element={<Keyed><DetailPage /></Keyed>} /></Routes>}</Loaded></main></div></WorkspaceContext.Provider>;
}
/** Fresh state for each section and record. */
function Keyed({ children }) { const { pathname } = useLocation(); return React.cloneElement(children, { key: pathname }); }
export const WorkspaceFallback = () => <Loading label="Opening the workspace" />;
