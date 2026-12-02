import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Topic from '../models/Topic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../.data');
const DATA_FILE = path.join(DATA_DIR, 'dev-db.json');

function loadSnapshot() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      return {
        users: Array.isArray(raw.users) ? raw.users : [],
        topics: Array.isArray(raw.topics) ? raw.topics : [],
      };
    }
  } catch (err) {
    console.warn('Starting fresh local dev store:', err.message);
  }
  return { users: [], topics: [] };
}

function saveSnapshot(usersMap, topicsMap) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const payload = {
    users: [...usersMap.values()],
    topics: [...topicsMap.values()],
  };
  fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), 'utf8');
}

export function enableLocalDevStore() {
  const initial = loadSnapshot();
  const usersStore = new Map(initial.users.map((u) => [String(u._id), u]));
  const topicsStore = new Map(initial.topics.map((t) => [String(t._id), t]));

  const persist = () => saveSnapshot(usersStore, topicsStore);

  function hydrateUserDoc(record, includePassword = false) {
    const doc = new User({
      _id: new mongoose.Types.ObjectId(String(record._id)),
      name: record.name,
      email: record.email,
      password: record.password,
    });
    doc.createdAt = new Date(record.createdAt);
    doc.updatedAt = new Date(record.updatedAt);
    if (!includePassword) {
      doc.password = undefined;
    }
    return doc;
  }

  function hydrateTopicDoc(record) {
    const doc = new Topic({
      _id: new mongoose.Types.ObjectId(String(record._id)),
      user: new mongoose.Types.ObjectId(String(record.user)),
      title: record.title,
      content: record.content,
      tags: record.tags || [],
      quiz: record.quiz || [],
    });
    doc.createdAt = new Date(record.createdAt);
    doc.updatedAt = new Date(record.updatedAt);

    doc.save = async function saveTopic() {
      const updated = {
        ...record,
        title: doc.title,
        content: doc.content,
        tags: [...(doc.tags || [])],
        quiz: (doc.quiz || []).map((q) => ({
          question: q.question,
          options: [...q.options],
          answerIndex: q.answerIndex,
        })),
        updatedAt: new Date().toISOString(),
      };
      topicsStore.set(String(record._id), updated);
      persist();
      doc.updatedAt = new Date(updated.updatedAt);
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
    const _id = new mongoose.Types.ObjectId().toString();
    const now = new Date().toISOString();
    const record = { _id, name, email, password, createdAt: now, updatedAt: now };
    usersStore.set(_id, record);
    persist();
    return hydrateUserDoc(record, false);
  };

  function matchesTopicFilter(record, filter = {}) {
    if (filter.user && String(record.user) !== String(filter.user)) return false;
    if (filter._id && String(record._id) !== String(filter._id)) return false;
    if (filter.tags && !(record.tags || []).includes(filter.tags)) return false;
    if (Array.isArray(filter.$or)) {
      const anyMatch = filter.$or.some((cond) => {
        if (cond.title instanceof RegExp && cond.title.test(record.title)) return true;
        if (cond.content instanceof RegExp && cond.content.test(record.content)) return true;
        if (
          cond.tags instanceof RegExp &&
          (record.tags || []).some((t) => cond.tags.test(t))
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
    const _id = new mongoose.Types.ObjectId().toString();
    const now = new Date().toISOString();
    const record = {
      _id,
      user: String(user),
      title,
      content,
      tags,
      quiz: [],
      createdAt: now,
      updatedAt: now,
    };
    topicsStore.set(_id, record);
    persist();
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
    persist();
    return hydrateTopicDoc(match);
  };

  Topic.countDocuments = async (filter = {}) => {
    return [...topicsStore.values()].filter((t) => matchesTopicFilter(t, filter)).length;
  };

  Topic.distinct = async (_field, filter = {}) => {
    const set = new Set();
    for (const t of topicsStore.values()) {
      if (matchesTopicFilter(t, filter)) {
        for (const tag of t.tags || []) set.add(tag);
      }
    }
    return [...set];
  };

  Topic.find = (filter = {}) => {
    let list = [...topicsStore.values()].filter((t) => matchesTopicFilter(t, filter));
    return {
      sort() {
        list = list.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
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

  console.log(`Local dev database ready (persisted at ${DATA_FILE})`);
}
