import { describe, expect, it } from "vitest";
import type { AgentPlan, Policy, Quote } from "@rb-agent-protocol/ontology";
import { validatePostQuote, validatePreQuote } from "./engine.js";
import { createReceiptIntegrity, verifyReceiptIntegrity } from "./receipts.js";

const policy: Policy = {
  policyId: "default-safe-swap-policy",
  version: "0.1.0",
  allowedChainIds: [1],
  allowedProtocols: ["uniswap"],
  allowedActions: ["swap", "quote", "approve"],
  allowedTokens: ["ETH", "USDC", "UNI"],
  blockedTokens: [],
  maxSlippageBps: 50,
  maxTradeUsd: 100,
  maxGasUsd: 10,
  minNativeBalanceAfterWei: "20000000000000000",
  maxRiskLevel: "medium",
  requireHumanApprovalForExecution: true,
  allowPermit2: true,
  allowUnlimitedApprovals: false,
  executionModes: ["simulate", "manual", "keeperhub"]
};

const plan: AgentPlan = {
  intent: "quote",
  chainId: 1,
  actions: [
    {
      type: "swap",
      tokenIn: {
        symbol: "ETH",
        address: "0x0000000000000000000000000000000000000000",
        decimals: 18,
        isNative: true
      },
      tokenOut: {
        symbol: "USDC",
        address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
        decimals: 6
      },
      amountIn: {
        human: "0.01",
        raw: "10000000000000000",
        decimals: 18
      },
      slippageToleranceBps: 50,
      protocolPreference: "uniswap"
    }
  ],
  constraints: {
    maxSlippageBps: 50,
    maxGasUsd: 8,
    minNativeBalanceAfterWei: "20000000000000000"
  },
  executionPreference: "simulate",
  requiresHumanApproval: true
};

const quote: Quote = {
  provider: "uniswap",
  tokenIn: plan.actions[0].type === "swap" ? plan.actions[0].tokenIn : never(),
  tokenOut: plan.actions[0].type === "swap" ? plan.actions[0].tokenOut : never(),
  amountIn: "10000000000000000",
  amountOut: "32000000",
  estimatedGasUsd: 5,
  slippageBps: 50,
  permitData: null,
  txFailureReason: null,
  deadline: new Date(Date.now() + 60_000).toISOString(),
  raw: {}
};

describe("rule engine", () => {
  it("allows a safe simulated quote", () => {
    const report = validatePostQuote({
      plan,
      policy,
      quote,
      executionMode: "simulate",
      walletNativeBalanceAfterWei: "30000000000000000"
    });
    expect(report.status).toBe("warning");
    expect(report.ruleResults.some((rule) => rule.status === "fail")).toBe(false);
  });

  it("blocks unsupported chains", () => {
    const report = validatePreQuote({
      plan: { ...plan, chainId: 999 },
      policy,
      executionMode: "simulate"
    });
    expect(report.status).toBe("blocked");
    expect(report.ruleResults.find((rule) => rule.ruleId === "R003")?.status).toBe("fail");
  });

  it("blocks excessive slippage", () => {
    const unsafePlan = {
      ...plan,
      actions: plan.actions.map((action) => action.type === "swap" ? { ...action, slippageToleranceBps: 500 } : action)
    };
    const report = validatePreQuote({
      plan: unsafePlan,
      policy,
      executionMode: "simulate"
    });
    expect(report.status).toBe("blocked");
    expect(report.ruleResults.find((rule) => rule.ruleId === "R005")?.status).toBe("fail");
  });

  it("blocks missing quotes after preflight", () => {
    const report = validatePostQuote({
      plan,
      policy,
      executionMode: "simulate"
    });
    expect(report.status).toBe("blocked");
    expect(report.ruleResults.find((rule) => rule.ruleId === "R007")?.status).toBe("fail");
  });

  it("blocks Permit2 when signature is missing", () => {
    const report = validatePostQuote({
      plan,
      policy,
      quote: { ...quote, permitData: { domain: "permit2" } },
      executionMode: "simulate",
      walletNativeBalanceAfterWei: "30000000000000000"
    });
    expect(report.status).toBe("blocked");
    expect(report.ruleResults.find((rule) => rule.ruleId === "R010")?.status).toBe("fail");
  });

  it("blocks unsupported tokens", () => {
    const unsupportedPlan: AgentPlan = {
      ...plan,
      actions: plan.actions.map((action) => action.type === "swap" ? {
        ...action,
        tokenOut: {
          symbol: "DOGE",
          address: "0x000000000000000000000000000000000000dEaD",
          decimals: 8
        }
      } : action)
    };
    const report = validatePreQuote({
      plan: unsupportedPlan,
      policy,
      executionMode: "simulate"
    });
    expect(report.status).toBe("blocked");
    expect(report.ruleResults.find((rule) => rule.ruleId === "R020")?.status).toBe("fail");
  });

  it("blocks unlimited approvals", () => {
    const approvalPlan: AgentPlan = {
      intent: "approve",
      chainId: 1,
      actions: [
        {
          type: "approve",
          token: plan.actions[0].type === "swap" ? plan.actions[0].tokenOut : never(),
          spender: "0x000000000000000000000000000000000000bEEF",
          amount: {
            human: "unlimited",
            raw: (2n ** 256n - 1n).toString(),
            decimals: 6
          },
          approvalKind: "unlimited"
        }
      ],
      constraints: {},
      executionPreference: "simulate",
      requiresHumanApproval: true
    };
    const report = validatePostQuote({
      plan: approvalPlan,
      policy,
      executionMode: "simulate"
    });
    expect(report.status).toBe("blocked");
    expect(report.ruleResults.find((rule) => rule.ruleId === "R011")?.status).toBe("fail");
    expect(report.ruleResults.find((rule) => rule.ruleId === "R021")?.status).toBe("fail");
  });

  it("verifies receipt integrity hashes", () => {
    const receipt = {
      id: "receipt_test",
      createdAt: "2026-04-25T00:00:00.000Z",
      agent: {
        id: "agent_test",
        name: "Test Agent",
        modelProvider: "mock" as const,
        modelName: "mock",
        policyId: policy.policyId,
        allowedActions: policy.allowedActions
      },
      goal: {
        id: "goal_test",
        userId: "user_test",
        rawText: "Quote swapping 0.01 ETH to USDC. Do not execute.",
        createdAt: "2026-04-25T00:00:00.000Z"
      },
      plan,
      facts: [],
      ruleResults: [],
      execution: {
        mode: "simulate" as const,
        status: "simulated" as const,
        txHash: null
      }
    };
    const signed = { ...receipt, integrity: createReceiptIntegrity(receipt) };
    expect(verifyReceiptIntegrity(signed)).toBe(true);
    expect(verifyReceiptIntegrity({ ...signed, execution: { ...signed.execution, status: "blocked" } })).toBe(false);
  });
});

function never(): never {
  throw new Error("Unexpected non-swap action");
}
