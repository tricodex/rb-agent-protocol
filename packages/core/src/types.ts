import type {
  AgentPlan,
  ExecutionResult,
  Fact,
  Policy,
  Quote,
  RiskAssessment,
  RuleResult
} from "@rb-agent-protocol/ontology";

export type Goal = {
  id: string;
  userId: string;
  rawText: string;
  createdAt: string;
};

export type Agent = {
  id: string;
  name: string;
  modelProvider: "ollama" | "gemini" | "mock";
  modelName: string;
  policyId: string;
  walletAddress?: string;
  allowedActions: string[];
};

export type ValidationContext = {
  plan: AgentPlan;
  policy: Policy;
  quote?: Quote;
  riskAssessment?: RiskAssessment;
  executionMode: "simulate" | "manual" | "keeperhub";
  humanApproval?: boolean;
  permitSignature?: string;
  walletNativeBalanceAfterWei?: string;
  transaction?: {
    data?: string;
    decodedFunction?: string;
    approvalAmount?: string;
  };
  now?: Date;
};

export type ValidationReport = {
  status: "approved" | "blocked" | "warning";
  ruleResults: RuleResult[];
};

export type StoragePointer = {
  provider: "local" | "0g";
  uri: string;
  rootHash?: string;
};

export type ExecutionReceipt = {
  id: string;
  createdAt: string;
  integrity?: {
    algorithm: "sha256";
    contentHash: string;
  };
  agent: Agent;
  goal: Goal;
  plan: AgentPlan;
  facts: Fact[];
  ruleResults: RuleResult[];
  quote?: Quote;
  riskAssessment?: RiskAssessment;
  execution: ExecutionResult;
  storage?: StoragePointer;
};
