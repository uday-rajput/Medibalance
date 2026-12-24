import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let memoryServer = null;

function redactUri(uri) {
  try {
    const url = new URL(uri);
    if (url.password) url.password = '***';
    return url.toString();
  } catch {
    return '[unparsable-uri]';
  }
}

export async function connectDatabase() {
  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI is not configured.');
  }

  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 20,
    });
    logger.info('MongoDB connected', { target: redactUri(env.mongodbUri) });
    return { mode: 'atlas' };
  } catch (error) {
    if (!env.isProduction && env.devMemoryFallback) {
      logger.warn('Primary MongoDB unreachable; starting local in-memory MongoDB for development');
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      await mongoose.connect(memoryServer.getUri(), { serverSelectionTimeoutMS: 10000 });
      logger.info('In-memory MongoDB ready (development fallback)');
      return { mode: 'memory' };
    }
    logger.error('MongoDB connection failed', { reason: error.name });
    throw new Error(
      'Cannot reach MongoDB. Check MONGODB_URI and network access, or set MONGODB_DEV_MEMORY_FALLBACK=true for local development.',
    );
  }
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
