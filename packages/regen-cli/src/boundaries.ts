import fs from "node:fs";
import path from "node:path";
import {
  computeProtectedDigest,
  loadManifest,
  walkFiles,
  type RegenManifest
} from "@regen-ops/provenance";

export interface BoundaryCheckResult {
  readonly passed: boolean;
  readonly violations: readonly string[];
  readonly protectedDigest: string;
  readonly checkedFiles: number;
}

const IMPORT_REGEX =
  /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g;

export function getProtectedLockPath(repoRoot: string): string {
  return path.join(repoRoot, ".regen", "protected-lock.json");
}

export function writeProtectedLock(repoRoot: string, manifest: RegenManifest): {
  digest: string;
  fileCount: number;
} {
  const snapshot = computeProtectedDigest(repoRoot, manifest);
  const lockPath = getProtectedLockPath(repoRoot);
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  fs.writeFileSync(
    lockPath,
    `${JSON.stringify({ createdAt: new Date().toISOString(), ...snapshot }, null, 2)}\n`,
    "utf8"
  );
  return { digest: snapshot.digest, fileCount: snapshot.fileCount };
}

export function checkBoundaries(repoRoot: string): BoundaryCheckResult {
  const manifest = loadManifest(repoRoot);
  const violations: string[] = [];

  // 1. Verify all protected zones exist and no burnDir overlaps a protected path
  const protectedAbsPaths = manifest.protected.map((z) => path.resolve(repoRoot, z.path));
  for (const z of manifest.protected) {
    const abs = path.resolve(repoRoot, z.path);
    if (!fs.existsSync(abs)) {
      violations.push(`Missing protected zone path: ${z.path}`);
    }
  }

  let checkedFiles = 0;

  for (const [grainId, grain] of Object.entries(manifest.disposable)) {
    const burnAbs = path.resolve(repoRoot, grain.burnDir);
    for (const prot of protectedAbsPaths) {
      if (
        burnAbs === prot ||
        burnAbs.startsWith(`${prot}${path.sep}`) ||
        prot.startsWith(`${burnAbs}${path.sep}`)
      ) {
        violations.push(
          `Disposable grain "${grainId}" burnDir (${grain.burnDir}) overlaps protected path (${path.relative(repoRoot, prot)})!`
        );
      }
    }

    const allowed = new Set(grain.allowedImports);
    const tsFiles = walkFiles(burnAbs).filter((f) => /\.(ts|tsx)$/.test(f));

    for (const file of tsFiles) {
      checkedFiles += 1;
      const content = fs.readFileSync(file, "utf8");
      const rel = path.relative(repoRoot, file).replaceAll("\\", "/");
      let match: RegExpExecArray | null;
      IMPORT_REGEX.lastIndex = 0;

      while ((match = IMPORT_REGEX.exec(content)) !== null) {
        const spec = match[1]!;
        if (spec.startsWith(".") || spec.startsWith("/")) continue;
        const pkgRoot = spec.startsWith("@")
          ? spec.split("/").slice(0, 2).join("/")
          : spec.split("/")[0]!;

        if (!allowed.has(spec) && !allowed.has(pkgRoot)) {
          violations.push(
            `[${grainId}] ${rel}: disallowed import "${spec}" (allowed: ${grain.allowedImports.join(", ")})`
          );
        }
        if (spec.startsWith("@regen-ops/") && spec !== pkgRoot) {
          violations.push(
            `[${grainId}] ${rel}: deep subpath import "${spec}" forbidden; import root "${pkgRoot}" only`
          );
        }
      }
    }
  }

  // 2. Verify protected-layer integrity against burn lock (if active)
  const currentProtected = computeProtectedDigest(repoRoot, manifest);
  const lockPath = getProtectedLockPath(repoRoot);
  if (fs.existsSync(lockPath)) {
    const locked = JSON.parse(fs.readFileSync(lockPath, "utf8")) as {
      digest: string;
      files: Record<string, string>;
    };
    if (locked.digest !== currentProtected.digest) {
      const changed: string[] = [];
      const allKeys = new Set([
        ...Object.keys(locked.files),
        ...Object.keys(currentProtected.files)
      ]);
      for (const key of allKeys) {
        if (locked.files[key] !== currentProtected.files[key]) {
          changed.push(key);
        }
      }
      violations.push(
        `Protected conservation layer drifted during regeneration! Modified protected files: ${changed.slice(0, 10).join(", ")}`
      );
    }
  }

  return {
    passed: violations.length === 0,
    violations,
    protectedDigest: currentProtected.digest,
    checkedFiles
  };
}
