export function sendSuccess(res, data, { message, status = 200, meta } = {}) {
  const payload = { success: true, data };
  if (message) payload.message = message;
  if (meta) payload.meta = meta;
  return res.status(status).json(payload);
}

export function sendError(res, statusCode, code, message, details) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return res.status(statusCode).json({ success: false, error });
}
