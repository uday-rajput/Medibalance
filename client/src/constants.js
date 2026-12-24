export const PRIORITY_OPTIONS = [
  { code: 'P1_CRITICAL', label: 'P1 Critical (fictional)' },
  { code: 'P2_URGENT', label: 'P2 Urgent (fictional)' },
  { code: 'P3_STANDARD', label: 'P3 Standard (fictional)' },
  { code: 'P4_ROUTINE', label: 'P4 Routine (fictional)' },
];

export const CARE_LEVELS = ['general', 'icu'];
export const BED_TYPES = ['general', 'icu'];
export const STAFF_ROLES = ['doctor', 'nurse'];
export const EQUIPMENT_TYPES = ['ventilator', 'monitor', 'infusion_pump', 'oxygen', 'dialysis'];

export const SCENARIO_OPTIONS = [
  { key: 'moderate_surge', label: 'Moderate Surge', description: 'Balanced synthetic cohort across general and ICU care.' },
  { key: 'severe_surge', label: 'Severe Surge', description: 'High-volume synthetic surge stressing all resource pools.' },
  { key: 'icu_surge', label: 'ICU Surge', description: 'ICU-heavy cohort that exposes ICU bed and specialist bottlenecks.' },
  { key: 'staff_shortage', label: 'Staff Shortage', description: 'Reduced doctor and nurse capacity to expose staffing constraints.' },
  { key: 'equipment_shortage', label: 'Equipment Shortage', description: 'Reduced ventilator and monitor capacity to expose equipment constraints.' },
];

export const REASON_CODE_LABELS = {
  NO_COMPATIBLE_BED: 'No compatible bed',
  NO_ICU_BED: 'No ICU bed available',
  NO_COMPATIBLE_DOCTOR: 'No compatible doctor',
  NO_COMPATIBLE_NURSE: 'No compatible nurse',
  EQUIPMENT_SHORTAGE: 'Required equipment unavailable',
  RESOURCE_NOT_FREE: 'Resource claimed concurrently',
  NO_COMPATIBLE_RESOURCES: 'No compatible resource bundle',
};

export const formatReason = (code) => REASON_CODE_LABELS[code] || code?.replaceAll('_', ' ');
