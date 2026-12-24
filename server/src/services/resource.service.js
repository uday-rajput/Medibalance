import { Resource } from '../models/Resource.js';
import { seedDemoResources } from './seed.service.js';
import { ApiError } from '../utils/api-error.js';
import { EQUIPMENT_TYPES, STAFF_ROLES } from '../engine/constants.js';

export async function listResources(query = {}) {
  const filter = {};
  if (query.kind) filter.kind = query.kind;
  if (query.status) filter.status = query.status;
  if (query.bedType) filter.bedType = query.bedType;
  if (query.role) filter.role = query.role;
  if (query.equipmentType) filter.equipmentType = query.equipmentType;
  const items = await Resource.find(filter).sort({ kind: 1, code: 1 }).lean();
  return { items, total: items.length };
}

export async function getResource(id) {
  const item = await Resource.findById(id).lean();
  if (!item) throw ApiError.notFound('Resource not found.');
  return item;
}

export async function createResource(data) {
  try {
    return await Resource.create(data);
  } catch (error) {
    if (error.code === 11000) throw ApiError.conflict('Resource code must be unique.');
    throw error;
  }
}

export async function updateResource(id, data) {
  const existing = await Resource.findById(id);
  if (!existing) throw ApiError.notFound('Resource not found.');
  if (existing.status === 'occupied' && data.status === 'maintenance') {
    throw ApiError.conflict('Release active allocations before setting this resource to maintenance.');
  }
  if (data.assignedCount !== undefined) {
    throw ApiError.badRequest('assignedCount is managed by the allocation engine.');
  }
  const nextSlots = data.capacitySlots ?? existing.capacitySlots;
  if (nextSlots < existing.assignedCount) {
    throw ApiError.conflict('capacitySlots cannot be lower than current assignedCount.');
  }
  const updated = await Resource.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true });
  return updated;
}

export async function deleteResource(id) {
  const existing = await Resource.findById(id);
  if (!existing) throw ApiError.notFound('Resource not found.');
  if (existing.status === 'occupied' || existing.assignedCount > 0) {
    throw ApiError.conflict('Cannot delete a resource with active allocations.');
  }
  await Resource.findByIdAndDelete(id);
  return { deleted: true, id };
}

export async function getResourceAvailability() {
  const resources = await Resource.find().lean();
  const summary = {
    beds: { total: 0, available: 0, occupied: 0, maintenance: 0, general: 0, icu: 0 },
    staff: { total: 0, available: 0, atCapacity: 0, maintenance: 0, doctors: 0, nurses: 0, totalSlots: 0, assignedSlots: 0 },
    equipment: { total: 0, available: 0, occupied: 0, maintenance: 0, byType: {} },
  };

  for (const r of resources) {
    if (r.kind === 'bed') {
      summary.beds.total++;
      summary.beds[r.status] = (summary.beds[r.status] ?? 0) + 1;
      if (r.bedType === 'general' || r.bedType === 'icu') summary.beds[r.bedType]++;
    } else if (r.kind === 'staff') {
      summary.staff.total++;
      summary.staff.totalSlots += r.capacitySlots;
      summary.staff.assignedSlots += r.assignedCount;
      if (r.status === 'maintenance') summary.staff.maintenance++;
      else if (r.assignedCount >= r.capacitySlots) summary.staff.atCapacity++;
      else summary.staff.available++;
      if (r.role === 'doctor') summary.staff.doctors++;
      if (r.role === 'nurse') summary.staff.nurses++;
    } else if (r.kind === 'equipment') {
      summary.equipment.total++;
      summary.equipment[r.status] = (summary.equipment[r.status] ?? 0) + 1;
      const type = r.equipmentType ?? 'other';
      if (!summary.equipment.byType[type]) {
        summary.equipment.byType[type] = { total: 0, available: 0, maintenance: 0 };
      }
      summary.equipment.byType[type].total++;
      if (r.status === 'available') summary.equipment.byType[type].available++;
      if (r.status === 'maintenance') summary.equipment.byType[type].maintenance++;
    }
  }
  return { summary, equipmentTypes: EQUIPMENT_TYPES, staffRoles: STAFF_ROLES };
}

export async function seedInventory() {
  return seedDemoResources();
}
