import bcrypt from 'bcryptjs';
import { Hospital } from '../models/Hospital.js';
import { PriorityPolicy } from '../models/PriorityPolicy.js';
import { Resource } from '../models/Resource.js';
import { Patient } from '../models/Patient.js';
import { User } from '../models/User.js';
import { ADVISORY_DISCLAIMER, DEFAULT_PRIORITY_CATEGORIES, generateSyntheticPatients } from '../engine/index.js';

export const DEMO_ACCOUNTS = [
  { name: 'Demo Administrator', email: 'admin@medibalance.local', password: 'MediBalance@2026', role: 'admin' },
  { name: 'Demo Analyst', email: 'analyst@medibalance.local', password: 'Analyst@2026', role: 'analyst' },
  { name: 'Demo Viewer', email: 'viewer@medibalance.local', password: 'Viewer@2026', role: 'viewer' },
];

export function buildDemoInventory() {
  const resources = [];
  const add = (item) => resources.push(item);

  for (let i = 1; i <= 12; i++) {
    add({ kind: 'bed', code: `BED-G${String(i).padStart(2, '0')}`, name: `General Bed ${i}`, zone: 'Ward A', status: 'available', bedType: 'general' });
  }
  for (let i = 1; i <= 4; i++) {
    add({ kind: 'bed', code: `BED-I${String(i).padStart(2, '0')}`, name: `ICU Bed ${i}`, zone: 'ICU', status: 'available', bedType: 'icu' });
  }
  for (let i = 1; i <= 2; i++) {
    add({ kind: 'staff', code: `DOC-G${String(i).padStart(2, '0')}`, name: `General Doctor ${i}`, zone: 'Ward A', status: 'available', role: 'doctor', specialties: ['general'], capacitySlots: 2, assignedCount: 0 });
  }
  for (let i = 1; i <= 2; i++) {
    add({ kind: 'staff', code: `DOC-I${String(i).padStart(2, '0')}`, name: `ICU Doctor ${i}`, zone: 'ICU', status: 'available', role: 'doctor', specialties: ['general', 'icu'], capacitySlots: 1, assignedCount: 0 });
  }
  for (let i = 1; i <= 4; i++) {
    add({ kind: 'staff', code: `NUR-G${String(i).padStart(2, '0')}`, name: `Ward Nurse ${i}`, zone: 'Ward A', status: 'available', role: 'nurse', specialties: ['general'], capacitySlots: 2, assignedCount: 0 });
  }
  for (let i = 1; i <= 4; i++) {
    add({ kind: 'staff', code: `NUR-I${String(i).padStart(2, '0')}`, name: `ICU Nurse ${i}`, zone: 'ICU', status: 'available', role: 'nurse', specialties: ['general', 'icu'], capacitySlots: 1, assignedCount: 0 });
  }

  const equipmentSpecs = [
    { prefix: 'VEN', name: 'Ventilator', type: 'ventilator', levels: ['icu'], count: 4 },
    { prefix: 'MON', name: 'Patient Monitor', type: 'monitor', levels: ['general', 'icu'], count: 8 },
    { prefix: 'INF', name: 'Infusion Pump', type: 'infusion_pump', levels: ['general', 'icu'], count: 6 },
    { prefix: 'OXY', name: 'Oxygen Unit', type: 'oxygen', levels: ['general', 'icu'], count: 4 },
    { prefix: 'DIA', name: 'Dialysis Unit', type: 'dialysis', levels: ['icu'], count: 2 },
  ];
  for (const spec of equipmentSpecs) {
    for (let i = 1; i <= spec.count; i++) {
      add({
        kind: 'equipment',
        code: `${spec.prefix}-${String(i).padStart(2, '0')}`,
        name: `${spec.name} ${i}`,
        zone: spec.levels.includes('icu') ? 'ICU' : 'Ward A',
        status: 'available',
        equipmentType: spec.type,
        compatibleCareLevels: [...spec.levels],
      });
    }
  }
  return resources;
}

export async function ensureHospitalAndPolicy() {
  const hospital = await Hospital.findOneAndUpdate(
    { code: 'MEDIBALANCE-DEMO' },
    {
      $setOnInsert: {
        name: 'MediBalance Demonstration Hospital',
        code: 'MEDIBALANCE-DEMO',
        timezone: 'UTC',
        settings: { advisoryDisclaimer: ADVISORY_DISCLAIMER },
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  const policy = await PriorityPolicy.findOneAndUpdate(
    { isActive: true },
    {
      $setOnInsert: {
        name: 'Default Fictional Priority Policy',
        version: 1,
        isActive: true,
        isFictional: true,
        hospitalId: hospital._id,
        categories: DEFAULT_PRIORITY_CATEGORIES,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return { hospital, policy };
}

export async function seedDemoResources() {
  const items = buildDemoInventory();
  for (const item of items) {
    await Resource.findOneAndUpdate(
      { code: item.code },
      { $setOnInsert: item },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  }
  return { seeded: items.length, total: await Resource.countDocuments() };
}

export async function seedDemoPatients({ count = 12, seed = 1 } = {}) {
  const existing = await Patient.countDocuments();
  const generated = generateSyntheticPatients({ count, seed, scenarioKey: 'moderate_surge', startSequence: existing + 1 });
  const inserted = [];
  for (const item of generated) {
    const doc = await Patient.findOneAndUpdate(
      { mrn: item.mrn },
      { $setOnInsert: { ...item, allocationStatus: 'pending' } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    inserted.push(doc);
  }
  return { seeded: inserted.length, total: await Patient.countDocuments() };
}

export async function bootstrapDemoAccounts() {
  const created = [];
  for (const account of DEMO_ACCOUNTS) {
    const email = account.email.toLowerCase();
    let user = await User.findOne({ email }).select('+passwordHash');

    if (!user) {
      const passwordHash = await bcrypt.hash(account.password, 10);
      user = await User.create({
        name: account.name,
        email,
        passwordHash,
        role: account.role,
        isActive: true,
      });
    } else {
      let needsSave = false;
      if (user.name !== account.name) { user.name = account.name; needsSave = true; }
      if (user.role !== account.role) { user.role = account.role; needsSave = true; }
      if (user.isActive !== true) { user.isActive = true; needsSave = true; }

      let passwordMatches = false;
      if (user.passwordHash) {
        try {
          passwordMatches = await bcrypt.compare(account.password, user.passwordHash);
        } catch {
          passwordMatches = false;
        }
      }
      if (!passwordMatches) {
        user.passwordHash = await bcrypt.hash(account.password, 10);
        needsSave = true;
      }

      if (needsSave) await user.save({ validateBeforeSave: false });
    }

    created.push({ email: user.email, role: user.role });
  }
  return created;
}

export async function bootstrapAll() {
  await ensureHospitalAndPolicy();
  await seedDemoResources();
  await seedDemoPatients();
  await bootstrapDemoAccounts();
}
