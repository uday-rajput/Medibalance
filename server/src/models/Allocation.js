import mongoose from 'mongoose';

const allocationSchema = new mongoose.Schema(
  {
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    bedId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resource', required: true },
    staffIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Resource' }], default: [] },
    equipmentIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Resource' }], default: [] },
    strategy: { type: String, enum: ['fixed', 'smart'], default: 'smart' },
    allocatedAtMinute: { type: Number, default: 0 },
    expectedReleaseMinute: { type: Number, default: 60 },
    releasedAt: { type: Date, default: null },
    status: { type: String, enum: ['active', 'released'], default: 'active' },
    reasonCodes: { type: [String], default: [] },
    advisory: { type: Boolean, default: true, immutable: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, strict: true },
);

allocationSchema.index({ status: 1, patientId: 1 });
allocationSchema.index({ status: 1, bedId: 1 });

export const Allocation = mongoose.model('Allocation', allocationSchema);
