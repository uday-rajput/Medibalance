import { Simulation } from '../models/Simulation.js';
import { Patient } from '../models/Patient.js';
import { Resource } from '../models/Resource.js';
import { SCENARIO_PRESETS, generateSyntheticPatients, runScenario } from '../engine/index.js';
import { ApiError } from '../utils/api-error.js';
import { getActivePolicy } from './priority.service.js';
import { notifySimulationCreated } from './notification.service.js';
import { recordAudit } from './audit.service.js';
import { explainSimulation } from './ai.service.js';

export function listScenarioPresets() {
  return Object.values(SCENARIO_PRESETS).map((preset) => ({
    key: preset.key,
    name: preset.name,
    description: preset.description,
    defaultSurgeCount: preset.defaultSurgeCount,
    careLevelMix: preset.careLevelMix,
    priorityMix: preset.priorityMix,
    capacityAdjustments: preset.capacityAdjustments,
    advisory: true,
  }));
}

function normalizeCohort(records) {
  return records.map((p) => ({
    id: String(p._id ?? p.id ?? p.mrn),
    mrn: p.mrn ?? String(p._id ?? p.id ?? ''),
    name: p.name,
    priority: p.priority,
    arrivalMinute: Number(p.arrivalMinute ?? 0),
    requiredCareLevel: p.requiredCareLevel ?? 'general',
    requiredEquipment: Array.isArray(p.requiredEquipment) ? [...p.requiredEquipment] : [],
    requiresDoctor: p.requiresDoctor !== false,
    requiresNurse: p.requiresNurse !== false,
    estimatedStayMinutes: Number(p.estimatedStayMinutes ?? 60),
    isSynthetic: true,
  }));
}

export async function createSimulation(input, actor = null) {
  const { active: policy } = await getActivePolicy();
  const resources = (await Resource.find().lean()).map((r) => ({
    ...r,
    id: String(r._id),
  }));
  if (resources.length === 0) {
    throw ApiError.conflict(
      'No hospital resources configured. Seed the demo inventory before running a surge simulation.',
    );
  }

  const existing = input.includeExistingPatients
    ? normalizeCohort(await Patient.find().lean())
    : [];
  const surge = normalizeCohort(
    generateSyntheticPatients({
      count: input.surgeCount,
      seed: input.seed,
      scenarioKey: input.scenarioKey,
      startSequence: 1,
    }),
  );
  const cohort = [...existing, ...surge];

  const result = runScenario({
    patients: cohort,
    resources,
    horizonMinutes: input.horizonMinutes,
    priorityPolicy: policy,
    scenarioKey: input.scenarioKey,
  });

  const name =
    input.name ||
    `${SCENARIO_PRESETS[input.scenarioKey].name} — ${input.surgeCount} cases (seed ${input.seed})`;

  const simulation = await Simulation.create({
    name,
    scenarioKey: input.scenarioKey,
    seed: input.seed,
    surgeCount: input.surgeCount,
    horizonMinutes: input.horizonMinutes,
    createdBy: actor?._id ?? null,
    inputSummary: {
      ...result.inputSummary,
      existingPatientCount: existing.length,
      surgeCount: input.surgeCount,
      seed: input.seed,
      priorityPolicyVersion: policy.version,
    },
    patients: cohort,
    resources: resources.map((r) => ({
      id: r.id,
      code: r.code,
      kind: r.kind,
      status: r.status,
      bedType: r.bedType,
      role: r.role,
      specialties: r.specialties,
      capacitySlots: r.capacitySlots,
      equipmentType: r.equipmentType,
      compatibleCareLevels: r.compatibleCareLevels,
      zone: r.zone,
    })),
    results: { fixed: result.fixed, smart: result.smart },
    comparison: result.comparison,
    alerts: result.alerts,
    advisory: true,
    disclaimer: result.disclaimer,
  });

  await notifySimulationCreated(simulation);
  await recordAudit({ user: actor, ip: null }, 'SIMULATION_CREATE', 'Simulation', simulation._id, {
    scenarioKey: input.scenarioKey,
    surgeCount: input.surgeCount,
    seed: input.seed,
  });

  if (input.generateAiExplanation) {
    try {
      const explanation = await explainSimulation(simulation);
      simulation.aiExplanation = explanation;
      await simulation.save();
    } catch {
      // AI is strictly optional; simulation remains valid.
    }
  }

  return simulation;
}

export async function listSimulations({ page = 1, limit = 20, scenarioKey, sort = 'newest' } = {}) {
  const filter = scenarioKey ? { scenarioKey } : {};
  const sortOrder = sort === 'oldest' ? { createdAt: 1 } : { createdAt: -1 };
  const [items, total] = await Promise.all([
    Simulation.find(filter)
      .sort(sortOrder)
      .skip((page - 1) * limit)
      .limit(limit)
      .select('name scenarioKey seed surgeCount horizonMinutes createdAt inputSummary comparison alerts advisory')
      .lean(),
    Simulation.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

export async function getSimulation(id) {
  const simulation = await Simulation.findById(id).lean();
  if (!simulation) throw ApiError.notFound('Simulation not found.');
  return simulation;
}

export async function deleteSimulation(id, actor = null) {
  const simulation = await Simulation.findByIdAndDelete(id);
  if (!simulation) throw ApiError.notFound('Simulation not found.');
  await recordAudit({ user: actor, ip: null }, 'SIMULATION_DELETE', 'Simulation', id);
  return { deleted: true, id };
}

export async function resolveSimulation(id) {
  if (id) return getSimulation(id);
  const latest = await Simulation.findOne().sort({ createdAt: -1 }).lean();
  if (!latest) {
    throw ApiError.notFound('No simulations yet. Run a surge simulation first.');
  }
  return latest;
}
