# Regeneration Comparison: `incident-workbench` (`gen-1` vs `gen-2`)

- **Compared At**: 2026-12-06T09:54:48.861Z
- **Spec & Contract Digest Match**: YES (`b308490091c30b31` vs `b308490091c30b31`)
- **Protected Conservation Layer Digest Match**: YES (`770ead3ef6d178a3` vs `770ead3ef6d178a3`)
- **Hard Verification Gates**: `gen-1` PASS | `gen-2` PASS

## Evaluation Gates

| Gate | gen-1 | gen-2 |
| :--- | :--- | :--- |
| Boundaries & Checksums | PASS (10 disposable files verified; protected digest 770ead3ef6d178a3) | PASS (16 disposable files verified; protected digest 770ead3ef6d178a3) |
| TypeScript 7 Strict Check | PASS | PASS |
| ESLint UI Conservation | PASS | PASS |
| Unit & Property Invariants | PASS (Passed packages/evals/src/grains/incident-workbench.eval.test.tsx) | PASS (Passed packages/evals/src/grains/incident-workbench.eval.test.tsx) |
| Playwright E2E + axe-core WCAG | PASS (Playwright E2E + axe-core WCAG passed (packages/evals/e2e/incident-workbench.spec.ts)) | PASS (Playwright E2E + axe-core WCAG passed (packages/evals/e2e/incident-workbench.spec.ts)) |

## Conceptual Mass, Code Health (Fallow & React Doctor) & Query Telemetry

| Metric | gen-1 | gen-2 | Delta |
| :--- | ---: | ---: | ---: |
| Source Files | 5 | 11 | +6 |
| Effective LOC | 815 | 1113 | +298 (+36.6%) |
| Max File LOC | 438 | 199 | -239 |
| Source Bytes | 29035 | 39146 | +10111 |
| Exported Symbols | 15 | 21 | +6 |
| React Doctor Score | 79/100 | 100/100 | +21 |
| React Doctor Warnings | 3 | 0 | -3 |
| Fallow Dead-Code Issues | 1 | 0 | -1 |
| Fallow Complexity Hotspots | 2 | 0 | -2 |
| Fallow Duplicate Clones | 0 | 0 | 0 |
| GraphQL Calls / Route Load | 1 | 1 | 0 |
| OpenSearch Calls / Route Load | 1 | 1 | 0 |
| Route Load Duration (ms) | 844.75 | 506.01 | -338.74ms |

## Implementation Structure Diff

### `gen-1` files
- `packages/features/incident-workbench/src/WorkbenchView.tsx` (438 LOC, 18596 B)
- `packages/features/incident-workbench/src/actions.ts` (150 LOC, 4394 B)
- `packages/features/incident-workbench/src/graphql.ts` (109 LOC, 2292 B)
- `packages/features/incident-workbench/src/index.ts` (15 LOC, 562 B)
- `packages/features/incident-workbench/src/loader.ts` (103 LOC, 3191 B)

### `gen-2` files
- `packages/features/incident-workbench/src/actions.ts` (199 LOC, 6868 B)
- `packages/features/incident-workbench/src/components/CommandControlsPanel.tsx` (110 LOC, 3857 B)
- `packages/features/incident-workbench/src/components/LifecyclePanel.tsx` (156 LOC, 5176 B)
- `packages/features/incident-workbench/src/components/RunbooksPanel.tsx` (129 LOC, 4662 B)
- `packages/features/incident-workbench/src/components/TimelinePanel.tsx` (95 LOC, 3413 B)
- `packages/features/incident-workbench/src/components/WorkbenchHeader.tsx` (100 LOC, 4284 B)
- `packages/features/incident-workbench/src/components/WorkbenchView.tsx` (96 LOC, 3539 B)
- `packages/features/incident-workbench/src/index.ts` (53 LOC, 1383 B)
- `packages/features/incident-workbench/src/loader.ts` (67 LOC, 2017 B)
- `packages/features/incident-workbench/src/queries.ts` (66 LOC, 2868 B)
- `packages/features/incident-workbench/src/types.ts` (42 LOC, 1079 B)

## Advisory Visual Snapshots

- **gen-1**: `.regen/runs/incident-workbench/screenshots/gen-1.png`
- **gen-2**: `.regen/runs/incident-workbench/screenshots/gen-2.png`
