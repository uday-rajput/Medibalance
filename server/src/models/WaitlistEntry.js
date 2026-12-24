import mongoose from 'mongoose';

const waitlistEntrySchema = new mongoose.Schema(
  {
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    priority: { type: String, required: true },
    requiredCareLevel: { type: String, enum: ['general', 'icu'], default: 'general' },
    reasonCodes: { type: [String], default: [] },
    details: { type: [String], default: [] },
    enqueuedAtMinute: { type: Number, default: 0 },
    status: { type: String, enum: ['waiting', 'allocated', 'removed'], default: 'waiting' },
    resolvedAt: { type: Date, default: null },
    resolvedAllocationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Allocation', default: null },
  },
  { timestamps: true, strict: true },
);

waitlistEntrySchema.index({ status: 1, priority: 1, enqueuedAtMinute: 1 });
waitlistEntrySchema.index({ patientId: 1, status: 1 });

export const WaitlistEntry = mongoose.model('WaitlistEntry', waitlistEntrySchema);
