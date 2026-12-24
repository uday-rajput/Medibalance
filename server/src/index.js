import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { bootstrapAll } from './services/seed.service.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';

async function start() {
  const db = await connectDatabase();
  await bootstrapAll();
  if (env.usingEphemeralJwtSecret) {
    logger.warn('JWT_SECRET not set; using an ephemeral development secret (tokens reset on restart)');
  }
  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info('MediBalance API listening', { port: env.port, dbMode: db.mode, env: env.nodeEnv });
  });

  const shutdown = async (signal) => {
    logger.info('Shutting down', { signal });
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled rejection', { reason: reason?.name ?? 'unknown' });
  });
}

start().catch((error) => {
  logger.error('Failed to start MediBalance API', { message: error.message });
  process.exit(1);
});
