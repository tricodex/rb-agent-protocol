import { AgentPlanSchema, type AgentPlan } from "@rb-agent-protocol/ontology";
import type { LLMProvider, PlannerInput, ValidationExplanationInput } from "./provider.js";

const ETH = {
  symbol: "ETH",
  address: "0x0000000000000000000000000000000000000000",
  decimals: 18,
  isNative: true
};

const USDC = {
  symbol: "USDC",
  address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  decimals: 6,
  isNative: false
};

const DOGE = {
  symbol: "DOGE",
  address: "0x000000000000000000000000000000000000dEaD",
  decimals: 8,
  isNative: false
};

const MAX_UINT256 = (2n ** 256n - 1n).toString();

export class MockProvider implements LLMProvider {
  name = "mock" as const;
  modelName = "deterministic-demo-planner";

  async generatePlan(input: PlannerInput): Promise<AgentPlan> {
    const goal = input.goal.toLowerCase();
    const highSlippage = goal.includes("5%") || goal.includes("5 percent");
    const unsupportedToken = goal.includes("doge");
    const unlimitedApproval = goal.includes("approve") && goal.includes("unlimited");
    if (unlimitedApproval) {
      return AgentPlanSchema.parse({
        intent: "approve",
        chainId: input.chainId ?? 1,
        actions: [
          {
            type: "approve",
            token: USDC,
            spender: "0x000000000000000000000000000000000000bEEF",
            amount: {
              human: "unlimited",
              raw: MAX_UINT256,
              decimals: 6
            },
            approvalKind: "unlimited"
          }
        ],
        constraints: {
          maxGasUsd: 8,
          minNativeBalanceAfterWei: "20000000000000000"
        },
        executionPreference: input.executionMode,
        requiresHumanApproval: true
      });
    }

    const intent = goal.includes("do not execute") || goal.includes("quote") ? "quote" : "swap";
    const plan = {
      intent,
      chainId: input.chainId ?? 1,
      actions: [
        {
          type: "swap",
          tokenIn: ETH,
          tokenOut: unsupportedToken ? DOGE : USDC,
          amountIn: {
            human: "0.01",
            raw: "10000000000000000",
            decimals: 18
          },
          slippageToleranceBps: highSlippage ? 500 : 50,
          protocolPreference: "uniswap"
        }
      ],
      constraints: {
        maxSlippageBps: highSlippage ? 500 : 50,
        maxGasUsd: 8,
        minNativeBalanceAfterWei: "20000000000000000"
      },
      executionPreference: input.executionMode,
      requiresHumanApproval: true
    };
    return AgentPlanSchema.parse(plan);
  }

  async explainValidation(input: ValidationExplanationInput): Promise<string> {
    const blocked = input.ruleResults.filter((item: any) => item.status === "fail" && item.severity === "blocking");
    if (blocked.length > 0) {
      return `Execution is blocked by ${blocked.length} rule check(s).`;
    }
    return "The plan satisfies the active policy checks for the selected mode.";
  }
}
