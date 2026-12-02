import { verify } from 'hono/jwt';

export async function authMiddleware(c, next) {
  const authHeader = c.req.header('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Authentication required. Please log in.' }, 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return c.json({ error: 'Authentication token is missing.' }, 401);
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    console.error('JWT_SECRET is not configured.');
    return c.json({ error: 'Server authentication misconfiguration.' }, 500);
  }

  try {
    const payload = await verify(token, secret, 'HS256');
    if (!payload || typeof payload.sub !== 'string') {
      return c.json({ error: 'Invalid authentication token.' }, 401);
    }
    c.set('userId', payload.sub);
    await next();
  } catch {
    return c.json({ error: 'Invalid or expired authentication token.' }, 401);
  }
}
