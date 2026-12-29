import { migrate, pool } from '../src/core/db.js';
await migrate(console.log); console.log('Database is up to date.'); await pool.end();
