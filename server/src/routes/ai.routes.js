import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { aiExplainSchema, aiQuerySchema } from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import * as aiService from '../services/ai.service.js';

const router = Router();
router.use(authenticate);

router.get('/status', (req, res) => sendSuccess(res, aiService.getAiStatus()));

router.post(
  '/explain-simulation',
  validate(aiExplainSchema),
  asyncHandler(async (req, res) => {
    sendSuccess(res, await aiService.explainSimulation(req.body.simulationId, { forceFresh: true }));
  }),
);

router.post(
  '/query',
  validate(aiQuerySchema),
  asyncHandler(async (req, res) => {
    sendSuccess(res, await aiService.querySimulation(req.body));
  }),
);

export default router;
