# MediBalance — Product Requirements Document

**Document ID:** MB-PRD-001  
**Version:** 1.0.0  
**Status:** Authoritative Source of Truth  
**Problem Statement:** PS-19  
**Advisory Notice:** All priorities are predefined **fictional** categories. All simulation outputs and AI explanations are **advisory** and are not medically validated triage or clinical decision support.

---

## 1. Product Vision

MediBalance is a dedicated, deterministic hospital resource allocation and surge simulation platform. It empowers hospital operations analysts to explore how beds (general and ICU), doctors, nurses, and equipment behave when a synthetic wave of patients arrives, and to compare a **Fixed** baseline allocation rule against a **Smart** compatibility-aware rule on waiting time, resource utilisation, and unmet demand.

The product is a transparent decision-support laboratory, not a clinical system: reproducible seeds, immutable snapshots, visible reason codes, explicit advisory disclaimers, and no autonomous clinical judgments.

---

## 2. Problem Statement

**PS-19 — Healthcare & Assistive Technology (Medium, Software):** Hospital beds, staff and equipment may be limited during demand surges. Build a resource allocation simulator based on predefined fictional patient priorities and resource compatibility. Keep results advisory. Demonstrate introducing a surge in synthetic cases and comparing waiting time, resource utilisation, unmet demand, and fixed allocation.

---

## 3. Problem Analysis

During surges, scarcity is multidimensional:
- **Beds:** ICU beds are a hard constraint for ICU-level synthetic cases; general beds can run out independently.
- **Staff:** doctors and nurses carry specialty limits and concurrent patient capacities; headcount alone hides real bottlenecks.
- **Equipment:** ventilators, monitors, infusion pumps, oxygen, and dialysis units are required in combinations; one missing type blocks an entire allocation.
- **Timing:** arrivals and lengths of stay interact; a resource freed at minute 120 changes waiting times for everyone behind it.
- **Policy trade-offs:** FIFO first-fit is simple but can allocate scarce ICU beds to general cases early and ignore urgent synthetic priorities; compatibility-aware priority allocation can reduce unmet demand and waiting time while preserving scarce capacity.

Without a simulator, trade-offs are discovered during a real surge. MediBalance makes them observable, measurable, and reproducible with synthetic data only.

---

## 4. Target Audience

| Audience | Need |
|----------|------|
| Hospital operations analysts | Run surge scenarios and compare allocation strategies with defensible metrics |
| Hospital administrators | Understand capacity bottlenecks and justify staffing/equipment investments |
| Simulation / healthcare informatics students | Demonstrate PS-19 concepts with transparent deterministic algorithms |
| Technical evaluators | Inspect API contracts, engine determinism, security, and tests |

---

## 5. User Personas

1. **Priya — Operations Analyst (`analyst`):** Configures a 40-patient ICU surge, runs Fixed vs Smart, inspects waiting-time histograms and unmet-demand reasons, asks the AI advisor to summarise bottlenecks.
2. **Dr. Marcus — Hospital Administrator (`admin`):** Maintains inventory and threshold settings, manages users, reviews generated reports and notifications, approves scenario presets for training drills.
3. **Sam — Reviewer (`viewer`):** Reads dashboards, historic simulations, analytics, and exported reports; cannot mutate state.

---

## 6. User Roles

| Role | Permissions |
|------|-------------|
| `admin` | Full access: users, settings, priority policy, inventory CRUD, synthetic patients, allocations, simulations, AI, reports, notifications |
| `analyst` | Read all; create synthetic patients; seed/inventory mutations; run allocations and simulations; AI; reports; notifications mark-read |
| `viewer` | Read-only: dashboards, patients, resources, allocations, simulations, analytics, AI queries, reports, notifications |

Enforced server-side via `authenticate` + `authorize(...roles)` and client-side via route guards and conditional controls.

---

## 7. Product Objectives

| ID | Objective | Success Measure |
|----|-----------|-----------------|
| PO-1 | Deterministic surge simulation | Same seed + scenario + snapshot → byte-identical metrics |
| PO-2 | Like-for-like Fixed vs Smart comparison | Both strategies run on identical embedded snapshots |
| PO-3 | Transparent waiting time, utilisation, unmet demand | All three metric families visible in dashboard, analytics, reports |
| PO-4 | Compatibility and concurrency correctness | Zero incompatible or double-assigned resources in tests |
| PO-5 | Advisory AI that never breaks the app | Core flows pass with Gemini disabled or failing |
| PO-6 | Complete, demonstrable MERN platform | All sidebar modules functional end to end |

---

## 8. Functional Requirements

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-01 | JWT authentication, role-based authorisation, user management | Must |
| FR-02 | Hospital dashboard with live aggregate metrics and alerts | Must |
| FR-03 | Patient CRUD and seeded synthetic cohort generation | Must |
| FR-04 | Fictional priority policy viewing and admin editing | Must |
| FR-05 | Bed, ICU, doctor, nurse, equipment CRUD and availability monitoring | Must |
| FR-06 | Resource compatibility engine | Must |
| FR-07 | Fixed allocation algorithm | Must |
| FR-08 | Smart allocation algorithm | Must |
| FR-09 | Atomic runtime resource reservation and release | Must |
| FR-10 | Waiting-list management and auto-promotion | Must |
| FR-11 | Configurable surge simulation with multiple scenarios | Must |
| FR-12 | Fixed vs Smart comparison | Must |
| FR-13 | Waiting-time, bed/staff/equipment utilisation, unmet-demand analytics | Must |
| FR-14 | Gemini AI simulation analyst and advisory assistant with fallback | Must |
| FR-15 | Bottleneck alerts and notifications | Must |
| FR-16 | Simulation history and report export (CSV/HTML/JSON) | Must |
| FR-17 | Hospital settings and configuration | Must |
| FR-18 | Audit logging and health/status endpoints | Should |

---

## 9. Non-Functional Requirements

| Category | Requirement |
|----------|-------------|
| Determinism | No randomness in allocation decisions; seeded PRNG only for cohort generation |
| Performance | Simulation of up to 200 synthetic patients × 1440 minutes completes < 2 s |
| Security | Bcrypt password hashing, JWT, RBAC, Zod validation, rate limiting, Helmet, CORS, no PHI |
| Availability | Full core functionality when Gemini unavailable; dev-only local Mongo fallback |
| Usability | Responsive layouts, clear advisory banners, loading/error/empty/success states |
| Maintainability | Pure engine decoupled from Express/Mongoose/Gemini; modular services |
| Reproducibility | Immutable snapshots embedded in every saved simulation |
| Testability | ≥ 90% engine branch coverage target; automated unit, integration, component, E2E suites |
| Auditability | Structured logs with secret redaction; persistent audit log collection |

---

## 10. Complete Feature Specifications

### 10.1 Authentication & Authorisation
- **Description:** Email/password login issuing a signed JWT, protected routes, role checks, and password change.
- **Purpose:** Prevent unauthorised data mutation and protect configuration.
- **User interaction:** Login form; session persists across reload; logout clears token; role badge in top bar.
- **Inputs:** `email`, `password`; registration (`name`, `email`, `password`, `role`) admin-only.
- **Processing logic:** bcrypt compare → JWT sign (`8h`) → `authenticate` middleware on protected routes → `authorize` role check.
- **Expected output:** `{ token, user: { id, name, email, role } }`; `401` on invalid credentials; `403` on insufficient role.
- **API:** `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`, `PATCH /api/auth/password`.
- **Validation:** valid email, password ≥ 8 chars, role enum.
- **Acceptance criteria:** Invalid login returns 401; viewer cannot POST to `/api/simulations` or `/api/resources`; token tampering returns 401; inactive user cannot log in.

### 10.2 Hospital Dashboard (Overview)
- **Description:** Single-glance operational snapshot of synthetic patients, bed/ICU/staff/equipment availability, utilisation, waiting list, unmet demand, recent simulations, and bottleneck alerts.
- **Purpose:** Provide immediate situational awareness for the demonstration.
- **User interaction:** Load on login; refresh button; cards link to relevant pages.
- **Inputs:** None (reads latest simulation + live inventory).
- **Processing logic:** Aggregate `patients`, `resources`, `waitlistentries`, `simulations`; derive availability counts and latest simulation KPIs; compute bottleneck alerts from configured thresholds.
- **Expected output:** KPI cards + utilisation chart + alert list + recent simulation table + advisory banner.
- **API:** `GET /api/dashboard`.
- **Validation:** All counts non-negative; graceful zeros when DB empty.
- **Acceptance criteria:** Displays all required metrics; empty state renders with zero values and a "Seed demo data" call-to-action; no UI crash on empty DB.

### 10.3 Patient Management
- **Description:** Create, inspect, edit, delete synthetic patients; generate deterministic synthetic cohorts.
- **Purpose:** Build controlled fictional cohorts for allocation and surge demos.
- **User interaction:** Patients table with filters (priority, care level, status), create/edit modal, "Generate Synthetic Cohort" button with count and seed.
- **Inputs:** `name`, `priority`, `arrivalMinute`, `requiredCareLevel`, `requiredEquipment[]`, `requiresDoctor`, `requiresNurse`, `estimatedStayMinutes`; generator `count`, `seed`.
- **Processing logic:** Seeded `mulberry32` PRNG chooses fictional name, priority, care level, equipment, arrival, stay; all records flagged `isSynthetic: true` with `SYN-` MRN.
- **Expected output:** Persisted patient list and generation summary.
- **API:** `GET/POST /api/patients`, `GET/PATCH/DELETE /api/patients/:id`, `POST /api/patients/synthetic/generate`.
- **Validation:** priority enum; arrival ≥ 0; stay ≥ 1; equipment enum; count 1–200; integer seed.
- **Acceptance criteria:** Same seed produces identical cohort; generated patients cannot be mistaken for real PHI; allocated patients cannot be deleted.

### 10.4 Patient Priority Configuration
- **Description:** View and edit the predefined **fictional** priority categories and their ordering weights.
- **Purpose:** Demonstrate how priority policy affects Smart allocation while clearly disclaiming non-clinical status.
- **User interaction:** Priority table with weight/rank/color; admin edit modal; permanent fictional-priority banner.
- **Inputs:** `code`, `label`, `weight` (1–1000), `rank`, `color`, `description`.
- **Processing logic:** Persist versioned active `PriorityPolicy`; engine consumes active categories ordered by weight desc, rank asc, code asc.
- **Expected output:** Updated policy returned and applied to subsequent simulations.
- **API:** `GET /api/priority`, `PUT /api/priority/:id`, `POST /api/priority/:id/activate`.
- **Validation:** unique codes, at least two categories, positive weights, admin only.
- **Acceptance criteria:** Changing weights changes Smart ordering deterministically; Fixed remains FIFO regardless of weights; disclaimer always visible.

### 10.5 Bed & ICU Management
- **Description:** Manage general and ICU beds with status, zone, and code.
- **Purpose:** Represent the primary physical capacity constraint.
- **User interaction:** Resources page → Beds tab; filters by bedType/status/zone; create/edit/toggle maintenance.
- **Inputs:** `code`, `name`, `bedType` (`general|icu`), `zone`, `status`.
- **Processing logic:** Upsert by unique `code`; conditional updates for availability claims.
- **Expected output:** Bed inventory list with availability counts.
- **API:** `GET/POST /api/resources`, `GET/PATCH/DELETE /api/resources/:id`, `GET /api/resources/availability`.
- **Validation:** unique code; enum bedType/status; no deletion while actively allocated.
- **Acceptance criteria:** ICU bed cannot be claimed by two patients; maintenance beds excluded from allocation; availability counts match inventory.

### 10.6 Doctor & Nurse Management
- **Description:** Manage doctors and nurses as staff resources with specialties, capacity slots, and current assignments.
- **Purpose:** Represent staff scarcity, specialty constraints, and concurrent load.
- **User interaction:** Resources page → Doctors / Nurses tabs; create/edit specialty and capacity slots.
- **Inputs:** `code`, `name`, `role` (`doctor|nurse`), `specialties[]`, `capacitySlots` (1–10), `zone`, `status`.
- **Processing logic:** Atomic `$inc` with `assignedCount < capacitySlots`; decrement on release.
- **Expected output:** Staff list showing `assignedCount / capacitySlots` and status.
- **API:** Same resource endpoints with `kind: 'staff'`.
- **Validation:** capacitySlots ≥ 1; specialties non-empty; assignedCount ≤ capacitySlots.
- **Acceptance criteria:** No staff member exceeds capacity under concurrent allocation; ICU patients only matched to ICU-specialty staff.

### 10.7 Equipment Management
- **Description:** Manage ventilators, monitors, infusion pumps, oxygen units, and dialysis units with compatible care levels.
- **Purpose:** Model equipment as a hard, type-specific constraint.
- **User interaction:** Resources page → Equipment tab; create/edit/retire units.
- **Inputs:** `code`, `name`, `equipmentType`, `compatibleCareLevels[]`, `zone`, `status`.
- **Processing logic:** Compatibility check by type + care level; conditional claim.
- **Expected output:** Equipment list with availability by type.
- **API:** Same resource endpoints with `kind: 'equipment'`.
- **Validation:** unique code; enum equipmentType; compatibleCareLevels non-empty.
- **Acceptance criteria:** Patient requiring a ventilator is never allocated without a compatible free ventilator; reason code identifies the shortage.

### 10.8 Resource Availability Monitoring
- **Description:** Real-time view of free/occupied/maintenance counts by resource kind and subtype, with low-availability indicators.
- **Purpose:** Show current headroom before running a surge.
- **User interaction:** Availability summary strip and table on Resources page; refreshes on mutation.
- **Inputs:** None.
- **Processing logic:** Group resources by kind/subtype/status; compute free percentage and threshold flags.
- **Expected output:** Availability matrix.
- **API:** `GET /api/resources/availability`.
- **Validation:** Counts derive strictly from DB state.
- **Acceptance criteria:** Free counts decrease by exactly one after an allocation and increase by one after release.

### 10.9 Resource Compatibility Engine
- **Description:** Pure deterministic rule set evaluating bed, staff and equipment compatibility for a patient.
- **Purpose:** Guarantee that no simulation or runtime allocation produces an impossible bundle.
- **User interaction:** Indirect (visible through allocation results and reason codes).
- **Inputs:** `patient`, resource snapshot, candidate selection mode (`first-fit` / `best-fit`).
- **Processing logic:** Bed care-level rules, staff role/specialty/slot rules, equipment type/care-level rules; bundle validation; stable reason codes.
- **Expected output:** Compatible candidate list or `{ ok: false, reasonCodes }`.
- **API:** Used internally by engine and `POST /api/allocations`; exposed indirectly via simulation results.
- **Validation:** Unit tested across all care levels, roles, equipment types, and maintenance states.
- **Acceptance criteria:** Zero incompatible allocations across all test fixtures.

### 10.10 Fixed Allocation Algorithm
- **Description:** Baseline deterministic strategy: FIFO ordering + first-fit resource selection over identical capacity constraints.
- **Purpose:** Provide the documented "fixed allocation" comparison baseline required by PS-19.
- **User interaction:** Selected as the `fixed` series in simulation comparison charts and reports.
- **Inputs:** Identical patient cohort + resource snapshot + horizon + policy.
- **Processing logic:** Sort by `arrivalMinute` asc then `id` asc; at each event minute scan waiting list FIFO; first compatible resource by `code`; release at `arrival + stay`.
- **Expected output:** Per-patient outcomes, waiting times, utilisation, unmet demand, reason codes.
- **API:** `POST /api/simulations` returns `results.fixed`.
- **Validation:** Deterministic; ignores priority weights by design; never violates compatibility or staff capacity.
- **Acceptance criteria:** FIFO order verified; results reproducible across repeated runs; metrics consistent with patient outcomes.

### 10.11 Smart Allocation Algorithm
- **Description:** Deterministic, compatibility-aware, priority-based, scarcity-preserving strategy.
- **Purpose:** Demonstrate measurable improvement over Fixed on the same surge.
- **User interaction:** Selected as the `smart` series in comparison charts and reports.
- **Inputs:** Identical patient cohort + resource snapshot + horizon + active fictional priority policy.
- **Processing logic:** Priority order (weight desc, arrival asc, id asc); best-fit bed scoring (exact care-level match, preserve ICU); staff scoring (compatible specialty, load balance, preserve specialists); equipment best-fit (narrowest compatible care levels); release at `arrival + stay`; re-evaluate on every arrival/release.
- **Expected output:** Per-patient outcomes, waiting times, utilisation, unmet demand, reason codes, comparison deltas.
- **API:** `POST /api/simulations` returns `results.smart` and `comparison`.
- **Validation:** Deterministic; no randomness; same `capacitySlots` as Fixed.
- **Acceptance criteria:** Priority-respecting among simultaneously waiting compatible patients; lower or equal unmet demand in the standard demo scenario; no compatibility violations.

### 10.12 Atomic Resource Reservation
- **Description:** Runtime advisory reservation of a compatible bed, required staff, and required equipment for a patient.
- **Purpose:** Exercise the allocation engine against live MongoDB inventory with double-booking protection.
- **User interaction:** Allocation Center → "Allocate patient" form (select patient, strategy); immediate success or structured unavailability reasons.
- **Inputs:** `patientId`, `strategy` (`fixed|smart`).
- **Processing logic:** Pure engine selects candidate bundle → atomic conditional Mongoose updates claim bed/equipment (`status:'available'`) and staff (`assignedCount < capacitySlots`) → create `Allocation` (`advisory:true`) → update patient status → rollback claimed resources on any failure.
- **Expected output:** Allocation details or `409` with `reasonCodes` + waitlist entry.
- **API:** `POST /api/allocations`, `POST /api/allocations/:id/release`, `POST /api/allocations/sweep`.
- **Validation:** Patient must not already have an active allocation; resources must be compatible; transaction/compensating rollback on partial failure.
- **Acceptance criteria:** 20 concurrent requests for the last ICU bed produce exactly 1 allocation and 19 structured failures; releasing restores availability.

### 10.13 Waiting-List Management
- **Description:** Persistent list of unallocated patients with reason codes, priority ordering, removal, and promotion.
- **Purpose:** Make unmet demand actionable and explainable.
- **User interaction:** Allocation Center → Waiting List tab; sort by priority/arrival; remove or re-attempt allocation.
- **Inputs:** `patientId`, `reasonCodes`, `priority`, `enqueuedAtMinute`.
- **Processing logic:** On failed allocation create entry; on sweep iterate in priority order; on release attempt auto-promotion when enabled.
- **Expected output:** Waiting list table with reasons and actions.
- **API:** `GET /api/allocations/waitlist`, `POST /api/allocations/sweep`, `POST /api/allocations/waitlist/:id/remove`.
- **Validation:** No duplicate active waitlist entries for a patient; status transitions controlled.
- **Acceptance criteria:** Unallocated patient appears with accurate reason codes; promotion clears waitlist entry and creates allocation.

### 10.14 Synthetic Patient Generation
- **Description:** Seeded generation of fictional patient cohorts with configurable size and surge characteristics.
- **Purpose:** Provide reproducible synthetic input for PS-19 demonstrations.
- **User interaction:** Patients page generator modal or Surge Simulator surge count + seed.
- **Inputs:** `count`, `seed`, optional `careLevelMix`, `priorityMix`, `arrivalSpreadMinutes`.
- **Processing logic:** `mulberry32(seed)` → deterministic distributions; `SYN-####` MRNs; fictional names; no clinical data.
- **Expected output:** Cohort persisted and/or embedded in simulation snapshot.
- **API:** `POST /api/patients/synthetic/generate`, `POST /api/simulations`.
- **Validation:** count 1–200, integer seed, valid mix weights.
- **Acceptance criteria:** Two calls with same seed produce identical cohorts; different seeds produce different cohorts.

### 10.15 Configurable Patient Surge Simulation
- **Description:** Run Fixed and Smart strategies on a configurable synthetic surge over a discrete-event horizon.
- **Purpose:** Core PS-19 demonstration.
- **User interaction:** Surge Simulator page → select preset, surge count, seed, horizon, optional resource snapshot adjustments → "Run Simulation".
- **Inputs:** `name`, `scenarioKey`, `surgeCount`, `seed`, `horizonMinutes`, `includeExistingPatients`, optional resource capacity overrides.
- **Processing logic:** Load current resource snapshot + active priority policy → generate surge cohort → run both engines on deep copies → compute metrics/comparison/alerts → persist simulation + notifications → optional AI explanation.
- **Expected output:** Saved simulation with full snapshots, results, comparison, alerts.
- **API:** `POST /api/simulations`, `GET /api/simulations`, `GET /api/simulations/:id`, `GET /api/simulations/scenarios`, `DELETE /api/simulations/:id`.
- **Validation:** surgeCount 1–200; horizon 15–1440; integer seed; scenario enum.
- **Acceptance criteria:** Both results present; saved simulation reproducible by seed; results labelled advisory.

### 10.16 Multiple Simulation Scenarios
- **Description:** Five built-in scenario presets that shape the synthetic cohort and/or snapshot pressure.
- **Purpose:** Explore different surge types without manual data entry.
- **Scenarios:** `moderate_surge` (balanced +20 patients), `severe_surge` (high volume +60), `icu_surge` (70% ICU cases), `staff_shortage` (reduced staff availability), `equipment_shortage` (reduced ventilator/monitor availability).
- **User interaction:** Scenario cards with descriptions in Surge Simulator.
- **Inputs:** `scenarioKey` + standard simulation params.
- **Processing logic:** Preset factory returns cohort mix and identical capacity adjustments applied to both strategies.
- **Expected output:** Scenario-tagged results comparable across runs.
- **API:** `GET /api/simulations/scenarios`.
- **Validation:** Unknown scenario → `400 VALIDATION_ERROR`.
- **Acceptance criteria:** Each preset produces distinct, deterministic pressure profiles; no preset alters one strategy differently from the other.

### 10.17 Fixed vs Smart Comparison
- **Description:** Side-by-side metrics and deltas comparing the two strategies on the same input.
- **Purpose:** Directly satisfy the PS-19 comparison requirement.
- **User interaction:** Comparison cards and grouped bar charts on Surge Simulator result view and Analytics page.
- **Inputs:** `results.fixed`, `results.smart`.
- **Processing logic:** Compute deltas for average waiting time, median waiting time, utilisation (overall and per kind), unmet demand count/rate, and deterministic advisory summary.
- **Expected output:** `comparison` object + chart-ready series.
- **API:** `GET /api/analytics/comparison?simulationId=...`.
- **Validation:** Deltas rounded consistently; zero-division guarded.
- **Acceptance criteria:** Comparison uses identical cohort/resource snapshots; deltas mathematically match displayed metrics.

### 10.18 Waiting-Time Analytics
- **Description:** Mean, median, p90, max, per-priority and histogram breakdown of waiting times for each strategy.
- **Purpose:** Quantify delay impact of the surge and allocation rules.
- **User interaction:** Analytics → Waiting Time tab with charts and tables.
- **Inputs:** Simulation result outcomes.
- **Processing logic:** `waitMinutes = allocatedAtMinute - arrivalMinute` for allocated patients; unallocated patients counted separately with capped horizon wait; bucket into histogram ranges.
- **Expected output:** Summary stats + histogram + per-priority table.
- **API:** `GET /api/analytics/waiting-times?simulationId=...`.
- **Validation:** Waiting times ≥ 0; unallocated never mixed silently into allocated averages.
- **Acceptance criteria:** Computed values match unit-tested fixtures; empty simulation returns zeroed state.

### 10.19 Bed, Staff and Equipment Utilisation Analytics
- **Description:** Utilisation percentages by resource kind and subtype for both strategies.
- **Purpose:** Reveal which resource class is the bottleneck.
- **User interaction:** Analytics → Utilisation tab, grouped Recharts bar/area charts.
- **Inputs:** Resource occupancy timelines from engine results.
- **Processing logic:** Bed/equipment = occupied minutes / (count × horizon) × 100; staff = occupied slot-minutes / (Σ capacitySlots × horizon) × 100; capped at 100%.
- **Expected output:** `utilization: { beds: { general, icu, overall }, staff: { doctor, nurse, overall }, equipment: { byType, overall }, overall }`.
- **API:** `GET /api/analytics/utilization?simulationId=...`.
- **Validation:** Percentages in `[0, 100]`; zero-capacity guarded.
- **Acceptance criteria:** Utilisation of a single fully occupied bed over 120 min = 100%; zero capacity = 0%.

### 10.20 Unmet Demand Analysis
- **Description:** Count, rate, priority breakdown, and reason-code histogram of patients never allocated within the horizon.
- **Purpose:** Make shortages explicit and attributable.
- **User interaction:** Analytics → Unmet Demand tab; reason-code badges; per-patient table.
- **Inputs:** Simulation outcomes with `unallocated` flags and `reasonCodes`.
- **Processing logic:** Group unallocated patients by priority and reason code; compute rate = unallocated / total × 100.
- **Expected output:** Unmet demand summary and breakdown tables.
- **API:** `GET /api/analytics/unmet-demand?simulationId=...`.
- **Validation:** Sum of unallocated across groups equals total unallocated.
- **Acceptance criteria:** Every unallocated patient has ≥ 1 reason code; rate matches count/total.

### 10.21 AI Simulation Analyst & Advisory Assistant
- **Description:** Server-side Gemini integration explaining simulation results, bottlenecks, utilisation, and unmet demand, plus natural-language Q&A about a selected simulation.
- **Purpose:** Make deterministic results understandable in plain language without altering them.
- **User interaction:** AI Advisor page → select simulation → "Explain Results" or ask a question; advisory banner displayed.
- **Inputs:** `simulationId` and/or `question` (max 600 chars).
- **Processing logic:** Build allow-listed prompt from simulation JSON + guardrails → call Gemini (8 s timeout) → validate structured JSON with Zod → persist optional cached summary → on failure use deterministic rule-based fallback.
- **Expected output:** `{ summary, bottlenecks, recommendations, unmetDemandExplanation, source: 'gemini'|'fallback', advisory: true }`.
- **API:** `POST /api/ai/explain-simulation`, `POST /api/ai/query`, `GET /api/ai/status`.
- **Validation:** No PHI; no diagnosis/priority/allocation instructions; response length capped; structured schema enforced.
- **Acceptance criteria:** With Gemini unavailable, endpoints still return valid advisory explanations with `source: 'fallback'`; no AI output mutates DB results; API key never appears in responses or logs.

### 10.22 Bottleneck Alerts & Notifications
- **Description:** Threshold-based alerts for ICU/bed/staff/equipment pressure and unmet demand, delivered as persistent notifications.
- **Purpose:** Surface emerging constraints promptly.
- **User interaction:** Top-bar unread badge; Notifications page with severity badges and mark-read actions; alert cards on Overview.
- **Inputs:** Simulation metrics + hospital threshold settings.
- **Processing logic:** Compare ICU utilisation, unmet demand %, and reason-code frequency against thresholds → create notification docs.
- **Expected output:** Notification list with `type`, `severity`, `title`, `message`, `isRead`.
- **API:** `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`.
- **Validation:** Threshold settings in valid ranges; notification creation failure never fails simulation.
- **Acceptance criteria:** Severe ICU surge produces ≥ 1 critical/warning notification; mark-read persists.

### 10.23 Simulation History
- **Description:** Searchable, paginated list of saved simulations with scenario, seed, creation date, and headline deltas.
- **Purpose:** Allow comparison across repeated drills.
- **User interaction:** Surge Simulator → History tab; open any past simulation to view full results; admin/analyst can delete.
- **Inputs:** `page`, `limit`, `scenarioKey`, `sort`.
- **Processing logic:** Query `Simulation` collection sorted by `createdAt` desc; embed headline metrics.
- **Expected output:** Paginated list + total count.
- **API:** `GET /api/simulations`, `GET /api/simulations/:id`, `DELETE /api/simulations/:id`.
- **Validation:** ObjectId validation; pagination bounds.
- **Acceptance criteria:** Deleted simulation returns 404 on detail fetch; history shows accurate headline metrics.

### 10.24 Report Generation and Export
- **Description:** Export simulation results and portfolio summaries as CSV, HTML, or JSON.
- **Purpose:** Support documentation of surge drills and stakeholder review.
- **User interaction:** Reports page → choose simulation and format → download; direct download buttons on simulation results.
- **Inputs:** `simulationId`, `format` (`csv|html|json`).
- **Processing logic:** Render structured report with comparison tables, per-patient outcomes, reason codes, and mandatory advisory disclaimer; CSV cells escaped against formula injection.
- **Expected output:** Downloadable file with safe filename.
- **API:** `GET /api/reports/simulation/:id?format=csv|html|json`, `GET /api/reports/summary?format=...`.
- **Validation:** Unknown format → `400`; missing simulation → `404`.
- **Acceptance criteria:** Exported CSV contains all patient rows and disclaimer; HTML renders standalone; JSON parses cleanly.

### 10.25 Hospital Settings & Configuration
- **Description:** Hospital profile and operational thresholds (horizon default, ICU occupancy alert %, unmet demand alert %, auto-promote waitlist, advisory disclaimer).
- **Purpose:** Let administrators tune alerting and defaults without code changes.
- **User interaction:** Settings → Hospital Configuration form.
- **Inputs:** `name`, `code`, `timezone`, thresholds, `autoPromoteWaitlist`.
- **Processing logic:** Idempotent upsert of active `Hospital` doc; audit logged.
- **Expected output:** Saved settings reflected in dashboard alerts and simulation defaults.
- **API:** `GET /api/settings`, `PUT /api/settings/hospital`.
- **Validation:** Percentages 1–100; horizon 15–1440; admin only.
- **Acceptance criteria:** Raising ICU alert threshold suppresses subsequent ICU warnings; settings persist after restart.

### 10.26 User Management & Permissions
- **Description:** Admin CRUD for application users and roles.
- **Purpose:** Govern access to simulations and configuration.
- **User interaction:** Settings → Users tab; create/edit/deactivate/delete users.
- **Inputs:** `name`, `email`, `role`, `password` (create), `isActive`.
- **Processing logic:** bcrypt hash; unique email; prevent self-deletion/deactivation of last active admin.
- **Expected output:** User list with roles and status.
- **API:** `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id`, `DELETE /api/users/:id`.
- **Validation:** valid email, strong password, role enum, admin only.
- **Acceptance criteria:** Deactivated user's existing token is rejected on next request; last admin cannot be removed.

---

## 11. User Journeys

1. **First-run demo:** Login → Overview shows empty state → "Seed demo data" seeds inventory + synthetic cohort → generate surge → run simulation → view Fixed vs Smart comparison → open AI explanation → export CSV report.
2. **ICU stress drill:** Resources → inspect ICU bed count → Surge Simulator → `icu_surge`, 50 patients, seed 42 → run → Analytics shows ICU bed bottleneck + unmet demand reason codes → Notifications show critical alert.
3. **Live advisory allocation:** Patients → select waiting synthetic patient → Allocation Center → allocate with Smart → verify bed/staff/equipment counts decrement → release → verify auto-promotion of next compatible waiter.
4. **Priority policy experiment:** Settings/Priority → adjust fictional weights → rerun same seed → observe Smart outcome change while Fixed stays identical (FIFO).

---

## 12. User Stories

- *As an analyst, I want to run a surge with a chosen seed so my comparison is reproducible.*
- *As an analyst, I want waiting time, utilisation, and unmet demand shown side by side for Fixed and Smart so I can explain the trade-off.*
- *As an administrator, I want structured unavailability reasons so I can identify whether beds, staff, or equipment caused unmet demand.*
- *As a reviewer, I want an AI plain-language summary clearly marked advisory so I can understand a simulation quickly.*
- *As an operator, I want atomic reservations so two users cannot claim the same ICU bed.*
- *As an administrator, I want CSV/HTML exports so I can archive drill outcomes.*

---

## 13. Acceptance Criteria (Global)

- All 32 documented sections map to implemented functionality; no static-only pages or decorative buttons.
- Every simulation response includes `advisory: true` and the fictional-priority disclaimer.
- Engine unit tests, API integration tests, component tests, and E2E tests pass.
- Production client build and server boot succeed.
- `.env` is preserved, `.env.example` has placeholders only, `.gitignore` excludes `.env`.

---

## 14. Dashboard Requirements

Sidebar: **Overview, Patients, Resources, Allocation Center, Surge Simulator, Analytics, AI Advisor, Reports, Notifications, Settings** (Users inside Settings for admins).

Overview KPI cards:
1. Total synthetic patients
2. Available beds (and total)
3. ICU availability (free / total)
4. Staff availability (doctors, nurses)
5. Equipment availability (free / total)
6. Resource utilisation (%) from latest simulation
7. Current waiting list count
8. Unmet demand (count and % from latest simulation)

Additional panels: resource utilisation chart, recent simulations table, bottleneck alerts list, "Run Surge Simulation" primary CTA, advisory banner.

---

## 15. Authentication Requirements

See §10.1. Additional: login page shows demo credentials hint only when seeded locally; no token in URL; logout invalidates client session; password field masked with show/hide toggle.

---

## 16. Patient Management Requirements

See §10.3 and §10.14. Table shows MRN, fictional name, priority badge, care level, required equipment, arrival minute, stay minutes, status. Filters by priority/status/care level; pagination.

---

## 17. Resource Management Requirements

See §10.5–§10.8. Tabs: Beds, ICU, Doctors, Nurses, Equipment, Availability. Each row shows code, name, zone, type/specialty/capacity, status, assigned/free count, edit and maintenance actions. "Seed Demo Inventory" button populates a balanced hospital snapshot idempotently.

---

## 18. Allocation Engine Requirements

See §10.9–§10.11 and `docs/SYSTEM.md` §19–§24. Pure module in `server/src/engine/`, deterministic, unit-tested, advisory-labelled, fictional-priority-only.

---

## 19. Surge Simulator Requirements

See §10.15–§10.17 and §10.23. Form: scenario, name, surge count, seed, horizon, include existing patients, optional capacity overrides. Result view: comparison KPI cards, grouped charts, per-strategy tabs, alerts, reason-code breakdown, "Explain with AI", "Export Report", "Save to History" (automatic).

---

## 20. Comparison Requirements

See §10.17. Must compare Waiting Time, Resource Utilisation, Unmet Demand, and Fixed Allocation explicitly, with delta indicators (improvement/regression) and advisory interpretation.

---

## 21. Analytics Requirements

See §10.18–§10.20. Supports selecting any saved simulation; default to latest. Charts use Recharts with accessible labels and responsive containers.

---

## 22. AI Assistant Requirements

See §10.21. Advisory-only; structured JSON validation; graceful fallback; status indicator; never mutates allocations, priorities, or resources.

---

## 23. Notification Requirements

See §10.22. Unread count badge, severity colours, timestamp, metadata link to related simulation, mark single/all read.

---

## 24. Reporting Requirements

See §10.24. JSON/CSV/HTML formats; simulation-specific and portfolio summary; mandatory disclaimer in every format.

---

## 25. Hospital Configuration Requirements

See §10.25 and §10.4. Hospital thresholds + fictional priority policy + seed demo data action.

---

## 26. Synthetic Data Requirements

- All patients flagged `isSynthetic: true`, MRN prefix `SYN-`, fictional display names only.
- No diagnoses, symptoms, vitals, insurance IDs, or real identities.
- Deterministic seeded PRNG for reproducibility.
- Scenario presets alter cohort mix or capacity pressure identically for both strategies.

---

## 27. Security Requirements

See `docs/SYSTEM.md` §31 and `docs/AGENT.md` §13. No secrets in frontend, docs, commits, logs, or error messages; `.env` preserved and gitignored; `.env.example` placeholders only.

---

## 28. MVP Scope

All FR-01 through FR-18 are included in v1. The MVP is complete when the full demonstration journey (§11) works end to end with automated tests passing.

---

## 29. Advanced Features (Implemented in v1)

- Five scenario presets with identical snapshot adjustments.
- Seeded synthetic cohort generator.
- Atomic runtime reservation with compensating rollback and auto-promotion.
- Structured JSON Gemini explanations with deterministic fallback.
- CSV/HTML/JSON report export.
- Audit trail and health/status endpoints.

---

## 30. Future Scope (Not Implemented)

Multi-hospital coordination and cross-hospital sharing; predictive demand forecasting; advanced optimisation (MIP, Monte Carlo); HL7/FHIR real-time integrations; IoT resource monitoring; emergency response drills; geographic coordination; multi-tenant architecture; scheduled executive PDF digests. See `docs/SYSTEM.md` §36.

---

## 31. Success Criteria

| Metric | Target |
|--------|--------|
| PS-19 coverage | 100% of stated comparison dimensions demonstrated |
| Engine determinism | 100% identical results for identical seed/snapshot |
| Compatibility violations | 0 in unit, integration, and E2E tests |
| Double allocations | 0 under concurrent reservation tests |
| AI resilience | Core flows pass with Gemini disabled |
| Test suite | Green unit + integration + component + E2E + client build |
| UI completeness | All 10 sidebar modules functional, responsive, with all UX states |

---

## 32. Demo Scenarios

1. **Baseline Fixed vs Smart (`moderate_surge`, 30 patients, seed 7, 480 min):** Shows reduced average waiting time and unmet demand under Smart with comparable capacity.
2. **ICU Bottleneck (`icu_surge`, 45 patients, seed 101):** ICU beds fill first; reason codes show `NO_ICU_BED`; Smart preserves ICU beds for ICU cases; critical notification generated.
3. **Staff Shortage (`staff_shortage`, 35 patients, seed 22):** Doctors/nurses at capacity; reason codes show `NO_COMPATIBLE_DOCTOR` / `NO_COMPATIBLE_NURSE`; staff utilisation approaches 100%.
4. **Equipment Shortage (`equipment_shortage`, 35 patients, seed 33):** Ventilators/monitors exhausted; `EQUIPMENT_SHORTAGE` reason codes; equipment utilisation chart highlights the constraint.
5. **Runtime Atomic Allocation:** Allocate two concurrent synthetic ICU patients when only one ICU bed remains → exactly one succeeds, the other enters the waiting list; release → automatic promotion.

Every demo scenario must display: *"Advisory simulation only. Fictional priority categories are not medically validated triage."*
