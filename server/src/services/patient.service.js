import { Patient } from '../models/Patient.js';
import { Allocation } from '../models/Allocation.js';
import { generateSyntheticPatients, SCENARIO_PRESETS } from '../engine/index.js';
import { ApiError } from '../utils/api-error.js';
import { seedDemoPatients } from './seed.service.js';

export async function listPatients(query = {}) {
  const filter = {};
  if (query.status) filter.allocationStatus = query.status;
  if (query.priority) filter.priority = query.priority;
  if (query.careLevel) filter.requiredCareLevel = query.careLevel;
  const items = await Patient.find(filter).sort({ arrivalMinute: 1, mrn: 1 }).lean();
  return { items, total: items.length };
}

export async function getPatient(id) {
  const patient = await Patient.findById(id).lean();
  if (!patient) throw ApiError.notFound('Patient not found.');
  return patient;
}

export async function createPatient(data, actorId) {
  const next = (await Patient.countDocuments()) + 1;
  return Patient.create({
    ...data,
    mrn: `SYN-${String(next).padStart(5, '0')}-${Date.now().toString(36).slice(-3).toUpperCase()}`,
    isSynthetic: true,
    allocationStatus: 'pending',
    createdBy: actorId,
  });
}

export async function updatePatient(id, data) {
  const existing = await Patient.findById(id);
  if (!existing) throw ApiError.notFound('Patient not found.');
  if (existing.allocationStatus === 'allocated') {
    throw ApiError.conflict('Release the active advisory allocation before editing this synthetic patient.');
  }
  const updated = await Patient.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true });
  return updated;
}

export async function deletePatient(id) {
  const existing = await Patient.findById(id);
  if (!existing) throw ApiError.notFound('Patient not found.');
  if (existing.allocationStatus === 'allocated') {
    throw ApiError.conflict('Cannot delete a patient with an active advisory allocation.');
  }
  await Allocation.deleteMany({ patientId: id, status: 'released' });
  await Patient.findByIdAndDelete(id);
  return { deleted: true, id };
}

export async function generateCohort({ count, seed, scenarioKey, persist = true }) {
  if (!SCENARIO_PRESETS[scenarioKey]) throw ApiError.badRequest('Unknown scenario key.');
  if (!persist) {
    return { items: generateSyntheticPatients({ count, seed, scenarioKey }), persisted: false };
  }
  return { ...(await seedDemoPatients({ count, seed })), scenarioKey, seed, persisted: true };
}
