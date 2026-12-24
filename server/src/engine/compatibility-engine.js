/**
 * Deterministic resource compatibility engine (pure).
 * Enforces bed care-level rules, staff role/specialty/capacity rules, and
 * equipment type/care-level rules for both Fixed and Smart strategies.
 */

import { REASON_CODES } from './constants.js';

export function normalizeResource(resource = {}) {
  return {
    id: String(resource.id ?? resource._id ?? resource.code ?? ''),
    code: String(resource.code ?? resource.id ?? resource._id ?? ''),
    kind: resource.kind,
    status: resource.status ?? 'available',
    bedType: resource.bedType ?? null,
    role: resource.role ?? null,
    specialties: Array.isArray(resource.specialties) ? [...resource.specialties] : [],
    equipmentType: resource.equipmentType ?? null,
    compatibleCareLevels: Array.isArray(resource.compatibleCareLevels)
      ? [...resource.compatibleCareLevels]
      : [],
    capacitySlots: Math.max(1, Number(resource.capacitySlots ?? 1)),
    assignedCount: Math.max(0, Number(resource.assignedCount ?? 0)),
    zone: resource.zone ?? null,
  };
}

export function isResourceFree(resource, state) {
  if (resource.status !== 'available') return false;
  if (state && Array.isArray(state.slots)) {
    return state.slots.some((slot) => slot.patientId === null);
  }
  if (resource.kind === 'staff') {
    return resource.assignedCount < resource.capacitySlots;
  }
  return true;
}

export function freeSlotCount(resource, state) {
  if (resource.status !== 'available') return 0;
  if (state && Array.isArray(state.slots)) {
    return state.slots.filter((slot) => slot.patientId === null).length;
  }
  if (resource.kind === 'staff') {
    return Math.max(0, resource.capacitySlots - resource.assignedCount);
  }
  return 1;
}

export function getStaffRequirement(patient) {
  const roles = [];
  if (patient.requiresDoctor !== false) roles.push('doctor');
  if (patient.requiresNurse !== false) roles.push('nurse');
  return roles;
}

export function getRequiredEquipment(patient) {
  const list = Array.isArray(patient.requiredEquipment) ? patient.requiredEquipment : [];
  return [...new Set(list.filter(Boolean))];
}

export function isBedCompatible(patient, bed) {
  if (bed?.kind !== 'bed' || !bed.bedType) return false;
  if (patient.requiredCareLevel === 'icu') return bed.bedType === 'icu';
  return bed.bedType === 'general' || bed.bedType === 'icu';
}

export function isStaffCompatible(patient, staff, role) {
  if (staff?.kind !== 'staff' || staff.role !== role) return false;
  if (patient.requiredCareLevel === 'icu') return staff.specialties.includes('icu');
  return staff.specialties.includes('general') || staff.specialties.includes('icu');
}

export function isEquipmentCompatible(patient, equipment, equipmentType) {
  if (equipment?.kind !== 'equipment' || equipment.equipmentType !== equipmentType) return false;
  return equipment.compatibleCareLevels.includes(patient.requiredCareLevel);
}

/** Lower score = better fit. Fixed mode always uses code order instead of scores. */
export function scoreBed(patient, bed) {
  // Preserve ICU beds for ICU-level synthetic cases; use ICU step-up only as a fallback.
  const icuStepUpPenalty =
    patient.requiredCareLevel === 'general' && bed.bedType === 'icu' ? 1000 : 0;
  return icuStepUpPenalty;
}

export function scoreStaff(patient, staff, state) {
  // Preserve ICU-qualified staff for ICU cases; load-balance by remaining slot ratio.
  const specialistPenalty =
    patient.requiredCareLevel === 'general' && staff.specialties.includes('icu') ? 500 : 0;
  const free = freeSlotCount(staff, state);
  const loadBalance = (staff.capacitySlots - free) / staff.capacitySlots;
  return specialistPenalty + Number(loadBalance.toFixed(4)) * 10;
}

export function scoreEquipment(patient, equipment) {
  // Narrowest compatibility wins: avoid consuming ICU-capable gear for general cases.
  const versatilePenalty =
    patient.requiredCareLevel === 'general' && equipment.compatibleCareLevels.includes('icu')
      ? 500
      : 0;
  return versatilePenalty + equipment.compatibleCareLevels.length * 10;
}

function orderCandidates(candidates, mode, scorer) {
  const byCode = [...candidates].sort((a, b) => a.code.localeCompare(b.code));
  if (mode !== 'smart') return byCode;
  return byCode.sort((a, b) => scorer(a) - scorer(b) || a.code.localeCompare(b.code));
}

/**
 * Selects a complete compatible, free resource bundle for a patient.
 * @param {object} patient - synthetic patient snapshot
 * @param {Array<object>} resources - normalized or raw resource objects
 * @param {{ mode?: 'fixed'|'smart', stateMap?: Map<string, object> }} options
 * @returns {{ ok: boolean, bundle?: object, reasonCodes: string[], details: string[] }}
 */
export function pickResources(patient, resources, options = {}) {
  const mode = options.mode === 'fixed' ? 'fixed' : 'smart';
  const stateMap = options.stateMap ?? new Map();
  const pool = resources.map(normalizeResource);
  const careLevel = patient.requiredCareLevel ?? 'general';
  const normalizedPatient = { ...patient, requiredCareLevel: careLevel };
  const reasonCodes = [];
  const details = [];
  const bundle = { bed: null, staff: [], equipment: [] };

  // 1. Bed
  const compatibleBeds = pool.filter((r) => isBedCompatible(normalizedPatient, r));
  const freeBeds = compatibleBeds.filter((r) => isResourceFree(r, stateMap.get(r.id)));
  if (freeBeds.length === 0) {
    reasonCodes.push(
      careLevel === 'icu' ? REASON_CODES.NO_ICU_BED : REASON_CODES.NO_GENERAL_BED,
    );
    if (compatibleBeds.some((r) => r.status !== 'available')) {
      reasonCodes.push(REASON_CODES.BED_CAPACITY_EXHAUSTED);
    }
    details.push(`No available compatible ${careLevel} bed`);
  } else {
    const ordered = orderCandidates(freeBeds, mode, (r) => scoreBed(normalizedPatient, r));
    bundle.bed = ordered[0];
  }

  // 2. Staff (doctor and/or nurse)
  for (const role of getStaffRequirement(normalizedPatient)) {
    const compatibleStaff = pool.filter(
      (r) => isStaffCompatible(normalizedPatient, r, role),
    );
    const freeStaff = compatibleStaff.filter((r) => isResourceFree(r, stateMap.get(r.id)));
    if (freeStaff.length === 0) {
      reasonCodes.push(
        role === 'doctor'
          ? REASON_CODES.NO_COMPATIBLE_DOCTOR
          : REASON_CODES.NO_COMPATIBLE_NURSE,
      );
      if (compatibleStaff.some((r) => r.status !== 'available' || r.assignedCount >= r.capacitySlots)) {
        reasonCodes.push(REASON_CODES.STAFF_CAPACITY_EXHAUSTED);
      }
      details.push(`No available compatible ${role}`);
    } else {
      const ordered = orderCandidates(freeStaff, mode, (r) =>
        scoreStaff(normalizedPatient, r, stateMap.get(r.id)),
      );
      bundle.staff.push(ordered[0]);
    }
  }

  // 3. Equipment (all required types)
  for (const type of getRequiredEquipment(normalizedPatient)) {
    const compatible = pool.filter((r) => isEquipmentCompatible(normalizedPatient, r, type));
    const free = compatible.filter((r) => isResourceFree(r, stateMap.get(r.id)));
    if (free.length === 0) {
      if (!reasonCodes.includes(REASON_CODES.EQUIPMENT_SHORTAGE)) {
        reasonCodes.push(REASON_CODES.EQUIPMENT_SHORTAGE);
      }
      reasonCodes.push(`EQUIPMENT_SHORTAGE_${type.toUpperCase()}`);
      details.push(`No available compatible ${type}`);
    } else {
      const ordered = orderCandidates(free, mode, (r) => scoreEquipment(normalizedPatient, r));
      bundle.equipment.push(ordered[0]);
    }
  }

  if (reasonCodes.length > 0) {
    return { ok: false, reasonCodes, details };
  }
  return { ok: true, bundle, reasonCodes: [], details: [] };
}

/** Validates a complete candidate bundle against compatibility rules. */
export function evaluateCompatibility(patient, bundle, stateMap) {
  const reasonCodes = [];
  if (!bundle?.bed || !isBedCompatible(patient, bundle.bed)) {
    reasonCodes.push(patient.requiredCareLevel === 'icu' ? 'NO_ICU_BED' : 'NO_GENERAL_BED');
  }
  for (const role of getStaffRequirement(patient)) {
    const staff = (bundle.staff ?? []).find((s) => s.role === role);
    if (!staff || !isStaffCompatible(patient, staff, role)) {
      reasonCodes.push(role === 'doctor' ? 'NO_COMPATIBLE_DOCTOR' : 'NO_COMPATIBLE_NURSE');
    }
  }
  for (const type of getRequiredEquipment(patient)) {
    const eq = (bundle.equipment ?? []).find((e) => e.equipmentType === type);
    if (!eq || !isEquipmentCompatible(patient, eq, type)) {
      reasonCodes.push(`EQUIPMENT_SHORTAGE_${type.toUpperCase()}`);
    }
  }
  const all = [bundle?.bed, ...(bundle?.staff ?? []), ...(bundle?.equipment ?? [])].filter(Boolean);
  const uniqueIds = new Set(all.map((r) => r.id));
  if (uniqueIds.size !== all.length) reasonCodes.push('DUPLICATE_RESOURCE_ASSIGNMENT');
  for (const r of all) {
    if (stateMap) {
      if (!isResourceFree(r, stateMap.get(r.id))) reasonCodes.push('RESOURCE_NOT_FREE');
    } else if (!isResourceFree(r)) {
      reasonCodes.push('RESOURCE_NOT_FREE');
    }
  }
  return { ok: reasonCodes.length === 0, reasonCodes };
}
