import { ZodError } from 'zod';
import { ApiError } from '../utils/api-error.js';
import { sendError } from '../utils/response.js';
import { logger } from '../utils/logger.js';
import { formatZodError } from '../utils/validators.js';

export function notFoundHandler(req, res) {
  return sendError(res, 404, 'NOT_FOUND', `Route ${req.method} ${req.path} not found.`);
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }
  if (err instanceof ZodError) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Request validation failed.', formatZodError(err));
  }
  if (err?.name === 'CastError') {
    return sendError(res, 400, 'INVALID_ID', `Invalid value for ${err.path || 'identifier'}.`);
  }
  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({
      path: e.path,
      message: e.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Document validation failed.', details);
  }
  if (err?.code === 11000) {
    return sendError(res, 409, 'CONFLICT', 'A record with this unique value already exists.');
  }
  if (err?.type === 'entity.too.large') {
    return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds the allowed limit.');
  }

  logger.error('Unhandled error', {
    requestId: req.id,
    method: req.method,
    path: req.path,
    name: err?.name,
    message: err?.message,
  });
  return sendError(res, 500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
}
