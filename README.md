# `regen-ops` — Regenerative Software PoC

A working **Incident & Runbook Ops Hub** built as a **Turborepo + pnpm + TypeScript + React Router v8 SSR** monorepo designed to test **regenerative software** architecture in practice: durable specifications, explicit deletion boundaries, conserved UI primitives, black-box evaluation oracles, and automated **burn → recreate → verify → compare** workflows.

Inspired by Chad Fowler's essays on regenerative software and his ACM talk *"An Architectural Approach to Regenerative Software"*.

> **New here?** Read **[How It Works — Step-by-Step Visual & Architecture Guide](./docs/HOW_IT_WORKS.md)** for a plain-English walkthrough with Mermaid architecture graphs, runtime sequence diagrams, and real `gen-1` vs. `gen-2` screenshots.

---

## Architecture: What Can & Cannot Be Deleted

All deletion boundaries are machine-declared in [`regen.manifest.json`](./regen.manifest.json) and mechanically enforced by `pnpm regen:check-boundaries` and ESLint conservation rules in [`eslint.config.mjs`](./eslint.config.mjs).

### Protected Conservation Layer (NEVER Deleted by Regeneration)

| Path | Role | Purpose |
| :--- | :--- | :--- |
| `regen.manifest.json` | Boundary Manifest | Machine-readable Protected vs. Disposable zone map and allowed import lists |
| `AGENTS.md` | Agent Constitution | Operating constraints for coding agents regenerating disposable grains |
| `eslint.config.mjs` | Conservation Guardrail | Custom ESLint rules banning raw form tags, inline styles, rogue colors, and boundary leaks |
| `specs/` | Canonical Specifications | Behavioral intent, state machines, SLA rules, and UX contracts that outlive code |
| `packages/contracts` | Boundary Contracts | GraphQL SDL, OpenSearch index mappings & DTOs, `FeatureGrainModule` TS interfaces, Zod validators, deterministic seed data |
| `packages/design-system` | UI Conservation Layer | Tailwind CSS v4 `@theme` semantic tokens, Radix accessible primitives, WCAG tests |
| `packages/evals` | Evaluation Oracles | 4-pillar black-box Vitest + `fast-check` invariants, `axe-core` WCAG 2.1 AA, Playwright E2E, query telemetry & advisory screenshots |
| `packages/provenance` | Provenance Ledger | SHA-256 protected-layer digests, conceptual mass analyzer, `.regen/` run storage & comparison diffs |
| `packages/regen-cli` | Regeneration Toolchain | `check-boundaries`, `snapshot`, `burn`, `run` (manual / Gemini CLI / Gemini API), `verify`, `compare` |
| `apps/mock-graphql` | Mock GraphQL Backend | GraphQL Yoga HTTP server (`:4001`) enforcing domain invariants and synchronously indexing into `mock-opensearch` over HTTP |
| `apps/mock-opensearch` | Mock OpenSearch Backend | Zero-Docker OpenSearch REST simulator (`:9200`) with BM25 relevance, `terms`/`date_histogram` aggs, highlights, `_doc`, `_bulk`, `/__test/reset` |
| `apps/web` | Thin Router Shell | React Router v8 SSR Framework shell with built-in v8 `middleware`, `/design-system`, `/provenance`, and ~20-line route adapters |

### Disposable Regenerative Layer (Explicitly Burnable Feature Grains)

| Grain | Burnable Directory | Route | Backends Exercised |
| :--- | :--- | :--- | :--- |
| `incident-search` | `packages/features/incident-search/src` | `/` | OpenSearch BM25 full-text search, facets, highlights, pagination + GraphQL `createIncident` |
| `incident-workbench` | `packages/features/incident-workbench/src` | `/incidents/:incidentId` | GraphQL detail & 6 lifecycle/command mutations (SEV1 postmortem governance, reopen rules, SLA recalculation, live OpenSearch sync) + OpenSearch runbook recommendations |
| `ops-insights` | `packages/features/ops-insights/src` | `/insights` | OpenSearch `terms` & `date_histogram` aggregations joined with GraphQL service ownership |

---

## Quick Start

```bash
pnpm install
pnpm dev
```

Services started by `pnpm dev`:
- **Web App (React Router v8 SSR)**: `http://127.0.0.1:5173`
  - `/` — Incident Directory (`incident-search`)
  - `/incidents/INC-1001` — Incident Workbench (`incident-workbench`)
  - `/insights` — Operations Insights (`ops-insights`)
  - `/design-system` — Protected UI Conservation Layer showcase
  - `/provenance` — Boundary map & `gen-1` vs. `gen-2` comparison viewer with advisory screenshots
- **Mock GraphQL (GraphQL Yoga)**: `http://127.0.0.1:4001/graphql`
- **Mock OpenSearch (REST + BM25)**: `http://127.0.0.1:9200`

---

## Running the Deletion Test (Burn → Recreate → Verify → Compare)

```bash
# 1. Verify all boundaries, import graphs, and UI conservation rules
pnpm regen:check-boundaries

# 2. Capture a baseline provenance snapshot (all 4 hard gates + telemetry + screenshot)
pnpm regen:snapshot incident-workbench --label gen-1

# 3. Burn ONLY the disposable grain's src/ and compile an isolated regeneration brief
#    (refuses any protected path; locks SHA-256 digests of all protected files)
pnpm regen:burn incident-workbench

# 4. Regenerate strictly inside packages/features/incident-workbench/src/
#    using ONLY .regen/briefs/incident-workbench.md:
pnpm regen:run incident-workbench --driver manual       # Manual / any coding agent (default)
pnpm regen:run incident-workbench --driver gemini-cli   # Google Gemini CLI (subscription OAuth)
GEMINI_API_KEY=... pnpm regen:run incident-workbench --driver gemini-api

# 5. Verify all hard gates + Fallow + React Doctor health & record gen-2 provenance
pnpm regen:verify incident-workbench --label gen-2

# 6. Generate side-by-side comparison report (gates, conceptual mass, Fallow, React Doctor, query telemetry, screenshots)
pnpm regen:compare incident-workbench gen-1 gen-2

# Standalone codebase health audits (Fallow + React Doctor)
pnpm health:fallow
pnpm health:react-doctor
```

---

## Live Deletion-Test Proof Included in This Repo

See [`.regen/comparisons/incident-workbench-gen-1-vs-gen-2.md`](./.regen/comparisons/incident-workbench-gen-1-vs-gen-2.md) (or open `/provenance` when running the app) for the verified `gen-1` vs. `gen-2` comparison proving:
- Identical protected-layer SHA-256 digest (zero drift in specs, contracts, design system, evals, mocks, or router shell)
- 100% pass rate on all 4 hard gates (boundaries, TypeScript, ESLint UI conservation, Vitest + `fast-check` property invariants, Playwright E2E + `axe-core` WCAG 2.1 AA)
- Independent internal architecture with tracked conceptual mass, GraphQL/OpenSearch query counts, and side-by-side visual snapshots.
