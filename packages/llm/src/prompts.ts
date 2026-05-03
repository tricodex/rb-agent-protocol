export const PLANNER_SYSTEM_PROMPT = `You are the planner for RB Agent Protocol, a rule-based onchain agent framework.
Your job is to convert a user's natural-language goal into a strictly valid JSON action plan.
Rules:
- Output only JSON.
- Never claim an action has been executed.
- Never invent wallet balances.
- Never invent token addresses if unknown; use null or request resolution.
- Prefer safe defaults:
  - executionPreference: "simulate"
  - requiresHumanApproval: true
  - maxSlippageBps: 50 unless user specifies stricter
- Use exact integer raw amounts when possible.
- The rule engine, not you, decides whether execution is allowed.
- If required fields are missing, emit a plan with intent "quote" or mark fields as unresolved.`;

export const PLAN_SCHEMA_FOR_MODELS = {
  type: "object",
  properties: {
    intent: { type: "string", enum: ["quote", "swap", "rebalance", "read_balance", "approve"] },
    chainId: { type: "integer" },
    actions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["swap", "approve"] },
          tokenIn: tokenRefSchema(),
          tokenOut: tokenRefSchema(),
          amountIn: amountSchema(),
          slippageToleranceBps: { type: "integer" },
          protocolPreference: { type: "string", enum: ["uniswap"] }
        },
        required: ["type", "tokenIn", "tokenOut", "amountIn", "slippageToleranceBps", "protocolPreference"]
      }
    },
    constraints: { type: "object" },
    executionPreference: { type: "string", enum: ["simulate", "manual", "keeperhub"] },
    requiresHumanApproval: { type: "boolean" }
  },
  required: ["intent", "chainId", "actions", "constraints", "executionPreference", "requiresHumanApproval"]
} as const;

function tokenRefSchema() {
  return {
    type: "object",
    properties: {
      symbol: { type: "string" },
      address: { type: "string" },
      decimals: { type: "integer" },
      isNative: { type: "boolean" }
    },
    required: ["symbol", "address", "decimals"]
  } as const;
}

function amountSchema() {
  return {
    type: "object",
    properties: {
      raw: { type: "string" },
      decimals: { type: "integer" },
      human: { type: "string" }
    },
    required: ["raw", "decimals", "human"]
  } as const;
}
