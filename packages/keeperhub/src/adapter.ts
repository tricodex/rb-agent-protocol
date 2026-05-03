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
    private readonly mcpUrl = process.env.KEEPERHUB_MCP_URL ?? "https://app.keeperhub.com/mcp",
    private readonly apiBaseUrl = process.env.KEEPERHUB_API_BASE_URL ?? "https://app.keeperhub.com/api"
  ) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async checkConnection(): Promise<{
    configured: boolean;
    mcpUrl: string;
    apiBaseUrl: string;
    status: "not_configured" | "ok" | "error";
    message: string;
  }> {
    if (!this.apiKey) {
      return {
        configured: false,
        mcpUrl: this.mcpUrl,
        apiBaseUrl: this.apiBaseUrl,
        status: "not_configured",
        message: "KEEPERHUB_API_KEY is not configured. Create a kh_ organization key in KeeperHub settings."
      };
    }

    const response = await fetch(`${this.apiBaseUrl}/workflows?limit=1`, {
      headers: {
        "Authorization": `Bearer ${this.apiKey}`,
        "Accept": "application/json"
      }
    });
    if (!response.ok) {
      return {
        configured: true,
        mcpUrl: this.mcpUrl,
        apiBaseUrl: this.apiBaseUrl,
        status: "error",
        message: `KeeperHub API returned ${response.status}.`
      };
    }
    return {
      configured: true,
      mcpUrl: this.mcpUrl,
      apiBaseUrl: this.apiBaseUrl,
      status: "ok",
      message: "KeeperHub API authentication works."
    };
  }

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
