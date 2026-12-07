import { getDb } from './db';

interface AttemptRecord {
  count: number;
  first_attempt_at: number;
  blocked_until: number;
}

const USER_MAX_ATTEMPTS = 5;
const USER_WINDOW_MS = 5 * 60 * 1000;
const USER_BLOCK_MS = 60 * 1000;

const IP_MAX_ATTEMPTS = 15;
const IP_WINDOW_MS = 5 * 60 * 1000;
const IP_BLOCK_MS = 5 * 60 * 1000;

const GLOBAL_USER_MAX_ATTEMPTS = 10;
const GLOBAL_USER_WINDOW_MS = 10 * 60 * 1000;
const GLOBAL_USER_BLOCK_MS = 3 * 60 * 1000;

function ensureRateLimitTable() {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      first_attempt_at INTEGER NOT NULL,
      blocked_until INTEGER NOT NULL DEFAULT 0
    );
  `);
  return db;
}

function getRecord(db: ReturnType<typeof getDb>, key: string): AttemptRecord | undefined {
  return db
    .prepare('SELECT count, first_attempt_at, blocked_until FROM rate_limits WHERE key = ?')
    .get(key) as AttemptRecord | undefined;
}

function upsertRecord(db: ReturnType<typeof getDb>, key: string, rec: AttemptRecord): void {
  db.prepare(
    `INSERT INTO rate_limits (key, count, first_attempt_at, blocked_until)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = excluded.count,
       first_attempt_at = excluded.first_attempt_at,
       blocked_until = excluded.blocked_until`
  ).run(key, rec.count, rec.first_attempt_at, rec.blocked_until);
}

function cleanupExpired(db: ReturnType<typeof getDb>, now: number): void {
  const oldestWindow = Math.max(USER_WINDOW_MS, IP_WINDOW_MS, GLOBAL_USER_WINDOW_MS);
  db.prepare('DELETE FROM rate_limits WHERE ? - first_attempt_at > ? AND ? > blocked_until').run(
    now,
    oldestWindow,
    now
  );
}

export function checkLoginRateLimit(
  userKey: string,
  ip: string,
  usernameOnly?: string
): {
  allowed: boolean;
  retryAfterSeconds?: number;
  reason?: 'user' | 'ip';
} {
  const db = ensureRateLimitTable();
  const now = Date.now();
  cleanupExpired(db, now);

  const ipRec = getRecord(db, `ip:${ip}`);
  if (ipRec && ipRec.blocked_until > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((ipRec.blocked_until - now) / 1000)),
      reason: 'ip',
    };
  }

  if (usernameOnly) {
    const globalUserRec = getRecord(db, `guser:${usernameOnly.toLowerCase()}`);
    if (globalUserRec && globalUserRec.blocked_until > now) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((globalUserRec.blocked_until - now) / 1000)),
        reason: 'user',
      };
    }
  }

  const userRec = getRecord(db, `user:${userKey}`);
  if (userRec && userRec.blocked_until > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((userRec.blocked_until - now) / 1000)),
      reason: 'user',
    };
  }

  return { allowed: true };
}

function incrementTier(
  db: ReturnType<typeof getDb>,
  key: string,
  windowMs: number,
  maxAttempts: number,
  blockMs: number,
  now: number
): AttemptRecord {
  let rec = getRecord(db, key);
  if (!rec || now - rec.first_attempt_at > windowMs) {
    rec = { count: 0, first_attempt_at: now, blocked_until: 0 };
  }
  rec.count += 1;
  if (rec.count >= maxAttempts) {
    rec.blocked_until = now + blockMs;
  }
  upsertRecord(db, key, rec);
  return rec;
}

export function recordFailedLogin(
  userKey: string,
  ip: string,
  usernameOnly?: string
): {
  isBlocked: boolean;
  remainingAttempts: number;
  retryAfterSeconds?: number;
  reason?: 'user' | 'ip';
} {
  const db = ensureRateLimitTable();
  const now = Date.now();

  const ipRec = incrementTier(db, `ip:${ip}`, IP_WINDOW_MS, IP_MAX_ATTEMPTS, IP_BLOCK_MS, now);
  const userRec = incrementTier(
    db,
    `user:${userKey}`,
    USER_WINDOW_MS,
    USER_MAX_ATTEMPTS,
    USER_BLOCK_MS,
    now
  );
  const globalUserRec = usernameOnly
    ? incrementTier(
        db,
        `guser:${usernameOnly.toLowerCase()}`,
        GLOBAL_USER_WINDOW_MS,
        GLOBAL_USER_MAX_ATTEMPTS,
        GLOBAL_USER_BLOCK_MS,
        now
      )
    : null;

  if (ipRec.count >= IP_MAX_ATTEMPTS) {
    return {
      isBlocked: true,
      remainingAttempts: 0,
      retryAfterSeconds: Math.ceil(IP_BLOCK_MS / 1000),
      reason: 'ip',
    };
  }

  if (globalUserRec && globalUserRec.count >= GLOBAL_USER_MAX_ATTEMPTS) {
    return {
      isBlocked: true,
      remainingAttempts: 0,
      retryAfterSeconds: Math.ceil(GLOBAL_USER_BLOCK_MS / 1000),
      reason: 'user',
    };
  }

  if (userRec.count >= USER_MAX_ATTEMPTS) {
    return {
      isBlocked: true,
      remainingAttempts: 0,
      retryAfterSeconds: Math.ceil(USER_BLOCK_MS / 1000),
      reason: 'user',
    };
  }

  return {
    isBlocked: false,
    remainingAttempts: Math.min(USER_MAX_ATTEMPTS - userRec.count, IP_MAX_ATTEMPTS - ipRec.count),
  };
}

export function resetLoginRateLimit(userKey: string, usernameOnly?: string): void {
  const db = ensureRateLimitTable();
  db.prepare('DELETE FROM rate_limits WHERE key = ?').run(`user:${userKey}`);
  if (usernameOnly) {
    db.prepare('DELETE FROM rate_limits WHERE key = ?').run(`guser:${usernameOnly.toLowerCase()}`);
  }
}
