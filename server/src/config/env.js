import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../..');

dotenv.config({ path: path.join(rootDir, '.env') });

const isProduction = process.env.NODE_ENV === 'production';
const devSecret = crypto.randomBytes(32).toString('hex');

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is required in production. Configure it in the deployment secret store.');
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  port: Number(process.env.PORT || 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
  mongodbTestUri: process.env.MONGODB_TEST_URI || '',
  devMemoryFallback: process.env.MONGODB_DEV_MEMORY_FALLBACK === 'true',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-flash-latest',
  jwtSecret: process.env.JWT_SECRET || devSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  usingEphemeralJwtSecret: !process.env.JWT_SECRET,
  rootDir,
};
