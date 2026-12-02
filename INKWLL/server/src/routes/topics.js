import { Hono } from 'hono';
import mongoose from 'mongoose';
import { z } from 'zod';
import Topic from '../models/Topic.js';
import { authMiddleware } from '../middleware/auth.js';

const topicRoutes = new Hono();

topicRoutes.use('*', authMiddleware);

function normalizeTags(rawTags) {
  if (!Array.isArray(rawTags)) return [];
  const seen = new Set();
  const result = [];

  for (const item of rawTags) {
    if (typeof item !== 'string') continue;
    const cleaned = item
      .trim()
      .replace(/^#+/, '')
      .replace(/\s+/g, '-')
      .toLowerCase()
      .slice(0, 30);

    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
    }
    if (result.length >= 12) break;
  }

  return result;
}

const topicInputSchema = z.object({
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(1, 'Title cannot be empty')
    .max(200, 'Title must be 200 characters or fewer'),
  content: z
    .string({ required_error: 'Study content is required' })
    .trim()
    .min(1, 'Study content cannot be empty')
    .max(50000, 'Study content must be 50,000 characters or fewer'),
  tags: z.array(z.string()).optional().default([]),
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET /api/topics — list authenticated user's topics with search, tag filter, and pagination
topicRoutes.get('/', async (c) => {
  const userId = c.get('userId');
  const search = (c.req.query('search') || '').trim();
  const tag = (c.req.query('tag') || '').trim().toLowerCase();
  const page = Math.max(1, Number.parseInt(c.req.query('page') || '1', 10) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Number.parseInt(c.req.query('limit') || '9', 10) || 9)
  );

  const filter = { user: userId };

  if (tag) {
    filter.tags = tag;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: regex }, { content: regex }, { tags: regex }];
  }

  const [topics, total, allTags] = await Promise.all([
    Topic.find(filter)
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Topic.countDocuments(filter),
    Topic.distinct('tags', { user: userId }),
  ]);

  return c.json({
    topics: topics.map((t) => t.toJSON()),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    allTags: allTags.sort(),
  });
});

// POST /api/topics — create a new topic owned by the authenticated user
topicRoutes.post('/', async (c) => {
  const userId = c.get('userId');
  const body = await c.req.json();
  const { title, content, tags } = topicInputSchema.parse(body);

  const topic = await Topic.create({
    user: userId,
    title,
    content,
    tags: normalizeTags(tags),
  });

  return c.json({ topic: topic.toJSON() }, 201);
});

// GET /api/topics/:id — read a single topic (strict ownership check)
topicRoutes.get('/:id', async (c) => {
  const userId = c.get('userId');
  const { id } = c.req.param();

  if (!mongoose.isValidObjectId(id)) {
    return c.json({ error: 'Topic not found.' }, 404);
  }

  const topic = await Topic.findOne({ _id: id, user: userId });
  if (!topic) {
    return c.json({ error: 'Topic not found.' }, 404);
  }

  return c.json({ topic: topic.toJSON() });
});

// PUT /api/topics/:id — update a topic (strict ownership check)
topicRoutes.put('/:id', async (c) => {
  const userId = c.get('userId');
  const { id } = c.req.param();

  if (!mongoose.isValidObjectId(id)) {
    return c.json({ error: 'Topic not found.' }, 404);
  }

  const body = await c.req.json();
  const { title, content, tags } = topicInputSchema.parse(body);

  const topic = await Topic.findOne({ _id: id, user: userId });
  if (!topic) {
    return c.json({ error: 'Topic not found.' }, 404);
  }

  topic.title = title;
  topic.content = content;
  topic.tags = normalizeTags(tags);
  await topic.save();

  return c.json({ topic: topic.toJSON() });
});

// DELETE /api/topics/:id — delete a topic (strict ownership check)
topicRoutes.delete('/:id', async (c) => {
  const userId = c.get('userId');
  const { id } = c.req.param();

  if (!mongoose.isValidObjectId(id)) {
    return c.json({ error: 'Topic not found.' }, 404);
  }

  const deleted = await Topic.findOneAndDelete({ _id: id, user: userId });
  if (!deleted) {
    return c.json({ error: 'Topic not found.' }, 404);
  }

  return c.json({ message: 'Topic deleted successfully.' });
});

export default topicRoutes;
