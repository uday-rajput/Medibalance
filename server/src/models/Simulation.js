import mongoose from 'mongoose';

const simulationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    scenarioKey: { type: String, required: true },
    seed: { type: Number, required: true },
    surgeCount: { type: Number, required: true, min: 1, max: 200 },
    horizonMinutes: { type: Number, required: true, min: 15, max: 1440 },
    status: { type: String, enum: ['completed', 'failed'], default: 'completed' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    inputSummary: { type: mongoose.Schema.Types.Mixed, default: {} },
    patients: { type: [mongoose.Schema.Types.Mixed], default: [] },
    resources: { type: [mongoose.Schema.Types.Mixed], default: [] },
    results: { type: mongoose.Schema.Types.Mixed, default: {} },
    comparison: { type: mongoose.Schema.Types.Mixed, default: {} },
    alerts: { type: [mongoose.Schema.Types.Mixed], default: [] },
    aiExplanation: { type: mongoose.Schema.Types.Mixed, default: null },
    advisory: { type: Boolean, default: true, immutable: true },
    disclaimer: { type: String, required: true },
  },
  { timestamps: true, strict: true },
);

simulationSchema.index({ createdAt: -1 });
simulationSchema.index({ scenarioKey: 1, createdAt: -1 });

export const Simulation = mongoose.model('Simulation', simulationSchema);
