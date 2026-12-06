import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

export const ProtectedZoneSchema = z.object({
  path: z.string(),
  role: z.string(),
  description: z.string()
});

export const DisposableGrainSchema = z.object({
  packageName: z.string(),
  packageDir: z.string(),
  burnDir: z.string(),
  entryExport: z.string(),
  contractSymbol: z.string(),
  specs: z.array(z.string()),
  routePath: z.string(),
  previewPath: z.string(),
  allowedImports: z.array(z.string()),
  evalSuites: z.object({
    unit: z.string(),
    e2e: z.string()
  })
});

export const RegenManifestSchema = z.object({
  version: z.string(),
  project: z.string(),
  scope: z.string(),
  protected: z.array(ProtectedZoneSchema),
  disposable: z.record(z.string(), DisposableGrainSchema)
});

export type ProtectedZone = z.infer<typeof ProtectedZoneSchema>;
export type DisposableGrainConfig = z.infer<typeof DisposableGrainSchema>;
export type RegenManifest = z.infer<typeof RegenManifestSchema>;

export function findRepoRoot(startDir = process.cwd()): string {
  let current = path.resolve(startDir);
  while (true) {
    if (fs.existsSync(path.join(current, "regen.manifest.json"))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      throw new Error(`Could not locate regen.manifest.json starting from ${startDir}`);
    }
    current = parent;
  }
}

export function loadManifest(repoRoot: string): RegenManifest {
  const filePath = path.join(repoRoot, "regen.manifest.json");
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  return RegenManifestSchema.parse(raw);
}
