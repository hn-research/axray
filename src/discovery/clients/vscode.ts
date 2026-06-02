import { join, resolve } from "node:path";
import type { ServerSpec } from "../../types.js";
import { parseMcpServersBlock } from "../common.js";
import { readJsonIfExists, findUp } from "../io.js";
import { appConfigDir } from "../os-paths.js";

const VSCODE_HOSTS = ["Code", "Code - Insiders", "VSCodium"] as const;

/**
 * VS Code native MCP configs.
 *   Global:  <app config>/User/mcp.json for Code, Code - Insiders, VSCodium
 *   Project: <repo>/.vscode/mcp.json (walked up from CWD or --project)
 *
 * VS Code's native format uses a top-level `servers` map rather than the
 * older `mcpServers` key used by Claude Desktop/Cursor.
 */
export async function discoverVsCode(opts?: {
  projectRoot?: string;
}): Promise<ServerSpec[]> {
  const out: ServerSpec[] = [];

  for (const host of VSCODE_HOSTS) {
    const base = appConfigDir(host);
    if (!base) continue;
    const configPath = join(base, "User", "mcp.json");
    const loaded = await readJsonIfExists(configPath);
    if (!loaded) continue;
    out.push(
      ...parseVsCodeMcpConfig(
        loaded.data,
        configPath,
        loaded.perms,
        `global:${host}`,
      ),
    );
  }

  const start = opts?.projectRoot ? resolve(opts.projectRoot) : process.cwd();
  const projectPath = await findUp(start, join(".vscode", "mcp.json"));
  if (projectPath) {
    const loaded = await readJsonIfExists(projectPath);
    if (loaded) {
      out.push(
        ...parseVsCodeMcpConfig(
          loaded.data,
          projectPath,
          loaded.perms,
          "project",
        ),
      );
    }
  }

  return out;
}

export function parseVsCodeMcpConfig(
  raw: unknown,
  configPath: string,
  configPerms?: string,
  scope?: string,
): ServerSpec[] {
  if (!isPlainObject(raw)) return [];
  const servers = raw["servers"];
  if (!isPlainObject(servers)) return [];
  return parseMcpServersBlock(
    { mcpServers: servers },
    {
      source: "vscode",
      configPath,
      configPerms,
    },
  ).map((spec) => (scope ? { ...spec, scope } : spec));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
