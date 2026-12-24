/**
 * Seeded, deterministic synthetic patient generator (pure).
 * Generates fictional records only — no diagnoses, vitals, or real patient data.
 */

import { EQUIPMENT_TYPES, SCENARIO_PRESETS, ADVISORY_DISCLAIMER } from './constants.js';

const FIRST_NAMES = [
  'Avery', 'Blair', 'Casey', 'Drew', 'Ellis', 'Finley', 'Gray', 'Harper',
  'Indigo', 'Jordan', 'Kendall', 'Logan', 'Morgan', 'Noel', 'Parker', 'Quinn',
  'Reese', 'Sage', 'Tatum', 'Valen', 'Wren', 'Yara', 'Zion', 'Ari',
];
const LAST_NAMES = [
  'Vale', 'Brook', 'Hart', 'Reed', 'Lake', 'Shaw', 'Frost', 'Lane',
  'Pine', 'Stone', 'Marsh', 'Bright', 'Dawn', 'Cliff', 'Ridge', 'Bay',
  'Meadow', 'Haven', 'Crest', 'Grove', 'Wells', 'Ford', 'Cross', 'Field',
];

/** Deterministic 32-bit PRNG. */
export function mulberry32(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickWeighted(rng, distribution) {
  const entries = Object.entries(distribution);
  const total = entries.reduce((acc, [, weight]) => acc + weight, 0) || 1;
  let roll = rng() * total;
  for (const [key, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return key;
  }
  return entries[entries.length - 1][0];
}

function randomInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function generateSyntheticPatients({
  count = 20,
  seed = 1,
  scenarioKey = 'moderate_surge',
  startSequence = 1,
  arrivalSpreadMinutes,
} = {}) {
  const n = Math.min(200, Math.max(0, Math.floor(Number(count) || 0)));
  const preset = SCENARIO_PRESETS[scenarioKey] ?? SCENARIO_PRESETS.moderate_surge;
  const rng = mulberry32((Number(seed) >>> 0) ^ hashString(preset.key));
  const spread = Number(arrivalSpreadMinutes ?? preset.arrivalSpreadMinutes);
  const patients = [];

  for (let i = 0; i < n; i++) {
    const sequence = startSequence + i;
    const priority = pickWeighted(rng, preset.priorityMix);
    const requiredCareLevel = pickWeighted(rng, preset.careLevelMix);
    const arrivalMinute = randomInt(rng, 0, spread);
    const [minStay, maxStay] = preset.stayRangeMinutes;
    const estimatedStayMinutes = randomInt(rng, minStay, maxStay);
    const requiredEquipment = [];
    if (rng() < preset.equipmentProbability) {
      requiredEquipment.push(requiredCareLevel === 'icu' ? 'ventilator' : 'monitor');
      if (rng() < (requiredCareLevel === 'icu' ? 0.75 : 0.35)) requiredEquipment.push('infusion_pump');
      if (rng() < 0.22) requiredEquipment.push('oxygen');
      if (requiredCareLevel === 'icu' && rng() < 0.15) requiredEquipment.push('dialysis');
    }
    // Ensure generated equipment stays within the supported enum.
    const equipment = requiredEquipment.filter((type) => EQUIPMENT_TYPES.includes(type));

    const first = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
    const last = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];

    patients.push({
      id: `SYN-P-${String(sequence).padStart(5, '0')}`,
      mrn: `SYN-${String(sequence).padStart(5, '0')}`,
      name: `${first} ${last} (synthetic)`,
      age: randomInt(rng, 21, 88),
      priority,
      arrivalMinute,
      requiredCareLevel,
      requiredEquipment: equipment,
      requiresDoctor: true,
      requiresNurse: true,
      estimatedStayMinutes,
      isSynthetic: true,
      notes: 'Fictional synthetic case generated for advisory simulation only.',
    });
  }

  return patients;
}

export function scenarioDefinition(scenarioKey) {
  const preset = SCENARIO_PRESETS[scenarioKey];
  if (!preset) return null;
  return {
    key: preset.key,
    name: preset.name,
    description: preset.description,
    defaultSurgeCount: preset.defaultSurgeCount,
    careLevelMix: preset.careLevelMix,
    priorityMix: preset.priorityMix,
    capacityAdjustments: preset.capacityAdjustments,
    advisory: true,
    disclaimer: ADVISORY_DISCLAIMER,
  };
}
