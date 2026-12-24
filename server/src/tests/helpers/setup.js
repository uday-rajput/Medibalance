import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../../app.js';
import { bootstrapAll, DEMO_ACCOUNTS } from '../../services/seed.service.js';

let memoryServer = null;
export const app = createApp();

export async function setupTestDb() {
  if (process.env.MONGODB_TEST_URI) {
    await mongoose.connect(process.env.MONGODB_TEST_URI, { serverSelectionTimeoutMS: 10000 });
  } else {
    memoryServer = await MongoMemoryServer.create();
    await mongoose.connect(memoryServer.getUri(), { serverSelectionTimeoutMS: 10000 });
  }
}

export async function teardownTestDb() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

export async function resetDb() {
  for (const collection of Object.values(mongoose.connection.collections)) {
    await collection.deleteMany({});
  }
  await bootstrapAll();
}

export async function loginAs(role = 'admin') {
  const account = DEMO_ACCOUNTS.find((a) => a.role === role);
  const res = await request(app).post('/api/auth/login').send({
    email: account.email,
    password: account.password,
  });
  if (res.status !== 200) throw new Error(`Login failed for ${role}: ${res.status}`);
  return res.body.data.token;
}

export function auth(token) {
  return { Authorization: `Bearer ${token}` };
}
