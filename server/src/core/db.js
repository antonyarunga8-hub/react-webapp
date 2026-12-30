import pg from 'pg';
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { config } from './config.js';

// bigint columns hold money and counts; every value we store fits well inside Number.MAX_SAFE_INTEGER.
pg.types.setTypeParser(20, v => { const n = Number(v); if (!Number.isSafeInteger(n)) throw new Error('Unsafe integer from database'); return n; });
pg.types.setTypeParser(1700, Number);
pg.types.setTypeParser(1082, v => v); // keep DATE as YYYY-MM-DD

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: Number(process.env.DB_POOL || 10), ssl: config.databaseSsl ? { rejectUnauthorized: true } : undefined });
pool.on('error', () => {});

const wrap = client => ({
  query: (text, params) => client.query(text, params),
  many: async (text, params) => (await client.query(text, params)).rows,
  one: async (text, params) => (await client.query(text, params)).rows[0] ?? null,
  insert: async (table, row) => {
    const keys = Object.keys(row).filter(k => row[k] !== undefined);
    const { rows } = await client.query(`insert into ${table} (${keys.join(',')}) values (${keys.map((_, i) => `$${i + 1}`)}) returning *`, keys.map(k => encode(row[k])));
    return rows[0];
  },
  update: async (table, id, row) => {
    const keys = Object.keys(row).filter(k => row[k] !== undefined);
    if (!keys.length) return (await client.query(`select * from ${table} where id=$1`, [id])).rows[0];
    const { rows } = await client.query(`update ${table} set ${keys.map((k, i) => `${k}=$${i + 2}`)} where id=$1 returning *`, [id, ...keys.map(k => encode(row[k]))]);
    return rows[0] ?? null;
  },
});
// Plain objects and arrays of objects are JSON columns; arrays of scalars are text[] columns. `json()` forces JSON.
class Json { constructor(v) { this.v = v; } }
export const json = v => new Json(v);
const encode = v => v instanceof Json ? JSON.stringify(v.v)
  : v !== null && typeof v === 'object' && !(v instanceof Date) && !Buffer.isBuffer(v) && (!Array.isArray(v) || v.some(x => typeof x === 'object')) ? JSON.stringify(v) : v;

export const db = wrap(pool);

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const out = await fn(wrap(client));
    await client.query('commit');
    return out;
  } catch (e) { await client.query('rollback').catch(() => {}); throw e; } finally { client.release(); }
}

export async function migrate(log = () => {}) {
  const dir = new URL('../../migrations/', import.meta.url);
  const client = await pool.connect();
  try {
    await client.query('select pg_advisory_lock(727274)');
    await client.query('create table if not exists schema_migrations (name text primary key, checksum text not null, applied_at timestamptz not null default now())');
    const done = new Map((await client.query('select name, checksum from schema_migrations')).rows.map(r => [r.name, r.checksum]));
    for (const name of (await readdir(dir)).filter(f => f.endsWith('.sql')).sort()) {
      const sql = await readFile(new URL(name, dir), 'utf8');
      const sum = createHash('sha256').update(sql).digest('hex');
      if (done.has(name)) { if (done.get(name) !== sum) throw new Error(`Migration ${name} changed after it was applied. Add a new migration instead.`); continue; }
      await client.query('begin');
      try { await client.query(sql); await client.query('insert into schema_migrations(name, checksum) values ($1,$2)', [name, sum]); await client.query('commit'); }
      catch (e) { await client.query('rollback'); throw new Error(`Migration ${name} failed: ${e.message}`); }
      log(`applied ${name}`);
    }
  } finally { await client.query('select pg_advisory_unlock(727274)').catch(() => {}); client.release(); }
}
