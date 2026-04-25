import type { AgentPlan } from "@rb-agent-protocol/ontology";

export type PlannerInput = {
  goal: string;
  walletAddress?: string;
  executionMode: "simulate" | "manual" | "keeperhub";
  chainId?: number;
};

export type ValidationExplanationInput = {
  goal: string;
  plan: AgentPlan;
  ruleResults: unknown[];
};

export interface LLMProvider {
  name: "ollama" | "gemini" | "mock";
  modelName: string;
  generatePlan(input: PlannerInput): Promise<AgentPlan>;
  explainValidation(input: ValidationExplanationInput): Promise<string>;
}

