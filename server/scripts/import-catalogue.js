// Brings the products that used to live in src/data-products.js into the database, as drafts.
// Nothing is published: prices, stock and sellers have to be confirmed by a person first.
// Safe to run again: products already imported are left alone.
import { ALL_PRODUCTS, FEATURED_IDS } from '../seed/legacy-catalogue.mjs';
import { migrate, tx, pool, json } from '../src/core/db.js';
import { uniqueSlug } from '../src/core/http.js';

const CATEGORY = { 'digital-camera': 'Cameras', electronics: 'Electronics', 'home-appliances': 'Home Appliances', fashion: 'Fashion', kitchen: 'Kitchen', agriculture: 'Agriculture', medical: 'Medical', default: null };
export async function importCatalogue() {
  return tx(async d => {
    const named = async (table, name) => (await d.one(`select id from ${table} where name=$1`, [name]))?.id ?? (await d.insert(table, { name, slug: await uniqueSlug(d, table, name) })).id;
    let vendor = await d.one(`select * from vendors where slug='apseshopping'`);
    vendor ??= await d.insert('vendors', { slug: 'apseshopping', name: 'ApseShopping', kind: 'both', city: 'Hubli', region: 'Karnataka', country: 'IN', contact_email: 'contact@apseshopping.com', description: 'Items sold directly by ApseShopping.' });
    let added = 0;
    for (const p of ALL_PRODUCTS) {
      if (await d.one('select 1 from products where legacy_id=$1', [p.id])) continue;
      const demo = p.id.startsWith('DEMO');
      const row = await d.insert('products', { legacy_id: p.id, vendor_id: vendor.id, name: p.name, slug: await uniqueSlug(d, 'products', p.name), description: p.desc || '', specs: json(p.specs || []), tags: p.cats || [], category_id: await named('categories', CATEGORY[p.category] || p.cats[0]), brand_id: demo ? undefined : await named('brands', p.brand), weight_g: Math.round((p.weightKg || 0) * 1000), emoji: p.emoji, featured: FEATURED_IDS.includes(p.id), is_demo: demo });
      // Star ratings and the crossed-out “old” prices of placeholders are not imported: there is no record behind them.
      await d.insert('variants', { product_id: row.id, sku: p.sku || p.id, name: 'Standard', price_minor: p.newPrice * 100, compare_at_minor: !demo && p.oldPrice > p.newPrice ? p.oldPrice * 100 : undefined });
      if (p.img) await d.insert('product_images', { product_id: row.id, url: p.img, alt: p.name });
      added++;
    }
    return { added, total: ALL_PRODUCTS.length, vendor: vendor.id };
  });
}
if (process.argv[1]?.endsWith('import-catalogue.js')) {
  await migrate(); const r = await importCatalogue();
  console.log(`Imported ${r.added} of ${r.total} products as drafts. Approve the ApseShopping seller, confirm prices, count stock, then publish each real product in the admin workspace.`);
  await pool.end();
}
