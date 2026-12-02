const stores = new Map();

export function createRateLimiter({
  name = 'default',
  windowMs = 15 * 60 * 1000,
  max = 20,
  message = 'Too many requests. Please try again shortly.',
} = {}) {
  const bucket = new Map();
  stores.set(name, bucket);

  return async function rateLimitMiddleware(c, next) {
    if (process.env.DISABLE_RATE_LIMIT === 'true') {
      await next();
      return;
    }

    const forwarded = c.req.header('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : 'local';
    const userId = c.get('userId');
    const key = userId ? `user:${userId}` : `ip:${ip}`;
    const now = Date.now();

    // Opportunistic cleanup to keep memory bounded
    if (bucket.size > 2000) {
      for (const [k, entry] of bucket.entries()) {
        if (entry.resetAt <= now) bucket.delete(k);
      }
    }

    let entry = bucket.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      bucket.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);

    c.header('X-RateLimit-Limit', String(max));
    c.header('X-RateLimit-Remaining', String(remaining));

    if (entry.count > max) {
      c.header('Retry-After', String(retryAfterSec));
      return c.json({ error: message }, 429);
    }

    await next();
  };
}

export function resetRateLimiters() {
  for (const bucket of stores.values()) {
    bucket.clear();
  }
}
