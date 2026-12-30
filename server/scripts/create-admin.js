// Usage: ADMIN_EMAIL=… ADMIN_NAME=… ADMIN_PASSWORD=… npm run create-admin
import { migrate, pool, tx } from '../src/core/db.js';
import { bootstrap } from '../src/app.js';
import { createUser } from '../src/modules/auth.js';
const { ADMIN_EMAIL: email, ADMIN_NAME: name, ADMIN_PASSWORD: password } = process.env;
if (!email || !name || !password || password.length < 12) { console.error('Set ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD (12 characters or more).'); process.exit(1); }
await migrate(); await bootstrap();
await tx(async d => {
  if (await d.one(`select 1 from user_roles where role='admin'`) && process.env.FORCE !== 'true') throw new Error('An administrator already exists. Ask them to give you the role, or set FORCE=true.');
  const u = await d.one('select id from users where email=$1', [email.toLowerCase()]) || await createUser(d, { email: email.toLowerCase(), name, password, source: 'setup' });
  await d.query(`insert into user_roles(user_id,role) values ($1,'admin') on conflict do nothing`, [u.id]);
  await d.insert('audit_logs', { action: 'admin.created_from_cli', entity: 'user', entity_id: u.id });
});
console.log(`${email} is now an administrator. Sign in and turn on two-step verification.`); await pool.end();
