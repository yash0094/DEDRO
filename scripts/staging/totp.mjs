// Six-digit codes from an authenticator app (RFC 6238: SHA-1, 30 seconds), for the staging copy and its tests.
import { createHmac, randomBytes } from 'node:crypto';
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => { const b = randomBytes(20); let bits = '', out = ''; for (const x of b) bits += x.toString(2).padStart(8, '0'); for (let i = 0; i + 5 <= bits.length; i += 5) out += A[parseInt(bits.slice(i, i + 5), 2)]; return out; };
const decode = (s) => { let bits = ''; for (const ch of s.replace(/=+$/, '').toUpperCase()) bits += A.indexOf(ch).toString(2).padStart(5, '0'); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
export function code(secret, at = Date.now(), step = 0) {
  const n = Math.floor(at / 30000) + step, buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(n));
  const h = createHmac('sha1', decode(secret)).update(buf).digest(), o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1000000)).padStart(6, '0');
}
export const check = (secret, given) => [-1, 0, 1].some((s) => code(secret, Date.now(), s) === String(given ?? '').trim());
