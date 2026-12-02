import mongoose from 'mongoose';
import { enableLocalDevStore } from './localDevStore.js';

export async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) {
    throw new Error('MONGO_URI environment variable is not defined.');
  }

  if (uri === 'local' || uri === 'memory') {
    enableLocalDevStore();
    return null;
  }

  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(uri);
  console.log(`MongoDB connected: ${conn.connection.host}`);
  return conn;
}
