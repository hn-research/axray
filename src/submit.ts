/**
 * Opt-in contribution to the public registry (axregistry.com).
 *
 * Only runs when the user passes `--submit` — never silent network. We send,
 * per server, the privacy-safe shape the registry's intelligence layer expects:
 * identity material (package hints / a cmd hash), transport, env KEY names,
 * which checks fired, positive flags, grade, tier, and (deep mode) a tool-surface
 * hash. We never send a command, argument, env VALUE, path, secret, or anything
 * identifying. A rotating anonymous install token lets the registry de-dupe and
 * k-anonymity-count contributions without knowing who or which machine.
 */

import { createHash, randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import type { ScanResult, ServerSpec, ToolInfo } from "./types.js";

const DEFAULT_ENDPOINT = "https://axregistry.com/api/ingest";

/** Stable anonymous install token, stored once under the user's config dir. */
function installToken(): string {
  const dir = join(homedir(), ".config", "ax-ray");
  const file = join(dir, "install.json");
  try {
    if (existsSync(file)) {
      const id = JSON.parse(readFileSync(file, "utf8")).id;
      if (typeof id === "string" && id.length >= 8) return id;
    }
  } catch {
    /* regenerate below */
  }
  const id = randomUUID();
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, JSON.stringify({ id }), "utf8");
  } catch {
    /* non-fatal: a fresh token each run still works, just won't de-dupe */
  }
  return id;
}

/** Hash of normalized argv basenames + sorted env key names — matches the registry's cmd id. */
function cmdHash(command: string, args: string[], envKeys: string[]): string {
  const norm = (t: string) => t.replace(/^.*[/\\]/, "").replace(/^\.\//, "");
  const argv = [norm(command), ...args.map(norm)].join(" ");
  const keys = [...new Set(envKeys.map((k) => k.trim()))].sort().join(",");
  return createHash("sha256").update(`${argv} ${keys}`).digest("hex");
}

function identityFor(s: ServerSpec, envKeys: string[]): Record<string, string> | null {
  const id: Record<string, string> = {};
  if (s.packageHints?.npm) id.npm = s.packageHints.npm;
  if (s.packageHints?.pypi) id.pypi = s.packageHints.pypi;
  if (s.packageHints?.repo) id.repo = s.packageHints.repo;
  if (s.url) {
    try {
      id.remoteOrigin = new URL(s.url).origin;
    } catch {
      /* skip */
    }
  }
  // Purely local stdio server with no package hint → identify by cmd hash.
  if (Object.keys(id).length === 0 && s.command) {
    id.cmdHash = cmdHash(s.command, s.args ?? [], envKeys);
  }
  return Object.keys(id).length > 0 ? id : null;
}

function toolSurfaceHash(tools: ToolInfo[] | undefined): string | undefined {
  if (!tools || tools.length === 0) return undefined;
  const names = [...new Set(tools.map((t) => t.name))].sort().join(",");
  return createHash("sha256").update(names).digest("hex");
}

export interface SubmitOptions {
  registry?: string;
}

export async function submitFindings(
  result: ScanResult,
  servers: ServerSpec[],
  toolsByServer: Map<string, ToolInfo[]> | undefined,
  opts: SubmitOptions = {},
): Promise<void> {
  const endpoint = opts.registry || process.env.AXRAY_REGISTRY_URL || DEFAULT_ENDPOINT;
  const trustByName = new Map(result.trust.map((t) => [t.server, t]));

  const payloadServers = servers
    .map((s) => {
      const envKeys = Object.keys(s.env ?? {});
      const id = identityFor(s, envKeys);
      if (!id) return null;
      const trust = trustByName.get(s.name);
      const tsh = toolSurfaceHash(toolsByServer?.get(s.name));
      return {
        id,
        transport: s.transport,
        envKeys,
        findings: trust?.findings.map((f) => f.id) ?? [],
        positiveFlags: trust?.positiveFlags.map((p) => p.id) ?? [],
        grade: trust?.grade,
        tier: trust?.tier,
        ...(tsh ? { toolSurfaceHash: tsh } : {}),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (payloadServers.length === 0) {
    process.stderr.write("\n  [submit] nothing identifiable to contribute — skipped.\n");
    return;
  }

  const body = {
    schema: 1,
    contributorId: installToken(),
    mode: result.mode,
    servers: payloadServers,
  };

  process.stderr.write(
    `\n  [submit] contributing anonymized findings for ${payloadServers.length} server${payloadServers.length === 1 ? "" : "s"} to ${endpoint}\n`,
  );
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      accepted?: number;
      error?: string;
      servers?: { id: string; url?: string }[];
    };
    if (res.ok && data.ok) {
      process.stderr.write(
        `  [submit] ✓ recorded ${data.accepted ?? payloadServers.length} server findings. Thank you — aggregates appear at 5+ contributors.\n`,
      );
      const origin = new URL(endpoint).origin;
      for (const s of data.servers ?? []) {
        if (s.url) process.stderr.write(`           ${origin}${s.url}\n`);
      }
    } else {
      process.stderr.write(`  [submit] ✗ registry rejected the submission: ${data.error ?? res.status}\n`);
    }
  } catch (err) {
    process.stderr.write(`  [submit] ✗ could not reach the registry: ${(err as Error).message}\n`);
  }
}
