# Agent Operating Constitution (`regen-ops`)

This repository is structured around **regenerative software** boundaries defined in `regen.manifest.json`.

## Hard Boundary Rules

1. **NEVER modify Protected Conservation Layer files during a regeneration cycle.**
   Protected paths (listed under `protected` in `regen.manifest.json`):
   - `regen.manifest.json`, `AGENTS.md`, `eslint.config.mjs`
   - `specs/`
   - `packages/contracts/`
   - `packages/design-system/`
   - `packages/evals/`
   - `packages/provenance/`
   - `packages/regen-cli/`
   - `apps/mock-graphql/`, `apps/mock-opensearch/`, `apps/web/`

2. **Disposable Feature Grains (`packages/features/*`) are burnable implementation units.**
   When regenerating a grain (e.g., `incident-workbench`):
   - Write code **only** inside that grain's `burnDir` (`packages/features/<grain>/src/**`).
   - Read **only** the compiled regeneration brief (`.regen/briefs/<grain>.md`) and referenced protected contracts/design-system exports.
   - Do **not** consult git history or prior generation source code for the burned grain.
   - Import **only** from that grain's `allowedImports` (`react`, `react-router`, `lucide-react`, `@regen-ops/contracts`, `@regen-ops/design-system`).
   - Never cross-import another disposable feature package.

3. **UI Conservation Rules (enforced by ESLint + `regen:check-boundaries`)**
   - Inside `packages/features/**`, compose UI exclusively from `@regen-ops/design-system` primitives.
   - Do not use raw `<button>`, `<input>`, `<select>`, or `<textarea>` tags.
   - Do not use inline `style={{...}}` props or arbitrary/hardcoded color classes (`bg-[#...]`, `text-red-500`, etc.) — use semantic design-system tokens and component variants only.

4. **Verification Gate**
   A regenerated grain is accepted **only** when `pnpm regen:verify <grain> --label <gen>` passes all 4 hard gates:
   - Structural & Boundary Check (`tsc`, import graph, protected checksums, ESLint conservation rules)
   - Contract & Property-Based Invariant Suites (Vitest + `fast-check`)
   - Accessibility (`axe-core` WCAG 2.1 AA — zero critical/serious violations)
   - Behavioral E2E Flows (Playwright against live React Router v8 SSR + mock GraphQL + mock OpenSearch)
