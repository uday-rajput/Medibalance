# MediBalance — PS-19 Hospital Resource Allocation & Surge Simulation Platform

MediBalance is a **dedicated hospital resource allocation and surge simulation platform** built for the PS-19 problem statement. It compares two deterministic allocation strategies — **Fixed** (FIFO + first-fit) and **Smart** (predefined fictional priority weights + compatibility-preserving best-fit) — over the same synthetic surge cohort, and reports **waiting time, resource utilisation, unmet demand, and fixed allocation** differences.

> **Advisory simulation only.** All patients are synthetic/fictional. All priority categories are fictional and are **not medically validated triage**. All allocation, simulation, analytics, and AI outputs are advisory and must never be used for clinical decisions. Google Gemini may only explain deterministic results; it never diagnoses, assigns priority, allocates patients, reserves resources, or overrides results. The application works fully when Gemini is unavailable.

## Documentation (Source of Truth)

- [`docs/SYSTEM.md`](docs/SYSTEM.md) — system architecture, schemas, concurrency, API map, AI guardrails, deployment
- [`docs/AGENT.md`](docs/AGENT.md) — AI development agent specification and engineering rules
- [`docs/PRD.md`](docs/PRD.md) — complete product requirements and acceptance criteria
- [`AGENTS.md`](AGENTS.md) — permanent repository instructions

## Stack

- **Client:** React 18, Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide React, React Hook Form, Zod
- **Server:** Node.js, Express, REST, Mongoose (MongoDB Atlas), server-side Google Gemini via the Generative Language REST API with Zod validation
- **Engine:** pure JavaScript deterministic discrete-event simulator in `server/src/engine/` (no Express, MongoDB or Gemini dependencies)
- **Tests:** Vitest, Supertest, React Testing Library, Playwright

## Prerequisites

- Node.js 20+ and npm 10+
- MongoDB Atlas connection string (or a local MongoDB instance)
- Optional: Google Gemini API key for server-side explanations

## Setup

1. Install dependencies in all three workspaces:

   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```

2. Configure the root `.env` (never commit or share it). Copy placeholders from `.env.example`:

   ```bash
   cp .env.example .env
   ```

   Required/optional variables:

   | Variable | Purpose |
   |----------|---------|
   | `MONGODB_URI` | MongoDB Atlas connection string |
   | `JWT_SECRET` | Long random secret (required in production; ephemeral random secret in development with a warning) |
   | `GEMINI_API_KEY` | Optional; enables server-side Gemini explanations |
   | `GEMINI_MODEL` | Defaults to `gemini-flash-latest` |
   | `PORT` | API port (default `5000`) |
   | `CLIENT_URL` | Allowed CORS origin (default `http://localhost:5173`) |
   | `MONGODB_DEV_MEMORY_FALLBACK` | `true` enables an ephemeral in-memory MongoDB **in development only** when Atlas is unreachable; must stay `false` in production |
   | `MONGODB_TEST_URI` | Optional override for isolated test database |

   On npm 11, approve the postinstall scripts if prompted (`esbuild`, `mongodb-memory-server`), or run `npm install-scripts approve ...` followed by `npm rebuild ...` in each workspace.

3. Start development servers:

   ```bash
   npm run dev
   ```

   - API: `http://localhost:5000` (`GET /api/health`)
   - Web: `http://localhost:5173` (Vite proxies `/api` to the API)

4. Seed demo data (optional — the login page can bootstrap demo accounts and inventory on first sign-in):

   ```bash
   npm run seed
   ```

## Demo Accounts

App-level seeded demo accounts (not `.env` secrets):

| Role | Email | Password | Permissions |
|------|-------|----------|-------------|
| Admin | `admin@medibalance.local` | `MediBalance@2026` | Full access: settings, priority policy, user management |
| Analyst | `analyst@medibalance.local` | `Analyst@2026` | Simulations, allocations, reports, AI explanations |
| Viewer | `viewer@medibalance.local` | `Viewer@2026` | Read-only dashboards and reports |

The **Show local demo credentials** button on the login page can fill these credentials directly.

## Recommended Demo Walkthrough

1. Sign in as Admin and review **Overview** KPIs, inventory, and advisory banners.
2. Open **Patients → Generate Cohort** to create a reproducible synthetic patient cohort from a seed.
3. Open **Allocation Center** to make an atomic advisory reservation (or add a synthetic case to the waiting list with structured reason codes).
4. Open **Surge Simulator**, choose a preset (`moderate_surge`, `severe_surge`, `icu_surge`, `staff_shortage`, `equipment_shortage`), set surge count and seed, and run **Fixed vs Smart**.
5. Compare **Waiting Time**, **Resource Utilisation**, **Unmet Demand**, and **Reason Codes** in the simulator and **Analytics**.
6. Open **AI Advisor** for a grounded explanation of the selected simulation (Gemini when configured/available, otherwise deterministic rule-based fallback).
7. Export CSV, HTML or JSON reports in **Reports**, and review bottleneck notices in **Notifications**.
8. In **Settings**, adjust hospital alert thresholds, activate a new version of the **fictional priority policy**, or manage users and RBAC.

## Tests & Build

```bash
npm test              # server (engine + API) and client (RTL component) unit/integration suites
npm run test:e2e      # Playwright browser E2E (requires `npx playwright install chromium` once)
npm run build         # production client build
```

Playwright starts the API and Vite dev server automatically. To avoid a 5-second Atlas timeout during local verification when Atlas is unreachable, set `MONGODB_DEV_MEMORY_FALLBACK=true` (development only).

## Architecture Highlights

- **Shared compatibility rules:** bed type, ICU qualification for staff, and equipment capability; both strategies use the same compatibility engine.
- **Atomic live allocation:** conditional MongoDB claims (`status: 'available' → 'occupied'` for beds/equipment, `$expr: assignedCount < capacitySlots` with `$inc` for staff), compensating rollback, waitlisting with reason codes, and optional waitlist promotion on release.
- **Surge simulation:** scenario presets apply identical capacity adjustments to a cloned snapshot for both strategies; live inventory is never mutated. Discrete-event timeline over `0..horizonMinutes`, with release at `arrivalMinute + estimatedStayMinutes`.
- **Deterministic engine:** pure JavaScript in `server/src/engine/`, fixed-seed PRNG, no duplicate assignments, structured reason codes, and advisory disclaimers.
- **Security:** JWT auth, RBAC (`admin`, `analyst`, `viewer`), Helmet, CORS allow-list, rate limiting, Zod validation, structured redacted logs, and no PHI or secrets in client bundles, docs, logs, or error messages.
