import { AgentPlanSchema, type AgentPlan } from "@rb-agent-protocol/ontology";
import { PLAN_SCHEMA_FOR_MODELS, PLANNER_SYSTEM_PROMPT } from "./prompts.js";
import type { LLMProvider, PlannerInput, ValidationExplanationInput } from "./provider.js";

export class GeminiProvider implements LLMProvider {
  name = "gemini" as const;

  constructor(
    private readonly apiKey = process.env.GEMINI_API_KEY,
    public readonly modelName = process.env.GEMINI_MODEL ?? "gemini-2.5-flash"
  ) {}

  async generatePlan(input: PlannerInput): Promise<AgentPlan> {
    if (!this.apiKey) {
      throw new Error("GEMINI_API_KEY is required for the Gemini planner");
    }
    const { GoogleGenAI } = await import("@google/genai");
    const ai = new GoogleGenAI({ apiKey: this.apiKey });
    const response = await ai.models.generateContent({
      model: this.modelName,
      contents: `${PLANNER_SYSTEM_PROMPT}\n\nUser goal:\n${input.goal}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: PLAN_SCHEMA_FOR_MODELS as any
      }
    });
    return AgentPlanSchema.parse(JSON.parse(response.text ?? "{}"));
  }

  async explainValidation(input: ValidationExplanationInput): Promise<string> {
    return `Validated ${input.ruleResults.length} rule checks for ${input.plan.intent}.`;
  }
}
