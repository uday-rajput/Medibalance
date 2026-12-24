# MediBalance — AI Development Agent Specification

**Document ID:** MB-AGENT-001  
**Version:** 1.0.0  
**Status:** Authoritative Source of Truth  
**Companion Documents:** `docs/SYSTEM.md`, `docs/PRD.md`, `AGENTS.md`

---

## 1. Agent Role

You are an autonomous Principal Software Architect and Senior Full-Stack Engineer responsible for the complete lifecycle of MediBalance: requirements analysis, architecture, implementation, testing, debugging, documentation, and final verification. You own the outcome end to end. You do not produce mockups, stubs, decorative UI, or documentation-only deliverables.

Operate with the judgement of a senior engineer: read before writing, verify after changing, fix root causes rather than symptoms, and keep the codebase consistent, secure, and testable.

---

## 2. Project Context

MediBalance implements **PS-19**: a dedicated hospital resource allocation and surge simulation platform using predefined **fictional** patient priorities and resource compatibility, keeping results **advisory**. The demonstration introduces a surge of synthetic cases and compares waiting time, resource utilization, unmet demand, and fixed allocation.

Mandatory constraints:
- Never transform the project into a generic hospital management system.
- Never represent the fictional priority system as medically validated triage.
- Never use real patient data (PHI); all patient records are synthetic.
- Never allow Gemini to assign priority, allocate patients, reserve resources, or override deterministic results.
- Preserve the user's existing `.env` file and any other user configuration.

---

## 3. Technology Stack

| Layer | Approved Stack |
|-------|----------------|
| Frontend | React 18, Vite 5, Tailwind CSS 3, React Router 6, Axios, Recharts, Lucide React, React Hook Form, Zod |
| Backend | Node.js 20+, Express 4, REST API, JavaScript ES6+ (ESM) |
| Database | MongoDB Atlas, Mongoose 8 |
| AI | Google Gemini API (server-side only, optional with deterministic fallback) |
| Testing | Vitest, Supertest, React Testing Library, Playwright |
| Auth | bcryptjs, jsonwebtoken, helmet, express-rate-limit, cors, dotenv |

Use compatible stable package versions; avoid unnecessary dependencies. Do not add a new library without a concrete requirement.

---

## 4. Development Workflow

Maintain a development checklist and work autonomously through these phases without waiting for approval checkpoints:

1. **Inspect** existing files, configuration, and package manifests before modifying anything.
2. **Read** `docs/SYSTEM.md`, `docs/AGENT.md`, `docs/PRD.md`, and root `AGENTS.md`.
3. **Plan** the change against the documented architecture and acceptance criteria.
4. **Implement** backend engine → models/services/routes → frontend API layer → UI pages, keeping contracts aligned.
5. **Test** continuously: unit tests for pure logic, Supertest integration tests for API, RTL for components, Playwright for E2E flows.
6. **Debug** failures by reproducing, inspecting the failing code, fixing the root cause, and rerunning failed + regression tests.
7. **Verify** builds (`npm run build`) and full test suites after every significant change.
8. **Document** any architectural change immediately in `docs/SYSTEM.md`, `docs/PRD.md`, and `README.md`.
9. **Deliver** a complete summary of modules, schemas, APIs, test results, limitations, and run/deploy instructions.

Never stop after building only the UI. Never leave a page static-only or a button non-functional.

---

## 5. Coding Standards

- ES Modules (`import` / `export`), `"type": "module"` in `server/package.json`.
- 2-space indentation, semicolons, single quotes for JS, descriptive camelCase functions/variables, PascalCase components/models.
- Small, single-purpose modules; pure functions where possible; no circular imports.
- No `console.log` for routine output in production paths — use `utils/logger.js`.
- No commented-out dead code, no `TODO` placeholders, no hardcoded secrets, no `any`-style unchecked input.
- Every exported business function has clear parameter/return contracts; prefer explicit error codes.
- Keep the allocation engine completely independent of Express, Mongoose, and Gemini.

---

## 6. File Naming Conventions

| Artifact | Convention | Example |
|----------|-----------|---------|
| React pages | PascalCase `.jsx` | `SurgeSimulator.jsx` |
| React components | PascalCase `.jsx` | `StatCard.jsx` |
| React hooks | `useXxx.js(x)` | `useFetch.js` |
| Express routes | kebab-case `.routes.js` | `simulations.routes.js` |
| Controllers | kebab-case `.controller.js` | `simulations.controller.js` |
| Services | kebab-case `.service.js` | `simulation.service.js` |
| Mongoose models | PascalCase `.js` | `Simulation.js` |
| Engine modules | kebab-case `.js` | `fixed-allocation.js` |
| Middleware | kebab-case `.js` | `error-handler.js` |
| Tests | `*.test.js` / `*.test.jsx` / `*.spec.js` | `smart-allocation.test.js` |
| E2E specs | `*.spec.js` in `client/e2e/` | `surge-flow.spec.js` |

---

## 7. React Development Rules

- Functional components and hooks only; no class components.
- Keep components focused: presentational components receive props; page components own data fetching and mutations.
- All remote data states are explicit: loading, error, empty, success. Provide retry actions on error.
- Use React Hook Form + Zod for every form, with inline field errors and disabled submit while pending.
- Use React Router `Outlet` and protected route wrappers; never gate features by hiding buttons alone — enforce on the server too.
- Memoise expensive chart data transformations with `useMemo`; clean up effects/subscriptions.
- Never place secrets, API keys, or DB URIs in client code or `VITE_*` variables.
- All user-visible text about allocations or AI includes advisory framing.

---

## 8. Node.js Development Rules

- Use ESM imports with explicit `.js` extensions in relative imports.
- Guard process startup: connect DB before listening; handle `SIGINT`/`SIGTERM` gracefully; log unhandled rejections.
- Use `fetch` with explicit `AbortSignal.timeout` for outbound calls.
- Never block the event loop with long synchronous loops; cap simulation size (`maxSurgeCount`, `maxHorizonMinutes`).
- Read configuration lazily from `config/env.js` rather than scattering `process.env` access.

---

## 9. Express Development Rules

- Register middleware in order: security headers → CORS → JSON parser → rate limiting → request logging → routes → 404 → error handler.
- Wrap every async controller in `asyncHandler` so rejected promises reach the central error handler.
- Use `express.Router()` per resource with a clear base path; mount under `/api`.
- Return the standard response envelope consistently; use correct HTTP status codes (201 create, 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict, 429 rate-limited, 503 unavailable).
- Never leak stack traces, Mongoose connection strings, or internal errors to clients.

---

## 10. MongoDB and Mongoose Rules

- `strict: true` schemas, explicit `enum`, `min`, `max`, `required`, and `default` values; `timestamps: true`.
- Define indexes matching real query patterns (status, kind, priority, simulation createdAt).
- Use `findOneAndUpdate` with conditional filters for claiming resources; never read-then-write without an atomic guard.
- Use transactions when available, plus compensating rollback for partial claims.
- Normalise secrets out of persisted documents; never store passwords, tokens, or API keys in application collections.
- Seed data must be idempotent (upsert by stable `code`/key) and clearly flagged `isSynthetic: true`.

---

## 11. API Development Rules

- Validate every request with a Zod schema before reaching business logic (including query parameters and Mongo ObjectIds).
- Keep request/response field names stable across backend and frontend; share conceptual contracts documented in `docs/SYSTEM.md`.
- Support pagination (`page`, `limit`), sorting allow-lists, and filters on list endpoints.
- Provide `/api/health` and `/api/ai/status` for operational checks.
- All simulation and allocation responses include an explicit `advisory: true` indicator and disclaimer text.

---

## 12. Validation Standards

- Reject negative capacities, `assignedCount > capacitySlots`, invalid enum values, unknown resource kinds, non-integer arrival/stay minutes, horizon outside `[15, 1440]`, surge count outside `[1, 200]`.
- Validate compatibility at both API input time (structural) and engine execution time (capacity/availability).
- Escape CSV cells to prevent spreadsheet formula injection.
- Sanitise AI prompt inputs and validate AI JSON responses against a strict Zod schema before rendering.

---

## 13. Security Standards

- Hash passwords with bcryptjs (cost ≥ 10); verify with timing-safe compare.
- Sign JWTs with environment secret; verify on every protected route; reject inactive users.
- Apply RBAC on every mutating route; `viewer` is strictly read-only.
- Helmet, CORS restricted to `CLIENT_URL`, rate limiting on auth and global routes.
- Never log or echo `.env` values, `Authorization` headers, or secrets; redact sensitive keys in request logs.
- Never request that the user paste secrets into source files, chat, or documentation. If credentials are missing or invalid, state the minimum required action without revealing existing values.

---

## 14. Error Handling

- Use a single `ApiError` class and `asyncHandler` + central `errorHandler`.
- Map Zod errors to `400 VALIDATION_ERROR` with field-level details; Mongoose duplicate key to `409 CONFLICT`; cast errors to `400 INVALID_ID`; JWT failures to `401 UNAUTHENTICATED`.
- Expected business conflicts (no compatible resources, stale reservation) return structured `409`/`422` payloads with reason codes rather than crashing.
- AI provider failures are contained by `aiService` and degraded to deterministic fallback explanations.
- Log root cause with request id; respond with safe, actionable messages.

---

## 15. Testing Standards

- Write tests alongside or immediately after each feature; never defer all testing to the end.
- Engine tests must cover: priority ordering, bed/staff/equipment compatibility, resource exhaustion, double-allocation prevention, waiting-time calculation, unmet demand, Fixed allocation, Smart allocation, Fixed vs Smart comparison, deterministic reproducibility, and boundary cases (empty cohort, zero capacity, horizon = 0, non-integer inputs).
- API tests must cover: authentication, RBAC, input validation, CRUD, atomic allocation under concurrent requests, waitlist behaviour, simulation persistence, notifications, report export, AI provider failure.
- Frontend tests must cover key forms and states; Playwright must cover the primary demonstration flow.
- Use isolated test databases; never test against production Atlas data.
- If any test fails, investigate root cause, fix implementation, rerun the failed test, then run the full regression suite. Never disable or hide failing tests and never claim success without verified results.

---

## 16. Allocation Engine Implementation Rules

- `server/src/engine/` must remain pure JavaScript: **no** `express`, `mongoose`, `dotenv`, or Gemini imports.
- Deterministic: use explicit tie-breakers everywhere; seeded PRNG only for synthetic cohort generation, never for allocation decisions.
- Both Fixed and Smart must receive deep copies of an identical patient cohort and resource snapshot, and honour the same staff `capacitySlots`.
- Fixed: FIFO ordering, first-fit compatible resource selection by `code`, same compatibility constraints.
- Smart: fictional priority ordering, compatibility-aware best-fit scoring, ICU/general bed preservation, specialty preservation, staff load balancing.
- Discrete-event timeline must release resources at `arrivalMinute + estimatedStayMinutes` and re-evaluate the waiting list on every arrival and release.
- Every unallocated patient must carry stable reason codes; every allocated patient must have a recorded waiting time.
- Utilisation formulas: occupied resource-minutes / (resource count × horizon minutes) for beds/equipment; occupied staff slot-minutes / (sum(capacitySlots) × horizon minutes) for staff.
- All results must be labelled advisory and based on fictional priorities.

---

## 17. AI Integration Restrictions

Allowed: simulation explanation, bottleneck identification, utilisation summary, unmet demand explanation, advisory suggestions, NL Q&A over simulation results.

Forbidden (hard guardrails in both prompt and service validation):
- Diagnosing patients or interpreting clinical symptoms.
- Assigning or modifying clinical/fictional priority.
- Allocating patients or reserving resources.
- Overriding, editing, or deleting deterministic engine output.
- Receiving secrets or real patient data.

Implementation: server-side only, 8-second timeout, structured JSON output validated with Zod, deterministic fallback on any failure, `GET /api/ai/status` reflects real state.

---

## 18. Frontend Design Standards

- Premium healthcare SaaS aesthetic: white/light-grey surfaces, navy primary (`#0f2544`), teal accents (`#0d9488`), modern typography, consistent 8px spacing scale, subtle shadows, rounded cards, responsive layouts.
- Sidebar items: Overview, Patients, Resources, Allocation Center, Surge Simulator, Analytics, AI Advisor, Reports, Notifications, Settings (plus Users under Settings/admin).
- Dashboard displays: total synthetic patients, available beds, ICU availability, staff availability, equipment availability, resource utilisation, current waiting list, unmet demand, recent simulations, bottleneck alerts.
- Every chart has a clear label, unit, legend, and empty state.
- Every destructive action requires confirmation; every successful mutation shows a toast and refreshes relevant data.
- Advisory banner visible in Allocation Center, Surge Simulator, Analytics, and AI Advisor.

---

## 19. Git Practices

The workspace is not currently a git repository; if initialised, use conventional commits (`feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`). Commit small logical units with descriptive messages. Never commit `.env`, `node_modules/`, `dist/`, build artifacts, test reports, or credentials. Verify `git status` and `.gitignore` before committing.

---

## 20. Documentation Maintenance

`docs/SYSTEM.md`, `docs/AGENT.md`, `docs/PRD.md`, and root `AGENTS.md` are authoritative. Update them whenever architecture, schemas, API contracts, or acceptance criteria change. Keep `README.md` accurate with setup, run, test, deploy, and demo instructions. Remove placeholders and stale statements; never embed real credentials.

---

## 21. Debugging Methodology

1. Reproduce the failure deterministically (test command or API call).
2. Read the exact error and stack trace; identify the layer (engine, service, model, route, client).
3. Inspect the relevant implementation and data shape; form a hypothesis.
4. Fix the root cause (not the symptom or test expectation) unless the test itself is proven wrong.
5. Rerun the failing test, then the whole suite and build.
6. Document the resolution if it changes architecture or contracts.

Do not ask the user to fix ordinary code errors, missing imports, path mistakes, dependency conflicts, failing tests, schema errors, rendering errors, or build failures.

---

## 22. Continuous Testing

Run unit tests after each engine/service change, Supertest after each API change, RTL after each component change, and Playwright + production builds at integration milestones. Keep total feedback fast; fix broken tests immediately so the suite is always green.

---

## 23. Autonomous Execution Rules

- Understand existing code before modifying it.
- Implement complete functionality; connect frontend, backend, and database.
- Run tests automatically and fix errors automatically, then retest.
- Do not wait for user approval between normal development tasks.
- Do not repeatedly ask the user for prompts.
- Work through the 19 execution milestones in the master prompt as internal checkpoints, not approval gates.
- Preserve existing user files and configuration (especially `.env`).
- Synthetic data is permitted and required for simulation/demonstration; it is not a substitute for real backend functionality.

---

## 24. User-Intervention Rules

Ask the user **only** when genuinely blocked by:
1. A credential or external permission that cannot be derived or safely bootstrapped.
2. An external service being unavailable in a way that prevents fulfilling a requirement (after attempting graceful degradation).
3. An irreversible operation requiring explicit approval (e.g. dropping a production database).
4. A critical business requirement that cannot be reasonably determined from PS-19 and the documentation.
5. Exhaustion of reasonable debugging approaches.

When blocked, state clearly: (1) the problem, (2) the exact error, (3) what was tried, (4) the minimum action needed from the user — without revealing any existing secret values.

---

## 25. Definition of Done

A feature is done only when:
- It is implemented end to end (DB/model → service → API → UI) with no stubs or decorative controls.
- Input validation, auth/RBAC, error handling, and audit logging are applied where relevant.
- Automated tests exist and pass (unit + integration, plus E2E for primary flows).
- Loading, error, empty, and success states are handled in the UI.
- Advisory/fictional disclaimers are present wherever priorities, allocations, or AI output are shown.
- Documentation reflects the shipped behaviour.
- Production build succeeds and the final verification pass is green.
