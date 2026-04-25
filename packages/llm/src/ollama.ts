import { AgentPlanSchema, type AgentPlan } from "@rb-agent-protocol/ontology";
import { PLAN_SCHEMA_FOR_MODELS, PLANNER_SYSTEM_PROMPT } from "./prompts.js";
import type { LLMProvider, PlannerInput, ValidationExplanationInput } from "./provider.js";

export class OllamaProvider implements LLMProvider {
  name = "ollama" as const;

  constructor(
    private readonly baseUrl = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434",
    public readonly modelName = process.env.OLLAMA_MODEL ?? "gemma3"
  ) {}

  async generatePlan(input: PlannerInput): Promise<AgentPlan> {
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.modelName,
        stream: false,
        options: { temperature: 0 },
        messages: [
          { role: "system", content: PLANNER_SYSTEM_PROMPT },
          { role: "user", content: input.goal }
        ],
        format: PLAN_SCHEMA_FOR_MODELS
      })
    });
    if (!response.ok) {
      throw new Error(`Ollama planner failed: ${response.status} ${await response.text()}`);
    }
    const body = await response.json() as { message?: { content?: string } };
    const content = body.message?.content;
    if (!content) {
      throw new Error("Ollama planner returned an empty response");
    }
    return AgentPlanSchema.parse(JSON.parse(content));
  }

  async explainValidation(input: ValidationExplanationInput): Promise<string> {
    return `Validated ${input.ruleResults.length} rule checks for ${input.plan.intent}.`;
  }
}

