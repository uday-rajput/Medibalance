/**
 * Discrete-event deterministic strategy runner (pure).
 * Runs either the Fixed (FIFO + first-fit) or Smart (fictional priority + best-fit)
 * strategy on deep copies of an identical patient cohort and resource snapshot.
 */

import { pickResources, normalizeResource, freeSlotCount } from './compatibility-engine.js';
import { sortByPriority, sortFifo } from './priority-engine.js';
import {
  buildAlerts,
  buildSummary,
  buildUnmetDemand,
  buildWaitingTimeHistogram,
  computeUtilization,
  round,
} from './metrics.js';
import { REASON_CODES, ADVISORY_DISCLAIMER } from './constants.js';

export function createSimulationState(resources) {
  const map = new Map();
  const list = resources.map((raw) => {
    const normalized = normalizeResource(raw);
    const slots = Array.from({ length: normalized.capacitySlots }, () => ({
      patientId: null,
      startMinute: null,
      releaseMinute: null,
    }));
    const state = {
      ...normalized,
      slots,
      occupiedMinutes: 0,
    };
    map.set(state.id, state);
    return state;
  });
  return { list, map };
}

function releaseExpired(state, minute) {
  for (const resource of state.list) {
    for (const slot of resource.slots) {
      if (slot.patientId !== null && slot.releaseMinute !== null && slot.releaseMinute <= minute) {
        slot.patientId = null;
        slot.startMinute = null;
        slot.releaseMinute = null;
      }
    }
  }
}

function claimSlot(state, resource, patientId, minute, releaseMinute, horizon) {
  const slot = resource.slots.find((s) => s.patientId === null);
  if (!slot) return false;
  slot.patientId = patientId;
  slot.startMinute = minute;
  slot.releaseMinute = releaseMinute;
  const effectiveRelease = Math.min(releaseMinute, horizon);
  if (effectiveRelease > minute) {
    resource.occupiedMinutes += effectiveRelease - minute;
  }
  return true;
}

function clonePatients(patients) {
  return patients.map((p) => ({
    ...p,
    requiredEquipment: Array.isArray(p.requiredEquipment) ? [...p.requiredEquipment] : [],
  }));
}

export function runStrategy({
  patients,
  resources,
  horizonMinutes = 480,
  priorityPolicy,
  strategy = 'smart',
}) {
  const horizon = Math.max(0, Math.floor(Number(horizonMinutes) || 0));
  const mode = strategy === 'fixed' ? 'fixed' : 'smart';
  const state = createSimulationState(resources);
  const eligible = clonePatients(patients).filter(
    (p) => Number(p.arrivalMinute ?? 0) <= horizon,
  );
  const excludedLateArrivals = patients.length - eligible.length;
  const arrivalsByMinute = new Map();
  for (const patient of eligible) {
    const t = Math.max(0, Math.floor(Number(patient.arrivalMinute ?? 0)));
    if (!arrivalsByMinute.has(t)) arrivalsByMinute.set(t, []);
    arrivalsByMinute.get(t).push(patient);
  }

  const waiting = [];
  const outcomes = [];
  const latestReasons = new Map();

  for (let t = 0; t <= horizon; t++) {
    releaseExpired(state, t);
    if (arrivalsByMinute.has(t)) {
      waiting.push(...arrivalsByMinute.get(t));
    }
    if (waiting.length === 0) continue;

    let progress = true;
    while (progress && waiting.length > 0) {
      progress = false;
      const candidates =
        mode === 'smart' ? sortByPriority(waiting, priorityPolicy) : sortFifo(waiting);
      const allocatedIds = new Set();

      for (const patient of candidates) {
        const result = pickResources(patient, state.list, {
          mode,
          stateMap: state.map,
        });

        if (!result.ok) {
          latestReasons.set(patient.id, result.reasonCodes);
          continue;
        }

        const releaseMinute = t + Math.max(1, Math.floor(Number(patient.estimatedStayMinutes ?? 60)));
        const claimed = [];
        const bundle = result.bundle;
        try {
          for (const resource of [bundle.bed, ...bundle.staff, ...bundle.equipment]) {
            const ok = claimSlot(
              state,
              state.map.get(resource.id),
              patient.id,
              t,
              releaseMinute,
              horizon,
            );
            if (!ok) throw new Error('Slot claim failed');
            claimed.push(resource.id);
          }
        } catch {
          // Defensive rollback: should never occur because selection is atomic within the loop.
          for (const resource of state.list) {
            for (const slot of resource.slots) {
              if (slot.patientId === patient.id && slot.startMinute === t) {
                slot.patientId = null;
                slot.startMinute = null;
                slot.releaseMinute = null;
              }
            }
          }
          latestReasons.set(patient.id, ['RESOURCE_NOT_FREE']);
          continue;
        }

        outcomes.push({
          patientId: patient.id,
          mrn: patient.mrn ?? patient.id,
          priority: patient.priority,
          requiredCareLevel: patient.requiredCareLevel ?? 'general',
          arrivalMinute: patient.arrivalMinute ?? 0,
          allocatedAtMinute: t,
          waitMinutes: t - Number(patient.arrivalMinute ?? 0),
          expectedReleaseMinute: releaseMinute,
          allocated: true,
          unmetDemand: false,
          reasonCodes: [],
          bedId: bundle.bed.id,
          bedCode: bundle.bed.code,
          staffIds: bundle.staff.map((s) => s.id),
          staffCodes: bundle.staff.map((s) => s.code),
          equipmentIds: bundle.equipment.map((e) => e.id),
          equipmentCodes: bundle.equipment.map((e) => e.code),
        });
        allocatedIds.add(patient.id);
        latestReasons.delete(patient.id);
        progress = true;
      }

      for (let i = waiting.length - 1; i >= 0; i--) {
        if (allocatedIds.has(waiting[i].id)) waiting.splice(i, 1);
      }
    }
  }

  const waitingListAtHorizon = [];
  for (const patient of sortFifo(waiting)) {
    const reasonCodes = latestReasons.get(patient.id)?.length
      ? latestReasons.get(patient.id)
      : [REASON_CODES.HORIZON_EXCEEDED];
    const waitMinutes = Math.max(0, horizon - Number(patient.arrivalMinute ?? 0));
    outcomes.push({
      patientId: patient.id,
      mrn: patient.mrn ?? patient.id,
      priority: patient.priority,
      requiredCareLevel: patient.requiredCareLevel ?? 'general',
      arrivalMinute: patient.arrivalMinute ?? 0,
      allocatedAtMinute: null,
      waitMinutes,
      expectedReleaseMinute: null,
      allocated: false,
      unmetDemand: true,
      reasonCodes,
      bedId: null,
      staffIds: [],
      equipmentIds: [],
    });
    waitingListAtHorizon.push({
      patientId: patient.id,
      mrn: patient.mrn ?? patient.id,
      priority: patient.priority,
      requiredCareLevel: patient.requiredCareLevel ?? 'general',
      arrivalMinute: patient.arrivalMinute ?? 0,
      waitMinutes,
      reasonCodes,
    });
  }

  outcomes.sort(
    (a, b) =>
      Number(a.arrivalMinute) - Number(b.arrivalMinute) ||
      String(a.patientId).localeCompare(String(b.patientId)),
  );

  const summary = buildSummary(outcomes, horizon);
  const utilization = computeUtilization(state, horizon);
  const unmetDemand = buildUnmetDemand(outcomes);
  const reasonCodeCounts = {};
  for (const outcome of outcomes) {
    for (const code of outcome.reasonCodes ?? []) {
      reasonCodeCounts[code] = (reasonCodeCounts[code] ?? 0) + 1;
    }
  }
  const alerts = buildAlerts(summary, utilization, unmetDemand, reasonCodeCounts, mode);

  return {
    strategy: mode,
    horizonMinutes: horizon,
    summary,
    utilization,
    waitingTimeHistogram: buildWaitingTimeHistogram(outcomes),
    unmetDemand,
    reasonCodes: reasonCodeCounts,
    alerts,
    outcomes,
    waitingListAtHorizon,
    availableCapacitySnapshot: state.list.map((r) => ({
      id: r.id,
      code: r.code,
      kind: r.kind,
      status: r.status,
      slots: r.capacitySlots,
      freeSlots: freeSlotCount(r),
    })),
    inputSummary: {
      simulatedPatients: eligible.length,
      excludedLateArrivals,
      resources: state.list.length,
      usableSlots: state.list
        .filter((r) => r.status === 'available')
        .reduce((acc, r) => acc + r.capacitySlots, 0),
    },
    advisory: true,
    disclaimer: ADVISORY_DISCLAIMER,
  };
}
