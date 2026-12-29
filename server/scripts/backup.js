// Takes a compressed dump, optionally proves it restores, and records the outcome where the admin workspace can show it.
//   node scripts/backup.js                         dump to BACKUP_DIR
//   node scripts/backup.js --verify                dump, then restore into a scratch database and compare row counts
import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
import { mkdir, stat, readdir, unlink } from 'node:fs/promises'; import { join } from 'node:path';
import pg from 'pg'; import { config } from '../src/core/config.js'; import { db, pool } from '../src/core/db.js';
const run = promisify(execFile), dir = process.env.BACKUP_DIR || './backups', keep = Number(process.env.BACKUP_KEEP || 14);
const record = (kind, ok, detail) => db.query('insert into backup_runs(kind,ok,detail) values ($1,$2,$3)', [kind, ok, detail.slice(0, 500)]);
const TABLES = ['users', 'orders', 'order_items', 'payments', 'ledger_entries', 'products', 'variants', 'stock_movements', 'audit_logs', 'crm_contacts', 'calendar_items'];
const counts = async q => Object.fromEntries(await (async () => { const out = []; for (const t of TABLES) out.push([t, Number((await q(`select count(*) n from ${t}`)).rows[0].n)]); return out; })());
let failed = false, file;
await mkdir(dir, { recursive: true });
const before = await counts(t => pool.query(t));
try {
  file = join(dir, `apse-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`);
  await run('pg_dump', ['--format=custom', '--no-owner', '--file', file, config.databaseUrl]);
  await record('backup', true, `${file} (${(await stat(file)).size} bytes)`); console.log(`Backed up to ${file}`);
  // Only files this script names are ever pruned.
  const old = (await readdir(dir)).filter(f => /^apse-[\dTZ-]+\.dump$/.test(f)).sort().slice(0, -keep); for (const f of old) await unlink(join(dir, f));
} catch (e) { failed = true; await record('backup', false, e.message); console.error(`Backup failed: ${e.message}`); }
if (!failed && process.argv.includes('--verify')) {
  const scratch = `apse_restore_check_${Date.now()}`, u = new URL(process.env.RESTORE_ADMIN_URL || config.databaseUrl), admin = new pg.Client({ connectionString: u.href });
  try {
    await admin.connect(); await admin.query(`create database ${scratch}`); u.pathname = `/${scratch}`;
    await run('pg_restore', ['--no-owner', '--exit-on-error', '--dbname', u.href, file]);
    const c = new pg.Client({ connectionString: u.href }); await c.connect(); const after = await counts(t => c.query(t));
    const bal = (await c.query('select coalesce(sum(debit_minor),0)=coalesce(sum(credit_minor),0) ok from ledger_entries')).rows[0].ok; await c.end();
    const bad = TABLES.filter(t => after[t] < before[t]); // rows written after the first count may only add
    const ok = !bad.length && bal; await record('restore_test', ok, ok ? `Restored; ${TABLES.length} tables checked, ledger balanced` : `Mismatch: ${bad.join(', ') || 'ledger out of balance'}`); console.log(ok ? 'Restore test passed' : `Restore test FAILED: ${bad}`); failed = !ok;
  } catch (e) { failed = true; await record('restore_test', false, e.message); console.error(`Restore test failed: ${e.message}`); }
  finally { await admin.query(`drop database if exists ${scratch}`).catch(() => {}); await admin.end().catch(() => {}); }
}
await pool.end(); process.exit(failed ? 1 : 0);
