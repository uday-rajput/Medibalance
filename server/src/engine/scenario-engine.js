/**
 * Scenario orchestration: applies identical capacity pressure to both strategies
 * and produces comparable Fixed vs Smart results (pure, deterministic).
 */

import { ADVISORY_DISCLAIMER, SCENARIO_PRESETS } from './constants.js';
import { normalizePriorityPolicy } from './priority-engine.js';
import { runStrategy } from './strategy-runner.js';
import { compareResults } from './comparison-engine.js';

export function cloneResources(resources) {
  return resources.map((r) => ({
    ...r,
    specialties: Array.isArray(r.specialties) ? [...r.specialties] : [],
    compatibleCareLevels: Array.isArray(r.compatibleCareLevels)
      ? [...r.compatibleCareLevels]
      : [],
  }));
}

/**
 * Applies scenario-wide capacity reductions to a copy of the resource snapshot.
 * Both Fixed and Smart receive the exact same adjusted snapshot.
 */
export function applyScenarioCapacityAdjustments(resources, scenarioKey) {
  const preset = SCENARIO_PRESETS[scenarioKey] ?? SCENARIO_PRESETS.moderate_surge;
  const adjusted = cloneResources(resources);
  const { reduceStaffByPct = 0, reduceEquipmentByPct = 0, equipmentTypes = [] } =
    preset.capacityAdjustments ?? {};

  if (reduceStaffByPct > 0) {
    const staff = adjusted
      .filter((r) => r.kind === 'staff' && r.status === 'available')
      .sort((a, b) => String(a.code).localeCompare(String(b.code)));
    const removeCount = Math.round((staff.length * reduceStaffByPct) / 100);
    for (let i = 0; i < removeCount; i++) {
      staff[i].status = 'maintenance';
    }
  }

  if (reduceEquipmentByPct > 0) {
    const equipment = adjusted
      .filter(
        (r) =>
          r.kind === 'equipment' &&
          r.status === 'available' &&
          (equipmentTypes.length === 0 || equipmentTypes.includes(r.equipmentType)),
      )
      .sort((a, b) => String(a.code).localeCompare(String(b.code)));
    const removeCount = Math.round((equipment.length * reduceEquipmentByPct) / 100);
    for (let i = 0; i < removeCount; i++) {
      equipment[i].status = 'maintenance';
    }
  }

  return adjusted;
}

export function runScenario({
  patients,
  resources,
  horizonMinutes = 480,
  priorityPolicy,
  scenarioKey = 'moderate_surge',
}) {
  const policy = normalizePriorityPolicy(priorityPolicy);
  const snapshot = applyScenarioCapacityAdjustments(resources, scenarioKey);

  const fixed = runStrategy({
    patients,
    resources: snapshot,
    horizonMinutes,
    priorityPolicy: policy,
    strategy: 'fixed',
  });
  const smart = runStrategy({
    patients,
    resources: snapshot,
    horizonMinutes,
    priorityPolicy: policy,
    strategy: 'smart',
  });

  const comparison = compareResults(fixed, smart);
  const severityRank = { critical: 0, warning: 1, info: 2 };
  const alerts = [...fixed.alerts, ...smart.alerts].sort(
    (a, b) =>
      severityRank[a.severity] - severityRank[b.severity] ||
      String(a.strategy).localeCompare(String(b.strategy)) ||
      String(a.code).localeCompare(String(b.code)),
  );

  return {
    scenarioKey,
    horizonMinutes,
    fixed,
    smart,
    comparison,
    alerts,
    inputSummary: {
      patientCount: patients.length,
      resourceCount: snapshot.length,
      usableResources: snapshot.filter((r) => r.status === 'available').length,
      priorityPolicyVersion: priorityPolicy?.version ?? 1,
      scenarioKey,
    },
    advisory: true,
    disclaimer: ADVISORY_DISCLAIMER,
  };
}
