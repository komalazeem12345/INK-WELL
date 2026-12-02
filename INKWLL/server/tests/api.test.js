import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import Topic from '../src/models/Topic.js';
import { createApp } from '../src/app.js';
import { resetRateLimiters } from '../src/middleware/rateLimit.js';
import {
  generateQuizFromContent,
  parseAndValidateQuiz,
  QuizGenerationError,
  stripCodeFences,
} from '../src/services/ai.js';

process.env.JWT_SECRET = 'test_super_secret_jwt_key_at_least_32_characters_long_12345';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';

// ---------------------------------------------------------------------------
// Lightweight in-memory store backing User & Topic Mongoose models for fast,
// deterministic offline testing of all routes, auth, ownership & rate limits.
// ---------------------------------------------------------------------------
const usersStore = new Map();
const topicsStore = new Map();

function resetStores() {
  usersStore.clear();
  topicsStore.clear();
  resetRateLimiters();
}

function hydrateUserDoc(record, includePassword = false) {
  const doc = new User({
    _id: record._id,
    name: record.name,
    email: record.email,
    password: record.password,
  });
  doc.createdAt = record.createdAt;
  doc.updatedAt = record.updatedAt;
  if (!includePassword) {
    doc.password = undefined;
  }
  return doc;
}

function hydrateTopicDoc(record) {
  const doc = new Topic({
    _id: record._id,
    user: record.user,
    title: record.title,
    content: record.content,
    tags: record.tags,
    quiz: record.quiz,
  });
  doc.createdAt = record.createdAt;
  doc.updatedAt = record.updatedAt;
  doc.save = async function saveTopic() {
    const updated = {
      ...record,
      title: doc.title,
      content: doc.content,
      tags: [...doc.tags],
      quiz: doc.quiz.map((q) => ({
        question: q.question,
        options: [...q.options],
        answerIndex: q.answerIndex,
      })),
      updatedAt: new Date(),
    };
    topicsStore.set(String(record._id), updated);
    doc.updatedAt = updated.updatedAt;
    return doc;
  };
  return doc;
}

User.findOne = (filter = {}) => {
  const match = [...usersStore.values()].find(
    (u) => !filter.email || u.email === filter.email
  );
  return {
    select(projection) {
      const includePw = String(projection).includes('+password');
      return Promise.resolve(match ? hydrateUserDoc(match, includePw) : null);
    },
    then(resolve, reject) {
      return Promise.resolve(match ? hydrateUserDoc(match, false) : null).then(
        resolve,
        reject
      );
    },
  };
};

User.findById = async (id) => {
  const match = usersStore.get(String(id));
  return match ? hydrateUserDoc(match, false) : null;
};

User.create = async ({ name, email, password }) => {
  const dup = [...usersStore.values()].find((u) => u.email === email);
  if (dup) {
    const err = new Error('Duplicate email');
    err.code = 11000;
    throw err;
  }
  const _id = new mongoose.Types.ObjectId();
  const now = new Date();
  const record = { _id, name, email, password, createdAt: now, updatedAt: now };
  usersStore.set(String(_id), record);
  return hydrateUserDoc(record, false);
};

function matchesTopicFilter(record, filter = {}) {
  if (filter.user && String(record.user) !== String(filter.user)) return false;
  if (filter._id && String(record._id) !== String(filter._id)) return false;
  if (filter.tags && !record.tags.includes(filter.tags)) return false;
  if (Array.isArray(filter.$or)) {
    const anyMatch = filter.$or.some((cond) => {
      if (cond.title instanceof RegExp && cond.title.test(record.title)) return true;
      if (cond.content instanceof RegExp && cond.content.test(record.content)) return true;
      if (
        cond.tags instanceof RegExp &&
        record.tags.some((t) => cond.tags.test(t))
      ) {
        return true;
      }
      return false;
    });
    if (!anyMatch) return false;
  }
  return true;
}

Topic.create = async ({ user, title, content, tags = [] }) => {
  const _id = new mongoose.Types.ObjectId();
  const now = new Date();
  const record = {
    _id,
    user: new mongoose.Types.ObjectId(String(user)),
    title,
    content,
    tags,
    quiz: [],
    createdAt: now,
    updatedAt: now,
  };
  topicsStore.set(String(_id), record);
  return hydrateTopicDoc(record);
};

Topic.findOne = async (filter = {}) => {
  const match = [...topicsStore.values()].find((t) => matchesTopicFilter(t, filter));
  return match ? hydrateTopicDoc(match) : null;
};

Topic.findOneAndDelete = async (filter = {}) => {
  const match = [...topicsStore.values()].find((t) => matchesTopicFilter(t, filter));
  if (!match) return null;
  topicsStore.delete(String(match._id));
  return hydrateTopicDoc(match);
};

Topic.countDocuments = async (filter = {}) => {
  return [...topicsStore.values()].filter((t) => matchesTopicFilter(t, filter)).length;
};

Topic.distinct = async (_field, filter = {}) => {
  const set = new Set();
  for (const t of topicsStore.values()) {
    if (matchesTopicFilter(t, filter)) {
      for (const tag of t.tags) set.add(tag);
    }
  }
  return [...set];
};

Topic.find = (filter = {}) => {
  let list = [...topicsStore.values()].filter((t) => matchesTopicFilter(t, filter));
  return {
    sort() {
      list = list.sort((a, b) => b.updatedAt - a.updatedAt);
      return this;
    },
    skip(n) {
      list = list.slice(n);
      return this;
    },
    limit(n) {
      list = list.slice(0, n);
      return Promise.resolve(list.map(hydrateTopicDoc));
    },
  };
};

// ---------------------------------------------------------------------------
// 1. AI Quiz Service Unit Tests
// ---------------------------------------------------------------------------
test('AI service strips code fences, validates 3 MCQs, and truncates long notes', async () => {
  const fenced = '```json\n' +
    JSON.stringify([
      { question: 'What is ATP?', options: ['Energy currency', 'Lipid', 'DNA', 'Enzyme'], answerIndex: 0 },
      { question: 'Where does glycolysis occur?', options: ['Nucleus', 'Cytosol', 'Matrix', 'Golgi'], answerIndex: 1 },
      { question: 'Final electron acceptor?', options: ['CO2', 'NADH', 'Oxygen', 'Pyruvate'], answerIndex: 2 },
    ]) +
    '\n```';

  assert.equal(stripCodeFences(fenced).startsWith('['), true);
  const parsed = parseAndValidateQuiz(fenced);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[1].answerIndex, 1);

  let capturedPrompt = '';
  let attempts = 0;

  // First attempt returns bad output; retry succeeds!
  const mockFetch = async (_url, init) => {
    attempts += 1;
    const body = JSON.parse(init.body);
    capturedPrompt = body.contents[0].parts[0].text;
    if (attempts === 1) {
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'not valid json!' }] } }],
        }),
      };
    }
    return {
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: fenced }] } }],
      }),
    };
  };

  const hugeNotes = 'A'.repeat(6000);
  const quiz = await generateQuizFromContent(hugeNotes, 'Bio 101', {
    apiKey: 'fake-key',
    fetchImpl: mockFetch,
  });

  assert.equal(attempts, 2, 'Should retry once after bad AI output');
  assert.equal(quiz.length, 3);
  assert.equal(capturedPrompt.includes('A'.repeat(4001)), false, 'Should truncate notes at 4000 chars');
});

test('AI service throws friendly QuizGenerationError when both attempts fail', async () => {
  const failingFetch = async () => ({
    ok: true,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: '{"broken": true}' }] } }],
    }),
  });

  await assert.rejects(
    () =>
      generateQuizFromContent('Photosynthesis converts light energy into chemical energy.', 'Botany', {
        apiKey: 'fake-key',
        fetchImpl: failingFetch,
      }),
    (err) => err instanceof QuizGenerationError && err.statusCode === 502
  );
});

// ---------------------------------------------------------------------------
// 2. Auth, Ownership Security & End-to-End CRUD + Quiz API Tests
// ---------------------------------------------------------------------------
const SAMPLE_QUIZ = [
  { question: 'What protocol powers the web?', options: ['FTP', 'HTTP/HTTPS', 'SMTP', 'SSH'], answerIndex: 1 },
  { question: 'Which status means Unauthorized?', options: ['200', '301', '401', '500'], answerIndex: 2 },
  { question: 'Which method deletes a resource?', options: ['GET', 'POST', 'PUT', 'DELETE'], answerIndex: 3 },
];

test('Signup rejects weak passwords and duplicate emails, and never leaks password hash', async () => {
  resetStores();
  const app = createApp({ generateQuiz: async () => SAMPLE_QUIZ });

  // Weak password rejected
  const weakRes = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alice', email: 'alice@example.com', password: 'short' }),
  });
  assert.equal(weakRes.status, 400);

  // Valid signup succeeds
  const okRes = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alice', email: 'ALICE@example.com', password: 'Password123' }),
  });
  assert.equal(okRes.status, 201);
  const okData = await okRes.json();
  assert.ok(okData.token);
  assert.equal(okData.user.email, 'alice@example.com');
  assert.equal('password' in okData.user, false, 'Password field must never be returned');

  // Duplicate email fails with 409
  const dupRes = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alice 2', email: 'alice@example.com', password: 'Password123' }),
  });
  assert.equal(dupRes.status, 409);
});

test('Login rejects wrong password, issues valid JWT, and /topics requires auth', async () => {
  resetStores();
  const app = createApp({ generateQuiz: async () => SAMPLE_QUIZ });

  await app.request('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Bob', email: 'bob@example.com', password: 'Password123' }),
  });

  // Wrong password -> 401
  const badLogin = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'bob@example.com', password: 'WrongPassword9' }),
  });
  assert.equal(badLogin.status, 401);

  // Unauthenticated access to /api/topics -> 401
  const noTokenRes = await app.request('/api/topics');
  assert.equal(noTokenRes.status, 401);

  // Valid login -> 200 + token + /api/auth/me works
  const goodLogin = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'bob@example.com', password: 'Password123' }),
  });
  assert.equal(goodLogin.status, 200);
  const { token } = await goodLogin.json();

  const meRes = await app.request('/api/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(meRes.status, 200);
  const meData = await meRes.json();
  assert.equal(meData.user.email, 'bob@example.com');
});

test('User B cannot read, update, delete, or quiz User A topic (returns 404), and CRUD + Quiz caching works', async () => {
  resetStores();
  let aiCallCount = 0;
  const app = createApp({
    generateQuiz: async () => {
      aiCallCount += 1;
      return SAMPLE_QUIZ;
    },
  });

  // Register User A & User B
  const resA = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'User A', email: 'usera@example.com', password: 'Password123' }),
  });
  const { token: tokenA } = await resA.json();

  const resB = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'User B', email: 'userb@example.com', password: 'Password123' }),
  });
  const { token: tokenB, user: userB } = await resB.json();

  // User A creates topic (attempting to spoof user ID in body should be ignored)
  const createRes = await app.request('/api/topics', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({
      user: userB.id,
      title: 'HTTP & REST Fundamentals',
      content: 'HTTP methods include GET, POST, PUT, and DELETE over stateless connections.',
      tags: ['#Networking', 'Web Dev'],
    }),
  });
  assert.equal(createRes.status, 201);
  const { topic } = await createRes.json();
  assert.deepEqual(topic.tags, ['networking', 'web-dev']);
  assert.notEqual(String(topic.user), String(userB.id), 'Must ignore userId from body');

  // User B tries GET, PUT, DELETE, and POST /quiz on User A's topic -> all 404!
  const bRead = await app.request(`/api/topics/${topic.id}`, {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  assert.equal(bRead.status, 404);

  const bEdit = await app.request(`/api/topics/${topic.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenB}`,
    },
    body: JSON.stringify({ title: 'Hacked', content: 'Hacked study content here!' }),
  });
  assert.equal(bEdit.status, 404);

  const bQuiz = await app.request(`/api/topics/${topic.id}/quiz`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  assert.equal(bQuiz.status, 404);

  const bDelete = await app.request(`/api/topics/${topic.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  assert.equal(bDelete.status, 404);

  // User A generates quiz -> calls AI once, caches on topic, returns cached on 2nd call
  const quizRes1 = await app.request(`/api/topics/${topic.id}/quiz`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(quizRes1.status, 200);
  const quizData1 = await quizRes1.json();
  assert.equal(quizData1.quiz.length, 3);
  assert.equal(quizData1.cached, false);
  assert.equal(aiCallCount, 1);

  const quizRes2 = await app.request(`/api/topics/${topic.id}/quiz`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  const quizData2 = await quizRes2.json();
  assert.equal(quizData2.cached, true);
  assert.equal(aiCallCount, 1, 'Cached quiz should avoid re-calling AI');

  // Search & tag filtering for User A
  const listByTag = await app.request('/api/topics?tag=networking', {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  const listData = await listByTag.json();
  assert.equal(listData.topics.length, 1);
  assert.deepEqual(listData.allTags, ['networking', 'web-dev']);

  // Update & Delete by User A
  const updateRes = await app.request(`/api/topics/${topic.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({
      title: 'Updated HTTP Notes',
      content: 'Updated content covering status codes and TLS handshakes.',
      tags: ['networking'],
    }),
  });
  assert.equal(updateRes.status, 200);

  const deleteRes = await app.request(`/api/topics/${topic.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(deleteRes.status, 200);
});

test('Rate limiter blocks excessive auth requests with 429 and Retry-After header', async () => {
  resetStores();
  const app = createApp({ generateQuiz: async () => SAMPLE_QUIZ });

  let lastStatus = 0;
  let retryAfter = null;
  for (let i = 0; i < 21; i += 1) {
    const res = await app.request('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '203.0.113.42',
      },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'Password123' }),
    });
    lastStatus = res.status;
    retryAfter = res.headers.get('Retry-After');
  }

  assert.equal(lastStatus, 429);
  assert.ok(Number(retryAfter) > 0);
});
