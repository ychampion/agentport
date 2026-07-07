export class AgentPortError extends Error {
  readonly code: string;
  readonly exitCode: number;
  readonly details?: unknown;

  constructor(
    code: string,
    message: string,
    options: { exitCode?: number; details?: unknown } = {}
  ) {
    super(message);
    this.name = "AgentPortError";
    this.code = code;
    this.exitCode = options.exitCode ?? 1;
    this.details = options.details;
  }
}

export function isAgentPortError(error: unknown): error is AgentPortError {
  return error instanceof AgentPortError;
}
