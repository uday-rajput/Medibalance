import { Patient } from '../models/Patient.js';
import { Resource } from '../models/Resource.js';
import { WaitlistEntry } from '../models/WaitlistEntry.js';
import { Simulation } from '../models/Simulation.js';
import { ADVISORY_DISCLAIMER } from '../engine/constants.js';

export async function getDashboard() {
  const [patientCount, resources, waitingCount, recentSimulations, hospitalAlerts] = await Promise.all([
    Patient.countDocuments(),
    Resource.find().lean(),
    WaitlistEntry.countDocuments({ status: 'waiting' }),
    Simulation.find().sort({ createdAt: -1 }).limit(5).lean(),
    import('../models/Notification.js').then((m) =>
      m.Notification.find({ type: 'bottleneck', isRead: false }).sort({ createdAt: -1 }).limit(6).lean(),
    ),
  ]);

  const beds = resources.filter((r) => r.kind === 'bed');
  const icuBeds = beds.filter((r) => r.bedType === 'icu');
  const staff = resources.filter((r) => r.kind === 'staff');
  const equipment = resources.filter((r) => r.kind === 'equipment');
  const freeBeds = beds.filter((r) => r.status === 'available').length;
  const freeIcuBeds = icuBeds.filter((r) => r.status === 'available').length;
  const freeStaff = staff.filter(
    (r) => r.status === 'available' && r.assignedCount < r.capacitySlots,
  ).length;
  const freeEquipment = equipment.filter((r) => r.status === 'available').length;
  const latest = recentSimulations[0] ?? null;

  return {
    patients: { total: patientCount, synthetic: patientCount },
    availability: {
      beds: { available: freeBeds, total: beds.length },
      icu: { available: freeIcuBeds, total: icuBeds.length },
      staff: {
        available: freeStaff,
        total: staff.length,
        doctors: staff.filter((r) => r.role === 'doctor').length,
        nurses: staff.filter((r) => r.role === 'nurse').length,
      },
      equipment: { available: freeEquipment, total: equipment.length },
    },
    latestSimulation: latest
      ? {
          id: String(latest._id),
          name: latest.name,
          scenarioKey: latest.scenarioKey,
          createdAt: latest.createdAt,
          fixed: latest.results?.fixed?.summary ?? null,
          smart: latest.results?.smart?.summary ?? null,
          comparison: latest.comparison ?? null,
          utilization: latest.results?.smart?.utilization ?? null,
          unmetDemand: latest.results?.smart?.unmetDemand ?? null,
          alerts: latest.alerts ?? [],
        }
      : null,
    waitingList: { count: waitingCount },
    recentSimulations: recentSimulations.map((s) => ({
      id: String(s._id),
      name: s.name,
      scenarioKey: s.scenarioKey,
      seed: s.seed,
      createdAt: s.createdAt,
      fixedAvgWait: s.results?.fixed?.summary?.avgWaitMinutes ?? 0,
      smartAvgWait: s.results?.smart?.summary?.avgWaitMinutes ?? 0,
      fixedUnmetPct: s.results?.fixed?.summary?.unmetDemandPct ?? 0,
      smartUnmetPct: s.results?.smart?.summary?.unmetDemandPct ?? 0,
    })),
    bottleneckAlerts: hospitalAlerts,
    seeded: resources.length > 0,
    advisory: true,
    disclaimer: ADVISORY_DISCLAIMER,
  };
}
