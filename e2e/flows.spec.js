const { test, expect } = require('playwright/test'), { newAccount, signIn, watch } = require('./helpers');
test.beforeEach(async ({ page }) => { await page.addInitScript(() => localStorage.setItem('apse_consent', 'no')); });
const as = async (browser, who) => { const c = await browser.newContext({ baseURL: 'http://localhost:4100', serviceWorkers: 'block' }), p = await c.newPage(); await p.addInitScript(() => localStorage.setItem('apse_consent', 'no')); await signIn(p, who); return p; };
const address = async page => { await page.getByLabel('Phone', { exact: true }).fill('9876543210'); await page.getByLabel('Address', { exact: true }).fill('12 Test Street'); await page.getByLabel('City or town').fill('Hubli'); await page.getByLabel('State').selectOption('Karnataka'); await page.getByLabel('PIN code').fill('580023'); };
const add = async (page, q) => { await page.goto(`/search?q=${encodeURIComponent(q)}`); await page.getByRole('button', { name: /Add to cart/ }).first().click(); await expect(page.getByText(/added|in your cart/i).first()).toBeVisible(); };
const act = async (page, name, fill) => { await page.locator('.ws-actions').getByRole('button', { name, exact: true }).click(); if (fill) { const d = page.getByRole('dialog'); await fill(d); await d.getByRole('button', { name, exact: true }).click(); await expect(d).toHaveCount(0); } };
const open = async (page, path, q) => { await page.goto(`${path}?q=${encodeURIComponent(q)}`); await page.locator('tbody a').first().click(); await expect(page.locator('.ws-facts')).toBeVisible(); };

test('a guest cart survives sign-up, and a cash order runs from checkout to a return', async ({ page, browser }) => {
  test.setTimeout(100000); const bad = watch(page);
  await add(page, 'Memory Card'); await newAccount(page, 'cash'); await page.goto('/view-cart'); await expect(page.locator('.lines li')).toHaveCount(1);
  await page.getByRole('button', { name: 'One more' }).click(); await expect(page.locator('.lines li strong').last()).toContainText('1,398');
  await page.getByRole('link', { name: 'Check out' }).click(); await address(page); await page.getByLabel(/Cash on delivery/).check(); await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByText(/Thank you\. We’ve got your order/)).toBeVisible(); const number = /number ([\w-]+)/.exec(await page.locator('.notice-good').textContent())[1], url = page.url();
  await page.goto('/view-cart'); await expect(page.getByText('Your cart is empty')).toBeVisible();
  const seller = await as(browser, 'seller'); await open(seller, '/seller/fulfilment', number);
  await act(seller, 'Mark packed'); await act(seller, 'Mark shipped', async d => { await d.getByLabel('Carrier').fill('Test Courier'); await d.getByLabel(/Tracking number/).fill('TRK123'); });
  await page.goto(url); await expect(page.getByText('TRK123')).toBeVisible(); await expect(page.getByRole('button', { name: 'Cancel order' })).toHaveCount(0);
  await act(seller, 'Mark delivered'); await expect(seller.getByText('Delivered').first()).toBeVisible();
  await page.goto(url); await page.getByRole('button', { name: 'Return this' }).click(); const d = page.getByRole('dialog'); await d.getByLabel('Reason').selectOption('damaged'); await d.getByRole('button', { name: 'Ask for a return' }).click(); await expect(page.getByRole('heading', { name: 'Returns' })).toBeVisible();
  const staff = await as(browser, 'admin'); await staff.goto('/admin/returns?status=requested'); await staff.locator('tbody a').first().click(); await act(staff, 'Approve', async x => x.getByRole('textbox').fill('Send it back with the courier.')); await expect(staff.getByText('Approved').first()).toBeVisible();
  expect(bad).toEqual([]);
});
test('an online order is only paid once the provider says so, and a failed payment can be retried', async ({ page }) => {
  await add(page, 'Tripod'); await newAccount(page, 'online'); await page.goto('/checkout'); await address(page); await page.getByLabel(/Sandbox payment/).check(); await page.getByRole('button', { name: /^Pay/ }).click();
  await page.waitForURL(/payment\/sandbox/); const id = page.url().split('/').pop().split('?')[0];
  await page.goto(`/payment/return/${id}`); await expect(page.getByText('Checking your payment')).toBeVisible(); await page.waitForTimeout(2500); await expect(page.getByText('Payment received')).toHaveCount(0);
  await page.goto(`/payment/sandbox/${id}`); await page.getByRole('button', { name: 'Simulate failure' }).click(); await expect(page.getByText('The payment didn’t go through')).toBeVisible(); await page.getByRole('link', { name: /try again/ }).click();
  await expect(page.getByText(/We’re holding these items/)).toBeVisible(); await page.getByRole('button', { name: 'Pay now' }).click(); await page.getByRole('button', { name: 'Continue to pay' }).click(); await page.waitForURL(/payment\/sandbox/); await page.getByRole('button', { name: 'Simulate success' }).click();
  await expect(page.getByText('Payment received')).toBeVisible(); await page.getByRole('link', { name: 'View details' }).click(); await expect(page.locator('h1 + .pill')).toHaveText('Confirmed');
});
test('a quote request goes from request to confirmed delivery', async ({ page, browser }) => {
  test.setTimeout(100000); const title = `Test tiles ${Date.now()}`; await newAccount(page, 'rfq'); await page.goto('/request-quote');
  await page.getByLabel('Product or service').fill(title); await page.getByLabel('Details', { exact: true }).fill('Glazed floor tiles, 60 by 60 cm.'); await page.getByLabel('Quantity').fill('100'); await page.getByLabel('City or town').fill('Hubli'); await page.getByLabel('State').selectOption('Karnataka'); await page.getByLabel('Phone or WhatsApp').fill('9876543210'); await page.getByRole('button', { name: 'Send request' }).click(); await page.waitForURL(/\/rfq\//);
  const staff = await as(browser, 'admin'); await open(staff, '/admin/rfqs', title); await act(staff, 'Invite seller', async d => { await d.getByRole('combobox').fill('Apse'); await d.getByRole('option').first().click(); });
  const seller = await as(browser, 'seller'); await seller.goto('/seller/quotes'); await seller.getByText(title).click(); await expect(seller.getByText('9876543210')).toHaveCount(0);
  await seller.getByRole('button', { name: 'Send a quote' }).click(); let d = seller.getByRole('dialog'); await d.getByLabel('Price per unit').fill('250.50'); await d.getByLabel('Delivery charge').fill('500'); await d.getByRole('button', { name: 'Send quote' }).click(); await expect(d).toHaveCount(0);
  await page.reload(); await expect(page.getByText('₹25,550')).toBeVisible(); await page.getByRole('button', { name: 'Counter-offer' }).click(); d = page.getByRole('dialog'); await d.getByLabel('Price per unit').fill('240'); await d.getByRole('button', { name: 'Send counter-offer' }).click(); await expect(d).toHaveCount(0);
  await seller.reload(); await seller.getByRole('button', { name: 'Accept' }).first().click(); await seller.getByRole('button', { name: 'Accept offer' }).click();
  await page.reload(); await page.getByRole('button', { name: 'Pay invoice' }).click(); await page.getByRole('button', { name: 'Continue to pay' }).click(); await page.waitForURL(/payment\/sandbox/); await page.getByRole('button', { name: 'Simulate success' }).click(); await expect(page.getByText('Payment received')).toBeVisible();
  await seller.reload(); await expect(seller.getByText('9876543210')).toBeVisible(); await seller.getByRole('button', { name: 'Mark as delivered' }).click(); await expect(seller.getByText('Delivered', { exact: true }).first()).toBeVisible();
  await page.goto('/my-orders?tab=rfqs'); await page.getByText(title).click(); await page.getByRole('button', { name: 'I’ve received everything' }).click(); await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
});
test('a service is booked, confirmed and its slot is taken', async ({ page, browser }) => {
  await newAccount(page, 'book'); await page.goto('/services/fixture-camera-cleaning'); const slot = page.locator('.options label').nth(2), time = await slot.textContent(); await slot.click(); await page.getByRole('button', { name: 'Request booking' }).click(); await page.waitForURL(/tab=bookings/); await expect(page.getByText('Fixture camera cleaning')).toBeVisible();
  await page.goto('/services/fixture-camera-cleaning'); await expect(page.locator('.options label').first()).toBeVisible(); expect(await page.locator('.options label').allTextContents()).not.toContain(time);
  const seller = await as(browser, 'seller'); await seller.goto('/seller/bookings?status=requested'); await seller.locator('tbody a').first().click(); await act(seller, 'Confirm', async () => {}); await page.goto('/my-orders?tab=bookings'); await expect(page.getByText('Confirmed')).toBeVisible();
});
test('trade prices appear only after staff verify the business', async ({ page, browser }) => {
  const email = await newAccount(page, 'trade'), company = `Test Traders ${Date.now()}`; await page.goto('/wholesale'); await page.locator('form.card').getByLabel('Business name').fill(company); await page.getByRole('button', { name: 'Apply', exact: true }).click(); await expect(page.getByText(/We’re reviewing/)).toBeVisible(); await expect(page.getByText('₹12,000')).toHaveCount(0);
  const staff = await as(browser, 'admin'); await open(staff, '/admin/business_accounts', company); await act(staff, 'Verify', async d => d.getByRole('textbox').fill('Checked in a test.'));
  await page.reload(); await expect(page.getByText(`${company} is verified`)).toBeVisible(); await expect(page.getByText(/minimum 10|10\+|from 10|min(imum)? order/i).first()).toBeVisible(); expect(email).toContain('trade');
});
test('staff publish a page through review, and it is what visitors see', async ({ page, browser }) => {
  const title = `Test notice ${Date.now()}`; const staff = await as(browser, 'admin'); await staff.goto('/admin/content/new'); await staff.getByLabel('Type').selectOption('page'); await staff.getByLabel('Title', { exact: true }).fill(title); await staff.locator('textarea').first().fill('## Hello\n\nA **bold** test. <img src=x onerror=alert(1)>'); await staff.getByRole('button', { name: /^Add/ }).last().click(); await expect(staff.locator('.ws-facts')).toBeVisible();
  const slug = title.toLowerCase().replace(/ /g, '-'); await page.goto(`/p/${slug}`); await expect(page.getByText('We can’t find that')).toBeVisible();
  await act(staff, 'Send for approval'); await expect(staff.locator('.ws-actions').getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
  const other = await as(browser, 'marketer'); await other.goto(staff.url()); await act(other, 'Approve'); await act(other, 'Publish now'); await expect(other.getByText('Published').first()).toBeVisible();
  await page.reload(); await expect(page.getByRole('heading', { name: title })).toBeVisible(); await expect(page.locator('.prose strong')).toHaveText('bold'); await expect(page.locator('.prose img')).toHaveCount(0);
});
test('support messages reach both sides, and internal notes stay internal', async ({ page, browser }) => {
  const subject = `Test question ${Date.now()}`; await newAccount(page, 'help'); await page.goto('/support/new'); await page.getByLabel('Subject').fill(subject); await page.getByLabel('What happened?').fill('Where is my parcel?'); await page.getByRole('button', { name: 'Send request' }).click(); await page.waitForURL(/support\/[0-9a-f-]{36}/);
  const agent = await as(browser, 'support'); await open(agent, '/admin/tickets', subject); await act(agent, 'Internal note', async d => d.getByRole('textbox').fill('Secret note')); await act(agent, 'Reply', async d => d.getByRole('textbox').fill('It arrives tomorrow.'));
  await page.reload(); await expect(page.getByText('It arrives tomorrow.')).toBeVisible(); await expect(page.getByText('Secret note')).toHaveCount(0);
  await expect(agent.getByRole('link', { name: 'Ledger' })).toHaveCount(0);
});
test('nothing in the browser can grant access', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('apse_user', JSON.stringify({ role: 'admin', email: 'x@y.z' })); localStorage.setItem('apse_users', JSON.stringify([{ role: 'admin', password: 'x' }])); localStorage.setItem('apse_orders', JSON.stringify([{ id: 1 }])); });
  await page.goto('/admin'); await page.waitForURL(/login/); await newAccount(page, 'plain'); await page.goto('/admin'); await expect(page.getByText('This area is for staff')).toBeVisible();
  const h = { 'X-Apse-Client': 'web' }; for (const p of ['admin/meta', 'admin/r/orders', 'admin/settings', 'vendor/meta']) expect((await page.request.get(`/api/v1/${p}`, { headers: h })).status(), p).toBe(403);
  await page.goto('/my-orders'); await expect(page.getByText(/never reached us/)).toBeVisible();
});
test('without a backend the shop says so, and takes no orders', async ({ page }) => {
  await page.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!DOCTYPE html><title>app</title>' })); await page.goto('/retail');
  await expect(page.locator('.product, .pcard, .card').first()).toBeVisible(); await expect(page.getByText(/preview|not open|online ordering/i).first()).toBeVisible(); await page.goto('/checkout'); await expect(page.getByText('This part of the shop isn’t open yet')).toBeVisible();
  await page.goto('/contact-us'); await page.getByLabel('Your name').fill('Test'); await page.getByLabel(/Phone or WhatsApp/).fill('9876543210'); await page.getByLabel('Message').fill('Hello there'); await page.getByRole('button', { name: 'Send message' }).click(); await expect(page.locator('.notice-bad')).toContainText('8073667950');
});
test('a designer fills in a template and gets a real picture', async ({ page }) => {
  await signIn(page, 'marketer'); await open(page, '/admin/calendar', 'Trade accounts are open'); await page.getByRole('link', { name: 'Open template' }).click(); await page.getByLabel('Headline').fill('Test <headline> & more');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PNG' }).click()]), b = require('fs').readFileSync(await d.path()); expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([1200, 628]); expect(b.length).toBeGreaterThan(10000);
  await page.getByRole('button', { name: 'Save to media library' }).click(); await expect(page.getByText('Saved to the media library')).toBeVisible();
});
