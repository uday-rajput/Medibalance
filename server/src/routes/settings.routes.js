import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { settingsSchema } from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import * as settingsService from '../services/settings.service.js';
import { recordAudit } from '../services/audit.service.js';

const router = Router();
router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  sendSuccess(res, await settingsService.getSettings());
}));

router.put(
  '/hospital',
  authorize('admin'),
  validate(settingsSchema),
  asyncHandler(async (req, res) => {
    const hospital = await settingsService.updateHospitalSettings(req.body);
    await recordAudit(req, 'HOSPITAL_SETTINGS_UPDATE', 'Hospital', hospital._id);
    sendSuccess(res, hospital, { message: 'Hospital settings saved.' });
  }),
);

export default router;
