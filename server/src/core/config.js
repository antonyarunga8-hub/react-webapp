const env = process.env;
const list = v => (v || '').split(',').map(s => s.trim()).filter(Boolean);
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';

export const config = {
  port: Number(env.PORT || 4000),
  databaseUrl: env.DATABASE_URL || (isProd ? null : 'postgres://apse@localhost:5432/apse_dev'),
  databaseSsl: env.DATABASE_SSL === 'true',
  webOrigins: list(env.WEB_ORIGINS || (isProd ? '' : 'http://localhost:3000,http://localhost:4000')),
  publicUrl: env.PUBLIC_URL || 'http://localhost:4000',
  apiUrl: env.API_PUBLIC_URL || env.PUBLIC_URL || 'http://localhost:4000',
  trustProxy: Number(env.TRUST_PROXY || (isProd ? 1 : 0)),
  requireStaffMfa: env.REQUIRE_STAFF_MFA ? env.REQUIRE_STAFF_MFA === 'true' : isProd,
  livePaymentsApproved: env.PAYMENTS_LIVE_APPROVED === 'true',
  dataKey: env.DATA_ENCRYPTION_KEY || null,
  sessionDays: 14,
};

export function assertConfig() {
  const missing = [];
  if (!config.databaseUrl) missing.push('DATABASE_URL');
  if (isProd && !config.webOrigins.length) missing.push('WEB_ORIGINS');
  if (isProd && !env.PUBLIC_URL) missing.push('PUBLIC_URL');
  if (isProd && !/^[0-9a-f]{64}$/i.test(config.dataKey || '')) missing.push('DATA_ENCRYPTION_KEY (64 hex characters)');
  if (missing.length) throw new Error(`Missing required configuration: ${missing.join(', ')}. See docs/ENVIRONMENT.md.`);
}
