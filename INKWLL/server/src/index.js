import 'dotenv/config';
import { serve } from '@hono/node-server';
import { connectDB } from './config/db.js';
import app from './app.js';

const PORT = Number.parseInt(process.env.PORT || '5000', 10);

async function startServer() {
  if (!process.env.JWT_SECRET) {
    console.error('Fatal: JWT_SECRET environment variable is required.');
    process.exit(1);
  }

  await connectDB();

  serve(
    {
      fetch: app.fetch,
      port: PORT,
    },
    (info) => {
      console.log(`InkWell API running at http://localhost:${info.port}`);
    }
  );
}

startServer().catch((err) => {
  console.error('Failed to start InkWell API:', err.message);
  process.exit(1);
});
