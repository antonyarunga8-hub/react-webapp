// Runs synchronously before anything reads configuration.
import { basename } from 'node:path';
export const admin = process.env.TEST_DATABASE_URL || 'postgres://apse@localhost:5432/postgres';
export const name = `apse_test_${basename(process.argv[1], '.test.js').replace(/\W/g, '_')}`;
const u = new URL(admin); u.pathname = `/${name}`;
Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: u.href, LOG_LEVEL: 'silent', SANDBOX_PAYMENT_SECRET: 'test-secret' });
