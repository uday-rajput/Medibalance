import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate, validateParam } from '../middleware/validate.js';
import { allocationCreateSchema, objectId } from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import * as allocationService from '../services/allocation.service.js';
import { getActivePolicy } from '../services/priority.service.js';
import { recordAudit } from '../services/audit.service.js';

const router = Router();
router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  sendSuccess(res, await allocationService.listAllocations(req.query));
}));

router.get('/waitlist', asyncHandler(async (req, res) => {
  const { active } = await getActivePolicy();
  sendSuccess(res, await allocationService.getWaitlist({ policy: active }));
}));

router.post(
  '/sweep',
  authorize('admin', 'analyst'),
  asyncHandler(async (req, res) => {
    const result = await allocationService.sweepWaitlist({ actor: req.user });
    await recordAudit(req, 'WAITLIST_SWEEP', 'WaitlistEntry', null, {
      allocatedCount: result.allocatedCount,
    });
    sendSuccess(res, result, { status: 201, message: 'Waiting-list sweep completed.' });
  }),
);

router.post(
  '/waitlist/:id/remove',
  authorize('admin', 'analyst'),
  validateParam('id', objectId),
  asyncHandler(async (req, res) => {
    const result = await allocationService.removeWaitlistEntry(req.params.id, req.user);
    sendSuccess(res, result, { message: 'Removed from waiting list.' });
  }),
);

router.post(
  '/',
  authorize('admin', 'analyst'),
  validate(allocationCreateSchema),
  asyncHandler(async (req, res) => {
    const result = await allocationService.allocatePatient({
      ...req.body,
      actor: req.user,
    });
    sendSuccess(res, result, {
      status: result.allocated ? 201 : 200,
      message: result.allocated ? 'Advisory allocation reserved.' : 'Patient added to waiting list.',
    });
  }),
);

router.post(
  '/:id/release',
  authorize('admin', 'analyst'),
  validateParam('id', objectId),
  asyncHandler(async (req, res) => {
    const result = await allocationService.releaseAllocation(req.params.id, req.user);
    sendSuccess(res, result, { message: 'Advisory allocation released.' });
  }),
);

export default router;
