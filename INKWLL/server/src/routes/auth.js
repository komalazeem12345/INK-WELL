import { Hono } from 'hono';
import { sign } from 'hono/jwt';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import User from '../models/User.js';
import { authMiddleware } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

const authRoutes = new Hono();

const authRateLimiter = createRateLimiter({
  name: 'auth',
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many authentication attempts. Please wait a few minutes and try again.',
});

const signupSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters long')
    .max(80, 'Name must be under 80 characters'),
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .email('Please provide a valid email address')
    .transform((v) => v.toLowerCase()),
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters long')
    .max(128, 'Password must be under 128 characters')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .email('Please provide a valid email address')
    .transform((v) => v.toLowerCase()),
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required'),
});

const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

async function issueToken(userId) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not set.');
  }
  const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  return sign({ sub: userId.toString(), exp }, secret, 'HS256');
}

authRoutes.post('/signup', authRateLimiter, async (c) => {
  const body = await c.req.json();
  const { name, email, password } = signupSchema.parse(body);

  const existing = await User.findOne({ email });
  if (existing) {
    return c.json({ error: 'An account with this email already exists.' }, 409);
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  try {
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
    });

    const token = await issueToken(user._id);
    return c.json({ token, user: user.toJSON() }, 201);
  } catch (err) {
    if (err?.code === 11000) {
      return c.json({ error: 'An account with this email already exists.' }, 409);
    }
    throw err;
  }
});

authRoutes.post('/login', authRateLimiter, async (c) => {
  const body = await c.req.json();
  const { email, password } = loginSchema.parse(body);

  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  const token = await issueToken(user._id);
  return c.json({ token, user: user.toJSON() });
});

authRoutes.get('/me', authMiddleware, async (c) => {
  const userId = c.get('userId');
  const user = await User.findById(userId);
  if (!user) {
    return c.json({ error: 'User account not found.' }, 401);
  }
  return c.json({ user: user.toJSON() });
});

export default authRoutes;
