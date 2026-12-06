interface AttemptRecord {
  count: number;
  firstAttemptAt: number;
  blockedUntil: number;
}

const USER_MAX_ATTEMPTS = 5;
const USER_WINDOW_MS = 5 * 60 * 1000;
const USER_BLOCK_MS = 60 * 1000;

const IP_MAX_ATTEMPTS = 15;
const IP_WINDOW_MS = 5 * 60 * 1000;
const IP_BLOCK_MS = 5 * 60 * 1000;

const CLEANUP_THRESHOLD = 200;

const userAttempts = new Map<string, AttemptRecord>();
const ipAttempts = new Map<string, AttemptRecord>();

function cleanupExpiredMap(map: Map<string, AttemptRecord>, windowMs: number, now: number) {
  if (map.size < CLEANUP_THRESHOLD) return;
  for (const [key, rec] of map.entries()) {
    if (now - rec.firstAttemptAt > windowMs && now > rec.blockedUntil) {
      map.delete(key);
    }
  }
}

export function checkLoginRateLimit(userKey: string, ip: string): {
  allowed: boolean;
  retryAfterSeconds?: number;
  reason?: 'user' | 'ip';
} {
  const now = Date.now();
  cleanupExpiredMap(userAttempts, USER_WINDOW_MS, now);
  cleanupExpiredMap(ipAttempts, IP_WINDOW_MS, now);

  // 1. IP global tier check (protects against multi-username brute force)
  const ipRec = ipAttempts.get(ip);
  if (ipRec && ipRec.blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((ipRec.blockedUntil - now) / 1000)),
      reason: 'ip',
    };
  }

  // 2. Specific user tier check
  const userRec = userAttempts.get(userKey);
  if (userRec && userRec.blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((userRec.blockedUntil - now) / 1000)),
      reason: 'user',
    };
  }

  return { allowed: true };
}

export function recordFailedLogin(userKey: string, ip: string): {
  isBlocked: boolean;
  remainingAttempts: number;
  retryAfterSeconds?: number;
  reason?: 'user' | 'ip';
} {
  const now = Date.now();

  // Tier 1: IP tracking
  let ipRec = ipAttempts.get(ip);
  if (!ipRec || now - ipRec.firstAttemptAt > IP_WINDOW_MS) {
    ipRec = { count: 0, firstAttemptAt: now, blockedUntil: 0 };
  }
  ipRec.count += 1;
  if (ipRec.count >= IP_MAX_ATTEMPTS) {
    ipRec.blockedUntil = now + IP_BLOCK_MS;
  }
  ipAttempts.set(ip, ipRec);

  // Tier 2: User key tracking
  let userRec = userAttempts.get(userKey);
  if (!userRec || now - userRec.firstAttemptAt > USER_WINDOW_MS) {
    userRec = { count: 0, firstAttemptAt: now, blockedUntil: 0 };
  }
  userRec.count += 1;
  if (userRec.count >= USER_MAX_ATTEMPTS) {
    userRec.blockedUntil = now + USER_BLOCK_MS;
  }
  userAttempts.set(userKey, userRec);

  if (ipRec.count >= IP_MAX_ATTEMPTS) {
    return {
      isBlocked: true,
      remainingAttempts: 0,
      retryAfterSeconds: Math.ceil(IP_BLOCK_MS / 1000),
      reason: 'ip',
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
    remainingAttempts: Math.min(
      USER_MAX_ATTEMPTS - userRec.count,
      IP_MAX_ATTEMPTS - ipRec.count
    ),
  };
}

export function resetLoginRateLimit(userKey: string): void {
  userAttempts.delete(userKey);
  // IP record intentionally retained to prevent spray bypass via single valid account
}
