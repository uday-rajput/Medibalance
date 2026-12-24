import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import { getDashboard } from '../services/dashboard.service.js';

const router = Router();
router.get('/', authenticate, asyncHandler(async (req, res) => {
  sendSuccess(res, await getDashboard());
}));
export default router;
