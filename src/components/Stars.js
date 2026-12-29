import React from 'react';

/** Average of real, published customer reviews. Shows nothing until there is one. */
export default function Stars({ value, count, size = 14 }) {
  if (!count || value === null || value === undefined) return null;
  const v = Number(value);
  return <span className="stars" style={{ fontSize: size }} role="img" aria-label={`${v.toFixed(1)} out of 5 from ${count} review${count === 1 ? '' : 's'}`}>{[1, 2, 3, 4, 5].map(i => <i key={i} aria-hidden="true" className={v >= i - 0.25 ? 'fas fa-star' : v >= i - 0.75 ? 'fas fa-star-half-stroke' : 'far fa-star'} />)}<span aria-hidden="true"> {v.toFixed(1)} ({count})</span></span>;
}
