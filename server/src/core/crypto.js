import { scrypt as _scrypt, randomBytes, timingSafeEqual, createHash, createHmac, createCipheriv, createDecipheriv } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './config.js';
const scrypt = promisify(_scrypt);
const N = 32768, r = 8, p = 3; // OWASP-listed scrypt parameters

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, 32, { N, r, p, maxmem: 128 * N * r * 2 });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${key.toString('base64')}`;
}
export async function verifyPassword(password, stored) {
  const [alg, n, rr, pp, salt, key] = stored.split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(key, 'base64');
  const got = await scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64'), expected.length, { N: +n, r: +rr, p: +pp, maxmem: 128 * n * rr * 2 });
  return timingSafeEqual(got, expected);
}
// Used when an account does not exist, so response time does not reveal which emails are registered.
export const DUMMY_HASH = await hashPassword(randomBytes(12).toString('hex'));

export const newToken = () => randomBytes(32).toString('base64url');
export const sha256 = v => createHash('sha256').update(v).digest('hex');
export const hmacHex = (secret, body) => createHmac('sha256', secret).update(body).digest('hex');
export const safeEqual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

const key = () => config.dataKey ? Buffer.from(config.dataKey, 'hex') : createHash('sha256').update('development-only-key').digest();
export function encrypt(plain) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
export function decrypt(blob) {
  const b = Buffer.from(blob, 'base64'), d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newTotpSecret() { let bits = ''; for (const b of randomBytes(20)) bits += b.toString(2).padStart(8, '0'); return bits.match(/.{5}/g).map(x => B32[parseInt(x, 2)]).join(''); }
const b32decode = s => Buffer.from([...s].map(c => B32.indexOf(c).toString(2).padStart(5, '0')).join('').match(/.{8}/g).map(x => parseInt(x, 2)));
export function totp(secret, step = Math.floor(Date.now() / 30000), digits = 6) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', b32decode(secret)).update(msg).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}
/** Returns the matching time step, or null. Callers must reject a step that was already used. */
export function checkTotp(secret, code) {
  const now = Math.floor(Date.now() / 30000);
  for (const s of [now, now - 1, now + 1]) if (safeEqual(totp(secret, s), String(code))) return s;
  return null;
}
