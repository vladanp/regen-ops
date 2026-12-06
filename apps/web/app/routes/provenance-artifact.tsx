import fs from "node:fs";
import path from "node:path";
import { findRepoRoot } from "@regen-ops/provenance";
import type { Route } from "./+types/provenance-artifact";

export async function loader({ params }: Route.LoaderArgs) {
  const splat = params["*"] ?? "";
  if (!splat || splat.includes("..") || !splat.endsWith(".png")) {
    return new Response("Not found", { status: 404 });
  }

  const repoRoot = findRepoRoot();
  const regenRoot = path.resolve(repoRoot, ".regen");
  const candidate = path.resolve(repoRoot, splat);

  if (!candidate.startsWith(regenRoot) || !fs.existsSync(candidate)) {
    return new Response("Not found", { status: 404 });
  }

  const bytes = fs.readFileSync(candidate);
  return new Response(bytes, {
    status: 200,
    headers: {
      "content-type": "image/png",
      "cache-control": "no-store"
    }
  });
}
