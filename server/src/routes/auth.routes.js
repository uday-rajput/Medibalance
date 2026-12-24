import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema, passwordSchema } from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import * as authService from '../services/auth.service.js';
import { recordAudit } from '../services/audit.service.js';

const router = Router();

router.post(
  '/login',
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.login(req.body);
    await recordAudit({ user: { _id: result.user.id, email: result.user.email } }, 'AUTH_LOGIN', 'User', result.user.id);
    sendSuccess(res, result, { message: 'Signed in.' });
  }),
);

router.post(
  '/register',
  authenticate,
  authorize('admin'),
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const user = await authService.register(req.body, req.user);
    await recordAudit(req, 'USER_CREATE', 'User', user.id);
    sendSuccess(res, user, { status: 201, message: 'User created.' });
  }),
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    sendSuccess(res, await authService.getCurrentUser(req.user));
  }),
);

router.patch(
  '/password',
  authenticate,
  validate(passwordSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.changePassword(req.user._id, req.body);
    await recordAudit(req, 'AUTH_PASSWORD_CHANGE', 'User', req.user._id);
    sendSuccess(res, result, { message: 'Password updated.' });
  }),
);

export default router;
