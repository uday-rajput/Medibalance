const REDACT_KEYS = new Set([
  'authorization', 'cookie', 'password', 'passwordhash', 'newpassword',
  'apikey', 'geminiapikey', 'jwtsecret', 'mongodburi', 'token',
]);

function sanitize(value, depth = 0) {
  if (depth > 3 || value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => sanitize(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      out[key] = REDACT_KEYS.has(key.toLowerCase()) ? '[REDACTED]' : sanitize(val, depth + 1);
    }
    return out;
  }
  if (typeof value === 'string' && value.includes('mongodb+srv://')) return '[REDACTED_URI]';
  return value;
}

function emit(level, message, meta = {}) {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    ...sanitize(meta),
  });
  if (level === 'error') process.stderr.write(`${line}\n`);
  else process.stdout.write(`${line}\n`);
}

export const logger = {
  info: (message, meta) => emit('info', message, meta),
  warn: (message, meta) => emit('warn', message, meta),
  error: (message, meta) => emit('error', message, meta),
  debug: (message, meta) => {
    if (process.env.NODE_ENV !== 'production') emit('debug', message, meta);
  },
};
