import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { paginationQuerySchema } from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import * as analyticsService from '../services/analytics.service.js';

const router = Router();
router.use(authenticate);

router.get('/overview', validate(paginationQuerySchema, 'query'), asyncHandler(async (req, res) => {
  sendSuccess(res, await analyticsService.getOverview(req.query.simulationId));
}));
router.get('/utilization', validate(paginationQuerySchema, 'query'), asyncHandler(async (req, res) => {
  sendSuccess(res, await analyticsService.getUtilization(req.query.simulationId));
}));
router.get('/waiting-times', validate(paginationQuerySchema, 'query'), asyncHandler(async (req, res) => {
  sendSuccess(res, await analyticsService.getWaitingTimes(req.query.simulationId));
}));
router.get('/unmet-demand', validate(paginationQuerySchema, 'query'), asyncHandler(async (req, res) => {
  sendSuccess(res, await analyticsService.getUnmetDemand(req.query.simulationId));
}));
router.get('/comparison', validate(paginationQuerySchema, 'query'), asyncHandler(async (req, res) => {
  sendSuccess(res, await analyticsService.getComparison(req.query.simulationId));
}));
router.get('/trend', asyncHandler(async (req, res) => {
  sendSuccess(res, await analyticsService.getTrend(Number(req.query.limit) || 10));
}));

export default router;
