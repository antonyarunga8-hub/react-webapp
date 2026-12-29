const { test, expect } = require('playwright/test'), fs = require('fs'), { signIn, watch } = require('./helpers');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const OPEN = ['/', '/retail', '/wholesale', '/import-export', '/request-quote', '/services', '/services/fixture-camera-cleaning', '/contact-us', '/about-us', '/help', '/blog', '/view-cart', '/wishlist', '/search?q=earphones', '/sell', '/login', '/register', '/forgot-password', '/policies/shipping', '/policies/privacy', '/sitemap'];
const BUYER = ['/checkout', '/my-orders', '/my-orders?tab=rfqs', '/my-orders?tab=bookings', '/my-orders?tab=invoices', '/account', '/account?tab=addresses', '/account?tab=security', '/account?tab=notifications', '/account?tab=privacy', '/notifications', '/support', '/support/new'];
const STAFF = ['/admin', '/admin/analytics', '/admin/analytics/marketing', '/admin/settings', '/admin/integrations', '/admin/system', '/admin/products/new', '/admin/calendar?view=month', '/admin/studio', '/admin/studio/wholesale-promo'];
const SELLER = ['/seller', '/seller/analytics', '/seller/quotes', '/seller/products', '/seller/products/new', '/seller/stock', '/seller/fulfilment', '/seller/settlements'];

async function check(page, path, problems) {
  await page.goto(path); await page.waitForLoadState('networkidle'); await expect(page.locator('h1, .empty h2').first()).toBeVisible();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (wide > 1) problems.push(`${path}: ${wide}px too wide at ${page.viewportSize().width}px`);
  if (page.viewportSize().width > 900) { await page.evaluate(axe); const v = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then(r => r.violations.map(x => `${x.id} (${x.nodes.length}): ${x.nodes[0].html.slice(0, 160)}`))); v.forEach(x => problems.push(`${path}: ${x}`)); }
}
const shot = process.env.SHOTS;
for (const [who, pages] of [['guest', OPEN], ['buyer', BUYER], ['admin', STAFF], ['seller', SELLER]]) for (const width of [1280, 360]) test(`${who} pages work, fit and are accessible at ${width}px`, async ({ page }) => {
  test.setTimeout(150000); await page.setViewportSize({ width, height: 860 }); await page.addInitScript(() => localStorage.setItem('apse_consent', 'no'));
  const problems = [], bad = watch(page); if (who !== 'guest') await signIn(page, who);
  for (const p of pages) { await check(page, p, problems); problems.push(...bad.splice(0).map(b => `${p}: ${b}`)); if (shot) await page.screenshot({ path: `${shot}/${who}-${width}-${p.replace(/\W+/g, '_')}.png`, fullPage: true }); }
  expect(problems).toEqual([]);
});
test('every staff section lists, and opens its form', async ({ page }) => {
  test.setTimeout(150000); const bad = watch(page), problems = []; await signIn(page, 'admin');
  const { resources } = await (await page.request.get('/api/v1/admin/meta', { headers: { 'X-Apse-Client': 'web' } })).json();
  for (const r of resources.filter(x => x.group)) { await page.goto(`/admin/${r.key}`); await expect(page.getByRole('heading', { level: 1, name: r.label })).toBeVisible(); await expect(page.locator('table, .empty').first()).toBeVisible(); const first = page.locator('tbody a').first(); if (await first.count()) { await first.click(); await expect(page.locator('.ws-facts')).toBeVisible(); } if (r.create) { await page.goto(`/admin/${r.key}/new`); await expect(page.locator('#ws-main form')).toBeVisible(); } problems.push(...bad.splice(0).map(b => `${r.key}: ${b}`)); }
  expect(problems).toEqual([]);
});
