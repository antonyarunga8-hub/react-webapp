// Local development and browser tests only. Creates clearly fake accounts and stock so the screens have something in them.
import { config, isProd } from '../src/core/config.js';
const dbName = new URL(config.databaseUrl).pathname.slice(1);
if (isProd || !/(dev|test|e2e)/.test(dbName)) { console.error(`Refusing to add fixtures to “${dbName}”. The database name must contain dev, test or e2e, and NODE_ENV must not be production.`); process.exit(1); }
const { migrate, tx, pool } = await import('../src/core/db.js'), { bootstrap } = await import('../src/app.js'), { createUser } = await import('../src/modules/auth.js'), { importCatalogue } = await import('./import-catalogue.js'), { adjustStock } = await import('../src/modules/commerce.js');
await migrate(); await bootstrap(); const cat = await importCatalogue();
const password = 'fixture password 1';
await tx(async d => {
  if (await d.one(`select 1 from users where email='admin@fixtures.test'`)) return console.log('Fixtures already exist.');
  const mk = (name, ...roles) => createUser(d, { name: `Fixture ${name}`, email: `${name.toLowerCase().replace(/\s+/g, '.')}@fixtures.test`, phone: '9000000000', password, roles: ['customer', ...roles] });
  const admin = await mk('Admin', 'admin'), seller = await mk('Seller'), buyer = await mk('Buyer'); await mk('Marketer', 'marketing_manager'); await mk('Copywriter', 'copywriter'); await mk('Finance', 'finance'); await mk('Support', 'support_agent');
  await d.query(`update users set email_verified_at=now() where email like '%@fixtures.test'`);
  await d.query(`update vendors set status='approved', commission_bps=1000, reviewed_by=$2 where id=$1`, [cat.vendor, admin.id]); await d.insert('vendor_members', { vendor_id: cat.vendor, user_id: seller.id });
  const w = await d.insert('warehouses', { vendor_id: cat.vendor, name: 'Fixture warehouse', code: 'FIX', city: 'Hubli', country: 'IN' });
  for (const v of await d.many('select v.id, v.price_minor from variants v join products p on p.id=v.product_id where p.legacy_id is not null order by v.sku')) { await adjustStock(d, { user: admin }, { warehouseId: w.id, variantId: v.id, qty: 40, note: 'Fixture' }); await d.query('update variants set wholesale_price_minor=round(price_minor*0.8), wholesale_moq=10 where id=$1', [v.id]); }
  await d.query(`update products set status='published', published_at=now(), wholesale_enabled=true where legacy_id is not null`);
  await d.insert('business_accounts', { user_id: buyer.id, company: 'Fixture Traders', status: 'verified' });
  const s = await d.insert('services', { vendor_id: cat.vendor, slug: 'fixture-camera-cleaning', title: 'Fixture camera cleaning', description: 'A sample service for local testing.', category: 'Repair', pricing: 'fixed', price_minor: 80000, duration_min: 60, city: 'Hubli', cancel_window_hours: 24, status: 'published' });
  for (let i = 0; i < 7; i++) await d.insert('service_hours', { service_id: s.id, weekday: i, opens: '10:00', closes: '17:00' });
  console.log(`Fixtures ready. Sign in as admin@fixtures.test, seller@…, buyer@…, marketer@…, copywriter@…, finance@… or support@fixtures.test with “${password}”.`);
});
await pool.end();
