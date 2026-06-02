import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp } from "node:fs/promises";
import { discoverVsCode, parseVsCodeMcpConfig } from "../src/discovery/clients/vscode.ts";

describe("VS Code native MCP parser", () => {
  it("parses the native servers map", () => {
    const out = parseVsCodeMcpConfig(
      {
        servers: {
          filesystem: {
            command: "npx",
            args: ["-y", "@modelcontextprotocol/server-filesystem", "/repo"],
          },
          remote: {
            type: "http",
            url: "https://example.com/mcp",
          },
        },
      },
      "/fake/User/mcp.json",
      "600",
      "global:Code",
    );

    assert.equal(out.length, 2);
    assert.equal(out[0]!.source, "vscode");
    assert.equal(out[0]!.transport, "stdio");
    assert.deepEqual(out[0]!.packageHints, {
      npm: "@modelcontextprotocol/server-filesystem",
    });
    assert.equal(out[0]!.scope, "global:Code");
    assert.equal(out[1]!.transport, "http");
  });

  it("discovers workspace .vscode/mcp.json from a nested project path", async () => {
    const root = await mkdtemp(join(tmpdir(), "axray-vscode-"));
    const nested = join(root, "packages", "app");
    await mkdir(join(root, ".vscode"), { recursive: true });
    await mkdir(nested, { recursive: true });
    await writeFile(
      join(root, ".vscode", "mcp.json"),
      JSON.stringify({
        servers: {
          playwright: {
            command: "npx",
            args: ["-y", "@playwright/mcp"],
          },
        },
      }),
    );

    const out = await discoverVsCode({ projectRoot: nested });

    const found = out.find((server) => server.name === "playwright");
    assert.ok(found);
    assert.equal(found.source, "vscode");
    assert.equal(found.scope, "project");
    assert.equal(found.configPath, join(root, ".vscode", "mcp.json"));
  });
});
