import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { discoverServers } from "../src/discovery/index.ts";
import { KNOWN_PATHS } from "../src/discovery/path-map.ts";
import { parseGeminiConfig } from "../src/discovery/clients/gemini-cli.ts";
import { parseWindsurfConfig } from "../src/discovery/clients/windsurf.ts";

test("Windsurf and Gemini CLI parse stdio, HTTP and SSE without keeping headers", () => {
  for (const [source, parse, urlKey] of [
    ["windsurf", parseWindsurfConfig, "serverUrl"],
    ["gemini-cli", parseGeminiConfig, "httpUrl"],
  ] as const) {
    const config = {
      mcpServers: {
        local: { command: "npx", args: ["-y", "demo-mcp"], env: { MODE: "demo" } },
        remote: { [urlKey]: "https://example.org/mcp", headers: { Example: "ignored" } },
        stream: { url: "https://example.org/sse" },
      },
    };
    const [local, remote, stream] = parse(config, "settings.json", "600");
    assert.equal(local!.source, source);
    assert.equal(local!.transport, "stdio");
    assert.deepEqual(local!.packageHints, { npm: "demo-mcp" });
    assert.deepEqual(local!.env, { MODE: "demo" });
    assert.equal(local!.configPerms, "600");
    assert.equal(remote!.url, "https://example.org/mcp");
    assert.equal(remote!.transport, "http");
    assert.ok(!("headers" in remote!));
    assert.equal(stream!.transport, "sse");
    assert.deepEqual(parse({ otherSettings: true }, "settings.json"), []);
    assert.deepEqual(parse({
      mcpServers: { empty: {}, invalid: { command: [] }, blank: { [urlKey]: "  " } },
    }, "settings.json"), []);
  }
});

test("discovers named global files and the nearest Gemini project without double-counting home", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "axray-clients-"));
  const previous = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  t.after(async () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await rm(home, { recursive: true, force: true });
  });
  process.env.HOME = process.env.USERPROFILE = home;
  const windsurf = join(home, ".codeium", "windsurf", "mcp_config.json");
  const gemini = join(home, ".gemini", "settings.json");
  const project = join(home, "work", ".gemini", "settings.json");
  const nested = join(home, "work", "packages", "app");
  await mkdir(nested, { recursive: true });
  async function config(file: string, name: string) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ mcpServers: { [name]: { command: "demo" } } }));
  }
  await config(windsurf, "wind");
  await config(gemini, "personal");
  await config(join(home, ".gemini", "other.json"), "unrelated");
  const paths = KNOWN_PATHS.filter(p => p.client === "windsurf" || p.client === "gemini-cli");
  assert.deepEqual(new Set(paths.map(p => p.resolve())), new Set([windsurf, gemini]));
  const global = await discoverServers({ clients: ["gemini-cli"], projectRoot: nested });
  assert.deepEqual(global.map(s => s.name), ["personal"]);
  await config(project, "workspace");
  const servers = await discoverServers({ clients: ["windsurf", "gemini-cli"], projectRoot: nested });
  assert.deepEqual(servers.map(s => [s.source, s.configPath, s.name, s.scope]), [
    ["windsurf", windsurf, "wind", "global"],
    ["gemini-cli", gemini, "personal", "global"],
    ["gemini-cli", project, "workspace", "project"],
  ]);
});
