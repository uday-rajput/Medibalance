import mongoose from 'mongoose';
import { ADVISORY_DISCLAIMER } from '../engine/constants.js';

const hospitalSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 40 },
    timezone: { type: String, default: 'UTC', maxlength: 60 },
    settings: {
      defaultHorizonMinutes: { type: Number, min: 15, max: 1440, default: 480 },
      surgeAlertThresholdPct: { type: Number, min: 1, max: 100, default: 75 },
      icuOccupancyAlertPct: { type: Number, min: 1, max: 100, default: 85 },
      unmetDemandAlertPct: { type: Number, min: 1, max: 100, default: 15 },
      autoPromoteWaitlist: { type: Boolean, default: true },
      advisoryDisclaimer: { type: String, default: ADVISORY_DISCLAIMER, maxlength: 400 },
    },
  },
  { timestamps: true, strict: true },
);

export const Hospital = mongoose.model('Hospital', hospitalSchema);
