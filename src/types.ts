/**
 * Canonical types — see SPEC.md §2.
 *
 * Consumed by: the CLI today, the BigQuery indexer next (different caller,
 * same engine), and the registry verifier later. Keep this file the single
 * source of truth for the wire shapes.
 */

export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type Grade = "A" | "B" | "C" | "D" | "F";
export type TrustTier = 0 | 1 | 2 | 3 | 4;

export type SourceClient =
  | "claude-desktop"
  | "cursor"
  | "claude-code"
  | "cline"
  | "continue"
  | "zed"
  | "committed-repo"
  | (string & {});

export type Transport = "stdio" | "sse" | "http";

export interface PackageHints {
  npm?: string;
  pypi?: string;
  repo?: string;
}

export interface ServerSpec {
  /** Server key from the `mcpServers` block (e.g. "filesystem"). */
  name: string;
  source: SourceClient;
  transport: Transport;
  // stdio:
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  // remote:
  url?: string;
  // provenance:
  configPath: string;
  /** File mode in octal, e.g. "644". Empty if not stat-able. */
  configPerms?: string;
  /**
   * Optional sub-context within the config file — e.g. the project path
   * when a server is nested under `projects.<path>.mcpServers` in Claude
   * Code's `~/.claude.json`. Free-form display string; not parsed.
   */
  scope?: string;
  packageHints?: PackageHints;
  /**
   * When set, identifies the source that has blocklisted this server
   * (e.g. Anthropic's DXT extensions-blocklist.json). Triggers S7.
   */
  blocklistedBy?: { source: string; ref?: string };
  /**
   * Names of publisher-declared user-configurable knobs (e.g. DXT
   * extensions' `user_config` block). Used by the remediation layer
   * to surface safer-mode knobs the user hasn't enabled.
   */
  userConfigKeys?: string[];
}

export interface ToolInfo {
  name: string;
  description: string;
  inputSchema?: object;
}

/** One entry of the per-server tool inventory (SPEC section 7). */
export interface ToolInventoryEntry {
  name: string;
  /** "sha256:<hex>" of the tool description. The description itself is not stored. */
  descriptionHash: string;
  /** Where the tool list came from: a static manifest or a live tools/list call. */
  source: "manifest" | "live";
  /** IDs of deep (D*) findings that mention this tool. */
  findingIds: string[];
}

export interface Finding {
  id: string; // "S1", "D1", ...
  severity: Severity;
  server: string;
  subject?: string;
  title: string;
  detail: string;
  remediation: string;
  /** Strings the user can re-verify (no opinion, just facts). */
  evidence: string[];
}

export interface PositiveFlag {
  id: string; // "P1", "P2", ...
  server: string;
  label: string;
  detail: string;
  signal: string;
}

export interface ServerTrust {
  server: string;
  tier: TrustTier;
  grade: Grade;
  positiveFlags: PositiveFlag[];
  findings: Finding[];
  /** Tools this server exposes. Empty when no tool list was available. */
  tools: ToolInventoryEntry[];
}

export interface SummaryCounts {
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
}

export interface ScanSummary {
  riskScore: number;
  coverageScore: number;
  grade: Grade;
  counts: SummaryCounts;
}

export interface ScanResult {
  /** ax-ray version that produced this result (from package.json). */
  scannerVersion: string;
  scannedAt: string;
  mode: "static" | "deep";
  servers: ServerSpec[];
  trust: ServerTrust[];
  capabilities: ClientCapability[];
  capabilityTrust: CapabilityTrust[];
  summary: ScanSummary;
}

/**
 * Native (non-MCP) capability surface exposed by an agent client. The
 * MCP block is one input to "what can my agent do"; the client's own
 * permissions, hooks, and trust toggles are the other.
 */
export type AgentClient =
  | "claude-code"
  | "cursor"
  | "claude-desktop"
  | "cline"
  | "continue";
export type CapabilityScope = "global" | "project";

export interface HookSpec {
  event: string;
  matcher?: string;
  type: string;
  command: string;
  timeoutSeconds?: number;
}

/**
 * An instruction file the agent will obey (Cursor `.cursorrules`,
 * `.cursor/rules/*.mdc`; later, similar prompt-like artifacts in other
 * clients). The content matters because injection lives here.
 */
export interface RuleSpec {
  path: string;
  scope: CapabilityScope;
  bytes: number;
  perms?: string;
  /** Full content for scanning. We only read text files. */
  content: string;
}

export interface ClientCapability {
  client: AgentClient;
  scope: CapabilityScope;
  configPath: string;
  configPerms?: string;
  projectRoot?: string;
  hooks: HookSpec[];
  permissions: {
    allow: string[];
    deny: string[];
    additionalDirectories: string[];
  };
  /**
   * Which dialect the allow/deny patterns use. Affects how a permissive
   * check interprets a pattern. Defaults differ per client:
   *   "claude-code" → "Bash(npm:*)" form
   *   "cursor"      → shell-glob form ("npm run *", "*")
   */
  permissionsDialect?: AgentClient;
  apiKeyHelper?: string;
  enableAllProjectMcpServers?: boolean;
  enabledMcpjsonServers: string[];
  disabledMcpjsonServers: string[];
  /** Instruction files the agent obeys. Inspected for prompt injection. */
  rules?: RuleSpec[];
  extras: Record<string, unknown>;
}

export interface CapabilityTrust {
  client: AgentClient;
  scope: CapabilityScope;
  configPath: string;
  grade: Grade;
  positiveFlags: PositiveFlag[];
  findings: Finding[];
}

/** Per-server enrichments from external sources. */
export interface ServerEnrichment {
  server: string;
  npm?: {
    name: string;
    versions: string[];
    latest?: string;
    repository?: string;
    homepage?: string;
    weeklyDownloads?: number;
  };
}

export type Enrichments = Map<string /* server.name */, ServerEnrichment>;
