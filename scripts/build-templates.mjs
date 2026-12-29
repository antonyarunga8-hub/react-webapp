// Writes the starting point of every brand template to public/marketing/templates. Run: node scripts/build-templates.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { TEMPLATES, render } from '../src/marketing/templates.js';
const dir = new URL('../public/marketing/templates/', import.meta.url); mkdirSync(dir, { recursive: true });
for (const k of Object.keys(TEMPLATES)) writeFileSync(new URL(`${k}.svg`, dir), render(k));
console.log(`Wrote ${Object.keys(TEMPLATES).length} templates`);
