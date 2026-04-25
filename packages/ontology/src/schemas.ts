import { z } from "zod";

export const AddressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/);

export const TokenRefSchema = z.object({
  symbol: z.string().min(1),
  address: AddressSchema,
  decimals: z.number().int().min(0).max(36),
  isNative: z.boolean().optional()
});

export const AmountSchema = z.object({
  raw: z.string().regex(/^\d+$/),
  decimals: z.number().int().min(0).max(36),
  human: z.string().min(1),
  usdEstimate: z.number().nonnegative().optional()
});

export const SwapActionSchema = z.object({
  type: z.literal("swap"),
  tokenIn: TokenRefSchema,
  tokenOut: TokenRefSchema,
  amountIn: AmountSchema,
  slippageToleranceBps: z.number().int().min(1).max(1000),
  protocolPreference: z.literal("uniswap")
});

export const ApprovalActionSchema = z.object({
  type: z.literal("approve"),
  token: TokenRefSchema,
  spender: AddressSchema,
  amount: AmountSchema,
  approvalKind: z.enum(["exact", "unlimited"])
});

export const ReadBalanceActionSchema = z.object({
  type: z.literal("read_balance"),
  token: TokenRefSchema.optional()
});

export const ActionSchema = z.discriminatedUnion("type", [
  SwapActionSchema,
  ApprovalActionSchema,
  ReadBalanceActionSchema
]);

export const AgentPlanSchema = z.object({
  id: z.string().optional(),
  goalId: z.string().optional(),
  intent: z.enum(["quote", "swap", "rebalance", "read_balance", "approve"]),
  chainId: z.number().int(),
  actions: z.array(ActionSchema).min(1),
  constraints: z.object({
    maxSlippageBps: z.number().int().optional(),
    maxGasUsd: z.number().optional(),
    maxTradeUsd: z.number().optional(),
    minNativeBalanceAfterWei: z.string().regex(/^\d+$/).optional()
  }),
  executionPreference: z.enum(["simulate", "manual", "keeperhub"]),
  requiresHumanApproval: z.boolean()
});

export const PolicySchema = z.object({
  policyId: z.string(),
  version: z.string(),
  allowedChainIds: z.array(z.number().int()),
  allowedProtocols: z.array(z.string()),
  allowedActions: z.array(z.string()),
  allowedTokens: z.array(z.string()).optional(),
  blockedTokens: z.array(z.string()),
  maxSlippageBps: z.number().int(),
  maxTradeUsd: z.number(),
  maxGasUsd: z.number(),
  minNativeBalanceAfterWei: z.string().regex(/^\d+$/),
  maxRiskLevel: z.enum(["low", "medium", "high", "critical"]),
  requireHumanApprovalForExecution: z.boolean(),
  allowPermit2: z.boolean(),
  allowUnlimitedApprovals: z.boolean(),
  executionModes: z.array(z.enum(["simulate", "manual", "keeperhub"]))
});

export const QuoteSchema = z.object({
  provider: z.literal("uniswap"),
  quoteId: z.string().optional(),
  tokenIn: TokenRefSchema,
  tokenOut: TokenRefSchema,
  amountIn: z.string(),
  amountOut: z.string().optional(),
  estimatedGas: z.string().optional(),
  estimatedGasUsd: z.number().optional(),
  slippageBps: z.number().optional(),
  route: z.unknown().optional(),
  permitData: z.unknown().nullable().optional(),
  txFailureReason: z.string().nullable().optional(),
  deadline: z.string().optional(),
  raw: z.unknown()
});

export const RiskAssessmentSchema = z.object({
  provider: z.enum(["keeperhub", "local"]),
  riskLevel: z.enum(["low", "medium", "high", "critical"]),
  riskScore: z.number().min(0).max(100),
  factors: z.array(z.string()),
  decodedFunction: z.string().optional(),
  reasoning: z.string().optional()
});

export const ExecutionResultSchema = z.object({
  mode: z.enum(["simulate", "manual", "keeperhub"]),
  status: z.enum(["skipped", "blocked", "simulated", "pending_signature", "submitted", "confirmed", "failed"]),
  txHash: z.string().nullable().optional(),
  workflowRunId: z.string().nullable().optional(),
  reason: z.string().optional()
});

export type TokenRef = z.infer<typeof TokenRefSchema>;
export type Amount = z.infer<typeof AmountSchema>;
export type SwapAction = z.infer<typeof SwapActionSchema>;
export type ApprovalAction = z.infer<typeof ApprovalActionSchema>;
export type Action = z.infer<typeof ActionSchema>;
export type AgentPlan = z.infer<typeof AgentPlanSchema>;
export type Policy = z.infer<typeof PolicySchema>;
export type Quote = z.infer<typeof QuoteSchema>;
export type RiskAssessment = z.infer<typeof RiskAssessmentSchema>;
export type ExecutionResult = z.infer<typeof ExecutionResultSchema>;
