import type { AgentPlan, Quote, SwapAction } from "@rb-agent-protocol/ontology";

export type QuoteInput = {
  tokenIn: string;
  tokenOut: string;
  tokenInChainId: number;
  tokenOutChainId: number;
  type: "EXACT_INPUT";
  amount: string;
  swapper: string;
  slippageTolerance: number;
};

export function buildQuoteInput(plan: AgentPlan, swapper: string): QuoteInput {
  const action = plan.actions.find((candidate): candidate is SwapAction => candidate.type === "swap");
  if (!action) {
    throw new Error("A swap action is required to request a Uniswap quote");
  }
  return {
    tokenIn: action.tokenIn.address,
    tokenOut: action.tokenOut.address,
    tokenInChainId: plan.chainId,
    tokenOutChainId: plan.chainId,
    type: "EXACT_INPUT",
    amount: action.amountIn.raw,
    swapper,
    slippageTolerance: action.slippageToleranceBps / 100
  };
}

export function normalizeQuote(raw: any, plan: AgentPlan): Quote {
  const action = plan.actions.find((candidate): candidate is SwapAction => candidate.type === "swap");
  if (!action) {
    throw new Error("A swap action is required to normalize a Uniswap quote");
  }
  return {
    provider: "uniswap",
    quoteId: raw.quoteId ?? raw.requestId,
    tokenIn: action.tokenIn,
    tokenOut: action.tokenOut,
    amountIn: action.amountIn.raw,
    amountOut: raw.quote?.output?.amount ?? raw.quote?.amountOut ?? raw.amountOut ?? raw.output?.amount,
    estimatedGas: raw.quote?.gasUseEstimate ?? raw.gasUseEstimate,
    estimatedGasUsd: Number(raw.quote?.gasFeeUSD ?? raw.quote?.gasUseEstimateUSD ?? raw.gasUseEstimateUSD ?? Number.NaN) || undefined,
    slippageBps: action.slippageToleranceBps,
    route: raw.route ?? raw.quote?.route,
    permitData: raw.permitData ?? null,
    txFailureReason: normalizeFailureReason(raw.txFailureReason ?? raw.quote?.txFailureReason ?? raw.quote?.txFailureReasons),
    deadline: raw.deadline,
    raw
  };
}

function normalizeFailureReason(value: unknown): string | null {
  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(", ") : null;
  }
  if (typeof value === "string") {
    return value.length > 0 ? value : null;
  }
  return null;
}

export function createMockQuote(plan: AgentPlan): Quote {
  const action = plan.actions.find((candidate): candidate is SwapAction => candidate.type === "swap");
  if (!action) {
    throw new Error("A swap action is required to create a mock quote");
  }
  return {
    provider: "uniswap",
    quoteId: "mock_quote_001",
    tokenIn: action.tokenIn,
    tokenOut: action.tokenOut,
    amountIn: action.amountIn.raw,
    amountOut: "32000000",
    estimatedGas: "125000",
    estimatedGasUsd: 5.25,
    slippageBps: action.slippageToleranceBps,
    route: [{ protocol: "uniswap", portionBps: 10000 }],
    permitData: null,
    txFailureReason: null,
    deadline: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    raw: { simulated: true }
  };
}
