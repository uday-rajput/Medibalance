import { ApiError } from '../utils/api-error.js';
import { formatZodError } from '../utils/validators.js';

export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const parsed = schema.safeParse(req[source]);
    if (!parsed.success) {
      return next(
        ApiError.badRequest('Request validation failed.', formatZodError(parsed.error)),
      );
    }
    req[source] = parsed.data;
    return next();
  };
}

export function validateParam(field, schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.params?.[field]);
    if (!parsed.success) {
      return next(
        ApiError.badRequest('Invalid path parameter.', formatZodError(parsed.error)),
      );
    }
    req.params[field] = parsed.data;
    return next();
  };
}
