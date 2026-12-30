// The plan must stay complete, honest about what it needs, and safe to load twice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, CAMPAIGNS } from '../data/marketing-calendar.js';
import { ROLES } from '../src/core/permissions.js';
test('90 days, every field, real roles', () => {
  assert.equal(new Set(ITEMS.map(i => i.day)).size, 90); assert.equal(new Set(ITEMS.map(i => i.key)).size, ITEMS.length);
  assert.equal(new Set(ITEMS.map(i => i.channel)).size, 10);
  for (const i of ITEMS) {
    for (const k of ['campaign', 'pillar', 'audience', 'objective', 'format', 'headline', 'caption', 'creative_brief', 'cta', 'url', 'asset_ref', 'assigned_role', 'time', 'prerequisite']) assert.ok(i[k], `${i.key}: ${k}`);
    assert.ok(ROLES[i.assigned_role]?.permissions.includes('tasks.marketing'), i.assigned_role); assert.ok(CAMPAIGNS.some(c => c.slug === i.campaign));
    if (/\[[^\]]+\]/.test(i.headline + i.caption)) assert.doesNotMatch(i.prerequisite, /^None/, `${i.key} has a blank to fill but does not say what is needed`);
    assert.doesNotMatch(`${i.headline} ${i.caption}`, /\b(\d+% off|guaranteed|best price|#1|number one|thousands of|trusted by)\b/i, i.key);
    if (i.channel === 'x') assert.ok(i.caption.length <= 255, `${i.key} is ${i.caption.length} characters`);
  }
});
