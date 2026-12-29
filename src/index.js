import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fortawesome/fontawesome-free/css/all.min.css';
import './App.css';
import App from './App';
import { ConfigProvider } from './context/ConfigContext';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { ToastProvider } from './context/ToastContext';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ConfigProvider><AuthProvider><CartProvider><WishlistProvider><ToastProvider><App /></ToastProvider></WishlistProvider></CartProvider></AuthProvider></ConfigProvider>
  </React.StrictMode>
);

// Installable, with an honest offline page. It never stores prices, orders or account data (see public/sw.js).
if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
