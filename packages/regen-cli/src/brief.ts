import fs from "node:fs";
import path from "node:path";
import { DESIGN_SYSTEM_CATALOG, DESIGN_SYSTEM_TOKENS } from "@regen-ops/design-system";
import { computeSpecAndContractDigest, loadManifest } from "@regen-ops/provenance";

export function compileRegenerationBrief(repoRoot: string, grainId: string): {
  briefPath: string;
  specDigest: string;
} {
  const manifest = loadManifest(repoRoot);
  const grain = manifest.disposable[grainId];
  if (!grain) {
    throw new Error(
      `Grain "${grainId}" is not declared in regen.manifest.json disposable map. Available: ${Object.keys(manifest.disposable).join(", ")}`
    );
  }

  const specDigest = computeSpecAndContractDigest(repoRoot, grain);
  const readRel = (rel: string) => fs.readFileSync(path.join(repoRoot, rel), "utf8");

  const sections: string[] = [
    `# Isolated Regeneration Brief: \`${grainId}\``,
    "",
    "> **STRICT ISOLATION NOTICE**: This brief contains **only** surviving Protected Conservation Layer artifacts (specifications, boundary contracts, GraphQL SDL, OpenSearch schemas, and conserved design-system primitives). Do NOT inspect git history or any deleted implementation code.",
    "",
    "## Target Boundary",
    "",
    `- **Grain ID**: \`${grainId}\``,
    `- **Package**: \`${grain.packageName}\``,
    `- **Writable Directory (ONLY write files here)**: \`${grain.burnDir}/\``,
    `- **Required Entrypoint**: \`${grain.burnDir}/index.ts\` exporting \`${grain.entryExport}: ${grain.contractSymbol}\``,
    `- **Mounted Route**: \`${grain.routePath}\``,
    `- **Spec & Contract Digest**: \`${specDigest}\``,
    `- **Allowed Imports ONLY**: ${grain.allowedImports.map((i) => `\`${i}\``).join(", ")}`,
    "",
    "## UI Conservation Guardrails (Enforced by ESLint)",
    "",
    "- Compose ALL UI exclusively from `@regen-ops/design-system`.",
    "- NEVER render raw `<button>`, `<input>`, `<select>`, or `<textarea>` JSX tags (use `Button`, `Input`, `Select`, `Textarea`, `HiddenField` from `@regen-ops/design-system`).",
    "- NEVER pass inline `style={{...}}` props.",
    "- NEVER use hardcoded hex/rgb colors or raw Tailwind palette colors (`bg-red-500`, `text-slate-600`, etc.) — use semantic token utilities (`bg-surface-panel`, `bg-surface-subtle`, `text-ink-primary`, `text-ink-secondary`, `text-ink-muted`, `border-line-subtle`, `text-accent-primary`, `bg-accent-soft`, etc.).",
    "- NEVER modify any Protected Conservation Layer file.",
    "",
    "## Static Code Health Oracles (`fallow` + `react-doctor`)",
    "",
    "- Keep React components modular and focused (avoid giant >300-line components and keep cyclomatic/cognitive complexity low by extracting cohesive subcomponents).",
    "- Never use array indices as React list `key`s — use stable domain identifiers or deterministic composite keys.",
    "- Leave zero unused files, unused exports, circular imports, or duplicated JSX blocks (audited by `fallow` and `react-doctor`).",
    ""
  ];

  sections.push("## Canonical Specifications", "");
  for (const specRel of grain.specs) {
    sections.push(`### \`${specRel}\``, "", readRel(specRel).trim(), "");
  }

  const contractFiles = [
    "packages/contracts/src/grain-contracts.ts",
    "packages/contracts/src/domain.ts",
    "packages/contracts/src/graphql-schema.ts",
    "packages/contracts/src/opensearch-schema.ts"
  ];
  sections.push("## Protected Boundary Contracts (`@regen-ops/contracts`)", "");
  for (const rel of contractFiles) {
    sections.push(`### \`${rel}\``, "", "```ts", readRel(rel).trim(), "```", "");
  }

  sections.push("## Conserved UI Primitives (`@regen-ops/design-system`)", "");
  sections.push("### Semantic Tokens", "");
  sections.push(
    ...DESIGN_SYSTEM_TOKENS.map((t) => `- \`${t.token}\` (${t.hex}) — ${t.usage}`),
    ""
  );
  sections.push("### Exported Components", "");
  sections.push(
    ...DESIGN_SYSTEM_CATALOG.map(
      (c) => `- **\`${c.name}\`** (${c.category}): ${c.summary}\n  - Props: \`${c.propsSignature}\``
    ),
    ""
  );

  sections.push(
    "## Verification Command",
    "",
    "After regenerating the files inside `" + grain.burnDir + "/`, verify all 4 hard gates:",
    "",
    "```bash",
    `pnpm regen:verify ${grainId} --label gen-2`,
    "```",
    ""
  );

  const briefDir = path.join(repoRoot, ".regen", "briefs");
  fs.mkdirSync(briefDir, { recursive: true });
  const briefPath = path.join(briefDir, `${grainId}.md`);
  fs.writeFileSync(briefPath, `${sections.join("\n")}\n`, "utf8");
  return { briefPath, specDigest };
}
