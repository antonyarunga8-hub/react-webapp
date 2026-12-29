import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import Consent, { PageViews } from './components/Consent';
import PrivateRoute from './components/PrivateRoute';
import { Loading } from './components/ui';
import HomePage from './pages/HomePage';
import { CategoryPage, RetailPage, SearchPage } from './pages/BrowsePages';
import ProductDetailPage from './pages/ProductDetailPage';
import CartPage from './pages/CartPage';

/** Everything past browsing loads when it is first opened, so the shop's first page stays small. */
const part = (load, name) => lazy(() => load().then(m => ({ default: m[name] })));
const Checkout = lazy(() => import('./pages/CheckoutPage')), Orders = lazy(() => import('./pages/MyOrdersPage')), Invoice = lazy(() => import('./pages/InvoicePage')), Workspace = lazy(() => import('./workspace/WorkspaceApp'));
const trade = () => import('./pages/TradePages'), content = () => import('./pages/ContentPages'), auth = () => import('./pages/AuthPages'), account = () => import('./pages/AccountPages'), pay = () => import('./pages/PaymentPages'), services = () => import('./pages/ServicesPages');
const [Wholesale, ImportExport, RequestQuote, Rfq, Sell] = ['WholesalePage', 'ImportExportPage', 'RequestQuotePage', 'RFQDetailPage', 'SellPage'].map(n => part(trade, n));
const [Policy, About, Contact, Help, Blog, Content, Store, Wishlist, Sitemap, NotFound] = ['PolicyPage', 'AboutPage', 'ContactPage', 'HelpPage', 'BlogPage', 'ContentPage', 'StorePage', 'WishlistPage', 'SitemapPage', 'NotFoundPage'].map(n => part(content, n));
const [Login, Register, Forgot, Reset, VerifyEmail, NewsletterConfirm, Unsubscribe] = ['LoginPage', 'RegisterPage', 'ForgotPage', 'ResetPage', 'VerifyEmailPage', 'NewsletterConfirmPage', 'UnsubscribePage'].map(n => part(auth, n));
const [Account, Notifications, SupportList, SupportNew, SupportDetail] = ['AccountPage', 'NotificationsPage', 'SupportListPage', 'SupportNewPage', 'SupportDetailPage'].map(n => part(account, n));
const [PaymentReturn, SandboxPayment] = ['PaymentReturnPage', 'SandboxPaymentPage'].map(n => part(pay, n));
const [Services, ServiceDetail] = ['ServicesPage', 'ServiceDetailPage'].map(n => part(services, n));

const open = { '/': HomePage, '/retail': RetailPage, '/category/:slug': CategoryPage, '/search': SearchPage, '/product-info/:id': ProductDetailPage, '/view-cart': CartPage, '/wishlist': Wishlist, '/wholesale': Wholesale, '/import-export': ImportExport, '/request-quote': RequestQuote, '/services': Services, '/services/:slug': ServiceDetail, '/store/:slug': Store, '/sell': Sell, '/contact-us': Contact, '/about-us': About, '/help': Help, '/blog': Blog, '/policies/:slug': Policy, '/sitemap': Sitemap, '/login': Login, '/register': Register, '/forgot-password': Forgot, '/reset-password': Reset, '/verify-email': VerifyEmail, '/newsletter/confirm': NewsletterConfirm, '/newsletter/unsubscribe': Unsubscribe, '*': NotFound };
const signedIn = { '/checkout': Checkout, '/my-orders': Orders, '/invoice/:id': Invoice, '/rfq/:rfqId': Rfq, '/account': Account, '/notifications': Notifications, '/support': SupportList, '/support/new': SupportNew, '/support/:id': SupportDetail, '/payment/return/:id': PaymentReturn, '/payment/sandbox/:id': SandboxPayment };

export default function App() {
  return (
    <Router>
      <PageViews />
      <Suspense fallback={<Loading />}>
        <Routes>
          {Object.entries(open).map(([path, Page]) => <Route key={path} path={path} element={<Page />} />)}
          {Object.entries(signedIn).map(([path, Page]) => <Route key={path} path={path} element={<PrivateRoute><Page /></PrivateRoute>} />)}
          <Route path="/blog/:slug" element={<Content types={['post', 'guide']} />} />
          <Route path="/p/:slug" element={<Content types={['page', 'landing', 'help']} />} />
          <Route path="/admin/*" element={<PrivateRoute><Workspace key="admin" aud="admin" /></PrivateRoute>} />
          <Route path="/seller/*" element={<PrivateRoute><Workspace key="vendor" aud="vendor" /></PrivateRoute>} />
          <Route path="/cart" element={<Navigate to="/view-cart" replace />} />
        </Routes>
      </Suspense>
      <Consent />
    </Router>
  );
}
