import type { ServerSpec } from "../../types.js";
import { parseMcpServersBlock } from "../common.js";
import { readJsonIfExists } from "../io.js";
import { windsurfConfigPath } from "../path-map.js";

export function parseWindsurfConfig(
  raw: unknown,
  configPath: string,
  configPerms?: string,
): ServerSpec[] {
  return parseMcpServersBlock(raw, {
    source: "windsurf",
    configPath,
    configPerms,
    scope: "global",
    httpUrlKey: "serverUrl",
  });
}

export async function discoverWindsurf(): Promise<ServerSpec[]> {
  const path = windsurfConfigPath();
  const loaded = await readJsonIfExists(path);
  return loaded ? parseWindsurfConfig(loaded.data, path, loaded.perms) : [];
}
