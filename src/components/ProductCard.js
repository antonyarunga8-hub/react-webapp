import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useToast } from '../context/ToastContext';
import { money } from '../lib/format';
import { Button, Icon } from './ui';
import Stars from './Stars';

export function ProductImage({ product, eager }) {
  const [broken, setBroken] = useState(false);
  return product.image_url && !broken ? <img src={product.image_url} alt="" loading={eager ? 'eager' : 'lazy'} onError={() => setBroken(true)} /> : <span className="emoji" aria-hidden="true">{product.emoji || '🛍️'}</span>;
}
export function Price({ v, size }) {
  const off = v?.compare_at_minor > v?.price_minor ? Math.round((1 - v.price_minor / v.compare_at_minor) * 100) : 0;
  return <p className={`price${size === 'big' ? ' price-big' : ''}`}><strong>{money(v?.price_minor)}</strong>{off > 0 && <><s><span className="sr">Was </span>{money(v.compare_at_minor)}</s><span className="off">{off}% off</span></>}</p>;
}
export function SaveButton({ product }) {
  const { has, toggle } = useWishlist(), toast = useToast(), saved = has(product.id);
  if (product.preview) return null;
  return <button type="button" className={`save${saved ? ' is-on' : ''}`} aria-pressed={saved} aria-label={`Save ${product.name}`} onClick={async () => { try { toast.success(await toggle(product.id) ? 'Saved' : 'Removed from saved items'); } catch (e) { toast.error(e.message); } }}><i className={`${saved ? 'fas' : 'far'} fa-heart`} aria-hidden="true" /></button>;
}
export default function ProductCard({ product: p }) {
  const { add } = useCart(), toast = useToast(), [busy, setBusy] = useState(false), v = p.default_variant, to = `/product-info/${p.slug}`;
  const buy = async () => { setBusy(true); try { await add(v.id, 1, p); toast.success('Added to your cart'); } catch (e) { toast.error(e.message); } finally { setBusy(false); } };
  return (
    <article className="card product-card">
      <Link to={to} className="thumb" tabIndex={-1} aria-hidden="true"><ProductImage product={p} /></Link>
      <SaveButton product={p} />
      <div className="card-body">
        <h3><Link to={to}>{p.name}</Link></h3>
        {p.vendor_name && <p className="muted">{p.vendor_name}</p>}
        <Stars value={p.rating_avg} count={p.rating_count} size={12} />
        {p.wholesale ? <p className="price"><strong>{money(p.wholesale.price_minor)}</strong><span className="muted">from {p.wholesale.moq} units</span></p> : <Price v={v} />}
        {p.image_is_illustration && <p className="muted">Illustration, not a photograph</p>}
        {p.is_demo && <p className="muted">Test listing</p>}
      </div>
      <div className="card-foot">
        {p.preview ? <Button to={to} tone="quiet" block>View details</Button>
          : p.available < 1 ? <Button tone="quiet" block disabled>Out of stock</Button>
            : p.variant_count > 1 || p.wholesale ? <Button to={to} tone="dark" block>Choose options</Button>
              : <Button tone="dark" block busy={busy} onClick={buy}><Icon name="cart-shopping" /> Add to cart</Button>}
      </div>
    </article>
  );
}
export const ProductGrid = ({ items }) => <div className="grid products">{items.map(p => <ProductCard key={p.id} product={p} />)}</div>;
