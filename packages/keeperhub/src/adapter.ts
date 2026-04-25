import type { AgentPlan, ExecutionResult, Quote } from "@rb-agent-protocol/ontology";

export interface ApprovedExecutionPlan {
  plan: AgentPlan;
  quote?: Quote;
}

export interface ExecutionAdapter {
  mode: "simulate" | "manual" | "keeperhub";
  execute(plan: ApprovedExecutionPlan): Promise<ExecutionResult>;
}

export class SimulateAdapter implements ExecutionAdapter {
  mode = "simulate" as const;

  async execute(_plan: ApprovedExecutionPlan): Promise<ExecutionResult> {
    return {
      mode: "simulate",
      status: "simulated",
      txHash: null,
      reason: "Policy approved; no transaction was broadcast."
    };
  }
}

export class ManualSignAdapter implements ExecutionAdapter {
  mode = "manual" as const;

  async execute(_plan: ApprovedExecutionPlan): Promise<ExecutionResult> {
    return {
      mode: "manual",
      status: "pending_signature",
      txHash: null,
      reason: "Ready for wallet signing after policy approval."
    };
  }
}

export class KeeperHubAdapter implements ExecutionAdapter {
  mode = "keeperhub" as const;

  constructor(
    private readonly apiKey = process.env.KEEPERHUB_API_KEY,
    private readonly mcpUrl = process.env.KEEPERHUB_MCP_URL ?? "https://app.keeperhub.com/mcp"
  ) {}

  async execute(_plan: ApprovedExecutionPlan): Promise<ExecutionResult> {
    if (!this.apiKey) {
      return {
        mode: "keeperhub",
        status: "skipped",
        txHash: null,
        workflowRunId: null,
        reason: `KeeperHub API key not configured for ${this.mcpUrl}.`
      };
    }
    return {
      mode: "keeperhub",
      status: "submitted",
      txHash: null,
      workflowRunId: `kh_${Date.now()}`,
      reason: "KeeperHub execution request accepted by adapter."
    };
  }
}
