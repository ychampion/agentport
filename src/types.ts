export type RiskLabel = "read" | "write" | "network" | "destructive";

export interface JsonSchema {
  type?: string | string[];
  title?: string;
  description?: string;
  default?: unknown;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  additionalProperties?: boolean | JsonSchema;
  enum?: unknown[];
  format?: string;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  "x-agentport-path"?: boolean;
  "x-agentport-allow-leading-hyphen"?: boolean;
}

export interface CwdPolicy {
  mode: "manifest" | "workspace" | "fixed" | "input";
  path?: string;
  field?: string;
  jail?: boolean;
  jailRoot?: string;
}

export interface SecretRedaction {
  env?: string[];
  patterns?: string[];
  replacement?: string;
}

export interface ToolExpectation {
  exitCode?: number;
  stdoutContains?: string[];
  stderrContains?: string[];
  stdoutNotContains?: string[];
  stderrNotContains?: string[];
}

export interface ToolTest {
  name: string;
  input?: Record<string, unknown>;
  env?: Record<string, string>;
  expect?: ToolExpectation;
}

export interface AgentPortTool {
  name: string;
  title?: string;
  description: string;
  command: string;
  commandCandidates?: string[];
  argv: string[];
  stdin?: string;
  inputSchema: JsonSchema;
  defaults?: Record<string, unknown>;
  risk: RiskLabel;
  cwdPolicy: CwdPolicy;
  envAllowlist: string[];
  timeoutMs: number;
  maxOutputBytes: number;
  successExitCodes?: number[];
  secretRedaction?: SecretRedaction;
  pathInputs?: string[];
  shell?: boolean;
  tests: ToolTest[];
}

export interface ManifestDefaults {
  risk?: RiskLabel;
  cwdPolicy?: CwdPolicy;
  envAllowlist?: string[];
  timeoutMs?: number;
  maxOutputBytes?: number;
  secretRedaction?: SecretRedaction;
}

export interface TestDefaults {
  prependPath?: string;
}

export interface AgentPortManifest {
  version: 1;
  name: string;
  description?: string;
  defaults?: ManifestDefaults;
  testDefaults?: TestDefaults;
  tools: AgentPortTool[];
}

export interface LoadedManifest {
  manifest: AgentPortManifest;
  path: string;
  dir: string;
}

export interface RunResult {
  tool: string;
  command: string;
  argv: string[];
  cwd: string;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  ok: boolean;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  outputTruncated: boolean;
  cancelled: boolean;
  durationMs: number;
}
