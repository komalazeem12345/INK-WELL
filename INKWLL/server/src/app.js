import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { ZodError } from 'zod';
import authRoutes from './routes/auth.js';
import topicRoutes from './routes/topics.js';
import { createQuizRoutes } from './routes/quiz.js';
import { QuizGenerationError } from './services/ai.js';

export function createApp({ generateQuiz } = {}) {
  const app = new Hono();

  const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    '/api/*',
    cors({
      origin: (origin) => {
        if (!origin) return allowedOrigins[0];
        return allowedOrigins.includes(origin) ? origin : null;
      },
      allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      exposeHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'Retry-After'],
      maxAge: 86400,
    })
  );

  app.get('/api/health', (c) =>
    c.json({
      status: 'ok',
      service: 'inkwell-api',
      timestamp: new Date().toISOString(),
    })
  );

  app.route('/api/auth', authRoutes);
  app.route('/api/topics', createQuizRoutes(generateQuiz ? { generateQuiz } : {}));
  app.route('/api/topics', topicRoutes);

  app.notFound((c) => c.json({ error: 'Endpoint not found.' }, 404));

  app.onError((err, c) => {
    if (err instanceof ZodError) {
      const details = err.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      return c.json(
        {
          error: details[0]?.message || 'Invalid input.',
          details,
        },
        400
      );
    }

    if (err instanceof SyntaxError && err.message.toLowerCase().includes('json')) {
      return c.json({ error: 'Malformed JSON request body.' }, 400);
    }

    if (err instanceof QuizGenerationError) {
      return c.json({ error: err.message }, err.statusCode || 502);
    }

    console.error('Unhandled API Error:', err);
    return c.json({ error: 'An unexpected server error occurred.' }, 500);
  });

  return app;
}

const app = createApp();
export default app;
