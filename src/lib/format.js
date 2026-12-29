// Formatting only. Every amount arrives from the server as an integer in the currency's smallest unit.
let market = { currency: 'INR', locale: 'en-IN' };
export const setMarket = m => { market = { ...market, ...m }; };
export const getMarket = () => market;

const digits = currency => new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
export function money(minor, currency = market.currency) {
  if (minor === null || minor === undefined) return '—';
  const d = digits(currency), n = Number(minor) / 10 ** d;
  return new Intl.NumberFormat(market.locale, { style: 'currency', currency, minimumFractionDigits: Number.isInteger(n) ? 0 : d, maximumFractionDigits: d }).format(n);
}
/** "1,299.50" -> 129950. Null when it is not an amount. Works on the text so there is no rounding drift. */
export function toMinor(text, currency = market.currency) {
  const m = /^(-?)(\d+)(?:\.(\d*))?$/.exec(String(text ?? '').replace(/[,\s]/g, '')), d = digits(currency);
  if (!m || (m[3] || '').length > d) return null;
  return Number(`${m[1]}${m[2]}${(m[3] || '').padEnd(d, '0')}`);
}
export const fromMinor = (minor, currency = market.currency) => { if (minor === null || minor === undefined || minor === '') return ''; const d = digits(currency); return (Number(minor) / 10 ** d).toFixed(d).replace(/\.0+$/, ''); };

const f = (v, o) => { const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v); return Number.isNaN(+d) ? '—' : new Intl.DateTimeFormat(market.locale, o).format(d); };
export const date = v => (v ? f(v, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const dateTime = v => (v ? f(v, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
export const number = v => (v === null || v === undefined ? '—' : new Intl.NumberFormat(market.locale).format(v));
export const weight = g => (g >= 1000 ? `${number(Math.round(g / 10) / 100)} kg` : `${number(g)} g`);

const LABELS = { cod: 'Cash on delivery', x: 'X', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', whatsapp: 'WhatsApp', seo_specialist: 'SEO specialist', unpaid: 'Not paid yet', pending_payment: 'Waiting for payment', no_show: 'No show', awaiting_configuration: 'Needs setting up', awaiting_manual: 'Publish by hand', import_export: 'Import and export', trade_in: 'Trade-in' };
export const label = v => { if (v === true) return 'Yes'; if (v === false) return 'No'; if (v === null || v === undefined || v === '') return '—'; const s = String(v); return LABELS[s] || (s.charAt(0).toUpperCase() + s.slice(1)).replace(/_/g, ' '); };
const TONES = {
  good: ['delivered', 'paid', 'succeeded', 'approved', 'published', 'active', 'verified', 'completed', 'sent', 'confirmed', 'resolved', 'won', 'done', 'refunded', 'subscribed', 'received', 'live', 'connected', 'configured', 'ready', 'qualified', 'accepted', 'closed'],
  bad: ['cancelled', 'failed', 'rejected', 'suspended', 'declined', 'lost', 'expired', 'overdue', 'disputed', 'escalated', 'urgent', 'blocked', 'dead', 'no_show', 'disqualified'],
  warn: ['pending', 'pending_payment', 'requested', 'pending_review', 'pending_approval', 'in_review', 'open', 'unpaid', 'high', 'awaiting_configuration', 'awaiting_manual', 'changes_requested', 'test_mode', 'issued', 'new', 'quoted', 'negotiating'],
};
export const tone = v => Object.keys(TONES).find(t => TONES[t].includes(String(v))) || 'plain';
