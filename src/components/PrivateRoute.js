import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import Layout from './Layout';
import { ErrorState, Loading } from './ui';

/** Sends guests to sign in and brings them back afterwards. Convenience only: every endpoint checks access itself. */
export default function PrivateRoute({ children }) {
  const { user, ready } = useAuth(), { status, retry } = useConfig(), location = useLocation();
  if (user) return children;
  if (!ready || status === 'loading') return <Layout><Loading /></Layout>;
  if (status !== 'ready') return <Layout><ErrorState error={{ code: status, message: 'We could not reach the shop.' }} retry={retry} /></Layout>;
  return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
}
