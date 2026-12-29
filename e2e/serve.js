// Starts the shop on a throwaway database so tests never touch real records. Rebuilt from nothing on every run.
const { spawnSync, spawn } = require('child_process'), path = require('path'), server = path.join(__dirname, '../server');
const DATABASE_URL = process.env.E2E_DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/apse_e2e', u = new URL(DATABASE_URL), name = u.pathname.slice(1);
if (!/e2e/.test(name)) { console.error(`Refusing to rebuild “${name}”: the test database name must contain e2e.`); process.exit(1); }
const env = { ...process.env, DATABASE_URL, PORT: '4100', PUBLIC_URL: 'http://localhost:4100', WEB_ORIGINS: 'http://localhost:4100', LOG_LEVEL: 'warn', SANDBOX_PAYMENT_SECRET: 'e2e-only', RATE_LIMIT_FACTOR: '100' };
const admin = new URL(DATABASE_URL); admin.pathname = '/postgres';
const run = (args, extra) => { const r = spawnSync(process.execPath, args, { cwd: server, env: { ...env, ...extra }, stdio: 'inherit' }); if (r.status) process.exit(r.status); };
run(['--input-type=module', '-e', `import pg from 'pg'; const c = new pg.Client(process.env.ADMIN_URL); await c.connect(); await c.query('drop database if exists "${name}" with (force)'); await c.query('create database "${name}"'); await c.end();`], { ADMIN_URL: admin.href });
run(['scripts/dev-fixtures.js']); run(['scripts/import-calendar.js', '--start', new Date().toISOString().slice(0, 8) + '01']);
const p = spawn(process.execPath, ['src/index.js'], { cwd: server, env, stdio: 'inherit' });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => p.kill(s));
p.on('exit', c => process.exit(c ?? 0));
