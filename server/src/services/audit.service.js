import { AuditLog } from '../models/AuditLog.js';
import { logger } from '../utils/logger.js';

export async function recordAudit(req, action, entity, entityId = null, metadata = {}) {
  try {
    await AuditLog.create({
      actorId: req?.user?._id ?? null,
      actorEmail: req?.user?.email ?? 'system',
      action,
      entity,
      entityId: entityId ? String(entityId) : null,
      metadata,
      ip: req?.ip ?? null,
    });
  } catch (error) {
    logger.warn('Audit log write failed', { action, reason: error.name });
  }
}
