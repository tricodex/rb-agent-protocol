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
    intent: { enum: ["quote", "swap", "rebalance", "read_balance", "approve"] },
    chainId: { type: "integer" },
    actions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { enum: ["swap", "approve"] },
          tokenIn: { type: "object" },
          tokenOut: { type: "object" },
          amountIn: { type: "object" },
          slippageToleranceBps: { type: "integer" },
          protocolPreference: { enum: ["uniswap"] }
        },
        required: ["type", "tokenIn", "tokenOut", "amountIn", "slippageToleranceBps", "protocolPreference"]
      }
    },
    constraints: { type: "object" },
    executionPreference: { enum: ["simulate", "manual", "keeperhub"] },
    requiresHumanApproval: { type: "boolean" }
  },
  required: ["intent", "chainId", "actions", "constraints", "executionPreference", "requiresHumanApproval"]
} as const;
