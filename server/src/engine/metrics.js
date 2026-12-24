/**
 * Deterministic metrics and bottleneck-alert calculations (pure).
 */

import { REASON_CODES, STAFF_ROLES, WAIT_BUCKETS } from './constants.js';

export function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

export function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

export function computeUtilization(state, horizonMinutes) {
  const horizon = Math.max(0, Number(horizonMinutes) || 0);
  const buckets = {
    beds: { generalSlots: 0, generalUsed: 0, icuSlots: 0, icuUsed: 0 },
    staff: { doctorSlots: 0, doctorUsed: 0, nurseSlots: 0, nurseUsed: 0 },
    equipment: {},
  };

  for (const resource of state.list) {
    if (resource.status !== 'available') continue;
    const used = resource.occupiedMinutes ?? 0;
    const slots = resource.capacitySlots ?? 1;

    if (resource.kind === 'bed') {
      const key = resource.bedType === 'icu' ? 'icu' : 'general';
      buckets.beds[`${key}Slots`] += slots;
      buckets.beds[`${key}Used`] += used;
    } else if (resource.kind === 'staff') {
      const key = STAFF_ROLES.includes(resource.role) ? resource.role : 'nurse';
      buckets.staff[`${key}Slots`] += slots;
      buckets.staff[`${key}Used`] += used;
    } else if (resource.kind === 'equipment') {
      const key = resource.equipmentType ?? 'other';
      if (!buckets.equipment[key]) buckets.equipment[key] = { slots: 0, used: 0 };
      buckets.equipment[key].slots += slots;
      buckets.equipment[key].used += used;
    }
  }

  const pct = (used, slots) => (horizon > 0 && slots > 0 ? round(Math.min(100, (used / (slots * horizon)) * 100)) : 0);

  const beds = {
    general: pct(buckets.beds.generalUsed, buckets.beds.generalSlots),
    icu: pct(buckets.beds.icuUsed, buckets.beds.icuSlots),
    overall: pct(
      buckets.beds.generalUsed + buckets.beds.icuUsed,
      buckets.beds.generalSlots + buckets.beds.icuSlots,
    ),
  };
  const staff = {
    doctor: pct(buckets.staff.doctorUsed, buckets.staff.doctorSlots),
    nurse: pct(buckets.staff.nurseUsed, buckets.staff.nurseSlots),
    overall: pct(
      buckets.staff.doctorUsed + buckets.staff.nurseUsed,
      buckets.staff.doctorSlots + buckets.staff.nurseSlots,
    ),
  };
  const byType = {};
  let eqUsed = 0;
  let eqSlots = 0;
  for (const [type, data] of Object.entries(buckets.equipment)) {
    byType[type] = pct(data.used, data.slots);
    eqUsed += data.used;
    eqSlots += data.slots;
  }
  const equipment = { byType, overall: pct(eqUsed, eqSlots) };
  const totalUsed =
    buckets.beds.generalUsed +
    buckets.beds.icuUsed +
    buckets.staff.doctorUsed +
    buckets.staff.nurseUsed +
    eqUsed;
  const totalSlots =
    buckets.beds.generalSlots +
    buckets.beds.icuSlots +
    buckets.staff.doctorSlots +
    buckets.staff.nurseSlots +
    eqSlots;

  return {
    beds,
    staff,
    equipment,
    overall: pct(totalUsed, totalSlots),
    slotMinutes: { used: totalUsed, available: totalSlots * horizon },
  };
}

export function buildWaitingTimeHistogram(outcomes) {
  return WAIT_BUCKETS.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    count: outcomes.filter(
      (o) => o.allocated && o.waitMinutes >= bucket.min && o.waitMinutes <= bucket.max,
    ).length,
  }));
}

export function buildUnmetDemand(outcomes) {
  const unallocated = outcomes.filter((o) => !o.allocated);
  const byPriority = {};
  const byReasonCode = {};
  for (const outcome of unallocated) {
    const priority = outcome.priority ?? 'UNKNOWN';
    byPriority[priority] = (byPriority[priority] ?? 0) + 1;
    const codes = outcome.reasonCodes?.length ? outcome.reasonCodes : [REASON_CODES.HORIZON_EXCEEDED];
    for (const code of codes) {
      byReasonCode[code] = (byReasonCode[code] ?? 0) + 1;
    }
  }
  return {
    count: unallocated.length,
    rate: outcomes.length ? round((unallocated.length / outcomes.length) * 100) : 0,
    byPriority,
    byReasonCode,
  };
}

export function buildAlerts(summary, utilization, unmetDemand, reasonCodes, strategy) {
  const alerts = [];
  const push = (severity, code, message) => alerts.push({ severity, code, message, strategy });

  if (utilization.beds.icu >= 90) {
    push('critical', 'ICU_BED_SATURATION', `${strategy}: ICU bed utilisation reached ${utilization.beds.icu}%.`);
  } else if (utilization.beds.icu >= 75) {
    push('warning', 'ICU_BED_PRESSURE', `${strategy}: ICU bed utilisation is ${utilization.beds.icu}%.`);
  }
  if (utilization.beds.general >= 90) {
    push('warning', 'GENERAL_BED_SATURATION', `${strategy}: general bed utilisation reached ${utilization.beds.general}%.`);
  }
  for (const role of ['doctor', 'nurse']) {
    if (utilization.staff[role] >= 90) {
      push('warning', `${role.toUpperCase()}_BOTTLENECK`, `${strategy}: ${role} utilisation reached ${utilization.staff[role]}%.`);
    }
  }
  for (const [type, pct] of Object.entries(utilization.equipment.byType)) {
    if (pct >= 95) {
      push('warning', 'EQUIPMENT_BOTTLENECK', `${strategy}: ${type} utilisation reached ${pct}%.`);
    }
  }
  if (unmetDemand.rate >= 20) {
    push('critical', 'HIGH_UNMET_DEMAND', `${strategy}: ${unmetDemand.rate}% (${unmetDemand.count}) of synthetic cases were unmet.`);
  } else if (unmetDemand.rate >= 10) {
    push('warning', 'UNMET_DEMAND', `${strategy}: ${unmetDemand.rate}% (${unmetDemand.count}) of synthetic cases were unmet.`);
  }
  if ((reasonCodes[REASON_CODES.NO_ICU_BED] ?? 0) >= 3) {
    push('critical', 'ICU_BED_SHORTAGE', `${strategy}: ${reasonCodes[REASON_CODES.NO_ICU_BED]} patients blocked by ICU bed shortage.`);
  }
  if ((reasonCodes[REASON_CODES.EQUIPMENT_SHORTAGE] ?? 0) >= 3) {
    push('warning', 'EQUIPMENT_SHORTAGE', `${strategy}: ${reasonCodes[REASON_CODES.EQUIPMENT_SHORTAGE]} patients blocked by equipment shortage.`);
  }
  return alerts;
}

export function buildSummary(outcomes, horizonMinutes) {
  const allocated = outcomes.filter((o) => o.allocated);
  const waits = allocated.map((o) => o.waitMinutes);
  const allWaits = outcomes.map((o) => o.waitMinutes);
  const unallocated = outcomes.length - allocated.length;
  const sum = (arr) => arr.reduce((acc, n) => acc + n, 0);

  return {
    totalPatients: outcomes.length,
    allocatedCount: allocated.length,
    unallocatedCount: unallocated,
    unmetDemandPct: outcomes.length ? round((unallocated / outcomes.length) * 100) : 0,
    avgWaitMinutes: allocated.length ? round(sum(waits) / allocated.length) : 0,
    allocatedAvgWaitMinutes: allocated.length ? round(sum(waits) / allocated.length) : 0,
    cohortAvgWaitMinutes: allWaits.length ? round(sum(allWaits) / allWaits.length) : 0,
    medianWaitMinutes: percentile(waits, 50),
    p90WaitMinutes: percentile(waits, 90),
    maxWaitMinutes: waits.length ? Math.max(...waits) : 0,
    horizonMinutes,
  };
}
