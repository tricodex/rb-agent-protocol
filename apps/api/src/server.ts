import { serve } from "@hono/node-server";
import { config } from "dotenv";
import {
  compileFacts,
  createReceiptId,
  readLocalReceipt,
  validatePostQuote,
  validatePreQuote,
  writeLocalReceipt,
  type Agent,
  type Goal
} from "@rb-agent-protocol/core";
import { KeeperHubAdapter, ManualSignAdapter, SimulateAdapter, assessLocally } from "@rb-agent-protocol/keeperhub";
import { GeminiProvider, MockProvider, OllamaProvider, type LLMProvider } from "@rb-agent-protocol/llm";
import { loadPolicy } from "@rb-agent-protocol/ontology";
import { ZeroGStorageAdapter } from "@rb-agent-protocol/storage";
import { UniswapClient } from "@rb-agent-protocol/uniswap";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
config({ path: resolve(repoRoot, ".env") });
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

app.get("/api/integrations/status", async (context) => {
  const keeperHub = new KeeperHubAdapter();
  const uniswap = new UniswapClient();
  const zeroG = new ZeroGStorageAdapter();
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);

  return context.json({
    gemini: {
      configured: geminiConfigured,
      model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
      status: geminiConfigured ? "configured" : "not_configured"
    },
    uniswap: {
      configured: uniswap.isConfigured(),
      baseUrl: process.env.UNISWAP_BASE_URL ?? "https://trade-api.gateway.uniswap.org/v1",
      status: uniswap.isConfigured() ? "configured" : "mock_fallback"
    },
    keeperhub: await keeperHub.checkConnection(),
    zeroG: await getZeroGStatus(zeroG)
  });
});

app.post("/api/storage/0g/upload", async (context) => {
  const body = z.object({ receiptId: z.string().min(1) }).parse(await context.req.json());
  const receipt = await readLocalReceipt(body.receiptId, resolve(repoRoot, "data/receipts"));
  const pointer = await new ZeroGStorageAdapter().saveReceipt(receipt);
  const updatedReceipt = await writeLocalReceipt({
    ...receipt,
    storage: pointer
  }, resolve(repoRoot, "data/receipts"));

  return context.json({
    storage: pointer,
    receipt: updatedReceipt,
    receiptIntegrity: updatedReceipt.integrity
  });
});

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

app.onError((error, context) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  return context.json({
    error: {
      message: redactProviderError(message)
    }
  }, 500);
});

function redactProviderError(message: string): string {
  if (message.includes("API key not valid") || message.includes("API_KEY_INVALID")) {
    return "Provider rejected the configured API key. Check the relevant .env value.";
  }
  return message.replace(/Bearer\s+[A-Za-z0-9._-]+/g, "Bearer [redacted]");
}

async function getZeroGStatus(adapter: ZeroGStorageAdapter) {
  if (!adapter.isConfigured()) {
    return {
      configured: false,
      status: "not_configured",
      requirement: "0G Storage upload needs a server-side signer plus ZERO_G_RPC_URL and ZERO_G_INDEXER_RPC. The adapter can use MASTER_WALLET_PRIVATE_KEY as a local fallback when ZERO_G_PRIVATE_KEY is unset."
    };
  }
  try {
    return {
      status: "ok",
      ...(await adapter.getSignerStatus())
    };
  } catch (error) {
    return {
      configured: true,
      status: "error",
      message: error instanceof Error ? redactProviderError(error.message) : "0G status check failed."
    };
  }
}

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
