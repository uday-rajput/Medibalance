import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate, validateParam } from '../middleware/validate.js';
import { paginationQuerySchema, objectId } from '../utils/validators.js';
import { asyncHandler } from '../utils/async-handler.js';
import { sendSuccess } from '../utils/response.js';
import * as reportService from '../services/report.service.js';

const router = Router();
router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  sendSuccess(res, await reportService.listReportableSimulations());
}));

router.get('/summary', validate(paginationQuerySchema, 'query'), asyncHandler(async (req, res) => {
  const report = await reportService.generateSummaryReport(req.query.format);
  res.setHeader('Content-Type', report.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
  res.send(report.body);
}));

router.get(
  '/simulation/:id',
  validateParam('id', objectId),
  validate(paginationQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const report = await reportService.generateSimulationReport(req.params.id, req.query.format);
    res.setHeader('Content-Type', report.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
    res.send(report.body);
  }),
);

export default router;
