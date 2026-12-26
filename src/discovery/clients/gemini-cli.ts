import { join, resolve } from "node:path";
import type { ServerSpec } from "../../types.js";
import { parseMcpServersBlock } from "../common.js";
import { findUp, readJsonIfExists } from "../io.js";
import { geminiConfigPath } from "../path-map.js";

export function parseGeminiConfig(
  raw: unknown,
  configPath: string,
  configPerms?: string,
  scope: "global" | "project" = "global",
): ServerSpec[] {
  return parseMcpServersBlock(raw, {
    source: "gemini-cli",
    configPath,
    configPerms,
    scope,
    httpUrlKey: "httpUrl",
  });
}

export async function discoverGeminiCli(opts?: { projectRoot?: string }): Promise<ServerSpec[]> {
  const globalPath = geminiConfigPath();
  const global = await readJsonIfExists(globalPath);
  const out = global ? parseGeminiConfig(global.data, globalPath, global.perms) : [];

  const start = resolve(opts?.projectRoot ?? process.cwd());
  const projectPath = await findUp(start, join(".gemini", "settings.json"));
  // Walking up from a checkout under home can reach the global settings.
  if (projectPath && projectPath !== globalPath) {
    const project = await readJsonIfExists(projectPath);
    if (project) out.push(...parseGeminiConfig(project.data, projectPath, project.perms, "project"));
  }
  return out;
}
