// Brand templates, drawn as SVG. The studio in the staff workspace and the files in public/marketing/templates both come from here.
export const THEMES = {
  blue: { bg: ['#1f55a8', '#2e6dce'], ink: '#ffffff', soft: '#dbe8fb', chip: '#ffffff', chipInk: '#1f55a8', shape: '#ffffff' },
  navy: { bg: ['#0f1c33', '#0f3460'], ink: '#ffffff', soft: '#c9d6ea', chip: '#ffffff', chipInk: '#0f3460', shape: '#7fb0ff' },
  green: { bg: ['#0d4a2b', '#17764a'], ink: '#ffffff', soft: '#cfeadb', chip: '#ffffff', chipInk: '#0d4a2b', shape: '#ffffff' },
  light: { bg: ['#ffffff', '#eef4fd'], ink: '#14243c', soft: '#48566a', chip: '#1f55a8', chipInk: '#ffffff', shape: '#2e6dce' },
  sun: { bg: ['#ffd25e', '#ffbe2e'], ink: '#1c2430', soft: '#3f3310', chip: '#1c2430', chipInk: '#ffffff', shape: '#1c2430' },
};
const T = (name, group, w, h, theme, layout, text) => ({ name, group, w, h, theme, layout, text });
export const TEMPLATES = {
  'post-square': T('Square post', 'Posts', 1080, 1080, 'blue', 'statement', { kicker: 'ApseShopping, Hubli', headline: 'Say one thing clearly', body: 'Add a short line of detail here.', cta: 'Find out more' }),
  'post-portrait': T('Portrait post', 'Posts', 1080, 1350, 'blue', 'statement', { kicker: 'ApseShopping, Hubli', headline: 'Say one thing clearly', body: 'Add a short line of detail here.', cta: 'Find out more' }),
  'x-post': T('X image', 'Posts', 1600, 900, 'light', 'statement', { kicker: 'ApseShopping', headline: 'Repeat the main point of the post', body: '', cta: '' }),
  landscape: T('LinkedIn, Facebook and link image', 'Posts', 1200, 628, 'blue', 'statement', { kicker: 'ApseShopping', headline: 'A point worth stopping for', body: 'One line of detail.', cta: '' }),
  'landscape-green': T('Link image, wholesale', 'Posts', 1200, 628, 'green', 'statement', { kicker: 'Trade accounts', headline: 'Trade prices for verified businesses', body: '', cta: 'Apply online' }),
  'landscape-navy': T('Link image, import and export', 'Posts', 1200, 628, 'navy', 'statement', { kicker: 'Import and export', headline: 'Questions to ask before you import', body: '', cta: 'Ask us' }),
  'photo-square': T('Photo, square', 'Photo', 1080, 1080, 'blue', 'photo', { kicker: 'In the shop', headline: 'Who or what this is', body: '', cta: '' }),
  'photo-portrait': T('Photo, portrait', 'Photo', 1080, 1350, 'blue', 'photo', { kicker: 'In the shop', headline: 'Who or what this is', body: '', cta: '' }),
  product: T('Product', 'Photo', 1080, 1350, 'light', 'product', { kicker: 'In stock at our Hubli shop', headline: 'Product name', body: 'One useful fact about it.', cta: '₹ price' }),
  story: T('Story and WhatsApp status', 'Stories and reels', 1080, 1920, 'blue', 'statement', { kicker: 'ApseShopping, Hubli', headline: 'One line people can read in two seconds', body: '', cta: 'Message 8073667950' }),
  'story-green': T('Story, wholesale', 'Stories and reels', 1080, 1920, 'green', 'statement', { kicker: 'For shop owners', headline: 'Trade prices for verified businesses', body: '', cta: 'Apply on our site' }),
  'reel-cover': T('Reel and TikTok cover', 'Stories and reels', 1080, 1920, 'navy', 'cover', { kicker: 'Quick tip', headline: 'What the video shows', body: '', cta: '' }),
  'youtube-thumbnail': T('YouTube thumbnail', 'Stories and reels', 1280, 720, 'sun', 'cover', { kicker: 'How to', headline: 'Four words or fewer', body: '', cta: '' }),
  'carousel-cover': T('Carousel cover', 'Carousel', 1080, 1350, 'blue', 'statement', { kicker: 'Save this for later', headline: 'What the reader will learn', body: '', cta: 'Swipe' }),
  'carousel-step': T('Carousel step', 'Carousel', 1080, 1350, 'light', 'step', { kicker: '1', headline: 'The step in a few words', body: 'What to do, in one or two short sentences.', cta: '' }),
  'carousel-end': T('Carousel last frame', 'Carousel', 1080, 1350, 'navy', 'statement', { kicker: 'ApseShopping, Hubli', headline: 'What to do next', body: 'Harsha Residency, Devangpeth Road. Monday to Saturday, 9 to 6.', cta: 'Visit our site' }),
  'wholesale-promo': T('Wholesale', 'Campaigns', 1080, 1350, 'green', 'list', { kicker: 'Trade accounts', headline: 'Buying for your shop or office?', body: 'Apply online\nWe check your business\nSee trade prices and minimums', cta: 'Apply for a trade account' }),
  'vendor-recruitment': T('Seller recruitment', 'Campaigns', 1080, 1350, 'sun', 'list', { kicker: 'Sell with us', headline: 'Make it, sell it or fix it?', body: 'Your products and stock in one place\nQuote on buyers’ requests\nClear statements', cta: 'Apply to sell' }),
  'service-promo': T('Service', 'Campaigns', 1080, 1350, 'navy', 'photo', { kicker: 'Services', headline: 'Repair it before you replace it', body: '', cta: 'Request a quote' }),
  'email-banner': T('Email banner', 'Email and website', 1200, 400, 'blue', 'statement', { kicker: '', headline: 'What this email is about', body: '', cta: '' }),
  'landing-hero': T('Website banner', 'Email and website', 1920, 700, 'blue', 'statement', { kicker: 'ApseShopping, Hubli', headline: 'Your local store for products and services', body: 'Buy for yourself, stock your business, or ask us to find it.', cta: '' }),
  'landing-hero-green': T('Website banner, wholesale', 'Email and website', 1920, 700, 'green', 'statement', { kicker: 'Trade accounts', headline: 'Trade prices for verified businesses', body: '', cta: '' }),
  'facebook-cover': T('Facebook cover', 'Email and website', 1640, 624, 'blue', 'statement', { kicker: 'Harsha Residency, Hubli', headline: 'Retail, wholesale and services', body: '', cta: '' }),
};
const FONT = "'Segoe UI', 'Helvetica Neue', Roboto, Arial, 'Noto Sans Devanagari', 'Noto Sans Kannada', sans-serif";
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const width = s => [...s].reduce((n, c) => n + (/[iIljt.,:;'’|! ]/.test(c) ? 0.31 : /[mwMW@%]/.test(c) ? 0.92 : /[A-Z₹]/.test(c) ? 0.69 : c.charCodeAt(0) > 0x2fff ? 1 : 0.56), 0);
function wrap(text, size, max) { const out = []; for (const para of String(text).split('\n')) { let line = ''; for (const w of para.split(/\s+/).filter(Boolean)) { const t = line ? `${line} ${w}` : w; if (line && width(t) * size > max) { out.push(line); line = w; } else line = t; } if (line) out.push(line); } return out; }
/** Largest size at which the text fits the box. */
function fit(text, max, maxH, big, small, lead) { for (let s = big; s > small; s -= 2) { const l = wrap(text, s, max); if (l.length * s * lead <= maxH && l.every(x => width(x) * s <= max)) return [s, l]; } return [small, wrap(text, small, max)]; }
const text = (id, lines, x, y, size, lead, fill, weight, anchor) => (lines.length ? `<text id="${id}" x="${x}" y="${Math.round(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}"${anchor ? ` text-anchor="${anchor}"` : ''}${weight > 600 ? ' letter-spacing="-0.01em"' : ''}>${lines.map((l, i) => `<tspan x="${x}"${i ? ` dy="${Math.round(size * lead)}"` : ''}>${esc(l)}</tspan>`).join('')}</text>` : '');
const mark = (x, y, s, fill, ink) => `<g id="mark" transform="translate(${x} ${y}) scale(${s / 512})"><path d="M148 190h216l22 196a26 26 0 0 1-26 30H152a26 26 0 0 1-26-30z" fill="${fill}"/><path d="M190 214v-38a66 66 0 0 1 132 0v38" fill="none" stroke="${fill}" stroke-width="26" stroke-linecap="round"/><path d="M208 366l48-116 48 116M224 330h64" fill="none" stroke="${ink}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const chip = (label, x, y, size, t) => { if (!label) return ''; const w = Math.round(width(label) * size + size * 1.9), h = Math.round(size * 2.1); return `<g id="action"><rect x="${x}" y="${Math.round(y)}" width="${w}" height="${h}" rx="${h / 2}" fill="${t.chip}"/>${text('cta', [label], x + w / 2, y + h * 0.66, size, 1, t.chipInk, 700, 'middle')}</g>`; };
const slot = (photo, x, y, w, h, id) => (photo ? `<image id="photo" href="${esc(photo)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid ${id === 'product' ? 'meet' : 'slice'}"/>` : `<g id="photo-slot"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#c8d2df"/>${text('photo-note', wrap('Put our own photo here', Math.round(w / 22), w * 0.7), x + w / 2, y + h / 2, Math.round(w / 22), 1.3, '#3b485a', 600, 'middle')}</g>`);

/** Draws one template. `text` and `theme` override the starting values; `photo` is a data URL. */
export function render(key, { text: over = {}, theme, photo } = {}) {
  const t = TEMPLATES[key], c = THEMES[theme || t.theme], s = { ...t.text, ...over }, { w, h, layout } = t, m = Math.round(Math.min(w, h) * (h < 500 ? 0.12 : 0.085)), tall = h / w > 1.6, wide = w / h > 1.4, id = `bg-${key}`;
  // Phones cover the top and bottom of a story with their own controls, so keep words out of there.
  const top = tall ? 270 : m, bottom = tall ? h - 380 : h - m, base = Math.min(w, h), logo = Math.round(base * (h < 500 ? 0.2 : 0.12)), small = Math.round(base * (w / h > 2.2 ? 0.055 : wide ? 0.042 : 0.034)); let body = '';
  const backdrop = `<rect id="background" width="${w}" height="${h}" fill="url(#${id})"/>`;
  if (layout === 'statement' || layout === 'list') {
    const textW = wide ? w * 0.62 : w - m * 2, chipH = s.cta ? small * 1.15 * 2.1 + m * 0.55 : 0, kickH = s.kicker ? small * 1.9 : 0, room = bottom - top - (wide ? 0 : logo * 1.25) - chipH - kickH, items = layout === 'list' ? s.body.split('\n').filter(Boolean) : null;
    const bs = Math.round(small * (wide ? 1.05 : 1.2)), bl = items ? items.map(i => wrap(i, bs, textW - bs * 2)) : wrap(s.body, bs, textW), bh = items ? bl.reduce((n, l) => n + l.length * bs * 1.35 + bs * 0.75, bs * 0.7) : bl.length ? bl.length * bs * 1.4 + bs * 0.9 : 0;
    const [hs, hl] = fit(s.headline, textW, room - bh, Math.round(base * (wide ? 0.155 : 0.128)), 28, 1.08), block = kickH + hl.length * hs * 1.08 + bh + chipH; let y = wide ? top + (bottom - top - block) / 2 : bottom - block;
    if (s.kicker) { body += text('kicker', [s.kicker], m, y + small, small, 1, c.soft, 600); y += kickH; } body += text('headline', hl, m, y + hs * 0.82, hs, 1.08, c.ink, 800); y += hl.length * hs * 1.08;
    if (items) { y += bs * 0.7; bl.forEach((l, i) => { body += `<circle cx="${m + bs * 0.45}" cy="${Math.round(y + bs * 0.52)}" r="${bs * 0.42}" fill="${c.chip}"/>${text(`item-${i + 1}`, l, m + bs * 1.6, y + bs * 0.86, bs, 1.35, c.ink, 500)}`; y += l.length * bs * 1.35 + bs * 0.75; }); } else if (bl.length) { body += text('body', bl, m, y + bs * 1.35, bs, 1.4, c.soft, 400); y += bh; }
    body += chip(s.cta, m, y + m * 0.5, Math.round(small * 1.15), c);
    // One oversized bag shape off the edge ties the set together.
    const big = Math.round((wide ? h : w) * (wide ? 1.25 : 0.95)), art = `<g opacity=".1">${mark(wide ? w - big * 0.78 : w - big * 0.66, wide ? -h * 0.12 : top - big * 0.3, big, c.shape, 'none')}</g>`;
    body = art + body + (wide ? mark(w - m - logo, bottom - logo, logo, c.chip, c.chipInk) : mark(m - logo * 0.24, top - logo * 0.18, logo, c.chip, c.chipInk));
  } else if (layout === 'photo' || layout === 'product') {
    const pad = m * 0.8, ks = small, bs = Math.round(small * 1.15), tw = w - m * 2 - (s.cta ? 0 : logo * 1.1), [hs, hl] = fit(s.headline, tw, base * 0.24, Math.round(base * 0.085), 30, 1.1), bl = wrap(s.body, bs, tw), ph = pad + (s.kicker ? ks * 1.7 : 0) + hl.length * hs * 1.1 + (bl.length ? bl.length * bs * 1.4 + bs * 0.4 : 0) + (s.cta ? small * 1.2 * 2.1 + pad * 0.7 : 0) + pad, py = h - ph; let y = py + pad;
    body = slot(photo, 0, 0, w, py, layout) + `<rect y="${Math.round(py)}" width="${w}" height="${Math.ceil(ph)}" fill="url(#${id})"/>`;
    if (s.kicker) { body += text('kicker', [s.kicker], m, y + ks * 0.8, ks, 1, c.soft, 600); y += ks * 1.7; } body += text('headline', hl, m, y + hs * 0.82, hs, 1.1, c.ink, 800); y += hl.length * hs * 1.1; if (bl.length) { body += text('body', bl, m, y + bs * 1.15, bs, 1.4, c.soft, 400); y += bl.length * bs * 1.4 + bs * 0.4; }
    body += chip(s.cta, m, y + pad * 0.5, Math.round(small * 1.2), c) + mark(w - m - logo * 0.8, h - pad - logo * 0.8, logo * 0.8, c.chip, c.chipInk);
  } else if (layout === 'cover') {
    const tw = wide ? w * 0.56 : w - m * 2, [hs, hl] = fit(s.headline, tw, (bottom - top) * (wide ? 0.72 : 0.5), Math.round(base * (wide ? 0.21 : 0.15)), 40, 1.02), ks = Math.round(small * (wide ? 1.5 : 1.3)), y = wide ? (h - hl.length * hs * 1.02 - ks * 2.6) / 2 : bottom - hl.length * hs * 1.02 - ks * 2.6;
    body = wide ? slot(photo, w * 0.62, 0, w * 0.38, h) : slot(photo, 0, 0, w, Math.round(y - m * 0.6)); body += chip(s.kicker, m, y, ks, c) + text('headline', hl, m, y + ks * 2.7 + hs * 0.82, hs, 1.02, c.ink, 800) + (wide ? '' : mark(w - m - logo, top - logo, logo, '#ffffff', '#0f3460'));
  } else { // step
    const n = Math.round(base * 0.3), tw = w - m * 2, [hs, hl] = fit(s.headline, tw, h * 0.3, Math.round(base * 0.105), 34, 1.1), bs = Math.round(small * 1.35), bl = wrap(s.body, bs, tw), y = m + n * 1.25;
    body = text('kicker', [s.kicker], m, m + n * 0.75, n, 1, c.shape, 800) + text('headline', hl, m, y + hs, hs, 1.1, c.ink, 800) + text('body', bl, m, y + hs * (0.2 + hl.length * 1.1) + bs * 1.9, bs, 1.45, c.soft, 400) + mark(w - m - logo, h - m - logo, logo, c.chip, c.chipInk);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${FONT}"><title>${esc(t.name)}</title><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c.bg[0]}"/><stop offset="1" stop-color="${c.bg[1]}"/></linearGradient></defs>${backdrop}${body}</svg>`;
}
