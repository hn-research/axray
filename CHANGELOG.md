# Changelog

## Unreleased

- Discover Windsurf and Gemini CLI MCP servers, including Gemini project settings. Both clients appear in scan coverage and the empty-scan checklist.

## 0.3.0

- **`--submit` (opt-in):** contribute your scan's anonymized findings to the public registry at [axregistry.com](https://axregistry.com). Sends, per server, only identity material (package hints / a cmd hash), transport, env KEY **names**, which checks fired, positive flags, grade, and (deep mode) a tool-surface hash — never a command, argument, env value, path, secret, or anything identifying. A rotating anonymous install token (stored at `~/.config/ax-ray/install.json`) lets the registry de-duplicate and k-anonymity-count contributions without knowing who or which machine. Never silent: nothing is sent unless you pass `--submit`. Prints the resulting registry page URLs on success.
- `--registry <url>` to override the ingest endpoint (default `https://axregistry.com/api/ingest`); also honored via `AXRAY_REGISTRY_URL`.

## 0.2.0

- **Zed** discovery: read `~/.config/zed/settings.json` (`context_servers`), normalizing both the nested `command: { path, args, env }` form and the flat form to `ServerSpec`. (#5, thanks @fudujiji)
- **VS Code** native MCP discovery: global `<app config>/User/mcp.json` and project `.vscode/mcp.json` (top-level `servers` key), across Code, Code – Insiders, and VSCodium. (#6, thanks @rzigante)
- Config loading now tolerates **JSONC** (comments + trailing commas) via a small string-aware stripper in `readJsonIfExists` — required for Zed and VS Code, whose config files ship with comments by default. Strict JSON is unaffected, so every existing client benefits too.

## 0.1.2

- Windows support. All clients that live under an OS app-data directory (Claude Desktop, DXT extensions, Cursor settings, Cline across VS Code-family hosts) now resolve on Windows via `%APPDATA%`; previously they were silently skipped off macOS/Linux.
- Centralize OS path resolution in `src/discovery/os-paths.ts` (`appConfigDir`) and route all adapters through it, so a new OS is added in one place. Linux now honors `$XDG_CONFIG_HOME`.
- Fix a path-separator bug in `knownConfigParentDirs()` and a hardcoded macOS path in remediation hints; both now resolve per-OS.
- `--version` reads from package.json instead of a hardcoded string, so it can no longer drift from the published version.

## 0.1.1

- Add SECURITY.md documenting the read-only behavior profile, the bounded set of paths read, and how to verify the package via provenance attestation. Ships in the published tarball.

## 0.1.0 — initial public release

First shippable version.

### Discovery
- Claude Desktop: legacy `mcpServers` block + DXT (extensions-installations.json, per-extension settings, blocklist).
- Cursor: global `User/settings.json`, `.cursor/mcp.json`, project `.cursorrules` and `.cursor/rules/*.{mdc,md,txt}`.
- Claude Code: global `~/.claude.json` (with per-project `mcpServers` map), `.claude/settings(.local).json`, project `.mcp.json` and `.claude/settings(.local).json`.
- Cline (saoudrizwan.claude-dev) in VS Code / Cursor / VSCodium / Insiders / Windsurf hosts: MCP settings + `cline_custom_instructions.md`.
- Continue.dev: `~/.continue/config.json` (both `mcpServers` and `experimental.modelContextProtocolServers` shapes), `systemMessage`, `~/.continue/rules/*`.
- npm enrichment with packument + weekly downloads.

### Findings
- S1–S7: secrets / world-readable config, over-broad fs root, dangerous launch, supply-chain risk, insecure remote, manifest absence, vendor blocklist hit.
- C1–C6, CC1–CC2: lifecycle hooks, permissive allowlists, broad additionalDirectories, project-shipped permissions, apiKeyHelper visibility, enableAllProjectMcpServers, rule-file content scanning, inline API key in client settings.
- D1–D3: tool-description poisoning, dangerous capability surface (exec / destructive / fs-write / network / credential), over-permissive tool inputs.
- Positive flags P1, P2, P3, P4, P5, P7, CP1, CP2.

### CLI
- `--connect` deep mode (MCP `tools/list` only; 15 s per-server timeout; bounded concurrency).
- `--how-to-fix` expanded remediation with publisher-declared safer-mode hints derived from each server's `user_config`.
- `--demo` baked-in synthetic surface (no install, no network).
- `--verbose` SCAN COVERAGE catalog.
- `--debug` lists unread config-shaped files near our targets.
- `--json` machine-readable output. CI exit codes 0 / 1 / 2.

### Engine
- Reusable `analyze()` pure function. No I/O inside the engine.
- Mode label (`static` / `deep`) reflects user opt-in, decoupled from D-check execution (DXT manifest tools light up D-checks in `static` mode).
- TRUST and COVERAGE scores; per-server / per-capability grades; cross-finding dedup for file-level findings.
