/**
 * Pure domain constants for the MediBalance deterministic allocation engine.
 * No framework, database, or AI dependencies.
 */

export const ADVISORY_DISCLAIMER =
  'Advisory simulation only. Fictional priority categories are not medically validated triage.';

export const CARE_LEVELS = ['general', 'icu'];
export const BED_TYPES = ['general', 'icu'];
export const STAFF_ROLES = ['doctor', 'nurse'];
export const EQUIPMENT_TYPES = ['ventilator', 'monitor', 'infusion_pump', 'oxygen', 'dialysis'];
export const RESOURCE_KINDS = ['bed', 'staff', 'equipment'];
export const STRATEGIES = ['fixed', 'smart'];

export const DEFAULT_PRIORITY_CATEGORIES = [
  {
    code: 'P1_CRITICAL',
    label: 'P1 Critical (fictional)',
    weight: 100,
    rank: 1,
    color: '#dc2626',
    description: 'Fictional highest-priority simulation category; not clinical triage.',
  },
  {
    code: 'P2_URGENT',
    label: 'P2 Urgent (fictional)',
    weight: 70,
    rank: 2,
    color: '#ea580c',
    description: 'Fictional elevated-priority simulation category; not clinical triage.',
  },
  {
    code: 'P3_STANDARD',
    label: 'P3 Standard (fictional)',
    weight: 40,
    rank: 3,
    color: '#d97706',
    description: 'Fictional standard simulation category; not clinical triage.',
  },
  {
    code: 'P4_ROUTINE',
    label: 'P4 Routine (fictional)',
    weight: 15,
    rank: 4,
    color: '#0d9488',
    description: 'Fictional routine simulation category; not clinical triage.',
  },
];

export const DEFAULT_PRIORITY_POLICY = {
  name: 'Default Fictional Priority Policy',
  version: 1,
  isFictional: true,
  categories: DEFAULT_PRIORITY_CATEGORIES,
};

export const REASON_CODES = {
  NO_GENERAL_BED: 'NO_GENERAL_BED',
  NO_ICU_BED: 'NO_ICU_BED',
  BED_CAPACITY_EXHAUSTED: 'BED_CAPACITY_EXHAUSTED',
  NO_COMPATIBLE_DOCTOR: 'NO_COMPATIBLE_DOCTOR',
  NO_COMPATIBLE_NURSE: 'NO_COMPATIBLE_NURSE',
  STAFF_CAPACITY_EXHAUSTED: 'STAFF_CAPACITY_EXHAUSTED',
  EQUIPMENT_SHORTAGE: 'EQUIPMENT_SHORTAGE',
  HORIZON_EXCEEDED: 'HORIZON_EXCEEDED',
  MAINTENANCE: 'MAINTENANCE',
};

/** Scenario presets alter cohort mix and/or snapshot capacity identically for both strategies. */
export const SCENARIO_PRESETS = {
  moderate_surge: {
    key: 'moderate_surge',
    name: 'Moderate Surge',
    description: 'Balanced increase in synthetic patients across care levels and priorities.',
    defaultSurgeCount: 30,
    careLevelMix: { general: 0.75, icu: 0.25 },
    priorityMix: { P1_CRITICAL: 0.1, P2_URGENT: 0.25, P3_STANDARD: 0.4, P4_ROUTINE: 0.25 },
    arrivalSpreadMinutes: 180,
    stayRangeMinutes: [60, 180],
    equipmentProbability: 0.55,
    capacityAdjustments: {},
  },
  severe_surge: {
    key: 'severe_surge',
    name: 'Severe Surge',
    description: 'High-volume synthetic arrival wave stressing every resource pool.',
    defaultSurgeCount: 60,
    careLevelMix: { general: 0.7, icu: 0.3 },
    priorityMix: { P1_CRITICAL: 0.15, P2_URGENT: 0.3, P3_STANDARD: 0.35, P4_ROUTINE: 0.2 },
    arrivalSpreadMinutes: 150,
    stayRangeMinutes: [90, 240],
    equipmentProbability: 0.7,
    capacityAdjustments: {},
  },
  icu_surge: {
    key: 'icu_surge',
    name: 'ICU Surge',
    description: 'Majority of synthetic cases require ICU beds and ICU-qualified staff.',
    defaultSurgeCount: 45,
    careLevelMix: { general: 0.3, icu: 0.7 },
    priorityMix: { P1_CRITICAL: 0.25, P2_URGENT: 0.35, P3_STANDARD: 0.3, P4_ROUTINE: 0.1 },
    arrivalSpreadMinutes: 160,
    stayRangeMinutes: [120, 300],
    equipmentProbability: 0.85,
    capacityAdjustments: {},
  },
  staff_shortage: {
    key: 'staff_shortage',
    name: 'Staff Shortage',
    description: 'Reduced doctor and nurse capacity during a moderate synthetic surge.',
    defaultSurgeCount: 35,
    careLevelMix: { general: 0.75, icu: 0.25 },
    priorityMix: { P1_CRITICAL: 0.12, P2_URGENT: 0.28, P3_STANDARD: 0.4, P4_ROUTINE: 0.2 },
    arrivalSpreadMinutes: 150,
    stayRangeMinutes: [90, 210],
    equipmentProbability: 0.55,
    capacityAdjustments: { reduceStaffByPct: 35 },
  },
  equipment_shortage: {
    key: 'equipment_shortage',
    name: 'Equipment Shortage',
    description: 'Limited ventilators and monitors during a synthetic surge.',
    defaultSurgeCount: 35,
    careLevelMix: { general: 0.65, icu: 0.35 },
    priorityMix: { P1_CRITICAL: 0.15, P2_URGENT: 0.3, P3_STANDARD: 0.35, P4_ROUTINE: 0.2 },
    arrivalSpreadMinutes: 150,
    stayRangeMinutes: [90, 210],
    equipmentProbability: 0.8,
    capacityAdjustments: { reduceEquipmentByPct: 55, equipmentTypes: ['ventilator', 'monitor'] },
  },
};

export const WAIT_BUCKETS = [
  { key: '0-15', label: '0–15 min', min: 0, max: 15 },
  { key: '16-30', label: '16–30 min', min: 16, max: 30 },
  { key: '31-60', label: '31–60 min', min: 31, max: 60 },
  { key: '61-120', label: '61–120 min', min: 61, max: 120 },
  { key: '121+', label: '121+ min', min: 121, max: Infinity },
];
