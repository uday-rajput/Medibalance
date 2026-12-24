import { describe, it, expect } from 'vitest';
import {
  ADVISORY_DISCLAIMER,
  DEFAULT_PRIORITY_POLICY,
  REASON_CODES,
  SCENARIO_PRESETS,
  isBedCompatible,
  isStaffCompatible,
  isEquipmentCompatible,
  pickResources,
  evaluateCompatibility,
  sortByPriority,
  sortFifo,
  runStrategy,
  runScenario,
  generateSyntheticPatients,
  scenarioDefinition,
  applyScenarioCapacityAdjustments,
  compareResults,
  computeUtilization,
  createSimulationState,
} from './index.js';

const baseStaff = [
  { id: 'doc-g', code: 'DOC-G1', kind: 'staff', role: 'doctor', specialties: ['general'], capacitySlots: 2, assignedCount: 0, status: 'available' },
  { id: 'doc-i', code: 'DOC-I1', kind: 'staff', role: 'doctor', specialties: ['general', 'icu'], capacitySlots: 2, assignedCount: 0, status: 'available' },
  { id: 'nur-g', code: 'NUR-G1', kind: 'staff', role: 'nurse', specialties: ['general'], capacitySlots: 2, assignedCount: 0, status: 'available' },
  { id: 'nur-i', code: 'NUR-I1', kind: 'staff', role: 'nurse', specialties: ['general', 'icu'], capacitySlots: 2, assignedCount: 0, status: 'available' },
];

const baseBeds = [
  { id: 'bed-a', code: 'BED-A', kind: 'bed', bedType: 'general', status: 'available' },
  { id: 'bed-i', code: 'BED-I', kind: 'bed', bedType: 'icu', status: 'available' },
];

const baseEquipment = [
  { id: 'eq-m', code: 'EQ-M1', kind: 'equipment', equipmentType: 'monitor', compatibleCareLevels: ['general', 'icu'], status: 'available' },
  { id: 'eq-v', code: 'EQ-V1', kind: 'equipment', equipmentType: 'ventilator', compatibleCareLevels: ['icu'], status: 'available' },
];

const baseResources = [...baseBeds, ...baseStaff, ...baseEquipment];

function patient(overrides = {}) {
  return {
    id: 'P1',
    mrn: 'SYN-00001',
    name: 'Test Synthetic',
    priority: 'P3_STANDARD',
    arrivalMinute: 0,
    requiredCareLevel: 'general',
    requiredEquipment: [],
    requiresDoctor: true,
    requiresNurse: true,
    estimatedStayMinutes: 60,
    isSynthetic: true,
    ...overrides,
  };
}

describe('priority engine', () => {
  it('orders by fictional priority weight desc, arrival asc, then id asc', () => {
    const list = [
      patient({ id: 'A', priority: 'P3_STANDARD', arrivalMinute: 10 }),
      patient({ id: 'B', priority: 'P1_CRITICAL', arrivalMinute: 30 }),
      patient({ id: 'C', priority: 'P1_CRITICAL', arrivalMinute: 5 }),
      patient({ id: 'D', priority: 'P1_CRITICAL', arrivalMinute: 5 }),
      patient({ id: 'E', priority: 'P4_ROUTINE', arrivalMinute: 0 }),
    ];
    expect(sortByPriority(list, DEFAULT_PRIORITY_POLICY).map((p) => p.id)).toEqual([
      'C', 'D', 'B', 'A', 'E',
    ]);
  });

  it('orders fixed strategy strictly FIFO ignoring priority', () => {
    const list = [
      patient({ id: 'A', priority: 'P4_ROUTINE', arrivalMinute: 20 }),
      patient({ id: 'B', priority: 'P1_CRITICAL', arrivalMinute: 5 }),
    ];
    expect(sortFifo(list).map((p) => p.id)).toEqual(['B', 'A']);
  });

  it('respects custom priority weights', () => {
    const policy = {
      categories: [
        { code: 'P1_CRITICAL', weight: 10, rank: 1 },
        { code: 'P4_ROUTINE', weight: 90, rank: 2 },
      ],
    };
    const list = [patient({ id: 'A', priority: 'P1_CRITICAL' }), patient({ id: 'B', priority: 'P4_ROUTINE' })];
    expect(sortByPriority(list, policy).map((p) => p.id)).toEqual(['B', 'A']);
  });
});

describe('compatibility engine', () => {
  it('enforces bed care-level rules including general-to-ICU fallback', () => {
    const icuPatient = patient({ requiredCareLevel: 'icu' });
    const generalPatient = patient({ requiredCareLevel: 'general' });
    expect(isBedCompatible(icuPatient, baseBeds[0])).toBe(false);
    expect(isBedCompatible(icuPatient, baseBeds[1])).toBe(true);
    expect(isBedCompatible(generalPatient, baseBeds[0])).toBe(true);
    expect(isBedCompatible(generalPatient, baseBeds[1])).toBe(true);
  });

  it('enforces staff role, specialty and slot capacity', () => {
    const icuPatient = patient({ requiredCareLevel: 'icu' });
    expect(isStaffCompatible(icuPatient, baseStaff[0], 'doctor')).toBe(false);
    expect(isStaffCompatible(icuPatient, baseStaff[1], 'doctor')).toBe(true);
    expect(isStaffCompatible(icuPatient, baseStaff[1], 'nurse')).toBe(false);
    const fullStaff = { ...baseStaff[1], assignedCount: 2 };
    expect(pickResources(icuPatient, [baseBeds[1], fullStaff, baseStaff[3]], { mode: 'smart' }).ok).toBe(false);
  });

  it('enforces equipment type and care-level compatibility', () => {
    const icuPatient = patient({ requiredCareLevel: 'icu', requiredEquipment: ['ventilator', 'monitor'] });
    expect(isEquipmentCompatible(icuPatient, baseEquipment[0], 'monitor')).toBe(true);
    expect(isEquipmentCompatible(icuPatient, baseEquipment[1], 'ventilator')).toBe(true);
    expect(isEquipmentCompatible(patient({ requiredCareLevel: 'general' }), baseEquipment[1], 'ventilator')).toBe(false);
    const result = pickResources(icuPatient, baseResources, { mode: 'smart' });
    expect(result.ok).toBe(true);
    expect(result.bundle.equipment.map((e) => e.equipmentType).sort()).toEqual(['monitor', 'ventilator']);
    expect(evaluateCompatibility(icuPatient, result.bundle).ok).toBe(true);
  });

  it('prevents duplicate resource assignment and reports specific reason codes', () => {
    const p = patient({ requiredCareLevel: 'icu', requiredEquipment: ['dialysis'] });
    const result = pickResources(p, baseResources, { mode: 'fixed' });
    expect(result.ok).toBe(false);
    expect(result.reasonCodes).toContain(REASON_CODES.EQUIPMENT_SHORTAGE);
    expect(result.reasonCodes).toContain('EQUIPMENT_SHORTAGE_DIALYSIS');
    const badBundle = {
      bed: baseBeds[1],
      staff: [baseStaff[1], baseStaff[1]],
      equipment: [],
    };
    expect(evaluateCompatibility(p, badBundle).reasonCodes).toContain('DUPLICATE_RESOURCE_ASSIGNMENT');
  });

  it('excludes maintenance resources', () => {
    const exhausted = baseResources.map((r) => ({ ...r, status: 'maintenance' }));
    const result = pickResources(patient(), exhausted, { mode: 'smart' });
    expect(result.ok).toBe(false);
    expect(result.reasonCodes).toContain(REASON_CODES.NO_GENERAL_BED);
    expect(result.reasonCodes).toContain(REASON_CODES.NO_COMPATIBLE_DOCTOR);
    expect(result.reasonCodes).toContain(REASON_CODES.NO_COMPATIBLE_NURSE);
  });
});

describe('strategy runner & metrics', () => {
  it('computes waiting times, utilisation and unmet demand deterministically', () => {
    const resources = [
      { id: 'bed-g', code: 'BED-G1', kind: 'bed', bedType: 'general', status: 'available' },
      { ...baseStaff[0], capacitySlots: 1 },
      { ...baseStaff[2], capacitySlots: 1 },
    ];
    const cohort = [
      patient({ id: 'P1', arrivalMinute: 0, estimatedStayMinutes: 150 }),
      patient({ id: 'P2', arrivalMinute: 0, estimatedStayMinutes: 60 }),
    ];
    const result = runStrategy({ patients: cohort, resources, horizonMinutes: 120, priorityPolicy: DEFAULT_PRIORITY_POLICY, strategy: 'fixed' });
    expect(result.summary.allocatedCount).toBe(1);
    expect(result.summary.unallocatedCount).toBe(1);
    expect(result.summary.avgWaitMinutes).toBe(0);
    expect(result.utilization.beds.general).toBe(100);
    expect(result.unmetDemand.rate).toBe(50);
    expect(result.outcomes.find((o) => !o.allocated).reasonCodes).toContain(REASON_CODES.NO_GENERAL_BED);
    expect(result.advisory).toBe(true);
    expect(result.disclaimer).toBe(ADVISORY_DISCLAIMER);
  });

  it('produces identical results for identical inputs (determinism)', () => {
    const cohort = generateSyntheticPatients({ count: 25, seed: 42, scenarioKey: 'moderate_surge' });
    const a = runScenario({ patients: cohort, resources: baseResources, horizonMinutes: 360, priorityPolicy: DEFAULT_PRIORITY_POLICY, scenarioKey: 'moderate_surge' });
    const b = runScenario({ patients: cohort, resources: baseResources, horizonMinutes: 360, priorityPolicy: DEFAULT_PRIORITY_POLICY, scenarioKey: 'moderate_surge' });
    expect(a).toEqual(b);
  });

  it('Smart prioritises fictional priority over FIFO when both cases contend for the same capacity', () => {
    // A short ICU stay occupies the sole ICU bed from 0-20. Both G1 (general, P4, arrives 5)
    // and I1 (ICU, P1, arrives 10) are waiting when the bed is released at 20.
    // Fixed FIFO gives the bed to G1 and leaves I1 unmet; Smart gives it to I1 first,
    // then allocates G1 when I1 is discharged at 120.
    const resources = [
      { id: 'bed-i', code: 'BED-I1', kind: 'bed', bedType: 'icu', status: 'available' },
      { ...baseStaff[1], capacitySlots: 1 },
      { ...baseStaff[3], capacitySlots: 1 },
    ];
    const cohort = [
      patient({ id: 'H0', priority: 'P3_STANDARD', arrivalMinute: 0, requiredCareLevel: 'icu', estimatedStayMinutes: 20 }),
      patient({ id: 'G1', priority: 'P4_ROUTINE', arrivalMinute: 5, requiredCareLevel: 'general', estimatedStayMinutes: 400 }),
      patient({ id: 'I1', priority: 'P1_CRITICAL', arrivalMinute: 10, requiredCareLevel: 'icu', estimatedStayMinutes: 100 }),
    ];
    const fixed = runStrategy({ patients: cohort, resources, horizonMinutes: 300, priorityPolicy: DEFAULT_PRIORITY_POLICY, strategy: 'fixed' });
    const smart = runStrategy({ patients: cohort, resources, horizonMinutes: 300, priorityPolicy: DEFAULT_PRIORITY_POLICY, strategy: 'smart' });
    expect(fixed.outcomes.find((o) => o.patientId === 'I1').allocated).toBe(false);
    expect(smart.outcomes.find((o) => o.patientId === 'I1').allocated).toBe(true);
    expect(smart.summary.unallocatedCount).toBeLessThan(fixed.summary.unallocatedCount);
    expect(compareResults(fixed, smart).unmetDemandCount.direction).toBe('improved');
  });

  it('never exceeds resource slot capacity at any minute', () => {
    const cohort = generateSyntheticPatients({ count: 60, seed: 7, scenarioKey: 'severe_surge' });
    const capacityById = new Map(baseResources.map((r) => [r.id, r.capacitySlots ?? 1]));
    for (const strategy of ['fixed', 'smart']) {
      const result = runStrategy({ patients: cohort, resources: baseResources, horizonMinutes: 480, priorityPolicy: DEFAULT_PRIORITY_POLICY, strategy });
      const events = new Map();
      for (const outcome of result.outcomes.filter((o) => o.allocated)) {
        const ids = [outcome.bedId, ...outcome.staffIds, ...outcome.equipmentIds];
        for (const id of ids) {
          const list = events.get(id) ?? [];
          list.push([outcome.allocatedAtMinute, 1], [outcome.expectedReleaseMinute, -1]);
          events.set(id, list);
        }
      }
      for (const [id, list] of events) {
        list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        let concurrent = 0;
        for (const [, change] of list) {
          concurrent += change;
          expect(concurrent, `capacity exceeded on ${id}`).toBeLessThanOrEqual(capacityById.get(id));
        }
      }
    }
  });

  it('handles edge cases: zero patients, zero capacity, horizon 0, late arrivals', () => {
    const empty = runStrategy({ patients: [], resources: [], horizonMinutes: 120, priorityPolicy: DEFAULT_PRIORITY_POLICY, strategy: 'smart' });
    expect(empty.summary.totalPatients).toBe(0);
    expect(empty.utilization.overall).toBe(0);
    expect(empty.unmetDemand.rate).toBe(0);

    const zeroCap = runStrategy({ patients: [patient()], resources: [], horizonMinutes: 60, priorityPolicy: DEFAULT_PRIORITY_POLICY, strategy: 'smart' });
    expect(zeroCap.summary.unallocatedCount).toBe(1);
    expect(zeroCap.outcomes[0].reasonCodes.length).toBeGreaterThan(0);

    const zeroHorizon = runStrategy({ patients: [patient()], resources: baseResources, horizonMinutes: 0, priorityPolicy: DEFAULT_PRIORITY_POLICY, strategy: 'fixed' });
    expect(zeroHorizon.summary.totalPatients).toBe(1);
    expect(zeroHorizon.summary.avgWaitMinutes).toBe(0);
    expect(zeroHorizon.utilization.overall).toBe(0);

    const late = runStrategy({ patients: [patient({ arrivalMinute: 500 })], resources: baseResources, horizonMinutes: 120, priorityPolicy: DEFAULT_PRIORITY_POLICY, strategy: 'smart' });
    expect(late.inputSummary.excludedLateArrivals).toBe(1);
    expect(late.summary.totalPatients).toBe(0);
  });

  it('computes staff slot utilisation correctly', () => {
    const resources = [{ id: 'doc', code: 'DOC', kind: 'staff', role: 'doctor', specialties: ['general'], capacitySlots: 2, assignedCount: 0, status: 'available' }];
    const state = createSimulationState(resources);
    state.list[0].occupiedMinutes = 60;
    const util = computeUtilization(state, 120);
    expect(util.staff.doctor).toBe(25); // 60 / (2 slots * 120 min)
  });
});

describe('synthetic generator & scenarios', () => {
  it('generates identical fictional cohorts for identical seeds', () => {
    const a = generateSyntheticPatients({ count: 15, seed: 99, scenarioKey: 'icu_surge' });
    const b = generateSyntheticPatients({ count: 15, seed: 99, scenarioKey: 'icu_surge' });
    expect(a).toEqual(b);
    expect(a.every((p) => p.isSynthetic && p.mrn.startsWith('SYN-'))).toBe(true);
    expect(generateSyntheticPatients({ count: 15, seed: 100, scenarioKey: 'icu_surge' })).not.toEqual(a);
  });

  it('exposes all five scenario presets and applies identical adjustments', () => {
    expect(Object.keys(SCENARIO_PRESETS)).toHaveLength(5);
    expect(scenarioDefinition('unknown')).toBeNull();
    expect(scenarioDefinition('staff_shortage').name).toBe('Staff Shortage');
    const adjusted = applyScenarioCapacityAdjustments(baseResources, 'staff_shortage');
    expect(adjusted.filter((r) => r.status === 'maintenance').length).toBeGreaterThan(0);
    expect(baseResources.every((r) => r.status === 'available')).toBe(true);
  });

  it('runs full Fixed vs Smart comparison with advisory disclaimer', () => {
    const cohort = generateSyntheticPatients({ count: 30, seed: 7 });
    const result = runScenario({ patients: cohort, resources: baseResources, horizonMinutes: 360, priorityPolicy: DEFAULT_PRIORITY_POLICY, scenarioKey: 'moderate_surge' });
    expect(result.fixed.summary.totalPatients).toBe(30);
    expect(result.smart.summary.totalPatients).toBe(30);
    expect(result.comparison.avgWaitMinutes.fixed).toBe(result.fixed.summary.avgWaitMinutes);
    expect(result.comparison.avgWaitMinutes.smart).toBe(result.smart.summary.avgWaitMinutes);
    expect(result.disclaimer).toBe(ADVISORY_DISCLAIMER);
    expect(result.alerts).toBeInstanceOf(Array);
  });
});
