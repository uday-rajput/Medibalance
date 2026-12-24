import { z } from 'zod';
import {
  BED_TYPES,
  CARE_LEVELS,
  EQUIPMENT_TYPES,
  RESOURCE_KINDS,
  STAFF_ROLES,
  STRATEGIES,
} from '../engine/constants.js';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');

export const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
  role: z.enum(['admin', 'analyst', 'viewer']).default('analyst'),
});

export const passwordSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: z.string().min(8).max(128),
});

export const patientSchema = z.object({
  name: z.string().trim().min(2).max(120),
  priority: z.string().min(2).max(40),
  arrivalMinute: z.number().int().min(0).max(1440).default(0),
  requiredCareLevel: z.enum(CARE_LEVELS).default('general'),
  requiredEquipment: z.array(z.enum(EQUIPMENT_TYPES)).max(5).default([]),
  requiresDoctor: z.boolean().default(true),
  requiresNurse: z.boolean().default(true),
  estimatedStayMinutes: z.number().int().min(1).max(1440).default(60),
  notes: z.string().max(500).optional(),
});

export const patientUpdateSchema = patientSchema.partial();

export const syntheticGenerateSchema = z.object({
  count: z.number().int().min(1).max(200).default(20),
  seed: z.number().int().min(0).max(2147483647).default(1),
  scenarioKey: z.string().min(2).max(60).default('moderate_surge'),
  persist: z.boolean().default(true),
});

export const resourceSchema = z
  .object({
    kind: z.enum(RESOURCE_KINDS),
    code: z.string().trim().min(2).max(40),
    name: z.string().trim().min(2).max(120),
    zone: z.string().trim().min(1).max(60).default('Main'),
    status: z.enum(['available', 'occupied', 'maintenance']).default('available'),
    bedType: z.enum(BED_TYPES).optional(),
    role: z.enum(STAFF_ROLES).optional(),
    specialties: z.array(z.enum(CARE_LEVELS)).max(2).optional(),
    capacitySlots: z.number().int().min(1).max(10).optional(),
    equipmentType: z.enum(EQUIPMENT_TYPES).optional(),
    compatibleCareLevels: z.array(z.enum(CARE_LEVELS)).min(1).max(2).optional(),
    notes: z.string().max(300).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.kind === 'bed' && !data.bedType) {
      ctx.addIssue({ code: 'custom', path: ['bedType'], message: 'bedType is required for beds' });
    }
    if (data.kind === 'staff') {
      if (!data.role) ctx.addIssue({ code: 'custom', path: ['role'], message: 'role is required for staff' });
      if (!data.specialties?.length) {
        ctx.addIssue({ code: 'custom', path: ['specialties'], message: 'specialties are required for staff' });
      }
      if (data.capacitySlots === undefined) {
        ctx.addIssue({ code: 'custom', path: ['capacitySlots'], message: 'capacitySlots is required for staff' });
      }
    }
    if (data.kind === 'equipment') {
      if (!data.equipmentType) {
        ctx.addIssue({ code: 'custom', path: ['equipmentType'], message: 'equipmentType is required for equipment' });
      }
      if (!data.compatibleCareLevels?.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['compatibleCareLevels'],
          message: 'compatibleCareLevels are required for equipment',
        });
      }
    }
  });

export const resourceUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  zone: z.string().trim().min(1).max(60).optional(),
  status: z.enum(['available', 'occupied', 'maintenance']).optional(),
  bedType: z.enum(BED_TYPES).optional(),
  role: z.enum(STAFF_ROLES).optional(),
  specialties: z.array(z.enum(CARE_LEVELS)).min(1).max(2).optional(),
  capacitySlots: z.number().int().min(1).max(10).optional(),
  equipmentType: z.enum(EQUIPMENT_TYPES).optional(),
  compatibleCareLevels: z.array(z.enum(CARE_LEVELS)).min(1).max(2).optional(),
  notes: z.string().max(300).optional(),
});

export const simulationSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  scenarioKey: z.enum([
    'moderate_surge', 'severe_surge', 'icu_surge', 'staff_shortage', 'equipment_shortage',
  ]).default('moderate_surge'),
  surgeCount: z.number().int().min(1).max(200).default(30),
  seed: z.number().int().min(0).max(2147483647).default(1),
  horizonMinutes: z.number().int().min(15).max(1440).default(480),
  includeExistingPatients: z.boolean().default(false),
  generateAiExplanation: z.boolean().default(false),
});

export const allocationCreateSchema = z.object({
  patientId: objectId,
  strategy: z.enum(STRATEGIES).default('smart'),
});

export const priorityUpdateSchema = z.object({
  categories: z
    .array(
      z.object({
        code: z.string().trim().min(2).max(40),
        label: z.string().trim().min(2).max(80),
        weight: z.number().int().min(1).max(1000),
        rank: z.number().int().min(1).max(20),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#0f2544'),
        description: z.string().max(240).default('Fictional simulation priority category.'),
      }),
    )
    .min(2)
    .max(8),
});

export const settingsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(40),
  timezone: z.string().trim().min(2).max(60).default('UTC'),
  settings: z.object({
    defaultHorizonMinutes: z.number().int().min(15).max(1440).default(480),
    surgeAlertThresholdPct: z.number().min(1).max(100).default(75),
    icuOccupancyAlertPct: z.number().min(1).max(100).default(85),
    unmetDemandAlertPct: z.number().min(1).max(100).default(15),
    autoPromoteWaitlist: z.boolean().default(true),
    advisoryDisclaimer: z.string().min(10).max(400),
  }),
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(['admin', 'analyst', 'viewer']).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).max(128).optional(),
});

export const aiQuerySchema = z.object({
  simulationId: objectId,
  question: z.string().trim().min(3).max(600),
});

export const aiExplainSchema = z.object({
  simulationId: objectId,
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().max(40).optional(),
  priority: z.string().max(40).optional(),
  kind: z.string().max(40).optional(),
  scenarioKey: z.string().max(60).optional(),
  simulationId: objectId.optional(),
  format: z.enum(['json', 'csv', 'html']).default('json'),
  sort: z.enum(['newest', 'oldest', 'name']).default('newest'),
});

export function formatZodError(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}
