import mongoose from 'mongoose';
import { CARE_LEVELS, EQUIPMENT_TYPES } from '../engine/constants.js';

const patientSchema = new mongoose.Schema(
  {
    mrn: { type: String, required: true, unique: true, trim: true, maxlength: 40 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    age: { type: Number, min: 0, max: 130, default: null },
    priority: { type: String, required: true, trim: true, maxlength: 40 },
    arrivalMinute: { type: Number, required: true, min: 0, max: 1440, default: 0 },
    requiredCareLevel: { type: String, enum: CARE_LEVELS, required: true, default: 'general' },
    requiredEquipment: { type: [{ type: String, enum: EQUIPMENT_TYPES }], default: [] },
    requiresDoctor: { type: Boolean, default: true },
    requiresNurse: { type: Boolean, default: true },
    estimatedStayMinutes: { type: Number, required: true, min: 1, max: 1440, default: 60 },
    isSynthetic: { type: Boolean, default: true, immutable: true },
    allocationStatus: {
      type: String,
      enum: ['pending', 'waiting', 'allocated', 'discharged'],
      default: 'pending',
    },
    currentAllocationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Allocation', default: null },
    notes: { type: String, maxlength: 500, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, strict: true },
);

patientSchema.index({ priority: 1, arrivalMinute: 1 });
patientSchema.index({ allocationStatus: 1 });
patientSchema.index({ isSynthetic: 1 });

export const Patient = mongoose.model('Patient', patientSchema);
