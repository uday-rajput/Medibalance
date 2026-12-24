import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate, validateParam } from '../middleware/validate.js';
import { objectId, registerSchema, userUpdateSchema } from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import * as userService from '../services/user.service.js';
import { recordAudit } from '../services/audit.service.js';

const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/', asyncHandler(async (req, res) => {
  sendSuccess(res, await userService.listUsers());
}));

router.post('/', validate(registerSchema), asyncHandler(async (req, res) => {
  const user = await userService.createUser(req.body);
  await recordAudit(req, 'USER_CREATE', 'User', user.id);
  sendSuccess(res, user, { status: 201, message: 'User created.' });
}));

router.patch('/:id', validateParam('id', objectId), validate(userUpdateSchema), asyncHandler(async (req, res) => {
  const user = await userService.updateUser(req.params.id, req.body, req.user);
  await recordAudit(req, 'USER_UPDATE', 'User', user.id);
  sendSuccess(res, user, { message: 'User updated.' });
}));

router.delete('/:id', validateParam('id', objectId), asyncHandler(async (req, res) => {
  const result = await userService.deleteUser(req.params.id, req.user);
  await recordAudit(req, 'USER_DELETE', 'User', result.id);
  sendSuccess(res, result, { message: 'User deleted.' });
}));

export default router;
