import { serve } from "@hono/node-server";
import {
  compileFacts,
  createReceiptId,
  validatePostQuote,
  validatePreQuote,
  writeLocalReceipt,
  type Agent,
  type Goal
} from "@rb-agent-protocol/core";
import { KeeperHubAdapter, ManualSignAdapter, SimulateAdapter, assessLocally } from "@rb-agent-protocol/keeperhub";
import { GeminiProvider, MockProvider, OllamaProvider, type LLMProvider } from "@rb-agent-protocol/llm";
import { loadPolicy } from "@rb-agent-protocol/ontology";
import { UniswapClient } from "@rb-agent-protocol/uniswap";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const RunRequestSchema = z.object({
  goal: z.string().min(1),
  walletAddress: z.string().optional(),
  executionMode: z.enum(["simulate", "manual", "keeperhub"]).default("simulate"),
  llmProvider: z.enum(["mock", "ollama", "gemini"]).default("mock"),
  humanApproval: z.boolean().optional()
});

const app = new Hono();
app.use("*", cors());

app.get("/health", (context) => context.json({ ok: true }));

app.post("/api/run", async (context) => {
  const request = RunRequestSchema.parse(await context.req.json());
  const policy = await loadPolicy(resolve(repoRoot, "policies/default.policy.json"));
  const provider = createProvider(request.llmProvider);
  const goal: Goal = {
    id: `goal_${Date.now()}`,
    userId: "demo_user",
    rawText: request.goal,
    createdAt: new Date().toISOString()
  };

  const plan = await provider.generatePlan({
    goal: request.goal,
    walletAddress: request.walletAddress,
    executionMode: request.executionMode
  });
  const planWithIds = { ...plan, id: `plan_${Date.now()}`, goalId: goal.id };
  const preQuoteValidation = validatePreQuote({
    plan: planWithIds,
    policy,
    executionMode: request.executionMode
  });

  const quote = preQuoteValidation.status === "blocked" || !hasSwapAction(planWithIds)
    ? undefined
    : await new UniswapClient().quote(planWithIds, request.walletAddress ?? "0x0000000000000000000000000000000000000001");
  const transaction = createTransactionContext(planWithIds);
  const riskAssessment = assessLocally(transaction ?? {});
  const postQuoteValidation = validatePostQuote({
    plan: planWithIds,
    policy,
    quote,
    riskAssessment,
    executionMode: request.executionMode,
    humanApproval: request.humanApproval,
    walletNativeBalanceAfterWei: "30000000000000000",
    transaction
  });

  const execution = postQuoteValidation.status === "blocked"
    ? {
        mode: request.executionMode,
        status: "blocked" as const,
        txHash: null,
        reason: "Execution blocked by symbolic policy checks."
      }
    : await createExecutionAdapter(request.executionMode).execute({ plan: planWithIds, quote });

  const agent: Agent = {
    id: "agent_demo",
    name: "RB Safe Swap Agent",
    modelProvider: provider.name,
    modelName: provider.modelName,
    policyId: policy.policyId,
    walletAddress: request.walletAddress,
    allowedActions: policy.allowedActions
  };
  const facts = compileFacts({ plan: planWithIds, quote, riskAssessment });
  const receipt = await writeLocalReceipt({
    id: createReceiptId(),
    createdAt: new Date().toISOString(),
    agent,
    goal,
    plan: planWithIds,
    facts,
    ruleResults: postQuoteValidation.ruleResults,
    quote,
    riskAssessment,
    execution
  }, resolve(repoRoot, "data/receipts"));
  const explanation = await provider.explainValidation({
    goal: request.goal,
    plan: planWithIds,
    ruleResults: postQuoteValidation.ruleResults
  });

  return context.json({
    plan: planWithIds,
    preQuoteValidation,
    quote,
    facts,
    postQuoteValidation,
    execution,
    receipt,
    receiptIntegrity: receipt.integrity,
    explanation
  });
});

function createProvider(name: "mock" | "ollama" | "gemini"): LLMProvider {
  if (name === "ollama") return new OllamaProvider();
  if (name === "gemini") return new GeminiProvider();
  return new MockProvider();
}

function createExecutionAdapter(mode: "simulate" | "manual" | "keeperhub") {
  if (mode === "manual") return new ManualSignAdapter();
  if (mode === "keeperhub") return new KeeperHubAdapter();
  return new SimulateAdapter();
}

function hasSwapAction(plan: { actions: Array<{ type: string }> }): boolean {
  return plan.actions.some((action) => action.type === "swap");
}

function createTransactionContext(plan: { actions: Array<any> }) {
  const approval = plan.actions.find((action) => action.type === "approve");
  if (!approval) {
    return undefined;
  }
  return {
    data: "0x095ea7b3",
    decodedFunction: "approve",
    approvalAmount: approval.amount.raw
  };
}

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port });
console.log(`RB Agent Protocol API listening on http://localhost:${port}`);
