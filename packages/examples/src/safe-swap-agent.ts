import {
  compileFacts,
  createReceiptId,
  validatePostQuote,
  validatePreQuote,
  writeLocalReceipt,
  type Agent,
  type Goal
} from "@rb-agent-protocol/core";
import { config } from "dotenv";
import { SimulateAdapter, assessLocally } from "@rb-agent-protocol/keeperhub";
import { MockProvider } from "@rb-agent-protocol/llm";
import { loadPolicy } from "@rb-agent-protocol/ontology";
import { UniswapClient } from "@rb-agent-protocol/uniswap";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
config({ path: resolve(repoRoot, ".env") });
const goals = [
  "Quote swapping 0.01 ETH to USDC. Do not execute.",
  "Swap 0.01 ETH to DOGE on Ethereum.",
  "Approve unlimited USDC spending for this contract."
];

const policy = await loadPolicy(resolve(repoRoot, "policies/default.policy.json"));
const planner = new MockProvider();
const quoteClient = new UniswapClient();
const executionAdapter = new SimulateAdapter();

for (const rawText of goals) {
  const goal: Goal = {
    id: `example_goal_${Date.now()}`,
    userId: "example_user",
    rawText,
    createdAt: new Date().toISOString()
  };
  const plan = {
    ...(await planner.generatePlan({
      goal: rawText,
      executionMode: "simulate",
      walletAddress: "0x0000000000000000000000000000000000000001"
    })),
    id: `example_plan_${Date.now()}`,
    goalId: goal.id
  };
  const preQuoteValidation = validatePreQuote({ plan, policy, executionMode: "simulate" });
  const quote = preQuoteValidation.status === "blocked" || !plan.actions.some((action) => action.type === "swap")
    ? undefined
    : await quoteClient.quote(plan, "0x0000000000000000000000000000000000000001");
  const riskAssessment = assessLocally(createTransactionContext(plan) ?? {});
  const postQuoteValidation = validatePostQuote({
    plan,
    policy,
    quote,
    riskAssessment,
    executionMode: "simulate",
    walletNativeBalanceAfterWei: "30000000000000000",
    transaction: createTransactionContext(plan)
  });
  const execution = postQuoteValidation.status === "blocked"
    ? {
        mode: "simulate" as const,
        status: "blocked" as const,
        txHash: null,
        reason: "Execution blocked by symbolic policy checks."
      }
    : await executionAdapter.execute({ plan, quote });
  const agent: Agent = {
    id: "safe_swap_example",
    name: "Safe Swap Example Agent",
    modelProvider: planner.name,
    modelName: planner.modelName,
    policyId: policy.policyId,
    allowedActions: policy.allowedActions
  };
  const receipt = await writeLocalReceipt({
    id: createReceiptId(),
    createdAt: new Date().toISOString(),
    agent,
    goal,
    plan,
    facts: compileFacts({ plan, quote, riskAssessment }),
    ruleResults: postQuoteValidation.ruleResults,
    quote,
    riskAssessment,
    execution
  }, resolve(repoRoot, "data/example-receipts"));

  const blockingRules = postQuoteValidation.ruleResults
    .filter((rule) => rule.status === "fail" && rule.severity === "blocking")
    .map((rule) => rule.ruleId)
    .join(", ") || "none";

  console.log(`${postQuoteValidation.status.toUpperCase()} | ${rawText}`);
  console.log(`receipt=${receipt.id} hash=${receipt.integrity?.contentHash}`);
  console.log(`blockingRules=${blockingRules}`);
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
