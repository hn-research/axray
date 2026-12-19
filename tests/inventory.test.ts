import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { analyze } from "../src/engine/index.ts";
import { getDemoInputs } from "../src/demo.ts";
import type { ScanResult, ServerTrust } from "../src/types.ts";

function runDemo(toolSources?: Map<string, "manifest" | "live">) {
  const demo = getDemoInputs();
  const result = analyze(demo.servers, demo.toolsByServer, {
    enrichments: demo.enrichments,
    capabilities: demo.capabilities,
    mode: "deep",
    scannerVersion: "9.9.9",
    ...(toolSources ? { toolSources } : {}),
  });
  return { demo, result };
}

function trustFor(result: ScanResult, name: string): ServerTrust {
  const t = result.trust.find((x) => x.server === name);
  assert.ok(t, "missing trust entry for " + name);
  return t;
}

describe("scan result metadata", () => {
  it("stamps the scanner version and mode", () => {
    const { result } = runDemo();
    assert.equal(result.scannerVersion, "9.9.9");
    assert.equal(result.mode, "deep");
  });

  it("falls back to 'unknown' when no version is passed", () => {
    const result = analyze([], undefined, {});
    assert.equal(result.scannerVersion, "unknown");
    assert.equal(result.mode, "static");
  });
});

describe("tool inventory", () => {
  it("lists each server's tools by name", () => {
    const { result } = runDemo();
    assert.deepEqual(
      trustFor(result, "leaky-github").tools.map((t) => t.name),
      ["create_issue", "run_workflow"],
    );
    assert.deepEqual(
      trustFor(result, "wide-open-fs").tools.map((t) => t.name),
      ["shell_exec", "delete_file", "read_file"],
    );
    assert.deepEqual(
      trustFor(result, "plain-http").tools.map((t) => t.name),
      ["ping"],
    );
  });

  it("hashes each description with SHA-256", () => {
    const { demo, result } = runDemo();
    for (const [server, tools] of demo.toolsByServer) {
      const inventory = trustFor(result, server).tools;
      for (const tool of tools) {
        const entry = inventory.find((e) => e.name === tool.name);
        assert.ok(entry, server + "/" + tool.name);
        const expected =
          "sha256:" + createHash("sha256").update(tool.description).digest("hex");
        assert.equal(entry.descriptionHash, expected);
        assert.match(entry.descriptionHash, /^sha256:[0-9a-f]{64}$/);
      }
    }
  });

  it("never stores the description text", () => {
    const { demo, result } = runDemo();
    for (const [server, tools] of demo.toolsByServer) {
      for (const entry of trustFor(result, server).tools) {
        const tool = tools.find((t) => t.name === entry.name)!;
        assert.ok(!JSON.stringify(entry).includes(tool.description));
      }
    }
  });

  it("defaults the source to live", () => {
    const { result } = runDemo();
    for (const t of result.trust) {
      for (const entry of t.tools) assert.equal(entry.source, "live");
    }
  });

  it("uses the source the caller reports per server", () => {
    const { result } = runDemo(new Map([["wide-open-fs", "manifest"]]));
    for (const entry of trustFor(result, "wide-open-fs").tools) {
      assert.equal(entry.source, "manifest");
    }
    for (const entry of trustFor(result, "leaky-github").tools) {
      assert.equal(entry.source, "live");
    }
  });

  it("links tools to the deep findings that mention them", () => {
    const { result } = runDemo();
    const find = (server: string, name: string) =>
      trustFor(result, server).tools.find((t) => t.name === name)!;
    assert.ok(find("leaky-github", "run_workflow").findingIds.includes("D1"));
    assert.ok(find("wide-open-fs", "shell_exec").findingIds.includes("D2"));
    assert.ok(find("wide-open-fs", "delete_file").findingIds.includes("D1"));
    assert.deepEqual(find("leaky-github", "create_issue").findingIds, []);
  });

  it("only lists deep finding ids, sorted and unique", () => {
    const { result } = runDemo();
    for (const t of result.trust) {
      for (const entry of t.tools) {
        for (const id of entry.findingIds) assert.match(id, /^D\d+$/);
        assert.deepEqual(entry.findingIds, [...new Set(entry.findingIds)].sort());
      }
    }
  });

  it("gives servers without a tool list an empty inventory", () => {
    const demo = getDemoInputs();
    const result = analyze(demo.servers, undefined, { mode: "static" });
    for (const t of result.trust) assert.deepEqual(t.tools, []);
  });
});

describe("empty scan", () => {
  it("has the same shape as a normal scan", () => {
    const { result: full } = runDemo();
    const empty = analyze([], undefined, { scannerVersion: "1.2.3" });
    assert.deepEqual(Object.keys(empty).sort(), Object.keys(full).sort());
    assert.equal(empty.scannerVersion, "1.2.3");
    assert.deepEqual(empty.servers, []);
    assert.deepEqual(empty.trust, []);
    assert.deepEqual(empty.capabilities, []);
  });
});
