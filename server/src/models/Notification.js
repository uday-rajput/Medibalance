import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['bottleneck', 'simulation_complete', 'allocation', 'system'],
      default: 'system',
    },
    severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'info' },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 600 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true, strict: true },
);

notificationSchema.index({ isRead: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
