import { PriorityPolicy } from '../models/PriorityPolicy.js';
import { ApiError } from '../utils/api-error.js';
import { ADVISORY_DISCLAIMER } from '../engine/constants.js';

export async function getActivePolicy() {
  let policy = await PriorityPolicy.findOne({ isActive: true }).sort({ version: -1 }).lean();
  if (!policy) {
    const { ensureHospitalAndPolicy } = await import('./seed.service.js');
    ({ policy } = await ensureHospitalAndPolicy());
    policy = policy.toObject ? policy.toObject() : policy;
  }
  const history = await PriorityPolicy.find().sort({ version: -1 }).limit(10).lean();
  return {
    active: policy,
    history,
    isFictional: true,
    advisory: true,
    disclaimer: ADVISORY_DISCLAIMER,
  };
}

export async function updateActivePolicy(policyId, { categories }, actorId) {
  const current = await PriorityPolicy.findById(policyId);
  if (!current) throw ApiError.notFound('Priority policy not found.');
  if (!current.isActive) throw ApiError.conflict('Only the active policy version can be edited.');

  const latest = await PriorityPolicy.findOne().sort({ version: -1 }).lean();
  const nextVersion = (latest?.version ?? 0) + 1;
  current.isActive = false;
  await current.save();

  const created = await PriorityPolicy.create({
    hospitalId: current.hospitalId,
    name: current.name,
    version: nextVersion,
    isActive: true,
    isFictional: true,
    categories,
    updatedBy: actorId,
  });
  return created;
}

export async function activatePolicy(policyId) {
  const target = await PriorityPolicy.findById(policyId);
  if (!target) throw ApiError.notFound('Priority policy not found.');
  await PriorityPolicy.updateMany({ isActive: true }, { isActive: false });
  target.isActive = true;
  await target.save();
  return target;
}
