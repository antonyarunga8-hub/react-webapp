// Server-side source of truth for roles. A permission is `<area>.<read|manage|approve|...>`; "*" grants all.
const M = (...a) => a;
const marketingRead = M('marketing.read', 'content.read', 'media.manage', 'tasks.marketing', 'catalogue.read');
export const ROLES = {
  customer: { name: 'Customer', description: 'Shops, books services and requests quotes.', permissions: [] },
  wholesale_buyer: { name: 'Wholesale buyer', description: 'Verified business account; sees wholesale prices.', permissions: [] },
  supplier: { name: 'Supplier', description: 'Sees purchase orders addressed to the linked supplier record.', permissions: [] },
  support_agent: { name: 'Support agent', staff: true, description: 'Handles tickets, returns and bookings.', permissions: M('support.read', 'support.manage', 'orders.read', 'returns.manage', 'customers.read', 'content.read', 'catalogue.read', 'tasks.support', 'bookings.read', 'reviews.read') },
  support_manager: { name: 'Support manager', staff: true, description: 'Support plus review moderation and refund requests.', permissions: M('support.read', 'support.manage', 'support.analytics', 'orders.read', 'orders.manage', 'returns.manage', 'refunds.request', 'customers.read', 'content.read', 'content.write', 'catalogue.read', 'tasks.support', 'bookings.read', 'bookings.manage', 'reviews.read', 'reviews.moderate', 'crm.read') },
  sales_agent: { name: 'Sales agent', staff: true, description: 'Works leads, contacts and deals.', permissions: M('crm.read', 'crm.manage', 'tasks.sales', 'rfqs.read', 'rfqs.manage', 'catalogue.read', 'orders.read', 'customers.read') },
  sales_manager: { name: 'Sales manager', staff: true, description: 'Sales plus import/export, automation and wholesale verification.', permissions: M('crm.read', 'crm.manage', 'crm.export', 'crm.automation', 'tasks.sales', 'rfqs.read', 'rfqs.manage', 'wholesale.verify', 'catalogue.read', 'orders.read', 'customers.read', 'analytics.sales', 'analytics.crm') },
  procurement_staff: { name: 'Procurement staff', staff: true, description: 'Sources, records quotes and raises purchase orders.', permissions: M('procurement.read', 'procurement.manage', 'tasks.procurement', 'inventory.read', 'catalogue.read', 'media.manage') },
  procurement_manager: { name: 'Procurement manager', staff: true, description: 'Verifies suppliers and approves purchase orders.', permissions: M('procurement.read', 'procurement.manage', 'procurement.approve', 'suppliers.verify', 'tasks.procurement', 'inventory.read', 'inventory.manage', 'catalogue.read', 'media.manage', 'analytics.operations') },
  operations: { name: 'Operations', staff: true, description: 'Catalogue, stock, fulfilment and returns.', permissions: M('catalogue.read', 'catalogue.manage', 'catalogue.moderate', 'inventory.read', 'inventory.manage', 'orders.read', 'orders.manage', 'returns.manage', 'refunds.request', 'vendors.read', 'bookings.read', 'bookings.manage', 'tasks.operations', 'media.manage', 'reviews.read', 'reviews.moderate', 'analytics.operations') },
  finance: { name: 'Finance', staff: true, description: 'Payments, refunds, settlements and expenses.', permissions: M('finance.read', 'finance.manage', 'finance.approve', 'refunds.request', 'refunds.approve', 'orders.read', 'vendors.read', 'procurement.read', 'analytics.sales', 'analytics.finance') },
  marketing_admin: { name: 'Marketing administrator', staff: true, description: 'Runs the marketing workspace and social accounts.', permissions: M(...marketingRead, 'marketing.write', 'marketing.approve', 'marketing.publish', 'marketing.accounts', 'marketing.metrics', 'content.write', 'content.approve', 'content.publish', 'catalogue.manage', 'analytics.marketing', 'crm.read') },
  marketing_manager: { name: 'Marketing manager', staff: true, description: 'Plans campaigns and approves content.', permissions: M(...marketingRead, 'marketing.write', 'marketing.approve', 'marketing.publish', 'marketing.metrics', 'content.write', 'content.approve', 'content.publish', 'analytics.marketing', 'crm.read') },
  brand_manager: { name: 'Brand manager', staff: true, description: 'Approves creative against brand guidelines.', permissions: M(...marketingRead, 'marketing.write', 'marketing.approve', 'content.write', 'content.approve') },
  campaign_manager: { name: 'Campaign manager', staff: true, description: 'Owns campaign delivery.', permissions: M(...marketingRead, 'marketing.write', 'marketing.publish', 'marketing.metrics', 'analytics.marketing') },
  content_strategist: { name: 'Content strategist', staff: true, description: 'Plans pillars and content.', permissions: M(...marketingRead, 'marketing.write', 'content.write', 'analytics.marketing') },
  social_media_manager: { name: 'Social media manager', staff: true, description: 'Publishes approved posts and records results.', permissions: M(...marketingRead, 'marketing.write', 'marketing.publish', 'marketing.accounts', 'marketing.metrics') },
  copywriter: { name: 'Copywriter', staff: true, description: 'Writes copy and pages.', permissions: M(...marketingRead, 'marketing.write', 'content.write') },
  graphic_designer: { name: 'Graphic designer', staff: true, description: 'Produces visual assets.', permissions: M(...marketingRead, 'marketing.write') },
  video_editor: { name: 'Video editor', staff: true, description: 'Produces video assets.', permissions: M(...marketingRead, 'marketing.write') },
  seo_specialist: { name: 'SEO specialist', staff: true, description: 'Maintains metadata and content.', permissions: M(...marketingRead, 'content.write', 'analytics.marketing') },
  email_marketer: { name: 'Email marketer', staff: true, description: 'Drafts email campaigns.', permissions: M(...marketingRead, 'marketing.write', 'crm.read', 'analytics.marketing') },
  marketing_analyst: { name: 'Marketing analyst', staff: true, description: 'Records and reads marketing metrics.', permissions: M('marketing.read', 'content.read', 'tasks.marketing', 'marketing.metrics', 'analytics.marketing') },
  executive: { name: 'Executive', staff: true, description: 'Read-only view of performance.', permissions: M('analytics.executive', 'analytics.sales', 'analytics.operations', 'analytics.marketing', 'analytics.crm', 'analytics.finance', 'orders.read', 'finance.read', 'vendors.read', 'marketing.read', 'crm.read', 'procurement.read', 'support.read', 'support.analytics') },
  admin: { name: 'Administrator', staff: true, description: 'Full platform control.', permissions: M('*') },
};
export const ALL_PERMISSIONS = [...new Set(Object.values(ROLES).flatMap(r => r.permissions)), 'vendors.manage', 'users.read', 'users.manage', 'settings.manage', 'audit.read', 'system.read', 'privacy.manage'].filter(p => p !== '*').sort();
export const STAFF_ROLES = Object.keys(ROLES).filter(k => ROLES[k].staff);
export const can = (user, perm) => !!user && (user.permissions.has('*') || user.permissions.has(perm));

export async function syncRoles(d) {
  for (const [key, r] of Object.entries(ROLES)) {
    await d.query(`insert into roles(key,name,description,is_staff) values ($1,$2,$3,$4) on conflict (key) do update set name=excluded.name, description=excluded.description, is_staff=excluded.is_staff`, [key, r.name, r.description, !!r.staff]);
    await d.query('delete from role_permissions where role=$1 and not (permission = any($2))', [key, r.permissions]);
    for (const p of r.permissions) await d.query('insert into role_permissions values ($1,$2) on conflict do nothing', [key, p]);
  }
}
