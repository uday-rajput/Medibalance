import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { app, setupTestDb, teardownTestDb, resetDb, loginAs, auth } from './helpers/setup.js';
import { Patient } from '../models/Patient.js';
import { Resource } from '../models/Resource.js';
import { Allocation } from '../models/Allocation.js';
import { WaitlistEntry } from '../models/WaitlistEntry.js';
import { User } from '../models/User.js';
import { bootstrapAll, DEMO_ACCOUNTS } from '../services/seed.service.js';

beforeAll(setupTestDb, 120000);
afterAll(teardownTestDb, 60000);
beforeEach(resetDb);

describe('health & authentication', () => {
  it('reports healthy database and advisory status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.advisory).toBe(true);
  });

  it('authenticates demo users and rejects invalid credentials', async () => {
    const bad = await request(app).post('/api/auth/login').send({ email: 'admin@medibalance.local', password: 'WrongPassword1' });
    expect(bad.status).toBe(401);
    expect(bad.body.success).toBe(false);

    const token = await loginAs('admin');
    const me = await request(app).get('/api/auth/me').set(auth(token));
    expect(me.status).toBe(200);
    expect(me.body.data.role).toBe('admin');

    const tampered = await request(app).get('/api/auth/me').set(auth(`${token}x`));
    expect(tampered.status).toBe(401);
  });

  it('restores demo admin login when bootstrap runs after a password change or disable', async () => {
    const account = DEMO_ACCOUNTS.find((a) => a.role === 'admin');
    const admin = await User.findOne({ email: account.email }).select('+passwordHash');
    admin.isActive = false;
    admin.passwordHash = await bcrypt.hash('ChangedPassword123', 10);
    await admin.save({ validateBeforeSave: false });

    const blocked = await request(app).post('/api/auth/login').send({ email: account.email, password: account.password });
    expect(blocked.status).toBe(401);

    await bootstrapAll();
    const restored = await request(app).post('/api/auth/login').send({ email: account.email, password: account.password });
    expect(restored.status).toBe(200);
    expect(restored.body.data.user.role).toBe('admin');
  });

  it('enforces RBAC and validation', async () => {
    const viewer = await loginAs('viewer');
    const admin = await loginAs('admin');

    const forbidden = await request(app).post('/api/simulations').set(auth(viewer)).send({ surgeCount: 5 });
    expect(forbidden.status).toBe(403);

    const invalid = await request(app).post('/api/auth/register').set(auth(admin)).send({ email: 'not-an-email', password: '123', role: 'admin' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const created = await request(app).post('/api/auth/register').set(auth(admin)).send({
      name: 'New Analyst', email: 'new.analyst@medibalance.local', password: 'StrongPass123', role: 'analyst',
    });
    expect(created.status).toBe(201);
    const duplicate = await request(app).post('/api/auth/register').set(auth(admin)).send({
      name: 'Dup', email: 'new.analyst@medibalance.local', password: 'StrongPass123', role: 'analyst',
    });
    expect(duplicate.status).toBe(409);

    const changed = await request(app).patch('/api/auth/password').set(auth(viewer)).send({
      currentPassword: 'Viewer@2026', newPassword: 'NewViewer@2026',
    });
    expect(changed.status).toBe(200);
    const relogin = await request(app).post('/api/auth/login').send({ email: 'viewer@medibalance.local', password: 'NewViewer@2026' });
    expect(relogin.status).toBe(200);
  });
});

describe('patients & resources', () => {
  it('seeds inventory, reports availability, and validates resource creation', async () => {
    const token = await loginAs('analyst');
    const seeded = await request(app).post('/api/resources/seed').set(auth(token));
    expect(seeded.status).toBe(201);
    expect(seeded.body.data.seeded).toBeGreaterThan(40);

    const availability = await request(app).get('/api/resources/availability').set(auth(token));
    expect(availability.status).toBe(200);
    expect(availability.body.data.summary.beds.icu).toBe(4);
    expect(availability.body.data.summary.staff.total).toBe(12);

    const badBed = await request(app).post('/api/resources').set(auth(token)).send({
      kind: 'bed', code: 'BED-X1', name: 'Broken Bed',
    });
    expect(badBed.status).toBe(400);

    const goodBed = await request(app).post('/api/resources').set(auth(token)).send({
      kind: 'bed', code: 'BED-X1', name: 'Extra General Bed', bedType: 'general', zone: 'Ward B',
    });
    expect(goodBed.status).toBe(201);
    const dup = await request(app).post('/api/resources').set(auth(token)).send({
      kind: 'bed', code: 'BED-X1', name: 'Duplicate', bedType: 'general',
    });
    expect(dup.status).toBe(409);
  });

  it('creates patients and generates reproducible synthetic cohorts', async () => {
    const token = await loginAs('analyst');
    const created = await request(app).post('/api/patients').set(auth(token)).send({
      name: 'Manual Synthetic', priority: 'P2_URGENT', requiredCareLevel: 'icu',
      requiredEquipment: ['ventilator'], estimatedStayMinutes: 90,
    });
    expect(created.status).toBe(201);
    expect(created.body.data.isSynthetic).toBe(true);

    const generated = await request(app).post('/api/patients/synthetic/generate').set(auth(token)).send({
      count: 8, seed: 42, scenarioKey: 'icu_surge',
    });
    expect(generated.status).toBe(201);
    expect(generated.body.data.seeded).toBe(8);
    const list = await request(app).get('/api/patients').set(auth(token));
    expect(list.body.data.total).toBe(21);
  });
});

describe('atomic allocation & waiting list', () => {
  it('prevents double allocation under concurrent claims and promotes on release', async () => {
    const token = await loginAs('analyst');
    // Restrict inventory to exactly one ICU bed, one ICU doctor and nurse.
    await Resource.updateMany({ kind: 'bed' }, { $set: { status: 'maintenance' } });
    await Resource.updateMany({ code: 'BED-I01' }, { $set: { status: 'available' } });
    await Resource.updateMany({ kind: 'staff' }, { $set: { status: 'maintenance', assignedCount: 0 } });
    await Resource.updateMany({ code: { $in: ['DOC-I01', 'NUR-I01'] } }, { $set: { status: 'available', capacitySlots: 1 } });
    await Resource.deleteMany({ kind: 'equipment' });

    await Patient.deleteMany({});
    for (let i = 0; i < 10; i++) {
      await Patient.create({
        mrn: `SYN-CONC-${i}`,
        name: `Concurrent Synthetic ${i}`,
        priority: i === 0 ? 'P4_ROUTINE' : 'P3_STANDARD',
        arrivalMinute: i,
        requiredCareLevel: 'icu',
        requiredEquipment: [],
        estimatedStayMinutes: 60,
      });
    }
    const patients = await Patient.find().sort({ mrn: 1 }).lean();

    const responses = await Promise.all(
      patients.map((p) => request(app).post('/api/allocations').set(auth(token)).send({ patientId: String(p._id), strategy: 'smart' })),
    );
    expect(responses.filter((r) => r.body.data.allocated === true)).toHaveLength(1);
    expect(responses.filter((r) => r.body.data.allocated === false)).toHaveLength(9);
    expect(await Allocation.countDocuments({ status: 'active' })).toBe(1);
    expect(await WaitlistEntry.countDocuments({ status: 'waiting' })).toBe(9);

    const active = await Allocation.findOne({ status: 'active' }).lean();
    expect(active.advisory).toBe(true);
    const released = await request(app).post(`/api/allocations/${active._id}/release`).set(auth(token));
    expect(released.status).toBe(200);
    expect(released.body.data.promotion.allocatedCount).toBe(1);
    expect(await Allocation.countDocuments({ status: 'active' })).toBe(1);
    expect(await WaitlistEntry.countDocuments({ status: 'waiting' })).toBe(8);
  });

  it('returns structured reason codes and supports waiting-list sweep', async () => {
    const token = await loginAs('analyst');
    await Resource.updateMany({ kind: 'bed' }, { $set: { status: 'maintenance' } });
    const patient = await Patient.findOne().lean();
    const result = await request(app).post('/api/allocations').set(auth(token)).send({
      patientId: String(patient._id), strategy: 'fixed',
    });
    expect(result.status).toBe(200);
    expect(result.body.data.allocated).toBe(false);
    expect(result.body.data.reasonCodes.length).toBeGreaterThan(0);

    const waitlist = await request(app).get('/api/allocations/waitlist').set(auth(token));
    expect(waitlist.body.data.total).toBe(1);
    const sweep = await request(app).post('/api/allocations/sweep').set(auth(token));
    expect(sweep.status).toBe(201);
    expect(sweep.body.data.allocatedCount).toBe(0);
  });
});

describe('surge simulations, analytics, notifications & reports', () => {
  it('runs Fixed vs Smart on identical input and exports CSV/HTML/JSON', async () => {
    const token = await loginAs('analyst');
    const scenarios = await request(app).get('/api/simulations/scenarios').set(auth(token));
    expect(scenarios.body.data.items).toHaveLength(5);

    const sim = await request(app).post('/api/simulations').set(auth(token)).send({
      scenarioKey: 'icu_surge', surgeCount: 40, seed: 101, horizonMinutes: 480,
    });
    expect(sim.status).toBe(201);
    const body = sim.body.data;
    expect(body.advisory).toBe(true);
    expect(body.results.fixed.summary.totalPatients).toBe(40);
    expect(body.results.smart.summary.totalPatients).toBe(40);
    expect(body.comparison.avgWaitMinutes).toHaveProperty('delta');
    expect(body.alerts.length).toBeGreaterThan(0);

    for (const path of ['overview', 'utilization', 'waiting-times', 'unmet-demand', 'comparison', 'trend']) {
      const res = await request(app).get(`/api/analytics/${path}`).set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.data.advisory).toBe(true);
    }

    const notifications = await request(app).get('/api/notifications').set(auth(token));
    expect(notifications.body.data.total).toBeGreaterThan(0);
    const readAll = await request(app).patch('/api/notifications/read-all').set(auth(token));
    expect(readAll.status).toBe(200);

    const csv = await request(app).get(`/api/reports/simulation/${body._id}?format=csv`).set(auth(token));
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('not medically validated triage');
    expect(csv.text).toContain('smart');

    const html = await request(app).get(`/api/reports/simulation/${body._id}?format=html`).set(auth(token));
    expect(html.status).toBe(200);
    expect(html.text).toContain('not medically validated triage');

    const json = await request(app).get(`/api/reports/simulation/${body._id}?format=json`).set(auth(token));
    expect(JSON.parse(json.text).results.smart.summary.totalPatients).toBe(40);

    const summary = await request(app).get('/api/reports/summary?format=csv').set(auth(token));
    expect(summary.status).toBe(200);
  });

  it('validates simulation inputs', async () => {
    const token = await loginAs('analyst');
    const res = await request(app).post('/api/simulations').set(auth(token)).send({
      scenarioKey: 'unknown_scenario', surgeCount: 999, horizonMinutes: 5,
    });
    expect(res.status).toBe(400);
  });
});

describe('priority policy & settings', () => {
  it('versions fictional priority policy and requires admin', async () => {
    const analyst = await loginAs('analyst');
    const admin = await loginAs('admin');
    const current = await request(app).get('/api/priority').set(auth(analyst));
    expect(current.body.data.isFictional).toBe(true);
    const policyId = current.body.data.active._id;

    const forbidden = await request(app).put(`/api/priority/${policyId}`).set(auth(analyst)).send({
      categories: current.body.data.active.categories,
    });
    expect(forbidden.status).toBe(403);

    const categories = current.body.data.active.categories.map((c) => ({ ...c, weight: c.weight + 5 }));
    const updated = await request(app).put(`/api/priority/${policyId}`).set(auth(admin)).send({ categories });
    expect(updated.status).toBe(200);
    expect(updated.body.data.version).toBe(2);

    const settings = await request(app).get('/api/settings').set(auth(admin));
    expect(settings.status).toBe(200);
    const saved = await request(app).put('/api/settings/hospital').set(auth(admin)).send({
      name: 'Test Hospital', code: 'TEST-HOSP', timezone: 'UTC',
      settings: { ...settings.body.data.settings, icuOccupancyAlertPct: 90 },
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data.settings.icuOccupancyAlertPct).toBe(90);
  });
});

describe('AI advisory failure handling', () => {
  it('continues with deterministic fallback when Gemini fails', async () => {
    const token = await loginAs('analyst');
    const sim = await request(app).post('/api/simulations').set(auth(token)).send({
      scenarioKey: 'moderate_surge', surgeCount: 10, seed: 3,
    });
    const simulationId = sim.body.data._id;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('NETWORK_DOWN'));
    try {
      const explain = await request(app).post('/api/ai/explain-simulation').set(auth(token)).send({ simulationId });
      expect(explain.status).toBe(200);
      expect(explain.body.data.source).toBe('fallback');
      expect(explain.body.data.advisory).toBe(true);
      expect(explain.body.data.summary.length).toBeGreaterThan(10);

      const query = await request(app).post('/api/ai/query').set(auth(token)).send({
        simulationId, question: 'What is the waiting time?',
      });
      expect(query.status).toBe(200);
      expect(query.body.data.source).toBe('fallback');
      expect(query.body.data.answer).toContain('Average waiting time');

      const status = await request(app).get('/api/ai/status').set(auth(token));
      expect(status.body.data.advisory).toBe(true);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
