import mongoose from 'mongoose';
import { DEFAULT_PRIORITY_CATEGORIES } from '../engine/constants.js';

const categorySchema = new mongoose.Schema(
  {
    code: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    weight: { type: Number, required: true, min: 1, max: 1000 },
    rank: { type: Number, required: true, min: 1, max: 20 },
    color: { type: String, default: '#0f2544' },
    description: { type: String, default: 'Fictional simulation priority category.' },
  },
  { _id: false },
);

const priorityPolicySchema = new mongoose.Schema(
  {
    hospitalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', default: null },
    name: { type: String, required: true, default: 'Default Fictional Priority Policy' },
    version: { type: Number, required: true, default: 1 },
    isActive: { type: Boolean, default: true },
    isFictional: { type: Boolean, default: true, immutable: true },
    categories: { type: [categorySchema], required: true, default: DEFAULT_PRIORITY_CATEGORIES },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, strict: true },
);

priorityPolicySchema.index({ isActive: 1, version: -1 });

export const PriorityPolicy = mongoose.model('PriorityPolicy', priorityPolicySchema);
