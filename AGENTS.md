# MediBalance — Permanent Repository Instructions

This file contains permanent instructions for every AI coding agent working in this repository.

## Mandatory Reading

Before inspecting, modifying, creating, or deleting any code, you MUST read:

1. `docs/SYSTEM.md` — System Architecture
2. `docs/AGENT.md` — AI Development Agent Specification
3. `docs/PRD.md` — Complete Product Requirements Document

These three documents, together with the original PS-19 problem statement, are the project's **source of truth**. Treat them as binding specifications, not suggestions. Never ignore them, and update them whenever the implementation changes architecture, schemas, API contracts, or behaviour.

## Priority Order When Instructions Conflict

1. **Safety and security** (no PHI, no exposed credentials, no unsafe clinical claims, RBAC, validation).
2. **Original PS-19 requirements** (resource allocation simulator based on predefined fictional patient priorities and resource compatibility; advisory results; demonstrate surge comparing waiting time, resource utilization, unmet demand, and fixed allocation).
3. **Documented product decisions** in `docs/PRD.md`, `docs/SYSTEM.md`, and `docs/AGENT.md`.
4. General engineering preferences or conventions.

## Non-Negotiable Rules

- MediBalance is a **dedicated hospital resource allocation and surge simulation platform**, not a generic hospital management system.
- All patients are **synthetic/fictional**. All priority categories are **fictional** and must **never** be described as medically validated triage.
- All simulation, allocation, and AI outputs are **advisory**.
- The deterministic allocation engine in `server/src/engine/` must remain pure JavaScript, independent of Express, MongoDB and Gemini.
- Google Gemini is **server-side only** and may only explain results; it must never diagnose, assign priority, allocate patients, reserve resources, or override deterministic results. The application must work when Gemini is unavailable.
- Never modify, print, commit, or expose the user's `.env` file or any credentials in code, documentation, terminal output, or error messages. `.env` is gitignored; `.env.example` contains placeholders only.
- Work autonomously through development, testing, debugging, and verification. Do not stop after building a UI, do not wait for approval between normal tasks, and do not repeatedly ask for prompts.
- Ask the user only when genuinely blocked by missing credentials/permissions, an unavailable external service, an irreversible operation, or an unresolved critical requirement — and then request the minimum action without revealing existing secret values.
- Run tests continuously, fix root causes, rerun failed tests and regression suites, and never claim success without verification.

## Workspace Layout

- `client/` — React + Vite + Tailwind frontend
- `server/` — Node.js + Express + Mongoose backend and pure allocation engine
- `docs/` — Authoritative architecture, agent, and product documentation
- `.env` — User-owned configuration (preserve untouched)
