// Loads the 90-day plan. Usage: npm run marketing:import -- --start 2027-02-01   (day 1; a Monday works best)
//        or, without a database: npm run marketing:import -- --csv ../docs/marketing/content-calendar.csv
// Safe to run again: items are matched by key. Once someone has started work on an item, its text is left alone.
import { writeFileSync } from 'node:fs';
import { CAMPAIGNS, ITEMS } from '../data/marketing-calendar.js';
const arg = n => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
if (arg('csv')) {
  const cols = ['day', 'time', 'channel', 'campaign', 'pillar', 'audience', 'objective', 'format', 'headline', 'caption', 'creative_brief', 'cta', 'url', 'hashtags', 'asset_ref', 'assigned_role', 'prerequisite', 'production_status', 'approval_status', 'publishing_status', 'metrics'];
  const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`, row = i => ({ ...i, day: i.day + 1, hashtags: i.hashtags.map(h => `#${h}`).join(' '), production_status: 'planned', approval_status: 'pending', publishing_status: 'unscheduled', metrics: '' });
  writeFileSync(arg('csv'), `\ufeff${[cols.join(','), ...ITEMS.map(row).map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n')}\r\n`); console.log(`Wrote ${ITEMS.length} items to ${arg('csv')}`);
} else {
  const start = arg('start'); if (!/^\d{4}-\d{2}-\d{2}$/.test(start || '') || Number.isNaN(Date.parse(start))) { console.error('Give the first day, for example: --start 2027-02-01'); process.exit(1); }
  const { config } = await import('../src/core/config.js'), { migrate, tx, pool } = await import('../src/core/db.js'); await migrate();
  const day = n => new Date(Date.parse(`${start}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10), site = config.publicUrl.replace(/\/$/, '');
  const done = await tx(async d => {
    const ids = {}; let added = 0, updated = 0;
    for (const c of CAMPAIGNS) ids[c.slug] = (await d.one(`insert into campaigns(slug,name,objective,audience,pillar,starts_on,ends_on) values($1,$2,$3,$4,$5,$6,$7) on conflict (slug) do update set starts_on=excluded.starts_on, ends_on=excluded.ends_on returning id`, [c.slug, c.name, c.objective, c.audience, c.pillar, day(c.days[0]), day(c.days[1])])).id;
    for (const i of ITEMS) {
      const u = new URL(i.url, site); u.searchParams.set('utm_source', i.channel); u.searchParams.set('utm_medium', { email: 'email', website: 'onsite', blog: 'content' }[i.channel] || 'social'); u.searchParams.set('utm_campaign', i.campaign); const url = u.href;
      const r = await d.one(`insert into calendar_items(import_key,campaign_id,scheduled_for,channel,pillar,audience,objective,format,headline,caption,creative_brief,cta,cta_url,hashtags,asset_ref,assigned_role,prerequisite)
        values($1,$2,($3||' '||$4)::timestamp at time zone $5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
        on conflict (import_key) do update set scheduled_for=excluded.scheduled_for, headline=excluded.headline, caption=excluded.caption, creative_brief=excluded.creative_brief, prerequisite=excluded.prerequisite, asset_ref=excluded.asset_ref
        where calendar_items.production_status='planned' and calendar_items.updated_at=calendar_items.created_at returning (xmax=0) added`,
        [i.key, ids[i.campaign], day(i.day), i.time, process.env.MARKET_TIME_ZONE || 'Asia/Kolkata', i.channel, i.pillar, i.audience, i.objective, i.format, i.headline, i.caption, i.creative_brief, i.cta, url, i.hashtags, i.asset_ref, i.assigned_role, i.prerequisite]);
      if (r) r.added ? added++ : updated++;
    }
    return { added, updated, kept: ITEMS.length - added - updated };
  });
  console.log(`${done.added} added, ${done.updated} updated, ${done.kept} left as staff have changed them. Runs ${day(0)} to ${day(89)}. Nothing is approved or published.`); await pool.end();
}
