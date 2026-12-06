import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { loadManifest } from "@regen-ops/provenance";

export type RegenDriver = "manual" | "gemini-cli" | "gemini-api";

export async function invokeRegenerationDriver(
  repoRoot: string,
  grainId: string,
  briefPath: string,
  driver: RegenDriver
): Promise<void> {
  const manifest = loadManifest(repoRoot);
  const grain = manifest.disposable[grainId];
  if (!grain) throw new Error(`Unknown grain "${grainId}".`);

  const relBrief = path.relative(repoRoot, briefPath).replaceAll("\\", "/");

  if (driver === "manual") {
    console.log("\n[regen:run] Driver: manual (agent-agnostic)");
    console.log(`  1. Give your coding agent ONLY: ${relBrief}`);
    console.log(`  2. Agent writes ONLY inside: ${grain.burnDir}/`);
    console.log(`  3. Verify with: pnpm regen:verify ${grainId} --label gen-2`);
    return;
  }

  if (driver === "gemini-cli") {
    const which = spawnSync("which", ["gemini"], { encoding: "utf8" });
    if (which.status !== 0) {
      throw new Error(
        `Gemini CLI ("gemini") was not found on PATH. Install @google/gemini-cli (signed in with your Google Gemini subscription) or use --driver gemini-api / --driver manual.`
      );
    }
    const prompt = [
      `Read ${relBrief} and AGENTS.md.`,
      `Regenerate the disposable grain "${grainId}" strictly inside ${grain.burnDir}/.`,
      `Do NOT read git history and do NOT modify any protected files.`,
      `When done, run pnpm regen:verify ${grainId} --label gen-2.`
    ].join(" ");

    console.log(`[regen:run] Launching Gemini CLI for "${grainId}" using ${relBrief}...`);
    const res = spawnSync("gemini", ["-p", prompt], {
      cwd: repoRoot,
      stdio: "inherit"
    });
    if (res.status !== 0) {
      throw new Error(`Gemini CLI exited with status ${res.status}`);
    }
    return;
  }

  if (driver === "gemini-api") {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        `GEMINI_API_KEY is not set. Export GEMINI_API_KEY or use --driver gemini-cli (OAuth subscription) or --driver manual.`
      );
    }

    const model = process.env.REGEN_GEMINI_MODEL ?? "gemini-2.5-pro";
    const briefContent = fs.readFileSync(briefPath, "utf8");
    const ai = new GoogleGenAI({ apiKey });

    console.log(`[regen:run] Requesting regeneration from Gemini API (${model})...`);
    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `${briefContent}\n\nReturn ONLY a valid JSON object matching {"files": [{"path": "relative/path/inside/burnDir.ts", "content": "..."}]}. Every path MUST be relative to ${grain.burnDir}/ and include index.ts exporting ${grain.entryExport}.`
            }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json"
      }
    });

    const rawText = response.text ?? "";
    const parsed = JSON.parse(rawText) as { files: Array<{ path: string; content: string }> };
    const burnRoot = path.resolve(repoRoot, grain.burnDir);
    fs.mkdirSync(burnRoot, { recursive: true });

    for (const file of parsed.files) {
      const normalized = file.path.replace(/^\/+/, "");
      const dest = path.resolve(burnRoot, normalized);
      if (!dest.startsWith(`${burnRoot}${path.sep}`)) {
        throw new Error(`Refusing unsafe generated path outside burnDir: ${file.path}`);
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, file.content, "utf8");
      console.log(`  wrote ${path.relative(repoRoot, dest)}`);
    }
  }
}
