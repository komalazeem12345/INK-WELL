import { Hono } from 'hono';
import mongoose from 'mongoose';
import Topic from '../models/Topic.js';
import { authMiddleware } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { generateQuizFromContent } from '../services/ai.js';

export function createQuizRoutes({ generateQuiz = generateQuizFromContent } = {}) {
  const quizRoutes = new Hono();

  const quizRateLimiter = createRateLimiter({
    name: 'quiz',
    windowMs: 15 * 60 * 1000,
    max: 12,
    message: 'Quiz generation limit reached. Please wait a few minutes before generating more quizzes.',
  });

  // POST /api/topics/:id/quiz — generate (or return cached) 3 multiple-choice questions
  quizRoutes.post('/:id/quiz', authMiddleware, quizRateLimiter, async (c) => {
    const userId = c.get('userId');
    const { id } = c.req.param();

    if (!mongoose.isValidObjectId(id)) {
      return c.json({ error: 'Topic not found.' }, 404);
    }

    const topic = await Topic.findOne({ _id: id, user: userId });
    if (!topic) {
      return c.json({ error: 'Topic not found.' }, 404);
    }

    let regenerate = c.req.query('regenerate') === 'true';
    if (!regenerate) {
      const body = await c.req.json().catch(() => ({}));
      regenerate = Boolean(body?.regenerate);
    }

    if (!regenerate && Array.isArray(topic.quiz) && topic.quiz.length === 3) {
      return c.json({ quiz: topic.quiz, cached: true });
    }

    const quiz = await generateQuiz(topic.content, topic.title);
    topic.quiz = quiz;
    await topic.save();

    return c.json({ quiz: topic.quiz, cached: false });
  });

  return quizRoutes;
}

export default createQuizRoutes();
