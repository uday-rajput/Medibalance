import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { bootstrapAll } from '../services/seed.service.js';
import { logger } from '../utils/logger.js';

try {
  await connectDatabase();
  await bootstrapAll();
  logger.info('Demo hospital, inventory, synthetic patients, and accounts seeded.');
} catch (error) {
  logger.error('Seed failed', { message: error.message });
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
