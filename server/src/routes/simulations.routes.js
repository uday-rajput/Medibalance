import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate, validateParam } from '../middleware/validate.js';
import { simulationSchema, paginationQuerySchema, objectId } from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import * as simulationService from '../services/simulation.service.js';

const router = Router();
router.use(authenticate);

router.get('/scenarios', asyncHandler(async (req, res) => {
  sendSuccess(res, { items: simulationService.listScenarioPresets() });
}));

router.get('/', validate(paginationQuerySchema, 'query'), asyncHandler(async (req, res) => {
  sendSuccess(res, await simulationService.listSimulations(req.query));
}));

router.post(
  '/',
  authorize('admin', 'analyst'),
  validate(simulationSchema),
  asyncHandler(async (req, res) => {
    const simulation = await simulationService.createSimulation(req.body, req.user);
    sendSuccess(res, simulation, { status: 201, message: 'Surge simulation completed (advisory).' });
  }),
);

router.get('/:id', validateParam('id', objectId), asyncHandler(async (req, res) => {
  sendSuccess(res, await simulationService.getSimulation(req.params.id));
}));

router.delete(
  '/:id',
  authorize('admin', 'analyst'),
  validateParam('id', objectId),
  asyncHandler(async (req, res) => {
    sendSuccess(res, await simulationService.deleteSimulation(req.params.id, req.user), {
      message: 'Simulation deleted.',
    });
  }),
);

export default router;
