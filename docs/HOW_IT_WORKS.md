# How `regen-ops` Works — Step-by-Step Visual & Architecture Guide

A plain-English visual walkthrough of how **regenerative software** works in this repository: what stays permanent, what can be deleted and rebuilt safely, how React Router v8 + GraphQL + OpenSearch fit together, and what happened when we burned and regenerated `incident-workbench` blind.

---

## Step 1 — The Big Idea: Keep the Rules, Make the Code Replaceable

Normally, deleting code feels terrifying because the rules, bug fixes, and tribal knowledge only live inside old files. Regenerative software flips that model: we move the **specifications, contracts, design system, and automated tests** into a permanent foundation so feature code becomes disposable — you can wipe it and grow a fresh implementation anytime.

```mermaid
flowchart LR
  subgraph Old["Traditional Software"]
    O1["Old Feature Code + Hidden Hacks"]
    O2["Tangled UI + Forgotten Edge Cases"]
    O3["Deleting = Losing System Knowledge"]
    O1 --> O2 --> O3
  end

  subgraph New["Regenerative Software (regen-ops)"]
    N1["Disposable Feature Code (Safe to rm -rf)"]
    N2["Permanent Specs + Contracts + Design Kit + Oracles"]
    N3["Deleting = Boring & Safe"]
    N1 -->|"plugs into"| N2
    N2 --> N3
  end

  Old -.->|"invert what is permanent"| New
```

---

## Step 2 — Draw a Hard Line: Permanent Foundation vs. Replaceable Rooms

Think of the monorepo like a house, declared in [`regen.manifest.json`](../regen.manifest.json):

- **Protected Conservation Layer (Permanent Foundation — NEVER Deleted)**: Blueprints (`specs/`), wall outlets (`@regen-ops/contracts`), UI LEGO kit (`@regen-ops/design-system`), building inspectors (`@regen-ops/evals`, `eslint.config.mjs`), provenance ledger (`@regen-ops/provenance`), thin router shell (`apps/web`), and mock backends (`apps/mock-graphql`, `apps/mock-opensearch`).
- **Disposable Regenerative Layer (Replaceable Rooms — Explicitly Burnable)**: Three vertical feature packages inside `packages/features/*` (`incident-search`, `incident-workbench`, `ops-insights`).

If you try to burn a protected folder (for example, `pnpm regen:burn packages/contracts`), the CLI refuses with exit code `1`.

```mermaid
flowchart TD
  subgraph Shell["Protected Web Shell (apps/web · React Router v8.5.3 SSR)"]
    Root["root.tsx + v8 boundaryMiddleware"]
    R1["routes/incident-search.tsx (~25 lines)"]
    R2["routes/incident-workbench.tsx (~25 lines)"]
    R3["routes/ops-insights.tsx (~20 lines)"]
    Showcase["/design-system & /provenance"]
    Root --> R1
    Root --> R2
    Root --> R3
    Root --> Showcase
  end

  subgraph Disposable["Disposable Feature Grains (packages/features/* · BURNABLE src/)"]
    F1["@regen-ops/feature-incident-search (Route /)"]
    F2["@regen-ops/feature-incident-workbench (Route /incidents/:id)"]
    F3["@regen-ops/feature-ops-insights (Route /insights)"]
  end

  subgraph Conservation["Protected Conservation Layer (SHA-256 Locked · NEVER Deleted)"]
    Specs["specs/ (Intent & Invariants)"]
    Contracts["@regen-ops/contracts (GraphQL SDL, OpenSearch DTOs, Grain Interface)"]
    DS["@regen-ops/design-system (Tailwind v4 Tokens, Radix Primitives)"]
    Manifest["regen.manifest.json + eslint.config.mjs"]
  end

  subgraph Backends["Protected Mock Backends (Zero-Docker HTTP)"]
    GQL["apps/mock-graphql (GraphQL Yoga :4001)"]
    OS["apps/mock-opensearch (REST + BM25 :9200)"]
  end

  subgraph Harness["Protected Evaluation & Provenance Harness"]
    CLI["@regen-ops/regen-cli (burn, run, verify, compare)"]
    Evals["@regen-ops/evals (Vitest, fast-check, Playwright, axe-core)"]
    Prov["@regen-ops/provenance (.regen/runs & comparisons)"]
    Health["Fallow 3.53 + React Doctor 0.9.23"]
  end

  R1 -->|"FeatureGrainModule contract"| F1
  R2 -->|"FeatureGrainModule contract"| F2
  R3 -->|"FeatureGrainModule contract"| F3

  F1 --> Contracts
  F2 --> Contracts
  F3 --> Contracts
  F1 --> DS
  F2 --> DS
  F3 --> DS

  Specs -.->|"defines rules for"| Contracts
  Root -->|"HTTP GraphQLClient"| GQL
  Root -->|"HTTP OpenSearchClient"| OS
  GQL -->|"Sync HTTP PUT /incidents/_doc/:id"| OS

  CLI --> Manifest
  CLI --> Prov
  CLI --> Evals
  CLI --> Health
  CLI -.->|"rm -rf src/ ONLY"| Disposable
  Evals -.->|"black-box tests"| Shell
  Showcase --> DS
  Showcase --> Prov
```

> **Boundary rule**: Disposable feature grains have **zero** imports between one another, **zero** imports from `apps/*`, and **zero** imports from `packages/evals`. Deleting any grain leaves one clean TypeScript seam (`FeatureGrainModule`).

---

## Step 3 — Why Rebuilt Screens Still Match: The Locked Design Kit

If a person or AI rewrites a screen from scratch, it could easily invent inconsistent colors, broken spacing, or inaccessible buttons.

In `regen-ops`, [`@regen-ops/design-system`](../packages/design-system) acts as the **UI Conservation Layer**, mechanically enforced by custom `regen-conservation/*` rules in [`eslint.config.mjs`](../eslint.config.mjs):

| Allowed inside `packages/features/*` | Automatically Blocked by ESLint |
| :--- | :--- |
| Conserved primitives: `Button`, `Badge`, `Card`, `Input`, `Textarea`, `Select`, `HiddenField`, `Alert`, `Dialog`, `Tabs`, `FacetGroup`, `DataTable`, `StatTile`, `ProgressBar`, `HighlightedText`, `EmptyState` | Raw `<button>`, `<input>`, `<select>`, `<textarea>` JSX elements |
| Semantic Tailwind v4 tokens (`bg-surface-panel`, `text-ink-primary`, `text-accent-primary`, etc.) | Inline `style={{ ... }}` props |
| Imports listed in `regen.manifest.json` (`allowedImports`) | Hardcoded `#hex`, `rgb()`, `hsl()`, or raw palette utilities (`bg-red-500`, `bg-[#...]`) |

Inspect every conserved token and component live at `/design-system`.

---

## Step 4 — How the Live App Runs (React Router v8 + GraphQL + OpenSearch)

React Router v8 (`8.5.3`, SSR Framework Mode) acts as a thin front door:
1. Built-in v8 **`boundaryMiddleware`** (`apps/web/app/context/boundary.server.ts`) reads the active responder persona cookie (`oncall-alice`, `sre-bob`, `lead-carol`), creates typed `graphqlClient` and `opensearchClient` instances, attaches a per-request telemetry collector, and emits `x-regen-graphql-calls`, `x-regen-opensearch-calls`, and `x-regen-telemetry` HTTP headers automatically.
2. **GraphQL (`apps/mock-graphql`, `:4001`)** is the **Rulebook**: it enforces domain invariants (state machine, SEV-1 governance, SLA targets) and synchronously pushes every mutation into OpenSearch via real HTTP `PUT /incidents/_doc/:id`.
3. **OpenSearch (`apps/mock-opensearch`, `:9200`)** is the **Search Engine**: in-memory BM25 full-text search, faceted `terms` and `date_histogram` aggregations, and `<em>` snippet highlights.

```mermaid
sequenceDiagram
  participant Browser as Browser
  participant MW as RR v8 boundaryMiddleware
  participant Adapter as Thin Route Adapter (apps/web)
  participant Grain as Disposable incident-workbench
  participant GQL as apps/mock-graphql (:4001)
  participant OS as apps/mock-opensearch (:9200)

  Note over Browser,OS: 1. SSR Page Load (Budget <= 2 backend calls)
  Browser->>MW: GET /incidents/INC-1001 (cookie: regen_actor=lead-carol)
  MW->>Adapter: context.set(boundaryContext, { graphqlClient, opensearchClient, actor })
  Adapter->>Grain: incidentWorkbenchGrain.load({ request, params, ctx })
  Grain->>GQL: 1 batched GraphQL query (incident + responders + runbooks)
  GQL-->>Grain: Canonical incident, service, timeline, linked runbooks
  Grain->>OS: 1 POST /runbooks/_search (BM25 recommendations)
  OS-->>Grain: Top 5 matching runbooks
  Grain-->>Adapter: View renders @regen-ops/design-system primitives
  MW-->>Browser: SSR HTML + headers (x-regen-graphql-calls: 1, x-regen-opensearch-calls: 1)

  Note over Browser,OS: 2. Governance-Enforced Mutation + Live OpenSearch Sync
  Browser->>MW: POST /incidents/INC-1001 (intent=transition-status, target=RESOLVED, postmortem)
  MW->>Adapter: Forward x-regen-actor-id: lead-carol
  Adapter->>Grain: incidentWorkbenchGrain.act({ request, params, ctx })
  Grain->>GQL: mutation transitionIncidentStatus
  GQL->>GQL: validateStatusTransition() checks LEAD/commander + postmortem >= 20 chars
  GQL->>OS: Real HTTP PUT /incidents/_doc/INC-1001 (status: RESOLVED)
  OS-->>GQL: 200 updated
  GQL-->>Grain: Updated incident
  Grain-->>Browser: Revalidate + conserved Alert (Directory immediately shows RESOLVED)
```

### Enforced Domain State Machine (`@regen-ops/contracts`)

These rules survive every regeneration because they live in `specs/` and `@regen-ops/contracts` — and are fuzzed by `fast-check`:

```mermaid
stateDiagram-v2
  [*] --> OPEN: createIncident (Syncs to OpenSearch)
  OPEN --> INVESTIGATING: Valid transition
  INVESTIGATING --> MITIGATED: Valid transition
  INVESTIGATING --> RESOLVED: SEV1 requires Commander or LEAD + Postmortem >= 20 chars
  MITIGATED --> INVESTIGATING: Re-escalate investigation
  MITIGATED --> RESOLVED: SEV1 requires Commander or LEAD + Postmortem >= 20 chars
  RESOLVED --> INVESTIGATING: Requires reopenReason >= 10 chars
  RESOLVED --> CLOSED: SEV1 requires Commander or LEAD + Postmortem >= 20 chars
  CLOSED --> [*]: Terminal state (all outgoing transitions rejected)
```

---

## Step 5 & 6 — Burning a Feature & Passing the 6 Automated Inspectors

When you run `pnpm regen:burn <grain>`, three things happen automatically:
1. **Lock Foundation**: SHA-256 hashes of all 95 protected files are written to `.regen/protected-lock.json`.
2. **Wipe Feature Code**: ONLY `packages/features/<grain>/src/` is deleted.
3. **Compile Clean Brief**: `.regen/briefs/<grain>.md` bundles ONLY surviving specs, GraphQL SDL, OpenSearch DTOs, `FeatureGrainModule` contracts, and `@regen-ops/design-system` docs — zero old code.

You can then regenerate manually (`--driver manual`, default), with Gemini CLI (`--driver gemini-cli`), or via Gemini API (`--driver gemini-api`). New code is accepted **only** when `pnpm regen:verify` passes all 6 automated gates:

```mermaid
flowchart LR
  Snap["1. pnpm regen:snapshot (gen-1 baseline + PNG)"]
  Burn["2. pnpm regen:burn (Lock 95 SHA-256 hashes · rm -rf src/)"]
  Brief["3. Compile .regen/briefs/ (ONLY specs + contracts + DS API)"]

  subgraph Drivers["4. Pluggable Regeneration (Zero Old Code / Git Access)"]
    D1["--driver manual (Human or any agent)"]
    D2["--driver gemini-cli (Gemini OAuth)"]
    D3["--driver gemini-api (@google/genai)"]
  end

  subgraph Gates["5. pnpm regen:verify (6 Automated Oracles)"]
    G1["1. Boundaries & SHA-256 Lock"]
    G2["2. TypeScript 7.0.2 Strict"]
    G3["3. ESLint UI Conservation"]
    G4["4. Vitest + fast-check Fuzzing"]
    G5["5. Fallow + React Doctor"]
    G6["6. Playwright E2E + axe WCAG"]
    G1 --> G2 --> G3 --> G4 --> G5 --> G6
  end

  Compare["6. pnpm regen:compare (gen-1 vs gen-2 JSON, MD & /provenance)"]

  Snap --> Burn --> Brief
  Brief --> D1
  Brief --> D2
  Brief --> D3
  D1 --> G1
  D2 --> G1
  D3 --> G1
  G6 -->|"All Pass -> Unlock & Save Provenance"| Compare
  G6 -.->|"Any Fail -> Refine inside burnDir only"| D1
```

---

## Step 7 — Real Proof Included in This Repo (`gen-1` vs. `gen-2`)

We ran this exact loop on `incident-workbench`: tagged `gen-1-baseline`, burned `packages/features/incident-workbench/src/`, and rebuilt `gen-2` using a context-isolated agent reading **only** [`.regen/briefs/incident-workbench.md`](../.regen/briefs/incident-workbench.md) and [`AGENTS.md`](../AGENTS.md).

Full report: [`.regen/comparisons/incident-workbench-gen-1-vs-gen-2.md`](../.regen/comparisons/incident-workbench-gen-1-vs-gen-2.md).

```mermaid
xychart-beta
  title "incident-workbench: gen-1 (monolithic) vs gen-2 (isolated regeneration)"
  x-axis ["React Doctor (0-100)", "Max File LOC", "Load Time (ms)"]
  y-axis "Score / Lines / Milliseconds" 0 --> 900
  bar [79, 438, 845]
  bar [100, 199, 506]
```

| Metric | `gen-1` (burned) | `gen-2` (blind rebuild, live on `main`) | Delta |
| :--- | ---: | ---: | :--- |
| Protected Layer SHA-256 Digest (95 files) | `770ead3ef6d178a3` | `770ead3ef6d178a3` | **0 protected files drifted** |
| Hard Gates (Boundaries, TS 7, ESLint, Vitest + `fast-check`, Playwright + `axe` WCAG) | PASS | PASS | **6/6 PASS** |
| **React Doctor Score** | `79/100` (3 warnings) | **`100/100`** (0 warnings) | **+21** |
| **Fallow Dead Code / Complexity Hotspots / Dupes** | `1` / `2` / `0` | **`0` / `0` / `0`** | **-1 / -2 / 0** |
| Source Files / Max Single-File LOC | `5` / `438` | `11` / **`199`** | `+6` / **-239 LOC** |
| Backend Calls / Route Load | `1` GQL + `1` OS | `1` GQL + `1` OS | `0` (within budget) |
| SSR Route Load Duration | `844.75ms` | **`506.01ms`** | **-338.74ms** |

### Visual Comparison: Same Design System, Independent Architecture

Notice how `gen-2` independently invented a dedicated **SLA Compliance card with a progress bar**, inline header tags, and 6 modular subcomponents — while staying 100% visually coherent with the conserved design system:

| `gen-1` (Baseline — Burned) | `gen-2` (Blind Isolated Rebuild — Live on `main`) |
| :---: | :---: |
| ![incident-workbench gen-1](../.regen/runs/incident-workbench/screenshots/gen-1.png) | ![incident-workbench gen-2](../.regen/runs/incident-workbench/screenshots/gen-2.png) |

---

## Try Burning a Grain Yourself

```bash
pnpm install

# Burn a disposable room (e.g. incident-search or ops-insights)
pnpm regen:burn incident-search

# Option A: Regenerate manually (or point any coding agent at .regen/briefs/incident-search.md)
pnpm regen:run incident-search --driver manual

# Option B: Regenerate with Gemini CLI (Google Gemini subscription)
pnpm regen:run incident-search --driver gemini-cli

# Verify all 6 gates + Fallow + React Doctor + Playwright E2E + axe WCAG
pnpm regen:verify incident-search --label gen-2

# Compare your new generation against gen-1 (and view live on /provenance)
pnpm regen:compare incident-search gen-1 gen-2
```
