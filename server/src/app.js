import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { requestLogger } from './middleware/request-logger.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { sendSuccess } from './utils/response.js';
import { getAiStatus } from './services/ai.service.js';

import authRoutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import patientRoutes from './routes/patients.routes.js';
import resourceRoutes from './routes/resources.routes.js';
import priorityRoutes from './routes/priority.routes.js';
import allocationRoutes from './routes/allocations.routes.js';
import simulationRoutes from './routes/simulations.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import aiRoutes from './routes/ai.routes.js';
import notificationRoutes from './routes/notifications.routes.js';
import reportRoutes from './routes/reports.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import userRoutes from './routes/users.routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.clientUrl.split(',').map((s) => s.trim()), credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(requestLogger);

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 500,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests.' } },
  });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts.' } },
  });
  app.use('/api', apiLimiter);

  app.get('/api/health', (req, res) => {
    const dbState = mongoose.connection.readyState;
    sendSuccess(res, {
      status: dbState === 1 ? 'ok' : 'degraded',
      database: dbState === 1 ? 'connected' : 'disconnected',
      ai: getAiStatus().available ? 'gemini' : 'fallback',
      uptimeSeconds: Math.round(process.uptime()),
      advisory: true,
    });
  });

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/patients', patientRoutes);
  app.use('/api/resources', resourceRoutes);
  app.use('/api/priority', priorityRoutes);
  app.use('/api/allocations', allocationRoutes);
  app.use('/api/simulations', simulationRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/users', userRoutes);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);
  return app;
}
