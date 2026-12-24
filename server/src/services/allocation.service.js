import mongoose from 'mongoose';
import { Allocation } from '../models/Allocation.js';
import { Patient } from '../models/Patient.js';
import { Resource } from '../models/Resource.js';
import { WaitlistEntry } from '../models/WaitlistEntry.js';
import { Hospital } from '../models/Hospital.js';
import { pickResources, normalizeResource, getPriorityRankMap } from '../engine/index.js';
import { ApiError } from '../utils/api-error.js';
import { recordAudit } from './audit.service.js';
import { createNotification } from './notification.service.js';

async function supportsTransactions() {
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    return Boolean(hello.setName);
  } catch {
    return false;
  }
}

export async function withOptionalTransaction(fn) {
  if (!(await supportsTransactions())) return fn(null);
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => fn(session));
  } catch (error) {
    if (/Transaction numbers are only allowed/i.test(error?.message ?? '')) return fn(null);
    throw error;
  } finally {
    await session.endSession();
  }
}

async function claimResource(resource, session) {
  if (resource.kind === 'staff') {
    return Resource.findOneAndUpdate(
      {
        _id: resource._id ?? resource.id,
        kind: 'staff',
        status: 'available',
        $expr: { $lt: ['$assignedCount', '$capacitySlots'] },
      },
      { $inc: { assignedCount: 1 } },
      { new: true, session },
    );
  }
  return Resource.findOneAndUpdate(
    { _id: resource._id ?? resource.id, status: 'available' },
    { $set: { status: 'occupied' } },
    { new: true, session },
  );
}

async function releaseResource(resource, session) {
  if (resource.kind === 'staff') {
    return Resource.findOneAndUpdate(
      { _id: resource._id ?? resource.id, assignedCount: { $gt: 0 } },
      { $inc: { assignedCount: -1 } },
      { new: true, session },
    );
  }
  return Resource.findOneAndUpdate(
    { _id: resource._id ?? resource.id, status: 'occupied' },
    { $set: { status: 'available' } },
    { new: true, session },
  );
}

async function releaseClaimed(claimed, session) {
  for (let i = claimed.length - 1; i >= 0; i--) {
    try {
      await releaseResource(claimed[i], session);
    } catch {
      // Best-effort compensating rollback; transaction aborts if active.
    }
  }
}

async function enqueueWaitlist(patient, result, reasonCodes = null) {
  const codes = reasonCodes ?? result.reasonCodes ?? ['RESOURCE_NOT_FREE'];
  await Patient.findByIdAndUpdate(patient._id, { $set: { allocationStatus: 'waiting' } });
  return WaitlistEntry.findOneAndUpdate(
    { patientId: patient._id, status: 'waiting' },
    {
      $set: {
        priority: patient.priority,
        requiredCareLevel: patient.requiredCareLevel,
        reasonCodes: codes,
        details: result.details ?? [],
        enqueuedAtMinute: patient.arrivalMinute ?? 0,
        status: 'waiting',
      },
    },
    { upsert: true, new: true },
  );
}

export async function allocatePatient({ patientId, strategy = 'smart', actor = null }) {
  const patient = await Patient.findById(patientId);
  if (!patient) throw ApiError.notFound('Patient not found.');
  if (patient.allocationStatus === 'allocated') {
    throw ApiError.conflict('Patient already has an active advisory allocation.');
  }

  const rawResources = await Resource.find().lean();
  const normalized = rawResources.map((r) => ({
    ...normalizeResource(r),
    _id: r._id,
  }));
  const selection = pickResources(patient, normalized, {
    mode: strategy === 'fixed' ? 'fixed' : 'smart',
  });

  if (!selection.ok) {
    const entry = await enqueueWaitlist(patient, selection);
    return {
      allocated: false,
      patientId: String(patient._id),
      reasonCodes: selection.reasonCodes,
      details: selection.details,
      waitlistEntryId: String(entry._id),
      advisory: true,
    };
  }

  const bundle = selection.bundle;
  const allResources = [bundle.bed, ...bundle.staff, ...bundle.equipment];

  try {
    const allocation = await withOptionalTransaction(async (session) => {
      const claimed = [];
      try {
        for (const resource of allResources) {
          const doc = await claimResource(resource, session);
          if (!doc) throw new Error('CONCURRENT_CLAIM_FAILED');
          claimed.push(resource);
        }

        const created = await Allocation.create(
          [
            {
              patientId: patient._id,
              bedId: bundle.bed.id,
              staffIds: bundle.staff.map((s) => s.id),
              equipmentIds: bundle.equipment.map((e) => e.id),
              strategy,
              allocatedAtMinute: patient.arrivalMinute ?? 0,
              expectedReleaseMinute:
                (patient.arrivalMinute ?? 0) + (patient.estimatedStayMinutes ?? 60),
              status: 'active',
              advisory: true,
              createdBy: actor?._id ?? null,
            },
          ],
          { session },
        );
        const allocationDoc = created[0];
        await Patient.findByIdAndUpdate(
          patient._id,
          { $set: { allocationStatus: 'allocated', currentAllocationId: allocationDoc._id } },
          { session },
        );
        await WaitlistEntry.updateMany(
          { patientId: patient._id, status: 'waiting' },
          {
            $set: {
              status: 'allocated',
              resolvedAt: new Date(),
              resolvedAllocationId: allocationDoc._id,
            },
          },
          { session },
        );
        return allocationDoc;
      } catch (error) {
        await releaseClaimed(claimed, session);
        throw error;
      }
    });

    await recordAudit(
      { user: actor, ip: null },
      'ALLOCATION_CREATE',
      'Allocation',
      allocation._id,
      { patientId: String(patient._id), strategy, advisory: true },
    );

    return {
      allocated: true,
      patientId: String(patient._id),
      allocation,
      advisory: true,
    };
  } catch (error) {
    if (error?.message !== 'CONCURRENT_CLAIM_FAILED' && error?.code !== 11000) throw error;
    const fresh = await Resource.find().lean();
    const freshNormalized = fresh.map((r) => ({ ...normalizeResource(r), _id: r._id }));
    const retry = pickResources(patient, freshNormalized, { mode: strategy });
    const entry = await enqueueWaitlist(patient, retry, ['RESOURCE_NOT_FREE']);
    await createNotification({
      type: 'allocation',
      severity: 'warning',
      title: 'Advisory allocation deferred',
      message: `${patient.name} could not be reserved due to a concurrent claim and was added to the waiting list.`,
      metadata: { patientId: String(patient._id) },
    });
    return {
      allocated: false,
      patientId: String(patient._id),
      reasonCodes: retry.ok ? ['RESOURCE_NOT_FREE'] : retry.reasonCodes,
      details: retry.ok ? ['Resource claimed concurrently'] : retry.details,
      waitlistEntryId: String(entry._id),
      advisory: true,
    };
  }
}

export async function releaseAllocation(allocationId, actor = null) {
  const allocation = await Allocation.findById(allocationId);
  if (!allocation || allocation.status !== 'active') {
    throw ApiError.notFound('Active allocation not found.');
  }

  await withOptionalTransaction(async (session) => {
    const items = await Resource.find({
      _id: { $in: [allocation.bedId, ...allocation.staffIds, ...allocation.equipmentIds] },
    }).session(session);
    for (const item of items) {
      await releaseResource(item, session);
    }
    allocation.status = 'released';
    allocation.releasedAt = new Date();
    await allocation.save({ session });
    await Patient.findByIdAndUpdate(
      allocation.patientId,
      { $set: { allocationStatus: 'discharged', currentAllocationId: null } },
      { session },
    );
  });

  await recordAudit({ user: actor, ip: null }, 'ALLOCATION_RELEASE', 'Allocation', allocationId);

  const hospital = await Hospital.findOne({ code: 'MEDIBALANCE-DEMO' }).lean();
  let promotion = null;
  if (hospital?.settings?.autoPromoteWaitlist !== false) {
    promotion = await sweepWaitlist({ strategy: 'smart', limit: 1, actor });
  }

  return { released: true, allocationId: String(allocation._id), promotion, advisory: true };
}

export async function listAllocations({ status } = {}) {
  const filter = status ? { status } : {};
  const items = await Allocation.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  return { items, total: items.length };
}

export async function getWaitlist({ policy } = {}) {
  const entries = await WaitlistEntry.find({ status: 'waiting' }).sort({ createdAt: 1 }).lean();
  const rankMap = getPriorityRankMap(policy);
  entries.sort(
    (a, b) =>
      (rankMap.get(a.priority)?.order ?? 99) - (rankMap.get(b.priority)?.order ?? 99) ||
      Number(a.enqueuedAtMinute ?? 0) - Number(b.enqueuedAtMinute ?? 0) ||
      String(a._id).localeCompare(String(b._id)),
  );
  return { items: entries, total: entries.length };
}

export async function sweepWaitlist({ strategy = 'smart', limit = 10, actor = null } = {}) {
  const { active } = await import('./priority.service.js').then((m) => m.getActivePolicy());
  const { items } = await getWaitlist({ policy: active });
  const attempts = [];
  for (const entry of items.slice(0, Math.min(limit, 25))) {
    const result = await allocatePatient({ patientId: entry.patientId, strategy, actor });
    attempts.push({ patientId: String(entry.patientId), ...result });
    if (result.allocated && attempts.filter((a) => a.allocated).length >= limit) break;
  }
  return {
    attempts,
    allocatedCount: attempts.filter((a) => a.allocated).length,
    advisory: true,
  };
}

export async function removeWaitlistEntry(id, actor = null) {
  const entry = await WaitlistEntry.findOne({ _id: id, status: 'waiting' });
  if (!entry) throw ApiError.notFound('Waiting-list entry not found.');
  entry.status = 'removed';
  entry.resolvedAt = new Date();
  await entry.save();
  await Patient.findByIdAndUpdate(entry.patientId, { $set: { allocationStatus: 'pending' } });
  await recordAudit({ user: actor, ip: null }, 'WAITLIST_REMOVE', 'WaitlistEntry', id);
  return { removed: true, id };
}
