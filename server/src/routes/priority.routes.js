import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate, validateParam } from '../middleware/validate.js';
import { objectId, priorityUpdateSchema } from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import * as priorityService from '../services/priority.service.js';
import { recordAudit } from '../services/audit.service.js';

const router = Router();
router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  sendSuccess(res, await priorityService.getActivePolicy());
}));

router.put(
  '/:id',
  authorize('admin'),
  validateParam('id', objectId),
  validate(priorityUpdateSchema),
  asyncHandler(async (req, res) => {
    const policy = await priorityService.updateActivePolicy(req.params.id, req.body, req.user._id);
    await recordAudit(req, 'PRIORITY_POLICY_UPDATE', 'PriorityPolicy', policy._id, { version: policy.version });
    sendSuccess(res, policy, { message: 'New fictional priority policy version activated.' });
  }),
);

router.post(
  '/:id/activate',
  authorize('admin'),
  validateParam('id', objectId),
  asyncHandler(async (req, res) => {
    const policy = await priorityService.activatePolicy(req.params.id);
    await recordAudit(req, 'PRIORITY_POLICY_ACTIVATE', 'PriorityPolicy', policy._id);
    sendSuccess(res, policy, { message: 'Priority policy version activated.' });
  }),
);

export default router;
