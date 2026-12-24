import { Notification } from '../models/Notification.js';
import { logger } from '../utils/logger.js';

export async function createNotification(payload) {
  try {
    return await Notification.create(payload);
  } catch (error) {
    logger.warn('Notification creation failed', { reason: error.name });
    return null;
  }
}

export async function listNotifications({ page = 1, limit = 20 } = {}) {
  const skip = (page - 1) * limit;
  const [items, total, unreadCount] = await Promise.all([
    Notification.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(),
    Notification.countDocuments({ isRead: false }),
  ]);
  return { items, total, unreadCount, page, limit };
}

export async function markNotificationRead(id) {
  return Notification.findByIdAndUpdate(id, { isRead: true }, { new: true });
}

export async function markAllNotificationsRead() {
  const result = await Notification.updateMany({ isRead: false }, { isRead: true });
  return { modifiedCount: result.modifiedCount };
}

export async function notifySimulationCreated(simulation) {
  await createNotification({
    type: 'simulation_complete',
    severity: 'info',
    title: `Simulation complete: ${simulation.name}`,
    message:
      `Fixed vs Smart: average wait ${simulation.results.fixed.summary.avgWaitMinutes} → ` +
      `${simulation.results.smart.summary.avgWaitMinutes} min; unmet demand ` +
      `${simulation.results.fixed.summary.unmetDemandPct}% → ${simulation.results.smart.summary.unmetDemandPct}%. ` +
      'Advisory simulation only.',
    metadata: { simulationId: String(simulation._id), scenarioKey: simulation.scenarioKey },
  });

  const critical = (simulation.alerts ?? []).filter((a) => a.severity === 'critical').slice(0, 5);
  for (const alert of critical) {
    await createNotification({
      type: 'bottleneck',
      severity: 'critical',
      title: `Bottleneck alert (${alert.strategy})`,
      message: alert.message,
      metadata: { simulationId: String(simulation._id), code: alert.code, strategy: alert.strategy },
    });
  }
}
