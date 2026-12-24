# MediBalance — System Architecture

**Document ID:** MB-ARCH-001  
**Version:** 1.0.0  
**Status:** Authoritative Source of Truth  
**Problem Statement:** PS-19 — Hospital Resource Allocation & Surge Simulation  
**Advisory Notice:** MediBalance is a decision-support simulator built on predefined **fictional** patient priority categories. It is **not** a clinical triage system, not a source of medical advice, and its outputs are strictly advisory.

---

## 1. Project Overview

MediBalance is a dedicated hospital resource allocation and surge simulation platform. During demand surges, hospitals face simultaneous scarcity of beds (general and ICU), doctors, nurses, and equipment (ventilators, monitors, infusion pumps, oxygen supply, dialysis units). MediBalance allows operators to introduce a configurable surge of **synthetic** patients into a snapshot of hospital resources and compare how two deterministic allocation strategies — **Fixed** (baseline FIFO / first-fit) and **Smart** (priority-aware, compatibility-aware, scarcity-aware) — perform on the *same* input scenario.

The platform keeps all results advisory: it never diagnoses patients, assigns clinical priority, or makes autonomous real-world clinical decisions. All patient records used for simulation are synthetic/fictional by design. Runtime reservations made through the Allocation Center are explicitly labelled as advisory allocations against a simulated inventory, with atomic concurrency protection so no resource is double-booked inside the platform.

The application is a MERN stack (MongoDB, Express, React, Node.js) application with a server-side Google Gemini integration used exclusively for explaining simulation outcomes and answering natural-language queries about results.

---

## 2. Original PS-19 Problem Statement

> **Project Name:** MediBalance  
> **Problem Statement ID:** PS-19  
> **Category:** Healthcare & Assistive Technology  
> **Difficulty:** Medium  
> **Domain:** Software  
>
> **PROBLEM:** Hospital beds, staff and equipment may be limited during demand surges.
>
> **WHAT TO BUILD:** Create a resource allocation simulator based on predefined fictional patient priorities and resource compatibility. Keep results advisory.
>
> **EXPECTED DEMONSTRATION:** Introduce a surge in synthetic cases and compare:
> - Waiting time.
> - Resource utilization.
> - Unmet demand.
> - Fixed allocation.

This statement is the primary source of truth. MediBalance is intentionally **not** a generic hospital management system; every module exists to support resource allocation, surge simulation, and their comparison.

---

## 3. System Objectives

| # | Objective | Measurable Outcome |
|---|-----------|--------------------|
| O1 | Deterministic, reproducible allocation | Identical scenario + seed + snapshot always produce identical results |
| O2 | Fair comparison of Fixed vs Smart | Both strategies consume an identical immutable resource snapshot and synthetic patient cohort |
| O3 | Compatibility enforcement | No patient is allocated an incompatible bed, staff member, or equipment item |
| O4 | No double allocation | Atomic conditional updates / compensating rollback under concurrent requests |
| O5 | Transparent unmet demand | Every unallocated patient carries structured unavailability reason codes |
| O6 | Advisory-first AI | Gemini explains results only; never mutates allocations or assigns priority |
| O7 | Resilience | Full core functionality when Gemini or MongoDB Atlas is temporarily unavailable in local dev |
| O8 | Observability | Structured logs, audit trail, bottleneck alerts, notification feed |
| O9 | Security | JWT auth, RBAC, input validation, rate limiting, secret isolation |

---

## 4. Functional Architecture

The system is decomposed into six functional planes:

1. **Identity & Governance Plane** — login, JWT issuance, role-based access control (`admin`, `analyst`, `viewer`), user management, hospital settings, priority policy configuration, audit logs.
2. **Inventory Plane** — CRUD and availability monitoring for beds (general / ICU), doctors, nurses, and equipment, plus capacity/slot management and maintenance states.
3. **Synthetic Cohort Plane** — seeded pseudo-random generator producing fictional patients with priority, arrival time, care level, equipment needs, and length of stay; explicit `isSynthetic: true` flag on every generated record.
4. **Deterministic Simulation Plane** — pure JavaScript allocation engine (priority rules, compatibility rules, Fixed strategy, Smart strategy, discrete-event timeline, metrics computation, comparison builder). No imports from Express, Mongoose, or Gemini.
5. **Runtime Allocation & Waiting-List Plane** — atomic reservation of compatible resources for a patient, waiting-list enqueue/promotion, release/discharge with automatic promotion of the highest-priority compatible waiter.
6. **Insight Plane** — analytics aggregation, bottleneck detection, notifications, CSV/HTML report export, and server-side Gemini advisory explanations.

```mermaid
flowchart TB
    subgraph UI["React SPA (Vite + Tailwind)"]
        DASH["Overview Dashboard"]
        PAT["Patients & Synthetic Cohorts"]
        RES["Resources (Beds / ICU / Staff / Equipment)"]
        AC["Allocation Center & Waiting List"]
        SIM["Surge Simulator & Comparison"]
        ANA["Analytics"]
        AI["AI Advisor"]
        REP["Reports / Notifications / Settings"]
    end

    subgraph API["Express REST API"]
        AUTH["Auth & RBAC"]
        CRUD["Inventory & Patient Services"]
        ENG["Deterministic Allocation Engine"]
        SIMS["Simulation & Analytics Services"]
        GEM["Gemini Advisory Service"]
        REXS["Report & Notification Services"]
    end

    subgraph DATA["MongoDB Atlas"]
        COL[("Users · Hospitals · Patients · Resources · Allocations · Simulations · WaitlistEntries · Notifications · PriorityPolicies · AuditLogs")]
    end

    subgraph EXT["External"]
        GAPI["Google Gemini API (advisory only)"]
    end

    UI -->|"Axios + JWT / JSON"| API
    API -->|"Mongoose"| DATA
    SIMS --> ENG
    CRUD --> ENG
    GEM -->|"Server-side HTTPS"| GAPI
    GAPI -.->|"optional / fallback"| GEM
```

---

## 5. High-Level Architecture

```mermaid
flowchart LR
    Browser["Browser / Clinician-Analyst"] -->|HTTPS| CDN["Static SPA Host (Vercel / Netlify / S3)"]
    CDN --> API["Express API (Node.js)"]
    API --> DB[("MongoDB Atlas Replica Set")]
    API -->|"advisory prompts only"| GEMINI["Google Gemini API"]
    API --> LOGS["Structured Logger / AuditLog collection"]
    DB --> BACKUP["Atlas Automated Backups"]
```

The client is a stateless single-page application with token storage in `localStorage` (with short-lived JWT and explicit logout). The API is stateless and horizontally scalable; all persistent state lives in MongoDB. Gemini calls are strictly outbound, server-side, timeout-bounded, and optional.

---

## 6. MERN Architecture

| Layer | Technology | Responsibility |
|-------|-----------|----------------|
| **M** — MongoDB | MongoDB Atlas + Mongoose 8 | Document persistence, schema validation, indexes, atomic conditional updates, transactions where replica set is available |
| **E** — Express | Express 4 + Node.js 20+ | REST routing, middleware pipeline, auth, validation, error normalisation, static report delivery |
| **R** — React | React 18 + Vite 5 | Component-driven dashboard, client state, routing, charts, forms |
| **N** — Node.js | ES Modules (ESM) | Runtime for API, pure engine, tests, build tooling |

Shared conventions: ES modules (`"type": "module"`), 2-space indentation, explicit named exports, no CommonJS mixing, strict zod validation at API boundaries, Vitest for both engine and API unit/integration tests.

---

## 7. Frontend Architecture

```mermaid
flowchart TB
    entry["main.jsx"] --> app["App.jsx (Router + Providers)"]
    app --> auth["AuthContext / ToastContext"]
    app --> layout["AppLayout (Sidebar + Topbar)"]
    layout --> pages["Route Pages"]
    pages --> api["api/client.js (Axios interceptors)"]
    api --> components["Reusable UI Components"]
    components --> charts["Recharts Visualisations"]
    pages --> forms["React Hook Form + Zod Schemas"]
```

- **State:** React Context for auth and global toast notifications; page-local state with a `useFetch` hook for server data (loading/error/empty/success states). No Redux — server data is authoritative and refetched on mutation.
- **Routing:** React Router v6, protected routes redirecting to `/login`, role-gated admin pages.
- **Styling:** Tailwind CSS with a navy (`#0f2544`) primary palette, teal (`#0d9488`) accents, white/light-grey surfaces, rounded cards, subtle shadows, responsive grid breakpoints.
- **Forms:** React Hook Form + Zod resolvers for login, patient creation, resource creation, priority policy editing, and simulation configuration.
- **Visualisation:** Recharts (bar, line, area, composed, pie) for waiting-time comparisons, utilisation breakdown, unmet demand, and trend charts.
- **Icons:** Lucide React.
- **Error UX:** Global Axios interceptor converts API errors into readable toasts; every data view implements loading skeletons, inline validation, empty states, error/retry states, and success confirmations.

---

## 8. Backend Architecture

```mermaid
flowchart TB
    REQ["HTTP Request"] --> HELMET["helmet / cors / rateLimit / requestLogger"]
    HELMET --> ROUTER["Express Router"]
    ROUTER --> AUTHMW["authenticate (JWT) + authorize(role)"]
    AUTHMW --> VALID["validate(zodSchema)"]
    VALID --> CTRL["Controller (asyncHandler)"]
    CTRL --> SVC["Service Layer"]
    SVC --> ENGINE["Pure Allocation Engine"]
    SVC --> MODEL["Mongoose Models"]
    MODEL --> DB[("MongoDB")]
    CTRL --> RESP["Standard JSON Response"]
    ERR["ApiError / Mongoose / Zod errors"] --> EH["Centralised errorHandler"]
    EH --> RESP
```

Layer rules:
- **Routes** only declare paths, middleware, and controllers.
- **Controllers** parse/validate inputs, call services, and shape the HTTP response (`{ success, data, message, meta }`).
- **Services** hold business orchestration, DB transactions, Gemini calls, notifications, and report rendering.
- **Engine** (`server/src/engine/`) is pure, synchronous, deterministic JavaScript with zero framework dependencies; it receives plain objects and returns plain result objects so it can be unit-tested exhaustively and reused by both simulation and runtime allocation.

---

## 9. Database Architecture

MongoDB Atlas is the system of record. Mongoose enforces document structure at the application layer with `strict: true`, schema-level `min`/`max`/`enum`, and unique compound indexes. All multi-resource mutations are designed with **atomic conditional updates first** and MongoDB transactions when the connection is a replica set (Atlas always is); compensating rollback releases any previously claimed resource if a later claim fails.

Connection strategy (`server/src/config/db.js`):
1. Read `MONGODB_URI` from the root `.env` (never logged).
2. Attempt connection with `serverSelectionTimeoutMS: 5000`.
3. In `NODE_ENV=development` only, if `MONGODB_DEV_MEMORY_FALLBACK=true` and Atlas is unreachable, start an ephemeral `mongodb-memory-server` instance so local development and E2E tests remain fully functional; emit a clear warning banner. Production never enables this fallback.

---

## 10. MongoDB Schema Design

### 10.1 `users`
`_id`, `name`, `email` (unique, lowercase), `passwordHash`, `role` (`admin|analyst|viewer`), `isActive`, `lastLoginAt`, `createdAt`, `updatedAt`.

### 10.2 `hospitals`
`_id`, `name`, `code` (unique), `timezone`, `settings: { defaultHorizonMinutes, surgeAlertThresholdPct, icuOccupancyAlertPct, unmetDemandAlertPct, advisoryDisclaimer, autoPromoteWaitlist }`, `createdAt`, `updatedAt`.

### 10.3 `prioritypolicies`
`_id`, `hospitalId`, `name`, `version`, `isActive`, `categories: [{ code, label, weight, rank, color, description }]`, `updatedBy`, timestamps. Seeded with fictional categories `P1_CRITICAL` (100), `P2_URGENT` (70), `P3_STANDARD` (40), `P4_ROUTINE` (15). Explicit field `isFictional: true`.

### 10.4 `patients`
`_id`, `mrn` (unique synthetic identifier `SYN-…`), `name`, `age` (synthetic), `priority` (enum from policy), `arrivalMinute`, `requiredCareLevel` (`general|icu`), `requiredEquipment` (`[String]`), `requiresDoctor` (Boolean), `requiresNurse` (Boolean), `estimatedStayMinutes`, `isSynthetic` (Boolean, default true), `allocationStatus` (`pending|waiting|allocated|discharged`), `currentAllocationId`, `notes`, `createdBy`, timestamps. Indexes on `{ priority, arrivalMinute }`, `{ allocationStatus }`, `{ isSynthetic }`.

### 10.5 `resources`
Polymorphic inventory collection with discriminator-like `kind` field:
`_id`, `kind` (`bed|staff|equipment`), `code` (unique), `name`, `status` (`available|occupied|maintenance`), `zone`, `bedType` (`general|icu`) for beds, `role` (`doctor|nurse`) + `specialties: [general|icu]` + `capacitySlots` (Int ≥ 1) + `assignedCount` (Int ≥ 0) for staff, `equipmentType` (`ventilator|monitor|infusion_pump|oxygen|dialysis`) + `compatibleCareLevels: [general|icu]` for equipment, `notes`, timestamps. Indexes on `{ kind, status }`, `{ kind, bedType }`, `{ kind, equipmentType }`, `{ kind, role }`.

### 10.6 `allocations`
`_id`, `patientId`, `bedId`, `staffIds: [ObjectId]`, `equipmentIds: [ObjectId]`, `strategy` (`fixed|smart`), `allocatedAtMinute`, `expectedReleaseMinute`, `releasedAt`, `status` (`active|released`), `advisory: true`, `createdBy`, timestamps. Index on `{ status, patientId }` (partial unique active-per-patient enforced in service).

### 10.7 `waitlistentries`
`_id`, `patientId`, `reasonCodes: [String]`, `details`, `priority`, `enqueuedAtMinute`, `status` (`waiting|allocated|removed`), `resolvedAt`, `resolvedAllocationId`, timestamps.

### 10.8 `simulations`
`_id`, `name`, `scenarioKey`, `seed`, `horizonMinutes`, `generatedAt`, `createdBy`, `inputSummary: { patientCount, surgeCount, resourceCounts, priorityPolicyVersion }`, `patients` (embedded synthetic snapshot), `resources` (embedded resource snapshot), `results: { fixed, smart }`, `comparison`, `alerts: [{ severity, code, message, strategy }]`, `aiExplanation` (optional cached advisory text), `status`, timestamps.

### 10.9 `notifications`
`_id`, `type` (`bottleneck|simulation_complete|allocation|system`), `severity` (`info|warning|critical`), `title`, `message`, `metadata`, `isRead`, `createdAt`.

### 10.10 `auditlogs`
`_id`, `actorId`, `actorEmail`, `action`, `entity`, `entityId`, `metadata`, `ip`, `createdAt`. Written for auth, mutations, allocations, releases, and simulation runs.

---

## 11. Collection Relationships

```mermaid
erDiagram
    USERS ||--o{ SIMULATIONS : creates
    USERS ||--o{ AUDITLOGS : performs
    HOSPITALS ||--o{ PRIORITYPOLICIES : owns
    HOSPITALS ||--o{ RESOURCES : owns
    PATIENTS ||--o| ALLOCATIONS : "current active"
    PATIENTS ||--o{ WAITLISTENTRIES : "may wait"
    RESOURCES ||--o{ ALLOCATIONS : "bed / staff / equipment"
    SIMULATIONS }o--|| PRIORITYPOLICIES : "policy version"
    SIMULATIONS ||--o{ NOTIFICATIONS : "may trigger"
```

- One active `Allocation` references one `Patient`, one bed `Resource`, multiple staff `Resource`s, and multiple equipment `Resource`s.
- `Patient.currentAllocationId` is a convenience pointer kept in sync inside the same service transaction.
- `Simulation` embeds immutable snapshots of patients and resources so results remain reproducible even after live inventory changes.

---

## 12. REST API Architecture

All endpoints are prefixed with `/api` and return JSON. Format:

```json
{ "success": true, "data": { }, "message": "Optional message", "meta": { } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [] } }
```

| Group | Base Path | Representative Endpoints |
|-------|-----------|--------------------------|
| Auth | `/api/auth` | `POST /login`, `POST /register`, `GET /me`, `PATCH /password` |
| Dashboard | `/api/dashboard` | `GET /` |
| Patients | `/api/patients` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id`, `POST /synthetic/generate` |
| Resources | `/api/resources` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id`, `GET /availability`, `POST /seed` |
| Priority | `/api/priority` | `GET /`, `PUT /:id`, `POST /:id/activate` |
| Allocation | `/api/allocations` | `GET /`, `POST /` (atomic reserve), `POST /:id/release`, `GET /waitlist`, `POST /waitlist/:id/remove` |
| Simulations | `/api/simulations` | `GET /`, `GET /:id`, `POST /`, `GET /scenarios`, `DELETE /:id` |
| Analytics | `/api/analytics` | `GET /overview`, `/utilization`, `/waiting-times`, `/unmet-demand`, `/comparison` |
| AI | `/api/ai` | `POST /explain-simulation`, `POST /query`, `GET /status` |
| Notifications | `/api/notifications` | `GET /`, `PATCH /:id/read`, `PATCH /read-all` |
| Reports | `/api/reports` | `GET /simulation/:id?format=csv|html|json`, `GET /summary` |
| Settings | `/api/settings` | `GET /`, `PUT /hospital` |
| Users | `/api/users` | `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id` |
| Health | `/api/health` | `GET /` |

---

## 13. Authentication and Authorization

- Passwords hashed with `bcryptjs` (cost 10). Never stored or logged in plaintext.
- JWT signed with `JWT_SECRET` (fallback dev-only random secret with a startup warning), expiry `JWT_EXPIRES_IN` (default `8h`), carried in `Authorization: Bearer <token>`.
- Roles:
  - `admin` — full access including user management, settings, priority policy, inventory mutations, allocations, simulations.
  - `analyst` — read all, run simulations, create synthetic patients, trigger allocations, view AI, export reports; cannot manage users or settings.
  - `viewer` — read-only dashboards, analytics, simulations, reports, AI queries.
- `authenticate` verifies token and loads active user; `authorize(...roles)` enforces RBAC; `audit` middleware logs sensitive actions.
- Rate limiting on `/api/auth` (20 requests / 15 min / IP) and globally (300 / 15 min).

---

## 14. Patient Management Architecture

Patients in MediBalance are **synthetic by default** (`isSynthetic: true`, MRN prefix `SYN-`). The service layer supports manual creation (for tailored demonstration cases) and seeded synthetic cohort generation using a deterministic PRNG (`mulberry32`) so a seed reproduces an identical cohort. Patient records carry only fictional names, fictional priority category, arrival offset, required care level, required equipment list, and estimated length of stay. They carry **no clinical diagnoses, vitals, or real personal health information (PHI)**.

Lifecycle: `pending` → `waiting` (no compatible resources now) or `allocated` (advisory reservation) → `released` (resources freed) → `discharged`. Deletion is restricted to pending/waiting synthetic patients to preserve simulation integrity.

---

## 15. Resource Management Architecture

Inventory is managed through a single `Resource` collection discriminated by `kind`, giving flexible filtering while keeping atomic claim logic uniform. Each resource exposes:
- **Availability state:** `available`, `occupied`, `maintenance`.
- **Capacity:** beds and equipment have capacity 1; staff have `capacitySlots` (default 1–4) and `assignedCount` tracked atomically.
- **Validation:** staff `assignedCount <= capacitySlots` enforced by both Mongoose validators and conditional MongoDB updates; occupied bed/equipment cannot be claimed again.
- **Seeding:** `POST /api/resources/seed` creates a realistic demonstration inventory (e.g. 12 general beds, 4 ICU beds, 4 doctors, 8 nurses, 4 ventilators, 8 monitors, 6 infusion pumps, 4 oxygen units, 2 dialysis units) with zones and specialties; idempotent by resource `code`.

---

## 16. Bed Management Architecture

Beds are resources with `kind: 'bed'` and `bedType: 'general' | 'icu'`.
- ICU patients require an `icu` bed.
- General patients prefer `general` beds; the compatibility engine may allow a general patient to use an `icu` bed **only** as a documented fallback when no general bed is free — used by the Smart strategy's best-fit scoring to avoid blocking imminent ICU demand.
- The Fixed strategy uses first-fit by `code`, which can consume ICU capacity early and demonstrates avoidable unmet demand.
- Utilisation is measured in occupied bed-minutes divided by `bedCount × horizonMinutes`.

---

## 17. Staff Management Architecture

Staff are resources with `kind: 'staff'`, `role: 'doctor' | 'nurse'`, `specialties: ['general', 'icu']`, `capacitySlots`, and `assignedCount`.
- ICU patients require staff whose `specialties` include `icu`.
- General patients may be covered by staff with `general` or `icu` specialty; Smart scoring prefers the least specialised compatible staff member to preserve ICU-qualified capacity.
- Staff load is never allowed to exceed `capacitySlots`. Both Fixed and Smart respect exactly the same `capacitySlots` constraint; Fixed fills staff in code order, Smart load-balances by remaining capacity and specialty preservation.

---

## 18. Equipment Management Architecture

Equipment is `kind: 'equipment'`, `equipmentType` in `ventilator | monitor | infusion_pump | oxygen | dialysis`, with `compatibleCareLevels: ['general' | 'icu']`.
- A patient's `requiredEquipment` list is a hard compatibility requirement: every listed type must have an available compatible unit at the time of allocation, otherwise allocation fails with `EQUIPMENT_SHORTAGE` (or the specific missing type in reason codes).
- Fixed picks the first compatible unit by `code`; Smart picks the compatible unit with the narrowest care-level compatibility (best fit) so versatile ICU-grade equipment stays free for ICU patients.

---

## 19. Patient Priority Rule Engine

`server/src/engine/priorityEngine.js` is pure and deterministic. It receives a `priorityPolicy` (array of `{ code, weight, rank }`) and a patient list, and returns an ordered list using:

1. `weight` descending (fictional priority category).
2. `arrivalMinute` ascending (earlier arrival first within same priority).
3. `mrn` / `id` ascending lexicographically (deterministic tie-break).

The Fixed strategy **does not** use priority ordering (FIFO by arrival then id). The Smart strategy uses this priority ordering. The UI and all API responses include the disclaimer: *"Fictional priority categories for simulation only — not medically validated triage."*

---

## 20. Resource Compatibility Engine

`server/src/engine/compatibilityEngine.js` exposes pure functions:

- `findCompatibleBeds(patient, resources)` — care-level rules above.
- `findCompatibleStaff(patient, role, resources)` — role + specialty + remaining slots.
- `findCompatibleEquipment(patient, equipmentType, resources)` — type + care-level compatibility.
- `evaluateCompatibility(patient, candidateBundle, snapshot)` — validates a complete bundle; returns `{ ok, reasonCodes }`.
- `scoreBed`, `scoreStaff`, `scoreEquipment` — deterministic best-fit scoring for the Smart strategy (no randomness anywhere).

Reason codes are stable strings: `NO_GENERAL_BED`, `NO_ICU_BED`, `NO_COMPATIBLE_DOCTOR`, `NO_COMPATIBLE_NURSE`, `EQUIPMENT_SHORTAGE`, `STAFF_CAPACITY_EXHAUSTED`, `BED_CAPACITY_EXHAUSTED`, `MAINTENANCE` (informational), `HORIZON_EXCEEDED`.

---

## 21. Fixed Allocation Engine

`server/src/engine/fixedAllocation.js` implements the baseline:
1. Sort patients FIFO (`arrivalMinute` asc, `id` asc) — priority ignored.
2. At each event minute, iterate waiting patients in FIFO order.
3. Select the **first** compatible resource by `code` (first-fit).
4. Respect identical capacity constraints (bed/equipment unit capacity 1, staff `capacitySlots`).
5. Release resources when `arrivalMinute + estimatedStayMinutes` is reached, then re-attempt waiting patients.
6. Record waiting time, utilisation, unmet demand, and reason codes.

This models a rigid, non-priority, first-come-first-served baseline with fixed assignment rules.

---

## 22. Smart Allocation Engine

`server/src/engine/smartAllocation.js` implements the deterministic improved strategy:
1. At each decision point (arrival or release), evaluate waiting patients using the priority rule engine (weight desc, arrival asc, id asc).
2. For the highest-priority patient, assemble a complete compatible bundle using best-fit scoring:
   - Bed: exact care-level match first (`general`→general, `icu`→icu), ICU step-up only if needed, prefer least versatile bed.
   - Staff: compatible specialty with highest remaining capacity ratio, preferring least specialised staff and balance across the pool.
   - Equipment: narrowest compatible care-level set and lowest contention score.
3. If any required resource is unavailable, record structured reason codes and continue to the next patient (head-of-line blocking is avoided by deterministic compatibility scanning while priority order is preserved across restarts).
4. Reuse the same release mechanics, timeline, and metrics calculator as Fixed so the comparison is like-for-like.
5. Never use randomness or AI in selection.

```mermaid
flowchart TB
    START["Synthetic Cohort + Immutable Resource Snapshot"] --> VALIDATE["Validate inputs & policy"]
    VALIDATE --> MODE{"Strategy"}
    MODE -->|Fixed| FIX["FIFO Ordering + First-Fit"]
    MODE -->|Smart| SMRT["Priority Ordering + Compatibility Best-Fit"]
    FIX --> EVENT["Discrete-Event Timeline (arrivals & releases)"]
    SMRT --> EVENT
    EVENT --> BUNDLE{"All required resources compatible & free?"}
    BUNDLE -->|Yes| RESERVE["Reserve bed + staff + equipment; record waiting time"]
    BUNDLE -->|No| WAIT["Record reason codes; keep in waiting list"]
    RESERVE --> RELEASE["Release at arrival + estimatedStayMinutes"]
    WAIT --> RELEASE
    RELEASE --> HORIZON{"Horizon reached?"}
    HORIZON -->|No| EVENT
    HORIZON -->|Yes| METRICS["Compute utilization, waiting times, unmet demand, alerts"]
    METRICS --> OUT["Structured Advisory Result"]
```

---

## 23. Resource Reservation and Concurrency Management

Runtime allocations (`POST /api/allocations`) use atomic operations to prevent double assignment:

1. Snapshot candidate resources compatible with the patient via the pure engine.
2. Claim bed: `Resource.findOneAndUpdate({ _id, kind:'bed', status:'available' }, { status:'occupied' }, { new:true })`.
3. Claim equipment: same conditional `status:'available' → 'occupied'` per unit.
4. Claim staff: `Resource.findOneAndUpdate({ _id, kind:'staff', status:'active-or-available', assignedCount: { $lt: capacitySlots } }, { $inc: { assignedCount: 1 }, status:'occupied' }, { new:true })` — conditional filter guarantees the slot limit is never exceeded even under simultaneous requests.
5. If any claim fails, run compensating release on all already-claimed resources, write a `WaitlistEntry` with reason codes, and return a structured `409` / unallocated result.
6. On success, create `Allocation` (`advisory: true`) and update `Patient.allocationStatus` and `currentAllocationId`.
7. Where a replica set is available, wrap steps 2–6 in `session.withTransaction()`; the conditional updates provide correctness even without transactions.

`POST /api/allocations/:id/release` reverses claims atomically, sets patient status to `discharged`, and (when `autoPromoteWaitlist` is enabled) attempts to allocate the highest-priority compatible waiting patient using the Smart strategy.

---

## 24. Surge Simulation Engine

`server/src/engine/simulator.js` orchestrates both strategies over an identical scenario:

- Input: `patients` (existing synthetic pool + surge cohort generated with `seed` and `surgeCount`), `resources` (immutable snapshot), `horizonMinutes`, `priorityPolicy`, `scenarioKey`.
- Builds a discrete event list of arrival minutes and release minutes across `0..horizonMinutes`.
- Runs `runFixedAllocation` and `runSmartAllocation` independently on **deep copies** of the same snapshot.
- Computes metrics (`server/src/engine/metrics.js`): average/median/p90/max waiting time, per-category and per-kind utilisation, unmet demand count and rate, waiting-list snapshot at horizon, allocation count, reason-code histogram, and bottleneck alerts.
- Produces `comparison`: deltas for average waiting time, utilisation, unmet demand, plus a deterministic advisory summary.
- Scenario presets (`GET /api/simulations/scenarios`): `moderate_surge`, `severe_surge`, `icu_surge`, `staff_shortage`, `equipment_shortage` — each defines surge multiplier, care-level mix, and optional capacity adjustments applied identically to both strategies.

```mermaid
sequenceDiagram
    participant U as Analyst
    participant C as React Surge Simulator
    participant A as Express /api/simulations
    participant E as Pure Simulation Engine
    participant D as MongoDB
    participant G as Gemini (optional)
    U->>C: Configure scenario, surge count, seed
    C->>A: POST /api/simulations
    A->>D: Load resource snapshot + priority policy
    A->>E: generateSurgeCohort(seed, surgeCount, scenario)
    A->>E: runScenario({ patients, resources, policy, horizon })
    E-->>A: { fixed, smart, comparison, alerts }
    A->>D: Persist Simulation (with snapshots + advisory flag)
    A-->>G: Optional explain-simulation (structured JSON prompt)
    G-->>A: Advisory explanation (or timeout -> deterministic fallback)
    A->>D: Create bottleneck Notifications
    A-->>C: Simulation result + comparison
    C-->>U: Charts + advisory interpretation
```

---

## 25. Waiting-List Management

Patients that cannot be allocated at a decision point enter a waiting list with structured `reasonCodes`. The list is persisted in `waitlistentries` for runtime allocations and embedded in simulation results for historic scenarios. Operators can:
- Inspect waiters sorted by fictional priority, arrival time, and reason codes.
- Remove a synthetic waiter (admin/analyst).
- Trigger a re-allocation sweep (`POST /api/allocations/sweep`) that attempts Smart allocation for all waiting patients in deterministic priority order.
- Observe automatic promotion when an active advisory allocation is released.

---

## 26. Analytics Engine

`server/src/engine/metrics.js` + `server/src/services/simulationService.js` derive:
- **Waiting-time analytics:** mean, median, p90, max per strategy and per priority category; histogram buckets (`0-15`, `16-30`, `31-60`, `61-120`, `120+` minutes).
- **Bed utilisation:** general vs ICU bed-minutes / available bed-minutes, occupancy at horizon.
- **Staff utilisation:** doctor and nurse slot-minutes / total capacity slot-minutes.
- **Equipment utilisation:** per equipment type utilisation percentage.
- **Unmet demand:** count and percentage of patients unallocated by horizon, breakdown by priority category and reason code.
- **Comparison:** Fixed vs Smart deltas with clear advisory framing.

Analytical endpoints read the latest simulation by default, or a specific `simulationId` query parameter, so historical comparisons remain reproducible.

---

## 27. Gemini AI Integration

`server/src/services/aiService.js` is the **only** module permitted to contact the Gemini API (`generativelanguage.googleapis.com`, configurable `GEMINI_MODEL`, default `gemini-flash-latest`). Rules:
- Server-side only; `GEMINI_API_KEY` never reaches the client, logs, docs, or error messages.
- Strict allow-listed capabilities: simulation explanation, bottleneck identification, utilisation summary, unmet demand explanation, advisory suggestions, natural-language Q&A over a simulation result JSON.
- System instruction forbids medical diagnosis, clinical-priority assignment, allocation instructions, or overriding deterministic outputs.
- Responses requested as structured JSON (`responseMimeType: 'application/json'`) and validated with a Zod schema; responses are sanitised and truncated before display.
- Timeout (8 s), circuit-breaker-style consecutive failure counter, and a **deterministic rule-based fallback** derived from the simulation metrics. The application never fails because Gemini is unavailable; `GET /api/ai/status` reports availability honestly.

```mermaid
flowchart LR
    SIM["Simulation Result (advisory JSON)"] --> PROMPT["Prompt Builder (allow-listed task)"]
    PROMPT --> GUARD["System Guardrails + No PHI"]
    GUARD --> GEMINI["Gemini API (server-side, 8s timeout)"]
    GEMINI --> VALID["Zod Structured Output Validation"]
    VALID --> UI["AI Advisor UI (advisory banner)"]
    GEMINI -.->|"unavailable / invalid"| FALLBACK["Deterministic Rule-Based Explanation"]
    FALLBACK --> UI
```

---

## 28. Notification Architecture

`notificationService.js` generates persistent notifications on:
- Simulation completion (summary of Fixed vs Smart deltas).
- Bottleneck alerts when ICU utilisation, staff utilisation, or unmet demand exceed configured thresholds.
- Waiting-list growth or runtime allocation failures.

Notifications carry `type`, `severity`, `title`, `message`, `metadata`, `isRead`. The UI displays an unread badge in the top bar and a full Notifications page with mark-as-read actions. Notification creation never blocks a simulation response (failures are logged, not thrown).

---

## 29. Reporting Architecture

`reportService.js` renders simulation and summary reports in three formats:
- **JSON** — full structured result for programmatic use.
- **CSV** — tabular strategy comparison, per-patient outcomes, waiting times, and reason codes (escaped against formula injection).
- **HTML** — printable, self-contained advisory report with summary tables, disclaimers, and scenario metadata.

Downloads use `Content-Disposition: attachment` with safe filenames derived from simulation id/name. All reports prominently state the fictional-priority and advisory-only disclaimers.

---

## 30. Error Handling

- `ApiError(statusCode, code, message, details)` for expected failures (`400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT`, `429 RATE_LIMITED`, `503 SERVICE_UNAVAILABLE`).
- `asyncHandler` wraps async controllers; central `errorHandler` normalises Zod errors, Mongoose `CastError`/`ValidationError`/duplicate-key `11000`, JWT errors, and unexpected errors.
- Unexpected errors are logged with request id and stack; client receives a generic safe message (never stack traces, DB strings, or secrets).
- Gemini errors are caught within `aiService` and converted to fallback explanations; they never bubble into 500 responses.

---

## 31. Security Architecture

- Helmet security headers; CORS restricted to `CLIENT_URL`; JSON body limit `1mb`.
- Rate limiting on auth and global API routes.
- Zod validation on every request body/query/param; strict allow-lists for sort fields and projection.
- Passwords hashed with bcrypt; JWT secret from environment; no secret logging.
- No PHI: all patients are synthetic; names are generated from fictional name pools.
- CSV export escapes leading `=`, `+`, `-`, `@` characters.
- MongoDB queries use parameterised Mongoose methods (no `$where` or string-concatenated queries).
- Audit log for auth, inventory mutation, allocation, release, simulation creation, settings, and user management.

---

## 32. Logging and Monitoring

`utils/logger.js` emits structured JSON log lines with timestamp, level, request id, method, path, status, and duration (redacting `authorization`, `cookie`, `password`, `apiKey`, and URI credentials). `GET /api/health` reports process uptime, DB connection state, and AI availability (booleans only, never secrets). Audit logs persist in MongoDB with a 90-day retention recommendation. Bottleneck alerts provide application-level monitoring of resource pressure.

---

## 33. Testing Architecture

| Layer | Tool | Scope |
|-------|------|-------|
| Engine unit tests | Vitest | Priority ordering, compatibility, Fixed, Smart, exhaustion, double allocation, waiting time, unmet demand, comparison, determinism, edge cases (0 patients, 0 capacity, horizon 0) |
| API integration tests | Vitest + Supertest | Auth, RBAC, validation, CRUD, atomic allocation concurrency, simulations, notifications, reports, AI failure handling |
| Frontend component tests | Vitest + React Testing Library | Forms, states, dashboard components, protected routes |
| E2E tests | Playwright | Login → seed resources → generate synthetic cohort → run surge simulation → compare Fixed vs Smart → export report → AI explanation |

Tests use isolated databases (`MONGODB_TEST_URI` or ephemeral `mongodb-memory-server`) and deterministic fixtures; Gemini is mocked/failed deliberately to prove graceful degradation. Root `npm test` runs the server and client Vitest suites, `npm run test:e2e` runs the Playwright browser suite (`client/playwright.config.js`, `client/e2e/medibalance.spec.js`), `npm run build` produces the production client bundle, and `README.md` documents setup, demo accounts, and usage.

---

## 34. Deployment Architecture

**Development:** root `npm run dev` runs Express on `PORT=5000` and Vite on `5173`; Vite proxies `/api` to the Express server. Root `.env` supplies configuration to the server only.

**Production:**
- Client: `npm run build` → static assets hosted on Vercel/Netlify/S3+CloudFront.
- Server: Node.js container (Docker) on Render/Railway/Fly/AWS ECS with `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CLIENT_URL`.
- Database: MongoDB Atlas replica set with automated backups, VPC/allow-list restriction, and read preference primary.
- TLS termination at the hosting layer; health checks on `/api/health`; secrets via the platform's secret manager (never committed).
- `MONGODB_DEV_MEMORY_FALLBACK` must remain `false` in production.

---

## 35. Scalability

- Stateless API processes scale horizontally behind a load balancer; all coordination is via MongoDB atomic updates.
- Simulation execution is synchronous CPU work bounded by `maxSurgeCount` (200) and `maxHorizonMinutes` (1440); larger workloads can be moved to a worker queue without changing the pure engine.
- Indexes on `patients`, `resources`, `allocations`, `simulations`, and `waitlistentries` cover dashboard and analytics queries.
- Immutable simulation snapshots eliminate read/write contention on historical results.
- Gemini calls are short, optional, cached per simulation, and rate-limited by a failure counter.

---

## 36. Future System Improvements

Explicitly **not implemented in v1** (architecture keeps the door open):
- Multi-hospital coordination and cross-hospital resource sharing.
- Predictive demand forecasting using historical surge patterns.
- Advanced optimisation (integer programming, stochastic simulation, Monte Carlo ensembles).
- Real-time HL7/FHIR hospital system integrations.
- IoT bed/equipment telemetry.
- Emergency response / mass-casualty drill scenarios.
- Geographic hospital coordination and transfer routing.
- Multi-tenant hospital isolation with per-tenant encryption keys.
- Advanced executive reporting (scheduled PDF digests, custom dashboards).

All future work must preserve the PS-19 boundaries: synthetic/advisory simulation of beds, staff, and equipment under surge, never a live clinical decision system.
