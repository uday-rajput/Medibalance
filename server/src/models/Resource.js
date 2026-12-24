import mongoose from 'mongoose';
import { BED_TYPES, CARE_LEVELS, EQUIPMENT_TYPES, RESOURCE_KINDS, STAFF_ROLES } from '../engine/constants.js';

const resourceSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: RESOURCE_KINDS, required: true },
    code: { type: String, required: true, unique: true, trim: true, maxlength: 40 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    zone: { type: String, default: 'Main', maxlength: 60 },
    status: {
      type: String,
      enum: ['available', 'occupied', 'maintenance'],
      default: 'available',
    },
    bedType: { type: String, enum: BED_TYPES, default: null },
    role: { type: String, enum: STAFF_ROLES, default: null },
    specialties: { type: [{ type: String, enum: CARE_LEVELS }], default: [] },
    capacitySlots: { type: Number, min: 1, max: 10, default: 1 },
    assignedCount: { type: Number, min: 0, default: 0 },
    equipmentType: { type: String, enum: EQUIPMENT_TYPES, default: null },
    compatibleCareLevels: { type: [{ type: String, enum: CARE_LEVELS }], default: [] },
    notes: { type: String, maxlength: 300, default: '' },
  },
  { timestamps: true, strict: true },
);

resourceSchema.pre('validate', function validateKindFields() {
  if (this.kind === 'bed' && !this.bedType) this.invalidate('bedType', 'bedType is required for beds');
  if (this.kind === 'staff' && (!this.role || !this.specialties?.length)) {
    this.invalidate('specialties', 'role and specialties are required for staff');
  }
  if (this.kind === 'equipment' && (!this.equipmentType || !this.compatibleCareLevels?.length)) {
    this.invalidate('equipmentType', 'equipmentType and compatibleCareLevels are required for equipment');
  }
  if (this.assignedCount > this.capacitySlots) {
    this.invalidate('assignedCount', 'assignedCount cannot exceed capacitySlots');
  }
});

resourceSchema.index({ kind: 1, status: 1 });
resourceSchema.index({ kind: 1, bedType: 1 });
resourceSchema.index({ kind: 1, role: 1 });
resourceSchema.index({ kind: 1, equipmentType: 1 });

export const Resource = mongoose.model('Resource', resourceSchema);
