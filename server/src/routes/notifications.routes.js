import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate, validateParam } from '../middleware/validate.js';
import { paginationQuerySchema, objectId } from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import { ApiError } from '../utils/api-error.js';
import * as notificationService from '../services/notification.service.js';

const router = Router();
router.use(authenticate);

router.get('/', validate(paginationQuerySchema, 'query'), asyncHandler(async (req, res) => {
  sendSuccess(res, await notificationService.listNotifications(req.query));
}));

router.patch('/read-all', asyncHandler(async (req, res) => {
  sendSuccess(res, await notificationService.markAllNotificationsRead(), { message: 'All notifications marked read.' });
}));

router.patch('/:id/read', validateParam('id', objectId), asyncHandler(async (req, res) => {
  const notification = await notificationService.markNotificationRead(req.params.id);
  if (!notification) throw ApiError.notFound('Notification not found.');
  sendSuccess(res, notification, { message: 'Notification marked read.' });
}));

export default router;
