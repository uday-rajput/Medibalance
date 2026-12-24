import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate, validateParam } from '../middleware/validate.js';
import {
  patientSchema, patientUpdateSchema, syntheticGenerateSchema, paginationQuerySchema, objectId,
} from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import * as patientService from '../services/patient.service.js';
import { recordAudit } from '../services/audit.service.js';

const router = Router();
router.use(authenticate);

router.get('/', validate(paginationQuerySchema, 'query'), asyncHandler(async (req, res) => {
  sendSuccess(res, await patientService.listPatients(req.query));
}));

router.post(
  '/synthetic/generate',
  authorize('admin', 'analyst'),
  validate(syntheticGenerateSchema),
  asyncHandler(async (req, res) => {
    const result = await patientService.generateCohort(req.body);
    await recordAudit(req, 'PATIENTS_SYNTHETIC_GENERATE', 'Patient', null, { count: req.body.count, seed: req.body.seed });
    sendSuccess(res, result, { status: 201, message: 'Synthetic cohort generated.' });
  }),
);

router.get('/:id', validateParam('id', objectId), asyncHandler(async (req, res) => {
  sendSuccess(res, await patientService.getPatient(req.params.id));
}));

router.post(
  '/',
  authorize('admin', 'analyst'),
  validate(patientSchema),
  asyncHandler(async (req, res) => {
    const patient = await patientService.createPatient(req.body, req.user._id);
    await recordAudit(req, 'PATIENT_CREATE', 'Patient', patient._id);
    sendSuccess(res, patient, { status: 201, message: 'Synthetic patient created.' });
  }),
);

router.patch(
  '/:id',
  authorize('admin', 'analyst'),
  validateParam('id', objectId),
  validate(patientUpdateSchema),
  asyncHandler(async (req, res) => {
    const patient = await patientService.updatePatient(req.params.id, req.body);
    await recordAudit(req, 'PATIENT_UPDATE', 'Patient', patient._id);
    sendSuccess(res, patient, { message: 'Synthetic patient updated.' });
  }),
);

router.delete(
  '/:id',
  authorize('admin', 'analyst'),
  validateParam('id', objectId),
  asyncHandler(async (req, res) => {
    const result = await patientService.deletePatient(req.params.id);
    await recordAudit(req, 'PATIENT_DELETE', 'Patient', req.params.id);
    sendSuccess(res, result, { message: 'Synthetic patient deleted.' });
  }),
);

export default router;
