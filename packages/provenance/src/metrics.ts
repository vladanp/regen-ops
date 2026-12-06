import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DisposableGrainConfig, RegenManifest } from "./manifest.js";

const IGNORED_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  ".react-router",
  ".turbo",
  "coverage",
  "test-results",
  "playwright-report",
  ".git"
]);

export function walkFiles(targetPath: string): string[] {
  if (!fs.existsSync(targetPath)) return [];
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) return [targetPath];

  const collected: string[] = [];
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      collected.push(...walkFiles(full));
    } else if (entry.isFile()) {
      collected.push(full);
    }
  }
  return collected.sort();
}

export function sha256File(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

export function computeProtectedDigest(
  repoRoot: string,
  manifest: RegenManifest
): { digest: string; fileCount: number; files: Record<string, string> } {
  const files: Record<string, string> = {};
  const hash = crypto.createHash("sha256");

  for (const zone of manifest.protected) {
    const abs = path.join(repoRoot, zone.path);
    for (const file of walkFiles(abs)) {
      const rel = path.relative(repoRoot, file).replaceAll("\\", "/");
      const fileHash = sha256File(file);
      files[rel] = fileHash;
      hash.update(`${rel}:${fileHash}\n`);
    }
  }

  return {
    digest: hash.digest("hex").slice(0, 16),
    fileCount: Object.keys(files).length,
    files
  };
}

export function computeSpecAndContractDigest(
  repoRoot: string,
  grain: DisposableGrainConfig
): string {
  const hash = crypto.createHash("sha256");
  const targets = [
    ...grain.specs.map((s) => path.join(repoRoot, s)),
    path.join(repoRoot, "packages/contracts/src")
  ];

  for (const target of targets) {
    for (const file of walkFiles(target)) {
      const rel = path.relative(repoRoot, file).replaceAll("\\", "/");
      hash.update(`${rel}:${sha256File(file)}\n`);
    }
  }

  return hash.digest("hex").slice(0, 16);
}

export interface ConceptualMassMetrics {
  readonly fileCount: number;
  readonly loc: number;
  readonly maxFileLoc: number;
  readonly totalBytes: number;
  readonly exportCount: number;
  readonly internalImports: number;
  readonly files: readonly { readonly path: string; readonly loc: number; readonly bytes: number }[];
}

function countEffectiveLoc(source: string): number {
  let count = 0;
  let inBlockComment = false;
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (inBlockComment) {
      if (line.includes("*/")) inBlockComment = false;
      continue;
    }
    if (line.startsWith("/*")) {
      if (!line.includes("*/")) inBlockComment = true;
      continue;
    }
    if (line.startsWith("//")) continue;
    count += 1;
  }
  return count;
}

export function measureConceptualMass(
  repoRoot: string,
  grain: DisposableGrainConfig
): ConceptualMassMetrics {
  const burnAbs = path.join(repoRoot, grain.burnDir);
  const tsFiles = walkFiles(burnAbs).filter((f) => /\.(ts|tsx)$/.test(f));

  let loc = 0;
  let maxFileLoc = 0;
  let totalBytes = 0;
  let exportCount = 0;
  let internalImports = 0;
  const files: { path: string; loc: number; bytes: number }[] = [];

  for (const file of tsFiles) {
    const content = fs.readFileSync(file, "utf8");
    const fileLoc = countEffectiveLoc(content);
    const bytes = Buffer.byteLength(content, "utf8");
    const rel = path.relative(repoRoot, file).replaceAll("\\", "/");

    loc += fileLoc;
    maxFileLoc = Math.max(maxFileLoc, fileLoc);
    totalBytes += bytes;

    const exportMatches = content.match(/\bexport\s+(?:async\s+)?(?:function|const|class|type|interface|enum)\b/g);
    exportCount += exportMatches?.length ?? 0;

    const relImportMatches = content.match(/\bfrom\s+["']\.[^"']+["']/g);
    internalImports += relImportMatches?.length ?? 0;

    files.push({ path: rel, loc: fileLoc, bytes });
  }

  return {
    fileCount: tsFiles.length,
    loc,
    maxFileLoc,
    totalBytes,
    exportCount,
    internalImports,
    files
  };
}
