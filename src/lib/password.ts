import crypto from 'crypto';

const MODERN_ITERATIONS = 210000;
const LEGACY_ITERATIONS = 10000;
const KEY_LEN = 64;

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.pbkdf2Sync(password, s, MODERN_ITERATIONS, KEY_LEN, 'sha512').toString('hex');
  return { hash: `v2:${MODERN_ITERATIONS}:${derived}`, salt: s };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  try {
    let iterations = LEGACY_ITERATIONS;
    let expectedHex = storedHash;

    if (storedHash.startsWith('v2:')) {
      const parts = storedHash.split(':');
      if (parts.length !== 3) return false;
      const parsedIter = parseInt(parts[1], 10);
      if (!Number.isFinite(parsedIter) || parsedIter < 10000) return false;
      iterations = parsedIter;
      expectedHex = parts[2];
    }

    const result = crypto.pbkdf2Sync(password, salt, iterations, KEY_LEN, 'sha512').toString('hex');
    const a = Buffer.from(result, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function needsPasswordRehash(storedHash: string): boolean {
  return !storedHash.startsWith(`v2:${MODERN_ITERATIONS}:`);
}
