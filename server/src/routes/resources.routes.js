import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate, validateParam } from '../middleware/validate.js';
import { resourceSchema, resourceUpdateSchema, paginationQuerySchema, objectId } from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import * as resourceService from '../services/resource.service.js';
import { recordAudit } from '../services/audit.service.js';

const router = Router();
router.use(authenticate);

router.get('/', validate(paginationQuerySchema, 'query'), asyncHandler(async (req, res) => {
  sendSuccess(res, await resourceService.listResources(req.query));
}));

router.get('/availability', asyncHandler(async (req, res) => {
  sendSuccess(res, await resourceService.getResourceAvailability());
}));

router.post('/seed', authorize('admin', 'analyst'), asyncHandler(async (req, res) => {
  const result = await resourceService.seedInventory();
  await recordAudit(req, 'RESOURCES_SEED', 'Resource', null, result);
  sendSuccess(res, result, { status: 201, message: 'Demo inventory seeded.' });
}));

router.get('/:id', validateParam('id', objectId), asyncHandler(async (req, res) => {
  sendSuccess(res, await resourceService.getResource(req.params.id));
}));

router.post(
  '/',
  authorize('admin', 'analyst'),
  validate(resourceSchema),
  asyncHandler(async (req, res) => {
    const resource = await resourceService.createResource(req.body);
    await recordAudit(req, 'RESOURCE_CREATE', 'Resource', resource._id);
    sendSuccess(res, resource, { status: 201, message: 'Resource created.' });
  }),
);

router.patch(
  '/:id',
  authorize('admin', 'analyst'),
  validateParam('id', objectId),
  validate(resourceUpdateSchema),
  asyncHandler(async (req, res) => {
    const resource = await resourceService.updateResource(req.params.id, req.body);
    await recordAudit(req, 'RESOURCE_UPDATE', 'Resource', resource._id);
    sendSuccess(res, resource, { message: 'Resource updated.' });
  }),
);

router.delete(
  '/:id',
  authorize('admin', 'analyst'),
  validateParam('id', objectId),
  asyncHandler(async (req, res) => {
    const result = await resourceService.deleteResource(req.params.id);
    await recordAudit(req, 'RESOURCE_DELETE', 'Resource', req.params.id);
    sendSuccess(res, result, { message: 'Resource deleted.' });
  }),
);

export default router;
